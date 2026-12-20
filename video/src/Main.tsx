import React from 'react';
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile } from 'remotion';
import { Brand } from './Intro';
import { LiveScene } from './Live';
import { DrillsScene, InvisiblePage, LyricsScene, ProgressScene, ReportScene, TeacherScene, WhoScene } from './Pages';
import { TestScene } from './Test';
import { Hook, PitchApps, Stat } from './Story';
import { Outro } from './Outro';
import { CoachScene } from './Coach';
import { Backdrop, SceneFade, StepCaption, useFonts } from './theme';
import { CUT, FPS, SFX, SHOTS, TAKE_T0, TOTAL, VO, singing, voActive } from './timeline';

const Invisible: React.FC = () => (
  <AbsoluteFill>
    <Sequence durationInFrames={CUT.invisiblePage}><PitchApps /></Sequence>
    <Sequence from={CUT.invisiblePage - 6}><InvisiblePage /></Sequence>
  </AbsoluteFill>
);
const Live: React.FC = () => (
  <AbsoluteFill>
    <LiveScene dur={SHOTS.live.dur} />
    <StepCaption label="TESTED ON A REAL SINGER" text="Chest and belly, read from the video while she sings." at={20} out={SHOTS.live.dur - 4} />
  </AbsoluteFill>
);

export type MainProps = { bgm: boolean };

const scenes: [keyof typeof SHOTS, React.FC][] = [
  ['hook', Hook], ['invisible', Invisible], ['teacher', TeacherScene], ['stat', Stat], ['brand', Brand],
  ['live', Live], ['test', TestScene], ['report', ReportScene], ['lyrics', LyricsScene], ['drills', DrillsScene], ['coach', CoachScene], ['progress', ProgressScene], ['who', WhoScene], ['outro', Outro],
];

export const Main: React.FC<MainProps> = ({ bgm }) => {
  useFonts();
  return (
    <AbsoluteFill style={{ background: '#140f1f' }}>
      <Backdrop />
      {scenes.map(([k, S]) => {
        const s = SHOTS[k];
        const text = k === 'hook' || k === 'invisible' || k === 'stat' || k === 'brand' || k === 'outro';
        return (
          <Sequence key={k} from={s.from} durationInFrames={s.dur} name={k}>
            {text ? <S /> : <SceneFade dur={s.dur}><S /></SceneFade>}
          </Sequence>
        );
      })}
      {VO.map((v) => (
        <Sequence key={v.file} from={v.from} durationInFrames={Math.ceil(v.sec * FPS) + 4} name={`vo ${v.file}`}>
          <Audio src={staticFile(`vo/${v.file}.mp3`)} volume={1} />
        </Sequence>
      ))}
      {SFX.map((s, i) => (
        <Sequence key={i} from={s.from} durationInFrames={s.dur ?? 60} name={`sfx ${s.note}`}>
          <Audio src={staticFile(`audio/${s.src}.mp3`)} volume={s.volume} />
        </Sequence>
      ))}
      <Sequence from={SHOTS.live.from} durationInFrames={SHOTS.live.dur} name="her real voice">
        <Audio src={staticFile('audio/take.mp3')} startFrom={TAKE_T0 * FPS} volume={(f) => {
          const g = f + SHOTS.live.from;
          const edge = interpolate(f, [0, 12, SHOTS.live.dur - 14, SHOTS.live.dur], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return edge * (singing(g) ? 1 : 0.15);
        }} />
      </Sequence>
      {bgm ? (
        <Audio
          src={staticFile('audio/bgm.mp3')}
          volume={(f) => {
            const edge = interpolate(f, [0, 45, TOTAL - 75, TOTAL], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
            return edge * (singing(f) ? 0.04 : voActive(f) ? 0.13 : 0.26);
          }}
        />
      ) : null}
    </AbsoluteFill>
  );
};
