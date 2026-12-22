import assert from 'node:assert/strict';
import { test } from 'node:test';
import { keys, scope } from '../../fixtures/v1.mjs';
import { actor, canary, finding, selection, site, success, tenant } from '../../qa/integration/site.mjs';
import { createHandler } from '../../src/index.js';

const { spaceId, ...empty } = scope([]);
const search = { scope: empty, sourcePageId: 'S' };
const backend = { principal: { accountId: actor }, installation: { ari: { installationId: tenant } } };
const issue = key => ({ id: 'id-' + key, key, fields: { project: { key: 'DEMO' },
  created: empty.from, updated: empty.to, status: { name: 'Closed' } } });
const page = (id, space = spaceId) => ({ id, spaceId: space, createdAt: empty.from, status: 'current', title: canary });
const response = (body, status = 200) => ({ status, headers: { get: () => status === 429 ? '7' : null },
  json: async () => body });
const error = code => ({ ok: false, error: { code } });

// Extend the synthetic SDK boundary with search responses only. Keep the real
// resolver, asUser routes, authorization, JSM and Confluence readers and scanner.
function world(searchResponse, options) {
  const s = site(options);
  const platform = s.platform(actor);
  const user = platform.api.asUser();
  const searches = [];
  const wrap = (send, match) => async (url, options) => {
    const { pathname, searchParams } = new URL(url.value, 'https://example.invalid');
    if (!match.test(pathname)) return send(url, options);
    searches.push({ path: pathname, method: options.method, query: Object.fromEntries(searchParams) });
    return searchResponse(pathname, searchParams, s);
  };
  platform.api = { asUser: () => ({
    requestJira: wrap(user.requestJira, /^\/rest\/api\/3\/search\/jql$/),
    requestConfluence: wrap(user.requestConfluence, /^\/wiki\/api\/v2\/spaces\/[\w-]+\/pages$/)
  }) };
  const resolve = createHandler(platform);
  const discover = (payload = search, runtime = backend) => resolve({ call: { functionKey: 'discover', payload },
    context: { accountId: actor, installation: backend.installation } }, runtime);
  return { ...s, searches, discover };
}

test('page two includes closed requests and copies, then the existing scanner classifies only selected IDs', async () => {
  const w = world((path, query) => {
    if (path.endsWith('/jql')) return response(query.has('nextPageToken')
      ? { issues: [issue(keys.A), issue(keys.B)], isLast: true }
      : { issues: [issue(keys.B), issue(keys.C)], isLast: false, nextPageToken: 'next+1' });
    return response(query.has('cursor') ? { results: [page('D')], _links: {} }
      : { results: [page('S')], _links: { next: path + '?cursor=second' } });
  });
  const result = success(await w.discover());
  assert.deepEqual(result, { scope: scope(['B', 'C', 'A', 'D']), requests: 'done', pages: 'done' });
  assert.equal(w.searches.length, 4);
  assert.ok(w.searches.every(c => c.method === 'GET'));
  assert.ok(w.searches.some(c => c.query.nextPageToken === 'next+1' && !/status/i.test(c.query.jql)));
  assert.ok(w.searches.some(c => c.path === '/wiki/api/v2/spaces/space/pages' && c.query.cursor === 'second'));
  assert.equal(w.calls.some(c => c.path.endsWith('/comment')), false);
  assert.deepEqual([w.records.size, w.posts.length], [0, 0]);
  const source = success(await w.invoke('source', selection));
  result.scope.requestKeys = result.scope.requestKeys.filter(key => key !== keys.C);
  const view = await w.scan(success(await w.invoke('start', { clientId: 'selected', source, scope: result.scope })));
  assert.deepEqual(view.recall.scope, result.scope);
  assert.deepEqual([keys.A, keys.B, 'D'].map(id => finding(view, id).state), ['ready', 'excluded', 'pending']);
  assert.equal(finding(view, keys.C), undefined);
  assert.equal(w.posts.length, 0);
});

test('manual source searches Jira only, withholding inaccessible or non-request issues', async () => {
  const w = world(() => response({ issues: [issue(keys.A), issue(keys.B), issue('DEMO-999')], isLast: true }),
    { sourceMode: 'manual' });
  assert.deepEqual(await w.discover(), error('BLOCKED'));
  w.state.denied = '/rest/servicedeskapi/request/' + keys.A;
  const result = success(await w.discover({ scope: empty }));
  assert.deepEqual(result.scope, { ...empty, requestKeys: [keys.B] });
  assert.equal(result.requests, 'partial');
  assert.equal(w.searches.length, 1);
  assert.equal(w.calls.some(c => c.service === 'wiki'), false);
});

test('source is excluded before the cap, and unreadable copies are withheld even at the limit', async () => {
  const w = world((path, query) => {
    if (path.endsWith('/jql')) return response({ issues: Array.from({ length: 11 }, (_, i) => issue('DEMO-' + (i + 1))),
      isLast: true });
    const ids = query.has('cursor') ? ['D', 'extra'] : ['S', 'p1', 'p2', 'p3', 'p4'];
    return response({ results: ids.map(id => page(id)), _links: query.has('cursor') ? {} : { next: path + '?cursor=more' } });
  });
  const result = success(await w.discover());
  assert.equal(result.requests, 'limit');
  assert.equal(result.pages, 'limit');
  assert.ok(result.scope.requestKeys.includes(keys.J));
  assert.ok(!result.scope.requestKeys.includes(keys.X));
  assert.deepEqual(result.scope.pageIds, ['D']);
  assert.ok(!JSON.stringify(result).includes(canary));
});

test('an explicit space overrides the source space, and the target must really belong there', async () => {
  const w = world(path => path.endsWith('/jql') ? response({ issues: [], isLast: true })
    : response({ results: [page('D', 'other')], _links: {} }));
  const result = success(await w.discover({ ...search, scope: { ...empty, spaceId: 'other' } }));
  assert.ok(w.searches.some(c => c.path === '/wiki/api/v2/spaces/other/pages'));
  assert.deepEqual(result.scope.pageIds, []);
  assert.equal(result.pages, 'partial');
});

test('forged context, explicit IDs, unsafe queries and project or source denial never search', async () => {
  const w = world(() => response({}));
  assert.deepEqual(await w.discover(search, {}), error('DENIED'));
  assert.deepEqual(await w.discover(search, { principal: backend.principal }), error('DENIED'));
  for (const payload of [{ ...search, actorId: actor }, { scope: scope(['A']) }, { ...search, scope: scope(['D']) },
    { ...search, scope: { ...empty, projectKey: 'DEMO" OR "1' } }, { ...search, sourcePageId: '../S' },
    { ...search, scope: { ...empty, to: empty.from } }, { scope: scope([]) }]) {
    assert.deepEqual(await w.discover(payload), error('INVALID'));
  }
  assert.equal(w.calls.length, 0);
  w.state.allowed = false;
  assert.deepEqual(await w.discover(), error('DENIED'));
  w.state.allowed = true;
  w.state.denied = '/wiki/api/v2/pages/S';
  assert.deepEqual(await w.discover(), error('DENIED'));
  assert.equal(w.searches.length, 0);
});

test('lost access during discovery blocks disclosure and a rate limit does not repeat the GET', async () => {
  const w = world((path, query, s) => {
    s.state.allowed = false;
    return response({ issues: [issue(keys.A)], isLast: true });
  });
  assert.deepEqual(await w.discover({ scope: empty }), error('DENIED'));
  const limited = world(() => response(null, 429));
  assert.deepEqual(await limited.discover({ scope: empty }), { ok: false, error: { code: 'RETRY', retryAfter: 7 } });
  assert.equal(limited.searches.length, 1);
});
