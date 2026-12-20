import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBreaths, holdCue, readLive, voiceNow, CUES } from '../web/src/lib/liveCoach.js';

const FPS = 10;
/** Breaths every `period` s; `bellyAmp` and `chestAmp` set how much each trace rises on an inhale. */
function traces(sec: number, period: number, bellyAmp: number, chestAmp: number, t0 = 0) {
  const chest = [], belly = [];
  for (let i = 0; i <= sec * FPS; i++) {
    const t = t0 + i / FPS;
    // quick inhale (first 30% of the cycle), slow exhale
    const ph = (t % period) / period;
    const shape = ph < 0.3 ? ph / 0.3 : 1 - (ph - 0.3) / 0.7;
    belly.push({ t, v: bellyAmp * shape + 0.01 * Math.sin(t * 13) });
    chest.push({ t, v: chestAmp * shape + 0.01 * Math.cos(t * 11) });
  }
  return { chest, belly };
}
const silence = (sec: number) => Array.from({ length: sec * 50 }, (_, i) => ({ t: i / 50, rms: 0.003 }));

test('live: counts each inhale and how much of it came from the belly', () => {
  const { chest, belly } = traces(20, 4, 1, 0.25);
  const { breaths } = findBreaths(chest, belly);
  assert.ok(breaths.length >= 4 && breaths.length <= 5, `breaths ${breaths.length}`);
  for (const b of breaths) assert.ok(b.belly > 0.7, `belly share ${b.belly}`);
});

test('live: a chest breath reads as a chest breath and gets the belly cue', () => {
  const { chest, belly } = traces(13.5, 4, 0.2, 1); // ends just after an inhale peak (12 s + 1.2 s)
  const r = readLive(chest, belly, silence(14), 13.5);
  assert.ok(r.breaths.length >= 3);
  assert.ok(r.breaths.at(-1)!.belly < 0.3);
  assert.equal(r.cue?.kind, 'belly');
  assert.equal(r.streak, 0);
});

test('live: a good belly breath gets praise and builds a streak', () => {
  const { chest, belly } = traces(13.5, 4, 1, 0.15);
  const r = readLive(chest, belly, silence(14), 13.5);
  assert.equal(r.cue?.kind, 'good');
  assert.ok(r.streak >= 3);
});

test('live: singing on the last of the air gets the low-air cue', () => {
  // One breath at 0–1.2 s, then a slow fall for 9 s while singing.
  const chest = [], belly = [];
  for (let i = 0; i <= 100; i++) {
    const t = i / FPS;
    const v = t < 1.2 ? t / 1.2 : Math.max(0, 1 - (t - 1.2) / 8.8);
    belly.push({ t, v }); chest.push({ t, v: v * 0.2 });
  }
  const level = Array.from({ length: 500 }, (_, i) => ({ t: i / 50, rms: i / 50 < 1.4 ? 0.003 : 0.2 }));
  const r = readLive(chest, belly, level, 10);
  assert.ok(r.air !== null && r.air < 0.15, `air ${r.air}`);
  assert.ok(r.singing && r.phraseSec > 8);
  assert.equal(r.cue?.kind, 'low_air');
  assert.equal(r.cue?.text, CUES.low_air);
});

test('live: voice detection bridges short gaps and ends on a real rest', () => {
  const lvl = Array.from({ length: 500 }, (_, i) => {
    const t = i / 50;
    const on = (t > 2 && t < 5) || (t > 5.15 && t < 8); // 0.15 s gap at 5 s
    return { t, rms: on ? 0.2 : 0.004 };
  });
  const v = voiceNow(lvl, 7.9);
  assert.ok(v.singing);
  assert.ok(v.phraseSec > 5.5, `phrase ${v.phraseSec}`);
  assert.equal(voiceNow(lvl, 9.9).singing, false);
});

test('live: no breaths and no cue without a signal', () => {
  const r = readLive([], [], [], 3);
  assert.deepEqual(r.breaths, []);
  assert.equal(r.air, null);
  assert.equal(r.cue, null);
});

test('live: a cue stays up long enough to read, but low air cuts in', () => {
  const good = { kind: 'good' as const, text: CUES.good };
  const low = { kind: 'low_air' as const, text: CUES.low_air };
  const a = holdCue({ cue: null, at: 0 }, good, 1000);
  assert.ok(a.fresh);
  const b = holdCue(a, null, 2000);
  assert.equal(b.cue?.kind, 'good');
  const c = holdCue(b, low, 2100);
  assert.equal(c.cue?.kind, 'low_air');
  assert.ok(c.fresh);
  assert.equal(holdCue(c, null, 9000).cue, null);
});
