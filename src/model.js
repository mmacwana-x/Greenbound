// Data shapes, blank units, note templates and the v1 → v2 upgrade.

export const uid = () => Math.random().toString(36).slice(2, 10);
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const STAGES = ['', 'Desired results', 'Evidence', 'Learning plan'];
export const KIND = { G1: 'Goal', Q1: 'Driving question', U1: 'Understanding', T1: 'Transfer goal', 'K·S': 'Knowledge and skills', EC: 'Grading criteria', PT: 'Performance task', OE: 'Other evidence' };
export const kindOf = (code) => KIND[code] || (/^L\d+$/.test(code) ? 'Lesson ' + code.slice(1) : 'Card');

const SETTINGS = { theme: 'system', palette: 'greenbound', uiFont: 'inter', docFont: 'inter', scale: 0, hc: false, lefty: false, motion: false, ubd: true, fw: { ngss: true, steels: true, math: false, ela: false, c3: false, iste: false }, claudeOn: true, claudeUrl: '', period: 50, name: '', lock: null };

export function freshState() {
  return {
    v: 2,
    settings: { ...SETTINGS },
    ui: { view: 'home', unitId: null, sel: null, rail: true, insp: false, ins: 'details', noteId: null, notesFilter: 'all', tool: 'select' },
    units: [], notes: [], notebooks: [{ id: 'nb-notes', name: 'Notes' }], trash: [], templates: [], calendars: [],
    books: [], boards: [], folders: [], cards: [], elements: []
  };
}

export const blankLesson = () => ({ days: 1, agenda: [], main: 0, materials: [], safety: [], udl: { engagement: '', representation: '', expression: '' }, notes: '' });
const card = (code, stage, x, y, w, title) => ({ id: code, code, stage, x, y, w, title, std: '', sep: '', dci: '', ccc: '', align: '', note: '' });

export const UNIT_TEMPLATES = [
  ['storyline', 'Science storyline', 'A phenomenon, a question board and backward design'],
  ['5e', '5E inquiry', 'Engage, explore, explain, elaborate, evaluate'],
  ['design', 'Engineering design', 'Define, develop, test, optimize'],
  ['ubd', 'Backward design, any subject', 'Goals, evidence and lessons, without the science tools']
];
export function blankUnit(kind, num, course, title) {
  const lessonsBy = { storyline: ['Anchor phenomenon', 'Investigate', 'Make sense', 'Apply'], '5e': ['Engage', 'Explore', 'Explain', 'Elaborate', 'Evaluate'], design: ['Define the problem', 'Develop ideas', 'Build and test', 'Optimize'], ubd: ['Lesson 1', 'Lesson 2', 'Lesson 3'] }[kind] || ['Lesson 1'];
  const items = [card('G1', 1, 0, 56, 196, 'Goal'), card('Q1', 1, 212, 56, 216, kind === 'ubd' ? 'Essential question' : 'Driving question'), card('U1', 1, 444, 56, 196, 'Understanding'), card('PT', 2, 212, 324, 216, 'Performance task')];
  const lessons = {};
  lessonsBy.forEach((t, i) => { const code = 'L' + (i + 1); items.push(card(code, 3, i * 130, 488, 120, t)); lessons[code] = blankLesson(); });
  const start = new Date(); start.setDate(start.getDate() + ((8 - start.getDay()) % 7 || 7));
  return {
    id: uid(), num, title: title || 'New unit', course: course || 'My course', kind,
    start: `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`,
    weeks: 2, noSchool: [], ptDays: 2, items, links: [['G1', 'Q1'], ['Q1', 'U1'], ['Q1', 'PT']], ink: [], stickies: [], images: [], sources: [], cam: { x: 0, y: 0, z: 1 },
    plan: { goal: '', transfer: '', understanding: '', question: '', knowledge: '', skills: '', criteria: '', task: '', other: '' }, lessons,
    board: { ideas: [], questions: [], figured: [] }
  };
}

// Note templates. {date} is filled in when the note is made.
export const NOTE_TEMPLATES = [
  ['blank', 'Blank note', '', ''],
  ['meeting', 'Meeting notes', 'Meeting · {date}', '<h2>Who</h2><p><br></p><h2>Notes</h2><p><br></p><h2>Decisions</h2><p><br></p><h2>Next steps</h2><ul class="check"><li><br></li></ul>'],
  ['reflect', 'Lesson reflection', 'Reflection · {date}', '<h2>What worked</h2><p><br></p><h2>What didn’t</h2><p><br></p><h2>Evidence of learning</h2><p><br></p><h2>Change next time</h2><ul class="check"><li><br></li></ul>'],
  ['observe', 'Observation', 'Observation · {date}', '<p><b>Class and period:</b> </p><p><b>Focus:</b> </p><h2>What I saw</h2><p><br></p><h2>What I wonder</h2><p><br></p>'],
  ['journal', 'Daily journal', '{date}', '<h2>Today</h2><p><br></p><h2>Grateful for</h2><p><br></p><h2>Tomorrow</h2><ul class="check"><li><br></li></ul>'],
  ['brief', 'Project brief', 'Project brief', '<h2>Goal</h2><p><br></p><h2>Audience</h2><p><br></p><h2>Deliverables</h2><ul class="check"><li><br></li></ul><h2>Timeline</h2><table><tr><th>When</th><th>What</th></tr><tr><td><br></td><td><br></td></tr></table>']
];

export function newNote(s, { notebook, title = '', html = '' } = {}) {
  const t = new Date().toISOString();
  return { id: uid(), title, html, notebook: notebook || s.notebooks[0]?.id || 'nb-notes', pinned: false, locked: null, created: t, updated: t };
}

// Plain text from note HTML, for search, previews and tags.
export function plain(html) {
  if (!html) return '';
  return html.replace(/<button[^>]*>.*?<\/button>/gi, '').replace(/<figcaption[^>]*>(.*?)<\/figcaption>/gi, ' $1 ').replace(/<(br|\/p|\/li|\/h\d|\/tr|\/div)[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]+/g, ' ').replace(/\n\s+/g, '\n').trim();
}
export const tagsOf = (html) => [...new Set([...plain(html).matchAll(/(?:^|\s)#([A-Za-z][\w-]{0,30})/g)].map((m) => m[1].toLowerCase()))];

// v1 (the first beta) → v2. The old sample content goes to Recently deleted so nothing is lost.
export function migrate(raw) {
  if (raw.v === 2) return { calendars: [], books: [], boards: [], folders: [], cards: [], elements: [], ...raw };
  const s = { ...freshState(), ...raw, v: 2 };
  if (!Array.isArray(s.calendars)) s.calendars = [];
  s.settings = { ...SETTINGS, ...raw.settings };
  s.ui = { ...freshState().ui };
  s.notebooks = raw.notebooks || [{ id: 'nb-notes', name: 'Notes' }];
  s.trash = raw.trash || []; s.templates = raw.templates || [];
  const now = Date.now();
  s.notes = (raw.notes || []).map((n) => ({ pinned: false, locked: null, notebook: 'nb-notes', created: (n.updated || today()) + 'T12:00:00.000Z', ...n, updated: n.updated && n.updated.length === 10 ? n.updated + 'T12:00:00.000Z' : n.updated }));
  s.units = (raw.units || []).map((u) => ({ images: [], cam: { x: 0, y: 0, z: 1 }, sources: [], ...u }));
  const sampleNotes = ['n1', 'n2', 'n3', 'n4'];
  const isSampleUnit = (u) => u.id === 'u2' && (u.items || []).some((i) => i.code === 'G1' && /^HS-LS1-6/.test(i.title));
  for (const u of s.units.filter(isSampleUnit)) s.trash.push({ id: 'sample-' + u.id, kind: 'unit', item: u, label: u.title + ' (sample)', deletedAt: now });
  for (const n of s.notes.filter((n) => sampleNotes.includes(n.id))) s.trash.push({ id: 'sample-' + n.id, kind: 'note', item: n, label: n.title + ' (sample)', deletedAt: now });
  s.units = s.units.filter((u) => !isSampleUnit(u));
  s.notes = s.notes.filter((n) => !sampleNotes.includes(n.id));
  return s;
}

// Paper notebooks and PDFs: a book is a list of pages; each page has its own ink, tape, pictures and text.
// Sizes are CSS pixels at 96 per inch, so a US Letter page is 816 by 1056.
export const PAPERS = [['blank', 'Blank'], ['lined', 'Lined'], ['grid', 'Grid'], ['dotted', 'Dotted'], ['cornell', 'Cornell']];
export const COVERS = ['#2E4A3C', '#6E9E80', '#3E6F8F', '#7B6FB0', '#B5603E', '#B08A3C', '#5C6862', '#A2475E'];
// Page colors. Dark ones get dim lines and light default ink, so writing stays readable at night.
export const TONES = {
  white: { name: 'White', bg: '#FFFFFF', line: '#C9D6E2', margin: '#E8B4A6', dot: '#B8C6D3', ink: '#1B2A3A' },
  cream: { name: 'Cream', bg: '#F6F0E1', line: '#DCCFB4', margin: '#E2A894', dot: '#C9BB9C', ink: '#2A2418' },
  gray: { name: 'Gray', bg: '#38383C', line: '#54545A', margin: '#7D5852', dot: '#66666D', ink: '#EDEAE3' },
  dark: { name: 'Black', bg: '#141416', line: '#2E2E34', margin: '#5C3B36', dot: '#3C3C43', ink: '#EDEAE3' }
};
export const toneOf = (pg) => TONES[pg?.tone] || TONES.white;
export const blankPage = (paper = 'lined', w = 816, h = 1056, tone = 'white') => ({ id: uid(), paper, w, h, tone, ink: [], tapes: [], images: [], texts: [] });
export const LANDSCAPE = [1056, 816], PORTRAIT = [816, 1056];
export function newBook(title = 'New notebook', paper = 'lined', color = COVERS[0], tone = 'white', landscape = false) {
  const t = Date.now();
  return { id: uid(), kind: 'notebook', title, color, fav: false, folder: null, paper, tone, landscape, pages: [blankPage(paper, ...(landscape ? LANDSCAPE : PORTRAIT), tone)], bookmarks: [], recordings: [], created: t, updated: t };
}
// A whiteboard of its own: the same board as a unit's, with no planning attached.
export const newBoard = (title = 'New whiteboard', color = COVERS[2]) => ({ id: uid(), kind: 'board', title, color, fav: false, folder: null, items: [], links: [], ink: [], stickies: [], images: [], tapes: [], cam: { x: 0, y: 0, z: 1 }, lessons: {}, created: Date.now(), updated: Date.now() });
