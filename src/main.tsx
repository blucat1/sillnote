import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import App from './App';

class Recovery extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="missing page-width">
        <h1>Sillnote couldn’t open this view</h1>
        <p>Reload the workspace to try again. Saved walkthroughs remain in this browser.</p>
        <button
          className="btn blue"
          onClick={() => {
            window.history.replaceState(null, '', '#workspace');
            location.reload();
          }}
        >
          Reload workspace
        </button>
      </main>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <Recovery>
    <App />
  </Recovery>,
);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      /* Online use remains available when offline storage is disabled. */
    });
  });
}
