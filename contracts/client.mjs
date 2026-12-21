import { count, oneOf, positive, shape, text, union, where } from './schema.mjs';
import { isDecision, isScope, isSource, isView, resolved, validSelection } from './model.mjs';

/** @template G @typedef {import('./schema.mjs').Infer<G>} Infer */
/** @typedef {import('./model.mjs').View} View */
/** @typedef {import('./model.mjs').Source} Source */

export const isCode = oneOf('INVALID', 'DENIED', 'STALE', 'PARTIAL', 'BUSY', 'BLOCKED', 'UNCERTAIN', 'RETRY');
export const isFailure = shape({ ok: oneOf(false), error: shape({ code: isCode }, { retryAfter: count }) });
/** @typedef {Infer<typeof isCode>} Code */
/** @typedef {Infer<typeof isFailure>} Failure */
/** @template T @typedef {{ok:true, data:T} | Failure} Result */

/** @template T @param {import('./schema.mjs').Guard<T>} data */
export function resultOf(data) {
  return union(shape({ ok: oneOf(true), data }), isFailure);
}

const version = { recallId: text, revision: positive };
const target = { ...version, findingId: text, evidenceRevision: positive };
const decision = { ...target, reason: text };
export const inputs = Object.freeze({
  source: shape({ pageId: text, oldVersion: positive }),
  start: where(shape({ clientId: text, source: isSource, scope: isScope }),
    ({ source, scope }) => validSelection(source, scope)),
  get: union(shape({ recallId: text }), shape({ latest: oneOf(true) })),
  scan: shape({ ...version, runId: text }, { cursor: text }),
  decide: union(
    shape({ ...decision, action: oneOf('assign'), assignee: text }),
    shape({ ...decision, action: isDecision })
  ),
  approve: shape({ ...target, draftId: text }),
  close: shape(version)
});

const viewResult = resultOf(isView);
export const results = Object.freeze({
  source: resultOf(isSource), start: viewResult, get: resultOf(union(isView, oneOf(null))),
  scan: viewResult, decide: viewResult, approve: viewResult,
  close: resultOf(where(isView, view => view.recall.phase === 'closed'))
});

/** @typedef {keyof typeof inputs} Method */
/** @template {Method} M @typedef {Infer<typeof inputs[M]>} Input */
/** @template {Method} M @typedef {Infer<typeof results[M]>} Output */
/** @typedef {{[M in Method]: (input:Input<M>) => Promise<Output<M>>}} Client */
export const methods = Object.freeze(/** @type {Method[]} */ (Object.keys(inputs)));

/** @param {unknown} value @returns {value is Method} */
export function isMethod(value) {
  return typeof value === 'string' && Object.hasOwn(inputs, value);
}

/** @param {unknown} value @returns {value is Client} */
export function isClient(value) {
  return !!value && typeof value === 'object' &&
    methods.every(name => typeof Reflect.get(value, name) === 'function');
}

/** @param {Code} code @returns {Failure} */
function fail(code) {
  return { ok: false, error: { code } };
}

/**
 * Check against the server's current, authorized snapshot. Success permits
 * further checks only. It never proves identity, external state or delivery.
 * @template {Method} M
 * @param {M} method
 * @param {unknown} input
 * @param {View | null} [current]
 * @returns {Result<Input<M>>}
 */
export function validateCommand(method, input, current = null) {
  if (!isMethod(method) || !inputs[method](input)) return fail('INVALID');
  const data = /** @type {Input<M>} */ (input);
  if (!('revision' in input)) return { ok: true, data };
  if (!isView(current) || input.recallId !== current.recall.id) return fail('DENIED');
  if (input.revision !== current.recall.revision) return fail('STALE');
  if (current.recall.phase !== 'open') return fail('BLOCKED');
  if (method === 'close' && !resolved(current)) return fail('BLOCKED');
  if ('findingId' in input) {
    const finding = current.findings.find(item => item.id === input.findingId);
    if (!finding) return fail('DENIED');
    if (finding.evidenceRevision !== input.evidenceRevision) return fail('STALE');
    if ('draftId' in input) {
      if (finding.state !== 'ready') return fail('BLOCKED');
      if (finding.draftId !== input.draftId) return fail('STALE');
    } else {
      if (!['pending', 'assigned', 'ready', 'escalated', 'blocked'].includes(finding.state)) {
        return fail('BLOCKED');
      }
      const copy = finding.label === 'copy';
      if (input.action === 'verify' && !copy) return fail('BLOCKED');
      if (input.action === 'exclude' && (copy || finding.state === 'blocked')) return fail('BLOCKED');
      if (input.action === 'confirm') {
        const advice = current.evidence.some(item => finding.evidenceIds.includes(item.evidenceId) &&
          item.visibility === 'public' && item.authorRole === 'agent');
        if (finding.label !== 'paraphrase' || !advice) return fail('BLOCKED');
      }
    }
  }
  return { ok: true, data };
}
