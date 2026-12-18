import { ui, updUnit } from '../store.js';
import { Editable, Field, Icon } from '../ui.jsx';
import { FormatBar } from './format.jsx';
import { lessonItems, datesFor, short } from '../util.js';

const STAGE_ROWS = [
  ['1', 'Desired results', [['goal', 'Goal', 'The standards this unit is built on'], ['transfer', 'Transfer goal', 'What students can do on their own, later'], ['understanding', 'Understanding', 'The big idea students should come to see'], ['question', 'Driving question', 'The question that pulls the unit along'], ['knowledge', 'Knowledge', 'What students will know'], ['skills', 'Skills', 'What students will be able to do']]],
  ['2', 'Evidence', [['criteria', 'Grading criteria', 'How the work is judged'], ['task', 'Performance task', 'The main task that shows understanding'], ['other', 'Other evidence', 'Quizzes, exit tickets, observations']]]
];

export function PlanView({ s, unit }) {
  const set = (k) => (html) => html !== unit.plan[k] && updUnit((u) => { u.plan[k] = html; }, { undoable: true });
  return (
    <>
      <div class="float fmt-wrap" style={{ top: 12, left: 0, right: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ pointerEvents: 'auto' }}><FormatBar s={s} /></div></div>
      <div class="scroll">
        <div class="page" style={{ zoom: 'var(--zoom)', paddingTop: 88, maxWidth: 820 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <Field value={unit.title} onChange={(v) => updUnit((u) => { u.title = v; }, { undoable: true })} label="Unit title" class="h1" style={{ fontSize: 40, fontWeight: 600, letterSpacing: '-0.03em' }} />
            <span class="muted" style={{ fontSize: 14 }}>Unit {unit.num} · {unit.course} · Backward design (UbD)</span>
          </div>
          {STAGE_ROWS.map(([n, name, rows]) => (
            <section key={n} style={{ display: 'grid', gridTemplateColumns: '48px 1fr', gap: '0 0', borderTop: '1px solid var(--rule)', paddingTop: 20 }}>
              <span style={{ fontSize: 32, fontWeight: 300, color: 'var(--muted)', lineHeight: 1 }}>{n}</span>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <h2 class="h2">{name}</h2>
                {rows.map(([k, label, ph]) => (
                  <div key={k} style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 16, alignItems: 'baseline' }} class="rg-tight">
                    <span class="muted" style={{ fontSize: 13 }}>{label}</span>
                    <Editable html={unit.plan[k]} onChange={set(k)} ph={ph} label={label} style={{ fontSize: 15 }} />
                  </div>
                ))}
              </div>
            </section>
          ))}
          <section style={{ display: 'grid', gridTemplateColumns: '48px 1fr', borderTop: '1px solid var(--rule)', paddingTop: 20 }}>
            <span style={{ fontSize: 32, fontWeight: 300, color: 'var(--muted)', lineHeight: 1 }}>3</span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <h2 class="h2" style={{ marginBottom: 8 }}>Learning plan</h2>
              <div class="rows">
                {lessonItems(unit).map((it) => (
                  <button key={it.id} class="rowline" style={{ border: 'none', borderBottom: '1px solid var(--rule)', background: 'transparent', textAlign: 'left', padding: '8px 0' }} onClick={() => ui({ view: 'lesson', sel: it.code })}>
                    <span class="mono muted" style={{ fontSize: 12, width: 28 }}>{it.code}</span>
                    <span class="grow"><span style={{ fontWeight: 500 }}>{it.title}</span><span class="note">{datesFor(unit, it.code).map(short).join(' + ') || 'Not scheduled yet'}</span></span>
                    <Icon d="chevRight" size={16} />
                  </button>
                ))}
              </div>
              <p class="muted" style={{ fontSize: 13 }}>Add lessons on the map with the card tool in the Learning plan band.</p>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
