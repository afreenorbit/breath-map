/** Runs the user's one-command check (`npm run check`) against fake Groq and Sentry endpoints. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fakeServer, groqHandler, root } from './helpers.js';

test('npm run check: passes with working keys, never prints key values, Sentry gets the agent trace', async () => {
  const groq = await fakeServer(groqHandler);
  const sentry = await fakeServer(() => ({ json: {} }));
  const cwd = mkdtempSync(path.join(tmpdir(), 'bm-check-'));
  try {
    const run = await new Promise<{ status: number | null; out: string }>((resolve) => {


      const child = spawn(process.execPath, ['--import', 'tsx', '--import', pathToFileURL(path.join(root, 'server/instrument.ts')).href, path.join(root, 'scripts/e2e.ts'), '--skip-presage'], {
        cwd: root, env: { E2E_REPORT: path.join(cwd, 'e2e-report.txt'),
          PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '',
          DOTENV_CONFIG_PATH: path.join(cwd, 'none.env'),
          PRESAGE_API_KEY: 'presage-secret-value', GROQ_API_KEY: 'groq-secret-value',
          GROQ_BASE_URL: `http://127.0.0.1:${groq.port}`, GROQ_MODEL: 'fake-model', TRANSCRIBE_AUDIO: 'false',
          SENTRY_DSN: `http://sentrypublickey@127.0.0.1:${sentry.port}/1`,
          SENTRY_TRACE_URL: 'https://example-org.sentry.io/explore/traces/trace/{trace}/',
        },
      });
      let out = '';
      child.stdout.on('data', (d: Buffer) => (out += d));
      child.stderr.on('data', (d: Buffer) => (out += d));
      child.on('exit', (status: number | null) => resolve({ status, out }));
    });
    assert.equal(run.status, 0, run.out.slice(-1500));
    assert.match(run.out, /PASS\s+Groq answers/);
    assert.match(run.out, /PASS\s+AI coach agent .*agent · fake-model · 2 marks · 1 drills/);
    assert.match(run.out, /PASS\s+Sentry receives the agent trace: trace [0-9a-f]{32} sent\. Open it: https:\/\/example-org\.sentry\.io\/explore\/traces\/trace\/[0-9a-f]{32}\//);
    for (const secret of ['presage-secret-value', 'groq-secret-value', 'sentrypublickey']) assert.ok(!run.out.includes(secret), `leaked ${secret}`);
    const report = readFileSync(path.join(cwd, 'e2e-report.txt'), 'utf8');
    assert.ok(!report.includes('groq-secret-value'));
    assert.ok(sentry.seen.some((r) => r.body.includes('gen_ai.invoke_agent')), 'agent span reached Sentry');
  } finally { await groq.close(); await sentry.close(); }
});

test('npm run check: a failing key shows FAIL with the error but not the key', async () => {
  const groq = await fakeServer(() => ({ status: 401, json: { error: { message: 'Invalid API Key groq-bad-value', type: 'invalid_request_error' } } }));
  const cwd = mkdtempSync(path.join(tmpdir(), 'bm-check-'));
  try {

    const run = await new Promise<{ status: number | null; out: string }>((resolve) => {
      const child = spawn(process.execPath, ['--import', 'tsx', path.join(root, 'scripts/e2e.ts'), '--skip-presage'], {
        cwd: root, env: { E2E_REPORT: path.join(cwd, 'e2e-report.txt'), PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', DOTENV_CONFIG_PATH: path.join(cwd, 'none.env'), GROQ_API_KEY: 'groq-bad-value', GROQ_BASE_URL: `http://127.0.0.1:${groq.port}` },
      });
      let out = '';
      child.stdout.on('data', (d: Buffer) => (out += d));
      child.stderr.on('data', (d: Buffer) => (out += d));
      child.on('exit', (status: number | null) => resolve({ status, out }));
    });
    assert.equal(run.status, 1);
    assert.match(run.out, /FAIL\s+Groq answers.*401/);
    assert.ok(!run.out.includes('groq-bad-value'));
    assert.match(run.out, /\*\*\*/);
  } finally { await groq.close(); }
});





test('npm run check: Adaption steps use only free calls, and a trained coach is scored', async () => {
  const plan = JSON.stringify({
    summary: 'It looks like you run out on "That saved a wretch like me". Take a low breath after "saved".',
    focus: ['Low breath after "saved"'],
    marks: [{ line: 1, after_word: 2, kind: 'add', note: 'Low sip here' }],
    drills: [{ drill_id: 'hiss_count', why: 'Longer air' }, { drill_id: 'belly_book', why: 'Belly breaths' }],
  });
  const fake = await fakeServer((r) => {
    if (r.method === 'GET' && r.url === '/api/v1/autoscientist/models') return { json: { models: [{ id: 'meta-llama/Llama-3.2-3B-Instruct', display_name: 'Llama 3.2 3B', methods: ['instruction'], training_types: ['lora'] }] } };
    if (r.method === 'POST' && r.url === '/api/v1/datasets/invent') {
      const b = JSON.parse(r.body);
      return b.estimate === true ? { json: { estimate: true, id: null, name: 'x', estimated_credits: 1, available_credits: 4200 } } : { status: 500, json: { error: 'spent credits' } };
    }
    if (r.method === 'POST' && r.url === '/local/v1/chat/completions') return { json: { id: 'c', object: 'chat.completion', model: 'breath-coach', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: plan } }], usage: { prompt_tokens: 400, completion_tokens: 100 } } };
    return { status: 404, json: {} };
  });
  const cwd = mkdtempSync(path.join(tmpdir(), 'bm-check-'));
  try {
    const run = await new Promise<{ status: number | null; out: string }>((resolve) => {
      const child = spawn(process.execPath, ['--import', 'tsx', path.join(root, 'scripts/e2e.ts'), '--skip-presage'], {
        cwd: root, env: { E2E_REPORT: path.join(cwd, 'e2e-report.txt'), PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', DOTENV_CONFIG_PATH: path.join(cwd, 'none.env'),
          ADAPTION_KEY: 'adaption-secret-value', ADAPTION_BASE_URL: `http://127.0.0.1:${fake.port}/api/v1`, ADAPTION_TRAINED_URL: `http://127.0.0.1:${fake.port}/local/v1` },
      });
      let out = '';
      child.stdout.on('data', (d: Buffer) => (out += d));
      child.stderr.on('data', (d: Buffer) => (out += d));
      child.on('exit', (status: number | null) => resolve({ status, out }));
    });
    assert.match(run.out, /PASS\s+Adaption key works \(free calls only\): 4200 credits available · AutoScientist can train 1 models/);
    assert.match(run.out, /PASS\s+Trained coach writes a plan \(AutoScientist checkpoint\): breath-coach · 1 marks · 2 drills · plan score 0\.\d\d/);
    assert.ok(!fake.seen.some((r) => r.url === '/api/v1/datasets/invent' && JSON.parse(r.body).estimate !== true), 'no paid call');
    assert.ok(!run.out.includes('adaption-secret-value'));
  } finally { await fake.close(); }
});
