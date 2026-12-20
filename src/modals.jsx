import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CalendarsSheet as Calendars } from './calendars.jsx';
import { CardEditor, ReviewSheet } from './study.jsx';
import { CoverPicker } from './views/home.jsx';
import { AccountSettings } from './account.jsx';
import { unitCartridge } from './canvas-lms.js';
import { copyAll, pasteAll } from './transfer.js';
import { STEELS, NGSS, PRACTICES, CROSSCUTTING, FIELDS, searchStandards, stem } from './standards.js';
import { ui, update, updUnit, settings as setS, getVersions, restoreVersion, replaceAll, undo, saveStatus, trash } from './store.js';
import { Dialog, Icon, Switch, Field, toast, Slider } from './ui.jsx';
import { exportAll } from './export.js';
import { plain, tagsOf, blankUnit, UNIT_TEMPLATES } from './model.js';
import { PasscodeSheet, makeNote } from './views/notes.jsx';
import * as lock from './lock.js';
import { PALETTES } from './theme.js';
import { PEN_DEFAULTS } from './ink.js';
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
  if (modal.kind === 'calendars') return <Calendars {...p} />;
  if (modal.kind === 'card') return <CardEditor s={p.s} id={modal.id} close={close} />;
  if (modal.kind === 'cover') return <CoverPicker s={p.s} unitId={modal.unitId} onClose={close} />;
  if (modal.kind === 'review') return <ReviewSheet s={p.s} src={modal.src} close={close} />;
  return null;
}

/* ---------- Settings ---------- */
const TABS = [['account', 'Account', 'account'], ['general', 'General', 'person'], ['appearance', 'Appearance', 'appearance'], ['access', 'Accessibility', 'access'], ['pencil', 'Apple Pencil', 'pen'], ['planning', 'Planning', 'book'], ['connect', 'Connections', 'plug'], ['privacy', 'Privacy', 'lock'], ['claude', 'Claude', 'sparkle']];
const Row = ({ name, note, children }) => (
  <div class="rowline" style={{ minHeight: 64 }}>
    <span class="grow"><span style={{ fontWeight: 600 }}>{name}</span>{note && <span class="note">{note}</span>}</span>{children}
  </div>
);
const Status = ({ children, ok }) => <span class="muted" style={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 6, flex: 'none' }}>{ok && <Icon d="check" size={14} />}{children}</span>;
const Choice = ({ on, onClick, children, style }) => <button role="radio" aria-checked={String(on)} class="choice" onClick={onClick} style={style}>{children}</button>;

function Settings({ s, modal, close, setModal }) {
  const legacy = { color: 'appearance', fonts: 'appearance', frameworks: 'planning' };
  const [tab, setTab] = useState(legacy[modal.tab] || modal.tab || 'general');
  const st = s.settings;
  return (
    <Dialog title="Settings" onClose={close} width={800} wide>
      <div class="settings-split">
        <div class="settings-tabs" role="tablist" aria-label="Settings" aria-orientation="vertical">
          <h2 class="h2">Settings</h2>
          {TABS.map(([id, name, d]) => (
            <button key={id} role="tab" aria-selected={String(tab === id)} onClick={() => setTab(id)}><Icon d={d} size={18} />{name}</button>
          ))}
        </div>
        <div class="settings-body">
          <div class="dh"><h2>{TABS.find((x) => x[0] === tab)[1]}</h2><button class="ib" style={{ background: 'var(--card)' }} aria-label="Close settings" onClick={close}><Icon d="x" size={16} /></button></div>
          <div class="db" style={{ flex: 1 }}>
            {tab === 'account' && <AccountSettings />}
            {tab === 'general' && <div class="rows">
              <div class="field-row">
                <label class="label" for="nm">Your name</label>
                <input id="nm" class="input" placeholder="Shown in the sidebar" autocomplete="name" defaultValue={st.name} onBlur={(e) => setS({ name: e.currentTarget.value.trim() })} />
              </div>
              <Row name="Class period" note="Sets the agenda total in every lesson.">
                <label class="num-field"><input type="number" min="20" max="120" value={st.period} aria-label="Minutes per class period" onChange={(e) => setS({ period: +e.currentTarget.value || 50 })} />min</label>
              </Row>
              <Row name="Storage" note={persistNote()} />
              <Row name={matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'Bring work from Safari' : 'Move work to the Home Screen app'} note="iPadOS keeps Safari and the Home Screen app separate. Copy in one, paste in the other. Nothing is overwritten.">
                <div style={{ display: 'flex', gap: 8 }}>
                  <button class="ib" aria-label="Copy all my work" title="Copy all my work" onClick={async () => { try { const r = await copyAll(); toast(`Copied ${r.notes} notes and ${r.units} units` + (r.skipped ? `, ${r.skipped} large files left out` : '') + '. Paste in the other copy.'); } catch { toast('Couldn’t copy. Try again.'); } }}><Icon d="copy" size={20} /></button>
                  <button class="ib tinted" aria-label="Paste work here" title="Paste work here" onClick={async () => { try { const c = await pasteAll(); toast(`Added ${c.notes} notes and ${c.units} units`, { label: 'Undo', run: undo }); } catch (e) { toast(e.message === 'denied' ? 'Allow Paste to bring your work in.' : 'Nothing to paste. Copy your work in the other copy first.'); } }}><Icon d="paste" size={20} /></button>
                </div>
              </Row>
              <Row name="Recently deleted" note="Kept for 30 days."><button class="btn ghost sm" onClick={() => { ui({ view: 'notes', notesFilter: 'trash' }); close(); }}>Open</button></Row>
            </div>}
            {tab === 'appearance' && <>
              <div class="seg" role="radiogroup" aria-label="Appearance">
                {[['system', 'Automatic'], ['light', 'Light'], ['dark', 'Dark']].map(([k, n]) => <button key={k} role="radio" aria-checked={String(st.theme === k)} onClick={() => setS({ theme: k })}>{n}</button>)}
              </div>
              <section class="set-group">
                <span class="label">Accent</span>
                <div class="choice-grid" role="radiogroup" aria-label="Accent color">
                  {Object.entries(PALETTES).map(([k, P]) => (
                    <Choice key={k} on={st.palette === k} onClick={() => setS({ palette: k })}>
                      <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 6, background: P.sw[0], boxShadow: 'inset 0 0 0 1px rgba(128,128,128,.3)' }} />
                      <span style={{ fontWeight: 600 }}>{P.name}</span>
                    </Choice>
                  ))}
                </div>
              </section>
              <section class="set-group">
                <span class="label">Document font</span>
                <div class="choice-grid" role="radiogroup" aria-label="Document font">
                  {[['inter', 'Inter Tight'], ['serif', 'New York'], ['atkinson', 'Atkinson Hyperlegible'], ['mono', 'Monospace']].map(([k, n]) => (
                    <Choice key={k} on={st.docFont === k} onClick={() => setS({ docFont: k })} style={{ fontFamily: FONTS[k] }}><span style={{ fontSize: 17 }}>Aa</span><span>{n}</span></Choice>
                  ))}
                </div>
              </section>
            </>}
            {tab === 'access' && <div class="rows">
              <Row name="Text size" note="Notes, plans, lessons and pacing.">
                <div class="seg" role="radiogroup" aria-label="Text size">{['Default', 'Large', 'Larger', 'Largest'].map((n, i) => <button key={n} role="radio" aria-label={n + ' text'} aria-checked={String((st.scale || 0) === i)} onClick={() => setS({ scale: i })} style={{ fontSize: 12 + i * 2, minWidth: 40 }}>A</button>)}</div>
              </Row>
              <Row name="Readable font" note="Atkinson Hyperlegible everywhere."><Switch on={st.uiFont === 'atkinson'} onChange={(v) => setS({ uiFont: v ? 'atkinson' : 'inter' })} label="Readable font" /></Row>
              <Row name="Increase contrast" note="Darker secondary text and lines."><Switch on={st.hc} onChange={(v) => setS({ hc: v })} label="Increase contrast" /></Row>
              <Row name="Reduce motion" note="Fades instead of slides."><Switch on={st.motion} onChange={(v) => setS({ motion: v })} label="Reduce motion" /></Row>
              <Row name="Left-handed layout" note="Swaps the sidebars and board controls."><Switch on={st.lefty} onChange={(v) => setS({ lefty: v })} label="Left-handed layout" /></Row>
            </div>}
            {tab === 'pencil' && (() => { const pen = { ...PEN_DEFAULTS, ...(st.pen || {}) }; const setPen = (patch) => setS({ pen: { ...pen, ...patch } }); return <div class="rows">
              <Row name="Drawing on the board" note={pen.finger === 'off' ? 'Only Apple Pencil draws. Fingers pan and zoom.' : pen.finger === 'on' ? 'Pencil and finger both draw. Use two fingers to pan.' : 'Pencil only, once Greenbound sees your Pencil.'}>
                <div class="seg" role="radiogroup" aria-label="What draws">{[['auto', 'Automatic'], ['off', 'Pencil only'], ['on', 'Finger too']].map(([k, n]) => <button key={k} role="radio" aria-checked={String(pen.finger === k)} onClick={() => setPen({ finger: k })}>{n}</button>)}</div>
              </Row>
              <Row name="Pressure" note="Off keeps every stroke even."><Switch on={!!pen.pressureOn} onChange={(v) => setPen({ pressureOn: v })} label="Pressure" /></Row>
              <Row name="Thickness" note="Pen size on the board."><Slider min={1} max={14} step={0.5} value={pen.size} onChange={(v) => setPen({ size: v })} label="Pen thickness" style={{ width: 240 }} /></Row>
              <Row name="Stability" note="Smooths shaky lines. Higher feels steadier, lower follows exactly."><Slider min={0} max={0.9} step={0.05} value={pen.stability} onChange={(v) => setPen({ stability: v })} label="Stability" format={(v) => Math.round(v * 100)} style={{ width: 240 }} /></Row>
              <Row name="Scribble" note="Write with Pencil in any text field. Turn it on in iPad Settings › Apple Pencil." />
            </div>; })()}
            {tab === 'planning' && <div class="rows">
              <Row name="Backward design labels" note="Codes like Q1 and PT on cards."><Switch on={st.ubd} onChange={(v) => setS({ ubd: v })} label="Backward design labels" /></Row>
              {[['ngss', 'NGSS'], ['steels', 'PA STEELS'], ['math', 'Common Core Math'], ['ela', 'Common Core ELA and Literacy'], ['c3', 'C3 Social Studies']].map(([k, n]) => (
                <Row key={k} name={n}><Switch on={!!st.fw[k]} onChange={(v) => setS({ fw: { ...st.fw, [k]: v } })} label={n} /></Row>
              ))}
            </div>}
            {tab === 'connect' && <div class="rows">
              <Row name="Calendars" note={s.calendars.length ? `${s.calendars.length} imported` : 'Import .ics files from Google, Outlook or Apple.'}><button class="btn ghost sm" onClick={() => setModal({ kind: 'calendars' })}>{s.calendars.length ? 'Manage' : 'Import'}</button></Row>
              <Row name="Mail" note="Lessons and notes open as a new email."><Status ok>Ready</Status></Row>
              <Row name="Files and iCloud Drive" note="Save exports and backups from Share."><Status ok>Ready</Status></Row>
              <Row name="Google Drive" note="Encrypted sync to your own Google Drive."><button class="btn ghost sm" onClick={() => setTab('account')}>Account</button></Row>
              <Row name="Canvas" note="Export a unit as a Canvas module from Share. Add your Canvas calendar feed in Calendars."><button class="btn ghost sm" onClick={() => setModal({ kind: 'calendars' })}>Feed</button></Row>
              <Row name="Google Classroom" note="Post slides and handouts to a class."><Status>Later</Status></Row>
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
      <Row name="Notes passcode" note={st.lock ? 'On. Locked notes are encrypted (AES-256).' : 'Set one the first time you lock a note.'}>
        {st.lock ? (open ? <button class="btn ghost sm" onClick={() => lock.lockNow()}>Lock now</button> : <button class="btn ghost sm" onClick={() => setSheet('unlock')}>Unlock</button>) : <button class="btn ghost sm" onClick={() => setSheet('create')}>Set passcode</button>}
      </Row>
      <Row name="Your data" note="Stays on this device unless you email, export, share or ask Claude." />
      <Row name="Claude" note="Sees only what’s open, when you ask, and never locked notes." />
      <Row name="Face ID" note="Comes with the native app." />
    </div>
    <p class="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>A forgotten passcode can’t be reset, and locked notes can’t be recovered without it.</p>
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
      if (tag) { if (!n.locked && tagsOf(n.html).some((t) => t.startsWith(tag))) out.push(['tag', n.title || 'Untitled', 'Note, ' + book, () => ui({ view: 'notes', noteId: n.id, notesFilter: 'all' })]); continue; }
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
      for (const it of u.items) if (hit(it.title) || hit(it.std) || hit(it.note)) out.push([it.stage === 3 ? 'clock' : 'map', it.title, `${u.title}, ${kindOf(it.code)}`, () => ui({ unitId: u.id, sel: it.code, ...(it.stage === 3 ? { view: 'lesson' } : { view: 'map', insp: true, ins: 'details' }) })]);
      for (const [code, L] of Object.entries(u.lessons)) if (L.agenda.some((a) => hit(a.what) || hit(a.name)) || hit(plain(L.notes))) out.push(['clock', (u.items.find((i) => i.code === code) || {}).title || code, `${u.title}, inside the lesson`, () => ui({ unitId: u.id, sel: code, view: 'lesson' })]);
      if (Object.values(u.plan).some((v) => hit(plain(v)))) out.push(['doc', u.title + ' plan', `Unit ${u.num}, ${u.course}`, () => ui({ unitId: u.id, view: 'doc' })]);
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
      ...(code ? [['clock', 'This lesson', 'PDF', lessonTitle, () => print('lesson', code)], ['mail', 'Email this lesson', 'Mail', 'Opens a new email', () => mailto('', `${unit.course}: ${lessonTitle}`, lessonText(unit, code))]] : []),
      ['canvas', 'Canvas course', '.imscc', 'A module with an overview, a page per lesson and the performance task. In Canvas: Settings › Import Course Content.', () => download(`${unit.title} for Canvas.imscc`, unitCartridge(unit), 'application/zip')],
      ['calCheck', 'Lesson days', 'Calendar file', 'Adds every lesson day to Apple, Google or Outlook Calendar', () => download(`${unit.title} lessons.ics`, icsFor(unit), 'text/calendar')],
      ['mail', 'Email the unit overview', 'Mail', 'Goals, evidence and lesson dates', () => mailto('', `${unit.course}: Unit ${unit.num}, ${unit.title}`, unitText(unit))]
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
      <p class="muted" style={{ fontSize: 13, lineHeight: 1.45 }}>Share one note from its More menu.</p>
    </Dialog>
  );
}

/* ---------- Standards library ---------- */
const LIBS = { steels: STEELS, ngss: NGSS, sep: PRACTICES.map((x) => [x, 'Science and engineering practice', x, '', '']), ccc: CROSSCUTTING.map((x) => [x, 'Crosscutting concept', x, '', '']) };
// Bold the words that matched, so it's clear why a standard showed up.
function Marked({ text, q }) {
  const qs = q.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1).map(stem);
  if (!qs.length) return text;
  return text.split(/(\s+)/).map((w, i) => { const st = stem(w.toLowerCase().replace(/[^a-z0-9]/g, '')); return st && qs.some((x) => st.startsWith(x) || (x.length > 3 && x.startsWith(st) && st.length > 3)) ? <b key={i}>{w}</b> : w; });
}
function Standards({ s, unit, modal, close }) {
  const st = s.settings.stdFilter || {};
  const [tab, setTab] = useState(st.tab || (s.settings.fw.steels ? 'steels' : 'ngss'));
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState(null);
  const band = st.band || null, field = st.field || null;
  const remember = (p) => setS({ stdFilter: { ...st, ...p } });
  const target = unit?.items.find((i) => i.id === (modal.target || s.ui.sel));
  const fieldKey = { steels: 'std', ngss: 'std', sep: 'sep', ccc: 'ccc' }[tab];
  const apply = (k, v) => {
    if (!target) { toast('Select a card on the board first'); return; }
    updUnit((u) => { u.items.find((i) => i.id === target.id)[k] = v; }, { undoable: true });
    toast(`Added to “${target.title}”`, { label: 'Undo', run: undo });
  };
  const graded = tab === 'steels' || tab === 'ngss';
  const pool = LIBS[tab].filter((r) => !graded || ((!band || r[3] === band) && (!field || r[4] === field)));
  const topics = graded ? [...pool.reduce((m, r) => m.set(r[1], (m.get(r[1]) || 0) + 1), new Map())] : [];
  const shown = searchStandards(topic ? pool.filter((r) => r[1] === topic) : pool, q);
  const valueOf = (r) => tab === 'steels' ? `STEELS ${r[0]}, ${r[1]}` : tab === 'ngss' ? `${r[0]}, ${r[2]}` : r[0];
  const fields = FIELDS.filter(([k]) => tab === 'steels' || k !== 'environment');
  const Chip = ({ on, onClick, children, label }) => <button class="chip" aria-pressed={String(!!on)} aria-label={label} onClick={onClick}>{children}</button>;
  return (
    <Dialog title="Standards" onClose={close} width={680}>
      {target && <p class="muted" style={{ fontSize: 14, margin: 0 }}>Adding to <b style={{ color: 'var(--text)' }}>{target.title}</b></p>}
      <div class="seg" role="tablist" aria-label="Library" style={{ alignSelf: 'flex-start', maxWidth: '100%', overflowX: 'auto' }}>
        {[['steels', 'PA STEELS'], ['ngss', 'NGSS'], ['sep', 'Practices'], ['ccc', 'Crosscutting']].map(([k, n]) => <button key={k} role="tab" aria-selected={String(tab === k)} style={{ whiteSpace: 'nowrap' }} onClick={() => { setTab(k); setTopic(null); remember({ tab: k }); }}>{n}</button>)}
      </div>
      <div class="std-search">
        <Icon d="search" size={18} />
        <input type="search" placeholder="Search a topic, like cells or energy" aria-label="Search standards" value={q} onInput={(e) => setQ(e.currentTarget.value)} autocapitalize="off" autocorrect="off" spellcheck={false} />
        {q && <button class="ib sm" aria-label="Clear search" onClick={() => setQ('')}><Icon d="x" size={16} /></button>}
      </div>
      {graded && <div class="chips" role="group" aria-label="Filters">
        {['6–8', '9–12'].map((b) => <Chip key={b} on={band === b} label={'Grades ' + b} onClick={() => { remember({ band: band === b ? null : b }); setTopic(null); }}>Grades {b}</Chip>)}
        <span class="chip-sep" />
        {fields.map(([k, n]) => <Chip key={k} on={field === k} onClick={() => { remember({ field: field === k ? null : k }); setTopic(null); }}>{n}</Chip>)}
      </div>}
      {graded && !q && <div class="chips topics" role="group" aria-label="Topics">
        {topics.map(([t, n]) => <Chip key={t} on={topic === t} label={`${t}, ${n} standards`} onClick={() => setTopic(topic === t ? null : t)}>{t}<span class="chip-n">{n}</span></Chip>)}
      </div>}
      <div class="std-count muted" aria-live="polite">{shown.length ? `${shown.length} ${shown.length === 1 ? 'standard' : 'standards'}` : 'No match. Try a broader word, or clear a filter.'}</div>
      <div class="rows std-rows">
        {shown.slice(0, 150).map((r) => {
          const v = valueOf(r); const on = target && target[fieldKey] === v;
          return (
            <div class="std-row" key={r[0]}>
              <span class="std-text">
                {graded && <span class="std-code">{r[0]}<span class="muted" style={{ marginLeft: 8 }}>{r[3]}</span></span>}
                <span class="std-body"><Marked text={r[2]} q={q} /></span>
                {graded && <span class="std-strand muted"><Marked text={r[1]} q={q} /></span>}
              </span>
              <button class="ib sm" style={{ background: on ? 'transparent' : 'var(--text)', color: on ? 'var(--text)' : 'var(--bg)', border: on ? '1px solid var(--rule)' : 'none' }} aria-label={on ? 'Added' : 'Add ' + r[0]} onClick={() => !on && apply(fieldKey, v)}><Icon d={on ? 'check' : 'plus'} size={16} /></button>
            </div>
          );
        })}
      </div>
      <p class="muted" style={{ fontSize: 13, lineHeight: 1.45, margin: 0 }}>Short summaries of each standard. Check exact wording on the PA STEELS hub or nextgenscience.org.</p>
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
        {!v.length && <p class="muted" style={{ fontSize: 13, padding: '12px 0' }}>Versions save about every 10 minutes.</p>}
        {v.map((x, i) => (
          <div class="rowline" key={x.at}>
            <span class="grow"><span style={{ fontWeight: 500 }}>{when(x.at)}</span><span class="note">{x.data.units.length} unit{x.data.units.length > 1 ? 's' : ''}, {x.data.notes.length} notes</span></span>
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
    // Days off from imported school calendars apply to new units too.
    nu.noSchool = [...new Set((s.calendars || []).flatMap((c) => c.offDays || []))];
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
              <span style={{ fontWeight: 600 }}>{u.num}, {u.title}</span><span class="note">{u.course}{u.id === unit?.id ? ', open now' : ''}</span>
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
