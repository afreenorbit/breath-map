/**
 * Breath Map × Adaption: build a coach that learns from singers.
 *
 *   npm run adaption -- feedback                 singers' 👍 advice → data/adaption/feedback.jsonl (free, local)
 *   npm run adaption -- distill  --takes 300     the hosted coach agent coaches simulated takes; the plans that
 *                                                pass our checks → data/adaption/distilled.jsonl (hosted-model credits)
 *   npm run adaption -- invent   --rows 1000     Adaptive Data invents singer breath Q&A, some translated
 *                                                → data/adaption/invented.jsonl (free estimate first, --max-credits cap)
 *   npm run adaption -- train    [--yes]         merge → upload → AutoScientist trains a small coach → checkpoint
 *   npm run adaption -- compare  --model A --model B   score coaches on held-out songs, report to Sentry
 *   npm run adaption -- domains                  list Adaptive Data's domain codes (free)
 *
 * Every command takes --dry-run: it prints what it would send and spends nothing.
 * Key: ADAPTION_KEY in .env. Never put it in code, chat or a commit.
 */
import * as Sentry from '@sentry/node';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { config } from '../../server/config.js';
import { AdaptionApi, type AutoscientistRequest } from '../../server/adaption/api.js';
import { planFromReport, planPrompt } from '../../server/adaption/plan.js';
import { scorePlan, type PlanScore } from '../../server/adaption/score.js';
import { chatOnce, type ChatTarget } from '../../server/adaption/chat.js';
import { simulatedTake, TRAIN_SONGS, HELD_OUT_SONGS } from '../../server/adaption/takes.js';
import { analyze } from '../../server/analysis/analyze.js';
import { ruleCoach } from '../../server/coach/fallback.js';
import { listSessions, loadSession } from '../../server/store.js';

const { positionals, values: opt } = parseArgs({
  allowPositionals: true,
  options: {
    'dry-run': { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
    takes: { type: 'string', default: '300' },
    concurrency: { type: 'string', default: '4' },
    'min-score': { type: 'string', default: '0.85' },
    rows: { type: 'string', default: '1000' },
    languages: { type: 'string', default: 'hi,es,fr,pt,ja' },
    'sample-rate': { type: 'string', default: '0.2' },
    'max-credits': { type: 'string' },
    domains: { type: 'string' },
    model: { type: 'string', multiple: true },
    'train-model': { type: 'string', default: 'meta-llama/Llama-3.2-3B-Instruct' },
    'max-iterations': { type: 'string', default: '3' },
    augment: { type: 'string', default: '0' },
    'plan-weight': { type: 'string', default: '1' },
    'min-rows': { type: 'string', default: '1000' },
    resume: { type: 'boolean', default: false },
    seeds: { type: 'string', default: '6' },
  },
});

const dir = fileURLToPath(new URL('adaption/', config.dataDir));
const file = (name: string) => path.join(dir, name);
const statePath = file('state.json');
type State = { uploads?: Record<string, string>; inventId?: string; trainDatasetId?: string; trainHash?: string; runId?: string; runModel?: string;
  /** Kept after a step finishes, so the Coach training page and the next session can see what ran. */
  lastInvent?: { id: string; rows: number; estimatedCredits?: number; at: string }; lastRun?: { id: string; model?: string; bestWinRate?: number | null; iterations?: number; at: string } };
const state = (): State => (existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {});
const save = (s: State) => { mkdirSync(dir, { recursive: true }); writeFileSync(statePath, JSON.stringify(s, null, 2)); };
const num = (k: keyof typeof opt) => Number(opt[k]);
const dry = opt['dry-run'];
const say = (s = '') => console.log(s);
/** Only tests shorten the polling interval. */
const pollMs = Number(process.env.ADAPTION_POLL_MS) || undefined;

/** One training row. `source` stays in our files for counting; only prompt and completion are uploaded. */
interface Row { prompt: string; completion: string; source: string }
const readRows = (name: string): Row[] => (existsSync(file(name)) ? readFileSync(file(name), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
const writeRows = (name: string, rows: Row[]) => { mkdirSync(dir, { recursive: true }); writeFileSync(file(name), rows.map((r) => JSON.stringify(r)).join('\n') + (rows.length ? '\n' : '')); };

function api() { return new AdaptionApi(config.adaptionApiKey, config.adaptionBaseUrl); }

// ---------- 1. Singers' feedback → rows

async function feedback() {
  const up: Row[] = [], down: Row[] = [];
  for (const s of await listSessions()) {
    const full = await loadSession(s.id);
    const fb = full?.coach?.feedback;
    if (!full?.analysis || !full.coach || !fb) continue;
    const row = { prompt: planPrompt(full.analysis), completion: JSON.stringify(planFromReport(full.coach)), source: `singer_${fb.vote}:${full.id}` };
    (fb.vote === 'up' ? up : down).push(row);
  }
  writeRows('feedback.jsonl', up);
  writeRows('feedback-down.jsonl', down);
  say(`Singer feedback: ${up.length} 👍 plans → feedback.jsonl (training), ${down.length} 👎 plans → feedback-down.jsonl (kept out of training).`);
  say(`Folder: ${dir}`);
  return { up: up.length, down: down.length };
}

// ---------- 2. The hosted coach agent teaches: plans that pass our checks become rows

async function distill() {
  if (!config.adaptionApiKey) throw new Error('ADAPTION_KEY is not set in .env.');
  // The teacher is the tool-using agent on Adaption's hosted model, never a trained coach.
  config.coachProvider = 'adaption';
  config.adaptionTrainedUrl = '';
  const takes = num('takes'), conc = Math.max(1, num('concurrency')), minScore = num('min-score');
  const cap = opt['max-credits'] !== undefined ? Number(opt['max-credits']) : 5;
  const done = new Set(readRows('distilled.jsonl').map((r) => r.source));
  const todo = Array.from({ length: takes }, (_, i) => i).filter((i) => ![...done].some((s) => s.startsWith(`teacher:${i}:`)));
  say(`Teacher: ${config.adaptionModel} on Adaption, ${todo.length} of ${takes} simulated takes left, keep plans scoring ≥ ${minScore}, stop at ${cap} credits.`);
  if (dry) { say('Dry run: nothing sent.'); return; }
  const { runCoachAgent } = await import('../../server/coach/agent.js');
  let spent = 0, kept = 0, tried = 0;
  const queue = [...todo];
  const worker = async () => {
    for (let i = queue.shift(); i !== undefined; i = queue.shift()) {
      if (spent >= cap) return;
      const song = TRAIN_SONGS[i % TRAIN_SONGS.length];
      const a = analyze(simulatedTake(`teach-${i}`, song, 1000 + i));
      const r = await runCoachAgent(`teach-${i}`, a);
      tried++;
      spent += r.run?.costUsd ?? 0;
      if (r.by !== 'agent' || r.run?.outcome === 'failed') continue;
      const completion = JSON.stringify(planFromReport(r));
      const score = scorePlan(completion, a);
      if (score.total < minScore) continue;
      appendFileSync(file('distilled.jsonl'), JSON.stringify({ prompt: planPrompt(a), completion, source: `teacher:${i}:${score.total}` }) + '\n');
      kept++;
      if (tried % 10 === 0) say(`  ${tried} coached, ${kept} kept, ~${spent.toFixed(4)} credits`);
    }
  };
  mkdirSync(dir, { recursive: true });
  await Promise.all(Array.from({ length: conc }, worker));
  say(`Teacher done: ${tried} takes coached, ${kept} plans kept, ~${spent.toFixed(4)} credits (from ${config.adaptionModel}'s listed price).`);
  if (spent >= cap) say(`Stopped at the ${cap}-credit cap. Run again to continue where it stopped.`);
}

// ---------- 3. Adaptive Data invents singer breath Q&A, some of it translated

const INVENT_PROMPT = 'Questions that amateur singers, choir members and karaoke singers ask a voice coach about breathing while ' +
  'singing: running out of air at the end of a line, where to take a breath in a phrase, catch breaths and gasps, belly versus chest ' +
  'breathing, breath support, and practice drills such as hissing, lip trills and phrase ladders. Each answer is warm, practical and ' +
  'short, like a good teacher talking to a beginner. No medical advice: for pain or health worries the answer suggests a doctor or voice teacher.';

async function invent() {
  const languages = String(opt.languages).split(',').map((s) => s.trim()).filter(Boolean);
  const req = {
    name: 'breath-map-singer-breath-qa',
    training_type: 'instruction_dataset' as const,
    rows: num('rows'),
    dataset_prompt: INVENT_PROMPT,
    ...(opt.domains ? { domains: String(opt.domains).split(',') } : {}),
    ...(languages.length ? { translate: { languages, sample_rate: num('sample-rate') } } : {}),
  };
  const cap = opt['max-credits'] !== undefined ? Number(opt['max-credits']) : 150;
  say(`Invent: ${req.rows} rows${languages.length ? `, ${Math.round(num('sample-rate') * 100)}% also translated to ${languages.join(', ')}` : ''}; cap ${cap} credits.`);
  if (dry) { say(`Dry run. Would POST /datasets/invent with:\n${JSON.stringify(req, null, 2)}`); return; }
  const a = api();
  let id = state().inventId;
  if (!id) {
    const quote = await a.invent({ ...req, estimate: true });
    say(`Estimate (free): ${quote.estimated_credits} credits; ${quote.available_credits} available.`);
    if (quote.estimated_credits > cap) throw new Error(`Estimate ${quote.estimated_credits} is over the cap of ${cap}. Lower --rows or raise --max-credits.`);
    if (quote.estimated_credits > quote.available_credits) throw new Error('Not enough Adaption credits for this run.');
    const started = await a.invent({ ...req, idempotency_key: createHash('sha256').update(JSON.stringify(req)).digest('hex').slice(0, 32) });
    if (!started.id) throw new Error('Adaption did not return a dataset id.');
    id = started.id;
    save({ ...state(), inventId: id, lastInvent: { id, rows: req.rows, estimatedCredits: quote.estimated_credits, at: new Date().toISOString() } });
    say(`Started dataset ${id} (${started.status}).`);
  } else say(`Resuming dataset ${id}.`);
  const st = await a.waitDataset(id, { intervalMs: pollMs, onTick: (s) => { const p = (s as { status: string; progress?: { percent?: number | null } }); say(`  ${p.status}${p.progress?.percent != null ? ` ${p.progress.percent}%` : ''}`); } });
  if (st.status === 'failed') say(`Adaption reports the run failed (${st.error_data?.message ?? 'no reason given'}); keeping the rows it finished.`);
  const rows = parseInvented(await a.downloadJsonl(id));
  writeRows('invented.jsonl', rows);
  save({ ...state(), inventId: undefined });
  say(`Invented: ${rows.length} rows → invented.jsonl`);
}

/** Invented downloads carry the text in enhanced_prompt / enhanced_completion (docs: datasets/methods/invent). */
function parseInvented(jsonl: string): Row[] {
  return jsonl.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l) as Record<string, unknown>)
    .map((r) => ({ prompt: String(r.enhanced_prompt ?? r.prompt ?? ''), completion: String(r.enhanced_completion ?? r.completion ?? ''), source: 'invented' }))
    .filter((r) => r.prompt.trim() && r.completion.trim());
}

// ---------- 4. AutoScientist trains the coach

function trainingSet() {
  const fb = readRows('feedback.jsonl'), teach = readRows('distilled.jsonl'), inv = readRows('invented.jsonl');
  // A singer's 👍 is the strongest signal we have, so each one counts three times.
  // --plan-weight repeats the agent's plans too, so a few hundred of them are not drowned out by invented Q&A.
  const w = Math.max(1, Math.round(num('plan-weight')));
  const rows = [...fb, ...fb, ...fb, ...Array.from({ length: w }, () => teach).flat(), ...inv];
  return { rows, counts: { singerUp: fb.length, teacher: teach.length, planWeight: w, invented: inv.length, total: rows.length } };
}

async function train() {
  const a = dry ? undefined : api();
  let s = state();
  if (opt.resume || s.runId) {
    if (!s.runId) throw new Error('No AutoScientist run to resume.');
    if (!a) { say(`Dry run: would keep watching run ${s.runId}.`); return; }
    return watchRun(a, s.runId);
  }
  const { rows, counts } = trainingSet();
  const augment = num('augment');
  say(`Training rows: ${counts.total} (singer 👍 ×3: ${counts.singerUp * 3}, teacher plans: ${counts.teacher}${counts.planWeight > 1 ? ` ×${counts.planWeight}` : ''}, invented Q&A: ${counts.invented})${augment ? ` + ${augment} AutoScientist augmentation rows` : ''}.`);
  if (counts.total + augment < num('min-rows')) {
    throw new Error(`AutoScientist needs at least ${num('min-rows')} rows for small models (docs: Supported models). Run distill/invent for more, or add --augment ${num('min-rows') - counts.total}.`);
  }
  const jsonl = rows.map((r) => JSON.stringify({ prompt: r.prompt, completion: r.completion })).join('\n') + '\n';
  writeFileSync(file('training.jsonl'), jsonl);
  const hash = createHash('sha256').update(jsonl).digest('hex').slice(0, 32);
  const req: AutoscientistRequest = {
    dataset_id: s.trainHash === hash && s.trainDatasetId ? s.trainDatasetId : '(uploaded first)',
    model: String(opt['train-model']),
    training_method: 'instruction',
    data_format: 'chat',
    // Adaption stores uploaded rows as original_* / enhanced_* columns; AutoScientist trains on original_* (seen 15 Dec 2026).
    column_mapping: { prompt: 'original_prompt', completion: 'original_completion' },
    max_iterations: num('max-iterations'),
    ...(augment ? { augmentation_domain_rows: augment } : {}),
    idempotency_key: `breath-map-${hash}`,
  };
  if (!a) { say(`Dry run. Would upload training.jsonl (${jsonl.length} bytes) as a raw dataset, then POST /autoscientist with:\n${JSON.stringify(req, null, 2)}`); return; }

  if (s.trainHash !== hash || !s.trainDatasetId) {
    say('Uploading training.jsonl as a raw dataset (prompt / completion)…');
    const up = await a.uploadJsonl('breath-map-coach-training', jsonl, { prompt: 'prompt', completion: 'completion' });
    s = { ...state(), trainDatasetId: up.dataset_id, trainHash: hash };
    save(s);
  }
  const ds = await a.waitDataset(s.trainDatasetId!, { intervalMs: pollMs, onTick: (x) => say(`  dataset ${(x as { status: string }).status}`) });
  if (ds.status === 'failed') throw new Error(`Adaption could not ingest the rows: ${ds.error_data?.message ?? 'no reason given'}`);
  say(`Dataset ${s.trainDatasetId} ready: ${ds.row_count ?? '?'} rows.`);
  req.dataset_id = s.trainDatasetId!;
  const rec = await a.recommend(req.dataset_id, req.model, augment || undefined);
  say(`Recommended for ${rec.model} (free): ${JSON.stringify(rec.hyperparams)}`);
  const before = await a.invent({ rows: 1, dataset_prompt: INVENT_PROMPT, estimate: true }).catch(() => undefined);
  if (before) say(`Credits available now: ${before.available_credits}`);
  if (!opt.yes) {
    say('\nNot started. AutoScientist has no price estimate in the API, so check the cost in the Adaption app, then run again with --yes.');
    return;
  }
  const run = await a.train(req).catch(async (err) => {
    if (!/not in this dataset/i.test(String(err))) throw err;
    say('AutoScientist did not find the original_* columns; trying enhanced_*.');
    req.column_mapping = { prompt: 'enhanced_prompt', completion: 'enhanced_completion' };
    return a.train(req);
  });
  save({ ...state(), runId: run.id, runModel: run.model ?? req.model });
  say(`AutoScientist run ${run.id} started on ${run.model ?? req.model} (${run.status}, up to ${run.max_iterations} iterations, target win rate ${run.target_win_rate}).`);
  return watchRun(a, run.id);
}

async function watchRun(a: AdaptionApi, id: string) {
  const run = await a.waitRun(id, { intervalMs: pollMs, onTick: (r) => { const x = r as { status: string; iterations_completed: number; max_iterations: number; best_win_rate?: number | null }; say(`  ${x.status}: ${x.iterations_completed}/${x.max_iterations} iterations, best win rate ${x.best_win_rate ?? '–'}`); } });
  if (run.status !== 'succeeded') throw new Error(`AutoScientist run ${id} ended ${run.status}: ${run.error ?? 'no reason given'}`);
  say(`Trained. Best win rate ${run.best_win_rate} over the base model.`);
  if (!run.download_available) { say('The checkpoint is not downloadable yet; run `npm run adaption -- train --resume` later.'); return; }
  const tgz = await a.downloadModel(id);
  writeFileSync(file('coach-checkpoint.tgz'), tgz);
  save({ ...state(), runId: undefined, lastRun: { id, model: run.model ?? state().runModel, bestWinRate: run.best_win_rate, iterations: run.iterations_completed, at: new Date().toISOString() } });
  const credits = await a.invent({ rows: 1, dataset_prompt: INVENT_PROMPT, estimate: true }).catch(() => undefined);
  if (credits) say(`Credits available now: ${credits.available_credits}`);
  say(`Checkpoint (best iteration) → ${file('coach-checkpoint.tgz')}. See docs/adaption.md to serve it and set ADAPTION_TRAINED_URL.`);
}

// ---------- 5. Before / after: score coaches on songs no training row used

interface Coach { label: string; target?: ChatTarget; agent?: boolean }

/** rules | agent (the app's tool-using coach agent on Adaption) | adaption:<hosted model> | <model>@<OpenAI-compatible base URL> */
function parseCoach(spec: string): Coach {
  if (spec === 'rules') return { label: 'rules' };
  if (spec === 'agent') return { label: `agent:${config.adaptionModel}`, agent: true };
  if (spec.startsWith('adaption:')) return { label: spec, target: { url: config.adaptionBaseUrl, model: spec.slice(9), key: config.adaptionApiKey } };
  const at = spec.lastIndexOf('@');
  if (at > 0) {
    const url = spec.slice(at + 1);
    return { label: spec.slice(0, at), target: { url, model: spec.slice(0, at), key: url === config.adaptionTrainedUrl ? config.adaptionTrainedKey || undefined : undefined, noThink: true } };
  }
  throw new Error(`Unknown coach "${spec}". Use rules, adaption:<model> or <model>@<url>.`);
}

function heldOutTakes(seeds: number) {
  return HELD_OUT_SONGS.flatMap((song, si) => Array.from({ length: seeds }, (_, k) => {
    const id = `heldout-${si}-${k}`;
    return { id, song: song.title, a: analyze(simulatedTake(id, song, 50_000 + si * 100 + k)) };
  }));
}

let agentFallbacks = 0;

async function scoreCoach(c: Coach, a: ReturnType<typeof analyze>): Promise<PlanScore> {
  if (c.agent) {
    // The full coach agent exactly as the app runs it with COACH_PROVIDER=adaption: tools, then one plan.
    const saved = { p: config.coachProvider, u: config.adaptionTrainedUrl };
    config.coachProvider = 'adaption'; config.adaptionTrainedUrl = '';
    try {
      const { runCoachAgent } = await import('../../server/coach/agent.js');
      const r = await runCoachAgent(`heldout-agent-${Math.random().toString(36).slice(2, 8)}`, a);
      if (r.by !== 'agent') agentFallbacks++;
      return scorePlan(JSON.stringify(planFromReport(r)), a);
    } finally { config.coachProvider = saved.p; config.adaptionTrainedUrl = saved.u; }
  }
  if (!c.target) return scorePlan(JSON.stringify(planFromReport(ruleCoach(a))), a);
  // Reasoning models (DeepSeek V4.1 Flash) spend over 1,000 tokens thinking before the plan, so give every coach room.
  try { return scorePlan((await chatOnce(c.target, planPrompt(a), { maxTokens: 4000 })).text, a); }
  catch (err) { return scorePlan(`error: ${err instanceof Error ? err.message : err}`, a); }
}

async function compare() {
  const specs = opt.model?.length ? opt.model : [
    'rules', ...(config.adaptionApiKey ? [`adaption:${config.adaptionModel}`] : []),
    ...(config.adaptionTrainedUrl ? [`${config.adaptionTrainedModel}@${config.adaptionTrainedUrl}`] : []),
  ];
  const coaches = specs.map(parseCoach);
  const takes = heldOutTakes(num('seeds'));
  say(`Scoring ${coaches.map((c) => c.label).join(', ')} on ${takes.length} held-out takes (${HELD_OUT_SONGS.map((s) => s.title).join(', ')}).`);
  if (dry) { say('Dry run: nothing sent.'); return; }
  const results = [] as { coach: string; mean: number; checks: Record<string, number>; perTake: number[] }[];
  for (const c of coaches) {
    const scores: PlanScore[] = [];
    for (const t of takes) scores.push(await scoreCoach(c, t.a));
    const keys = Object.keys(scores[0].checks) as (keyof PlanScore['checks'])[];
    const avg = (xs: number[]) => Math.round((xs.reduce((s, x) => s + x, 0) / xs.length) * 1000) / 1000;
    results.push({ coach: c.label, mean: avg(scores.map((x) => x.total)), checks: Object.fromEntries(keys.map((k) => [k, avg(scores.map((x) => x.checks[k]))])), perTake: scores.map((x) => x.total) });
  }
  const first = results[0], last = results[results.length - 1];
  const wins = results.length > 1 ? last.perTake.filter((x, i) => x > first.perTake[i]).length : 0;
  const ties = results.length > 1 ? last.perTake.filter((x, i) => x === first.perTake[i]).length : 0;
  const winRate = results.length > 1 ? Math.round(((wins + ties / 2) / takes.length) * 1000) / 1000 : null;

  const checkNames = Object.keys(first.checks);
  const table = [
    `| Coach | Score | ${checkNames.join(' | ')} |`,
    `|---|---|${checkNames.map(() => '---').join('|')}|`,
    ...results.map((r) => `| ${r.coach} | **${r.mean}** | ${checkNames.map((k) => r.checks[k]).join(' | ')} |`),
  ].join('\n');
  say(`\n${table}`);
  if (agentFallbacks) say(`\nThe agent fell back to the rule coach on ${agentFallbacks} take(s); those are scored as the rule plan the singer would see.`);
  if (winRate !== null) say(`\n${last.coach} beats ${first.coach} on ${Math.round(winRate * 100)}% of takes (ties count half).`);

  Sentry.startSpan({ name: 'coach quality before/after', op: 'breath_map.coach_quality', forceTransaction: true, attributes: { 'breath_map.takes': takes.length, 'breath_map.before': first.coach, 'breath_map.after': last.coach, ...(winRate !== null ? { 'breath_map.win_rate': winRate } : {}) } }, (span) => {
    for (const r of results) {
      span.setAttribute(`breath_map.score.${r.coach}`, r.mean);
      Sentry.metrics.gauge('breath_map.adaption.plan_score', r.mean, { unit: 'ratio', attributes: { coach: r.coach } });
    }
    if (winRate !== null) Sentry.metrics.gauge('breath_map.adaption.win_rate', winRate, { unit: 'ratio', attributes: { before: first.coach, after: last.coach } });
    if (results.length > 1 && last.mean < first.mean) {
      Sentry.withScope((scope) => {
        scope.setFingerprint(['coach-quality-regressed', last.coach]);
        scope.setContext('coach_quality', { before: first, after: last, winRate });
        Sentry.captureMessage(`Coach ${last.coach} scored below ${first.coach} (${last.mean} < ${first.mean})`, 'warning');
      });
    }
  });
  mkdirSync(dir, { recursive: true });
  writeFileSync(file('quality.json'), JSON.stringify({ at: new Date().toISOString(), takes: takes.length, results, winRate }, null, 2));
  say(`Saved ${file('quality.json')}`);
  await Sentry.flush(5000);
  return { results, winRate };
}

async function domains() {
  const d = await api().inventDomains();
  for (const x of d.domains) say(`${x.code}  ${x.title}${x.subdomains.length ? `  (${x.subdomains.map((s) => s.code).join(', ')})` : ''}`);
}

const commands: Record<string, () => Promise<unknown>> = { feedback, distill, invent, train, compare, domains };

const cmd = positionals[0];
if (!cmd || !commands[cmd]) {
  say('Usage: npm run adaption -- <feedback|distill|invent|train|compare|domains> [--dry-run] (see docs/adaption.md)');
  process.exitCode = 1;
} else {
  try {
    await commands[cmd]();
  } catch (err) {
    // Never echo the key, even inside an error message.
    const msg = String(err instanceof Error ? err.message : err).split(config.adaptionApiKey || '\u0000').join('***');
    console.error(`✖ ${msg}`);
    process.exitCode = 1;
  }
  await Sentry.close(2000).catch(() => undefined);
}
