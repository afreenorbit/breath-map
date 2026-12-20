import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeRuns, type RunRow } from '../server/coach/runs.js';
import { estimateCost, priceFor } from '../server/coach/cost.js';

const row = (ms: number, tools: [string, boolean][], extra: Partial<RunRow['run']> = {}): RunRow => ({
  sessionId: 's', title: 't', createdAt: new Date(ms).toISOString(), simulated: false,
  run: { latencyMs: ms, rounds: 3, model: 'openai/gpt-oss-120b', tools: tools.map(([name, ok]) => ({ name, ok, ms: 2 })), inputTokens: 1000, outputTokens: 200, costUsd: 0.0005, outcome: 'finished', ...extra },
});

test('run summary: latency percentiles, tokens, cost, tool error rate, fallbacks, failures', () => {
  const s = summarizeRuns([
    row(1000, [['get_overview', true], ['get_line_detail', false]]),
    row(3000, [['get_overview', true]], { fallbackFrom: 'x', costUsd: null }),
    row(2000, [], { outcome: 'failed' }),
  ]);
  assert.equal(s.runs, 3);
  assert.equal(s.medianLatencyMs, 2000);
  assert.equal(s.p95LatencyMs, 3000);
  assert.equal(s.meanTokens, 1200);
  assert.equal(s.totalCostUsd, 0.001, 'unknown costs are left out, not counted as zero');
  assert.equal(s.toolCalls, 3);
  assert.equal(s.toolErrorRate, 0.333);
  assert.equal(s.fallbacks, 1);
  assert.equal(s.failed, 1);
  assert.deepEqual(s.byTool[0], { name: 'get_overview', calls: 2, errors: 0, meanMs: 2 });
  assert.equal(summarizeRuns([]).medianLatencyMs, null);
});

test('cost: list price for gpt-oss-120b, env override, unknown model is null', () => {
  assert.equal(estimateCost('openai/gpt-oss-120b', 1_000_000, 1_000_000, {}), 1.04);
  assert.equal(estimateCost('some/other', 10, 10, {}), null);
  assert.deepEqual(priceFor('some/other', { GROQ_PRICE_IN: '1', GROQ_PRICE_OUT: '2' }), { in: 1, out: 2 });
  assert.equal(priceFor('some/other', { GROQ_PRICE_IN: 'abc', GROQ_PRICE_OUT: '2' }), null);
});

test('cost: cached input tokens cost a tenth, cache writes a quarter more', () => {
  // 1M input on Opus 5.5 ($4/M): 800k read from cache, 100k written, 100k fresh; no output.
  assert.equal(estimateCost('claude-opus-5-5', 1_000_000, 0, {}, { read: 800_000, write: 100_000 }), 0.4 + 0.32 + 0.5);
  assert.equal(estimateCost('claude-opus-5-5', 1_000_000, 0, {}), 4);
});
