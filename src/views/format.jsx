// Floating formatting bar for any editable text. Buttons keep focus in the text you're editing.
import { Icon } from '../ui.jsx';
import { settings } from '../store.js';

const DOC_FONTS = [['inter', 'Inter Tight'], ['serif', 'New York (serif)'], ['atkinson', 'Atkinson Hyperlegible'], ['mono', 'Monospace']];

function editable() {
  const sel = getSelection();
  if (!sel.rangeCount) return null;
  let n = sel.anchorNode; if (n && n.nodeType === 3) n = n.parentElement;
  return n && n.closest('[contenteditable]');
}
function changed(ed) { ed && ed.dispatchEvent(new Event('input', { bubbles: true })); }
function wrap(tag, cls) {
  const ed = editable(); if (!ed) return;
  const sel = getSelection(); const text = sel.toString();
  let n = sel.anchorNode; if (n.nodeType === 3) n = n.parentElement;
  const existing = n.closest(tag + (cls ? '.' + cls : ''));
  if (existing && ed.contains(existing)) { existing.replaceWith(...existing.childNodes); changed(ed); return; }
  if (!text) return;
  document.execCommand('insertHTML', false, `<${tag}${cls ? ` class="${cls}"` : ''}>${text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</${tag}>`);
  changed(ed);
}
function cmd(c, v) { const ed = editable(); if (!ed) return; document.execCommand(c, false, v); changed(ed); }
function checklist() {
  const ed = editable(); if (!ed) return;
  let n = getSelection().anchorNode; if (n.nodeType === 3) n = n.parentElement;
  let ul = n.closest('ul');
  if (ul && ul.classList.contains('check')) { ul.classList.remove('check'); document.execCommand('insertUnorderedList'); changed(ed); return; }
  if (!ul) { document.execCommand('insertUnorderedList'); n = getSelection().anchorNode; if (n.nodeType === 3) n = n.parentElement; ul = n.closest('ul'); }
  if (ul) ul.classList.add('check');
  changed(ed);
}
function hand() {
  const ed = editable(); if (!ed) return;
  let n = getSelection().anchorNode; if (n.nodeType === 3) n = n.parentElement;
  let block = n.closest('p,li,div:not([contenteditable])');
  if (!block || !ed.contains(block)) { document.execCommand('formatBlock', false, 'p'); n = getSelection().anchorNode; if (n.nodeType === 3) n = n.parentElement; block = n.closest('p'); }
  if (block) block.classList.toggle('hand');
  changed(ed);
}
function link() {
  const ed = editable(); if (!ed) return;
  const url = prompt('Link address');
  if (url) cmd('createLink', /^https?:|^mailto:/.test(url) ? url : 'https://' + url);
}

export function FormatBar({ s }) {
  const cur = s.settings.docFont || 'inter';
  const i = DOC_FONTS.findIndex(([k]) => k === cur);
  const next = DOC_FONTS[(i + 1) % DOC_FONTS.length];
  const B = (label, d, fn) => <button class="tb" aria-label={label} onPointerDown={(e) => e.preventDefault()} onClick={fn}><Icon d={d} size={18} /></button>;
  return (
    <div class="toolbar glass" role="toolbar" aria-label="Text formatting">
      <button class="tb" style={{ width: 'auto', padding: '0 14px', fontFamily: 'var(--doc-font)', fontSize: 15 }} aria-label={`Document font: ${DOC_FONTS[i]?.[1]}. Switch to ${next[1]}`} onPointerDown={(e) => e.preventDefault()} onClick={() => settings({ docFont: next[0] })}>Aa</button>
      <span class="sep" />
      {B('Bold', 'bold', () => cmd('bold'))}
      {B('Italic', 'italic', () => cmd('italic'))}
      {B('Highlight', 'highlighter', () => wrap('mark'))}
      {B('Handwriting', 'pen', hand)}
      <span class="sep" />
      {B('Bulleted list', 'bullets', () => cmd('insertUnorderedList'))}
      {B('Checklist', 'checklist', checklist)}
      {B('Equation', 'sigma', () => wrap('code', 'eq'))}
      {B('Link', 'link', link)}
    </div>
  );
}
