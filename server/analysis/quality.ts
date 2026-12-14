import type { Inhale, RawSession, ReadingQuality } from '../../shared/types.js';
import { adviceFor } from '../../shared/readiness.js';

/** Share of [0, duration] covered by trace samples, counting a hole longer than maxGap as uncovered. */
export function coverage(times: number[], duration: number, maxGap = 1): number {
  if (!times.length || duration <= 0) return 0;
  const t = [...times].sort((a, b) => a - b);
  let covered = 0;
  for (let i = 1; i < t.length; i++) { const d = t[i] - t[i - 1]; if (d <= maxGap) covered += d; }
  return Math.min(1, covered / duration);
}

/** How much to trust a take's breathing reading, and what to fix next time. */
export function readingQuality(s: RawSession, inhales: Inhale[], duration: number): ReadingQuality {
  const cov = coverage((s.chest.length ? s.chest : s.belly).map((p) => p.t), duration);
  const codes = s.reading?.codes ?? {};
  const total = Object.values(codes).reduce((a, b) => a + b, 0);
  const okShare = total ? (codes['0'] ?? 0) / total : null;
  const issues = Object.entries(codes)
    .filter(([c, n]) => c !== '0' && n / total >= 0.05)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c, n]) => ({ code: Number(c), advice: adviceFor(Number(c)), share: Math.round((n / total) * 100) / 100 }));
  const stalls = s.reading?.stalls ?? 0;
  const score = Math.min(cov, okShare ?? 1);
  const level: ReadingQuality['level'] = score >= 0.85 && stalls <= 3 ? 'good' : score >= 0.6 ? 'fair' : 'poor';
  return {
    coverage: Math.round(cov * 100) / 100,
    okShare: okShare === null ? null : Math.round(okShare * 100) / 100,
    issues,
    timedByMic: inhales.filter((i) => i.via === 'camera+mic').length,
    level,
  };
}
