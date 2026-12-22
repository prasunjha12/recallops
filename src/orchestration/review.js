import { isDeepStrictEqual } from 'node:util';
import { correctionText } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { verifyCopy } from '../confluence/review.js';
import { advance, clearDraft, disclose, fail, incomplete, load, ok, redact, sameSelection, save } from './state.js';
import { checkedPage, checkPin, thread } from './reads.js';
import { prepare } from './scan.js';

/** @import { Context, Factories } from '../../contracts/ports.mjs' */
/** @import { View, Finding } from '../../contracts/model.mjs' */
/** @import { Input, Failure } from '../../contracts/client.mjs' */
/** @typedef {Parameters<Factories['createOperations']>[0]} Deps */

/** Record a rejected preflight without modifying the pinned source or sending.
 * @param {Deps} deps @param {Context} context @param {View} view @param {Failure} error
 * @param {Finding} [finding] */
async function invalidate(deps, context, view, error, finding) {
  const gap = finding ? 'history-changed' : error.error.code === 'STALE' ? 'source-changed' : 'source-unread';
  incomplete(view, gap, finding?.targetId);
  if (finding) redact(view, finding.targetId);
  advance(deps, view, 'blocked', gap, finding && { findingId: finding.id });
  const saved = await save(deps, context, view);
  return saved.ok ? error : saved;
}

/** @param {Deps} deps @param {Context} context @param {View} view */
export async function currentPin(deps, context, view) {
  const result = await checkPin(deps.reader, context, view.recall.source);
  if (result.ok || result.error.code === 'RETRY') return result;
  return invalidate(deps, context, view, result);
}

/** Compare content as well as IDs. An edit can keep the very same comment ID.
 * @param {Deps} deps @param {Context} context @param {View} view @param {Finding} finding */
async function currentThread(deps, context, view, finding) {
  const { targetId } = finding;
  const { scope } = view.recall;
  if (!scope.requestKeys.includes(targetId)) return fail('DENIED');
  const result = await thread(deps.reader, context, scope, targetId);
  if (!result.ok) return result.error.code === 'RETRY' ? result : invalidate(deps, context, view, result, finding);
  const before = view.evidence.filter(e => e.targetId === targetId);
  if (!isDeepStrictEqual(before, result.data.evidence)) {
    return invalidate(deps, context, view, fail('STALE'), finding);
  }
  return ok(result.data.status);
}

/** @param {Deps} deps @param {Context} context @param {View} view @param {Finding} finding */
async function verify(deps, context, view, finding) {
  const { scope, source } = view.recall;
  const pages = view.evidence.filter(e => e.kind === 'page').filter(e => finding.evidenceIds.includes(e.evidenceId));
  const page = checkedPage(deps.reader);
  // The oldest reference is always the original stale copy. If access was
  // lost and restored, re-read that version without persisting its full body.
  let previous = pages[0];
  if (!previous) return fail('BLOCKED');
  if (!previous.excerpt) {
    const prior = await page({ context, pageId: finding.targetId, version: previous.version });
    if (!prior.ok) return prior;
    previous = { ...previous, excerpt: prior.data.text };
  }
  const proof = await verifyCopy({ reader: { page }, context, source, scope, previous });
  if (!proof.ok) return proof;
  const { current } = proof.data;
  if (pages.some(item => item.version >= current.version)) return fail('BLOCKED');
  view.evidence.push(current);
  finding.evidenceIds.push(current.evidenceId);
  finding.evidenceRevision++;
  finding.state = 'verified';
  return ok(true);
}

/** @param {Deps} deps @param {Context} context @param {View} view
 * @param {Input<'decide'>} command @param {Finding} finding */
export async function decide(deps, context, view, command, finding) {
  const { action } = command;
  if (action === 'verify' || action === 'confirm') {
    const pin = await currentPin(deps, context, view);
    if (!pin.ok) return pin;
  }
  if (action === 'confirm') {
    if (finding.state === 'blocked') return fail('BLOCKED');
    const fresh = await currentThread(deps, context, view, finding);
    if (!fresh.ok) return fresh;
    prepare(deps, view.recall.source, finding);
  } else if (action === 'verify') {
    const proof = await verify(deps, context, view, finding);
    if (!proof.ok) return proof;
  } else {
    clearDraft(finding);
    if (command.action === 'assign') finding.assignee = command.assignee;
    if (finding.state !== 'blocked') {
      finding.state = action === 'exclude' ? 'excluded' : action === 'assign' ? 'assigned' : 'escalated';
    }
  }
  // Free-form reviewer text is not an audit code.
  const reason = /^[a-z][a-z0-9-]{0,63}$/.test(command.reason) ? command.reason : 'reviewer-' + action;
  advance(deps, view, action, reason, { findingId: finding.id });
  return save(deps, context, view);
}

/** Delegates must return the same authorized recall with append-only history.
 * @param {Deps} deps @param {Context} context @param {View} before @param {View} after */
export async function delegated(deps, context, before, after) {
  if (after.recall.id !== before.recall.id || !sameSelection(before.recall, after.recall) ||
      after.recall.phase !== 'open' || after.recall.revision !== before.recall.revision + 1 ||
      after.events.length <= before.events.length ||
      !isDeepStrictEqual(after.events.slice(0, before.events.length), before.events)) return fail('DENIED');
  return disclose(deps, context, after);
}

/** Sender owns claim, final checks, transport and outcome commit. Never retry it.
 * @param {Deps} deps @param {Context} context @param {View} view
 * @param {Input<'approve'>} command @param {Finding} finding */
export async function approve(deps, context, view, command, finding) {
  const { recall } = view;
  const manual = deps.deliveryMode === 'manual' || recall.source.mode === 'manual';
  if (recall.coverage !== 'complete' ||
      finding.draft !== correctionText(recall.source) || recall.source.affectedVersion === 'unspecified' ||
      !['approved', 'open-only', 'manual'].includes(deps.deliveryMode)) return fail('BLOCKED');
  const pin = await currentPin(deps, context, view);
  if (!pin.ok) return pin;
  const status = await currentThread(deps, context, view, finding);
  if (!status.ok) return status;
  if (!manual && (status.data === 'unknown' || (deps.deliveryMode === 'open-only' && status.data !== 'open'))) {
    return fail('BLOCKED');
  }
  // A concurrent decision may have landed during the preflight reads.
  const latest = await load(deps, context, { recallId: recall.id });
  if (!latest.ok) return latest;
  if (!isDeepStrictEqual(latest.data, view)) return fail('STALE');

  // Manual approval records a decision only. Never hand it to a sender
  // that may have been configured for automatic delivery.
  if (manual) {
    const last = view.events.filter(e => e.findingId === finding.id).at(-1);
    if (last?.action === 'approve' && last.externalId === command.draftId) return ok(view);
    advance(deps, view, 'approve', 'manual-approval', {
      findingId: finding.id, externalId: command.draftId
    });
    return save(deps, context, view);
  }

  try {
    const sent = await deps.sender.approve(structuredClone({ context, command, view }));
    if (ports['Sender.approve'].result(sent)) {
      if (!sent.ok && sent.error.code !== 'UNCERTAIN') return sent;
      if (sent.ok) {
        const outcome = sent.data.findings.find(f => f.id === finding.id);
        if (outcome?.targetId === finding.targetId && ['posted', 'corrected', 'blocked'].includes(outcome.state)) {
          const checked = await delegated(deps, context, view, sent.data);
          return checked.ok ? checked : fail('DENIED');
        }
      }
    }
  } catch {
    // A thrown result can follow acceptance. Do not expose the exception.
  }

  // A successful Sender commit wins the revision race. If no result was
  // recorded, leave a durable blocker on the original revision when possible.
  const recorded = await load(deps, context, { recallId: recall.id });
  if (!recorded.ok || recorded.data?.recall.revision !== command.revision) return fail('UNCERTAIN');
  clearDraft(finding);
  finding.state = 'uncertain';
  advance(deps, view, 'uncertain', 'delivery-unknown', { findingId: finding.id });
  await save(deps, context, view).catch(() => undefined);
  return fail('UNCERTAIN');
}
