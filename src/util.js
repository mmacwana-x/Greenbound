// Pacing, calendar files and email: plain functions shared by the views.

const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const short = (d) => `${DAY[d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()}`;
export const monthName = (d) => d.toLocaleString('en-US', { month: 'long' });

export const lessonItems = (unit) => unit.items.filter((i) => i.stage === 3).sort((a, b) => a.x - b.x);

// School days Mon–Fri across the unit's weeks, with lessons placed in order and no-school days skipped.
export function schedule(unit) {
  const start = parse(unit.start);
  while (start.getDay() !== 1) start.setDate(start.getDate() - 1);
  const days = [];
  for (let w = 0; w < unit.weeks; w++) for (let k = 0; k < 5; k++) {
    const d = new Date(start); d.setDate(start.getDate() + w * 7 + k);
    days.push({ date: d, iso: iso(d), off: unit.noSchool.includes(iso(d)) });
  }
  const queue = [];
  for (const it of lessonItems(unit)) {
    const n = Math.max(1, unit.lessons[it.code]?.days || 1);
    for (let k = 0; k < n; k++) queue.push({ code: it.code, title: it.title, part: k + 1, of: n });
  }
  const pt = unit.items.find((i) => i.code === 'PT');
  for (let k = 0; k < (unit.ptDays || 0); k++) queue.push({ code: 'PT', title: pt ? pt.title : 'Performance task', part: k + 1, of: unit.ptDays, pt: true });
  let q = 0;
  for (const d of days) { if (!d.off && q < queue.length) d.slot = queue[q++]; }
  return { days, overflow: queue.length - q };
}

export function datesFor(unit, code) {
  return schedule(unit).days.filter((d) => d.slot && d.slot.code === code).map((d) => d.date);
}

const stripHtml = (h) => { const el = document.createElement('div'); el.innerHTML = h || ''; el.querySelectorAll('li').forEach((li) => li.prepend('• ')); el.querySelectorAll('p,li,div').forEach((b) => b.append('\n')); return el.textContent.replace(/\n{3,}/g, '\n\n').trim(); };
export const text = stripHtml;

export function lessonText(unit, code) {
  const it = unit.items.find((i) => i.code === code); const L = unit.lessons[code];
  if (!it || !L) return '';
  const dates = datesFor(unit, code).map(short).join(' + ');
  return [
    `${it.title} (${unit.title}, lesson ${code.slice(1)})`, dates,
    '', 'Agenda', ...L.agenda.map((a) => `${a.min} min · ${a.name}: ${a.what}`),
    '', 'Materials', ...L.materials.map((m) => '• ' + m.t),
    L.safety.length ? '\nSafety' : '', ...L.safety.map((m) => '• ' + m.t),
    L.notes ? '\nNotes\n' + stripHtml(L.notes) : ''
  ].filter((x) => x !== undefined).join('\n').trim();
}

export function mailto(to, subject, body) {
  location.href = `mailto:${encodeURIComponent(to || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

// One calendar file with every lesson day: opens in Apple Calendar, and imports into Google or Outlook.
export function icsFor(unit) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = schedule(unit).days.filter((d) => d.slot).map((d) => {
    const s = iso(d.date).replace(/-/g, ''); const e = new Date(d.date); e.setDate(e.getDate() + 1);
    const label = (d.slot.pt ? 'Performance task' : 'Lesson ' + d.slot.code.slice(1)) + ': ' + d.slot.title + (d.slot.of > 1 ? ` (day ${d.slot.part})` : '');
    return ['BEGIN:VEVENT', `UID:${unit.id}-${s}@greenbound`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${s}`, `DTEND;VALUE=DATE:${iso(e).replace(/-/g, '')}`, `SUMMARY:${unit.course} · ${label}`.replace(/,/g, '\\,'), 'END:VEVENT'].join('\r\n');
  });
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Greenbound//EN', 'CALSCALE:GREGORIAN', ...ev, 'END:VCALENDAR'].join('\r\n');
}

export function gcalLink(unit, d) {
  const s = iso(d.date).replace(/-/g, ''); const e = new Date(d.date); e.setDate(e.getDate() + 1);
  const title = `${unit.course} · ${d.slot.pt ? 'Performance task' : 'Lesson ' + d.slot.code.slice(1)}: ${d.slot.title}`;
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${s}/${iso(e).replace(/-/g, '')}`;
}

export function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(() => {}); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// A unit's lessons with their dates; a lesson counts as taught once its last day has passed.
export function lessonProgress(unit) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const lessons = lessonItems(unit).map((it) => { const ds = datesFor(unit, it.code); return { it, ds, done: ds.length > 0 && ds[ds.length - 1] < today }; });
  return { lessons, done: lessons.filter((l) => l.done).length, total: lessons.length };
}
