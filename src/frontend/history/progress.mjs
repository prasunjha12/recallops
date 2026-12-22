import { resolved } from '../../../contracts/model.mjs';
import { isActionable } from '../review/present.mjs';

/** @typedef {import('../../../contracts/model.mjs').View} View */
/** @typedef {import('../../../contracts/client.mjs').Failure['error']} Failure */

/** @param {View} view */
export function progress(view) {
  const { recall, nextCursor, findings, counts } = view;
  const open = recall.phase === 'open';
  const outstanding = findings.filter(isActionable);
  const covered = recall.coverage === 'complete' && !nextCursor && !recall.gaps.length;
  const canClose = open && resolved(view);
  const remaining = outstanding.length;
  const status = !open ? 'Closed' : canClose ? 'Ready to close' : 'Open';
  const coverage = covered ? 'Coverage complete' : recall.coverage === 'pending'
    ? 'Scan pending' : 'Partial coverage';
  const summary = counts.total ? (counts.total - remaining) + ' of ' + counts.total + ' findings resolved'
    : 'No findings yet';
  const instruction = !open ? 'This recall is closed. Its history is read-only.'
    : !covered ? 'Finish scanning the selected scope before closing.'
    : remaining ? 'Resolve the outstanding findings before closing.'
    : 'Coverage is complete and all findings are resolved.';
  return { open, outstanding, covered, canClose, status, coverage, summary, instruction };
}

/** Only display known meanings. Gaps, reasons and cursors can carry opaque server data.
 * @param {string} gap */
export function gapText(gap) {
  if (gap === 'interrupted') return 'Scan interrupted';
  if (/^unread(-\d+)?$/.test(gap)) return 'Target could not be read';
  if (/^incomplete(-\d+)?$/.test(gap)) return 'Incomplete evidence';
  if (gap === 'DENIED') return 'Access denied';
  return 'Unresolved scan gap';
}

/** @type {Record<import('../../../contracts/model.mjs').Event['action'], string>} */
const actions = {
  start: 'Recall started', scan: 'Scope scanned', approve: 'Reply approved', posted: 'Public reply posted',
  exclude: 'Finding excluded', assign: 'Owner assigned', escalate: 'Investigation requested',
  confirm: 'Advice confirmed', verify: 'Page update verified', blocked: 'Delivery blocked',
  uncertain: 'Delivery uncertain', corrected: 'Earlier correction found', close: 'Recall closed'
};

/** @param {import('../../../contracts/model.mjs').Event} event */
export function eventText(event) {
  if (event.action === 'scan') {
    if (event.reason === 'partial') return 'Partial scan';
    if (event.reason === 'complete') return 'Scan completed';
  }
  return actions[event.action];
}

/** @param {Failure} error */
export function errorText({ code, retryAfter }) {
  const messages = {
    DENIED: 'Access denied. Check your permissions before reloading.',
    RETRY: retryAfter ? 'Rate limited. Try again in ' + retryAfter + ' seconds.' : 'Rate limited. Try again later.',
    BUSY: 'Another operation is running. Reload before continuing.',
    STALE: 'The recall or scan has changed. Reload the latest revision.',
    PARTIAL: 'Some records could not be read. Check coverage and scan again.',
    UNCERTAIN: 'The result is uncertain. Reload to check the saved status.',
    INVALID: 'The request was invalid. Reload and check the scan details.',
    BLOCKED: 'This action is blocked. Reload and check the outstanding findings.'
  };
  return messages[code];
}
