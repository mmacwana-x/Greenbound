import { render } from 'preact';
import { init } from './store.js';
import { App } from './shell.jsx';
import { collectGarbage } from './files.js';
import './app.css';

// Files no note, unit or trash item points to are cleared at startup, when Undo can no longer need them.
init().then(() => { render(<App />, document.getElementById('app')); setTimeout(() => collectGarbage().catch(() => {}), 4000); });
// Ask iPadOS to keep Greenbound's storage, and cache the app for offline use.
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
