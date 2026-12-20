// The Library: every notebook, PDF, whiteboard, unit and note as a cover, in folders you color.
// Search reads typed text, PDF text and handwriting you've made searchable.
import { useMemo, useState } from 'preact/hooks';
import { unzipSync } from 'fflate';
import { update, ui, undo, trash, getState } from '../store.js';
import { uid, newBook, newBoard, newNote, blankPage, PAPERS, COVERS, TONES } from '../model.js';
import { Icon, Dialog, Menu, toast, openContext, useHold, esc } from '../ui.jsx';
import { text } from '../util.js';
import { saveFile } from '../files.js';
import { pickFile } from '../capture.jsx';
import { readPdf, paperCss } from '../pdf.js';
import { makeNote } from './notes.jsx';
import { dueCards, ReviewSheet } from '../study.jsx';
import { cardsFromNoteAction, mapNoteAction } from './notes.jsx';

const SECTIONS = [['all', 'All', 'grid'], ['notebook', 'Notebooks', 'notebook'], ['pdf', 'PDFs', 'pdf'], ['board', 'Whiteboards', 'canvas'], ['unit', 'Units', 'map'], ['note', 'Notes', 'compose'], ['fav', 'Favorites', 'star']];
const SUBJECT = ['#DDEBD9', '#F7E1D6', '#E7E3F5', '#DCE8F2', '#F3EAD6', '#F4DDE4'];
const tint = (hex) => { if (!hex) return '#E8EDE9'; const n = parseInt(hex.slice(1), 16); const mix = (c) => Math.round(c + (255 - c) * 0.78); return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`; };
const when = (t) => { if (!t) return ''; const d = new Date(typeof t === 'number' ? t : Date.parse(t)); const days = Math.floor((Date.now() - d) / 864e5); return days < 1 ? 'Today' : days < 2 ? 'Yesterday' : days < 7 ? d.toLocaleDateString('en-US', { weekday: 'long' }) : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };

const IMPORTABLE = /\.(pdf|md|txt|goodnotes)$/i;
// Zips open in place; each file keeps the name of the folder it was in.
async function expandZips(picked) {
  const out = [];
  for (const f of picked) {
    if (!/\.zip$/i.test(f.name)) { out.push([f, null]); continue; }
    const entries = unzipSync(new Uint8Array(await f.arrayBuffer()), { filter: (e) => IMPORTABLE.test(e.name) && !/(^|\/)(__MACOSX|\.)/.test(e.name) });
    for (const [path, data] of Object.entries(entries)) {
      const parts = path.split('/'); const name = parts.pop();
      out.push([new File([data], name, { type: /\.pdf$/i.test(name) ? 'application/pdf' : 'text/plain' }), parts.pop() || null]);
    }
  }
  return out;
}
// Plain text or Markdown to note HTML: # lines become headings, other lines paragraphs.
export const textHtml = (t) => t.split(/\r?\n/).filter((l) => l.trim()).map((l) => { const h = /^(#{1,3})\s+(.*)/.exec(l); return h ? `<h${h[1].length + 1}>${esc(h[2])}</h${h[1].length + 1}>` : `<p>${esc(l)}</p>`; }).join('');

function items(s) {
  const out = [];
  for (const b of s.books) out.push({ type: b.kind === 'pdf' ? 'pdf' : 'notebook', id: b.id, title: b.title, sub: `${b.pages.length} page${b.pages.length > 1 ? 's' : ''}`, color: b.color, fav: b.fav, folder: b.folder, t: b.updated, obj: b,
    find: (q) => { for (let i = 0; i < b.pages.length; i++) { const p = b.pages[i]; const hay = [p.text, p.tx, ...(p.texts || []).map((x) => x.text)].join(' ').toLowerCase(); if (hay.includes(q)) return { page: i, snip: snip(hay, q) }; } return null; },
    open: (hit) => ui({ view: 'book', bookId: b.id, bookPage: hit?.page ?? null, tool: getState().ui.tool === 'select' ? 'pen' : getState().ui.tool }) });
  for (const b of s.boards || []) out.push({ type: 'board', id: b.id, title: b.title, sub: 'Whiteboard', color: b.color, fav: b.fav, folder: b.folder, t: b.updated, obj: b,
    find: (q) => { const hay = [...b.items.map((i) => i.title), ...b.stickies.map((x) => x.text), ...(b.inkText || []).map((x) => x.text)].join(' ').toLowerCase(); return hay.includes(q) ? { snip: snip(hay, q) } : null; },
    open: () => ui({ view: 'wb', boardId: b.id }) });
  for (const u of s.units) out.push({ type: 'unit', id: u.id, title: u.title, sub: `${u.course}, unit ${u.num}`, color: u.color || '#2E4A3C', fav: u.fav, folder: u.folder, t: u.updated, obj: u,
    find: (q) => { const hay = [...u.items.map((i) => i.title + ' ' + i.std), ...u.stickies.map((x) => x.text), ...(u.inkText || []).map((x) => x.text)].join(' ').toLowerCase(); return hay.includes(q) ? { snip: snip(hay, q) } : null; },
    open: () => ui({ view: 'map', unitId: u.id, sel: null }) });
  for (const n of s.notes) out.push({ type: 'note', id: n.id, title: n.title || 'New note', sub: s.notebooks.find((b) => b.id === n.notebook)?.name || 'Notes', color: '#5C6862', fav: n.pinned, folder: n.folder, t: n.updated, obj: n, locked: !!n.locked,
    find: (q) => { if (n.locked) return null; const hay = text(n.html).toLowerCase(); return hay.includes(q) ? { snip: snip(hay, q) } : null; },
    open: () => ui({ view: 'notes', noteId: n.id, notesFilter: 'all' }) });
  return out;
}
const snip = (hay, q) => { const i = hay.indexOf(q); return (i > 30 ? '…' : '') + hay.slice(Math.max(0, i - 30), i + q.length + 50).trim() + '…'; };

// One action for all kinds: change a field on whichever list the item lives in.
const setOn = (it, patch) => update((s) => { const list = it.type === 'unit' ? s.units : it.type === 'note' ? s.notes : it.type === 'board' ? s.boards : s.books; const o = list.find((x) => x.id === it.id); if (o) Object.assign(o, it.type === 'note' && 'fav' in patch ? { pinned: patch.fav } : patch, { updated: it.type === 'note' ? o.updated : Date.now() }); }, { undoable: true });
function remove(it) {
  update((s) => {
    if (it.type === 'note') { const n = s.notes.find((x) => x.id === it.id); trash(s, 'note', n); s.notes = s.notes.filter((x) => x.id !== it.id); }
    else if (it.type === 'unit') { const u = s.units.find((x) => x.id === it.id); trash(s, 'unit', u); s.units = s.units.filter((x) => x.id !== it.id); if (s.ui.unitId === it.id) s.ui.unitId = s.units[0]?.id || null; }
    else if (it.type === 'board') { const b = s.boards.find((x) => x.id === it.id); trash(s, 'board', b); s.boards = s.boards.filter((x) => x.id !== it.id); }
    else { const b = s.books.find((x) => x.id === it.id); trash(s, 'book', b); s.books = s.books.filter((x) => x.id !== it.id); }
  }, { undoable: true });
  toast('Moved to Recently deleted', { label: 'Undo', run: undo });
}

function Cover({ it, folders, onRename, onColor }) {
  const color = it.color || '#5C6862';
  const menu = () => [
    [it.fav ? 'Remove from favorites' : 'Add to favorites', 'star', () => setOn(it, { fav: !it.fav })],
    ...(it.type !== 'note' ? [['Rename', 'compose', () => onRename(it)]] : []),
    null,
    ...(it.type === 'note' && !it.obj?.locked ? [['Make review cards', 'cards', () => cardsFromNoteAction(it.obj)], ['Map this note', 'canvas', () => mapNoteAction(it.obj)], null] : []),
    ...folders.filter((f) => f.id !== it.folder).map((f) => ['Move to ' + f.name, 'folder', () => setOn(it, { folder: f.id })]),
    ...(it.folder ? [['Take out of folder', 'folder', () => setOn(it, { folder: null })]] : []),
    ...(it.type !== 'note' ? [['Cover color', 'palette', () => onColor(it)]] : []),
    null,
    ['Delete', 'trash', () => remove(it), { destructive: true }]
  ];
  const hold = useHold((x, y) => openContext(x, y, menu(), it.title));
  const first = it.type === 'notebook' || it.type === 'pdf' ? it.obj.pages[0] : null;
  return (
    <button class="lib-cover" onClick={() => it.open(it.hit)} {...hold} onContextMenu={(e) => { e.preventDefault(); openContext(e.clientX, e.clientY, menu(), it.title); }} aria-label={`${it.title}, ${it.sub}${it.fav ? ', favorite' : ''}`}>
      <span class="lib-art" style={{ background: tint(color) }} aria-hidden="true">
        {first && <span class="lib-page" style={{ aspectRatio: `${first.w} / ${first.h}`, ...paperCss(first, 0.16) }}>{it.type === 'pdf' && <Icon d="pdf" size={26} />}</span>}
        {it.type === 'board' && <svg viewBox="0 0 120 70" width="120" height="70"><rect x="8" y="10" width="34" height="20" rx="5" fill="#fff" /><rect x="76" y="6" width="36" height="20" rx="5" fill="#fff" /><rect x="44" y="44" width="34" height="20" rx="5" fill="#fff" /><path d="M42 20h34M61 44l16-18" stroke={color} stroke-width="2" /></svg>}
        {it.type === 'unit' && <svg viewBox="0 0 120 70" width="120" height="70"><circle cx="60" cy="35" r="14" fill={color} /><circle cx="22" cy="18" r="6" fill="#fff" /><circle cx="98" cy="20" r="7" fill="#fff" /><circle cx="30" cy="56" r="6" fill="#fff" /><circle cx="92" cy="56" r="5" fill="#fff" /><path d="M28 21l20 8M91 23l-18 8M35 53l14-9M87 53l-16-9" stroke={color} stroke-width="2" /></svg>}
        {it.type === 'note' && <span class="lib-note"><Icon d={it.locked ? 'lock' : 'compose'} size={22} /></span>}
      </span>
      <span class="lib-meta">
        <span class="lib-title">{it.title}</span>
        <span class="lib-sub">{it.hit?.snip ? <em>{it.hit.page != null ? `Page ${it.hit.page + 1}: ` : ''}{it.hit.snip}</em> : <>{it.sub}{it.t ? <><span class="dot-sep" aria-hidden="true" />{when(it.t)}</> : null}</>}</span>
      </span>
      {it.fav && <span class="lib-fav" aria-hidden="true"><Icon d="star" size={14} fill /></span>}
    </button>
  );
}

export function LibraryView({ s, setModal, dark }) {
  const [sec, setSec] = useState(s.ui.libSec || 'all');
  const [folder, setFolder] = useState(null);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(s.ui.libSort || 'recent');
  const [menu, setMenu] = useState(false);
  const [dlg, setDlg] = useState(null);
  const folders = s.folders || [];
  const all = useMemo(() => items(s), [s.books, s.boards, s.units, s.notes]);
  const qq = q.trim().toLowerCase();
  let list = all.filter((it) => (sec === 'all' || (sec === 'fav' ? it.fav : it.type === sec)) && (!folder || it.folder === folder));
  if (qq) list = list.map((it) => { const inTitle = it.title.toLowerCase().includes(qq); const hit = inTitle ? null : it.find(qq); return inTitle || hit ? { ...it, hit } : null; }).filter(Boolean);
  list.sort((a, b) => (sort === 'name' ? a.title.localeCompare(b.title) : (Date.parse(b.t) || b.t || 0) - (Date.parse(a.t) || a.t || 0)));
  const due = dueCards(s.cards).length;
  const go = (k) => { setSec(k); setFolder(null); ui({ libSec: k }); };

  // Many files at once: PDFs become notebooks to write on, .md/.txt become notes,
  // and a .zip (a GoodNotes PDF backup, a downloaded Drive folder) keeps its folders.
  const importFiles = async () => {
    const picked = await pickFile('.pdf,.zip,.md,.txt,.goodnotes,application/pdf,application/zip,text/plain,text/markdown', null, true);
    if (!picked.length) return;
    toast('Importing…', null, 60000);
    let files;
    try { files = await expandZips(picked); } catch { toast('Couldn’t open that zip'); return; }
    const books = [], notes = [], made = [], skipped = { goodnotes: 0, failed: 0 };
    const byName = Object.fromEntries((getState().folders || []).map((f) => [f.name, f.id]));
    const folderFor = (dir) => { if (!dir) return folder; if (!byName[dir]) { const f = { id: uid(), name: dir, color: COVERS[made.length % COVERS.length] }; made.push(f); byName[dir] = f.id; } return byName[dir]; };
    for (const [i, [f, dir]] of files.entries()) {
      const title = f.name.replace(/\.[^.]+$/, '');
      if (/\.goodnotes$/i.test(f.name)) { skipped.goodnotes++; continue; }
      toast(`Importing ${i + 1} of ${files.length}…`, null, 60000);
      try {
        let o;
        if (/\.pdf$/i.test(f.name)) {
          const { pages, outline } = await readPdf(f);
          o = newBook(title, 'blank', COVERS[3]);
          Object.assign(o, { kind: 'pdf', att: await saveFile(f, f.name), outline, paper: 'lined', pages: pages.map((p, n) => ({ ...blankPage('blank', p.w, p.h), pdf: n, text: p.text })) });
          books.push(o);
        } else if (/\.(md|txt)$/i.test(f.name)) { o = newNote(getState(), { title, html: textHtml(await f.text()) }); notes.push(o); }
        else continue;
        o.folder = folderFor(dir);
      } catch { skipped.failed++; }
    }
    const n = books.length + notes.length;
    if (n) update((x) => {
      x.folders = [...(x.folders || []), ...made]; x.books.unshift(...books); x.notes.unshift(...notes);
      if (n === 1 && books.length) Object.assign(x.ui, { view: 'book', bookId: books[0].id, tool: 'pen' });
    }, { undoable: true });
    toast([n ? `Imported ${n} item${n > 1 ? 's' : ''}` : 'Nothing imported',
      skipped.goodnotes && `${skipped.goodnotes} .goodnotes file${skipped.goodnotes > 1 ? 's' : ''} skipped: export them as PDF in GoodNotes`,
      skipped.failed && `${skipped.failed} couldn’t be read`].filter(Boolean).join('. '), n ? { label: 'Undo', run: undo } : null, 8000);
  };
  const newWhiteboard = () => { const b = newBoard('Whiteboard ' + ((s.boards || []).length + 1)); update((x) => { x.boards.unshift(b); x.ui.view = 'wb'; x.ui.boardId = b.id; x.ui.tool = 'pen'; }, { undoable: true }); };
  const addFolder = () => setDlg({ kind: 'folder' });

  return (
    <div class="library">
      <nav class="lib-side" aria-label="Library sections">
        {SECTIONS.map(([k, n, ic]) => <button key={k} class="lib-row" aria-current={sec === k && !folder ? 'page' : undefined} onClick={() => go(k)}><Icon d={ic} size={18} /><span class="grow">{n}</span><span class="muted lib-n">{k === 'all' ? all.length : k === 'fav' ? all.filter((i) => i.fav).length : all.filter((i) => i.type === k).length}</span></button>)}
        <div class="lib-head"><span>Folders</span><button class="ib sm" aria-label="New folder" onClick={addFolder}><Icon d="plus" size={16} /></button></div>
        {folders.map((f) => <button key={f.id} class="lib-row" aria-current={folder === f.id ? 'page' : undefined} onClick={() => { setFolder(folder === f.id ? null : f.id); setSec('all'); }}
          onContextMenu={(e) => { e.preventDefault(); openContext(e.clientX, e.clientY, [['Rename', 'compose', () => setDlg({ kind: 'folder', f })], ['Delete folder', 'trash', () => { update((x) => { x.folders = x.folders.filter((y) => y.id !== f.id); for (const l of [x.books, x.boards, x.units, x.notes]) l.forEach((o) => { if (o.folder === f.id) o.folder = null; }); }, { undoable: true }); setFolder(null); }, { destructive: true }]], f.name); }}>
          <span class="folder-dot" style={{ background: f.color }} /><span class="grow">{f.name}</span></button>)}
        {!folders.length && <p class="muted" style={{ fontSize: 13, padding: '4px 12px' }}>Group anything into colored folders.</p>}
        <span style={{ flex: 1 }} />
        {due > 0 && <button class="lib-row review" onClick={() => setDlg({ kind: 'review' })}><Icon d="cards" size={18} /><span class="grow">Review</span><span class="lib-badge">{due}</span></button>}
        <button class="lib-row" onClick={() => ui({ view: 'notes', notesFilter: 'trash' })}><Icon d="trash" size={18} /><span class="grow">Recently deleted</span><span class="muted lib-n">{s.trash.length || ''}</span></button>
      </nav>
      <section class="lib-main" aria-label={folder ? folders.find((f) => f.id === folder)?.name : SECTIONS.find((x) => x[0] === sec)?.[1]}>
        <div class="lib-top">
          <h1 class="h1 serif">{folder ? folders.find((f) => f.id === folder)?.name : SECTIONS.find((x) => x[0] === sec)?.[1]}</h1>
          <label class="lib-search"><Icon d="search" size={18} /><input type="search" aria-label="Search, handwriting included" placeholder="Search, handwriting included" value={q} onInput={(e) => setQ(e.currentTarget.value)} /></label>
          <button class="ib" aria-label={sort === 'name' ? 'Sorted by name. Sort by date' : 'Sorted by date. Sort by name'} title="Sort" onClick={() => { const v = sort === 'name' ? 'recent' : 'name'; setSort(v); ui({ libSort: v }); }}><Icon d="sort" size={20} /></button>
        </div>
        {list.length ? <div class="lib-grid">{list.map((it) => <Cover key={it.type + it.id} it={it} folders={folders} onRename={(x) => setDlg({ kind: 'rename', it: x })} onColor={(x) => setDlg({ kind: 'color', it: x })} />)}</div>
          : <div class="empty" style={{ marginTop: 64 }}><Icon d={qq ? 'search' : 'library'} size={28} /><span>{qq ? 'Nothing matches. Handwriting is searchable once you tap Search in a notebook.' : 'Nothing here yet. Tap + to start a notebook or import files.'}</span></div>}
      </section>
      <div class="lib-add">
        <button class="fab" aria-label="New" aria-haspopup="menu" aria-expanded={String(menu)} onClick={() => setMenu(!menu)}><Icon d="plus" size={26} /></button>
        {menu && <Menu label="New" onClose={() => setMenu(false)} style={{ bottom: 72, right: 0 }} items={[
          ['Notebook', 'notebook', () => setDlg({ kind: 'book' })],
          ['Import files', 'pdf', importFiles],
          ['Whiteboard', 'canvas', newWhiteboard],
          ['Unit', 'map', () => setModal({ kind: 'units' })],
          ['Note', 'compose', () => makeNote()]
        ]} />}
      </div>
      {dlg?.kind === 'book' && <NewBook close={() => setDlg(null)} folder={folder} dark={dark} />}
      {dlg?.kind === 'folder' && <FolderDialog f={dlg.f} close={() => setDlg(null)} />}
      {dlg?.kind === 'rename' && <Rename it={dlg.it} close={() => setDlg(null)} />}
      {dlg?.kind === 'color' && (
        <Dialog title="Cover color" onClose={() => setDlg(null)} width={360}>
          <div class="cover-pick" role="radiogroup" aria-label="Cover color">
            {COVERS.map((c) => <button key={c} role="radio" aria-checked={String(dlg.it.color === c)} aria-label={c} style={{ background: c }} onClick={() => { setOn(dlg.it, { color: c }); setDlg(null); }} />)}
          </div>
        </Dialog>
      )}
      {dlg?.kind === 'review' && <ReviewSheet s={s} close={() => setDlg(null)} />}
    </div>
  );
}

function NewBook({ close, folder, dark }) {
  const darkApp = !!dark;
  const [title, setTitle] = useState(''), [paper, setPaper] = useState('lined'), [color, setColor] = useState(COVERS[0]);
  const [tone, setTone] = useState(darkApp ? 'dark' : 'white'), [land, setLand] = useState(false);
  const make = () => { const b = newBook(title.trim() || 'New notebook', paper, color, tone, land); b.folder = folder || null; update((x) => { x.books.unshift(b); x.ui.view = 'book'; x.ui.bookId = b.id; x.ui.tool = 'pen'; }, { undoable: true }); close(); };
  return (
    <Dialog title="New notebook" onClose={close} width={560}>
      <input class="input" aria-label="Notebook name" placeholder="Name" value={title} onInput={(e) => setTitle(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && make()} autoFocus />
      <div class="paper-pick" role="radiogroup" aria-label="Paper">
        {PAPERS.map(([k, n]) => <button key={k} role="radio" aria-checked={String(paper === k)} onClick={() => setPaper(k)}><span class="paper-swatch" style={{ aspectRatio: land ? '1056 / 816' : '816 / 1056', ...paperCss({ paper: k, tone, w: land ? 1056 : 816, h: land ? 816 : 1056 }, 0.1) }} /><span>{n}</span></button>)}
      </div>
      <div class="nb-row">
        <div class="tone-pick" role="radiogroup" aria-label="Page color">
          {Object.entries(TONES).map(([k, t]) => <button key={k} role="radio" aria-checked={String(tone === k)} aria-label={t.name + ' pages'} title={t.name} style={{ background: t.bg }} onClick={() => setTone(k)} />)}
        </div>
        <div class="seg sm orient" role="radiogroup" aria-label="Page orientation">
          <button role="radio" aria-checked={String(!land)} aria-label="Portrait" title="Portrait" onClick={() => setLand(false)}><span class="orient-ico" /></button>
          <button role="radio" aria-checked={String(land)} aria-label="Landscape" title="Landscape" onClick={() => setLand(true)}><span class="orient-ico land" /></button>
        </div>
      </div>
      <div class="swatches" role="radiogroup" aria-label="Cover color">{COVERS.map((c) => <button key={c} role="radio" aria-label="Cover color" aria-checked={String(color === c)} style={{ background: c }} onClick={() => setColor(c)} />)}</div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button class="btn primary" onClick={make}><Icon d="check" size={18} />Create</button></div>
    </Dialog>
  );
}
function FolderDialog({ f, close }) {
  const [name, setName] = useState(f?.name || ''), [color, setColor] = useState(f?.color || COVERS[1]);
  const save = () => { const n = name.trim() || 'New folder'; update((x) => { if (f) Object.assign(x.folders.find((y) => y.id === f.id), { name: n, color }); else x.folders.push({ id: uid(), name: n, color }); }, { undoable: true }); close(); };
  return (
    <Dialog title={f ? 'Folder' : 'New folder'} onClose={close} width={440}>
      <input class="input" aria-label="Folder name" placeholder="Name" value={name} onInput={(e) => setName(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && save()} autoFocus />
      <div class="swatches" role="radiogroup" aria-label="Folder color">{COVERS.map((c) => <button key={c} role="radio" aria-label="Folder color" aria-checked={String(color === c)} style={{ background: c }} onClick={() => setColor(c)} />)}</div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button class="btn primary" onClick={save}><Icon d="check" size={18} />Save</button></div>
    </Dialog>
  );
}
function Rename({ it, close }) {
  const [v, setV] = useState(it.title);
  const save = () => { setOn(it, { title: v.trim() || it.title }); close(); };
  return (
    <Dialog title="Rename" onClose={close} width={440}>
      <input class="input" aria-label="Name" value={v} onInput={(e) => setV(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && save()} autoFocus />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><button class="btn primary" onClick={save}><Icon d="check" size={18} />Save</button></div>
    </Dialog>
  );
}
