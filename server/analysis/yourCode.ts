/**
 * ============================================================================
 *  YOUR CODE (LaunchHacks V): write these yourself during the hackathon.
 * ============================================================================
 * LaunchHacks asks for code you wrote during the event. These two functions are
 * deliberately left as stubs so that part of Breath Map is yours. The app works
 * without them (score shows "–", warm-up defaults to lip trills); once you
 * write them, the report and the coach use your logic automatically.
 *
 * The skipped tests in test/yourCode.test.ts describe what "done" looks like.
 * Remove `{ skip: true }` there when you start.
 */
import type { Analysis, Phrase, Inhale } from '../../shared/types.js';

/**
 * Breath Support Score, 0–100, or null if there isn't enough singing to judge.
 *
 * Ideas to combine (your call on the weights):
 *  - fewer phrases that ran out of air (phrase.ranOut) is better
 *  - fewer catch breaths (inhale.catchBreath) is better
 *  - more belly breathing (analysis.stats.bellyShare) is usually better for singing
 *  - steadier air use: airAtStart - airAtEnd similar across phrases
 * Return null when fewer than 3 phrases were found.
 */
export function breathSupportScore(
  phrases: Phrase[],
  inhales: Inhale[],
  stats: Omit<Analysis['stats'], 'supportScore'>,
): number | null {
  // TODO(you): replace this stub with your scoring.
  void phrases; void inhales; void stats;
  return null;
}

export type WarmupId = 'lip_trill' | 'hiss_count' | 'belly_book' | 'staggered_sips' | 'sirens';

/**
 * Picks the one warm-up the singer should do first next time, from what went wrong.
 * `problems` holds tags like 'ran_out', 'catch_breath', 'chest_breathing', 'short_phrases'.
 * Must return one of the WarmupId values (they map to drills in server/coach/drills.ts).
 */
export function pickWarmup(problems: string[]): WarmupId {
  // TODO(you): replace this stub with your rules.
  void problems;
  return 'lip_trill';
}
