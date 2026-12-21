import { resolved } from '../../../contracts/model.mjs';

/** @typedef {import('../../../contracts/model.mjs').View} View */
/** @typedef {import('../../../contracts/model.mjs').Finding} Finding */

/** @param {Finding} finding */
function needsReview({ state }) {
  return !['excluded', 'posted', 'corrected', 'verified'].includes(state);
}

/** @param {View} view @param {string | null} selectedId */
export function summarize(view, selectedId) {
  const { recall, counts, findings, nextCursor } = view;
  const closed = recall.phase === 'closed';
  const covered = recall.coverage === 'complete' && !nextCursor && !recall.gaps.length;
  const reviewed = counts.total - counts.pending - counts.blocked;
  const remaining = findings.filter(needsReview);
  const next = remaining.find(item => item.id === selectedId) ?? remaining[0];
  // A complete scan is independent of review progress. Only an explicit close ends a recall.
  const ready = !closed && counts.total > 0 && resolved(view);
  const status = closed ? 'Closed' : ready ? 'Ready to close' : 'Active';
  const progress = counts.total ? `${reviewed} of ${counts.total} findings resolved` : 'No findings yet';
  const coverage = covered ? 'Coverage complete for the selected scope' :
    recall.coverage === 'pending' ? 'Scan pending' : 'Partial coverage';
  let resumeLabel = 'Review closure';
  if (closed) resumeLabel = 'View history';
  else if (next) resumeLabel = 'Resume review';
  else if (!covered) resumeLabel = 'Resume scan';
  return { status, progress, coverage, covered, closed, resumeLabel, nextId: next?.id ?? null };
}
