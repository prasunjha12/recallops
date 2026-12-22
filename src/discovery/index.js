import { randomUUID } from 'node:crypto';
import { ports } from '../../contracts/ports.mjs';
import { count, record } from '../../contracts/schema.mjs';
import { jiraBatch, search, validTargets, wikiBatch } from './search.js';

/** @import { Args, Factories, Reply, PortError, Transport } from '../../contracts/ports.mjs' */
/** @import { Kind, Candidate } from './search.js' */
/** @typedef {Args<'Reader.requests'>} Input */
/** @typedef {Reply<'Reader.requests'>} Result */
/** @typedef {{seen:Candidate[], tokens:string[], waitUntil:number, capped:boolean}} Progress */
/** @typedef {{selection:string, progress:Progress, expires:number}} Checkpoint */

export const maxPages = 20;
const maxCheckpoints = 128;
const lifetime = 15 * 60 * 1000;

/** @param {PortError<'Reader.requests'>} code @param {unknown} [delay] @returns {Result} */
function fail(code, delay) {
  return { ok: false, error: count(delay) ? { code, retryAfter: delay } : { code } };
}

/** @param {Kind} kind @param {Input} input */
function identity(kind, { context, scope }) {
  return JSON.stringify([kind, context.installationId, context.actorId, scope.projectKey,
    scope.requestKeys, scope.spaceId, scope.pageIds, scope.from, scope.to]);
}

/**
 * Keep provider tokens and seen IDs on the server. A lost or expired handle
 * requires a fresh discovery pass. It can never certify an incomplete scan.
 * Exclude the original before counting the five copies.
 * @param {import('../../contracts/ports.mjs').Transports & {sourcePageId?:string}} transports
 * @returns {ReturnType<Factories['createDiscovery']>}
 */
export function createDiscovery({ jsm, wiki, sourcePageId }) {
  /** @type {Map<string, Checkpoint>} */
  const checkpoints = new Map();

  /** @param {string} selection @param {Progress} progress */
  function save(selection, progress) {
    const now = Date.now();
    for (const [id, entry] of checkpoints) {
      if (entry.expires <= now || checkpoints.size >= maxCheckpoints) checkpoints.delete(id);
      else break;
    }
    const id = randomUUID();
    checkpoints.set(id, { selection, progress, expires: now + lifetime });
    return id;
  }

  /** @param {Kind} kind @param {Transport} transport @param {Input} args @returns {Promise<Result>} */
  async function read(kind, transport, args) {
    const schema = kind === 'requests' ? ports['Reader.requests'] : ports['Reader.pages'];
    if (!schema.input(args) || !validTargets(args.scope)) return fail('INVALID');
    const { context, scope, cursor } = structuredClone(args);
    if (context.actorId === 'unidentified') return fail('DENIED');
    const explicit = kind === 'requests' ? scope.requestKeys : scope.pageIds;
    // An explicit selection on either side never expands the other side.
    if (scope.requestKeys.length || scope.pageIds.length || (kind === 'pages' && !scope.spaceId)) {
      if (cursor) return fail('INVALID');
      return { ok: true, data: { ids: [...explicit], complete: true } };
    }
    if (typeof transport !== 'function') return fail('BLOCKED');

    const selection = identity(kind, args);
    /** @type {Progress} */
    let progress = { seen: [], tokens: [], waitUntil: 0, capped: false };
    if (cursor) {
      const entry = checkpoints.get(cursor);
      if (!entry || entry.selection !== selection || entry.expires <= Date.now()) return fail('INVALID');
      progress = entry.progress;
      if (progress.capped) return fail('PARTIAL');
    }
    // Replaying the previous cursor or starting this same search again must
    // not bypass a provider's retry delay.
    const now = Date.now();
    for (const entry of checkpoints.values()) {
      const remaining = entry.progress.waitUntil - now;
      if (remaining > 0 && entry.expires > now && entry.selection === selection) {
        return fail('RETRY', Math.ceil(remaining / 1000));
      }
    }

    const { path, query } = search(kind, scope, progress.tokens.at(-1));
    let response;
    try {
      response = await transport({ context, method: 'GET', path, query });
    } catch {
      return fail('RETRY');
    }
    if (!record(response) || !count(response.status)) return fail('PARTIAL');
    const { status, body, retryAfter } = response;
    if (status === 401 || status === 403 || status === 404) return fail('DENIED');
    if (status === 424) return fail('BLOCKED');
    if (status === 429) {
      // v1 permits a cursor only on a success envelope. Preserve this exact
      // page and enforce the server delay on any explicit attempt to resume.
      const waitUntil = Date.now() + 1000 * (count(retryAfter) ? retryAfter : 1);
      const nextCursor = save(selection, { ...progress, waitUntil });
      return { ok: true, data: { ids: [], complete: false, nextCursor } };
    }
    if (status >= 500 && status < 600) return fail('RETRY', retryAfter);
    if (status !== 200 || !record(body)) return fail('PARTIAL');
    const batch = kind === 'requests' ? jiraBatch(body, scope) : wikiBatch(body, scope, path);
    if (!batch || (batch.next && progress.tokens.includes(batch.next))) return fail('PARTIAL');

    const limit = kind === 'requests' ? 10 : 5;
    const seen = [...progress.seen];
    const ids = [];
    let capped = false;
    for (const item of batch.items) {
      if (kind === 'pages' && item.id === sourcePageId) continue;
      const prior = seen.find(row => row.id === item.id || row.key === item.key);
      if (prior) {
        if (prior.id !== item.id || prior.key !== item.key) return fail('PARTIAL');
        continue;
      }
      if (seen.length === limit) {
        capped = true;
        break;
      }
      seen.push(item);
      ids.push(item.key);
    }

    if (!batch.next && !capped) return { ok: true, data: { ids, complete: true } };
    const tokens = batch.next ? [...progress.tokens, batch.next] : progress.tokens;
    // A cap is a gap requiring a narrower selection. Resuming cannot reset
    // the total or turn the same truncated selection into complete coverage.
    capped ||= seen.length === limit || tokens.length >= maxPages;
    const nextCursor = save(selection, { seen, tokens, waitUntil: 0, capped });
    return { ok: true, data: { ids, complete: false, nextCursor } };
  }

  return {
    requests: args => read('requests', jsm, args),
    pages: args => read('pages', wiki, args)
  };
}
