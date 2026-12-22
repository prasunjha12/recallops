import { createConfluence } from '../../src/confluence/index.js';
import { createJsm } from '../../src/jsm/index.js';
import { keys, scope, source } from '../../fixtures/v1.mjs';
import { correctionText } from '../../contracts/model.mjs';

export const context = { actorId: 'reviewer', installationId: 'b06-local' };
export const modes = { authorMode: 'self', sourceMode: 'page', deliveryMode: 'manual' };
export const canary = 'PRIVATE-CANARY';
export const pin = source();
export const windowScope = scope();
export const outgoing = correctionText(pin);
export const late = '2026-12-20T08:00:00Z';
export const observedAt = '2026-12-02T07:00:00Z';

// Raw, synthetic platform inputs only. No shared classifier expectations or pre-normalized evidence.
export function post(id, body, { actor = context.actorId, visible = true, at = observedAt } = {}) {
  return { id, body, public: visible, author: { accountId: actor }, created: { iso8601: at } };
}

export const advice = () => post('first', pin.oldText);
export const warning = () => post('warning', 'Do not disable automatic sync.');
export const note = () => post('private', canary, { visible: false });
export const reply = () => post('sent', outgoing, { at: late });

/** One record per page forces the reader to use the correct offset and fetch the final page. */
export async function history(requestKey, comments, { lastStatus = 200, status = 'DONE' } = {}) {
  const path = '/rest/servicedeskapi/request/' + requestKey;
  const jsm = async request => {
    if (request.method !== 'GET' || request.context.actorId !== context.actorId) throw new Error('Unexpected request');
    if (request.path === path) return { status: 200, body: {
      _links: { agent: 'https://example.invalid/' + requestKey },
      reporter: { accountId: 'customer' }, currentStatus: { statusCategory: status }
    } };
    const { start, internal, public: visible } = request.query;
    if (request.path !== path + '/comment' || internal !== 'true' || visible !== 'true') throw new Error('Bad page');
    const index = Number(start);
    const isLastPage = index + 1 >= comments.length;
    return { status: isLastPage ? lastStatus : 200,
      body: { isLastPage, values: comments.slice(index, index + 1) } };
  };
  return createJsm({ jsm, ...modes }).thread({
    context, requestKey, scope: { ...windowScope, requestKeys: [requestKey] }
  });
}

export function documents({ status = 200, version = 1, body = pin.oldText, current = 2 } = {}) {
  const wiki = async request => {
    if (request.method !== 'GET' || request.query['body-format'] !== 'storage') throw new Error('Bad read');
    const id = request.path.split('/').at(-1);
    const prior = request.query.version === '1';
    const number = id === 'S' ? (prior ? 1 : current) : version;
    const text = id === 'S' ? (prior ? pin.oldText : pin.replacement) : body;
    return { status: id === 'D' ? status : 200, body: {
      id, status: prior ? 'historical' : 'current',
      version: { number, createdAt: number === 1 ? observedAt : late },
      body: { storage: { representation: 'storage', value: '<p>' + text + '</p>' } },
      _links: { base: 'https://example.invalid/wiki', webui: '/pages/' + id }
    } };
  };
  return { reader: createConfluence({ wiki }), source: pin, scope: windowScope, context };
}

export async function snapshots() {
  const read = async sent => Promise.all([
    history(keys.A, [advice(), note(), ...(sent ? [reply()] : [])]),
    history(keys.B, [warning()])
  ]);
  return {
    requestKeys: [keys.A, keys.B],
    expected: { requestKey: keys.A, evidenceId: keys.A + ':sent', replacement: pin.replacement },
    before: await read(false), after: await read(true), rescans: [await read(true), await read(true)]
  };
}
