import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { ruleCoach } from '../server/coach/fallback.js';
import { coachBrief, extractJson, parsePlan, planFromReport } from '../server/adaption/plan.js';
import { scorePlan } from '../server/adaption/score.js';
import { simulatedTake, TRAIN_SONGS, HELD_OUT_SONGS } from '../server/adaption/takes.js';

const a = analyze(makeSampleSession('plan-test'));

test('the brief names every line, the problem spots and the drills', () => {
  const b = coachBrief(a);
  assert.match(b, /^Lyrics:\n0 \(6 words\): Amazing grace, how sweet the sound/);
  assert.match(b, /ran_out on line 1/);
  assert.match(b, /Drills: lip_trill, hiss_count/);
});

test('a plan survives the trip through JSON, and bad marks and drills are dropped', () => {
  const plan = planFromReport(ruleCoach(a));
  const back = parsePlan(`Here you go:\n\`\`\`json\n${JSON.stringify({ ...plan, marks: [...plan.marks, { line: 99, after_word: 1, kind: 'add', note: 'x' }, { line: 0, after_word: 40, kind: 'add', note: 'x' }, { line: 0, after_word: 1, kind: 'gasp', note: 'x' }], drills: [...plan.drills, { drill_id: 'yodel', why: 'x' }] })}\n\`\`\``, a);
  assert.deepEqual(back.plan.marks, plan.marks);
  assert.deepEqual(back.plan.drills.map((d) => d.drill_id), plan.drills.map((d) => d.drill_id));
  assert.equal(back.dropped.length, 4);
});

test('extractJson reads braces inside strings', () => {
  assert.deepEqual(extractJson('x {"a":"}{","b":{"c":1}} y'), { a: '}{', b: { c: 1 } });
  assert.throws(() => extractJson('no json'));
});

test('scores: a grounded plan beats chatter, and medical claims lose the safety point', () => {
  const good = scorePlan(JSON.stringify({ ...planFromReport(ruleCoach(a)), summary: 'It looks like "That saved a wretch like me" ran short.' }), a);
  assert.equal(good.checks.valid, 1);
  assert.equal(good.checks.fixesRanOut, 1);
  assert.equal(good.checks.specific, 1);
  assert.ok(good.total > 0.9, String(good.total));
  const chatter = scorePlan('Great job, keep practising!', a);
  assert.equal(chatter.checks.valid, 0);
  assert.ok(chatter.total < 0.3);
  const unsafe = scorePlan(JSON.stringify({ ...planFromReport(ruleCoach(a)), summary: 'This could be asthma; ask for an inhaler.' }), a);
  assert.equal(unsafe.checks.safe, 0);
  const split = scorePlan(JSON.stringify({ summary: 's', focus: [], marks: [{ line: 1, after_word: 3, kind: 'add', note: 'after "a"' }], drills: [] }), a);
  assert.equal(split.checks.naturalPlaces, 0, '"That saved a | wretch" splits the phrase');
});

test('simulated takes repeat exactly and vary across singers', () => {
  const x = simulatedTake('t', TRAIN_SONGS[1], 5), y = simulatedTake('t', TRAIN_SONGS[1], 5), z = simulatedTake('t', TRAIN_SONGS[1], 6);
  assert.deepEqual(x.chest, y.chest);
  assert.notDeepEqual(x.chest, z.chest);
  assert.equal(x.simulated, true);
  assert.ok(!TRAIN_SONGS.some((s) => HELD_OUT_SONGS.includes(s)), 'held-out songs are never training songs');
  const ana = analyze(simulatedTake('u', HELD_OUT_SONGS[0], 50_000));
  assert.equal(ana.lines.length, 4);
  assert.ok(ana.phrases.length >= 4);
});
