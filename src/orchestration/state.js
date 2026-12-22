import { isDeepStrictEqual } from 'node:util';
import { tally } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';

/** @import { Args, Services, Runtime, Modes, Context, Auth } from '../../contracts/ports.mjs' */
/** @import { View, Event, Recall, Finding } from '../../contracts/model.mjs' */
/** @typedef {Services & Runtime & Modes} Dependencies */

/** @template T @param {T} data */
export const ok = data => /** @type {const} */ ({ ok: true, data });
/** @template {import('../../contracts/client.mjs').Code} C @param {C} code */
export const fail = code => /** @type {const} */ ({ ok: false, error: { code } });

/** @param {Auth} auth @param {Args<'Auth.canReview'>} args */
export async function permission(auth, args) {
  try {
    const result = await auth.canReview(args);
    return ports['Auth.canReview'].result(result) ? result : fail('DENIED');
  } catch {
    return fail('DENIED');
  }
}

/** The source is checked separately because it is outside the copy selection.
 * @param {Dependencies} deps @param {Context} context
 * @param {Pick<Recall,'scope'|'ownerId'|'source'>} selection
 */
export async function authorize({ auth, sourceMode }, context, { ownerId, source, scope }) {
  // Attested guidance reads no pages, so a site that supports pages supports it too.
  if (ownerId !== context.actorId || (source.mode === 'page' && sourceMode !== 'page') ||
      (scope.pageIds.length && !scope.spaceId) ||
      scope.requestKeys.some(key => scope.pageIds.includes(key))) return fail('DENIED');

  const access = { context, scope, ownerId };
  const project = await permission(auth, access);
  if (!project.ok) return project;
  for (const targetId of [...scope.requestKeys, ...scope.pageIds]) {
    const result = await permission(auth, { ...access, targetId });
    if (!result.ok) return result;
  }
  return source.mode === 'page'
    ? permission(auth, { context, ownerId, targetId: source.pageId }) : project;
}

/** @param {View} view */
function bound({ recall: { scope, ownerId }, events, evidence, findings }) {
  return events.every(event => event.actorId === ownerId) &&
    new Set(findings.map(f => f.targetId)).size === findings.length &&
    evidence.every(item => {
      const url = new URL(item.permalink);
      return !url.username && !url.password &&
        (item.kind === 'comment' ? scope.requestKeys : scope.pageIds).includes(item.targetId);
    });
}

/** @param {Dependencies} deps @param {Context} context @param {View} view */
export async function disclose(deps, context, view) {
  if (!bound(view)) return fail('DENIED');
  const grant = await authorize(deps, context, view.recall);
  return grant.ok ? ok(structuredClone(view)) : grant;
}

/** @param {Dependencies} deps @param {Context} context @param {Args<'Store.load'>['lookup']} lookup */
export async function load(deps, context, lookup) {
  const result = await deps.store.load({ context, lookup });
  if (!ports['Store.load'].result(result)) return fail('DENIED');
  if (!result.ok) return result;
  if (!result.data) return ok(null);
  if ('recallId' in lookup && result.data.recall.id !== lookup.recallId) return fail('DENIED');
  return disclose(deps, context, result.data);
}

/** @param {Runtime} runtime @param {View} view @param {Event['action']} action
 * @param {string} reason @param {Pick<Event,'findingId'|'externalId'>} [refs] */
export function advance({ now, newId }, view, action, reason, refs = {}) {
  const { recall } = view;
  recall.revision++;
  view.counts = tally(view.findings);
  view.events.push({ id: newId(), recallId: recall.id, actorId: recall.ownerId,
    at: now(), action, reason, revision: recall.revision, ...refs });
}

/** @param {Dependencies} deps @param {Context} context @param {View} view
 * @param {Pick<Args<'Store.commit'>,'clientId'|'cursor'|'runId'>} [progress] */
export async function save(deps, context, view, progress = {}) {
  const entry = { context, view, expectedRevision: view.recall.revision - 1, ...progress };
  if (!ports['Store.commit'].input(entry) || !bound(view)) return fail('INVALID');
  const grant = await authorize(deps, context, view.recall);
  if (!grant.ok) return grant;
  const saved = await deps.store.commit(entry);
  if (!ports['Store.commit'].result(saved)) return fail('UNCERTAIN');
  if (!saved.ok) return saved;
  // A concurrent start can win with another ID. Never disclose a different selection.
  if (progress.clientId ? !sameSelection(view.recall, saved.data.recall)
    : !isDeepStrictEqual(saved.data, view)) return fail('STALE');
  return disclose(deps, context, saved.data);
}

/** @param {Pick<Recall,'scope'|'source'>} a @param {Recall} b */
export function sameSelection(a, b) {
  return isDeepStrictEqual(a.scope, b.scope) && isDeepStrictEqual(a.source, b.source);
}

/** @param {Finding} finding */
export function clearDraft(finding) {
  delete finding.draft;
  delete finding.draftId;
  if (finding.state === 'ready') finding.state = 'pending';
}

/** @param {View} view @param {string} gap @param {string} [targetId] */
export function incomplete(view, gap, targetId) {
  view.recall.coverage = 'partial';
  if (!view.recall.gaps.includes(gap)) view.recall.gaps.push(gap);
  for (const finding of view.findings) {
    if (!targetId || targetId === finding.targetId) clearDraft(finding);
  }
}

/** A comment read can fail independently of the project/target permission checks.
 * Withhold old excerpts until a full successful read restores them.
 * @param {View} view @param {string} targetId */
export function redact(view, targetId) {
  for (const item of view.evidence) {
    if (item.targetId === targetId && 'excerpt' in item) delete item.excerpt;
  }
}
