import React from 'react';
import { Composition } from 'remotion';
import { Main } from './Main';
import { FPS, TOTAL } from './timeline';
import { SENTRY_TOTAL, SentryCut } from './cuts/sentry/SentryCut';
import { PRESAGE_TOTAL, PresageCut } from './cuts/presage/PresageCut';

export const Root: React.FC = () => (
  <>
  <Composition id="BreathMap" component={Main} durationInFrames={TOTAL} fps={FPS} width={1920} height={1080} defaultProps={{ bgm: true }} />
    <Composition id="SentryCut" component={SentryCut} durationInFrames={SENTRY_TOTAL} fps={30} width={1920} height={1080} defaultProps={{ bgm: true }} />
    <Composition id="PresageCut" component={PresageCut} durationInFrames={PRESAGE_TOTAL} fps={30} width={1920} height={1080} defaultProps={{ bgm: true }} />
  </>
);
