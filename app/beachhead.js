/* The lowest hanging fruit on the page (src/beachhead.js): a branch with a fruit for every small group of people, which
   hangs as low as the team thinks, and then as low as what those people did says; what the owner says to them and
   fills in about them; how far the group is captured, and the rings around it: one group after the other, until the
   business is the only one. The rules come from the harness. Below that stands the form for an owner who fills in
   groups of their own. */
import { low } from '../src/leverage.js';
import { sameWords } from '../src/model.js';
import { ASK, BEACH, COURSE, GROUPS, HANGS, MARKS, SEEN, SEGMENT, SIGNS, STRETCHES, checkCounts, countsText, courseName, farText, isText, narrowed, progressOf, roadText, saysOf, sizeText, standingOf, stretchOf, verdictOf } from '../src/beachhead.js';
import { sentence, timeText } from '../src/util.js';
import { icon } from './art.js';
import { area, button, choice, fold, html, line, list, pill, raw, row, taps } from './html.js';
import { needFold, needView } from './needs.js';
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

/** Every group as a fruit on a branch: the lower it hangs, the easier they are to capture. The yellow part is what the
    owner can reach. A dashed fruit is still a guess. */
export function branch(m) {
  const { measure } = m.beach, all = standingOf(m), guess = all.some(g => !g.counts.asked), known = all.some(g => g.counts.asked);
  return html`<div class="branch" style="--n:${all.length}">${raw(BOUGH)}<p class="reach" aria-hidden="true">Within your reach</p>
      <ol>${all.map(g => html`<li class="${g.here ? 'here' : ''}" style="--y:${placeOf(g, measure)}px">${fruit(g)}<b>${g.name}</b><span>${under(g)}</span></li>`)}</ol></div>
    <p class="small mut">${known ? `In the yellow part at least ${num(measure.least)} of every ${num(measure.ask)} people did it.${guess ? ' A dashed one is still a guess.' : ''}` : `Nobody was asked yet, so this is a guess. In the yellow part at least ${num(measure.least)} of the ${num(measure.ask)} people you ask do it.`}</p>`;
}

/* ---------- the groups ---------- */

const STATE = { open: ['Not asked yet', ''], more: ['Ask more of them', 'you'], low: ['Hangs low', 'good'], high: ['Hangs too high', ''] };
const stateOf = g => (g.here ? pill('Your beachhead', 'live') : g.had ? pill(g.had === 'won' ? 'Captured' : 'You gave up on them', g.had === 'won' ? 'good' : '') : pill(...STATE[g.state]));
const TONE = { yes: 'good', partly: '', no: 'bad' };
const sayBlock = (m, g) => (g.say ? html`<h4>What you say to them first</h4><blockquote><p>${g.say}</p></blockquote>${row(button('copy-say', 'Copy it', { id: m.id, n: g.n, pic: 'copy', says: `Copy what you say to ${quoted(g.name)}` }))}` : '');

/** Everything about one group: who they are, why they hang low, and who comes after them. */
const groupBody = (m, g) => html`${g.who ? html`<p>${g.who}</p>` : ''}${g.same ? html`<p><b>They all need this:</b> ${low(g.same)}.</p>` : ''}${needView(g.need)}${g.was ? html`<p class="mut">They are a part of ${quoted(g.was[g.was.length - 1])}.</p>` : ''}${g.size === null ? '' : html`<p>${cap(sizeText(g.size))}.${g.source ? html` <span class="mut">${sentence(g.source)}</span>` : ''}</p>`}
  ${g.counts.asked ? html`<p><b>${countsText(g.counts)}.</b>${g.counts.note ? ` They said: “${bare(g.counts.note)}”` : ''}</p>` : ''}
  ${Object.keys(g.signs).length ? html`<h4>Why they may hang low</h4><ul class="items">${Object.entries(SIGNS).filter(([k]) => g.signs[k]).map(([k, s]) => html`<li><b>${s.name}</b>${pill(MARKS[g.signs[k].is].name, TONE[g.signs[k].is])}${g.signs[k].why ? html`<span>${g.signs[k].why}</span>` : ''}</li>`)}</ul>` : ''}
  ${g.better ? html`<h4>What makes it clearly better for them</h4><p>${g.better}</p>` : ''}${sayBlock(m, g)}
  ${g.next.length ? html`<h4>Who comes after them</h4><ul class="items">${g.next.map(x => html`<li><b>${x.name}</b>${x.why ? html`<span>${x.why}</span>` : ''}</li>`)}</ul>` : ''}`;

/** What the team found, or works with now: the branch, the small step that counts, each group, where it goes, and the
    text beside it. m is what madeView gives. */
export function groupsView(h, ui, m) {
  const x = h.made.get(m.id), { measure, minutes } = x.beach, all = standingOf(x);
  return html`<div class="sheet groups"><div class="paper"><h3>${m.title}</h3>${branch(x)}
      <p class="small mut">${SEGMENT}. Every fruit is one, and the lowest is the easiest to capture now.</p>
      <h4>The small step you ask them all to take</h4><p class="big">${sentence(measure.yes)}</p>
      <p>${sentence(`You ask ${num(measure.ask)} people${all.length > 1 ? ' in each group' : ''}, for nothing${minutes ? `. That takes about ${timeText(minutes)} of your time` : ''}`)} What they do counts, and not what they say they would do.</p>
      <div class="folds">${all.map(g => fold(ui, `group-${m.id}-${g.n}`, html`<span class="whose">${fruit(g)}<b>${g.name}</b></span>${stateOf(g)}`, groupBody(x, g), { open: g.here }))}</div>
      ${x.beach.only ? html`<h4>Where it goes</h4><p>${roadText(x.beach, { you: true })}.</p>` : ''}
      ${m.parts.map(p => html`<h4>${p.name}</h4><p>${p.text}</p>`)}</div></div>`;
}

/* ---------- asking people ---------- */

const box = (id, label, value) => html`<div>${line(id, label, value, '', 'numeric')}</div>`;

/* How the owner goes about it: who first, and who counts. */
const HOW = ['Start with people you know, then the people they know, and then some whom you don’t know at all. What those do says most.', 'Ask them one by one, where that is allowed, and never push. A no is a no, and that is worth knowing too.', 'Count only who really answered. Whoever keeps putting it off is a no for now.'];

/** What the owner says to the people of each group, and what they fill in about them. Everything counts from the
    start, so what was filled in before stands there already. */
export function askGroups(ui, m) {
  return html`${list(HOW)}<div class="asks">${standingOf(m).map(g => {
    const f = k => `ask-${m.id}-${g.n}-${k}`, { asked, yes, paid, note } = g.counts, was = x => (asked ? x : '');
    return html`<section role="group" aria-label="${g.name}"><div class="head">${fruit(g)}<div><h3>${g.name}</h3>${g.signs.reach && g.signs.reach.why ? html`<p>${g.signs.reach.why}</p>` : ''}</div>${stateOf(g)}</div>${needFold(ui, m, g)}${sayBlock(m, g)}
      <div class="counts">${box(f('asked'), 'You asked', was(asked))}${box(f('yes'), 'Did it', was(yes))}${box(f('paid'), 'Paid', was(paid || ''))}</div>
      ${fold(ui, `note-${m.id}-${g.n}`, 'What did they need it for, and what stopped the others?', area(f('note'), 'In their own words, without names', note || '', { rows: 2, place: 'They want it on Friday' }), { open: !!note })}</section>`;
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
      ${x.most ? html`<p>In ${quoted(x.most.name)} ${countsText(x.most.counts)} all the same. When those few need it for the same thing, they are a smaller group of their own, and you can start with them.</p>` : ''}
      ${row(start(null, 'Yes, save it', 'primary'), x.most ? start(x.most, 'Start with the ones who did it') : '', button('never-mind', 'Change the numbers', { kind: x.most ? 'link' : '' }))}`;
  }
  return html`<p class="big">${quoted(x.best.name)} ${x.close ? 'did best, but not by much' : 'comes first'}: ${low(countsText(x.best.counts))}.</p>${seen}
    ${x.close ? html`<p>With ${quoted(x.close.name)}, ${low(countsText(x.close.counts))}. That is so close that it can be chance. Take the one you would love to help, or ask a few more people in both.</p>` : ''}
    <p>This becomes your beachhead: the group you capture completely, before you go on to the next. Everything the team makes from here on is for them. Is this what people did?</p>
    ${row(...(x.close ? [start(x.best, `Start with ${quoted(x.best.name)}`, 'primary'), start(x.close, `Start with ${quoted(x.close.name)}`)] : [start(null, 'Yes, save it', 'primary')]), button('never-mind', 'Change the numbers'))}`;
}

/* ---------- the beachhead ---------- */

const RING = 64, OUT = 56, GAP = 5;
const says = { won: 'Captured', now: 'Now', next: 'Next' };
/** The groups as rings around the first one: what is captured is filled, who may come next is dashed, and the one the
    team captures now has a piece for everything in course: whole when it is so, half when it is for some. there:
    nobody is left, so the business is the only one. */
export function ringsPicture(rings, course = [], there = false) {
  const xs = rings.slice(-4), step = xs.length > 1 ? Math.min(21, 42 / (xs.length - 1)) : 0;
  const at = `cx="${RING}" cy="${RING}"`, inner = OUT - (xs.length - 1) * step;
  const ring = (x, i) => {
    const r = OUT - (xs.length - 1 - i) * step, all = 2 * Math.PI * r;
    if (x.state !== 'now') return x.state === 'next' ? `<circle class="next" ${at} r="${r}"/>` : `<circle class="won" ${at} r="${r + 4.5}"/>`;
    const each = all / course.length - GAP, piece = (cls, i, part) => `<circle class="${cls}" ${at} r="${r}" stroke-dasharray="${(each * part).toFixed(1)} ${all.toFixed(1)}" transform="rotate(${(-90 + (360 * (i + GAP / 2 / (each + GAP))) / course.length).toFixed(1)} ${RING} ${RING})"/>`;
    return course.map((c, i) => `${piece('to', i, 1)}${['yes', 'some'].includes(c.is) ? piece('far', i, c.is === 'yes' ? 1 : 0.5) : ''}`).join('');
  };
  const size = Math.min(28, inner + 2);
  return html`<div class="rings" role="img" aria-label="${xs.map(x => `${says[x.state]}: ${x.name}`).join('. ')}">${raw(`<svg viewBox="0 0 ${2 * RING} ${2 * RING}" aria-hidden="true">${xs.map(ring).reverse().join('')}<use class="${xs[0].state === 'won' ? 'on-won' : ''}" href="#i-${there ? 'crown' : xs[0].state === 'won' ? 'check' : 'flag'}" x="${RING - size / 2}" y="${RING - size / 2}" width="${size}" height="${size}"/></svg>`)}</div>`;
}

/** What happens in the beachhead by now, and what doesn't yet, along the way to all of it. */
function courseView({ course, profit }) {
  const on = Object.keys(STRETCHES), at = on.indexOf(stretchOf(course));
  return html`<ol class="course">${on.map((of, i) => html`<li class="${at < 0 || i < at ? 'done' : i === at ? 'now' : ''}"><b>${STRETCHES[of]}</b><ul>${course.filter(c => c.of === of).map(c => html`<li class="${c.is || 'open'}"><span>${courseName(c, true)}</span><span class="mut">${isText(c, profit)}</span></li>`)}</ul></li>`)}</ol>`;
}

/** The way to being the only one: the groups that are captured, the one the team captures now, who may come next, and
    where it ends. there: it got there. */
const roadView = (rings, only = '', there = false) => html`<ol class="road">${rings.map(r => html`<li class="${r.state}"><span class="mut">${says[r.state]}</span><b>${r.name}</b></li>`)}${only ? html`<li class="end ${there ? 'won' : ''}"><span class="mut">${there ? 'Now' : 'In the end'}</span><b>The only one in ${low(only)}</b></li>` : ''}</ol>`;

/** What the owner fills in about the beachhead, once a week: what they see these people do, and the totals from the
    start. asked: the page asks for it, so there is nothing to go back to. */
export function countForm(m, currency, asked = false) {
  const f = k => `count-${m.id}-${k}`, { group: { counts: c, size } } = progressOf(m, m.askedAt || m.createdAt), seen = m.focus.seen || {};
  return html`<div class="write">${Object.entries(COURSE).filter(([, x]) => x.ask).map(([k, x]) => taps(f(k), x.ask, seen[k] || '', Object.entries(SEEN), x.look))}
      <h3>The totals since you started with them</h3>
      <div class="counts">${box(f('asked'), 'You asked', c.asked)}${box(f('yes'), 'Did it', c.yes)}${box(f('paid'), 'Pay', c.paid)}</div>
      <div class="pairs"><div>${line(f('in'), `What they paid you, in ${currency}`, c.in ?? '', '', 'decimal')}</div><div>${line(f('out'), `What you spent on them, in ${currency}`, c.out ?? '', '', 'decimal')}</div></div>
      ${size === null || c.asked >= size ? line(f('size'), 'How many of them are there, about?', size ?? '', '40', 'numeric') : ''}${area(f('note'), 'What did you see, and what did they say? In their own words, without names', c.note || '', { rows: 2 })}</div>
    ${row(button('counted', 'Save it', { id: m.id, kind: 'primary', pic: 'check' }), asked ? '' : button('never-mind', 'Never mind'))}`;
}
/** What was filled in there: { row }, or { at, text } as in readAsked. */
export function readCounts(m, { field, number }) {
  const { group } = progressOf(m, m.askedAt || m.createdAt), f = k => `count-${m.id}-${k}`, row = { note: field(f('note')) };
  const seen = Object.keys(COURSE).filter(k => COURSE[k].ask).map(k => [k, field(f(k))]).filter(([, is]) => is);
  if (seen.length) row.seen = Object.fromEntries(seen);
  for (const k of ['asked', 'yes', 'paid', 'in', 'out', 'size']) {
    const text = field(f(k)), value = text === '' ? null : number(text);
    if (Number.isNaN(value)) return { at: f(k), text: 'Fill in a number, like 40.' };
    if (value === null && KEYS.includes(k)) return { at: f(k), text: `Fill in how many people ${{ asked: 'you asked', yes: 'did it', paid: 'pay' }[k]}. Nobody is 0.` };
    if (value !== null) row[k] = value;
  }
  try { checkCounts(row, group.name, group.counts); } catch (e) { return { at: f(/came in/.test(e.message) ? 'in' : /went out/.test(e.message) ? 'out' : /there are/.test(e.message) ? 'size' : /paid/.test(e.message) ? 'paid' : / did it/.test(e.message) ? 'yes' : 'asked'), text: e.message }; }
  return { row };
}

/** The group made smaller: who is still in it, what they all need, and how many there are. */
const smallerForm = (m, g) => html`<p>Is it one group, or are they two? They are two when they want to get something else done, when something else bothers them, or when you have to reach them or earn from them in another way.</p><div class="write">${line(`small-${m.id}-name`, 'Who is still in it?', g.name)}${area(`small-${m.id}-same`, 'What do they all need?', g.same || '', { rows: 2, place: 'In their own words' })}${line(`small-${m.id}-size`, 'How many of them are there, about?', '', '', 'numeric')}</div>
    <p class="small mut">Keep the ones who want it most, and for the same thing. The totals stay, so change them when some of those people aren’t in it any more. What the team made for ${quoted(g.name)}, it makes again for them.</p>${row(button('narrow-group', 'Save it', { id: m.id, kind: 'primary', pic: 'check' }), button('never-mind', 'Never mind'))}`;
/** What was filled in there: { change } for made.narrow, or { at, text } as in readAsked. */
export function readSmaller(m, { field, number }) {
  const [name, same, size] = ['name', 'same', 'size'].map(k => field(`small-${m.id}-${k}`)), g = m.beach.groups[m.focus.n], many = size ? number(size) : null;
  if (!name) return { at: `small-${m.id}-name`, text: 'Say who is still in it.' };
  if (!same) return { at: `small-${m.id}-same`, text: 'Say what they all need.' };
  if (Number.isNaN(many)) return { at: `small-${m.id}-size`, text: 'Fill in a whole number, like 14.' };
  try { narrowed(g, { name, same, size: many }, m.beach.groups.filter(x => x !== g).map(x => x.name)); } catch (e) { return { at: `small-${m.id}-${/whole number/.test(e.message) ? 'size' : 'name'}`, text: e.message }; }
  return { change: { name, same, size: many } };
}

/** How far the beachhead is, after what was filled in. */
export function wentText(h) {
  const x = h.made.beachNow();
  return !x ? 'Saved.' : x.won ? `You captured ${quoted(x.group.name)}, completely.${h.made.seeks(h.made.beach()) ? ' The team looks for who comes next.' : ''}` : `Saved. ${sentence(cap(saysOf(x, { you: true })[0]))}`;
}

/* When what was filled in says that these people may not be the ones, the ways out stand in sight. */
const DOUBT = ['nobody', 'still'];

/** On the Today tab: the group the team captures now, what happens there by now, what comes first and what to do about
    it. */
export function beachCard(h, ui) {
  const x = h.made.beachNow();
  if (!x || h.documents.closed()) return '';
  const m = h.made.get(x.id), { currency } = h.policy(), { won, group } = x, [now, todo] = saysOf(x, { you: true }), rings = h.made.rings(), next = rings.find(r => r.state === 'next');
  const asks = k => ui.asking === `${k}:${m.id}`, last = h.made.latest(BEACH), open = !h.stopped() && (last.id === m.id || last.status === 'dropped'), others = standingOf(m).filter(g => !g.here && !g.had), plugged = h.workflow.has(BEACH);
  const pick = others.length && !won ? button('ask', 'Pick another group', { id: `group:${m.id}` }) : '', look = won || !plugged ? '' : button('ask', 'Let the team look for others', { id: `others:${m.id}` });
  const small = button('ask', 'Make this group smaller', { id: `small:${m.id}` });
  const ways = html`${row(x.stage === 'same' ? '' : small, pick, look, button('ask', 'This group is captured', { id: `won:${m.id}`, kind: 'link' }))}${plugged ? '' : plugIn('others')}`;
  /* After a group is captured: nobody is left, the owner went on without the next one, or took the step out. */
  const left = won ? h.made.without(m) : null, after = !won || h.stopped() ? '' : m.alone ? row(button('only-one', 'There is somebody next after all', { id: m.id, n: 'no', kind: 'link' })) : h.made.seeks(m) ? '' : left ? row(button('next-group', 'Let the team look for who comes next', { id: left.id })) : plugIn('who comes next');
  const form = asks('count') ? countForm(m, currency)
    : asks('group') ? html`<div class="write">${choice(`group-${m.id}`, 'Which group do you want to capture first?', '', [['', 'Choose'], ...others.map(g => [String(g.n), `${g.name}: ${low(under(g))}`])])}</div><p class="small mut">What the team made for ${quoted(group.name)}, it makes again for them.</p>${row(button('pick-group', 'Start with them', { id: m.id, kind: 'primary', pic: 'check' }), button('never-mind', 'Never mind'))}`
      : asks('others') ? html`${area(`others-${m.id}`, 'What should be different?', '', { rows: 2, place: 'They like it, but somebody else pays for it.' })}<p class="small mut">You can leave this empty. The team knows what people did.</p>${row(button('other-groups', 'Let the team look', { id: m.id, kind: 'primary' }), button('never-mind', 'Never mind'))}`
        : asks('won') ? html`<p><b>Have you captured ${quoted(group.name)}, completely?</b> Then everybody there who needs this comes to you, and to nobody else.${plugged ? ' The team goes on to the people who come after them.' : ''}</p>${row(button('group-won', plugged ? 'Yes, on to the next' : 'Yes, completely', { id: m.id, kind: 'primary', pic: 'check' }), button('never-mind', 'Not yet'))}`
          : asks('small') ? smallerForm(m, group)
            : asks('only') ? html`<p><b>Is nobody left who needs this and goes somewhere else?</b> Then you are the only one${x.only ? ` in ${low(x.only)}` : ''}, and the team stops looking for who comes next.</p>${row(button('only-one', 'Yes, we are the only one', { id: m.id, n: 'yes', kind: 'primary', pic: 'check' }), button('never-mind', 'Not yet'))}`
              : '';
  const fill = x.again ? '' : button('ask', 'Fill in what you see', { id: `count:${m.id}`, pic: 'numbers' });
  /* The only one: that took every group on the way there, and not just the last. */
  const whole = m.alone && rings.length > 1;
  return html`<section class="card beach"><h2>${m.alone ? 'Your monopoly' : won ? 'You captured your beachhead' : 'Your beachhead'}</h2>
    <div class="held-by">${ringsPicture(rings, x.course, !!m.alone)}${whole ? roadView(rings) : html`<div><b>${group.name}</b>${group.size === null ? '' : html`<span class="mut">${cap(sizeText(group.size))}</span>`}</div>`}</div>
    ${group.same && !whole ? html`<p><b>They all need this:</b> ${sentence(low(group.same))}</p>` : ''}
    ${won ? '' : courseView(x)}
    <h3>${sentence(now)}</h3><p>${left ? 'You went on without a next group, so the team works for everybody now.' : sentence(todo)}</p>
    ${form || (!open ? '' : html`${row(x.stage === 'same' && !x.unseen ? button('ask', 'Make this group smaller', { id: `small:${m.id}` }) : '', fill, won && h.made.seeks(m) ? button('ask', 'Nobody is left', { id: `only:${m.id}` }) : '', button('see', 'See the groups', { tab: 'team', id: m.id, kind: 'link' }))}
      ${won ? '' : DOUBT.includes(x.stage) ? ways : fold(ui, `ways-${m.id}`, 'A smaller group, or another one', ways)}`)}${form ? '' : after}
    ${whole ? '' : html`<p>${sentence(farText(x, currency))}${next ? ` After them: ${low(next.name) === next.name ? next.name : quoted(next.name)}.` : ''}${roadText(x) ? ` ${roadText(x, { you: true })}.` : ''}</p>`}
    <p class="small mut">Beachheading is capturing one small group that all needs the same, completely, and then the next, over and over, until you are the only one: a monopoly.</p></section>`;
}

/** Beside the plan: who comes first, or what that is for a business that doesn't have the step. */
export function besideBeach(h) {
  if (h.stopped()) return '';
  const x = h.made.beachNow(), last = h.made.latest(BEACH), plugged = h.workflow.has(BEACH);
  const go = !last ? null : last.status === 'waiting' ? 'Decide on it' : last.status === 'trying' ? 'Fill in what people did' : null;
  return html`<section class="card"><h2>${x ? 'One group after the other' : 'Who comes first'}</h2>${x ? html`${roadView(h.made.rings(), x.only, x.stage === 'only')}<p>${sentence(saysOf(x, { you: true })[0])}</p>`
    : html`<p>A business that wants everybody wins nobody. Find the smallest group of people who all need the same thing, and capture that one completely. Then the one next to it, over and over, until you are the only one: a monopoly. What people really do says who comes first.</p>`}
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
      ${line(k('name'), 'Who are they?', g.name, i ? '' : 'Parents on one school square')}${line(k('same'), 'What do they all need?', g.same, i ? '' : 'To know what is for dinner tonight')}${line(k('size'), 'How many of them are there, about?', g.size ?? '', i ? '' : '40', 'numeric')}${area(k('say'), 'What do you say to them first?', g.say, { rows: 2 })}</fieldset>`; })}
    <fieldset><legend>Where it goes</legend>${line(f('only'), 'What are you the only one in, once all these groups are yours?', (was || {}).only, 'Dinner plans for busy people')}</fieldset>`;
}
/** What was filled in there: { beach } for made.save, or { at, text }: the field to look at, and why. A group that
    keeps its name keeps what the team wrote about it. */
export function readBeach(step, was, { field, number }) {
  const f = k => `w-${step}-${k}`, yes = field(f('yes')), ask = number(field(f('ask')) || 'x'), least = number(field(f('least')) || 'x'), groups = [], old = was || { groups: [], minutes: null };
  if (!yes) return { at: f('yes'), text: 'Say what you ask them to do.' };
  if (!Number.isInteger(ask) || ask < 1) return { at: f('ask'), text: 'Fill in how many people you ask, like 10.' };
  if (!Number.isInteger(least) || least < 1 || least > ask) return { at: f('least'), text: `Fill in a whole number from 1 to ${ask}.` };
  for (let i = 0; i < GROUPS.max; i++) {
    const [name, same, size, say] = ['name', 'same', 'size', 'say'].map(k => field(f(`${i}-${k}`)));
    if (!name && !same && !size && !say) continue;
    if (!name) return { at: f(`${i}-name`), text: 'Say who they are.' };
    const many = size ? number(size) : null;
    if (many !== null && !(Number.isInteger(many) && many >= ask)) return { at: f(`${i}-size`), text: `Fill in a whole number, and at least ${ask}: that is how many you ask.` };
    if (groups.some(g => sameWords(g.name, name))) return { at: f(`${i}-name`), text: 'This group is there already.' };
    groups.push({ ...(old.groups.find(g => sameWords(g.name, name)) || {}), name, same, size: many, say });
  }
  if (!groups.length) return { at: f('0-name'), text: 'Say who they are.' };
  return { beach: { yes, ask, least, minutes: old.minutes, only: field(f('only')), groups } };
}
