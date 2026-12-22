import { record, text, utc } from '../../contracts/schema.mjs';

/** @import { Scope } from '../../contracts/model.mjs' */
/** @typedef {'requests'|'pages'} Kind */
/** @typedef {{id:string, key:string}} Candidate */
/** @typedef {{items:Candidate[], next?:string}} Batch */

/** @param {string} key @param {string} project */
function inProject(key, project) {
  return key.startsWith(project + '-') && /^[1-9]\d*$/.test(key.slice(project.length + 1));
}

/** @param {Scope} scope */
export function validTargets(scope) {
  return /^[A-Z][A-Z0-9_]*$/.test(scope.projectKey) &&
    scope.requestKeys.every(key => inProject(key, scope.projectKey)) &&
    (scope.spaceId === undefined ? !scope.pageIds.length : /^[A-Za-z0-9_-]+$/.test(scope.spaceId)) &&
    scope.pageIds.every(id => !scope.requestKeys.includes(id));
}

/** JQL date literals use the user's local timezone. Pad the coarse search
 * outwards and apply exact UTC comparisons to the returned timestamps.
 * @param {string} iso @param {number} days
 */
function date(iso, days) {
  return new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
}

/** @param {Kind} kind @param {Scope} scope @param {string | undefined} token
 * @returns {{path:string, query:Record<string,string>}}
 */
export function search(kind, scope, token) {
  if (kind === 'requests') {
    // Neither a closed status nor an update after the window rules out exposure.
    return {
      path: '/rest/api/3/search/jql',
      query: {
        jql: 'project = "' + scope.projectKey + '" AND updated >= "' + date(scope.from, -1) +
          '" AND created < "' + date(scope.to, 2) + '" ORDER BY key ASC',
        fields: 'project,created,updated', maxResults: '10',
        ...(token && { nextPageToken: token })
      }
    };
  }
  return {
    path: '/wiki/api/v2/spaces/' + scope.spaceId + '/pages',
    query: { status: 'current', limit: '5', ...(token && { cursor: token }) }
  };
}

/** Accept Jira's numeric offsets with or without a colon as well as UTC.
 * @param {unknown} raw
 */
function instant(raw) {
  if (!text(raw)) return NaN;
  const iso = raw.replace(/([+-]\d\d)(\d\d)$/, '$1:$2');
  return utc(iso.replace(/[+-]\d\d:\d\d$/, 'Z')) ? Date.parse(iso) : NaN;
}

/** @param {unknown} value */
function token(value) {
  return text(value) && value.length <= 4096 && !/[\p{Cc}\p{Cs}]/u.test(value);
}

/** @param {Record<string,unknown>} body @param {Scope} scope @returns {Batch | null} */
export function jiraBatch(body, scope) {
  if (!Array.isArray(body.issues) || typeof body.isLast !== 'boolean') return null;
  const next = body.nextPageToken;
  if (body.isLast ? next !== undefined : !token(next)) return null;
  const items = [];
  for (const issue of body.issues) {
    if (!record(issue) || !text(issue.id) || !text(issue.key) || !record(issue.fields)) return null;
    const { project, created, updated } = issue.fields;
    if (!record(project) || !text(project.key)) return null;
    if (project.key !== scope.projectKey) continue;
    if (!inProject(issue.key, scope.projectKey)) return null;
    const first = instant(created);
    const last = instant(updated);
    if (!Number.isFinite(first) || !Number.isFinite(last) || first > last) return null;
    if (first < Date.parse(scope.to) && last >= Date.parse(scope.from)) {
      items.push({ id: issue.id, key: issue.key });
    }
  }
  return { items, ...(text(next) && { next }) };
}

/** Only take the cursor from the relative next link. Rebuild the path, space,
 * status and limit from the original selection on every call.
 * @param {Record<string,unknown>} body @param {Scope} scope @param {string} path
 * @returns {Batch | null}
 */
export function wikiBatch(body, scope, path) {
  if (!Array.isArray(body.results) || !record(body._links)) return null;
  const next = body._links.next;
  let cursor;
  if (next !== undefined) {
    if (!text(next) || !next.startsWith(path + '?')) return null;
    const values = new URLSearchParams(next.slice(path.length + 1)).getAll('cursor');
    if (values.length !== 1 || !token(values[0])) return null;
    cursor = values[0];
  }
  const items = [];
  for (const page of body.results) {
    if (!record(page) || !text(page.id) || !text(page.spaceId) || !text(page.status)) return null;
    if (page.spaceId !== scope.spaceId || page.status !== 'current') continue;
    const created = instant(page.createdAt);
    if (!Number.isFinite(created)) return null;
    // A pre-existing page can remain stale throughout the exposure interval.
    if (created < Date.parse(scope.to)) items.push({ id: page.id, key: page.id });
  }
  return { items, ...(cursor && { next: cursor }) };
}
