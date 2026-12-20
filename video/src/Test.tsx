import React from 'react';
import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion';
import data from './test-data.json';
import { C, F, GRAD, ease, inOut } from './theme';
import { SHOTS } from './timeline';

const W = 1640, H = 300, MID = 150;
const dur = data.duration;
const x = (t: number) => (t / dur) * W;
const rms = data.rms as [number, number][];
const gaps = data.gaps as [number, number][];
const inh = [...((data as { inhales?: typeof data.camera }).inhales ?? data.camera)].sort((a, b) => a.t - b.t);

/** Breaths Presage found vs. silent gaps in the singer's isolated vocal track (URSing, 60 s). Scored by the app's evaluate(). */
export const TestScene: React.FC = () => {
  const f = useCurrentFrame();
  const d = SHOTS.test.dur;
  const draw = ease(f, 8, 80, 0, 1, inOut); // waveform sweeps in
  const gapsIn = ease(f, 60, 84);
  const dropAt = (i: number) => 92 + i * 11; // breaths land one by one
  const landed = inh.filter((_, i) => f >= dropAt(i) + 4);
  const hits = landed.filter((i) => i.inGap).length;
  const caught = gaps.filter((g) => landed.some((i) => i.t >= g[0] - 0.3 && i.t <= g[1] + 0.3)).length;
  const note = ease(f, 250, 266);
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 140, top: 92, opacity: ease(f, 2, 16), transform: `translateY(${(1 - ease(f, 2, 16)) * 20}px)` }}>
        <div style={{ fontFamily: F.mono, fontSize: 20, letterSpacing: '0.16em', color: C.gold }}>THE TEST · URSING DATASET · 60 S</div>
        <div style={{ fontFamily: F.display, fontSize: 64, fontWeight: 600, letterSpacing: '-0.02em', color: C.text, marginTop: 10 }}>
          Breaths it found vs. her <span style={{ fontStyle: 'italic', fontWeight: 400, background: GRAD, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>isolated vocal track</span>
        </div>
      </div>
      <svg style={{ position: 'absolute', left: 140, top: 300, overflow: 'visible' }} width={W} height={H + 40}>
        <defs><clipPath id="sweep"><rect x={0} y={-60} width={W * draw} height={H + 120} /></clipPath></defs>
        {/* silent gaps, where a singer can breathe */}
        {gaps.map(([s, e], i) => <rect key={i} x={x(s)} y={0} width={Math.max(3, x(e) - x(s))} height={H} fill={C.belly} opacity={0.1 * gapsIn} rx={6} />)}
        <g clipPath="url(#sweep)">
          {rms.map(([t, v], i) => {
            const h = Math.min(1, v / 0.2) * (MID - 12);
            return <rect key={i} x={x(t)} y={MID - h} width={2.2} height={h * 2} fill={C.gold} opacity={0.55} />;
          })}
        </g>
        {/* breaths, landing one by one */}
        {inh.map((b, i) => {
          const p = ease(f, dropAt(i), dropAt(i) + 12, 0, 1, Easing.bezier(0.2, 0.9, 0.3, 1));
          if (p <= 0) return null;
          const col = b.inGap ? C.belly : C.red;
          return (
            <g key={i} transform={`translate(${x(b.t)}, 0)`} opacity={p}>
              <line x1={0} x2={0} y1={-24 + (1 - p) * -40} y2={H} stroke={col} strokeWidth={2.5} strokeDasharray="5 5" />
              <circle cy={-30 + (1 - p) * -40} r={13} fill={col} style={{ filter: `drop-shadow(0 0 10px ${col})` }} />
              <text y={-24 + (1 - p) * -40} textAnchor="middle" fontSize={16} fontWeight={700} fill="#140f1f" fontFamily="Inter Variable">{b.inGap ? '✓' : '✕'}</text>
            </g>
          );
        })}
        {[0, 15, 30, 45, 60].map((s) => <text key={s} x={x(s)} y={H + 30} fill={C.faint} fontSize={16} fontFamily="JetBrains Mono" textAnchor="middle">{s}s</text>)}
      </svg>
      {/* legend */}
      <div style={{ position: 'absolute', left: 140, top: 660, display: 'flex', gap: 30, fontFamily: F.sans, fontSize: 20, color: C.muted, opacity: gapsIn }}>
        <span><span style={{ color: C.gold }}>▮</span> her voice</span>
        <span><span style={{ color: C.belly }}>▮</span> silent gap</span>
        <span><span style={{ color: C.belly }}>●</span> breath in a gap</span>
        <span><span style={{ color: C.red }}>●</span> breath while singing</span>
      </div>
      {/* results */}
      <div style={{ position: 'absolute', left: 140, right: 140, top: 720, display: 'flex', gap: 22 }}>
        {[
          { k: 'breaths found', v: `${landed.length}`, at: 92 },
          { k: 'started in a silent gap', v: `${hits} of ${landed.length || 10}`, at: 120, big: true },
          { k: 'silent gaps with a breath', v: `${caught} of ${gaps.length}`, at: 200 },
        ].map((c) => {
          const p = ease(f, c.at, c.at + 14);
          return (
            <div key={c.k} style={{ flex: c.big ? 1.4 : 1, padding: '18px 24px', borderRadius: 18, background: c.big ? 'rgba(61,219,180,0.1)' : C.panel, border: `1px solid ${c.big ? 'rgba(61,219,180,0.35)' : C.line}`, opacity: p, transform: `translateY(${(1 - p) * 20}px)` }}>
              <div style={{ fontFamily: F.display, fontSize: c.big ? 64 : 52, fontWeight: 600, lineHeight: 1, color: c.big ? C.belly : C.text }}>{c.v}</div>
              <div style={{ fontFamily: F.sans, fontSize: 20, color: C.muted, marginTop: 8 }}>{c.k}</div>
            </div>
          );
        })}
      </div>
      <div style={{ position: 'absolute', left: 140, top: 880, fontFamily: F.sans, fontSize: 24, color: C.text, opacity: note, transform: `translateY(${(1 - note) * 14}px)` }}>
        <span style={{ color: C.chest }}>Honest limit:</span> short catch breaths barely move the chest, so some gaps go unseen.
        <div style={{ fontFamily: F.mono, fontSize: 15, letterSpacing: '0.12em', color: C.faint, marginTop: 10 }}>PRESAGE SMARTSPECTRA 3.5.0 · URSING (ZENODO 10.5281/ZENODO.6404999, CC BY 4.0) · SCORED BY THE APP'S CLIP CHECK</div>
      </div>
    </AbsoluteFill>
  );
};
