import { useState } from 'preact/hooks';
import { update, ui, undo } from '../store.js';
import { Icon, Editable, Field, toast } from '../ui.jsx';
import { uid } from '../sample.js';
import { FormatBar } from './format.jsx';
import { text } from '../util.js';

const fmt = (d) => new Date(d + 'T12:00').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const today = () => new Date().toISOString().slice(0, 10);

export function NotesView({ s }) {
  const [q, setQ] = useState('');
  const notes = s.notes.filter((n) => !q || (n.title + ' ' + n.tag + ' ' + text(n.html)).toLowerCase().includes(q.toLowerCase()));
  const cur = s.notes.find((n) => n.id === s.ui.noteId) || s.notes[0];
  const setN = (patch) => update((x) => { Object.assign(x.notes.find((n) => n.id === cur.id), patch, { updated: today() }); });
  const add = () => { const id = uid(); update((x) => { x.notes.unshift({ id, title: '', tag: 'No course', updated: today(), html: '' }); x.ui.noteId = id; }, { undoable: true }); };
  const del = () => {
    update((x) => { x.notes = x.notes.filter((n) => n.id !== cur.id); if (!x.notes.length) x.notes.push({ id: uid(), title: '', tag: 'No course', updated: today(), html: '' }); x.ui.noteId = x.notes[0].id; }, { undoable: true });
    toast('Note deleted', { label: 'Undo', run: undo });
  };
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
      <div role="navigation" aria-label="Notes" style={{ width: 272, flex: 'none', borderRight: '1px solid var(--rule)', display: 'flex', flexDirection: 'column', padding: '16px 12px', gap: 8, overflow: 'auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px 4px' }}>
          <h1 style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.03em' }}>Notes</h1>
          <button class="ib" style={{ background: 'var(--card)', color: 'var(--text)' }} aria-label="New note" onClick={add}><Icon d="plus" size={18} /></button>
        </div>
        <input class="input" type="search" placeholder="Search notes" aria-label="Search notes" value={q} onInput={(e) => setQ(e.currentTarget.value)} style={{ marginBottom: 4 }} />
        {notes.map((n) => (
          <button key={n.id} aria-current={n.id === cur.id ? 'page' : 'false'} onClick={() => ui({ noteId: n.id })}
            style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: 12, border: 'none', borderRadius: 12, textAlign: 'left', background: n.id === cur.id ? 'var(--hover)' : 'transparent' }}>
            <span style={{ fontWeight: 600, fontSize: 15 }}>{n.title || 'New note'}</span>
            <span class="muted" style={{ fontSize: 13 }}>{fmt(n.updated)} · {n.tag}</span>
            <span class="muted" style={{ fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{text(n.html).split('\n')[0] || 'No text yet'}</span>
          </button>
        ))}
        {!notes.length && <p class="muted" style={{ fontSize: 13, padding: 8 }}>No notes match “{q}”.</p>}
      </div>
      <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
        <div class="float" style={{ top: 12, left: 0, right: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ pointerEvents: 'auto' }}><FormatBar s={s} /></div></div>
        <div class="scroll" style={{ padding: '80px 48px 96px' }}>
          <article key={cur.id} style={{ zoom: 'var(--zoom)', maxWidth: 620, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <header style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingBottom: 12, borderBottom: '1px solid var(--rule)' }}>
              <Field value={cur.title} onChange={(v) => setN({ title: v })} ph="Title" label="Note title" style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.025em', fontFamily: 'var(--doc-font)' }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }} class="muted">
                <span>{fmt(cur.updated)} ·</span>
                <Field value={cur.tag} onChange={(v) => setN({ tag: v })} ph="Course or topic" label="Course or topic" style={{ fontSize: 13, color: 'var(--muted)', width: 220 }} />
                <span style={{ flex: 1 }} />
                <button class="ib sm" aria-label="Delete note" onClick={del}><Icon d="x" size={14} /></button>
              </div>
            </header>
            <Editable html={cur.html} onChange={(html) => html !== cur.html && setN({ html })} ph="Start writing. Use the toolbar for checklists, highlights and handwriting." label="Note text" style={{ fontSize: 17, minHeight: 300 }} />
          </article>
        </div>
      </div>
    </div>
  );
}
