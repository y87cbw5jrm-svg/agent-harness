/* What people need, on the page (src/needs.js). On one side stands what they want to get done, what bothers them about
   it and what they hope for, and on the other what the business gives for it. A red line joins the two where they meet.
   A dashed side is still a guess, or isn't there yet. The owner fills in here what these people said and what they saw. */
import { low } from '../src/leverage.js';
import { MAX_FOUND, NEED, NEED_KNOWN, SURE, TALK, answerText, askFirst, hasNeed, needRows, sideIn, sideName, sureOf } from '../src/needs.js';
import { standingOf } from '../src/beachhead.js';
import { area, askForm, button, fold, html, line, list, pill, row, taps, tickbox } from './html.js';
import { bare, cap } from './words.js';

const KINDS = ['pains', 'gains'];
const quoted = text => `“${bare(text)}”`;
const isnt = x => x.known === 'wrong';
const good = known => (['heard', 'seen'].includes(known) ? 'good' : '');

/** What counts most in a need. A side nobody wrote down has its place too, because then somebody has to ask. */
const mostOf = rows => Object.keys(NEED).map(kind => rows.find(x => x.kind === kind && !isnt(x)) || { side: sideName({ kind }), kind, name: NEED[kind].most, what: '', known: 'guess' });
/** What people said about it, or what the owner saw, and what the team thought first. */
const told = x => html`${x.said ? html`<p class="small">${quoted(x.said)}</p>` : ''}${x.was ? html`<p class="small mut">The team thought: ${low(x.was.what)}.</p>` : ''}`;

/** The two sides of a need with the line between them. more: what stands under a side. sure: say of each side how
    anybody knows it. */
const sides = (rows, { sure = true, more = () => '' } = {}) => html`<ul class="fit">${rows.map(x => html`<li class="${x.kind === 'job' || !x.what ? '' : x.answer ? 'pair met' : 'pair'}"><div class="theirs ${x.what && x.known !== 'guess' ? 'known' : ''}"><p class="small mut">${x.name}</p>${x.what ? html`<p><b>${cap(x.what)}</b></p>${told(x)}${sure ? pill(NEED_KNOWN[x.known], good(x.known)) : ''}` : html`<p>Nobody knows yet.</p>`}${more(x)}</div>
    ${x.kind === 'job' || !x.what ? '' : html`<div class="ours"><p class="small mut">${NEED[x.kind].gives}</p><p>${x.answer ? cap(x.answer) : 'Nothing yet. It has to come from what the team makes next.'}</p></div>`}</li>`)}</ul>`;

/** What else bothers them, what else they hope for, and what turned out not to be so. */
const others = (rows, { sure = true, more = () => '' } = {}) => [...KINDS.map(k => [NEED[k].too, rows.filter(x => x.kind === k && !isnt(x))]), ['What isn’t so', rows.filter(isnt)]].filter(([, xs]) => xs.length)
  .map(([name, xs]) => html`<h4 class="also">${name}</h4><ul class="items">${xs.map(x => html`<li><b>${cap(x.what)}</b><span>${isnt(x) ? x.name : answerText(x)}.</span>${told(x)}${sure && !isnt(x) ? pill(NEED_KNOWN[x.known], good(x.known)) : ''}${more(x)}</li>`)}</ul>`);

/** What a group needs, to read. Nothing when nobody wrote it down. */
export function needView(now) {
  if (!hasNeed(now)) return '';
  const rows = needRows(now), top = mostOf(rows).filter(x => x.what), how = { sure: sureOf(now) !== 'guess' };
  return html`${sides(top, how)}${others(rows.filter(x => !top.includes(x)), how)}${how.sure ? '' : html`<p class="small mut">Nobody asked them yet, so this is what the team thinks.</p>`}`;
}

/* ---------- what the owner found out ---------- */

const ISNT = { pains: 'They don’t mind this', gains: 'They don’t hope for this' };
const LIKE = { job: 'Dinner on the table at six', pains: 'They are in the shop without a list, twice a week', gains: 'An hour with the children' };
const SAID = 'What did they say, or what did you see? In their own words, without names';

/** What the owner fills in about one side. x: the row, or a row without what for something nobody wrote down yet. */
function foundForm(m, n, x) {
  const f = k => `need-${m.id}-${n}-${x.side}-${k}`, fresh = !x.what, what = name => line(f('what'), name, '', LIKE[x.kind]);
  return askForm('found-need', `${m.id}:${n}:${x.side}`,
    fresh ? html`${what(`${NEED[x.kind].name}: what is it, the way they say it?`)}${taps(f('how'), 'How do you know it?', '', [['heard', 'They told me'], ['seen', 'I saw it myself'], ['guess', 'It is a guess']])}`
      : html`${taps(f('how'), 'What did you find out?', '', [['heard', 'They told me it is so'], ['seen', 'I saw it myself'], ['other', 'It is something else'], ...(ISNT[x.kind] ? [['wrong', ISNT[x.kind]]] : []), ...(x.known === 'guess' ? [] : [['guess', 'It is a guess after all']])])}<div class="instead">${what('What is it instead, the way they say it?')}</div>`,
    area(f('said'), SAID, '', { rows: 2 }), x.kind === 'job' || x.at === 0 || (fresh && x.only) ? '' : tickbox(f('first'), 'This matters most to them', false));
}

/** What was filled in there: { found } for made.needs, or { at, text }: the field to look at, and why. */
export function readFound(m, n, side, { field, ticked }) {
  const f = k => `need-${m.id}-${n}-${side}-${k}`, [how, text, said] = ['how', 'what', 'said'].map(k => field(f(k)));
  const { kind, at } = sideIn(side), { need } = standingOf(m)[n], fresh = kind === 'job' ? !need.job.what : at === null;
  if (fresh && !text) return { at: f('what'), text: 'Say what it is, the way they say it.' };
  if (!how) return { at: f('how'), text: fresh ? 'Choose how you know it.' : 'Choose what you found out.' };
  if (how === 'other' && !text) return { at: f('what'), text: 'Say what it is instead, the way they say it.' };
  if (!fresh && !said && ['heard', 'seen'].includes(how)) return { at: f('said'), text: how === 'heard' ? 'Write down what they said.' : 'Write down what you saw.' };
  /* Something else, in their words, is what they said. */
  return { found: { known: how === 'other' ? 'wrong' : how, ...(fresh || how === 'other' ? { text } : {}), said, first: ticked(f('first')) } };
}

/** The button that opens that form, or the form. */
function learn(ui, m, n, x) {
  const id = `need:${m.id}:${n}:${x.side}`, label = !x.what ? 'I know it now' : x.known === 'guess' ? 'I found out' : 'I know more now';
  return ui.asking === id ? foundForm(m, n, x) : button('ask', label, { id, kind: 'link', says: `${label}: ${x.what || low(x.name)}` });
}

/* ---------- to work with ---------- */

const STANDS = {
  none: 'Nobody wrote it down yet. Ask a few of them how it went the last time, and fill in what they say.',
  guess: 'So far this is what the team thinks. Ask a few of them how it went the last time, and fill in what they say.',
  some: 'You know a part of it from them. The rest is still a guess.',
  known: 'You know from them what counts most. Needs change, so keep asking.',
};
const MORE = { pains: 'Something else bothers them', gains: 'They hope for something else' };

/** What a group needs, for the owner to fill in: what counts most, the question to ask first, and the rest. g: the group
    as standingOf gives it. open: whether anything can be filled in now. */
function needSides(ui, m, g, open = true) {
  const rows = needRows(g.need), top = mostOf(rows), rest = rows.filter(x => !top.includes(x)), first = open ? askFirst(g.need) : null;
  const ask = x => (first && x.side === first.side ? html`${pill('Ask this first', 'you')}<p>${quoted(first.ask)}</p><p class="small mut">${first.dig}</p>` : ''), more = x => html`${ask(x)}${open ? learn(ui, m, g.n, x) : ''}`;
  /* Something new, next to what is there already. */
  const add = open ? KINDS.filter(k => rows.some(x => x.kind === k && !isnt(x)) && rows.filter(x => x.kind === k).length < MAX_FOUND).map(kind => ({ side: sideName({ kind }), kind, name: NEED[kind].too, what: '', known: 'guess' })) : [];
  const form = add.find(x => ui.asking === `need:${m.id}:${g.n}:${x.side}`);
  return html`${sides(top, { more })}
    ${!rest.length && !add.length ? '' : fold(ui, `else-${m.id}-${g.n}`, html`<span>${rest.length ? 'What else they need' : 'Did they say something else?'}</span>${rest.length ? pill(String(rest.length), '') : ''}`, html`${others(rest, { more })}
      ${form ? foundForm(m, g.n, form) : add.length ? row(add.map(x => button('ask', MORE[x.kind], { id: `need:${m.id}:${g.n}:${x.side}`, pic: 'plus' }))) : ''}`)}`;
}

/** The questions about how it goes now, and how to ask them. */
export const askNow = () => html`<ul class="points">${Object.values(NEED).map(x => html`<li>${quoted(x.ask)}</li>`)}</ul><p class="small mut">${TALK[0]} What they say tells the team what to make for them.</p>`;

/** The same for one of the groups the owner asks people in. */
export const needFold = (ui, m, g) => fold(ui, `needs-${m.id}-${g.n}`, html`<span>What do they need?</span>${pill(SURE[sureOf(g.need)], sureOf(g.need) === 'known' ? 'good' : '')}`, html`<p>${STANDS[sureOf(g.need)]}</p>${needSides(ui, m, g)}`);

/** On the Today tab: what the people in the beachhead need, next to what the business gives them. */
export function needCard(h, ui) {
  const x = h.made.beachNow();
  if (!x || x.won || h.documents.closed()) return '';
  const m = h.made.get(x.id), g = standingOf(m)[m.focus.n], last = h.made.latest(m.step);
  return html`<section class="card needs"><h2>What they need</h2><p>${STANDS[sureOf(g.need)]}</p>
    ${needSides(ui, m, g, !h.stopped() && (last.id === m.id || last.status === 'dropped'))}
    ${fold(ui, `talk-${m.id}`, 'How to ask them', html`${list([...Object.values(NEED).map(k => `“${k.ask}” ${k.dig}`), ...TALK])}<p>Does one of them want to get something else done, or mind something else? Then that is another group. Make this one smaller.</p>`)}
    <p class="small mut">What they need is theirs: you can only find it out. What you give is yours to choose. It works where the two meet.</p></section>`;
}
