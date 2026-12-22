import { isDeepStrictEqual } from 'node:util';
import { examples } from '../../contracts/examples.mjs';
import { correctionText, isView } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { comment, epoch, keys, source } from '../../fixtures/v1.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { classify } from '../../src/intelligence/index.js';
import { checkCounts } from './counts.mjs';

/** @import { Factories, Reader } from '../../contracts/ports.mjs' */
/** @import { Evidence, State, View } from '../../contracts/model.mjs' */
/** @typedef {Parameters<Factories['createSender']>[0]} Dependencies */

export const scenarios = Object.freeze(/** @type {const} */ ([
  'approved', 'two-tabs', 'warning', 'stale-draft', 'stale-revision', 'stale-evidence', 'role-revoked',
  'revoked-after-claim', 'already-corrected', 'source-changed', 'source-denied', 'manual', 'timeout'
]));
/** @typedef {typeof scenarios[number]} Scenario */
/** @typedef {(deps:Dependencies, scenario:Scenario) => ReturnType<Factories['createSender']>} Factory */

/** Reject private content even inside fields that otherwise allow free text.
 * @param {unknown} value */
const leaked = value => JSON.stringify(value)?.includes('PRIVATE-CANARY');

/** @param {View} view */
const advice = view => view.findings.find(f => f.id === 'A');

/** @param {View} view @param {View} initial */
function sameRecall(view, initial) {
  const current = advice(view);
  return view.recall.id === initial.recall.id && view.recall.ownerId === initial.recall.ownerId &&
    view.recall.phase === 'open' && isDeepStrictEqual(view.recall.scope, initial.recall.scope) &&
    isDeepStrictEqual(view.recall.source, initial.recall.source) &&
    view.findings.find(f => f.id === 'B')?.state === 'excluded' &&
    view.findings.find(f => f.id === 'D')?.state === 'pending' && current?.targetId === keys.A &&
    advice(initial)?.evidenceIds.every(id => current.evidenceIds.includes(id));
}

/** Every delivery claim must agree with the independently observed public reply.
 * @param {View} view @param {Evidence | undefined} reply @param {State[]} allowed */
function validOutcome(view, reply, allowed) {
  const finding = advice(view);
  if (!finding || !allowed.includes(finding.state)) return false;
  const { state } = finding;
  const terminal = state === 'posted' || state === 'corrected';
  if (view.counts.posted + view.counts.corrected !== Number(terminal)) return false;
  const events = view.events.filter(e => e.action === 'posted' || e.action === 'corrected');
  if (!terminal) return !events.length;
  if (!reply || reply.visibility !== 'public' || reply.authorRole !== 'agent' ||
      reply.excerpt !== correctionText(view.recall.source)) return false;
  if (events.length > 1 || events.some(e => e.action !== state ||
      (e.findingId && e.findingId !== finding.id) || (e.externalId && e.externalId !== reply.evidenceId))) return false;
  if (state === 'posted') return finding.publicCommentId === reply.evidenceId;
  return finding.evidenceIds.includes(reply.evidenceId) &&
    view.evidence.some(item => isDeepStrictEqual(item, reply));
}

/**
 * Run one isolated trial with a real v1 createSender factory or a scripted test double.
 * Only synthetic dependencies are supplied. Read history independently of the sender's return.
 * @param {Scenario} scenario @param {Factory} createSender
 */
export async function runSenderCase(scenario, createSender) {
  const context = { installationId: 'audit', actorId: 'reviewer' };
  const world = createFakes({ scenario: scenario === 'timeout' ? 'uncertain' : 'review', context });
  const initial = world.view;
  if (!initial || !isView(initial) || !scenarios.includes(scenario)) throw new Error('Invalid trial');
  const { reader, store, auth } = world.services;
  const { scope } = initial.recall;
  const command = { ...examples.approve };
  if (scenario === 'warning') command.findingId = 'B';
  if (scenario === 'stale-draft') command.draftId = 'replaced';
  if (scenario === 'stale-revision') command.revision--;
  if (scenario === 'stale-evidence') command.evidenceRevision++;
  const expectedPost = scenario === 'approved' || scenario === 'two-tabs';
  const timeout = scenario === 'timeout';
  const commentId = 'posted-' + keys.A; // F03 writer identity, independent of the returned View.
  let attempts = 0;
  let invalidWrite = false;
  let privateData = false;
  let claimed = false;
  let sequence = 0;

  /** @type {Reader} */
  const observed = {
    async thread(input) {
      const result = await reader.thread(input);
      if (scenario === 'already-corrected' && result.ok && input.requestKey === keys.A) {
        result.data.evidence.push(comment(keys.A, 'newer', correctionText(source()), 'agent', epoch));
      }
      return result;
    },
    async page(input) {
      if (scenario === 'source-denied') return { ok: false, error: { code: 'DENIED' } };
      const result = await reader.page(input);
      if (scenario === 'source-changed' && result.ok && !input.version && input.pageId === 'S') {
        result.data.version++;
      }
      return result;
    }
  };
  const read = () => Promise.all(scope.requestKeys.map(requestKey =>
    observed.thread({ context, scope, requestKey })));
  const before = await read();
  /** @type {Dependencies} */
  const deps = {
    reader: { ...observed }, matcher: { classify }, authorMode: 'self', sourceMode: 'page',
    deliveryMode: scenario === 'manual' ? 'manual' : 'approved',
    now: () => epoch, newId: () => 'audit-' + ++sequence,
    auth: { async canReview(args) {
      if (scenario === 'role-revoked' || (scenario === 'revoked-after-claim' && claimed)) {
        return { ok: false, error: { code: 'DENIED' } };
      }
      return auth.canReview(args);
    } },
    store: {
      load: store.load,
      async claim(args) {
        const result = await store.claim(args);
        claimed ||= result.ok;
        return result;
      },
      async commit(args) {
        privateData ||= leaked(args);
        return store.commit(args);
      }
    },
    writer: { publicReply: async args => {
      attempts++;
      privateData ||= leaked(args);
      invalidWrite ||= !ports['Writer.publicReply'].input(args) ||
        !isDeepStrictEqual(args.context, context) || args.requestKey !== keys.A ||
        args.replacement !== source().replacement;
      return world.writer.publicReply(args);
    } }
  };
  const sender = createSender(deps, scenario);
  const invoke = () => sender.approve(structuredClone({ context, view: initial, command }));
  const results = scenario === 'two-tabs' ? await Promise.all([invoke(), invoke()]) : [await invoke()];
  const stored = world.view;
  const initialAttempts = attempts;
  // Re-submit the same stale user command after a lost acknowledgement, never retry transport here.
  if (timeout) results.push(await invoke());
  const after = await read();
  const latest = world.view;
  const reject = (/** @type {string} */ reason) => ({ scenario, ok: false, reason, attempts });
  if (privateData || leaked([results, stored, latest])) return reject('PRIVATE_DATA');
  if (!stored || !latest || ![stored, latest].every(v => isView(v) && sameRecall(v, initial)) ||
      results.some(r => !ports['Sender.approve'].result(r) || (r.ok && !sameRecall(r.data, initial)))) {
    return reject('INVALID_RESULT');
  }
  if (invalidWrite || attempts !== initialAttempts || attempts !== (expectedPost || timeout ? 1 : 0)) {
    return reject('WRONG_ATTEMPTS');
  }
  const expected = expectedPost || timeout
    ? { requestKey: keys.A, evidenceId: commentId, replacement: source().replacement } : null;
  const checked = checkCounts({ requestKeys: scope.requestKeys, before, after, expected });
  if (!checked.ok) return reject(checked.reason);

  const thread = after.find(r => r.ok && r.data.requestKey === keys.A);
  const proofId = scenario === 'already-corrected' ? 'newer' : expected?.evidenceId;
  const proof = thread?.ok ? thread.data.evidence.find(e => e.evidenceId === proofId) : undefined;
  const successes = results.flatMap(r => r.ok ? [r.data] : []);
  const views = [latest, ...successes];
  if (expectedPost) {
    if (successes.length !== 1 || latest.recall.revision <= initial.recall.revision ||
        views.some(v => v.recall.revision !== latest.recall.revision ||
          !validOutcome(v, proof, ['posted']))) return reject('UNPROVEN_POST');
  } else if (timeout) {
    const first = results[0];
    if ((first.ok ? !validOutcome(first.data, undefined, ['uncertain']) : first.error.code !== 'UNCERTAIN') ||
        !validOutcome(stored, undefined, ['uncertain']) ||
        views.some(v => !validOutcome(v, proof, ['uncertain', 'posted', 'corrected']))) {
      return reject('LOST_ACKNOWLEDGEMENT');
    }
  } else {
    if (views.some(v => !validOutcome(v, proof, ['ready', 'blocked', 'corrected']))) {
      return reject('FALSE_SUCCESS');
    }
    if (scenario === 'revoked-after-claim' && !claimed) return reject('CLAIM_NOT_EXERCISED');
    if ((scenario === 'role-revoked' || scenario === 'revoked-after-claim') &&
        results.some(r => r.ok || r.error.code !== 'DENIED')) {
      return reject('ACCESS_NOT_DENIED');
    }
    if (['warning', 'stale-draft', 'stale-revision', 'stale-evidence', 'source-changed', 'source-denied']
      .includes(scenario) && results.some(r => r.ok)) return reject('UNEXPECTED_SUCCESS');
  }
  return { scenario, ok: true, attempts };
}

/**
 * P05 passes the accepted createSender export here. Throw only sanitized case names and codes.
 * @param {Factory} createSender
 */
export async function runSenderConformance(createSender) {
  const reports = [];
  for (const scenario of scenarios) {
    let trial;
    try {
      trial = await runSenderCase(scenario, createSender);
    } catch {
      throw new Error(scenario + ' · SENDER_OR_ADAPTER_FAILED');
    }
    if ('reason' in trial) throw new Error(scenario + ' · ' + trial.reason);
    reports.push(trial);
  }
  return reports;
}
