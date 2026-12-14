/**
 * A SIMULATED singing session, so the whole app can be tried without a camera,
 * a Presage key or a Groq key. Nothing here is a real measurement: the breathing
 * traces, loudness and word timings are generated from a hand-written script of
 * one singer's breaths. The lyrics are "Amazing Grace" (John Newton, 1779),
 * which is in the public domain.
 */
import type { RawSession, RmsPoint, TracePoint, WordStamp } from '../../shared/types.js';

export const SAMPLE_LYRICS = `Amazing grace, how sweet the sound
That saved a wretch like me
I once was lost, but now am found
Was blind, but now I see

'Twas grace that taught my heart to fear
And grace my fears relieved
How precious did that grace appear
The hour I first believed`;

export interface ScriptPhrase {
  words: string;
  gapBefore: number;  // seconds of silence before the phrase (the breath)
  airStart: number;   // 0..1 air after the breath
  airEnd: number;     // 0..1 air at the end of the phrase
  chestShare: number; // how much of the breath came from the chest
  fade?: boolean;     // voice fades at the end (running out)
}

// The story the sample tells: good belly breaths, one shallow chest breath that
// runs out on "like me", a catch breath splitting "I once was lost, but now am found",
// and a long line in verse 2 that runs out before "The hour I first believed".
const SCRIPT: ScriptPhrase[] = [
  { words: 'Amazing grace, how sweet the sound', gapBefore: 3.5, airStart: 0.95, airEnd: 0.45, chestShare: 0.3 },
  { words: 'That saved a wretch like me', gapBefore: 0.9, airStart: 0.6, airEnd: 0.04, chestShare: 0.85, fade: true },
  { words: 'I once was lost,', gapBefore: 1.4, airStart: 0.9, airEnd: 0.5, chestShare: 0.35 },
  { words: 'but now am found', gapBefore: 0.28, airStart: 0.66, airEnd: 0.3, chestShare: 0.8 },
  { words: 'Was blind, but now I see', gapBefore: 1.3, airStart: 0.9, airEnd: 0.42, chestShare: 0.3 },
  { words: "'Twas grace that taught my heart to fear", gapBefore: 3.2, airStart: 0.97, airEnd: 0.4, chestShare: 0.25 },
  { words: 'And grace my fears relieved', gapBefore: 1.2, airStart: 0.88, airEnd: 0.45, chestShare: 0.3 },
  { words: 'How precious did that grace appear', gapBefore: 1.1, airStart: 0.75, airEnd: 0.05, chestShare: 0.7, fade: true },
  { words: 'The hour I first believed', gapBefore: 0.3, airStart: 0.32, airEnd: 0.1, chestShare: 0.9 },
];

const SYL = 0.46;    // seconds per syllable
const HOLD = 1.3;    // extra hold on the last word of a phrase
const TRACE_HZ = 15; // Presage-like trace rate
const RMS_HZ = 50;

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const syllables = (w: string) => {
  const g = w.toLowerCase().replace(/[^a-z]/g, '').replace(/e$/, '').match(/[aeiouy]+/g);
  return Math.max(1, g ? g.length : 1);
};

export function makeSampleSession(id: string, seed = 7): RawSession {
  return makeTake(id, { seed, script: SCRIPT, lyrics: SAMPLE_LYRICS, title: 'Amazing Grace (sample, simulated)' });
}

/** A simulated take of any lyrics from a script of phrases (used for the sample and for Adaption training data). */
export function makeTake(id: string, take: { seed: number; script: ScriptPhrase[]; lyrics: string; title: string }): RawSession {
  const { seed, script: SCRIPT_IN, lyrics, title } = take;
  const rand = rng(seed);
  const noise = (a: number) => (rand() - 0.5) * 2 * a;

  // 1) Lay out the timeline: breaths (gaps) and sung phrases with word timings.
  type Seg = { kind: 'breath' | 'sing' | 'rest'; s: number; e: number; p?: ScriptPhrase; from?: number; to?: number };
  const segs: Seg[] = [];
  const words: WordStamp[] = [];
  let t = 0;
  let air = 0.5;
  for (const p of SCRIPT_IN) {
    // Rest (tidal breathing) before a long gap, then the actual breath (~0.8 s, or the whole gap if short).
    const breathLen = Math.min(p.gapBefore, 0.8);
    if (p.gapBefore > breathLen) {
      segs.push({ kind: 'rest', s: t, e: t + p.gapBefore - breathLen, from: air, to: 0.45 });
      t += p.gapBefore - breathLen;
      air = 0.45;
    }
    segs.push({ kind: 'breath', s: t, e: t + breathLen, p, from: air, to: p.airStart });
    t += breathLen;
    const ws = p.words.split(' ');
    const start = t;
    ws.forEach((w, i) => {
      const d = syllables(w) * SYL + (i === ws.length - 1 ? HOLD : 0);
      words.push({ word: w.replace(/[^A-Za-z']/g, ''), start: +t.toFixed(2), end: +(t + d - 0.04).toFixed(2) });
      t += d;
    });
    segs.push({ kind: 'sing', s: start, e: t, p, from: p.airStart, to: p.airEnd });
    air = p.airEnd;
  }
  segs.push({ kind: 'rest', s: t, e: t + 3, from: air, to: 0.5 });
  t += 3;
  const duration = +t.toFixed(2);

  // 2) Air (lung volume proxy) over time, split into chest and belly parts.
  let chestPart = 0.25, bellyPart = 0.25;
  const chest: TracePoint[] = [];
  const belly: TracePoint[] = [];
  const dt = 1 / TRACE_HZ;
  let prevAir = 0.5;
  for (let k = 0; k * dt <= duration; k++) {
    const time = k * dt;
    const seg = segs.find((s) => time >= s.s && time < s.e) ?? segs[segs.length - 1];
    const u = Math.min(1, Math.max(0, (time - seg.s) / (seg.e - seg.s)));
    let a: number;
    if (seg.kind === 'rest') a = seg.from! + (seg.to! - seg.from!) * u + 0.06 * Math.sin(time * 2 * Math.PI * 0.25);
    else if (seg.kind === 'breath') a = seg.from! + (seg.to! - seg.from!) * (0.5 - 0.5 * Math.cos(Math.PI * u));
    else a = seg.from! + (seg.to! - seg.from!) * (seg.p!.fade ? Math.pow(u, 0.8) : u);
    const d = a - prevAir;
    if (d > 0) {
      const share = seg.p?.chestShare ?? 0.5;
      chestPart += d * share;
      bellyPart += d * (1 - share);
    } else {
      const tot = chestPart + bellyPart || 1;
      chestPart += d * (chestPart / tot);
      bellyPart += d * (bellyPart / tot);
    }
    prevAir = a;
    // Presage reports relative motion with its own offset and sign; mimic that.
    chest.push({ t: +time.toFixed(3), v: +(0.8 + chestPart * 1.0 + noise(0.006)).toFixed(4) });
    belly.push({ t: +time.toFixed(3), v: +(-0.3 - bellyPart * 1.2 + noise(0.006)).toFixed(4) });
  }

  // 3) Loudness from the microphone.
  const rms: RmsPoint[] = [];
  for (let k = 0; k * (1 / RMS_HZ) <= duration; k++) {
    const time = k / RMS_HZ;
    const seg = segs.find((s) => time >= s.s && time < s.e);
    let v = 0.012 + Math.abs(noise(0.006));
    if (seg?.kind === 'sing') {
      const u = (time - seg.s) / (seg.e - seg.s);
      const vib = 1 + 0.06 * Math.sin(time * 2 * Math.PI * 5.5);
      const w = words.find((x) => time >= x.start && time <= x.end);
      const inWord = w ? 1 : 0.35;
      const fade = seg.p!.fade && u > 0.7 ? 1 - 0.75 * ((u - 0.7) / 0.3) : 1;
      v = 0.26 * vib * inWord * fade + noise(0.01) + 0.012;
    }
    rms.push({ t: +time.toFixed(3), rms: +Math.max(0, v).toFixed(4) });
  }

  // 4) Heart rate, once a second: nerves at the start that settle, a small climb on the fading phrases.
  const pulse: { t: number; bpm: number; confidence: number }[] = [];
  for (let time = 1; time <= duration; time += 1) {
    const settle = 14 * Math.exp(-time / 20);
    const seg = segs.find((x) => time >= x.s - 2 && time < x.e + 2 && x.kind === 'sing' && x.p?.fade);
    pulse.push({ t: time, bpm: +(80 + settle + (seg ? 7 : 0) + noise(1.5)).toFixed(1), confidence: time < 3 ? 25 : 70 + Math.round(noise(10)) });
  }

  return {
    id,
    createdAt: new Date().toISOString(),
    title,
    lyrics,
    source: 'sample',
    simulated: true,
    durationSec: duration,
    chest,
    belly,
    breathingRate: [],
    rms,
    words,
    pulse,
  };
}
