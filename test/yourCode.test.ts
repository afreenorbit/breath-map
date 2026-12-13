/**
 * Tests for the parts YOU write for LaunchHacks (server/analysis/yourCode.ts and
 * web/src/yourCode/encouragement.ts). They are skipped until you start:
 * remove `{ skip: true }` and make them pass.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { breathSupportScore, pickWarmup } from '../server/analysis/yourCode.js';

const a = analyze(makeSampleSession('yours'));
const { supportScore: _s, ...stats } = a.stats;

test('breathSupportScore: 0-100 for a real take, null for too little singing', { skip: true }, () => {
  const s = breathSupportScore(a.phrases, a.inhales, stats);
  assert.equal(typeof s, 'number');
  assert.ok(s! >= 0 && s! <= 100);
  assert.equal(breathSupportScore(a.phrases.slice(0, 2), a.inhales, stats), null);
});

test('breathSupportScore: fewer run-outs scores higher', { skip: true }, () => {
  const fixed = a.phrases.map((p) => ({ ...p, ranOut: false }));
  assert.ok(breathSupportScore(fixed, a.inhales, { ...stats, ranOutCount: 0 })! > breathSupportScore(a.phrases, a.inhales, stats)!);
});

test('pickWarmup: chest breathing gets the belly drill, running out gets the hiss', { skip: true }, () => {
  assert.equal(pickWarmup(['chest_breathing']), 'belly_book');
  assert.equal(pickWarmup(['ran_out']), 'hiss_count');
  assert.equal(pickWarmup([]), 'lip_trill');
});
