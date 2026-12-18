// Import calendars (.ics). Events show in Home and Pacing; closings can become no-school days.
import { useRef, useState } from 'preact/hooks';
import { update, undo } from './store.js';
import { Icon, Dialog, toast } from './ui.jsx';
import { uid } from './model.js';
import { parseICS, looksOff, spanDates } from './ical.js';

const COLORS = ['var(--B)', 'var(--acc2)', 'var(--O)', 'var(--ink)'];
const fmt = (iso) => new Date(iso + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export function CalendarsSheet({ s, close }) {
  const file = useRef();
  const [draft, setDraft] = useState(null); // { name, events, off: Set of indexes }
  const [err, setErr] = useState('');
  const today = new Date().toISOString().slice(0, 10);

  const read = async (f) => {
    setErr('');
    try {
      const { name, events } = parseICS(await f.text(), f.name.replace(/\.ics$/i, ''));
      if (!events.length) { setErr('That calendar has no events.'); return; }
      const off = new Set(events.map((e, i) => (e.allDay && looksOff(e.title) && e.date >= today ? i : -1)).filter((i) => i >= 0));
      setDraft({ name, events, off });
    } catch (e) { setErr(e.message || 'Couldn’t read that file.'); }
  };

  const save = () => {
    const offDays = [...new Set([...draft.off].flatMap((i) => spanDates(draft.events[i])))];
    const cal = { id: 'cal-' + uid(), name: draft.name, color: COLORS[s.calendars.length % COLORS.length], events: draft.events, offDays, added: new Date().toISOString() };
    update((x) => {
      x.calendars.push(cal);
      for (const u of x.units) u.noSchool = [...new Set([...u.noSchool, ...offDays])];
    }, { undoable: true });
    toast(`Imported ${draft.name}`, { label: 'Undo', run: undo });
    setDraft(null);
  };

  const remove = (c) => {
    update((x) => {
      x.calendars = x.calendars.filter((y) => y.id !== c.id);
      const still = new Set(x.calendars.flatMap((y) => y.offDays || []));
      for (const u of x.units) u.noSchool = u.noSchool.filter((d) => !(c.offDays || []).includes(d) || still.has(d));
    }, { undoable: true });
    toast(`Removed ${c.name}`, { label: 'Undo', run: undo });
  };

  const offCount = draft ? new Set([...draft.off].flatMap((i) => spanDates(draft.events[i]))).size : 0;
  const toggle = (i) => setDraft((d) => { const off = new Set(d.off); off.has(i) ? off.delete(i) : off.add(i); return { ...d, off }; });
  const allDay = draft ? draft.events.map((e, i) => [e, i]).filter(([e]) => e.allDay && e.date >= today).slice(0, 60) : [];

  return (
    <Dialog title={draft ? draft.name : 'Calendars'} onClose={close} width={520}>
      {!draft && <>
        {s.calendars.length > 0 && (
          <div class="rows">
            {s.calendars.map((c) => (
              <div class="rowline" key={c.id}>
                <span class="dot" style={{ background: c.color, margin: 0, flex: 'none' }} aria-hidden="true" />
                <span class="grow"><span style={{ fontWeight: 600 }}>{c.name}</span><span class="note">{c.events.length} events{c.offDays?.length ? `, ${c.offDays.length} days off` : ''}</span></span>
                <button class="btn ghost sm" onClick={() => remove(c)}>Remove</button>
              </div>
            ))}
          </div>
        )}
        <p class="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>Export an .ics file from Google Calendar, Outlook, Apple Calendar or your district’s site, then import it here.</p>
        {err && <p role="alert" style={{ fontSize: 14, color: 'var(--O)', fontWeight: 600 }}>{err}</p>}
        <button class="btn" style={{ alignSelf: 'flex-start' }} onClick={() => file.current.click()}><Icon d="download" size={16} />Import calendar file</button>
        <input ref={file} type="file" accept=".ics,text/calendar" class="sr" onChange={(e) => { const f = e.currentTarget.files[0]; e.currentTarget.value = ''; f && read(f); }} />
      </>}
      {draft && <>
        <p class="muted" style={{ fontSize: 14 }}>{draft.events.length} events, {fmt(draft.events[0].date)} to {fmt(draft.events[draft.events.length - 1].date)}</p>
        {allDay.length > 0 && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <span class="label">Mark as no school</span>
            <div class="rows" style={{ maxHeight: 320, overflow: 'auto' }}>
              {allDay.map(([e, i]) => (
                <label class="rowline" key={i} style={{ cursor: 'pointer' }}>
                  <input type="checkbox" checked={draft.off.has(i)} onChange={() => toggle(i)} style={{ width: 20, height: 20, accentColor: 'var(--ink)', flex: 'none' }} />
                  <span class="grow"><span>{e.title}</span><span class="note">{fmt(e.date)}{e.days > 1 ? ` to ${fmt(spanDates(e).at(-1))}` : ''}</span></span>
                </label>
              ))}
            </div>
          </section>
        )}
        <div style={{ display: 'flex', gap: 8 }}>
          <button class="btn" onClick={save}>{offCount ? `Import and mark ${offCount} day${offCount === 1 ? '' : 's'} off` : 'Import'}</button>
          <button class="btn ghost" onClick={() => setDraft(null)}>Cancel</button>
        </div>
      </>}
    </Dialog>
  );
}
