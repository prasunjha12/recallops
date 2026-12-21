import { expect, test } from '@playwright/test';
// The specified .js entry is CommonJS. Load the shared ESM contract the same way in both suites.
let counterTestId, testIds;
test.beforeAll(async () => {
  ({ counterTestId, testIds } = await import('../../contracts/ui.mjs'));
});

test.afterEach(async ({ page }) => {
  for (const key of ['Client.approve', 'Client.close', 'Writer.publicReply']) {
    await expect(page.getByTestId(counterTestId(key))).toHaveText('0');
  }
});

for (const [width, height] of [[1024, 768], [1440, 900]]) {
  test(`review and empty dashboard by keyboard at ${width}x${height}`, async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto('/dashboard?scenario=review');
    const panel = page.getByTestId('dashboard-recall');
    const resume = page.getByTestId(testIds.resume);
    await expect(panel.getByRole('heading', { name: 'DEMO · Version 4.2' })).toBeVisible();
    await expect(panel).toContainText('Owner reviewer');
    await expect(panel).toContainText('1 of 3 findings resolved');
    await expect(panel).toContainText('Coverage complete for the selected scope');
    await expect(panel.getByTestId('dashboard-pending')).toHaveText('Pending 2');
    await expect(panel.getByTestId('dashboard-blocked')).toHaveText('Blocked 0');
    await expect(panel.getByTestId('dashboard-excluded')).toHaveText('Excluded 1');
    await expect(panel).not.toContainText(/Closed|PRIVATE-CANARY|Correction to our earlier/);
    await expect(resume).toBeInViewport({ ratio: 1 });
    expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.getByRole('button', { name: 'Reset', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(resume).toBeFocused();
    await page.screenshot({ path: info.outputPath(`review-${width}.png`) });
    await page.keyboard.press('Tab');
    await expect(panel.getByRole('button', { name: 'View history' })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/review');
    await page.goBack();
    await expect(resume).toBeVisible();
    await expect(page.getByTestId(counterTestId('Client.get'))).toHaveText('0');

    await page.getByTestId(testIds.scenario).selectOption('empty');
    const empty = page.getByTestId('dashboard-empty');
    await expect(empty).toContainText('No recall loaded');
    await expect(empty).not.toContainText(/closed|complete|resolved|100%|ready to close/i);
    await expect(resume).toHaveCount(0);
    expect(await empty.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await page.screenshot({ path: info.outputPath(`empty-${width}.png`) });
    await empty.getByRole('button', { name: 'Start a recall' }).press('Space');
    await expect(page).toHaveURL('/setup');
    await expect(page.getByTestId(counterTestId('Client.start'))).toHaveText('0');
  });
}

test('coverage gaps remain visible and lead to scan history', async ({ page }, info) => {
  await page.goto('/dashboard?scenario=paging');
  const panel = page.getByTestId('dashboard-recall');
  await expect(panel.getByRole('status')).toHaveText('Partial coverage · interrupted · More results to scan');
  await expect(panel).not.toContainText(/complete|closed|ready to close/i);
  await page.screenshot({ path: info.outputPath('paging.png') });
  await panel.getByRole('button', { name: 'Review scan gaps' }).click();
  await expect(page).toHaveURL('/history');
  await expect(page.getByTestId(counterTestId('Client.scan'))).toHaveText('0');
});

test('verified findings still need explicit closure', async ({ page }) => {
  await page.goto('/dashboard?scenario=verified');
  const panel = page.getByTestId('dashboard-recall');
  await expect(panel).toContainText('3 of 3 findings resolved');
  await expect(panel).toContainText('Ready to close');
  await expect(panel).not.toContainText('Closed');
  await panel.getByRole('button', { name: 'Review closure' }).click();
  await expect(page).toHaveURL('/history');
});

test('empty and denied reads remain distinct and never write', async ({ page }) => {
  await page.goto('/dashboard?scenario=empty');
  const empty = page.getByTestId('dashboard-empty');
  const load = empty.getByRole('button', { name: 'Load latest recall' });
  for (const [scenario, message] of [['empty', 'No recall found'], ['denied', 'Access denied']]) {
    await page.getByTestId(testIds.scenario).selectOption(scenario);
    await load.click();
    await expect(empty.getByRole('status')).toContainText(message);
    await expect(page.getByTestId(counterTestId('Client.get'))).toHaveText('1');
    await expect(page.getByTestId('dashboard-recall')).toHaveCount(0);
  }
});
