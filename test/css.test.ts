import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../web/src/styles.css', import.meta.url), 'utf8');

test('phone layout: no grid column wider than a phone, and a phone breakpoint exists', () => {
  const wide = [...css.matchAll(/minmax\((\d+)px/g)].filter((m) => Number(m[1]) > 200);
  assert.deepEqual(wide.map((m) => m[0]), [], 'wrap wide minimums as minmax(min(Npx, 100%), 1fr)');
  assert.match(css, /@media \(max-width: 560px\)/);
  assert.match(css, /prefers-reduced-motion/);
});
