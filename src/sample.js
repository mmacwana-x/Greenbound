// The sample unit a new install opens with, so the app is never empty on first launch.

export const uid = () => Math.random().toString(36).slice(2, 10);

const ITEMS = [
  ['G1', 1, 0, 56, 196, 'HS-LS1-6: build large molecules from sugars', 'STEELS 3.1.9-12.F · Matter and energy', 'Constructing explanations', 'LS1.C Matter and energy flow', 'Energy and matter', 'Anchors the unit. Every lesson traces back here.'],
  ['Q1', 1, 212, 56, 216, 'Why can some people digest milk and others can’t?', 'Phenomenon', 'Asking questions', '', 'Cause and effect', 'Seeds the question board in lesson 1.'],
  ['U1', 1, 444, 56, 196, 'Structure sets function in macromolecules', 'STEELS 3.1.9-12.A · Structure and function', '', 'LS1.A Structure and function', 'Structure and function', 'Students show it in the enzyme graph and the test-strip design.'],
  ['T1', 1, 100, 196, 210, 'Judge a nutrition claim with molecular evidence', '', 'Arguing from evidence', '', 'Energy and matter', 'No task targets this yet.'],
  ['K·S', 1, 326, 196, 196, 'Monomers → polymers; graph reaction rates', '', 'Using mathematics', 'LS1.C', '', 'Students show it in the enzyme graph and exit tickets.'],
  ['EC', 2, 0, 324, 196, 'Claim–evidence–reasoning rubric', '', 'Constructing explanations', '', '', 'Used to grade the test-strip design and the enzyme graph.'],
  ['PT', 2, 212, 324, 216, 'Design a lactase test strip', 'STEELS 3.5 · Technology and engineering', 'Designing solutions', 'ETS1.C Optimizing designs', 'Cause and effect', 'Shows the structure–function idea and answers the driving question.'],
  ['OE', 2, 444, 324, 196, 'Enzyme-rate graph + written claim', '', 'Analyzing data', 'LS1.C', 'Cause and effect', 'Shows the structure–function idea and graphing skills.'],
  ['L1', 3, 0, 488, 120, 'Lactose test + question board', 'STEELS 3.1.9-12.F · Matter and energy', 'Asking questions', '', 'Patterns', 'Opens the driving question.'],
  ['L2', 3, 130, 488, 120, 'Sugars as building blocks', 'STEELS 3.1.9-12.F · Matter and energy', 'Developing models', 'LS1.C', 'Structure and function', 'Builds the structure–function idea and key knowledge.'],
  ['L3', 3, 260, 488, 120, 'Lipids and membranes', 'STEELS 3.1.9-12.F · Matter and energy', 'Planning investigations', 'LS1.C', '', 'Builds key knowledge.'],
  ['L4', 3, 390, 488, 120, 'Enzyme lab: lactase vs. heat', 'STEELS 3.1.9-12.F · Matter and energy', 'Analyzing data', 'LS1.C', 'Cause and effect', 'Builds the structure–function idea and lab skills.'],
  ['L5', 3, 520, 488, 120, 'Proteins and nucleic acids', 'STEELS 3.1.9-12.A · Structure and function', 'Obtaining information', 'LS1.A', 'Structure and function', 'Builds the structure–function idea.']
];

const agenda = (rows) => rows.map(([min, name, what]) => ({ id: uid(), min, name, what }));
const list = (rows, done = []) => rows.map((t, i) => ({ id: uid(), t, done: done.includes(i) }));

const LESSONS = {
  L1: { days: 1, agenda: agenda([[5, 'Do now', 'Who in your family drinks milk? Who doesn’t?'], [15, 'Phenomenon', 'Test lactose-free and regular milk with glucose strips'], [20, 'Question board', 'Every group posts three questions'], [10, 'Sort', 'Group the questions by what they ask about']]), main: 1, materials: list(['Regular and lactose-free milk', 'Glucose test strips', 'Sticky notes']), safety: list(['No tasting', 'Check dairy allergies on file']) },
  L2: { days: 2, agenda: agenda([[5, 'Do now', 'Sketch what you think sugar looks like up close'], [30, 'Model', 'Build glucose, then link it into starch'], [15, 'Revise', 'Compare models across tables']]), main: 1, materials: list(['Molecule kits', 'Model worksheet']), safety: list([]) },
  L3: { days: 1, agenda: agenda([[10, 'Do now', 'Oil and water: why don’t they mix?'], [25, 'Investigate', 'Plan a test for how soap breaks up fat'], [10, 'Model', 'Sketch a membrane from the results'], [5, 'Exit ticket', 'One structure, one job']]), main: 1, materials: list(['Vegetable oil', 'Dish soap', 'Clear cups', 'Droppers']), safety: list(['Wipe spills right away', 'Goggles for soap mixtures']) },
  L4: { days: 2, agenda: agenda([[5, 'Do now', 'Predict: does heat help or hurt lactase?'], [5, 'Hook', 'Revisit the question board'], [25, 'Lab', 'Lactase in milk on ice, at room temp, at 37 °C'], [10, 'Share data', 'Class graph on the board'], [5, 'Exit ticket', 'Claim + one piece of evidence']]), main: 2, materials: list(['Lactase tablets, crushed', 'Whole milk', 'Glucometers or glucose strips ×6', 'Water baths: ice, room, 37 °C', 'Thermometers and timers']), safety: list(['Goggles on for the whole lab', 'No tasting, even the milk', 'Check dairy allergies on file', 'Hot water stays at the side bench']) },
  L5: { days: 1, agenda: agenda([[10, 'Do now', 'What does DNA actually do?'], [30, 'Read and model', 'Jigsaw: proteins and nucleic acids'], [10, 'Revise', 'Update the unit model']]), main: 1, materials: list(['Jigsaw readings']), safety: list([]) }
};

const UDL = {
  L4: { engagement: 'Groups choose which temperature to run first.', representation: 'Data table template plus a 2-minute setup video.', expression: 'Claim as written CER or a recorded voice note.' }
};

export function makeUnit() {
  const items = ITEMS.map(([code, stage, x, y, w, title, std, sep, dci, ccc, align]) => ({ id: code, code, stage, x, y, w, title, std, sep, dci, ccc, align, note: '' }));
  items.find((i) => i.code === 'L4').note = 'Best three-dimensional lesson in the unit.';
  const lessons = {};
  for (const [code, l] of Object.entries(LESSONS)) lessons[code] = { ...l, udl: UDL[code] || { engagement: '', representation: '', expression: '' }, notes: '' };
  return {
    id: 'u2', num: 2, title: 'Macromolecules', course: 'Biochemistry 9',
    start: '2027-01-11', weeks: 2, noSchool: ['2027-01-18'], ptDays: 2,
    items,
    links: [['G1', 'Q1'], ['Q1', 'U1'], ['G1', 'T1'], ['U1', 'K·S'], ['T1', 'EC'], ['Q1', 'PT'], ['K·S', 'OE'], ['EC', 'L1'], ['PT', 'L2'], ['PT', 'L3'], ['PT', 'L4'], ['OE', 'L4'], ['OE', 'L5']],
    ink: [],
    stickies: [{ id: uid(), x: 538, y: 198, text: 'glucometers ×6? check stockroom' }],
    plan: {
      goal: 'STEELS 3.1.9-12.F and NGSS HS-LS1-6: how C, H and O from sugars build large carbon-based molecules.',
      transfer: 'Students judge a nutrition claim using evidence about molecules.',
      understanding: 'A handful of elements build a few kinds of large molecules, and structure sets function.',
      question: 'Why can some people digest milk and others can’t?',
      knowledge: 'Monomers and polymers of the four groups; how enzymes speed reactions.',
      skills: 'Build and revise models; graph and read reaction-rate data.',
      criteria: 'Claim–evidence–reasoning rubric; design criteria and constraints.',
      task: 'Design a lactase test strip for a school nurse.',
      other: 'Enzyme-rate graph and written claim; exit tickets.'
    },
    lessons,
    board: { ideas: ['Maybe some stomachs are missing something?', 'Is it allergies?'], questions: ['What is lactose made of?', 'Does heating milk change it?', 'Why do babies drink milk fine?'], figured: ['Lactose is a sugar made of two smaller sugars'] }
  };
}

const p = (t) => `<p>${t}</p>`;
export function makeNotes() {
  return [
    { id: 'n1', title: 'Mentor check-in', tag: 'Biochemistry 9', updated: '2026-12-17', html: p('The lab ran long last period. Cut the hook to three minutes and pre-pour the milk before class.') + p('<mark>Try one whole-class data table instead of one per group.</mark>') + '<ul class="check"><li class="done">Confirm six glucometers with the stockroom</li><li>Send the lesson 4 plan by Monday</li><li>Ask how the performance task rubric is weighted</li></ul>' + '<p class="hand">can the enzyme lab run over two days?</p>' },
    { id: 'n2', title: 'Science and Me ideas', tag: 'Science and Society', updated: '2026-12-15', html: p('Students map where science shows up in one ordinary week: food, phones, the bus, the doctor.') + '<ul class="check"><li>Find two short readings on everyday science</li></ul>' },
    { id: 'n3', title: 'Discourse moves workshop', tag: 'Professional learning', updated: '2026-12-10', html: p('Talk moves to try: revoicing, “say more,” and asking who agrees or disagrees and why.') + p('<mark>Wait at least five seconds after a question.</mark>') },
    { id: 'n4', title: 'Quick capture', tag: 'No course', updated: '2026-12-09', html: p('The projector cart needs an HDMI adapter. Ask the tech office.') }
  ];
}

export function makeState() {
  return {
    v: 1,
    settings: { theme: 'system', palette: 'greenbound', uiFont: 'inter', docFont: 'inter', scale: 0, hc: false, lefty: false, motion: false, ubd: true, fw: { ngss: true, steels: true, math: false, ela: false, c3: false, iste: false }, claudeOn: true, claudeUrl: '', period: 50, mentorEmail: '' },
    ui: { view: 'map', unitId: 'u2', sel: 'L4', rail: true, insp: false, ins: 'details', noteId: 'n1', tool: 'select' },
    units: [makeUnit()],
    notes: makeNotes()
  };
}

export const STAGES = ['', 'Desired results', 'Evidence', 'Learning plan'];
export const KIND = { G1: 'Goal', Q1: 'Driving question', U1: 'Understanding', T1: 'Transfer goal', 'K·S': 'Knowledge and skills', EC: 'Grading criteria', PT: 'Performance task', OE: 'Other evidence' };
export const kindOf = (code) => KIND[code] || (/^L\d+$/.test(code) ? 'Lesson ' + code.slice(1) : 'Card');
