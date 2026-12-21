import React, { useState } from 'react';
import { Box, Button, Heading, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import { results } from '../../../contracts/client.mjs';
import { dashboardTheme as theme } from '../theme/dashboard.js';
import { summarize } from './summary.mjs';

/** @typedef {import('../../../contracts/ui.mjs').ViewProps<React.ReactElement>} Props */

// Importing the UI constants at runtime also bundles the forbidden preview selector.
// The isolated production build check verifies this value against the v1 contract.
const resumeTestId = 'dashboard-resume';

/** @param {Props} props */
function EmptyRecall({ client, onChange, onSelect, navigate }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  async function load() {
    setLoading(true);
    setMessage('');
    try {
      const result = await client.get({ latest: true });
      if (!results.get(result)) throw new Error('Invalid response');
      if (!result.ok) {
        setMessage(result.error.code === 'DENIED' ? 'Access denied. Check your project permissions.' :
          'Unable to load the latest recall. Try again later.');
      } else if (!result.data) {
        setMessage('No recall found. Start one to check for outdated guidance.');
      } else {
        onSelect(null);
        onChange(result.data);
      }
    } catch {
      setMessage('Unable to load the latest recall. Try again later.');
    } finally {
      setLoading(false);
    }
  }

  return <Stack space={theme.section} testId="dashboard-empty">
    <Heading size="medium" as="h2">No recall loaded</Heading>
    <Text>Choose the outdated guidance and where to look for copies, or load your latest recall.</Text>
    <Inline space={theme.group} shouldWrap>
      <Button appearance="primary" isDisabled={loading} onClick={() => {
        onSelect(null);
        navigate('/setup');
      }}>Start a recall</Button>
      <Button isDisabled={loading} onClick={load}>{loading ? 'Loading…' : 'Load latest recall'}</Button>
    </Inline>
    {message && <SectionMessage><Text>{message}</Text></SectionMessage>}
  </Stack>;
}

/** @param {Props} props */
export function Dashboard(props) {
  const { view, selectedId, onSelect, navigate } = props;
  if (!view) return <EmptyRecall {...props} />;

  const { counts, recall, nextCursor } = view;
  const { status, progress, coverage, covered, closed, nextId, resumeLabel } = summarize(view, selectedId);
  const appearance = closed ? theme.closed : counts.blocked || !covered ? theme.attention : theme.active;
  const showReview = nextId !== null;
  function resume() {
    onSelect(nextId);
    navigate(showReview ? '/review' : '/history');
  }

  return <Stack space={theme.section} testId="dashboard-recall">
    <Inline space={theme.group} alignBlock="center" shouldWrap>
      <Lozenge appearance={appearance}>{status}</Lozenge>
      <Heading size="medium" as="h2">{`${recall.scope.projectKey} · Version ${recall.source.affectedVersion}`}</Heading>
    </Inline>
    <Text>{`Recall ${recall.id} · Owner ${recall.ownerId} · Revision ${recall.revision}`}</Text>
    <Box padding={theme.inset} backgroundColor={theme.surface}>
      <Stack space={theme.group}>
        <Heading size="small" as="h3">{progress}</Heading>
        <Inline space={theme.section} shouldWrap>
          <Text testId="dashboard-pending">{`Pending ${counts.pending}`}</Text>
          <Text testId="dashboard-blocked">{`Blocked ${counts.blocked}`}</Text>
          <Text testId="dashboard-excluded">{`Excluded ${counts.excluded}`}</Text>
        </Inline>
        <Text>{`Posted ${counts.posted} · Already corrected ${counts.corrected} · Verified ${counts.verified}`}</Text>
      </Stack>
    </Box>
    {covered ? <Text>{coverage}</Text> :
      <SectionMessage appearance="warning">
        <Text>{[coverage, ...recall.gaps, nextCursor ? 'More results to scan' : 'Check scan history'].join(' · ')}</Text>
      </SectionMessage>}
    {counts.blocked > 0 && <Text>Check blocked deliveries before taking action. Never resend an unconfirmed reply.</Text>}
    <Inline space={theme.group} shouldWrap>
      <Button appearance="primary" testId={resumeTestId} onClick={resume}>
        {resumeLabel}
      </Button>
      {showReview && <Button onClick={() => navigate('/history')}>
        {covered ? 'View history' : 'Review scan gaps'}
      </Button>}
      {closed && <Button onClick={() => { onSelect(null); navigate('/setup'); }}>Start a recall</Button>}
    </Inline>
  </Stack>;
}

const slotNames = /** @type {const} */ ({
  '/setup': 'setup', '/review': 'review', '/actions': 'actions', '/history': 'history'
});

/**
 * Optional outlet for the native host. The preview shell already mounts its own routes.
 * @param {Props & {route: Exclude<import('../../../contracts/ui.mjs').Route, '/journey'>}} props
 */
export function DashboardRoute({ route, ...props }) {
  if (route === '/dashboard') return <Dashboard {...props} />;
  const key = slotNames[route];
  const Slot = props.slots[key];
  return <Stack space={theme.section}>
    <Button onClick={() => props.navigate('/dashboard')}>Back to dashboard</Button>
    {Slot ? <Slot {...props} /> : <Text>{`The ${key} screen is not connected yet.`}</Text>}
  </Stack>;
}
