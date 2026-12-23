/**
 * The breath coach agent. It reads the analysis through tools, places breath marks
 * on the lyric sheet and prescribes drills, then calls `finish`.
 *
 * Tracing (Sentry Agent Tracing): the whole run is one `gen_ai.invoke_agent` span;
 * every model call is a `gen_ai.chat` span (auto-instrumented from groq-sdk or
 * @anthropic-ai/sdk by Sentry, see server/instrument.ts); every tool call is a `gen_ai.execute_tool`
 * span with its arguments and result. Token usage is summed on the agent span.
 */
import Groq from 'groq-sdk';
import * as Sentry from '@sentry/node';
import type { Analysis, CoachReport } from '../../shared/types.js';
import { config } from '../config.js';
import { runTool, type CoachDraft } from './tools.js';
import { coachLlm } from './llm.js';
import { estimateCost } from './cost.js';
import type { AgentRun } from '../../shared/types.js';
import { ruleCoach, ruleAnswer } from './fallback.js';
import { pickWarmup } from '../analysis/yourCode.js';
import { checkAgentRun, checkTruncation, reportTruncation } from '../observe.js';
import { findProblems } from './context.js';
import { runTrainedCoach } from '../adaption/trainedCoach.js';

const AGENT = 'breath_coach';
const MAX_ROUNDS = 12;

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

export async function runCoachAgent(sessionId: string, a: Analysis): Promise<CoachReport> {
  if (config.coachProvider === 'adaption' && config.adaptionTrainedUrl) return runTrainedCoach(sessionId, a);
  const llm = coachLlm(SYSTEM, `Song lyrics:\n${a.lines.map((l) => `${l.index}: ${l.text}`).join('\n')}\n\nPlease coach me.`);
  if (!llm) return ruleCoach(a);

  // Before the span starts: Sentry copies the conversation id onto gen_ai spans when they start.
  Sentry.setConversationId(sessionId);
  return Sentry.startSpan(
    {
      name: `invoke_agent ${AGENT}`,
      op: 'gen_ai.invoke_agent',
      attributes: {
        'gen_ai.operation.name': 'invoke_agent',
        'gen_ai.agent.name': AGENT,
        'gen_ai.system': llm.provider,
        'gen_ai.request.model': llm.model,
        'gen_ai.conversation.id': sessionId,
        'breath_map.session_id': sessionId,
        'breath_map.lines': a.lines.length,
        'breath_map.phrases': a.phrases.length,
      },
    },
    async (agentSpan) => {
      const draft: CoachDraft = { marks: [], drills: [], finished: false };
      let inTok = 0, outTok = 0, cacheRead = 0, cacheWrite = 0, toolCalls = 0, rounds = 0, forced = false, truncated = 0;
      const t0 = performance.now();
      const tools: AgentRun['tools'] = [];
      let fallbackFrom: string | undefined;
      let rejected: string | undefined;
      const run = (outcome: AgentRun['outcome'], error?: string): AgentRun => ({
        latencyMs: Math.round(performance.now() - t0), rounds, model: llm.model, fallbackFrom, tools,
        inputTokens: inTok, outputTokens: outTok,
        ...(cacheRead ? { cachedInputTokens: cacheRead } : {}), ...(cacheWrite ? { cacheWriteTokens: cacheWrite } : {}),
        // Only Anthropic publishes its cache prices; other providers' cached tokens are priced as normal input.
        costUsd: estimateCost(llm.model, inTok, outTok, undefined, llm.provider === 'anthropic' ? { read: cacheRead, write: cacheWrite } : {}), outcome,
        ...(truncated ? { truncatedRounds: truncated } : {}), error,
      });

      try {
        for (let round = 0; round < MAX_ROUNDS && !draft.finished; round++) {
          rounds++;
          if (round === MAX_ROUNDS - 1) forced = true;
          // Models tend to work one tool per round and do not know the budget, so tell them near the end.
          if (round === MAX_ROUNDS - 3) llm.note('You have 3 turns left. Place your remaining breath marks and drills now (several tool calls per turn is fine), then call finish.');
          if (forced) llm.note('This is your last turn. Call finish now with your summary and focus points.');
          let res: Awaited<ReturnType<typeof llm.ask>>;
          try {
            res = await llm.ask(forced);
          } catch (err) {
            const from = llm.fallback(err);
            if (from) {
              fallbackFrom = from;
              agentSpan.setAttribute('breath_map.model_fallback', llm.model);
              rounds--;
              round--;
              continue;
            }
            // A rejected forced finish should not throw away the marks and drills already placed.
            rejected = forced ? llm.rejectedFinish(err) : undefined;
            if (rejected) break;
            throw err;
          }
          inTok += res.inputTokens;
          outTok += res.outputTokens;
          cacheRead += res.cachedInputTokens ?? 0;
          cacheWrite += res.cacheWriteTokens ?? 0;
          if (res.truncated) truncated++;
          if (!res.calls.length) {
            // A reply cut off at the token limit before any tool call wastes the whole round (seen in Sentry:
            // finish_reason "length", 1200 output tokens, no text, nine rounds in a row). Say so plainly.
            llm.note(res.truncated
              ? 'Your last reply ran out of room before it called a tool. Think briefly, then call the next tool straight away.'
              : 'Please use the tools, and call finish when you are done.');
            continue;
          }
          const results = res.calls.map((call) => {
            toolCalls++;
            const ts = performance.now();
            const result = executeTool(call.name, call.args, a, draft);
            const error = result && typeof result === 'object' && 'error' in result ? String((result as { error: unknown }).error) : undefined;
            tools.push({ name: call.name, ok: !error, ms: Math.round((performance.now() - ts) * 10) / 10, ...(error ? { error } : {}) });
            return { id: call.id, content: JSON.stringify(result), isError: Boolean(error) };
          });
          llm.toolResults(results);
        }
      } catch (err) {
        agentSpan.setStatus({ code: 2, message: 'agent_error' });
        agentSpan.setAttribute('error.type', err instanceof Error ? err.name : 'Error');
        Sentry.captureException(err);
        console.warn('[coach] agent failed, using rule-based coach:', err instanceof Error ? err.message : err);
        const failed = run('failed', err instanceof Error ? err.message.slice(0, 200) : String(err));
        agentSpan.setAttributes({ 'breath_map.outcome': failed.outcome, 'breath_map.truncated_rounds': truncated });
        checkTruncation(sessionId, failed);
        return { ...ruleCoach(a), traceId: agentSpan.spanContext().traceId, run: failed };
      }
      const r = run(draft.finished ? (forced ? 'forced_finish' : 'finished') : 'gave_up', rejected);

      agentSpan.setAttributes({
        'gen_ai.response.model': llm.model,
        'gen_ai.usage.input_tokens': inTok,
        'gen_ai.usage.output_tokens': outTok,
        'gen_ai.usage.total_tokens': inTok + outTok,
        ...(cacheRead ? { 'gen_ai.usage.input_tokens.cached': cacheRead } : {}),
        ...(cacheWrite ? { 'gen_ai.usage.input_tokens.cache_write': cacheWrite } : {}),
        'breath_map.tool_calls': toolCalls,
        'breath_map.marks': draft.marks.length,
        'breath_map.finished': draft.finished,
        'breath_map.outcome': r.outcome,
        'breath_map.tool_errors': tools.filter((t) => !t.ok).length,
        'breath_map.truncated_rounds': truncated,
        ...(r.costUsd != null ? { 'breath_map.cost_usd': r.costUsd } : {}),
      });
      const over = checkAgentRun(sessionId, r);
      if (over.length) agentSpan.setAttribute('breath_map.over_budget', over.join(', '));
      checkTruncation(sessionId, r);

      // If the model never finished or placed nothing, fill the gaps from the rule coach.
      const rules = ruleCoach(a);
      let warmup: string | undefined;
      try { warmup = pickWarmup(findProblems(a).map((p) => p.tag)); } catch { warmup = rules.warmup; }
      return {
        by: 'agent',
        model: llm.model,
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

/** Short follow-up answers in the report's "Ask the coach" box. */
export async function askCoach(sessionId: string, a: Analysis, report: CoachReport | undefined, history: { role: 'user' | 'coach'; text: string }[], question: string): Promise<string> {
  if (!config.groqApiKey) return ruleAnswer(a, report, question);
  const groq = new Groq({ apiKey: config.groqApiKey, baseURL: config.groqBaseUrl });
  Sentry.setConversationId(sessionId);
  return Sentry.startSpan(
    { name: `invoke_agent ${AGENT}_chat`, op: 'gen_ai.invoke_agent', attributes: { 'gen_ai.operation.name': 'invoke_agent', 'gen_ai.agent.name': `${AGENT}_chat`, 'gen_ai.system': 'groq', 'gen_ai.request.model': config.groqModel, 'gen_ai.conversation.id': sessionId, 'breath_map.session_id': sessionId } },
    async (span) => {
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
        max_completion_tokens: config.chatMaxTokens,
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
      const reply = res.choices[0];
      const cutOff = reply?.finish_reason === 'length';
      span.setAttributes({
        'gen_ai.usage.input_tokens': res.usage?.prompt_tokens ?? 0, 'gen_ai.usage.output_tokens': res.usage?.completion_tokens ?? 0,
        ...(reply?.finish_reason ? { 'gen_ai.response.finish_reasons': JSON.stringify([reply.finish_reason]) } : {}),
        'breath_map.truncated_rounds': cutOff ? 1 : 0,
      });
      if (cutOff) reportTruncation(sessionId, { agent: `${AGENT}_chat`, model: config.groqModel, cutOff: 1, rounds: 1 });
      // Half a sentence is worse than the plain answer from the numbers.
      return (cutOff ? '' : reply?.message?.content?.trim()) || ruleAnswer(a, report, question);
    },
  );
}
