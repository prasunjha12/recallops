import { results, validateCommand } from '../../../contracts/client.mjs';

/** @import { Client, Input, Output } from '../../../contracts/client.mjs' */
/** @import { View } from '../../../contracts/model.mjs' */

// A bridge call can outlive History. A quick return to the same workspace
// must not start a second scan while the first invocation is settling.
const running = new WeakSet();

/** Count saved targets for this run only. Cursors are opaque and a target
 * can produce no findings, or already have findings from an earlier run.
 * @param {View} view */
export function scanProgress(view) {
  const { scope, coverage } = view.recall;
  const total = scope.requestKeys.length + scope.pageIds.length;
  const steps = view.events.filter(event => event.action === 'scan');
  const runId = steps.at(-1)?.externalId;
  const completed = coverage === 'complete' ? total
    : runId ? steps.filter(event => event.externalId === runId).length
    : view.nextCursor && steps.length ? 1 : 0;
  return { total, completed, runId };
}

/** The selected targets and their order must stay fixed across a scan.
 * @param {View['recall']['scope']} scope */
function scopeKey({ projectKey, requestKeys, spaceId, pageIds, from, to }) {
  return JSON.stringify([projectKey, requestKeys, spaceId, pageIds, from, to]);
}

/**
 * @param {object} options
 * @param {Client} options.client
 * @param {View} options.view
 * @param {string} options.runId
 * @param {()=>boolean} options.active
 * @param {(command:Input<'scan'>)=>void} options.onCommand
 * @param {(saved:View)=>void} options.onProgress
 * @returns {Promise<Output<'scan'> | null>}
 */
export async function scanTargets({ client, view, runId, active, onCommand, onProgress }) {
  if (running.has(client)) return { ok: false, error: { code: 'BUSY' } };
  running.add(client);
  try {
    const { total, completed } = scanProgress(view);
    const recallId = view.recall.id;
    const selection = scopeKey(view.recall.scope);
    const seen = new Set();
    for (let index = view.nextCursor ? completed : 0; index < total; index++) {
      if (!active()) return null;
      const cursor = view.nextCursor;
      if (cursor) seen.add(cursor);
      const command = { recallId, revision: view.recall.revision, runId, ...(cursor && { cursor }) };
      const valid = validateCommand('scan', command, view);
      if (!valid.ok) return valid;
      onCommand(command);
      const reply = await client.scan(command);
      if (!active()) return null;
      if (!results.scan(reply)) throw new Error('Invalid scan result');
      if (!reply.ok) return reply;

      const next = reply.data;
      const { recall, nextCursor } = next;
      const event = next.events.at(-1);
      if (recall.id !== recallId || recall.phase !== 'open' || recall.revision !== command.revision + 1 ||
          scopeKey(recall.scope) !== selection || recall.coverage === 'pending' ||
          next.events.length !== view.events.length + 1 || event?.action !== 'scan' || event.revision !== recall.revision ||
          (event.externalId !== undefined && event.externalId !== runId) ||
          (nextCursor && (seen.has(nextCursor) || index + 1 >= total))) {
        return { ok: false, error: { code: 'STALE' } };
      }
      if (!nextCursor) return reply;

      // A target read failure can be saved as a gap alongside a valid cursor.
      // Stop on a new failure, but allow an explicit resume past a known gap.
      const newGap = recall.gaps.some(gap => gap !== 'in-progress' && gap !== 'interrupted' &&
        (!cursor || !view.recall.gaps.includes(gap)));
      if (newGap) return reply;
      onProgress(next);
      view = next;
    }
    return { ok: false, error: { code: 'STALE' } };
  } finally {
    running.delete(client);
  }
}
