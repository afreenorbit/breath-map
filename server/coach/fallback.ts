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

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Answers a follow-up question from the take's numbers when the AI coach isn't available. */
export function ruleAnswer(a: Analysis, report: CoachReport | undefined, question: string): string {
  const q = question.toLowerCase();
  const lineNum = /\bline\s*(\d{1,3})\b/.exec(q);
  if (lineNum) {
    const n = Number(lineNum[1]);
    const line = a.lines[n - 1];
    if (!line) return `This song has ${a.lines.length} lines, so there's no line ${n}.`;
    const phrases = line.phraseIndexes.map((i) => a.phrases[i]).filter(Boolean);
    if (!phrases.length) return `I couldn't match any singing to line ${n} ("${line.text}"), so I can't say much about it.`;
    const out = phrases.find((p) => p.ranOut);
    const first = phrases[0];
    const ih = first.inhaleBefore !== null ? a.inhales[first.inhaleBefore] : undefined;
    const parts = [`Line ${n} ("${line.text}") was sung in ${phrases.length === 1 ? 'one phrase' : `${phrases.length} phrases`}, about ${(phrases.at(-1)!.end - first.start).toFixed(1)} s of singing.`];
    if (ih && a.hasBreathing) parts.push(`The breath before it was ${ih.catchBreath ? 'a quick catch breath' : 'a full breath'}, ${pct(1 - ih.chestShare)} from the belly.`);
    if (out) parts.push(`You ran out on "${out.text}": air went from ${pct(out.airAtStart)} to ${pct(out.airAtEnd)}${out.ranOutReason ? ` (${out.ranOutReason})` : ''}.`);
    else parts.push(`You still had about ${pct(phrases.at(-1)!.airAtEnd)} of your air at the end, so this line was fine.`);
    const mark = report?.marks.find((m) => m.lineIndex === n - 1 && (m.kind === 'add' || m.kind === 'move'));
    if (mark) parts.push(`Try the gold mark I put after "${line.words[mark.afterWord - 1]?.text ?? 'the start'}".`);
    return parts.join(' ');
  }
  if (/belly|chest|diaphragm|stomach|shoulder/.test(q)) {
    if (!a.hasBreathing) return 'This take has no breathing data from the camera, so I can\'t tell chest from belly. Add a Presage key and sing facing the camera with your upper body in view.';
    return `About ${pct(a.stats.bellyShare)} of your breathing came from the belly. ${a.stats.bellyShare < 0.5 ? 'Try the "belly book" drill: lie down with a book on your belly and make it rise as you breathe in.' : 'That\'s a good base; keep your shoulders still on the quick breaths too.'}`;
  }
  const outs = a.phrases.filter((p) => p.ranOut);
  if (/run|ran|air|breath|where/.test(q) && outs.length) {
    return `You ran out of air ${outs.length === 1 ? 'once' : `${outs.length} times`}: ${outs.map((p) => `"${p.text}"${p.lineIndex !== null ? ` (line ${p.lineIndex + 1})` : ''}`).join(', ')}. Ask me about a line, like "what happened on line ${(outs[0].lineIndex ?? 0) + 1}?"`;
  }
  return `${report?.summary ?? 'Here\'s your take in short.'} Ask me about a specific line, like "what happened on line 2?", or about chest and belly breathing.`;
}
