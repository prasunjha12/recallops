import { expect, test } from '@playwright/test';

// Playwright treats this .js spec as CommonJS alongside the shared .mjs specs.
let counterKeys, counterTestId, testIds, keys, source;
test.beforeAll(async () => {
  ({ counterKeys, counterTestId, testIds } = await import('../../contracts/ui.mjs'));
  ({ keys, source } = await import('../../fixtures/v1.mjs'));
});

const call = (page, name) => page.getByTestId(counterTestId(name));
const button = (page, name) => page.getByRole('button', { name, exact: true });
const start = page => page.getByTestId(testIds.start);
const receipt = page => page.getByTestId('setup-receipt');
const message = page => page.getByTestId('setup-message');
const shot = (page, info, name) => page.screenshot({ path: info.outputPath(name + '.png'), fullPage: true });

test.beforeEach(async ({ page, baseURL }, info) => {
  const problems = { console: 0, errors: 0, external: 0, canary: 0 };
  page.on('pageerror', () => problems.errors++);
  page.on('console', entry => {
    if (['error', 'warning'].includes(entry.type())) problems.console++;
    if (entry.text().includes('PRIVATE-CANARY')) problems.canary++;
  });
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue();
    problems.external++;
    return route.abort();
  });
  info.problems = problems;
});

test.afterEach(async ({ page }, info) => {
  expect(info.problems).toEqual({ console: 0, errors: 0, external: 0, canary: 0 });
  await expect(page.locator('body')).not.toContainText('PRIVATE-CANARY');
  for (const key of ['Writer.publicReply', 'Client.approve', 'Client.scan']) {
    await expect(call(page, key)).toHaveText('0');
  }
});

async function dates(page, reversed = false) {
  await page.getByLabel('From (UTC)').fill(reversed ? '2026-12-20' : '2026-12-01');
  await page.getByLabel('To (UTC, exclusive)').fill(reversed ? '2026-12-01' : '2026-12-20');
}

async function targets(page) {
  await page.getByLabel('Project key').fill('DEMO');
  await page.getByLabel('Request keys').fill(keys.A + ', ' + keys.B);
  await dates(page);
}

async function compare(page) {
  await page.getByLabel('Source page ID').fill('S');
  await page.getByLabel('Withdrawn version').fill('1');
  await button(page, 'Compare versions').click();
}

async function manual(page) {
  await page.getByLabel('Withdrawn advice').fill(source().oldText);
  await page.getByLabel('Replacement').fill(source().replacement);
  await page.getByLabel('Affected version').fill('4.2');
}

test('reversed dates make zero calls, then S plus A/B/D starts exactly once and restores', async ({ page }, info) => {
  await page.goto('/setup?scenario=empty');
  await expect(page.getByTestId('setup-form')).toContainText('Owner · reviewer');
  await dates(page, true);
  await start(page).click();
  await expect(message(page)).toContainText('before the end date');
  for (const key of counterKeys) await expect(call(page, key)).toHaveText('0');
  await shot(page, info, 'invalid-dates');

  await targets(page);
  await compare(page);
  const comparison = page.getByTestId('setup-comparison');
  for (const part of ['Withdrawn · v1', 'Replacement · v2', source().oldText,
    source().replacement, 'Affected version 4.2']) {
    await expect(comparison).toContainText(part);
  }
  await page.getByLabel('Space ID (optional)').fill('space');
  await page.getByLabel('Copy page IDs (optional)').fill('D');
  const scope = page.getByTestId('setup-targets');
  await expect(scope).toContainText('Requests in DEMO · DEMO-1, DEMO-2');
  await expect(scope).toContainText('Copy pages in space · D');
  await expect(call(page, 'Client.source')).toHaveText('1');
  await expect(call(page, 'Reader.page')).toHaveText('2');
  await expect(call(page, 'Client.start')).toHaveText('0');
  await shot(page, info, 'page-scope');

  await start(page).dblclick();
  await expect(receipt(page)).toContainText('Recall started');
  await expect(receipt(page)).toContainText('recall-1 · Owner reviewer · Revision 1');
  await expect(receipt(page)).toContainText('Coverage pending');
  await expect(receipt(page)).toContainText('2026-12-01T00:00:00Z to 2026-12-20T00:00:00Z (exclusive)');
  await expect(start(page)).toHaveCount(0);
  await expect(call(page, 'Client.start')).toHaveText('1');
  await expect(call(page, 'Store.commit')).toHaveText('1');
  await expect(page.locator('.state dd').nth(2)).toHaveText('1');
  await shot(page, info, 'started');

  await button(page, 'New setup').click();
  await button(page, 'Restore latest').click();
  await expect(receipt(page)).toContainText('Latest recall restored');
  await expect(receipt(page)).toContainText('recall-1');
  await expect(scope).toContainText('DEMO-1, DEMO-2');
  await expect(scope).toContainText('Copy pages in space · D');
  await expect(call(page, 'Client.get')).toHaveText('1');
  await expect(call(page, 'Client.start')).toHaveText('1');
  await expect(call(page, 'Store.commit')).toHaveText('1');
  await shot(page, info, 'restored');
  await button(page, 'View dashboard').click();
  await expect(page).toHaveURL('/dashboard');
});

test('unlinked Confluence uses reviewer-attested guidance and never reads the wiki', async ({ page }, info) => {
  await page.goto('/setup?scenario=manual');
  await expect(page.getByText('Manual source', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Source page ID')).toHaveCount(0);
  await expect(button(page, 'Use Confluence')).toHaveCount(0);
  await expect(page.getByLabel('Space ID (optional)')).toHaveCount(0);
  await expect(page.getByLabel('Copy page IDs (optional)')).toHaveCount(0);
  await targets(page);
  await start(page).click();
  await expect(message(page)).toContainText('withdrawn advice');
  await expect(call(page, 'Client.start')).toHaveText('0');
  await manual(page);
  await expect(page.getByTestId('setup-targets')).toContainText('Jira only');
  await shot(page, info, 'manual');
  await start(page).dblclick();
  await expect(receipt(page)).toContainText('recall-2');
  await expect(receipt(page)).toContainText('Manual source');
  await expect(receipt(page)).toContainText('Reviewer-attested');
  await expect(receipt(page)).toContainText('No Confluence pages or spaces will be scanned');
  await expect(receipt(page)).not.toContainText('Page S');
  await button(page, 'Restore latest').click();
  await expect(receipt(page)).toContainText('recall-2');
  await expect(receipt(page)).toContainText('Latest recall restored');
  await expect(call(page, 'Client.start')).toHaveText('1');
  await expect(call(page, 'Store.commit')).toHaveText('1');
  for (const key of ['Client.source', 'Reader.page', 'Reader.pages']) {
    await expect(call(page, key)).toHaveText('0');
  }
  await shot(page, info, 'manual-restored');
});

test('editing a pin requires a fresh comparison and manual mode discards page targets', async ({ page }) => {
  await page.goto('/setup?scenario=empty');
  await targets(page);
  await compare(page);
  await page.getByLabel('Space ID (optional)').fill('space');
  await page.getByLabel('Copy page IDs (optional)').fill('S');
  await start(page).click();
  await expect(message(page)).toContainText('Remove the source page');
  await page.getByLabel('Copy page IDs (optional)').fill('D');
  await page.getByLabel('Withdrawn version').fill('2');
  await expect(page.getByTestId('setup-comparison')).toHaveCount(0);
  await start(page).click();
  await expect(message(page)).toContainText('Compare the selected page');
  await expect(call(page, 'Client.start')).toHaveText('0');
  await button(page, 'Enter manually').click();
  await expect(page.getByLabel('Request keys')).toHaveValue('DEMO-1, DEMO-2');
  await manual(page);
  await start(page).press('Enter');
  await expect(receipt(page)).toContainText('Manual source');
  await expect(receipt(page)).toContainText('Jira only');
  await expect(page.locator('.state dd').first()).toHaveText('manual');
  await expect(call(page, 'Client.source')).toHaveText('1');
  await expect(call(page, 'Reader.page')).toHaveText('2');
  await expect(call(page, 'Store.commit')).toHaveText('1');
});

test('restoring handles empty, stale and denied sessions without creating a recall', async ({ page }) => {
  await page.goto('/setup?scenario=empty');
  const scenario = page.getByTestId(testIds.scenario);
  await button(page, 'Restore latest').click();
  await expect(message(page)).toContainText('No saved recall');
  await scenario.selectOption('stale');
  await expect(page.locator('.state dd').nth(2)).toHaveText('2');
  await button(page, 'Restore latest').click();
  await expect(receipt(page)).toContainText('Revision 3');
  await expect(page.locator('.state dd').nth(2)).toHaveText('3');
  await expect(call(page, 'Client.start')).toHaveText('0');
  await scenario.selectOption('denied');
  await button(page, 'Restore latest').click();
  await expect(message(page)).toContainText('Access denied');
  await expect(page.locator('body')).not.toContainText(source().oldText);
  await expect(receipt(page)).toHaveCount(0);
  await expect(call(page, 'Store.commit')).toHaveText('0');
});

test('journey supports keyboard comparison, safe read failures and throttling', async ({ page }) => {
  await page.goto('/journey?scenario=rate-limit');
  await page.getByLabel('Source page ID').fill('S');
  const version = page.getByLabel('Withdrawn version');
  await version.fill('0');
  await version.press('Tab');
  const compareButton = button(page, 'Compare versions');
  await expect(compareButton).toBeFocused();
  await compareButton.press('Enter');
  await expect(call(page, 'Client.source')).toHaveText('0');
  await expect(message(page)).toContainText('positive whole number');
  await version.fill('1');
  await compareButton.press('Enter');
  await expect(message(page)).toContainText('Try again in 30 seconds');
  await compareButton.click();
  await expect(message(page)).toContainText('Wait for the rate limit');
  await expect(call(page, 'Client.source')).toHaveText('1');
  await expect(call(page, 'Client.start')).toHaveText('0');
  await expect(page.getByTestId('setup-comparison')).toHaveCount(0);
});
