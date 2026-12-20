// Controls shared by whiteboards and notebook pages: the selection bar, tool option menus,
// the elements library, and the actions behind lasso (to text, review card, element).
import { useEffect, useState } from 'preact/hooks';
import { update, getState } from './store.js';
import { uid } from './model.js';
import { Icon, Dialog, toast } from './ui.jsx';
import { PEN_COLORS, inkPath, inkColor, isHl } from './ink.js';
import { strokesSvg, svgToPng, strokesBox, moveStrokes, scaleStrokes, BUILTIN_ELEMENTS } from './ink-tools.js';
import { readHandwriting } from './claude.js';
import { cardFromPicture } from './study.jsx';

export function SelectionBar({ count, hasInk, locked, single, onRecolor, onRestyle, onText, onCard, onElement, onLock, onDuplicate, onDelete, onDone, onConnect }) {
  const [pop, setPop] = useState(null);
  return (
    <div class="float toolbar glass pop-in" role="toolbar" aria-label={`${count} selected`} style={{ top: 16, left: '50%', transform: 'translateX(-50%)' }}>
      <span class="sel-count" aria-hidden="true">{count}</span>
      {hasInk && <div style={{ position: 'relative' }}>
        <button class="tb" aria-label="Color" title="Color" aria-expanded={String(pop === 'color')} onClick={() => setPop(pop === 'color' ? null : 'color')}><Icon d="palette" size={18} /></button>
        {pop === 'color' && <div class="float glass pop-in swatch-pop" role="radiogroup" aria-label="Ink color">{PEN_COLORS.map(([c, n]) => <button key={c} role="radio" aria-checked="false" aria-label={n} style={{ background: inkColor({ color: c }) }} onClick={() => { onRecolor(c); setPop(null); }} />)}</div>}
      </div>}
      {hasInk && <button class="tb" aria-label="Restyle handwriting" title="Restyle handwriting" onClick={onRestyle}><Icon d="wand" size={18} /></button>}
      {hasInk && <button class="tb" aria-label="Convert to text" title="Convert to text" onClick={onText}><Icon d="textT" size={18} /></button>}
      <button class="tb" aria-label="Make a review card" title="Make a review card" onClick={onCard}><Icon d="cards" size={18} /></button>
      {hasInk && <button class="tb" aria-label="Save as element" title="Save as element" onClick={onElement}><Icon d="element" size={18} /></button>}
      {single && onConnect && <button class="tb" aria-label="Add a connected card" title="Add a connected card" onClick={onConnect}><Icon d="branch" size={18} /></button>}
      <button class="tb" aria-label={locked ? 'Unlock' : 'Lock in place'} title={locked ? 'Unlock' : 'Lock in place'} aria-pressed={String(!!locked)} onClick={onLock}><Icon d={locked ? 'unlock' : 'lock'} size={18} /></button>
      <span class="sep" />
      <button class="tb" aria-label="Duplicate" title="Duplicate" onClick={onDuplicate}><Icon d="duplicate" size={18} /></button>
      <button class="tb danger" aria-label="Delete" title="Delete" onClick={onDelete}><Icon d="trash" size={18} /></button>
      <span class="sep" />
      <button class="tb" aria-label="Done" title="Done" onClick={onDone}><Icon d="check" size={18} /></button>
    </div>
  );
}

// Option menus that open when you tap the eraser or lasso a second time.
export function EraserPop({ pen, setPen }) {
  const mode = pen.eraser || 'stroke', only = pen.eraseOnly || 'all';
  const R = ({ v, cur, set, icon, label }) => <button class="opt" role="radio" aria-checked={String(cur === v)} aria-label={label} title={label} onClick={() => set(v)}><Icon d={icon} size={20} /></button>;
  return (
    <div class="float glass pen-pop pop-in" role="dialog" aria-label="Eraser options">
      <div class="opt-row" role="radiogroup" aria-label="Eraser">
        <R v="stroke" cur={mode} set={(v) => setPen({ eraser: v })} icon="eraseStroke" label="Erase whole strokes" />
        <R v="precise" cur={mode} set={(v) => setPen({ eraser: v })} icon="erasePrecise" label="Erase only where you touch" />
      </div>
      <div class="opt-row" role="radiogroup" aria-label="Erase">
        <R v="all" cur={only} set={(v) => setPen({ eraseOnly: v })} icon="layers" label="Erase everything" />
        <R v="pen" cur={only} set={(v) => setPen({ eraseOnly: v })} icon="pen" label="Erase pen only" />
        <R v="hl" cur={only} set={(v) => setPen({ eraseOnly: v })} icon="highlighter" label="Erase highlighter only" />
      </div>
    </div>
  );
}
export function LassoPop({ pen, setPen }) {
  const m = pen.lasso || 'free';
  return (
    <div class="float glass pen-pop pop-in" role="dialog" aria-label="Lasso options">
      <div class="opt-row" role="radiogroup" aria-label="Lasso shape">
        <button class="opt" role="radio" aria-checked={String(m === 'free')} aria-label="Freeform lasso" title="Freeform lasso" onClick={() => setPen({ lasso: 'free' })}><Icon d="lasso" size={20} /></button>
        <button class="opt" role="radio" aria-checked={String(m === 'rect')} aria-label="Rectangle lasso" title="Rectangle lasso" onClick={() => setPen({ lasso: 'rect' })}><Icon d="rectSel" size={20} /></button>
      </div>
    </div>
  );
}

function ElementThumb({ el }) {
  const { svg } = strokesSvg(el.ink, { pad: 6 });
  return <span class="el-thumb" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}
export function ElementsPop({ s, onPick, onClose }) {
  const all = [...BUILTIN_ELEMENTS, ...(s.elements || [])];
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return (
    <div class="float glass el-pop pop-in" role="dialog" aria-label="Elements">
      <div class="el-grid">
        {all.map((el) => <button key={el.id} class="el-btn" aria-label={'Add ' + el.name} title={el.name} onClick={() => onPick(el)}
          onContextMenu={(e) => { if (el.builtIn) return; e.preventDefault(); update((x) => { x.elements = x.elements.filter((y) => y.id !== el.id); }, { undoable: true }); toast('Element removed'); }}><ElementThumb el={el} /></button>)}
      </div>
      {!(s.elements || []).length && <p class="muted" style={{ fontSize: 13, margin: 0 }}>Lasso any drawing and save it here.</p>}
    </div>
  );
}
// Place an element's ink centered on a point, about `size` wide.
export function placeElement(el, cx, cy, size = 90) {
  const b = strokesBox(el.ink); const f = size / Math.max(b.w, b.h, 1);
  const moved = moveStrokes(el.ink.map((k) => ({ ...k, id: uid() })), cx - (b.x + b.w / 2), cy - (b.y + b.h / 2));
  return scaleStrokes(moved, cx, cy, f).map((k) => ({ ...k, w: Math.max(1.5, k.w) }));
}
export function saveElement(strokes) {
  const b = strokesBox(strokes);
  const ink = moveStrokes(strokes.map((k) => ({ ...k, id: uid(), rec: undefined, t: undefined })), -b.x, -b.y);
  const n = (getState().elements || []).length + 1;
  update((x) => { (x.elements ||= []).push({ id: uid(), name: 'Element ' + n, ink }); }, { undoable: true });
  toast('Saved to elements');
}
export async function inkPicture(strokes) { return svgToPng(strokesSvg(strokes, { pad: 16, bg: '#ffffff' }).svg, 2); }
export async function makeCard(strokes, src, setModal) {
  if (!strokes.length) { toast('Select some handwriting first'); return; }
  await cardFromPicture(await inkPicture(strokes), src, setModal);
}

// Handwriting to text through Claude, only for the ink you selected and only when you tap it.
export async function inkToText(strokes) {
  const st = getState().settings;
  if (!st.claudeOn || !st.claudeUrl) { toast('Converting handwriting uses Claude. Set it up in Settings › Claude.'); return null; }
  toast('Reading your handwriting…', null, 8000);
  try {
    const txt = await readHandwriting(st.claudeUrl, await inkPicture(strokes));
    if (!txt) { toast('No words found in that selection'); return null; }
    return txt;
  } catch { toast('Couldn’t reach Claude. Check your connection and Settings › Claude.'); return null; }
}
export function TextResult({ text, onReplace, onClose }) {
  const [v, setV] = useState(text);
  return (
    <Dialog title="Handwriting as text" onClose={onClose} width={520}>
      <textarea class="field" rows={6} aria-label="Text" value={v} onInput={(e) => setV(e.currentTarget.value)} style={{ fontSize: 16, lineHeight: 1.5 }} />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button class="ib" aria-label="Copy" title="Copy" onClick={() => { navigator.clipboard?.writeText(v); toast('Copied'); }}><Icon d="copy" size={18} /></button>
        <button class="btn primary" onClick={() => { onReplace(v); onClose(); }}><Icon d="textT" size={18} />Replace ink with text</button>
      </div>
    </Dialog>
  );
}

// Laser pointer: a bright trail that fades after a second and is never saved.
export function useLaser() {
  const [trail, setTrail] = useState([]); const raf = { id: 0 };
  const add = (p) => setTrail((t) => [...t.filter((q) => performance.now() - q[2] < 900), [p[0], p[1], performance.now()]]);
  useEffect(() => {
    if (!trail.length) return;
    const id = requestAnimationFrame(() => setTrail((t) => t.filter((q) => performance.now() - q[2] < 900)));
    return () => cancelAnimationFrame(id);
  }, [trail]);
  return { trail, add };
}
export function LaserTrail({ trail, z = 1 }) {
  if (trail.length < 2) return null;
  const now = performance.now();
  return <g aria-hidden="true">{trail.slice(1).map((q, i) => { const a = trail[i]; const age = (now - q[2]) / 900; return <line key={i} x1={a[0]} y1={a[1]} x2={q[0]} y2={q[1]} stroke="#FF3B30" stroke-width={(6 * (1 - age) + 1) / z} stroke-linecap="round" opacity={Math.max(0, 1 - age)} />; })}<circle cx={trail[trail.length - 1][0]} cy={trail[trail.length - 1][1]} r={7 / z} fill="#FF3B30" opacity=".9" /></g>;
}
export const TAPE_FILL = 'url(#tape-pattern)';
export const TapeDefs = () => (
  <defs>
    <pattern id="tape-pattern" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="12" height="12" fill="#E9D9A6" /><rect width="6" height="12" fill="#F1E5BD" />
    </pattern>
  </defs>
);
