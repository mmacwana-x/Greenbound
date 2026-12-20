// PDFs: pdf.js reads and draws pages (loaded only when a PDF is opened); pdf-lib writes the marked-up copy.
import { fileInfo } from './files.js';
import { inkPath, inkColor, isHl } from './ink.js';
import { toneOf } from './model.js';
// Default ink takes the page's color: dark on light pages, light on dark ones.
export const inkOn = (k, pg) => (k.color === 'ink' || !k.color ? toneOf(pg).ink : inkColor(k, true));

let lib = null;
async function pdfjs() {
  if (lib) return lib;
  const [m, w] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  m.GlobalWorkerOptions.workerSrc = w.default;
  return (lib = m);
}
const docs = new Map();
export async function openPdf(att) {
  if (!docs.has(att)) docs.set(att, (async () => { const f = await fileInfo(att); if (!f) throw new Error('missing'); const m = await pdfjs(); return m.getDocument({ data: new Uint8Array(await f.blob.arrayBuffer()) }).promise; })());
  return docs.get(att);
}
// Read a PDF once: page sizes (as CSS pixels), the text on each page for search, and its table of contents.
export async function readPdf(file) {
  const m = await pdfjs();
  const doc = await m.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i); const v = p.getViewport({ scale: 96 / 72 });
    let text = ''; try { text = (await p.getTextContent()).items.map((t) => t.str).join(' ').replace(/\s+/g, ' ').trim().slice(0, 20000); } catch {}
    pages.push({ w: Math.round(v.width), h: Math.round(v.height), text });
  }
  const outline = [];
  try {
    const walk = async (items, depth) => { for (const it of items || []) { let page = null; try { const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest; if (dest) page = await doc.getPageIndex(dest[0]); } catch {} if (page != null) outline.push({ title: it.title, page, depth }); if (depth < 2) await walk(it.items, depth + 1); } };
    await walk(await doc.getOutline(), 0);
  } catch {}
  doc.destroy();
  return { pages, outline };
}
// Draw one page of a PDF into a canvas at the given scale (CSS pixels × device pixels).
export async function renderPdfPage(att, n, canvas, cssScale) {
  const doc = await openPdf(att);
  const page = await doc.getPage(n + 1);
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const v = page.getViewport({ scale: (96 / 72) * cssScale * dpr });
  canvas.width = Math.floor(v.width); canvas.height = Math.floor(v.height);
  const task = page.render({ canvasContext: canvas.getContext('2d'), viewport: v });
  await task.promise;
  return task;
}

// Export a notebook or PDF with its ink, typed text and pictures, as a real PDF file.
const hex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(c); const n = m ? parseInt(m[1], 16) : 0x1b2a3a; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
export async function exportBookPdf(book, { paper = true } = {}) {
  const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  let out, src = null;
  if (book.att) { const f = await fileInfo(book.att); src = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true }); }
  out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const k = 72 / 96; // CSS pixels to PDF points
  for (const pg of book.pages) {
    let page;
    if (src && pg.pdf != null) { const [copied] = await out.copyPages(src, [pg.pdf]); page = out.addPage(copied); }
    else {
      page = out.addPage([pg.w * k, pg.h * k]);
      const T = toneOf(pg);
      if (T.bg !== '#FFFFFF') page.drawRectangle({ x: 0, y: 0, width: pg.w * k, height: pg.h * k, color: rgb(...hex(T.bg)) });
      if (paper) for (const l of paperLines(pg)) page.drawLine({ start: { x: l[0] * k, y: (pg.h - l[1]) * k }, end: { x: l[2] * k, y: (pg.h - l[3]) * k }, thickness: 0.5, color: rgb(...hex(l[4] || T.line)) });
      if (paper && pg.paper === 'dotted') for (let y = 12; y < pg.h; y += 24) for (let x = 12; x < pg.w; x += 24) page.drawCircle({ x: x * k, y: (pg.h - y) * k, size: 0.9, color: rgb(...hex(T.dot)) });
    }
    const H = page.getHeight(), sx = page.getWidth() / pg.w;
    for (const im of pg.images || []) {
      try { const f = await fileInfo(im.att); const bytes = await f.blob.arrayBuffer(); const emb = /png/.test(f.type) ? await out.embedPng(bytes) : await out.embedJpg(bytes); page.drawImage(emb, { x: im.x * sx, y: H - (im.y + im.h) * sx, width: im.w * sx, height: im.h * sx }); } catch {}
    }
    for (const st of pg.ink || []) {
      const d = inkPath(st); if (!d) continue;
      page.drawSvgPath(d, { x: 0, y: H, scale: sx, color: rgb(...hex(inkOn(st, pg))), opacity: isHl(st) ? 0.4 : 1, borderWidth: 0 });
    }
    for (const t of pg.texts || []) {
      const size = (t.size || 18) * sx; let y = H - (t.y * sx) - size;
      for (const line of String(t.text || '').split('\n')) { page.drawText(line.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?'), { x: t.x * sx, y, size, font, color: rgb(...hex(pg.pdf != null ? '#1B2A3A' : toneOf(pg).ink)) }); y -= size * 1.3; }
    }
  }
  return new Blob([await out.save()], { type: 'application/pdf' });
}

// The lines that make up each kind of paper, in page pixels: [x1, y1, x2, y2, color].
export function paperLines(pg) {
  const T = toneOf(pg);
  const { w, h, paper } = pg; const out = [];
  if (paper === 'lined' || paper === 'cornell') {
    const top = 96, gap = 32, left = paper === 'cornell' ? 200 : 0, bottom = paper === 'cornell' ? h - 200 : h - 48;
    for (let y = top; y < bottom; y += gap) out.push([left, y, w, y]);
    if (paper === 'lined') out.push([96, 0, 96, h, T.margin]);
    if (paper === 'cornell') out.push([200, 56, 200, h - 200, T.margin], [0, h - 200, w, h - 200, T.margin], [0, 56, w, 56, T.margin]);
  }
  if (paper === 'grid') { for (let y = 32; y < h; y += 32) out.push([0, y, w, y, T.line]); for (let x = 32; x < w; x += 32) out.push([x, 0, x, h, T.line]); }
  return out;
}
// The same paper as a CSS background (dots are drawn as a repeating gradient).
export function paperCss(pg, zoom) {
  if (pg.pdf != null) return {};
  const T = toneOf(pg), backgroundColor = T.bg;
  if (pg.paper === 'blank') return { backgroundColor };
  if (pg.paper === 'dotted') { const g = 24 * zoom, d = Math.max(0.5, 1.2 * zoom); return { backgroundColor, backgroundImage: `radial-gradient(circle, ${T.dot} ${d}px, transparent ${d + 0.3}px)`, backgroundSize: `${g}px ${g}px`, backgroundPosition: `${g / 2}px ${g / 2}px` }; }
  const lines = paperLines(pg).map(([x1, y1, x2, y2, c]) => `<line x1='${x1}' y1='${y1}' x2='${x2}' y2='${y2}' stroke='${(c || T.line).replace('#', '%23')}' stroke-width='1'/>`).join('');
  return { backgroundColor, backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='${pg.w}' height='${pg.h}' viewBox='0 0 ${pg.w} ${pg.h}'>${lines}</svg>")`, backgroundSize: '100% 100%' };
}
