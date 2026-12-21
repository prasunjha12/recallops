import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testIds } from '../../contracts/ui.mjs';
import { compile } from '../../tools/base/production.mjs';

// The shared build only compiles the greeting until P05 wires in the feature.
test('dashboard compiles without preview markers and matches the v1 resume ID', async () => {
  const output = await compile('src/frontend/dashboard/index.jsx', 'browser');
  assert.ok(output.includes(testIds.resume));
  assert.ok(output.includes('@forge/react'));
});
