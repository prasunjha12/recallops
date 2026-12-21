import { setImmediate as tick } from 'node:timers/promises';
import { expect, test, vi } from 'vitest';
import { ports } from '../../contracts/ports.mjs';
import { correctionText, tally } from '../../contracts/model.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { epoch, keys, source } from '../../fixtures/v1.mjs';
import { createStore } from '../../src/storage/index.js';

const context = { installationId: 'tenant-one', actorId: 'owner-one' };
const other = { ...context, installationId: 'tenant-two' };
const stranger = { ...context, actorId: 'owner-two' };
const ok = data => ({ ok: true, data });
const fail = code => ({ ok: false, error: { code } });
const latest = { latest: true };
const keyOf = (db, type) => [...db.rows.keys()].filter(k => k.startsWith('p03:' + type + ':'));

function database() {
  const rows = new Map();
  let id = 0;
  const storage = {
    async get(key) {
      await tick();
      return structuredClone(rows.get(key));
    },
    async create(key, value) {
      await tick();
      if (rows.has(key)) return false;
      rows.set(key, structuredClone(value));
      return true;
    }
  };
  return { rows, storage, fresh: () => createStore({ storage, now: () => epoch, newId: () => 'id-' + ++id }) };
}

// All contenders reach the actual write before any can win.
function barrier(db, type, broken) {
  const gate = Promise.withResolvers();
  let count = 0;
  const create = db.storage.create;
  db.storage.create = async (key, value) => {
    if (!key.startsWith('p03:' + type + ':')) return create(key, value);
    const absent = !db.rows.has(key);
    if (++count === 20) gate.resolve();
    await gate.promise;
    const result = await create(key, value);
    return broken ? absent : result;
  };
}

function interrupt(db, type, after) {
  const original = db.storage.create;
  db.storage.create = async (key, value) => {
    if (!key.startsWith('p03:' + type + ':')) return original(key, value);
    db.storage.create = original;
    if (after) await original(key, value);
    throw new Error('PRIVATE-CANARY');
  };
}

function scenario(id = 'recall-one', actor = context, changes = {}, scenario = 'review') {
  const view = createFakes({ scenario, context: actor }).view;
  view.recall.id = id;
  Object.assign(view.recall.source, changes);
  for (const event of view.events) event.recallId = id;
  for (const f of view.findings) if (f.state === 'ready') f.draft = correctionText(view.recall.source);
  const initial = structuredClone(view);
  Object.assign(initial.recall, { revision: 1, coverage: 'pending', gaps: [] });
  delete initial.nextCursor;
  initial.events = initial.events.slice(0, 1);
  initial.findings = [];
  initial.evidence = [];
  initial.counts = tally([]);
  const start = { context: actor, expectedRevision: 0, clientId: 'client-' + id, view: initial };
  const scan = { context: actor, expectedRevision: 1, runId: 'first', view };
  const lookup = { recallId: id };
  const load = (db, query = lookup) => db.fresh().load({ context: actor, lookup: query });
  const seed = async db => {
    expect(await db.fresh().commit(start)).toEqual(ok(initial));
    expect(await db.fresh().commit(scan)).toEqual(ok(view));
  };
  const claim = { context: actor, recallId: id, revision: 2, requestKey: keys.A, findingId: 'A',
    withdrawalId: JSON.stringify([source().oldText.toLowerCase(), '4.2']) };
  return { start, scan, claim, load, seed, view };
}

function advance(view, id = 'event-next') {
  const next = structuredClone(view);
  const expectedRevision = next.recall.revision++;
  next.events.push({ ...next.events.at(-1), revision: expectedRevision + 1, id });
  return { context, view: next, expectedRevision };
}

test('empty, by ID, latest start, client replay and detached results', async () => {
  expect.assertions(10);
  const db = database();
  const a = scenario();
  const b = scenario('second');
  expect(await a.load(db, latest)).toEqual(ok(null));
  await a.seed(db);
  expect(await db.fresh().commit(b.start)).toEqual(ok(b.start.view));
  const next = advance(a.view);
  expect(await db.fresh().commit(next)).toEqual(ok(next.view));
  expect(await a.load(db, latest)).toEqual(ok(b.start.view));
  expect(await a.load(db, { clientId: a.start.clientId })).toEqual(ok(next.view));
  const replay = await db.fresh().commit(a.start);
  expect(replay).toEqual(ok(next.view));
  replay.data.events.length = 0;
  expect(await a.load(db)).toEqual(ok(next.view));
  expect(await db.fresh().commit({ ...a.start, clientId: 'new' })).toEqual(fail('STALE'));
});

test('twenty simultaneous starts with different proposed IDs converge', async () => {
  expect.assertions(4);
  const db = database();
  barrier(db, 'start');
  const results = await Promise.all(Array.from({ length: 20 }, (_, i) =>
    db.fresh().commit({ ...scenario('candidate-' + i).start, clientId: 'once' })));
  expect(results.every(r => r.ok)).toBe(true);
  expect(results.every(r => r.data.recall.id === results[0].data.recall.id)).toBe(true);
  expect(keyOf(db, 'start')).toHaveLength(1);
  expect(await scenario().load(db, { clientId: 'once' })).toEqual(results[0]);
});

for (const type of ['revision', 'claim']) {
  for (const broken of [false, true]) {
    test(type + (broken ? ' negative control detects a non-atomic adapter' : ' has one winner across 20 instances'), async () => {
      expect.assertions(6);
      const db = database();
      const a = scenario();
      await a.seed(db);
      barrier(db, type, broken);
      const revision = type === 'revision';
      const results = await Promise.all(Array.from({ length: 20 }, (_, i) => revision
        ? db.fresh().commit(advance(a.view, 'attempt-' + i)) : db.fresh().claim(a.claim)));
      const winners = results.filter(r => r.ok);
      expect(results.every(r => ports[revision ? 'Store.commit' : 'Store.claim'].result(r))).toBe(true);
      expect(winners).toHaveLength(broken ? 20 : 1);
      expect(results.filter(r => r.error?.code === (revision ? 'STALE' : 'BUSY'))).toHaveLength(broken ? 0 : 19);
      if (revision) expect(winners).toContainEqual(await a.load(db));
      else expect(keyOf(db, 'claim')).toHaveLength(1);
    });
  }
}

test('tenant partition, creator checks, independent owner clients and shared tenant claims', async () => {
  expect.assertions(17);
  const db = database();
  const a = scenario();
  const b = scenario(undefined, other);
  const c = scenario('third', stranger);
  await a.seed(db);
  expect(await b.load(db)).toEqual(ok(null));
  expect(await db.fresh().claim(b.claim)).toEqual(fail('DENIED'));
  expect(await db.fresh().commit({ ...advance(a.view), context: other })).toEqual(fail('STALE'));
  await b.seed(db);
  expect(await db.fresh().load({ context: stranger, lookup: { recallId: a.claim.recallId } })).toEqual(fail('DENIED'));
  expect(await c.load(db, latest)).toEqual(ok(null));
  expect(await c.load(db, { clientId: a.start.clientId })).toEqual(ok(null));
  const forged = advance(a.view);
  forged.view.recall.ownerId = stranger.actorId;
  expect(await db.fresh().commit({ ...forged, context: stranger })).toEqual(fail('DENIED'));
  expect(await db.fresh().claim({ ...a.claim, context: stranger })).toEqual(fail('DENIED'));
  c.start.clientId = a.start.clientId;
  await c.seed(db);
  expect((await db.fresh().claim(a.claim)).ok).toBe(true);
  expect((await db.fresh().claim(b.claim)).ok).toBe(true);
  expect(await db.fresh().claim(c.claim)).toEqual(fail('BUSY'));
});

test('NFC, casing and whitespace converge across runs, recalls and replacements', async () => {
  expect.assertions(14);
  const db = database();
  const a = scenario('one', context, { oldText: '  CAFe\u0301\t SYNC ', affectedVersion: ' V  1 ' });
  const b = scenario('two', context, { oldText: 'Café sync', affectedVersion: 'v 1', replacement: 'Updated' });
  const c = scenario('three', context, { oldText: 'Café sync', affectedVersion: 'v 2' });
  const identity = '["café sync","v 1"]';
  for (const item of [a, b, c]) await item.seed(db);
  expect(await db.fresh().claim(a.claim)).toEqual(fail('INVALID'));
  expect((await db.fresh().claim({ ...a.claim, withdrawalId: identity })).ok).toBe(true);
  expect(await db.fresh().claim({ ...b.claim, withdrawalId: identity })).toEqual(fail('BUSY'));
  const rescan = { ...advance(b.view), runId: 'second' };
  expect((await db.fresh().commit(rescan)).ok).toBe(true);
  expect(await db.fresh().claim({ ...b.claim, revision: 3, withdrawalId: identity })).toEqual(fail('BUSY'));
  expect((await db.fresh().claim({ ...c.claim, withdrawalId: '["café sync","v 2"]' })).ok).toBe(true);
  expect(await db.fresh().claim({ ...a.claim, requestKey: keys.B, withdrawalId: identity })).toEqual(fail('DENIED'));
  expect(keyOf(db, 'claim')).toHaveLength(2);
});

test('two ready requests reserve independently, a foreign claim cannot commit', async () => {
  expect.assertions(9);
  const db = database();
  const a = scenario();
  const second = a.view.findings.find(f => f.id === 'B');
  Object.assign(second, a.view.findings[0], { id: 'B', targetId: keys.B, evidenceIds: ['b1'] });
  a.view.evidence.find(e => e.evidenceId === 'b1').excerpt = source().oldText;
  a.view.counts = tally(a.view.findings);
  await a.seed(db);
  const first = await db.fresh().claim(a.claim);
  expect(first.ok).toBe(true);
  expect((await db.fresh().claim({ ...a.claim, findingId: 'B', requestKey: keys.B })).ok).toBe(true);
  const next = advance(a.view);
  const advice = next.view.findings[0];
  delete advice.draft;
  delete advice.draftId;
  advice.state = 'uncertain';
  next.view.counts = tally(next.view.findings);
  Object.assign(next.view.events.at(-1), { action: 'uncertain', findingId: 'A' });
  expect(await db.fresh().commit({ ...next, claimId: 'forged' })).toEqual(fail('DENIED'));
  expect((await db.fresh().commit({ ...next, ...first.data })).ok).toBe(true);
  expect(await a.load(db)).toEqual(ok(next.view));
  expect(await db.fresh().claim({ ...a.claim, revision: 3, findingId: 'B', requestKey: keys.B })).toEqual(fail('BUSY'));
  expect(await db.fresh().claim(a.claim)).toEqual(fail('STALE'));
});

test('interrupted scan retains progress, rejects wrong run and replays without new events', async () => {
  expect.assertions(10);
  const db = database();
  const a = scenario(undefined, context, {}, 'paging');
  await a.seed(db);
  expect(await a.load(db)).toEqual(ok(a.view));
  const step = { ...advance(a.view), cursor: a.view.nextCursor, runId: 'first' };
  delete step.view.nextCursor;
  Object.assign(step.view.recall, { coverage: 'complete', gaps: [] });
  expect(await db.fresh().commit({ ...step, runId: 'wrong' })).toEqual(fail('STALE'));
  interrupt(db, 'revision', true);
  expect(await db.fresh().commit(step)).toEqual(fail('UNCERTAIN'));
  expect(await db.fresh().commit(step)).toEqual(fail('STALE'));
  expect(await db.fresh().commit({ ...advance(step.view, 'again'), runId: 'first' })).toEqual(fail('STALE'));
  expect(await a.load(db)).toEqual(ok(step.view));
  expect((await db.fresh().commit(a.start)).data.events).toEqual(step.view.events);
  expect(keyOf(db, 'revision')).toHaveLength(2);
});

test('lost start acknowledgment, missing and stale derived pointers recover from durable starts', async () => {
  expect.assertions(8);
  const db = database();
  const a = scenario();
  interrupt(db, 'start', true);
  expect(await db.fresh().commit(a.start)).toEqual(fail('UNCERTAIN'));
  expect(await a.load(db)).toEqual(ok(a.start.view));
  expect(await db.fresh().commit(a.start)).toEqual(ok(a.start.view));
  const b = scenario('second');
  interrupt(db, 'index', false);
  await b.seed(db);
  expect(await b.load(db)).toEqual(ok(b.view));
  const c = scenario('third');
  await db.fresh().commit(c.start);
  db.rows.set(keyOf(db, 'index')[0], 1);
  expect(await c.load(db)).toEqual(ok(c.start.view));
  expect(await b.load(db, { clientId: b.start.clientId })).toEqual(ok(b.view));
});

test('uncertain claim stays held after acknowledgment loss and a rescan', async () => {
  expect.assertions(7);
  const db = database();
  const a = scenario();
  await a.seed(db);
  interrupt(db, 'claim', true);
  expect(await db.fresh().claim(a.claim)).toEqual(fail('UNCERTAIN'));
  expect(await db.fresh().claim(a.claim)).toEqual(fail('BUSY'));
  expect((await db.fresh().commit({ ...advance(a.view), runId: 'again' })).ok).toBe(true);
  expect(await db.fresh().claim({ ...a.claim, revision: 3 })).toEqual(fail('BUSY'));
  expect(keyOf(db, 'claim')).toHaveLength(1);
});

test('read outage, failed write, malformed storage and non-boolean create fail closed', async () => {
  expect.assertions(9);
  const db = database();
  const a = scenario();
  await a.seed(db);
  const get = db.storage.get;
  db.storage.get = async () => { throw new Error('offline'); };
  expect(await a.load(db)).toEqual(fail('RETRY'));
  expect(await db.fresh().commit(advance(a.view))).toEqual(fail('RETRY'));
  expect(await db.fresh().claim(a.claim)).toEqual(fail('RETRY'));
  db.storage.get = get;
  interrupt(db, 'revision', false);
  expect(await db.fresh().commit(advance(a.view))).toEqual(fail('UNCERTAIN'));
  expect(await a.load(db)).toEqual(ok(a.view));
  db.storage.create = async () => undefined;
  expect(await db.fresh().claim(a.claim)).toEqual(fail('UNCERTAIN'));
  db.rows.set(keyOf(db, 'revision')[0], {});
  expect(await a.load(db)).toEqual(fail('RETRY'));
});

test('closed history is immutable, stale and rewritten events fail', async () => {
  expect.assertions(11);
  const db = database();
  const a = scenario();
  await a.seed(db);
  const invalid = advance(a.view);
  invalid.view.events[0].reason = 'rewrite';
  expect(await db.fresh().commit(invalid)).toEqual(fail('INVALID'));
  const close = advance(a.view);
  close.view.recall.phase = 'closed';
  expect(await db.fresh().commit(close)).toEqual(fail('INVALID'));
  close.view.findings = [];
  close.view.counts = tally([]);
  close.view.events.at(-1).action = 'close';
  expect(await db.fresh().commit(close)).toEqual(fail('INVALID'));
  const clean = scenario('clean');
  clean.view.findings = clean.view.findings.filter(f => f.state === 'excluded');
  clean.view.counts = tally(clean.view.findings);
  await clean.seed(db);
  const final = advance(clean.view);
  final.view.recall.phase = 'closed';
  final.view.events.at(-1).action = 'close';
  expect(await db.fresh().commit(final)).toEqual(ok(final.view));
  expect(await db.fresh().commit(advance(final.view, 'mutate'))).toEqual(fail('STALE'));
  expect(await db.fresh().claim({ ...clean.claim, revision: 3 })).toEqual(fail('STALE'));
  expect(await clean.load(db)).toEqual(ok(final.view));
});

test('malformed and private data never reach storage or logs', async () => {
  expect.assertions(17);
  const spies = ['log', 'warn', 'error', 'info', 'debug'].map(name => vi.spyOn(console, name).mockImplementation(() => {}));
  try {
    const db = database();
    const a = scenario();
    expect(await db.fresh().commit({ ...a.start, expectedRevision: 1 })).toEqual(fail('INVALID'));
    expect(await db.fresh().commit({ ...a.start, actorId: 'forged' })).toEqual(fail('INVALID'));
    expect(await db.fresh().load({ context, lookup: { ...latest, actorId: 'forged' } })).toEqual(fail('INVALID'));
    expect(await db.fresh().claim({ ...a.claim, body: 'PRIVATE-CANARY' })).toEqual(fail('INVALID'));
    await a.seed(db);
    const size = db.rows.size;
    for (const patch of [{ excerpt: 'PRIVATE-CANARY' }, { body: 'PRIVATE-CANARY' },
      { permalink: 'https://user:secret@example.invalid' }, { raw: { token: 'secret' } }]) {
      const next = advance(a.view);
      Object.assign(next.view.evidence.find(e => e.visibility === 'internal'), patch);
      expect(await db.fresh().commit(next)).toEqual(fail('INVALID'));
    }
    expect(db.rows.size).toBe(size);
    interrupt(db, 'claim', true);
    expect(await db.fresh().claim(a.claim)).toEqual(fail('UNCERTAIN'));
    expect(JSON.stringify([...db.rows])).not.toMatch(/PRIVATE-CANARY|secret/);
    expect([...db.rows.keys()].every(k => /^p03:(start|index|revision|claim):[a-f0-9]{64}(:\d+)?$/.test(k))).toBe(true);
    expect([...db.rows.keys()].join()).not.toMatch(/tenant-one|owner-one|DEMO|recall-one|sync/i);
    expect(spies.flatMap(s => s.mock.calls)).toHaveLength(0);
    expect(keyOf(db, 'claim')).toHaveLength(1);
  } finally {
    spies.forEach(s => s.mockRestore());
  }
});

test('a decision racing reservation invalidates approval without freeing the claim', async () => {
  expect.assertions(5);
  const db = database();
  const a = scenario();
  await a.seed(db);
  const create = db.storage.create;
  db.storage.create = async (key, value) => {
    if (key.startsWith('p03:claim:')) {
      db.storage.create = create;
      expect((await db.fresh().commit(advance(a.view))).ok).toBe(true);
    }
    return create(key, value);
  };
  expect(await db.fresh().claim(a.claim)).toEqual(fail('STALE'));
  expect(await db.fresh().claim({ ...a.claim, revision: 3 })).toEqual(fail('BUSY'));
});
