// Local Playwright host. The isolated F03 world lives in the test process across hard reloads.
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { methods } from '../../contracts/client.mjs';
import { DashboardRoute } from '../../src/frontend/dashboard/index.jsx';
import { Setup } from '../../src/frontend/setup/index.jsx';
import { Review } from '../../src/frontend/review/index.jsx';
import { History } from '../../src/frontend/history/index.jsx';
import { MockActions } from './mock-actions.jsx';
import '../../tools/base/preview.css';

const modules = import.meta.glob('/src/frontend/actions/index.jsx', { eager: true });
const useMock = new URLSearchParams(location.search).get('actions') === 'mock';
const Actions = useMock ? MockActions : modules['/src/frontend/actions/index.jsx']?.Actions;
if (!Actions || !window.u05Client) throw new Error('Start the fixture journey through Playwright with the selected slot.');
const client = Object.fromEntries(methods.map(key => [key, input => window.u05Client(key, input)]));
const slots = { setup: Setup, review: Review, history: History, actions: props => <Actions {...props} /> };
const initial = await client.get({ latest: true });

function Workspace() {
  const [view, onChange] = useState(initial.ok ? initial.data : null);
  const [selectedId, onSelect] = useState(null);
  const [route, setRoute] = useState(location.hash.slice(1) || '/dashboard');
  function navigate(path) {
    location.hash = path;
    setRoute(path);
  }
  return <>
    <header>
      <div className="brand">
        <h1>recallOps</h1><span className="mode" data-testid="action-mode">{useMock ? 'Mock actions' : 'U04 actions'}</span>
      </div>
      <nav aria-label="Fixture routes">
        {['Dashboard', 'Setup', 'Review', 'History'].map(name => {
          const path = '/' + name.toLowerCase();
          return <a key={path} href={'#' + path} aria-current={path === route ? 'page' : undefined}
            onClick={e => { e.preventDefault(); navigate(path); }}>{name}</a>;
        })}
      </nav>
    </header>
    <main>
      <div className="toolbar"><h2>{route === '/history' ? 'Recall history' : 'Fixture journey'}</h2>
        <span className="note">Synthetic records only · v1</span></div>
      <section className="panel"><div className="slot">
        <DashboardRoute {...{ route, client, view, onChange, selectedId, onSelect, navigate, slots }}
          ownerId="reviewer" sourceMode="page" deliveryMode="approved" />
      </div></section>
    </main>
  </>;
}

createRoot(document.getElementById('root')).render(<Workspace />);
