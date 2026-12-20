import { useState } from 'preact/hooks';
import { ui, updUnit } from '../store.js';
import { addLesson } from '../model.js';
import { PlanPrompts } from './prompts.jsx';
import { COVERS, coverOf } from '../covers.js';
import { Editable, Field, Icon } from '../ui.jsx';
import { FormatBar } from './format.jsx';
import { short, lessonProgress } from '../util.js';

const STAGE_ROWS = [
  ['1', 'Desired results', [['goal', 'Goal', 'The standards this unit is built on'], ['transfer', 'Transfer goal', 'What students can do on their own, later'], ['understanding', 'Understanding', 'The big idea students should come to see'], ['question', 'Driving question', 'The question that pulls the unit along'], ['knowledge', 'Knowledge', 'What students will know'], ['skills', 'Skills', 'What students will be able to do']]],
  ['2', 'Evidence', [['criteria', 'Grading criteria', 'How the work is judged'], ['task', 'Performance task', 'The main task that shows understanding'], ['other', 'Other evidence', 'Quizzes, exit tickets, observations']]]
];

export function PlanView({ s, unit, setPresent }) {
  const set = (k) => (html) => html !== unit.plan[k] && updUnit((u) => { u.plan[k] = html; }, { undoable: true });
  const tab = s.ui.planTab || 'lessons';
  const [prompts, setPrompts] = useState(false);
  const mins = (code) => (unit.lessons[code]?.agenda || []).reduce((a, r) => a + (+r.min || 0), 0);
  const { lessons, done: taught } = lessonProgress(unit);
  const next = lessons.find((l) => !l.done && l.ds.length);
  return (
    <>
      <div class="float fmt-wrap" style={{ top: 12, left: 0, right: 0, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}><div style={{ pointerEvents: 'auto' }}><FormatBar s={s} /></div></div>
      <div class="scroll">
        <div class="page" style={{ zoom: 'var(--zoom)', paddingTop: 88, maxWidth: 820 }}>
          <header class="unit-head">
            <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span class="muted" style={{ fontSize: 15 }}>{unit.course}, unit {unit.num}</span>
              <Field value={unit.title} onChange={(v) => updUnit((u) => { u.title = v; }, { undoable: true })} label="Unit title" class="h1" style={{ fontSize: 34, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.12 }} />
            </div>
            <span class="unit-count"><b>{taught}<span>/{lessons.length}</span></b><span>lessons taught</span></span>
            <span class="cover-art unit-cover" aria-hidden="true" dangerouslySetInnerHTML={{ __html: COVERS[coverOf(unit)] }} />
          </header>
          <div class="seg unit-seg" role="tablist" aria-label="Unit view">
            {[['lessons', 'Lessons'], ['plan', 'Plan']].map(([k, n]) => <button key={k} role="tab" aria-selected={String(tab === k)} onClick={() => ui({ planTab: k })}>{n}</button>)}
          </div>
          {tab === 'plan' && STAGE_ROWS.map(([n, name, rows]) => (
            <section key={n} style={{ display: 'grid', gridTemplateColumns: '48px 1fr', gap: '0 0', borderTop: '1px solid var(--rule)', paddingTop: 20 }}>
              <span style={{ fontSize: 28, fontWeight: 700, color: 'var(--tint)', lineHeight: '34px' }}>{n}</span>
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
          {tab === 'lessons' && <ol class="lesson-rows">
            {lessons.map(({ it, ds, done }, k) => (
              <li key={it.id} class={'lesson-row' + (next && next.it.id === it.id ? ' next' : '')}>
                <button class="lesson-open" onClick={() => ui({ view: 'lesson', sel: it.code })}>
                  <span class={'lesson-mark' + (done ? ' done' : '')} aria-label={done ? 'Taught' : undefined}>{done ? <Icon d="check" size={16} /> : k + 1}</span>
                  <span class="grow"><span class="note">{ds.map(short).join(' + ') || 'Not scheduled yet'}{mins(it.code) ? `, ${mins(it.code)} min` : ''}</span><span class="t one">{it.title}</span></span>
                </button>
                {next && next.it.id === it.id && <button class="btn primary" onClick={() => setPresent({ kind: 'slides', code: it.code })}><Icon d="play" size={14} fill />Teach</button>}
              </li>
            ))}
            <li class="lesson-adds">
              <button class="btn ghost" onClick={() => updUnit((u) => { addLesson(u); }, { undoable: true })}><Icon d="plus" size={16} />Add lesson</button>
              <button class="btn ghost" onClick={() => setPrompts(true)}><Icon d="wand" size={16} />Plan with prompts</button>
            </li>
          </ol>}
          {prompts && <PlanPrompts s={s} unit={unit} onClose={() => setPrompts(false)} />}
        </div>
      </div>
    </>
  );
}
