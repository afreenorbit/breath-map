/**
 * What the Adaption training run has produced so far, read from data/adaption/ for the Coach training page.
 * Only counts, ids, scores and one example of each row type: never a key.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { config } from '../config.js';
import type { TrainingStatus } from '../../shared/types.js';

export type { TrainingStatus };


const dir = () => fileURLToPath(new URL('adaption/', config.dataDir));
const lines = (name: string) => { const f = path.join(dir(), name); return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean) : []; };
const json = <T>(name: string): T | null => { const f = path.join(dir(), name); try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) as T : null; } catch { return null; } };
const clip = (s: string, n = 600) => (s.length > n ? s.slice(0, n) + '…' : s);

/** A rough language tag from the script, for the invented rows' mix. */
export function lang(s: string) {
  if (/[\u0900-\u097F]/.test(s)) return 'hi';
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(s)) return 'ja';
  const score = (re: RegExp) => (s.match(re) ?? []).length;
  const pt = score(/ção|ções|[ãõ]|\b(você|não|uma|para|respiração|como|meu|minha|é|eu)\b/gi);
  const es = score(/ción|[ñ¿¡]|\b(usted|una|para|respiración|cómo|mi|es|yo|el|los|del|pero)\b/gi);
  const fr = score(/[èêàùâîôûœ]|\b(je|vous|les|des|une|est|pour|respiration|comment|mon|ma|que|et|pas)\b/gi);
  const en = score(/\b(the|and|you|your|is|to|my|how|breath|breathing|what|of)\b/gi);
  const best = Object.entries({ en, pt, es, fr }).sort((a, b) => b[1] - a[1])[0];
  return best[0];
}

export function trainingStatus(): TrainingStatus {
  const teacher = lines('distilled.jsonl').map((l) => JSON.parse(l) as { prompt: string; completion: string; source: string });
  const invented = lines('invented.jsonl').map((l) => JSON.parse(l) as { prompt: string; completion: string });
  const scores = teacher.map((r) => Number(r.source.split(':')[2])).filter(Number.isFinite);
  const inventedLanguages: Record<string, number> = {};
  for (const r of invented) { const k = lang(r.prompt); inventedLanguages[k] = (inventedLanguages[k] ?? 0) + 1; }
  const ck = path.join(dir(), 'coach-checkpoint.tgz');
  const st = json<TrainingStatus['state']>('state.json') ?? {};
  const pick = (r?: { prompt: string; completion: string }) => (r ? { prompt: clip(r.prompt), completion: clip(r.completion) } : undefined);
  return {
    rows: { singerUp: lines('feedback.jsonl').length, singerDown: lines('feedback-down.jsonl').length, teacher: teacher.length, invented: invented.length, training: lines('training.jsonl').length },
    teacherScore: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 1000) / 1000 : null,
    inventedLanguages,
    examples: { teacher: teacher[0] ? { prompt: clip(teacher[0].prompt), completion: teacher[0].completion } : undefined, invented: pick(invented.find((r) => lang(r.prompt) === 'en') ?? invented[0]) },
    state: { inventId: st.inventId, trainDatasetId: st.trainDatasetId, runId: st.runId, runModel: st.runModel, lastInvent: st.lastInvent, lastRun: st.lastRun },
    training: lastTrainLine(),
    checkpoint: existsSync(ck) ? { bytes: statSync(ck).size, at: statSync(ck).mtime.toISOString() } : null,
    quality: json('quality.json'),
  };
}

/** "  running: 1/3 iterations, best win rate 0.0694" → its parts. */
function lastTrainLine(): TrainingStatus['training'] {
  const ls = lines('train.log').filter((l) => /\d+\/\d+ iterations/.test(l));
  const m = ls.at(-1)?.match(/(\w+): (\d+)\/(\d+) iterations, best win rate ([\d.]+|–)/);
  return m ? { status: m[1], iterations: Number(m[2]), maxIterations: Number(m[3]), bestWinRate: m[4] === '–' ? null : Number(m[4]) } : null;
}
