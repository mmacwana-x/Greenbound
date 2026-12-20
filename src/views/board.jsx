// The unit map as an infinite whiteboard: pan with a finger, pinch to zoom, draw with Apple Pencil.
// Draw a shape and hold to snap it clean. Lasso anything to move, scale, recolor, tidy, turn into text,
// make a review card or save as an element. Tape hides answers; the laser points without leaving a mark.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ui, updUnit as updUnitStore, update, undo, redo, canUndo, canRedo, settings as setS } from '../store.js';
import { inkPath, inkColor, isHl, PEN_COLORS, HL_COLORS, PEN_DEFAULTS } from '../ink.js';
import { recognizeShape, eraseFrom, strokeHit, restyle, scaleStrokes, strokesBox } from '../ink-tools.js';
import { SelectionBar, EraserPop, LassoPop, ElementsPop, placeElement, saveElement, makeCard, inkToText, TextResult, useLaser, LaserTrail, TapeDefs, TAPE_FILL } from '../inkui.jsx';
import { useRecorder, Playback, ghosted } from '../audio.jsx';
import { Icon, toast, openContext, Slider, Menu } from '../ui.jsx';
import { PlanPrompts } from './prompts.jsx';
import { STAGES, uid, blankLesson, addLesson } from '../model.js';
import { fileUrl, saveFile, recognize } from '../files.js';
import { pickFile } from '../capture.jsx';

const TOOLS = [['select', 'Select and move', 'cursor'], ['pen', 'Pen', 'pen'], ['hl', 'Highlighter', 'highlighter'], ['erase', 'Eraser', 'eraser'], ['lasso', 'Lasso select', 'lasso'], ['tape', 'Tape, to hide answers', 'tape'], ['laser', 'Laser pointer', 'laser'], null, ['elements', 'Elements', 'element'], ['link', 'Connect cards', 'connect']];
const BANDS = [0, 48, 304, 464];
const SPAN = 40000;
const SNAP = 8;
const stageAt = (y) => (y < BANDS[2] ? 1 : y < BANDS[3] ? 2 : 3);
const path = (pts) => (pts.length ? 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') : '');
const inPoly = ([x, y], poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const rectPoly = (a, b) => [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
const key = (type, id) => type + ':' + id;
const split = (k) => k.split(/:(.+)/);
const snapV = (v) => Math.round(v / SNAP) * SNAP;

function BoardImage({ img, sel, offset, onResize }) {
  const [src, setSrc] = useState(null);
  useEffect(() => { fileUrl(img.att).then(setSrc); }, [img.att]);
  return (
    <div data-obj={key('img', img.id)} style={{ position: 'absolute', left: img.x + offset[0], top: img.y + offset[1], width: img.w, height: img.h, outline: sel ? '2px solid var(--acc2)' : 'none', outlineOffset: 2, borderRadius: 6, touchAction: 'none', zIndex: 1 }}>
      {src ? <img src={src} alt={img.name || 'Picture'} draggable={false} style={{ width: '100%', height: '100%', objectFit: 'contain', borderRadius: 6, pointerEvents: 'none', boxShadow: '0 4px 16px rgba(0,0,0,.12)' }} /> : <div class="muted" style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--card)', borderRadius: 6, fontSize: 13 }}>Picture missing</div>}
      {img.locked && <span class="lock-badge" aria-label="Locked"><Icon d="lock" size={12} /></span>}
      {sel && !img.locked && <div role="button" aria-label="Resize picture" onPointerDown={onResize} style={{ position: 'absolute', right: -14, bottom: -14, width: 28, height: 28, borderRadius: '50%', background: 'var(--acc2)', border: '3px solid var(--bg)', touchAction: 'none' }} />}
    </div>
  );
}

export function BoardView({ s, unit, setModal, upd }) {
  const updUnit = upd || updUnitStore; // a standalone whiteboard passes its own updater
  const tool = s.ui.tool || 'select';
  const free = unit.kind === 'board'; // a whiteboard of its own, with no backward-design bands
  const pen = { ...PEN_DEFAULTS, ...(s.settings.pen || {}) };
  const setPen = (patch) => setS({ pen: { ...pen, ...patch } });
  const snapOn = s.settings.snap !== false;
  const [penPop, setPenPop] = useState(null);
  const [adding, setAdding] = useState(false);
  // A new unit starts with the prompts instead of a bare template.
  const [prompts, setPrompts] = useState(() => !!unit.fresh && unit.kind !== 'board');
  const ubd = s.settings.ubd && !free, lefty = s.settings.lefty;
  const [cam, setCam] = useState(unit.cam || { x: 0, y: 0, z: 1 });
  const [sel, setSelRaw] = useState(new Set());
  const [quiet, setQuiet] = useState(false); // selected from a menu: the menu is the toolbar
  const setSel = (v) => { setQuiet(false); setSelRaw(v); };
  const [drag, setDrag] = useState(null);
  const [stroke, setStrokeRaw] = useState(null); const strokeRef = useRef(null);
  const setStroke = (v) => { const n = typeof v === 'function' ? v(strokeRef.current) : v; strokeRef.current = n; setStrokeRaw(n); };
  const [lasso, setLasso] = useState(null);
  const [tapeDraft, setTapeDraft] = useState(null);
  const [linkFrom, setLinkFrom] = useState(null);
  const [textOut, setTextOut] = useState(null);
  const [play, setPlay] = useState(null); // { cur, time, seek }
  const laser = useLaser();
  const [hover, setHover] = useState(null); // Apple Pencil hovering: preview the mark before it lands
  const fingers = useRef(null); // two-finger tap undoes, three-finger tap redoes
  const recorder = useRecorder((r) => updUnit((u) => { (u.recordings ||= []).push(r); }));
  const vp = useRef(); const ptrs = useRef(new Map()); const pinch = useRef(null); const pan = useRef(null); const seenPen = useRef(false); const camSave = useRef(); const shapeT = useRef(); const eraseFirst = useRef(true);
  const ink = unit.ink, tapes = unit.tapes || [], images = unit.images || [];

  useEffect(() => { setCam(unit.cam || { x: 0, y: 0, z: 1 }); setSel(new Set()); setPlay(null); }, [unit.id]);
  useEffect(() => { clearTimeout(camSave.current); camSave.current = setTimeout(() => updUnit((u) => { u.cam = cam; }), 600); return () => clearTimeout(camSave.current); }, [cam.x, cam.y, cam.z]);
  useEffect(() => { if (!unit.cam || (unit.cam.x === 0 && unit.cam.y === 0 && unit.cam.z === 1)) fit(); }, [unit.id]);

  const world = (cx, cy) => { const r = vp.current.getBoundingClientRect(); return [(cx - r.left - cam.x) / cam.z, (cy - r.top - cam.y) / cam.z]; };
  const zoomAt = (cx, cy, nz) => setCam((c) => { const r = vp.current.getBoundingClientRect(); const z = Math.max(0.2, Math.min(3, nz)); const px = cx - r.left, py = cy - r.top; return { z, x: px - ((px - c.x) / c.z) * z, y: py - ((py - c.y) / c.z) * z }; });
  const fit = () => {
    const el = vp.current; if (!el) return;
    const xs = [], ys = [];
    unit.items.forEach((i) => { xs.push(i.x, i.x + i.w); ys.push(i.y, i.y + 80); });
    unit.stickies.forEach((i) => { xs.push(i.x, i.x + 150); ys.push(i.y, i.y + 90); });
    images.forEach((i) => { xs.push(i.x, i.x + i.w); ys.push(i.y, i.y + i.h); });
    tapes.forEach((i) => { xs.push(i.x, i.x + i.w); ys.push(i.y, i.y + i.h); });
    ink.forEach((k) => k.pts.forEach(([x, y]) => { xs.push(x); ys.push(y); }));
    if (!xs.length) { xs.push(0, 640); ys.push(0, 600); }
    const minX = Math.min(...xs) - 40, maxX = Math.max(...xs) + 40, minY = Math.min(...ys) - 40, maxY = Math.max(...ys) + 40;
    const W = el.clientWidth, H = el.clientHeight - 90;
    const z = Math.max(0.3, Math.min(1.2, W / (maxX - minX), H / (maxY - minY)));
    setCam({ z, x: (W - (maxX - minX) * z) / 2 - minX * z, y: 16 + (H - (maxY - minY) * z) / 2 - minY * z });
  };

  const isPen = (e) => e.pointerType === 'pen' && (seenPen.current = true);
  // Apple Pencil always draws. A finger draws only if you allow it (or before a Pencil has been seen, on Automatic).
  const fingerDraws = () => pen.finger === 'on' || (pen.finger === 'auto' && !seenPen.current);
  const pencilish = (e) => e.pointerType === 'pen' || e.pointerType === 'mouse' || fingerDraws();
  const drawWith = (e) => (tool === 'pen' || tool === 'hl') ? pencilish(e) : (e.pointerType === 'pen' && tool === 'select');
  const lastP = useRef(0.5);
  const pt = (e) => {
    const p = world(e.clientX, e.clientY);
    if (e.pointerType !== 'pen') return p;
    const raw = e.pressure || 0.5; lastP.current = lastP.current + (raw - lastP.current) * 0.35;
    return [p[0], p[1], Math.round(lastP.current * 100) / 100];
  };
  const addPts = (pts, more) => { const out = [...pts]; let last = out[out.length - 1]; for (const q of more) { if (!last || Math.hypot(q[0] - last[0], q[1] - last[1]) * cam.z >= 0.8) { out.push(q); last = q; } } return out; };
  const has = (t, id) => sel.has(key(t, id));
  const hitStroke = ([x, y], filter = () => true) => [...ink].reverse().find((k) => filter(k) && strokeHit(k, [x, y], 10 / cam.z));
  const hitTape = ([x, y]) => [...tapes].reverse().find((t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h);
  const objOf = (k, u = unit) => { const [t, id] = split(k); return t === 'card' ? u.items.find((i) => i.id === id) : t === 'sticky' ? u.stickies.find((i) => i.id === id) : t === 'img' ? (u.images || []).find((i) => i.id === id) : t === 'ink' ? u.ink.find((i) => i.id === id) : t === 'tape' ? (u.tapes || []).find((i) => i.id === id) : null; };
  const isLocked = (k) => !!objOf(k)?.locked;

  /* ----- press and hold: select the thing and show its menu ----- */
  const hold = useRef(null);
  const boardMenu = (keys) => {
    const one = keys.size === 1 ? split([...keys][0]) : null;
    const it = one && one[0] === 'card' ? unit.items.find((i) => i.id === one[1]) : null;
    const locked = [...keys].every(isLocked);
    return [
      ...(it ? [['Details', 'inspector', () => ui({ sel: it.id, insp: true, ins: 'details' })], ...(/^L\d+$/.test(it.code) ? [['Open lesson', 'clock', () => ui({ view: 'lesson', sel: it.code })]] : []), null] : []),
      [locked ? 'Unlock' : 'Lock in place', locked ? 'unlock' : 'lock', () => lockSel(keys)],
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
    const el = e.target.closest('[data-obj]'); const p = world(e.clientX, e.clientY);
    let keys = null;
    if (el) keys = sel.has(el.dataset.obj) ? sel : new Set([el.dataset.obj]);
    else { const t = hitTape(p); const k = hitStroke(p); if (t) keys = new Set([key('tape', t.id)]); else if (k) keys = new Set([key('ink', k.id)]); }
    if (!keys) return;
    setSelRaw(keys); setQuiet(true); openContext(e.clientX, e.clientY, boardMenu(keys));
  };

  /* ----- pointer handling on the whole board ----- */
  const onDown = (e) => {
    if (e.button === 2) return;
    if (e.pointerType === 'pen') isPen(e);
    ptrs.current.set(e.pointerId, [e.clientX, e.clientY]);
    vp.current.setPointerCapture(e.pointerId);
    if (ptrs.current.size === 3 && fingers.current) fingers.current.n = 3;
    if (ptrs.current.size === 2) {
      fingers.current = { n: 2, t: performance.now(), moved: false };
      cancelHold(); hold.current = null; setStroke(null); setLasso(null); setDrag(null); setTapeDraft(null); pan.current = null; clearTimeout(shapeT.current);
      const [a, b] = [...ptrs.current.values()];
      pinch.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], cam };
      return;
    }
    const objEl = e.target.closest('[data-obj]');
    const p = world(e.clientX, e.clientY);
    if (penPop) setPenPop(null);
    if (tool === 'laser') { laser.add(p); setStroke({ laser: true }); return; }
    if (tool === 'erase' && pencilish(e)) { eraseFirst.current = true; eraseAt(p); setStroke({ erase: true }); return; }
    if (tool === 'tape' && pencilish(e)) { setTapeDraft({ a: p, b: p }); return; }
    if (drawWith(e)) { lastP.current = e.pressure || 0.5; setStroke({ tool: tool === 'hl' ? 'hl' : 'pen', pts: [pt(e)], p: e.pointerType === 'pen', ...recorder.stamp() }); return; }
    if (tool === 'lasso' && pencilish(e)) { setLasso([p]); return; }
    // Tap a strip of tape to peel it back, or lay it down again.
    const tp = hitTape(p);
    if (tp && (tool === 'select' || tool === 'tape') && !objEl) { pan.current = { start: [e.clientX, e.clientY], cam, tapTape: tp.id }; startHold(e, new Set([key('tape', tp.id)])); return; }
    if (objEl && (tool === 'select' || tool === 'link')) { if (tool === 'select' && e.button === 0) { const k = objEl.dataset.obj; startHold(e, sel.has(k) ? sel : new Set([k])); } objDown(e, objEl.dataset.obj, p); return; }
    if (tool === 'select') {
      const k = hitStroke(p);
      if (k && play && k.rec && k.t != null) { setPlay({ ...play, cur: k.rec, seek: { t: k.t / 1000 - 0.4, n: Math.random() } }); }
      if (k && e.button === 0) startHold(e, new Set([key('ink', k.id)]));
      if (k && e.pointerType !== 'touch' && !k.locked) { setSel(new Set([key('ink', k.id)])); startDrag(new Set([key('ink', k.id)]), p); return; }
      if (k && e.pointerType === 'touch') { pan.current = { start: [e.clientX, e.clientY], cam, tapInk: k.id }; return; }
    }
    pan.current = { start: [e.clientX, e.clientY], cam, tap: true };
  };
  const onMove = (e) => {
    if (e.pointerType === 'pen' && !ptrs.current.has(e.pointerId) && (tool === 'pen' || tool === 'hl' || tool === 'erase')) setHover(world(e.clientX, e.clientY));
    else if (hover && ptrs.current.has(e.pointerId)) setHover(null);
    if (hold.current && !hold.current.fired && Math.hypot(e.clientX - hold.current.x, e.clientY - hold.current.y) > 8) cancelHold();
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch.current && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()]; const P = pinch.current;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const r = vp.current.getBoundingClientRect(); const z = Math.max(0.2, Math.min(3, P.cam.z * d / P.d));
      const wx = (P.c[0] - r.left - P.cam.x) / P.cam.z, wy = (P.c[1] - r.top - P.cam.y) / P.cam.z;
      if (fingers.current && (Math.abs(d - P.d) > 12 || Math.hypot(c[0] - P.c[0], c[1] - P.c[1]) > 12)) fingers.current.moved = true;
      setCam({ z, x: c[0] - r.left - wx * z, y: c[1] - r.top - wy * z });
      return;
    }
    const p = world(e.clientX, e.clientY);
    const st = strokeRef.current;
    if (st?.laser) { laser.add(p); return; }
    if (st?.erase) { eraseAt(p); return; }
    if (st) {
      if (st.shape) return; // already snapped: lift to keep it
      const evs = e.getCoalescedEvents?.() || []; if (!evs.length) evs.push(e); // an empty list would drop this move and leave a straight jump
      setStroke((x) => ({ ...x, pts: addPts(x.pts, evs.map(pt)) }));
      // Hold still at the end of a shape to snap it clean.
      clearTimeout(shapeT.current);
      shapeT.current = setTimeout(() => { const cur = strokeRef.current; if (!cur || cur.shape || cur.tool !== 'pen' || cur.pts.length < 6) return; const sh = recognizeShape(cur.pts); if (sh) setStroke({ ...cur, pts: sh.pts, shape: sh.kind, p: false }); }, 480);
      return;
    }
    if (tapeDraft) { setTapeDraft({ ...tapeDraft, b: p }); return; }
    if (lasso) { setLasso((l) => [...l, p]); return; }
    if (drag?.scale) { const d = (p[0] - drag.start[0] + p[1] - drag.start[1]) / (drag.box.w + drag.box.h); setDrag({ ...drag, f: Math.max(0.2, Math.min(5, 1 + d * 2)), moved: true }); return; }
    if (drag?.resize) { const dx = p[0] - drag.start[0], dy = p[1] - drag.start[1]; if (drag.kind === 'card') setDrag({ ...drag, w: Math.round(Math.max(120, Math.min(560, drag.w0 + dx))), h: Math.round(Math.max(56, Math.min(480, drag.h0 + dy))), moved: true }); else { const w = Math.max(60, drag.w0 + dx); setDrag({ ...drag, w, h: w * drag.h0 / drag.w0, moved: true }); } return; }
    if (drag) { const dx = p[0] - drag.start[0], dy = p[1] - drag.start[1]; setDrag({ ...drag, dx, dy, moved: drag.moved || Math.hypot(dx, dy) * cam.z > 5 }); return; }
    if (pan.current) { const P = pan.current; const dx = e.clientX - P.start[0], dy = e.clientY - P.start[1]; if (Math.hypot(dx, dy) > 4) { P.tap = false; P.tapInk = null; P.tapTape = null; } setCam({ ...P.cam, x: P.cam.x + dx, y: P.cam.y + dy }); }
  };
  const onUp = (e) => {
    ptrs.current.delete(e.pointerId);
    clearTimeout(shapeT.current);
    if (hold.current?.fired) { hold.current = null; setDrag(null); pan.current = null; return; }
    cancelHold();
    if (pinch.current) {
      if (ptrs.current.size < 2) pinch.current = null;
      if (ptrs.current.size > 0) return;
    }
    if (fingers.current) { if (ptrs.current.size > 0) return; const F = fingers.current; fingers.current = null; if (!F.moved && performance.now() - F.t < 320) { if (F.n >= 3) { if (canRedo()) { redo(); toast('Redone'); } } else if (canUndo()) { undo(); toast('Undone'); } } return; }
    const st = strokeRef.current;
    if (st && !st.erase && !st.laser && st.pts.length > 1) {
      const hl = st.tool === 'hl', r1 = (v) => Math.round(v * 10) / 10;
      updUnit((u) => u.ink.push({ id: uid(), tool: st.tool, color: hl ? pen.hlColor : pen.color, w: hl ? pen.hlSize : pen.size, st: pen.stability, p: !!st.p && !!pen.pressureOn, pv: !!pen.pressureOn,
        ...(st.shape ? { shape: st.shape } : {}), ...(st.rec ? { rec: st.rec, t: st.t } : {}),
        pts: st.pts.map(([x, y, pr]) => (pr == null ? [r1(x), r1(y)] : [r1(x), r1(y), pr])) }), { undoable: true });
    }
    setStroke(null);
    if (tapeDraft) {
      const { a, b } = tapeDraft; setTapeDraft(null);
      const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
      if (w * cam.z > 16 && h * cam.z > 8) updUnit((u) => { (u.tapes ||= []).push({ id: uid(), x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(Math.max(h, 18)), hidden: true }); }, { undoable: true });
      else { const t = hitTape(a); if (t) toggleTape(t.id); }
      return;
    }
    if (lasso) { selectInside(pen.lasso === 'rect' ? rectPoly(lasso[0], lasso[lasso.length - 1]) : lasso); setLasso(null); return; }
    if (drag) { endDrag(); return; }
    if (pan.current) { const P = pan.current; pan.current = null; if (P.tapTape) toggleTape(P.tapTape); else if (P.tapInk) setSel(new Set([key('ink', P.tapInk)])); else if (P.tap) { setSel(new Set()); setLinkFrom(null); } }
  };
  const onWheel = (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoomAt(e.clientX, e.clientY, cam.z * Math.exp(-e.deltaY * 0.004));
    else setCam((c) => ({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY }));
  };
  useEffect(() => {
    const el = vp.current; if (!el) return;
    el.addEventListener('wheel', onWheel, { passive: false });
    let g0 = null;
    const gs = (e) => { e.preventDefault(); g0 = cam.z; };
    const gc = (e) => { e.preventDefault(); if (g0) zoomAt(e.clientX, e.clientY, g0 * e.scale); };
    el.addEventListener('gesturestart', gs); el.addEventListener('gesturechange', gc);
    return () => { el.removeEventListener('wheel', onWheel); el.removeEventListener('gesturestart', gs); el.removeEventListener('gesturechange', gc); };
  });

  /* ----- objects ----- */
  const toggleTape = (id) => updUnit((u) => { const t = u.tapes.find((x) => x.id === id); if (t) t.hidden = !t.hidden; });
  const objDown = (e, k, p) => {
    // Placing tools place wherever you tap, even on top of a card.
    const [type, id] = split(k);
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
    if (![...group].some(isLocked)) startDrag(group, p, k); else setDrag({ keys: new Set(), start: p, dx: 0, dy: 0, moved: false, tapped: k });
  };
  const startDrag = (keys, p, tapped) => setDrag({ keys, start: p, dx: 0, dy: 0, moved: false, tapped });
  const endDrag = () => {
    const d = drag; setDrag(null);
    if (d.scale) { if (d.moved) applyScale(d.keys, d.box, d.f); return; }
    if (d.resize) { if (d.moved) updUnit((u) => { const o = d.kind === 'card' ? u.items.find((x) => x.id === d.id) : u.images.find((x) => x.id === d.id); o.w = Math.round(d.w); o.h = Math.round(d.h); }, { undoable: true }); return; }
    if (!d.moved) {
      const [type, id] = split(d.tapped || '');
      if (type === 'card') ui({ sel: id, insp: true, ins: 'details' });
      return;
    }
    let dx = Math.round(d.dx), dy = Math.round(d.dy);
    // Snap: a single card or note lines up with the grid and with nearby cards.
    if (snapOn && d.keys.size === 1) {
      const k = [...d.keys][0], o = objOf(k);
      if (o && !split(k)[0].startsWith('ink')) {
        let nx = o.x + dx, ny = o.y + dy;
        const near = unit.items.filter((i) => key('card', i.id) !== k);
        const ax = near.map((i) => i.x).find((v) => Math.abs(v - nx) < 10), ay = near.map((i) => i.y).find((v) => Math.abs(v - ny) < 10);
        nx = ax ?? snapV(nx); ny = ay ?? snapV(ny);
        dx = nx - o.x; dy = ny - o.y;
      }
    }
    updUnit((u) => {
      for (const k of d.keys) {
        const [type, id] = split(k);
        const o = objOf(k, u);
        if (!o || o.locked) continue;
        if (type === 'ink') o.pts = o.pts.map(([x, y, ...r]) => [x + dx, y + dy, ...r]);
        else { o.x += dx; o.y += dy; if (type === 'card' && !free) o.stage = stageAt(o.y + 20); }
      }
    }, { undoable: true });
  };
  const off = (type, id) => (drag && !drag.resize && !drag.scale && drag.keys.has(key(type, id)) ? [drag.dx, drag.dy] : [0, 0]);
  const eraseAt = (p) => {
    const only = pen.eraseOnly || 'all';
    const ok = (k) => !k.locked && (only === 'all' || (only === 'hl' ? isHl(k) : !isHl(k)));
    const first = eraseFirst.current;
    if ((pen.eraser || 'stroke') === 'stroke') {
      const k = hitStroke(p, ok); if (!k) return;
      eraseFirst.current = false;
      updUnit((u) => { u.ink = u.ink.filter((x) => x.id !== k.id); }, { undoable: first });
      return;
    }
    const r = 8 / cam.z; let changed = false;
    const next = ink.flatMap((k) => { if (!ok(k)) return [k]; const pieces = eraseFrom(k, p, r); if (!pieces) return [k]; changed = true; return pieces; });
    if (changed) { eraseFirst.current = false; updUnit((u) => { u.ink = next; }, { undoable: first }); }
  };
  const selectInside = (poly) => {
    if (poly.length < 3) return;
    const out = new Set();
    unit.items.forEach((i) => !i.locked && inPoly([i.x + i.w / 2, i.y + 32], poly) && out.add(key('card', i.id)));
    unit.stickies.forEach((i) => !i.locked && inPoly([i.x + 75, i.y + 40], poly) && out.add(key('sticky', i.id)));
    images.forEach((i) => !i.locked && inPoly([i.x + i.w / 2, i.y + i.h / 2], poly) && out.add(key('img', i.id)));
    tapes.forEach((i) => !i.locked && inPoly([i.x + i.w / 2, i.y + i.h / 2], poly) && out.add(key('tape', i.id)));
    ink.forEach((k) => { if (k.locked) return; const n = k.pts.filter((q) => inPoly(q, poly)).length; if (n > k.pts.length / 2) out.add(key('ink', k.id)); });
    setSel(out); ui({ tool: 'select' });
  };
  const selInk = (keys = sel) => [...keys].filter((k) => k.startsWith('ink:')).map((k) => ink.find((x) => x.id === split(k)[1])).filter(Boolean);
  const selBox = (keys = sel) => {
    const xs = [], ys = [];
    for (const k of keys) { const [t] = split(k); const o = objOf(k); if (!o) continue;
      if (t === 'ink') { const b = strokesBox([o]); xs.push(b.x, b.x + b.w); ys.push(b.y, b.y + b.h); }
      else { const w = t === 'sticky' ? 150 : o.w, h = t === 'sticky' ? 90 : t === 'card' ? (o.h || 64) : o.h; xs.push(o.x, o.x + w); ys.push(o.y, o.y + h); } }
    if (!xs.length) return null;
    const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  };
  const applyScale = (keys, box, f) => updUnit((u) => {
    for (const k of keys) { const [t] = split(k); const o = objOf(k, u); if (!o || o.locked) continue;
      if (t === 'ink') { const [n] = scaleStrokes([o], box.x, box.y, f); o.pts = n.pts; o.w = n.w; }
      else { o.x = Math.round(box.x + (o.x - box.x) * f); o.y = Math.round(box.y + (o.y - box.y) * f); if (t === 'img' || t === 'tape') { o.w = Math.round(o.w * f); o.h = Math.round(o.h * f); } } }
  }, { undoable: true });
  const deleteSel = (keys = sel) => {
    if (!keys.size) return;
    const n = keys.size;
    updUnit((u) => {
      for (const k of keys) {
        const [type, id] = split(k);
        if (type === 'card') { const it = u.items.find((i) => i.id === id); u.items = u.items.filter((i) => i.id !== id); u.links = u.links.filter(([a, b]) => a !== id && b !== id); if (it) delete u.lessons[it.code]; }
        if (type === 'sticky') u.stickies = u.stickies.filter((i) => i.id !== id);
        if (type === 'img') u.images = u.images.filter((i) => i.id !== id);
        if (type === 'ink') u.ink = u.ink.filter((i) => i.id !== id);
        if (type === 'tape') u.tapes = u.tapes.filter((i) => i.id !== id);
      }
    }, { undoable: true });
    setSel(new Set()); ui({ sel: null });
    toast(n === 1 ? 'Deleted' : `${n} items deleted`, { label: 'Undo', run: undo });
  };
  const lockSel = (keys = sel) => {
    const lock = ![...keys].every(isLocked);
    updUnit((u) => { for (const k of keys) { const o = objOf(k, u); if (o) o.locked = lock || undefined; } }, { undoable: true });
    toast(lock ? 'Locked in place' : 'Unlocked'); if (lock) setSel(new Set());
  };
  const duplicateSel = (keys = sel) => {
    const out = new Set();
    updUnit((u) => {
      for (const k of keys) {
        const [type, id] = split(k);
        if (type === 'sticky') { const o = u.stickies.find((i) => i.id === id); const c = { ...o, id: uid(), x: o.x + 24, y: o.y + 24, locked: undefined }; u.stickies.push(c); out.add(key('sticky', c.id)); }
        if (type === 'img') { const o = u.images.find((i) => i.id === id); const c = { ...o, id: uid(), x: o.x + 24, y: o.y + 24, locked: undefined }; u.images.push(c); out.add(key('img', c.id)); }
        if (type === 'tape') { const o = u.tapes.find((i) => i.id === id); const c = { ...o, id: uid(), x: o.x + 24, y: o.y + 24, locked: undefined }; u.tapes.push(c); out.add(key('tape', c.id)); }
        if (type === 'ink') { const o = u.ink.find((i) => i.id === id); const c = { ...o, id: uid(), locked: undefined, rec: undefined, t: undefined, pts: o.pts.map(([x, y, ...r]) => [x + 24, y + 24, ...r]) }; u.ink.push(c); out.add(key('ink', c.id)); }
        if (type === 'card') {
          const o = u.items.find((i) => i.id === id); const lesson = /^L\d+$/.test(o.code);
          let code; if (lesson) code = 'L' + (Math.max(0, ...u.items.filter((i) => /^L\d+$/.test(i.code)).map((i) => +i.code.slice(1))) + 1); else { let n = 1; while (u.items.some((i) => i.code === 'C' + n)) n++; code = 'C' + n; }
          u.items.push({ ...o, id: code, code, x: o.x + 24, y: o.y + 24, locked: undefined }); if (lesson) u.lessons[code] = structuredClone(u.lessons[o.code] || blankLesson()); out.add(key('card', code));
        }
      }
    }, { undoable: true });
    setSel(out); toast('Duplicated', { label: 'Undo', run: undo });
  };
  const recolor = (c) => { const ids = new Set(selInk().map((k) => k.id)); updUnit((u) => { u.ink.forEach((k) => { if (ids.has(k.id)) k.color = isHl(k) ? k.color : c; }); }, { undoable: true }); };
  const restyleSel = () => { const pick = selInk(); if (!pick.length) return; const done = Object.fromEntries(restyle(pick).map((k) => [k.id, k])); updUnit((u) => { u.ink = u.ink.map((k) => done[k.id] || k); }, { undoable: true }); toast('Handwriting tidied', { label: 'Undo', run: undo }); };
  const toText = async () => { const pick = selInk(); const txt = await inkToText(pick); if (txt) { updUnit((u) => { (u.inkText ||= []).push({ ids: pick.map((k) => k.id), text: txt }); }); setTextOut({ text: txt, ids: pick.map((k) => k.id), box: strokesBox(pick) }); } };
  const replaceWithText = (v) => { const { ids, box } = textOut; const id = uid(); updUnit((u) => { u.ink = u.ink.filter((k) => !ids.includes(k.id)); u.stickies.push({ id, x: Math.round(box.x), y: Math.round(box.y), text: v }); }, { undoable: true }); setSel(new Set()); };
  const connectCard = () => {
    const k = [...sel][0]; const [t, id] = split(k); if (t !== 'card') return;
    const o = unit.items.find((i) => i.id === id); let n = 1; while (unit.items.some((i) => i.code === 'C' + n)) n++; const code = 'C' + n;
    const stage = free ? 0 : o.stage === 3 ? 3 : o.stage;
    const lesson = !free && stage === 3; const lcode = lesson ? 'L' + (Math.max(0, ...unit.items.filter((i) => /^L\d+$/.test(i.code)).map((i) => +i.code.slice(1))) + 1) : code;
    updUnit((u) => { u.items.push({ id: lcode, code: lcode, stage, x: o.x + o.w + 48, y: o.y, w: o.w, title: lesson ? 'New lesson' : 'New card', std: '', sep: '', dci: '', ccc: '', align: '', note: '' }); if (lesson) u.lessons[lcode] = blankLesson(); u.links.push([o.id, lcode]); }, { undoable: true });
    setSel(new Set([key('card', lcode)])); ui({ sel: lcode, insp: true, ins: 'details' });
  };
  const pickElement = (el) => {
    const r = vp.current.getBoundingClientRect(); const [cx, cy] = world(r.left + r.width / 2, r.top + r.height / 2);
    const strokes = placeElement(el, cx, cy, 90 / Math.max(0.5, cam.z));
    updUnit((u) => { u.ink.push(...strokes); }, { undoable: true });
    setPenPop(null); ui({ tool: 'select' }); setSel(new Set(strokes.map((k) => key('ink', k.id))));
  };
  useEffect(() => {
    const k = (e) => { if (/INPUT|TEXTAREA/.test(e.target.tagName) || e.target.isContentEditable) return; if ((e.key === 'Delete' || e.key === 'Backspace') && sel.size) { e.preventDefault(); deleteSel(); } if (e.key === 'Escape') setSel(new Set()); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });

  const addCard = ([x, y]) => {
    const stage = free ? 0 : stageAt(y);
    let code;
    if (stage === 3) code = 'L' + (Math.max(0, ...unit.items.filter((i) => /^L\d+$/.test(i.code)).map((i) => +i.code.slice(1))) + 1);
    else { let n = 1; while (unit.items.some((i) => i.code === 'C' + n)) n++; code = 'C' + n; }
    updUnit((u) => {
      u.items.push({ id: code, code, stage, x: Math.round(x - 98), y: Math.round(y - 24), w: stage === 3 ? 120 : 196, title: stage === 3 ? 'New lesson' : 'New card', std: '', sep: '', dci: '', ccc: '', align: '', note: '' });
      if (stage === 3) u.lessons[code] = blankLesson();
    }, { undoable: true });
    ui({ sel: code, insp: true, ins: 'details', tool: 'select' });
  };
  const middle = () => { const r = vp.current.getBoundingClientRect(); return world(r.left + r.width / 2, r.top + r.height / 2); };
  const lookAt = (x, y) => { const r = vp.current.getBoundingClientRect(); setCam((c) => ({ ...c, x: r.width / 2 - x * c.z, y: r.height / 2 - y * c.z })); };
  const newLesson = () => {
    let at; updUnit((u) => { const code = addLesson(u); at = u.items.find((i) => i.code === code); }, { undoable: true });
    lookAt(at.x + 60, at.y + 24); ui({ sel: at.code, insp: true, ins: 'details', tool: 'select' });
  };
  const newSticky = () => { const [x, y] = middle(); const id = uid(); updUnit((u) => u.stickies.push({ id, x: x - 75, y: y - 30, text: '' }), { undoable: true }); setTimeout(() => document.getElementById('st-' + id)?.focus(), 60); };
  const addItems = [
    ...(free ? [] : [['Plan with prompts', 'wand', () => setPrompts(true)], null, ['Lesson', 'clock', newLesson]]),
    ['Card', 'node', () => addCard(middle())], ['Sticky note', 'sticky', newSticky], ['Photo or scan', 'image', () => addImage(middle())]
  ];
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
  let grid = 24 * cam.z; while (grid < 16) grid *= 2; while (grid > 48) grid /= 2;
  const box = sel.size && !quiet && !drag ? selBox() : null;
  const scaling = drag?.scale ? drag : null;
  const liveInk = (k) => (scaling && scaling.keys.has(key('ink', k.id)) ? scaleStrokes([k], scaling.box.x, scaling.box.y, scaling.f)[0] : k);
  const recs = unit.recordings || [];

  return (
    <>
      <div ref={vp} class={'board' + (free ? ' free' : '')} style={{ backgroundSize: `${grid}px ${grid}px`, backgroundPosition: `${cam.x}px ${cam.y}px`, cursor: tool === 'select' ? (pan.current ? 'grabbing' : 'default') : 'crosshair' }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => setHover(null)} onContextMenu={onContext}
        role="application" aria-label="Whiteboard. Drag to pan, pinch to zoom.">
        <div style={{ position: 'absolute', left: 0, top: 0, transform: `translate(${cam.x}px, ${cam.y}px) scale(${cam.z})`, transformOrigin: '0 0' }}>
          {!free && [1, 2, 3].map((n) => (
            <div key={n} aria-hidden="true">
              <div style={{ position: 'absolute', left: -SPAN, width: SPAN * 2, top: BANDS[n] - 8, borderTop: '1px solid var(--rule)' }} />
              <span style={{ position: 'absolute', left: vis.left + 16 / cam.z, top: BANDS[n] - 8 - 24 / cam.z, fontSize: 13 / cam.z, fontWeight: 600, color: 'var(--muted)', background: 'var(--bg)', padding: `${2 / cam.z}px ${6 / cam.z}px ${2 / cam.z}px 0`, whiteSpace: 'nowrap', lineHeight: 1.3 }}><span style={{ fontWeight: 300, fontSize: 17 / cam.z, marginRight: 6 / cam.z }}>{n}</span>{STAGES[n]}</span>
            </div>
          ))}
          <svg width="1" height="1" style={{ position: 'absolute', overflow: 'visible', pointerEvents: 'none' }} aria-hidden="true">
            {unit.links.map(([a, b]) => {
              const A = byId[a], B = byId[b]; if (!A || !B) return null;
              const pa = pos(A), pb = pos(B);
              if (free) return <line key={a + b} x1={pa.x + A.w / 2} y1={pa.y + (A.h || 64) / 2} x2={pb.x + B.w / 2} y2={pb.y + (B.h || 64) / 2} stroke="var(--line)" stroke-width="1.5" />;
              const top = pa.y <= pb.y ? [pa, A, pb, B] : [pb, B, pa, A];
              return <line key={a + b} x1={top[0].x + top[1].w / 2} y1={top[0].y + (top[1].h || 64)} x2={top[2].x + top[3].w / 2} y2={top[2].y} stroke="var(--line)" stroke-width="1.5" />;
            })}
          </svg>
          {images.map((im) => <BoardImage key={im.id} img={drag?.resize && drag.id === im.id ? { ...im, w: drag.w, h: drag.h } : im} sel={has('img', im.id)} offset={off('img', im.id)}
            onResize={(e) => { e.stopPropagation(); vp.current.setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, [e.clientX, e.clientY]); setDrag({ resize: true, id: im.id, w0: im.w, h0: im.h, w: im.w, h: im.h, start: world(e.clientX, e.clientY), moved: false }); }} />)}
          {unit.items.map((it) => {
            const p = pos(it); const focal = it.code === 'Q1' && !free; const on = has('card', it.id) || s.ui.sel === it.id;
            const rz = drag?.resize && drag.kind === 'card' && drag.id === it.id; const cw = rz ? drag.w : it.w, ch = rz ? drag.h : it.h;
            const bg = focal ? 'var(--acc)' : 'var(--card)', fg = focal ? 'var(--onAcc)' : 'var(--text)';
            const dims = [it.sep && 'practice', it.dci && 'core idea', it.ccc && 'crosscutting concept'].filter(Boolean);
            return (
              <div key={it.id} data-obj={key('card', it.id)} role="button" tabIndex={0} aria-label={`${it.title}. ${free ? 'Card' : STAGES[it.stage]}. ${dims.length ? 'Has ' + dims.join(', ') : ''}`} aria-pressed={String(on)}
                onKeyDown={(e) => e.key === 'Enter' && ui({ sel: it.id, insp: true, ins: 'details' })}
                class="card-obj" style={{ left: p.x, top: p.y, width: cw, minHeight: ch || undefined, background: bg, color: fg, borderColor: on || linkFrom === it.id ? 'var(--acc2)' : 'transparent', boxShadow: drag?.keys?.has(key('card', it.id)) && drag.moved ? '0 12px 32px rgba(0,0,0,.25)' : 'none' }}>
                <span style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'flex-start' }}>
                  <span style={{ fontWeight: 600, fontSize: focal ? 19 : it.stage === 3 ? 13 : 15, lineHeight: 1.2, letterSpacing: '-0.015em' }}>{it.title}</span>
                  {ubd && <span class="mono" style={{ fontSize: 11, opacity: focal ? 1 : 0.6, flex: 'none' }}>{it.code}</span>}
                  {it.locked && <Icon d="lock" size={12} />}
                </span>
                {!free && <span style={{ display: 'flex', gap: 4, marginTop: 'auto' }} aria-hidden="true">
                  {[['sep', 'var(--B)'], ['dci', 'var(--O)'], ['ccc', 'var(--G)']].map(([k, c]) => <span key={k} style={{ flex: 1, height: 3, borderRadius: 2, background: it[k] ? (focal ? fg : c) : focal ? 'rgba(127,127,127,.35)' : 'var(--off)' }} />)}
                </span>}
                {has('card', it.id) && sel.size === 1 && !quiet && !it.locked && <span class="rz-handle" role="button" aria-label={'Resize ' + it.title} onPointerDown={(e) => { e.stopPropagation(); if (e.button > 0) return; vp.current.setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, [e.clientX, e.clientY]); const el = e.currentTarget.parentElement; setDrag({ resize: true, kind: 'card', id: it.id, w0: it.w, h0: it.h || el.offsetHeight, w: it.w, h: it.h || el.offsetHeight, start: world(e.clientX, e.clientY), moved: false }); }} />}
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
          {box && <div class="sel-box" aria-hidden="true" style={{ left: box.x - 8, top: box.y - 8, width: box.w + 16, height: box.h + 16 }} />}
          {box && ![...sel].some(isLocked) && <span class="scale-handle" role="button" aria-label="Scale selection" style={{ left: box.x + box.w + 8 - 14 / cam.z, top: box.y + box.h + 8 - 14 / cam.z, width: 28 / cam.z, height: 28 / cam.z }}
            onPointerDown={(e) => { e.stopPropagation(); vp.current.setPointerCapture(e.pointerId); ptrs.current.set(e.pointerId, [e.clientX, e.clientY]); setDrag({ scale: true, keys: sel, box, f: 1, start: world(e.clientX, e.clientY), moved: false }); }} />}
        </div>
        {/* Ink sits in its own full-size layer, drawn at the screen's resolution, so it stays sharp at any zoom */}
        <svg class="ink-layer" aria-hidden="true">
          <TapeDefs />
          <g transform={`translate(${cam.x} ${cam.y}) scale(${cam.z})`}>
            {[...ink, ...(stroke && stroke.pts ? [{ id: 'live', tool: stroke.tool, color: stroke.tool === 'hl' ? pen.hlColor : pen.color, w: stroke.tool === 'hl' ? pen.hlSize : pen.size, st: pen.stability, p: !!stroke.p && !!pen.pressureOn, pv: !!pen.pressureOn, pts: stroke.pts, shape: stroke.shape }] : [])].map((k0) => {
              const k = liveInk(k0);
              const o = off('ink', k.id); const on = has('ink', k.id); const d = inkPath(k, k.id === 'live' && !k.shape);
              return (
                <g key={k.id} transform={`translate(${o[0]} ${o[1]})`} opacity={ghosted(k, play) ? 0.12 : 1}>
                  {on && <path d={d} fill="none" stroke="var(--acc2)" stroke-opacity=".55" stroke-width={10 / cam.z} stroke-linejoin="round" />}
                  <path d={d} fill={inkColor(k)} fill-opacity={isHl(k) ? 0.4 : 1} stroke={isHl(k) ? 'none' : inkColor(k)} stroke-width={isHl(k) ? 0 : Math.max(0.6, 1 / cam.z)} stroke-linejoin="round" />
                </g>
              );
            })}
            {tapes.map((tp) => { const o = off('tape', tp.id); const sc = scaling && scaling.keys.has(key('tape', tp.id)); const f = sc ? scaling.f : 1; const x = sc ? scaling.box.x + (tp.x - scaling.box.x) * f : tp.x + o[0], y = sc ? scaling.box.y + (tp.y - scaling.box.y) * f : tp.y + o[1];
              return <rect key={tp.id} class="tape" x={x} y={y} width={tp.w * f} height={tp.h * f} rx={3} fill={tp.hidden ? TAPE_FILL : 'transparent'} stroke={has('tape', tp.id) ? 'var(--acc2)' : tp.hidden ? 'rgba(0,0,0,.08)' : '#C9A85C'} stroke-width={(tp.hidden ? 1 : 1.5) / cam.z} stroke-dasharray={tp.hidden ? undefined : `${5 / cam.z} ${4 / cam.z}`} />; })}
            {tapeDraft && <rect x={Math.min(tapeDraft.a[0], tapeDraft.b[0])} y={Math.min(tapeDraft.a[1], tapeDraft.b[1])} width={Math.abs(tapeDraft.a[0] - tapeDraft.b[0])} height={Math.abs(tapeDraft.a[1] - tapeDraft.b[1])} fill={TAPE_FILL} opacity=".85" rx={3} />}
            {lasso && (pen.lasso === 'rect'
              ? <path d={path(rectPoly(lasso[0], lasso[lasso.length - 1])) + 'Z'} fill="var(--acc2)" fill-opacity=".08" stroke="var(--text)" stroke-width={1.5 / cam.z} stroke-dasharray={`${6 / cam.z} ${5 / cam.z}`} />
              : <path d={path(lasso) + 'Z'} fill="var(--acc2)" fill-opacity=".08" stroke="var(--text)" stroke-width={1.5 / cam.z} stroke-dasharray={`${6 / cam.z} ${5 / cam.z}`} />)}
            <LaserTrail trail={laser.trail} z={cam.z} />
            {hover && !stroke && <circle cx={hover[0]} cy={hover[1]} r={tool === 'erase' ? 8 / cam.z : Math.max(1.5, (tool === 'hl' ? pen.hlSize : pen.size) / 2)} fill={tool === 'erase' ? 'none' : inkColor({ color: tool === 'hl' ? pen.hlColor : pen.color })} fill-opacity={tool === 'hl' ? 0.4 : 0.85} stroke="var(--muted)" stroke-width={1 / cam.z} />}
          </g>
        </svg>
      </div>

      {sel.size > 0 && !quiet && (
        <SelectionBar count={sel.size} hasInk={selInk().length > 0} locked={[...sel].every(isLocked)} single={sel.size === 1 && [...sel][0].startsWith('card:')}
          onRecolor={recolor} onRestyle={restyleSel} onText={toText} onCard={() => makeCard(selInk(), { unit: unit.id }, setModal)} onElement={() => saveElement(selInk())}
          onLock={() => lockSel()} onDuplicate={() => duplicateSel()} onDelete={() => deleteSel()} onDone={() => setSel(new Set())} onConnect={connectCard} />
      )}
      {textOut && <TextResult text={textOut.text} onReplace={replaceWithText} onClose={() => setTextOut(null)} />}
      {linkFrom && <div class="float glass pop-in" role="status" style={{ top: 16, left: '50%', transform: 'translateX(-50%)', padding: '10px 16px', borderRadius: 12, fontSize: 13 }}>Now tap the card to connect to.</div>}
      {!unit.items.length && !unit.stickies.length && !ink.length && !images.length && <div class="float empty" style={{ inset: 0, pointerEvents: 'none' }}><Icon d="map" size={28} /><span>Draw with Apple Pencil, or pick a tool below.</span></div>}

      <div class="float vgroup glass" role="group" aria-label="Undo, redo and audio" style={{ bottom: 16, [lefty ? 'right' : 'left']: 16 }}>
        <button class="ib" aria-label="Undo" disabled={!canUndo()} style={{ opacity: canUndo() ? 1 : 0.4 }} onClick={undo}><Icon d="undo" size={18} /></button>
        <button class="ib" aria-label="Redo" disabled={!canRedo()} style={{ opacity: canRedo() ? 1 : 0.4 }} onClick={redo}><Icon d="redo" size={18} /></button>
        <button class={'ib' + (recorder.rec ? ' rec-on' : '')} aria-label={recorder.rec ? `Stop recording, ${recorder.label}` : 'Record audio with your writing'} title={recorder.rec ? 'Stop recording' : 'Record'} onClick={() => (recorder.rec ? recorder.stop() : recorder.start())}><Icon d={recorder.rec ? 'stop' : 'mic'} size={18} /></button>
        {recs.length > 0 && !recorder.rec && <button class="ib" aria-label="Play recordings" aria-pressed={String(!!play)} onClick={() => setPlay(play ? null : { cur: recs[recs.length - 1].id, time: 0 })}><Icon d="waveform" size={18} /></button>}
      </div>
      {recorder.rec && <div class="float rec-pill glass" role="status" style={{ top: 16, right: 16 }}><span class="rec-dot" />{recorder.label}</div>}
      {play && <Playback recordings={recs} cur={play.cur} setCur={(c) => setPlay((p) => ({ ...p, cur: c }))} time={play.time} setTime={(t) => setPlay((p) => (p ? { ...p, time: t } : p))} seekTo={play.seek} onClose={() => setPlay(null)} />}
      <div class="float toolbar glass" role="toolbar" aria-label="Whiteboard tools" style={{ bottom: 16, left: '50%', transform: 'translateX(-50%)' }}>
        <div style={{ position: 'relative' }}>
          <button class="tb tb-add" aria-label="Add" aria-haspopup="menu" aria-expanded={String(adding)} title="Add a lesson, card, sticky note or photo" onClick={() => { setPenPop(null); setAdding(!adding); }}><Icon d="plus" size={20} /></button>
          {adding && <Menu label="Add" onClose={() => setAdding(false)} style={{ bottom: 56, left: 0, top: 'auto' }} items={addItems} />}
        </div>
        <span class="sep" />
        {TOOLS.map((x, i) => x ? <button key={x[0]} class={'tb' + (x[0] === 'pen' ? ' ink' : '')} aria-label={tool === x[0] && ['pen', 'hl', 'erase', 'lasso'].includes(x[0]) ? x[1] + ' settings' : x[1]} title={x[1]} aria-pressed={String(tool === x[0] || (x[0] === 'elements' && penPop === 'elements'))} aria-expanded={['pen', 'hl', 'erase', 'lasso', 'elements'].includes(x[0]) ? String(penPop === x[0]) : undefined}
          onClick={() => {
            if (x[0] === 'elements') { setPenPop(penPop === 'elements' ? null : 'elements'); return; }
            if (['pen', 'hl', 'erase', 'lasso'].includes(x[0]) && tool === x[0]) { setPenPop(penPop === x[0] ? null : x[0]); return; }
            setPenPop(null); ui({ tool: x[0] }); setLinkFrom(null);
          }}>
          <Icon d={x[2]} size={18} />{(x[0] === 'pen' || x[0] === 'hl') && <span class="tb-swatch" style={{ background: inkColor({ color: x[0] === 'pen' ? pen.color : pen.hlColor }) }} />}</button> : <span key={i} class="sep" />)}
      </div>
      {(penPop === 'pen' || penPop === 'hl') && <PenSettings kind={penPop} pen={pen} setPen={setPen} onClose={() => setPenPop(null)} />}
      {penPop === 'erase' && <EraserPop pen={pen} setPen={setPen} />}
      {penPop === 'lasso' && <LassoPop pen={pen} setPen={setPen} />}
      {penPop === 'elements' && <ElementsPop s={s} onPick={pickElement} onClose={() => setPenPop(null)} />}
      {prompts && <PlanPrompts s={s} unit={unit} onClose={() => setPrompts(false)} />}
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
export function PenSettings({ kind, pen, setPen, onClose }) {
  const hl = kind === 'hl';
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const colors = hl ? HL_COLORS : PEN_COLORS;
  const cur = hl ? pen.hlColor : pen.color, size = hl ? pen.hlSize : pen.size;
  const sample = { id: 'sample', tool: kind, color: cur, w: size, st: pen.stability, p: !hl && !!pen.pressureOn, pv: !!pen.pressureOn, pts: Array.from({ length: 40 }, (_, i) => [12 + i * 5.6, 28 + Math.sin(i / 6) * 12, hl ? 0.5 : 0.25 + 0.65 * Math.sin((i / 39) * Math.PI)]) };
  return (
    <div class="float glass pen-pop pop-in" role="dialog" aria-label={hl ? 'Highlighter settings' : 'Pen settings'}>
      <svg class="pen-sample" viewBox="0 0 248 56" aria-hidden="true"><path d={inkPath(sample, true)} fill={inkColor(sample)} fill-opacity={hl ? 0.4 : 1} /></svg>
      <div class="swatches" role="radiogroup" aria-label="Color">
        {colors.map(([c, n]) => <button key={c} role="radio" aria-label={n} aria-checked={String(cur === c)} style={{ background: inkColor({ color: c }) }} onClick={() => setPen(hl ? { hlColor: c } : { color: c })} />)}
      </div>
      <div class="slider-row"><span>Thickness</span><Slider key={hl ? 'h' : 'p'} min={hl ? 8 : 1} max={hl ? 36 : 14} step={0.5} value={size} every={50} onChange={(v) => setPen(hl ? { hlSize: v } : { size: v })} label="Thickness" /></div>
      {!hl && <>
        <div class="slider-row"><span>Stability</span><Slider min={0} max={0.9} step={0.05} value={pen.stability} every={50} onChange={(v) => setPen({ stability: v })} label="Stability" format={(v) => Math.round(v * 100)} /></div>
        <label class="slider-row"><span>Pressure</span><span style={{ flex: 1 }} /><button class="switch" role="switch" aria-checked={String(!!pen.pressureOn)} aria-label="Pressure changes thickness" onClick={() => setPen({ pressureOn: !pen.pressureOn })}><span /></button></label>
      </>}
      {!hl && <p class="muted" style={{ fontSize: 12, margin: 0 }}>Draw a shape and hold to snap it clean.</p>}
    </div>
  );
}
