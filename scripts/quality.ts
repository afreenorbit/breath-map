/**
 * Breath-finding accuracy check, for people and for CI.
 * Scores every URSing fixture in test/fixtures, prints the table, and with SENTRY_DSN set reports
 * to Sentry: one trace per run (attributes per song), metrics per release, and an error issue
 * when the finder falls below its floors, so a code change that hurts breath detection alerts like a crash.
 *
 *   npm run quality
 */
import * as Sentry from '@sentry/node';
import { appendFileSync } from 'node:fs';
import { loadFixtures, markdownTable, pooled, regressions, songAccuracy, FLOORS } from '../server/eval/accuracy.js';

const fixtures = loadFixtures();
if (!fixtures.length) { console.error('No fixtures in test/fixtures. Run npm run ursing:fixture first.'); process.exit(1); }

const rows = fixtures.map(songAccuracy);
const p = pooled(rows);
const bad = regressions(p);
const table = markdownTable(rows);
const commit = process.env.GITHUB_SHA?.slice(0, 7) ?? 'local';

Sentry.startSpan({ name: 'breath accuracy check', op: 'breath_map.quality_check', forceTransaction: true, attributes: { 'breath_map.commit': commit, 'breath_map.songs': p.songs, 'breath_map.seconds': p.seconds } }, (span) => {
  for (const r of rows) {
    span.setAttributes({
      [`breath_map.${r.song}.recall_camera`]: r.camera.recall, [`breath_map.${r.song}.recall_fused`]: r.fused.recall,
      [`breath_map.${r.song}.precision_fused`]: r.fused.precision, [`breath_map.${r.song}.recall_control`]: r.control.recall,
    });
  }
  span.setAttributes({ 'breath_map.recall': p.fused.recall, 'breath_map.precision': p.fused.precision, 'breath_map.recall_camera_only': p.camera.recall, 'breath_map.recall_control': p.control.recall, 'breath_map.regressed': bad.length > 0 });
  const attributes = { commit };
  Sentry.metrics.gauge('breath_map.eval.recall', p.fused.recall, { unit: 'ratio', attributes });
  Sentry.metrics.gauge('breath_map.eval.precision', p.fused.precision, { unit: 'ratio', attributes });
  Sentry.metrics.gauge('breath_map.eval.recall_camera_only', p.camera.recall, { unit: 'ratio', attributes });
  Sentry.metrics.gauge('breath_map.eval.recall_control', p.control.recall, { unit: 'ratio', attributes });
  if (bad.length) {
    Sentry.withScope((scope) => {
      scope.setFingerprint(['breath-accuracy-regressed']);
      scope.setTags({ 'breath_map.commit': commit });
      scope.setContext('accuracy', { ...p.fused, control: p.control.recall, floors: FLOORS, problems: bad });
      Sentry.captureMessage(`Breath detection regressed: ${bad.join('; ')}`, 'error');
    });
  }
});

const pc = (x: number) => `${Math.round(x * 100)}%`;
const report = [
  `## Breath-finding accuracy (${p.songs} URSing song${p.songs > 1 ? 's' : ''}, ${p.seconds} s)`, '', table, '',
  `Camera + microphone: ${pc(p.fused.recall)} of silent gaps have a breath (camera alone ${pc(p.camera.recall)}, wrong-window control ${pc(p.control.recall)}); ${pc(p.fused.precision)} of breaths start in a silent gap.`,
  bad.length ? `\n**Regressed:** ${bad.join('; ')}` : `\nAbove the floors (gaps ${pc(FLOORS.recall)}, precision ${pc(FLOORS.precision)}, ${FLOORS.overControl * 100} points over the control).`,
].join('\n');
console.log(report);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + '\n');

await Sentry.flush(5000);
process.exit(bad.length ? 1 : 0);
