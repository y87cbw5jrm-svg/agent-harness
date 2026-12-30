/* The stages a business goes through in the app, for the version for feedback: what each one is called, what to think
   about there, where it is in the example's story, and where it is made. The same list names the screen of a real
   business, so a note always says what it is about. */
import { forOwner } from '../views.js';
import { growthViews } from '../words.js';
import { appState, nextStep } from '../agents.js';

export const PARTS = { begin: 'Before you start', plan: 'The plan', make: 'What the team makes', test: 'The test', after: 'From then on', other: 'Now and then' };

/* point: where in the example's story it is (example.js); without one it is on the start page. tab and open: what is
   open there. ask: what to think about. code: the files in app that make it, with what is in them for it. */
const stage = (id, part, pic, name, ask, code, more = {}) => ({ id, part, pic, name, ask, code, ...more });

export const STAGES = [
  stage('start', 'begin', 'edit', 'The start page', 'Is it clear what this app does for you, and how you begin?', 'page.html: begin, how · views.js: howView, blocksView, homeList'),
  stage('map', 'begin', 'leverage', 'The leverage map', 'Does it help you to think of something you could change for people?', 'map.js: mapView', { open: 'map' }),
  stage('ideas', 'begin', 'better', 'Ideas from the map', 'Would you try one of these? What do you need to know to choose?', 'map.js: mapView, ideaBody', { open: 'ideas' }),
  stage('subject', 'begin', 'apart', 'What to take apart', 'Is it easy to say which business, idea or model you mean?', 'apart.js: apartView', { open: 'subject' }),
  stage('pieces', 'begin', 'apart', 'A business in pieces', 'Do you see what holds the business up, and what you can use yourself?', 'apart.js: apartView, takenView', { open: 'pieces' }),
  stage('talk', 'plan', 'meet', 'Making the plan', 'Are the questions easy to answer? Is it clear what happens with your answers?', 'views.js: chatView, draftView · agents.js: interviewTurn', { point: 'asked' }),
  stage('misses', 'plan', 'sees', 'What others miss', 'Is this question clear? Would you know what to answer?', 'views.js: chatView · agents.js: INTERVIEW', { point: 'misses' }),
  stage('agree', 'plan', 'plan', 'The finished plan', 'Would you agree on this plan? What do you still want to know first?', 'views.js: chatView, draftView, planBody', { point: 'planned' }),
  stage('steps', 'plan', 'steps', 'The steps', 'Do you see how the steps work together, and how you change them?', 'views.js: editorView', { point: 'agreed', open: 'steps' }),
  stage('working', 'make', 'team', 'The team at work', 'Do you see what the team is doing, and how long it takes?', 'views.js: todayView, flowStrip · agents.js: run', { point: 'agreed', open: 'work' }),
  stage('taken', 'make', 'apart', 'What they took apart', 'Is it clear what your own business learns from this one?', 'views.js: todayView · apart.js: takenView', { point: 'taken' }),
  stage('try', 'make', 'eye', 'Trying it yourself', 'Do you know what to do with each idea, and what to measure?', 'stakes.js: sideCard · map.js: sheetCard', { point: 'trying' }),
  stage('edge', 'make', 'sees', 'Your edge, or not', 'Does this show you well enough who is right, and do you know what to do with it?', 'edge.js: edgeCard, checksView, following', { point: 'seen' }),
  stage('model', 'make', 'model', 'The business model', 'Do you understand how the business earns, and what is still a guess?', 'views.js: todayView · model.js: modelView', { point: 'model' }),
  stage('groups', 'make', 'beachhead', 'Lowest hanging fruit', 'Do you see what everybody in a group needs, and would you go and ask them?', 'views.js: todayView · beachhead.js: groupsView, branch', { point: 'groups' }),
  stage('asking', 'make', 'people', 'Asking a few people', 'Is it clear what to say to people, and what to fill in afterwards?', 'views.js: askCard · beachhead.js: askGroups, decidedView', { point: 'asking' }),
  stage('needs', 'make', 'wishes', 'What they need', 'Do you see what these people need, what you give them for it, and what you still have to ask?', 'needs.js: needCard, needSides, foundForm', { point: 'landed' }),
  stage('guest', 'make', 'pass', 'An outside agent', 'Is it easy to pass on a question to an agent in another app?', 'views.js: todayView · agents.js: questionFor', { point: 'guest' }),
  stage('side', 'make', 'offer', 'Real people decide', 'Do you know what to do with each version? Do you see why one of them is held back?', 'stakes.js: sideCard, readSide', { point: 'side' }),
  stage('again', 'make', 'again', 'Once more', 'Is it clear why the best ones go once more, and who to show them to?', 'stakes.js: sideCard, wouldDecide', { point: 'again' }),
  stage('made', 'make', 'own', 'You decide', 'Do you see what can go wrong here, and do you know enough to decide?', 'views.js: todayView · stakes.js: stakeBlock', { point: 'made' }),
  stage('source', 'test', 'file', 'How numbers come in', 'Is it clear why the team needs numbers, and which way fits you?', 'views.js: todayView · numbers.js: typeIn', { point: 'sources' }),
  stage('approve', 'test', 'yes', 'Your yes to a test', 'Do you know what has to be ready first, and enough to say yes or no?', 'views.js: todayView · words.js: testView', { point: 'yes' }),
  stage('running', 'test', 'people', 'The running test', 'Do you see how the test goes, and what you have to do?', 'views.js: todayView, flowStrip', { point: 'running' }),
  stage('numbers', 'test', 'numbers', 'The numbers', 'Would you fill this in every day? What makes it easier?', 'views.js: numbersView · numbers.js: dayForm', { point: 'running', tab: 'numbers' }),
  stage('tests', 'test', 'tests', 'All the tests', 'Can you follow what is tested, and why?', 'views.js: testsView', { point: 'running', tab: 'tests' }),
  stage('result', 'test', 'win', 'The result', 'Do you believe this result, and do you know what to do with it?', 'views.js: todayView · words.js: todoView', { point: 'result' }),
  stage('pitstop', 'test', 'pitstop', 'The pit stop', 'Do you have what you need to go on, change the plan or stop?', 'views.js: todayView', { point: 'pitstop' }),
  stage('plan', 'after', 'plan', 'The plan, later on', 'Do you see what is settled by now, what is still a guess, and how much you can still lose?', 'views.js: planTab, planBody · words.js: planView · stakes.js: missCard', { point: 'after', tab: 'plan' }),
  stage('beach', 'after', 'flag', 'Your beachhead', 'Is this easy to fill in every week, and do you see what comes first in this group now?', 'views.js: countCard · beachhead.js: beachCard, countForm, courseView', { point: 'counting' }),
  stage('growth', 'after', 'grow', 'Growth', 'Do you see where it grows, and what the team does with that?', 'words.js: growthViews · views.js: todayView', { point: 'growth' }),
  stage('won', 'after', 'check', 'A captured group', 'Do you agree that this group is yours by now, completely? What would you want to see first?', 'beachhead.js: beachCard, ringsPicture', { point: 'captured' }),
  stage('next', 'after', 'beachhead', 'The next group', 'Is it clear who comes after the first group, and why?', 'views.js: todayView · beachhead.js: groupsView, branch', { point: 'next' }),
  stage('only', 'after', 'crown', 'The only one', 'Do you see how you got here, group by group, and what is left to do?', 'beachhead.js: beachCard, ringsPicture', { point: 'only' }),
  stage('team', 'after', 'team', 'The team', 'Do you see who they are, how they decide and what they may do alone?', 'views.js: teamView', { point: 'only', tab: 'team' }),
  stage('docs', 'after', 'doc', 'The documents', 'Would you know which document you need?', 'documents.js: docsView', { point: 'only', open: 'docs' }),
  stage('doc', 'after', 'doc', 'One document', 'Would you give this document to somebody else as it is?', 'documents.js: docsView · ../src/documents.js: Documents', { point: 'only', open: 'doc' }),
];

/* What a business of your own can also show. The example doesn't stop there. */
export const OTHERS = [
  stage('free', 'other', 'leverage', 'The idea at no cost', 'Would you say yes to this? What should it tell you first?', 'views.js: todayView · map.js: sheetCard'),
  stage('go', 'other', 'play', 'The team can go on', 'Is it clear what the team does when you tap?', 'views.js: todayView'),
  stage('task', 'other', 'build', 'Work for you', 'Is it clear what you have to do, and when it is done?', 'views.js: todayView'),
  stage('trouble', 'other', 'risk', 'Something is in the way', 'Do you understand what went wrong, and what you can do?', 'views.js: todayView · words.js: todoView'),
  stage('rest', 'other', 'today', 'Nothing to do now', 'Is it clear what happens next, and when?', 'views.js: todayView'),
];

const ALL = [...STAGES, ...OTHERS];
export const stageBy = id => ALL.find(s => s.id === id) || null;

/* What waits for the owner on the first tab, and the stage that is. */
const WAITS = {
  outside: 'guest', try: 'try', again: 'again', data: 'source', approval: 'approve', running: 'running', after: 'result', pitstop: 'pitstop', task: 'task', ask: 'asking', count: 'beach',
  stuck: 'trouble', blocked: 'trouble', stopped: 'trouble', paused: 'trouble',
};

/* What happened last, when that is what the first tab is about: the owner found out who is right about what others don't
   see, or what the people in the first group need, a group is captured, or nobody is left. A group that comes first from now
   on is about what they need too. */
const NEWS = { 'edge.found': 'edge', 'edge.heard': 'edge', 'made.needs': 'needs', 'made.won': 'won', 'made.alone': 'only' };
const newsOf = (h, last) => (last && last.type === 'made.used' && h.made.get(last.subject).beach ? 'needs' : last && NEWS[last.type]);

/* In the talk about the plan: whether Claude asks now what others don't see. In another language it is the talk, as before. */
const asksIt = app => (x => !!x && x.role === 'claude' && /most people/i.test(x.text))(app.turns.at(-1));

/** The first tab: the stage of what is on top there. */
function todayStage(h, ui) {
  if (ui.busy && ui.busy.kind === 'run') return 'working';
  const waits = forOwner(h), x = waits.find(w => w.asks) || waits[0], next = nextStep(h).kind;
  if (!waits.some(w => w.asks)) {
    const [last] = h.store.events({ limit: 1 }), news = newsOf(h, last);
    if (news) return news;
    if (growthViews(h).length) return 'growth';
  }
  if (next !== 'wait' && !(x && x.asks)) return 'go';
  if (!x) return 'rest';
  if (x.kind === 'side') { const t = h.tries.get(x.id); return t.how === 'measure' ? 'try' : t.go.again ? 'again' : 'side'; }
  if (x.kind !== 'made') return WAITS[x.kind] || 'rest';
  const m = h.made.get(x.id);
  return m.apart ? 'taken' : m.model ? 'model' : m.beach ? (h.made.rings().some(r => r.state === 'won') ? 'next' : 'groups') : m.sheet ? 'free' : 'made';
}

/** The stage of what is on the screen now. h: the business that is open, or null; open: the window that lies over the
    page, or ''. */
export function stageNow(h, ui, open = '') {
  if (open === 'map') return ui.map.view === 'ideas' ? 'ideas' : 'map';
  if (open === 'apart') return ui.apart.view === 'found' ? 'pieces' : 'subject';
  if (!h) return 'start';
  if (open === 'editor') return 'steps';
  if (open === 'docs') return ui.docs.id ? 'doc' : 'docs';
  const app = appState(h);
  if (!app.agreedAt) return app.draft && !app.problems.length && !ui.busy ? 'agree' : asksIt(app) ? 'misses' : 'talk';
  return ui.tab === 'today' ? todayStage(h, ui) : ui.tab;
}
