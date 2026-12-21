import React from 'react';
import { renderToPipeableStream } from 'react-dom/server';
import { PassThrough } from 'node:stream';
import { expect, test, vi } from 'vitest';
import { slot } from '../../tools/base/features.jsx';
import { Button, Heading, Stack, Text } from '../../tools/base/ui-kit.jsx';
import { invoke } from '../../tools/base/bridge.mjs';
import { testIds } from '../../contracts/ui.mjs';

function render(element) {
  return new Promise((resolve, reject) => {
    const output = new PassThrough();
    let html = '';
    output.on('data', chunk => { html += chunk; });
    output.on('end', () => resolve(html.replaceAll('<!-- -->', '')));
    const stream = renderToPipeableStream(element, {
      onAllReady() { stream.pipe(output); },
      onError: reject
    });
  });
}

test('only the selected named export loads and mock UI Kit forwards text and test IDs', async () => {
  expect.assertions(5);
  const review = vi.fn(async () => ({
    Review: props => React.createElement(Stack, {},
      React.createElement(Heading, {}, 'Review'),
      React.createElement(Text, { testId: testIds.queue }, props.selectedId),
      React.createElement(Button, { 'data-testid': testIds.cancel, isDisabled: true }, 'Cancel'))
  }));
  const setup = vi.fn(() => { throw new Error('unrelated sibling'); });
  const modules = {
    '/src/frontend/review/index.jsx': review,
    '/src/frontend/setup/index.jsx': setup
  };
  const html = await render(React.createElement(slot(modules, 'Review'), { selectedId: 'A' }));
  expect(html).toContain('<h2>Review</h2>');
  expect(html).toContain('data-testid="review-queue">A');
  expect(html).toMatch(/data-testid="actions-cancel"[^>]* disabled=""/);
  expect(review).toHaveBeenCalledTimes(1);
  expect(setup).not.toHaveBeenCalled();
});

test('absent features get a slot while a default-only export fails explicitly', async () => {
  expect.assertions(3);
  const html = await render(React.createElement(slot({}, 'Actions')));
  expect(html).toContain('Actions is not connected yet');
  expect(html).toContain('src/frontend/actions/index.jsx');
  const wrong = { '/src/frontend/actions/index.jsx': async () => ({ default: () => null }) };
  await expect(render(React.createElement(slot(wrong, 'Actions')))).rejects.toThrow('Missing named component');
});

test('the preview bridge cannot invoke a resolver', async () => {
  expect.assertions(1);
  await expect(invoke('get')).rejects.toThrow('Bridge disabled');
});
