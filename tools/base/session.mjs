import { isClient } from '../../contracts/client.mjs';
import { isView } from '../../contracts/model.mjs';
import { routes, counterKeys } from '../../contracts/ui.mjs';

/** @typedef {import('../../contracts/ui.mjs').Scenario} Scenario */
/** @typedef {import('../../contracts/ui.mjs').Route} Route */
/** @typedef {import('../../contracts/ui.mjs').CreateFakes} CreateFakes */
/** @type {Record<Scenario, string>} */
export const scenarios = {
  empty: 'Empty', review: 'Review', paging: 'Paging', denied: 'Denied', stale: 'Stale',
  'rate-limit': 'Rate limit', blocked: 'Blocked', uncertain: 'Uncertain', manual: 'Manual', verified: 'Verified'
};

/** @param {string | null} name @returns {name is Scenario} */
export function isScenario(name) {
  return name !== null && Object.hasOwn(scenarios, name);
}

/** @param {string} path @returns {Route} */
export function routeFor(path) {
  return routes.find(route => route === path) ?? '/dashboard';
}

export const context = Object.freeze({ actorId: 'reviewer', installationId: 'preview' });

/** @param {CreateFakes} createFakes @param {Scenario} scenario */
export function startSession(createFakes, scenario) {
  const preview = createFakes({ scenario, context });
  if (!isClient(preview.client) || (preview.view !== null && !isView(preview.view)) ||
      counterKeys.some(key => preview.calls[key] !== 0)) {
    throw new Error('Invalid v1 preview');
  }
  return preview;
}

// The provider owns counts. Refresh the display even when the client rejects.
/** @param {import('../../contracts/client.mjs').Client} client @param {()=>void} refresh */
export function observeClient(client, refresh) {
  /** @template T @param {Promise<T>} call */
  const observe = call => call.finally(refresh);
  return /** @satisfies {typeof client} */ ({
    source: input => observe(client.source(input)),
    start: input => observe(client.start(input)),
    get: input => observe(client.get(input)),
    scan: input => observe(client.scan(input)),
    decide: input => observe(client.decide(input)),
    approve: input => observe(client.approve(input)),
    close: input => observe(client.close(input))
  });
}
