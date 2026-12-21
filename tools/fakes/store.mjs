import { fail, ok } from './boundary.mjs';

/** @typedef {import('../../contracts/model.mjs').View} View */
/** @typedef {import('../../contracts/ports.mjs').Context} Context */

/** @param {string} text */
const normalize = text => text.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();

/** @param {View['recall']['source']} source */
export function withdrawalId(source) {
  return JSON.stringify([normalize(source.oldText), normalize(source.affectedVersion)]);
}

/** @param {string[]} parts */
async function digest(parts) {
  const bytes = new TextEncoder().encode(JSON.stringify(parts.map(normalize)));
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, n => n.toString(16).padStart(2, '0')).join('');
}

/** @param {View|null} initial
 * @param {ReturnType<typeof import('./boundary.mjs').boundary>['port']} port */
export function ledger(initial, port) {
  /** @type {Map<string, View>} */
  const views = new Map();
  const clients = new Map();
  /** @type {Map<string, {id:string, requestKey:string, recallId:string, findingId:string, revision:number, used:boolean}>} */
  const claims = new Map();
  let claimSequence = 0;
  /** @param {string} id */
  function claimById(id) {
    const claim = claims.get(id.split('.')[0]);
    return claim?.id === id ? claim : undefined;
  }
  let latest = initial?.recall.id;
  if (initial) {
    views.set(initial.recall.id, initial);
    clients.set('start-1', initial.recall.id);
  }
  /** @param {string} id */
  const current = id => views.get(id);
  /** @type {import('../../contracts/ports.mjs').Store} */
  const store = {
    load: port('Store.load', ({ lookup }) => {
      const id = 'latest' in lookup ? latest : 'clientId' in lookup
        ? clients.get(lookup.clientId) : lookup.recallId;
      return ok(id ? current(id) ?? null : null);
    }),
    commit: port('Store.commit', ({ context, expectedRevision, view, clientId, claimId }) => {
      const { id, ownerId } = view.recall;
      const old = current(id);
      if (context.actorId !== ownerId) return fail('DENIED');
      if (claimId) {
        const claim = claimById(claimId);
        if (claim?.recallId !== id) return fail('DENIED');
        if (claim.revision !== expectedRevision) return fail('STALE');
      }
      if (!expectedRevision && clientId && clients.has(clientId)) return ok(current(clients.get(clientId)));
      if ((old?.recall.revision ?? 0) !== expectedRevision || old?.recall.phase === 'closed') {
        return fail('STALE');
      }
      if (!expectedRevision) {
        clients.set(clientId, id);
        latest = id;
      }
      // Other senders can use this Store without our Writer. Keep their possible
      // sends reserved too, but invalidate unsent approvals on a competing commit.
      for (const [key, claim] of claims) {
        if (claim.recallId !== id || claim.used) continue;
        const outcome = view.findings.find(f => f.id === claim.findingId)?.state;
        if (claim.id === claimId && (outcome === 'posted' || outcome === 'uncertain')) claim.used = true;
        else claims.delete(key);
      }
      views.set(id, view);
      return ok(view);
    }),
    claim: port('Store.claim', async ({ context, withdrawalId: identity, requestKey, recallId,
      findingId, revision }) => {
      const key = await digest([context.installationId, identity, requestKey]);
      // No await between checking the current revision and reserving the key.
      const view = current(recallId);
      if (!view || !view.findings.some(f => f.id === findingId && f.targetId === requestKey) ||
          !view.recall.scope.requestKeys.includes(requestKey)) return fail('DENIED');
      if (view.recall.revision !== revision || view.recall.phase === 'closed') return fail('STALE');
      if (claims.has(key)) return fail('BUSY');
      // Keep the deduplication key stable without reviving an earlier approval.
      const claimId = `${key}.${++claimSequence}`;
      claims.set(key, { id: claimId, recallId, requestKey, findingId, revision, used: false });
      return ok({ claimId });
    })
  };
  return { store, current, claimById, latest: () => latest ? current(latest) : null };
}
