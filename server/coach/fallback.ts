import type { Analysis, CoachReport } from '../../shared/types.js';
import { DRILLS } from './drills.js';
import { findProblems, observedMarks, suggestSplit } from './context.js';
import { pickWarmup } from '../analysis/yourCode.js';

/** Rule-based coach used when there is no GROQ_API_KEY (and as a safety net if the agent fails). */
export function ruleCoach(a: Analysis): CoachReport {
  const problems = findProblems(a);
  const marks = observedMarks(a);

  // For each line that ran out, suggest an extra breath at a comma or mid-line.
  for (const p of a.phrases.filter((x) => x.ranOut && x.lineIndex !== null)) {
    const line = a.lines[p.lineIndex!];
    const after = suggestSplit(line);
    if (!marks.some((m) => m.lineIndex === line.index && m.afterWord === after)) {
      marks.push({ lineIndex: line.index, afterWord: after, kind: 'add', note: 'Add a quick low breath here so the end of the line has air' });
    }
  }

  const tags = new Set(problems.map((p) => p.tag));
  const drills = [] as CoachReport['drills'];
  if (tags.has('ran_out')) drills.push(DRILLS.hiss_count, DRILLS.phrase_ladder);
  if (tags.has('chest_breathing')) drills.push(DRILLS.belly_book);
  if (tags.has('catch_breath')) drills.push(DRILLS.staggered_sips);
  if (drills.length < 2) drills.push(DRILLS.mark_rehearsal);
  if (drills.length < 2) drills.push(DRILLS.lip_trill);

  const s = a.stats;
  const parts: string[] = [];
  parts.push(`You sang ${a.phrases.length} phrases and took ${s.breaths} breaths.`);
  if (s.ranOutCount) parts.push(`You ran short of air in ${s.ranOutCount} ${s.ranOutCount === 1 ? 'phrase' : 'phrases'}; the gold marks show where an earlier breath would help.`);
  else parts.push('You never ran out of air, which is great breath planning.');
  if (!a.hasBreathing) parts.push('Add a Presage key to see your actual breaths next time.');
  else if (s.bellyShare >= 0.55) parts.push('Most of your breathing came from the belly, which is what you want.');
  else if (s.bellyShare < 0.45) parts.push('A lot of your breathing came from the chest; lower breaths will give you more air.');

  const focus: string[] = [];
  if (tags.has('ran_out')) focus.push('Breathe at the gold marks before the long lines');
  if (tags.has('chest_breathing')) focus.push('Let the belly move when you breathe in');
  if (tags.has('catch_breath')) focus.push('Swap gasps for planned, quiet sips');
  if (!focus.length) focus.push('Keep the same breath plan and add expression');

  let warmup: string | undefined;
  try { warmup = pickWarmup([...tags]); } catch { warmup = undefined; }

  return {
    by: 'rules',
    summary: parts.join(' '),
    marks: marks.sort((x, y) => x.lineIndex - y.lineIndex || x.afterWord - y.afterWord),
    drills: drills.slice(0, 4),
    focus: focus.slice(0, 3),
    warmup,
    generatedAt: new Date().toISOString(),
  };
}
