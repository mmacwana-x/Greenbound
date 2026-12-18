// Shared pieces: icons, switches, dialogs, menus, the rich-text editor, toast.
import { useEffect, useRef, useState } from 'preact/hooks';
import { IC } from './icons.js';
import { hydrate, openFile } from './files.js';

export function Icon({ d, size = 20, fill = false }) {
  const sw = size >= 18 ? 1.75 : 2;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} stroke-width={sw} stroke-linecap="round" stroke-linejoin="round">
      <path d={IC[d] || d} />
    </svg>
  );
}

export function Switch({ on, onChange, label }) {
  return <button class="switch" role="switch" aria-checked={on ? 'true' : 'false'} aria-label={label} onClick={() => onChange(!on)}><span /></button>;
}

// Dialogs close with Escape or a tap outside, and animate in (a fade only with Reduce Motion).
export function Dialog({ title, onClose, width = 600, children, wide }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div class="scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="dialog" role="dialog" aria-modal="true" aria-label={title} style={{ width }}>
        {!wide && <div class="dh"><h2>{title}</h2><button class="ib" style={{ background: 'var(--card)' }} aria-label="Close" onClick={onClose}><Icon d="x" size={16} /></button></div>}
        {wide ? children : <div class="db">{children}</div>}
      </div>
    </div>
  );
}

// A small menu anchored to a button. items: [label, icon, run, {destructive, checked, disabled}] or null for a divider.
export function Menu({ items, onClose, style, label = 'Menu' }) {
  const ref = useRef();
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    const d = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    addEventListener('keydown', k); setTimeout(() => addEventListener('pointerdown', d), 0);
    ref.current?.querySelector('button')?.focus();
    return () => { removeEventListener('keydown', k); removeEventListener('pointerdown', d); };
  }, []);
  return (
    <div ref={ref} class="menu" role="menu" aria-label={label} style={style}>
      {items.map((it, i) => it === null ? <div key={i} class="menu-div" role="separator" /> : (
        <button key={i} role="menuitem" disabled={it[3]?.disabled} class={it[3]?.destructive ? 'danger' : ''} onClick={() => { onClose(); it[2](); }}>
          <span style={{ flex: 1 }}>{it[0]}</span>{it[3]?.checked && <Icon d="check" size={14} />}{it[1] && <Icon d={it[1]} size={18} />}
        </button>
      ))}
    </div>
  );
}

// Hooks the editor calls for note links; the notes view fills these in.
export const links = { open: (id) => {}, resolve: (title) => null };

const BLOCK = 'p,li,h1,h2,h3,blockquote,pre,div:not([contenteditable]),td,th';
function blockOf(node, root) {
  let n = node && node.nodeType === 3 ? node.parentElement : node;
  n = n && n.closest(BLOCK);
  return n && root.contains(n) && n !== root ? n : null;
}
function textBeforeCaret(block) {
  const sel = getSelection(); if (!sel.rangeCount) return '';
  const r = document.createRange(); r.selectNodeContents(block); r.setEnd(sel.anchorNode, sel.anchorOffset);
  return r.toString();
}
function deleteBefore(n) { for (let i = 0; i < n; i++) document.execCommand('delete'); }

// Markdown shortcuts as you type: "# " heading, "- " list, "[] " checklist, "> " quote, "```" code, **bold**, `code`, ==highlight==, [[Note]].
function markdown(e, root) {
  const sel = getSelection(); if (!sel.rangeCount || !sel.isCollapsed) return false;
  const block = blockOf(sel.anchorNode, root) || root;
  const before = textBeforeCaret(block);
  if (e.data === ' ' && block.tagName !== 'PRE') {
    const rules = [[/^#\s$/, () => document.execCommand('formatBlock', false, 'h1')], [/^##\s$/, () => document.execCommand('formatBlock', false, 'h2')], [/^###\s$/, () => document.execCommand('formatBlock', false, 'h3')],
      [/^[-*]\s$/, () => document.execCommand('insertUnorderedList')], [/^1[.)]\s$/, () => document.execCommand('insertOrderedList')],
      [/^(\[\s?\]|-\s\[\s?\])\s$/, () => { document.execCommand('insertUnorderedList'); const ul = blockOf(getSelection().anchorNode, root)?.closest('ul'); ul && ul.classList.add('check'); }],
      [/^>\s$/, () => document.execCommand('formatBlock', false, 'blockquote')]];
    for (const [re, run] of rules) if (re.test(before)) { deleteBefore(before.length); run(); return true; }
  }
  if (e.data === '`' && /^```$/.test(before)) { deleteBefore(3); document.execCommand('formatBlock', false, 'pre'); return true; }
  const inl = [[/\*\*([^*]+)\*\*$/, (t) => `<b>${t}</b>`], [/==([^=]+)==$/, (t) => `<mark>${t}</mark>`], [/(?:^|[^`])`([^`]+)`$/, (t) => `<code class="eq">${t}</code>`]];
  for (const [re, wrap] of inl) {
    const m = before.match(re);
    if (m) { const full = m[0].startsWith('`') || m[0].startsWith('*') || m[0].startsWith('=') ? m[0] : m[0].slice(1); deleteBefore(full.length); document.execCommand('insertHTML', false, wrap(esc(m[1])) + '\u200B'); return true; }
  }
  const lk = before.match(/\[\[([^\]]{1,80})\]\]$/);
  if (lk) { const id = links.resolve(lk[1].trim()); deleteBefore(lk[0].length); document.execCommand('insertHTML', false, `<a href="#" data-note="${id}">${esc(lk[1].trim())}</a>\u200B`); return true; }
  return false;
}
export const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Rich text that saves its HTML as you type. It doesn't re-render while focused, so the cursor stays put.
export function Editable({ html, onChange, ph, style, class: cls = '', label, single, md = true }) {
  const ref = useRef();
  const focused = useRef(false);
  const timer = useRef();
  useEffect(() => {
    if (ref.current && !focused.current && ref.current.innerHTML !== (html || '')) { ref.current.innerHTML = html || ''; hydrate(ref.current); }
  }, [html]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const clean = () => ref.current.innerHTML.replace(/\u200B/g, '').replace(/<br>$/, '').replace(/ src="blob:[^"]*"/g, '');
  const commit = () => { if (ref.current) { clearTimeout(timer.current); const h = clean(); if (h !== html) onChange(h); } };
  return (
    <div ref={ref} class={'ed ' + cls} style={style} contentEditable data-ph={ph} role="textbox" aria-label={label || ph} aria-multiline={single ? 'false' : 'true'}
      onFocus={() => { focused.current = true; }}
      onBlur={() => { focused.current = false; commit(); }}
      onInput={(e) => { if (md && e.inputType === 'insertText') markdown(e, ref.current); hydrate(ref.current); clearTimeout(timer.current); timer.current = setTimeout(commit, 500); }}
      onKeyDown={(e) => {
        if (single && e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === 'Tab') { const li = blockOf(getSelection().anchorNode, ref.current)?.closest('li'); if (li) { e.preventDefault(); document.execCommand(e.shiftKey ? 'outdent' : 'indent'); } }
      }}
      onClick={(e) => {
        const t = e.target;
        const act = t.closest && t.closest('[data-act]');
        if (act) {
          e.preventDefault();
          const fig = act.closest('[data-att]');
          if (act.dataset.act === 'remove' && fig) {
            const parent = fig.parentNode, next = fig.nextSibling;
            fig.remove(); commit();
            toast('Attachment removed', { label: 'Undo', run: () => { if (parent.isConnected) { parent.insertBefore(fig, next && next.parentNode === parent ? next : null); commit(); } } });
          }
          if (act.dataset.act === 'open' && fig) openFile(fig.dataset.att);
          return;
        }
        const a = t.closest && t.closest('a[data-note]');
        if (a) { e.preventDefault(); commit(); links.open(a.dataset.note); return; }
        const li = t.closest && t.closest('ul.check > li');
        if (li && e.clientX - li.getBoundingClientRect().left < 30) { li.classList.toggle('done'); commit(); }
      }} />
  );
}

// Plain text field that saves on blur.
export function Field({ value, onChange, ph, class: cls = '', style, label, type = 'text', id }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => setV(value ?? ''), [value]);
  return <input id={id} class={'field ' + cls} style={style} type={type} value={v} placeholder={ph} aria-label={label || ph}
    onInput={(e) => setV(e.currentTarget.value)} onBlur={() => { if (v !== value) onChange(type === 'number' ? Number(v) : v); }}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

let toastSet = null;
export function Toast() {
  const [t, setT] = useState(null);
  toastSet = setT;
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), t.ms || 4500); return () => clearTimeout(h); }, [t]);
  if (!t) return null;
  return <div class="toast" role="status" key={t.k}><span>{t.text}</span>{t.action && <button onClick={() => { t.action.run(); setT(null); }}>{t.action.label}</button>}</div>;
}
export const toast = (text, action, ms) => toastSet && toastSet({ text, action, ms, k: Math.random() });

// Lets a button keep the text selection in the editor, so inserts land at the cursor.
let saved = null;
export function saveSelection() { const s = getSelection(); if (s.rangeCount && s.anchorNode && s.anchorNode.parentElement?.closest('[contenteditable=true],.ed')) saved = s.getRangeAt(0).cloneRange(); }
export function insertHtml(html, fallbackEl) {
  const s = getSelection();
  if (saved) { const ed = saved.startContainer.parentElement?.closest('.ed'); ed?.focus(); s.removeAllRanges(); s.addRange(saved); }
  else if (fallbackEl) { fallbackEl.focus(); const r = document.createRange(); r.selectNodeContents(fallbackEl); r.collapse(false); s.removeAllRanges(); s.addRange(r); }
  document.execCommand('insertHTML', false, html);
  const ed = s.anchorNode && (s.anchorNode.nodeType === 3 ? s.anchorNode.parentElement : s.anchorNode).closest('.ed');
  if (ed) { hydrate(ed); ed.dispatchEvent(new Event('input', { bubbles: true })); }
  saved = null;
}

// Screen size classes, by the app's own width (this also covers iPad Split View and Slide Over).
// compact: phones and narrow Split View. mid: iPad portrait. wide: iPad landscape and desktop.
const sizeOf = () => { const w = window.innerWidth; return w < 700 ? 'compact' : w < 1100 ? 'mid' : 'wide'; };
export function useSize() {
  const [sz, setSz] = useState(sizeOf);
  useEffect(() => { const f = () => setSz(sizeOf()); addEventListener('resize', f); return () => removeEventListener('resize', f); }, []);
  return sz;
}
