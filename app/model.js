/* The business model on the page (src/model.js): what one customer pays and leaves, from how many of them it
   pays for itself, what has to be true for that, and the nine parts. The sums come from the harness, and an
   amount nobody knows stays open. Below that stand the form for an owner who fills in their own, and what the
   Today and the Plan tab show of the model the team works from. */
import { EVERY, low, savesOf } from '../src/leverage.js';
import {
  BLOCKS, EACH_EVERY, MAX_ROWS, MODEL, MODEL_GROUPS, MUSTS, QUESTIONS, SHAPES, STARTS, WHAT_IFS, amountText, firstGuess, firstText, leftText, needText, reallyText, standing, sumsOf, takes, withCount,
} from '../src/model.js';
import { and, plural } from '../src/util.js';
import { icon } from './art.js';
import { area, askForm, button, choice, fold, html, line, list, pill, raw, row, tile } from './html.js';
import { WORTH_BY, amount, bare, cap } from './words.js';

const KNOWN = { ...WORTH_BY, wrong: ['It isn’t true', 'bad'] };

/* ---------- the sums, as a picture ---------- */

const cell = (label, big, small, key = '') => html`<div><dt>${key ? html`<i class="${key}"></i>` : ''}${label}</dt><dd>${big ? html`<b>${big}</b> ` : ''}${small}</dd></div>`;

/** What one customer pays, what of that goes to what they cost, and what is left. */
export function oneOf(model, currency) {
  const s = sumsOf(model), say = x => amount(x, currency), often = s.again ? 'a month' : 'each time', head = html`<h4>One ${model.per}</h4>`;
  if (s.ahead) {
    return html`${head}<dl class="cut">${cell('Pays at the start', say(-s.first), 'more than it costs then')}${cell('Costs after that', say(-s.left), 'a month', 'goes')}${s.lasts ? cell('Has paid for', plural(s.lasts, 'month'), '', 'stays') : ''}</dl>`;
  }
  const loss = s.left !== null && s.left <= 0, or = x => (x === null ? ['', 'Nobody knows yet'] : [say(x), often]);
  const parts = s.left === null ? [] : loss ? [['goes', s.in], ['short', -s.left]] : [['goes', s.out], ['stays', s.left]];
  return html`${head}<dl class="cut">${cell('Pays', ...or(s.in))}${cell('Costs', ...or(s.out), 'goes')}${loss ? cell('Loses', ...or(-s.left), 'short') : cell('Leaves', ...or(s.left), 'stays')}</dl>
    ${parts.length ? html`<div class="split" aria-hidden="true">${parts.filter(([, x]) => x > 0).map(([key, x]) => html`<i class="${key}" style="flex:${x}"></i>`)}</div>` : ''}`;
}

/** How far the slider goes: well past the number from which it pays for itself, in round steps. */
export function sliderFor(need) {
  for (let ten = 1; ; ten *= 10) {
    const max = [50, 100, 200, 500].map(x => x * ten).find(x => x >= need * 3);
    if (max) { const step = Math.max(1, max / 100); return { max, step, value: Math.min(max, Math.ceil(Math.max(10, need * 2) / step) * step) }; }
  }
}

/** What is left with n customers, or n sales a month, in words. */
export function countOf(model, n, currency) {
  const { total, hour, back } = withCount(model, n), s = sumsOf(model), say = x => amount(x, currency);
  const who = s.again ? plural(n, 'paying customer') : `${plural(n, 'sale')} a month`;
  return {
    title: `With ${who}`, big: say(Math.abs(total)), text: total < 0 ? 'is missing every month' : total ? 'is left every month' : 'is left: it just pays for itself', tone: total < 0 ? 'bad' : total ? 'good' : '',
    more: [total > 0 && hour ? `That is ${say(hour)} for each hour of your time.` : '', total > 0 && back ? `The ${say(s.begin)} it costs to start is earned back in ${plural(back, 'month')}.` : ''].filter(Boolean).join(' '),
    says: `${who}: ${say(Math.abs(total))} ${total < 0 ? 'is missing' : 'is left'} every month`,
  };
}
export function countView(model, n, currency) {
  const x = countOf(model, n, currency);
  return html`<span>${x.title}</span><span class="gain"><b class="${x.tone}">${x.big}</b><span>${x.text}</span></span>${x.more ? html`<span class="small mut">${x.more}</span>` : ''}`;
}

/** From how many customers it pays for itself, on a slider that shows what is left with more or fewer. */
function manyOf(id, model, currency) {
  const s = sumsOf(model);
  if (!withCount(model, 1) || s.left <= 0) {
    return html`<h4>${s.need === Infinity ? 'It never pays for itself this way' : 'When does it pay for itself?'}</h4><p>${s.need === Infinity ? 'More customers make it worse. Change what they pay for, who pays, or what it costs.' : `${needText(model)}.`}</p>`;
  }
  const { max, step, value } = sliderFor(s.need), what = s.again ? 'paying customers' : 'sales a month';
  return html`<h4>It pays for itself ${low(needText(model))}</h4><label class="sr" for="many-${id}">How many ${what}</label>
    <input class="till" type="range" id="many-${id}" data-keep data-count="${id}" min="0" max="${max}" step="${step}" value="${value}" aria-valuetext="${countOf(model, value, currency).says}" style="--part:${s.need ? s.need / max : 0};--from:${s.need ? 1 : 0}">
    <p class="ends" aria-hidden="true"><span>0</span><span>${max.toLocaleString('en-US')} ${what}</span></p><p class="with" id="with-${id}">${countView(model, value, currency)}</p>`;
}

/** Where every amount comes from, and which ones nobody knows yet. at: the page an amount was read on, for
    something that was taken apart, where a source can also be no more than what a guess is based on. */
export function amountsOf(model, currency, at = () => '') {
  const sale = !sumsOf(model).again;
  const rows = (title, xs, none) => html`<h4>${title}</h4>${xs.length ? html`<ul class="items">${xs.map(x => html`<li><b>${cap(x.what)}</b>${x.amount === null ? pill('Nobody knows yet', 'bad') : html`<span>${cap(amountText(x, currency, { sale }))}</span>`}${x.source ? html`<span class="mut">${at(x) || (x.guess ? `A guess, based on: ${x.source}` : cap(x.source))}</span>` : ''}</li>`)}</ul>` : html`<p>${none}</p>`}`;
  return html`${rows(`What one ${model.per} pays`, model.income, 'Nobody has filled this in yet.')}${rows(`What one ${model.per} costs`, model.each, 'Nothing we know of.')}${rows('What it costs anyway', model.fixed, 'Nothing we know of.')}
    <p class="small mut">${model.hours === null ? '' : `It takes about ${plural(model.hours, 'hour')} of your time a week, which isn’t counted as a cost. `}Tax is only in it when it stands here.</p>`;
}

/** What their payments take of what the change is worth to them, next to the idea the team works from. */
function shareText(h, model, currency) {
  const idea = h.made.idea(), saves = idea && savesOf(idea), part = takes(model, saves);
  if (part === null) return null;
  const worth = `${amount(saves.worth, currency)} ${EVERY[saves.every]}`;
  return part >= 1 ? { tone: 'bad', text: `They pay as much as the change is worth to them, or more: that is ${worth}. Then why would they?` }
    : { tone: '', text: `They pay about ${Math.max(1, Math.round(part * 100))}% of what the change is worth to them, which is ${worth}.` };
}

/* ---------- the model ---------- */

/** What has to be true, with how anyone knows. While the team works with the model, the owner says here what
    they found out. */
function mustsOf(h, ui, m) {
  const xs = standing(m.business), first = firstGuess(m.business), open = ['waiting', 'in_use'].includes(m.status);
  if (!xs.length) return '';
  return html`<section><h3>What has to be true</h3><p>It only works if this holds. Ask real people or look at the numbers, before you count on it.</p><ul class="items">${xs.map(x => {
    const id = `must:${m.id}:${x.n}`, f = k => `must-${m.id}-${x.n}-${k}`, [label, tone] = KNOWN[x.known];
    return html`<li><b>${cap(bare(x.text))}</b>${pill(label, tone)}${open && first && x.n === first.n ? html` ${pill('Find this out first', 'you')}` : ''}${x.known === 'guess' ? (x.find ? html`<span>${x.find}</span>` : '') : html`<span>${cap(x.source)}</span>`}
      ${!open ? '' : ui.asking !== id ? button('ask', x.known === 'guess' ? 'I found out' : 'I know more now', { id, kind: 'link', says: `${x.known === 'guess' ? 'I found out' : 'I know more now'}: ${x.text}` })
        : foundForm(`${m.id}:${x.n}`, f)}</li>`;
  })}</ul></section>`;
}
const foundForm = (id, f) => askForm('found-must', id, choice(f('how'), 'What did you find out?', '', [['', 'Choose'], ['heard', 'They told me it is so'], ['seen', 'The numbers show it'], ['wrong', 'It isn’t true']]),
  area(f('source'), 'Who said it, or which numbers show it?', '', { rows: 2, place: 'Four of the five people I asked' }));

export const GROUP_PIC = { people: 'customers', work: 'build', money: 'money' };
/** The nine parts, in their three groups. */
const partsOf = parts => Object.entries(MODEL_GROUPS).map(([group, name]) => html`<section><h3 class="with-pic">${raw(icon(GROUP_PIC[group]))}${name}</h3>${BLOCKS.map((b, i) => [b, parts.find(p => p.name === b.name) || parts[i]]).filter(([b, p]) => b.group === group && p)
  .map(([, p]) => html`<div><h4>${p.name}</h4><p>${p.text}</p></div>`)}</section>`);

/** The other models of the team's last meeting on it: the owner may like one of those better. */
function others(h, ui, m, currency) {
  const xs = ['waiting', 'in_use'].includes(m.status) ? h.made.others(MODEL).filter(d => d.draft.model) : [];
  if (!xs.length) return '';
  return fold(ui, `others-${m.id}`, xs.length === 1 ? 'The other model they drafted' : `The other ${xs.length} models they drafted`, html`<p>Every agent started from another place.</p><ul class="items">${xs.map(({ id, draft: d }) => html`<li><b>${d.title}</b><span>${startText(d.model)}</span><span>Left of what one ${d.model.per} pays: ${low(leftText(d.model, currency))}. It pays for itself: ${low(needText(d.model))}.</span>
    ${d.model.must.length ? html`<span class="mut">It rests on this: ${and(d.model.must.slice(0, 2).map(x => `“${bare(x.text)}”`))}.</span>` : ''}${button('use-draft', 'Use this one instead', { id, kind: 'link', says: `Use “${d.title}” instead` })}</li>`)}</ul>`);
}
const startText = ({ start, shape }) => [start ? `It starts from ${low(STARTS[start].name)}.` : '', shape ? `${SHAPES[shape].name}.` : ''].filter(Boolean).join(' ');

/** The model the team drafted or works from, or one of the owner's own. m is what madeView gives. */
export function modelView(h, ui, m) {
  const { model } = m.business, currency = h.policy().currency, shape = SHAPES[model.shape];
  const share = shareText(h, model, currency), first = firstText(model, currency), real = m.status === 'in_use' ? reallyText(model, h.data.payers(), currency) : '';
  return html`<div class="sheet model"><div class="paper"><h3>${m.title}</h3>${shape ? html`<p class="by-way">${tile(MODEL)}<span><b>${shape.name}</b><span>${shape.what}</span></span></p>` : ''}
      <div class="sums">${oneOf(model, currency)}${first ? html`<p class="small">${first}.</p>` : ''}${share ? html`<p class="small ${share.tone}">${share.text}</p>` : ''}${real ? html`<p class="real">${pill('Real people', 'live')} ${real}</p>` : ''}
        ${manyOf(m.id, model, currency)}${fold(ui, `amounts-${m.id}`, 'Where the amounts come from', amountsOf(model, currency))}</div>
      ${mustsOf(h, ui, m)}${partsOf(m.parts)}</div>
    ${others(h, ui, m, currency)}${fold(ui, `judge-${m.id}`, 'Questions to judge it by', list([...(shape ? [shape.watch] : []), ...QUESTIONS]))}</div>`;
}

/** Questions that get a model away from how everyone does it, to put in what the owner asks for. */
export const whatIfs = (ui, id) => fold(ui, `if-${id}`, 'Need an idea? Look at it another way', html`<p>Tap a question to put it in.</p><div class="answers">${WHAT_IFS.map((text, n) => button('what-if', text, { id, n, pic: 'plus' }))}</div>`);

/* ---------- a model the owner fills in ---------- */

const OFTEN = Object.entries(EVERY).map(([id, text]) => [id, cap(text)]), OFTEN_EACH = Object.entries(EACH_EVERY).map(([id, text]) => [id, id === 'share' ? '% of price' : cap(text)]);
const ROWS = [
  ['income', 'What one of them pays', 'Everything one customer pays for, and how often.', OFTEN],
  ['each', 'What one of them costs', 'What it costs because this one customer is there, like the fee on a payment.', OFTEN_EACH],
  ['fixed', 'What it costs anyway', 'What it costs also when nobody comes, like a place for the website.', OFTEN],
];

/** How it earns, and the amounts in it. f gives a field its id. */
export const earnFields = (f, m, currency) => html`${choice(f('shape'), 'How does it earn?', m.shape || '', [['', 'I don’t know yet'], ...Object.entries(SHAPES).map(([id, s]) => [id, s.name])])}
    ${ROWS.map(([key, title, about, often]) => { const xs = m[key] || []; return html`<fieldset><legend>${title}</legend><p class="small mut">${about} Leave an amount empty while nobody knows it.</p>
      ${Array.from({ length: Math.min(MAX_ROWS, Math.max(2, xs.length + 1)) }, (_, i) => { const x = xs[i] || {}; return html`<div class="cost"><div>${line(f(`${key}-${i}-what`), 'For', x.what)}</div><div>${line(f(`${key}-${i}-amount`), key === 'each' ? `Amount, ${currency} or %` : `Amount, ${currency}`, x.amount, '', 'decimal')}</div><div>${choice(f(`${key}-${i}-every`), 'How often', x.every || 'month', often)}</div></div>`; })}</fieldset>`; })}`;
/** What has to be true, a line for each thing, with how to find it out. */
export const mustFields = (f, must = [], { title = 'What has to be true', max = MUSTS.max } = {}) => html`<fieldset><legend>${title}</legend><p class="small mut">Only what would sink it, with the most important first.</p>
      ${Array.from({ length: Math.min(max, Math.max(2, must.length + 1)) }, (_, i) => { const x = must[i] || {}; return html`<div class="must">${line(f(`must-${i}-text`), `${i + 1}. It only works if`, x.text)}${line(f(`must-${i}-find`), 'How can you find that out this week?', x.find)}</div>`; })}</fieldset>`;

/** The sums and what has to be true, beside the text of the nine parts. was: the model to start from. */
export function modelFields(step, was, currency) {
  const f = k => `w-${step}-${k}`, m = was || {};
  return html`<div class="pairs"><div>${line(f('per'), 'Who pays? One of them', m.per, 'household')}</div><div>${line(f('hours'), 'Hours of your time in a week', m.hours, '', 'decimal')}</div></div>
    ${earnFields(f, m, currency)}
    ${mustFields(f, m.must)}`;
}

/** What is filled in there. An amount that stayed the same keeps where it came from. */
export function readEarn(step, was, { field, number }) {
  const f = k => `w-${step}-${k}`;
  const rows = key => {
    const out = [];
    for (let i = 0; field(f(`${key}-${i}-every`)); i++) {
      const sum = field(f(`${key}-${i}-amount`)), x = { what: field(f(`${key}-${i}-what`)), amount: sum ? number(sum) : null, every: field(f(`${key}-${i}-every`)) };
      const { source = '', guess } = was[key].find(y => y.what === x.what && y.amount === x.amount && y.every === x.every) || {};
      if (x.what || x.amount !== null) out.push({ ...x, source, ...(guess ? { guess } : {}) });
    }
    return out;
  };
  return { shape: field(f('shape')), per: field(f('per')), income: rows('income'), each: rows('each'), fixed: rows('fixed') };
}
export function readMusts(step, was, { field }) {
  const must = [];
  for (let i = 0; i < MUSTS.max; i++) {
    const text = field(`w-${step}-must-${i}-text`), find = field(`w-${step}-must-${i}-find`);
    if (text || find) must.push({ text, find, part: (was.find(y => y.text === text) || {}).part || '' });
  }
  return must;
}

/** What the owner filled in, as a model. What stayed the same keeps where it came from. field reads one, number
    what is typed as one. */
export function readModel(step, was, how) {
  const hours = how.field(`w-${step}-hours`), m = { start: '', income: [], each: [], fixed: [], must: [], ...was };
  return { start: m.start, ...readEarn(step, m, how), hours: hours ? how.number(hours) : null, must: readMusts(step, m.must, how) };
}

/** The field that goes with what the harness refuses about it. */
export function modelField(step, refusal, field) {
  const f = k => `w-${step}-${k}`, named = (/“([^”]+)”/.exec(refusal) || [])[1];
  if (/^hours /.test(refusal)) return f('hours');
  if (/^Say what has to be true/.test(refusal)) return f(`must-${[0, 1, 2, 3, 4].find(i => field(f(`must-${i}-find`)) && !field(f(`must-${i}-text`))) || 0}-text`);
  for (const [key] of ROWS) {
    for (let i = 0; i < MAX_ROWS; i++) {
      const what = field(f(`${key}-${i}-what`)), sum = field(f(`${key}-${i}-amount`));
      if (named ? what.startsWith(named) : sum && !what) return f(`${key}-${i}-${named ? 'amount' : 'what'}`);
    }
  }
  return f('per');
}

/* ---------- elsewhere on the page ---------- */

/** On the Today tab: what the business still rests on, to find out before more is built on it. */
export function restsCard(h, ui) {
  const m = h.made.model(), x = m && !h.stopped() ? firstGuess(m) : null;
  if (!x) return '';
  const id = `must:${m.id}:${x.n}`, more = standing(m).filter(y => y.known === 'guess').length - 1;
  return html`<section class="card"><h2>Find this out first</h2><p class="big">${cap(bare(x.text))}</p><p>The business model rests on it, and nobody knows yet whether it is true.${x.find ? ` ${x.find}` : ''}</p>
    ${ui.asking === id ? foundForm(`${m.id}:${x.n}`, k => `must-${m.id}-${x.n}-${k}`) : row(button('ask', 'I found out', { id, says: `I found out: ${x.text}` }), button('see', more ? `See ${plural(more, 'other guess', 'other guesses')} too` : 'See the business model', { tab: 'team', id: m.id, kind: 'link' }))}</section>`;
}

/** Beside the plan: the model the team works from, or what one is for someone who has none. */
export function besidePlan(h) {
  const m = h.made.model(), currency = h.policy().currency, last = h.made.latest(MODEL);
  const about = 'How the business makes something people need, gets it to them, and has something left of what they pay.';
  if (m) {
    const guesses = standing(m).filter(x => x.known === 'guess').length;
    return html`<section class="card"><h2>The business model</h2><p class="big">${m.title}</p><ul class="items"><li><b>Left of what one ${m.model.per} pays</b><span>${leftText(m.model, currency)}.</span></li>${sumsOf(m.model).need === null && sumsOf(m.model).open.length ? '' : html`<li><b>It pays for itself</b><span>${needText(m.model)}.</span></li>`}
      ${guesses ? html`<li><b>Still a guess</b><span>${plural(guesses, 'thing')} that ${guesses === 1 ? 'has' : 'have'} to be true.</span></li>` : ''}</ul>${row(button('see', 'Read it', { tab: 'team', id: m.id }))}</section>`;
  }
  if (h.workflow.has(MODEL)) {
    return html`<section class="card"><h2>The business model</h2><p>${about}</p>${last && last.status === 'waiting' ? row(button('see', 'Decide on it', { tab: 'today', kind: 'primary' })) : html`<p>The team makes it when that step comes.</p>`}</section>`;
  }
  return h.stopped() ? '' : html`<section class="card"><h2>A business model</h2><p>${about} The agents each draft another one, with the sums, and you choose. It is a step you can plug in.</p>${row(button('add-model', 'Plug it in', { pic: 'plus' }))}</section>`;
}
