// Plan with prompts: four short questions, one per screen, then the board fills itself.
import { useState } from 'preact/hooks';
import { updUnit, ui, undo } from '../store.js';
import { Dialog, toast } from '../ui.jsx';
import { ARCS, fillFromPrompts } from '../model.js';
import { text } from '../util.js';

const STEPS = [
  ['understanding', 'What should students understand by the end?', 'Backward design starts from what lasts (Wiggins & McTighe).', 'Structure determines what a molecule can do'],
  ['question', 'What will they wonder about?', 'Anchor the unit in a phenomenon students can puzzle over (Reiser et al.).', 'Why can some people digest milk and others can’t?'],
  ['task', 'How will they show it?', 'Plan the evidence before the lessons.', 'Design a lactase test strip for the school nurse'],
  ['lessons', 'How should the lessons run?', 'Each lesson: review, do, make sense, check (Rosenshine).', '']
];

export function PlanPrompts({ s, unit, onClose }) {
  const [i, setI] = useState(0);
  const [a, setA] = useState(() => ({
    understanding: text(unit.plan.understanding), question: text(unit.plan.question), task: text(unit.plan.task),
    count: 5, period: s.settings.period || 50, arc: ARCS[unit.kind] ? unit.kind : 'storyline'
  }));
  const [key, title, why, ph] = STEPS[i];
  const last = i === STEPS.length - 1;
  const done = () => {
    updUnit((u) => fillFromPrompts(u, a), { undoable: true });
    ui({ sel: null }); onClose();
    toast(`${a.count} lessons on the board`, { label: 'Undo', run: undo });
  };
  const skip = () => { updUnit((u) => { delete u.fresh; }); onClose(); };
  return (
    <Dialog title="Plan with prompts" onClose={skip} width={520}>
      <form class="prompts" onSubmit={(e) => { e.preventDefault(); last ? done() : setI(i + 1); }}>
        <div class="prompt-dots" aria-label={`Step ${i + 1} of ${STEPS.length}`}>{STEPS.map((_, k) => <span key={k} class={k <= i ? 'on' : ''} />)}</div>
        <label class="prompt-q" for={'pq-' + key}>{title}</label>
        <p class="note">{why}</p>
        {key !== 'lessons'
          ? <textarea id={'pq-' + key} class="field prompt-a" rows={3} placeholder={ph} value={a[key]} onInput={(e) => setA({ ...a, [key]: e.currentTarget.value })}
              ref={(el) => el && el.dataset.k !== key && (el.dataset.k = key, el.focus())} />
          : <div class="prompt-lessons">
              <label>Lessons<input id="pq-lessons" class="input" type="number" min="1" max="20" value={a.count} onInput={(e) => setA({ ...a, count: +e.currentTarget.value || 1 })} /></label>
              <label>Minutes each<input class="input" type="number" min="15" max="180" step="5" value={a.period} onInput={(e) => setA({ ...a, period: +e.currentTarget.value || 50 })} /></label>
              <div class="seg" role="radiogroup" aria-label="Lesson arc">
                {Object.entries(ARCS).map(([k, [name]]) => <button key={k} type="button" role="radio" aria-checked={String(a.arc === k)} onClick={() => setA({ ...a, arc: k })}>{name}</button>)}
              </div>
              <p class="note">{ARCS[a.arc][1].map(([n]) => n).join(', ')}</p>
            </div>}
        <div class="prompt-acts">
          {i > 0 ? <button type="button" class="btn ghost" onClick={() => setI(i - 1)}>Back</button> : <button type="button" class="btn ghost" onClick={skip}>Not now</button>}
          <button class="btn">{last ? 'Fill the board' : a[key] ? 'Next' : 'Skip'}</button>
        </div>
      </form>
    </Dialog>
  );
}
