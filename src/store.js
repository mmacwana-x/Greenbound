// App state: one object saved on the iPad (IndexedDB), with undo, saved versions and a 30-day trash.
import { useEffect, useState } from 'preact/hooks';
import { freshState, migrate } from './model.js';

const DB = 'greenbound';
let dbp = null;
export function idb() {
  return (dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  }));
}
export async function dbGet(store, key) {
  const db = await idb();
  return new Promise((res, rej) => { const q = db.transaction(store).objectStore(store).get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
export async function dbPut(store, key, val) {
  const db = await idb();
  return new Promise((res, rej) => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(val, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}
export async function dbDel(store, key) {
  const db = await idb();
  return new Promise((res, rej) => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).delete(key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}

// Everything that undo, versions and backups cover. UI and settings are not undoable.
export const DATA = ['units', 'notes', 'notebooks', 'trash', 'templates', 'calendars', 'books', 'boards', 'folders', 'cards', 'elements'];
const pick = (s) => Object.fromEntries(DATA.map((k) => [k, s[k]]));

let state = null;
let versions = [];
const subs = new Set();
const undoStack = [], redoStack = [];
let saveTimer = null, lastVersionAt = 0;
export const saveStatus = { saving: false, at: null, error: null };

function emit() { subs.forEach((f) => f(state)); }
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };
// Sync brings in another device's changes: not an undo step, but the old content is kept as a version.
export function applySynced(data, settings) {
  versions = [{ at: Date.now(), data: JSON.parse(JSON.stringify(pick(state))) }, ...versions].slice(0, 20);
  dbPut('kv', 'versions', versions).catch(() => {});
  state = migrate({ ...state, ...data, settings: { ...state.settings, ...settings } });
  emit(); scheduleSave();
}

let pending = false;
// Save now instead of waiting: called when the app goes to the background or is about to close,
// because iPadOS can end a Home Screen app at any moment after that.
const hideHooks = new Set();
// Open editors register here so their last keystrokes are handed over before the save.
export function onHide(fn) { hideHooks.add(fn); return () => hideHooks.delete(fn); }
export function flushSave() { hideHooks.forEach((f) => { try { f(); } catch {} }); if (pending) { clearTimeout(saveTimer); return doSave(); } return Promise.resolve(); }
function scheduleSave() {
  clearTimeout(saveTimer);
  saveStatus.saving = true; pending = true;
  saveTimer = setTimeout(doSave, 250);
}
async function doSave() {
  pending = false;
  {
    try {
      await dbPut('kv', 'state', state);
      const now = Date.now();
      if (now - lastVersionAt > 10 * 60 * 1000) {
        lastVersionAt = now;
        versions = [{ at: now, data: JSON.parse(JSON.stringify(pick(state))) }, ...versions].slice(0, 20);
        await dbPut('kv', 'versions', versions);
      }
      saveStatus.saving = false; saveStatus.at = now; saveStatus.error = null;
    } catch (e) { saveStatus.error = String(e); pending = true; }
    emit();
  }
}
if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
  addEventListener('pagehide', () => flushSave());
  addEventListener('blur', () => flushSave());
  // Ask the system to keep this app's storage instead of clearing it when space runs low.
  navigator.storage?.persist?.().catch(() => {});
}

export async function init() {
  let raw = null;
  try { raw = await dbGet('kv', 'state'); versions = (await dbGet('kv', 'versions')) || []; } catch {}
  state = raw ? migrate(raw) : freshState();
  // Empty the trash of anything older than 30 days.
  const cutoff = Date.now() - 30 * 86400000;
  state.trash = state.trash.filter((x) => x.deletedAt > cutoff);
  if (state.settings) delete state.settings.mentorEmail;
  // Every launch opens on Home, after the start-up screen.
  state.ui = { ...state.ui, view: 'home' };
  if (versions[0]) lastVersionAt = versions[0].at;
  emit();
  if (!raw || raw.v !== state.v) scheduleSave();
  return state;
}

export const getState = () => state;
export const getVersions = () => versions;

// update(fn): fn mutates a copy. undoable: remember the old content for Undo.
export function update(fn, { undoable = false } = {}) {
  const next = structuredClone(state);
  fn(next);
  if (undoable) { undoStack.push(pick(state)); if (undoStack.length > 80) undoStack.shift(); redoStack.length = 0; }
  state = next;
  emit();
  scheduleSave();
}
export const ui = (patch) => update((s) => Object.assign(s.ui, patch));
export const settings = (patch) => update((s) => Object.assign(s.settings, patch));

export const canUndo = () => undoStack.length > 0;
export const canRedo = () => redoStack.length > 0;
export function undo() { const prev = undoStack.pop(); if (!prev) return; redoStack.push(pick(state)); state = { ...state, ...prev }; emit(); scheduleSave(); }
export function redo() { const nxt = redoStack.pop(); if (!nxt) return; undoStack.push(pick(state)); state = { ...state, ...nxt }; emit(); scheduleSave(); }

export function restoreVersion(i) {
  const v = versions[i]; if (!v) return;
  update((s) => { for (const k of DATA) if (v.data[k]) s[k] = structuredClone(v.data[k]); }, { undoable: true });
}
export function replaceAll(data) {
  const m = migrate({ ...state, ...data, v: data.v || 1 });
  update((s) => { for (const k of DATA) s[k] = m[k]; if (data.settings) s.settings = { ...s.settings, ...data.settings, claudeUrl: s.settings.claudeUrl }; }, { undoable: true });
}

/* ---------- Trash ---------- */
// kind: 'note' | 'unit' | 'notebook'. Restoring puts it back where it was.
export function trash(s, kind, item, label) {
  s.trash.unshift({ id: item.id + '-' + Date.now().toString(36), kind, item, label: label || item.title || item.name || 'Untitled', deletedAt: Date.now() });
}
export function restoreFromTrash(tid) {
  update((s) => {
    const t = s.trash.find((x) => x.id === tid); if (!t) return;
    s.trash = s.trash.filter((x) => x.id !== tid);
    if (t.kind === 'note') { if (!s.notebooks.some((n) => n.id === t.item.notebook)) t.item.notebook = s.notebooks[0].id; s.notes.unshift(t.item); }
    if (t.kind === 'unit') s.units.push(t.item);
    if (t.kind === 'notebook') { s.notebooks.push(t.item.book); s.notes.push(...t.item.notes); }
    if (t.kind === 'book') s.books.unshift(t.item);
    if (t.kind === 'board') s.boards.unshift(t.item);
  }, { undoable: true });
}
export function purgeTrash(tid) {
  update((s) => { s.trash = tid ? s.trash.filter((x) => x.id !== tid) : []; }, { undoable: true });
}

export function useStore() {
  const [s, set] = useState(state);
  useEffect(() => { const f = (v) => set(v); subs.add(f); return () => subs.delete(f); }, []);
  return s;
}

// The open unit, or null when there are none yet.
export const curUnit = (s) => s.units.find((u) => u.id === s.ui.unitId) || s.units[0] || null;
export function updUnit(fn, opts) { update((s) => { const u = s.units.find((x) => x.id === s.ui.unitId) || s.units[0]; if (u) fn(u, s); }, opts); }
