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
    if (i === 99) throw new Error(`server did not start:\n${log}`);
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
