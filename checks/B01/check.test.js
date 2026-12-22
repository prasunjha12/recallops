import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createJsm } from '../../src/jsm/index.js';
import { MAX_PAGES, utcOf } from '../../src/jsm/mapping.js';
import { ports } from '../../contracts/ports.mjs';
import { correctionText } from '../../contracts/model.mjs';
import { keys, scope, source, threads } from '../../fixtures/v1.mjs';
import { classify } from '../../tools/fakes/views.mjs';
import { classify as production } from '../../src/intelligence/index.js';

// B01 · fixture transport only. Synthetic JSM-shaped bodies; no tenant, network or credentials.
const CANARY = 'PRIVATE-CANARY';
const context = { installationId: 'b01-check', actorId: 'agent-1' };
const people = { agent: 'agent-1', customer: 'cust-1', unknown: 'automation-9' };
const allAliases = /** @type {const} */ (['A', 'B', 'C', 'E', 'F', 'H', 'I', 'J', 'X']);
const fullScope = scope([...allAliases]);
const site = 'https://example.invalid';

/** Convert v1 fixture evidence into raw service-desk comment pages, internal bodies included. */
function rawPages(requestKey, overrides = {}) {
  const pages = threads().get(requestKey) ?? [];
  return pages.map((page, p) => page.map((item, i) => {
    const id = Number(`${requestKey.split('-')[1]}${p}${i}`);
    const raw = {
      id, public: item.visibility === 'public',
      // The platform returns internal bodies to agents. The adapter must drop them.
      body: item.visibility === 'public' ? item.excerpt : `${CANARY} internal note body`,
      author: { accountId: people[item.authorRole] },
      created: p === 0 ? { iso8601: item.at.replace('Z', '+0000') } : { epochMillis: Date.parse(item.at) }
    };
    return { ...raw, ...(overrides[item.evidenceId] ?? {}) };
  }));
}

/**
 * Fake user-context transport. Records every call. Behaviour per request key can be overridden.
 * @param {{status?:Record<string,number>, retryAfter?:number, pages?:Record<string, any[][]>,
 *   post?:(args:any)=>any, agentCheck?:(id:string)=>any, requestBody?:Record<string, any>}} [opts]
 */
function transport(opts = {}) {
  const calls = [];
  const fn = vi.fn(async args => {
    calls.push(structuredClone(args));
    const { method, path, query } = args;
    if (method === 'POST') return opts.post ? opts.post(args) : { status: 201, body: { id: 9001, public: true } };
    if (path === '/rest/api/3/user/permission/search') {
      if (opts.agentCheck) return opts.agentCheck(query.accountId);
      return { status: 200, body: query.accountId === people.agent ? [{ accountId: people.agent }] : [] };
    }
    const match = path.match(/^\/rest\/servicedeskapi\/request\/([^/]+)(\/comment)?$/);
    if (!match) return { status: 404, body: null };
    const key = decodeURIComponent(match[1]);
    const status = opts.status?.[key];
    if (status) return { status, body: { errorMessage: 'synthetic' }, ...(opts.retryAfter !== undefined && { retryAfter: opts.retryAfter }) };
    if (!match[2]) {
      return { status: 200, body: opts.requestBody?.[key] ?? {
        issueKey: key, reporter: { accountId: people.customer },
        currentStatus: { status: key === keys.J ? 'In progress' : 'Resolved',
          statusCategory: key === keys.J ? 'INDETERMINATE' : 'DONE' },
        _links: { agent: `${site}/browse/${key}`, web: `${site}/servicedesk/customer/portal/1/${key}` }
      } };
    }
    const pages = opts.pages?.[key] ?? rawPages(key);
    const start = Number(query.start);
    let offset = 0;
    for (let p = 0; p < pages.length; p++) {
      if (offset === start) return { status: 200, body: { start, size: pages[p].length, isLastPage: p === pages.length - 1, values: pages[p] } };
      offset += pages[p].length;
    }
    return { status: 200, body: { start, size: 0, isLastPage: true, values: [] } };
  });
  return { fn, calls };
}

/** @param {object} [opts] @param {Partial<import('../../contracts/ports.mjs').Modes>} [modes] */
function setup(opts, modes = {}) {
  const t = transport(opts);
  const jsm = createJsm({ jsm: t.fn, deliveryMode: 'approved', authorMode: 'verified', sourceMode: 'page', ...modes });
  return { ...t, jsm };
}

const logs = [];
beforeEach(() => {
  logs.length = 0;
  for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
    vi.spyOn(console, level).mockImplementation((...args) => { logs.push(args.map(String).join(' ')); });
  }
});
let assertions = 0;
afterEach(() => {
  expect(logs.join('\n')).not.toContain(CANARY);
  expect(logs).toHaveLength(0);
  assertions += expect.getState().assertionCalls;
  vi.restoreAllMocks();
});
// Written to stdout directly so the console spies above stay empty.
afterAll(() => { process.stdout.write(`B01 · ${assertions} assertions · synthetic transport only\n`); });

/** @param {any} jsm @param {keyof typeof keys} alias */
async function read(jsm, alias) {
  return jsm.thread({ context, scope: fullScope, requestKey: keys[alias] });
}

describe('Reader.thread', () => {
  test('A: closed request, public agent recommendation kept, internal canary body dropped', async () => {
    const { jsm, calls } = setup();
    const result = await read(jsm, 'A');
    expect(ports['Reader.thread'].result(result)).toBe(true);
    expect(result.ok).toBe(true);
    const { status, complete, evidence } = result.data;
    expect(status).toBe('closed');
    expect(complete).toBe(true);
    expect(evidence).toHaveLength(2);
    const [advice, note] = evidence;
    expect(advice).toMatchObject({ kind: 'comment', visibility: 'public', authorRole: 'agent',
      excerpt: source().oldText, at: '2026-12-02T01:00:00Z', targetId: keys.A });
    expect(advice.permalink).toBe(`${site}/browse/${keys.A}?focusedCommentId=${advice.evidenceId.split(':')[1]}`);
    expect(note.visibility).toBe('internal');
    expect('excerpt' in note).toBe(false);
    expect(JSON.stringify(result)).not.toContain(CANARY);
    expect(calls.every(c => c.method === 'GET')).toBe(true);
    expect(calls.every(c => c.context === undefined || c.context.actorId === context.actorId)).toBe(true);
  });

  test('B: warning kept verbatim as public agent evidence', async () => {
    const { jsm } = setup();
    const result = await read(jsm, 'B');
    expect(result.ok && result.data.evidence[0]).toMatchObject({ excerpt: 'Do not disable automatic sync.', authorRole: 'agent', visibility: 'public' });
  });

  test('C: customer-only thread maps the reporter to customer and never to agent', async () => {
    const { jsm, calls } = setup();
    const result = await read(jsm, 'C');
    expect(result.ok).toBe(true);
    expect(result.data.evidence.map(e => e.authorRole)).toEqual(['customer']);
    // The reporter may be an agent, so exactly one check rules that out.
    expect(calls.filter(c => c.path.includes('permission')).map(c => c.query.accountId)).toEqual([people.customer]);
  });

  test('E: both comment pages are exhausted, timestamps preserved, order kept', async () => {
    const { jsm, calls } = setup();
    const result = await read(jsm, 'E');
    expect(result.ok).toBe(true);
    const commentCalls = calls.filter(c => c.path.endsWith('/comment'));
    expect(commentCalls).toHaveLength(2);
    expect(commentCalls.map(c => c.query.start)).toEqual(['0', '1']);
    expect(commentCalls.every(c => c.query.public === 'true' && c.query.internal === 'true')).toBe(true);
    expect(result.data.evidence.map(e => [e.excerpt, e.at])).toEqual([
      [source().oldText, '2026-12-02T01:00:00Z'], [source().replacement, '2026-12-20T02:00:00Z']]);
    expect(result.data.complete).toBe(true);
  });

  test('I: internal-only thread yields an internal marker with no body', async () => {
    const { jsm } = setup();
    const result = await read(jsm, 'I');
    expect(result.ok).toBe(true);
    expect(result.data.evidence).toHaveLength(1);
    expect(result.data.evidence[0].visibility).toBe('internal');
    expect(JSON.stringify(result.data)).not.toContain(CANARY);
  });

  test('J stays open; X (unknown author) stays unknown in verified mode', async () => {
    const { jsm } = setup();
    expect((await read(jsm, 'J')).data.status).toBe('open');
    const x = await read(jsm, 'X');
    expect(x.ok).toBe(true);
    expect(x.data.evidence[0].authorRole).toBe('unknown');
  });

  test('unknown role when the agent check fails or is not listed', async () => {
    const failing = setup({ agentCheck: () => { throw new Error('boom'); } });
    expect((await read(failing.jsm, 'A')).data.evidence[0].authorRole).toBe('unknown');
    const denied = setup({ agentCheck: () => ({ status: 403, body: null }) });
    expect((await read(denied.jsm, 'A')).data.evidence[0].authorRole).toBe('unknown');
  });

  test('self mode verifies only the acting agent; other agents stay unknown', async () => {
    const self = setup({}, { authorMode: 'self' });
    const a = await read(self.jsm, 'A');
    expect(a.data.evidence[0].authorRole).toBe('agent');
    expect(self.calls.filter(c => c.path.includes('permission'))).toHaveLength(0);
    const other = createJsm({ jsm: transport().fn, deliveryMode: 'approved', authorMode: 'self', sourceMode: 'page' });
    const b = await other.thread({ context: { ...context, actorId: 'someone-else' }, scope: fullScope, requestKey: keys.B });
    expect(b.data.evidence[0].authorRole).toBe('unknown');
  });

  test('an agent who is also the reporter is still an agent, as in the live test project', async () => {
    const own = { [keys.A]: { reporter: { accountId: people.agent }, currentStatus: { statusCategory: 'DONE' }, _links: { agent: `${site}/browse/A` } } };
    for (const authorMode of ['verified', 'self']) {
      const { jsm } = setup({ requestBody: own }, { authorMode });
      const { data } = await read(jsm, 'A');
      expect(data.evidence.find(e => e.visibility === 'public').authorRole).toBe('agent');
      expect(classify({ source: source(), scope: fullScope, targetId: keys.A, evidence: data.evidence }).label).toBe('recommendation');
      expect(production({ source: source(), scope: fullScope, targetId: keys.A, evidence: data.evidence }).data.label).toBe('recommendation');
    }
  });

  test('a reporter without agent proof is a customer, never an agent', async () => {
    const own = { [keys.A]: { reporter: { accountId: people.agent }, currentStatus: { statusCategory: 'DONE' }, _links: { agent: `${site}/browse/A` } } };
    for (const agentCheck of [() => ({ status: 200, body: [] }), () => ({ status: 403, body: null }), () => { throw new Error('boom'); }]) {
      const { jsm } = setup({ requestBody: own, agentCheck });
      const { data } = await read(jsm, 'A');
      expect(data.evidence.every(e => e.authorRole === 'customer')).toBe(true);
      expect(production({ source: source(), scope: fullScope, targetId: keys.A, evidence: data.evidence }).data.label).toBe('ambiguous');
    }
    // In self mode a different reporter stays a customer, and only the acting user can be the agent.
    const { jsm } = setup({}, { authorMode: 'self' });
    expect((await read(jsm, 'C')).data.evidence.map(e => e.authorRole)).toEqual(['customer']);
  });

  test('missing public flag means unknown visibility and no excerpt', async () => {
    const pages = rawPages(keys.A).map(page => page.map((c, i) => {
      if (i) return c;
      const { public: _drop, ...rest } = c;
      return rest;
    }));
    const { jsm } = setup({ pages: { [keys.A]: pages } });
    const result = await read(jsm, 'A');
    expect(result.ok).toBe(true);
    expect(result.data.evidence[0].visibility).toBe('unknown');
    expect('excerpt' in result.data.evidence[0]).toBe(false);
    expect(JSON.stringify(result)).not.toContain(source().oldText);
  });

  test('403 → DENIED and 429 → RETRY with retryAfter, on request and on comments', async () => {
    expect(await read(setup({ status: { [keys.A]: 403 } }).jsm, 'A')).toEqual({ ok: false, error: { code: 'DENIED' } });
    expect(await read(setup({ status: { [keys.A]: 429 }, retryAfter: 30 }).jsm, 'A')).toEqual({ ok: false, error: { code: 'RETRY', retryAfter: 30 } });
    const midway = setup();
    midway.fn.mockImplementationOnce(midway.fn.getMockImplementation()); // request ok
    midway.fn.mockImplementationOnce(async () => ({ status: 429, body: null, retryAfter: 5 }));
    expect(await read(midway.jsm, 'A')).toEqual({ ok: false, error: { code: 'RETRY', retryAfter: 5 } });
    expect(await read(setup({ status: { [keys.A]: 503 } }).jsm, 'A')).toMatchObject({ ok: false, error: { code: 'RETRY' } });
  });

  test('scope guard and invalid input make zero transport calls', async () => {
    const { jsm, fn } = setup();
    expect(await jsm.thread({ context, scope: scope(['A']), requestKey: keys.B })).toEqual({ ok: false, error: { code: 'DENIED' } });
    expect(await jsm.thread({ context, scope: fullScope, requestKey: '' })).toEqual({ ok: false, error: { code: 'INVALID' } });
    expect(await jsm.thread({ context: { actorId: 'agent-1' }, scope: fullScope, requestKey: keys.A })).toEqual({ ok: false, error: { code: 'INVALID' } });
    expect(fn).not.toHaveBeenCalled();
  });

  test('malformed, non-advancing and runaway pages are PARTIAL, never complete', async () => {
    const malformed = setup({ pages: { [keys.A]: [[{ id: 1, body: 'x' }]] } });
    malformed.fn.mockImplementation(async args => args.path.endsWith('/comment')
      ? { status: 200, body: { values: 'nope' } } : transport().fn(args));
    expect(await read(malformed.jsm, 'A')).toEqual({ ok: false, error: { code: 'PARTIAL' } });
    const stuck = setup();
    stuck.fn.mockImplementation(async args => args.path.endsWith('/comment')
      ? { status: 200, body: { isLastPage: false, values: [] } } : transport().fn(args));
    expect(await read(stuck.jsm, 'A')).toEqual({ ok: false, error: { code: 'PARTIAL' } });
    let n = 0;
    const runaway = setup();
    runaway.fn.mockImplementation(async args => args.path.endsWith('/comment')
      ? { status: 200, body: { isLastPage: false, values: [{ id: ++n, public: true, body: 'x', created: { epochMillis: 0 } }] } }
      : transport().fn(args));
    expect(await read(runaway.jsm, 'A')).toEqual({ ok: false, error: { code: 'PARTIAL' } });
    expect(runaway.fn.mock.calls.filter(([a]) => a.path.endsWith('/comment'))).toHaveLength(MAX_PAGES);
    const noLink = setup({ requestBody: { [keys.A]: { reporter: { accountId: people.customer }, _links: { agent: 'http://insecure' } } } });
    expect(await read(noLink.jsm, 'A')).toEqual({ ok: false, error: { code: 'PARTIAL' } });
    const thrown = setup();
    thrown.fn.mockRejectedValue(new Error(CANARY));
    expect(await read(thrown.jsm, 'A')).toEqual({ ok: false, error: { code: 'RETRY' } });
  });

  test('output feeds the v1 matcher: A recommendation, B warning, C question, E corrected, I internal', async () => {
    const { jsm } = setup();
    const expected = { A: 'recommendation', B: 'warning', C: 'question', E: 'corrected', H: 'harm', I: 'internal' };
    for (const [alias, label] of Object.entries(expected)) {
      const result = await read(jsm, alias);
      const got = classify({ source: source(), scope: fullScope, targetId: keys[alias], evidence: result.data.evidence });
      expect([alias, got.label]).toEqual([alias, label]);
    }
  });

  test('timestamp normalization keeps the instant', () => {
    expect(utcOf({ iso8601: '2026-12-02T06:30:00+0530' })).toBe('2026-12-02T01:00:00Z');
    expect(utcOf({ epochMillis: Date.parse('2026-12-20T02:00:00.250Z') })).toBe('2026-12-20T02:00:00.250Z');
    expect(utcOf({ iso8601: 'garbage' })).toBeNull();
    expect(utcOf(undefined)).toBeNull();
  });
});

describe('Writer.publicReply', () => {
  const args = { context, requestKey: keys.A, replacement: source().replacement, claimId: 'claim-1' };

  test('posts once with the fixed public template and requires public=true and an ID', async () => {
    const { jsm, calls } = setup();
    const result = await jsm.publicReply(args);
    expect(result).toEqual({ ok: true, data: { public: true, commentId: '9001' } });
    expect(ports['Writer.publicReply'].result(result)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: 'POST', path: `/rest/servicedeskapi/request/${keys.A}/comment`,
      body: { body: correctionText({ replacement: source().replacement }), public: true } });
    expect(calls[0].context).toEqual(context);
  });

  test('missing proof is UNCERTAIN, never success', async () => {
    for (const body of [{ id: 1 }, { public: true }, { id: 1, public: false }, { id: '  ', public: true }, null, 'ok']) {
      const { jsm, calls } = setup({ post: () => ({ status: 201, body }) });
      expect(await jsm.publicReply(args)).toEqual({ ok: false, error: { code: 'UNCERTAIN' } });
      expect(calls).toHaveLength(1);
    }
  });

  test('status mapping with exactly one attempt each; never retries POST', async () => {
    const cases = [[403, 'DENIED'], [401, 'DENIED'], [404, 'DENIED'], [400, 'INVALID'], [409, 'BLOCKED'],
      [422, 'BLOCKED'], [500, 'UNCERTAIN'], [502, 'UNCERTAIN'], [302, 'UNCERTAIN']];
    for (const [status, code] of cases) {
      const { jsm, calls } = setup({ post: () => ({ status, body: null }) });
      expect([status, await jsm.publicReply(args)]).toEqual([status, { ok: false, error: { code } }]);
      expect(calls).toHaveLength(1);
    }
    const limited = setup({ post: () => ({ status: 429, body: null, retryAfter: 12 }) });
    expect(await limited.jsm.publicReply(args)).toEqual({ ok: false, error: { code: 'RETRY', retryAfter: 12 } });
    expect(limited.calls).toHaveLength(1);
  });

  test('a thrown or timed-out POST is UNCERTAIN after a single attempt', async () => {
    const { jsm, calls } = setup({ post: () => { throw new Error(`timeout ${CANARY}`); } });
    expect(await jsm.publicReply(args)).toEqual({ ok: false, error: { code: 'UNCERTAIN' } });
    expect(calls).toHaveLength(1);
  });

  test('open-only mode posts once to an open request and never to any other', async () => {
    const open = setup({}, { deliveryMode: 'open-only' });
    expect((await open.jsm.publicReply({ ...args, requestKey: keys.J })).ok).toBe(true);
    expect(open.calls.map(c => c.method)).toEqual(['GET', 'POST']);
    const throwing = setup({ status: { [keys.J]: 503 } }, { deliveryMode: 'open-only' });
    const unknown = setup({ requestBody: { [keys.J]: { currentStatus: { statusCategory: 'UNDEFINED' } } } }, { deliveryMode: 'open-only' });
    const denied = setup({ status: { [keys.J]: 403 } }, { deliveryMode: 'open-only' });
    for (const [{ jsm, calls }, requestKey] of [[setup({}, { deliveryMode: 'open-only' }), keys.A], [throwing, keys.J], [unknown, keys.J], [denied, keys.J]]) {
      expect(await jsm.publicReply({ ...args, requestKey })).toEqual({ ok: false, error: { code: 'BLOCKED' } });
      expect(calls.map(c => c.method)).toEqual(['GET']);
    }
    const lost = vi.fn(async () => { throw new Error(CANARY); });
    const { publicReply } = createJsm({ jsm: lost, deliveryMode: 'open-only', authorMode: 'verified', sourceMode: 'page' });
    expect(await publicReply({ ...args, requestKey: keys.J })).toEqual({ ok: false, error: { code: 'BLOCKED' } });
    expect(lost).toHaveBeenCalledTimes(1);
  });

  test('manual and unrecognized delivery modes and invalid input make zero calls', async () => {
    for (const deliveryMode of ['manual', 'other', undefined]) {
      const { jsm, fn } = setup({}, { deliveryMode });
      expect(await jsm.publicReply(args)).toEqual({ ok: false, error: { code: 'BLOCKED' } });
      expect(fn).not.toHaveBeenCalled();
    }
    const { jsm, fn } = setup();
    expect(await jsm.publicReply({ ...args, replacement: ' ' })).toEqual({ ok: false, error: { code: 'INVALID' } });
    expect(await jsm.publicReply({ ...args, body: 'arbitrary text' })).toEqual({ ok: false, error: { code: 'INVALID' } });
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('composition boundary', () => {
  test('factory exposes only thread and publicReply; the reader never posts', async () => {
    const { jsm, calls } = setup();
    expect(Object.isFrozen(jsm)).toBe(true);
    expect(Object.keys(jsm).sort()).toEqual(['publicReply', 'thread']);
    for (const alias of allAliases) await read(jsm, alias);
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter(c => c.method !== 'GET')).toHaveLength(0);
    expect(() => createJsm({ jsm: undefined, deliveryMode: 'approved', authorMode: 'verified', sourceMode: 'page' })).toThrow(TypeError);
  });
});
