import { record, text } from '../../contracts/schema.mjs';
import { paths, reporterOf, statusOf } from './mapping.js';

/** @import { Context, Transport } from '../../contracts/ports.mjs' */

/** A public comment has no recipient selector. Only a reporter with a complete,
 * empty participant list qualifies. Project-wide sharing and notifications
 * require separate operator verification. Never return raw user objects.
 * @param {Transport} jsm @param {Context} context @param {string} requestKey */
export async function readAudience(jsm, context, requestKey) {
  const path = paths.request(requestKey);
  try {
    const [request, participants, access] = await Promise.all([
      jsm({ context, method: 'GET', path }),
      jsm({ context, method: 'GET', path: path + '/participant' }),
      jsm({ context, method: 'GET', path: '/rest/api/3/mypermissions',
        query: { issueKey: requestKey, permissions: 'ADD_COMMENTS' } })
    ]);
    const { body } = request;
    const reporter = reporterOf(body);
    const status = statusOf(body);
    if (request.status !== 200 || !record(body) || body.issueKey !== requestKey ||
        !record(body.currentStatus) || ('status' in body.currentStatus && !text(body.currentStatus.status)) ||
        !text(body.issueId) || !text(body.serviceDeskId) || !record(body.reporter) ||
        !reporter || !/^[\w:-]+$/.test(reporter) || /^(unknown|anonymous|unidentified|null|undefined)$/i.test(reporter) ||
        ('active' in body.reporter && body.reporter.active !== true) || status === 'unknown') return null;
    const page = participants.body;
    if (participants.status !== 200 || !record(page) || page.start !== 0 || page.size !== 0 ||
        page.isLastPage !== true || !Array.isArray(page.values) || page.values.length ||
        ('total' in page && page.total !== 0) || (record(page._links) && page._links.next)) return null;
    // A conflicting expanded field must never be dismissed as an empty list.
    for (const field of ['requestParticipants', 'organizations', 'sharedWith']) {
      if (field in body && (!Array.isArray(body[field]) || body[field].length)) return null;
    }
    const permissions = record(access.body) && access.body.permissions;
    const add = record(permissions) && permissions.ADD_COMMENTS;
    if (access.status !== 200 || !record(add) || add.key !== 'ADD_COMMENTS' || add.havePermission !== true) return null;
    const displayName = text(body.reporter.displayName) ? body.reporter.displayName : undefined;
    const workflow = [body.currentStatus.statusCategory, body.currentStatus.status];
    return { requestKey, issueId: body.issueId, serviceDeskId: body.serviceDeskId, reporter, displayName, status, workflow };
  } catch {
    return null;
  }
}
