import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { C, F, GRAD, Words, ease, inOut } from './theme';
import { CUT, SHOTS } from './timeline';

const center: React.CSSProperties = { position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' };

/** Wavy red underline drawn under a run-out line (the app's "ran out of air" mark). */
const Squiggle: React.FC<{ width: number; p: number }> = ({ width, p }) => {
  const pts: string[] = [];
  for (let x = 0; x <= width; x += 4) pts.push(`${x},${6 + Math.sin(x / 7) * 4}`);
  const len = width * 1.25;
  return (
    <svg width={width} height={14} style={{ overflow: 'visible' }}>
      <polyline points={pts.join(' ')} fill="none" stroke={C.red} strokeWidth={3} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - p)} />
    </svg>
  );
};

/** "I always run out on that line." on a lyric line that runs out of air → "Singers know where it hurts. Not why." */
export const Hook: React.FC = () => {
  const f = useCurrentFrame();
  const d = SHOTS.hook.dur;
  const q = ease(f, 4, 22);
  const qOut = ease(f, 72, 86, 1, 0, Easing.in(Easing.cubic));
  const drain = interpolate(f, [10, 52], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.9, 0.7) });
  return (
    <AbsoluteFill>
      <div style={{ ...center, opacity: qOut, filter: qOut < 1 ? `blur(${(1 - qOut) * 10}px)` : undefined }}>
        <div style={{ fontFamily: F.mono, fontSize: 20, letterSpacing: '0.16em', color: C.red, opacity: q, marginBottom: 26 }}>THE PROBLEM</div>
        <div style={{ fontFamily: F.display, fontSize: 112, fontStyle: 'italic', fontWeight: 400, color: C.text, letterSpacing: '-0.02em', opacity: q, transform: `translateY(${(1 - q) * 30}px)`, filter: `blur(${(1 - q) * 10}px)` }}>
          “I always run out on that line.”
        </div>
        {/* the lyric line, with the air meter draining under it */}
        <div style={{ marginTop: 56, padding: '26px 40px 22px', borderRadius: 18, background: C.paper, boxShadow: '0 40px 80px -40px rgba(0,0,0,0.8)', opacity: ease(f, 14, 30), transform: `translateY(${(1 - ease(f, 14, 30)) * 30}px)` }}>
          <div style={{ fontFamily: F.display, fontSize: 46, color: C.ink }}>That saved a wretch like me</div>
          <div style={{ marginTop: 2, marginLeft: 330 }}><Squiggle width={230} p={ease(f, 40, 58, 0, 1, inOut)} /></div>
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ width: 360, height: 8, borderRadius: 8, background: 'rgba(42,33,53,0.12)', overflow: 'hidden' }}>
              <div style={{ width: `${drain * 100}%`, height: '100%', background: drain > 0.2 ? `linear-gradient(90deg, ${C.belly}, ${C.gold})` : C.red }} />
            </div>
            <div style={{ fontFamily: F.mono, fontSize: 16, letterSpacing: '0.12em', color: drain > 0.2 ? '#7d7096' : C.red }}>AIR {Math.round(drain * 100)}%</div>
          </div>
        </div>
      </div>
      <div style={center}>
        <Words words={['Singers', 'know', 'where', 'it', 'hurts.']} at={88} size={112} stagger={4} dur={16} out={d - 14} />
        <Words words={['Not', { em: 'why.' }]} at={128} size={112} stagger={5} dur={16} out={d - 12} style={{ marginTop: 6 }} />
      </div>
    </AbsoluteFill>
  );
};

/** Part A: "Pitch apps show every wrong note." with a pitch track where wrong notes flash red. */
export const PitchApps: React.FC = () => {
  const f = useCurrentFrame();
  const out = ease(f, CUT.invisiblePage - 14, CUT.invisiblePage, 1, 0, Easing.in(Easing.cubic));
  const notes = [0, 2, 4, 3, 5, 7, 6, 4, 5, 2, 3, 1, 0, 2, 4, 6];
  const wrong = new Set([3, 7, 10, 13]);
  return (
    <AbsoluteFill style={{ opacity: out, filter: out < 1 ? `blur(${(1 - out) * 10}px)` : undefined }}>
      <div style={{ ...center, gap: 70 }}>
        <Words words={['Pitch', 'apps', 'show', 'every', { em: 'wrong note.' }]} at={4} size={100} stagger={4} dur={16} />
        <svg width={1200} height={220}>
          {[0, 1, 2, 3, 4].map((i) => <line key={i} x1={0} x2={1200} y1={20 + i * 45} y2={20 + i * 45} stroke="rgba(255,255,255,0.08)" />)}
          {notes.map((n, i) => {
            const p = ease(f, 14 + i * 2.2, 26 + i * 2.2);
            const bad = wrong.has(i);
            const flash = bad ? ease(f, 40 + i, 48 + i) : 0;
            return (
              <g key={i} opacity={p} transform={`translate(${40 + i * 74}, ${200 - n * 26 - (1 - p) * 20})`}>
                <rect x={-26} y={-9} width={56} height={18} rx={9} fill={bad && flash > 0 ? C.red : C.lilac} opacity={bad ? 0.5 + flash * 0.5 : 0.7} />
                {bad && flash > 0 ? <text x={2} y={-18} fill={C.red} fontSize={26} textAnchor="middle" fontFamily="Inter Variable" opacity={flash}>✕</text> : null}
              </g>
            );
          })}
        </svg>
      </div>
    </AbsoluteFill>
  );
};

/** 54 million: a field of people-dots where about 17% light up gold, with the source. */
export const Stat: React.FC = () => {
  const f = useCurrentFrame();
  const d = SHOTS.stat.dur;
  const COLS = 36, ROWS = 12;
  const n = Math.round(interpolate(f, [8, 60], [0, 54], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.16, 1, 0.3, 1) }));
  const out = ease(f, d - 14, d, 1, 0, Easing.in(Easing.cubic));
  // deterministic ~17% lit, spread across the grid
  const lit = (i: number) => ((i * 2654435761) >>> 0) % 100 < 17;
  return (
    <AbsoluteFill style={{ opacity: out, filter: out < 1 ? `blur(${(1 - out) * 10}px)` : undefined }}>
      <div style={{ position: 'absolute', left: 960 - (COLS * 46) / 2, top: 600, display: 'grid', gridTemplateColumns: `repeat(${COLS}, 46px)`, rowGap: 14 }}>
        {Array.from({ length: COLS * ROWS }, (_, i) => {
          const r = Math.floor(i / COLS), c = i % COLS;
          const dist = Math.hypot(c - COLS / 2, (r - ROWS / 2) * 1.6);
          const appear = ease(f, 4 + dist * 1.1, 16 + dist * 1.1);
          const on = lit(i) ? ease(f, 30 + dist * 0.9, 40 + dist * 0.9) : 0;
          return (
            <div key={i} style={{ width: 12, height: 12, borderRadius: '50%', margin: '0 auto', background: on > 0 ? C.gold : 'rgba(255,255,255,0.14)', opacity: appear * (lit(i) ? 0.5 + 0.5 * on : 0.6), boxShadow: on > 0.5 ? `0 0 14px ${C.gold}` : undefined, transform: `scale(${1 + on * 0.25})` }} />
          );
        })}
      </div>
      <AbsoluteFill style={{ background: 'linear-gradient(to bottom, transparent 55%, rgba(20,15,31,0.9) 100%)' }} />
      <div style={{ position: 'absolute', top: 150, left: 0, right: 0, textAlign: 'center' }}>
        <div style={{ fontFamily: F.display, fontSize: 230, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1, background: GRAD, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', opacity: ease(f, 4, 16) }}>
          {n} million
        </div>
        <div style={{ marginTop: 22, opacity: ease(f, 20, 36), transform: `translateY(${(1 - ease(f, 20, 36)) * 20}px)` }}>
          <span style={{ fontFamily: F.display, fontSize: 52, fontWeight: 600, color: C.text }}>people in the US sing in choirs. </span>
          <span style={{ fontFamily: F.display, fontSize: 52, fontStyle: 'italic', fontWeight: 400, color: C.gold, opacity: ease(f, 72, 88) }}>Most practise alone.</span>
        </div>
      </div>
      <div style={{ position: 'absolute', bottom: 60, left: 0, right: 0, textAlign: 'center', fontFamily: F.mono, fontSize: 18, letterSpacing: '0.14em', color: C.faint, opacity: ease(f, 40, 56) }}>
        ABOUT 17% OF PEOPLE · CHORUS AMERICA, CHORUS IMPACT STUDY, 2019
      </div>
    </AbsoluteFill>
  );
};
