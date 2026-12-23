import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeServer } from './helpers.js';

// COACH_PROVIDER=adaption with ADAPTION_TRAINED_URL: the AutoScientist-trained coach writes the plan in one call.
test('the trained coach coaches in one call, and falls back to the rules on a bad reply', async () => {
  let reply = '';
  const fake = await fakeServer((req) => (req.url === '/v1/chat/completions'
    ? { json: { id: 'c', object: 'chat.completion', model: 'breath-coach', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: reply } }], usage: { prompt_tokens: 410, completion_tokens: 120 } } }
    : { status: 404, json: {} }));
  try {
    process.env.DOTENV_CONFIG_PATH = 'no-such.env'; // a developer's own .env must not steer this test
    process.env.COACH_PROVIDER = 'adaption';
    delete process.env.ADAPTION_KEY;
    delete process.env.GROQ_API_KEY;
    process.env.ADAPTION_TRAINED_URL = `http://127.0.0.1:${fake.port}/v1`;
    const { config, coachModel } = await import('../server/config.js');
    assert.equal(config.coachProvider, 'adaption', 'a trained coach needs no Adaption key');
    assert.equal(coachModel(), 'breath-coach');
    const { makeSampleSession } = await import('../server/demo/sample.js');
    const { analyze } = await import('../server/analysis/analyze.js');
    const { runCoachAgent } = await import('../server/coach/agent.js');
    const a = analyze(makeSampleSession('trained-test'));

    reply = JSON.stringify({
      summary: 'It looks like you run out on "That saved a wretch like me". Take a low breath after "saved".',
      focus: ['Low breath after "saved"'],
      marks: [{ line: 1, after_word: 2, kind: 'add', note: 'Low sip here' }, { line: 7, after_word: 99, kind: 'add', note: 'bad' }],
      drills: [{ drill_id: 'hiss_count', why: 'You ran out on line 1' }, { drill_id: 'belly_book', why: 'Chest breaths' }],
    });
    const r = await runCoachAgent('trained-test', a);
    assert.equal(r.by, 'agent');
    assert.equal(r.model, 'breath-coach');
    assert.deepEqual(r.marks, [{ lineIndex: 1, afterWord: 2, kind: 'add', note: 'Low sip here' }]);
    assert.deepEqual(r.drills.map((d) => d.id), ['hiss_count', 'belly_book']);
    assert.equal(r.run?.outcome, 'finished');
    assert.match(r.run?.error ?? '', /dropped: mark after word 99/);
    assert.equal(fake.seen.length, 1, 'one call, no tool loop');
    const sent = JSON.parse(fake.seen[0].body);
    assert.equal(sent.messages.length, 1);
    assert.match(sent.messages[0].content, /Problem spots:/);

    reply = 'Sorry, I cannot help with that.';
    const bad = await runCoachAgent('trained-test', a);
    assert.equal(bad.by, 'rules');
    assert.equal(bad.run?.outcome, 'failed');
  } finally {
    await fake.close();
  }
});
