import { correctionText } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import {
  MAX_PAGES, PAGE_LIMIT, commentPage, listsAccount, paths, permalinkOf, readError, reporterOf,
  requestLinkOf, statusOf
} from './mapping.js';

/** @typedef {import('../../contracts/ports.mjs').Transport} Transport */
/** @typedef {import('../../contracts/ports.mjs').Modes} Modes */
/** @typedef {import('../../contracts/ports.mjs').Context} Context */
/** @typedef {import('../../contracts/model.mjs').Evidence} Evidence */
/** @typedef {import('./mapping.js').RawComment} RawComment */
/** @typedef {'INVALID'|'DENIED'|'PARTIAL'|'BLOCKED'|'RETRY'|'UNCERTAIN'} Code */

/**
 * @template {Code} C
 * @param {C} code @param {number} [retryAfter]
 * @returns {{ok:false, error:{code:C, retryAfter?:number}}}
 */
function fail(code, retryAfter) {
  const valid = typeof retryAfter === 'number' && Number.isSafeInteger(retryAfter) && retryAfter >= 0;
  return { ok: false, error: valid ? { code, retryAfter } : { code } };
}
/** @template T @param {T} data */
const ok = data => ({ ok: /** @type {true} */ (true), data });

/**
 * B01 · JSM evidence reader and public reply writer over an injected user-context transport.
 * The composition root must hand `thread` to the Reader and `publicReply` only to the Sender.
 * The reader half can only issue GET requests; it never sees the POST capability.
 * @param {Parameters<import('../../contracts/ports.mjs').Factories['createJsm']>[0] &
 *   {canPost?:() => Promise<boolean>}} options
 */
export function createJsm({ jsm, deliveryMode, authorMode, canPost }) {
  if (typeof jsm !== 'function') throw new TypeError('createJsm requires an injected transport');
  /** @type {(context:Context, path:string, query?:Record<string,string>) => Promise<import('../../contracts/ports.mjs').Response>} */
  const get = (context, path, query) => jsm({ context, method: 'GET', path, ...(query && { query }) });
  const thread = readThread(get, authorMode);
  const publicReply = writeReply(jsm, deliveryMode, canPost);
  return Object.freeze({ thread, publicReply });
}

/**
 * @param {(context:Context, path:string, query?:Record<string,string>) => Promise<import('../../contracts/ports.mjs').Response>} get
 * @param {Modes['authorMode']} authorMode
 * @returns {import('../../contracts/ports.mjs').Call<'Reader.thread'>}
 */
function readThread(get, authorMode) {
  const schema = ports['Reader.thread'];
  return async args => {
    if (!schema.input(args)) return fail('INVALID');
    const { context, scope, requestKey } = args;
    if (!scope.requestKeys.includes(requestKey) || !requestKey.startsWith(scope.projectKey + '-')) {
      return fail('DENIED');
    }
    try {
      const request = await get(context, paths.request(requestKey));
      const requestFailure = readError(request.status);
      if (requestFailure) return fail(requestFailure, request.retryAfter);
      const link = requestLinkOf(request.body);
      if (!link) return fail('PARTIAL');
      const status = statusOf(request.body);
      const reporter = reporterOf(request.body);

      /** @type {RawComment[]} */
      const raw = [];
      let complete = false;
      for (let page = 0; page < MAX_PAGES; page++) {
        const response = await get(context, paths.comments(requestKey), {
          public: 'true', internal: 'true', start: String(raw.length), limit: String(PAGE_LIMIT)
        });
        const failure = readError(response.status);
        if (failure) return fail(failure, response.retryAfter);
        const parsed = commentPage(response.body);
        if (!parsed) return fail('PARTIAL');
        raw.push(...parsed.comments);
        if (parsed.last) { complete = true; break; }
        if (!parsed.comments.length) return fail('PARTIAL'); // A page that does not advance never completes.
      }
      if (!complete) return fail('PARTIAL');
      if (new Set(raw.map(c => c.id)).size !== raw.length) return fail('PARTIAL');

      const roles = await resolveRoles(get, context, scope.projectKey, raw, reporter, authorMode);
      /** @type {Evidence[]} */
      const evidence = [];
      for (const comment of raw) {
        if (!comment.at) return fail('PARTIAL');
        const base = {
          targetId: requestKey, evidenceId: `${requestKey}:${comment.id}`, kind: /** @type {const} */ ('comment'),
          authorRole: roles.get(comment.authorId ?? '') ?? /** @type {const} */ ('unknown'),
          at: comment.at, permalink: permalinkOf(link, comment.id)
        };
        // Private and unknown-visibility bodies are discarded here and never leave the adapter.
        evidence.push(comment.visibility === 'public'
          ? { ...base, visibility: 'public', ...(comment.text && { excerpt: comment.text }) }
          : { ...base, visibility: comment.visibility });
      }
      evidence.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      const result = ok({ requestKey, status, evidence, complete: true });
      return schema.result(result) ? result : fail('PARTIAL');
    } catch {
      return fail('RETRY'); // Reads are idempotent; the caller decides whether to try again.
    }
  };
}

/**
 * Roles are agent only when independently verified. That proof comes first, because an agent can
 * also be the reporter of a request. Without it the reporter is a customer and others stay unknown.
 * @param {(context:Context, path:string, query?:Record<string,string>) => Promise<import('../../contracts/ports.mjs').Response>} get
 * @param {Context} context @param {string} projectKey @param {RawComment[]} comments
 * @param {string | null} reporter @param {Modes['authorMode']} authorMode
 * @returns {Promise<Map<string, 'agent' | 'customer'>>}
 */
async function resolveRoles(get, context, projectKey, comments, reporter, authorMode) {
  /** @type {Map<string, 'agent' | 'customer'>} */
  const roles = new Map();
  const authors = [...new Set(comments.map(c => c.authorId).filter(id => id !== null))];
  for (const id of authors) {
    if (id === reporter) roles.set(id, 'customer');
    if (authorMode === 'self') {
      if (id === context.actorId) roles.set(id, 'agent');
      continue;
    }
    try {
      const check = await get(context, paths.agentCheck,
        { permissions: 'SERVICEDESK_AGENT', projectKey, accountId: id, maxResults: '1' });
      if (check.status >= 200 && check.status < 300 && listsAccount(check.body, id)) roles.set(id, 'agent');
    } catch {
      // Unverifiable: never an agent, so the finding stays under review.
    }
  }
  return roles;
}

/**
 * Posts exactly once per call. Never retries, never reads or echoes private content.
 * @param {Transport} jsm @param {Modes['deliveryMode']} deliveryMode
 * @param {() => Promise<boolean>} [canPost]
 * @returns {import('../../contracts/ports.mjs').Call<'Writer.publicReply'>}
 */
function writeReply(jsm, deliveryMode, canPost) {
  const schema = ports['Writer.publicReply'];
  return async args => {
    if (!schema.input(args)) return fail('INVALID');
    if (deliveryMode !== 'approved' && deliveryMode !== 'open-only') return fail('BLOCKED'); // Manual makes zero app posts.
    const { context, requestKey, replacement } = args;
    if (deliveryMode === 'open-only') {
      // Checked here as well as in the Sender. Nothing has been sent, so every doubt is a definite refusal.
      try {
        const request = await jsm({ context, method: 'GET', path: paths.request(requestKey) });
        if (readError(request.status) || statusOf(request.body) !== 'open') return fail('BLOCKED');
      } catch {
        return fail('BLOCKED');
      }
    }
    // The native delivery guard runs after the final open-only lookup.
    if (canPost !== undefined) {
      try {
        if (await canPost() !== true) return fail('BLOCKED');
      } catch {
        return fail('BLOCKED');
      }
    }
    const message = correctionText({ replacement });
    /** @type {import('../../contracts/ports.mjs').Response} */
    let response;
    try {
      response = await jsm({ context, method: 'POST', path: paths.comments(requestKey),
        body: { body: message, public: true } });
    } catch {
      return fail('UNCERTAIN'); // The platform may have accepted it; never resend blindly.
    }
    const { status, body } = response;
    if (status === 401 || status === 403 || status === 404) return fail('DENIED');
    if (status === 400) return fail('INVALID');
    if (status === 429) return fail('RETRY', response.retryAfter); // Rejected before acceptance.
    if (status === 409 || status === 422) return fail('BLOCKED');
    if (status < 200 || status >= 300) return fail('UNCERTAIN');
    const record = typeof body === 'object' && body !== null ? /** @type {Record<string, unknown>} */ (body) : {};
    const commentId = typeof record.id === 'number' && Number.isSafeInteger(record.id) && record.id > 0 ? String(record.id)
      : typeof record.id === 'string' && record.id.trim() ? record.id : null;
    // Success requires proof of a public comment with an ID. Anything less is uncertain.
    if (record.public !== true || !commentId || ('body' in record && record.body !== message)) return fail('UNCERTAIN');
    const result = ok({ public: /** @type {true} */ (true), commentId });
    return schema.result(result) ? result : fail('UNCERTAIN');
  };
}
