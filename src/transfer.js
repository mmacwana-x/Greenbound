// Moving work between Safari and the Home Screen app. iPadOS gives each its own storage,
// so this copies everything as text in one, and merges it in the other: nothing is overwritten,
// and where both have the same note, the more recently edited one wins.
import { getState, update, dbGet, dbPut, flushSave } from './store.js';

const MAX_FILES = 20 * 1024 * 1024; // photos and recordings come along up to about 20 MB in total
const toData = (blob) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(blob); });

export async function copyAll() {
  await flushSave();
  const s = getState();
  const text = JSON.stringify([s.units, s.notes, s.notebooks, s.templates]);
  const ids = [...new Set([...text.matchAll(/data-att="([^"]+)"/g)].map((m) => m[1]).concat(s.units.flatMap((u) => (u.images || []).map((i) => i.file).filter(Boolean))))];
  const files = {}; let total = 0, skipped = 0;
  for (const id of ids) {
    const f = await dbGet('files', id).catch(() => null); if (!f) continue;
    if (total + f.size > MAX_FILES) { skipped++; continue; }
    total += f.size; files[id] = { name: f.name, type: f.type, data: await toData(f.blob) };
  }
  const payload = JSON.stringify({ greenboundTransfer: 1, units: s.units, notes: s.notes, notebooks: s.notebooks, templates: s.templates, calendars: s.calendars, files });
  await navigator.clipboard.writeText(payload);
  return { notes: s.notes.length, units: s.units.length, skipped };
}

const newer = (a, b) => String(a.updated || a.created || '') >= String(b.updated || b.created || '');
function mergeList(mine = [], theirs = []) {
  const byId = new Map(mine.map((x) => [x.id, x]));
  let added = 0;
  for (const t of theirs) {
    const m = byId.get(t.id);
    if (!m) { byId.set(t.id, t); added++; } else if (!newer(m, t)) byId.set(t.id, t);
  }
  return [[...byId.values()], added];
}

export async function pasteAll() {
  let text = '';
  try { text = await navigator.clipboard.readText(); } catch { throw new Error('denied'); }
  let d; try { d = JSON.parse(text); } catch { throw new Error('empty'); }
  if (!d || d.greenboundTransfer !== 1) throw new Error('empty');
  for (const [id, f] of Object.entries(d.files || {})) {
    if (await dbGet('files', id).catch(() => null)) continue;
    const blob = await (await fetch(f.data)).blob();
    await dbPut('files', id, { name: f.name, type: f.type, size: blob.size, blob, created: Date.now() });
  }
  let counts = {};
  update((s) => {
    for (const k of ['notes', 'units', 'notebooks', 'templates', 'calendars']) { const [list, added] = mergeList(s[k], d[k]); s[k] = list; counts[k] = added; }
  }, { undoable: true });
  return counts;
}
