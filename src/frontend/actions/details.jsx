import React, { useId, useState } from 'react';
import { Box, Button, Heading, Inline, Label, SectionMessage, Select, Stack, Text, Textfield } from '@forge/react';
import { correctionText } from '../../../contracts/model.mjs';
import { visibleExcerpt } from '../review/present.mjs';
import { allows, approvedByHand, blockedText, excludeReasons } from './rules.mjs';

/** @typedef {import('../../../contracts/model.mjs').View} View */
/** @typedef {import('../../../contracts/model.mjs').Finding} Finding */
/** @typedef {import('../../../contracts/model.mjs').Action} Action */

// Local copies keep the preview selector out of the Forge bundle. The build check compares them with v1.
const previewId = 'actions-preview';
const approveId = 'actions-approve';
const cancelId = 'actions-cancel';

/** The native Label uses labelFor. The preview's HTML label takes htmlFor. @param {string} id */
const labels = id => ({ labelFor: id, htmlFor: id });

/** Text a person can copy. Never described as sent.
 * @param {{title:string, hint:string, text:string}} props */
function CopyText({ title, hint, text }) {
  return <Box testId="actions-copy" backgroundColor="color.background.neutral" padding="space.150">
    <Stack space="space.100">
      <Heading as="h5" size="xsmall">{title}</Heading>
      <Text testId="actions-copy-text">{text}</Text>
      <Text>{hint}</Text>
    </Stack>
  </Box>;
}

/**
 * Step two of an approval: one request, the replacement and the exact message side by side.
 * @param {{finding:Finding, view:View, draft:string, manual:boolean, openOnly:boolean, busy:boolean, sending:boolean,
 *   audience?:import('./rules.mjs').Audience, onApprove:()=>void, onCancel:()=>void}} props
 */
export function ApprovalPreview({ audience, finding, view, draft, manual, openOnly, busy, sending, onApprove, onCancel }) {
  return <Box testId={previewId} backgroundColor="color.background.neutral" padding="space.150">
    <Stack space="space.150">
      <Heading as="h5" size="small">{manual ? 'Approve this text?' : `Send this reply to ${finding.targetId}?`}</Heading>
      {audience && 'reporter' in audience && <Stack space="space.050">
        <Heading as="h6" size="xsmall">{`${audience.requestKey} · ${audience.status}`}</Heading>
        {audience.displayName && <Text>{audience.displayName}</Text>}
        <Text testId="actions-recipient">{`Verified reporter · ${audience.reporter}`}</Text>
        <Text>No other request participants.</Text>
      </Stack>}
      {audience?.manual && audience.reason !== 'manual' &&
        <SectionMessage appearance="warning" title="Manual follow-up only">
          <Text>{audience.reason === 'closed' ? 'Delivery is limited to open requests. This request is closed.'
            : audience.reason === 'project' ? 'The operator has not enabled delivery for this reply.'
              : 'The app could not verify a single recipient, request status or comment permission. Verify all three in Jira before posting.'}</Text>
        </SectionMessage>}
      <Stack space="space.050">
        <Heading as="h6" size="xsmall">Approved replacement</Heading>
        <Text testId="actions-replacement">{view.recall.source.replacement}</Text>
      </Stack>
      <Stack space="space.050">
        <Heading as="h6" size="xsmall">Exact message</Heading>
        <Text testId="actions-draft">{draft}</Text>
      </Stack>
      <Text>{manual ? `The app will not post it. Before approving, check who can see this reply on ${finding.targetId} in Jira.` :
        `One public reply on ${finding.targetId}. Everyone who can see the request can read it.${
          openOnly ? ' It is sent only if the request is open.' : ''}`}</Text>
      {audience && !manual && <Text>Review again if more than five minutes have passed.</Text>}
      <Inline space="space.100" shouldWrap>
        <Button testId={approveId} appearance="primary" isDisabled={busy} onClick={onApprove}>
          {sending ? (manual ? 'Recording…' : 'Sending…') : manual ? 'Approve text' : 'Approve and send'}
        </Button>
        <Button testId={cancelId} isDisabled={busy} onClick={onCancel}>Cancel</Button>
      </Inline>
    </Stack>
  </Box>;
}

/** What the stored recall says about delivery. Posted appears only with a server-confirmed ID.
 * @param {{view:View, finding:Finding, manual:boolean}} props */
export function DeliveryState({ view, finding, manual }) {
  const text = correctionText(view.recall.source);
  switch (finding.state) {
    case 'posted': return <SectionMessage appearance="success" title="Correction posted" testId="actions-posted">
      <Text>{`Public comment ${finding.publicCommentId} on ${finding.targetId}. This does not show that the customer has read it.`}</Text>
    </SectionMessage>;
    case 'uncertain': return <SectionMessage appearance="warning" title="Delivery uncertain" testId="actions-uncertain">
      <Text>The reply may already be public. Do not send or paste it again. Check for a public reply first.</Text>
    </SectionMessage>;
    case 'blocked': return <Stack space="space.150">
      <SectionMessage appearance="warning" title="Not sent" testId="actions-blocked">
        <Text>{`${blockedText(view, finding)} This finding stays open until someone follows up.`}</Text>
      </SectionMessage>
      <CopyText title="Reply to post yourself" text={text}
        hint={`Verify recipients, permission and workflow in Jira. Check that ${finding.targetId} has no correction yet. After you reply, check for it here.`} />
    </Stack>;
    case 'ready':
      if (!manual) return null;
      if (!approvedByHand(view, finding)) {
        return <CopyText title="Draft reply" text={text} hint="Review and approve this draft before replying in Jira." />;
      }
      return <CopyText title="Approved reply to post yourself" text={text}
        hint={`Check the recipients and confirm there is no correction yet on ${finding.targetId}. Post it as a public reply in Jira, then check for it here.`} />;
    default: return null;
  }
}

/**
 * @param {{view:View, finding:Finding, ownerId:string, busy:boolean,
 *   decide:(action:Action, details?:{assignee?:string, reason?:string})=>void}} props
 */
export function Decisions({ view, finding, ownerId, busy, decide }) {
  const [assignee, setAssignee] = useState(finding.assignee === ownerId ? '' : finding.assignee ?? '');
  const [reason, setReason] = useState(excludeReasons[0]);
  const ownerField = useId();
  const reasonField = useId();
  const can = (/** @type {Action} */ action) => allows(view, finding, action);
  const advice = view.evidence.find(item => finding.evidenceIds.includes(item.evidenceId));
  const excerpt = advice && visibleExcerpt(advice);
  if (!(/** @type {Action[]} */ (['confirm', 'verify', 'assign', 'escalate', 'exclude'])).some(can)) return null;

  return <Stack space="space.200" testId="actions-decisions">
    <Heading as="h5" size="small">{finding.state === 'ready' ? 'Other options' : 'Decide'}</Heading>
    {finding.state === 'ready' && <Text>These withdraw the prepared reply.</Text>}
    {can('confirm') && <Stack space="space.100">
      <Text>{`Agent wrote: ${excerpt ?? 'Text unavailable'}`}</Text>
      <Text>{`Withdrawn advice: ${view.recall.source.oldText}`}</Text>
      <Inline><Button testId="actions-confirm" isDisabled={busy || !excerpt} onClick={() => decide('confirm')}>Same meaning, prepare a reply</Button></Inline>
    </Stack>}
    {can('verify') && <Stack space="space.100">
      <Text>{`Once page ${finding.targetId} has the replacement and no longer has the old advice, verify it.`}</Text>
      <Inline><Button testId="actions-verify" isDisabled={busy} onClick={() => decide('verify')}>Verify updated page</Button></Inline>
    </Stack>}
    {can('assign') && <Stack space="space.100">
      {finding.assignee && <Text testId="actions-assignee">{`Assigned to ${finding.assignee === ownerId ? 'you' : finding.assignee}`}</Text>}
      <Label {...labels(ownerField)}>Owner</Label>
      <Textfield id={ownerField} name="assignee" testId="actions-owner" defaultValue={assignee} isDisabled={busy}
        onChange={event => setAssignee(event.target.value)} />
      <Inline space="space.100" shouldWrap>
        <Button testId="actions-assign" isDisabled={busy || !assignee.trim() || assignee.trim() === finding.assignee}
          onClick={() => decide('assign', { assignee })}>Assign</Button>
        <Button testId="actions-assign-me" isDisabled={busy || finding.assignee === ownerId}
          onClick={() => decide('assign', { assignee: ownerId })}>Assign to me</Button>
      </Inline>
    </Stack>}
    {can('escalate') && <Inline><Button testId="actions-escalate" isDisabled={busy} onClick={() => decide('escalate')}>Escalate for investigation</Button></Inline>}
    {can('exclude') && <Stack space="space.100">
      <Label {...labels(reasonField)}>Reason to exclude</Label>
      <Select id={reasonField} testId="actions-reason" options={[...excludeReasons]} value={reason} isDisabled={busy}
        onChange={option => setReason(excludeReasons.find(item => item.value === option?.value) ?? excludeReasons[0])} />
      <Inline><Button testId="actions-exclude" isDisabled={busy} onClick={() => decide('exclude', { reason: reason.value })}>Exclude</Button></Inline>
    </Stack>}
  </Stack>;
}
