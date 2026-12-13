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

const pages: [string, RegExp[]][] = [
  ['#/', [/See every/, /Try the sample song/, /Breath trainer/, /pencilled in/]],
  ['#/how', [/marked-up/, /place_breath_mark/, /gen_ai\.invoke_agent/, /URSing/]],
  ['#/impact', [/nobody can see/, /Who it.*s for/, /not a medical device/]],
  ['#/practice', [/How long can you/, /Start the trainer/]],
  ['#/progress', [/Loading your takes/]],
  ['#/privacy', [/Where it goes/, /TRANSCRIBE_AUDIO=false/, /PRESAGE_TELEMETRY/]],
  ['#/setup', [/What are you singing/, /Before you start/, /I understand and agree/]],
  ['#/sessions', [/Loading sessions/]],
  ['#/report/abc', [/Loading your breath map/]],
  ['#/live/abc', [/./]],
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
