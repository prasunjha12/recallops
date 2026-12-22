const { expect, test } = require('@playwright/test');
const { existsSync } = require('node:fs');

let testIds, counterTestId, runJourney, serveFixtures, epoch, retryAt;
test.beforeAll(async () => {
  ({ testIds, counterTestId } = await import('../../contracts/ui.mjs'));
  ({ runJourney, serveFixtures } = await import('../../qa/browser/journey.mjs'));
  ({ epoch, retryAt } = await import('../../fixtures/v1.mjs'));
});

test.beforeEach(async ({ page, baseURL }, info) => {
  const issues = { console: 0, errors: 0, external: 0, canary: 0 };
  page.on('pageerror', () => issues.errors++);
  page.on('console', entry => {
    if (['error', 'warning'].includes(entry.type())) issues.console++;
    if (entry.text().includes('PRIVATE-CANARY')) issues.canary++;
  });
  await page.route('**/*', route => {
    if (new URL(route.request().url()).origin === baseURL) return route.continue();
    issues.external++;
    return route.abort();
  });
  info.issues = issues;
});

test.afterEach(async ({ page }, info) => {
  expect(info.issues).toEqual({ console: 0, errors: 0, external: 0, canary: 0 });
  expect(await page.content()).not.toContain('PRIVATE-CANARY');
});

const shot = async (page, info, name) => {
  await page.screenshot({ path: info.outputPath(name + '.png'), fullPage: true });
};
const calls = (page, key) => page.getByTestId(counterTestId(key));
const host = '/qa/browser/index.html?actions=mock#/history';
const hasActions = existsSync('src/frontend/actions/index.jsx');

test('complete journey through review, cursor replay, two rescans, verification and closure', async ({ page }, info) => {
  await runJourney(page, { mock: !hasActions, capture: name => shot(page, info, name) });
});

for (const fault of ['lost first response', '429 on the first read']) {
  test('hard reload resumes a saved scan after a ' + fault, async ({ page }, info) => {
    const limited = fault.startsWith('429');
    if (limited) await page.clock.install();
    const scans = [];
    const world = await serveFixtures(page, 'paging', (method, input, reply) => {
      if (method === 'scan') {
        scans.push(input);
        // P04 can commit partial progress before the browser receives an error.
        if (scans.length === 1 && reply.ok) {
          if (limited) return { ok: false, error: { code: 'RETRY', retryAfter: 30 } };
          throw new Error('Lost first scan response');
        }
      }
      if (method === 'get' && reply.ok && reply.data.nextCursor) {
        // F03 tracks the run separately. P04 returns it on the saved scan event.
        reply.data.events.at(-1).externalId = scans[0].runId;
      }
      return reply;
    });
    const { examples } = await import('../../contracts/examples.mjs');
    const start = await world.client.start({ ...examples.start, clientId: 'new-scan' });
    expect(start.ok).toBe(true);
    await page.goto(host);
    const scan = page.getByTestId(testIds.scan);
    const run = page.getByTestId('history-run');
    await expect(scan).toHaveText('Start scan');
    await scan.click();
    await expect(page.getByTestId('history-message')).toContainText(limited ? '30 seconds' : 'Retry the same step');
    await expect(run).toHaveCount(0);
    if (limited) {
      await expect(scan).toBeDisabled();
      await page.clock.fastForward(31000);
    }
    const saved = world.view;
    expect(saved.nextCursor).toBeTruthy();
    const commits = world.calls['Store.commit'];
    await page.reload();
    await expect(scan).toHaveText('Resume scan');
    await expect(run).toHaveValue(scans[0].runId);
    await expect(run).toBeDisabled();
    await expect(scan).toBeEnabled();
    await expect(page.getByTestId(testIds.close)).toBeDisabled();
    expect(scans).toHaveLength(1);
    await shot(page, info, limited ? 'resume-429' : 'resume-lost');
    await scan.click();
    await expect(page.getByTestId('history-event-scan')).toHaveCount(2);
    expect(scans).toHaveLength(2);
    expect(scans[1]).toEqual({ recallId: saved.recall.id, revision: saved.recall.revision,
      cursor: saved.nextCursor, runId: scans[0].runId });
    expect(world.calls['Store.commit']).toBe(commits + 1);
    expect(world.calls['Writer.publicReply']).toBe(0);
  });
}

test('preview paging keeps gaps visible, rejects a stale run and resumes the original cursor', async ({ page }, info) => {
  await page.goto('/history?scenario=paging');
  const scan = page.getByTestId(testIds.scan);
  const gap = page.getByTestId(testIds.gaps);
  const close = page.getByTestId(testIds.close);
  await expect(gap).toContainText('Scan interrupted');
  await expect(close).toBeDisabled();
  await page.getByLabel('Scan run ID').fill('wrong');
  await scan.click();
  await expect(page.getByTestId('history-message')).toContainText('changed');
  await expect(page.getByTestId('history-progress')).toContainText('Scan failed');
  await expect(calls(page, 'Store.commit')).toHaveText('0');
  await page.getByTestId('history-reload').click();
  await expect(gap).toContainText('Scan interrupted');
  await page.getByLabel('Scan run ID').fill('run-1');
  await shot(page, info, 'paging');
  await scan.click();
  await expect(gap).toHaveCount(0);
  await expect(page.getByTestId('history-coverage')).toHaveText('Coverage complete');
  await expect(page.getByTestId('history-item-D')).toBeVisible();
  await expect(close).toBeDisabled();
  await expect(calls(page, 'Store.commit')).toHaveText('1');
  await expect(calls(page, 'Writer.publicReply')).toHaveText('0');
  await expect(calls(page, 'Client.close')).toHaveText('0');
});

async function zoom(page) {
  await page.setViewportSize({ width: 1600, height: 1100 });
  await page.addStyleTag({ content: 'html { zoom: 2; }' });
  expect(await page.locator('html').evaluate(el => getComputedStyle(el).zoom)).toBe('2');
}

async function keyboard(page, control, key = 'Enter') {
  await expect(control).toBeEnabled();
  for (let i = 0; i < 24 && !await control.evaluate(el => el === document.activeElement); i++) {
    await page.keyboard.press('Tab');
  }
  await expect(control).toBeFocused();
  expect(await control.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'))
    .toBe(true);
  await page.keyboard.press(key);
}

test('200% keyboard journey keeps history read-only after explicit closure', async ({ page }, info) => {
  await page.goto('/history?scenario=verified');
  await zoom(page);
  const close = page.getByTestId(testIds.close);
  await expect(page.getByTestId('history-event-posted')).toHaveCount(1);
  await expect(page.getByTestId('history-event-verify')).toHaveCount(1);
  await keyboard(page, page.getByTestId('history-reload'));
  await expect(calls(page, 'Client.get')).toHaveText('1');
  await expect(calls(page, 'Client.close')).toHaveText('0');
  await expect(page.getByTestId('history-status')).toHaveText('Ready to close');
  expect(await page.locator('.slot').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await keyboard(page, close, 'Space');
  await expect(page.getByTestId('history-status')).toHaveText('Closed');
  await keyboard(page, page.getByTestId('history-reload'));
  await expect(calls(page, 'Client.get')).toHaveText('2');
  await expect(calls(page, 'Client.close')).toHaveText('1');
  await expect(calls(page, 'Writer.publicReply')).toHaveText('0');
  await expect(close).toHaveCount(0);
  await expect(page.getByTestId(testIds.scan)).toHaveCount(0);
  await expect(page.getByTestId('history-event-close')).toHaveCount(1);
  await shot(page, info, 'keyboard-closed');
});

test('403 at 200% clears previously visible history and remains denied on reload', async ({ page }, info) => {
  const world = await serveFixtures(page, 'denied');
  world.setTime('2026-12-20T23:59:59Z');
  await page.goto(host);
  await zoom(page);
  await expect(page.getByTestId('history-item-A')).toBeVisible();
  world.setTime(epoch);
  await keyboard(page, page.getByTestId(testIds.scan));
  await expect(page.getByTestId('history-message')).toContainText('Access denied');
  await expect(page.getByTestId('history-panel')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('DEMO');
  await expect(page.getByTestId(testIds.close)).toHaveCount(0);
  await page.reload();
  await zoom(page);
  await keyboard(page, page.getByTestId('history-reload'));
  await expect(page.getByTestId('history-message')).toContainText('Access denied');
  await expect(page.locator('body')).not.toContainText('DEMO');
  for (const key of ['Store.commit', 'Client.close', 'Writer.publicReply']) expect(world.calls[key]).toBe(0);
  await shot(page, info, 'denied');
});

test('429 at 200% preserves outstanding work, waits for retryAfter and retries only by keyboard', async ({ page }, info) => {
  await page.clock.install();
  const world = await serveFixtures(page, 'rate-limit');
  await page.goto(host);
  await zoom(page);
  const scan = page.getByTestId(testIds.scan);
  await keyboard(page, scan);
  await expect(page.getByTestId('history-message')).toContainText('30 seconds');
  await expect(scan).toBeDisabled();
  await expect(page.getByTestId('history-item-D')).toBeVisible();
  await expect(page.getByTestId(testIds.close)).toBeDisabled();
  await shot(page, info, 'rate-limit');
  await page.clock.fastForward(20000);
  await expect(scan).toBeDisabled();
  expect(world.calls['Client.scan']).toBe(1);
  expect(world.calls['Store.commit']).toBe(0);
  world.setTime(retryAt);
  await page.clock.fastForward(11000);
  await expect(scan).toBeEnabled();
  expect(world.calls['Client.scan']).toBe(1);
  await keyboard(page, scan, 'Space');
  await expect(page.getByTestId('history-event-scan')).toHaveCount(2);
  await expect(page.getByTestId('history-message')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('history-item-D')).toBeVisible();
  await expect(page.getByTestId(testIds.close)).toBeDisabled();
  expect(world.calls['Client.scan']).toBe(2);
  expect(world.calls['Store.commit']).toBe(1);
  expect(world.calls['Writer.publicReply']).toBe(0);
});

for (const scenario of ['blocked', 'uncertain']) {
  test(scenario + ' delivery stays open after a hard reload without resending', async ({ page }, info) => {
    const world = await serveFixtures(page, scenario);
    const { examples } = await import('../../contracts/examples.mjs');
    await world.client.approve(examples.approve);
    await page.goto(host);
    await expect(page.getByTestId('history-event-' + scenario)).toHaveCount(1);
    await page.reload();
    await expect(page.getByTestId('history-item-A')).toContainText(scenario === 'blocked' ? 'Blocked' : 'Delivery uncertain');
    await expect(page.getByTestId('history-event-posted')).toHaveCount(0);
    await expect(page.getByTestId('history-panel')).toContainText('Never resend');
    await expect(page.getByTestId(testIds.close)).toBeDisabled();
    expect(world.calls['Writer.publicReply']).toBe(1);
    expect(world.calls['Client.close']).toBe(0);
    await shot(page, info, scenario);
  });
}

test('invalid closure responses cannot replace the current recall or claim success', async ({ page }) => {
  const world = await serveFixtures(page, 'verified', (method, _input, result) => {
    if (method === 'close' && result.ok) result.data.recall.id = 'wrong-recall';
    return result;
  });
  await page.goto(host);
  const close = page.getByTestId(testIds.close);
  await close.click();
  await expect(page.getByTestId('history-message')).toContainText('Could not confirm');
  await expect(page.getByTestId('history-status')).toHaveText('Check required');
  await expect(page.getByTestId('history-event-close')).toHaveCount(0);
  await expect(close).toBeDisabled();
  await page.getByTestId('history-reload').click();
  await expect(page.getByTestId('history-status')).toHaveText('Closed');
  expect(world.calls['Client.close']).toBe(1);
});

test('no recall and failed permissions give distinct read-only outcomes', async ({ page }) => {
  await page.goto('/history?scenario=empty');
  await page.getByTestId('history-reload').click();
  await expect(page.getByTestId('history-message')).toContainText('No saved recall');
  await page.getByTestId(testIds.scenario).selectOption('denied');
  await page.getByTestId('history-reload').click();
  await expect(page.getByTestId('history-message')).toContainText('Access denied');
  await expect(page.getByTestId('history-panel')).toHaveCount(0);
  await expect(calls(page, 'Client.close')).toHaveText('0');
  await expect(calls(page, 'Client.scan')).toHaveText('0');
});

test('200% zoom through the complete journey with keyboard navigation', async ({ page }, info) => {
  await page.setViewportSize({ width: 1600, height: 1100 });
  await page.addInitScript(() => {
    window.addEventListener('DOMContentLoaded', () => { document.documentElement.style.zoom = '2'; });
  });
  await runJourney(page, {
    mock: !hasActions,
    activate: target => keyboard(page, target),
    capture: async name => {
      expect(await page.locator('html').evaluate(el => getComputedStyle(el).zoom)).toBe('2');
      if (name === 'rescan-2') await shot(page, info, 'keyboard-rescan');
    }
  });
});

test('an unread target still blocks closure when all known findings are resolved', async ({ page }, info) => {
  const world = await serveFixtures(page, 'verified', (key, _input, reply) => {
    if (key === 'get' && reply.ok) {
      reply.data.recall.coverage = 'partial';
      reply.data.recall.gaps = ['unread-1', 'opaque-gap-details'];
      reply.data.events[0].reason = 'opaque-event-details';
    }
    return reply;
  });
  await page.goto(host);
  for (let i = 0; i < 2; i++) {
    await expect(page.getByTestId(testIds.gaps)).toContainText('Target could not be read');
    await expect(page.getByTestId('history-progress')).toContainText('Partial scan');
    await expect(page.getByTestId('history-panel')).toContainText('3 of 3 findings resolved');
    await expect(page.getByTestId('history-panel')).not.toContainText('opaque-');
    await expect(page.getByTestId(testIds.close)).toBeDisabled();
    if (!i) await page.reload();
  }
  expect(world.calls['Client.close']).toBe(0);
  await shot(page, info, 'gaps');
});

test('one click advances saved progress and locks controls until the last response', async ({ page }) => {
  const first = Promise.withResolvers();
  const last = Promise.withResolvers();
  const steps = [];
  const world = await serveFixtures(page, 'paging', async (method, input, reply) => {
    if (method === 'scan') {
      steps.push(input);
      await (input.cursor ? last : first).promise;
    }
    return reply;
  });
  const { examples } = await import('../../contracts/examples.mjs');
  await world.client.start({ ...examples.start, clientId: 'progress' });
  await page.goto(host);
  const scan = page.getByTestId(testIds.scan);
  const progress = page.getByTestId('history-progress');
  await scan.evaluate(button => { button.click(); button.click(); });
  await expect(progress).toHaveText('Scanning target 1 of 2 · 0% complete');
  await expect(scan).toBeDisabled();
  await expect.poll(() => steps.length).toBe(1);
  first.resolve();
  await expect(progress).toHaveText('Scanning target 2 of 2 · 50% complete');
  await expect(page.getByTestId('history-reload')).toBeDisabled();
  await expect(page.getByTestId(testIds.close)).toBeDisabled();
  await expect(scan).toBeDisabled();
  await expect.poll(() => steps.length).toBe(2);
  expect(steps[1]).toEqual({ ...steps[0], cursor: 'resume-1', revision: steps[0].revision + 1 });
  last.resolve();
  await expect(progress).toHaveText('Scan complete · 100% complete');
  await expect(scan).toHaveText('Rescan');
  expect(world.calls['Client.scan']).toBe(2);
  for (const key of ['Client.approve', 'Writer.publicReply', 'Client.close']) expect(world.calls[key]).toBe(0);
});

test('leaving History discards an in-flight reply and does not schedule its cursor', async ({ page }) => {
  const gate = Promise.withResolvers();
  const world = await serveFixtures(page, 'paging', async (method, _input, reply) => {
    if (method === 'scan') await gate.promise;
    return reply;
  });
  const { examples } = await import('../../contracts/examples.mjs');
  await world.client.start({ ...examples.start, clientId: 'leave' });
  await page.goto(host);
  await page.getByTestId(testIds.scan).click();
  await expect.poll(() => world.view.nextCursor).toBeTruthy();
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(page.getByTestId('history-panel')).toHaveCount(0);
  gate.resolve();
  await page.getByRole('link', { name: 'History' }).click();
  await expect(page.getByTestId(testIds.scan)).toHaveText('Start scan');
  await page.getByTestId('history-reload').click();
  await expect(page.getByTestId(testIds.scan)).toHaveText('Resume scan');
  await expect(page.getByTestId('history-progress')).toContainText('Scan interrupted');
  expect(world.calls['Client.scan']).toBe(1);
});
