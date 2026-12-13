import 'dotenv/config';

const bool = (v: string | undefined, dflt: boolean) =>
  v === undefined || v === '' ? dflt : ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());

export const config = {
  port: Number(process.env.PORT ?? 8787),
  presageApiKey: process.env.PRESAGE_API_KEY?.trim() || '',
  presageTelemetry: bool(process.env.PRESAGE_TELEMETRY, false),
  groqApiKey: process.env.GROQ_API_KEY?.trim() || '',
  groqModel: process.env.GROQ_MODEL?.trim() || 'openai/gpt-oss-120b',
  whisperModel: process.env.GROQ_WHISPER_MODEL?.trim() || 'whisper-large-v3-turbo',
  transcribeAudio: bool(process.env.TRANSCRIBE_AUDIO, true),
  sentryDsn: process.env.SENTRY_DSN?.trim() || '',
  dataDir: new URL('../data/', import.meta.url),
};

export const features = () => ({
  presage: Boolean(config.presageApiKey),
  coachAgent: Boolean(config.groqApiKey),
  transcription: Boolean(config.groqApiKey) && config.transcribeAudio,
  sentry: Boolean(config.sentryDsn),
});
