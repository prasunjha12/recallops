import { ports } from '../../contracts/ports.mjs';
import { count, record, text } from '../../contracts/schema.mjs';

/** @typedef {import('../../contracts/ports.mjs').Auth} Auth */
/** @typedef {import('../../contracts/ports.mjs').Context} Context */
/** @typedef {import('../../contracts/ports.mjs').Transport} Transport */
/** @typedef {import('../../contracts/ports.mjs').Reply<'Auth.canReview'>} ReviewResult */
/** @typedef {Extract<ReviewResult, {ok:false}>} ReviewFailure */
/** @typedef {{id:string, projectKey:string}} Desk */

const deskPath = '/rest/servicedeskapi/servicedesk';
const denied = /** @type {const} */ ({ ok: false, error: { code: 'DENIED' } });
const allowed = /** @type {const} */ ({ ok: true, data: true });

/** @param {unknown} value @returns {value is Context} */
export function hasIdentity(value) {
  return ports['Auth.canReview'].input({ context: value }) &&
    /** @type {Context} */ (value).actorId !== 'unidentified';
}

/** @param {string} id */
function segment(id) {
  // URL parsers normalize even percent-encoded dot segments.
  if (id === '.' || id === '..') throw new Error('Invalid path segment');
  return encodeURIComponent(id);
}

/**
 * Permission transports must execute as the current actor in this installation.
 * Require endpoint-specific proof and keep raw response bodies server-side.
 * @param {Transport} transport
 * @param {Context} context
 * @param {string} path
 * @param {Record<string,string>} [query]
 * @returns {Promise<{ok:true,data:Record<string,unknown>} | ReviewFailure>}
 */
async function readProof(transport, context, path, query) {
  const { status, body, retryAfter } = await transport({
    context, method: 'GET', path, ...(query && { query })
  });
  if (status === 200 && record(body)) return { ok: true, data: body };
  if (status === 429 || (status >= 500 && status <= 599)) {
    return { ok: false, error: { code: 'RETRY', ...(count(retryAfter) && { retryAfter }) } };
  }
  return denied;
}

/**
 * Get queues is documented as agent-only. An accessible desk listing or a
 * successful customer request read alone proves neither agent nor staff role.
 * @param {Transport} jsm
 * @param {Context} context
 * @param {Desk} desk
 * @returns {Promise<ReviewResult>}
 */
async function checkDesk(jsm, context, desk) {
  const queues = await readProof(jsm, context, `${deskPath}/${segment(desk.id)}/queue`, { limit: '1' });
  if (!queues.ok) return queues;
  if (!Array.isArray(queues.data.values)) return denied;

  const browse = await readProof(jsm, context, '/rest/api/3/mypermissions', {
    projectKey: desk.projectKey, permissions: 'BROWSE_PROJECTS'
  });
  if (!browse.ok) return browse;
  const { permissions } = browse.data;
  const permission = record(permissions) && permissions.BROWSE_PROJECTS;
  return record(permission) && permission.key === 'BROWSE_PROJECTS' &&
    permission.havePermission === true ? allowed : denied;
}

/**
 * Source and latest lookups have no project until Operations resolve one.
 * Require positive agent proof in at least one accessible desk for those calls.
 * @param {Transport} jsm
 * @param {Context} context
 * @param {string} [projectKey]
 * @returns {Promise<{ok:true,data:Desk} | ReviewFailure>}
 */
async function findAgentDesk(jsm, context, projectKey) {
  const seen = new Set();
  const limit = 25;
  let start = 0;
  /** @type {ReviewFailure} */
  let failure = denied;
  // Bound permission work per invocation. Exhaustion with no proof fails closed.
  for (let page = 0; page < 4; page++) {
    const listing = await readProof(jsm, context, deskPath, { start: String(start), limit: String(limit) });
    if (!listing.ok) return listing;
    const { values, isLastPage } = listing.data;
    if (!Array.isArray(values) || values.length > limit || typeof isLastPage !== 'boolean') return denied;

    for (const value of values) {
      if (!record(value) || !text(value.id) || !text(value.projectKey) || seen.has(value.id) ||
          (projectKey !== undefined && value.projectKey !== projectKey)) continue;
      const desk = { id: value.id, projectKey: value.projectKey };
      seen.add(desk.id);
      const proof = await checkDesk(jsm, context, desk);
      if (proof.ok) return { ok: true, data: desk };
      if (projectKey !== undefined) return proof;
      if (proof.error.code === 'RETRY') failure = proof;
    }
    if (isLastPage || !values.length) break;
    start += values.length;
  }
  return failure;
}

/**
 * @param {Transport} wiki
 * @param {Context} context
 * @param {string} pageId
 * @param {string} [spaceId]
 * @returns {Promise<ReviewResult>}
 */
async function checkPage(wiki, context, pageId, spaceId) {
  const reply = await readProof(wiki, context, `/wiki/api/v2/pages/${segment(pageId)}`);
  if (!reply.ok) return reply;
  return reply.data.id === pageId && text(reply.data.spaceId) &&
    (spaceId === undefined || reply.data.spaceId === spaceId) ? allowed : denied;
}

/** @type {import('../../contracts/ports.mjs').Factories['createAuth']} */
export function createAuth({ jsm, wiki, sourceMode }) {
  /** @type {Auth['canReview']} */
  async function canReview(args) {
    if (!hasIdentity(args?.context)) return denied;
    if (!ports['Auth.canReview'].input(args)) return { ok: false, error: { code: 'INVALID' } };

    const { context, scope, ownerId, targetId } = args;
    if (ownerId !== undefined && ownerId !== context.actorId) return denied;
    const request = targetId !== undefined && scope?.requestKeys.includes(targetId);
    const copy = targetId !== undefined && scope?.pageIds.includes(targetId);
    if (targetId !== undefined && scope && (Boolean(request) === Boolean(copy))) return denied;
    if (targetId !== undefined && !request && (sourceMode !== 'page' || (scope && !scope.spaceId))) return denied;

    try {
      const desk = await findAgentDesk(jsm, context, scope?.projectKey);
      if (!desk.ok) return desk;
      if (targetId === undefined) return allowed;
      if (!request) return await checkPage(wiki, context, targetId, scope?.spaceId);
      const reply = await readProof(jsm, context, `/rest/servicedeskapi/request/${segment(targetId)}`);
      if (!reply.ok) return reply;
      return reply.data.issueKey === targetId && reply.data.serviceDeskId === desk.data.id ? allowed : denied;
    } catch {
      return denied;
    }
  }

  return { canReview };
}
