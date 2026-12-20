// Audio linked to ink: while recording, every stroke remembers the moment it was drawn.
// Play the recording back and the writing reappears in step; tap a stroke to hear what was said then.
import { useEffect, useRef, useState } from 'preact/hooks';
import { uid } from './model.js';
import { saveFile, fileUrl } from './files.js';
import { Icon, toast } from './ui.jsx';

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function useRecorder(onSaved) {
  const [rec, setRec] = useState(null); // { id, t0 }
  const [secs, setSecs] = useState(0);
  const mr = useRef(null), chunks = useRef([]), stream = useRef(null), tick = useRef(), live = useRef(null);
  useEffect(() => () => { clearInterval(tick.current); stream.current?.getTracks().forEach((t) => t.stop()); }, []);
  const start = async () => {
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/mp4', 'audio/webm'].find((t) => window.MediaRecorder?.isTypeSupported?.(t)) || '';
      mr.current = new MediaRecorder(stream.current, type ? { mimeType: type } : undefined);
      chunks.current = [];
      const r = { id: uid(), t0: performance.now(), at: Date.now() };
      live.current = r;
      mr.current.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.current.onstop = async () => {
        stream.current.getTracks().forEach((t) => t.stop());
        const dur = (performance.now() - r.t0) / 1000;
        const blob = new Blob(chunks.current, { type: mr.current.mimeType || 'audio/mp4' });
        const name = 'Recording ' + new Date(r.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
        const att = await saveFile(new File([blob], name, { type: blob.type }), name);
        onSaved({ id: r.id, att, dur: Math.round(dur), at: r.at, name });
        toast('Recording saved with your writing');
      };
      mr.current.start(1000); setRec(r); setSecs(0);
      tick.current = setInterval(() => setSecs((performance.now() - r.t0) / 1000), 250);
    } catch { toast('Greenbound can’t use the microphone. Allow it in Settings › Safari › Microphone.'); }
  };
  const stop = () => { clearInterval(tick.current); live.current = null; setRec(null); mr.current?.stop(); };
  // What a new stroke should remember, if a recording is running.
  const stamp = () => (live.current ? { rec: live.current.id, t: Math.round(performance.now() - live.current.t0) } : {});
  return { rec, secs, start, stop, stamp, label: fmt(secs) };
}

// The player: play, pause, scrub. `time` (seconds) drives which strokes show as written so far.
export function Playback({ recordings, cur, setCur, time, setTime, seekTo, onClose }) {
  const r = recordings.find((x) => x.id === cur) || recordings[recordings.length - 1];
  const a = useRef(), raf = useRef();
  const [src, setSrc] = useState(null), [playing, setPlaying] = useState(false);
  useEffect(() => { if (r) { setCur(r.id); fileUrl(r.att).then(setSrc); } }, [r?.id]);
  useEffect(() => { if (seekTo && a.current) { a.current.currentTime = Math.max(0, seekTo.t); setTime(a.current.currentTime); a.current.play().catch(() => {}); } }, [seekTo]);
  const loop = () => { if (a.current) setTime(a.current.currentTime); raf.current = requestAnimationFrame(loop); };
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  if (!r) return null;
  return (
    <div class="float playbar glass pop-in" role="group" aria-label="Recording">
      <audio ref={a} src={src || undefined} preload="metadata" onPlay={() => { setPlaying(true); loop(); }} onPause={() => { setPlaying(false); cancelAnimationFrame(raf.current); }} onEnded={() => { setPlaying(false); setTime(r.dur + 1); }} />
      <button class="ib" aria-label={playing ? 'Pause' : 'Play'} onClick={() => (playing ? a.current.pause() : a.current.play())}><Icon d={playing ? 'pause' : 'play'} size={20} /></button>
      <input type="range" class="scrub" min="0" max={r.dur || 1} step="0.1" value={Math.min(time, r.dur)} aria-label="Position" onInput={(e) => { const t = +e.currentTarget.value; a.current.currentTime = t; setTime(t); }} />
      <span class="mono muted" style={{ fontSize: 12, minWidth: 74, textAlign: 'right' }}>{fmt(Math.min(time, r.dur))} / {fmt(r.dur)}</span>
      {recordings.length > 1 && <select class="input sm" aria-label="Recording" value={r.id} onChange={(e) => setCur(e.currentTarget.value)}>{recordings.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
      <button class="ib" aria-label="Close player" onClick={() => { a.current?.pause(); onClose(); }}><Icon d="x" size={18} /></button>
    </div>
  );
}
// While a recording plays, strokes written later than the playhead fade back.
export const ghosted = (k, play) => !!(play && k.rec === play.cur && k.t != null && k.t / 1000 > play.time + 0.05);
