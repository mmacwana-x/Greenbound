// Canvas LMS, without an LMS account in Greenbound:
// 1) Export a unit as a Common Cartridge (.imscc). In Canvas: Settings › Import Course Content › Common Cartridge.
//    It arrives as one module: an overview page, a page per lesson, and the performance task as an assignment.
// 2) Read your Canvas calendar feed (Calendar › Calendar Feed) by its link, like any other calendar.
// No rosters, no grades, no student names: those stay in Canvas.
import { zipSync, strToU8 } from 'fflate';
import { lessonItems, datesFor, short, text } from './util.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s) => String(s || 'page').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'page';
// Lesson notes may hold Greenbound-only pictures and attachments; Canvas gets the words.
const clean = (html) => (html || '').replace(/<figure[\s\S]*?<\/figure>/g, '').replace(/<img[^>]*>/g, '').replace(/ (data-[a-z-]+|contenteditable|class|style)="[^"]*"/g, '');

const page = (title, body) => `<!DOCTYPE html>
<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><title>${esc(title)}</title></head>
<body>${body}</body></html>`;

function overviewHtml(unit) {
  const goals = unit.items.filter((i) => i.stage === 1 && !/^Q/.test(i.code));
  const evidence = unit.items.filter((i) => i.stage === 2);
  const dq = unit.items.filter((i) => /^Q/.test(i.code)).map((i) => i.title);
  const lessons = lessonItems(unit);
  return `<h2>${esc(unit.title)}</h2>
${dq.map((q) => `<p><strong>Driving question:</strong> ${esc(q)}</p>`).join('')}
${goals.length ? `<h3>Goals</h3><ul>${goals.map((g) => `<li>${esc(g.title)}${g.std ? ` <em>(${esc(g.std)})</em>` : ''}</li>`).join('')}</ul>` : ''}
${evidence.length ? `<h3>How you’ll show what you learned</h3><ul>${evidence.map((g) => `<li>${esc(g.title)}</li>`).join('')}</ul>` : ''}
${lessons.length ? `<h3>Lessons</h3><ol>${lessons.map((l) => { const d = datesFor(unit, l.code); return `<li>${esc(l.title)}${d.length ? ` <span>(${esc(d.map(short).join(', '))})</span>` : ''}</li>`; }).join('')}</ol>` : ''}`;
}

function lessonHtml(unit, it) {
  const L = unit.lessons[it.code] || { agenda: [], materials: [], safety: [] };
  const d = datesFor(unit, it.code);
  return `<h2>${esc(it.title)}</h2>
${d.length ? `<p>${esc(d.map(short).join(' and '))}</p>` : ''}
${it.std ? `<p><strong>Standard:</strong> ${esc(it.std)}</p>` : ''}
${L.agenda?.length ? `<h3>Agenda</h3><table><thead><tr><th>Minutes</th><th>Part</th><th>What we do</th></tr></thead><tbody>${L.agenda.map((a) => `<tr><td>${esc(a.min)}</td><td>${esc(a.name)}</td><td>${esc(a.what)}</td></tr>`).join('')}</tbody></table>` : ''}
${L.materials?.length ? `<h3>Materials</h3><ul>${L.materials.map((m) => `<li>${esc(m.t)}</li>`).join('')}</ul>` : ''}
${L.safety?.length ? `<h3>Safety</h3><ul>${L.safety.map((m) => `<li>${esc(m.t)}</li>`).join('')}</ul>` : ''}`;
}

// includeNotes: lesson notes are often written for the teacher, so they're left out unless asked for.
export function unitCartridge(unit, { includeNotes = false } = {}) {
  const files = {};
  const res = [], items = [];
  const id = (p) => 'gb' + p.replace(/[^a-zA-Z0-9]/g, '');
  const addPage = (key, title, body) => {
    const href = `wiki_content/${slug(key)}.html`;
    files[href] = strToU8(page(title, body));
    res.push(`<resource identifier="${id('r' + key)}" type="webcontent" href="${href}"><file href="${href}"/></resource>`);
    items.push(`<item identifier="${id('i' + key)}" identifierref="${id('r' + key)}"><title>${esc(title)}</title></item>`);
  };
  addPage('overview', `${unit.title}: overview`, overviewHtml(unit));
  for (const it of lessonItems(unit)) {
    const L = unit.lessons[it.code];
    const html = lessonHtml(unit, it) + (includeNotes && L?.notes ? `<h3>Teacher notes</h3>${clean(L.notes)}` : '');
    addPage(it.code, `${it.code.replace('L', 'Lesson ')}: ${it.title}`, html);
  }
  const pt = unit.items.find((i) => i.code === 'PT');
  if (pt) {
    const href = 'assignments/performance-task.xml';
    const desc = `<p>${esc(pt.title)}</p>${pt.note ? `<p>${esc(text(pt.note))}</p>` : ''}`;
    files[href] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<assignment xmlns="http://www.imsglobal.org/xsd/imscc_extensions/assignment" identifier="${id('apt')}">
  <title>${esc(pt.title || 'Performance task')}</title>
  <text texttype="text/html">${esc(desc)}</text>
  <gradable points_possible="100">true</gradable>
  <submission_formats><format type="file"/><format type="text"/><format type="url"/></submission_formats>
</assignment>`);
    res.push(`<resource identifier="${id('rpt')}" type="assignment_xmlv1p0"><file href="${href}"/></resource>`);
    items.push(`<item identifier="${id('ipt')}" identifierref="${id('rpt')}"><title>${esc(pt.title || 'Performance task')}</title></item>`);
  }
  files['imsmanifest.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="${id('m' + unit.id)}" xmlns="http://www.imsglobal.org/xsd/imsccv1p3/imscp_v1p1" xmlns:lomimscc="http://ltsc.ieee.org/xsd/imsccv1p3/LOM/manifest" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <metadata>
    <schema>IMS Common Cartridge</schema>
    <schemaversion>1.3.0</schemaversion>
    <lomimscc:lom><lomimscc:general><lomimscc:title><lomimscc:string>${esc(unit.course ? `${unit.course}: ${unit.title}` : unit.title)}</lomimscc:string></lomimscc:title></lomimscc:general></lomimscc:lom>
  </metadata>
  <organizations>
    <organization identifier="${id('org')}" structure="rooted-hierarchy">
      <item identifier="${id('root')}">
        <item identifier="${id('mod' + unit.id)}"><title>${esc(`Unit ${unit.num || ''}: ${unit.title}`.replace('Unit : ', ''))}</title>
          ${items.join('\n          ')}
        </item>
      </item>
    </organization>
  </organizations>
  <resources>
    ${res.join('\n    ')}
  </resources>
</manifest>`);
  return zipSync(files, { level: 6 });
}

// Canvas calendar feeds don't allow other sites to read them directly, so the link goes through
// your Claude worker's /ics route when there is one. The link is the only thing sent.
export async function fetchFeed(url, workerUrl) {
  const u = url.trim().replace(/^webcal:/i, 'https:');
  if (!/^https:\/\//i.test(u)) throw new Error('Paste the full https:// or webcal:// link.');
  try { const r = await fetch(u); if (r.ok) return await r.text(); } catch {}
  if (!workerUrl) throw new Error('This calendar can’t be read directly. Add your Claude worker in Settings › Claude to read Canvas feeds, or download the .ics file and import it.');
  const r = await fetch(workerUrl.replace(/\/$/, '') + '/ics?url=' + encodeURIComponent(u));
  if (!r.ok) throw new Error(r.status === 404 ? 'Update your Claude worker to read calendar links (see server/claude-worker.js).' : 'Couldn’t read that calendar link.');
  return r.text();
}
