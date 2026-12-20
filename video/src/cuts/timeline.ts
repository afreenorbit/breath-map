// Builds a cut's timeline from its script.json and the measured length of each voice line (vo.json),
// so re-recording the voice re-times every scene, caption and sound cue on its own.
export type Line = { id: string; text: string; cap: string; pre?: number };
export type SceneDef = { id: string; head?: number; tail?: number; lines: Line[] };
export type Script = { voice: string; scenes: SceneDef[] };
/** A placed line. from/dur are absolute frames; rel is frames from its scene's start. */
export type TLine = Line & { from: number; dur: number; rel: number };
export type TScene = { id: string; from: number; dur: number; lines: Record<string, TLine>; list: TLine[] };

export const FPS = 30;
const GAP = 0.32; // seconds between lines in a scene

export function build(script: Script, vo: Record<string, number>) {
  let t = 0;
  const scenes: TScene[] = [];
  for (const sc of script.scenes) {
    const start = t;
    t += sc.head ?? 0;
    const placed: { ln: Line; at: number; sec: number }[] = [];
    sc.lines.forEach((ln, i) => {
      t += (i ? GAP : 0) + (ln.pre ?? 0);
      const sec = vo[ln.id] ?? 3;
      placed.push({ ln, at: t, sec });
      t += sec;
    });
    t += sc.tail ?? 0.3;
    const from = Math.round(start * FPS);
    const dur = Math.round(t * FPS) - from;
    const list = placed.map(({ ln, at, sec }) => {
      const f = Math.round(at * FPS);
      return { ...ln, from: f, dur: Math.round(sec * FPS), rel: f - from };
    });
    scenes.push({ id: sc.id, from, dur, list, lines: Object.fromEntries(list.map((l) => [l.id, l])) });
  }
  const total = Math.round(t * FPS);
  const byId = Object.fromEntries(scenes.map((s) => [s.id, s]));
  const lines = scenes.flatMap((s) => s.list);
  return { scenes, byId, lines, total };
}

/** Frame of the beat nearest to `sec` on a music grid, shifted into video time by `offset` (video = music - offset). */
export const snapBeat = (sec: number, T: number, phase: number) => phase + Math.round((sec - phase) / T) * T;
