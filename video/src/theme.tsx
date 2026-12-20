import React, { useEffect, useState } from 'react';
import { AbsoluteFill, continueRender, delayRender, Easing, interpolate, staticFile, useCurrentFrame } from 'remotion';

// Tokens lifted from web/src/styles.css.
export const C = {
  bg: '#140f1f', bg2: '#1d1530', text: '#f6f1ff', muted: '#b7aacd', faint: '#7d7096',
  chest: '#ff7a59', belly: '#3ddbb4', gold: '#f5c26b', red: '#ff5a6e', lilac: '#a98bff',
  paper: '#fbf5e9', ink: '#2a2135', line: 'rgba(255,255,255,0.1)', panel: 'rgba(255,255,255,0.05)',
};
export const F = {
  display: "'Fraunces Variable', Georgia, serif",
  sans: "'Inter Variable', system-ui, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
};
export const GRAD = `linear-gradient(120deg, ${C.gold}, ${C.chest} 60%, ${C.lilac})`;
export const ORB = `conic-gradient(from 200deg, ${C.gold}, ${C.chest}, ${C.lilac}, ${C.belly}, ${C.gold})`;

export const outCubic = Easing.bezier(0.33, 1, 0.68, 1);
export const inOut = Easing.bezier(0.45, 0, 0.55, 1);
export const ease = (f: number, a: number, b: number, from = 0, to = 1, e = outCubic) =>
  interpolate(f, [a, b], [from, to], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: e });

const FONTS: [string, string, FontFaceDescriptors][] = [
  ['Fraunces Variable', 'fonts/fraunces-latin-opsz-normal.woff2', { weight: '100 900', style: 'normal' }],
  ['Fraunces Variable', 'fonts/fraunces-latin-opsz-italic.woff2', { weight: '100 900', style: 'italic' }],
  ['Inter Variable', 'fonts/inter-latin-wght-normal.woff2', { weight: '100 900' }],
  ['JetBrains Mono', 'fonts/jetbrains-mono-latin-400-normal.woff2', { weight: '400' }],
  ['JetBrains Mono', 'fonts/jetbrains-mono-latin-600-normal.woff2', { weight: '600' }],
];
export const useFonts = () => {
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    Promise.all(FONTS.map(([fam, file, d]) => new FontFace(fam, `url(${staticFile(file)})`, d).load().then((ff) => document.fonts.add(ff))))
      .then(() => continueRender(handle));
  }, [handle]);
};

/** The app's page background: plum base with three slow-drifting glows. */
export const Backdrop: React.FC<{ glow?: number }> = ({ glow = 1 }) => {
  const f = useCurrentFrame();
  const d = (p: number, amp: number) => Math.sin(f / 140 + p) * amp;
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <AbsoluteFill style={{
        opacity: glow,
        background: [
          `radial-gradient(1100px 760px at ${8 + d(0, 4)}% ${-12 + d(1, 5)}%, rgba(169,139,255,0.24), transparent 60%)`,
          `radial-gradient(980px 720px at ${108 + d(2, 4)}% ${12 + d(3, 4)}%, rgba(255,122,89,0.17), transparent 60%)`,
          `radial-gradient(1100px 820px at ${50 + d(4, 6)}% ${122 + d(5, 4)}%, rgba(61,219,180,0.13), transparent 60%)`,
        ].join(','),
      }} />
    </AbsoluteFill>
  );
};

type Word = string | { em: string };
/** Blur-slide words in (y40→0, blur10→0, opacity), outCubic, staggered per word. */
export const Words: React.FC<{
  words: Word[]; at: number; size: number; stagger?: number; dur?: number; color?: string;
  weight?: number; out?: number; italicAll?: boolean; style?: React.CSSProperties; align?: 'center' | 'left';
}> = ({ words, at, size, stagger = 4, dur = 20, color = C.text, weight = 600, out, style, align = 'center' }) => {
  const f = useCurrentFrame();
  const o = out === undefined ? 1 : ease(f, out, out + 14, 1, 0, Easing.in(Easing.cubic));
  const oy = out === undefined ? 0 : ease(f, out, out + 14, 0, -24, Easing.in(Easing.cubic));
  return (
    <div style={{ fontFamily: F.display, fontSize: size, fontWeight: weight, letterSpacing: '-0.02em', lineHeight: 1.08, color, textAlign: align, opacity: o, transform: `translateY(${oy}px)`, filter: o < 1 ? `blur(${(1 - o) * 8}px)` : undefined, ...style }}>
      {words.map((w, i) => {
        const s = at + i * stagger;
        const p = ease(f, s, s + dur);
        const em = typeof w !== 'string';
        return (
          <span key={i} style={{ display: 'inline-block', marginRight: '0.24em', opacity: p, transform: `translateY(${(1 - p) * 40}px)`, filter: `blur(${(1 - p) * 10}px)` }}>
            {em ? (
              <span style={{ fontStyle: 'italic', fontWeight: 400, background: GRAD, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', paddingRight: '0.08em' }}>{(w as { em: string }).em}</span>
            ) : w}
          </span>
        );
      })}
    </div>
  );
};

/** Bottom-left step caption: "02 / 05" + one line, as in the reference. */
export const StepCaption: React.FC<{ step?: number; total?: number; label?: string; text: string; at?: number; out: number }> = ({ step = 0, total = 5, label, text, at = 10, out }) => {
  const f = useCurrentFrame();
  const p = ease(f, at, at + 22);
  const q = ease(f, out - 14, out, 1, 0, Easing.in(Easing.cubic));
  const bar = ease(f, at + 4, at + 40, 0, 1, inOut);
  return (
    <div style={{ position: 'absolute', left: 96, bottom: 84, opacity: p * q, transform: `translateY(${(1 - p) * 24}px)`, filter: `blur(${(1 - p) * 8}px)` }}>
      <div style={{ fontFamily: F.mono, fontSize: 20, letterSpacing: '0.14em', color: C.gold, display: 'flex', alignItems: 'center', gap: 16 }}>
        <span>{label ?? `${String(step).padStart(2, '0')} / ${String(total).padStart(2, '0')}`}</span>
        <span style={{ width: 120 * bar, height: 2, background: C.gold, opacity: 0.6 }} />
      </div>
      <div style={{ fontFamily: F.sans, fontSize: 40, fontWeight: 500, color: C.text, marginTop: 12, letterSpacing: '-0.01em', textShadow: '0 4px 30px rgba(0,0,0,0.6)' }}>{text}</div>
    </div>
  );
};

/** A soft vignette + bottom scrim so captions read over page textures. */
export const Scrim: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: 'none', background: 'linear-gradient(to top, rgba(20,15,31,0.98) 0%, rgba(20,15,31,0.9) 16%, rgba(20,15,31,0.5) 28%, transparent 44%), radial-gradient(ellipse at center, transparent 55%, rgba(10,7,18,0.6) 100%)' }} />
);

/** Scene wrapper: blur/scale in at start, out at end. */
export const SceneFade: React.FC<{ dur: number; children: React.ReactNode; inF?: number; outF?: number }> = ({ dur, children, inF = 14, outF = 12 }) => {
  const f = useCurrentFrame();
  const i = ease(f, 0, inF);
  const o = ease(f, dur - outF, dur, 1, 0, Easing.in(Easing.cubic));
  const v = Math.min(i, o);
  return (
    <AbsoluteFill style={{ opacity: v, filter: v < 1 ? `blur(${(1 - v) * 14}px)` : undefined, transform: `scale(${1 + (1 - o) * 0.04 + (1 - i) * -0.02})` }}>
      {children}
    </AbsoluteFill>
  );
};

export const Cursor: React.FC<{ x: number; y: number; press?: number; scale?: number }> = ({ x, y, press = 0, scale = 1 }) => (
  <div style={{ position: 'absolute', left: x, top: y, transform: `scale(${scale * (1 - press * 0.15)})`, transformOrigin: '0 0', filter: 'drop-shadow(0 6px 14px rgba(0,0,0,0.55))' }}>
    <svg width="34" height="44" viewBox="0 0 34 44"><path d="M2 2 L2 34 L10 26 L16 40 L22 37 L16 24 L28 24 Z" fill="#fff" stroke="#140f1f" strokeWidth="2.5" strokeLinejoin="round" /></svg>
    {press > 0 ? <div style={{ position: 'absolute', left: -18 - press * 10, top: -18 - press * 10, width: 40 + press * 20, height: 40 + press * 20, borderRadius: '50%', border: `2px solid ${C.gold}`, opacity: 1 - press }} /> : null}
  </div>
);
