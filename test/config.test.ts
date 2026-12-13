import { test } from 'node:test';
import assert from 'node:assert/strict';
import { traceTemplate } from '../server/config.js';

test('trace link template: only https with a {trace} placeholder', () => {
  assert.equal(traceTemplate('https://acme.sentry.io/explore/traces/trace/{trace}/'), 'https://acme.sentry.io/explore/traces/trace/{trace}/');
  assert.equal(traceTemplate('http://acme.sentry.io/{trace}'), '');
  assert.equal(traceTemplate('javascript:alert(1)//{trace}'), '');
  assert.equal(traceTemplate('https://acme.sentry.io/traces/'), '');
  assert.equal(traceTemplate(undefined), '');
});
