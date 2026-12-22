import React, { useEffect, useMemo, useState } from 'react';
import ForgeReconciler, { Button, Inline, SectionMessage, Stack, Text, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';
import { oneOf, shape } from '../../contracts/schema.mjs';
import { isFailure, results } from '../../contracts/client.mjs';
import { DashboardRoute } from './dashboard/index.jsx';
import { Setup } from './setup/index.jsx';
import { Review } from './review/index.jsx';
import { Actions } from './actions/index.jsx';
import { History } from './history/index.jsx';

/** @import { Client, Input, Method, Output } from '../../contracts/client.mjs' */
/** @import { Route, ViewProps } from '../../contracts/ui.mjs' */
/** @import { View } from '../../contracts/model.mjs' */

const initialResponse = shape({
  result: results.get, sourceMode: oneOf('manual', 'page'), deliveryMode: oneOf('manual', 'open-only', 'approved')
});
/** @typedef {Pick<ViewProps, 'sourceMode'|'deliveryMode'>} Presentation */

/** @template {Method} M @param {M} method @param {Input<M>} command @param {Presentation['deliveryMode']} [expectedDelivery] @returns {Promise<Output<M>>} */
async function call(method, command, expectedDelivery) {
  const reply = await invoke(method, expectedDelivery ? { command, expectedDelivery } : command);
  if (!results[method](reply)) throw new Error('Invalid recall response');
  return /** @type {Output<M>} */ (reply);
}

/** @param {Presentation['deliveryMode']} deliveryMode @returns {Client} */
const makeClient = deliveryMode => ({
  source: command => call('source', command),
  start: command => call('start', command),
  get: command => call('get', command),
  scan: command => call('scan', command),
  decide: command => call('decide', command),
  approve: command => call('approve', command, deliveryMode),
  close: command => call('close', command)
});

/** @param {ViewProps<React.ReactElement>} props */
function ConnectedSetup(props) {
  return <Setup {...props} discover={query => invoke('discover', query)} />;
}

/** @param {ViewProps<React.ReactElement>} props */
const NativeActions = props => <Actions {...props} bridge={invoke} />;
const slots = { setup: ConnectedSetup, review: Review, actions: NativeActions, history: History };
const tabs = /** @type {const} */ ([
  ['/dashboard', 'Dashboard'], ['/setup', 'Setup'], ['/review', 'Review'], ['/history', 'History']
]);

export function Workspace() {
  const [presentation, setPresentation] = useState(/** @type {Presentation|null} */ (null));
  const client = useMemo(() => presentation && makeClient(presentation.deliveryMode), [presentation]);
  const product = useProductContext();
  const [route, setRoute] = useState(/** @type {Exclude<Route,'/journey'>} */ ('/dashboard'));
  const [view, setView] = useState(/** @type {View|null} */ (null));
  const [selectedId, onSelect] = useState(/** @type {string|null} */ (null));
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    invoke('get', { command: { latest: true } }).then(reply => {
      if (!active) return;
      if (!initialResponse(reply) || !reply.result.ok) {
        setStatus(isFailure(reply) ? reply.error.code : 'unavailable');
        return;
      }
      setPresentation({ sourceMode: reply.sourceMode, deliveryMode: reply.deliveryMode });
      setView(reply.result.data);
      setStatus('ready');
    }, () => { if (active) setStatus('unavailable'); });
    return () => { active = false; };
  }, [attempt]);

  /** @param {View|null} next */
  function onChange(next) {
    if (!next || next.recall.id !== view?.recall.id) onSelect(null);
    setView(current => next && current?.recall.id === next.recall.id &&
      current.recall.revision > next.recall.revision ? current : next);
  }

  return <Stack space="space.250">
    {status === 'loading' ? <Text>Loading your latest recall…</Text> : status !== 'ready' || !presentation || !client ?
      <SectionMessage appearance="warning" title="Recall unavailable">
        <Text>{status === 'BLOCKED' ? 'This installation\u2019s settings could not be used. Contact the app administrator.'
          : status === 'DENIED' ? 'Access denied. Check your project permissions. recallOps needs a Jira Service Management agent who can open a service project.'
            : 'Could not load your latest recall. Try again later.'}</Text>
        <Button onClick={() => { setStatus('loading'); setAttempt(attempt + 1); }}>Reload</Button>
      </SectionMessage> : <>
        <Inline space="space.100" shouldWrap>
          {tabs.map(([path, label]) => <Button key={path} isSelected={route === path}
            onClick={() => setRoute(path)}>{label}</Button>)}
        </Inline>
        {route === '/history' && view && <Text>Scan coverage applies only to the selected request keys and page IDs.</Text>}
        <DashboardRoute {...{ route, view, client, onChange, selectedId, onSelect, ...presentation, slots }}
          ownerId={view?.recall.ownerId ?? product?.accountId ?? 'Current user'}
          navigate={path => setRoute(path === '/journey' ? '/dashboard' : path)} />
      </>}
  </Stack>;
}

ForgeReconciler.render(<React.StrictMode><Workspace /></React.StrictMode>);
