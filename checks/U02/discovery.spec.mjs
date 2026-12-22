import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { scope } from '../../fixtures/v1.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';

test('Setup reviews automatic results before applying IDs and keeps manual entry available', async ({ page, baseURL }) => {
  const fake = createFakes({ scenario: 'empty', context: { actorId: 'agent-1', installationId: 'fixture' } });
  const queries = [];
  await page.exposeFunction('p05Invoke', (method, input) => {
    if (method === 'get') return { sourceMode: 'page', deliveryMode: 'manual', result: { ok: true, data: null } };
    if (method === 'discover') {
      queries.push(input);
      if (!input.sourcePageId) return { ok: true, data: { scope: input.scope, requests: 'done', pages: 'done' } };
      if (input.sourcePageId === '123') {
        return { ok: true, data: { scope: { ...scope(), pageIds: ['123'] }, requests: 'done', pages: 'done' } };
      }
      return { ok: true, data: { scope: { ...scope(), pageIds: ['D', 'E'] }, requests: 'limit', pages: 'partial' } };
    }
    return fake.client[method](input);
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
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    return url.pathname === '/workspace.js' ? route.fulfill({ contentType: 'text/javascript', body: bundle.outputFiles[0].text })
      : route.fulfill({ contentType: 'text/html', body: '<div id="root"></div><script src="/workspace.js"></script>' });
  });
  await page.goto('/');
  const field = name => page.getByLabel(name, { exact: true });
  const button = name => page.getByRole('button', { name, exact: true });
  const discover = button('Discover candidates');
  await button('Start a recall').click();
  await field('Project key').fill('DEMO');
  await field('From (UTC)').fill('2026-12-01');
  await field('To (UTC, exclusive)').fill('2026-12-20');
  await field('Request keys').fill('DEMO-3');
  await expect(discover).toBeDisabled();
  await field('Request keys').fill('');
  await field('Source page ID').fill('https://example.invalid/wiki/spaces/DEMO/pages/123/Original');
  await discover.click();
  await expect(page.getByTestId('setup-message')).toContainText('Discovery unavailable');
  expect(queries[0].sourcePageId).toBe('123');
  await expect(page.getByTestId('setup-candidates')).toHaveCount(0);
  await field('Source page ID').fill('S');
  await field('Withdrawn version').fill('1');
  await button('Compare versions').click();
  await expect(page.getByTestId('setup-comparison')).toBeVisible();
  await discover.click();
  const review = page.getByTestId('setup-candidates');
  await expect(review).toContainText('Discovery incomplete');
  await expect(review).toContainText('10-request limit');
  await expect(review).toContainText('Confluence results could not be checked');
  const { spaceId, ...empty } = scope([]);
  expect(queries[1]).toEqual({ scope: empty, sourcePageId: 'S' });
  await expect(button('Start recall')).toBeDisabled();
  await expect(field('Request keys')).toHaveValue('');
  await button('Remove request DEMO-2').click();
  await button('Remove page E').click();
  await button('Use selected IDs').click();
  await expect(discover).toBeDisabled();
  await expect(field('Request keys')).toHaveValue('DEMO-1');
  await expect(field('Copy page IDs (optional)')).toHaveValue('D');
  await expect(field('Space ID (optional)')).toHaveValue(spaceId);
  expect(fake.calls['Client.start']).toBe(0);
  await button('Start recall').click();
  await expect(page.getByTestId('setup-receipt')).toContainText('Discovery incomplete');
  expect(fake.view.recall.scope).toEqual(scope(['A', 'D']));

  await button('New setup').click();
  await button('Enter manually').click();
  await field('Project key').fill('DEMO');
  await discover.click();
  await expect(review).toContainText('No accessible candidates returned');
  await expect(button('Use selected IDs')).toBeDisabled();
  expect(queries[2]).not.toHaveProperty('sourcePageId');
  expect(queries[2].scope).not.toHaveProperty('spaceId');
  await button('Cancel discovery').click();
  await field('Request keys').fill('DEMO-2');
  await expect(page.getByTestId('setup-targets')).toContainText('DEMO-2');
  expect(fake.calls['Writer.publicReply']).toBe(0);
});
