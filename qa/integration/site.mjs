// Synthetic SDK boundary only. Each invocation goes through @forge/resolver and the real modules.
import { setTimeout as delay } from 'node:timers/promises';
import { createHandler } from '../../src/index.js';
import { createJsm } from '../../src/jsm/index.js';
import { correctionText } from '../../contracts/model.mjs';
import { epoch, keys, page, scope, source, threads } from '../../fixtures/v1.mjs';

export const actor = 'agent-1';
export const tenant = 'installation-1';
export const canary = 'PRIVATE-CANARY';
export const selection = { pageId: 'S', oldVersion: 1 };
export const version = view => ({ recallId: view.recall.id, revision: view.recall.revision });
export const finding = (view, target) => view.findings.find(f => f.targetId === target);

export function target(view, key) {
  const { id, evidenceRevision } = finding(view, key);
  return { ...version(view), findingId: id, evidenceRevision };
}

export function step(view, runId) {
  const cursor = view.nextCursor;
  return { ...version(view), runId: cursor ? view.events.filter(e => e.action === 'scan').at(-1).externalId : runId,
    ...(cursor && { cursor }) };
}

export function success(result) {
  if (!result.ok) throw new Error('Unexpected result ' + result.error.code);
  return result.data;
}

function response(body, status = 200) {
  return { status, headers: { get: key => key === 'Retry-After' && status === 429 ? '7' : null },
    json: async () => structuredClone(body) };
}

export function site({ sourceMode = 'page', deliveryMode = 'approved', cacheReads = true, latency = 0 } = {}) {
  const config = {
    installationId: tenant, modesConfirmed: true, permissionsConfirmed: true, durableClaims: true,
    modes: { sourceMode, deliveryMode, authorMode: 'self' },
    reporterOnlyProjects: ['DEMO'],
    pages: [{ ...selection, affectedVersion: source().affectedVersion, variants: source().variants }]
  };
  const records = new Map();
  const calls = [];
  const posts = [];
  const comments = new Map([...threads()].map(([key, pages]) => [key, pages.flat().map(e => ({
    id: e.evidenceId, public: e.visibility === 'public', body: e.excerpt ?? canary,
    author: { accountId: e.authorRole === 'agent' ? actor : 'reporter' }, created: e.at
  }))]));
  const state = {
    now: epoch, allowed: true, canComment: true, reporter: 'reporter', participants: [], complete: true,
    denied: '', limited: '', changedSource: false, lost: false, closed: false,
    reads: 0, collisions: 0, afterCreate: () => {}, afterRead: () => {}, afterGet: () => {}
  };
  let id = 0;
  const kvs = {
    async get(key) {
      state.reads++;
      state.afterGet(key);
      return structuredClone(records.get(key));
    },
    async set(key, value, options) {
      if (options.keyPolicy !== 'FAIL_IF_EXISTS') throw new Error('Unsafe storage policy');
      if (records.has(key)) {
        state.collisions++;
        throw Object.assign(new Error('Collision'), { responseDetails: { status: 409 } });
      }
      records.set(key, structuredClone(value));
      state.afterCreate(key, value);
    }
  };

  function correct(key, commentId = 'other', body = correctionText(source())) {
    comments.get(key).push({ id: commentId, public: true, body, author: { accountId: actor }, created: state.now });
  }

  function read(user, path, query) {
    if (path === state.denied) return response(null, 403);
    if (path === state.limited) return response(null, 429);
    if (path === '/rest/servicedeskapi/servicedesk') {
      return response({ values: [{ id: '10', projectKey: 'DEMO' }], isLastPage: true });
    }
    if (path === '/rest/servicedeskapi/servicedesk/10/queue') {
      return state.allowed && user !== 'restricted' ? response({ values: [] }) : response(null, 403);
    }
    if (path === '/rest/api/3/mypermissions') {
      if (query.get('permissions') === 'ADD_COMMENTS') {
        return response({ permissions: { ADD_COMMENTS: { key: 'ADD_COMMENTS',
          havePermission: state.canComment && comments.has(query.get('issueKey')) } } });
      }
      return response({ permissions: { BROWSE_PROJECTS: { key: 'BROWSE_PROJECTS',
        havePermission: query.get('projectKey') === 'DEMO' && query.get('permissions') === 'BROWSE_PROJECTS' } } });
    }
    if (path.startsWith('/wiki/api/v2/pages/')) {
      const id = path.split('/').at(-1);
      const current = page(id, state.now, Number(query.get('version')) || undefined);
      if (!current) return response(null, 404);
      const changed = state.changedSource && id === 'S' && !query.has('version');
      return response({
        id, spaceId: 'space', status: query.has('version') ? 'historical' : 'current',
        version: { number: changed ? 3 : current.version, createdAt: current.at },
        _links: { base: 'https://example.invalid/wiki', webui: '/pages/' + id },
        ...(query.get('body-format') === 'storage' && { body: { storage: { value: '<p>' + current.text + '</p>' } } })
      });
    }
    const [, key, kind] = /^\/rest\/servicedeskapi\/request\/([\w-]+)(?:\/(\w+))?$/.exec(path) ?? [];
    if (!comments.has(key)) return response(null, 404);
    if (kind === 'participant') return response({ start: 0, size: state.participants.length,
      values: state.participants, isLastPage: state.complete });
    if (kind === 'comment') {
      const start = Number(query.get('start'));
      const history = comments.get(key);
      const values = history.slice(start, start + 2);
      return response({ values, isLastPage: start + values.length === history.length });
    }
    return response({ issueKey: key, issueId: state.issueId ?? 'issue-' + key, serviceDeskId: '10', reporter: { accountId: state.reporter },
      _links: { agent: 'https://example.invalid/request/' + key },
      currentStatus: { statusCategory: key === keys.J && !state.closed ? 'NEW' : 'DONE' } });
  }

  const send = (service, user) => async (url, { method, body }) => {
    const { pathname: path, searchParams } = new URL(url.value, 'https://example.invalid');
    if (path.startsWith('/wiki/') !== (service === 'wiki')) throw new Error('Wrong service');
    calls.push({ service, method, path });
    if (latency) await delay(latency);
    if (method === 'GET') {
      const result = read(user, path, searchParams);
      state.afterRead(path, searchParams);
      return result;
    }
    const key = path.split('/').at(-2);
    const message = JSON.parse(body);
    posts.push({ key, ...message });
    if (state.refusal) return response(null, state.refusal);
    correct(key, 'receipt', message.body);
    if (state.lost) throw new Error('Lost acknowledgment');
    return response({ id: 'receipt', public: true, body: state.receiptBody ?? message.body }, 201);
  };

  const platform = user => ({
    cacheReads, kvs, runtime: { now: () => state.now, newId: () => 'generated-' + ++id },
    installation: installationId => installationId === tenant ? config : {
      installationId, modesConfirmed: true, permissionsConfirmed: true, durableClaims: true, modes: config.modes, pages: []
    },
    api: { asUser: () => ({ requestJira: send('jsm', user), requestConfluence: send('wiki', user) }) }
  });
  function invoke(method, payload, user = actor, installationId = tenant) {
    return createHandler(platform(user))({ call: { functionKey: method, payload }, context: {} },
      { principal: { accountId: user }, installation: { ari: { installationId } } });
  }

  async function start(aliases = ['A', 'B', 'D'], clientId = 'start') {
    const selected = scope(aliases);
    let pin;
    if (sourceMode === 'manual') {
      delete selected.spaceId;
      const { oldText, replacement, affectedVersion } = source();
      pin = { mode: 'manual', oldText, replacement, affectedVersion, variants: [] };
    } else pin = success(await invoke('source', selection));
    return success(await invoke('start', { clientId, source: pin, scope: selected }));
  }
  async function scan(view, runId = 'run-1') {
    do {
      view = success(await invoke('scan', step(view, runId)));
    } while (view.nextCursor);
    return view;
  }
  // Same two envelopes used by the native UI, with no per-message operator setting.
  async function preview(view, key = keys.A) {
    const command = { ...target(view, key), draftId: finding(view, key).draftId };
    const expectedDelivery = config.modes.deliveryMode;
    const result = success(await invoke('get', { preview: command, expectedDelivery }));
    return { command, expectedDelivery, ...(result.manual ? { manualOnly: true } : { previewId: result.previewId }) };
  }
  // Simulate a separate server-held review. The browser only submits the v1 identifiers.
  function review(view, key = keys.A) {
    const { draft, draftId } = finding(view, key);
    const command = { ...target(view, key), draftId };
    config.reply = { ...command, actorId: actor, requestKey: key, issueId: 'issue-' + key, reporter: 'reporter',
      recipientsReviewed: true, message: draft, expiresAt: '2026-12-23T00:00:00Z' };
    return command;
  }
  // Independently drain the synthetic JSM histories through B01, without loading a recall.
  function observe(aliases = ['A', 'B']) {
    const selected = scope(aliases);
    const { thread } = createJsm({ ...config.modes, jsm: async ({ path, query }) => {
      const result = read(actor, path, new URLSearchParams(query));
      return { status: result.status, body: await result.json() };
    } });
    return Promise.all(selected.requestKeys.map(requestKey => thread({
      context: { installationId: tenant, actorId: actor }, scope: selected, requestKey
    })));
  }
  return { config, calls, records, posts, state, correct, platform, invoke, start, scan, preview, review, observe };
}
