/* The lowest hanging fruit and the beachhead: which small group of people a business can win first, when it
   has won them, and who comes next. It is a step the owner can plug in (workflow.js), in front of the offer
   and the marketing and sales funnel, and what comes after it is made for that one group.

   Starting small comes from "Zero to One" by Peter Thiel with Blake Masters (Crown Business, 2014), chapters
   3, 5, 7, 8, 11 and 13, in our own words and fitted to this harness:
   - begin with a very small market and take a large share of it: rather too small than too big;
   - small isn't nothing: these people exist, are together somewhere, need it badly, and hardly anybody serves
     them. Putting narrow labels on top of each other until you are the only one left doesn't make a market;
   - only when that group is won, go on to the people next to them, a little more of them every time;
   - know where it goes before you start. Trying things out doesn't replace a plan.
   The words aren't in that book. "Beachhead" for the first small market comes from "Crossing the Chasm" by
   Geoffrey Moore (1991).

   The rest is this harness's own. The team only guesses which group hangs lowest. The owner asks a few people
   of each group to take the same small first step, for nothing, and fills in what they did. Those numbers
   decide who the beachhead is, when it is won and when it is time for the next group, by the rules in this
   file: never what an agent expects, and never what people say they would do. The plan (PvE) leads: it says
   where the business goes, and what people really do says who comes first. */
import { need, clean, list, money, and, plural, sentence, timeText } from './util.js';
import { MAX_MINUTES, amountsIn, low } from './leverage.js';
import { sameWords } from './model.js';
import { checkCopy } from './rules.js';
import { twoProportion } from './stats.js';

/** The step of the workflow that finds one. */
export const BEACH = 'beachhead';

export const AIM = 'Which small group of people can this business win first, now and with what is there already, and who comes after them?';

/** What makes a group hang low, each with what to find out about it. */
export const SIGNS = {
  need: { name: 'They need it now', ask: 'What do they run into this week, how often, and what does it cost them?' },
  reach: { name: 'You can reach them for nothing', ask: 'Where are they together, and how do you talk to them there without paying for it?' },
  open: { name: 'Nobody serves them well', ask: 'What do they use now, what is wrong with it for them, and who else is after them?' },
  pay: { name: 'They decide and pay themselves', ask: 'Who says yes and who pays, and does anybody else have to agree?' },
  ready: { name: 'You can help them this month', ask: 'What is there already that helps them, and what would still have to be made?' },
};
/** How a sign stands, and what it counts for. */
export const MARKS = { yes: { name: 'Yes', points: 2 }, partly: { name: 'Partly', points: 1 }, no: { name: 'No', points: 0 } };
/** How a group hangs, as long as the team can only guess. */
export const HANGS = { low: 'Hangs low', middle: 'Hangs halfway', high: 'Hangs high' };

/** The text beside the groups. */
export const BEACH_PARTS = ['Why this group first', 'How you ask them, for nothing', 'How the team wins the whole group', 'Where it goes from there', 'What waits until then'];
const ASK_PART = BEACH_PARTS[1];

/** Where to look for a group. In every meeting each agent starts somewhere else, by turns, so that the team can
    choose from groups that really differ. */
export const BEACH_SIDES = {
  here: { name: 'Who comes already', what: 'Start from the people who came, asked, stayed or paid by themselves, and the ones who nearly did. What do they have in common that the others don’t?' },
  makes: { name: 'Who makes do', what: 'Start from people who solve it already with something clumsy: a list on paper, a group chat, an evening of their own, or somebody they pay for it. That shows it is worth something to them.' },
  place: { name: 'Who is together', what: 'Start from places, hours, clubs and chats where people with this problem are together already, and where the owner can be this week.' },
  moment: { name: 'Who has a date', what: 'Start from people for whom something changes soon: a move, a season, an inspection, a first day at work. They need it now, and not some day.' },
  left: { name: 'Who is left out', what: 'Start from people who can’t use what everybody else uses, so that nobody serves them. Some of them decide for everybody around them, like the one at the table who can’t eat what the others eat.' },
  quiet: { name: 'What nobody says', what: 'Start from something that everybody in this trade finds normal, and that people only tell when somebody asks how their day went.' },
};

/** What to ask of a group, before the owner asks the people in it. */
export const BEACH_QUESTIONS = [
  'Do these people really exist together, or are they a few labels on top of each other?',
  'Can the owner name one of them, and talk to that one this week?',
  'Is it clearly better for them than what they use now, in the one thing they care about most?',
  'Is the group small enough that they hear about it from each other?',
  'Is this the right moment for them, or some day?',
  'Who is next to them, wants nearly the same, and listens to them?',
];

/** How many groups to lay side by side, and how many people a group has at most: more than that is a market, and a
    market is won one group at a time. */
export const GROUPS = { min: 2, max: 4 };
export const MAX_SIZE = 5000;
/** How many people of each group the owner asks, and the smallest part of them that has to take the first step. */
export const ASK = { min: 5, max: 30, usual: 10 };
export const LEAST = 0.2;
/** Which part of the group has to pay before the beachhead is won. It has to earn money by then too. */
export const WON = 0.25;
export const MAX_NEXT = 3;

const DAY = 86400000;
/* Nobody new paid for this long: it stands still. */
const STILL = 28 * DAY;
/* The numbers of the beachhead are filled in again after this long. */
const COUNT_AGAIN = 7 * DAY;
/* A difference between two groups that chance shows more often than 1 time in 10 is no clear difference. */
const CLEAR = 1.65;

const numeric = x => (typeof x === 'string' && x.trim() && Number.isFinite(Number(x)) ? Number(x) : x);
const empty = x => x == null || x === '';
const whole = x => Number.isInteger(x) && x >= 0;
const cents = x => Math.round(x * 100) / 100 + 0;
const count = x => x.toLocaleString('en-US');
const bare = text => String(text).replace(/[.!?]$/, '');
const sayMoney = (x, currency) => money(x, currency, Number.isInteger(x) ? 0 : 2);
/* What people think, or say they would do. Only what they do counts. */
const OPINION = /\bwould\s+(?:\w+\s+)?(?:use|buy|pay|like|want|try|order|join)\b|\b(?:is|are|be|seems?) interested\b|\b(?:like|love)s? (?:it|the idea)\b|\bthinks? (?:it|that)\b|\bzou(?:den)?\b.{0,20}\b(?:kopen|betalen|gebruiken|willen)\b|\bgeïnteresseerd\b|\bvind(?:t|en) het\b/i;

/* ---- checking a sheet ---- */

/** Where an agent starts: the place in the team and the times the step was done before give each another one. */
export const sideFor = (place, times = 0) => Object.keys(BEACH_SIDES)[(Math.max(0, place) + times) % Object.keys(BEACH_SIDES).length];

const markOf = x => { const v = x === true ? 'yes' : x === false ? 'no' : clean(x, 20).toLowerCase(); return Object.keys(MARKS).find(k => k === v || MARKS[k].name.toLowerCase() === v) || ''; };

function checkSigns(raw, name, owner) {
  const given = raw && typeof raw === 'object' ? raw : {}, out = {};
  for (const [id, s] of Object.entries(SIGNS)) {
    const x = given[id] && typeof given[id] === 'object' ? given[id] : { is: given[id] }, is = markOf(x.is), why = clean(x.why, 300);
    need(is || (owner && empty(x.is)), `Say of “${name}” whether this is so: ${low(s.name)}. signs.${id} is { is, why }, and is is yes, partly or no.`);
    need(owner || why, `Say of “${name}” in signs.${id}.why how you know, or why you think so. ${s.ask}`);
    if (is) out[id] = { is, why };
  }
  return out;
}

/** The groups and the yardstick, checked. yes: the step that counts, something people do and not something they
    say; ask: how many people of each group the owner asks; least: how many of them have to do it. The yardstick is
    the same for all groups and is settled before anybody is asked. minutes: the owner's time for all of it.

    Each group is { name, who, size, source, signs, better, say, next }: who exactly, how many there are and where
    that number comes from, the five signs with why, what makes it clearly better for them, what the owner says to
    them first, and who is next to them. An agent's groups are put in the order in which they hang by their signs,
    the lowest first. before: what became of the groups that people were asked in already, from triedOf. */
export function checkBeach(raw, parts = [], { owner = false, before = [] } = {}) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'The lowest hanging fruit comes with its groups: beach: { yes, ask, least, minutes, groups: [{ name, who, size, source, signs, better, say, next }] }.');
  const m = raw.measure && typeof raw.measure === 'object' ? raw.measure : raw;
  const yes = bare(clean(m.yes, 160)), ask = empty(m.ask) ? ASK.usual : numeric(m.ask), least = empty(m.least) ? Math.ceil(0.3 * ask) : numeric(m.least), minutes = empty(raw.minutes) && owner ? null : numeric(raw.minutes);
  need(yes, 'yes says what counts: one small step that people can take for nothing, like “leave an address and pick a day to start”.');
  need(owner || !OPINION.test(yes), `“${yes}” is what people say, and that counts for nothing. Take something they do, like leaving an address, picking a day or paying.`);
  need(Number.isInteger(ask) && ask >= (owner ? 1 : ASK.min) && ask <= (owner ? 100 : ASK.max), `ask is how many people of each group the owner asks: a whole number from ${owner ? 1 : ASK.min} to ${owner ? 100 : ASK.max}.`);
  need(Number.isInteger(least) && least >= 1 && least <= ask, `least is how many of those ${ask} have to do it: a whole number from 1 to ${ask}.`);
  need(owner || least >= ask * LEAST - 1e-9, `At least ${Math.ceil(ask * LEAST)} of ${ask} have to do it. When fewer people take a step that costs them nothing, the fruit doesn’t hang low.`);
  need(minutes === null || (Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES), `minutes is how long it takes the owner to ask all of them: a whole number up to ${MAX_MINUTES}, one working day. Ask fewer people or fewer groups if it takes longer.`);

  const groups = list(raw.groups).filter(g => g && typeof g === 'object' && clean(g.name)).map(g => {
    const name = bare(clean(g.name, 60)), who = clean(g.who, 300), size = empty(g.size) ? null : numeric(g.size), source = clean(g.source, 200), better = clean(g.better, 300), say = clean(g.say, 600);
    need(owner || who, `Say of “${name}” who exactly they are: who.`);
    need(owner || size !== null, `Say how many people there are in “${name}”: size, about, with where that number comes from in source.`);
    need(size === null || (Number.isInteger(size) && size >= 1), `How many people there are in “${name}” is a whole number.`);
    need(size === null || size >= ask, size !== null && `“${name}” has ${plural(size, 'person', 'people')}, and you ask ${ask}. Take a group with more people, or ask fewer.`);
    need(owner || size <= MAX_SIZE, `“${name}” has ${count(size || 0)} people. That is a market, and nobody wins that in one go: take the part of it that needs this most, at most ${count(MAX_SIZE)} people.`);
    need(owner || source, `Say in source where the number of people in “${name}” comes from: counted, the owner’s own numbers, a public source by its name, or how you guessed it.`);
    const signs = checkSigns(g.signs, name, owner);
    need(owner || better, `Say what makes it clearly better for “${name}” than what they use now: better.`);
    need(owner || say, `Write what the owner says to “${name}” first: say, in a few sentences, ready to use.`);
    const wrong = owner ? [] : checkCopy(say);
    need(!wrong.length, `What the owner says to “${name}”: ${wrong.join(' ')}`);
    const next = list(g.next).map(x => (typeof x === 'string' ? { name: x } : x)).filter(x => x && typeof x === 'object' && clean(x.name)).map(x => ({ name: bare(clean(x.name, 60)), why: clean(x.why, 200) }));
    need(owner || next.length, `Say who is next to “${name}”, wants nearly the same and comes after them: next: [{ name, why }].`);
    need(next.length <= MAX_NEXT, `At most ${MAX_NEXT} groups next to “${name}”: only the nearest.`);
    const paid = owner ? [] : amountsIn((signs.reach || {}).why || '');
    need(!paid.length, `The owner reaches “${name}” for nothing, and signs.reach.why says “${paid[0]}”. Find a place where they are together already.`);
    return { name, who, size, source, signs, better, say, next };
  });
  need(groups.length >= (owner ? 1 : GROUPS.min) && groups.length <= GROUPS.max, owner ? `Take one to ${GROUPS.max} groups, each with a name.` : `Lay ${GROUPS.min} to ${GROUPS.max} groups side by side, so that what people do can choose: groups: [{ name, … }].`);
  groups.forEach((g, i) => need(groups.findIndex(x => sameWords(x.name, g.name)) === i, `“${g.name}” is there twice. Take groups that differ.`));
  if (!owner) {
    const was = groups.map(g => before.find(x => sameWords(x.name, g.name))).find(x => x && ['won', 'high', 'left'].includes(x.state));
    need(!was, was && (was.state === 'won' ? `“${was.name}” is won already. Take people next to them, who want nearly the same.` : was.state === 'left' ? `The owner gave up on “${was.name}”. Take another group.` : `“${was.name}” was asked already: ${low(countsText(was.counts))}. Take another group.`));
    const paid = amountsIn((parts.find(p => p.name === ASK_PART) || {}).text || '');
    need(!paid.length, `Asking them costs nothing, so “${ASK_PART}” names no money, and yours says “${paid[0]}”. What they would pay goes in what the owner says to them.`);
    groups.sort((a, b) => guessOf(a).no - guessOf(b).no || guessOf(b).points - guessOf(a).points);
  }
  return { measure: { yes, ask, least }, minutes, groups };
}

/* ---- how low a group hangs: first a guess, and then what people did ---- */

/** How low a group hangs by its signs: { no, points, of, level }. The fewest signs that are missing count first, and
    then the most points. level is '' when nobody filled the signs in. */
export function guessOf({ signs = {} }) {
  const all = Object.keys(SIGNS).map(k => signs[k]).filter(Boolean), no = all.filter(x => x.is === 'no').length, points = all.reduce((t, x) => t + MARKS[x.is].points, 0), of = Object.keys(SIGNS).length * MARKS.yes.points;
  return { no, points, of, level: !all.length ? '' : !no && points >= 0.8 * of ? 'low' : no <= 1 && points >= 0.5 * of ? 'middle' : 'high' };
}

export const NOBODY = { asked: 0, yes: 0, paid: 0, in: null, out: null };
const FIELDS = ['asked', 'yes', 'paid', 'in', 'out', 'size'];

/** What the owner counted in one group so far, checked: { asked, yes, paid, in, out, size, note }. Everything is a
    total from the start. was: what was filled in before; what is left out stays as it was. size: how many people
    there really are, once the owner knows. note: what people said, without their names. */
export function checkCounts(raw, name, was = NOBODY) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'Fill in what people did: { asked, yes, paid, in, out }.');
  const given = Object.fromEntries(FIELDS.filter(k => !empty(raw[k])).map(k => [k, numeric(raw[k])])), c = { ...NOBODY, ...was, ...given };
  const note = raw.note === undefined ? was.note || '' : clean(raw.note, 1000);
  for (const [k, what] of [['asked', 'How many people you asked'], ['yes', 'How many did it'], ['paid', 'How many paid']]) need(whole(c[k]), `${what} in “${name}” is a whole number, 0 or more.`);
  need(c.yes <= c.asked, `More people did it (${c.yes}) than you asked (${c.asked}) in “${name}”. Count everybody who saw it as asked.`);
  need(c.paid <= c.yes, `More people paid (${c.paid}) than took the first step (${c.yes}) in “${name}”. Whoever pays took that step too, so count them there as well.`);
  for (const [k, what] of [['in', 'came in'], ['out', 'went out']]) need(c[k] === null || (typeof c[k] === 'number' && Number.isFinite(c[k]) && c[k] >= 0), `What ${what} for “${name}” is an amount of money, 0 or more.`);
  need(c.size == null || (Number.isInteger(c.size) && c.size >= Math.max(1, c.asked)), `How many people there are in “${name}” is a whole number, and at least as many as you asked.`);
  return { ...Object.fromEntries(FIELDS.filter(k => c[k] !== undefined).map(k => [k, c[k]])), ...(note ? { note } : {}) };
}

/** What the numbers of one group say, held against what was agreed before anybody was asked:
      low    enough of them did it: it hangs low
      high   too few of them did it, or it can't be enough any more
      more   ask more of them: more says how many
      open   nobody was asked yet
    When more people were asked than agreed, the same part of them has to have done it. */
export function judgeGroup({ ask, least }, { asked, yes } = NOBODY) {
  if (asked <= ask ? yes >= least : yes * ask >= least * asked) return { state: 'low', more: 0 };
  const more = Math.max(0, ask - asked);
  return yes + more < least || !more ? { state: 'high', more: 0 } : { state: asked ? 'more' : 'open', more };
}

/** Every group of a sheet as it stands now: { n, ...group, counts, state, more, guess, here, had }. here: it is the
    beachhead. had: it was, before another group of the sheet: won, or left when the owner gave up on it. size is what
    the owner found out, once that is known. */
export const standingOf = m => m.beach.groups.map((g, n) => {
  const counts = (m.counts || {})[n] || NOBODY, size = counts.size ?? g.size, had = (m.had || []).find(x => x.n === n);
  return { n, ...g, size: size === null ? null : Math.max(size, counts.asked), counts, ...judgeGroup(m.beach.measure, counts), guess: guessOf(g), here: !!m.focus && m.focus.n === n, had: had ? had.what : '' };
});

const share = (g, k) => (g.counts.asked ? g.counts[k] / g.counts.asked : 0);
/* Who paid counts most, and then who took the first step. */
const lower = (a, b) => share(b, 'paid') - share(a, 'paid') || share(b, 'yes') - share(a, 'yes') || a.n - b.n;
const clearly = (a, b, k) => a.counts.asked > 0 && b.counts.asked > 0 && twoProportion(b.counts[k], b.counts.asked, a.counts[k], a.counts.asked).z >= CLEAR;

/** What all groups together say: { open, low, best, close, done }. open: the groups where more people have to be
    asked. low: the ones where enough people did it, the lowest first. close: the second one, when the first isn't
    clearly lower and chance could have decided. done: every group has its answer. */
export function verdictOf(m) {
  const all = standingOf(m).filter(g => !g.had), open = all.filter(g => ['open', 'more'].includes(g.state)), hang = all.filter(g => g.state === 'low').sort(lower), [best = null, second] = hang;
  return { open, low: hang, best, close: second && !clearly(best, second, 'paid') && !clearly(best, second, 'yes') ? second : null, done: !open.length };
}

/** The groups of a sheet from low to high, for whoever looks at them: the beachhead first, then the ones where enough
    people did it, the ones that are still open, the ones that hang too high, and the ones the team is done with. */
export function fromLow(m) {
  const place = g => (g.here ? 0 : g.had ? 4 : { low: 1, more: 2, open: 2, high: 3 }[g.state]);
  return standingOf(m).sort((a, b) => place(a) - place(b) || (place(a) === 1 ? lower(a, b) : a.n - b.n));
}

/* ---- the beachhead ---- */

/* The group the team wins, how many of them have to pay, what it earned, and whether it is won. */
function holdOf(m) {
  const group = standingOf(m)[m.focus.n], { size } = group, { paid, in: got, out } = group.counts;
  const target = size === null ? null : Math.max(1, Math.ceil(size * WON - 1e-9)), profit = got == null && out == null ? null : cents((got || 0) - (out || 0));
  return { group, need: target, paid, profit, won: !!m.won || (target !== null && paid >= target && profit > 0) };
}

/** Whether the group is won: a quarter of them pay and it earns money, or the owner says so. */
export const isWon = m => !!m.focus && holdOf(m).won;

/** Where the beachhead stands, by the owner's numbers, or null while there is none:
      group    the group, as in standingOf
      need     how many of them have to pay before it is won. null: nobody knows how many there are
      paid     how many pay now
      profit   what came in less what went out. null: nobody filled that in
      stage    what the numbers say: one of STAGES */
export function progressOf(m, now) {
  if (!m.focus) return null;
  const x = holdOf(m), { size, counts: { asked } } = x.group, quiet = Date.parse(now) - Date.parse(m.moved || m.focus.at) >= STILL;
  /* People who took the first step a moment ago still have to get the chance to pay. */
  const since = quiet || asked > m.focus.asked;
  const stage = x.won ? 'won'
    : x.need !== null && x.paid >= x.need ? (x.profit === null ? 'money' : 'loss')
      : size !== null && asked >= size && since ? 'all'
        : !x.paid ? (size !== null && asked * 2 >= size && since ? 'nobody' : quiet ? 'still' : 'first')
          : size === null ? 'size' : quiet ? 'still' : x.profit !== null && x.profit <= 0 ? 'costs' : 'on';
  return { ...x, stage };
}

/** Whether it is time to fill in the numbers of the beachhead again. */
export const countAgain = (m, now) => !!m.focus && Date.parse(now) - Date.parse(m.askedAt || m.focus.at) >= COUNT_AGAIN;

/** What became of every group that people were asked in, over all sheets, the newest word on each: [{ name, state,
    counts, yes }]. yes: what counted. state: now (the beachhead), won, left (the owner gave up on it), or low, high
    and more as in judgeGroup. */
export function triedOf(sheets) {
  const out = [];
  for (const m of sheets.filter(x => x.beach)) {
    for (const g of standingOf(m)) {
      const state = g.here ? (isWon(m) ? 'won' : m.status === 'in_use' ? 'now' : 'left') : g.had || g.state;
      if (!g.here && !g.had && !g.counts.asked) continue;
      const at = out.findIndex(x => sameWords(x.name, g.name));
      out.splice(at < 0 ? out.length : at, at < 0 ? 0 : 1, { name: g.name, state, counts: g.counts, yes: m.beach.measure.yes });
    }
  }
  return out;
}

/** What of the numbers so far goes for a new sheet: the same group, asked for the same step. */
export const carriedCounts = (beach, tried) => Object.fromEntries(beach.groups.map((g, n) => [n, tried.find(x => sameWords(x.name, g.name) && sameWords(x.yes, beach.measure.yes))])
  .filter(([, x]) => x && x.counts.asked).map(([n, x]) => [n, x.counts]));

/** The groups that were won, one after the other, the one the team wins now and who may come next: [{ name, size,
    paid, state, id }], with state won, now or next. */
export function ringsOf(sheets) {
  const held = sheets.filter(m => m.beach && m.focus), last = held.filter(m => m.status === 'in_use' || isWon(m)).pop();
  const rings = held.flatMap(m => {
    const all = standingOf(m), ring = (g, state) => ({ id: m.id, name: g.name, size: g.size, paid: g.counts.paid, state });
    return [...(m.had || []).filter(x => x.what === 'won').map(x => ring(all[x.n], 'won')), ...(isWon(m) ? [ring(all[m.focus.n], 'won')] : m.status === 'in_use' ? [ring(all[m.focus.n], 'now')] : [])];
  });
  const asked = sheets.filter(m => m.beach && ['waiting', 'trying'].includes(m.status)).pop();
  const next = asked ? asked.beach.groups : last ? last.beach.groups[last.focus.n].next : [];
  return [...rings, ...next.filter(x => !rings.some(r => sameWords(r.name, x.name))).slice(0, 1).map(x => ({ name: x.name, state: 'next' }))];
}

/* ---- in words ---- */

/** What counts, and how often: "Ask 10 of each group. A group hangs low when at least 3 of them do this: leave an
    address". one: there is only one group. */
export const yardText = ({ yes, ask, least }, one = false) => `Ask ${count(ask)} ${one ? 'of them' : 'of each group'}. ${one ? 'It' : 'A group'} hangs low when at least ${count(least)} of them ${least === 1 ? 'does' : 'do'} this: ${low(yes)}`;

/** What people did: "4 of 10 did it, and 1 paid". */
export const countsText = ({ asked, yes, paid }) => (!asked ? 'Nobody was asked yet' : `${count(yes)} of ${count(asked)} did it${paid ? `, and ${count(paid)} paid` : ''}`);

/** What a group's numbers mean, held against what was agreed. */
export function groupText(g, { ask, least }, { you = false } = {}) {
  const had = g.counts.asked > ask ? `${count(least)} of every ${count(ask)}` : count(least), did = countsText(g.counts);
  if (g.here) return `${did}. This is the beachhead`;
  if (g.had) return `${did}. ${g.had === 'won' ? 'This group is won' : `${you ? 'You' : 'The owner'} gave up on this group`}`;
  return { open: `Ask ${count(ask)} of them`, more: `${did}. Ask ${count(g.more)} more`, low: `${did}. That is enough: it had to be ${had}`, high: `${did}. That is too few: it had to be ${had}` }[g.state];
}

/** What came of asking people in all groups, in a few sentences: who the beachhead is, or that no group hangs low. */
export function verdictText(m) {
  const { best, close, done } = verdictOf(m), picked = m.focus ? standingOf(m)[m.focus.n] : best, names = standingOf(m).filter(g => g.counts.asked).map(g => `“${g.name}”: ${low(countsText(g.counts))}`).join('; ');
  if (!picked) return done ? `No group hangs low. ${names}.` : `Not everybody was asked yet${names ? `. ${names}` : ''}.`;
  const other = close && [best, close].find(g => g.n !== picked.n);
  return `The beachhead is “${picked.name}”: ${low(countsText(picked.counts))}.${m.focus && m.focus.by === 'owner' ? ' The owner picked it.' : ''}${other ? ` “${other.name}” is so close that it can be chance: ${low(countsText(other.counts))}.` : ''}`;
}

/** How many there are: "about 40 people". '' while nobody knows. */
export const sizeText = size => (size == null ? '' : `about ${plural(size, 'person', 'people')}`);

/** How many of them pay, and how many it takes: "4 people pay, and it takes 10 to win this group". */
export const payText = ({ need: target, paid }) => `${paid ? plural(paid, 'person pays', 'people pay') : 'Nobody pays yet'}${target === null ? '' : `, and it takes ${count(target)} to win this group`}`;

/** How far the beachhead is: "4 people pay, and it takes 10 to win this group. It earned €38 so far". */
export function farText(p, currency) {
  const { profit } = p;
  return `${payText(p)}. ${profit === null ? 'Nobody filled in the money yet' : profit > 0 ? `It earned ${sayMoney(profit, currency)} so far` : profit < 0 ? `It cost ${sayMoney(-profit, currency)} more than it brought in` : 'It earned nothing so far'}`;
}

/** What the numbers of the beachhead say, and what to do now. The same numbers always give the same advice. */
export const STAGES = {
  first: ['Nobody pays yet', 'Win the first one by hand. Help them yourself if that is what it takes, and ask what nearly stopped them'],
  nobody: ['Half of them were asked, and nobody pays', 'These people aren’t your beachhead. Pick another group, or let the team look for one'],
  on: ['Somebody new paid in the last four weeks', 'Stay with this group, and leave the others alone until enough of them pay'],
  costs: ['It doesn’t earn more than it costs yet', 'Find out what each of them costs you before you win more of them'],
  still: ['Nobody new paid for four weeks', 'Ask three who said no what stops them. When that changes nothing, pick another group or let the team look for one'],
  size: ['Nobody knows how many of them there are', 'Find out how many there are, because the group is won when a quarter of them pay'],
  money: ['Enough of them pay', 'Fill in what came in and what went out: the group is won when it earns money too'],
  loss: ['Enough of them pay, and it doesn’t earn money yet', 'Put that right first. More people, or another group, would only make the loss bigger'],
  all: ['All of them were asked, and too few pay', 'Take what worked to another group, or let the team look for one'],
  won: ['This group is won', 'Go on to the people next to them, and take what worked along'],
};

/** How the beachhead stood when the facts of a pit stop were kept: who they are, what they did and how far it is. */
export const holdText = ({ id, name, size, counts, won, ...far }, currency) => `The team wins one small group first: “${name}”${size === null ? '' : `, ${sizeText(size)}`} (${id}). ${sentence(countsText(counts))} ${sentence(farText(far, currency))}${won > (far.stage === 'won' ? 1 : 0) ? ` Won before that: ${plural(won - (far.stage === 'won' ? 1 : 0), 'group')}.` : ''}`;

/** What the team found, or the beachhead it wins, in a few sentences, for whoever builds on it. */
export function beachText(m, currency, now) {
  const p = m.focus ? progressOf(m, now) : null, { measure, groups } = m.beach, one = groups.length === 1;
  if (!p) return `${one ? 'One group' : `${plural(groups.length, 'group')}, the lowest first`}: ${and(standingOf(m).map(g => `“${g.name}”${g.counts.asked ? ` (${low(countsText(g.counts))})` : g.guess.level ? ` (${low(HANGS[g.guess.level])})` : ''}`))}. ${sentence(yardText(measure, one))}`;
  return `The beachhead is “${p.group.name}”${p.group.size === null ? '' : `, ${sizeText(p.group.size)}`}. ${p.group.who ? `${sentence(p.group.who)} ` : ''}The first step they were asked to take: ${sentence(low(measure.yes))} ${sentence(countsText(p.group.counts))} ${sentence(p.stage === 'won' ? `This group is won: ${low(farText(p, currency))}` : farText(p, currency))}`;
}

/** The beachhead for whoever makes something for them: who they are, why they need it now, what they use now, what makes
    it clearly better, and what they said themselves. */
export function aimText(m, currency, now) {
  const { group: g } = progressOf(m, now), why = k => (g.signs[k] && g.signs[k].why ? bare(g.signs[k].why) : '');
  return [beachText(m, currency, now), ...[['They need it now', why('need')], ['What they have now', why('open')], ['What makes it clearly better for them', g.better && bare(g.better)], ['Where to reach them', why('reach')], ['They said', g.counts.note && `“${bare(g.counts.note)}”`]]
    .filter(([, text]) => text).map(([what, text]) => `${what}: ${low(text)}.`)].join(' ');
}

/** One group in lines: [what, text]. */
export const groupLines = g => [
  ...(g.who ? [['Who exactly', g.who]] : []),
  ...(g.size == null ? [] : [['How many there are', `About ${count(g.size)}${g.source ? `. ${bare(g.source)}` : ''}`]]),
  ...Object.entries(SIGNS).filter(([k]) => g.signs[k]).map(([k, s]) => [s.name, `${MARKS[g.signs[k].is].name}${g.signs[k].why ? `. ${bare(g.signs[k].why)}` : ''}`]),
  ...(g.better ? [['What makes it clearly better for them', g.better]] : []),
  ...(g.say ? [['What to say first', `“${g.say}”`]] : []),
  ...(g.next.length ? [['Who comes after them', g.next.map(x => (x.why ? `${x.name}: ${low(bare(x.why))}` : x.name)).join('; ')]] : []),
];

/** How a group hangs by now, on one line: what the team thinks as long as nobody was asked, and then what people did. */
export const hangText = (g, measure, { you = false, draft = false } = {}) => `${g.state === 'open' && !g.here && !g.had && g.guess.level ? `${HANGS[g.guess.level]}, ${draft ? 'whoever wrote this thinks' : 'the team thinks'}. ` : ''}${groupText(g, measure, { you })}`;

/** What a sheet says beside its text, a line for each thing: [what, text]. you: the owner reads it. draft: nobody
    stands behind it yet but the one who wrote it. groups: false leaves the groups out, for whoever shows them in
    another way. */
export function beachLines(m, currency, now, { you = false, draft = false, groups = true } = {}) {
  if (!m.beach) return [];
  const { measure, minutes } = m.beach, p = m.focus ? progressOf(m, now) : null;
  return [
    ...(p ? [['The beachhead', p.group.name], ['How far it is', farText(p, currency)], ['What the numbers say', STAGES[p.stage][0]], ['What to do now', STAGES[p.stage][1]]] : []),
    ['What counts', `${measure.yes}. ${you ? 'You ask' : 'The owner asks'} ${count(measure.ask)} people of each group, and at least ${count(measure.least)} of them have to do it`],
    ['What asking them costs', `${sayMoney(0, currency)}${minutes ? `, and about ${timeText(minutes)} of ${you ? 'your' : 'the owner’s'} time` : ''}`],
    ...(groups ? standingOf(m) : []).flatMap(g => [
      [`Group ${g.n + 1}`, `${g.name}. ${hangText(g, measure, { you, draft })}${g.counts.note ? `. They said: “${bare(g.counts.note)}”` : ''}`],
      ...groupLines(g).map(([what, text]) => [`  ${what}`, text]),
    ]),
  ];
}

/** What people did in the groups that were asked before, a sentence for each. '' when nobody was asked. */
export const triedText = tried => tried.map(x => `“${x.name}”: ${low(countsText(x.counts))} (${low(x.yes)})${{ won: ', and that group is won', now: ', and that is the beachhead now', left: ', and the owner gave up on them', high: ', which is too few', low: ', which is enough', more: ', and not enough of them were asked yet' }[x.state]}${x.counts.note ? `. They said: “${bare(x.counts.note)}”` : ''}.`).join(' ');

/** How to find the lowest hanging fruit, as text for an agent or the command line. */
export function beachMethod() {
  return [
    AIM,
    '', 'Rather too small than too big. A few dozen people who need it badly are worth more than a thin slice of a big market: they are near each other, they tell each other, and hardly anybody is after them.',
    '', 'What makes a group hang low. Say yes, partly or no of each, and why:', ...Object.entries(SIGNS).map(([id, s]) => `- ${id}, ${low(s.name)}: ${s.ask}`),
    '', 'Where to look. Groups from the same place look alike, so start somewhere else than the others:', ...Object.entries(BEACH_SIDES).map(([id, s]) => `- ${id}, ${low(s.name)}: ${s.what}`),
    '', 'To judge a group:', ...BEACH_QUESTIONS.map(x => `- ${x}`),
    '', 'How it is decided:',
    '- All groups get the same yardstick, before anybody is asked: one small step that people can take for nothing, and how many of the people asked have to take it. What they say about it counts for nothing.',
    '- The owner asks them one by one, where that is allowed. No bulk mail, no bought lists, no accounts under another name, and a no is a no.',
    '- Who paid counts most, and then who took the first step. The group where that is the largest part is the beachhead. When no group hangs low, the team looks for others.',
    '- The team wins that one group before it goes on. It is won when a quarter of them pay and it earns money. Then come the people next to them, who want nearly the same, and a little more of them every time.',
    '- Never pick a group because it can’t say no or is in trouble, and never by health, belief or origin.',
    '- The plan says where the business goes. What people really do says who comes first, and when it is time for the next group.',
  ].join('\n');
}
