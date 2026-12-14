/**
 * The breath coach agent. It reads the analysis through tools, places breath marks
 * on the lyric sheet and prescribes drills, then calls `finish`.
 *
 * Tracing (Sentry Agent Tracing): the whole run is one `gen_ai.invoke_agent` span;
 * every model call is a `gen_ai.chat` span (auto-instrumented from groq-sdk by
 * Sentry, see server/instrument.ts); every tool call is a `gen_ai.execute_tool`
 * span with its arguments and result. Token usage is summed on the agent span.
 */
import Groq from 'groq-sdk';
import * as Sentry from '@sentry/node';
import type { Analysis, CoachReport } from '../../shared/types.js';
import { config } from '../config.js';
import { TOOL_DEFS, runTool, type CoachDraft } from './tools.js';
import { estimateCost } from './cost.js';
import type { AgentRun } from '../../shared/types.js';
import { ruleCoach, ruleAnswer } from './fallback.js';
import { pickWarmup } from '../analysis/yourCode.js';
import { findProblems } from './context.js';

const FINISH_ONLY = TOOL_DEFS.filter((t) => t.function.name === 'finish');

const AGENT = 'breath_coach';
const MAX_ROUNDS = 12;
const FALLBACK_MODEL = 'llama-3.3-70b-versatile';

const SYSTEM = `You are Breath Map's singing breath coach. A singer just sang a song in front of their camera.
A camera-based sensor measured chest and belly breathing motion; the microphone found the sung phrases.
Your job: decide where the singer should breathe, using their real data, and give them a short plan.

How to work:
1. Call get_overview, then find_problem_spots.
2. Look at get_line_detail for lines with problems.
3. Place breath marks with place_breath_mark:
   - "kept" for good breaths they already take at natural places (ends of lines, commas),
   - "ran_out" where they ran out of air,
   - "add" or "move" where a planned breath would fix it. Prefer punctuation and ends of words that make sense; never split a word.
4. Prescribe 2-3 drills with prescribe_drill, each tied to something in their data.
5. Call finish with a warm, specific summary (2-3 sentences, mention real lines) and up to 3 focus points.

Rules: be encouraging and concrete. Talk about singing and breath support only. Never give medical advice or
diagnose anything; if something sounds like a health issue, suggest they talk to a voice teacher or doctor.
The measurements are estimates from video, so say "it looks like" rather than stating them as facts.`;

type Msg = Groq.Chat.Completions.ChatCompletionMessageParam;

export async function runCoachAgent(sessionId: string, a: Analysis): Promise<CoachReport> {
  if (!config.groqApiKey) return ruleCoach(a);
  const groq = new Groq({ apiKey: config.groqApiKey, baseURL: config.groqBaseUrl });

  return Sentry.startSpan(
    {
      name: `invoke_agent ${AGENT}`,
      op: 'gen_ai.invoke_agent',
      attributes: {
        'gen_ai.operation.name': 'invoke_agent',
        'gen_ai.agent.name': AGENT,
        'gen_ai.system': 'groq',
        'gen_ai.request.model': config.groqModel,
        'breath_map.session_id': sessionId,
        'breath_map.lines': a.lines.length,
        'breath_map.phrases': a.phrases.length,
      },
    },
    async (agentSpan) => {
      Sentry.setConversationId(sessionId);
      const draft: CoachDraft = { marks: [], drills: [], finished: false };
      const messages: Msg[] = [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: `Song lyrics:\n${a.lines.map((l) => `${l.index}: ${l.text}`).join('\n')}\n\nPlease coach me.` },
      ];
      let model = config.groqModel;
      let inTok = 0, outTok = 0, toolCalls = 0, rounds = 0, forced = false;
      const t0 = performance.now();
      const tools: AgentRun['tools'] = [];
      let fallbackFrom: string | undefined;
      let rejected: string | undefined;
      const run = (outcome: AgentRun['outcome'], error?: string): AgentRun => ({
        latencyMs: Math.round(performance.now() - t0), rounds, model, fallbackFrom, tools,
        inputTokens: inTok, outputTokens: outTok, costUsd: estimateCost(model, inTok, outTok), outcome, error,
      });

      try {
        for (let round = 0; round < MAX_ROUNDS && !draft.finished; round++) {
          let res: Groq.Chat.Completions.ChatCompletion;
          rounds++;
          if (round === MAX_ROUNDS - 1) forced = true;
          // The model works one tool per round and does not know the budget, so tell it near the end.
          if (round === MAX_ROUNDS - 3) messages.push({ role: 'user', content: 'You have 3 turns left. Place your remaining breath marks and drills now (several tool calls per turn is fine), then call finish.' });
          if (forced) messages.push({ role: 'user', content: 'This is your last turn. Call finish now with your summary and focus points.' });
          try {
            res = await groq.chat.completions.create({
              model,
              messages,
              // On the last round offer only finish: forcing it while listing every tool lets the model
              // reach for another one, which Groq rejects with a 400.
              tools: forced ? FINISH_ONLY : TOOL_DEFS,
              tool_choice: forced ? { type: 'function', function: { name: 'finish' } } : 'auto',
              temperature: 0.4,
              max_completion_tokens: 1200,
            });
          } catch (err) {
            if (model !== FALLBACK_MODEL && isModelError(err)) {
              fallbackFrom = model;
              model = FALLBACK_MODEL;
              agentSpan.setAttribute('breath_map.model_fallback', FALLBACK_MODEL);
              rounds--;
              round--;
              continue;
            }
            // A rejected forced finish should not throw away the marks and drills already placed.
            if (forced && isToolUseRejected(err)) { rejected = (err as Error).message.slice(0, 200); break; }
            throw err;
          }
          inTok += res.usage?.prompt_tokens ?? 0;
          outTok += res.usage?.completion_tokens ?? 0;
          const msg = res.choices[0]?.message;
          if (!msg) break;
          messages.push({ role: 'assistant', content: msg.content ?? '', tool_calls: msg.tool_calls });
          if (!msg.tool_calls?.length) {
            messages.push({ role: 'user', content: 'Please use the tools, and call finish when you are done.' });
            continue;
          }
          for (const call of msg.tool_calls) {
            toolCalls++;
            const ts = performance.now();
            const result = executeTool(call.function.name, call.function.arguments, a, draft);
            const error = result && typeof result === 'object' && 'error' in result ? String((result as { error: unknown }).error) : undefined;
            tools.push({ name: call.function.name, ok: !error, ms: Math.round((performance.now() - ts) * 10) / 10, ...(error ? { error } : {}) });
            messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
          }
        }
      } catch (err) {
        agentSpan.setStatus({ code: 2, message: 'agent_error' });
        agentSpan.setAttribute('error.type', err instanceof Error ? err.name : 'Error');
        Sentry.captureException(err);
        console.warn('[coach] agent failed, using rule-based coach:', err instanceof Error ? err.message : err);
        return { ...ruleCoach(a), traceId: agentSpan.spanContext().traceId, run: run('failed', err instanceof Error ? err.message.slice(0, 200) : String(err)) };
      }
      const r = run(draft.finished ? (forced ? 'forced_finish' : 'finished') : 'gave_up', rejected);

      agentSpan.setAttributes({
        'gen_ai.response.model': model,
        'gen_ai.usage.input_tokens': inTok,
        'gen_ai.usage.output_tokens': outTok,
        'gen_ai.usage.total_tokens': inTok + outTok,
        'breath_map.tool_calls': toolCalls,
        'breath_map.marks': draft.marks.length,
        'breath_map.finished': draft.finished,
        'breath_map.outcome': r.outcome,
        'breath_map.tool_errors': tools.filter((t) => !t.ok).length,
        ...(r.costUsd != null ? { 'breath_map.cost_usd': r.costUsd } : {}),
      });

      // If the model never finished or placed nothing, fill the gaps from the rule coach.
      const rules = ruleCoach(a);
      let warmup: string | undefined;
      try { warmup = pickWarmup(findProblems(a).map((p) => p.tag)); } catch { warmup = rules.warmup; }
      return {
        by: 'agent',
        model,
        summary: draft.summary || rules.summary,
        marks: draft.marks.length ? draft.marks.sort((x, y) => x.lineIndex - y.lineIndex || x.afterWord - y.afterWord) : rules.marks,
        drills: draft.drills.length ? draft.drills : rules.drills,
        focus: draft.focus?.length ? draft.focus : rules.focus,
        warmup,
        generatedAt: new Date().toISOString(),
        traceId: agentSpan.spanContext().traceId,
        usage: { inputTokens: inTok, outputTokens: outTok },
        run: r,
      };
    },
  );
}

function executeTool(name: string, rawArgs: string, a: Analysis, draft: CoachDraft): unknown {
  return Sentry.startSpan(
    {
      name: `execute_tool ${name}`,
      op: 'gen_ai.execute_tool',
      attributes: {
        'gen_ai.operation.name': 'execute_tool',
        'gen_ai.agent.name': AGENT,
        'gen_ai.tool.name': name,
        'gen_ai.tool.type': 'function',
        'gen_ai.tool.call.arguments': rawArgs || '{}',
      },
    },
    (span) => {
      try {
        const args = rawArgs ? JSON.parse(rawArgs) : {};
        const result = runTool(name, args, a, draft);
        const json = JSON.stringify(result);
        span.setAttribute('gen_ai.tool.call.result', json.length > 4000 ? `${json.slice(0, 4000)}…` : json);
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        span.setStatus({ code: 2, message: 'tool_error' });
        span.setAttribute('error.type', 'ToolError');
        span.setAttribute('gen_ai.tool.call.result', JSON.stringify({ error: message }));
        return { error: message };
      }
    },
  );
}

function isToolUseRejected(err: unknown) {
  const s = (err as { status?: number })?.status;
  const m = err instanceof Error ? err.message : '';
  return s === 400 && /tool_use_failed|tool call validation failed/i.test(m);
}

function isModelError(err: unknown) {
  const s = (err as { status?: number })?.status;
  const m = err instanceof Error ? err.message : '';
  return s === 404 || /model/i.test(m) && /(not found|does not exist|decommissioned|unavailable)/i.test(m);
}

/** Short follow-up answers in the report's "Ask the coach" box. */
export async function askCoach(sessionId: string, a: Analysis, report: CoachReport | undefined, history: { role: 'user' | 'coach'; text: string }[], question: string): Promise<string> {
  if (!config.groqApiKey) return ruleAnswer(a, report, question);
  const groq = new Groq({ apiKey: config.groqApiKey, baseURL: config.groqBaseUrl });
  return Sentry.startSpan(
    { name: `invoke_agent ${AGENT}_chat`, op: 'gen_ai.invoke_agent', attributes: { 'gen_ai.operation.name': 'invoke_agent', 'gen_ai.agent.name': `${AGENT}_chat`, 'gen_ai.request.model': config.groqModel } },
    async (span) => {
      Sentry.setConversationId(sessionId);
      const context = {
        stats: a.stats,
        lines: a.lines.map((l) => l.text),
        problems: findProblems(a),
        marks: report?.marks,
        drills: report?.drills.map((d) => d.name),
      };
      let res;
      try {
        res = await groq.chat.completions.create({
        model: config.groqModel,
        temperature: 0.5,
        max_completion_tokens: 400,
        messages: [
          { role: 'system', content: `${SYSTEM}\n\nNow answer the singer's follow-up question in at most 4 sentences, using this data:\n${JSON.stringify(context)}` },
          ...history.slice(-6).map((h) => ({ role: h.role === 'user' ? ('user' as const) : ('assistant' as const), content: h.text })),
          { role: 'user', content: question.slice(0, 800) },
        ],
      });
      } catch (err) {
        // Model down or rate limited: answer from the numbers instead, and keep the error on the trace.
        span.setStatus({ code: 2, message: 'model_error' });
        Sentry.captureException(err);
        return ruleAnswer(a, report, question);
      }
      span.setAttributes({ 'gen_ai.usage.input_tokens': res.usage?.prompt_tokens ?? 0, 'gen_ai.usage.output_tokens': res.usage?.completion_tokens ?? 0 });
      return res.choices[0]?.message?.content?.trim() || ruleAnswer(a, report, question);
    },
  );
}
