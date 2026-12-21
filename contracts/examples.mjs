// Independent wire examples, never imported by the production app.
import { correctionText, tally } from './model.mjs';

/** @type {import('./model.mjs').Source} */
const source = {
  mode: 'page', pageId: 'S', oldVersion: 1, currentVersion: 2,
  oldText: 'Disable automatic sync and refresh manually every 24 hours.',
  replacement: 'Keep automatic sync enabled and run Sync Check.',
  affectedVersion: '4.2', variants: ['Turn off auto-sync and refresh daily.']
};
const scope = {
  projectKey: 'DEMO', requestKeys: ['DEMO-1'], spaceId: 'space', pageIds: ['D'],
  from: '2026-12-01T00:00:00Z', to: '2026-12-20T00:00:00Z'
};
const version = { recallId: 'recall-1', revision: 2 };
/** @type {{[K in import('./client.mjs').Method]: import('./client.mjs').Input<K>}} */
export const examples = {
  source: { pageId: 'S', oldVersion: 1 },
  start: { clientId: 'start-1', source, scope },
  get: { latest: true },
  scan: { ...version, runId: 'run-2' },
  decide: { ...version, findingId: 'D', evidenceRevision: 1, action: 'assign',
    reason: 'copy-outdated', assignee: 'editor' },
  approve: { ...version, findingId: 'A', evidenceRevision: 1, draftId: 'draft-1' },
  close: version
};

/** @type {import('./model.mjs').Finding[]} */
const findings = [
  { id: 'A', targetId: 'DEMO-1', evidenceIds: ['c1'], evidenceRevision: 1,
    label: 'recommendation', reason: 'public-advice', state: 'ready',
    draft: correctionText(source), draftId: 'draft-1' },
  { id: 'D', targetId: 'D', evidenceIds: ['p1'], evidenceRevision: 1,
    label: 'copy', reason: 'old-version', state: 'pending' }
];

/** @type {import('./model.mjs').View} */
export const review = {
  recall: { id: version.recallId, ownerId: 'reviewer', revision: version.revision,
    source, scope, phase: 'open', coverage: 'complete', gaps: [] },
  findings, counts: tally(findings),
  evidence: [
    { targetId: 'DEMO-1', evidenceId: 'c1', kind: 'comment', authorRole: 'agent',
      visibility: 'public', at: '2026-12-02T01:00:00Z', excerpt: source.oldText,
      permalink: 'https://example.invalid/request/1' },
    { targetId: 'D', evidenceId: 'p1', kind: 'page', authorRole: 'unknown',
      visibility: 'space', at: '2026-12-03T01:00:00Z', version: 1,
      permalink: 'https://example.invalid/page/D' }
  ],
  events: [{ id: 'event-1', ...version, actorId: 'reviewer', at: '2026-12-20T01:00:00Z',
    action: 'scan', reason: 'complete' }]
};
