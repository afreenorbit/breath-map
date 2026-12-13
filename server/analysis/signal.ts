import type { TracePoint } from '../../shared/types.js';

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const s = [...values].sort((a, b) => a - b);
  const idx = Math.min(s.length - 1, Math.max(0, (p / 100) * (s.length - 1)));
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

export const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);
export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

/** Linear interpolation of an irregular series onto a uniform grid of step dt (seconds). */
export function resample(points: TracePoint[], dt: number, duration: number): number[] {
  const n = Math.max(1, Math.floor(duration / dt) + 1);
  const out = new Array<number>(n).fill(0);
  if (points.length === 0) return out;
  const pts = [...points].sort((a, b) => a.t - b.t);
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = i * dt;
    while (j < pts.length - 2 && pts[j + 1].t < t) j++;
    const a = pts[j], b = pts[Math.min(j + 1, pts.length - 1)];
    if (t <= a.t || a === b) out[i] = a.v;
    else if (t >= b.t) out[i] = b.v;
    else out[i] = a.v + ((b.v - a.v) * (t - a.t)) / (b.t - a.t);
  }
  return out;
}

/** Centered moving average with a window of `w` samples. */
export function movingAverage(x: number[], w: number): number[] {
  if (w <= 1) return [...x];
  const half = Math.floor(w / 2);
  const prefix = [0];
  for (const v of x) prefix.push(prefix[prefix.length - 1] + v);
  return x.map((_, i) => {
    const lo = Math.max(0, i - half), hi = Math.min(x.length, i + half + 1);
    return (prefix[hi] - prefix[lo]) / (hi - lo);
  });
}

/** Removes slow drift (posture, lighting) by subtracting a long moving average. */
export function detrend(x: number[], w: number): number[] {
  const base = movingAverage(x, w);
  return x.map((v, i) => v - base[i]);
}

export interface Extremum { i: number; kind: 'min' | 'max' }

/**
 * Alternating troughs and peaks whose swing is at least `h` (hysteresis), so
 * small wiggles in the trace are not counted as breaths.
 */
export function swings(x: number[], h: number): Extremum[] {
  const out: Extremum[] = [];
  if (x.length < 3) return out;
  let dir: 0 | 1 | -1 = 0;
  let candI = 0;
  let lo = 0, hi = 0;
  for (let i = 1; i < x.length; i++) {
    if (dir === 0) {
      if (x[i] > x[lo]) { /* keep */ } else lo = i;
      if (x[i] < x[hi]) { /* keep */ } else hi = i;
      if (x[hi] - x[lo] >= h) {
        if (lo < hi) { out.push({ i: lo, kind: 'min' }); dir = 1; candI = hi; }
        else { out.push({ i: hi, kind: 'max' }); dir = -1; candI = lo; }
      }
    } else if (dir === 1) {
      if (x[i] > x[candI]) candI = i;
      else if (x[candI] - x[i] >= h) { out.push({ i: candI, kind: 'max' }); dir = -1; candI = i; }
    } else {
      if (x[i] < x[candI]) candI = i;
      else if (x[i] - x[candI] >= h) { out.push({ i: candI, kind: 'min' }); dir = 1; candI = i; }
    }
  }
  if (dir !== 0) out.push({ i: candI, kind: dir === 1 ? 'max' : 'min' });
  return out;
}
