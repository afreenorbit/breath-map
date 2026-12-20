import React from 'react';
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from 'remotion';
import { C, F, GRAD, ORB, Words, ease, inOut } from './theme';
import { SHOTS } from './timeline';

const center: React.CSSProperties = { position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' };

/** "Every singer knows this moment." → "when the air runs out." (air meter drains, "air" exhales away) */
export const ColdOpen: React.FC = () => {
  const f = useCurrentFrame();
  const meterIn = ease(f, 50, 62);
  const drain = interpolate(f, [54, 96], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.3, 0, 0.9, 0.7) });
  const out = ease(f, 106, 118, 1, 0);
  const word = (w: string, at: number, color = C.text) => {
    const p = ease(f, at, at + 16);
    return <span key={w} style={{ marginRight: '0.24em', opacity: p * out, color, transform: `translateY(${(1 - p) * 40}px)`, filter: `blur(${(1 - p) * 10}px)` }}>{w}</span>;
  };
  return (
    <AbsoluteFill>
      <div style={center}>
        <Words words={['Every', 'singer', 'knows', 'this', { em: 'moment.' }]} at={4} size={120} stagger={4} dur={16} out={42} />
      </div>
      <div style={center}>
        <div style={{ display: 'flex', alignItems: 'baseline', fontFamily: F.display, fontSize: 132, fontWeight: 600, letterSpacing: '-0.02em', color: C.text }}>
          {word('when', 52)}{word('the', 56)}
          <span style={{ marginRight: '0.24em', fontStyle: 'italic', fontWeight: 400, display: 'inline-flex' }}>
            {'air'.split('').map((ch, i) => {
              const p = ease(f, 60, 76);
              const lift = ease(f, 84 + i * 5, 116 + i * 5, 0, 1, Easing.in(Easing.quad));
              return (
                <span key={i} style={{
                  display: 'inline-block', background: GRAD, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', paddingRight: '0.04em',
                  opacity: p * (1 - lift), transform: `translate(${lift * (i - 1) * 30}px, ${(1 - p) * 40 - lift * 170}px) rotate(${lift * (i - 1) * 14}deg) scale(${1 + lift * 0.3})`, filter: `blur(${(1 - p) * 10 + lift * 14}px)`,
                }}>{ch}</span>
              );
            })}
          </span>
          {word('runs', 64)}{word('out.', 68, C.muted)}
        </div>
        <div style={{ position: 'absolute', top: 650, width: 760, height: 10, borderRadius: 10, background: 'rgba(255,255,255,0.08)', opacity: meterIn * out, overflow: 'hidden' }}>
          <div style={{ width: `${drain * 100}%`, height: '100%', borderRadius: 10, background: drain > 0.2 ? `linear-gradient(90deg, ${C.belly}, ${C.gold})` : `linear-gradient(90deg, ${C.red}, ${C.chest})`, boxShadow: `0 0 24px ${drain > 0.2 ? C.gold : C.red}` }} />
        </div>
        <div style={{ position: 'absolute', top: 678, fontFamily: F.mono, fontSize: 18, letterSpacing: '0.14em', color: drain > 0.2 ? C.faint : C.red, opacity: meterIn * out }}>
          AIR LEFT · {Math.round(drain * 100)}%
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const Teacher: React.FC = () => {
  const d = SHOTS.teacher.dur;
  return (
    <AbsoluteFill>
      <div style={{ ...center }}>
        <Words words={['Nobody', 'can', 'show', 'you']} at={2} size={118} stagger={3} dur={14} out={d - 14} />
        <Words words={['where', 'your', { em: 'breath' }, 'went.']} at={12} size={118} stagger={3} dur={14} out={d - 12} style={{ marginTop: 4 }} />
      </div>
    </AbsoluteFill>
  );
};

/** The brand orb: the app's conic .brand-dot, breathing. */
export const Orb: React.FC<{ size: number; breathe?: number; glow?: number }> = ({ size, breathe = 0, glow = 1 }) => (
  <div style={{ width: size, height: size, borderRadius: '50%', background: ORB, transform: `scale(${1 + breathe})`, boxShadow: `0 0 ${size * 0.9}px rgba(245,194,107,${0.45 * glow}), 0 0 ${size * 0.35}px rgba(255,122,89,${0.5 * glow}), inset 0 0 ${size * 0.2}px rgba(255,255,255,0.35)` }} />
);

/** Breath wave: one inhale/exhale cycle drawn under the wordmark. */
const Wave: React.FC<{ p: number; width: number }> = ({ p, width }) => {
  const pts: string[] = [];
  const n = 120;
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * width;
    const env = Math.sin((i / n) * Math.PI);
    const y = 40 - Math.sin((i / n) * Math.PI * 4) * 26 * env;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const len = width * 1.9;
  return (
    <svg width={width} height={80} style={{ overflow: 'visible' }}>
      <defs><linearGradient id="wg" x1="0" x2="1"><stop offset="0" stopColor={C.belly} /><stop offset="0.5" stopColor={C.gold} /><stop offset="1" stopColor={C.chest} /></linearGradient></defs>
      <polyline points={pts.join(' ')} fill="none" stroke="url(#wg)" strokeWidth={4} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={len * (1 - p)} style={{ filter: `drop-shadow(0 0 10px ${C.gold})` }} />
    </svg>
  );
};

export const Brand: React.FC = () => {
  const f = useCurrentFrame();
  const d = SHOTS.brand.dur;
  const orbS = interpolate(f, [0, 10, 24], [0, 1.12, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: inOut });
  const breathe = Math.sin(Math.max(0, f - 24) / 18) * 0.03;
  const flash = interpolate(f, [8, 12, 30], [0, 0.35, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const word = 'Breath Map'.split('');
  const out = ease(f, d - 12, d, 1, 0, Easing.in(Easing.cubic));
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 46%, rgba(255,220,170,${flash}), transparent 45%)` }} />
      <div style={{ ...center, opacity: out, filter: out < 1 ? `blur(${(1 - out) * 10}px)` : undefined }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 40 }}>
          <div style={{ transform: `scale(${orbS})` }}><Orb size={124} breathe={breathe} /></div>
          <div style={{ fontFamily: F.display, fontSize: 156, fontWeight: 800, letterSpacing: '-0.03em', color: C.text, display: 'flex' }}>
            {word.map((ch, i) => {
              const p = ease(f, 8 + i * 2, 26 + i * 2);
              return <span key={i} style={{ display: 'inline-block', whiteSpace: 'pre', opacity: p, transform: `translateY(${(1 - p) * 60}px)`, filter: `blur(${(1 - p) * 12}px)` }}>{ch}</span>;
            })}
          </div>
        </div>
        <div style={{ marginTop: 6, opacity: ease(f, 22, 36) }}><Wave p={ease(f, 20, 60, 0, 1, inOut)} width={700} /></div>
        <div style={{ marginTop: 18, fontFamily: F.mono, fontSize: 22, letterSpacing: '0.22em', color: C.gold, opacity: ease(f, 30, 46), transform: `translateY(${(1 - ease(f, 30, 46)) * 16}px)` }}>THE SAME PENCIL, FROM A WEBCAM</div>
      </div>
    </AbsoluteFill>
  );
};

export { GRAD };
