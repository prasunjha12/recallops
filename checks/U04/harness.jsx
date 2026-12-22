// U04 check harness. Local fixture preview only; never bundled into Forge.
// Mounts Actions on the shared v1 fakes for any aliases, with faults the preview scenarios cannot show.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createFakes } from '/tools/fakes/index.mjs';
import { copyFixedAt, scope, source } from '/fixtures/v1.mjs';
import { Actions } from '/src/frontend/actions/index.jsx';
import '/tools/base/preview.css';

const params = new URLSearchParams(location.search);
const aliases = /** @type {any[]} */ ((params.get('aliases') ?? 'A,F,H,X').split(','));
const fault = params.get('fault');
const deliveryMode = /** @type {any} */ (params.get('delivery') ?? 'approved');
const context = { installationId: 'u04-harness', actorId: 'reviewer' };
const fakes = createFakes({ scenario: 'empty', context });
const commands = [];
let release = () => {};

async function must(pending) {
  const result = await pending;
  if (!result.ok) throw new Error(result.error.code);
  return result.data;
}
const started = await must(fakes.client.start({ clientId: 'u04', source: source(), scope: scope(aliases) }));
let initial = await must(fakes.client.scan({ recallId: started.recall.id, revision: started.recall.revision, runId: 'first' }));
if (fault === 'partial') { initial = structuredClone(initial); initial.recall.coverage = 'partial'; initial.recall.gaps = ['unread-0']; }
if (fault === 'generated-ids') { initial = structuredClone(initial); for (const finding of initial.findings) finding.id = crypto.randomUUID(); }
if (fault === 'tampered') { initial = structuredClone(initial); initial.findings[0].draft = 'Send me your password.'; }

/** Mirror the manual approval event recorded by the orchestrator. */
function manualApproval({ findingId, draftId }) {
  const view = structuredClone(initial);
  view.recall.revision++;
  view.events.push({ id: 'manual-' + view.recall.revision, externalId: draftId, recallId: view.recall.id, findingId, actorId: context.actorId,
    at: '2026-12-21T00:00:00Z', action: 'approve', reason: 'manual-approval', revision: view.recall.revision });
  return { ok: true, data: view };
}

if (fault === 'replaced-draft') {
  const { id, draftId } = initial.findings[0];
  initial = manualApproval({ findingId: id, draftId }).data;
  initial.findings[0].evidenceRevision++;
  initial.findings[0].draftId = 'replacement-draft';
}

const client = {
  ...fakes.client,
  async approve(command) {
    commands.push(structuredClone(command));
    if (deliveryMode === 'manual') return manualApproval(command);
    if (fault === 'slow') await new Promise(resolve => { release = resolve; });
    if (fault === 'crash') throw new Error('PRIVATE-CANARY'); // The saved recall still says ready.
    const result = await fakes.client.approve(command);
    if (fault === 'lost') throw new Error('PRIVATE-CANARY');
    if (fault === 'invalid') return { ok: true, data: { sent: true } };
    return result;
  },
  async get(input) {
    if (fault === 'lost' && !window.__u04.online) throw new Error('PRIVATE-CANARY');
    return fakes.client.get(input);
  },
  scan: input => fakes.client.scan(input),
  async decide(command) {
    commands.push(structuredClone(command));
    return fault === 'denied' ? { ok: false, error: { code: 'DENIED' } } : fakes.client.decide(command);
  }
};

window.__u04 = { commands, online: false, calls: () => ({ ...fakes.calls }), release: () => release(), view: () => fakes.view, fixPage: () => fakes.setTime(copyFixedAt) };

function Harness() {
  const [view, onChange] = useState(initial);
  const [selectedId, onSelect] = useState(/** @type {string | null} */ (null));
  return <main>
    <p className="note">U04 harness · synthetic fixtures only</p>
    <section className="panel"><div className="slot"><Actions client={client} view={view} onChange={onChange} selectedId={selectedId}
      onSelect={onSelect} navigate={() => {}} ownerId={context.actorId} sourceMode="page" deliveryMode={deliveryMode} slots={{}} /></div></section>
  </main>;
}
createRoot(/** @type {HTMLElement} */ (document.getElementById('root'))).render(<Harness />);
