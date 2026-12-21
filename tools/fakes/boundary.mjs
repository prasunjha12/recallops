import { inputs, results } from '../../contracts/client.mjs';
import { ports } from '../../contracts/ports.mjs';
import { epoch, retryAt } from '../../fixtures/v1.mjs';

/** @typedef {import('../../contracts/ports.mjs').Context} Context */
/** @typedef {import('../../contracts/ui.mjs').Counters} Counters */
/** @template T @param {T} data @returns {{ok:true,data:T}} */
export const ok = data => ({ ok: true, data });
/** @template {import('../../contracts/client.mjs').Code} C
 * @param {C} code @returns {{ok:false,error:{code:C}}} */
export const fail = code => ({ ok: false, error: { code } });

/** @param {Context} context @param {import('../../contracts/ui.mjs').Scenario} scenario
 * @param {Counters} calls @param {()=>string} now */
export function boundary(context, scenario, calls, now) {
  /** @param {Context} other */
  const allowed = other => (scenario !== 'denied' || Date.parse(now()) < Date.parse(epoch)) &&
    other.actorId === context.actorId &&
    other.installationId === context.installationId;
  const delay = () => scenario === 'rate-limit'
    ? Math.max(0, Math.ceil((Date.parse(retryAt) - Date.parse(now())) / 1000)) : 0;

  // Validate before copying so extra fields cannot be silently stripped.
  /** @template {import('../../contracts/ports.mjs').PortName} K
   * @param {K} key
   * @param {(a:import('../../contracts/ports.mjs').Args<K>)=>unknown} run
   * @returns {import('../../contracts/ports.mjs').Call<K>} */
  function port(key, run) {
    return async args => {
      calls[key]++;
      const schema = ports[key];
      let response;
      if (!schema.input(args)) response = fail('INVALID');
      else if ('context' in args && !allowed(args.context)) response = fail('DENIED');
      else if (delay() && key.startsWith('Reader.')) {
        response = { ok: false, error: { code: 'RETRY', retryAfter: delay() } };
      } else response = await run(structuredClone(args));
      if (!schema.result(response)) throw new Error('Invalid synthetic reply for ' + key);
      return /** @type {import('../../contracts/ports.mjs').Reply<K>} */ (structuredClone(response));
    };
  }

  /** @template {import('../../contracts/client.mjs').Method} K
   * @param {K} key
   * @param {(a:import('../../contracts/client.mjs').Input<K>)=>unknown} run
   * @returns {import('../../contracts/client.mjs').Client[K]} */
  function method(key, run) {
    /** @param {import('../../contracts/client.mjs').Input<K>} args */
    const invoke = async args => {
      calls[`Client.${key}`]++;
      const response = !inputs[key](args) ? fail('INVALID') :
        !allowed(context) ? fail('DENIED') : await run(structuredClone(args));
      if (!results[key](response)) throw new Error('Invalid synthetic reply for Client.' + key);
      return structuredClone(response);
    };
    return /** @type {import('../../contracts/client.mjs').Client[K]} */ (invoke);
  }
  return { port, method, allowed };
}
