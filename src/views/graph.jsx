// The map: every unit, lesson, note and tag, and how they connect. Built to be read without words:
// size is importance, color is kind, brass is today. Tap a dot to light up its neighborhood and see
// a preview; tap it again to open. Drag to pan, pinch or double-tap to zoom.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { forceSimulation, forceLink, forceManyBody, forceCollide, forceX, forceY } from 'd3-force';
import { ui, settings as setS } from '../store.js';
import { Icon } from '../ui.jsx';
import { plain, tagsOf } from '../model.js';
import { schedule } from '../util.js';

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function buildGraph(s, show) {
  const nodes = [], links = [], byId = new Map();
  const add = (n) => { if (!byId.has(n.id)) { byId.set(n.id, n); nodes.push(n); } return byId.get(n.id); };
  const link = (a, b, kind) => { if (a !== b && byId.has(a) && byId.has(b)) links.push({ source: a, target: b, kind }); };
  const today = iso(new Date());
  const titles = []; // things a note can mention by name
  for (const u of s.units) {
    add({ id: 'u:' + u.id, kind: 'unit', label: u.title, sub: u.course, go: () => ui({ unitId: u.id, view: 'map' }) });
    titles.push([u.title, 'u:' + u.id]);
    if (show.plan) {
      const todays = new Set(schedule(u).days.filter((d) => d.iso === today && d.slot && !d.off).map((d) => d.slot.code));
      for (const it of u.items) {
        const lesson = /^L\d+$/.test(it.code), key = /^(Q1|PT)$/.test(it.code);
        if (!lesson && !key) continue;
        const id = `i:${u.id}:${it.id}`;
        add({ id, kind: todays.has(it.code) ? 'today' : lesson ? 'lesson' : 'card', label: it.title, sub: `${u.title}, ${it.code === 'PT' ? 'performance task' : it.code === 'Q1' ? 'driving question' : 'lesson ' + it.code.slice(1)}`,
          go: () => ui({ unitId: u.id, view: lesson ? 'lesson' : 'map', sel: lesson ? it.code : it.id }) });
        link('u:' + u.id, id, 'plan');
        if (it.title && it.title.length > 4) titles.push([it.title, id]);
      }
    }
  }
  if (show.notes) {
    for (const n of s.notes) add({ id: 'n:' + n.id, kind: 'note', label: n.title || 'New note', sub: n.locked ? 'Locked' : plain(n.html).split('\n').find((l) => l.trim()) || 'No text yet', go: () => ui({ view: 'notes', noteId: n.id, notesFilter: 'all' }) });
    for (const n of s.notes) {
      if (n.locked) continue;
      const html = n.html || '';
      for (const m of html.matchAll(/data-note="([^"]+)"/g)) link('n:' + n.id, 'n:' + m[1], 'note');
      const text = plain(html).toLowerCase() + ' ' + (n.title || '').toLowerCase();
      for (const [t, id] of titles) if (text.includes(t.toLowerCase())) link('n:' + n.id, id, 'mention');
      if (show.tags) for (const t of tagsOf(html)) { add({ id: 't:' + t, kind: 'tag', label: '#' + t, sub: 'Tag', go: () => ui({ view: 'notes', notesFilter: 'tag:' + t }) }); link('n:' + n.id, 't:' + t, 'tag'); }
    }
  }
  const deg = new Map(); for (const l of links) { deg.set(l.source, (deg.get(l.source) || 0) + 1); deg.set(l.target, (deg.get(l.target) || 0) + 1); }
  for (const n of nodes) {
    const d = deg.get(n.id) || 0; n.deg = d;
    n.r = n.kind === 'unit' ? 15 : n.kind === 'today' ? 9 : n.kind === 'tag' ? 4 : n.kind === 'card' ? 6 : 5 + Math.min(6, Math.sqrt(d) * 1.4);
  }
  return { nodes, links };
}

// Lay out once per change; dots that existed keep their place so the map never reshuffles itself.
const memory = new Map();
function layout(g) {
  for (const n of g.nodes) { const p = memory.get(n.id); if (p) { n.x = p[0]; n.y = p[1]; } }
  const fresh = g.nodes.some((n) => n.x == null);
  const sim = forceSimulation(g.nodes)
    .force('link', forceLink(g.links).id((d) => d.id).distance((l) => (l.kind === 'tag' ? 40 : l.kind === 'plan' ? 64 : 80)).strength((l) => (l.kind === 'tag' ? 0.25 : 0.7)))
    .force('charge', forceManyBody().strength((d) => (d.kind === 'unit' ? -1400 : d.kind === 'tag' ? -40 : -120)).distanceMax(900))
    .force('collide', forceCollide((d) => d.r + (d.kind === 'tag' ? 8 : 16)).iterations(2))
    .force('x', forceX(0).strength(0.05)).force('y', forceY(0).strength(0.05))
    .alpha(fresh ? 1 : 0.25).stop();
  const ticks = Math.min(320, 80 + g.nodes.length);
  for (let i = 0; i < ticks; i++) sim.tick();
  for (const n of g.nodes) memory.set(n.id, [n.x, n.y]);
  return g;
}

const KIND = {
  unit: { icon: 'map', name: 'Unit', open: 'Open board' },
  lesson: { icon: 'clock', name: 'Lesson', open: 'Open lesson' },
  today: { icon: 'clock', name: 'Today', open: 'Open lesson' },
  card: { icon: 'map', name: 'Plan', open: 'Open on board' },
  note: { icon: 'notebook', name: 'Note', open: 'Open note' },
  tag: { icon: 'tag', name: 'Tag', open: 'Show notes' }
};

export function GraphMap({ s }) {
  const st = s.settings.map || {};
  const show = { notes: st.notes !== false, plan: st.plan !== false, tags: st.tags !== false };
  const setShow = (k) => setS({ map: { ...st, [k]: !show[k] } });
  const sig = JSON.stringify([s.units.map((u) => [u.id, u.title, u.items.map((i) => i.code + i.title)]), s.notes.map((n) => [n.id, n.title, n.locked ? 1 : (n.html || '').length]), show]);
  const g = useMemo(() => layout(buildGraph(s, show)), [sig]);
  const box = useRef(); const [size, setSize] = useState([600, 600]);
  // The camera lives in a ref and moves one <g> directly, so a pan or pinch never re-renders the dots.
  // Only when zoom crosses a step (about 19%) do stroke widths and labels re-render to match.
  const camR = useRef(null); const layer = useRef();
  const [kq, setKq] = useState(0); // quantized zoom; 0 = camera not placed yet
  const quant = (k) => Math.pow(2, Math.round(Math.log2(k) * 4) / 4);
  const settle = useRef(); const kqR = useRef(0); const still = useRef();
  const setCam = (c, live) => {
    camR.current = c;
    if (box.current) { box.current.classList.add('moving'); clearTimeout(still.current); still.current = setTimeout(() => box.current?.classList.remove('moving'), 160); }
    if (layer.current) layer.current.setAttribute('transform', `translate(${c.x} ${c.y}) scale(${c.k})`);
    const q = quant(c.k);
    clearTimeout(settle.current);
    if (!kqR.current || !live) { kqR.current = q; setKq(q); }
    else if (q !== kqR.current) settle.current = setTimeout(() => { kqR.current = q; setKq(q); }, 140); // redraw once the pinch rests
  };
  const [sel, setSel] = useState(null);
  const [hover, setHover] = useState(null);
  const ptrs = useRef(new Map()); const gest = useRef(null); const lastTap = useRef(0);

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height]));
    ro.observe(box.current); return () => ro.disconnect();
  }, []);
  const fit = (anim) => {
    if (!g.nodes.length) return setCam({ x: size[0] / 2, y: size[1] / 2, k: 1 });
    const xs = g.nodes.map((n) => n.x), ys = g.nodes.map((n) => n.y);
    const x0 = Math.min(...xs) - 100, x1 = Math.max(...xs) + 100, y0 = Math.min(...ys) - 70, y1 = Math.max(...ys) + 90;
    const k = Math.max(0.12, Math.min(1.6, Math.min(size[0] / (x1 - x0), size[1] / (y1 - y0))));
    const to = { x: size[0] / 2 - ((x0 + x1) / 2) * k, y: size[1] / 2 - ((y0 + y1) / 2) * k, k };
    anim && camR.current ? glide(to) : setCam(to);
  };
  useEffect(() => { if (size[0] > 10) fit(!!camR.current); }, [size[0] > 10, sig]);
  useEffect(() => { if (sel && !g.nodes.some((n) => n.id === sel)) setSel(null); }, [sig]);

  // Smooth camera moves for fit, focus and double-tap zoom.
  const raf = useRef();
  const glide = (to) => {
    cancelAnimationFrame(raf.current);
    const from = camR.current || to, t0 = performance.now(), D = 380;
    if (document.querySelector('.app.reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches) return setCam(to);
    const step = (t) => { const p = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - p, 3); setCam({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k: from.k + (to.k - from.k) * e }, p < 1); if (p < 1) raf.current = requestAnimationFrame(step); };
    raf.current = requestAnimationFrame(step);
  };
  const zoomAt = (px, py, k2) => { const c = camR.current; k2 = Math.max(0.12, Math.min(3.5, k2)); return { k: k2, x: px - ((px - c.x) / c.k) * k2, y: py - ((py - c.y) / c.k) * k2 }; };

  const neighbors = useMemo(() => {
    if (!sel) return null; const set = new Set([sel]);
    for (const l of g.links) { const a = l.source.id ?? l.source, b = l.target.id ?? l.target; if (a === sel) set.add(b); if (b === sel) set.add(a); }
    return set;
  }, [sel, g]);
  const selNode = sel && g.nodes.find((n) => n.id === sel);

  const local = (e) => { const r = box.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const onDown = (e) => {
    if (e.target.closest('.map-ui')) return;
    box.current.setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, local(e));
    const node = e.target.closest('[data-node]')?.dataset.node || null;
    if (ptrs.current.size === 2) { const [a, b] = [...ptrs.current.values()]; gest.current = { pinch: true, d0: Math.hypot(a[0] - b[0], a[1] - b[1]), c0: camR.current, m0: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
    gest.current = { start: local(e), c0: camR.current, node, moved: false };
  };
  const onMove = (e) => {
    if (!ptrs.current.has(e.pointerId)) { const n = e.target.closest?.('[data-node]')?.dataset.node; if (e.pointerType === 'mouse') setHover(n || null); return; }
    ptrs.current.set(e.pointerId, local(e));
    const G = gest.current; if (!G) return;
    if (G.pinch && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const k = Math.max(0.12, Math.min(3.5, G.c0.k * d / G.d0));
      setCam({ k, x: m[0] - ((G.m0[0] - G.c0.x) / G.c0.k) * k, y: m[1] - ((G.m0[1] - G.c0.y) / G.c0.k) * k }, true); return;
    }
    const p = local(e), dx = p[0] - G.start[0], dy = p[1] - G.start[1];
    if (!G.moved && Math.hypot(dx, dy) < 6) return;
    G.moved = true; cancelAnimationFrame(raf.current);
    setCam({ ...G.c0, x: G.c0.x + dx, y: G.c0.y + dy });
  };
  const onUp = (e) => {
    ptrs.current.delete(e.pointerId);
    const G = gest.current; if (!G) return;
    if (G.pinch) { if (ptrs.current.size === 0) gest.current = null; return; }
    gest.current = null;
    if (G.moved) return;
    const now = performance.now(), dbl = now - lastTap.current < 300; lastTap.current = now;
    if (G.node) { if (sel === G.node) { g.nodes.find((n) => n.id === G.node)?.go(); } else setSel(G.node); return; }
    if (dbl) { glide(zoomAt(G.start[0], G.start[1], camR.current.k * 1.8)); return; }
    setSel(null);
  };
  const onWheel = (e) => {
    e.preventDefault(); cancelAnimationFrame(raf.current);
    const p = local(e), c = camR.current; if (!c) return;
    if (e.ctrlKey || e.metaKey) setCam(zoomAt(p[0], p[1], c.k * Math.exp(-e.deltaY * 0.01)), true);
    else setCam({ ...c, x: c.x - e.deltaX, y: c.y - e.deltaY });
  };
  const wheelR = useRef(); wheelR.current = onWheel;
  useEffect(() => { const el = box.current, h = (e) => wheelR.current(e); el.addEventListener('wheel', h, { passive: false }); return () => el.removeEventListener('wheel', h); }, []);

  const k = kq || 1;
  const hubs = useMemo(() => new Set(g.nodes.filter((n) => n.kind !== 'unit' && n.kind !== 'tag').sort((a, b) => b.deg - a.deg).slice(0, 10).map((n) => n.id)), [g]);
  const many = g.nodes.length > 120;
  const labelOn = (n) => n.kind === 'unit' || n.kind === 'today' || n.id === hover || (neighbors ? neighbors.has(n.id) && (neighbors.size < 40 || n.id === sel || n.kind !== 'tag') : k >= (many ? 1.8 : 1.25) || (hubs.has(n.id) && k >= 0.9));
  const empty = g.nodes.length < 2;
  const drawing = useMemo(() => <>
          {['plan', 'note', 'mention', 'tag', 'on'].map((kind) => {
            // One path per kind of connection instead of thousands of lines: far cheaper to paint.
            let d = '';
            for (const l of g.links) {
              const on = sel && (l.source.id === sel || l.target.id === sel);
              if (kind === 'on' ? !on : on || l.kind !== kind) continue;
              if (kind !== 'on' && many && k < 0.9 && (kind === 'tag' || kind === 'mention')) continue; // overview stays calm
              d += `M${l.source.x.toFixed(1)} ${l.source.y.toFixed(1)}L${l.target.x.toFixed(1)} ${l.target.y.toFixed(1)}`;
            }
            return d && <path key={kind} d={d} class={'gl ' + kind + (kind !== 'on' && neighbors ? ' dim' : '')} fill="none" stroke-width={(kind === 'on' ? 1.8 : 1.1) / k} />;
          })}
          {g.nodes.map((n) => {
            const dim = neighbors && !neighbors.has(n.id);
            return (
              <g key={n.id} data-node={n.id} class={'gn ' + n.kind + (n.id === sel ? ' sel' : '') + (dim ? ' dim' : '')} transform={`translate(${n.x} ${n.y})`}>
                {n.kind === 'today' && <circle r={n.r + 9} class="halo" />}
                <circle r={Math.max(n.r, 12 / k)} class="hit" />
                <circle r={n.r} class="dot" stroke-width={1.6 / Math.max(1, k * 0.8)} />
                {n.id === sel && <circle r={n.r + 5} class="ring" stroke-width={2 / k} />}
                {labelOn(n) && <text y={n.r + 14 / k} font-size={(n.kind === 'unit' ? 14 : 12) / k} stroke-width={4 / k} class={n.kind === 'unit' ? 'serif' : ''}>{n.label.length > 32 ? n.label.slice(0, 30) + '…' : n.label}</text>}
              </g>
            );
          })}
  </>, [g, kq, sel, hover, neighbors, hubs, many]);

  return (
    <div class="graph" ref={box} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerLeave={() => setHover(null)}>
      <svg class="graph-svg" role="img" aria-label={`Map of ${g.nodes.length} units, lessons, notes and tags, with ${g.links.length} connections`} style={kq ? null : { visibility: 'hidden' }}>
        <g ref={layer}>{drawing}</g>
      </svg>
      {empty && <div class="graph-empty"><svg width="120" height="70" viewBox="0 0 120 70" aria-hidden="true"><line x1="20" y1="50" x2="60" y2="20" /><line x1="60" y1="20" x2="100" y2="44" /><line x1="60" y1="20" x2="62" y2="58" /><circle cx="20" cy="50" r="5" /><circle cx="60" cy="20" r="9" /><circle cx="100" cy="44" r="5" /><circle cx="62" cy="58" r="4" /></svg><span>Notes and plans appear here, connected.</span></div>}
      <div class="map-ui map-tools glass" role="toolbar" aria-label="Map">
        <button class="tb" aria-label="Show notes" title="Notes" aria-pressed={String(show.notes)} onClick={() => setShow('notes')}><Icon d="notebook" size={18} /></button>
        <button class="tb" aria-label="Show units and lessons" title="Units and lessons" aria-pressed={String(show.plan)} onClick={() => setShow('plan')}><Icon d="map" size={18} /></button>
        <button class="tb" aria-label="Show tags" title="Tags" aria-pressed={String(show.tags)} onClick={() => setShow('tags')}><Icon d="tag" size={18} /></button>
        <span class="sep" />
        <button class="tb" aria-label="Fit everything" title="Fit" onClick={() => fit(true)}><Icon d="fit" size={18} /></button>
      </div>
      {selNode && (
        <div class="map-ui map-card pop-in" key={selNode.id}>
          <span class={'mc-dot ' + selNode.kind}><Icon d={KIND[selNode.kind].icon} size={18} /></span>
          <span class="mc-text"><span class="mc-title">{selNode.label}</span><span class="mc-sub">{selNode.sub}</span></span>
          <button class="ib tinted" aria-label={KIND[selNode.kind].open} title={KIND[selNode.kind].open} onClick={selNode.go}><Icon d="chevRight" size={20} /></button>
        </div>
      )}
    </div>
  );
}
