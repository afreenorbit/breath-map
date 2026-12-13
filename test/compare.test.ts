import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { compareTakes, lineCurve, CURVE_POINTS } from '../shared/compare.js';

const sample = () => analyze(makeSampleSession('cmp'));

test('the same take compared with itself is the same on every line', () => {
  const a = sample();
  const c = compareTakes(a, structuredClone(a));
  assert.equal(c.better, 0);
  assert.equal(c.worse, 0);
  assert.ok(c.lines.every((l) => l.verdict === 'same' || l.verdict === 'missing'));
  assert.match(c.headline, /about the same/);
  assert.ok(c.stats.every((s) => s.improved === null));
});

test('a line you stopped running out on is better; stats show the direction', () => {
  const a = sample();
  const ranOutLine = a.lines.find((l) => l.phraseIndexes.some((i) => a.phrases[i].ranOut))!;
  assert.ok(ranOutLine, 'sample has a line where air ran out');
  const b = structuredClone(a);
  for (const i of ranOutLine.phraseIndexes) { b.phrases[i].ranOut = false; b.phrases[i].airAtEnd = 0.4; }
  b.stats.ranOutCount = a.stats.ranOutCount - 1;
  b.stats.bellyShare = a.stats.bellyShare + 0.1;
  const c = compareTakes(a, b);
  const row = c.lines.find((l) => l.text === ranOutLine.text)!;
  assert.equal(row.verdict, 'better');
  assert.match(row.why, /without running out/);
  assert.equal(c.better, 1);
  assert.equal(c.stats.find((s) => s.key === 'ranOut')!.improved, true);
  assert.equal(c.stats.find((s) => s.key === 'belly')!.improved, true);
  assert.match(c.headline, /1 line got better, and none got worse/);
  // and the other way round it is worse
  assert.equal(compareTakes(b, a).lines.find((l) => l.text === ranOutLine.text)!.verdict, 'worse');
});

test('lines are matched by their words even when a take skips a line', () => {
  const a = sample();
  const b = structuredClone(a);
  b.lines = b.lines.slice(1).map((l, i) => ({ ...l, index: i }));
  const c = compareTakes(a, b);
  assert.equal(c.lines[0].verdict, 'missing');
  assert.match(c.lines[0].why, /second take/);
  assert.ok(c.lines.slice(1).every((l) => l.verdict === 'same'), 'the rest still line up');
});

test('each line air curve is stretched to the same number of points, 0..1', () => {
  const a = sample();
  const i = a.lines.findIndex((l) => l.start !== null);
  const cv = lineCurve(a, i);
  assert.equal(cv.length, CURVE_POINTS);
  assert.ok(cv.every((v) => v >= 0 && v <= 1));
  assert.deepEqual(lineCurve({ ...a, curve: [] }, i), []);
});
