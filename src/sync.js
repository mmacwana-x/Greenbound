// Sync: your work stays on this device and is copied, encrypted, to a hidden app folder in YOUR Google Drive.
// Greenbound has no server and no accounts database. The cloud copy is locked with a sync passphrase that never leaves
// your devices, so Google stores only unreadable data. Each device merges changes three ways
// (what it had last time, what it has now, what the cloud has), so edits made on two devices both survive.
import { gzipSync, gunzipSync, strToU8, strFromU8 } from 'fflate';
import { DATA, dbGet, dbPut, dbDel, idb, getState, applySynced, subscribe, flushSave } from './store.js';
import { SYNC_IDS } from './sync-config.js';
import { uid } from './model.js';

const MAGIC = strToU8('GBS1');
const DATA_FILE = 'greenbound.data';
const here = () => location.origin + location.pathname;

/* ---------------- status, for the Account page and the header ---------------- */
export const syncState = { phase: 'off', at: null, error: null, account: null };
const watchers = new Set();
export const onSync = (f) => { watchers.add(f); return () => watchers.delete(f); };
const tell = (patch) => { Object.assign(syncState, patch); watchers.forEach((f) => f({ ...syncState })); };

/* ---------------- encryption ---------------- */
let key = null;
async function deriveKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', strToU8(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}
async function seal(bytes, salt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, gzipSync(bytes, { level: 6 })));
  const out = new Uint8Array(4 + 16 + 12 + ct.length);
  out.set(MAGIC, 0); out.set(salt, 4); out.set(iv, 20); out.set(ct, 32);
  return out;
}
const saltOf = (buf) => { const b = new Uint8Array(buf); return strFromU8(b.slice(0, 4)) === 'GBS1' ? b.slice(4, 20) : null; };
async function unseal(buf, k = key) {
  const b = new Uint8Array(buf);
  if (strFromU8(b.slice(0, 4)) !== 'GBS1') throw new Error('Not a Greenbound sync file');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(20, 32) }, k, b.slice(32));
  return gunzipSync(new Uint8Array(pt));
}

/* ---------------- sign-in providers ---------------- */
class AuthError extends Error {}
async function call(acct, url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: 'Bearer ' + acct.token, ...(opts.headers || {}) } });
  if (r.status === 401) throw new AuthError('Signed out');
  return r;
}
// Turn Google's error into a sentence that says what to do.
async function driveError(r) {
  let reason = '', msg = '';
  try { const j = await r.json(); reason = j.error?.errors?.[0]?.reason || j.error?.status || ''; msg = j.error?.message || ''; } catch {}
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason + msg)) return new Error('Turn on the Google Drive API for your Greenbound project (Google Cloud › APIs & Services › Library › Google Drive API), then try again.');
  if (/insufficient|PERMISSION_DENIED|scope/i.test(reason + msg)) return new Error('Google didn’t give Greenbound its Drive folder. Sign in again and check the box for Google Drive.');
  if (r.status === 429 || /rateLimit/i.test(reason)) return new Error('Google is busy. Try again in a minute.');
  return new Error(`Google Drive said: ${msg || r.status}`);
}

const PROVIDERS = {
  gdrive: {
    name: 'Google Drive',
    async start(clientId, hint) {
      const st = uid();
      localStorage.setItem('gb-auth', JSON.stringify({ provider: 'gdrive', clientId, st }));
      location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: clientId, redirect_uri: here(), response_type: 'token', scope: 'https://www.googleapis.com/auth/drive.appdata openid email profile', include_granted_scopes: 'true', state: st, ...(hint ? { login_hint: hint, prompt: 'none' } : { prompt: 'select_account' }) }));
    },
    async finish(pending, params) {
      const acct = { provider: 'gdrive', clientId: pending.clientId, token: params.get('access_token'), expires: Date.now() + (+params.get('expires_in') || 3600) * 1000 };
      if (!acct.token) throw new Error(params.get('error') === 'access_denied' ? 'Sign-in was cancelled.' : 'Sign-in didn’t finish. Try again.');
      if (!/drive\.appdata/.test(params.get('scope') || '')) throw new Error('Greenbound needs its own Drive folder to sync. Sign in again and check the box for Google Drive.');
      const me = await (await call(acct, 'https://www.googleapis.com/oauth2/v3/userinfo')).json();
      return { ...acct, name: me.name || '', email: me.email || '' };
    },
    async refresh() { return false; }, // Google gives web apps an hour; after that, Sync asks you to continue.
    ids: new Map(),
    async idOf(acct, name) {
      if (this.ids.has(name)) return this.ids.get(name);
      const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${name}' and trashed=false`, fields: 'files(id)' });
      const r = await call(acct, 'https://www.googleapis.com/drive/v3/files?' + q);
      if (!r.ok) throw await driveError(r);
      const id = (await r.json()).files?.[0]?.id || null; if (id) this.ids.set(name, id); return id;
    },
    async get(acct, path) {
      const id = await this.idOf(acct, path.replace(/\//g, '-')); if (!id) return null;
      const r = await call(acct, `https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
      if (r.status === 404) { this.ids.delete(path); return null; } if (!r.ok) throw await driveError(r);
      return r.arrayBuffer();
    },
    async put(acct, path, bytes) {
      const name = path.replace(/\//g, '-'), id = await this.idOf(acct, name);
      let r;
      if (id) r = await call(acct, `https://www.googleapis.com/upload/drive/v3/files/${id}?uploadType=media`, { method: 'PATCH', body: bytes, headers: { 'Content-Type': 'application/octet-stream' } });
      else {
        const meta = new Blob([JSON.stringify({ name, parents: ['appDataFolder'] })], { type: 'application/json' });
        const form = new FormData(); form.append('metadata', meta); form.append('file', new Blob([bytes], { type: 'application/octet-stream' }));
        r = await call(acct, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', body: form });
        if (r.ok) this.ids.set(name, (await r.clone().json()).id);
      }
      if (!r.ok) throw await driveError(r);
    },
    async exists(acct, path) { return !!(await this.idOf(acct, path.replace(/\//g, '-'))); }
  },
  // A plain GET/PUT folder, used by Greenbound's own tests (turned on with localStorage 'gb-sync-mock' = a URL).
  mock: {
    name: 'Test folder',
    async start() {},
    async finish() {},
    async refresh() { return true; },
    async get(acct, path) { const r = await fetch(acct.base + path); if (r.status === 404) return null; if (!r.ok) throw new Error('Test: ' + r.status); return r.arrayBuffer(); },
    async put(acct, path, bytes) { const r = await fetch(acct.base + path, { method: 'PUT', body: bytes }); if (!r.ok) throw new Error('Test: ' + r.status); },
    async exists(acct, path) { return (await fetch(acct.base + path, { method: 'HEAD' })).ok; }
  }
};
export const providerName = (p) => PROVIDERS[p]?.name || p;
export const mockAvailable = () => !!localStorage.getItem('gb-sync-mock');
export const appIdFor = (p) => localStorage.getItem('gb-id-' + p) || SYNC_IDS[p] || '';
export const setAppId = (p, v) => (v ? localStorage.setItem('gb-id-' + p, v.trim()) : localStorage.removeItem('gb-id-' + p));

/* ---------------- account record (this device only, never synced) ---------------- */
let acct = null;
const saveAcct = () => dbPut('kv', 'account', acct);

export async function signIn(provider) {
  if (provider === 'mock') {
    const base = localStorage.getItem('gb-sync-mock'), who = localStorage.getItem('gb-sync-mock-user') || 'test@example.com';
    await adopt({ provider: 'mock', base, name: 'Test', email: who, token: 'x', expires: Infinity }); return;
  }
  const id = appIdFor(provider);
  if (!id) throw new Error('Add the app ID first (Account › Set up sign-in).');
  await flushSave();
  await PROVIDERS[provider].start(id, provider === 'gdrive' && acct?.provider === 'gdrive' ? acct.email : undefined);
}
// Called at startup: finishes a sign-in when the provider sends you back here.
export async function finishSignIn() {
  const raw = localStorage.getItem('gb-auth'); if (!raw) return false;
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.slice(1));
  const params = q.get('state') ? q : h.get('state') ? h : null;
  if (!params) return false;
  const pending = JSON.parse(raw); localStorage.removeItem('gb-auth');
  history.replaceState(null, '', here());
  if (params.get('state') !== pending.st) throw new Error('Sign-in was interrupted. Try again.');
  if (params.get('error')) throw new Error(params.get('error_description') || 'Sign-in was cancelled.');
  const got = await PROVIDERS[pending.provider].finish(pending, params);
  await adopt(got);
  return true;
}
// This device holds one person's work. Signing in as someone else never mixes their work with what's here.
async function adopt(got) {
  const same = acct && acct.provider === got.provider && acct.email === got.email;
  acct = { ...(same ? acct : {}), ...got };
  await saveAcct();
  if (!same) { key = null; await dbDel('kv', 'synckey'); await dbDel('kv', 'syncbase'); }
  const owner = await dbGet('kv', 'owner');
  if (owner && owner !== acct.email) { tell({ account: view(), phase: 'other-owner', owner, error: null }); return; }
  tell({ account: view(), phase: key ? 'idle' : 'needs-pass', error: null });
  if (key) syncNow(); else probe();
}
// Is there already a cloud copy? Decides whether you're choosing a passphrase or typing an existing one.
async function probe() {
  try { await fresh(); tell({ remote: await PROVIDERS[acct.provider].exists(acct, DATA_FILE), error: null }); }
  catch (e) { tell(e instanceof AuthError ? { phase: 'signed-out', error: 'Sign in again to keep syncing.' } : { error: e.message }); }
}
// The other person's work leaves this device (it stays in their own Drive), then yours comes down.
export async function replaceDeviceWork() {
  const db = await idb();
  await new Promise((res) => { const tx = db.transaction(['kv', 'files'], 'readwrite'); const kv = tx.objectStore('kv'); kv.delete('state'); kv.delete('versions'); kv.delete('syncbase'); kv.delete('synckey'); kv.delete('owner'); tx.objectStore('files').clear(); tx.oncomplete = res; });
  location.reload();
}
const view = () => acct && { provider: acct.provider, name: acct.name, email: acct.email, expired: acct.expires < Date.now() && !acct.refresh };

// First device: choose a passphrase. Other devices: type the same one; it's checked against the cloud copy.
export async function setPassphrase(pass) {
  tell({ phase: 'checking', error: null });
  try {
    const P = PROVIDERS[acct.provider];
    await fresh();
    const remote = await P.get(acct, DATA_FILE);
    const salt = (remote && saltOf(remote)) || crypto.getRandomValues(new Uint8Array(16));
    const k = await deriveKey(pass, salt);
    if (remote) { try { await unseal(remote, k); } catch { tell({ phase: 'needs-pass', remote: true, error: 'That isn’t the passphrase you chose on your first device.' }); return false; } }
    key = k;
    await dbPut('kv', 'synckey', { salt, raw: new Uint8Array(await crypto.subtle.exportKey('raw', k)) });
    await dbPut('kv', 'owner', acct.email);
    tell({ phase: 'idle' });
    await syncNow();
    return true;
  } catch (e) {
    if (e instanceof AuthError) { acct.expires = 0; await saveAcct(); tell({ phase: 'signed-out', account: view(), error: 'Your Google sign-in ended. Sign in again.' }); }
    else tell({ phase: 'needs-pass', error: navigator.onLine ? (e.message || String(e)) : 'You’re offline. Connect, then try again.' });
    return false;
  }
}
export async function signOut(eraseHere) {
  await dbDel('kv', 'account'); await dbDel('kv', 'synckey'); await dbDel('kv', 'syncbase');
  acct = null; key = null;
  tell({ account: null, phase: 'off', at: null, error: null });
  if (eraseHere) {
    // Clears this device's copy only; the cloud copy stays for your other devices.
    const db = await idb(); await new Promise((res) => { const tx = db.transaction(['kv', 'files'], 'readwrite'); tx.objectStore('kv').clear(); tx.objectStore('files').clear(); tx.oncomplete = res; });
    location.reload();
  }
}

async function fresh() {
  if (acct.expires - 60000 > Date.now()) return;
  if (await PROVIDERS[acct.provider].refresh(acct)) { await saveAcct(); return; }
  throw new AuthError('Signed out');
}

/* ---------------- three-way merge ---------------- */
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
const byId = (a) => Array.isArray(a) && a.every((x) => isObj(x) && x.id != null);
const COPYABLE = new Set(['notes', 'books', 'boards', 'units']);
let conflicts = 0;
function merge(b, l, r, coll) {
  if (same(l, r)) return l;
  if (same(b, l)) return r === undefined ? l : r;
  if (same(b, r)) return l;
  if (byId(l) && byId(r)) return mergeList(byId(b) ? b : [], l, r, coll);
  if (isObj(l) && isObj(r)) {
    if (typeof l.updated === 'number' && typeof r.updated === 'number' && l.id != null) {
      // The same item changed on two devices: keep the newer one, and a copy of the other so nothing is lost.
      const [win, lose] = l.updated >= r.updated ? [l, r] : [r, l];
      if (COPYABLE.has(coll) && (lose.title !== undefined)) { conflicts++; return [win, { ...structuredClone(lose), id: lose.id + '-c' + uid().slice(0, 4), title: (lose.title || 'Untitled') + ' (other device)' }]; }
      return win;
    }
    const out = {};
    for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) { const v = merge(isObj(b) ? b[k] : undefined, l[k], r[k]); if (v !== undefined) out[k] = v; }
    return out;
  }
  return l;
}
function mergeList(b, l, r, coll) {
  const B = new Map(b.map((x) => [x.id, x])), L = new Map(l.map((x) => [x.id, x])), R = new Map(r.map((x) => [x.id, x]));
  const order = [...l.map((x) => x.id)];
  r.forEach((x, i) => { if (!L.has(x.id) && !B.has(x.id)) { const prev = r[i - 1]?.id; const at = prev ? order.indexOf(prev) : -1; order.splice(at + 1, 0, x.id); } });
  const out = [];
  for (const id of order) {
    const bi = B.get(id), li = L.get(id), ri = R.get(id);
    let v;
    if (li && ri) v = merge(bi, li, ri, coll);
    else if (li && !ri) v = bi && same(bi, li) ? undefined : li;   // deleted on the other device, unchanged here
    else if (!li && ri) v = bi && same(bi, ri) ? undefined : ri;   // deleted here; keep it only if the other device changed it
    if (Array.isArray(v)) out.push(...v); else if (v) out.push(v);
  }
  return out;
}
export const _merge = (b, l, r) => { conflicts = 0; const m = {}; for (const k of Object.keys({ ...l, ...r })) m[k] = merge(b?.[k], l[k], r[k], k); return m; };

/* ---------------- syncing ---------------- */
const snapshot = (s) => ({ ...Object.fromEntries(DATA.map((k) => [k, s[k]])), settings: s.settings });
const FILE_RE = /f-[a-z0-9]{6,}/g;
const filesIn = (data) => new Set(JSON.stringify(data).match(FILE_RE) || []);
let running = null, again = false;

export function syncNow() {
  if (running) { again = true; return running; }
  running = run().finally(() => { running = null; if (again) { again = false; syncNow(); } });
  return running;
}
async function run() {
  if (!acct || !key || !navigator.onLine) return;
  const P = PROVIDERS[acct.provider];
  tell({ phase: 'syncing', error: null });
  try {
    await fresh();
    await flushSave();
    const salt = (await dbGet('kv', 'synckey')).salt;
    const base = (await dbGet('kv', 'syncbase')) || null;
    const remoteRaw = await P.get(acct, DATA_FILE);
    const remote = remoteRaw ? JSON.parse(strFromU8(await unseal(remoteRaw))) : null;
    const local = snapshot(getState());
    conflicts = 0;
    let merged;
    if (!remote) merged = local;
    else {
      const rd = remote.data;
      merged = {};
      for (const k of [...DATA, 'settings']) merged[k] = merge(base?.[k], local[k], rd[k], k);
    }
    // Attachments: upload what the cloud lacks, download what this device lacks.
    const remoteFiles = new Set(remote?.files || []);
    const want = filesIn(merged);
    const db = await idb();
    const haveHere = new Set(await new Promise((res) => { const q = db.transaction('files').objectStore('files').getAllKeys(); q.onsuccess = () => res(q.result); q.onerror = () => res([]); }));
    let up = 0, down = 0;
    for (const id of want) {
      if (haveHere.has(id) && !remoteFiles.has(id)) {
        const f = await dbGet('files', id); if (!f) continue;
        const meta = strToU8(JSON.stringify({ name: f.name, type: f.type, created: f.created }));
        const body = new Uint8Array(await f.blob.arrayBuffer());
        const pack = new Uint8Array(4 + meta.length + body.length); new DataView(pack.buffer).setUint32(0, meta.length); pack.set(meta, 4); pack.set(body, 4 + meta.length);
        await P.put(acct, 'files/' + id, await seal(pack, salt)); remoteFiles.add(id); up++;
      } else if (!haveHere.has(id) && remoteFiles.has(id)) {
        const raw = await P.get(acct, 'files/' + id); if (!raw) continue;
        const pack = await unseal(raw); const n = new DataView(pack.buffer, pack.byteOffset).getUint32(0);
        const meta = JSON.parse(strFromU8(pack.subarray(4, 4 + n))); const blob = new Blob([pack.subarray(4 + n)], { type: meta.type });
        await dbPut('files', id, { ...meta, size: blob.size, blob }); down++;
      }
    }
    const changedHere = !same(merged, local), changedThere = !remote || !same(merged, remote.data) || up > 0;
    if (changedHere) applySynced(Object.fromEntries(DATA.map((k) => [k, merged[k]])), merged.settings);
    if (changedThere) await P.put(acct, DATA_FILE, await seal(strToU8(JSON.stringify({ v: 1, at: Date.now(), data: merged, files: [...remoteFiles].filter((id) => want.has(id) || remoteFiles.has(id)) })), salt));
    await dbPut('kv', 'syncbase', merged);
    tell({ phase: 'idle', at: Date.now(), error: null, conflicts, last: { up, down, changedHere } });
  } catch (e) {
    if (e instanceof AuthError) { acct.expires = 0; await saveAcct(); tell({ phase: 'signed-out', account: view(), error: 'Sign in again to keep syncing.' }); }
    else tell({ phase: 'error', error: navigator.onLine ? String(e.message || e) : 'Offline. Sync resumes when you’re back online.' });
  }
}

/* ---------------- when to sync ---------------- */
let timer = null, lastData = null;
export async function startSync() {
  acct = (await dbGet('kv', 'account')) || null;
  const k = await dbGet('kv', 'synckey');
  if (k) key = await crypto.subtle.importKey('raw', k.raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const owner = await dbGet('kv', 'owner');
  tell({ account: view(), owner, phase: !acct ? 'off' : owner && owner !== acct.email ? 'other-owner' : !key ? 'needs-pass' : acct.expires < Date.now() && !acct.refresh ? 'signed-out' : 'idle' });
  try { await finishSignIn(); } catch (e) { tell({ phase: acct ? 'signed-out' : 'off', error: e.message }); }
  if (acct && !key && syncState.phase === 'needs-pass') probe();
  if (acct && key) syncNow();
  // After you stop editing for a few seconds, when you leave the app, when you come back, and when you're back online.
  subscribe((s) => {
    const d = DATA.map((k) => s[k]); if (lastData && d.every((x, i) => x === lastData[i])) return; lastData = d;
    if (!acct || !key || running) return; clearTimeout(timer); timer = setTimeout(syncNow, 8000);
  });
  document.addEventListener('visibilitychange', () => { if (acct && key) { clearTimeout(timer); syncNow(); } });
  addEventListener('online', () => acct && key && syncNow());
}
