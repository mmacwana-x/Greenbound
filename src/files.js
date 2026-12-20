// Attachments live in their own IndexedDB store, so notes stay small and fast to save.
import { dbGet, dbPut, dbDel, idb, update, getState } from './store.js';
import { uid } from './model.js';

const urls = new Map();

export async function saveFile(blob, name) {
  const id = 'f-' + uid();
  await dbPut('files', id, { name: name || 'file', type: blob.type, size: blob.size, blob, created: Date.now() });
  return id;
}
export async function fileInfo(id) { return dbGet('files', id); }
export async function fileUrl(id) {
  if (urls.has(id)) return urls.get(id);
  const f = await dbGet('files', id);
  if (!f) return null;
  const u = URL.createObjectURL(f.blob); urls.set(id, u); return u;
}

// Fill in src for attachments inside a block of note HTML.
export function hydrate(root) {
  if (!root) return;
  root.querySelectorAll('[data-att]').forEach(async (el) => {
    const u = await fileUrl(el.dataset.att);
    const media = el.querySelector('img,audio');
    if (media && u && media.getAttribute('src') !== u) media.src = u;
    if (!u) el.classList.add('missing');
  });
}

export function figureHtml(id, kind, name, extra = '') {
  const safe = (name || '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const del = '<button class="att-x" data-act="remove" aria-label="Remove attachment"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6.5 6.5 11 11M17.5 6.5l-11 11"/></svg></button>';
  if (kind === 'image') return `<figure class="att img" contenteditable="false" data-att="${id}">${del}<img alt="${safe}"><figcaption>${safe}${extra}</figcaption></figure><p><br></p>`;
  if (kind === 'audio') return `<figure class="att audio" contenteditable="false" data-att="${id}">${del}<audio controls preload="metadata"></audio><figcaption>${safe}</figcaption></figure><p><br></p>`;
  const ext = (name.split('.').pop() || 'FILE').slice(0, 4).toUpperCase();
  return `<figure class="att file" contenteditable="false" data-att="${id}" data-name="${safe}">${del}<span class="fi">${ext}</span><span class="fn">${safe}</span><button class="btn ghost sm" data-act="open">Open</button></figure><p><br></p>`;
}

export async function openFile(id) {
  const f = await dbGet('files', id); if (!f) return;
  const file = new File([f.blob], f.name, { type: f.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
  window.open(await fileUrl(id), '_blank');
}

// Text recognition for photos and scans, so their words show up in search. Loads only when used, and needs internet.
let tess = null;
function loadTesseract() {
  return (tess ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
    // Pinned by hash (from the npm package jsDelivr serves): a changed file is refused.
    s.integrity = 'sha384-GJqSu7vueQ9qN0E9yLPb3Wtpd7OrgK8KmYzC8T1IysG1bcvxvIO4qtYR/D3A991F'; s.crossOrigin = 'anonymous';
    s.onload = () => res(window.Tesseract); s.onerror = () => { tess = null; rej(new Error('offline')); };
    document.head.appendChild(s);
  }));
}
export async function recognize(id) {
  const f = await dbGet('files', id); if (!f || !/^image\//.test(f.type)) return '';
  const T = await loadTesseract();
  const { data } = await T.recognize(f.blob, 'eng');
  const text = (data.text || '').replace(/\s+/g, ' ').trim();
  update((s) => { (s.ocr ||= {})[id] = text; });
  return text;
}

// Remove attachments nothing points to anymore (after emptying the trash).
export async function collectGarbage() {
  const s = getState();
  const used = new Set(JSON.stringify([s.notes, s.units, s.trash, s.templates, s.books, s.boards, s.cards, s.elements]).match(/f-[a-z0-9]{6,10}/g) || []);
  const db = await idb();
  const keys = await new Promise((res) => { const q = db.transaction('files').objectStore('files').getAllKeys(); q.onsuccess = () => res(q.result); });
  for (const k of keys) if (!used.has(k)) { await dbDel('files', k); urls.delete(k); }
}
