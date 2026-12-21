import Resolver from '@forge/resolver';
import api, { getAppContext, route } from '@forge/api';
import { randomUUID } from 'node:crypto';
import { createProbe, readConfig } from './core.mjs';
import { claimStore, participants, post, wiki } from './capabilities.mjs';

const headers = { Accept: 'application/json' };
const jira = {
  permissions: project => api.asUser().requestJira(
    route`/rest/api/3/mypermissions?projectKey=${project}&permissions=BROWSE_PROJECTS,SERVICEDESK_AGENT`, { headers }),
  request: key => api.asUser().requestJira(route`/rest/servicedeskapi/request/${key}`, { headers }),
  comments: (key, start, size) => api.asUser().requestJira(
    route`/rest/servicedeskapi/request/${key}/comment?start=${start}&limit=${size}`, { headers }),
  search(project, keys, token) {
    const knownKeys = keys.map(key => '"' + key + '"').join(',');
    const query = new URLSearchParams({
      jql: 'project = "' + project + '" AND key in (' + knownKeys + ') ORDER BY key ASC',
      fields: 'key', maxResults: '2'
    });
    if (token !== undefined) query.set('nextPageToken', token);
    return api.asUser().requestJira(route`/rest/api/3/search/jql?${query}`, { headers });
  },
  participants,
  post
};

const resolver = new Resolver();
const run = createProbe({ jira, wiki, storage: claimStore, nonce: randomUUID });
resolver.define('p01Run', async ({ context, payload }) => {
  try {
    return await run({ context, input: payload, app: getAppContext(), config: readConfig(process.env.RECALLOPS_P01_CONFIG) });
  } catch {
    return { ok: false, error: { code: 'BLOCKED' } };
  }
});

export const handler = resolver.getDefinitions();
