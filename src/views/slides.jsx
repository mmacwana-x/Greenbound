import { useEffect, useRef, useState } from 'preact/hooks';
import { ui, updUnit } from '../store.js';
import { Icon, Dialog, toast } from '../ui.jsx';
import { lessonItems, text } from '../util.js';

// Google Slides: only a deck id from a docs.google.com link is kept, and every address is rebuilt from it,
// so nothing but Google's own player can load in the frame.
export function gslides(link) {
  const m = /^https:\/\/docs\.google\.com\/presentation\/d\/(e\/)?([\w-]{20,})/.exec(String(link || '').trim());
  return m ? { id: m[2], pub: !!m[1] } : null;
}
const GS = (g) => `https://docs.google.com/presentation/d/${g.pub ? 'e/' : ''}${g.id}`;
const gsEmbed = (g) => `${GS(g)}/embed?start=false&loop=false&delayms=60000&rm=minimal`;
const gsPresent = (g) => (g.pub ? `${GS(g)}/pub?start=true` : `${GS(g)}/present`);

function LinkDeck({ unit, code, onClose }) {
  const [v, setV] = useState('');
  const ok = gslides(v);
  const save = () => { if (!ok) return; updUnit((u) => { u.lessons[code].gslides = ok; }, { undoable: true }); toast('Google Slides linked'); onClose(); };
  return (
    <Dialog title="Google Slides" onClose={onClose} width={460}>
      <form onSubmit={(e) => { e.preventDefault(); save(); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label class="label" for="gs-link">Link to the deck</label>
        <input id="gs-link" class="input" type="url" inputMode="url" autoComplete="off" placeholder="https://docs.google.com/presentation/d/…" value={v} onInput={(e) => setV(e.currentTarget.value)} ref={(el) => el && !el.dataset.f && (el.dataset.f = 1, el.focus())} />
        {v && !ok && <span class="note" style={{ color: 'var(--error)' }}>That isn’t a Google Slides link. Copy it from the deck’s address bar or Share.</span>}
        <span class="note">For it to show here, set the deck to Share › Anyone with the link, or File › Share › Publish to web.</span>
        <button class="btn" disabled={!ok}>Link deck</button>
      </form>
    </Dialog>
  );
}

// Slides are built from the lesson itself, so editing the lesson updates the deck.
export function slidesFor(unit, code) {
  const it = unit.items.find((i) => i.code === code); const L = unit.lessons[code];
  if (!it || !L) return [];
  const ag = L.agenda;
  const out = [{ kind: 'title', big: it.title, small: `${unit.course}, Lesson ${code.slice(1)}` }];
  if (text(unit.plan.question)) out.push({ kind: 'question', small: 'Our driving question', big: text(unit.plan.question) });
  if (ag[0]) out.push({ kind: 'step', small: ag[0].name || 'Do now', big: ag[0].what, min: ag[0].min });
  if (ag.length) out.push({ kind: 'agenda', small: 'Today', list: ag.map((a) => [a.min, a.name, a.what]) });
  const main = ag[L.main];
  if (main && main !== ag[0]) out.push({ kind: 'step', small: main.name, big: main.what, min: main.min });
  if (L.safety.length) out.push({ kind: 'list', small: 'Safety first', items: L.safety.map((s) => s.t) });
  const last = ag[ag.length - 1];
  if (last && last !== main && last !== ag[0]) out.push({ kind: 'step', small: last.name, big: last.what, min: last.min });
  return out;
}

function Slide({ sl, scale = 1 }) {
  const f = (n) => n * scale + 'px';
  return (
    <div style={{ position: 'absolute', inset: 0, padding: f(64), display: 'flex', flexDirection: 'column', justifyContent: sl.kind === 'title' || sl.kind === 'question' ? 'center' : 'flex-start', gap: f(24), background: sl.kind === 'question' ? 'var(--acc)' : 'var(--bg)', color: sl.kind === 'question' ? 'var(--onAcc)' : 'var(--text)', overflow: 'hidden' }}>
      <span style={{ fontSize: f(22), fontWeight: 600, opacity: .7 }}>{sl.small}{sl.min ? `, ${sl.min} min` : ''}</span>
      {sl.big && <span style={{ fontSize: f(sl.kind === 'title' || sl.kind === 'question' ? 68 : 54), fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1.08 }}>{sl.big}</span>}
      {sl.list && <div style={{ display: 'flex', flexDirection: 'column', gap: f(14) }}>{sl.list.map(([m, n, w], i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: `${f(80)} ${f(220)} 1fr`, fontSize: f(28), alignItems: 'baseline' }}><span style={{ fontWeight: 300 }}>{m}′</span><span style={{ fontWeight: 600 }}>{n}</span><span style={{ opacity: .75 }}>{w}</span></div>)}</div>}
      {sl.items && <ul style={{ margin: 0, paddingLeft: f(36), display: 'flex', flexDirection: 'column', gap: f(14), fontSize: f(34) }}>{sl.items.map((x, i) => <li key={i}>{x}</li>)}</ul>}
    </div>
  );
}

export function SlidesView({ s, unit, setPresent }) {
  const items = lessonItems(unit);
  const [linking, setLinking] = useState(null);
  return (
    <div class="scroll">
      <div class="page" style={{ maxWidth: 900, gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h1 class="h1">Slides</h1>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 20 }}>
          {items.map((it) => {
            const deck = slidesFor(unit, it.code), g = unit.lessons[it.code]?.gslides;
            return (
              <div key={it.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <button onClick={() => setPresent({ kind: 'slides', code: it.code, i: 0 })} aria-label={g ? `Present ${it.title}, Google Slides` : `Present ${it.title}, ${deck.length} slides`} style={{ position: 'relative', aspectRatio: '16 / 9', border: '1px solid var(--rule)', borderRadius: 16, overflow: 'hidden', padding: 0, background: 'var(--bg)' }}>
                  {g ? <span class="gs-tile"><Icon d="slides" size={28} /><span>Google Slides</span></span> : deck[0] && <Slide sl={deck[0]} scale={0.38} />}
                  <span class="glass" style={{ position: 'absolute', right: 10, bottom: 10, width: 40, height: 40, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon d="play" size={16} fill /></span>
                </button>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span class="mono muted" style={{ fontSize: 12 }}>{it.code}</span>
                  <button style={{ border: 'none', background: 'transparent', padding: 0, fontWeight: 600, textAlign: 'left', flex: 1 }} onClick={() => ui({ view: 'lesson', sel: it.code })}>{it.title}</button>
                  {g ? <button class="linkish" onClick={() => updUnit((u) => { delete u.lessons[it.code].gslides; }, { undoable: true })}>Unlink</button>
                    : <button class="linkish" onClick={() => setLinking(it.code)}>Use Google Slides</button>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {linking && <LinkDeck unit={unit} code={linking} onClose={() => setLinking(null)} />}
    </div>
  );
}

export function Presenter({ unit, present, setPresent }) {
  const close = () => setPresent(null);
  const g = present.kind === 'slides' ? unit.lessons[present.code]?.gslides : null;
  const deck = present.kind === 'slides' && !g ? slidesFor(unit, present.code) : null;
  const [i, setI] = useState(present.i || 0);
  const [dir, setDir] = useState(1);
  const sw = useRef(null);
  const go = (d) => { if (!deck) return; setDir(d); setI((x) => Math.max(0, Math.min(deck.length - 1, x + d))); };
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') close(); if (deck && (e.key === 'ArrowRight' || e.key === ' ')) go(1); if (deck && e.key === 'ArrowLeft') go(-1); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  }, [deck?.length]);
  return (
    <div role="dialog" aria-modal="true" aria-label={deck ? 'Presenting slides' : 'Question board'} class="fade-in" style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'var(--bg)', color: 'var(--text)' }}>
      {g ? (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#000' }}>
          <iframe title="Google Slides" src={gsEmbed(g)} allow="fullscreen; autoplay" allowFullScreen referrerpolicy="strict-origin-when-cross-origin" style={{ flex: 1, width: '100%', border: 0 }} />
          <a class="btn" href={gsPresent(g)} target="_blank" rel="noopener noreferrer" style={{ position: 'absolute', left: 20, top: 20, zIndex: 2 }}><Icon d="share" size={16} />Open in Google Slides</a>
        </div>
      ) : deck ? (
        <div class="slide-stage" style={{ '--sd': dir }}
          onPointerDown={(e) => { sw.current = { x: e.clientX, t: Date.now() }; }}
          onPointerUp={(e) => {
            const st = sw.current; sw.current = null; if (!st) return;
            const dx = e.clientX - st.x;
            if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
            else { const r = e.currentTarget.getBoundingClientRect(); go(e.clientX - r.left < r.width / 3 ? -1 : 1); }
          }}>
          <div class="slide-anim" key={i}><Slide sl={deck[i]} scale={1} /></div>
          <span class="muted" style={{ position: 'absolute', left: 24, bottom: 20, fontSize: 14 }}>{i + 1} of {deck.length}</span>
        </div>
      ) : <Board unit={unit} />}
      <button class="ib glass" style={{ position: 'absolute', top: 20, right: 20, zIndex: 2 }} aria-label="Stop presenting" onClick={close}><Icon d="x" size={16} /></button>
    </div>
  );
}

const COLS = [['ideas', 'Ideas we have', 'var(--O)'], ['questions', 'Questions to investigate', 'var(--B)'], ['figured', 'Figured out', 'var(--G)']];
function Board({ unit }) {
  const [draft, setDraft] = useState({});
  const add = (k) => { const v = (draft[k] || '').trim(); if (!v) return; updUnit((u) => u.board[k].push(v), { undoable: true }); setDraft({ ...draft, [k]: '' }); };
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'auto', padding: 'var(--pad-y, 64px) var(--pad-x, 48px)', display: 'flex', flexDirection: 'column', gap: 40 }}>
      <h1 style={{ fontSize: 56, fontWeight: 600, letterSpacing: '-0.035em', lineHeight: 1.05, maxWidth: 900 }}>{text(unit.plan.question) || 'Our driving question'}</h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 24 }} class="rg">
        {COLS.map(([k, name, c]) => (
          <div key={k} style={{ display: 'flex', flexDirection: 'column', gap: 12, borderTop: `2px solid ${c}`, paddingTop: 14 }}>
            <h2 style={{ fontSize: 18, fontWeight: 600 }}>{name}</h2>
            {unit.board[k].map((q, i) => (
              <div key={i} class="hand" style={{ position: 'relative', padding: '12px 36px 12px 14px', background: 'var(--card)', borderRadius: 4, fontSize: 24, lineHeight: 1.15, boxShadow: '0 4px 12px rgba(0,0,0,.12)' }}>{q}
                <button aria-label={'Remove: ' + q} onClick={() => updUnit((u) => { u.board[k].splice(i, 1); }, { undoable: true })} style={{ position: 'absolute', top: 6, right: 6, width: 28, height: 28, border: 'none', background: 'transparent', color: 'var(--muted)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon d="x" size={14} /></button>
              </div>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); add(k); }} style={{ display: 'flex', gap: 6 }}>
              <input class="input" placeholder="Add a sticky" aria-label={'Add to ' + name} value={draft[k] || ''} onInput={(e) => setDraft({ ...draft, [k]: e.currentTarget.value })} />
              <button class="ib" type="submit" aria-label="Add" style={{ background: 'var(--text)', color: 'var(--bg)' }}><Icon d="plus" size={16} /></button>
            </form>
          </div>
        ))}
      </div>
    </div>
  );
}
