// Reads calendar files (.ics) from Google Calendar, Outlook, Apple Calendar and school district sites.
// Repeating events are expanded into single days, up to about 18 months out.

const unfold = (t) => t.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '');
const unescape = (v) => v.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
const pad = (n) => String(n).padStart(2, '0');
export const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

function parseDate(value, params) {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  const [, y, mo, d, h, mi, , z] = m;
  if (!h || /VALUE=DATE(?!-)/.test(params)) return { date: new Date(+y, +mo - 1, +d), allDay: true };
  const date = z ? new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi)) : new Date(+y, +mo - 1, +d, +h, +mi);
  return { date, allDay: false };
}

function rule(text) { return Object.fromEntries(text.split(';').map((p) => p.split('='))); }
const DAYS = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

function occurrences(start, rr, exdates, horizon) {
  if (!rr) return [start];
  const r = rule(rr), every = +(r.INTERVAL || 1), max = r.COUNT ? +r.COUNT : 500;
  const until = r.UNTIL ? parseDate(r.UNTIL, '').date : horizon;
  const end = until < horizon ? until : horizon;
  const byDay = r.BYDAY ? r.BYDAY.split(',').map((x) => DAYS[x.slice(-2)]).filter((x) => x != null) : null;
  const out = [];
  const push = (d) => { if (d >= start && d <= end && !exdates.has(isoOf(d)) && out.length < max) out.push(new Date(d)); };
  const d = new Date(start);
  for (let i = 0; i < 800 && d <= end && out.length < max; i++) {
    if (r.FREQ === 'DAILY') { push(d); d.setDate(d.getDate() + every); }
    else if (r.FREQ === 'WEEKLY') {
      if (byDay) { const wk = new Date(d); wk.setDate(d.getDate() - d.getDay()); for (let k = 0; k < 7; k++) { const x = new Date(wk); x.setDate(wk.getDate() + k); if (byDay.includes(x.getDay())) push(x); } }
      else push(d);
      d.setDate(d.getDate() + 7 * every);
    } else if (r.FREQ === 'MONTHLY') { push(d); d.setMonth(d.getMonth() + every); }
    else if (r.FREQ === 'YEARLY') { push(d); d.setFullYear(d.getFullYear() + every); }
    else { push(d); break; }
  }
  return out;
}

export function parseICS(text, fallbackName = 'Calendar') {
  const lines = unfold(text).split('\n');
  if (!lines.some((l) => l.startsWith('BEGIN:VCALENDAR'))) throw new Error('This isn’t a calendar file. Choose a file that ends in .ics.');
  let name = fallbackName, cur = null;
  const raw = [];
  for (const line of lines) {
    const i = line.indexOf(':'); if (i < 0) continue;
    const head = line.slice(0, i), value = line.slice(i + 1);
    const [key, ...ps] = head.split(';'); const params = ps.join(';');
    if (key === 'X-WR-CALNAME' && !cur) name = unescape(value) || name;
    else if (key === 'BEGIN' && value.trim() === 'VEVENT') cur = { ex: new Set() };
    else if (key === 'END' && value.trim() === 'VEVENT') { if (cur?.start) raw.push(cur); cur = null; }
    else if (cur) {
      if (key === 'SUMMARY') cur.title = unescape(value);
      else if (key === 'DTSTART') cur.start = parseDate(value, params);
      else if (key === 'DTEND') cur.end = parseDate(value, params);
      else if (key === 'RRULE') cur.rr = value.trim();
      else if (key === 'EXDATE') value.split(',').forEach((v) => { const p = parseDate(v, params); if (p) cur.ex.add(isoOf(p.date)); });
      else if (key === 'STATUS' && /CANCELLED/i.test(value)) cur.cancelled = true;
    }
  }
  const horizon = new Date(); horizon.setMonth(horizon.getMonth() + 18);
  const events = [];
  for (const e of raw) {
    if (e.cancelled) continue;
    const { date, allDay } = e.start;
    // All-day events end the day before DTEND; timed events count on the day they start.
    let span = 1;
    if (allDay && e.end) span = Math.max(1, Math.round((e.end.date - date) / 864e5));
    const time = allDay ? null : `${pad(date.getHours())}:${pad(date.getMinutes())}`;
    for (const d of occurrences(date, e.rr, e.ex, horizon)) {
      events.push({ title: e.title || 'Busy', date: isoOf(d), days: span, time, allDay });
      if (events.length >= 3000) break;
    }
  }
  events.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  return { name, events };
}

// Days off are the all-day events a school calendar uses for closings.
export const looksOff = (title) => /no school|school closed|closed|holiday|break|recess|vacation|day off|in-?service|professional (development|day)|teacher (work|planning)|snow day|records day|clerical/i.test(title);

export function spanDates(e) {
  const out = []; const [y, m, d] = e.date.split('-').map(Number);
  for (let k = 0; k < e.days; k++) out.push(isoOf(new Date(y, m - 1, d + k)));
  return out;
}

// Everything on a given day, across all imported calendars.
export function eventIndex(calendars = []) {
  const map = new Map();
  for (const c of calendars) for (const e of c.events) for (const day of spanDates(e)) {
    if (!map.has(day)) map.set(day, []);
    map.get(day).push({ ...e, cal: c.name, color: c.color });
  }
  return map;
}
