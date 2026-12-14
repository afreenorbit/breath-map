import type { Inhale, TracePoint } from '../../shared/types.js';
import { detrend, percentile, resample, swings, movingAverage } from './signal.js';

export const BREATH_DT = 0.1; // 10 Hz grid for breathing traces

export interface BreathSignal {
  dt: number;
  chest: number[];  // detrended chest motion
  belly: number[];  // detrended belly motion
  volume: number[]; // chest + belly, oriented so inhaling goes up
  lo: number;       // p5 of volume
  hi: number;       // p95 of volume
  flipped: boolean;
}

/**
 * Builds a lung-volume proxy from Presage's chest (upper) and belly (lower) traces.
 * The traces are relative motion with an arbitrary sign, so we orient them with the
 * audio: while someone sings they are breathing out, so volume should fall.
 */
export function buildSignal(chestPts: TracePoint[], bellyPts: TracePoint[], duration: number, singing: (t: number) => boolean): BreathSignal {
  const w = Math.round(30 / BREATH_DT);
  const smooth = (x: number[]) => movingAverage(x, 3);
  let chest = smooth(detrend(resample(chestPts, BREATH_DT, duration), w));
  let belly = smooth(detrend(resample(bellyPts, BREATH_DT, duration), w));
  if (bellyPts.length === 0) belly = chest.map(() => 0);
  if (chestPts.length === 0) chest = belly.map(() => 0);

  // Orient each trace on its own (the two bands can come out with different signs).
  const orient = (x: number[]) => {
    let sing = 0, nSing = 0, rest = 0, nRest = 0;
    for (let i = 1; i < x.length; i++) {
      const d = x[i] - x[i - 1];
      if (singing(i * BREATH_DT)) { sing += d; nSing++; } else { rest += d; nRest++; }
    }
    if (nSing < 20) return { x, flipped: false };
    const singMean = sing / nSing;
    const restMean = nRest ? rest / nRest : 0;
    const flipped = singMean > restMean;
    return { x: flipped ? x.map((v) => -v) : x, flipped };
  };
  const c = orient(chest);
  const b = orient(belly);
  const volume = c.x.map((v, i) => v + b.x[i]);
  return {
    dt: BREATH_DT,
    chest: c.x,
    belly: b.x,
    volume,
    lo: percentile(volume, 5),
    hi: percentile(volume, 95),
    flipped: c.flipped || b.flipped,
  };
}

/** Air level 0..1 at time t, relative to this session's own breathing range. */
export function airAt(sig: BreathSignal, t: number): number {
  const i = Math.min(sig.volume.length - 1, Math.max(0, Math.round(t / sig.dt)));
  const range = sig.hi - sig.lo || 1;
  return Math.min(1, Math.max(0, (sig.volume[i] - sig.lo) / range));
}

/** Every inhale: a trough followed by a clear rise. */
export function findInhales(sig: BreathSignal, singing: (t: number) => boolean): Inhale[] {
  const v = sig.volume;
  const p10 = percentile(v, 10), p90 = percentile(v, 90);
  const range = p90 - p10;
  if (range <= 1e-9) return [];
  const ext = swings(v, 0.2 * range);
  const out: Inhale[] = [];
  for (let k = 0; k < ext.length - 1; k++) {
    if (ext[k].kind !== 'min' || ext[k + 1].kind !== 'max') continue;
    const a = ext[k].i, b = ext[k + 1].i;
    const rise = v[b] - v[a];
    const dc = Math.max(0, sig.chest[b] - sig.chest[a]);
    const db = Math.max(0, sig.belly[b] - sig.belly[a]);
    const start = a * sig.dt, peak = b * sig.dt;
    const depth = rise / range;
    const mid = (start + peak) / 2;
    out.push({
      start,
      peak,
      depth: Math.round(depth * 100) / 100,
      chestShare: dc + db > 0 ? Math.round((dc / (dc + db)) * 100) / 100 : 0.5,
      catchBreath: peak - start < 0.35 || depth < 0.4,
      inGap: !singing(mid),
    });
  }
  return out;
}

export interface SilentGap { start: number; end: number }

/** Biggest rise of the volume signal inside [a, b] (seconds): how much, and from when to when. */
function riseIn(sig: BreathSignal, a: number, b: number, range: number) {
  const v = sig.volume;
  const i0 = Math.max(0, Math.round(a / sig.dt)), i1 = Math.min(v.length - 1, Math.round(b / sig.dt));
  let lo = Infinity, li = i0, best = 0, from = i0, to = i0;
  for (let i = i0; i <= i1; i++) {
    if (v[i] < lo) { lo = v[i]; li = i; }
    if (v[i] - lo > best) { best = v[i] - lo; from = li; to = i; }
  }
  return { amount: best / range, from: from * sig.dt, to: to * sig.dt, chestUp: Math.max(0, sig.chest[to] - sig.chest[from]), bellyUp: Math.max(0, sig.belly[to] - sig.belly[from]) };
}

/** How far a camera rise may sit from a silent window and still be read as the breath taken in it (Presage smooths over ~0.5 s). */
export const FUSE_PAD = 0.5;
/** Smallest rise (share of this take's breathing range) that counts as a catch breath inside a silent window. */
export const FUSE_MIN_RISE = 0.15;

/**
 * Camera + microphone. Presage sees the chest and belly rise, but a rise is slow (trough to
 * peak can take seconds) and its start often lands while the voice is still going. The
 * microphone knows exactly when the singer was silent, and a singer can only breathe in then.
 * So: a camera breath whose rise passes through a silent window is placed in that window;
 * a rise that crosses two windows is two breaths; and a window with no camera breath gets a
 * catch breath only if the camera shows a small rise inside it. A gap with no camera motion
 * stays empty, so the microphone never invents a breath on its own.
 */
export function fuseWithVoice(sig: BreathSignal, inhales: Inhale[], gaps: SilentGap[]): Inhale[] {
  const range = percentile(sig.volume, 90) - percentile(sig.volume, 10);
  if (range <= 1e-9 || !gaps.length) return inhales;
  const near = (ih: { start: number; peak: number }, g: SilentGap) => ih.peak >= g.start - FUSE_PAD && ih.start <= g.end + FUSE_PAD;
  const inside = (t: number, g: SilentGap) => t >= g.start && t <= g.end;
  const share = (c: number, b: number) => (c + b > 0 ? Math.round((c / (c + b)) * 100) / 100 : 0.5);
  const out: Inhale[] = [];
  const filled = new Set<SilentGap>();

  for (const ih of inhales) {
    const mid = (ih.start + ih.peak) / 2;
    const already = gaps.find((g) => inside(ih.start, g) || inside(mid, g));
    if (already) { out.push({ ...ih, via: 'camera' }); filled.add(already); continue; }
    // Windows this rise passes through, each with the part of the rise that happened there.
    const hit = gaps.filter((g) => near(ih, g) && !filled.has(g))
      .map((g) => ({ g, r: riseIn(sig, Math.max(ih.start, g.start - FUSE_PAD), Math.min(ih.peak, g.end + FUSE_PAD), range) }))
      .filter((x) => x.r.amount >= FUSE_MIN_RISE);
    if (!hit.length) { out.push({ ...ih, via: 'camera' }); continue; } // a rise while singing stays where it was: the check counts it as a miss
    for (const { g, r } of hit) {
      filled.add(g);
      const start = Math.min(Math.max(r.from, g.start), g.end);
      out.push({ ...ih, start, peak: Math.max(start, r.to), depth: Math.round(r.amount * 100) / 100, chestShare: share(r.chestUp, r.bellyUp), catchBreath: hit.length > 1 ? true : ih.catchBreath, inGap: true, via: 'camera+mic' });
    }
  }
  for (const g of gaps) {
    if (filled.has(g)) continue;
    const r = riseIn(sig, g.start - FUSE_PAD, g.end + FUSE_PAD, range);
    if (r.amount < FUSE_MIN_RISE) continue;
    const start = Math.min(Math.max(r.from, g.start), g.end);
    out.push({ start, peak: Math.max(start, r.to), depth: Math.round(r.amount * 100) / 100, chestShare: share(r.chestUp, r.bellyUp), catchBreath: true, inGap: true, via: 'camera+mic' });
  }
  return out.sort((a, b) => a.start - b.start);
}
