import { useRef, useState } from 'preact/hooks';
import { ui, updUnit, undo, redo, canUndo, canRedo, settings } from '../store.js';
import { Icon, toast } from '../ui.jsx';
import { STAGES, uid } from '../sample.js';

const TOOLS = [['select', 'Select and move', 'cursor'], ['pen', 'Pen', 'pen'], ['hl', 'Highlighter', 'highlighter'], ['erase', 'Eraser', 'eraser'], null, ['sticky', 'Sticky note', 'sticky'], ['node', 'Add card', 'node'], ['link', 'Connect cards', 'connect']];
const W = 666, BANDS = [0, 48, 304, 464];
const stageAt = (y) => (y < BANDS[2] ? 1 : y < BANDS[3] ? 2 : 3);
const path = (pts) => pts.length ? 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') : '';

export function MapView({ s, unit, t }) {
  const tool = s.ui.tool || 'select';
  const ubd = s.settings.ubd, lefty = s.settings.lefty;
  const [zoom, setZoom] = useState(1);
  const [drag, setDrag] = useState(null); // { id, kind:'item'|'sticky', dx, dy, x, y, moved }
  const [stroke, setStroke] = useState(null);
  const [linkFrom, setLinkFrom] = useState(null);
  const seenPen = useRef(false);
  const canvas = useRef();
  const H = Math.max(720, ...unit.items.map((i) => i.y + 140), ...unit.stickies.map((x) => x.y + 140));
  const byId = Object.fromEntries(unit.items.map((i) => [i.id, i]));
  const sel = s.ui.sel;
  const at = (e) => { const r = canvas.current.getBoundingClientRect(); return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; };
  const setTool = (id) => { ui({ tool: id }); setLinkFrom(null); };

  // Drawing: Apple Pencil always draws with pen tools; once a Pencil is seen, fingers scroll instead (palm rejection).
  const inkTool = tool === 'pen' || tool === 'hl' || tool === 'erase';
  const canDraw = (e) => e.pointerType === 'pen' ? (seenPen.current = true) : !seenPen.current;
  const onDown = (e) => {
    if (e.target.closest('[data-card],[data-sticky]') && !inkTool) return;
    if (inkTool && canDraw(e)) {
      e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
      if (tool === 'erase') { eraseAt(at(e)); setStroke({ erase: true }); return; }
      setStroke({ tool, pts: [at(e)] });
      return;
    }
    if (tool === 'sticky') { const [x, y] = at(e); const id = uid(); updUnit((u) => u.stickies.push({ id, x: x - 70, y: y - 30, text: '' }), { undoable: true }); setTool('select'); setTimeout(() => document.getElementById('st-' + id)?.focus(), 50); return; }
    if (tool === 'node') { const [x, y] = at(e); addCard(x, y); return; }
    if (tool === 'select') ui({ sel: null });
  };
  const onMove = (e) => {
    if (stroke) { if (stroke.erase) { eraseAt(at(e)); return; } setStroke((st) => ({ ...st, pts: [...st.pts, at(e)] })); return; }
    if (drag) { const [x, y] = at(e); setDrag((d) => ({ ...d, x: Math.max(0, Math.min(W - 60, x - d.dx)), y: Math.max(0, y - d.dy), moved: d.moved || Math.hypot(x - d.dx - d.x0, y - d.dy - d.y0) > 4 })); }
  };
  const onUp = () => {
    if (stroke && !stroke.erase && stroke.pts.length > 1) {
      const color = stroke.tool === 'hl' ? 'hl' : 'ink';
      updUnit((u) => u.ink.push({ id: uid(), color, w: stroke.tool === 'hl' ? 14 : 2.5, pts: stroke.pts.filter((_, i) => i % 2 === 0 || i === stroke.pts.length - 1) }), { undoable: true });
    }
    setStroke(null);
    if (drag) {
      if (drag.moved) updUnit((u) => { const o = drag.kind === 'item' ? u.items.find((i) => i.id === drag.id) : u.stickies.find((i) => i.id === drag.id); o.x = Math.round(drag.x); o.y = Math.round(drag.y); if (drag.kind === 'item') o.stage = stageAt(o.y + 20); }, { undoable: true });
      else if (drag.kind === 'item') ui({ sel: drag.id, insp: true, ins: 'details' });
      setDrag(null);
    }
  };
  const eraseAt = ([x, y]) => {
    const hit = unit.ink.find((st) => st.pts.some(([a, b]) => Math.hypot(a - x, b - y) < 12));
    if (hit) updUnit((u) => { u.ink = u.ink.filter((s) => s.id !== hit.id); }, { undoable: true });
  };
  const addCard = (x, y) => {
    const stage = stageAt(y);
    let code;
    if (stage === 3) { const n = Math.max(0, ...unit.items.filter((i) => /^L\d+$/.test(i.code)).map((i) => +i.code.slice(1))) + 1; code = 'L' + n; }
    else { let n = 1; while (unit.items.some((i) => i.code === 'C' + n)) n++; code = 'C' + n; }
    updUnit((u) => {
      u.items.push({ id: code, code, stage, x: Math.round(Math.max(0, Math.min(W - 196, x - 98))), y: Math.round(y - 24), w: stage === 3 ? 120 : 196, title: stage === 3 ? 'New lesson' : 'New card', std: '', sep: '', dci: '', ccc: '', align: '', note: '' });
      if (stage === 3) u.lessons[code] = { days: 1, agenda: [], main: 0, materials: [], safety: [], udl: { engagement: '', representation: '', expression: '' }, notes: '' };
    }, { undoable: true });
    ui({ sel: code, insp: true, ins: 'details', tool: 'select' });
  };
  const cardDown = (e, it) => {
    if (inkTool && canDraw(e)) return;
    e.stopPropagation();
    if (tool === 'link') {
      if (!linkFrom) { setLinkFrom(it.id); return; }
      if (linkFrom !== it.id) {
        const has = unit.links.some(([a, b]) => (a === linkFrom && b === it.id) || (a === it.id && b === linkFrom));
        updUnit((u) => { u.links = has ? u.links.filter(([a, b]) => !((a === linkFrom && b === it.id) || (a === it.id && b === linkFrom))) : [...u.links, [linkFrom, it.id]]; }, { undoable: true });
        toast(has ? 'Connection removed' : 'Cards connected', { label: 'Undo', run: undo });
      }
      setLinkFrom(null); return;
    }
    const [x, y] = at(e);
    canvas.current.setPointerCapture?.(e.pointerId);
    setDrag({ id: it.id, kind: 'item', dx: x - it.x, dy: y - it.y, x: it.x, y: it.y, x0: it.x, y0: it.y, moved: false });
  };
  const pos = (it) => (drag && drag.id === it.id ? { x: drag.x, y: drag.y } : it);
  const lines = unit.links.map(([a, b]) => {
    const A = byId[a], B = byId[b]; if (!A || !B) return null;
    const pa = pos(A), pb = pos(B);
    const top = pa.y <= pb.y ? [pa, A, pb, B] : [pb, B, pa, A];
    return <line key={a + b} x1={top[0].x + top[1].w / 2} y1={top[0].y + 64} x2={top[2].x + top[3].w / 2} y2={top[2].y} stroke="var(--line)" stroke-width="1.5" />;
  });

  return (
    <>
      <div class="scroll" style={{ touchAction: inkTool && !seenPen.current ? 'none' : 'auto' }}>
        <div style={{ width: W * zoom + 96, margin: '0 auto', padding: '24px 48px 160px' }}>
          <div ref={canvas} style={{ position: 'relative', width: W, height: H, transform: `scale(${zoom})`, transformOrigin: '0 0', touchAction: inkTool ? 'none' : 'manipulation', isolation: 'isolate', cursor: tool === 'select' ? 'default' : 'crosshair' }}
            onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            {[1, 2, 3].map((n) => (
              <div key={n} aria-hidden="true">
                <div style={{ position: 'absolute', left: -24, right: 0, top: BANDS[n] - 8, borderTop: '1px solid var(--rule)' }} />
                <span style={{ position: 'absolute', left: -28, top: BANDS[n] - 2, fontSize: 24, fontWeight: 300, color: 'var(--muted)' }}>{n}</span>
                <span style={{ position: 'absolute', left: 0, top: BANDS[n] - 26, fontSize: 12, fontWeight: 600, color: 'var(--muted)', background: 'var(--bg)', paddingRight: 6 }}>{STAGES[n]}</span>
              </div>
            ))}
            <svg width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }} aria-hidden="true">{lines}</svg>
            {unit.items.map((it) => {
              const p = pos(it); const focal = it.code === 'Q1'; const on = sel === it.id;
              const bg = focal ? 'var(--acc)' : 'var(--card)', fg = focal ? 'var(--onAcc)' : 'var(--text)';
              const off = focal ? 'rgba(127,127,127,.35)' : 'var(--off)';
              const dims = [it.sep && 'practice', it.dci && 'core idea', it.ccc && 'crosscutting concept'].filter(Boolean);
              return (
                <div key={it.id} data-card role="button" tabIndex={0} aria-label={`${it.title}. ${STAGES[it.stage]}. ${dims.length ? 'Has ' + dims.join(', ') : 'No standards parts yet'}`} aria-pressed={String(on)}
                  onPointerDown={(e) => cardDown(e, it)} onKeyDown={(e) => e.key === 'Enter' && ui({ sel: it.id, insp: true, ins: 'details' })}
                  style={{ position: 'absolute', left: p.x, top: p.y, width: it.w, minHeight: 64, padding: '10px 12px 12px', borderRadius: 12, background: bg, color: fg, border: `2px solid ${on || linkFrom === it.id ? 'var(--acc2)' : 'transparent'}`, display: 'flex', flexDirection: 'column', gap: 10, boxShadow: drag?.id === it.id ? '0 12px 32px rgba(0,0,0,.25)' : 'none', zIndex: drag?.id === it.id ? 3 : 1, touchAction: 'none' }}>
                  <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                    <span style={{ fontWeight: 600, fontSize: focal ? 19 : it.stage === 3 ? 13 : 15, lineHeight: 1.2, letterSpacing: '-0.015em' }}>{it.title}</span>
                    {ubd && <span class="mono" style={{ fontSize: 11, opacity: focal ? 1 : 0.6, flex: 'none' }}>{it.code}</span>}
                  </span>
                  <span style={{ display: 'flex', gap: 4, marginTop: 'auto' }} aria-hidden="true">
                    {[['sep', 'var(--B)'], ['dci', 'var(--O)'], ['ccc', 'var(--G)']].map(([k, c]) => <span key={k} style={{ flex: 1, height: 3, borderRadius: 2, background: it[k] ? (focal ? fg : c) : off }} />)}
                  </span>
                </div>
              );
            })}
            {unit.stickies.map((st) => {
              const p = drag?.id === st.id ? drag : st;
              return (
                <div key={st.id} data-sticky style={{ position: 'absolute', left: p.x, top: p.y, width: 150, minHeight: 64, padding: 10, background: 'var(--text)', color: 'var(--bg)', borderRadius: 4, transform: s.settings.motion ? 'none' : 'rotate(-2deg)', boxShadow: '0 6px 16px rgba(0,0,0,.18)', zIndex: 2, display: 'flex', flexDirection: 'column' }}>
                  <div style={{ height: 14, margin: '-6px -6px 4px', cursor: 'grab', touchAction: 'none', display: 'flex', justifyContent: 'flex-end' }} aria-label="Move sticky note" role="button"
                    onPointerDown={(e) => { if (tool !== 'select') return; e.stopPropagation(); const [x, y] = at(e); canvas.current.setPointerCapture(e.pointerId); setDrag({ id: st.id, kind: 'sticky', dx: x - st.x, dy: y - st.y, x: st.x, y: st.y, x0: st.x, y0: st.y, moved: false }); }}>
                    <button aria-label="Delete sticky note" onPointerDown={(e) => e.stopPropagation()} onClick={() => { updUnit((u) => { u.stickies = u.stickies.filter((x) => x.id !== st.id); }, { undoable: true }); toast('Sticky note deleted', { label: 'Undo', run: undo }); }} style={{ border: 'none', background: 'transparent', color: 'inherit', opacity: .6, padding: 0, width: 20, height: 20 }}>×</button>
                  </div>
                  <textarea id={'st-' + st.id} aria-label="Sticky note" class="hand" defaultValue={st.text} placeholder="Write here" onBlur={(e) => { const v = e.currentTarget.value; if (v !== st.text) updUnit((u) => { u.stickies.find((x) => x.id === st.id).text = v; }, { undoable: true }); }}
                    style={{ flex: 1, minHeight: 48, border: 'none', background: 'transparent', color: 'inherit', resize: 'none', outline: 'none', fontSize: 20, lineHeight: 1.1 }} />
                </div>
              );
            })}
            <svg width={W} height={H} style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 4 }} aria-hidden="true">
              {[...unit.ink, ...(stroke && !stroke.erase ? [{ id: 'live', color: stroke.tool === 'hl' ? 'hl' : 'ink', w: stroke.tool === 'hl' ? 14 : 2.5, pts: stroke.pts }] : [])].map((k) => (
                <path key={k.id} d={path(k.pts)} fill="none" stroke={k.color === 'hl' ? 'var(--hl)' : 'var(--ink)'} stroke-width={k.w} stroke-linecap="round" stroke-linejoin="round" style={k.color === 'hl' ? { mixBlendMode: 'multiply' } : null} />
              ))}
            </svg>
          </div>
        </div>
      </div>
      {linkFrom && <div class="float glass" role="status" style={{ top: 16, left: '50%', transform: 'translateX(-50%)', padding: '8px 16px', borderRadius: 999, fontSize: 13 }}>Now tap the card to connect it to. Tap a connected pair to remove the line.</div>}
      <div class="float vgroup glass" role="group" aria-label="Undo and redo" style={{ bottom: 16, [lefty ? 'right' : 'left']: 16 }}>
        <button class="ib" aria-label="Undo" disabled={!canUndo()} style={{ opacity: canUndo() ? 1 : .4 }} onClick={undo}><Icon d="undo" size={18} /></button>
        <button class="ib" aria-label="Redo" disabled={!canRedo()} style={{ opacity: canRedo() ? 1 : .4 }} onClick={redo}><Icon d="redo" size={18} /></button>
      </div>
      <div class="float toolbar glass" role="toolbar" aria-label="Map tools" style={{ bottom: 16, left: '50%', transform: 'translateX(-50%)' }}>
        {TOOLS.map((x, i) => x ? <button key={x[0]} class={'tb' + (x[0] === 'pen' ? ' ink' : '')} aria-label={x[1]} aria-pressed={String(tool === x[0])} onClick={() => setTool(x[0])}><Icon d={x[2]} size={18} /></button> : <span key={i} class="sep" />)}
      </div>
      <div class="float vgroup glass" role="group" aria-label="Zoom" style={{ bottom: 16, [lefty ? 'left' : 'right']: 16 }}>
        <button class="ib" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}><Icon d="plus" size={18} /></button>
        <button class="ib" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))}><Icon d="minus" size={18} /></button>
      </div>
    </>
  );
}
