import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test, vi } from 'vitest';
import { createFakes } from '../../tools/fakes/index.mjs';
import { examples } from '../../contracts/examples.mjs';
import { source, scope } from '../../fixtures/v1.mjs';
import { Dashboard, DashboardRoute } from '../../src/frontend/dashboard/index.jsx';
import { summarize } from '../../src/frontend/dashboard/summary.mjs';

vi.mock('@forge/react', () => import('../../tools/base/ui-kit.jsx'));

function fake(scenario) {
  return createFakes({ scenario, context: { actorId: 'reviewer', installationId: 'preview' } });
}

function propsFor({ view, client }) {
  return {
    view, client, onSelect: vi.fn(), onChange: vi.fn(), selectedId: null, navigate: vi.fn(),
    ownerId: 'reviewer', sourceMode: 'page', deliveryMode: 'approved', slots: {}
  };
}

test('resume preserves unfinished selection and skips excluded or missing items', () => {
  expect.assertions(4);
  const { view } = fake('review');
  expect(summarize(view, null).nextId).toBe('A');
  expect(summarize(view, 'D').nextId).toBe('D');
  expect(summarize(view, 'B').nextId).toBe('A');
  expect(summarize(view, 'missing').nextId).toBe('A');
});

for (const scenario of ['blocked', 'uncertain']) {
  test(`${scenario} delivery stays unresolved without a dashboard retry`, async () => {
    expect.assertions(7);
    const preview = fake(scenario);
    await preview.client.approve(examples.approve);
    const calls = { ...preview.calls };
    const html = renderToStaticMarkup(<Dashboard {...propsFor(preview)} />);
    expect(html).toContain('Blocked 1');
    expect(html).toContain('Pending 1');
    expect(html).toContain('Excluded 1');
    expect(html).toContain('1 of 3 findings resolved');
    expect(html).toContain('Never resend');
    expect(html).not.toMatch(/Closed|Ready to close|PRIVATE-CANARY/);
    expect(preview.calls).toEqual(calls);
  });
}

test('neither an empty workspace nor a new unscanned recall implies completion', async () => {
  expect.assertions(6);
  const preview = fake('empty');
  const empty = renderToStaticMarkup(<Dashboard {...propsFor(preview)} />);
  expect(empty).toContain('Start a recall');
  expect(empty).not.toMatch(/resolved|closed|complete|resume|100%/i);
  await preview.client.start({ clientId: 'demo', source: source(), scope: scope(['A']) });
  const started = renderToStaticMarkup(<Dashboard {...propsFor(preview)} />);
  expect(started).toContain('No findings yet');
  expect(started).toContain('Scan pending');
  expect(started).toContain('Resume scan');
  expect(started).not.toMatch(/resolved|closed|complete|100%|Ready to close/i);
});

test('only an explicit close marks a verified recall closed', async () => {
  expect.assertions(5);
  const preview = fake('verified');
  const { id, revision } = preview.view.recall;
  expect(summarize(preview.view, null).status).toBe('Ready to close');
  expect(preview.calls['Client.close']).toBe(0);
  await preview.client.close({ recallId: id, revision });
  const html = renderToStaticMarkup(<Dashboard {...propsFor(preview)} />);
  expect(html).toContain('Closed');
  expect(html).toContain('View history');
  expect(html).not.toMatch(/Resume review|Review closure/);
});

test('the outlet passes through v1 props and supports absent siblings', () => {
  expect.assertions(5);
  const props = propsFor(fake('review'));
  const review = vi.fn(() => <span>Queue</span>);
  props.slots = { review };
  const render = route => renderToStaticMarkup(<DashboardRoute {...props} route={route} />);
  expect(render('/dashboard')).toContain('Resume review');
  expect(render('/history')).toContain('history screen is not connected');
  expect(render('/review')).toContain('Queue');
  expect(review).toHaveBeenCalledTimes(1);
  expect(review.mock.calls[0][0]).toEqual(props);
});

test('a coverage gap alone prevents closure even after every finding is resolved', () => {
  expect.assertions(4);
  const props = propsFor(fake('verified'));
  props.view.recall.coverage = 'partial';
  props.view.recall.gaps = ['interrupted'];
  const html = renderToStaticMarkup(<Dashboard {...props} />);
  expect(html).toContain('3 of 3 findings resolved');
  expect(html).toContain('Partial coverage · interrupted');
  expect(html).toContain('Resume scan');
  expect(html).not.toMatch(/Ready to close|Review closure|Closed/);
});
