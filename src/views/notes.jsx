import { useEffect, useMemo, useState } from 'preact/hooks';
import { update, ui, undo, trash, restoreFromTrash, purgeTrash, settings as setS, getState } from '../store.js';
import { cardsFromNote } from '../study.jsx';
import { mapNote } from '../claude.js';
import { newBoard } from '../model.js';
import { Icon, Editable, Field, toast, Menu, Dialog, links, useSize, useHold, openContext, SwipeRow } from '../ui.jsx';
import { NOTE_TEMPLATES, newNote, plain, tagsOf, uid } from '../model.js';
import { FormatBar } from './format.jsx';
import { noteMarkdown, safeName } from '../export.js';
import { download, mailto } from '../util.js';
import * as lock from '../lock.js';

const when = (iso) => {
  const d = new Date(iso); const now = new Date();
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
};

export function makeNote({ template, notebook, title, html } = {}) {
  const s = getState();
  const tpl = template ? (NOTE_TEMPLATES.find((t) => t[0] === template) || s.templates.find((t) => t.id === template)) : null;
  const date = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const t = Array.isArray(tpl) ? { title: tpl[2], html: tpl[3] } : tpl || {};
  const nb = notebook || (s.ui.notesFilter?.startsWith('nb:') ? s.ui.notesFilter.slice(3) : null);
  const n = newNote(s, { notebook: nb, title: title ?? (t.title || '').replace('{date}', date), html: html ?? t.html ?? '' });
  update((x) => { x.notes.unshift(n); x.ui.noteId = n.id; x.ui.view = 'notes'; if (x.ui.notesFilter === 'trash' || x.ui.notesFilter?.startsWith('tag:')) x.ui.notesFilter = 'all'; }, { undoable: true });
  return n.id;
}

// Links between notes: [[Title]] finds a note by title, or makes it.
links.resolve = (title) => {
  const s = getState();
  const hit = s.notes.find((n) => (n.title || '').toLowerCase() === title.toLowerCase());
  if (hit) return hit.id;
  const n = newNote(s, { title });
  update((x) => { x.notes.push(n); });
  return n.id;
};
links.open = (id) => { if (getState().notes.some((n) => n.id === id)) ui({ view: 'notes', noteId: id, notesFilter: 'all' }); else toast('That note was deleted. Look in Recently deleted.'); };

export function filterNotes(s, f, q) {
  let list = s.notes;
  if (f === 'pinned') list = list.filter((n) => n.pinned);
  else if (f?.startsWith('nb:')) list = list.filter((n) => n.notebook === f.slice(3));
  else if (f?.startsWith('tag:')) list = list.filter((n) => !n.locked && tagsOf(n.html).includes(f.slice(4)));
  if (q) { const k = q.toLowerCase(); list = list.filter((n) => (n.title || '').toLowerCase().includes(k) || (!n.locked && (plain(n.html).toLowerCase().includes(k) || attText(s, n).includes(k)))); }
  return [...list].sort((a, b) => (b.pinned - a.pinned) || (b.updated > a.updated ? 1 : -1));
}
const attText = (s, n) => ((n.html || '').match(/f-[a-z0-9]{6,10}/g) || []).map((id) => (s.ocr?.[id] || '')).join(' ').toLowerCase();
export const allTags = (s) => { const c = {}; s.notes.forEach((n) => !n.locked && tagsOf(n.html).forEach((t) => { c[t] = (c[t] || 0) + 1; })); return Object.entries(c).sort((a, b) => b[1] - a[1]); };

/* ---------- Actions on one note, shared by swipes, press-and-hold menus and the ••• menu ---------- */
export function deleteNote(id) {
  update((x) => { const n = x.notes.find((y) => y.id === id); if (!n) return; trash(x, 'note', n); x.notes = x.notes.filter((y) => y.id !== id); if (x.ui.noteId === id) x.ui.noteId = null; }, { undoable: true });
  toast('Note moved to Recently deleted', { label: 'Undo', run: undo });
}
export function togglePin(id) {
  update((x) => { const n = x.notes.find((y) => y.id === id); n.pinned = !n.pinned; }, { undoable: true });
}
export const noteMenu = (n, open) => [
  ...(open ? [['Open', 'compose', open], null] : []),
  [n.pinned ? 'Unpin' : 'Pin', 'pin', () => togglePin(n.id)],
  ...(n.locked ? [] : [['Make review cards', 'cards', () => cardsFromNoteAction(n)], ['Map this note', 'canvas', () => mapNoteAction(n)]]),
  null,
  ['Delete', 'trash', () => deleteNote(n.id), { destructive: true }]
];

function NoteRow({ s, n, current, oneBook }) {
  const hold = useHold((x, y) => openContext(x, y, noteMenu(n), n.title || 'New note'));
  const book = s.notebooks.find((b) => b.id === n.notebook)?.name || 'Notes';
  return (
    <SwipeRow label={n.title || 'New note'} onFull={() => deleteNote(n.id)} actions={[
      { label: n.pinned ? 'Unpin' : 'Pin', icon: 'pin', run: () => togglePin(n.id) },
      { label: 'Delete', icon: 'trash', run: () => deleteNote(n.id), destructive: true }
    ]}>
      <button class="note-row" aria-current={current ? 'page' : 'false'} onClick={() => ui({ noteId: n.id })} {...hold}>
        <span class="nr-title">{n.pinned && <Icon d="pin" size={14} />}{n.locked && <Icon d="lock" size={14} />}<span>{n.title || 'New note'}</span></span>
        <span class="nr-meta">{when(n.updated)}{oneBook ? '' : ', ' + book}</span>
        <span class="nr-snip">{n.locked ? 'Locked' : plain(n.html).split('\n')[0] || 'No text yet'}</span>
      </button>
    </SwipeRow>
  );
}

/* ---------- The sidebar while in Notes ---------- */
export function NotesRail({ s }) {
  const f = s.ui.notesFilter || 'all';
  const [menu, setMenu] = useState(null);
  const [naming, setNaming] = useState(null); // { id?, name }
  const row = (key, label, icon, count, extra) => (
    <div style={{ position: 'relative', display: 'flex' }} key={key}>
      <button class="row" style={{ flex: 1 }} aria-current={f === key ? 'page' : 'false'} onClick={() => ui({ notesFilter: key })}>
        <Icon d={icon} size={18} /><span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>{count != null && <span class="count">{count}</span>}
      </button>{extra}
    </div>
  );
  const tags = allTags(s);
  return (
    <nav aria-label="Notebooks and tags">
      {row('all', 'All notes', 'notebook', s.notes.length)}
      {row('pinned', 'Pinned', 'pin', s.notes.filter((n) => n.pinned).length)}
      <div class="rail-head"><span>Notebooks</span><button class="ib sm" aria-label="New notebook" onClick={() => setNaming({ name: '' })}><Icon d="plus" size={14} /></button></div>
      {s.notebooks.map((b) => row('nb:' + b.id, b.name, 'folder', s.notes.filter((n) => n.notebook === b.id).length,
        <>
          <button class="ib sm" aria-label={'Options for ' + b.name} onClick={() => setMenu(b.id)}><Icon d="more" size={16} /></button>
          {menu === b.id && <Menu label={b.name} onClose={() => setMenu(null)} style={{ top: 40, right: 4 }} items={[
            ['Rename', 'pencil', () => setNaming({ id: b.id, name: b.name })],
            ['Delete notebook', 'trash', () => {
              if (s.notebooks.length < 2) { toast('Keep at least one notebook.'); return; }
              update((x) => { const book = x.notebooks.find((y) => y.id === b.id); const notes = x.notes.filter((n) => n.notebook === b.id); trash(x, 'notebook', { id: b.id, book, notes }, book.name + ` (${notes.length} notes)`); x.notebooks = x.notebooks.filter((y) => y.id !== b.id); x.notes = x.notes.filter((n) => n.notebook !== b.id); x.ui.notesFilter = 'all'; }, { undoable: true });
              toast('Notebook moved to Recently deleted', { label: 'Undo', run: undo });
            }, { destructive: true }]
          ]} />}
        </>))}
      {tags.length > 0 && <div class="rail-head"><span>Tags</span></div>}
      {tags.slice(0, 20).map(([t, c]) => row('tag:' + t, '#' + t, 'tag', c))}
      <div style={{ flex: 1 }} />
      {row('trash', 'Recently deleted', 'trash', s.trash.length || null)}
      {naming && <Dialog title={naming.id ? 'Rename notebook' : 'New notebook'} onClose={() => setNaming(null)} width={420}>
        <form onSubmit={(e) => { e.preventDefault(); const name = naming.name.trim(); if (!name) return; if (naming.id) update((x) => { x.notebooks.find((b) => b.id === naming.id).name = name; }, { undoable: true }); else { const id = 'nb-' + uid(); update((x) => { x.notebooks.push({ id, name }); x.ui.notesFilter = 'nb:' + id; }, { undoable: true }); } setNaming(null); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input class="input" autoFocus aria-label="Notebook name" placeholder="For example: Biochemistry 9" value={naming.name} onInput={(e) => setNaming({ ...naming, name: e.currentTarget.value })} />
          <button class="btn" type="submit" style={{ alignSelf: 'flex-end' }}>{naming.id ? 'Rename' : 'Create'}</button>
        </form>
      </Dialog>}
    </nav>
  );
}

/* ---------- The Notes view ---------- */
export function NotesView({ s }) {
  const size = useSize();
  const f = s.ui.notesFilter || 'all';
  const [q, setQ] = useState('');
  const [menu, setMenu] = useState(null);
  if (f === 'trash') return <TrashView s={s} />;
  const list = filterNotes(s, f, q);
  const picked = s.notes.find((n) => n.id === s.ui.noteId);
  const cur = picked || (size === 'compact' ? null : list[0]) || null;
  // Phones show the list or the note, never both, like Notes on iPhone.
  const pane = size === 'compact' ? (picked ? ' show-note' : ' show-list') : '';
  const title = f === 'all' ? 'All notes' : f === 'pinned' ? 'Pinned' : f.startsWith('tag:') ? '#' + f.slice(4) : s.notebooks.find((b) => 'nb:' + b.id === f)?.name || 'Notes';
  const templates = [...NOTE_TEMPLATES.map(([id, name]) => [name, null, () => makeNote({ template: id === 'blank' ? null : id })]), ...(s.templates.length ? [null, ...s.templates.map((t) => [t.name, 'doc', () => makeNote({ template: t.id })])] : [])];
  return (
    <div class={'notes-split' + pane}>
      <div class="notes-list" role="navigation" aria-label={title}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 4px 4px', position: 'relative' }}>
          <h1 class="h1" style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</h1>
          <button class="ib" style={{ background: 'var(--card)', color: 'var(--text)' }} aria-label="New note" aria-haspopup="menu" aria-expanded={String(menu === 'new')} onClick={() => setMenu(menu === 'new' ? null : 'new')}><Icon d="compose" size={18} /></button>
          {menu === 'new' && <Menu label="New note" onClose={() => setMenu(null)} style={{ top: 48, right: 0 }} items={templates} />}
        </div>
        <input class="input" type="search" placeholder="Search notes, tags and photos" aria-label="Search notes" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        <div class="list-anim">
          {list.map((n) => <NoteRow key={n.id} s={s} n={n} current={cur?.id === n.id} oneBook={s.notebooks.length < 2} />)}
        </div>
        {!list.length && (q ? <p class="muted" style={{ fontSize: 13, padding: 8 }}>No notes match “{q}”.</p> : <div class="empty"><Icon d="notebook" size={28} /><span>No notes here yet</span><button class="btn sm" onClick={() => makeNote()}>New note</button></div>)}
      </div>
      <div class="note-pane" style={{ flex: 1, minWidth: 0, position: 'relative' }}>
        {cur ? <NoteEditor key={cur.id} s={s} note={cur} back={size === 'compact' ? () => ui({ noteId: null }) : null} /> : (
          <div class="empty" style={{ position: 'absolute', inset: 0 }}><Icon d="compose" size={32} /><span style={{ fontSize: 17, fontWeight: 600, color: 'var(--text)' }}>Write anything</span><span>Type # for a heading, - for a list, [] for a checklist.</span><button class="btn" onClick={() => makeNote()}>New note</button></div>
        )}
      </div>
    </div>
  );
}

function NoteEditor({ s, note, back }) {
  const [menu, setMenu] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [unlocked, setUnlocked] = useState(lock.isUnlocked());
  const [plainHtml, setPlainHtml] = useState(null);
  useEffect(() => lock.onLockChange(setUnlocked), []);
  useEffect(() => { if (note.locked && unlocked) lock.open(note.locked).then(setPlainHtml).catch(() => setPlainHtml(null)); else setPlainHtml(null); }, [note.id, unlocked, !!note.locked]);
  const setN = (patch, undoable) => update((x) => { Object.assign(x.notes.find((n) => n.id === note.id), patch, { updated: new Date().toISOString() }); }, { undoable });
  const book = s.notebooks.find((b) => b.id === note.notebook);
  const backlinks = useMemo(() => s.notes.filter((n) => n.id !== note.id && !n.locked && (n.html || '').includes(`data-note="${note.id}"`)), [s.notes, note.id]);
  const del = () => deleteNote(note.id);
  const doLock = async () => {
    if (!s.settings.lock) { setSheet('create'); return; }
    if (!lock.isUnlocked()) { setSheet('unlock-then-lock'); return; }
    const box = await lock.seal(note.html || ''); setN({ locked: box, html: '' }, true); toast('Note locked');
  };
  const removeLock = async () => { const h = await lock.open(note.locked); setN({ locked: null, html: h }, true); toast('Lock removed'); };
  const isLockedView = note.locked && plainHtml == null;
  const body = note.locked ? plainHtml : note.html;
  const saveBody = async (h) => { if (note.locked) { if (lock.isUnlocked()) setN({ locked: await lock.seal(h) }); } else if (h !== note.html) setN({ html: h }); };
  const moreItems = [
    [note.pinned ? 'Unpin' : 'Pin', 'pin', () => setN({ pinned: !note.pinned })],
    note.locked ? ['Remove lock', 'lockOpen', removeLock, { disabled: !unlocked }] : ['Lock note', 'lock', doLock],
    null,
    ...s.notebooks.filter((b) => b.id !== note.notebook).map((b) => ['Move to ' + b.name, 'folder', () => { setN({ notebook: b.id }, true); toast('Moved to ' + b.name); }]),
    null,
    ['Save as template', 'doc', () => setSheet('template'), { disabled: !!note.locked }],
    ['Export as Markdown', 'download', () => download(safeName(note.title) + '.md', noteMarkdown(note), 'text/markdown'), { disabled: !!note.locked }],
    ['Email', 'mail', () => mailto('', note.title, plain(note.html)), { disabled: !!note.locked }],
    ['Print or save as PDF', 'doc', () => window.print(), { disabled: !!isLockedView }],
    null,
    ['Delete', 'trash', del, { destructive: true }]
  ];
  return (
    <>
      {!isLockedView && <div class="float noprint fmt-wrap" style={{ top: 12, left: 0, right: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ pointerEvents: 'auto' }}><FormatBar s={s} /></div></div>}
      {back && <button class="back-btn noprint" onClick={back}><Icon d="chevLeft" size={20} />Notes</button>}
      <div class="scroll note-scroll" style={{ padding: '80px 48px 120px' }}>
        <article class="fade-in" style={{ zoom: 'var(--zoom)', maxWidth: 680, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <header style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 12, borderBottom: '1px solid var(--rule)', position: 'relative' }}>
            <Field value={note.title} onChange={(v) => setN({ title: v })} ph="New note" label="Note title" style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.12, fontFamily: 'var(--doc-font)' }} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }} class="muted">
              <span>Edited {when(note.updated)}{s.notebooks.length > 1 ? ', ' + (book?.name || 'Notes') : ''}</span>
              <span style={{ flex: 1 }} />
              {note.locked && unlocked && <button class="ib sm noprint" aria-label="Lock now" onClick={() => lock.lockNow()}><Icon d="lock" size={16} /></button>}
              <button class="ib sm noprint" aria-label={note.pinned ? 'Unpin note' : 'Pin note'} aria-pressed={String(note.pinned)} onClick={() => setN({ pinned: !note.pinned })}><Icon d="pin" size={16} /></button>
              <button class="ib sm noprint" aria-label="More for this note" aria-haspopup="menu" aria-expanded={String(menu === 'more')} onClick={() => setMenu(menu === 'more' ? null : 'more')}><Icon d="more" size={18} /></button>
              {menu === 'more' && <Menu label="Note options" onClose={() => setMenu(null)} style={{ top: 64, right: 0 }} items={moreItems} />}
            </div>
          </header>
          {isLockedView ? (
            <div class="empty" style={{ padding: '64px 0' }}><Icon d="lock" size={32} /><span style={{ fontSize: 17, fontWeight: 600, color: 'var(--text)' }}>This note is locked</span><span>Enter your notes passcode to view it.</span><button class="btn" onClick={() => setSheet('unlock')}>View note</button></div>
          ) : (
            <Editable html={body} onChange={saveBody} ph="Start writing" label="Note text" style={{ fontSize: 17, minHeight: 320 }} />
          )}
          {backlinks.length > 0 && !isLockedView && (
            <section class="noprint" style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--rule)', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <span class="label">Linked from</span>
              {backlinks.map((n) => <button key={n.id} class="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => ui({ noteId: n.id })}><Icon d="link" size={14} />{n.title || 'Untitled'}</button>)}
            </section>
          )}
        </article>
      </div>
      {(sheet === 'create') && <PasscodeSheet mode="create" onClose={() => setSheet(null)} onDone={async (rec) => { setS({ lock: rec }); setSheet(null); const box = await lock.seal(note.html || ''); setN({ locked: box, html: '' }, true); toast('Note locked'); }} />}
      {(sheet === 'unlock' || sheet === 'unlock-then-lock') && <PasscodeSheet mode="unlock" record={s.settings.lock} onClose={() => setSheet(null)} onDone={async () => { const then = sheet; setSheet(null); if (then === 'unlock-then-lock') { const box = await lock.seal(note.html || ''); setN({ locked: box, html: '' }, true); toast('Note locked'); } }} />}
      {sheet === 'template' && <NameSheet title="Save as template" ph="Template name" initial={note.title} onClose={() => setSheet(null)} onDone={(name) => { update((x) => { x.templates.push({ id: 'tpl-' + uid(), name, title: note.title, html: note.html }); }, { undoable: true }); setSheet(null); toast(`“${name}” is in the New note menu`); }} />}
    </>
  );
}

export function NameSheet({ title, ph, initial = '', onDone, onClose }) {
  const [v, setV] = useState(initial);
  return (
    <Dialog title={title} onClose={onClose} width={420}>
      <form onSubmit={(e) => { e.preventDefault(); v.trim() && onDone(v.trim()); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <input class="input" autoFocus aria-label={ph} placeholder={ph} value={v} onInput={(e) => setV(e.currentTarget.value)} />
        <button class="btn" type="submit" style={{ alignSelf: 'flex-end' }}>Save</button>
      </form>
    </Dialog>
  );
}

export function PasscodeSheet({ mode, record, onDone, onClose }) {
  const [a, setA] = useState(''); const [b, setB] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setErr('');
    if (mode === 'create') {
      if (a.length < 4) { setErr('Use at least 4 characters.'); return; }
      if (a !== b) { setErr('The passcodes don’t match.'); return; }
      setBusy(true); onDone(await lock.createPasscode(a));
    } else {
      setBusy(true); const ok = await lock.unlock(a, record); setBusy(false);
      if (ok) onDone(); else { setErr('That passcode isn’t right.'); setA(''); }
    }
  };
  return (
    <Dialog title={mode === 'create' ? 'Set a notes passcode' : 'Enter notes passcode'} onClose={onClose} width={420}>
      <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {mode === 'create' && <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Locked notes are encrypted on this device with this passcode. If you forget it, locked notes can’t be recovered.</p>}
        <input class="input" type="password" autoFocus autocomplete={mode === 'create' ? 'new-password' : 'current-password'} aria-label="Passcode" placeholder="Passcode" value={a} onInput={(e) => setA(e.currentTarget.value)} />
        {mode === 'create' && <input class="input" type="password" autocomplete="new-password" aria-label="Confirm passcode" placeholder="Confirm passcode" value={b} onInput={(e) => setB(e.currentTarget.value)} />}
        {err && <span role="alert" style={{ fontSize: 13, color: 'var(--O)', fontWeight: 600 }}>{err}</span>}
        <button class="btn" type="submit" disabled={busy || !a} style={{ alignSelf: 'flex-end' }}>{busy ? 'One moment…' : mode === 'create' ? 'Set passcode' : 'Unlock'}</button>
      </form>
    </Dialog>
  );
}

/* ---------- Recently deleted ---------- */
function TrashView({ s }) {
  const days = (t) => Math.max(1, 30 - Math.floor((Date.now() - t) / 86400000));
  const kinds = { note: 'Note', unit: 'Unit', notebook: 'Notebook' };
  return (
    <div class="scroll">
      <div class="page" style={{ maxWidth: 760, gap: 20 }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 12 }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}><h1 class="h1">Recently deleted</h1><span class="muted" style={{ fontSize: 14 }}>Removed for good after 30 days.</span></div>
          {s.trash.length > 0 && <button class="btn ghost sm danger-text" onClick={() => { purgeTrash(); toast('Recently deleted is empty', { label: 'Undo', run: undo }); }}>Delete all now</button>}
        </div>
        <div class="rows">
          {s.trash.map((t) => (
            <SwipeRow key={t.id} label={t.label} actions={[
              { label: 'Restore', icon: 'undo', run: () => { restoreFromTrash(t.id); toast('Restored', { label: 'Undo', run: undo }); } },
              { label: 'Delete', icon: 'trash', destructive: true, run: () => { purgeTrash(t.id); toast('Deleted', { label: 'Undo', run: undo }); } }
            ]}>
            <div class="rowline">
              <span class="muted"><Icon d={t.kind === 'unit' ? 'map' : t.kind === 'notebook' ? 'folder' : 'notebook'} size={20} /></span>
              <span class="grow"><span style={{ fontWeight: 600 }}>{t.label}</span><span class="note">{kinds[t.kind]}, {days(t.deletedAt)} days left</span></span>
              <button class="btn ghost sm" onClick={() => { restoreFromTrash(t.id); toast('Restored', { label: 'Undo', run: undo }); }}>Restore</button>
              <button class="ib sm" aria-label={'Delete ' + t.label + ' now'} onClick={() => { purgeTrash(t.id); toast('Deleted', { label: 'Undo', run: undo }); }}><Icon d="trash" size={16} /></button>
            </div>
            </SwipeRow>
          ))}
        </div>
        {!s.trash.length && <div class="empty"><Icon d="trash" size={28} /><span>Nothing deleted.</span></div>}
      </div>
    </div>
  );
}

// Lines written as "term :: meaning" or Q:/A: pairs become review cards.
export function cardsFromNoteAction(n) {
  const cards = cardsFromNote(n);
  if (!cards.length) { toast('Write lines like “enzyme :: a protein that speeds up a reaction” to make cards.'); return; }
  update((x) => { x.cards.push(...cards); }, { undoable: true });
  toast(`${cards.length} review card${cards.length > 1 ? 's' : ''} made`, { label: 'Undo', run: undo });
}
// Claude reads this one note and lays it out as a concept map on a new whiteboard.
export async function mapNoteAction(n) {
  const st = getState().settings;
  if (!st.claudeOn || !st.claudeUrl) { toast('Mapping a note uses Claude. Set it up in Settings › Claude.'); return; }
  toast('Mapping your note…', null, 8000);
  try {
    const m = await mapNote(st.claudeUrl, n.title || 'Untitled', plain(n.html).slice(0, 6000));
    const b = newBoard(n.title ? n.title + ' map' : 'Note map');
    const kids = (id) => m.nodes.filter((x) => (x.parent || 'center') === id);
    const place = (id, x, y, a0, a1, depth) => { const ch = kids(id); ch.forEach((c, i) => { const a = a0 + ((a1 - a0) * (i + 0.5)) / ch.length; const r = 260 * depth; const cx = Math.round(Math.cos(a) * r), cy = Math.round(Math.sin(a) * r * 0.75); b.items.push({ id: c.id, code: c.id, stage: 0, x: cx - 90, y: cy - 24, w: 180, title: c.label, std: '', sep: '', dci: '', ccc: '', align: '', note: '' }); b.links.push([id, c.id]); place(c.id, cx, cy, a - (a1 - a0) / ch.length / 2, a + (a1 - a0) / ch.length / 2, depth + 1); }); };
    b.items.push({ id: 'center', code: 'center', stage: 0, x: -110, y: -28, w: 220, title: m.center, std: '', sep: '', dci: '', ccc: '', align: '', note: '' });
    place('center', 0, 0, 0, Math.PI * 2, 1);
    update((x) => { x.boards.unshift(b); x.ui.view = 'wb'; x.ui.boardId = b.id; x.ui.tool = 'select'; }, { undoable: true });
    toast('Mapped. Move the cards to make it yours.');
  } catch { toast('Couldn’t map this note. Check Settings › Claude.'); }
}
