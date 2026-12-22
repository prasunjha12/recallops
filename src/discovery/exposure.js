import { isSource } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { validTargets } from './search.js';

/** @import { Args, Reader, Reply } from '../../contracts/ports.mjs' */
/** @import { Source } from '../../contracts/model.mjs' */
/** @typedef {Extract<Reply<'Reader.thread'>, {ok:true}>['data']} History */

/**
 * Reader.pages takes Scope only. Exclude the pinned source before offering
 * candidates for selection. Preserve every gap and cursor from discovery.
 * @param {{source:Source, result:Reply<'Reader.pages'>}} input
 * @returns {Reply<'Reader.pages'>}
 */
export function copyCandidates({ source, result }) {
  if (!isSource(source) || !ports['Reader.pages'].result(result)) return { ok: false, error: { code: 'INVALID' } };
  if (source.mode === 'manual') return { ok: false, error: { code: 'BLOCKED' } };
  if (!result.ok) return result;
  const { data } = result;
  return { ok: true, data: { ...data, ids: data.ids.filter(id => id !== source.pageId) } };
}

/**
 * Run only after a candidate has been selected and authorized. Search metadata
 * bounds the candidates, but only comment instants can establish exposure.
 * Give B03 the entire history, including later corrections and earlier context.
 * @param {Args<'Reader.thread'> & {reader:Pick<Reader,'thread'>}} input
 * @returns {Promise<import('../../contracts/client.mjs').Result<{history:History, exposureIds:string[]}>>}
 */
export async function readExposure({ reader, ...input }) {
  const port = ports['Reader.thread'];
  if (!port.input(input)) return { ok: false, error: { code: 'INVALID' } };
  const { scope, requestKey } = input;
  if (input.context.actorId === 'unidentified' || !validTargets(scope) || !scope.requestKeys.includes(requestKey)) {
    return { ok: false, error: { code: 'DENIED' } };
  }
  let result;
  try {
    result = await reader.thread(input);
  } catch {
    return { ok: false, error: { code: 'RETRY' } };
  }
  if (!port.result(result)) return { ok: false, error: { code: 'PARTIAL' } };
  if (!result.ok) return result;
  const history = result.data;
  if (!history.complete || history.requestKey !== requestKey) return { ok: false, error: { code: 'PARTIAL' } };
  const from = Date.parse(scope.from);
  const to = Date.parse(scope.to);
  /** @type {Set<string>} */
  const exposureIds = new Set();
  for (const item of history.evidence) {
    const at = Date.parse(item.at);
    if (item.visibility === 'public' && from <= at && at < to) exposureIds.add(item.evidenceId);
  }
  return { ok: true, data: { history, exposureIds: [...exposureIds] } };
}
