/**
 * Sentry beyond tracing:
 *   - coach feedback: the singer's thumbs up/down becomes Sentry user feedback on the coach run's own trace
 *   - budgets: a coach run over its cost or time budget raises a Sentry issue (alerts fire on new issues)
 *   - cut-off replies: a model reply that hits its token limit raises its own Sentry issue
 *   - metrics: the camera pipeline (frames, stalls, readiness, coverage, breaths) and the agent (cost, latency)
 * Everything is a no-op without SENTRY_DSN.
 */
import * as Sentry from '@sentry/node';
import type { Analysis, AgentRun, CoachReport, LiveReading } from '../shared/types.js';

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
/** Per-run limits for the coach agent. Over either one, Sentry gets a warning issue for that run. */
export const agentBudget = () => ({ usd: num(process.env.AGENT_BUDGET_USD, 0.05), ms: num(process.env.AGENT_BUDGET_MS, 30_000) });

/** Prompt and reply text go on AI spans unless SENTRY_RECORD_AI_IO is off (same switch as server/instrument.ts). */
export const recordAiIo = () => !['0', 'false', 'no', 'off'].includes((process.env.SENTRY_RECORD_AI_IO ?? 'true').toLowerCase());
const clip = (s: string, n = 20_000) => (s.length > n ? `${s.slice(0, n)}…` : s);

export interface ChatCall {
  provider: string;
  model: string;
  /** The messages sent, as the provider takes them. Copied when the call starts. */
  messages?: unknown;
  system?: string;
  tools?: string[];
  temperature?: number;
  maxTokens?: number;
}
export interface ChatReply {
  text?: string;
  toolCalls?: { name: string; args: string }[];
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  cacheWriteTokens?: number;
  responseModel?: string;
  responseId?: string;
  finishReason?: string;
}

/**
 * One model call as a Sentry `gen_ai.chat` span, for providers Sentry does not auto-instrument
 * (Adaption's hosted models and the trained coach, both plain fetch). Groq and Claude calls get the
 * same span from Sentry's own integrations.
 */
export function traceChat<T>(call: ChatCall, fn: () => Promise<T>, read: (r: T) => ChatReply): Promise<T> {
  const io = recordAiIo();
  const attributes: Record<string, string | number> = {
    'gen_ai.operation.name': 'chat',
    'gen_ai.provider.name': call.provider,
    'gen_ai.system': call.provider,
    'gen_ai.request.model': call.model,
    ...(call.temperature != null ? { 'gen_ai.request.temperature': call.temperature } : {}),
    ...(call.maxTokens != null ? { 'gen_ai.request.max_tokens': call.maxTokens } : {}),
    ...(call.tools?.length ? { 'gen_ai.request.available_tools': JSON.stringify(call.tools.map((name) => ({ name, type: 'function' }))) } : {}),
    ...(io && call.messages != null ? { 'gen_ai.input.messages': clip(JSON.stringify(call.messages)) } : {}),
    ...(io && call.system ? { 'gen_ai.system_instructions': clip(call.system, 8000) } : {}),
  };
  return Sentry.startSpan({ name: `chat ${call.model}`, op: 'gen_ai.chat', attributes }, async (span) => {
    try {
      const res = await fn();
      const r = read(res);
      span.setAttributes({
        'gen_ai.response.model': r.responseModel ?? call.model,
        'gen_ai.usage.input_tokens': r.inputTokens,
        'gen_ai.usage.output_tokens': r.outputTokens,
        'gen_ai.usage.total_tokens': r.inputTokens + r.outputTokens,
        ...(r.cachedInputTokens ? { 'gen_ai.usage.input_tokens.cached': r.cachedInputTokens } : {}),
        ...(r.cacheWriteTokens ? { 'gen_ai.usage.input_tokens.cache_write': r.cacheWriteTokens } : {}),
        ...(r.responseId ? { 'gen_ai.response.id': r.responseId } : {}),
        ...(r.finishReason ? { 'gen_ai.response.finish_reasons': JSON.stringify([r.finishReason]) } : {}),
        ...(io && r.text ? { 'gen_ai.response.text': clip(r.text, 8000) } : {}),
        ...(io && r.toolCalls?.length ? { 'gen_ai.response.tool_calls': clip(JSON.stringify(r.toolCalls.map((c) => ({ name: c.name, arguments: c.args })))) } : {}),
      });
      return res;
    } catch (err) {
      const status = (err as { status?: number })?.status;
      span.setStatus({ code: 2, message: status ? `http_${status}` : 'model_error' });
      span.setAttribute('error.type', status ? String(status) : err instanceof Error ? err.name : 'Error');
      throw err;
    }
  });
}

/** Runs fn inside the given trace, so whatever it sends to Sentry lands on that trace. */
function inTrace<T>(traceId: string | undefined, fn: () => T): T {
  if (!traceId || !/^[0-9a-f]{32}$/i.test(traceId)) return fn();
  return Sentry.continueTrace({ sentryTrace: `${traceId}-${'0'.repeat(15)}1-1`, baggage: undefined }, fn);
}

/** The singer's vote on the coach's advice, as Sentry user feedback on the trace of the run that wrote it. */
export function sendCoachFeedback(sessionId: string, coach: CoachReport, vote: 'up' | 'down', note?: string): string | undefined {
  const attributes = { vote, coach: coach.by, model: coach.model ?? 'rules' };
  Sentry.metrics.count('breath_map.coach.feedback', 1, { attributes });
  return inTrace(coach.traceId, () => Sentry.captureFeedback({
    message: `${vote === 'up' ? 'Helpful' : 'Not helpful'}${note ? `: ${note}` : ''}`,
    source: 'coach-report',
    tags: { 'breath_map.session_id': sessionId, 'breath_map.vote': vote, 'breath_map.coach': coach.by, ...(coach.model ? { 'gen_ai.request.model': coach.model } : {}) },
  }) || undefined);
}

/** Cost and latency of one coach run as metrics, and a Sentry issue when it goes over budget. Call inside the run's span. */
export function checkAgentRun(sessionId: string, run: AgentRun): string[] {
  const attributes = { model: run.model, outcome: run.outcome };
  Sentry.metrics.distribution('breath_map.coach.latency', run.latencyMs, { unit: 'millisecond', attributes });
  Sentry.metrics.distribution('breath_map.coach.tokens', run.inputTokens + run.outputTokens, { attributes });
  if (run.costUsd != null) Sentry.metrics.distribution('breath_map.coach.cost_usd', run.costUsd, { attributes });
  const b = agentBudget();
  const over: string[] = [];
  if (run.costUsd != null && run.costUsd > b.usd) over.push(`cost $${run.costUsd.toFixed(3)} > $${b.usd}`);
  if (run.latencyMs > b.ms) over.push(`time ${(run.latencyMs / 1000).toFixed(1)}s > ${b.ms / 1000}s`);
  if (!over.length) return over;
  const kinds = over.map((o) => o.split(' ')[0]).join('+');
  Sentry.withScope((scope) => {
    scope.setFingerprint(['coach-over-budget', kinds, run.model]);
    scope.setTags({ 'breath_map.session_id': sessionId, 'gen_ai.request.model': run.model, 'breath_map.over_budget': kinds });
    scope.setContext('coach_run', { latencyMs: run.latencyMs, costUsd: run.costUsd, rounds: run.rounds, outcome: run.outcome, budgetUsd: b.usd, budgetMs: b.ms });
    Sentry.captureMessage(`Coach agent run over budget: ${over.join(', ')}`, 'warning');
  });
  return over;
}

/**
 * A reply cut off at its token limit is not an error to the API: the request says OK and the round is simply lost.
 * It gets an issue of its own, apart from the cost and time budgets, so it can't hide inside "this run was slow".
 */
export function reportTruncation(sessionId: string, t: { agent: string; model: string; cutOff: number; rounds: number; outcome?: AgentRun['outcome'] }) {
  Sentry.metrics.count('breath_map.coach.truncated_rounds', t.cutOff, { attributes: { model: t.model, agent: t.agent } });
  Sentry.withScope((scope) => {
    scope.setFingerprint(['coach-reply-cut-off', t.agent, t.model]);
    scope.setTags({ 'breath_map.session_id': sessionId, 'gen_ai.request.model': t.model, 'gen_ai.agent.name': t.agent });
    scope.setContext('cut_off_replies', { cutOff: t.cutOff, rounds: t.rounds, ...(t.outcome ? { outcome: t.outcome } : {}) });
    Sentry.captureMessage(`Coach replies cut off at the token limit: ${t.cutOff} of ${t.rounds} rounds`, 'warning');
  });
}

/** Raises the cut-off issue for a coach run that had any. Call inside the run's span, so the issue links to its trace. */
export function checkTruncation(sessionId: string, run: AgentRun) {
  if (run.truncatedRounds) reportTruncation(sessionId, { agent: 'breath_coach', model: run.model, cutOff: run.truncatedRounds, rounds: run.rounds, outcome: run.outcome });
}

/** One live take's camera pipeline, as metrics and as attributes on its span. */
export function recordLiveTake(span: { setAttributes: (a: Record<string, string | number | boolean>) => void } | undefined, r: LiveReading, durationSec: number) {
  const total = Object.values(r.codes).reduce((a, b) => a + b, 0);
  const okShare = total ? (r.codes['0'] ?? 0) / total : 0;
  const failed = r.framesSent + r.framesFailed ? r.framesFailed / (r.framesSent + r.framesFailed) : 0;
  const worst = Object.entries(r.codes).filter(([c]) => c !== '0').sort((a, b) => b[1] - a[1])[0]?.[0];
  span?.setAttributes({
    'breath_map.presage.frames_sent': r.framesSent, 'breath_map.presage.frames_failed': r.framesFailed,
    'breath_map.presage.stalls': r.stalls, 'breath_map.presage.ok_share': Math.round(okShare * 100) / 100,
    ...(worst ? { 'breath_map.presage.top_issue': Number(worst) } : {}),
  });
  Sentry.metrics.distribution('breath_map.presage.frame_fail_rate', failed, { unit: 'ratio' });
  Sentry.metrics.distribution('breath_map.presage.ok_share', okShare, { unit: 'ratio' });
  Sentry.metrics.distribution('breath_map.presage.stalls_per_min', durationSec > 0 ? (r.stalls / durationSec) * 60 : 0);
  for (const [code, n] of Object.entries(r.codes)) if (code !== '0') Sentry.metrics.count('breath_map.presage.readiness_issue', n, { attributes: { code } });
  // What the live coach told the singer while they sang, from Presage's breathing in real time.
  const cues = r.cues ?? {};
  span?.setAttributes({ 'breath_map.live_cues': Object.values(cues).reduce((a, b) => a + b, 0), ...Object.fromEntries(Object.entries(cues).map(([k, n]) => [`breath_map.live_cue.${k}`, n])) });
  for (const [kind, n] of Object.entries(cues)) Sentry.metrics.count('breath_map.live.cue', n, { attributes: { kind } });
}

/** What the breath pipeline found in one take, as metrics (any source: live, file or sample). */
export function recordAnalysis(a: Analysis, source: string, durationSec: number) {
  const attributes = { source };
  Sentry.metrics.distribution('breath_map.breaths_per_min', durationSec > 0 ? (a.stats.breaths / durationSec) * 60 : 0, { attributes });
  if (a.quality) {
    Sentry.metrics.distribution('breath_map.reading.coverage', a.quality.coverage, { unit: 'ratio', attributes });
    Sentry.metrics.count('breath_map.reading.level', 1, { attributes: { ...attributes, level: a.quality.level } });
    if (a.stats.breaths) Sentry.metrics.distribution('breath_map.breaths_timed_by_mic', a.quality.timedByMic / a.stats.breaths, { unit: 'ratio', attributes });
  }
  Sentry.metrics.count('breath_map.ran_out', a.stats.ranOutCount, { attributes });
}
