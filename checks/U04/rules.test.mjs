import assert from 'node:assert/strict';
import { test } from 'node:test';
import { testIds } from '../../contracts/ui.mjs';
import { inputs } from '../../contracts/client.mjs';
import { review } from '../../contracts/examples.mjs';
import { allows, approval, approvedByHand, blockedText, decision, excludeReasons, failureText } from '../../src/frontend/actions/rules.mjs';
import { compile } from '../../tools/base/production.mjs';

const copy = () => structuredClone(review);
const a = view => view.findings.find(item => item.id === 'A');

test('approval is offered only for the exact approved text on a complete, open recall', () => {
  const ready = copy();
  assert.equal(inputs.approve(approval(ready, a(ready)).command), true);
  const changes = {
    draft: view => { a(view).draft += ' Extra.'; }, coverage: view => { view.recall.coverage = 'partial'; },
    phase: view => { view.recall.phase = 'closed'; }, state: view => { a(view).state = 'uncertain'; }, id: view => { delete a(view).draftId; }
  };
  for (const [name, change] of Object.entries(changes)) {
    const view = copy();
    change(view);
    assert.equal('command' in (approval(view, a(view)) ?? {}), false, name);
  }
});

test('manual approval requires a matching draft reference on the latest decision for this finding', () => {
  const view = copy();
  const finding = a(view);
  const event = { findingId: finding.id, action: 'approve', reason: 'manual-approval' };
  view.events.push(event);
  assert.equal(approvedByHand(view, finding), false);
  assert.equal(approvedByHand(view, { ...finding, draftId: undefined }), false);
  view.events.push({ ...event, externalId: finding.draftId, reason: 'other' });
  assert.equal(approvedByHand(view, finding), false);
  view.events.push({ ...event, externalId: finding.draftId });
  view.events.push({ findingId: 'D', action: 'assign' });
  assert.equal(approvedByHand(view, finding), true);
  view.events.push({ findingId: finding.id, action: 'assign' });
  assert.equal(approvedByHand(view, finding), false);
});

test('decisions follow the contract and carry fixed reason codes', () => {
  const view = copy();
  const d = view.findings.find(item => item.label === 'copy');
  assert.deepEqual(['confirm', 'verify', 'assign', 'escalate', 'exclude'].map(action => allows(view, d, action)), [false, true, true, true, false]);
  assert.deepEqual(['confirm', 'verify', 'assign', 'escalate', 'exclude'].map(action => allows(view, a(view), action)), [false, false, true, true, true]);
  for (const { value } of excludeReasons) assert.match(value, /^[a-z-]+$/);
  assert.equal(inputs.decide(decision(view, d, 'assign', { assignee: ' editor ' })), true);
  assert.equal(inputs.decide(decision(view, d, 'assign', { assignee: ' ' })), false);
});

test('messages never suggest resending or claim delivery', () => {
  for (const code of ['INVALID', 'DENIED', 'STALE', 'PARTIAL', 'BUSY', 'BLOCKED', 'UNCERTAIN', 'RETRY']) {
    for (const operation of ['approve', 'decide', 'check', 'reload']) {
      assert.ok(failureText(operation, { code }).length > 10);
      assert.doesNotMatch(failureText(operation, { code }), /\b(posted|delivered|resend)\b/i);
    }
  }
  assert.match(failureText('approve', { code: 'UNCERTAIN' }), /Do not send it again/);
  const view = copy();
  assert.equal(approvedByHand(view, a(view)), false);
  assert.match(blockedText(view, a(view)), /did not accept/);
});

test('compiles for production with the v1 test IDs and no preview markers', async () => {
  const output = await compile('src/frontend/actions/index.jsx', 'browser');
  for (const id of [testIds.preview, testIds.approve, testIds.cancel]) assert.ok(output.includes(`"${id}"`), id);
});
