import { resultOf } from '../../contracts/client.mjs';
import { isScope } from '../../contracts/model.mjs';
import { oneOf, shape, text, where } from '../../contracts/schema.mjs';
import { validTargets } from './search.js';

// This read-only Setup action accepts no identity, JQL, cursor or existing selection.
const pageId = where(text, id => /^[\w-]+$/.test(id));
export const isSearch = where(shape({ scope: isScope }, { sourcePageId: pageId }),
  ({ scope, sourcePageId }) => validTargets(scope) && !scope.requestKeys.length &&
    !scope.pageIds.length && (!scope.spaceId || !!sourcePageId));

const status = oneOf('done', 'limit', 'partial');
const candidates = where(shape({ scope: isScope, requests: status, pages: status }),
  ({ scope }) => validTargets(scope) && scope.pageIds.every(pageId));
export const discoveryResult = resultOf(candidates);

/** @param {Search} query @param {Candidates} result */
export function matchesSearch({ scope, sourcePageId }, { scope: found }) {
  if (scope.projectKey !== found.projectKey || scope.from !== found.from || scope.to !== found.to) return false;
  if (!sourcePageId) return !found.spaceId && !found.pageIds.length;
  return !!found.spaceId && (!scope.spaceId || scope.spaceId === found.spaceId) && !found.pageIds.includes(sourcePageId);
}

/** @typedef {import('../../contracts/schema.mjs').Infer<typeof isSearch>} Search */
/** @typedef {import('../../contracts/schema.mjs').Infer<typeof candidates>} Candidates */
/** @typedef {import('../../contracts/schema.mjs').Infer<typeof status>} Status */
