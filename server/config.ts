import 'dotenv/config';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const bool = (v: string | undefined, dflt: boolean) =>
  v === undefined || v === '' ? dflt : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());

export const config = {
  port: Number(process.env.PORT ?? 8787),
  presageApiKey: process.env.PRESAGE_API_KEY?.trim() || '',
  presageTelemetry: bool(process.env.PRESAGE_TELEMETRY, false),
  /** Also ask Presage for heart rate (cardio metrics). Off by default: not every Presage plan includes it. */
  presagePulse: bool(process.env.PRESAGE_PULSE, false),
  groqApiKey: process.env.GROQ_API_KEY?.trim() || '',
  /** Only for tests or proxies; leave unset to use Groq's API. */
  groqBaseUrl: process.env.GROQ_BASE_URL?.trim() || undefined,
  groqModel: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b',
  /** Claude for the coach agent (COACH_PROVIDER=claude). Whisper and "ask the coach" stay on Groq. */
  claudeApiKey: process.env.CLAUDE_API_KEY?.trim() || process.env.ANTHROPIC_API_KEY?.trim() || '',
  claudeModel: process.env.CLAUDE_MODEL?.trim() || 'claude-opus-5-5',
  /** Prompt caching for the Claude coach (on by default; CLAUDE_CACHE=false to measure without it). */
  claudeCache: bool(process.env.CLAUDE_CACHE, true),
  /**
   * Output token budget per coach model call (Groq and Adaption). Reasoning models think before they call a
   * tool; at 1200 Sentry showed Adaption's DeepSeek hitting finish_reason "length" with no tool call, round
   * after round. 4000 leaves room to think and still call the tool.
   */
  coachMaxTokens: Number(process.env.COACH_MAX_TOKENS) > 0 ? Number(process.env.COACH_MAX_TOKENS) : 4000,
  /** The same for one "Ask the coach" answer. gpt-oss-120b thinks first too, so 400 could cut an answer off. */
  chatMaxTokens: Number(process.env.COACH_CHAT_MAX_TOKENS) > 0 ? Number(process.env.COACH_CHAT_MAX_TOKENS) : 1500,
  /** Adaption's hosted models for the coach agent (COACH_PROVIDER=adaption), OpenAI-compatible chat completions. */
  adaptionApiKey: process.env.ADAPTION_KEY?.trim() || process.env.ADAPTION_API_KEY?.trim() || '',
  adaptionModel: process.env.ADAPTION_MODEL?.trim() || 'deepseek-v4.1-flash-1017',
  adaptionBaseUrl: process.env.ADAPTION_BASE_URL?.trim() || 'https://api.prod.adaptionlabs.ai/api/v1',
  /**
   * The coach AutoScientist trained for us, served by any OpenAI-compatible server (Ollama, vLLM, llama.cpp).
   * With COACH_PROVIDER=adaption and this set, the coach writes its plan in one call with that model.
   */
  adaptionTrainedUrl: process.env.ADAPTION_TRAINED_URL?.trim() || '',
  adaptionTrainedModel: process.env.ADAPTION_TRAINED_MODEL?.trim() || 'breath-coach',
  adaptionTrainedKey: process.env.ADAPTION_TRAINED_KEY?.trim() || '',
  /** groq, claude or adaption. Default: Groq when its key is set, then Claude, then Adaption. */
  coachProvider: coachProvider(),
  whisperModel: process.env.GROQ_WHISPER_MODEL?.trim() || 'whisper-large-v3-turbo',
  transcribeAudio: bool(process.env.TRANSCRIBE_AUDIO, true),
  sentryDsn: process.env.SENTRY_DSN?.trim() || '',
  /** Optional: the address of any trace in your Sentry with its trace id replaced by {trace}, to link runs to their traces. */
  sentryTraceUrl: traceTemplate(process.env.SENTRY_TRACE_URL),
  /** Where sessions and recordings are saved (default ./data). */
  dataDir: process.env.DATA_DIR ? pathToFileURL(path.resolve(process.env.DATA_DIR) + path.sep) : new URL('../data/', import.meta.url),
};

/** The model the coach runs on, for the health check and the startup line. */
export const coachModel = () =>
  config.coachProvider === 'claude' ? config.claudeModel
    : config.coachProvider === 'adaption' ? (config.adaptionTrainedUrl ? config.adaptionTrainedModel : config.adaptionModel)
      : config.groqModel;

export const features = () => ({
  presage: Boolean(config.presageApiKey),
  coachAgent: Boolean(config.coachProvider),
  transcription: Boolean(config.groqApiKey) && config.transcribeAudio,
  sentry: Boolean(config.sentryDsn),
});

/** Only https addresses with a {trace} placeholder are used; anything else is ignored. */
export function traceTemplate(v: string | undefined): string {
  const t = v?.trim() ?? '';
  try { return t.includes('{trace}') && new URL(t.replace('{trace}', 'x')).protocol === 'https:' ? t : ''; } catch { return ''; }
}
export const traceUrl = (traceId: string | undefined) =>
  traceId && config.sentryTraceUrl && /^[0-9a-f]{32}$/i.test(traceId) ? config.sentryTraceUrl.replace('{trace}', traceId) : undefined;

function coachProvider(): 'groq' | 'claude' | 'adaption' | '' {
  const want = process.env.COACH_PROVIDER?.trim().toLowerCase();
  const groq = Boolean(process.env.GROQ_API_KEY?.trim());
  const claude = Boolean(process.env.CLAUDE_API_KEY?.trim() || process.env.ANTHROPIC_API_KEY?.trim());
  if (want === 'claude') return claude ? 'claude' : '';
  const adaption = Boolean(process.env.ADAPTION_KEY?.trim() || process.env.ADAPTION_API_KEY?.trim() || process.env.ADAPTION_TRAINED_URL?.trim());
  if (want === 'groq') return groq ? 'groq' : '';
  if (want === 'adaption') return adaption ? 'adaption' : '';
  return groq ? 'groq' : claude ? 'claude' : adaption ? 'adaption' : '';
}
