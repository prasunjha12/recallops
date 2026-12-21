import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inputs, results, isClient, isMethod, methods, validateCommand } from '../../contracts/client.mjs';
import { isEvidence, isFinding, isView, tally } from '../../contracts/model.mjs';
import { examples, review } from '../../contracts/examples.mjs';
import { ports } from '../../contracts/ports.mjs';
import { counterKeys, counterTestId, routes, testIds } from '../../contracts/ui.mjs';

let assertions = 0;
function equal(actual, expected, message) {
  assert.deepStrictEqual(actual, expected, message);
  assertions++;
}
after(() => console.log(`F01 v1 · ${assertions} assertions passed · synthetic inputs only`));

const ok = data => ({ ok: true, data });
const fail = code => ({ ok: false, error: { code } });
const { start, approve, decide, close } = examples;
const names = ['source', 'start', 'get', 'scan', 'decide', 'approve', 'close'];

test('seven named methods and strict request and response envelopes', () => {
  equal(methods, names);
  equal(Object.keys(results), names);
  equal(isMethod('constructor'), false);
  equal(validateCommand('send', {}), fail('INVALID'));
  const client = Object.fromEntries(names.map(name => [name, async () => fail('DENIED')]));
  equal(isClient(client), true);
  for (const name of names) {
    equal(isClient({ ...client, [name]: null }), false);
    equal(inputs[name](examples[name]), true, name);
    equal(inputs[name]({ ...examples[name], actor: 'forged' }), false);
    equal(inputs[name]({}), false);
    equal(results[name](ok(name === 'source' ? start.source : review)), name !== 'close');
    equal(results[name](ok(null)), name === 'get');
    equal(results[name](fail('DENIED')), true);
    equal(results[name]({ ok: false, error: { code: 'RETRY', retryAfter: 10 } }), true);
    equal(results[name]({ ok: false, error: { code: 'RETRY', retryAfter: -1 } }), false);
    equal(results[name]({ ...fail('INVALID'), data: review }), false);
    equal(results[name](fail('OOPS')), false);
  }
  equal(inputs.get({ recallId: 'r' }), true);
  equal(inputs.get({ recallId: 'r', latest: true }), false);
  equal(inputs.scan({ ...examples.scan, cursor: 'c' }), true);
  equal(inputs.scan({ ...examples.scan, revision: 1.2 }), false);
  equal(inputs.source({ pageId: 'S', oldVersion: 0 }), false);
  equal(inputs.start(null), false);
});

test('start pins versions, validates UTC [from,to), caps and manual provenance', () => {
  equal(validateCommand('start', start), ok(start));
  const { source, scope } = start;
  for (const patch of [{ currentVersion: 1 }, { oldVersion: 0 }, { pageId: 42 },
    { replacement: ' ' }, { variants: [null] }, { actorId: 'me' }]) {
    equal(inputs.start({ ...start, source: { ...source, ...patch } }), false);
  }
  const keys = Array.from({ length: 10 }, (_, index) => 'k' + index);
  const max = { ...scope, requestKeys: keys, pageIds: keys.slice(0, 5) };
  equal(inputs.start({ ...start, scope: max }), true);
  for (const patch of [{ from: scope.to }, { to: '2026-11-01T00:00:00Z' },
    { from: '2026-02-30T00:00:00Z' }, { from: '2026-01-01T01:00:00+01:00' },
    { pageIds: ['S'] }, { pageIds: keys.slice(0, 6) }, { requestKeys: [...keys, 'x'] },
    { requestKeys: ['x', 'x'] }, { requestKeys: Array(1) }, { spaceId: '' }]) {
    equal(inputs.start({ ...start, scope: { ...scope, ...patch } }), false);
  }
  const { oldText, replacement, affectedVersion, variants } = source;
  const manual = { mode: 'manual', oldText, replacement, affectedVersion, variants };
  const { projectKey, requestKeys, from, to } = scope;
  equal(inputs.start({ ...start, source: manual }), false);
  equal(inputs.start({ ...start, source: manual, scope: { projectKey, requestKeys, from, to, pageIds: [] } }), true);
});

test('approval allows only current IDs, rejects identity and arbitrary text', () => {
  equal(validateCommand('approve', approve, review), ok(approve));
  for (const key of ['actor', 'actorId', 'installationId', 'role', 'visibility', 'public',
    'body', 'comment', 'commentBody', 'draft', 'replacement', 'targetId', '__proto__']) {
    equal(validateCommand('approve', { ...approve, [key]: 'injected' }, review), fail('INVALID'), key);
  }
  equal(validateCommand('approve', approve), fail('DENIED'));
  for (const patch of [{ revision: 1 }, { evidenceRevision: 2 }, { draftId: 'old' }]) {
    equal(validateCommand('approve', { ...approve, ...patch }, review), fail('STALE'));
  }
  for (const patch of [{ recallId: 'other' }, { findingId: 'other' }]) {
    equal(validateCommand('approve', { ...approve, ...patch }, review), fail('DENIED'));
  }
  equal(validateCommand('approve', { ...approve, findingId: 'D' }, review), fail('BLOCKED'));
  for (const name of ['scan', 'decide', 'close']) {
    equal(validateCommand(name, { ...examples[name], revision: 1 }, review), fail('STALE'));
  }
});

test('strict DTOs guard visibility, provenance, template, references, counts and events', () => {
  equal(isView(review), true);
  const { excerpt, ...comment } = review.evidence[0];
  for (const visibility of ['internal', 'unknown']) {
    equal(isEvidence({ ...comment, visibility }), true);
    equal(isEvidence({ ...comment, visibility, excerpt }), false);
  }
  for (const mutate of [
    v => { v.evidence[0].authorRole = 'unknown'; },
    v => { v.evidence[0].permalink = 'javascript:void(0)'; },
    v => { v.evidence[1].version = 0; },
    v => { v.evidence[0].body = 'raw'; },
    v => { v.findings[0].draft = 'other text'; },
    v => { v.findings[0].label = 'warning'; },
    v => { v.findings[0].evidenceIds = ['p1']; },
    v => { v.findings[0].evidenceIds = ['missing']; },
    v => { v.findings[1].id = 'A'; },
    v => { v.events[0].revision = 3; },
    v => { v.events[0].recallId = 'wrong'; },
    v => { v.counts.pending = 0; },
    v => { v.recall.ownerId = ''; },
    v => { v.recall.phase = 'closed'; }
  ]) {
    const view = structuredClone(review);
    mutate(view);
    equal(isView(view), false, String(mutate));
  }
});

function withState(state, copy = 'pending') {
  const view = structuredClone(review);
  const [advice, page] = view.findings;
  delete advice.draftId;
  delete advice.draft;
  advice.state = state;
  if (state === 'posted') advice.publicCommentId = 'public-1';
  if (state === 'corrected') advice.label = 'corrected';
  page.state = copy;
  if (copy === 'verified') {
    page.evidenceIds.push('p2');
    view.evidence.push({ ...view.evidence[1], version: 2, evidenceId: 'p2',
      at: '2026-12-21T00:00:00Z', excerpt: view.recall.source.replacement });
  }
  view.counts = tally(view.findings);
  return view;
}

test('decision guards keep copies open and require public provenance for confirmation', () => {
  equal(validateCommand('decide', decide, review), ok(decide));
  const { assignee, ...base } = decide;
  equal(inputs.decide(base), false);
  equal(inputs.decide({ ...decide, action: 'verify' }), false);
  equal(inputs.decide({ ...base, action: 'send' }), false);
  for (const action of ['verify', 'escalate', 'exclude', 'confirm']) {
    const cmd = { ...base, action };
    equal(validateCommand('decide', cmd, review).ok, ['verify', 'escalate'].includes(action));
  }
  const view = withState('pending');
  view.findings[0].label = 'paraphrase';
  const cmd = { ...base, findingId: 'A', action: 'confirm' };
  equal(validateCommand('decide', cmd, view), ok(cmd));
  view.evidence[0].authorRole = 'customer';
  equal(validateCommand('decide', cmd, view), fail('BLOCKED'));
  equal(validateCommand('decide', { ...cmd, action: 'verify' }, review), fail('BLOCKED'));
  equal(validateCommand('decide', { ...cmd, action: 'exclude' }, withState('uncertain')), fail('BLOCKED'));
});

test('close requires complete coverage and terminal findings, closed recalls are immutable', () => {
  equal(validateCommand('close', close, review), fail('BLOCKED'));
  equal(validateCommand('close', close, withState('posted')), fail('BLOCKED'));
  for (const state of ['pending', 'blocked', 'uncertain', 'escalated']) {
    const view = withState(state, 'verified');
    equal(isView(view), true);
    equal(validateCommand('close', close, view), fail('BLOCKED'));
    equal(validateCommand('approve', approve, view), fail('BLOCKED'));
  }
  for (const state of ['posted', 'corrected', 'excluded']) {
    equal(validateCommand('close', close, withState(state, 'verified')), ok(close));
  }
  const staleCopy = withState('posted', 'verified');
  staleCopy.evidence[2].version = 1;
  equal(isView(staleCopy), false);
  const complete = withState('posted', 'verified');
  equal(isFinding({ ...complete.findings[0], publicCommentId: undefined }), false);
  for (const coverage of ['partial', 'pending']) {
    const view = structuredClone(complete);
    view.recall.coverage = coverage;
    view.recall.gaps = ['unread'];
    view.nextCursor = 'resume';
    equal(validateCommand('close', close, view), fail('BLOCKED'));
  }
  complete.recall.phase = 'closed';
  equal(isView(complete), true);
  equal(results.close(ok(complete)), true);
  for (const name of ['close', 'scan', 'decide', 'approve']) {
    equal(validateCommand(name, examples[name], complete), fail('BLOCKED'));
  }
});

test('each adapter validates its input, success shape and declared errors', () => {
  const context = { installationId: 'tenant', actorId: 'reviewer' };
  const access = { context, scope: start.scope };
  const requestKey = 'DEMO-1';
  const claimId = 'reservation';
  const evidence = [review.evidence[0]];
  const candidates = { ids: ['item'], complete: true };
  const cases = {
    'Reader.thread': [{ ...access, requestKey }, { requestKey, evidence, status: 'closed', complete: true }],
    'Reader.page': [{ context, pageId: 'S' }, { pageId: 'S', version: 2, at: start.scope.to,
      text: start.source.replacement, permalink: 'https://example.invalid/S' }],
    'Reader.requests': [access, candidates],
    'Reader.pages': [{ ...access, cursor: 'p2' }, candidates],
    'Writer.publicReply': [{ context, requestKey, replacement: start.source.replacement, claimId },
      { commentId: 'c2', public: true }],
    'Store.load': [{ context, lookup: { latest: true } }, null],
    'Store.commit': [{ context, expectedRevision: 1, view: review }, review],
    'Store.claim': [{ context, withdrawalId: 'withdrawal', requestKey, ...close, findingId: 'A' }, { claimId }],
    'Auth.canReview': [{ ...access, ownerId: 'reviewer', targetId: requestKey }, true],
    'Matcher.classify': [{ source: start.source, scope: start.scope, targetId: requestKey, evidence },
      { label: 'recommendation', reason: 'public-advice', evidenceIds: ['c1'] }],
    'Scanner.step': [{ context, view: review, command: examples.scan }, review],
    'Sender.approve': [{ context, view: review, command: approve }, withState('posted')]
  };
  equal(Object.keys(ports), Object.keys(cases));
  for (const [name, [args, reply]] of Object.entries(cases)) {
    const port = ports[name];
    equal(port.input(args), true, name);
    equal(port.input({ ...args, body: 'injected' }), false);
    equal(port.result(ok(reply)), true, name);
    equal(port.result(ok({})), false);
    for (const code of ['INVALID', 'DENIED', 'STALE', 'PARTIAL', 'BUSY', 'BLOCKED', 'UNCERTAIN', 'RETRY']) {
      equal(port.result(fail(code)), port.errors.includes(code), name);
    }
  }
  equal(ports['Store.commit'].input({ context, expectedRevision: 2, view: review }), false);
  equal(ports['Writer.publicReply'].result(ok({ public: false, commentId: 'c' })), false);
  equal(ports['Writer.publicReply'].result(ok({ public: true })), false);
  equal(ports['Reader.pages'].result(ok({ ids: ['a', 'b', 'c', 'd', 'e', 'f'], complete: true })), false);
  equal(ports['Reader.thread'].result(ok({ ...cases['Reader.thread'][1], requestKey: 'swapped' })), false);
  equal(ports['Sender.approve'].input({ context, view: review, command: { ...approve, actor: 'x' } }), false);
});

test('preview routes and call counters are stable and unique', () => {
  equal(routes, ['/dashboard', '/setup', '/review', '/actions', '/history', '/journey']);
  equal(counterKeys, [...names.map(name => 'Client.' + name), ...Object.keys(ports)]);
  equal(counterTestId('Writer.publicReply'), 'calls-writer-publicreply');
  const ids = [...counterKeys.map(counterTestId), ...Object.values(testIds)];
  equal(new Set(ids).size, ids.length);
  equal(ids.every(id => /^[a-z]+(-[a-z]+)+$/.test(id)), true);
});

test('all 23 owners and paths match the shared brief with only sequenced overlaps', () => {
  const read = name => readFileSync(new URL('../../docs/' + name, import.meta.url), 'utf8');
  const source = read('shared-repo.md').split('## Write ownership by ticket')[1].split('## Shared brief')[0];
  const actual = read('ownership.md');
  const rows = text => [...text.matchAll(/^\| (?:\[([FBPUR]\d\d)\]\([^)]+\)|([FBPUR]\d\d)) \| ([^|]+) \| ([^|]+) \|$/gm)]
    .map(([, link, id, owner, paths]) => [link || id, owner, paths.split(', ')]);
  const tickets = rows(actual);
  equal(tickets.length, 23);
  equal(new Set(tickets.map(([id]) => id)).size, 23);
  equal(tickets, rows(source));
  const owners = new Map();
  for (const [id, , paths] of tickets) {
    for (const path of [...paths, 'checks/' + id + '/', 'evidence/' + id + '/']) {
      for (const other of owners.keys()) {
        if (path === other) continue;
        if (path.endsWith('/') && other.startsWith(path) || other.endsWith('/') && path.startsWith(other)) {
          assert.fail('Overlapping paths ' + path + ' and ' + other);
        }
      }
      if (!owners.has(path)) owners.set(path, []);
      owners.get(path).push(id);
    }
  }
  const sequence = ['F02', 'P01', 'P05', 'R01'];
  equal(Object.fromEntries([...owners].filter(([, ids]) => ids.length > 1)), {
    'manifest.yml': sequence, 'src/index.js': sequence, 'src/frontend/index.jsx': sequence
  });
  equal(tickets[0], ['F01', 'Person 1 · C1', ['contracts/', 'docs/ownership.md']]);
});
