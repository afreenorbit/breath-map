/**
 * One-command end-to-end check with real keys:   npm run check
 *
 * Runs the real pipeline step by step and prints PASS / FAIL / SKIP with the error
 * for each step. Key values are never printed (they are masked even inside error
 * messages). The same text is saved to e2e-report.txt.
 *
 * Options:  --video <file>  --vocal <file>   use a given clip (any 20-60 s video of someone singing)
 *           --fetch                           download one Rochester (URSing) song first if none is present
 *           --skip-presage                    skip Presage, so no credits are used
 */
import * as Sentry from '@sentry/node';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, writeFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import Groq from 'groq-sdk';
import { config, traceUrl } from '../server/config.js';
import { loadSdk } from '../server/presage/sdk.js';
import { runPresageOnFile } from '../server/presage/file.js';
import { heartSummary } from '../server/analysis/heart.js';
import { rmsFromFile, evaluate } from '../server/eval/clipCheck.js';
import { makeSampleSession } from '../server/demo/sample.js';
import { analyze } from '../server/analysis/analyze.js';
import { runCoachAgent } from '../server/coach/agent.js';
import { transcribeWords } from '../server/transcribe.js';
import { findPython, PYTHON_MISSING } from './lib/python.js';
import { AdaptionApi } from '../server/adaption/api.js';
import { runTrainedCoach } from '../server/adaption/trainedCoach.js';
import { planFromReport } from '../server/adaption/plan.js';
import { scorePlan } from '../server/adaption/score.js';

const reportPath = process.env.E2E_REPORT ?? 'e2e-report.txt';
const { values: opt } = parseArgs({ options: { video: { type: 'string' }, vocal: { type: 'string' }, fetch: { type: 'boolean', default: false }, 'skip-presage': { type: 'boolean', default: false } } });

const secrets = [config.presageApiKey, config.groqApiKey, config.sentryDsn, config.adaptionApiKey, config.adaptionTrainedKey, ...(config.sentryDsn ? [new URL(config.sentryDsn).username] : [])].filter((s) => s && s.length >= 6);
const mask = (s: string) => secrets.reduce((acc, k) => acc.split(k).join('***'), s);
const lines: string[] = [];
const say = (s = '') => { const m = mask(s); lines.push(m); console.log(m); };
type R = 'PASS' | 'FAIL' | 'SKIP' | 'WARN';
const results: { step: string; r: R; detail: string }[] = [];
const icon: Record<R, string> = { PASS: '✅', FAIL: '❌', SKIP: '⏭️ ', WARN: '⚠️ ' };
const record = (step: string, r: R, detail: string) => { results.push({ step, r, detail: mask(detail) }); say(`${icon[r]} ${r.padEnd(4)}  ${step}${detail ? `: ${detail}` : ''}`); };
const errMsg = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 400);

async function step(name: string, fn: () => Promise<[R, string]>) {
  try { const [r, d] = await fn(); record(name, r, d); return r; }
  catch (e) { record(name, 'FAIL', errMsg(e)); return 'FAIL' as R; }
}

function findClip() {
  if (opt.video) return { video: opt.video, vocal: opt.vocal };
  const dir = fileURLToPath(new URL('./ursing/clips/', import.meta.url));
  if (!existsSync(dir)) return { video: undefined, vocal: opt.vocal };
  const all: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = path.join(d, f); statSync(p).isDirectory() ? walk(p) : all.push(p); } };
  walk(dir);
  const video = all.filter((f) => /\.(mp4|mov|avi|mkv)$/i.test(f)).sort((a, b) => statSync(a).size - statSync(b).size)[0];
  const auds = all.filter((f) => /\.(wav|flac)$/i.test(f) && (!video || path.dirname(f) === path.dirname(video)));
  return { video, vocal: opt.vocal ?? auds.find((f) => /vocal|voice|solo|sing/i.test(path.basename(f))) ?? auds[0] };
}

async function main() {
  say(`Breath Map end-to-end check · ${new Date().toISOString()}`);
  say(`Node ${process.version} on ${process.platform}-${process.arch}`);
  say('Keys: ' + [['PRESAGE_API_KEY', config.presageApiKey], ['GROQ_API_KEY', config.groqApiKey], ['SENTRY_DSN', config.sentryDsn]].map(([k, v]) => `${k} ${v ? 'set' : 'MISSING'}`).join(' · '));
  say('');

  await step('Node 20 or newer', async () => (Number(process.versions.node.split('.')[0]) >= 20 ? ['PASS', process.version] : ['FAIL', `need Node 20+, have ${process.version}`]));
  await step('ffmpeg installed (for the clip check)', async () => {
    const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
    return r.status === 0 ? ['PASS', r.stdout.split('\n')[0].slice(0, 60)] : ['WARN', 'ffmpeg not found; the Rochester clip check needs it (brew install ffmpeg / apt install ffmpeg / winget install ffmpeg)'];
  });

  // ---- Presage
  const sdkOk = await step('Presage SDK loads on this computer', async () => {
    const { mod, error, hint } = await loadSdk();
    return mod ? ['PASS', `SmartSpectra ${mod.SmartSpectraSDK?.version ?? ''}`.trim()]
      // With --skip-presage nothing needs the SDK, so a load failure is only a warning.
      : [opt['skip-presage'] ? 'WARN' : 'FAIL', `could not load (${error}).` + (hint ? `\n      Fix: ${hint}` : ' Supported: Apple Silicon Mac, Linux x64/arm64, Windows x64')];
  });

  if (opt.fetch && !findClip().video) {
    const py = findPython();
    if (!py) record('Download a Rochester (URSing) song', 'WARN', PYTHON_MISSING);
    else {
      say(`Fetching one Rochester (URSing) song with ${py.label}… (one-off, can take a few minutes)`);
      spawnSync(py.cmd, [...py.args, fileURLToPath(new URL('./ursing/fetch.py', import.meta.url)), '--first', '--max-mb', '400'], { stdio: 'inherit' });
    }
  }
  const clip = findClip();
  let traces: { chest: { t: number; v: number }[]; belly: { t: number; v: number }[]; epoch: boolean } | null = null;
  let pulseRun: { t: number; bpm: number; confidence: number }[] | undefined;
  if (opt['skip-presage']) record('Presage reads breathing from a video', 'SKIP', '--skip-presage');
  else if (!config.presageApiKey) record('Presage reads breathing from a video', 'FAIL', 'PRESAGE_API_KEY is missing in .env');
  else if (sdkOk !== 'PASS') record('Presage reads breathing from a video', 'SKIP', 'SDK did not load');
  else if (!clip.video) record('Presage reads breathing from a video', 'SKIP', 'no video: run `npm run check -- --fetch`, or pass --video <a 30 s clip of you singing>');
  else {
    await step(`Presage reads breathing from ${path.basename(clip.video)}`, async () => {
      const t0 = Date.now();
      const r = await runPresageOnFile(clip.video!, { maxDurationMs: 60_000 });
      traces = { chest: r.chest, belly: r.belly, epoch: r.epochTimestamps };
      pulseRun = r.pulse;
      const info = `${r.chest.length} chest + ${r.belly.length} belly samples in ${((Date.now() - t0) / 1000).toFixed(0)}s` +
        (r.errors.length ? ` · errors: ${r.errors.slice(0, 2).join(' | ')}` : '') +
        (r.hints.length ? ` · hints: ${[...new Set(r.hints)].slice(0, 2).join(' | ')}` : '');
      return r.chest.length + r.belly.length >= 20 ? ['PASS', info] : ['FAIL', info];
    });
  }
  if (!config.presagePulse) record('Presage heart rate (optional)', 'SKIP', 'off; set PRESAGE_PULSE=true in .env to try it');
  else if (pulseRun) await step('Presage heart rate (optional)', async () => {
    const h = heartSummary(pulseRun!, [], Math.max(1, ...pulseRun!.map((p) => p.t)));
    return h ? ['PASS', `${h.readings} stable readings, about ${h.startBpm} → ${h.endBpm} bpm`] : ['WARN', `${pulseRun!.length} readings, too few stable ones (good light on your face helps)`];
  });
  if (traces && clip.vocal) {
    await step('Breaths line up with the gaps in the singing', async () => {
      const rms = await rmsFromFile(clip.vocal!, 50);
      const t = traces!;
      const r = evaluate(t.chest, t.belly, rms.filter((p) => p.t <= 60), { searchOffset: t.epoch });
      const s = r.score;
      const d = `${s.inhales} breaths found · ${Math.round(s.precision * 100)}% started in a silent gap · ${s.gapsWithInhale}/${s.gaps} gaps had a breath${s.offsetSec ? ` · clock offset ${s.offsetSec}s` : ''}`;
      return [s.precision >= 0.5 && s.recall >= 0.4 ? 'PASS' : 'WARN', d];
    });
  }

  // ---- Groq
  const groqOk = !config.groqApiKey ? (record('Groq answers', 'FAIL', 'GROQ_API_KEY is missing in .env'), 'FAIL') : await step(`Groq answers (${config.groqModel})`, async () => {
    const g = new Groq({ apiKey: config.groqApiKey, baseURL: config.groqBaseUrl });
    const r = await g.chat.completions.create({ model: config.groqModel, messages: [{ role: 'user', content: 'Reply with the single word: ready' }], max_completion_tokens: 200 });
    return ['PASS', `"${(r.choices[0]?.message?.content ?? '').trim().slice(0, 40)}" · ${r.usage?.total_tokens ?? '?'} tokens`];
  });

  if (groqOk === 'PASS' && config.transcribeAudio) {
    const src = clip.vocal ?? clip.video;
    if (!src) record('Groq Whisper word timings', 'SKIP', 'no audio clip available');
    else await step('Groq Whisper word timings', async () => {
      const dir = mkdtempSync(path.join(tmpdir(), 'bm-'));
      const out = path.join(dir, 'clip.mp3');
      const ff = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-t', '25', '-vn', '-ac', '1', '-ar', '16000', out]);
      if (ff.status !== 0) return ['SKIP', 'ffmpeg could not cut a test clip'];
      const words = await transcribeWords(readFileSync(out), 'clip.mp3', '');
      return words && words.length ? ['PASS', `${words.length} words, e.g. "${words.slice(0, 6).map((w) => w.word).join(' ')}"`] : ['WARN', 'no words returned (fine for humming or very sustained singing)'];
    });
  }

  let traceId: string | undefined;
  if (groqOk === 'PASS') {
    await step('AI coach agent coaches the sample song (tools + breath marks)', async () => {
      const s = makeSampleSession('e2e-check');
      const r = await runCoachAgent(s.id, analyze(s));
      traceId = r.traceId;
      const d = `${r.by === 'agent' ? 'agent' : 'fell back to rules'} · ${r.model ?? ''} · ${r.marks.length} marks · ${r.drills.length} drills · ${r.usage ? r.usage.inputTokens + r.usage.outputTokens : 0} tokens${r.run ? ` · ${(r.run.latencyMs / 1000).toFixed(1)} s · ${r.run.tools.length} tool calls (${r.run.tools.filter((t) => !t.ok).length} failed)${r.run.costUsd != null ? ` · ~$${r.run.costUsd.toFixed(5)}` : ''}` : ''}`;
      return [r.by === 'agent' && r.marks.length > 0 ? 'PASS' : 'FAIL', d];
    });
  }

  // ---- Adaption (optional: only when its settings are in .env; nothing here spends credits)
  if (config.adaptionApiKey) await step('Adaption key works (free calls only)', async () => {
    const api = new AdaptionApi(config.adaptionApiKey, config.adaptionBaseUrl);
    const { models } = await api.trainingModels();
    const quote = await api.invent({ rows: 1, dataset_prompt: 'Singers asking a voice coach about breathing.', estimate: true });
    return ['PASS', `${quote.available_credits} credits available · AutoScientist can train ${models.length} models`];
  });
  if (config.adaptionTrainedUrl) await step('Trained coach writes a plan (AutoScientist checkpoint)', async () => {
    const s = makeSampleSession('e2e-trained');
    const a = analyze(s);
    const r = await runTrainedCoach(s.id, a);
    if (r.by !== 'agent') return ['FAIL', `the trained coach did not answer with a plan (${r.run?.error ?? 'no reply'}); check ADAPTION_TRAINED_URL and that the model server is running`];
    const score = scorePlan(JSON.stringify(planFromReport(r)), a);
    return ['PASS', `${r.model} · ${r.marks.length} marks · ${r.drills.length} drills · plan score ${score.total.toFixed(2)} · ${((r.run?.latencyMs ?? 0) / 1000).toFixed(1)} s`];
  });

  // ---- Sentry
  if (!config.sentryDsn) record('Sentry receives the agent trace', 'FAIL', 'SENTRY_DSN is missing in .env');
  else await step('Sentry receives the agent trace', async () => {
    if (!Sentry.isInitialized()) return ['FAIL', 'Sentry did not start; run this with `npm run check` (it loads server/instrument.ts first)'];
    if (!traceId) {
      await Sentry.startSpan({ name: 'breath-map e2e check', op: 'test' }, async (sp) => { traceId = sp.spanContext().traceId; });
    }
    const ok = await Sentry.flush(10_000);
    if (!ok) return ['FAIL', 'could not send to Sentry within 10 s (check the DSN and your network)'];
    const link = traceUrl(traceId);
    return ['PASS', link ? `trace ${traceId} sent. Open it: ${link}`
      : `trace ${traceId} sent. In Sentry open Explore → Traces (or Insights → AI → Agents) and search this id. ` +
        'For a direct link here and in the app, set SENTRY_TRACE_URL in .env (see the README)'];
  });

  // ---- The app itself
  await step('App server starts and serves the sample report', async () => {
    const port = 8900 + Math.floor(Math.random() * 90);
    const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(port), DATA_DIR: mkdtempSync(path.join(tmpdir(), 'bm-data-')) }, stdio: 'ignore' });
    try {
      for (let i = 0; i < 60; i++) {
        try { if ((await fetch(`http://127.0.0.1:${port}/api/health`)).ok) break; } catch { /* starting */ }
        await new Promise((r) => setTimeout(r, 200));
      }
      const h = await (await fetch(`http://127.0.0.1:${port}/api/health`)).json();
      const demo = await (await fetch(`http://127.0.0.1:${port}/api/demo`, { method: 'POST' })).json();
      return demo.analysis?.phrases?.length ? ['PASS', `features ${JSON.stringify(h.features)} · sample has ${demo.analysis.phrases.length} phrases`] : ['FAIL', 'sample report was empty'];
    } finally { const gone = new Promise((r) => child.once('exit', r)); child.kill(); await gone; }
  });

  say('');
  const fails = results.filter((r) => r.r === 'FAIL').length;
  say(fails ? `${fails} step(s) failed. Paste this whole output (it has no key values) to get help fixing it.` : 'All required steps passed. 🎉');
  writeFileSync(reportPath, lines.join('\n') + '\n');
  say(`Saved to ${reportPath}`);
  await Sentry.close(2000).catch(() => undefined);
  finish(fails ? 1 : 0);
}

// Calling process.exit while fetch sockets are still closing trips a libuv assertion on Windows,
// which replaces the exit code with a crash code. So set the code and let Node exit on its own.
function finish(code: number) {
  process.exitCode = code;
  setTimeout(() => process.exit(code), 5000).unref();
}

main().catch((e) => { say(`Check crashed: ${mask(errMsg(e))}`); writeFileSync(reportPath, lines.join('\n') + '\n'); finish(1); });
