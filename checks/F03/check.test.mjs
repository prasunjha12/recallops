import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { isClient, methods, results } from '../../contracts/client.mjs';
import { examples } from '../../contracts/examples.mjs';
import { correctionText, isView, resolved } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { counterKeys } from '../../contracts/ui.mjs';
import { copyFixedAt, epoch, keys, retryAt, scope, source, threads } from '../../fixtures/v1.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';

let assertions = 0;
function equal(actual, expected, message) {
  assert.deepStrictEqual(actual, expected, message);
  assertions++;
}
after(() => console.log(`F03 v1 · ${assertions} assertions passed · synthetic fixtures only`));

const context = { installationId: 'installation-1', actorId: 'reviewer' };
const other = { ...context, installationId: 'installation-2' };
const fake = (scenario = 'review', trusted = context) => createFakes({ scenario, context: trusted });
const version = view => ({ recallId: view.recall.id, revision: view.recall.revision });
const finding = (view, id) => view.findings.find(f => f.id === id);
const target = (view, id) => ({ ...version(view), findingId: id,
  evidenceRevision: finding(view, id).evidenceRevision });
const approval = (view, id = 'A') => ({ ...target(view, id), draftId: finding(view, id).draftId });
const decision = (view, id, action) => ({ ...target(view, id), action, reason: 'synthetic-review' });
const failed = code => ({ ok: false, error: { code } });
const zero = Object.fromEntries(counterKeys.map(key => [key, 0]));

async function success(name, pending) {
  const result = await pending;
  equal((results[name] ?? ports[name].result)(result), true, name);
  equal(result.ok, true, name);
  return result.data;
}

async function scan(p, runId, view = p.view) {
  return success('scan', p.client.scan({ ...version(view), runId,
    ...(view.nextCursor && { cursor: view.nextCursor }) }));
}

async function begin(p, selection = scope(), clientId = 'run-start') {
  return success('start', p.client.start({ clientId, source: source(), scope: selection }));
}

async function thread(p, requestKey, trusted = context) {
  return success('Reader.thread', p.services.reader.thread({ context: trusted, requestKey,
    scope: { ...scope(), requestKeys: [requestKey] } }));
}

async function publicHistory(p, key = keys.A, trusted = context) {
  return (await thread(p, key, trusted)).evidence.filter(e => e.visibility === 'public');
}

test('empty preview starts S/A/B/D once, then exposes one draft, one warning and one pending copy', async () => {
  const p = fake('empty');
  equal(p.view, null);
  equal(await success('get', p.client.get({ latest: true })), null);
  equal(await success('source', p.client.source(examples.source)), examples.start.source);
  equal(p.calls['Reader.page'], 2);
  const initial = await begin(p);
  equal(await begin(p), initial);
  equal(initial.recall.coverage, 'pending');
  equal(initial.recall.revision, 1);
  equal(await p.client.close(version(initial)), failed('BLOCKED'));
  const view = await scan(p, 'first');
  equal(view.recall.coverage, 'complete');
  equal(view.findings.map(f => [f.id, f.label, f.state]), [
    ['A', 'recommendation', 'ready'], ['B', 'warning', 'excluded'], ['D', 'copy', 'pending']
  ]);
  equal(view.findings.filter(f => f.draft).map(f => f.draft), [correctionText(source())]);
  equal(view.counts, { total: 3, pending: 2, excluded: 1, corrected: 0, blocked: 0, verified: 0, posted: 0 });
  equal((await thread(p, keys.A)).status, 'closed');
  equal(JSON.stringify(view).includes('PRIVATE-CANARY'), false);
  equal(p.calls['Writer.publicReply'], 0);
  equal(await p.client.close(version(view)), failed('BLOCKED'));
  equal(await p.client.decide(decision(view, 'D', 'exclude')), failed('BLOCKED'));
  equal(await p.client.decide(decision(view, 'D', 'verify')), failed('BLOCKED'));
});

test('E drains page two after the date window, I and A expose metadata only for private notes', async () => {
  const p = fake('empty');
  const pages = threads().get(keys.E);
  equal(pages.map(page => page.map(e => e.evidenceId)), [['e1'], ['e2']]);
  const e = await thread(p, keys.E);
  equal(e.complete, true);
  equal(e.evidence.map(item => item.excerpt), [source().oldText, source().replacement]);
  equal(Date.parse(e.evidence[1].at) > Date.parse(scope().to), true);
  equal(p.calls['Reader.thread'], 1);
  const i = await thread(p, keys.I);
  equal(i.evidence.length, 1);
  equal(i.evidence[0].visibility, 'internal');
  for (const item of [...i.evidence, ...(await thread(p, keys.A)).evidence].filter(e => e.visibility === 'internal')) {
    equal(Object.keys(item).sort(), ['at', 'authorRole', 'evidenceId', 'kind', 'permalink', 'targetId', 'visibility']);
  }
  const selected = scope(['A', 'E', 'I']);
  await begin(p, selected);
  const view = await scan(p, 'all-pages');
  equal(finding(view, 'E').evidenceIds, ['e1', 'e2']);
  equal(finding(view, 'E').state, 'corrected');
  equal(finding(view, 'I').state, 'excluded');
  equal(finding(view, 'I').label, 'internal');
  for (const id of ['E', 'I']) {
    equal('draft' in finding(view, id), false);
    equal(await p.client.approve({ ...target(view, id), draftId: 'draft-1' }), failed('BLOCKED'));
  }
  equal(p.calls['Writer.publicReply'], 0);
  const stored = await success('Store.load', p.services.store.load({ context, lookup: { latest: true } }));
  equal(JSON.stringify([stored, p.view, i, e, p.calls]).includes('PRIVATE-CANARY'), false);
  equal(stored.evidence.every(item => new URL(item.permalink).hostname === 'example.invalid'), true);
  const leaked = { ...i.evidence[0], excerpt: 'injected' };
  equal(p.services.matcher.classify({ source: source(), scope: selected, targetId: keys.I,
    evidence: [leaked] }), failed('INVALID'));
});

test('C question, F paraphrase, H harm, open J and X unknown author have distinct outcomes', async () => {
  const p = fake('empty');
  await begin(p, scope(['C', 'F', 'H', 'J', 'X']));
  const view = await scan(p, 'classify');
  equal(view.findings.map(f => [f.label, f.state]), [
    ['question', 'excluded'], ['paraphrase', 'pending'], ['harm', 'escalated'],
    ['recommendation', 'ready'], ['ambiguous', 'pending']
  ]);
  equal((await thread(p, keys.J)).status, 'open');
  equal(view.findings.filter(f => f.draft).map(f => f.id), ['J']);
  equal(await p.client.decide(decision(view, 'X', 'confirm')), failed('BLOCKED'));
  equal(await p.client.approve({ ...target(view, 'F'), draftId: 'guessed' }), failed('BLOCKED'));
  const confirmed = await success('decide', p.client.decide(decision(view, 'F', 'confirm')));
  equal(finding(confirmed, 'F').draft, correctionText(source()));
  equal((await success('approve', p.client.approve(approval(confirmed, 'F')))).counts.posted, 1);
  equal((await publicHistory(p, keys.F)).length, 2);
  const outside = { ...scope(['A']), to: '2026-12-02T01:00:00Z' };
  await begin(p, outside, 'window');
  equal(finding(await scan(p, 'window'), 'A').state, 'excluded');
});

test('one approval counts exactly one transport call and the expected nested operations', async () => {
  const p = fake();
  equal(p.calls, zero);
  const result = await success('approve', p.client.approve(examples.approve));
  equal(p.calls, { ...zero, 'Client.approve': 1, 'Sender.approve': 1, 'Auth.canReview': 2,
    'Reader.thread': 1, 'Reader.page': 1, 'Matcher.classify': 1, 'Store.claim': 1,
    'Writer.publicReply': 1, 'Store.commit': 1 });
  equal(finding(result, 'A').state, 'posted');
  const publicItems = await publicHistory(p);
  equal(publicItems.length, 2);
  equal(publicItems[1].evidenceId, finding(result, 'A').publicCommentId);
  equal(publicItems[1].excerpt, 'Correction to our earlier guidance: Keep automatic sync enabled and run Sync Check.');
  equal((await publicHistory(p, keys.B)).length, 1);
  equal((await thread(p, keys.A)).status, 'closed');
});

test('twenty concurrent clicks, repeat approval, two rescans and another recall cannot duplicate a reply', async () => {
  const p = fake();
  const before = await publicHistory(p);
  const replies = await Promise.all(Array.from({ length: 20 }, () => p.client.approve(examples.approve)));
  equal(replies.every(reply => results.approve(reply)), true);
  equal(replies.filter(reply => reply.ok).length, 1);
  equal(replies.filter(reply => ['BUSY', 'STALE'].includes(reply.error?.code)).length, 19);
  equal(await p.client.approve(examples.approve), failed('STALE'));
  equal(p.calls['Client.approve'], 21);
  equal(p.calls['Sender.approve'], 21);
  equal(p.calls['Writer.publicReply'], 1);
  for (const run of ['rescan-1', 'rescan-2']) {
    const view = await scan(p, run);
    equal(view.counts.posted, 1);
    equal(finding(view, 'D').state, 'pending');
    equal(finding(view, 'A').draft, undefined);
  }
  const after = await publicHistory(p);
  equal(after.length - before.length, 1);
  await begin(p, scope(['A']), 'another-recall');
  const next = await scan(p, 'fresh');
  equal(finding(next, 'A').state, 'corrected');
  equal(await p.client.approve({ ...target(next, 'A'), draftId: 'draft-1' }), failed('BLOCKED'));
  equal(await publicHistory(p), after);
  equal(p.calls['Writer.publicReply'], 1);
});

test('uncertain acknowledgment keeps the claim, refuses retry and reconciles from history', async () => {
  const p = fake('uncertain');
  equal(await p.client.approve(examples.approve), failed('UNCERTAIN'));
  equal(finding(p.view, 'A').state, 'uncertain');
  equal(p.view.counts.blocked, 1);
  equal(await p.client.approve(examples.approve), failed('STALE'));
  equal(await p.client.approve({ ...target(p.view, 'A'), draftId: 'draft-1' }), failed('BLOCKED'));
  const identity = JSON.stringify([source().oldText.toLowerCase(), '4.2']);
  equal(await p.services.store.claim({ context, ...version(p.view), findingId: 'A',
    requestKey: keys.A, withdrawalId: identity }), failed('BUSY'));
  equal((await publicHistory(p)).length, 2);
  equal(await p.client.close(version(p.view)), failed('BLOCKED'));
  equal(finding(await scan(p, 'reconcile'), 'A').state, 'corrected');
  equal(p.calls['Writer.publicReply'], 1);
});

test('D assignment survives reload and rescan, newer D verifies and then allows closure', async () => {
  const p = fake();
  const assigned = await success('decide', p.client.decide(examples.decide));
  equal(finding(assigned, 'D').assignee, 'editor');
  const posted = await success('approve', p.client.approve(approval(assigned)));
  equal(await success('get', p.client.get(examples.get)), posted);
  equal(await p.client.close(version(posted)), failed('BLOCKED'));
  equal(await p.client.decide(decision(posted, 'D', 'verify')), failed('BLOCKED'));
  p.setTime(copyFixedAt);
  const updated = await scan(p, 'copy-changed');
  equal(finding(updated, 'D').state, 'assigned');
  equal(finding(updated, 'D').evidenceRevision, 2);
  equal(await p.client.decide({ ...decision(updated, 'D', 'verify'), evidenceRevision: 1 }), failed('STALE'));
  const verified = await success('decide', p.client.decide(decision(updated, 'D', 'verify')));
  equal(finding(verified, 'D').evidenceIds, ['D-1', 'D-2']);
  equal(verified.events.at(-1).at, copyFixedAt);
  equal(resolved(verified), true);
  const closed = await success('close', p.client.close(version(verified)));
  equal(closed.recall.phase, 'closed');
  equal(await p.client.scan({ ...version(closed), runId: 'closed' }), failed('BLOCKED'));
  equal(p.calls['Writer.publicReply'], 1);
});

test('interrupted scan resumes only the matching run, and replay is side-effect free', async () => {
  const p = fake('paging');
  const partial = p.view;
  equal(partial.recall.coverage, 'partial');
  equal(partial.recall.gaps, ['interrupted']);
  equal(await p.client.approve(approval(partial)), failed('BLOCKED'));
  equal(await p.client.close(version(partial)), failed('BLOCKED'));
  const command = { ...version(partial), runId: 'run-1', cursor: partial.nextCursor };
  equal(await p.client.scan({ ...command, runId: 'wrong' }), failed('STALE'));
  equal(await p.client.scan({ ...command, cursor: 'wrong' }), failed('STALE'));
  const complete = await success('scan', p.client.scan(command));
  equal(complete.recall.coverage, 'complete');
  equal(finding(complete, 'E').state, 'corrected');
  equal(await success('scan', p.client.scan(command)), complete);
  equal(await scan(p, 'run-1'), complete);
  equal(p.calls['Store.commit'], 1);
  const again = await scan(p, 'run-2');
  equal(again.recall.coverage, 'partial');
  equal(await success('get', p.client.get({ latest: true })), again);
  equal((await scan(p, 'run-2')).recall.coverage, 'complete');
  equal(p.calls['Writer.publicReply'], 0);
});

test('discovery cursors are bounded and invalid or unread targets never certify completeness', async () => {
  const p = fake('empty');
  const query = { context, scope: scope(['A', 'C', 'E', 'F', 'J', 'D']) };
  const ids = [];
  let cursor;
  do {
    const page = await success('Reader.requests', p.services.reader.requests({ ...query, ...(cursor && { cursor }) }));
    equal(page.complete, !page.nextCursor);
    ids.push(...page.ids);
    cursor = page.nextCursor;
  } while (cursor);
  equal(ids, query.scope.requestKeys);
  equal(p.calls['Reader.requests'], 3);
  equal(await p.services.reader.requests({ ...query, cursor: 'wrong' }), failed('INVALID'));
  equal(await success('Reader.pages', p.services.reader.pages(query)), { ids: ['D'], complete: true });
  equal(await p.services.reader.thread({ ...query, requestKey: keys.B }), failed('DENIED'));
  await begin(p, { ...scope([]), requestKeys: ['unread'] });
  const partial = await scan(p, 'unread');
  equal(partial.recall.coverage, 'partial');
  equal(partial.recall.gaps.length, 1);
  equal(await p.client.close(version(partial)), failed('BLOCKED'));
});

test('denied, revoked, stale, rate-limited, blocked and manual paths fail safely', async () => {
  const denied = fake('denied');
  equal(denied.view, null);
  equal(await denied.client.get(examples.get), failed('DENIED'));
  denied.setTime('2026-12-20T23:59:59Z');
  const prior = await success('get', denied.client.get(examples.get));
  denied.setTime(epoch);
  equal(denied.view, null);
  equal(await denied.client.approve(approval(prior)), failed('DENIED'));
  equal(await denied.services.reader.thread({ context, scope: scope(), requestKey: keys.A }), failed('DENIED'));
  equal(denied.calls['Writer.publicReply'], 0);

  const stale = fake('stale');
  equal(await stale.client.approve(approval(stale.view)), failed('STALE'));
  const fresh = await success('get', stale.client.get(examples.get));
  equal(fresh.recall.revision, 3);
  equal(await stale.client.approve({ ...approval(fresh), draftId: 'different' }), failed('STALE'));
  equal(stale.calls['Writer.publicReply'], 0);

  const limited = fake('rate-limit');
  equal(await limited.client.approve(examples.approve), { ok: false, error: { code: 'RETRY', retryAfter: 30 } });
  equal(limited.calls['Writer.publicReply'], 0);
  limited.setTime('2026-12-21T00:00:29Z');
  equal(await limited.services.reader.page({ context, pageId: 'S' }),
    { ok: false, error: { code: 'RETRY', retryAfter: 1 } });
  limited.setTime(retryAt);
  equal((await success('approve', limited.client.approve(examples.approve))).counts.posted, 1);

  const blocked = fake('blocked');
  const blockedView = await success('approve', blocked.client.approve(examples.approve));
  equal(finding(blockedView, 'A').state, 'blocked');
  equal((await publicHistory(blocked)).length, 1);
  equal(blocked.calls['Writer.publicReply'], 1);
  await begin(blocked, scope(['J']), 'open');
  const open = await scan(blocked, 'open');
  equal((await success('approve', blocked.client.approve(approval(open, 'J')))).counts.posted, 1);

  const manual = fake('manual');
  equal(manual.view.recall.source.mode, 'manual');
  equal(manual.view.events[0].reason, 'reviewer-attested');
  equal(await manual.client.source(examples.source), failed('BLOCKED'));
  equal(await manual.client.approve(examples.approve), failed('BLOCKED'));
  await scan(manual, 'manual');
  equal(manual.calls['Reader.page'], 0);
  equal(manual.calls['Writer.publicReply'], 0);
  const ready = fake('verified');
  equal(resolved(ready.view), true);
  equal((await success('close', ready.client.close(version(ready.view)))).recall.phase, 'closed');
});

test('same IDs across installations have independent claims, writes, histories, clocks and counters', async () => {
  const p = fake();
  const q = fake('review', other);
  const original = q.view;
  const foreign = { context: other, lookup: { latest: true } };
  equal(await p.services.store.load(foreign), failed('DENIED'));
  equal(await p.services.auth.canReview({ context, ownerId: 'stranger' }), failed('DENIED'));
  equal(await p.services.auth.canReview({ context: { ...context, actorId: 'stranger' } }), failed('DENIED'));
  equal(await p.services.auth.canReview({ context, scope: scope(), targetId: keys.J }), failed('DENIED'));
  equal(await p.sender.approve({ context: other, view: p.view, command: examples.approve }), failed('DENIED'));
  equal(await p.services.reader.page({ context: other, pageId: 'S' }), failed('DENIED'));
  p.setTime(copyFixedAt);
  await success('approve', p.client.approve(examples.approve));
  equal(q.calls, zero);
  equal(q.view, original);
  equal((await publicHistory(q, keys.A, other)).length, 1);
  equal((await success('Reader.page', q.services.reader.page({ context: other, pageId: 'D' }))).version, 1);
  await success('approve', q.client.approve(examples.approve));
  equal((await publicHistory(q, keys.A, other)).length, 2);
  p.reset();
  equal(q.calls['Writer.publicReply'], 1);
  equal(q.view.counts.posted, 1);
});

test('reset restores IDs, history, clock, counters and retained handles, even with work in flight', async () => {
  const p = fake();
  const { client, calls, services } = p;
  const original = p.view;
  const initial = await success('approve', client.approve(examples.approve));
  p.setTime(copyFixedAt);
  equal((await success('Reader.page', services.reader.page({ context, pageId: 'D' }))).version, 2);
  p.reset();
  equal(calls, zero);
  equal(p.view, original);
  equal((await success('Reader.page', services.reader.page({ context, pageId: 'D' }))).version, 1);
  equal((await publicHistory(p)).length, 1);
  equal(await success('approve', client.approve(examples.approve)), initial);
  p.reset();
  const pending = client.approve(examples.approve);
  p.reset();
  await pending;
  equal(calls, zero);
  equal(p.view, original);
  const detached = await success('get', client.get(examples.get));
  detached.findings.splice(0);
  p.view.recall.source.replacement = 'mutated';
  equal(p.view, original);
  assert.throws(() => p.setTime('not UTC'), RangeError);
  assertions++;
});

test('store commits compare revisions, reserve once per normalized withdrawal and hold across recalls', async () => {
  const p = fake();
  const { store } = p.services;
  const view = p.view;
  view.recall.revision++;
  const commit = { context, expectedRevision: 2, view };
  const commits = await Promise.all([store.commit(commit), store.commit(commit)]);
  equal(commits.filter(r => r.ok).length, 1);
  equal(commits.filter(r => r.error?.code === 'STALE').length, 1);
  const claim = { context, requestKey: keys.A, ...version(view), findingId: 'A', withdrawalId: '  FOO  bar ' };
  const claims = await Promise.all(Array.from({ length: 20 }, () => store.claim(claim)));
  equal(claims.every(r => ports['Store.claim'].result(r)), true);
  equal(claims.filter(r => r.ok).length, 1);
  equal(claims.filter(r => r.error?.code === 'BUSY').length, 19);
  const { claimId } = claims.find(r => r.ok).data;
  equal(claimId.includes('FOO'), false);
  const send = { context, requestKey: keys.A, claimId, replacement: source().replacement };
  equal(await p.writer.publicReply({ ...send, requestKey: keys.B }), failed('DENIED'));
  equal(await p.writer.publicReply({ ...send, replacement: 'forged' }), failed('DENIED'));
  equal(await p.writer.publicReply({ ...send, context: other }), failed('DENIED'));
  await begin(p, scope(['A']), 'next');
  const next = await scan(p, 'another');
  equal(await store.claim({ ...claim, ...version(next), withdrawalId: 'foo bar' }), failed('BUSY'));
  equal(p.calls['Store.claim'], 21);
  equal((await publicHistory(p)).length, 1);
});

test('all 19 boundaries count malformed calls exactly once and return schema-valid failures', async () => {
  const p = fake();
  const { reader, store, auth, matcher } = p.services;
  const adapters = { Reader: reader, Store: store, Auth: auth, Matcher: matcher,
    Writer: p.writer, Scanner: p.scanner, Sender: p.sender };
  equal(isClient(p.client), true);
  for (const name of methods) {
    const result = await p.client[name]({ ...examples[name], actorId: 'forged' });
    equal(results[name](result), true, name);
    equal(result, failed('INVALID'), name);
  }
  for (const [name, schema] of Object.entries(ports)) {
    const [service, method] = name.split('.');
    const result = await adapters[service][method]({ extra: true });
    equal(schema.result(result), true, name);
    equal(result, failed('INVALID'), name);
  }
  equal(p.calls, Object.fromEntries(counterKeys.map(key => [key, 1])));
  equal(await p.client.approve({ ...examples.approve, body: 'forged' }), failed('INVALID'));
  equal(await p.client.approve({ ...examples.approve, visibility: 'public' }), failed('INVALID'));
  equal(await p.client.start({ ...examples.start, source: { ...source(), replacement: 'forged' } }), failed('STALE'));
  equal(p.calls['Writer.publicReply'], 1);
  equal((await publicHistory(p)).length, 1);
});

test('every independent preview is valid and reproducible with all counters initially zero', async () => {
  for (const scenario of ['empty', 'review', 'paging', 'denied', 'stale', 'rate-limit', 'blocked',
    'uncertain', 'manual', 'verified']) {
    const p = fake(scenario);
    const original = p.view;
    equal(p.calls, zero, scenario);
    equal(original === null || isView(original), true, scenario);
    equal(results.get(await p.client.get({ latest: true })), true, scenario);
    p.reset();
    equal(p.calls, zero, scenario);
    equal(p.view, original, scenario);
  }
});

test('resuming a scan retains earlier unread targets and blocks both closure and sending', async () => {
  for (const alias of ['B', 'A']) {
    const p = fake('paging');
    const selection = scope([alias]);
    selection.requestKeys.unshift('unread');
    await begin(p, selection);
    const first = await scan(p, 'interrupted');
    equal(first.recall.gaps, ['unread-0', 'interrupted']);
    const reload = await success('get', p.client.get(examples.get));
    const resumed = await scan(p, 'interrupted', reload);
    equal(resumed.recall.gaps, ['unread-0']);
    equal(resumed.recall.coverage, 'partial');
    equal(resumed.nextCursor, undefined);
    equal(await p.client.close(version(resumed)), failed('BLOCKED'));
    if (alias === 'A') equal(await p.client.approve(approval(resumed)), failed('BLOCKED'));
    equal(p.calls['Writer.publicReply'], 0);
    equal((await scan(p, 'new-run')).recall.gaps, first.recall.gaps);
  }
});

test('a competing decision invalidates the pending claim even when A stays ready', async () => {
  const p = fake();
  const { store } = p.services;
  const claim = { context, ...version(p.view), findingId: 'A', requestKey: keys.A,
    withdrawalId: JSON.stringify([source().oldText.toLowerCase(), '4.2']) };
  const { claimId } = await success('Store.claim', store.claim(claim));
  const assigned = await success('decide', p.client.decide(examples.decide));
  equal(finding(assigned, 'A').state, 'ready');
  const send = { context, claimId, requestKey: keys.A, replacement: source().replacement };
  equal(await p.writer.publicReply(send), failed('DENIED'));
  equal((await publicHistory(p)).length, 1);
  const fresh = await success('Store.claim', store.claim({ ...claim, ...version(assigned) }));
  equal(fresh.claimId === claimId, false);
  equal(await p.writer.publicReply(send), failed('DENIED'));
  const outdated = structuredClone(assigned);
  outdated.recall.revision++;
  equal(await store.commit({ context, expectedRevision: assigned.recall.revision,
    view: outdated, claimId }), failed('DENIED'));
  equal((await publicHistory(p)).length, 1);
  const rescanned = await scan(p, 'refresh');
  equal((await success('approve', p.client.approve(approval(rescanned)))).counts.posted, 1);
  equal((await publicHistory(p)).length, 2);
});

test('a concurrent decision wins before approval can finish its history checks', async () => {
  const p = fake();
  const [approvalResult, assigned] = await Promise.all([
    p.client.approve(examples.approve), success('decide', p.client.decide(examples.decide))
  ]);
  equal(approvalResult, failed('STALE'));
  equal(p.calls['Writer.publicReply'], 0);
  equal((await publicHistory(p)).length, 1);
  equal((await success('approve', p.client.approve(approval(assigned)))).counts.posted, 1);
  equal(p.calls['Writer.publicReply'], 1);
});

test('assignment and escalation cannot turn a blocked delivery into an exclusion', async () => {
  const p = fake('blocked');
  const blocked = await success('approve', p.client.approve(examples.approve));
  const assigned = await success('decide', p.client.decide({
    ...decision(blocked, 'A', 'assign'), assignee: 'editor'
  }));
  equal(finding(assigned, 'A').assignee, 'editor');
  equal(await p.client.decide(decision(assigned, 'A', 'exclude')), failed('BLOCKED'));
  const escalated = await success('decide', p.client.decide(decision(assigned, 'A', 'escalate')));
  equal(await p.client.decide(decision(escalated, 'A', 'exclude')), failed('BLOCKED'));
  equal((await publicHistory(p)).length, 1);
});

test('a claim from another installation cannot consume the local reservation', async () => {
  const p = fake();
  const q = fake('review', other);
  const claim = { ...version(p.view), findingId: 'A', requestKey: keys.A, withdrawalId: 'same' };
  const local = await success('Store.claim', p.services.store.claim({ ...claim, context }));
  const foreign = await success('Store.claim', q.services.store.claim({ ...claim, context: other }));
  const send = { context, requestKey: keys.A, replacement: source().replacement };
  equal(await p.writer.publicReply({ ...send, ...foreign }), failed('DENIED'));
  equal((await publicHistory(p)).length, 1);
  await success('Writer.publicReply', p.writer.publicReply({ ...send, ...local }));
  equal((await publicHistory(q, keys.A, other)).length, 1);
});

test('overlapping comment pages deduplicate evidence and fail closed on conflicting copies', () => {
  const { matcher } = fake().services;
  const args = { source: source(), scope: scope(), targetId: keys.A };
  const [advice] = threads().get(keys.A)[0];
  const match = evidence => matcher.classify({ ...args, evidence });
  equal(match([advice, { ...advice }]), match([advice]));
  equal(match([advice, { ...advice, authorRole: 'unknown' }]), failed('PARTIAL'));
});

test('a Store consumer recording a lost acknowledgment keeps its reservation across rescans', async () => {
  const p = fake();
  const { store } = p.services;
  const view = p.view;
  const claim = { context, ...version(view), findingId: 'A', requestKey: keys.A, withdrawalId: 'withdrawal' };
  const { claimId } = await success('Store.claim', store.claim(claim));
  const a = finding(view, 'A');
  a.state = 'uncertain';
  delete a.draft;
  delete a.draftId;
  view.counts.pending--;
  view.counts.blocked++;
  view.recall.revision++;
  await success('Store.commit', store.commit({ context, expectedRevision: claim.revision, view, claimId }));
  const next = await scan(p, 'unconfirmed');
  equal(finding(next, 'A').state, 'uncertain');
  equal(await store.claim({ ...claim, ...version(next) }), failed('BUSY'));
});
