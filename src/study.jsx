// Review cards: flashcards made from handwriting, notes or lesson cards, brought back on a spaced schedule
// (a light version of SM-2): a card you know comes back later each time; one you miss comes back tomorrow.
import { useEffect, useState } from 'preact/hooks';
import { update, undo } from './store.js';
import { uid, today } from './model.js';
import { Dialog, Icon, toast } from './ui.jsx';
import { fileUrl, saveFile } from './files.js';
import { text } from './util.js';

const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export const newCard = ({ front = '', back = '', img = null, src = null }) => ({ id: uid(), front, back, img, src, due: today(), ivl: 0, ease: 2.5, reps: 0, created: Date.now() });
export const dueCards = (cards = [], src) => cards.filter((c) => c.due <= today() && (!src || (c.src && c.src.unit === src)));

// q: 0 again, 1 hard, 2 good, 3 easy
export function grade(c, q) {
  let { ivl, ease, reps } = c;
  if (q === 0) { reps = 0; ivl = 1; ease = Math.max(1.3, ease - 0.2); }
  else {
    reps += 1;
    ivl = reps === 1 ? (q === 3 ? 3 : 1) : reps === 2 ? (q === 1 ? 3 : 6) : Math.round(ivl * (q === 1 ? 1.2 : q === 3 ? ease * 1.3 : ease));
    ease = Math.max(1.3, ease + (q === 1 ? -0.15 : q === 3 ? 0.15 : 0));
  }
  return { ...c, ivl, ease: +ease.toFixed(2), reps, due: addDays(today(), ivl), seen: Date.now() };
}

// Lines like "term :: meaning" or "Q: … / A: …" in a note become cards.
export function cardsFromNote(note) {
  const lines = text(note.html).split('\n').map((l) => l.trim()).filter(Boolean);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const m = l.match(/^(.+?)\s*::\s*(.+)$/);
    if (m) { out.push({ front: m[1], back: m[2] }); continue; }
    const q = l.match(/^Q[:.]\s*(.+)$/i), a = lines[i + 1]?.match(/^A[:.]\s*(.+)$/i);
    if (q && a) { out.push({ front: q[1], back: a[1] }); i++; }
  }
  return out.map((c) => newCard({ ...c, src: { note: note.id } }));
}

// Make a card from a picture of handwriting (a PNG data URL); the teacher types the answer.
export async function cardFromPicture(png, src, setModal) {
  const blob = await (await fetch(png)).blob();
  const img = await saveFile(new File([blob], 'Review card.png', { type: 'image/png' }), 'Review card');
  const c = newCard({ img, src });
  update((s) => { s.cards.push(c); }, { undoable: true });
  setModal?.({ kind: 'card', id: c.id });
}

function CardFace({ c, side }) {
  const [src, setSrc] = useState(null);
  useEffect(() => { if (c.img) fileUrl(c.img).then(setSrc); }, [c.img]);
  if (side === 'front') return c.img ? (src ? <img src={src} alt="Card front" class="rc-img" /> : <span class="muted">Loading</span>) : <span class="rc-text">{c.front || 'Empty card'}</span>;
  return <span class="rc-text">{c.back || <span class="muted">No answer yet</span>}</span>;
}

export function CardEditor({ s, id, close }) {
  const c = s.cards.find((x) => x.id === id);
  const [front, setFront] = useState(c?.front || ''), [back, setBack] = useState(c?.back || '');
  if (!c) return null;
  const save = () => { update((x) => { const y = x.cards.find((z) => z.id === id); y.front = front.trim(); y.back = back.trim(); }, { undoable: true }); close(); toast('Card saved'); };
  return (
    <Dialog title="Review card" onClose={save} width={520}>
      <div class="rc-face">{c.img ? <CardFace c={c} side="front" /> : <textarea class="field" rows={2} aria-label="Front" placeholder="Question or term" value={front} onInput={(e) => setFront(e.currentTarget.value)} />}</div>
      <textarea class="field" rows={3} aria-label="Answer" placeholder="Answer" value={back} onInput={(e) => setBack(e.currentTarget.value)} autoFocus />
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button class="ib" aria-label="Delete card" title="Delete card" onClick={() => { update((x) => { x.cards = x.cards.filter((z) => z.id !== id); }, { undoable: true }); close(); toast('Card deleted', { label: 'Undo', run: undo }); }}><Icon d="trash" size={18} /></button>
        <button class="ib tinted" aria-label="Save card" title="Save" onClick={save}><Icon d="check" size={20} /></button>
      </div>
    </Dialog>
  );
}

const GRADES = [['Again', 0], ['Hard', 1], ['Good', 2], ['Easy', 3]];
export function ReviewSheet({ s, close, src }) {
  const [queue] = useState(() => dueCards(s.cards, src).map((c) => c.id));
  const [i, setI] = useState(0), [shown, setShown] = useState(false), [done, setDone] = useState(0);
  const c = s.cards.find((x) => x.id === queue[i]);
  const rate = (q) => {
    update((x) => { const k = x.cards.findIndex((z) => z.id === c.id); x.cards[k] = grade(x.cards[k], q); });
    setDone(done + 1); setShown(false); setI(i + 1);
  };
  useEffect(() => {
    const k = (e) => { if (e.key === ' ') { e.preventDefault(); setShown(true); } if (shown && /^[1-4]$/.test(e.key)) rate(+e.key - 1); };
    addEventListener('keydown', k); return () => removeEventListener('keydown', k);
  });
  return (
    <Dialog title="Review" onClose={close} width={560}>
      {!c ? (
        <div class="empty" style={{ padding: '32px 0' }}><Icon d="check" size={28} /><span>{done ? `${done} reviewed. Nothing else is due today.` : 'Nothing is due today.'}</span></div>
      ) : (<>
        <div class="muted" style={{ fontSize: 13 }} aria-live="polite">{i + 1} of {queue.length}</div>
        <button class="rc-face rc-card" aria-label={shown ? 'Answer shown' : 'Show the answer'} onClick={() => setShown(true)}>
          <CardFace c={c} side="front" />
          {shown && <><span class="rc-rule" /><CardFace c={c} side="back" /></>}
        </button>
        {shown ? (
          <div class="rc-grades" role="group" aria-label="How well did you know it?">
            {GRADES.map(([n, q]) => <button key={q} class={'btn' + (q === 2 ? ' primary' : '')} onClick={() => rate(q)}>{n}</button>)}
          </div>
        ) : <button class="btn primary" style={{ alignSelf: 'center' }} onClick={() => setShown(true)}><Icon d="eye" size={18} />Show answer</button>}
      </>)}
    </Dialog>
  );
}
