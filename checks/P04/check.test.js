import { afterAll, afterEach, expect, test, vi } from 'vitest';
import { methods, results } from '../../contracts/client.mjs';
import { correctionText, resolved } from '../../contracts/model.mjs';
import { comment, copyFixedAt, epoch, keys, scope, source } from '../../fixtures/v1.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { createOperations, createScanner, withPageMetadata } from '../../src/orchestration/index.js';
import { createAuth, createHandlers } from '../../src/resolvers/index.js';
import { createStore } from '../../src/storage/index.js';
import { classify } from '../../src/intelligence/index.js';

const context = { installationId: 'tenant', actorId: 'reviewer' };
const modes = { sourceMode: 'page', authorMode: 'verified', deliveryMode: 'approved' };
const selection = { pageId: 'S', oldVersion: 1 };
const latest = { latest: true };
const ok = data => ({ ok: true, data });
const fail = code => ({ ok: false, error: { code } });
const version = view => ({ recallId: view.recall.id, revision: view.recall.revision });
const finding = (view, target) => view.findings.find(f => f.targetId === target);
const ref = (view, target) => {
  const { id, evidenceRevision } = finding(view, target);
  return { ...version(view), findingId: id, evidenceRevision };
};
const approval = view => ({ ...ref(view, keys.A), draftId: finding(view, keys.A).draftId });
const decision = (view, target, action, extra) => ({ ...ref(view, target), action, reason: 'reviewed', ...extra });
const step = (view, runId) => ({ ...version(view), runId, ...(view.nextCursor && { cursor: view.nextCursor }) });
const start = (aliases, clientId = 'start') => ({ source: source(), scope: scope(aliases), clientId });
const count = (p, key) => p.calls[key];
const effects = p => ['Store.commit', 'Store.claim', 'Sender.approve', 'Writer.publicReply'].map(k => count(p, k));

let assertions = 0;
afterEach(() => { assertions += expect.getState().assertionCalls; vi.restoreAllMocks(); });
afterAll(() => console.info('P04 fixtures · ' + assertions + ' assertions'));

function world(scenario = 'empty', options = {}) {
  const p = createFakes({ scenario, context });
  let id = 0;
  const deps = { ...p.services, ...modes, matcher: { classify }, sender: p.sender,
    newId: () => 'id-' + ++id, now: () => epoch, ...options };
  const factory = withPageMetadata((actor, pin) => {
    if (actor.installationId !== context.installationId || pin.pageId !== 'S' || pin.oldVersion !== 1) {
      throw new Error('Unknown selection');
    }
    const { affectedVersion, variants } = source();
    return { affectedVersion, variants };
  });
  function reload(make = factory) {
    const scanner = createScanner(deps);
    const operations = make({ ...deps, scanner });
    const call = (method, command, actor = context) => operations[method]({ context: actor, command });
    async function data(method, command) {
      const result = await call(method, command);
      expect(result.ok, method + ' ' + result.error?.code).toBe(true);
      expect(results[method](result)).toBe(true);
      return result.data;
    }
    async function scan(view, runId = 'first') {
      for (let i = 0; i < 15; i++) {
        view = await data('scan', step(view, runId));
        if (!view.nextCursor) return view;
      }
      throw new Error('Unbounded scan');
    }
    return { operations, scanner, call, data, scan };
  }
  return { p, deps, reload, ...reload() };
}

async function publicIds(p, requestKey) {
  const read = await p.services.reader.thread({ context, scope: scope(), requestKey });
  return read.data.evidence.filter(e => e.visibility === 'public').map(e => e.evidenceId);
}

test('pin, replay start and cursor, reload, recover a gap, assign, post once, rescan twice, verify and close', async () => {
  const w = world();
  const { p, deps, data } = w;
  expect(await data('get', latest)).toBeNull();
  const pin = await data('source', selection);
  expect(pin).toEqual(source());
  const input = { ...start(), source: pin };
  const initial = await data('start', input);
  expect(initial.recall).toMatchObject({ ownerId: context.actorId, revision: 1, coverage: 'pending', source: pin });
  expect(await data('start', input)).toEqual(initial);
  expect(effects(p)).toEqual([1, 0, 0, 0]);

  const first = step(initial, 'run-1');
  const partial = await data('scan', first);
  expect(partial.nextCursor).toBeTruthy();
  expect(partial.recall.coverage).toBe('partial');
  expect(partial.events.at(-1)).toMatchObject({ action: 'scan', externalId: 'run-1' });
  expect(count(p, 'Reader.thread')).toBe(1);
  expect(await w.call('approve', approval(partial))).toEqual(fail('BLOCKED'));
  const resume = step(partial, 'run-1');
  const read = vi.spyOn(deps.reader, 'thread');
  read.mockResolvedValueOnce(ok({ requestKey: keys.B, status: 'closed', evidence: [], complete: false }));
  const interrupted = await data('scan', resume);
  expect(await w.call('scan', resume)).toEqual(fail('STALE'));
  expect(read).toHaveBeenCalledTimes(1);
  expect(effects(p)).toEqual([3, 0, 0, 0]);

  const fresh = w.reload();
  let view = await fresh.data('get', { recallId: initial.recall.id });
  expect(view).toEqual(interrupted);
  expect(await fresh.call('scan', step(view, 'different'))).toEqual(fail('STALE'));
  view = await fresh.scan(view, 'run-1');
  expect(view.recall).toMatchObject({ coverage: 'partial', gaps: ['unread-2'] });
  expect(view.nextCursor).toBeUndefined();
  expect(await fresh.call('close', version(view))).toEqual(fail('BLOCKED'));
  view = await fresh.scan(view, 'recovery');
  expect(view.recall.coverage).toBe('complete');
  expect(finding(view, keys.A)).toMatchObject({ state: 'ready', draft: correctionText(pin) });
  expect(finding(view, keys.B)).toMatchObject({ label: 'warning', state: 'excluded' });
  expect(finding(view, 'D')).toMatchObject({ label: 'copy', state: 'pending' });
  expect(await fresh.call('decide', decision(view, 'D', 'exclude'))).toEqual(fail('BLOCKED'));
  view = await fresh.data('decide', decision(view, 'D', 'assign', { assignee: 'editor' }));
  expect(view.recall.ownerId).toBe(context.actorId);
  expect(await publicIds(p, keys.A)).toEqual(['c1']);
  expect(count(p, 'Writer.publicReply')).toBe(0);
  const approve = approval(view);
  const sent = await fresh.data('approve', approve);
  expect(await fresh.call('approve', approve)).toEqual(fail('STALE'));
  expect(finding(sent, keys.A)).toMatchObject({ state: 'posted', publicCommentId: 'posted-' + keys.A });
  const restored = w.reload();
  view = await restored.data('get', latest);
  expect(view).toEqual(sent);
  for (const run of ['again', 'twice']) {
    view = await restored.scan(view, run);
    expect(view.counts).toMatchObject({ total: 3, posted: 1, excluded: 1, pending: 1 });
    expect(finding(view, 'D')).toMatchObject({ state: 'assigned', assignee: 'editor' });
    expect(new Set(view.evidence.map(e => e.evidenceId)).size).toBe(view.evidence.length);
    expect(await publicIds(p, keys.A)).toEqual(['c1', 'posted-' + keys.A]);
    expect(await publicIds(p, keys.B)).toEqual(['b1']);
  }
  expect(effects(p).slice(1)).toEqual([1, 1, 1]);
  expect(await restored.call('close', version(view))).toEqual(fail('BLOCKED'));
  const verify = decision(view, 'D', 'verify');
  expect(await restored.call('decide', verify)).toEqual(fail('BLOCKED'));
  p.setTime(copyFixedAt);
  const fixed = await restored.data('decide', verify);
  expect(finding(fixed, 'D')).toMatchObject({ state: 'verified', assignee: 'editor', evidenceRevision: 2 });
  expect(fixed.evidence.filter(e => e.targetId === 'D').map(e => e.version)).toEqual([1, 2]);
  expect(resolved(fixed)).toBe(true);
  const closed = await restored.data('close', version(fixed));
  expect(closed.recall.phase).toBe('closed');
  expect(closed.events.slice(0, sent.events.length)).toEqual(sent.events);
  expect([...new Set(closed.events.map(e => e.revision))]).toEqual(
    Array.from({ length: closed.recall.revision }, (_, i) => i + 1));
  expect(closed.events.every(e => e.actorId === context.actorId)).toBe(true);
  expect(JSON.stringify(closed)).not.toContain('PRIVATE-CANARY');
  expect(await restored.data('get', latest)).toEqual(closed);
  expect(await restored.call('scan', step(closed, 'no'))).toEqual(fail('BLOCKED'));
  expect(await restored.call('close', version(closed))).toEqual(fail('BLOCKED'));
});

test('P03 journal resumes with a fresh store, rejects the wrong run and records each consumed cursor once', async () => {
  const records = new Map();
  const storage = {
    async get(key) { return structuredClone(records.get(key)); },
    async create(key, value) {
      if (records.has(key)) return false;
      records.set(key, structuredClone(value));
      return true;
    }
  };
  const w = world();
  const restore = () => {
    w.deps.store = createStore({ ...w.deps, storage });
    return w.reload();
  };
  const a = restore();
  const [one, two] = await Promise.all([a.data('start', start()), a.data('start', start())]);
  expect(one).toEqual(two);
  const first = await a.data('scan', step(one, 'stable'));
  const b = restore();
  expect(await b.data('get', latest)).toEqual(first);
  expect(await b.call('scan', step(first, 'wrong'))).toEqual(fail('STALE'));
  const second = await b.data('scan', step(first, 'stable'));
  expect(await b.call('scan', { ...step(first, 'stable'), revision: second.recall.revision })).toEqual(fail('STALE'));
  const done = await restore().scan(second, 'stable');
  expect(await restore().data('start', start())).toEqual(done);
  expect(await b.call('scan', step(done, 'stable'))).toEqual(fail('STALE'));
  const log = [...records.values()].filter(v => v.runId);
  expect(log.map(entry => [entry.runId, entry.cursor])).toEqual([
    ['stable', undefined], ['stable', first.nextCursor], ['stable', second.nextCursor]
  ]);
  expect(JSON.stringify(log)).not.toContain('PRIVATE-CANARY');
  const foreign = { ...context, installationId: 'other' };
  expect(await b.call('scan', step(done, 'alien'), foreign)).toEqual(fail('DENIED'));
  expect(await b.call('get', latest, { ...context, actorId: 'other' })).toEqual(fail('DENIED'));
});

test('v1 comparison never fabricates a product release or accepts unbound metadata for delivery', async () => {
  const w = world();
  const direct = w.reload(createOperations);
  const pin = await direct.data('source', selection);
  expect(pin).toMatchObject({ currentVersion: 2, affectedVersion: 'unspecified', variants: [] });
  const view = await direct.scan(await direct.data('start', { ...start(['A']), source: pin }));
  expect(await direct.call('approve', approval(view))).toEqual(fail('BLOCKED'));
  expect(effects(w.p).slice(1)).toEqual([0, 0, 0]);
});

test('pins resist forged text, release, variants, wrong revision, wrong page and idempotency collisions', async () => {
  const w = world();
  for (const field of [{ replacement: 'changed' }, { oldText: 'other' }, { affectedVersion: 'other' },
    { variants: [] }, { currentVersion: 3 }]) {
    expect(await w.call('start', { ...start(), source: { ...source(), ...field } })).toEqual(fail('STALE'));
  }
  const page = vi.spyOn(w.deps.reader, 'page');
  page.mockResolvedValueOnce(ok({ pageId: 'D', text: 'wrong', version: 1, at: epoch, permalink: 'https://example.invalid/' }));
  expect(await w.call('source', selection)).toEqual(fail('PARTIAL'));
  expect(effects(w.p)).toEqual([0, 0, 0, 0]);
  await w.data('start', start());
  expect(await w.call('start', start(['A']))).toEqual(fail('STALE'));
  expect(effects(w.p)).toEqual([1, 0, 0, 0]);
});

test('P02 handlers and real permission checks deny a revoked target before effects or disclosure', async () => {
  let revoked = false;
  const jsm = vi.fn(async ({ path }) => {
    const response = body => ({ status: 200, body });
    if (path.endsWith('/servicedesk')) return response({ values: [{ id: '1', projectKey: 'DEMO' }], isLastPage: true });
    if (path.endsWith('/queue')) return response({ values: [] });
    if (path.endsWith('/mypermissions')) return response({ permissions: {
      BROWSE_PROJECTS: { key: 'BROWSE_PROJECTS', havePermission: true }
    } });
    if (path.endsWith('/' + keys.B) && revoked) return { status: 403, body: {} };
    return response({ issueKey: path.split('/').at(-1), serviceDeskId: '1' });
  });
  const wiki = async ({ path }) => ({ status: 200, body: { id: path.split('/').at(-1), spaceId: 'space' } });
  const auth = createAuth({ jsm, wiki, ...modes });
  const w = world('review', { auth });
  const handlers = createHandlers({ auth, operations: w.operations });
  const view = w.p.view;
  expect(await handlers.get({ context, payload: latest })).toEqual(ok(view));
  revoked = true;
  const payloads = { get: latest, start: start(), decide: decision(view, keys.A, 'exclude'),
    approve: approval(view), scan: step(view, 'run'), close: version(view) };
  for (const [name, payload] of Object.entries(payloads)) {
    expect(await handlers[name]({ context, payload })).toEqual(fail('DENIED'));
  }
  expect(effects(w.p)).toEqual([0, 0, 0, 0]);
  expect(count(w.p, 'Reader.thread')).toBe(0);
  expect(count(w.p, 'Reader.page')).toBe(0);
});

test('reject forged input and foreign actors across all seven operations, no effects', async () => {
  const w = world('review');
  const view = w.p.view;
  const commands = { get: latest, source: selection, start: start(), scan: step(view, 'run'),
    decide: decision(view, 'D', 'assign', { assignee: 'editor' }), approve: approval(view), close: version(view) };
  for (const method of methods) {
    const command = commands[method];
    expect(await w.call(method, { ...command, actorId: 'reviewer' })).toEqual(fail('INVALID'));
    expect(await w.call(method, command, { ...context, actorId: 'stranger' })).toEqual(fail('DENIED'));
    expect(await w.call(method, command, { ...context, installationId: 'elsewhere' })).toEqual(fail('DENIED'));
  }
  for (const extra of [{ draft: 'edited' }, { recipients: [keys.B] }, { visibility: 'public' }]) {
    expect(await w.call('approve', { ...approval(view), ...extra })).toEqual(fail('INVALID'));
  }
  expect(await w.call('approve', { ...approval(view), findingId: 'outside' })).toEqual(fail('DENIED'));
  expect(effects(w.p)).toEqual([0, 0, 0, 0]);
});

test('reject swapped, foreign-owned and out-of-scope snapshots even from an overpermissive store', async () => {
  const w = world('review');
  const view = w.p.view;
  vi.spyOn(w.deps.store, 'load').mockResolvedValueOnce(ok({ ...view, recall: { ...view.recall, id: 'wrong' } }))
    .mockResolvedValueOnce(ok({ ...view, recall: { ...view.recall, ownerId: 'someone' } }))
    .mockResolvedValueOnce(ok({ ...view, evidence: [...view.evidence, comment('other', 'extra', 'out')] }));
  expect(await w.call('approve', approval(view))).toEqual(fail('DENIED'));
  expect(await w.call('get', latest)).toEqual(fail('DENIED'));
  expect(await w.call('get', latest)).toEqual(fail('DENIED'));
  expect(effects(w.p)).toEqual([0, 0, 0, 0]);
});

test('a grant revoked after the preflight read stops delegation before claims or commits', async () => {
  const w = world('review');
  const read = w.deps.reader.thread;
  vi.spyOn(w.deps.reader, 'thread').mockImplementationOnce(async args => {
    const result = await read(args);
    vi.spyOn(w.deps.auth, 'canReview').mockResolvedValue(fail('DENIED'));
    return result;
  });
  expect(await w.call('approve', approval(w.p.view))).toEqual(fail('DENIED'));
  expect(effects(w.p)).toEqual([0, 0, 0, 0]);
});

test('stale commands, bad evidence revisions and draft substitutions never reach the Sender', async () => {
  const w = world('review');
  const view = w.p.view;
  for (const patch of [{ revision: 1 }, { evidenceRevision: 9 }, { draftId: 'different' }]) {
    expect(await w.call('approve', { ...approval(view), ...patch })).toEqual(fail('STALE'));
  }
  expect(await w.call('close', { ...version(view), revision: 1 })).toEqual(fail('STALE'));
  expect(await w.call('decide', { ...decision(view, 'D', 'verify'), evidenceRevision: 2 })).toEqual(fail('STALE'));
  expect(await w.call('scan', { ...step(view, 'r'), cursor: 'invented' })).toEqual(fail('STALE'));
  expect(effects(w.p)).toEqual([0, 0, 0, 0]);
});

test.each(['approve', 'scan'])('changed S on %s invalidates stored drafts and retains the immutable pin', async method => {
  const w = world('review');
  const view = w.p.view;
  const read = w.deps.reader.page;
  vi.spyOn(w.deps.reader, 'page').mockImplementation(async args => {
    const result = await read(args);
    if (!args.version && args.pageId === 'S') result.data.version++;
    return result;
  });
  expect(await w.call(method, method === 'scan' ? step(view, 'run') : approval(view))).toEqual(fail('STALE'));
  const current = await w.data('get', latest);
  expect(current.recall).toMatchObject({ coverage: 'partial', source: source(), gaps: ['source-changed'] });
  expect(finding(current, keys.A).draftId).toBeUndefined();
  expect(finding(current, keys.A).draft).toBeUndefined();
  expect(await w.call('approve', approval(view))).toEqual(fail('STALE'));
  expect(effects(w.p).slice(1)).toEqual([0, 0, 0]);
});

test('edited comment with the same ID cannot reuse approval, later correction suppresses outreach', async () => {
  const w = world('review');
  const view = w.p.view;
  const read = w.deps.reader.thread;
  const spy = vi.spyOn(w.deps.reader, 'thread').mockImplementation(async args => {
    const result = await read(args);
    if (args.requestKey === keys.A) result.data.evidence[0].excerpt = source().variants[0];
    return result;
  });
  expect(await w.call('approve', approval(view))).toEqual(fail('STALE'));
  const stale = await w.data('get', latest);
  expect(finding(stale, keys.A).draftId).toBeUndefined();
  const changed = await w.scan(stale, 'edit');
  expect(finding(changed, keys.A)).toMatchObject({ label: 'paraphrase', state: 'pending', evidenceRevision: 2 });
  const confirmed = await w.data('decide', decision(changed, keys.A, 'confirm'));
  expect(finding(confirmed, keys.A).draftId).not.toBe(approval(view).draftId);
  spy.mockImplementation(async args => {
    const result = await read(args);
    if (args.requestKey === keys.A) result.data.evidence.push(comment(keys.A, 'late', source().replacement, 'agent', epoch));
    return result;
  });
  expect(await w.call('approve', approval(confirmed))).toEqual(fail('STALE'));
  const fixed = await w.scan(await w.data('get', latest), 'fixed');
  expect(finding(fixed, keys.A)).toMatchObject({ state: 'corrected', evidenceIds: ['c1', 'late'] });
  expect(effects(w.p).slice(1)).toEqual([0, 0, 0]);
});

test('reader 403 leaves a durable open gap even with no pending findings', async () => {
  const w = world();
  const first = await w.scan(await w.data('start', start(['B'])));
  expect(resolved(first)).toBe(true);
  vi.spyOn(w.deps.reader, 'thread').mockResolvedValueOnce(fail('DENIED'));
  const gap = await w.scan(first, 'denied');
  expect(gap.recall).toMatchObject({ coverage: 'partial', gaps: ['unread-1'] });
  expect(gap.evidence.every(item => !('excerpt' in item))).toBe(true);
  expect(await w.reload().data('get', latest)).toEqual(gap);
  expect(await w.call('close', version(gap))).toEqual(fail('BLOCKED'));
  const recovered = await w.scan(gap, 'restored');
  expect(resolved(recovered)).toBe(true);
});

test('private body injection and conflicting duplicates are never classified, retained or logged', async () => {
  const w = world();
  const startView = await w.data('start', start(['A']));
  const match = vi.spyOn(w.deps.matcher, 'classify');
  const spies = ['log', 'error', 'warn', 'info', 'debug'].map(name => vi.spyOn(console, name));
  const internal = comment(keys.A, 'secret', '', 'agent', epoch, 'internal');
  const item = comment(keys.A, 'duplicate', source().oldText);
  const read = vi.spyOn(w.deps.reader, 'thread');
  let view = startView;
  for (const evidence of [[{ ...internal, excerpt: 'PRIVATE-CANARY' }], [item, { ...item, excerpt: 'different' }]]) {
    read.mockResolvedValueOnce(ok({ requestKey: keys.A, status: 'closed', complete: true, evidence }));
    view = await w.scan(view, 'bad-' + view.recall.revision);
    expect(view.recall.coverage).toBe('partial');
    expect(view.evidence).toEqual([]);
  }
  expect(match).not.toHaveBeenCalled();
  read.mockResolvedValueOnce(ok({ requestKey: keys.A, status: 'closed', complete: true, evidence: [item, item] }));
  view = await w.scan(view, 'overlap');
  expect(view.evidence).toEqual([item]);
  const excluded = await w.data('decide', decision(view, keys.A, 'exclude', { reason: 'PRIVATE-CANARY message' }));
  expect(JSON.stringify(excluded)).not.toContain('PRIVATE-CANARY');
  for (const spy of spies) expect(spy).not.toHaveBeenCalled();
});

test('half-open dates limit exposure while E keeps its later correction, H stays escalated and I stays private', async () => {
  const w = world();
  const input = start(['A', 'E', 'H', 'I', 'X', 'J']);
  input.scope.from = '2026-12-02T01:00:00Z';
  const read = w.deps.reader.thread;
  vi.spyOn(w.deps.reader, 'thread').mockImplementation(async args => {
    const result = await read(args);
    if (args.requestKey === keys.J) result.data.evidence[0].at = input.scope.to;
    return result;
  });
  const view = await w.scan(await w.data('start', input));
  expect(finding(view, keys.A).state).toBe('ready');
  expect(finding(view, keys.J).state).toBe('excluded');
  expect(finding(view, keys.E)).toMatchObject({ state: 'corrected', evidenceIds: ['e1', 'e2'] });
  expect(finding(view, keys.H).state).toBe('escalated');
  expect(finding(view, keys.I)).toMatchObject({ label: 'internal', state: 'excluded' });
  expect(finding(view, keys.X)).toMatchObject({ state: 'pending', label: 'ambiguous' });
  expect(JSON.stringify(view)).not.toContain('PRIVATE-CANARY');
  expect(await w.call('decide', decision(view, keys.X, 'confirm'))).toEqual(fail('BLOCKED'));
});

test('manual attestation keeps local decisions through reload with no page reads or sends', async () => {
  const w = world('empty', { sourceMode: 'manual', deliveryMode: 'manual' });
  const { replacement, affectedVersion, oldText, variants } = source();
  const input = start(['A', 'X']);
  delete input.scope.spaceId;
  input.source = { mode: 'manual', replacement, affectedVersion, oldText, variants };
  const { call, data, scan } = w.reload(createOperations);
  expect(await call('source', selection)).toEqual(fail('BLOCKED'));
  let view = await scan(await data('start', input));
  expect(view.events[0].reason).toBe('reviewer-attested');
  view = await data('approve', approval(view));
  expect(view.events.at(-1)).toMatchObject({ action: 'approve', reason: 'manual-approval' });
  view = await data('decide', decision(view, keys.X, 'escalate'));
  view = await data('decide', decision(view, keys.A, 'exclude'));
  const restored = await w.reload(createOperations).data('get', latest);
  expect(restored).toEqual(view);
  const again = await scan(restored, 'again');
  expect(finding(again, keys.A).state).toBe('excluded');
  expect(finding(again, keys.X).state).toBe('escalated');
  expect(count(w.p, 'Reader.page')).toBe(0);
  expect(effects(w.p).slice(1)).toEqual([0, 0, 0]);
});

test('lost acknowledgment remains uncertain until full history proves the correction, never retries', async () => {
  const w = world('uncertain');
  const command = approval(w.p.view);
  expect(await w.call('approve', command)).toEqual(fail('UNCERTAIN'));
  const view = await w.reload().data('get', latest);
  expect(finding(view, keys.A)).toMatchObject({ state: 'uncertain' });
  expect(await w.call('approve', command)).toEqual(fail('STALE'));
  expect(await w.call('decide', decision(view, keys.A, 'exclude'))).toEqual(fail('BLOCKED'));
  expect(await w.call('close', version(view))).toEqual(fail('BLOCKED'));
  const reconciled = await w.scan(view, 'reconcile');
  expect(finding(reconciled, keys.A).state).toBe('corrected');
  expect(await publicIds(w.p, keys.A)).toHaveLength(2);
  expect(effects(w.p).slice(1)).toEqual([1, 1, 1]);
});

test('thrown Sender leaves a durable blocker even without a receipt', async () => {
  const approve = vi.fn(async () => { throw new Error('untrusted detail'); });
  const w = world('review', { sender: { approve } });
  const command = approval(w.p.view);
  expect(await w.call('approve', command)).toEqual(fail('UNCERTAIN'));
  const next = await w.scan(await w.data('get', latest));
  expect(finding(next, keys.A).state).toBe('uncertain');
  expect(await w.call('approve', command)).toEqual(fail('STALE'));
  expect(approve).toHaveBeenCalledTimes(1);
});

test('blocked delivery stays blocked through escalation and assignment', async () => {
  const w = world('blocked');
  let view = await w.data('approve', approval(w.p.view));
  expect(finding(view, keys.A).state).toBe('blocked');
  view = await w.data('decide', decision(view, keys.A, 'assign', { assignee: 'editor' }));
  view = await w.data('decide', decision(view, keys.A, 'escalate'));
  expect(finding(view, keys.A)).toMatchObject({ state: 'blocked', assignee: 'editor' });
  expect(await w.call('decide', decision(view, keys.A, 'exclude'))).toEqual(fail('BLOCKED'));
  expect(await w.call('close', version(view))).toEqual(fail('BLOCKED'));
});

test('a clean rescan alone cannot verify D and a new stale version resets the verification baseline', async () => {
  const w = world();
  const view = await w.scan(await w.data('start', start(['D'])));
  w.p.setTime(copyFixedAt);
  const scanned = await w.scan(view, 'updated');
  expect(finding(scanned, 'D').state).toBe('pending');
  const page = w.deps.reader.page;
  const spy = vi.spyOn(w.deps.reader, 'page').mockImplementation(async args => {
    const result = await page(args);
    if (args.pageId === 'D') result.data.text += ' ' + source().variants[0];
    return result;
  });
  expect(await w.call('decide', decision(scanned, 'D', 'verify'))).toEqual(fail('BLOCKED'));
  const stale = await w.scan(scanned, 'mixed');
  expect(finding(stale, 'D').evidenceRevision).toBe(2);
  spy.mockRestore();
  expect(await w.call('decide', decision(stale, 'D', 'verify'))).toEqual(fail('BLOCKED'));
  expect(await w.call('close', version(stale))).toEqual(fail('BLOCKED'));
});

test('simultaneous human approvals delegate the exact draft and request, only one post wins', async () => {
  const w = world('review');
  const view = w.p.view;
  const command = approval(view);
  const sender = vi.spyOn(w.deps.sender, 'approve');
  const outcomes = await Promise.all([w.call('approve', command), w.call('approve', command)]);
  expect(outcomes.filter(r => r.ok)).toHaveLength(1);
  expect(['BUSY', 'STALE']).toContain(outcomes.find(r => !r.ok).error.code);
  expect(sender).toHaveBeenCalledWith({ context, command, view });
  expect(count(w.p, 'Writer.publicReply')).toBe(1);
  expect(await publicIds(w.p, keys.A)).toEqual(['c1', 'posted-' + keys.A]);
  expect(await publicIds(w.p, keys.B)).toEqual(['b1']);
});

test('concurrent exclusion during thread recheck prevents even a Sender call', async () => {
  const w = world('review');
  const view = w.p.view;
  const read = w.deps.reader.thread;
  vi.spyOn(w.deps.reader, 'thread').mockImplementationOnce(async args => {
    const result = await read(args);
    await w.data('decide', decision(view, keys.A, 'exclude'));
    return result;
  });
  expect(await w.call('approve', approval(view))).toEqual(fail('STALE'));
  expect(effects(w.p)).toEqual([1, 0, 0, 0]);
});

test('open-only refuses closed A, manual approval records the exact draft without delivery', async () => {
  const limited = world('review', { deliveryMode: 'open-only' });
  expect(await limited.call('approve', approval(limited.p.view))).toEqual(fail('BLOCKED'));
  expect(effects(limited.p)).toEqual([0, 0, 0, 0]);
  const w = world('review', { deliveryMode: 'manual' });
  const input = approval(w.p.view);
  const result = await w.data('approve', input);
  expect(result.events.at(-1)).toMatchObject({ action: 'approve', reason: 'manual-approval',
    findingId: input.findingId, externalId: input.draftId });
  expect(finding(result, keys.A).state).toBe('ready');
  expect(await w.data('approve', approval(result))).toEqual(result);
  expect(await w.call('approve', input)).toEqual(fail('STALE'));
  expect(effects(w.p)).toEqual([1, 0, 0, 0]);
});

test('rate limits retain the delay and durable incomplete coverage without automatic retries', async () => {
  const w = world();
  const view = await w.data('start', start(['B']));
  const limit = { ok: false, error: { code: 'RETRY', retryAfter: 17 } };
  const read = vi.spyOn(w.deps.reader, 'thread').mockResolvedValueOnce(limit);
  expect(await w.call('scan', step(view, 'limited'))).toEqual(limit);
  expect(read).toHaveBeenCalledTimes(1);
  const gap = await w.data('get', latest);
  expect(gap.recall.coverage).toBe('partial');
  expect(await w.call('close', version(gap))).toEqual(fail('BLOCKED'));
  expect(resolved(await w.scan(gap, 'after-delay'))).toBe(true);
});

test('renewed advice after a correction needs fresh review and prevents closure', async () => {
  const w = world();
  const fixed = await w.scan(await w.data('start', start(['E'])));
  expect(resolved(fixed)).toBe(true);
  const read = w.deps.reader.thread;
  vi.spyOn(w.deps.reader, 'thread').mockImplementation(async args => {
    const result = await read(args);
    result.data.evidence.push(comment(keys.E, 'again', source().oldText, 'agent', epoch));
    return result;
  });
  const again = await w.scan(fixed, 'repeat');
  expect(finding(again, keys.E)).toMatchObject({ state: 'pending', label: 'ambiguous', evidenceRevision: 2 });
  expect(await w.call('close', version(again))).toEqual(fail('BLOCKED'));
  expect(effects(w.p).slice(1)).toEqual([0, 0, 0]);
});

test('a reintroduced copy after verification requires another later verified version', async () => {
  const w = world();
  const view = await w.scan(await w.data('start', start(['D'])));
  w.p.setTime(copyFixedAt);
  const fixed = await w.data('decide', decision(view, 'D', 'verify'));
  const read = w.deps.reader.page;
  let versionNumber = 3;
  vi.spyOn(w.deps.reader, 'page').mockImplementation(async args => {
    const result = await read(args);
    if (args.pageId === 'D') {
      result.data.version = versionNumber;
      result.data.text = versionNumber === 3 ? source().oldText : source().replacement;
    }
    return result;
  });
  const changed = await w.scan(fixed, 'reintroduced');
  expect(resolved(changed)).toBe(false);
  expect(await w.call('decide', decision(changed, 'D', 'verify'))).toEqual(fail('BLOCKED'));
  versionNumber++;
  const checked = await w.data('decide', decision(changed, 'D', 'verify'));
  expect(checked.evidence.map(e => e.version)).toEqual([1, 2, 3, 4]);
  expect(resolved(checked)).toBe(true);
});

test('restored copy access can verify a correction made during a 403 gap', async () => {
  const w = world();
  const view = await w.scan(await w.data('start', start(['D'])));
  const read = w.deps.reader.page;
  const spy = vi.spyOn(w.deps.reader, 'page').mockImplementation(args =>
    args.pageId === 'D' ? Promise.resolve(fail('DENIED')) : read(args));
  const denied = await w.scan(view, 'denied');
  expect(denied.recall.coverage).toBe('partial');
  expect(denied.evidence[0].excerpt).toBeUndefined();
  spy.mockRestore();
  w.p.setTime(copyFixedAt);
  const restored = await w.scan(denied, 'restored');
  expect(resolved(restored)).toBe(false);
  const fixed = await w.data('decide', decision(restored, 'D', 'verify'));
  expect(fixed.evidence.map(e => e.version)).toEqual([1, 2]);
  expect(resolved(fixed)).toBe(true);
});

test('real factory with F03 ports protects sender access and preserves prior decisions', async () => {
  const w = world('review');
  w.deps.matcher = w.p.services.matcher;
  const { data, scan } = w.reload(createOperations);
  const before = await data('get', latest);
  const assigned = await data('decide', decision(before, 'D', 'assign', { assignee: 'editor' }));
  const posted = await data('approve', approval(assigned));
  const restored = await scan(posted, 'new-run');
  expect(restored.counts).toMatchObject({ posted: 1, pending: 1, excluded: 1 });
  expect(finding(restored, 'D').assignee).toBe('editor');
  expect(count(w.p, 'Writer.publicReply')).toBe(1);
});
