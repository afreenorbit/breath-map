/**
 * Turns each URSing song that has saved Presage traces into a small test fixture:
 * the traces plus the loudness envelope of the isolated vocal track (not the audio itself).
 * The accuracy check (npm run quality) and CI score these, so no clip or Presage key is needed there.
 *
 *   npm run ursing:check -- --dir scripts/ursing/clips/data/<SONG> --save-traces scripts/ursing/out/<song>.json
 *   npm run ursing:fixture            (every song in scripts/ursing/clips/data with traces in scripts/ursing/out)
 *
 * Data: URSing dataset (Zenodo 10.5281/zenodo.6404999), CC BY 4.0.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { rmsFromFile } from '../../server/eval/clipCheck.js';
import type { TracePoint } from '../../shared/types.js';
import type { UrsingFixture } from '../../server/eval/accuracy.js';


const DATA = 'scripts/ursing/clips/data';
const OUT = 'scripts/ursing/out';
const FIX = 'test/fixtures';
const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

async function main() {
  if (!existsSync(DATA)) throw new Error(`No clips in ${DATA}. Fetch some with npm run ursing:fetch.`);
  mkdirSync(FIX, { recursive: true });
  const traces = existsSync(OUT) ? readdirSync(OUT).filter((f) => f.endsWith('.json')) : [];
  let made = 0;
  for (const song of readdirSync(DATA)) {
    const vocal = readdirSync(path.join(DATA, song)).find((f) => /vocal|voice|solo|sing/i.test(f) && /\.(wav|flac)$/i.test(f));
    const tr = traces.find((f) => f.toLowerCase().startsWith(song.toLowerCase()));
    if (!vocal || !tr) { console.log(`${song}: ${!vocal ? 'no vocal track' : 'no saved Presage traces'}, skipped`); continue; }
    const t = JSON.parse(readFileSync(path.join(OUT, tr), 'utf8'));
    if ((t.chest?.length ?? 0) + (t.belly?.length ?? 0) < 20) { console.log(`${song}: Presage found no breathing (chest out of frame?), skipped`); continue; }
    const watched = Math.max(t.chest.at(-1)?.t ?? 0, t.belly.at(-1)?.t ?? 0) + 1;
    const rms = (await rmsFromFile(path.join(DATA, song, vocal))).filter((p) => t.epoch || p.t <= watched);
    const fx: UrsingFixture = {
      song, source: 'URSing dataset, Zenodo 10.5281/zenodo.6404999', license: 'CC BY 4.0', epoch: Boolean(t.epoch),
      chest: t.chest.map((p: TracePoint) => ({ t: round(p.t, 3), v: round(p.v, 6) })),
      belly: t.belly.map((p: TracePoint) => ({ t: round(p.t, 3), v: round(p.v, 6) })),
      vocalRms: rms.map((p) => ({ t: p.t, rms: round(p.rms, 5) })),
    };
    const file = path.join(FIX, `ursing-${song.toLowerCase()}.json`);
    writeFileSync(file, JSON.stringify(fx));
    console.log(`${song}: ${fx.chest.length} chest, ${fx.belly.length} belly, ${fx.vocalRms.length} loudness samples -> ${file}`);
    made++;
  }
  console.log(`\n${made} fixture(s) written.`);
}

main().catch((e) => { console.error(`Failed: ${e instanceof Error ? e.message : e}`); process.exit(1); });
