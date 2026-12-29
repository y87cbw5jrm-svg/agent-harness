/* The lowest hanging fruit and beachheading. The lowest hanging fruit is the minimum viable segment that is
   easiest to capture now: the smallest group of people who all need the same thing. Beachheading is capturing
   that group completely, and then the one next to it, over and over, until the business is the only one. It is a
   step the owner can plug in (workflow.js), in front of the offer and the marketing and sales funnel, and what
   comes after it is made for that one group.

   Where it comes from, in our own words and fitted to this harness:
   - "Zero to One" by Peter Thiel with Blake Masters (Crown Business, 2014), chapters 3, 5, 7, 8, 11 and 13: begin
     with a very small market and take all of it, go on to the people next to them step by step, and end as the
     only one. These people exist, are together somewhere, need it badly, and hardly anybody serves them: putting
     narrow labels on top of each other doesn't make a market. And know where it goes before you start.
   - Startup Secrets by Michael Skok, taught at the Harvard innovation lab: the minimum viable segment. Everybody in
     it has the same need, it is as small as possible, a first version can succeed there, and its people talk to each
     other. Break a group down until that is so.
   - Startup School by Y Combinator. Gustaf Alströmer: people who come back say most about whether it fits, and
     growth comes after that. Michael Seibel and Dalton Caldwell: it takes several things together, and never one
     number. Max Kolysh: the people you know are the lowest hanging fruit. And Paul Graham: win the first ones by
     hand.
   - "Crossing the Chasm" by Geoffrey Moore (1991), for the word beachhead.
   What the one thing is that such a group needs, looked at from every side, is in needs.js.

   The rest is this harness's own. The team only guesses which group hangs lowest. The owner asks a few people
   of each group to take the same small first step, for nothing, and fills in what they did. That decides who the
   beachhead is. When it is captured isn't a number: it is what these people do, in the order of COURSE below. They
   all need the same, they pay and something is left, they come back, new ones come by themselves, one brings the
   next, and in the end everybody who needs this comes to this business. The owner sees that happen and fills it in:
   never what an agent expects, and never what people say they would do. The plan (PvE) leads: it says where the
   business goes, and what people really do says who comes first. */
import { need, clean, list, money, and, plural, sentence, timeText } from './util.js';
import { MAX_MINUTES, amountsIn, low } from './leverage.js';
import { sameWords } from './model.js';
import { NEED, TALK, askFirst, carriedNeed, checkNeed, keptText, needLines, needMethod, needOf, needShort, needText } from './needs.js';
import { checkCopy } from './rules.js';
import { twoProportion } from './stats.js';

/** The step of the workflow that finds one. */
export const BEACH = 'beachhead';

export const AIM = 'Which minimum viable segment can this business capture first, now and with what is there already, and which one comes next?';
/** What the two words mean, for whoever reads about them for the first time. */
export const SEGMENT = 'A minimum viable segment is the smallest group of people who all need the same thing';
export const BEACHHEADING = 'Beachheading is capturing one such group completely, and then the one next to it, over and over, until you are the only one: a monopoly';

/** What makes a group hang low, each with what to find out about it. */
export const SIGNS = {
  need: { name: 'They need it now', ask: 'What do they run into this week, how often, and what does it cost them?' },
  reach: { name: 'You can reach them for nothing', ask: 'Whom of them does the owner know already, where are they together, and how do you talk to them there without paying for it?' },
  open: { name: 'Nobody serves them well', ask: 'What do they use now, what is wrong with it for them, and who else is after them?' },
  pay: { name: 'They decide and pay themselves', ask: 'Who says yes and who pays, and does anybody else have to agree?' },
  ready: { name: 'You can help them this month', ask: 'What is there already that helps them, and how little would still have to be made before the first one is helped?' },
  tell: { name: 'They tell each other', ask: 'Do they know and speak each other, so that one of them brings the next?' },
};
/** How a sign stands, and what it counts for. */
export const MARKS = { yes: { name: 'Yes', points: 2 }, partly: { name: 'Partly', points: 1 }, no: { name: 'No', points: 0 } };
/** How a group hangs, as long as the team can only guess. */
export const HANGS = { low: 'Hangs low', middle: 'Hangs halfway', high: 'Hangs high' };

/** The text beside the groups. */
export const BEACH_PARTS = ['Why this group first', 'How you ask them, for nothing', 'How the team captures the whole group', 'Where it goes from there', 'What waits until then'];
/** What one of those was called before December 2026, in what was saved or written down then. */
export const PART_WAS = { 'How the team wins the whole group': BEACH_PARTS[2] };
const ASK_PART = BEACH_PARTS[1];

/** Where to look for a group. In every meeting each agent starts somewhere else, by turns, so that the team can
    choose from groups that really differ. */
export const BEACH_SIDES = {
  known: { name: 'Who you know already', what: 'Start from people the owner knows and who run into this, and from the people those know. Nobody is easier to talk to this week. Friends say nice things, so only what they do counts.' },
  here: { name: 'Who comes already', what: 'Start from the people who came, asked, stayed or paid by themselves, and the ones who nearly did. What do they have in common that the others don’t?' },
  makes: { name: 'Who makes do', what: 'Start from people who solve it already with something clumsy: a list on paper, a group chat, an evening of their own, or somebody they pay for it. That shows it is worth something to them.' },
  place: { name: 'Who is together', what: 'Start from places, hours, clubs and chats where people with this problem are together already, and where the owner can be this week.' },
  moment: { name: 'Who has a date', what: 'Start from people for whom something changes soon: a move, a season, an inspection, a first day at work. They need it now, and not some day.' },
  left: { name: 'Who is left out', what: 'Start from people who can’t use what everybody else uses, so that nobody serves them. Some of them decide for everybody around them, like the one at the table who can’t eat what the others eat.' },
  quiet: { name: 'What nobody says', what: 'Start from something that everybody in this trade finds normal, and that people only tell when somebody asks how their day went.' },
};

/** What to ask of a group, before the owner asks the people in it. */
export const BEACH_QUESTIONS = [
  'Does everybody in it need the same thing, so that one first version helps them all? If not, make the group smaller until they do.',
  'Does it matter to them, do they mind it now, does nothing they have solve it, and is it worth something to them?',
  'Do these people really exist together, or are they a few labels on top of each other?',
  'Can the owner name one of them, and talk to that one this week?',
  'Is it clearly better for them than what they use now, in the one thing they care about most?',
  'Is the group small enough to capture completely, and do they hear about it from each other?',
  'Is this the right moment for them, or some day?',
  'Who is next to them, wants nearly the same, and listens to them?',
];

/** How many groups to lay side by side, and how many people a group has at most: more than that is a market, and a
    market is captured one group at a time. */
export const GROUPS = { min: 2, max: 4 };
export const MAX_SIZE = 5000;
/** How many people of each group the owner asks, and the smallest part of them that has to take the first step. */
export const ASK = { min: 5, max: 30, usual: 10 };
export const LEAST = 0.2;
export const MAX_NEXT = 3;

/** What has to happen in the group before it is captured completely, in the order in which it comes: the stretch of
    the way it belongs to, what the owner looks at, and what helps to see it. Nobody asks about pay: that follows
    from the owner's numbers. */
export const STRETCHES = { fit: 'Product market fit', organic: 'Organic growth', viral: 'Viral growth', whole: 'Captured completely' };
export const COURSE = {
  same: { of: 'fit', name: 'They all need the same', ask: 'Do they all need it for the same thing?', look: 'One thing then helps them all.' },
  pay: { of: 'fit', name: 'They pay, and something is left', ask: '', look: 'This follows from what you fill in below.' },
  back: { of: 'fit', name: 'They come back by themselves', ask: 'Do they come back without you reminding them?', look: 'As often as fits it: every day, every week or once a year. What they do says more than what they tell you.' },
  come: { of: 'organic', name: 'New ones come by themselves', ask: 'Do new ones come without you asking them or paying for it?', look: 'They saw it, heard of it or looked for it themselves.' },
  tell: { of: 'viral', name: 'One brings the next', ask: 'Does one of them bring the next?', look: 'Ask every new one who told them.' },
  whole: { of: 'whole', name: 'Everybody who needs this comes to this business', you: 'Everybody who needs this comes to you', ask: 'Does everybody in this group who needs this come to you, and to nobody else?', look: 'Think of the ones who aren’t with you yet. What do they use now?' },
};
/** How each of those stands. */
export const SEEN = { yes: 'Yes', some: 'Some do', no: 'Not yet' };
/* Before December 2026 a group was won when this part of it paid and it earned money. What was won that way stays won. */
const BEFORE = 0.25;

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
    the same for all groups and is settled before anybody is asked. minutes: the owner's time for all of it. only:
    where it goes, group by group: what this business is the only one in, in the end.

    Each group is { name, who, same, need, size, source, signs, better, say, next }: who exactly, the one thing they
    all need, that need from every side as in needs.js, how many there are and where that number comes from, the signs
    with why, what makes it clearly better for them, what the owner says to them first, and who is next to them. An agent's groups are put in the order in which
    they hang by their signs, the lowest first. before: what became of the groups that people were asked in already,
    from triedOf. */
export function checkBeach(raw, parts = [], { owner = false, before = [] } = {}) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'The lowest hanging fruit comes with its groups: beach: { yes, ask, least, minutes, only, groups: [{ name, who, same, need, size, source, signs, better, say, next }] }.');
  const m = raw.measure && typeof raw.measure === 'object' ? raw.measure : raw;
  const yes = bare(clean(m.yes, 160)), ask = empty(m.ask) ? ASK.usual : numeric(m.ask), least = empty(m.least) ? Math.ceil(0.3 * ask) : numeric(m.least), minutes = empty(raw.minutes) && owner ? null : numeric(raw.minutes);
  need(yes, 'yes says what counts: one small step that people can take for nothing, like “leave an address and pick a day to start”.');
  need(owner || !OPINION.test(yes), `“${yes}” is what people say, and that counts for nothing. Take something they do, like leaving an address, picking a day or paying.`);
  need(Number.isInteger(ask) && ask >= (owner ? 1 : ASK.min) && ask <= (owner ? 100 : ASK.max), `ask is how many people of each group the owner asks: a whole number from ${owner ? 1 : ASK.min} to ${owner ? 100 : ASK.max}.`);
  need(Number.isInteger(least) && least >= 1 && least <= ask, `least is how many of those ${ask} have to do it: a whole number from 1 to ${ask}.`);
  need(owner || least >= ask * LEAST - 1e-9, `At least ${Math.ceil(ask * LEAST)} of ${ask} have to do it. When fewer people take a step that costs them nothing, the fruit doesn’t hang low.`);
  need(minutes === null || (Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES), `minutes is how long it takes the owner to ask all of them: a whole number up to ${MAX_MINUTES}, one working day. Ask fewer people or fewer groups if it takes longer.`);
  const only = bare(clean(raw.only, 200));
  need(owner || only, 'Say in only where this goes, group by group: what this business is the only one in, once all of them are its own. One sentence, the way the owner would say it.');

  const groups = list(raw.groups).filter(g => g && typeof g === 'object' && clean(g.name)).map(g => {
    const name = bare(clean(g.name, 60)), who = clean(g.who, 300), same = bare(clean(g.same, 200)), size = empty(g.size) ? null : numeric(g.size), source = clean(g.source, 200), better = clean(g.better, 300), say = clean(g.say, 600);
    need(owner || who, `Say of “${name}” who exactly they are: who.`);
    need(owner || same, `Say of “${name}” the one thing that everybody in it needs, the way they would say it: same. When it takes two, they are two groups: take the smaller one in which everybody needs the same.`);
    const sides = checkNeed(g.need, name, { owner });
    need(owner || size !== null, `Say how many people there are in “${name}”: size, about, with where that number comes from in source.`);
    need(size === null || (Number.isInteger(size) && size >= 1), `How many people there are in “${name}” is a whole number.`);
    need(size === null || size >= ask, size !== null && `“${name}” has ${plural(size, 'person', 'people')}, and you ask ${ask}. Take a group with more people, or ask fewer.`);
    need(owner || size <= MAX_SIZE, `“${name}” has ${count(size || 0)} people. That is a market, and nobody captures that in one go: take the part of it where everybody needs the same and needs it most, at most ${count(MAX_SIZE)} people.`);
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
    return { name, who, ...(same ? { same } : {}), ...(sides ? { need: sides } : {}), size, source, signs, better, say, next };
  });
  need(groups.length >= (owner ? 1 : GROUPS.min) && groups.length <= GROUPS.max, owner ? `Take one to ${GROUPS.max} groups, each with a name.` : `Lay ${GROUPS.min} to ${GROUPS.max} groups side by side, so that what people do can choose: groups: [{ name, … }].`);
  groups.forEach((g, i) => need(groups.findIndex(x => sameWords(x.name, g.name)) === i, `“${g.name}” is there twice. Take groups that differ.`));
  if (!owner) {
    const was = groups.map(g => before.find(x => sameWords(x.name, g.name))).find(x => x && ['won', 'high', 'left'].includes(x.state));
    need(!was, was && (was.state === 'won' ? `“${was.name}” is captured already. Take people next to them, who need nearly the same.` : was.state === 'left' ? `The owner gave up on “${was.name}”. Take another group.` : `“${was.name}” was asked already: ${low(countsText(was.counts))}. Take another group.`));
    const paid = amountsIn((parts.find(p => p.name === ASK_PART) || {}).text || '');
    need(!paid.length, `Asking them costs nothing, so “${ASK_PART}” names no money, and yours says “${paid[0]}”. What they would pay goes in what the owner says to them.`);
    groups.sort((a, b) => guessOf(a).no - guessOf(b).no || guessOf(b).points - guessOf(a).points);
  }
  return { measure: { yes, ask, least }, minutes, ...(only ? { only } : {}), groups };
}

/* ---- how low a group hangs: first a guess, and then what people did ---- */

/** How low a group hangs by its signs: { no, points, of, level }. The fewest signs that are missing count first, and
    then the most points. level is '' when nobody filled the signs in. */
export function guessOf({ signs = {} }) {
  /* Whether they tell each other is newer than the other signs, so an older sheet is judged without it. */
  const all = Object.keys(SIGNS).map(k => signs[k]).filter(Boolean), no = all.filter(x => x.is === 'no').length, points = all.reduce((t, x) => t + MARKS[x.is].points, 0), of = (Object.keys(SIGNS).length - (signs.tell ? 0 : 1)) * MARKS.yes.points;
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

/** What the owner saw these people do, checked: for each thing in COURSE the owner looks at yes, some or no. What is
    left out stays as it was. */
export function checkSeen(raw, was = {}) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'Say what you see these people do: { same, back, come, tell, whole }.');
  const given = Object.entries(raw).filter(([, is]) => !empty(is)).map(([k, is]) => {
    need(COURSE[k] && COURSE[k].ask, k === 'pay' ? 'Whether they pay follows from the numbers: fill those in.' : `What you see these people do is one of: ${Object.keys(COURSE).filter(x => COURSE[x].ask).join(', ')}.`);
    const v = clean(is, 20).toLowerCase(), one = Object.keys(SEEN).find(x => x === v || SEEN[x].toLowerCase() === v);
    need(one, `“${COURSE[k].ask}” is answered with yes, some or no.`);
    return [k, one];
  });
  return { ...was, ...Object.fromEntries(given) };
}

/** The group made smaller, checked: its new name, the one thing they all need, and how many there are, once anybody
    knows. What was written about the group as it was goes on, and was says what it was called. */
export function narrowed(g, { name, same, size } = {}, others = []) {
  const now = bare(clean(name, 60)) || g.name, all = bare(clean(same, 200)), many = empty(size) ? null : numeric(size), other = !sameWords(now, g.name);
  need(other || all, 'Say who still belongs to the group, or what they all need.');
  need(!others.some(x => sameWords(x, now)), `“${now}” is there already. Give the smaller group a name of its own.`);
  need(many === null || (Number.isInteger(many) && many >= 1), `How many people there are in “${now}” is a whole number.`);
  return { ...g, name: now, ...(all || g.same ? { same: all || g.same } : {}), ...(other ? { size: many, source: '', was: [...(g.was || []), g.name] } : many === null ? {} : { size: many }) };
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
    beachhead. had: it was, before another group of the sheet: won, or left when the owner gave up on it. size and
    need are what the owner found out, once that is known. */
export const standingOf = m => m.beach.groups.map((g, n) => {
  const counts = (m.counts || {})[n] || NOBODY, size = counts.size ?? g.size, had = (m.had || []).find(x => x.n === n);
  return { n, ...g, need: needOf(g.need, (m.needs || {})[n]), size: size === null ? null : Math.max(size, counts.asked), counts, ...judgeGroup(m.beach.measure, counts), guess: guessOf(g), here: !!m.focus && m.focus.n === n, had: had ? had.what : '' };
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

/** What has happened in the group so far, in the order of COURSE: [{ id, of, name, is }]. is: yes, some or no, or ''
    while nobody looked yet. */
export const courseOf = (seen, paid, profit) => Object.entries(COURSE).map(([id, { of, name }]) => ({ id, of, name, is: id === 'pay' ? (!paid ? 'no' : profit > 0 ? 'yes' : 'some') : (seen || {})[id] || '' }));

/* The group the team captures, how many of them pay, what it earned, what has happened there, and whether it is
   captured completely. */
function holdOf(m) {
  const group = standingOf(m)[m.focus.n], { size } = group, { paid, in: got, out } = group.counts, { seen } = m.focus;
  const profit = got == null && out == null ? null : cents((got || 0) - (out || 0)), course = courseOf(seen, paid, profit);
  const before = !seen && size !== null && paid >= Math.max(1, Math.ceil(size * BEFORE - 1e-9)) && profit > 0;
  return { group, paid, profit, course, won: !!m.won || before || course.every(x => x.is === 'yes') };
}

/** Whether the group is captured completely: everything in COURSE is there, or the owner says so. */
export const isWon = m => !!m.focus && holdOf(m).won;

/** Where the beachhead stands, by what the owner saw and filled in, or null while there is none:
      group    the group, as in standingOf
      paid     how many pay now
      profit   what came in less what went out. null: nobody filled that in
      course   what has happened there, as in courseOf
      won      it is captured completely
      stage    what that says: one of STAGES. It is the first thing that is still missing, unless these may not be
               the people
      unseen   nobody looked at that yet
      only     where it goes in the end: what the business is the only one in, when the sheet says so */
export function progressOf(m, now) {
  if (!m.focus) return null;
  const x = holdOf(m), { size, counts: { asked } } = x.group, quiet = Date.parse(now) - Date.parse(m.moved || m.focus.at) >= STILL;
  /* People who took the first step a moment ago still have to get the chance to pay. */
  const since = quiet || asked > m.focus.asked, first = x.course.find(c => c.is !== 'yes'), fits = !x.course.some(c => c.of === 'fit' && c.is !== 'yes');
  const doubt = !x.paid && size !== null && asked * 2 >= size && since ? 'nobody' : quiet && !fits ? 'still' : '';
  const stage = x.won ? (m.alone ? 'only' : 'won') : doubt || (first.id !== 'pay' ? first.id : !x.paid ? 'first' : x.profit === null ? 'money' : 'costs');
  return { ...x, stage, unseen: !x.won && !doubt && !first.is, ...(m.beach.only ? { only: m.beach.only } : {}) };
}

/** Whether it is time to fill the beachhead in again. Once it is captured there is no need to. */
export const countAgain = (m, now) => !!m.focus && !isWon(m) && Date.parse(now) - Date.parse(m.askedAt || m.focus.at) >= COUNT_AGAIN;

/** How the owner does that on the command line: the numbers, and what these people do. */
export const fillIn = (id, n) => `harness made asked ${id} ${n + 1} --asked <number> --yes <number> --paid <number> --in <amount> --out <amount> ${Object.keys(COURSE).filter(k => COURSE[k].ask).map(k => `--${k} yes|some|no`).join(' ')}`;

/** What to ask the people in a group first about what they need, and how to fill that in there. */
export const needNext = (id, { n, need: now }) => {
  const x = askFirst(now);
  return x ? `“${x.ask}” ${x.dig} When you know: harness made needs ${id} ${n + 1} ${x.side} heard --said "what they said"${x.what ? '' : ' --what "what it is"'}` : 'What counts most to them comes from them already.';
};

/** What became of every group that people were asked in, over all sheets, the newest word on each: [{ name, was, state,
    counts, yes }]. was: the bigger group it is a part of. yes: what counted. state: now (the beachhead), won, left (the
    owner gave up on it), or low, high and more as in judgeGroup. */
export function triedOf(sheets) {
  const out = [];
  for (const m of sheets.filter(x => x.beach)) {
    for (const g of standingOf(m)) {
      const state = g.here ? (isWon(m) ? 'won' : m.status === 'in_use' ? 'now' : 'left') : g.had || g.state;
      if (!g.here && !g.had && !g.counts.asked) continue;
      const at = out.findIndex(x => sameWords(x.name, g.name));
      out.splice(at < 0 ? out.length : at, at < 0 ? 0 : 1, { name: g.name, ...(g.was ? { was: g.was[g.was.length - 1] } : {}), state, counts: g.counts, yes: m.beach.measure.yes });
    }
  }
  return out;
}

/** What of the numbers so far goes for a new sheet: the same group, asked for the same step. */
export const carriedCounts = (beach, tried) => Object.fromEntries(beach.groups.map((g, n) => [n, tried.find(x => sameWords(x.name, g.name) && sameWords(x.yes, beach.measure.yes))])
  .filter(([, x]) => x && x.counts.asked).map(([n, x]) => [n, x.counts]));

/** What the owner found out about what people need, group by group over all sheets, the newest word on each: [{ name,
    need }]. */
export function needsFound(sheets) {
  const out = [];
  for (const m of sheets.filter(x => x.beach && x.needs)) {
    for (const [n, found] of Object.entries(m.needs)) {
      const { name } = m.beach.groups[n], at = out.findIndex(x => sameWords(x.name, name));
      out.splice(at < 0 ? out.length : at, at < 0 ? 0 : 1, { name, need: found });
    }
  }
  return out;
}

/** What of that goes for a new sheet: what is known about the groups that are on it again. */
export const carriedNeeds = (beach, found) => Object.fromEntries(beach.groups.map((g, n) => [n, carriedNeed(g.need, (found.find(x => sameWords(x.name, g.name)) || {}).need)]).filter(([, x]) => x));

/** The groups that were captured, one after the other, the one the team captures now and who may come next: [{ name, size,
    paid, state, id }], with state won, now or next. */
export function ringsOf(sheets) {
  const held = sheets.filter(m => m.beach && m.focus), last = held.filter(m => m.status === 'in_use' || isWon(m)).pop();
  const rings = held.flatMap(m => {
    const all = standingOf(m), ring = (g, state) => ({ id: m.id, name: g.name, size: g.size, paid: g.counts.paid, state });
    return [...(m.had || []).filter(x => x.what === 'won').map(x => ring(all[x.n], 'won')), ...(isWon(m) ? [ring(all[m.focus.n], 'won')] : m.status === 'in_use' ? [ring(all[m.focus.n], 'now')] : [])];
  });
  const asked = sheets.filter(m => m.beach && ['waiting', 'trying'].includes(m.status)).pop();
  const next = asked ? asked.beach.groups : last && !last.alone ? last.beach.groups[last.focus.n].next : [];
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
  if (g.had) return `${did}. ${g.had === 'won' ? 'This group is captured' : `${you ? 'You' : 'The owner'} gave up on this group`}`;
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

/** How many of them pay: "4 people pay". need: what an older pit stop kept, when it took a number to win a group. */
export const payText = ({ need: target, paid }) => `${paid ? plural(paid, 'person pays', 'people pay') : 'Nobody pays yet'}${target == null ? '' : `, and it takes ${count(target)} to win this group`}`;

/** The numbers of the beachhead: "4 people pay. It earned €38 so far". While nobody pays there is no money to miss. */
export function farText(p, currency) {
  const { profit } = p;
  return !p.paid && profit === null ? payText(p) : `${payText(p)}. ${profit === null ? 'Nobody filled in the money yet' : profit > 0 ? `It earned ${sayMoney(profit, currency)} so far` : profit < 0 ? `It cost ${sayMoney(-profit, currency)} more than it brought in` : 'It earned nothing so far'}`;
}

/** What one of those is called. you: the owner reads it. */
export const courseName = ({ id, name }, you = false) => (you && COURSE[id].you) || name;

/** What has happened in the beachhead and what is still to come: "There by now: they all need the same; they pay, and
    something is left. Still to come: they come back by themselves (some do); new ones come by themselves". */
export function courseText(course, { you = false } = {}) {
  const all = xs => xs.map(x => `${low(courseName(x, you))}${x.is === 'some' && x.id !== 'pay' ? ` (${low(SEEN.some)})` : ''}`).join('; '), there = course.filter(x => x.is === 'yes'), left = course.filter(x => x.is !== 'yes');
  return [there.length && `There by now: ${all(there)}`, left.length && `Still to come: ${all(left)}`].filter(Boolean).join('. ');
}

/** How one of those stands, in a word or two. */
export const isText = ({ id, is }, profit) => (!is ? 'Nobody looked yet' : id !== 'pay' || is !== 'some' ? SEEN[is] : profit === null ? 'They pay' : 'Nothing left yet');
/** Which stretch of the way a group is on: the first one with something missing. '' once it is captured completely. */
export const stretchOf = course => (course.find(x => x.is !== 'yes') || { of: '' }).of;

/** What comes first now in the beachhead, and what to do about it: the first thing that is still missing. The same
    answers always give the same advice. */
export const STAGES = {
  same: ['They don’t all need the same yet', 'Ask each of them what they need it for. Make the group smaller, around the ones who want it most, until one thing helps them all'],
  first: ['Nobody pays yet', 'Win the first one by hand. Help them yourself if that is what it takes, and ask what nearly stopped them'],
  money: ['They pay, and nobody filled in the money yet', 'Fill in what came in and what went out, so that you see whether something is left'],
  costs: ['It doesn’t earn more than it costs yet', 'Find out what each of them costs you before you win more of them'],
  back: ['They don’t all come back by themselves yet', 'Be there when one of them uses it, and take away what gets in the way. Ask what they would miss if it were gone'],
  come: ['New ones don’t come by themselves yet', 'It fits the ones you have, so let the others see it where they are together already. Help each new one reach what they came for sooner'],
  tell: ['They don’t bring each other yet', 'Ask the happiest one who else runs into this, and to bring them along. Make that easy, because they believe each other sooner than you'],
  whole: ['Some of them still go somewhere else', 'Go to the ones who are left, one by one, and find out what keeps them. Stay until nobody is left'],
  nobody: ['Half of them were asked, and nobody pays', 'These people aren’t the beachhead. Pick another group, or let the team look for one'],
  still: ['Nobody new paid for four weeks', 'Ask three who said no what stops them. When that changes nothing, pick another group or let the team look for one'],
  won: ['This group is captured completely', 'Now the next one, the same way: the people next to them, who need nearly the same. Take along what worked'],
  only: ['This business is the only one', 'Nobody is left who needs this and goes somewhere else. Stay so much better that nobody comes close'],
  /* What a pit stop or a document can still have kept from before December 2026, when it took a number of people. */
  on: ['Somebody new paid in the last four weeks', 'Stay with this group, and leave the others alone until it is captured completely'],
  size: ['Nobody knows how many of them there are', 'Find out how many there are'],
  loss: ['Enough of them pay, and it doesn’t earn money yet', 'Put that right first. More people, or another group, would only make the loss bigger'],
  all: ['All of them were asked, and too few pay', 'Take what worked to another group, or let the team look for one'],
};
const YOURS = { won: 'This group is yours, completely', only: 'You are the only one' };
/** The same for a beachhead as it stands now, also when nobody looked at that yet: [what it says, what to do]. you: the
    owner reads it. */
export function saysOf({ stage, unseen, only }, { you = false } = {}) {
  const says = (you && YOURS[stage]) || STAGES[stage][0];
  return [unseen ? `Nobody looked yet whether ${low((you && COURSE[stage].you) || COURSE[stage].name)}` : stage === 'only' && only ? `${says} in ${low(only)}` : says, STAGES[stage][1]];
}

const DONE = ['won', 'only'];
/** How many groups were captured before the one that kept holds. */
export const wonBefore = ({ won, stage }) => won - (DONE.includes(stage) ? 1 : 0);
/** How the beachhead stood when the facts of a pit stop were kept: who they are, what they did and how far it is. */
export const holdText = ({ id, name, same, sides, size, counts, course, ...far }, currency) => `The team captures one small group first: “${name}”${size === null ? '' : `, ${sizeText(size)}`} (${id}). ${same ? `They all need this: ${sentence(low(same))} ` : ''}${sides ? `${keptText(sides)} ` : ''}${sentence(countsText(counts))} ${sentence(farText(far, currency))}${course ? ` ${sentence(courseText(course))}` : ''}${wonBefore(far) > 0 ? ` Captured before that: ${plural(wonBefore(far), 'group')}.` : ''}`;

/** Where it goes, for a sheet's groups or the beachhead as it stands: "Group by group, until this business is the only
    one in weekly dinner plans for families". '' when nobody said it, or when it got there. */
export const roadText = (beach, { you = false } = {}) => (beach.only && beach.stage !== 'only' ? `Group by group, until ${you ? 'you are' : 'this business is'} the only one in ${low(beach.only)}` : '');

/** What the team found, or the beachhead it captures, in a few sentences, for whoever builds on it. */
export function beachText(m, currency, now) {
  const p = m.focus ? progressOf(m, now) : null, { measure, groups } = m.beach, one = groups.length === 1;
  const road = roadText(p || m.beach), goes = road ? ` ${sentence(road)}` : '';
  if (!p) return `${one ? 'One group' : `${plural(groups.length, 'group')}, the lowest first`}: ${and(standingOf(m).map(g => `“${g.name}”${g.counts.asked ? ` (${low(countsText(g.counts))})` : g.guess.level ? ` (${low(HANGS[g.guess.level])})` : ''}`))}. ${sentence(yardText(measure, one))}${goes}`;
  return `The beachhead is “${p.group.name}”${p.group.was ? `, part of “${p.group.was[p.group.was.length - 1]}”` : ''}${p.group.size === null ? '' : `, ${sizeText(p.group.size)}`}. ${p.group.who ? `${sentence(p.group.who)} ` : ''}The first step they were asked to take: ${sentence(low(measure.yes))} ${sentence(countsText(p.group.counts))} ${sentence(p.won ? `This group is captured completely: ${low(farText(p, currency))}` : `${farText(p, currency)}. ${courseText(p.course)}`)}${p.stage === 'only' ? ` ${sentence(saysOf(p)[0])}` : goes}`;
}

/** The beachhead for whoever makes something for them: who they are, the one thing they all need and that need from every
    side, what they use now, what makes it clearly better, what they said themselves, and what comes first now. whole:
    with everything they said about what they need. */
export function aimText(m, currency, now, { whole = false } = {}) {
  const p = progressOf(m, now), { group: g } = p, why = k => (g.signs[k] && g.signs[k].why ? bare(g.signs[k].why) : '');
  return [beachText(m, currency, now), ...(g.same ? [`They all need this: ${low(g.same)}.`] : []), whole ? needText(g.need) : needShort(g.need), ...[['They need it now', why('need')], ['What they have now', why('open')], ['What makes it clearly better for them', g.better && bare(g.better)], ['Where to reach them', why('reach')], ['They said', g.counts.note && `“${bare(g.counts.note)}”`]]
    .filter(([, text]) => text).map(([what, text]) => `${what}: ${low(text)}.`), ...(p.won ? [] : [`What comes first now: ${low(saysOf(p).join('. '))}.`])].filter(Boolean).join(' ');
}

/** One group in lines: [what, text]. you: the owner reads it. */
export const groupLines = (g, { you = false } = {}) => [
  ...(g.who ? [['Who exactly', g.who]] : []),
  ...(g.same ? [['What they all need', g.same]] : []),
  ...needLines(needOf(g.need), { you }),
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
    ...(p ? [['The beachhead', p.group.name], ['What the numbers say', farText(p, currency)], ...(p.won ? [] : [['How far it is', courseText(p.course, { you })]]), ['What comes first now', saysOf(p, { you })[0]], ['What to do about it', saysOf(p)[1]]] : []),
    ...(roadText(p || m.beach) ? [['Where it goes', roadText(p || m.beach, { you })]] : []),
    ['What counts', `${measure.yes}. ${you ? 'You ask' : 'The owner asks'} ${count(measure.ask)} people of each group, and at least ${count(measure.least)} of them have to do it`],
    ['What asking them costs', `${sayMoney(0, currency)}${minutes ? `, and about ${timeText(minutes)} of ${you ? 'your' : 'the owner’s'} time` : ''}`],
    ...(groups ? standingOf(m) : []).flatMap(g => [
      [`Group ${g.n + 1}`, `${g.name}. ${hangText(g, measure, { you, draft })}${g.counts.note ? `. They said: “${bare(g.counts.note)}”` : ''}`],
      ...groupLines(g, { you }).map(([what, text]) => [`  ${what}`, text]),
    ]),
  ];
}

/** What people did in the groups that were asked before, a sentence for each. '' when nobody was asked. */
export const triedText = tried => tried.map(x => `“${x.name}”${x.was ? `, part of “${x.was}”` : ''}: ${low(countsText(x.counts))} (${low(x.yes)})${{ won: ', and that group is captured', now: ', and that is the beachhead now', left: ', and the owner gave up on them', high: ', which is too few', low: ', which is enough', more: ', and not enough of them were asked yet' }[x.state]}${x.counts.note ? `. They said: “${bare(x.counts.note)}”` : ''}.`).join(' ');

/** What people said about what they need, a sentence for each thing, group by group. '' when nobody found that out. */
export const needsText = (found, words = 120) => found.map(x => `“${x.name}”: ${needText(x.need, { sure: true, words })}`).join(' ');

/** How to find the lowest hanging fruit, as text for an agent or the command line. */
export function beachMethod() {
  return [
    AIM,
    '', `${SEGMENT}: small enough to capture completely, and one in which a first version can succeed already. Rather too small than too big. People with different needs pull a business in different directions. When they all need the same, one thing helps them all, they show each other that it works, and one brings the next. So break a group down until everybody in it needs the same.`,
    '', `The lowest hanging fruit is the one that is easiest to capture now. ${BEACHHEADING}. The only one because it is far better for them, and never because they can’t leave.`,
    '', 'What makes a group hang low. Say yes, partly or no of each, and why:', ...Object.entries(SIGNS).map(([id, s]) => `- ${id}, ${low(s.name)}: ${s.ask}`),
    '', 'Where to look. Groups from the same place look alike, so start somewhere else than the others:', ...Object.entries(BEACH_SIDES).map(([id, s]) => `- ${id}, ${low(s.name)}: ${s.what}`),
    '', ...needMethod(),
    '', 'To judge a group:', ...BEACH_QUESTIONS.map(x => `- ${x}`),
    '', 'How it is decided:',
    '- All groups get the same yardstick, before anybody is asked: one small step that people can take for nothing, and how many of the people asked have to take it. What they say about it counts for nothing.',
    `- The owner first asks how it goes now, and only then for that step. ${Object.values(NEED).map(x => `“${x.ask}”`).join(' ')} ${TALK[0]}`,
    '- The owner asks them one by one, where that is allowed: first the people the owner knows, then the people those know, and then people nobody here knows, because what those do says most. No bulk mail, no bought lists, no accounts under another name, and a no is a no.',
    '- Who paid counts most, and then who took the first step. The group where that is the largest part is the beachhead. When no group hangs low, the team looks for others.',
    `- The team captures that one group completely before it goes on. No number says when that is. What these people do says it, in this order: ${Object.values(COURSE).map(x => low(x.name)).join('; ')}. The first of those that isn’t there yet is what the team works on.`,
    '- By hand first. No advertising and nothing in bulk before it fits them: before they pay, something is left, and they come back by themselves.',
    '- Then the same for the people next to them, who need nearly the same. That goes on, group by group, until nobody is left who needs this and goes somewhere else.',
    '- Never pick a group because it can’t say no or is in trouble, and never by health, belief or origin.',
    '- The plan says where the business goes. What people really do says who comes first, and when it is time for the next one.',
  ].join('\n');
}
