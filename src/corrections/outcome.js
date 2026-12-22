import { isView, tally } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { utc } from '../../contracts/schema.mjs';

/** @typedef {import('../../contracts/model.mjs').View} View */
/** @typedef {import('../../contracts/ports.mjs').Context} Context */
/** @typedef {import('../../contracts/ports.mjs').Store} Store */
/** @typedef {import('../../contracts/ports.mjs').Reply<'Store.load'>} Loaded */
/**
 * ready: approved for manual posting, draft kept. blocked: nothing was sent.
 * posted: public comment ID in hand. uncertain: a reply may exist.
 * @typedef {{state:'ready'|'blocked'|'uncertain', reason:string, claimId?:string} |
 *   {state:'posted', reason:string, claimId:string, commentId:string}} Outcome
 */
/**
 * @typedef {object} Entry
 * @property {Store} store
 * @property {(context:Context, recallId:string) => Promise<Loaded>} load
 * @property {Context} context
 * @property {View} view The snapshot that was approved
 * @property {string} findingId
 * @property {Outcome} outcome
 * @property {() => string} now
 * @property {string} at Fallback time, checked before sending
 * @property {[string, string]} ids Event IDs reserved before sending
 */

const attempts = 4;

/** @param {Entry} entry @param {View} base @param {string} at @returns {View | null} */
function apply({ context, findingId, outcome, ids }, base, at) {
  const view = structuredClone(base);
  const finding = view.findings.find(item => item.id === findingId);
  if (!finding || view.recall.phase !== 'open') return null;
  const sent = outcome.state === 'posted' || outcome.state === 'uncertain';
  // If nothing was sent, a newer decision wins. If something was, that fact must be recorded.
  if (!sent && finding.state !== 'ready') return null;
  // A concurrent scan may already have found the reply and relabeled the finding. Keep its proof.
  if (outcome.state !== 'ready' && finding.label === 'recommendation' && finding.state !== 'posted') {
    delete finding.draft;
    delete finding.draftId;
    finding.state = outcome.state;
    if (outcome.state === 'posted') finding.publicCommentId = outcome.commentId;
  }
  const revision = ++view.recall.revision;
  const event = { recallId: view.recall.id, findingId, actorId: context.actorId, at, revision };
  if (outcome.state === 'ready') {
    view.events.push({ ...event, id: ids[0], action: 'approve', reason: outcome.reason });
  } else {
    view.events.push({ ...event, id: ids[0], action: 'approve', reason: 'draft-approved' });
    view.events.push({ ...event, id: ids[1], action: outcome.state, reason: outcome.reason,
      ...(outcome.state === 'posted' && { externalId: outcome.commentId }) });
  }
  view.counts = tally(view.findings);
  return isView(view) ? view : null;
}

/**
 * Save what happened. Repeating a save is safe because event IDs are fixed and revisions are
 * checked. Nothing here can send. Returns null if the outcome could not be stored.
 * @param {Entry} entry
 * @returns {Promise<{ok:true, data:View} | null>}
 */
export async function recordOutcome(entry) {
  const { store, load, context, outcome, now, ids } = entry;
  let { at } = entry;
  try {
    const time = now();
    if (utc(time)) at = time;
  } catch {
    // Use the time taken before sending.
  }
  let base = entry.view;
  let claimId = outcome.claimId;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const view = apply(entry, base, at);
    if (!view) return null;
    /** @type {unknown} */
    let reply;
    try {
      reply = await store.commit({ context, expectedRevision: base.recall.revision, view, ...(claimId && { claimId }) });
    } catch {
      // Find out below whether it was stored.
    }
    if (ports['Store.commit'].result(reply) && reply.ok) return { ok: true, data: reply.data };
    const latest = await load(context, base.recall.id);
    if (!latest.ok || !latest.data) continue;
    if (latest.data.events.some(event => event.id === ids[0])) return { ok: true, data: latest.data };
    // The reservation is bound to the approved revision, so a later one is saved without it.
    if (latest.data.recall.revision !== base.recall.revision) claimId = undefined;
    base = latest.data;
  }
  return null;
}
