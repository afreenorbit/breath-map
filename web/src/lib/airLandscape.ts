/**
 * Geometry for the 3D "air landscape" on the report, as plain arrays so it is unit
 * tested without WebGL. Time runs left to right, the wall's height is the air left
 * in your lungs, phrases lie on the floor in front, breaths stand as pillars behind.
 */
import type { Analysis } from '../../../shared/types';

export const SPAN = 12;     // world units the song covers on the x axis
export const AIR_H = 2.2;   // height of a full breath
export const LOW_AIR = 0.12;

export interface Landscape {
  /** Triangle strip as triangles: xyz per vertex, 6 vertices per sample step. */
  wall: Float32Array;
  /** rgb per vertex, matching wall. */
  wallColor: Float32Array;
  /** Top edge of the wall, xyz per point. */
  edge: Float32Array;
  phrases: { x: number; w: number; ranOut: boolean; label: string }[];
  breaths: { x: number; h: number; belly: number; catch: boolean }[];
  ranOut: { x: number; y: number }[];
  xOf(t: number): number;
}

/** gold when full, through lilac, to red when nearly empty */
export function airColor(v: number): [number, number, number] {
  const gold = [0.96, 0.76, 0.42], lilac = [0.66, 0.55, 1], red = [1, 0.35, 0.43];
  const mix = (a: number[], b: number[], f: number) => a.map((x, i) => x + (b[i]! - x) * f) as [number, number, number];
  const c = Math.max(0, Math.min(1, v));
  return c > 0.5 ? mix(lilac, gold, (c - 0.5) / 0.5) : c > LOW_AIR ? mix(red, lilac, (c - LOW_AIR) / (0.5 - LOW_AIR)) : red as [number, number, number];
}

export function buildLandscape(a: Analysis, duration: number): Landscape {
  const dur = Math.max(duration, 1);
  const xOf = (t: number) => (t / dur - 0.5) * SPAN;
  const pts = a.curve.length ? a.curve : [{ t: 0, chest: 0, belly: 0, air: 0 }, { t: dur, chest: 0, belly: 0, air: 0 }];
  const steps = Math.max(0, pts.length - 1);
  const wall = new Float32Array(steps * 18);
  const wallColor = new Float32Array(steps * 18);
  const edge = new Float32Array(pts.length * 3);
  pts.forEach((p, i) => { edge[i * 3] = xOf(p.t); edge[i * 3 + 1] = Math.max(0, p.air) * AIR_H; edge[i * 3 + 2] = 0; });
  for (let i = 0; i < steps; i++) {
    const p = pts[i]!, q = pts[i + 1]!;
    const x0 = xOf(p.t), x1 = xOf(q.t), y0 = Math.max(0, p.air) * AIR_H, y1 = Math.max(0, q.air) * AIR_H;
    // two triangles: (x0,0)(x1,0)(x1,y1) and (x0,0)(x1,y1)(x0,y0)
    const v = [x0, 0, 0, x1, 0, 0, x1, y1, 0, x0, 0, 0, x1, y1, 0, x0, y0, 0];
    wall.set(v, i * 18);
    const c0 = airColor(p.air), c1 = airColor(q.air);
    const dim = (c: number[]) => c.map((x) => x * 0.25);
    const cols = [dim(c0), dim(c1), c1, dim(c0), c1, c0].flat();
    wallColor.set(cols, i * 18);
  }
  const phrases = a.phrases.map((p) => ({ x: xOf((p.start + p.end) / 2), w: Math.max(0.04, ((p.end - p.start) / dur) * SPAN), ranOut: p.ranOut, label: p.text }));
  const breaths = a.inhales.map((ih) => ({ x: xOf(ih.peak), h: 0.25 + Math.min(1.5, ih.depth) * 1.1, belly: 1 - ih.chestShare, catch: ih.catchBreath }));
  const ranOut = a.phrases.filter((p) => p.ranOut).map((p) => ({ x: xOf(p.end), y: Math.max(0, p.airAtEnd) * AIR_H }));
  return { wall, wallColor, edge, phrases, breaths, ranOut, xOf };
}
