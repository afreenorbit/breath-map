/**
 * The whole "analyse a take" pipeline as one Sentry trace:
 *   breath_map.analyze_take
 *   ├─ breath_map.transcribe        (Groq Whisper word timings, when audio is present)
 *   ├─ breath_map.breath_analysis   (phrases, inhales timed with the mic, run-outs; reading quality as attributes + metrics)
 *   └─ gen_ai.invoke_agent          (the coach agent, with its model and tool spans)
 * Without SENTRY_DSN these spans are no-ops.
 */
import * as Sentry from '@sentry/node';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { RawSession } from '../shared/types.js';
import { config, features } from './config.js';
import { analyze } from './analysis/analyze.js';
import { transcribeWords } from './transcribe.js';
import { runCoachAgent } from './coach/agent.js';
import { ruleCoach } from './coach/fallback.js';
import { recordAnalysis } from './observe.js';

export async function analyzeTake(s: RawSession, opts: { agent: boolean }) {
  return Sentry.startSpan(
    { name: 'analyze take', op: 'breath_map.analyze_take', attributes: { 'breath_map.session_id': s.id, 'breath_map.source': s.source, 'breath_map.simulated': !!s.simulated, 'breath_map.duration_sec': s.durationSec } },
    async (root) => {
      if (!s.words && s.audioFile && features().transcription) {
        await Sentry.startSpan({ name: 'transcribe sung words', op: 'breath_map.transcribe', attributes: { 'gen_ai.request.model': config.whisperModel } }, async (span) => {
          const audio = await readFile(fileURLToPath(new URL(`audio/${s.audioFile}`, config.dataDir)));
          span.setAttribute('breath_map.audio_bytes', audio.byteLength);
          s.words = (await transcribeWords(audio, s.audioFile!, s.lyrics)) ?? undefined;
          span.setAttribute('breath_map.words', s.words?.length ?? 0);
          if (!s.words) span.setStatus({ code: 2, message: 'no words returned' });
        });
      }
      s.analysis = Sentry.startSpan({ name: 'breath analysis', op: 'breath_map.breath_analysis' }, (span) => {
        const a = analyze(s);
        span.setAttributes({
          'breath_map.chest_samples': s.chest.length,
          'breath_map.belly_samples': s.belly.length,
          'breath_map.loudness_samples': s.rms.length,
          'breath_map.has_breathing': a.hasBreathing,
          'breath_map.orientation_flipped': a.orientationFlipped,
          'breath_map.phrases': a.phrases.length,
          'breath_map.breaths': a.stats.breaths,
          'breath_map.ran_out': a.stats.ranOutCount,
          'breath_map.catch_breaths': a.stats.catchBreaths,
          'breath_map.belly_share': a.stats.bellyShare,
          'breath_map.alignment': a.alignment,
          'breath_map.presage_hints': (s.hints ?? []).length,
          'breath_map.breaths_timed_by_mic': a.quality?.timedByMic ?? 0,
          'breath_map.reading_coverage': a.quality?.coverage ?? 0,
          'breath_map.reading_level': a.quality?.level ?? 'none',
        });
        recordAnalysis(a, s.source, s.durationSec);
        return a;
      });
      s.coach = opts.agent ? await runCoachAgent(s.id, s.analysis) : ruleCoach(s.analysis);
      root.setAttributes({ 'breath_map.coach': s.coach.by, 'breath_map.marks': s.coach.marks.length, 'breath_map.drills': s.coach.drills.length });
      return s;
    },
  );
}
