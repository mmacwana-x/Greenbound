// Greenbound's Claude proxy, written for Cloudflare Workers (free tier is enough).
// It keeps your Anthropic API key on the server. The app only knows this worker's URL.
//
// Setup:
//   1. npm create cloudflare@latest greenbound-claude  (choose "Hello World" Worker)
//   2. Replace src/index.js with this file.
//   3. npx wrangler secret put ANTHROPIC_API_KEY
//   4. In wrangler.toml add:  [vars]  ALLOWED_ORIGIN = "https://YOUR-NAME.github.io"
//   5. npx wrangler deploy, then paste the worker URL into Greenbound › Settings › Claude.
//   6. Recommended: set a monthly spend limit in the Anthropic Console, and a rate-limiting rule
//      for this worker in Cloudflare (Security › WAF). The Origin check stops other websites, not scripts.

const MODEL = 'claude-sonnet-5-5';

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGIN || '';
    const cors = {
      'Access-Control-Allow-Origin': allowed,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'content-type',
      'Vary': 'Origin'
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    // Fail closed: with no ALLOWED_ORIGIN set, nobody can use your key.
    if (!allowed) return new Response('Set ALLOWED_ORIGIN', { status: 503 });
    // Calendar links (Canvas, Google, Outlook feeds) can't be read by the app directly; this reads one and passes it on.
    // Only calendar files, only for your Greenbound, nothing stored.
    const path = new URL(request.url).pathname;
    if (request.method === 'GET' && path.endsWith('/ics')) {
      if (origin !== allowed) return new Response('Origin not allowed', { status: 403, headers: cors });
      const target = new URL(request.url).searchParams.get('url') || '';
      if (!/^https:\/\//i.test(target)) return new Response('Bad link', { status: 400, headers: cors });
      const r = await fetch(target, { headers: { Accept: 'text/calendar' }, cf: { cacheTtl: 300 } });
      const body = await r.text();
      if (!r.ok || !body.includes('BEGIN:VCALENDAR') || body.length > 3e6) return new Response('Not a calendar', { status: 422, headers: cors });
      return new Response(body, { headers: { ...cors, 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
    if (request.method !== 'POST') return new Response('Use POST', { status: 405, headers: cors });
    if (origin !== allowed) return new Response('Origin not allowed', { status: 403, headers: cors });

    let body;
    try { body = await request.json(); } catch { return new Response('Bad JSON', { status: 400, headers: cors }); }
    const messages = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
    if (!messages.length) return new Response('No messages', { status: 400, headers: cors });

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, max_tokens: 1024, system: String(body.system || '').slice(0, 4000), messages })
    });
    return new Response(await r.text(), { status: r.status, headers: { ...cors, 'content-type': 'application/json' } });
  }
};
