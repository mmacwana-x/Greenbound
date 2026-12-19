// Home: the first thing you see. Capture a thought, see what's next, pick up where you left off.
import { useMemo, useRef, useState } from 'preact/hooks';
import { ui, update, getState } from '../store.js';
import { Icon, toast, esc, useHold, openContext } from '../ui.jsx';
import { update as upd2, undo as undo2, trash as trash2 } from '../store.js';
import { plain, uid } from '../model.js';
import { schedule, short } from '../util.js';
import { eventIndex, isoOf } from '../ical.js';
import { makeNote, noteMenu } from './notes.jsx';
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
function upNext(s) {
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const out = [];
  for (const u of s.units) for (const d of schedule(u).days) if (d.slot && !d.off && d.date >= start) out.push({ key: u.id + d.iso, date: d.date, sortKey: d.iso + ' 00', u, d });
  const idx = eventIndex(s.calendars), seen = new Set();
  for (let k = 0; k < 14; k++) {
    const day = new Date(start); day.setDate(start.getDate() + k); const iso = isoOf(day);
    // A multi-day event shows once, on its first day in view.
    (idx.get(iso) || []).forEach((e) => { const k = e.cal + e.title + e.date; if (seen.has(k)) return; seen.add(k); out.push({ key: k, date: day, sortKey: iso + ' ' + (e.time || '01'), e }); });
  }
  return out.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(0, 5);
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

export function HomeView({ s, setModal }) {
  const [draft, setDraft] = useState('');
  const [sheet, setSheet] = useState(null);
  const [ask, setAsk] = useState(null);
  const [q, setQ] = useState('');
  const ta = useRef();
  const name = (s.settings.name || '').split(' ')[0];
  const tasks = useMemo(() => openTasks(s), [s.notes]);
  const next = useMemo(() => upNext(s), [s.units]);
  const pinned = s.notes.filter((n) => n.pinned).slice(0, 6);
  const recent = [...s.notes].filter((n) => !n.pinned).sort((a, b) => (b.updated > a.updated ? 1 : -1)).slice(0, 6 - Math.min(pinned.length, 3));

  const capture = (extraHtml = '') => {
    const text = draft.trim();
    if (!text && !extraHtml) return;
    // First line becomes the title; a long first line stays in the body too, so nothing is cut.
    const lines = text ? text.split('\n') : [];
    const first = lines[0] || '';
    const long = first.length > 60;
    const title = !first ? (extraHtml.includes('audio') ? 'Recording' : extraHtml.includes('Sketch') ? 'Sketch' : 'Photo') : long ? first.slice(0, 57).trim() + '…' : first;
    const body = (long ? lines : lines.slice(1)).filter((l) => l.trim()).map((l) => `<p>${esc(l)}</p>`).join('') + extraHtml;
    const id = uid(); const t = new Date().toISOString();
    update((x) => { x.notes.unshift({ id, title, html: body, notebook: x.notebooks[0].id, pinned: false, locked: null, created: t, updated: t }); }, { undoable: true });
    setDraft('');
    toast('Saved to ' + s.notebooks[0].name, { label: 'Open', run: () => ui({ view: 'notes', noteId: id, notesFilter: 'all' }) });
  };
  const runAsk = async (e) => {
    e.preventDefault(); const question = q.trim(); if (!question) return;
    const notes = relevantNotes(s, question);
    setAsk({ q: question, status: 'working', notes });
    const body = notes.length ? notes.map((n) => `Note "${n.title || 'Untitled'}":\n${plain(n.html).slice(0, 1800)}`).join('\n\n') : 'No notes matched the question.';
    try { setAsk({ q: question, status: 'done', notes, a: await askClaude(s.settings.claudeUrl, { body: 'Answer from these notes of mine, and say which note each point comes from. If they don’t answer it, say so.\n\n' + body }, question) }); }
    catch (err) { setAsk({ q: question, status: 'error', notes, err: err.message === 'no-server' ? 'Add your Claude server in Settings › Claude first.' : err.message === 'Failed to fetch' ? 'Couldn’t reach your Claude server. Check your connection.' : err.message }); }
  };

  // Group what's coming by day, like the Calendar widget.
  const groups = [];
  for (const it of next) { const lab = dayLabel(it.date); const g = groups[groups.length - 1]; if (g && g.lab === lab) g.items.push(it); else groups.push({ lab, items: [it] }); }
  const cards = [...pinned, ...recent].slice(0, 6);

  return (
    <div class="scroll">
      <div class="home">
        <header class="home-head">
          <span class="home-date">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</span>
          <h1 class="h1 display">{greet()}{name ? `, ${name}` : ''}</h1>
        </header>

        <section class="capture" aria-label="Quick capture">
          <textarea ref={ta} rows={1} placeholder="Capture a thought" title="⌘ Return saves" aria-label="Quick note" value={draft}
            onInput={(e) => { setDraft(e.currentTarget.value); e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = Math.min(220, e.currentTarget.scrollHeight) + 'px'; }}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); capture(); } }} />
          <div class="capture-tools">
            <button class="ib" aria-label="Photo or scan" onClick={async () => { const f = await pickFile('image/*', 'environment'); if (f) capture(await attach(f, 'Scan')); }}><Icon d="camera" size={20} /></button>
            <button class="ib" aria-label="Sketch" onClick={() => setSheet('sketch')}><Icon d="pen" size={20} /></button>
            <button class="ib" aria-label="Record audio" onClick={() => setSheet('record')}><Icon d="waveform" size={20} /></button>
            <button class="ib" aria-label="Dictate" onClick={() => setSheet('dictate')}><Icon d="mic" size={20} /></button>
            {draft.trim() && <button class="btn sm pop-in" style={{ marginLeft: 'auto' }} onClick={() => capture()}>Save</button>}
          </div>
        </section>

        <div class="home-grid">
          <section class="widget" aria-labelledby="h-next">
            <header class="widget-head"><h2 id="h-next" class="h2">Up next</h2>{next.length > 0 && <button class="linkish" onClick={() => setModal({ kind: 'calendars' })}>Calendars</button>}</header>
            {groups.length ? groups.map((g) => (
              <div key={g.lab} class="day-group">
                <span class={'day-label' + (g.lab === 'Today' ? ' today' : '')}>{g.lab}</span>
                {g.items.map(({ key, u, d, e }) => e ? (
                  <div key={key} class="agenda-row">
                    <span class="bar" style={{ background: e.color }} aria-hidden="true" />
                    <span class="grow"><span class="a-title">{e.title}</span><span class="note">{e.time ? clock(e.time) : 'All day'}{e.days > 1 ? `, through ${short(new Date(new Date(e.date + 'T12:00').getTime() + (e.days - 1) * 864e5)).slice(4)}` : ''}, {e.cal}</span></span>
                  </div>
                ) : (
                  <button key={key} class="agenda-row" onClick={() => ui({ unitId: u.id, view: d.slot.pt ? 'cal' : 'lesson', sel: d.slot.code })}>
                    <span class="bar" style={{ background: 'var(--tint)' }} aria-hidden="true" />
                    <span class="grow"><span class="a-title">{d.slot.title}{d.slot.of > 1 ? `, day ${d.slot.part}` : ''}</span><span class="note">{u.course}, {d.slot.pt ? 'performance task' : 'lesson ' + d.slot.code.slice(1)}</span></span>
                    <Icon d="chevRight" size={16} />
                  </button>
                ))}
              </div>
            )) : (
              <div class="widget-empty"><span>Nothing scheduled</span><button class="linkish" onClick={() => setModal({ kind: 'calendars' })}>Import a calendar</button></div>
            )}
          </section>
          <section class="widget" aria-labelledby="h-todo">
            <header class="widget-head"><h2 id="h-todo" class="h2">To do</h2>{tasks.length > 0 && <span class="count-badge">{tasks.length}</span>}</header>
            {tasks.length ? tasks.slice(0, 7).map((t) => (
              <label key={t.note.id + t.i} class="todo">
                <input type="checkbox" onChange={() => { toggleTask(t.note.id, t.i); toast('Done', { label: 'Undo', run: () => toggleTask(t.note.id, t.i) }); }} />
                <span class="grow"><span>{t.t}</span><button class="note linkish" onClick={(e) => { e.preventDefault(); ui({ view: 'notes', noteId: t.note.id, notesFilter: 'all' }); }}>{t.note.title || 'New note'}</button></span>
              </label>
            )) : <div class="widget-empty"><span>Nothing to do</span><span class="note">Checklists in your notes appear here.</span></div>}
          </section>
        </div>

        <section class="shelf" aria-labelledby="h-notes">
          <button class="shelf-head" onClick={() => ui({ view: 'notes', notesFilter: 'all' })}><h2 id="h-notes" class="h2">Notes</h2><Icon d="chevRight" size={18} /></button>
          {cards.length ? (
            <div class="note-cards">{cards.map((n) => <NoteCard key={n.id} n={n} />)}</div>
          ) : (
            <button class="note-card new-card" onClick={() => makeNote()}><Icon d="compose" size={22} /><span>New note</span></button>
          )}
        </section>

        <section class="shelf" aria-labelledby="h-units">
          <div class="shelf-head static"><h2 id="h-units" class="h2">Units</h2></div>
          <div class="note-cards">
            {s.units.map((u) => <UnitCard key={u.id} u={u} />)}
            <button class="note-card new-card" onClick={() => setModal({ kind: 'units' })}><Icon d="plus" size={22} /><span>New unit</span></button>
          </div>
        </section>

        {s.settings.claudeOn && s.notes.length > 0 && (
          <section class="widget ask" aria-label="Ask Claude about your notes">
            <form onSubmit={runAsk} class="ask-field">
              <Icon d="sparkle" size={18} />
              <input placeholder="Ask Claude about your notes" aria-label="Ask Claude about your notes" value={q} onInput={(e) => setQ(e.currentTarget.value)} enterkeyhint="send" />
              {q.trim() && <button class="ib sm send" type="submit" aria-label="Ask"><Icon d="send" size={16} /></button>}
            </form>
            {ask && <div class="fade-in ask-answer" aria-live="polite">
              {ask.status === 'working' && <span class="muted">Reading {ask.notes.length} matching note{ask.notes.length === 1 ? '' : 's'}…</span>}
              {ask.status === 'error' && <span>{ask.err}</span>}
              {ask.status === 'done' && <>
                <div class="selectable" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5, fontSize: 15 }}>{ask.a}</div>
                <span class="muted" style={{ fontSize: 12 }}>From {ask.notes.length} note{ask.notes.length === 1 ? '' : 's'}. Claude can make mistakes.</span>
                <div style={{ display: 'flex', gap: 8 }}><button class="btn sm" onClick={() => { makeNote({ title: ask.q, html: ask.a.split(/\n+/).map((l) => `<p>${esc(l)}</p>`).join('') }); }}>Save as note</button><button class="btn sm ghost" onClick={() => setAsk(null)}>Clear</button></div>
              </>}
            </div>}
          </section>
        )}
      </div>
      {sheet === 'record' && <RecordSheet onClose={() => setSheet(null)} onDone={(h) => { setSheet(null); capture(h); }} />}
      {sheet === 'dictate' && <DictateSheet onClose={() => setSheet(null)} onDone={(h) => { setSheet(null); setDraft((d) => (d ? d + '\n' : '') + h.replace(/<\/?p>/g, '')); ta.current?.focus(); }} />}
      {sheet === 'sketch' && <SketchSheet onClose={() => setSheet(null)} onDone={(h) => { setSheet(null); capture(h); }} />}
    </div>
  );
}

function NoteCard({ n }) {
  const open = () => ui({ view: 'notes', noteId: n.id, notesFilter: 'all' });
  const hold = useHold((x, y) => openContext(x, y, noteMenu(n, open), n.title || 'New note'));
  return (
    <button class="note-card" onClick={open} {...hold}>
      <span class="nc-title">{n.pinned && <Icon d="pin" size={14} />}{n.locked && <Icon d="lock" size={14} />}<span>{n.title || 'New note'}</span></span>
      <span class="muted clamp">{n.locked ? 'Locked' : plain(n.html) || 'No text yet'}</span>
    </button>
  );
}

function UnitCard({ u }) {
  const open = () => ui({ unitId: u.id, view: 'map' });
  const days = schedule(u).days.filter((d) => d.slot);
  const hold = useHold((x, y) => openContext(x, y, [
    ['Open', 'map', open], null,
    ['Duplicate', 'duplicate', () => { const c = structuredClone(u); c.id = uid(); c.title = u.title + ' copy'; upd2((x2) => { x2.units.push(c); }, { undoable: true }); toast('Unit duplicated', { label: 'Undo', run: undo2 }); }],
    null,
    ['Delete', 'trash', () => { upd2((x2) => { trash2(x2, 'unit', u); x2.units = x2.units.filter((y2) => y2.id !== u.id); if (x2.ui.unitId === u.id) x2.ui.unitId = x2.units[0]?.id || null; }, { undoable: true }); toast('Unit moved to Recently deleted', { label: 'Undo', run: undo2 }); }, { destructive: true }]
  ], u.title));
  return (
    <button class="note-card unit-card" onClick={open} {...hold}>
      <span class="unit-num" aria-hidden="true">{u.num}</span>
      <span class="nc-title"><span>{u.title}</span></span>
      <span class="muted" style={{ fontSize: 13 }}>{u.course}{days.length ? `, ${short(days[0].date).slice(4)} to ${short(days[days.length - 1].date).slice(4)}` : ''}</span>
    </button>
  );
}

export function Splash({ leaving }) {
  return (
    <div class={'splash' + (leaving ? ' out' : '')} aria-hidden="true">
      <svg width="88" height="88" viewBox="0 0 24 24" class="splash-pen"><g transform="rotate(45 12 12)"><rect x="10" y="1.5" width="4" height="15" rx="2" fill="var(--ink)" /><rect x="9.6" y="1" width="4.8" height="3.2" rx="1.6" fill="var(--text)" /><rect x="13.6" y="2.6" width="1.3" height="7" rx="0.65" fill="var(--text)" /><path d="M10.2 16.4h3.6L12 21.6z" fill="var(--text)" /></g></svg>
      <svg width="220" height="24" viewBox="0 0 220 24" class="splash-line"><path d="M4 14c30-10 50 8 80 0s50-10 80 0 40 4 52-2" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linecap="round" /></svg>
      <span class="splash-word">Greenbound</span>
    </div>
  );
}
