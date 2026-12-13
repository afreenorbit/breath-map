/**
 * Analyse a video the singer recorded earlier (phone or laptop): loudness and audio
 * come from the video's soundtrack via ffmpeg, breathing from Presage's file mode.
 */
import * as Sentry from '@sentry/node';
import { spawn, spawnSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RawSession, TracePoint } from '../shared/types.js';
import { config } from './config.js';
import { rmsFromFile, evaluate } from './eval/clipCheck.js';
import { runPresageOnFile } from './presage/file.js';

export const MAX_VIDEO_SECONDS = 180;
export const hasFfmpeg = () => spawnSync('ffmpeg', ['-version']).status === 0;

function extractAudio(video: string, out: string) {
  return new Promise<void>((resolve, reject) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-y', '-i', video, '-t', String(MAX_VIDEO_SECONDS), '-vn', '-ac', '1', '-ar', '16000', out], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg could not read the video's sound: ${err.trim().slice(0, 200)}`))));
  });
}

/** Fills the session's loudness, audio and (with a Presage key) breathing traces from a video file. */
export async function loadVideoIntoSession(s: RawSession, videoPath: string) {
  return Sentry.startSpan({ name: 'read recorded video', op: 'breath_map.video_file', attributes: { 'breath_map.session_id': s.id } }, async (span) => {
    const rms = (await rmsFromFile(videoPath)).filter((p) => p.t <= MAX_VIDEO_SECONDS);
    if (rms.length < 50) throw new Error('This video has no sound track, or it is under a second long.');
    const audioDir = path.join(fileURLToPath(config.dataDir), 'audio');
    await mkdir(audioDir, { recursive: true });
    const audioFile = `${s.id}.wav`;
    await extractAudio(videoPath, path.join(audioDir, audioFile));
    s.audioFile = audioFile;
    s.rms = rms;
    s.durationSec = rms.at(-1)!.t;
    s.source = 'file';
    s.hints = [];
    let chest: TracePoint[] = [], belly: TracePoint[] = [];
    if (config.presageApiKey) {
      try {
        const r = await runPresageOnFile(videoPath, { maxDurationMs: MAX_VIDEO_SECONDS * 1000 });
        s.hints = [...new Set([...r.hints, ...r.errors])].slice(0, 20);
        // Presage's file clock can start at an arbitrary point; line it up with the singing gaps.
        const offset = r.epochTimestamps ? evaluate(r.chest, r.belly, rms, { searchOffset: true }).score.offsetSec ?? 0 : 0;
        chest = r.chest.map((p) => ({ t: p.t + offset, v: p.v }));
        belly = r.belly.map((p) => ({ t: p.t + offset, v: p.v }));
        if (r.pulse.length) s.pulse = r.pulse.map((p) => ({ ...p, t: p.t + offset }));
        span.setAttribute('breath_map.clock_offset_sec', offset);
      } catch (err) {
        s.hints.push(`Breathing could not be read from this video: ${err instanceof Error ? err.message : String(err)}`);
        Sentry.captureException(err);
      }
    }
    s.chest = chest;
    s.belly = belly;
    s.breathingRate = [];
    span.setAttributes({ 'breath_map.duration_sec': s.durationSec, 'breath_map.chest_samples': chest.length, 'breath_map.belly_samples': belly.length });
    return s;
  });
}
