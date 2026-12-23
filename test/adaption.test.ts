import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeServer, groqHandler } from './helpers.js';

// The coach agent on Adaption's OpenAI-compatible chat completions, against a scripted fake.
test('coach agent runs its tool loop on Adaption', async () => {
  const fake = await fakeServer(groqHandler);
  try {
    process.env.DOTENV_CONFIG_PATH = 'no-such.env'; // a developer's own .env must not steer this test
    process.env.COACH_PROVIDER = 'adaption';
    process.env.ADAPTION_KEY = 'adaption-test-value';
    process.env.ADAPTION_BASE_URL = `http://127.0.0.1:${fake.port}/api/v1`;
    delete process.env.GROQ_API_KEY;
    const { config } = await import('../server/config.js');
    assert.equal(config.coachProvider, 'adaption');
    const { makeSampleSession } = await import('../server/demo/sample.js');
    const { analyze } = await import('../server/analysis/analyze.js');
    const { runCoachAgent } = await import('../server/coach/agent.js');
    const r = await runCoachAgent('adaption-test', analyze(makeSampleSession('adaption-test')));
    assert.match(r.summary, /like me/);
    assert.ok(r.marks.length >= 1);
    const calls = fake.seen.filter((s) => s.url === '/api/v1/chat/completions');
    assert.ok(calls.length >= 3, 'several agent rounds');
    const first = JSON.parse(calls[0].body);
    assert.equal(first.model, 'deepseek-v4.1-flash-1017');
    assert.ok(first.tools.length > 1);
  } finally {
    await fake.close();
  }
});
