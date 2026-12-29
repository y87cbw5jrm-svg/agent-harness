/* The business model: how a business makes something people need, gets it to them, and has something left of
   what they pay. Nine parts that have to fit each other, in three groups: the people, the work and the
   money. It is a step the owner can plug in (workflow.js), and nothing else needs it. The plan (PvE) leads:
   a model keeps to the price, the promises, the limits and the budget in it.

   How to make one comes from "Business Model Generation" by Alexander Osterwalder, Yves Pigneur and others
   (Wiley, 2010), in our own words and fitted to this harness:
   - a model is nine choices, and when one of them changes, the other eight have to be looked at again;
   - make several that really differ before choosing one, each from another place to start;
   - ask "what if" to get away from how everyone in the trade does it;
   - a model rests on guesses. Find the ones that would sink it, and check those first, with the people it
     is for.

   What the harness adds are its own rules. A model says which amounts it counts on and where each comes
   from, and the harness does the sums, never an agent. An amount nobody knows stays open. What has to be
   true for the model to work is a guess until the owner heard it from people or saw it in the numbers, and
   what turns out not to be true sends the model back to the team (made.js). */
import { need, clean, list, money, and } from './util.js';
import { EVERY, low } from './leverage.js';

/** The step of the workflow that makes one. */
export const MODEL = 'model';

export const AIM = 'How does this business make something people need, get it to them, and have something left of what they pay?';

export const MODEL_GROUPS = { people: 'The people', work: 'The work', money: 'The money' };

/** The nine parts, in the order to write them, each with what it has to answer. term: the usual name. */
export const BLOCKS = [
  { id: 'people', group: 'people', name: 'Who it is for', term: 'Customer segments', ask: 'Which people need this most, and is the one who uses it also the one who pays?' },
  { id: 'value', group: 'people', name: 'What they get back', term: 'Value propositions', ask: 'What gets better for them, what do they get back, and what is the best other thing they would do with that?' },
  { id: 'channels', group: 'people', name: 'How it reaches them', term: 'Channels', ask: 'Where are they already, and how do they find it there, try it, pay for it and get it?' },
  { id: 'contact', group: 'people', name: 'How you stay in touch', term: 'Customer relationships', ask: 'Who or what do they deal with before and after they pay, and why would they stay?' },
  { id: 'income', group: 'money', name: 'What they pay for, and how', term: 'Revenue streams', ask: 'What exactly do they pay for and when, and why are they still clearly better off?' },
  { id: 'needs', group: 'work', name: 'What it runs on', term: 'Key resources', ask: 'What is there already and costs nothing to use, and what still has to come?' },
  { id: 'work', group: 'work', name: 'What has to be done', term: 'Key activities', ask: 'What has to happen every week, and who does it: the agents, the owner or somebody else?' },
  { id: 'partners', group: 'work', name: 'Who else does part of it', term: 'Key partnerships', ask: 'Who can do a part better or cheaper, what do they get out of it, and what if they stop?' },
  { id: 'costs', group: 'money', name: 'What it costs to run', term: 'Cost structure', ask: 'What costs money for every customer, what costs money anyway, and what can be left out?' },
];
export const MODEL_PARTS = BLOCKS.map(b => b.name);

/** Where a model starts. The other parts follow from there. In every meeting each agent gets another one,
    by turns, because models from the same place look alike. */
export const STARTS = {
  have: { name: 'What is there already', what: 'Start from what the owner, the agents and the people around them have and can do already, and ask what else it is good for.' },
  people: { name: 'What people need', what: 'Start from what these people want to get done and where they get stuck, and work back to what would solve it.' },
  offer: { name: 'A new offer', what: 'Start from something these people can’t get now, or only with a lot of trouble, and ask what that changes for all the rest.' },
  money: { name: 'Another way to earn', what: 'Start from who pays, for what and when, change that first, and see which other parts have to follow.' },
};

/** The ways a business can earn, each with what to watch. A model can be a mix: then it is the one that brings
    in most. */
export const SHAPES = {
  direct: { name: 'People pay for what they get', what: 'One offer for one kind of people, who pay for it themselves.', watch: 'Do they come back, or does every month start from nothing?' },
  focus: { name: 'One thing, done well', what: 'Finding customers, making something new and keeping things running are three kinds of work. Do one of them, and leave the other two to others.', watch: 'What if the others stop, or start doing your part too?' },
  niche: { name: 'A little of many things', what: 'Many things that each sell now and then, to people who look for exactly that.', watch: 'Does it cost next to nothing to have each of them, and to let people find it?' },
  sides: { name: 'Two groups who need each other', what: 'Bring two kinds of people together. One of them often pays less, or nothing, so that the other one comes.', watch: 'Neither comes without the other: who comes first, and why?' },
  free: { name: 'Free for most people', what: 'Most people use it for nothing, and somebody else pays for that: the few who want more, or a third party.', watch: 'What do all those who don’t pay cost, and how many do pay?' },
  open: { name: 'Together with others', what: 'Use what others made or know, or let them use what lies idle here.', watch: 'Who owns what comes out of it, and why do they keep taking part?' },
};

/** Questions that get a model away from how everyone does it. */
export const WHAT_IFS = [
  'What if they only paid once it had worked for them?',
  'What if they did part of it themselves, and liked that?',
  'What if somebody else paid for it?',
  'What if it were free for most of them?',
  'What if they paid a little every month, or everything at once?',
  'What if you left out what everyone else in this trade offers?',
  'What if somebody they trust already sold it?',
  'What if it had to run for a month without you?',
];

/** What to ask of a model, before anything is built on it and at every pit stop after that. */
export const QUESTIONS = [
  'Do these people really give something up for it: money, time, or how they do it now?',
  'Is something left of what each of them pays, and do they come back?',
  'What happens to the costs when twice as many people come?',
  'Does everything hang on one customer, one supplier or one place where people find it?',
  'Could anybody copy it next week?',
  'What is changing around it that makes it weaker, or stronger?',
];

/** An amount for each customer can also be a share of what they pay, like the fee on a payment. */
export const SHARE = 'share';
export const EACH_EVERY = { ...EVERY, [SHARE]: 'of what they pay' };
export const MAX_ROWS = 6;
/** How many things have to be true: only what would sink the model. */
export const MUSTS = { min: 2, max: 5 };
/** What is known about something that has to be true. */
export const FOUND = ['heard', 'seen', 'wrong'];

const same = text => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Whether two texts say the same, apart from capitals and punctuation. */
export const sameWords = (a, b) => same(a) === same(b);
const numeric = x => (typeof x === 'string' && x.trim() && Number.isFinite(Number(x)) ? Number(x) : x);
const isNumber = x => typeof x === 'number' && Number.isFinite(x);
const sayMoney = (x, currency) => { const v = Math.round(x * 100) / 100; return money(v, currency, Number.isInteger(v) ? 0 : 2); };
export const idIn = (value, all) => { const v = clean(value, 60).toLowerCase(); return Object.keys(all).find(id => id === v || all[id].name.toLowerCase() === v) || ''; };
export const blockOf = x => { const v = clean(x, 60).toLowerCase(); return BLOCKS.find(b => [b.id, b.name.toLowerCase(), b.term.toLowerCase()].includes(v)) || null; };

/** Where an agent starts: the place in the team and the times the step was done before give each another one. */
export const startFor = (place, times = 0) => Object.keys(STARTS)[(Math.max(0, place) + times) % Object.keys(STARTS).length];

/* ---- checking one ---- */

/** Who pays, one of them, without the word before it: "a household" becomes household. */
export const perIn = text => clean(text, 40).replace(/^(?:one|an?|the|per|each|every|een|één|de|het|elke?|iedere?)\s+/i, '').replace(/[.:]$/, '') || 'customer';

/** The lines of the sums under one key, checked: [{ what, amount, every, source }]. every: how often an amount can
    come. says: what the lines are for. Whoever isn't the owner says where every number comes from. */
export function checkRows(raw, key, every, says, { owner = false } = {}) {
  const out = list(raw[key]).filter(x => x != null && x !== '').map(x => {
    need(typeof x === 'object' && !Array.isArray(x), `Every line in ${key} is { what, amount, every, source }.`);
    const what = clean(x.what, 80), amount = x.amount == null || x.amount === '' ? null : numeric(x.amount), often = clean(x.every, 10).toLowerCase() || 'month', source = clean(x.source, 300);
    need(what, 'Say what each amount is for.');
    need(amount === null || (isNumber(amount) && amount >= 0), `The amount of “${what}” is a number, or null while nobody knows it.`);
    need(often in every, `How often “${what}” is paid is one of: ${Object.keys(every).join(', ')}.`);
    need(often !== SHARE || amount === null || amount <= 100, `“${what}” is a share of what they pay: at most 100%.`);
    need(owner || amount === null || source, `Say where the amount of “${what}” comes from, in its source: the plan, the owner’s own numbers, or a public source by its name. Leave it null while nobody knows it, and never make one up.`);
    return { what, amount, every: often, source };
  }).filter(x => x.amount !== 0);
  need(out.length <= MAX_ROWS, `At most ${MAX_ROWS} lines for ${says}: only what matters.`);
  return out;
}

/** What has to be true, checked: [{ text, part, find }], each once. */
export function checkMusts(raw, { owner = false } = {}) {
  return list(raw).map(x => (typeof x === 'string' ? { text: x } : x)).filter(x => x && typeof x === 'object' && (clean(x.text) || clean(x.find))).map(x => {
    const text = clean(x.text, 240), find = clean(x.find, 300), block = blockOf(x.part);
    need(text, 'Say what has to be true.');
    need(find || owner, `Say how the owner can find out whether “${text}” is true: find, something to do this week, for nothing if that can be done.`);
    need(block || !clean(x.part), `part says which part of the model it is about: ${BLOCKS.map(b => b.id).join(', ')}.`);
    return { text, part: block ? block.id : '', find };
  }).filter((x, i, all) => all.findIndex(y => sameWords(x.text, y.text)) === i);
}

/** The sums of a business model, checked. start and shape: one of STARTS and SHAPES. per: who pays, one of
    them, like "household". income: what one of them pays. each: what one of them costs. fixed: what it costs
    anyway, also without customers. Every line is { what, amount, every, source }, and amount is null while
    nobody knows it. hours: the owner's time in a week. must: what has to be true for it to work, the most
    important first, each { text, part, find }, with how the owner can find out.

    An agent says where every number comes from, leaves out nothing that makes the sums look better than they
    are, and stays within the budget of the PvE. The owner may leave anything open. limit: the most the PvE
    lets the business spend in a day, or null. wrong: what the owner found out not to be true. */
export function checkModel(raw, { owner = false, currency = 'EUR', limit = null, wrong = [] } = {}) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'A business model comes with its sums: model: { start, shape, per, income, each, fixed, hours, must }.');
  const start = idIn(raw.start, STARTS), shape = idIn(raw.shape, SHAPES);
  need(start || (owner && !clean(raw.start)), `start says where this model starts. It is one of: ${Object.keys(STARTS).join(', ')}.`);
  need(shape || (owner && !clean(raw.shape)), `shape says how it earns. It is one of: ${Object.keys(SHAPES).join(', ')}.`);
  const per = perIn(raw.per);

  const lines = (key, every, says) => checkRows(raw, key, every, says, { owner });
  const income = lines('income', EVERY, `what one ${per} pays`), each = lines('each', EACH_EVERY, `what one ${per} costs`), fixed = lines('fixed', EVERY, 'what it costs anyway');
  need(owner || income.length, `income says what one ${per} pays, a line for each thing: [{ what, amount, every, source }]. A model in which nobody pays earns nothing.`);

  const hours = raw.hours == null || raw.hours === '' ? null : numeric(raw.hours);
  need(hours === null || (isNumber(hours) && hours >= 0 && hours <= 168), 'hours is how much of the owner’s time it takes in a week: a number, or null while nobody knows it.');

  const must = checkMusts(raw.must, { owner });
  need(must.length <= MUSTS.max, `At most ${MUSTS.max} things that have to be true: only what would sink the model.`);
  need(owner || must.length >= MUSTS.min, `must says what has to be true for this model to work, ${MUSTS.min} to ${MUSTS.max} things, the most important first: [{ text, part, find }]. Every model rests on guesses.`);

  const model = { start, shape, per, income, each, fixed, hours, must };
  if (!owner) {
    const no = must.find(x => wrong.some(text => sameWords(text, x.text)));
    need(!no, no && `The owner found out that “${no.text}” isn’t true. Make a model that doesn’t rest on it.`);
    const s = sumsOf(model), say = x => sayMoney(x, currency);
    need(s.left === null || s.left > 0 || s.ahead, s.left !== null && `One ${per} costs ${say(s.out)}${s.again ? ' a month' : ''} and pays ${say(s.in)}, so nothing is left, and more customers make it worse. Change what they pay for, who pays, or what it costs.`);
    const most = limit === null ? null : limit * MONTH.day;
    need(limit !== 0 || !fixed.length, 'The plan spends no money, and this model costs money before anybody pays. Find something that is there already, let customers pay for it, or say in “What it costs to run” what comes later and from when.');
    need(most === null || s.rest === null || s.rest <= most + 0.005, most !== null && `The plan spends at most ${say(limit)} a day, about ${say(most)} a month, and this model costs ${say(s.rest || 0)} a month before anybody pays. Stay within the plan.`);
  }
  return model;
}

/* ---- the sums, which only the harness does ---- */

const MONTH = { day: 365 / 12, week: 52 / 12, month: 1, year: 1 / 12 };
const cents = x => (x === null ? null : Math.round(x * 100) / 100 + 0);

/** What the amounts of a model come to. again: what one customer pays or costs comes back, so it is counted
    for a month; otherwise it is counted for each sale.
      in, out, left   what one pays, costs and leaves
      first           what one costs at the start, less what one pays then: below 0, they pay more than that
      months          how many months until one has earned that back
      ahead, lasts    they pay at the start only, and for how many months that covers what they cost
      rest, begin     what it costs anyway, a month, and once, to start
      need            how many paying customers at a time, or sales a month, cover the rest: 0 when there is
                      nothing to cover, and Infinity when no number of them does
      open            the amounts nobody knows
    An amount nobody knows makes what depends on it null. */
export function sumsOf({ income, each, fixed }) {
  const add = (rows, one) => (rows.some(x => x.amount === null) ? null : rows.reduce((t, x) => t + one(x), 0));
  const often = rows => add(rows.filter(x => x.every in MONTH), x => x.amount * MONTH[x.every]);
  const once = rows => add(rows.filter(x => x.every === 'once'), x => x.amount);
  const share = add(each.filter(x => x.every === SHARE), x => x.amount / 100);
  const again = [...income, ...each].some(x => x.every in MONTH);
  const cost = (own, paid) => (own === null || share === null || (share && paid === null) ? null : own + share * (paid || 0));
  const paid = f => (income.length ? f(income) : null);
  const pays = { often: paid(often), once: paid(once) };
  const costs = { often: cost(often(each), pays.often), once: cost(once(each), pays.once) };
  const less = (a, b) => (a === null || b === null ? null : a - b);
  /* Rounded first, so that anybody who takes the one off the other gets the same. */
  const got = cents(again ? pays.often : pays.once), out = cents(again ? costs.often : costs.once), left = cents(less(got, out));
  const first = again ? cents(less(costs.once, pays.once)) : 0;
  const rest = cents(often(fixed)), begin = cents(once(fixed));
  const ahead = again && left !== null && left <= 0 && first !== null && first < 0;
  return {
    again, in: got, out, left, first, ahead,
    months: again && left > 0 && first > 0 ? Math.ceil(first / left - 1e-9) : 0,
    lasts: ahead && left < 0 ? Math.floor(first / left + 1e-9) : 0,
    rest, begin,
    need: left === null || rest === null || ahead ? null : left <= 0 ? Infinity : Math.max(0, Math.ceil(rest / left - 1e-9)),
    open: [...income, ...each, ...fixed].filter(x => x.amount === null).map(x => x.what),
  };
}

/** What is left in a month with n paying customers, or n sales: { total, hour, back }. hour is what that comes
    to for each hour of the owner's time, and back after how many of such months what it cost to start is earned
    back: null when it isn't, 0 when starting costs nothing. All null while an amount isn't known. */
export function withCount(model, n) {
  const s = sumsOf(model);
  if (s.left === null || s.rest === null || s.ahead || !(n >= 0)) return null;
  const total = cents(s.left * n - s.rest), hours = (model.hours || 0) * MONTH.week;
  return { total, hour: hours ? cents(total / hours) : null, back: s.begin === null ? null : !s.begin ? 0 : total > 0 ? Math.ceil(s.begin / total - 1e-9) : null };
}

/** Which part of what a change is worth to people their payments take: 0.25 is a quarter. null while nobody can
    tell, or when others pay than the ones it is worth something to. saves: from the leverage map. */
export function takes(model, saves) {
  const s = sumsOf(model);
  if (!saves || !saves.worth || s.in === null || model.shape === 'sides' || s.again !== saves.every in MONTH) return null;
  return s.in / (s.again ? saves.worth * MONTH[saves.every] : saves.worth);
}

/* ---- what is known and what is still a guess ---- */

/** What has to be true, each with how anyone knows: { n, text, part, find, known, source, at }. known is guess,
    heard (people told the owner), seen (the numbers show it) or wrong. */
export const standing = m => m.model.must.map((x, n) => ({ n, ...x, known: 'guess', source: '', ...((m.learned || {})[n] || {}) }));

/** The first of them that is still a guess: what to find out first. */
export const firstGuess = m => standing(m).find(x => x.known === 'guess') || null;

/** What the owner found out over all versions of the model, the last word on each thing: [{ text, known,
    source, at }]. models: every version, the newest last. */
export function foundOut(models) {
  const out = new Map();
  for (const m of models.filter(x => x.model)) for (const { text, known, source, at } of standing(m)) if (known !== 'guess') out.set(same(text), { text, known, source, at });
  return [...out.values()];
}

/** What of that goes for a new version, where it says the same has to be true. What wasn't true is a guess
    again once the owner writes it down again. */
export const carried = (model, found) => Object.fromEntries(model.must.map((x, n) => [n, found.find(y => y.known !== 'wrong' && sameWords(x.text, y.text))]).filter(([, y]) => y)
  .map(([n, { known, source, at }]) => [n, { known, source, at }]));

/* ---- in words ---- */

const cap = text => text[0].toUpperCase() + text.slice(1);

/** One line of the sums: "Card fees: 1.5% of what they pay". sale: they pay for each sale, not every month. */
export const amountText = (x, currency, { sale = false } = {}) => (x.amount === null ? 'nobody knows how much yet'
  : x.every === SHARE ? `${x.amount}% ${EACH_EVERY[SHARE]}` : `${sayMoney(x.amount, currency)} ${sale && x.every === 'once' ? 'each time' : EVERY[x.every]}`);
const rowsText = (rows, currency, sale) => rows.map(x => `${cap(x.what)}: ${amountText(x, currency, { sale })}${x.source ? ` (${x.source})` : ''}`).join('; ');

/** What nobody can tell while an amount is missing. */
const missing = s => (s.open.length ? `Nobody can tell yet, because this isn’t known: ${and([...new Set(s.open.map(low))])}` : 'Nobody can tell yet');

/** What one customer costs or brings at the start, beside what is left every month. '' when that is nothing. */
export function firstText(model, currency) {
  const s = sumsOf(model), say = x => sayMoney(x, currency);
  if (!s.first || s.left === null || s.left <= 0) return '';
  return s.first > 0 ? `One ${model.per} costs ${say(s.first)} at the start${s.months ? `, and has earned that back after ${s.months} ${s.months === 1 ? 'month' : 'months'}` : ''}` : `They pay ${say(-s.first)} more than they cost at the start`;
}

/** What is left of one customer. */
export function leftText(model, currency) {
  const s = sumsOf(model), say = x => sayMoney(x, currency), month = s.again ? ' a month' : ' of each sale';
  if (s.left === null) return missing(s);
  if (s.ahead) return s.left < 0 ? `They pay at the start, and that covers what they cost for ${s.lasts} ${s.lasts === 1 ? 'month' : 'months'}` : `They pay at the start, ${say(-s.first)} more than they cost`;
  if (s.left <= 0) return s.left < 0 ? `Nothing: one ${model.per} costs ${say(-s.left)}${s.again ? ' a month' : ''} more than they pay` : `Nothing: one ${model.per} costs as much as they pay`;
  return [`${say(s.left)}${month}`, firstText(model, currency)].filter(Boolean).join('. ');
}

/** How many customers it takes. */
export function needText(model) {
  const s = sumsOf(model);
  if (s.need === null) return s.ahead && s.rest !== null ? 'That depends on how many new customers come every month' : missing(s);
  if (s.need === Infinity) return 'Never, the way it is now';
  return s.again ? (s.need <= 1 ? 'From the first paying customer on' : `From ${s.need.toLocaleString('en-US')} paying customers on`)
    : !s.need ? 'From the first sale on' : `From ${s.need === 1 ? 'one sale' : `${s.need.toLocaleString('en-US')} sales`} a month on`;
}

/** What people really paid lately, next to what the model counts on. real: from the payments (data.js), or null. */
export function reallyText(model, real, currency) {
  if (!real) return '';
  const s = sumsOf(model), say = x => sayMoney(x, currency);
  return `${real.people === 1 ? `One person paid ${say(real.average)}` : `${real.people.toLocaleString('en-US')} people paid, ${say(real.average)} each on average,`} in the last ${real.days === 28 ? '4 weeks' : `${real.days} days`}.${s.in === null ? '' : ` The model counts on ${say(s.in)} ${s.again ? 'a month' : 'each time'}.`}`;
}

/** How anyone knows that something is true. you: the owner reads it. */
export const knownText = (x, { you = false } = {}) => (x.known === 'heard' ? `They told ${you ? 'you' : 'the owner'} so: ${x.source}` : x.known === 'seen' ? `The numbers show it: ${x.source}`
  : x.known === 'wrong' ? `It isn’t true: ${x.source}` : `Still a guess${x.find ? `. To find out: ${x.find}` : ''}`);

/** What a model says beside its nine parts, a line for each thing: [what, text]. you: the owner reads it. */
export function modelLines(m, currency, { you = false } = {}) {
  if (!m.model) return [];
  const { start, shape, per, income, each, fixed, hours } = m.model, s = sumsOf(m.model), sale = !s.again;
  return [
    ...(start ? [['It starts from', STARTS[start].name]] : []),
    ...(shape ? [['How it earns', SHAPES[shape].name]] : []),
    [`What one ${per} pays`, rowsText(income, currency, sale) || 'Nobody has filled this in yet'],
    [`What one ${per} costs`, rowsText(each, currency, sale) || 'Nothing we know of'],
    ['What is left of that', leftText(m.model, currency)],
    ['What it costs anyway', rowsText(fixed, currency) || 'Nothing we know of'],
    ['When it pays for itself', needText(m.model)],
    ...(hours === null ? [] : [[you ? 'Your time' : 'The owner’s time', `About ${hours} ${hours === 1 ? 'hour' : 'hours'} a week`]]),
    ...standing(m).map(x => [`Has to be true, ${x.n + 1}`, `${x.text.replace(/\.$/, '')}. ${knownText(x, { you })}`]),
  ];
}

/** The model in one sentence, for whoever builds on it. */
export const modelText = (m, currency) => {
  const guesses = standing(m).filter(x => x.known === 'guess');
  return `${m.model.shape ? `${SHAPES[m.model.shape].name}. ` : ''}Left of what one ${m.model.per} pays: ${low(leftText(m.model, currency))}. It pays for itself: ${low(needText(m.model))}.${guesses.length ? ` Still a guess: ${guesses.map(x => `“${x.text.replace(/\.$/, '')}”`).join('; ')}.` : ''}`;
};

/** How to make a business model, as text for an agent or the command line. terms: with the usual names of the
    parts, for whoever knows those. */
export function methodText({ terms = false } = {}) {
  const named = all => Object.entries(all).map(([id, x]) => `- ${id}, ${low(x.name)}: ${x.what}${x.watch ? ` Watch this: ${x.watch}` : ''}`);
  return [
    AIM,
    '', 'The nine parts. They have to fit each other: when you change one, look at the others again.',
    ...Object.entries(MODEL_GROUPS).flatMap(([g, name]) => [`${name}:`, ...BLOCKS.filter(b => b.group === g).map(b => `- ${b.id}, ${low(b.name)}${terms ? ` (${low(b.term)})` : ''}: ${b.ask}`)]),
    '', `“${BLOCKS[0].name}” and “${BLOCKS[1].name}” are two sides that have to meet. On the one side what these people want to get done, what bothers them about it and what they hope for, in the order that matters to them. On the other side what takes that away or brings it. Answer the worst of it far better than anything they have now, and leave the rest alone. People who need something else, who are reached in another way or who pay for something else are another group.`,
    '', 'Where to start. Models from the same place look alike, so start somewhere else than the others:', ...named(STARTS),
    '', 'How it earns. Try two or three of these on the same business before you choose:', ...named(SHAPES),
    '', 'To get away from how everyone does it:', ...WHAT_IFS.map(x => `- ${x}`),
    '', 'To judge a model:', ...QUESTIONS.map(x => `- ${x}`),
    '', 'What has to be true for a model to work is a guess until people say so or the numbers show it. Find out first what would sink it. Amounts go in the sums, with where they come from, and the harness does the sums.',
  ].join('\n');
}
