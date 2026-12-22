import React, { useRef, useState } from 'react';
import { Box, Button, Heading, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import { inputs, results } from '../../../contracts/client.mjs';
import { isView } from '../../../contracts/model.mjs';
import { discoveryResult, isSearch, matchesSearch } from '../../discovery/selection.js';
import { CandidateReview, DiscoveryWarning, gaps } from './candidates.jsx';
import { blank, needsVersion, pageFor, prepareStart, recent, scopeFor } from './selection.mjs';
import { Comparison, Field, Targets } from './details.jsx';

/** @import { Candidates, Search } from '../../discovery/selection.js' */
/** @typedef {import('../../../contracts/ui.mjs').ViewProps<React.ReactElement> &
 * {discover?:(query:Search)=>Promise<unknown>}} Props */
/** @typedef {import('../../../contracts/model.mjs').Source} Source */
/** @typedef {'compare'|'start'|'restore'|'discover'} Operation */

// A type-only reference keeps the preview scenario ID out of the Forge bundle.
/** @type {typeof import('../../../contracts/ui.mjs').testIds.start} */
const startId = 'setup-start';

/** @param {Props} props */
export function Setup({ client, view, ownerId, sourceMode, onChange, onSelect, navigate, discover }) {
  const [fields, setFields] = useState(() => ({ ...blank, ...recent() }));
  // Inputs keep their own text. Replacing the form's text needs fresh inputs.
  const [form, setForm] = useState(0);
  const [manualEntry, setManualEntry] = useState(false);
  const manual = sourceMode === 'manual' || manualEntry;
  const [pin, setPin] = useState(/** @type {Source | null} */ (null));
  const [candidates, setCandidates] = useState(/** @type {Candidates | null} */ (null));
  const [warning, setWarning] = useState('');
  const edits = useRef(0);
  const scope = scopeFor(fields, manual);
  const explicit = Boolean(scope.requestKeys.length || scope.pageIds.length);
  const [pending, setPending] = useState('');
  const [message, setMessage] = useState('');
  const [receipt, setReceipt] = useState('');
  const [lastAction, setLastAction] = useState('');
  const [retryAt, setRetryAt] = useState(/** @type {Partial<Record<Operation, number>>} */ ({}));
  const busy = useRef(false);
  const clientId = useRef('');

  /** @param {keyof typeof blank} name @param {string} value */
  function change(name, value) {
    edits.current++;
    setCandidates(null);
    // A stated product version belongs to one page and one withdrawn version of it.
    const selection = name === 'pageId' || name === 'oldVersion';
    if (selection) setPin(null);
    setFields(previous => ({ ...previous, ...(selection && { affectedVersion: '' }), [name]: value }));
    setMessage('');
    clientId.current = '';
  }

  /** @param {typeof blank} next */
  function refill(next) {
    setFields(next);
    setForm(count => count + 1);
  }

  function switchSource() {
    setCandidates(null);
    setWarning('');
    setManualEntry(!manual);
    refill({ ...blank, projectKey: fields.projectKey, requestKeys: fields.requestKeys,
      from: fields.from, to: fields.to });
    setPin(null);
    setMessage('');
    clientId.current = '';
  }

  /** @param {Operation} operation @param {import('../../../contracts/client.mjs').Failure['error']} error */
  function failed(operation, { code, retryAfter }) {
    if (code === 'DENIED') {
      setCandidates(null);
      setWarning('');
      setPin(null);
      refill({ ...blank, ...recent() });
      setReceipt('');
      clientId.current = '';
      onSelect(null);
      onChange(null);
    }
    if (code === 'STALE') setPin(null);
    if (code === 'RETRY' && retryAfter) setRetryAt({ ...retryAt, [operation]: Date.now() + retryAfter * 1000 });
    const advice = {
      DENIED: 'Access denied. Check the IDs and your project and page access. If Confluence is not connected, enter the guidance manually.',
      INVALID: 'Check the page ID, version and scope.',
      BLOCKED: 'Source unavailable. You can enter the guidance manually.',
      PARTIAL: 'The source is incomplete. Check the page or enter the guidance manually.',
      RETRY: retryAfter ? 'Try again in ' + retryAfter + ' seconds.' : 'Try again later.',
      STALE: 'The guidance changed. Compare the versions again.',
      BUSY: 'Another operation is in progress. Restore the latest recall.',
      UNCERTAIN: 'Restore the latest recall to check whether it was created.'
    };
    setMessage(code + ' · ' + (operation === 'discover' && code !== 'RETRY' && code !== 'DENIED'
      ? 'Discovery unavailable. Check your search or enter target IDs manually.' : advice[code]));
  }

  /** @param {Operation} operation */
  async function run(operation) {
    if (busy.current) return;
    setLastAction(operation);
    if (Date.now() < (retryAt[operation] ?? 0)) {
      setMessage('Wait for the rate limit to reset before trying again.');
      return;
    }
    busy.current = true;
    setPending(operation);
    setMessage('');
    try {
      if (operation === 'discover') {
        if (!discover || explicit) return;
        const sourcePageId = pageFor(fields).pageId;
        if (!manual && !sourcePageId) {
          setMessage('Enter the original page ID or link so it can be excluded from copies.');
          return;
        }
        const query = { scope, ...(!manual && { sourcePageId }) };
        if (!isSearch(query)) {
          setMessage('Check the project key, page and space IDs, and dates. The end date must follow the start date.');
          return;
        }
        const before = edits.current;
        const result = await discover(query);
        if (before !== edits.current) return;
        if (!discoveryResult(result)) throw new Error();
        if (!result.ok) return failed(operation, result.error);
        if (!matchesSearch(query, result.data)) return failed(operation, { code: 'STALE' });
        setCandidates(result.data);
        return;
      }

      if (operation === 'compare') {
        setPin(null);
        const page = pageFor(fields);
        if (!inputs.source(page)) {
          setMessage('Enter a page ID and a positive whole number for the withdrawn version.');
          return;
        }
        const result = await client.source(page);
        if (!results.source(result)) throw new Error();
        if (!result.ok) return failed(operation, result.error);
        const source = result.data;
        if (source.mode !== 'page' || source.pageId !== page.pageId || source.oldVersion !== page.oldVersion) {
          return failed(operation, { code: 'STALE' });
        }
        setPin(source);
        return;
      }

      let result;
      if (operation === 'start') {
        // Keep the same ID on a retry of an unchanged form, even after an interrupted response.
        clientId.current ||= crypto.randomUUID();
        const prepared = prepareStart(fields, manual, pin, clientId.current);
        if ('error' in prepared) {
          setMessage(prepared.error);
          return;
        }
        result = await client.start(prepared.input);
        if (!results.start(result)) throw new Error();
      } else {
        result = await client.get({ latest: true });
        if (!results.get(result)) throw new Error();
      }
      if (!result.ok) return failed(operation, result.error);
      onSelect(null);
      onChange(result.data);
      if (!result.data) {
        setReceipt('');
        setMessage('No saved recall found. Set up a new recall below.');
        return;
      }
      // Replace the start action with the saved recall, including on an immediate response.
      setReceipt(operation === 'start' ? 'Recall started' : 'Latest recall restored');
      if (operation === 'restore') setWarning('');
      refill({ ...blank, ...recent() });
      setPin(null);
    } catch {
      setMessage(operation === 'start' ? 'Start could not be confirmed. Restore the latest recall before trying again.' :
        'Could not read the requested information. Try again later.');
    } finally {
      busy.current = false;
      setPending('');
    }
  }

  function newSetup() {
    setWarning('');
    setReceipt('');
    setMessage('');
    setManualEntry(false);
    clientId.current = '';
  }

  const disabled = Boolean(pending || candidates);
  const restore = <Button isDisabled={disabled} onClick={() => run('restore')}>
    {pending === 'restore' ? 'Restoring…' : 'Restore latest'}
  </Button>;
  const notice = message && <SectionMessage appearance="warning" testId="setup-message">
    <Text>{message}</Text>
  </SectionMessage>;

  if (receipt && isView(view)) {
    const { recall } = view;
    const { source, scope } = recall;
    return <Stack space="space.200" testId="setup-receipt">
      <SectionMessage appearance="success" title={receipt}>
        <Box><Text>{recall.id} · Owner {recall.ownerId} · Revision {recall.revision}</Text></Box>
      </SectionMessage>
      <Inline space="space.100">
        <Lozenge>{recall.phase}</Lozenge>
        <Text>Coverage {recall.coverage}</Text>
      </Inline>
      <Comparison source={source} />
      {source.mode === 'manual' && <Text>Reviewer-attested guidance</Text>}
      <Targets scope={scope} manual={source.mode === 'manual'} />
      <DiscoveryWarning message={warning} />
      <Text>From {scope.from} to {scope.to} (exclusive)</Text>
      {notice}
      <Inline space="space.100" shouldWrap>
        <Button appearance="primary" isDisabled={disabled} onClick={() => navigate('/dashboard')}>View dashboard</Button>
        {restore}
        <Button isDisabled={disabled} onClick={newSetup}>New setup</Button>
      </Inline>
    </Stack>;
  }

  /** @param {keyof typeof blank} name @param {string} label @param {string} [hint]
   * @param {'date'|'text'|'multiline'} [type] */
  const field = (name, label, hint, type) => <Field key={name + form} {...{ name, label, hint, type, disabled, change }} value={fields[name]} />;

  return <Stack space="space.250" testId="setup-form">
    <Inline space="space.150" alignBlock="center" shouldWrap>
      <Heading as="h2" size="medium">New recall</Heading>
      <Text>Owner · {ownerId}</Text>
      {restore}
    </Inline>
    {lastAction === 'restore' && notice}
    <Inline space="space.150" alignBlock="center" shouldWrap>
      <Heading as="h3" size="small">{manual ? 'Manual source' : 'Confluence source'}</Heading>
      {sourceMode === 'page' && <Button isDisabled={disabled} onClick={switchSource}>
        {manual ? 'Use Confluence' : 'Enter manually'}
      </Button>}
    </Inline>
    {manual ? <>
      {field('oldText', 'Withdrawn advice', 'Original guidance', 'multiline')}
      {field('replacement', 'Replacement', 'Corrected guidance', 'multiline')}
      {field('affectedVersion', 'Affected version')}
    </> : <>
      <Inline space="space.150" alignBlock="end" shouldWrap>
        {field('pageId', 'Source page ID', 'ID or page link')}
        {field('oldVersion', 'Withdrawn version')}
        <Button isDisabled={disabled} onClick={() => run('compare')}>
          {pending === 'compare' ? 'Comparing…' : 'Compare versions'}
        </Button>
      </Inline>
      {lastAction === 'compare' && notice}
      {pin && <Comparison source={pin} />}
      {needsVersion(pin) && field('affectedVersion', 'Affected version', 'Product version, such as 4.2')}
    </>}
    <Heading as="h3" size="small">Where to look</Heading>
    <Inline space="space.150" shouldWrap>
      {field('projectKey', 'Project key')}
      {!manual && field('spaceId', 'Space ID (optional)', 'Defaults to source space for discovery')}
    </Inline>
    <Inline space="space.150" shouldWrap>
      {field('from', 'From (UTC)', '', 'date')}
      {field('to', 'To (UTC, exclusive)', '', 'date')}
    </Inline>
    {discover && !candidates && <Stack space="space.100">
      <Heading as="h3" size="small">Automatic discovery</Heading>
      <Text>{explicit ? 'Only the IDs below will be scanned. Clear them to run a new search.' :
        'Find up to 10 requests, including closed ones.' + (manual ? ' Jira only.' :
          ' Find up to 5 possible copies in the specified space or the source page’s space.')}</Text>
      <Inline>
        <Button isDisabled={disabled || explicit} onClick={() => run('discover')}>
          {pending === 'discover' ? 'Discovering…' : 'Discover candidates'}
        </Button>
      </Inline>
      {lastAction === 'discover' && notice}
    </Stack>}
    <Inline space="space.150" shouldWrap>
      {field('requestKeys', 'Request keys', 'Max 10, use commas')}
      {!manual && field('pageIds', 'Copy page IDs (optional)', 'IDs or links, max 5')}
    </Inline>
    {candidates ? <CandidateReview result={candidates} cancel={() => setCandidates(null)} apply={selected => {
      refill({ ...fields, requestKeys: selected.requestKeys.join(', '), pageIds: selected.pageIds.join(', '),
        spaceId: selected.spaceId ?? '' });
      setWarning(gaps(candidates));
      setCandidates(null);
      clientId.current = '';
    }} /> : <>
      {explicit && <DiscoveryWarning message={warning} />}
      <Targets scope={scope} manual={manual} />
    </>}
    {manual && <Box><Text>By starting, you confirm the withdrawn advice, replacement and affected version.</Text></Box>}
    {lastAction === 'start' && notice}
    <Inline space="space.150" shouldWrap>
      <Button testId={startId} appearance="primary" isDisabled={disabled} onClick={() => run('start')}>
        {pending === 'start' ? 'Starting…' : 'Start recall'}
      </Button>
      <Text>Starting sends no customer messages.</Text>
    </Inline>
  </Stack>;
}
