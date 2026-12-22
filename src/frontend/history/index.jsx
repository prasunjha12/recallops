import React, { useEffect, useRef, useState } from 'react';
import * as UI from '@forge/react';
import { results, validateCommand } from '../../../contracts/client.mjs';
import { isView } from '../../../contracts/model.mjs';
import { labelNames, stateNames } from '../review/present.mjs';
import { scanProgress, scanTargets } from './scan.mjs';
import { errorText, eventText, gapText, progress } from './progress.mjs';

/** @typedef {import('../../../contracts/ui.mjs').ViewProps<React.ReactElement>} Props */
/** @typedef {import('../../../contracts/model.mjs').View} View */
/** @typedef {import('../../../contracts/client.mjs').Input<'scan'>} Scan */
/** @typedef {'get'|'scan'|'close'} Operation */

// Type-only reference keeps preview constants out of the native bundle.
/** @type {Pick<typeof import('../../../contracts/ui.mjs').testIds, 'scan'|'close'|'gaps'>} */
const ids = { scan: 'history-scan', close: 'history-close', gaps: 'history-gaps' };
const runLabel = { labelFor: 'history-run', htmlFor: 'history-run' };

// The local UI Kit subset lacks ProgressBar. Keep its accessible label visible everywhere.
const { Box, Button, Heading, Inline, Label, Lozenge, ProgressBar, SectionMessage, Stack, Text, Textfield } = UI;

/** @param {{view:View, state:'scanning'|'interrupted'|'failed'|'complete'|'partial'}} props */
function ScanProgress({ view, state }) {
  const { total, completed, runId } = scanProgress(view);
  // A fresh rescan must not inherit the previous run's completion.
  const saved = !view.nextCursor && state !== 'complete' && state !== 'partial' ? 0 : completed;
  const value = total ? Math.min(saved / total, 1) : 0;
  const labels = {
    scanning: 'Scanning target ' + (saved + 1) + ' of ' + total,
    interrupted: 'Scan interrupted', failed: 'Scan failed',
    complete: 'Scan complete', partial: 'Partial scan'
  };
  const detail = state === 'scanning' || state === 'complete' ? Math.round(value * 100) + '% complete'
    : state === 'partial' && !runId ? '' : saved + ' of ' + total + ' targets processed';
  const description = detail ? labels[state] + ' · ' + detail : labels[state];
  return <Stack space="space.050" testId="history-progress">
    <Text weight="bold">{description}</Text>
    {ProgressBar && detail && <ProgressBar ariaLabel={description} value={value}
      appearance={state === 'complete' ? 'success' : 'default'} />}
  </Stack>;
}

/** @param {{view:View}} props */
function Activity({ view }) {
  const targets = new Map(view.findings.map(f => [f.id, f.targetId]));
  return <Stack space="space.150" testId="history-events">
    <Heading as="h3" size="small">Activity · newest first</Heading>
    {!view.events.length && <Text>No activity recorded yet.</Text>}
    {[...view.events].reverse().map(event => {
      const target = event.findingId && targets.get(event.findingId);
      const when = event.at.slice(0, 16).replace('T', ' ') + ' UTC';
      return <Inline key={event.id} space="space.100" alignBlock="center" shouldWrap testId={'history-event-' + event.action}>
        <Lozenge appearance={event.action === 'posted' || event.action === 'verify' ? 'success' : 'default'}>
          {'Rev ' + event.revision}
        </Lozenge>
        <Text weight="bold">{eventText(event) + (target ? ' · ' + target : '')}</Text>
        {event.action === 'posted' && event.externalId && <Text>{'Comment ' + event.externalId}</Text>}
        <Text color="color.text.subtle">{when + ' · ' + event.actorId}</Text>
      </Inline>;
    })}
  </Stack>;
}

/** @param {Props} props */
export function History({ client, view, onChange, onSelect, navigate }) {
  const current = isView(view) ? view : null;
  const [pending, setPending] = useState(/** @type {Operation | ''} */ (''));
  const [message, setMessage] = useState('');
  const [needsReload, setNeedsReload] = useState(false);
  const [waitUntil, setWaitUntil] = useState(0);
  const [resume, setResume] = useState({ id: '', runId: '' });
  const step = useRef(/** @type {Scan | null} */ (null));
  const active = useRef(/** @type {{revision: number} | null} */ (null));
  const recallId = current?.recall.id;
  // P04 binds the cursor to the last scan event, even if later decisions were saved.
  const savedRunId = current?.nextCursor ? scanProgress(current).runId : undefined;
  const enteredRunId = resume.id === recallId ? resume.runId : '';
  const runId = savedRunId ?? enteredRunId.trim();
  const busy = !!pending || !!waitUntil;
  const retry = step.current;
  const sameStep = retry && retry.recallId === recallId && retry.revision === current?.recall.revision &&
    retry.cursor === current?.nextCursor;

  // A response from an old route or snapshot must never replace a newer recall.
  useEffect(() => {
    setPending('');
    if (recallId) {
      step.current = null;
      setResume({ id: '', runId: '' });
      setNeedsReload(false);
      setWaitUntil(0);
      setMessage('');
    }
    return () => { active.current = null; };
  }, [client, recallId]);
  useEffect(() => {
    if (active.current && current && current.recall.revision > active.current.revision) {
      active.current = null;
      setPending('');
    }
  }, [current]);
  useEffect(() => {
    if (!waitUntil) return;
    const timer = setTimeout(() => {
      setWaitUntil(0);
      setMessage('You can try again now.');
    }, Math.max(0, waitUntil - Date.now()));
    return () => clearTimeout(timer);
  }, [waitUntil]);

  /** @param {Operation} operation */
  async function run(operation) {
    if (active.current || busy || (operation !== 'get' && needsReload)) return;
    const token = { revision: current?.recall.revision ?? 0 };
    active.current = token;
    setPending(operation);
    setMessage('');
    try {
      let reply;
      if (operation === 'get') {
        reply = await client.get(recallId ? { recallId } : { latest: true });
      } else {
        if (!current) return;
        const version = { recallId: current.recall.id, revision: current.recall.revision };
        if (operation === 'close') {
          if (!validateCommand('close', version, current).ok) return;
          reply = await client.close(version);
        } else {
          const id = sameStep ? retry.runId : current.nextCursor ? runId : crypto.randomUUID();
          reply = await scanTargets({
            client, view: current, runId: id, active: () => active.current === token,
            // Keep exactly the unconfirmed step available for a manual retry.
            onCommand: command => { step.current = command; },
            onProgress: saved => {
              token.revision = saved.recall.revision;
              setResume({ id: saved.recall.id, runId: id });
              onChange(saved);
            }
          });
          if (!reply) return;
        }
      }
      if (active.current !== token) return;
      if (!results[operation](reply)) throw new Error();
      if (!reply.ok) {
        const { code, retryAfter } = reply.error;
        if (code === 'DENIED') {
          step.current = null;
          setResume({ id: '', runId: '' });
          onSelect(null);
          onChange(null);
        }
        if (code === 'RETRY' && retryAfter) setWaitUntil(Date.now() + retryAfter * 1000);
        setNeedsReload(operation !== 'scan' || !['PARTIAL', 'RETRY'].includes(code));
        setMessage((operation === 'scan' && code === 'DENIED' ? 'Scan failed. ' : '') + errorText(reply.error));
        return;
      }

      const next = reply.data;
      if (current && next && (next.recall.id !== recallId || next.recall.revision < current.recall.revision ||
          (operation === 'close' && next.recall.revision === current.recall.revision))) throw new Error();
      const run = step.current;
      if (!next?.nextCursor || next.recall.id !== recallId) setResume({ id: '', runId: '' });
      else if (run && next.recall.id === run.recallId) setResume({ id: run.recallId, runId: run.runId });
      step.current = null;
      setNeedsReload(false);
      if (!next) {
        onSelect(null);
        setMessage('No saved recall found.');
      }
      onChange(next);
    } catch {
      if (active.current !== token) return;
      setNeedsReload(operation !== 'scan');
      setMessage(operation === 'scan' ? 'Scan result unavailable. Retry the same step or reload.'
        : 'Could not confirm the saved status. Reload before continuing.');
    } finally {
      if (active.current === token) {
        active.current = null;
        setPending('');
      }
    }
  }

  const notice = message && <SectionMessage appearance="warning" testId="history-message">
    <Text>{message}</Text>
  </SectionMessage>;
  const reload = <Button testId="history-reload" isDisabled={busy} onClick={() => run('get')}>
    {pending === 'get' ? 'Loading…' : current ? 'Reload history' : 'Load latest recall'}
  </Button>;
  if (!current) return <Stack space="space.150" testId="history-empty">
    <Heading as="h2" size="medium">No history loaded</Heading>
    {notice || <Text>Load a saved recall to see its scans and decisions.</Text>}
    <Inline>{reload}</Inline>
  </Stack>;

  const { recall, counts, nextCursor } = current;
  const { open, outstanding, covered, canClose, status, coverage, summary, instruction } = progress(current);
  const scanning = pending === 'scan';
  const scanState = scanning ? 'scanning' : sameStep && needsReload ? 'failed'
    : sameStep || nextCursor ? 'interrupted' : recall.coverage;
  const ready = canClose && !needsReload && !sameStep && !scanning;
  const gaps = recall.gaps.filter(gap => gap !== 'in-progress' && (!scanning || gap !== 'interrupted'));
  const scanLabel = nextCursor ? 'Resume scan' : recall.coverage === 'pending' ? 'Start scan' : 'Rescan';
  return <Stack space="space.250" testId="history-panel">
    <Inline space="space.100" shouldWrap alignBlock="center">
      <Heading as="h2" size="medium">{recall.scope.projectKey + ' · Version ' + recall.source.affectedVersion}</Heading>
      <Lozenge testId="history-status" appearance={!open || ready ? 'success' : 'inprogress'}>
        {scanning ? 'Scanning' : canClose && !ready ? 'Check required' : status}
      </Lozenge>
      <Text color="color.text.subtle">{'Revision ' + recall.revision}</Text>
    </Inline>
    <Box padding="space.150" backgroundColor="color.background.neutral">
      <Stack space="space.100">
        {scanState !== 'pending' && <ScanProgress view={current} state={scanState} />}
        <Inline space="space.150" shouldWrap alignBlock="center">
          {!scanning && !sameStep && <Lozenge appearance={covered ? 'success' : 'moved'} testId="history-coverage">
            {coverage}
          </Lozenge>}
          <Text>{summary}</Text>
        </Inline>
        <Text>{'Posted ' + counts.posted + ' · Pending ' + counts.pending + ' · Blocked ' + counts.blocked +
          ' · Excluded ' + counts.excluded + ' · Corrected ' + counts.corrected + ' · Verified ' + counts.verified}</Text>
        {!covered && (!scanning || gaps.length > 0) && <SectionMessage appearance="warning" testId={ids.gaps} title="Coverage gaps">
          <Box>
            {gaps.map((gap, i) => <Text key={gap}>{(i + 1) + '. ' + gapText(gap) + '. '}</Text>)}
            {!scanning && <Text>{nextCursor ? 'More results are waiting.' : 'Scan the scope to check for remaining work.'}</Text>}
          </Box>
        </SectionMessage>}
        {nextCursor && !scanning && <Stack space="space.050">
          <Label {...runLabel}>Scan run ID</Label>
          <Textfield id="history-run" testId="history-run" value={savedRunId ?? enteredRunId}
            isDisabled={busy || !!sameStep || !!savedRunId}
            onChange={event => setResume({ id: recall.id, runId: event.target.value })} />
          {!needsReload && <Text>{savedRunId ? 'Resume scan to continue from the last saved step.'
            : 'Resume with the original run ID. Keep it if you leave this page.'}</Text>}
        </Stack>}
        {notice}
        <Text testId="history-instruction">{scanning ? 'Keep History open. Each step saves automatically.'
          : needsReload ? 'Reload history to check the saved status.'
          : sameStep ? 'Reload history to check whether the last step was saved.' : instruction}</Text>
        <Inline space="space.100" shouldWrap>
          {open && <Button appearance={ready ? 'default' : 'primary'} testId={ids.scan}
            isDisabled={busy || needsReload || (!!nextCursor && !runId)} onClick={() => run('scan')}>
            {scanning ? 'Scanning…' : sameStep && !nextCursor ? 'Retry scan' : scanLabel}
          </Button>}
          {reload}
          {open && <Button testId={ids.close} appearance={ready ? 'primary' : 'default'}
            isDisabled={!ready || busy} onClick={() => run('close')}>
            {pending === 'close' ? 'Closing…' : 'Close recall'}
          </Button>}
        </Inline>
      </Stack>
    </Box>
    {!!outstanding.length && <Stack space="space.150" testId="history-outstanding">
      <Heading as="h3" size="small">{'Outstanding findings (' + outstanding.length + ')'}</Heading>
      {outstanding.map(f => <Inline key={f.id} space="space.100" shouldWrap alignBlock="center" testId={'history-item-' + f.id}>
        <Button isDisabled={busy} onClick={() => { onSelect(f.id); navigate('/review'); }}>{'Review ' + f.targetId}</Button>
        <Text>{labelNames[f.label]}</Text>
        <Lozenge appearance={stateNames[f.state].appearance}>{stateNames[f.state].text}</Lozenge>
        {f.assignee && <Text>{'Assigned to ' + f.assignee}</Text>}
      </Inline>)}
      {!!counts.blocked && <SectionMessage appearance="warning" title="Delivery needs attention">
        <Box><Text>Check the public history before taking action. Never resend an uncertain reply.</Text></Box>
      </SectionMessage>}
    </Stack>}
    <Activity view={current} />
  </Stack>;
}
