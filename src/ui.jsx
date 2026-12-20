// Shared pieces: icons, switches, dialogs, menus, the rich-text editor, toast.
import { safeHtml } from './safe.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { IC } from './icons.js';
import { hydrate, openFile } from './files.js';
import { onHide } from './store.js';

export function Icon({ d, size = 20, fill = false, class: cls }) {
  const sw = size >= 18 ? 1.75 : 2;
  return (
    <svg class={cls} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill={fill ? 'currentColor' : 'none'} stroke={fill ? 'none' : 'currentColor'} stroke-width={sw} stroke-linecap="round" stroke-linejoin="round">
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
export function Menu({ items, onClose, style, label = 'Menu', fixed }) {
  const ref = useRef();
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    const d = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    addEventListener('keydown', k); setTimeout(() => addEventListener('pointerdown', d), 0);
    ref.current?.querySelector('button')?.focus({ preventScroll: true });
    return () => { removeEventListener('keydown', k); removeEventListener('pointerdown', d); };
  }, []);
  // Keep the whole menu on screen, wherever it was opened.
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const anim = el.style.animation; el.style.animation = 'none'; // measure at full size, not mid-animation
    const r = el.getBoundingClientRect(), m = 8;
    el.style.animation = anim;
    const dx = r.left < m ? m - r.left : r.right > innerWidth - m ? innerWidth - m - r.right : 0;
    const dy = r.bottom > innerHeight - m ? Math.max(m - r.top, innerHeight - m - r.bottom) : r.top < m ? m - r.top : 0;
    el.style.translate = `${dx}px ${dy}px`;
  }, []);
  return (
    <div ref={ref} class={'menu' + (fixed ? ' fixed' : '')} role="menu" aria-label={label} style={style}>
      {items.map((it, i) => it === null ? <div key={i} class="menu-div" role="separator" /> : (
        <button key={i} role="menuitem" disabled={it[3]?.disabled} class={it[3]?.destructive ? 'danger' : ''} onClick={() => { onClose(); it[2](); }}>
          <span style={{ flex: 1 }}>{it[0]}</span>{it[3]?.checked && <Icon d="check" size={14} />}{it[1] && <Icon d={it[1]} size={18} />}
        </button>
      ))}
    </div>
  );
}

// One context menu for the whole app: opened by press and hold, or a secondary click.
let showContext = () => {};
export const openContext = (x, y, items, label = 'Actions') => showContext({ x, y, items, label });
export function ContextHost() {
  const [c, setC] = useState(null);
  showContext = setC;
  if (!c) return null;
  return <Menu fixed label={c.label} items={c.items} onClose={() => setC(null)} style={{ left: c.x, top: c.y }} />;
}

// Press and hold (about half a second, without moving) or right-click. The held item dips slightly
// while you hold, so you can feel it coming. A hold never also counts as a tap.
export function useHold(onHold, ms = 450) {
  const t = useRef(null), at = useRef([0, 0]), fired = useRef(false), el = useRef(null);
  const clear = () => { clearTimeout(t.current); t.current = null; el.current?.classList.remove('holding'); };
  return {
    onPointerDown: (e) => {
      if (e.button > 0 || e.__held) return;
      e.__held = true; // the innermost holdable item wins, never its container too
      fired.current = false; at.current = [e.clientX, e.clientY]; el.current = e.currentTarget;
      el.current.classList.add('holding');
      t.current = setTimeout(() => { t.current = null; fired.current = true; el.current?.classList.remove('holding'); onHold(at.current[0], at.current[1]); }, ms);
    },
    onPointerMove: (e) => { if (t.current && Math.hypot(e.clientX - at.current[0], e.clientY - at.current[1]) > 8) clear(); },
    onPointerUp: clear, onPointerCancel: clear, onPointerLeave: clear,
    onClickCapture: (e) => { if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; } },
    onContextMenu: (e) => { e.preventDefault(); if (fired.current || e.__held) return; e.__held = true; clear(); fired.current = true; onHold(e.clientX, e.clientY); setTimeout(() => { fired.current = false; }, 400); }
  };
}

// A row you can swipe left to reveal actions, like Mail and Notes. Swipe a little and it stays open;
// swipe all the way and it runs the last action. Vertical scrolling is left alone.
let closeOpenRow = null;
export function SwipeRow({ actions, onFull, children, label }) {
  const [x, setX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const g = useRef(null), host = useRef(), moved = useRef(false);
  const W = actions.length * 76;
  const close = () => setX(0);
  const down = (e) => { if (e.button > 0) return; g.current = { x0: e.clientX, y0: e.clientY, base: x, axis: null, id: e.pointerId }; moved.current = false; };
  const move = (e) => {
    const G = g.current; if (!G) return;
    const dx = e.clientX - G.x0, dy = e.clientY - G.y0;
    if (!G.axis) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; G.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (G.axis === 'x') { e.currentTarget.setPointerCapture(G.id); setDragging(true); if (closeOpenRow && closeOpenRow !== close) closeOpenRow(); } }
    if (G.axis !== 'x') return;
    moved.current = true;
    let nx = Math.min(0, G.base + dx);
    const full = host.current.clientWidth * 0.62;
    if (!onFull && nx < -W) nx = -W - (64 * (-nx - W)) / (-nx - W + 150); // rubber band past the actions
    setX(Math.max(nx, -full - 40));
  };
  const up = () => {
    const G = g.current; g.current = null; setDragging(false);
    if (!G || G.axis !== 'x') return;
    const full = host.current.clientWidth * 0.62;
    if (onFull && x < -full) { setX(-host.current.clientWidth); setTimeout(onFull, 180); return; }
    if (x < -W / 2) { setX(-W); closeOpenRow = close; } else setX(0);
  };
  return (
    <div class="swipe" ref={host}>
      <div class="swipe-actions" aria-hidden={x === 0 ? 'true' : 'false'} style={{ visibility: x === 0 && !dragging ? 'hidden' : 'visible' }}>
        {actions.map((a, i) => <button key={i} class={a.destructive ? 'danger' : ''} tabIndex={x === 0 ? -1 : 0} onClick={() => { setX(0); a.run(); }}><Icon d={a.icon} size={20} /><span>{a.label}</span></button>)}
      </div>
      <div class={'swipe-body' + (dragging ? '' : ' settle')} style={{ transform: `translateX(${x}px)` }} aria-label={label}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } else if (x !== 0) { e.preventDefault(); e.stopPropagation(); setX(0); } }}>
        {children}
      </div>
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
    if (ref.current && !focused.current && ref.current.innerHTML !== (html || '')) { ref.current.innerHTML = safeHtml(html); hydrate(ref.current); }
  }, [html]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const commitR = useRef(); useEffect(() => onHide(() => commitR.current?.()), []);
  const clean = () => ref.current.innerHTML.replace(/\u200B/g, '').replace(/<br>$/, '').replace(/ src="blob:[^"]*"/g, '');
  const commit = () => { if (ref.current) { clearTimeout(timer.current); const h = clean(); if (h !== html) onChange(h); } };
  commitR.current = () => { if (timer.current || focused.current) commit(); };
  return (
    <div ref={ref} class={'ed ' + cls} style={style} contentEditable data-ph={ph} role="textbox" aria-label={label || ph?.replace(/…$/, '')} aria-multiline={single ? 'false' : 'true'}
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
  const live = useRef(); live.current = () => { if (v !== (value ?? '')) onChange(type === 'number' ? Number(v) : v); };
  useEffect(() => onHide(() => live.current()), []);
  return <input id={id} class={'field ' + cls} style={style} type={type} value={v} placeholder={ph} aria-label={label || ph?.replace(/…$/, '')}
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

// A slider that follows a finger or Pencil anywhere on the track. While dragging it only repaints itself;
// the app hears about the value a few times a second (`every` ms) and once more on release.
export function Slider({ value, min, max, step = 1, onChange, label, format = (v) => v, every = 120, style }) {
  const rail = useRef(), thumb = useRef(), fill = useRef(), out = useRef(), host = useRef();
  const cur = useRef(value), sent = useRef(value), lastAt = useRef(0), later = useRef(), drag = useRef(false);
  const pct = (v) => ((v - min) / (max - min)) * 100;
  const paint = (v) => {
    const p = pct(v) + '%';
    if (thumb.current) thumb.current.style.left = p;
    if (fill.current) fill.current.style.width = p;
    if (out.current) out.current.textContent = format(v);
    host.current?.setAttribute('aria-valuenow', v); host.current?.setAttribute('aria-valuetext', String(format(v)));
  };
  // Outside changes (another screen, Undo) move the slider; our own echoes from a moment ago don't.
  useEffect(() => { if (!drag.current && performance.now() - lastAt.current > 400 && value !== cur.current) { cur.current = sent.current = value; paint(value); } }, [value]);
  const send = () => { clearTimeout(later.current); lastAt.current = performance.now(); if (cur.current !== sent.current) { sent.current = cur.current; onChange(cur.current); } };
  useEffect(() => () => { if (cur.current !== sent.current) send(); }, []);
  const set = (raw, final) => {
    const v = +Math.min(max, Math.max(min, Math.round((raw - min) / step) * step + min)).toFixed(4);
    if (v !== cur.current) { cur.current = v; paint(v); }
    if (final || performance.now() - lastAt.current > every) send();
    else { clearTimeout(later.current); later.current = setTimeout(send, every); }
  };
  const at = (e) => { const r = rail.current.getBoundingClientRect(); return min + Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * (max - min); };
  const end = (e) => { if (!drag.current) return; drag.current = false; host.current.classList.remove('dragging'); set(cur.current, true); };
  return (
    <span ref={host} class="slider" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value} aria-valuetext={String(format(value))} style={style}
      onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); host.current.setPointerCapture(e.pointerId); host.current.focus({ preventScroll: true }); drag.current = true; host.current.classList.add('dragging'); set(at(e)); }}
      onPointerMove={(e) => { if (drag.current) set(at(e)); }}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
      onKeyDown={(e) => {
        const big = (max - min) / 10, k = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big }[e.key];
        if (k != null) { e.preventDefault(); set(cur.current + k, true); } else if (e.key === 'Home') { e.preventDefault(); set(min, true); } else if (e.key === 'End') { e.preventDefault(); set(max, true); }
      }}>
      <span class="sl-rail" ref={rail}>
        <span class="sl-track"><span class="sl-fill" ref={fill} style={{ width: pct(value) + '%' }} /></span>
        <span class="sl-thumb" ref={thumb} style={{ left: pct(value) + '%' }} />
      </span>
      <output class="sl-out" ref={out} aria-hidden="true">{format(value)}</output>
    </span>
  );
}
