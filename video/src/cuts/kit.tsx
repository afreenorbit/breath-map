// Shared kit for the two challenge cuts (Sentry, Presage). Look: Breath Map's own tokens (theme.tsx).
import React from 'react';
import { AbsoluteFill, Easing, Img, interpolate, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion';
import { C, F, GRAD, ease, inOut, outCubic } from '../theme';

export const FPS = 30;
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Beat grid from the music analysis (floating seconds, rounded to a frame only here). */
export const beats = (bpm: number, phase: number) => {
  const T = 60 / bpm;
  const at = (n: number) => Math.round((phase + n * T) * FPS);
  return { T, at, len: (a: number, b: number) => at(b) - at(a) };
};

// Soft landing with a hair of overshoot, for things that "arrive" (calm and caring: no bounce).
export const land = Easing.bezier(0.2, 1.06, 0.36, 1);

/** A line of text that blur-slides in word by word. `*word*` marks the key phrase (Fraunces italic + gradient). */
export const Line: React.FC<{
  text: string; at: number; out?: number; size?: number; color?: string; font?: 'sans' | 'display';
  weight?: number; align?: 'center' | 'left'; stagger?: number; style?: React.CSSProperties; maxWidth?: number;
}> = ({ text, at, out, size = 54, color = C.text, font = 'sans', weight = 600, align = 'center', stagger = 2.2, style, maxWidth = 1640 }) => {
  const f = useCurrentFrame();
  const o = out === undefined ? 1 : ease(f, out, out + 10, 1, 0, Easing.in(Easing.cubic));
  const parts = text.split(/(\*[^*]+\*)/).filter(Boolean);
  let k = 0;
  return (
    <div style={{ fontFamily: font === 'sans' ? F.sans : F.display, fontSize: size, fontWeight: weight, letterSpacing: font === 'sans' ? '-0.015em' : '-0.02em', lineHeight: 1.12, color, textAlign: align, opacity: o, filter: o < 1 ? `blur(${(1 - o) * 10}px)` : undefined, maxWidth, ...style }}>
      {parts.map((p, i) => {
        const em = p.startsWith('*');
        const words = (em ? p.slice(1, -1) : p).split(/(\s+)/);
        return (
          <span key={i}>
            {words.map((w, j) => {
              if (/^\s+$/.test(w)) return <span key={j}>{' '}</span>;
              if (!w) return null;
              const s = at + k++ * stagger;
              const q = ease(f, s, s + 16);
              const st: React.CSSProperties = { display: 'inline-block', opacity: q, transform: `translateY(${(1 - q) * 26}px)`, filter: q < 1 ? `blur(${(1 - q) * 9}px)` : undefined };
              return em
                ? <span key={j} style={{ ...st, fontFamily: F.display, fontStyle: 'italic', fontWeight: 500, background: GRAD, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', padding: '0 0.06em' }}>{w}</span>
                : <span key={j} style={st}>{w}</span>;
            })}
          </span>
        );
      })}
    </div>
  );
};

/** Caption pinned low and centred, over a scrim. */
export const Cap: React.FC<{ text: string; at: number; out?: number; size?: number; y?: number }> = ({ text, at, out, size = 50, y = 948 }) => (
  <div style={{ position: 'absolute', left: 0, right: 0, top: y - size * 0.6, display: 'flex', justifyContent: 'center' }}>
    <Line text={text} at={at} out={out} size={size} style={{ textShadow: '0 6px 34px rgba(8,5,14,0.9)' }} />
  </div>
);
export const Scrim: React.FC<{ strength?: number }> = ({ strength = 1 }) => (
  <AbsoluteFill style={{ pointerEvents: 'none', opacity: strength, background: 'linear-gradient(180deg, rgba(20,15,31,0.55) 0%, transparent 16%, transparent 62%, rgba(20,15,31,0.92) 82%, #140f1f 100%)' }} />
);

/** Mono eyebrow, top-left: "02 · TRACED". */
export const Kicker: React.FC<{ n?: string; text: string; at: number; out?: number; color?: string }> = ({ n, text, at, out, color = C.gold }) => {
  const f = useCurrentFrame();
  const p = ease(f, at, at + 18);
  const q = out === undefined ? 1 : ease(f, out - 10, out, 1, 0);
  return (
    <div style={{ position: 'absolute', left: 92, top: 70, display: 'flex', gap: 16, alignItems: 'center', fontFamily: F.mono, fontSize: 21, letterSpacing: '0.16em', color, opacity: p * q, transform: `translateX(${(1 - p) * -24}px)` }}>
      {n && <span style={{ color: C.text, opacity: 0.55 }}>{n}</span>}
      <span style={{ width: 70 * ease(f, at + 4, at + 26, 0, 1, inOut), height: 2, background: color, opacity: 0.7 }} />
      <span>{text}</span>
    </div>
  );
};

export type Cam = { f: number; x: number; y: number; z: number; rx?: number; ry?: number; rz?: number };
const camAt = (keys: Cam[], f: number): Required<Cam> => {
  const k = keys.map((c) => ({ rx: 0, ry: 0, rz: 0, ...c }));
  if (f <= k[0].f) return k[0];
  for (let i = 0; i < k.length - 1; i++) {
    const a = k[i], b = k[i + 1];
    if (f <= b.f) {
      const t = inOut((f - a.f) / Math.max(1, b.f - a.f));
      const m = (p: keyof Cam) => (a[p] as number) + ((b[p] as number) - (a[p] as number)) * t;
      return { f, x: m('x'), y: m('y'), z: m('z'), rx: m('rx'), ry: m('ry'), rz: m('rz') };
    }
  }
  return k[k.length - 1];
};

/**
 * A real screen (still or video) floating in 2.5D: camera keys aim at a point of the image (x, y in image px)
 * at zoom z, with tilt. Arrives out of a soft blur and leaves into one.
 */
export const Screen: React.FC<{
  src: string; w: number; h: number; keys: Cam[]; video?: { startFrom?: number; rate?: number };
  inAt?: number; outAt?: number; glow?: string; radius?: number; children?: React.ReactNode; dim?: number; cy?: number;
}> = ({ src, w, h, keys, video, inAt = 0, outAt, glow = C.lilac, radius = 18, children, dim = 0, cy = 500 }) => {
  const f = useCurrentFrame();
  const c = camAt(keys, f);
  const i = ease(f, inAt, inAt + 20, 0, 1, outCubic);
  const o = outAt === undefined ? 1 : ease(f, outAt - 12, outAt, 1, 0, Easing.in(Easing.cubic));
  const v = Math.min(i, o);
  const z = c.z * (1 + (1 - i) * 0.12 + (1 - o) * 0.18);
  return (
    <AbsoluteFill style={{ perspective: 2400, perspectiveOrigin: `50% ${cy / 10.8}%`, opacity: v }}>
      <div style={{
        position: 'absolute', left: 0, top: 0, width: w, height: h, transformOrigin: '0 0',
        transform: `translate(960px, ${cy}px) rotateX(${c.rx}deg) rotateY(${c.ry}deg) rotateZ(${c.rz}deg) scale(${z}) translate(${-c.x}px, ${-c.y}px)`,
        borderRadius: radius, overflow: 'hidden', filter: v < 1 ? `blur(${(1 - v) * 16}px)` : undefined,
        boxShadow: `0 0 0 1.5px rgba(255,255,255,0.12), 0 50px 140px rgba(5,3,10,0.8), 0 0 120px ${glow}22`,
      }}>
        {video
          ? <OffthreadVideo src={staticFile(src)} startFrom={video.startFrom ?? 0} playbackRate={video.rate ?? 1} muted style={{ width: w, height: h, display: 'block' }} />
          : <Img src={staticFile(src)} style={{ width: w, height: h, display: 'block' }} />}
        {dim > 0 && <div style={{ position: 'absolute', inset: 0, background: '#0b0812', opacity: dim }} />}
        {children}
      </div>
    </AbsoluteFill>
  );
};

/** A glowing outline that draws itself around a region of a Screen (image px), then breathes. */
export const Ring: React.FC<{ x: number; y: number; w: number; h: number; at: number; color?: string; out?: number; r?: number }> = ({ x, y, w, h, at, color = C.red, out, r = 12 }) => {
  const f = useCurrentFrame();
  const p = ease(f, at, at + 14);
  const q = out === undefined ? 1 : ease(f, out - 8, out, 1, 0);
  const pulse = 0.65 + 0.35 * Math.sin((f - at) / 6);
  return <div style={{ position: 'absolute', left: x - 6, top: y - 6, width: w + 12, height: h + 12, borderRadius: r, border: `3px solid ${color}`, boxShadow: `0 0 ${24 * pulse}px ${color}, inset 0 0 ${18 * pulse}px ${color}55`, opacity: p * q, transform: `scale(${1.08 - 0.08 * p})` }} />;
};

/** A rubber-stamp label that slams in (scale 2.2 -> 1) at a slight angle. */
export const Stamp: React.FC<{ text: string; at: number; color?: string; size?: number; rot?: number; style?: React.CSSProperties; out?: number }> = ({ text, at, color = C.red, size = 64, rot = -6, style, out }) => {
  const f = useCurrentFrame();
  const s = interpolate(f, [at, at + 6, at + 14], [2.3, 0.94, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const op = ease(f, at, at + 4) * (out === undefined ? 1 : ease(f, out - 8, out, 1, 0));
  return (
    <div style={{ display: 'inline-block', fontFamily: F.mono, fontWeight: 600, fontSize: size, letterSpacing: '0.04em', color, border: `5px solid ${color}`, borderRadius: 14, padding: '6px 22px', transform: `rotate(${rot}deg) scale(${s})`, opacity: op, boxShadow: `0 0 40px ${color}55`, background: 'rgba(20,15,31,0.78)', ...style }}>{text}</div>
  );
};

/** A number that counts between values (tabular figures). */
export const Count: React.FC<{ from: number; to: number; at: number; dur: number; fmt?: (n: number) => string; style?: React.CSSProperties }> = ({ from, to, at, dur, fmt = (n) => String(Math.round(n)), style }) => {
  const f = useCurrentFrame();
  const v = interpolate(f, [at, at + dur], [from, to], { ...clamp, easing: inOut });
  return <span style={{ fontVariantNumeric: 'tabular-nums', ...style }}>{fmt(v)}</span>;
};

/** Flash of light on a hit. */
export const Flash: React.FC<{ at: number; color?: string; dur?: number; peak?: number }> = ({ at, color = C.gold, dur = 14, peak = 0.5 }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [at, at + 2, at + dur], [0, peak, 0], clamp);
  return o > 0 ? <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, ${color}, transparent 70%)`, opacity: o, mixBlendMode: 'screen', pointerEvents: 'none' }} /> : null;
};

/** Breath Map lockup: the breath-mark orb + wordmark. */
export const Logo: React.FC<{ at: number; size?: number; tagline?: string; tagAt?: number }> = ({ at, size = 150, tagline, tagAt }) => {
  const f = useCurrentFrame();
  const s = interpolate(f, [at, at + 8, at + 20], [0.4, 1.06, 1], { ...clamp, easing: Easing.out(Easing.cubic) });
  const o = ease(f, at, at + 8);
  const glow = interpolate(f, [at, at + 6, at + 40], [0, 1, 0.45], clamp);
  const word = 'Breath Map'.split('');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 26 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.24 }}>
        <Img src={staticFile('logo.svg')} style={{ width: size, height: size, transform: `scale(${s}) rotate(${(1 - o) * -40}deg)`, opacity: o, filter: `drop-shadow(0 0 ${60 * glow}px rgba(245,194,107,${0.7 * glow}))` }} />
        <div style={{ display: 'flex', fontFamily: F.display, fontWeight: 700, fontSize: size * 0.82, letterSpacing: '-0.025em', color: C.text, lineHeight: 1 }}>
          {word.map((l, i) => {
            const k = ease(f, at + 5 + i * 1.6, at + 24 + i * 1.6);
            return <span key={i} style={{ display: 'inline-block', whiteSpace: 'pre', opacity: k, transform: `translateY(${(1 - k) * 46}px)`, filter: k < 1 ? `blur(${(1 - k) * 8}px)` : undefined }}>{l}</span>;
          })}
        </div>
      </div>
      {tagline && <Line text={tagline} at={tagAt ?? at + 26} size={size * 0.34} weight={500} color={C.muted} />}
    </div>
  );
};

/** A card in the app's style: translucent panel, hairline border. */
export const Panel: React.FC<{ style?: React.CSSProperties; children: React.ReactNode }> = ({ style, children }) => (
  <div style={{ background: 'rgba(29,21,48,0.86)', border: '1.5px solid rgba(255,255,255,0.1)', borderRadius: 24, boxShadow: '0 40px 120px rgba(5,3,10,0.7)', backdropFilter: 'blur(8px)', ...style }}>{children}</div>
);

/** Enter/exit wrapper (blur + small scale), in frames relative to the scene. */
export const Fade: React.FC<{ dur: number; children: React.ReactNode; inF?: number; outF?: number }> = ({ dur, children, inF = 12, outF = 10 }) => {
  const f = useCurrentFrame();
  const v = Math.min(ease(f, 0, inF), ease(f, dur - outF, dur, 1, 0, Easing.in(Easing.cubic)));
  return <AbsoluteFill style={{ opacity: v, filter: v < 1 ? `blur(${(1 - v) * 12}px)` : undefined }}>{children}</AbsoluteFill>;
};

export const mono: React.CSSProperties = { fontFamily: F.mono };
export { C, F, GRAD, ease, inOut, outCubic };
