/**
 * The breathing loop the 3D hero acts out: a low, quick belly breath, then a long
 * sung phrase that spends the air. Pure function of time so it is unit tested and
 * the 3D scene, the label and the reduced-motion fallback all agree.
 */
export interface CyclePoint { phase: 'in' | 'out'; belly: number; chest: number; voice: number; progress: number }

export const CYCLE = { inhaleSec: 2.4, singSec: 5.6 } as const;
export const PERIOD = CYCLE.inhaleSec + CYCLE.singSec;

const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

export function breathCycle(t: number): CyclePoint {
  const c = ((t % PERIOD) + PERIOD) % PERIOD;
  if (c < CYCLE.inhaleSec) {
    const p = c / CYCLE.inhaleSec;
    const belly = ease(Math.min(1, p * 1.15));
    // a good singer's breath is mostly belly; the chest only lifts a little at the top
    const chest = 0.22 * ease(Math.max(0, (p - 0.55) / 0.45));
    const voice = Math.max(0, 1 - p * 6) * 0.25; // tail of the last phrase
    return { phase: 'in', belly, chest, voice, progress: p };
  }
  const p = (c - CYCLE.inhaleSec) / CYCLE.singSec;
  // air leaves slowly at first, faster near the end (support gives out last)
  const left = 1 - p ** 1.6;
  const voice = Math.min(1, p * 8) * Math.min(1, (1 - p) * 10);
  return { phase: 'out', belly: left, chest: 0.22 * Math.max(0, left - 0.6) / 0.4, voice, progress: p };
}
