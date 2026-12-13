import type { AgentRun } from '../../shared/types.js';

export interface RunRow { sessionId: string; title: string; createdAt: string; simulated: boolean; traceId?: string; run: AgentRun }
export interface RunSummary {
  runs: number;
  medianLatencyMs: number | null;
  p95LatencyMs: number | null;
  meanTokens: number | null;
  totalCostUsd: number | null;
  toolCalls: number;
  toolErrorRate: number | null;
  fallbacks: number;
  failed: number;
  byTool: { name: string; calls: number; errors: number; meanMs: number }[];
}

const pct = (sorted: number[], q: number) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)]! : null;

/** Numbers for the Agent runs page and the Sentry write-up: speed, tokens, cost, and what broke. */
export function summarizeRuns(rows: RunRow[]): RunSummary {
  const runs = rows.map((r) => r.run);
  const lat = runs.map((r) => r.latencyMs).sort((a, b) => a - b);
  const tools = runs.flatMap((r) => r.tools);
  const costs = runs.map((r) => r.costUsd).filter((c): c is number => c != null);
  const byName = new Map<string, { calls: number; errors: number; ms: number }>();
  for (const t of tools) {
    const b = byName.get(t.name) ?? { calls: 0, errors: 0, ms: 0 };
    b.calls++; if (!t.ok) b.errors++; b.ms += t.ms;
    byName.set(t.name, b);
  }
  return {
    runs: runs.length,
    medianLatencyMs: pct(lat, 0.5),
    p95LatencyMs: pct(lat, 0.95),
    meanTokens: runs.length ? Math.round(runs.reduce((s, r) => s + r.inputTokens + r.outputTokens, 0) / runs.length) : null,
    totalCostUsd: costs.length ? Math.round(costs.reduce((s, c) => s + c, 0) * 1e6) / 1e6 : null,
    toolCalls: tools.length,
    toolErrorRate: tools.length ? Math.round((tools.filter((t) => !t.ok).length / tools.length) * 1000) / 1000 : null,
    fallbacks: runs.filter((r) => r.fallbackFrom).length,
    failed: runs.filter((r) => r.outcome === 'failed').length,
    byTool: [...byName].map(([name, b]) => ({ name, calls: b.calls, errors: b.errors, meanMs: Math.round((b.ms / b.calls) * 10) / 10 })).sort((x, y) => y.calls - x.calls),
  };
}
