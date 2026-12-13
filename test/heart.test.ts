import { test } from 'node:test';
import assert from 'node:assert/strict';
import { heartSummary, heartLine, STABLE_PULSE_CONFIDENCE } from '../server/analysis/heart.js';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { runTool } from '../server/coach/tools.js';

const ph = (start: number, end: number, ranOut = false) => ({ index: 0, start, end, ranOut } as any);

test('heart summary uses only stable readings and finds settling nerves', () => {
  const pulse = [
    { t: 1, bpm: 140, confidence: 10 }, // unstable, ignored
    ...Array.from({ length: 60 }, (_, i) => ({ t: i + 2, bpm: 98 - i * 0.3, confidence: STABLE_PULSE_CONFIDENCE })),
  ];
  const h = heartSummary(pulse, [ph(5, 30), ph(35, 60)], 62)!;
  assert.equal(h.readings, 60);
  assert.ok(h.startBpm > h.endBpm + 10, `${h.startBpm} -> ${h.endBpm}`);
  assert.equal(h.peakBpm, 98);
  assert.ok(h.stableShare >= 0.98 && h.stableShare < 1);
  assert.match(heartLine(h), /settled from about \d+ to \d+/);
});

test('heart summary is null with too few stable readings, and compares hard lines', () => {
  assert.equal(heartSummary(undefined, [], 10), null);
  assert.equal(heartSummary([{ t: 1, bpm: 80, confidence: 90 }, { t: 2, bpm: 80, confidence: 5 }], [], 10), null);
  const pulse = Array.from({ length: 40 }, (_, i) => ({ t: i, bpm: i >= 20 && i <= 30 ? 92 : 80, confidence: 80 }));
  const h = heartSummary(pulse, [ph(0, 15), ph(22, 28, true)], 40)!;
  assert.equal(h.ranOutBpm, 92);
  assert.equal(h.otherBpm, 80);
  assert.match(heartLine(h), /about 12 higher around the lines where you ran out/);
});

test('the sample take carries heart rate into the analysis and the coach overview', async () => {
  const s = makeSampleSession('heart-sample');
  const a = analyze(s);
  assert.ok(a.heart, 'heart summary present');
  assert.ok(a.heart!.startBpm > a.heart!.endBpm, 'nerves settle in the sample');
  const o: any = runTool('get_overview', {}, a, { marks: [] } as any);
  assert.equal(o.heart.startBpm, a.heart!.startBpm);
  assert.match(o.heart.note, /never give medical advice/);
  delete s.pulse;
  assert.equal(analyze(s).heart, undefined);
});
