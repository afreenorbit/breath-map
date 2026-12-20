import type { Analysis, BreathMark, Drill, MarkKind } from '../../shared/types.js';
import { DRILLS, drillIds } from './drills.js';
import { findProblems } from './context.js';

/** State the agent builds up through tool calls. */
export interface CoachDraft {
  marks: BreathMark[];
  drills: (Drill & { why: string })[];
  summary?: string;
  focus?: string[];
  finished: boolean;
}

export const TOOL_DEFS = [
  {
    type: 'function' as const,
    function: {
      name: 'get_overview',
      description: 'Session stats and a one-line summary of every lyric line (phrases, breaths, whether air ran out). Call this first.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'get_line_detail',
      description: 'Word timings, phrases, air levels and inhales for one lyric line.',
      parameters: { type: 'object', properties: { line: { type: 'integer', description: 'Lyric line index (0-based)' } }, required: ['line'], additionalProperties: false },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'find_problem_spots',
      description: 'Where the singer ran out of air, took quick catch breaths, or breathed mostly from the chest.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'place_breath_mark',
      description: 'Put a breath mark on the lyric sheet. kind: "kept" = good breath to keep, "move" = breath to move here instead, "add" = new breath to add, "ran_out" = the singer ran out of air before this point.',
      parameters: {
        type: 'object',
        properties: {
          line: { type: 'integer' },
          after_word: { type: 'integer', description: 'Number of words of the line before the mark (0 = start of the line)' },
          kind: { type: 'string', enum: ['kept', 'move', 'add', 'ran_out'] },
          note: { type: 'string', description: 'Short note to the singer, under 15 words' },
        },
        required: ['line', 'after_word', 'kind', 'note'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'prescribe_drill',
      description: `Add a practice drill. drill_id must be one of: ${drillIds.join(', ')}.`,
      parameters: {
        type: 'object',
        properties: { drill_id: { type: 'string', enum: drillIds }, why: { type: 'string', description: 'Why this singer needs it, from their data, one sentence' } },
        required: ['drill_id', 'why'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function' as const,
    function: {
      name: 'finish',
      description: 'Finish the coaching report. Call once, after placing marks and drills.',
      parameters: {
        type: 'object',
        properties: {
          summary: { type: 'string', description: '2-3 warm, specific sentences to the singer' },
          focus: { type: 'array', items: { type: 'string' }, description: 'Up to 3 short things to focus on next time' },
        },
        required: ['summary', 'focus'],
        additionalProperties: false,
      },
    },
  },
];

type Args = Record<string, unknown>;
const int = (x: unknown) => (typeof x === 'number' ? Math.round(x) : Number.parseInt(String(x), 10));

/** Seen in Sentry traces: on a take with no lyrics the model still asked for line 0, and got "Lines are 0..-1". */
export const NO_LYRICS = 'This take has no lyrics, so there are no lines or words to mark. Coach from get_overview and find_problem_spots, prescribe drills, then call finish.';
const noLine = (a: Analysis, asked: unknown) => new Error(a.lines.length ? `No line ${asked}. Lines are 0..${a.lines.length - 1}.` : NO_LYRICS);

/** Runs one tool call. Returns a JSON-serialisable result for the model. Throws on bad input. */
export function runTool(name: string, args: Args, a: Analysis, draft: CoachDraft): unknown {
  switch (name) {
    case 'get_overview':
      return {
        stats: a.stats,
        alignment: a.alignment,
        ...(a.lines.length ? {} : { note: NO_LYRICS }),
        ...(a.heart ? { heart: { startBpm: a.heart.startBpm, endBpm: a.heart.endBpm, meanBpm: a.heart.meanBpm, peakBpm: a.heart.peakBpm, peakAt: a.heart.peakAt, nearRanOutBpm: a.heart.ranOutBpm, elsewhereBpm: a.heart.otherBpm, note: 'Camera heart rate for practice only. Mention nerves only if it clearly settles or climbs; never give medical advice.' } } : {}),
        lines: a.lines.map((l) => {
          const ph = l.phraseIndexes.map((i) => a.phrases[i]);
          return {
            line: l.index,
            text: l.text,
            words: l.words.length,
            seconds: l.start !== null && l.end !== null ? +(l.end - l.start).toFixed(1) : null,
            phrases: ph.length,
            ranOut: ph.some((p) => p.ranOut),
            airAtEnd: ph.length ? ph[ph.length - 1].airAtEnd : null,
          };
        }),
      };
    case 'get_line_detail': {
      const i = int(args.line);
      const l = a.lines[i];
      if (!l) throw noLine(a, args.line);
      const s = (l.start ?? 0) - 1.5, e = (l.end ?? 0) + 0.5;
      return {
        line: i,
        text: l.text,
        words: l.words.map((w, k) => ({ k, word: w.text, start: w.start, end: w.end })),
        phrases: l.phraseIndexes.map((pi) => a.phrases[pi]).map((p) => ({ start: p.start, end: p.end, text: p.text, airAtStart: p.airAtStart, airAtEnd: p.airAtEnd, ranOut: p.ranOut, reason: p.ranOutReason })),
        inhales: a.inhales.filter((ih) => ih.start >= s && ih.start <= e).map((ih) => ({ at: ih.start, depth: ih.depth, chestShare: ih.chestShare, catchBreath: ih.catchBreath, duringSilence: ih.inGap })),
      };
    }
    case 'find_problem_spots':
      return findProblems(a);
    case 'place_breath_mark': {
      const line = int(args.line), after = int(args.after_word);
      const l = a.lines[line];
      if (!l) throw noLine(a, args.line);
      if (!(after >= 0 && after <= l.words.length)) throw new Error(`after_word must be 0..${l.words.length} for line ${line}.`);
      const kind = String(args.kind) as MarkKind;
      if (!['kept', 'move', 'add', 'ran_out'].includes(kind)) throw new Error('Bad kind.');
      const note = String(args.note ?? '').slice(0, 120);
      const existing = draft.marks.find((m) => m.lineIndex === line && m.afterWord === after);
      if (existing) Object.assign(existing, { kind, note });
      else draft.marks.push({ lineIndex: line, afterWord: after, kind, note });
      return { ok: true, marks: draft.marks.length };
    }
    case 'prescribe_drill': {
      const d = DRILLS[String(args.drill_id)];
      if (!d) throw new Error(`Unknown drill. Use one of ${drillIds.join(', ')}.`);
      if (draft.drills.some((x) => x.id === d.id)) return { ok: true, note: 'already prescribed' };
      if (draft.drills.length >= 4) throw new Error('Four drills is the limit.');
      draft.drills.push({ ...d, why: String(args.why ?? d.why).slice(0, 200) });
      return { ok: true, drills: draft.drills.length };
    }
    case 'finish':
      draft.summary = String(args.summary ?? '').slice(0, 600);
      draft.focus = Array.isArray(args.focus) ? args.focus.map(String).slice(0, 3) : [];
      draft.finished = true;
      return { ok: true };
    default:
      throw new Error(`Unknown tool ${name}`);
  }
}
