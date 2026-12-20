// Writes video/src/test-data.json from the app's own scoring:
//  - one singer (the saved URSing 60 s session): her voice, the silent gaps, camera-only breaths and camera + mic breaths
//  - all URSing fixtures: camera alone vs camera + mic vs the wrong-window control
//   npx tsx video/scripts/export-test.ts <sessionId>
import { readFileSync, writeFileSync } from 'node:fs';
import { evaluate } from '../../server/eval/clipCheck.js';
import { loadFixtures, pooled, songAccuracy } from '../../server/eval/accuracy.js';
const s = JSON.parse(readFileSync(`data/sessions/${process.argv[2]}.json`, 'utf8'));
const r = evaluate(s.chest, s.belly, s.rms, { searchOffset: false });
const tol = 0.3;
const inGap = (t: number) => r.gaps.some((g) => t >= g.start - tol && t <= g.end + tol);
const pts = (xs: { start: number; via?: string }[]) => xs.map((i) => ({ t: +i.start.toFixed(2), inGap: inGap(i.start), mic: i.via === 'camera+mic' }));
const rows = loadFixtures().map(songAccuracy);
const p = pooled(rows);
const out = {
  duration: r.duration,
  rms: s.rms.filter((_: unknown, i: number) => i % 3 === 0).map((q: { t: number; rms: number }) => [+q.t.toFixed(2), +q.rms.toFixed(4)]),
  gaps: r.gaps.map((g) => [+g.start.toFixed(2), +g.end.toFixed(2)]),
  camera: pts(r.camera), fused: pts(r.inhales),
  cameraScore: r.cameraScore, fusedScore: r.score,
  singers: rows.map((x) => ({ song: x.song, camera: x.camera.recall, fused: x.fused.recall, cameraPrec: x.camera.precision, fusedPrec: x.fused.precision })),
  pooled: { seconds: p.seconds, camera: p.camera, fused: p.fused, control: p.control.recall },
};
writeFileSync('video/src/test-data.json', JSON.stringify(out));
console.log('one singer', r.cameraScore.gapsWithInhale + '/' + r.gaps.length, '->', r.score.gapsWithInhale + '/' + r.gaps.length, r.score.inhalesInGaps + '/' + r.score.inhales);
console.log('pooled', JSON.stringify(out.pooled)); console.log(out.singers.map((x) => `${x.song} ${x.camera}->${x.fused}`).join(' | '));
