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
