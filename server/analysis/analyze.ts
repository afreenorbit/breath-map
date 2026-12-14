import type { Analysis, Inhale, Phrase, RawSession } from '../../shared/types.js';
import { airAt, buildSignal, findInhales, fuseWithVoice } from './breath.js';
import { breathGaps, findPhrases, loudnessGrid, PHRASE_DT } from './phrases.js';
import { readingQuality } from './quality.js';
import { alignLyrics, parseLyrics } from './align.js';
import { mean } from './signal.js';
import { breathSupportScore } from './yourCode.js';
import { heartSummary } from './heart.js';

const r2 = (x: number) => Math.round(x * 100) / 100;

/** Turns raw traces + loudness + lyrics into phrases, inhales and run-out flags. */
export function analyze(session: RawSession): Analysis {
  const duration = Math.max(session.durationSec, ...session.rms.map((p) => p.t), ...session.chest.map((p) => p.t), 1);
  const spans = findPhrases(session.rms, duration);
  const singing = (t: number) => spans.some((s) => t >= s.start && t <= s.end);
  const hasBreathing = session.chest.length + session.belly.length >= 20;
  const sig = buildSignal(session.chest, session.belly, duration, singing);
  // Camera breaths, timed with the silent windows the microphone heard (see fuseWithVoice).
  const inhales: Inhale[] = hasBreathing ? fuseWithVoice(sig, findInhales(sig, singing), breathGaps(spans, 0.2, duration)) : [];
  const loud = loudnessGrid(session.rms, duration);

  const phrases: Phrase[] = spans.map((s, index) => {
    const prevEnd = index > 0 ? spans[index - 1].end : 0;
    const before = inhales.findIndex((ih) => ih.peak >= prevEnd - 0.3 && ih.peak <= s.start + 0.3);
    const airStart = airAt(sig, s.start);
    const airEnd = airAt(sig, s.end);

    // Loudness fade: last fifth of the phrase vs its first half.
    const i0 = Math.floor(s.start / PHRASE_DT), i1 = Math.floor(s.end / PHRASE_DT);
    const len = Math.max(1, i1 - i0);
    const first = mean(loud.slice(i0, i0 + Math.floor(len / 2)));
    const last = mean(loud.slice(i1 - Math.max(1, Math.floor(len / 5)), i1 + 1));
    const fade = first > 0 ? 1 - last / first : 0;

    const nextInhale = inhales.find((ih) => ih.start >= s.end - 0.2 && ih.start <= s.end + 0.8);
    let ranOut = false, reason: string | undefined;
    if (hasBreathing && airEnd < 0.12) { ranOut = true; reason = 'air almost empty at the end of the phrase'; }
    else if (fade > 0.4 && nextInhale?.catchBreath) { ranOut = true; reason = 'voice faded, then a quick catch breath'; }

    return {
      index,
      start: r2(s.start),
      end: r2(s.end),
      lineIndex: null,
      text: '',
      meanLoudness: r2(s.meanLoudness),
      airAtStart: hasBreathing ? r2(airStart) : 0,
      airAtEnd: hasBreathing ? r2(airEnd) : 0,
      ranOut,
      ranOutReason: reason,
      inhaleBefore: before >= 0 ? before : null,
    };
  });

  // A short gap between two phrases filled by a shallow inhale is a catch breath too.
  for (let k = 1; k < phrases.length; k++) {
    const gap = phrases[k].start - phrases[k - 1].end;
    const ih = phrases[k].inhaleBefore;
    if (ih !== null && gap < 0.4) inhales[ih].catchBreath = true;
  }

  const lines = parseLyrics(session.lyrics);
  const alignment = alignLyrics(lines, phrases, session.words);

  const singingSec = phrases.reduce((a, p) => a + (p.end - p.start), 0);
  const lens = phrases.map((p) => p.end - p.start);
  const shares = inhales.map((i) => 1 - i.chestShare);
  const base = {
    singingSec: r2(singingSec),
    breaths: inhales.length,
    meanPhraseSec: r2(mean(lens)),
    longestPhraseSec: r2(lens.length ? Math.max(...lens) : 0),
    ranOutCount: phrases.filter((p) => p.ranOut).length,
    catchBreaths: inhales.filter((i) => i.catchBreath).length,
    bellyShare: r2(shares.length ? mean(shares) : 0),
    breathsPerMinute: duration > 20 ? r2((inhales.length / duration) * 60) : null,
  };
  let supportScore: number | null = null;
  try {
    const s = breathSupportScore(phrases, inhales, base);
    supportScore = s === null ? null : Math.round(Math.min(100, Math.max(0, s)));
  } catch (err) {
    console.warn('[yourCode] breathSupportScore threw:', err);
  }

  const heart = heartSummary(session.pulse, phrases, duration);
  const range = sig.hi - sig.lo || 1;
  const curve = sig.volume.map((_, i) => ({
    t: r2(i * sig.dt),
    chest: r2(sig.chest[i] / range),
    belly: r2(sig.belly[i] / range),
    air: r2(airAt(sig, i * sig.dt)),
  }));

  return {
    version: 1,
    hasBreathing,
    curve: hasBreathing ? curve : [],
    orientationFlipped: sig.flipped,
    inhales: inhales.map((i) => ({ ...i, start: r2(i.start), peak: r2(i.peak) })),
    phrases,
    lines,
    stats: { ...base, supportScore },
    alignment,
    ...(heart ? { heart } : {}),
    quality: hasBreathing ? readingQuality(session, inhales, duration) : null,
  };
}
