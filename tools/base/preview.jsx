import React, { useEffect, useMemo, useReducer, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { counterKeys, counterTestId, routes, testIds } from '../../contracts/ui.mjs';
import { context, isScenario, observeClient, routeFor, scenarios, startSession } from './session.mjs';
import { features, slots } from './features.jsx';
import { createStub } from './stub.mjs';
import './preview.css';

/** @typedef {import('../../contracts/ui.mjs').Scenario} Scenario */
/** @typedef {import('../../contracts/ui.mjs').Route} Route */
/** @typedef {import('../../contracts/ui.mjs').ViewProps<React.ReactElement>} Props */
const providers = import.meta.glob('/tools/fakes/index.mjs', { eager: true, import: 'createFakes' });
const hasProvider = Object.hasOwn(providers, '/tools/fakes/index.mjs');
/** @type {import('../../contracts/ui.mjs').CreateFakes} */
const factory = /** @type {typeof createStub} */ (hasProvider ? providers['/tools/fakes/index.mjs'] : createStub);

const labels = {
  '/dashboard': 'Dashboard', '/setup': 'Setup', '/review': 'Review',
  '/actions': 'Actions', '/history': 'History', '/journey': 'Journey'
};
const icons = {
  '/dashboard': 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  '/setup': 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  '/review': 'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM16 16l6 6M7 10l2 2 4-4',
  '/actions': 'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 12l3 3 5-6',
  '/history': 'M3 10a9 9 0 1 1 1 7M3 4v6h6M12 7v6l4 2',
  '/journey': 'M7 5h10a3.5 3.5 0 0 1 0 7H7a3.5 3.5 0 0 0 0 7h10M14 16l3 3-3 3M3 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0'
};

/** @param {{path:string}} props */
function Icon({ path }) {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={path}/>
  </svg>;
}

/** @param {{calls:import('../../contracts/ui.mjs').Counters}} props */
function Counters({ calls }) {
  return <aside className="panel">
    <div className="bar"><h2>Call counters</h2><span className="tag">{counterKeys.reduce((sum, key) => sum + calls[key], 0)} total</span></div>
    {['Client', 'Ports'].map(group => <section key={group} className="group">
      <h3>{group}</h3>
      <dl>{counterKeys.filter(key => key.startsWith('Client.') === (group === 'Client')).map(key =>
        <div key={key} className={calls[key] ? 'counted' : ''}>
          <dt>{key}</dt><dd data-testid={counterTestId(key)}>{calls[key]}</dd>
        </div>)}</dl>
    </section>)}
  </aside>;
}

/** @param {{route:Route, scenario:Scenario, navigate:Props['navigate'], restart:(scenario:Scenario)=>void}} options */
function Workspace({ route, scenario, navigate, restart }) {
  const [preview] = useState(() => startSession(factory, scenario));
  const [view, onChange] = useState(preview.view);
  const [selectedId, onSelect] = useState(/** @type {string | null} */ (null));
  const [response, setResponse] = useState('No reads yet');
  const [, refresh] = useReducer(n => n + 1, 0);
  const client = useMemo(() => observeClient(preview.client, refresh), [preview]);
  /** @type {Props} */
  const props = {
    client, view, onChange, selectedId, onSelect, navigate, slots,
    ownerId: view?.recall.ownerId ?? context.actorId,
    sourceMode: scenario === 'manual' ? 'manual' : view?.recall.source.mode ?? 'page',
    deliveryMode: scenario === 'manual' ? 'manual' : 'approved'
  };

  async function readLatest() {
    try {
      const result = await client.get({ latest: true });
      onChange(result.ok ? result.data : null);
      onSelect(null);
      setResponse(result.ok ? (result.data ? 'Loaded' : 'Empty') : result.error.code);
    } catch {
      onChange(null);
      onSelect(null);
      setResponse('Read failed');
    }
  }

  return <main>
    <div className="toolbar">
      <h2>{labels[route]}</h2>
      <div className="controls">
        <label htmlFor="scenario">Scenario</label>
        <select id="scenario" data-testid={testIds.scenario} value={scenario} onChange={event => {
          const next = event.target.value;
          if (isScenario(next)) restart(next);
        }}>
          {Object.entries(scenarios).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <button onClick={() => { preview.reset(); restart(scenario); }}>
          <Icon path={icons['/history']} /> Reset
        </button>
      </div>
    </div>
    <div className="workspace">
      <div className="stack">
        {Object.entries(features).map(([key, Component]) => {
          const path = routeFor('/' + key);
          if (route !== '/journey' && route !== path) return null;
          return <section className="panel" key={key}>
            <div className="bar"><h2>{route === '/journey' ? labels[path] : 'Component preview'}</h2>
              <span className="kit">Mock UI Kit</span></div>
            <div className="slot"><Component {...props} /></div>
          </section>;
        })}
        <section className="panel state">
          <div className="bar"><h2>Fixture state</h2><span className="tag">{hasProvider ? 'v1 fakes' : 'Temporary stub'}</span></div>
          <dl>
            <div><dt>Source</dt><dd>{props.sourceMode}</dd></div>
            <div><dt>Delivery</dt><dd>{props.deliveryMode}</dd></div>
            <div><dt>Revision</dt><dd>{view?.recall.revision ?? '—'}</dd></div>
            <div><dt>Findings</dt><dd>{view?.counts.total ?? '—'}</dd></div>
            <div><dt>Coverage</dt><dd>{view?.recall.coverage ?? '—'}</dd></div>
            <div><dt>Pending</dt><dd>{view?.counts.pending ?? '—'}</dd></div>
            <div><dt>Blocked</dt><dd>{view?.counts.blocked ?? '—'}</dd></div>
            <div><dt>Verified</dt><dd>{view?.counts.verified ?? '—'}</dd></div>
          </dl>
          <div className="inline">
            <button className="primary" onClick={readLatest}>Read latest</button>
            <code>Client.get</code><span role="status">{response}</span>
          </div>
        </section>
        <p className="note">{hasProvider ? 'Synthetic data only.' : 'Using v1 examples until shared fakes are available. Stub writes are blocked.'} No live requests.</p>
      </div>
      <Counters calls={preview.calls} />
    </div>
  </main>;
}

function App() {
  const [route, setRoute] = useState(routeFor(location.pathname));
  const initial = new URLSearchParams(location.search).get('scenario');
  const [scenario, setScenario] = useState(/** @type {Scenario} */ (isScenario(initial) ? initial : 'review'));
  const [generation, reset] = useReducer(n => n + 1, 0);
  useEffect(() => {
    const back = () => setRoute(routeFor(location.pathname));
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  /** @param {Route} path */
  function navigate(path) {
    if (!routes.includes(path)) return;
    history.pushState(null, '', path);
    setRoute(path);
  }

  return <>
    <header>
      <div className="brand">
        <svg aria-hidden="true" width="34" height="34" viewBox="0 0 34 34">
          <rect width="34" height="34" rx="9" fill="#2154d3"/>
          <path d="M8 13l9-5 9 5-9 5z" fill="#fff"/>
          <path d="M8 18l9 5 9-5M8 23l9 5 9-5" stroke="#cedeff" fill="none" strokeWidth="2"/>
        </svg>
        <h1>recallOps</h1><span className="context">Local preview</span>
        <span className="mode">Fixtures only</span><span className="version">v1</span>
      </div>
      <nav aria-label="Preview routes">{routes.map(path =>
        <a href={path} key={path} aria-current={route === path ? 'page' : undefined}
          onClick={event => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigate(path);
          }}><Icon path={icons[path]} />{labels[path]}</a>)}</nav>
    </header>
    <Workspace key={generation} route={route} scenario={scenario} navigate={navigate}
      restart={next => { setScenario(next); reset(); }} />
  </>;
}

createRoot(/** @type {HTMLElement} */ (document.getElementById('root'))).render(<App />);
