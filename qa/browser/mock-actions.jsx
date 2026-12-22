// Only the fixture host can inject this slot. Use the same selectors as U04.
import React, { useState } from 'react';
import { testIds } from '../../contracts/ui.mjs';

export function MockActions({ view, selectedId, client, onChange }) {
  const [preview, setPreview] = useState(false);
  const finding = view.findings.find(f => f.id === selectedId);
  if (!finding) return null;
  const command = { recallId: view.recall.id, revision: view.recall.revision,
    findingId: finding.id, evidenceRevision: finding.evidenceRevision };
  async function apply(response) {
    const result = await response;
    if (!result.ok) throw new Error('Fixture decision rejected');
    onChange(result.data);
  }
  if (finding.label === 'copy') {
    return <button data-testid="actions-verify" onClick={() => apply(client.decide({
      ...command, action: 'verify', reason: 'page-updated'
    }))}>Verify updated page</button>;
  }
  if (finding.state !== 'ready') return null;
  if (!preview) return <button data-testid="actions-review" onClick={() => setPreview(true)}>Review reply</button>;
  return <div data-testid={testIds.preview} className="stack">
    <strong>{'Send this reply to ' + finding.targetId + '?'}</strong>
    <p data-testid="actions-draft">{finding.draft}</p>
    <div className="inline">
      <button data-testid={testIds.approve} onClick={() => apply(client.approve({ ...command, draftId: finding.draftId }))}>
        Approve and send
      </button>
      <button data-testid={testIds.cancel} onClick={() => setPreview(false)}>Cancel</button>
    </div>
  </div>;
}
