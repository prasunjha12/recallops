import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { classify } from '../../src/intelligence/index.js';
import { ports } from '../../contracts/ports.mjs';
import { correctionText, isView } from '../../contracts/model.mjs';
import { comment, keys, page, pageEvidence, scope, source, threads } from '../../fixtures/v1.mjs';
import { classify as reference, merge, start } from '../../tools/fakes/views.mjs';
import { days, matrix, thread } from './cases.js';

// B03 · synthetic normalized evidence only. No tenant, network or model calls.
const { oldText, replacement, variants: [variant] } = source();
const port = ports['Matcher.classify'];
const levels = /** @type {const} */ (['log', 'info', 'warn', 'error', 'debug']);
const run = (evidence, overrides = {}) =>
  classify({ source: source(), scope: scope(), targetId: evidence[0]?.targetId ?? 'DEMO-1', evidence, ...overrides });
const label = evidence => {
  const result = run(evidence);
  return result.ok ? result.data.label : result.error.code;
};
const failed = code => ({ ok: false, error: { code } });
let assertions = 0;

beforeEach(() => { for (const level of levels) vi.spyOn(console, level).mockImplementation(() => {}); });
afterEach(() => {
  for (const level of levels) expect(console[level]).not.toHaveBeenCalled();
  assertions += expect.getState().assertionCalls;
  vi.restoreAllMocks();
});
afterAll(() => { process.stdout.write(`B03 · ${assertions} assertions · synthetic evidence only\n`); });

describe('labeled decision matrix', () => {
  test.each(matrix)('$id $name -> $label', ({ evidence, label, reason, ids }) => {
    const result = run(evidence);
    expect(result).toEqual({ ok: true, data: { label, reason, evidenceIds: ids } });
    expect(port.result(result)).toBe(true);
  });

  test('covers every v1 label and every required alias', () => {
    expect(new Set(matrix.map(row => row.label)).size).toBe(10);
    expect(matrix.map(row => row.id)).toEqual(expect.arrayContaining(['A', 'B', 'C', 'E', 'F', 'H', 'I']));
  });
});

describe('draft eligibility', () => {
  // An independent, deliberately simple statement of the rule. It shares no code with the classifier.
  const plain = text => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(hi|please|thanks)\b/g, ' ').trim().replace(/ +/g, ' ');
  const eligible = item => item.kind === 'comment' && item.visibility === 'public' && item.authorRole === 'agent' &&
    item.at >= scope().from && item.at < scope().to && !item.excerpt.includes('?') && plain(item.excerpt) === plain(oldText);
  const texts = [oldText, `Hi, please ${oldText}`, variant, replacement, correctionText(source()), `Do not ${oldText.toLowerCase()}`,
    `${oldText.slice(0, -1)}?`, `Hi Sam, ${oldText}`, 'Please ignore my earlier advice.', 'Should I disable sync?', 'Yes.',
    'My records are missing.', 'Thanks!'];
  const lines = texts.flatMap(text => ['agent', 'customer', 'unknown'].map(role => [role, text, 'public']))
    .concat([['agent', replacement, 'internal'], ['agent', oldText, 'internal'], ['agent', oldText, 'unknown']]);

  test('every ordered pair of messages: a recommendation always cites one eligible comment and nothing conflicts', () => {
    let drafts = 0;
    const broken = [];
    for (const first of lines) for (const second of lines) for (const at of [days(3), days(21)]) {
      const evidence = thread([first[0], first[1], days(2), first[2]], [second[0], second[1], at, second[2]]);
      const result = run(evidence);
      if (!port.result(result)) broken.push(['shape', first, second]);
      if (!result.ok || result.data.label !== 'recommendation') continue;
      drafts++;
      const cited = evidence.filter(item => result.data.evidenceIds.includes(item.evidenceId));
      if (cited.length !== 1 || !eligible(cited[0])) broken.push(['ineligible', first, second]);
      const other = evidence.find(item => item !== cited[0]);
      const later = other.at > cited[0].at;
      if (other.visibility === 'public' && other.authorRole === 'agent' && !['Yes.', 'Thanks!', 'My records are missing.',
        'Should I disable sync?', `${oldText.slice(0, -1)}?`].includes(other.excerpt) && later) broken.push(['ignored', first, second]);
      if (later && other.authorRole === 'customer' && other.excerpt === 'My records are missing.') broken.push(['harm', first, second]);
    }
    expect(broken).toEqual([]);
    expect(lines.length ** 2 * 2).toBe(3528);
    expect(drafts).toBeGreaterThan(50);
  });

  test('no single ineligible message can enable a draft', () => {
    for (const [role, text, visibility] of lines) {
      const [item] = thread([role, text, days(2), visibility]);
      expect(label([item]) === 'recommendation', `${role}: ${text}`).toBe(eligible(item));
    }
  });
});

describe('ordering, duplicates and purity', () => {
  test('arrival order never changes a result', () => {
    for (const { evidence } of matrix) expect(run([...evidence].reverse())).toEqual(run(evidence));
    const [a, b, c] = matrix.find(row => row.name === 'repeated advice after correction').evidence;
    for (const order of [[a, c, b], [b, a, c], [b, c, a], [c, a, b]]) expect(run(order)).toEqual(run([a, b, c]));
  });

  test('overlapping pages collapse, and conflicting copies stay partial', () => {
    const [advice] = thread(['agent', oldText]);
    expect(run([advice, { ...advice }])).toEqual(run([advice]));
    expect(run([advice, { ...advice, authorRole: 'unknown' }])).toEqual(failed('PARTIAL'));
    expect(run([{ ...advice, excerpt: replacement }, advice])).toEqual(failed('PARTIAL'));
  });

  test('frozen input is accepted, unchanged and gives the same answer twice', () => {
    const freeze = value => { if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(freeze); return value; };
    const args = freeze({ source: source(), scope: scope(), targetId: keys.E, evidence: threads().get(keys.E).flat() });
    const before = JSON.stringify(args);
    expect(classify(args)).toEqual(classify(args));
    expect(JSON.stringify(args)).toBe(before);
  });
});

describe('refusals and privacy', () => {
  const [advice] = thread(['agent', oldText]);
  test('invalid, foreign and empty evidence is refused', () => {
    expect(run([])).toEqual(failed('PARTIAL'));
    expect(run([advice], { targetId: 'DEMO-2' })).toEqual(failed('INVALID'));
    expect(run([advice], { actor: 'admin' })).toEqual(failed('INVALID'));
    expect(run([{ ...advice, visibility: 'internal' }])).toEqual(failed('INVALID'));
    expect(run([{ ...advice, at: 'yesterday' }])).toEqual(failed('INVALID'));
    expect(run([advice], { source: { ...source(), replacement: oldText.toUpperCase() } })).toEqual(failed('INVALID'));
    expect(run([advice], { source: { ...source(), oldText: '...' } })).toEqual(failed('INVALID'));
  });

  test('a public comment without text needs review', () => {
    const { excerpt, ...bare } = advice;
    expect(excerpt).toBe(oldText);
    expect(run([bare])).toEqual({ ok: true, data: { label: 'ambiguous', reason: 'missing-text', evidenceIds: ['m1'] } });
  });

  test('results hold codes and IDs only, never message text', () => {
    for (const row of matrix) {
      const { data } = run(row.evidence);
      expect(Object.keys(data)).toEqual(['label', 'reason', 'evidenceIds']);
      expect(data.reason).toMatch(/^[a-z]+(?:-[a-z]+)*$/);
      expect(JSON.stringify(data)).not.toContain('PRIVATE-CANARY');
    }
  });

  test('markup and very long text are handled as plain words', () => {
    expect(label(thread(['agent', '<img src=x onerror=alert(1)>']))).toBe('unrelated');
    const began = performance.now();
    expect(label(thread(['agent', 'sync disable not '.repeat(3000)]))).toBe('ambiguous');
    expect(performance.now() - began).toBeLessThan(2000);
  });
});

describe('copied pages', () => {
  const copy = (version, excerpt, at) => ({ ...pageEvidence(page('D', '2026-12-21T00:00:00Z')), evidenceId: `D-${version}`, version, excerpt, at: at ?? days(version + 1) });
  test('stale text stays open, whenever that version was saved', () => {
    expect(label([copy(1, `Setup guide. ${oldText} Contact us for help.`)])).toBe('copy');
    expect(label([copy(1, oldText, '2026-10-01T00:00:00Z')])).toBe('copy');
    expect(label([copy(1, `${replacement} Older releases: ${oldText}`)])).toBe('copy');
    expect(label([copy(1, `${oldText.slice(0, -1)} is no longer recommended.`)])).toBe('ambiguous');
    expect(run([copy(1, oldText), copy(2, replacement)]).data).toEqual({ label: 'copy', reason: 'old-version', evidenceIds: ['D-1', 'D-2'] });
  });
  test('fixed, warning and unrelated pages are not copies', () => {
    expect(label([copy(2, replacement)])).toBe('unrelated');
    expect(label([copy(1, 'Do not disable automatic sync.')])).toBe('warning');
    expect(label([copy(1, 'Please switch off auto-sync.')])).toBe('ambiguous');
  });
});

describe('v1 compatibility', () => {
  test('matches the accepted reference matcher on every fixture alias', () => {
    const items = [...threads()].map(([targetId, pages]) => ({ targetId, evidence: pages.flat() }));
    items.push({ targetId: 'D', evidence: [pageEvidence(page('D', '2026-12-21T00:00:00Z'))] });
    for (const { targetId, evidence } of items) {
      const args = { source: source(), scope: scope(), targetId, evidence };
      expect(classify(args)).toEqual({ ok: true, data: reference(args) });
    }
    expect(items).toHaveLength(10);
  });

  test('merged findings form a valid view, and only recommendations carry a draft', () => {
    for (const row of matrix) {
      const view = start('recall-1', 'reviewer', source(), scope(), '2026-12-21T00:00:00Z');
      merge(view, row.evidence, run(row.evidence).data);
      view.counts = { ...view.counts, total: 1, ...{ pending: 0, excluded: 0, corrected: 0 } };
      const [finding] = view.findings;
      view.counts[['excluded', 'corrected'].includes(finding.state) ? finding.state : 'pending'] = 1;
      expect(isView(view), row.name).toBe(true);
      expect(Boolean(finding.draft)).toBe(row.label === 'recommendation');
    }
  });

  test('stays pure: imports contracts only and touches no clock, network, storage or console', () => {
    for (const file of ['index.js', 'language.js']) {
      const code = readFileSync(new URL(`../../src/intelligence/${file}`, import.meta.url), 'utf8');
      expect(code).not.toMatch(/Date\.now|new Date|Math\.random|fetch\(|console\.|process\.|@forge|fixtures|fakes/);
      expect([...code.matchAll(/from '([^']+)'/g)].every(([, from]) => /contracts\/|^\.\/language\.js$/.test(from))).toBe(true);
    }
  });

  test('works for another withdrawn instruction, not only the demo text', () => {
    const other = { mode: 'manual', oldText: 'Delete the cache folder.', replacement: 'Use the repair tool.', affectedVersion: '1.0', variants: ['Remove the cache directory.'] };
    const say = text => run([comment('DEMO-1', 'm1', text)], { source: other, scope: { ...scope(['A']), spaceId: undefined } });
    const manual = scope(['A']);
    delete manual.spaceId;
    const ask = text => run([comment('DEMO-1', 'm1', text)], { source: other, scope: manual }).data?.label;
    expect(say('Delete the cache folder.')).toEqual(failed('INVALID'));
    expect(['Delete the cache folder.', 'Remove the cache directory.', 'Never delete the cache folder.', 'Try deleting the cache folder.', 'Use the repair tool.'].map(ask))
      .toEqual(['recommendation', 'paraphrase', 'warning', 'ambiguous', 'unrelated']);
  });
});
