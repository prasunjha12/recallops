// JSM Cloud REST mapping for B01. Paths and fields are unverified until P01 proves them live.
// Everything here is pure: no transport, no logging, no platform bodies retained.

/** Comments per page requested from the service desk API. */
export const PAGE_LIMIT = 50;
/** Hard stop for runaway pagination. Reaching it is reported as PARTIAL, never as complete. */
export const MAX_PAGES = 40;

/** @param {string} key */
const enc = key => encodeURIComponent(key);

export const paths = Object.freeze({
  /** GET · request status, reporter and links. */
  request: (/** @type {string} */ key) => `/rest/servicedeskapi/request/${enc(key)}`,
  /** GET (paged) and POST · request comments. */
  comments: (/** @type {string} */ key) => `/rest/servicedeskapi/request/${enc(key)}/comment`,
  /** GET · users holding the agent permission in a project (verified author mode only). */
  agentCheck: '/rest/api/3/user/permission/search'
});

/** @param {unknown} value @returns {value is Record<string, unknown>} */
export function isRecord(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** @param {unknown} value */
function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

/** Map a transport status to a read error code, or null for success.
 * @param {number} status @returns {'DENIED'|'RETRY'|'INVALID'|'PARTIAL'|null} */
export function readError(status) {
  if (status >= 200 && status < 300) return null;
  if (status === 401 || status === 403 || status === 404) return 'DENIED';
  if (status === 429 || status >= 500) return 'RETRY';
  if (status === 400) return 'INVALID';
  return 'PARTIAL';
}

/** Normalize a platform timestamp to the contract's UTC form without shifting the instant.
 * Accepts the service desk `created` object ({iso8601 | epochMillis}) or a plain ISO string.
 * @param {unknown} created @returns {string | null} */
export function utcOf(created) {
  /** @type {number} */
  let time = NaN;
  if (isRecord(created)) {
    if (typeof created.epochMillis === 'number') time = created.epochMillis;
    else if (typeof created.iso8601 === 'string') time = Date.parse(fixOffset(created.iso8601));
  } else if (typeof created === 'string') {
    time = Date.parse(fixOffset(created));
  }
  if (!Number.isFinite(time)) return null;
  const iso = new Date(time).toISOString();
  return iso.endsWith('.000Z') ? iso.slice(0, 19) + 'Z' : iso;
}

/** Jira emits offsets like +0000; Date.parse needs +00:00. @param {string} value */
function fixOffset(value) {
  return value.replace(/([+-]\d\d)(\d\d)$/, '$1:$2');
}

/** @param {unknown} body @returns {'open' | 'closed' | 'unknown'} */
export function statusOf(body) {
  const current = isRecord(body) && isRecord(body.currentStatus) ? body.currentStatus : null;
  const category = current && typeof current.statusCategory === 'string' ? current.statusCategory : '';
  if (category === 'DONE') return 'closed';
  if (category === 'NEW' || category === 'INDETERMINATE') return 'open';
  return 'unknown';
}

/** @param {unknown} body */
export function reporterOf(body) {
  return isRecord(body) && isRecord(body.reporter) ? nonEmpty(body.reporter.accountId) : null;
}

/** HTTPS link for agents, falling back to the portal link. @param {unknown} body */
export function requestLinkOf(body) {
  const links = isRecord(body) && isRecord(body._links) ? body._links : null;
  for (const name of ['agent', 'web']) {
    const url = links && nonEmpty(links[name]);
    if (url && URL.canParse(url) && new URL(url).protocol === 'https:') return url;
  }
  return null;
}

/** @param {string} link @param {string} commentId */
export function permalinkOf(link, commentId) {
  const url = new URL(link);
  url.searchParams.set('focusedCommentId', commentId);
  return url.toString();
}

/**
 * One raw comment page reduced to what the adapter may keep. Bodies are copied only for
 * comments whose public flag is exactly true; everything else keeps no text at all.
 * @param {unknown} body
 * @returns {{comments: RawComment[], last: boolean} | null}
 */
export function commentPage(body) {
  if (!isRecord(body) || !Array.isArray(body.values) || typeof body.isLastPage !== 'boolean') return null;
  /** @type {RawComment[]} */
  const comments = [];
  for (const value of body.values) {
    if (!isRecord(value)) return null;
    const id = typeof value.id === 'number' ? String(value.id) : nonEmpty(value.id);
    if (!id) return null;
    const visibility = value.public === true ? 'public' : value.public === false ? 'internal' : 'unknown';
    comments.push({
      id, visibility,
      authorId: isRecord(value.author) ? nonEmpty(value.author.accountId) : null,
      at: utcOf(value.created),
      ...(visibility === 'public' && { text: nonEmpty(typeof value.body === 'string' ? value.body.trim() : null) })
    });
  }
  return { comments, last: body.isLastPage };
}

/** @param {unknown} body @param {string} accountId */
export function listsAccount(body, accountId) {
  return Array.isArray(body) && body.some(user => isRecord(user) && user.accountId === accountId);
}

/**
 * @typedef {object} RawComment
 * @property {string} id
 * @property {'public' | 'internal' | 'unknown'} visibility
 * @property {string | null} authorId
 * @property {string | null} at
 * @property {string | null} [text] Present only for public comments.
 */
