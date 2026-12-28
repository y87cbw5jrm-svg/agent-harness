/* The lowest hanging fruit on the page (src/beachhead.js): a branch with a fruit for every small group of people, which
   hangs as low as the team thinks, and then as low as what those people did says; what the owner says to them and
   fills in about them; and the rings around the group that is won first. The rules come from the harness. Below that
   stands the form for an owner who fills in groups of their own. */
import { low } from '../src/leverage.js';
import { sameWords } from '../src/model.js';
import { ASK, BEACH, GROUPS, HANGS, MARKS, SIGNS, STAGES, checkCounts, countsText, farText, progressOf, sizeText, standingOf, verdictOf } from '../src/beachhead.js';
import { sentence, timeText } from '../src/util.js';
import { icon } from './art.js';
import { area, button, choice, fold, html, line, pill, raw, row } from './html.js';
import { bare, cap } from './words.js';

const num = x => x.toLocaleString('en-US');
const quoted = text => `“${text}”`;

/* ---------- the branch ---------- */

/* Where a fruit hangs in the picture, in pixels from the top. What hangs below the edge is within the owner's reach. */
const TOP = 26, ABOVE = 34, WITHIN = 122, DEEP = 48;

/** How low a group hangs: a guess, by the team's own signs, or by the part of the people asked who did it. */
function placeOf(g, { ask, least }) {
  if (!g.counts.asked) return { low: WITHIN + 20, middle: TOP + ABOVE - 6, high: TOP }[g.guess.level] ?? TOP + 14;
  const part = g.counts.yes / g.counts.asked, line = least / ask;
  return Math.round(part >= line ? WITHIN + DEEP * (line < 1 ? (part - line) / (1 - line) : 1) : TOP + ABOVE * (part / line));
}
/* What a group's numbers say: how its fruit looks, and the words under it. */
const LOOKS = { open: 'guess', more: 'asked', low: 'enough', high: 'few' };
const under = g => (!g.counts.asked ? `${g.guess.level ? HANGS[g.guess.level] : 'Nobody knows yet'}${g.guess.level ? ', the team thinks' : ''}` : countsText(g.counts));
const fruit = g => html`<i class="fruit ${LOOKS[g.state]}">${g.n + 1}${g.here ? raw(icon('flag')) : ''}</i>`;

const BOUGH = '<svg class="bough" viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path d="M-2 9C14 3 30 17 50 11S86 6 102 14"/></svg><i class="leaf"></i><i class="leaf"></i><i class="leaf"></i>';

/** Every group as a fruit on a branch: the lower it hangs, the easier they are to win. The yellow part is what the
    owner can reach. A dashed fruit is still a guess. */
export function branch(m) {
  const { measure } = m.beach, all = standingOf(m), guess = all.some(g => !g.counts.asked), known = all.some(g => g.counts.asked);
  return html`<div class="branch" style="--n:${all.length}">${raw(BOUGH)}<p class="reach" aria-hidden="true">Within your reach</p>
      <ol>${all.map(g => html`<li class="${g.here ? 'here' : ''}" style="--y:${placeOf(g, measure)}px">${fruit(g)}<b>${g.name}</b><span>${under(g)}</span></li>`)}</ol></div>
    <p class="small mut">${known ? `In the yellow part at least ${num(measure.least)} of every ${num(measure.ask)} people did it.${guess ? ' A dashed one is still a guess.' : ''}` : `Nobody was asked yet, so this is a guess. In the yellow part at least ${num(measure.least)} of the ${num(measure.ask)} people you ask do it.`}</p>`;
}

/* ---------- the groups ---------- */

const STATE = { open: ['Not asked yet', ''], more: ['Ask more of them', 'you'], low: ['Hangs low', 'good'], high: ['Hangs too high', ''] };
const stateOf = g => (g.here ? pill('Your beachhead', 'live') : g.had ? pill(g.had === 'won' ? 'Won' : 'You gave up on them', g.had === 'won' ? 'good' : '') : pill(...STATE[g.state]));
const TONE = { yes: 'good', partly: '', no: 'bad' };
const sayBlock = (m, g) => (g.say ? html`<h4>What you say to them first</h4><blockquote><p>${g.say}</p></blockquote>${row(button('copy-say', 'Copy it', { id: m.id, n: g.n, pic: 'copy', says: `Copy what you say to ${quoted(g.name)}` }))}` : '');

/** Everything about one group: who they are, why they hang low, and who comes after them. */
const groupBody = (m, g) => html`${g.who ? html`<p>${g.who}</p>` : ''}${g.size === null ? '' : html`<p>${cap(sizeText(g.size))}.${g.source ? html` <span class="mut">${sentence(g.source)}</span>` : ''}</p>`}
  ${g.counts.asked ? html`<p><b>${countsText(g.counts)}.</b>${g.counts.note ? ` They said: “${bare(g.counts.note)}”` : ''}</p>` : ''}
  ${Object.keys(g.signs).length ? html`<h4>Why they may hang low</h4><ul class="items">${Object.entries(SIGNS).filter(([k]) => g.signs[k]).map(([k, s]) => html`<li><b>${s.name}</b>${pill(MARKS[g.signs[k].is].name, TONE[g.signs[k].is])}${g.signs[k].why ? html`<span>${g.signs[k].why}</span>` : ''}</li>`)}</ul>` : ''}
  ${g.better ? html`<h4>What makes it clearly better for them</h4><p>${g.better}</p>` : ''}${sayBlock(m, g)}
  ${g.next.length ? html`<h4>Who comes after them</h4><ul class="items">${g.next.map(x => html`<li><b>${x.name}</b>${x.why ? html`<span>${x.why}</span>` : ''}</li>`)}</ul>` : ''}`;

/** What the team found, or works with now: the branch, the small step that counts, each group, and the text beside
    it. m is what madeView gives. */
export function groupsView(h, ui, m) {
  const x = h.made.get(m.id), { measure, minutes } = x.beach, all = standingOf(x);
  return html`<div class="sheet groups"><div class="paper"><h3>${m.title}</h3>${branch(x)}
      <h4>The small step you ask them all to take</h4><p class="big">${sentence(measure.yes)}</p>
      <p>${sentence(`You ask ${num(measure.ask)} people${all.length > 1 ? ' in each group' : ''}, for nothing${minutes ? `. That takes about ${timeText(minutes)} of your time` : ''}`)} What they do counts, and not what they say about it.</p>
      <div class="folds">${all.map(g => fold(ui, `group-${m.id}-${g.n}`, html`<span class="whose">${fruit(g)}<b>${g.name}</b></span>${stateOf(g)}`, groupBody(x, g), { open: g.here }))}</div>
      ${m.parts.map(p => html`<h4>${p.name}</h4><p>${p.text}</p>`)}</div></div>`;
}

/* ---------- asking people ---------- */

const box = (id, label, value) => html`<div>${line(id, label, value, '', 'numeric')}</div>`;

/** What the owner says to the people of each group, and what they fill in about them. Everything counts from the
    start, so what was filled in before stands there already. */
export function askGroups(ui, m) {
  return html`<div class="asks">${standingOf(m).map(g => {
    const f = k => `ask-${m.id}-${g.n}-${k}`, { asked, yes, paid, note } = g.counts, was = x => (asked ? x : '');
    return html`<section role="group" aria-label="${g.name}"><div class="head">${fruit(g)}<div><h3>${g.name}</h3>${g.signs.reach && g.signs.reach.why ? html`<p>${g.signs.reach.why}</p>` : ''}</div>${stateOf(g)}</div>${sayBlock(m, g)}
      <div class="counts">${box(f('asked'), 'You asked', was(asked))}${box(f('yes'), 'Did it', was(yes))}${box(f('paid'), 'Paid', was(paid || ''))}</div>
      ${fold(ui, `note-${m.id}-${g.n}`, 'What did they say?', area(f('note'), 'In their own words, without names', note || '', { rows: 2, place: 'They want it on Friday' }), { open: !!note })}</section>`;
  })}</div>`;
}

const KEYS = ['asked', 'yes', 'paid'];
/** What was filled in there, checked: { counts } for made.asked, or { at, text }: the field to look at, and why. A
    group with nothing filled in stays as it was. */
export function readAsked(m, { field, number }) {
  const counts = {};
  for (const g of standingOf(m)) {
    const f = k => `ask-${m.id}-${g.n}-${k}`, given = KEYS.map(k => field(f(k)));
    const note = field(f('note')), raw = Object.fromEntries(KEYS.map((k, i) => [k, given[i] === '' ? null : number(given[i])]));
    if (given.every(x => x === '')) {
      if (note) return { at: f('asked'), text: `Fill in how many people you asked in ${quoted(g.name)} too.` };
      continue;
    }
    for (const k of KEYS) if (Number.isNaN(raw[k])) return { at: f(k), text: 'Fill in a whole number, like 10.' };
    if (raw.asked === null) return { at: f('asked'), text: `Fill in how many people you asked in ${quoted(g.name)}.` };
    if (raw.yes === null) return { at: f('yes'), text: `Fill in how many people did it in ${quoted(g.name)}. Nobody is 0.` };
    const row = { ...raw, paid: raw.paid ?? 0, note };
    try { checkCounts(row, g.name, g.counts); } catch (e) { return { at: f(/ paid |How many paid/.test(e.message) ? 'paid' : / did it|first step/.test(e.message) ? 'yes' : 'asked'), text: e.message }; }
    if (raw.asked) counts[g.n] = row;
  }
  return Object.keys(counts).length ? { counts } : { at: `ask-${m.id}-0-asked`, text: 'Fill in how many people you asked, and how many did it.' };
}

/** What those numbers would decide. null while more people have to be asked. */
export function decidedBy(m, counts) {
  const now = { ...m, counts: { ...m.counts, ...counts } }, v = verdictOf(now);
  return v.done ? { counts, best: v.best, close: v.close, most: v.best ? null : standingOf(now).filter(g => g.counts.yes && !g.had).sort((a, b) => b.counts.yes / b.counts.asked - a.counts.yes / a.counts.asked)[0] || null } : null;
}
/** Which people are still to be asked, for when the owner saved a part. */
export const leftToAsk = m => verdictOf(m).open.map(g => `${num(g.more)} ${g.counts.asked ? 'more ' : ''}in ${quoted(g.name)}`);

/* The owner took the step out: what the team doesn't do then, and the way to have it do that again. */
const plugIn = what => html`<p>The step that finds small groups isn’t in your workflow. Plug it in again, and the team looks for ${what}.</p>${row(button('add-beach', 'Plug it in', { pic: 'plus' }))}`;

/** What the numbers decide, before it counts: the fruits hang where real people put them now. */
export function decidedView(h, m, x) {
  const seen = branch({ ...m, counts: { ...m.counts, ...x.counts } });
  const start = (g, label, kind = '') => button('asked', label, { id: m.id, n: g ? g.n : 'none', sure: 'yes', kind, ...(kind === 'primary' ? { pic: 'check' } : {}) });
  if (!x.best) {
    return html`<p class="big">No group hangs low enough.</p>${seen}<p>${h.workflow.has(BEACH) ? 'The team looks for other people, with what you found out. ' : ''}Is this what they did?</p>
      ${row(start(null, 'Yes, save it', 'primary'), button('never-mind', 'Change the numbers'), x.most ? start(x.most, `Start with ${quoted(x.most.name)} all the same`, 'link') : '')}`;
  }
  return html`<p class="big">${quoted(x.best.name)} ${x.close ? 'did best, but not by much' : 'comes first'}: ${low(countsText(x.best.counts))}.</p>${seen}
    ${x.close ? html`<p>With ${quoted(x.close.name)}, ${low(countsText(x.close.counts))}. That is so close that it can be chance. Take the one you would love to help, or ask a few more people in both.</p>` : ''}
    <p>This becomes your beachhead: the first small group you win, before you go on to the next. Everything the team makes from here on is for them. Is this what people did?</p>
    ${row(...(x.close ? [start(x.best, `Start with ${quoted(x.best.name)}`, 'primary'), start(x.close, `Start with ${quoted(x.close.name)}`)] : [start(null, 'Yes, save it', 'primary')]), button('never-mind', 'Change the numbers'))}`;
}

/* ---------- the beachhead ---------- */

const RING = 64, OUT = 56;
/** The groups as rings around the first one: what is won is filled, the one the team wins now shows how far it is,
    and who may come next is dashed. part: how far, from 0 to 1. */
export function ringsPicture(rings, part) {
  const xs = rings.slice(-4), step = xs.length > 1 ? Math.min(21, 42 / (xs.length - 1)) : 0, says = { won: 'Won', now: 'Now', next: 'Next' };
  const at = `cx="${RING}" cy="${RING}"`, inner = OUT - (xs.length - 1) * step;
  const ring = (x, i) => {
    const r = OUT - (xs.length - 1 - i) * step, all = 2 * Math.PI * r;
    return x.state === 'next' ? `<circle class="next" ${at} r="${r}"/>` : x.state === 'won' ? `<circle class="won" ${at} r="${r + 4.5}"/>`
      : `<circle class="to" ${at} r="${r}"/>${part ? `<circle class="far" ${at} r="${r}" stroke-dasharray="${(all * Math.min(1, part)).toFixed(1)} ${all.toFixed(1)}" transform="rotate(-90 ${RING} ${RING})"/>` : ''}`;
  };
  const size = Math.min(28, inner + 2);
  return html`<div class="rings" role="img" aria-label="${xs.map(x => `${says[x.state]}: ${x.name}`).join('. ')}">${raw(`<svg viewBox="0 0 ${2 * RING} ${2 * RING}" aria-hidden="true">${xs.map(ring).reverse().join('')}<use class="${xs[0].state === 'won' ? 'on-won' : ''}" href="#i-${xs[0].state === 'won' ? 'check' : 'flag'}" x="${RING - size / 2}" y="${RING - size / 2}" width="${size}" height="${size}"/></svg>`)}</div>`;
}

/** What the owner fills in about the beachhead, once a week: totals from the start. asked: the page asks for it, so
    there is nothing to go back to. */
export function countForm(m, currency, asked = false) {
  const f = k => `count-${m.id}-${k}`, { group: { counts: c, size } } = progressOf(m, m.askedAt || m.createdAt);
  return html`<div class="write"><p class="small mut">Fill in the totals since you started with this group.</p>
      <div class="counts">${box(f('asked'), 'You asked', c.asked)}${box(f('yes'), 'Did it', c.yes)}${box(f('paid'), 'Pay', c.paid)}</div>
      <div class="pairs"><div>${line(f('in'), `What they paid you, in ${currency}`, c.in ?? '', '', 'decimal')}</div><div>${line(f('out'), `What you spent on them, in ${currency}`, c.out ?? '', '', 'decimal')}</div></div>
      ${size === null || c.asked >= size ? line(f('size'), 'How many of them are there, about?', size ?? '', '40', 'numeric') : ''}${area(f('note'), 'What did they say? In their own words, without names', c.note || '', { rows: 2 })}</div>
    ${row(button('counted', 'Save it', { id: m.id, kind: 'primary', pic: 'check' }), asked ? '' : button('never-mind', 'Never mind'))}`;
}
/** What was filled in there: { row }, or { at, text } as in readAsked. */
export function readCounts(m, { field, number }) {
  const { group } = progressOf(m, m.askedAt || m.createdAt), f = k => `count-${m.id}-${k}`, row = { note: field(f('note')) };
  for (const k of ['asked', 'yes', 'paid', 'in', 'out', 'size']) {
    const text = field(f(k)), value = text === '' ? null : number(text);
    if (Number.isNaN(value)) return { at: f(k), text: 'Fill in a number, like 40.' };
    if (value === null && KEYS.includes(k)) return { at: f(k), text: `Fill in how many people ${{ asked: 'you asked', yes: 'did it', paid: 'pay' }[k]}. Nobody is 0.` };
    if (value !== null) row[k] = value;
  }
  try { checkCounts(row, group.name, group.counts); } catch (e) { return { at: f(/came in/.test(e.message) ? 'in' : /went out/.test(e.message) ? 'out' : /there are/.test(e.message) ? 'size' : /paid/.test(e.message) ? 'paid' : / did it/.test(e.message) ? 'yes' : 'asked'), text: e.message }; }
  return { row };
}

/** How far the beachhead is, after what was filled in. */
export function wentText(h) {
  const x = h.made.beachNow();
  return !x ? 'Saved.' : x.stage === 'won' ? `You won ${quoted(x.group.name)}.${h.made.seeks(h.made.beach()) ? ' The team looks for who comes next.' : ''}` : `Saved. ${sentence(cap(STAGES[x.stage][0]))}`;
}

/* When the numbers say that these people may not be the ones, the ways out stand in sight. */
const DOUBT = ['nobody', 'still', 'all'];

/** On the Today tab: the group the team wins now, how far that is, what the numbers say and what to do about it. */
export function beachCard(h, ui) {
  const x = h.made.beachNow();
  if (!x || h.documents.closed()) return '';
  const m = h.made.get(x.id), { currency } = h.policy(), won = x.stage === 'won', [says, todo] = STAGES[x.stage], rings = h.made.rings(), next = rings.find(r => r.state === 'next');
  const asks = k => ui.asking === `${k}:${m.id}`, last = h.made.latest(BEACH), open = !h.stopped() && (last.id === m.id || last.status === 'dropped'), others = standingOf(m).filter(g => !g.here && !g.had), plugged = h.workflow.has(BEACH);
  const pick = others.length && !won ? button('ask', 'Pick another group', { id: `group:${m.id}` }) : '', look = won || !plugged ? '' : button('ask', 'Let the team look for others', { id: `others:${m.id}` });
  const ways = html`${row(pick, look, won ? '' : button('ask', 'This group is won', { id: `won:${m.id}`, kind: 'link' }))}${plugged ? '' : plugIn('others')}`;
  /* After a group is won: the owner went on without the next one, or took the step out. */
  const left = won ? h.made.without(m) : null, after = !won || h.stopped() || h.made.seeks(m) ? '' : left ? row(button('next-group', 'Let the team look for who comes next', { id: left.id })) : plugIn('who comes next');
  const form = asks('count') ? countForm(m, currency)
    : asks('group') ? html`<div class="write">${choice(`group-${m.id}`, 'Which group do you want to win first?', '', [['', 'Choose'], ...others.map(g => [String(g.n), `${g.name}: ${low(under(g))}`])])}</div><p class="small mut">What the team made for ${quoted(x.group.name)}, it makes again for them.</p>${row(button('pick-group', 'Start with them', { id: m.id, kind: 'primary', pic: 'check' }), button('never-mind', 'Never mind'))}`
      : asks('others') ? html`${area(`others-${m.id}`, 'What should be different?', '', { rows: 2, place: 'They like it, but somebody else pays for it.' })}<p class="small mut">You can leave this empty. The team knows what people did.</p>${row(button('other-groups', 'Let the team look', { id: m.id, kind: 'primary' }), button('never-mind', 'Never mind'))}`
        : asks('won') ? html`<p><b>Have you won ${quoted(x.group.name)}?</b> ${plugged ? 'The team then looks for the people who come after them. ' : ''}Otherwise the numbers say when: a quarter of them pay, and it earns money.</p>${row(button('group-won', plugged ? 'Yes, on to the next' : 'Yes, it is won', { id: m.id, kind: 'primary', pic: 'check' }), button('never-mind', 'Not yet'))}`
          : '';
  return html`<section class="card beach"><h2>${won ? 'You won your beachhead' : 'Your beachhead'}</h2>
    <div class="held-by">${ringsPicture(rings, x.need ? x.paid / x.need : 0)}<div><b>${x.group.name}</b>${x.group.size === null ? '' : html`<span class="mut">${cap(sizeText(x.group.size))}</span>`}${x.need === null ? html`<p class="gain"><b>${num(x.paid)}</b><span>pay</span></p>` : html`<p class="gain"><b>${num(x.paid)}</b><span>${x.paid > x.need ? `pay, and it takes ${num(x.need)}` : `of ${num(x.need)} pay`}</span></p>`}</div></div>
    <p>${x.profit === null ? 'Nobody filled in the money yet.' : sentence(farText(x, currency).split('. ').pop())}${next ? ` After them: ${low(next.name) === next.name ? next.name : quoted(next.name)}.` : ''}</p>
    <h3>${sentence(says)}</h3><p>${left ? 'You went on without a next group, so the team works for everybody now.' : sentence(todo)}</p>
    ${form || (!open ? '' : html`${x.again ? '' : row(button('ask', 'Fill in how it goes', { id: `count:${m.id}`, pic: 'numbers' }), button('see', 'See the groups', { tab: 'team', id: m.id, kind: 'link' }))}
      ${won ? '' : DOUBT.includes(x.stage) ? ways : fold(ui, `ways-${m.id}`, 'Go on to another group', ways)}`)}${form ? '' : after}
    <p class="small mut">A beachhead is the first small group you win, before you go on to the next.</p></section>`;
}

/** Beside the plan: who comes first, or what that is for a business that doesn't have the step. */
export function besideBeach(h) {
  if (h.stopped()) return '';
  const x = h.made.beachNow(), last = h.made.latest(BEACH), plugged = h.workflow.has(BEACH);
  const go = !last ? null : last.status === 'waiting' ? 'Decide on it' : last.status === 'trying' ? 'Fill in what people did' : null;
  return html`<section class="card"><h2>Who comes first</h2>${x ? html`<p class="big">${x.group.name}</p><p>${sentence(farText(x, h.policy().currency))}</p>`
    : html`<p>A business that wants everybody wins nobody. Find the small group that is easiest to win, win that one, and only then go on to the next. What people really do says who that is.</p>`}
    ${plugged && !x && !go ? html`<p>${h.workflow.get().order.length > 1 ? 'The team looks for them when it is at that step.' : 'The team looks for them.'}</p>` : ''}
    ${row(go ? button('see', go, { tab: 'today', kind: 'primary' }) : '', x ? button('see', 'See the groups', { tab: 'team', id: x.id, kind: 'link' }) : '', plugged ? '' : button('add-beach', 'Plug it in', { pic: 'plus' }))}</section>`;
}

/* ---------- when the owner fills in the groups ---------- */

/** The step that counts and the groups, to change. was: what it starts from. */
export function beachFields(step, was) {
  const f = k => `w-${step}-${k}`, { measure: m = { yes: '', ask: ASK.usual, least: 3 }, groups = [] } = was || {};
  return html`<fieldset><legend>The small step that counts</legend><p class="small mut">Something people do, for nothing, and the same for every group. What they say they would do doesn’t count.</p>
      ${line(f('yes'), 'What do you ask them to do?', m.yes, 'Leave an address and pick a day to start')}
      <div class="pairs"><div>${line(f('ask'), 'How many people do you ask in each group?', m.ask, '', 'numeric')}</div><div>${line(f('least'), 'How many of them have to do it?', m.least, '', 'numeric')}</div></div></fieldset>
    ${Array.from({ length: Math.min(GROUPS.max, Math.max(2, groups.length + 1)) }, (_, i) => { const g = groups[i] || {}, k = x => f(`${i}-${x}`); return html`<fieldset><legend>Group ${i + 1}</legend>${i ? '' : html`<p class="small mut">Rather too small than too big: people who are together somewhere, and whom you can talk to this week.</p>`}
      ${line(k('name'), 'Who are they?', g.name, i ? '' : 'Parents on one school square')}${line(k('size'), 'How many of them are there, about?', g.size ?? '', i ? '' : '40', 'numeric')}${area(k('say'), 'What do you say to them first?', g.say, { rows: 2 })}</fieldset>`; })}`;
}
/** What was filled in there: { beach } for made.save, or { at, text }: the field to look at, and why. A group that
    keeps its name keeps what the team wrote about it. */
export function readBeach(step, was, { field, number }) {
  const f = k => `w-${step}-${k}`, yes = field(f('yes')), ask = number(field(f('ask')) || 'x'), least = number(field(f('least')) || 'x'), groups = [], old = was || { groups: [], minutes: null };
  if (!yes) return { at: f('yes'), text: 'Say what you ask them to do.' };
  if (!Number.isInteger(ask) || ask < 1) return { at: f('ask'), text: 'Fill in how many people you ask, like 10.' };
  if (!Number.isInteger(least) || least < 1 || least > ask) return { at: f('least'), text: `Fill in a whole number from 1 to ${ask}.` };
  for (let i = 0; i < GROUPS.max; i++) {
    const [name, size, say] = ['name', 'size', 'say'].map(k => field(f(`${i}-${k}`)));
    if (!name && !size && !say) continue;
    if (!name) return { at: f(`${i}-name`), text: 'Say who they are.' };
    const many = size ? number(size) : null;
    if (many !== null && !(Number.isInteger(many) && many >= ask)) return { at: f(`${i}-size`), text: `Fill in a whole number, and at least ${ask}: that is how many you ask.` };
    if (groups.some(g => sameWords(g.name, name))) return { at: f(`${i}-name`), text: 'This group is there already.' };
    groups.push({ ...(old.groups.find(g => sameWords(g.name, name)) || {}), name, size: many, say });
  }
  if (!groups.length) return { at: f('0-name'), text: 'Say who they are.' };
  return { beach: { yes, ask, least, minutes: old.minutes, groups } };
}
