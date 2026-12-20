// Ink for the board: smooth, pressure-aware strokes drawn as filled outlines (perfect-freehand),
// so they stay sharp at any zoom. Each stroke's outline is computed once and cached.
import { getStroke } from 'perfect-freehand';

export const PEN_COLORS = [['ink', 'Pen ink'], ['#141415', 'Black'], ['#F4F1EA', 'White'], ['#2E6FA8', 'Blue'], ['#C0392B', 'Red'], ['#1F7A4D', 'Green'], ['#D0833A', 'Orange'], ['#7A5BB8', 'Purple']];
export const HL_COLORS = [['hl', 'Yellow'], ['#7BD389', 'Green'], ['#F59BC0', 'Pink'], ['#7CC4F2', 'Blue']];
export const PEN_DEFAULTS = { color: 'ink', size: 4, stability: 0.5, pressureOn: false, hlColor: 'hl', hlSize: 16, finger: 'auto' };

export const isHl = (k) => k.tool === 'hl' || k.color === 'hl' || HL_COLORS.some(([c]) => c === k.color && k.tool !== 'pen');
// concrete: a real color for pictures and PDFs made outside the app, where the theme's --ink doesn't exist.
export const inkColor = (k, concrete) => (k.color === 'ink' || !k.color ? (concrete ? '#1B2A3A' : 'var(--ink)') : k.color === 'hl' ? '#EFC000' : k.color);

const avg = (a, b) => (a + b) / 2;
function toPath(pts) {
  const n = pts.length; if (n < 4) return '';
  let a = pts[0], b = pts[1];
  const c = pts[2];
  let d = `M${a[0].toFixed(2)},${a[1].toFixed(2)} Q${b[0].toFixed(2)},${b[1].toFixed(2)} ${avg(b[0], c[0]).toFixed(2)},${avg(b[1], c[1]).toFixed(2)} T`;
  for (let i = 2; i < n - 1; i++) { a = pts[i]; b = pts[i + 1]; d += `${avg(a[0], b[0]).toFixed(2)},${avg(a[1], b[1]).toFixed(2)} `; }
  return d + 'Z';
}

const cache = new WeakMap();
export function inkPath(k, live = false) {
  if (!live && cache.has(k.pts)) return cache.get(k.pts);
  const hl = isHl(k);
  // Even strokes unless pressure was turned on when the stroke was drawn (k.pv). Older strokes draw even too.
  const pressure = !hl && k.p && k.pv;
  // Light Pencil pressure can thin a line below a pixel, where it breaks into dashes; keep a floor.
  const pts = pressure ? k.pts.map(([x, y, p]) => [x, y, 0.3 + 0.7 * (p ?? 0.5)]) : k.pts;
  const outline = getStroke(pts, {
    size: k.w, thinning: hl ? 0 : pressure ? 0.42 : 0, smoothing: 0.75,
    streamline: Math.min(0.9, (k.st ?? 0.5) + 0.1), simulatePressure: false, last: !live,
    easing: (t) => Math.sin((t * Math.PI) / 2),
    start: { cap: true }, end: { cap: true }
  });
  const d = toPath(outline);
  if (!live) cache.set(k.pts, d);
  return d;
}
