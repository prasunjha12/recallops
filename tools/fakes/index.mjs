import { counterKeys } from '../../contracts/ui.mjs';
import { utc } from '../../contracts/schema.mjs';
import { ports } from '../../contracts/ports.mjs';
import { correctionText, isView } from '../../contracts/model.mjs';
import { comment, copyFixedAt, epoch, keys, source, threads } from '../../fixtures/v1.mjs';
import { boundary } from './boundary.mjs';
import { ledger } from './store.mjs';
import { adapters } from './services.mjs';
import { preview, record } from './views.mjs';
import { workflow } from './workflow.mjs';

/** @typedef {import('../../contracts/ui.mjs').CreateFakes} CreateFakes */
/** @typedef {import('../../contracts/ui.mjs').Counters} Counters */
/** @typedef {Parameters<CreateFakes>[0]} Options */

/** @param {Options} options */
function session({ context, scenario }) {
  const calls = /** @type {Counters} */ (Object.fromEntries(counterKeys.map(k => [k, 0])));
  const history = threads();
  let time = scenario === 'verified' ? copyFixedAt : epoch;
  const now = () => time;
  const guard = boundary(context, scenario, calls, now);
  const initial = preview(scenario === 'denied' ? 'review' : scenario, context.actorId, history);
  if (initial && !isView(initial)) throw new Error('Invalid synthetic preview');
  const db = ledger(structuredClone(initial), guard.port);
  const stored = db.latest();
  if (stored && scenario === 'stale') {
    stored.recall.revision++;
    record(stored, time, 'scan', 'newer-revision');
  }
  if (scenario === 'verified') {
    history.get(keys.A)?.push([comment(keys.A, 'posted-seed', correctionText(source()), 'agent', epoch)]);
  }
  const { services, writer } = adapters({ port: guard.port, db, history, calls, scenario, now });
  const commands = workflow({ context, scenario, guard, db, services, writer, now });
  return {
    ...commands, services, writer, calls,
    get view() {
      if (!guard.allowed(context)) return null;
      const stale = scenario === 'stale' && calls['Client.get'] === 0 && db.latest() === stored;
      return structuredClone(stale ? initial : db.latest() ?? null);
    },
    /** @param {string} at */
    setTime(at) {
      if (!utc(at)) throw new RangeError('Expected UTC time');
      time = at;
    }
  };
}

/** Keep injected method references usable across reset. In-flight work retains its old session.
 * @template {Record<string, Function>} T @param {()=>T} get @returns {T} */
function forward(get) {
  const facade = { ...get() };
  for (const key of Object.keys(facade)) {
    Object.defineProperty(facade, key, { value: (/** @type {unknown} */ args) => get()[key](args) });
  }
  return facade;
}

/** @type {CreateFakes} */
export const createFakes = options => {
  if (!ports['Auth.canReview'].input({ context: options.context })) throw new TypeError('Invalid context');
  const seed = structuredClone(options);
  let current = session(seed);
  const calls = { ...current.calls };
  for (const key of counterKeys) {
    Object.defineProperty(calls, key, { get: () => current.calls[key] });
  }
  return {
    client: forward(() => current.client),
    services: {
      auth: forward(() => current.services.auth), reader: forward(() => current.services.reader),
      matcher: forward(() => current.services.matcher), store: forward(() => current.services.store)
    },
    writer: forward(() => current.writer),
    sender: forward(() => current.sender),
    scanner: forward(() => current.scanner),
    get view() { return current.view; },
    calls,
    setTime(at) { current.setTime(at); },
    reset() { current = session(seed); }
  };
};
