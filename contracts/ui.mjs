import { methods } from './client.mjs';
import { ports } from './ports.mjs';

export const routes = Object.freeze(/** @type {const} */ ([
  '/dashboard', '/setup', '/review', '/actions', '/history', '/journey'
]));

/** @typedef {typeof routes[number]} Route */
/** @typedef {import('./client.mjs').Client} Client */
/** @typedef {import('./model.mjs').View} View */
/**
 * @template [Element=unknown]
 * @typedef {object} ViewProps
 * @property {Client} client
 * @property {View | null} view
 * @property {(next:View | null) => void} onChange
 * @property {string | null} selectedId
 * @property {(findingId:string | null) => void} onSelect
 * @property {(route:Route) => void} navigate
 * @property {string} ownerId
 * @property {'manual' | 'page'} sourceMode
 * @property {'manual' | 'open-only' | 'approved'} deliveryMode
 * @property {Partial<Record<'setup' | 'review' | 'actions' | 'history', (props:ViewProps<Element>) => Element>>} slots
 */

/** @typedef {import('./ports.mjs').PortName | `Client.${import('./client.mjs').Method}`} Counter */
/** @typedef {Record<Counter, number>} Counters */
export const counterKeys = Object.freeze(/** @type {Counter[]} */ ([
  ...methods.map(name => `Client.${name}`), ...Object.keys(ports)
]));

/** @param {Counter} key */
export function counterTestId(key) {
  return `calls-${key.replace('.', '-').toLowerCase()}`;
}

export const testIds = Object.freeze({
  scenario: 'preview-scenario', resume: 'dashboard-resume', start: 'setup-start',
  queue: 'review-queue', detail: 'review-detail', preview: 'actions-preview',
  approve: 'actions-approve', cancel: 'actions-cancel', scan: 'history-scan',
  close: 'history-close', gaps: 'history-gaps'
});

/** @typedef {'empty'|'review'|'paging'|'denied'|'stale'|'rate-limit'|'blocked'|'uncertain'|'manual'|'verified'} Scenario */
/**
 * @typedef {object} Preview
 * @property {Client} client
 * @property {View | null} view
 * @property {import('./ports.mjs').Services} services
 * @property {import('./ports.mjs').Writer} writer
 * @property {import('./ports.mjs').Scanner} scanner
 * @property {import('./ports.mjs').Sender} sender
 * @property {Counters} calls
 * @property {(at:string)=>void} setTime
 * @property {()=>void} reset
 */
/** @typedef {(options:{scenario:Scenario, context:import('./ports.mjs').Context})=>Preview} CreateFakes */
