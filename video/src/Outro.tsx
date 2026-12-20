import React from 'react';
import { AbsoluteFill, Easing, Img, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion';
import { Orb } from './Intro';
import { C, F, Words, ease } from './theme';
import { SHOTS } from './timeline';

/** A crop of a real page screenshot as a floating card. */
const Crop: React.FC<{ src: string; pageW?: number; x: number; y: number; w: number; h: number; width: number }> = ({ src, pageW = 1920, x, y, w, h, width }) => {
  const s = width / w;
  return (
    <div style={{ width, height: h * s, overflow: 'hidden', borderRadius: 18, position: 'relative', background: C.bg }}>
      <Img src={staticFile(src)} style={{ position: 'absolute', left: -x * s, top: -y * s, width: pageW * s }} />
    </div>
  );
};

type Card = { el: React.ReactNode; tx: number; ty: number; rot: number; z: number; from: [number, number]; delay: number };

export const Outro: React.FC = () => {
  const f = useCurrentFrame();
  const d = SHOTS.outro.dur;
  const cards: Card[] = [
    { el: <Crop src="shots/report-live.png" x={394} y={542} w={1132} h={379} width={560} />, tx: 70, ty: 70, rot: -6, z: -120, from: [-900, -500], delay: 0 },
    { el: <Crop src="shots/report-sample.png" x={394} y={955} w={609} h={420} width={330} />, tx: 1500, ty: 60, rot: 7, z: -60, from: [900, -600], delay: 4 },
    { el: <Crop src="shots/agent.png" x={394} y={1028} w={1132} h={423} width={520} />, tx: 1340, ty: 690, rot: 5, z: -160, from: [900, 600], delay: 8 },
    { el: <Crop src="shots/drill.png" x={394} y={456} w={1132} h={365} width={480} />, tx: 60, ty: 720, rot: -4, z: -100, from: [-900, 600], delay: 6 },
    { el: <div style={{ width: 210, height: 290, borderRadius: 18, overflow: 'hidden' }}><OffthreadVideo src={staticFile('shots/singer.mp4')} startFrom={300} muted style={{ width: 210, height: 373, objectFit: 'cover', marginTop: -40 }} /></div>, tx: 690, ty: 790, rot: -3, z: -40, from: [0, 800], delay: 10 },
    { el: <Crop src="shots/report-phone.png" pageW={390} x={0} y={150} w={390} h={520} width={200} />, tx: 1110, ty: 800, rot: 6, z: -20, from: [400, 900], delay: 12 },
    { el: <Crop src="shots/report-live.png" x={1027} y={945} w={499} h={300} width={300} />, tx: 640, ty: 20, rot: -3, z: -200, from: [0, -800], delay: 2 },
  ];
  const land = 22;
  const drift = ease(f, 30, d, 0, 1, Easing.linear);
  const fade = ease(f, d - 18, d, 1, 0, Easing.in(Easing.cubic));
  const orbIn = ease(f, 6, 26, 0, 1, Easing.bezier(0.3, 0, 0.2, 1));
  const breathe = Math.sin(f / 24) * 0.035;
  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <AbsoluteFill style={{ perspective: 1800 }}>
        {cards.map((c, i) => {
          const p = ease(f, c.delay, c.delay + land, 0, 1, Easing.bezier(0.16, 1, 0.3, 1));
          const dx = c.from[0] * (1 - p);
          const dy = c.from[1] * (1 - p) - drift * 14 * (i % 2 ? 1 : -1);
          return (
            <div key={i} style={{ position: 'absolute', left: c.tx, top: c.ty, transform: `translate3d(${dx}px, ${dy}px, ${c.z - drift * 40}px) rotate(${c.rot * (0.6 + p * 0.4)}deg)`, opacity: Math.min(1, p * 2) * 0.85, filter: `blur(${(1 - p) * 10 + Math.abs(c.z) / 160}px)`, boxShadow: '0 30px 70px -20px rgba(0,0,0,0.8)', borderRadius: 18 }}>
              {c.el}
            </div>
          );
        })}
      </AbsoluteFill>
      {/* centre lockup on a soft dark pool so it always reads */}
      <AbsoluteFill style={{ background: 'radial-gradient(ellipse 720px 380px at 50% 50%, rgba(20,15,31,0.94) 38%, rgba(20,15,31,0.0) 100%)' }} />
      <AbsoluteFill style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 28, opacity: orbIn, transform: `scale(${0.9 + orbIn * 0.1})` }}>
          <Orb size={78} breathe={breathe} />
          <div style={{ fontFamily: F.display, fontSize: 96, fontWeight: 800, letterSpacing: '-0.03em', color: C.text }}>Breath Map</div>
        </div>
        <div style={{ marginTop: 26 }}>
          <Words words={['Find', 'your', { em: 'next breath.' }]} at={34} size={84} stagger={5} />
        </div>
        <div style={{ marginTop: 34, fontFamily: F.mono, fontSize: 20, letterSpacing: '0.16em', color: C.faint, opacity: ease(f, 56, 72) }}>
          FOR EVERY SINGER WITHOUT A COACH IN THE ROOM
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
