import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';
import { isEvidence } from '../../contracts/model.mjs';
import { ports } from '../../contracts/ports.mjs';
import { copyFixedAt, epoch, page, pageEvidence, scope, source } from '../../fixtures/v1.mjs';
import { createFakes } from '../../tools/fakes/index.mjs';
import { compile } from '../../tools/base/production.mjs';
import { createConfluence } from '../../src/confluence/index.js';
import { inspectPages, verifyCopy } from '../../src/confluence/review.js';

let assertions = 0;
afterEach(() => { assertions += expect.getState().assertionCalls; });
afterAll(() => console.log('B02 v1 ·', assertions, 'fixture assertions'));

const context = { installationId: 'installation-1', actorId: 'reviewer' };
const { oldText, replacement, variants } = source();
const args = { context, pageId: 'S' };
const previous = pageEvidence(page('D', epoch));
const failed = code => ({ ok: false, error: { code } });
const base = 'https://example.invalid/wiki';

// Adapt the shared F03 records into synthetic Confluence REST v2 responses.
// No platform imports, external calls or hidden fallback in the reader.
function raw(id = 'S', version = 2, markup) {
  const record = page(id, copyFixedAt, version);
  return {
    id, status: id === 'S' && version === 1 ? 'historical' : 'current',
    spaceId: 'space', version: { number: version, createdAt: record.at },
    body: { storage: { representation: 'storage', value: markup ?? '<p>' + record.text + '</p>' } },
    _links: { base, webui: '/spaces/space/pages/' + id }
  };
}

function setup({ current = raw(), historical = raw('S', 1), copy = raw('D', 1), copyError } = {}) {
  const wiki = vi.fn(async ({ path, query }) => {
    if (path === '/wiki/api/v2/pages/S') {
      return { status: 200, body: query.version === '1' ? historical : current };
    }
    if (path === '/wiki/api/v2/pages/D') return copyError ?? { status: 200, body: copy };
    return { status: 403, body: null };
  });
  const reader = createConfluence({ wiki });
  return { selection: { context, source: source(), scope: scope(), reader }, wiki, reader };
}

async function read(response, input = args) {
  const result = await createConfluence({ wiki: async () => response }).page(input);
  expect(ports['Reader.page'].result(result)).toBe(true);
  return result;
}

describe('v1 Reader.page', () => {
  test('S v1 and latest S v2 use exact GETs with trusted context and only normalized output', async () => {
    const { reader, wiki } = setup();
    expect(Object.keys(reader)).toEqual(['page']);
    const before = await reader.page({ ...args, version: 1 });
    const now = await reader.page(args);
    const get = { context, method: 'GET', path: '/wiki/api/v2/pages/S' };
    expect(wiki.mock.calls).toEqual([
      [{ ...get, query: { 'body-format': 'storage', version: '1' } }],
      [{ ...get, query: { 'body-format': 'storage' } }]
    ]);
    for (const [result, version, text] of [[before, 1, oldText], [now, 2, replacement]]) {
      expect(ports['Reader.page'].result(result)).toBe(true);
      expect(result).toEqual({ ok: true, data: {
        pageId: 'S', version, text, at: page('S', epoch, version).at,
        permalink: base + '/spaces/space/pages/S'
      } });
    }
  });

  test('an opaque ID stays in one encoded path segment', async () => {
    const id = 'd/1 ?#%';
    const wiki = vi.fn(async () => ({ status: 200, body: { ...raw(), id } }));
    const result = await createConfluence({ wiki }).page({ context, pageId: id });
    expect(wiki.mock.calls[0][0].path).toBe('/wiki/api/v2/pages/d%2F1%20%3F%23%25');
    expect(result.data.pageId).toBe(id);
  });

  test('invalid selection, identity and version fail before transport', async () => {
    const { reader, wiki } = setup();
    for (const input of [null, {}, { ...args, actorId: 'someone' }, { ...args, context: { ...context, role: 'admin' } },
      { ...args, pageId: ' ' }, { ...args, pageId: '..' }, { ...args, pageId: '\ud800' },
      ...[0, -1, 1.5, '1', undefined, Number.MAX_SAFE_INTEGER + 1].map(version => ({ ...args, version }))]) {
      expect(await reader.page(input)).toEqual(failed('INVALID'));
    }
    expect(wiki).not.toHaveBeenCalled();
  });

  test('normalize blocks, entities, NFC and split words without exposing attributes', async () => {
    const markup = '<h2>Cafe&#x301; &amp; sync</h2><p data-local-id="id">Dis<strong>able</strong>' +
      '&nbsp; automatic  sync<br />&lt;tip&gt; &#65; <a href="https://example.invalid/hidden">link</a></p>';
    const result = await read({ status: 200, body: raw('S', 2, markup) });
    expect(result.data.text).toBe('Café & sync\nDisable automatic sync <tip> A link');
    expect(JSON.stringify(result)).not.toContain('hidden');
  });

  test('unknown or incomplete markup cannot hide old instructions behind a readable replacement', async () => {
    for (const content of ['<ac:structured-macro/>', '<script>secret</script>', '<del>old</del>',
      '<p>unclosed', '<p><em>bad</p></em>', '&unknown;', '&#x110000;', '&#0;', 'un\u200bseen']) {
      const body = raw('S', 2, '<p>' + replacement + '</p>' + content);
      expect(await read({ status: 200, body })).toEqual(failed('PARTIAL'));
    }
  });

  test('reject wrong version, identity, incomplete fields, unpublished content and unsafe links', async () => {
    const valid = raw();
    for (const body of [undefined, {}, { ...valid, id: 'D' }, { ...valid, status: 'draft' },
      { ...valid, status: 'historical' }, { ...valid, version: { number: 2, createdAt: 'yesterday' } },
      { ...valid, version: { ...valid.version, number: 0 } }, { ...valid, body: { view: { value: replacement } } },
      { ...valid, body: { storage: { representation: 'view', value: replacement } } }, raw('S', 2, '<p/>'),
      { ...valid, _links: { base, webui: '//other.invalid/wiki' } },
      { ...valid, _links: { base: 'http://example.invalid', webui: '/page' } },
      { ...valid, _links: { base: 'not a URL', webui: '/page' } }]) {
      expect(await read({ status: 200, body })).toEqual(failed('PARTIAL'));
    }
    expect(await read({ status: 200, body: valid }, { ...args, version: 1 })).toEqual(failed('PARTIAL'));
  });

  test('distinguish access loss, unlinked wiki, throttling and unreadable results without retries', async () => {
    for (const [status, code] of [[401, 'DENIED'], [403, 'DENIED'], [404, 'DENIED'], [424, 'BLOCKED'],
      [429, 'RETRY'], [503, 'RETRY'], [206, 'PARTIAL'], [302, 'PARTIAL']]) {
      const wiki = vi.fn(async () => ({ status, body: 'private', retryAfter: 12 }));
      const result = await createConfluence({ wiki }).page(args);
      expect(result).toEqual(code === 'RETRY' ? { ok: false, error: { code, retryAfter: 12 } } : failed(code));
      expect(ports['Reader.page'].result(result)).toBe(true);
      expect(wiki).toHaveBeenCalledOnce();
    }
    expect(await read({ status: 429, retryAfter: -1 })).toEqual(failed('RETRY'));
    expect(await createConfluence({}).page(args)).toEqual(failed('BLOCKED'));
    const wiki = vi.fn(async () => { throw new Error('sensitive transport details'); });
    expect(await createConfluence({ wiki }).page(args)).toEqual(failed('PARTIAL'));
    expect(wiki).toHaveBeenCalledOnce();
  });
});

describe('source and explicit copy checks', () => {
  test('compare selected excerpts and identify only D v1 with bounded evidence', async () => {
    const { selection, wiki } = setup({
      historical: raw('S', 1, '<h2>Former advice</h2><p>' + oldText + '</p>'),
      current: raw('S', 2, '<p>For version 4.2. ' + replacement + '</p>'),
      copy: raw('D', 1, '<p>Unrelated context.</p><p>' + oldText + '</p>')
    });
    const result = await inspectPages(selection);
    expect(result.data.provenance).toBe('versions-pinned');
    expect(result.data.complete).toBe(true);
    expect(result.data.copies).toHaveLength(1);
    const [copy] = result.data.copies;
    expect(copy).toMatchObject({ pageId: 'D', state: 'pending',
      evidence: { version: 1, targetId: 'D', excerpt: oldText } });
    expect(isEvidence(copy.evidence)).toBe(true);
    expect(JSON.stringify(result)).not.toContain('Unrelated');
    expect(wiki.mock.calls.map(([call]) => [call.path, call.query.version])).toEqual([
      ['/wiki/api/v2/pages/S', '1'], ['/wiki/api/v2/pages/S', undefined], ['/wiki/api/v2/pages/D', undefined]
    ]);
  });

  test('known variants preserve the actual copied text', async () => {
    const variant = 'TURN OFF auto sync and refresh daily';
    const { selection } = setup({ copy: raw('D', 1, '<p>Note. ' + variant + '!</p>') });
    const { data } = await inspectPages(selection);
    expect(data.copies[0].state).toBe('pending');
    expect(data.copies[0].evidence.excerpt).toBe(variant);
  });

  test('exclude S, duplicates, missing space and oversize scope before reads', async () => {
    const { selection, wiki } = setup();
    for (const pageIds of [['S'], ['D', 'S'], ['D', 'D'], ['1', '2', '3', '4', '5', '6']]) {
      expect(await inspectPages({ ...selection, scope: { ...scope(), pageIds } })).toEqual(failed('INVALID'));
    }
    const { spaceId, ...unscoped } = scope();
    expect(await inspectPages({ ...selection, scope: unscoped })).toEqual(failed('INVALID'));
    expect(wiki).not.toHaveBeenCalled();
  });

  test('access loss or missing connection on S stops reads without silently attesting to manual mode', async () => {
    for (const [status, code] of [[403, 'DENIED'], [424, 'BLOCKED']]) {
      const { selection, wiki } = setup();
      wiki.mockResolvedValueOnce({ status, body: raw() });
      expect(await inspectPages(selection)).toEqual(failed(code));
      expect(wiki).toHaveBeenCalledOnce();
    }
  });

  test('detect a newer S even with unchanged wording, wrong excerpts, or advice retained on S', async () => {
    const current = raw();
    current.version.number = 3;
    for (const change of [{ current }, { historical: raw('S', 1, '<p>Different advice.</p>') },
      { current: raw('S', 2, '<p>Changed</p>') }, { current: raw('S', 2, '<p>' + replacement + '</p><p>' + oldText + '</p>') }]) {
      const { selection, wiki } = setup(change);
      expect(await inspectPages(selection)).toEqual(failed('STALE'));
      expect(await verifyCopy({ ...selection, previous })).toEqual(failed('STALE'));
      expect(wiki.mock.calls.every(([call]) => call.path.endsWith('/S'))).toBe(true);
    }
  });

  test('a denied copy remains pending while other requested pages are evaluated', async () => {
    const { selection } = setup();
    const result = await inspectPages({ ...selection, scope: { ...scope(), pageIds: ['restricted', 'D'] } });
    expect(result.data.complete).toBe(false);
    expect(result.data.copies[0]).toEqual({ pageId: 'restricted', state: 'pending', error: { code: 'DENIED' } });
    expect(result.data.copies[1].evidence.version).toBe(1);
    const blocked = setup({ copyError: { status: 403, body: raw('D', 2) } }).selection;
    expect(await verifyCopy({ ...blocked, previous })).toEqual(failed('DENIED'));
  });

  test('throttling leaves a gap and stops later calls', async () => {
    const { selection, wiki } = setup({ copyError: { status: 429, retryAfter: 10, body: null } });
    const { data } = await inspectPages({ ...selection, scope: { ...scope(), pageIds: ['D', 'other'] } });
    expect(data.complete).toBe(false);
    expect(data.copies).toEqual([{ pageId: 'D', state: 'pending', error: { code: 'RETRY', retryAfter: 10 } }]);
    expect(wiki).toHaveBeenCalledTimes(3);
  });

  test('new version alone, mixed advice, missing or negated replacement cannot verify D', async () => {
    for (const copy of [raw('D', 1, replacement), raw('D', 2, oldText), raw('D', 2, 'New page.'),
      raw('D', 2, 'Do not ' + replacement), raw('D', 2, '<p>Do not<br/>' + replacement + '</p>'),
      raw('D', 2, replacement + ' ' + oldText),
      raw('D', 2, replacement + ' ' + variants[0]), raw('D', 2, replacement + ' ' + oldText.toUpperCase())]) {
      expect(await verifyCopy({ ...setup({ copy }).selection, previous })).toEqual(failed('BLOCKED'));
    }
    const copy = raw('D', 2, '<p>' + replacement + '</p><ac:structured-macro/>');
    expect(await verifyCopy({ ...setup({ copy }).selection, previous })).toEqual(failed('PARTIAL'));
  });

  test('a rescan cannot verify D, explicit verification preserves both version references', async () => {
    const { selection } = setup({ copy: raw('D', 2) });
    const { data } = await inspectPages(selection);
    expect(data.copies).toEqual([{ pageId: 'D', state: 'no-match', version: 2 }]);
    const result = await verifyCopy({ ...selection, previous });
    expect(result.data.previous).toEqual(previous);
    expect(result.data.current).toMatchObject({ targetId: 'D', version: 2, excerpt: replacement, at: copyFixedAt });
    expect(isEvidence(result.data.current)).toBe(true);
    expect(result.data.current.evidenceId).not.toBe(previous.evidenceId);
  });

  test('unrelated or unproven previous evidence cannot be used as the stale version', async () => {
    const { selection, wiki } = setup({ copy: raw('D', 2) });
    for (const prior of [undefined, { ...previous, targetId: 'S' }, { ...previous, excerpt: 'unrelated' }]) {
      expect(await verifyCopy({ ...selection, previous: prior })).toEqual(failed('INVALID'));
    }
    expect(wiki).not.toHaveBeenCalled();
  });

  test('manual source has explicit provenance, only reviewer follow-up and zero wiki calls', async () => {
    const { reader, wiki } = setup();
    const manual = { mode: 'manual', oldText, replacement, affectedVersion: '4.2', variants };
    const { projectKey, requestKeys, from, to } = scope();
    const selection = { context, reader, source: manual, scope: { projectKey, requestKeys, from, to, pageIds: [] } };
    expect(await inspectPages(selection)).toEqual({ ok: true, data: {
      provenance: 'reviewer-attested', copies: [], followUp: 'reviewer-confirmation'
    } });
    expect(await verifyCopy({ ...selection, previous })).toEqual(failed('BLOCKED'));
    expect(await inspectPages({ ...selection, scope: scope() })).toEqual(failed('INVALID'));
    expect(await inspectPages({ ...selection, source: { ...manual, pageId: 'S' } })).toEqual(failed('INVALID'));
    expect(wiki).not.toHaveBeenCalled();
  });

  test('shared F03 reader reproduces the same stale-to-fixed journey with one explicit decision', async () => {
    const fake = createFakes({ scenario: 'empty', context });
    const selection = { context, reader: fake.services.reader, scope: scope(), source: source() };
    const first = await inspectPages(selection);
    const prior = first.data.copies[0].evidence;
    expect(prior.version).toBe(1);
    expect(await verifyCopy({ ...selection, previous: prior })).toEqual(failed('BLOCKED'));
    fake.setTime(copyFixedAt);
    const verified = await verifyCopy({ ...selection, previous: prior });
    expect(verified.data.previous.evidenceId).toBe(prior.evidenceId);
    expect(verified.data.current.version).toBe(2);
    expect(fake.calls['Reader.page']).toBe(9);
    expect(fake.calls['Writer.publicReply']).toBe(0);
  });
});

test('both server modules pass the production import and fixture guard', async () => {
  for (const file of ['index', 'review']) {
    expect((await compile('src/confluence/' + file + '.js', 'node')).length).toBeGreaterThan(0);
  }
});
