/* The example business in the version for feedback: a meal planner that nobody has, from its idea to the day nobody is
   left who needs it and goes somewhere else. The harness really runs it, in the page, so that every screen is the
   real one. Only what the agents say is made up beforehand: a stand-in answers in the place of Claude. That costs
   nothing, and a business of months is there in a second. Nothing of it is saved. */
import { Harness, OWNER } from '../../src/harness.js';
import { MemoryStore } from '../../src/store-memory.js';
import { agree, findIdeas, hidden, interviewTurn, run, shownToAll, startBusiness, takeApart, todo, toHide } from '../agents.js';
import { openDays, saveDay, typeIn } from '../numbers.js';
import { addOutside } from '../outside.js';
import { localDay } from '../words.js';
import { BELIEF, drafts, fakeClaude } from '../../test/fake-claude.js';
import { BOXES } from '../../test/boxful.js';

const DAY = 86400000;
export const IDEA = 'A weekly meal-planning app for busy families. A free trial, then €6 a month.';
const PRICE = 6;
export const ANSWER = 'Busy families who cook at home. 14 days free, then €6 a month. I can lose €500 on finding out what works.';
/** What the owner sees and others don't, in the owner's own words. The rest of the story follows from it. */
const MISSES = 'What do most people think about families and dinner that you believe is wrong? If you have something, tell me what you saw that shows it. Not knowing is fine too: then the team keeps looking.';
export const WRONG = 'That families want more recipes to choose from. I think they are tired of choosing. The parents I know save forty recipes and cook the same five, and they gave up on every recipe app.';
/** The steps of the example: everything the harness has, once. */
export const STEPS = ['apart', 'leverage', 'model', 'beachhead', 'offer', 'understand', 'test', 'pitstop', 'growth'];

/* ---------- what the agents say ---------- */

/* What a lens on the problem showed, in words that somebody can judge. The stand-in of the tests says the same about
   each of them. */
const SEEN = {
  lindy: 'Families have planned meals on paper for as long as there are shops. The habit is old; only the app is new.',
  selection: 'We only hear from families who stayed. The ones who left in the first week never said why.',
  crowds: 'Parents copy what other parents at school do, so the first ten families count for more than the next hundred.',
  minority: 'One picky eater decides what the whole family plans.',
  daoist: 'The more the app asks, the less people plan. A week that is there already asks for nothing.',
  extraction: 'A price that shows up late feels like a trick, even when it was in the small print.',
  tacit: 'Parents know what their children eat, but nobody has ever written it down.',
  bottlenecks: 'Everything waits for the first plan. Until that is there, nothing else in the app is worth anything.',
  leverage: 'The shop, the kitchen and the shopping list are there already. Only the deciding takes time.',
};

/* What can be lost with a draft, when that is little. */
const little = (hours, undo, worst, money = 0) => ({ money, hours, undo, whose: 'us', days: 3, worst, smaller: '' });
const made = (title, stakes, texts, names) => ({ title, stakes, parts: texts.map((text, i) => ({ name: names[i], text })) });

/* Two ideas for the owner to try next to each other. The first follows from what the owner believes, so its test also shows
   who is right about that. */
const SHEET = ['What happens today', 'What becomes possible', 'Who needs it, and where they are stuck', 'What already does the work, for free', 'The first test, at no cost', 'Whose permission or equipment it needs', 'Who would pay to repeat it, and on what terms'];
const KNOWN = 'The dinners you know already', KNOWN_IDEA = made(KNOWN, little(1, 'Choose dinner again the way you did.', 'You eat the same dish twice in one week.'), [
  'Somebody stands in front of the fridge at five and looks for a recipe. After that the family eats what it always eats.',
  'Dinner is there before anybody has to think about it: what the family ate last week, in the same order.',
  'Parents who save forty recipes and cook the same five. They think that they need another recipe.',
  'What the family cooked before. It is in their heads, in their photos and on the last receipts.',
  'Choose dinner tonight the way you always do, and time it. Write down what you ate last week, and tomorrow cook the first dish on that list. Time how long you choose then.',
  'Nobody’s. A sheet of paper on the fridge is enough.',
  'Families who don’t want to think about it next month either, for a few euros a month.',
], SHEET);
const SHOWS = 'You choose in half the time, and nobody asks for something else. When most people are right, somebody wants a new recipe.';
const KNOWN_SHEET = {
  way: 'inform', uses: ['knowledge', 'time'], before: 'Choosing again every evening', after: 'Dinner is chosen already', minutes: 30, measure: { what: 'minutes it takes to choose one dinner', better: 'less', least: 50, percent: true },
  saves: { what: 'minutes of choosing', use: 'Eat before practice', amount: 20, every: 'day', worth: null, source: 'one evening the owner timed' }, costs: [{ what: 'The AI that makes the weeks', amount: 30, every: 'month' }, { what: 'Somebody who asks families what they ate', amount: null, every: 'month' }],
};
const STREET = 'Two neighbours, one trip', STREET_IDEA = made(STREET, little(2, 'Everybody shops for themselves again.', 'You eat something else on one evening.'), [
  'Six households in one street drive to the same shop, often on the same day.',
  'One of them goes, with the lists of the others.',
  'Parents who shop with a child along, and neighbours without a car. Nobody asks, because asking feels like a favour.',
  'Neighbours drive past the shop anyway, and most of them have each other’s number.',
  'Ask one neighbour to bring your ten things this week, and bring theirs the next time. Count the trips you still make yourself.',
  'Your neighbour’s. You need nothing else.',
  'Streets that do it every week already, for one list that puts everybody’s things together.',
], SHEET);

/* Four offers for the same people. Three of them go to those people next to each other. The fourth looks just as
   harmless to whoever made it, until another agent sees what can happen. */
const OFFER = ['What you get', 'Who it is for', 'What it costs', 'Why this one', 'If it isn’t for you'], PRICE_TEXT = 'The first 14 days are free. After that it is €6 a month.', STOP_TEXT = 'Stop with one click, at any time.';
const LOOK = 'A week to see first', THREE = 'One dinner, at three o’clock', SEVEN = 'Seven dinners, five minutes', NUTS = 'Seven dinners without nuts';
const OFFERS = [
  made(LOOK, little(1, 'Take the week off the page.', 'They look at one week and don’t come back.'), [
    'A whole week that is ready: seven dinners and one shopping list. You see it before you give your name.', 'Parents on the school square who want to see it before they believe it.',
    `Looking is free. ${PRICE_TEXT}`, 'You don’t have to trust us first: the week is there, and you can cook from it.', 'Close the page. We don’t know who you are, so nobody writes to you.'], OFFER),
  made(THREE, little(2, 'Stop sending it, and tell the few who get it.', 'A few parents get a dinner their children don’t like.'), [
    'Every school day at three: one dinner for that evening, and what to buy on the way home. The whole week is there on Sunday, for who wants it.', 'Parents on the school square who ask each other at three what they are having.',
    PRICE_TEXT, 'You have recipes enough. This is one dinner at the moment you need it, so there is nothing left to choose.', STOP_TEXT], OFFER),
  made(SEVEN, little(3, 'Take the cards back.', 'We printed a few cards that nobody wants.', 4), [
    'Seven dinners planned in five minutes, with one shopping list for the whole week.', 'Families who cook at home and are tired of deciding every evening.',
    PRICE_TEXT, 'You start from what your family already likes to eat, so nobody has to learn anything new.', `${STOP_TEXT} You keep your recipes.`], OFFER),
  made(NUTS, little(2, 'Take it down the same day.', 'A family gets a dinner they don’t like.'), [
    'Seven dinners without nuts, and one shopping list for the whole week.', 'Families on the school square with a child who can’t have nuts.', PRICE_TEXT, 'You don’t have to read every label again, because we did.', STOP_TEXT], OFFER),
];
const DANGER = 'A child with an allergy gets a dinner with nuts in it.';

/* When the owner asks for exactly that one, much can be lost with whatever the team makes: nobody tries that on
   somebody's child. So the team talks about what happens when it goes wrong, and the owner decides. */
export const ALLERGY = 'Six families here have a child who can’t have nuts. Make it for them, and make it safe.';
const much = (money, hours, worst, smaller) => ({ money, hours, undo: '', whose: 'customers', days: 7, worst, smaller });
const SAFE = [
  made('No nuts, and somebody checked', much(60, 4, 'A child gets a dinner with nuts in it, and has to go to the hospital.', 'One family is enough for it to go wrong, so asking fewer of them makes it no safer.'), [
    'Seven dinners without nuts, and one shopping list. A dietician has read every dinner and every label on the list before you see them.', 'Families on the school square with a child who can’t have nuts.', PRICE_TEXT,
    'Somebody who knows what to look for has read the labels. You still look yourself, and the list says where.', `${STOP_TEXT} When you doubt a dinner, leave it out and tell us the same day.`], OFFER),
  made('You choose what to leave out', much(0, 6, 'A dinner says that there are no nuts in it, while there are.', 'One wrong line is enough, also when only one family reads it.'), [
    'Seven dinners and one shopping list. Every dinner says what is in it that people can be allergic to, so you leave out what you can’t have.', 'Families with somebody at the table who can’t have everything.', PRICE_TEXT,
    'It is one list for the whole family, whatever they can’t have.', STOP_TEXT], OFFER),
];
const SAFER = 'A dietician reads every label, so less can go wrong. What is left is a label that changes and that nobody tells us about.';
const TALK = { ben: 'A dietician can miss a label too, and a factory can change what is in a product. What do we do on the day a child gets ill?', cas: 'There are six of these families. What we can lose is the trust of everybody on the square.' };

/* Whom one of them finds next to the bakers, when the first group is captured. */
const CLEANERS = { name: 'Cleaners who start before six', who: 'Cleaners who take the first bus and are home before noon.', size: 25, source: 'The first bus, on two mornings', next: [{ name: 'Drivers of the first bus', why: 'They see each other every morning.' }] };

/* What the agents learned from what people did, by what it was about. */
const LEARNED = {
  [LOOK]: { ana: 'They ask themselves one question at three o’clock. The offer that answers that question does better than a whole week.', cas: 'Seeing a week first is what they said they wanted. When it was there, few of them took it. So go by what they do.' },
  [STREET]: { ana: 'What the family cooked before did the work, and nobody had to learn anything. Look for more that is there already.', cas: 'Asking a neighbour takes more than it gives, because nobody knows which yoghurt you mean. Don’t look there again.' },
  'Guided week': { ana: 'A week that is there already does more than a price they see sooner. Make the next thing with less to fill in as well.', cas: 'Few people saw each of them, so luck can explain a part of how much better it did. It did do better twice.' },
};
const learnedFrom = t => Object.entries(LEARNED).find(([about]) => t.includes(about))?.[1] || {};

/** What the stand-in answers in the example. It makes the replies in the talk about the plan sound as they do with Claude,
    and its agents have ideas of their own, so that there is something to try next to each other. */
export function answers() {
  const fake = fakeClaude({ steps: STEPS, pit: 'change', budget: 200, canLose: 500, tryHours: 8, belief: true });
  const said = input => (Array.isArray(input) ? input.map(x => x.content).join('\n\n') : String(input));
  /* turn: how often Claude spoke before in the talk about the plan. last: what the owner said last. */
  const more = (v, t, { turn, last }) => {
    const me = (/^You are (\w+)/.exec(t) || [])[1], step = (/Task: make your own version of “([^”]+)”/.exec(t) || [])[1], safe = [ALLERGY, ...SAFE.map(x => x.title)].some(x => t.includes(x));
    if (v && v.lenses) return { ...v, lenses: Object.fromEntries(Object.entries(v.lenses).map(([id, x]) => [id, { ...x, finding: SEEN[id] || x.finding }])) };
    /* What it costs and how to check it come last, so until then there is no plan to agree on. */
    if (v && v.ready && v.pve && turn === 1) return { ...v, ready: false, reply: MISSES, suggestions: ['I don’t know yet'], pve: { ...v.pve, requirements: [], preferences: [], belief: null } };
    const none = v && v.ready && /^I don’t know yet/.test(last);
    if (v && v.ready && v.pve) return { ...v, pve: { ...v.pve, ...(none ? { belief: null } : {}) }, reply: `This is the plan I made of it. ${none ? 'The team keeps looking for what others don’t see.' : 'It starts from what you see and others don’t: families are tired of choosing. That stays a guess until what people do shows it.'} Marketing stays honest, at most 5 in 100 people want their money back, and ads cost at most €200 a day. Trying things out costs at most €500 in all, and 8 hours of your week. Is anything missing, or different from what you meant?` };
    if (v && v.pve) return { ...v, reply: 'Who is it for, and how do people pay? And how much can you afford to lose in all, on finding out what works?' };
    if (v && v.beach && me === 'cas' && t.includes('Now find who comes next')) return { ...v, title: 'Who comes home at noon', beach: { ...v.beach, groups: [v.beach.groups[0], { ...v.beach.groups[0], ...CLEANERS }] } };
    if (step === 'The leverage map') return { ...v, ...(me === 'cas' ? STREET_IDEA : { ...KNOWN_IDEA, sheet: { ...KNOWN_SHEET, belief: { ...(t.includes('{"plan": true, "test"') ? { plan: true } : BELIEF), test: SHOWS } } }) };
    if (step === 'The offer') return { ...v, ...(safe ? SAFE[me === 'cas' || me === 'dex' ? 1 : 0] : OFFERS[{ ana: 0, ben: 1, cas: 2, dex: 3 }[me] ?? 1]) };
    /* Ten people a day try it: far too few for a test that has to be sure, and enough to see what does much better. */
    if (v && v.variants && v.dailyTraffic) return { ...v, dailyTraffic: 10, stakes: little(me === 'ben' ? 3 : 2, 'Show everyone the app as it is.', 'A few people see a first week that isn’t for them.') };
    if (t.includes('Task: look for danger.')) return { dangers: drafts(t).filter(d => me === 'ben' && d.body.includes(NUTS)).map(d => ({ item: d.id, which: 'whose', what: DANGER })) };
    if (t.includes('Task: say what it taught you.')) return { remarks: learnedFrom(t)[me] ? [learnedFrom(t)[me]] : [] };
    if (safe && v && v.estimates) v = { ...v, estimates: v.estimates.map(x => (x.reason ? { ...x, reason: SAFER } : x)) };
    if (safe && v && v.remarks) v = { ...v, remarks: TALK[me] ? [{ text: TALK[me] }] : [] };
    return v;
  };
  /* Whoever starts from places where people are together finds the same gate as whoever starts from people they know. */
  const ask = async input => more(await fake(said(input).startsWith('You are dex') ? said(input).replace('“Who is together”', '“Who you know already”') : input), said(input), Array.isArray(input) ? { turn: input.filter(x => x.role === 'assistant').length, last: input.at(-1).content } : { turn: 0, last: '' });
  ask.search = input => fake.search(input);
  ask.canSearch = async () => true;
  return ask;
}

/** The stand-in as the page knows Claude: it answers in pieces, takes its time and can be stopped. ms: how long an
    answer takes; waits: whether it holds on for now. */
export function standIn(ask, { ms, waits = () => false }) {
  const say = async (input, o = {}, reply = ask) => {
    const value = await reply(input), text = JSON.stringify(value);
    for (let i = 1; i <= 6; i++) {
      do {
        await new Promise(r => setTimeout(r, ms / 6));
        if (o.signal?.aborted) throw { code: 'cancelled', message: 'Stopped.' };
      } while (waits());
      o.onText?.({ text: text.slice(0, Math.ceil((text.length * i) / 6)), delta: '' });
    }
    return value;
  };
  const sample = async (input, o = {}) => {
    const { text, sources = [] } = o.webSearch ? await say(input, o, ask.search) : { text: JSON.stringify(await say(input, o)) };
    return { text, sources, truncated: false };
  };
  sample.json = say;
  sample.limits = async () => ({ webSearch: { maxSearches: 5 } });
  return sample;
}

/* ---------- its story ---------- */

/* The numbers go up and down like real ones: so many more or fewer than usual on a day. In the test about ten people a day
   try it, and on these days of its two times fourteen somebody pays. */
const WAVES = [0, 3, -2, 4, 1, -3, 2, -1, 5, -4, 2, 0, 3, -2];
const wave = day => WAVES[day % WAVES.length];
const PAYS = { Control: [4, 9, 12, 16, 19, 23, 26], 'Price shown': [2, 7, 11], 'Guided week': [1, 3, 4, 6, 8, 9, 11, 13, 14, 15, 17, 18, 20, 21, 22, 24, 25, 27] };

/* A moment in between, so that the page goes on reacting while the next stage is made ready. */
const breath = () => new Promise(r => setTimeout(r));

/** The owner fills in some days: what came in, for each version while a test runs, and how many people came by
    themselves. from: how many days were filled in before these. */
async function fillIn(h, days, test, people, from = 0) {
  for (const [n, day] of days.entries()) {
    const i = from + n, values = { 'rest||cost': '1,20' };
    if (test) {
      const e = h.experiments.get(test), shown = h.experiments.shown(e);
      for (const [j, v] of shown.entries()) {
        const paid = PAYS[v.name].includes(i) ? 1 : 0, tried = Math.floor(10 / shown.length) + ((i + j) % shown.length ? 0 : 10 % shown.length);
        Object.assign(values, { [`${test}|${v.id}|trial`]: `${tried}`, [`${test}|${v.id}|paid`]: `${paid}`, [`${test}|${v.id}|refunds`]: '0', [`${test}|${v.id}|@in`]: `${paid * PRICE}`, [`${test}|${v.id}|@back`]: '0' });
      }
    } else Object.assign(values, { 'rest||payment': `${(2 + (i % 3)) * PRICE}`, 'rest||refund': i % 11 === 6 ? `${PRICE}` : '0' });
    values['from|direct|new_people'] = `${people(i)}`;
    saveDay(h, day, values);
    await breath();
  }
}

/* How many people came by themselves on a day, before the business grew and after. */
const few = i => 6 + (i % 3);
const many = i => 16 + wave(i);

const first = (h, kind) => todo(h).find(x => x.kind === kind);
const yes = (h, kind) => { const x = first(h, kind); h.approvals.decide(OWNER, kind === 'approval' ? x.id : h.approvals.list({ status: 'pending' }).find(a => a.subject === x.id).id, 'approve'); };

/** What people did when the owner asked them, group by group. Before that the owner asked the first ones how it goes now,
    and one of the things the team thought turned out not to be so. */
function theyDid(h) {
  const { id } = first(h, 'ask');
  h.made.needs(OWNER, id, 0, 'job', { known: 'heard', said: 'It has to be on the table at six, or nobody eats before practice.' });
  h.made.needs(OWNER, id, 0, 'pain-1', { known: 'heard', said: 'Every day at three I stand here, and I have no idea.' });
  h.made.needs(OWNER, id, 0, 'gain-2', { known: 'wrong', said: 'They like it when somebody asks.' });
  h.made.asked(OWNER, id, { 0: { asked: 10, yes: 5, note: 'They want to see one week before they pay.' }, 1: { asked: 10, yes: 3, note: 'I had to ask at the desk first.' }, 2: { asked: 10, yes: 1 } });
}
/* The owner tried both ideas once. Choosing took less time by more than was agreed, and the trips stayed too many. */
const TRIED = {
  [KNOWN]: { before: 25, after: 4, minutes: 35, saw: 'Nobody asked for something new. They asked when we eat.' },
  [STREET]: { before: 3, after: 2, minutes: 20, saw: 'I brought my neighbour the wrong yoghurt.' },
};
/* So the owner was right about what most people get wrong, at home. Whether most people really think that, the owner asked
   five of them. One already saw it the same way. */
const ASKED = 'I asked five parents at school what a dinner app needs most. Four of them said more recipes.', SEES_IT_TOO = 'I thought I was the only one who is done with choosing';
/* And showed the offers to other parents on that square, a few of them each: the best two again, to others. */
const SHOWN = [
  { [LOOK]: { shown: 6, did: 2, hours: 1 }, [THREE]: { shown: 6, did: 4, hours: 2, saw: 'Two of them asked if it can go to whoever passes the shop.' }, [SEVEN]: { shown: 5, did: 1, cost: 4, hours: 2, saw: 'One of them gave the card back.' } },
  { [LOOK]: { shown: 5, did: 1, hours: 1 }, [THREE]: { shown: 5, did: 3, hours: 1 } },
];
/** The owner fills in what came of what was tried side by side, by what each of them is called. */
function came(h, rows) {
  const t = h.tries.get(first(h, 'side').id);
  h.tries.fill(OWNER, t.id, Object.fromEntries(t.go.ids.map(id => [id, rows[h.tries.title(t, id)]])), { done: true });
}

/* The first group of forty people, week after week: how many the owner asked, most of them with those offers, how many
   did it and how many pay. They try it for two weeks, and then they pay every four. */
const COUNTS = [[10, 5, 0], [37, 16, 0], [37, 16, 3], [37, 17, 6], [38, 18, 8], [38, 19, 10], [38, 21, 12], [39, 24, 15], [39, 27, 18], [40, 30, 22], [40, 34, 28]], MONTH = 4;
/* What the owner sees them do from that week on: first it fits them, then new ones come by themselves, and then one
   brings the next. After ten weeks everybody there who needs it comes to this business. */
const SEES = { 2: { same: 'some' }, 4: { same: 'yes', back: 'some' }, 6: { back: 'yes', come: 'no' }, 7: { come: 'some' }, 8: { come: 'yes', tell: 'no' }, 9: { tell: 'some' }, 10: { tell: 'yes', whole: 'yes' } };
const HALF = { same: 'yes', back: 'yes', come: 'some' }, ALL = { same: 'yes', back: 'yes', come: 'yes', tell: 'yes', whole: 'yes' };
/** The owner fills in, as every week, what they see that group do. */
function countAgain(h, week) {
  const { id, group } = h.made.beachNow(), [asked, yes, paid] = COUNTS[week], times = COUNTS.filter((_, i) => i <= week && (week - i) % MONTH === 0).reduce((a, [, , n]) => a + n, 0);
  h.made.asked(OWNER, id, { [group.n]: { asked, yes, paid, in: times * PRICE, out: 2 * week, seen: SEES[week] || {} } });
}
/* The day of the story on which that group came first. A week after that they are counted for the first time. */
const FOUND = 7.2;
function weekly({ h, day }) {
  const since = Math.round(day() - FOUND);
  if (since > 7 && since % 7 === 0) countAgain(h, since / 7);
}
/** And of the next ones, that go faster because one group tells the other: halfway, and when they are captured. */
function sees(h, seen, asked, yes, paid) {
  const { id, group } = h.made.beachNow();
  h.made.asked(OWNER, id, { [group.n]: { asked, yes, paid, in: paid * PRICE, out: 12, seen } });
}
/** A day of the test: the owner fills in the one before, and shows people only the versions that still count. */
async function testDay(x) {
  const { h, wait } = x, e = h.store.all('experiment').at(-1);
  wait(1);
  weekly(x);
  await fillIn(h, openDays(h), e.id, few, Math.floor((Date.parse(h.now()) - Date.parse(e.startedAt)) / DAY) - 1);
  if (toHide(h, h.experiments.get(e.id))) hidden(h, e.id);
}
/** The days go by until so many are left, and the owner fills in each of them. each: what else happens on a day. */
async function live(x, until, people, each = () => {}) {
  for (let day = 0; x.left() > until + 0.5; day++) { x.wait(1); await fillIn(x.h, [localDay(x.h.now())], null, people(), day); each(x); }
}

/* Each point goes on from the one before it, or from the one it names. x: { h, ask, wait(days), day(), left() }: day is
   how many days the story has taken, and left how many there are until today, where it ends. */
const STORY = {
  asked: async ({ h, ask }) => { startBusiness(h, IDEA); await interviewTurn(h, ask, ''); },
  misses: async ({ h, ask }) => { await interviewTurn(h, ask, ANSWER); },
  planned: async ({ h, ask }) => { await interviewTurn(h, ask, WRONG); },
  agreed: async ({ h }) => { agree(h); h.workflow.set(OWNER, 'apart', { of: { kind: BOXES.kind, text: BOXES.text, site: BOXES.site, look: true } }); },
  taken: async ({ h, ask }) => { await run(h, ask); },
  /* Little can be lost with these ideas, so nobody has to say yes to them first: the owner tries them. */
  trying: async ({ h, ask, wait }) => { wait(1); yes(h, 'made'); await run(h, ask); },
  seen: async ({ h, wait }) => { wait(2); came(h, TRIED); h.edge.found(OWNER, 'others', { is: 'yes', source: ASKED }); h.edge.heard(OWNER, SEES_IT_TOO); },
  model: async ({ h, ask }) => { await run(h, ask); },
  groups: async ({ h, ask, wait }) => { wait(1); yes(h, 'made'); await run(h, ask); },
  asking: async ({ h, wait }) => { wait(0.2); yes(h, 'made'); },
  side: async ({ h, ask, wait }) => { wait(3); theyDid(h); await run(h, ask); },
  again: async ({ h, wait }) => { wait(3); came(h, SHOWN[0]); },
  sources: async ({ h, ask, wait }) => { wait(3); came(h, SHOWN[1]); await run(h, ask); },
  yes: async ({ h, ask }) => { typeIn(h); await run(h, ask); },
  running: async x => {
    const { h, wait } = x;
    wait(1);
    for (const t of h.tasks.list({ status: 'open' })) h.tasks.complete(OWNER, t.id, { checks: t.serves.map(ref => ({ ref, result: 'pass', checkedBy: 'person', evidence: 'Two families went through it on their own phones.' })), note: 'Two families tried it.' });
    yes(h, 'approval');
    for (let i = 0; i < 9; i++) await testDay(x);
    wait(1); /* yesterday is still to be filled in */
  },
  result: async x => {
    for (let i = 0; i < 40 && x.h.experiments.get('exp-1').status === 'running'; i++) await testDay(x);
    await run(x.h, x.ask);
  },
  pitstop: async ({ h, ask }) => { shownToAll(h, 'exp-1'); await run(h, ask); },
  after: async ({ h, wait }) => { wait(1); h.made.decide(OWNER, first(h, 'pitstop').id, { what: 'change' }); },
  /* More people come by themselves in its last three weeks: two whole ones, whatever day of the week it is today. */
  growth: async x => live(x, REST, () => (x.left() < REST + 21 ? many : few), weekly),
  /* The first group is captured, and then the ones next to it, one after the other, until nobody is left. */
  captured: async x => { await live(x, REST - 3, () => many); countAgain(x.h, 10); },
  next: async ({ h, ask }) => { await run(h, ask); },
  only: async x => {
    const { h, wait } = x;
    wait(0.4); yes(h, 'made');
    await live(x, 40, () => many);
    h.made.asked(OWNER, first(h, 'ask').id, { 0: { asked: 10, yes: 7, note: 'The parents at the other school told me.' }, 1: { asked: 10, yes: 4 } });
    await live(x, 28, () => many);
    sees(h, HALF, 60, 45, 34);
    await live(x, 16, () => many);
    sees(h, ALL, 150, 128, 112);
    h.made.pick(OWNER, h.made.beachNow().id, 1);
    await live(x, 8, () => many);
    sees(h, HALF, 18, 14, 11);
    await live(x, 0, () => many);
    sees(h, ALL, 28, 25, 24);
    h.made.alone(OWNER, h.made.beachNow().id);
  },
  /* A week after the owner decided how to go on, the first group is to be counted again: beside the story too. */
  counting: { from: 'after', then: async ({ h, wait }) => { wait(7); } },
  /* The owner asks for the offer that was held back. Now much can be lost with whatever the team makes, so people don't
     decide it by what they do: the team weighs it, and the owner decides. */
  made: { from: 'side', then: async ({ h, ask, wait }) => { wait(1); h.tries.stop(OWNER, first(h, 'side').id, ALLERGY); await run(h, ask); } },
  /* The first group is known, and the team doesn't work on it yet. */
  landed: { from: 'asking', then: async ({ h, wait }) => { wait(3); theyDid(h); } },
  /* An agent from outside joins, and its question waits: beside the story, not in it. */
  guest: { from: 'asking', then: async ({ h, ask, wait }) => { wait(3); theyDid(h); addOutside(h, { name: 'Max', how: 'hand', app: 'ChatGPT' }); await run(h, ask); } },
};
export const POINTS = Object.keys(STORY);
/* How many days ago the story began, and how many are left once it grows. */
const LONG = 121, REST = 46;

export class Example {
  constructor({ today = new Date(), ask = answers() } = {}) {
    const slow = fn => async input => { await breath(); return fn(input); };
    this.ask = Object.assign(slow(ask), { search: slow(ask.search), canSearch: ask.canSearch });
    /* It goes from noon to noon, so that no day is left out or comes twice when the clocks change. */
    this.today = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12).getTime();
    this.begin = this.today - LONG * DAY;
    this.kept = new Map();
  }

  /** The business as it is at a point of its story: a store of its own every time, and the clock that belongs to it. */
  async at(point) {
    const { text, time } = await this.reach(point);
    return { store: MemoryStore.load(JSON.parse(text)), now: () => new Date(time).toISOString() };
  }

  /** The way to a point goes past every point before it, and each is passed only once. */
  reach(point) {
    if (!this.kept.has(point)) this.kept.set(point, this.go(point));
    return this.kept.get(point);
  }

  async go(point) {
    const i = POINTS.indexOf(point), tale = STORY[point], from = tale.from || (i > 0 ? POINTS[i - 1] : '');
    const was = from ? await this.reach(from) : null;
    let time = was ? was.time : this.begin;
    const h = new Harness({ store: was ? MemoryStore.load(JSON.parse(was.text)) : new MemoryStore(), now: () => new Date(time).toISOString() });
    await (tale.then || tale)({ h, ask: this.ask, wait: days => { time += days * DAY; h.tick(); }, day: () => (time - this.begin) / DAY, left: () => (this.today - time) / DAY });
    return { text: JSON.stringify(h.store.dump()), time };
  }

  /** Ideas from the leverage map, and a business taken apart: what the start page can show before there is a business. */
  async ideas() { return findIdeas(this.ask, { picks: ['sequence'], words: '', seen: [] }); }

  async pieces() { return { id: 'a-example', at: new Date(this.begin).toISOString(), ...(await takeApart(this.ask, { kind: BOXES.kind, text: BOXES.text, site: BOXES.site, more: '', look: true })) }; }
}
