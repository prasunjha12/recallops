import { isDeepStrictEqual } from 'node:util';
import { ports } from '../../contracts/ports.mjs';
import { fail, ok } from './state.js';

/** @import { Context, Reader } from '../../contracts/ports.mjs' */
/** @import { Source, Evidence, Scope } from '../../contracts/model.mjs' */

/** Reject mismatched IDs before passing page content to the B02 helpers.
 * @param {Reader} reader @returns {Reader['page']} */
export function checkedPage(reader) {
  return async args => {
    try {
      const result = await reader.page(args);
      if (!ports['Reader.page'].result(result)) return fail('PARTIAL');
      if (!result.ok) return result;
      const { pageId, version, permalink } = result.data;
      const url = new URL(permalink);
      if (url.username || url.password || pageId !== args.pageId ||
          (args.version !== undefined && version !== args.version)) return fail('PARTIAL');
      return result;
    } catch {
      return fail('PARTIAL');
    }
  };
}

/** @param {Reader} reader @param {Context} context
 * @param {import('../../contracts/client.mjs').Input<'source'>} selection */
export async function versions(reader, context, { pageId, oldVersion }) {
  const page = checkedPage(reader);
  const old = await page({ context, pageId, version: oldVersion });
  if (!old.ok) return old;
  const latest = await page({ context, pageId });
  if (!latest.ok) return latest;
  if (latest.data.version <= oldVersion || old.data.text.trim() === latest.data.text.trim()) {
    return fail('STALE');
  }
  return ok({ pageId, oldVersion, currentVersion: latest.data.version,
    oldText: old.data.text, replacement: latest.data.text });
}

/** @param {Reader} reader @param {Context} context @param {Source} source */
export async function checkPin(reader, context, source) {
  if (source.mode === 'manual') return ok(true);
  const result = await versions(reader, context, source);
  if (!result.ok) return result;
  const { oldText, replacement, currentVersion } = result.data;
  return source.oldText === oldText && source.replacement === replacement &&
    source.currentVersion === currentVersion ? ok(true) : fail('STALE');
}

/** @param {Reader} reader @param {Context} context @param {Scope} scope @param {string} requestKey */
export async function thread(reader, context, scope, requestKey) {
  try {
    const result = await reader.thread({ context, scope, requestKey });
    // Strict v1 rejects even an extra excerpt on an internal or unknown comment.
    if (!ports['Reader.thread'].result(result)) return fail('PARTIAL');
    if (!result.ok) return result;
    if (!result.data.complete || result.data.requestKey !== requestKey) return fail('PARTIAL');
    /** @type {Map<string,Evidence>} */
    const distinct = new Map();
    for (const item of result.data.evidence) {
      const url = new URL(item.permalink);
      const prior = distinct.get(item.evidenceId);
      if (url.username || url.password || (prior && !isDeepStrictEqual(prior, item))) return fail('PARTIAL');
      distinct.set(item.evidenceId, item);
    }
    const evidence = [...distinct.values()].sort((a, b) =>
      Date.parse(a.at) - Date.parse(b.at) || a.evidenceId.localeCompare(b.evidenceId));
    return ok({ evidence, status: result.data.status });
  } catch {
    return fail('PARTIAL');
  }
}
