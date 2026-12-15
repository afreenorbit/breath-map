import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { chatOnce } from '../server/adaption/chat.js';

test('chat calls wait and retry when Adaption rate-limits them', async () => {
  process.env.ADAPTION_BACKOFF_MS = '5';
  let hits = 0;
  const server = createServer((_req, res) => {
    hits++;
    if (hits < 3) { res.writeHead(429, { 'content-type': 'application/json' }); res.end('{"error":{"code":"rate_limit_exceeded"}}'); return; }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 3, completion_tokens: 2 } }));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  try {
    const out = await chatOnce({ url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, model: 'm' }, 'hi');
    assert.equal(out.text, '{"ok":true}');
    assert.equal(hits, 3);
  } finally {
    server.close();
    delete process.env.ADAPTION_BACKOFF_MS;
  }
});
