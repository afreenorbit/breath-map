// Presage SmartSpectra cut. The problem -> what Breath Map is -> Presage under it -> live coaching -> proof on real singers -> privacy -> game + report.
// Timed from script.json + vo.json (the measured voice lines); music: "Warm" (Pixabay licence), its closing section spliced in on a beat.
import React from 'react';
import { AbsoluteFill, Audio, Easing, Freeze, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { Backdrop, useFonts } from '../../theme';
import { C, Count, ease, F, Fade, Flash, inOut, Kicker, land, Logo, mono, Panel, Ring, Screen, Stamp } from '../kit';
import { CapScrim, CodeCard, Label, LyricSheet, Shot, Subtitles, Traces, Webcam } from '../shared';
import { build, FPS, type TScene } from '../timeline';
import acc from './accuracy.json';
import replay from './live-replay.json';
import own from './own-take.json';
import script from './script.json';
import vo from './vo.json';

const TL = build(script as never, vo as Record<string, number>);
export const PRESAGE_TOTAL = TL.total;
type P = { sc: TScene };
const at = (sc: TScene, id: string, k = 0) => sc.lines[id].rel + Math.round(sc.lines[id].dur * k);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const PO = acc.pooled;
const S = TL.byId;
const CATCH_REL = S.live.lines.p09.rel - 8; // the real low-air cue (take 13.0 s) lands just before "It caught her..."
const LIVE_T0 = 13.0 - CATCH_REL / FPS;
const ME_T0 = 1.0; // seconds into public/rec/own-game-crop.mp4: a new round starts, 0 -> 3 breaths

// ---------------------------------------------------------------- 1 · the problem
const LYRIC = 'and I hold on to this note until the very end'.split(' ');
const Problem: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const p1 = at(sc, 'p01'), p2 = at(sc, 'p02'), p3 = at(sc, 'p03');
  const air = interpolate(f, [p1, at(sc, 'p01', 0.95)], [0.9, 0.04], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.quad) });
  const reach = interpolate(f, [p1, at(sc, 'p01', 0.95)], [0, LYRIC.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const hot = ease(f, p2 + 20, p2 + 34);
  const late = ease(f, at(sc, 'p02', 0.62), at(sc, 'p02', 0.62) + 12, 0, 1, land);
  const alone = ease(f, p3 - 6, p3 + 20);
  const blind = ease(f, at(sc, 'p03', 0.5), at(sc, 'p03', 0.5) + 16);
  return (
    <AbsoluteFill>
      <Kicker text="THE PROBLEM" at={4} color={C.red} />
      <Shot from={0} to={p2 - 2} fadeIn={0}>
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ marginTop: -110, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0 22px', width: 1500, fontFamily: F.display, fontSize: 84, lineHeight: 1.3 }}>
            {LYRIC.map((w, i) => {
              const sung = reach > i;
              const dying = i >= LYRIC.length - 3 && sung;
              return <span key={i} style={{ color: dying ? C.red : sung ? C.text : C.faint, opacity: dying ? 0.55 + 0.45 * Math.abs(Math.sin(f / 3)) : 1, transform: dying ? `translateY(${Math.sin(f / 2 + i) * 2}px)` : undefined }}>{w}</span>;
            })}
          </div>
          <div style={{ position: 'absolute', top: 640, width: 900, display: 'grid', gridTemplateColumns: '130px 1fr 90px', gap: 20, alignItems: 'center', fontFamily: F.sans, fontSize: 26, color: C.muted }}>
            <span>air left</span>
            <div style={{ height: 22, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}><div style={{ width: `${air * 100}%`, height: '100%', borderRadius: 999, background: air < 0.2 ? C.red : C.belly }} /></div>
            <span style={{ ...mono, color: air < 0.2 ? C.red : C.text, textAlign: 'right' }}>{Math.round(air * 100)}%</span>
          </div>
        </AbsoluteFill>
      </Shot>
      <Shot from={p2 - 6} to={sc.dur}>
        <AbsoluteFill>
          <div style={{ position: 'absolute', left: 300, top: 150, filter: `brightness(${1 - blind * 0.7}) blur(${blind * 10}px)`, transform: `scale(${1 - alone * 0.06})`, transformOrigin: '50% 40%' }}>
            <Webcam t0={4.4} w={500} h={680} zones={1 - alone} chestHot={hot} />
          </div>
          <div style={{ position: 'absolute', left: 860, top: 250, opacity: 1 - alone }}>
            <Label text="what a voice teacher sees" color={C.gold} style={{ marginBottom: 22 }} />
            <Panel style={{ width: 720, padding: '26px 32px', opacity: hot, transform: `translateX(${(1 - hot) * 40}px)`, borderColor: `${C.chest}88` }}>
              <div style={{ fontFamily: F.display, fontSize: 52, color: C.chest }}>breathed too high</div>
              <div style={{ fontFamily: F.sans, fontSize: 26, color: C.muted, marginTop: 6 }}>shoulders and chest lift, the belly stays still</div>
            </Panel>
            <Panel style={{ width: 720, padding: '26px 32px', marginTop: 24, opacity: late, transform: `translateX(${(1 - late) * 40}px)`, borderColor: `${C.gold}88` }}>
              <div style={{ fontFamily: F.display, fontSize: 52, color: C.gold }}>breathed too late</div>
              <div style={{ fontFamily: F.sans, fontSize: 26, color: C.muted, marginTop: 6 }}>a quick gasp just as the line starts</div>
            </Panel>
          </div>
          <div style={{ position: 'absolute', left: 860, top: 300, width: 760, opacity: alone }}>
            <div style={{ fontFamily: F.display, fontSize: 76, lineHeight: 1.12, color: C.text }}>Practising alone,<br /><span style={{ fontStyle: 'italic', color: C.gold }}>no one sees it.</span></div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, marginTop: 34, opacity: blind }}>
              <svg width={64} height={64} viewBox="0 0 24 24" fill="none" stroke={C.muted} strokeWidth={1.6}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx={12} cy={12} r={3} /><path d="M3 3l18 18" stroke={C.red} strokeWidth={2} /></svg>
              <span style={{ fontFamily: F.sans, fontSize: 32, color: C.muted }}>you can't watch your own breathing</span>
            </div>
          </div>
        </AbsoluteFill>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 2 · what Breath Map is
const Product: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const p5 = at(sc, 'p05');
  const step = (k: number) => ease(f, at(sc, 'p05', k), at(sc, 'p05', k) + 16, 0, 1, land);
  const o = p5 - 6; // shot start
  return (
    <AbsoluteFill>
      <Shot from={0} to={p5 - 2} fadeIn={0}>
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ marginTop: -90 }}><Logo at={10} size={150} tagline="A breathing coach for singers" tagAt={28} /></div>
        </AbsoluteFill>
        <Flash at={10} peak={0.3} color={C.gold} />
      </Shot>
      <Shot from={o} to={sc.dur}>
        <AbsoluteFill>
          <Kicker text="HOW IT WORKS" at={0} color={C.gold} />
          {[0, 0.3, 0.58].map((k, i) => {
            const p = step(k);
            const lefts = [110, 690, 1270];
            return (
              <div key={i} style={{ position: 'absolute', left: lefts[i], top: 170, width: 540, opacity: p, transform: `translateY(${(1 - p) * 50}px)` }}>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, marginBottom: 18 }}>
                  <span style={{ fontFamily: F.display, fontSize: 64, color: C.gold }}>{i + 1}</span>
                  <span style={{ fontFamily: F.sans, fontSize: 32, fontWeight: 600, color: C.text }}>{['Sing to your camera', 'See how you breathe', 'Get breath marks'][i]}</span>
                </div>
                {i === 0 && <Webcam t0={14} w={540} h={560} rec />}
                {i === 1 && <Panel style={{ width: 540, height: 560, padding: '40px 20px' }}><Traces t={14 + (f - o) / 30} w={500} h={420} win={7} /></Panel>}
                {i === 2 && <div style={{ transform: 'scale(0.52)', transformOrigin: '0 0', width: 1040 }}><LyricSheet markAt={[0.62, 0.68, 0.74, 0.8].map((q) => at(sc, 'p05', q) - o)} /></div>}
              </div>
            );
          })}
        </AbsoluteFill>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 3 · built on Presage SmartSpectra
const CODE = [
  '// server/presage/live.ts',
  'const sdk = new SmartSpectraSDK({ apiKey,',
  '  requestedMetrics, enableTelemetry });',
  "sdk.on('metrics', (buf) => {",
  '  const d = readBreathing(messages, buf);',
  '  chest.push(...d.chest);  // upper trace',
  '  belly.push(...d.belly);  // lower trace',
  '});',
  'sdk.useCustomInput(); sdk.start();',
];
const LIVE_REC_T0 = 13.5; // seconds into public/rec/live.mp4: both traces are running
const PresageScene: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const p7 = at(sc, 'p07') - 6, dash = at(sc, 'p21') - 6;
  const chip = ease(f, 4, 20, 0, 1, land);
  const t = 2 + f / 30;
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 66, display: 'flex', justifyContent: 'center', opacity: chip, transform: `translateY(${(1 - chip) * -20}px)` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 30px', borderRadius: 999, background: 'rgba(61,219,180,0.1)', border: `1.5px solid ${C.belly}88`, fontFamily: F.sans, fontSize: 30, color: C.text }}>
          <span style={{ width: 14, height: 14, borderRadius: 7, background: C.belly, boxShadow: `0 0 14px ${C.belly}` }} />built on <b>Presage SmartSpectra</b>
        </div>
      </div>
      <Shot from={0} to={p7 + 8} fadeIn={0}>
        <AbsoluteFill>
          <Screen src="rec/live.mp4" video={{ startFrom: LIVE_REC_T0 * FPS }} w={1920} h={1080} glow={C.belly} cy={500}
            keys={[{ f: 0, x: 960, y: 400, z: 1.25, rx: 6, ry: -7 }, { f: 70, x: 960, y: 395, z: 1.4, rx: 2, ry: -3 }, { f: p7, x: 1235, y: 360, z: 2.3, rx: 0, ry: 0 }]} />
          <div style={{ position: 'absolute', left: 0, right: 0, top: 812, display: 'flex', justifyContent: 'center', opacity: ease(f, 20, 40) }}>
            <span style={{ padding: '8px 22px', borderRadius: 999, background: 'rgba(16,11,26,0.92)', border: '1px solid rgba(255,255,255,0.14)', ...mono, fontSize: 18, color: C.muted }}>the real app, screen recorded · singer: URSing ACGN, CC BY 4.0</span>
          </div>
        </AbsoluteFill>
      </Shot>
      <Shot from={p7} to={dash + 8}>
        <AbsoluteFill>
          <div style={{ position: 'absolute', left: 110, top: 200 }}><CodeCard file="server/presage/live.ts" code={CODE} at={4} cps={2.2} width={860} hl={[5, 6]} hlAt={70} /></div>
          <div style={{ position: 'absolute', left: 1030, top: 200 }}>
            <Label text="what comes back" color={C.belly} style={{ marginBottom: 14 }} />
            <Panel style={{ width: 780, height: 420, padding: '30px 30px' }}><Traces t={t} w={720} h={340} voice={false} win={7} /></Panel>
            <div style={{ display: 'flex', gap: 22, marginTop: 34 }}>
              <Stamp text="no straps" at={14} size={44} rot={-5} color={C.belly} />
              <Stamp text="no sensors" at={32} size={44} rot={4} color={C.belly} />
            </div>
          </div>
        </AbsoluteFill>
      </Shot>
      {/* the project's own Presage developer portal (the key is masked by the portal) */}
      <Shot from={dash} to={sc.dur}>
        <Screen src="shots/presage-dashboard.jpg" w={1530} h={590} glow={C.belly} cy={490}
          keys={[{ f: 0, x: 765, y: 295, z: 1.05, rx: 5, ry: -7 }, { f: sc.dur - dash, x: 860, y: 280, z: 1.25, rx: 1, ry: -2 }]}>
          <Ring x={661} y={254} w={777} h={37} at={26} color={C.chest} />
        </Screen>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 3b · the maker breathing, live: a screen recording of Low and slow, in real time, face blurred
const Me: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill>
      <Kicker text="LOW AND SLOW · A GAME YOU PLAY BY BREATHING" at={2} color={C.belly} />
      <Screen src="rec/own-game-crop.mp4" video={{ startFrom: ME_T0 * FPS }} w={1140} h={436} glow={C.belly} cy={490}
        keys={[{ f: 0, x: 570, y: 218, z: 1.42, rx: 5, ry: -6 }, { f: 40, x: 570, y: 218, z: 1.55, rx: 0, ry: 0 }, { f: sc.dur, x: 570, y: 218, z: 1.6, rx: 0, ry: 0 }]} />
      <div style={{ position: 'absolute', right: 70, top: 72, ...mono, fontSize: 18, color: C.muted, textAlign: 'right', opacity: ease(f, 14, 28) }}>real screen recording, real time · face blurred for privacy</div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 4 · live coaching (the real replay of this take through the app's live coach)
type Rep = { t: number; air: number | null; streak: number; n: number; breaths: [number, number, number][]; cue: [string, string] | null; fresh: boolean };
const REP = replay as Rep[];
const DOT: Record<string, string> = { low_air: C.red, belly: C.chest, good: C.belly, long_phrase: C.gold };
const beadColor = (b: number) => (b >= 0.55 ? C.belly : b < 0.4 ? C.chest : C.gold);
const CoachCard: React.FC<{ t: number }> = ({ t }) => {
  const r = REP[Math.min(REP.length - 1, Math.max(0, Math.round(t * 10)))];
  const a0 = REP[Math.max(0, Math.floor(t * 10))]?.air ?? 0, a1 = REP[Math.min(REP.length - 1, Math.ceil(t * 10))]?.air ?? 0;
  const air = r.air === null ? null : a0 + (a1 - a0) * ((t * 10) % 1);
  const low = r.cue?.[0] === 'low_air';
  const fresh = REP.filter((x) => x.fresh && x.cue && x.t <= t).pop();
  const since = fresh ? t - fresh.t : 99;
  const pulse = since < 1.2 ? 1 - since / 1.2 : 0;
  return (
    <Panel style={{ width: 900, padding: '32px 38px', borderColor: low ? `rgba(255,90,110,${0.35 + pulse * 0.5})` : 'rgba(255,255,255,0.1)', boxShadow: `0 40px 120px rgba(5,3,10,0.7), 0 0 ${80 * pulse}px ${low ? C.red : C.belly}55` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ ...mono, fontSize: 20, letterSpacing: '0.14em', color: C.gold }}>LIVE COACH · FROM YOUR BREATHING</div>
        {r.streak > 1 && <span style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 16px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', fontFamily: F.sans, fontSize: 20, color: C.text }}><span style={{ width: 12, height: 12, borderRadius: 6, background: C.belly }} />{r.streak} belly breaths in a row</span>}
      </div>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center', minHeight: 96, margin: '18px 0 20px', fontFamily: F.sans, fontSize: 32, lineHeight: 1.3, color: low ? '#ffb3bd' : r.cue?.[0] === 'good' ? '#b4f5e4' : C.text, transform: `scale(${1 + pulse * 0.03})`, transformOrigin: '0 50%' }}>
        <span style={{ flex: 'none', width: 18, height: 18, borderRadius: 9, background: r.cue ? DOT[r.cue[0]] : C.faint, boxShadow: r.cue ? `0 0 ${12 + pulse * 20}px ${DOT[r.cue[0]]}` : 'none' }} />
        {r.cue ? r.cue[1] : r.n ? 'Listening. Keep singing.' : 'Getting a read on your breathing…'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '120px 1fr 80px', gap: 18, alignItems: 'center', fontFamily: F.sans, fontSize: 22, color: C.faint }}>
        <span>air left</span>
        <div style={{ height: 16, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
          <div style={{ width: `${(air ?? 0) * 100}%`, height: '100%', borderRadius: 999, background: air !== null && air < 0.2 ? C.red : C.belly }} />
        </div>
        <span style={{ ...mono, textAlign: 'right', color: air !== null && air < 0.2 ? C.red : C.muted }}>{air === null ? '–' : `${Math.round(air * 100)}%`}</span>
        <span>breaths</span>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', minHeight: 40 }}>
          {r.breaths.map((b) => <span key={b[0]} style={{ display: 'inline-block', borderRadius: '50%', background: beadColor(b[1]), width: 16 + Math.min(1, b[2]) * 20, height: 16 + Math.min(1, b[2]) * 20, boxShadow: `0 0 14px ${beadColor(b[1])}66` }} />)}
        </div>
        <span style={{ ...mono, textAlign: 'right', color: C.muted }}>{r.n}</span>
      </div>
    </Panel>
  );
};
// Freeze on the catch (air 0, cue just fired) while "It caught her..." is spoken, then play on.
const HOLD_AT = CATCH_REL + 5, HOLD = 40;
const liveT = (f: number) => LIVE_T0 + (f < HOLD_AT ? f : f < HOLD_AT + HOLD ? HOLD_AT : f - HOLD) / FPS;
const Live: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const t = liveT(f);
  const enter = ease(f, 0, 18, 0, 1, land);
  const zoom = ease(f, CATCH_REL - 6, CATCH_REL + 10, 0, 1, inOut);
  const held = f >= HOLD_AT && f < HOLD_AT + HOLD;
  return (
    <AbsoluteFill>
      <Kicker text="LIVE COACHING · WHILE YOU SING" at={2} color={C.belly} />
      <div style={{ position: 'absolute', inset: 0, transform: `translateY(${zoom * 10}px) scale(${1 + zoom * 0.06})`, transformOrigin: '55% 35%' }}>
        <div style={{ position: 'absolute', left: 120, top: 150, opacity: enter, transform: `translateX(${(1 - enter) * -60}px)` }}>
          <Sequence durationInFrames={HOLD_AT + HOLD} layout="none"><Freeze frame={HOLD_AT} active={(fr) => fr >= HOLD_AT}><Webcam t0={LIVE_T0} w={540} h={700} rec zones={0.8} /></Freeze></Sequence>
          <Sequence from={HOLD_AT + HOLD} durationInFrames={Math.max(1, sc.dur - HOLD_AT - HOLD)} layout="none"><Webcam t0={liveT(HOLD_AT + HOLD)} w={540} h={700} rec zones={0.8} /></Sequence>
        </div>
        <div style={{ position: 'absolute', left: 720, top: 160, opacity: enter, transform: `translateX(${(1 - enter) * 60}px)` }}>
          <CoachCard t={t} />
          <Panel style={{ width: 900, marginTop: 26, padding: '22px 30px' }}><Traces t={t} w={840} h={180} win={8} /></Panel>
        </div>
      </div>
      <div style={{ position: 'absolute', right: 70, top: 72, ...mono, fontSize: 17, color: C.faint, textAlign: 'right', opacity: ease(f, 20, 40) * (held ? 0 : 1) }}>
        real Presage readings of this take, through the app's live coach · singer: URSing ACGN, CC BY 4.0
      </div>
      <div style={{ position: 'absolute', right: 70, top: 72, ...mono, fontSize: 20, letterSpacing: '0.14em', color: C.red, opacity: held ? 1 : 0 }}>❚❚ 13.0 s · AIR 0%</div>
      <Flash at={CATCH_REL} color={C.red} peak={0.26} dur={18} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 5 · proof
type Row = { song: string; env: number[]; gaps: number[][]; breaths: number[][] };
const ROWS = (acc.rows as Row[]).filter((r) => r.gaps.length >= 3).slice(0, 5);
const Strip: React.FC<{ r: Row; at: number; w: number; h: number }> = ({ r, at: a, w, h }) => {
  const f = useCurrentFrame();
  const x = (t: number) => (t / acc.win) * w;
  const draw = ease(f, a, a + 26, 0, 1, inOut);
  const n = Math.round(r.env.length * draw);
  const pts = r.env.slice(0, n).map((v, i) => `${x(i / 10).toFixed(1)},${(h / 2 - v * h * 0.42).toFixed(1)} `).join('') + r.env.slice(0, n).map((v, i) => `${x(i / 10).toFixed(1)},${(h / 2 + v * h * 0.42).toFixed(1)}`).reverse().join(' ');
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
      <div style={{ width: 90, ...mono, fontSize: 22, color: C.muted }}>{r.song}</div>
      <svg width={w} height={h} style={{ overflow: 'visible' }}>
        {r.gaps.map(([g0, g1], i) => <rect key={i} x={x(g0)} y={0} width={Math.max(3, x(g1) - x(g0))} height={h} rx={6} fill={C.belly} opacity={0.13 * ease(f, a + 18, a + 30)} />)}
        <polygon points={pts} fill={C.gold} opacity={0.55} />
        {r.breaths.map(([t, ok], i) => {
          const s = a + 26 + i * 3;
          const p = ease(f, s, s + 12, 0, 1, land);
          return <circle key={i} cx={x(t)} cy={h / 2 - (1 - p) * 60} r={9} fill={ok ? C.belly : C.red} opacity={p} style={{ filter: `drop-shadow(0 0 8px ${ok ? C.belly : C.red})` }} />;
        })}
      </svg>
    </div>
  );
};
const Bars: React.FC<{ title: string; a: [string, number, string]; b: [string, number, string]; ctl?: number; at: number }> = ({ title, a, b, ctl, at: t0 }) => {
  const f = useCurrentFrame();
  const H = 400;
  return (
    <Panel style={{ width: 700, padding: '32px 40px' }}>
      <div style={{ fontFamily: F.sans, fontSize: 28, color: C.text, fontWeight: 600 }}>{title}</div>
      <div style={{ position: 'relative', height: H, marginTop: 70, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 90 }}>
        {ctl !== undefined && <>
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: H * ctl, borderTop: `2px dashed ${C.faint}`, opacity: ease(f, t0 + 30, t0 + 40) }} />
          <div style={{ position: 'absolute', right: 0, bottom: H * ctl + 6, ...mono, fontSize: 17, color: C.faint, opacity: ease(f, t0 + 30, t0 + 40) }}>chance: {pct(ctl)}</div>
        </>}
        {[a, b].map(([k, v, col], i) => {
          const s = t0 + i * 16;
          const g = ease(f, s, s + 20, 0, v, land);
          return (
            <div key={k} style={{ width: 180, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ fontFamily: F.display, fontWeight: 600, fontSize: 64, color: col, opacity: ease(f, s + 6, s + 14) }}>{Math.round(g * 100)}%</div>
              <div style={{ width: 180, height: H * g, borderRadius: '14px 14px 4px 4px', background: col, opacity: 0.9 }} />
              <div style={{ fontFamily: F.sans, fontSize: 22, color: C.muted, marginTop: 14, textAlign: 'center', lineHeight: 1.25, height: 56 }}>{k}</div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
};
const OwnTake: React.FC<{ at: number }> = ({ at: t0 }) => {
  const f = useCurrentFrame();
  const W = 1500, H = 300, dur = own.dur;
  const x = (t: number) => (t / dur) * W;
  const draw = ease(f, t0, t0 + 50, 0, 1, inOut);
  const pts = (own.curve as { t: number; air: number }[]).filter((p) => p.t <= dur * draw).map((p) => `${x(p.t).toFixed(1)},${(H - p.air * H).toFixed(1)}`).join(' ');
  return (
    <div>
      <svg width={W} height={H + 30} style={{ overflow: 'visible' }}>
        {(own.phrases as number[][]).map(([a, b, out], i) => <rect key={i} x={x(a)} y={H + 14} width={Math.max(2, x(b) - x(a))} height={10} rx={5} fill={out ? C.red : 'rgba(255,255,255,0.18)'} opacity={x(a) <= W * draw ? 1 : 0} />)}
        <polyline points={pts} fill="none" stroke={C.belly} strokeWidth={4} strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 8px ${C.belly})` }} />
        {(own.inhales as number[][]).map(([t], i) => {
          const p = x(t) <= W * draw ? ease(f, t0 + (t / dur) * 50, t0 + (t / dur) * 50 + 8) : 0;
          return <circle key={i} cx={x(t)} cy={8} r={7} fill={C.gold} opacity={p} />;
        })}
        {(own.phrases as number[][]).filter((p) => p[2]).map(([, b], i) => {
          const p = x(b) <= W * draw ? ease(f, t0 + (b / dur) * 50, t0 + (b / dur) * 50 + 10, 0, 1, land) : 0;
          return <text key={i} x={x(b)} y={H - 20} textAnchor="middle" fontSize={44} fontWeight={800} fill={C.red} opacity={p} fontFamily="Inter Variable, sans-serif">×</text>;
        })}
      </svg>
      <div style={{ display: 'flex', gap: 34, marginTop: 20, ...mono, fontSize: 19, color: C.faint }}>
        <span><span style={{ color: C.gold }}>●</span> breath found</span><span><span style={{ color: C.belly }}>━</span> air left</span><span><span style={{ color: C.red }}>×</span> ran out of air</span><span style={{ marginLeft: 'auto' }}>{dur.toFixed(0)} s</span>
      </div>
    </div>
  );
};
const Proof: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const p15 = at(sc, 'p15') - 6, p16 = at(sc, 'p16') - 6, p17 = at(sc, 'p17') - 6;
  const songs = acc.songs as { song: string; prec: number }[];
  return (
    <AbsoluteFill>
      <Kicker text={`PROOF · ${PO.songs} REAL SINGERS`} at={2} color={C.belly} />
      <Shot from={0} to={p15 + 8} fadeIn={0}>
        <AbsoluteFill>
          <div style={{ position: 'absolute', left: 100, top: 170, display: 'flex', flexDirection: 'column', gap: 26 }}>
            {ROWS.map((r, i) => <Strip key={r.song} r={r} at={8 + i * 8} w={980} h={92} />)}
            <div style={{ display: 'flex', gap: 30, marginLeft: 114, ...mono, fontSize: 19, color: C.faint, opacity: ease(f, 30, 44) }}>
              <span><span style={{ color: C.gold }}>▮</span> their voice</span>
              <span><span style={{ color: C.belly }}>▮</span> silence: the only time to breathe</span>
              <span><span style={{ color: C.belly }}>●</span> breath found</span>
            </div>
          </div>
          <Panel style={{ position: 'absolute', right: 100, top: 190, width: 560, padding: '42px 46px', opacity: ease(f, 60, 74), transform: `translateY(${(1 - ease(f, 60, 78)) * 40}px)` }}>
            <div style={{ fontFamily: F.display, fontWeight: 600, fontSize: 168, lineHeight: 0.9, color: C.belly }}>
              <Count from={0} to={PO.fused.precision * 100} at={at(sc, 'p10', 0.4)} dur={40} />%
            </div>
            <div style={{ fontFamily: F.sans, fontSize: 30, color: C.text, marginTop: 18, lineHeight: 1.3 }}>of the breaths it finds land in a real silent gap</div>
            <div style={{ fontFamily: F.sans, fontSize: 22, color: C.faint, marginTop: 18 }}>{PO.fused.breaths} breaths · {PO.gaps} gaps</div>
          </Panel>
        </AbsoluteFill>
      </Shot>
      <Shot from={p15} to={p16 + 8}>
        <AbsoluteFill style={{ alignItems: 'center' }}>
          <div style={{ marginTop: 150, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 24, width: 4 * 220 + 3 * 24 }}>
            {songs.map((s, i) => {
              const p = ease(f - p15, 2 + i * 3, 16 + i * 3, 0, 1, land);
              return (
                <div key={s.song} style={{ position: 'relative', width: 220, height: 280, borderRadius: 18, overflow: 'hidden', opacity: p, transform: `translateY(${(1 - p) * 50}px)`, boxShadow: '0 30px 80px rgba(5,3,10,0.6), 0 0 0 1.5px rgba(255,255,255,0.1)' }}>
                  <OffthreadVideo src={staticFile(`ursing/${s.song}.mp4`)} muted style={{ width: 220, height: 280, objectFit: 'cover' }} />
                  <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, transparent 55%, rgba(20,15,31,0.9))' }} />
                  <div style={{ position: 'absolute', left: 14, bottom: 12, right: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <span style={{ ...mono, fontSize: 17, color: C.muted }}>{s.song}</span>
                    <span style={{ fontFamily: F.display, fontSize: 38, fontWeight: 600, color: s.prec >= 0.8 ? C.belly : C.gold }}>{pct(s.prec)}</span>
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ position: 'absolute', top: 786, display: 'flex', gap: 40, ...mono, fontSize: 22, color: C.muted, opacity: ease(f - p15, 40, 54) }}>
            <span><b style={{ color: C.text }}>{PO.seconds} s</b> of singing</span><span><b style={{ color: C.text }}>{PO.gaps}</b> silent gaps</span><span>checked in CI on <b style={{ color: C.text }}>every push</b></span><span style={{ color: C.faint }}>URSing · CC BY 4.0</span>
          </div>
        </AbsoluteFill>
      </Shot>
      <Shot from={p16} to={p17 + 8}>
        <AbsoluteFill>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 150, display: 'flex', justifyContent: 'center', gap: 50 }}>
            <Bars title="Breaths that land in a real gap" a={['camera alone', PO.camera.precision, C.faint]} b={['camera + microphone', PO.fused.precision, C.belly]} at={12} />
            <Bars title="Gaps where it finds the breath" a={['camera alone', PO.camera.recall, C.faint]} b={['camera + microphone', PO.fused.recall, C.belly]} ctl={PO.control.recall} at={40} />
          </div>
        </AbsoluteFill>
      </Shot>
      <Shot from={p17} to={sc.dur}>
        <AbsoluteFill>
          <div style={{ position: 'absolute', left: 210, top: 160 }}>
            <Label text="our own live take · sung into the app" color={C.gold} style={{ marginBottom: 30 }} />
            <div style={{ display: 'flex', gap: 60, marginBottom: 40 }}>
              {([[own.dur.toFixed(0) + ' s', 'sung live', C.text], [String(own.stats.breaths), 'breaths found', C.gold], [String(own.stats.ranOutCount), 'times out of air', C.red]] as const).map(([v, k, col], i) => {
                const p = ease(f - p17, 6 + i * 8, 20 + i * 8, 0, 1, land);
                return <div key={k} style={{ opacity: p, transform: `translateY(${(1 - p) * 30}px)` }}><div style={{ fontFamily: F.display, fontSize: 84, fontWeight: 600, color: col, lineHeight: 1 }}>{v}</div><div style={{ fontFamily: F.sans, fontSize: 26, color: C.muted, marginTop: 6 }}>{k}</div></div>;
              })}
            </div>
            <OwnTake at={20} />
          </div>
        </AbsoluteFill>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 6 · privacy
const Privacy: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const items: [string, string][] = [['Camera video', 'never saved'], ['Presage SDK', 'runs on this computer'], ['SDK telemetry', 'off']];
  return (
    <AbsoluteFill>
      <Kicker text="PRIVACY · YOUR CAMERA, YOUR CALL" at={2} color={C.belly} />
      <Screen src="shots/privacy2.png" w={1920} h={2509} glow={C.belly} cy={520}
        keys={[{ f: 0, x: 720, y: 600, z: 1.0, rx: 6, ry: -9 }, { f: sc.dur, x: 720, y: 620, z: 1.12, rx: 2, ry: -4 }]}>
        <Ring x={420} y={402} w={1100} h={52} at={10} color={C.belly} />
        <Ring x={420} y={652} w={1100} h={80} at={40} color={C.belly} />
      </Screen>
      <Panel style={{ position: 'absolute', left: 100, top: 220, width: 540, padding: '30px 34px', opacity: ease(f, 4, 14), background: 'rgba(22,16,36,0.96)' }}>
        {items.map(([k, v], i) => {
          const p = ease(f, 8 + i * 22, 22 + i * 22, 0, 1, land);
          return (
            <div key={k} style={{ display: 'flex', gap: 18, alignItems: 'center', padding: '16px 0', borderTop: i ? '1px solid rgba(255,255,255,0.08)' : 'none', opacity: p, transform: `translateX(${(1 - p) * -30}px)` }}>
              <svg width={34} height={34} viewBox="0 0 24 24"><path d="M6 11V8a6 6 0 0 1 12 0v3" fill="none" stroke={C.belly} strokeWidth={2.2} /><rect x={4} y={11} width={16} height={11} rx={3} fill={C.belly} /></svg>
              <div><div style={{ fontFamily: F.sans, fontSize: 22, color: C.muted }}>{k}</div><div style={{ fontFamily: F.display, fontSize: 36, color: C.text }}>{v}</div></div>
            </div>
          );
        })}
      </Panel>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 7 · report
const More: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const p13 = at(sc, 'p13') - 8;
  const half = Math.round((sc.dur - p13) * 0.55);
  return (
    <AbsoluteFill>
      <Shot from={p13} to={sc.dur} fadeIn={0}>
        <Kicker text="AFTER THE TAKE · YOUR LYRICS, PENCILLED IN" at={2} />
        <Screen src="shots/report-sample.png" w={1920} h={2916} glow={C.gold} cy={480}
          keys={[{ f: 0, x: 700, y: 1210, z: 1.2, rx: 6, ry: 12 }, { f: half, x: 700, y: 1250, z: 1.4, rx: 3, ry: 6 }, { f: sc.dur - p13, x: 1130, y: 2250, z: 1.15, rx: 4, ry: -6 }]}>
          <Ring x={392} y={950} w={612} h={530} at={12} color={C.gold} out={half} r={20} />
        </Screen>
        <div style={{ position: 'absolute', right: 80, top: 72, ...mono, fontSize: 17, color: C.faint, opacity: ease(f - p13, 10, 24) }}>sample report</div>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 8 · outro
const Outro: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const logoAt = at(sc, 'p14') - 16;
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ marginTop: -80 }}><Logo at={logoAt} size={150} tagline="See *every breath* you sing." tagAt={logoAt + 22} /></div>
      <div style={{ position: 'absolute', top: 760, display: 'flex', gap: 30, alignItems: 'center', fontFamily: F.sans, fontSize: 26, color: C.muted, opacity: ease(f, logoAt + 40, logoAt + 54) }}>
        <span>Breathing by <b style={{ color: C.text }}>Presage SmartSpectra</b></span><span style={{ color: C.faint }}>·</span><span>{PO.songs} singers, {pct(PO.fused.precision)} in a real gap</span>
      </div>
      <div style={{ position: 'absolute', top: 840, ...mono, fontSize: 24, color: C.faint, letterSpacing: '0.08em', opacity: ease(f, logoAt + 50, logoAt + 64) }}>github.com/afreenorbit/breath-map  ·  #presagechallenge</div>
      <Flash at={logoAt} peak={0.35} color={C.gold} />
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- audio
const SCENES: Record<string, React.FC<P>> = { problem: Problem, product: Product, presage: PresageScene, me: Me, live: Live, proof: Proof, privacy: Privacy, more: More, outro: Outro };
const A = (scene: string, id: string, k = 0) => S[scene].from + at(S[scene], id, k);
// Music: "Warm" (152 BPM, beat 0.3947 s, phase 0.15) plays from 0; late in the proof scene it crosses on a beat into the
// track's closing section (beat 276, 109.09 s), which then runs to the end of the video.
const T = 0.3947, PH = 0.15;
const TAIL_SEC = 130.8 - (PH + 276 * T); // the closing section's length: start it so the track ends with the video
export const SPLICE_V = Math.round((PH + Math.ceil((TL.total / FPS - TAIL_SEC - PH) / T) * T) * FPS); // on a beat
const TAIL_FROM = Math.round((PH + 276 * T) * FPS);
const OUTRO_LOGO = S.outro.from + at(S.outro, 'p14') - 16;
const SFX: { at: number; src: string; v: number; dur?: number }[] = [
  { at: A('problem', 'p01', 0.8), src: 'air-woosh-deep', v: 0.22 },
  { at: A('problem', 'p02') - 6, src: 'swoosh-slow', v: 0.2 },
  { at: A('problem', 'p02') + 20, src: 'switch-tap', v: 0.18, dur: 12 },
  { at: A('problem', 'p02', 0.62), src: 'switch-tap', v: 0.18, dur: 12 },
  { at: A('problem', 'p03', 0.5), src: 'glitch-static', v: 0.12, dur: 24 },
  { at: S.product.from + 10 - 6, src: 'bass-hit-futuristic', v: 0.3, dur: 70 },
  { at: S.product.from + 10, src: 'sparkle', v: 0.18, dur: 60 },
  ...[0, 0.3, 0.58].map((k) => ({ at: A('product', 'p05', k), src: 'swoosh-quick', v: 0.16 })),
  ...[0.62, 0.68, 0.74, 0.8].map((k) => ({ at: A('product', 'p05', k), src: 'pencil-write-short', v: 0.24, dur: 18 })),
  { at: S.presage.from - 24, src: 'riser-cine', v: 0.24, dur: 28 },
  { at: S.presage.from + 4, src: 'shimmer-sparkle-sweep', v: 0.22, dur: 60 },
  { at: A('presage', 'p07') - 6, src: 'typewriter-digital', v: 0.16, dur: 60 },
  { at: A('presage', 'p07') + 8, src: 'paper-staple', v: 0.24, dur: 20 },
  { at: A('presage', 'p07') + 26, src: 'paper-staple', v: 0.24, dur: 20 },
  { at: A('presage', 'p21') - 6, src: 'swoosh-slow', v: 0.2 },
  { at: A('presage', 'p21') + 20, src: 'switch-tap', v: 0.2, dur: 12 },
  { at: S.me.from, src: 'swoosh-slow', v: 0.2 },
  { at: S.me.from + 10, src: 'sparkle', v: 0.16, dur: 60 },
  { at: S.live.from, src: 'swoosh-slow', v: 0.2 },
  { at: S.live.from + CATCH_REL - 4, src: 'hit-fast-exciting', v: 0.28, dur: 36 },
  { at: S.proof.from, src: 'transition-tech', v: 0.2 },
  { at: S.proof.from + 8, src: 'data-scan', v: 0.14 },
  { at: A('proof', 'p15') - 6, src: 'swoosh-slow', v: 0.2 },
  { at: A('proof', 'p16') - 6, src: 'swoosh-slow', v: 0.2 },
  { at: A('proof', 'p16') + 6, src: 'switch-tap', v: 0.18, dur: 12 },
  { at: A('proof', 'p16') + 22, src: 'sparkle-touch', v: 0.22, dur: 40 },
  { at: A('proof', 'p17') - 6, src: 'swoosh-slow', v: 0.2 },
  { at: S.privacy.from, src: 'whoosh-fast', v: 0.18 },
  ...[0, 1, 2].map((i) => ({ at: S.privacy.from + 8 + i * 22, src: 'switch-click-quick', v: 0.18, dur: 10 })),
  { at: A('more', 'p13') - 8, src: 'swoosh-slow', v: 0.2 },
  { at: A('more', 'p13') + 4, src: 'pencil-write-short', v: 0.24, dur: 22 },
  { at: OUTRO_LOGO - 6, src: 'bass-hit-futuristic', v: 0.3, dur: 70 },
  { at: OUTRO_LOGO, src: 'sparkle', v: 0.2, dur: 70 },
];
const voOn = (f: number) => TL.lines.some((l) => f >= l.from - 6 && f <= l.from + l.dur + 4);
const duck = (f: number) => (voOn(f) ? 0.22 : 0.5);
const clampX = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

export const PresageCut: React.FC<{ bgm: boolean }> = ({ bgm }) => {
  useFonts();
  const X = 12; // crossfade frames
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Backdrop />
      {TL.scenes.map((sc) => {
        const Scene = SCENES[sc.id];
        return <Sequence key={sc.id} from={sc.from} durationInFrames={sc.dur} name={sc.id}><Fade dur={sc.dur} inF={10} outF={8}><Scene sc={sc} /></Fade></Sequence>;
      })}
      <CapScrim />
      <Subtitles lines={TL.lines} />
      {TL.lines.map((l) => <Sequence key={l.id} from={l.from} durationInFrames={l.dur + 10} name={`vo ${l.id}`}><Audio src={staticFile(`vo3/presage/${l.id}.mp3`)} /></Sequence>)}
      {/* her singing, under the live scene; silent while the picture holds on the catch */}
      <Sequence from={S.live.from} durationInFrames={HOLD_AT + 4} name="singer">
        <Audio src={staticFile('audio/take.mp3')} startFrom={Math.round(LIVE_T0 * FPS)} volume={(fr) => interpolate(fr, [0, 10, HOLD_AT - 2, HOLD_AT + 4], [0, 1, 1, 0], clampX) * (voOn(fr + S.live.from) ? 0.3 : 0.6)} />
      </Sequence>
      <Sequence from={S.live.from + HOLD_AT + HOLD} durationInFrames={S.live.dur - HOLD_AT - HOLD} name="singer 2">
        <Audio src={staticFile('audio/take.mp3')} startFrom={Math.round(liveT(HOLD_AT + HOLD) * FPS)} volume={(fr) => interpolate(fr, [0, 8, S.live.dur - HOLD_AT - HOLD - 12, S.live.dur - HOLD_AT - HOLD], [0, 1, 1, 0], clampX) * (voOn(fr + S.live.from + HOLD_AT + HOLD) ? 0.3 : 0.6)} />
      </Sequence>
      {SFX.map((s, i) => <Sequence key={i} from={Math.max(0, s.at)} durationInFrames={s.dur ?? 45} name={`sfx ${s.src}`}><Audio src={staticFile(`sfx/${s.src}.mp3`)} volume={s.v} /></Sequence>)}
      {bgm && (
        <>
          <Sequence from={0} durationInFrames={SPLICE_V + X} name="music">
            <Audio src={staticFile('music/warm.mp3')} volume={(f) => {
              const live = f >= S.live.from && f < S.live.from + S.live.dur ? 0.55 : 1; // room for her voice
              return interpolate(f, [0, 20, SPLICE_V, SPLICE_V + X], [0, 1, 1, 0], clampX) * duck(f) * live;
            }} />
          </Sequence>
          <Sequence from={SPLICE_V} name="music ending">
            <Audio src={staticFile('music/warm.mp3')} startFrom={TAIL_FROM} volume={(fr) => {
              const f = fr + SPLICE_V;
              return interpolate(f, [SPLICE_V, SPLICE_V + X, TL.total - 60, TL.total], [0, 1, 1, 0], clampX) * duck(f);
            }} />
          </Sequence>
        </>
      )}
    </AbsoluteFill>
  );
};
