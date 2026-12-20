import { ui, updUnit, undo } from '../store.js';
import { Editable, Field, Icon, toast } from '../ui.jsx';
import { lessonItems, datesFor, short } from '../util.js';
import { uid, addLesson } from '../model.js';

export function LessonView({ s, unit }) {
  const items = lessonItems(unit);
  const it = items.find((i) => i.code === s.ui.sel) || items[0];
  if (!it) return <div class="page"><h1 class="h1">No lessons yet</h1><button class="btn" style={{ alignSelf: 'flex-start' }} onClick={() => { let c; updUnit((u) => { c = addLesson(u); }, { undoable: true }); ui({ sel: c }); }}><Icon d="plus" size={16} />Add a lesson</button></div>;
  const L = unit.lessons[it.code];
  const idx = items.indexOf(it);
  const period = s.settings.period || 50;
  const up = (fn) => updUnit((u) => fn(u.lessons[it.code], u), { undoable: true });
  const dates = datesFor(unit, it.code);
  const listEditor = (key, title, icon, ph) => (
    <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h2 class="h2" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{icon && <Icon d={icon} size={18} />}{title}</h2>
      {L[key].map((m) => (
        <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 36 }}>
          {key === 'materials'
            ? <input type="checkbox" checked={m.done} aria-label={'Ready: ' + m.t} onChange={() => up((l) => { const x = l[key].find((y) => y.id === m.id); x.done = !x.done; })} style={{ width: 20, height: 20, accentColor: 'var(--ink)' }} />
            : <span class="dot" style={{ background: 'var(--O)', margin: 0 }} aria-hidden="true" />}
          <Field value={m.t} label={title + ' item'} onChange={(v) => up((l) => { if (!v.trim()) l[key] = l[key].filter((y) => y.id !== m.id); else l[key].find((y) => y.id === m.id).t = v; })} style={{ fontSize: 15, textDecoration: m.done ? 'line-through' : 'none', color: m.done ? 'var(--muted)' : 'var(--text)' }} />
        </div>
      ))}
      <Field value="" ph={ph} label={'Add to ' + title.toLowerCase()} onChange={(v) => v.trim() && up((l) => l[key].push({ id: uid(), t: v.trim(), done: false }))} style={{ fontSize: 15, minHeight: 36 }} />
    </section>
  );
  return (
    <div class="scroll">
      <div class="page" style={{ zoom: 'var(--zoom)', maxWidth: 820 }}>
        <header style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <textarea class="field h1" rows={1} aria-label="Lesson title" defaultValue={it.title} key={it.id} onBlur={(e) => e.currentTarget.value !== it.title && updUnit((u) => { u.items.find((i) => i.id === it.id).title = e.currentTarget.value; }, { undoable: true })} style={{ resize: 'none', fieldSizing: 'content' }} />
            <div class="meta">
              <span>{dates.length ? dates.map(short).join(' + ') : 'Not scheduled'}</span>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>Days <input type="number" min="1" max="10" value={L.days} aria-label="Number of class days" onChange={(e) => up((l) => { l.days = Math.max(1, +e.currentTarget.value || 1); })} style={{ width: 44, border: '1px solid var(--rule)', borderRadius: 10, background: 'transparent', padding: '4px 6px' }} /></label>
              {it.std && <span class="tag-ngss std">{it.std.split('·')[0].trim()}</span>}
              {it.sep && <span class="tag-ngss sep">{it.sep}</span>}
              {it.dci && <span class="tag-ngss dci">{it.dci.split(' ')[0]}</span>}
              {it.ccc && <span class="tag-ngss ccc">{it.ccc}</span>}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }} class="noprint">
            <button class="ib sm" style={{ border: '1px solid var(--rule)' }} aria-label="Previous lesson" disabled={idx === 0} onClick={() => ui({ sel: items[idx - 1].code })}><Icon d="chevLeft" size={16} /></button>
            <button class="ib sm" style={{ border: '1px solid var(--rule)' }} aria-label="Next lesson" disabled={idx === items.length - 1} onClick={() => ui({ sel: items[idx + 1].code })}><Icon d="chevRight" size={16} /></button>
          </div>
        </header>

        <AgendaEditor unit={unit} code={it.code} period={period} />

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 32 }} class="rg">
          {listEditor('materials', 'Materials', null, 'Add material')}
          {listEditor('safety', 'Safety', 'warning', 'Add a safety rule')}
        </div>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 class="h2">Differentiation</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }} class="rg">
            {[['engagement', 'Engagement', 'Choice, relevance, collaboration'], ['representation', 'Representation', 'Visuals, models, vocabulary'], ['expression', 'Expression', 'Ways to show what they know']].map(([k, name, ph]) => (
              <div key={k} style={{ padding: 14, borderRadius: 12, background: 'var(--card)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span class="label">{name}</span>
                <Editable html={L.udl[k]} ph={ph} label={name} onChange={(v) => v !== L.udl[k] && up((l) => { l.udl[k] = v; })} style={{ fontSize: 14, color: 'var(--soft)' }} />
              </div>
            ))}
          </div>
          <p class="muted" style={{ fontSize: 13 }}>Keep individual student plans in your school’s system.</p>
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 class="h2">Notes</h2>
          <Editable html={L.notes} ph="Reflections, timing notes, Claude drafts you added" label="Lesson notes" onChange={(v) => v !== L.notes && up((l) => { l.notes = v; })} style={{ fontSize: 15 }} />
        </section>
      </div>
    </div>
  );
}

// The agenda: steps with minutes that add up against the class period. Used here and on the board.
export function AgendaEditor({ unit, code, period, compact }) {
  const L = unit.lessons[code]; if (!L) return null;
  const total = L.agenda.reduce((a, r) => a + (+r.min || 0), 0);
  const up = (fn) => updUnit((u) => fn(u.lessons[code], u), { undoable: true });
  return (
    <section class={'agenda' + (compact ? ' compact' : '')} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div style={{ display: 'flex', alignItems: 'baseline' }}>
        <h2 class="h2" style={{ flex: 1 }}>Agenda</h2>
        <span style={{ fontSize: 13, color: total > period ? 'var(--O)' : 'var(--muted)', fontWeight: total > period ? 600 : 400 }}>{total} of {period} min{total > period ? ', over by ' + (total - period) : ''}</span>
      </div>
      <div style={{ display: 'flex', gap: 4 }} aria-hidden="true">
        {L.agenda.map((r, i) => <span key={r.id} style={{ flex: Math.max(1, +r.min || 1), height: 6, borderRadius: 3, background: i === L.main ? 'var(--acc)' : 'var(--off)' }} />)}
      </div>
      <div class="rows">
        {L.agenda.map((r, i) => (
          <div key={r.id} class="rowline" style={{ alignItems: 'center' }}>
            <input type="number" min="0" value={r.min} aria-label={'Minutes for ' + r.name} onChange={(e) => up((l) => { l.agenda[i].min = +e.currentTarget.value || 0; })} style={{ width: 56, border: 'none', background: 'transparent', fontSize: 22, fontWeight: 300, padding: 0 }} />
            <Field value={r.name} ph="Step" label="Step name" onChange={(v) => up((l) => { l.agenda[i].name = v; })} style={{ width: 120, fontWeight: 600, fontSize: 14 }} />
            <Field value={r.what} ph="What happens" label={'What happens in ' + r.name} onChange={(v) => up((l) => { l.agenda[i].what = v; })} style={{ flex: 1, fontSize: 14, color: 'var(--soft)' }} />
            <button class="ib sm noprint" aria-label={(i === L.main ? 'Main activity: ' : 'Make main activity: ') + r.name} aria-pressed={String(i === L.main)} onClick={() => up((l) => { l.main = i; })}><span class="dot" style={{ margin: 0, background: i === L.main ? 'var(--acc)' : 'var(--off)' }} /></button>
            <button class="ib sm noprint" aria-label={'Remove ' + r.name} onClick={() => { up((l) => { l.agenda.splice(i, 1); if (l.main >= l.agenda.length) l.main = 0; }); toast('Step removed', { label: 'Undo', run: undo }); }}><Icon d="x" size={14} /></button>
          </div>
        ))}
      </div>
      <button class="btn ghost sm noprint" style={{ alignSelf: 'flex-start' }} onClick={() => up((l) => l.agenda.push({ id: uid(), min: 5, name: '', what: '' }))}><Icon d="plus" size={14} />Add step</button>
    </section>
  );
}
