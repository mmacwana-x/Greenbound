// App state: one object, saved on the iPad (IndexedDB), with undo and saved versions.
import { useEffect, useState } from 'preact/hooks';
import { makeState } from './sample.js';

const DB = 'greenbound', STORE = 'kv';
function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function get(key) {
  const db = await idb();
  return new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(key); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
async function put(key, val) {
  const db = await idb();
  return new Promise((res, rej) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(val, key); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
}

let state = null;
let versions = [];
const subs = new Set();
const undoStack = [], redoStack = [];
let saveTimer = null, lastVersionAt = 0;
export const saveStatus = { saving: false, at: null, error: null };

function emit() { subs.forEach((f) => f(state)); }

function scheduleSave() {
  clearTimeout(saveTimer);
  saveStatus.saving = true;
  saveTimer = setTimeout(async () => {
    try {
      await put('state', state);
      const now = Date.now();
      if (now - lastVersionAt > 10 * 60 * 1000) {
        lastVersionAt = now;
        versions = [{ at: now, data: JSON.parse(JSON.stringify({ units: state.units, notes: state.notes })) }, ...versions].slice(0, 15);
        await put('versions', versions);
      }
      saveStatus.saving = false; saveStatus.at = now; saveStatus.error = null;
    } catch (e) { saveStatus.error = String(e); }
    emit();
  }, 400);
}

export async function init() {
  try {
    state = (await get('state')) || makeState();
    versions = (await get('versions')) || [];
  } catch { state = makeState(); }
  if (versions[0]) lastVersionAt = versions[0].at;
  emit();
  return state;
}

export const getState = () => state;
export const getVersions = () => versions;

// update(fn): fn receives a draft copy and mutates it. undoable: push the old content onto the undo stack.
export function update(fn, { undoable = false } = {}) {
  const next = structuredClone(state);
  fn(next);
  if (undoable) { undoStack.push({ units: state.units, notes: state.notes }); if (undoStack.length > 60) undoStack.shift(); redoStack.length = 0; }
  state = next;
  emit();
  scheduleSave();
}
// UI changes (which view, what's selected) aren't undoable but are remembered.
export const ui = (patch) => update((s) => Object.assign(s.ui, patch));
export const settings = (patch) => update((s) => Object.assign(s.settings, patch));

export const canUndo = () => undoStack.length > 0;
export const canRedo = () => redoStack.length > 0;
export function undo() {
  const prev = undoStack.pop(); if (!prev) return;
  redoStack.push({ units: state.units, notes: state.notes });
  state = { ...state, ...prev }; emit(); scheduleSave();
}
export function redo() {
  const nxt = redoStack.pop(); if (!nxt) return;
  undoStack.push({ units: state.units, notes: state.notes });
  state = { ...state, ...nxt }; emit(); scheduleSave();
}

export function restoreVersion(i) {
  const v = versions[i]; if (!v) return;
  update((s) => { s.units = structuredClone(v.data.units); s.notes = structuredClone(v.data.notes); }, { undoable: true });
}

export function replaceAll(data) {
  update((s) => { s.units = data.units; s.notes = data.notes; if (data.settings) s.settings = { ...s.settings, ...data.settings, claudeUrl: s.settings.claudeUrl }; }, { undoable: true });
}

export function useStore() {
  const [s, set] = useState(state);
  useEffect(() => { const f = (v) => set(v); subs.add(f); return () => subs.delete(f); }, []);
  return s;
}

// Helpers for the current unit.
export const curUnit = (s) => s.units.find((u) => u.id === s.ui.unitId) || s.units[0];
export function updUnit(fn, opts) { update((s) => fn(s.units.find((u) => u.id === s.ui.unitId) || s.units[0], s), opts); }
