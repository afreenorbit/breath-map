import React from 'react';
import { AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { C, F, GRAD, ease, Scrim, StepCaption } from './theme';
import { SHOTS } from './timeline';

/** Where the scene switches from the scores to the Ask a coach page. */
export const COACH_SPLIT = 310;

/** Held-out scores from npm run adaption -- compare (12 takes of unseen songs, 15 Dec 2026). */
const ROWS = [
  { name: 'Coach agent on Adaption', sub: 'DeepSeek V4.1 Flash · reads the take, places breaths', score: 0.941, win: true },
  { name: 'Qwen3.5-4B, on your laptop', sub: 'served by Ollama · free · offline', score: 0.909, win: false },
  { name: 'Rule coach', sub: 'built into Breath Map', score: 0.851, win: false },
];

const Scores: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{ padding: '210px 180px', fontFamily: F.sans, color: C.text }}>
      <div style={{ fontFamily: F.mono, color: C.gold, letterSpacing: 6, fontSize: 24, opacity: ease(f, 0, 14) }}>BUILT WITH ADAPTION</div>
      <div style={{ fontFamily: F.display, fontSize: 92, fontWeight: 700, lineHeight: 1.05, marginTop: 18, opacity: ease(f, 4, 22), transform: `translateY(${(1 - ease(f, 4, 22)) * 30}px)` }}>
        The best plans come from <span style={{ backgroundImage: GRAD, WebkitBackgroundClip: 'text', color: 'transparent', fontStyle: 'italic' }}>Adaption</span>
      </div>
      <div style={{ marginTop: 64, display: 'flex', flexDirection: 'column', gap: 30 }}>
        {ROWS.map((r, i) => {
          const t = ease(f, 30 + i * 14, 70 + i * 14);
          const w = ((r.score - 0.7) / 0.25) * 100 * t;
          return (
            <div key={r.name} style={{ display: 'grid', gridTemplateColumns: '560px 1fr 150px', alignItems: 'center', gap: 32, opacity: ease(f, 26 + i * 14, 40 + i * 14) }}>
              <div>
                <div style={{ fontSize: 36, fontWeight: r.win ? 700 : 500 }}>{r.name}</div>
                <div style={{ fontSize: 22, color: C.muted, marginTop: 4 }}>{r.sub}</div>
              </div>
              <div style={{ height: 30, borderRadius: 15, background: C.panel }}>
                <div style={{ height: '100%', width: `${w}%`, borderRadius: 15, background: r.win ? `linear-gradient(90deg, ${C.belly}, ${C.lilac})` : C.faint, boxShadow: r.win ? `0 0 30px ${C.belly}66` : 'none' }} />
              </div>
              <div style={{ fontFamily: F.display, fontSize: 54, fontWeight: 700, color: r.win ? C.belly : C.text, textAlign: 'right' }}>{(r.score * t).toFixed(3)}</div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 56, fontSize: 26, color: C.muted, opacity: ease(f, 110, 130) }}>
        Plan quality on 12 takes of songs no coach had seen · beats the rule coach on 92% of takes
      </div>
    </AbsoluteFill>
  );
};

/** Ask a coach (shots/ask-coach-hindi.png, 1440×900 CSS px): the Q&A Adaption invented, in Hindi. */
const AskCoachShot: React.FC = () => {
  const f = useCurrentFrame();
  const d = SHOTS.coach.dur - COACH_SPLIT;
  const z = 1.02 + 0.12 * ease(f, 0, d);
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Img src={staticFile('shots/ask-coach-hindi.png')} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${z}) translateY(${-40 * ease(f, 0, d)}px)`, transformOrigin: '30% 55%', opacity: ease(f, 0, 12) }} />
      <Scrim />
      <StepCaption label="ASK A COACH · MADE WITH ADAPTION" text="Breath questions answered in six languages." at={8} out={d - 2} />
    </AbsoluteFill>
  );
};

export const CoachScene: React.FC = () => (
  <AbsoluteFill>
    <Sequence durationInFrames={COACH_SPLIT}><Scores /></Sequence>
    <Sequence from={COACH_SPLIT}><AskCoachShot /></Sequence>
  </AbsoluteFill>
);
