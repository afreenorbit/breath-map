/**
 * "Low and slow": the breathing game in the trainer. Presage watches the camera; each round is six breaths.
 * A breath earns a star when the belly leads it (the low breath singers want) and another when the
 * breath out takes at least half again as long as the breath in, and 3 s or more (the slow release a
 * long phrase needs). Built on the same breath reader as the live coach. A practice game, not a test.
 */
import type { TracePoint } from '../../../shared/types.js';
import { BELLY_LED, combine, findBreaths, type LiveBreath } from './liveCoach.js';

export const ROUND = 6;
export const SLOW_RATIO = 1.5;
export const SLOW_MIN_SEC = 3;
/** A breath out still going after this long is scored as finished. */
export const MAX_OUT_SEC = 10;

export interface ScoredBreath {
  start: number;
  belly: number;
  inSec: number;
  /** Seconds of breathing out; null while it is still going and not yet long enough to score. */
  outSec: number | null;
  low: boolean;
  slow: boolean | null;
  stars: number;
}

export interface Round { scored: ScoredBreath[]; stars: number; done: boolean }

/** Scores the breaths that started after `since` (seconds), up to ROUND of them. */
export function scoreRound(breaths: LiveBreath[], traceEnd: number, since: number): Round {
  const mine = breaths.filter((b) => b.start >= since).slice(0, ROUND);
  const scored = mine.map((b): ScoredBreath => {
    const inSec = Math.max(0.1, b.peak - b.start);
    const next = breaths[breaths.indexOf(b) + 1];
    const sofar = (next ? next.start : traceEnd) - b.peak;
    const slowEnough = sofar >= Math.max(SLOW_MIN_SEC, inSec * SLOW_RATIO);
    // Known once the next breath starts, once it is long enough to count, or once it has gone on for MAX_OUT_SEC.
    const outSec = next || slowEnough || sofar >= MAX_OUT_SEC ? Math.max(0, sofar) : null;
    const slow = outSec === null ? null : outSec >= Math.max(SLOW_MIN_SEC, inSec * SLOW_RATIO);
    const low = b.belly >= BELLY_LED;
    return { start: b.start, belly: b.belly, inSec, outSec, low, slow, stars: (low ? 1 : 0) + (slow ? 1 : 0) };
  });
  const stars = scored.reduce((a, s) => a + s.stars, 0);
  return { scored, stars, done: scored.length === ROUND && scored.every((s) => s.outSec !== null) };
}

/**
 * Where the breath is now, 0 (all out) to 1 (top of a full breath), against the last 20 s of traces,
 * and how much of the latest movement is the belly: drives the lantern on screen.
 */
export function lanternNow(chest: TracePoint[], belly: TracePoint[]): { height: number; belly: number } | null {
  const pts = combine(chest, belly);
  if (pts.length < 10) return null;
  const end = pts[pts.length - 1].t;
  const recent = pts.filter((p) => p.t >= end - 20);
  const s = recent.map((p) => p.s).sort((a, b) => a - b);
  const lo = s[Math.floor(s.length * 0.05)], hi = s[Math.floor(s.length * 0.95)];
  if (!(hi > lo)) return null;
  const cur = recent[recent.length - 1];
  const back = recent.find((p) => p.t >= end - 1.5) ?? recent[0];
  const dc = Math.abs(cur.c - back.c), db = Math.abs(cur.b - back.b);
  return { height: Math.min(1, Math.max(0, (cur.s - lo) / (hi - lo))), belly: dc + db > 0 ? db / (dc + db) : 0.5 };
}

/** The round so far, straight from the traces. `since` is when the round started, in trace seconds. */
export function playRound(chest: TracePoint[], belly: TracePoint[], since: number): Round {
  const { breaths } = findBreaths(chest, belly, { windowSec: 120 });
  return scoreRound(breaths, belly[belly.length - 1]?.t ?? since, since);
}
