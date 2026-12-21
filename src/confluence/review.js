import { isEvidence, isScope, isSource, validSelection } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';

/** @typedef {import('../../contracts/model.mjs').Source} Source */
/** @typedef {import('../../contracts/model.mjs').Scope} Scope */
/** @typedef {Extract<import('../../contracts/model.mjs').Evidence, {kind:'page'}>} PageEvidence */
/** @typedef {Extract<import('../../contracts/ports.mjs').Reply<'Reader.page'>, {ok:true}>['data']} Page */
/** @typedef {import('../../contracts/ports.mjs').Context} Context */
/** @typedef {{reader:Pick<import('../../contracts/ports.mjs').Reader,'page'>, context:Context, source:Source, scope:Scope}} Selection */
/** @typedef {import('../../contracts/client.mjs').Failure} Failure */
/** @template T @typedef {import('../../contracts/client.mjs').Result<T>} Result */

/** @param {'INVALID'|'STALE'|'BLOCKED'} code @returns {Failure} */
function fail(code) {
  return { ok: false, error: { code } };
}

/** @param {string} text */
const normalize = text => text.normalize('NFC').trim().replace(/\s+/gu, ' ');

/** Only a complete instruction can prove the fix. A substring after "Do not" cannot.
 * @param {string} body @param {string} excerpt
 */
function containsInstruction(body, excerpt) {
  const selected = normalize(excerpt);
  return body.split('\n').some(line => normalize(line) === selected ||
    line.split(/(?<=[.!?])\s+/u).some(sentence => normalize(sentence) === selected));
}

/** Err on the side of review for differences in casing, spacing or punctuation.
 * @param {string} text
 */
const words = text => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();

/** Return an actual excerpt from the copy, preserving its spelling.
 * @param {string} body @param {Source} source
 */
function obsolete(body, source) {
  const tokens = Array.from(body.matchAll(/[\p{L}\p{M}\p{N}]+/gu));
  const normalized = tokens.map(token => words(token[0]));
  for (const phrase of [source.oldText, ...source.variants]) {
    const needle = words(phrase).split(' ');
    const start = normalized.findIndex((word, i) =>
      word === needle[0] && needle.every((part, j) => part === normalized[i + j]));
    if (start < 0) continue;
    const offset = tokens[start].index;
    if (body.startsWith(phrase, offset)) return phrase;
    const end = tokens[start + needle.length - 1];
    return body.slice(offset, end.index + end[0].length);
  }
}

/** @param {Page} page @param {string} excerpt @returns {PageEvidence} */
function evidence(page, excerpt) {
  const { pageId, version, at, permalink } = page;
  return {
    kind: 'page', targetId: pageId, evidenceId: JSON.stringify(['page', pageId, version]),
    authorRole: 'unknown', visibility: 'space', version, at, permalink, excerpt
  };
}

/**
 * Both operations take a server-authorized selection. P02 checks each target's
 * permissions and space. P04 owns history and all changes to the recall.
 * @param {Selection} selection
 * @returns {Promise<Failure | null>}
 */
async function checkSource({ context, reader, source, scope }) {
  if (!isSource(source) || !ports['Auth.canReview'].input({ context, scope }) ||
      !validSelection(source, scope) || (scope.pageIds.length && !scope.spaceId) ||
      !words(source.oldText) || !words(source.replacement) || source.variants.some(v => !words(v)) ||
      obsolete(source.replacement, source)) return fail('INVALID');
  if (source.mode === 'manual') return null;

  const { pageId, oldVersion, currentVersion, oldText, replacement } = source;
  const old = await reader.page({ context, pageId, version: oldVersion });
  if (!old.ok) return old;
  if (old.data.version !== oldVersion || !containsInstruction(old.data.text, oldText)) return fail('STALE');
  const latest = await reader.page({ context, pageId });
  if (!latest.ok) return latest;
  if (latest.data.version !== currentVersion || !containsInstruction(latest.data.text, replacement) ||
      obsolete(latest.data.text, source)) return fail('STALE');
  return null;
}

/**
 * Only for an explicit bounded selection. Finding no match during a scan cannot
 * verify a previously reported copy. Unreadable targets remain outstanding.
 * @typedef {{pageId:string, state:'pending', evidence:PageEvidence} |
 *   {pageId:string, state:'pending', error:Failure['error']} |
 *   {pageId:string, state:'no-match', version:number}} Copy
 * @typedef {{provenance:'reviewer-attested', copies:[], followUp:'reviewer-confirmation'} |
 *   {provenance:'versions-pinned', copies:Copy[], complete:boolean}} Inspection
 * @param {Selection} selection
 * @returns {Promise<Result<Inspection>>}
 */
export async function inspectPages(selection) {
  const failure = await checkSource(selection);
  if (failure) return failure;
  const { reader, source, context, scope } = selection;
  if (source.mode === 'manual') {
    return { ok: true, data: { provenance: 'reviewer-attested', copies: [], followUp: 'reviewer-confirmation' } };
  }

  /** @type {Copy[]} */
  const copies = [];
  for (const pageId of scope.pageIds) {
    const result = await reader.page({ context, pageId });
    if (!result.ok) {
      copies.push({ pageId, state: 'pending', error: result.error });
      if (result.error.code === 'RETRY' || result.error.code === 'BLOCKED') break;
      continue;
    }
    const match = obsolete(result.data.text, source);
    copies.push(match
      ? { pageId, state: 'pending', evidence: evidence(result.data, match) }
      : { pageId, state: 'no-match', version: result.data.version });
  }
  const complete = copies.length === scope.pageIds.length && !copies.some(copy => 'error' in copy);
  return { ok: true, data: { provenance: 'versions-pinned', copies, complete } };
}

/**
 * Explicit reviewer verification only. The previous evidence must come from
 * the trusted recall snapshot. A failed check leaves that snapshot intact.
 * @param {Selection & {previous:PageEvidence}} selection
 * @returns {Promise<Result<{previous:PageEvidence, current:PageEvidence}>>}
 */
export async function verifyCopy(selection) {
  const { previous, reader, source, scope, context } = selection;
  if (!isSource(source) || !isScope(scope)) return fail('INVALID');
  if (source.mode === 'manual') return fail('BLOCKED');
  if (!isEvidence(previous) || previous.kind !== 'page' || !scope.pageIds.includes(previous.targetId) ||
      !previous.excerpt || !obsolete(previous.excerpt, source)) return fail('INVALID');

  const failure = await checkSource(selection);
  if (failure) return failure;
  const latest = await reader.page({ context, pageId: previous.targetId });
  if (!latest.ok) return latest;
  const page = latest.data;
  if (page.version <= previous.version || obsolete(page.text, source) ||
      !containsInstruction(page.text, source.replacement)) return fail('BLOCKED');
  return { ok: true, data: { previous, current: evidence(page, source.replacement) } };
}
