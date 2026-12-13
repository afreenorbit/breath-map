/**
 * Hiss trainer logic (no browser APIs, so it is unit tested).
 * Feed it microphone loudness samples; it calibrates the room's noise floor,
 * then times each sustained hiss and scores how steady it was.
 */
export interface HissResult { seconds: number; steadiness: number; at: number }
export type HissState = 'calibrating' | 'ready' | 'hissing';

export class HissTracker {
  state: HissState = 'calibrating';
  floor = 0;
  threshold = 0;
  current = 0; // seconds of the hiss in progress
  private calib: number[] = [];
  private start = 0;
  private aboveSince: number | null = null;
  private belowSince: number | null = null;
  private levels: number[] = [];

  constructor(private opts = { calibrateSec: 1.2, onSec: 0.15, offSec: 0.45, minSec: 1 }) {}

  /** t in seconds, rms 0..1. Returns a finished hiss when one ends. */
  push(t: number, rms: number): HissResult | null {
    if (this.state === 'calibrating') {
      this.calib.push(rms);
      if (this.calib.length === 1) this.start = t;
      if (t - this.start >= this.opts.calibrateSec) {
        const sorted = [...this.calib].sort((a, b) => a - b);
        this.floor = sorted[Math.floor(sorted.length * 0.6)] ?? 0;
        this.threshold = Math.max(this.floor * 2.5, this.floor + 0.012);
        this.state = 'ready';
      }
      return null;
    }
    const loud = rms > this.threshold;
    if (this.state === 'ready') {
      if (loud) {
        this.aboveSince ??= t;
        if (t - this.aboveSince >= this.opts.onSec) { this.state = 'hissing'; this.start = this.aboveSince; this.levels = []; this.belowSince = null; }
      } else this.aboveSince = null;
      return null;
    }
    // hissing
    if (loud) { this.belowSince = null; this.levels.push(rms); }
    else this.belowSince ??= t;
    const end = this.belowSince ?? t;
    this.current = end - this.start;
    if (this.belowSince !== null && t - this.belowSince >= this.opts.offSec) {
      this.state = 'ready';
      this.aboveSince = null;
      const seconds = Math.round((this.belowSince - this.start) * 10) / 10;
      this.current = 0;
      if (seconds < this.opts.minSec) return null;
      return { seconds, steadiness: steadiness(this.levels), at: t };
    }
    return null;
  }
}

/** 100 = perfectly even loudness, lower = wobbly. Uses the coefficient of variation of the middle 80%. */
export function steadiness(levels: number[]): number {
  if (levels.length < 4) return 0;
  const cut = Math.floor(levels.length * 0.1);
  const mid = levels.slice(cut, levels.length - cut);
  const m = mid.reduce((a, b) => a + b, 0) / mid.length;
  if (m <= 0) return 0;
  const sd = Math.sqrt(mid.reduce((a, b) => a + (b - m) ** 2, 0) / mid.length);
  return Math.max(0, Math.min(100, Math.round(100 * (1 - sd / m))));
}

/** Next target in the phrase ladder: 5 s steps above your best. */
export const nextTarget = (best: number) => Math.max(10, Math.ceil((best + 0.5) / 5) * 5);
