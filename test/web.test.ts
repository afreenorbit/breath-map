/**
 * Renders every page of the web app on the server (no browser here), so a page that
 * throws, or loses its key content, fails the tests. Effects (fetches) don't run in SSR.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement as h } from 'react';
import { renderToString } from 'react-dom/server';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { ruleCoach } from '../server/coach/fallback.js';

// Minimal browser globals some pages read at render time.
const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
});

// Paths in variables keep the Node type check from following into the browser code (it has its own tsconfig).
const appPath = '../web/src/App.js', reportPath = '../web/src/pages/Report.js';
const { App } = await import(appPath);
const { ReportView } = await import(reportPath);
const comparePath = '../web/src/pages/Compare.js';
const { CompareView } = await import(comparePath);

const pages: [string, RegExp[]][] = [
  ['#/', [/See every/, /orb-wrap/, /Try the sample song/, /Breath trainer/, /pencilled in/]],
  ['#/how', [/marked-up/, /place_breath_mark/, /gen_ai\.invoke_agent/, /URSing/]],
  ['#/impact', [/nobody can see/, /Who it.*s for/, /not a medical device/, /54 million/, /Chorus Impact Study, 2019/, /PLoS ONE, 2016/]],
  ['#/practice', [/How long can you/, /Start the trainer/]],
  ['#/progress', [/Loading your takes/]],
  ['#/privacy', [/Where it goes/, /TRANSCRIBE_AUDIO=false/, /PRESAGE_TELEMETRY/]],
  ['#/setup', [/What are you singing/, /Before you start/, /I understand and agree/]],
  ['#/sessions', [/Loading sessions/]],
  ['#/report/abc', [/Loading your breath map/]],
  ['#/live/abc', [/./]],
  ['#/training', [/Loading coach training/]],
  ['#/ask', [/Breathing questions/, /हिन्दी/, /日本語/, /made with Adaption/]],
];

for (const [hash, expects] of pages) {
  test(`page ${hash} renders`, () => {
    const html = renderToString(h(App, { initialHash: hash }));
    assert.match(html, /Breath Map/);
    assert.match(html, /not a medical device/, 'footer disclaimer');
    for (const re of expects) assert.match(html, re, `${hash} should contain ${re}`);
  });
}

test('report view renders the sample take: stats, lyric marks, drills, simulated notice', () => {
  const s = makeSampleSession('ssr-sample');
  s.analysis = analyze(s);
  s.coach = ruleCoach(s.analysis);
  const html = renderToString(h(ReportView, { s, onDeleted: () => undefined }));
  assert.match(html, /Amazing Grace/);
  assert.match(html, /simulated session/);
  assert.match(html, /times you ran out/);
  assert.match(html, /class="mark (kept|add|move|ran_out)/);
  assert.match(html, /Your practice plan/);
  assert.match(html, /Print lyric sheet/);
  assert.match(html, /See it in 3D/);
  assert.match(html, /Practise a line/);
  assert.match(html, /Your heart while you sang/);
  assert.match(html, /not a medical reading/);
  for (const d of s.coach.drills) assert.ok(html.includes(d.name), `drill ${d.name}`);
});

test('report view shows replay controls only when the take has a recording', () => {
  const s = makeSampleSession('ssr-audio');
  s.analysis = analyze(s);
  s.coach = ruleCoach(s.analysis);
  assert.doesNotMatch(renderToString(h(ReportView, { s, onDeleted: () => undefined })), /Replay your take/);
  s.audioFile = 'ssr-audio.webm';
  const html = renderToString(h(ReportView, { s, onDeleted: () => undefined }));
  assert.match(html, /Replay your take/);
  assert.match(html, /\/api\/sessions\/ssr-audio\/audio/);
});

test('live belly-share meter: more belly movement reads higher, too little data reads null', async () => {
  const livePath = '../web/src/pages/Live.js';
  const { bellyShareNow } = await import(livePath);
  const wave = (amp: number) => Array.from({ length: 150 }, (_, i) => ({ t: i / 15, v: amp * Math.sin(i / 15 * 2) }));
  assert.equal(bellyShareNow(wave(1).slice(0, 5), wave(1)), null);
  const s = bellyShareNow(wave(1), wave(3));
  assert.ok(s > 0.7 && s < 0.8, String(s));
  assert.ok(bellyShareNow(wave(3), wave(1)) < 0.3);
});

test('practise-a-line page: picks the line you ran out on, shows plan and marks, scores an attempt', async () => {
  const drillPath = '../web/src/pages/Drill.js';
  const { DrillView, DrillResult } = await import(drillPath);
  const s = makeSampleSession('ssr-drill');
  s.analysis = analyze(s);
  s.coach = ruleCoach(s.analysis);
  const html = renderToString(h(DrillView, { s, lineIndex: 2 })).replace(/<!-- -->/g, '');
  assert.match(html, /Sing line 3/);
  assert.match(html, /Start: sing this line/);
  assert.match(html, /Sing it in 2 breaths/);
  assert.match(html, /class="drill-breath"/);
  assert.match(html, /How it scores you/);
  assert.doesNotMatch(html, /Hear how you sang it/, 'no recording, no replay button');
  const r = renderToString(h(DrillResult, { r: { score: 82, breathsPlanned: 1, breathsTaken: 1, matched: 1, extra: 0, missed: 0, verdict: 'Nice', tip: 'Again', chunks: [{ text: 'a b', targetSec: 2, sungSec: 2.1, steadiness: 88, faded: false }] } })).replace(/<!-- -->/g, '');
  assert.match(r, /Score 82 of 100/);
  assert.match(r, /2\.1 s/);
});

test('agent runs page: empty state, then a run with a failed tool call and its cost', async () => {
  const p = '../web/src/pages/AgentRuns.js';
  const { AgentRunsView } = await import(p);
  const empty = renderToString(h(AgentRunsView, { data: { summary: { runs: 0, byTool: [] }, rows: [] } }));
  assert.match(empty, /No agent runs yet/);
  const run = { latencyMs: 2400, rounds: 4, model: 'openai/gpt-oss-120b', tools: [{ name: 'get_overview', ok: true, ms: 1.2 }, { name: 'get_line_detail', ok: false, ms: 0.4, error: 'No line 99' }], inputTokens: 480, outputTokens: 120, costUsd: 0.000244, outcome: 'finished' };
  const data = { summary: { runs: 1, medianLatencyMs: 2400, p95LatencyMs: 2400, meanTokens: 600, totalCostUsd: 0.000244, toolCalls: 2, toolErrorRate: 0.5, fallbacks: 0, failed: 0, byTool: [{ name: 'get_overview', calls: 1, errors: 0, meanMs: 1.2 }] }, rows: [{ sessionId: 'x', title: 'Amazing Grace', createdAt: '2026-12-13T00:00:00Z', simulated: true, traceId: 'a'.repeat(32), run }] };
  const html = renderToString(h(AgentRunsView, { data })).replace(/<!-- -->/g, '');
  assert.match(html, /2\.4 s/);
  assert.match(html, /\$0\.00024/);
  assert.match(html, /50%/);
  assert.match(html, /No line 99/);
  assert.match(html, /a{32}/);
});

test('compare view: headline, stat deltas, one row per line with both air curves', () => {
  const a = makeSampleSession('cmp-a');
  a.analysis = analyze(a);
  const b = structuredClone(a);
  b.id = 'cmp-b';
  const line = b.analysis!.lines.find((l: any) => l.phraseIndexes.some((i: number) => b.analysis!.phrases[i].ranOut))!;
  for (const i of line.phraseIndexes) { b.analysis!.phrases[i].ranOut = false; b.analysis!.phrases[i].airAtEnd = 0.4; }
  const html = renderToString(h(CompareView, { a, b })).replace(/<!-- -->/g, '');
  assert.match(html, /Compare two takes/);
  assert.match(html, /1 line got better, and none got worse/);
  assert.match(html, /longest phrase/);
  assert.equal((html.match(/class="compare-line /g) ?? []).length, a.analysis.lines.length);
  assert.match(html, /class="ca"/);
  assert.match(html, /class="cb"/);
  assert.match(html, /without running out/);
});

test('coach training page shows rows, runs and the before/after table', async () => {
  const trainingPath = '../web/src/pages/CoachTraining.js';
  const { CoachTrainingView } = await import(trainingPath);
  const data = {
    rows: { singerUp: 2, singerDown: 1, teacher: 280, invented: 1500, training: 1786 },
    teacherScore: 0.91, inventedLanguages: { en: 750, hi: 150, ja: 150 },
    examples: { teacher: { prompt: 'p', completion: '{"summary":"Line 3 runs out","focus":["Breathe at the comma"],"marks":[],"drills":[{"drill_id":"belly_book"}]}' }, invented: { prompt: 'Where do I breathe in a long line?', completion: 'Before the line starts.' } },
    state: { trainDatasetId: 'ds-12345678', lastRun: { id: 'run-abcdefgh', model: 'Qwen/Qwen3.5-4B', bestWinRate: 0.7, iterations: 3, at: '2026-12-15T00:00:00Z' } },
    training: null,
    checkpoint: { bytes: 52_000_000, at: '2026-12-15T00:00:00Z' },
    quality: { at: '2026-12-15T00:00:00Z', takes: 12, winRate: 0.75, results: [
      { coach: 'rules', mean: 0.85, checks: { valid: 1, safe: 1 } },
      { coach: 'breath-coach', mean: 0.93, checks: { valid: 1, safe: 0.4 } },
    ] },
  };
  const html = renderToString(h(CoachTrainingView, { data }));
  for (const re of [/1,786/, /Before and after/, /breath-coach/, /0\.930/, /75%/, /Qwen\/Qwen3\.5-4B/, /Hindi/, /52\.0 MB/, /Where do I breathe/, /Line 3 runs out/, /belly book/]) assert.match(html, re);
});

test('the Ask a coach library answers in six languages from Adaption data', async () => {
  const { coachQa } = await import('../server/adaption/qa.js');
  const all = coachQa({});
  assert.ok(all.total > 1000);
  for (const l of ['en', 'hi', 'es', 'fr', 'pt', 'ja']) assert.ok((all.counts[l] ?? 0) > 50, l);
  const hi = coachQa({ lang: 'hi' });
  assert.ok(hi.items.length > 0 && /[\u0900-\u097F]/.test(hi.items[0].q));
  const hits = coachQa({ q: 'lip trill' });
  assert.ok(hits.matches > 0 && hits.items.every((r) => /lip trill/i.test(r.q + r.a)));
});
