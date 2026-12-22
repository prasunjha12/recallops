// U03 check harness. Local fixture preview only; never bundled into Forge.
// Mounts the Review feature against a recall started and scanned on the shared v1 fakes,
// so aliases outside the built-in "review" scenario (E, I, H) can be inspected.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createFakes } from '/tools/fakes/index.mjs';
import { scope, source } from '/fixtures/v1.mjs';
import { Review } from '/src/frontend/review/index.jsx';
import '/tools/base/preview.css';

const params = new URLSearchParams(location.search);
const aliases = /** @type {any[]} */ ((params.get('aliases') ?? 'A,B,E,I,H').split(','));
const context = { installationId: 'u03-harness', actorId: 'reviewer' };
const fakes = createFakes({ scenario: 'empty', context });

async function load() {
  const started = await fakes.client.start({ clientId: 'u03-harness', source: source(), scope: scope(aliases) });
  if (!started.ok) throw new Error(started.error.code);
  let view = started.data;
  let cursor;
  do {
    const result = await fakes.client.scan({ recallId: view.recall.id, revision: view.recall.revision,
      runId: 'u03', ...(cursor && { cursor }) });
    if (!result.ok) throw new Error(result.error.code);
    view = result.data;
    cursor = view.nextCursor;
  } while (cursor);
  if (params.get('case') === 'markup') {
    // Hostile text in a public excerpt must render literally.
    view = structuredClone(view);
    const advice = view.evidence.find(item => item.visibility === 'public');
    if (advice) advice.excerpt = '<img src=x onerror="window.__u03xss=1"><b>bold</b>';
  }
  if (params.get('case') === 'generated-ids') {
    view = structuredClone(view);
    for (const finding of view.findings) finding.id = crypto.randomUUID();
  }
  return view;
}

const view = await load();
const baseline = { ...fakes.calls };
window.__u03 = {
  baseline,
  calls: () => ({ ...fakes.calls }),
  aliases
};

// Uses a hook, like the real actions screen.
function ActionsStub() {
  const [label] = useState('Actions slot (injected)');
  return <div data-testid="harness-actions">{label}</div>;
}

function Harness() {
  const [current, setCurrent] = useState(view);
  const [selectedId, setSelectedId] = useState(/** @type {string | null} */ (null));
  const props = {
    client: fakes.client, view: current, onChange: setCurrent, selectedId, onSelect: setSelectedId,
    navigate: () => {}, ownerId: context.actorId, sourceMode: 'page', deliveryMode: 'approved',
    slots: { actions: ActionsStub }
  };
  return <main>
    <p className="note">U03 harness · synthetic fixtures only · aliases {aliases.join(', ')}</p>
    <section className="panel"><div className="slot"><Review {...props} /></div></section>
  </main>;
}

createRoot(/** @type {HTMLElement} */ (document.getElementById('root'))).render(<Harness />);
