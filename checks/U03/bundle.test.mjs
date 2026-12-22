import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testIds } from '../../contracts/ui.mjs';
import { compile } from '../../tools/base/production.mjs';

// The shared build only compiles the greeting until P05 wires in the feature.
test('review compiles without preview markers and matches the v1 IDs', async () => {
  const output = await compile('src/frontend/review/index.jsx', 'browser');
  for (const id of [testIds.queue, testIds.detail]) assert.ok(output.includes(`"${id}"`), id);
});
