import { correctionText, tally } from '../../contracts/model.mjs';
import { copyFixedAt, epoch, keys, page, pageEvidence, scope, source } from '../../fixtures/v1.mjs';

/** @typedef {import('../../contracts/model.mjs').View} View */
/** @typedef {import('../../contracts/model.mjs').Evidence} Evidence */
/** @typedef {import('../../contracts/model.mjs').Finding} Finding */
/** @typedef {import('../../contracts/model.mjs').Classification} Classification */
/** @typedef {import('../../contracts/ui.mjs').Scenario} Scenario */

/** @param {import('../../contracts/ports.mjs').Args<'Matcher.classify'>} input
 * @returns {Classification} */
export function classify({ source, scope, evidence }) {
  const ordered = [...evidence].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const visible = ordered.filter(e => e.visibility === 'public' || e.visibility === 'space');
  /** @param {Evidence} e */
  const inWindow = e => Date.parse(scope.from) <= Date.parse(e.at) && Date.parse(e.at) < Date.parse(scope.to);
  /** @param {Classification['label']} label @param {string} reason @param {Evidence[]} items */
  const match = (label, reason, items) => ({ label, reason, evidenceIds: items.map(e => e.evidenceId) });
  if (!visible.length) return ordered.some(e => e.visibility === 'unknown')
    ? match('ambiguous', 'unknown-visibility', ordered) : match('internal', 'no-public-body', ordered);
  const exposed = visible.filter(inWindow);
  const advice = exposed.find(e => e.excerpt === source.oldText || source.variants.includes(e.excerpt ?? ''));
  if (advice) {
    if (advice.kind === 'page') return match('copy', 'old-version', [advice]);
    if (advice.authorRole !== 'agent') return match('ambiguous', 'unverified-author', [advice]);
    // The exposure window does not truncate subsequent history.
    const later = visible.slice(visible.indexOf(advice) + 1).filter(e => e.authorRole === 'agent');
    const latest = later.filter(e => e.excerpt === source.replacement ||
      e.excerpt === correctionText(source) || e.excerpt === source.oldText ||
      source.variants.includes(e.excerpt ?? '')).at(-1);
    if (latest) return latest.excerpt === source.replacement || latest.excerpt === correctionText(source)
      ? match('corrected', 'later-correction', [advice, latest])
      : match('ambiguous', 'repeated-advice', [advice, latest]);
    return advice.excerpt === source.oldText ? match('recommendation', 'public-advice', [advice])
      : match('paraphrase', 'confirm-variant', [advice]);
  }
  const first = exposed[0];
  if (first?.excerpt === 'Do not disable automatic sync.') return match('warning', 'negated', [first]);
  if (first?.excerpt === 'Should I disable sync?') return match('question', 'customer-question', [first]);
  if (first?.excerpt === 'My records are missing.') return match('harm', 'investigate', [first]);
  return match('unrelated', 'no-exposure', visible);
}

/** @param {View} view @param {Finding} finding */
export function prepare(view, finding) {
  finding.label = 'recommendation';
  finding.state = 'ready';
  finding.draftId = finding.id === 'A' && finding.evidenceRevision === 1
    ? 'draft-1' : `draft-${finding.id}-${finding.evidenceRevision}`;
  finding.draft = correctionText(view.recall.source);
}

/** @param {Finding} finding */
export function clearDraft(finding) {
  delete finding.draft;
  delete finding.draftId;
}

/** @param {View} view @param {Evidence[]} items @param {Classification} result */
export function merge(view, items, result) {
  const targetId = items[0].targetId;
  const previous = view.findings.find(f => f.targetId === targetId);
  const fresh = items.filter(e => !view.evidence.some(old => old.evidenceId === e.evidenceId));
  view.evidence.push(...fresh);
  if (previous && !fresh.length) return;
  if (previous?.label === 'copy') {
    previous.evidenceIds.push(...fresh.map(e => e.evidenceId));
    previous.evidenceRevision++;
    return; // Only an explicit verification may resolve a copy.
  }
  if (previous?.state === 'posted' && result.label === 'corrected' &&
      result.evidenceIds.includes(previous.publicCommentId ?? '')) {
    previous.evidenceIds = result.evidenceIds;
    previous.evidenceRevision++;
    return;
  }
  const id = Object.entries(keys).find(([, key]) => key === targetId)?.[0] ?? targetId;
  /** @type {Finding} */
  const finding = { id, targetId, ...result, evidenceRevision: (previous?.evidenceRevision ?? 0) + 1,
    state: 'pending' };
  switch (result.label) {
    case 'recommendation': prepare(view, finding); break;
    case 'harm': finding.state = 'escalated'; break;
    case 'corrected': finding.state = 'corrected'; break;
    case 'internal': case 'warning': case 'question': case 'unrelated': finding.state = 'excluded'; break;
  }
  if (previous) view.findings[view.findings.indexOf(previous)] = finding;
  else view.findings.push(finding);
}

/** @param {View} view @param {string} at @param {import('../../contracts/model.mjs').Event['action']} action
 * @param {string} reason @param {Finding} [finding] */
export function record(view, at, action, reason, finding) {
  const { id, ownerId, revision } = view.recall;
  view.counts = tally(view.findings);
  view.events.push({ id: 'event-' + (view.events.length + 1), recallId: id, actorId: ownerId,
    revision, at, action, reason, ...(finding && { findingId: finding.id }),
    ...(finding?.publicCommentId && { externalId: finding.publicCommentId }) });
}

/** @param {string} id @param {string} ownerId @param {View['recall']['source']} source
 * @param {View['recall']['scope']} scope @param {string} now @returns {View} */
export function start(id, ownerId, source, scope, now) {
  /** @type {View} */
  const view = { recall: { id, ownerId, source, scope, phase: 'open', revision: 1,
    coverage: 'pending', gaps: [] }, findings: [], evidence: [], events: [], counts: tally([]) };
  record(view, now, 'start', source.mode === 'manual' ? 'reviewer-attested' : 'versions-pinned');
  return view;
}

/** @param {Scenario} scenario @param {string} ownerId
 * @param {Map<string,Evidence[][]>} history @returns {View|null} */
export function preview(scenario, ownerId, history) {
  if (scenario === 'empty') return null;
  const manual = scenario === 'manual';
  const paging = scenario === 'paging';
  const selection = manual ? scope(['A', 'B']) : paging ? scope(['A', 'E', 'D']) : scope();
  const s = source();
  if (manual) delete selection.spaceId;
  const view = start('recall-1', ownerId, manual ? { mode: 'manual', oldText: s.oldText,
    replacement: s.replacement, affectedVersion: s.affectedVersion, variants: s.variants } : s,
  selection, epoch);
  view.recall.revision++;
  view.recall.coverage = paging ? 'partial' : 'complete';
  if (paging) {
    view.nextCursor = 'resume-1';
    view.recall.gaps.push('interrupted');
  }
  for (const targetId of paging ? [keys.A] : [...selection.requestKeys, ...selection.pageIds]) {
    const doc = page(targetId, epoch);
    const evidence = doc ? [pageEvidence(doc)] : history.get(targetId)?.flat() ?? [];
    merge(view, evidence, classify({ source: s, scope: selection, targetId, evidence }));
  }
  record(view, epoch, 'scan', view.recall.coverage);
  if (scenario === 'verified') {
    const [advice, , copy] = view.findings;
    clearDraft(advice);
    advice.state = 'posted';
    advice.publicCommentId = 'posted-seed';
    view.recall.revision++;
    record(view, epoch, 'posted', 'public-id', advice);
    const fixed = page('D', copyFixedAt);
    if (!fixed) throw new Error('Missing synthetic correction');
    merge(view, [pageEvidence(fixed)], copy);
    copy.state = 'verified';
    view.recall.revision++;
    record(view, copyFixedAt, 'verify', 'copy-fixed', copy);
  }
  return view;
}
