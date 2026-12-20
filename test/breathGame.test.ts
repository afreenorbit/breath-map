import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreRound, playRound, lanternNow, ROUND } from '../web/src/lib/breathGame.js';
import type { LiveBreath } from '../web/src/lib/liveCoach.js';

const b = (start: number, inSec: number, belly: number): LiveBreath => ({ start, peak: start + inSec, belly, depth: 1 });

test('game: a star for a belly breath, another for a slow breath out', () => {
  const breaths = [b(1, 2, 0.8), b(10, 2, 0.3), b(13, 2, 0.7)];
  const r = scoreRound(breaths, 20, 0);
  assert.deepEqual(r.scored.map((s) => [s.low, s.slow, s.stars]), [[true, true, 2], [false, false, 0], [true, true, 2]]);
  assert.equal(r.stars, 4);
  assert.equal(r.done, false);
});

test('game: a breath out still going is not scored until it is long enough', () => {
  const r = scoreRound([b(1, 2, 0.8)], 4, 0); // 1 s out so far
  assert.equal(r.scored[0].outSec, null);
  assert.equal(r.scored[0].slow, null);
  assert.equal(r.scored[0].stars, 1);
});

test('game: breaths before the round started do not count, and a round is six breaths', () => {
  const breaths = Array.from({ length: 9 }, (_, i) => b(i * 8, 2, 0.9));
  const r = scoreRound(breaths, 200, 8);
  assert.equal(r.scored.length, ROUND);
  assert.equal(r.scored[0].start, 8);
  assert.ok(r.done);
  assert.equal(r.stars, 12);
});

test('game: reads breaths and the lantern straight from the traces', () => {
  const chest = [], belly = [];
  for (let i = 0; i <= 600; i++) {
    const t = i / 10, ph = (t % 8) / 8; // 2.4 s in, 5.6 s out
    const shape = ph < 0.3 ? ph / 0.3 : 1 - (ph - 0.3) / 0.7;
    belly.push({ t, v: shape }); chest.push({ t, v: 0.1 * shape });
  }
  const r = playRound(chest, belly, 0);
  assert.equal(r.scored.length, ROUND);
  assert.ok(r.scored.slice(0, 5).every((s) => s.stars === 2), JSON.stringify(r.scored));
  const l = lanternNow(chest, belly)!;
  assert.ok(l.height >= 0 && l.height <= 1);
  assert.ok(l.belly > 0.8);
});
