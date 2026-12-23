/**
 * A model reply cut off at its token limit says "OK" to the API and loses the round. These runs check that
 * Sentry gets an issue of its own for it: on a finished run, on a failed run and in "Ask the coach", and none
 * on a healthy run.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, fakeServer, groqHandler, type Msg } from './helpers.js';

let app: Awaited<ReturnType<typeof startApp>>;
let groq: Awaited<ReturnType<typeof fakeServer>>;
let sentry: Awaited<ReturnType<typeof fakeServer>>;
let mode: 'healthy' | 'cut-once' | 'cut-then-fail' = 'healthy';

const cutOff = (content: string) => ({ json: { id: 'x', object: 'chat.completion', model: 'fake', choices: [{ index: 0, finish_reason: 'length', message: { role: 'assistant', content } }], usage: { prompt_tokens: 100, completion_tokens: 1200, total_tokens: 1300 } } });

before(async () => {
  groq = await fakeServer((req) => {
    if (mode === 'healthy' || !req.url.includes('/chat/completions')) return groqHandler(req);
    const body = JSON.parse(req.body) as { messages: Msg[]; tools?: unknown[] };
    if (!body.tools) return cutOff('Breathe at the');
    const first = body.messages.findIndex((m) => m.role === 'assistant');
    if (first < 0) return cutOff('');
    if (mode === 'cut-then-fail') return { status: 400, json: { error: { message: 'broken' } } };
    // Hide the lost round from the scripted model, so it carries on from its first step.
    return groqHandler({ ...req, body: JSON.stringify({ ...body, messages: body.messages.filter((_, i) => i !== first) }) });
  });
  sentry = await fakeServer(() => ({ json: {} }));
  app = await startApp({
    GROQ_API_KEY: 'test-key-not-real', GROQ_BASE_URL: `http://127.0.0.1:${groq.port}`, GROQ_MODEL: 'fake-model', TRANSCRIBE_AUDIO: 'false',
    SENTRY_DSN: `http://publickey@127.0.0.1:${sentry.port}/1`,
  });
});
after(async () => { await app?.stop(); await groq?.close(); await sentry?.close(); });

const post = async (path: string, body?: unknown) => {
  const r = await fetch(app.base + path, { method: 'POST', ...(body ? { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  return r.json();
};
/** Everything Sentry received from the `from`th request on, once `re` shows up (or after 10 s). */
const sentryGot = async (from: number, re: RegExp) => {
  let all = '';
  for (let i = 0; i < 40; i++) {
    all = sentry.seen.slice(from).map((s) => s.body).join('\n');
    if (re.test(all)) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  return all;
};
const issue = (bodies: string) => bodies.split('\n').find((l) => l.includes('"message":"Coach replies cut off')) ?? '';

test('a healthy run opens no cut-off issue', async () => {
  mode = 'healthy';
  const from = sentry.seen.length;
  const demo = await post('/api/demo?coach=agent');
  assert.equal(demo.coach.run.truncatedRounds, undefined);
  const bodies = await sentryGot(from, /"breath_map\.truncated_rounds":/);
  assert.match(bodies, /"breath_map\.truncated_rounds":/, 'the run reached Sentry');
  assert.equal(issue(bodies), '');
});

test('one cut-off round: the model is told, the run still finishes, and Sentry gets its own issue on the run\'s trace', async () => {
  mode = 'cut-once';
  const from = sentry.seen.length;
  const demo = await post('/api/demo?coach=agent');
  assert.equal(demo.coach.run.outcome, 'finished');
  assert.equal(demo.coach.run.truncatedRounds, 1);
  assert.equal(demo.coach.run.rounds, 5);
  assert.match(groq.seen.at(-1)!.body, /ran out of room before it called a tool/);
  const event = issue(await sentryGot(from, /"message":"Coach replies cut off/));
  assert.match(event, /1 of 5 rounds/);
  assert.match(event, /coach-reply-cut-off/, 'its own fingerprint, not the budget one');
  assert.ok(event.includes(demo.coach.traceId), 'the issue links to the run that lost the round');
});

test('a run that fails after a cut-off round still reports it', async () => {
  mode = 'cut-then-fail';
  const from = sentry.seen.length;
  const demo = await post('/api/demo?coach=agent');
  assert.equal(demo.coach.by, 'rules');
  assert.equal(demo.coach.run.outcome, 'failed');
  assert.equal(demo.coach.run.truncatedRounds, 1);
  assert.match(issue(await sentryGot(from, /"message":"Coach replies cut off/)), /1 of 2 rounds/);
});

test('Ask the coach: a cut-off answer is replaced by the one from the numbers, and reported', async () => {
  mode = 'healthy';
  const demo = await post('/api/demo');
  mode = 'cut-once';
  const from = sentry.seen.length;
  const { answer } = await post(`/api/sessions/${demo.id}/chat`, { question: 'Where should I breathe?' });
  assert.ok(answer.length > 0);
  assert.notEqual(answer, 'Breathe at the');
  assert.ok(JSON.parse(groq.seen.at(-1)!.body).max_completion_tokens >= 1500, 'room to think and answer');
  const event = issue(await sentryGot(from, /"message":"Coach replies cut off/));
  assert.match(event, /breath_coach_chat/);
  assert.match(event, /1 of 1 rounds/);
});
