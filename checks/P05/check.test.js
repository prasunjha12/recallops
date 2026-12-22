import { afterAll, afterEach, expect, test, vi } from 'vitest';
import { asUser } from '@forge/api';
import { kvs } from '@forge/kvs';
import { methods, results } from '../../contracts/client.mjs';
import { correctionText } from '../../contracts/model.mjs';
import { copyFixedAt, keys, scope, source } from '../../fixtures/v1.mjs';
import { createSender } from '../../src/corrections/index.js';
import { createHandler, handler, invocationProofs } from '../../src/index.js';
import { checkCounts, checkReplay } from '../../qa/backend/counts.mjs';
import { runSenderConformance, scenarios } from '../../qa/backend/sender.mjs';
import { actor, canary, finding, selection, site, step, success, target, tenant, version } from '../../qa/integration/site.mjs';

// Retain the SDK's real tagged routes and resolver. Intercept only outbound I/O.
vi.mock('@forge/api', async original => ({ ...await original(), asUser: vi.fn() }));
vi.mock('@forge/kvs', () => ({ kvs: { get: vi.fn(), set: vi.fn() } }));

let assertions = 0;
afterEach(() => {
  assertions += expect.getState().assertionCalls;
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
afterAll(() => console.info('P05 synthetic · ' + assertions + ' assertions'));

const error = code => ({ ok: false, error: { code } });
const latest = { latest: true };
const claims = s => [...s.records.keys()].filter(key => key.startsWith('p03:claim:'));
const request = '/rest/servicedeskapi/request/' + keys.A;
const requestKeys = [keys.A, keys.B];
const context = { actorId: actor, installationId: tenant };

test('Forge exposes only v1, ignores browser context and rejects unusable configuration', async () => {
  const s = site();
  const resolve = createHandler(s.platform(actor));
  const event = { call: { functionKey: 'get', payload: latest }, context: {
    accountId: actor, installation: { ari: { installationId: tenant } }, role: 'agent'
  } };
  const backend = { principal: { accountId: actor }, installation: { ari: { installationId: tenant } } };
  for (const functionKey of ['getText', 'constructor', 'publicReply', 'toString']) {
    expect(await resolve({ ...event, call: { ...event.call, functionKey } }, backend)).toEqual(error('INVALID'));
  }
  for (const functionKey of methods) {
    expect(await resolve({ ...event, call: { functionKey, payload: { actorId: actor } } }, backend)).toEqual(error('INVALID'));
  }
  expect(await resolve(event)).toEqual(error('DENIED'));
  expect(await resolve(event, { principal: backend.principal })).toEqual(error('DENIED'));
  vi.stubEnv('RECALLOPS_P05_CONFIG', '{}');
  expect(await handler(event, backend)).toEqual(error('BLOCKED'));
  for (const gate of ['modesConfirmed', 'permissionsConfirmed', 'durableClaims']) {
    s.config[gate] = false;
    expect(await resolve(event, backend)).toEqual(error('BLOCKED'));
    s.config[gate] = true;
  }
  expect(s.calls).toHaveLength(0);
  expect(await resolve(event, backend)).toEqual({ ok: true, data: null });
  s.state.allowed = false;
  expect(await resolve(event, backend)).toEqual(error('DENIED'));
});

function sdk(s) {
  const platform = s.platform(actor);
  vi.mocked(asUser).mockImplementation(platform.api.asUser);
  vi.mocked(kvs.get).mockImplementation(platform.kvs.get);
  vi.mocked(kvs.set).mockImplementation(platform.kvs.set);
  return (functionKey, payload, installationId = tenant) => handler({ call: { functionKey, payload }, context: {} },
    { principal: { accountId: actor }, installation: { ari: { installationId } } });
}

test('exported Forge entry rejects unusable configuration before SDK access and gives other sites the standard profile', async () => {
  const s = site();
  const invoke = sdk(s);
  const setup = { command: latest };
  const config = s.config;
  for (const value of ['{', '{}', ...[
    { ...config, installationId: 'other', durableClaims: false }, { ...config, modesConfirmed: false },
    { ...config, durableClaims: false }, { ...config, permissionsConfirmed: false },
    { ...config, modes: { ...config.modes, authorMode: 'any' } },
    { ...config, pages: [{ ...config.pages[0], oldVersion: 0 }] },
    { ...config, reply: { recipientsReviewed: true } }
  ].map(value => JSON.stringify(value))]) {
    vi.stubEnv('RECALLOPS_P05_CONFIG', value);
    expect(await invoke('get', setup)).toEqual(error('BLOCKED'));
  }
  vi.stubEnv('RECALLOPS_P05_CONFIG', JSON.stringify(config));
  expect(await invoke('get', { ...setup, deliveryMode: 'manual' })).toEqual(error('INVALID'));
  expect(asUser).not.toHaveBeenCalled();
  expect(kvs.get).not.toHaveBeenCalled();
  expect(kvs.set).not.toHaveBeenCalled();
  expect(await invoke('get', setup)).toEqual({ result: { ok: true, data: null },
    sourceMode: 'page', deliveryMode: 'approved' });
  expect(await invoke('get', latest)).toEqual({ ok: true, data: null });
  // This site's reviewed settings and reply never reach another installation.
  const standard = { result: { ok: true, data: null }, sourceMode: 'page', deliveryMode: 'manual' };
  expect(await invoke('get', setup, 'foreign')).toEqual(standard);
  vi.stubEnv('RECALLOPS_P05_CONFIG', undefined);
  expect(await invoke('get', setup)).toEqual(standard);
  s.state.allowed = false;
  expect(await invoke('get', setup)).toEqual(error('DENIED'));
});

test('exported handler uses user routes, immutable KVS and fresh delivery settings through approval', async () => {
  const s = site();
  const invoke = sdk(s);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(s.state.now));
  const configure = () => vi.stubEnv('RECALLOPS_P05_CONFIG', JSON.stringify(s.config));
  configure();
  const pin = success(await invoke('source', selection));
  expect(pin).toEqual(source());
  let view = success(await invoke('start', { clientId: 'sdk-start', source: pin, scope: scope(['A']) }));
  view = success(await invoke('scan', step(view, 'sdk-scan')));
  const command = s.review(view);
  const approved = { command, expectedDelivery: 'approved' };
  expect(await invoke('approve', approved)).toEqual(error('BLOCKED'));
  configure();
  expect(await invoke('approve', { command, expectedDelivery: 'manual' })).toEqual(error('STALE'));
  expect(await invoke('approve', { ...approved, actorId: actor })).toEqual(error('INVALID'));
  expect(claims(s)).toHaveLength(0);
  expect(s.posts).toHaveLength(0);
  const offer = success(await invoke('get', { preview: command, expectedDelivery: 'approved' }));
  expect(offer).toMatchObject({ reporter: 'reporter', message: correctionText(source()), requestKey: keys.A });
  approved.previewId = offer.previewId;
  const result = success(await invoke('approve', approved));
  expect(finding(result, keys.A).state).toBe('posted');
  expect(success(await invoke('get', latest))).toEqual(result);
  expect(await invoke('approve', approved)).toEqual(error('STALE'));
  expect(s.posts).toEqual([{ key: keys.A, body: correctionText(source()), public: true }]);
  expect(asUser.mock.calls.length).toBe(s.calls.length);
  expect(asUser.mock.calls.every(args => !args.length)).toBe(true);
  expect(kvs.get).toHaveBeenCalled();
  expect(kvs.set.mock.calls.every(([, , opts]) => opts.keyPolicy === 'FAIL_IF_EXISTS')).toBe(true);
  expect(claims(s)).toHaveLength(1);
});

test('page metadata must still match the installation, page and historical revision at approval', async () => {
  const s = site({ deliveryMode: 'manual' });
  const pin = success(await s.invoke('source', selection));
  expect(pin).toEqual(source());
  const other = await s.invoke('source', selection, actor, 'other');
  expect(other).toEqual(error('BLOCKED'));
  for (const change of [{ pageId: 'other' }, { oldVersion: 2 }]) {
    const saved = s.config.pages;
    s.config.pages = [{ ...saved[0], ...change }];
    expect(await s.invoke('source', selection)).toEqual(error('BLOCKED'));
    s.config.pages = saved;
  }
  for (const change of [{ affectedVersion: 'invented' }, { variants: [] }, { replacement: 'different' }]) {
    expect(await s.invoke('start', { source: { ...pin, ...change }, clientId: 'bad', scope: scope() }))
      .toEqual(error('STALE'));
  }
  expect(s.records.size).toBe(0);
  const view = await s.scan(await s.start(['A']));
  s.config.pages = [];
  expect(await s.invoke('approve', s.review(view))).toEqual(error('DENIED'));
  expect(s.posts).toHaveLength(0);
  expect(success(await s.invoke('get', latest)).events.some(e => e.action === 'approve')).toBe(false);
});

test('S/A/B/D through Forge, independent counts, saved cursors, stale tab, verification and reload', async () => {
  const log = ['log', 'info', 'debug', 'warn', 'error'].map(name => vi.spyOn(console, name).mockImplementation(() => {}));
  const s = site();
  const snapshots = [];
  const before = await s.observe();
  const save = reply => {
    const data = success(reply);
    snapshots.push(data);
    return data;
  };
  const started = await s.start();
  expect(started.recall.coverage).toBe('pending');
  expect(await s.start()).toEqual(started);
  const first = save(await s.invoke('scan', step(started, 'saved-run')));
  expect(first.recall.coverage).toBe('partial');
  expect(first.recall.gaps).toContain('in-progress');
  expect(await s.invoke('close', version(first))).toEqual(error('BLOCKED'));
  expect(await s.invoke('approve', s.review(first))).toEqual(error('BLOCKED'));
  expect(await s.invoke('scan', { ...step(first), runId: 'wrong' })).toEqual(error('STALE'));
  const consumed = step(first);
  expect(consumed).toEqual({ ...version(first), runId: 'saved-run', cursor: first.nextCursor });
  // Discard the response and reload in a new resolver. The consumed step cannot commit again.
  await s.invoke('scan', consumed);
  const second = save(await s.invoke('get', latest));
  expect(second.recall.revision).toBe(first.recall.revision + 1);
  expect(second.events.at(-1).externalId).toBe('saved-run');
  expect([...s.records.values()].some(v => v.runId === consumed.runId && v.cursor === consumed.cursor)).toBe(true);
  expect(await s.invoke('scan', consumed)).toEqual(error('STALE'));
  expect(await s.invoke('scan', { ...consumed, ...version(second) })).toEqual(error('STALE'));
  let view = save(await s.invoke('scan', step(second)));
  expect(view.recall.coverage).toBe('complete');
  expect(finding(view, keys.A)).toMatchObject({ state: 'ready', draft: correctionText(source()) });
  expect(finding(view, keys.B)).toMatchObject({ state: 'excluded', label: 'warning' });
  expect(finding(view, 'D')).toMatchObject({ state: 'pending', label: 'copy' });
  expect(view.evidence.find(e => e.visibility === 'internal')).not.toHaveProperty('excerpt');
  const decide = (action, fields = {}) => s.invoke('decide', {
    ...target(view, 'D'), action, reason: 'reviewed', ...fields
  });
  view = save(await decide('assign', { assignee: actor }));
  expect(await decide('verify')).toEqual(error('BLOCKED'));
  expect(s.posts).toHaveLength(0);
  expect(checkCounts({ requestKeys, before, after: await s.observe(), expected: null }).ok).toBe(true);

  const command = s.review(view);
  expect(await s.invoke('approve', { ...command, body: 'different' })).toEqual(error('INVALID'));
  expect(await s.invoke('approve', { ...command, recipient: 'other' })).toEqual(error('INVALID'));
  expect(await s.invoke('approve', { ...command, draftId: 'stale' })).toEqual(error('STALE'));
  expect(claims(s)).toHaveLength(0);
  view = save(await s.invoke('approve', await s.preview(view)));
  expect(finding(view, keys.A)).toMatchObject({ state: 'posted', publicCommentId: 'receipt' });
  expect(await s.invoke('approve', command)).toEqual(error('STALE'));
  const after = await s.observe();
  const rescans = [];
  for (const run of ['rescan-one', 'rescan-two']) {
    view = await s.scan(view, run);
    expect(save(await s.invoke('get', latest))).toEqual(view);
    expect(finding(view, 'D')).toMatchObject({ state: 'assigned', assignee: actor });
    expect(finding(view, keys.A).state).toBe('posted');
    expect(await s.invoke('close', version(view))).toEqual(error('BLOCKED'));
    rescans.push(await s.observe());
  }
  const expected = { requestKey: keys.A, evidenceId: keys.A + ':receipt', replacement: source().replacement };
  expect(checkReplay({ requestKeys, before, after, rescans, expected })).toEqual({ ok: true, rows: [
    { before: { total: 2, public: 1 }, after: { total: 3, public: 2 } },
    { before: { total: 1, public: 1 }, after: { total: 1, public: 1 } }
  ] });
  s.state.now = copyFixedAt;
  expect(await s.invoke('close', version(view))).toEqual(error('BLOCKED'));
  view = save(await decide('verify'));
  expect(finding(view, 'D').state).toBe('verified');
  expect(view.evidence.filter(e => e.targetId === 'D').map(e => e.version)).toEqual([1, 2]);
  view = save(await s.invoke('close', version(view)));
  expect(view.recall.phase).toBe('closed');
  expect(save(await s.invoke('get', latest))).toEqual(view);
  expect(s.posts).toEqual([{ key: keys.A, body: correctionText(source()), public: true }]);
  expect(claims(s)).toHaveLength(1);
  expect(view.events.filter(e => e.action === 'posted')).toHaveLength(1);
  expect(JSON.stringify([snapshots, [...s.records.values()], s.posts, log.map(spy => spy.mock.calls)])).not.toContain(canary);
});

test.each(['page', 'manual'])('manual approval with %s source records the exact decision and posts nothing', async sourceMode => {
  const s = site({ sourceMode, deliveryMode: 'manual' });
  const view = await s.scan(await s.start(['A', 'B']));
  const command = s.review(view);
  delete s.config.reply;
  const approved = success(await s.invoke('approve', command));
  expect(approved.events.at(-1)).toMatchObject({ action: 'approve', reason: 'manual-approval', externalId: command.draftId });
  expect(finding(approved, keys.A).state).toBe('ready');
  expect(await s.invoke('close', version(approved))).toEqual(error('BLOCKED'));
  expect(success(await s.invoke('approve', { ...command, ...version(approved) }))).toEqual(approved);
  if (sourceMode === 'manual') {
    expect(view.events[0].reason).toBe('reviewer-attested');
    expect(s.calls.some(c => c.service === 'wiki')).toBe(false);
  }
  s.correct(keys.A);
  const reconciled = await s.scan(approved, 'manual-check');
  expect(finding(reconciled, keys.A).state).toBe('corrected');
  expect(success(await s.invoke('close', version(reconciled))).recall.phase).toBe('closed');
  expect(claims(s)).toHaveLength(0);
  expect(s.posts).toHaveLength(0);
});

test('open-only refuses closed A and permits only the reviewed open J', async () => {
  const s = site({ deliveryMode: 'open-only' });
  const view = await s.scan(await s.start(['A', 'J']));
  expect(await s.invoke('approve', s.review(view))).toEqual(error('BLOCKED'));
  expect(s.posts).toHaveLength(0);
  delete s.config.reply;
  const posted = success(await s.invoke('approve', await s.preview(view, keys.J)));
  expect(finding(posted, keys.J).state).toBe('posted');
  expect(s.posts).toEqual([{ key: keys.J, body: correctionText(source()), public: true }]);
  expect(claims(s)).toHaveLength(1);
});

test('restricted actor, non-owner and another installation cannot read or change the original recall', async () => {
  const s = site();
  const view = await s.scan(await s.start());
  const command = s.review(view);
  const id = { recallId: view.recall.id };
  for (const user of ['restricted', 'other-agent']) {
    expect(await s.invoke('get', id, user)).toEqual(error('DENIED'));
    expect(await s.invoke('approve', command, user)).toEqual(error('DENIED'));
  }
  expect(await s.invoke('get', id, actor, 'other')).toEqual({ ok: true, data: null });
  expect(await s.invoke('approve', command, actor, 'other')).toEqual(error('DENIED'));
  expect(await s.invoke('get', { ...id, actorId: actor })).toEqual(error('INVALID'));
  s.state.denied = '/wiki/api/v2/pages/D';
  expect(await s.invoke('get', latest)).toEqual(error('DENIED'));
  expect(await s.invoke('approve', command)).toEqual(error('DENIED'));
  expect(claims(s)).toHaveLength(0);
  expect(s.posts).toHaveLength(0);
});

test('403 and 429 on history leave durable gaps, no early close and no automatic retry', async () => {
  for (const fault of ['denied', 'limited']) {
    const s = site();
    let view = await s.start(['A', 'B']);
    s.state[fault] = request + '/comment';
    const result = await s.invoke('scan', step(view, 'incomplete'));
    if (fault === 'limited') expect(result).toEqual({ ok: false, error: { code: 'RETRY', retryAfter: 7 } });
    else expect(result.ok).toBe(true);
    expect(s.calls.filter(c => c.path === request + '/comment')).toHaveLength(1);
    view = success(await s.invoke('get', latest));
    expect(view.nextCursor).toBeTruthy();
    expect(view.recall.gaps).toContain('unread-1');
    expect(view.events.at(-1).externalId).toBe('incomplete');
    s.state[fault] = '';
    view = await s.scan(view);
    expect(view.recall.coverage).toBe('partial');
    expect(await s.invoke('close', version(view))).toEqual(error('BLOCKED'));
    expect((await s.scan(view, 'retry')).recall.coverage).toBe('complete');
    expect(s.posts).toHaveLength(0);
  }
});

test('role loss before mutation and target denial before disclosure are checked in the same invocation', async () => {
  const s = site();
  const view = await s.start();
  const size = s.records.size;
  s.state.afterRead = path => { if (path === request + '/comment') s.state.allowed = false; };
  expect(await s.invoke('scan', step(view, 'revoked'))).toEqual(error('DENIED'));
  expect(s.records.size).toBe(size);
  s.state.allowed = true;
  s.state.afterRead = () => {};
  s.state.afterCreate = key => { if (key.startsWith('p03:revision:')) s.state.denied = request; };
  expect(await s.invoke('scan', step(view, 'access'))).toEqual(error('DENIED'));
  expect(s.records.size).toBe(size + 1);
  s.state.denied = '';
  s.state.afterRead = path => { if (path === '/wiki/api/v2/pages/S') s.state.denied = request; };
  expect(await s.invoke('get', latest)).toEqual(error('DENIED'));
  expect(s.posts).toHaveLength(0);
});

test('permissions are current at conditional creation even after the store replays its journal', async () => {
  const s = site();
  const started = await s.start(['A']);
  const size = s.records.size;
  s.state.afterRead = path => {
    if (path === request + '/comment') s.state.afterGet = () => { s.state.allowed = false; };
  };
  expect(await s.invoke('scan', step(started, 'guard'))).toEqual(error('DENIED'));
  expect(s.records.size).toBe(size);
});

test('a correction during the post-reservation recipient check is visible to the final thread read', async () => {
  const s = site();
  const view = await s.scan(await s.start(['A']));
  s.state.afterCreate = key => {
    if (key.startsWith('p03:claim:')) s.state.afterRead = path => {
      if (path === request + '/participant') s.correct(keys.A);
    };
  };
  const saved = success(await s.invoke('approve', await s.preview(view)));
  expect(finding(saved, keys.A).state).toBe('blocked');
  expect(claims(s)).toHaveLength(1);
  expect(s.posts).toHaveLength(0);
});

test('server receipt of exact approval and proof of one recipient are required before reservation', async () => {
  const s = site();
  const view = await s.scan(await s.start(['A']));
  const command = s.review(view);
  const approved = s.config.reply;
  const envelope = await s.preview(view);
  delete s.config.reply;
  expect(await s.invoke('approve', command)).toEqual(error('BLOCKED'));
  for (const change of [
    { actorId: 'different' }, { reporter: 'someone-else' }, { issueId: 'new' }, { requestKey: keys.B },
    { message: 'altered' }, { draftId: 'stale' }, { recipientsReviewed: false }, { expiresAt: s.state.now }
  ]) {
    s.config.reply = { ...approved, ...change };
    expect(await s.invoke('approve', envelope)).toEqual(error('BLOCKED'));
  }
  s.config.reply = approved;
  s.state.complete = false;
  expect(await s.invoke('approve', envelope)).toEqual(error('BLOCKED'));
  s.state.complete = true;
  s.state.participants = [{ accountId: 'extra' }];
  expect(await s.invoke('approve', envelope)).toEqual(error('BLOCKED'));
  expect(claims(s)).toHaveLength(0);
  expect(s.posts).toHaveLength(0);
});

test.each([
  ['role', s => { s.state.allowed = false; }, 'DENIED'],
  ['target', s => { s.state.denied = request; }, 'DENIED'],
  ['source', s => { s.state.changedSource = true; }, 'STALE'],
  ['correction', s => s.correct(keys.A), 'STALE'],
  ['reporter', s => { s.state.reporter = 'new'; }, 'blocked'],
  ['participants', s => { s.state.participants = [{}]; }, 'blocked'],
  ['workflow', s => { s.state.closed = true; }, 'STALE']
])('a change to %s after the reservation stops delivery', async (name, change, expected) => {
  const s = site();
  const key = name === 'workflow' ? keys.J : keys.A;
  const view = await s.scan(await s.start([name === 'workflow' ? 'J' : 'A']));
  s.state.afterCreate = k => { if (k.startsWith('p03:claim:')) change(s); };
  const reply = await s.invoke('approve', await s.preview(view, key));
  expect(results.approve(reply)).toBe(true);
  expect(reply.ok ? finding(reply.data, key).state : reply.error.code).toBe(expected);
  expect(claims(s)).toHaveLength(1);
  expect(s.posts).toHaveLength(0);
});

test('simultaneous approvals have one winner and one create-only collision', async () => {
  const s = site();
  const command = await s.preview(await s.scan(await s.start(['A'])));
  const responses = await Promise.all([s.invoke('approve', command), s.invoke('approve', command)]);
  expect(responses.map(r => r.ok ? 'posted' : r.error.code).sort()).toEqual(['BUSY', 'posted']);
  expect(s.state.collisions).toBe(1);
  expect(s.posts).toHaveLength(1);
  expect(claims(s)).toHaveLength(1);
  expect(success(await s.invoke('get', latest)).counts.posted).toBe(1);
});

test.each(['claim', 'post'])('lost %s acknowledgment is never retried, including after reload', async fault => {
  const s = site();
  const command = await s.preview(await s.scan(await s.start(['A'])));
  s.state.lost = fault === 'post';
  s.state.afterCreate = key => {
    if (key.startsWith('p03:claim:') && fault === 'claim') throw new Error('Unknown claim result');
  };
  expect(await s.invoke('approve', command)).toEqual(error('UNCERTAIN'));
  const saved = success(await s.invoke('get', latest));
  expect(finding(saved, keys.A).state).toBe('uncertain');
  expect(await s.invoke('approve', command)).toEqual(error('STALE'));
  expect(await s.invoke('close', version(saved))).toEqual(error('BLOCKED'));
  const current = await s.scan(saved, 'reconcile');
  expect(finding(current, keys.A).state).toBe(fault === 'post' ? 'corrected' : 'uncertain');
  expect(s.posts).toHaveLength(fault === 'post' ? 1 : 0);
  expect(claims(s)).toHaveLength(1);
});

test.each([403, 429])('a rejected POST (%i) consumes the claim and stays blocked', async refusal => {
  const s = site();
  const command = await s.preview(await s.scan(await s.start(['A'])));
  s.state.refusal = refusal;
  const saved = success(await s.invoke('approve', command));
  expect(finding(saved, keys.A).state).toBe('blocked');
  expect(await s.invoke('approve', command)).toEqual(error('STALE'));
  expect(s.posts).toHaveLength(1);
  expect(success((await s.observe())[0]).evidence.filter(e => e.visibility === 'public')).toHaveLength(1);
  expect(claims(s)).toHaveLength(1);
});

test('only matching successful GET proofs are reused, with detached values and no private content', async () => {
  const proof = { issueKey: keys.A, serviceDeskId: '10' };
  const send = vi.fn(async () => ({ status: 200, body: { ...proof, privateNote: canary } }));
  const cached = invocationProofs({ jsm: send, wiki: send });
  const args = { context, method: 'GET', path: request, query: { x: '1', y: '2' } };
  await cached.jsm(args);
  const hit = await cached.jsm({ ...args, query: { y: '2', x: '1' } });
  expect(hit.body).toEqual(proof);
  hit.body.issueKey = 'bad';
  expect((await cached.jsm(args)).body).toEqual(proof);
  expect(send).toHaveBeenCalledTimes(1);
  await cached.wiki(args);
  await cached.jsm({ ...args, context: { ...context, actorId: 'other' } });
  await cached.jsm({ ...args, context: { ...context, installationId: 'other' } });
  await cached.jsm({ ...args, query: { x: '2' } });
  expect(send).toHaveBeenCalledTimes(5);
  for (let i = 0; i < 2; i++) {
    await cached.jsm({ ...args, path: request + '/comment' });
    await cached.jsm({ ...args, method: 'POST' });
  }
  expect(send).toHaveBeenCalledTimes(9);
  cached.clear();
  send.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ status: 429, body: proof })
    .mockResolvedValueOnce({ status: 403, body: proof }).mockResolvedValueOnce({ status: 200, body: {} });
  await expect(cached.jsm(args)).rejects.toThrow('network');
  for (const status of [429, 403, 200, 200]) expect((await cached.jsm(args)).status).toBe(status);
  expect(send).toHaveBeenCalledTimes(14);
});

test('concurrent proof reads share work, but invalidation isolates late completions', async () => {
  const late = Promise.withResolvers();
  const body = { issueKey: keys.A, serviceDeskId: '10' };
  const send = vi.fn().mockReturnValueOnce(late.promise).mockResolvedValue({ status: 200, body });
  const proofs = invocationProofs({ jsm: send, wiki: send });
  const args = { context, method: 'GET', path: request };
  const first = proofs.jsm(args);
  const second = proofs.jsm(args);
  expect(send).toHaveBeenCalledTimes(1);
  proofs.clear();
  expect((await proofs.jsm(args)).body).toEqual(body);
  late.resolve({ status: 403, body: null });
  expect((await first).status).toBe(403);
  expect((await second).status).toBe(403);
  expect((await proofs.jsm(args)).body).toEqual(body);
  expect(send).toHaveBeenCalledTimes(2);
});

test('revocation while replaying the final journal prevents a post', async () => {
  const s = site();
  const view = await s.scan(await s.start(['A']));
  s.state.afterCreate = key => {
    if (key.startsWith('p03:claim:')) s.state.afterRead = path => {
      if (path === request + '/comment') s.state.afterGet = () => { s.state.allowed = false; };
    };
  };
  const result = await s.invoke('approve', await s.preview(view));
  expect(result.ok).toBe(false);
  expect(claims(s)).toHaveLength(1);
  expect(s.posts).toHaveLength(0);
});

test('B06 independently checks the merged Sender and attempts', async () => {
  const reports = await runSenderConformance(createSender);
  expect(reports.map(r => r.scenario)).toEqual(scenarios);
  expect(reports).toHaveLength(13);
  expect(reports.every(r => r.ok)).toBe(true);
  expect(reports.reduce((n, r) => n + r.attempts, 0)).toBe(3);
});

test('measure permission reuse with the same synthetic 1 ms API delay and uncached KVS', async () => {
  async function measure(cacheReads) {
    const s = site({ cacheReads, latency: 1 });
    const started = await s.start();
    async function time(call) {
      const index = s.calls.length;
      const reads = s.state.reads;
      const begin = performance.now();
      const view = success(await call());
      const elapsed = Math.round(performance.now() - begin);
      const requests = s.calls.slice(index);
      const jira = requests.filter(c => c.service === 'jsm').length;
      return { view, sample: { jira, wiki: requests.length - jira, reads: s.state.reads - reads, elapsed } };
    }
    const scan = await time(() => s.invoke('scan', step(started, 'measure')));
    const complete = await s.scan(scan.view);
    const command = await s.preview(complete);
    const approval = await time(() => s.invoke('approve', command));
    expect(approval.view.counts.posted).toBe(1);
    return { scan: scan.sample, approval: approval.sample };
  }
  const before = await measure(false);
  const after = await measure(true);
  for (const key of ['scan', 'approval']) {
    expect(after[key].jira + after[key].wiki).toBeLessThan(before[key].jira + before[key].wiki);
    expect(after[key].reads).toBe(before[key].reads);
    expect(after[key].reads).toBeGreaterThan(0);
  }
  console.info('P05 synthetic timings (ms)', JSON.stringify({ before, after }));
});
