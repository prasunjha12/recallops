import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { resolved } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { text, utc } from '../../contracts/schema.mjs';

/** @import { Factories, Storage, Runtime, Store, Context, Args, Reply, PortError } from '../../contracts/ports.mjs' */
/** @import { View } from '../../contracts/model.mjs' */
/** @typedef {Args<'Store.commit'>} Commit */
/** @typedef {Args<'Store.load'>['lookup']} Lookup */

/** @template {PortError<'Store.commit'>} E @param {E} code */
const fail = code => /** @type {const} */ ({ ok: false, error: { code } });
/** @template T @param {T} data */
const ok = data => /** @type {const} */ ({ ok: true, data });

/** @param {...string} parts */
const digest = (...parts) => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
/** @param {string} value */
const normalize = value => value.normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();

/** @param {View} view */
function withdrawal({ recall: { source } }) {
  return JSON.stringify([normalize(source.oldText), normalize(source.affectedVersion)]);
}

/** @param {Context} context @param {View} view @param {string} request */
function reservation(context, view, request) {
  return 'p03:claim:' + digest(context.installationId, withdrawal(view), normalize(request));
}

// Persist only wire data. Array side properties and custom serialization must
// never carry unvalidated fields across the storage boundary.
/** @template T @param {T} raw @param {(value:unknown)=>boolean} guard */
function snapshot(raw, guard) {
  try {
    if (!guard(raw)) return null;
    const copy = JSON.parse(JSON.stringify(raw));
    return guard(copy) && isDeepStrictEqual(copy, raw) ? copy : null;
  } catch {
    return null;
  }
}

/** @param {Commit} entry @param {View|null} before */
function validChange({ context, view, clientId, cursor, runId, claimId }, before) {
  const { recall, events, evidence } = view;
  if (context.actorId !== recall.ownerId || events.some(e => e.actorId !== context.actorId)) return false;
  if (evidence.some(item => {
    const url = new URL(item.permalink);
    return url.username || url.password ||
      !(item.kind === 'page' ? recall.scope.pageIds : recall.scope.requestKeys).includes(item.targetId);
  })) return false;
  if (!before) return !!clientId && !claimId && !runId && !cursor &&
    recall.phase === 'open' && recall.coverage === 'pending' && !view.nextCursor;
  if (recall.phase === 'closed' && (!resolved(before) ||
      !isDeepStrictEqual(before.findings, view.findings) ||
      !isDeepStrictEqual(before.evidence, evidence))) return false;
  if (!runId && before.nextCursor !== view.nextCursor) return false;
  return !clientId && (!cursor || !!runId) &&
    isDeepStrictEqual(before.recall.source, recall.source) &&
    isDeepStrictEqual(before.events, events.slice(0, before.events.length)) &&
    events.slice(before.events.length).every(e => e.revision === recall.revision);
}

/** @param {Storage} storage @param {Context} context */
function history(storage, context) {
  const { installationId, actorId } = context;
  const starts = 'p03:start:' + digest(installationId) + ':';
  /** @param {string} id */
  const index = id => 'p03:index:' + digest(installationId, id);
  /** @param {string} id @param {number} revision */
  const revisionKey = (id, revision) => 'p03:revision:' + digest(installationId, id) + ':' + revision;

  /** @param {string} key @param {View|null} before */
  async function read(key, before) {
    const raw = await storage.get(key);
    if (raw === undefined || raw === null) return null;
    if (!ports['Store.commit'].input(raw) || raw.context.installationId !== installationId ||
        raw.expectedRevision !== (before?.recall.revision ?? 0) ||
        (before && (raw.view.recall.id !== before.recall.id || raw.context.actorId !== actorId)) ||
        !validChange(raw, before)) throw new Error('Invalid history');
    return raw;
  }

  // Starts share a contiguous append log so one create arbitrates BOTH
  // recall ID and owner/client ID. No partially installed uniqueness locks.
  /** @param {Lookup} lookup @param {string} [candidate] */
  async function find(lookup, candidate) {
    if ('recallId' in lookup) {
      const hint = await storage.get(index(lookup.recallId)).catch(() => undefined);
      if (typeof hint === 'number' && Number.isSafeInteger(hint) && hint > 0) {
        const hit = await read(starts + hint, null);
        if (hit?.view.recall.id === lookup.recallId) return { hit, slot: hint };
      }
    }
    let latest = null;
    let conflict = false;
    for (let slot = 1; ; slot++) {
      const hit = await read(starts + slot, null);
      if (!hit) return { hit: latest, slot, conflict };
      if (hit.view.recall.id === candidate) conflict = true;
      if ('recallId' in lookup && hit.view.recall.id === lookup.recallId) return { hit, slot };
      if (hit.context.actorId !== actorId) continue;
      if ('clientId' in lookup && hit.clientId === lookup.clientId) return { hit, slot };
      if ('latest' in lookup) latest = hit;
    }
  }

  /** @param {Commit} first @param {Commit} [pending] */
  async function replay(first, pending) {
    let view = first.view;
    let activeRun;
    let repeated = false;
    for (;;) {
      const next = await read(revisionKey(view.recall.id, view.recall.revision + 1), view);
      if (!next) return { view, activeRun, repeated };
      if (view.recall.phase === 'closed') throw new Error('Invalid history');
      if (next.runId) {
        activeRun = next.runId;
        if (next.runId === pending?.runId && next.cursor === pending.cursor) repeated = true;
      }
      view = next.view;
    }
  }

  /** @param {Commit} entry @param {number} slot */
  async function append(entry, slot) {
    const { id, revision } = entry.view.recall;
    const key = revision === 1 ? starts + slot : revisionKey(id, revision);
    const written = await storage.create(key, entry);
    if (written === false) return false;
    if (written !== true) throw new Error('Unknown write outcome');
    if (revision === 1) {
      try {
        await storage.create(index(id), slot);
      } catch {
        // Only a lookup accelerator. find() can always replay the log.
      }
    }
    return true;
  }
  return { find, replay, append };
}

/** @param {Runtime} runtime @param {string} key */
function token(runtime, key) {
  const at = runtime.now();
  const nonce = runtime.newId();
  return utc(at) && text(nonce) ? { claimId: digest(key, nonce), at } : null;
}

/** @param {Storage} storage @param {Commit} entry @param {View} before */
async function ownsClaim(storage, entry, before) {
  const outcomes = entry.view.findings.filter(f =>
    ['posted', 'uncertain', 'blocked'].includes(f.state) &&
    before.findings.some(old => old.id === f.id && old.targetId === f.targetId && old.state === 'ready'));
  if (outcomes.length !== 1) return false;
  const [finding] = outcomes;
  const held = await storage.get(reservation(entry.context, before, finding.targetId));
  return !!held && typeof held === 'object' &&
    'claimId' in held && held.claimId === entry.claimId &&
    'recallId' in held && held.recallId === before.recall.id &&
    'revision' in held && held.revision === entry.expectedRevision &&
    'findingId' in held && held.findingId === finding.id;
}

/** @type {Factories['createStore']} */
export const createStore = ({ storage, now, newId }) => {
  /** @type {Store['load']} */
  async function load(raw) {
    const args = snapshot(raw, ports['Store.load'].input);
    if (!args) return fail('INVALID');
    try {
      const log = history(storage, args.context);
      const { hit } = await log.find(args.lookup);
      if (!hit) return ok(null);
      if (hit.context.actorId !== args.context.actorId) return fail('DENIED');
      return ok(structuredClone((await log.replay(hit)).view));
    } catch {
      return fail('RETRY');
    }
  }

  /** @param {Commit} raw @returns {Promise<Reply<'Store.commit'>>} */
  async function commit(raw) {
    const entry = snapshot(raw, ports['Store.commit'].input);
    if (!entry) return fail('INVALID');
    const { context, view, expectedRevision, clientId, runId, cursor, claimId } = entry;
    if (view.recall.ownerId !== context.actorId) return fail('DENIED');
    const log = history(storage, context);
    let writing = false;
    try {
      if (!expectedRevision && clientId) {
        if (!validChange(entry, null)) return fail('INVALID');
        for (let attempt = 0; attempt < 4; attempt++) {
          const { hit, slot, conflict } = await log.find({ clientId }, view.recall.id);
          if (hit) return ok(structuredClone((await log.replay(hit)).view));
          if (conflict) return fail('STALE');
          writing = true;
          if (await log.append(entry, slot)) return ok(structuredClone(view));
          writing = false;
        }
        return fail('BUSY');
      }
      const { hit, slot } = await log.find({ recallId: view.recall.id });
      if (!hit) return fail('STALE');
      if (hit.context.actorId !== context.actorId) return fail('DENIED');
      const { view: before, repeated, activeRun } = await log.replay(hit, entry);
      if (before.recall.phase === 'closed' || before.recall.revision !== expectedRevision ||
          repeated || (runId && (cursor !== before.nextCursor || (cursor && activeRun !== runId)))) {
        return fail('STALE');
      }
      if (!validChange(entry, before)) return fail('INVALID');
      if (claimId && !await ownsClaim(storage, entry, before)) return fail('DENIED');
      writing = true;
      return await log.append(entry, slot) ? ok(structuredClone(view)) : fail('STALE');
    } catch {
      return fail(writing ? 'UNCERTAIN' : 'RETRY');
    }
  }

  /** @type {Store['claim']} */
  async function claim(raw) {
    const args = snapshot(raw, ports['Store.claim'].input);
    if (!args) return fail('INVALID');
    const { context, recallId, revision, requestKey, findingId, withdrawalId } = args;
    const current = () => load({ context, lookup: { recallId } });
    const result = await current();
    if (!result.ok) return result;
    const view = result.data;
    if (!view) return fail('DENIED');
    if (view.recall.phase === 'closed' || view.recall.revision !== revision) return fail('STALE');
    if (view.recall.coverage !== 'complete' || !view.recall.scope.requestKeys.includes(requestKey) ||
        !view.findings.some(f => f.id === findingId && f.targetId === requestKey && f.state === 'ready')) {
      return fail('DENIED');
    }
    if (withdrawalId !== withdrawal(view)) return fail('INVALID');
    const key = reservation(context, view, requestKey);
    let writing = false;
    try {
      const ticket = token({ now, newId }, key);
      if (!ticket) return fail('INVALID');
      const { claimId, at } = ticket;
      writing = true;
      const won = await storage.create(key, { claimId, at, recallId, findingId, revision });
      if (won === false) return fail('BUSY');
      if (won !== true) return fail('UNCERTAIN');
      // A racing decision can invalidate approval. Never release the key.
      const check = await current();
      if (!check.ok) return fail('UNCERTAIN');
      if (check.data?.recall.revision !== revision) return fail('STALE');
      return ok({ claimId });
    } catch {
      return fail(writing ? 'UNCERTAIN' : 'RETRY');
    }
  }
  return { load, commit, claim };
};
