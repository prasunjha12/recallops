import React, { useState } from 'react';
import ForgeReconciler, { Button, CodeBlock, Heading, Stack, Text } from '@forge/react';
import { invoke } from '@forge/bridge';
import { message } from '../message.mjs';

const labels = { closedTwin: 'closed disposable twin', openTwin: 'open disposable twin' };

function App() {
  const [read, setRead] = useState(null);
  const [result, setResult] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  async function run(input) {
    setBusy(true);
    setConfirming(null);
    try {
      const response = await invoke('p01Run', input);
      if (input.action === 'read') setRead(response?.ok ? response.data : null);
      setResult(response);
    } catch {
      setRead(null);
      setResult({ ok: false, error: { code: input.action === 'delivery' ? 'UNCERTAIN' : 'BLOCKED' } });
    } finally {
      setBusy(false);
    }
  }
  return (
    <Stack space="space.200">
      <Heading as="h1">recallOps P01 development probes</Heading>
      <Text>Use the authorized synthetic site and the configured agent or restricted account.</Text>
      <Button isDisabled={busy} onClick={() => run({ action: 'read' })}>Run access and read checks</Button>
      {read?.actions?.storage &&
        <Button isDisabled={busy} onClick={() => run({ action: 'storage' })}>Run 20 storage attempts</Button>}
      {read?.actions?.delivery.map(target =>
        <Button key={target} isDisabled={busy} onClick={() => setConfirming(target)}>Review {labels[target]}</Button>)}
      {confirming && <Stack space="space.100">
        <Heading as="h2">Approve one public test reply to the {labels[confirming]}</Heading>
        <Text>{message}</Text>
        <Text>Verify the exact recipient and notification audience in JSM before confirming.</Text>
        <Button appearance="danger" isDisabled={busy}
          onClick={() => run({ action: 'delivery', target: confirming, confirmed: true })}>Approve this reply</Button>
        <Button onClick={() => setConfirming(null)}>Cancel</Button>
      </Stack>}
      {busy && <Text>Probe running…</Text>}
      {result && <CodeBlock language="json" text={JSON.stringify(result, null, 2)} />}
    </Stack>
  );
}

ForgeReconciler.render(<App />);
