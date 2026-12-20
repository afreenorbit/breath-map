/**
 * The breath finder against real singing (URSing fixtures): it must stay above its floors,
 * the microphone must help, and the help must not be circular (wrong windows score worse).
 * Plus the camera + microphone rules on made-up traces.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FLOORS, loadFixtures, pooled, regressions, songAccuracy } from '../server/eval/accuracy.js';
import { buildSignal, findInhales, fuseWithVoice } from '../server/analysis/breath.js';
import { readingQuality, coverage } from '../server/analysis/quality.js';
import { adviceFor, READINESS_ADVICE } from '../shared/readiness.js';
import type { RawSession, TracePoint } from '../shared/types.js';

test('URSing: camera + microphone stays above the accuracy floors and beats both the camera alone and the control', () => {
  const fx = loadFixtures();
  assert.ok(fx.length >= 8, 'the eight URSing songs in test/fixtures');
  const rows = fx.map(songAccuracy);
  const p = pooled(rows);
  assert.deepEqual(regressions(p), []);
  assert.ok(p.fused.recall > p.camera.recall, 'the microphone finds breaths the camera alone misses');
  assert.ok(p.fused.precision >= p.camera.precision, 'and places them in silent gaps');
  assert.ok(p.fused.recall - p.control.recall >= FLOORS.overControl, 'the right silent windows matter: wrong ones score lower');
  for (const r of rows) assert.ok(r.fused.recall >= r.camera.recall, `${r.song}: the microphone never loses a gap the camera found`);
});

test('URSing ACGN: the numbers published in the README', () => {
  const acgn = loadFixtures().find((f) => f.song === 'ACGN');
  assert.ok(acgn);
  const r = songAccuracy(acgn);
  assert.equal(`${r.camera.gapsWithInhale}/${r.camera.gaps} ${r.camera.inhalesInGaps}/${r.camera.inhales}`, '3/9 7/10');
  assert.equal(`${r.fused.gapsWithInhale}/${r.fused.gaps} ${r.fused.inhalesInGaps}/${r.fused.inhales}`, '7/9 11/12');
});

// 30 s of slow breathing: a big rise every 6 s, flat in between.
const flat = (n: number, f: (t: number) => number): TracePoint[] => Array.from({ length: n }, (_, i) => ({ t: i / 10, v: f(i / 10) }));
const breath = (t: number) => { const k = t % 6; return k < 1.5 ? k / 1.5 : Math.max(0, 1 - (k - 1.5) / 4.5); };

test('fusion: a silent window with no camera movement stays empty (the microphone never invents a breath)', () => {
  const chest = flat(300, () => 0), belly = flat(300, () => 0);
  const sig = buildSignal(chest, belly, 30, () => false);
  const out = fuseWithVoice(sig, [], [{ start: 5, end: 6 }, { start: 12, end: 13 }]);
  assert.equal(out.length, 0);
});

test('fusion: a camera rise that starts mid-phrase is placed in the silent window it passes through', () => {
  const belly = flat(300, breath);
  const chest = flat(300, (t) => 0.2 * breath(t));
  // Singing everywhere except 0.4 s windows that sit 0.8 s into each rise.
  const gaps = [0, 6, 12, 18, 24].map((s) => ({ start: s + 0.8, end: s + 1.2 }));
  const singing = (t: number) => !gaps.some((g) => t >= g.start && t <= g.end);
  const sig = buildSignal(chest, belly, 30, singing);
  const camera = findInhales(sig, singing);
  assert.ok(camera.length >= 4);
  const fused = fuseWithVoice(sig, camera, gaps);
  for (const g of gaps.slice(1)) assert.ok(fused.some((i) => i.start >= g.start && i.start <= g.end), `a breath in ${g.start}-${g.end}`);
  assert.ok(fused.filter((i) => i.via === 'camera+mic').length >= 3, 'timed by the microphone');
  assert.ok(fused.every((i) => i.chestShare < 0.5), 'still mostly belly');
});

test('reading quality: coverage, readiness advice, and the level', () => {
  assert.equal(coverage([0, 0.5, 1, 1.5, 2], 2), 1);
  assert.equal(coverage([0, 0.5, 3, 3.5], 4), 0.25, 'a 2.5 s hole is not covered');
  const s = { chest: flat(300, breath), belly: [], reading: { framesSent: 700, framesFailed: 0, stalls: 1, codes: { '0': 60, '7': 40 } } } as unknown as RawSession;
  const q = readingQuality(s, [{ start: 1, peak: 2, depth: 1, chestShare: 0.2, catchBreath: false, inGap: true, via: 'camera+mic' }], 30);
  assert.equal(q.okShare, 0.6);
  assert.equal(q.issues[0].code, 7);
  assert.match(q.issues[0].advice, /chest isn't in view/);
  assert.equal(q.timedByMic, 1);
  assert.equal(q.level, 'fair');
});

test('readiness advice covers every Presage code a singer can fix', () => {
  for (const code of [1, 2, 3, 5, 6, 7, 10, 11, 12, 13, 14, 15, 16, 17]) assert.ok(READINESS_ADVICE[code], `advice for ${code}`);
  assert.equal(adviceFor(99, 'Presage text'), 'Presage text');
});
