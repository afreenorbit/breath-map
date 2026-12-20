// Single source of truth for timing (30 fps). Everything else derives from SHOTS.
// Launch Hacks cut: problem → impact → real dataset test → product → who it's for (~75 s).
export const FPS = 30;
export const SHOTS = {
  hook: { from: 0, dur: 162 },
  invisible: { from: 162, dur: 145 },
  teacher: { from: 307, dur: 202 },
  stat: { from: 509, dur: 145 },
  brand: { from: 654, dur: 85 },
  live: { from: 739, dur: 430 }, // URSing singer, sung live into the app, her real voice audible
  test: { from: 1169, dur: 352 }, // breaths vs. her isolated vocal track (7 of 10)
  report: { from: 1521, dur: 205 },
  lyrics: { from: 1726, dur: 148 },
  drills: { from: 1874, dur: 106 },
  coach: { from: 1980, dur: 515 }, // the local 4B coach beats the hosted agent and the rules (Adaption compare)
  progress: { from: 2495, dur: 128 }, // sing again, watch it change
  who: { from: 2623, dur: 158 },
  outro: { from: 2781, dur: 135 },
} as const;
export const TOTAL = SHOTS.outro.from + SHOTS.outro.dur; // 2916 ≈ 97 s

export const CUT = { invisiblePage: 70 } as const;
/** Inside the live shot: the stretch where only the singer is heard (no voiceover). */
export const SING = { from: 141, to: 251 } as const;
/** Take time (s) at the first frame of the live shot; video, traces and audio share this clock. */
export const TAKE_T0 = 6;

// Voiceover clips (public/vo/NN.mp3, durations from vo.json).
export const VO: { file: string; from: number; sec: number }[] = [
  { file: '00', from: SHOTS.hook.from + 6, sec: 1.92 },
  { file: '01', from: SHOTS.hook.from + 68, sec: 3.0 },
  { file: '02', from: SHOTS.invisible.from + 4, sec: 4.61 },
  { file: '03', from: SHOTS.teacher.from + 4, sec: 6.53 },
  { file: '04', from: SHOTS.stat.from + 4, sec: 4.58 },
  { file: '05', from: SHOTS.brand.from + 4, sec: 2.64 },
  { file: '06', from: SHOTS.live.from + 6, sec: 4.51 },
  { file: '07', from: SHOTS.live.from + SING.to, sec: 5.76 },
  { file: '08', from: SHOTS.test.from + 6, sec: 11.35 },
  { file: '09', from: SHOTS.report.from + 4, sec: 6.6 },
  { file: '10', from: SHOTS.lyrics.from + 4, sec: 4.73 },
  { file: '11', from: SHOTS.drills.from + 4, sec: 3.34 },
  { file: '15', from: SHOTS.coach.from + 8, sec: 16.46 },
  { file: '14', from: SHOTS.progress.from + 4, sec: 4.1 },
  { file: '12', from: SHOTS.who.from + 4, sec: 5.06 },
  { file: '13', from: SHOTS.outro.from + 8, sec: 2.5 },
];

// SFX pin table. `from` is always relative to a shot.
export const SFX: { from: number; src: string; volume: number; dur?: number; note: string }[] = [
  { from: SHOTS.hook.from, src: 'air-woosh-deep', volume: 0.35, note: 'breath in' },
  { from: SHOTS.hook.from + 34, src: 'pencil-write-short', volume: 0.45, dur: 26, note: 'red run-out underline' },
  { from: SHOTS.invisible.from, src: 'transition-soft', volume: 0.3, note: 'to pitch apps' },
  { from: SHOTS.invisible.from + CUT.invisiblePage, src: 'swoosh-slow', volume: 0.3, note: 'to "nobody can see"' },
  { from: SHOTS.teacher.from, src: 'whoosh-fast', volume: 0.3, note: 'into Impact cards' },
  { from: SHOTS.teacher.from + 56, src: 'pencil-write-short', volume: 0.55, dur: 26, note: 'pencil tick' },
  { from: SHOTS.stat.from, src: 'swoosh-slow', volume: 0.3, note: 'to 54 million' },
  { from: SHOTS.stat.from + 28, src: 'shimmer-sparkle-sweep', volume: 0.2, dur: 56, note: 'singer dots light' },
  { from: SHOTS.brand.from - 26, src: 'riser-cine', volume: 0.35, dur: 32, note: 'riser into the logo' },
  { from: SHOTS.brand.from + 6, src: 'bass-hit-short', volume: 0.55, note: 'logo lands (slam)' },
  { from: SHOTS.brand.from + 10, src: 'sparkle', volume: 0.25, dur: 36, note: 'orb glint' },
  { from: SHOTS.live.from, src: 'whoosh-fast', volume: 0.3, note: 'into the dataset test' },
  { from: SHOTS.test.from, src: 'swoosh-slow', volume: 0.3, note: 'to the vocal-track check' },
  { from: SHOTS.test.from + 150, src: 'switch-tap', volume: 0.3, note: '7 of 10 lands' },
  { from: SHOTS.report.from, src: 'whoosh-fast', volume: 0.3, note: 'into report' },
  { from: SHOTS.report.from + 80, src: 'switch-tap', volume: 0.3, note: '72% belly' },
  { from: SHOTS.report.from + 140, src: 'switch-tap', volume: 0.26, note: 'ran out' },
  { from: SHOTS.lyrics.from, src: 'transition-soft', volume: 0.3, note: 'to lyric sheet' },
  { from: SHOTS.lyrics.from + 60, src: 'pencil-write-short', volume: 0.55, dur: 30, note: 'pencil circle' },
  { from: SHOTS.drills.from, src: 'transition-soft', volume: 0.3, note: 'to practice plan' },
  { from: SHOTS.coach.from, src: 'whoosh-fast', volume: 0.3, note: 'into the coach results' },
  { from: SHOTS.coach.from + 60, src: 'switch-tap', volume: 0.3, note: 'winning bar fills' },
  { from: SHOTS.progress.from, src: 'transition-soft', volume: 0.3, note: 'to progress' },
  { from: SHOTS.progress.from + 50, src: 'switch-tap', volume: 0.26, note: 'run-outs stat' },
  { from: SHOTS.who.from, src: 'whoosh-fast', volume: 0.3, note: 'to who it is for' },
  { from: SHOTS.who.from + 16, src: 'switch-tap', volume: 0.3, note: 'card 1' },
  { from: SHOTS.who.from + 44, src: 'switch-tap', volume: 0.26, note: 'card 2' },
  { from: SHOTS.who.from + 66, src: 'switch-tap', volume: 0.22, note: 'card 3' },
  { from: SHOTS.who.from + 96, src: 'switch-tap', volume: 0.2, note: 'card 4' },
  { from: SHOTS.outro.from - 28, src: 'riser-cine', volume: 0.38, dur: 34, note: 'riser into outro' },
  { from: SHOTS.outro.from + 6, src: 'impact-cine-big', volume: 0.5, dur: 56, note: 'cards land around orb (peak)' },
  { from: SHOTS.outro.from + 36, src: 'sparkle', volume: 0.3, dur: 36, note: 'tagline sparkle' },
];

export const voActive = (f: number) => VO.some((v) => f >= v.from - 6 && f <= v.from + v.sec * FPS + 6);
export const singing = (f: number) => f >= SHOTS.live.from + SING.from - 8 && f <= SHOTS.live.from + SING.to + 4;
