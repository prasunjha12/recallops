import { correctionText } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { comment, keys, page, source } from '../../fixtures/v1.mjs';
import { fail, ok } from './boundary.mjs';
import { classify } from './views.mjs';

/** @typedef {import('../../contracts/model.mjs').Scope} Scope */

/** @param {Scope} scope @param {string} [targetId] */
export function member(scope, targetId) {
  return scope.projectKey === 'DEMO' && (!scope.spaceId || scope.spaceId === 'space') &&
    (!targetId || scope.requestKeys.includes(targetId) || scope.pageIds.includes(targetId));
}

/** @param {string[]} ids @param {string|undefined} cursor @param {string} kind */
function discover(ids, cursor, kind) {
  const index = cursor ? ids.findIndex((_, i) => i > 0 && cursor === kind + i) : 0;
  if (cursor && index < 0) return fail('INVALID');
  const complete = index + 2 >= ids.length;
  return ok({ ids: ids.slice(index, index + 2), complete, ...(!complete && { nextCursor: kind + (index + 2) }) });
}

/**
 * @param {object} deps
 * @param {ReturnType<typeof import('./boundary.mjs').boundary>['port']} deps.port
 * @param {ReturnType<typeof import('./store.mjs').ledger>} deps.db
 * @param {ReturnType<typeof import('../../fixtures/v1.mjs').threads>} deps.history
 * @param {import('../../contracts/ui.mjs').Counters} deps.calls
 * @param {import('../../contracts/ui.mjs').Scenario} deps.scenario
 * @param {()=>string} deps.now
 */
export function adapters({ port, db, history, calls, scenario, now }) {
  /** @type {import('../../contracts/ports.mjs').Auth} */
  const auth = {
    canReview: port('Auth.canReview', ({ context, scope, ownerId, targetId }) => {
      if ((ownerId && ownerId !== context.actorId) || (scope && !member(scope, targetId)) ||
          (targetId && !history.has(targetId) && !['S', 'D'].includes(targetId))) return fail('DENIED');
      return ok(true);
    })
  };
  /** @type {Required<import('../../contracts/ports.mjs').Reader>} */
  const reader = {
    thread: port('Reader.thread', ({ requestKey, scope }) => {
      if (!member(scope) || !scope.requestKeys.includes(requestKey)) return fail('DENIED');
      const pages = history.get(requestKey);
      if (!pages) return fail('PARTIAL');
      // F01 returns the complete thread in one call, even for paged inputs like E.
      return ok({ requestKey, status: requestKey === keys.J ? 'open' : 'closed',
        evidence: pages.flat(), complete: true });
    }),
    page: port('Reader.page', ({ pageId, version }) => {
      if (scenario === 'manual') return fail('BLOCKED');
      const result = page(pageId, now(), version);
      return result ? ok(result) : fail('PARTIAL');
    }),
    requests: port('Reader.requests', ({ scope, cursor }) => member(scope)
      ? discover(scope.requestKeys.length ? scope.requestKeys : [...history.keys()], cursor, 'requests-')
      : fail('DENIED')),
    pages: port('Reader.pages', ({ scope, cursor }) => {
      if (scenario === 'manual') return fail('BLOCKED');
      if (!member(scope)) return fail('DENIED');
      return discover(scope.pageIds.length ? scope.pageIds : ['D'], cursor, 'pages-');
    })
  };
  /** @type {import('../../contracts/ports.mjs').Matcher} */
  const matcher = {
    classify(args) {
      calls['Matcher.classify']++;
      const schema = ports['Matcher.classify'];
      if (!schema.input(args) || args.evidence.some(e => e.targetId !== args.targetId)) return fail('INVALID');
      if (!args.evidence.length) return fail('PARTIAL');
      // Pages can overlap. Never resolve conflicting records by arrival order.
      const unique = new Map();
      for (const item of args.evidence) {
        const prior = unique.get(item.evidenceId);
        if (prior && (Object.keys(prior).length !== Object.keys(item).length ||
            Object.entries(item).some(([key, value]) => prior[key] !== value))) return fail('PARTIAL');
        unique.set(item.evidenceId, item);
      }
      const result = ok(classify({ ...args, evidence: [...unique.values()] }));
      if (!schema.result(result)) throw new Error('Invalid synthetic classification');
      return result;
    }
  };
  /** @type {import('../../contracts/ports.mjs').Writer} */
  const writer = {
    publicReply: port('Writer.publicReply', ({ claimId, requestKey, replacement }) => {
      const claim = db.claimById(claimId);
      const pages = history.get(requestKey);
      if (!claim || claim.requestKey !== requestKey || !pages) return fail('DENIED');
      const view = db.current(claim.recallId);
      if (!view || view.recall.source.mode !== 'page' || replacement !== source().replacement ||
          replacement !== view.recall.source.replacement) return fail('DENIED');
      if (claim.used || view.recall.revision !== claim.revision || view.recall.phase !== 'open' ||
          view.recall.coverage !== 'complete' || scenario === 'manual' ||
          (scenario === 'blocked' && requestKey === keys.A) ||
          !view.findings.some(f => f.id === claim.findingId && f.targetId === requestKey && f.state === 'ready')) {
        return fail('BLOCKED');
      }
      const body = correctionText({ replacement });
      if (pages.flat().some(e => e.visibility === 'public' && e.authorRole === 'agent' &&
          (e.excerpt === body || e.excerpt === replacement))) return fail('BLOCKED');
      claim.used = true;
      const commentId = 'posted-' + requestKey;
      pages.push([comment(requestKey, commentId, body, 'agent', now())]);
      // The platform accepted the public reply before the acknowledgment was lost.
      return scenario === 'uncertain' ? fail('UNCERTAIN') : ok({ public: true, commentId });
    })
  };
  return { services: { reader, matcher, auth, store: db.store }, writer };
}
