import { expect, test } from '@playwright/test';
import { counterTestId, testIds } from '../../contracts/ui.mjs';
import { keys, scope, source } from '../../fixtures/v1.mjs';

test('rehearse setup from empty, then inspect the separate review and manual fixtures', async ({ page, baseURL }, info) => {
  const problems = { external: 0, errors: 0, leaks: 0 };
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue();
    problems.external++;
    return route.abort();
  });
  page.on('pageerror', () => problems.errors++);
  page.on('console', entry => {
    if (entry.type() === 'error') problems.errors++;
    if (entry.text().includes('PRIVATE-CANARY')) problems.leaks++;
  });
  const button = name => page.getByRole('button', { name, exact: true });
  const count = key => page.getByTestId(counterTestId(key));
  const fill = (name, value) => page.getByLabel(name, { exact: true }).fill(value);
  const shot = async name => {
    await expect(page.locator('body')).not.toContainText('PRIVATE-CANARY');
    await expect(page.getByText('Fixtures only', { exact: true })).toBeVisible();
    await expect(count('Writer.publicReply')).toHaveText('0');
    await expect(count('Client.approve')).toHaveText('0');
    expect(problems).toEqual({ external: 0, errors: 0, leaks: 0 });
    const path = process.env.U06_CAPTURE === '1' ? 'evidence/U06/' + name + '.png' : info.outputPath(name + '.png');
    await page.screenshot({ path, fullPage: true, animations: 'disabled' });
  };
  async function targets() {
    await fill('Project key', scope().projectKey);
    await fill('Request keys', [keys.A, keys.B].join(', '));
    await fill('From (UTC)', scope().from.slice(0, 10));
    await fill('To (UTC, exclusive)', scope().to.slice(0, 10));
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/setup?scenario=empty');
  await expect(page.getByTestId('setup-form')).toContainText('Owner · reviewer');
  await expect(count('Client.start')).toHaveText('0');
  await shot('01-empty');

  await fill('Source page ID', 'S');
  await fill('Withdrawn version', '1');
  await button('Compare versions').click();
  const comparison = page.getByTestId('setup-comparison');
  await expect(comparison).toContainText(source().oldText);
  await expect(comparison).toContainText(source().replacement);
  await targets();
  await fill('Space ID (optional)', 'space');
  await fill('Copy page IDs (optional)', 'D');
  await expect(page.getByTestId('setup-targets')).toContainText('DEMO-1, DEMO-2');
  await expect(page.getByTestId('setup-targets')).toContainText('Copy pages in space · D');
  await expect(count('Reader.page')).toHaveText('2');
  await shot('02-scope');

  await button('Start recall').click();
  const receipt = page.getByTestId('setup-receipt');
  await expect(receipt).toContainText('Recall started');
  await expect(receipt).toContainText('Coverage pending');
  await expect(count('Client.start')).toHaveText('1');
  await expect(count('Client.scan')).toHaveText('0');
  await shot('03-pending');
  await button('New setup').click();
  await button('Restore latest').click();
  await expect(receipt).toContainText('Latest recall restored');
  await expect(receipt).toContainText('recall-1');
  await expect(count('Store.commit')).toHaveText('1');
  await button('View dashboard').click();
  await expect(page.getByTestId('dashboard-recall')).toContainText('DEMO · Version 4.2');
  await expect(count('Client.scan')).toHaveText('0');

  // This is a new seeded scenario. It is not the result of scanning the empty setup.
  await page.getByTestId(testIds.scenario).selectOption('review');
  await expect(page.getByTestId('dashboard-recall')).toContainText('1 of 3 findings resolved');
  await page.getByTestId(testIds.resume).click();
  await expect(page.getByTestId(testIds.queue)).toBeVisible();
  for (const [id, state, detail] of [
    ['A', 'Ready for approval', source().oldText],
    ['B', 'Excluded', 'Do not disable automatic sync.'],
    ['D', 'Needs review', 'Confluence page · version 1']
  ]) {
    await page.getByTestId('review-row-' + id).click();
    await expect(page.getByTestId('review-state-' + id)).toHaveText(state);
    await expect(page.getByTestId(testIds.detail)).toContainText(detail);
    await expect(count('Client.decide')).toHaveText('0');
    await shot('04-review-' + id);
  }

  await page.goto('/setup?scenario=manual');
  await targets();
  await fill('Withdrawn advice', source().oldText);
  await fill('Replacement', source().replacement);
  await fill('Affected version', '4.2');
  await button('Start recall').click();
  await expect(receipt).toContainText('Reviewer-attested');
  for (const key of ['Client.source', 'Reader.page', 'Reader.pages']) await expect(count(key)).toHaveText('0');
  await shot('05-manual');
  await button('Reset').click();
  await expect(count('Client.start')).toHaveText('0');
});
