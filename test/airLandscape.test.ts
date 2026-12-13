import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
const p = '../web/src/lib/airLandscape.js';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const L: any = await import(p);

test('air landscape: wall spans the song, heights follow the air curve, markers line up', () => {
  const s = makeSampleSession('land');
  const a = analyze(s);
  const g = L.buildLandscape(a, s.durationSec);
  assert.equal(g.wall.length, (a.curve.length - 1) * 18);
  assert.equal(g.wallColor.length, g.wall.length);
  const xs = Array.from(g.edge as Float32Array).filter((_, i) => i % 3 === 0);
  assert.ok(Math.min(...xs) >= -L.SPAN / 2 - 1e-6 && Math.max(...xs) <= L.SPAN / 2 + 1e-6);
  const ys = Array.from(g.edge as Float32Array).filter((_, i) => i % 3 === 1);
  assert.ok(Math.max(...ys) <= L.AIR_H * 1.6 && Math.min(...ys) >= 0);
  assert.ok(!Array.from(g.wall as Float32Array).some(Number.isNaN));
  assert.equal(g.phrases.length, a.phrases.length);
  assert.equal(g.breaths.length, a.inhales.length);
  assert.equal(g.ranOut.length, a.stats.ranOutCount);
  for (const b of g.breaths) assert.ok(b.belly >= 0 && b.belly <= 1);
  assert.equal(g.xOf(0), -L.SPAN / 2);
});

test('air colour: gold when full, red when nearly empty', () => {
  const [r1, g1] = L.airColor(1), [r0, g0] = L.airColor(0.05);
  assert.ok(g1 > 0.7 && r1 > 0.9);
  assert.ok(r0 === 1 && g0 < 0.4);
});

test('empty curve still builds a flat floor', () => {
  const s = makeSampleSession('land2');
  const a = analyze(s);
  a.curve = [];
  const g = L.buildLandscape(a, 30);
  assert.equal(g.wall.length, 18);
});
