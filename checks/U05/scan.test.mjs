import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakes } from '../../tools/fakes/index.mjs';
import { scanProgress, scanTargets } from '../../src/frontend/history/scan.mjs';

const context = { installationId: 'local', actorId: 'reviewer' };

// Model a server that commits one scan event per selected target.
function fixture() {
  const { view } = createFakes({ scenario: 'review', context });
  const commands = [];
  const saved = [];
  const options = {
    view, runId: 'rescan', active: () => true,
    onCommand: command => commands.push(command),
    onProgress: next => saved.push(next),
    client: { scan: async () => ({ ok: true, data: advance() }) }
  };
  function advance() {
    const next = structuredClone(saved.at(-1) ?? view);
    const revision = ++next.recall.revision;
    next.recall.coverage = 'partial';
    next.recall.gaps = ['in-progress'];
    next.nextCursor = 'opaque-' + revision;
    next.events.push({ ...next.events.at(-1), id: 'step-' + revision, revision,
      action: 'scan', reason: 'partial', externalId: options.runId });
    return next;
  }
  return { options, advance, commands, saved };
}

test('duplicate or cancelled scans cannot publish progress or launch another step', async () => {
  const { options, commands, saved, advance } = fixture();
  const gate = Promise.withResolvers();
  options.client.scan = () => gate.promise;
  let active = true;
  options.active = () => active;
  const pending = scanTargets(options);
  assert.equal((await scanTargets(options)).error.code, 'BUSY');
  active = false;
  gate.resolve({ ok: true, data: advance() });
  assert.equal(await pending, null);
  assert.equal(commands.length, 1);
  assert.equal(saved.length, 0);
});

test('a repeated cursor, stale revision, wrong run or changed scope stops at the last saved view', async () => {
  for (const invalid of [
    (next, previous) => { next.nextCursor = previous.nextCursor; },
    next => { next.recall.revision--; next.events.at(-1).revision--; },
    next => { next.events.at(-1).externalId = 'other'; },
    next => { next.recall.scope.requestKeys.reverse(); }
  ]) {
    const { options, commands, saved, advance } = fixture();
    options.client.scan = async () => {
      const next = advance();
      if (commands.length === 2) invalid(next, saved[0]);
      return { ok: true, data: next };
    };
    assert.equal((await scanTargets(options)).error.code, 'STALE');
    assert.equal(commands.length, 2);
    assert.equal(saved.length, 1);
    assert.deepEqual(scanProgress(saved[0]), { total: 3, completed: 1, runId: 'rescan' });
  }
});

test('a blank cursor fails response validation before publishing the view', async () => {
  const { options, advance, commands, saved } = fixture();
  options.client.scan = async () => ({ ok: true, data: { ...advance(), nextCursor: ' ' } });
  await assert.rejects(scanTargets(options), /Invalid scan result/);
  assert.equal(commands.length, 1);
  assert.equal(saved.length, 0);
});

test('even unique cursors cannot exceed the selected target count', async () => {
  const { options, commands, saved } = fixture();
  assert.equal((await scanTargets(options)).error.code, 'STALE');
  assert.equal(commands.length, 3);
  assert.equal(saved.length, 2);
});

test('a newly unread target pauses with a saved cursor for manual recovery', async () => {
  const { options, commands, advance } = fixture();
  const next = advance();
  next.recall.gaps.push('unread-1');
  options.client.scan = async () => ({ ok: true, data: next });
  const result = await scanTargets(options);
  assert.equal(result.data, next);
  assert.equal(commands.length, 1);
});

test('server errors interrupt continuation without automatic retries', async () => {
  for (const code of ['DENIED', 'RETRY', 'STALE', 'BUSY', 'BLOCKED', 'PARTIAL', 'INVALID', 'UNCERTAIN']) {
    const { options, commands, saved, advance } = fixture();
    const failure = { ok: false, error: { code } };
    options.client.scan = async () => commands.length === 1 ? { ok: true, data: advance() } : failure;
    assert.equal(await scanTargets(options), failure);
    assert.equal(commands.length, 2);
    assert.equal(saved.length, 1);
  }
});
