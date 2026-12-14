/**
 * One-shot coaching: a compact "brief" of a take in, a JSON coaching plan out.
 *
 * This is the row format for Adaption: every training row is { prompt: brief, completion: plan },
 * so a small model trained by AutoScientist learns to coach without the tool loop, and the
 * same format scores any model before and after training (server/adaption/score.ts).
 */
import type { Analysis, BreathMark, CoachReport, MarkKind } from '../../shared/types.js';
import { DRILLS, drillIds } from '../coach/drills.js';
import { findProblems } from '../coach/context.js';

export const PLAN_SYSTEM = `You are Breath Map's singing breath coach. You get a brief of one take: the lyrics with line numbers,
what the camera and microphone measured, and the problem spots. Reply with one JSON object and nothing else:
{"summary": "2-3 warm, specific sentences that mention real lines",
 "focus": ["up to 3 short things to focus on next time"],
 "marks": [{"line": 0, "after_word": 3, "kind": "kept|move|add|ran_out", "note": "under 15 words"}],
 "drills": [{"drill_id": "one of the listed drills", "why": "one sentence from their data"}]}
after_word is how many words of the line come before the mark. Prefer commas and ends of lines; never split a word.
Give 2-3 drills. Talk about singing and breath support only, never medical advice; say "it looks like" for measurements.`;

const pc = (v: number) => `${Math.round(v * 100)}%`;

/** The take, as the text a model reads. Short on purpose: small models have small contexts. */
export function coachBrief(a: Analysis): string {
  const s = a.stats;
  const lines = a.lines.map((l) => {
    const ph = l.phraseIndexes.map((i) => a.phrases[i]);
    const flag = ph.some((p) => p.ranOut) ? ' [ran out]' : '';
    return `${l.index} (${l.words.length} words): ${l.text}${flag}`;
  });
  const problems = findProblems(a).map((p) => `- ${p.tag}${p.line !== null ? ` on line ${p.line}${p.afterWord !== null ? ` after word ${p.afterWord}` : ''}` : ''}: ${p.detail}`);
  return [
    'Lyrics:', ...lines, '',
    `Take: ${a.phrases.length} phrases, ${s.breaths} breaths, ran out ${s.ranOutCount} times, ${s.catchBreaths} catch breaths, ` +
      `${a.hasBreathing ? `belly share ${pc(s.bellyShare)}, ` : 'no camera breathing, '}mean phrase ${s.meanPhraseSec}s, longest ${s.longestPhraseSec}s.`,
    'Problem spots:', ...(problems.length ? problems : ['- none found']), '',
    `Drills: ${drillIds.join(', ')}`,
  ].join('\n');
}

export interface PlanJson {
  summary: string;
  focus: string[];
  marks: { line: number; after_word: number; kind: MarkKind; note: string }[];
  drills: { drill_id: string; why: string }[];
}

/** The whole prompt, as one user message: the same text in training rows and at coaching time. */
export function planPrompt(a: Analysis): string {
  return `${PLAN_SYSTEM}\n\n${coachBrief(a)}`;
}

/** A coach report as the training target. */
export function planFromReport(r: CoachReport): PlanJson {
  return {
    summary: r.summary,
    focus: r.focus.slice(0, 3),
    marks: r.marks.map((m) => ({ line: m.lineIndex, after_word: m.afterWord, kind: m.kind, note: m.note })),
    drills: r.drills.map((d) => ({ drill_id: d.id, why: d.why })),
  };
}

const KINDS = new Set<MarkKind>(['kept', 'move', 'add', 'ran_out']);

/** The first JSON object in a model's reply (models sometimes wrap it in ``` fences or add a sentence). */
export function extractJson(text: string): unknown {
  const start = text.indexOf('{');
  if (start < 0) throw new Error('no JSON object in the reply');
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error('unfinished JSON object in the reply');
}

export interface ParsedPlan { plan: PlanJson; dropped: string[] }

/** Checks a model's plan against the take. Bad marks and unknown drills are dropped and listed, not fatal. */
export function parsePlan(text: string, a: Analysis): ParsedPlan {
  const raw = extractJson(text) as Partial<Record<keyof PlanJson, unknown>>;
  if (!raw || typeof raw.summary !== 'string' || !raw.summary.trim()) throw new Error('plan has no summary');
  const dropped: string[] = [];
  const marks: PlanJson['marks'] = [];
  for (const m of Array.isArray(raw.marks) ? raw.marks as Record<string, unknown>[] : []) {
    const line = Number(m?.line), after = Number(m?.after_word), kind = String(m?.kind) as MarkKind;
    const l = a.lines[line];
    if (!Number.isInteger(line) || !l) { dropped.push(`mark on missing line ${m?.line}`); continue; }
    if (!Number.isInteger(after) || after < 0 || after > l.words.length) { dropped.push(`mark after word ${m?.after_word} of line ${line}`); continue; }
    if (!KINDS.has(kind)) { dropped.push(`mark kind ${m?.kind}`); continue; }
    if (marks.some((x) => x.line === line && x.after_word === after)) continue;
    marks.push({ line, after_word: after, kind, note: String(m?.note ?? '').slice(0, 120) });
  }
  const drills: PlanJson['drills'] = [];
  for (const d of Array.isArray(raw.drills) ? raw.drills as Record<string, unknown>[] : []) {
    const id = String(d?.drill_id ?? d?.id ?? '');
    if (!DRILLS[id]) { dropped.push(`drill ${id || '(none)'}`); continue; }
    if (!drills.some((x) => x.drill_id === id)) drills.push({ drill_id: id, why: String(d?.why ?? '').slice(0, 240) });
  }
  const focus = (Array.isArray(raw.focus) ? raw.focus : []).map(String).filter(Boolean).slice(0, 3);
  return { plan: { summary: raw.summary.trim().slice(0, 800), focus, marks, drills: drills.slice(0, 4) }, dropped };
}

/** A checked plan as the report the app shows. */
export function reportFromPlan(plan: PlanJson): Pick<CoachReport, 'summary' | 'focus' | 'marks' | 'drills'> {
  const marks: BreathMark[] = plan.marks.map((m) => ({ lineIndex: m.line, afterWord: m.after_word, kind: m.kind, note: m.note }))
    .sort((x, y) => x.lineIndex - y.lineIndex || x.afterWord - y.afterWord);
  return {
    summary: plan.summary,
    focus: plan.focus,
    marks,
    drills: plan.drills.map((d) => ({ ...DRILLS[d.drill_id], why: d.why || DRILLS[d.drill_id].why })),
  };
}
