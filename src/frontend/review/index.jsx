import React, { useState } from 'react';
import { Box, Button, Heading, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import {
  applyFilter, evidenceMeta, evidenceRole, filterCounts, filterNames, isActionable, isUrgent,
  labelNames, ordered, reasonText, selected, sourceMeta, stateNames, visibleExcerpt
} from './present.mjs';

/** @typedef {import('../../../contracts/ui.mjs').ViewProps<React.ReactElement>} Props */
/** @typedef {import('../../../contracts/model.mjs').Finding} Finding */
/** @typedef {import('../../../contracts/model.mjs').Evidence} Evidence */
/** @typedef {import('../../../contracts/model.mjs').View} View */
/** @typedef {import('./present.mjs').Filter} Filter */

// Local copies keep the preview selector out of the Forge bundle. The build check compares them with v1.
const queueId = 'review-queue';
const detailId = 'review-detail';

const filters = /** @type {Filter[]} */ (['all', 'review', 'excluded', 'resolved']);

/** @param {{finding:Finding, prefix:string}} props */
function Badges({ finding, prefix }) {
  const state = stateNames[finding.state];
  return <Inline space="space.100" shouldWrap>
    <Lozenge appearance={state.appearance} testId={`${prefix}-state-${finding.id}`}>{state.text}</Lozenge>
    {isUrgent(finding) && <Lozenge appearance="removed" isBold testId={`${prefix}-urgent-${finding.id}`}>Urgent</Lozenge>}
  </Inline>;
}

/** @param {{finding:Finding, item:Evidence | undefined, index:number}} props */
function EvidenceItem({ finding, item, index }) {
  const id = finding.evidenceIds[index];
  if (!item) {
    return <Box testId={`review-evidence-${id}`}>
      <Text>Evidence {id} is unavailable. Keep this finding under review.</Text>
    </Box>;
  }
  const excerpt = visibleExcerpt(item);
  return <Box testId={`review-evidence-${item.evidenceId}`}>
    <Stack space="space.050">
      <Heading as="h4" size="xsmall">{evidenceRole(finding, index)}</Heading>
      <Text testId={`review-meta-${item.evidenceId}`}>{evidenceMeta(item)}</Text>
      {excerpt === null
        ? <Text testId={`review-withheld-${item.evidenceId}`}>Content withheld. Internal or unpermitted text is never shown.</Text>
        : <Text testId={`review-excerpt-${item.evidenceId}`}>{excerpt}</Text>}
    </Stack>
  </Box>;
}

/** @param {{props:Props, view:View, finding:Finding}} options */
function Detail({ props, view, finding }) {
  const { source } = view.recall;
  // Rendered as a component, because a connected actions screen keeps its own state.
  const ActionSlot = props.slots.actions;
  const byId = new Map(view.evidence.map(item => [item.evidenceId, item]));
  return <Stack space="space.200">
    <Heading as="h3" size="small">{finding.id} · {finding.targetId}</Heading>
    <Inline space="space.100" shouldWrap>
      <Lozenge appearance="default">{labelNames[finding.label]}</Lozenge>
      <Badges finding={finding} prefix="review-detail" />
    </Inline>
    <Text testId="review-reason">{reasonText(finding.reason)}</Text>
    {isUrgent(finding) && <SectionMessage appearance="error" title="Urgent: customer reported impact" testId="review-urgent">
      <Text>Escalate for investigation before any outreach.</Text>
    </SectionMessage>}
    {finding.label === 'corrected' && <SectionMessage appearance="information" title="Repeat outreach suppressed" testId="review-suppressed">
      <Text>Both public messages are shown. No new correction will be drafted.</Text>
    </SectionMessage>}
    {finding.label === 'internal' && <SectionMessage appearance="warning" title="Internal note only" testId="review-internal">
      <Text>Content withheld. No public draft is created for internal notes.</Text>
    </SectionMessage>}
    <Stack space="space.100" testId="review-source">
      <Heading as="h4" size="xsmall">Withdrawn instruction</Heading>
      <Text testId="review-source-meta">{sourceMeta(source)}</Text>
      <Text testId="review-source-old">{source.oldText}</Text>
      <Heading as="h4" size="xsmall">Approved replacement</Heading>
      <Text testId="review-source-new">{source.replacement}</Text>
    </Stack>
    <Stack space="space.150" testId="review-evidence">
      <Heading as="h4" size="xsmall">Evidence ({finding.evidenceIds.length})</Heading>
      {finding.evidenceIds.map((id, index) =>
        <EvidenceItem key={id} finding={finding} item={byId.get(id)} index={index} />)}
    </Stack>
    {isActionable(finding) && ActionSlot
      ? <Box testId="review-action-slot"><ActionSlot {...props} /></Box>
      : <Text testId="review-no-actions">{isActionable(finding) ? 'Actions are not connected yet.' : 'No action needed for this finding.'}</Text>}
  </Stack>;
}

/**
 * Filterable review queue with an evidence detail panel. Selecting a row only calls onSelect.
 * @param {Props} props
 */
export function Review(props) {
  const { view, selectedId, onSelect, navigate } = props;
  const [filter, setFilter] = useState(/** @type {Filter} */ ('all'));
  if (!view) {
    return <Box testId={queueId}>
      <Stack space="space.150">
        <SectionMessage appearance="information" title="No recall to review">
          <Text>Start a recall from a withdrawn instruction to see findings here.</Text>
        </SectionMessage>
        <Button onClick={() => navigate('/setup')}>Go to setup</Button>
      </Stack>
    </Box>;
  }
  const counts = filterCounts(view.findings);
  const rows = ordered(applyFilter(view.findings, filter));
  const current = selected(view, selectedId);
  return <Stack space="space.300">
    <Box testId={queueId}>
      <Stack space="space.150">
        <Heading as="h3" size="small">Review queue</Heading>
        <Inline space="space.100" shouldWrap testId="review-filters">
          {filters.map(key => <Button key={key} testId={`review-filter-${key}`} isSelected={filter === key}
            appearance={filter === key ? 'primary' : 'default'}
            onClick={() => setFilter(key)}>{`${filterNames[key]} (${counts[key]})`}</Button>)}
        </Inline>
        <Text testId="review-showing">{`Showing ${filterNames[filter]}: ${rows.length} of ${counts.all}`}</Text>
        {rows.length === 0 && <Text testId="review-empty">No findings match this filter.</Text>}
        {rows.map(finding => <Box key={finding.id} testId={`review-item-${finding.id}`}>
          <Inline space="space.100" alignBlock="center" shouldWrap>
            <Button testId={`review-row-${finding.id}`} isSelected={current?.id === finding.id}
              onClick={() => onSelect(finding.id)}>
              {`${finding.id} · ${finding.targetId} · ${labelNames[finding.label]}`}
            </Button>
            <Badges finding={finding} prefix="review" />
            {current?.id === finding.id && <Lozenge appearance="new" testId="review-selected">Selected</Lozenge>}
          </Inline>
        </Box>)}
      </Stack>
    </Box>
    <Box testId={detailId}>
      {current
        ? <Detail props={props} view={view} finding={current} />
        : <Text>Select a finding to compare its evidence.</Text>}
    </Box>
  </Stack>;
}
