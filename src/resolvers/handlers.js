import { isDeepStrictEqual } from 'node:util';
import { inputs, results } from '../../contracts/client.mjs';
import { ports } from '../../contracts/ports.mjs';
import { hasIdentity } from './auth.js';

/** @typedef {import('../../contracts/ports.mjs').Auth} Auth */
/** @typedef {import('../../contracts/ports.mjs').Context} Context */
/** @typedef {import('../../contracts/ports.mjs').Operations} Operations */
/** @typedef {import('../../contracts/ports.mjs').Args<'Auth.canReview'>} Access */
/** @typedef {import('../../contracts/client.mjs').Method} Method */
/** @typedef {import('../../contracts/model.mjs').Recall} Recall */
/** @typedef {import('../../contracts/model.mjs').View} View */

/** @param {import('../../contracts/client.mjs').Code} code
 * @returns {import('../../contracts/client.mjs').Failure} */
export function fail(code) {
  return { ok: false, error: { code } };
}

/** @param {Auth} auth @param {Access} args */
async function check(auth, args) {
  try {
    const result = await auth.canReview(args);
    return ports['Auth.canReview'].result(result) ? result : fail('DENIED');
  } catch {
    return fail('DENIED');
  }
}

/**
 * Check every selected target, even if the current view has no evidence for it.
 * The source is a separate page; v1 explicitly excludes it from copy scope.
 * @param {Auth} auth
 * @param {Context} context
 * @param {Pick<Recall,'source'|'scope'|'ownerId'>} recall
 */
async function checkSelection(auth, context, { scope, ownerId, source }) {
  if (ownerId !== context.actorId || scope.requestKeys.some(key => scope.pageIds.includes(key))) {
    return fail('DENIED');
  }

  const access = { context, scope, ownerId };
  const project = await check(auth, access);
  if (!project.ok) return project;
  for (const targetId of [...scope.requestKeys, ...scope.pageIds]) {
    const target = await check(auth, { ...access, targetId });
    if (!target.ok) return target;
  }
  return source.mode === 'page'
    ? check(auth, { context, ownerId, targetId: source.pageId })
    : project;
}

/**
 * The View guard relates findings to evidence but does not bind evidence to
 * scope. Check the evidence kind too, including unreferenced evidence rows.
 * @param {View} view
 */
function evidenceInScope({ recall: { scope }, evidence }) {
  return evidence.every(item =>
    (item.kind === 'comment' ? scope.requestKeys : scope.pageIds).includes(item.targetId));
}

/** @type {import('../../contracts/ports.mjs').Factories['createHandlers']} */
export function createHandlers({ auth, operations }) {
  /**
   * @template {Method} M
   * @param {M} method
   * @param {Operations[M]} operation
   * @returns {import('../../contracts/ports.mjs').Handlers[M]}
   */
  function bind(method, operation) {
    /** @type {Method} */
    const key = method;
    /** @param {Parameters<import('../../contracts/ports.mjs').Handlers[M]>[0]} args */
    async function invoke({ context, payload }) {
      if (!inputs[key](payload)) return fail('INVALID');
      if (!hasIdentity(context)) return fail('DENIED');

      const identity = { actorId: context.actorId, installationId: context.installationId };
      const command = structuredClone(payload);
      const start = method === 'start' && inputs.start(command) ? command : null;
      const source = method === 'source' && inputs.source(command) ? command : null;

      const permission = start
        ? await checkSelection(auth, identity, { ...start, ownerId: identity.actorId })
        : await check(auth, source ? { context: identity, targetId: source.pageId } : { context: identity });
      if (!permission.ok) return permission;

      // Existing-recall authorization and revision checks must occur inside
      // Operations against its installation-scoped snapshot before any effect.
      try {
        const result = await operation({
          context: identity,
          command: /** @type {import('../../contracts/client.mjs').Input<M>} */ (structuredClone(command))
        });

        if (source) {
          if (!results.source(result)) return fail('BLOCKED');
          if (!result.ok) return result;
          const snapshot = structuredClone(result);
          if (snapshot.data.mode !== 'page' || snapshot.data.pageId !== source.pageId ||
              snapshot.data.oldVersion !== source.oldVersion) return fail('DENIED');
          const access = await check(auth, { context: identity, targetId: source.pageId });
          return access.ok ? snapshot : access;
        }

        const output = key === 'source' ? null : results[key];
        if (!output || !output(result)) return fail(method === 'approve' ? 'UNCERTAIN' : 'BLOCKED');
        if (!result.ok || result.data === null) return result;

        const snapshot = structuredClone(result.data);
        const { recall, findings } = snapshot;
        if (('recallId' in command && command.recallId !== recall.id) ||
            ('findingId' in command && !findings.some(item => item.id === command.findingId &&
              (method !== 'approve' || recall.scope.requestKeys.includes(item.targetId)))) ||
            (start && (!isDeepStrictEqual(start.scope, recall.scope) ||
              !isDeepStrictEqual(start.source, recall.source))) ||
            !evidenceInScope(snapshot)) return fail('DENIED');

        const access = await checkSelection(auth, identity, recall);
        // If disclosure fails after approval, a RETRY hint could be mistaken for
        // permission to repeat the delivery. Reconciliation remains downstream.
        return access.ok ? { ok: true, data: snapshot } : method === 'approve' ? fail('DENIED') : access;
      } catch {
        return fail(method === 'approve' ? 'UNCERTAIN' : 'BLOCKED');
      }
    }
    // The keyed input/output guards establish the generic method correlation.
    return /** @type {import('../../contracts/ports.mjs').Handlers[M]} */ (invoke);
  }

  return {
    source: bind('source', operations.source),
    start: bind('start', operations.start),
    get: bind('get', operations.get),
    scan: bind('scan', operations.scan),
    decide: bind('decide', operations.decide),
    approve: bind('approve', operations.approve),
    close: bind('close', operations.close)
  };
}
