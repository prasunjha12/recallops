import { correctionText } from '../../contracts/model.mjs';

/** @typedef {import('../../contracts/model.mjs').Evidence} Evidence */
/** @typedef {import('../../contracts/model.mjs').Finding} Finding */
/** @typedef {import('../../contracts/model.mjs').Source} Source */

/** @param {string} text */
const plain = text => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** Public text of a comment. Internal and unknown visibility carry none.
 * @param {Evidence} item */
const publicText = item => item.visibility === 'public' && item.excerpt ? plain(item.excerpt) : '';

/** Has anyone already sent the approved correction publicly? Errs on the side of not sending.
 * @param {Evidence[]} evidence @param {Pick<Source,'replacement'>} source */
export function alreadyCorrected(evidence, source) {
  const template = ` ${plain(correctionText(source))} `;
  const replacement = plain(source.replacement);
  return evidence.some(item => {
    const said = publicText(item);
    return said === replacement || ` ${said} `.includes(template);
  });
}

/**
 * Resolve an earlier approval from a complete, freshly read thread. Pure, and never a reason to resend.
 *
 * - posted: the reply with the stored public ID is there.
 * - corrected: a verified agent's public correction follows the advice. Use for uncertain, blocked and
 *   manually posted replies. It proves that a correction exists, not that this app sent it.
 * - unresolved: no proof yet. Keep the finding as it is.
 * @param {{finding:Finding, evidence:Evidence[], source:Source}} input
 * @returns {{state:'posted'|'corrected', evidenceIds:string[]} | {state:'unresolved'}}
 */
export function reconcile({ finding, evidence, source }) {
  const thread = evidence.filter(item => item.kind === 'comment' && item.targetId === finding.targetId);
  const { publicCommentId } = finding;
  if (publicCommentId) {
    // B01 prefixes evidence IDs with the request key. The writer returns the bare comment ID.
    const reply = thread.find(item => item.visibility === 'public' &&
      [publicCommentId, `${finding.targetId}:${publicCommentId}`].includes(item.evidenceId));
    return reply ? { state: 'posted', evidenceIds: [...new Set([...finding.evidenceIds, reply.evidenceId])] }
      : { state: 'unresolved' };
  }
  const texts = [plain(correctionText(source)), plain(source.replacement)];
  const advised = thread.filter(item => finding.evidenceIds.includes(item.evidenceId) && !texts.includes(publicText(item)));
  if (!advised.length) return { state: 'unresolved' };
  const since = Math.max(...advised.map(item => Date.parse(item.at)));
  const reply = thread.filter(item => item.authorRole === 'agent' && texts.includes(publicText(item)) &&
    Date.parse(item.at) > since).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
  return reply ? { state: 'corrected', evidenceIds: [...advised.map(item => item.evidenceId), reply.evidenceId] }
    : { state: 'unresolved' };
}
