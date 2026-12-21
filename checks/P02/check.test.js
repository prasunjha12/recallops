import { afterAll, afterEach, expect, test, vi } from 'vitest';
import { methods, results, validateCommand } from '../../contracts/client.mjs';
import { examples, review } from '../../contracts/examples.mjs';
import { tally } from '../../contracts/model.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { createAuth, createHandlers, handler } from '../../src/resolvers/index.js';

const context = { actorId: 'reviewer', installationId: 'installation-1' };
const deskPath = '/rest/servicedeskapi/servicedesk';
const requestPath = '/rest/servicedeskapi/request/DEMO-1';
const copyPath = '/wiki/api/v2/pages/D';
const sourcePath = '/wiki/api/v2/pages/S';
const ok = data => ({ ok: true, data });
const fail = code => ({ ok: false, error: { code } });
const response = (body, status = 200) => ({ status, body });
const scoped = { context, scope: examples.start.scope, ownerId: context.actorId };

let assertions = 0;
function check(value) {
  assertions++;
  return expect(value);
}

afterAll(() => console.info(`P02 fixtures · ${assertions} assertions`));
afterEach(() => vi.restoreAllMocks());

function transportFixture(sourceMode = 'page') {
  const overrides = new Map();
  const desk = { projectKey: 'DEMO', id: '10' };
  const jsm = vi.fn(async ({ context: caller, path, query }) => {
    if (caller.installationId !== context.installationId) return response({}, 404);
    if (overrides.has(path)) return overrides.get(path);
    switch (path) {
      case deskPath: return response({ values: [desk], isLastPage: true });
      case `${deskPath}/10/queue`:
        return caller.actorId === 'requester' ? response({}, 403) : response({ values: [] });
      case '/rest/api/3/mypermissions':
        return response({ permissions: { BROWSE_PROJECTS: {
          key: 'BROWSE_PROJECTS', havePermission: query.projectKey === 'DEMO'
        } } });
      case requestPath: return response({ issueKey: 'DEMO-1', serviceDeskId: '10' });
      default: return response({}, 404);
    }
  });
  const wiki = vi.fn(async ({ path, context: caller }) => {
    if (caller.installationId !== context.installationId) return response({}, 404);
    if (overrides.has(path)) return overrides.get(path);
    if (path === sourcePath) return response({ id: 'S', spaceId: 'source-space' });
    if (path === copyPath) return response({ id: 'D', spaceId: 'space' });
    return response({}, 404);
  });
  const auth = createAuth({ jsm, wiki, sourceMode, authorMode: 'verified', deliveryMode: 'approved' });
  return { auth, jsm, wiki, overrides };
}

function closedView() {
  const view = structuredClone(review);
  view.recall.phase = 'closed';
  view.recall.revision++;
  view.findings = [];
  view.evidence = [];
  view.counts = tally(view.findings);
  return view;
}

function fixtureAuthOperations(fakes) {
  return Object.fromEntries(methods.map(method => [
    method, ({ command }) => fakes.client[method](command)
  ]));
}

function handlerFixture(responses = {}, mode = 'page') {
  const platform = transportFixture(mode);
  const approve = structuredClone(review);
  approve.findings[0].state = 'posted';
  approve.findings[0].publicCommentId = 'fixture-public';
  delete approve.findings[0].draft;
  delete approve.findings[0].draftId;
  approve.counts = tally(approve.findings);

  const output = { source: ok(review.recall.source), close: ok(closedView()), approve: ok(approve), ...responses };
  const operations = Object.fromEntries(methods.map(method => [
    method, vi.fn(async () => structuredClone(output[method] ?? ok(review)))
  ]));
  const canReview = vi.spyOn(platform.auth, 'canReview');
  const handlers = createHandlers({ auth: platform.auth, operations });
  return { ...platform, canReview, handlers, operations };
}

function zeroOperations(operations) {
  check(Object.values(operations).reduce((sum, operation) => sum + operation.mock.calls.length, 0)).toBe(0);
}

test('Auth verifies agent and project, then binds request and page to their actual container', async () => {
  const { auth, jsm, wiki } = transportFixture();
  check(await auth.canReview({ ...scoped, targetId: 'DEMO-1' })).toEqual(ok(true));
  check(jsm.mock.calls.map(([args]) => args.path)).toEqual([
    deskPath, `${deskPath}/10/queue`, '/rest/api/3/mypermissions', requestPath
  ]);
  check(await auth.canReview({ ...scoped, targetId: 'D' })).toEqual(ok(true));
  check(wiki).toHaveBeenCalledExactlyOnceWith({ context, method: 'GET', path: copyPath });
  check([...jsm.mock.calls, ...wiki.mock.calls].every(([args]) =>
    args.method === 'GET' && args.context === context)).toBe(true);
});

test.each([
  ['wrong creator', { ...scoped, ownerId: 'another-reviewer' }],
  ['missing actor', { ...scoped, context: { installationId: 'installation-1' } }],
  ['missing installation', { ...scoped, context: { actorId: 'reviewer' } }],
  ['anonymous actor', { ...scoped, context: { ...context, actorId: 'unidentified' } }],
  ['outside scope', { ...scoped, targetId: 'OTHER-1' }],
  ['ambiguous target kind', { ...scoped, targetId: 'D', scope: { ...scoped.scope, requestKeys: ['D'] } }],
  ['copy with unpinned space', { ...scoped, targetId: 'D', scope: {
    projectKey: 'DEMO', requestKeys: [], pageIds: ['D'], from: scoped.scope.from, to: scoped.scope.to
  } }]
])('Auth denies %s before transport', async (_label, args) => {
  const { auth, jsm, wiki } = transportFixture();
  check(await auth.canReview(args)).toEqual(fail('DENIED'));
  check(jsm).not.toHaveBeenCalled();
  check(wiki).not.toHaveBeenCalled();
});

test.each([
  ['invalid project', { ...scoped, scope: { ...scoped.scope, projectKey: 'UNKNOWN' } }, deskPath,
    response({ values: [{ id: '10', projectKey: 'DEMO' }], isLastPage: true })],
  ['unproven agent', scoped, `${deskPath}/10/queue`, response({ agent: true })],
  ['project permission revoked', scoped, '/rest/api/3/mypermissions',
    response({ permissions: { BROWSE_PROJECTS: { key: 'BROWSE_PROJECTS', havePermission: false } } })],
  ['inaccessible request', { ...scoped, targetId: 'DEMO-1' }, requestPath, response({}, 403)],
  ['swapped request key', { ...scoped, targetId: 'DEMO-1' }, requestPath,
    response({ issueKey: 'DEMO-2', serviceDeskId: '10' })],
  ['swapped service desk', { ...scoped, targetId: 'DEMO-1' }, requestPath,
    response({ issueKey: 'DEMO-1', serviceDeskId: '11' })],
  ['inaccessible page', { ...scoped, targetId: 'D' }, copyPath, response({}, 404)],
  ['swapped page ID', { ...scoped, targetId: 'D' }, copyPath, response({ id: 'E', spaceId: 'space' })],
  ['swapped page space', { ...scoped, targetId: 'D' }, copyPath, response({ id: 'D', spaceId: 'other' })]
])('Auth denies %s with sanitized output', async (_label, args, path, override) => {
  const { auth, jsm, wiki, overrides } = transportFixture();
  overrides.set(path, override);
  check(await auth.canReview(args)).toEqual(fail('DENIED'));
  check([...jsm.mock.calls, ...wiki.mock.calls].filter(([call]) => call.path === path)).toHaveLength(1);
});

test('Auth follows bounded desk pagination and preserves a safe retry delay', async () => {
  const { auth, jsm, overrides } = transportFixture();
  jsm.mockImplementationOnce(async () => response({
    values: [{ id: '20', projectKey: 'WRONG' }], isLastPage: false
  }));
  check(await auth.canReview(scoped)).toEqual(ok(true));
  check(jsm.mock.calls[1][0].query).toEqual({ start: '1', limit: '25' });
  overrides.set(requestPath, { status: 429, body: { private: 'synthetic' }, retryAfter: 4 });
  check(await auth.canReview({ ...scoped, targetId: 'DEMO-1' })).toEqual({
    ok: false, error: { code: 'RETRY', retryAfter: 4 }
  });
  check(jsm.mock.calls.filter(([args]) => args.path === requestPath)).toHaveLength(1);
});

test.each(methods)('%s delegates one validated command with trusted context', async method => {
  const { operations, handlers, canReview } = handlerFixture();
  const payload = structuredClone(examples[method]);
  const result = await handlers[method]({ context, payload });
  check(result.ok).toBe(true);
  check(results[method](result)).toBe(true);
  check(operations[method]).toHaveBeenCalledExactlyOnceWith({ context, command: payload });
  check(operations[method].mock.calls[0][0].command).not.toBe(payload);
  check(canReview.mock.calls.every(([args]) => args.context.actorId === context.actorId &&
    args.context.installationId === context.installationId)).toBe(true);
});

const badPayloads = {
  source: { ...examples.source, oldVersion: 0 },
  start: { ...examples.start, scope: { ...examples.start.scope, role: 'agent' } },
  get: { ...examples.get, view: review },
  scan: { ...examples.scan, revision: Number.MAX_SAFE_INTEGER + 1 },
  decide: { ...examples.decide, visibility: 'public' },
  approve: { ...examples.approve, commentBody: 'arbitrary public message' },
  close: { ...examples.close, recallId: ' ' }
};

test.each(methods)('%s rejects malformed and forged payloads before authorization or delegation', async method => {
  const { operations, handlers, canReview } = handlerFixture();
  const call = payload => handlers[method]({ context, payload });
  check(await call(badPayloads[method])).toEqual(fail('INVALID'));
  check(await call({ ...examples[method], actorId: context.actorId })).toEqual(fail('INVALID'));
  check(await call({ ...examples[method], installationId: context.installationId })).toEqual(fail('INVALID'));
  check(canReview).not.toHaveBeenCalled();
  zeroOperations(operations);
});

test.each([
  ['requester', { ...context, actorId: 'requester' }],
  ['wrong installation', { ...context, installationId: 'other-installation' }],
  ['missing identity', undefined]
])('all seven handlers deny %s without delegation', async (_label, caller) => {
  const { operations, handlers, wiki } = handlerFixture();
  for (const method of methods) {
    check(await handlers[method]({ context: caller, payload: examples[method] })).toEqual(fail('DENIED'));
  }
  check(wiki).not.toHaveBeenCalled();
  zeroOperations(operations);
});

test('preflight denies start with a swapped or revoked target and source with a restricted page', async () => {
  const { handlers, operations, overrides } = handlerFixture();
  overrides.set(requestPath, response({ issueKey: 'DEMO-2', serviceDeskId: '10' }));
  check(await handlers.start({ context, payload: examples.start })).toEqual(fail('DENIED'));
  overrides.set(requestPath, response({}, 403));
  check(await handlers.start({ context, payload: examples.start })).toEqual(fail('DENIED'));
  overrides.set(sourcePath, response({}, 403));
  check(await handlers.source({ context, payload: examples.source })).toEqual(fail('DENIED'));
  check(await handlers.approve({ context, payload: { ...examples.approve, draft: 'PRIVATE-FIXTURE' } }))
    .toEqual(fail('INVALID'));
  check(await handlers.approve({ context, payload: { ...examples.approve, requestKey: 'DEMO-2' } }))
    .toEqual(fail('INVALID'));
  zeroOperations(operations);
});

test('manual source selection performs zero Confluence requests and cannot fetch a page source', async () => {
  const { handlers, operations, wiki } = handlerFixture({}, 'manual');
  const view = structuredClone(review);
  const { oldText, replacement, affectedVersion, variants } = view.recall.source;
  view.recall.source = { mode: 'manual', oldText, replacement, affectedVersion, variants };
  delete view.recall.scope.spaceId;
  view.recall.scope.pageIds = [];
  view.findings = [];
  view.evidence = [];
  view.counts = tally(view.findings);
  operations.start.mockResolvedValueOnce(ok(view));

  check(await handlers.source({ context, payload: examples.source })).toEqual(fail('DENIED'));
  check(await handlers.start({ context, payload: {
    clientId: 'manual-fixture', source: view.recall.source, scope: view.recall.scope
  } })).toEqual(ok(view));
  check(operations.source).not.toHaveBeenCalled();
  check(operations.start).toHaveBeenCalledTimes(1);
  check(wiki).not.toHaveBeenCalled();
});

test('an agent who did not create the recall cannot see the view returned by get', async () => {
  const { operations, handlers, canReview } = handlerFixture();
  const stranger = { ...context, actorId: 'stranger' };
  check(await handlers.get({ context: stranger, payload: examples.get })).toEqual(fail('DENIED'));
  check(operations.get).toHaveBeenCalledExactlyOnceWith({ context: stranger, command: examples.get });
  check(canReview).toHaveBeenCalledTimes(1);
  check(operations.approve).not.toHaveBeenCalled();
});

test('snapshot-backed delegate rejects wrong creator, swapped finding and revoked target before writing', async () => {
  const fakes = createFakes({ scenario: 'review', context });
  const { operations, handlers, auth, overrides } = handlerFixture();
  const saveOrSend = vi.fn(async ({ command }) => fakes.client.approve(command));
  operations.approve.mockImplementation(async ({ context: caller, command }) => {
    const loaded = await fakes.services.store.load({ context: caller, lookup: { recallId: command.recallId } });
    if (!loaded.ok) return loaded;
    if (!loaded.data) return fail('DENIED');
    const { recall, findings } = loaded.data;
    const finding = findings.find(item => item.id === command.findingId);
    if (!finding || !recall.scope.requestKeys.includes(finding.targetId)) return fail('DENIED');
    const access = await auth.canReview({
      context: caller, scope: recall.scope, ownerId: recall.ownerId, targetId: finding.targetId
    });
    if (!access.ok) return access;
    const checked = validateCommand('approve', command, loaded.data);
    return checked.ok ? saveOrSend({ command }) : checked;
  });

  check(await handlers.approve({
    context: { ...context, actorId: 'stranger' }, payload: examples.approve
  })).toEqual(fail('DENIED'));
  check(await handlers.approve({
    context, payload: { ...examples.approve, findingId: 'D' }
  })).toEqual(fail('DENIED'));
  overrides.set(requestPath, response({}, 403));
  check(await handlers.approve({ context, payload: examples.approve })).toEqual(fail('DENIED'));
  check(operations.approve).toHaveBeenCalledTimes(3);
  check(fakes.calls['Store.load']).toBe(3);
  check(saveOrSend).not.toHaveBeenCalled();
  check(fakes.calls['Store.claim']).toBe(0);
  check(fakes.calls['Store.commit']).toBe(0);
  check(fakes.calls['Writer.publicReply']).toBe(0);
});

test('a real handler preserves exact F03 approval and subsequent stale replay with one fixture write', async () => {
  const fakes = createFakes({ scenario: 'review', context });
  const base = fixtureAuthOperations(fakes);
  const view = fakes.view;
  const { auth, overrides, jsm } = transportFixture();
  for (const requestKey of view.recall.scope.requestKeys) {
    overrides.set(`/rest/servicedeskapi/request/${requestKey}`, response({ issueKey: requestKey, serviceDeskId: '10' }));
  }
  const handlers = createHandlers({ auth, operations: base });
  const result = await handlers.approve({ context, payload: examples.approve });

  check(result.ok).toBe(true);
  check(result.data.findings.find(item => item.id === examples.approve.findingId).state).toBe('posted');
  check(await handlers.approve({ context, payload: examples.approve })).toEqual(fail('STALE'));
  check(fakes.calls['Client.approve']).toBe(2);
  check(fakes.calls['Writer.publicReply']).toBe(1);
  check(jsm.mock.calls.some(([args]) => args.path === requestPath)).toBe(true);
});

test.each([
  ['mismatched recall', view => { view.recall.id = 'different-recall'; view.events = []; }],
  ['out-of-scope evidence', view => { view.evidence[0].targetId = 'OTHER-1'; view.findings.shift(); view.counts = tally(view.findings); }],
  ['wrong evidence kind for approved identifier', view => {
    view.evidence[0].targetId = 'D'; view.findings.shift(); view.counts = tally(view.findings);
  }]
])('get withholds %s even in a valid v1 result', async (_label, alter) => {
  const view = structuredClone(review);
  alter(view);
  check(results.get(ok(view))).toBe(true);
  const { handlers, operations } = handlerFixture({ get: ok(view) });
  check(await handlers.get({ context, payload: { recallId: 'recall-1' } })).toEqual(fail('DENIED'));
  check(operations.get).toHaveBeenCalledTimes(1);
});

test('access lost after loading withholds the whole view and all protected details', async () => {
  const { handlers, operations, overrides, canReview } = handlerFixture();
  check(await handlers.get({ context, payload: examples.get })).toEqual(ok(review));
  operations.get.mockImplementationOnce(async () => {
    overrides.set(copyPath, response({ secret: 'PRIVATE-FIXTURE' }, 403));
    return ok(review);
  });
  check(await handlers.get({ context, payload: examples.get })).toEqual(fail('DENIED'));
  check(operations.get).toHaveBeenCalledTimes(2);
  check(canReview.mock.calls.filter(([args]) => args.targetId === 'D')).toHaveLength(2);
});

test('swapped source response is withheld before an access query for the swapped ID', async () => {
  const { handlers, operations, wiki } = handlerFixture({
    source: ok({ ...review.recall.source, pageId: 'D' })
  });
  check(await handlers.source({ context, payload: examples.source })).toEqual(fail('DENIED'));
  check(wiki).toHaveBeenCalledExactlyOnceWith({ context, method: 'GET', path: sourcePath });
  check(operations.source).toHaveBeenCalledTimes(1);
});

test('start withholds a delegate response for a different valid selection', async () => {
  const view = structuredClone(review);
  view.recall.source.currentVersion++;
  const { handlers, operations } = handlerFixture({ start: ok(view) });
  check(results.start(ok(view))).toBe(true);
  check(await handlers.start({ context, payload: examples.start })).toEqual(fail('DENIED'));
  check(operations.start).toHaveBeenCalledTimes(1);
});

test('approval response is withheld after proof is lost and is never implicitly retried', async () => {
  const { handlers, operations, overrides } = handlerFixture();
  const approve = operations.approve.getMockImplementation();
  operations.approve.mockImplementationOnce(async () => {
    const result = await approve();
    overrides.set(requestPath, { status: 429, body: { note: 'PRIVATE-FIXTURE' }, retryAfter: 4 });
    return result;
  });

  check(await handlers.approve({ context, payload: examples.approve })).toEqual(fail('DENIED'));
  check(operations.approve).toHaveBeenCalledTimes(1);
});

test.each(['INVALID', 'DENIED', 'STALE', 'PARTIAL', 'BUSY', 'BLOCKED', 'UNCERTAIN', 'RETRY'])(
  'preserves a strict %s failure with one delegate invocation',
  async code => {
    const failure = code === 'RETRY' ? { ok: false, error: { code, retryAfter: 7 } } : fail(code);
    const { handlers, operations } = handlerFixture({ approve: failure });
    check(await handlers.approve({ context, payload: examples.approve })).toEqual(failure);
    check(operations.approve).toHaveBeenCalledTimes(1);
  }
);

test('empty latest is safe, unknown resolver keys are rejected, and private input never logs', async () => {
  const logs = ['log', 'info', 'warn', 'error', 'debug'].map(key =>
    vi.spyOn(console, key).mockImplementation(() => {}));
  const { handlers, operations } = handlerFixture({ get: ok(null) });

  check(await handlers.get({ context, payload: examples.get })).toEqual(ok(null));
  check(await handler({ call: { functionKey: 'getText', payload: { note: 'PRIVATE-FIXTURE' } }, context: {} }))
    .toBe('Hello, world!');
  check(await handler({ call: { functionKey: 'constructor' }, context: {} })).toEqual(fail('INVALID'));
  check(await handler({ call: { functionKey: 'unsafe' }, context: {} })).toEqual(fail('INVALID'));
  operations.get.mockResolvedValueOnce({ ok: false, error: { code: 'DENIED', note: 'PRIVATE-FIXTURE' } });
  check(await handlers.get({ context, payload: examples.get })).toEqual(fail('BLOCKED'));
  operations.approve.mockRejectedValueOnce(new Error('PRIVATE-FIXTURE'));
  check(await handlers.approve({ context, payload: examples.approve })).toEqual(fail('UNCERTAIN'));
  check(operations.approve).toHaveBeenCalledTimes(1);
  check(logs.flatMap(spy => spy.mock.calls)).toEqual([]);
});
