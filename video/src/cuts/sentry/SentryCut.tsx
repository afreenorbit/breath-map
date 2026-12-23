// Sentry Agent Tracing cut. Product -> how the coach works -> the silent failure -> Sentry -> what it found -> fixes -> impact -> results.
// Timed from script.json + vo.json (the measured voice lines); music: "Excavation" (Grand_Project, Pixabay licence).
import React from 'react';
import { AbsoluteFill, Audio, Easing, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { Backdrop, useFonts } from '../../theme';
import { C, ease, F, Fade, Flash, inOut, Kicker, land, Logo, mono, Panel, Ring, Screen, Stamp } from '../kit';
import acc from '../presage/accuracy.json';
import { CapScrim, CodeCard, Grow, Label, LiveRig, LyricSheet, Shot, Stat, Subtitles } from '../shared';
import { build, FPS, type TScene } from '../timeline';
import script from './script.json';
import vo from './vo.json';

const TL = build(script as never, vo as Record<string, number>);
export const SENTRY_TOTAL = TL.total;
const W = 1422, H = 650; // Sentry screenshots
type P = { sc: TScene };
/** Scene frame where line `id` starts, or `k` of the way through it. */
const at = (sc: TScene, id: string, k = 0) => sc.lines[id].rel + Math.round(sc.lines[id].dur * k);

// ---------------------------------------------------------------- 1 · what Breath Map is
const Intro: React.FC<P> = ({ sc }) => {
  const s2 = at(sc, 's02'), me = at(sc, 's25') - 4, s3 = at(sc, 's03');
  return (
    <AbsoluteFill>
      <Shot from={0} to={s2 + 4} fadeIn={0}>
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ marginTop: -90 }}><Logo at={4} size={150} tagline="A breathing coach for singers" tagAt={26} /></div>
        </AbsoluteFill>
      </Shot>
      <Shot from={s2 - 4} to={me + 6}><LiveRig t0={14} x={170} y={150} /></Shot>
      {/* the maker's own round of the breathing game: a screen recording in real time, face blurred */}
      <Shot from={me} to={s3 + 6}>
        <Screen src="rec/own-game-crop.mp4" video={{ startFrom: 3 * FPS }} w={1140} h={436} glow={C.belly} cy={480}
          keys={[{ f: 0, x: 570, y: 218, z: 1.42, rx: 5, ry: -6 }, { f: 30, x: 570, y: 218, z: 1.55, rx: 0, ry: 0 }, { f: s3 - me, x: 570, y: 218, z: 1.6, rx: 0, ry: 0 }]} />
        <div style={{ position: 'absolute', right: 70, top: 64, ...mono, fontSize: 18, color: C.muted }}>real screen recording, real time · face blurred for privacy</div>
      </Shot>
      <Shot from={s3 - 6} to={sc.dur}>
        <AbsoluteFill>
          <div style={{ position: 'absolute', left: 150, top: 200 }}>
            <Label text="1 · you sing" style={{ marginBottom: 14 }} />
            <Panel style={{ width: 430, padding: 26 }}>
              <div style={{ fontFamily: F.sans, fontSize: 26, color: C.muted, lineHeight: 1.45 }}>Your take: <b style={{ color: C.text }}>8 breaths</b>, <b style={{ color: C.red }}>1 run-out</b>, 72% from the belly</div>
            </Panel>
            <Label text="2 · the AI coach reads it" color={C.lilac} style={{ margin: '40px 0 14px' }} />
            <Panel style={{ width: 430, padding: 26, display: 'flex', gap: 16, alignItems: 'center' }}>
              <span style={{ width: 44, height: 44, borderRadius: 22, background: `linear-gradient(135deg, ${C.lilac}, ${C.chest})`, flex: 'none' }} />
              <span style={{ fontFamily: F.sans, fontSize: 26, color: C.text }}>AI coach</span>
            </Panel>
          </div>
          <div style={{ position: 'absolute', left: 680, top: 170 }}>
            <Label text="3 · breath marks on your lyrics" color={C.belly} style={{ marginBottom: 14 }} />
            <LyricSheet markAt={[30, 44, 58, 72]} />
          </div>
        </AbsoluteFill>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 2 · the coach is an agent that calls tools
const TOOLS: [string, string, string][] = [
  ['get_overview', 'read the whole take', C.gold], ['find_problem_spots', 'find where air ran out', C.chest],
  ['place_breath_mark', 'pencil a breath mark', C.belly], ['prescribe_drill', 'pick a practice drill', C.lilac],
];
export const AGENT_STEP = 26; // frames per tool call
const Agent: React.FC<P> = () => {
  const f = useCurrentFrame();
  const k = Math.max(0, Math.floor((f - 18) / AGENT_STEP));
  const active = f >= 18 ? k % TOOLS.length : -1;
  const ph = f >= 18 ? ((f - 18) % AGENT_STEP) / AGENT_STEP : 0;
  const nodeX = 520, nodeY = 470;
  const bez = (t: number, a: number, b: number, c: number, d: number) => (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d;
  return (
    <AbsoluteFill>
      <Kicker text="HOW THE COACH WORKS" at={2} color={C.lilac} />
      <svg width={1920} height={1080} style={{ position: 'absolute', inset: 0 }}>
        {TOOLS.map((tl, i) => {
          const y = 260 + i * 150 + 50;
          const on = i === active;
          return <path key={i} d={`M ${nodeX + 130} ${nodeY} C ${nodeX + 330} ${nodeY}, 860 ${y}, 1010 ${y}`} fill="none" stroke={on ? tl[2] : 'rgba(255,255,255,0.12)'} strokeWidth={on ? 4 : 2} style={{ filter: on ? `drop-shadow(0 0 8px ${tl[2]})` : undefined }} />;
        })}
        {active >= 0 && (() => {
          const y = 260 + active * 150 + 50;
          const e = inOut(ph < 0.5 ? ph * 2 : 2 - ph * 2); // out to the tool and back
          return <circle cx={bez(e, nodeX + 130, nodeX + 330, 860, 1010)} cy={bez(e, nodeY, nodeY, y, y)} r={11} fill={TOOLS[active][2]} style={{ filter: `drop-shadow(0 0 12px ${TOOLS[active][2]})` }} />;
        })()}
      </svg>
      <div style={{ position: 'absolute', left: nodeX - 130, top: nodeY - 130, width: 260, height: 260, borderRadius: 130, background: 'radial-gradient(circle at 35% 30%, #4a3a78, #241a3c)', border: `2px solid ${C.lilac}88`, boxShadow: `0 0 ${60 + 30 * Math.sin(f / 8)}px ${C.lilac}55`, display: 'grid', placeItems: 'center', textAlign: 'center', opacity: ease(f, 0, 14) }}>
        <div><div style={{ fontFamily: F.display, fontSize: 44, color: C.text, fontWeight: 600 }}>AI model</div><div style={{ ...mono, fontSize: 18, color: C.muted, marginTop: 6 }}>the coach agent</div></div>
      </div>
      <div style={{ position: 'absolute', left: nodeX - 130, top: nodeY + 160, width: 260, textAlign: 'center', ...mono, fontSize: 22, color: C.faint, opacity: ease(f, 18, 30) }}>round {Math.floor(k / 2) + 1}</div>
      {TOOLS.map(([name, plain, col], i) => {
        const p = ease(f, 6 + i * 5, 20 + i * 5, 0, 1, land);
        const on = i === active;
        return (
          <Panel key={name} style={{ position: 'absolute', left: 1010, top: 260 + i * 150, width: 640, height: 100, padding: '0 28px', display: 'flex', alignItems: 'center', gap: 20, opacity: p, transform: `translateX(${(1 - p) * 40}px) scale(${on ? 1.03 : 1})`, borderColor: on ? col : 'rgba(255,255,255,0.1)', boxShadow: on ? `0 0 40px ${col}44` : undefined }}>
            <span style={{ width: 16, height: 16, borderRadius: 8, background: col, flex: 'none' }} />
            <div><div style={{ ...mono, fontSize: 24, color: C.text }}>{name}</div><div style={{ fontFamily: F.sans, fontSize: 22, color: C.muted, marginTop: 4 }}>{plain}</div></div>
          </Panel>
        );
      })}
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 3 · the silent failure
const LOGS = ['POST /api/analyze', 'chat  coach model', 'tool  get_overview', 'chat  coach model', 'chat  coach model', 'chat  coach model', 'chat  coach model', 'chat  coach model', 'chat  coach model', 'chat  coach model', 'POST /api/analyze   54.1 s'];
const Problem: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const s5 = at(sc, 's05'), s5e = at(sc, 's05', 1), s6 = at(sc, 's06');
  const t = interpolate(f, [s5 + 4, s5e - 18], [0, 54.1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.in(Easing.quad) });
  const blindAt = at(sc, 's06', 0.62);
  const blind = ease(f, blindAt, blindAt + 14);
  return (
    <AbsoluteFill>
      <Kicker text="THE PROBLEM" at={2} color={C.red} />
      <Shot from={0} to={s6 + 4} fadeIn={0}>
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <Panel style={{ width: 1000, padding: '50px 60px', marginTop: -90, display: 'flex', gap: 54, alignItems: 'center' }}>
            <svg width={150} height={150} viewBox="0 0 100 100" style={{ transform: `rotate(${f * 9}deg)`, flex: 'none', opacity: t < 54 ? 1 : 0.25 }}>
              <circle cx={50} cy={50} r={40} stroke="rgba(255,255,255,0.1)" strokeWidth={8} fill="none" />
              <circle cx={50} cy={50} r={40} stroke={C.gold} strokeWidth={8} fill="none" strokeDasharray="70 200" strokeLinecap="round" />
            </svg>
            <div>
              <div style={{ fontFamily: F.sans, fontSize: 32, color: C.muted }}>Coaching your take…</div>
              <div style={{ fontFamily: F.display, fontSize: 150, fontWeight: 600, color: C.text, lineHeight: 1, marginTop: 8 }}>{t.toFixed(1)}<span style={{ fontSize: 70, color: C.muted }}> s</span></div>
            </div>
          </Panel>
          <div style={{ position: 'absolute', top: 560, right: 430 }}><Stamp text="gave up" at={s5e - 16} size={72} /></div>
        </AbsoluteFill>
      </Shot>
      <Shot from={s6 - 4} to={sc.dur}>
        <AbsoluteFill style={{ alignItems: 'center' }}>
          <Panel style={{ width: 1180, marginTop: 140, padding: '28px 40px', height: 580, overflow: 'hidden', filter: blind ? `blur(${blind * 6}px) brightness(${1 - blind * 0.5})` : undefined }}>
            <Label text="server log" color={C.faint} style={{ marginBottom: 16 }} />
            {LOGS.map((x, i) => (
              <div key={i} style={{ ...mono, fontSize: 26, lineHeight: '42px', color: C.muted, display: 'flex', justifyContent: 'space-between', opacity: ease(f - (s6 - 4), i * 3, i * 3 + 6) }}>
                <span>{x}</span><span style={{ color: C.belly }}>200 OK</span>
              </div>
            ))}
          </Panel>
          <div style={{ position: 'absolute', top: 280, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: blind, transform: `scale(${0.9 + 0.1 * blind})` }}>
            <div style={{ fontFamily: F.display, fontSize: 200, fontWeight: 600, color: C.text, lineHeight: 1 }}>?</div>
            <div style={{ fontFamily: F.sans, fontSize: 46, color: C.text, marginTop: 10 }}>What happened inside the agent?</div>
          </div>
        </AbsoluteFill>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 4 · so we added Sentry
const TREE: [number, string, string, string][] = [
  [0, 'breath_map.analyze_take', '', C.lilac], [1, 'breath_map.breath_analysis', 'breaths, run-outs', C.faint],
  [1, 'invoke_agent breath_coach', 'tokens · cost · outcome', C.gold], [2, 'chat  coach model', 'tokens in / out', C.belly],
  [2, 'execute_tool get_overview', 'arguments + result', C.chest], [2, 'execute_tool find_problem_spots', 'arguments + result', C.chest],
  [2, 'chat  coach model', 'finish reason', C.belly], [2, 'execute_tool place_breath_mark', 'line 2, word 4', C.chest],
];
const CODE = [
  '// server/instrument.ts: one call at startup',
  'Sentry.init({ dsn, tracesSampleRate: 1.0 });',
  '',
  "// Adaption isn't auto-instrumented: one wrapper",
  "Sentry.startSpan({ op: 'gen_ai.chat',",
  '  name: `chat ${model}`, attributes }, call);',
];
const SentryScene: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const s8 = at(sc, 's08');
  const p = ease(f, 6, 22, 0, 1, land);
  return (
    <AbsoluteFill>
      <Shot from={0} to={s8 - 2} fadeIn={0}>
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 46, marginTop: -90 }}>
            <Logo at={0} size={120} />
            <span style={{ fontFamily: F.display, fontSize: 90, color: C.faint, opacity: p }}>×</span>
            <div style={{ fontFamily: F.sans, fontWeight: 800, fontSize: 104, letterSpacing: '-0.03em', color: '#fff', padding: '14px 40px', borderRadius: 26, background: 'linear-gradient(135deg, #362d59, #7553ff)', boxShadow: '0 0 90px rgba(117,83,255,0.55)', transform: `scale(${0.6 + 0.4 * p})`, opacity: p }}>Sentry</div>
          </div>
        </AbsoluteFill>
        <Flash at={0} peak={0.5} color={C.lilac} />
      </Shot>
      <Shot from={s8 - 6} to={sc.dur}>
        <AbsoluteFill>
          <Kicker text="SETUP · ONE CALL" at={2} color={C.lilac} />
          <div style={{ position: 'absolute', left: 110, top: 190 }}><CodeCard file="server/instrument.ts · server/observe.ts" code={CODE} at={4} width={820} hl={[1]} hlAt={30} /></div>
          <div style={{ position: 'absolute', left: 1010, top: 190 }}>
            <Label text="what you then see, for every take" color={C.lilac} style={{ marginBottom: 18 }} />
            {TREE.map(([d, name, tag, col], i) => {
              const a = 40 + i * 9;
              const q = ease(f - (s8 - 6), a, a + 12, 0, 1, land);
              return (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 16, height: 62, paddingLeft: d * 30, opacity: q, transform: `translateX(${(1 - q) * 24}px)` }}>
                  <span style={{ width: 12, height: 38, borderRadius: 4, background: col, flex: 'none' }} />
                  <div><div style={{ ...mono, fontSize: 22, color: d === 2 ? C.muted : C.text }}>{name}</div>{tag && <div style={{ ...mono, fontSize: 16, color: C.faint }}>{tag}</div>}</div>
                </div>
              );
            })}
          </div>
        </AbsoluteFill>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 5 · what the trace showed
const ROUNDS = Array.from({ length: 12 }, (_, i) => (i < 2 ? [0.42, 0.66][i] : 1));
const Found: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const s9 = at(sc, 's09'), chart = at(sc, 's09', 0.3), s10 = at(sc, 's10') - 8;
  return (
    <AbsoluteFill>
      <Kicker text="WHAT THE TRACE SHOWED" at={2} color={C.gold} />
      <Shot from={0} to={chart + 6} fadeIn={0}>
        <Screen src="sentry/04-before-nine-empty-rounds.jpg" w={W} h={H} glow={C.red} cy={470}
          keys={[{ f: 0, x: 711, y: 330, z: 1.05, rx: 6, ry: 6 }, { f: chart, x: 420, y: 420, z: 1.5, rx: 2, ry: 3 }]}>
          <Ring x={105} y={285} w={530} h={345} at={s9 + 8} color={C.red} />
        </Screen>
      </Shot>
      <Shot from={chart} to={s10 + 8}>
        <AbsoluteFill>
          <div style={{ position: 'absolute', left: 230, top: 150, width: 1460, height: 620 }}>
            <div style={{ position: 'absolute', left: 0, right: 0, top: 110, borderTop: `3px dashed ${C.red}` }} />
            <div style={{ position: 'absolute', right: 0, top: 64, ...mono, fontSize: 24, color: C.red }}>token limit: 1,200 per reply</div>
            <div style={{ position: 'absolute', left: 0, top: 64, ...mono, fontSize: 22, color: C.faint }}>output tokens, round by round</div>
            <div style={{ position: 'absolute', left: 0, bottom: 0, display: 'flex', gap: 26, alignItems: 'flex-end', height: 510 }}>
              {ROUNDS.map((h, i) => {
                const a = chart + 4 + i * 4;
                const g = ease(f, a, a + 10, 0, h, land);
                const hit = h === 1 && f > a + 8;
                return (
                  <div key={i} style={{ width: 96, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    <div style={{ ...mono, fontSize: 17, color: C.red, opacity: hit ? 1 : 0, height: 22 }}>cut off</div>
                    <div style={{ width: 96, height: 380 * g, borderRadius: '10px 10px 4px 4px', background: hit ? `linear-gradient(${C.red}, #7a2235)` : `linear-gradient(${C.belly}, #1d6b58)` }} />
                    <div style={{ ...mono, fontSize: 20, color: C.faint }}>R{i + 1}</div>
                    <div style={{ fontFamily: F.sans, fontSize: 18, color: hit ? C.red : C.belly, opacity: g > 0.05 ? 1 : 0, whiteSpace: 'nowrap' }}>{h === 1 ? 'no tool' : 'tool ✓'}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </AbsoluteFill>
      </Shot>
      <Shot from={s10} to={sc.dur}>
        <Screen src="sentry/05-before-finish-reason-length.jpg" w={W} h={H} glow={C.red} cy={460}
          keys={[{ f: 0, x: 880, y: 450, z: 1.4, rx: 4, ry: -6 }, { f: sc.dur - s10, x: 860, y: 520, z: 1.85, rx: 1, ry: -2 }]}>
          <Ring x={668} y={515} w={300} h={60} at={10} color={C.red} />
        </Screen>
        <div style={{ position: 'absolute', left: 140, top: 230 }}><Stamp text='finish reason: "length"' at={18} size={46} rot={-4} /></div>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 6 · the fix
const DIFF: [string, string][] = [
  ['-', 'max_completion_tokens: 1200,'],
  ['+', 'max_completion_tokens: config.coachMaxTokens, // 4000'],
  ['+', "if (cutOff && !toolCalls) nudge('Think briefly, then call the next tool.')"],
];
const Tile: React.FC<{ k: string; a: string; b: string; at: number }> = ({ k, a, b, at: t }) => {
  const f = useCurrentFrame();
  const p = ease(f, t, t + 14, 0, 1, land);
  const flip = ease(f, t + 12, t + 26, 0, 1, inOut);
  return (
    <Panel style={{ width: 500, padding: '28px 34px', opacity: p, transform: `translateY(${(1 - p) * 50}px)`, whiteSpace: 'nowrap' }}>
      <div style={{ ...mono, fontSize: 20, color: C.faint, letterSpacing: '0.14em' }}>{k}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, marginTop: 10, fontFamily: F.display, fontWeight: 600 }}>
        <span style={{ fontSize: a.length > 5 ? 40 : 54, color: C.red, textDecoration: flip > 0.5 ? 'line-through' : 'none', opacity: 1 - flip * 0.45 }}>{a}</span>
        <span style={{ fontSize: 38, color: C.faint, opacity: flip }}>→</span>
        <span style={{ fontSize: b.length > 5 ? 58 : 80, color: C.belly, opacity: flip, display: 'inline-block', transform: `translateY(${(1 - flip) * 16}px)` }}>{b}</span>
      </div>
    </Panel>
  );
};
const Fix: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const s = at(sc, 's11');
  return (
    <AbsoluteFill>
      <Kicker text="THE FIX" at={2} color={C.belly} />
      <div style={{ position: 'absolute', left: 260, top: 160, width: 1400 }}>
        <Panel style={{ padding: '30px 38px', background: 'rgba(16,11,26,0.94)' }}>
          <div style={{ ...mono, fontSize: 18, color: C.faint, marginBottom: 14 }}>server/coach/llm.ts · agent.ts</div>
          {DIFF.map(([sg, code], i) => {
            const st = s + 4 + i * 14;
            const n = Math.round(interpolate(f, [st, st + 20], [0, code.length], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
            return <div key={i} style={{ ...mono, fontSize: 26, lineHeight: '46px', padding: '0 14px', borderRadius: 8, background: sg === '+' ? 'rgba(61,219,180,0.1)' : 'rgba(255,90,110,0.1)', color: sg === '+' ? '#b4f5e4' : '#ffb3bd', marginBottom: 6, opacity: f >= st ? 1 : 0 }}>{sg} {code.slice(0, n)}</div>;
          })}
        </Panel>
      </div>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 500, display: 'flex', justifyContent: 'center', gap: 24 }}>
        <Tile k="MODEL ROUNDS" a="12" b="5" at={at(sc, 's11', 0.36)} />
        <Tile k="TIME TO COACH" a="54 s" b="26 s" at={at(sc, 's11', 0.56)} />
        <Tile k="OUTCOME" a="gave up" b="finished" at={at(sc, 's11', 0.8)} />
      </div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 6b · the agent running: a real run in the app (rec/agent.mp4), then its trace
// The tool calls of that run, in order, from its run record (trace 6a27a602).
const RAN: [string, number, string][] = [['get_overview', 1, C.gold], ['find_problem_spots', 1, C.chest], ['get_line_detail', 8, C.lilac], ['place_breath_mark', 7, C.belly], ['prescribe_drill', 3, C.gold], ['finish', 1, C.text]];
const RUN_SEC = 25.5, REPORT_T = 26.1; // seconds the agent took; when its report appears in the recording
const Demo: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const b = at(sc, 's20') - 6, c = at(sc, 's21') - 6;
  const run = interpolate(f, [16, b - 4], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill>
      <Kicker text="THE AGENT, RUNNING · REAL APP, REAL MODEL" at={2} color={C.belly} />
      <Shot from={0} to={b + 8} fadeIn={0}>
        <Screen src="rec/agent.mp4" video={{ startFrom: 15 }} w={1920} h={1080} glow={C.gold} cy={470}
          keys={[{ f: 0, x: 960, y: 420, z: 0.8, rx: 5, ry: -7 }, { f: b, x: 1160, y: 430, z: 0.86, rx: 2, ry: -3 }]}>
          <Ring x={882} y={464} w={156} h={46} at={10} color={C.gold} r={26} />
        </Screen>
        <Panel style={{ position: 'absolute', right: 110, top: 190, width: 600, padding: '30px 36px', background: 'rgba(22,16,36,0.97)', opacity: ease(f, 12, 24) }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <Label text="agent at work" color={C.faint} />
            <span style={{ fontFamily: F.display, fontSize: 58, color: C.text, fontVariantNumeric: 'tabular-nums' }}>{(run * RUN_SEC).toFixed(1)} s</span>
          </div>
          {RAN.map(([name, n, col], i) => {
            const done = Math.max(0, Math.min(n, Math.round(run * 21 - RAN.slice(0, i).reduce((a, x) => a + x[1], 0))));
            return (
              <div key={name} style={{ display: 'flex', justifyContent: 'space-between', padding: '11px 0', borderTop: '1px solid rgba(255,255,255,0.08)', ...mono, fontSize: 25, color: done ? C.text : C.faint, opacity: done ? 1 : 0.5 }}>
                <span><span style={{ color: col }}>●</span> {name}</span><span style={{ color: col }}>{done ? `× ${done}` : ''}</span>
              </div>
            );
          })}
          <div style={{ ...mono, fontSize: 17, color: C.faint, marginTop: 14 }}>wait sped up · tool order from the run's trace</div>
        </Panel>
      </Shot>
      <Shot from={b} to={c + 8}>
        <Screen src="rec/agent.mp4" video={{ startFrom: Math.round(REPORT_T * FPS) + 4 }} w={1920} h={1080} glow={C.gold} cy={470}
          keys={[{ f: 0, x: 960, y: 540, z: 0.82, rx: 5, ry: 5 }, { f: c - b, x: 960, y: 430, z: 1.12, rx: 1, ry: 1 }]} />
      </Shot>
      <Shot from={c} to={sc.dur}>
        <Screen src="sentry/16-agent-activity.jpg" w={W} h={H} glow={C.lilac} cy={470}
          keys={[{ f: 0, x: 711, y: 330, z: 1.12, rx: 6, ry: -6 }, { f: sc.dur - c, x: 520, y: 350, z: 1.5, rx: 1, ry: -2 }]}>
          <Ring x={100} y={234} w={286} h={20} at={14} color={C.gold} />
        </Screen>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 6c · the alert: a cut-off reply opens its own issue
const Alert: React.FC<P> = ({ sc }) => {
  const b = at(sc, 's23') - 6;
  return (
    <AbsoluteFill>
      <Kicker text="IF IT COMES BACK · WE GET TOLD" at={2} color={C.red} />
      <Shot from={0} to={b + 8} fadeIn={0}>
        <Screen src="sentry/14-cut-off-issue.jpg" w={W} h={H} glow={C.red} cy={450}
          keys={[{ f: 0, x: 711, y: 260, z: 1.15, rx: 6, ry: 6 }, { f: b, x: 520, y: 215, z: 1.6, rx: 2, ry: 2 }]}>
          <Ring x={96} y={160} w={1300} h={70} at={at(sc, 's22', 0.5)} color={C.red} />
        </Screen>
      </Shot>
      <Shot from={b} to={sc.dur}>
        <Screen src="sentry/15-cut-off-reply.jpg" w={W} h={H} glow={C.red} cy={450}
          keys={[{ f: 0, x: 711, y: 380, z: 1.15, rx: 5, ry: -5 }, { f: at(sc, 's23', 1) - b, x: 620, y: 425, z: 1.55, rx: 1, ry: -1 }]}>
          <Ring x={892} y={426} w={188} h={22} at={at(sc, 's23', 0.35) - b} color={C.red} />
          <Ring x={150} y={477} w={345} h={24} at={at(sc, 's23', 0.68) - b} color={C.gold} />
        </Screen>
        <div style={{ position: 'absolute', right: 60, top: 110 }}><Stamp text="2 of 8 test runs" at={at(sc, 's24') - b} size={46} rot={4} color={C.gold} /></div>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 7 · more it found: a broken tool, wasted tokens
const More: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const s12 = at(sc, 's12'), tool = at(sc, 's12', 0.35), s13 = at(sc, 's13') - 6, bars = at(sc, 's13', 0.42);
  const bar = (v: number, t: number) => ease(f, t, t + 16, 0, v / 0.06, land);
  return (
    <AbsoluteFill>
      <Kicker text="IT KEPT FINDING THINGS" at={2} color={C.gold} />
      <Shot from={0} to={tool + 6} fadeIn={0}>
        <Screen src="sentry/08-conversations-list.jpg" w={W} h={H} glow={C.red} cy={470}
          keys={[{ f: 0, x: 711, y: 300, z: 1.1, rx: 6, ry: -6 }, { f: tool, x: 640, y: 250, z: 1.4, rx: 2, ry: -2 }]}>
          <Ring x={92} y={224} w={1300} h={58} at={s12 + 8} color={C.red} />
        </Screen>
      </Shot>
      <Shot from={tool} to={s13 + 8}>
        <Screen src="sentry/07-broken-tool-call.jpg" w={W} h={H} glow={C.red} cy={460}
          keys={[{ f: 0, x: 700, y: 440, z: 1.25, rx: 4, ry: 6 }, { f: s13 - tool, x: 740, y: 520, z: 1.6, rx: 1, ry: 2 }]}>
          <Ring x={764} y={612} w={340} h={28} at={8} color={C.red} />
        </Screen>
        <div style={{ position: 'absolute', left: 120, top: 200 }}><Stamp text='"No line 0. Lines are 0..-1."' at={14} size={38} rot={-3} /></div>
        <div style={{ position: 'absolute', right: 140, top: 200 }}><Stamp text="now: 0 errors" at={at(sc, 's12', 0.86) - tool} size={46} rot={4} color={C.belly} /></div>
      </Shot>
      <Shot from={s13} to={bars + 6}>
        <Screen src="sentry/11-issues-over-budget.jpg" w={W} h={H} glow={C.red} cy={430}
          keys={[{ f: 0, x: 560, y: 200, z: 1.25, rx: 5, ry: 6 }, { f: bars - s13, x: 470, y: 205, z: 1.55, rx: 2, ry: 2 }]}>
          <Ring x={124} y={160} w={530} h={66} at={10} color={C.red} />
        </Screen>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 150, textAlign: 'center' }}><Stamp text="Sentry issue: over budget" at={16} size={44} rot={-3} /></div>
      </Shot>
      <Shot from={bars} to={sc.dur}>
        <Screen src="sentry/13-claude-cache-read.jpg" w={W} h={H} glow={C.belly} cy={430}
          keys={[{ f: 0, x: 380, y: 330, z: 0.84, rx: 3, ry: -10 }, { f: sc.dur - bars, x: 360, y: 340, z: 0.9, rx: 2, ry: -7 }]}>
          <Ring x={800} y={507} w={420} h={40} at={24} color={C.belly} />
        </Screen>
        <Panel style={{ position: 'absolute', left: 90, top: 150, width: 560, height: 660, padding: '32px 40px', background: 'rgba(22,16,36,0.96)' }}>
          <Label text="cost per Claude run" color={C.faint} />
          <div style={{ position: 'relative', height: 440, marginTop: 60, display: 'flex', alignItems: 'flex-end', gap: 60, paddingLeft: 30 }}>
            <div style={{ position: 'absolute', left: 0, right: 0, bottom: 440 * (0.05 / 0.06), borderTop: `3px dashed ${C.red}` }} />
            <div style={{ position: 'absolute', right: 0, bottom: 440 * (0.05 / 0.06) + 8, ...mono, fontSize: 18, color: C.red }}>$0.05 budget</div>
            {([[0.053, 'no cache', C.red, 6], [0.033, 'cache warm', C.belly, 20]] as const).map(([v, k, col, t], i) => (
              <div key={i} style={{ width: 160, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ fontFamily: F.display, fontSize: 46, color: col, opacity: ease(f - bars, t + 10, t + 18) }}>${v.toFixed(3)}</div>
                <div style={{ width: 160, height: 440 * bar(v, bars + t), borderRadius: '12px 12px 4px 4px', background: col, opacity: 0.88 }} />
                <div style={{ ...mono, fontSize: 20, color: C.muted, marginTop: 12 }}>{k}</div>
              </div>
            ))}
          </div>
        </Panel>
        <div style={{ position: 'absolute', left: 1560, top: 650 }}><Stamp text="−37%" at={38} size={80} rot={-8} color={C.belly} /></div>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 8 · feedback on the trace
const Feedback: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const fly = ease(f, 20, 52, 0, 1, inOut);
  return (
    <AbsoluteFill>
      <Kicker text="SINGER FEEDBACK · ON THE TRACE" at={2} color={C.chest} />
      <Screen src="sentry/12-feedback-on-trace.jpg" w={W} h={H} glow={C.chest} cy={460}
        keys={[{ f: 0, x: 820, y: 340, z: 1.15, rx: 5, ry: -8 }, { f: sc.dur, x: 860, y: 420, z: 1.4, rx: 2, ry: -3 }]}>
        <Ring x={552} y={278} w={380} h={26} at={16} color={C.chest} />
        <Ring x={548} y={530} w={840} h={30} at={56} color={C.gold} />
      </Screen>
      <div style={{ position: 'absolute', left: interpolate(fly, [0, 1], [160, 1180]), top: interpolate(fly, [0, 1], [240, 590]) - Math.sin(fly * Math.PI) * 160, fontSize: 110, opacity: ease(f, 14, 20) * (1 - ease(f, 54, 62)), transform: `scale(${1 - fly * 0.4})` }}>👎</div>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 9 · impact: real takes, numbers, CI
const SINGERS = (acc.songs as { song: string }[]).map((s) => s.song);
const CI: [string, string, string][] = [['git push', 'every commit', C.text], ['accuracy check', "real singers' recordings", C.gold], ['Sentry trace', 'accuracy as metrics', C.lilac], ['Sentry issue', 'if it drops below the floor', C.red]];
const Impact: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const s17 = at(sc, 's17') - 6, s18 = at(sc, 's18') - 6;
  return (
    <AbsoluteFill>
      <Kicker text="IMPACT · REAL TAKES" at={2} color={C.belly} />
      <Shot from={0} to={s17 + 8} fadeIn={0}>
        <AbsoluteFill style={{ alignItems: 'center' }}>
          <div style={{ marginTop: 150, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 22, width: 1400 }}>
            {[...SINGERS, 'OWN'].map((s, i) => {
              const p = ease(f, 4 + i * 3, 18 + i * 3, 0, 1, land);
              return (
                <div key={s} style={{ position: 'relative', width: 250, height: 300, borderRadius: 18, overflow: 'hidden', opacity: p, transform: `translateY(${(1 - p) * 40}px)`, boxShadow: '0 30px 80px rgba(5,3,10,0.6), 0 0 0 1.5px rgba(255,255,255,0.1)', background: s === 'OWN' ? `linear-gradient(150deg, ${C.chest}55, ${C.lilac}44)` : '#000' }}>
                  {s === 'OWN'
                    ? <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', padding: 20 }}><div><div style={{ fontFamily: F.display, fontSize: 40, color: C.text }}>our own<br />live takes</div><div style={{ ...mono, fontSize: 17, color: C.muted, marginTop: 10 }}>sung into the app</div></div></div>
                    : <><OffthreadVideo src={staticFile(`ursing/${s}.mp4`)} muted style={{ width: 250, height: 300, objectFit: 'cover' }} /><div style={{ position: 'absolute', left: 14, bottom: 12, ...mono, fontSize: 17, color: C.text, textShadow: '0 2px 8px #000' }}>{s}</div></>}
                </div>
              );
            })}
          </div>
          <div style={{ position: 'absolute', top: 838, ...mono, fontSize: 17, color: C.faint }}>singers: URSing dataset (Zenodo 10.5281/zenodo.6404999), CC BY 4.0</div>
        </AbsoluteFill>
      </Shot>
      <Shot from={s17} to={s18 + 8}>
        <Screen src="sentry/01-ai-agents-dashboard.jpg" w={W} h={H} glow={C.lilac} cy={440} dim={0.45}
          keys={[{ f: 0, x: 900, y: 420, z: 1.15, rx: 5, ry: 8 }, { f: s18 - s17, x: 900, y: 450, z: 1.3, rx: 2, ry: 4 }]} />
        <div style={{ position: 'absolute', left: 0, right: 0, top: 300, display: 'flex', justifyContent: 'center', gap: 30 }}>
          <Stat value={<Grow to={103} at={10} />} label="model calls traced" color={C.lilac} at={6} />
          <Stat value={<Grow to={214} at={18} />} label="tool calls traced" color={C.chest} at={14} />
          <Stat value={<Grow to={427908} at={26} dur={30} />} label="tokens traced" color={C.gold} at={22} width={480} />
        </div>
        <div style={{ position: 'absolute', left: 0, right: 0, top: 560, textAlign: 'center', ...mono, fontSize: 19, color: C.faint, opacity: ease(f - s17, 30, 44) }}>Sentry AI Agents dashboard, during development</div>
      </Shot>
      <Shot from={s18} to={sc.dur}>
        <AbsoluteFill>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 280, display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            {CI.map(([k, sub, col], i) => {
              const a = 6 + i * 16;
              const p = ease(f - s18, a, a + 12, 0, 1, land);
              return (
                <React.Fragment key={k}>
                  {i > 0 && <div style={{ width: 54, height: 3, background: `linear-gradient(90deg, rgba(255,255,255,0.15), ${col})`, opacity: p }} />}
                  <Panel style={{ width: 370, padding: '40px 26px', textAlign: 'center', opacity: p, transform: `translateY(${(1 - p) * 30}px)`, borderColor: `${col}66` }}>
                    <div style={{ fontFamily: F.display, fontSize: 48, color: col }}>{k}</div>
                    <div style={{ fontFamily: F.sans, fontSize: 25, color: C.muted, marginTop: 8 }}>{sub}</div>
                  </Panel>
                </React.Fragment>
              );
            })}
          </div>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 580, display: 'flex', justifyContent: 'center', gap: 50, ...mono, fontSize: 26, color: C.muted, opacity: ease(f - s18, 70, 84) }}>
            <span>floors: <b style={{ color: C.text }}>75%</b> of gaps found</span><span><b style={{ color: C.text }}>72%</b> of breaths in a gap</span><span><b style={{ color: C.text }}>+10 pts</b> over the control</span>
          </div>
          <div style={{ position: 'absolute', left: 0, right: 0, top: 660, textAlign: 'center', ...mono, fontSize: 20, color: C.faint, opacity: ease(f - s18, 76, 90) }}>.github/workflows/quality.yml · npm run quality</div>
        </AbsoluteFill>
      </Shot>
    </AbsoluteFill>
  );
};

// ---------------------------------------------------------------- 10 · results + lockup
const RES: [string, string, string][] = [['12 → 5', 'model rounds per song', C.belly], ['54 s → 26 s', 'to coach a song', C.gold], ['5 → 0', 'tool errors', C.lilac], ['−37%', 'cost per Claude run', C.chest]];
const Outro: React.FC<P> = ({ sc }) => {
  const f = useCurrentFrame();
  const logoAt = at(sc, 's15') - 14;
  const lift = ease(f, logoAt - 16, logoAt, 0, 1, inOut);
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', top: 200, left: 260, width: 1400, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 30, opacity: 1 - lift, transform: `scale(${1 - lift * 0.08})`, filter: lift ? `blur(${lift * 10}px)` : undefined }}>
        {RES.map(([v, k, col], i) => {
          const s = interpolate(f, [i * 7, i * 7 + 6, i * 7 + 14], [1.5, 0.97, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
          return (
            <Panel key={k} style={{ width: 640, padding: '32px 44px', transform: `scale(${s})`, opacity: ease(f, i * 7, i * 7 + 6), borderColor: `${col}55` }}>
              <div style={{ fontFamily: F.display, fontWeight: 600, fontSize: 92, color: col, lineHeight: 1 }}>{v}</div>
              <div style={{ fontFamily: F.sans, fontSize: 30, color: C.muted, marginTop: 12 }}>{k}</div>
            </Panel>
          );
        })}
      </div>
      <Sequence from={logoAt} layout="none">
        <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ marginTop: -70 }}><Logo at={0} size={150} tagline="Every breath, *traced with Sentry*." tagAt={22} /></div>
          <OutroFoot />
        </AbsoluteFill>
      </Sequence>
      <Flash at={0} peak={0.35} />
    </AbsoluteFill>
  );
};
const OutroFoot: React.FC = () => {
  const f = useCurrentFrame();
  return <div style={{ position: 'absolute', top: 800, ...mono, fontSize: 24, color: C.faint, letterSpacing: '0.08em', opacity: ease(f, 40, 56) }}>github.com/afreenorbit/breath-map  ·  #sentrychallenge</div>;
};

// ---------------------------------------------------------------- audio
const SCENES: Record<string, React.FC<P>> = { intro: Intro, agent: Agent, problem: Problem, sentry: SentryScene, found: Found, fix: Fix, demo: Demo, alert: Alert, more: More, feedback: Feedback, impact: Impact, outro: Outro };
const S = TL.byId;
const A = (scene: string, id: string, k = 0) => S[scene].from + at(S[scene], id, k);
// Music: Excavation's big rise (40.22 s into the track) lands on "So we added Sentry".
const RISE = 40.22;
export const MUSIC_FROM = Math.round((RISE - S.sentry.from / FPS) * FPS); // frames into the track at video frame 0
// The track is shorter than the video: at 73 s it steps back one matching phrase (9.404 s), so its own ending lands on the outro.
const LOOP_AT = 73 * FPS - MUSIC_FROM, LOOP_TO = Math.round((73 - 9.404) * FPS), LOOP_X = 10;
const SFX: { at: number; src: string; v: number; dur?: number }[] = [
  { at: S.intro.from + 4, src: 'sparkle', v: 0.16, dur: 60 },
  { at: A('intro', 's02') - 4, src: 'swoosh-slow', v: 0.2 },
  { at: A('intro', 's25') - 4, src: 'swoosh-slow', v: 0.2 },
  { at: A('intro', 's03') - 6, src: 'swoosh-slow', v: 0.2 },
  ...[30, 44, 58, 72].map((d) => ({ at: A('intro', 's03') - 6 + d, src: 'pencil-write-short', v: 0.28, dur: 22 })),
  { at: S.agent.from, src: 'transition-tech', v: 0.2 },
  ...Array.from({ length: Math.floor((S.agent.dur - 18) / AGENT_STEP) }, (_, i) => ({ at: S.agent.from + 18 + i * AGENT_STEP + 6, src: 'switch-tap', v: 0.1, dur: 10 })),
  { at: S.problem.from, src: 'swoosh-quick', v: 0.2 },
  { at: A('problem', 's05', 1) - 16 - 5, src: 'hit-fast-exciting', v: 0.34, dur: 36 },
  { at: A('problem', 's06', 0.62), src: 'break-glitch-digital', v: 0.3 },
  { at: S.sentry.from - 30, src: 'riser-cine', v: 0.3, dur: 32 },
  { at: S.sentry.from - 18, src: 'impact-deep-whoosh', v: 0.42, dur: 70 },
  { at: A('sentry', 's08') - 2, src: 'typewriter-digital', v: 0.18, dur: 50 },
  { at: S.found.from, src: 'whoosh-fast', v: 0.2 },
  { at: A('found', 's09', 0.3), src: 'transition-tech', v: 0.18 },
  { at: A('found', 's10') - 8, src: 'whoosh-fast', v: 0.2 },
  { at: A('found', 's10') + 10 - 5, src: 'hit-fast-exciting', v: 0.3, dur: 36 },
  { at: S.fix.from, src: 'swoosh-quick', v: 0.2 },
  ...[0.36, 0.56, 0.8].map((k) => ({ at: A('fix', 's11', k), src: 'switch-tap', v: 0.22, dur: 12 })),
  { at: A('fix', 's11', 0.8) + 14, src: 'sparkle-touch', v: 0.22, dur: 40 },
  { at: S.demo.from, src: 'transition-tech', v: 0.2 },
  { at: S.demo.from + 12, src: 'switch-click-quick', v: 0.24, dur: 10 },
  { at: A('demo', 's20') - 6, src: 'sparkle-touch', v: 0.24, dur: 40 },
  { at: A('demo', 's20') + 30, src: 'pencil-write-short', v: 0.24, dur: 22 },
  { at: A('demo', 's21') - 6, src: 'swoosh-slow', v: 0.2 },
  { at: S.alert.from, src: 'swoosh-quick', v: 0.2 },
  { at: A('alert', 's22', 0.5) - 5, src: 'hit-fast-exciting', v: 0.28, dur: 36 },
  { at: A('alert', 's23') - 6, src: 'swoosh-slow', v: 0.2 },
  { at: A('alert', 's24'), src: 'paper-staple', v: 0.26, dur: 20 },
  { at: S.more.from, src: 'whoosh-fast', v: 0.2 },
  { at: A('more', 's12', 0.35), src: 'swoosh-slow', v: 0.2 },
  { at: A('more', 's12', 0.86) - 5, src: 'sparkle-touch', v: 0.24, dur: 40 },
  { at: A('more', 's13') - 6, src: 'transition-tech', v: 0.18 },
  { at: A('more', 's13') + 16, src: 'paper-staple', v: 0.26, dur: 20 },
  { at: A('more', 's13', 0.42), src: 'swoosh-slow', v: 0.2 },
  { at: A('more', 's13', 0.42) + 38 - 5, src: 'hit-fast-exciting', v: 0.3, dur: 36 },
  { at: S.feedback.from, src: 'swoosh-quick', v: 0.2 },
  { at: S.feedback.from + 52, src: 'paper-staple', v: 0.28, dur: 20 },
  { at: S.impact.from, src: 'transition-tech', v: 0.2 },
  { at: A('impact', 's17') - 6, src: 'swoosh-slow', v: 0.2 },
  { at: A('impact', 's17') + 8, src: 'data-scan', v: 0.16 },
  { at: A('impact', 's18') - 6, src: 'swoosh-slow', v: 0.2 },
  ...[0, 1, 2, 3].map((i) => ({ at: A('impact', 's18') + i * 16, src: 'switch-tap', v: 0.16, dur: 10 })),
  { at: S.outro.from - 30, src: 'riser-cine', v: 0.28, dur: 32 },
  { at: S.outro.from - 66, src: 'impact-cine-big', v: 0.34, dur: 110 },
  { at: A('outro', 's15') - 14 - 6, src: 'bass-hit-futuristic', v: 0.34, dur: 70 },
  { at: A('outro', 's15') - 14 - 22, src: 'sparkle', v: 0.22, dur: 70 },
];
const voOn = (f: number) => TL.lines.some((l) => f >= l.from - 6 && f <= l.from + l.dur + 4);

export const SentryCut: React.FC<{ bgm: boolean }> = ({ bgm }) => {
  useFonts();
  const lead = Math.max(0, -MUSIC_FROM);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Backdrop />
      {TL.scenes.map((sc) => {
        const Scene = SCENES[sc.id];
        return (
          <Sequence key={sc.id} from={sc.from} durationInFrames={sc.dur} name={sc.id}>
            {sc.id === 'sentry' ? <Scene sc={sc} /> : <Fade dur={sc.dur} inF={10} outF={8}><Scene sc={sc} /></Fade>}
          </Sequence>
        );
      })}
      <CapScrim />
      <Subtitles lines={TL.lines} />
      {TL.lines.map((l) => <Sequence key={l.id} from={l.from} durationInFrames={l.dur + 10} name={`vo ${l.id}`}><Audio src={staticFile(`vo3/sentry/${l.id}.mp3`)} /></Sequence>)}
      {SFX.map((s, i) => <Sequence key={i} from={Math.max(0, s.at)} durationInFrames={s.dur ?? 45} name={`sfx ${s.src}`}><Audio src={staticFile(`sfx/${s.src}.mp3`)} volume={s.v} /></Sequence>)}
      {bgm && (
        <>
          <Sequence from={lead} durationInFrames={LOOP_AT + LOOP_X - lead} name="music">
            <Audio src={staticFile('music/excavation.mp3')} startFrom={Math.max(0, MUSIC_FROM)} volume={(fr) => {
              const f = fr + lead;
              return interpolate(f, [0, 24, LOOP_AT, LOOP_AT + LOOP_X], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) * (voOn(f) ? 0.24 : 0.52);
            }} />
          </Sequence>
          <Sequence from={LOOP_AT} name="music, second part">
            <Audio src={staticFile('music/excavation.mp3')} startFrom={LOOP_TO} volume={(fr) => {
              const f = fr + LOOP_AT;
              return interpolate(f, [LOOP_AT, LOOP_AT + LOOP_X, TL.total - 75, TL.total], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) * (voOn(f) ? 0.24 : 0.52);
            }} />
          </Sequence>
        </>
      )}
    </AbsoluteFill>
  );
};
