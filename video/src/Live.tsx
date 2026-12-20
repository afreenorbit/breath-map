import React from 'react';
import { AbsoluteFill, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion';
import data from './live-data.json';
import { C, F, ease, inOut } from './theme';
import { SING, TAKE_T0 } from './timeline';

type Pt = [number, number, number, number]; // t, chest, belly, air
const curve = data.curve as Pt[];
const rms = data.rms as [number, number][];
const T0 = TAKE_T0; // seconds into the take where the shot starts
const SPEED = 1; // real time: video, traces and her voice stay in sync
const WIN = 10; // seconds visible in the chart

const CW = 1000, CH = 430;

export const LiveScene: React.FC<{ dur: number }> = ({ dur: d }) => {
  const f = useCurrentFrame();
  const t = T0 + f / 30 * SPEED; // take time now
  const t0 = Math.max(0, t - WIN);
  const x = (tt: number) => ((tt - t0) / WIN) * CW;
  const seen = curve.filter((p) => p[0] >= t0 && p[0] <= t);
  const line = (k: 1 | 2, mid: number, amp: number) => seen.map((p) => `${x(p[0]).toFixed(1)},${(mid - p[k] * amp).toFixed(1)}`).join(' ');
  const inh = data.inhales.filter((i) => i.peak <= t);
  const ranOut = data.phrases.filter((p) => p.ranOut && p.end <= t);
  const sec = Math.floor(t);

  // camera: two cards on a tilted plane, slow push
  const enter = ease(f, 0, 24, 0, 1, inOut);
  const push = ease(f, 0, d, 0, 1, inOut);
  const rotY = -14 + push * 10;
  const rotX = 6 - push * 4;
  const scale = 0.9 + push * 0.1;

  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ perspective: 2200, perspectiveOrigin: '50% 45%' }}>
        <div style={{ position: 'absolute', left: 160, top: 120, width: 1600, height: 760, transformStyle: 'preserve-3d', transform: `translateY(${(1 - enter) * 80}px) rotateY(${rotY}deg) rotateX(${rotX}deg) scale(${scale})`, opacity: enter }}>
          {/* webcam card */}
          <div style={{ position: 'absolute', left: 0, top: 30, width: 520, height: 700, borderRadius: 22, overflow: 'hidden', border: `1px solid ${C.line}`, boxShadow: '0 40px 90px -30px rgba(0,0,0,0.75)', background: '#000' }}>
            <OffthreadVideo src={staticFile('shots/singer.mp4')} startFrom={Math.round(T0 * 30)} playbackRate={SPEED} muted style={{ width: 520, height: 924, objectFit: 'cover', marginTop: -110 }} />
            <div style={{ position: 'absolute', left: 18, top: 18, display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px', borderRadius: 999, background: 'rgba(20,15,31,0.75)', fontFamily: F.mono, fontSize: 18, color: C.text }}>
              <span style={{ width: 12, height: 12, borderRadius: '50%', background: C.red, opacity: Math.floor(f / 15) % 2 ? 0.35 : 1 }} />REC 0:{String(sec).padStart(2, '0')}
            </div>
            {/* body-tracking hint: two soft zones (chest / belly), pulse with the real signal */}
            {(() => {
              const now = seen[seen.length - 1] ?? [0, 0, 0, 0];
              return (
                <>
                  <div style={{ position: 'absolute', left: 150, top: 470, width: 220, height: 90, borderRadius: 60, border: `2px solid ${C.chest}`, opacity: 0.35 + Math.min(0.5, Math.abs(now[1]) * 1.6), boxShadow: `0 0 30px ${C.chest}` }} />
                  <div style={{ position: 'absolute', left: 160, top: 590, width: 200, height: 80, borderRadius: 60, border: `2px solid ${C.belly}`, opacity: 0.35 + Math.min(0.5, Math.abs(now[2]) * 0.8), boxShadow: `0 0 30px ${C.belly}` }} />
                </>
              );
            })()}
          </div>
          {/* live chart card */}
          <div style={{ position: 'absolute', left: 560, top: 30, width: 1040, height: 700, borderRadius: 22, border: `1px solid ${C.line}`, background: 'linear-gradient(160deg, rgba(40,30,62,0.96), rgba(24,18,38,0.96))', boxShadow: '0 40px 90px -30px rgba(0,0,0,0.75)', padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 26, fontFamily: F.sans, fontSize: 22, color: C.muted }}>
              {[['chest', C.chest], ['belly', C.belly], ['voice', C.gold]].map(([k, c]) => (
                <span key={k} style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ width: 12, height: 12, borderRadius: '50%', background: c }} />{k}</span>
              ))}
              <span style={{ marginLeft: 'auto', fontFamily: F.mono, fontSize: 16, letterSpacing: '0.14em', color: C.gold }}>PRESAGE SMARTSPECTRA · LIVE</span>
            </div>
            <svg width={CW} height={CH} style={{ marginTop: 20, overflow: 'visible' }}>
              {[0.25, 0.5, 0.75].map((g) => <line key={g} x1={0} x2={CW} y1={CH * g} y2={CH * g} stroke="rgba(255,255,255,0.06)" />)}
              {/* voice bars */}
              {rms.filter((r) => r[0] >= t0 && r[0] <= t).map((r, i) => (
                <rect key={i} x={x(r[0])} y={CH - Math.min(1, r[1] / 0.11) * 110} width={3} height={Math.min(1, r[1] / 0.11) * 110} fill={C.gold} opacity={0.55} />
              ))}
              {/* ran-out zones */}
              {ranOut.map((p, i) => (
                <g key={i}>
                  <rect x={x(p.end) - 26} y={0} width={36} height={CH} fill={C.red} opacity={0.12} />
                  <text x={x(p.end) - 8} y={26} fill={C.red} fontFamily="JetBrains Mono" fontSize={16} textAnchor="middle">ran out</text>
                </g>
              ))}
              <polyline points={line(1, 120, 260)} fill="none" stroke={C.chest} strokeWidth={4} strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 8px ${C.chest})` }} />
              <polyline points={line(2, 230, 150)} fill="none" stroke={C.belly} strokeWidth={4} strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 8px ${C.belly})` }} />
              {/* inhale markers */}
              {inh.filter((i) => i.peak >= t0).map((i, k) => {
                const age = (t - i.peak) * 30 / SPEED;
                const p = Math.min(1, age / 12);
                return (
                  <g key={k} transform={`translate(${x(i.peak)}, ${CH - 140})`} opacity={p}>
                    <circle r={7 + (1 - p) * 10} fill={i.chestShare > 0.5 ? C.chest : C.belly} />
                    <text y={-18} fill={C.text} fontFamily="Inter Variable" fontSize={16} textAnchor="middle">breath</text>
                  </g>
                );
              })}
              {/* playhead */}
              <line x1={x(t)} x2={x(t)} y1={0} y2={CH} stroke="rgba(255,255,255,0.35)" strokeWidth={2} />
            </svg>
            <div style={{ display: 'flex', gap: 18, marginTop: 26 }}>
              {[
                ['breaths', String(inh.length), C.text],
                ['last breath', inh.length ? (inh[inh.length - 1].chestShare > 0.5 ? 'chest' : 'belly') : '–', inh.length && inh[inh.length - 1].chestShare > 0.5 ? C.chest : C.belly],
                ['ran out', String(ranOut.length), ranOut.length ? C.red : C.text],
              ].map(([k, v, c]) => (
                <div key={k} style={{ flex: 1, padding: '16px 20px', borderRadius: 16, background: C.panel, border: `1px solid ${C.line}` }}>
                  <div style={{ fontFamily: F.display, fontSize: 52, fontWeight: 600, color: c, lineHeight: 1 }}>{v}</div>
                  <div style={{ fontFamily: F.sans, fontSize: 18, color: C.muted, marginTop: 6 }}>{k}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </AbsoluteFill>
      {/* dataset tag (top) and the "listen" moment while only she is heard */}
      <div style={{ position: 'absolute', top: 54, left: 0, right: 0, textAlign: 'center', fontFamily: F.mono, fontSize: 20, letterSpacing: '0.16em', color: C.gold, opacity: ease(f, 10, 24) }}>
        URSING DATASET · REAL SINGER · SUNG LIVE INTO THE APP
      </div>
      {(() => {
        const o = ease(f, SING.from, SING.from + 10) * ease(f, SING.to - 10, SING.to, 1, 0);
        const bars = [0, 1, 2, 3, 4];
        return (
          <div style={{ position: 'absolute', top: 96, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: o }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 22px', borderRadius: 999, background: 'rgba(245,194,107,0.12)', border: `1px solid rgba(245,194,107,0.35)`, fontFamily: F.sans, fontSize: 22, color: C.text }}>
              <span style={{ display: 'flex', gap: 4, alignItems: 'center', height: 22 }}>
                {bars.map((b) => <span key={b} style={{ width: 4, borderRadius: 2, background: C.gold, height: 6 + Math.abs(Math.sin(f / 4 + b * 1.3)) * 16 }} />)}
              </span>
              Listen: her real voice, breaths drawn as she sings
            </div>
          </div>
        );
      })()}
    </AbsoluteFill>
  );
};
