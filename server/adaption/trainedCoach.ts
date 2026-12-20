/**
 * The coach that AutoScientist trained on Breath Map's own data (scripts/adaption/cli.ts train).
 * It writes the whole plan in one call, so it runs on a small model on the singer's own computer.
 * Anything it gets wrong is dropped by parsePlan, and gaps are filled from the rule-based coach.
 */
import * as Sentry from '@sentry/node';
import type { Analysis, CoachReport } from '../../shared/types.js';
import { config } from '../config.js';
import { ruleCoach } from '../coach/fallback.js';
import { pickWarmup } from '../analysis/yourCode.js';
import { findProblems } from '../coach/context.js';
import { chatOnce } from './chat.js';
import { traceChat } from '../observe.js';
import { parsePlan, planPrompt, reportFromPlan } from './plan.js';

export async function runTrainedCoach(sessionId: string, a: Analysis): Promise<CoachReport> {
  const target = { url: config.adaptionTrainedUrl, model: config.adaptionTrainedModel, key: config.adaptionTrainedKey || undefined, noThink: true };
  Sentry.setConversationId(sessionId);
  return Sentry.startSpan(
    {
      name: 'invoke_agent breath_coach_trained',
      op: 'gen_ai.invoke_agent',
      attributes: { 'gen_ai.operation.name': 'invoke_agent', 'gen_ai.agent.name': 'breath_coach_trained', 'gen_ai.system': 'adaption-autoscientist', 'gen_ai.request.model': target.model, 'gen_ai.conversation.id': sessionId, 'breath_map.session_id': sessionId },
    },
    async (span) => {
      const t0 = performance.now();
      const rules = ruleCoach(a);
      const base = (outcome: 'finished' | 'failed', inTok = 0, outTok = 0, error?: string) => ({
        latencyMs: Math.round(performance.now() - t0), rounds: 1, model: target.model, tools: [], inputTokens: inTok, outputTokens: outTok, costUsd: 0, outcome, ...(error ? { error } : {}),
      });
      try {
        const prompt = planPrompt(a);
        const r = await traceChat({ provider: 'adaption-autoscientist', model: target.model, messages: [{ role: 'user', content: prompt }] },
          () => chatOnce(target, prompt), (x) => ({ text: x.text, inputTokens: x.inputTokens, outputTokens: x.outputTokens }));
        const { plan, dropped } = parsePlan(r.text, a);
        const got = reportFromPlan(plan);
        span.setAttributes({ 'gen_ai.usage.input_tokens': r.inputTokens, 'gen_ai.usage.output_tokens': r.outputTokens, 'breath_map.marks': got.marks.length, 'breath_map.dropped': dropped.length, 'breath_map.outcome': 'finished' });
        let warmup: string | undefined;
        try { warmup = pickWarmup(findProblems(a).map((p) => p.tag)); } catch { warmup = rules.warmup; }
        return {
          by: 'agent', model: target.model,
          summary: got.summary,
          marks: got.marks.length ? got.marks : rules.marks,
          drills: got.drills.length ? got.drills : rules.drills,
          focus: got.focus.length ? got.focus : rules.focus,
          warmup,
          generatedAt: new Date().toISOString(),
          traceId: span.spanContext().traceId,
          usage: { inputTokens: r.inputTokens, outputTokens: r.outputTokens },
          run: base('finished', r.inputTokens, r.outputTokens, dropped.length ? `dropped: ${dropped.join('; ')}`.slice(0, 200) : undefined),
        };
      } catch (err) {
        span.setStatus({ code: 2, message: 'agent_error' });
        Sentry.captureException(err);
        console.warn('[coach] trained coach failed, using rule-based coach:', err instanceof Error ? err.message : err);
        return { ...rules, traceId: span.spanContext().traceId, run: base('failed', 0, 0, err instanceof Error ? err.message.slice(0, 200) : String(err)) };
      }
    },
  );
}
