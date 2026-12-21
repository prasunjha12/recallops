import { inputs, resultOf } from './client.mjs';
import { isClassification, isEvidence, isPermalink, isScope, isSource, isView } from './model.mjs';
import { count, list, oneOf, positive, shape, text, union, utc, where } from './schema.mjs';

// Server-only arguments. Never spread browser payloads into context.
const context = shape({ installationId: text, actorId: text });
const access = { context, scope: isScope };
const read = { ...access, requestKey: text };
const page = { context, pageId: text };
const history = list(isEvidence);
const nullableView = union(isView, oneOf(null));
const lookup = union(inputs.get, shape({ clientId: text }));
const discovery = shape({ ...access }, { cursor: text });
/** @param {number} limit */
function candidates(limit) {
  return where(shape({ ids: list(text), complete: oneOf(true, false) }, { nextCursor: text }),
    page => page.ids.length <= limit && new Set(page.ids).size === page.ids.length &&
      !(page.complete && page.nextCursor));
}

/**
 * @template O
 * @template {import('./client.mjs').Code} E
 * @typedef {{ok:true, data:O} | {ok:false, error:{code:E, retryAfter?:number}}} PortResult
 */

/**
 * @template I, O
 * @template {import('./client.mjs').Code} E
 * @param {import('./schema.mjs').Guard<I>} input
 * @param {import('./schema.mjs').Guard<O>} output
 * @param {E[]} errors
 */
function port(input, output, errors) {
  const result = /** @type {import('./schema.mjs').Guard<PortResult<O,E>>} */ (
    where(resultOf(output), value => value.ok || errors.some(code => code === value.error.code))
  );
  return Object.freeze({ input, result, errors: Object.freeze(errors) });
}

const readErrors = /** @type {const} */ (['INVALID', 'DENIED', 'PARTIAL', 'BLOCKED', 'RETRY']);
const workflowErrors = /** @type {const} */ ([...readErrors, 'STALE', 'BUSY', 'UNCERTAIN']);
export const ports = Object.freeze({
  'Reader.thread': port(shape(read), where(shape({
    requestKey: text, status: oneOf('open', 'closed', 'unknown'), evidence: history,
    complete: oneOf(true, false)
  }), thread => thread.evidence.every(item =>
    item.kind === 'comment' && item.targetId === thread.requestKey)), [...readErrors]),
  'Reader.page': port(shape(page, { version: positive }), shape({
    pageId: text, version: positive, at: utc, text, permalink: isPermalink
  }), [...readErrors]),
  'Reader.requests': port(discovery, candidates(10), [...readErrors]),
  'Reader.pages': port(discovery, candidates(5), [...readErrors]),
  'Writer.publicReply': port(shape({ context, requestKey: text, replacement: text, claimId: text }),
    shape({ public: oneOf(true), commentId: text }), ['INVALID', 'DENIED', 'BLOCKED', 'UNCERTAIN', 'RETRY']),
  'Store.load': port(shape({ context, lookup }), nullableView, ['INVALID', 'DENIED', 'RETRY']),
  'Store.commit': port(where(shape({ context, expectedRevision: count, view: isView }, {
    clientId: text, runId: text, cursor: text, claimId: text
  }), args => args.view.recall.revision === args.expectedRevision + 1 &&
    (args.expectedRevision > 0 || !!args.clientId)), isView,
    ['INVALID', 'DENIED', 'STALE', 'BUSY', 'RETRY', 'UNCERTAIN']),
  'Store.claim': port(shape({
    context, withdrawalId: text, requestKey: text, recallId: text, findingId: text, revision: positive
  }), shape({ claimId: text }), ['INVALID', 'DENIED', 'STALE', 'BUSY', 'UNCERTAIN', 'RETRY']),
  'Auth.canReview': port(shape({ context }, { scope: isScope, ownerId: text, targetId: text }),
    oneOf(true), ['INVALID', 'DENIED', 'RETRY']),
  'Matcher.classify': port(shape({ source: isSource, scope: isScope, targetId: text, evidence: history }),
    isClassification, ['INVALID', 'PARTIAL']),
  'Scanner.step': port(shape({ context, view: isView, command: inputs.scan }),
    isView, [...readErrors, 'STALE', 'BUSY']),
  'Sender.approve': port(shape({ context, view: isView, command: inputs.approve }),
    isView, [...workflowErrors])
});

/** @typedef {import('./schema.mjs').Infer<typeof context>} Context */
/** @typedef {keyof typeof ports} PortName */
/** @template {PortName} K @typedef {import('./schema.mjs').Infer<typeof ports[K]['input']>} Args */
/** @template {PortName} K @typedef {typeof ports[K]['errors'][number]} PortError */
/** @template {PortName} K @typedef {import('./schema.mjs').Infer<typeof ports[K]['result']>} Reply */
/** @template {PortName} K @typedef {(args: Args<K>) => Promise<Reply<K>>} Call */
/** @typedef {{thread: Call<'Reader.thread'>, page: Call<'Reader.page'>, requests?: Call<'Reader.requests'>, pages?: Call<'Reader.pages'>}} Reader */
/** @typedef {{publicReply: Call<'Writer.publicReply'>}} Writer */
/** @typedef {{load: Call<'Store.load'>, commit: Call<'Store.commit'>, claim: Call<'Store.claim'>}} Store */
/** @typedef {{canReview: Call<'Auth.canReview'>}} Auth */
/** @typedef {{classify: (args: Args<'Matcher.classify'>) => Reply<'Matcher.classify'>}} Matcher */
/** @typedef {{step: Call<'Scanner.step'>}} Scanner */
/** @typedef {{approve: Call<'Sender.approve'>}} Sender */
/** @typedef {{reader: Reader, store: Store, auth: Auth, matcher: Matcher}} Services */
/** @typedef {{[K in import('./client.mjs').Method]: (args:{context:Context, command:import('./client.mjs').Input<K>}) => Promise<import('./client.mjs').Output<K>>}} Operations */

// Cross-ticket construction boundaries. Transport bodies stay unknown until
// the corresponding adapter validates them. No raw responses enter a View.
/** @typedef {{status:number, body:unknown, retryAfter?:number}} Response */
/** @typedef {(args:{context:Context, method:'GET'|'POST', path:string, query?:Record<string,string>, body?:unknown}) => Promise<Response>} Transport */
/** @typedef {{get:(key:string)=>Promise<unknown>, create:(key:string,value:unknown)=>Promise<boolean>}} Storage */
/** @typedef {{jsm:Transport, wiki:Transport}} Transports */
/** @typedef {{deliveryMode:import('./ui.mjs').ViewProps['deliveryMode'], authorMode:'verified'|'self', sourceMode:import('./ui.mjs').ViewProps['sourceMode']}} Modes */
/** @typedef {{now:()=>string, newId:()=>string}} Runtime */
/** @typedef {{[K in import('./client.mjs').Method]: (args:{context:Context, payload:unknown}) => Promise<import('./client.mjs').Output<K>>}} Handlers */
/**
 * @typedef {object} Factories
 * @property {(deps:Transports & Modes) => Auth} createAuth
 * @property {(deps:{auth:Auth, operations:Operations}) => Handlers} createHandlers
 * @property {(deps:{storage:Storage} & Runtime) => Store} createStore
 * @property {(deps:Services & Runtime & Modes) => Scanner} createScanner
 * @property {(deps:Services & Runtime & Modes & {scanner:Scanner, sender:Sender}) => Operations} createOperations
 * @property {(deps:{jsm:Transport} & Modes) => Pick<Reader,'thread'> & Writer} createJsm
 * @property {(deps:{wiki:Transport}) => Pick<Reader,'page'>} createConfluence
 * @property {Matcher['classify']} classify
 * @property {(deps:Services & Runtime & Modes & {writer:Writer}) => Sender} createSender
 * @property {(deps:Transports) => Required<Pick<Reader,'requests'|'pages'>>} createDiscovery
 */
