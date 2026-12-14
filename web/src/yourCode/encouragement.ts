/**
 * The one-line message at the top of the breath report: what went well first,
 * then one thing to try. Filled in with AI coding tools, which the LaunchHacks
 * organizers confirmed is allowed (see README → AI tools used).
 */
import type { Analysis } from '../../../shared/types';

export function encouragement(stats: Analysis['stats']): string | null {
  const belly = Math.round(stats.bellyShare * 100);
  const longest = stats.longestPhraseSec.toFixed(1);
  const lines = (n: number) => `${n} line${n === 1 ? '' : 's'}`;
  const hasBreathing = stats.breaths > 0;

  if (stats.singingSec < 5) return 'That was a short take. Sing a verse or two and Breath Map will have enough to read.';
  if (!hasBreathing) return `You held your longest phrase for ${longest}s. Add a Presage key to see where each breath came from.`;

  if (stats.ranOutCount === 0 && belly >= 60) {
    return `Every phrase finished with air to spare, mostly from the belly (${belly}%). Next, try stretching your longest phrase past ${longest}s.`;
  }
  if (stats.ranOutCount === 0) {
    return `No run-outs this take, which is the hard part. Next, let more of each breath come from the belly (${belly}% now).`;
  }
  if (stats.longestPhraseSec >= 8) {
    return `You held one phrase for ${longest}s, so the support is there. Take the marked breath a little earlier on the ${lines(stats.ranOutCount)} where you ran out.`;
  }
  if (belly >= 60) {
    return `${belly}% of your breathing came from the belly, which is exactly right. Now add a planned breath before the ${lines(stats.ranOutCount)} where you ran out.`;
  }
  if (stats.catchBreaths >= 2) {
    return `You kept going through every line. Swap the ${stats.catchBreaths} quick gasps for slower, planned sips at the marks.`;
  }
  return `All ${stats.breaths} of your breaths are on the map now, so you can see the pattern. Start with one planned breath before the ${lines(stats.ranOutCount)} where you ran out.`;
}
