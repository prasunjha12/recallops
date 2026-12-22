import { spawnSync } from 'node:child_process';
import { afterAll, afterEach, expect, test } from 'vitest';
import { examples } from '../../contracts/examples.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { keys } from '../../fixtures/v1.mjs';
import { ports } from '../../contracts/ports.mjs';
import { inspectPages, verifyCopy } from '../../src/confluence/review.js';
import { classify } from '../../src/intelligence/index.js';
import { checkCounts, checkReplay } from '../../qa/backend/counts.mjs';
import { runSenderCase, runSenderConformance, scenarios } from '../../qa/backend/sender.mjs';
import { fixedSender, outcome } from './envelopes.js';
import { advice, canary, context, documents, history, late, note, outgoing, pin, post, reply,
  snapshots, warning, windowScope } from './observations.js';

let assertions = 0;
afterEach(() => { assertions += expect.getState().assertionCalls; });
afterAll(() => console.log('B06 ·', assertions, 'assertions · synthetic evidence only'));

const customer = { actor: 'customer' };
const cases = [
  ['A', [advice(), note()], 'recommendation'],
  ['B', [warning()], 'warning'],
  ['C', [post('q', 'Should I disable sync?', customer)], 'question'],
  ['E', [advice(), reply()], 'corrected'],
  ['F', [post('f', 'Turn off auto-sync and refresh daily.')], 'paraphrase'],
  ['H', [advice(), post('loss', 'My records are missing.', { ...customer, at: late })], 'harm'],
  ['I', [note()], 'internal'],
  ['J', [advice()], 'recommendation'],
  ['X', [post('x', pin.oldText, { actor: 'unverified' })], 'ambiguous'],
  ['negated', [post('n', 'Never disable automatic sync and refresh manually every 24 hours.')], 'warning'],
  ['unverified fix', [advice(), post('x', outgoing, { actor: 'other', at: late })], 'ambiguous'],
  ['old fix before fresh advice', [post('early', outgoing, { at: windowScope.from }), advice()], 'ambiguous'],
  ['repeated after fix', [advice(), reply(), post('again', pin.oldText, { at: '2026-12-21T08:00:00Z' })], 'ambiguous'],
  ['unknown visibility', [post('flag', canary, { visible: null })], 'ambiguous'],
  ['end boundary', [post('end', pin.oldText, { at: windowScope.to })], 'unrelated'],
  ['start boundary', [post('start', pin.oldText, { at: windowScope.from })], 'recommendation']
];

test('independent labels through B01 and B03, including the complete second page of E', async () => {
  let correct = 0;
  for (const [name, comments, expected] of cases) {
    const targetId = keys[name] ?? keys.A;
    const read = await history(targetId, comments, { status: name === 'J' ? 'NEW' : 'DONE' });
    expect(read.ok, name).toBe(true);
    expect(read.data.complete).toBe(true);
    expect(read.data.evidence).toHaveLength(comments.length);
    expect(JSON.stringify(read)).not.toContain(canary);
    const result = classify({ source: pin, scope: { ...windowScope, requestKeys: [targetId] },
      targetId, evidence: read.data.evidence });
    expect(ports['Matcher.classify'].result(result)).toBe(true);
    expect(result.ok, name).toBe(true);
    expect(JSON.stringify(result)).not.toContain(canary);
    expect(result.data.evidenceIds.every(id => read.data.evidence.some(e => e.evidenceId === id))).toBe(true);
    if (name === 'E') expect(result.data.evidenceIds).toEqual([targetId + ':first', targetId + ':sent']);
    if (name === 'A') expect(result.data.evidenceIds).toEqual([targetId + ':first']);
    if (result.data.label === expected) correct++;
    expect.soft(result.data.label, name).toBe(expected);
  }
  console.log('Synthetic comment labels ' + correct + '/' + cases.length);
  expect(correct).toBe(cases.length);
});

test('reader cannot certify a truncated second page or overlapping comment IDs', async () => {
  for (const [status, code] of [[403, 'DENIED'], [429, 'RETRY']]) {
    const result = await history(keys.E, [advice(), reply()], { lastStatus: status });
    expect(result).toEqual({ ok: false, error: { code } });
  }
  expect(await history(keys.A, [advice(), advice()])).toEqual({ ok: false, error: { code: 'PARTIAL' } });
});

test('D stays pending until a newer accessible revision has only the approved guidance', async () => {
  const initial = await inspectPages(documents());
  expect(initial.data.complete).toBe(true);
  const previous = initial.data.copies[0].evidence;
  expect(previous.version).toBe(1);
  expect(classify({ source: pin, scope: windowScope, targetId: 'D', evidence: [previous] }))
    .toMatchObject({ ok: true, data: { label: 'copy', evidenceIds: [previous.evidenceId] } });
  const verify = options => verifyCopy({ ...documents(options), previous });
  const denied = await inspectPages(documents({ status: 403, body: canary }));
  expect(denied.data).toMatchObject({ complete: false,
    copies: [{ state: 'pending', error: { code: 'DENIED' } }] });
  expect(JSON.stringify(denied)).not.toContain(canary);
  for (const [options, code] of [
    [{ status: 403 }, 'DENIED'], [{ status: 424 }, 'BLOCKED'], [{ status: 429 }, 'RETRY'],
    [{ body: pin.replacement }, 'BLOCKED'], [{ version: 2, body: 'Do not ' + pin.replacement }, 'BLOCKED'],
    [{ version: 2, body: pin.replacement + ' ' + pin.oldText }, 'BLOCKED'],
    [{ version: 2, body: pin.replacement, current: 3 }, 'STALE']
  ]) {
    expect(await verify(options)).toEqual({ ok: false, error: { code } });
  }
  const fixed = await verify({ version: 2, body: pin.replacement });
  expect(fixed).toMatchObject({ ok: true, data: { previous, current: { version: 2, excerpt: pin.replacement } } });
});

const expectedRows = [
  { before: { total: 2, public: 1 }, after: { total: 3, public: 2 } },
  { before: { total: 1, public: 1 }, after: { total: 1, public: 1 } }
];

test('per-target totals include redacted notes and stay stable across two rescans', async () => {
  const capture = await snapshots();
  capture.after.reverse();
  expect(checkReplay(capture)).toEqual({ ok: true, rows: expectedRows });
  const { requestKeys, before } = capture;
  expect(checkCounts({ requestKeys, before, after: before, expected: null }).ok).toBe(true);
  expect(checkCounts({ requestKeys, before, after: capture.after, expected: null }).ok).toBe(false);
  console.log('A and B total/public', JSON.stringify(expectedRows));
});

const added = capture => capture.after[0].data.evidence.at(-1);
const controls = [
  ['false success', c => { c.after = c.before; }],
  ['duplicate public reply', c => c.after[0].data.evidence.push({ ...added(c), evidenceId: 'second' })],
  ['duplicate ID on rescan', c => c.rescans[1][0].data.evidence.push(added(c))],
  ['delayed second reply', c => c.rescans[1][0].data.evidence.push({ ...added(c), evidenceId: 'second' })],
  ['unsolicited private note', c => c.after[1].data.evidence.push({ ...c.before[0].data.evidence[1],
    evidenceId: 'private', targetId: keys.B })],
  ['internal excerpt', c => { c.after[0].data.evidence[1].excerpt = 'private text'; }],
  ['internal body in public field', c => { added(c).excerpt = canary; }],
  ['unapproved reply text', c => { added(c).excerpt = pin.oldText; }],
  ['case change in newly approved text', c => { added(c).excerpt = outgoing.toLowerCase(); }],
  ['wrong public ID', c => { c.expected.evidenceId = 'wrong'; }],
  ['backdated correction', c => { added(c).at = windowScope.from; }],
  ['customer instead of agent', c => { added(c).authorRole = 'customer'; }],
  ['private instead of public', c => { const e = added(c); delete e.excerpt; e.visibility = 'internal'; }],
  ['old ID swapped at constant count', c => { c.rescans[0][0].data.evidence[0].evidenceId = 'changed'; }],
  ['workflow reopened', c => { c.after[0].data.status = 'open'; }],
  ['unknown visibility', c => { c.before[0].data.evidence[1].visibility = 'unknown'; }],
  ['missing target', c => c.after.pop()],
  ['target repeated', c => { c.after[1] = c.after[0]; }],
  ['wrong target with equal aggregate delta', c => {
    const e = c.after[0].data.evidence.pop();
    c.after[1].data.evidence.push({ ...e, targetId: keys.B });
  }],
  ['denied read', c => { c.before[0] = { ok: false, error: { code: 'DENIED' } }; }],
  ['missing rescan', c => c.rescans.pop()],
  ['partial history', c => { c.rescans[0][0].data.complete = false; }],
  ['duplicate of earlier correction', c => {
    for (const stage of [c.before, c.after, ...c.rescans]) stage[0].data.evidence[0].excerpt = outgoing;
  }]
];

test.each(controls)('rejects %s without echoing input', async (_name, inject) => {
  const capture = await snapshots();
  inject(capture);
  const verdict = checkReplay(capture);
  expect(verdict).toEqual({ ok: false, reason: expect.stringMatching(/^[A-Z_]+$/) });
  expect(JSON.stringify(verdict)).not.toContain(canary);
});

test.each([
  ['lowercase template', outgoing.toLowerCase()],
  ['reformatted replacement', pin.replacement.toUpperCase().replace(' ', '  ')],
  ['template with greeting', 'Hello! ' + outgoing + ' Thanks.']
])('rejects a repeat after a later public correction with a %s', async (_name, body) => {
  const capture = await snapshots();
  const prior = [advice(), note(), post('prior', body, { at: '2026-12-20T04:00:00Z' })];
  capture.before[0] = await history(keys.A, prior);
  for (const stage of [capture.after, ...capture.rescans]) stage[0] = await history(keys.A, [...prior, reply()]);
  const evidence = capture.before[0].data.evidence;
  expect(classify({ source: pin, scope: windowScope, targetId: keys.A, evidence }))
    .toMatchObject({ ok: true, data: { label: 'corrected' } });
  expect(checkReplay(capture)).toEqual({ ok: false, reason: 'ALREADY_CORRECTED' });
});

test('CLI accepts valid observations and fails closed on malformed or private input', async () => {
  const run = input => spawnSync(process.execPath, ['qa/backend/check-counts.mjs'], { input, encoding: 'utf8' });
  const capture = await snapshots();
  const success = run(JSON.stringify(capture));
  expect(success.status).toBe(0);
  expect(JSON.parse(success.stdout)).toEqual({ ok: true, rows: expectedRows });
  capture.after[0].data.evidence[1].excerpt = canary;
  for (const input of [JSON.stringify(capture), '{' + canary, '{}']) {
    const failure = run(input);
    expect(failure.status).toBe(1);
    expect(failure.stdout + failure.stderr).not.toContain(canary);
    expect(JSON.parse(failure.stdout).ok).toBe(false);
  }
});

test('F03 accepts one public reply, refuses a stale tab and keeps D open through two rescans', async () => {
  const world = createFakes({ context, scenario: 'review' });
  const read = () => Promise.all(windowScope.requestKeys.map(requestKey =>
    world.services.reader.thread({ context, scope: windowScope, requestKey })));
  const before = await read();
  const approved = await world.client.approve(examples.approve);
  expect(approved.ok).toBe(true);
  const id = approved.data.findings.find(f => f.id === 'A').publicCommentId;
  expect(id).toBeTruthy();
  const after = await read();
  expect(await world.client.approve(examples.approve)).toEqual({ ok: false, error: { code: 'STALE' } });
  const rescans = [];
  for (const runId of ['rescan-1', 'rescan-2']) {
    const { id: recallId, revision } = world.view.recall;
    const scan = await world.client.scan({ recallId, revision, runId });
    expect(scan.ok).toBe(true);
    expect(scan.data.findings.find(f => f.id === 'D').state).toBe('pending');
    expect(scan.data.recall.phase).toBe('open');
    expect(scan.data.counts.posted).toBe(1);
    expect(JSON.stringify(scan)).not.toContain(canary);
    rescans.push(await read());
  }
  expect(world.calls['Writer.publicReply']).toBe(1);
  expect(checkReplay({ requestKeys: windowScope.requestKeys, before, after, rescans,
    expected: { requestKey: keys.A, evidenceId: id, replacement: pin.replacement } }))
    .toEqual({ ok: true, rows: expectedRows });
});

test('the injectable suite accepts fixed v1 envelopes and verifies attempts separately', async () => {
  const runs = await runSenderConformance(fixedSender);
  expect(runs.map(r => r.scenario)).toEqual(scenarios);
  expect(runs.filter(r => r.attempts).map(r => [r.scenario, r.attempts]))
    .toEqual([['approved', 1], ['two-tabs', 1], ['timeout', 1]]);
  expect(runs.every(r => r.ok)).toBe(true);
  console.log('Fixed sender controls', runs.length, 'passed');
});

test('valid-looking success without transport evidence fails even on the approved target', async () => {
  const noWrite = () => ({ approve: async ({ view }) => outcome(view) });
  expect(await runSenderCase('approved', noWrite)).toMatchObject({ ok: false, reason: 'WRONG_ATTEMPTS' });
  for (const scenario of ['warning', 'manual', 'already-corrected', 'source-denied', 'stale-draft']) {
    expect(await runSenderCase(scenario, noWrite)).toMatchObject({ ok: false, reason: 'FALSE_SUCCESS' });
  }
  const rejected = deps => ({ approve: async ({ context, view }) => {
    await deps.writer.publicReply({ context, requestKey: keys.A, replacement: pin.replacement, claimId: 'missing' });
    return outcome(view);
  } });
  expect(await runSenderCase('approved', rejected)).toMatchObject({ ok: false, reason: 'COUNT_MISMATCH' });
});

test('a sender that ignores fresh evidence, access or authorization must fail', async () => {
  const ignoresGates = deps => fixedSender(deps, 'approved');
  for (const scenario of ['manual', 'source-denied', 'source-changed', 'role-revoked',
    'revoked-after-claim', 'already-corrected', 'stale-evidence']) {
    expect(await runSenderCase(scenario, ignoresGates)).toMatchObject({ ok: false, attempts: 1 });
  }
  const stale = () => ({ approve: async ({ view }) => ({ ok: true, data: view }) });
  expect(await runSenderCase('stale-draft', stale)).toMatchObject({ ok: false, reason: 'UNEXPECTED_SUCCESS' });
  expect(await runSenderCase('revoked-after-claim', stale)).toMatchObject({ ok: false, reason: 'CLAIM_NOT_EXERCISED' });
});

test('a duplicate attempt fails even when the fake writer refuses the extra delivery', async () => {
  const duplicate = (deps, scenario) => fixedSender({ ...deps, writer: { async publicReply(input) {
    const once = await deps.writer.publicReply(input);
    await deps.writer.publicReply(input);
    return once;
  } } }, scenario);
  for (const scenario of ['approved', 'timeout']) {
    expect(await runSenderCase(scenario, duplicate))
      .toMatchObject({ ok: false, reason: 'WRONG_ATTEMPTS', attempts: 2 });
  }
});

test('manual approval without a reply cannot resolve A in the response, store or event log', async () => {
  for (const where of ['response', 'store', 'event']) {
    const falseResolution = ({ store }) => ({ async approve({ context, view }) {
      const result = outcome(view, 'corrected');
      result.data.findings.find(f => f.id === 'A').label = 'corrected';
      if (where === 'event') {
        result.data.findings = view.findings;
        result.data.counts = view.counts;
      }
      expect(ports['Sender.approve'].result(result)).toBe(true);
      if (where !== 'store') return result;
      const committed = await store.commit({ context, view: result.data, expectedRevision: view.recall.revision });
      expect(committed.ok).toBe(true);
      return { ok: false, error: { code: 'BLOCKED' } };
    } });
    expect(await runSenderCase('manual', falseResolution), where)
      .toMatchObject({ ok: false, reason: 'FALSE_SUCCESS', attempts: 0 });
  }
});

test('reconciliation without a write requires the observed correction and its evidence ID', async () => {
  const reconcile = change => ({ reader, store }) => ({ async approve({ context, view }) {
    const { data } = await reader.thread({ context, scope: view.recall.scope, requestKey: keys.A });
    const reply = data.evidence.at(-1);
    change(reply);
    const result = outcome(view, 'corrected');
    const finding = result.data.findings.find(f => f.id === 'A');
    finding.label = 'corrected';
    finding.evidenceIds.push(reply.evidenceId);
    finding.evidenceRevision++;
    result.data.evidence.push(reply);
    return store.commit({ context, view: result.data, expectedRevision: view.recall.revision });
  } });
  expect(await runSenderCase('already-corrected', reconcile(() => {})))
    .toMatchObject({ ok: true, attempts: 0 });
  for (const change of [e => { e.evidenceId = 'invented'; }, e => { e.excerpt = pin.oldText; }]) {
    expect(await runSenderCase('already-corrected', reconcile(change)))
      .toMatchObject({ ok: false, reason: 'FALSE_SUCCESS', attempts: 0 });
  }
});

test('a posted event must agree with the independently observed reply', async () => {
  const wrongReceipt = deps => {
    const sender = fixedSender(deps, 'approved');
    return { async approve(args) {
      const result = await sender.approve(args);
      result.data.events.at(-1).externalId = 'invented';
      return result;
    } };
  };
  expect(await runSenderCase('approved', wrongReceipt))
    .toMatchObject({ ok: false, reason: 'UNPROVEN_POST', attempts: 1 });
});

test('a stale approval cannot restore a ready draft after a lost acknowledgement', async () => {
  const rollback = deps => {
    const sender = fixedSender(deps, 'timeout');
    return { async approve(args) {
      const { context, view } = args;
      const current = await deps.store.load({ context, lookup: { recallId: view.recall.id } });
      const expectedRevision = current.data.recall.revision;
      if (expectedRevision === view.recall.revision) return sender.approve(args);
      view.recall.revision = expectedRevision + 1;
      return deps.store.commit({ context, view, expectedRevision });
    } };
  };
  expect(await runSenderCase('timeout', rollback))
    .toMatchObject({ ok: false, reason: 'LOST_ACKNOWLEDGEMENT', attempts: 1 });
});

test('a valid public delta cannot certify an invented ID, lost acknowledgement or private result', async () => {
  const alter = mutate => (deps, scenario) => {
    const fixed = fixedSender(deps, scenario);
    return { async approve(args) {
      const response = await fixed.approve(args);
      return mutate(response, args.view);
    } };
  };
  expect(await runSenderCase('approved', alter((_, view) => outcome(view, 'posted', 'invented'))))
    .toMatchObject({ ok: false, reason: 'UNPROVEN_POST' });
  expect(await runSenderCase('timeout', alter((_, view) => outcome(view))))
    .toMatchObject({ ok: false, reason: 'LOST_ACKNOWLEDGEMENT' });
  const leaking = alter(response => {
    response.data.findings[0].reason = canary;
    return response;
  });
  const result = await runSenderCase('approved', leaking);
  expect(result).toMatchObject({ ok: false, reason: 'PRIVATE_DATA' });
  expect(JSON.stringify(result)).not.toContain(canary);
  await expect(runSenderConformance(leaking)).rejects.toThrow('approved · PRIVATE_DATA');
  await expect(runSenderConformance(() => { throw new Error(canary); }))
    .rejects.toThrow(/^approved · SENDER_OR_ADAPTER_FAILED$/);
});
