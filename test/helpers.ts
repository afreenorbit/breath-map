import { spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';

export const root = path.resolve(import.meta.dirname, '..');

export async function freePort(): Promise<number> {
  return new Promise((res) => {
    const s = createServer();
    s.listen(0, () => { const p = (s.address() as { port: number }).port; s.close(() => res(p)); });
  });
}

/** Starts the real Breath Map server as a child process with the given env. */
export async function startApp(env: Record<string, string>) {
  const port = await freePort();
  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', '--import', './server/instrument.ts', 'server/index.ts'], {
    cwd: root,
    env: {
      PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', PORT: String(port),
      PRESAGE_API_KEY: '', GROQ_API_KEY: '', SENTRY_DSN: '', DOTENV_CONFIG_PATH: path.join(tmpdir(), 'breath-map-no.env'), DATA_DIR: mkdtempSync(path.join(tmpdir(), 'bm-data-')),
      ...env,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout!.on('data', (d) => (log += d));
  child.stderr!.on('data', (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try { const r = await fetch(`${base}/api/health`); if (r.ok) break; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
    if (i === 99) { child.kill(); throw new Error(`server did not start:\n${log}`); } // a server left running would hang the test run
  }
  return { base, port, log: () => log, stop: () => new Promise<void>((r) => { child.once('exit', () => r()); child.kill(); }) };
}

/** A tiny HTTP server that records requests and answers with a handler. */
export async function fakeServer(handler: (req: { method: string; url: string; body: string }) => { status?: number; json?: unknown; text?: string }) {
  const seen: { method: string; url: string; body: string }[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      let raw = Buffer.concat(chunks);
      // Sentry gzips whole envelopes or single items; unzip what we can.
      if (req.headers['content-encoding'] === 'gzip') { try { raw = gunzipSync(raw); } catch { /* leave as is */ } }
      const r = { method: req.method ?? '', url: req.url ?? '', body: raw.toString('utf8') };
      seen.push(r);
      const out = handler(r);
      res.writeHead(out.status ?? 200, { 'content-type': out.json !== undefined ? 'application/json' : 'text/plain' });
      res.end(out.json !== undefined ? JSON.stringify(out.json) : (out.text ?? ''));
    });
  });
  const port = await new Promise<number>((r) => server.listen(0, '127.0.0.1', () => r((server.address() as { port: number }).port)));
  return { port, seen, close: () => new Promise<void>((r) => server.close(() => r())) };
}

export type Msg = { role: string; content?: string; tool_calls?: unknown[] };
const call = (id: string, name: string, args: object) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });

// A scripted "model": overview → problems → detail + a bad call → marks + drills → finish.
export function groqHandler(req: { url: string; body: string }) {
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

