/**
 * Loads the SmartSpectra Node SDK lazily, so Breath Map still starts (sample mode,
 * coach, reports) on machines where the native SDK can't load, e.g. Intel Macs.
 * Supported: macOS Apple Silicon, Linux x64/arm64 (glibc 2.35+), Windows x64. Node 20+.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { probeWindows, windowsSdkHint } from './windows.js';

export type SdkModule = any;

let cached: { mod: SdkModule | null; messages: any; error?: string; hint?: string } | null = null;

export async function loadSdk() {
  if (cached) return cached;
  try {
    const mod = await import('@smartspectra/node-sdk');
    const messages = await import('@smartspectra/node-sdk/messages');
    cached = { mod: (mod as any).default ?? mod, messages };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    // On Windows a missing DLL dependency shows up only as "could not load", so say which one and how to fix it.
    const hint = process.platform === 'win32' ? windowsSdkHint(probeWindows()) : undefined;
    cached = { mod: null, messages: null, error, ...(hint ? { hint } : {}) };
  }
  return cached;
}

export const toNum = (x: unknown): number =>
  typeof x === 'number' ? x : x && typeof (x as any).toNumber === 'function' ? (x as any).toNumber() : Number(x);

/** The metric codes to request: breathing always, heart rate when PRESAGE_PULSE=true. */
export function requestedMetrics(mod: SdkModule, pulse: boolean): number[] {
  return [...mod.breathingMetrics, ...(pulse ? [mod.MetricType?.PULSE_RATE ?? 15] : [])];
}

export interface DecodedBreathing {
  chest: { tsUs: number; v: number }[];
  belly: { tsUs: number; v: number }[];
  rate: { tsUs: number; bpm: number; confidence: number }[];
  pulse: { tsUs: number; bpm: number; confidence: number }[];
}

/** Pulls the breathing traces out of one decoded Metrics message. */
export function readBreathing(messages: any, buf: Buffer): DecodedBreathing {
  const m = messages.decodeMetrics(buf) as any;
  const b = m?.breathing ?? {};
  const pts = (arr: any[] | undefined) =>
    (arr ?? []).map((p) => ({ tsUs: toNum(p.timestamp), v: Number(p.value) })).filter((p) => Number.isFinite(p.v));
  return {
    chest: pts(b.upperTrace),
    belly: pts(b.lowerTrace),
    rate: (b.rate ?? []).map((p: any) => ({ tsUs: toNum(p.timestamp), bpm: Number(p.value), confidence: Number(p.confidence ?? 0) })),
    pulse: (m?.cardio?.pulseRate ?? []).map((p: any) => ({ tsUs: toNum(p.timestamp), bpm: Number(p.value), confidence: Number(p.confidence ?? 0) }))
      .filter((p: { bpm: number }) => Number.isFinite(p.bpm) && p.bpm > 0),
  };
}
