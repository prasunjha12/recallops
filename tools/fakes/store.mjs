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
  /** @type {Map<string, {requestKey:string, recallId:string, used:boolean}>} */
  const claims = new Map();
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
      if (context.actorId !== ownerId || (claimId && claims.get(claimId)?.recallId !== id)) {
        return fail('DENIED');
      }
      if (!expectedRevision && clientId && clients.has(clientId)) return ok(current(clients.get(clientId)));
      if ((old?.recall.revision ?? 0) !== expectedRevision || old?.recall.phase === 'closed') {
        return fail('STALE');
      }
      if (!expectedRevision) {
        clients.set(clientId, id);
        latest = id;
      }
      views.set(id, view);
      return ok(view);
    }),
    claim: port('Store.claim', async ({ context, withdrawalId: identity, requestKey, recallId,
      findingId, revision }) => {
      const claimId = await digest([context.installationId, identity, requestKey]);
      // No await between checking the current revision and reserving the key.
      const view = current(recallId);
      if (!view || !view.findings.some(f => f.id === findingId && f.targetId === requestKey) ||
          !view.recall.scope.requestKeys.includes(requestKey)) return fail('DENIED');
      if (view.recall.revision !== revision || view.recall.phase === 'closed') return fail('STALE');
      if (claims.has(claimId)) return fail('BUSY');
      claims.set(claimId, { recallId, requestKey, used: false });
      return ok({ claimId });
    })
  };
  return { store, current, claims, latest: () => latest ? current(latest) : null };
}
