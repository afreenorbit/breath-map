/**
 * End-to-end tests of the real server process with fake Groq and Sentry endpoints,
 * so the agent loop, tool calls and the Sentry gen_ai spans are checked without keys.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { startApp, fakeServer } from './helpers.js';

type Msg = { role: string; content?: string; tool_calls?: unknown[] };
const call = (id: string, name: string, args: object) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });

// A scripted "model": overview → problems → detail + a bad call → marks + drills → finish.
function groqHandler(req: { url: string; body: string }) {
  if (!req.url.includes('/chat/completions')) return { status: 404, json: { error: 'nope' } };
  const body = JSON.parse(req.body) as { messages: Msg[]; tools?: unknown[] };
  const usage = { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 };
  if (!body.tools) {
    return { json: { id: 'c', object: 'chat.completion', model: 'fake', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'Breathe at the comma after "lost".' } }], usage } };
  }
  const rounds = body.messages.filter((m) => m.role === 'assistant').length;
  const script = [
    [call('a', 'get_overview', {}), call('b', 'find_problem_spots', {})],
    [call('c', 'get_line_detail', { line: 1 }), call('d', 'get_line_detail', { line: 99 })],
    [call('e', 'place_breath_mark', { line: 1, after_word: 2, kind: 'add', note: 'Quick low sip here' }),
     call('f', 'place_breath_mark', { line: 1, after_word: 6, kind: 'ran_out', note: 'Ran out here' }),
     call('g', 'prescribe_drill', { drill_id: 'hiss_count', why: 'You ran out on line 2' })],
    [call('h', 'finish', { summary: 'It looks like you run out on "like me". Add a sip after "saved".', focus: ['Sip after "saved"'] })],
  ];
  const tool_calls = script[Math.min(rounds, script.length - 1)];
  return { json: { id: `r${rounds}`, object: 'chat.completion', model: 'fake', choices: [{ index: 0, finish_reason: 'tool_calls', message: { role: 'assistant', content: null, tool_calls } }], usage } };
}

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
    TRANSCRIBE_AUDIO: 'false',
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

test('audio upload, list and delete', async () => {
  const demo = await j('/api/demo', { method: 'POST' });
  const up = await j(`/api/sessions/${demo.body.id}/audio`, { method: 'POST', headers: { 'content-type': 'audio/webm' }, body: new Uint8Array([1, 2, 3]) });
  assert.equal(up.body.bytes, 3);
  const list = await j('/api/sessions');
  assert.ok(list.body.some((s: { id: string }) => s.id === demo.body.id));
  await j(`/api/sessions/${demo.body.id}`, { method: 'DELETE' });
  assert.equal((await fetch(`${app.base}/api/sessions/${demo.body.id}`)).status, 404);
});

test('rejects path tricks in session ids', async () => {
  assert.equal((await fetch(`${app.base}/api/sessions/..%2F..%2Fpackage`)).status, 404);
});
