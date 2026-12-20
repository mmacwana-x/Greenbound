// Settings › Account: sign in with your own OneDrive or Google Drive, set a sync passphrase, see sync status.
import { useEffect, useState } from 'preact/hooks';
import { Icon, toast } from './ui.jsx';
import { syncState, onSync, signIn, signOut, setPassphrase, syncNow, providerName, appIdFor, setAppId, mockAvailable } from './sync.js';

const ago = (t) => { if (!t) return ''; const s = Math.round((Date.now() - t) / 1000); return s < 10 ? 'just now' : s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(t).toLocaleString([], { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' }); };

export function useSync() {
  const [st, set] = useState({ ...syncState });
  useEffect(() => onSync(set), []);
  return st;
}

export function AccountSettings({ Row }) {
  const st = useSync();
  const a = st.account;
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false);
  const go = async (p) => { try { setBusy(true); await signIn(p); } catch (e) { toast(e.message); setSetup(true); } finally { setBusy(false); } };

  if (!a) return (
    <div class="rows">
      <div class="acct-hero">
        <span class="acct-mark"><Icon d="cloud" size={26} /></span>
        <div>
          <h3 class="serif">Your work, on all your devices</h3>
          <p class="note">Sign in with your own cloud. Greenbound keeps everything on this device and saves an encrypted copy to a hidden Greenbound folder there. Nobody else, including Microsoft, Google or Greenbound, can read it.</p>
        </div>
      </div>
      <div class="acct-providers">
        <button class="acct-btn" disabled={busy} onClick={() => go('onedrive')}><span class="acct-logo ms" aria-hidden="true"><i /><i /><i /><i /></span>Continue with OneDrive</button>
        <button class="acct-btn" disabled={busy} onClick={() => go('gdrive')}><span class="acct-logo g" aria-hidden="true">G</span>Continue with Google Drive</button>
        {mockAvailable() && <button class="acct-btn" onClick={() => go('mock')}><Icon d="sync" size={18} />Test folder</button>}
      </div>
      <Row name="Without signing in" note="Everything stays on this device only. Use Copy and Paste in General to move work between Safari and the Home Screen app." />
      <SetupIds open={setup} setOpen={setSetup} Row={Row} />
    </div>
  );

  return (
    <div class="rows">
      <div class="acct-card">
        <span class="acct-avatar" aria-hidden="true">{(a.name || a.email || '?').slice(0, 1).toUpperCase()}</span>
        <div class="grow" style={{ minWidth: 0 }}>
          <div class="acct-name">{a.name || a.email}</div>
          <div class="note">{a.email ? `${a.email}, ` : ''}{providerName(a.provider)}</div>
        </div>
        <SyncBadge st={st} />
      </div>
      {st.phase === 'needs-pass' || st.phase === 'checking' ? <Passphrase st={st} /> : <>
        <Row name="Sync" note={status(st)}>
          {st.phase === 'signed-out'
            ? <button class="btn sm primary" onClick={() => go(a.provider)}>Sign in again</button>
            : <button class="ib" aria-label="Sync now" title="Sync now" disabled={st.phase === 'syncing'} onClick={() => syncNow()}><Icon d="refresh" size={18} class={st.phase === 'syncing' ? 'spin' : ''} /></button>}
        </Row>
        {st.conflicts > 0 && <Row name="Edited on two devices" note={`${st.conflicts} item${st.conflicts > 1 ? 's were' : ' was'} changed on two devices at once. Both are kept: look for “(other device)” in the Library.`} />}
        <Row name="What syncs" note="Notes, notebooks, PDFs, whiteboards, units, review cards, recordings and settings. Locked notes stay encrypted with their passcode too." />
      </>}
      <Row name="Sign out" note="Stops syncing on this device. Your cloud copy stays for your other devices.">
        <button class="ib" aria-label="Sign out" title="Sign out" onClick={() => signOut(false).then(() => toast('Signed out. Your work stays on this device.'))}><Icon d="signout" size={18} /></button>
      </Row>
      <Row name="Sign out and remove from this device" note="For a shared or school iPad. Erases Greenbound here; your cloud copy stays.">
        <button class="ib danger" aria-label="Sign out and remove my work from this device" title="Remove from this device" onClick={() => { if (confirm('Erase Greenbound from this device? Your synced copy stays in your cloud, and you can sign in again to get it back.')) signOut(true); }}><Icon d="trash" size={18} /></button>
      </Row>
    </div>
  );
}

const status = (st) => st.phase === 'syncing' ? 'Syncing…' : st.phase === 'error' ? st.error : st.phase === 'signed-out' ? st.error : st.at ? `Up to date, ${ago(st.at)}.` : 'Syncs after edits, when you switch apps and when you come back.';

export function SyncBadge({ st }) {
  const map = { syncing: ['sync', 'Syncing'], idle: ['check', 'Synced'], error: ['x', 'Not synced'], 'signed-out': ['key', 'Sign in again'], 'needs-pass': ['key', 'Needs passphrase'], checking: ['sync', 'Checking'] };
  const [d, label] = map[st.phase] || ['cloud', ''];
  return <span class={'sync-badge ' + st.phase} role="status" aria-label={label}><Icon d={d} size={16} class={st.phase === 'syncing' || st.phase === 'checking' ? 'spin' : ''} /></span>;
}

function Passphrase({ st }) {
  const [p, setP] = useState(''), [p2, setP2] = useState(''), [show, setShow] = useState(false);
  const first = !st.error || !st.error.includes('other devices');
  const ok = p.length >= 8;
  return (
    <form class="acct-pass" onSubmit={async (e) => { e.preventDefault(); if (!ok) return; if (await setPassphrase(p)) toast('Syncing is on.'); }}>
      <div class="acct-pass-head"><Icon d="key" size={20} /><span class="serif">Sync passphrase</span></div>
      <p class="note">Encrypts your cloud copy. Use the same one on every device. It never leaves your devices, so it can’t be reset: if it’s lost, your devices still have your work, but you’ll start a new cloud copy.</p>
      <div class="acct-field">
        <input class="input" type={show ? 'text' : 'password'} autocomplete="new-password" placeholder="At least 8 characters" aria-label="Sync passphrase" value={p} onInput={(e) => setP(e.currentTarget.value)} />
        <button type="button" class="ib" aria-label={show ? 'Hide passphrase' : 'Show passphrase'} onClick={() => setShow(!show)}><Icon d="eye" size={18} /></button>
      </div>
      {first && <input class="input" type={show ? 'text' : 'password'} autocomplete="new-password" placeholder="Type it again to check" aria-label="Type the passphrase again" value={p2} onInput={(e) => setP2(e.currentTarget.value)} />}
      {st.error && <p class="acct-err" role="alert">{st.error}</p>}
      <button class="btn primary" disabled={!ok || st.phase === 'checking' || (first && p !== p2 && p2.length > 0)} type="submit">{st.phase === 'checking' ? 'Checking…' : 'Turn on sync'}</button>
      <p class="note">On another device already? Type that device’s passphrase; the second box can stay empty.</p>
    </form>
  );
}

function SetupIds({ open, setOpen, Row }) {
  const [ms, setMs] = useState(appIdFor('onedrive')), [g, setG] = useState(appIdFor('gdrive'));
  return (
    <details class="acct-setup" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Set up sign-in</summary>
      <p class="note">One-time setup by whoever hosts Greenbound. Each provider gives you a free, public app ID. Redirect address: <code>{location.origin + location.pathname}</code></p>
      <ol class="acct-steps">
        <li><b>OneDrive.</b> At portal.azure.com, open App registrations, then New registration. Choose personal and work or school accounts. Add a Single-page application platform with the redirect address above. Under API permissions, add Microsoft Graph Files.ReadWrite.AppFolder and User.Read.</li>
        <li><b>Google Drive.</b> At console.cloud.google.com, enable the Google Drive API and set up the consent screen. Create an OAuth client ID for a web application. Add <code>{location.origin}</code> as a JavaScript origin and the redirect address above as a redirect URI. Add the drive.appdata scope.</li>
      </ol>
      <label class="label" for="id-ms">OneDrive app ID</label>
      <input id="id-ms" class="input" placeholder="Application (client) ID" value={ms} onInput={(e) => setMs(e.currentTarget.value)} onBlur={() => setAppId('onedrive', ms)} />
      <label class="label" for="id-g">Google client ID</label>
      <input id="id-g" class="input" placeholder="…apps.googleusercontent.com" value={g} onInput={(e) => setG(e.currentTarget.value)} onBlur={() => setAppId('gdrive', g)} />
    </details>
  );
}
