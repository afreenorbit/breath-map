import express from 'express';
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import * as Sentry from '@sentry/node';
import { traceUrl, config, features, coachModel } from './config.js';
import { askCoach } from './coach/agent.js';
import { makeSampleSession } from './demo/sample.js';
import { PresageLive } from './presage/live.js';
import { loadSdk } from './presage/sdk.js';
import { analyzeTake } from './pipeline.js';
import { hasFfmpeg, loadVideoIntoSession } from './video.js';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { audioPath, deleteSession, listAgentRuns, listSessions, loadSession, newId, saveAudio, saveSession } from './store.js';
import { summarizeRuns } from './coach/runs.js';
import { FRAME_HEADER_BYTES, type Health, type LiveClientMsg, type LiveServerMsg, type RawSession } from '../shared/types.js';
import { exportHtml, exportFileName } from './export.js';
import { recordLiveTake, sendCoachFeedback } from './observe.js';
import { adviceFor } from '../shared/readiness.js';
import { trainingStatus } from './adaption/status.js';
import { coachQa } from './adaption/qa.js';

const app = express();
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', async (_req, res) => {
  const sdk = await loadSdk();
  const body: Health = {
    ok: true,
    features: features(),
    presageSdk: sdk.mod ? 'loaded' : /platform|arch|not supported|Cannot find/i.test(sdk.error ?? '') ? 'unsupported-platform' : 'missing',
    ...(sdk.hint ? { presageHint: sdk.hint } : {}),
    model: coachModel(),
    ...(config.sentryTraceUrl ? { traceUrl: config.sentryTraceUrl } : {}),
  };
  res.json(body);
});

app.get('/api/sessions', async (_req, res) => res.json(await listSessions()));
app.get('/api/agent-runs', async (_req, res) => {
  const rows = await listAgentRuns();
  res.json({ summary: summarizeRuns(rows), rows: rows.map((r) => ({ ...r, traceUrl: traceUrl(r.traceId) })) });
});

app.get('/api/adaption', (_req, res) => res.json(trainingStatus()));
app.get('/api/coach-qa', (req, res) => res.json(coachQa({ lang: String(req.query.lang ?? '') || undefined, q: String(req.query.q ?? ''), limit: Number(req.query.limit) || undefined })));

app.post('/api/sessions', async (req, res) => {
  const { title, lyrics } = req.body ?? {};
  const s: RawSession = {
    id: newId(),
    createdAt: new Date().toISOString(),
    title: String(title || 'Untitled song').slice(0, 120),
    lyrics: String(lyrics || '').slice(0, 8000),
    source: 'live',
    durationSec: 0,
    chest: [], belly: [], breathingRate: [], rms: [],
  };
  await saveSession(s);
  res.status(201).json(s);
});

app.get('/api/sessions/:id', async (req, res) => {
  const s = await loadSession(req.params.id);
  if (!s) return void res.status(404).json({ error: 'not found' });
  res.json(s);
});

app.delete('/api/sessions/:id', async (req, res) => {
  res.json({ deleted: await deleteSession(req.params.id) });
});

/** Recorded singing (webm/ogg/mp4), used only for word timings. Stays on this computer unless transcription is on. */
app.post('/api/sessions/:id/audio', express.raw({ type: () => true, limit: '30mb' }), async (req, res) => {
  const s = await loadSession(req.params.id);
  if (!s) return void res.status(404).json({ error: 'not found' });
  const type = String(req.headers['content-type'] || '');
  const ext = type.includes('ogg') ? 'ogg' : type.includes('mp4') ? 'mp4' : 'webm';
  const file = await saveAudio(s.id, req.body as Buffer, ext);
  s.audioFile = path.basename(file);
  await saveSession(s);
  res.json({ ok: true, bytes: (req.body as Buffer).byteLength });
});

/** A video recorded earlier: read its sound and (with a key) breathing, then analyse it like a live take. */
app.post('/api/sessions/:id/video', express.raw({ type: () => true, limit: '400mb' }), async (req, res) => {
  const s = await loadSession(req.params.id);
  if (!s) return void res.status(404).json({ error: 'not found' });
  if (!hasFfmpeg()) return void res.status(400).json({ error: 'ffmpeg is needed to read videos. Install it (brew/apt/winget install ffmpeg) and restart.' });
  const body = req.body as Buffer;
  if (!body?.byteLength) return void res.status(400).json({ error: 'empty upload' });
  const dir = await mkdtemp(path.join(tmpdir(), 'bm-video-'));
  const file = path.join(dir, 'take');
  try {
    await writeFile(file, body);
    await loadVideoIntoSession(s, file);
    await analyzeTake(s, { agent: req.query.coach !== 'rules' });
    await saveSession(s);
    res.json(s);
  } catch (err) {
    res.status(422).json({ error: err instanceof Error ? err.message : String(err) });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

/** One self-contained HTML file for a singing teacher: marked lyrics, air chart, plan. No video or audio. */
app.get('/api/sessions/:id/export.html', async (req, res) => {
  const s = await loadSession(req.params.id);
  if (!s) return void res.status(404).json({ error: 'not found' });
  if (!s.analysis) return void res.status(409).json({ error: 'analyse this take first' });
  res.type('html');
  res.setHeader('content-disposition', `attachment; filename="${exportFileName(s)}"`);
  res.setHeader('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:");
  res.send(exportHtml(s));
});

/** Plays the take back on the report (local only). */
app.get('/api/sessions/:id/audio', async (req, res) => {
  const s = await loadSession(req.params.id);
  const file = s ? audioPath(s.id, s.audioFile) : null;
  if (!file || !existsSync(file)) return void res.status(404).json({ error: 'no recording for this session' });
  const ext = path.extname(file).slice(1);
  res.type(ext === 'mp4' ? 'audio/mp4' : ext === 'wav' ? 'audio/wav' : `audio/${ext}`);
  res.sendFile(file);
});

app.post('/api/sessions/:id/analyze', async (req, res) => {
  const s = await loadSession(req.params.id);
  if (!s) return void res.status(404).json({ error: 'not found' });
  await analyzeTake(s, { agent: req.query.coach !== 'rules' });
  await saveSession(s);
  res.json(s);
});

/** The singer's thumbs up/down on the coach's advice. Saved with the take and sent to Sentry as feedback on the run's trace. */
app.post('/api/sessions/:id/feedback', async (req, res) => {
  const s = await loadSession(req.params.id);
  if (!s?.coach) return void res.status(404).json({ error: 'analyse the session first' });
  const vote = req.body?.vote;
  if (vote !== 'up' && vote !== 'down') return void res.status(400).json({ error: 'vote must be up or down' });
  const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) || undefined : undefined;
  const eventId = sendCoachFeedback(s.id, s.coach, vote, note);
  s.coach.feedback = { vote, note, at: new Date().toISOString(), eventId };
  await saveSession(s);
  res.json(s.coach.feedback);
});

app.post('/api/sessions/:id/chat', async (req, res) => {
  const s = await loadSession(req.params.id);
  if (!s?.analysis) return void res.status(404).json({ error: 'analyse the session first' });
  const question = String(req.body?.question ?? '').trim();
  if (!question) return void res.status(400).json({ error: 'empty question' });
  s.chat ??= [];
  const answer = await askCoach(s.id, s.analysis, s.coach, s.chat, question);
  const at = new Date().toISOString();
  s.chat.push({ role: 'user', text: question, at }, { role: 'coach', text: answer, at });
  await saveSession(s);
  res.json({ answer, chat: s.chat });
});

/** Creates the simulated sample session and runs the full pipeline on it. */
app.post('/api/demo', async (req, res) => {
  const s = makeSampleSession(newId());
  await analyzeTake(s, { agent: req.query.coach === 'agent' && features().coachAgent });
  await saveSession(s);
  res.status(201).json(s);
});

// Serve the built web app (npm run build && npm start).
const dist = fileURLToPath(new URL('../dist/', import.meta.url));
if (existsSync(dist)) {
  app.use(express.static(dist));
  app.get(/^(?!\/api|\/ws).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

if (config.sentryDsn) Sentry.setupExpressErrorHandler(app);
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: err instanceof Error ? err.message : 'server error' });
});

const server = createServer(app);
const wss = new WebSocketServer({ server, path: undefined });

wss.on('connection', (ws: WebSocket, req) => {
  // Listen at once (messages can arrive while the session loads), and handle them one at a time, in order.
  let queue: Promise<unknown> = Promise.resolve();
  let handle: (data: unknown, isBinary: boolean) => Promise<void> = async () => undefined;
  let onClose: () => Promise<void> = async () => undefined;
  ws.on('message', (data, isBinary) => {
    // Video frames skip the queue: a frame that arrives before Presage is ready is dropped, not piled up in memory.
    if (isBinary) { void handle(data, true).catch((e) => console.error('[live]', e)); return; }
    queue = queue.then(() => handle(data, false)).catch((e) => console.error('[live]', e));
  });
  ws.on('close', () => { queue = queue.then(() => onClose()).catch((e) => console.error('[live]', e)); });
  // The breathing game: Presage on the camera only, nothing saved.
  if (/^\/ws\/play(\?|$)/.test(req.url ?? '')) { setupPlay(ws, (h, c) => { handle = h; onClose = c; }); return; }
  const m = /^\/ws\/live\/([a-zA-Z0-9-]+)/.exec(req.url ?? '');
  const ready = (m ? loadSession(m[1]) : Promise.resolve(null)).then((s) => {
    if (!s) { ws.close(1008, 'unknown session'); return; }
    setupLive(ws, s, (h, c) => { handle = h; onClose = c; });
  });
  queue = queue.then(() => ready);
});

function setupLive(ws: WebSocket, s: RawSession, bind: (h: (data: unknown, isBinary: boolean) => Promise<void>, c: () => Promise<void>) => void) {
  const send = (msg: LiveServerMsg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg));
  const live = new PresageLive();
  live.on('trace', (chest, belly, rate) => send({ type: 'trace', chest, belly, rate }));
  live.on('hint', (code, hint) => send({ type: 'hint', code, hint, advice: adviceFor(code, hint) }));
  live.on('error', (code, message, retryable) => send({ type: 'error', code, message, retryable }));
  live.on('status', (state, message) => send({ type: 'status', state, message }));
  let started = false;
  let startedAtMs = 0;
  const rms: RawSession['rms'] = [];
  const cues: Record<string, number> = {};

  let takeSpan: ReturnType<typeof Sentry.startInactiveSpan> | undefined;
  const finish = async () => {
    if (!started) return;
    started = false;
    await live.stop();
    s.reading = { framesSent: live.framesSent, framesFailed: live.framesFailed, stalls: live.stalls, codes: { ...live.codes }, cues: { ...cues } };
    takeSpan?.setAttributes({
      'breath_map.chest_samples': live.chest.length, 'breath_map.belly_samples': live.belly.length,
      'breath_map.loudness_samples': rms.length, 'breath_map.presage_hints': new Set(live.hints).size,
    });
    recordLiveTake(takeSpan, s.reading, (Date.now() - startedAtMs) / 1000);
    takeSpan?.end();
    s.chest = live.chest;
    s.belly = live.belly;
    s.breathingRate = live.rate;
    if (live.pulse.length) s.pulse = live.pulse;
    s.hints = [...new Set(live.hints)].slice(0, 20);
    s.rms = rms;
    s.durationSec = Math.max((Date.now() - startedAtMs) / 1000, rms.at(-1)?.t ?? 0);
    await saveSession(s);
    send({ type: 'status', state: 'stopped' });
  };

  bind(async (data, isBinary) => {
    if (isBinary) {
      const f = readFrame(data as Buffer);
      if (f) live.pushFrame(f.px, f.w, f.h, f.ts);
      return;
    }
    let msg: LiveClientMsg;
    try { msg = JSON.parse(String(data)); } catch { return; }
    if (msg.type === 'start' && !started) {
      started = true;
      startedAtMs = msg.startedAtMs;
      send({ type: 'status', state: 'starting' });
      takeSpan = Sentry.startInactiveSpan({ name: 'live take', op: 'breath_map.live_take', forceTransaction: true, attributes: { 'breath_map.session_id': s.id } });
      await live.start(startedAtMs);
    } else if (msg.type === 'rms') {
      rms.push(...msg.points.filter((p) => Number.isFinite(p.t) && Number.isFinite(p.rms)));
    } else if (msg.type === 'cue') {
      if (started && /^[a-z_]{1,20}$/.test(msg.kind)) cues[msg.kind] = (cues[msg.kind] ?? 0) + 1;
    } else if (msg.type === 'stop') {
      await finish();
    }
  }, finish);
}

/** One camera frame from the browser (binary message), or null if it is not one. */
function readFrame(buf: Buffer) {
  if (buf.byteLength <= FRAME_HEADER_BYTES || buf.readUInt8(0) !== 1) return null;
  const w = buf.readUInt32LE(1), h = buf.readUInt32LE(5), ts = buf.readDoubleLE(9);
  const px = buf.subarray(FRAME_HEADER_BYTES);
  return px.byteLength === w * h * 4 ? { px, w, h, ts } : null;
}

/**
 * The breathing game (#/practice, camera mode): the same live Presage session as a take, but no
 * microphone, no session file and no recording. Breathing comes back to the page and is gone when
 * the game stops. Each round is a Sentry transaction with the camera pipeline's numbers.
 */
function setupPlay(ws: WebSocket, bind: (h: (data: unknown, isBinary: boolean) => Promise<void>, c: () => Promise<void>) => void) {
  const send = (msg: LiveServerMsg) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(msg));
  const live = new PresageLive();
  live.on('trace', (chest, belly, rate) => send({ type: 'trace', chest, belly, rate }));
  live.on('hint', (code, hint) => send({ type: 'hint', code, hint, advice: adviceFor(code, hint) }));
  live.on('error', (code, message, retryable) => send({ type: 'error', code, message, retryable }));
  live.on('status', (state, message) => send({ type: 'status', state, message }));
  let started = false;
  let startedAtMs = 0;
  const cues: Record<string, number> = {};
  let span: ReturnType<typeof Sentry.startInactiveSpan> | undefined;
  const finish = async () => {
    if (!started) return;
    started = false;
    await live.stop();
    recordLiveTake(span, { framesSent: live.framesSent, framesFailed: live.framesFailed, stalls: live.stalls, codes: { ...live.codes }, cues }, (Date.now() - startedAtMs) / 1000);
    span?.setAttributes({ 'breath_map.chest_samples': live.chest.length, 'breath_map.belly_samples': live.belly.length });
    span?.end();
    send({ type: 'status', state: 'stopped' });
  };
  bind(async (data, isBinary) => {
    if (isBinary) {
      const f = readFrame(data as Buffer);
      if (f) live.pushFrame(f.px, f.w, f.h, f.ts);
      return;
    }
    let msg: LiveClientMsg;
    try { msg = JSON.parse(String(data)); } catch { return; }
    if (msg.type === 'start' && !started) {
      started = true;
      startedAtMs = msg.startedAtMs;
      send({ type: 'status', state: 'starting' });
      span = Sentry.startInactiveSpan({ name: 'breathing game', op: 'breath_map.play', forceTransaction: true });
      await live.start(startedAtMs);
    } else if (msg.type === 'cue') {
      if (started && /^[a-z_]{1,20}$/.test(msg.kind)) cues[msg.kind] = (cues[msg.kind] ?? 0) + 1;
    } else if (msg.type === 'stop') {
      await finish();
    }
  }, finish);
}

server.listen(config.port, () => {
  const f = features();
  console.log(`Breath Map server on http://localhost:${config.port}`);
  console.log(`  Presage: ${f.presage ? 'key set' : 'no key (sample mode only)'} · Coach: ${f.coachAgent ? `${config.coachProvider === 'adaption' && config.adaptionTrainedUrl ? 'trained' : config.coachProvider} ${coachModel()}` : 'rule-based'} · Sentry: ${f.sentry ? 'on' : 'off'}`);
});
