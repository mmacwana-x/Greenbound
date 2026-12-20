import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
// The built app carries its own Content Security Policy (GitHub Pages can't send headers).
// Scripts only from this site, plus jsDelivr for text recognition; frames only from Google Slides.
const CSP = ["default-src 'self'", "script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'", "worker-src 'self' blob: https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:", "media-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self' https: data: blob:", "frame-src https://docs.google.com", "object-src 'none'", "base-uri 'self'", "form-action 'self'"].join('; ');
const csp = { name: 'csp', apply: 'build', transformIndexHtml: (html) => html.replace('<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${CSP}">\n<meta name="referrer" content="strict-origin-when-cross-origin">`) };
// base './' so the build works from any folder, including GitHub Pages project sites.
export default defineConfig({ plugins: [preact(), csp], base: './', build: { target: 'safari16', assetsInlineLimit: 0 } });
