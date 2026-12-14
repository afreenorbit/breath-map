import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { config } from '../config.js';
import { loadSdk, readBreathing, requestedMetrics } from './sdk.js';
import type { TracePoint } from '../../shared/types.js';

/**
 * Runs Presage on a recorded video file (used by the Rochester clip check).
 * Returns chest and belly traces with t in seconds from the start of the video.
 */
export async function runPresageOnFile(videoPath: string, opts: { maxDurationMs?: number; pulse?: boolean } = {}) {
  if (!config.presageApiKey) throw new Error('PRESAGE_API_KEY is not set');
  const { mod, messages, error } = await loadSdk();
  if (!mod) throw new Error(`Presage SDK could not load: ${error}`);

  const chest: TracePoint[] = [], belly: TracePoint[] = [];
  const pulse: { t: number; bpm: number; confidence: number }[] = [];
  let lastP = -Infinity;
  const hints: string[] = [];
  let lastC = -Infinity, lastB = -Infinity;
  let firstTs: number | null = null;
  const errors: string[] = [];

  const input = readableVideo(videoPath, opts.maxDurationMs);
  const sdk = new mod.SmartSpectraSDK({
    apiKey: config.presageApiKey,
    requestedMetrics: requestedMetrics(mod, opts.pulse ?? config.presagePulse),
    enableTelemetry: config.presageTelemetry,
  });
  sdk.on('metrics', (buf: Buffer) => {
    const d = readBreathing(messages, buf);
    for (const p of d.chest) {
      if (p.tsUs <= lastC) continue;
      lastC = p.tsUs; firstTs ??= p.tsUs;
      chest.push({ t: p.tsUs, v: p.v });
    }
    for (const p of d.belly) {
      if (p.tsUs <= lastB) continue;
      lastB = p.tsUs; firstTs ??= p.tsUs;
      belly.push({ t: p.tsUs, v: p.v });
    }
    for (const p of d.pulse) { if (p.tsUs <= lastP) continue; lastP = p.tsUs; pulse.push({ t: p.tsUs, bpm: p.bpm, confidence: p.confidence }); }
  });
  sdk.on('validationStatus', (code: number, _ts: number, hint: string) => { if (code !== 0 && hint) hints.push(hint); });
  sdk.on('error', (code: number, message: string) => errors.push(`${code}: ${message}`));
  sdk.useFile(input.path, { maxDurationMs: opts.maxDurationMs });
  sdk.start();
  await new Promise<void>((resolve) => {
    // waitUntilComplete blocks the thread, so poll it in short slices.
    const tick = () => (sdk.waitUntilComplete(200) ? resolve() : setTimeout(tick, 0));
    tick();
  });
  try { await sdk.destroy(); } catch { /* ignore */ }
  input.cleanup();

  // File timestamps may be relative to the file (small numbers) or epoch-based; normalise both.
  // Relative (< ~11 days in µs) → already from the start of the file. Epoch-based →
  // measure from the first trace sample, which can be a second or two after the
  // video starts; scripts/ursing/check.ts searches a small offset to correct this.
  const origin = firstTs !== null && firstTs > 1e12 ? firstTs : 0;
  const rel = (p: TracePoint) => ({ t: (p.t - origin) / 1e6, v: p.v });
  const relP = (p: { t: number; bpm: number; confidence: number }) => ({ ...p, t: (p.t - origin) / 1e6 });
  return { chest: chest.map(rel), belly: belly.map(rel), pulse: pulse.map(relP), hints, errors, epochTimestamps: origin !== 0 };
}

/**
 * The OpenCV inside Presage's Windows runtime has no MP4/WebM decoder, so it reports
 * "Failed to open video file" ("SmartSpectra input is unavailable"). Its built-in MJPEG
 * reader works, so on Windows convert to MJPEG AVI first. ffmpeg also applies the
 * rotation flag of phone videos (an unrotated portrait video has no face Presage can find)
 * and keeps the timeline, so trace times still match the original file.
 */
export function readableVideo(videoPath: string, maxDurationMs?: number, platform = process.platform): { path: string; cleanup: () => void } {
  if (platform !== 'win32' || /\.avi$/i.test(videoPath)) return { path: videoPath, cleanup: () => undefined };
  const dir = mkdtempSync(path.join(tmpdir(), 'bm-presage-'));
  const out = path.join(dir, 'video.avi');
  const r = spawnSync('ffmpeg', [
    '-v', 'error', '-y', '-i', videoPath,
    ...(maxDurationMs ? ['-t', String(maxDurationMs / 1000)] : []),
    // Longer side at most 854 px, even sizes, aspect kept.
    '-an', '-vf', "scale='if(gt(iw,ih),min(854,iw),-2)':'if(gt(iw,ih),-2,min(854,ih))'",
    '-c:v', 'mjpeg', '-q:v', '3', out,
  ], { encoding: 'utf8', windowsHide: true });
  if (r.error || r.status !== 0) {
    rmSync(dir, { recursive: true, force: true });
    throw new Error(`On Windows, Presage reads only MJPEG AVI, and converting with ffmpeg failed: ${r.error?.message ?? r.stderr?.trim().slice(0, 200)}. Install ffmpeg (winget install ffmpeg) and try again.`);
  }
  return { path: out, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
