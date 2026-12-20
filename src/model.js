// Data shapes, blank units, note templates and the v1 → v2 upgrade.

export const uid = () => Math.random().toString(36).slice(2, 10);
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export const STAGES = ['', 'Desired results', 'Evidence', 'Learning plan'];
export const KIND = { G1: 'Goal', Q1: 'Driving question', U1: 'Understanding', T1: 'Transfer goal', 'K·S': 'Knowledge and skills', EC: 'Grading criteria', PT: 'Performance task', OE: 'Other evidence' };
export const kindOf = (code) => KIND[code] || (/^L\d+$/.test(code) ? 'Lesson ' + code.slice(1) : 'Card');

const SETTINGS = { theme: 'system', palette: 'forest', uiFont: 'inter', docFont: 'inter', scale: 0, hc: false, lefty: false, motion: false, ubd: true, fw: { ngss: true, steels: true, math: false, ela: false, c3: false, iste: false }, claudeOn: true, claudeUrl: '', period: 50, name: '', lock: null };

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
    board: { ideas: [], questions: [], figured: [] }, fresh: true
  };
}

// One way to add a lesson, used by the board, the plan and the prompts: next code, end of the lessons row.
export function addLesson(u, title = 'New lesson') {
  const code = 'L' + (Math.max(0, ...u.items.filter((i) => /^L\d+$/.test(i.code)).map((i) => +i.code.slice(1))) + 1);
  const x = Math.max(-130, ...u.items.filter((i) => i.stage === 3).map((i) => i.x)) + 130;
  u.items.push(card(code, 3, x, 488, 120, title)); u.lessons[code] = blankLesson();
  return code;
}

// Plan with prompts. Lesson arcs from the research the app is built on: NGSS storylines (Reiser et al.),
// the 5E model (Bybee), engineering design, and backward design (Wiggins & McTighe).
export const ARCS = {
  storyline: ['Storyline', [['Anchor phenomenon', (a) => `Notice and wonder about: ${a.question}`], ['Investigate', () => 'Investigate one piece of the question and record evidence'], ['Make sense', (a) => `Build a class model that explains: ${a.question}`], ['Apply', (a) => `Use the model on: ${a.task}`]]],
  '5e': ['5E', [['Engage', (a) => `Hook: ${a.question}`], ['Explore', () => 'Hands-on exploration in small groups'], ['Explain', (a) => `Name the idea: ${a.understanding}`], ['Elaborate', () => 'Use the idea in a new case'], ['Evaluate', (a) => `Show it: ${a.task}`]]],
  design: ['Design', [['Define the problem', (a) => `Frame the problem: ${a.question}`], ['Develop ideas', () => 'Sketch and compare solutions'], ['Build and test', () => 'Build a prototype and test it'], ['Optimize', (a) => `Improve the design for: ${a.task}`]]],
  ubd: ['Backward design', [['Hook', (a) => `Open with: ${a.question}`], ['Build knowledge', () => 'Teach and model the key ideas'], ['Practice', () => 'Guided, then independent practice'], ['Transfer', (a) => `Apply on your own: ${a.task}`]]]
};
const plainHtml = (t) => (t ? '<p>' + String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]) + '</p>' : '');
// Each lesson follows Rosenshine's daily arc: review, the main task, make sense together, check.
function agendaFor(main, a, period) {
  const r5 = (m) => Math.max(5, Math.round(m / 5) * 5);
  const warm = r5(period * 0.1), talk = r5(period * 0.25), exit = r5(period * 0.1);
  return [
    { id: uid(), min: warm, name: 'Do now', what: 'Recall what we figured out last time' },
    { id: uid(), min: Math.max(5, period - warm - talk - exit), name: 'Main', what: main },
    { id: uid(), min: talk, name: 'Make sense', what: a.question ? `How does this help explain: ${a.question}` : 'Share what we noticed' },
    { id: uid(), min: exit, name: 'Exit ticket', what: a.understanding ? `In one sentence: ${a.understanding}` : 'One thing I learned, one question' }
  ];
}
export function fillFromPrompts(u, a) {
  const n = Math.max(1, Math.min(20, a.count | 0)), period = Math.max(15, a.period | 0 || 50);
  const phases = (ARCS[a.arc] || ARCS.storyline)[1];
  const set = (code, k, v) => { const it = u.items.find((i) => i.code === code); if (it && v) it.title = v.slice(0, 90); };
  Object.assign(u.plan, { understanding: plainHtml(a.understanding) || u.plan.understanding, question: plainHtml(a.question) || u.plan.question, task: plainHtml(a.task) || u.plan.task });
  set('U1', 'title', a.understanding); set('Q1', 'title', a.question); set('PT', 'title', a.task);
  // Lessons you've planned stay; empty ones, and ones the prompts made that you haven't touched, make room.
  const untouched = (L) => !L || !L.agenda.length || (L.auto && L.auto === JSON.stringify(L.agenda));
  const empty = u.items.filter((i) => i.stage === 3 && untouched(u.lessons[i.code])).map((i) => i.code);
  u.items = u.items.filter((i) => !empty.includes(i.code)); empty.forEach((c) => delete u.lessons[c]);
  const seen = {};
  for (let k = 0; k < n; k++) {
    const [name, what] = phases[n === 1 ? 0 : Math.round((k * (phases.length - 1)) / (n - 1))];
    seen[name] = (seen[name] || 0) + 1;
    const code = addLesson(u, seen[name] > 1 ? `${name} ${seen[name]}` : name);
    const L = u.lessons[code]; L.agenda = agendaFor(what(a), a, period); L.main = 1; L.auto = JSON.stringify(L.agenda);
  }
  u.weeks = Math.max(u.weeks || 1, Math.ceil((n + (u.ptDays || 0)) / 5));
  delete u.fresh;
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
