import type { Analysis } from './types.js';

/**
 * Take-vs-take comparison, line by line. Two takes of a song never run at the
 * same speed, so lines are matched by their words and each line's air curve is
 * stretched to the same width before the two are laid over each other.
 */

export interface LineStat {
  sec: number;
  phrases: number;
  ranOut: boolean;
  airAtEnd: number;
  minAir: number;
}

export type Verdict = 'better' | 'worse' | 'same' | 'missing';

export interface LineCompare {
  index: number;
  text: string;
  a: LineStat | null;
  b: LineStat | null;
  verdict: Verdict;
  why: string;
  /** Air across the line, 0..1, CURVE_POINTS samples each (empty if the line wasn't sung). */
  curveA: number[];
  curveB: number[];
}

export interface StatCompare {
  key: string;
  label: string;
  a: number | null;
  b: number | null;
  unit: string;
  /** True when b is better than a, false when worse, null when equal or unknown. */
  improved: boolean | null;
}

export interface TakeCompare {
  lines: LineCompare[];
  stats: StatCompare[];
  better: number;
  worse: number;
  headline: string;
}

export const CURVE_POINTS = 32;

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9À-￿]+/g, ' ').trim();

function lineStat(a: Analysis, i: number): LineStat | null {
  const l = a.lines[i];
  if (!l || l.start === null || l.end === null || !l.phraseIndexes.length) return null;
  const ph = l.phraseIndexes.map((k) => a.phrases[k]!).filter(Boolean);
  const inLine = a.curve.filter((p) => p.t >= l.start! && p.t <= l.end!);
  return {
    sec: +(l.end - l.start).toFixed(1),
    phrases: ph.length,
    ranOut: ph.some((p) => p.ranOut),
    airAtEnd: ph.length ? +ph[ph.length - 1]!.airAtEnd.toFixed(2) : 0,
    minAir: inLine.length ? +Math.min(...inLine.map((p) => p.air)).toFixed(2) : 0,
  };
}

/** Air across [start, end] resampled to n points (linear interpolation on the 10 Hz curve). */
export function lineCurve(a: Analysis, i: number, n = CURVE_POINTS): number[] {
  const l = a.lines[i];
  if (!l || l.start === null || l.end === null || !a.curve.length || l.end <= l.start) return [];
  const c = a.curve;
  const out: number[] = [];
  let k = 0;
  for (let j = 0; j < n; j++) {
    const t = l.start + ((l.end - l.start) * j) / (n - 1);
    while (k < c.length - 2 && c[k + 1]!.t < t) k++;
    const p = c[k]!, q = c[Math.min(k + 1, c.length - 1)]!;
    const u = q.t > p.t ? Math.min(1, Math.max(0, (t - p.t) / (q.t - p.t))) : 0;
    out.push(+Math.min(1, Math.max(0, p.air + (q.air - p.air) * u)).toFixed(3));
  }
  return out;
}

function judge(x: LineStat | null, y: LineStat | null, hasBreathing: boolean): [Verdict, string] {
  if (!x || !y) return ['missing', !x && !y ? 'Not sung in either take.' : !x ? 'Not sung in the first take.' : 'Not sung in the second take.'];
  if (hasBreathing && x.ranOut !== y.ranOut) return y.ranOut ? ['worse', 'You ran out of air here this time.'] : ['better', 'You got through without running out this time.'];
  if (y.phrases < x.phrases && !y.ranOut) return ['better', y.phrases === 1 ? 'Sung on one breath this time.' : `${x.phrases - y.phrases} fewer breaths, still with air to spare.`];
  if (hasBreathing) {
    const d = y.airAtEnd - x.airAtEnd;
    if (d >= 0.1) return ['better', `More air left at the end (${Math.round(x.airAtEnd * 100)}% → ${Math.round(y.airAtEnd * 100)}%).`];
    if (d <= -0.1) return ['worse', `Less air left at the end (${Math.round(x.airAtEnd * 100)}% → ${Math.round(y.airAtEnd * 100)}%).`];
  }
  if (y.phrases > x.phrases) return ['worse', `${y.phrases - x.phrases} more breath${y.phrases - x.phrases > 1 ? 's' : ''} than last time.`];
  return ['same', 'About the same as last time.'];
}

export function compareTakes(a: Analysis, b: Analysis): TakeCompare {
  // Match lines by their words, so a take with a skipped or added line still lines up.
  const used = new Set<number>();
  const pairs: [number | null, number | null][] = [];
  for (const la of a.lines) {
    let j = b.lines.findIndex((lb) => !used.has(lb.index) && norm(lb.text) === norm(la.text));
    if (j < 0 && b.lines[la.index] && !used.has(la.index) && a.lines.length === b.lines.length) j = la.index;
    if (j >= 0) used.add(b.lines[j]!.index);
    pairs.push([la.index, j >= 0 ? b.lines[j]!.index : null]);
  }
  for (const lb of b.lines) if (!used.has(lb.index)) pairs.push([null, lb.index]);

  const hasBreathing = a.hasBreathing && b.hasBreathing;
  const lines: LineCompare[] = pairs.map(([i, j], k) => {
    const x = i === null ? null : lineStat(a, i);
    const y = j === null ? null : lineStat(b, j);
    const [verdict, why] = judge(x, y, hasBreathing);
    return {
      index: k,
      text: (i !== null ? a.lines[i]!.text : b.lines[j!]!.text),
      a: x, b: y, verdict, why,
      curveA: hasBreathing && i !== null ? lineCurve(a, i) : [],
      curveB: hasBreathing && j !== null ? lineCurve(b, j) : [],
    };
  });

  const st = (key: string, label: string, unit: string, va: number | null, vb: number | null, higherIsBetter: boolean): StatCompare => ({
    key, label, unit, a: va, b: vb,
    improved: va === null || vb === null || Math.abs(vb - va) < 1e-9 ? null : (vb > va) === higherIsBetter,
  });
  const sa = a.stats, sb = b.stats;
  const stats: StatCompare[] = [
    ...(hasBreathing ? [st('ranOut', 'times you ran out', '', sa.ranOutCount, sb.ranOutCount, false),
      st('belly', 'breathing from the belly', '%', Math.round(sa.bellyShare * 100), Math.round(sb.bellyShare * 100), true)] : []),
    st('longest', 'longest phrase', 's', +sa.longestPhraseSec.toFixed(1), +sb.longestPhraseSec.toFixed(1), true),
    st('mean', 'average phrase', 's', +sa.meanPhraseSec.toFixed(1), +sb.meanPhraseSec.toFixed(1), true),
    ...(hasBreathing ? [st('catch', 'quick catch breaths', '', sa.catchBreaths, sb.catchBreaths, false)] : []),
    st('support', 'breath support score', '', sa.supportScore, sb.supportScore, true),
  ];

  const better = lines.filter((l) => l.verdict === 'better').length;
  const worse = lines.filter((l) => l.verdict === 'worse').length;
  const n = (k: number) => `${k} line${k === 1 ? '' : 's'}`;
  const headline = better && !worse ? `${n(better)} got better, and none got worse.`
    : better || worse ? `${n(better)} got better and ${n(worse)} got worse.`
    : 'Both takes look about the same, line by line.';
  return { lines, stats, better, worse, headline };
}
