import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { ruleCoach } from '../server/coach/fallback.js';
import { runTool, TOOL_DEFS, type CoachDraft } from '../server/coach/tools.js';
import { breathPosition, suggestSplit, findProblems } from '../server/coach/context.js';
import { DRILLS } from '../server/coach/drills.js';

const a = analyze(makeSampleSession('coach-test'));

test('rule coach: valid marks, drills from the library, a ran-out mark on every line that ran out', () => {
  const r = ruleCoach(a);
  assert.equal(r.by, 'rules');
  for (const m of r.marks) {
    assert.ok(a.lines[m.lineIndex], `line ${m.lineIndex}`);
    assert.ok(m.afterWord >= 0 && m.afterWord <= a.lines[m.lineIndex].words.length);
  }
  assert.ok(r.drills.length >= 2 && r.drills.length <= 4);
  for (const d of r.drills) assert.ok(DRILLS[d.id]);
  const ranOutLines = new Set(a.phrases.filter((p) => p.ranOut).map((p) => p.lineIndex));
  for (const l of ranOutLines) assert.ok(r.marks.some((m) => m.lineIndex === l && m.kind === 'ran_out'), `line ${l}`);
  assert.ok(r.summary.length > 20);
});

test('suggested extra breaths never split "a | wretch"', () => {
  const line = a.lines[1]; // That saved a wretch like me
  const k = suggestSplit(line);
  assert.notEqual(line.words[k - 1].text.toLowerCase(), 'a');
  assert.equal(suggestSplit(a.lines[2]), 4); // after the comma in "I once was lost,"
});

test('a breath at the start of a line is drawn at the end of the line before', () => {
  const pos = breathPosition(a, a.lines[1].start! - 0.3)!;
  assert.equal(pos.lineIndex, 0);
  assert.equal(pos.afterWord, a.lines[0].words.length);
});

test('problems include run-outs, catch breaths and chest breathing', () => {
  const tags = new Set(findProblems(a).map((p) => p.tag));
  assert.ok(tags.has('ran_out'));
  assert.ok(tags.has('catch_breath'));
  assert.ok(tags.has('chest_breathing'));
});

test('tools: overview, detail, marks, drills, finish, and clear errors on bad input', () => {
  const draft: CoachDraft = { marks: [], drills: [], finished: false };
  const ov = runTool('get_overview', {}, a, draft) as { lines: unknown[] };
  assert.equal(ov.lines.length, a.lines.length);
  const det = runTool('get_line_detail', { line: 1 }, a, draft) as { words: unknown[] };
  assert.equal(det.words.length, 6);
  assert.throws(() => runTool('get_line_detail', { line: 99 }, a, draft), /No line/);
  assert.throws(() => runTool('place_breath_mark', { line: 1, after_word: 42, kind: 'add', note: 'x' }, a, draft), /after_word/);
  runTool('place_breath_mark', { line: 1, after_word: 2, kind: 'add', note: 'breathe' }, a, draft);
  runTool('place_breath_mark', { line: 1, after_word: 2, kind: 'move', note: 'updated' }, a, draft);
  assert.equal(draft.marks.length, 1);
  assert.equal(draft.marks[0].kind, 'move');
  assert.throws(() => runTool('prescribe_drill', { drill_id: 'yodel', why: '' }, a, draft), /Unknown drill/);
  runTool('prescribe_drill', { drill_id: 'hiss_count', why: 'ran out twice' }, a, draft);
  runTool('finish', { summary: 'Nice', focus: ['a', 'b', 'c', 'd'] }, a, draft);
  assert.equal(draft.finished, true);
  assert.equal(draft.focus!.length, 3);
  assert.throws(() => runTool('nope', {}, a, draft), /Unknown tool/);
  assert.equal(TOOL_DEFS.length, 6);
});

test('rule answers: line questions use the take\'s numbers, out-of-range lines and chest/belly are handled', async () => {
  const { ruleAnswer } = await import('../server/coach/fallback.js');
  const { makeSampleSession } = await import('../server/demo/sample.js');
  const { analyze } = await import('../server/analysis/analyze.js');
  const { ruleCoach } = await import('../server/coach/fallback.js');
  const a = analyze(makeSampleSession('qa'));
  const r = ruleCoach(a);
  const l2 = ruleAnswer(a, r, 'why did I run out on line 2?');
  assert.match(l2, /Line 2/);
  assert.match(l2, /ran out on "/);
  assert.match(ruleAnswer(a, r, 'what about line 1'), /fine|ran out/);
  assert.match(ruleAnswer(a, r, 'line 40?'), /no line 40/);
  assert.match(ruleAnswer(a, r, 'am I breathing from my belly?'), /from the belly/);
  assert.match(ruleAnswer(a, r, 'where did I run out of air?'), /ran out of air 3 times/);
  assert.match(ruleAnswer(a, r, 'hello'), /Ask me about a specific line/);
});
