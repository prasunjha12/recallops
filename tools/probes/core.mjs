import { message } from './message.mjs';

const withdrawn = 'Disable automatic sync and refresh manually every 24 hours.';
const replacement = 'Keep automatic sync enabled and run Sync Check.';
const warning = 'Do not disable automatic sync.';
const twinAliases = ['closedTwin', 'openTwin'];
const pageLimit = 25;
const pageSize = 2;
const validId = value => typeof value === 'string' && /^[\w:-]{1,128}$/.test(value);
const numericId = value => typeof value === 'string' && /^[1-9]\d*$/.test(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const ok = data => ({ ok: true, data });
const failure = (code, status) => ({ ok: false, error: { code, ...(status ? { status } : {}) } });
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const hasOnly = (value, keys) => isObject(value) && Object.keys(value).every(key => keys.includes(key));

export function readConfig(raw) {
  let config;
  try {
    config = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!hasOnly(config, ['cloudId', 'environmentId', 'agent', 'restricted', 'project', 'targets', 'wiki', 'delivery']) ||
      ![config.cloudId, config.environmentId, config.agent].every(validId) ||
      (config.restricted !== undefined && !validId(config.restricted)) ||
      config.agent === config.restricted || !/^[A-Z][A-Z0-9]{1,19}$/.test(config.project ?? '')) return null;

  const aliases = ['A', 'B', 'J', ...twinAliases];
  if (!hasOnly(config.targets, aliases) || !['A', 'B', 'J'].every(alias => Object.hasOwn(config.targets, alias))) return null;
  const keys = Object.values(config.targets);
  if (!keys.every(key => typeof key === 'string' && /^[A-Z][A-Z0-9]{1,19}-[1-9]\d*$/.test(key) &&
      key.startsWith(config.project + '-')) || new Set(keys).size !== keys.length) return null;

  const wiki = config.wiki;
  if (wiki !== undefined && (!hasOnly(wiki, ['source', 'copy', 'space', 'oldVersion']) ||
      ![wiki.source, wiki.copy, wiki.space].every(numericId) || wiki.source === wiki.copy || !positive(wiki.oldVersion))) return null;

  const delivery = config.delivery;
  if (delivery !== undefined && (!hasOnly(delivery, twinAliases) || Object.entries(delivery).some(([alias, approval]) =>
    !config.targets[alias] || !hasOnly(approval, ['reporter', 'message', 'recipientsReviewed', 'expiresAt']) ||
    !validId(approval.reporter) || approval.message !== message || approval.recipientsReviewed !== true ||
    typeof approval.expiresAt !== 'string' || !Number.isFinite(Date.parse(approval.expiresAt))))) return null;
  return config;
}

function codeFor(status) {
  if ([401, 403, 404].includes(status)) return 'DENIED';
  if (status === 429) return 'RETRY';
  return 'BLOCKED';
}

async function read(call) {
  try {
    const response = await call();
    return response.ok ? ok(await response.json()) : failure(codeFor(response.status), response.status);
  } catch {
    return failure('PARTIAL');
  }
}

async function canInspect(jira, project) {
  const result = await read(() => jira.permissions(project));
  if (!result.ok) return result;
  const permissions = result.data?.permissions;
  return permissions?.BROWSE_PROJECTS?.havePermission === true &&
    permissions?.SERVICEDESK_AGENT?.havePermission === true ? ok(true) : failure('DENIED');
}

async function collectComments(jira, key, agent) {
  const publicIds = new Set();
  const seen = new Set();
  let internalCount = 0;
  let publicSelfAuthored = 0;
  let unknownAuthorCount = 0;
  let hasAdvice = false;
  let hasWarning = false;
  const testReplyIds = new Set();
  let hasTestReply = false;
  for (let start = 0, pages = 1; pages <= pageLimit; pages++) {
    const result = await read(() => jira.comments(key, start, pageSize));
    if (!result.ok) return result;
    const page = result.data;
    if (!Array.isArray(page?.values) || page.start !== start || page.size !== page.values.length ||
        typeof page.isLastPage !== 'boolean' || (!page.isLastPage && !page.size)) return failure('PARTIAL');
    for (const comment of page.values) {
      if (!validId(comment?.id) || seen.has(comment.id) || typeof comment.public !== 'boolean') return failure('PARTIAL');
      seen.add(comment.id);
      if (!comment.public) {
        internalCount++;
        continue;
      }
      if (typeof comment.body !== 'string') return failure('PARTIAL');
      publicIds.add(comment.id);
      const selfAuthored = comment.author?.accountId === agent;
      if (selfAuthored) {
        publicSelfAuthored++;
        hasAdvice ||= comment.body.trim() === withdrawn;
        hasWarning ||= comment.body.trim() === warning;
      } else {
        unknownAuthorCount++;
      }
      if (comment.body === message) {
        hasTestReply = true;
        if (selfAuthored) testReplyIds.add(comment.id);
      }
    }
    if (page.isLastPage) {
      return ok({ publicIds, internalCount, pages, publicSelfAuthored, unknownAuthorCount, hasAdvice, hasWarning, testReplyIds, hasTestReply });
    }
    start += page.size;
  }
  return failure('PARTIAL');
}

async function inspectRequest(jira, key, agent) {
  const request = await read(() => jira.request(key));
  if (!request.ok) return request;
  const body = request.data;
  const status = body?.currentStatus;
  if (body?.issueKey !== key || !validId(body.issueId) || typeof status?.status !== 'string' ||
      !['NEW', 'INDETERMINATE', 'DONE'].includes(status.statusCategory)) return failure('PARTIAL');
  const comments = await collectComments(jira, key, agent);
  if (!comments.ok) return comments;
  return ok({
    issueId: body.issueId, reporter: body.reporter?.accountId,
    statusName: status.status, status: status.statusCategory === 'DONE' ? 'closed' : 'open',
    ...comments.data
  });
}

function summary(thread) {
  return {
    status: thread.status, publicCount: thread.publicIds.size, internalCount: thread.internalCount,
    pages: thread.pages, publicSelfAuthored: thread.publicSelfAuthored, unknownAuthorCount: thread.unknownAuthorCount,
    hasAdvice: thread.hasAdvice, hasWarning: thread.hasWarning, hasTestReply: thread.hasTestReply
  };
}

async function restrictedStatus(call, comments = false) {
  try {
    const response = await call();
    const { status } = response;
    if (status === 403 || status === 404) return { status, denied: true };
    if (comments && status === 204) return { status, denied: true };
    if (comments && status === 200) {
      // JSM can suppress an inaccessible thread with an empty page.
      const page = await response.json();
      const empty = Array.isArray(page?.values) && page.values.length === 0 &&
        page.size === 0 && page.start === 0 && page.isLastPage === true;
      return { status, denied: empty };
    }
    return { status, denied: false };
  } catch {
    return { status: null, denied: false };
  }
}

async function inspectRestricted(jira, targets) {
  const results = {};
  for (const alias of ['A', 'B', 'J']) {
    const key = targets[alias];
    results[alias] = {
      request: await restrictedStatus(() => jira.request(key)),
      comments: await restrictedStatus(() => jira.comments(key, 0, 1), true)
    };
  }
  const denied = Object.values(results).every(({ request, comments }) => request.denied && comments.denied);
  return ok({ role: 'restricted', denied, results });
}

async function inspectPage(wiki, { id, space, version }) {
  const result = await read(() => wiki.page(id, version));
  if (!result.ok) return result;
  const page = result.data;
  const content = page?.body?.storage?.value;
  if (page?.id !== id || page.spaceId !== space || !positive(page.version?.number) ||
      (version !== undefined && page.version.number !== version) ||
      typeof content !== 'string' || !content.trim()) return failure('PARTIAL');
  return ok({
    version: page.version.number,
    obsoletePresent: content.includes(withdrawn),
    replacementPresent: content.includes(replacement)
  });
}

async function inspectWiki(wiki, config) {
  const { source, copy, space, oldVersion } = config;
  const historical = await inspectPage(wiki, { id: source, space, version: oldVersion });
  const current = await inspectPage(wiki, { id: source, space });
  const copied = await inspectPage(wiki, { id: copy, space });
  const versionPair = historical.ok && current.ok && current.data.version > historical.data.version &&
    historical.data.obsoletePresent && current.data.replacementPresent && !current.data.obsoletePresent;
  return { historical, current, copied, versionPair };
}

async function inspectSearch(jira, config) {
  const aliases = ['A', 'B', 'J'];
  const keys = aliases.map(alias => config.targets[alias]);
  const ids = new Set();
  const tokens = new Set();
  let token;
  for (let pages = 1; pages <= 5; pages++) {
    const result = await read(() => jira.search(config.project, keys, token));
    if (!result.ok) return result;
    const page = result.data;
    if (!Array.isArray(page?.issues) || typeof page.isLast !== 'boolean') return failure('PARTIAL');
    for (const issue of page.issues) {
      if (!keys.includes(issue?.key) || ids.has(issue.key)) return failure('PARTIAL');
      ids.add(issue.key);
    }
    if (page.isLast) return ok({ pages, found: aliases.filter(alias => ids.has(config.targets[alias])) });
    token = page.nextPageToken;
    if (typeof token !== 'string' || !token || tokens.has(token)) return failure('PARTIAL');
    tokens.add(token);
  }
  return failure('PARTIAL');
}

export async function contention(storage, key) {
  const attempts = 20;
  const results = await Promise.allSettled(Array.from({ length: attempts }, async (_, i) =>
    storage.create(key, i + 1)));
  const winners = results.flatMap((item, i) => item.status === 'fulfilled' && item.value === true ? [i + 1] : []);
  const collisions = results.filter(item => item.status === 'fulfilled' && item.value === false).length;
  const errors = attempts - winners.length - collisions;
  let retainedWinner = false;
  if (winners.length === 1) {
    try {
      retainedWinner = await storage.get(key) === winners[0];
    } catch {
      // The result stays inconclusive when the winning value cannot be read.
    }
  }
  return { attempts, winners: winners.length, collisions, errors, retainedWinner,
    passed: winners.length === 1 && collisions === 19 && retainedWinner };
}

async function trial({ jira, storage, config, alias, now }) {
  const approval = config.delivery?.[alias];
  if (!storage || typeof jira.post !== 'function' || !approval || Date.parse(approval.expiresAt) <= now()) return failure('BLOCKED');
  const key = config.targets[alias];
  const before = await inspectRequest(jira, key, config.agent);
  if (!before.ok) return before;
  const expectedStatus = alias === 'closedTwin' ? 'closed' : 'open';
  if (before.data.status !== expectedStatus || before.data.reporter !== approval.reporter || before.data.hasTestReply ||
      Date.parse(approval.expiresAt) <= now()) return failure('BLOCKED');

  const participants = await read(() => jira.participants(key));
  if (!participants.ok) return participants;
  if (!Array.isArray(participants.data?.values) || participants.data.values.length !== 0 ||
      participants.data.isLastPage !== true) return failure('BLOCKED');

  try {
    if (await storage.create('p01:delivery:' + before.data.issueId, true) !== true) return failure('BUSY');
  } catch {
    return failure('UNCERTAIN');
  }
  if (Date.parse(approval.expiresAt) <= now()) return failure('BLOCKED');

  let postStatus = null;
  let postedId;
  let postMatches = false;
  try {
    const response = await jira.post(key, message);
    postStatus = response.status;
    if (response.ok) {
      const comment = await response.json();
      postedId = comment?.id;
      postMatches = validId(postedId) && comment.public === true && comment.body === message &&
        comment.author?.accountId === config.agent;
    }
  } catch {
    // Re-read history even when the POST acknowledgment is lost. Keep the reservation.
  }

  const after = await inspectRequest(jira, key, config.agent);
  const publicIdConfirmed = postMatches && after.ok && after.data.testReplyIds.has(postedId) &&
    !before.data.publicIds.has(postedId);
  const delta = after.ok ? after.data.publicIds.size - before.data.publicIds.size : null;
  const workflowChanged = after.ok ? after.data.statusName !== before.data.statusName ||
    after.data.status !== before.data.status : null;
  const definitiveRejection = [400, 401, 403, 404, 405].includes(postStatus) &&
    delta === 0 && after.ok && !after.data.hasTestReply && workflowChanged === false;
  return ok({
    outcome: publicIdConfirmed && delta === 1 ? 'posted' : definitiveRejection ? 'blocked' : 'uncertain',
    before: summary(before.data), after: after.ok ? summary(after.data) : after,
    postStatus, publicIdConfirmed, publicDelta: delta, workflowChanged,
    reopened: after.ok ? before.data.status === 'closed' && after.data.status === 'open' : null
  });
}

export function createProbe({ jira, wiki, storage, nonce, now = Date.now }) {
  return async function run({ context, app, config, input }) {
    if (app?.environmentType !== 'DEVELOPMENT' || !config ||
        app.environmentAri?.environmentId !== config.environmentId || context?.cloudId !== config.cloudId) return failure('DENIED');
    const actor = context?.accountId;
    if (!validId(actor) || (actor !== config.agent && actor !== config.restricted)) return failure('DENIED');

    const readOnly = hasOnly(input, ['action']) && input.action === 'read';
    const race = hasOnly(input, ['action']) && input.action === 'storage';
    const delivery = hasOnly(input, ['action', 'target', 'confirmed']) && input.action === 'delivery' &&
      twinAliases.includes(input.target) && input.confirmed === true;
    if (!readOnly && !race && !delivery) return failure('INVALID');
    if (actor === config.restricted) return readOnly ? inspectRestricted(jira, config.targets) : failure('DENIED');

    const agent = await canInspect(jira, config.project);
    if (!agent.ok) return agent;
    if (race) return storage ? ok(await contention(storage, 'p01:contention:' + nonce())) : failure('BLOCKED');
    if (delivery) return trial({ jira, storage, config, alias: input.target, now });

    const requests = {};
    for (const [alias, key] of Object.entries(config.targets)) {
      const thread = await inspectRequest(jira, key, config.agent);
      requests[alias] = thread.ok ? ok(summary(thread.data)) : thread;
    }
    return ok({
      role: 'agent', requests, search: await inspectSearch(jira, config),
      wiki: wiki && config.wiki ? await inspectWiki(wiki, config.wiki) : null,
      actions: {
        storage: !!storage,
        delivery: twinAliases.filter(alias => !!storage && typeof jira.post === 'function' && Date.parse(config.delivery?.[alias]?.expiresAt) > now())
      }
    });
  };
}
