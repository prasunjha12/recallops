import { isDeepStrictEqual } from 'node:util';
import { inputs, results, validateCommand } from '../../contracts/client.mjs';
import { isSource, tally } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { hasIdentity } from '../resolvers/auth.js';
import { advance, authorize, fail, load, ok, permission, sameSelection, save } from './state.js';
import { checkPin, versions } from './reads.js';
import { position } from './scan.js';
import { approve, currentPin, decide, delegated } from './review.js';

export { createScanner } from './scan.js';

/** @import { Context, Factories, Operations } from '../../contracts/ports.mjs' */
/** @import { Input, Method } from '../../contracts/client.mjs' */
/** @import { Source, View } from '../../contracts/model.mjs' */
/** @typedef {Parameters<Factories['createOperations']>[0]} Deps */

/** @typedef {(context: Context, selection: Input<'source'>) => Pick<Source,'affectedVersion'|'variants'>} PageMetadata */

/** Validate before extracting any payload fields. Detach before the first await.
 * @template {Method} M @param {M} method @param {Operations[M]} run @returns {Operations[M]} */
function guard(method, run) {
  /** @param {{context:Context, command:Input<M>}} args */
  async function invoke(args) {
    try {
      if (!inputs[method](args?.command)) return fail('INVALID');
      if (!hasIdentity(args.context)) return fail('DENIED');
      const result = await run(structuredClone(args));
      if (results[method](result)) return result;
    } catch {
      // No raw adapter errors cross the resolver boundary.
    }
    return fail(method === 'approve' ? 'UNCERTAIN' : 'BLOCKED');
  }
  return /** @type {Operations[M]} */ (invoke);
}

/** @param {Deps} deps @param {Context} context @param {Input<'start'>} command @param {PageMetadata} metadata */
async function start(deps, context, command, metadata) {
  const { clientId, scope, source } = command;
  if (!scope.requestKeys.length && !scope.pageIds.length) return fail('INVALID');
  if (source.oldText.trim() === source.replacement.trim()) return fail('INVALID');
  const ownerId = context.actorId;
  const grant = await authorize(deps, context, { ownerId, scope, source });
  if (!grant.ok) return grant;
  const prior = await load(deps, context, { clientId });
  if (!prior.ok) return prior;
  if (prior.data) return sameSelection(command, prior.data.recall) ? ok(prior.data) : fail('STALE');

  if (source.mode === 'page') {
    const { pageId, oldVersion, affectedVersion, variants } = source;
    if (!isDeepStrictEqual(metadata(context, { pageId, oldVersion }), { affectedVersion, variants })) {
      return fail('STALE');
    }
  }
  const pin = await checkPin(deps.reader, context, source);
  if (!pin.ok) return pin;
  /** @type {View} */
  const view = { recall: { id: deps.newId(), source, scope, ownerId, revision: 0,
    phase: 'open', coverage: 'pending', gaps: [] }, evidence: [], findings: [], events: [], counts: tally([]) };
  advance(deps, view, 'start', source.mode === 'manual' ? 'reviewer-attested' : 'versions-pinned');
  return save(deps, context, view, { clientId });
}

/** Load and authorize the installation-scoped snapshot before dispatch.
 * @param {Deps} deps @param {Context} context
 * @param {'approve'|'close'|'scan'|'decide'} method
 * @param {Input<'approve'>|Input<'close'>|Input<'scan'>|Input<'decide'>} command */
async function mutate(deps, context, method, command) {
  const loaded = await load(deps, context, { recallId: command.recallId });
  if (!loaded.ok) return loaded;
  const view = loaded.data;
  if (!view) return fail('DENIED');
  const valid = validateCommand(method, command, view);
  if (!valid.ok) return valid;
  if ('runId' in command) {
    if (position(view, command) < 0) return fail('STALE');
    const result = await deps.scanner.step(structuredClone({ context, command, view }));
    if (!ports['Scanner.step'].result(result)) return fail('BLOCKED');
    return result.ok ? delegated(deps, context, view, result.data) : result;
  }
  if ('findingId' in command) {
    const finding = view.findings.find(f => f.id === command.findingId);
    if (!finding) return fail('DENIED');
    return 'draftId' in command ? approve(deps, context, view, command, finding)
      : decide(deps, context, view, command, finding);
  }
  const pin = await currentPin(deps, context, view);
  if (!pin.ok) return pin;
  view.recall.phase = 'closed';
  advance(deps, view, 'close', 'resolved');
  return save(deps, context, view);
}

/**
 * Reader.page v1 carries no product release or paraphrase list. A trusted
 * server-side selection can supply those fields without changing any v1 port.
 * Never derive the product version from the Confluence revision.
 * @param {PageMetadata} metadata
 * @returns {Factories['createOperations']}
 */
export function withPageMetadata(metadata) {
  return deps => ({
    source: guard('source', async ({ context, command }) => {
      if (deps.sourceMode !== 'page') return fail('BLOCKED');
      const access = { context, targetId: command.pageId };
      const grant = await permission(deps.auth, access);
      if (!grant.ok) return grant;
      const read = await versions(deps.reader, context, command);
      if (!read.ok) return read;
      const { affectedVersion, variants } = metadata(context, command);
      const source = { ...read.data, mode: 'page', affectedVersion, variants };
      if (!isSource(source)) return fail('BLOCKED');
      const current = await permission(deps.auth, access);
      return current.ok ? ok(structuredClone(source)) : current;
    }),
    start: guard('start', ({ context, command }) => start(deps, context, command, metadata)),
    get: guard('get', async ({ context, command }) => {
      const grant = await permission(deps.auth, { context });
      return grant.ok ? load(deps, context, command) : grant;
    }),
    scan: guard('scan', ({ context, command }) => mutate(deps, context, 'scan', command)),
    decide: guard('decide', ({ context, command }) => mutate(deps, context, 'decide', command)),
    approve: guard('approve', ({ context, command }) => mutate(deps, context, 'approve', command)),
    close: guard('close', ({ context, command }) => mutate(deps, context, 'close', command))
  });
}

/** @type {Factories['createOperations']} */
export const createOperations = withPageMetadata(() => ({ affectedVersion: 'unspecified', variants: [] }));
