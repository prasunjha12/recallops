import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { correctionText } from '../../contracts/model.mjs';
import { copyFixedAt, keys, source } from '../../fixtures/v1.mjs';
import { createRequire } from 'node:module';

async function workspace(page, baseURL, info, options) {
  // Bundle mixed JS/ESM entries for Playwright's Node worker, as for the Forge build.
  const outfile = info.outputPath('site.cjs');
  await build({ entryPoints: ['qa/integration/site.mjs'], bundle: true, platform: 'node', packages: 'external', outfile });
  const { site, canary } = createRequire(import.meta.url)(outfile);
  const s = site(options);
  const issues = { external: 0, errors: 0, canary: 0 };
  const steps = [];
  let interrupted = false;
  await page.exposeFunction('p05Invoke', async (method, input) => {
    // Interrupt the first automatic continuation before it reaches the resolver.
    if (method === 'scan' && steps.length === 1 && !interrupted) {
      interrupted = true;
      throw new Error('Lost connection');
    }
    if (method === 'scan') steps.push(input);
    const reply = await s.invoke(method, input);
    if (JSON.stringify(reply).includes(canary)) issues.canary++;
    return reply;
  });
  const boundary = './qa/integration/boundary.jsx';
  const bundle = await build({
    stdin: { resolveDir: process.cwd(), loader: 'jsx', contents: `
      import React from 'react';
      import { createRoot } from 'react-dom/client';
      import { Workspace } from './src/frontend/index.jsx';
      createRoot(document.getElementById('root')).render(<Workspace />);
    ` },
    alias: { '@forge/bridge': boundary, '@forge/react': boundary },
    bundle: true, write: false, define: { 'process.env.NODE_ENV': '"production"' }
  });
  page.on('pageerror', () => issues.errors++);
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) issues.errors++;
    if (message.text().includes(canary)) issues.canary++;
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) {
      issues.external++;
      return route.abort();
    }
    if (url.pathname === '/workspace.js') return route.fulfill({
      contentType: 'text/javascript', body: bundle.outputFiles[0].text
    });
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body:
      '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/tools/base/preview.css">' +
      '<main><section class="panel"><div class="slot" id="root"></div></section></main><script src="/workspace.js"></script>'
    });
    return route.continue();
  });
  return { s, issues, steps, canary };
}

test('production workspace and bridge client through real Forge resolver modules on synthetic transports', async ({ page, baseURL }, info) => {
  const { s, issues, steps, canary } = await workspace(page, baseURL, info);
  s.config.permissionsConfirmed = false;
  await page.goto('/');
  const button = name => page.getByRole('button', { name, exact: true });
  const id = name => page.getByTestId(name);
  const capture = async name => {
    await expect(page.locator('body')).not.toContainText(canary);
    await page.screenshot({ fullPage: true, path: info.outputPath(name + '.png') });
  };
  await expect(page.getByText('Recall unavailable')).toBeVisible();
  await expect(button('Start a recall')).toHaveCount(0);
  expect(s.calls).toHaveLength(0);
  s.config.permissionsConfirmed = true;
  await button('Reload').click();
  await button('Start a recall').click();
  for (const [label, value] of [
    ['Source page ID', 'S'], ['Withdrawn version', '1'], ['Project key', 'DEMO'],
    ['Request keys', keys.A + ', ' + keys.B], ['From (UTC)', '2026-12-01'],
    ['To (UTC, exclusive)', '2026-12-20'], ['Space ID (optional)', 'space'], ['Copy page IDs (optional)', 'D']
  ]) await page.getByLabel(label, { exact: true }).fill(value);
  await button('Compare versions').click();
  await expect(id('setup-comparison')).toContainText(source().replacement);
  await id('setup-start').click();
  await button('View dashboard').click();
  await id('dashboard-resume').click();
  const scan = id('history-scan');
  const close = id('history-close');
  await scan.click();
  await expect(id('history-gaps')).toContainText('More results');
  await expect(close).toBeDisabled();
  await capture('partial');
  await page.reload();
  await button('History').click();
  await expect(id('history-run')).toHaveValue(steps[0].runId);
  await expect(id('history-run')).toBeDisabled();
  await scan.click();
  await expect(id('history-event-scan')).toHaveCount(3);
  await expect(id('history-coverage')).toHaveText('Coverage complete');
  expect(steps.map(s => s.cursor)).toEqual([undefined, 'next-1', 'next-2']);
  expect(new Set(steps.map(s => s.runId)).size).toBe(1);

  await button('Review D').click();
  await id('actions-assign-me').click();
  await expect(id('actions-assignee')).toHaveText('Assigned to you');
  await button('History').click();
  await button('Review ' + keys.A).click();
  await id('actions-review').click();
  await expect(id('actions-draft')).toHaveText(correctionText(source()));
  await expect(id('actions-preview')).toContainText(keys.A);
  await capture('approval');
  expect(s.posts).toHaveLength(0);
  await expect(id('actions-recipient')).toHaveText('Verified reporter · reporter');
  await expect(id('actions-approve')).toHaveText('Approve and send');
  expect(s.config.reply).toBeUndefined();
  await id('actions-approve').click();
  await expect(id('review-no-actions')).toBeVisible();
  await button('History').click();
  await expect(id('history-event-posted')).toHaveCount(1);
  for (let run = 1; run <= 2; run++) {
    await scan.click();
    await expect(id('history-event-scan')).toHaveCount(3 * (run + 1));
    const batch = steps.slice(3 * run);
    expect(batch.map(s => s.cursor)).toEqual([undefined, 'next-1', 'next-2']);
    expect(new Set(batch.map(s => s.runId)).size).toBe(1);
    expect(batch[0].runId).not.toBe(steps[3 * run - 1].runId);
    await expect(close).toBeDisabled();
    await expect(id('history-outstanding')).toContainText('Assigned');
    expect(s.posts).toEqual([{ key: keys.A, public: true, body: correctionText(source()) }]);
  }
  s.state.now = copyFixedAt;
  await button('Review D').click();
  await id('actions-verify').click();
  await expect(id('review-no-actions')).toBeVisible();
  await button('History').click();
  await expect(close).toBeEnabled();
  await close.click();
  await expect(id('history-status')).toHaveText('Closed');
  await page.reload();
  await button('History').click();
  await expect(id('history-status')).toHaveText('Closed');
  for (const action of ['posted', 'verify', 'close']) await expect(id('history-event-' + action)).toHaveCount(1);
  await expect(scan).toHaveCount(0);
  await expect(close).toHaveCount(0);
  await capture('closed');
  expect(issues).toEqual({ external: 0, errors: 0, canary: 0 });
});

test('open-only shows a verified reporter on a closed request and keeps posting manual after reload', async ({ page, baseURL }, info) => {
  const { s, issues } = await workspace(page, baseURL, info, { deliveryMode: 'open-only' });
  await s.scan(await s.start(['A']));
  await page.goto('/');
  const id = name => page.getByTestId(name);
  await id('dashboard-resume').click();
  await id('actions-review').click();
  await expect(id('actions-recipient')).toContainText('reporter');
  await expect(id('actions-preview')).toContainText('This request is closed.');
  await expect(id('actions-approve')).toHaveText('Approve text');
  await expect(id('actions-copy')).toHaveCount(0);
  await id('actions-approve').click();
  await expect(id('actions-copy')).toContainText('Approved reply to post yourself');
  await page.reload();
  await id('dashboard-resume').click();
  await expect(id('actions-review')).toHaveCount(0);
  await expect(id('actions-copy-text')).toHaveText(correctionText(source()));
  s.correct(keys.A);
  await id('actions-check').click();
  await expect(id('review-suppressed')).toBeVisible();
  expect(s.posts).toHaveLength(0);
  expect(issues).toEqual({ external: 0, errors: 0, canary: 0 });
});

test('recipient drift cancels a reviewed send and unreadable participants offer only manual approval', async ({ page, baseURL }, info) => {
  const { s, issues } = await workspace(page, baseURL, info, { deliveryMode: 'open-only' });
  await s.scan(await s.start(['J']));
  await page.goto('/');
  const id = name => page.getByTestId(name);
  await id('dashboard-resume').click();
  await id('actions-review').click();
  await expect(id('actions-recipient')).toContainText('reporter');
  await expect(id('actions-approve')).toHaveText('Approve and send');
  s.state.reporter = 'another-account';
  await id('actions-approve').click();
  await expect(id('actions-message')).toContainText('Nothing was sent');
  await expect(id('actions-preview')).toHaveCount(0);
  s.state.complete = false;
  await id('actions-review').click();
  await expect(id('actions-approve')).toHaveText('Approve text');
  await expect(id('actions-recipient')).toHaveCount(0);
  await expect(id('actions-preview')).toContainText('could not verify');
  await id('actions-cancel').click();
  await expect(id('actions-preview')).toHaveCount(0);
  expect(s.posts).toHaveLength(0);
  expect(issues).toEqual({ external: 0, errors: 0, canary: 0 });
});
