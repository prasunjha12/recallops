import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createSender, reconcile } from '../../src/corrections/index.js';
import { isView } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { comment, keys, source } from '../../fixtures/v1.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { compile } from '../../tools/base/production.mjs';
import { clearDraft, prepare } from '../../tools/fakes/views.mjs';
import { CANARY, createWorld, must, tab, template } from './world.js';

const failed = code => ({ ok: false, error: { code } });
const levels = /** @type {const} */ (['log', 'info', 'warn', 'error', 'debug']);
const claims = world => [...world.rows.keys()].filter(key => key.startsWith('p03:claim:'));
const actions = view => view.events.map(event => `${event.action}:${event.reason}`);
let assertions = 0;
let world;

beforeEach(() => { for (const level of levels) vi.spyOn(console, level).mockImplementation(() => {}); });
afterEach(() => {
  for (const level of levels) expect(console[level]).not.toHaveBeenCalled();
  // Whatever happened: one post at most per request, only the fixed text, nothing private stored.
  if (world) {
    expect(new Set(world.posts.map(post => post.key)).size).toBe(world.posts.length);
    for (const post of world.posts) expect(post.body).toEqual({ body: template, public: true });
    expect(JSON.stringify([...world.rows])).not.toContain(CANARY);
  }
  world = undefined;
  assertions += expect.getState().assertionCalls;
  vi.restoreAllMocks();
});
afterAll(() => { process.stdout.write(`B04 · ${assertions} assertions · synthetic site only\n`); });

/** Expect a refusal with no post, no reservation and no stored change. */
async function refuses(pending, code) {
  const before = world.writes;
  expect(await pending).toEqual(failed(code));
  expect([world.posts.length, claims(world).length, world.writes]).toEqual([0, 0, before]);
}

describe('one approved reply', () => {
  test('approving A posts the fixed text once, stores the public ID and leaves B alone', async () => {
    world = createWorld();
    const page = await world.recall(['A', 'B']);
    expect(page.finding('A').draft).toBe(template);
    expect(world.posts).toEqual([]);
    const result = await page.approve('A');
    expect(result.ok && isView(result.data)).toBe(true);
    const finding = result.data.findings.find(item => item.id === 'A');
    expect(finding).toMatchObject({ state: 'posted', publicCommentId: String(world.publicReplies(keys.A)[0].id) });
    expect(finding).not.toHaveProperty('draft');
    expect(actions(result.data).slice(-2)).toEqual(['approve:draft-approved', 'posted:public-id']);
    expect(result.data.events.at(-1)).toMatchObject({ actorId: 'agent-1', findingId: 'A', externalId: finding.publicCommentId });
    expect(world.posts).toEqual([{ key: keys.A, actorId: 'agent-1', body: { body: template, public: true } }]);
    expect(world.comments.get(keys.B)).toHaveLength(1);
    expect(await page.load()).toEqual(result.data);
    expect(await page.approve('A')).toEqual(failed('BLOCKED'));
    expect(JSON.stringify(result)).not.toContain(CANARY);
  });

  test('a second tab holding the old view cannot send again', async () => {
    world = createWorld();
    const first = await world.recall(['A']);
    const second = await tab(world, first.context, 'recall-1');
    await must(first.approve('A'));
    expect(await second.approve('A')).toEqual(failed('STALE'));
    expect(world.posts).toHaveLength(1);
  });

  test('ten simultaneous approvals produce one post and one recorded reply', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    const results = await Promise.all(Array.from({ length: 10 }, () => page.approve('A')));
    expect(results.filter(result => result.ok)).toHaveLength(1);
    expect(results.filter(result => !result.ok).every(result => ['BUSY', 'STALE', 'BLOCKED'].includes(result.error.code))).toBe(true);
    expect(world.posts).toHaveLength(1);
    expect((await page.load()).counts.posted).toBe(1);
  });

  test('two recalls by different agents for the same request send one reply', async () => {
    world = createWorld();
    const [one, two] = [await world.recall(['A']), await world.recall(['A'], { recallId: 'recall-2', actorId: 'agent-2' })];
    const results = await Promise.all([one.approve('A'), two.approve('A')]);
    expect(results.filter(result => result.ok)).toHaveLength(1);
    expect(world.posts).toHaveLength(1);
    // A later attempt from the losing recall sees the reply in history.
    const loser = results[0].ok ? two : one;
    await loser.load();
    expect(await loser.approve('A')).toEqual(failed('STALE'));
    expect(claims(world)).toHaveLength(1);
  });
});

describe('refused before anything is reserved', () => {
  test.each([
    ['guessed draft', { draftId: 'draft-guess' }, 'STALE'], ['old evidence', { evidenceRevision: 9 }, 'STALE'],
    ['old recall revision', { revision: 1 }, 'STALE'], ['unknown finding', { findingId: 'Z' }, 'DENIED'],
    ['injected message', { message: 'Send this instead' }, 'INVALID'], ['injected role', { role: 'admin' }, 'INVALID']
  ])('%s', async (_, changes, code) => {
    world = createWorld();
    await refuses((await world.recall(['A'])).approve('A', changes), code);
  });

  test.each([['B', 'warning'], ['E', 'already corrected'], ['F', 'unconfirmed paraphrase'], ['H', 'harm'], ['I', 'internal only'], ['X', 'unknown author']])(
    '%s (%s) has no approvable draft', async alias => {
      world = createWorld();
      const page = await world.recall([alias]);
      expect(page.finding(alias)).not.toHaveProperty('draft');
      await refuses(page.approve(alias), 'BLOCKED');
    });

  test('another agent cannot approve this recall, and a forged view changes nothing', async () => {
    world = createWorld();
    const page = await world.recall(['A', 'B']);
    const args = { context: page.context, view: structuredClone(page.view), command: page.command('A') };
    await refuses(world.modules().sender.approve({ ...args, context: { ...page.context, actorId: 'agent-2' } }), 'DENIED');
    await refuses(world.modules().sender.approve({ ...args, context: { ...page.context, installationId: 'install-2' } }), 'DENIED');
    // Pretend the excluded warning on B is ready.
    const forged = structuredClone(page.view);
    prepare(forged, forged.findings[1]);
    forged.counts = { ...forged.counts, pending: 2, excluded: 0 };
    expect(isView(forged)).toBe(true);
    await refuses(world.modules().sender.approve({ ...args, view: forged,
      command: page.command('B', { draftId: forged.findings[1].draftId }) }), 'BLOCKED');
  });

  test.each([
    ['role revoked', () => world.revoked.add('agent-1'), 'DENIED'],
    ['request access lost', () => world.hidden.add(keys.A), 'DENIED'],
    ['source page access lost', () => world.hidden.add('S'), 'DENIED'],
    ['source page has a newer version', () => { world.page.version = 3; }, 'STALE'],
    ['source page text changed', () => { world.page.text = 'Contact support.'; }, 'STALE'],
    ['colleague already posted the correction', () => world.say(keys.A, template), 'STALE'],
    ['unverified author already posted the replacement', () => world.say(keys.A, source().replacement, 'bot-9'), 'STALE'],
    ['agent retracted the advice', () => world.say(keys.A, 'Please ignore my earlier advice.'), 'STALE'],
    ['customer reported missing records', () => world.say(keys.A, 'My records are missing.', 'cust-1'), 'STALE'],
    ['advice was edited', () => { world.comments.get(keys.A)[0].body = 'Hello.'; }, 'STALE'],
    ['advice was deleted', () => { world.comments.get(keys.A).shift(); }, 'STALE'],
    ['advice was made internal', () => { world.comments.get(keys.A)[0].public = false; }, 'STALE']
  ])('%s', async (_, change, code) => {
    world = createWorld();
    const page = await world.recall(['A']);
    change();
    await refuses(page.approve('A'), code);
  });

  test('repeat and edit protection does not depend on the matcher', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    const { evidenceIds } = page.finding('A');
    const matcher = { classify: () => ({ ok: true, data: { label: 'recommendation', reason: 'public-advice', evidenceIds } }) };
    const posted = world.say(keys.A, `Hi Sam. ${template} Regards`, 'bot-9');
    await refuses(page.approve('A', { overrides: { matcher } }), 'STALE');
    world.comments.get(keys.A).splice(world.comments.get(keys.A).indexOf(posted), 1);
    // Still classified as the same advice, but no longer the words the reviewer saw.
    world.comments.get(keys.A)[0].body = `Hi, please ${source().oldText}`;
    await refuses(page.approve('A'), 'STALE');
  });

  test('unrelated new comments do not block an approval', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    world.say(keys.A, 'Thanks!', 'cust-1');
    world.say(keys.A, CANARY + ' note', 'agent-2', false);
    expect((await must(page.approve('A'))).counts.posted).toBe(1);
  });

  test('a confirmed paraphrase can be approved, with a recorded confirmation only', async () => {
    world = createWorld();
    const page = await world.recall(['F']);
    await page.decide('F', 'confirm', (finding, view) => prepare(view, finding));
    expect((await must(page.approve('F'))).findings[0].state).toBe('posted');
    world = createWorld();
    const skipped = await world.recall(['F']);
    await skipped.decide('F', 'assign', (finding, view) => prepare(view, finding));
    await refuses(skipped.approve('F'), 'STALE');
  });

  test('read failures, rate limits and broken dependencies fail closed', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    const real = world.modules();
    const boom = async () => { throw new Error(CANARY); };
    for (const [overrides, code] of [
      [{ store: { ...real.store, load: boom } }, 'RETRY'], [{ auth: { canReview: boom } }, 'DENIED'],
      [{ auth: { canReview: async () => ({ ok: true }) } }, 'DENIED'], [{ reader: { ...real.reader, thread: boom } }, 'PARTIAL'],
      [{ reader: { ...real.reader, thread: async () => failed('RETRY') } }, 'RETRY'], [{ reader: { ...real.reader, page: boom } }, 'PARTIAL'],
      [{ matcher: { classify: () => { throw new Error(CANARY); } } }, 'PARTIAL'],
      [{ reader: { ...real.reader, thread: async args => { const r = await real.reader.thread(args); return { ok: true, data: { ...r.data, complete: false } }; } } }, 'PARTIAL'],
      [{ now: () => 'yesterday' }, 'BLOCKED'], [{ newId: () => 'same' }, 'BLOCKED'], [{ deliveryMode: 'other' }, 'BLOCKED'], [{ sourceMode: 'manual' }, 'BLOCKED']
    ]) await refuses(page.approve('A', { overrides }), code);
  });

  test('an incomplete scan cannot send', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    await page.decide('A', 'scan', (_, view) => { view.recall.coverage = 'partial'; view.recall.gaps = ['unread-0']; });
    await refuses(page.approve('A'), 'BLOCKED');
  });
});

describe('changes after the reservation', () => {
  /** Run `change` once, on the first site call after the claim is stored. */
  const afterClaim = change => { world.onCall = () => { if (claims(world).length) { world.onCall = null; change(); } }; };
  test.each([
    ['role revoked', () => world.revoked.add('agent-1'), 'DENIED'],
    ['colleague posts the correction', () => world.say(keys.A, template), 'STALE'],
    ['source page changes', () => { world.page.version = 3; }, 'STALE'],
    ['request is reopened', () => { world.status[keys.A] = 'INDETERMINATE'; }, 'STALE']
  ])('%s: no post, and the finding shows as blocked', async (_, change, code) => {
    world = createWorld();
    const page = await world.recall(['A']);
    afterClaim(change);
    expect(await page.approve('A')).toEqual(failed(code));
    expect(world.posts).toEqual([]);
    await page.load();
    expect(page.finding('A').state).toBe('blocked');
    expect(actions(page.view).at(-1)).toBe('blocked:recheck-failed');
  });

  test('a decision saved by another tab during approval stops the post', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    const other = await tab(world, page.context, 'recall-1');
    const { reader } = world.modules();
    let reads = 0;
    const thread = async args => {
      if (++reads === 2) await other.decide('A', 'exclude', finding => { clearDraft(finding); finding.state = 'excluded'; });
      return reader.thread(args);
    };
    expect(await page.approve('A', { overrides: { reader: { ...reader, thread } } })).toEqual(failed('STALE'));
    expect(world.posts).toEqual([]);
    await page.load();
    expect(page.finding('A').state).toBe('excluded'); // The newer human decision wins.
  });
});

describe('unknown and refused outcomes', () => {
  test('a timeout after the site accepted the reply stays uncertain and is never resent', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    world.onPost = accept => { accept(); throw new Error('timeout ' + CANARY); };
    expect(await page.approve('A')).toEqual(failed('UNCERTAIN'));
    await page.load();
    expect(page.finding('A')).toMatchObject({ state: 'uncertain' });
    expect(page.finding('A')).not.toHaveProperty('publicCommentId');
    expect(page.view.counts).toMatchObject({ blocked: 1, posted: 0 });
    expect(await page.approve('A')).toEqual(failed('BLOCKED'));
    // A new recall for the same request cannot send either.
    const again = await world.recall(['A'], { recallId: 'recall-2', actorId: 'agent-2' });
    expect(again.finding('A').state).toBe('corrected');
    expect(world.posts).toHaveLength(1);
    // Confirmed later from history, without claiming that this app posted it.
    const { evidence } = await must(world.modules().reader.thread({ context: page.context, scope: page.view.recall.scope, requestKey: keys.A }));
    expect(reconcile({ finding: page.finding('A'), evidence, source: source() })).toMatchObject({ state: 'corrected' });
  });

  test('a timeout before acceptance stays unresolved, and a new recall still cannot send', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    world.onPost = () => { throw new Error('timeout'); };
    expect(await page.approve('A')).toEqual(failed('UNCERTAIN'));
    await page.load();
    const { evidence } = await must(world.modules().reader.thread({ context: page.context, scope: page.view.recall.scope, requestKey: keys.A }));
    expect(reconcile({ finding: page.finding('A'), evidence, source: source() })).toEqual({ state: 'unresolved' });
    const again = await world.recall(['A'], { recallId: 'recall-2', actorId: 'agent-2' });
    expect(await again.approve('A')).toEqual(failed('BUSY'));
    expect(world.posts).toHaveLength(1);
    expect(world.publicReplies(keys.A)).toEqual([]);
  });

  test.each([[400, 'invalid'], [403, 'denied'], [409, 'blocked'], [429, 'retry']])(
    'HTTP %i is recorded as blocked and not retried', async (status, reason) => {
      world = createWorld();
      const page = await world.recall(['A']);
      world.onPost = () => ({ status, body: {} });
      const view = await must(page.approve('A'));
      expect(view.findings[0].state).toBe('blocked');
      expect(actions(view).at(-1)).toBe('blocked:reply-' + reason);
      await page.load();
      expect(await page.approve('A')).toEqual(failed('BLOCKED'));
      expect(world.posts).toHaveLength(1);
    });

  test.each([[500, {}], [201, { id: 5 }], [201, { id: 5, public: false }], [201, { public: true }]])(
    'HTTP %i with %j proves nothing and is uncertain', async (status, body) => {
      world = createWorld();
      const page = await world.recall(['A']);
      world.onPost = () => ({ status, body });
      expect(await page.approve('A')).toEqual(failed('UNCERTAIN'));
      expect((await page.load()).findings[0].state).toBe('uncertain');
    });

  test('a lost storage acknowledgment after posting is recovered, not repeated', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    const { create } = world.storage;
    world.storage.create = async (key, value) => {
      const saved = await create(key, value);
      if (world.posts.length && key.startsWith('p03:revision:')) { world.storage.create = create; throw new Error('lost'); }
      return saved;
    };
    const view = await must(page.approve('A'));
    expect(view.counts.posted).toBe(1);
    expect(view.events.filter(event => event.action === 'posted')).toHaveLength(1);
    expect(await page.load()).toEqual(view);
  });

  test('a decision saved while the post was in flight keeps both facts', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    const other = await tab(world, page.context, 'recall-1');
    world.onPost = async accept => {
      const response = accept();
      await other.decide('A', 'assign', finding => { clearDraft(finding); finding.state = 'assigned'; finding.assignee = 'editor'; });
      return response;
    };
    const view = await must(page.approve('A'));
    expect(view.findings[0]).toMatchObject({ state: 'posted', assignee: 'editor' });
    expect(actions(view).slice(-3)).toEqual(['assign:reviewer-assign', 'approve:draft-approved', 'posted:public-id']);
  });

  test('if storage is down after posting, the result is uncertain and the reservation holds', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    const { create } = world.storage;
    world.storage.create = async (key, value) => { if (world.posts.length) throw new Error('down'); return create(key, value); };
    expect(await page.approve('A')).toEqual(failed('UNCERTAIN'));
    world.storage.create = create;
    await page.load();
    expect(await page.approve('A')).toEqual(failed('STALE'));
    expect(world.posts).toHaveLength(1);
  });

  test('an unknown reservation result sends nothing', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    const { create } = world.storage;
    world.storage.create = async (key, value) => { const saved = await create(key, value); if (key.startsWith('p03:claim:')) throw new Error('lost'); return saved; };
    expect(await page.approve('A')).toEqual(failed('UNCERTAIN'));
    world.storage.create = create;
    expect(await page.approve('A')).toEqual(failed('BUSY'));
    expect(world.posts).toEqual([]);
  });
});

describe('delivery modes', () => {
  test('manual: records approval, keeps the text to copy, never posts and never says posted', async () => {
    world = createWorld({ deliveryMode: 'manual' });
    const page = await world.recall(['A']);
    const view = await must(page.approve('A'));
    expect(view.findings[0]).toMatchObject({ state: 'ready', draft: template });
    expect(actions(view).at(-1)).toBe('approve:manual-approval');
    expect(view.counts).toMatchObject({ pending: 1, posted: 0 });
    await page.load();
    expect(await must(page.approve('A'))).toEqual(view); // Approving twice records it once.
    expect([world.posts.length, claims(world).length]).toEqual([0, 0]);
    // An agent pastes the text by hand. Public history then proves it.
    world.say(keys.A, template);
    expect(await page.approve('A')).toEqual(failed('STALE'));
    const { evidence } = await must(world.modules().reader.thread({ context: page.context, scope: page.view.recall.scope, requestKey: keys.A }));
    const proof = reconcile({ finding: page.finding('A'), evidence, source: source() });
    expect(proof.state).toBe('corrected');
    expect(proof.evidenceIds).toHaveLength(2);
  });

  test('manual source: no app post in any delivery mode, and no page reads', async () => {
    world = createWorld({ sourceMode: 'manual' });
    const page = await world.recall(['A'], { manual: true });
    const real = world.modules();
    const read = vi.fn(real.reader.page);
    const view = await must(page.approve('A', { overrides: { reader: { ...real.reader, page: read } } }));
    expect(view.findings[0].state).toBe('ready');
    expect(read).not.toHaveBeenCalled();
    expect(world.posts).toEqual([]);
  });

  test('open-only: the closed request is blocked without a reservation, the open one is sent', async () => {
    world = createWorld({ deliveryMode: 'open-only' });
    const page = await world.recall(['A', 'J']);
    const blocked = await must(page.approve('A'));
    expect(blocked.findings[0].state).toBe('blocked');
    expect(actions(blocked).at(-1)).toBe('blocked:request-closed');
    expect([world.posts.length, claims(world).length]).toEqual([0, 0]);
    await page.load();
    const sent = await must(page.approve('J'));
    expect(sent.findings.map(finding => finding.state)).toEqual(['blocked', 'posted']);
    expect(world.posts.map(post => post.key)).toEqual([keys.J]);
  });

  test('an unknown workflow status is never sent', async () => {
    world = createWorld();
    const page = await world.recall(['A']);
    world.status[keys.A] = 'UNDEFINED';
    expect(actions(await must(page.approve('A'))).at(-1)).toBe('blocked:status-unknown');
    expect(world.posts).toEqual([]);
  });
});

describe('reconcile', () => {
  const advice = comment(keys.A, `${keys.A}:1`, source().oldText);
  const late = '2026-12-21T01:00:00Z';
  const finding = { id: 'A', targetId: keys.A, evidenceIds: [advice.evidenceId], label: 'recommendation', reason: 'public-advice', state: 'uncertain', evidenceRevision: 1 };
  const reply = (role = 'agent', text = template, at = late, visibility) => comment(keys.A, `${keys.A}:7`, text, role, at, visibility);
  const check = (evidence, changes) => reconcile({ finding: { ...finding, ...changes }, evidence, source: source() }).state;

  test('accepts only later, public, verified corrections on the same request', () => {
    expect(check([advice, reply()])).toBe('corrected');
    expect(check([advice, reply('agent', source().replacement)])).toBe('corrected');
    for (const other of [reply('unknown'), reply('customer'), reply('agent', template, late, 'internal'), reply('agent', template, '2026-12-01T00:00:00Z'),
      reply('agent', `Do not ${source().replacement}`), { ...reply(), targetId: keys.J }]) expect(check([advice, other])).toBe('unresolved');
    expect(check([reply()])).toBe('unresolved'); // The advice itself is no longer visible.
  });

  test('a stored public ID must match, in the writer or the reader form', () => {
    const posted = { state: 'posted', publicCommentId: '7' };
    expect(check([advice, reply()], posted)).toBe('posted');
    expect(check([advice, reply()], { ...posted, publicCommentId: `${keys.A}:7` })).toBe('posted');
    expect(check([advice, reply()], { ...posted, publicCommentId: '8' })).toBe('unresolved');
    expect(check([advice, reply('agent', template, late, 'internal')], posted)).toBe('unresolved');
  });
});

describe('v1 compatibility', () => {
  const context = { installationId: 'i', actorId: 'reviewer' };
  const bind = scenario => {
    const p = createFakes({ scenario, context });
    let id = 0;
    const sender = createSender({ ...p.services, writer: p.writer, now: () => '2026-12-21T00:00:00Z', newId: () => 'n' + ++id,
      deliveryMode: 'approved', authorMode: 'verified', sourceMode: 'page' });
    // A denied fake hides its view, so use the matching review snapshot as the stale browser copy.
    const view = p.view ?? createFakes({ scenario: 'review', context }).view;
    const { recall, findings: [a] } = view;
    const command = { recallId: recall.id, revision: recall.revision, findingId: 'A', evidenceRevision: a.evidenceRevision, draftId: a.draftId };
    return { p, run: () => sender.approve({ context, view, command }) };
  };

  test.each([['review', 'posted', 1], ['blocked', 'blocked', 1], ['uncertain', 'uncertain', 1], ['denied', null, 0], ['rate-limit', 'ready', 0]])(
    'works with the shared fakes: %s', async (scenario, state, writes) => {
      const { p, run } = bind(scenario);
      const result = await run();
      expect(ports['Sender.approve'].result(result)).toBe(true);
      expect(result.ok).toBe(state === 'posted' || state === 'blocked');
      if (state) expect(p.view.findings[0].state).toBe(state);
      expect(p.calls['Writer.publicReply']).toBe(writes);
      await run();
      expect(p.calls['Writer.publicReply']).toBe(writes);
    });

  test('bundles for production without fixtures, fakes or a direct transport', async () => {
    const code = await compile('src/corrections/index.js', 'node');
    expect(code).not.toMatch(/fetch\(|requestJira|console\./);
    for (const file of ['index.js', 'outcome.js', 'reconcile.js']) {
      const text = readFileSync(new URL(`../../src/corrections/${file}`, import.meta.url), 'utf8');
      expect(text.match(/publicReply\(/g)?.length ?? 0).toBe(file === 'index.js' ? 1 : 0);
    }
  });
});
