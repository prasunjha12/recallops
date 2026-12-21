import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test, after } from 'node:test';
import { examples, review } from '../../contracts/examples.mjs';
import { isClient, methods, results } from '../../contracts/client.mjs';
import { ports } from '../../contracts/ports.mjs';
import { counterKeys, routes } from '../../contracts/ui.mjs';
import { createStub } from '../../tools/base/stub.mjs';
import { context, isScenario, observeClient, routeFor, scenarios, startSession } from '../../tools/base/session.mjs';
import viteConfig from '../../vite.config.mjs';
import { checkGraph, compile } from '../../tools/base/production.mjs';

let assertions = 0;
function equal(actual, expected) {
  assert.deepStrictEqual(actual, expected);
  assertions++;
}
function rejects(fn, pattern) {
  assert.throws(fn, pattern);
  assertions++;
}
after(() => console.log(`F02 v1 · ${assertions} assertions · fixtures only`));

test('single approved Forge identity and native entry points', () => {
  const manifest = readFileSync('manifest.yml', 'utf8');
  equal(manifest.match(/ari:cloud:ecosystem::app\/[^\s]+/g),
    ['ari:cloud:ecosystem::app/05071810-c3c6-4686-8660-b65d23368cc3']);
  for (const expected of ['jira:globalPage:', 'render: native', 'handler: index.handler',
    'path: src/frontend/index.jsx', 'name: nodejs26.x', 'function: resolver']) {
    equal(manifest.includes(expected), true);
  }
});

test('all routes and scenario names are known, arbitrary input never selects a module', () => {
  for (const route of routes) equal(routeFor(route), route);
  equal(routeFor('/'), '/dashboard');
  equal(routeFor('/../tools/probes'), '/dashboard');
  equal(Object.keys(scenarios), ['empty', 'review', 'paging', 'denied', 'stale',
    'rate-limit', 'blocked', 'uncertain', 'manual', 'verified']);
  for (const name of [null, 'constructor', '__proto__', 'live']) equal(isScenario(name), false);
});

test('CreateFakes receives exactly the v1 options and starts with a valid client and zero counts', () => {
  for (const scenario of Object.keys(scenarios)) {
    const instance = startSession(options => {
      equal(options, { scenario, context: { actorId: 'reviewer', installationId: 'preview' } });
      return createStub(options);
    }, scenario);
    equal(isClient(instance.client), true);
    equal(results.get({ ok: true, data: instance.view }), true);
    equal(Object.keys(instance.calls), counterKeys);
    equal(Object.values(instance.calls), Array(19).fill(0));
  }
  const valid = createStub({ scenario: 'empty', context });
  for (const invalid of [{ client: {} }, { view: {} }, { calls: {} }, { calls: { ...valid.calls, 'Client.get': 1 } }]) {
    rejects(() => startSession(() => ({ ...valid, ...invalid }), 'empty'), /Invalid v1 preview/);
  }
});

test('temporary snapshots distinguish reading, paging, blocked, uncertain and verified states', async () => {
  const session = scenario => startSession(createStub, scenario);
  equal(session('empty').view, null);
  equal(session('denied').view, null);
  equal(session('paging').view.nextCursor, 'next');
  equal(session('verified').view.counts.verified, 1);
  for (const name of ['stale', 'blocked', 'uncertain']) {
    const preview = session(name);
    if (name !== 'stale') equal(preview.view.findings[0].state, name);
    equal((await preview.client.approve(examples.approve)).error.code, name.toUpperCase());
    equal(preview.calls['Writer.publicReply'], 0);
  }
});

test('each client and port counts once, including failures, with no implicit writer call', async () => {
  const preview = startSession(createStub, 'review');
  for (const name of methods) {
    const result = await preview.client[name](examples[name]);
    equal(results[name](result), true);
    equal(result.ok, name === 'get');
    equal(preview.calls['Client.' + name], 1);
  }
  equal(preview.calls['Writer.publicReply'], 0);
  const adapters = {
    ...preview.services, writer: preview.writer, scanner: preview.scanner, sender: preview.sender
  };
  for (const [key, contract] of Object.entries(ports)) {
    const [group, method] = key.split('.');
    const result = await adapters[group.toLowerCase()][method]({});
    equal(contract.result(result), true);
    equal(result.ok, false);
    equal(preview.calls[key], 1);
  }
  equal(Object.values(preview.calls), Array(19).fill(1));
});

test('reset restores time, snapshot and counters independently', async () => {
  const a = startSession(createStub, 'review');
  const b = startSession(createStub, 'review');
  const originalTime = a.now;
  a.setTime('2026-12-21T00:00:00Z');
  equal(a.now, '2026-12-21T00:00:00Z');
  rejects(() => a.setTime('yesterday'), /UTC/);
  const read = await a.client.get(examples.get);
  read.data.recall.revision++;
  equal(a.view, review);
  a.view.recall.revision++;
  equal(b.view, review);
  equal(b.calls['Client.get'], 0);
  a.reset();
  equal(a.now, originalTime);
  equal(a.view, review);
  equal(Object.values(a.calls), Array(19).fill(0));
});

test('read errors and rejected promises refresh the display without accidental retries', async () => {
  let refreshed = 0;
  const preview = startSession(createStub, 'denied');
  const client = observeClient(preview.client, () => refreshed++);
  equal(await client.get(examples.get), { ok: false, error: { code: 'DENIED' } });
  equal((await client.get({ latest: true, actorId: 'bad' })).error.code, 'INVALID');
  equal(refreshed, 2);
  equal(preview.calls['Client.get'], 2);
  preview.client.get = async () => { throw new Error('mock rejection'); };
  await assert.rejects(client.get(examples.get), /mock rejection/);
  assertions++;
  equal(refreshed, 3);
  const limited = startSession(createStub, 'rate-limit');
  equal(await limited.client.get(examples.get), { ok: false, error: { code: 'RETRY', retryAfter: 30 } });
  equal(limited.calls['Client.get'], 1);
});

test('production compiles both native entries and refuses development dependencies', async () => {
  rejects(() => viteConfig({ command: 'build' }), /local only/);
  const browser = await compile('src/frontend/index.jsx', 'browser');
  const server = await compile('src/index.js', 'node');
  equal(browser.includes('@forge/react'), true);
  equal(browser.includes('@forge/bridge'), true);
  equal(server.includes('@forge/resolver'), true);
  equal(server.includes('handler'), true);
  for (const path of ['tools/base/stub.mjs', 'tools/fakes/index.mjs', 'tools/probes/index.js',
    'contracts/examples.mjs', 'fixtures/source.json', 'src/frontend/preview.jsx', 'src/mock/client.js',
    'src/mockClient.js', 'src/frontend/probeControls.jsx']) {
    rejects(() => checkGraph({ inputs: { [path]: { imports: [] } } }), /Forbidden production input/);
  }
  rejects(() => checkGraph({ inputs: {
    'src/index.js': { imports: [{ external: true, path: 'vitest' }] }
  } }), /Undeclared production dependency/);
  await assert.rejects(compile('contracts/examples.mjs', 'browser'), /Forbidden production input/);
  assertions++;
});
