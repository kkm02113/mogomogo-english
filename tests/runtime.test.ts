import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('production scripts run the standard Next server', () => {
  const scripts = JSON.parse(
    readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
  ).scripts;
  assert.equal(scripts.dev, 'next dev');
  assert.equal(scripts.build, 'next build --webpack');
  assert.equal(scripts.start, 'next start');
});
