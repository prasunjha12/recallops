import { setImmediate as tick } from 'node:timers/promises';
import { createStore } from '../../src/storage/index.js';
import { createAuth } from '../../src/resolvers/index.js';
import { createJsm } from '../../src/jsm/index.js';
import { createConfluence } from '../../src/confluence/index.js';
import { classify } from '../../src/intelligence/index.js';
import { createSender } from '../../src/corrections/index.js';
import { correctionText } from '../../contracts/model.mjs';
import { keys, scope, source, threads } from '../../fixtures/v1.mjs';
import { merge, record, start } from '../../tools/fakes/views.mjs';

// B04 · a synthetic JSM and Confluence site behind the real merged adapters. No network or tenant.
export const CANARY = 'PRIVATE-CANARY';
export const template = correctionText(source());
const site = 'https://example.invalid';
const accounts = { agent: 'agent-1', customer: 'cust-1', unknown: 'bot-9' };
const agents = new Set(['agent-1', 'agent-2']);
const reply = (status, body = {}) => ({ status, body });
const desk = '/rest/servicedeskapi/servicedesk';

export function createWorld({ deliveryMode = 'approved', sourceMode = 'page' } = {}) {
  let id = 0;
  let clock = Date.parse('2026-12-21T00:00:00Z');
  const now = () => new Date(clock += 1000).toISOString();
  const newId = () => 'id-' + ++id;
  const comments = new Map([...threads()].map(([key, pages], k) => [key, pages.flat().map((item, i) => ({
    id: (k + 1) * 100 + i, public: item.visibility === 'public', body: item.excerpt ?? CANARY + ' internal body',
    author: { accountId: accounts[item.authorRole] }, created: { epochMillis: Date.parse(item.at) }
  }))]));
  const world = {
    posts: [], writes: 0, revoked: new Set(), hidden: new Set(), status: { [keys.J]: 'INDETERMINATE' },
    page: { version: 2, text: source().replacement }, onPost: null, onCall: null, rows: new Map(), comments, now, newId,
    say(key, body, author = 'agent-2', visible = true) {
      const entry = { id: 9000 + ++id, public: visible, body, author: { accountId: author }, created: { epochMillis: Date.parse(now()) } };
      comments.get(key).push(entry);
      return entry;
    },
    publicReplies: key => comments.get(key).filter(item => item.public && item.body === template)
  };

  async function jsm(args) {
    await tick();
    await world.onCall?.(args);
    const { context: { actorId }, method, path, query = {}, body } = args;
    if (method === 'POST') {
      const key = decodeURIComponent(path.split('/')[4]);
      world.posts.push({ key, actorId, body: structuredClone(body) });
      const accept = () => {
        const entry = world.say(key, body.body, actorId, body.public);
        return reply(201, { id: entry.id, public: entry.public });
      };
      return world.onPost ? world.onPost(accept) : accept();
    }
    const agent = agents.has(actorId) && !world.revoked.has(actorId);
    if (path === desk) return reply(200, { values: [{ id: '1', projectKey: 'DEMO' }], isLastPage: true });
    if (path.startsWith(desk)) return agent ? reply(200, { values: [] }) : reply(403);
    if (path.endsWith('/mypermissions')) return reply(200, { permissions: { BROWSE_PROJECTS: { key: 'BROWSE_PROJECTS', havePermission: agent } } });
    if (path.endsWith('/permission/search')) return reply(200, agents.has(query.accountId) ? [{ accountId: query.accountId }] : []);
    const [, key, list] = path.match(/request\/([^/]+)(\/comment)?$/);
    if (!agent || world.hidden.has(key)) return reply(403);
    if (list) {
      const from = Number(query.start);
      const values = comments.get(key).slice(from, from + 2); // Small pages, so histories span several reads.
      return reply(200, { values, start: from, size: values.length, isLastPage: from + 2 >= comments.get(key).length });
    }
    return reply(200, { issueKey: key, serviceDeskId: '1', reporter: { accountId: accounts.customer },
      currentStatus: { statusCategory: world.status[key] ?? 'DONE' }, _links: { agent: `${site}/browse/${key}` } });
  }
  async function wiki({ path, query = {} }) {
    await tick();
    const pageId = path.split('/').pop();
    if (world.hidden.has(pageId)) return reply(403);
    const old = query.version === '1';
    return reply(200, { id: pageId, spaceId: 'space', status: old ? 'historical' : 'current',
      version: { number: old ? 1 : world.page.version, createdAt: '2026-12-20T00:00:00Z' },
      body: { storage: { representation: 'storage', value: `<p>${old ? source().oldText : world.page.text}</p>` } },
      _links: { base: site + '/wiki', webui: '/spaces/x/pages/' + pageId } });
  }
  world.storage = {
    async get(key) { await tick(); return structuredClone(world.rows.get(key)); },
    async create(key, value) {
      await tick();
      if (world.rows.has(key)) return false;
      world.writes++;
      world.rows.set(key, structuredClone(value));
      return true;
    }
  };
  // A fresh set of modules per call, as in separate Forge invocations.
  world.modules = (overrides = {}) => {
    const modes = { deliveryMode, authorMode: 'verified', sourceMode };
    // B01 currently refuses open-only posts, so the site adapter is built for sending and the sender applies the mode.
    const { thread, publicReply } = createJsm({ jsm, ...modes, deliveryMode: 'approved' });
    const deps = { reader: { thread, ...createConfluence({ wiki }) }, store: createStore({ storage: world.storage, now, newId }),
      auth: createAuth({ jsm, wiki, ...modes }), matcher: { classify }, writer: { publicReply }, now, newId, ...modes, ...overrides };
    return { ...deps, sender: createSender(deps) };
  };
  /** Start and scan a recall with the real reader, matcher and store. */
  world.recall = async (aliases, { recallId = 'recall-1', actorId = 'agent-1', manual = false } = {}) => {
    const context = { installationId: 'install-1', actorId };
    const { reader, store } = world.modules();
    const selection = scope(aliases);
    const { oldText, replacement, affectedVersion, variants } = source();
    if (manual) delete selection.spaceId;
    let view = start(recallId, actorId, manual ? { mode: 'manual', oldText, replacement, affectedVersion, variants } : source(), selection, now());
    view.events[0].id = newId();
    await must(store.commit({ context, expectedRevision: 0, clientId: 'client-' + recallId, view }));
    view = structuredClone(view);
    view.recall.revision++;
    view.recall.coverage = 'complete';
    for (const targetId of selection.requestKeys) {
      const { evidence } = await must(reader.thread({ context, scope: selection, requestKey: targetId }));
      merge(view, evidence, await must(classify({ source: view.recall.source, scope: selection, targetId, evidence })));
    }
    record(view, now(), 'scan', 'complete');
    view.events.at(-1).id = newId();
    await must(store.commit({ context, expectedRevision: 1, runId: 'run-1', view }));
    return tab(world, context, recallId);
  };
  return world;
}

export async function must(pending) {
  const result = await pending;
  if (!result.ok) throw new Error('Unexpected ' + result.error.code);
  return result.data;
}

/** One browser tab: holds the view it last loaded. */
export function tab(world, context, recallId) {
  const self = {
    context, view: null,
    async load() { return self.view = await must(world.modules().store.load({ context, lookup: { recallId } })); },
    finding: alias => self.view.findings.find(item => item.id === alias),
    command(alias, changes = {}) {
      const { evidenceRevision, draftId } = self.finding(alias);
      return { recallId, revision: self.view.recall.revision, findingId: alias, evidenceRevision, draftId: draftId ?? 'none', ...changes };
    },
    approve: (alias, { overrides, ...changes } = {}) => world.modules(overrides).sender.approve({
      context, view: structuredClone(self.view), command: self.command(alias, changes) }),
    /** Commit a reviewer decision the way operations would. */
    async decide(alias, action, change) {
      const view = structuredClone(await self.load());
      const finding = view.findings.find(item => item.id === alias);
      change(finding, view);
      view.recall.revision++;
      record(view, world.now(), action, 'reviewer-' + action, finding);
      view.events.at(-1).id = world.newId();
      await must(world.modules().store.commit({ context, expectedRevision: view.recall.revision - 1, view }));
      return self.load();
    }
  };
  return self.load().then(() => self);
}
