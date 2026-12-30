/* The leverage map on the page (src/leverage.js). Someone without an idea finds one here that starts at no
   cost: they see what does the work already, for free, tap the changes they would love to get good at, and
   Claude looks for ideas with them. Every change says what it gives people back, because its value is the
   opportunity cost it saves. Below that, the sheet of an idea: from the first proposal, through the test the
   owner does once, to what came of it. The test costs nothing, and what an idea may cost later always stands
   apart from it.

   The lines of the map run from what is there already, through one of three ways to use it, to the change it
   makes. They light up for what is picked. */
import { DEFAULT_POLICY } from '../src/harness.js';
import { SEARCH, WAYS, SOURCES, CHANGES, PROCESSES, PAID, PARTS, EXAMPLE, VALUE, EVERY, low } from '../src/leverage.js';
import { plural } from '../src/util.js';
import { icon } from './art.js';
import { beliefField, beliefFields, ideaBelief, pairView, readBelief } from './edge.js';
import { html, raw, button, tile, row, fold, line, area, choice, tickbox, pill } from './html.js';
import { amount, cap, dayText, localDay, sheetView, sheetParts } from './words.js';

/** What is open and what was found: picks are the changes someone tapped, words what they noticed themselves, wrong what
    most people have wrong about it, ideas what Claude found, the newest first, and fresh how many of those came last. */
export const newMap = (was = {}) => ({ open: false, view: 'map', picks: [], words: '', wrong: '', ideas: [], fresh: 0, ...was, busy: null, problem: '' });

const inWay = (list, way) => list.filter(x => x.way === way);
/* Before there is a business there is no currency but the usual one. */
const CURRENCY = DEFAULT_POLICY.currency;
const FREE = amount(0, CURRENCY);

/* ---------- the map ---------- */

/** The lines at one side of a way: a row for each line, lit or not, and the way in the middle. */
function wires(side, rows) {
  const lines = rows.map((lit, i) => {
    const y = Math.round(((i + 0.5) / rows.length) * 1000) / 10;
    return { lit, d: side === 'in' ? `M0 ${y}C55 ${y} 45 50 100 50` : `M0 50C55 50 45 ${y} 100 ${y}` };
  }).sort((a, b) => a.lit - b.lit);
  return raw(`<svg class="wires ${side}" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines.map(l => `<path${l.lit ? ' class="lit"' : ''} d="${l.d}"/>`).join('')}</svg>`);
}

/** What people get back, for the best other thing they would do with it. */
const gives = (back, use) => html`<span class="gives"><b>${back}</b>${use ? html`<span class="sr">. The best other use: </span>${raw(icon('on'))}<span>${use}</span>` : ''}</span>`;

const becomes = x => html`<span class="becomes"><span>${x.before}</span><span class="sr"> becomes </span>${raw(icon('on'))}<b>${x.after}</b></span>`;

/** One way to use what is there: what does the work, the way in the middle, and the changes to tap, each with
    what it gives back. Of a change that is picked, its value and its first test show right below. */
function wayView(way, picks) {
  const w = WAYS[way], sources = inWay(SOURCES, way), changes = inWay(CHANGES, way);
  const on = c => picks.includes(c.id), chosen = changes.filter(on);
  const used = s => chosen.some(c => c.uses.includes(s.id));
  return html`<section class="way ${way}" aria-labelledby="way-${way}">
    <div class="hub">${raw(icon(way))}<h3 id="way-${way}">${w.name}</h3><p>${w.line}</p></div>
    <ul class="sources" aria-label="What is there already">${sources.map(s => html`<li class="${used(s) ? 'lit' : ''}"><div><b>${s.name}</b><span>${s.gives}</span>${used(s) ? html`<span class="sr">Does the work for what you picked.</span>` : ''}</div></li>`)}</ul>
    ${wires('in', sources.map(used))}${wires('out', changes.map(on))}
    <ul class="changes" aria-label="Changes to get good at">${changes.map((c, i) => html`<li class="${on(c) ? 'lit' : ''}" style="order:${2 * i + 2}"><button type="button" id="b-pick-${c.id}" data-act="pick" data-id="${c.id}" aria-pressed="${String(on(c))}">${becomes(c)}<span class="who">${c.who}</span><span class="who">Gives back: ${low(c.gives)}</span>${raw(icon(on(c) ? 'check' : 'plus'))}</button></li>`)}</ul>
    ${chosen.length ? html`<div class="firsts">${chosen.map(c => html`<article class="card" style="order:${2 * changes.indexOf(c) + 3}"><h4>${c.name}</h4><dl><div><dt>${VALUE.name}</dt><dd>${gives(c.gives, c.use)}</dd></div><div><dt>A first test, for ${FREE}</dt><dd>${c.test}</dd></div><div><dt>What you measure</dt><dd>${c.measure}</dd></div>
      ${c.business ? html`<div><dt>What it could become</dt><dd>${c.business}</dd></div>` : ''}</dl></article>`)}</div>` : ''}</section>`;
}

/** The crane with ten coils to move, and the same work in a better order: eight moves. What that is worth
    depends on what the crane can do with the hours it gets back. */
const example = html`<section class="card crane"><h3>${EXAMPLE.title}</h3>
  <div class="moves" role="img" aria-label="Ten moves in the old order, eight in a better one">${[['The old order', 10], ['A better order', 8]].map(([name, n]) => html`<p><span>${name}</span><span class="coils">${Array.from({ length: 10 }, (_, i) => html`<i class="${i < n ? '' : 'gone'}"></i>`)}</span><b>${n} moves</b></p>`)}</div>
  <p>${EXAMPLE.text}</p><h4>${EXAMPLE.why}</h4>${pairView({ most: EXAMPLE.most, instead: EXAMPLE.instead, others: { is: 'yes' }, so: { is: 'yes' } }, { team: true })}<h4>${EXAMPLE.ask}</h4><p>${EXAMPLE.value}</p>
  <dl class="cases">${EXAMPLE.cases.map(c => html`<div><dt>${c.when}</dt><dd><b>${amount(c.worth, CURRENCY)}${c.worth ? ' a week' : ''}</b><span>${c.what}</span></dd></div>`)}</dl></section>`;

const counting = ui => fold(ui, 'map-value', `How to count the ${low(VALUE.name)}`, html`<p>${VALUE.what}</p><ul class="items">${VALUE.rules.map(([rule, why]) => html`<li><b>${rule}</b><span>${why}</span></li>`)}</ul>`, { open: true, cls: 'card' });

const elsewhere = ui => fold(ui, 'map-elsewhere', 'Where else could the same skill help?', html`<p>The same change is needed in other lines of work too. Use public examples, or records you may look at.</p>
  <div class="cols">${Object.entries(WAYS).map(([way, w]) => html`<div><h4>${w.name}</h4><ul class="items">${inWay(PROCESSES, way).map(p => html`<li><b>${p.name}</b><span>${p.before} → ${low(p.after)}</span><span class="mut">${p.ask}</span></li>`)}</ul></div>`)}</div>`, { cls: 'card' });

const paid = ui => fold(ui, 'map-paid', 'What still costs something', html`<p>Your first test needs none of this. It may help later, once you know that people want the change.</p>
  <ul class="items">${PAID.map(p => html`<li><b>${p.what}</b><span>${p.lets}</span><span class="mut">It costs: ${low(p.costs)}</span></li>`)}</ul>`, { cls: 'card' });

function mapPage(ui) {
  const m = ui.map;
  return html`<div class="wrap map">
    <div class="search"><h2>${SEARCH}</h2>${nil(html`is what your first test costs. You use what is there already. Your own time still counts, and what may cost money later always stands apart.`)}</div>
    <p class="big">Tap the changes you would love to get good at, and see what does the work already, for free, and what people get back.</p>
    ${Object.keys(WAYS).map(way => wayView(way, m.picks))}
    <section class="card">${area('map-words', 'What do you notice yourself?', m.words, { rows: 2, place: 'The bakery in my street throws away bread every evening.' })}
      <p class="small mut">Something at work, at home or around you that is wasted, done twice, or decided without knowing enough. You can leave this empty.</p>
      ${area('map-wrong', 'What do most people have wrong about it?', m.wrong, { rows: 2, place: 'Everybody wants fresh bread. My neighbours don’t mind.' })}
      <p class="small mut">When you are right about that and most people aren’t, you have an edge: you can make a change that nobody else makes. You can leave this empty too.</p></section>
    <div class="two">${example}<div class="side">${counting(ui)}${elsewhere(ui)}${paid(ui)}</div></div></div>`;
}

/* ---------- the ideas Claude found ---------- */

const nil = body => html`<p class="nil"><b>${FREE}</b><span>${body}</span></p>`;
const uses = v => html`<ul class="chips loose">${v.uses.map(name => html`<li>${name}</li>`)}</ul>`;
const byWay = v => html`<p class="by-way">${tile(v.way, v.way)}<span><b>${v.wayName}</b><span>${v.wayLine}</span></span></p>`;
/** What changes, large: from what it is today to what it can be. */
export const change = v => html`<p class="change"><span>${v.before}</span><span class="sr"> becomes </span>${raw(icon('on'))}<b>${v.after}</b></p>`;
/** What an idea is worth to people: the opportunity cost it saves. It stands right under the change, because it
    is the value of it. more: what the owner can do about it. */
export const worthBlock = ({ saves: s }, more = '') => (!s ? '' : html`<div class="worth"><h4><span>${s.title}</span>${s.label ? pill(s.label, s.tone) : ''}</h4>${s.back ? gives(s.back, s.use) : ''}
  ${s.worth ? html`<p class="gain"><b>${s.worth}</b>${s.each ? html`<span>${s.each}</span>` : ''}</p>` : ''}${s.text ? html`<p>${s.text}</p>` : ''}${s.source ? html`<p class="small mut">${s.source}</p>` : ''}${s.first ? html`<p class="small mut">${s.first}</p>` : ''}${more}</div>`);
/** What an idea may cost later. It never stands with the test, which costs nothing. */
const later = v => html`<div class="apart"><h4>${v.later}</h4>${v.costs.length ? html`<ul>${v.costs.map(c => html`<li><span>${c.what}</span><b>${cap(c.text)}</b></li>`)}</ul>` : html`<p>Nothing we know of.</p>`}</div>`;

/** Everything about an idea someone may start from: x is what Claude found. */
export function ideaBody(x) {
  const v = sheetView(x, CURRENCY);
  return html`${byWay(v)}${change(v)}<h3>${x.title}</h3><p>${x.idea}</p>${ideaBelief(v.belief)}${worthBlock(v)}
    <dl class="facts"><div><dt>Who needs it</dt><dd>${x.who}</dd></div><div><dt>What does the work already</dt><dd>${x.free}${uses(v)}</dd></div>
      <div><dt>The first test</dt><dd>${nil(html`and ${v.time}.`)}${x.test}</dd></div><div><dt>What you measure</dt><dd>${v.measure}. ${v.rule}</dd></div></dl>${later(v)}`;
}

function ideasPage(ui) {
  const { ideas, fresh, busy } = ui.map;
  const card = (x, i) => html`<article class="card idea" id="idea-${ideas.length - i}">${ideaBody(x)}${row(button('take-idea', 'Start with this idea', { n: i, kind: 'primary', pic: 'on', off: !!busy }))}</article>`;
  return html`<div class="wrap map"><div class="search"><h2>${fresh === 1 ? 'An idea' : `${cap(['two', 'three'][fresh - 2] || String(fresh))} ideas`} you can try for ${FREE}</h2>
      <p>Take the one you can’t stop thinking about. You can still change it, and Claude asks about the rest.</p></div>
    <div class="ideas">${ideas.slice(0, fresh).map(card)}</div>
    ${ideas.length > fresh ? html`<h2>What you saw before</h2><div class="ideas">${ideas.slice(fresh).map((x, i) => card(x, i + fresh))}</div>` : ''}</div>`;
}

/* ---------- the map over the page ---------- */

const picked = n => (n ? `${plural(n, 'change')} picked` : 'Nothing picked yet: then you get an idea for each way.');

/** The map as it lies over the page, with what to do next always in sight. waits: the hint for someone whom
    Claude asks for permission. */
export function mapView(ui, waits = '') {
  const m = ui.map;
  const ideas = m.view === 'ideas';
  const alone = ui.connected && !ui.claude;
  const find = label => button('find', label, { kind: 'primary', pic: 'up', off: alone });
  const foot = m.busy ? html`<p>Claude looks for ideas on the map. <span id="map-elapsed"></span></p>${button('find-stop', 'Stop', { pic: 'stop' })}`
    : ideas ? html`${button('map-back', 'The map', { pic: 'back', says: 'Back to the map' })}${find('Find three others')}`
      : html`<p>${alone ? 'Claude isn’t available to this page here, so it can’t look for ideas.' : picked(m.picks.length)}</p>${m.ideas.length ? button('map-ideas', 'See the ideas again') : ''}${find('Find ideas with Claude')}`;
  return html`<div class="ed-top"><div class="wrap"><h2 id="map-title" tabindex="-1">The leverage map</h2>${button('map-close', 'Close', {})}</div></div>
    ${ideas ? ideasPage(ui) : mapPage(ui)}
    <div class="ed-foot"><div class="wrap">${m.problem ? html`<p role="alert" class="bad">${m.problem}</p>` : ''}${m.busy ? waits : ''}<div class="next-up">${foot}</div></div></div>`;
}

/** The idea someone picked, under the words that tell it: it stays with them until they take it off. */
export const pickedView = x => html`${tile(x.sheet.way, x.sheet.way)}<span><b>${x.sheet.before} → ${low(x.sheet.after)}</b><span>From the leverage map. The first test costs ${FREE}.</span></span>${button('drop-idea', '', { pic: 'away', kind: 'round', says: 'Take the idea from the map off' })}`;

/** The way to the map, for someone without an idea, or who wants another one. */
export const mapWay = another => html`${Object.keys(WAYS).map(way => tile(way, way))}<span><b>${another ? 'Another idea?' : 'No idea yet?'}</b><span>${another ? 'Look at the leverage map again.' : `Find one on the leverage map, and try it for ${FREE}.`}</span></span>${raw(icon('on'))}`;

/* ---------- the sheet of an idea ---------- */

/** The test and what it costs, large. */
export const costsNothing = v => nil(html`and ${v.time}. Nobody has to buy anything.`);

function outcome(v, now) {
  const t = v.trial;
  if (!t) return html`<p class="mut">You fill this in after the trial.</p>`;
  return html`<p>${t.text}</p>${t.skipped ? '' : html`${t.time ? html`<p>${t.time}</p>` : ''}${t.note ? html`<p>You wrote: “${t.note}”</p>` : ''}<p class="small mut">${cap(dayText(localDay(t.at), localDay(now)))}</p>`}`;
}

/** The sheet of an idea: the change, what it is worth to people, and its rows: the change in words, what others don't see
    about it, the fit, the trial, the evidence and the outcome. m is what madeView gives, worth what the owner can do about
    what it is worth. */
export function sheetCard(m, now, worth = '') {
  const v = m.sheet, p = sheetParts(m);
  const box = (title, body, more = '') => html`<div><h4>${title}</h4>${typeof body === 'string' ? html`<p>${body}</p>` : body}${more}</div>`;
  const rows = [
    ['The change', box(PARTS[0], p.today), box(PARTS[1], p.then)],
    ...(v.belief === undefined ? [] : [['What others don’t see', html`<div class="all">${ideaBelief(v.belief, { team: !m.own, all: true })}</div>`]]),
    ['The fit', box(PARTS[2], p.who), box(PARTS[3], p.free, uses(v))],
    ['The trial', box('The first test', p.test, nil(html`and ${v.time}`)), box(PARTS[5], p.ask)],
    ['The evidence', box('What you measure', `${v.measure}.`), box('What counts', v.rule)],
    ['The outcome', box('What came of it', outcome(v, now)), box(PARTS[6], p.pays)],
  ];
  return html`<div class="sheet"><div class="paper"><h3>${m.title}</h3>${byWay(v)}${change(v)}${worthBlock(v, worth)}
    ${rows.map(([name, ...boxes]) => html`<section><h3>${name}</h3>${boxes}</section>`)}</div>${later(v)}</div>`;
}

/* ---------- a sheet the owner fills in ---------- */

const BETTER = [['less', 'It goes down'], ['more', 'It goes up']];
const UNIT = [['%', 'Percent'], ['', 'In the same unit']];
const COST_ROWS = 3;
const OFTEN = Object.entries(EVERY).map(([id, text]) => [id, cap(text)]);

/** What a change is worth to people, to fill in: in the form of an idea, and when the owner found out. f gives a
    field its id, s is what is known now. */
export const worthFields = (f, s, currency) => html`${line(f('gives'), 'What do they get back?', s.what, 'Crane hours')}
  <div class="pairs"><div>${line(f('back'), 'How much of it', s.amount, '', 'decimal')}</div><div>${choice(f('every'), 'How often', s.every || 'week', OFTEN)}</div></div>
  ${line(f('best'), 'The best other thing they would do with it', s.use, 'Move orders that wait for the crane')}${line(f('worth'), `What that is worth to them, in ${currency}`, s.worth || null, '', 'decimal')}`;
/** What is filled in there. What is left empty, nobody knows yet. */
export function readWorth(f, { field, number }) {
  const n = k => (field(f(k)) ? number(field(f(k))) : null);
  return { what: field(f('gives')), amount: n('back'), every: field(f('every')), use: field(f('best')), worth: n('worth') };
}
export const SURE = [['guess', 'I’m guessing'], ['heard', 'They told me'], ['seen', 'The numbers show it']];

/** The fields of a sheet, beside the text of its parts. was: the sheet to start from. */
export function sheetFields(step, was, currency) {
  const f = k => `w-${step}-${k}`;
  const m = (was && was.measure) || {};
  const costs = (was && was.costs) || [], s = (was && was.saves) || {};
  return html`<div class="pairs">${[['before', 'Today, in short', was && was.before, 'Poor sequencing'], ['after', 'Then, in short', was && was.after, 'Fewer moves']].map(([k, label, value, place]) => html`<div>${line(f(k), label, value, place)}</div>`)}</div>
    <fieldset><legend>What others don’t see</legend><p class="small mut">Why is this change still there to make? When you see nothing that others don’t, leave this empty.</p>${beliefFields(f, was && was.belief)}</fieldset>
    <fieldset><legend>${VALUE.name}</legend><p class="small mut">${VALUE.what} You can leave this empty, and ask them while you try it.</p>
      ${worthFields(f, s, currency)}${choice(f('known'), 'How do you know?', s.known || 'guess', SURE)}${line(f('source'), 'Who said it, or which numbers show it?', s.source)}</fieldset>
    <fieldset><legend>The trial, in numbers</legend>${line(f('measure'), 'What do you measure, before and after?', m.what, 'Crane moves for the same ten orders')}
      <div class="pairs"><div>${choice(f('better'), 'When it helps', m.better || 'less', BETTER)}</div><div>${line(f('least'), 'By at least', m.least, '10', 'decimal')}</div><div>${choice(f('unit'), 'Counted', was && !m.percent ? '' : '%', UNIT)}</div></div>
      ${line(f('minutes'), 'Minutes of your time', was && was.minutes, '60', 'numeric')}</fieldset>
    <fieldset><legend>What it may cost later</legend><p class="small mut">Not for the trial: that costs nothing. Leave an amount empty while nobody knows it.</p>
      ${Array.from({ length: Math.max(COST_ROWS, costs.length + 1) }, (_, i) => { const c = costs[i] || {}; return html`<div class="cost"><div>${line(f(`cost-${i}-what`), 'For', c.what)}</div><div>${line(f(`cost-${i}-amount`), 'Amount', c.amount, '', 'decimal')}</div><div>${choice(f(`cost-${i}-every`), 'How often', c.every || 'once', OFTEN)}</div></div>`; })}</fieldset>
    <fieldset><legend>Its place on the map</legend>${choice(f('way'), 'How does it work?', (was && was.way) || 'inform', Object.entries(WAYS).map(([id, w]) => [id, `${w.name}: ${low(w.line)}`]))}
      <p><b>What does the work already? One to four.</b></p><div class="ticks-in">${SOURCES.map(s => tickbox(f(`use-${s.id}`), s.name, !!was && was.uses.includes(s.id)))}</div></fieldset>`;
}

/* The field that goes with what the harness refuses about what a change is worth. */
const WORTH = [[/^(?:saves\.what |“.*” in saves\.what )/, 'gives'], [/^saves\.use /, 'best'], [/^saves\.amount /, 'back'], [/^saves\.worth /, 'worth'], [/^Say who told you/, 'source']];
export const worthField = refusal => (WORTH.find(([re]) => re.test(refusal)) || ['', 'gives'])[1];
/* The field that goes with what it refuses about the rest of a sheet. */
const FIELDS = [...WORTH, [/^Say what changes/, 'before'], [/^measure\.what /, 'measure'], [/^(?:measure\.least |Nothing can go down)/, 'least'], [/^minutes /, 'minutes'], [/^uses /, `use-${SOURCES[0].id}`], [/^(?:Say what each cost|The cost of|At most \d+ costs)/, 'cost-0-what']];
export const fieldOf = (step, refusal) => { const hit = (FIELDS.find(([re]) => re.test(refusal)) || [])[1] || beliefField(refusal); return hit ? `w-${step}-${hit}` : ''; };

/** What the owner filled in, as a sheet. field reads one, ticked a tick box, number what is typed as one. */
export function readSheet(step, { field, ticked, number }) {
  const f = k => `w-${step}-${k}`;
  const costs = [];
  for (let i = 0; field(f(`cost-${i}-every`)); i++) {
    const what = field(f(`cost-${i}-what`)), amount = field(f(`cost-${i}-amount`));
    if (what || amount) costs.push({ what, amount: amount ? number(amount) : null, every: field(f(`cost-${i}-every`)) });
  }
  return {
    way: field(f('way')), uses: SOURCES.filter(s => ticked(f(`use-${s.id}`))).map(s => s.id), before: field(f('before')), after: field(f('after')), minutes: number(field(f('minutes'))),
    measure: { what: field(f('measure')), better: field(f('better')), least: number(field(f('least'))), percent: field(f('unit')) === '%' }, costs,
    belief: readBelief(f, { field }), saves: { ...readWorth(f, { field, number }), known: field(f('known')), source: field(f('source')) },
  };
}
