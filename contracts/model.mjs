import { count, list, oneOf, positive, shape, text, union, utc, where } from './schema.mjs';

/** @template G @typedef {import('./schema.mjs').Infer<G>} Infer */

const ids = where(list(text), values => new Set(values).size === values.length);
const instruction = { oldText: text, replacement: text, affectedVersion: text, variants: ids };
export const isSource = union(
  shape({ mode: oneOf('manual'), ...instruction }),
  where(shape({
    mode: oneOf('page'), pageId: text, oldVersion: positive, currentVersion: positive, ...instruction
  }), source => source.oldVersion < source.currentVersion)
);

export const isScope = where(shape({
  projectKey: text, requestKeys: ids, pageIds: ids, from: utc, to: utc
}, { spaceId: text }), scope =>
  scope.requestKeys.length <= 10 && scope.pageIds.length <= 5 &&
  Date.parse(scope.from) < Date.parse(scope.to));

/** @param {Source} source @param {Scope} scope */
export function validSelection(source, scope) {
  if (source.mode === 'manual') return !scope.pageIds.length && !scope.spaceId;
  return !scope.pageIds.includes(source.pageId);
}

export const isRecall = where(shape({
  id: text, ownerId: text, source: isSource, scope: isScope, revision: positive,
  phase: oneOf('open', 'closed'), coverage: oneOf('pending', 'complete', 'partial'), gaps: ids
}), recall => validSelection(recall.source, recall.scope) &&
  (recall.coverage !== 'complete' || !recall.gaps.length) &&
  (recall.phase !== 'closed' || recall.coverage === 'complete'));

export const isPermalink = where(text, url => URL.canParse(url) && new URL(url).protocol === 'https:');
const evidence = {
  targetId: text, evidenceId: text, authorRole: oneOf('agent', 'customer', 'unknown'),
  at: utc, permalink: isPermalink
};
export const isEvidence = union(
  shape({ ...evidence, kind: oneOf('comment'), visibility: oneOf('internal', 'unknown') }),
  shape({ ...evidence, kind: oneOf('comment'), visibility: oneOf('public') }, { excerpt: text }),
  shape({ ...evidence, kind: oneOf('page'), visibility: oneOf('space'), version: positive }, { excerpt: text })
);

export const isLabel = oneOf('recommendation', 'warning', 'question', 'copy', 'corrected',
  'paraphrase', 'harm', 'internal', 'ambiguous', 'unrelated');
export const isState = oneOf('pending', 'ready', 'assigned', 'escalated', 'blocked', 'uncertain',
  'posted', 'excluded', 'corrected', 'verified');
export const isDecision = oneOf('exclude', 'escalate', 'confirm', 'verify');
export const isAction = union(isDecision, oneOf('assign'));
export const isClassification = shape({ label: isLabel, reason: text, evidenceIds: ids });

export const isFinding = where(shape({
  id: text, targetId: text, evidenceIds: ids, label: isLabel, reason: text,
  state: isState, evidenceRevision: positive
}, { assignee: text, draftId: text, draft: text, publicCommentId: text }), finding => {
  const { state, label, draftId, draft, publicCommentId } = finding;
  if (!finding.evidenceIds.length || (state === 'assigned' && !finding.assignee)) return false;
  if ((state === 'posted') !== Boolean(publicCommentId)) return false;
  if (state === 'ready' || state === 'posted' || state === 'uncertain') {
    if (label !== 'recommendation') return false;
  }
  if (state === 'verified' && label !== 'copy') return false;
  if (state === 'corrected' && label !== 'corrected') return false;
  if (label === 'copy' && state === 'excluded') return false;
  return state === 'ready' ? Boolean(draftId && draft) : !draftId && !draft;
});

export const isEvent = shape({
  id: text, recallId: text, actorId: text, at: utc, reason: text, revision: positive,
  action: union(isAction, oneOf('start', 'scan', 'approve', 'posted', 'blocked', 'uncertain',
    'corrected', 'close'))
}, { findingId: text, externalId: text });

export const isCounts = shape({ total: count, pending: count, blocked: count, excluded: count,
  posted: count, corrected: count, verified: count });

/** @param {Finding[]} findings @returns {Counts} */
export function tally(findings) {
  const counts = { total: findings.length, pending: 0, blocked: 0, excluded: 0,
    posted: 0, corrected: 0, verified: 0 };
  for (const { state } of findings) {
    switch (state) {
      case 'excluded': case 'posted': case 'corrected': case 'verified': counts[state]++; break;
      case 'blocked': case 'uncertain': counts.blocked++; break;
      default: counts.pending++;
    }
  }
  return counts;
}

/** @param {{replacement:string}} source */
export function correctionText(source) {
  return `Correction to our earlier guidance: ${source.replacement}`;
}

/** @param {View} view */
export function resolved(view) {
  const counts = tally(view.findings);
  return view.recall.coverage === 'complete' && !view.recall.gaps.length && !view.nextCursor &&
    counts.pending === 0 && counts.blocked === 0;
}

const viewShape = shape({
  recall: isRecall, findings: list(isFinding), evidence: list(isEvidence),
  events: list(isEvent), counts: isCounts
}, { nextCursor: text });

export const isView = where(viewShape, view => {
  const { recall, findings, evidence, events, counts } = view;
  if (recall.coverage === 'complete' && view.nextCursor) return false;
  if (recall.phase === 'closed' && !resolved(view)) return false;
  const actual = tally(findings);
  if (Object.entries(counts).some(([key, n]) => n !== actual[/** @type {keyof Counts} */ (key)])) return false;
  const byId = new Map(evidence.map(item => [item.evidenceId, item]));
  if (byId.size !== evidence.length || !ids(findings.map(f => f.id)) || !ids(events.map(e => e.id))) return false;
  if (events.some(event => event.recallId !== recall.id || event.revision > recall.revision)) return false;
  return findings.every(finding => {
    const items = finding.evidenceIds.map(id => byId.get(id));
    if (items.some(item => item?.targetId !== finding.targetId)) return false;
    if (finding.label === 'copy') {
      const versions = items.flatMap(item => item?.kind === 'page' ? [item.version] : []);
      if (!versions.length || (finding.state === 'verified' && new Set(versions).size < 2)) return false;
    }
    if (finding.state === 'ready' && finding.draft !== correctionText(recall.source)) return false;
    if (finding.label === 'recommendation' &&
        !items.some(item => item?.visibility === 'public' && item.authorRole === 'agent')) return false;
    return true;
  });
});

/** @typedef {Infer<typeof isSource>} Source */
/** @typedef {Infer<typeof isScope>} Scope */
/** @typedef {Infer<typeof isRecall>} Recall */
/** @typedef {Infer<typeof isEvidence>} Evidence */
/** @typedef {Infer<typeof isAction>} Action */
/** @typedef {Infer<typeof isState>} State */
/** @typedef {Infer<typeof isLabel>} Label */
/** @typedef {Infer<typeof isClassification>} Classification */
/** @typedef {Infer<typeof isFinding>} Finding */
/** @typedef {Infer<typeof isEvent>} Event */
/** @typedef {Infer<typeof isCounts>} Counts */
/** @typedef {Infer<typeof viewShape>} View */
