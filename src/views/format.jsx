// Floating formatting bar for any editable text. Buttons keep the cursor where it was.
import { useState } from 'preact/hooks';
import { Icon, Menu, Dialog, saveSelection, insertHtml, esc } from '../ui.jsx';
import { settings } from '../store.js';
import { pickFile, attach, RecordSheet, DictateSheet, SketchSheet } from '../capture.jsx';

const DOC_FONTS = [['inter', 'Inter Tight'], ['serif', 'New York (serif)'], ['atkinson', 'Atkinson Hyperlegible'], ['mono', 'Monospace']];

function editable() {
  const sel = getSelection(); if (!sel.rangeCount) return null;
  let n = sel.anchorNode; if (n && n.nodeType === 3) n = n.parentElement;
  return n && n.closest('.ed');
}
const changed = (ed) => ed && ed.dispatchEvent(new Event('input', { bubbles: true }));
const cur = () => { let n = getSelection().anchorNode; return n && n.nodeType === 3 ? n.parentElement : n; };
function cmd(c, v) { const ed = editable(); if (!ed) return; document.execCommand(c, false, v); changed(ed); }
function wrap(tag, cls) {
  const ed = editable(); if (!ed) return;
  const sel = getSelection(); const text = sel.toString();
  const existing = cur()?.closest(tag + (cls ? '.' + cls : ''));
  if (existing && ed.contains(existing)) { existing.replaceWith(...existing.childNodes); changed(ed); return; }
  if (!text) return;
  document.execCommand('insertHTML', false, `<${tag}${cls ? ` class="${cls}"` : ''}>${esc(text)}</${tag}>`);
  changed(ed);
}
function block(tag) {
  const ed = editable(); if (!ed) return;
  const now = cur()?.closest('h1,h2,h3,pre,blockquote,p');
  document.execCommand('formatBlock', false, now && now.tagName.toLowerCase() === tag ? 'p' : tag);
  changed(ed);
}
function checklist() {
  const ed = editable(); if (!ed) return;
  let ul = cur()?.closest('ul');
  if (ul && ul.classList.contains('check')) { ul.classList.remove('check'); changed(ed); return; }
  if (!ul) { document.execCommand('insertUnorderedList'); ul = cur()?.closest('ul'); }
  if (ul) ul.classList.add('check');
  changed(ed);
}
function hand() {
  const ed = editable(); if (!ed) return;
  let b = cur()?.closest('p,li,h1,h2,h3');
  if (!b || !ed.contains(b)) { document.execCommand('formatBlock', false, 'p'); b = cur()?.closest('p'); }
  if (b) b.classList.toggle('hand');
  changed(ed);
}
function table() {
  const ed = editable(); if (!ed) return;
  const t = cur()?.closest('table');
  if (t && ed.contains(t)) { const last = t.rows[t.rows.length - 1]; const r = last.cloneNode(true); [...r.cells].forEach((c) => { c.innerHTML = '<br>'; }); last.after(r); changed(ed); return; }
  document.execCommand('insertHTML', false, '<table><tr><th>Column</th><th>Column</th><th>Column</th></tr><tr><td><br></td><td><br></td><td><br></td></tr><tr><td><br></td><td><br></td><td><br></td></tr></table><p><br></p>');
  changed(ed);
}

export function FormatBar({ s, compact }) {
  const [menu, setMenu] = useState(null);
  const [sheet, setSheet] = useState(null);
  const curFont = s.settings.docFont || 'inter';
  const i = DOC_FONTS.findIndex(([k]) => k === curFont);
  const next = DOC_FONTS[(i + 1) % DOC_FONTS.length];
  const keep = (e) => { e.preventDefault(); saveSelection(); };
  const B = (label, d, fn) => <button class="tb" aria-label={label} title={label} onPointerDown={keep} onClick={fn}><Icon d={d} size={18} /></button>;
  const add = async (accept, capture, hint) => { const f = await pickFile(accept, capture); if (f) insertHtml(await attach(f, hint)); };
  const insertItems = [
    ['Photo or scan', 'camera', () => add('image/*', 'environment', 'Scan')],
    ['Photo library', 'image', () => add('image/*', null, 'Photo')],
    ['File or PDF', 'paperclip', () => add('application/pdf,image/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md', null, 'File')],
    null,
    ['Sketch', 'pen', () => setSheet('sketch')],
    ['Record audio', 'waveform', () => setSheet('record')],
    ['Dictate', 'mic', () => setSheet('dictate')],
    null,
    ['Link to a note', 'link', () => setSheet('link')],
    ['Web link', 'globe', () => { const url = prompt('Web address'); if (url) insertHtml(`<a href="${esc(/^https?:/.test(url) ? url : 'https://' + url)}">${esc(url.replace(/^https?:\/\//, ''))}</a>&nbsp;`); }]
  ];
  return (
    <>
      <div class="toolbar glass" role="toolbar" aria-label="Text formatting" style={{ position: 'relative' }}>
        <button class="tb" style={{ width: 'auto', padding: '0 12px', fontFamily: 'var(--doc-font)', fontSize: 15 }} aria-label={`Document font: ${DOC_FONTS[i]?.[1]}. Switch to ${next[1]}`} onPointerDown={keep} onClick={() => settings({ docFont: next[0] })}>Aa</button>
        <button class="tb" aria-label="Text style" aria-haspopup="menu" aria-expanded={String(menu === 'style')} onPointerDown={keep} onClick={() => setMenu(menu === 'style' ? null : 'style')}><Icon d="heading" size={18} /></button>
        <span class="sep" />
        {B('Bold', 'bold', () => cmd('bold'))}
        {B('Italic', 'italic', () => cmd('italic'))}
        {B('Highlight', 'highlighter', () => wrap('mark'))}
        {!compact && B('Handwriting', 'pen', hand)}
        <span class="sep" />
        {B('Bulleted list', 'bullets', () => cmd('insertUnorderedList'))}
        {B('Checklist', 'checklist', checklist)}
        {!compact && B('Table, or add a row', 'table', table)}
        {!compact && B('Code block', 'code', () => block('pre'))}
        <span class="sep" />
        <button class="tb" aria-label="Insert photo, scan, file, sketch, recording or link" aria-haspopup="menu" aria-expanded={String(menu === 'insert')} onPointerDown={keep} onClick={() => setMenu(menu === 'insert' ? null : 'insert')}><Icon d="plusCircle" size={18} /></button>
        {menu === 'style' && <Menu label="Text style" onClose={() => setMenu(null)} style={{ top: 52, left: 40 }} items={[['Title', null, () => block('h1')], ['Heading', null, () => block('h2')], ['Subheading', null, () => block('h3')], ['Body', null, () => block('p')], ['Quote', null, () => block('blockquote')], ['Equation', 'sigma', () => wrap('code', 'eq')]]} />}
        {menu === 'insert' && <Menu label="Insert" onClose={() => setMenu(null)} style={{ top: 52, right: 0 }} items={insertItems} />}
      </div>
      {sheet === 'record' && <RecordSheet onClose={() => setSheet(null)} onDone={(h) => { setSheet(null); insertHtml(h); }} />}
      {sheet === 'dictate' && <DictateSheet onClose={() => setSheet(null)} onDone={(h) => { setSheet(null); insertHtml(h); }} />}
      {sheet === 'sketch' && <SketchSheet onClose={() => setSheet(null)} onDone={(h) => { setSheet(null); insertHtml(h); }} />}
      {sheet === 'link' && <NoteLinkPicker s={s} onClose={() => setSheet(null)} onPick={(n) => { setSheet(null); insertHtml(`<a href="#" data-note="${n.id}">${esc(n.title || 'Untitled')}</a>&nbsp;`); }} />}
    </>
  );
}

function NoteLinkPicker({ s, onPick, onClose }) {
  const [q, setQ] = useState('');
  const list = s.notes.filter((n) => n.id !== s.ui.noteId && (n.title || '').toLowerCase().includes(q.toLowerCase())).slice(0, 30);
  return (
    <Dialog title="Link to a note" onClose={onClose} width={480}>
      <input class="input" autoFocus placeholder="Search note titles" aria-label="Search note titles" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
      <div class="rows">
        {list.map((n) => <button key={n.id} class="rowline" style={{ border: 'none', borderBottom: '1px solid var(--rule)', background: 'transparent', textAlign: 'left' }} onClick={() => onPick(n)}><Icon d="notebook" size={18} /><span class="grow">{n.title || 'Untitled'}</span></button>)}
        {!list.length && <p class="muted" style={{ fontSize: 13, padding: '12px 0' }}>No other notes yet. Tip: type [[ and a title in any note to link it, even to a note that doesn’t exist yet.</p>}
      </div>
    </Dialog>
  );
}
