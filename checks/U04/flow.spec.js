// CommonJS spec with dynamic ESM imports: loads on Node 22 and 24, alone or in the full suite.
const { test, expect } = require('@playwright/test');

// U04 · approval and manual follow-up. Synthetic fixtures only; no live tenant is touched.
/** @type {typeof import('../../contracts/ui.mjs').testIds} */ let ids;
/** @type {typeof import('../../contracts/ui.mjs').counterTestId} */ let counterId;
let replacement = '';
let message = '';
/** The request key or page a person sees for a fixture alias. */
let name = id => id;
test.beforeAll(async () => {
  ({ testIds: ids, counterTestId: counterId } = await import('../../contracts/ui.mjs'));
  const { keys, source } = await import('../../fixtures/v1.mjs');
  name = id => keys[id] ?? `Page ${id}`;
  const s = source();
  ({ replacement } = s);
  message = (await import('../../contracts/model.mjs')).correctionText(s);
});
const shots = 'evidence/U04';
const writes = ['Client.start', 'Client.scan', 'Client.decide', 'Client.approve', 'Client.close', 'Writer.publicReply',
  'Sender.approve', 'Store.commit', 'Store.claim'];

// Save only event counts. Never copy browser messages or request URLs into evidence.
test.beforeEach(async ({ page, baseURL }, info) => {
  const counts = { error: 0, warning: 0, pageError: 0, external: 0 };
  page.on('console', entry => { if (Object.hasOwn(counts, entry.type())) counts[entry.type()]++; });
  page.on('pageerror', () => counts.pageError++);
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue();
    counts.external++;
    return route.abort();
  });
  info.browserCounts = counts;
});
test.afterEach(async ({ page }, info) => {
  expect(info.browserCounts).toEqual({ error: 0, warning: 0, pageError: 0, external: 0 });
  expect(await page.content()).not.toContain('PRIVATE-CANARY');
});

const by = (page, id) => page.getByTestId(id);
const count = (page, key, n) => expect(by(page, counterId(key))).toHaveText(String(n));
async function choose(page, id) {
  await by(page, `actions-target-${id}`).click();
  await expect(by(page, 'actions-panel').getByRole('heading', { level: 4 })).toHaveText(name(id));
}
async function open(page, scenario, id = 'A') {
  await page.goto(`/actions?scenario=${scenario}`);
  await choose(page, id);
}
async function send(page) {
  await by(page, 'actions-review').click();
  await by(page, ids.approve).click();
}

test('preview A shows the replacement and exact message together, and cancel writes nothing', async ({ page }) => {
  await open(page, 'review');
  await expect(by(page, ids.approve)).toHaveCount(0); // Sending always takes a second step.
  await by(page, 'actions-review').click();
  const preview = by(page, ids.preview);
  await expect(preview).toContainText('Send this reply to DEMO-1?');
  await expect(preview.getByTestId('actions-replacement')).toHaveText(replacement);
  await expect(preview.getByTestId('actions-draft')).toHaveText(message);
  await expect(by(page, 'actions-decisions')).toHaveCount(0);
  await page.screenshot({ path: `${shots}/preview-A.png`, fullPage: true });
  await by(page, ids.cancel).click();
  await expect(preview).toHaveCount(0);
  await expect(by(page, 'actions-state')).toHaveText('Ready for approval');
  for (const key of writes) await count(page, key, 0);
});

test('double click sends once and shows posted only from the server view', async ({ page }) => {
  await open(page, 'review');
  await by(page, 'actions-review').click();
  await by(page, ids.approve).dblclick();
  await expect(by(page, 'actions-posted')).toContainText('Public comment posted-DEMO-1 on DEMO-1');
  await expect(by(page, 'actions-state')).toHaveText('Correction posted');
  await count(page, 'Client.approve', 1);
  await count(page, 'Writer.publicReply', 1);
  for (const id of ['actions-review', ids.approve, 'actions-decisions', 'actions-check']) await expect(by(page, id)).toHaveCount(0);
  await page.screenshot({ path: `${shots}/posted-A.png`, fullPage: true });
});

test('a slow send locks every control, ignores repeated clicks and does not claim success early', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?fault=slow');
  await choose(page, 'A');
  await by(page, 'actions-review').click();
  await by(page, ids.approve).evaluate(node => { for (let i = 0; i < 5; i++) node.click(); });
  await expect(by(page, ids.approve)).toHaveText('Sending…');
  await expect(by(page, ids.approve)).toBeDisabled();
  await expect(by(page, ids.cancel)).toBeDisabled();
  await expect(by(page, 'actions-back')).toBeDisabled();
  await expect(by(page, 'actions-posted')).toHaveCount(0);
  await page.evaluate(() => window.__u04.release());
  await expect(by(page, 'actions-posted')).toBeVisible();
  const { commands, calls, evidenceRevision } = await page.evaluate(() => ({ commands: window.__u04.commands, calls: window.__u04.calls(),
    evidenceRevision: window.__u04.view().findings[0].evidenceRevision }));
  expect(commands).toEqual([{ recallId: 'recall-1', revision: 2, findingId: 'A', evidenceRevision, draftId: 'draft-1' }]);
  expect(calls['Writer.publicReply']).toBe(1);
});

test('STALE: nothing is sent, the latest version loads and approval must be reviewed again', async ({ page }) => {
  await open(page, 'stale');
  await send(page);
  await expect(by(page, 'actions-message')).toContainText('Nothing was sent. Something changed');
  await expect(by(page, ids.preview)).toHaveCount(0);
  await count(page, 'Client.approve', 1);
  await count(page, 'Client.get', 1);
  await count(page, 'Writer.publicReply', 0);
  await send(page);
  await expect(by(page, 'actions-posted')).toBeVisible();
  await count(page, 'Writer.publicReply', 1);
});

test('BLOCKED: stays open with text to post by hand, and offers no second send', async ({ page }) => {
  await open(page, 'blocked');
  await send(page);
  await expect(by(page, 'actions-blocked')).toContainText('This finding stays open');
  await expect(by(page, 'actions-copy-text')).toHaveText(message);
  await expect(by(page, 'actions-state')).toHaveText('Blocked');
  await expect(by(page, 'actions-review')).toHaveCount(0);
  await expect(by(page, 'actions-exclude')).toHaveCount(0);
  await by(page, 'actions-owner').fill('editor');
  await by(page, 'actions-assign').click();
  await expect(by(page, 'actions-assignee')).toHaveText('Assigned to editor');
  await expect(by(page, 'actions-state')).toHaveText('Blocked');
  await by(page, 'actions-check').click();
  await expect(by(page, 'actions-message')).toHaveText('No public correction found yet.');
  await expect(by(page, 'actions-posted')).toHaveCount(0);
  await count(page, 'Client.approve', 1);
  await page.screenshot({ path: `${shots}/blocked-A.png`, fullPage: true });
});

test('UNCERTAIN: no resend and no text to paste, then a history check resolves it', async ({ page }) => {
  await open(page, 'uncertain');
  await send(page);
  await expect(by(page, 'actions-uncertain')).toContainText('Do not send or paste it again');
  await expect(by(page, 'actions-message')).toContainText('may have been sent');
  for (const id of ['actions-review', 'actions-copy', 'actions-decisions', 'actions-posted']) await expect(by(page, id)).toHaveCount(0);
  await page.screenshot({ path: `${shots}/uncertain-A.png`, fullPage: true });
  await by(page, 'actions-check').click();
  await expect(by(page, 'actions-state')).toHaveText('Corrected earlier');
  await count(page, 'Client.approve', 1);
  await count(page, 'Writer.publicReply', 1);
});

test('a lost response locks sending until the public history has been checked', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?fault=lost');
  await choose(page, 'A');
  await send(page);
  await expect(by(page, 'actions-message')).toContainText('may have been sent');
  await expect(by(page, 'actions-message')).toContainText('could not be loaded');
  for (const id of ['actions-review', 'actions-decisions', 'actions-copy', 'actions-check']) await expect(by(page, id)).toHaveCount(0);
  await by(page, 'actions-reload').click();
  await expect(by(page, 'actions-reload')).toBeVisible();
  await page.evaluate(() => { window.__u04.online = true; });
  await by(page, 'actions-reload').click();
  await expect(by(page, 'actions-posted')).toBeVisible();
  expect(await page.evaluate(() => window.__u04.commands.length)).toBe(1);
});

test('if the saved recall still says ready after an unknown result, sending waits for a history check', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?fault=crash');
  await choose(page, 'A');
  await send(page);
  await expect(by(page, 'actions-message')).toContainText('may have been sent');
  await expect(by(page, 'actions-state')).toHaveText('Ready for approval');
  for (const id of ['actions-review', 'actions-decisions', 'actions-copy']) await expect(by(page, id)).toHaveCount(0);
  await by(page, 'actions-back').click();
  await choose(page, 'A');
  await expect(by(page, 'actions-review')).toHaveCount(0);
  await by(page, 'actions-check').click();
  await expect(by(page, 'actions-message')).toHaveText('No public correction found yet.');
  await expect(by(page, 'actions-review')).toBeVisible();
  expect(await page.evaluate(() => window.__u04.commands.length)).toBe(1);
});

test('an unusable server reply is treated as uncertain, never as posted', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?fault=invalid');
  await choose(page, 'A');
  await send(page);
  await expect(by(page, 'actions-message')).toContainText('may have been sent');
  await expect(by(page, 'actions-review')).toHaveCount(0);
});

test('manual only: exposes the text and a check, never posts and never says posted', async ({ page }) => {
  await open(page, 'manual');
  await expect(by(page, 'actions-copy-text')).toHaveText(message);
  await expect(by(page, 'actions-copy')).toContainText('Draft reply');
  await expect(by(page, 'actions-copy')).not.toContainText('Post it as a public reply');
  await by(page, 'actions-review').click();
  await expect(by(page, ids.preview)).toContainText('The app will not post it');
  await expect(by(page, ids.preview)).toContainText('who can see this reply');
  await by(page, ids.approve).click();
  await expect(by(page, 'actions-message')).toContainText('Nothing was sent');
  await by(page, 'actions-check').click();
  await expect(by(page, 'actions-message')).toHaveText('No public correction found yet.');
  await expect(by(page, 'actions-posted')).toHaveCount(0);
  await expect(by(page, 'actions-state')).toHaveText('Ready for approval');
  await count(page, 'Writer.publicReply', 0);
  await count(page, 'Reader.page', 0);
  await page.screenshot({ path: `${shots}/manual-A.png`, fullPage: true });
});

test('manual approval recorded by the server keeps the text and is not offered twice', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?delivery=manual');
  await choose(page, 'A');
  await send(page);
  await expect(by(page, 'actions-message')).toHaveText('Approval recorded. Nothing was posted.');
  await expect(by(page, 'actions-copy')).toContainText('Approved reply to post yourself');
  await expect(by(page, 'actions-review')).toHaveCount(0);
  await expect(by(page, 'actions-check')).toBeVisible();
  expect(await page.evaluate(() => window.__u04.calls()['Writer.publicReply'])).toBe(0);
});

test('a previous manual approval cannot authorize a regenerated draft with identical text', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?delivery=manual&fault=replaced-draft');
  await choose(page, 'A');
  const copy = by(page, 'actions-copy');
  await expect(by(page, 'actions-copy-text')).toHaveText(message);
  await expect(copy).toContainText('Draft reply');
  await expect(copy).not.toContainText('Post it as a public reply');
  await send(page);
  expect(await page.evaluate(() => window.__u04.commands.map(c => c.draftId))).toEqual(['replacement-draft']);
  await expect(copy).toContainText('Approved reply to post yourself');
  await expect(copy).toContainText('Post it as a public reply');
  await expect(by(page, 'actions-review')).toHaveCount(0);
  expect(await page.evaluate(() => window.__u04.calls()['Writer.publicReply'])).toBe(0);
});

test('B has no controls. D takes an owner, and stays open while the page is unchanged', async ({ page }) => {
  await open(page, 'review', 'B');
  await expect(by(page, 'actions-none')).toContainText('warned against');
  for (const id of ['actions-review', ids.approve, 'actions-decisions', 'actions-copy', 'actions-check']) await expect(by(page, id)).toHaveCount(0);
  await by(page, 'actions-back').click();
  await choose(page, 'D');
  await expect(by(page, 'actions-review')).toHaveCount(0);
  await expect(by(page, 'actions-exclude')).toHaveCount(0);
  await expect(by(page, 'actions-assign')).toBeDisabled();
  await by(page, 'actions-owner').fill('  editor ');
  await by(page, 'actions-assign').click();
  await expect(by(page, 'actions-assignee')).toHaveText('Assigned to editor');
  await expect(by(page, 'actions-state')).toHaveText('Assigned');
  await by(page, 'actions-verify').click();
  await expect(by(page, 'actions-message')).toContainText('Nothing was changed');
  await expect(by(page, 'actions-state')).toHaveText('Assigned');
  await count(page, 'Writer.publicReply', 0);
  await page.screenshot({ path: `${shots}/assigned-D.png`, fullPage: true });
});

test('D is verified by the server only after the page is fixed', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?aliases=A,D');
  await choose(page, 'D');
  await by(page, 'actions-verify').click();
  await expect(by(page, 'actions-state')).toHaveText('Needs review');
  await page.evaluate(() => window.__u04.fixPage());
  await by(page, 'actions-verify').click();
  await expect(by(page, 'actions-state')).toHaveText('Verified');
  await expect(by(page, 'actions-decisions')).toHaveCount(0);
  await expect(by(page, 'actions-none')).toHaveText('This page was updated, and a reviewer verified the newer version.');
});

test('F must be confirmed before a reply exists, H can only be routed, X cannot be confirmed', async ({ page }) => {
  await page.goto('/checks/U04/harness.html');
  await choose(page, 'F');
  await expect(by(page, 'actions-review')).toHaveCount(0);
  await expect(by(page, 'actions-decisions')).toContainText('Agent wrote: Turn off auto-sync and refresh daily.');
  await by(page, 'actions-confirm').click();
  await expect(by(page, 'actions-state')).toHaveText('Ready for approval');
  await send(page);
  await expect(by(page, 'actions-posted')).toBeVisible();
  await by(page, 'actions-back').click();
  await choose(page, 'H');
  for (const id of ['actions-review', 'actions-confirm', 'actions-escalate', 'actions-verify']) await expect(by(page, id)).toHaveCount(0);
  await by(page, 'actions-assign-me').click();
  await expect(by(page, 'actions-assignee')).toHaveText('Assigned to you');
  await expect(by(page, 'actions-state')).toHaveText('Assigned');
  await by(page, 'actions-back').click();
  await choose(page, 'X');
  await expect(by(page, 'actions-confirm')).toHaveCount(0);
  await by(page, 'actions-escalate').click();
  await expect(by(page, 'actions-state')).toHaveText('Escalated');
  await by(page, 'actions-reason').selectOption('handled-elsewhere');
  await by(page, 'actions-exclude').click();
  await expect(by(page, 'actions-state')).toHaveText('Excluded');
  const sent = await page.evaluate(() => window.__u04.commands.map(({ action, reason, assignee, findingId }) => ({ findingId, action, reason, assignee })));
  expect(sent.filter(item => item.action)).toEqual([
    { findingId: 'F', action: 'confirm', reason: 'same-meaning' }, { findingId: 'H', action: 'assign', reason: 'owner-follow-up', assignee: 'reviewer' },
    { findingId: 'X', action: 'escalate', reason: 'needs-investigation' }, { findingId: 'X', action: 'exclude', reason: 'handled-elsewhere' }]);
});

test('an unfinished scan or an altered draft cannot be approved', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?fault=partial');
  await choose(page, 'A');
  await expect(by(page, 'actions-hold')).toContainText('Finish the scan');
  await expect(by(page, 'actions-review')).toHaveCount(0);
  await page.goto('/checks/U04/harness.html?fault=tampered');
  await choose(page, 'A');
  await expect(by(page, 'actions-hold')).toContainText('does not match');
  await expect(by(page, 'actions-review')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('password');
});

test('losing access clears the recall from the screen', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?fault=denied');
  await choose(page, 'X');
  await by(page, 'actions-escalate').click();
  await expect(by(page, 'actions-empty')).toContainText('Access denied');
  await expect(page.locator('body')).not.toContainText('DEMO-');
});

test('rate limits say nothing was sent, and an empty app points to setup', async ({ page }) => {
  await open(page, 'rate-limit');
  await send(page);
  await expect(by(page, 'actions-message')).toHaveText('Nothing was sent. Try again in 30 seconds.');
  await count(page, 'Writer.publicReply', 0);
  await page.goto('/actions?scenario=empty');
  await expect(by(page, 'actions-empty')).toContainText('No recall is loaded');
});

test('keyboard only on a narrow screen: choose, review, cancel, review and send', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/checks/U04/harness.html');
  const press = async (id, key = 'Enter') => { await by(page, id).focus(); await expect(by(page, id)).toBeFocused(); await page.keyboard.press(key); };
  await press('actions-target-A');
  await press('actions-review');
  await press(ids.cancel, 'Space');
  await press('actions-review', 'Space');
  const box = await by(page, ids.preview).boundingBox();
  expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  await page.screenshot({ path: `${shots}/narrow-A.png`, fullPage: true });
  await press(ids.approve);
  await expect(by(page, 'actions-posted')).toBeVisible();
});

test('inside the review screen, the same controls act on the selected finding', async ({ page }) => {
  await page.goto('/review?scenario=review');
  await page.getByTestId('review-row-A').click();
  const slot = page.getByTestId('review-action-slot');
  await slot.getByTestId('actions-review').click();
  await slot.getByTestId(ids.approve).click();
  await expect(page.getByTestId('review-state-A')).toHaveText('Correction posted');
  await count(page, 'Client.approve', 1);
});

test('generated finding IDs, as in the live app, never reach the screen', async ({ page }) => {
  await page.goto('/checks/U04/harness.html?aliases=A,D&fault=generated-ids');
  await expect(by(page, 'actions-targets').getByRole('button')).toHaveText([/^DEMO-1 · /, /^Page D · /]);
  await page.getByRole('button', { name: /^Page D · / }).click();
  await expect(by(page, 'actions-panel').getByRole('heading', { level: 4 })).toHaveText('Page D');
  await expect(page.locator('body')).not.toContainText(/[0-9a-f]{8}-[0-9a-f]{4}-/);
});
