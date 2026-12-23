// Types shared by the server and the web app.

/** One sample of the chest (upper) or belly (lower) breathing trace. t = seconds from session start. */
export interface TracePoint { t: number; v: number }

/** Loudness envelope sample from the microphone. rms is 0..1. */
export interface RmsPoint { t: number; rms: number }

export interface WordStamp { word: string; start: number; end: number }

export interface RawSession {
  id: string;
  createdAt: string;
  title: string;
  lyrics: string;
  source: 'live' | 'sample' | 'file';
  simulated?: boolean;
  durationSec: number;
  chest: TracePoint[];
  belly: TracePoint[];
  breathingRate: { t: number; bpm: number; confidence: number }[];
  /** Heart rate from Presage, only when PRESAGE_PULSE=true. */
  pulse?: { t: number; bpm: number; confidence: number }[];
  rms: RmsPoint[];
  words?: WordStamp[];
  audioFile?: string;
  hints?: string[];
  /** How well Presage could see the singer during a live take (counts from its readiness codes and the frame feed). */
  reading?: LiveReading;
  analysis?: Analysis;
  coach?: CoachReport;
  chat?: ChatTurn[];
}

export interface Inhale {
  start: number;      // trough time (s)
  peak: number;       // peak time (s)
  depth: number;      // 0..~1.5, relative to the session's breathing range
  chestShare: number; // 0..1, share of the rise that came from the chest trace
  catchBreath: boolean;
  inGap: boolean;     // happened while the singer was silent
  /** camera = Presage alone; camera+mic = timing set by the silent window the microphone heard. */
  via?: 'camera' | 'camera+mic';
}

export interface Phrase {
  index: number;
  start: number;
  end: number;
  lineIndex: number | null;
  text: string;
  meanLoudness: number;
  airAtStart: number; // 0..1 estimated air in the lungs
  airAtEnd: number;   // 0..1
  ranOut: boolean;
  ranOutReason?: string;
  inhaleBefore: number | null; // index into inhales
}

export interface LyricLine {
  index: number;
  text: string;
  syllables: number;
  start: number | null;
  end: number | null;
  phraseIndexes: number[];
  words: { text: string; start: number | null; end: number | null }[];
}

export interface HeartSummary {
  readings: number;
  stableShare: number;
  startBpm: number;
  endBpm: number;
  meanBpm: number;
  peakBpm: number;
  peakAt: number;
  singingBpm: number | null;
  /** Median around the phrases where you ran out vs everywhere else (null when too few readings). */
  ranOutBpm: number | null;
  otherBpm: number | null;
  series: { t: number; bpm: number }[];
}

export interface Analysis {
  version: 1;
  /** False when there was no Presage breathing data (no key, or camera couldn't see the chest). */
  hasBreathing: boolean;
  orientationFlipped: boolean;
  inhales: Inhale[];
  phrases: Phrase[];
  lines: LyricLine[];
  stats: {
    singingSec: number;
    breaths: number;
    meanPhraseSec: number;
    longestPhraseSec: number;
    ranOutCount: number;
    catchBreaths: number;
    bellyShare: number; // 0..1 average share of breathing from the belly
    breathsPerMinute: number | null;
    supportScore: number | null; // from yourCode.ts, null until written
  };
  alignment: 'words' | 'syllables' | 'none';
  /** Only when Presage heart rate was on (PRESAGE_PULSE=true) and stable enough. */
  heart?: HeartSummary;
  /** How much to trust the breathing reading (null without breathing data). */
  quality?: ReadingQuality | null;
  /** 10 Hz curves for drawing: chest/belly motion and estimated air, all scaled 0..1-ish. */
  curve: { t: number; chest: number; belly: number; air: number }[];
}

export type MarkKind = 'kept' | 'move' | 'add' | 'ran_out';

export interface BreathMark {
  lineIndex: number;
  /** Insert the mark after this many words of the line (0 = before the first word). */
  afterWord: number;
  kind: MarkKind;
  note: string;
}

export interface Drill {
  id: string;
  name: string;
  minutes: number;
  why: string;
  steps: string[];
}

/** What one coach agent run cost and did, shown on the Agent runs page and mirrored in the Sentry trace. */
export interface AgentRun {
  latencyMs: number;
  rounds: number;
  model: string;
  fallbackFrom?: string;
  tools: { name: string; ok: boolean; ms: number; error?: string }[];
  inputTokens: number;
  outputTokens: number;
  /** Of inputTokens, how many were read from the provider's prompt cache (cheaper) and written to it. */
  cachedInputTokens?: number;
  cacheWriteTokens?: number;
  /** Estimated from the model's list price; null when the price isn't known. */
  costUsd: number | null;
  outcome: 'finished' | 'forced_finish' | 'gave_up' | 'failed';
  /** Model replies that hit the output token limit, with or without a tool call. Left out when there were none. */
  truncatedRounds?: number;
  error?: string;
}

export interface CoachReport {
  by: 'agent' | 'rules';
  model?: string;
  summary: string;
  marks: BreathMark[];
  drills: Drill[];
  focus: string[];
  warmup?: string;
  encouragement?: string;
  generatedAt: string;
  traceId?: string;
  usage?: { inputTokens: number; outputTokens: number };
  run?: AgentRun;
  /** The singer's 👍/👎 on this advice, also sent to Sentry as user feedback on the run's trace. */
  feedback?: CoachFeedback;
}

/** Presage readiness during a live take: how often it said "ok", what got in the way, and how smooth the frame feed was. */
export interface LiveReading {
  framesSent: number;
  framesFailed: number;
  /** Times the browser stalled long enough that the gap had to be closed before Presage saw it. */
  stalls: number;
  /** Readiness reports from Presage, by code (0 = ok). */
  codes: Record<string, number>;
  /** Live coach cues shown to the singer during the take, by kind (low_air, belly, good, long_phrase). */
  cues?: Record<string, number>;
}

/** How much to trust this take's breathing reading. */
export interface ReadingQuality {
  /** Share of the take with a fresh camera breathing sample (no hole longer than 1 s). */
  coverage: number;
  /** Share of Presage's readiness reports that said ok (live takes only). */
  okShare: number | null;
  /** The framing problems Presage reported most, in plain words, most frequent first. */
  issues: { code: number; advice: string; share: number }[];
  /** Breaths whose timing came from the silent window the microphone heard. */
  timedByMic: number;
  level: 'good' | 'fair' | 'poor';
}

export interface CoachFeedback { vote: 'up' | 'down'; note?: string; at: string; eventId?: string }

export interface ChatTurn { role: 'user' | 'coach'; text: string; at: string }

export interface Health {
  ok: true;
  features: { presage: boolean; coachAgent: boolean; transcription: boolean; sentry: boolean };
  presageSdk: 'loaded' | 'missing' | 'unsupported-platform';
  /** When the SDK didn't load: the likely cause and fix, in plain words (Windows only for now). */
  presageHint?: string;
  model: string;
  /** Set when SENTRY_TRACE_URL is: a link template with {trace} in it. */
  traceUrl?: string;
}

/** Messages the server pushes over the live WebSocket. */
export type LiveServerMsg =
  | { type: 'status'; state: 'starting' | 'running' | 'stopped' | 'error' | 'no-key' | 'no-sdk'; message?: string }
  | { type: 'trace'; chest: TracePoint[]; belly: TracePoint[]; rate?: number }
  | { type: 'hint'; code: number; hint: string; advice: string }
  | { type: 'error'; code: number; message: string; retryable: boolean };

/** JSON messages the browser sends over the live WebSocket (video frames go as binary). */
export type LiveClientMsg =
  | { type: 'start'; width: number; height: number; startedAtMs: number }
  | { type: 'rms'; points: RmsPoint[] }
  /** A live coach cue the page just showed (counted for the take's Sentry span and metrics). */
  | { type: 'cue'; kind: string }
  | { type: 'stop' };

/** Binary frame header: u8 type(=1) | u32 width | u32 height | f64 timestampUs | RGBA bytes. Little-endian. */
export const FRAME_HEADER_BYTES = 1 + 4 + 4 + 8;

/** GET /api/adaption: what the Adaption training run has produced (Coach training page). */
export interface TrainingStatus {
  rows: { singerUp: number; singerDown: number; teacher: number; invented: number; training: number };
  teacherScore: number | null;
  inventedLanguages: Record<string, number>;
  examples: { teacher?: { prompt: string; completion: string }; invented?: { prompt: string; completion: string } };
  state: { inventId?: string; trainDatasetId?: string; runId?: string; runModel?: string; lastInvent?: Record<string, unknown>; lastRun?: Record<string, unknown> };
  /** The last progress line of the AutoScientist run, from data/adaption/train.log. */
  training: { status: string; iterations: number; maxIterations: number; bestWinRate: number | null } | null;
  checkpoint: { bytes: number; at: string } | null;
  quality: { at: string; takes: number; winRate: number | null; results: { coach: string; mean: number; checks: Record<string, number> }[] } | null;
}

/** One singer question and a coach's answer, invented by Adaption's Adaptive Data (GET /api/coach-qa). */
export interface CoachQa { q: string; a: string; lang: string }
export interface CoachQaResult { total: number; counts: Record<string, number>; matches: number; items: CoachQa[] }
