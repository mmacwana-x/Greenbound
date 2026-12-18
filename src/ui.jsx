// Small shared pieces: icons, switches, dialogs, editable text, toast.
import { useEffect, useRef, useState } from 'preact/hooks';
import { IC } from './icons.js';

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

export function Dialog({ title, onClose, width = 600, children, wide }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div class="scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="dialog" role="dialog" aria-modal="true" aria-label={title} style={{ width }}>
        {!wide && <div class="dh"><h2>{title}</h2><button class="ib quiet" style={{ background: 'var(--card)' }} aria-label="Close" onClick={onClose}><Icon d="x" size={16} /></button></div>}
        {wide ? children : <div class="db">{children}</div>}
      </div>
    </div>
  );
}

// Rich text that saves its HTML when you stop typing. Doesn't re-render while focused, so the cursor stays put.
export function Editable({ html, onChange, ph, style, class: cls = '', label, single }) {
  const ref = useRef();
  const focused = useRef(false);
  useEffect(() => { if (ref.current && !focused.current && ref.current.innerHTML !== (html || '')) ref.current.innerHTML = html || ''; }, [html]);
  const commit = () => { if (ref.current) onChange(ref.current.innerHTML.replace(/<br>$/, '')); };
  return (
    <div ref={ref} class={'ed ' + cls} style={style} contentEditable data-ph={ph} role="textbox" aria-label={label || ph} aria-multiline={single ? 'false' : 'true'}
      onFocus={() => { focused.current = true; }}
      onBlur={() => { focused.current = false; commit(); }}
      onInput={debounce(commit, 500)}
      onKeyDown={(e) => { if (single && e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
      onClick={(e) => {
        const li = e.target.closest && e.target.closest('ul.check li');
        if (li && e.offsetX < 28) { li.classList.toggle('done'); commit(); }
      }} />
  );
}

function debounce(f, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; }

// Plain text field that saves on blur.
export function Field({ value, onChange, ph, class: cls = '', style, label, type = 'text' }) {
  const [v, setV] = useState(value ?? '');
  useEffect(() => setV(value ?? ''), [value]);
  return <input class={'field ' + cls} style={style} type={type} value={v} placeholder={ph} aria-label={label || ph}
    onInput={(e) => setV(e.currentTarget.value)} onBlur={() => { if (v !== value) onChange(type === 'number' ? Number(v) : v); }}
    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

let toastSet = null;
export function Toast() {
  const [t, setT] = useState(null);
  toastSet = setT;
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), t.ms || 4000); return () => clearTimeout(h); }, [t]);
  if (!t) return null;
  return <div class="toast" role="status"><span>{t.text}</span>{t.action && <button onClick={() => { t.action.run(); setT(null); }}>{t.action.label}</button>}</div>;
}
export const toast = (text, action, ms) => toastSet && toastSet({ text, action, ms, k: Math.random() });
