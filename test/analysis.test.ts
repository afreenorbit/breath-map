import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { percentile, swings, resample } from '../server/analysis/signal.js';
import { findPhrases } from '../server/analysis/phrases.js';
import { countSyllables, parseLyrics } from '../server/analysis/align.js';
import { evaluate, scoreInhales, breathGaps } from '../server/eval/clipCheck.js';

test('percentile and resample basics', () => {
  assert.equal(percentile([1, 2, 3, 4, 5], 50), 3);
  assert.deepEqual(resample([{ t: 0, v: 0 }, { t: 1, v: 10 }], 0.5, 1), [0, 5, 10]);
});

test('swings ignores small wiggles and finds big breaths', () => {
  const x = Array.from({ length: 200 }, (_, i) => Math.sin(i / 10) + 0.05 * Math.sin(i * 3));
  const ext = swings(x, 0.5);
  assert.ok(ext.length >= 5 && ext.length <= 8, `got ${ext.length}`);
  for (let k = 1; k < ext.length; k++) assert.notEqual(ext[k].kind, ext[k - 1].kind);
});

test('syllable counting is roughly right', () => {
  assert.equal(countSyllables('amazing'), 3);
  assert.equal(countSyllables('grace'), 1);
  assert.equal(countSyllables('believed'), 2);
  assert.equal(parseLyrics('a b\n\n[Chorus]\nc').length, 2);
});

test('phrases are found from loudness, short gaps merged', () => {
  const rms = [];
  for (let i = 0; i < 500; i++) {
    const t = i / 50;
    const on = (t > 1 && t < 3) || (t > 3.1 && t < 4) || (t > 6 && t < 8.5);
    rms.push({ t, rms: on ? 0.3 : 0.01 });
  }
  const p = findPhrases(rms, 10);
  assert.equal(p.length, 2);
  assert.ok(Math.abs(p[0].start - 1) < 0.1 && Math.abs(p[0].end - 4) < 0.1);
});

test('sample session: finds the breaths, the run-outs and the catch breath', () => {
  const s = makeSampleSession('sample-test');
  const a = analyze(s);
  assert.equal(a.hasBreathing, true);
  assert.equal(a.alignment, 'words');
  assert.equal(a.phrases.length, 9);
  assert.deepEqual(a.phrases.filter((p) => p.ranOut).map((p) => p.lineIndex), [1, 6, 7]);
  assert.ok(a.inhales.length >= 9);
  assert.ok(a.stats.catchBreaths >= 2);
  // "I once was lost, | but now am found" is one line sung as two phrases
  assert.equal(a.phrases[2].lineIndex, 2);
  assert.equal(a.phrases[3].lineIndex, 2);
  assert.equal(a.curve.length > 100, true);
});

test('without breathing data nothing is flagged as ran out', () => {
  const s = makeSampleSession('nobreath');
  s.chest = []; s.belly = [];
  const a = analyze(s);
  assert.equal(a.hasBreathing, false);
  assert.equal(a.inhales.length, 0);
  assert.equal(a.stats.ranOutCount, 0);
  assert.equal(a.phrases.length, 9);
});

test('without word timings lyrics are aligned by syllables', () => {
  const s = makeSampleSession('nowords');
  delete s.words;
  const a = analyze(s);
  assert.equal(a.alignment, 'syllables');
  assert.ok(a.lines.every((l) => l.start !== null));
  assert.equal(a.lines[0].phraseIndexes[0], 0);
});

test('clip check scores breaths against the silent gaps', () => {
  const s = makeSampleSession('clip');
  const r = evaluate(s.chest, s.belly, s.rms, { searchOffset: false });
  assert.ok(r.score.recall >= 0.85, `recall ${r.score.recall}`);
  assert.ok(r.score.precision >= 0.85, `precision ${r.score.precision}`);
  // shifting the traces by 2 s breaks it, and the offset search recovers it
  const shifted = s.chest.map((p) => ({ t: p.t + 2, v: p.v }));
  const shiftedB = s.belly.map((p) => ({ t: p.t + 2, v: p.v }));
  const bad = evaluate(shifted, shiftedB, s.rms, { searchOffset: false });
  const fixed = evaluate(shifted, shiftedB, s.rms, { searchOffset: true });
  assert.ok(fixed.score.precision > bad.score.precision);
  assert.ok(Math.abs(fixed.score.offsetSec + 2) <= 0.5, `offset ${fixed.score.offsetSec}`);
});

test('scoreInhales counts hits within tolerance', () => {
  const gaps = breathGaps([{ start: 0, end: 2, meanLoudness: 1 }, { start: 3, end: 5, meanLoudness: 1 }]);
  const s = scoreInhales([{ start: 2.1, peak: 2.8 }, { start: 4, peak: 4.5 }], gaps);
  assert.equal(s.gaps, 1);
  assert.equal(s.gapsWithInhale, 1);
  assert.equal(s.precision, 0.5);
});
