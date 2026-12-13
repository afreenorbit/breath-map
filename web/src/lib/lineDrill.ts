/**
 * Practise-a-line logic (no browser APIs, so it is unit tested).
 *
 * 1. planForLine() turns one lyric line plus the coach's breath marks into a plan:
 *    the chunks you should sing in one breath each, with a target length per chunk.
 * 2. VoiceSegmenter turns microphone loudness into voiced segments (phrases) and the
 *    silent gaps between them (where you breathed).
 * 3. scoreAttempt() compares an attempt with the plan: did you breathe where the
 *    coach marked, did you add breaths, did each chunk hold steady to the end?
 */
import type { Analysis, BreathMark } from '../../../shared/types';

export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z']/g, '');
  if (!w) return 0;
  const g = w.replace(/([^aeiouytd])ed$/, '$1').replace(/([^aeiouy])es$/, '$1').replace(/([^aeiouy])e$/, '$1').match(/[aeiouy]+/g);
  return Math.max(1, g ? g.length : 1);
}

export interface Chunk { from: number; to: number; text: string; syllables: number; targetSec: number }
export interface LinePlan {
  lineIndex: number;
  words: string[];
  /** afterWord indexes (1..words.length-1) where the plan says to breathe inside the line. */
  breathAfter: number[];
  chunks: Chunk[];
  lineSec: number;
  /** Where the original take ran out on this line, as afterWord indexes. */
  ranOutAfter: number[];
  /** Start/end of the line in the original recording, when known. */
  original: { start: number; end: number } | null;
}

/** Seconds per syllable when the take has no timing for this line (a moderate ballad pace). */
export const DEFAULT_SEC_PER_SYLLABLE = 0.32;

export function planForLine(a: Analysis, marks: BreathMark[], lineIndex: number): LinePlan {
  const line = a.lines[lineIndex];
  if (!line) throw new Error(`No line ${lineIndex + 1} in this take`);
  const words = line.words.map((w) => w.text);
  const n = words.length;
  const mine = marks.filter((m) => m.lineIndex === lineIndex);
  const breathAfter = [...new Set(mine.filter((m) => m.kind !== 'ran_out' && m.afterWord > 0 && m.afterWord < n).map((m) => m.afterWord))].sort((x, y) => x - y);
  const ranOutAfter = mine.filter((m) => m.kind === 'ran_out').map((m) => m.afterWord);

  // Word durations: from word timings when we have them, otherwise syllable share.
  const syl = words.map(syllables);
  const timed = line.words.every((w) => w.start != null && w.end != null) && n > 0;
  const original = line.start != null && line.end != null && line.end > line.start ? { start: line.start, end: line.end } : null;
  const totalSyl = syl.reduce((s, x) => s + x, 0) || 1;
  const lineSec = original ? original.end - original.start : totalSyl * DEFAULT_SEC_PER_SYLLABLE;
  const wordSec = words.map((_, i) => {
    if (timed) {
      const w = line.words[i]!;
      const next = line.words[i + 1];
      // include the gap to the next word so chunks cover the whole line
      const end = next?.start != null ? Math.max(w.end!, next.start) : w.end!;
      return Math.max(0.05, end - w.start!);
    }
    return (syl[i]! / totalSyl) * lineSec;
  });

  const cuts = [0, ...breathAfter, n];
  const chunks: Chunk[] = [];
  for (let k = 0; k < cuts.length - 1; k++) {
    const from = cuts[k]!, to = cuts[k + 1]!;
    if (to <= from) continue;
    chunks.push({
      from, to,
      text: words.slice(from, to).join(' '),
      syllables: syl.slice(from, to).reduce((s, x) => s + x, 0),
      targetSec: round1(wordSec.slice(from, to).reduce((s, x) => s + x, 0)),
    });
  }
  return { lineIndex, words, breathAfter, chunks, lineSec: round1(lineSec), ranOutAfter, original };
}

/** The line to suggest first: the first line you ran out on, else the longest one. */
export function suggestLine(a: Analysis): number {
  const ran = a.lines.find((l) => l.phraseIndexes.some((i) => a.phrases[i]?.ranOut));
  if (ran) return ran.index;
  let best = 0, bestSyl = -1;
  for (const l of a.lines) if (l.syllables > bestSyl) { best = l.index; bestSyl = l.syllables; }
  return best;
}

export interface Segment { start: number; end: number; steadiness: number; fade: number }
export interface Attempt { segments: Segment[]; start: number; end: number }
export type SegState = 'calibrating' | 'ready' | 'voicing' | 'paused' | 'done';

/**
 * Splits mic loudness into sung segments. A gap of at least `breathSec` of quiet
 * counts as a breath; `endSec` of quiet after singing ends the attempt.
 */
export class VoiceSegmenter {
  state: SegState = 'calibrating';
  floor = 0;
  threshold = 0;
  segments: Segment[] = [];
  private calib: number[] = [];
  private t0 = 0;
  private aboveSince: number | null = null;
  private belowSince: number | null = null;
  private segStart = 0;
  private levels: number[] = [];

  constructor(private opts = { calibrateSec: 1.2, onSec: 0.08, breathSec: 0.22, endSec: 1.6 }) {}

  /** Start time of the phrase being sung right now, or null between phrases. */
  get openSince(): number | null { return this.state === 'voicing' ? this.segStart : null; }

  push(t: number, rms: number): Attempt | null {
    if (this.state === 'done') return null;
    if (this.state === 'calibrating') {
      if (!this.calib.length) this.t0 = t;
      this.calib.push(rms);
      if (t - this.t0 >= this.opts.calibrateSec) {
        const s = [...this.calib].sort((x, y) => x - y);
        this.floor = s[Math.floor(s.length * 0.6)] ?? 0;
        this.threshold = Math.max(this.floor * 2.5, this.floor + 0.012);
        this.state = 'ready';
      }
      return null;
    }
    const loud = rms > this.threshold;
    if (this.state === 'ready' || this.state === 'paused') {
      if (loud) {
        this.aboveSince ??= t;
        if (t - this.aboveSince >= this.opts.onSec) {
          this.state = 'voicing'; this.segStart = this.aboveSince; this.levels = []; this.belowSince = null;
        }
      } else {
        this.aboveSince = null;
        if (this.state === 'paused' && this.belowSince !== null && t - this.belowSince >= this.opts.endSec) return this.finish();
      }
      return null;
    }
    // voicing
    if (loud) { this.belowSince = null; this.levels.push(rms); return null; }
    this.belowSince ??= t;
    if (t - this.belowSince >= this.opts.breathSec) {
      this.closeSegment(this.belowSince);
      this.state = 'paused';
      this.aboveSince = null;
    }
    return null;
  }

  /** Ends the attempt now (e.g. the singer pressed stop). */
  finish(): Attempt | null {
    if (this.state === 'voicing') this.closeSegment(this.belowSince ?? this.segStart + this.levels.length * 0.02);
    this.state = 'done';
    if (!this.segments.length) return null;
    return { segments: this.segments, start: this.segments[0]!.start, end: this.segments.at(-1)!.end };
  }

  private closeSegment(end: number) {
    const len = end - this.segStart;
    if (len >= 0.15) this.segments.push({ start: this.segStart, end, steadiness: steadinessOf(this.levels), fade: fadeOf(this.levels) });
    this.levels = [];
  }
}

/** 100 = even loudness across the middle 80% of the segment. */
export function steadinessOf(levels: number[]): number {
  if (levels.length < 4) return 0;
  const cut = Math.floor(levels.length * 0.1);
  const mid = levels.slice(cut, levels.length - cut);
  const m = mid.reduce((a, b) => a + b, 0) / mid.length;
  if (m <= 0) return 0;
  const sd = Math.sqrt(mid.reduce((a, b) => a + (b - m) ** 2, 0) / mid.length);
  return Math.max(0, Math.min(100, Math.round(100 * (1 - sd / m))));
}

/** How much quieter the last fifth is than the first fifth (0 = held, 1 = faded to nothing). A big fade means air ran low. */
export function fadeOf(levels: number[]): number {
  if (levels.length < 10) return 0;
  const k = Math.max(2, Math.floor(levels.length / 5));
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const first = mean(levels.slice(0, k)), last = mean(levels.slice(-k));
  if (first <= 0) return 0;
  return Math.max(0, Math.min(1, round2(1 - last / first)));
}

export interface ChunkResult { text: string; targetSec: number; sungSec: number | null; steadiness: number | null; faded: boolean }
export interface DrillScore {
  score: number; // 0..100
  breathsPlanned: number;
  breathsTaken: number;
  /** Planned breaths you took within the tolerance. */
  matched: number;
  /** Breaths you took where the plan had none. */
  extra: number;
  /** Planned breaths you sang straight through. */
  missed: number;
  chunks: ChunkResult[];
  verdict: string;
  tip: string;
}

/**
 * Where a breath sits as a fraction of the line. For the plan that comes from the
 * chunk target lengths; for the attempt it comes from the gaps you left.
 */
export function plannedPositions(plan: LinePlan): number[] {
  const total = plan.chunks.reduce((s, c) => s + c.targetSec, 0) || 1;
  let acc = 0;
  return plan.chunks.slice(0, -1).map((c) => (acc += c.targetSec) / total);
}

export function attemptPositions(att: Attempt): number[] {
  const singing = att.segments.reduce((s, g) => s + (g.end - g.start), 0) || 1;
  let acc = 0;
  return att.segments.slice(0, -1).map((g) => (acc += g.end - g.start) / singing);
}

export function scoreAttempt(plan: LinePlan, att: Attempt, tolerance = 0.12): DrillScore {
  const want = plannedPositions(plan);
  const got = attemptPositions(att);
  // greedy match: each planned breath takes the closest unused breath you took
  const used = new Set<number>();
  let matched = 0;
  for (const w of want) {
    let best = -1, bestD = Infinity;
    got.forEach((g, i) => { const d = Math.abs(g - w); if (!used.has(i) && d < bestD) { best = i; bestD = d; } });
    if (best >= 0 && bestD <= tolerance) { used.add(best); matched++; }
  }
  const extra = got.length - used.size;
  const missed = want.length - matched;

  // Pair chunks with segments when the counts agree; otherwise report the whole line as one.
  const chunks: ChunkResult[] = plan.chunks.map((c, i) => {
    const seg = att.segments.length === plan.chunks.length ? att.segments[i]! : null;
    return {
      text: c.text,
      targetSec: c.targetSec,
      sungSec: seg ? round1(seg.end - seg.start) : null,
      steadiness: seg ? seg.steadiness : null,
      faded: seg ? seg.fade >= 0.5 : false,
    };
  });
  const faded = att.segments.filter((s) => s.fade >= 0.5).length;
  const steady = att.segments.length ? att.segments.reduce((s, g) => s + g.steadiness, 0) / att.segments.length : 0;

  // 60 points for breathing where planned, 25 for steady tone, 15 for not fading out.
  const placement = want.length ? (matched / want.length) * 60 : 60;
  const penalty = Math.min(placement, extra * 15);
  const score = Math.round(Math.max(0, placement - penalty) + steady * 0.25 + (att.segments.length ? (1 - faded / att.segments.length) * 15 : 0));

  let verdict: string, tip: string;
  if (missed === 0 && extra === 0 && faded === 0) {
    verdict = want.length ? `You breathed exactly where the plan says and held every chunk.` : `One breath for the whole line, held to the end.`;
    tip = `Sing it twice more the same way, then try the full song.`;
  } else if (extra > 0 && missed === 0) {
    verdict = `You added ${extra} breath${extra > 1 ? 's' : ''} the plan doesn't have.`;
    tip = `Take a fuller, lower breath at the start so the first chunk lasts. Sip at the marks only.`;
  } else if (missed > 0 && extra === 0) {
    verdict = `You sang through ${missed} planned breath${missed > 1 ? 's' : ''}.`;
    tip = faded ? `The end faded, so take the breath at the mark even if it feels early.` : `That's fine if you still had air. If the end felt tight, take the marked breath.`;
  } else if (missed > 0 && extra > 0) {
    verdict = `Your breaths landed in different places from the plan.`;
    tip = `Say the line once, breathing only at the marks, then sing it.`;
  } else {
    verdict = `Breaths in the right places, but ${faded} chunk${faded > 1 ? 's' : ''} faded at the end.`;
    tip = `Keep the belly out a little longer as you sing so the air comes out evenly.`;
  }
  return { score: Math.max(0, Math.min(100, score)), breathsPlanned: want.length, breathsTaken: got.length, matched, extra, missed, chunks, verdict, tip };
}

/** Where the pace guide cursor should be (word index) t seconds into the line at the original tempo. */
export function wordAt(plan: LinePlan, t: number): number {
  const total = plan.chunks.reduce((s, c) => s + c.targetSec, 0);
  if (t <= 0 || !total) return 0;
  let acc = 0;
  for (const c of plan.chunks) {
    if (t < acc + c.targetSec) {
      const f = (t - acc) / c.targetSec;
      return Math.min(c.to - 1, c.from + Math.floor(f * (c.to - c.from)));
    }
    acc += c.targetSec;
  }
  return plan.words.length;
}

const round1 = (x: number) => Math.round(x * 10) / 10;
const round2 = (x: number) => Math.round(x * 100) / 100;
