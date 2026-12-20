import React from 'react';
import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion';
import { PageCam } from './lib/PageCam';
import { C, Scrim, StepCaption, ease, inOut } from './theme';
import { CUT, SHOTS } from './timeline';

const camEase = Easing.bezier(0.45, 0, 0.2, 1);
// Impact page (shots/impact.png): boxes in page CSS px, from layout.json + crops.
const IMPACT_H = 3141;

/** Highlight frame in page space that steps between boxes. */
const StepFrame: React.FC<{ boxes: { x: number; y: number; w: number; h: number; at: number }[]; end: number; color?: string }> = ({ boxes, end, color = C.gold }) => {
  const f = useCurrentFrame();
  if (f < boxes[0].at) return null;
  let a = boxes[0], b = boxes[0];
  for (let i = 0; i < boxes.length; i++) if (f >= boxes[i].at) { a = boxes[Math.max(0, i - 1)]; b = boxes[i]; }
  const t = ease(f, b.at, b.at + 10, 0, 1, inOut);
  const L = (k: 'x' | 'y' | 'w' | 'h') => a[k] + (b[k] - a[k]) * t;
  const o = ease(f, boxes[0].at, boxes[0].at + 8) * ease(f, end - 10, end, 1, 0);
  return <div style={{ position: 'absolute', left: L('x') - 6, top: L('y') - 6, width: L('w') + 12, height: L('h') + 12, borderRadius: 22, border: `3px solid ${color}`, boxShadow: `0 0 30px ${color}`, opacity: o }} />;
};

/** Part B of "invisible": the real Impact headline, "Breath is the part of singing nobody can see." */
export const InvisiblePage: React.FC = () => {
  const f = useCurrentFrame();
  const d = SHOTS.invisible.dur - CUT.invisiblePage;
  return (
    <AbsoluteFill style={{ opacity: ease(f, 0, 12) }}>
      <PageCam src="shots/impact.png" pageH={IMPACT_H} ease={camEase} keys={[
        { frame: 0, cx: 800, cy: 230, zoom: 1.1, rotY: 16, rotX: 4, persp: 1600 },
        { frame: 45, cx: 800, cy: 222, zoom: 1.75, rotY: 0, rotX: 0, persp: 1600 },
        { frame: d, cx: 800, cy: 222, zoom: 1.85, rotY: 0, rotX: 0 },
      ]} />
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, transparent 55%, rgba(10,7,18,0.6) 100%)' }} />
    </AbsoluteFill>
  );
};

/** The problem card → what teachers do (pencil tick) → lessons gap. */
export const TeacherScene: React.FC = () => {
  const f = useCurrentFrame();
  const d = SHOTS.teacher.dur;
  const tick = ease(f, 56, 70, 0, 1, inOut);
  return (
    <AbsoluteFill>
      <PageCam src="shots/impact.png" pageH={IMPACT_H} ease={camEase} keys={[
        { frame: 0, cx: 960, cy: 577, zoom: 1.0, rotX: 18, persp: 1600 },
        { frame: 36, cx: 960, cy: 577, zoom: 1.9, rotX: 0, persp: 1600 },
        { frame: 110, cx: 960, cy: 585, zoom: 1.95, rotX: 0 },
        { frame: d, cx: 960, cy: 590, zoom: 2.05, rotX: 0 },
      ]}>
        {/* pencil tick on the teacher card */}
        <svg style={{ position: 'absolute', left: 1080, top: 470, overflow: 'visible' }} width={60} height={50}>
          <polyline points="4,26 20,42 56,4" fill="none" stroke={C.gold} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={80} strokeDashoffset={80 * (1 - tick)} style={{ filter: `drop-shadow(0 0 8px ${C.gold})` }} />
        </svg>
      </PageCam>
      <Scrim />
      <StepCaption label="WHAT TEACHERS DO" text="A pencil mark on the score fixes it." at={24} out={98} />
      <StepCaption label="THE GAP" text="Lessons cost money. Most singers never get one." at={102} out={d - 2} />
    </AbsoluteFill>
  );
};

/** The practice plan on the report: drills for the exact problem. */
export const DrillsScene: React.FC = () => {
  const d = SHOTS.drills.dur;
  return (
    <AbsoluteFill>
      <PageCam src="shots/report-sample.png" pageH={2916} ease={camEase} keys={[
        { frame: 0, cx: 960, cy: 2250, zoom: 0.95, rotX: 20, persp: 1600 },
        { frame: 40, cx: 960, cy: 2250, zoom: 1.35, rotX: 0, persp: 1600 },
        { frame: d, cx: 960, cy: 2290, zoom: 1.42, rotX: 0 },
      ]} />
      <Scrim />
      <StepCaption label="YOUR PRACTICE PLAN" text="Drills for the exact problem it found." at={8} out={d - 2} />
    </AbsoluteFill>
  );
};

/** Progress page (shots/progress.png, 1920×1431 CSS px): push in on "Times you ran out of air" dropping 2 → 1. */
export const ProgressScene: React.FC = () => {
  const d = SHOTS.progress.dur;
  return (
    <AbsoluteFill>
      <PageCam src="shots/progress.png" pageH={1431} ease={camEase} keys={[
        { frame: 0, cx: 960, cy: 640, zoom: 0.95, rotX: 18, persp: 1600 },
        { frame: 40, cx: 960, cy: 640, zoom: 1.15, rotX: 0, persp: 1600 },
        { frame: d, cx: 640, cy: 690, zoom: 1.6, rotX: 0 },
      ]} />
      <Scrim />
      <StepCaption label="SING IT AGAIN" text="Run-outs drop, take after take." at={8} out={d - 2} />
    </AbsoluteFill>
  );
};

/** Who it's for: four Impact cards, stepped in time with the voice. */
export const WhoScene: React.FC = () => {
  const d = SHOTS.who.dur;
  const Y = 1461, H = 206;
  return (
    <AbsoluteFill>
      <PageCam src="shots/impact.png" pageH={IMPACT_H} ease={camEase} keys={[
        { frame: 0, cx: 960, cy: 1520, zoom: 0.95, rotX: 20, persp: 1600 },
        { frame: 24, cx: 960, cy: 1530, zoom: 1.5, rotX: 0, persp: 1600 },
        { frame: d, cx: 960, cy: 1535, zoom: 1.58, rotX: 0 },
      ]}>
        <StepFrame end={d - 20} boxes={[
          { x: 394, y: Y, w: 271, h: H, at: 16 },
          { x: 681, y: Y, w: 271, h: H, at: 44 },
          { x: 968, y: Y, w: 271, h: H, at: 66 },
          { x: 1255, y: Y, w: 272, h: H, at: 96 },
        ]} />
      </PageCam>
      <Scrim />
      <StepCaption label="WHO IT'S FOR" text="Anyone who sings without a coach in the room." at={14} out={d - 2} />
    </AbsoluteFill>
  );
};

/** The live take's report: 72% belly, the one run-out, the air chart. */
export const ReportScene: React.FC = () => {
  const f = useCurrentFrame();
  const d = SHOTS.report.dur;
  const sweep = ease(f, 150, d - 6, 0, 1, inOut);
  return (
    <AbsoluteFill>
      <PageCam src="shots/report-live.png" pageH={2560} ease={camEase} keys={[
        { frame: 0, cx: 960, cy: 520, zoom: 0.85, rotX: 22, rotZ: -4, persp: 1500 },
        { frame: 40, cx: 960, cy: 460, zoom: 1.4, rotX: 0, rotZ: 0, persp: 1500 },
        { frame: 130, cx: 990, cy: 470, zoom: 1.45, rotX: 0, rotZ: 0 },
        { frame: 165, cx: 960, cy: 700, zoom: 1.45, rotX: 0, rotZ: 0 },
        { frame: d, cx: 960, cy: 715, zoom: 1.5, rotX: 0, rotZ: 0 },
      ]}>
        <StepFrame end={160} boxes={[
          { x: 967, y: 405, w: 177, h: 114, at: 80 },
          { x: 776, y: 405, w: 177, h: 114, at: 140 },
        ]} />
        <div style={{ position: 'absolute', left: 420 + sweep * 1080, top: 600, width: 3, height: 260, background: C.gold, boxShadow: `0 0 18px ${C.gold}`, opacity: ease(f, 150, 160) * ease(f, d - 10, d, 1, 0) }} />
      </PageCam>
      <Scrim />
      <StepCaption label="HER REPORT" text="72% from the belly. One phrase where she ran out." at={14} out={d - 2} />
    </AbsoluteFill>
  );
};

/** Pencil ellipse drawn by hand around a page region. */
const Pencil: React.FC<{ cx: number; cy: number; rx: number; ry: number; at: number; dur?: number }> = ({ cx, cy, rx, ry, at, dur = 22 }) => {
  const f = useCurrentFrame();
  const p = ease(f, at, at + dur, 0, 1, Easing.bezier(0.5, 0, 0.3, 1));
  const pts: string[] = [];
  for (let i = 0; i <= 64; i++) {
    const a = -2.2 + (i / 64) * Math.PI * 2.15;
    const wob = 1 + Math.sin(i * 1.7) * 0.025;
    pts.push(`${(cx + Math.cos(a) * rx * wob).toFixed(1)},${(cy + Math.sin(a) * ry * wob + i * 0.12).toFixed(1)}`);
  }
  const len = Math.PI * (rx + ry) * 2.3;
  return (
    <svg style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }} width={1} height={1}>
      <polyline points={pts.join(' ')} fill="none" stroke={C.red} strokeWidth={3.2} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - p)} opacity={0.85} />
    </svg>
  );
};

/** The lyric sheet with breath marks, a pencil circle around the run-out line. */
export const LyricsScene: React.FC = () => {
  const d = SHOTS.lyrics.dur;
  return (
    <AbsoluteFill>
      <PageCam src="shots/report-sample.png" pageH={2916} ease={camEase} keys={[
        { frame: 0, cx: 700, cy: 1230, zoom: 1.05, rotY: 18, rotX: 8, persp: 1600 },
        { frame: 40, cx: 700, cy: 1170, zoom: 1.8, rotY: 0, rotX: 0, persp: 1600 },
        { frame: d, cx: 690, cy: 1160, zoom: 1.95, rotY: 0, rotX: 0 },
      ]}>
        <Pencil cx={610} cy={1093} rx={212} ry={27} at={60} />
      </PageCam>
      <Scrim />
      <StepCaption label="ON YOUR LYRICS" text="Where you ran out, and where to breathe instead." at={10} out={d - 2} />
    </AbsoluteFill>
  );
};
