import { createHash, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { inputs, validateCommand } from '../../contracts/client.mjs';
import { correctionText } from '../../contracts/model.mjs';
import { oneOf, positive, shape, text, utc, where } from '../../contracts/schema.mjs';
import { createSender } from '../corrections/index.js';
import { createJsm } from '../jsm/index.js';
import { checkPin, thread as readThread } from '../orchestration/reads.js';
import { readAudience } from '../jsm/audience.js';
import { fail, ok } from '../orchestration/state.js';

/** @import { Sender, Modes, Transport, Runtime } from '../../contracts/ports.mjs' */
/** @typedef {Parameters<Sender['approve']>[0]} Approval */
/** @typedef {import('../../contracts/schema.mjs').Infer<typeof reviewedReply>} ReviewedReply */
/** @typedef {{jsm:Transport, kvs:Pick<typeof import('@forge/kvs').kvs, 'get'|'set'>, now:Runtime['now'],
 * modes:Modes, reporterOnlyProjects?:string[], reply?:ReviewedReply}} Policy */

export const reviewedReply = shape({
  actorId: text, requestKey: text, issueId: text, reporter: text, message: text, recipientsReviewed: oneOf(true),
  expiresAt: utc, recallId: text, revision: positive, findingId: text, evidenceRevision: positive, draftId: text
});

const delivery = oneOf('manual', 'open-only', 'approved');
const previewId = where(text, id => /^[a-f0-9-]{36}$/.test(id));
export const previewRequest = shape({ preview: inputs.approve, expectedDelivery: delivery });
export const approvalRequest = shape({ command: inputs.approve, expectedDelivery: delivery }, { previewId });
export const manualRequest = shape({ command: inputs.approve, expectedDelivery: delivery, manualOnly: oneOf(true) });
const ticket = shape({ digest: text, expires: positive });
const minutes = 5;

/** Bind an opaque server-issued reference to the exact preview. Only the
 * digest and expiry live in KVS. Neither the reporter nor the token goes
 * into the recall journal. Honor any legacy operator pin for this exact reply.
 * @param {Policy} policy @param {Approval} args */
async function selection(policy, { context, command, view }) {
  const { modes, reply, reporterOnlyProjects } = policy;
  const { recall } = view;
  const finding = view.findings.find(item => item.id === command.findingId);
  if (!finding || !recall.scope.requestKeys.includes(finding.targetId) ||
      finding.draft !== correctionText(recall.source) || recall.coverage !== 'complete' ||
      recall.gaps.length || view.nextCursor || recall.source.affectedVersion === 'unspecified') return null;
  const requestKey = finding.targetId;
  const message = finding.draft;
  const last = view.events.filter(e => e.findingId === finding.id).at(-1);
  if (last?.action === 'approve' && last.reason === 'manual-approval' && last.externalId === finding.draftId) {
    return null;
  }
  const audience = await readAudience(policy.jsm, context, requestKey);
  if (!audience) return { manual: true, reason: 'unverified', requestKey, message };
  const { reporter, issueId, status, displayName } = audience;
  const details = { requestKey, message, reporter, status, ...(displayName && { displayName }) };
  if (modes.deliveryMode === 'manual' || recall.source.mode === 'manual') {
    return { ...details, manual: true, reason: 'manual' };
  }
  if (status === 'closed' && modes.deliveryMode !== 'approved') {
    return { ...details, manual: true, reason: 'closed' };
  }
  if (reply) {
    const expected = { ...command, actorId: context.actorId, requestKey, issueId, reporter, message,
      recipientsReviewed: true, expiresAt: reply.expiresAt };
    if (!isDeepStrictEqual(reply, expected) || !(Date.parse(reply.expiresAt) > Date.parse(policy.now()))) {
      return { ...details, manual: true, reason: 'project' };
    }
  } else if (!reporterOnlyProjects?.includes(recall.scope.projectKey)) {
    return { ...details, manual: true, reason: 'project' };
  }
  const { recallId, revision, findingId, evidenceRevision, draftId } = command;
  const digest = createHash('sha256').update(JSON.stringify([
    context.installationId, context.actorId, modes.deliveryMode, modes.authorMode, modes.sourceMode,
    recallId, revision, findingId, evidenceRevision, draftId, recall.scope.projectKey,
    recall.source.pageId, recall.source.oldVersion, recall.source.currentVersion, recall.source.affectedVersion,
    requestKey, issueId, audience.serviceDeskId, reporter, displayName, status, audience.workflow, message, reply?.expiresAt
  ])).digest('hex');
  return { ...details, manual: false, digest, audience };
}

/** @param {Policy} policy @param {Approval} args
 * @param {()=>Promise<import('../../contracts/ports.mjs').Reply<'Auth.canReview'>>} reauthorize */
export async function previewDelivery(policy, args, reauthorize) {
  const valid = validateCommand('approve', args.command, args.view);
  if (!valid.ok) return valid;
  const selected = await selection(policy, args);
  if (!selected) return fail('BLOCKED');
  const access = await reauthorize();
  if (!access.ok) return access;
  if (!('digest' in selected)) return ok(selected);
  const id = randomUUID();
  const expires = Date.parse(policy.now()) + minutes * 60000;
  if (!positive(expires)) return fail('BLOCKED');
  await policy.kvs.set('delivery:' + id, { digest: selected.digest, expires },
    { keyPolicy: 'FAIL_IF_EXISTS', ttl: { unit: 'MINUTES', value: minutes } });
  const { requestKey, message, reporter, status, displayName } = selected;
  return ok({ manual: false, requestKey, message, reporter, status, previewId: id, ...(displayName && { displayName }) });
}

/** Require a fresh preview before entering Sender, independently of KVS cleanup.
 * @param {Policy} policy @param {Approval} args @param {string|undefined} id */
async function verifyDelivery(policy, args, id) {
  if (!previewId(id)) return null;
  const stored = await policy.kvs.get('delivery:' + id).catch(() => null);
  if (!ticket(stored)) return null;
  const selected = await selection(policy, args);
  if (!selected || !('digest' in selected) || selected.digest !== stored.digest) return null;
  const expires = Math.min(stored.expires, policy.reply ? Date.parse(policy.reply.expiresAt) : Infinity);
  const current = () => expires > Date.parse(policy.now());
  if (!current()) return null;
  return {
    ...selected.audience, current,
    async matches() {
      const { jsm } = policy;
      const actual = await readAudience(jsm, args.context, selected.requestKey);
      return current() && isDeepStrictEqual(actual, selected.audience);
    }
  };
}

/** Sender still owns the durable reservation, rechecks and outcome journal.
 * Check the audience again inside the writer, after its open-only status read.
 * @param {Policy} policy @param {Approval} args @param {string|undefined} id
 * @param {import('../orchestration/state.js').Dependencies} deps
 * @param {()=>Promise<import('../../contracts/ports.mjs').Reply<'Auth.canReview'>>} allowed
 * @param {import('../../contracts/ports.mjs').Store['claim']} claim
 * @returns {ReturnType<Sender['approve']>} */
export async function sendDelivery(policy, args, id, deps, allowed, claim) {
  const bound = await verifyDelivery(policy, args, id);
  if (!bound) return fail('BLOCKED');
  const { view, context, command } = args;
  const { recall } = view;
  const { reader, store } = deps;
  const { publicReply } = createJsm({
    ...policy.modes, jsm: policy.jsm,
    async canPost() {
      // Role and target access may have changed during the last journal replay.
      const access = await allowed();
      return access.ok && bound.matches();
    }
  });
  return createSender({
    ...deps, store: { ...store, claim },
    writer: {
      async publicReply(entry) {
        if (entry.requestKey !== bound.requestKey || entry.replacement !== recall.source.replacement ||
            !await bound.matches()) return fail('BLOCKED');
        const [pin, current] = await Promise.all([
          checkPin(reader, context, recall.source),
          readThread(reader, context, recall.scope, entry.requestKey)
        ]);
        const seen = view.evidence.filter(item => item.targetId === entry.requestKey);
        if (!pin.ok || !current.ok || current.data.status !== bound.status ||
            !isDeepStrictEqual(current.data.evidence, seen)) return fail('BLOCKED');
        // History and pin reads can take time. Do not send a superseded decision.
        const latest = await store.load({ context, lookup: { recallId: recall.id } });
        if (!latest.ok || !isDeepStrictEqual(latest.data, view) ||
            !validateCommand('approve', command, latest.data).ok || !bound.current()) return fail('BLOCKED');
        return publicReply(entry);
      }
    }
  }).approve(args);
}
