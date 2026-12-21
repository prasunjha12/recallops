import { existsSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { counterKeys, counterTestId, routes, testIds } from '../../contracts/ui.mjs';
import { scenarios } from '../../tools/base/session.mjs';

const hasFakes = existsSync('tools/fakes/index.mjs');
const callIds = counterKeys.map(counterTestId);
const absent = routes.slice(0, -1).filter(route => !existsSync(`src/frontend${route}/index.jsx`));

// Save only event counts. Never copy browser messages or request URLs into evidence.
test.beforeEach(async ({ page, baseURL }, info) => {
  const counts = { error: 0, warning: 0, pageError: 0, external: 0, canary: 0, info: 0, debug: 0 };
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
});

test('root opens with the v1 scenario selector and 19 distinct zero counters', async ({ page }, info) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'recallOps', exact: true })).toBeVisible();
  await expect(page.getByText('Fixtures only')).toBeVisible();
  await expect(page.locator('.state .tag')).toHaveText(hasFakes ? 'v1 fakes' : 'Temporary stub');
  const selector = page.getByTestId(testIds.scenario);
  await expect(selector).toHaveValue('review');
  expect(await selector.locator('option').evaluateAll(nodes => nodes.map(node => node.value)))
    .toEqual(Object.keys(scenarios));
  for (const id of callIds) await expect(page.getByTestId(id)).toHaveText('0');
  await page.screenshot({ path: info.outputPath('dashboard.png'), fullPage: true });
});

test('direct routes and journey show independent component slots', async ({ page }, info) => {
  for (const path of routes) {
    await page.goto(path);
    await expect(page.locator('nav [aria-current]')).toHaveAttribute('href', path);
    await expect(page.locator('.slot')).toHaveCount(path === '/journey' ? 5 : 1);
    for (const route of absent.filter(r => path === '/journey' || path === r)) {
      await expect(page.getByText(`src/frontend${route}/index.jsx`, { exact: true })).toBeVisible();
    }
  }
  await page.screenshot({ path: info.outputPath('journey.png'), fullPage: true });
});

test('scenario changes, read results, history navigation and reset share the correct session', async ({ page }, info) => {
  await page.goto('/review?scenario=empty');
  const selector = page.getByTestId(testIds.scenario);
  await expect(selector).toHaveValue('empty');
  const getCalls = page.getByTestId(counterTestId('Client.get'));
  for (const scenario of Object.keys(scenarios)) {
    await selector.selectOption(scenario);
    await expect(selector).toHaveValue(scenario);
    await expect(getCalls).toHaveText('0');
    await page.getByRole('button', { name: 'Read latest' }).click();
    await expect(getCalls).toHaveText('1');
    await expect(page.getByTestId(counterTestId('Writer.publicReply'))).toHaveText('0');
    if (!hasFakes && scenario === 'denied') {
      await expect(page.locator('.state [role=status]')).toHaveText('DENIED');
      await page.screenshot({ path: info.outputPath('denied.png'), fullPage: true });
    }
    if (!hasFakes && scenario === 'rate-limit') await expect(page.locator('.state [role=status]')).toHaveText('RETRY');
    if (scenario === 'manual') await expect(page.locator('.state dd').first()).toHaveText('manual');
  }
  await page.getByRole('link', { name: 'Actions', exact: true }).click();
  await expect(page).toHaveURL('/actions');
  await expect(getCalls).toHaveText('1');
  await page.goBack();
  await expect(page.locator('nav [aria-current]')).toHaveAttribute('href', '/review');
  await expect(selector).toHaveValue('verified');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(selector).toHaveValue('verified');
  await expect(page.locator('.state [role=status]')).toHaveText('No reads yet');
  for (const id of callIds) await expect(page.getByTestId(id)).toHaveText('0');
});
