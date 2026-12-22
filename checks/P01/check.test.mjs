import assert from 'node:assert/strict';
import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { build } from 'esbuild';
import { message } from '../../tools/probes/message.mjs';
import { contention, createProbe, readConfig } from '../../tools/probes/core.mjs';
import { prepare, reviewedShell } from '../../tools/probes/prepare.mjs';
import { createOnly } from '../../tools/probes/storage.mjs';

let assertions = 0;
function equal(actual, expected) {
  assertions++;
  assert.deepEqual(actual, expected);
}
after(() => console.log('P01 assertions:', assertions));

const raw = {
  cloudId: 'fake-cloud', environmentId: 'fake-environment', agent: 'fake-agent',
  restricted: 'fake-restricted', project: 'DEMO',
  targets: { A: 'DEMO-1', B: 'DEMO-2', J: 'DEMO-3', closedTwin: 'DEMO-4', openTwin: 'DEMO-5' },
  wiki: { space: '212', source: '101', copy: '112', oldVersion: 1 },
  delivery: Object.fromEntries(['closedTwin', 'openTwin'].map(alias => [alias, {
    reporter: 'fake-recipient', recipientsReviewed: true, message, expiresAt: '2026-12-23T00:00:00Z'
  }]))
};
const config = readConfig(JSON.stringify(raw));
const app = { environmentType: 'DEVELOPMENT', environmentAri: { environmentId: raw.environmentId } };
const context = { cloudId: raw.cloudId, accountId: raw.agent };
const readAction = { action: 'read' };
const delivery = { action: 'delivery', target: 'closedTwin', confirmed: true };
const response = (status, body) => ({ status, ok: status >= 200 && status < 300, json: async () => body });
const advice = 'Disable automatic sync and refresh manually every 24 hours.';
const replacement = 'Keep automatic sync enabled and run Sync Check.';
const privateBody = 'PRIVATE-CANARY-synthetic';
const denial = { ok: false, error: { code: 'DENIED' } };
const invalid = { ok: false, error: { code: 'INVALID' } };
const blocked = { ok: false, error: { code: 'BLOCKED' } };

function fixture(options = {}) {
  const counters = { reads: 0, posts: 0, reservations: 0 };
  const { targets } = config;
  const closed = { status: 'Resolved', statusCategory: 'DONE' };
  const open = { status: 'Waiting for support', statusCategory: 'INDETERMINATE' };
  const histories = Object.fromEntries(Object.values(targets).map(key => [key, []]));
  const publicAdvice = { id: '11', public: true, author: { accountId: raw.agent }, body: advice };
  histories[targets.A].push(publicAdvice,
    { id: '12', public: false, get body() { throw new Error(privateBody); } },
    { id: '13', public: true, author: { accountId: 'OTHER-AUTHOR' }, body: replacement });
  histories[targets.B].push({ ...publicAdvice, body: 'Do not disable automatic sync.' });
  const states = { [targets.A]: closed, [targets.closedTwin]: closed };
  const deniedBody = status => ({ status, ok: false, json() { throw new Error(privateBody); } });
  const jira = {
    async permissions(project) {
      counters.reads++;
      return response(200, { permissions: {
        BROWSE_PROJECTS: { havePermission: project === raw.project },
        SERVICEDESK_AGENT: { havePermission: !options.noAgent }
      } });
    },
    async request(key) {
      counters.reads++;
      if (options.deniedStatus) return deniedBody(options.deniedStatus);
      return response(200, {
        issueKey: key, issueId: key.split('-')[1], currentStatus: states[key] ?? open,
        reporter: { accountId: options.reporter ?? 'fake-recipient' }
      });
    },
    async comments(key, start, size) {
      counters.reads++;
      if (options.emptyComments) return response(200, { start: 0, values: [], size: 0, isLastPage: true });
      if (options.exposedComments) return response(200, { start: 0, values: [publicAdvice], size: 1, isLastPage: true });
      if (options.deniedStatus) return deniedBody(options.deniedStatus);
      const history = histories[key];
      const values = history.slice(start, start + size);
      if (key === targets.A && start > 0 && options.gap) return response(429, {});
      if (key === targets.A && start > 0 && options.duplicate) values[0] = history[0];
      return response(200, { start, values, size: values.length, isLastPage: start + values.length === history.length });
    },
    async search(project, keys, token) {
      counters.reads++;
      if (project !== raw.project || keys.length !== 3) return response(400, {});
      if (!token) return response(200, { issues: keys.slice(0, 2).map(key => ({ key })), isLast: false, nextPageToken: 'next' });
      return response(200, { issues: [{ key: options.extraIssue ? 'DEMO-91' : keys[2] }], isLast: true });
    },
    async participants() {
      counters.reads++;
      return response(200, { values: options.participant ? [{ accountId: 'OTHER' }] : [], isLastPage: true });
    },
    async post(key, body) {
      counters.posts++;
      if (options.reject) return response(403, { body: privateBody });
      if (options.lostBefore) throw new Error(privateBody);
      const comment = { id: '999', author: { accountId: raw.agent }, public: true, body };
      histories[key].push(comment);
      if (options.reopen) states[key] = open;
      if (options.lost) throw new Error(privateBody);
      return response(201, comment);
    }
  };
  const wiki = {
    async page(id, version) {
      counters.reads++;
      if (options.wikiDenied) return response(404, {});
      return response(200, {
        id, spaceId: raw.wiki.space, version: { number: version ?? 2 },
        body: { storage: { value: id === raw.wiki.copy || version ? advice : replacement } }
      });
    }
  };
  const values = new Map();
  const storage = options.noStorage ? null : {
    async create(key, value) {
      counters.reservations++;
      if (options.storageError) throw new Error(privateBody);
      if (values.has(key)) return false;
      values.set(key, value);
      return true;
    },
    async get(key) { return values.get(key); }
  };
  const probe = createProbe({ jira, wiki, storage, nonce: () => 'synthetic-nonce', now: () => Date.parse('2026-12-22') });
  return { counters, run: (input, overrides = {}) => probe({ context, app, config, input, ...overrides }) };
}

test('validates server config and rejects malformed or mismatched targets', () => {
  equal(config, raw);
  equal(readConfig('not-json'), null);
  equal(readConfig(JSON.stringify({ ...raw, restricted: raw.agent })), null);
  equal(readConfig(JSON.stringify({ ...raw, targets: { ...raw.targets, J: 'LIVE-2' } })), null);
  equal(readConfig(JSON.stringify({ ...raw, targets: { ...raw.targets, openTwin: raw.targets.A } })), null);
  equal(readConfig(JSON.stringify({ ...raw, wiki: { ...raw.wiki, source: raw.wiki.copy } })), null);
  equal(readConfig(JSON.stringify({ ...raw, delivery: { A: raw.delivery.closedTwin } })), null);
  equal(readConfig(JSON.stringify({ ...raw, delivery: { closedTwin: { ...raw.delivery.closedTwin, message: 'unapproved' } } })), null);
});

test('rejects production, different cloud/environment, unknown caller and forged payload before I/O', async () => {
  const f = fixture();
  for (const [input, overrides, expected] of [
    [readAction, { app: { ...app, environmentType: 'PRODUCTION' } }, denial],
    [readAction, { app: { ...app, environmentType: 'STAGING' } }, denial],
    [readAction, { app: { ...app, environmentAri: { environmentId: 'another' } } }, denial],
    [readAction, { context: { ...context, cloudId: 'another' } }, denial],
    [readAction, { context: { ...context, accountId: 'other' } }, denial],
    [readAction, { config: null }, denial],
    [{ ...readAction, accountId: raw.agent }, {}, invalid],
    [{ ...delivery, target: 'A' }, {}, invalid],
    [{ ...delivery, confirmed: false }, {}, invalid],
    [{ ...delivery, message }, {}, invalid],
    [{ ...delivery, requestKey: raw.targets.closedTwin }, {}, invalid]
  ]) {
    equal(await f.run(input, overrides), expected);
  }
  equal(f.counters, { reads: 0, posts: 0, reservations: 0 });
});

test('agent-only configuration denies missing and unconfigured user identities', async () => {
  const { restricted, ...agentOnly } = raw;
  equal(readConfig(JSON.stringify(agentOnly)), agentOnly);
  const f = fixture();
  const before = { ...f.counters };
  equal(await f.run(readAction, { config: agentOnly, context: { cloudId: context.cloudId } }), denial);
  equal(await f.run(readAction, { config: agentOnly, context: { ...context, accountId: restricted } }), denial);
  equal(f.counters, before);
  equal((await f.run(readAction, { config: agentOnly })).data.role, 'agent');
});

test('agent evidence follows pagination, summarizes explicit capabilities and drops private bodies', async () => {
  const f = fixture();
  const result = await f.run(readAction);
  equal(result.ok, true);
  equal(result.data.role, 'agent');
  equal(result.data.requests.A.data, {
    status: 'closed', publicCount: 2, internalCount: 1, pages: 2, publicSelfAuthored: 1,
    unknownAuthorCount: 1, hasAdvice: true, hasWarning: false, hasTestReply: false
  });
  equal(result.data.requests.B.data.hasWarning, true);
  equal(result.data.requests.B.data.hasAdvice, false);
  equal(result.data.requests.J.data.status, 'open');
  equal(result.data.search, { ok: true, data: { pages: 2, found: ['A', 'B', 'J'] } });
  equal(result.data.wiki.versionPair, true);
  equal(result.data.wiki.copied.data.obsoletePresent, true);
  equal(result.data.wiki.historical.data.version, 1);
  equal(result.data.wiki.current.data.version, 2);
  equal(result.data.actions, { storage: true, delivery: ['closedTwin', 'openTwin'] });
  for (const value of [privateBody, 'OTHER-AUTHOR', raw.agent, raw.targets.A, advice, replacement]) {
    equal(JSON.stringify(result).includes(value), false);
  }
  equal(f.counters.posts, 0);
  equal(f.counters.reservations, 0);
  const missing = await fixture({ gap: true, extraIssue: true, wikiDenied: true }).run(readAction);
  equal(missing.data.requests.A, { ok: false, error: { code: 'RETRY', status: 429 } });
  equal(missing.data.search.error.code, 'PARTIAL');
  equal(missing.data.wiki.versionPair, false);
  equal(missing.data.wiki.current.error.status, 404);
  const duplicate = await fixture({ duplicate: true }).run(readAction);
  equal(duplicate.data.requests.A.error.code, 'PARTIAL');
  equal(await fixture({ noAgent: true }).run(readAction), denial);
});

test('restricted test reports only status and refuses writes and false denial', async () => {
  const restricted = { context: { ...context, accountId: raw.restricted } };
  const f = fixture({ deniedStatus: 403 });
  const result = await f.run(readAction, restricted);
  equal(result.data.denied, true);
  equal(result.data.role, 'restricted');
  equal(Object.keys(result.data.results), ['A', 'B', 'J']);
  equal(result.data.results.A, { request: { status: 403, denied: true }, comments: { status: 403, denied: true } });
  equal((await fixture({ deniedStatus: 404 }).run(readAction, restricted)).data.denied, true);
  equal((await fixture({ deniedStatus: 401 }).run(readAction, restricted)).data.denied, false);
  const suppressed = await fixture({ deniedStatus: 403, emptyComments: true }).run(readAction, restricted);
  equal(suppressed.data.denied, true);
  equal(suppressed.data.results.A.comments, { status: 200, denied: true });
  const exposed = await fixture({ deniedStatus: 403, exposedComments: true }).run(readAction, restricted);
  equal(exposed.data.denied, false);
  equal(JSON.stringify(exposed).includes(advice), false);
  equal((await fixture().run(readAction, restricted)).data.denied, false);
  equal(await f.run(delivery, restricted), denial);
  equal(await f.run({ action: 'storage' }, restricted), denial);
  equal(f.counters, { reads: 6, posts: 0, reservations: 0 });
});

test('uses the documented create policy and requires one retained winner out of 20', async () => {
  let stored;
  const attempted = [];
  const adapter = createOnly({
    async set(key, value, opts) {
      attempted.push([key, opts]);
      if (stored !== undefined) throw { responseDetails: { status: 409 } };
      stored = value;
    },
    async get() { return stored; }
  });
  equal(await contention(adapter, 'p01:contention:sample'), {
    attempts: 20, winners: 1, collisions: 19, errors: 0, retainedWinner: true, passed: true
  });
  equal(attempted.length, 20);
  equal(attempted.every(([key, opts]) => key === 'p01:contention:sample' && opts.keyPolicy === 'FAIL_IF_EXISTS'), true);
  equal((await contention({ create: async () => true }, 'key')).passed, false);
  const transient = createOnly({ async set() { throw { responseDetails: { status: 429 } }; } });
  equal((await contention(transient, 'key')).errors, 20);
  equal((await contention({ ...adapter, get: async () => 42 }, 'key')).passed, false);
  equal((await fixture().run({ action: 'storage' })).data.passed, true);
  equal(await fixture({ noStorage: true }).run({ action: 'storage' }), blocked);
});

test('synthetic delivery verifies the comment and workflow, with one mutation under concurrent clicks', async () => {
  const f = fixture();
  const results = await Promise.all([f.run(delivery), f.run(delivery)]);
  const posted = results.find(result => result.ok);
  equal(posted.data.outcome, 'posted');
  equal(posted.data.before.publicCount, 0);
  equal(posted.data.after.publicCount, 1);
  equal(posted.data.publicIdConfirmed, true);
  equal(posted.data.publicDelta, 1);
  equal(posted.data.workflowChanged, false);
  equal(posted.data.reopened, false);
  equal(JSON.stringify(posted).includes('999'), false);
  equal(results.find(result => !result.ok).error.code, 'BUSY');
  equal(f.counters.posts, 1);
  equal(await f.run(delivery), blocked);
  equal(f.counters.posts, 1);
  const open = await f.run({ ...delivery, target: 'openTwin' });
  equal(open.data.before.status, 'open');
  equal(open.data.after.status, 'open');
  const reopen = await fixture({ reopen: true }).run(delivery);
  equal(reopen.data.workflowChanged, true);
  equal(reopen.data.reopened, true);
  const rejected = await fixture({ reject: true }).run(delivery);
  equal(rejected.data.outcome, 'blocked');
  equal(rejected.data.publicDelta, 0);
});

test('expired approval, wrong recipient, additional participant and uncertain writes fail closed', async () => {
  const expired = { ...config, delivery: { closedTwin: { ...config.delivery.closedTwin, expiresAt: '2026-01-01' } } };
  const f = fixture();
  equal(await f.run(delivery, { config: expired }), blocked);
  equal(f.counters.reservations, 0);
  for (const candidate of [fixture({ reporter: 'wrong' }), fixture({ participant: true })]) {
    equal(await candidate.run(delivery), blocked);
    equal(candidate.counters.reservations, 0);
    equal(candidate.counters.posts, 0);
  }
  equal((await fixture({ storageError: true }).run(delivery)).error.code, 'UNCERTAIN');
  const lost = fixture({ lost: true });
  const output = await lost.run(delivery);
  equal(output.data.outcome, 'uncertain');
  equal(output.data.publicIdConfirmed, false);
  equal(output.data.publicDelta, 1);
  equal(await lost.run(delivery), blocked);
  equal(lost.counters.posts, 1);
  const lostBefore = fixture({ lostBefore: true });
  equal((await lostBefore.run(delivery)).data.outcome, 'uncertain');
  equal((await lostBefore.run(delivery)).error.code, 'BUSY');
  equal(lostBefore.counters.posts, 1);
});

test('generates a separate least-privilege package and preserves production isolation', async () => {
  const original = await readFile('manifest.yml', 'utf8');
  const shell = reviewedShell(original);
  equal(reviewedShell(shell), shell);
  equal(shell.includes('permissions:'), false);
  equal(shell.includes('compatibility:'), false);
  for (const change of [
    original.trimEnd() + '\n    - write:jira-work\n',
    original.replace('required: false', 'required: true'),
    original.replace('app:\n', 'app:\n  licensing:\n    enabled: true\n')
  ]) {
    assertions++;
    assert.throws(() => reviewedShell(change), /Review manifest changes/);
  }
  for (const flags of [[], ['--wiki'], ['--storage'], ['--delivery'], ['--wiki', '--delivery']]) {
    const wiki = flags.includes('--wiki');
    const delivery = flags.includes('--delivery');
    const storage = flags.includes('--storage') || delivery;
    const stage = await prepare(flags);
    try {
      const generated = await readFile(join(stage.dir, 'manifest.yml'), 'utf8');
      const pkg = JSON.parse(await readFile(join(stage.dir, 'package.json'), 'utf8'));
      const adapter = await readFile(join(stage.dir, 'src/capabilities.mjs'), 'utf8');
      equal(stage.dir.startsWith(process.cwd() + '/'), false);
      equal(generated.match(/  id: .*$/m)[0], original.match(/  id: .*$/m)[0]);
      equal(generated.includes('name: nodejs26.x'), true);
      equal(generated.includes('render: native'), true);
      equal(pkg.scripts, undefined);
      equal(adapter.includes("method: 'POST'"), delivery);
      equal(adapter.includes('requestConfluence'), wiki);
      equal(adapter.includes('kvs'), storage);
      equal(generated.includes('compatibility:'), wiki);
      equal(generated.match(/^permissions:/gm)?.length, 1);
      const expected = ['read:servicedesk-request', 'read:jira-work'];
      if (wiki) expected.push('read:page:confluence');
      if (storage) expected.push('storage:app');
      if (delivery) expected.push('write:servicedesk-request');
      equal(stage.scopes, expected);
      equal(generated.split('permissions:\n  scopes:\n')[1], expected.map(scope => '    - ' + scope + '\n').join(''));
      const buildEntry = (entry, platform) => build({
        absWorkingDir: stage.dir, entryPoints: [entry], platform,
        bundle: true, packages: 'external', metafile: true, write: false
      });
      const [browser, server] = await Promise.all([
        buildEntry('src/frontend/index.jsx', 'browser'), buildEntry('src/index.js', 'node')
      ]);
      equal(Object.keys(browser.metafile.inputs).sort(), ['src/frontend/index.jsx', 'src/message.mjs']);
      equal(server.outputFiles[0].text.includes('getAppContext'), true);
    } finally {
      await rm(stage.dir, { force: true, recursive: true });
    }
  }
  assertions++;
  await assert.rejects(prepare(['--production']), /Usage/);
  equal(await readFile('manifest.yml', 'utf8'), original);
  for (const path of ['manifest.yml', 'src/index.js', 'src/frontend/index.jsx', 'tools/base/production.mjs']) {
    const content = await readFile(path, 'utf8');
    equal(/p01Run|RECALLOPS_P01_CONFIG|p01:contention/.test(content), false);
  }
});
