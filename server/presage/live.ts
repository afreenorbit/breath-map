import { EventEmitter } from 'node:events';
import { config } from '../config.js';
import { loadSdk, readBreathing, requestedMetrics } from './sdk.js';
import type { TracePoint } from '../../shared/types.js';

/** The browser sends 24 frames a second; a longer gap than this is closed before Presage sees it. */
const FRAME_US = Math.round(1e6 / 24);
const MAX_FRAME_GAP_US = 150_000;

export interface LiveEvents {
  trace: (chest: TracePoint[], belly: TracePoint[], rate?: number) => void;
  hint: (code: number, hint: string) => void;
  error: (code: number, message: string, retryable: boolean) => void;
  status: (state: string, message?: string) => void;
}

/**
 * One live Presage session fed by frames the browser sends over the WebSocket.
 * Only one can run at a time (the native SDK keeps process-wide state).
 */
export class PresageLive extends EventEmitter {
  private sdk: any = null;
  private lastChest = 0;
  private lastBelly = 0;
  private lastFrameTs = 0;
  /** Stalls removed from the timestamps sent to Presage: from that sent timestamp on, add shiftUs back. */
  private readonly shifts: { fromUs: number; shiftUs: number }[] = [];
  private shiftUs = 0;
  private originSec = 0;
  readonly chest: TracePoint[] = [];
  readonly belly: TracePoint[] = [];
  readonly rate: { t: number; bpm: number; confidence: number }[] = [];
  readonly pulse: { t: number; bpm: number; confidence: number }[] = [];
  private lastPulse = -Infinity;
  readonly hints: string[] = [];
  /** Readiness reports by code (0 = ok). */
  readonly codes: Record<string, number> = {};
  private lastCode = -1;
  framesSent = 0;
  framesFailed = 0;
  private static busy = false;

  async start(originMs: number) {
    if (!config.presageApiKey) { this.emit('status', 'no-key', 'Add PRESAGE_API_KEY to .env to measure your breathing.'); return false; }
    if (PresageLive.busy) { this.emit('status', 'error', 'Another live session is already running.'); return false; }
    const { mod, messages, error } = await loadSdk();
    if (!mod) { this.emit('status', 'no-sdk', `Presage SDK could not load on this machine: ${error}`); return false; }

    this.originSec = originMs / 1000;
    PresageLive.busy = true;
    const sdk = new mod.SmartSpectraSDK({
      apiKey: config.presageApiKey,
      requestedMetrics: requestedMetrics(mod, config.presagePulse),
      enableTelemetry: config.presageTelemetry,
    });
    this.sdk = sdk;

    sdk.on('metrics', (buf: Buffer) => {
      try {
        const d = readBreathing(messages, buf);
        const c = d.chest.filter((p) => p.tsUs > this.lastChest).map((p) => ({ t: this.sec(p.tsUs), v: p.v }));
        const b = d.belly.filter((p) => p.tsUs > this.lastBelly).map((p) => ({ t: this.sec(p.tsUs), v: p.v }));
        if (d.chest.length) this.lastChest = Math.max(this.lastChest, ...d.chest.map((p) => p.tsUs));
        if (d.belly.length) this.lastBelly = Math.max(this.lastBelly, ...d.belly.map((p) => p.tsUs));
        this.chest.push(...c);
        this.belly.push(...b);
        const r = d.rate[d.rate.length - 1];
        if (r) this.rate.push({ t: this.sec(r.tsUs), bpm: r.bpm, confidence: r.confidence });
        for (const p of d.pulse) if (p.tsUs > this.lastPulse) { this.lastPulse = p.tsUs; this.pulse.push({ t: this.sec(p.tsUs), bpm: p.bpm, confidence: p.confidence }); }
        if (c.length || b.length) this.emit('trace', c, b, r?.bpm);
      } catch (err) {
        console.warn('[presage] could not decode metrics', err);
      }
    });
    sdk.on('validationStatus', (code: number, _ts: number, hint: string) => {
      this.codes[code] = (this.codes[code] ?? 0) + 1;
      if (code !== 0 && hint) this.hints.push(hint);
      // Tell the page when the state changes, including back to ok, so its advice clears.
      if (code !== this.lastCode) { this.lastCode = code; this.emit('hint', code, hint ?? ''); }
    });
    sdk.on('error', (code: number, message: string, retryable: boolean) => this.emit('error', code, message, retryable));
    sdk.on('processingStatus', (s: number) => this.emit('status', 'running', `processing status ${s}`));

    sdk.useCustomInput(mod.FrameTransform.kNone);
    sdk.start();
    this.emit('status', 'running');
    return true;
  }

  /** RGBA frame from the browser. Timestamps must strictly increase. */
  pushFrame(rgba: Uint8Array, width: number, height: number, tsUs: number) {
    if (!this.sdk) return;
    // Presage rejects a gap between frame timestamps, and after that every frame. A busy browser
    // can stall for a moment, so close any gap here and remember it to put the time back later.
    let ts = Math.round(tsUs) - this.shiftUs;
    if (this.framesSent > 0 && ts - this.lastFrameTs > MAX_FRAME_GAP_US) {
      this.shiftUs += ts - this.lastFrameTs - FRAME_US;
      ts = this.lastFrameTs + FRAME_US;
      this.shifts.push({ fromUs: ts, shiftUs: this.shiftUs });
    }
    ts = Math.max(ts, this.lastFrameTs + 1);
    this.lastFrameTs = ts;
    try {
      this.sdk.sendFrame(rgba, width, height, width * 4, 2 /* PixelFormat.kRGBA */, ts);
      this.framesSent++;
    } catch (err) {
      this.framesFailed++;
      console.warn('[presage] sendFrame failed', err);
    }
  }

  /** Browser stalls closed so far. */
  get stalls() { return this.shifts.length; }

  /** Seconds since the take started, for a timestamp Presage returns. */
  private sec(tsUs: number) {
    let shift = 0;
    for (const s of this.shifts) if (tsUs >= s.fromUs) shift = s.shiftUs; else break;
    return (tsUs + shift) / 1e6 - this.originSec;
  }

  async stop() {
    const sdk = this.sdk;
    this.sdk = null;
    if (sdk) {
      try { await sdk.stopAsync(); } catch { /* already stopped */ }
      try { await sdk.destroy(); } catch { /* ignore */ }
    }
    PresageLive.busy = false;
  }
}
