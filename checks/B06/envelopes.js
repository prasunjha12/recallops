import { tally } from '../../contracts/model.mjs';
import { epoch, keys, source } from '../../fixtures/v1.mjs';
import { withdrawalId } from '../../tools/fakes/store.mjs';

const failure = code => ({ ok: false, error: { code } });
const refusal = {
  warning: 'BLOCKED', 'stale-draft': 'STALE', 'stale-revision': 'STALE', 'stale-evidence': 'STALE',
  'role-revoked': 'DENIED', 'already-corrected': 'STALE', 'source-changed': 'STALE',
  'source-denied': 'DENIED', manual: 'BLOCKED'
};

// Predetermined wire responses for testing the auditor while B04 is absent.
// No eligibility decisions here. The F03 store and writer provide independent observations.
export function outcome(snapshot, state = 'posted', commentId = 'posted-' + keys.A) {
  const view = structuredClone(snapshot);
  const finding = view.findings.find(f => f.id === 'A');
  delete finding.draft;
  delete finding.draftId;
  finding.state = state;
  if (state === 'posted') finding.publicCommentId = commentId;
  view.recall.revision++;
  view.counts = tally(view.findings);
  view.events.push({ id: 'audit-event', recallId: view.recall.id, findingId: 'A',
    actorId: view.recall.ownerId, at: epoch, action: state, reason: 'synthetic',
    revision: view.recall.revision, ...(state === 'posted' && { externalId: commentId }) });
  return { ok: true, data: view };
}

export function fixedSender({ store, writer }, scenario) {
  let used = false;
  return { async approve({ context, view, command }) {
    if (refusal[scenario]) return failure(refusal[scenario]);
    if (used) return failure('STALE');
    used = true;
    const { recallId, findingId, revision } = command;
    const requestKey = keys.A;
    const claim = await store.claim({ context, requestKey, recallId, findingId, revision,
      withdrawalId: withdrawalId(source()) });
    if (!claim.ok) return claim;
    if (scenario === 'revoked-after-claim') return failure('DENIED');
    const { claimId } = claim.data;
    await writer.publicReply({ context, requestKey, replacement: source().replacement, claimId });
    const lost = scenario === 'timeout';
    const result = outcome(view, lost ? 'uncertain' : 'posted');
    await store.commit({ context, view: result.data, claimId, expectedRevision: revision });
    return lost ? failure('UNCERTAIN') : result;
  } };
}
