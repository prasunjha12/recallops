import React, { useRef, useState } from 'react';
import { Button, Heading, Inline, Lozenge, SectionMessage, Stack, Text } from '@forge/react';
import { results } from '../../../contracts/client.mjs';
import { findingReason, isActionable, labelNames, selected, stateNames, targetName } from '../review/present.mjs';
import { ApprovalPreview, Decisions, DeliveryState } from './details.jsx';
import { approval, approvedByHand, decision, deliveryResult, failureText, isManual } from './rules.mjs';

/** @typedef {import('../../../contracts/ui.mjs').ViewProps<React.ReactElement>} Props */
/** @typedef {import('../../../contracts/model.mjs').View} View */
/** @typedef {import('../../../contracts/model.mjs').Finding} Finding */
/** @typedef {import('../../../contracts/model.mjs').Action} Action */
/** @typedef {import('./rules.mjs').Operation} Operation */
/** @typedef {import('../../../contracts/client.mjs').Result<View>} Reply */

const maxBatches = 20;

/**
 * Approve or decide on one finding at a time. Nothing is sent without the second, explicit step,
 * and every result on screen comes from the server's view.
 * @param {Props & {bridge?:typeof import('@forge/bridge').invoke}} props
 */
export function Actions({ bridge, client, view, onChange, selectedId, onSelect, navigate, ownerId, deliveryMode }) {
  const [pending, setPending] = useState(/** @type {Operation | ''} */ (''));
  const [notice, setNotice] = useState(/** @type {{id:string | null, text:string} | null} */ (null));
  const [preview, setPreview] = useState(
    /** @type {{key:string, audience?:import('./rules.mjs').Audience}|null} */ (null));
  const [outdated, setOutdated] = useState(false);
  // A send with an unknown result. Stays locked until a check of the public history completes.
  const [unknown, setUnknown] = useState('');
  const running = useRef(false);

  /** @param {string} recallId @returns {Promise<View | null>} */
  async function refresh(recallId) {
    try {
      const latest = await client.get({ recallId });
      if (!results.get(latest) || !latest.ok || !latest.data) return null;
      onChange(latest.data);
      return latest.data;
    } catch {
      return null;
    }
  }

  /**
   * One operation at a time. A second click while one runs does nothing.
   * @param {Operation} operation @param {View} current @param {Finding} finding
   * @param {() => Promise<Reply>} call @param {(next:View) => string} [done]
   */
  async function run(operation, current, finding, call, done) {
    if (running.current) return;
    running.current = true;
    setPending(operation);
    setNotice(null);
    const recallId = current.recall.id;
    const say = (/** @type {string} */ text) => setNotice(text ? { id: finding.id, text } : null);
    try {
      /** @type {Reply} */
      let reply;
      try {
        reply = await call();
        if (reply.ok && reply.data.recall.id !== recallId) throw new Error('Unexpected recall');
      } catch {
        // No usable answer. For an approval that means a reply may exist.
        reply = { ok: false, error: { code: 'UNCERTAIN' } };
      }
      setPreview(null);
      if (reply.ok) {
        setOutdated(false);
        if (operation === 'check') setUnknown('');
        onChange(reply.data);
        say(done?.(reply.data) ?? '');
        return;
      }
      if (reply.error.code === 'DENIED') {
        onSelect(null);
        onChange(null);
        setNotice({ id: null, text: failureText(operation, reply.error) });
        return;
      }
      if (operation === 'approve' && reply.error.code === 'UNCERTAIN') setUnknown(recallId + '/' + finding.id);
      const latest = await refresh(recallId);
      setOutdated(!latest);
      say(failureText(operation, reply.error) + (latest ? '' : ' The latest version could not be loaded.'));
    } finally {
      running.current = false;
      setPending('');
    }
  }

  /** @template {'approve'|'decide'|'scan'|'get'} M @param {M} method @param {unknown} reply @returns {Reply} */
  function checked(method, reply) {
    if (!results[method](reply)) throw new Error('Invalid response');
    const result = /** @type {import('../../../contracts/client.mjs').Result<View | null>} */ (reply);
    if (result.ok && !result.data) throw new Error('Missing recall');
    return /** @type {Reply} */ (result);
  }

  const empty = notice?.id === null && <SectionMessage appearance="warning" testId="actions-message"><Text>{notice.text}</Text></SectionMessage>;
  if (!view) {
    return <Stack space="space.150" testId="actions-empty">
      {empty}
      <Text>No recall is loaded. Start one, or load the latest from the dashboard.</Text>
      <Inline space="space.100"><Button onClick={() => navigate('/setup')}>Go to setup</Button></Inline>
    </Stack>;
  }

  const finding = selected(view, selectedId);
  if (!finding) {
    return <Stack space="space.150" testId="actions-targets">
      <Heading as="h3" size="small">Choose one finding</Heading>
      {!view.findings.length && <Text>Nothing to act on yet. Run a scan first.</Text>}
      {view.findings.map(item => <Inline key={item.id} space="space.100" alignBlock="center" shouldWrap>
        <Button testId={`actions-target-${item.id}`} onClick={() => onSelect(item.id)}>
          {`${targetName(item)} · ${labelNames[item.label]}`}
        </Button>
        <Lozenge appearance={stateNames[item.state].appearance}>{stateNames[item.state].text}</Lozenge>
      </Inline>)}
    </Stack>;
  }

  const busy = pending !== '';
  const { recall } = view;
  const manual = isManual(view, deliveryMode) || approvedByHand(view, finding);
  const offer = approval(view, finding);
  const locked = unknown === recall.id + '/' + finding.id;
  const open = recall.phase === 'open' && isActionable(finding);
  // A changed draft or revision closes the preview, so an approval always matches what is shown.
  const previewKey = offer && 'command' in offer ? JSON.stringify([deliveryMode, offer.command, finding.targetId, offer.draft]) : '';
  const reviewing = previewKey !== '' && preview?.key === previewKey;
  const checkable = open && (locked || manual || finding.state === 'blocked' || finding.state === 'uncertain') &&
    finding.label !== 'copy';

  /** @param {Action} action @param {{assignee?:string, reason?:string}} [details] */
  const decide = (action, details) => run('decide', view, finding,
    async () => checked('decide', await client.decide(decision(view, finding, action, details))));

  // The native bridge verifies the audience on demand. A response for an old
  // selection or draft cannot enable approval on the current one.
  const review = async () => {
    if (running.current || !offer || !('command' in offer)) return;
    if (!bridge) return setPreview({ key: previewKey });
    running.current = true;
    setPending('review');
    setPreview(null);
    setNotice(null);
    try {
      const reply = await bridge('get', { preview: offer.command, expectedDelivery: deliveryMode });
      if (!deliveryResult(reply)) throw new Error('Invalid review');
      if (!reply.ok) {
        if (reply.error.code === 'DENIED') {
          onSelect(null);
          onChange(null);
          setNotice({ id: null, text: failureText('review', reply.error) });
        } else {
          setOutdated(true);
          setNotice({ id: finding.id, text: failureText('review', reply.error) });
        }
        return;
      }
      const audience = reply.data;
      if (audience.requestKey !== finding.targetId || audience.message !== offer.draft ||
          (!audience.manual && (manual || (deliveryMode === 'open-only' && audience.status !== 'open')))) {
        throw new Error('Review mismatch');
      }
      setPreview({ key: previewKey, audience });
    } catch {
      setNotice({ id: finding.id, text: 'Could not verify this reply. Nothing was sent. Review again.' });
    } finally {
      running.current = false;
      setPending('');
    }
  };

  const approve = () => reviewing && offer && 'command' in offer && run('approve', view, finding,
    async () => {
      if (!bridge) return checked('approve', await client.approve(offer.command));
      const audience = preview?.audience;
      if (!audience) return { ok: false, error: { code: 'BLOCKED' } };
      return checked('approve', await bridge('approve', { command: offer.command, expectedDelivery: deliveryMode,
        ...(audience.manual ? { manualOnly: true } : { previewId: audience.previewId }) }));
    }, next => {
      const after = next.findings.find(item => item.id === finding.id);
      return after && approvedByHand(next, after) ? 'Approval recorded. Nothing was posted.' : '';
    });

  // Reads history again. It can find a reply, but it never sends one.
  const check = () => run('check', view, finding, async () => {
    const runId = crypto.randomUUID();
    let reply = checked('scan', await client.scan({ recallId: recall.id, revision: recall.revision, runId }));
    for (let batch = 1; reply.ok && reply.data.nextCursor && batch < maxBatches; batch++) {
      const { nextCursor: cursor, recall: { revision } } = reply.data;
      onChange(reply.data);
      reply = checked('scan', await client.scan({ recallId: recall.id, revision, runId, cursor }));
    }
    return reply;
  }, next => {
    if (next.recall.coverage !== 'complete') return 'Some history could not be read. Check again later.';
    const after = next.findings.find(item => item.id === finding.id);
    return after && isActionable(after) ? 'No public correction found yet.' : '';
  });

  const reload = () => run('reload', view, finding,
    async () => checked('get', await client.get({ recallId: recall.id })));

  // One level below the review detail heading, where this panel is also embedded.
  return <Stack space="space.200" testId="actions-panel">
    <Inline space="space.100" alignBlock="center" shouldWrap>
      <Heading as="h4" size="small">{targetName(finding)}</Heading>
      <Lozenge appearance={stateNames[finding.state].appearance} testId="actions-state">{stateNames[finding.state].text}</Lozenge>
      <Button testId="actions-back" isDisabled={busy} onClick={() => onSelect(null)}>All findings</Button>
    </Inline>
    {notice?.id === finding.id && <SectionMessage appearance="warning" testId="actions-message"><Text>{notice.text}</Text></SectionMessage>}
    {outdated ? <Inline><Button testId="actions-reload" isDisabled={busy} onClick={reload}>{busy ? 'Loading…' : 'Load latest version'}</Button></Inline> : <>
      <DeliveryState view={view} finding={finding} manual={manual && !locked} />
      {!open && <Text testId="actions-none">{recall.phase === 'closed' ? 'This recall is closed.' : findingReason(finding)}</Text>}
      {offer && 'hold' in offer && <Text testId="actions-hold">{offer.hold}</Text>}
      {previewKey && !locked && !approvedByHand(view, finding) && (reviewing && offer && 'command' in offer
        ? <ApprovalPreview finding={finding} view={view} draft={offer.draft} audience={preview?.audience}
          manual={manual || !!preview?.audience?.manual} openOnly={deliveryMode === 'open-only'}
          busy={busy} sending={pending === 'approve'} onApprove={approve} onCancel={() => setPreview(null)} />
        : <Inline><Button testId="actions-review" appearance="primary" isDisabled={busy} onClick={review}>
          {pending === 'review' ? 'Checking recipients…' : manual ? 'Review and approve text' : 'Review reply'}
        </Button></Inline>)}
      {checkable && (view.nextCursor
        ? <Text>Finish the scan in History to check for a public reply.</Text>
        : <Inline><Button testId="actions-check" isDisabled={busy} onClick={check}>
          {pending === 'check' ? 'Checking…' : 'Check for a public reply'}
        </Button></Inline>)}
      {open && !locked && !reviewing && <Decisions key={`${finding.id}-${finding.assignee ?? ''}`} view={view} finding={finding}
        ownerId={ownerId} busy={busy} decide={decide} />}
    </>}
  </Stack>;
}
