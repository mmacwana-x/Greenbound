// A standards line on a card that opens into a dropdown: type to search, tap a filter, tap a result to fill it.
// Your own wording still works: the first row offers to use exactly what you typed.
import { useEffect, useRef, useState } from 'preact/hooks';
import { STEELS, NGSS, PRACTICES, CROSSCUTTING, CORE_IDEAS, FIELDS, searchStandards } from './standards.js';
import { getState, settings as setS } from './store.js';
import { Icon } from './ui.jsx';

const rowsFor = (kind, lib) => kind === 'sep' ? PRACTICES.map((x) => [x, '', x, '', ''])
  : kind === 'ccc' ? CROSSCUTTING.map((x) => [x, '', x, '', ''])
  : kind === 'dci' ? CORE_IDEAS : lib === 'ngss' ? NGSS : STEELS;
export const stdValue = (kind, lib, r) => kind === 'std' ? (lib === 'ngss' ? `${r[0]}, ${r[2]}` : `STEELS ${r[0]}, ${r[1]}`) : kind === 'dci' ? `${r[0]} ${r[2]}` : r[0];

export function StdPicker({ kind, value, onChange, label, ph }) {
  const s = getState(), fw = s.settings.fw || {}, st = s.settings.stdFilter || {};
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [lib, setLib] = useState(st.tab === 'ngss' || !fw.steels ? 'ngss' : 'steels');
  const box = useRef(), input = useRef();
  const band = st.band || null, field = st.field || null;
  const remember = (p) => setS({ stdFilter: { ...st, ...p } });
  useEffect(() => {
    if (!open) return;
    setTimeout(() => input.current?.focus({ preventScroll: true }), 30);
    setTimeout(() => box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60);
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', away, true);
    return () => document.removeEventListener('pointerdown', away, true);
  }, [open]);
  const graded = kind === 'std', filtered = graded || kind === 'dci';
  const pool = rowsFor(kind, lib).filter((r) => (!graded || !band || r[3] === band) && (!filtered || !field || r[4] === field));
  const shown = searchStandards(pool, q).slice(0, 40);
  const pick = (v) => { onChange(v); setOpen(false); setQ(''); };
  const fields = FIELDS.filter(([k]) => (kind === 'std' && lib === 'steels') || k !== 'environment');
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    else if (e.key === 'Enter') { e.preventDefault(); if (shown[0]) pick(stdValue(kind, lib, shown[0])); else if (q.trim()) pick(q.trim()); }
  };
  if (!open) return (
    <button class={'std-pick' + (value ? '' : ' empty')} aria-label={`${label}: ${value || 'none'}. Choose`} aria-haspopup="listbox" onClick={() => setOpen(true)}>
      <span class="std-pick-v">{value || ph}</span><Icon d="chevDown" size={16} />
    </button>
  );
  return (
    <div class="std-drop pop-in" ref={box} role="dialog" aria-label={'Choose ' + label.toLowerCase()}>
      <div class="std-search sm">
        <Icon d="search" size={16} />
        <input ref={input} type="search" value={q} placeholder={kind === 'std' ? 'Search, like cells or energy' : 'Search'} aria-label={'Search ' + label.toLowerCase()} autocapitalize="off" autocorrect="off" spellcheck={false} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={onKey} />
        <button class="ib sm" aria-label="Close" onClick={() => setOpen(false)}><Icon d="x" size={16} /></button>
      </div>
      {kind === 'std' && (fw.steels !== false || fw.ngss !== false) && <div class="chips">
        {[['steels', 'PA STEELS'], ['ngss', 'NGSS']].map(([k, n]) => <button key={k} class="chip" aria-pressed={String(lib === k)} onClick={() => { setLib(k); remember({ tab: k }); }}>{n}</button>)}
        <span class="chip-sep" />
        {['6–8', '9–12'].map((b) => <button key={b} class="chip" aria-pressed={String(band === b)} aria-label={'Grades ' + b} onClick={() => remember({ band: band === b ? null : b })}>{b}</button>)}
      </div>}
      {filtered && <div class="chips">
        {fields.map(([k, n]) => <button key={k} class="chip" aria-pressed={String(field === k)} onClick={() => remember({ field: field === k ? null : k })}>{n}</button>)}
      </div>}
      <div class="std-list" role="listbox" aria-label={label}>
        {q.trim() && <button role="option" class="std-opt own" onClick={() => pick(q.trim())}><Icon d="pencil" size={14} /><span>Use “{q.trim()}”</span></button>}
        {shown.map((r) => {
          const v = stdValue(kind, lib, r), on = v === value;
          return (
            <button key={r[0]} role="option" aria-selected={String(on)} class="std-opt" onClick={() => pick(v)}>
              {r[1] && <span class="std-code">{kind === 'std' ? r[0] : r[0]}{r[3] && <span class="muted" style={{ marginLeft: 8 }}>{r[3]}</span>}</span>}
              <span class="std-body">{r[2]}</span>
              {on && <Icon d="check" size={16} />}
            </button>
          );
        })}
        {!shown.length && <span class="muted std-none">No match. Try a broader word, or clear a filter.</span>}
      </div>
      {value && <button class="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => pick('')}>Clear</button>}
    </div>
  );
}
