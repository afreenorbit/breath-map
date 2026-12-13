/**
 * Checks Presage's breathing reading against the singer's own voice track.
 *
 * Idea: a singer can only breathe in while they are not singing. The isolated vocal
 * track tells us exactly when the voice was silent, so a good breathing reading
 * should show inhales in (most of) those gaps and few inhales mid-phrase.
 * This is a sanity check, not a clinical validation.
 */
import { spawn } from 'node:child_process';
import type { Inhale, RmsPoint, TracePoint } from '../../shared/types.js';
import { findPhrases, type VoicedSpan } from '../analysis/phrases.js';
import { buildSignal, findInhales } from '../analysis/breath.js';

/** Loudness envelope (50 Hz) of any audio/video file, via ffmpeg. */
export async function rmsFromFile(file: string, hz = 50): Promise<RmsPoint[]> {
  const sr = 16000;
  const pcm = await new Promise<Buffer>((resolve, reject) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { stdio: ['ignore', 'pipe', 'pipe'] });
    const out: Buffer[] = [];
    let err = '';
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e) => reject(new Error(`ffmpeg not found (${e.message}). Install ffmpeg and try again.`)));
    p.on('close', (code) => (code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`ffmpeg failed: ${err.trim()}`))));
  });
  const f = new Float32Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.byteLength / 4));
  const step = Math.round(sr / hz);
  const pts: RmsPoint[] = [];
  for (let i = 0; i + step <= f.length; i += step) {
    let s = 0;
    for (let k = i; k < i + step; k++) s += f[k] * f[k];
    pts.push({ t: +(i / sr).toFixed(3), rms: +Math.sqrt(s / step).toFixed(5) });
  }
  return pts;
}

export interface GapScore {
  gaps: number;          // silent gaps between phrases (where a breath is possible)
  gapsWithInhale: number;
  inhales: number;
  inhalesInGaps: number;
  recall: number;        // share of gaps that contain an inhale
  precision: number;     // share of inhales that start inside a gap
  offsetSec: number;
}

/** Breath gaps: silence between two phrases, at least minGap long. */
export function breathGaps(phrases: VoicedSpan[], minGap = 0.2, duration?: number) {
  const gaps: { start: number; end: number }[] = [];
  // Silence before the first phrase and after the last one count too (people breathe before singing).
  if (duration !== undefined && phrases.length && phrases[0].start >= minGap) gaps.push({ start: 0, end: phrases[0].start });
  for (let i = 1; i < phrases.length; i++) {
    const s = phrases[i - 1].end, e = phrases[i].start;
    if (e - s >= minGap) gaps.push({ start: s, end: e });
  }
  const last = phrases.at(-1);
  if (duration !== undefined && last && duration - last.end >= minGap) gaps.push({ start: last.end, end: duration });
  return gaps;
}

export function scoreInhales(inhales: Pick<Inhale, 'start' | 'peak'>[], gaps: { start: number; end: number }[], tol = 0.3, offsetSec = 0): GapScore {
  const onset = (ih: Pick<Inhale, 'start' | 'peak'>) => ih.start + offsetSec;
  const inGap = (t: number) => gaps.some((g) => t >= g.start - tol && t <= g.end + tol);
  const inhalesInGaps = inhales.filter((ih) => inGap(onset(ih))).length;
  const gapsWithInhale = gaps.filter((g) => inhales.some((ih) => onset(ih) >= g.start - tol && onset(ih) <= g.end + tol)).length;
  return {
    gaps: gaps.length,
    gapsWithInhale,
    inhales: inhales.length,
    inhalesInGaps,
    recall: gaps.length ? +(gapsWithInhale / gaps.length).toFixed(3) : 0,
    precision: inhales.length ? +(inhalesInGaps / inhales.length).toFixed(3) : 0,
    offsetSec,
  };
}

/** If the trace clock may be shifted from the video clock, find the small shift that fits best. */
export function bestOffset(inhales: Inhale[], gaps: { start: number; end: number }[], maxShift = 3): GapScore {
  const f1 = (s: GapScore) => (s.precision + s.recall ? (2 * s.precision * s.recall) / (s.precision + s.recall) : 0);
  const all: GapScore[] = [];
  for (let o = -maxShift; o <= maxShift + 1e-9; o += 0.1) all.push(scoreInhales(inhales, gaps, 0.3, +o.toFixed(1)));
  const top = Math.max(...all.map(f1));
  const zero = all.find((s) => s.offsetSec === 0)!;
  if (f1(zero) >= top - 1e-9) return zero; // no shift needed
  // Many shifts can fit equally well; take the middle of the best run.
  const best = all.filter((s) => f1(s) >= top - 1e-9);
  return best[Math.floor(best.length / 2)];
}

export function evaluate(chest: TracePoint[], belly: TracePoint[], rms: RmsPoint[], opts: { searchOffset: boolean }) {
  const duration = Math.max(rms.at(-1)?.t ?? 0, chest.at(-1)?.t ?? 0, belly.at(-1)?.t ?? 0);
  const phrases = findPhrases(rms, duration);
  const singing = (t: number) => phrases.some((p) => t >= p.start && t <= p.end);
  const sig = buildSignal(chest, belly, duration, singing);
  const inhales = findInhales(sig, singing);
  const gaps = breathGaps(phrases, 0.2, duration);
  const score = opts.searchOffset ? bestOffset(inhales, gaps) : scoreInhales(inhales, gaps);
  return { duration, phrases, gaps, inhales, score };
}
