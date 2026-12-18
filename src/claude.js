// Claude goes through your own small server (see server/claude-worker.js), so the API key never lives in the app.
import { text, lessonText } from './util.js';

const SYSTEM = `You are Claude inside Greenbound, a lesson-planning app for teachers.
Write drafts the teacher will review and edit. Be concise and concrete, and use plain classroom language.
Never invent student names or personal details. If something needs a fact you can't check, say so briefly.
Reply with the draft only: no preamble, no sign-off. Use short lines or a numbered list when it helps.`;

export function contextFor(state, unit) {
  const v = state.ui.view;
  if (v === 'notes' || !unit) {
    const n = state.notes.find((x) => x.id === state.ui.noteId && !x.locked) || state.notes.find((x) => !x.locked);
    if (!n) return { label: 'No note open', kind: 'none', body: '' };
    return { label: 'Your note: ' + (n.title || 'Untitled'), kind: 'note', id: n.id, body: `Note "${n.title || 'Untitled'}":\n${text(n.html)}` };
  }
  const code = /^L\d+$/.test(state.ui.sel) ? state.ui.sel : null;
  if ((v === 'lesson' || v === 'slides') && code) {
    const it = unit.items.find((i) => i.code === code);
    return { label: `Lesson ${code.slice(1)}: ${it.title}, and its standards`, kind: 'lesson', code, body: lessonText(unit, code) + `\nStandards: ${it.std}; practice: ${it.sep || 'none'}; core idea: ${it.dci || 'none'}; crosscutting: ${it.ccc || 'none'}` };
  }
  const P = unit.plan;
  return { label: `The ${unit.title} unit plan`, kind: 'unit', body: `Unit ${unit.num}: ${unit.title} (${unit.course})\nGoal: ${text(P.goal)}\nTransfer goal: ${text(P.transfer)}\nUnderstanding: ${text(P.understanding)}\nDriving question: ${text(P.question)}\nKnowledge: ${text(P.knowledge)}\nSkills: ${text(P.skills)}\nGrading criteria: ${text(P.criteria)}\nPerformance task: ${text(P.task)}\nOther evidence: ${text(P.other)}\nLessons: ${unit.items.filter((i) => i.stage === 3).map((i) => i.code + ' ' + i.title).join('; ')}` };
}

export const SUGGEST = {
  lesson: ['Check this lesson against its standards', 'Draft an exit ticket', 'Add supports for multilingual learners', 'Fit the agenda into 45 minutes'],
  note: ['Summarize this note', 'Turn this note into a to-do list', 'Draft a follow-up email from this note', 'Suggest tags for this note'],
  none: [],
  unit: ['Find gaps between the goals and the evidence', 'Suggest a performance task that matches the transfer goal', 'Draft a hook for lesson 1']
};

export async function askClaude(url, ctx, prompt, signal) {
  if (!url) throw new Error('no-server');
  const res = await fetch(url, {
    method: 'POST', signal, headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ system: SYSTEM, messages: [{ role: 'user', content: `${ctx.body}\n\n---\nRequest: ${prompt}` }] })
  });
  if (!res.ok) throw new Error('Server answered ' + res.status);
  const data = await res.json();
  const out = (data.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
  if (!out) throw new Error('Empty answer');
  return out;
}
