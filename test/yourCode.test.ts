/**
 * Tests for the support score, warm-up choice and report line
 * (server/analysis/yourCode.ts and web/src/yourCode/encouragement.ts).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { breathSupportScore, pickWarmup } from '../server/analysis/yourCode.js';

const a = analyze(makeSampleSession('yours'));
const { supportScore: _s, ...stats } = a.stats;

test('breathSupportScore: 0-100 for a real take, null for too little singing', () => {
  const s = breathSupportScore(a.phrases, a.inhales, stats);
  assert.equal(typeof s, 'number');
  assert.ok(s! >= 0 && s! <= 100);
  assert.equal(breathSupportScore(a.phrases.slice(0, 2), a.inhales, stats), null);
});

test('breathSupportScore: fewer run-outs scores higher', () => {
  const fixed = a.phrases.map((p) => ({ ...p, ranOut: false }));
  assert.ok(breathSupportScore(fixed, a.inhales, { ...stats, ranOutCount: 0 })! > breathSupportScore(a.phrases, a.inhales, stats)!);
});

test('pickWarmup: chest breathing gets the belly drill, running out gets the hiss', () => {
  assert.equal(pickWarmup(['chest_breathing']), 'belly_book');
  assert.equal(pickWarmup(['ran_out']), 'hiss_count');
  assert.equal(pickWarmup([]), 'lip_trill');
});

test('breathSupportScore: no breathing data means no score, and chest breathing scores lower', () => {
  assert.equal(breathSupportScore(a.phrases, [], stats), null);
  const chesty = breathSupportScore(a.phrases, a.inhales, { ...stats, bellyShare: 0.2 })!;
  const belly = breathSupportScore(a.phrases, a.inhales, { ...stats, bellyShare: 0.8 })!;
  assert.ok(belly - chesty >= 20, `${chesty} -> ${belly}`);
});

test('pickWarmup: root cause first, then gasps, then short phrases', () => {
  assert.equal(pickWarmup(['ran_out', 'chest_breathing']), 'belly_book');
  assert.equal(pickWarmup(['catch_breath', 'short_phrases']), 'staggered_sips');
  assert.equal(pickWarmup(['short_phrases']), 'sirens');
});

const ep = '../web/src/yourCode/encouragement.js';
const { encouragement }: { encouragement: (s: typeof a.stats) => string | null } = await import(ep);

test('encouragement: celebrates first, then one thing to try, for every kind of take', () => {
  const base = { ...a.stats };
  const cases = [
    { ...base, ranOutCount: 0, bellyShare: 0.75 },
    { ...base, ranOutCount: 0, bellyShare: 0.4 },
    { ...base, ranOutCount: 2, longestPhraseSec: 9 },
    { ...base, ranOutCount: 1, longestPhraseSec: 4, bellyShare: 0.7 },
    { ...base, ranOutCount: 1, longestPhraseSec: 4, bellyShare: 0.4, catchBreaths: 3 },
    { ...base, ranOutCount: 1, longestPhraseSec: 4, bellyShare: 0.4, catchBreaths: 0 },
    { ...base, breaths: 0 },
    { ...base, singingSec: 2 },
  ];
  const lines = cases.map((c) => encouragement(c)!);
  for (const l of lines) { assert.ok(l && l.length > 30 && l.length < 200, l); assert.doesNotMatch(l, /undefined|NaN/); }
  assert.equal(new Set(lines).size, lines.length, 'each kind of take gets its own line');
  assert.match(lines[2], /9\.0s/);
  assert.match(lines[2], /2 lines where you ran out/);
  assert.match(lines[3], /1 line where you ran out/);
});
