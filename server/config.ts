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
  whisperModel: process.env.GROQ_WHISPER_MODEL?.trim() || 'whisper-large-v3-turbo',
  transcribeAudio: bool(process.env.TRANSCRIBE_AUDIO, true),
  sentryDsn: process.env.SENTRY_DSN?.trim() || '',
  /** Where sessions and recordings are saved (default ./data). */
  dataDir: process.env.DATA_DIR ? pathToFileURL(path.resolve(process.env.DATA_DIR) + path.sep) : new URL('../data/', import.meta.url),
};

export const features = () => ({
  presage: Boolean(config.presageApiKey),
  coachAgent: Boolean(config.groqApiKey),
  transcription: Boolean(config.groqApiKey) && config.transcribeAudio,
  sentry: Boolean(config.sentryDsn),
});
