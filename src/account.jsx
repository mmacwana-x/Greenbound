// Settings › Account: sign in with Google, set a sync passphrase, see sync status.
import { useEffect, useState } from 'preact/hooks';
import { Icon, toast } from './ui.jsx';
import { syncState, onSync, signIn, signOut, setPassphrase, syncNow, appIdFor, setAppId, mockAvailable, replaceDeviceWork } from './sync.js';

const ago = (t) => { if (!t) return ''; const s = Math.round((Date.now() - t) / 1000); return s < 10 ? 'just now' : s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(t).toLocaleString([], { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' }); };

export function useSync() {
  const [st, set] = useState({ ...syncState });
  useEffect(() => onSync(set), []);
  return st;
}

export function AccountSettings() {
  const st = useSync();
  const a = st.account;
  const [busy, setBusy] = useState(false);
  const go = async (p) => { try { setBusy(true); await signIn(p); } catch (e) { toast(e.message); } finally { setBusy(false); } };

  if (!a) return (
    <div class="acct">
      <div class="acct-hero">
        <span class="acct-mark"><Icon d="cloud" size={26} /></span>
        <div>
          <h3 class="serif">Your work on all your devices</h3>
          <p class="note">Encrypted here, then saved to a hidden folder in your Google Drive.</p>
        </div>
      </div>
      <button class="acct-btn" disabled={busy || !appIdFor('gdrive')} onClick={() => go('gdrive')}><span class="acct-logo g" aria-hidden="true">G</span>Continue with Google</button>
      {mockAvailable() && <button class="acct-btn" onClick={() => go('mock')}><Icon d="sync" size={18} />Test folder</button>}
      {st.error && <p class="acct-err" role="alert">{st.error}</p>}
      {!appIdFor('gdrive') && <SetupId />}
    </div>
  );

  return (
    <div class="acct">
      <div class="acct-card">
        <span class="acct-avatar" aria-hidden="true">{(a.name || a.email || '?').slice(0, 1).toUpperCase()}</span>
        <div class="grow" style={{ minWidth: 0 }}>
          <div class="acct-name">{a.name || a.email}</div>
          <div class="note">{a.email}</div>
        </div>
        {st.phase !== 'other-owner' && st.phase !== 'needs-pass' && st.phase !== 'checking' && (
          st.phase === 'signed-out'
            ? <button class="btn sm primary" onClick={() => go(a.provider)}>Sign in again</button>
            : <button class={'ib sync-btn ' + st.phase} aria-label={'Sync now. ' + status(st)} title="Sync now" disabled={st.phase === 'syncing'} onClick={() => syncNow()}><Icon d={st.phase === 'error' ? 'cloudOff' : 'sync'} size={18} class={st.phase === 'syncing' ? 'spin' : ''} /></button>
        )}
      </div>

      {st.phase === 'other-owner' ? <OtherOwner st={st} />
        : st.phase === 'needs-pass' || st.phase === 'checking' ? <Passphrase st={st} email={a.email} />
        : <>
          <p class={'acct-status' + (st.phase === 'error' || st.phase === 'signed-out' ? ' bad' : '')} role="status">{status(st)}</p>
          {st.conflicts > 0 && <p class="note">{st.conflicts} edited on two devices at once. Both kept, marked “(other device)”.</p>}
        </>}

      <div class="acct-actions">
        <button class="btn ghost sm" onClick={() => signOut(false).then(() => toast('Signed out. Your work stays on this device.'))}><Icon d="signout" size={16} />Sign out</button>
        <button class="btn ghost sm danger" onClick={() => { if (confirm('Remove Greenbound from this device? Your synced copy stays in your Google Drive.')) signOut(true); }}><Icon d="trash" size={16} />Remove from this device</button>
      </div>
    </div>
  );
}

const status = (st) => st.phase === 'syncing' ? 'Syncing…' : st.phase === 'error' || st.phase === 'signed-out' ? st.error : st.at ? `Synced ${ago(st.at)}.` : 'Syncs as you work.';

function Passphrase({ st, email }) {
  const [p, setP] = useState(''), [p2, setP2] = useState(''), [show, setShow] = useState(false);
  const first = st.remote === false; // no cloud copy yet: you're choosing one
  const ok = p.length >= 8 && (!first || p === p2);
  const waiting = st.remote === undefined && !st.error;
  return (
    <form class="acct-pass" onSubmit={async (e) => { e.preventDefault(); if (ok && (await setPassphrase(p))) toast('Sync is on.'); }}>
      <div class="acct-pass-head"><Icon d="key" size={20} /><span class="serif">{first ? 'Choose a sync passphrase' : 'Enter your sync passphrase'}</span></div>
      <p class="note">{first ? 'Locks your cloud copy. Use it on every device. It can’t be reset.' : 'The one you chose on your first device.'}</p>
      {/* Lets Passwords save it under your Google address */}
      <input type="email" autocomplete="username" value={email} readOnly hidden />
      <div class="acct-field">
        <input class="input" type={show ? 'text' : 'password'} autocomplete={first ? 'new-password' : 'current-password'} placeholder="8 or more characters" aria-label="Sync passphrase" value={p} onInput={(e) => setP(e.currentTarget.value)} />
        <button type="button" class="ib" aria-label={show ? 'Hide passphrase' : 'Show passphrase'} aria-pressed={String(show)} onClick={() => setShow(!show)}><Icon d="eye" size={18} /></button>
      </div>
      {first && <input class="input" type={show ? 'text' : 'password'} autocomplete="new-password" placeholder="Again, to check" aria-label="Type the passphrase again" value={p2} onInput={(e) => setP2(e.currentTarget.value)} />}
      {st.error && <p class="acct-err" role="alert">{st.error}</p>}
      <button class="btn primary" disabled={!ok || st.phase === 'checking' || waiting} type="submit">{st.phase === 'checking' ? 'Checking…' : waiting ? 'Looking for your copy…' : 'Turn on sync'}</button>
    </form>
  );
}

function OtherOwner({ st }) {
  return (
    <div class="acct-pass">
      <div class="acct-pass-head"><Icon d="account" size={20} /><span class="serif">This device has someone else’s work</span></div>
      <p class="note">It belongs to {st.owner}. To keep accounts separate, their work leaves this device first. It stays in their Google Drive.</p>
      <div class="acct-actions">
        <button class="btn primary" onClick={() => { if (confirm(`Remove ${st.owner}’s work from this device and use ${st.account.email}?`)) replaceDeviceWork(); }}>Use my account here</button>
        <button class="btn ghost" onClick={() => signOut(false)}>Cancel</button>
      </div>
    </div>
  );
}

function SetupId() {
  const [g, setG] = useState(appIdFor('gdrive'));
  return (
    <div class="acct-setup">
      <label class="label" for="id-g">Google client ID</label>
      <input id="id-g" class="input" placeholder="…apps.googleusercontent.com" value={g} onInput={(e) => setG(e.currentTarget.value)} onBlur={() => setAppId('gdrive', g)} />
    </div>
  );
}
