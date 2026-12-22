import { expect, test } from '@playwright/test';
import { build } from 'esbuild';
import { source } from '../../fixtures/v1.mjs';

// Forge draws inputs in the host page. Edits reach the app late, and a controlled value returns later still.
const lateHost = `
  import React, { useEffect, useRef } from 'react';
  export * from './qa/integration/boundary.jsx';
  export function Textfield({ id, name, type, value, defaultValue, placeholder, isDisabled, onChange }) {
    const input = useRef(null);
    useEffect(() => {
      if (value === undefined) return;
      const timer = setTimeout(() => { if (input.current) input.current.value = value; }, 40);
      return () => clearTimeout(timer);
    }, [value]);
    return <input ref={input} id={id} name={name} type={type} defaultValue={value ?? defaultValue} placeholder={placeholder}
      disabled={isDisabled} onInput={event => {
        const target = { value: event.target.value };
        setTimeout(() => onChange?.({ target }), 40);
      }} />;
  }
`;

test('a judge types quickly, pastes a page link and states the version before starting', async ({ page, baseURL }) => {
  const pin = { ...source(), pageId: '3014657', affectedVersion: 'unspecified', variants: [] };
  const calls = [];
  await page.exposeFunction('r01Invoke', (method, input) => {
    calls.push({ method, input });
    return method === 'source' ? { ok: true, data: { ...pin, ...input, currentVersion: input.oldVersion + 1 } }
      : { ok: false, error: { code: 'BLOCKED' } };
  });
  const bundle = await build({
    stdin: { resolveDir: process.cwd(), loader: 'jsx', contents: `
      import React from 'react';
      import { createRoot } from 'react-dom/client';
      import { Setup } from './src/frontend/setup/index.jsx';
      const client = Object.fromEntries(['source', 'start', 'get'].map(m => [m, input => window.r01Invoke(m, input)]));
      createRoot(document.getElementById('root')).render(<Setup client={client} view={null} ownerId="judge"
        sourceMode="page" deliveryMode="manual" onChange={() => {}} onSelect={() => {}} navigate={() => {}} />);
    ` },
    plugins: [{ name: 'late-host', setup(b) {
      b.onResolve({ filter: /^@forge\/react$/ }, () => ({ path: 'late-host', namespace: 'r01' }));
      b.onLoad({ filter: /.*/, namespace: 'r01' }, () => ({ contents: lateHost, loader: 'jsx', resolveDir: process.cwd() }));
    } }],
    alias: { '@forge/bridge': './qa/integration/boundary.jsx' },
    bundle: true, write: false, define: { 'process.env.NODE_ENV': '"production"' }
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL) return route.abort();
    return url.pathname === '/setup.js' ? route.fulfill({ contentType: 'text/javascript', body: bundle.outputFiles[0].text })
      : route.fulfill({ contentType: 'text/html', body: '<!doctype html><div id="root"></div><script src="/setup.js"></script>' });
  });
  await page.goto('/');
  const field = name => page.getByLabel(name, { exact: true });
  const button = name => page.getByRole('button', { name, exact: true });
  const type = async (name, value) => {
    await field(name).pressSequentially(value, { delay: 8 });
    await page.waitForTimeout(150);
    await expect(field(name)).toHaveValue(value);
  };
  await type('Source page ID', '3014657');
  await type('Withdrawn version', '1');
  await expect(field('Affected version')).toHaveCount(0);
  await button('Compare versions').click();
  await expect(page.getByTestId('setup-comparison')).toContainText(pin.replacement);
  await expect(page.getByTestId('setup-comparison')).not.toContainText('unspecified');
  await type('Project key', 'JUDGE');
  await type('Request keys', 'JUDGE-1, JUDGE-2');
  await field('Copy page IDs (optional)').fill('https://example.atlassian.net/wiki/spaces/JUDGE/pages/3080193/Copy');
  await page.waitForTimeout(150);
  await button('Start recall').click();
  await expect(page.getByTestId('setup-message')).toContainText('product version');
  await type('Affected version', '4.2');
  await button('Start recall').click();
  await expect.poll(() => calls.length).toBe(2);
  const { source: sent, scope } = calls[1].input;
  expect(calls[0].input).toEqual({ pageId: '3014657', oldVersion: 1 });
  expect(sent).toEqual({ ...pin, affectedVersion: '4.2' });
  expect(scope).toMatchObject({ projectKey: 'JUDGE', requestKeys: ['JUDGE-1', 'JUDGE-2'], pageIds: ['3080193'] });
  expect(scope).not.toHaveProperty('spaceId');
  expect(Date.parse(scope.to) - Date.parse(scope.from)).toBe(31 * 86400000);

  // Another page or withdrawn version needs its own stated version. The earlier 4.2 must not carry over.
  for (const [name, value, version] of [['Source page ID', '4014657', '5.0'], ['Withdrawn version', '2', '6.0']]) {
    const before = calls.length;
    await field(name).fill(value);
    await page.waitForTimeout(150);
    await button('Compare versions').click();
    await expect(field('Affected version')).toHaveValue('');
    await button('Start recall').click();
    await expect(page.getByTestId('setup-message')).toContainText('product version');
    await type('Affected version', version);
    await button('Start recall').click();
    await expect.poll(() => calls.length).toBe(before + 2);
    expect(calls.at(-1).input.source.affectedVersion).toBe(version);
  }
});
