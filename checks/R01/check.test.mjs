// R01 · A judge installs the app on a site that nobody has configured. Synthetic transports only.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { correctionText } from '../../contracts/model.mjs';
import { copyFixedAt, keys, scope, source } from '../../fixtures/v1.mjs';
import { createHandler, standard } from '../../src/index.js';
import { approval, approvedByHand } from '../../src/frontend/actions/rules.mjs';
import { prepareStart, recent } from '../../src/frontend/setup/selection.mjs';
import { actor, canary, finding, selection, site, step, success, target, version } from '../../qa/integration/site.mjs';

let count = 0;
const equal = (actual, expected) => { assert.deepStrictEqual(actual, expected); count++; };
const ok = value => { assert.ok(value); count++; };
after(() => console.log('R01 · ' + count + ' assertions passed · synthetic transports only'));

const judge = 'judge-installation';
const error = code => ({ ok: false, error: { code } });

function world(installation = standard) {
  const s = site();
  const call = (functionKey, payload, user = actor) => createHandler({ ...s.platform(user), installation })(
    { call: { functionKey, payload }, context: {} },
    { principal: { accountId: user }, installation: { ari: { installationId: judge } } });
  async function scan(view, run) {
    let next = success(await call('scan', step(view, run)));
    while (next.nextCursor) next = success(await call('scan', step(next)));
    return next;
  }
  return { ...s, call, scan };
}

/** What the setup form sends when the reviewer leaves the space ID empty. */
function form(pin, changes = {}) {
  const { projectKey, from, to } = scope();
  return prepareStart({ pageId: 'S', oldVersion: '1', oldText: '', replacement: '', affectedVersion: '4.2', projectKey,
    requestKeys: `${keys.A}, ${keys.B}`, spaceId: '', pageIds: 'D', from: from.slice(0, 10), to: to.slice(0, 10),
    ...changes }, false, pin, 'judge-start');
}

test('an unconfigured site completes the whole recall and the app never posts', async () => {
  const w = world();
  equal(await w.call('get', { command: { latest: true } }),
    { result: { ok: true, data: null }, sourceMode: 'page', deliveryMode: 'manual' });
  const pin = success(await w.call('source', selection));
  equal([pin.affectedVersion, pin.variants, pin.oldText], ['unspecified', [], source().oldText]);
  ok(/product version/.test(form(pin, { affectedVersion: ' ' }).error));

  const { input } = form(pin);
  equal('spaceId' in input.scope, false);
  let view = success(await w.call('start', input));
  equal([view.recall.source.affectedVersion, view.recall.scope.spaceId], ['4.2', 'space']);
  equal(success(await w.call('start', input)), view);
  view = await w.scan(view, 'one');
  equal([keys.A, keys.B, 'D'].map(id => finding(view, id).state), ['ready', 'excluded', 'pending']);
  equal(await w.call('close', version(view)), error('BLOCKED'));

  const { draftId } = finding(view, keys.A);
  const command = { ...target(view, keys.A), draftId };
  for (const mode of ['approved', 'open-only']) {
    equal(await w.call('approve', { command, expectedDelivery: mode }), error('STALE'));
  }
  view = success(await w.call('approve', { command, expectedDelivery: 'manual' }));
  equal([view.events.at(-1).reason, w.posts.length], ['manual-approval', 0]);
  w.correct(keys.A, 'by-hand', correctionText(source()));
  view = await w.scan(await w.scan(view, 'two'), 'three');
  equal([finding(view, keys.A).state, finding(view, 'D').state], ['corrected', 'pending']);
  w.state.now = copyFixedAt;
  view = success(await w.call('decide', { ...target(view, 'D'), action: 'verify', reason: 'reviewed' }));
  view = success(await w.call('close', version(view)));
  equal(success(await w.call('get', { latest: true })), view);
  equal([view.recall.phase, w.posts.length], ['closed', 0]);
  equal([...w.records.keys()].some(key => key.startsWith('p03:claim:')), false);
  equal(JSON.stringify([view, [...w.records.values()]]).includes(canary), false);
});

test('the reviewer can enter guidance manually while Confluence stays available', async () => {
  const w = world();
  const { oldText, replacement } = source();
  const { projectKey, from, to } = scope();
  const input = { clientId: 'manual', source: { mode: 'manual', oldText, replacement, affectedVersion: '4.2', variants: [] },
    scope: { projectKey, requestKeys: [keys.A, keys.B], pageIds: [], from, to } };
  const view = await w.scan(success(await w.call('start', input)), 'one');
  equal([keys.A, keys.B].map(id => finding(view, id).state), ['ready', 'excluded']);
  equal(success(await w.call('get', { latest: true })), view);
  equal(w.calls.some(c => c.service === 'wiki'), false);
});

test('manual approval survives unchanged scans but a new draft requires fresh approval after reload', async () => {
  const w = world();
  const pin = success(await w.call('source', selection));
  const { input } = form(pin, { pageIds: '', requestKeys: keys.A });
  let view = await w.scan(success(await w.call('start', input)), 'first');
  const original = finding(view, keys.A);
  const approve = async current => {
    const { command } = approval(current, finding(current, keys.A));
    return success(await w.call('approve', { command, expectedDelivery: 'manual' }));
  };
  view = await w.scan(await approve(view), 'unchanged');
  equal(finding(view, keys.A).draftId, original.draftId);
  equal(approvedByHand(view, finding(view, keys.A)), true);

  w.correct(keys.A, 'follow-up', 'Thank you for your patience.');
  await w.scan(view, 'changed');
  view = success(await w.call('get', { latest: true }));
  const updated = finding(view, keys.A);
  equal(updated.evidenceRevision, original.evidenceRevision + 1);
  equal(updated.draft, original.draft);
  ok(updated.draftId !== original.draftId);
  equal(approvedByHand(view, updated), false);

  view = await approve(view);
  equal(view.events.at(-1).externalId, updated.draftId);
  equal(approvedByHand(view, finding(view, keys.A)), true);
  equal(w.posts.length, 0);
});

test('the standard profile keeps every permission and version check', async () => {
  const w = world();
  const pin = success(await w.call('source', selection));
  const { input } = form(pin);
  for (const changed of [{ affectedVersion: 'unspecified' }, { variants: ['invented'] }]) {
    equal((await w.call('start', { ...input, source: { ...input.source, ...changed } })).ok, false);
  }
  equal(await w.call('start', { ...input, source: { ...input.source, replacement: 'Forged text.' } }), error('STALE'));
  equal(await w.call('start', { ...input, scope: { ...input.scope, spaceId: 'other' } }), error('DENIED'));
  w.state.denied = '/wiki/api/v2/pages/D';
  equal(await w.call('start', input), error('DENIED'));
  equal(w.records.size, 0);
  w.state.denied = '';
  const view = success(await w.call('start', input));
  for (const user of ['restricted', 'other-agent']) {
    equal(await w.call('get', { recallId: view.recall.id }, user), error('DENIED'));
  }
  equal(await w.call('get', { command: { latest: true } }, 'restricted'), error('DENIED'));
});

test('the standard profile claims no confirmed capability and cannot be widened', async () => {
  equal(standard(judge), { installationId: judge, access: 'standard',
    modes: { sourceMode: 'page', authorMode: 'self', deliveryMode: 'manual' } });
  const { modes } = standard(judge);
  for (const change of [
    { modes: { ...modes, deliveryMode: 'approved' } }, { modes: { ...modes, deliveryMode: 'open-only' } },
    { modes: { ...modes, authorMode: 'verified' } }, { durableClaims: true }, { permissionsConfirmed: true },
    { modesConfirmed: true }, { reply: {} }, { pages: [] }
  ]) {
    const w = world(id => ({ ...standard(id), ...change }));
    equal(await w.call('source', selection), error('BLOCKED'));
    equal([w.calls.length, w.records.size, w.posts.length], [0, 0, 0]);
  }
});

test('setup accepts page links and starts with the last 30 days', () => {
  const link = id => `https://example.atlassian.net/wiki/spaces/DEMO/pages/${id}/Sync+workaround`;
  const pin = { ...source(), pageId: '123' };
  const { input } = form(pin, { pageId: link(123), pageIds: `${link(456)}, https://example.atlassian.net/wiki/pages/viewpage.action?pageId=789` });
  equal(input.scope.pageIds, ['456', '789']);
  ok(/Remove the source page/.test(form(pin, { pageId: '123', pageIds: link(123) }).error));
  equal(recent(new Date('2026-12-22T20:00:00Z')), { from: '2026-11-22', to: '2026-12-23' });
});
