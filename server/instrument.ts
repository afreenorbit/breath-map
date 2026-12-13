// Loaded with `--import` before anything else so Sentry can auto-instrument groq-sdk.
import 'dotenv/config';
import * as Sentry from '@sentry/node';

const dsn = process.env.SENTRY_DSN?.trim();
const recordIO = !['0', 'false', 'no', 'off'].includes((process.env.SENTRY_RECORD_AI_IO ?? 'true').toLowerCase());

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || 'development',
    release: 'breath-map@0.1.0',
    tracesSampleRate: 1.0,
    // Never send request bodies (they can hold the singer's audio). AI prompts/replies only hold breath numbers and lyrics.
    dataCollection: { httpBodies: [], genAI: { inputs: recordIO, outputs: recordIO } },
  });
  console.log('[sentry] tracing on');
} else {
  console.log('[sentry] SENTRY_DSN not set, tracing off');
}
