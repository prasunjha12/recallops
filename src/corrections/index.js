import { isDeepStrictEqual } from 'node:util';
import { validateCommand } from '../../contracts/client.mjs';
import { isView } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { text, utc } from '../../contracts/schema.mjs';
import { inspectPages } from '../confluence/review.js';
import { recordOutcome } from './outcome.js';
import { alreadyCorrected } from './reconcile.js';

export { reconcile } from './reconcile.js';

/** @typedef {import('../../contracts/client.mjs').Code} Code */
/** @typedef {import('../../contracts/client.mjs').Failure} Failure */
/** @typedef {import('../../contracts/model.mjs').View} View */
/** @typedef {import('../../contracts/model.mjs').Finding} Finding */
/** @typedef {import('../../contracts/model.mjs').Evidence} Evidence */
/** @typedef {import('../../contracts/ports.mjs').Context} Context */
/** @typedef {import('../../contracts/ports.mjs').PortName} PortName */
/** @typedef {import('./outcome.js').Outcome} Outcome */

/** @param {Code} code @returns {Failure} */
const fail = code => ({ ok: false, error: { code } });

/**
 * Call a dependency and trust only a reply that satisfies its contract.
 * @template {PortName} K
 * @param {K} name
 * @param {() => unknown} run
 * @param {import('../../contracts/ports.mjs').PortError<K>} otherwise
 * @returns {Promise<import('../../contracts/ports.mjs').Reply<K>>}
 */
async function call(name, run, otherwise) {
  /** @type {unknown} */
  let reply;
  try {
    reply = await run();
  } catch {
    // Details of a failed dependency never leave this module.
  }
  return /** @type {import('../../contracts/ports.mjs').Reply<K>} */ (
    ports[name].result(reply) ? reply : fail(otherwise));
}

/** The stable identity that Store.claim reserves, independent of recall, actor and draft.
 * @param {View['recall']['source']} source */
function withdrawalId({ oldText, affectedVersion }) {
  return JSON.stringify([oldText, affectedVersion]
    .map(value => value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase()));
}

/** Compare what the reviewer saw. A link may change without changing the message.
 * @param {Evidence} item */
const content = ({ permalink, ...seen }) => seen;

/** Has this comment been edited, removed or reattributed since the reviewer saw it?
 * @param {View} view @param {Finding} finding @param {Evidence[]} current */
function sameEvidence(view, finding, current) {
  return finding.evidenceIds.every(id => {
    const seen = view.evidence.find(item => item.evidenceId === id);
    const now = current.find(item => item.evidenceId === id);
    return seen && now && isDeepStrictEqual(content(seen), content(now));
  });
}

/**
 * Approve one reply to one request. At most one POST per call and per withdrawal and request.
 * Every check that can fail runs before the permanent reservation, then again before the POST.
 * @type {import('../../contracts/ports.mjs').Factories['createSender']}
 */
export function createSender({ reader, store, auth, matcher, writer, now, newId, deliveryMode, sourceMode }) {
  const schema = ports['Sender.approve'];

  /** @param {Context} context @param {string} recallId */
  const load = (context, recallId) =>
    call('Store.load', () => store.load({ context, lookup: { recallId } }), 'RETRY');

  /** Current role, recall ownership and access to the request and to the source page.
   * @param {Context} context @param {View['recall']} recall @param {string} targetId */
  async function authorize(context, { ownerId, scope, source }, targetId) {
    const request = await call('Auth.canReview',
      () => auth.canReview({ context, ownerId, scope, targetId }), 'DENIED');
    if (!request.ok || source.mode === 'manual') return request;
    return call('Auth.canReview', () => auth.canReview({ context, ownerId, targetId: source.pageId }), 'DENIED');
  }

  /**
   * Reread everything the approval relied on: permission, pinned source, full history and workflow.
   * @param {Context} context @param {View} view @param {Finding} finding
   * @returns {Promise<Failure | {ok:true, status:'open'|'closed'|'unknown'}>}
   */
  async function recheck(context, view, finding) {
    const { recall } = view;
    const { source, scope } = recall;
    const access = await authorize(context, recall, finding.targetId);
    if (!access.ok) return access;

    if (source.mode === 'page') {
      if (sourceMode !== 'page') return fail('BLOCKED');
      // B02 owns what counts as a changed source. No copies are read here.
      const pinned = await inspectPages({ context, reader, source, scope: { ...scope, pageIds: [] } })
        .catch(() => fail('PARTIAL'));
      if (!pinned.ok) return pinned;
    }

    const thread = await call('Reader.thread',
      () => reader.thread({ context, scope, requestKey: finding.targetId }), 'PARTIAL');
    if (!thread.ok) return thread;
    const { complete, evidence, requestKey, status } = thread.data;
    if (!complete || requestKey !== finding.targetId) return fail('PARTIAL');
    // Independent of the matcher, and of who posted it: never repeat a correction.
    if (alreadyCorrected(evidence, source) || !sameEvidence(view, finding, evidence)) return fail('STALE');

    const match = await call('Matcher.classify',
      () => matcher.classify({ source, scope, targetId: finding.targetId, evidence }), 'PARTIAL');
    if (!match.ok) return match;
    const { label, evidenceIds } = match.data;
    const confirmed = label === 'paraphrase' &&
      view.events.some(event => event.action === 'confirm' && event.findingId === finding.id);
    if ((label !== 'recommendation' && !confirmed) || !isDeepStrictEqual(evidenceIds, finding.evidenceIds)) {
      return fail('STALE');
    }
    return { ok: true, status };
  }

  /** @type {import('../../contracts/ports.mjs').Sender['approve']} */
  async function approve(args) {
    if (!schema.input(args)) return fail('INVALID');
    const { context, command, view: supplied } = structuredClone(args);
    if (supplied.recall.id !== command.recallId) return fail('DENIED');

    // The caller's view is a hint. Only the stored recall decides.
    const stored = await load(context, command.recallId);
    if (!stored.ok) return stored;
    const view = stored.data;
    if (!view || view.recall.id !== command.recallId || view.recall.ownerId !== context.actorId) return fail('DENIED');
    const valid = validateCommand('approve', command, view);
    if (!valid.ok) return valid;
    if (supplied.recall.revision !== view.recall.revision) return fail('STALE');
    const { recall } = view;
    const { source, scope } = recall;
    const finding = view.findings.find(item => item.id === command.findingId);
    if (!finding || !scope.requestKeys.includes(finding.targetId)) return fail('DENIED');
    if (recall.coverage !== 'complete' || recall.gaps.length || view.nextCursor) return fail('BLOCKED');

    const before = await recheck(context, view, finding);
    if (!before.ok) return before;

    // Prove that a record of this approval can be stored before anything irreversible happens.
    /** @param {Outcome} outcome */
    const record = outcome => recordOutcome({ store, load, context, view, findingId: finding.id, outcome, now, at, ids });
    /** @type {string} */
    let at;
    /** @type {[string, string]} */
    let ids;
    try {
      at = now();
      ids = [newId(), newId()];
    } catch {
      return fail('BLOCKED');
    }
    const known = new Set(view.events.map(event => event.id));
    if (!utc(at) || !ids.every(id => text(id) && !known.has(id)) || ids[0] === ids[1]) return fail('BLOCKED');

    if (deliveryMode === 'manual' || source.mode === 'manual') {
      // The draft stays ready to copy. Only later public history can resolve it, never the copy itself.
      const last = view.events.filter(event => event.findingId === finding.id).pop();
      if (last?.action === 'approve' && last.reason === 'manual-approval') return { ok: true, data: view };
      return await record({ state: 'ready', reason: 'manual-approval' }) ?? fail('UNCERTAIN');
    }
    if (deliveryMode !== 'approved' && deliveryMode !== 'open-only') return fail('BLOCKED');
    if (before.status === 'unknown' || (deliveryMode === 'open-only' && before.status !== 'open')) {
      // Nothing was reserved or sent. A person follows up, and the request is never reopened.
      const reason = before.status === 'unknown' ? 'status-unknown' : 'request-closed';
      return await record({ state: 'blocked', reason }) ?? fail('BLOCKED');
    }

    const reservation = await call('Store.claim', () => store.claim({
      context, withdrawalId: withdrawalId(source), requestKey: finding.targetId,
      recallId: recall.id, findingId: finding.id, revision: recall.revision
    }), 'UNCERTAIN');
    if (!reservation.ok) return reservation;
    const { claimId } = reservation.data;

    // Time has passed. Repeat the checks, and look at the revision last, right before the POST.
    const after = await recheck(context, view, finding);
    const latest = after.ok ? await load(context, recall.id) : null;
    const moved = latest?.ok && !isDeepStrictEqual(latest.data, view);
    if (!after.ok || after.status !== before.status || !latest?.ok || moved) {
      // The reservation is permanent, so show the finding as blocked instead of leaving a dead button.
      await record({ state: 'blocked', reason: 'recheck-failed', claimId });
      return !after.ok ? after : latest && !latest.ok ? latest : fail('STALE');
    }

    const sent = await call('Writer.publicReply', () => writer.publicReply({
      context, requestKey: finding.targetId, replacement: source.replacement, claimId
    }), 'UNCERTAIN');
    if (sent.ok) {
      return await record({ state: 'posted', reason: 'public-id', claimId, commentId: sent.data.commentId }) ??
        fail('UNCERTAIN');
    }
    if (sent.error.code === 'UNCERTAIN') {
      await record({ state: 'uncertain', reason: 'no-acknowledgment', claimId });
      return fail('UNCERTAIN');
    }
    // A definite refusal. Never retried, because the reservation is spent.
    const reason = 'reply-' + sent.error.code.toLowerCase();
    return await record({ state: 'blocked', reason, claimId }) ?? fail('BLOCKED');
  }

  return Object.freeze({
    /** @type {import('../../contracts/ports.mjs').Sender['approve']} */
    async approve(args) {
      const result = await approve(args);
      return schema.result(result) && (!result.ok || isView(result.data)) ? result : fail('UNCERTAIN');
    }
  });
}
