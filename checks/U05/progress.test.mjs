import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testIds } from '../../contracts/ui.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { compile } from '../../tools/base/production.mjs';
import { progress, eventText, gapText } from '../../src/frontend/history/progress.mjs';

const context = { installationId: 'local', actorId: 'reviewer' };

test('only an open, fully covered and resolved recall may close', () => {
  for (const scenario of ['review', 'paging', 'verified']) {
    const { view } = createFakes({ scenario, context });
    const summary = progress(view);
    assert.equal(summary.canClose, scenario === 'verified');
    assert.equal(summary.outstanding.length, view.counts.pending + view.counts.blocked);
  }
  const { view } = createFakes({ scenario: 'verified', context });
  view.recall.phase = 'closed';
  assert.equal(progress(view).canClose, false);
  view.recall.phase = 'open';
  view.recall.coverage = 'partial';
  view.nextCursor = 'more';
  assert.equal(progress(view).canClose, false);
  assert.equal(progress(view).covered, false);
});

test('opaque gap and event reasons stay out of the activity text', () => {
  assert.equal(gapText('unknown detail'), 'Unresolved scan gap');
  assert.equal(gapText('incomplete-2'), 'Incomplete evidence');
  assert.equal(eventText({ action: 'scan', reason: 'unknown detail' }), 'Scope scanned');
});

test('History compiles as a standalone native feature with the v1 test IDs', async () => {
  const code = await compile('src/frontend/history/index.jsx', 'browser');
  for (const id of [testIds.scan, testIds.gaps, testIds.close]) assert.ok(code.includes(id));
  assert.ok(!code.includes('MockActions'));
});
