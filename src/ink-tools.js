// Pencil tools shared by the whiteboard and notebook pages: shape snapping, partial erasing,
// tidying handwriting, moving and scaling a selection, and turning ink into a picture.
import { inkPath, inkColor, isHl } from './ink.js';
import { uid } from './model.js';

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function bbox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
export function strokesBox(strokes) {
  const all = strokes.flatMap((k) => k.pts);
  if (!all.length) return { x: 0, y: 0, w: 0, h: 0 };
  const pad = Math.max(...strokes.map((k) => k.w || 4)) / 2;
  const b = bbox(all);
  return { x: b.x - pad, y: b.y - pad, w: b.w + pad * 2, h: b.h + pad * 2 };
}
const pathLen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]); return L; };

// Ramer–Douglas–Peucker: the few corners that describe a hand-drawn outline.
function rdp(pts, eps) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  let idx = 0, max = 0;
  const L = dist(a, b) || 1;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    const d = Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps) return [a, b];
  return [...rdp(pts.slice(0, idx + 1), eps).slice(0, -1), ...rdp(pts.slice(idx), eps)];
}
const densify = (corners, closed) => {
  const out = [], seq = closed ? [...corners, corners[0]] : corners;
  for (let i = 1; i < seq.length; i++) {
    const [a, b] = [seq[i - 1], seq[i]]; const n = Math.max(2, Math.ceil(dist(a, b) / 4));
    for (let j = 0; j < n; j++) out.push([+(a[0] + (b[0] - a[0]) * j / n).toFixed(1), +(a[1] + (b[1] - a[1]) * j / n).toFixed(1), 0.5]);
  }
  const last = seq[seq.length - 1]; out.push([+last[0].toFixed(1), +last[1].toFixed(1), 0.5]);
  return out;
};
const snapAngle = (a, b) => { // nearly level or upright lines become exactly so
  const ang = Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
  const near = (t) => Math.abs(((ang - t + 540) % 360) - 180) < 7;
  if (near(0) || near(180)) return [a, [b[0], a[1]]];
  if (near(90) || near(-90)) return [a, [a[0], b[1]]];
  return [a, b];
};

// Draw a shape and hold: the stroke becomes a clean line, circle, ellipse, triangle, rectangle or polygon.
export function recognizeShape(pts) {
  if (pts.length < 4) return null;
  const b = bbox(pts), diag = Math.hypot(b.w, b.h);
  if (diag < 14) return null;
  const L = pathLen(pts), first = pts[0], last = pts[pts.length - 1];
  const closed = dist(first, last) < Math.max(18, diag * 0.22);
  if (!closed) {
    if (dist(first, last) / L > 0.9) return { kind: 'line', pts: densify(snapAngle(first, last), false) };
    const c = rdp(pts, diag * 0.06);
    if (c.length === 3) return { kind: 'angle', pts: densify(c, false) };
    return null;
  }
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2, rx = b.w / 2 || 1, ry = b.h / 2 || 1;
  const ellErr = pts.reduce((s, [x, y]) => s + Math.abs(Math.hypot((x - cx) / rx, (y - cy) / ry) - 1), 0) / pts.length;
  let corners = rdp(pts, diag * 0.07);
  if (dist(corners[0], corners[corners.length - 1]) < diag * 0.25) corners = corners.slice(0, -1);
  const n = corners.length;
  if (ellErr < 0.09 && n > 4 || ellErr < 0.06) {
    let RX = rx, RY = ry; if (Math.abs(rx - ry) / Math.max(rx, ry) < 0.15) RX = RY = (rx + ry) / 2;
    const steps = Math.max(36, Math.round((RX + RY) / 3));
    const out = Array.from({ length: steps + 1 }, (_, i) => { const t = (i / steps) * Math.PI * 2; return [+(cx + RX * Math.cos(t)).toFixed(1), +(cy + RY * Math.sin(t)).toFixed(1), 0.5]; });
    return { kind: RX === RY ? 'circle' : 'ellipse', pts: out };
  }
  if (n === 3) return { kind: 'triangle', pts: densify(corners, true) };
  if (n === 4) {
    const edgesAxis = corners.every((p, i) => { const q = corners[(i + 1) % 4]; const ang = Math.abs(Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI) % 90; return ang < 12 || ang > 78; });
    if (edgesAxis) return { kind: 'rectangle', pts: densify([[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], true) };
    return { kind: 'quadrilateral', pts: densify(corners, true) };
  }
  if (n >= 5 && n <= 8) return { kind: 'polygon', pts: densify(corners, true) };
  return null;
}

// Precise eraser: cut the stroke where the eraser passes and keep the pieces on either side.
export function eraseFrom(stroke, p, r) {
  const reach = r + (stroke.w || 4) / 2;
  let hit = false; const runs = []; let cur = [];
  for (const q of stroke.pts) {
    if (dist(q, p) < reach) { hit = true; if (cur.length > 1) runs.push(cur); cur = []; }
    else cur.push(q);
  }
  if (!hit) return null;
  if (cur.length > 1) runs.push(cur);
  return runs.map((pts) => ({ ...stroke, id: uid(), pts }));
}
export const strokeHit = (stroke, p, r) => stroke.pts.some((q) => dist(q, p) < r + (stroke.w || 4) / 2);

// Restyle: smooth the line, even out the pressure and level each line of writing,
// so quick notes read cleanly without being rewritten.
export function restyle(strokes) {
  const smooth = (pts) => pts.map((p, i) => {
    if (i < 2 || i > pts.length - 3) return p;
    const w = pts.slice(i - 2, i + 3); const x = w.reduce((s, q) => s + q[0], 0) / 5, y = w.reduce((s, q) => s + q[1], 0) / 5;
    return [+x.toFixed(1), +y.toFixed(1), p[2] == null ? undefined : +(0.55 + (p[2] - 0.55) * 0.4).toFixed(2)].filter((v) => v !== undefined);
  });
  const out = strokes.map((k) => ({ ...k, pts: smooth(k.pts), st: Math.max(k.st || 0.5, 0.7) }));
  // Group strokes into lines of writing by their vertical middle, then level each line.
  const meta = out.map((k) => { const b = bbox(k.pts); return { k, cx: b.x + b.w / 2, bottom: b.y + b.h, mid: b.y + b.h / 2, h: b.h }; }).sort((a, b) => a.mid - b.mid);
  const lineH = Math.max(18, median(meta.map((m) => m.h)));
  const lines = [];
  for (const m of meta) { const L = lines.find((l) => Math.abs(l.mid - m.mid) < lineH * 0.7); if (L) { L.items.push(m); L.mid = (L.mid * (L.items.length - 1) + m.mid) / L.items.length; } else lines.push({ mid: m.mid, items: [m] }); }
  for (const L of lines) {
    if (L.items.length < 2) continue;
    const n = L.items.length, mx = L.items.reduce((s, m) => s + m.cx, 0) / n, my = L.items.reduce((s, m) => s + m.bottom, 0) / n;
    const sxx = L.items.reduce((s, m) => s + (m.cx - mx) ** 2, 0) || 1, sxy = L.items.reduce((s, m) => s + (m.cx - mx) * (m.bottom - my), 0);
    const slope = sxy / sxx;
    for (const m of L.items) {
      const fit = my + slope * (m.cx - mx); // where the baseline sits under this stroke
      const resid = m.bottom - fit; // keep descenders (g, y) a little below the line
      const dy = (my - fit) - (Math.abs(resid) < lineH * 0.25 ? resid * 0.6 : 0);
      m.k.pts = m.k.pts.map(([x, y, ...r]) => [x, +(y + dy).toFixed(1), ...r]);
    }
  }
  return out;
}
const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

// Move and scale a set of strokes about an origin.
export const moveStrokes = (strokes, dx, dy) => strokes.map((k) => ({ ...k, pts: k.pts.map(([x, y, ...r]) => [+(x + dx).toFixed(1), +(y + dy).toFixed(1), ...r]) }));
export const scaleStrokes = (strokes, ox, oy, f) => strokes.map((k) => ({ ...k, w: +((k.w || 4) * f).toFixed(2), pts: k.pts.map(([x, y, ...r]) => [+(ox + (x - ox) * f).toFixed(1), +(oy + (y - oy) * f).toFixed(1), ...r]) }));

// Ink as a standalone SVG (for review cards, elements, handwriting recognition and PDF export).
export function strokesSvg(strokes, { pad = 12, bg = null, maxW = 0 } = {}) {
  const b = strokesBox(strokes);
  const W = b.w + pad * 2, H = b.h + pad * 2;
  const paths = strokes.map((k) => `<path d="${inkPath(k)}" fill="${inkColor(k, true)}" fill-opacity="${isHl(k) ? 0.4 : 1}"/>`).join('');
  const sw = maxW && W > maxW ? maxW : W;
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sw * H / W}" viewBox="${b.x - pad} ${b.y - pad} ${W} ${H}">${bg ? `<rect x="${b.x - pad}" y="${b.y - pad}" width="${W}" height="${H}" fill="${bg}"/>` : ''}${paths}</svg>`, w: W, h: H, box: b };
}
export async function svgToPng(svg, scale = 2) {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const c = document.createElement('canvas'); c.width = Math.ceil(img.width * scale); c.height = Math.ceil(img.height * scale);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(url);
  return c.toDataURL('image/png');
}

// Built-in elements: small drawings you can stamp onto any page or board.
const E = (name, ...strokes) => ({ id: 'el-' + name.toLowerCase().replace(/\W+/g, '-'), name, builtIn: true, ink: strokes.map((pts) => ({ id: uid(), tool: 'pen', color: 'ink', w: 3, st: 0.6, p: false, pts })) });
const arc = (cx, cy, r, a0, a1, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / n; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
export const BUILTIN_ELEMENTS = [
  E('Arrow', [[0, 20], [60, 20]], [[46, 8], [60, 20], [46, 32]]),
  E('Check', [[0, 18], [14, 32], [44, 0]]),
  E('Star', [[25, 0], [31, 18], [50, 18], [35, 29], [41, 48], [25, 36], [9, 48], [15, 29], [0, 18], [19, 18], [25, 0]]),
  E('Question', [...arc(20, 14, 12, Math.PI, Math.PI * 2.35, 16), [20, 30], [20, 34]], [[20, 42], [20, 44]]),
  E('Atom', arc(30, 30, 6, 0, Math.PI * 2), arc(30, 30, 26, 0, Math.PI * 2, 40).map(([x, y]) => [30 + (x - 30), 30 + (y - 30) * 0.38]), arc(30, 30, 26, 0, Math.PI * 2, 40).map(([x, y]) => [30 + (y - 30) * 0.38, 30 + (x - 30)])),
  E('Cell', arc(40, 26, 38, 0, Math.PI * 2, 48).map(([x, y]) => [x, 26 + (y - 26) * 0.66]), arc(46, 28, 9, 0, Math.PI * 2, 20))
];
