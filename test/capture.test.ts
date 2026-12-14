import { test } from 'node:test';
import assert from 'node:assert/strict';

const p = '../web/src/lib/capture.js';
const C: { captureErrorMessage: (e: unknown) => string; LOST_CONNECTION: string } = await import(p);

test('camera and microphone refusals get plain, actionable messages', () => {
  assert.match(C.captureErrorMessage({ name: 'NotAllowedError' }), /blocked the camera or microphone.*Allow both/);
  assert.match(C.captureErrorMessage({ name: 'NotFoundError' }), /No camera or microphone was found.*upload a recorded video/);
  assert.match(C.captureErrorMessage({ name: 'NotReadableError' }), /busy in another app/);
  assert.match(C.captureErrorMessage({ name: 'OverconstrainedError' }), /another camera/);
  assert.match(C.captureErrorMessage({ name: 'SecurityError' }), /secure page.*localhost/);
  assert.equal(C.captureErrorMessage(new Error('odd')), 'odd');
  assert.equal(C.captureErrorMessage(undefined), 'Could not start the camera.');
  assert.match(C.LOST_CONNECTION, /Press Stop to keep what was recorded/);
});
