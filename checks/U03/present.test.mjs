import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakes } from '../../tools/fakes/index.mjs';
import { scope, source } from '../../fixtures/v1.mjs';
import {
  applyFilter, evidenceMeta, evidenceRole, filterCounts, findingReason, isActionable, isUrgent, ordered,
  reasonText, selected, sourceMeta, targetName, timeText, visibleExcerpt
} from '../../src/frontend/review/present.mjs';

const context = { installationId: 'u03-unit', actorId: 'reviewer' };

async function scanned(aliases) {
  const p = createFakes({ scenario: 'empty', context });
  const started = await p.client.start({ clientId: 'u03', source: source(), scope: scope(aliases) });
  assert.equal(started.ok, true);
  const { id, revision } = started.data.recall;
  const result = await p.client.scan({ recallId: id, revision, runId: 'u03' });
  assert.equal(result.ok, true);
  return { view: result.data, calls: p.calls };
}

test('U03 presentation: A actionable, B/I excluded, E resolved with two roles, H urgent first', async () => {
  const { view } = await scanned(['A', 'B', 'E', 'I', 'H']);
  const by = id => view.findings.find(f => f.id === id);
  assert.equal(isActionable(by('A')), true);
  assert.equal(isActionable(by('B')), false);
  assert.equal(isActionable(by('I')), false);
  assert.equal(isUrgent(by('H')), true);
  assert.equal(isUrgent(by('A')), false);
  assert.equal(ordered(view.findings)[0].id, 'H');
  assert.deepEqual(filterCounts(view.findings), { all: 5, review: 2, excluded: 2, resolved: 1 });
  assert.deepEqual(applyFilter(view.findings, 'excluded').map(f => f.id).sort(), ['B', 'I']);
  const e = by('E');
  assert.equal(e.evidenceIds.length, 2);
  assert.equal(evidenceRole(e, 0), 'Original advice');
  assert.equal(evidenceRole(e, 1), 'Later correction');
  assert.equal(selected(view, 'missing'), null);
  assert.equal(selected(view, null), null);
  assert.equal(selected(view, 'E')?.id, 'E');
});

test('U03 presentation: internal and unknown bodies never surface, even if an excerpt is present', async () => {
  const { view } = await scanned(['A', 'I']);
  const note = view.evidence.find(item => item.visibility === 'internal');
  assert.ok(note);
  assert.equal(visibleExcerpt(note), null);
  assert.equal(visibleExcerpt({ ...note, excerpt: 'PRIVATE-CANARY' }), null);
  assert.equal(visibleExcerpt({ ...note, visibility: 'unknown', excerpt: 'PRIVATE-CANARY' }), null);
  const advice = view.evidence.find(item => item.visibility === 'public');
  assert.equal(visibleExcerpt(advice), source().oldText);
  assert.equal(JSON.stringify(view).includes('PRIVATE-CANARY'), false);
  assert.equal(evidenceMeta(note).includes('Internal note'), true);
});

test('U03 presentation: text helpers are deterministic and safe for unknown codes', () => {
  assert.equal(timeText('2026-12-02T01:00:00Z'), '2026-12-02 01:00 UTC');
  assert.equal(timeText('not-a-date'), 'not-a-date');
  assert.match(reasonText('negated'), /warned against/);
  // A verified copy keeps its original reason code. The text must not still ask someone to fix it.
  assert.match(findingReason({ state: 'assigned', reason: 'old-version' }), /still repeats/);
  assert.match(findingReason({ state: 'verified', reason: 'old-version' }), /updated, and a reviewer verified/);
  assert.equal(reasonText('<b>x</b>'), 'Reason code: <b>x</b>');
  assert.match(sourceMeta(source()), /version 1 withdrawn · version 2 current · affects 4\.2/);
  const manual = { mode: 'manual', oldText: 'a', replacement: 'b', affectedVersion: '4.2', variants: [] };
  assert.equal(sourceMeta(manual), 'Reviewer-attested source · affects 4.2');
});

test('a finding is named by its request key or page, never by its ID', () => {
  assert.equal(targetName({ targetId: 'DEMO-1', label: 'recommendation' }), 'DEMO-1');
  assert.equal(targetName({ targetId: '3113240', label: 'copy' }), 'Page 3113240');
});
