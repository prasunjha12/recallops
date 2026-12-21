// Temporary shell inputs only. No transport, storage, scan or delivery behavior.
import { inputs } from '../../contracts/client.mjs';
import { review } from '../../contracts/examples.mjs';
import { counterKeys } from '../../contracts/ui.mjs';
import { tally } from '../../contracts/model.mjs';
import { utc } from '../../contracts/schema.mjs';

const startTime = '2026-12-20T01:00:00Z';

/** @type {import('../../contracts/ui.mjs').CreateFakes} */
export function createStub({ scenario, context }) {
  const calls = /** @type {import('../../contracts/ui.mjs').Counters} */ ({});
  const snapshot = () => {
    if (['empty', 'denied', 'manual'].includes(scenario)) return null;
    const view = structuredClone(review);
    view.recall.ownerId = context.actorId;
    if (scenario === 'paging') {
      view.recall.coverage = 'pending';
      view.nextCursor = 'next';
    }
    // Static variations of the two F01 examples, without simulating transitions.
    const [advice, copy] = view.findings;
    if (scenario === 'blocked' || scenario === 'uncertain') {
      advice.state = scenario;
      delete advice.draft;
      delete advice.draftId;
    }
    if (scenario === 'verified') {
      const page = view.evidence.find(item => item.kind === 'page');
      if (!page) throw new Error('Expected the v1 copy example');
      const evidenceId = 'p2';
      view.evidence.push({ ...page, evidenceId, version: 2, at: startTime });
      copy.evidenceIds.push(evidenceId);
      copy.evidenceRevision = 2;
      copy.state = 'verified';
      copy.reason = 'new-version';
    }
    view.counts = tally(view.findings);
    return view;
  };

  /** @param {import('../../contracts/ui.mjs').Counter} key */
  const unavailable = key => async () => {
    calls[key]++;
    return /** @type {const} */ ({ ok: false, error: { code: 'INVALID' } });
  };
  /** @param {import('../../contracts/client.mjs').Method} name */
  const blocked = name => async () => {
    calls[`Client.${name}`]++;
    const code = scenario === 'stale' ? 'STALE' : scenario === 'uncertain' ? 'UNCERTAIN' : 'BLOCKED';
    return /** @type {const} */ ({ ok: false, error: { code } });
  };
  /** @type {import('../../contracts/ui.mjs').Preview & { now: string }} */
  const stub = {
    now: startTime, view: null, calls,
    setTime(at) {
      if (!utc(at)) throw new Error('Expected UTC');
      stub.now = at;
    },
    reset() {
      stub.now = startTime;
      stub.view = snapshot();
      for (const key of counterKeys) calls[key] = 0;
    },
    client: {
      async get(input) {
        calls['Client.get']++;
        if (!inputs.get(input)) return { ok: false, error: { code: 'INVALID' } };
        if (scenario === 'denied' || ('recallId' in input && input.recallId !== stub.view?.recall.id)) {
          return { ok: false, error: { code: 'DENIED' } };
        }
        if (scenario === 'rate-limit') return { ok: false, error: { code: 'RETRY', retryAfter: 30 } };
        return { ok: true, data: structuredClone(stub.view) };
      },
      source: blocked('source'), start: blocked('start'), scan: blocked('scan'),
      decide: blocked('decide'), approve: blocked('approve'), close: blocked('close')
    },
    services: {
      reader: {
        thread: unavailable('Reader.thread'), page: unavailable('Reader.page'),
        requests: unavailable('Reader.requests'), pages: unavailable('Reader.pages')
      },
      store: {
        load: unavailable('Store.load'), commit: unavailable('Store.commit'), claim: unavailable('Store.claim')
      },
      auth: { canReview: unavailable('Auth.canReview') },
      matcher: {
        classify() {
          calls['Matcher.classify']++;
          return { ok: false, error: { code: 'INVALID' } };
        }
      }
    },
    writer: { publicReply: unavailable('Writer.publicReply') },
    scanner: { step: unavailable('Scanner.step') },
    sender: { approve: unavailable('Sender.approve') }
  };
  stub.reset();
  return stub;
}
