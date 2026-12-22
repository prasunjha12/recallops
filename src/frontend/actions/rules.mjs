import { resultOf, validateCommand } from '../../../contracts/client.mjs';
import { correctionText } from '../../../contracts/model.mjs';
import { oneOf, shape, text, union } from '../../../contracts/schema.mjs';

const target = { requestKey: text, message: text };
const verified = { ...target, reporter: text, status: oneOf('open', 'closed') };
const audience = union(
  shape({ ...verified, manual: oneOf(false), previewId: text }, { displayName: text }),
  shape({ ...verified, manual: oneOf(true), reason: oneOf('closed', 'manual', 'project') }, { displayName: text }),
  shape({ ...target, manual: oneOf(true), reason: oneOf('unverified') })
);
export const deliveryResult = resultOf(audience);
/** @typedef {import('../../../contracts/schema.mjs').Infer<typeof audience>} Audience */

// Pure rules for the actions screen. The contract decides what is offered; the server decides what happens.

/** @typedef {import('../../../contracts/model.mjs').View} View */
/** @typedef {import('../../../contracts/model.mjs').Finding} Finding */
/** @typedef {import('../../../contracts/model.mjs').Action} Action */
/** @typedef {import('../../../contracts/client.mjs').Code} Code */
/** @typedef {import('../../../contracts/client.mjs').Input<'decide'>} Decision */
/** @typedef {import('../../../contracts/ui.mjs').ViewProps['deliveryMode']} DeliveryMode */
/** @typedef {'approve'|'decide'|'check'|'reload'|'review'} Operation */

/** Fixed codes only, because reasons are kept in the audit history. */
export const excludeReasons = Object.freeze([
  { value: 'not-affected', label: 'Customer is not affected' },
  { value: 'handled-elsewhere', label: 'Already handled elsewhere' },
  { value: 'not-advice', label: 'Not the withdrawn advice' }
]);

/** @type {Readonly<Record<Exclude<Action, 'exclude'>, string>>} */
const reasonFor = Object.freeze({
  confirm: 'same-meaning', assign: 'owner-follow-up', escalate: 'needs-investigation', verify: 'page-updated'
});

/** @param {View} view @param {Finding} finding @param {Action} action
 * @param {{assignee?:string, reason?:string}} [details] @returns {Decision} */
export function decision(view, finding, action, { assignee = '', reason = '' } = {}) {
  const target = { recallId: view.recall.id, revision: view.recall.revision, findingId: finding.id,
    evidenceRevision: finding.evidenceRevision };
  if (action === 'assign') return { ...target, action, reason: reasonFor.assign, assignee: assignee.trim() };
  return { ...target, action, reason: action === 'exclude' ? reason : reasonFor[action] };
}

/** @param {View} view @param {Finding} finding @param {Action} action */
export function allows(view, finding, action) {
  if (action === 'escalate' && finding.state === 'escalated') return false;
  if (action === 'verify' && view.recall.source.mode === 'manual') return false;
  return validateCommand('decide', decision(view, finding, action, { assignee: 'someone', reason: 'check' }), view).ok;
}

/** @param {View} view @param {DeliveryMode} mode */
export const isManual = (view, mode) => mode === 'manual' || view.recall.source.mode === 'manual';

/**
 * The one approval on offer, or why there is none. The draft must be exactly the approved replacement.
 * @param {View} view @param {Finding} finding
 * @returns {{command:import('../../../contracts/client.mjs').Input<'approve'>, draft:string} | {hold:string} | null}
 */
export function approval(view, finding) {
  const { recall } = view;
  if (finding.state !== 'ready' || !finding.draft || !finding.draftId) return null;
  if (finding.draft !== correctionText(recall.source)) return { hold: 'This draft does not match the replacement. Reload before acting.' };
  if (recall.coverage !== 'complete' || view.nextCursor) return { hold: 'Finish the scan in History before approving a reply.' };
  const command = { recallId: recall.id, revision: recall.revision, findingId: finding.id,
    evidenceRevision: finding.evidenceRevision, draftId: finding.draftId };
  return validateCommand('approve', command, view).ok ? { command, draft: finding.draft } : null;
}

/** A rescan can replace the draft without changing its text or adding a finding event.
 * @param {View} view @param {Finding} finding */
export function approvedByHand(view, finding) {
  const last = view.events.filter(event => event.findingId === finding.id).pop();
  return finding.state === 'ready' && Boolean(finding.draftId) &&
    last?.action === 'approve' && last.reason === 'manual-approval' && last.externalId === finding.draftId;
}

/** @type {Readonly<Record<string, string>>} */
const blockedReasons = Object.freeze({
  'request-closed': 'The request is closed, and replies are limited to open requests.',
  'status-unknown': 'The request status could not be read.',
  'recheck-failed': 'Something changed during approval.',
  'reply-denied': 'Jira denied the reply.', 'reply-retry': 'Jira was limiting requests.'
});

/** @param {View} view @param {Finding} finding */
export function blockedText(view, finding) {
  const last = view.events.filter(event => event.findingId === finding.id && event.action === 'blocked').pop();
  return blockedReasons[last?.reason ?? ''] ?? 'Jira did not accept the reply.';
}

/** @param {Operation} operation @param {{code:Code, retryAfter?:number}} error */
export function failureText(operation, { code, retryAfter }) {
  const wait = retryAfter ? `Try again in ${retryAfter} seconds.` : 'Try again later.';
  if (operation === 'approve') {
    switch (code) {
      case 'UNCERTAIN': return 'The reply may have been sent. Do not send it again. Check for a public reply.';
      case 'BUSY': return 'A reply to this request is already reserved. Nothing was sent from here.';
      case 'BLOCKED': return 'Nothing was sent. The app cannot post this reply.';
      case 'STALE': return 'Nothing was sent. Something changed, so review the latest version first.';
      case 'RETRY': return `Nothing was sent. ${wait}`;
      case 'PARTIAL': return 'Nothing was sent. The request history could not be read in full.';
    }
  }
  switch (code) {
    case 'DENIED': return 'Access denied. Check your project permissions.';
    case 'STALE': return 'Something changed. Review the latest version before acting.';
    case 'BLOCKED': return 'This action is not possible yet. Nothing was changed.';
    case 'BUSY': return 'Another change is in progress. Reload and try again.';
    case 'UNCERTAIN': return 'The change could not be confirmed. Check the latest version.';
    case 'PARTIAL': return 'The latest content could not be read in full.';
    case 'RETRY': return wait;
    default: return 'That request was not accepted. Reload and try again.';
  }
}
