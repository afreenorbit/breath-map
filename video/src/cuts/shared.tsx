// Pieces both challenge cuts share: subtitles, the singer's webcam, live breathing traces, the lyric sheet, code cards, the live coach card.
import React from 'react';
import { AbsoluteFill, Easing, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion';
import live from '../live-data.json';
import { C, ease, F, GRAD, land, mono, Panel } from './kit';
import type { TLine } from './timeline';

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** Renders `*em*` spans as Fraunces italic with the brand gradient. */
export const Rich: React.FC<{ text: string; solid?: boolean }> = ({ text, solid }) => (
  <>
    {text.split(/(\*[^*]+\*)/).filter(Boolean).map((p, i) => p.startsWith('*')
      ? <span key={i} style={solid
        ? { fontFamily: F.display, fontStyle: 'italic', fontWeight: 600, color: C.gold, padding: '0 0.06em' }
        : { fontFamily: F.display, fontStyle: 'italic', fontWeight: 500, background: GRAD, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', padding: '0 0.08em', textShadow: 'none' }}>{p.slice(1, -1)}</span>
      : <span key={i}>{p}</span>)}
  </>
);

/** Subtitles: one caption per voice line, shown while it is spoken. */
export const Subtitles: React.FC<{ lines: TLine[]; hide?: (f: number) => boolean }> = ({ lines, hide }) => {
  const f = useCurrentFrame();
  if (hide?.(f)) return null;
  const shown = lines.filter((l) => l.cap);
  const i = shown.findIndex((l, k) => f >= l.from - 3 && f < Math.min(l.from + l.dur + 10, shown[k + 1]?.from ?? 1e9) - 2);
  if (i < 0) return null;
  const l = shown[i];
  const end = Math.min(l.from + l.dur + 10, shown[i + 1]?.from ?? 1e9) - 2;
  const o = Math.min(ease(f, l.from - 3, l.from + 6), ease(f, end - 6, end, 1, 0));
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, bottom: 64, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ maxWidth: 1560, textAlign: 'center', fontFamily: F.sans, fontWeight: 600, fontSize: 44, lineHeight: 1.22, letterSpacing: '-0.01em', color: C.text, opacity: o, transform: `translateY(${(1 - o) * 10}px)`, textShadow: '0 4px 28px rgba(8,5,14,0.95), 0 0 2px rgba(8,5,14,0.9)' }}>
        <Rich text={l.cap} solid />
      </div>
    </div>
  );
};
/** Darkens the bottom of the frame so subtitles always read. */
export const CapScrim: React.FC = () => (
  <AbsoluteFill style={{ pointerEvents: 'none', background: 'linear-gradient(180deg, transparent 72%, rgba(20,15,31,0.82) 88%, rgba(20,15,31,0.95) 100%)' }} />
);

/** A shot inside a scene: [from, to) in scene frames, with a soft crossfade at both ends. */
export const Shot: React.FC<{ from: number; to: number; children: React.ReactNode; fadeIn?: number; fadeOut?: number }> = ({ from, to, children, fadeIn = 10, fadeOut = 10 }) => (
  <Sequence from={from} durationInFrames={Math.max(1, to - from)} layout="none">
    <ShotFade dur={to - from} fi={fadeIn} fo={fadeOut}>{children}</ShotFade>
  </Sequence>
);
const ShotFade: React.FC<{ dur: number; fi: number; fo: number; children: React.ReactNode }> = ({ dur, fi, fo, children }) => {
  const f = useCurrentFrame();
  const v = Math.min(fi ? ease(f, 0, fi) : 1, fo ? ease(f, dur - fo, dur, 1, 0, Easing.in(Easing.cubic)) : 1);
  return <AbsoluteFill style={{ opacity: v, filter: v < 1 ? `blur(${(1 - v) * 8}px)` : undefined }}>{children}</AbsoluteFill>;
};

/** Small mono label above something: "YOUR LAPTOP CAMERA". */
export const Label: React.FC<{ text: string; color?: string; style?: React.CSSProperties }> = ({ text, color = C.gold, style }) => (
  <div style={{ ...mono, fontSize: 19, letterSpacing: '0.14em', color, textTransform: 'uppercase', ...style }}>{text}</div>
);

// ---------------------------------------------------------------- singer webcam + traces (session 943f97e8, URSing ACGN)
type Pt = [number, number, number, number];
export const curve = live.curve as Pt[];
export const Webcam: React.FC<{ t0: number; w: number; h: number; rec?: boolean; zones?: number; dim?: number; chestHot?: number; style?: React.CSSProperties }> = ({ t0, w, h, rec, zones = 0, dim = 0, chestHot = 0, style }) => {
  const f = useCurrentFrame();
  const t = t0 + f / 30;
  const now = curve[Math.min(curve.length - 1, Math.max(0, Math.round(t * 10)))];
  const vh = (w * 1080) / 608;
  return (
    <div style={{ position: 'relative', width: w, height: h, borderRadius: 24, overflow: 'hidden', background: '#000', boxShadow: '0 0 0 1.5px rgba(255,255,255,0.12), 0 50px 120px rgba(5,3,10,0.75)', ...style }}>
      <OffthreadVideo src={staticFile('shots/singer.mp4')} startFrom={Math.round(t0 * 30)} muted style={{ width: w, height: vh, marginTop: -(vh - h) * 0.35, display: 'block', filter: dim ? `saturate(${1 - dim * 0.8}) brightness(${1 - dim * 0.55})` : undefined }} />
      {zones > 0 && (
        <>
          <div style={{ position: 'absolute', left: w * 0.22, top: h * 0.6, width: w * 0.56, height: h * 0.13, borderRadius: 999, border: `3px solid ${C.chest}`, opacity: zones * Math.max(chestHot, 0.45 + Math.min(0.5, Math.abs(now[1]) * 1.6)), boxShadow: `0 0 ${34 + chestHot * 30}px ${C.chest}, inset 0 0 24px ${C.chest}55` }} />
          <div style={{ position: 'absolute', left: w * 0.25, top: h * 0.78, width: w * 0.5, height: h * 0.12, borderRadius: 999, border: `3px solid ${C.belly}`, opacity: zones * (1 - chestHot * 0.6) * (0.45 + Math.min(0.5, Math.abs(now[2]) * 0.8)), boxShadow: `0 0 34px ${C.belly}, inset 0 0 24px ${C.belly}55` }} />
        </>
      )}
      {rec && (
        <div style={{ position: 'absolute', left: 18, top: 18, display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', borderRadius: 999, background: 'rgba(20,15,31,0.78)', ...mono, fontSize: 18, color: C.text }}>
          <span style={{ width: 12, height: 12, borderRadius: '50%', background: C.red, opacity: Math.floor(f / 15) % 2 ? 0.35 : 1 }} />REC 0:{String(Math.floor(t)).padStart(2, '0')}
        </div>
      )}
    </div>
  );
};
export const Traces: React.FC<{ t: number; w: number; h: number; win?: number; voice?: boolean }> = ({ t, w, h, win = 9, voice = true }) => {
  const t0 = Math.max(0, t - win);
  const x = (tt: number) => ((tt - t0) / win) * w;
  const seen = curve.filter((p) => p[0] >= t0 && p[0] <= t);
  const line = (k: 1 | 2, mid: number, amp: number) => seen.map((p) => `${x(p[0]).toFixed(1)},${(mid - p[k] * amp).toFixed(1)}`).join(' ');
  const rms = (live.rms as [number, number][]).filter((p) => p[0] >= t0 && p[0] <= t);
  const head = seen[seen.length - 1];
  return (
    <svg width={w} height={h} style={{ overflow: 'visible' }}>
      {voice && rms.map((p, i) => { const v = Math.min(1, Math.sqrt(p[1] / 0.02)); return <rect key={i} x={x(p[0])} y={h - v * h * 0.32} width={2.4} height={v * h * 0.32} fill={C.gold} opacity={0.4} />; })}
      <polyline points={line(1, h * 0.42, h * 0.5)} fill="none" stroke={C.chest} strokeWidth={4} strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 8px ${C.chest})` }} />
      <polyline points={line(2, h * 0.42, h * 0.3)} fill="none" stroke={C.belly} strokeWidth={4.5} strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 8px ${C.belly})` }} />
      {head && <circle cx={x(head[0])} cy={h * 0.42 - head[2] * h * 0.3} r={7} fill={C.belly} style={{ filter: `drop-shadow(0 0 10px ${C.belly})` }} />}
    </svg>
  );
};
/** Webcam + traces panel, the app's live page in miniature. */
export const LiveRig: React.FC<{ t0: number; x?: number; y?: number; scale?: number; zones?: number }> = ({ t0, x = 180, y = 150, scale = 1, zones = 1 }) => {
  const f = useCurrentFrame();
  const t = t0 + f / 30;
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: `scale(${scale})`, transformOrigin: '0 0', display: 'flex', gap: 40 }}>
      <div>
        <Label text="your laptop camera" style={{ marginBottom: 14 }} />
        <Webcam t0={t0} w={470} h={640} rec zones={zones} />
      </div>
      <div>
        <Label text="breathing, read from the video" color={C.belly} style={{ marginBottom: 14 }} />
        <Panel style={{ width: 1000, height: 640, padding: '28px 34px' }}>
          <div style={{ display: 'flex', gap: 28, fontFamily: F.sans, fontSize: 24, color: C.muted, alignItems: 'center' }}>
            {[['chest', C.chest], ['belly', C.belly], ['voice', C.gold]].map(([k, c]) => <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 10 }}><span style={{ width: 14, height: 14, borderRadius: 7, background: c }} />{k}</span>)}
            <span style={{ marginLeft: 'auto', ...mono, fontSize: 19, color: C.faint }}>{t.toFixed(1)} s</span>
          </div>
          <div style={{ marginTop: 50 }}><Traces t={t} w={930} h={460} /></div>
        </Panel>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- the lyric sheet with pencilled breath marks
const SHEET = [
  { words: ['Amazing', 'grace,', 'how', 'sweet', 'the', 'sound'], marks: [[5, 'keep']] },
  { words: ['That', 'saved', 'a', 'wretch', 'like', 'me'], marks: [[1, 'add'], [5, 'out']] },
  { words: ['I', 'once', 'was', 'lost,', 'but', 'now', 'am', 'found'], marks: [[3, 'keep']] },
] as const;
const MARK = { keep: C.belly, add: C.gold, out: C.red } as const;
export const LyricSheet: React.FC<{ markAt: number[]; width?: number; title?: string; legend?: boolean }> = ({ markAt, width = 1040, title = 'Amazing Grace · your lyric sheet', legend = true }) => {
  const f = useCurrentFrame();
  let k = 0;
  return (
    <div style={{ width, background: C.paper, borderRadius: 22, padding: '40px 52px 34px', boxShadow: '0 40px 120px rgba(5,3,10,0.7)' }}>
      <div style={{ ...mono, fontSize: 17, letterSpacing: '0.14em', color: '#8a7f99', marginBottom: 18, textTransform: 'uppercase' }}>{title}</div>
      {SHEET.map((ln, li) => (
        <div key={li} style={{ fontFamily: F.display, fontSize: 52, color: C.ink, lineHeight: 1.55, display: 'flex', flexWrap: 'wrap', columnGap: 18 }}>
          {ln.words.map((w, wi) => {
            const m = ln.marks.find((x) => x[0] === wi);
            const at = m ? markAt[k++] ?? 1e9 : 1e9;
            const p = m ? ease(f, at, at + 10, 0, 1, land) : 0;
            const col = m ? MARK[m[1]] : C.ink;
            return (
              <span key={wi} style={{ position: 'relative', textDecoration: m && m[1] === 'out' && p > 0.5 ? `underline wavy ${C.red}` : 'none', textUnderlineOffset: 10 }}>
                {w}
                {m && <span style={{ position: 'absolute', right: -24, top: -26, fontSize: 64, color: col, fontWeight: 800, transform: `scale(${p}) rotate(${(1 - p) * 30}deg)`, opacity: p }}>{m[1] === 'out' ? '×' : '’'}</span>}
              </span>
            );
          })}
        </div>
      ))}
      {legend && (
        <div style={{ display: 'flex', gap: 30, marginTop: 18, fontFamily: F.sans, fontSize: 20, color: '#6f6680', opacity: ease(f, (markAt[0] ?? 0) + 10, (markAt[0] ?? 0) + 24) }}>
          <span><b style={{ color: C.belly }}>’</b> breath to keep</span><span><b style={{ color: C.gold }}>’</b> breathe here instead</span><span><b style={{ color: C.red }}>×</b> ran out of air</span>
        </div>
      )}
    </div>
  );
};

// ---------------------------------------------------------------- code card (real code from the repo)
const KW = /\b(const|new|await|async|import|from|return|true|false|if)\b/g;
const colour = (line: string): React.ReactNode => {
  if (/^\s*\/\//.test(line)) return <span style={{ color: '#8e83a8' }}>{line}</span>;
  const parts: React.ReactNode[] = [];
  const re = /('[^']*'|`[^`]*`|\b\d[\d.]*\b|\b(?:const|new|await|async|import|from|return|true|false)\b|\b[A-Za-z_]\w*(?=\())/g;
  let last = 0, m: RegExpExecArray | null, i = 0;
  while ((m = re.exec(line))) {
    parts.push(line.slice(last, m.index));
    const tok = m[0];
    const col = /^['`]/.test(tok) ? C.gold : /^\d/.test(tok) ? C.chest : KW.test(tok) ? C.lilac : C.belly;
    KW.lastIndex = 0;
    parts.push(<span key={i++} style={{ color: col }}>{tok}</span>);
    last = m.index + tok.length;
  }
  parts.push(line.slice(last));
  return parts;
};
export const CodeCard: React.FC<{ file: string; code: string[]; at: number; cps?: number; width?: number; hl?: number[]; hlAt?: number }> = ({ file, code, at, cps = 1.6, width = 860, hl = [], hlAt = 1e9 }) => {
  const f = useCurrentFrame();
  let budget = Math.max(0, (f - at) * cps * 2.2);
  return (
    <Panel style={{ width, padding: '26px 30px 30px', background: 'rgba(16,11,26,0.94)' }}>
      <div style={{ display: 'flex', gap: 9, alignItems: 'center', marginBottom: 20 }}>
        {[C.red, C.gold, C.belly].map((c) => <span key={c} style={{ width: 13, height: 13, borderRadius: 7, background: c, opacity: 0.8 }} />)}
        <span style={{ marginLeft: 14, ...mono, fontSize: 18, color: C.faint }}>{file}</span>
      </div>
      {code.map((ln, i) => {
        const n = Math.max(0, Math.min(ln.length, Math.floor(budget)));
        budget -= ln.length + 6;
        const lit = hl.includes(i) ? ease(f, hlAt, hlAt + 10) : 0;
        return (
          <div key={i} style={{ ...mono, fontSize: 24, lineHeight: '38px', whiteSpace: 'pre', color: C.text, minHeight: 38, borderRadius: 6, padding: '0 8px', margin: '0 -8px', background: `rgba(61,219,180,${0.12 * lit})`, boxShadow: lit ? `inset 3px 0 0 ${C.belly}` : 'none' }}>
            {colour(ln.slice(0, n))}
          </div>
        );
      })}
    </Panel>
  );
};

/** Big number tile. */
export const Stat: React.FC<{ value: React.ReactNode; label: string; color?: string; at: number; width?: number }> = ({ value, label, color = C.belly, at, width = 420 }) => {
  const f = useCurrentFrame();
  const p = ease(f, at, at + 14, 0, 1, land);
  return (
    <Panel style={{ width, padding: '28px 34px', opacity: p, transform: `translateY(${(1 - p) * 40}px)` }}>
      <div style={{ fontFamily: F.display, fontWeight: 600, fontSize: 78, color, lineHeight: 1 }}>{value}</div>
      <div style={{ fontFamily: F.sans, fontSize: 25, color: C.muted, marginTop: 12 }}>{label}</div>
    </Panel>
  );
};

/** Grows a number from 0 with tabular figures. */
export const Grow: React.FC<{ to: number; at: number; dur?: number; fmt?: (n: number) => string }> = ({ to, at, dur = 24, fmt = (n) => Math.round(n).toLocaleString('en-US') }) => {
  const f = useCurrentFrame();
  return <span style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(interpolate(f, [at, at + dur], [0, to], { ...clamp, easing: Easing.out(Easing.cubic) }))}</span>;
};
