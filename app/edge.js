/* What others don't see, on the page (src/edge.js). On one side stands what most people think about the problem, as a
   crowd of grey dots, and on the other what the owner believes instead, as one dot apart from them in yellow, or in blue
   when it comes with an idea of the team. Under that come the two things to find out, and the four ways it can end. The
   page says of a belief that it is so only after somebody found that out. People who agree get a place of their own, for
   their words, because those say how to speak to others like them and nothing about who is right. */
import { ASK, BY_HAND, CHECKS, CORNERS, WAYS_IN, beliefLines, cornerName, cornersLeft, sameBelief } from '../src/edge.js';
import { appState } from './agents.js';
import { area, askForm, button, fold, html, list, pill, raw, row, taps, tile } from './html.js';
import { againstText, bare, cap, edgeNow } from './words.js';

const TITLE = 'What you see and others don’t', IF_SO = 'If you are right and they aren’t, you can make something for these people that nobody else makes, because everybody else thinks otherwise.';
const quoted = text => `“${bare(text)}”`;
const is = (x, which) => (x[which] ? x[which].is : '');

/* ---------- the belief ---------- */

const dots = n => html`<span class="crowd" aria-hidden="true">${raw('<i></i>'.repeat(n))}</span>`;
/* Whose words they are, and how that stands by now. far: it held in what somebody tried by hand, and nowhere else yet. */
const OWN = { you: { '': 'You believe', far: 'You are right so far', yes: 'You were right', no: 'You believed' }, team: { '': 'This idea says', far: 'This idea is right so far', yes: 'This idea was right', no: 'This idea said' } };

/** What most people think against what is so by whoever wrote it down. x: the belief, with what is known about it when
    anybody found that out. team: it comes with an idea, so it isn't the owner's own. */
export function pairView(x, { team = false } = {}) {
  const say = (text, gone) => html`<p>${gone ? html`<del>${cap(text)}</del>` : html`<b>${cap(text)}</b>`}</p>`, gone = is(x, 'others') === 'no';
  return html`<div class="sees ${team ? 'team' : ''}"><div class="${gone ? 'same' : ''} ${x.others ? 'known' : ''}">${dots(8)}<p class="small mut">${gone ? 'Not what most people think' : 'Most people think'}</p>${say(x.most, gone)}</div>
    <div class="own ${x.so ? 'known' : ''}">${dots(1)}<p class="small mut">${OWN[team ? 'team' : 'you'][x.hand ? 'far' : is(x, 'so')]}</p>${say(x.instead, is(x, 'so') === 'no')}</div></div>`;
}

/** Where a belief stands, in a few words on a colour. */
export const cornerPill = x => (x.corner ? pill(cornerName(x), { edge: 'good', shared: '' }[x.corner] ?? 'bad') : pill(x.others || x.so ? 'Half of it is known' : 'Nobody knows yet', ''));

/** Why somebody thinks so, who feels it already, and what shows who is right. */
const rest = (x, you) => beliefLines(x, { you }).slice(2);
const facts = (x, you = true) => { const xs = rest(x, you); return xs.length ? html`<ul class="items">${xs.map(([k, v]) => html`<li><b>${k}</b><span>${cap(v)}</span></li>`)}</ul>` : ''; };

/* ---------- the two things to find out ---------- */

const PIC = { others: 'wishes', so: 'eye' };
/** What the owner found out about one of the two. from: the plan, or the idea it is about. */
const foundForm = (from, which, now) => {
  const c = CHECKS[which], f = k => `edge-${from}-${which}-${k}`;
  return askForm('found-edge', `${from}:${which}`, taps(f('is'), 'What did you find out?', '', [['yes', c.yes], ['no', c.no], ...(now ? [['guess', 'Nobody knows it after all']] : [])]), area(f('text'), c.ask, '', { rows: 2 }));
};
/** What was filled in there: { found } for edge.found, or { at, text }: the field to look at, and why. */
export function readFoundOut(from, which, { field }) {
  const f = k => `edge-${from}-${which}-${k}`, [answer, text] = ['is', 'text'].map(k => field(f(k)));
  if (!answer) return { at: f('is'), text: 'Choose what you found out.' };
  if (answer !== 'guess' && !text) return { at: f('text'), text: which === 'others' ? 'Write down whom you asked, and what they said.' : 'Write down what people did.' };
  return { found: { is: answer, source: text, from } };
}

/** One of the two: what to find out and how, or what is known about it. at: the test that will show it. luck: say that it can
    still be luck. */
function check(ui, x, from, which, { open, at = null, luck = false } = {}) {
  const c = CHECKS[which], now = x[which], id = `edge:${from}:${which}`, label = now ? 'I know more now' : 'I found out';
  return html`<li>${tile(PIC[which], !now ? 'live' : now.is === 'yes' ? 'good' : 'bad')}<div><b>${c.name}</b>
    ${now ? html`<p>${now.is === 'yes' ? c.yes : c.no}.</p><p class="small mut">${now.title ? `Your test of ${quoted(now.title)}: ${now.text}` : now.text}</p>` : html`<p class="mut">${c.how}</p>`}
    ${luck ? html`<p class="small mut">${BY_HAND}</p>` : ''}${at ? html`<p>${at.test ? 'A test' : 'The first test of an idea'} shows ${now ? 'whether it holds for more people' : 'it'}: ${quoted(at.title)}.</p>` : ''}
    ${ui.asking === id ? foundForm(from, which, now) : open ? button('ask', label, { id, kind: 'link', says: `${label}: ${c.name}` }) : ''}</div></li>`;
}
const BOTH = ['others', 'so'];
/** Both, or one of them, for the belief of the plan or of an idea. */
export const checksView = (ui, x, from, { open = true, only = BOTH, at = null } = {}) => html`<ul class="finds">${only.map(which => check(ui, x, from, which, { open, ...(which === 'so' ? { at: !x.so || (x.hand && at && at.test) ? at : null, luck: x.hand && !x.corner } : {}) }))}</ul>`;

/* ---------- how it can end ---------- */

const TONE = { edge: 'mint', shared: 'plain', wrong: 'coral', nobody: 'coral' };
const ENDS = { edge: 'They think so, and they are wrong', wrong: 'They think so, and they are right', shared: 'They see it your way, and it is so', nobody: 'They see it your way, and it isn’t so' };
/** The four ways it can end, and which are still possible. */
export function cornersView(x) {
  const left = cornersLeft(is(x, 'others'), is(x, 'so')), end = left.length === 1;
  return html`<ul class="corners">${Object.keys(ENDS).map(k => html`<li class="${!left.includes(k) ? 'out' : end ? `here ${TONE[k]}` : ''}"><b>${CORNERS[k].name}</b><span>${ENDS[k]}</span><span class="sr">${!left.includes(k) ? 'Not possible any more.' : end ? 'This is how it ended.' : 'Still possible.'}</span></li>`)}</ul>`;
}

/* ---------- writing one down ---------- */

const FIELDS = {
  most: ['What do most people think about it?', 'Families want more recipes to choose from'], instead: ['And what do you believe?', 'They are tired of choosing'],
  saw: ['What did you see that doesn’t fit what most people think?', 'They save forty recipes and cook the same five'], who: ['Who feels it already, and thinks nobody else does?', 'Parents who gave up on every recipe app'],
  test: ['What do people do when you are right, and what when most people are?', 'With less choice they cook more. When I’m wrong, they cook less.'],
};
/** The fields of a belief. f gives one its id, was is what to start from. short: only the two it can't do without. */
export const beliefFields = (f, was, { short = false } = {}) => (short ? ['most', 'instead'] : Object.keys(FIELDS)).map(k => area(f(k), FIELDS[k][0], was && was[k], { rows: k === 'test' ? 3 : 2, place: FIELDS[k][1] }));
/** What is filled in there; null when that is nothing. */
export function readBelief(f, { field }) {
  const b = Object.fromEntries(Object.keys(FIELDS).map(k => [k, field(f(k))]));
  return Object.values(b).some(Boolean) ? b : null;
}
/** The field that goes with what the harness refuses about one; '' when it is about something else. */
export const beliefField = refusal => (/^Say what most people think/.test(refusal) ? 'most' : /^(?:Say what you believe|What most people think and what you believe)/.test(refusal) ? 'instead' : '');

const mine = k => `edge-${k}`;
const helpful = ui => fold(ui, 'edge-ways', 'Nothing comes to mind?', html`${list(WAYS_IN)}<p class="small mut">Being different isn’t the point. Look for something you saw yourself that doesn’t fit what most people say.</p>`);
/** The form for the belief in the plan. */
const beliefForm = (ui, was) => html`<p class="big">${ASK}</p><div class="write">${beliefFields(mine, was)}</div><p class="small mut">Only the first two have to be filled in.</p>
  ${row(button('edge-save', 'Save it', { kind: 'primary', pic: 'check' }), button('never-mind', 'Never mind'))}${helpful(ui)}`;
export const readMine = how => readBelief(mine, how);

/* ---------- the places it has ---------- */

/** The people who see it too: whom to begin with, and what they say. */
function following(ui, x, from) {
  const id = `heard:${from}`, open = ui.asking === id;
  return html`<h3>Who sees it too</h3><p>${x.who ? `Begin with them: ${x.who}. ` : ''}They felt it already, and thought nobody else did. They come for what you say about it, and tell others who feel the same.</p>
    ${x.said.length ? html`<ul class="items">${x.said.map((s, n) => html`<li><b>${quoted(s.text)}</b>${button('edge-unheard', 'Take it out', { id: from, n, kind: 'link', says: `Take out: ${s.text}` })}</li>`)}</ul>` : ''}
    ${open ? askForm('edge-heard', from, area(`edge-${from}-said`, 'What did they say? In their own words, without names', '', { rows: 2, place: 'I thought it was just me' })) : row(button('ask', x.said.length ? 'Somebody else said something' : 'Somebody said something', { id, pic: 'plus' }))}
    <p class="small mut">The team uses their words for others like them. That people agree with you doesn’t show that you are right: only what they do does.</p>`;
}

/** On the Today tab: the belief the business stands for now, what there is to find out about it, and what follows. For a
    business that never got the question, the question. */
export function edgeCard(h, ui) {
  if (h.stopped() || h.documents.closed()) return '';
  const x = edgeNow(h);
  if (!x) return askCard(h, ui);
  const { from, corner } = x, team = !h.edge.own(from), at = h.edge.underWay(x);
  const source = from === 'plan' ? '' : html`<p class="small mut">It comes from the idea ${quoted(h.made.get(from).title)}.</p>`;
  if (ui.asking === 'belief') return html`<section class="card belief"><h2>${corner && corner !== 'edge' ? 'What else do they get wrong?' : TITLE}</h2>${beliefForm(ui, corner && corner !== 'edge' ? null : x)}</section>`;
  if (!corner) return html`<section class="card belief"><h2>${TITLE}</h2>${pairView(x, { team })}${source}<p>${IF_SO}</p>
    <h3>${x.left.length > 1 ? 'Two things to find out' : 'One thing left to find out'}</h3>${checksView(ui, x, from, { at })}${fold(ui, 'edge-ends', 'How it can end', cornersView(x))}</section>`;
  const known = fold(ui, 'edge-known', 'How you know it', html`${checksView(ui, x, from, { at, only: x.again ? ['so'] : BOTH })}${cornersView(x)}`);
  return html`<section class="card belief"><h2>${cornerName(x)}</h2>${pairView(x, { team })}${source}${x.hand && corner === 'edge' ? html`<p class="mut">${BY_HAND}</p>` : ''}
    ${corner === 'edge' ? html`${x.again ? html`<h3>Ask around again</h3><p>It is a while ago that you did. Do others see it by now?</p>${checksView(ui, x, from, { only: ['others'] })}` : ''}<p>${CORNERS.edge.next}</p>${following(ui, x, from)}`
    : html`<p>${CORNERS[corner].next}</p>${row(button('ask', 'Write down something else', { id: 'belief', pic: 'edit' }))}`}${known}</section>`;
}

/* The question for a business that was made before anybody asked it. In a new one Claude asks it in the talk about the plan,
   and an idea can bring an answer too. */
function askCard(h, ui) {
  const app = appState(h);
  /* One question at a time: what the owner can miss comes first. */
  if (app.edgeLater || (!h.tries.room() && !app.missLater) || !h.edge.asks()) return '';
  return html`<section class="card belief"><h2>What do others get wrong?</h2><p>${ASK} ${IF_SO}</p><div class="write">${beliefFields(mine, null, { short: true })}</div>
    ${row(button('edge-save', 'Save it', { kind: 'primary', pic: 'check' }), button('edge-later', 'Not now', { kind: 'link' }))}${helpful(ui)}<p class="small mut">It stays a guess until people show who is right. Until you fill this in, everything goes on as it did.</p></section>`;
}

/** What others don't see, as a part of the plan: what is known about it, and in the agreed plan the way to change it. p is
    what planView gives. */
export function beliefPart(h, ui, p) {
  const x = p.belief, agreed = !!p.agreedAt, now = agreed ? edgeNow(h) : null, id = 'belief';
  if (agreed && ui.asking === id) return beliefForm(ui, x);
  if (!x) return !agreed ? '' : html`${now ? html`<p>The plan doesn’t say it. The idea ${quoted(h.made.get(now.from).title)} does:</p>${pairView(now, { team: !h.edge.own(now.from) })}<p>${cornerPill(now)}</p>`
    : html`<p>The plan doesn’t say it yet. ${ASK}</p>`}${h.stopped() ? '' : row(button('ask', 'Fill it in', { id, pic: 'edit' }))}`;
  return html`${pairView(x)}${facts(x)}${!agreed ? '' : html`<p>${cornerPill(x)}</p>${x.corner ? '' : html`<p class="mut">What there is to find out stands under Today.</p>`}
    ${h.stopped() ? '' : row(button('ask', 'Change it', { id, pic: 'edit' }), button('edge-out', 'Take it out', { kind: 'link' }))}`}`;
}
/** Whether that part has anything to show. */
export const hasBeliefPart = p => !!p.belief || !!p.agreedAt;

/* ---------- on an idea ---------- */

/** What an idea says that others don't see. x: the belief as sheetView gives it. team: whether the owner didn't write it. all:
    also why, who feels it already, what shows who is right, and how it stands. short: in words only, where several ideas
    stand next to each other. '' for an idea from before anybody asked. */
export function ideaBelief(x, { team = true, all = false, short = false } = {}) {
  if (x === undefined) return '';
  if (!x) return html`<p class="small mut">Others see this too, so everybody can make this change.</p>`;
  if (short) return html`<p>${againstText(x)}</p>`;
  return html`${pairView(x, { team })}${all ? html`${facts(x, !team)}${'corner' in x ? html`<p>${cornerPill(x)}</p>` : ''}` : ''}`;
}

/** With a test: who is right, and when it says so. s: what testView gives; null for a test about something else. */
export const testSees = s => (s ? html`<h3>${s.ended ? 'Who is right' : 'It shows who is right'}</h3>${pairView(s, { team: s.team })}<p>${s.ended ? s.result : s.rule}</p>` : '');

/** With the first test of an idea: what it shows besides whether it helps. m: what madeView gives. found: what the numbers say
    before they count. The question whether most people think that stands here only when no other card asks it. */
export function testShows(h, ui, m, found = null) {
  const x = m.sheet.belief, now = h.edge.now(), team = !h.edge.own(m.id);
  if (!x) return '';
  if (found) return pairView({ ...x, so: { is: found.held ? 'yes' : 'no' }, hand: found.held }, { team });
  return html`<h3>Your test shows who is right</h3>${pairView(x, { team })}<p>When it holds, most people are wrong about this. When it doesn’t, they were right, and it cost you nothing to find out.</p>
    ${now && sameBelief(now, x) ? '' : checksView(ui, x, m.id, { only: ['others'] })}`;
}
