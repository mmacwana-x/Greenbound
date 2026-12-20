import { inert } from './safe.js';
import { StdPicker } from './stdpicker.jsx';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { useStore, ui, update, updUnit, curUnit, undo, redo, saveStatus, settings as setS } from './store.js';
import { makeTheme, themeVars } from './theme.js';
import { Icon, Toast, toast, Field, useSize, Menu, ContextHost } from './ui.jsx';
import { STAGES, kindOf, uid } from './model.js';
import { schedule, short, lessonText, mailto, icsFor, gcalLink, download, lessonItems, datesFor } from './util.js';
import { contextFor, SUGGEST, askClaude } from './claude.js';
import { NotesView, NotesRail, makeNote } from './views/notes.jsx';
import { BoardView } from './views/board.jsx';
import { LibraryView } from './views/library.jsx';
import { BookView } from './views/book.jsx';
import { update as storeUpdate } from './store.js';
// A whiteboard of its own, drawn by the same board as a unit's.
function WhiteboardView(ctx) {
  const b = ctx.s.boards?.find((x) => x.id === ctx.s.ui.boardId);
  if (!b) return <div class="empty"><Icon d="canvas" size={28} /><span>This whiteboard isn’t here anymore.</span><button class="btn" onClick={() => ui({ view: 'library' })}>Open the Library</button></div>;
  const upd = (fn, o) => storeUpdate((x) => { const y = x.boards.find((z) => z.id === b.id); if (y) { fn(y, x); y.updated = Date.now(); } }, o);
  return <>
    <BoardView {...ctx} unit={b} upd={upd} />
    <div class="float glass wb-title" role="group" aria-label="Whiteboard"><button class="ib" aria-label="Back to the Library" onClick={() => ui({ view: 'library' })}><Icon d="chevLeft" size={20} /></button><span class="serif">{b.title}</span></div>
  </>;
}
import { PlanView } from './views/plan.jsx';
import { LessonView, AgendaEditor } from './views/lesson.jsx';
import { PacingView } from './views/pacing.jsx';
import { SlidesView, Presenter } from './views/slides.jsx';
import { HomeView, Splash, WIDGETS, DEFAULT_HOME } from './views/home.jsx';
import { Modals } from './modals.jsx';
import { useSync } from './account.jsx';
import { LiquidTabs, FnMenu } from './liquid.jsx';
import { providerName, syncNow } from './sync.js';

const VIEWS = [['home', 'Today', 'cal'], ['library', 'Library', 'library'], ['notes', 'Notes', 'notebook'], ['map', 'Board', 'map'], ['doc', 'Plan', 'doc'], ['lesson', 'Lesson', 'clock'], ['cal', 'Pacing', 'pacing'], ['slides', 'Slides', 'slides']];
const UNIT_VIEWS = ['map', 'doc', 'lesson', 'cal', 'slides'];
// The page bar shows these three; the rest live in the menu, and show in the bar only while open.
const MAIN = ['home', 'library', 'doc'];
const FONTS = { inter: "Inter, -apple-system, 'SF Pro Text', system-ui, sans-serif", atkinson: "'Atkinson Hyperlegible', -apple-system, sans-serif", serif: "ui-serif, 'New York', 'Iowan Old Style', Georgia, serif", mono: "'JetBrains Mono', ui-monospace, monospace" };
export { FONTS };

export function App() {
  const s = useStore();
  const [sysDark, setSysDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  const [sysMotion, setSysMotion] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [pop, setPop] = useState(null);
  const [modal, setModal] = useState(null);
  const [present, setPresent] = useState(null);
  const [boot, setBoot] = useState('show'); // show → leaving → done
  const size = useSize();
  // Sidebars sit beside the page on wide screens and slide over it on narrower ones.
  useEffect(() => { ui(size === 'wide' ? { rail: true } : { rail: false, insp: false }); }, [size]);
  const prevView = useRef(s.ui.view);
  useEffect(() => {
    const m = matchMedia('(prefers-color-scheme: dark)'), r = matchMedia('(prefers-reduced-motion: reduce)');
    const f = () => setSysDark(m.matches), g = () => setSysMotion(r.matches);
    m.addEventListener('change', f); r.addEventListener('change', g);
    return () => { m.removeEventListener('change', f); r.removeEventListener('change', g); };
  }, []);
  // A short start-up screen, then Home. With Reduce Motion it simply fades.
  useEffect(() => { const a = setTimeout(() => setBoot('leaving'), 900), b = setTimeout(() => setBoot('done'), 1300); return () => { clearTimeout(a); clearTimeout(b); }; }, []);
  useEffect(() => {
    const k = (e) => {
      const mod = e.metaKey || e.ctrlKey, typing = e.target.isContentEditable || /INPUT|TEXTAREA/.test(e.target.tagName);
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); setModal({ kind: 'search' }); }
      if (mod && e.key === ',') { e.preventDefault(); setModal({ kind: 'settings' }); }
      if (mod && e.key.toLowerCase() === 'n') { e.preventDefault(); makeNote(); }
      if (mod && /^[1-8]$/.test(e.key)) { e.preventDefault(); ui({ view: VIEWS[+e.key - 1][0] }); }
      if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, []);

  const st = s.settings;
  const { t, P, dark } = useMemo(() => makeTheme(st, sysDark), [st.theme, st.palette, st.hc, sysDark]);
  useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', t.chrome); }, [t.chrome]);
  const unit = curUnit(s);
  const view = s.ui.view;
  const own = view === 'library' || view === 'book' || view === 'wb'; // full-screen places with their own sidebars
  const reduce = st.motion || sysMotion;
  // Slide direction follows the tab order, like moving through pages.
  const order = (v) => VIEWS.findIndex((x) => x[0] === (v === 'book' || v === 'wb' ? 'library' : v));
  const dir = order(view) >= order(prevView.current) ? 1 : -1;
  useEffect(() => { prevView.current = view; }, [view]);
  const vars = { ...themeVars(t), '--ui-font': FONTS[st.uiFont] || FONTS.inter, '--doc-font': st.uiFont === 'atkinson' ? FONTS.atkinson : (FONTS[st.docFont] || FONTS.inter), '--zoom': [1, 1.12, 1.25, 1.4][st.scale || 0], '--dir': dir };
  // Paint behind the app (and the status bar) in the theme's own color, so overscroll never shows white.
  useEffect(() => {
    const c = vars['--chrome']; if (!c) return;
    document.documentElement.style.background = c; document.body.style.background = c;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', c);
  }, [vars['--chrome']]);
  const ctx = { s, unit, t, P, dark, setModal, setPop, setPresent };
  const needsUnit = UNIT_VIEWS.includes(view) && !unit;
  const showRail = !own && s.ui.rail && view !== 'home' && !(UNIT_VIEWS.includes(view) && !unit);
  const showInsp = !own && s.ui.insp && view !== 'home' && (view === 'notes' ? st.claudeOn : !!unit);
  const overlay = size !== 'wide' && (showRail || showInsp);
  // On narrower screens the sidebar slides away once you pick something in it.
  const pickKey = [view, s.ui.sel, s.ui.noteId, s.ui.notesFilter, s.ui.unitId].join('|');
  const firstPick = useRef(true);
  useEffect(() => { if (firstPick.current) { firstPick.current = false; return; } if (size !== 'wide' && s.ui.rail) ui({ rail: false }); }, [pickKey]);

  return (
    <div class={'app sz-' + size + (st.lefty ? ' lefty' : '') + (reduce ? ' reduce-motion' : '') + (dark ? '' : ' light')} style={vars}>
      <Header {...ctx} pop={pop} size={size} />
      <div class="body">
        {showRail && <Rail {...ctx} />}
        {overlay && <button class="side-scrim" aria-label="Close sidebar" onClick={() => ui({ rail: false, insp: false })} />}
        <main class={'main' + (showRail && size === 'wide' ? '' : ' flat')} aria-label={VIEWS.find((v) => v[0] === view)?.[1]}>
          <div class="view" key={view + (UNIT_VIEWS.includes(view) ? unit?.id : view === 'book' ? s.ui.bookId : view === 'wb' ? s.ui.boardId : '')}>
            {view === 'home' && <HomeView {...ctx} />}
            {view === 'notes' && <NotesView {...ctx} />}
            {view === 'library' && <LibraryView {...ctx} />}
            {view === 'book' && <BookView {...ctx} />}
            {view === 'wb' && <WhiteboardView {...ctx} />}
            {needsUnit && <NoUnit setModal={setModal} />}
            {!needsUnit && view === 'map' && <BoardView {...ctx} />}
            {!needsUnit && view === 'doc' && <PlanView {...ctx} />}
            {!needsUnit && view === 'lesson' && <LessonView {...ctx} />}
            {!needsUnit && view === 'cal' && <PacingView {...ctx} />}
            {!needsUnit && view === 'slides' && <SlidesView {...ctx} />}
          </div>
        </main>
        {showInsp && <Inspector {...ctx} />}
      </div>
      {size === 'compact' && <TabBar view={view} />}
      {pop && <Popover {...ctx} pop={pop} />}
      {modal && <Modals {...ctx} modal={modal} />}
      {present && <Presenter {...ctx} present={present} />}
      {boot !== 'done' && <Splash leaving={boot === 'leaving'} dark={dark} />}
      <ContextHost />
      <Toast />
    </div>
  );
}

function NoUnit({ setModal }) {
  return (
    <div class="empty" style={{ position: 'absolute', inset: 0 }}>
      <Icon d="map" size={32} />
      <span style={{ fontSize: 17, fontWeight: 600, color: 'var(--text)' }}>No units yet</span>
      <span>A unit holds a board, plan, lessons, pacing and slides.</span>
      <button class="btn" onClick={() => setModal({ kind: 'units' })}>Start a unit</button>
    </div>
  );
}

function Header({ s, unit, setModal, setPop, setPresent, pop, size }) {
  const view = s.ui.view, st = s.settings, lefty = st.lefty;
  const claudeOpen = s.ui.insp && s.ui.ins === 'claude';
  const leftToggle = lefty ? () => ui({ insp: !s.ui.insp }) : () => ui({ rail: !s.ui.rail });
  const rightToggle = lefty ? () => ui({ rail: !s.ui.rail }) : () => ui({ insp: !s.ui.insp });
  const [, tick] = useState(0);
  useEffect(() => { const h = setInterval(() => tick((x) => x + 1), 1500); return () => clearInterval(h); }, []);
  const sync = useSync();
  const syncLabel = !sync.account ? 'Account: sign in to sync' : sync.phase === 'idle' ? 'Synced with ' + providerName(sync.account.provider) : sync.phase === 'syncing' ? 'Syncing' : sync.phase === 'error' ? 'Not synced. Tap for details' : 'Sync needs you. Tap to continue';
  const apps = [
    ['account', syncLabel, !sync.account ? 'account' : sync.phase === 'error' || sync.phase === 'signed-out' || sync.phase === 'needs-pass' ? 'cloudOff' : 'sync'],
    ['sync', saveStatus.error ? 'Couldn’t save. Tap for details' : 'Saved on this device. Tap for history', saveStatus.error ? 'cloudOff' : 'cloudOk'],
    ['mail', 'Mail', 'mail'], ['gcal', 'Calendar', 'calCheck'], ['classroom', 'Google Classroom', 'classroom']
  ];
  const railLabel = view === 'notes' ? 'Notebooks' : 'Unit outline';
  const inspOk = view !== 'home' && (view === 'notes' ? st.claudeOn : !!unit);
  const [menu, setMenu] = useState(null);
  const openApp = (id) => id === 'account' ? setModal({ kind: 'settings', tab: 'account' }) : id === 'sync' ? setModal({ kind: 'history' }) : setPop(pop === id ? null : id);
  const appItems = apps.map(([id, label, d]) => [id === 'sync' ? (saveStatus.error ? 'Couldn’t save' : 'Saved. Version history') : id === 'account' ? (sync.account ? syncLabel : 'Account and sync') : label, d, () => openApp(id)]);
  const toggleClaude = () => ui(claudeOpen ? { insp: false } : { insp: true, ins: 'claude', ...(view === 'home' ? { view: 'notes' } : {}) });
  if (size === 'compact') {
    const name = VIEWS.find((v) => v[0] === view)?.[1];
    const more = [
      ...appItems, null,
      ['Share and export', 'share', () => setModal({ kind: 'share' })],
      ['Present', 'play', () => setPresent({ kind: 'board' }), { disabled: !unit }],
      ['Details panel', 'inspector', () => ui({ insp: !s.ui.insp }), { disabled: view === 'home' || (!unit && view !== 'notes') }],
      null,
      ['Standards library', 'book', () => setModal({ kind: 'standards' })]
    ];
    return (
      <header class="header compact">
        <span class="hd-side">
          {view !== 'home' && <button class="ib" aria-label={railLabel} aria-pressed={String(s.ui.rail)} onClick={() => ui({ rail: !s.ui.rail })}><Icon d="sidebar" /></button>}
          <button class="ib" aria-label="Settings" onClick={() => setModal({ kind: 'settings' })}><Icon d="settings" /></button>
        </span>
        <span class="hd-title">{name}</span>
        <span class="hd-side end">
        <button class="ib" aria-label="Search everything" onClick={() => setModal({ kind: 'search' })}><Icon d="search" /></button>
        {st.claudeOn && <button class="ib" aria-label="Ask Claude" aria-pressed={String(claudeOpen)} onClick={toggleClaude}><Icon d="sparkle" /></button>}
        <div style={{ position: 'relative' }}>
          <button class="ib" aria-label="More" aria-haspopup="menu" aria-expanded={String(menu === 'more')} onClick={() => setMenu(menu === 'more' ? null : 'more')}><Icon d="more" /></button>
          {menu === 'more' && <Menu label="More" onClose={() => setMenu(null)} style={{ top: 48, right: 0 }} items={more} />}
        </div>
        </span>
      </header>
    );
  }
  const page = view === 'book' || view === 'wb' ? 'library' : view;
  const bad = saveStatus.error || sync.phase === 'error' || sync.phase === 'signed-out';
  const syncShort = !sync.account ? 'Off' : sync.phase === 'idle' ? 'On' : sync.phase === 'syncing' ? '…' : sync.phase === 'error' || sync.phase === 'signed-out' ? 'Paused' : 'Set up';
  const sections = [
    { id: 'account', name: 'Account', icon: 'account', status: syncShort, tone: bad ? 'bad' : sync.phase === 'idle' ? 'ok' : '', items: [
      ...(sync.account && sync.phase === 'idle' ? [['Sync now', 'sync', () => syncNow()]] : []),
      [sync.account ? 'Account and sync' : 'Sign in to sync', 'account', () => setModal({ kind: 'settings', tab: 'account' })],
      [saveStatus.error ? 'Couldn’t save: details' : 'Version history', saveStatus.error ? 'cloudOff' : 'history', () => setModal({ kind: 'history' })]
    ] },
    { id: 'pages', name: 'Pages', icon: 'pages', items: VIEWS.filter(([id]) => !MAIN.includes(id)).map(([id, name, d]) => [name, d, () => ui({ view: id })]) },
    { id: 'today', name: 'Show on Today', icon: 'cal', items: Object.entries(WIDGETS).map(([id, w]) => {
      const lay = (st.homeV === 5 && st.home) || DEFAULT_HOME;
      const on = lay.some(([i]) => i === id);
      return [w.name, w.icon, () => setS({ homeV: 5, home: on ? lay.filter(([i]) => i !== id) : [...lay, [id, w.sizes[0]]] }), { checked: on, keep: true }];
    }) },
    { id: 'send', name: 'Send and share', icon: 'share', items: [
      ['Mail', 'mail', () => openApp('mail')],
      ['Calendar', 'calCheck', () => openApp('gcal')],
      ['Google Classroom', 'classroom', () => openApp('classroom')],
      ['Share and export', 'share', () => setModal({ kind: 'share' })]
    ] }
  ];
  const quick = [
    ['Search everything (⌘K)', 'search', () => setModal({ kind: 'search' })],
    ...(st.claudeOn ? [['Ask Claude', 'sparkle', toggleClaude]] : []),
    ['Standards library', 'book', () => setModal({ kind: 'standards' })],
    ['Settings (⌘,)', 'settings', () => setModal({ kind: 'settings' })]
  ];
  return (
    <header class="header" style={{ flexDirection: lefty ? 'row-reverse' : 'row' }}>
      <button class="ib glass-cap" aria-label={lefty ? 'Details panel' : railLabel} aria-pressed={String(lefty ? s.ui.insp : s.ui.rail)} disabled={view === 'home'} style={{ opacity: view === 'home' ? 0.35 : 1 }} onClick={leftToggle}><Icon d="sidebar" /></button>
      <LiquidTabs label="Pages" items={VIEWS.map(([id, name, d], i) => [id, name, d, { title: `${name} (⌘${i + 1})` }]).filter(([id]) => MAIN.includes(id) || id === page)} current={page} onPick={(id) => { ui({ view: id }); setPop(null); }} />
      <span style={{ flex: 1 }} />
      <FnMenu label="Menu" sections={sections} quick={quick} badge={bad ? 'bad' : null} align={lefty ? 'left' : 'right'} />
      <button class="present" aria-label={unit ? 'Present the question board' : 'Start a unit to present'} disabled={!unit} style={{ opacity: unit ? 1 : 0.35 }} onClick={() => setPresent({ kind: 'board' })}><Icon d="play" size={18} fill /></button>
      <button class="ib glass-cap" aria-label={lefty ? railLabel : 'Details panel'} aria-pressed={String(lefty ? s.ui.rail : s.ui.insp)} disabled={lefty ? view === 'home' : !inspOk} style={{ opacity: (lefty ? view === 'home' : !inspOk) ? 0.35 : 1 }} onClick={rightToggle}><Icon d="inspector" /></button>
    </header>
  );
}

// Phones get a tab bar, like iPhone apps: the four most used views, and More for the rest.
function TabBar({ view }) {
  const [more, setMore] = useState(false);
  const main = MAIN;
  const rest = VIEWS.filter((v) => !main.includes(v[0]));
  const page = view === 'book' || view === 'wb' ? 'library' : view;
  const extra = rest.find((v) => v[0] === page);
  const items = [...VIEWS.filter((v) => main.includes(v[0])), ...(extra ? [extra] : [])];
  return (
    <nav class="tabbar" aria-label="Pages">
      <LiquidTabs label="Pages" stacked labels="all" size={22} items={items} current={page} onPick={(id) => ui({ view: id })} />
      <div class="tab-more">
        <button aria-haspopup="menu" aria-expanded={String(more)} aria-label="More pages" onClick={() => setMore(!more)}><Icon d="more" size={22} /><span>More</span></button>
        {more && <Menu label="More pages" onClose={() => setMore(false)} style={{ bottom: 64, right: 4, top: 'auto' }} items={rest.map(([id, name, d]) => [name, d, () => ui({ view: id }), { checked: view === id }])} />}
      </div>
    </nav>
  );
}

// The Greenbound pen mark and name, in paper on the sidebar colour.
const Lockup = () => <div class="brand-lockup"><img src="./brand/greenbound-mark-paper.svg" alt="" />Greenbound</div>;

function RailFoot({ s, setModal }) {
  const name = s.settings.name || 'Me';
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div class="foot">
      <span class="avatar" aria-hidden="true">{initials}</span>
      <span style={{ flex: 1, fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name}</span>
      <button class="ib" aria-label="Standards library" onClick={() => setModal({ kind: 'standards' })}><Icon d="book" /></button>
    </div>
  );
}

function Rail({ s, unit, setModal }) {
  if (s.ui.view === 'notes') return <aside class="rail" aria-label="Notebooks"><Lockup /><NotesRail s={s} /><RailFoot s={s} setModal={setModal} /></aside>;
  if (!unit) return (
    <aside class="rail" aria-label="Unit outline"><Lockup />
      <div style={{ flex: 1, padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span style={{ fontWeight: 600 }}>No units yet</span>
        <span style={{ fontSize: 13, color: 'rgba(244,241,234,.84)', lineHeight: 1.45 }}>Start one to plan with the whiteboard, UbD plan, lessons and pacing.</span>
        <button class="btn sm" style={{ alignSelf: 'flex-start', background: '#F4F1EA', color: 'var(--cover)' }} onClick={() => setModal({ kind: 'units' })}>Start a unit</button>
      </div>
      <RailFoot s={s} setModal={setModal} />
    </aside>
  );
  const sel = s.ui.sel;
  const pick = (code, view) => ui(view ? { sel: code, view } : { sel: code, insp: true, ins: 'details' });
  return (
    <aside class="rail" aria-label="Unit outline"><Lockup />
      <button class="unit" onClick={() => setModal({ kind: 'units' })} aria-label={`Unit ${unit.num}, ${unit.title}. Switch units`}>
        <span class="num">{unit.num}</span>
        <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', fontWeight: 600 }}>{unit.title}</span><span class="sub">{unit.course}</span></span>
        <Icon d="chevDown" size={16} />
      </button>
      <nav>
        {[1, 2, 3].map((n) => (
          <button key={n} class="row" style={{ fontWeight: 600 }} onClick={() => ui({ view: 'doc' })}><span class="code">{n}</span>{STAGES[n]}</button>
        ))}
        {lessonItems(unit).map((it) => (
          <button key={it.id} class="row sub" aria-current={sel === it.code ? 'page' : 'false'} onClick={() => pick(it.code, s.ui.view === 'lesson' || s.ui.view === 'slides' ? s.ui.view : null)}>
            <span class="code">{it.code}</span><span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.title}</span>
          </button>
        ))}
      </nav>
      <RailFoot s={s} setModal={setModal} />
    </aside>
  );
}

function Inspector(props) {
  const { s } = props;
  const tab = s.ui.ins;
  // In Notes the panel is only Claude: card details and sources belong to units.
  if (s.ui.view === 'notes') return (
    <aside class="insp" aria-label="Claude">
      <div class="insp-head"><h2 class="h2"><Icon d="sparkle" size={18} />Claude</h2><button class="ib" aria-label="Close" onClick={() => ui({ insp: false })}><Icon d="x" size={16} /></button></div>
      <ClaudePanel {...props} />
    </aside>
  );
  return (
    <aside class="insp" aria-label="Details panel">
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <div class="seg" role="tablist" aria-label="Panel" style={{ flex: 1 }}>
          <button role="tab" aria-label="Details" title="Details" aria-selected={String(tab === 'details')} onClick={() => ui({ ins: 'details' })}><Icon d="inspector" size={18} /></button>
          <button role="tab" aria-label="Sources" title="Sources" aria-selected={String(tab === 'sources')} onClick={() => ui({ ins: 'sources' })}><Icon d="link" size={18} /></button>
          {s.settings.claudeOn && <button role="tab" aria-label="Claude" title="Claude" aria-selected={String(tab === 'claude')} onClick={() => ui({ ins: 'claude' })}><Icon d="sparkle" size={18} /></button>}
        </div>
        <button class="ib" aria-label="Close details panel" onClick={() => ui({ insp: false })}><Icon d="x" size={16} /></button>
      </div>
      {tab === 'details' && (props.unit ? <Details {...props} /> : <p class="muted" style={{ fontSize: 14 }}>Details are for unit cards and lessons.</p>)}
      {tab === 'sources' && (props.unit ? <Sources {...props} /> : <p class="muted" style={{ fontSize: 14 }}>Start a unit to collect sources.</p>)}
      {tab === 'claude' && s.settings.claudeOn && <ClaudePanel {...props} />}
    </aside>
  );
}

function Details({ s, unit, t, setModal }) {
  const it = unit.items.find((i) => i.code === s.ui.sel || i.id === s.ui.sel);
  if (!it) return <p class="muted" style={{ fontSize: 14, lineHeight: 1.5 }}>Select a card or lesson to see its details.</p>;
  const set = (k) => (v) => updUnit((u) => { u.items.find((i) => i.id === it.id)[k] = v; }, { undoable: true });
  const kind = kindOf(it.code) + (s.settings.ubd ? ` (${it.code})` : '');
  const dims = [['std', 'Standard', 'var(--text)'], ['sep', 'Practice', t.B], ['dci', 'Core idea', t.O], ['ccc', 'Crosscutting concept', t.G]];
  const remove = () => {
    updUnit((u) => { u.items = u.items.filter((i) => i.id !== it.id); u.links = u.links.filter(([a, b]) => a !== it.id && b !== it.id); delete u.lessons[it.code]; }, { undoable: true });
    ui({ sel: null }); toast('Card deleted', { label: 'Undo', run: undo });
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <textarea class="field" rows={2} aria-label="Title" value={it.title} onBlur={(e) => e.currentTarget.value !== it.title && set('title')(e.currentTarget.value)} style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', resize: 'none', lineHeight: 1.2 }} />
        <span class="muted" style={{ fontSize: 13 }}>{STAGES[it.stage]}, {kind}</span>
      </div>
      {it.stage === 3 && unit.lessons[it.code] && <>
        <label class="days-row">Days<input type="number" min="1" max="10" value={unit.lessons[it.code].days} aria-label="Class days for this lesson" onChange={(e) => updUnit((u) => { u.lessons[it.code].days = Math.max(1, +e.currentTarget.value || 1); }, { undoable: true })} /></label>
        <AgendaEditor unit={unit} code={it.code} period={s.settings.period || 50} compact />
        <button class="btn ghost" onClick={() => ui({ view: 'lesson', sel: it.code })}>Materials, safety and notes<Icon d="arrowRight" size={16} /></button>
      </>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 16, borderTop: '1px solid var(--rule)' }}>
        <div style={{ display: 'flex', alignItems: 'center' }}><span class="label" style={{ flex: 1 }}>Standards</span><button class="ib sm" aria-label="Add from the standards library" style={{ background: 'var(--card)' }} onClick={() => setModal({ kind: 'standards', target: it.id })}><Icon d="plus" size={14} /></button></div>
        {dims.map(([k, label, c]) => (
          <div key={k} style={{ display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 14 }}>
            <span class="dot" style={{ background: c, margin: '15px 0 0', flex: 'none' }} aria-hidden="true" />
            <StdPicker key={it.id + k} kind={k} value={it[k]} onChange={set(k)} ph={'Choose a ' + label.toLowerCase()} label={label} />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 16, borderTop: '1px solid var(--rule)' }}>
        <span class="label">Alignment</span>
        <textarea class="field" rows={2} value={it.align} placeholder="What this card supports or proves" onBlur={(e) => set('align')(e.currentTarget.value)} style={{ fontSize: 14, lineHeight: 1.5, resize: 'none', color: 'var(--soft)' }} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, paddingTop: 16, borderTop: '1px solid var(--rule)' }}>
        <span class="label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon d="pencil" size={14} />Margin note</span>
        <textarea class="field" rows={2} value={it.note} placeholder="A note to yourself" onBlur={(e) => set('note')(e.currentTarget.value)} style={{ fontSize: 14, lineHeight: 1.5, resize: 'none', fontStyle: 'italic', color: 'var(--ink)' }} />
      </div>
      <button class="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={remove}>Delete card</button>
    </div>
  );
}

function Sources({ unit }) {
  const [title, setTitle] = useState(''); const [url, setUrl] = useState('');
  const list = unit.sources || [];
  const add = () => {
    if (!url.trim()) return;
    const u = /^https?:\/\//.test(url) ? url.trim() : 'https://' + url.trim();
    updUnit((x) => { (x.sources ||= []).push({ id: uid(), title: title.trim() || u.replace(/^https?:\/\//, ''), url: u }); }, { undoable: true });
    setTitle(''); setUrl('');
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Papers, simulations and videos for this unit.</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <input class="input" placeholder="Title (optional)" aria-label="Source title" value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
        <div style={{ display: 'flex', gap: 8 }}>
          <input class="input" placeholder="Link" aria-label="Source link" type="url" value={url} onInput={(e) => setUrl(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && add()} />
          <button class="ib" style={{ background: 'var(--text)', color: 'var(--bg)' }} aria-label="Add source" onClick={add}><Icon d="plus" size={16} /></button>
        </div>
      </div>
      <div class="rows">
        {list.length === 0 && <p class="muted" style={{ fontSize: 13, padding: '12px 0' }}>No sources yet.</p>}
        {list.map((r) => (
          <div class="rowline" key={r.id}>
            <a class="grow" href={r.url} target="_blank" rel="noopener" style={{ color: 'var(--text)', textDecoration: 'none' }}><span style={{ fontWeight: 600, lineHeight: 1.35 }}>{r.title}</span><span class="note" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.url.replace(/^https?:\/\//, '')}</span></a>
            <button class="ib sm" aria-label={'Remove ' + r.title} onClick={() => updUnit((x) => { x.sources = x.sources.filter((y) => y.id !== r.id); }, { undoable: true })}><Icon d="x" size={14} /></button>
          </div>
        ))}
      </div>
    </div>
  );
}

function ClaudePanel({ s, unit, setModal }) {
  const ctx = contextFor(s, unit);
  const [ask, setAsk] = useState(null); // { q, status, a, err }
  const [q, setQ] = useState('');
  const ctrl = useRef(null);
  useEffect(() => () => ctrl.current?.abort(), []);
  useEffect(() => { setAsk(null); }, [ctx.label]);
  const url = s.settings.claudeUrl;
  const run = async (prompt) => {
    ctrl.current?.abort(); ctrl.current = new AbortController();
    setAsk({ q: prompt, status: 'working' });
    try { const a = await askClaude(url, ctx, prompt, ctrl.current.signal); setAsk({ q: prompt, status: 'done', a }); }
    catch (e) { if (e.name !== 'AbortError') setAsk({ q: prompt, status: 'error', err: e.message }); }
  };
  const working = { lesson: `Reading lesson ${ctx.code?.slice(1)} and its standards…`, note: 'Reading your note…', unit: 'Reading the unit plan…' }[ctx.kind];
  const addLabel = { lesson: `Add to lesson ${ctx.code?.slice(1)}`, note: 'Add to note', unit: 'Save as a note' }[ctx.kind];
  const add = () => {
    const html = '<p><b>Claude draft:</b> ' + esc(ask.q) + '</p>' + ask.a.split(/\n+/).map((l) => `<p>${esc(l)}</p>`).join('');
    if (ctx.kind === 'lesson') updUnit((u) => { u.lessons[ctx.code].notes = (u.lessons[ctx.code].notes || '') + html; }, { undoable: true });
    else if (ctx.kind === 'note') update((x) => { const n = x.notes.find((n) => n.id === ctx.id); if (n) n.html += html; }, { undoable: true });
    else update((x) => { const t = new Date().toISOString(); x.notes.unshift({ id: uid(), title: ask.q, html, notebook: x.notebooks[0].id, pinned: false, locked: null, created: t, updated: t }); }, { undoable: true });
    toast({ lesson: 'Added to the lesson’s notes', note: 'Added to this note', unit: 'Saved to Notes' }[ctx.kind], { label: 'Undo', run: undo });
    setAsk(null);
  };
  if (!url) return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 8 }}>
      <span style={{ fontWeight: 600 }}>Connect Claude</span>
      <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Claude needs your Greenbound server, which keeps the API key off this device. Add its address once in Settings.</p>
      <button class="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setModal({ kind: 'settings', tab: 'claude' })}>Open Claude settings</button>
    </div>
  );
  if (ctx.kind === 'none') return <p class="muted" style={{ fontSize: 14, lineHeight: 1.5, paddingTop: 8 }}>Open a note, lesson or plan to ask about it.</p>;
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: 12, borderRadius: 12, background: 'var(--card)' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}>Claude can see</span>
        <span style={{ fontSize: 14, fontWeight: 500 }}>{ctx.label}</span>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>Only when you ask. Never student names or grades.</span>
      </div>
      {!ask && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span class="label">Try asking</span>
          {SUGGEST[ctx.kind].map((p) => <button key={p} onClick={() => run(p)} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 44, padding: '8px 12px', border: '1px solid var(--rule)', borderRadius: 12, background: 'transparent', textAlign: 'left', fontSize: 14 }}><Icon d="sparkle" size={14} /><span style={{ flex: 1 }}>{p}</span></button>)}
        </div>
      )}
      {ask && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, overflow: 'auto' }}>
          <span style={{ alignSelf: 'flex-end', maxWidth: '85%', padding: '10px 14px', borderRadius: '16px 16px 4px 16px', background: 'var(--text)', color: 'var(--bg)', fontSize: 14 }}>{ask.q}</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 14, borderRadius: 12, border: '1px solid var(--rule)', background: 'var(--panel)' }} aria-live="polite">
            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: 'var(--muted)' }}><Icon d="sparkle" size={14} />{ask.status === 'done' ? 'Claude draft' : 'Claude'}</span>
            {ask.status === 'working' && <span style={{ fontSize: 14, color: 'var(--soft)' }}>{working}</span>}
            {ask.status === 'error' && <>
              <span style={{ fontSize: 14, lineHeight: 1.5 }}>Claude couldn’t answer. {ask.err === 'Failed to fetch' ? 'Check your internet connection or the server address in Settings.' : ask.err}</span>
              <div style={{ display: 'flex', gap: 6 }}><button class="btn sm" onClick={() => run(ask.q)}>Try again</button><button class="btn sm ghost" onClick={() => setAsk(null)}>Back</button></div>
            </>}
            {ask.status === 'done' && <>
              <div style={{ fontSize: 14, lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>{ask.a}</div>
              <span style={{ fontSize: 12, color: 'var(--muted)', lineHeight: 1.4 }}>Check before you use it. Claude can make mistakes.</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <button class="btn sm" onClick={add}>{addLabel}</button>
                <button class="ib sm" style={{ border: '1px solid var(--rule)' }} aria-label="Try again" onClick={() => run(ask.q)}><Icon d="retry" size={14} /></button>
                <button class="btn sm ghost" onClick={() => setAsk(null)}>Discard</button>
              </div>
            </>}
          </div>
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); if (q.trim()) { run(q.trim()); setQ(''); } }} style={{ marginTop: 'auto', display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, padding: '4px 4px 4px 16px', borderRadius: 14, background: 'var(--card)' }}>
        <input aria-label="Ask Claude" placeholder={ctx.kind === 'note' ? 'Ask about this note' : ctx.kind === 'lesson' ? 'Ask about this lesson' : 'Ask about this unit'} value={q} onInput={(e) => setQ(e.currentTarget.value)} style={{ flex: 1, minWidth: 0, border: 'none', background: 'transparent', outline: 'none', fontSize: 14 }} />
        <button class="ib sm" type="submit" aria-label="Send" style={{ background: 'var(--text)', color: 'var(--bg)' }}><Icon d="send" size={16} /></button>
      </form>
    </div>
  );
}
const esc = (x) => x.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

function Popover({ s, unit, pop, setPop, setModal }) {
  const lefty = s.settings.lefty;
  const close = () => setPop(null);
  useEffect(() => { const k = (e) => e.key === 'Escape' && close(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const code = unit ? (/^L\d+$/.test(s.ui.sel) ? s.ui.sel : lessonItems(unit)[0]?.code) : null;
  const it = unit && unit.items.find((i) => i.code === code);
  const to = '';
  let title, sub, icon, rows = [], btn, act, note;
  if (pop === 'mail') {
    title = 'Mail'; icon = 'mail'; sub = to ? 'To ' + to : 'Opens your Mail app';
    rows = [
      ...(it ? [[code, `Email lesson ${code?.slice(1)}`, 'The lesson plan as text', () => mailto(to, `${unit.course}: ${it?.title}`, lessonText(unit, code))],
      ['Unit', 'Email the unit overview', 'Goals, evidence and lessons', () => mailto(to, `${unit.course}: Unit ${unit.num}, ${unit.title}`, unitText(unit))]] : []),
      ...(s.notes.some((n) => !n.locked) ? [['Note', 'Email the open note', (s.notes.find((n) => n.id === s.ui.noteId) || s.notes[0]).title || 'Your latest note', () => { const n = s.notes.find((x) => x.id === s.ui.noteId && !x.locked) || s.notes.find((x) => !x.locked); mailto(to, n.title, textOf(n.html)); }]] : [])
    ];
    btn = 'New email'; act = () => mailto(to, '', '');
  } else if (pop === 'gcal') {
    title = 'Calendar'; icon = 'calCheck'; sub = unit ? 'Next school days in this unit' : 'No units yet';
    const days = !unit ? [] : schedule(unit).days.filter((d) => d.slot && !d.off).slice(0, 4);
    rows = days.map((d) => [short(d.date).slice(0, 3), d.slot.title, short(d.date).slice(4) + ', add to Google Calendar', () => window.open(gcalLink(unit, d), '_blank')]);
    rows.push(['', 'Import a calendar', s.calendars.length ? `${s.calendars.length} imported` : 'An .ics file from Google, Outlook or Apple', () => { close(); setModal({ kind: 'calendars' }); }]);
    btn = unit ? 'Export all lesson days' : 'Start a unit'; act = unit ? () => download(`${unit.title} lessons.ics`, icsFor(unit), 'text/calendar') : () => { close(); setModal({ kind: 'units' }); };
    note = null;
  } else {
    title = 'Google Classroom'; icon = 'classroom'; sub = 'Coming in a later build';
    note = 'Posting slides and the question board to a class needs Google sign-in, which comes with Drive in the next build. For now, Share › This lesson makes a PDF you can upload.';
    btn = 'Open Share'; act = () => { close(); setModal({ kind: 'share' }); };
  }
  return (
    <>
      <div style={{ position: 'absolute', inset: 0, zIndex: 29 }} onClick={close} aria-hidden="true" />
      <div class="popover" role="dialog" aria-label={title} style={lefty ? { left: 16 } : { right: 72 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--card)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon d={icon} /></span>
          <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}><span style={{ fontWeight: 600 }}>{title}</span><span class="muted" style={{ fontSize: 13 }}>{sub}</span></span>
          <button class="ib sm" style={{ background: 'var(--card)' }} aria-label="Close" onClick={close}><Icon d="x" size={14} /></button>
        </div>
        {rows.length > 0 && <div class="plist">{rows.map(([tag, a, b, go], i) => (
          <button key={i} onClick={() => { go(); }}>
            <span class="mono muted" style={{ fontSize: 12, minWidth: 30 }}>{tag}</span>
            <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}><span style={{ fontSize: 14, fontWeight: 500 }}>{a}</span><span class="muted" style={{ fontSize: 12 }}>{b}</span></span>
            <Icon d="chevRight" size={14} />
          </button>))}</div>}
        {note && <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>{note}</p>}
        <button class="btn" onClick={act}>{btn}</button>
      </div>
    </>
  );
}

const textOf = (h) => { const d = inert(h); d.querySelectorAll('p,li').forEach((b) => b.append('\n')); return d.textContent.trim(); };
export function unitText(unit) {
  const P = unit.plan, T = (h) => textOf(h || '');
  return [`Unit ${unit.num}: ${unit.title} (${unit.course})`, '', 'Desired results', `Goal: ${T(P.goal)}`, `Transfer goal: ${T(P.transfer)}`, `Understanding: ${T(P.understanding)}`, `Driving question: ${T(P.question)}`, `Knowledge: ${T(P.knowledge)}`, `Skills: ${T(P.skills)}`, '', 'Evidence', `Grading criteria: ${T(P.criteria)}`, `Performance task: ${T(P.task)}`, `Other evidence: ${T(P.other)}`, '', 'Learning plan', ...lessonItems(unit).map((i) => `${i.code}, ${i.title} (${datesFor(unit, i.code).map(short).join(' + ') || 'not scheduled'})`)].join('\n');
}
