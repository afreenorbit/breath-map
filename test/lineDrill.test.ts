import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { ruleCoach } from '../server/coach/fallback.js';

const p = '../web/src/lib/lineDrill.js';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const D: any = await import(p); // typed in the web tsconfig; the Node type check must not follow it

const sample = () => { const s = makeSampleSession('drill'); s.analysis = analyze(s); s.coach = ruleCoach(s.analysis); return s; };

/** Feeds a fake microphone: 1.3 s of room noise, then the given [loud?, seconds] pieces at 50 Hz. */
function feed(seg: { push(t: number, r: number): any; finish(): any }, pieces: [boolean, number, ((f: number) => number)?][]) {
  let t = 0, out = null;
  const step = 0.02;
  for (let i = 0; i < 65; i++) { seg.push(t, 0.004 + (i % 3) * 0.001); t += step; }
  for (const [loud, sec, shape] of pieces) {
    const n = Math.round(sec / step);
    for (let i = 0; i < n; i++) {
      const r = loud ? (shape ? shape(i / n) : 0.2 + 0.01 * Math.sin(i)) : 0.004;
      out = seg.push(t, r) ?? out; t += step;
    }
  }
  return out ?? seg.finish();
}

test('plan for a line splits at the coach marks and covers the whole line', () => {
  const s = sample();
  const a = s.analysis!;
  const li = D.suggestLine(a);
  assert.ok(a.lines[li]!.phraseIndexes.some((i) => a.phrases[i]!.ranOut), 'suggests the first line you ran out on');
  const plan: { chunks: { text: string; targetSec: number }[]; breathAfter: number[]; words: string[]; lineSec: number } = D.planForLine(a, s.coach!.marks, li);
  assert.equal(plan.chunks.length, plan.breathAfter.length + 1);
  assert.equal(plan.chunks.map((c) => c.text).join(' '), plan.words.join(' '));
  const sum = plan.chunks.reduce((x, c) => x + c.targetSec, 0);
  assert.ok(Math.abs(sum - plan.lineSec) < 0.6, `${sum} vs ${plan.lineSec}`);
  assert.throws(() => D.planForLine(a, s.coach!.marks, 999), /No line 1000/);
});

test('plan without timings falls back to syllables', () => {
  const s = sample();
  const a = structuredClone(s.analysis!);
  const line = a.lines[0]!;
  line.start = null; line.end = null; line.words.forEach((w) => { w.start = null; w.end = null; });
  const plan = D.planForLine(a, [{ lineIndex: 0, afterWord: 2, kind: 'add', note: '' }], 0);
  assert.equal(plan.original, null);
  assert.equal(plan.chunks.length, 2);
  const syl = line.words.reduce((x: number, w: { text: string }) => x + D.syllables(w.text), 0);
  assert.equal(plan.lineSec, Math.round(syl * D.DEFAULT_SEC_PER_SYLLABLE * 10) / 10);
});

test('segmenter finds two phrases with a breath between, and ends after a long quiet', () => {
  const seg = new D.VoiceSegmenter();
  const att = feed(seg, [[true, 2], [false, 0.4], [true, 3], [false, 2]]);
  assert.ok(att);
  assert.equal(att.segments.length, 2);
  assert.ok(Math.abs(att.segments[0]!.end - att.segments[0]!.start - 2) < 0.15);
  assert.ok(Math.abs(att.segments[1]!.end - att.segments[1]!.start - 3) < 0.15);
  assert.equal(seg.state, 'done');
  // a tiny dip shorter than a breath does not split the phrase
  const seg2 = new D.VoiceSegmenter();
  assert.equal(feed(seg2, [[true, 1], [false, 0.1], [true, 1], [false, 2]])!.segments.length, 1);
});

test('fading tone is detected; steady tone is not', () => {
  const seg = new D.VoiceSegmenter();
  const att = feed(seg, [[true, 3, (f) => 0.3 * (1 - f) + 0.02], [false, 2]])!;
  assert.ok(att.segments[0]!.fade >= 0.5, String(att.segments[0]!.fade));
  const seg2 = new D.VoiceSegmenter();
  assert.ok(feed(seg2, [[true, 3], [false, 2]])!.segments[0]!.fade < 0.2);
});

test('scoring: breathing at the marks scores high, extra or missing breaths are called out', () => {
  const plan = {
    lineIndex: 0, words: 'a b c d e f'.split(' '), breathAfter: [3], ranOutAfter: [], original: null, lineSec: 6,
    chunks: [{ from: 0, to: 3, text: 'a b c', syllables: 3, targetSec: 3 }, { from: 3, to: 6, text: 'd e f', syllables: 3, targetSec: 3 }],
  };
  const seg = (start: number, end: number, fade = 0) => ({ start, end, steadiness: 90, fade });
  const good = D.scoreAttempt(plan, { start: 0, end: 6.4, segments: [seg(0, 3), seg(3.4, 6.4)] });
  assert.equal(good.matched, 1); assert.equal(good.extra, 0); assert.equal(good.missed, 0);
  assert.ok(good.score >= 90, String(good.score));
  assert.match(good.verdict, /exactly where/);
  assert.equal(good.chunks[1]!.sungSec, 3);

  const extra = D.scoreAttempt(plan, { start: 0, end: 7, segments: [seg(0, 1.5), seg(1.8, 3), seg(3.3, 6.3)] });
  assert.equal(extra.extra, 1);
  assert.match(extra.verdict, /added 1 breath/);
  assert.ok(extra.score < good.score);
  assert.equal(extra.chunks[0]!.sungSec, null, 'chunk lengths only when counts agree');

  const through = D.scoreAttempt(plan, { start: 0, end: 6, segments: [seg(0, 6, 0.7)] });
  assert.equal(through.missed, 1);
  assert.match(through.tip, /faded/);
  assert.ok(through.score < 50, String(through.score));
});

test('pace guide cursor walks the words at the plan tempo', () => {
  const plan = D.planForLine(sample().analysis!, [], 0);
  assert.equal(D.wordAt(plan, 0), 0);
  assert.equal(D.wordAt(plan, plan.lineSec + 5), plan.words.length);
  const mid = D.wordAt(plan, plan.lineSec / 2);
  assert.ok(mid > 0 && mid < plan.words.length);
});
