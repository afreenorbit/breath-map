/**
 * "Ask a coach": singer breathing Q&A that Adaption's Adaptive Data invented (and translated into five languages)
 * for the coach's training set, shipped with the app as server/adaption/coach-qa.json.
 */
import { readFileSync } from 'node:fs';
import type { CoachQa } from '../../shared/types.js';

let all: CoachQa[] | undefined;
const load = () => (all ??= JSON.parse(readFileSync(new URL('./coach-qa.json', import.meta.url), 'utf8')) as CoachQa[]);

export function coachQa(opts: { lang?: string; q?: string; limit?: number }) {
  const rows = load();
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.lang] = (counts[r.lang] ?? 0) + 1;
  const words = (opts.q ?? '').toLowerCase().split(/\s+/).filter((w) => w.length > 1);
  const hits = rows.filter((r) => (!opts.lang || r.lang === opts.lang) && words.every((w) => (r.q + ' ' + r.a).toLowerCase().includes(w)));
  return { total: rows.length, counts, matches: hits.length, items: hits.slice(0, Math.min(60, opts.limit ?? 24)) };
}
