import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { asUser, route } from '@forge/api';
import { kvs } from '@forge/kvs';
import { makeResolver } from '@forge/resolver';
import { inputs, isMethod, methods } from '../contracts/client.mjs';
import { list, oneOf, positive, record, shape, text, union, utc } from '../contracts/schema.mjs';
import { createAuth, hasIdentity } from './resolvers/auth.js';
import { discover } from './resolvers/discover.js';
import { createHandlers, fail } from './resolvers/handlers.js';
import { createStore } from './storage/index.js';
import { createJsm } from './jsm/index.js';
import { paths, reporterOf, statusOf } from './jsm/mapping.js';
import { createConfluence } from './confluence/index.js';
import { classify } from './intelligence/index.js';
import { createScanner, withPageMetadata } from './orchestration/index.js';
import { checkPin, thread as readThread } from './orchestration/reads.js';
import { authorize } from './orchestration/state.js';
import { createSender } from './corrections/index.js';

/** @import { Context, Runtime, Storage, Store, Transport, Transports, Sender, Reply } from '../contracts/ports.mjs' */
/** @import { Input, Method } from '../contracts/client.mjs' */
/** @import { Recall } from '../contracts/model.mjs' */
/** @import { Dependencies } from './orchestration/state.js' */
/** @template G @typedef {import('../contracts/schema.mjs').Infer<G>} Infer */
/** @typedef {Infer<typeof isInstallation>} Installation */
/** @typedef {NonNullable<Infer<typeof isReviewed>['reply']>} ReviewedReply */

// SDK bindings are server-only. No tenant, role, mode or recipient comes from invoke payloads.
/** @typedef {{api:{asUser:typeof asUser}, kvs:Pick<typeof kvs, 'get'|'set'>,
 *   installation:(id:string)=>unknown, runtime?:Runtime, cacheReads?:boolean}} Platform */

const delivery = oneOf('manual', 'open-only', 'approved');
const isReviewed = shape({
  installationId: text, permissionsConfirmed: oneOf(true), durableClaims: oneOf(true), modesConfirmed: oneOf(true),
  modes: shape({ sourceMode: oneOf('manual', 'page'), authorMode: oneOf('self', 'verified'), deliveryMode: delivery }),
  pages: list(shape({ pageId: text, oldVersion: positive, affectedVersion: text, variants: list(text) }))
}, {
  reply: shape({
    actorId: text, requestKey: text, issueId: text, reporter: text, message: text, recipientsReviewed: oneOf(true),
    expiresAt: utc, recallId: text, revision: positive, findingId: text, evidenceRevision: positive, draftId: text
  })
});
const isStandard = shape({
  installationId: text, access: oneOf('standard'),
  modes: shape({ sourceMode: oneOf('page'), authorMode: oneOf('self'), deliveryMode: oneOf('manual') })
});
const isInstallation = union(isReviewed, isStandard);

/** Any site can run this profile without operator setup. It confirms nothing about the site.
 * The app has no way to post, only the current agent's own messages count as agent advice,
 * and every read is checked and runs as that user. No other mode fits this shape.
 * The reviewer states the affected version because Confluence does not record one.
 * @param {string} installationId @returns {Infer<typeof isStandard>} */
export const standard = installationId => ({
  installationId, access: 'standard', modes: { sourceMode: 'page', authorMode: 'self', deliveryMode: 'manual' }
});

/** Operator configuration applies only to its own installation. Every other site gets the
 * standard profile. Unreadable or incomplete configuration still blocks.
 * @param {string} installationId @returns {unknown} */
function installation(installationId) {
  const saved = process.env.RECALLOPS_P05_CONFIG;
  if (!saved) return standard(installationId);
  try {
    const config = JSON.parse(saved);
    if (!isReviewed(config)) return;
    return config.installationId === installationId ? config : standard(installationId);
  } catch {
    // Never log configuration, recipient records or parse errors.
  }
}

/** Only routes used by the readers, discovery, permissions and Sender.
 * @param {'jsm'|'wiki'} service @param {Parameters<Transport>[0]} args */
function endpoint(service, { path, query, method }) {
  const params = new URLSearchParams(query);
  if (service === 'wiki' && method === 'GET') {
    const space = /^\/wiki\/api\/v2\/spaces\/([\w-]+)\/pages$/.exec(path);
    if (space) return route`/wiki/api/v2/spaces/${space[1]}/pages?${params}`;
  }
  const page = /^\/wiki\/api\/v2\/pages\/([\w-]+)$/.exec(path);
  if (service === 'wiki' && page && method === 'GET') {
    return query ? route`/wiki/api/v2/pages/${page[1]}?${params}` : route`/wiki/api/v2/pages/${page[1]}`;
  }
  if (service === 'jsm') {
    const request = /^\/rest\/servicedeskapi\/request\/([\w-]+)(?:\/(comment|participant))?$/.exec(path);
    if (request?.[2] === 'comment') {
      return method === 'POST' ? route`/rest/servicedeskapi/request/${request[1]}/comment`
        : route`/rest/servicedeskapi/request/${request[1]}/comment?${params}`;
    }
    if (method === 'GET') {
      if (path === '/rest/api/3/search/jql') return route`/rest/api/3/search/jql?${params}`;
      if (request?.[2] === 'participant') return route`/rest/servicedeskapi/request/${request[1]}/participant`;
      if (request) return route`/rest/servicedeskapi/request/${request[1]}`;
      const queue = /^\/rest\/servicedeskapi\/servicedesk\/([\w-]+)\/queue$/.exec(path);
      if (queue) return route`/rest/servicedeskapi/servicedesk/${queue[1]}/queue?${params}`;
      if (path === '/rest/servicedeskapi/servicedesk') return route`/rest/servicedeskapi/servicedesk?${params}`;
      if (path === '/rest/api/3/mypermissions') return route`/rest/api/3/mypermissions?${params}`;
      if (path === paths.agentCheck) return route`/rest/api/3/user/permission/search?${params}`;
    }
  }
  throw new Error('Unsupported route');
}

/** @param {Platform} platform @param {Context} identity */
function forgePorts({ api, kvs }, identity) {
  /** @param {'jsm'|'wiki'} service @returns {Transport} */
  const transport = service => async args => {
    if (!isDeepStrictEqual(args.context, identity)) return { status: 403, body: null };
    const url = endpoint(service, args);
    const user = api.asUser();
    const options = {
      method: args.method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      ...(args.method === 'POST' && { body: JSON.stringify(args.body) })
    };
    const response = service === 'jsm' ? await user.requestJira(url, options) : await user.requestConfluence(url, options);
    const { status } = response;
    const delay = response.headers.get('Retry-After');
    const body = status >= 200 && status < 300 ? await response.json() : null;
    return { status, body, ...(delay && /^\d+$/.test(delay) && Number.isSafeInteger(Number(delay)) &&
      { retryAfter: Number(delay) }) };
  };
  /** @type {Storage} */
  const storage = {
    get: key => kvs.get(key),
    async create(key, value) {
      try {
        await kvs.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' });
        return true;
      } catch (error) {
        if (error && typeof error === 'object' && 'responseDetails' in error &&
            record(error.responseDetails) && error.responseDetails.status === 409) return false;
        throw error;
      }
    }
  };
  return { jsm: transport('jsm'), wiki: transport('wiki'), storage };
}

/** P02 needs only these fields. Never put raw responses, notes, links, page
 * content or comment history in the authorization cache.
 * @param {string} path @param {unknown} body */
function proof(path, body) {
  if (!record(body)) return;
  if (path === '/rest/servicedeskapi/servicedesk' && Array.isArray(body.values) &&
      typeof body.isLastPage === 'boolean' && body.values.every(v => record(v) && text(v.id) && text(v.projectKey))) {
    return { values: body.values.map(({ id, projectKey }) => ({ id, projectKey })), isLastPage: body.isLastPage };
  }
  if (path.endsWith('/queue') && Array.isArray(body.values)) return { values: [] };
  if (path === '/rest/api/3/mypermissions' && record(body.permissions)) {
    const permission = body.permissions.BROWSE_PROJECTS;
    if (record(permission) && permission.key === 'BROWSE_PROJECTS' && permission.havePermission === true) {
      return { permissions: { BROWSE_PROJECTS: { key: 'BROWSE_PROJECTS', havePermission: true } } };
    }
  }
  if (text(body.issueKey) && path === paths.request(body.issueKey) && text(body.serviceDeskId)) {
    return { issueKey: body.issueKey, serviceDeskId: body.serviceDeskId };
  }
  if (text(body.id) && path === '/wiki/api/v2/pages/' + encodeURIComponent(body.id) && text(body.spaceId)) {
    return { id: body.id, spaceId: body.spaceId };
  }
}

/** One cache per resolver call, used exclusively by P02. Readers, storage and
 * delivery always use the original transports. Only successful proofs survive.
 * @param {Transports} raw @param {boolean} [enabled] */
export function invocationProofs(raw, enabled = true) {
  /** @type {Map<string, ReturnType<Transport>>} */
  const memo = new Map();
  /** @param {keyof Transports} service @returns {Transport} */
  const reuse = service => async args => {
    const { context, method, path, query } = args;
    const safe = service === 'wiki' ? !query && /^\/wiki\/api\/v2\/pages\/[\w-]+$/.test(path)
      : path === '/rest/api/3/mypermissions' || path === '/rest/servicedeskapi/servicedesk' ||
        /^\/rest\/servicedeskapi\/(request\/[\w-]+|servicedesk\/[\w-]+\/queue)$/.test(path);
    if (!enabled || !safe || method !== 'GET' || args.body !== undefined) return raw[service](args);
    const key = JSON.stringify([context.actorId, context.installationId, service, path,
      Object.entries(query ?? {}).sort(([a], [b]) => a.localeCompare(b))]);
    let pending = memo.get(key);
    if (!pending) {
      pending = raw[service](args).then(({ status, body, retryAfter }) => ({
        status, body: status === 200 ? proof(path, body) : null,
        ...(retryAfter !== undefined && { retryAfter })
      }));
      memo.set(key, pending);
    }
    // A late response cannot refill a cleared cache or evict a newer check.
    let usable = false;
    try {
      const result = await pending;
      usable = !!result.body;
      return structuredClone(result);
    } finally {
      if (!usable && memo.get(key) === pending) memo.delete(key);
    }
  };
  return { jsm: reuse('jsm'), wiki: reuse('wiki'), clear: () => memo.clear() };
}

/** @param {Installation} installation @param {Context} context
 * @param {Input<'source'> & {affectedVersion?:string}} selection */
function metadata(installation, context, { pageId, oldVersion, affectedVersion: stated }) {
  if ('access' in installation && installation.installationId === context.installationId) {
    // Until a reviewer states the version, the comparison says that it has none.
    return { affectedVersion: stated ?? 'unspecified', variants: [] };
  }
  const matches = 'access' in installation ? [] : installation.pages.filter(p => p.pageId === pageId && p.oldVersion === oldVersion);
  if (installation.installationId !== context.installationId || matches.length !== 1 ||
      !text(matches[0].affectedVersion) || matches[0].affectedVersion === 'unspecified') {
    throw new Error('No reviewed comparison');
  }
  const { affectedVersion, variants } = matches[0];
  return { affectedVersion, variants };
}

/** v1 only names a request. Require separate, exact server-side approval for
 * one reporter and no participants. Missing or incomplete proof is a veto.
 * @param {Transport} jsm @param {Parameters<Sender['approve']>[0]} args
 * @param {ReviewedReply|undefined} reply @param {Runtime} runtime */
async function audience(jsm, { context, command, view }, reply, runtime) {
  const finding = view.findings.find(f => f.id === command.findingId);
  if (!reply || !finding || !text(reply.reporter) || !text(reply.issueId) || reply.recipientsReviewed !== true ||
      !utc(reply.expiresAt) || !(Date.parse(reply.expiresAt) > Date.parse(runtime.now())) || reply.actorId !== context.actorId ||
      reply.requestKey !== finding.targetId || reply.message !== finding.draft ||
      reply.recallId !== command.recallId || reply.revision !== command.revision ||
      reply.findingId !== command.findingId || reply.evidenceRevision !== command.evidenceRevision ||
      reply.draftId !== command.draftId) return false;
  const path = paths.request(reply.requestKey);
  try {
    const request = await jsm({ context, method: 'GET', path });
    const { body } = request;
    if (request.status !== 200 || !record(body) || body.issueKey !== reply.requestKey ||
        body.issueId !== reply.issueId || reporterOf(body) !== reply.reporter) return false;
    const participants = await jsm({ context, method: 'GET', path: path + '/participant' });
    return participants.status === 200 && record(participants.body) && participants.body.isLastPage === true &&
      participants.body.start === 0 && participants.body.size === 0 &&
      Array.isArray(participants.body.values) && !participants.body.values.length && statusOf(body);
  } catch {
    return false;
  }
}

/** People see page links, not numeric space IDs. Look up the space of the first selected copy as
 * the current user. P02 still requires every copy to be readable and in that one space.
 * @param {Transport} wiki @param {Context} context @param {Input<'start'>} command */
async function withSpace(wiki, context, command) {
  const { scope } = command;
  if (command.source.mode !== 'page' || scope.spaceId || !scope.pageIds.length) return command;
  const path = '/wiki/api/v2/pages/' + encodeURIComponent(scope.pageIds[0]);
  const { status, body } = await wiki({ context, method: 'GET', path });
  const page = status === 200 ? proof(path, body) : undefined;
  if (!page || !('spaceId' in page) || !text(page.spaceId)) return command;
  return { ...command, scope: { ...scope, spaceId: page.spaceId } };
}

/** @param {Platform} platform @param {Installation} installation @param {Context} context
 * @param {Method} method @param {unknown} command */
function compose(platform, installation, context, method, command) {
  const { modes } = installation;
  const reply = 'reply' in installation ? installation.reply : undefined;
  const runtime = platform.runtime ?? { now: () => new Date().toISOString(), newId: randomUUID };
  const raw = forgePorts(platform, context);
  const proofs = invocationProofs(raw, platform.cacheReads);
  const auth = createAuth({ ...proofs, ...modes });
  const { thread, publicReply } = createJsm({ jsm: raw.jsm, ...modes });
  const reader = { thread, ...createConfluence({ wiki: raw.wiki }) };
  const journal = createStore({ storage: raw.storage, ...runtime });

  /** @param {Recall} recall */
  async function allowed(recall) {
    proofs.clear();
    return authorize(deps, context, recall);
  }

  // P03 may replay a long journal before it calls create. Check access at
  // the actual conditional write, including when a start slot collides.
  /** @template T @param {Recall} recall @param {(store:Store)=>Promise<T>} write */
  async function guardedWrite(recall, write) {
    /** @type {Extract<Reply<'Auth.canReview'>, {ok:false}>|undefined} */
    let denied;
    const guarded = createStore({ ...runtime, storage: {
      get: raw.storage.get,
      async create(key, value) {
        const access = await allowed(recall);
        if (!access.ok) {
          denied = access;
          throw new Error('Write withheld');
        }
        return raw.storage.create(key, value);
      }
    } });
    try {
      const result = await write(guarded);
      return denied ?? result;
    } finally {
      proofs.clear();
    }
  }

  /** @type {Store} */
  const store = {
    async load(args) {
      const result = await journal.load(args);
      const source = result.ok && result.data?.recall.source;
      if (method === 'approve' && source && source.mode === 'page') {
        try {
          const current = metadata(installation, context, source);
          if (!isDeepStrictEqual(current, { affectedVersion: source.affectedVersion, variants: source.variants })) {
            return { ok: false, error: { code: 'DENIED' } };
          }
        } catch {
          return { ok: false, error: { code: 'DENIED' } };
        }
      }
      return result;
    },
    commit: entry => guardedWrite(entry.view.recall, authorized => authorized.commit(entry)),
    // Only Sender gets a claim capability, scoped to its approved recall.
    claim: async () => ({ ok: false, error: { code: 'DENIED' } })
  };
  /** @type {Dependencies} */
  const deps = { ...runtime, ...modes, auth, reader, store, matcher: { classify } };

  /** @type {Sender} */
  const sender = {
    async approve(args) {
      // Claims and posting need operator-confirmed capabilities, which the standard profile never has.
      if ('access' in installation) return { ok: false, error: { code: 'BLOCKED' } };
      const { recall } = args.view;
      const workflow = await audience(raw.jsm, args, reply, runtime);
      if (!workflow || workflow === 'unknown' || (modes.deliveryMode === 'open-only' && workflow !== 'open')) {
        return { ok: false, error: { code: 'BLOCKED' } };
      }
      return createSender({
        ...deps,
        store: {
          ...store,
          // guardedWrite clears proofs before B04's post-reservation recheck.
          claim: entry => guardedWrite(recall, authorized => authorized.claim(entry))
        },
        writer: {
          async publicReply(entry) {
            // B04's last revision load can replay many KVS records. Recheck
            // the selection and exact audience after that wait, then compare
            // the full thread again in case a correction arrived meanwhile.
            const access = await allowed(recall);
            if (!access.ok) return access;
            if (!reply || entry.requestKey !== reply.requestKey ||
                workflow !== await audience(raw.jsm, args, reply, runtime)) {
              return { ok: false, error: { code: 'BLOCKED' } };
            }
            const pin = await checkPin(reader, context, recall.source);
            const current = await readThread(reader, context, recall.scope, entry.requestKey);
            const seen = args.view.evidence.filter(item => item.targetId === entry.requestKey);
            if (!pin.ok || !current.ok || current.data.status !== workflow ||
                !isDeepStrictEqual(current.data.evidence, seen) ||
                !(Date.parse(reply.expiresAt) > Date.parse(runtime.now()))) {
              return { ok: false, error: { code: 'BLOCKED' } };
            }
            return publicReply(entry).finally(proofs.clear);
          }
        }
      }).approve(args);
    }
  };
  // On start, the reviewer's stated version is the one to confirm. A missing one stays refused.
  const stated = method === 'start' && inputs.start(command) ? command.source.affectedVersion : undefined;
  const operations = withPageMetadata((identity, selection) => {
    if (stated === 'unspecified') throw new Error('No stated version');
    return metadata(installation, identity, { ...selection, ...(stated && { affectedVersion: stated }) });
  })({
    ...deps, sender, scanner: createScanner(deps)
  });
  // P02 performs the last disclosure check after Operations returns. Never
  // answer that check from an earlier phase, even for a read-only invocation.
  /** @template T,R @param {(input:T)=>Promise<R>} operation */
  const guard = operation => (/** @type {T} */ input) => operation(input).finally(proofs.clear);
  return createHandlers({ auth, operations: {
    source: guard(operations.source), start: guard(operations.start), get: guard(operations.get),
    scan: guard(operations.scan), decide: guard(operations.decide), approve: guard(operations.approve),
    close: guard(operations.close)
  } });
}

// The native bridge optionally wraps a v1 command. Only successful bootstrap
// reads return presentation modes. The approval echo can only veto a stale tab.
const bootstrap = shape({ command: shape({ latest: oneOf(true) }) });
const approval = shape({ command: inputs.approve, expectedDelivery: delivery });

/** @param {Platform} platform */
export function createHandler(platform) {
  /** @type {Record<string, import('@forge/resolver').ResolverFunction<unknown>>} */
  const bindings = {};
  for (const method of /** @type {const} */ ([...methods, 'discover'])) {
    bindings[method] = async ({ context, payload }) => {
      const initial = method === 'get' && bootstrap(payload);
      const review = method === 'approve' && approval(payload);
      const command = initial || review ? payload.command : payload;
      if (method !== 'discover' && !inputs[method](command)) return fail('INVALID');
      const identity = { actorId: context.accountId, installationId: context.installation?.ari?.installationId };
      if (!hasIdentity(identity)) return fail('DENIED');
      const installation = platform.installation(identity.installationId);
      if (!isInstallation(installation) || installation.installationId !== identity.installationId) return fail('BLOCKED');
      const { modes } = installation;
      if (method === 'discover') {
        const raw = forgePorts(platform, identity);
        return discover({ context: identity, payload, modes, raw, proofs: invocationProofs(raw, platform.cacheReads) });
      }
      if (review && payload.expectedDelivery !== modes.deliveryMode) return fail('STALE');
      const selected = method === 'start' && inputs.start(command) && modes.sourceMode === 'page'
        ? await withSpace(forgePorts(platform, identity).wiki, identity, command) : command;
      const handlers = compose(platform, structuredClone(installation), identity, method, selected);
      const result = await handlers[method]({ context: identity, payload: selected });
      if (!initial || !result.ok) return result;
      return { result, sourceMode: modes.sourceMode, deliveryMode: modes.deliveryMode };
    };
  }
  const dispatch = makeResolver(bindings);
  /** @type {typeof dispatch} */
  const handle = async (event, backend) => {
    const method = event?.call?.functionKey;
    if (method !== 'discover' && !isMethod(method)) return fail('INVALID');
    try {
      return await dispatch(event, backend);
    } catch {
      return fail(method === 'approve' ? 'UNCERTAIN' : 'BLOCKED');
    }
  };
  return handle;
}

export const handler = createHandler({ api: { asUser }, kvs, installation });
