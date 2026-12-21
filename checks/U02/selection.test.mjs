import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { inputs } from '../../contracts/client.mjs';
import { scope, source } from '../../fixtures/v1.mjs';
import { compile } from '../../tools/base/production.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { blank, pageFor, prepareStart } from '../../src/frontend/setup/selection.mjs';

let count = 0;
function equal(actual, expected) {
  assert.deepStrictEqual(actual, expected);
  count++;
}
after(() => console.log('U02 · ' + count + ' assertions passed · fixtures only'));

const fields = {
  ...blank, pageId: ' S ', oldVersion: '1', projectKey: ' DEMO ', requestKeys: 'DEMO-1, DEMO-2',
  spaceId: ' space ', pageIds: 'D', from: '2026-12-01', to: '2026-12-20',
  oldText: source().oldText, replacement: source().replacement, affectedVersion: '4.2'
};
const context = { actorId: 'reviewer', installationId: 'local' };
const list = n => Array.from({ length: n }, (_, i) => String(i + 1)).join(', ');
const prepare = (changes = {}, manual = false) =>
  prepareStart({ ...fields, ...changes }, manual, source(), 'start-1');

test('only the pinned page, UTC scope and one clientId reach start', async () => {
  const p = createFakes({ context, scenario: 'empty' });
  const page = pageFor(fields);
  equal(page, { pageId: 'S', oldVersion: 1 });
  const pin = await p.client.source(page);
  equal(pin.ok, true);
  const { input } = prepareStart(fields, false, pin.data, 'start-1');
  equal(input, { clientId: 'start-1', source: source(), scope: scope() });
  const created = await p.client.start(input);
  equal(created.ok, true);
  equal(created.data.recall.ownerId, context.actorId);
  equal(created.data.events[0].reason, 'versions-pinned');
  equal(await p.client.start(input), created);
  equal(p.calls['Store.commit'], 1);
  equal(await p.client.get({ latest: true }), created);
  equal(p.calls['Writer.publicReply'], 0);
});

test('manual entry strips all wiki fields even with a previous pin and space', async () => {
  const { input } = prepare({}, true);
  const { oldText, replacement, affectedVersion } = fields;
  equal(input.source, { mode: 'manual', oldText, replacement, affectedVersion, variants: [] });
  const { spaceId, ...requests } = scope(['A', 'B']);
  equal(input.scope, requests);
  const p = createFakes({ context, scenario: 'manual' });
  const started = await p.client.start(input);
  equal(started.ok, true);
  equal(started.data.events[0].reason, 'reviewer-attested');
  equal(p.calls['Reader.page'], 0);
  equal(p.calls['Reader.pages'], 0);
  equal(p.calls['Writer.publicReply'], 0);
  for (const invalid of [{ oldText: ' ' }, { replacement: '' }, { affectedVersion: '' },
    { replacement: oldText }, { requestKeys: ' ' }]) {
    equal('error' in prepare(invalid, true), true);
  }
});

test('local guards reject invalid versions, pin drift, duplicates, empty targets, bad dates and overflow', () => {
  for (const oldVersion of ['', '-1', '0', '1.5', '1e2', '9007199254740992']) {
    equal(inputs.source(pageFor({ ...fields, oldVersion })), false);
  }
  for (const changes of [
    { projectKey: '' }, { requestKeys: '', pageIds: '' }, { pageId: 'D' }, { oldVersion: '2' },
    { pageIds: 'S' }, { pageIds: 'D, D' }, { requestKeys: 'DEMO-1 DEMO-1' },
    { requestKeys: list(11) }, { pageIds: list(6) }, { from: '' }, { to: '' },
    { from: fields.to }, { to: '2026-11-01' }, { from: '2026-02-30' }
  ]) equal('error' in prepare(changes), true);
  equal('error' in prepareStart(fields, false, null, 'start-1'), true);
  equal('error' in prepareStart(fields, false, source(), ''), true);
  equal('input' in prepare({ requestKeys: list(10), pageIds: list(5) }), true);
  equal('spaceId' in prepare({ spaceId: ' ', pageIds: '' }).input.scope, false);
});

test('the setup entry compiles independently without preview code or fixture imports', async () => {
  const output = await compile('src/frontend/setup/index.jsx', 'browser');
  equal(output.includes('setup-start'), true);
  equal(output.includes('preview-scenario'), false);
});
