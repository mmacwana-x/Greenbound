// Import calendars (.ics). Events show in Home and Pacing; closings can become no-school days.
import { useRef, useState } from 'preact/hooks';
import { update, undo } from './store.js';
import { Icon, Dialog, toast } from './ui.jsx';
import { uid } from './model.js';
import { parseICS, looksOff, spanDates } from './ical.js';
import { fetchFeed } from './canvas-lms.js';
import { getState } from './store.js';

const COLORS = ['var(--B)', 'var(--acc2)', 'var(--O)', 'var(--ink)'];
const fmt = (iso) => new Date(iso + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

export function CalendarsSheet({ s, close }) {
  const file = useRef();
  const [draft, setDraft] = useState(null); // { name, events, off: Set of indexes }
  const [err, setErr] = useState('');
  const today = new Date().toISOString().slice(0, 10);

  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const fromLink = async () => {
    setErr(''); setBusy(true);
    try { const t = await fetchFeed(link, s.settings.claudeUrl); const { name, events } = parseICS(t, /instructure|canvas/i.test(link) ? 'Canvas' : 'Calendar'); if (!events.length) { setErr('That calendar has no events.'); return; } const off = new Set(events.map((e, i) => (e.allDay && looksOff(e.title) && e.date >= today ? i : -1)).filter((i) => i >= 0)); setDraft({ name, events, off, url: link.trim() }); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };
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
    const cal = { id: 'cal-' + uid(), name: draft.name, color: COLORS[s.calendars.length % COLORS.length], events: draft.events, offDays, added: new Date().toISOString(), ...(draft.url ? { url: draft.url, fetched: Date.now() } : {}) };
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
                <span class="grow"><span style={{ fontWeight: 600 }}>{c.name}</span><span class="note">{c.events.length} event{c.events.length === 1 ? "" : "s"}{c.offDays?.length ? `, ${c.offDays.length} days off` : ''}</span></span>
                {c.url && <button class="ib" aria-label={`Refresh ${c.name}`} title="Refresh" onClick={() => refreshFeed(c).then(() => toast(`${c.name} is up to date`)).catch((e) => toast(e.message))}><Icon d="refresh" size={18} /></button>}
                <button class="btn ghost sm" onClick={() => remove(c)}>Remove</button>
              </div>
            ))}
          </div>
        )}
        <p class="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>Paste a calendar link (Canvas: Calendar › Calendar Feed) to keep it up to date, or import an .ics file from Google, Outlook, Apple or your district.</p>
        {err && <p role="alert" style={{ fontSize: 14, color: 'var(--O)', fontWeight: 600 }}>{err}</p>}
        <form class="feed-row" onSubmit={(e) => { e.preventDefault(); link.trim() && fromLink(); }}>
          <input class="input" type="url" inputmode="url" placeholder="Calendar link, like your Canvas Calendar Feed" aria-label="Calendar link" value={link} onInput={(e) => setLink(e.currentTarget.value)} />
          <button class="ib tinted" type="submit" aria-label="Add calendar from link" disabled={!link.trim() || busy}><Icon d={busy ? 'sync' : 'arrowRight'} size={18} class={busy ? 'spin' : ''} /></button>
        </form>
        <button class="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => file.current.click()}><Icon d="download" size={16} />Import a file instead</button>
        <input ref={file} type="file" accept=".ics,text/calendar" class="sr" onChange={(e) => { const f = e.currentTarget.files[0]; e.currentTarget.value = ''; f && read(f); }} />
      </>}
      {draft && <>
        <p class="muted" style={{ fontSize: 14 }}>{draft.events.length} event{draft.events.length === 1 ? "" : "s"}, {fmt(draft.events[0].date)} to {fmt(draft.events[draft.events.length - 1].date)}</p>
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

// A calendar added by link refreshes itself (when opened a day later) and keeps your no-school choices for days it already had.
export async function refreshFeed(c) {
  const t = await fetchFeed(c.url, getState().settings.claudeUrl);
  const { events } = parseICS(t, c.name);
  update((x) => { const y = x.calendars.find((z) => z.id === c.id); if (y) { y.events = events; y.fetched = Date.now(); } });
}
export function refreshFeeds() {
  const day = 864e5;
  for (const c of getState().calendars || []) if (c.url && Date.now() - (c.fetched || 0) > day) refreshFeed(c).catch(() => {});
}
