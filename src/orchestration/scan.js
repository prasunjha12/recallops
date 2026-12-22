import { isDeepStrictEqual } from 'node:util';
import { validateCommand } from '../../contracts/client.mjs';
import { correctionText, isFinding } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { inspectPages } from '../confluence/review.js';
import { advance, fail, incomplete, load, ok, redact, save } from './state.js';
import { checkedPage, checkPin, thread } from './reads.js';

/** @import { Factories, Context, Runtime } from '../../contracts/ports.mjs' */
/** @import { View, Finding, Evidence, Source } from '../../contracts/model.mjs' */
/** @import { Dependencies } from './state.js' */
/** @typedef {import('../../contracts/client.mjs').Input<'scan'>} Scan */

/** @param {Runtime} runtime @param {Source} source @param {Finding} finding */
export function prepare(runtime, source, finding) {
  finding.label = 'recommendation';
  finding.state = 'ready';
  finding.draft = correctionText(source);
  finding.draftId = runtime.newId();
}

/** Reclassify the whole thread, including replies after the exposure interval.
 * Replace the current projection, leaving earlier snapshots in the journal.
 * @param {Dependencies} deps @param {View} view @param {string} targetId @param {Evidence[]} evidence */
function mergeThread(deps, view, targetId, evidence) {
  const { source, scope } = view.recall;
  const prior = view.findings.find(f => f.targetId === targetId);
  const other = view.evidence.filter(item => item.targetId !== targetId);
  const incoming = new Set(evidence.map(item => item.evidenceId));
  if (!incoming.size || other.some(item => incoming.has(item.evidenceId))) return false;
  const match = deps.matcher.classify({ source, scope, targetId, evidence });
  if (!ports['Matcher.classify'].result(match) || !match.ok) return false;
  const { label, evidenceIds } = match.data;
  const references = new Set(evidenceIds);
  const used = evidence.filter(e => references.has(e.evidenceId));
  if (used.length !== evidenceIds.length || !used.length || label === 'copy') return false;

  const agent = used.filter(e => e.visibility === 'public' && e.authorRole === 'agent');
  if (['recommendation', 'paraphrase', 'corrected'].includes(label) &&
      !agent.some(e => Date.parse(e.at) >= Date.parse(scope.from) && Date.parse(e.at) < Date.parse(scope.to))) {
    return false;
  }
  if (label === 'corrected' && (agent.length < 2 ||
      Date.parse(agent[0].at) >= Date.parse(agent[agent.length - 1].at))) return false;

  const changed = !isDeepStrictEqual(view.evidence.filter(e => e.targetId === targetId), evidence);
  // Local review decisions survive replays of the same evidence. A withdrawn
  // draft is regenerated only after a fresh successful read.
  if (prior && !changed && !(prior.label === 'recommendation' && prior.state === 'pending') &&
      !(prior.state === 'uncertain' && label === 'corrected')) return true;

  /** @type {Finding} */
  const next = { ...match.data, id: prior?.id ?? deps.newId(), targetId, state: 'pending',
    evidenceRevision: prior ? prior.evidenceRevision + Number(changed) : 1,
    ...(prior?.assignee && { assignee: prior.assignee }) };
  if (!/^[a-z][a-z0-9-]{0,63}$/.test(next.reason)) next.reason = label;
  if (label === 'corrected') {
    const posted = prior?.publicCommentId;
    if (posted && agent.some(e => e.evidenceId === posted || e.evidenceId === targetId + ':' + posted)) {
      next.label = 'recommendation';
      next.state = 'posted';
      next.publicCommentId = posted;
    } else next.state = 'corrected';
  } else if (prior?.state === 'uncertain' || prior?.state === 'blocked') {
    // No proof of correction. A changed classification cannot clear a delivery blocker.
    if (prior.state === 'uncertain' && !agent.length) return false;
    if (prior.state === 'uncertain') next.label = 'recommendation';
    next.state = prior.state;
  } else if (label === 'harm') next.state = 'escalated';
  else if (prior?.state === 'assigned' || prior?.state === 'escalated') next.state = prior.state;
  else if (['warning', 'question', 'unrelated', 'internal'].includes(label)) next.state = 'excluded';
  else if (label === 'recommendation') {
    // A second exposure after posting needs new review, never a new send prompt.
    if (prior && view.events.some(e => e.action === 'posted' && e.findingId === prior.id)) {
      next.label = 'ambiguous';
      next.reason = 'repeated-advice';
    } else prepare(deps, source, next);
  }

  if (!isFinding(next)) return false;
  view.evidence = [...other, ...evidence];
  if (prior) view.findings[view.findings.indexOf(prior)] = next;
  else view.findings.push(next);
  return true;
}

/** @param {Dependencies} deps @param {Context} context @param {View} view @param {string} targetId */
async function scanCopy(deps, context, view, targetId) {
  const { source, scope } = view.recall;
  const result = await inspectPages({ reader: { page: checkedPage(deps.reader) }, context,
    source, scope: { ...scope, pageIds: [targetId] } });
  if (!result.ok) return result;
  const copy = result.data.copies[0];
  if (!copy) return fail('PARTIAL');
  if ('error' in copy) return { ok: /** @type {const} */ (false), error: copy.error };

  const prior = view.findings.find(f => f.targetId === targetId);
  const versions = view.evidence.flatMap(e => e.targetId === targetId && e.kind === 'page' ? [e.version] : []);
  const last = Math.max(0, ...versions);
  if (copy.state === 'no-match') {
    if (copy.version < last) return fail('PARTIAL');
    // A changed page needs explicit verification even when the old text is gone.
    if (prior?.state === 'verified' && copy.version !== last) {
      prior.state = 'pending';
      prior.evidenceRevision++;
    }
    return ok(true);
  }
  const item = copy.evidence;
  if (item.version < last) return fail('PARTIAL');
  if (item.version === last) {
    const seen = view.evidence.find(e => e.targetId === targetId && e.kind === 'page' && e.version === last);
    if (seen?.kind !== 'page' || (seen.excerpt && seen.excerpt !== item.excerpt)) return fail('PARTIAL');
    seen.excerpt = item.excerpt;
    return ok(true);
  }
  if (view.evidence.some(e => e.evidenceId === item.evidenceId)) return fail('PARTIAL');
  view.evidence.push(item);
  if (prior) {
    prior.evidenceIds.push(item.evidenceId);
    prior.evidenceRevision++;
    if (prior.state === 'verified') prior.state = 'pending';
  } else {
    view.findings.push({ id: deps.newId(), targetId, evidenceIds: [item.evidenceId], label: 'copy',
      state: 'pending', reason: 'old-version', evidenceRevision: 1 });
  }
  return ok(true);
}

/** @param {Dependencies} deps @param {Context} context @param {View} view @param {string} target */
async function scanTarget(deps, context, view, target) {
  const { scope } = view.recall;
  if (scope.pageIds.includes(target)) return scanCopy(deps, context, view, target);
  const read = await thread(deps.reader, context, scope, target);
  if (!read.ok) return read;
  return mergeThread(deps, view, target, read.data.evidence) ? ok(true) : fail('PARTIAL');
}

/** Only accept the exact server-issued cursor for the active run.
 * @param {View} view @param {Scan} command */
export function position(view, command) {
  if (view.nextCursor !== command.cursor) return -1;
  const steps = view.events.filter(event => event.action === 'scan');
  const count = steps.filter(event => event.externalId === command.runId).length;
  if (!command.cursor) return count ? -1 : 0;
  return count && steps.at(-1)?.externalId === command.runId && command.cursor === 'next-' + count
    ? count : -1;
}

/** @type {Factories['createScanner']} */
export function createScanner(deps) {
  return {
    async step(raw) {
      try {
        if (!ports['Scanner.step'].input(raw)) return fail('INVALID');
        const { context, command, view: supplied } = structuredClone(raw);
        const loaded = await load(deps, context, { recallId: command.recallId });
        if (!loaded.ok) return loaded;
        const view = loaded.data;
        if (!view || !isDeepStrictEqual(view, supplied)) return fail('STALE');
        const valid = validateCommand('scan', command, view);
        if (!valid.ok) return fail(valid.error.code === 'BLOCKED' ? 'BLOCKED' : 'STALE');

        const { recall } = view;
        const { scope, source } = recall;
        const targets = [...scope.requestKeys, ...scope.pageIds];
        const index = position(view, command);
        if (index < 0 || index >= targets.length) return fail('STALE');
        const target = targets[index];
        recall.gaps = index ? recall.gaps.filter(gap => gap !== 'in-progress') : [];
        delete view.nextCursor;
        const pin = await checkPin(deps.reader, context, source);
        /** @type {import('../../contracts/ports.mjs').Reply<'Scanner.step'> | undefined} */
        let failure;
        if (!pin.ok) {
          incomplete(view, pin.error.code === 'STALE' ? 'source-changed' : 'source-unread');
          failure = pin;
        } else {
          const read = await scanTarget(deps, context, view, target);
          if (!read.ok) {
            incomplete(view, 'unread-' + (index + 1), target);
            if (read.error.code === 'DENIED') redact(view, target);
            if (read.error.code === 'STALE') {
              incomplete(view, 'source-changed');
              failure = fail('STALE');
            }
            if (read.error.code === 'RETRY') failure = { ok: false, error: { ...read.error, code: 'RETRY' } };
          }
          if (index + 1 < targets.length) {
            view.nextCursor = 'next-' + (index + 1);
            recall.gaps.push('in-progress');
          }
        }
        recall.coverage = recall.gaps.length ? 'partial' : 'complete';
        advance(deps, view, 'scan', recall.coverage, { externalId: command.runId });
        const saved = await save(deps, context, view, { runId: command.runId,
          ...(command.cursor && { cursor: command.cursor }) });
        if (!saved.ok) {
          if (saved.error.code === 'UNCERTAIN') return fail('BUSY');
          return { ok: false, error: { ...saved.error, code: saved.error.code } };
        }
        return failure ?? saved;
      } catch {
        return fail('BLOCKED');
      }
    }
  };
}
