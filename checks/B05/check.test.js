import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';
import { ports } from '../../contracts/ports.mjs';
import { comment, keys, scope, source, threads } from '../../fixtures/v1.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { compile } from '../../tools/base/production.mjs';
import { createDiscovery } from '../../src/discovery/index.js';
import { copyCandidates, readExposure } from '../../src/discovery/exposure.js';
import { createJsm } from '../../src/jsm/index.js';
import { classify } from '../../src/intelligence/index.js';

let assertions = 0;
afterEach(() => {
  assertions += expect.getState().assertionCalls;
  vi.useRealTimers();
});
afterAll(() => console.log('B05 v1 ·', assertions, 'fixture assertions'));

const context = { installationId: 'installation-1', actorId: 'reviewer' };
const input = { context, scope: scope([]) };
const { from, to } = input.scope;
const projectPath = '/rest/api/3/search/jql';
const spacePath = '/wiki/api/v2/spaces/space/pages';
const ok = data => ({ ok: true, data });
const failure = code => ({ ok: false, error: { code } });
const reply = body => ({ status: 200, body });
const request = (n, project = 'DEMO', created = from, updated = to) => ({
  id: String(n), key: project + '-' + n, fields: {
    project: { key: project }, created, updated, status: { name: 'Closed' }
  }
});
const page = (id, spaceId = 'space', createdAt = from) => ({ id, spaceId, createdAt, status: 'current' });
const jira = (issues, next) => reply({ issues, isLast: !next, ...(next && { nextPageToken: next }) });
const wiki = (results, next) => reply({ results,
  _links: next ? { next: spacePath + '?limit=99&cursor=' + encodeURIComponent(next) } : {} });
const resume = (args, batch) => ({ ...args, cursor: batch.data.nextCursor });

function sequence(...responses) {
  return vi.fn(async () => {
    if (!responses.length) throw new Error('unexpected call');
    return responses.shift();
  });
}

async function check(reader, kind, args = input) {
  const result = await reader[kind](args);
  expect(ports['Reader.' + kind].result(result)).toBe(true);
  return result;
}

describe('constrained candidate queries', () => {
  test('closed A on page two, duplicate IDs and keys from another project', async () => {
    const jsm = sequence(
      jira([request(2), request(1, 'OTHER'), request(2)], 'token+1'),
      jira([request(2), request(1), request(1)])
    );
    const reader = createDiscovery({ jsm, wiki: vi.fn() });
    const first = await check(reader, 'requests');
    expect(first.data).toEqual({ ids: [keys.B], complete: false, nextCursor: expect.any(String) });
    expect(JSON.stringify(first)).not.toContain('token+1');
    const second = await check(reader, 'requests', resume(input, first));
    expect(second).toEqual(ok({ ids: [keys.A], complete: true }));
    const query = {
      jql: 'project = "DEMO" AND updated >= "2026-11-30" AND created < "2026-12-22" ORDER BY key ASC',
      fields: 'project,created,updated', maxResults: '10'
    };
    expect(jsm.mock.calls).toEqual([
      [{ context, method: 'GET', path: projectPath, query }],
      [{ context, method: 'GET', path: projectPath, query: { ...query, nextPageToken: 'token+1' } }]
    ]);
  });

  test('D on page two, precise space, deduplication and source exclusion before selection', async () => {
    const transport = sequence(
      wiki([page('S'), page('foreign', 'other'), { ...page('draft'), status: 'draft' }], 'c+/=?'),
      wiki([page('S'), page('D'), page('D'), page('too-new', 'space', to)])
    );
    const reader = createDiscovery({ jsm: vi.fn(), wiki: transport });
    const first = copyCandidates({ source: source(), result: await check(reader, 'pages') });
    expect(first.data).toEqual({ ids: [], complete: false, nextCursor: expect.any(String) });
    const second = await check(reader, 'pages', resume(input, first));
    expect(copyCandidates({ source: source(), result: second })).toEqual(ok({ ids: ['D'], complete: true }));
    const base = { context, method: 'GET', path: spacePath };
    expect(transport.mock.calls).toEqual([
      [{ ...base, query: { status: 'current', limit: '5' } }],
      [{ ...base, query: { status: 'current', limit: '5', cursor: 'c+/=?' } }]
    ]);
  });

  test('search dates bound possible exposure without excluding older tickets or later updates', async () => {
    const earlier = '2026-11-30T23:59:59.999Z';
    const after = '2026-12-23T06:30:00+0530';
    const jsm = sequence(jira([
      request(1, 'DEMO', earlier, earlier), request(2, 'DEMO', earlier, from),
      request(3, 'DEMO', to, after), request(4, 'DEMO', '2026-12-20T05:29:59.999+0530', after)
    ]));
    const reader = createDiscovery({ jsm, wiki: sequence(wiki([page('D', 'space', earlier)])) });
    expect(await check(reader, 'requests')).toEqual(ok({ ids: [keys.B, 'DEMO-4'], complete: true }));
    expect(await check(reader, 'pages')).toEqual(ok({ ids: ['D'], complete: true }));
  });

  test('supplied IDs win without transport, including one-sided scopes and manual mode', async () => {
    const transport = vi.fn();
    const reader = createDiscovery({ jsm: transport, wiki: transport });
    for (const selection of [scope(), scope(['A']), scope(['D'])]) {
      const args = { context, scope: selection };
      expect(await check(reader, 'requests', args)).toEqual(ok({ ids: selection.requestKeys, complete: true }));
      expect(await check(reader, 'pages', args)).toEqual(ok({ ids: selection.pageIds, complete: true }));
    }
    const { spaceId, ...manual } = scope([]);
    expect(await check(reader, 'pages', { context, scope: manual })).toEqual(ok({ ids: [], complete: true }));
    expect(transport).not.toHaveBeenCalled();
    const disabled = createDiscovery({});
    expect(await check(disabled, 'requests', { context, scope: scope(['A']) })).toEqual(ok({ ids: [keys.A], complete: true }));
    expect(await check(disabled, 'requests')).toEqual(failure('BLOCKED'));
    expect(await check(disabled, 'pages')).toEqual(failure('BLOCKED'));
  });

  test('invalid selection, query fragments, bad identity and out-of-project keys cause zero calls', async () => {
    const transport = vi.fn();
    const reader = createDiscovery({ jsm: transport, wiki: transport });
    for (const patch of [{ projectKey: 'DEMO" OR project != "DEMO' }, { spaceId: '../space?limit=99' },
      { requestKeys: ['OTHER-1'] }, { from: to }, { pageIds: ['A', 'A'] }, { jql: 'status = Open' },
      { requestKeys: Array.from({ length: 11 }, (_, i) => 'DEMO-' + (i + 1)) },
      { pageIds: ['A', 'B', 'C', 'D', 'E', 'F'] }]) {
      const args = { context, scope: { ...input.scope, ...patch } };
      expect(await check(reader, 'requests', args)).toEqual(failure('INVALID'));
      expect(await check(reader, 'pages', args)).toEqual(failure('INVALID'));
    }
    expect(await check(reader, 'requests', { ...input, actorId: 'other' })).toEqual(failure('INVALID'));
    expect(await check(reader, 'pages', { ...input, context: { ...context, actorId: 'unidentified' } })).toEqual(failure('DENIED'));
    expect(transport).not.toHaveBeenCalled();
  });
});

describe('bounded pagination and recovery', () => {
  for (const [kind, limit, row, response] of [
    ['requests', 10, i => request(i + 1), jira],
    ['pages', 5, i => page('page-' + i), wiki]
  ]) {
    test(kind + ' enforce the cumulative limit, preserving an incomplete result on overflow', async () => {
      const rows = Array.from({ length: limit + 1 }, (_, i) => row(i));
      const transport = sequence(response(rows.slice(0, 2), 'p2'), response(rows.slice(1)));
      const reader = createDiscovery({ jsm: transport, wiki: transport });
      const first = await check(reader, kind);
      const second = await check(reader, kind, resume(input, first));
      expect(new Set([...first.data.ids, ...second.data.ids]).size).toBe(limit);
      expect(second.data.complete).toBe(false);
      expect(second.data.nextCursor).toBeTruthy();
      expect(await check(reader, kind, resume(input, second))).toEqual(failure('PARTIAL'));
      expect(transport).toHaveBeenCalledTimes(2);
    });

    test(kind + ' distinguish exactly full and exhausted from a full page with a continuation', async () => {
      const rows = Array.from({ length: limit }, (_, i) => row(i));
      const transport = sequence(response(rows), response(rows, 'more'));
      const reader = createDiscovery({ jsm: transport, wiki: transport });
      const exact = await check(reader, kind);
      expect(exact.data.ids).toHaveLength(limit);
      expect(exact.data.complete).toBe(true);
      const more = await check(reader, kind);
      expect(more.data.complete).toBe(false);
      expect(more.data.nextCursor).toBeTruthy();
    });

    test(kind + ' preserve page and duplicate history across a 429, without automatically retrying', async () => {
      vi.useFakeTimers();
      const transport = sequence(response([row(0)], 'next'), { status: 429, retryAfter: 3, body: null },
        response([row(0), row(1)]));
      const reader = createDiscovery({ jsm: transport, wiki: transport });
      const first = await check(reader, kind);
      const paused = await check(reader, kind, resume(input, first));
      expect(paused.data).toEqual({ ids: [], complete: false, nextCursor: expect.any(String) });
      const next = resume(input, paused);
      expect(await check(reader, kind, next)).toEqual({ ok: false, error: { code: 'RETRY', retryAfter: 3 } });
      expect(await check(reader, kind, resume(input, first))).toEqual({ ok: false, error: { code: 'RETRY', retryAfter: 3 } });
      expect(await check(reader, kind)).toEqual({ ok: false, error: { code: 'RETRY', retryAfter: 3 } });
      expect(transport).toHaveBeenCalledTimes(2);
      vi.advanceTimersByTime(3000);
      const last = await check(reader, kind, next);
      expect(last.data.ids).toHaveLength(1);
      expect(last.data.ids).not.toEqual(first.data.ids);
      expect(last.data.complete).toBe(true);
      expect(transport.mock.calls[2]).toEqual(transport.mock.calls[1]);
    });
  }

  test('a first-page 429 can resume without a provider token and leaves other readers independent', async () => {
    vi.useFakeTimers();
    const jsm = sequence({ status: 429, body: null }, jira([request(1)]));
    const reader = createDiscovery({ jsm, wiki: sequence(wiki([page('D')])) });
    const paused = await check(reader, 'requests');
    expect(paused.data.complete).toBe(false);
    expect(paused.data.nextCursor).toBeTruthy();
    expect(await check(reader, 'pages')).toEqual(ok({ ids: ['D'], complete: true }));
    vi.advanceTimersByTime(1000);
    expect(await check(reader, 'requests', resume(input, paused))).toEqual(ok({ ids: [keys.A], complete: true }));
    expect(jsm.mock.calls[1]).toEqual(jsm.mock.calls[0]);
  });

  test('unbounded streams of empty pages stop at the scan budget with a visible gap', async () => {
    const transport = sequence(...Array.from({ length: 20 }, (_, i) => jira([], 'position-' + i)));
    const reader = createDiscovery({ jsm: transport });
    let args = input;
    for (let i = 0; i < 20; i++) {
      const page = await check(reader, 'requests', args);
      expect(page.data.complete).toBe(false);
      args = resume(input, page);
    }
    expect(await check(reader, 'requests', args)).toEqual(failure('PARTIAL'));
    expect(transport).toHaveBeenCalledTimes(20);
  });

  test('a pending read retains the validated project and dates across async execution', async () => {
    const args = structuredClone(input);
    const reader = createDiscovery({ jsm: sequence(jira([request(1), request(9, 'OTHER')])) });
    const pending = reader.requests(args);
    args.scope.projectKey = 'OTHER';
    expect(await pending).toEqual(ok({ ids: [keys.A], complete: true }));
  });

  test('unknown, wrong reader, changed scope, expired and cross-actor cursors fail before transport', async () => {
    vi.useFakeTimers();
    const transport = sequence(jira([], 'provider-token'));
    const reader = createDiscovery({ jsm: transport, wiki: transport });
    const next = resume(input, await check(reader, 'requests'));
    for (const change of [{ cursor: 'provider-token' }, { context: { ...context, actorId: 'other' } },
      { context: { ...context, installationId: 'elsewhere' } }, { scope: { ...scope([]), projectKey: 'OTHER' } },
      { scope: { ...scope([]), to: '2026-12-21T00:00:00Z' } }]) {
      expect(await check(reader, 'requests', { ...next, ...change })).toEqual(failure('INVALID'));
    }
    expect(await check(reader, 'pages', next)).toEqual(failure('INVALID'));
    vi.advanceTimersByTime(15 * 60000);
    expect(await check(reader, 'requests', next)).toEqual(failure('INVALID'));
    expect(transport).toHaveBeenCalledOnce();
  });

  test('malformed pagination, unsafe next links and inconsistent IDs cannot certify completeness', async () => {
    const brokenJira = [
      reply({ issues: [] }), reply({ issues: [], isLast: false }), jira([request(1), { ...request(1), key: 'DEMO-2' }]),
      jira([request(1), { ...request(1), id: 'another' }]), jira([{ ...request(1), key: 'OTHER-1' }]),
      jira([request(1, 'DEMO', 'unknown')]), jira([{}])
    ];
    for (const result of brokenJira) {
      expect(await check(createDiscovery({ jsm: sequence(result) }), 'requests')).toEqual(failure('PARTIAL'));
    }
    for (const next of ['https://elsewhere.invalid/pages?cursor=1', '/wiki/api/v2/spaces/other/pages?cursor=1',
      spacePath + '?limit=22', spacePath + '?cursor=1&cursor=2']) {
      const transport = sequence(reply({ results: [page('D')], _links: { next } }));
      expect(await check(createDiscovery({ wiki: transport }), 'pages')).toEqual(failure('PARTIAL'));
      expect(transport).toHaveBeenCalledOnce();
    }
    const reader = createDiscovery({ wiki: sequence(wiki([], 'repeat'), wiki([], 'repeat')) });
    const next = resume(input, await check(reader, 'pages'));
    expect(await check(reader, 'pages', next)).toEqual(failure('PARTIAL'));
  });

  test('errors never return raw bodies or pretend the search was empty', async () => {
    for (const [status, code] of [[401, 'DENIED'], [403, 'DENIED'], [404, 'DENIED'], [424, 'BLOCKED'],
      [503, 'RETRY'], [206, 'PARTIAL'], [200, 'PARTIAL']]) {
      const transport = sequence({ status, body: { details: 'PRIVATE-CANARY' } });
      expect(await check(createDiscovery({ jsm: transport }), 'requests')).toEqual(failure(code));
    }
    expect(await check(createDiscovery({ wiki: sequence() }), 'pages')).toEqual(failure('RETRY'));
  });
});

describe('authorized exposure replay', () => {
  test('B01 drains E through page two and B03 recognizes a correction beyond the window', async () => {
    const pages = threads().get(keys.E).map(items => items.map(item => ({
      id: item.evidenceId, public: true, author: { accountId: context.actorId },
      body: item.excerpt, created: { iso8601: item.at }
    })));
    const jsm = sequence(
      jira([request(5, 'DEMO', from, '2026-12-21T00:00:00Z')]),
      reply({ issueKey: keys.E, currentStatus: { statusCategory: 'DONE' },
        _links: { agent: 'https://example.invalid/request/E' } }),
      reply({ values: pages[0], isLastPage: false }),
      reply({ values: pages[1], isLastPage: true })
    );
    const result = await check(createDiscovery({ jsm }), 'requests');
    expect(result.data.ids).toEqual([keys.E]);
    const selected = { ...scope([]), requestKeys: result.data.ids };
    const reader = createJsm({ jsm, authorMode: 'self', sourceMode: 'page', deliveryMode: 'manual' });
    const { data } = await readExposure({ context, scope: selected, requestKey: keys.E, reader });
    expect(data.history.status).toBe('closed');
    expect(data.exposureIds).toEqual([keys.E + ':e1']);
    expect(data.history.evidence).toHaveLength(2);
    expect(Date.parse(data.history.evidence[1].at)).toBeGreaterThanOrEqual(Date.parse(to));
    const match = classify({ source: source(), scope: selected, targetId: keys.E, evidence: data.history.evidence });
    expect(match).toEqual(ok({ label: 'corrected', reason: 'later-correction',
      evidenceIds: [keys.E + ':e1', keys.E + ':e2'] }));
    expect(jsm.mock.calls.map(([call]) => call.method)).toEqual(['GET', 'GET', 'GET', 'GET']);
    expect(jsm.mock.calls.slice(2).map(([call]) => call.query.start)).toEqual(['0', '1']);
  });

  test('exposure IDs include the first instant and exclude the end, private bodies and later advice', async () => {
    const evidence = [
      comment(keys.A, 'before', 'earlier', 'agent', '2026-11-30T23:59:59.999Z'),
      comment(keys.A, 'start', 'first', 'agent', from),
      comment(keys.A, 'note', 'PRIVATE-CANARY', 'agent', from, 'internal'),
      comment(keys.A, 'inside', 'last', 'agent', '2026-12-19T23:59:59.999Z'),
      comment(keys.A, 'end', 'later', 'agent', to)
    ];
    const history = { requestKey: keys.A, status: 'closed', evidence, complete: true };
    const reader = { thread: vi.fn(async () => ok(history)) };
    const result = await readExposure({ context, requestKey: keys.A, scope: scope(['A']), reader });
    expect(result.data.exposureIds).toEqual(['start', 'inside']);
    expect(result.data.history).toEqual(history);
    expect(JSON.stringify(result)).not.toContain('PRIVATE-CANARY');
    expect(reader.thread).toHaveBeenCalledOnce();
  });

  test('unselected, denied, incomplete and unrelated histories are never exposure proof', async () => {
    const selected = { context, scope: scope(['A']), requestKey: keys.A };
    const history = { requestKey: keys.A, status: 'closed', evidence: [], complete: false };
    const reader = { thread: sequence(failure('DENIED'), ok(history), ok({ ...history, requestKey: keys.B, complete: true })) };
    expect(await readExposure({ ...selected, reader, requestKey: keys.B })).toEqual(failure('DENIED'));
    expect(reader.thread).not.toHaveBeenCalled();
    expect(await readExposure({ ...selected, reader })).toEqual(failure('DENIED'));
    expect(await readExposure({ ...selected, reader })).toEqual(failure('PARTIAL'));
    expect(await readExposure({ ...selected, reader })).toEqual(failure('PARTIAL'));
    expect(await readExposure({ ...selected, reader })).toEqual(failure('RETRY'));
  });

  test('shared F03 reader preserves closed A and no writer or discovery call is needed for supplied keys', async () => {
    const fake = createFakes({ context, scenario: 'empty' });
    const reader = fake.services.reader;
    const result = await readExposure({ context, scope: scope(), requestKey: keys.A, reader });
    expect(result.data.history.status).toBe('closed');
    expect(result.data.exposureIds).toEqual(['c1']);
    expect(result.data.history.evidence[1]).not.toHaveProperty('excerpt');
    expect(fake.calls['Reader.thread']).toBe(1);
    expect(fake.calls['Reader.requests']).toBe(0);
    expect(fake.calls['Writer.publicReply']).toBe(0);
  });

  test('production build guard accepts the optional readers and follow-up helpers', async () => {
    for (const module of ['index', 'exposure']) {
      expect((await compile('src/discovery/' + module + '.js', 'node')).length).toBeGreaterThan(0);
    }
  });
});
