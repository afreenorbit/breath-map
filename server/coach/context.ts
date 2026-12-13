import type { Analysis, BreathMark, LyricLine } from '../../shared/types.js';
import { wordIndexAt } from '../analysis/align.js';

/** Where a breath taken at time t sits in the lyrics. A breath at the very start of a line belongs at the end of the previous line. */
export function breathPosition(a: Analysis, t: number): { lineIndex: number; afterWord: number } | null {
  const timed = a.lines.filter((l) => l.start !== null && l.end !== null);
  if (!timed.length) return null;
  let line: LyricLine | undefined = timed.find((l) => t >= l.start! - 0.05 && t <= l.end! + 0.05);
  if (!line) line = timed.find((l) => l.start! > t);
  if (!line) line = timed[timed.length - 1];
  let after = wordIndexAt(line, t);
  if (after === 0 && line.index > 0) {
    const prev = a.lines[line.index - 1];
    return { lineIndex: prev.index, afterWord: prev.words.length };
  }
  if (after > line.words.length) after = line.words.length;
  return { lineIndex: line.index, afterWord: after };
}

export interface Problem { tag: 'ran_out' | 'catch_breath' | 'chest_breathing' | 'short_phrases'; line: number | null; afterWord: number | null; detail: string }

export function findProblems(a: Analysis): Problem[] {
  const out: Problem[] = [];
  for (const p of a.phrases) {
    if (!p.ranOut) continue;
    const pos = breathPosition(a, p.end);
    out.push({ tag: 'ran_out', line: p.lineIndex, afterWord: pos?.afterWord ?? null, detail: `Phrase "${p.text}" (${(p.end - p.start).toFixed(1)}s) ${p.ranOutReason ?? 'ran out of air'}; air ${Math.round(p.airAtStart * 100)}% → ${Math.round(p.airAtEnd * 100)}%.` });
  }
  a.inhales.forEach((ih) => {
    if (!ih.catchBreath) return;
    const pos = breathPosition(a, ih.start);
    out.push({ tag: 'catch_breath', line: pos?.lineIndex ?? null, afterWord: pos?.afterWord ?? null, detail: `Quick shallow breath at ${ih.start.toFixed(1)}s (depth ${Math.round(ih.depth * 100)}%, ${Math.round(ih.chestShare * 100)}% chest).` });
  });
  const chesty = a.inhales.filter((i) => i.chestShare > 0.65);
  if (a.hasBreathing && (chesty.length >= Math.max(2, 0.3 * a.inhales.length) || (a.inhales.length > 0 && a.stats.bellyShare < 0.4))) {
    out.push({ tag: 'chest_breathing', line: null, afterWord: null, detail: `${chesty.length} of ${a.inhales.length} breaths came mostly from the chest; belly share overall ${Math.round(a.stats.bellyShare * 100)}%.` });
  }
  if (a.phrases.length >= 4 && a.stats.meanPhraseSec < 2.5) {
    out.push({ tag: 'short_phrases', line: null, afterWord: null, detail: `Average phrase only ${a.stats.meanPhraseSec}s; breaths may be breaking up the lines.` });
  }
  return out;
}

/** The breaths the singer actually took, as marks on the lyric sheet. */
export function observedMarks(a: Analysis): BreathMark[] {
  const marks: BreathMark[] = [];
  for (const ih of a.inhales) {
    if (!ih.inGap && !ih.catchBreath) continue;
    const pos = breathPosition(a, ih.start);
    if (!pos) continue;
    if (marks.some((m) => m.lineIndex === pos.lineIndex && m.afterWord === pos.afterWord)) continue;
    const atLineEnd = pos.afterWord >= a.lines[pos.lineIndex].words.length;
    if (ih.catchBreath && atLineEnd) marks.push({ ...pos, kind: 'kept', note: 'Good place, but the breath was shallow; make it lower and fuller' });
    else marks.push({ ...pos, kind: ih.catchBreath ? 'move' : 'kept', note: ih.catchBreath ? 'Quick catch breath mid-line; plan it or move it' : 'You breathed here' });
  }
  for (const p of a.phrases) {
    if (!p.ranOut) continue;
    const pos = breathPosition(a, p.end);
    if (!pos) continue;
    const existing = marks.find((m) => m.lineIndex === pos.lineIndex && m.afterWord === pos.afterWord);
    if (existing) { existing.kind = 'ran_out'; existing.note = 'Ran out of air before here'; }
    else marks.push({ ...pos, kind: 'ran_out', note: 'Ran out of air before here' });
  }
  return marks;
}

/** A natural spot to add a breath inside a line: after a comma, else near the middle. */
export function suggestSplit(line: LyricLine): number {
  const comma = line.words.findIndex((w) => /[,;:]$/.test(w.text));
  if (comma >= 0 && comma < line.words.length - 1) return comma + 1;
  // Never breathe right after a little word that leans on the next one ("a | wretch").
  const leaning = new Set(['a', 'an', 'the', 'my', 'your', 'our', 'his', 'her', 'their', 'to', 'of', 'and', 'i', 'in', 'on', 'at', 'for', 'with', 'that', 'this']);
  const n = line.words.length;
  const ok = (k: number) => k >= 1 && k < n && !leaning.has(line.words[k - 1].text.toLowerCase().replace(/[^a-z]/g, ''));
  const mid = n / 2;
  const candidates = Array.from({ length: n }, (_, k) => k).filter(ok).sort((x, y) => Math.abs(x - mid) - Math.abs(y - mid));
  return candidates[0] ?? Math.max(1, Math.round(mid));
}
