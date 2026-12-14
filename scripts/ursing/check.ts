/**
 * Rochester clip check: runs Presage on a URSing video and compares the breaths it
 * finds with the silent gaps in the same singer's isolated vocal track.
 *
 *   npm run ursing:check -- --video <clip.mp4> --vocal <vocal.wav>
 *   npm run ursing:check -- --dir scripts/ursing/clips/<song folder>     (finds the files)
 *   npm run ursing:check -- --gaps-only --vocal <vocal.wav>              (no Presage key needed)
 *   add --save-traces out.json to keep Presage's output, --traces out.json to reuse it (no credits)
 *   add --save-session to open the result in the app as a report
 *
 * Data: URSing dataset (Zenodo 10.5281/zenodo.6404999), CC BY 4.0.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { rmsFromFile, breathGaps, evaluate } from '../../server/eval/clipCheck.js';
import { findPhrases } from '../../server/analysis/phrases.js';
import { runPresageOnFile } from '../../server/presage/file.js';
import { analyze } from '../../server/analysis/analyze.js';
import { ruleCoach } from '../../server/coach/fallback.js';
import { newId, saveSession } from '../../server/store.js';
import type { RawSession, TracePoint } from '../../shared/types.js';

const { values: a } = parseArgs({
  options: {
    video: { type: 'string' }, vocal: { type: 'string' }, dir: { type: 'string' },
    'gaps-only': { type: 'boolean', default: false }, traces: { type: 'string' }, 'save-traces': { type: 'string' },
    'save-session': { type: 'boolean', default: false }, 'max-seconds': { type: 'string' },
  },
});

function findFiles(dir: string) {
  const all: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = path.join(d, f); statSync(p).isDirectory() ? walk(p) : all.push(p); } };
  walk(dir);
  const video = all.filter((f) => /\.(mp4|mov|avi|mkv)$/i.test(f)).sort((x, y) => statSync(x).size - statSync(y).size)[0];
  const auds = all.filter((f) => /\.(wav|flac)$/i.test(f));
  const vocal = auds.find((f) => /vocal|voice|solo|sing/i.test(path.basename(f))) ?? auds[0];
  return { video, vocal };
}

async function main() {
  let { video, vocal } = a;
  if (a.dir) ({ video = video, vocal = vocal } = findFiles(a.dir));
  if (!vocal && video) vocal = video; // fall back to the video's own audio (includes accompaniment)
  if (!vocal) throw new Error('Give --vocal <file> (or --dir <song folder>).');
  console.log(`Voice track: ${path.basename(vocal)}`);
  const rms = await rmsFromFile(vocal);
  const dur = rms.at(-1)?.t ?? 0;
  const phrases = findPhrases(rms, dur);
  const gaps = breathGaps(phrases, 0.2, dur);
  console.log(`  ${dur.toFixed(1)}s of audio, ${phrases.length} sung phrases, ${gaps.length} breath gaps`);
  if (a['gaps-only']) return;

  let chest: TracePoint[], belly: TracePoint[], epoch = false;
  if (a.traces) {
    ({ chest, belly, epoch = false } = JSON.parse(readFileSync(a.traces, 'utf8')));
    console.log(`Reusing saved Presage traces from ${a.traces}`);
  } else {
    if (!video) throw new Error('Give --video <file> to run Presage (or --gaps-only).');
    console.log(`Running Presage on ${path.basename(video)} (this uses Presage credits)…`);
    const maxMs = a['max-seconds'] ? Number(a['max-seconds']) * 1000 : undefined;
    const r = await runPresageOnFile(video, { maxDurationMs: maxMs });
    chest = r.chest; belly = r.belly; epoch = r.epochTimestamps;
    if (r.errors.length) console.log(`  Presage errors: ${r.errors.slice(0, 3).join(' | ')}`);
    if (r.hints.length) console.log(`  Presage hints: ${[...new Set(r.hints)].slice(0, 3).join(' | ')}`);
    if (a['save-traces']) writeFileSync(a['save-traces'], JSON.stringify({ chest, belly, epoch }));
  }
  console.log(`  ${chest.length} chest and ${belly.length} belly samples`);
  if (chest.length + belly.length < 20) throw new Error('Presage returned almost no breathing data. Check the hints above (chest visible? light?).');

  // Score only the part of the song Presage watched (--max-seconds), or gaps it never saw count as misses.
  const watched = Math.max(chest.at(-1)?.t ?? 0, belly.at(-1)?.t ?? 0) + 1;
  const heard = epoch ? rms : rms.filter((p) => p.t <= watched);
  if (heard.length < rms.length) console.log(`  Scoring the first ${Math.round(watched)} s, the part Presage watched`);
  const r = evaluate(chest, belly, heard, { searchOffset: epoch });
  const s = r.score;
  console.log('\nResult');
  console.log(`  Breaths found by Presage: ${s.inhales}`);
  console.log(`  Breaths that started while the voice was silent: ${s.inhalesInGaps} (${Math.round(s.precision * 100)}%)`);
  console.log(`  Silent gaps that had a breath in them: ${s.gapsWithInhale} of ${s.gaps} (${Math.round(s.recall * 100)}%)`);
  if (s.offsetSec) console.log(`  Clock offset applied: ${s.offsetSec}s`);

  if (a['save-session']) {
    const shift = (p: TracePoint) => ({ t: p.t + s.offsetSec, v: p.v });
    const sess: RawSession = {
      id: newId(), createdAt: new Date().toISOString(), title: `URSing: ${path.basename(path.dirname(video ?? vocal))}`,
      lyrics: '', source: 'file', durationSec: r.duration, chest: chest.map(shift), belly: belly.map(shift), breathingRate: [], rms: heard,
    };
    sess.analysis = analyze(sess);
    sess.coach = ruleCoach(sess.analysis);
    await saveSession(sess);
    console.log(`\nSaved as a session. Open http://localhost:5173/#/report/${sess.id}`);
  }
}

main().catch((e) => { console.error(`\nFailed: ${e instanceof Error ? e.message : e}`); process.exit(1); });
void existsSync;
