// Home: the first thing you see. Capture a thought, see what's next, pick up where you left off.
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ui, update, getState } from '../store.js';
import { Icon, toast, esc, useHold, openContext, Menu, Dialog, useSize } from '../ui.jsx';
import { settings as setS } from '../store.js';
import { update as upd2, undo as undo2, trash as trash2 } from '../store.js';
import { plain, uid } from '../model.js';
import { schedule, short, lessonProgress } from '../util.js';
import { eventIndex, isoOf } from '../ical.js';
import { makeNote, noteMenu } from './notes.jsx';
import { dueCards } from '../study.jsx';
import { COVERS, COVER_GROUPS, coverOf } from '../covers.js';
import { pickFile, attach, RecordSheet, DictateSheet, SketchSheet } from '../capture.jsx';
import { askClaude } from '../claude.js';

const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Working late' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };

function openTasks(s) {
  const out = [];
  for (const n of s.notes) {
    if (n.locked || !n.html || !n.html.includes('class="check"')) continue;
    const doc = new DOMParser().parseFromString(n.html, 'text/html');
    doc.querySelectorAll('ul.check > li').forEach((li, i) => { const t = li.textContent.trim(); if (!li.classList.contains('done') && t) out.push({ note: n, i, t }); });
  }
  return out.sort((a, b) => (b.note.updated > a.note.updated ? 1 : -1));
}
function toggleTask(noteId, idx) {
  update((x) => {
    const n = x.notes.find((y) => y.id === noteId); const doc = new DOMParser().parseFromString(n.html, 'text/html');
    const li = doc.querySelectorAll('ul.check > li')[idx]; if (!li) return;
    li.classList.toggle('done'); n.html = doc.body.innerHTML; n.updated = new Date().toISOString();
  }, { undoable: true });
}
// Lesson days and imported calendar events, soonest first.
function upNext(s, n = 5) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const out = [];
  for (const u of s.units) for (const d of schedule(u).days) if (d.slot && !d.off && d.date >= start) out.push({ key: u.id + d.iso, date: d.date, sortKey: d.iso + ' 00', u, d });
  const idx = eventIndex(s.calendars), seen = new Set();
  for (let k = 0; k < 14; k++) {
    const day = new Date(start); day.setDate(start.getDate() + k); const iso = isoOf(day);
    // A multi-day event shows once, on its first day in view.
    (idx.get(iso) || []).forEach((e) => { const k = e.cal + e.title + e.date; if (seen.has(k)) return; seen.add(k); out.push({ key: k, date: day, sortKey: iso + ' ' + (e.time || '01'), e }); });
  }
  return out.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(0, n);
}
const dayLabel = (d) => {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - t) / 864e5);
  return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
};
const clock = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
function relevantNotes(s, q) {
  const words = q.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  return s.notes.filter((n) => !n.locked).map((n) => { const t = ((n.title || '') + ' ' + plain(n.html)).toLowerCase(); return { n, score: words.reduce((a, w) => a + (t.split(w).length - 1), 0) }; })
    .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 5).map((x) => x.n);
}

/* ---------- Widgets ---------- */
// Each widget lists the sizes it comes in: S is one square, M two side by side, L a two-by-two block.
export const WIDGETS = {
  today: { name: 'Agenda', sizes: ['L', 'M'], icon: 'cal', about: 'The date and what’s on today.' },
  week: { name: 'This week', sizes: ['M'], icon: 'pacing', about: 'Lessons, events and days off, Monday to Friday.' },
  progress: { name: 'Unit progress', sizes: ['S'], icon: 'map', about: 'How far through the unit you are.' },
  next: { name: 'Next lesson', sizes: ['W', 'L'], icon: 'play', about: 'Your next lesson, ready to teach.' },
  todo: { name: 'To do', sizes: ['T', 'S', 'M'], icon: 'checklist', about: 'Sticky notes from the checklists in your notes.' },
  notes: { name: 'Recent notes', sizes: ['M', 'L'], icon: 'notebook', about: 'Your latest and pinned notes.' },
  units: { name: 'Units', sizes: ['F', 'M'], icon: 'map', about: 'Your units, with their covers.' },
  upnext: { name: 'Up next', sizes: ['M', 'L'], icon: 'clock', about: 'Lessons and events, grouped by day.' },
  review: { name: 'Review', sizes: ['S'], icon: 'cards', about: 'Review cards due today, from your notes and handwriting.' }
};
export const DEFAULT_HOME = [['next', 'W'], ['todo', 'T'], ['units', 'F']];
const SIZE_NAME = { S: 'Small', M: 'Medium', L: 'Large', W: 'Wide', T: 'Tall', F: 'Full width' };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function todayData(s) {
  const now = new Date(); now.setHours(0, 0, 0, 0); const t = iso(now);
  const items = [];
  for (const u of s.units) for (const d of schedule(u).days) if (d.iso === t && d.slot && !d.off) items.push({ u, slot: d.slot, key: u.id + t, color: 'var(--tint)', title: d.slot.title + (d.slot.of > 1 ? `, day ${d.slot.part}` : ''), sub: `${u.course}, ${d.slot.pt ? 'performance task' : 'lesson ' + d.slot.code.slice(1)}`, go: () => ui({ unitId: u.id, view: d.slot.pt ? 'cal' : 'lesson', sel: d.slot.code }) });
  (eventIndex(s.calendars).get(t) || []).forEach((e, i) => items.push({ key: 'e' + i, color: e.color, title: e.title, sub: e.time ? clock(e.time) : 'All day', time: e.time || '00' }));
  const next = upNext(s, 12).find((x) => x.u);
  return { now, items, next };
}

function WToday({ s, size, edit, setModal }) {
  const { now, items, next } = todayData(s);
  const open = items.find((x) => x.go)?.go || (next && (() => ui({ unitId: next.u.id, view: next.d.slot.pt ? 'cal' : 'lesson', sel: next.d.slot.code })));
  const list = items.slice(0, size === 'L' ? 3 : 2);
  return (
    <div class={'w-today ' + size}>
      <div class="w-date"><span class="big">{now.getDate()}</span><span class="w-date-words"><b>{now.toLocaleDateString('en-US', { weekday: 'long' })}</b><span>{now.toLocaleDateString('en-US', { month: 'long' })}</span></span></div>
      <div class="w-list">
        {list.map((x) => (
          <button key={x.key} class="w-row" disabled={!x.go || edit} onClick={x.go}><span class="bar" style={{ background: x.color }} /><span class="grow"><span class="t">{x.title}</span><span class="m">{x.sub}</span></span></button>
        ))}
        {!list.length && <>
          <span class="m">Nothing today</span>
          {!next && <div class="w-starts">
            {!s.units.length && <button class="w-start" disabled={edit} onClick={() => setModal({ kind: 'units' })}><Icon d="map" size={20} /><span>Start a unit</span></button>}
            {!s.calendars.length && <button class="w-start" disabled={edit} onClick={() => setModal({ kind: 'calendars' })}><Icon d="cal" size={20} /><span>Import a calendar</span></button>}
          </div>}
          {next && <button class="w-row" disabled={edit} onClick={open}><span class="bar" style={{ background: 'var(--tint)' }} /><span class="grow"><span class="t">{next.d.slot.title}</span><span class="m">Next, {dayLabel(next.date)}</span></span></button>}
        </>}
      </div>
    </div>
  );
}

// Static artwork from covers.js, never user text.
const Cover = ({ name, class: c }) => <span class={'cover-art ' + (c || '')} aria-hidden="true" dangerouslySetInnerHTML={{ __html: COVERS[name] }} />;

function WNext({ s, edit, setModal, setPresent }) {
  const { items, next } = todayData(s);
  const now = items.find((x) => x.u);
  const pick = now ? { u: now.u, slot: now.slot, when: 'Today' } : next ? { u: next.u, slot: next.d.slot, when: dayLabel(next.date) } : null;
  if (!pick) return <div class="w-empty center"><span>No lessons scheduled</span><button class="linkish" disabled={edit} onClick={() => setModal({ kind: 'units' })}>Start a unit</button></div>;
  const { u, slot } = pick;
  const open = () => ui({ unitId: u.id, view: slot.pt ? 'cal' : 'lesson', sel: slot.code });
  return (
    <div class="w-next">
      <div class="w-next-text">
        <span class="m">Next, {pick.when}</span>
        <button class="w-next-title" disabled={edit} onClick={open}>{slot.title}{slot.of > 1 ? `, day ${slot.part}` : ''}</button>
        <span class="m">{u.title}, {slot.pt ? 'performance task' : 'lesson ' + slot.code.slice(1)}</span>
        <span class="w-next-acts">
          <button class="btn primary" disabled={edit || slot.pt} onClick={() => { ui({ unitId: u.id }); setPresent({ kind: 'slides', code: slot.code }); }}><Icon d="play" size={16} fill />Teach</button>
          <button class="btn ghost" disabled={edit} onClick={open}>Open</button>
        </span>
      </div>
      <Cover name={coverOf(u)} class="w-next-art" />
    </div>
  );
}

function WWeek({ s }) {
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const mon = new Date(now); const dow = now.getDay();
  mon.setDate(now.getDate() + (dow === 0 ? 1 : dow === 6 ? 2 : 1 - dow));
  const idx = eventIndex(s.calendars);
  const days = Array.from({ length: 5 }, (_, k) => { const d = new Date(mon); d.setDate(mon.getDate() + k); return d; });
  const per = days.map((d) => {
    const t = iso(d); const bars = []; let off = false;
    for (const u of s.units) for (const x of schedule(u).days) if (x.iso === t) { if (x.off) off = true; else if (x.slot) bars.push('var(--tint)'); }
    (idx.get(t) || []).forEach((e) => bars.push(e.color));
    return { d, t, bars: bars.slice(0, 3), off: off && !bars.length, today: t === iso(now) };
  });
  return (
    <div class="w-week">
      {per.map((x) => (
        <div key={x.t} class={'w-day' + (x.today ? ' today' : '') + (x.off ? ' off' : '')}>
          <span class="dow">{x.d.toLocaleDateString('en-US', { weekday: 'short' })}</span>
          <span class="num">{x.d.getDate()}</span>
          <span class="bars">{x.off ? <span class="m">Off</span> : x.bars.map((c, i) => <span key={i} style={{ background: c }} />)}</span>
        </div>
      ))}
    </div>
  );
}

function WReview({ s, setModal, edit }) {
  const due = dueCards(s.cards).length, total = (s.cards || []).length;
  return (
    <button class="w-body w-review" disabled={edit} aria-label={due ? `${due} cards to review. Start` : 'Review cards'} onClick={() => setModal({ kind: 'review' })}>
      <span class="w-icon"><Icon d="cards" size={18} /></span>
      <span class="w-big serif">{due}</span>
      <span class="w-sub">{due ? 'to review' : total ? 'All reviewed' : 'Lasso writing to make cards'}</span>
    </button>
  );
}
function WProgress({ s, setModal, edit }) {
  const u = s.units.find((x) => x.id === s.ui.unitId) || s.units[0];
  if (!u) return <div class="w-empty center"><span>No units yet</span><button class="linkish" disabled={edit} onClick={() => setModal({ kind: 'units' })}>Start a unit</button></div>;
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const days = schedule(u).days.filter((d) => d.slot);
  const lessons = days.filter((d) => !d.slot.pt), done = lessons.filter((d) => d.date < now).length;
  const pt = days.find((d) => d.slot.pt && d.date >= now);
  const C = 2 * Math.PI * 34, frac = lessons.length ? done / lessons.length : 0;
  return (
    <button class="w-progress" disabled={edit} onClick={() => ui({ unitId: u.id, view: 'cal' })}>
      <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${done} of ${lessons.length} lesson days taught`}>
        <circle cx="42" cy="42" r="34" fill="none" stroke="var(--off)" stroke-width="8" />
        {frac > 0 && <circle cx="42" cy="42" r="34" fill="none" stroke="var(--tint)" stroke-width="8" stroke-linecap="round" stroke-dasharray={`${frac * C} ${C}`} transform="rotate(-90 42 42)" />}
        <text x="42" y="48" text-anchor="middle" font-size="17" font-weight="600" fill="var(--text)">{done}/{lessons.length}</text>
      </svg>
      <span class="t one">{u.title}</span>
      <span class="m">{pt ? (Math.round((pt.date - now) / 864e5) === 0 ? 'Task today' : `Task in ${Math.round((pt.date - now) / 864e5)} days`) : done >= lessons.length ? 'Unit done' : `${lessons.length - done} lessons left`}</span>
    </button>
  );
}

// The pen mark as a mask; a page-relative address, so it works from any folder.
const PEN = 'url(./brand/greenbound-mark.svg)';
const PAPER = ['#F6E27F', '#F8C79B', '#C9E4C5', '#C8D8F2'];
// Adds a line to the "To do" note's checklist, making the note if it isn't there.
function addTask(text) {
  update((x) => {
    let n = x.notes.find((y) => !y.locked && y.title === 'To do');
    if (!n) { const t = new Date().toISOString(); n = { id: uid(), title: 'To do', html: '', notebook: x.notebooks[0].id, pinned: false, locked: null, created: t, updated: t }; x.notes.unshift(n); }
    const li = `<li>${esc(text)}</li>`;
    n.html = n.html.includes('<ul class="check">') ? n.html.replace('<ul class="check">', '<ul class="check">' + li) : `<ul class="check">${li}</ul>` + n.html;
    n.updated = new Date().toISOString();
  }, { undoable: true });
}
function WTodo({ s, size, edit }) {
  const tasks = openTasks(s);
  const [adding, setAdding] = useState(false);
  const shown = tasks.slice(0, size === 'S' ? 2 : 4);
  const peel = (e, t) => {
    const el = e.currentTarget.closest('.sticky');
    const done = () => { toggleTask(t.note.id, t.i); toast('Done', { label: 'Undo', run: undo2 }); };
    if (reduced()) return done();
    el.animate([{ transform: getComputedStyle(el).transform, opacity: 1 }, { transform: 'translate(30px,-80px) rotate(16deg)', opacity: 0 }], { duration: 420, easing: EASE, fill: 'forwards' }).onfinish = done;
  };
  return (
    <div class={'w-todo ' + size}>
      <button class="ib w-todo-add" aria-label="New sticky note" disabled={edit} onClick={() => setAdding(true)}><Icon d="plus" size={20} /></button>
      <div class="stickies">
        {adding && <form class="sticky new" style={{ background: PAPER[0] }} onSubmit={(e) => { e.preventDefault(); e.currentTarget.t.blur(); }}>
          <input name="t" aria-label="New to do" ref={(el) => el && !el.dataset.f && (el.dataset.f = 1, el.focus())} maxLength={80} onBlur={(e) => { const v = e.currentTarget.value.trim(); if (v) addTask(v); setAdding(false); }} />
        </form>}
        {shown.map((t, k) => (
          <div key={t.note.id + t.i} class="sticky" style={{ background: PAPER[k % 4], '--tilt': [-2, 1.5, -1, 2][k % 4] + 'deg' }}>
            <span class="sticky-text">{t.t}</span>
            <button class="sticky-check" aria-label={'Done: ' + t.t} disabled={edit} onClick={(e) => peel(e, t)}><span><Icon d="check" size={14} /></span></button>
          </div>
        ))}
        {!tasks.length && !adding && <span class="sticky-clear">All clear.</span>}
      </div>
    </div>
  );
}

function WNotes({ s, size, edit }) {
  const pinned = s.notes.filter((n) => n.pinned);
  const list = [...pinned, ...[...s.notes].filter((n) => !n.pinned).sort((a, b) => (b.updated > a.updated ? 1 : -1))].slice(0, size === 'L' ? 6 : 3);
  if (!list.length) return <div class="w-empty center"><span>No notes yet</span><button class="linkish" disabled={edit} onClick={() => makeNote()}>New note</button></div>;
  return <div class={'w-tiles ' + size}>{list.map((n) => <NoteCard key={n.id} n={n} edit={edit} />)}</div>;
}

function WUnits({ s, size, setModal, edit }) {
  return (
    <div class={'w-units ' + size}>
      {s.units.slice(0, size === 'F' ? 3 : 2).map((u) => <UnitCard key={u.id} u={u} edit={edit} setModal={setModal} />)}
      {s.units.length < (size === 'F' ? 3 : 2) && <button class="unit-card new-card" disabled={edit} aria-label="New unit" onClick={() => setModal({ kind: 'units' })}><Icon d="plus" size={22} /></button>}
    </div>
  );
}

function WUpnext({ s, size, setModal, edit }) {
  const next = upNext(s, size === 'L' ? 7 : 3);
  if (!next.length) return <div class="w-empty center"><span>Nothing scheduled</span><button class="linkish" disabled={edit} onClick={() => setModal({ kind: 'calendars' })}>Import a calendar</button></div>;
  return (
    <div class="w-list">
      {next.map(({ key, date, u, d, e }) => (
        <button key={key} class="w-row" disabled={!u || edit} onClick={() => u && ui({ unitId: u.id, view: d.slot.pt ? 'cal' : 'lesson', sel: d.slot.code })}>
          <span class="bar" style={{ background: e ? e.color : 'var(--tint)' }} />
          <span class="grow"><span class="t">{e ? e.title : d.slot.title}</span><span class="m">{dayLabel(date)}{e ? (e.time ? ', ' + clock(e.time) : '') : ', ' + u.course}</span></span>
        </button>
      ))}
    </div>
  );
}

const RENDER = { next: WNext, today: WToday, week: WWeek, progress: WProgress, review: WReview, todo: WTodo, notes: WNotes, units: WUnits, upnext: WUpnext };

// Size glyphs: one square, two side by side, a two-by-two block.
const SizeGlyph = ({ size }) => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="currentColor">
    {size === 'S' && <rect x="6" y="6" width="8" height="8" rx="2.5" />}
    {size === 'M' && <rect x="2" y="6" width="16" height="8" rx="2.5" />}
    {size === 'L' && <rect x="3" y="3" width="14" height="14" rx="3.5" />}
    {size === 'W' && <rect x="1" y="4" width="18" height="12" rx="3" />}
    {size === 'T' && <rect x="6" y="2" width="8" height="16" rx="2.5" />}
    {size === 'F' && <rect x="1" y="7" width="18" height="6" rx="2" />}
  </svg>
);

function Widget({ id, size, props, edit, setEdit, layout, setLayout, onDragStart, onRemove }) {
  const W = WIDGETS[id]; const R = RENDER[id];
  const sizes = W.sizes;
  const setSize = (z) => setLayout(layout.map(([i, sz]) => (i === id ? [i, z] : [i, sz])));
  const hold = useHold((x, y) => openContext(x, y, [
    ...sizes.map((z) => [SIZE_NAME[z], null, () => setSize(z), { checked: z === size, disabled: sizes.length < 2 }]), null,
    ['Edit Home', 'pencil', () => setEdit(true)], null,
    ['Remove widget', 'minus', () => onRemove(id), { destructive: true }]
  ], W.name));
  const nextSize = sizes[(sizes.indexOf(size) + 1) % sizes.length];
  return (
    <section data-w={id} class={'widget w-' + size + (edit ? ' editing' : '')} aria-label={W.name}
      {...(edit ? { onPointerDown: (e) => { if (e.target.closest('.w-edit-btn')) return; onDragStart(e, id); } } : hold)}>
      <h2 class={id === 'next' ? 'sr' : 'w-label'}>{W.name}</h2>
      <R {...props} size={size} edit={edit} />
      {edit && <button class="w-edit-btn w-remove" aria-label={'Remove ' + W.name} onClick={() => onRemove(id)}><Icon d="minus" size={14} /></button>}
      {edit && sizes.length > 1 && <button class="w-edit-btn w-size" aria-label={`${W.name}: ${SIZE_NAME[size]}. Make it ${SIZE_NAME[nextSize].toLowerCase()}`} title={'Make ' + SIZE_NAME[nextSize].toLowerCase()} onClick={() => setSize(nextSize)}><SizeGlyph size={nextSize} /></button>}
    </section>
  );
}

const EASE = 'cubic-bezier(.32,.72,0,1)';
const reduced = () => document.querySelector('.app.reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function HomeView({ s, setModal, setPresent }) {
  const [sheet, setSheet] = useState(null);
  const [edit, setEdit] = useState(false);
  const [menu, setMenu] = useState(false);
  const name = (s.settings.name || '').split(' ')[0];
  // Beta 5 starts everyone on the new Today; later edits are kept (homeV marks them).
  const saved = () => (getState().settings.homeV === 5 && getState().settings.home) || DEFAULT_HOME;
  const layout = saved().filter(([id]) => WIDGETS[id]);
  const setLayout = (l) => setS({ home: typeof l === 'function' ? l(layout) : l, homeV: 5 });
  const missing = Object.keys(WIDGETS).filter((id) => !layout.some(([i]) => i === id));

  // Motion: every widget glides from where it was to where it is now (reorder, resize, add).
  const grid = useRef(); const rects = useRef({}); const drag = useRef(null); const first = useRef(true);
  const key = layout.map(([i, z]) => i + z).join();
  useLayoutEffect(() => {
    const els = [...(grid.current?.querySelectorAll('[data-w]') || [])];
    const anim = !first.current && !reduced();
    for (const el of els) {
      const id = el.dataset.w, r = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }, p = rects.current[id];
      if (drag.current?.id === id) { placeDragged(); }
      else if (anim && p && (p.x !== r.x || p.y !== r.y || p.w !== r.w || p.h !== r.h)) {
        el.animate([{ transform: `translate(${p.x - r.x}px, ${p.y - r.y}px) scale(${p.w / r.w}, ${p.h / r.h})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 340, easing: EASE });
        if (p.w !== r.w || p.h !== r.h) [...el.children].forEach((c) => c.animate([{ opacity: 0.2 }, { opacity: 1 }], { duration: 340, easing: EASE }));
      } else if (anim && !p) el.animate([{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE });
      rects.current[id] = r;
    }
    first.current = false;
  }, [key, edit]);

  // Drag: the widget lifts and follows your finger exactly; the others make room as you pass over them.
  const placeDragged = () => {
    const D = drag.current; if (!D) return;
    const el = grid.current.querySelector(`[data-w="${D.id}"]`); if (!el) return;
    const x = D.ox + (D.px - D.x0) - el.offsetLeft, y = D.oy + (D.py - D.y0) - el.offsetTop;
    el.style.transform = `translate(${x}px, ${y}px) scale(1.03)`;
  };
  const onDragStart = (e, id) => {
    if (e.button > 0) return;
    const el = e.currentTarget;
    const D = { id, el, x0: e.clientX, y0: e.clientY, px: e.clientX, py: e.clientY, ox: el.offsetLeft, oy: el.offsetTop, lifted: false, last: 0 };
    const move = (ev) => {
      D.px = ev.clientX; D.py = ev.clientY;
      if (!D.lifted) {
        if (Math.hypot(D.px - D.x0, D.py - D.y0) < 6) return;
        D.lifted = true; drag.current = D; el.classList.add('lifted');
        D.orig = saved().filter(([i]) => WIDGETS[i]);
        D.slots = D.orig.map(([i], k) => ({ k, r: grid.current.querySelector(`[data-w="${i}"]`).getBoundingClientRect() }));
      }
      placeDragged();
      if (performance.now() - D.last < 140) return;
      // Drop positions come from where every widget sat when the drag began, so the layout moving
      // underneath never changes the answer: no flipping back and forth with mixed sizes.
      const slot = D.slots.find((x) => D.px >= x.r.left && D.px <= x.r.right && D.py >= x.r.top && D.py <= x.r.bottom);
      if (!slot) return;
      const next = D.orig.filter(([i]) => i !== id);
      next.splice(slot.k, 0, D.orig.find(([i]) => i === id));
      const cur = saved().filter(([i]) => WIDGETS[i]);
      if (next.map(([i]) => i).join() === cur.map(([i]) => i).join()) return;
      D.last = performance.now(); setS({ home: next });
    };
    const up = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
      if (!D.lifted) return;
      const from = el.style.transform; el.style.transform = ''; el.classList.remove('lifted'); drag.current = null;
      rects.current[id] = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      if (!reduced()) el.animate([{ transform: from }, { transform: 'none' }], { duration: 280, easing: EASE });
    };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  };
  // Removing: the widget shrinks away first, then the rest close the gap.
  const onRemove = (id) => {
    const el = grid.current?.querySelector(`[data-w="${id}"]`);
    const done = () => setLayout(saved().filter(([i]) => i !== id && WIDGETS[i]));
    if (!el || reduced()) return done();
    el.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.86)' }], { duration: 180, easing: EASE, fill: 'forwards' }).onfinish = done;
  };

  const capture = (html, title) => {
    const id = uid(); const t = new Date().toISOString();
    update((x) => { x.notes.unshift({ id, title, html, notebook: x.notebooks[0].id, pinned: false, locked: null, created: t, updated: t }); }, { undoable: true });
    toast('Saved to ' + s.notebooks[0].name, { label: 'Open', run: () => ui({ view: 'notes', noteId: id, notesFilter: 'all' }) });
  };
  const props = { s, setModal, setPresent };

  return (
    <>
    <div class={'home2' + (edit ? ' editing' : '')}>
      <div class="wcol">
        <div class="wcol-bar">
          <h1 class="today-title">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</h1>
          <div style={{ position: 'relative' }}>
            <button class="ib tinted" aria-label="New note or capture" title="New" aria-haspopup="menu" aria-expanded={String(menu)} onClick={() => setMenu(!menu)}><span class="pen-mark" aria-hidden="true" style={{ WebkitMaskImage: PEN, maskImage: PEN }} /></button>
            {menu && <Menu label="New" onClose={() => setMenu(false)} style={{ top: 52, left: 0 }} items={[
              ['Note', 'compose', () => makeNote()],
              ['Photo or scan', 'camera', async () => { const f = await pickFile('image/*', 'environment'); if (f) capture(await attach(f, 'Scan'), 'Photo'); }],
              ['Sketch', 'pen', () => setSheet('sketch')],
              ['Recording', 'waveform', () => setSheet('record')],
              ['Dictation', 'mic', () => setSheet('dictate')]
            ]} />}
          </div>
          <span style={{ flex: 1 }} />
          {edit ? <>
            {missing.length > 0 && <button class="ib tinted-soft" aria-label="Add widget" title="Add widget" onClick={() => setSheet('add')}><Icon d="plus" size={20} /></button>}
            <button class="ib tinted" aria-label="Done editing" title="Done" onClick={() => setEdit(false)}><Icon d="check" size={20} /></button>
          </> : <button class="ib" aria-label="Edit widgets" title="Edit widgets" onClick={() => setEdit(true)}><Icon d="apps" size={20} /></button>}
        </div>
        <div ref={grid} class={'wgrid' + (edit ? ' editing' : '')} onClick={(e) => { if (edit && e.target === e.currentTarget) setEdit(false); }}>
          {layout.map(([id, size]) => <Widget key={id} id={id} size={WIDGETS[id].sizes.includes(size) ? size : WIDGETS[id].sizes[0]} props={props} edit={edit} setEdit={setEdit} layout={layout} setLayout={setLayout} onDragStart={onDragStart} onRemove={onRemove} />)}
          {edit && missing.length > 0 && <button class="widget w-S w-add" aria-label="Add widget" onClick={() => setSheet('add')}><Icon d="plus" size={28} /></button>}
        </div>
        {!layout.length && !edit && <button class="w-start" style={{ alignSelf: 'flex-start' }} onClick={() => setEdit(true)}><Icon d="apps" size={20} /><span>Add widgets</span></button>}
      </div>
    </div>

      {sheet === 'add' && <Dialog title="Add a widget" onClose={() => setSheet(null)} width={480}>
        <div class="rows">
          {missing.map((id) => (
            <div class="rowline" key={id}>
              <span class="w-ico"><Icon d={WIDGETS[id].icon} size={20} /></span>
              <span class="grow"><span style={{ fontWeight: 600 }}>{WIDGETS[id].name}</span><span class="note">{WIDGETS[id].about}</span></span>
              <button class="btn sm" onClick={() => { setLayout([...layout, [id, WIDGETS[id].sizes[0]]]); setSheet(null); }}>Add</button>
            </div>
          ))}
        </div>
      </Dialog>}
      {sheet === 'record' && <RecordSheet onClose={() => setSheet(null)} onDone={(h) => { setSheet(null); capture(h, 'Recording'); }} />}
      {sheet === 'dictate' && <DictateSheet onClose={() => setSheet(null)} onDone={(h) => { setSheet(null); const first = h.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).slice(0, 6).join(' '); capture(h, first || 'Dictation'); }} />}
      {sheet === 'sketch' && <SketchSheet onClose={() => setSheet(null)} onDone={(h) => { setSheet(null); capture(h, 'Sketch'); }} />}
    </>
  );
}

function NoteCard({ n, edit }) {
  const open = () => ui({ view: 'notes', noteId: n.id, notesFilter: 'all' });
  const hold = useHold((x, y) => openContext(x, y, noteMenu(n, open), n.title || 'New note'));
  return (
    <button class="note-card" disabled={edit} onClick={open} {...(edit ? {} : hold)}>
      <span class="nc-title">{n.pinned && <Icon d="pin" size={14} />}{n.locked && <Icon d="lock" size={14} />}<span>{n.title || 'New note'}</span></span>
      <span class="muted clamp">{n.locked ? 'Locked' : plain(n.html) || 'No text yet'}</span>
    </button>
  );
}

function UnitCard({ u, edit, setModal }) {
  const open = () => ui({ unitId: u.id, view: 'doc' });
  const { done, total } = lessonProgress(u);
  const hold = useHold((x, y) => openContext(x, y, [
    ['Open', 'map', open],
    ['Choose cover', 'image', () => setModal({ kind: 'cover', unitId: u.id })], null,
    ['Duplicate', 'duplicate', () => { const c = structuredClone(u); c.id = uid(); c.title = u.title + ' copy'; upd2((x2) => { x2.units.push(c); }, { undoable: true }); toast('Unit duplicated', { label: 'Undo', run: undo2 }); }],
    null,
    ['Delete', 'trash', () => { upd2((x2) => { trash2(x2, 'unit', u); x2.units = x2.units.filter((y2) => y2.id !== u.id); if (x2.ui.unitId === u.id) x2.ui.unitId = x2.units[0]?.id || null; }, { undoable: true }); toast('Unit moved to Recently deleted', { label: 'Undo', run: undo2 }); }, { destructive: true }]
  ], u.title));
  return (
    <button class="unit-card" disabled={edit} onClick={open} {...(edit ? {} : hold)}>
      <Cover name={coverOf(u)} />
      <span class="uc-text">
        <span class="m one">{u.course}</span>
        <span class="t one">{u.title}</span>
        <span class="uc-bar" aria-hidden="true"><span style={{ width: (total ? (100 * done) / total : 0) + '%' }} /></span>
        <span class="m">{done >= total && total ? 'Taught' : `${done} of ${total} lessons`}</span>
      </span>
    </button>
  );
}

// Pick a unit's cover from every subject, grouped by department.
export function CoverPicker({ s, unitId, onClose }) {
  const u = s.units.find((x) => x.id === unitId); if (!u) return null;
  const cur = coverOf(u);
  return (
    <Dialog title="Cover" onClose={onClose} width={640}>
      {COVER_GROUPS.map(([dept, names]) => (
        <section key={dept} class="cover-group">
          <h3 class="h3">{dept}</h3>
          <div class="cover-grid">
            {names.map((n) => <button key={n} class={'cover-pick' + (n === cur ? ' on' : '')} aria-pressed={String(n === cur)} onClick={() => { update((x) => { x.units.find((y) => y.id === unitId).cover = n; }, { undoable: true }); onClose(); }}><Cover name={n} /><span>{n}</span></button>)}
          </div>
        </section>
      ))}
    </Dialog>
  );
}

export function Splash({ leaving, dark }) {
  return (
    <div class={'splash' + (leaving ? ' out' : '')} aria-hidden="true">
      <img src={dark ? './brand/greenbound-mark-paper.svg' : './brand/greenbound-mark.svg'} width="88" height="88" alt="" class="splash-pen" />
      <svg width="220" height="24" viewBox="0 0 220 24" class="splash-line"><path d="M4 14c30-10 50 8 80 0s50-10 80 0 40 4 52-2" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round" /></svg>
      <span class="splash-word">Greenbound</span>
    </div>
  );
}
