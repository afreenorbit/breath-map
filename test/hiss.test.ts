import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HissTracker, steadiness, nextTarget } from '../web/src/lib/hiss.js';

function run(tracker: HissTracker, segments: [number, (t: number) => number][]) {
  const out = [];
  let t = 0;
  for (const [dur, f] of segments) {
    for (let k = 0; k < dur * 50; k++) { const r = tracker.push(t, f(t)); if (r) out.push(r); t += 0.02; }
  }
  return out;
}

test('hiss tracker: calibrates, times a 12 s hiss, ignores a cough', () => {
  const tr = new HissTracker();
  const noise = (t: number) => 0.004 + 0.002 * Math.sin(t * 13);
  const res = run(tr, [[2, noise], [0.3, () => 0.2], [1, noise], [12, (t) => 0.1 + 0.005 * Math.sin(t * 5)], [1, noise]]);
  assert.equal(res.length, 1, 'cough under 1 s is ignored');
  assert.ok(Math.abs(res[0].seconds - 12) < 0.3, `got ${res[0].seconds}`);
  assert.ok(res[0].steadiness > 90);
});

test('hiss tracker: a short dip does not end the hiss', () => {
  const tr = new HissTracker();
  const res = run(tr, [[1.5, () => 0.003], [4, () => 0.08], [0.2, () => 0.003], [4, () => 0.08], [1, () => 0.003]]);
  assert.equal(res.length, 1);
  assert.ok(Math.abs(res[0].seconds - 8.2) < 0.3, `got ${res[0].seconds}`);
});

test('steadiness and ladder', () => {
  assert.equal(steadiness([0.1, 0.1, 0.1, 0.1, 0.1]), 100);
  assert.ok(steadiness([0.02, 0.2, 0.05, 0.18, 0.01, 0.2]) < 40);
  assert.equal(nextTarget(0), 10);
  assert.equal(nextTarget(12.3), 15);
  assert.equal(nextTarget(15), 20);
});
