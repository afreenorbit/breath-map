/**
 * Sentry beyond tracing:
 *   - coach feedback: the singer's thumbs up/down becomes Sentry user feedback on the coach run's own trace
 *   - budgets: a coach run over its cost or time budget raises a Sentry issue (alerts fire on new issues)
 *   - metrics: the camera pipeline (frames, stalls, readiness, coverage, breaths) and the agent (cost, latency)
 * Everything is a no-op without SENTRY_DSN.
 */
import * as Sentry from '@sentry/node';
import type { Analysis, AgentRun, CoachReport, LiveReading } from '../shared/types.js';

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
/** Per-run limits for the coach agent. Over either one, Sentry gets a warning issue for that run. */
export const agentBudget = () => ({ usd: num(process.env.AGENT_BUDGET_USD, 0.05), ms: num(process.env.AGENT_BUDGET_MS, 15_000) });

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
