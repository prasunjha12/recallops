import { createDiscovery, maxPages } from '../discovery/index.js';
import { isSearch } from '../discovery/selection.js';
import { validTargets } from '../discovery/search.js';
import { record, text } from '../../contracts/schema.mjs';
import { createAuth, hasIdentity } from './auth.js';
import { fail } from './handlers.js';

/** @import { Args, Call, Context, Modes, Transports } from '../../contracts/ports.mjs' */
/** @import { Result } from '../../contracts/client.mjs' */
/** @import { Candidates, Status } from '../discovery/selection.js' */

/** Drain the bounded reader within one invocation. Provider cursors never cross the bridge.
 * @param {Call<'Reader.requests'> | Call<'Reader.pages'>} read @param {Args<'Reader.requests'>} input @param {number} limit
 * @returns {Promise<Result<{ids:string[], status:Status}>>} */
async function collect(read, input, limit) {
  const ids = [];
  let next = input;
  for (let page = 0; page < maxPages; page++) {
    const batch = await read(next);
    if (!batch.ok) {
      if (batch.error.code === 'RETRY') return batch;
      return { ok: true, data: { ids, status: 'partial' } };
    }
    ids.push(...batch.data.ids);
    if (batch.data.complete) return { ok: true, data: { ids, status: 'done' } };
    if (ids.length === limit) return { ok: true, data: { ids, status: 'limit' } };
    if (!batch.data.nextCursor) break;
    next = { ...input, cursor: batch.data.nextCursor };
  }
  return { ok: true, data: { ids, status: 'partial' } };
}

/** @param {{context:Context, payload:unknown, modes:Modes, raw:Transports,
 * proofs:Transports & {clear:()=>void}}} args
 * @returns {Promise<Result<Candidates>>} */
export async function discover({ context, payload, modes, raw, proofs }) {
  if (!hasIdentity(context)) return fail('DENIED');
  if (!isSearch(payload)) return fail('INVALID');
  const { scope, sourcePageId } = structuredClone(payload);
  if (sourcePageId && modes.sourceMode !== 'page') return fail('BLOCKED');
  const auth = createAuth({ ...proofs, ...modes });
  const project = await auth.canReview({ context, scope });
  if (!project.ok) return project;

  if (sourcePageId) {
    const path = '/wiki/api/v2/pages/' + sourcePageId;
    const { status, body, retryAfter } = await proofs.wiki({ context, method: 'GET', path });
    if (status === 429) return { ok: false, error: { code: 'RETRY', retryAfter: retryAfter ?? 1 } };
    if (status !== 200 || !record(body) || body.id !== sourcePageId || !text(body.spaceId)) return fail('DENIED');
    scope.spaceId ??= body.spaceId;
    if (!validTargets(scope)) return fail('PARTIAL');
  }

  const reader = createDiscovery({ jsm: raw.jsm, wiki: raw.wiki, sourcePageId });
  const [requests, pages] = await Promise.all([
    collect(reader.requests, { context, scope }, 10),
    collect(reader.pages, { context, scope }, 5)
  ]);
  if (!requests.ok) return requests;
  if (!pages.ok) return pages;
  scope.requestKeys = requests.data.ids;
  scope.pageIds = pages.data.ids;
  if (!validTargets(scope) || scope.pageIds.some(id => !/^[\w-]+$/.test(id))) return fail('PARTIAL');

  // A Jira issue need not be a JSM request. Prove desk membership and page
  // access again before returning any IDs, using only this invocation's cache.
  proofs.clear();
  const current = await auth.canReview({ context, scope });
  if (!current.ok) return current;
  if (sourcePageId) {
    const access = await auth.canReview({ context, targetId: sourcePageId });
    if (!access.ok) return access;
  }
  const ids = [...scope.requestKeys, ...scope.pageIds];
  const checks = await Promise.all(ids.map(targetId => auth.canReview({ context, scope, targetId })));
  const retry = checks.find(check => !check.ok && check.error.code === 'RETRY');
  if (retry && !retry.ok) return retry;
  const allowed = new Set(ids.filter((_, i) => checks[i].ok));
  for (const group of [requests.data, pages.data]) {
    if (group.status === 'done' && group.ids.some(id => !allowed.has(id))) group.status = 'partial';
  }
  scope.requestKeys = scope.requestKeys.filter(id => allowed.has(id));
  scope.pageIds = scope.pageIds.filter(id => allowed.has(id));
  return { ok: true, data: { scope, requests: requests.data.status, pages: pages.data.status } };
}
