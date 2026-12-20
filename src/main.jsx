import { render } from 'preact';
import { init, flushSave } from './store.js';
import { App } from './shell.jsx';
import { collectGarbage } from './files.js';
import { startSync } from './sync.js';
import { refreshFeeds } from './calendars.jsx';
import './app.css';

// --- Fill the whole screen as a Home Screen app ---
// iPadOS 26 can give an installed web app a viewport shorter than its window (WebKit bug 313800),
// leaving a blurred strip. Size the app to the real window height instead, and re-measure on rotate.
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
if (standalone) document.documentElement.classList.add('standalone');
function fit() {
  const vv = window.visualViewport;
  let h = Math.max(innerHeight, document.documentElement.clientHeight, vv ? vv.height : 0);
  if (standalone && Math.abs(innerWidth - (screen.orientation?.type?.startsWith('portrait') || innerWidth < innerHeight ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height))) < 2) {
    // Full-screen (not in Stage Manager): the window is the whole screen.
    const full = innerWidth < innerHeight ? Math.max(screen.width, screen.height) : Math.min(screen.width, screen.height);
    h = Math.max(h, full);
  }
  document.documentElement.style.setProperty('--app-h', h + 'px');
  if (scrollY || scrollX) scrollTo(0, 0);
}
fit();
addEventListener('resize', fit); visualViewport?.addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 300));

// Files no note, unit or trash item points to are cleared at startup, when Undo can no longer need them.
init().then(() => { render(<App />, document.getElementById('app')); startSync(); setTimeout(refreshFeeds, 6000); setTimeout(() => collectGarbage().catch(() => {}), 4000); });
navigator.storage?.persist?.();

// --- Stay up to date ---
// iPadOS usually resumes a Home Screen app instead of reopening it, so check for a newer version each time
// Greenbound comes back to the front. If there is one, save, then reload into it.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {}));
  const mine = [...document.scripts].map((s) => s.src).find((s) => /assets\/index-.*\.js/.test(s));
  let checking = false, hiddenAt = Date.now();
  const check = async () => {
    if (checking || !navigator.onLine || !mine) return; checking = true;
    try {
      navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {});
      const html = await (await fetch('./?check=' + Date.now(), { cache: 'no-store' })).text();
      const latest = html.match(/assets\/index-[^"']+\.js/)?.[0];
      if (latest && !mine.endsWith(latest)) { await flushSave(); location.reload(); }
    } catch {} finally { checking = false; }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (Date.now() - hiddenAt > 2000) check();
  });
  addEventListener('load', () => setTimeout(check, 3000));
}
