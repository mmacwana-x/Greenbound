// Capture tools shared by Notes and Home: photo or scan, file, sketch, audio recording and dictation.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Dialog, Icon, toast } from './ui.jsx';
import { saveFile, figureHtml, recognize } from './files.js';

export function pickFile(accept, capture, multiple) {
  return new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; if (capture) i.capture = capture; i.multiple = !!multiple;
    i.onchange = () => res(multiple ? [...i.files] : i.files[0] || null);
    i.click();
  });
}

// Saves a file and returns the HTML to put in a note. Photos and scans get text recognition for search, when online.
export async function attach(file, nameHint) {
  const kind = /^image\//.test(file.type) ? 'image' : /^audio\//.test(file.type) ? 'audio' : 'file';
  const name = file.name && file.name !== 'image.jpg' ? file.name : nameHint || (kind === 'image' ? 'Photo' : 'File');
  const id = await saveFile(file, name);
  if (kind === 'image' && navigator.onLine) recognize(id).then((t) => t && toast('Text in the image is now searchable')).catch(() => {});
  return figureHtml(id, kind, name);
}

const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function RecordSheet({ onDone, onClose }) {
  const [state, setState] = useState('idle'); // idle | rec | error
  const [secs, setSecs] = useState(0);
  const rec = useRef(null), chunks = useRef([]), stream = useRef(null), tick = useRef();
  useEffect(() => () => { clearInterval(tick.current); stream.current?.getTracks().forEach((t) => t.stop()); }, []);
  const start = async () => {
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/mp4', 'audio/webm'].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';
      rec.current = new MediaRecorder(stream.current, type ? { mimeType: type } : undefined);
      chunks.current = [];
      rec.current.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.current.onstop = async () => {
        stream.current.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: rec.current.mimeType || 'audio/mp4' });
        const stamp = new Date().toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
        const file = new File([blob], `Recording ${stamp} (${fmtTime(secs)})`, { type: blob.type });
        onDone(await attach(file, file.name));
      };
      rec.current.start(1000); setState('rec'); setSecs(0);
      const t0 = Date.now(); tick.current = setInterval(() => setSecs((Date.now() - t0) / 1000), 250);
    } catch { setState('error'); }
  };
  const stop = () => { clearInterval(tick.current); rec.current?.stop(); };
  return (
    <Dialog title="Record audio" onClose={() => { if (state === 'rec') { rec.current.onstop = null; rec.current.stop(); } onClose(); }} width={420}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 20, padding: '12px 0' }}>
        <span style={{ fontSize: 48, fontWeight: 300, fontVariantNumeric: 'tabular-nums' }} aria-live="polite">{fmtTime(secs)}</span>
        {state !== 'rec'
          ? <button class="rec-btn" aria-label="Start recording" onClick={start}><span /></button>
          : <button class="rec-btn on" aria-label="Stop and save" onClick={stop}><span /></button>}
        <p class="muted" style={{ fontSize: 13, textAlign: 'center', lineHeight: 1.45 }}>{state === 'error' ? 'Greenbound can’t use the microphone. Allow it in Settings › Safari › Microphone, or for the Home Screen app in its settings.' : state === 'rec' ? 'Recording. Tap to stop and add it to the note.' : 'The recording saves on this device, inside the note.'}</p>
      </div>
    </Dialog>
  );
}

// Live dictation with Safari's speech recognition. Inserts the words as text.
export function DictateSheet({ onDone, onClose }) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const [final, setFinal] = useState(''); const [interim, setInterim] = useState(''); const [on, setOn] = useState(false); const [err, setErr] = useState(SR ? '' : 'Dictation isn’t available in this browser. On iPad and iPhone you can also tap the microphone on the keyboard.');
  const r = useRef(null);
  useEffect(() => () => r.current?.abort(), []);
  const start = () => {
    const x = new SR(); x.continuous = true; x.interimResults = true; x.lang = navigator.language || 'en-US';
    x.onresult = (e) => { let f = '', i = ''; for (const res of e.results) (res.isFinal ? (f += res[0].transcript + ' ') : (i += res[0].transcript)); setFinal(f); setInterim(i); };
    x.onerror = (e) => setErr(e.error === 'not-allowed' ? 'Allow speech recognition and the microphone for Greenbound in Settings.' : 'Dictation stopped: ' + e.error);
    x.onend = () => setOn(false);
    r.current = x; x.start(); setOn(true); setErr('');
  };
  const done = () => { r.current?.stop(); const t = (final + interim).trim(); if (t) onDone(`<p>${t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}</p>`); else onClose(); };
  return (
    <Dialog title="Dictate" onClose={() => { r.current?.abort(); onClose(); }} width={520}>
      <div style={{ minHeight: 140, padding: 16, borderRadius: 12, background: 'var(--card)', fontSize: 17, lineHeight: 1.5 }} aria-live="polite">
        {final}<span class="muted">{interim}</span>{!final && !interim && <span class="muted">{on ? 'Listening…' : 'Tap Start and speak. Words appear here as you talk.'}</span>}
      </div>
      {err && <p style={{ fontSize: 13, color: 'var(--O)' }}>{err}</p>}
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        {SR && !on && <button class="btn ghost" onClick={start}><Icon d="mic" size={16} />{final ? 'Continue' : 'Start'}</button>}
        {on && <button class="btn ghost" onClick={() => r.current.stop()}>Pause</button>}
        <button class="btn" disabled={!final && !interim} onClick={done}>Add to note</button>
      </div>
    </Dialog>
  );
}

// A sketch pad for Apple Pencil. Pressure changes the line weight. Saves as an image in the note.
export function SketchSheet({ onDone, onClose }) {
  const cv = useRef(); const strokes = useRef([]); const cur = useRef(null);
  const [color, setColor] = useState('ink'); const [eraser, setEraser] = useState(false); const [, bump] = useState(0);
  const colors = { ink: getComputedStyle(document.querySelector('.app')).getPropertyValue('--ink').trim() || '#1F7A4D', text: '#141415', blue: '#2E6FA8', orange: '#D0833A' };
  const W = 880, H = 520;
  const draw = () => {
    const c = cv.current; if (!c) return; const g = c.getContext('2d');
    g.setTransform(2, 0, 0, 2, 0, 0); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const s of [...strokes.current, ...(cur.current ? [cur.current] : [])]) {
      g.strokeStyle = s.erase ? '#FFFFFF' : s.color;
      for (let i = 1; i < s.pts.length; i++) { const [x0, y0] = s.pts[i - 1], [x1, y1, p] = s.pts[i]; g.lineWidth = s.erase ? 24 : 1.5 + 3.5 * (p || 0.5); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
    }
  };
  useEffect(draw);
  const at = (e) => { const r = cv.current.getBoundingClientRect(); return [(e.clientX - r.left) * (W / r.width), (e.clientY - r.top) * (H / r.height), e.pressure || 0.5]; };
  const save = () => cv.current.toBlob(async (b) => { onDone(await attach(new File([b], 'Sketch.png', { type: 'image/png' }), 'Sketch')); }, 'image/png');
  return (
    <Dialog title="Sketch" onClose={onClose} width={940}>
      <canvas ref={cv} width={W * 2} height={H * 2} style={{ width: '100%', aspectRatio: `${W} / ${H}`, borderRadius: 12, background: '#fff', touchAction: 'none', boxShadow: '0 0 0 1px var(--rule)' }} aria-label="Sketch area. Draw with Apple Pencil or your finger."
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); cur.current = { color: colors[color], erase: eraser, pts: [at(e)] }; draw(); }}
        onPointerMove={(e) => { if (!cur.current) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const ev of evs) cur.current.pts.push(at(ev)); draw(); }}
        onPointerUp={() => { if (cur.current) strokes.current.push(cur.current); cur.current = null; bump((x) => x + 1); }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div class="seg" role="radiogroup" aria-label="Pen color">
          {Object.entries(colors).map(([k, c]) => <button key={k} role="radio" aria-label={{ ink: 'Green pen', text: 'Black', blue: 'Blue', orange: 'Orange' }[k]} aria-checked={String(!eraser && color === k)} onClick={() => { setColor(k); setEraser(false); }} style={{ flex: 'none', width: 44 }}><span style={{ width: 18, height: 18, borderRadius: '50%', background: c, boxShadow: '0 0 0 2px var(--card)' }} /></button>)}
          <button role="radio" aria-label="Eraser" aria-checked={String(eraser)} onClick={() => setEraser(true)} style={{ flex: 'none', width: 44 }}><Icon d="eraser" size={16} /></button>
        </div>
        <button class="btn ghost sm" disabled={!strokes.current.length} onClick={() => { strokes.current.pop(); bump((x) => x + 1); }}><Icon d="undo" size={14} />Undo</button>
        <span style={{ flex: 1 }} />
        <button class="btn" disabled={!strokes.current.length} onClick={save}>Add to note</button>
      </div>
    </Dialog>
  );
}
