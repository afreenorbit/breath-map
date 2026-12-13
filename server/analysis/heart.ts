import type { HeartSummary, Phrase } from '../../shared/types.js';
export { heartLine } from '../../shared/heart.js';

/** Presage's heart rate is within ±3 bpm at confidence 40 or more (its arterial pressure model card). */
export const STABLE_PULSE_CONFIDENCE = 40;

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const r0 = (x: number | null) => (x == null ? null : Math.round(x));

/**
 * Heart rate across the take, from stable readings only. Singers' nerves show up
 * here: a racing start that settles, or a climb on the hard lines.
 * Returns null with fewer than 3 stable readings.
 */
export function heartSummary(pulse: { t: number; bpm: number; confidence: number }[] | undefined, phrases: Phrase[], duration: number): HeartSummary | null {
  if (!pulse?.length) return null;
  const ok = pulse.filter((p) => p.confidence >= STABLE_PULSE_CONFIDENCE && p.bpm >= 35 && p.bpm <= 220).sort((a, b) => a.t - b.t);
  if (ok.length < 3) return null;
  const edge = Math.min(15, Math.max(5, duration / 4));
  const first = ok.filter((p) => p.t <= ok[0]!.t + edge).map((p) => p.bpm);
  const last = ok.filter((p) => p.t >= ok.at(-1)!.t - edge).map((p) => p.bpm);
  const peak = ok.reduce((a, b) => (b.bpm > a.bpm ? b : a));
  const sung = (t: number) => phrases.some((ph) => t >= ph.start && t <= ph.end);
  const hard = (t: number) => phrases.some((ph) => ph.ranOut && t >= ph.start - 2 && t <= ph.end + 2);
  const onHard = ok.filter((p) => hard(p.t)).map((p) => p.bpm);
  const elsewhere = ok.filter((p) => !hard(p.t)).map((p) => p.bpm);
  return {
    readings: ok.length,
    stableShare: Math.round((ok.length / pulse.length) * 100) / 100,
    startBpm: r0(median(first))!,
    endBpm: r0(median(last))!,
    meanBpm: Math.round(ok.reduce((s, p) => s + p.bpm, 0) / ok.length),
    peakBpm: Math.round(peak.bpm),
    peakAt: Math.round(peak.t * 10) / 10,
    singingBpm: r0(median(ok.filter((p) => sung(p.t)).map((p) => p.bpm))),
    ranOutBpm: onHard.length >= 2 && elsewhere.length >= 2 ? r0(median(onHard)) : null,
    otherBpm: onHard.length >= 2 && elsewhere.length >= 2 ? r0(median(elsewhere)) : null,
    series: ok.map((p) => ({ t: Math.round(p.t * 10) / 10, bpm: Math.round(p.bpm) })),
  };
}

