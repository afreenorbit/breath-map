/**
 * Breath-finding accuracy over every URSing fixture in test/fixtures: camera alone, camera + microphone,
 * and a control that times the camera with the wrong silent windows (shifted by 2-4 s). If the
 * microphone's gain were circular, the control would score as well as the real thing; it doesn't.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { RmsPoint, TracePoint } from '../../shared/types.js';
import { evaluate, scoreInhales, type GapScore } from './clipCheck.js';
import { buildSignal, fuseWithVoice } from '../analysis/breath.js';

export interface UrsingFixture {
  song: string; source: string; license: string; epoch: boolean;
  chest: TracePoint[]; belly: TracePoint[]; vocalRms: RmsPoint[];
}

export interface SongAccuracy {
  song: string;
  seconds: number;
  camera: GapScore;
  fused: GapScore;
  /** Mean over the shifted-window controls. */
  control: { recall: number; precision: number };
}

export const FIXTURE_DIR = 'test/fixtures';

export function loadFixtures(dir = FIXTURE_DIR): UrsingFixture[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /^ursing-.*\.json$/.test(f)).sort()
    .map((f) => JSON.parse(readFileSync(path.join(dir, f), 'utf8')) as UrsingFixture);
}

const SHIFTS = [-4, -3, -2, 2, 3, 4];

export function songAccuracy(fx: UrsingFixture): SongAccuracy {
  const r = evaluate(fx.chest, fx.belly, fx.vocalRms, { searchOffset: fx.epoch });
  const singing = (t: number) => r.phrases.some((p) => t >= p.start && t <= p.end);
  const sig = buildSignal(fx.chest, fx.belly, r.duration, singing);
  const off = r.cameraScore.offsetSec;
  const ctl = SHIFTS.map((sh) => scoreInhales(fuseWithVoice(sig, r.camera, r.gaps.map((g) => ({ start: g.start + sh - off, end: g.end + sh - off }))), r.gaps, 0.3, off));
  const mean = (k: 'recall' | 'precision') => Math.round((ctl.reduce((a, s) => a + s[k], 0) / ctl.length) * 1000) / 1000;
  return { song: fx.song, seconds: Math.round(r.duration), camera: r.cameraScore, fused: r.score, control: { recall: mean('recall'), precision: mean('precision') } };
}

/** Pooled over songs: every gap and every breath counts once. */
export function pooled(rows: SongAccuracy[]) {
  const sum = (f: (r: SongAccuracy) => number) => rows.reduce((a, r) => a + f(r), 0);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 1000 : 0);
  const gaps = sum((r) => r.fused.gaps);
  return {
    songs: rows.length,
    seconds: sum((r) => r.seconds),
    gaps,
    camera: { recall: pct(sum((r) => r.camera.gapsWithInhale), gaps), precision: pct(sum((r) => r.camera.inhalesInGaps), sum((r) => r.camera.inhales)), breaths: sum((r) => r.camera.inhales) },
    fused: { recall: pct(sum((r) => r.fused.gapsWithInhale), gaps), precision: pct(sum((r) => r.fused.inhalesInGaps), sum((r) => r.fused.inhales)), breaths: sum((r) => r.fused.inhales) },
    control: { recall: pct(sum((r) => r.control.recall * r.fused.gaps), gaps) },
  };
}

/** Floors the check (and CI) holds the breath finder to, set just under the 8-singer result (79% of gaps, 76% precision). Raise them as the finder improves. */
export const FLOORS = { recall: 0.75, precision: 0.72, overControl: 0.1 } as const;

export function regressions(p: ReturnType<typeof pooled>): string[] {
  const out: string[] = [];
  if (p.fused.recall < FLOORS.recall) out.push(`silent gaps with a breath ${(p.fused.recall * 100).toFixed(0)}% < ${FLOORS.recall * 100}%`);
  if (p.fused.precision < FLOORS.precision) out.push(`breaths in a silent gap ${(p.fused.precision * 100).toFixed(0)}% < ${FLOORS.precision * 100}%`);
  if (p.fused.recall - p.control.recall < FLOORS.overControl) out.push(`only ${((p.fused.recall - p.control.recall) * 100).toFixed(0)} points over the wrong-window control`);
  if (p.fused.recall < p.camera.recall) out.push('the microphone made gap recall worse than the camera alone');
  return out;
}

const pc = (x: number) => `${Math.round(x * 100)}%`;
export function markdownTable(rows: SongAccuracy[]): string {
  const p = pooled(rows);
  const line = (name: string, sec: number, c: GapScore, f: GapScore, ctl: number) =>
    `| ${name} | ${sec} s | ${c.gapsWithInhale}/${c.gaps} (${pc(c.recall)}) | ${c.inhalesInGaps}/${c.inhales} (${pc(c.precision)}) | **${f.gapsWithInhale}/${f.gaps} (${pc(f.recall)})** | **${f.inhalesInGaps}/${f.inhales} (${pc(f.precision)})** | ${pc(ctl)} |`;
  return [
    '| Song | Watched | Gaps with a breath, camera | Breaths in a gap, camera | Gaps with a breath, camera + mic | Breaths in a gap, camera + mic | Control (wrong windows) |',
    '|---|---|---|---|---|---|---|',
    ...rows.map((r) => line(r.song, r.seconds, r.camera, r.fused, r.control.recall)),
    ...(rows.length > 1 ? [`| **All ${p.songs}** | ${p.seconds} s | ${pc(p.camera.recall)} | ${pc(p.camera.precision)} | **${pc(p.fused.recall)}** | **${pc(p.fused.precision)}** | ${pc(p.control.recall)} |`] : []),
  ].join('\n');
}
