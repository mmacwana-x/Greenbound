import { render } from 'preact';
import { init } from './store.js';
import { App } from './shell.jsx';
import './app.css';

init().then(() => render(<App />, document.getElementById('app')));
// Ask iPadOS to keep Greenbound's storage, and cache the app for offline use.
navigator.storage?.persist?.();
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
