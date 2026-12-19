// The unit map as an infinite whiteboard: pan with a finger, pinch to zoom, draw with Apple Pencil,
// lasso to select, then move, duplicate or delete anything: cards, sticky notes, ink and pictures.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ui, updUnit, undo, redo, canUndo, canRedo, settings as setS } from '../store.js';
import { inkPath, inkColor, isHl, PEN_COLORS, HL_COLORS, PEN_DEFAULTS } from '../ink.js';
import { Icon, toast, openContext } from '../ui.jsx';
import { STAGES, uid, blankLesson } from '../model.js';
import { fileUrl, saveFile, recognize } from '../files.js';
import { pickFile } from '../capture.jsx';

const TOOLS = [['select', 'Select and move', 'cursor'], ['pen', 'Pen', 'pen'], ['hl', 'Highlighter', 'highlighter'], ['erase', 'Eraser', 'eraser'], ['lasso', 'Lasso select', 'lasso'], null, ['sticky', 'Sticky note', 'sticky'], ['node', 'Add card', 'node'], ['image', 'Add a photo or scan', 'image'], ['link', 'Connect cards', 'connect']];
const BANDS = [0, 48, 304, 464];
const SPAN = 40000;
const stageAt = (y) => (y < BANDS[2] ? 1 : y < BANDS[3] ? 2 : 3);
const path = (pts) => (pts.length ? 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') : '');
const inPoly = ([x, y], poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const key = (type, id) => type + ':' + id;

function BoardImage({ img, sel, offset, onDown, onResize }) {
  const [src, setSrc] = useState(null);
  useEffect(() => { fileUrl(img.att).then(setSrc); }, [img.att]);
  return (
    <div data-obj={key('img', img.id)} onPointerDown={onDown} style={{ position: 'absolute', left: img.x + offset[0], top: img.y + offset[1], width: img.w, height: img.h, outline: sel ? '2px solid var(--acc2)' : 'none', outlineOffset: 2, borderRadius: 6, touchAction: 'none', zIndex: 1 }}>
      {src ? <img src={src} alt={img.name || 'Picture'} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 6, pointerEvents: 'none', boxShadow: '0 4px 16px rgba(0,0,0,.12)' }} /> : <div class="muted" style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--card)', borderRadius: 6, fontSize: 13 }}>Picture missing</div>}
      {sel && <div role="button" aria-label="Resize picture" onPointerDown={onResize} style={{ position: 'absolute', right: -14, bottom: -14, width: 28, height: 28, borderRadius: '50%', background: 'var(--acc2)', border: '3px solid var(--bg)', touchAction: 'none' }} />}
    </div>
  );
}

export function BoardView({ s, unit }) {
  const tool = s.ui.tool || 'select';
  const pen = { ...PEN_DEFAULTS, ...(s.settings.pen || {}) };
  const setPen = (patch) => setS({ pen: { ...pen, ...patch } });
  const [penPop, setPenPop] = useState(null);
  const ubd = s.settings.ubd, lefty = s.settings.lefty;
  const [cam, setCam] = useState(unit.cam || { x: 0, y: 0, z: 1 });
  const [sel, setSelRaw] = useState(new Set());
  const [quiet, setQuiet] = useState(false); // selected from a menu: the menu is the toolbar
  const setSel = (v) => { setQuiet(false); setSelRaw(v); };
  const [drag, setDrag] = useState(null); // { dx, dy, moved, keys, start:[x,y] } or { resize, id, w0, h0, start }
  const [stroke, setStroke] = useState(null);
  const [lasso, setLasso] = useState(null);
  const [linkFrom, setLinkFrom] = useState(null);
  const vp = useRef();
  const ptrs = useRef(new Map());
  const pinch = useRef(null);
  const pan = useRef(null);
  const seenPen = useRef(false);
  const camSave = useRef();

  useEffect(() => { setCam(unit.cam || { x: 0, y: 0, z: 1 }); setSel(new Set()); }, [unit.id]);
  useEffect(() => { clearTimeout(camSave.current); camSave.current = setTimeout(() => updUnit((u) => { u.cam = cam; }), 600); return () => clearTimeout(camSave.current); }, [cam.x, cam.y, cam.z]);
  useEffect(() => { if (!unit.cam || (unit.cam.x === 0 && unit.cam.y === 0 && unit.cam.z === 1)) fit(); }, [unit.id]);

  const world = (cx, cy) => { const r = vp.current.getBoundingClientRect(); return [(cx - r.left - cam.x) / cam.z, (cy - r.top - cam.y) / cam.z]; };
  const zoomAt = (cx, cy, nz) => setCam((c) => { const r = vp.current.getBoundingClientRect(); const z = Math.max(0.2, Math.min(3, nz)); const px = cx - r.left, py = cy - r.top; return { z, x: px - ((px - c.x) / c.z) * z, y: py - ((py - c.y) / c.z) * z }; });
  const fit = () => {
    const el = vp.current; if (!el) return;
    const xs = [], ys = [];
    unit.items.forEach((i) => { xs.push(i.x, i.x + i.w); ys.push(i.y, i.y + 80); });
    unit.stickies.forEach((i) => { xs.push(i.x, i.x + 150); ys.push(i.y, i.y + 90); });
    (unit.images || []).forEach((i) => { xs.push(i.x, i.x + i.w); ys.push(i.y, i.y + i.h); });
    unit.ink.forEach((k) => k.pts.forEach(([x, y]) => { xs.push(x); ys.push(y); }));
    if (!xs.length) { xs.push(0, 640); ys.push(0, 600); }
    const minX = Math.min(...xs) - 40, maxX = Math.max(...xs) + 40, minY = Math.min(...ys) - 40, maxY = Math.max(...ys) + 40;
    const W = el.clientWidth, H = el.clientHeight - 90;
    const z = Math.max(0.3, Math.min(1.2, W / (maxX - minX), H / (maxY - minY)));
    setCam({ z, x: (W - (maxX - minX) * z) / 2 - minX * z, y: 16 + (H - (maxY - minY) * z) / 2 - minY * z });
  };

  const inkTool = tool === 'pen' || tool === 'hl' || tool === 'erase';
  const isPen = (e) => e.pointerType === 'pen' && (seenPen.current = true);
  // Apple Pencil always draws. A finger draws only if you allow it (or before a Pencil has been seen, on Automatic);
  // otherwise a finger pans and pinches, so your palm and fingers never leave marks.
  const fingerDraws = () => pen.finger === 'on' || (pen.finger === 'auto' && !seenPen.current);
  const drawWith = (e) => (tool === 'pen' || tool === 'hl') ? (e.pointerType === 'pen' || e.pointerType === 'mouse' || fingerDraws()) : (e.pointerType === 'pen' && tool === 'select');
  // Pencil pressure jumps from sample to sample; easing it keeps the line's width smooth.
  const lastP = useRef(0.5);
  const pt = (e) => {
    const p = world(e.clientX, e.clientY);
    if (e.pointerType !== 'pen') return p;
    const raw = e.pressure || 0.5; lastP.current = lastP.current + (raw - lastP.current) * 0.35;
    return [p[0], p[1], Math.round(lastP.current * 100) / 100];
  };
  // Points closer than a pixel apart add noise, not detail.
  const addPts = (pts, more) => { const out = [...pts]; let last = out[out.length - 1]; for (const q of more) { if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) * cam.z >= 0.8) { out.push(q); last = q; } } return out; };
  const has = (t, id) => sel.has(key(t, id));
  const hitStroke = ([x, y]) => [...unit.ink].reverse().find((k) => k.pts.some(([a, b]) => Math.hypot(a - x, b - y) < 10 / cam.z + k.w / 2));

  /* ----- press and hold: select the thing and show its menu ----- */
  const hold = useRef(null);
  const boardMenu = (keys) => {
    const one = keys.size === 1 ? [...keys][0].split(/:(.+)/) : null;
    const it = one && one[0] === 'card' ? unit.items.find((i) => i.id === one[1]) : null;
    return [
      ...(it ? [['Details', 'inspector', () => ui({ sel: it.id, insp: true, ins: 'details' })], ...(/^L\d+$/.test(it.code) ? [['Open lesson', 'clock', () => ui({ view: 'lesson', sel: it.code })]] : []), null] : []),
      ['Duplicate', 'duplicate', () => duplicateSel(keys)],
      null,
      [keys.size > 1 ? `Delete ${keys.size} items` : 'Delete', 'trash', () => deleteSel(keys), { destructive: true }]
    ];
  };
  const elOf = (k) => vp.current?.querySelector(`[data-obj="${k}"]`);
  const cancelHold = () => { const H = hold.current; if (!H) return; clearTimeout(H.timer); H.keys.forEach((k) => elOf(k)?.classList.remove('holding')); if (!H.fired) hold.current = null; };
  const startHold = (e, keys) => {
    cancelHold();
    keys.forEach((k) => elOf(k)?.classList.add('holding'));
    const H = { x: e.clientX, y: e.clientY, keys, fired: false };
    H.timer = setTimeout(() => {
      H.fired = true; keys.forEach((k) => elOf(k)?.classList.remove('holding'));
      setDrag(null); pan.current = null; setSelRaw(keys); setQuiet(true);
      openContext(H.x, H.y, boardMenu(keys), keys.size > 1 ? `${keys.size} items` : 'Item');
    }, 450);
    hold.current = H;
  };
  const onContext = (e) => {
    e.preventDefault();
    const el = e.target.closest('[data-obj]');
    let keys = null;
    if (el) keys = sel.has(el.dataset.obj) ? sel : new Set([el.dataset.obj]);
    else { const k = hitStroke(world(e.clientX, e.clientY)); if (k) keys = new Set([key('ink', k.id)]); }
    if (!keys) return;
    setSelRaw(keys); setQuiet(true); openContext(e.clientX, e.clientY, boardMenu(keys));
  };

  /* ----- pointer handling on the whole board ----- */
  const onDown = (e) => {
    if (e.button === 2) return; // right-click opens the menu instead
    if (e.pointerType === 'pen') isPen(e);
    ptrs.current.set(e.pointerId, [e.clientX, e.clientY]);
    vp.current.setPointerCapture(e.pointerId);
    if (ptrs.current.size === 2) { // two fingers: pinch and pan, and cancel whatever one finger started
      cancelHold(); hold.current = null; setStroke(null); setLasso(null); setDrag(null); pan.current = null;
      const [a, b] = [...ptrs.current.values()];
      pinch.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cam };
      return;
    }
    const objEl = e.target.closest('[data-obj]');
    const p = world(e.clientX, e.clientY);
    if (penPop) setPenPop(null);
    if (tool === 'erase' && (e.pointerType === 'pen' || e.pointerType === 'mouse' || fingerDraws())) { eraseAt(p); setStroke({ erase: true }); return; }
    if (drawWith(e)) { lastP.current = e.pressure || 0.5; setStroke({ tool: tool === 'hl' ? 'hl' : (tool === 'select' ? 'pen' : 'pen'), pts: [pt(e)], p: e.pointerType === 'pen' }); return; }
    if (tool === 'lasso' && (e.pointerType === 'pen' || !seenPen.current || e.pointerType === 'mouse')) { setLasso([p]); return; }
    if (objEl && (tool === 'select' || tool === 'link')) { if (tool === 'select' && e.button === 0) { const k = objEl.dataset.obj; startHold(e, sel.has(k) ? sel : new Set([k])); } objDown(e, objEl.dataset.obj, p); return; }
    if (tool === 'select') {
      const k = hitStroke(p);
      if (k && e.button === 0) startHold(e, new Set([key('ink', k.id)]));
      if (k && e.pointerType !== 'touch') { setSel(new Set([key('ink', k.id)])); startDrag(new Set([key('ink', k.id)]), p); return; }
      if (k && e.pointerType === 'touch') { pan.current = { start: [e.clientX, e.clientY], cam, tapInk: k.id }; return; }
    }
    if (tool === 'sticky') { const id = uid(); updUnit((u) => u.stickies.push({ id, x: p[0] - 75, y: p[1] - 30, text: '' }), { undoable: true }); ui({ tool: 'select' }); setTimeout(() => document.getElementById('st-' + id)?.focus(), 60); return; }
    if (tool === 'node') { addCard(p); return; }
    if (tool === 'image') { addImage(p); return; }
    pan.current = { start: [e.clientX, e.clientY], cam, tap: true };
  };
  const onMove = (e) => {
    if (hold.current && !hold.current.fired && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 8) cancelHold();
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch.current && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()]; const P = pinch.current;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const r = vp.current.getBoundingClientRect(); const z = Math.max(0.2, Math.min(3, P.cam.z * d / P.d));
      const wx = (P.c[0] - r.left - P.cam.x) / P.cam.z, wy = (P.c[1] - r.top - P.cam.y) / P.cam.z;
      setCam({ z, x: c[0] - r.left - wx * z, y: c[1] - r.top - wy * z });
      return;
    }
    const p = world(e.clientX, e.clientY);
    if (stroke) { if (stroke.erase) { eraseAt(p); return; } const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; setStroke((st) => ({ ...st, pts: addPts(st.pts, evs.map(pt)) })); return; }
    if (lasso) { setLasso((l) => [...l, p]); return; }
    if (drag?.resize) { const dx = p[0] - drag.start[0], dy = p[1] - drag.start[1]; if (drag.kind === 'card') setDrag({ ...drag, w: Math.round(Math.max(120, Math.min(560, drag.w0 + dx))), h: Math.round(Math.max(56, Math.min(480, drag.h0 + dy))), moved: true }); else { const w = Math.max(60, drag.w0 + dx); setDrag({ ...drag, w, h: w * drag.h0 / drag.w0, moved: true }); } return; }
    if (drag) { const dx = p[0] - drag.start[0], dy = p[1] - drag.start[1]; setDrag({ ...drag, dx, dy, moved: drag.moved || Math.hypot(dx, dy) * cam.z > 5 }); return; }
    if (pan.current) { const P = pan.current; const dx = e.clientX - P.start[0], dy = e.clientY - P.start[1]; if (Math.hypot(dx, dy) > 4) { P.tap = false; P.tapInk = null; } setCam({ ...P.cam, x: P.cam.x + dx, y: P.cam.y + dy }); }
  };
  const onUp = (e) => {
    ptrs.current.delete(e.pointerId);
    if (hold.current?.fired) { hold.current = null; setDrag(null); pan.current = null; return; }
    cancelHold();
    if (pinch.current) { if (ptrs.current.size < 2) pinch.current = null; return; }
    if (stroke && !stroke.erase && stroke.pts.length > 1) {
      const hl = stroke.tool === 'hl', r1 = (v) => Math.round(v * 10) / 10;
      updUnit((u) => u.ink.push({ id: uid(), tool: stroke.tool, color: hl ? pen.hlColor : pen.color, w: hl ? pen.hlSize : pen.size, st: pen.stability, p: !!stroke.p && pen.pressure,
        pts: stroke.pts.map(([x, y, pr]) => (pr == null ? [r1(x), r1(y)] : [r1(x), r1(y), pr])) }), { undoable: true });
    }
    setStroke(null);
    if (lasso) { selectInside(lasso); setLasso(null); return; }
    if (drag) { endDrag(); return; }
    if (pan.current) { const P = pan.current; pan.current = null; if (P.tapInk) setSel(new Set([key('ink', P.tapInk)])); else if (P.tap) { setSel(new Set()); setLinkFrom(null); } }
  };
  const onWheel = (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoomAt(e.clientX, e.clientY, cam.z * Math.exp(-e.deltaY * 0.004));
    else setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }));
  };
  useEffect(() => {
    const el = vp.current; if (!el) return;
    el.addEventListener('wheel', onWheel, { passive: false });
    let g0 = null; // Safari trackpad pinch
    const gs = (e) => { e.preventDefault(); g0 = cam.z; };
    const gc = (e) => { e.preventDefault(); if (g0) zoomAt(e.clientX, e.clientY, g0 * e.scale); };
    el.addEventListener('gesturestart', gs); el.addEventListener('gesturechange', gc);
    return () => { el.removeEventListener('wheel', onWheel); el.removeEventListener('gesturestart', gs); el.removeEventListener('gesturechange', gc); };
  });

  /* ----- objects ----- */
  const objDown = (e, k, p) => {
    const [type, id] = k.split(/:(.+)/);
    if (tool === 'link' && type === 'card') {
      if (!linkFrom) { setLinkFrom(id); return; }
      if (linkFrom !== id) {
        const hasL = unit.links.some(([a, b]) => (a === linkFrom && b === id) || (a === id && b === linkFrom));
        updUnit((u) => { u.links = hasL ? u.links.filter(([a, b]) => !((a === linkFrom && b === id) || (a === id && b === linkFrom))) : [...u.links, [linkFrom, id]]; }, { undoable: true });
        toast(hasL ? 'Connection removed' : 'Cards connected', { label: 'Undo', run: undo });
      }
      setLinkFrom(null); return;
    }
    const group = sel.has(k) ? sel : new Set([k]);
    setSel(group);
    startDrag(group, p, k);
  };
  const startDrag = (keys, p, tapped) => setDrag({ keys, start: p, dx: 0, dy: 0, moved: false, tapped });
  const endDrag = () => {
    const d = drag; setDrag(null);
    if (d.resize) { if (d.moved) updUnit((u) => { const o = d.kind === 'card' ? u.items.find((x) => x.id === d.id) : u.images.find((x) => x.id === d.id); o.w = Math.round(d.w); o.h = Math.round(d.h); }, { undoable: true }); return; }
    if (!d.moved) {
      const [type, id] = (d.tapped || '').split(/:(.+)/);
      if (type === 'card') ui({ sel: id, insp: true, ins: 'details' });
      return;
    }
    const dx = Math.round(d.dx), dy = Math.round(d.dy);
    updUnit((u) => {
      for (const k of d.keys) {
        const [type, id] = k.split(/:(.+)/);
        const o = type === 'card' ? u.items.find((i) => i.id === id) : type === 'sticky' ? u.stickies.find((i) => i.id === id) : type === 'img' ? u.images.find((i) => i.id === id) : null;
        if (o) { o.x += dx; o.y += dy; if (type === 'card') o.stage = stageAt(o.y + 20); }
        if (type === 'ink') { const st = u.ink.find((i) => i.id === id); if (st) st.pts = st.pts.map(([x, y, ...r]) => [x + dx, y + dy, ...r]); }
      }
    }, { undoable: true });
  };
  const off = (type, id) => (drag && !drag.resize && drag.keys.has(key(type, id)) ? [drag.dx, drag.dy] : [0, 0]);
  const eraseAt = (p) => { const k = hitStroke(p); if (k) updUnit((u) => { u.ink = u.ink.filter((x) => x.id !== k.id); }, { undoable: true }); };
  const selectInside = (poly) => {
    if (poly.length < 3) return;
    const out = new Set();
    unit.items.forEach((i) => inPoly([i.x + i.w / 2, i.y + 32], poly) && out.add(key('card', i.id)));
    unit.stickies.forEach((i) => inPoly([i.x + 75, i.y + 40], poly) && out.add(key('sticky', i.id)));
    (unit.images || []).forEach((i) => inPoly([i.x + i.w / 2, i.y + i.h / 2], poly) && out.add(key('img', i.id)));
    unit.ink.forEach((k) => { const n = k.pts.filter((pt) => inPoly(pt, poly)).length; if (n > k.pts.length / 2) out.add(key('ink', k.id)); });
    setSel(out); ui({ tool: 'select' });
    if (out.size) toast(`${out.size} selected. Drag to move, or use the bar at the top.`);
  };
  const deleteSel = (keys = sel) => {
    if (!keys.size) return;
    const n = keys.size;
    updUnit((u) => {
      for (const k of keys) {
        const [type, id] = k.split(/:(.+)/);
        if (type === 'card') { const it = u.items.find((i) => i.id === id); u.items = u.items.filter((i) => i.id !== id); u.links = u.links.filter(([a, b]) => a !== id && b !== id); if (it) delete u.lessons[it.code]; }
        if (type === 'sticky') u.stickies = u.stickies.filter((i) => i.id !== id);
        if (type === 'img') u.images = u.images.filter((i) => i.id !== id);
        if (type === 'ink') u.ink = u.ink.filter((i) => i.id !== id);
      }
    }, { undoable: true });
    setSel(new Set()); ui({ sel: null });
    toast(n === 1 ? 'Deleted' : `${n} items deleted`, { label: 'Undo', run: undo });
  };
  const duplicateSel = (keys = sel) => {
    const out = new Set();
    updUnit((u) => {
      for (const k of keys) {
        const [type, id] = k.split(/:(.+)/);
        if (type === 'sticky') { const o = u.stickies.find((i) => i.id === id); const c = { ...o, id: uid(), x: o.x + 24, y: o.y + 24 }; u.stickies.push(c); out.add(key('sticky', c.id)); }
        if (type === 'img') { const o = u.images.find((i) => i.id === id); const c = { ...o, id: uid(), x: o.x + 24, y: o.y + 24 }; u.images.push(c); out.add(key('img', c.id)); }
        if (type === 'ink') { const o = u.ink.find((i) => i.id === id); const c = { ...o, id: uid(), pts: o.pts.map(([x, y, ...r]) => [x + 24, y + 24, ...r]) }; u.ink.push(c); out.add(key('ink', c.id)); }
        if (type === 'card') {
          const o = u.items.find((i) => i.id === id); const lesson = /^L\d+$/.test(o.code);
          let code; if (lesson) code = 'L' + (Math.max(0, ...u.items.filter((i) => /^L\d+$/.test(i.code)).map((i) => +i.code.slice(1))) + 1); else { let n = 1; while (u.items.some((i) => i.code === 'C' + n)) n++; code = 'C' + n; }
          u.items.push({ ...o, id: code, code, x: o.x + 24, y: o.y + 24 }); if (lesson) u.lessons[code] = structuredClone(u.lessons[o.code] || blankLesson()); out.add(key('card', code));
        }
      }
    }, { undoable: true });
    setSel(out); toast('Duplicated', { label: 'Undo', run: undo });
  };
  useEffect(() => {
    const k = (e) => { if (/INPUT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable) return; if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) { e.preventDefault(); deleteSel(); } if (e.key === 'Escape') setSel(new Set()); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  const addCard = ([x, y]) => {
    const stage = stageAt(y);
    let code;
    if (stage === 3) code = 'L' + (Math.max(0, ...unit.items.filter((i) => /^L\d+$/.test(i.code)).map((i) => +i.code.slice(1))) + 1);
    else { let n = 1; while (unit.items.some((i) => i.code === 'C' + n)) n++; code = 'C' + n; }
    updUnit((u) => {
      u.items.push({ id: code, code, stage, x: Math.round(x - 98), y: Math.round(y - 24), w: stage === 3 ? 120 : 196, title: stage === 3 ? 'New lesson' : 'New card', std: '', sep: '', dci: '', ccc: '', align: '', note: '' });
      if (stage === 3) u.lessons[code] = blankLesson();
    }, { undoable: true });
    ui({ sel: code, insp: true, ins: 'details', tool: 'select' });
  };
  const addImage = async ([x, y]) => {
    const f = await pickFile('image/*'); if (!f) return;
    const att = await saveFile(f, f.name || 'Picture');
    const im = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = URL.createObjectURL(f); });
    const w = 280, h = im ? Math.round(w * im.naturalHeight / im.naturalWidth) : 200;
    const id = uid();
    updUnit((u) => { (u.images ||= []).push({ id, att, name: f.name || 'Picture', x: Math.round(x - w / 2), y: Math.round(y - h / 2), w, h }); }, { undoable: true });
    ui({ tool: 'select' }); setSel(new Set([key('img', id)]));
    if (navigator.onLine) recognize(att).catch(() => {});
  };

  const byId = Object.fromEntries(unit.items.map((i) => [i.id, i]));
  const pos = (it) => { const o = off('card', it.id); return { x: it.x + o[0], y: it.y + o[1] }; };
  const vis = { left: -cam.x / cam.z };
  let grid = 24 * cam.z; while (grid < 16) grid *= 2; while (grid > 48) grid /= 2; // dots stay evenly spaced at any zoom

  return (
    <>
      <div ref={vp} class="board" style={{ backgroundSize: `${grid}px ${grid}px`, backgroundPosition: `${cam.x}px ${cam.y}px`, cursor: tool === 'select' ? (pan.current ? 'grabbing' : 'default') : 'crosshair' }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onContextMenu={onContext}
        role="application" aria-label="Unit whiteboard. Drag to pan, pinch to zoom.">
        <div style={{ position: 'absolute', left: 0, top: 0, transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`, transformOrigin: '0 0' }}>
          {[1, 2, 3].map((n) => (
            <div key={n} aria-hidden="true">
              <div style={{ position: 'absolute', left: -SPAN, width: SPAN * 2, top: BANDS[n] - 8, borderTop: '1px solid var(--rule)' }} />
              <span style={{ position: 'absolute', left: vis.left + 16 / cam.z, top: BANDS[n] - 8 - 24 / cam.z, fontSize: 13 / cam.z, fontWeight: 600, color: 'var(--muted)', background: 'var(--bg)', padding: `${2 / cam.z}px ${6 / cam.z}px ${2 / cam.z}px 0`, whiteSpace: 'nowrap', lineHeight: 1.3 }}><span style={{ fontWeight: 300, fontSize: 17 / cam.z, marginRight: 6 / cam.z }}>{n}</span>{STAGES[n]}</span>
            </div>
          ))}
          <svg width="1" height="1" style={{ position: 'absolute', overflow: 'visible', pointerEvents: 'none' }} aria-hidden="true">
            {unit.links.map(([a, b]) => {
              const A = byId[a], B = byId[b]; if (!A || !B) return null;
              const pa = pos(A), pb = pos(B); const top = pa.y <= pb.y ? [pa, A, pb, B] : [pb, B, pa, A];
              return <line key={a + b} x1={top[0].x + top[1].w / 2} y1={top[0].y + (top[1].h || 64)} x2={top[2].x + top[3].w / 2} y2={top[2].y} stroke="var(--line)" stroke-width="1.5" />;
            })}
          </svg>
          {(unit.images || []).map((im) => <BoardImage key={im.id} img={drag?.resize && drag.id === im.id ? { ...im, w: drag.w, h: drag.h } : im} sel={has('img', im.id)} offset={off('img', im.id)}
            onDown={() => {}} onResize={(e) => { e.stopPropagation(); vp.current.setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, [e.clientX, e.clientY]); setDrag({ resize: true, id: im.id, w0: im.w, h0: im.h, w: im.w, h: im.h, start: world(e.clientX, e.clientY), moved: false }); }} />)}
          {unit.items.map((it) => {
            const p = pos(it); const focal = it.code === 'Q1'; const on = has('card', it.id) || s.ui.sel === it.id;
            const rz = drag?.resize && drag.kind === 'card' && drag.id === it.id; const cw = rz ? drag.w : it.w, ch = rz ? drag.h : it.h;
            const bg = focal ? 'var(--acc)' : 'var(--card)', fg = focal ? 'var(--onAcc)' : 'var(--text)';
            const dims = [it.sep && 'practice', it.dci && 'core idea', it.ccc && 'crosscutting concept'].filter(Boolean);
            return (
              <div key={it.id} data-obj={key('card', it.id)} role="button" tabIndex={0} aria-label={`${it.title}. ${STAGES[it.stage]}. ${dims.length ? 'Has ' + dims.join(', ') : 'No standards parts yet'}`} aria-pressed={String(on)}
                onKeyDown={(e) => e.key === 'Enter' && ui({ sel: it.id, insp: true, ins: 'details' })}
                class="card-obj" style={{ left: p.x, top: p.y, width: cw, minHeight: ch || undefined, background: bg, color: fg, borderColor: on || linkFrom === it.id ? 'var(--acc2)' : 'transparent', boxShadow: drag?.keys?.has(key('card', it.id)) && drag.moved ? '0 12px 32px rgba(0,0,0,.25)' : 'none' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                  <span style={{ fontWeight: 600, fontSize: focal ? 19 : it.stage === 3 ? 13 : 15, lineHeight: 1.2, letterSpacing: '-0.015em' }}>{it.title}</span>
                  {ubd && <span class="mono" style={{ fontSize: 11, opacity: focal ? 1 : 0.6, flex: 'none' }}>{it.code}</span>}
                </span>
                <span style={{ display: 'flex', gap: 4, marginTop: 'auto' }} aria-hidden="true">
                  {[['sep', 'var(--B)'], ['dci', 'var(--O)'], ['ccc', 'var(--G)']].map(([k, c]) => <span key={k} style={{ flex: 1, height: 3, borderRadius: 2, background: it[k] ? (focal ? fg : c) : focal ? 'rgba(127,127,127,.35)' : 'var(--off)' }} />)}
                </span>
                {has('card', it.id) && sel.size === 1 && !quiet && <span class="rz-handle" role="button" aria-label={'Resize ' + it.title} onPointerDown={(e) => { e.stopPropagation(); if (e.button > 0) return; vp.current.setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, [e.clientX, e.clientY]); const el = e.currentTarget.parentElement; setDrag({ resize: true, kind: 'card', id: it.id, w0: it.w, h0: it.h || el.offsetHeight, w: it.w, h: it.h || el.offsetHeight, start: world(e.clientX, e.clientY), moved: false }); }} />}
              </div>
            );
          })}
          {unit.stickies.map((st) => {
            const o = off('sticky', st.id); const on = has('sticky', st.id);
            return (
              <div key={st.id} data-obj={key('sticky', st.id)} class="sticky-obj" style={{ left: st.x + o[0], top: st.y + o[1], transform: s.settings.motion ? 'none' : 'rotate(-2deg)', outline: on ? '2px solid var(--acc2)' : 'none' }}>
                <div class="grip" aria-hidden="true" />
                <textarea id={'st-' + st.id} aria-label="Sticky note" class="hand" defaultValue={st.text} placeholder="Write here" onPointerDown={(e) => { e.stopPropagation(); if (e.button === 0) startHold(e, new Set([key('sticky', st.id)])); }}
                  onBlur={(e) => { const v = e.currentTarget.value; if (v !== st.text) updUnit((u) => { u.stickies.find((x) => x.id === st.id).text = v; }, { undoable: true }); }} />
              </div>
            );
          })}
        </div>
        {/* Ink sits in its own full-size layer, drawn at the screen's resolution, so it stays sharp at any zoom */}
        <svg class="ink-layer" aria-hidden="true">
          <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.z})`}>
            {[...unit.ink, ...(stroke && !stroke.erase ? [{ id: 'live', tool: stroke.tool, color: stroke.tool === 'hl' ? pen.hlColor : pen.color, w: stroke.tool === 'hl' ? pen.hlSize : pen.size, st: pen.stability, p: !!stroke.p && pen.pressure, pts: stroke.pts }] : [])].map((k) => {
              const o = off('ink', k.id); const on = has('ink', k.id); const d = inkPath(k, k.id === 'live');
              return (
                <g key={k.id} transform={`translate(${o[0]} ${o[1]})`}>
                  {on && <path d={d} fill="none" stroke="var(--acc2)" stroke-opacity=".55" stroke-width={10 / cam.z} stroke-linejoin="round" />}
                  {/* A hairline stroke of the same ink seals any pinch in the outline, so lines never look dashed */}
                  <path d={d} fill={inkColor(k)} fill-opacity={isHl(k) ? 0.4 : 1} stroke={isHl(k) ? 'none' : inkColor(k)} stroke-width={isHl(k) ? 0 : Math.max(0.6, 1 / cam.z)} stroke-linejoin="round" />
                </g>
              );
            })}
            {lasso && <path d={path(lasso) + 'Z'} fill="var(--acc2)" fill-opacity=".08" stroke="var(--text)" stroke-width={1.5 / cam.z} stroke-dasharray={`${6 / cam.z} ${5 / cam.z}`} />}
          </g>
        </svg>
      </div>

      {sel.size > 0 && !quiet && (
        <div class="float toolbar glass pop-in" role="toolbar" aria-label="Selection" style={{ top: 16, left: '50%', transform: 'translateX(-50%)', paddingLeft: 16 }}>
          <span style={{ fontSize: 13, fontWeight: 600, marginRight: 8 }}>{sel.size} selected</span>
          <button class="tb" aria-label="Duplicate selection" onClick={() => duplicateSel()}><Icon d="duplicate" size={18} /></button>
          <button class="tb danger" aria-label="Delete selection" onClick={() => deleteSel()}><Icon d="trash" size={18} /></button>
          <span class="sep" />
          <button class="tb" aria-label="Done" title="Done" onClick={() => setSel(new Set())}><Icon d="check" size={18} /></button>
        </div>
      )}
      {linkFrom && <div class="float glass pop-in" role="status" style={{ top: 16, left: '50%', transform: 'translateX(-50%)', padding: '10px 16px', borderRadius: 12, fontSize: 13 }}>Now tap the card to connect to. Tap a connected pair to remove the line.</div>}
      {!unit.items.length && !unit.stickies.length && !unit.ink.length && !(unit.images || []).length && <div class="float empty" style={{ inset: 0, pointerEvents: 'none' }}><Icon d="map" size={28} /><span>An empty board. Draw with Apple Pencil, or pick a tool below.</span></div>}

      <div class="float vgroup glass" role="group" aria-label="Undo and redo" style={{ bottom: 16, [lefty ? 'right' : 'left']: 16 }}>
        <button class="ib" aria-label="Undo" disabled={!canUndo()} style={{ opacity: canUndo() ? 1 : 0.4 }} onClick={undo}><Icon d="undo" size={18} /></button>
        <button class="ib" aria-label="Redo" disabled={!canRedo()} style={{ opacity: canRedo() ? 1 : 0.4 }} onClick={redo}><Icon d="redo" size={18} /></button>
      </div>
      <div class="float toolbar glass" role="toolbar" aria-label="Whiteboard tools" style={{ bottom: 16, left: '50%', transform: 'translateX(-50%)' }}>
        {TOOLS.map((x, i) => x ? <button key={x[0]} class={'tb' + (x[0] === 'pen' ? ' ink' : '')} aria-label={(x[0] === 'pen' || x[0] === 'hl') && tool === x[0] ? x[1] + ' settings' : x[1]} title={x[1]} aria-pressed={String(tool === x[0])} aria-expanded={x[0] === 'pen' || x[0] === 'hl' ? String(penPop === x[0]) : undefined}
          onClick={() => { if ((x[0] === 'pen' || x[0] === 'hl') && tool === x[0]) { setPenPop(penPop === x[0] ? null : x[0]); return; } setPenPop(null); ui({ tool: x[0] }); setLinkFrom(null); }}>
          <Icon d={x[2]} size={18} />{(x[0] === 'pen' || x[0] === 'hl') && <span class="tb-swatch" style={{ background: inkColor({ color: x[0] === 'pen' ? pen.color : pen.hlColor }) }} />}</button> : <span key={i} class="sep" />)}
      </div>
      {penPop && <PenSettings kind={penPop} pen={pen} setPen={setPen} onClose={() => setPenPop(null)} />}
      <div class="float vgroup glass" role="group" aria-label="Zoom" style={{ bottom: 16, [lefty ? 'left' : 'right']: 16 }}>
        <button class="ib" aria-label="Zoom in" onClick={() => { const r = vp.current.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, cam.z * 1.2); }}><Icon d="plus" size={18} /></button>
        <button class="ib" aria-label="Zoom out" onClick={() => { const r = vp.current.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, cam.z / 1.2); }}><Icon d="minus" size={18} /></button>
        <button class="ib" aria-label="Fit everything on screen" onClick={fit}><Icon d="fit" size={18} /></button>
      </div>
      <span class="sr" aria-live="polite">{Math.round(cam.z * 100)}% zoom</span>
    </>
  );
}

// Pen and highlighter settings: color, thickness, stability and pressure, with a live sample.
function PenSettings({ kind, pen, setPen, onClose }) {
  const hl = kind === 'hl';
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const colors = hl ? HL_COLORS : PEN_COLORS;
  const cur = hl ? pen.hlColor : pen.color, size = hl ? pen.hlSize : pen.size;
  const sample = { id: 'sample', tool: kind, color: cur, w: size, st: pen.stability, p: !hl && pen.pressure, pts: Array.from({ length: 40 }, (_, i) => [12 + i * 5.6, 28 + Math.sin(i / 6) * 12, hl ? 0.5 : 0.25 + 0.65 * Math.sin((i / 39) * Math.PI)]) };
  return (
    <div class="float glass pen-pop pop-in" role="dialog" aria-label={hl ? 'Highlighter settings' : 'Pen settings'}>
      <svg class="pen-sample" viewBox="0 0 248 56" aria-hidden="true"><path d={inkPath(sample, true)} fill={inkColor(sample)} fill-opacity={hl ? 0.4 : 1} /></svg>
      <div class="swatches" role="radiogroup" aria-label="Color">
        {colors.map(([c, n]) => <button key={c} role="radio" aria-label={n} aria-checked={String(cur === c)} style={{ background: inkColor({ color: c }) }} onClick={() => setPen(hl ? { hlColor: c } : { color: c })} />)}
      </div>
      <label class="slider-row"><span>Thickness</span><input type="range" min={hl ? 8 : 1} max={hl ? 36 : 14} step="0.5" value={size} onInput={(e) => setPen(hl ? { hlSize: +e.currentTarget.value } : { size: +e.currentTarget.value })} /><span class="num">{size}</span></label>
      {!hl && <>
        <label class="slider-row"><span>Stability</span><input type="range" min="0" max="0.9" step="0.05" value={pen.stability} onInput={(e) => setPen({ stability: +e.currentTarget.value })} /><span class="num">{Math.round(pen.stability * 100)}</span></label>
        <label class="slider-row"><span>Pressure</span><span style={{ flex: 1 }} /><button class="switch" role="switch" aria-checked={String(pen.pressure)} aria-label="Pressure changes thickness" onClick={() => setPen({ pressure: !pen.pressure })}><span /></button></label>
      </>}
    </div>
  );
}
