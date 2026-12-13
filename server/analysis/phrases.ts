import type { RmsPoint } from '../../shared/types.js';
import { movingAverage, percentile, resample } from './signal.js';

export interface VoicedSpan { start: number; end: number; meanLoudness: number }

export const PHRASE_DT = 0.02; // 50 Hz grid for loudness

/** Loudness on a uniform 50 Hz grid, lightly smoothed. */
export function loudnessGrid(rms: RmsPoint[], duration: number): number[] {
  const g = resample(rms.map((p) => ({ t: p.t, v: p.rms })), PHRASE_DT, duration);
  return movingAverage(g, 3);
}

/**
 * Finds sung phrases: stretches where the voice is clearly above the room's noise
 * floor. Short gaps (consonants, quick breaks) are merged; tiny blips are dropped.
 */
export function findPhrases(rms: RmsPoint[], duration: number, opts = { mergeGap: 0.18, minPhrase: 0.4 }): VoicedSpan[] {
  if (rms.length < 10) return [];
  const g = loudnessGrid(rms, duration);
  const floor = percentile(g, 10);
  const top = percentile(g, 90);
  if (top - floor < 1e-4) return [];
  const thr = floor + 0.25 * (top - floor);

  const spans: { s: number; e: number }[] = [];
  let open = -1;
  for (let i = 0; i < g.length; i++) {
    if (g[i] >= thr && open < 0) open = i;
    if ((g[i] < thr || i === g.length - 1) && open >= 0) { spans.push({ s: open, e: i }); open = -1; }
  }
  const merged: { s: number; e: number }[] = [];
  for (const sp of spans) {
    const last = merged[merged.length - 1];
    if (last && (sp.s - last.e) * PHRASE_DT < opts.mergeGap) last.e = sp.e;
    else merged.push({ ...sp });
  }
  return merged
    .filter((sp) => (sp.e - sp.s) * PHRASE_DT >= opts.minPhrase)
    .map((sp) => {
      const seg = g.slice(sp.s, sp.e + 1);
      const m = seg.reduce((a, b) => a + b, 0) / Math.max(1, seg.length);
      return { start: sp.s * PHRASE_DT, end: sp.e * PHRASE_DT, meanLoudness: (m - floor) / (top - floor) };
    });
}
