// Synthetic, normalized inputs only. Never bind these records to a live transport.
/** @typedef {import('../contracts/model.mjs').Evidence} Evidence */
/** @typedef {import('../contracts/model.mjs').Scope} Scope */

export const epoch = '2026-12-21T00:00:00Z';
export const copyFixedAt = '2026-12-22T00:00:00Z';
export const retryAt = '2026-12-21T00:00:30Z';
export const keys = Object.freeze({
  A: 'DEMO-1', B: 'DEMO-2', C: 'DEMO-3', E: 'DEMO-5', F: 'DEMO-6',
  H: 'DEMO-8', I: 'DEMO-9', J: 'DEMO-10', X: 'DEMO-11'
});

/** @returns {import('../contracts/model.mjs').Source & {mode:'page'}} */
export function source() {
  return {
    mode: 'page', pageId: 'S', oldVersion: 1, currentVersion: 2,
    oldText: 'Disable automatic sync and refresh manually every 24 hours.',
    replacement: 'Keep automatic sync enabled and run Sync Check.',
    affectedVersion: '4.2', variants: ['Turn off auto-sync and refresh daily.']
  };
}

/** @param {(keyof typeof keys | 'D')[]} aliases @returns {Scope} */
export function scope(aliases = ['A', 'B', 'D']) {
  return {
    projectKey: 'DEMO', spaceId: 'space',
    requestKeys: aliases.flatMap(alias => alias === 'D' ? [] : [keys[alias]]),
    pageIds: aliases.includes('D') ? ['D'] : [],
    from: '2026-12-01T00:00:00Z', to: '2026-12-20T00:00:00Z'
  };
}

/**
 * Drop non-public text at the boundary, including the synthetic canary.
 * @param {string} targetId @param {string} evidenceId @param {string} body
 * @param {Evidence['authorRole']} authorRole @param {string} at
 * @param {'public'|'internal'|'unknown'} visibility @returns {Evidence}
 */
export function comment(targetId, evidenceId, body, authorRole = 'agent',
  at = '2026-12-02T01:00:00Z', visibility = 'public') {
  return {
    targetId, evidenceId, kind: 'comment', authorRole, at,
    permalink: `https://example.invalid/request/${targetId}#${evidenceId}`,
    ...(visibility === 'public' ? { visibility, excerpt: body } : { visibility })
  };
}

/** @returns {Map<string, Evidence[][]>} Each inner array is one comment page. */
export function threads() {
  const { oldText, replacement, variants } = source();
  /** @param {string} key */
  const note = key => comment(key, key + '-note', 'PRIVATE-CANARY', 'agent', undefined, 'internal');
  return new Map([
    [keys.A, [[comment(keys.A, 'c1', oldText), note(keys.A)]]],
    [keys.B, [[comment(keys.B, 'b1', 'Do not disable automatic sync.')]]],
    [keys.C, [[comment(keys.C, 'c3', 'Should I disable sync?', 'customer')]]],
    [keys.E, [[comment(keys.E, 'e1', oldText)],
      [comment(keys.E, 'e2', replacement, 'agent', '2026-12-20T02:00:00Z')]]],
    [keys.F, [[comment(keys.F, 'f1', variants[0])]]],
    [keys.H, [[comment(keys.H, 'h1', 'My records are missing.', 'customer')]]],
    [keys.I, [[note(keys.I)]]],
    [keys.J, [[comment(keys.J, 'j1', oldText), note(keys.J)]]],
    [keys.X, [[comment(keys.X, 'x1', oldText, 'unknown')]]]
  ]);
}

/** @param {string} pageId @param {string} now @param {number} [version] */
export function page(pageId, now, version) {
  if (pageId !== 'S' && pageId !== 'D') return null;
  const latest = pageId === 'S' || Date.parse(now) >= Date.parse(copyFixedAt) ? 2 : 1;
  const n = version ?? latest;
  if (n < 1 || n > latest) return null;
  return {
    pageId, version: n, text: n === 1 ? source().oldText : source().replacement,
    at: n === 1 ? '2026-12-03T01:00:00Z' : pageId === 'S' ? '2026-12-20T00:00:00Z' : copyFixedAt,
    permalink: `https://example.invalid/page/${pageId}/${n}`
  };
}

/** @param {NonNullable<ReturnType<typeof page>>} data @returns {Evidence} */
export function pageEvidence({ pageId, version, text, at, permalink }) {
  return { targetId: pageId, evidenceId: pageId + '-' + version, kind: 'page',
    visibility: 'space', authorRole: 'unknown', excerpt: text, version, at, permalink };
}
