import React, { lazy, Suspense } from 'react';

/** @typedef {import('../../contracts/ui.mjs').ViewProps<React.ReactElement>} Props */
/** @typedef {(props:Props)=>React.ReactElement} Feature */
/** @typedef {Record<string, () => Promise<Record<string, Feature>>>} Modules */

/** @param {{name:string, failed?:boolean}} props */
function Placeholder({ name, failed }) {
  return <div className="placeholder">
    <svg width="50" height="50" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <rect x="5" y="8" width="38" height="32" rx="5" fill="#e5eefe" stroke="#8dace3" strokeWidth="1.6"/>
      <path d="M5 17h38M10 12.5h2m3 0h2" stroke="#7297d8" strokeWidth="2"/>
      <rect x="12" y="23" width="24" height="11" rx="2" fill="white" stroke="#4472c5" strokeDasharray="3 2"/>
    </svg>
    <strong>{name} {failed ? 'could not load' : 'is not connected yet'}</strong>
    <code>src/frontend/{name.toLowerCase()}/index.jsx</code>
  </div>;
}

/** @extends {React.Component<{name:string, children:React.ReactNode}, {failed:boolean}>} */
class Boundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <Placeholder name={this.props.name} failed /> : this.props.children;
  }
}

/** @param {Modules} modules @param {string} name @returns {Feature} */
export function slot(modules, name) {
  const load = modules[`/src/frontend/${name.toLowerCase()}/index.jsx`];
  if (!load) return () => <Placeholder name={name} />;
  const Component = lazy(async () => {
    const entry = await load();
    if (typeof entry[name] !== 'function') throw new Error('Missing named component');
    return { default: entry[name] };
  });
  return props => <Boundary name={name}>
    <Suspense fallback={<p role="status">Loading {name}…</p>}>
      <Component {...props} />
    </Suspense>
  </Boundary>;
}

const modules = /** @type {Modules} */ (import.meta.glob('/src/frontend/*/index.jsx'));
export const slots = {
  setup: slot(modules, 'Setup'), review: slot(modules, 'Review'),
  actions: slot(modules, 'Actions'), history: slot(modules, 'History')
};
export const features = { dashboard: slot(modules, 'Dashboard'), ...slots };
