// A paper notebook or a PDF: pages you scroll through and write on, like GoodNotes.
// Apple Pencil writes; fingers scroll and pinch. The same tools as the whiteboard work on every page.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { update, ui, undo, redo, canUndo, canRedo, settings as setS, getState } from '../store.js';
import { inkPath, inkColor, isHl, PEN_DEFAULTS } from '../ink.js';
import { recognizeShape, eraseFrom, strokeHit, restyle, scaleStrokes, strokesBox } from '../ink-tools.js';
import { SelectionBar, EraserPop, LassoPop, ElementsPop, placeElement, saveElement, makeCard, inkToText, TextResult, useLaser, LaserTrail, TapeDefs, TAPE_FILL } from '../inkui.jsx';
import { useRecorder, Playback, ghosted } from '../audio.jsx';
import { PenSettings } from './board.jsx';
import { Icon, toast, openContext } from '../ui.jsx';
import { uid, blankPage, PAPERS, TONES, toneOf } from '../model.js';
import { fileUrl, saveFile } from '../files.js';
import { pickFile } from '../capture.jsx';
import { renderPdfPage, paperCss, exportBookPdf, inkOn } from '../pdf.js';
import { download } from '../util.js';
import { readHandwriting } from '../claude.js';
import { inkPicture } from '../inkui.jsx';

const TOOLS = [['select', 'Select and move', 'cursor'], ['pen', 'Pen', 'pen'], ['hl', 'Highlighter', 'highlighter'], ['erase', 'Eraser', 'eraser'], ['lasso', 'Lasso select', 'lasso'], ['tape', 'Tape, to hide answers', 'tape'], ['laser', 'Laser pointer', 'laser'], null, ['text', 'Text box', 'textT'], ['image', 'Add a photo', 'image'], ['elements', 'Elements', 'element']];
const inPoly = ([x, y], poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const rectPoly = (a, b) => [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
const path = (pts) => (pts.length ? 'M' + pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L') : '');
const split = (k) => k.split(/:(.+)/);
const GAP = 24;

export const updBook = (id, fn, opts) => update((s) => { const b = s.books.find((x) => x.id === id); if (b) { fn(b, s); b.updated = Date.now(); } }, opts);

function PdfCanvas({ att, n, zoom }) {
  const c = useRef(); const [shown, setShown] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setShown(e.isIntersecting), { rootMargin: '600px' });
    io.observe(c.current); return () => io.disconnect();
  }, []);
  useEffect(() => { if (!shown) return; let task; let dead = false; const t = setTimeout(() => renderPdfPage(att, n, c.current, zoom).then((x) => { task = x; }).catch(() => {}), dead ? 0 : 60); return () => { dead = true; clearTimeout(t); try { task?.cancel?.(); } catch {} }; }, [shown, att, n, Math.round(zoom * 20)]);
  return <canvas ref={c} class="pdf-canvas" aria-hidden="true" />;
}
function PageImage({ im, sel }) {
  const [src, setSrc] = useState(null);
  useEffect(() => { fileUrl(im.att).then(setSrc); }, [im.att]);
  return src ? <image href={src} x={im.x} y={im.y} width={im.w} height={im.h} preserveAspectRatio="xMidYMid meet" style={{ outline: sel ? '2px solid var(--acc2)' : 'none' }} /> : null;
}

export function BookView(props) {
  const book = props.s.books.find((b) => b.id === props.s.ui.bookId);
  if (!book) return <div class="empty"><Icon d="library" size={28} /><span>This notebook isn’t here anymore.</span><button class="btn" onClick={() => ui({ view: 'library' })}>Open the Library</button></div>;
  return <BookInner key={book.id} {...props} book={book} />;
}
function BookInner({ s, setModal, book }) {
  const tool = s.ui.tool || 'pen';
  const tray = !!s.ui.tray; // the Pencil tray starts folded to the tool in hand
  const pen = { ...PEN_DEFAULTS, ...(s.settings.pen || {}) };
  const setPen = (patch) => setS({ pen: { ...pen, ...patch } });
  const [zoom, setZoom] = useState(1);
  const [side, setSide] = useState(s.ui.bookSide ?? innerWidth > 700);
  const [sideTab, setSideTab] = useState('pages');
  const [cur, setCur] = useState(0);
  const [penPop, setPenPop] = useState(null);
  const [sel, setSelRaw] = useState({ page: null, keys: new Set() });
  const setSel = (page, keys) => setSelRaw({ page, keys: new Set(keys) });
  const [stroke, setStrokeRaw] = useState(null); const strokeRef = useRef(null);
  const setStroke = (v) => { const n = typeof v === 'function' ? v(strokeRef.current) : v; strokeRef.current = n; setStrokeRaw(n); };
  const [lasso, setLasso] = useState(null); const [tapeDraft, setTapeDraft] = useState(null); const [drag, setDrag] = useState(null);
  const [hover, setHover] = useState(null); const [textOut, setTextOut] = useState(null); const [play, setPlay] = useState(null);
  const laser = useLaser();
  const recorder = useRecorder((r) => updBook(book.id, (b) => { (b.recordings ||= []).push(r); }));
  const scroller = useRef(); const shapeT = useRef(); const eraseFirst = useRef(true); const seenPen = useRef(false); const lastP = useRef(0.5); const fingers = useRef(new Map()); const tapT = useRef(null);
  const pages = book.pages;

  // Fit the page width to the screen when the notebook opens.
  useLayoutEffect(() => { const el = scroller.current; if (!el) return; const w = Math.max(...pages.map((p) => p.w)); setZoom(Math.max(0.35, Math.min(1.6, (el.clientWidth - 48) / w))); }, [book.id, side]);
  // Jump to a page asked for by search or the sidebar.
  useEffect(() => { if (s.ui.bookPage != null) { goTo(s.ui.bookPage); ui({ bookPage: null }); } }, [s.ui.bookPage]);
  // Apple Pencil never scrolls the page; fingers do.
  useEffect(() => {
    const el = scroller.current; if (!el) return;
    const ts = (e) => { if ([...e.touches].some((t) => t.touchType === 'stylus')) { seenPen.current = true; e.preventDefault(); } };
    let g0 = null;
    const gs = (e) => { e.preventDefault(); g0 = zoom; }; const gc = (e) => { e.preventDefault(); if (g0) zoomTo(g0 * e.scale, e.clientX, e.clientY); };
    const wh = (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoomTo(zoom * Math.exp(-e.deltaY * 0.004), e.clientX, e.clientY); } };
    el.addEventListener('touchstart', ts, { passive: false }); el.addEventListener('touchmove', ts, { passive: false });
    el.addEventListener('gesturestart', gs); el.addEventListener('gesturechange', gc); el.addEventListener('wheel', wh, { passive: false });
    return () => { el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', ts); el.removeEventListener('gesturestart', gs); el.removeEventListener('gesturechange', gc); el.removeEventListener('wheel', wh); };
  });
  const zoomTo = (z, cx, cy) => {
    const el = scroller.current; const nz = Math.max(0.35, Math.min(3, z)); if (Math.abs(nz - zoom) < 0.001) return;
    const r = el.getBoundingClientRect(); const ox = (cx ?? r.left + r.width / 2) - r.left, oy = (cy ?? r.top + r.height / 2) - r.top;
    const fx = (el.scrollLeft + ox) / zoom, fy = (el.scrollTop + oy) / zoom;
    setZoom(nz); requestAnimationFrame(() => { el.scrollLeft = fx * nz - ox; el.scrollTop = fy * nz - oy; });
  };
  const tops = []; { let y = GAP; for (const p of pages) { tops.push(y); y += p.h * zoom + GAP; } }
  const goTo = (i) => { const el = scroller.current; if (el) el.scrollTo({ top: Math.max(0, tops[i] - GAP), behavior: getState().settings.motion ? 'auto' : 'smooth' }); };
  const onScroll = () => { const el = scroller.current; const mid = el.scrollTop + el.clientHeight / 3; let i = 0; while (i < tops.length - 1 && tops[i + 1] <= mid) i++; if (i !== cur) setCur(i); };

  const fingerDraws = () => pen.finger === 'on' || (pen.finger === 'auto' && !seenPen.current);
  const pencilish = (e) => e.pointerType === 'pen' || e.pointerType === 'mouse' || fingerDraws();
  const pageAt = (e) => { const el = e.target.closest?.('[data-page]'); if (!el) return null; const i = +el.dataset.page; const r = el.getBoundingClientRect(); return { i, pg: pages[i], el, p: [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom] }; };
  const ptOf = (e, r) => { const p = [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; if (e.pointerType !== 'pen') return p; const raw = e.pressure || 0.5; lastP.current += (raw - lastP.current) * 0.35; return [p[0], p[1], Math.round(lastP.current * 100) / 100]; };
  const updPage = (i, fn, opts) => updBook(book.id, (b) => fn(b.pages[i]), opts);
  const objOf = (pg, k) => { const [t, id] = split(k); return (t === 'ink' ? pg.ink : t === 'img' ? pg.images : t === 'text' ? pg.texts : t === 'tape' ? pg.tapes : []).find((o) => o.id === id); };
  const hitTape = (pg, [x, y]) => [...(pg.tapes || [])].reverse().find((t) => x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h);

  // While the Pencil is down the page holds still, whatever Safari decides about scrolling.
  const lockScroll = (on) => { const el = scroller.current; if (!el) return; el.style.overflow = on ? 'hidden' : ''; el.style.touchAction = on ? 'none' : ''; };
  const pageRect = (i, fallback) => scroller.current?.querySelector(`[data-page="${i}"]`)?.getBoundingClientRect() || fallback;

  /* ----- pointer handling, page by page ----- */
  const onDown = (e) => {
    if (e.button === 2) return;
    if (e.pointerType === 'pen') seenPen.current = true;
    if (e.pointerType === 'touch') { fingers.current.set(e.pointerId, performance.now()); if (fingers.current.size >= 2) { tapT.current = { n: fingers.current.size, t: performance.now() }; setStroke(null); setLasso(null); return; } }
    if (penPop) setPenPop(null);
    const at = pageAt(e); if (!at) { if (tool !== 'select' && tool !== 'lasso') return; setSel(null, []); return; }
    const { i, pg, el, p } = at; const r = el.getBoundingClientRect();
    const drawy = pencilish(e);
    if (tool === 'laser') { if (!drawy) return; e.currentTarget.setPointerCapture?.(e.pointerId); laser.add([i, ...p]); setStroke({ laser: true, page: i, r }); return; }
    if (!drawy && tool !== 'select') return; // a finger scrolls the page
    e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId);
    if (tool !== 'select') lockScroll(true);
    const inSel = sel.page === i && sel.keys.size && selBox(pg, sel.keys);
    if ((tool === 'select' || tool === 'lasso') && inSel && p[0] >= inSel.x - 10 && p[0] <= inSel.x + inSel.w + 10 && p[1] >= inSel.y - 10 && p[1] <= inSel.y + inSel.h + 10 && ![...sel.keys].some((k) => objOf(pg, k)?.locked)) { setDrag({ page: i, start: p, dx: 0, dy: 0, r }); return; }
    if (tool === 'erase') { eraseFirst.current = true; eraseAt(i, p); setStroke({ erase: true, page: i, r }); return; }
    if (tool === 'tape') { setTapeDraft({ page: i, a: p, b: p, r }); return; }
    if (tool === 'lasso') { setLasso({ page: i, pts: [p], r }); return; }
    if (tool === 'pen' || tool === 'hl') { lastP.current = e.pressure || 0.5; setStroke({ page: i, r, tool, pts: [ptOf(e, r)], p: e.pointerType === 'pen', ...recorder.stamp() }); return; }
    if (tool === 'text') { const id = uid(); updPage(i, (g) => { (g.texts ||= []).push({ id, x: Math.round(p[0]), y: Math.round(p[1] - 12), w: 320, size: 18, text: '' }); }, { undoable: true }); ui({ tool: 'select' }); setTimeout(() => document.getElementById('tx-' + id)?.focus(), 60); return; }
    if (tool === 'image') { addImage(i, p); return; }
    if (tool === 'select') {
      const tp = hitTape(pg, p); if (tp) { updPage(i, (g) => { const t = g.tapes.find((x) => x.id === tp.id); t.hidden = !t.hidden; }); return; }
      const k = [...pg.ink].reverse().find((st) => strokeHit(st, p, 10 / zoom));
      if (k && play && k.rec && k.t != null) setPlay({ ...play, cur: k.rec, seek: { t: k.t / 1000 - 0.4, n: Math.random() } });
      if (k) { setSel(i, ['ink:' + k.id]); if (!k.locked) setDrag({ page: i, start: p, dx: 0, dy: 0, r }); return; }
      const im = [...(pg.images || [])].reverse().find((o) => p[0] >= o.x && p[0] <= o.x + o.w && p[1] >= o.y && p[1] <= o.y + o.h);
      if (im) { setSel(i, ['img:' + im.id]); if (!im.locked) setDrag({ page: i, start: p, dx: 0, dy: 0, r }); return; }
      setSel(null, []);
    }
  };
  const onMove = (e) => {
    const st = strokeRef.current;
    if (e.pointerType === 'pen' && !e.buttons && (tool === 'pen' || tool === 'hl' || tool === 'erase')) { const at = pageAt(e); setHover(at ? [at.i, ...at.p] : null); }
    if (e.pointerType === 'touch' && fingers.current.size >= 2) return;
    if (!st && !lasso && !tapeDraft && !drag) return;
    const cur0 = st || lasso || tapeDraft || drag; const base = pageRect(cur0.page, cur0.r); const p = [(e.clientX - base.left) / zoom, (e.clientY - base.top) / zoom];
    if (st?.laser) { laser.add([st.page, ...p]); return; }
    if (st?.erase) { eraseAt(st.page, p); return; }
    if (st) {
      if (st.shape) return;
      const evs = e.getCoalescedEvents?.() || []; if (!evs.length) evs.push(e); // an empty list would drop this move and leave a straight jump
      setStroke((x) => { const out = [...x.pts]; let last = out[out.length - 1]; for (const ev of evs) { const q = ptOf(ev, base); if (Math.hypot(q[0] - last[0], q[1] - last[1]) * zoom >= 0.8) { out.push(q); last = q; } } return { ...x, pts: out }; });
      clearTimeout(shapeT.current);
      shapeT.current = setTimeout(() => { const c = strokeRef.current; if (!c || c.shape || c.tool !== 'pen' || c.pts.length < 6) return; const sh = recognizeShape(c.pts); if (sh) setStroke({ ...c, pts: sh.pts, shape: sh.kind, p: false }); }, 480);
      return;
    }
    if (tapeDraft) { setTapeDraft({ ...tapeDraft, b: p }); return; }
    if (lasso) { setLasso({ ...lasso, pts: [...lasso.pts, p] }); return; }
    if (drag?.scale) { const d = (p[0] - drag.start[0] + p[1] - drag.start[1]) / (drag.box.w + drag.box.h); setDrag({ ...drag, f: Math.max(0.2, Math.min(5, 1 + d * 2)) }); return; }
    if (drag) setDrag({ ...drag, dx: p[0] - drag.start[0], dy: p[1] - drag.start[1] });
  };
  const onUp = (e) => {
    clearTimeout(shapeT.current);
    if (e.pointerType !== 'touch' || fingers.current.size <= 1) lockScroll(false);
    if (e.pointerType === 'touch') {
      fingers.current.delete(e.pointerId);
      if (tapT.current && fingers.current.size === 0) { const T = tapT.current; tapT.current = null; if (performance.now() - T.t < 320) { if (T.n >= 3) { if (canRedo()) { redo(); toast('Redone'); } } else if (canUndo()) { undo(); toast('Undone'); } } return; }
    }
    const st = strokeRef.current;
    if (st && st.pts && st.pts.length > 1) {
      const hl = st.tool === 'hl', r1 = (v) => Math.round(v * 10) / 10;
      updPage(st.page, (g) => g.ink.push({ id: uid(), tool: st.tool, color: hl ? pen.hlColor : pen.color, w: hl ? pen.hlSize : pen.size, st: pen.stability, p: !!st.p && !!pen.pressureOn, pv: !!pen.pressureOn, ...(st.shape ? { shape: st.shape } : {}), ...(st.rec ? { rec: st.rec, t: st.t } : {}), pts: st.pts.map(([x, y, pr]) => (pr == null ? [r1(x), r1(y)] : [r1(x), r1(y), pr])) }), { undoable: true });
    }
    setStroke(null);
    if (tapeDraft) {
      const { a, b, page } = tapeDraft; setTapeDraft(null);
      const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]), w = Math.abs(a[0] - b[0]), h = Math.abs(a[1] - b[1]);
      if (w * zoom > 16 && h * zoom > 8) updPage(page, (g) => { (g.tapes ||= []).push({ id: uid(), x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(Math.max(h, 18)), hidden: true }); }, { undoable: true });
      else { const t = hitTape(pages[page], a); if (t) updPage(page, (g) => { const z = g.tapes.find((q) => q.id === t.id); z.hidden = !z.hidden; }); }
      return;
    }
    if (lasso) { const poly = pen.lasso === 'rect' ? rectPoly(lasso.pts[0], lasso.pts[lasso.pts.length - 1]) : lasso.pts; selectInside(lasso.page, poly); setLasso(null); return; }
    if (drag) {
      const d = drag; setDrag(null);
      if (d.scale) { applyScale(d.page, d.box, d.f); return; }
      if (Math.hypot(d.dx, d.dy) * zoom < 3) return;
      updPage(d.page, (g) => { for (const k of sel.keys) { const o = objOf(g, k); if (!o || o.locked) continue; const [t] = split(k); if (t === 'ink') o.pts = o.pts.map(([x, y, ...r]) => [+(x + d.dx).toFixed(1), +(y + d.dy).toFixed(1), ...r]); else { o.x = Math.round(o.x + d.dx); o.y = Math.round(o.y + d.dy); } } }, { undoable: true });
    }
  };

  const eraseAt = (i, p) => {
    const pg = pages[i]; const only = pen.eraseOnly || 'all';
    const ok = (k) => !k.locked && (only === 'all' || (only === 'hl' ? isHl(k) : !isHl(k)));
    const first = eraseFirst.current;
    if ((pen.eraser || 'stroke') === 'stroke') { const k = [...pg.ink].reverse().find((x) => ok(x) && strokeHit(x, p, 10 / zoom)); if (!k) return; eraseFirst.current = false; updPage(i, (g) => { g.ink = g.ink.filter((x) => x.id !== k.id); }, { undoable: first }); return; }
    let changed = false; const next = pg.ink.flatMap((k) => { if (!ok(k)) return [k]; const pc = eraseFrom(k, p, 8 / zoom); if (!pc) return [k]; changed = true; return pc; });
    if (changed) { eraseFirst.current = false; updPage(i, (g) => { g.ink = next; }, { undoable: first }); }
  };
  const selectInside = (i, poly) => {
    if (poly.length < 3) return; const pg = pages[i]; const out = [];
    pg.ink.forEach((k) => { if (!k.locked && k.pts.filter((q) => inPoly(q, poly)).length > k.pts.length / 2) out.push('ink:' + k.id); });
    (pg.images || []).forEach((o) => !o.locked && inPoly([o.x + o.w / 2, o.y + o.h / 2], poly) && out.push('img:' + o.id));
    (pg.texts || []).forEach((o) => !o.locked && inPoly([o.x + 20, o.y + 12], poly) && out.push('text:' + o.id));
    (pg.tapes || []).forEach((o) => !o.locked && inPoly([o.x + o.w / 2, o.y + o.h / 2], poly) && out.push('tape:' + o.id));
    setSel(out.length ? i : null, out);
  };
  const selBox = (pg, keys) => {
    const xs = [], ys = [];
    for (const k of keys) { const [t] = split(k); const o = objOf(pg, k); if (!o) continue; if (t === 'ink') { const b = strokesBox([o]); xs.push(b.x, b.x + b.w); ys.push(b.y, b.y + b.h); } else { xs.push(o.x, o.x + (o.w || 200)); ys.push(o.y, o.y + (o.h || 30)); } }
    if (!xs.length) return null; const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  };
  const applyScale = (i, box, f) => updPage(i, (g) => { for (const k of sel.keys) { const o = objOf(g, k); if (!o || o.locked) continue; const [t] = split(k); if (t === 'ink') { const [n] = scaleStrokes([o], box.x, box.y, f); o.pts = n.pts; o.w = n.w; } else { o.x = Math.round(box.x + (o.x - box.x) * f); o.y = Math.round(box.y + (o.y - box.y) * f); if (o.w) o.w = Math.round(o.w * f); if (o.h) o.h = Math.round(o.h * f); if (t === 'text') o.size = Math.round((o.size || 18) * f); } } }, { undoable: true });
  const selInk = () => (sel.page == null ? [] : [...sel.keys].filter((k) => k.startsWith('ink:')).map((k) => objOf(pages[sel.page], k)).filter(Boolean));
  const delSel = () => { const i = sel.page; updPage(i, (g) => { for (const k of sel.keys) { const [t, id] = split(k); const key = t === 'ink' ? 'ink' : t === 'img' ? 'images' : t === 'text' ? 'texts' : 'tapes'; g[key] = (g[key] || []).filter((o) => o.id !== id); } }, { undoable: true }); setSel(null, []); toast('Deleted', { label: 'Undo', run: undo }); };
  const dupSel = () => { const i = sel.page; const out = []; updPage(i, (g) => { for (const k of sel.keys) { const [t] = split(k); const o = objOf(g, k); if (!o) continue; const key = t === 'ink' ? 'ink' : t === 'img' ? 'images' : t === 'text' ? 'texts' : 'tapes'; const c = t === 'ink' ? { ...o, id: uid(), locked: undefined, rec: undefined, t: undefined, pts: o.pts.map(([x, y, ...r]) => [x + 24, y + 24, ...r]) } : { ...o, id: uid(), locked: undefined, x: o.x + 24, y: o.y + 24 }; g[key].push(c); out.push(t + ':' + c.id); } }, { undoable: true }); setSel(i, out); };
  const lockSel = () => { const i = sel.page; const lock = ![...sel.keys].every((k) => objOf(pages[i], k)?.locked); updPage(i, (g) => { for (const k of sel.keys) { const o = objOf(g, k); if (o) o.locked = lock || undefined; } }, { undoable: true }); toast(lock ? 'Locked in place' : 'Unlocked'); if (lock) setSel(null, []); };
  const recolor = (c) => { const i = sel.page; const ids = new Set(selInk().map((k) => k.id)); updPage(i, (g) => { g.ink.forEach((k) => { if (ids.has(k.id) && !isHl(k)) k.color = c; }); }, { undoable: true }); };
  const restyleSel = () => { const i = sel.page; const pick = selInk(); if (!pick.length) return; const done = Object.fromEntries(restyle(pick).map((k) => [k.id, k])); updPage(i, (g) => { g.ink = g.ink.map((k) => done[k.id] || k); }, { undoable: true }); toast('Handwriting tidied', { label: 'Undo', run: undo }); };
  const toText = async () => { const i = sel.page, pick = selInk(); const txt = await inkToText(pick); if (txt) { updPage(i, (g) => { g.tx = ((g.tx || '') + '\n' + txt).trim(); }); setTextOut({ text: txt, page: i, ids: pick.map((k) => k.id), box: strokesBox(pick) }); } };
  const replaceWithText = (v) => { const { page, ids, box } = textOut; updPage(page, (g) => { g.ink = g.ink.filter((k) => !ids.includes(k.id)); (g.texts ||= []).push({ id: uid(), x: Math.round(box.x), y: Math.round(box.y), w: Math.max(200, Math.round(box.w)), size: 18, text: v }); }, { undoable: true }); setSel(null, []); };
  const addImage = async (i, p) => {
    const f = await pickFile('image/*'); if (!f) return;
    const att = await saveFile(f, f.name || 'Picture');
    const im = await new Promise((res) => { const x = new Image(); x.onload = () => res(x); x.onerror = () => res(null); x.src = URL.createObjectURL(f); });
    const w = 320, h = im ? Math.round(w * im.naturalHeight / im.naturalWidth) : 220; const id = uid();
    updPage(i, (g) => { (g.images ||= []).push({ id, att, x: Math.round(p[0] - w / 2), y: Math.round(p[1] - h / 2), w, h }); }, { undoable: true });
    ui({ tool: 'select' }); setSel(i, ['img:' + id]);
  };
  const pickElement = (el) => { const pg = pages[cur]; const strokes = placeElement(el, pg.w / 2, Math.min(pg.h - 80, (scroller.current.scrollTop - tops[cur] + scroller.current.clientHeight / 2) / zoom), 90); updPage(cur, (g) => { g.ink.push(...strokes); }, { undoable: true }); setPenPop(null); ui({ tool: 'select' }); setSel(cur, strokes.map((k) => 'ink:' + k.id)); };

  /* ----- pages ----- */
  const addPage = (after = cur, paper = pages[after]?.pdf != null ? (book.paper || 'lined') : pages[after]?.paper || book.paper) => { const prev = pages[after], fromPdf = prev?.pdf != null; const pg = blankPage(paper, fromPdf ? 816 : prev?.w || 816, fromPdf ? 1056 : prev?.h || 1056, fromPdf ? (book.tone || 'white') : prev?.tone || book.tone || 'white'); updBook(book.id, (b) => { b.pages.splice(after + 1, 0, pg); }, { undoable: true }); setTimeout(() => goTo(after + 1), 80); };
  const pageMenu = (i) => {
    const pg = pages[i]; const marked = (book.bookmarks || []).includes(pg.id);
    return [
      ['Add a page after', 'plus', () => addPage(i)],
      ['Duplicate page', 'duplicate', () => updBook(book.id, (b) => { const c = structuredClone(b.pages[i]); c.id = uid(); b.pages.splice(i + 1, 0, c); }, { undoable: true })],
      [marked ? 'Remove bookmark' : 'Bookmark', 'bookmark', () => toggleMark(pg.id)],
      ...(pg.pdf == null ? [
        [pg.w > pg.h ? 'Turn to portrait' : 'Turn to landscape', 'pages', () => updPage(i, (g) => { [g.w, g.h] = [g.h, g.w]; }, { undoable: true })],
        null, ...PAPERS.map(([k, n]) => [n + (pg.paper === k ? ' (current)' : ''), 'page', () => updPage(i, (g) => { g.paper = k; }, { undoable: true })]),
        null, ...Object.entries(TONES).map(([k, t]) => [t.name + ' page' + ((pg.tone || 'white') === k ? ' (current)' : ''), 'palette', () => updPage(i, (g) => { g.tone = k; }, { undoable: true })]),
        null, ['Use this look on every page', 'layers', () => updBook(book.id, (b) => { for (const g of b.pages) if (g.pdf == null) { g.paper = pg.paper; g.tone = pg.tone || 'white'; if ((g.w > g.h) !== (pg.w > pg.h)) [g.w, g.h] = [g.h, g.w]; } b.paper = pg.paper; b.tone = pg.tone; }, { undoable: true })]
      ] : []),
      null,
      ['Delete page', 'trash', () => { if (pages.length < 2) { toast('A notebook keeps at least one page'); return; } updBook(book.id, (b) => { b.pages.splice(i, 1); b.bookmarks = (b.bookmarks || []).filter((x) => x !== pg.id); }, { undoable: true }); toast('Page deleted', { label: 'Undo', run: undo }); }, { destructive: true }]
    ];
  };
  const toggleMark = (id) => updBook(book.id, (b) => { b.bookmarks = (b.bookmarks || []).includes(id) ? b.bookmarks.filter((x) => x !== id) : [...(b.bookmarks || []), id]; });
  const exportPdf = async () => { toast('Making your PDF…'); try { const blob = await exportBookPdf(book); download((book.title || 'Notebook') + '.pdf', blob, 'application/pdf'); toast('PDF saved'); } catch (e) { toast('Couldn’t make the PDF'); } };
  const makeSearchable = async () => {
    const st = getState().settings;
    if (!st.claudeOn || !st.claudeUrl) { toast('Reading handwriting uses Claude. Set it up in Settings › Claude.'); return; }
    const todo = pages.map((p, i) => [p, i]).filter(([p]) => p.ink.length && p.txFor !== p.ink.length);
    if (!todo.length) { toast('Your handwriting here is already searchable'); return; }
    toast(`Sending ${todo.length} page${todo.length > 1 ? 's' : ''} of handwriting to Claude…`, null, 6000);
    let n = 0;
    for (const [p, i] of todo) { try { const txt = await readHandwriting(st.claudeUrl, await inkPicture(p.ink.filter((k) => !isHl(k)))); updPage(i, (g) => { g.tx = txt; g.txFor = g.ink.length; }); n++; } catch { break; } }
    toast(n ? `${n} page${n > 1 ? 's' : ''} now searchable by handwriting` : 'Couldn’t reach Claude');
  };

  const selPg = sel.page != null ? pages[sel.page] : null;
  const box = selPg && sel.keys.size && !drag ? selBox(selPg, sel.keys) : null;
  const marks = book.bookmarks || [];
  const recs = book.recordings || [];
  const dragOff = (i, k) => (drag && !drag.scale && drag.page === i && sel.keys.has(k) ? [drag.dx, drag.dy] : [0, 0]);
  const live = stroke && stroke.pts ? { id: 'live', tool: stroke.tool, color: stroke.tool === 'hl' ? pen.hlColor : pen.color, w: stroke.tool === 'hl' ? pen.hlSize : pen.size, st: pen.stability, p: !!stroke.p && !!pen.pressureOn, pv: !!pen.pressureOn, pts: stroke.pts, shape: stroke.shape } : null;

  return (
    <div class="book">
      <header class="book-bar">
        <button class="ib" aria-label="Back to the Library" title="Library" onClick={() => ui({ view: 'library' })}><Icon d="chevLeft" size={20} /></button>
        <button class="ib" aria-label="Pages" title="Pages" aria-pressed={String(side)} onClick={() => { setSide(!side); ui({ bookSide: !side }); }}><Icon d="pages" size={20} /></button>
        <span class="book-title"><span class="serif">{book.title}</span><span class="muted">{cur + 1} of {pages.length}</span></span>
        <button class={'ib' + (marks.includes(pages[cur]?.id) ? ' tinted-soft' : '')} aria-label={marks.includes(pages[cur]?.id) ? 'Remove bookmark' : 'Bookmark this page'} title="Bookmark" onClick={() => toggleMark(pages[cur].id)}><Icon d="bookmark" size={20} /></button>
        <button class={'ib' + (recorder.rec ? ' rec-on' : '')} aria-label={recorder.rec ? `Stop recording, ${recorder.label}` : 'Record audio with your writing'} title="Record" onClick={() => (recorder.rec ? recorder.stop() : recorder.start())}><Icon d={recorder.rec ? 'stop' : 'mic'} size={20} /></button>
        {recs.length > 0 && !recorder.rec && <button class="ib" aria-label="Play recordings" aria-pressed={String(!!play)} onClick={() => setPlay(play ? null : { cur: recs[recs.length - 1].id, time: 0 })}><Icon d="waveform" size={20} /></button>}
        <button class="ib" aria-label="Make handwriting searchable" title="Make handwriting searchable" onClick={makeSearchable}><Icon d="search" size={20} /></button>
        <button class="ib" aria-label="Export as PDF" title="Export as PDF" onClick={exportPdf}><Icon d="export" size={20} /></button>
      </header>
      <div class="book-body">
        {side && (
          <aside class="book-side" aria-label="Pages and bookmarks">
            <div class="seg sm" role="tablist" aria-label="Show">
              <button role="tab" aria-selected={String(sideTab === 'pages')} aria-label="Pages" onClick={() => setSideTab('pages')}><Icon d="pages" size={16} /></button>
              <button role="tab" aria-selected={String(sideTab === 'marks')} aria-label="Bookmarks and contents" onClick={() => setSideTab('marks')}><Icon d="bookmark" size={16} /></button>
            </div>
            {sideTab === 'pages' ? (
              <div class="thumbs">
                {pages.map((pg, i) => (
                  <button key={pg.id} class={'thumb' + (i === cur ? ' on' : '')} aria-label={`Page ${i + 1}${marks.includes(pg.id) ? ', bookmarked' : ''}`} aria-current={i === cur ? 'page' : undefined} onClick={() => goTo(i)}
                    onContextMenu={(e) => { e.preventDefault(); openContext(e.clientX, e.clientY, pageMenu(i), 'Page ' + (i + 1)); }}
                    onPointerDown={(e) => { if (e.button) return; const t = setTimeout(() => openContext(e.clientX, e.clientY, pageMenu(i), 'Page ' + (i + 1)), 450); const c = () => { clearTimeout(t); removeEventListener('pointerup', c); removeEventListener('pointermove', c); }; addEventListener('pointerup', c); addEventListener('pointermove', (m) => { if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) > 8) c(); }); }}>
                    <span class="thumb-page" style={{ aspectRatio: `${pg.w} / ${pg.h}`, ...paperCss(pg, 0.12) }}>
                      {pg.pdf != null && <PdfCanvas att={book.att} n={pg.pdf} zoom={0.14} />}
                      <svg viewBox={`0 0 ${pg.w} ${pg.h}`} aria-hidden="true">{pg.ink.map((k) => <path key={k.id} d={inkPath(k)} fill={inkOn(k, pg)} fill-opacity={isHl(k) ? 0.4 : 1} />)}</svg>
                    </span>
                    <span class="thumb-n">{i + 1}{marks.includes(pg.id) && <Icon d="bookmark" size={10} />}</span>
                  </button>
                ))}
                <button class="thumb add" aria-label="Add a page" onClick={() => addPage(pages.length - 1)}><Icon d="plus" size={18} /></button>
              </div>
            ) : (
              <div class="marks">
                {marks.length === 0 && !(book.outline || []).length && <p class="muted" style={{ fontSize: 13, padding: 8 }}>Bookmark a page to find it here.</p>}
                {marks.map((id) => { const i = pages.findIndex((p) => p.id === id); return i < 0 ? null : <button key={id} class="row" onClick={() => goTo(i)}><Icon d="bookmark" size={16} /><span class="grow">Page {i + 1}</span></button>; })}
                {(book.outline || []).map((o, j) => <button key={j} class="row" style={{ paddingLeft: 12 + o.depth * 14 }} onClick={() => goTo(o.page)}><span class="grow">{o.title}</span><span class="muted" style={{ fontSize: 12 }}>{o.page + 1}</span></button>)}
              </div>
            )}
          </aside>
        )}
        <div ref={scroller} class={'book-scroll' + (fingerDraws() && tool !== 'select' ? ' draw-finger' : '')} onScroll={onScroll}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => setHover(null)}
          role="application" aria-label={`${book.title}. Apple Pencil writes; fingers scroll and pinch.`}>
          <div class="book-pages" style={{ paddingTop: GAP, gap: GAP }}>
            {pages.map((pg, i) => (
              <div key={pg.id} class="book-page" data-page={i} style={{ width: pg.w * zoom, height: pg.h * zoom, ...paperCss(pg, zoom) }}>
                {pg.pdf != null && <PdfCanvas att={book.att} n={pg.pdf} zoom={zoom} />}
                <svg class="page-ink" viewBox={`0 0 ${pg.w} ${pg.h}`} aria-hidden="true">
                  <TapeDefs />
                  {(pg.images || []).map((im) => { const o = dragOff(i, 'img:' + im.id); return <g key={im.id} transform={`translate(${o[0]} ${o[1]})`}><PageImage im={im} /></g>; })}
                  {[...pg.ink, ...(live && stroke.page === i ? [live] : [])].map((k0) => {
                    const sc = drag?.scale && drag.page === i && sel.keys.has('ink:' + k0.id); const k = sc ? scaleStrokes([k0], drag.box.x, drag.box.y, drag.f)[0] : k0;
                    const o = dragOff(i, 'ink:' + k.id); const on = sel.page === i && sel.keys.has('ink:' + k.id); const d = inkPath(k, k.id === 'live' && !k.shape);
                    return <g key={k.id} transform={`translate(${o[0]} ${o[1]})`} opacity={ghosted(k, play) ? 0.12 : 1}>
                      {on && <path d={d} fill="none" stroke="var(--acc2)" stroke-opacity=".5" stroke-width={10 / zoom} />}
                      <path d={d} fill={inkOn(k, pg)} fill-opacity={isHl(k) ? 0.4 : 1} stroke={isHl(k) ? 'none' : inkOn(k, pg)} stroke-width={isHl(k) ? 0 : Math.max(0.5, 0.8 / zoom)} stroke-linejoin="round" />
                    </g>;
                  })}
                  {(pg.tapes || []).map((tp) => { const o = dragOff(i, 'tape:' + tp.id); return <rect key={tp.id} x={tp.x + o[0]} y={tp.y + o[1]} width={tp.w} height={tp.h} rx="3" fill={tp.hidden ? TAPE_FILL : 'transparent'} stroke={sel.keys.has('tape:' + tp.id) && sel.page === i ? 'var(--acc2)' : tp.hidden ? 'rgba(0,0,0,.08)' : '#C9A85C'} stroke-width={1.5 / zoom} stroke-dasharray={tp.hidden ? undefined : `${5 / zoom} ${4 / zoom}`} />; })}
                  {tapeDraft && tapeDraft.page === i && <rect x={Math.min(tapeDraft.a[0], tapeDraft.b[0])} y={Math.min(tapeDraft.a[1], tapeDraft.b[1])} width={Math.abs(tapeDraft.a[0] - tapeDraft.b[0])} height={Math.abs(tapeDraft.a[1] - tapeDraft.b[1])} fill={TAPE_FILL} opacity=".85" rx="3" />}
                  {lasso && lasso.page === i && <path d={path(pen.lasso === 'rect' ? rectPoly(lasso.pts[0], lasso.pts[lasso.pts.length - 1]) : lasso.pts) + 'Z'} fill="var(--acc2)" fill-opacity=".08" stroke="#3D4A43" stroke-width={1.5 / zoom} stroke-dasharray={`${6 / zoom} ${5 / zoom}`} />}
                  {box && sel.page === i && <rect x={box.x - 8} y={box.y - 8} width={box.w + 16} height={box.h + 16} fill="none" stroke="var(--acc2)" stroke-width={1.2 / zoom} stroke-dasharray={`${6 / zoom} ${4 / zoom}`} rx={6 / zoom} />}
                  <LaserTrail trail={laser.trail.filter((q) => q[0] === i).map((q) => [q[1], q[2], q[3]])} z={zoom} />
                  {hover && hover[0] === i && !stroke && <circle cx={hover[1]} cy={hover[2]} r={tool === 'erase' ? 8 / zoom : Math.max(1.5, (tool === 'hl' ? pen.hlSize : pen.size) / 2)} fill={tool === 'erase' ? 'none' : inkColor({ color: tool === 'hl' ? pen.hlColor : pen.color }, true)} fill-opacity={tool === 'hl' ? 0.4 : 0.85} stroke="#7E8A84" stroke-width={1 / zoom} />}
                </svg>
                {(pg.texts || []).map((t) => { const o = dragOff(i, 'text:' + t.id); return (
                  <textarea key={t.id} id={'tx-' + t.id} class={'page-text' + (sel.page === i && sel.keys.has('text:' + t.id) ? ' on' : '')} aria-label="Text box" placeholder="Type here" defaultValue={t.text}
                    style={{ left: (t.x + o[0]) * zoom, top: (t.y + o[1]) * zoom, width: (t.w || 320) * zoom, fontSize: (t.size || 18) * zoom, color: pg.pdf != null ? '#1B2A3A' : toneOf(pg).ink }}
                    onPointerDown={(e) => { if (tool === 'select' || tool === 'text') e.stopPropagation(); }}
                    onInput={(e) => { e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = e.currentTarget.scrollHeight + 'px'; }}
                    onBlur={(e) => { const v = e.currentTarget.value; if (!v.trim()) updPage(i, (g) => { g.texts = g.texts.filter((x) => x.id !== t.id); }); else if (v !== t.text) updPage(i, (g) => { g.texts.find((x) => x.id === t.id).text = v; }, { undoable: true }); }} />
                ); })}
                {box && sel.page === i && ![...sel.keys].some((k) => objOf(pg, k)?.locked) && <span class="scale-handle page" role="button" aria-label="Scale selection" style={{ left: (box.x + box.w + 8) * zoom - 14, top: (box.y + box.h + 8) * zoom - 14 }}
                  onPointerDown={(e) => { e.stopPropagation(); e.currentTarget.setPointerCapture?.(e.pointerId); const r = e.currentTarget.parentElement.getBoundingClientRect(); setDrag({ scale: true, page: i, box, f: 1, start: [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom], r }); }} />}
              </div>
            ))}
            <button class="add-page" aria-label="Add a page at the end" onClick={() => addPage(pages.length - 1)}><Icon d="plus" size={22} /></button>
          </div>
        </div>
      </div>

      {sel.page != null && sel.keys.size > 0 && !drag && (
        <SelectionBar count={sel.keys.size} hasInk={selInk().length > 0} locked={[...sel.keys].every((k) => objOf(pages[sel.page], k)?.locked)}
          onRecolor={recolor} onRestyle={restyleSel} onText={toText} onCard={() => makeCard(selInk(), { book: book.id, page: pages[sel.page].id }, setModal)} onElement={() => saveElement(selInk())}
          onLock={lockSel} onDuplicate={dupSel} onDelete={delSel} onDone={() => setSel(null, [])} />
      )}
      {textOut && <TextResult text={textOut.text} onReplace={replaceWithText} onClose={() => setTextOut(null)} />}
      {recorder.rec && <div class="float rec-pill glass" role="status" style={{ top: 76, right: 16 }}><span class="rec-dot" />{recorder.label}</div>}
      {play && <Playback recordings={recs} cur={play.cur} setCur={(c) => setPlay((p) => ({ ...p, cur: c }))} time={play.time} setTime={(t) => setPlay((p) => (p ? { ...p, time: t } : p))} seekTo={play.seek} onClose={() => setPlay(null)} />}

      <div class="float toolbar glass" role="toolbar" aria-label="Pencil tools" style={{ bottom: 16, left: '50%', transform: 'translateX(-50%)' }}>
        {TOOLS.filter((x) => tray || (x && x[0] === tool)).map((x, j) => x ? <button key={x[0]} class={'tb' + (x[0] === 'pen' ? ' ink' : '')} aria-label={tool === x[0] && ['pen', 'hl', 'erase', 'lasso'].includes(x[0]) ? x[1] + ' settings' : x[1]} title={x[1]} aria-pressed={String(tool === x[0] || (x[0] === 'elements' && penPop === 'elements'))}
          onClick={() => { if (x[0] === 'elements') { setPenPop(penPop === 'elements' ? null : 'elements'); return; } if (['pen', 'hl', 'erase', 'lasso'].includes(x[0]) && tool === x[0]) { setPenPop(penPop === x[0] ? null : x[0]); return; } setPenPop(null); ui({ tool: x[0] }); }}>
          <Icon d={x[2]} size={18} />{(x[0] === 'pen' || x[0] === 'hl') && <span class="tb-swatch" style={{ background: x[0] === 'pen' && (pen.color === 'ink' || !pen.color) ? (pages[cur]?.pdf != null ? '#1B2A3A' : toneOf(pages[cur]).ink) : inkColor({ color: x[0] === 'pen' ? pen.color : pen.hlColor }, true) }} />}</button> : <span key={j} class="sep" />)}
        {tray && <><span class="sep" />
        <button class="tb" aria-label="Undo" disabled={!canUndo()} onClick={undo}><Icon d="undo" size={18} /></button>
        <button class="tb" aria-label="Redo" disabled={!canRedo()} onClick={redo}><Icon d="redo" size={18} /></button></>}
        <button class="tb" aria-label={tray ? 'Hide tools' : 'Show tools'} aria-expanded={String(tray)} onClick={() => { ui({ tray: !tray }); setPenPop(null); }}><span style={{ display: 'flex', transform: tray ? 'none' : 'rotate(180deg)' }}><Icon d="chevDown" size={16} /></span></button>
      </div>
      {(penPop === 'pen' || penPop === 'hl') && <PenSettings kind={penPop} pen={pen} setPen={setPen} onClose={() => setPenPop(null)} />}
      {penPop === 'erase' && <EraserPop pen={pen} setPen={setPen} />}
      {penPop === 'lasso' && <LassoPop pen={pen} setPen={setPen} />}
      {penPop === 'elements' && <ElementsPop s={s} onPick={pickElement} onClose={() => setPenPop(null)} />}
      <div class="float vgroup glass zoom-ctl" role="group" aria-label="Zoom">
        <button class="ib" aria-label="Zoom in" onClick={() => zoomTo(zoom * 1.2)}><Icon d="plus" size={18} /></button>
        <button class="ib" aria-label="Zoom out" onClick={() => zoomTo(zoom / 1.2)}><Icon d="minus" size={18} /></button>
      </div>
    </div>
  );
}
