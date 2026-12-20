// A Liquid Glass tab bar, after iOS 26: a glass lens sits under the current page, slides and stretches
// to the next one, lifts while you press, and follows your finger if you drag along the bar.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './ui.jsx';

const reduced = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

export function LiquidTabs({ items, current, onPick, label, stacked = false, labels = 'selected', size = 18, scroll = false }) {
  const bar = useRef(), lensEl = useRef(), downAt = useRef(null), last = useRef(current);
  const [lens, setLens] = useState(null);
  const [drag, setDrag] = useState(null); // lens left while dragging
  const [pressed, setPressed] = useState(false);

  const place = () => {
    const el = bar.current?.querySelector(`[data-id="${CSS.escape(current || '')}"]`);
    setLens(el ? { x: el.offsetLeft, w: el.offsetWidth } : null);
  };
  useLayoutEffect(place, [current, items.map((i) => i[0]).join()]);
  // A scrolling bar brings the current page into view; swipe it to see the rest.
  useEffect(() => { if (scroll) bar.current?.querySelector(`[data-id="${CSS.escape(current || '')}"]`)?.scrollIntoView({ inline: 'nearest', block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); }, [current]);
  useEffect(() => { const ro = new ResizeObserver(place); ro.observe(bar.current); return () => ro.disconnect(); }, [current]);
  // The stretch: the lens squashes as it travels, like a drop of liquid.
  useEffect(() => {
    if (last.current === current) return;
    last.current = current;
    if (!lensEl.current || reduced() || drag != null) return;
    lensEl.current.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(1.16,.84)', offset: 0.35 }, { transform: 'scale(.97,1.03)', offset: 0.7 }, { transform: 'scale(1,1)' }], { duration: 460, easing: 'ease-out' });
  }, [current]);

  const tabs = () => [...bar.current.querySelectorAll('[data-id]')];
  const down = (e) => {
    if (e.button > 0 || scroll) return;
    downAt.current = { x: e.clientX, id: e.pointerId, moved: false };
    setPressed(true);
  };
  const move = (e) => {
    const d = downAt.current; if (!d || d.id !== e.pointerId || !lens) return;
    if (!d.moved && Math.abs(e.clientX - d.x) < 8) return;
    if (!d.moved) { d.moved = true; bar.current.setPointerCapture(e.pointerId); }
    const r = bar.current.getBoundingClientRect();
    const x = Math.max(4, Math.min(r.width - lens.w - 4, e.clientX - r.left - lens.w / 2));
    setDrag(x);
  };
  const up = (e) => {
    const d = downAt.current; downAt.current = null; setPressed(false);
    if (!d || !d.moved) return;
    // Drop on the nearest page.
    const r = bar.current.getBoundingClientRect(), cx = e.clientX - r.left;
    let best = null, dist = Infinity;
    for (const t of tabs()) { const c = t.offsetLeft + t.offsetWidth / 2; if (Math.abs(c - cx) < dist) { dist = Math.abs(c - cx); best = t.dataset.id; } }
    setDrag(null);
    if (best && best !== current) onPick(best);
  };
  const cancel = () => { downAt.current = null; setPressed(false); setDrag(null); };

  // Arrow keys move between pages, like a native tab bar.
  const key = (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const ids = items.map((i) => i[0]); const i = ids.indexOf(current);
    const n = ids[(i + (e.key === 'ArrowRight' ? 1 : ids.length - 1)) % ids.length];
    e.preventDefault(); onPick(n); requestAnimationFrame(() => bar.current.querySelector(`[data-id="${n}"]`)?.focus());
  };

  return (
    <div ref={bar} class={'liquid' + (stacked ? ' stacked' : '') + (scroll ? ' scroll' : '') + (pressed ? ' pressed' : '') + (drag != null ? ' dragging' : '')} role="tablist" aria-label={label}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel} onKeyDown={key}>
      {lens && <span ref={lensEl} class="liquid-lens" aria-hidden="true" style={{ left: (drag ?? lens.x) + 'px', width: lens.w + 'px' }} />}
      {items.map(([id, name, d, extra]) => {
        const on = id === current;
        return (
          <button key={id} data-id={id} class="lq" role="tab" aria-selected={String(on)} tabIndex={on ? 0 : -1} aria-label={name} title={extra?.title || name}
            onClick={() => onPick(id)}>
            <Icon d={d} size={size} />{(labels === 'all' || (labels === 'selected' && on)) && <span class="lq-label">{name}</span>}
          </button>
        );
      })}
    </div>
  );
}

// One button that holds every other function. Sections open one at a time, like an accordion.
export function FnMenu({ sections, quick, label = 'Menu', icon = 'apps', badge, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const [sec, setSec] = useState(() => { try { return localStorage.getItem('gb-fn-sec') || sections[0]?.id; } catch { return sections[0]?.id; } });
  const wrap = useRef();
  useEffect(() => {
    if (!open) return;
    const off = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', off, true); addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', off, true); removeEventListener('keydown', esc); };
  }, [open]);
  const pick = (id) => { const n = sec === id ? null : id; setSec(n); try { localStorage.setItem('gb-fn-sec', n || ''); } catch {} };
  const run = (f) => () => { setOpen(false); f(); };
  return (
    <div class="fn" ref={wrap}>
      <button class={'fn-btn glass-cap' + (open ? ' on' : '')} aria-label={label} aria-haspopup="true" aria-expanded={String(open)} title={label} onClick={() => setOpen(!open)}>
        <Icon d={icon} size={20} />{badge && <span class={'fn-badge ' + badge} aria-hidden="true" />}
      </button>
      {open && (
        <div class="fn-panel" role="menu" aria-label={label} style={{ [align]: 0 }}>
          {quick?.length > 0 && (
            <div class="fn-quick">
              {quick.map(([name, d, f, opt]) => <button key={name} class="fn-tile" role="menuitem" aria-label={name} title={name} disabled={opt?.disabled} onClick={run(f)}><Icon d={d} size={20} /></button>)}
            </div>
          )}
          {sections.map((x) => {
            const isOpen = sec === x.id;
            return (
              <section key={x.id} class={'fn-sec' + (isOpen ? ' open' : '')}>
                <button class="fn-head" aria-expanded={String(isOpen)} onClick={() => pick(x.id)}>
                  <Icon d={x.icon} size={18} /><span style={{ flex: 1 }}>{x.name}</span>
                  {x.status && <span class={'fn-status ' + (x.tone || '')}>{x.status}</span>}
                  <span class="fn-chev" aria-hidden="true"><Icon d="chevDown" size={16} /></span>
                </button>
                <div class="fn-body"><div>
                  {x.items.map(([name, d, f, opt]) => (
                    <button key={name} class="fn-item" role={opt && 'checked' in opt ? 'menuitemcheckbox' : 'menuitem'} aria-checked={opt && 'checked' in opt ? String(opt.checked) : undefined} disabled={opt?.disabled} onClick={opt?.keep ? f : run(f)}>
                      <Icon d={d} size={18} /><span style={{ flex: 1 }}>{name}</span>{opt?.checked && <Icon d="check" size={16} />}
                    </button>
                  ))}
                </div></div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
