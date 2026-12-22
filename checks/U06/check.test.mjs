import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { correctionText, resolved } from '../../contracts/model.mjs';
import { copyFixedAt, keys, scope, source } from '../../fixtures/v1.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { validate, destinations } from './validate.mjs';

const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const pack = {
  guide: read('demo/README.md'), checklist: read('demo/checklist.md'),
  shots: read('demo/shots.md'), draft: read('submission/draft/devpost.md')
};
let checks = 0;
function equal(actual, expected) {
  assert.deepEqual(actual, expected);
  checks++;
}
function rejects(run, reason) {
  assert.throws(run, reason);
  checks++;
}
after(() => console.log('U06 ·', checks, 'replay assertions including negative controls'));

test('judge handout, evidence map, Devpost draft and timed narration agree', () => {
  equal(validate(pack), { steps: 8, claims: 12, shots: 10, duration: 240 });
});

test('missing setup, a changed correction, missing proof and incorrect counts fail', () => {
  for (let i = 1; i <= 8; i++) {
    const parts = pack.guide.split(/^## /m);
    parts.splice(i, 1);
    rejects(() => validate({ ...pack, guide: parts.join('## ') }), /Missing setup/);
  }
  for (const text of ['Site admin', 'Restricted user', 'Disposable twins', correctionText(source()), 'Never retry']) {
    rejects(() => validate({ ...pack, guide: pack.guide.replace(text, '') }), /Missing guide/);
  }
  rejects(() => validate({ ...pack, guide: pack.guide.replace('| +1 | 0 |', '| +1 | +1 |') }), /deep-equal/);
  rejects(() => validate({ ...pack, checklist: pack.checklist.replace(/^\| VERIFY .*\n/m, '') }), /Missing proof/);
  rejects(() => validate({ ...pack, draft: pack.draft.replace('public YouTube', 'unlisted video') }), /Missing entry/);
});

test('only reviewed public references are allowed in the draft packet', () => {
  for (const url of ['https://tenant.atlassian.net/wiki', 'http://127.0.0.1:4173', 'https://10.1.1.1',
    '//intranet', 'file:///tmp/local', 'https://www.youtube.com/watch?v=draft',
    'https://codegeist2026.devpost.com/rules?redirect=private']) {
    rejects(() => validate({ ...pack, draft: pack.draft + '\n[Link](' + url + ')' }), /destination/);
  }
  for (const link of ['localhost:4173', 'private.example.net', 'person@example.invalid',
    '[site]: https://example.invalid', '<a href="private">install</a>']) {
    rejects(() => destinations(link), /destination/);
  }
});

test('accept the 255 second boundary, reject overruns, discontinuity and unsupported narration', () => {
  const finish = time => validate({ ...pack, shots: pack.shots.replace('| 04:00 |', '| ' + time + ' |') });
  equal(finish('04:15').duration, 255);
  rejects(() => finish('04:16'), /Duration/);
  rejects(() => finish('04:60'), /timecode/);
  rejects(() => validate({ ...pack, shots: pack.shots.replace('| 01:40 | 02:00', '| 01:41 | 02:00') }), /Gap/);
  rejects(() => validate({ ...pack, shots: pack.shots.replace('| DENIAL |', '| UNKNOWN |') }), /proof code/);
});

test('continuous synthetic replay from empty through approval, two rescans and verified closure', async () => {
  const context = { actorId: 'reviewer', installationId: 'judge-fixture' };
  const fake = createFakes({ context, scenario: 'empty' });
  const client = fake.client;
  const success = async pending => {
    const result = await pending;
    equal(result.ok, true);
    return result.data;
  };
  const version = () => ({ recallId: fake.view.recall.id, revision: fake.view.recall.revision });
  const finding = id => fake.view.findings.find(item => item.id === id);
  const target = id => ({ ...version(), findingId: id, evidenceRevision: finding(id).evidenceRevision });
  const decide = (action, extra = {}) => client.decide({ ...target('D'), action, reason: 'judge-replay', ...extra });
  const scan = runId => success(client.scan({ ...version(), runId }));
  async function history(requestKey) {
    const result = await success(fake.services.reader.thread({ context, requestKey, scope: scope() }));
    equal(result.complete, true);
    if (requestKey === keys.A) equal(result.status, 'closed');
    return result.evidence.filter(item => item.visibility === 'public');
  }
  const baseline = [(await history(keys.A)).length, (await history(keys.B)).length];
  const counts = async () => {
    const a = await history(keys.A);
    const b = await history(keys.B);
    equal([a.length - baseline[0], b.length - baseline[1]], [1, 0]);
    equal(a.at(-1).excerpt, correctionText(source()));
    equal(a.at(-1).evidenceId, finding('A').publicCommentId);
    equal(fake.calls['Writer.publicReply'], 1);
  };

  equal(await success(client.get({ latest: true })), null);
  const pin = await success(client.source({ pageId: 'S', oldVersion: 1 }));
  equal(pin, source());
  const initial = await success(client.start({ clientId: 'judge-run', scope: scope(), source: pin }));
  equal(initial.recall.coverage, 'pending');
  const first = await scan('initial');
  equal(first.findings.map(item => [item.id, item.state]), [['A', 'ready'], ['B', 'excluded'], ['D', 'pending']]);
  equal(JSON.stringify(first).includes('PRIVATE-CANARY'), false);
  await success(decide('assign', { assignee: 'editor' }));
  equal(fake.calls['Writer.publicReply'], 0);
  const approval = { ...target('A'), draftId: finding('A').draftId };
  equal(finding('A').draft, correctionText(pin));
  const posted = await success(client.approve(approval));
  equal(await client.approve(approval), { ok: false, error: { code: 'STALE' } });
  await counts();
  equal(await success(client.get({ latest: true })), posted);
  for (const run of ['rescan-one', 'rescan-two']) {
    await scan(run);
    equal(finding('D').state, 'assigned');
    equal(finding('D').assignee, 'editor');
    await counts();
  }
  equal(await client.close(version()), { ok: false, error: { code: 'BLOCKED' } });
  equal(await decide('verify'), { ok: false, error: { code: 'BLOCKED' } });
  fake.setTime(copyFixedAt);
  const verified = await success(decide('verify'));
  equal(finding('D').evidenceIds, ['D-1', 'D-2']);
  equal(resolved(verified), true);
  await success(client.close(version()));
  equal((await success(client.get({ latest: true }))).recall.phase, 'closed');
  equal(await client.scan({ ...version(), runId: 'after-close' }), { ok: false, error: { code: 'BLOCKED' } });
  await counts();
});
