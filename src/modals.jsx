import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { ui, update, updUnit, settings as setS, getVersions, restoreVersion, replaceAll, undo, saveStatus, trash } from './store.js';
import { Dialog, Icon, Switch, Field, toast } from './ui.jsx';
import { exportAll } from './export.js';
import { plain, tagsOf, blankUnit, UNIT_TEMPLATES } from './model.js';
import { PasscodeSheet, makeNote } from './views/notes.jsx';
import * as lock from './lock.js';
import { PALETTES } from './theme.js';
import { uid, kindOf, STAGES } from './model.js';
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
const TABS = [['appearance', 'Appearance', 'appearance'], ['color', 'Color', 'palette'], ['fonts', 'Fonts', 'textformat'], ['access', 'Accessibility', 'access'], ['frameworks', 'Frameworks', 'book'], ['connect', 'Connections', 'plug'], ['privacy', 'Privacy', 'lock'], ['account', 'Account', 'person'], ['claude', 'Claude', 'sparkle']];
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
      <div class="settings-split" style={{ display: 'flex', height: 600, maxHeight: '100%' }}>
        <div class="settings-tabs" role="tablist" aria-label="Settings" aria-orientation="vertical" style={{ width: 210, flex: 'none', background: 'var(--chrome)', padding: '20px 12px', display: 'flex', flexDirection: 'column', gap: 2 }}>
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
                {[['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([k, n]) => <button key={k} role="radio" aria-checked={String(st.theme === k)} onClick={() => setS({ theme: k })}>{n}</button>)}
              </div>
              <p class="muted" style={{ fontSize: 13 }}>Automatic follows Light and Dark in your device’s display settings.</p>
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
              <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Greenbound only sends what you choose to send. Nothing leaves this device on its own.</p>
            </>}
            {tab === 'account' && <div class="rows">
              <div style={{ padding: '12px 0', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label class="label" for="nm">Your name</label>
                <input id="nm" class="input" placeholder="Shown in the sidebar" defaultValue={st.name} onBlur={(e) => setS({ name: e.currentTarget.value.trim() })} />
              </div>
              <Row name="Where your work lives" note="Everything saves on this device, even offline. Back up from Share › Unit backup until Drive sync arrives." />
              <Row name="Storage" note={persistNote()} />
              <Row name="Recently deleted" note="Deleted notes, notebooks and units stay for 30 days."><button class="btn ghost sm" onClick={() => { ui({ view: 'notes', notesFilter: 'trash' }); close(); }}>Open</button></Row>
            </div>}
            {tab === 'privacy' && <PrivacySettings st={st} />}
            {tab === 'claude' && <ClaudeSettings st={st} />}
          </div>
        </div>
      </div>
    </Dialog>
  );
}
let persisted = null;
navigator.storage?.persisted?.().then((v) => { persisted = v; });
const persistNote = () => persisted ? 'Protected: your device won’t clear Greenbound’s storage to free space.' : 'Add Greenbound to your Home Screen so your device keeps its storage.';

function PrivacySettings({ st }) {
  const [sheet, setSheet] = useState(null);
  const [open, setOpen] = useState(lock.isUnlocked());
  useEffect(() => lock.onLockChange(setOpen), []);
  return <>
    <div class="rows">
      <Row name="Notes passcode" note={st.lock ? 'Set. Locked notes are encrypted on this device (AES-256) and need it to open.' : 'Lock any note from its ••• menu. You’ll set a passcode the first time.'}>
        {st.lock ? (open ? <button class="btn ghost sm" onClick={() => lock.lockNow()}>Lock now</button> : <button class="btn ghost sm" onClick={() => setSheet('unlock')}>Unlock</button>) : <button class="btn ghost sm" onClick={() => setSheet('create')}>Set passcode</button>}
      </Row>
      <Row name="Where your data is" note="On this device only. Nothing leaves it unless you email, export, share, or ask Claude." />
      <Row name="Claude" note="Sees only what’s open, only when you ask, and never locked notes." />
      <Row name="Face ID for locked notes" note="Coming with the native app. For now, locked notes use the passcode." />
    </div>
    <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>If you forget the passcode, locked notes can’t be recovered. Greenbound can’t reset it, because the passcode itself is never stored.</p>
    {sheet === 'create' && <PasscodeSheet mode="create" onClose={() => setSheet(null)} onDone={(rec) => { setS({ lock: rec }); setSheet(null); toast('Passcode set'); }} />}
    {sheet === 'unlock' && <PasscodeSheet mode="unlock" record={st.lock} onClose={() => setSheet(null)} onDone={() => setSheet(null)} />}
  </>;
}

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
        <span class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>{state || 'The server holds your API key so it never sits on this device. Setup steps are in server/claude-worker.js.'}</span>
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
    const raw = q.trim().toLowerCase(); if (!raw) return [];
    const tag = raw.startsWith('#') ? raw.slice(1) : null;
    const out = [];
    const hit = (str) => (str || '').toLowerCase().includes(raw);
    const ocr = (html) => ((html || '').match(/f-[a-z0-9]{6,10}/g) || []).map((id) => s.ocr?.[id] || '').join(' ');
    for (const n of s.notes) {
      const book = s.notebooks.find((b) => b.id === n.notebook)?.name || 'Notes';
      if (tag) { if (!n.locked && tagsOf(n.html).some((t) => t.startsWith(tag))) out.push(['tag', n.title || 'Untitled', 'Note · ' + book, () => ui({ view: 'notes', noteId: n.id, notesFilter: 'all' })]); continue; }
      const body = n.locked ? '' : plain(n.html);
      const inPhoto = !n.locked && hit(ocr(n.html));
      if (hit(n.title) || hit(body) || inPhoto) {
        const at = body.toLowerCase().indexOf(raw);
        const snip = at >= 0 ? '…' + body.slice(Math.max(0, at - 30), at + 50).replace(/\n/g, ' ') + '…' : inPhoto ? 'Found in a photo or scan' : book;
        out.push([n.locked ? 'lock' : 'notebook', n.title || 'Untitled', snip, () => ui({ view: 'notes', noteId: n.id, notesFilter: 'all' })]);
      }
    }
    if (!tag) for (const b of s.notebooks) if (hit(b.name)) out.push(['folder', b.name, 'Notebook', () => ui({ view: 'notes', notesFilter: 'nb:' + b.id })]);
    if (!tag) for (const u of s.units) {
      for (const it of u.items) if (hit(it.title) || hit(it.std) || hit(it.note)) out.push([it.stage === 3 ? 'clock' : 'map', it.title, `${u.title} · ${kindOf(it.code)}`, () => ui({ unitId: u.id, sel: it.code, ...(it.stage === 3 ? { view: 'lesson' } : { view: 'map', insp: true, ins: 'details' }) })]);
      for (const [code, L] of Object.entries(u.lessons)) if (L.agenda.some((a) => hit(a.what) || hit(a.name)) || hit(plain(L.notes))) out.push(['clock', (u.items.find((i) => i.code === code) || {}).title || code, `${u.title} · inside the lesson`, () => ui({ unitId: u.id, sel: code, view: 'lesson' })]);
      if (Object.values(u.plan).some((v) => hit(plain(v)))) out.push(['doc', u.title + ' plan', `Unit ${u.num} · ${u.course}`, () => ui({ unitId: u.id, view: 'doc' })]);
      if (u.stickies.some((x) => hit(x.text))) out.push(['sticky', 'Sticky note on ' + u.title, 'Board', () => ui({ unitId: u.id, view: 'map' })]);
    }
    return out.slice(0, 40);
  }, [q, s]);
  return (
    <div class="scrim search-scrim" style={{ alignItems: 'flex-start', paddingTop: 96 }} onClick={(e) => e.target === e.currentTarget && close()}>
      <div class="dialog" role="dialog" aria-label="Search" style={{ width: 600 }} onKeyDown={(e) => e.key === 'Escape' && close()}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 12px 12px 20px', borderBottom: results.length || q ? '1px solid var(--rule)' : 'none' }}>
          <Icon d="search" size={18} />
          <input ref={ref} value={q} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) { results[0][3](); close(); } }} placeholder="Search notes, photos, boards, lessons, or #tags" aria-label="Search" style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: 18, height: 44 }} />
          <button class="ib sm" style={{ background: 'var(--card)' }} aria-label="Close search" onClick={close}><Icon d="x" size={14} /></button>
        </div>
        <div style={{ overflow: 'auto', maxHeight: 440 }}>
          {results.map(([d, a, b, go], i) => (
            <button key={i} onClick={() => { go(); close(); }} class="search-row">
              <span class="muted"><Icon d={d} size={18} /></span>
              <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}><span style={{ fontWeight: 500 }}>{a}</span><span class="muted" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b}</span></span>
            </button>
          ))}
          {q && !results.length && <p class="muted" style={{ padding: 20, fontSize: 14 }}>Nothing matches “{q}”. Locked notes are searched by title only.</p>}
          {!q && <p class="muted" style={{ padding: '4px 20px 16px', fontSize: 13 }}>Searches titles, text, words inside photos and scans, sticky notes and lessons. Start with # to find a tag.</p>}
        </div>
      </div>
    </div>
  );
}

/* ---------- Share and export ---------- */
function Share({ s, unit, close }) {
  const code = unit ? (/^L\d+$/.test(s.ui.sel) ? s.ui.sel : lessonItems(unit)[0]?.code) : null;
  const lessonTitle = unit?.items.find((i) => i.code === code)?.title;
  const fileRef = useRef();
  const [busy, setBusy] = useState(false);
  const print = (view, sel) => { ui(sel ? { view, sel } : { view }); close(); setTimeout(() => window.print(), 450); };
  const backup = () => download(`Greenbound backup ${new Date().toISOString().slice(0, 10)}.greenbound`, JSON.stringify({ greenbound: 2, v: 2, exported: new Date().toISOString(), units: s.units, notes: s.notes, notebooks: s.notebooks, templates: s.templates, settings: { ...s.settings, claudeUrl: '', lock: null } }), 'application/json');
  const everything = async () => { setBusy(true); try { download(`Greenbound export ${new Date().toISOString().slice(0, 10)}.zip`, await exportAll(s), 'application/zip'); } finally { setBusy(false); } };
  const restore = async (file) => {
    try {
      const data = JSON.parse(await file.text());
      if (!data.greenbound || !Array.isArray(data.units)) throw new Error();
      replaceAll(data); close(); toast('Backup restored', { label: 'Undo', run: undo });
    } catch { toast('That file isn’t a Greenbound backup.'); }
  };
  const rows = [
    ['download', 'Everything, as open files', busy ? 'Packing…' : 'Zip', 'Every note as Markdown and HTML, with photos, PDFs and recordings. Opens in any notes app.', everything],
    ['history', 'Full backup', '.greenbound', 'Notes, notebooks, units and templates, to restore here later. Save it to iCloud Drive or Google Drive.', backup],
    ...(unit ? [
      ['doc', 'Unit plan', 'PDF', 'Opens the print sheet. Choose Save to Files, or share the PDF.', () => print('doc')],
      ...(code ? [['clock', 'This lesson', 'PDF', lessonTitle, () => print('lesson', code)], ['mail', 'Email this lesson', 'Mail', s.settings.mentorEmail ? 'To ' + s.settings.mentorEmail : 'Opens a new email', () => mailto(s.settings.mentorEmail, `${unit.course}: ${lessonTitle}`, lessonText(unit, code))]] : []),
      ['calCheck', 'Lesson days', 'Calendar file', 'Adds every lesson day to Apple, Google or Outlook Calendar', () => download(`${unit.title} lessons.ics`, icsFor(unit), 'text/calendar')],
      ['mail', 'Email the unit overview', 'Mail', 'Goals, evidence and lesson dates', () => mailto(s.settings.mentorEmail, `${unit.course}: Unit ${unit.num}, ${unit.title}`, unitText(unit))]
    ] : [])
  ];
  return (
    <Dialog title="Share and export" onClose={close} width={600}>
      <div class="rows">
        {rows.map(([d, a, fmt, note, go]) => (
          <div class="rowline" key={a}>
            <span class="muted"><Icon d={d} size={20} /></span>
            <span class="grow"><span style={{ fontWeight: 600 }}>{a}</span><span class="note">{note}</span></span>
            <button class="btn ghost sm" disabled={busy && fmt === 'Packing…'} onClick={go}>{fmt}</button>
          </div>
        ))}
        <div class="rowline">
          <span class="muted"><Icon d="history" size={20} /></span>
          <span class="grow"><span style={{ fontWeight: 600 }}>Restore a backup</span><span class="note">Replaces what’s here. You can undo it right after.</span></span>
          <input ref={fileRef} type="file" accept=".greenbound,application/json" class="sr" onChange={(e) => e.currentTarget.files[0] && restore(e.currentTarget.files[0])} />
          <button class="btn ghost sm" onClick={() => fileRef.current.click()}>Choose file</button>
        </div>
      </div>
      <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Single notes share from their ••• menu. View-only links, live co-editing, and Word and PowerPoint export need sync, which comes with Drive.</p>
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
  const target = unit?.items.find((i) => i.id === (modal.target || s.ui.sel));
  const apply = (k, v) => {
    if (!target) { toast(unit ? 'Select a card on the board first, then add a standard.' : 'Start a unit to attach standards to its cards.'); return; }
    updUnit((u) => { u.items.find((i) => i.id === target.id)[k] = v; }, { undoable: true });
    toast(`Added to “${target.title}”`, { label: 'Undo', run: undo });
  };
  const list = tab === 'sep' || tab === 'ccc' ? LIB[tab].map((x) => [x, '']) : LIB[tab];
  const shown = list.filter(([a, b]) => !q || (a + ' ' + b).toLowerCase().includes(q.toLowerCase()));
  const field = { steels: 'std', ngss: 'std', sep: 'sep', ccc: 'ccc' }[tab];
  const valueOf = (a, b) => tab === 'steels' ? `STEELS ${a} · ${b.split(':')[0]}` : tab === 'ngss' ? `${a} · ${b}` : a;
  return (
    <Dialog title="Standards" onClose={close} width={640}>
      <p class="muted" style={{ fontSize: 13 }}>{target ? <>Adding to <b style={{ color: 'var(--text)' }}>{target.title}</b></> : 'Browse, or select a card on the board to add to it.'}</p>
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
          <span style={{ fontWeight: 600 }}>{saveStatus.error ? 'Couldn’t save' : 'Saved on this device'}</span>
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
function Units({ s, unit, close }) {
  const [course, setCourse] = useState(unit?.course || '');
  const [title, setTitle] = useState('');
  const make = (kind) => {
    const c = course.trim() || 'My course';
    const num = Math.max(0, ...s.units.filter((u) => u.course === c).map((u) => u.num)) + 1;
    const nu = blankUnit(kind, num, c, title.trim() || undefined);
    update((x) => { x.units.push(nu); x.ui.unitId = nu.id; x.ui.view = 'map'; x.ui.sel = null; }, { undoable: true });
    close(); toast('Unit ready. Start on the board or in the plan.', { label: 'Undo', run: undo });
  };
  const dup = (u) => { const c = structuredClone(u); c.id = uid(); c.title = u.title + ' copy'; update((x) => { x.units.push(c); x.ui.unitId = c.id; }, { undoable: true }); toast('Unit duplicated', { label: 'Undo', run: undo }); };
  const del = (u) => { update((x) => { trash(x, 'unit', x.units.find((y) => y.id === u.id)); x.units = x.units.filter((y) => y.id !== u.id); x.ui.unitId = x.units[0]?.id || null; }, { undoable: true }); toast('Unit moved to Recently deleted', { label: 'Undo', run: undo }); };
  return (
    <Dialog title="Units" onClose={close} width={660}>
      {s.units.length > 0 && <div class="rows">
        {s.units.map((u) => (
          <div class="rowline" key={u.id}>
            <button class="grow" style={{ border: 'none', background: 'transparent', textAlign: 'left', padding: '8px 0' }} onClick={() => { ui({ unitId: u.id, ...(['home', 'notes'].includes(s.ui.view) ? { view: 'map' } : {}) }); close(); }}>
              <span style={{ fontWeight: 600 }}>{u.num} · {u.title}</span><span class="note">{u.course}{u.id === unit?.id ? ' · open now' : ''}</span>
            </button>
            <button class="ib sm" aria-label={'Duplicate ' + u.title} onClick={() => dup(u)}><Icon d="duplicate" size={16} /></button>
            <button class="ib sm" aria-label={'Delete ' + u.title} onClick={() => del(u)}><Icon d="trash" size={16} /></button>
          </div>
        ))}
      </div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <span class="label">Start a new unit</span>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <input class="input" placeholder="Course, like Biochemistry 9" aria-label="Course" value={course} onInput={(e) => setCourse(e.currentTarget.value)} />
          <input class="input" placeholder="Unit title" aria-label="Unit title" value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          {UNIT_TEMPLATES.map(([k, n, d]) => <button key={k} class="tpl" onClick={() => make(k)}><span style={{ fontWeight: 600 }}>{n}</span><span class="muted" style={{ fontSize: 13, lineHeight: 1.4 }}>{d}</span></button>)}
        </div>
      </div>
    </Dialog>
  );
}
