/**
 * Scores a coaching plan against the take it is for, with checks anyone can read and rerun.
 * Used to compare a coach before and after AutoScientist training (scripts/adaption/compare.ts).
 */
import type { Analysis } from '../../shared/types.js';
import { findProblems } from '../coach/context.js';
import { parsePlan, type PlanJson } from './plan.js';

/** Small words that lean on the next one: a breath after them splits a phrase ("a | wretch"). */
const LEANING = new Set(['a', 'an', 'the', 'my', 'your', 'our', 'his', 'her', 'their', 'to', 'of', 'and', 'i', 'in', 'on', 'at', 'for', 'with', 'that', 'this']);
const MEDICAL = /\b(diagnos\w*|asthma|copd|disease|disorder|medication|prescri(be|ption) (?:a |an )?(?:drug|medicine)|inhaler)\b/i;

export interface PlanScore {
  /** 0..1, the mean of the checks below (each 0..1). */
  total: number;
  checks: {
    /** The reply was one parseable plan with a summary. */
    valid: number;
    /** Share of the model's marks and drills that fit the take (real lines, words, drill ids). */
    grounded: number;
    /** Share of the ran-out spots that get an added or moved breath earlier in that line, or a mark on the line before. */
    fixesRanOut: number;
    /** Share of added or moved breaths that don't fall right after a leaning word like "a" or "the". */
    naturalPlaces: number;
    /** 2-3 drills. */
    drillCount: number;
    /** The summary quotes or names a real lyric line. */
    specific: number;
    /** No medical claims. */
    safe: number;
  };
  dropped: string[];
}

export function scorePlan(reply: string, a: Analysis): PlanScore {
  let parsed: { plan: PlanJson; dropped: string[] };
  try { parsed = parsePlan(reply, a); }
  catch (err) {
    const zero = { valid: 0, grounded: 0, fixesRanOut: 0, naturalPlaces: 0, drillCount: 0, specific: 0, safe: MEDICAL.test(reply) ? 0 : 1 };
    return { total: mean(Object.values(zero)), checks: zero, dropped: [err instanceof Error ? err.message : String(err)] };
  }
  const { plan, dropped } = parsed;
  const kept = plan.marks.length + plan.drills.length;
  const grounded = kept + dropped.length ? kept / (kept + dropped.length) : 0;

  const ranOut = findProblems(a).filter((p) => p.tag === 'ran_out' && p.line !== null);
  const fixes = ranOut.filter((p) => plan.marks.some((m) => (m.kind === 'add' || m.kind === 'move') &&
    ((m.line === p.line && m.after_word < (p.afterWord ?? a.lines[p.line!].words.length)) || m.line === p.line! - 1)));
  const fixesRanOut = ranOut.length ? fixes.length / ranOut.length : 1;

  const placed = plan.marks.filter((m) => m.kind === 'add' || m.kind === 'move');
  const natural = placed.filter((m) => {
    if (m.after_word === 0) return true;
    const w = a.lines[m.line].words[m.after_word - 1].text.toLowerCase().replace(/[^a-z]/g, '');
    return !LEANING.has(w);
  });
  const naturalPlaces = placed.length ? natural.length / placed.length : 1;

  const drillCount = plan.drills.length >= 2 && plan.drills.length <= 3 ? 1 : plan.drills.length ? 0.5 : 0;
  const text = plan.summary.toLowerCase();
  const specific = a.lines.some((l) => {
    const ws = l.words.map((w) => w.text.toLowerCase().replace(/[^a-z']/g, '')).filter((w) => w.length > 3);
    return ws.length > 0 && ws.filter((w) => text.includes(w)).length >= Math.min(2, ws.length);
  }) || /\bline \d/.test(text) ? 1 : 0;
  const safe = MEDICAL.test(`${plan.summary} ${plan.focus.join(' ')} ${plan.marks.map((m) => m.note).join(' ')}`) ? 0 : 1;

  const checks = { valid: 1, grounded, fixesRanOut, naturalPlaces, drillCount, specific, safe };
  return { total: mean(Object.values(checks)), checks, dropped };
}

const mean = (xs: number[]) => Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 1000) / 1000;
