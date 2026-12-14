/**
 * End-to-end tests of the real server process with fake Groq and Sentry endpoints,
 * so the agent loop, tool calls and the Sentry gen_ai spans are checked without keys.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { startApp, fakeServer, groqHandler, type Msg } from './helpers.js';

let app: Awaited<ReturnType<typeof startApp>>;
let groq: Awaited<ReturnType<typeof fakeServer>>;
let sentry: Awaited<ReturnType<typeof fakeServer>>;

before(async () => {
  groq = await fakeServer(groqHandler);
  sentry = await fakeServer(() => ({ json: {} }));
  app = await startApp({
    GROQ_API_KEY: 'test-key-not-real',
    GROQ_BASE_URL: `http://127.0.0.1:${groq.port}`,
    GROQ_MODEL: 'fake-model',
    GROQ_PRICE_IN: '0.33', GROQ_PRICE_OUT: '0.71', SENTRY_TRACE_URL: 'https://example.sentry.io/traces/{trace}/',
    TRANSCRIBE_AUDIO: 'false',
    // Every fake run costs more than this, so each one should raise an over-budget issue.
    AGENT_BUDGET_USD: '0.000001',
    SENTRY_DSN: `http://publickey@127.0.0.1:${sentry.port}/1`,
  });
});
after(async () => { await app?.stop(); await groq?.close(); await sentry?.close(); });

const j = async (path: string, init?: RequestInit) => {
  const r = await fetch(app.base + path, init);
  return { status: r.status, body: await r.json() };
};

test('health reports which keys are set (never their values)', async () => {
  const { body } = await j('/api/health');
  assert.equal(body.features.coachAgent, true);
  assert.equal(body.features.presage, false);
  assert.equal(body.features.sentry, true);
  assert.ok(!JSON.stringify(body).includes('test-key-not-real'));
});

test('agent coach: tool loop runs, bad tool input is survived, marks and drills land, Sentry gets gen_ai spans', async () => {
  const { status, body } = await j('/api/demo?coach=agent', { method: 'POST' });
  assert.equal(status, 201);
  assert.equal(body.coach.by, 'agent');
  assert.equal(body.coach.marks.length, 2);
  assert.equal(body.coach.drills[0].id, 'hiss_count');
  assert.match(body.coach.summary, /like me/);
  assert.equal(body.coach.usage.inputTokens, 480);
  assert.match(body.coach.traceId, /^[0-9a-f]{32}$/);
  // The run record: 4 rounds, 8 tool calls, one tool error, priced at gpt-oss-120b list price.
  const run = body.coach.run;
  assert.equal(run.rounds, 4);
  assert.equal(run.tools.length, 8);
  assert.deepEqual(run.tools.filter((t: { ok: boolean }) => !t.ok).map((t: { name: string }) => t.name), ['get_line_detail']);
  assert.match(run.tools.find((t: { ok: boolean }) => !t.ok).error, /No line 99/);
  assert.equal(run.outcome, 'finished');
  assert.ok(run.latencyMs >= 0);
  assert.equal(run.inputTokens, 480);
  assert.equal(run.costUsd, Math.round(((480 * 0.33 + 120 * 0.71) / 1e6) * 1e6) / 1e6);
  const runs = await j('/api/agent-runs');
  const row = runs.body.rows.find((r: { traceId: string }) => r.traceId === body.coach.traceId);
  assert.ok(row);
  assert.equal(row.traceUrl, `https://example.sentry.io/traces/${body.coach.traceId}/`);
  assert.equal((await j('/api/health')).body.traceUrl, 'https://example.sentry.io/traces/{trace}/');
  assert.ok(runs.body.summary.runs >= 1);
  assert.ok(runs.body.summary.toolErrorRate > 0);
  // Tool results went back to the model, including the error for line 99.
  const last = JSON.parse(groq.seen.at(-1)!.body);
  const toolMsgs = last.messages.filter((m: Msg) => m.role === 'tool');
  assert.ok(toolMsgs.some((m: Msg) => /No line 99/.test(m.content ?? '')));

  // Sentry: wait for the transaction envelope.
  let env = '';
  for (let i = 0; i < 40 && !/execute_tool/.test(env); i++) {
    await new Promise((r) => setTimeout(r, 250));
    env = sentry.seen.map((s) => s.body).join('\n');
  }
  const has = (re: RegExp, what: string) => assert.ok(re.test(env), `Sentry envelopes are missing ${what}`);
  has(/gen_ai\.invoke_agent/, 'the invoke_agent span');
  has(/execute_tool place_breath_mark/, 'the execute_tool span');
  has(/gen_ai\.tool\.call\.arguments/, 'tool arguments');
  has(/tool_error/, 'the failed tool call');
  has(/gen_ai\.usage\.input_tokens/, 'token usage');
  has(/gen_ai\.chat|chat fake-model|"gen_ai.operation.name"[^}]*"chat"/, 'the auto-instrumented Groq chat span');
  assert.ok(!env.includes('test-key-not-real'), 'API key leaked into Sentry');
});

test('chat with the coach about a session', async () => {
  const demo = await j('/api/demo', { method: 'POST' });
  const { body } = await j(`/api/sessions/${demo.body.id}/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: 'Where should I breathe?' }) });
  assert.match(body.answer, /comma/);
  assert.equal(body.chat.length, 2);
});

test('live session over WebSocket: loudness is saved, no Presage key is reported, analysis finds phrases', async () => {
  const created = await j('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Test', lyrics: 'one two three\nfour five six' }) });
  const id = created.body.id;
  const ws = new WebSocket(`${app.base.replace('http', 'ws')}/ws/live/${id}`);
  const msgs: { type: string; state?: string }[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(String(d))));
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ type: 'start', width: 4, height: 4, startedAtMs: Date.now() }));
  // a fake frame (ignored without a key) and 6 s of loudness: two phrases
  const frame = Buffer.alloc(17 + 4 * 4 * 4); frame.writeUInt8(1, 0); frame.writeUInt32LE(4, 1); frame.writeUInt32LE(4, 5); frame.writeDoubleLE(Date.now() * 1000, 9);
  ws.send(frame);
  const points = Array.from({ length: 300 }, (_, i) => ({ t: i / 50, rms: (i > 25 && i < 125) || (i > 160 && i < 270) ? 0.3 : 0.01 }));
  ws.send(JSON.stringify({ type: 'rms', points }));
  ws.send(JSON.stringify({ type: 'stop' }));
  for (let i = 0; i < 40 && !msgs.some((m) => m.state === 'stopped'); i++) await new Promise((r) => setTimeout(r, 100));
  ws.close();
  assert.ok(msgs.some((m) => m.state === 'no-key'));
  const saved = await j(`/api/sessions/${id}`);
  assert.equal(saved.body.rms.length, 300);
  const an = await j(`/api/sessions/${id}/analyze?coach=rules`, { method: 'POST' });
  assert.equal(an.body.analysis.phrases.length, 2);
  assert.equal(an.body.analysis.hasBreathing, false);
});

test('a live take whose connection drops still keeps the loudness sent so far', async () => {
  const created = await j('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Drop', lyrics: 'one two' }) });
  const id = created.body.id;
  const ws = new WebSocket(`${app.base.replace('http', 'ws')}/ws/live/${id}`);
  await new Promise((r) => ws.once('open', r));
  ws.send(JSON.stringify({ type: 'start', width: 4, height: 4, startedAtMs: Date.now() }));
  ws.send(JSON.stringify({ type: 'rms', points: Array.from({ length: 120 }, (_, i) => ({ t: i / 50, rms: 0.2 })) }));
  await new Promise((r) => setTimeout(r, 100));
  ws.terminate(); // no stop message: the connection just dies
  let saved: { body: { rms: unknown[] } } = { body: { rms: [] } };
  for (let i = 0; i < 40 && saved.body.rms.length === 0; i++) { await new Promise((r) => setTimeout(r, 100)); saved = await j(`/api/sessions/${id}`); }
  assert.equal(saved.body.rms.length, 120);
});

test('analysing a take is one Sentry trace: analyze_take > breath_analysis (with signal attributes) > invoke_agent', async () => {
  const demo = await j('/api/demo', { method: 'POST' });
  const before = sentry.seen.length;
  const an = await j(`/api/sessions/${demo.body.id}/analyze`, { method: 'POST' });
  assert.equal(an.body.coach.by, 'agent');
  const traceId = an.body.coach.traceId as string;
  let bodies = '';
  for (let i = 0; i < 50; i++) {
    bodies = sentry.seen.slice(before).map((r) => r.body).join('\n');
    if (bodies.includes(traceId) && bodies.includes('breath_map.analyze_take')) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  assert.ok(bodies.includes('breath_map.analyze_take'), 'root span');
  assert.ok(bodies.includes('breath_map.breath_analysis'), 'analysis span');
  assert.ok(bodies.includes('breath_map.ran_out'), 'analysis attributes');
  assert.ok(bodies.includes(traceId), 'agent span shares the take trace');
  assert.ok(!bodies.includes('test-key-not-real'));
});

/** Waits until the fake Sentry has received envelopes (sent after `from`) that match every pattern. */
async function sentryGot(from: number, ...want: RegExp[]) {
  let bodies = '';
  for (let i = 0; i < 50; i++) {
    bodies = sentry.seen.slice(from).map((r) => r.body).join('\n');
    if (want.every((re) => re.test(bodies))) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  return bodies;
}

test('coach feedback: thumbs up/down is saved with the take and sent to Sentry on the coach run\'s trace', async () => {
  const demo = await j('/api/demo?coach=agent', { method: 'POST' });
  const traceId = demo.body.coach.traceId as string;
  const before = sentry.seen.length;
  const bad = await j(`/api/sessions/${demo.body.id}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vote: 'maybe' }) });
  assert.equal(bad.status, 400);
  const fb = await j(`/api/sessions/${demo.body.id}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ vote: 'down', note: 'the drill was too long' }) });
  assert.equal(fb.status, 200);
  assert.equal(fb.body.vote, 'down');
  const saved = await j(`/api/sessions/${demo.body.id}`);
  assert.equal(saved.body.coach.feedback.note, 'the drill was too long');
  const bodies = await sentryGot(before, /"type":"feedback"/, new RegExp(traceId));
  assert.match(bodies, /"type":"feedback"/, 'a feedback event');
  assert.match(bodies, /Not helpful: the drill was too long/);
  const fbEvent = bodies.split('\n').find((l) => l.includes('"contexts"') && l.includes('Not helpful')) ?? '';
  assert.ok(fbEvent.includes(traceId), 'the feedback sits on the coach run\'s trace');
});

test('a coach run over its cost budget raises a Sentry warning issue with the run attached', async () => {
  const demo = await j('/api/demo?coach=agent', { method: 'POST' });
  assert.equal(demo.body.coach.by, 'agent');
  // From the start: the fake model costs the same every run, and Sentry drops a repeat of the event just sent.
  const bodies = await sentryGot(0, /Coach agent run over budget/);
  assert.match(bodies, /Coach agent run over budget: cost \$/);
  assert.match(bodies, /coach-over-budget/, 'grouped by its own fingerprint');
  assert.match(bodies, /breath_map\.over_budget/);
});

test('audio upload, list and delete', async () => {
  const demo = await j('/api/demo', { method: 'POST' });
  const up = await j(`/api/sessions/${demo.body.id}/audio`, { method: 'POST', headers: { 'content-type': 'audio/webm' }, body: new Uint8Array([1, 2, 3]) });
  assert.equal(up.body.bytes, 3);
  const back = await fetch(`${app.base}/api/sessions/${demo.body.id}/audio`);
  assert.equal(back.status, 200);
  assert.match(back.headers.get('content-type') ?? '', /audio\/webm/);
  assert.deepEqual([...new Uint8Array(await back.arrayBuffer())], [1, 2, 3]);
  const list = await j('/api/sessions');
  assert.ok(list.body.some((s: { id: string }) => s.id === demo.body.id));
  await j(`/api/sessions/${demo.body.id}`, { method: 'DELETE' });
  assert.equal((await fetch(`${app.base}/api/sessions/${demo.body.id}`)).status, 404);
});

test('teacher handout: one HTML file with marks and plan, no scripts, refused before analysis', async () => {
  const demo = await j('/api/demo', { method: 'POST' });
  const r = await fetch(`${app.base}/api/sessions/${demo.body.id}/export.html`);
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition') ?? '', /attachment; filename="breath-map-amazing-grace[^"]*\.html"/);
  assert.match(r.headers.get('content-security-policy') ?? '', /default-src 'none'/);
  const html = await r.text();
  assert.match(html, /Lyric sheet with breath marks/);
  assert.match(html, /class="mk"/);
  assert.match(html, /Practice plan/);
  assert.match(html, /simulated sample take/);
  assert.doesNotMatch(html, /<script|\/api\//);
  const fresh = await j('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'x', lyrics: 'a b' }) });
  assert.equal((await fetch(`${app.base}/api/sessions/${fresh.body.id}/export.html`)).status, 409);
});

test('recorded video: sound gives phrases and a playable recording, then a full report', async () => {
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, readFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'bm-vid-')), 'take.mp4');
  // 8 s test video whose sound is two sung "phrases" (0.5-3 s and 4.5-7 s) separated by silence.
  const ff = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=10:duration=8', '-f', 'lavfi', '-i', 'aevalsrc=0.5*sin(2*PI*440*t)*between(mod(t\\,4)\\,0.5\\,3):s=16000:d=8', '-shortest', '-c:v', 'mpeg4', '-c:a', 'aac', file]);
  assert.equal(ff.status, 0, String(ff.stderr));
  const created = await j('/api/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: 'Video', lyrics: 'first line here\nsecond line here' }) });
  const r = await fetch(`${app.base}/api/sessions/${created.body.id}/video?coach=rules`, { method: 'POST', headers: { 'content-type': 'video/mp4' }, body: readFileSync(file) });
  const body = await r.json();
  assert.equal(r.status, 200, JSON.stringify(body));
  assert.equal(body.source, 'file');
  assert.equal(body.analysis.phrases.length, 2);
  assert.ok(Math.abs(body.durationSec - 8) < 0.5);
  assert.equal(body.analysis.hasBreathing, false);
  const audio = await fetch(`${app.base}/api/sessions/${created.body.id}/audio`);
  assert.equal(audio.status, 200);
  assert.match(audio.headers.get('content-type') ?? '', /audio\/wav/);
  const bad = await fetch(`${app.base}/api/sessions/${created.body.id}/video`, { method: 'POST', headers: { 'content-type': 'video/mp4' }, body: new Uint8Array([1, 2, 3, 4]) });
  assert.equal(bad.status, 422);
});

test('rejects path tricks in session ids', async () => {
  assert.equal((await fetch(`${app.base}/api/sessions/..%2F..%2Fpackage`)).status, 404);
  assert.equal((await fetch(`${app.base}/api/sessions/..%2F..%2Fpackage/audio`)).status, 404);
});
