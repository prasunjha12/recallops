// CommonJS spec with dynamic ESM imports: loads on Node 22 and 24, alone or in the full suite,
// without changing the package "type".
const { test, expect } = require('@playwright/test');

// U03 · review queue and evidence panel. Fixture evidence only; no live tenant is touched.
/** @type {typeof import('../../contracts/ui.mjs').testIds} */ let testIds;
/** @type {typeof import('../../contracts/ui.mjs').counterTestId} */ let counterTestId;
let oldText = '';
let replacement = '';
/** The request key or page a person sees for a fixture alias. */
let name = id => id;
test.beforeAll(async () => {
  ({ testIds, counterTestId } = await import('../../contracts/ui.mjs'));
  const { keys, source } = await import('../../fixtures/v1.mjs');
  ({ oldText, replacement } = source());
  name = id => keys[id] ?? `Page ${id}`;
});
const harness = '/checks/U03/harness.html';
const shots = 'evidence/U03';
const writeCounters = ['Client.start', 'Client.scan', 'Client.decide', 'Client.approve', 'Client.close',
  'Writer.publicReply', 'Sender.approve', 'Store.commit', 'Store.claim'];

// Save only event counts. Never copy browser messages or request URLs into evidence.
test.beforeEach(async ({ page, baseURL }, info) => {
  const counts = { error: 0, warning: 0, pageError: 0, external: 0, canary: 0 };
  page.on('console', message => {
    if (Object.hasOwn(counts, message.type())) counts[message.type()]++;
    if (message.text().includes('PRIVATE-CANARY')) counts.canary++;
  });
  page.on('pageerror', () => counts.pageError++);
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue();
    counts.external++;
    return route.abort();
  });
  info.browserCounts = counts;
});

test.afterEach(async ({ page, browser }, info) => {
  console.log('Chromium', browser.version(), JSON.stringify(info.browserCounts));
  expect(info.browserCounts).toMatchObject({ error: 0, warning: 0, pageError: 0, external: 0, canary: 0 });
  await expect(page.locator('body')).not.toContainText('PRIVATE-CANARY');
  expect(await page.content()).not.toContain('PRIVATE-CANARY');
});

/** @param {import('@playwright/test').Page} page @param {string} id */
async function select(page, id) {
  await page.getByTestId(`review-row-${id}`).click();
  const detail = page.getByTestId(testIds.detail);
  await expect(detail.getByRole('heading', { level: 3 })).toHaveText(name(id));
  await expect(page.getByTestId(`review-item-${id}`).getByTestId('review-selected')).toBeVisible();
  return detail;
}

test('/review in the preview: A actionable, B excluded, D a stale copy, and selection never writes', async ({ page }) => {
  await page.goto('/review?scenario=review');
  const queue = page.getByTestId(testIds.queue);
  await expect(queue).toBeVisible();
  for (const id of ['A', 'B', 'D']) await expect(page.getByTestId(`review-row-${id}`)).toBeVisible();
  await expect(page.getByTestId('review-filter-all')).toHaveText('All (3)');

  const detail = await select(page, 'A');
  await expect(page.getByTestId('review-state-A')).toHaveText('Ready for approval');
  await expect(detail.getByTestId('review-excerpt-c1')).toHaveText(oldText);
  await expect(detail.getByTestId('review-meta-c1')).toHaveText('Agent · 2026-12-02 01:00 UTC · Public reply');
  await expect(detail.getByTestId('review-source-old')).toHaveText(oldText);
  await expect(detail.getByTestId('review-source-new')).toHaveText(replacement);
  await expect(detail.getByTestId('review-source-meta')).toContainText('version 1 withdrawn');
  await expect(detail.getByTestId('review-action-slot')).toBeVisible();

  const b = await select(page, 'B');
  await expect(page.getByTestId('review-state-B')).toHaveText('Excluded');
  await expect(b.getByTestId('review-reason')).toContainText('warned against');
  await expect(b.getByTestId('review-excerpt-b1')).toHaveText('Do not disable automatic sync.');
  await expect(b.getByTestId('review-action-slot')).toHaveCount(0);
  await expect(b.getByTestId('review-no-actions')).toHaveText('No action needed for this finding.');

  const d = await select(page, 'D');
  await expect(d.getByTestId('review-meta-D-1')).toContainText('Confluence page · version 1');

  await page.getByTestId('review-filter-excluded').click();
  await expect(page.getByTestId('review-showing')).toHaveText('Showing Excluded: 1 of 3');
  await expect(page.getByTestId('review-row-A')).toHaveCount(0);
  await page.getByTestId('review-filter-all').click();

  for (const key of writeCounters) await expect(page.getByTestId(counterTestId(key))).toHaveText('0');
  await expect(page.getByTestId(counterTestId('Client.get'))).toHaveText('0');
  await page.screenshot({ path: `${shots}/preview-review.png`, fullPage: true });
});

test('harness A/B/E/I/H: both messages for E, indicator only for I, urgent H, no writes on select', async ({ page }) => {
  await page.goto(harness);
  for (const id of ['A', 'B', 'E', 'I', 'H']) await expect(page.getByTestId(`review-row-${id}`)).toBeVisible();
  // Urgent work sorts first.
  await expect(page.locator('[data-testid^="review-row-"]').first()).toHaveAttribute('data-testid', 'review-row-H');
  const baseline = await page.evaluate(() => window.__u03.baseline);

  let detail = await select(page, 'A');
  await expect(detail.getByTestId('review-excerpt-c1')).toHaveText(oldText);
  await expect(detail.getByTestId('harness-actions')).toBeVisible();
  await expect(detail.locator('[data-testid^="review-withheld-"]')).toHaveCount(0);

  detail = await select(page, 'B');
  await expect(page.getByTestId('review-state-B')).toHaveText('Excluded');
  await expect(detail.getByTestId('harness-actions')).toHaveCount(0);

  detail = await select(page, 'E');
  await expect(detail.getByTestId('review-suppressed')).toBeVisible();
  await expect(detail.getByTestId('review-evidence-e1')).toContainText('Original advice');
  await expect(detail.getByTestId('review-excerpt-e1')).toHaveText(oldText);
  await expect(detail.getByTestId('review-evidence-e2')).toContainText('Later correction');
  await expect(detail.getByTestId('review-excerpt-e2')).toHaveText(replacement);
  await expect(detail.getByTestId('review-meta-e2')).toContainText('2026-12-20 02:00 UTC');
  await expect(detail.getByTestId('harness-actions')).toHaveCount(0);

  detail = await select(page, 'I');
  await expect(detail.getByTestId('review-internal')).toBeVisible();
  await expect(detail.getByTestId('review-withheld-DEMO-9-note')).toBeVisible();
  await expect(detail.locator('[data-testid^="review-excerpt-"]')).toHaveCount(0);
  await expect(detail.getByTestId('review-meta-DEMO-9-note')).toContainText('Internal note');
  await expect(detail.getByTestId('harness-actions')).toHaveCount(0);

  detail = await select(page, 'H');
  await expect(page.getByTestId('review-urgent-H')).toHaveText('Urgent');
  await expect(detail.getByTestId('review-urgent')).toContainText('Urgent: customer reported impact');
  await expect(detail.getByTestId('review-excerpt-h1')).toHaveText('My records are missing.');

  expect(await page.evaluate(() => window.__u03.calls())).toEqual(baseline);
  await page.screenshot({ path: `${shots}/harness-H.png`, fullPage: true });
  await select(page, 'E');
  await page.screenshot({ path: `${shots}/harness-E.png`, fullPage: true });
});

test('keyboard: rows and filters are reachable, Enter and Space select, focus stays visible', async ({ page }) => {
  await page.goto(harness);
  const rowA = page.getByTestId('review-row-A');
  await rowA.focus();
  await expect(rowA).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId(testIds.detail).getByRole('heading', { level: 3 })).toHaveText(name('A'));
  let reached = false;
  for (let i = 0; i < 12 && !reached; i++) {
    await page.keyboard.press('Tab');
    reached = await page.getByTestId('review-row-B').evaluate(node => node === document.activeElement);
  }
  expect(reached).toBe(true);
  expect(await page.getByTestId('review-row-B').evaluate(node => node.matches(':focus-visible'))).toBe(true);
  await page.keyboard.press(' ');
  await expect(page.getByTestId(testIds.detail).getByRole('heading', { level: 3 })).toHaveText(name('B'));
  await page.getByTestId('review-filter-review').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('review-showing')).toHaveText('Showing Needs review: 2 of 5');
});

test('hostile excerpt markup renders as text and never executes', async ({ page }) => {
  await page.goto(`${harness}?case=markup`);
  const detail = await select(page, 'A');
  await expect(detail.getByTestId('review-excerpt-c1')).toHaveText('<img src=x onerror="window.__u03xss=1"><b>bold</b>');
  await expect(detail.locator('img')).toHaveCount(0);
  await expect(detail.locator('b')).toHaveCount(0);
  expect(await page.evaluate(() => window.__u03xss)).toBeUndefined();
});

test('narrow screens stack the evidence panel below the queue', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(harness);
  await select(page, 'E');
  const queue = await page.getByTestId(testIds.queue).boundingBox();
  const detail = await page.getByTestId(testIds.detail).boundingBox();
  expect(queue && detail).toBeTruthy();
  if (!queue || !detail) return;
  expect(detail.y).toBeGreaterThanOrEqual(queue.y + queue.height - 1);
  expect(detail.width).toBeLessThanOrEqual(390);
  await page.screenshot({ path: `${shots}/narrow-E.png`, fullPage: true });
});

test('empty preview scenario shows guidance instead of a false empty queue', async ({ page }) => {
  await page.goto('/review?scenario=empty');
  await expect(page.getByTestId(testIds.queue)).toContainText('No recall to review');
  await expect(page.locator('[data-testid^="review-row-"]')).toHaveCount(0);
});

test('generated finding IDs, as in the live app, never reach the screen', async ({ page }) => {
  await page.goto(`${harness}?aliases=A,B,D&case=generated-ids`);
  const queue = page.getByTestId(testIds.queue);
  for (const id of ['A', 'B', 'D']) await expect(queue.getByRole('button', { name: new RegExp(`^${name(id)} · `) })).toHaveCount(1);
  await queue.getByRole('button', { name: /^DEMO-1 · / }).click();
  await expect(page.getByTestId(testIds.detail).getByRole('heading', { level: 3 })).toHaveText('DEMO-1');
  await expect(page.locator('body')).not.toContainText(/[0-9a-f]{8}-[0-9a-f]{4}-/);
});
