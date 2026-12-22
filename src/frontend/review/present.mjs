// Pure presentation rules for the review queue. No I/O and no writes.

/** @typedef {import('../../../contracts/model.mjs').View} View */
/** @typedef {import('../../../contracts/model.mjs').Finding} Finding */
/** @typedef {import('../../../contracts/model.mjs').Evidence} Evidence */
/** @typedef {import('../../../contracts/model.mjs').Label} Label */
/** @typedef {import('../../../contracts/model.mjs').State} State */
/** @typedef {'all' | 'review' | 'excluded' | 'resolved'} Filter */
/** @typedef {'default' | 'inprogress' | 'moved' | 'new' | 'removed' | 'success'} Appearance */

/** @type {Readonly<Record<Filter, string>>} */
export const filterNames = Object.freeze({
  all: 'All', review: 'Needs review', excluded: 'Excluded', resolved: 'Resolved'
});

/** @type {Readonly<Record<State, Exclude<Filter, 'all'>>>} */
const groups = Object.freeze({
  pending: 'review', ready: 'review', assigned: 'review', escalated: 'review',
  blocked: 'review', uncertain: 'review', excluded: 'excluded',
  posted: 'resolved', corrected: 'resolved', verified: 'resolved'
});

/** @type {Readonly<Record<Label, string>>} */
export const labelNames = Object.freeze({
  recommendation: 'Agent recommendation', warning: 'Warning', question: 'Customer question',
  copy: 'Stale copy', corrected: 'Already corrected', paraphrase: 'Possible paraphrase',
  harm: 'Reported impact', internal: 'Internal note only', ambiguous: 'Ambiguous',
  unrelated: 'Unrelated'
});

/** @type {Readonly<Record<State, {text:string, appearance:Appearance}>>} */
export const stateNames = Object.freeze({
  pending: { text: 'Needs review', appearance: 'inprogress' },
  ready: { text: 'Ready for approval', appearance: 'new' },
  assigned: { text: 'Assigned', appearance: 'inprogress' },
  escalated: { text: 'Escalated', appearance: 'removed' },
  blocked: { text: 'Blocked', appearance: 'removed' },
  uncertain: { text: 'Delivery uncertain', appearance: 'moved' },
  posted: { text: 'Correction posted', appearance: 'success' },
  excluded: { text: 'Excluded', appearance: 'default' },
  corrected: { text: 'Corrected earlier', appearance: 'success' },
  verified: { text: 'Verified', appearance: 'success' }
});

/** @type {Readonly<Record<string, string>>} */
const reasons = Object.freeze({
  'public-advice': 'An agent publicly recommended the withdrawn instruction. Review a correction, even if the request is closed.',
  negated: 'The agent warned against the withdrawn step. No correction is needed.',
  'customer-question': 'A customer asked about the step. No agent recommendation was found.',
  'old-version': 'This page still repeats the withdrawn instruction. Its owner needs to update it.',
  'later-correction': 'A later public reply already gave the replacement. Repeat outreach is suppressed.',
  'confirm-variant': 'The wording differs from the withdrawn text. Confirm the meaning before drafting.',
  investigate: 'The customer reports impact after the advice. Escalate for urgent investigation.',
  'no-public-body': 'Only an internal note matched. Its content is withheld and no public draft is created.',
  'unknown-visibility': 'The visibility of this evidence is unknown. Keep it under review.',
  'unverified-author': 'The author\u2019s role could not be verified. Keep it under review.',
  'repeated-advice': 'The withdrawn advice was repeated after an earlier reply. Keep it under review.',
  'no-exposure': 'No matching advice was found in the review window.'
});

/** @param {string} code */
export function reasonText(code) {
  return reasons[code] ?? `Reason code: ${code}`;
}

/** The stored reason records why a copy was found. Once the copy is verified, that is history, not a task.
 * @param {Pick<Finding, 'state'|'reason'>} finding */
export function findingReason({ state, reason }) {
  return state === 'verified' ? 'This page was updated, and a reviewer verified the newer version.' : reasonText(reason);
}

/** @param {Finding} finding @returns {Exclude<Filter, 'all'>} */
export function groupOf(finding) {
  return groups[finding.state];
}

/** @param {Finding} finding */
export function isUrgent(finding) {
  return finding.label === 'harm' || finding.state === 'escalated';
}

/** Actionable findings receive the injected action slot. Excluded or resolved ones explain why not.
 * @param {Finding} finding */
export function isActionable(finding) {
  return groupOf(finding) === 'review';
}

/** @param {Finding[]} findings @param {Filter} filter */
export function applyFilter(findings, filter) {
  return filter === 'all' ? findings : findings.filter(f => groupOf(f) === filter);
}

/** @param {Finding[]} findings @returns {Record<Filter, number>} */
export function filterCounts(findings) {
  const counts = { all: findings.length, review: 0, excluded: 0, resolved: 0 };
  for (const finding of findings) counts[groupOf(finding)]++;
  return counts;
}

/** Urgent first, then actionable, then the rest, keeping fixture order inside each band.
 * @param {Finding[]} findings */
export function ordered(findings) {
  /** @param {Finding} f */
  const rank = f => isUrgent(f) ? 0 : isActionable(f) ? 1 : 2;
  return findings.map((f, i) => ({ f, i })).sort((a, b) => rank(a.f) - rank(b.f) || a.i - b.i).map(x => x.f);
}

/** Name a finding by what a person can look up. Finding IDs are generated and mean nothing to them.
 * @param {Pick<Finding, 'targetId'|'label'>} finding */
export const targetName = ({ targetId, label }) => label === 'copy' ? `Page ${targetId}` : targetId;

/** @param {View | null} view @param {string | null} id */
export function selected(view, id) {
  return id === null ? null : view?.findings.find(f => f.id === id) ?? null;
}

/** Excerpts only for public replies and permitted page copies. Internal or unknown bodies never render.
 * @param {Evidence} item @returns {string | null} */
export function visibleExcerpt(item) {
  if (item.visibility !== 'public' && item.visibility !== 'space') return null;
  return 'excerpt' in item && typeof item.excerpt === 'string' ? item.excerpt : null;
}

/** @param {Evidence['authorRole']} role */
export function roleText(role) {
  return role === 'agent' ? 'Agent' : role === 'customer' ? 'Customer' : 'Unknown author';
}

/** @param {Evidence['visibility']} visibility */
export function visibilityText(visibility) {
  switch (visibility) {
    case 'public': return 'Public reply';
    case 'internal': return 'Internal note';
    case 'space': return 'Confluence page';
    default: return 'Unknown visibility';
  }
}

/** @param {string} at */
export function timeText(at) {
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? at : `${date.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

/** @param {Finding} finding @param {number} index */
export function evidenceRole(finding, index) {
  const last = finding.evidenceIds.length - 1;
  if (finding.label === 'corrected' && last > 0) return index === last ? 'Later correction' : 'Original advice';
  if (finding.label === 'copy') return 'Page copy';
  return 'Matched message';
}

/** @param {Evidence} item */
export function evidenceMeta(item) {
  const parts = [roleText(item.authorRole), timeText(item.at), visibilityText(item.visibility)];
  if (item.kind === 'page') parts.push(`version ${item.version}`);
  return parts.join(' \u00b7 ');
}

/** @param {View['recall']['source']} source */
export function sourceMeta(source) {
  const affected = `affects ${source.affectedVersion}`;
  return source.mode === 'page'
    ? `Confluence page ${source.pageId} \u00b7 version ${source.oldVersion} withdrawn \u00b7 version ${source.currentVersion} current \u00b7 ${affected}`
    : `Reviewer-attested source \u00b7 ${affected}`;
}
