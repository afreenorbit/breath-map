import Groq, { toFile } from 'groq-sdk';
import * as Sentry from '@sentry/node';
import { config } from './config.js';
import type { WordStamp } from '../shared/types.js';

/**
 * Optional: Groq Whisper word timestamps for the recorded singing, so breath marks
 * land on the right word. Only runs when GROQ_API_KEY is set and TRANSCRIBE_AUDIO
 * is not false. Whisper is trained on speech, so sung words can be missed; the
 * analysis falls back to spreading syllables over the sung phrases.
 */
export async function transcribeWords(audio: Buffer, filename: string, lyricsHint: string): Promise<WordStamp[] | null> {
  if (!config.groqApiKey || !config.transcribeAudio) return null;
  if (audio.byteLength > 24 * 1024 * 1024) return null; // free tier limit is 25 MB
  const groq = new Groq({ apiKey: config.groqApiKey, baseURL: config.groqBaseUrl });
  return Sentry.startSpan(
    { name: `transcribe ${config.whisperModel}`, op: 'gen_ai.transcription', attributes: { 'gen_ai.request.model': config.whisperModel, 'audio.bytes': audio.byteLength } },
    async () => {
      try {
        const res = (await groq.audio.transcriptions.create({
          file: await toFile(audio, filename),
          model: config.whisperModel,
          response_format: 'verbose_json',
          timestamp_granularities: ['word', 'segment'],
          prompt: lyricsHint.slice(0, 800),
          temperature: 0,
        })) as unknown as { words?: { word: string; start: number; end: number }[] };
        return (res.words ?? []).map((w) => ({ word: w.word.trim(), start: w.start, end: w.end }));
      } catch (err) {
        Sentry.captureException(err);
        console.warn('[whisper] transcription failed:', err instanceof Error ? err.message : err);
        return null;
      }
    },
  );
}
