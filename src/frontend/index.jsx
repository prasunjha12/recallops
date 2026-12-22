import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Button, Heading, Inline, SectionMessage, Stack, Text, useProductContext } from '@forge/react';
import { invoke } from '@forge/bridge';
import { results } from '../../contracts/client.mjs';
import { DashboardRoute } from './dashboard/index.jsx';
import { Setup } from './setup/index.jsx';
import { Review } from './review/index.jsx';
import { Actions } from './actions/index.jsx';
import { History } from './history/index.jsx';

/** @import { Client, Input, Method, Output } from '../../contracts/client.mjs' */
/** @import { Route, ViewProps } from '../../contracts/ui.mjs' */
/** @import { View } from '../../contracts/model.mjs' */

/** @template {Method} M @param {M} method @param {Input<M>} command @returns {Promise<Output<M>>} */
async function call(method, command) {
  const reply = await invoke(method, command);
  if (!results[method](reply)) throw new Error('Invalid recall response');
  return /** @type {Output<M>} */ (reply);
}

/** @type {Client} */
const client = {
  source: command => call('source', command),
  start: command => call('start', command),
  get: command => call('get', command),
  scan: command => call('scan', command),
  decide: command => call('decide', command),
  approve: command => call('approve', command),
  close: command => call('close', command)
};

const slots = { setup: Setup, review: Review, actions: Actions, history: History };
const tabs = /** @type {const} */ ([
  ['/dashboard', 'Dashboard'], ['/setup', 'Setup'], ['/review', 'Review'], ['/history', 'History']
]);

/** Presentation only. Server authorization and delivery policy are independent.
 * @param {Pick<ViewProps,'sourceMode'|'deliveryMode'>} props */
export function Workspace({ sourceMode, deliveryMode }) {
  const product = useProductContext();
  const [route, setRoute] = useState(/** @type {Exclude<Route,'/journey'>} */ ('/dashboard'));
  const [view, setView] = useState(/** @type {View|null} */ (null));
  const [selectedId, onSelect] = useState(/** @type {string|null} */ (null));
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let active = true;
    client.get({ latest: true }).then(reply => {
      if (!active) return;
      if (reply.ok) setView(reply.data);
      setStatus(reply.ok ? 'ready' : reply.error.code);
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
    <Heading as="h1" size="large">recallOps</Heading>
    {status === 'loading' ? <Text>Loading your latest recall…</Text> : status !== 'ready' ?
      <SectionMessage appearance="warning" title="Recall unavailable">
        <Text>{status === 'BLOCKED' ? 'This installation is waiting for configuration and permission checks.'
          : status === 'DENIED' ? 'Access denied. Check your project permissions.'
            : 'Could not load your latest recall. Try again later.'}</Text>
        <Button onClick={() => { setStatus('loading'); setAttempt(attempt + 1); }}>Reload</Button>
      </SectionMessage> : <>
        <Inline space="space.100" shouldWrap>
          {tabs.map(([path, label]) => <Button key={path} isSelected={route === path}
            onClick={() => setRoute(path)}>{label}</Button>)}
        </Inline>
        <DashboardRoute {...{ route, view, client, onChange, selectedId, onSelect, sourceMode, deliveryMode, slots }}
          ownerId={view?.recall.ownerId ?? product?.accountId ?? 'Current user'}
          navigate={path => setRoute(path === '/journey' ? '/dashboard' : path)} />
      </>}
  </Stack>;
}

// Keep presentation conservative until P01 confirms the installed modes.
ForgeReconciler.render(<React.StrictMode><Workspace sourceMode="manual" deliveryMode="manual" /></React.StrictMode>);
