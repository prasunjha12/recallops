import { isDeepStrictEqual } from 'node:util';
import { correctionText } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { list, oneOf, shape, text, union } from '../../contracts/schema.mjs';

const thread = ports['Reader.thread'].result;
const expectation = union(oneOf(null), shape({ requestKey: text, evidenceId: text, replacement: text }));
const comparison = shape({ requestKeys: list(text), expected: expectation, before: list(thread), after: list(thread) });
const replay = shape({ requestKeys: list(text), expected: expectation, before: list(thread),
  after: list(thread), rescans: list(list(thread)) });

/** @typedef {Extract<import('../../contracts/ports.mjs').Reply<'Reader.thread'>, {ok:true}>['data']} Thread */
/** @typedef {{total:number, public:number}} Counts */
/** @typedef {{ok:false, reason:string} | {ok:true, rows:{before:Counts, after:Counts}[]}} Verdict */

/** @param {string} reason @returns {Verdict} */
const reject = reason => ({ ok: false, reason });

/** @param {Thread} data */
function counts(data) {
  return { total: data.evidence.length, public: data.evidence.filter(e => e.visibility === 'public').length };
}

/** Normalize prior public history only. A newly delivered reply must match the approval exactly.
 * @param {string} value */
const words = value => value.normalize('NFKC').replace(/\p{Cf}/gu, '').toLowerCase()
  .match(/[\p{L}\p{M}\p{N}]+/gu)?.join(' ') ?? '';

/** @param {Thread} prior @param {string} approved @param {string} replacement */
function alreadyCorrected(prior, approved, replacement) {
  const template = ' ' + words(approved) + ' ';
  const guidance = words(replacement);
  return prior.evidence.some(item => {
    if (item.visibility !== 'public' || !item.excerpt) return false;
    const body = words(item.excerpt);
    return (guidance ? body === guidance : item.excerpt === replacement) ||
      (' ' + body + ' ').includes(template);
  });
}

/** @param {import('../../contracts/ports.mjs').Reply<'Reader.thread'>[]} replies */
function index(replies) {
  /** @type {Map<string, Thread>} */
  const targets = new Map();
  const ids = new Set();
  for (const reply of replies) {
    if (!reply.ok || !reply.data.complete || reply.data.status === 'unknown') return null;
    const { requestKey, evidence } = reply.data;
    if (targets.has(requestKey)) return null;
    for (const item of evidence) {
      if (ids.has(item.evidenceId) || item.visibility === 'unknown' ||
          (item.visibility === 'public' && !item.excerpt)) return null;
      ids.add(item.evidenceId);
    }
    targets.set(requestKey, reply.data);
  }
  return targets;
}

/**
 * Compare complete, independent v1 reader snapshots. A null expectation requires no changes.
 * Rows follow the caller's explicit key order. Never echo identifiers, bodies or failed inputs.
 * @param {unknown} input
 * @returns {Verdict}
 */
export function checkCounts(input) {
  if (!comparison(input) || JSON.stringify(input).includes('PRIVATE-CANARY')) return reject('INVALID_SNAPSHOT');
  const { requestKeys, expected } = input;
  const size = requestKeys.length;
  if (!size || size > 10 || new Set(requestKeys).size !== size ||
      (expected && !requestKeys.includes(expected.requestKey))) return reject('INVALID_SCOPE');
  const before = index(input.before);
  const after = index(input.after);
  if (before?.size !== size || after?.size !== size) return reject('INCOMPLETE_HISTORY');

  const rows = [];
  for (const key of requestKeys) {
    const prior = before.get(key);
    const current = after.get(key);
    if (!prior || !current) return reject('WRONG_TARGET');
    if (current.status !== prior.status) return reject('WORKFLOW_CHANGED');
    const additions = new Map(current.evidence.map(e => [e.evidenceId, e]));
    for (const item of prior.evidence) {
      if (!isDeepStrictEqual(additions.get(item.evidenceId), item)) return reject('HISTORY_CHANGED');
      additions.delete(item.evidenceId);
    }

    const row = { before: counts(prior), after: counts(current) };
    const delta = expected?.requestKey === key ? 1 : 0;
    if (row.after.total - row.before.total !== delta || row.after.public - row.before.public !== delta) {
      return reject('COUNT_MISMATCH');
    }
    if (expected && delta) {
      const match = additions.get(expected.evidenceId);
      const approved = correctionText(expected);
      if (!match || match.visibility !== 'public' || match.authorRole !== 'agent' ||
          match.excerpt !== approved) return reject('UNPROVEN_REPLY');
      if (prior.evidence.some(e => Date.parse(e.at) >= Date.parse(match.at))) return reject('STALE_REPLY');
      if (alreadyCorrected(prior, approved, expected.replacement)) return reject('ALREADY_CORRECTED');
    }
    rows.push(row);
  }
  return { ok: true, rows };
}

/** Require two separately captured, unchanged post-rescan histories.
 * @param {unknown} input @returns {Verdict} */
export function checkReplay(input) {
  if (!replay(input) || input.rescans.length !== 2) return reject('INVALID_REPLAY');
  const { rescans, ...first } = input;
  const result = checkCounts(first);
  if (!result.ok) return result;
  for (const after of rescans) {
    const stable = checkCounts({ requestKeys: first.requestKeys, expected: null, before: first.after, after });
    if (!stable.ok) return stable;
  }
  return result;
}
