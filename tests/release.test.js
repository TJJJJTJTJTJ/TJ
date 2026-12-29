import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildServiceWorker } from '../tools/build-sw.js';

test('sw.js matches the current files (run `npm run release` if this fails)', () => {
  const current = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  assert.ok(current === buildServiceWorker(), 'sw.js is out of date');
});
