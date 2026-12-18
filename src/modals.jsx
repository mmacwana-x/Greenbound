import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ui, update, updUnit, settings as setS, getVersions, restoreVersion, replaceAll, undo, saveStatus } from './store.js';
import { Dialog, Icon, Switch, Field, toast } from './ui.jsx';
import { PALETTES } from './theme.js';
import { uid, kindOf, STAGES } from './sample.js';
import { text, download, icsFor, mailto, lessonText, lessonItems } from './util.js';
import { unitText, FONTS } from './shell.jsx';

export function Modals(props) {
  const { modal, setModal } = props;
  const close = () => setModal(null);
  const p = { ...props, close };
  if (modal.kind === 'settings') return <Settings {...p} />;
  if (modal.kind === 'search') return <Search {...p} />;
  if (modal.kind === 'share') return <Share {...p} />;
  if (modal.kind === 'standards') return <Standards {...p} />;
  if (modal.kind === 'history') return <History {...p} />;
  if (modal.kind === 'units') return <Units {...p} />;
  return null;
}

/* ---------- Settings ---------- */
const TABS = [['appearance', 'Appearance', 'appearance'], ['color', 'Color', 'palette'], ['fonts', 'Fonts', 'textformat'], ['access', 'Accessibility', 'access'], ['frameworks', 'Frameworks', 'book'], ['connect', 'Connections', 'plug'], ['account', 'Account', 'person'], ['claude', 'Claude', 'sparkle']];
const Row = ({ name, note, children }) => (
  <div class="rowline" style={{ minHeight: 68 }}>
    <span class="grow"><span style={{ fontWeight: 600 }}>{name}</span>{note && <span class="note">{note}</span>}</span>{children}
  </div>
);

function Settings({ s, modal, close }) {
  const [tab, setTab] = useState(modal.tab || 'appearance');
  const st = s.settings;
  return (
    <Dialog title="Settings" onClose={close} width={820} wide>
      <div style={{ display: 'flex', height: 600, maxHeight: '100%' }}>
        <div role="tablist" aria-label="Settings" aria-orientation="vertical" style={{ width: 210, flex: 'none', background: 'var(--chrome)', padding: '20px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
          <h2 style={{ fontSize: 22, fontWeight: 600, padding: '0 8px 12px' }}>Settings</h2>
          {TABS.map(([id, name, d]) => (
            <button key={id} role="tab" aria-selected={String(tab === id)} onClick={() => setTab(id)} style={{ minHeight: 44, display: 'flex', alignItems: 'center', gap: 10, padding: '0 10px', border: 'none', borderRadius: 10, background: tab === id ? 'var(--hover)' : 'transparent', color: tab === id ? 'var(--text)' : 'var(--soft)', fontWeight: tab === id ? 600 : 500, textAlign: 'left', fontSize: 14 }}><Icon d={d} size={18} />{name}</button>
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          <div class="dh"><h2>{TABS.find((x) => x[0] === tab)[1]}</h2><button class="ib" style={{ background: 'var(--card)' }} aria-label="Close settings" onClick={close}><Icon d="x" size={16} /></button></div>
          <div class="db" style={{ flex: 1 }}>
            {tab === 'appearance' && <>
              <div class="seg" role="radiogroup" aria-label="Appearance">
                {[['system', 'Match iPad'], ['light', 'Light'], ['dark', 'Dark']].map(([k, n]) => <button key={k} role="radio" aria-checked={String(st.theme === k)} onClick={() => setS({ theme: k })}>{n}</button>)}
              </div>
              <p class="muted" style={{ fontSize: 13 }}>Match iPad follows Light and Dark in your iPad’s Display settings.</p>
              <Row name="Class period" note="Used for the agenda total in every lesson.">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}><input type="number" min="20" max="120" value={st.period} aria-label="Minutes per class period" onChange={(e) => setS({ period: +e.currentTarget.value || 50 })} style={{ width: 64, border: '1px solid var(--rule)', borderRadius: 10, background: 'transparent', padding: '8px' }} />min</label>
              </Row>
            </>}
            {tab === 'color' && <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }} role="radiogroup" aria-label="Color palette">
                {Object.entries(PALETTES).map(([k, P]) => (
                  <button key={k} role="radio" aria-checked={String(st.palette === k)} onClick={() => setS({ palette: k })} style={{ padding: 14, borderRadius: 12, border: `2px solid ${st.palette === k ? 'var(--text)' : 'var(--rule)'}`, background: 'var(--card)', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <span style={{ display: 'flex', gap: 4 }} aria-hidden="true">{P.sw.map((c) => <span key={c} style={{ width: 16, height: 16, borderRadius: '50%', background: c }} />)}</span>
                    <span style={{ fontWeight: 600 }}>{P.name}</span><span class="muted" style={{ fontSize: 12, lineHeight: 1.4 }}>{P.best}</span>
                  </button>
                ))}
              </div>
              <div class="meta" style={{ gap: 14 }}>
                {[['Driving question', 'var(--acc)'], ['Practices', 'var(--B)'], ['Core ideas', 'var(--O)'], ['Crosscutting concepts', 'var(--G)'], ['Performance task', 'var(--acc2)']].map(([n, c]) => <span key={n} style={{ color: 'var(--text)' }}><span class="dot" style={{ background: c }} />{n}</span>)}
              </div>
              <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>The palette also colors the sidebar. Colors adjust to stay readable in light and dark, and every color has a text label too.</p>
            </>}
            {tab === 'fonts' && <>
              <Row name="App font" note="Menus, buttons and labels.">
                <div class="seg" role="radiogroup" aria-label="App font">{[['inter', 'Inter Tight'], ['atkinson', 'Atkinson']].map(([k, n]) => <button key={k} role="radio" aria-checked={String(st.uiFont === k)} onClick={() => setS({ uiFont: k })} style={{ fontFamily: FONTS[k] }}>{n}</button>)}</div>
              </Row>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span style={{ fontWeight: 600 }}>Document font</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }} role="radiogroup" aria-label="Document font">
                  {[['inter', 'Inter Tight'], ['serif', 'New York'], ['atkinson', 'Atkinson Hyperlegible'], ['mono', 'Monospace']].map(([k, n]) => (
                    <button key={k} role="radio" aria-checked={String(st.docFont === k)} onClick={() => setS({ docFont: k })} style={{ padding: 14, borderRadius: 12, border: `2px solid ${st.docFont === k ? 'var(--text)' : 'var(--rule)'}`, background: 'var(--card)', textAlign: 'left', fontFamily: FONTS[k] }}><span style={{ display: 'block', fontSize: 22 }}>Aa</span><span style={{ fontSize: 13 }}>{n}</span></button>
                  ))}
                </div>
              </div>
            </>}
            {tab === 'access' && <div class="rows">
              <Row name="Text size" note="Scales notes, the plan, lessons and pacing.">
                <div class="seg" role="radiogroup" aria-label="Text size">{['Default', 'Large', 'Larger', 'Largest'].map((n, i) => <button key={n} role="radio" aria-label={n + ' text'} aria-checked={String((st.scale || 0) === i)} onClick={() => setS({ scale: i })} style={{ fontSize: 12 + i * 2, minWidth: 40 }}>A</button>)}</div>
              </Row>
              <Row name="Increase contrast" note="Darker secondary text and stronger lines and dividers."><Switch on={st.hc} onChange={(v) => setS({ hc: v })} label="Increase contrast" /></Row>
              <Row name="Left-handed layout" note="Moves the unit outline to the right and the details panel and zoom to the left, away from your writing hand."><Switch on={st.lefty} onChange={(v) => setS({ lefty: v })} label="Left-handed layout" /></Row>
              <Row name="Reduce motion" note="Stops transitions and straightens tilted sticky notes."><Switch on={st.motion} onChange={(v) => setS({ motion: v })} label="Reduce motion" /></Row>
              <Row name="Readable font everywhere" note="Uses Atkinson Hyperlegible for the whole app."><Switch on={st.uiFont === 'atkinson'} onChange={(v) => setS({ uiFont: v ? 'atkinson' : 'inter' })} label="Readable font everywhere" /></Row>
              <p class="muted" style={{ fontSize: 13, lineHeight: 1.45, padding: '14px 0', borderBottom: 'none' }}>Always on: VoiceOver reads every button, Scribble and a keyboard work in every text field, and buttons are big enough to tap easily.</p>
            </div>}
            {tab === 'frameworks' && <>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 16px', borderRadius: 12, background: 'var(--card)' }}>
                <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontWeight: 600 }}>Backward design (UbD) labels</span><span class="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>Show stage codes like Q1 and PT on map cards. The UbD plan stays either way.</span></span>
                <Switch on={st.ubd} onChange={(v) => setS({ ubd: v })} label="Backward design labels" />
              </div>
              <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Turn on the standards your courses use. NGSS and PA STEELS have a built-in library; for the others, type codes in a card’s details for now.</p>
              <div class="rows">
                {[['ngss', 'NGSS (Next Generation Science Standards)', 'Practices · Core ideas · Crosscutting concepts'], ['steels', 'PA STEELS (Pennsylvania science)', 'The same three parts, with Pennsylvania codes'], ['math', 'Common Core Math', 'Mathematical practices · Content standards'], ['ela', 'Common Core ELA and Literacy', 'Reading · Writing · Speaking and listening'], ['c3', 'C3 Social Studies', 'Inquiry · Discipline concepts · Evidence'], ['iste', 'ISTE Students (technology)', 'Seven standards for how students use technology']].map(([k, n, note]) => (
                  <Row key={k} name={n} note={note}><Switch on={!!st.fw[k]} onChange={(v) => setS({ fw: { ...st.fw, [k]: v } })} label={n} /></Row>
                ))}
              </div>
            </>}
            {tab === 'connect' && <>
              <div class="rows">
                <Row name="Mail" note="Works now. Lessons, units and notes open as a new email in your Mail app."><span class="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}><Icon d="check" size={14} />Ready</span></Row>
                <div style={{ padding: '12px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label class="label" for="mentor">Mentor’s email</label>
                  <input id="mentor" class="input" type="email" placeholder="name@school.org" defaultValue={st.mentorEmail} onBlur={(e) => setS({ mentorEmail: e.currentTarget.value.trim() })} />
                </div>
                <Row name="Calendar" note="Works now. Add every lesson day to Apple, Google or Outlook Calendar with one calendar file, or one day at a time to Google Calendar."><span class="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}><Icon d="check" size={14} />Ready</span></Row>
                <Row name="iCloud Drive and Files" note="Works now. Save a unit backup from Share, then pick iCloud Drive in the share sheet."><span class="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}><Icon d="check" size={14} />Ready</span></Row>
                <Row name="Google Drive and OneDrive" note="Automatic sync is next. It needs Google and Microsoft sign-in, which we’ll set up together."><span class="muted" style={{ fontSize: 13 }}>Next build</span></Row>
                <Row name="Google Classroom, Canvas, Schoology" note="Posting materials to a class comes after Drive sign-in."><span class="muted" style={{ fontSize: 13 }}>Later</span></Row>
                <Row name="Zotero" note="Bringing saved citations into Sources."><span class="muted" style={{ fontSize: 13 }}>Later</span></Row>
              </div>
              <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Greenbound only sends what you choose to send. Nothing leaves this iPad on its own.</p>
            </>}
            {tab === 'account' && <div class="rows">
              <div style={{ padding: '12px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label class="label" for="nm">Your name</label>
                <input id="nm" class="input" placeholder="Shown in the sidebar" defaultValue={st.name} onBlur={(e) => setS({ name: e.currentTarget.value.trim() })} />
              </div>
              <Row name="Where your work lives" note="Everything saves on this iPad, even offline. Back up from Share › Unit backup until Drive sync arrives." />
              <Row name="Storage" note={persistNote()} />
            </div>}
            {tab === 'claude' && <ClaudeSettings st={st} />}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
let persisted = null;
navigator.storage?.persisted?.().then((v) => { persisted = v; });
const persistNote = () => persisted ? 'Protected: iPadOS won’t clear Greenbound’s storage to free space.' : 'Add Greenbound to your Home Screen so iPadOS keeps its storage.';

function ClaudeSettings({ st }) {
  const [state, setState] = useState(null);
  const test = async () => {
    setState('Testing…');
    try { const r = await fetch(st.claudeUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ system: 'Reply with the single word: ready', messages: [{ role: 'user', content: 'ping' }] }) }); setState(r.ok ? 'Connected. Claude is ready.' : `The server answered ${r.status}. Check the key and allowed address.`); }
    catch { setState('Couldn’t reach that address. Check the URL and your connection.'); }
  };
  return <>
    <div class="rows">
      <Row name="Claude assistant" note="Drafts, alignment checks and summaries, only when you ask."><Switch on={st.claudeOn} onChange={(v) => setS({ claudeOn: v })} label="Claude assistant" /></Row>
      <div style={{ padding: '14px 0', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <label class="label" for="curl">Your Claude server</label>
        <div style={{ display: 'flex', gap: 8 }}>
          <input id="curl" class="input" type="url" placeholder="https://greenbound-claude.you.workers.dev" defaultValue={st.claudeUrl} onBlur={(e) => setS({ claudeUrl: e.currentTarget.value.trim() })} />
          <button class="btn ghost" disabled={!st.claudeUrl} onClick={test}>Test</button>
        </div>
        <span class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>{state || 'The server holds your API key so it never sits on this iPad. Setup steps are in server/claude-worker.js.'}</span>
      </div>
      {[['What Claude sees', 'Only the unit, lesson or note you have open, and only when you ask.'], ['What Claude never sees', 'Student names, grades, or anything in your mail and calendars.'], ['Your work stays yours', 'Nothing changes until you tap Add, and you can undo it.'], ['Works without it', 'Every part of Greenbound works with Claude turned off.']].map(([a, b]) => <Row key={a} name={a} note={b} />)}
    </div>
  </>;
}

/* ---------- Search ---------- */
function Search({ s, close }) {
  const [q, setQ] = useState('');
  const ref = useRef(); useEffect(() => ref.current?.focus(), []);
  const results = useMemo(() => {
    const needle = q.trim().toLowerCase(); if (!needle) return [];
    const out = [];
    const hit = (str) => (str || '').toLowerCase().includes(needle);
    for (const n of s.notes) if (hit(n.title) || hit(text(n.html))) out.push(['notebook', n.title || 'Untitled note', 'Note · ' + n.tag, () => ui({ view: 'notes', noteId: n.id })]);
    for (const u of s.units) {
      for (const it of u.items) if (hit(it.title) || hit(it.std) || hit(it.note)) out.push([it.stage === 3 ? 'clock' : 'map', it.title, `${u.title} · ${kindOf(it.code)}`, () => ui({ unitId: u.id, sel: it.code, ...(it.stage === 3 ? { view: 'lesson' } : { view: 'map', insp: true, ins: 'details' }) })]);
      for (const [code, L] of Object.entries(u.lessons)) if (L.agenda.some((a) => hit(a.what) || hit(a.name)) || hit(text(L.notes))) out.push(['clock', (u.items.find((i) => i.code === code) || {}).title || code, `${u.title} · inside the lesson`, () => ui({ unitId: u.id, sel: code, view: 'lesson' })]);
      if (Object.values(u.plan).some((v) => hit(text(v)))) out.push(['doc', u.title + ' plan', `Unit ${u.num} · ${u.course}`, () => ui({ unitId: u.id, view: 'doc' })]);
    }
    return out.slice(0, 30);
  }, [q, s]);
  return (
    <div class="scrim" style={{ alignItems: 'flex-start', paddingTop: 96 }} onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="dialog" role="dialog" aria-label="Search" style={{ width: 560 }} onKeyDown={(e) => e.key === 'Escape' && close()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 12px 12px 20px', borderBottom: results.length || q ? '1px solid var(--rule)' : 'none' }}>
          <Icon d="search" size={18} />
          <input ref={ref} value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Search notes, cards, lessons and plans" aria-label="Search" style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: 18, height: 44 }} />
          <button class="ib sm" style={{ background: 'var(--card)' }} aria-label="Close search" onClick={close}><Icon d="x" size={14} /></button>
        </div>
        <div style={{ overflow: 'auto', maxHeight: 420 }}>
          {results.map(([d, a, b, go], i) => (
            <button key={i} onClick={() => { go(); close(); }} style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 14, minHeight: 52, padding: '8px 20px', border: 'none', background: 'transparent', textAlign: 'left' }}>
              <span class="muted"><Icon d={d} size={18} /></span><span style={{ flex: 1 }}>{a}</span><span class="muted" style={{ fontSize: 13 }}>{b}</span>
            </button>
          ))}
          {q && !results.length && <p class="muted" style={{ padding: 20, fontSize: 14 }}>Nothing matches “{q}”.</p>}
        </div>
      </div>
    </div>
  );
}

/* ---------- Share and export ---------- */
function Share({ s, unit, close }) {
  const code = /^L\d+$/.test(s.ui.sel) ? s.ui.sel : lessonItems(unit)[0]?.code;
  const lessonTitle = unit.items.find((i) => i.code === code)?.title;
  const fileRef = useRef();
  const print = (view, sel) => { ui(sel ? { view, sel } : { view }); close(); setTimeout(() => window.print(), 350); };
  const backup = () => download(`${unit.title}.greenbound`, JSON.stringify({ greenbound: 1, exported: new Date().toISOString(), units: s.units, notes: s.notes, settings: { ...s.settings, claudeUrl: '' } }, null, 1), 'application/json');
  const restore = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      if (!data.greenbound || !Array.isArray(data.units)) throw new Error();
      replaceAll(data); close(); toast('Backup restored', { label: 'Undo', run: undo });
    } catch { toast('That file isn’t a Greenbound backup.'); }
  };
  const rows = [
    ['doc', 'Unit plan', 'PDF', 'Opens the print sheet. Choose Save to Files, or share the PDF.', () => print('doc')],
    ['clock', 'This lesson', 'PDF', lessonTitle, () => print('lesson', code)],
    ['calCheck', 'Lesson days', 'Calendar file', 'Adds every lesson day to Apple, Google or Outlook Calendar', () => download(`${unit.title} lessons.ics`, icsFor(unit), 'text/calendar')],
    ['mail', 'Email this lesson', 'Mail', s.settings.mentorEmail ? 'To ' + s.settings.mentorEmail : 'Opens a new email', () => mailto(s.settings.mentorEmail, `${unit.course}: ${lessonTitle}`, lessonText(unit, code))],
    ['mail', 'Email the unit overview', 'Mail', 'Goals, evidence and lesson dates', () => mailto(s.settings.mentorEmail, `${unit.course}: Unit ${unit.num}, ${unit.title}`, unitText(unit))],
    ['download', 'Whole unit backup', '.greenbound file', 'Everything, including notes. Save it to iCloud Drive or Google Drive.', backup]
  ];
  return (
    <Dialog title="Share and export" onClose={close} width={560}>
      <div class="rows">
        {rows.map(([d, a, fmt, note, go]) => (
          <div class="rowline" key={a}>
            <span class="muted"><Icon d={d} size={20} /></span>
            <span class="grow"><span style={{ fontWeight: 600 }}>{a}</span><span class="note">{note}</span></span>
            <button class="btn ghost sm" onClick={go}>{fmt}</button>
          </div>
        ))}
        <div class="rowline">
          <span class="muted"><Icon d="history" size={20} /></span>
          <span class="grow"><span style={{ fontWeight: 600 }}>Restore a backup</span><span class="note">Replaces what’s here. You can undo it right after.</span></span>
          <input ref={fileRef} type="file" accept=".greenbound,application/json" class="sr" onChange={(e) => e.currentTarget.files[0] && restore(e.currentTarget.files[0])} />
          <button class="btn ghost sm" onClick={() => fileRef.current.click()}>Choose file</button>
        </div>
      </div>
      <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Word and PowerPoint export and view-only links come with Drive sync.</p>
    </Dialog>
  );
}

/* ---------- Standards library ---------- */
const LIB = {
  steels: [['3.1.9-12.A', 'Structure and Function: how DNA structure determines the structure of proteins'], ['3.1.9-12.B', 'Structure and Function: the hierarchical organization of systems in multicellular organisms'], ['3.1.9-12.F', 'Matter and Energy in Organisms and Ecosystems']],
  ngss: [['HS-LS1-1', 'DNA structure determines the structure of proteins that carry out essential functions'], ['HS-LS1-2', 'Hierarchical organization of interacting systems in multicellular organisms'], ['HS-LS1-3', 'Feedback mechanisms maintain homeostasis'], ['HS-LS1-4', 'Mitosis and differentiation produce and maintain complex organisms'], ['HS-LS1-5', 'Photosynthesis transforms light energy into stored chemical energy'], ['HS-LS1-6', 'Carbon, hydrogen and oxygen from sugars form amino acids and other large carbon-based molecules'], ['HS-LS1-7', 'Cellular respiration breaks and forms bonds, transferring energy']],
  sep: ['Asking questions and defining problems', 'Developing and using models', 'Planning and carrying out investigations', 'Analyzing and interpreting data', 'Using mathematics and computational thinking', 'Constructing explanations and designing solutions', 'Engaging in argument from evidence', 'Obtaining, evaluating and communicating information'],
  ccc: ['Patterns', 'Cause and effect', 'Scale, proportion and quantity', 'Systems and system models', 'Energy and matter', 'Structure and function', 'Stability and change']
};
function Standards({ s, unit, modal, close }) {
  const [tab, setTab] = useState(s.settings.fw.steels ? 'steels' : 'ngss');
  const [q, setQ] = useState('');
  const target = unit.items.find((i) => i.id === (modal.target || s.ui.sel));
  const apply = (k, v) => {
    if (!target) { toast('Select a card on the map first, then add a standard.'); return; }
    updUnit((u) => { u.items.find((i) => i.id === target.id)[k] = v; }, { undoable: true });
    toast(`Added to “${target.title}”`, { label: 'Undo', run: undo });
  };
  const list = tab === 'sep' || tab === 'ccc' ? LIB[tab].map((x) => [x, '']) : LIB[tab];
  const shown = list.filter(([a, b]) => !q || (a + ' ' + b).toLowerCase().includes(q.toLowerCase()));
  const field = { steels: 'std', ngss: 'std', sep: 'sep', ccc: 'ccc' }[tab];
  const valueOf = (a, b) => tab === 'steels' ? `STEELS ${a} · ${b.split(':')[0]}` : tab === 'ngss' ? `${a} · ${b}` : a;
  return (
    <Dialog title="Standards" onClose={close} width={640}>
      <p class="muted" style={{ fontSize: 13 }}>{target ? <>Adding to <b style={{ color: 'var(--text)' }}>{target.title}</b></> : 'Browse, or select a card on the map to add to it.'}</p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <div class="seg" role="tablist" aria-label="Library">
          {[['steels', 'PA STEELS'], ['ngss', 'NGSS'], ['sep', 'Practices'], ['ccc', 'Crosscutting']].map(([k, n]) => <button key={k} role="tab" aria-selected={String(tab === k)} onClick={() => setTab(k)}>{n}</button>)}
        </div>
        <input class="input" style={{ flex: 1, minWidth: 160 }} type="search" placeholder="Filter" aria-label="Filter standards" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      </div>
      <div class="rows">
        {shown.map(([a, b]) => {
          const v = valueOf(a, b); const on = target && target[field] === v;
          return (
            <div class="rowline" key={a}>
              {b && <span class="mono" style={{ fontSize: 12, width: 90, flex: 'none' }}>{a}</span>}
              <span class="grow" style={{ fontSize: 14, lineHeight: 1.4 }}>{b || a}</span>
              <button class="ib sm" style={{ background: on ? 'transparent' : 'var(--text)', color: on ? 'var(--text)' : 'var(--bg)', border: on ? '1px solid var(--rule)' : 'none' }} aria-label={on ? 'Added' : 'Add ' + a} onClick={() => !on && apply(field, v)}><Icon d={on ? 'check' : 'plus'} size={14} /></button>
            </div>
          );
        })}
      </div>
      <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>STEELS standards from the Pennsylvania Department of Education; check exact wording on the STEELS hub.</p>
    </Dialog>
  );
}

/* ---------- Saving and history ---------- */
function History({ close }) {
  const v = getVersions();
  const when = (t) => new Date(t).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  return (
    <Dialog title="Saving and history" onClose={close} width={520}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, background: 'var(--card)' }}>
        <Icon d={saveStatus.error ? 'cloudOff' : 'cloudOk'} />
        <span style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <span style={{ fontWeight: 600 }}>{saveStatus.error ? 'Couldn’t save' : 'Saved on this iPad'}</span>
          <span class="muted" style={{ fontSize: 13 }}>{saveStatus.error || 'Works offline. Every change saves as you go.'}</span>
        </span>
      </div>
      <span class="label">Earlier versions</span>
      <div class="rows">
        {!v.length && <p class="muted" style={{ fontSize: 13, padding: '12px 0' }}>Versions appear here as you work, about every 10 minutes.</p>}
        {v.map((x, i) => (
          <div class="rowline" key={x.at}>
            <span class="grow"><span style={{ fontWeight: 500 }}>{when(x.at)}</span><span class="note">{x.data.units.length} unit{x.data.units.length > 1 ? 's' : ''} · {x.data.notes.length} notes</span></span>
            <button class="btn ghost sm" onClick={() => { restoreVersion(i); close(); toast('Version restored', { label: 'Undo', run: undo }); }}>Restore</button>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

/* ---------- Units ---------- */
const TEMPLATES = [
  ['storyline', 'Science storyline', 'A phenomenon, a question board and backward design'],
  ['5e', '5E inquiry', 'Engage, explore, explain, elaborate, evaluate'],
  ['design', 'Engineering design', 'Define, develop, test, optimize'],
  ['ubd', 'Backward design, any subject', 'Goals, evidence and lessons, without the science tools']
];
function blankUnit(kind, num, course) {
  const card = (code, stage, x, y, w, title) => ({ id: code, code, stage, x, y, w, title, std: '', sep: '', dci: '', ccc: '', align: '', note: '' });
  const lessonsBy = { storyline: ['Anchor phenomenon', 'Investigate', 'Make sense', 'Apply'], '5e': ['Engage', 'Explore', 'Explain', 'Elaborate', 'Evaluate'], design: ['Define the problem', 'Develop ideas', 'Build and test', 'Optimize'], ubd: ['Lesson 1', 'Lesson 2', 'Lesson 3'] }[kind];
  const items = [card('G1', 1, 0, 56, 196, 'Goal'), card('Q1', 1, 212, 56, 216, kind === 'ubd' ? 'Essential question' : 'Driving question'), card('U1', 1, 444, 56, 196, 'Understanding'), card('PT', 2, 212, 324, 216, 'Performance task')];
  const lessons = {};
  lessonsBy.forEach((t, i) => { const code = 'L' + (i + 1); items.push(card(code, 3, i * 130, 488, 120, t)); lessons[code] = { days: 1, agenda: [], main: 0, materials: [], safety: [], udl: { engagement: '', representation: '', expression: '' }, notes: '' }; });
  const start = new Date(); start.setDate(start.getDate() + ((8 - start.getDay()) % 7 || 7));
  return { id: uid(), num, title: 'New unit', course, start: start.toISOString().slice(0, 10), weeks: 2, noSchool: [], ptDays: 2, items, links: [['G1', 'Q1'], ['Q1', 'U1'], ['Q1', 'PT']], ink: [], stickies: [], sources: [], plan: { goal: '', transfer: '', understanding: '', question: '', knowledge: '', skills: '', criteria: '', task: '', other: '' }, lessons, board: { ideas: [], questions: [], figured: [] } };
}
function Units({ s, unit, close }) {
  const [course, setCourse] = useState(unit.course);
  const make = (kind) => {
    const num = Math.max(0, ...s.units.filter((u) => u.course === course).map((u) => u.num)) + 1;
    const nu = blankUnit(kind, num, course);
    update((x) => { x.units.push(nu); x.ui.unitId = nu.id; x.ui.view = 'doc'; x.ui.sel = 'L1'; }, { undoable: true });
    close(); toast('New unit made', { label: 'Undo', run: undo });
  };
  const dup = (u) => { const c = structuredClone(u); c.id = uid(); c.title = u.title + ' copy'; update((x) => { x.units.push(c); x.ui.unitId = c.id; }, { undoable: true }); toast('Unit duplicated', { label: 'Undo', run: undo }); };
  const del = (u) => { if (s.units.length < 2) return; update((x) => { x.units = x.units.filter((y) => y.id !== u.id); x.ui.unitId = x.units[0].id; }, { undoable: true }); toast('Unit deleted', { label: 'Undo', run: undo }); };
  return (
    <Dialog title="Units" onClose={close} width={640}>
      <div class="rows">
        {s.units.map((u) => (
          <div class="rowline" key={u.id}>
            <button class="grow" style={{ border: 'none', background: 'transparent', textAlign: 'left', padding: '8px 0' }} onClick={() => { ui({ unitId: u.id }); close(); }}>
              <span style={{ fontWeight: 600 }}>{u.num} · {u.title}</span><span class="note">{u.course}{u.id === unit.id ? ' · open now' : ''}</span>
            </button>
            <button class="ib sm" aria-label={'Duplicate ' + u.title} onClick={() => dup(u)}><Icon d="duplicate" size={16} /></button>
            {s.units.length > 1 && <button class="ib sm" aria-label={'Delete ' + u.title} onClick={() => del(u)}><Icon d="x" size={14} /></button>}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span class="label">Start a new unit</span>
        <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>Course <input class="input" value={course} onInput={(e) => setCourse(e.currentTarget.value)} aria-label="Course for the new unit" /></label>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {TEMPLATES.map(([k, n, d]) => <button key={k} onClick={() => make(k)} style={{ padding: 14, borderRadius: 12, border: '1px solid var(--rule)', background: 'var(--card)', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 4 }}><span style={{ fontWeight: 600 }}>{n}</span><span class="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>{d}</span></button>)}
        </div>
      </div>
    </Dialog>
  );
}
