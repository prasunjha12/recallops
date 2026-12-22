import { expect } from '@playwright/test';
import { isMethod, inputs } from '../../contracts/client.mjs';
import { correctionText } from '../../contracts/model.mjs';
import { testIds } from '../../contracts/ui.mjs';
import { copyFixedAt, keys, scope, source } from '../../fixtures/v1.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';

const context = { installationId: 'u05-local', actorId: 'reviewer' };
/** @typedef {import('../../contracts/client.mjs').Input<'scan'>} Scan */
/** @typedef {import('@playwright/test').Locator} Locator */

/**
 * Each browser gets one isolated service. No tenant, browser storage or client-supplied identity.
 * @param {import('@playwright/test').Page} page
 * @param {import('../../contracts/ui.mjs').Scenario} scenario
 * @param {(key:import('../../contracts/client.mjs').Method, input:unknown, reply:import('../../contracts/client.mjs').Result<unknown>)=>unknown} [intercept]
 */
export async function serveFixtures(page, scenario, intercept = (_key, _input, reply) => reply) {
  const world = createFakes({ context, scenario });
  /** @param {unknown} key @param {unknown} input */
  async function invoke(key, input) {
    if (!isMethod(key) || !inputs[key](input)) throw new Error('Invalid fixture command');
    const call = /** @type {(command:unknown)=>Promise<import('../../contracts/client.mjs').Result<unknown>>} */ (world.client[key]);
    return intercept(key, input, await call(input));
  }
  await page.exposeFunction('u05Client', invoke);
  return world;
}

/** Count public records independently of the approval response and UI.
 * @param {import('../../contracts/ui.mjs').Preview} world */
async function observed(world) {
  const rows = [];
  for (const requestKey of [keys.A, keys.B]) {
    const read = await world.services.reader.thread({ context, scope: scope(), requestKey });
    if (!read.ok || !read.data.complete) throw new Error('Incomplete fixture history');
    const { evidence, status } = read.data;
    const visible = evidence.filter(e => e.visibility === 'public');
    rows.push({ total: evidence.length, public: visible.length, status,
      corrections: visible.filter(e => e.excerpt === correctionText(source())).map(e => e.evidenceId) });
  }
  return rows;
}

/**
 * P05 uses the default U04 slot. The caller must explicitly select mock mode for earlier builds.
 * @param {import('@playwright/test').Page} page
 * @param {{mock?:boolean, activate?:(target:Locator)=>Promise<void>, capture?:(name:string)=>Promise<void>}} [options]
 */
export async function runJourney(page, { mock = false, activate = target => target.click(), capture = async () => {} } = {}) {
  /** @type {Scan[]} */
  const steps = [];
  let committed = 0;
  const world = await serveFixtures(page, 'paging', (method, input, reply) => {
    if (method === 'scan' && inputs.scan(input)) {
      steps.push(input);
      if (input.cursor && !committed && reply.ok) {
        committed = world.calls['Store.commit'];
        throw new Error('Simulated lost scan response');
      }
    }
    return reply;
  });
  const id = (/** @type {string} */ name) => page.getByTestId(name);
  const button = (/** @type {string} */ name) => page.getByRole('button', { name, exact: true });
  const history = () => activate(page.getByRole('link', { name: 'History' }));
  const scan = id(testIds.scan);
  const close = id(testIds.close);
  const posted = id('history-event-posted');
  const mode = mock ? 'mock' : 'u04';
  await page.goto('/qa/browser/index.html?actions=' + mode + '#/setup');
  await expect(id('action-mode')).toHaveText(mock ? 'Mock actions' : 'U04 actions');
  for (const [label, value] of [
    ['Source page ID', 'S'], ['Withdrawn version', '1'], ['Project key', 'DEMO'],
    ['Request keys', keys.A + ', ' + keys.B], ['From (UTC)', '2026-12-01'],
    ['To (UTC, exclusive)', '2026-12-20'], ['Space ID (optional)', 'space'], ['Copy page IDs (optional)', 'D']
  ]) await page.getByLabel(label, { exact: true }).fill(value);
  await activate(button('Compare versions'));
  await expect(id('setup-comparison')).toContainText(source().replacement);
  await activate(id(testIds.start));
  await expect(id('setup-receipt')).toContainText('Recall started');
  await activate(button('View dashboard'));
  await expect(id('dashboard-recall')).toContainText('Scan pending');
  await activate(id(testIds.resume));
  await expect(scan).toHaveText('Start scan');
  await expect(close).toBeDisabled();
  await activate(scan);
  await expect(id(testIds.gaps)).toContainText('Scan interrupted');
  const run = await id('history-run').inputValue();
  expect(run).toBeTruthy();
  await expect(close).toBeDisabled();
  await page.reload();
  await expect(id(testIds.gaps)).toContainText('More results');
  await expect(close).toBeDisabled();
  await expect(scan).toBeDisabled();
  await page.getByLabel('Scan run ID').fill(run);
  await activate(scan);
  await expect(id('history-message')).toContainText('Retry the same step');
  await expect(close).toBeDisabled();
  await capture('interrupted');
  await activate(scan);
  await expect(id('history-coverage')).toHaveText('Coverage complete');
  expect(steps[1].cursor).toBeTruthy();
  expect(steps[1].runId).toBe(steps[0].runId);
  expect(steps[2]).toEqual(steps[1]);
  expect(world.calls['Store.commit']).toBe(committed);
  await expect(id('history-event-scan')).toHaveCount(2);
  await expect(close).toBeDisabled();

  await activate(button('Review ' + keys.A));
  await expect(id('review-selected')).toBeVisible();
  await expect(id('review-state-B')).toHaveText('Excluded');
  await activate(id('review-row-B'));
  await expect(id('review-excerpt-b1')).toHaveText('Do not disable automatic sync.');
  await expect(id(testIds.approve)).toHaveCount(0);
  await activate(id('review-row-A'));
  await activate(id('actions-review'));
  await expect(id(testIds.preview)).toContainText(keys.A);
  await expect(id('actions-draft')).toHaveText(correctionText(source()));
  expect(world.calls['Writer.publicReply']).toBe(0);
  const before = await observed(world);
  expect(before.map(row => [row.total, row.public])).toEqual([[2, 1], [1, 1]]);
  await activate(id(testIds.approve));
  await expect(id('review-state-A')).toHaveText('Correction posted');
  const after = await observed(world);
  expect(after[0]).toEqual({ total: 3, public: 2, status: before[0].status, corrections: ['posted-' + keys.A] });
  expect(after[1]).toEqual(before[1]);
  await history();

  for (let i = 0; i < 2; i++) {
    await expect(scan).toHaveText('Rescan');
    await activate(scan);
    await expect(id(testIds.gaps)).toBeVisible();
    await expect(close).toBeDisabled();
    await expect(scan).toHaveText('Resume scan');
    await activate(scan);
    await expect(id('history-coverage')).toHaveText('Coverage complete');
    await page.reload();
    await expect(posted).toHaveCount(1);
    await expect(posted).toContainText(after[0].corrections[0]);
    await expect(id('history-item-D')).toContainText('Needs review');
    await expect(close).toBeDisabled();
    expect(await observed(world)).toEqual(after);
    expect(world.calls['Writer.publicReply']).toBe(1);
    await capture('rescan-' + (i + 1));
  }
  expect(new Set(steps.map(step => step.runId)).size).toBe(3);
  expect(world.calls['Client.close']).toBe(0);
  world.setTime(copyFixedAt);
  await activate(button('Review D'));
  await activate(id('actions-verify'));
  await expect(id('review-state-D')).toHaveText('Verified');
  await history();
  await expect(id('history-event-verify')).toHaveCount(1);
  await expect(id('history-status')).toHaveText('Ready to close');
  await expect(close).toBeEnabled();
  await capture('verified');
  await activate(close);
  await expect(id('history-status')).toHaveText('Closed');
  await page.reload();
  await expect(id('history-status')).toHaveText('Closed');
  await expect(posted).toHaveCount(1);
  await expect(id('history-event-close')).toHaveCount(1);
  await expect(scan).toHaveCount(0);
  await expect(close).toHaveCount(0);
  expect(world.calls['Client.close']).toBe(1);
  expect(world.calls['Writer.publicReply']).toBe(1);
  expect(await observed(world)).toEqual(after);
  await capture('closed');
}
