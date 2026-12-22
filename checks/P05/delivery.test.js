import { expect, test } from 'vitest';
import { correctionText } from '../../contracts/model.mjs';
import { keys, source } from '../../fixtures/v1.mjs';
import { actor, finding, site, success, target } from '../../qa/integration/site.mjs';
import { deliveryResult, approvedByHand } from '../../src/frontend/actions/rules.mjs';

const fail = code => ({ ok: false, error: { code } });
const claims = s => [...s.records.keys()].filter(key => key.startsWith('p03:claim:'));
const command = (view, key) => ({ ...target(view, key), draftId: finding(view, key).draftId });
const request = '/rest/servicedeskapi/request/' + keys.J;

async function setup(deliveryMode = 'approved', aliases = ['J']) {
  const s = site({ deliveryMode });
  const view = await s.scan(await s.start(aliases));
  const preview = { preview: command(view, keys[aliases[0]]), expectedDelivery: deliveryMode };
  return { s, view, preview };
}

test('preview is owner-only, never posts and returns exactly the reviewed request, reporter and draft', async () => {
  const { s, preview } = await setup();
  for (const user of ['restricted', 'other-agent']) {
    expect(await s.invoke('get', preview, user)).toEqual(fail('DENIED'));
  }
  expect(await s.invoke('get', preview, actor, 'foreign')).toEqual(fail('DENIED'));
  expect(await s.invoke('get', { ...preview, reporter: 'forged' })).toEqual(fail('INVALID'));
  expect(await s.invoke('get', { ...preview, expectedDelivery: 'manual' })).toEqual(fail('STALE'));
  expect(await s.invoke('get', { ...preview, preview: { ...preview.preview, draftId: 'old' } })).toEqual(fail('STALE'));
  expect([...s.records.keys()].some(key => key.startsWith('delivery:'))).toBe(false);
  const result = await s.invoke('get', preview);
  expect(deliveryResult(result)).toBe(true);
  const offer = success(result);
  expect(offer).toEqual({ requestKey: keys.J, status: 'open', reporter: 'reporter',
    message: correctionText(source()), manual: false, previewId: expect.any(String) });
  expect(s.records.get('delivery:' + offer.previewId)).toEqual({
    digest: expect.stringMatching(/^[a-f0-9]{64}$/), expires: Date.parse(s.state.now) + 300000
  });
  expect(claims(s)).toHaveLength(0);
  expect(s.posts).toHaveLength(0);
});

test('a preview cannot authorize another request, a direct v1 send, altered input or an expired decision', async () => {
  const { s, view } = await setup('approved', ['J', 'A']);
  const approval = await s.preview(view, keys.J);
  const { command: original, expectedDelivery } = approval;
  for (const input of [
    original, { command: original, expectedDelivery }, { ...approval, previewId: '0'.repeat(36) },
    { ...approval, command: command(view, keys.A) }
  ]) expect(await s.invoke('approve', input)).toEqual(fail('BLOCKED'));
  for (const field of [{ message: 'changed' }, { reporter: 'different' }, { manualOnly: true }]) {
    expect(await s.invoke('approve', { ...approval, ...field })).toEqual(fail('INVALID'));
  }
  for (const field of [{ revision: 1 }, { evidenceRevision: 999 }, { draftId: 'changed' }]) {
    expect(await s.invoke('approve', { ...approval, command: { ...original, ...field } })).toEqual(fail('STALE'));
  }
  s.state.now = new Date(Date.parse(s.state.now) + 300000).toISOString();
  expect(await s.invoke('approve', approval)).toEqual(fail('BLOCKED'));
  expect(claims(s)).toHaveLength(0);
  expect(s.posts).toHaveLength(0);
});

test.each([
  ['missing reporter', { reporter: '' }], ['unidentified reporter', { reporter: 'anonymous' }],
  ['incomplete participant page', { complete: false }], ['another participant', { participants: [{ accountId: 'extra' }] }],
  ['participant visibility denied', { denied: request + '/participant' }],
  ['comment permission missing', { canComment: false }]
])('%s prevents a send preview and invalidates a prior approval', async (_, change) => {
  const { s, view, preview } = await setup();
  const prior = await s.preview(view, keys.J);
  Object.assign(s.state, change);
  const fallback = await s.invoke('get', preview);
  expect(deliveryResult(fallback)).toBe(true);
  expect(success(fallback)).toEqual({ requestKey: keys.J, message: correctionText(source()),
    manual: true, reason: 'unverified' });
  expect(await s.invoke('approve', prior)).toEqual(fail('BLOCKED'));
  expect(claims(s)).toHaveLength(0);
  expect(s.posts).toHaveLength(0);
});

test.each([
  ['reporter', { reporter: 'someone-else' }], ['issue ID', { issueId: 'new-id' }],
  ['status', { closed: true }], ['source', { changedSource: true }]
])('a change to %s before approval prevents reservation', async (_, change) => {
  const { s, view } = await setup();
  const prior = await s.preview(view, keys.J);
  Object.assign(s.state, change);
  expect((await s.invoke('approve', prior)).ok).toBe(false);
  expect(claims(s)).toHaveLength(0);
  expect(s.posts).toHaveLength(0);
});

test.each(['closed', 'project', 'manual'])('manual fallback for %s survives reload and reconciles by history', async reason => {
  const mode = reason === 'project' ? 'approved' : reason === 'closed' ? 'open-only' : 'manual';
  const { s, view, preview } = await setup(mode, ['A']);
  if (reason === 'project') delete s.config.reporterOnlyProjects;
  const result = await s.invoke('get', preview);
  expect(deliveryResult(result)).toBe(true);
  expect(success(result)).toMatchObject({ manual: true, reason, status: 'closed', reporter: 'reporter' });
  expect(result.data).not.toHaveProperty('previewId');
  const fallback = await s.preview(view);
  expect(fallback.manualOnly).toBe(true);
  const saved = success(await s.invoke('approve', fallback));
  expect(success(await s.invoke('get', { latest: true }))).toEqual(saved);
  expect(approvedByHand(saved, finding(saved, keys.A))).toBe(true);
  expect(await s.invoke('get', { ...preview, preview: command(saved, keys.A) })).toEqual(fail('BLOCKED'));
  s.correct(keys.A);
  expect(finding(await s.scan(saved, 'manual-check'), keys.A).state).toBe('corrected');
  expect(claims(s)).toHaveLength(0);
  expect(s.posts).toHaveLength(0);
});

test.each([{ canComment: false }, { closed: true }, { reporter: 'new' }, { complete: false }])(
  'a late change after the final thread read blocks the writer (%j)', async change => {
    const { s, view } = await setup('open-only');
    const approval = await s.preview(view, keys.J);
    s.state.afterCreate = key => {
      if (!key.startsWith('p03:claim:')) return;
      let verifying = false;
      s.state.afterRead = path => {
        if (path === request + '/participant') verifying = true;
        if (verifying && path === request + '/comment') Object.assign(s.state, change);
      };
    };
    const saved = success(await s.invoke('approve', approval));
    expect(finding(saved, keys.J).state).toBe('blocked');
    expect(claims(s)).toHaveLength(1);
    expect(s.posts).toHaveLength(0);
  });

test('two independent previews race for one durable claim and one persisted receipt', async () => {
  const { s, view } = await setup('open-only');
  const tabs = await Promise.all([s.preview(view, keys.J), s.preview(view, keys.J)]);
  expect(tabs[0].previewId).not.toBe(tabs[1].previewId);
  const replies = await Promise.all(tabs.map(input => s.invoke('approve', input)));
  expect(replies.filter(result => result.ok)).toHaveLength(1);
  const saved = success(await s.invoke('get', { latest: true }));
  expect(saved.events.at(-1)).toMatchObject({ action: 'posted', externalId: 'receipt' });
  expect(finding(saved, keys.J).publicCommentId).toBe('receipt');
  expect(await s.invoke('approve', tabs[0])).toEqual(fail('STALE'));
  expect(claims(s)).toHaveLength(1);
  expect(s.posts).toEqual([{ key: keys.J, public: true, body: correctionText(source()) }]);
});

test('an uncertain POST stays reserved even in a second recall with no visible correction', async () => {
  const { s, view } = await setup();
  s.state.refusal = 503;
  const approval = await s.preview(view, keys.J);
  expect(await s.invoke('approve', approval)).toEqual(fail('UNCERTAIN'));
  const saved = success(await s.invoke('get', { latest: true }));
  expect(saved.events.at(-1).action).toBe('uncertain');
  expect(finding(await s.scan(saved, 'verify'), keys.J).state).toBe('uncertain');
  const other = await s.scan(await s.start(['J'], 'another-recall'), 'different-run');
  expect(await s.invoke('approve', await s.preview(other, keys.J))).toEqual(fail('BUSY'));
  expect(claims(s)).toHaveLength(1);
  expect(s.posts).toHaveLength(1);
});

test('an inconsistent public receipt needs reconciliation and never triggers another POST', async () => {
  const { s, view } = await setup();
  s.state.receiptBody = 'different response';
  const approval = await s.preview(view, keys.J);
  expect(await s.invoke('approve', approval)).toEqual(fail('UNCERTAIN'));
  const saved = success(await s.invoke('get', { latest: true }));
  expect(saved.events.at(-1)).toMatchObject({ action: 'uncertain' });
  expect(saved.events.some(event => event.action === 'posted')).toBe(false);
  expect(finding(await s.scan(saved, 'verify'), keys.J).state).toBe('corrected');
  expect(s.posts).toHaveLength(1);
});
