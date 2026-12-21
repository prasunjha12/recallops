import { validateCommand } from '../../contracts/client.mjs';
import { pageEvidence, source } from '../../fixtures/v1.mjs';
import { fail, ok } from './boundary.mjs';
import { withdrawalId } from './store.mjs';
import { clearDraft, merge, prepare, record, start } from './views.mjs';

/** @typedef {import('../../contracts/model.mjs').View} View */
/** @typedef {import('../../contracts/client.mjs').Input<'scan'>} Scan */
/** @typedef {import('../../contracts/client.mjs').Input<'approve'>} Approval */
/** @typedef {import('../../contracts/client.mjs').Input<'decide'>} Decision */
/** @typedef {ReturnType<typeof import('./boundary.mjs').boundary>} Boundary */

/** @param {View['recall']['source']} candidate */
function pinned(candidate) {
  const seed = source();
  return candidate.mode === 'page' && candidate.pageId === seed.pageId &&
    candidate.oldVersion === seed.oldVersion && candidate.currentVersion === seed.currentVersion &&
    candidate.oldText === seed.oldText && candidate.replacement === seed.replacement &&
    candidate.affectedVersion === seed.affectedVersion &&
    JSON.stringify(candidate.variants) === JSON.stringify(seed.variants);
}

/**
 * @param {object} deps
 * @param {import('../../contracts/ports.mjs').Context} deps.context
 * @param {import('../../contracts/ui.mjs').Scenario} deps.scenario
 * @param {Boundary} deps.guard
 * @param {ReturnType<typeof import('./store.mjs').ledger>} deps.db
 * @param {import('../../contracts/ports.mjs').Services} deps.services
 * @param {import('../../contracts/ports.mjs').Writer} deps.writer
 * @param {()=>string} deps.now
 */
export function workflow({ context, scenario, guard, db, services, writer, now }) {
  const { reader, auth, store, matcher } = services;
  const { port, method } = guard;
  let sequence = db.latest() ? 1 : 0;
  const completed = new Set();
  const runs = new Map();
  if (scenario === 'paging') {
    runs.set('recall-1', 'run-1');
    completed.add(JSON.stringify(['recall-1', 'run-1', null]));
  }

  /** @param {View} view @param {string} [targetId] */
  const access = (view, targetId) => auth.canReview({ context, scope: view.recall.scope,
    ownerId: view.recall.ownerId, ...(targetId && { targetId }) });

  /** @param {View} view @param {Scan|Approval|Decision|import('../../contracts/client.mjs').Input<'close'>} command */
  function save(view, command) {
    return store.commit({ context, expectedRevision: command.revision, view,
      ...('runId' in command && { runId: command.runId, ...(command.cursor && { cursor: command.cursor }) }) });
  }

  /** @param {string} id */
  const snapshot = id => structuredClone(db.current(id));

  /** @type {import('../../contracts/ports.mjs').Scanner} */
  const scanner = {
    step: port('Scanner.step', async ({ command, view: supplied }) => {
      const view = snapshot(command.recallId);
      if (!view || supplied.recall.id !== command.recallId) return fail('DENIED');
      const grant = await access(view);
      if (!grant.ok) return grant;
      const { recall } = view;
      const key = JSON.stringify([recall.id, command.runId, command.cursor ?? null]);
      if (recall.phase === 'closed') return fail('BLOCKED');
      if (completed.has(key)) return ok(view);
      const valid = validateCommand('scan', command, view);
      if (!valid.ok) return valid;
      if (command.cursor !== view.nextCursor || (command.cursor && runs.get(recall.id) !== command.runId)) {
        return fail('STALE');
      }
      const { scope, source } = recall;
      const targets = [...scope.requestKeys, ...scope.pageIds];
      const interrupt = scenario === 'paging' && !command.cursor && targets.length > 1;
      const batch = interrupt ? targets.slice(0, 1) : targets.slice(command.cursor ? 1 : 0);
      // A resume skips the first batch, so it cannot clear that batch's read failures.
      recall.gaps = command.cursor ? recall.gaps.filter(gap => gap !== 'interrupted') : [];
      delete view.nextCursor;
      for (const targetId of batch) {
        const read = scope.requestKeys.includes(targetId)
          ? await reader.thread({ context, scope, requestKey: targetId })
          : await reader.page({ context, pageId: targetId });
        if (!read.ok) {
          if (read.error.code === 'RETRY') return read;
          recall.gaps.push('unread-' + recall.gaps.length);
          continue;
        }
        const evidence = 'evidence' in read.data ? read.data.evidence : [pageEvidence(read.data)];
        const matched = matcher.classify({ source, scope, targetId, evidence });
        if (!matched.ok || ('complete' in read.data && !read.data.complete)) {
          recall.gaps.push('incomplete-' + recall.gaps.length);
          continue;
        }
        merge(view, evidence, matched.data);
      }
      if (interrupt) {
        view.nextCursor = 'resume-1';
        recall.gaps.push('interrupted');
      }
      recall.coverage = recall.gaps.length ? 'partial' : 'complete';
      recall.revision++;
      record(view, now(), 'scan', recall.coverage);
      const saved = await save(view, command);
      if (saved.ok) {
        completed.add(key);
        if (interrupt) runs.set(recall.id, command.runId);
        else runs.delete(recall.id);
      }
      return saved;
    })
  };

  /** @type {import('../../contracts/ports.mjs').Sender} */
  const sender = {
    approve: port('Sender.approve', async ({ command, view: supplied }) => {
      const view = snapshot(command.recallId);
      if (!view || supplied.recall.id !== command.recallId) return fail('DENIED');
      const valid = validateCommand('approve', command, view);
      if (!valid.ok) return valid;
      const finding = view.findings.find(f => f.id === command.findingId);
      if (!finding) return fail('DENIED');
      const { source, scope, coverage } = view.recall;
      const requestKey = finding.targetId;
      const grant = await access(view, requestKey);
      if (!grant.ok) return grant;
      if (coverage !== 'complete' || scenario === 'manual' || source.mode === 'manual') return fail('BLOCKED');
      const latest = await reader.page({ context, pageId: source.pageId });
      if (!latest.ok) return latest;
      if (!pinned(source) || latest.data.version !== source.currentVersion ||
          latest.data.text !== source.replacement) return fail('STALE');
      const thread = await reader.thread({ context, scope, requestKey });
      if (!thread.ok) return thread;
      if (!thread.data.complete) return fail('PARTIAL');
      const match = matcher.classify({ source, scope, targetId: requestKey, evidence: thread.data.evidence });
      if (!match.ok) return match;
      if (!['recommendation', 'paraphrase'].includes(match.data.label) ||
          JSON.stringify(match.data.evidenceIds) !== JSON.stringify(finding.evidenceIds)) return fail('STALE');
      const reservation = await store.claim({ context, withdrawalId: withdrawalId(source), requestKey,
        recallId: command.recallId, findingId: finding.id, revision: command.revision });
      if (!reservation.ok) return reservation;
      const { claimId } = reservation.data;
      const permission = await access(view, requestKey);
      if (!permission.ok) return permission;
      if (db.current(command.recallId)?.recall.revision !== command.revision) return fail('STALE');
      const sent = await writer.publicReply({ context, requestKey, replacement: source.replacement, claimId });
      if (!sent.ok && sent.error.code !== 'UNCERTAIN' && sent.error.code !== 'BLOCKED') return sent;
      clearDraft(finding);
      view.recall.revision++;
      record(view, now(), 'approve', 'draft-approved', finding);
      if (sent.ok) {
        finding.state = 'posted';
        finding.publicCommentId = sent.data.commentId;
      } else {
        finding.state = sent.error.code === 'UNCERTAIN' ? 'uncertain' : 'blocked';
      }
      record(view, now(), finding.state, sent.ok ? 'public-id' : sent.error.code, finding);
      const saved = await store.commit({ context, expectedRevision: command.revision, view, claimId });
      if (!saved.ok || finding.state === 'uncertain') return fail('UNCERTAIN');
      return saved;
    })
  };

  /** @param {Decision} command */
  async function decide(command) {
    const view = snapshot(command.recallId);
    if (!view) return fail('DENIED');
    const valid = validateCommand('decide', command, view);
    if (!valid.ok) return valid;
    const finding = view.findings.find(f => f.id === command.findingId);
    if (!finding) return fail('DENIED');
    const grant = await access(view, finding.targetId);
    if (!grant.ok) return grant;
    clearDraft(finding);
    switch (command.action) {
      case 'assign':
        if (finding.state !== 'blocked') finding.state = 'assigned';
        finding.assignee = command.assignee;
        break;
      case 'escalate':
        if (finding.state !== 'blocked') finding.state = 'escalated';
        break;
      case 'exclude': finding.state = 'excluded'; break;
      case 'confirm': prepare(view, finding); break;
      case 'verify': {
        const latest = await reader.page({ context, pageId: finding.targetId });
        if (!latest.ok) return latest;
        const { source } = view.recall;
        const before = view.evidence.find(e => e.targetId === finding.targetId && e.kind === 'page');
        if (before?.kind !== 'page' || latest.data.version <= before.version ||
            !latest.data.text.includes(source.replacement) || latest.data.text.includes(source.oldText)) {
          return fail('BLOCKED');
        }
        merge(view, [pageEvidence(latest.data)], finding);
        finding.state = 'verified';
        break;
      }
    }
    view.recall.revision++;
    record(view, now(), command.action, 'reviewer-' + command.action, finding);
    return save(view, command);
  }

  /** @type {import('../../contracts/client.mjs').Client} */
  const client = {
    source: method('source', async ({ pageId, oldVersion }) => {
      if (scenario === 'manual') return fail('BLOCKED');
      if (pageId !== 'S' || oldVersion !== 1) return fail('INVALID');
      const old = await reader.page({ context, pageId, version: oldVersion });
      if (!old.ok) return old;
      const current = await reader.page({ context, pageId });
      return current.ok ? ok(source()) : current;
    }),
    start: method('start', async ({ clientId, source, scope }) => {
      const grant = await auth.canReview({ context, scope });
      if (!grant.ok) return grant;
      if (source.mode === 'page' && (!pinned(source) || scenario === 'manual')) return fail('STALE');
      const prior = await store.load({ context, lookup: { clientId } });
      if (!prior.ok || prior.data) return prior;
      const view = start('recall-' + ++sequence, context.actorId, source, scope, now());
      return store.commit({ context, expectedRevision: 0, view, clientId });
    }),
    get: method('get', async lookup => {
      const loaded = await store.load({ context, lookup });
      if (!loaded.ok || !loaded.data) return loaded;
      const grant = await access(loaded.data);
      return grant.ok ? loaded : grant;
    }),
    scan: method('scan', command => {
      const view = db.current(command.recallId);
      return view ? scanner.step({ context, command, view }) : fail('DENIED');
    }),
    decide: method('decide', decide),
    approve: method('approve', command => {
      const view = db.current(command.recallId);
      return view ? sender.approve({ context, command, view }) : fail('DENIED');
    }),
    close: method('close', async command => {
      const view = snapshot(command.recallId);
      if (!view) return fail('DENIED');
      const valid = validateCommand('close', command, view);
      if (!valid.ok) return valid;
      const grant = await access(view);
      if (!grant.ok) return grant;
      view.recall.phase = 'closed';
      view.recall.revision++;
      record(view, now(), 'close', 'resolved');
      return save(view, command);
    })
  };
  return { client, scanner, sender };
}
