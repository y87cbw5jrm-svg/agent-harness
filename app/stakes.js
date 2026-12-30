/* What can be lost with a decision, on the page (src/stakes.js and src/tries.js). Every card that asks for one shows the
   four things that say whether that is little or much. With much to lose, what happens when it goes wrong comes before
   anything it could bring. With little to lose, several versions stand side by side, the owner fills in what real people
   did with each, and a dot for every person shows it, pink for the ones who did it. And what the owner can still miss. */
import { OWNER } from '../src/harness.js';
import { and, plural, sentence } from '../src/util.js';
import { cash, hoursText } from '../src/stakes.js';
import { howTo, wonBy } from '../src/tries.js';
import { low } from '../src/leverage.js';
import { appState, copyOf } from './agents.js';
import { icon } from './art.js';
import { ideaBelief } from './edge.js';
import { area, askForm, button, fold, html, line, list, pill, raw, row } from './html.js';
import { change, costsNothing } from './map.js';
import { bare, cap, nameOf as countName, sheetParts, sheetView, stakesView, start, todoView, unitsOf } from './words.js';

const num = x => x.toLocaleString('en-US');
const quoted = text => (/^“[^“”]*”$/.test(text) ? text : `“${bare(text)}”`);

/* ---------- what can be lost ---------- */

const sees = text => `One of the team sees this: ${text}`;
/** The four answers, each with a sign that says whether it is small. mini: in a few words, where several stand together;
    told: the danger that the card has told already. */
export const fourOf = (s, { mini = false, told = '' } = {}) => html`<ul class="four ${mini ? 'mini' : ''}">${s.rows.map(r => html`<li class="${r.small ? '' : 'much'}">${raw(icon(r.small ? 'check' : 'risk'))}<span class="sr">${r.small ? 'Little to lose: ' : 'Much to lose: '}</span><div>${mini ? r.short
  : html`<span class="mut">${r.label}</span><b>${r.text}</b>${[...r.more, ...r.seen.map(x => (x === told ? 'One of the team doubts this.' : sees(x)))].map(x => html`<span>${x}</span>`)}`}</div></li>`)}</ul>`;

/** What can be lost with what this card is about. With much to lose it says first what happens when it goes wrong, and why
    nothing smaller would show the same. A danger that one of the team sees comes before what the proposal says itself. */
export const stakeBlock = s => (!s ? '' : s.high ? html`<div class="stake much"><h3>When it goes wrong</h3><p class="big">${s.danger || s.worst}</p>${s.danger ? html`<p>One of the team sees this. The proposal itself says: ${low(s.worst)}</p>` : ''}${fourOf(s, { told: s.danger })}${list(s.also)}${s.smaller ? html`<p><b>Why nothing smaller would show it:</b> ${low(s.smaller)}</p>` : ''}</div>`
  : html`<div class="stake"><h3>Little can be lost with this</h3>${fourOf(s, { mini: true })}</div>`);

/** The same for one proposal among others in a meeting. because: what made its stakes high. */
export const stakeLine = x => (x.stakes ? html`${fourOf(x.stakes, { mini: true })}${x.because.length ? html`<span class="small">${x.because.join(' ')}</span>` : ''}` : '');

/* ---------- what people did ---------- */

/* What came of it is what people did, what the owner measured, or what came in. */
const CAME = { count: 'What people did', measure: 'What you measured', money: 'What came in' };

/* The most dots for one version. With more people than that, a dot stands for more than one of them. */
const DOTS = 40;
const perDot = most => [1, 2, 5].flatMap((_, i, all) => [0, 1, 2, 3, 4].map(p => all[i] * 10 ** p)).sort((a, b) => a - b).find(n => most / n <= DOTS) || most;

/* Everybody who saw one, as dots: first the ones who did it. */
function crowd({ shown, did }, per) {
  const all = Math.ceil(shown / per), yes = did ? Math.min(all, Math.max(1, Math.round(did / per))) : 0;
  return html`<span class="crowd" aria-hidden="true">${Array.from({ length: all }, (_, i) => raw(i < yes ? '<i class="y"></i>' : '<i></i>'))}</span>`;
}

/** What people did with each version of one go. rows: [{ letter, name, now, old, shown, did, best, money }], old: the one
    that a test compares with; money: what came in and went out, in words; yard: what they did, like "said yes"; rest:
    what the others are called; most: the largest number of all that stands together, so that a dot means the same in each. */
export function went(rows, yard, rest = 'Only saw it', most = mostOf(rows)) {
  const per = perDot(most);
  return html`<ul class="went">${rows.map(r => html`<li class="${r.best ? 'best' : ''}">${mark(r)}<div><b>${r.name}</b>${r.shown ? crowd(r, per) : ''}${r.money ? html`<span class="small">${cap(sentence(r.money))}</span>` : ''}</div><span class="num">${r.shown ? html`<b>${num(r.did)}</b> of ${num(r.shown)}` : 'Nobody yet'}</span></li>`)}</ul>
    <p class="small mut key"><span><i class="y"></i>${cap(yard)}</span><span><i></i>${rest}</span>${per > 1 ? html`<span>A dot is ${num(per)} people</span>` : ''}</p>`;
}
const mostOf = rows => Math.max(1, ...rows.map(r => r.shown));
const mark = r => (r.now ? html`<span class="letter cur">Now</span>` : html`<span class="letter ${r.old ? '' : 'new'}">${r.letter}</span>`);

const NONE = { shown: 0, did: 0 };
/** One go of a try, as rows for that. of: what people did with one, when that is something else than in this go. */
const goRows = (h, t, go, of = id => (go.did || {})[id]) => [...(t.now ? ['now'] : []), ...go.ids].map(id => { const x = { ...NONE, ...of(id) }; return { ...x, letter: id, now: id === 'now', name: id === 'now' ? bare(t.now.title) : bare(h.tries.title(t, id)), best: go.best === id, money: h.tries.moneyText(x) }; });

/** Every go of what a meeting left to real people, a try or a quick test: [{ label, rows, yard, rest }]. */
function goesOf(h, round) {
  const t = h.tries.list().find(x => x.round === round), LABELS = ['The first time', 'Once more, with other people'];
  if (t) {
    /* With more versions than fit in one go, there are more first goes. */
    return t.how !== 'count' ? [] : t.goes.filter(g => Object.values(g.did || {}).some(x => x.shown)).map((g, i) => ({ label: g.again ? LABELS[1] : i ? 'The next ones' : LABELS[0], rows: goRows(h, t, g), yard: t.yard }));
  }
  const { decision } = h.meeting.get(round), e = decision && decision.work && decision.work.kind === 'experiment' ? h.experiments.get(decision.work.id) : null;
  return e ? goesOfTest(h, e) : [];
}
export function goesOfTest(h, e) {
  const all = (e.result && e.result.goes) || (e.quick && e.quick.first ? [{ rows: e.quick.first.rows, best: e.quick.leads }] : []), { metric } = e.objective;
  return all.map((g, i) => ({ label: i ? 'Once more, with other people' : 'The first time', yard: countName(h, metric.name), rest: `Other ${unitsOf(h, e)}`, rows: g.rows.map(r => ({ letter: r.version, old: r.version === e.variants[0].id, name: e.variants.find(v => v.id === r.version).name, shown: r.units, did: r.did, best: g.best === r.version })) }));
}
export const goesView = goes => goes.map(g => html`<h4>${g.label}</h4>${went(g.rows, g.yard, g.rest, mostOf(goes.flatMap(x => x.rows)))}`);
/** What came of a meeting that left it to real people: the dots, and what nobody was looking for. m: that meeting, as
    meetingView gives it. */
export function wentPart(h, m) {
  if (!m.tried) return '';
  const goes = goesOf(h, m.id), t = h.tries.list().find(x => x.round === m.id);
  if (!goes.length) return m.happened.length ? html`<h3>${CAME[t ? t.how : 'count']}</h3>${list(m.happened)}` : '';
  const saw = t ? h.tries.rows(t).flatMap(r => r.saw.map(x => `“${x}”, with ${quoted(r.title)}`)) : [];
  return html`<h3>What people did</h3>${goesView(goes)}${saw.length ? html`<h4>What nobody was looking for</h4>${list(saw)}` : ''}`;
}

/** After a meeting whose versions came to nothing, the owner can still want others. */
export function othersPart(h, ui, roundId) {
  const t = h.tries.list({ open: false }).find(x => x.round === roundId), id = t && `afresh:${t.id}`;
  if (!t || !h.tries.canAsk(t)) return '';
  return ui.asking === id ? askForm('afresh', t.id, area(`afresh-${t.id}`, 'What should be different?', '', { rows: 2 })) : row(button('ask', 'Ask for others', { id, pic: 'again' }));
}

/* ---------- versions side by side ---------- */

/* All of one go together: what they can cost in all, and the most careful answer to the rest. */
function together(h, t) {
  const all = t.go.ids.map(id => h.tries.version(t, id)), s = all.map(v => v.draft.stakes), much = all.find(v => (v.why || []).length) || all[0], sum = k => Math.round(s.reduce((n, x) => n + x[k], 0) * 100) / 100;
  return stakesView(h, { money: sum('money'), hours: sum('hours'), undo: s.every(x => x.undo) ? s[0].undo : '', whose: (s.find(x => x.whose !== 'us') || s[0]).whose, days: Math.max(...s.map(x => x.days)), worst: much.draft.stakes.worst }, all.flatMap(v => v.why || []));
}

const box = (id, label, value, mode = 'numeric') => html`<div>${line(id, label, value || '', '', mode)}</div>`;
const saves = f => `side-${f}`;
const nameOf = (h, t, id) => (id === 'now' ? 'what you use now' : quoted(h.tries.title(t, id)));

/* The text of one version, to read, and to copy as it goes to people. x: its title and parts; more: what else there is to say. */
const readIt = (ui, t, id, x, more = '') => fold(ui, `read-${t.id}-${id}`, 'Read it', html`<div class="read">${x.parts.map(p => html`${x.parts.length > 1 ? html`<h4>${p.name}</h4>` : ''}<p>${p.text}</p>`)}</div>${row(button('side-copy', 'Copy it', { id: t.id, n: id, pic: 'copy', says: `Copy ${id === 'now' ? 'what you use now' : quoted(x.title)}` }))}${more}`);
/* What can be lost with one version, in full. */
const costsMost = (h, v) => { const s = stakesView(h, v.draft.stakes, v.why); return html`${fourOf(s)}<p>When it goes wrong: ${low(s.worst)}</p>`; };

/* What people did with one version, or with what is in use now, to fill in. Every number is a total for this go. */
function counted(h, ui, t, id) {
  const x = (t.go.did || {})[id] || {}, f = k => saves(`${t.id}-${id}-${k}`), was = k => (x[k] ? x[k] : '');
  return html`<div class="duo">${box(f('shown'), 'Saw it', was('shown'))}${box(f('did'), cap(t.yard), x.shown ? String(x.did) : '')}</div>
    ${fold(ui, `more-${t.id}-${id}`, 'Money, time and what you noticed', html`<div class="duo">${box(f('in'), 'Money that came in', was('in'), 'decimal')}${box(f('cost'), 'What it cost', was('cost'), 'decimal')}${box(f('hours'), 'Hours it took you', was('hours'), 'decimal')}</div>
      ${area(f('saw'), 'Did anything happen that you weren’t looking for?', x.saw || '', { rows: 2, place: 'Two people asked for the shopping list only' })}`, { open: !!(x.in || x.cost || x.saw) })}`;
}

const role = (v, h, t) => html`<p class="role"><span class="letter new">${v.id}</span><span>${v.let ? 'You let this one in' : t.go.again ? (t.go.again === v.id ? 'Did best the first time' : 'Came second') : v.n > 1 ? `${cap(plural(v.n, 'agent'))} made this` : 'New'}</span></p>`;
const versionBox = (h, ui, t, id) => {
  const v = h.tries.version(t, id);
  return html`<section class="version" aria-label="${bare(v.draft.title)}">${role(v, h, t)}<h4>${v.draft.title}</h4><p>${start(v.draft.parts[0].text.replace(/\s+/g, ' '), 130)}</p>${readIt(ui, t, id, v.draft, html`<h4>What can be lost with it</h4>${costsMost(h, v)}`)}${counted(h, ui, t, id)}</section>`;
};
const nowBox = (h, ui, t) => html`<section class="version" aria-label="What you use now"><p class="role"><span class="letter cur">Now</span><span>What you use now</span></p><h4>${t.now.title}</h4>
  <p>Show this to about as many people. Without it nobody can tell whether a new one is better.</p>${readIt(ui, t, 'now', t.now)}${counted(h, ui, t, 'now')}</section>`;

/* An idea from the leverage map: the owner tries it once and measures one thing. */
function ideaBox(h, ui, t, id) {
  const v = h.tries.version(t, id), s = sheetView({ ...v.draft, status: 'trying' }, h.policy().currency), p = sheetParts(v.draft), x = (t.go.did || {})[id] || {}, f = k => saves(`${t.id}-${id}-${k}`), had = k => (x[k] == null ? '' : String(x[k]));
  return html`<section class="version wide" aria-label="${bare(v.draft.title)}">${role(v, h, t)}<h4>${v.draft.title}</h4>${change(s)}${ideaBelief(s.belief, { short: true })}<p>${p.test}</p>${costsNothing(s)}
    ${fold(ui, `read-${t.id}-${id}`, 'Whose permission it needs, and what can be lost', html`<p>${p.ask}</p>${costsMost(h, v)}`)}
    <h4>${s.measure}</h4><p>${s.rule}</p><div class="duo">${box(f('before'), 'Before the change', had('before'), 'decimal')}${box(f('after'), 'After the change', had('after'), 'decimal')}${box(f('minutes'), 'Minutes it took', had('minutes'))}</div>
    ${area(f('saw'), 'What did you notice? You can leave this empty.', x.saw || '', { rows: 2 })}</section>`;
}
/* Money that went out in small amounts, one for each idea. */
function spentBox(h, ui, t, id) {
  const v = h.tries.version(t, id), x = (t.go.did || {})[id], f = k => saves(`${t.id}-${id}-${k}`);
  return html`<section class="version" aria-label="${bare(h.tries.title(t, id))}">${role(v, h, t)}<h4>${h.tries.title(t, id)}</h4><p>${cash(v.draft.amount, h.policy().currency)} went out.</p>
    <div class="duo">${box(f('in'), 'Money that came in', x ? String(x.in) : '', 'decimal')}${box(f('hours'), 'Hours it took you', x && x.hours ? x.hours : '', 'decimal')}</div>${area(f('saw'), 'Did anything happen that you weren’t looking for?', (x && x.saw) || '', { rows: 2 })}</section>`;
}

/* The ones that were held back, because somebody in the team sees a danger or too much can be lost with them. */
const heldBack = (h, ui, t) => (!t.held.length ? '' : fold(ui, `held-${t.id}`, `${cap(plural(t.held.length, 'version'))} ${t.held.length > 1 ? 'are' : 'is'} held back`, html`<ul class="items">${t.held.map(v => { const s = stakesView(h, v.draft.stakes, v.why); return html`<li><b>${h.tries.title(t, v.id)}</b>${fourOf(s, { mini: true })}
    ${s.rows.flatMap(r => [...r.more, ...r.seen.map(sees)]).concat(s.also).map(x => html`<span>${x}</span>`)}${t.go.again ? '' : row(t.kind === 'spend' ? button('side-in', 'Spend it anyway', { id: t.id, n: v.id, says: `Spend money on ${quoted(h.tries.title(t, v.id))} anyway` }) : button('side-in', 'Show it to people anyway', { id: t.id, n: v.id, says: `Show ${quoted(h.tries.title(t, v.id))} to people anyway` }))}</li>`; })}</ul>
    <p class="small mut">When you let one in and it goes wrong, you carry that loss.</p>`));

/* What the owner can do instead of waiting for what people do. */
function instead(h, ui, t) {
  const many = t.go.ids.length > 1 || h.tries.waiting(t).length, each = (act, says) => row(...t.go.ids.map(id => button(act, bare(h.tries.title(t, id)), { id: t.id, n: id, says: `${says} ${quoted(h.tries.title(t, id))}` })));
  return fold(ui, `else-${t.id}`, t.kind === 'spend' ? 'Stop' : many ? 'Choose yourself, leave one out, or stop' : 'Choose yourself, or stop', html`${t.kind === 'spend' ? '' : html`<h4>Use one now</h4><p>Then you don’t wait for what people do. When it turns out wrong, that is your loss.</p>${each('side-use', 'Use')}`}
    ${many && t.go.ids.length > 1 ? html`<h4>Leave one out</h4><p>It isn’t shown to anybody any more.</p>${each('side-leave', 'Leave out')}` : ''}
    <h4>Stop</h4>${t.kind === 'spend' ? html`<p>Nothing more is decided on this money.</p>` : area(saves(`${t.id}-stop`), 'What should be different? Leave it empty, and the team goes on without these.', '', { rows: 2 })}${row(button('side-stop', 'Stop trying these', { id: t.id, pic: 'stop' }))}`);
}

/** Versions side by side: the owner shows them to real people and fills in what these did. What that decides is shown
    before it counts. */
export function sideCard(h, ui, x) {
  const v = todoView(h, x), t = h.tries.get(x.id), found = ui.asking === `side:${t.id}` && ui.found, s = t.kind === 'spend' ? null : together(h, t);
  if (found) return html`<section class="card you sides"><h2>${CAME[t.how]}</h2>${cameOut(h, t, found)}</section>`;
  const shape = { count: versionBox, measure: ideaBox, money: spentBox }[t.how], last = t.goes[t.goes.length - 1], waits = h.tries.waiting(t).length;
  return html`<section class="card you sides"><h2>${v.title}</h2><p>${v.text}</p>${t.go.again && last ? html`<h3>The first time</h3>${went(goRows(h, t, last), t.yard)}` : ''}
    ${s && !t.go.again ? stakeBlock(s) : ''}${t.go.over ? html`<p class="small">This is ${cash(t.go.over, h.policy().currency)} more than what is left of what you can miss.</p>` : ''}${t.how === 'count' ? list(howTo(t)) : ''}
    <div class="versions">${t.now ? nowBox(h, ui, t) : ''}${t.go.ids.map(id => shape(h, ui, t, id))}</div>
    ${waits ? html`<p class="small mut">${cap(plural(waits, 'more version'))} ${waits > 1 ? 'wait' : 'waits'} until these are done.</p>` : ''}
    ${row(button('side-done', t.how === 'count' ? (t.go.again ? 'See if it holds' : t.go.ids.length > 1 || t.now ? 'See which one wins' : 'See if it wins') : 'See what it says', { id: t.id, kind: 'primary', pic: 'on' }), button('side-save', 'Save what I have so far', { id: t.id }))}
    ${heldBack(h, ui, t)}${instead(h, ui, t)}</section>`;
}

const FIELDS = { count: ['shown', 'did', 'in', 'cost', 'hours'], measure: ['before', 'after', 'minutes'], money: ['in', 'hours'] };
/** What the owner filled in there: { rows } for tries.fill, or { at, text }: the field to look at, and why. done: these
    numbers have to decide, so nothing may be missing. */
export function readSide(h, t, { field, number }, done) {
  const rows = {};
  for (const id of [...(t.now && t.how === 'count' ? ['now'] : []), ...t.go.ids]) {
    const f = k => saves(`${t.id}-${id}-${k}`), name = nameOf(h, t, id), typed = Object.fromEntries(FIELDS[t.how].map(k => [k, field(f(k))])), saw = field(f('saw')), out = { saw };
    for (const [k, text] of Object.entries(typed)) {
      const whole = ['shown', 'did'].includes(k), n = text === '' ? null : number(text);
      if (n !== null && (Number.isNaN(n) || (whole && !Number.isInteger(n)) || (n < 0 && !['before', 'after'].includes(k)))) return { at: f(k), text: whole ? 'Fill in a whole number, like 10.' : 'Fill in a number, like 4 or 12.5.' };
      out[k] = n ?? (t.how === 'measure' ? null : 0);
    }
    if (t.how === 'measure') {
      const [a, b] = ['before', 'after'].map(k => out[k] === null);
      if (a !== b || (a && done)) return { at: f(a ? 'before' : 'after'), text: `Fill in what you measured ${a ? 'before' : 'after'} the change, for ${name}.` };
      if (a) continue;
    } else if (t.how === 'money') {
      if (done && typed.in === '') return { at: f('in'), text: `Fill in what came in for ${name}. Nothing is 0.` };
      if (typed.in === '' && !saw) continue;
    } else {
      if (!out.shown && (done || out.did)) return { at: f('shown'), text: id === 'now' ? 'Fill in how many people saw what you use now. Without that nobody can tell whether a new one is better.' : `Fill in how many people saw ${name}${t.go.ids.length > 1 ? ', or leave it out' : ''}.` };
      if (done && typed.did === '') return { at: f('did'), text: `Fill in how many people ${t.yard}, for ${name}. Nobody is 0.` };
      if (out.did > out.shown) return { at: f('did'), text: `More people did it than saw it, for ${name}.` };
      if (!out.shown && !out.in && !out.cost && !out.hours && !saw && !(t.go.did || {})[id]) continue;
    }
    rows[id] = out;
  }
  return Object.keys(rows).length ? { rows } : { at: saves(`${t.id}-${t.go.ids[0]}-${FIELDS[t.how][0]}`), text: 'Fill in what people did first.' };
}

/** What these numbers would decide, without deciding it: worked out in a copy of the business. */
export function wouldDecide(h, id, rows) {
  const copy = copyOf(h);
  copy.tries.fill(OWNER, id, rows, { done: true });
  return { rows, after: copy.tries.get(id) };
}

/* How the best one won with other people: what to say first, and what follows from it. x: the other one. */
const WON = {
  again: name => [`${name} did it again, with other people.`, 'So it wasn’t luck. The team works from it from now on.'],
  together: (name, x, yard, sum) => [`${name} did best over both times together.`, `${sum ? `This time it didn’t do better than ${x}, so part of the first time was luck.` : `${x} was ahead the first time, and part of that was luck.`} The team works from ${name} from now on.`],
  both: (name, x, yard) => [`${name} did it both times.`, `With ${x} nobody ${yard} this time, so that was luck. The team works from ${name} from now on.`],
};

/* What the numbers decide, before it counts. When none of them wins, the owner can say what should be different. */
function cameOut(h, t, { after }) {
  const go = after.goes[t.goes.length], best = go.best, name = best && quoted(h.tries.title(t, best)), over = after.state === 'done', next = !over && !after.go.again, stays = t.now || h.made.inUse().some(m => m.step === t.subject);
  const why = h.tries.whyText(go.why, { you: true });
  const [big, text] = t.how === 'measure' ? [best ? `${name} works.` : 'It didn’t do what was agreed beforehand.', best ? 'The team builds on it from here.' : '']
    : t.how === 'money' ? [best ? `${name} earned back more than it cost.` : 'They cost more than they brought in.', '']
    : !over && after.go.again ? [`${name} did best.`, `That can be luck, so it goes once more, to other people${t.now ? ' and next to what you use now' : after.go.ids.length > 1 ? `, next to ${quoted(h.tries.title(t, after.go.ids.find(x => x !== best)))}` : ''}. The others stop here.`]
    : best ? WON[wonBy(go)](name, quoted(h.tries.title(t, go.again === best ? go.ids.find(id => id !== best) || best : go.again)), t.yard, go.sum)
    : [go.why === 'luck' ? 'It was luck.' : go.ids.length > 1 ? 'None of them wins.' : 'It doesn’t win.', `${why}${why ? ' ' : ''}${next ? '' : t.now ? 'What you use now stays.' : ''}`];
  const none = !best && over && t.kind === 'make', sum = t.how === 'count' && best && over && wonBy(go) === 'together', earned = t.how === 'count' && Object.values(go.did).some(x => x.in > 0);
  const now = t.how === 'count' ? goRows(h, t, go) : [], all = sum ? goRows(h, after, go, id => h.tries.tally(after, id)) : [], most = mostOf([...now, ...all]);
  return html`<p class="big">${big}</p>${t.how === 'count' ? html`${went(now, t.yard, undefined, most)}${sum ? html`<h4>Both times together</h4>${went(all, t.yard, undefined, most)}` : ''}${earned ? html`<p class="small mut">Money came in, so what each one earned for everybody who saw it decides.</p>` : ''}` : html`<ul class="items">${go.ids.map(id => html`<li><b>${h.tries.title(t, id)}</b><span>${cap(sentence(h.tries.didText(t, go.did[id])))}</span>${t.how === 'measure' ? pill(go.did[id].held ? 'It holds' : 'Not enough', go.did[id].held ? 'good' : '') : ''}</li>`)}</ul>`}
    ${text ? html`<p>${text}</p>` : ''}${next ? html`<p>The next ones go to people now: ${and(after.go.ids.map(id => quoted(h.tries.title(t, id))))}.</p>` : ''}
    ${['few', 'nobody', 'close'].includes(go.why) ? html`<p>You can also go back, and show them to more people first.</p>` : ''}
    ${none ? area(saves(`${t.id}-note`), stays ? 'Do you want others? Then say what should be different.' : 'The team makes others now. What should be different? You can leave this empty.', '', { rows: 2 }) : ''}
    <p>Is this ${low(CAME[t.how])}? It can’t be changed after this.</p>${row(button('side-done', 'Yes, save it', { id: t.id, sure: 'yes', kind: 'primary', pic: 'check' }), button('never-mind', 'Change the numbers'))}`;
}

/** In the second go of a quick test people see only two versions: which ones, and what whoever built it has to change. */
export function onlyThese(h, x) {
  const v = todoView(h, x), e = h.experiments.get(x.id);
  return html`<section class="card you"><h2>${v.title}</h2><p>${v.text}</p>${goesView(goesOfTest(h, e))}<p>Whoever built it can do that. Give them the instructions.</p>
    ${row(button('split-done', 'Done', { id: x.id, kind: 'primary', pic: 'check' }), button('copy-split', 'Copy the instructions', { id: x.id, pic: 'copy' }))}</section>`;
}

/* ---------- what the owner can miss ---------- */

const missForm = (h, room, skip, quiet = false) => html`<div class="write"><div class="duo">${box('miss-money', `Money in all, in ${h.policy().currency}`, room ? String(room.total) : '', 'decimal')}${box('miss-hours', 'Your hours a week', String(room ? room.hours : 4), 'decimal')}</div></div>
  ${row(button('can-miss', 'Save it', { kind: quiet ? '' : 'primary', pic: 'check' }), skip)}`;

/** What is left of what the owner can miss, or the question what that is, for a business that was made before anybody asked.
    always: also while there is nothing to tell about it, on the tab with the plan. */
export function missCard(h, ui, { always = false } = {}) {
  const room = h.tries.room(), cur = h.policy().currency;
  if (h.stopped()) return '';
  if (!room) {
    if (!always && appState(h).missLater) return '';
    return html`<section class="card miss"><h2>What can you afford to lose?</h2><p>Say what you can miss on trying things out, also when every try fails. With little to lose, the team then lets real people decide. With much to lose, you do.</p>
      ${missForm(h, null, always ? '' : button('miss-later', 'Not now', { kind: 'link' }), !always)}<p class="small mut">Nothing is a fine answer too: 0. Until you fill this in, everything goes on as it did.</p></section>`;
  }
  if (ui.asking === 'miss') return html`<section class="card miss"><h2>What can you afford to lose?</h2><p>In all, for trying things out, also when every try fails. One try may cost at most a tenth of it.</p>${missForm(h, room, button('never-mind', 'Never mind'))}</section>`;
  if (!always && !room.lost && !room.open) return '';
  const { total, lost, open, left, most, hours } = room, part = x => `flex:${x}`;
  return html`<section class="card miss"><h2>What you can still miss</h2>${total ? html`<p class="gain"><b>${cash(left, cur)}</b><span>of the ${cash(total, cur)} for trying things out</span></p>
      <div class="split" aria-hidden="true">${lost ? html`<i class="goes" style="${part(lost)}"></i>` : ''}${open ? html`<i class="runs" style="${part(open)}"></i>` : ''}${left ? html`<i class="stays" style="${part(left)}"></i>` : ''}</div>
      <p>${[lost ? `${cash(lost, cur)} is gone` : 'Nothing is gone', open ? `what runs now can still cost ${cash(open, cur)}` : ''].filter(Boolean).join(', and ')}. One try may cost at most ${cash(most, cur)}.</p>`
    : html`<p>Trying things out may cost no money, so only what is free is tried. You decide on the rest.</p>`}<p class="small mut">You have ${hoursText(hours)} a week for it.</p>${row(button('ask', 'Change it', { id: 'miss' }))}</section>`;
}

/** What was filled in there: { money, hours }, or { at, text }. */
export function readMiss({ field, number }) {
  const [money, hours] = ['miss-money', 'miss-hours'].map(id => (field(id) === '' ? null : number(field(id))));
  if (money === null) return { at: 'miss-money', text: 'Fill in how much money you can miss in all. Nothing is 0.' };
  if (Number.isNaN(money) || money < 0) return { at: 'miss-money', text: 'Fill in an amount, like 200.' };
  if (!hours || Number.isNaN(hours) || hours < 0) return { at: 'miss-hours', text: 'Fill in how many hours a week you have for it, like 4.' };
  return { money, hours };
}
