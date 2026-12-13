import { test } from 'node:test';
import assert from 'node:assert/strict';
const p = '../web/src/lib/breathCycle.js';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const B: any = await import(p);

test('breath loop: belly fills on the inhale, voice only while singing, air drains, loops', () => {
  const at = (t: number) => B.breathCycle(t);
  assert.equal(at(0.1).phase, 'in');
  assert.ok(at(B.CYCLE.inhaleSec - 0.01).belly > 0.95);
  assert.ok(at(B.CYCLE.inhaleSec - 0.01).chest < 0.3, 'mostly belly');
  assert.equal(at(B.CYCLE.inhaleSec + 1).phase, 'out');
  assert.ok(at(B.CYCLE.inhaleSec + 1).voice > 0.9);
  assert.ok(at(1).voice < 0.1);
  let prev = 2;
  for (let t = B.CYCLE.inhaleSec; t < B.PERIOD; t += 0.2) { const b = at(t).belly; assert.ok(b <= prev + 1e-9); prev = b; }
  assert.ok(at(B.PERIOD - 0.01).belly < 0.05);
  assert.deepEqual(at(0.5), at(0.5 + B.PERIOD * 3));
  assert.deepEqual(at(-0.5), at(B.PERIOD - 0.5));
});
