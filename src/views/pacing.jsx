import { ui, updUnit, undo } from '../store.js';
import { Icon, toast } from '../ui.jsx';
import { schedule, monthName, icsFor, download, iso, parse } from '../util.js';
import { eventIndex } from '../ical.js';

export function PacingView({ s, unit, setModal }) {
  const { days, overflow } = schedule(unit);
  const events = eventIndex(s.calendars);
  const toggle = (d) => {
    const off = unit.noSchool.includes(d.iso);
    updUnit((u) => { u.noSchool = off ? u.noSchool.filter((x) => x !== d.iso) : [...u.noSchool, d.iso]; }, { undoable: true });
    toast(off ? 'Back to a school day. Lessons moved earlier.' : 'Marked no school. Later lessons moved forward.', { label: 'Undo', run: undo });
  };
  const weeks = []; for (let i = 0; i < days.length; i += 5) weeks.push(days.slice(i, i + 5));
  const setStart = (v) => v && updUnit((u) => { u.start = v; }, { undoable: true });
  const first = days[0].date;
  return (
    <div class="scroll">
      <div class="page" style={{ zoom: 'var(--zoom)', maxWidth: 1000, gap: 24 }}>
        <header class="pace-head" style={{ display: 'flex', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <h1 class="h1">{monthName(first)} {first.getFullYear()}</h1>
            <span class="muted" style={{ fontSize: 13 }}>{unit.course}, unit {unit.num}</span>
          </div>
          <label class="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>Starts <input type="date" value={unit.start} onChange={(e) => setStart(e.currentTarget.value)} style={{ border: '1px solid var(--rule)', borderRadius: 10, background: 'transparent', padding: '6px 8px' }} /></label>
          <label class="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>Weeks <input type="number" min="1" max="12" value={unit.weeks} onChange={(e) => updUnit((u) => { u.weeks = Math.max(1, Math.min(12, +e.currentTarget.value || 1)); }, { undoable: true })} style={{ width: 52, border: '1px solid var(--rule)', borderRadius: 10, background: 'transparent', padding: '6px 8px' }} /></label>
          <label class="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 8 }}>Task days <input type="number" min="0" max="10" value={unit.ptDays} onChange={(e) => updUnit((u) => { u.ptDays = Math.max(0, +e.currentTarget.value || 0); }, { undoable: true })} style={{ width: 52, border: '1px solid var(--rule)', borderRadius: 10, background: 'transparent', padding: '6px 8px' }} /></label>
          <button class="ib" style={{ boxShadow: 'inset 0 0 0 1px var(--rule)' }} aria-label="Import a calendar" title="Import a calendar" onClick={() => setModal({ kind: 'calendars' })}><Icon d="download" size={18} /></button>
          <button class="ib" style={{ boxShadow: 'inset 0 0 0 1px var(--rule)' }} aria-label="Export lesson days to a calendar" title="Export lesson days" onClick={() => download(`${unit.title} lessons.ics`, icsFor(unit), 'text/calendar')}><Icon d="share" size={18} /></button>
        </header>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }} class="week-grid">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d) => <span key={d} class="muted" style={{ fontSize: 13, paddingLeft: 4 }}>{d}</span>)}
          {weeks.flat().map((d) => {
            const sl = d.slot;
            const pt = sl?.pt;
            return (
              <button key={d.iso} onClick={() => toggle(d)} onDblClick={() => sl && !pt && ui({ view: 'lesson', sel: sl.code })}
                aria-label={`${d.date.toDateString()}. ${(events.get(d.iso) || []).map((e) => e.title + '. ').join('')}${d.off ? 'No school' : sl ? (pt ? 'Performance task' : 'Lesson ' + sl.code.slice(1)) + ': ' + sl.title : 'Open day'}. Tap to ${d.off ? 'make it a school day' : 'mark no school'}.`}
                style={{ minHeight: 112, padding: 12, border: 'none', borderRadius: 12, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6,
                  background: d.off ? 'repeating-linear-gradient(135deg, var(--card) 0 6px, var(--bg) 6px 12px)' : pt ? 'var(--acc2)' : 'var(--card)', color: pt ? 'var(--onAcc2)' : 'var(--text)' }}>
                <span style={{ fontSize: 24, fontWeight: 300, color: d.off ? 'var(--muted)' : 'inherit' }}>{d.date.getDate()}</span>
                {(events.get(d.iso) || []).slice(0, 2).map((e, i) => <span key={i} class="ev" style={{ '--c': e.color }}>{e.title}</span>)}
                <span style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  {d.off ? <span class="muted" style={{ fontSize: 13 }}>No school</span> : sl ? <>
                    <span class="mono" style={{ fontSize: 11, opacity: .7 }}>{pt ? 'PT' : sl.code}</span>
                    <span style={{ fontSize: 13, fontWeight: 500, lineHeight: 1.3 }}>{sl.title}{sl.of > 1 ? `, day ${sl.part}` : ''}</span>
                  </> : <span class="muted" style={{ fontSize: 13 }}>Open</span>}
                </span>
              </button>
            );
          })}
        </div>
        {overflow > 0 && <p role="status" style={{ fontSize: 14, color: 'var(--O)', fontWeight: 600 }}>{overflow} lesson {overflow === 1 ? 'day doesn’t' : 'days don’t'} fit. Add a week, shorten a lesson or clear a no-school day.</p>}
        <p class="muted" style={{ fontSize: 13 }}>Tap a day to mark no school.</p>
      </div>
    </div>
  );
}
