// Note HTML that came from outside (a restored backup, a pasted transfer, a synced copy) is cleaned
// before it reaches the page: no scripts, frames or event handlers, and no javascript: links.
const DROP = 'script,style,iframe,frame,frameset,object,embed,link,meta,base,form,template,noscript';
const URLISH = /^(href|src|xlink:href|action|formaction|poster|background|srcset)$/;
// An inert document: nothing in it runs or loads.
export const inert = (h) => new DOMParser().parseFromString(h || '', 'text/html').body;
export function safeHtml(h) {
  if (!h || !/[<&]/.test(h)) return h || '';
  const b = inert(h);
  b.querySelectorAll(DROP).forEach((e) => e.remove());
  for (const e of b.querySelectorAll('*')) for (const a of [...e.attributes]) {
    const n = a.name.toLowerCase(), v = a.value.replace(/[\s\u0000-\u001f]/g, '').toLowerCase();
    const badUrl = URLISH.test(n) && (/^(javascript|vbscript):/.test(v) || (v.startsWith('data:') && !v.startsWith('data:image/')));
    if (n.startsWith('on') || badUrl) e.removeAttribute(a.name);
  }
  return b.innerHTML;
}
