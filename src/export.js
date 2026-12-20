// Open export: every note as Markdown and HTML, attachments included, in one zip. No lock-in.
import { inert, safeHtml } from './safe.js';
import { zipSync, strToU8 } from 'fflate';
import { dbGet } from './store.js';
import { plain } from './model.js';

const safeName = (s) => (s || 'Untitled').replace(/[\\/:*?"<>|#]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Untitled';

export function htmlToMd(html, attName = (id) => id) {
  const box = inert(html);
  const inline = (n) => [...n.childNodes].map((c) => {
    if (c.nodeType === 3) return c.textContent;
    if (c.nodeType !== 1) return '';
    const t = c.tagName.toLowerCase(), inner = inline(c);
    if (t === 'b' || t === 'strong') return inner.trim() ? `**${inner}**` : inner;
    if (t === 'i' || t === 'em') return inner.trim() ? `*${inner}*` : inner;
    if (t === 'mark') return `==${inner}==`;
    if (t === 'code') return '`' + c.textContent + '`';
    if (t === 'a') return c.dataset.note ? `[[${inner}]]` : `[${inner}](${c.getAttribute('href')})`;
    if (t === 'br') return '\n';
    return inner;
  }).join('');
  const block = (n, depth = 0) => [...n.childNodes].map((c) => {
    if (c.nodeType === 3) return c.textContent.trim() ? c.textContent + '\n\n' : '';
    if (c.nodeType !== 1) return '';
    const t = c.tagName.toLowerCase();
    if (/^h[1-3]$/.test(t)) return '#'.repeat(+t[1]) + ' ' + inline(c).trim() + '\n\n';
    if (t === 'p' || t === 'div') { const x = inline(c).trim(); return x ? (c.classList.contains('hand') ? `*${x}*` : x) + '\n\n' : ''; }
    if (t === 'blockquote') return inline(c).trim().split('\n').map((l) => '> ' + l).join('\n') + '\n\n';
    if (t === 'pre') return '```\n' + c.textContent.replace(/\n$/, '') + '\n```\n\n';
    if (t === 'ul' || t === 'ol') {
      const check = c.classList.contains('check');
      return [...c.children].map((li, i) => '  '.repeat(depth) + (check ? (li.classList.contains('done') ? '- [x] ' : '- [ ] ') : t === 'ol' ? `${i + 1}. ` : '- ') + inline(li).trim()).join('\n') + '\n\n';
    }
    if (t === 'table') {
      const rows = [...c.querySelectorAll('tr')].map((r) => [...r.children].map((td) => inline(td).trim().replace(/\|/g, '\\|')));
      if (!rows.length) return '';
      const w = Math.max(...rows.map((r) => r.length));
      const line = (r) => '| ' + Array.from({ length: w }, (_, i) => r[i] || '').join(' | ') + ' |';
      return [line(rows[0]), '|' + ' --- |'.repeat(w), ...rows.slice(1).map(line)].join('\n') + '\n\n';
    }
    if (t === 'figure' && c.dataset.att) {
      const name = attName(c.dataset.att);
      return (c.classList.contains('img') ? `![${name}](attachments/${encodeURI(name)})` : `[${name}](attachments/${encodeURI(name)})`) + '\n\n';
    }
    return block(c, depth);
  }).join('');
  return block(box).replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font:17px/1.55 -apple-system,system-ui,sans-serif;max-width:680px;margin:40px auto;padding:0 20px;color:#141415}mark{background:#ffe27a}ul.check{list-style:none;padding-left:0}ul.check li{position:relative;padding-left:28px}ul.check li:before{content:'';position:absolute;left:0;top:.2em;width:16px;height:16px;border:1.5px solid #8a8a8a;border-radius:50%}ul.check li.done:before{background:#2E4A3C;border-color:#2E4A3C}ul.check li.done{color:#6b6b6b;text-decoration:line-through}img{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #ccc;padding:6px 10px}pre{background:#f2f2f2;padding:12px;border-radius:8px;overflow:auto}.att-x,[data-act]{display:none}</style></head><body><h1>${title}</h1>${body}</body></html>`;

// Build the whole export: Markdown/, HTML/, attachments/, plus the full .greenbound backup.
export async function exportAll(s) {
  const files = {};
  const names = new Map();
  const ids = new Set((JSON.stringify(s.notes).match(/f-[a-z0-9]{6,10}/g) || []));
  for (const id of ids) {
    const f = await dbGet('files', id); if (!f) continue;
    let n = safeName(f.name); while ([...names.values()].includes(n)) n = '2-' + n;
    names.set(id, n);
    files['attachments/' + n] = new Uint8Array(await f.blob.arrayBuffer());
  }
  const used = new Set();
  for (const note of s.notes) {
    const book = safeName(s.notebooks.find((b) => b.id === note.notebook)?.name || 'Notes');
    let fn = safeName(note.title); while (used.has(book + fn)) fn += ' 2'; used.add(book + fn);
    if (note.locked) { files[`Markdown/${book}/${fn}.md`] = strToU8(`# ${note.title}\n\nThis note is locked. Unlock it in Greenbound to export its text.\n`); continue; }
    const md = `# ${note.title || 'Untitled'}\n\n` + htmlToMd(note.html, (id) => names.get(id) || id).replace(/\(attachments\//g, '(../../attachments/');
    files[`Markdown/${book}/${fn}.md`] = strToU8(md);
    const html = safeHtml(note.html).replace(/<img([^>]*)>/g, '<img$1>').replace(/data-att="([^"]+)"([^>]*)><button[^>]*>[\s\S]*?<\/button><img/g, (m, id, rest) => `data-att="${id}"${rest}><img src="../../attachments/${encodeURI(names.get(id) || id)}"`);
    files[`HTML/${book}/${fn}.html`] = strToU8(page(note.title || 'Untitled', html));
  }
  files['Greenbound backup.greenbound'] = strToU8(JSON.stringify({ greenbound: 2, exported: new Date().toISOString(), units: s.units, notes: s.notes, notebooks: s.notebooks, templates: s.templates, settings: { ...s.settings, claudeUrl: '', lock: null } }));
  files['README.txt'] = strToU8('Exported from Greenbound.\n\nMarkdown/  plain-text notes that open in any notes app (Obsidian, Bear, iA Writer, Apple Notes import).\nHTML/      the same notes as web pages.\nattachments/  photos, scans, PDFs and recordings.\nGreenbound backup.greenbound  restore everything in Greenbound with Share > Restore a backup.\n');
  return new Blob([zipSync(files, { level: 6 })], { type: 'application/zip' });
}

export function noteMarkdown(note) { return `# ${note.title || 'Untitled'}\n\n` + htmlToMd(note.html); }
export { safeName, plain };
