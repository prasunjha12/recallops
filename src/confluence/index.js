import { ports } from '../../contracts/ports.mjs';
import { count, positive, record, text, utc } from '../../contracts/schema.mjs';
import { storageText } from './storage.js';

/** @typedef {import('../../contracts/ports.mjs').Reply<'Reader.page'>} PageResult */
const pagePort = ports['Reader.page'];

/**
 * @param {import('../../contracts/ports.mjs').PortError<'Reader.page'>} code
 * @param {unknown} [delay]
 * @returns {PageResult}
 */
function fail(code, delay) {
  return { ok: false, error: count(delay) ? { code, retryAfter: delay } : { code } };
}

/** Resolve only a Confluence-supplied UI link on the same HTTPS site.
 * @param {unknown} links
 */
function permalink(links) {
  if (!record(links) || !text(links.base) || !text(links.webui)) return null;
  const base = new URL(links.base);
  if (base.protocol !== 'https:' || base.username || base.password || base.search || base.hash) return null;
  // Confluence webui paths are relative to the product's context (usually /wiki).
  const prefix = base.pathname.replace(/\/$/, '');
  const path = links.webui;
  const link = path.startsWith('/') && !path.startsWith('//') && !path.startsWith(prefix + '/')
    ? new URL(prefix + path, base)
    : new URL(path, base.origin + prefix + '/');
  if (link.origin !== base.origin || link.username || link.password || link.protocol !== 'https:') return null;
  return link.href;
}

/**
 * @param {unknown} raw
 * @param {string} pageId
 * @param {number | undefined} version
 * @returns {PageResult}
 */
function parsePage(raw, pageId, version) {
  if (!record(raw) || raw.id !== pageId || !record(raw.version) || !record(raw.body) ||
      !positive(raw.version.number) || !utc(raw.version.createdAt) ||
      (version !== undefined && raw.version.number !== version) ||
      (raw.status !== 'current' && !(version !== undefined && raw.status === 'historical'))) {
    return fail('PARTIAL');
  }
  const storage = raw.body.storage;
  if (!record(storage) || !text(storage.value) ||
      (storage.representation !== undefined && storage.representation !== 'storage')) return fail('PARTIAL');

  const result = { ok: true, data: {
    pageId, version: raw.version.number, at: raw.version.createdAt,
    text: storageText(storage.value), permalink: permalink(raw._links)
  } };
  return pagePort.result(result) ? result : fail('PARTIAL');
}

/** @type {import('../../contracts/ports.mjs').Factories['createConfluence']} */
export function createConfluence({ wiki }) {
  return {
    async page(input) {
      if (!pagePort.input(input)) return fail('INVALID');
      const { context, pageId, version } = input;
      if (pageId === '.' || pageId === '..' || /[\p{Cs}\p{Cc}]/u.test(pageId)) return fail('INVALID');
      if (typeof wiki !== 'function') return fail('BLOCKED');

      const query = { 'body-format': 'storage', ...(version !== undefined && { version: String(version) }) };
      try {
        const response = await wiki({
          context, method: 'GET', path: '/wiki/api/v2/pages/' + encodeURIComponent(pageId), query
        });
        if (!record(response)) return fail('PARTIAL');
        const { status } = response;
        if (status === 401 || status === 403 || status === 404) return fail('DENIED');
        // A transport with a known missing product connection can signal a failed dependency.
        if (status === 424) return fail('BLOCKED');
        if (status === 429 || (status >= 500 && status < 600)) return fail('RETRY', response.retryAfter);
        if (status !== 200) return fail('PARTIAL');
        return parsePage(response.body, pageId, version);
      } catch {
        // Neither transport exceptions nor malformed response details may escape.
        return fail('PARTIAL');
      }
    }
  };
}
