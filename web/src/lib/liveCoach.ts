/**
 * Live coaching from Presage's breathing traces, while the singer is still singing.
 *
 * Presage streams two traces from the camera: the upper (chest) and lower (belly) breathing motion.
 * This turns the last few seconds of them, plus the microphone level, into:
 *   - breaths: each inhale, with how much of the rise came from the belly,
 *   - air: how much of the last breath is left (0..1), from how far the traces have fallen since it,
 *   - a cue for the singer right now ("let the belly lead", "air is running low", "good low breath").
 * Pure functions of the samples, so they are unit tested and the live page and the breathing game agree.
 * Estimates for practice, not measurements.
 */
import type { TracePoint } from '../../../shared/types.js';

export interface LiveBreath {
  /** Start and top of the inhale, in seconds. */
  start: number;
  peak: number;
  /** Share of the rise that came from the belly trace (0..1). */
  belly: number;
  /** Size of the rise against the recent range of the traces (about 0..1). */
  depth: number;
}

export type CueKind = 'low_air' | 'belly' | 'good' | 'long_phrase';
export interface Cue { kind: CueKind; text: string }

export interface LiveRead {
  breaths: LiveBreath[];
  /** Air left from the last breath, 0..1; null before the first breath or without a signal. */
  air: number | null;
  singing: boolean;
  /** Seconds the voice has been going without a break. */
  phraseSec: number;
  /** Belly-led breaths in a row, counting back from the latest. */
  streak: number;
  cue: Cue | null;
}

export const CUES: Record<CueKind, string> = {
  low_air: 'Air is running low. Breathe at the next comma or line end.',
  belly: 'That breath was high in the chest. Let the belly drop out on the next one.',
  good: 'Good low breath. The belly led it.',
  long_phrase: 'Long phrase. Keep the ribs wide and let the air out slowly.',
};

/** Belly share at or above this makes a breath belly-led; below LOW_BELLY it reads as a chest breath. */
export const BELLY_LED = 0.55;
export const LOW_BELLY = 0.4;

/** Chest + belly on the belly trace's timestamps (the chest value interpolated), lightly smoothed. */
export function combine(chest: TracePoint[], belly: TracePoint[], smoothSec = 0.35): { t: number; c: number; b: number; s: number }[] {
  if (chest.length < 2 || belly.length < 2) return [];
  let j = 0;
  const raw = belly.map((p) => {
    while (j < chest.length - 2 && chest[j + 1].t < p.t) j++;
    const a = chest[j], z = chest[j + 1];
    const c = z.t === a.t ? a.v : a.v + ((z.v - a.v) * Math.min(1, Math.max(0, (p.t - a.t) / (z.t - a.t))));
    return { t: p.t, c, b: p.v };
  });
  // Moving average over smoothSec, so a frame of jitter is not an inhale.
  const out: { t: number; c: number; b: number; s: number }[] = [];
  let lo = 0, sc = 0, sb = 0;
  for (let i = 0; i < raw.length; i++) {
    sc += raw[i].c; sb += raw[i].b;
    while (raw[i].t - raw[lo].t > smoothSec) { sc -= raw[lo].c; sb -= raw[lo].b; lo++; }
    const n = i - lo + 1;
    out.push({ t: raw[i].t, c: sc / n, b: sb / n, s: (sc + sb) / n });
  }
  return out;
}

const pct = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(s.length * q)))];
};

/**
 * Inhales in the combined trace: a rise from a low to a high that is at least `minRise` of the
 * recent range, found with hysteresis so wobble on the way up does not split a breath.
 */
export function findBreaths(chest: TracePoint[], belly: TracePoint[], opts: { windowSec?: number; minRise?: number } = {}): { breaths: LiveBreath[]; air: number | null } {
  const pts = combine(chest, belly);
  if (pts.length < 10) return { breaths: [], air: null };
  const windowSec = opts.windowSec ?? 30;
  const end = pts[pts.length - 1].t;
  const recent = pts.filter((p) => p.t >= end - windowSec);
  const range = pct(recent.map((p) => p.s), 0.95) - pct(recent.map((p) => p.s), 0.05);
  if (!(range > 0)) return { breaths: [], air: null };
  const thr = range * (opts.minRise ?? 0.3);

  const breaths: LiveBreath[] = [];
  let low = recent[0], high = recent[0];
  let rising = false;
  for (const p of recent) {
    if (!rising) {
      if (p.s < low.s) low = p;
      if (p.s - low.s >= thr) { rising = true; high = p; }
    } else {
      if (p.s > high.s) high = p;
      if (high.s - p.s >= thr) {
        breaths.push(breathOf(low, high, range));
        rising = false;
        low = p;
      }
    }
  }
  // A rise still going at the end counts once it is clearly a breath.
  if (rising && high.s - low.s >= thr && high.t - low.t >= 0.3) breaths.push(breathOf(low, high, range));

  const last = breaths[breaths.length - 1];
  let air: number | null = null;
  if (last) {
    const top = pts.find((p) => p.t === last.peak) ?? high;
    const base = pts.find((p) => p.t === last.start) ?? low;
    const span = top.s - base.s;
    const cur = pts[pts.length - 1].s;
    air = span > 0 ? Math.min(1, Math.max(0, (cur - base.s) / span)) : null;
  }
  return { breaths, air };
}

function breathOf(low: { t: number; c: number; b: number; s: number }, high: { t: number; c: number; b: number; s: number }, range: number): LiveBreath {
  const dc = Math.max(0, high.c - low.c), db = Math.max(0, high.b - low.b);
  return { start: low.t, peak: high.t, belly: dc + db > 0 ? db / (dc + db) : 0.5, depth: Math.min(1.5, (high.s - low.s) / range) };
}

/** Is the singer making sound now, and for how long without a break (short gaps under `gapSec` bridged)? */
export function voiceNow(level: { t: number; rms: number }[], now: number, gapSec = 0.3): { singing: boolean; phraseSec: number } {
  const recent = level.filter((l) => l.t >= now - 12);
  if (recent.length < 10) return { singing: false, phraseSec: 0 };
  // Room noise from the quietest samples; capped, because someone singing through most of the window
  // would otherwise lift the "noise" up to their own voice.
  const floor = pct(recent.map((l) => l.rms), 0.1);
  const on = Math.min(0.05, Math.max(0.015, floor * 3));
  let lastOn = -Infinity, startOn = now;
  for (let i = recent.length - 1; i >= 0; i--) {
    const l = recent[i];
    if (l.rms >= on) {
      if (lastOn === -Infinity) lastOn = l.t;
      else if (startOn - l.t > gapSec) break;
      startOn = l.t;
    } else if (lastOn !== -Infinity && startOn - l.t > gapSec) break;
  }
  const singing = now - lastOn <= gapSec;
  return { singing, phraseSec: singing ? Math.max(0, now - startOn) : 0 };
}

/** Everything the live page shows, for the samples so far. `now` is seconds since the take started. */
export function readLive(chest: TracePoint[], belly: TracePoint[], level: { t: number; rms: number }[], now: number): LiveRead {
  const { breaths, air } = findBreaths(chest, belly);
  const { singing, phraseSec } = voiceNow(level, now);
  let streak = 0;
  for (let i = breaths.length - 1; i >= 0 && breaths[i].belly >= BELLY_LED; i--) streak++;
  const last = breaths[breaths.length - 1];
  const traceEnd = belly[belly.length - 1]?.t ?? -Infinity;
  const since = last ? traceEnd - last.peak : Infinity;
  let cue: Cue | null = null;
  if (singing && air !== null && air < 0.2 && phraseSec > 2) cue = { kind: 'low_air', text: CUES.low_air };
  else if (last && since < 4 && last.belly < LOW_BELLY) cue = { kind: 'belly', text: CUES.belly };
  else if (last && since < 3 && last.belly >= BELLY_LED) cue = { kind: 'good', text: CUES.good };
  else if (singing && phraseSec > 9) cue = { kind: 'long_phrase', text: CUES.long_phrase };
  return { breaths, air, singing, phraseSec, streak, cue };
}

/**
 * Keeps a cue on screen for at least `holdMs` so it can be read, and only lets a more urgent cue
 * cut in early. Returns the cue to show and whether it is new (to count it once).
 */
const RANK: Record<CueKind, number> = { low_air: 3, belly: 2, long_phrase: 1, good: 0 };
export function holdCue(prev: { cue: Cue | null; at: number }, next: Cue | null, nowMs: number, holdMs = 2500): { cue: Cue | null; at: number; fresh: boolean } {
  if (prev.cue && nowMs - prev.at < holdMs && (!next || RANK[next.kind] <= RANK[prev.cue.kind])) return { ...prev, fresh: false };
  if (!next) return { cue: prev.cue && nowMs - prev.at < holdMs ? prev.cue : null, at: prev.at, fresh: false };
  if (prev.cue?.kind === next.kind) return { cue: next, at: prev.at, fresh: false };
  return { cue: next, at: nowMs, fresh: true };
}
