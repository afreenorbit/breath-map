/**
 * Breath support score and warm-up choice.
 *
 * These were left as stubs for LaunchHacks V's own-code rule; the organizers confirmed
 * that AI coding tools may be used, so they are now filled in (see README → AI tools used).
 * Tests: test/yourCode.test.ts.
 */
import type { Analysis, Phrase, Inhale } from '../../shared/types.js';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Weights add up to 100. Running out of air matters most; it's what singers feel. */
export const SCORE_WEIGHTS = { airLasted: 40, belly: 25, steady: 20, noGasps: 15 } as const;

/**
 * Breath Support Score, 0–100, or null if there isn't enough to judge.
 *
 * - airLasted (40): share of phrases that didn't run out of air.
 * - belly (25): belly share of 30% scores 0, 70% or more scores full.
 * - steady (20): how evenly air is spent per second across phrases
 *   (coefficient of variation 0 → full, 1 or more → 0).
 * - noGasps (15): catch breaths as a share of all breaths; half or more → 0.
 *
 * Null with fewer than 3 phrases, or with no breathing data at all (no Presage
 * key, or the camera couldn't see the chest): without breaths there's nothing
 * honest to score.
 */
export function breathSupportScore(
  phrases: Phrase[],
  inhales: Inhale[],
  stats: Omit<Analysis['stats'], 'supportScore'>,
): number | null {
  if (phrases.length < 3 || inhales.length === 0) return null;
  const W = SCORE_WEIGHTS;

  const ranOut = phrases.filter((p) => p.ranOut).length;
  const airLasted = W.airLasted * (1 - ranOut / phrases.length);

  const belly = W.belly * clamp01((stats.bellyShare - 0.3) / 0.4);

  const rates = phrases
    .map((p) => (p.airAtStart - p.airAtEnd) / Math.max(0.5, p.end - p.start))
    .filter((r) => Number.isFinite(r) && r > 0);
  let steady = W.steady / 2; // too few usable phrases to judge: half marks
  if (rates.length >= 3) {
    const m = rates.reduce((s, r) => s + r, 0) / rates.length;
    const sd = Math.sqrt(rates.reduce((s, r) => s + (r - m) ** 2, 0) / rates.length);
    steady = W.steady * (1 - clamp01(m > 0 ? sd / m : 1));
  }

  const catchShare = stats.catchBreaths / Math.max(1, inhales.length);
  const noGasps = W.noGasps * (1 - clamp01(catchShare * 2));

  return Math.round(airLasted + belly + steady + noGasps);
}

export type WarmupId = 'lip_trill' | 'hiss_count' | 'belly_book' | 'staggered_sips' | 'sirens';

/**
 * Picks the one warm-up the singer should do first next time, from what went wrong.
 * Order is root cause first: chest breathing usually causes the run-outs and gasps,
 * so the belly drill comes before the hiss count; gasps get planned sips; short
 * phrases get sirens to stretch a breath across a range; nothing wrong → lip trills.
 */
export function pickWarmup(problems: string[]): WarmupId {
  const has = new Set(problems);
  if (has.has('chest_breathing')) return 'belly_book';
  if (has.has('ran_out')) return 'hiss_count';
  if (has.has('catch_breath')) return 'staggered_sips';
  if (has.has('short_phrases')) return 'sirens';
  return 'lip_trill';
}
