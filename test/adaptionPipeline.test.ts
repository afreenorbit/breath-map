import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { root, groqHandler } from './helpers.js';

// A fake Adaption API. Paths, request fields and response fields follow the API reference
// (docs.adaptionlabs.ai/api/resources/...), as generated into the official SDK (adaption 0.21.0).
type Req = { method: string; url: string; body: string; headers: Record<string, string | string[] | undefined> };

async function fakeAdaption(opts: { estimate?: number; chat?: (body: { model: string; messages: { content: string }[]; tools?: unknown[] }) => unknown } = {}) {
  const seen: Req[] = [];
  const polls: Record<string, number> = {};
  const checkpoint = Buffer.from('fake lora checkpoint bytes');
  let port = 0;
  const handle = (r: Req): { status?: number; json?: unknown; bytes?: Buffer } => {
    const auth = r.headers.authorization === 'Bearer adaption-test-value';
    // A locally served trained coach answers without a key; the hosted models need one.
    if (r.method === 'POST' && r.url.endsWith('/chat/completions') && opts.chat && (auth || r.url.startsWith('/local/'))) return { json: opts.chat(JSON.parse(r.body)) };
    if (r.url.startsWith('/s3/')) return r.method === 'PUT' && !r.headers.authorization ? { json: {} } : { status: 403, json: { error: 'presigned PUTs carry no auth' } };
    if (!auth) return { status: 401, json: { error: 'unauthorized' } };
    const body = r.body ? JSON.parse(r.body) : {};
    const u = r.url;
    if (r.method === 'POST' && u === '/api/v1/datasets') {
      return { json: { dataset_id: 'ds_train', status: 'pending', upload_instructions: { url: `http://127.0.0.1:${port}/s3/ds_train`, method: 'PUT', s3_key: 'uploads/ds_train.jsonl' } } };
    }
    if (r.method === 'POST' && u === '/api/v1/datasets/ds_train/upload/complete') return { json: { dataset_id: 'ds_train', status: 'running' } };
    const st = u.match(/^\/api\/v1\/datasets\/(\w+)\/status$/);
    if (r.method === 'GET' && st) {
      polls[st[1]] = (polls[st[1]] ?? 0) + 1;
      return { json: polls[st[1]] < 2 ? { dataset_id: st[1], status: 'running', row_count: null, progress: { percent: 40, processed_rows: 4, total_rows: 10 }, error_data: null } : { dataset_id: st[1], status: 'succeeded', row_count: 1200, progress: null, error_data: null } };
    }
    if (r.method === 'POST' && u === '/api/v1/datasets/invent') {
      const base = { name: body.name ?? 'x', training_type: body.training_type ?? 'instruction_dataset', domains: [], subdomains: [], rows: body.rows, available_credits: 1500 };
      if (body.estimate) return { json: { ...base, estimate: true, id: null, status: null, estimated_credits: opts.estimate ?? 120, created_at: null } };
      return { json: { ...base, estimate: false, id: 'ds_inv', status: 'running', estimated_credits: opts.estimate ?? 120, created_at: new Date().toISOString() } };
    }
    if (r.method === 'GET' && u === '/api/v1/datasets/ds_inv/download?fileFormat=jsonl') {
      const rows = [
        { original_prompt: null, original_completion: null, enhanced_prompt: 'Why do I run out of air at the end of a line?', enhanced_completion: 'It looks like the breath before it is short. Plan a low breath earlier.' },
        { original_prompt: null, original_completion: null, enhanced_prompt: '¿Dónde respiro en una frase larga?', enhanced_completion: 'Respira en la coma, con el vientre.' },
        { original_prompt: null, original_completion: null, enhanced_prompt: '', enhanced_completion: 'dropped: no prompt' },
      ];
      return { bytes: Buffer.from(rows.map((x) => JSON.stringify(x)).join('\n') + '\n') };
    }
    if (r.method === 'POST' && u === '/api/v1/autoscientist/recommend-hyperparams') return { json: { model: body.model, hyperparams: { training_type: 'lora', n_epochs: 3, learning_rate: 0.0002, batch_size: 'max', lora_r: 16, lora_alpha: 32 } } };
    const run = { id: 'run_1', dataset_id: 'ds_train', model: body.model ?? 'meta-llama/Llama-3.2-3B-Instruct', created_at: new Date().toISOString(), max_iterations: 3, target_win_rate: 0.7, training_method: 'instruction', iterations_completed: 0, best_win_rate: null, download_available: false, error: null };
    if (r.method === 'POST' && u === '/api/v1/autoscientist') return { json: { ...run, status: 'pending' } };
    if (r.method === 'GET' && u === '/api/v1/autoscientist/run_1') {
      polls.run = (polls.run ?? 0) + 1;
      return { json: polls.run < 3 ? { ...run, status: 'running', iterations_completed: polls.run - 1 } : { ...run, status: 'succeeded', iterations_completed: 3, best_win_rate: 0.74, download_available: true, completed_at: new Date().toISOString() } };
    }
    if (r.method === 'GET' && u === '/api/v1/autoscientist/run_1/download') return { bytes: checkpoint };
    return { status: 404, json: { error: `no route ${r.method} ${u}` } };
  };
  const server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      const r: Req = { method: req.method ?? '', url: req.url ?? '', body: Buffer.concat(chunks).toString('utf8'), headers: req.headers };
      seen.push(r);
      const out = handle(r);
      if (out.bytes) { res.writeHead(out.status ?? 200, { 'content-type': 'application/octet-stream' }); res.end(out.bytes); return; }
      res.writeHead(out.status ?? 200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(out.json ?? {}));
    });
  });
  port = await new Promise<number>((ok) => server.listen(0, '127.0.0.1', () => ok((server.address() as { port: number }).port)));
  return { port, seen, checkpoint, close: () => new Promise<void>((ok) => server.close(() => ok())) };
}

function cli(args: string[], env: Record<string, string>) {
  return new Promise<{ code: number; out: string }>((ok) => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/adaption/cli.ts', ...args], {
      cwd: root,
      env: { PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', SENTRY_DSN: '', ADAPTION_POLL_MS: '20', DOTENV_CONFIG_PATH: path.join(tmpdir(), 'breath-map-no.env'), ...env },
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('exit', (code) => ok({ code: code ?? 1, out }));
  });
}

const envFor = (port: number, dataDir: string) => ({ ADAPTION_KEY: 'adaption-test-value', ADAPTION_BASE_URL: `http://127.0.0.1:${port}/api/v1`, DATA_DIR: dataDir });

test('invent: free estimate first, refuses over the credit cap', async () => {
  const fake = await fakeAdaption({ estimate: 400 });
  try {
    const dataDir = mkdtempSync(path.join(tmpdir(), 'bm-adaption-'));
    const r = await cli(['invent', '--rows', '1000', '--max-credits', '150'], envFor(fake.port, dataDir));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /over the cap/);
    const invents = fake.seen.filter((s) => s.url === '/api/v1/datasets/invent');
    assert.equal(invents.length, 1);
    assert.equal(JSON.parse(invents[0].body).estimate, true);
    assert.doesNotMatch(r.out, /adaption-test-value/);
  } finally { await fake.close(); }
});

test('invent: runs under the cap, waits, downloads JSONL and keeps prompt/completion rows', async () => {
  const fake = await fakeAdaption({ estimate: 120 });
  try {
    const dataDir = mkdtempSync(path.join(tmpdir(), 'bm-adaption-'));
    const r = await cli(['invent', '--rows', '1000', '--languages', 'hi,es', '--sample-rate', '0.25', '--max-credits', '150'], envFor(fake.port, dataDir));
    assert.equal(r.code, 0, r.out);
    const [quote, start] = fake.seen.filter((s) => s.url === '/api/v1/datasets/invent').map((s) => JSON.parse(s.body));
    assert.equal(quote.estimate, true);
    assert.equal(start.estimate, undefined);
    assert.deepEqual(start.translate, { languages: ['hi', 'es'], sample_rate: 0.25 });
    assert.equal(start.training_type, 'instruction_dataset');
    assert.equal(start.rows, 1000);
    assert.match(start.dataset_prompt, /singers/);
    assert.ok(start.idempotency_key);
    assert.ok(fake.seen.some((s) => s.url === '/api/v1/datasets/ds_inv/status'));
    const rows = readFileSync(path.join(dataDir, 'adaption', 'invented.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(rows.length, 2);
    assert.equal(rows[1].prompt, '¿Dónde respiro en una frase larga?');
  } finally { await fake.close(); }
});

function seedRows(dataDir: string, n: number) {
  mkdirSync(path.join(dataDir, 'adaption'), { recursive: true });
  const rows = Array.from({ length: n }, (_, i) => JSON.stringify({ prompt: `brief ${i}`, completion: `{"summary":"plan ${i}"}`, source: `teacher:${i}:0.9` }));
  writeFileSync(path.join(dataDir, 'adaption', 'distilled.jsonl'), rows.join('\n') + '\n');
}

test('train: refuses below the documented 1,000-row minimum', async () => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'bm-adaption-'));
  seedRows(dataDir, 50);
  const r = await cli(['train', '--dry-run'], { DATA_DIR: dataDir });
  assert.equal(r.code, 1);
  assert.match(r.out, /at least 1000 rows/);
});

test('train: uploads raw rows, recommends, and only starts AutoScientist with --yes', async () => {
  const fake = await fakeAdaption();
  try {
    const dataDir = mkdtempSync(path.join(tmpdir(), 'bm-adaption-'));
    seedRows(dataDir, 1000);
    const env = envFor(fake.port, dataDir);

    const r1 = await cli(['train'], env);
    assert.equal(r1.code, 0, r1.out);
    assert.match(r1.out, /Not started/);
    const create = JSON.parse(fake.seen.find((s) => s.method === 'POST' && s.url === '/api/v1/datasets')!.body);
    assert.deepEqual(create, { source: { name: 'breath-map-coach-training', file_format: 'jsonl', processing_mode: 'raw', column_mapping: { prompt: 'prompt', completion: 'completion' } } });
    const put = fake.seen.find((s) => s.method === 'PUT')!;
    assert.equal(put.headers.authorization, undefined);
    assert.equal(put.headers['content-length'], String(Buffer.byteLength(put.body)));
    const uploaded = put.body.trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(uploaded.length, 1000);
    assert.deepEqual(Object.keys(uploaded[0]), ['prompt', 'completion'], 'only the mapped columns are uploaded');
    const done = JSON.parse(fake.seen.find((s) => s.url === '/api/v1/datasets/ds_train/upload/complete')!.body);
    assert.equal(done.file_size_bytes, Buffer.byteLength(put.body));
    assert.equal(done.sha256, createHash('sha256').update(put.body).digest('hex'));
    assert.ok(fake.seen.some((s) => s.url === '/api/v1/autoscientist/recommend-hyperparams'));
    assert.ok(!fake.seen.some((s) => s.method === 'POST' && s.url === '/api/v1/autoscientist'));

    const r2 = await cli(['train', '--yes', '--max-iterations', '2'], env);
    assert.equal(r2.code, 0, r2.out);
    assert.equal(fake.seen.filter((s) => s.method === 'PUT').length, 1, 'same rows are not uploaded twice');
    const start = JSON.parse(fake.seen.find((s) => s.method === 'POST' && s.url === '/api/v1/autoscientist')!.body);
    assert.equal(start.dataset_id, 'ds_train');
    assert.equal(start.model, 'meta-llama/Llama-3.2-3B-Instruct');
    assert.equal(start.training_method, 'instruction');
    assert.deepEqual(start.column_mapping, { prompt: 'original_prompt', completion: 'original_completion' });
    assert.equal(start.max_iterations, 2);
    assert.match(start.idempotency_key, /^breath-map-/);
    assert.match(r2.out, /best win rate 0.74/i);
    assert.deepEqual(readFileSync(path.join(dataDir, 'adaption', 'coach-checkpoint.tgz')), fake.checkpoint);
    assert.equal(JSON.parse(readFileSync(path.join(dataDir, 'adaption', 'state.json'), 'utf8')).runId, undefined);
  } finally { await fake.close(); }
});

test('feedback: 👍 plans become training rows, 👎 plans are kept out', async () => {
  const dataDir = mkdtempSync(path.join(tmpdir(), 'bm-adaption-'));
  const { makeSampleSession } = await import('../server/demo/sample.js');
  const { analyze } = await import('../server/analysis/analyze.js');
  const { ruleCoach } = await import('../server/coach/fallback.js');
  mkdirSync(path.join(dataDir, 'sessions'), { recursive: true });
  for (const [id, vote] of [['take-up-01', 'up'], ['take-down-1', 'down'], ['take-none-1', null]] as const) {
    const s = makeSampleSession(id);
    const analysis = analyze(s);
    const coach = { ...ruleCoach(analysis), ...(vote ? { feedback: { vote, at: new Date().toISOString() } } : {}) };
    writeFileSync(path.join(dataDir, 'sessions', `${id}.json`), JSON.stringify({ ...s, analysis, coach }));
  }
  const r = await cli(['feedback'], { DATA_DIR: dataDir });
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /1 👍 plans/);
  const up = readFileSync(path.join(dataDir, 'adaption', 'feedback.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(up.length, 1);
  assert.match(up[0].prompt, /Lyrics:\n0 \(6 words\): Amazing grace/);
  assert.ok(JSON.parse(up[0].completion).marks.length > 0);
  assert.equal(readFileSync(path.join(dataDir, 'adaption', 'feedback-down.jsonl'), 'utf8').trim().split('\n').length, 1);
});

test('distill: the hosted coach agent coaches simulated takes into rows', async () => {
  const fake = await fakeAdaption({ chat: (b) => groqHandler({ url: '/chat/completions', body: JSON.stringify(b) }).json });
  try {
    const dataDir = mkdtempSync(path.join(tmpdir(), 'bm-adaption-'));
    const r = await cli(['distill', '--takes', '3', '--min-score', '0', '--concurrency', '2'], envFor(fake.port, dataDir));
    assert.equal(r.code, 0, r.out);
    const rows = readFileSync(path.join(dataDir, 'adaption', 'distilled.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(rows.length, 3);
    assert.match(rows[0].prompt, /Reply with one JSON object/);
    assert.match(rows[0].prompt, /Problem spots:/);
    const firstChat = JSON.parse(fake.seen.find((s) => s.url === '/api/v1/chat/completions')!.body);
    assert.equal(firstChat.model, 'deepseek-v4.1-flash-1017');
    assert.ok(firstChat.tools.length > 1, 'the teacher is the tool-using agent');
  } finally { await fake.close(); }
});

test('compare: scores coaches on held-out songs and reports the win rate', async () => {
  // The "trained" coach reads the brief and puts a breath early in each line that ran out; the "base" one rambles.
  const chat = (b: { model: string; messages: { content: string }[] }) => {
    const brief = b.messages[0].content;
    const lines = [...brief.matchAll(/^(\d+) \((\d+) words\): (.*)$/gm)].map((m) => ({ i: Number(m[1]), text: m[3] }));
    const ranOut = [...brief.matchAll(/ran_out on line (\d+)/g)].map((m) => Number(m[1]));
    const content = b.model === 'trained'
      ? JSON.stringify({
        summary: `It looks like "${lines[ranOut[0] ?? 0].text}" ran short, so plan a breath earlier.`,
        focus: ['Breathe at the comma'],
        marks: ranOut.map((i) => ({ line: i, after_word: 1, kind: 'add', note: 'Low sip here' })),
        drills: [{ drill_id: 'hiss_count', why: 'Longer air' }, { drill_id: 'phrase_ladder', why: 'Build the long line' }],
      })
      : 'Great singing! Try to breathe more deeply.';
    return { id: 'c', object: 'chat.completion', model: b.model, choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }], usage: { prompt_tokens: 300, completion_tokens: 90 } };
  };
  const fake = await fakeAdaption({ chat });
  try {
    const dataDir = mkdtempSync(path.join(tmpdir(), 'bm-adaption-'));
    const local = `http://127.0.0.1:${fake.port}/local/v1`;
    const r = await cli(['compare', '--seeds', '2', '--model', 'adaption:deepseek-v4-flash', '--model', 'rules', '--model', `trained@${local}`], envFor(fake.port, dataDir));
    assert.equal(r.code, 0, r.out);
    const q = JSON.parse(readFileSync(path.join(dataDir, 'adaption', 'quality.json'), 'utf8'));
    assert.deepEqual(q.results.map((x: { coach: string }) => x.coach), ['adaption:deepseek-v4-flash', 'rules', 'trained']);
    assert.equal(q.takes, 4);
    assert.equal(q.results[0].checks.valid, 0);
    assert.equal(q.results[2].checks.valid, 1);
    assert.ok(q.results[2].mean > q.results[0].mean);
    assert.equal(q.winRate, 1);
    const hosted = fake.seen.find((s) => s.url === '/api/v1/chat/completions')!;
    assert.equal(hosted.headers.authorization, 'Bearer adaption-test-value');
    assert.equal(fake.seen.find((s) => s.url === '/local/v1/chat/completions')!.headers.authorization, undefined);
    const sent = JSON.parse(hosted.body);
    assert.equal(sent.model, 'deepseek-v4-flash');
    assert.equal(sent.messages.length, 1);
    assert.deepEqual(sent.response_format, { type: 'json_object' });
    assert.ok(existsSync(path.join(dataDir, 'adaption', 'quality.json')));
  } finally { await fake.close(); }
});
