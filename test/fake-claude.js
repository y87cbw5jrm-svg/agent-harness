/* A stand-in for Claude in the app's tests: it reads the prompt the app sends and answers the way a
   model would, as JSON. The three agents answer a little differently, so that the meetings have
   something to decide: ana and ben draft the same analysis, which merges, and cas another; ana and ben
   draft different tests and cas passes; every agent votes for the draft it thinks best, and gives the
   one with the most votes the better chance. Faults:
   - lensMissing leaves a lens out of ana's first analysis, so the harness refuses it and the app asks
     again.
   - passAnalysis: n: everyone passes in the first n meetings on an analysis, so nobody drafts anything.
   - urgentCopy: the guided test pushes with false urgency, so the launch checks block it and the team
     has to rewrite it.
   - uiKit: the PvE names a UI kit, and every version says what it is built from.
   - offKit (with uiKit): the guided week is built with an effects library outside the kit, so the
     launch checks block it and the team rewrites it from the kit.
   - budget: the daily advertising budget in the PvE, 150 by default. It decides how many agents the
     team has; agents after cas answer the way ana does, a little less sure.
   - steps: the steps of the workflow the interview proposes, once the plan is complete.
   - urgentStep: what ana makes for a step first pushes with false urgency, so the harness refuses it and
     the app asks again.
   - passMake: n: everyone passes in the first n meetings on something to make.
   - paidTest: the first test ana makes for an idea from the leverage map costs money, so the harness
     refuses it and the app asks again.
   - paidIdeas: n: of the ideas for an owner without one, the first n have a test that costs money.
   - lossModel: in the first business model ana makes, every customer costs more than they pay, so the harness
     refuses it and the app asks again.
   - web: what looking something up brings: found by default, nothing (no page for what it says), busy (not
     now), fails (not here, after all), or off when this viewer can't look anything up.
   - allBears: ana first says that a business falls over without any of its parts, so the harness refuses it and
     the app asks again.
   - paidBack: n: of the ways to put a business together again, the first n have a test that costs money.
   - bigGroup: the groups ana finds first are as big as a country, so the harness refuses them and the app asks
     again.
   - looseNeed: what a group needs, as a model writes it in a hurry: under another name, one thing in a list, a list
     in one line, and "left alone" where nothing is given.
   - pit: what the team advises at a pit stop: go_on, unless it says change or stop.
   - canLose: n: the plan says that the owner can miss n in all for trying things out, so little to lose means that
     real people decide. tryHours: n: and how many hours a week they have for it.
   - muchToLose: [ids]: what these agents draft can't be undone, and customers pay for it when it goes wrong.
   - danger: ben sees a danger in the draft that has this in it.
   - hastyStakes: what can be lost, as a model writes it in a hurry: signs in the amounts, "our own loss" for us.
   - belief: the plan says what others don't see: true, or loose when it is written down in a hurry, under other names.
   - noBelief: the first idea ana makes says nothing about what others don't see, so the harness refuses it and the app
     asks again.
   - loose: the plan and the advice of a pit stop as a model writes them when it doesn't look closely: wishes
     without an id or with one twice, "Go on" for go_on, a change without its wrapping, ids with "business:".
   - wordy: names and sentences as long as a real model tends to write them.
   - wait: the days before it is clear whether someone pays, in every test design. */
import { apart, BOX_PARTS, FACTS, PAGES, REBUILT } from './boxful.js';
import { HOUSES, NURSES, ONLY, SQUARE, after, beach, group, others } from './groups.js';

const text = input => (Array.isArray(input) ? input.map(t => t.content).join('\n\n') : String(input));

const DRAFT = {
  title: 'Weekly meal planner',
  request: 'A meal-planning app for busy families, paid monthly.',
  problem: 'Parents who both work decide at six what the family eats. It takes them half an hour a day, and food goes to waste.',
  deliver: { deliverable: 'A subscription business that pays for itself', audience: 'Busy families who cook at home', outcome: 'They plan a week of meals in minutes and keep paying because it helps' },
  direction: [{ label: 'How do people pay?', value: 'A 14-day free trial, then €6 a month. Cancelling takes one click.' }],
  wishes: [
    { id: 'W1', text: 'I don’t want to think about dinner at six.', importance: 'high', known: 'guess' },
    { id: 'W2', text: 'I want to stop whenever I like.', who: 'Parents who tried a planner before', importance: 'normal', known: 'heard', source: 'Three parents at school' },
  ],
  requirements: [
    { text: 'People who pay stay glad they did.', check: 'Refunds as a share of payments, every week.', metric: 'refunds/paid <= 5%', from: ['W2', 'owner'] },
    { text: 'Marketing is honest: no false urgency, hidden costs or pressure.', check: 'Every launch passes the launch checks.', from: ['owner', 'law'] },
  ],
  preferences: [{ text: 'More trial users become paying customers.', metric: 'paid/trial: increase', from: ['W1'] }],
  boundaries: ['Delivering groceries.', 'Advice for people on a diet from a doctor.'],
  risks: [{ risk: 'Families stop after the first week, because planning feels like work.', measure: 'The first plan is ready within five minutes.' }, { risk: 'Too few people try it to learn anything.', measure: 'Start with parents at two schools nearby.' }],
  howToCheck: 'Look at the weekly numbers: visits, trials, payments and refunds.',
  currency: 'EUR',
};

/* What others don't see, in the plan. Written in a hurry it has another name for why, and a line in place of nothing. */
export const BELIEF = { most: 'Families want more recipes to choose from', instead: 'They are tired of choosing', saw: 'They save forty recipes and cook the same five.', who: 'parents who gave up on every recipe app', test: 'More of them pay when the week is chosen for them. When most people are right, more of them pay with more recipes.' };
const HASTILY = [{ most: BELIEF.most, instead: `${BELIEF.instead}.`, why: BELIEF.saw, who: '', test: BELIEF.test }];

/* The same plan, written down loosely. */
const LOOSE = {
  wishes: [{ ...DRAFT.wishes[0], id: 'w1', importance: 'Very high' }, { ...DRAFT.wishes[1], id: 'W1' }, { text: 'I want to eat what is in season.', known: 'heard' }, { id: 'W9', text: '' }],
  requirements: [{ ...DRAFT.requirements[0], from: 'business:W1, Owner' }, { ...DRAFT.requirements[1], from: ['law', 'W9'] }],
};

const KIT = { text: 'Pages are built from one UI kit, so they look like this business.', ui: 'shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page' };
const IN_KIT = { libraries: ['shadcn/ui', 'Sonner'], effects: 0 };
const OFF_KIT = { libraries: ['shadcn/ui', 'Aceternity UI'], effects: 2 };
/* Versions as they are drafted: with what they are built from when the PvE has a UI kit. */
const built = (versions, ui) => versions.map((v, i) => (ui ? { ...v, ui: i && ui.off ? OFF_KIT : IN_KIT } : v));

const LENS_IDS = ['lindy', 'selection', 'crowds', 'minority', 'daoist', 'extraction', 'tacit', 'bottlenecks', 'leverage'];

function analysis(lenses, priceFirst = false) {
  return {
    title: priceFirst ? 'The price comes first' : 'What to test first',
    question: 'Which change gets more trial users to pay, without more refunds?',
    situation: 'A new meal planner with a 14-day trial. No real data yet.',
    causeMap: [{ area: 'Trial experience', drivers: [{ name: 'First week', causes: ['No plan made in week one', 'Too many choices'] }] }],
    lenses: Object.fromEntries(lenses.map(id => [id, { finding: id === 'minority' ? 'One picky eater decides what the whole family plans.' : `Seen through ${id}: early habits decide who stays.`, evidence: 'weak' }])),
    explanations: [
      { id: 'E1', title: 'No first plan', claim: 'Trial users who never make a first plan leave', observation: 'Users who make a plan in week one pay far more often', test: 'Guide new users to make a first plan on day one' },
      { id: 'E2', title: 'Price shock', claim: 'The price after the trial surprises people', observation: 'Cancellations cluster on the day the trial ends', test: 'Show the price clearly from day one' },
    ],
    testOrder: priceFirst ? { order: ['E2', 'E1'], why: 'A surprise at the price would spoil any other test.' } : { order: ['E1', 'E2'], why: 'E1 is cheapest to test and would change the most.' },
    scale: 'If every planner guided users this way, it would stop being a difference.',
    overturn: 'If guided users pay no more often than others.',
    conclusion: priceFirst ? 'Show the price from day one first.' : 'Start with a guided first week.',
    evidence: [{ claim: 'Habits form in the first week', source: 'experience', kind: 'exp', strength: 'weak' }],
  };
}

const VERSIONS = [
  { name: 'Control', description: 'The app as it is', copy: 'Plan your week in minutes.' },
  { name: 'Guided week', description: 'A guided first plan on day one, with the price shown from the start', copy: 'Make your first plan now: it takes three minutes. €6 a month after the 14-day trial.' },
];

const TASKS = [
  { title: 'Build the guided first week', plan: 'Design the day-one flow; test it with two people.', serves: ['business:P1'] },
  { title: 'Count trials and payments per version', plan: 'Tag each trial with its version; export daily.', serves: ['P1', 'business:R1'] },
];

function design(me, urgentCopy, ui, wait) {
  const time = { dailyTraffic: 100, maxDays: 28, ...(wait ? { wait } : {}) };
  if (me === 'ben') {
    return {
      explanation: 'E2', title: 'The price from day one', hypothesis: 'If the price shows from day one, then fewer people cancel when the trial ends. Traffic is a guess.',
      objective: 'P1', baseline: 8, mde: 4, ...time,
      variants: built([
        { name: 'Control', description: 'The app as it is', copy: 'Plan your week in minutes.' },
        { name: 'Price shown', description: 'The price on every trial screen', copy: 'Plan your week in minutes. €6 a month after the 14-day trial.' },
      ], ui && { off: false }),
      tasks: [{ title: 'Show the price on the trial screens', serves: ['business:P1'] }],
    };
  }
  return {
    explanation: 'E1', title: 'A guided first week', hypothesis: 'If new users are guided to make a first plan, then more of them pay, because the habit forms early. Traffic is a guess.',
    objective: 'P1', baseline: 8, mde: 4, ...time,
    variants: built([
      { name: 'Control', description: 'The app as it is', copy: 'Plan your week in minutes.' },
      { name: 'Guided week', description: 'A guided first plan on day one', copy: urgentCopy ? 'Hurry: make your first plan now. This offer ends tonight.' : 'Make your first plan now: it takes three minutes.' },
    ], ui),
    tasks: TASKS,
  };
}

/* What the agents make in a step of the workflow, part by part. ana and ben make the same, which merges;
   cas makes a shorter one. */
const PARTS = {
  'Who they are': 'Parents who both work, with children between 4 and 14. They cook at home on at least four evenings a week.',
  'What they want to get done': 'Know on Sunday what everyone eats all week, and shop once.',
  'What holds them back': 'They tried a planner before and stopped after two weeks, because choosing seven dinners took too long.',
  'Where to find them': 'School newsletters, parenting forums and recipe blogs.',
  'The words they use': '“What are we eating tonight?” and “I don’t want to think about it any more.”',
  'What we still guess, and how to find out': 'That they plan on Sunday evening. Ask ten of them when they last made a plan, and what they were doing.',
  'What you get': 'Seven dinners planned in five minutes, with one shopping list for the whole week.',
  'Who it is for': 'Families who cook at home and are tired of deciding every evening.',
  'What it costs': 'The first 14 days are free. After that it is €6 a month.',
  'Why this one': 'You start from what your family already likes to eat, so nobody has to learn anything new.',
  'If it isn’t for you': 'Stop with one click, at any time. You keep your recipes.',
  Headline: 'Dinner for the whole week, planned in five minutes',
  'First lines': 'Tell us what your family likes. You get seven dinners and one shopping list, and you can change all of it.',
  'How it works': '1. Choose how many people eat along.\n2. Pick the dinners you like, or let us choose.\n3. Take the shopping list to the shop.',
  'Questions people ask': 'Can I change a dinner? Yes, at any time.\nDo I have to pay first? No, the first 14 days are free.',
  'The button': 'Plan my first week',
  'How people find you': 'They search for “what to eat this week”, or a friend sends them a plan. Watch: visits.',
  'What they see first': 'A finished week, for a family like theirs. Watch: how many of 100 visitors stay longer than ten seconds.',
  'The first small step': 'They choose three dinners they like, without an account. Watch: trials.',
  'How they decide to buy': 'After two weeks they have cooked from two plans, and they see what it costs to go on. Watch: paying customers.',
  'After they buy': 'Every Sunday they get a new plan to change or keep. Watch: how many open it.',
  'How they come back and tell others': 'They share a week with friends in one tap. Watch: new people who come through a shared plan.',
  'The weakest stage, and what to test there': 'The first small step: most people leave before they have chosen a dinner. Test a first week that is already filled in.',
  'What this week is about': 'Back to school: quick dinners for evenings with sports practice.',
  'The posts, ready to use': 'Monday: “Five dinners you can have on the table in 20 minutes.”\nThursday: “What we cook when practice ends at seven.”',
  'Where and when': 'On Instagram, and in the newsletter of the school. Both at four in the afternoon.',
  'How we see that it works': 'More people who come by themselves next week than this week.',
  'Why this group first': 'They think about dinner at the same gate every day, and each of them decides for a whole family. When it helps ten of them, the others see it.',
  'How you ask them, for nothing': 'Stand at the gate on three days between three and half past, and ask one parent at a time. Do the same with the other groups, where somebody lets you in.',
  'How the team captures the whole group': 'Make the first ten plans by hand, every Sunday. Ask on Thursday what they cooked, and make the next plan better with that.',
  'Where it goes from there': 'From this school to the others in town, because the children know each other from sports. Then to the towns around it.',
  'What waits until then': 'An app, advertising, and every other kind of family. The page speaks to these people and to nobody else.',
  'What we expected': 'That a guided first week would get more people to pay.',
  'What the numbers say': 'It did: 12 of every 100 trials paid, against 8.',
  'Where we were wrong': 'We thought the price would matter more. Nobody who left named it.',
  'What we do differently now': 'We show a finished example before we ask for anything.',
  'What to try next': 'The reminder on Sunday, because people who miss it don’t come back.',
  'What happens today': 'Most shopping lists are in the order people think of things, so they walk back and forth through the shop.',
  'What becomes possible': 'The same groceries in one walk through the shop, without going back for anything.',
  'Who needs it, and where they are stuck': 'Parents who shop after work with a child along. They lose the most time at the end, looking for what they forgot.',
  'What already does the work, for free': 'The shop keeps its shelves in the same order, and people write a list anyway. Only the order of the list changes.',
  'The first test, at no cost': 'Shop twice with the same ten things: once with the list as you wrote it, and once with it in the order of the shop. Time both.',
  'Whose permission or equipment it needs': 'Nobody’s. You need a phone with a clock.',
  'Who would pay to repeat it, and on what terms': 'Families who plan their meals already, as a part of the planner they pay for every month.',
  'Where the business stands': 'People find the planner and start the free trial. Most of them still stop when it ends.',
  'What we made, next to the plan': 'The guided first week answers what people want most. Nobody has asked them yet whether they would miss it.',
  'How the team works': 'We were too sure about the last test, and we need longer than we thought to write a page.',
  'What they get back': 'Two hours every week, and no more talk about dinner at five o’clock. Most would spend them with the children.',
  'How it reaches them': 'Schools and sports clubs tell parents about it in the letter they send anyway. Parents try it on their phone and pay there.',
  'How you stay in touch': 'A new plan every Sunday, and an answer the same day when they write.',
  'What they pay for, and how': 'For every month that a new plan is there on Sunday. They pay less than one bag of forgotten groceries.',
  'What it runs on': 'What families like to eat already, and recipes the owner may use. The planner itself is there.',
  'What has to be done': 'The agents make the plans every week. The owner answers what people write, about two hours a week.',
  'Who else does part of it': 'Schools and clubs tell parents. They get a page with quick dinners for evenings with practice. If they stop, parents still tell each other.',
  'What it costs to run': 'A place for the website and the fee on each payment. No ads before families pay.',
};

/* What the team advises at a pit stop, and what becomes different in the plan. */
const PIT = {
  go_on: { title: 'Go on, and ask five customers', text: 'The plan still fits what happened. Ask five customers this week what they would miss most.', changes: [] },
  change: {
    title: 'Ask more of ourselves on refunds', text: 'Far fewer people want their money back than we allow, and customers asked for something the plan doesn’t have.',
    changes: [
      { why: 'Fewer than 3 of every 100 people wanted their money back, four weeks in a row.', change: { op: 'update', section: 'requirements', id: 'R1', item: { metric: 'refunds/paid <= 3%' } } },
      { why: 'Three customers asked for it in the same week.', change: { op: 'add', section: 'wishes', item: { text: 'I want one shopping list for the whole week.', importance: 'high', known: 'heard', source: 'Three customers who wrote in' } } },
    ],
  },
  stop: { title: 'Nobody stays after the trial', text: 'Two tests changed nothing, and every new customer costs more than they pay.', changes: [] },
};
/* The same changes without their wrapping. */
const flat = ({ why, change }) => ({ reason: why, ...change, ...(change.id ? { id: `business:${change.id}` } : {}) });

/* The test sheet of an idea: cas looks in another direction, and sees nothing there that others don't. */
const LIST = { most: 'Shopping takes long because the shop is big and busy', instead: 'People walk back and forth, because their list isn’t in the order of the shop', saw: 'Somebody with ten things on a list passed the bread three times.', who: 'parents who shop with a child along', test: 'The same ten things take less time in the order of the shop. When most people are right, it takes as long as before.' };
const sheetOf = me => (me === 'cas'
  ? { belief: 'none', way: 'coordinate', uses: ['interest'], before: 'Everyone shops alone', after: 'One shop for the street', minutes: 90, measure: { what: 'trips to the shop in one week', better: 'less', least: 2, percent: false }, saves: { what: 'trips to the shop', use: 'An evening at home', amount: null, every: 'week', worth: null, source: '' }, costs: [] }
  : { belief: LIST, way: 'inform', uses: ['knowledge', 'time'], before: 'A list in any order', after: 'One walk through the shop', minutes: 60, measure: { what: 'minutes in the shop for the same ten things', better: 'less', least: '15%' }, saves: { what: 'minutes in the shop', use: 'Eat with the children', amount: '15', every: 'week', worth: null, source: 'one trip the owner timed' }, costs: [{ what: 'A map of every shop', amount: null, every: 'month' }, { what: 'Someone who keeps the maps right', amount: 200, every: 'month' }] });

/* The sums of a business model, by where the agent starts, so that no two are the same. The second is written
   loosely: signs in the amounts, and the words people use for how often. */
const pays = { what: 'Subscription', amount: 6, every: 'month', source: 'the plan' }, fee = { what: 'Fee on a payment', amount: 2, every: 'share', source: 'the price list of the bank' }, site = { what: 'A place for the website', amount: 10, every: 'month', source: 'the bill of last month' };
const tell = { text: 'Schools put it in the letter they send to parents.', part: 'channels', find: 'Ask the head of one school this week.' }, ahead = { text: 'Families pay before their first plan is there.', part: 'income', find: 'Ask five families to pay for next month today.' };
const MODELS = {
  have: { title: 'A plan every Sunday', shape: 'direct', per: 'family', income: [pays], each: [fee], fixed: [site], hours: 2, must: [ahead, tell] },
  people: { title: 'Dinner, decided for you', shape: 'People pay for what they get', per: 'one family', income: [{ ...pays, amount: '€6', every: 'monthly' }], each: [{ ...fee, amount: '2%', every: 'of what they pay' }, { what: 'Help by email', amount: 'unknown', every: 'a month', source: '' }], fixed: [{ ...site, amount: '€10', every: 'per month' }], hours: '3 hours', must: [ahead, { text: 'They still use it after two months', part: 'contact', find: 'Look who opens the plan on Sunday.' }] },
  offer: { title: 'Shops pay for a place on the list', shape: 'sides', per: 'shop', income: [{ what: 'A place on the list', amount: 25, every: 'month', source: 'what a shop pays for the letter of the school' }], each: [fee], fixed: [site], hours: 4, must: [{ text: 'Shops pay to be on the list', part: 'income', find: 'Ask two shops for one month.' }, tell] },
  money: { title: 'Free for nine in ten', shape: 'free', per: 'family that pays', income: [pays], each: [fee, { what: 'Families who use it for nothing', amount: 1, every: 'month', source: 'ten free families for each one that pays, at €0.10' }], fixed: [site], hours: 2, must: [ahead, { text: 'One in ten families pays', part: 'income', find: 'Count it among the first fifty.' }] },
};
/* It leaves out what the owner found out not to be true once the harness says so. */
const modelFrom = (start, loss, t) => {
  const { title, ...m } = MODELS[start], no = (/The owner found out that “([^”]+)” isn’t true\. Make/.exec(t) || [])[1];
  if (no) m.must = [...m.must.filter(x => x.text !== no), { text: 'Clubs pay for all their families at once.', part: 'income', find: 'Ask the board of one club.' }];
  return { start, ...m, ...(loss ? { each: [{ what: 'A cook', amount: 9, every: 'month', source: 'what a cook asks' }] } : {}) };
};

/* Ideas for an owner without one, from the changes on the leverage map, each with what it gives people back. */
const back = (what, use, more) => ({ what, use, amount: null, every: 'week', worth: null, source: '', ...more });
const CRANE = { most: 'Loading takes long because there is only one crane', instead: 'The crane goes back all the time, because the stones lie in the wrong order', saw: 'It lifted the same stone three times to load one truck.', who: 'crane drivers', test: 'The same ten orders take fewer moves in a better order. When most people are right, they take as many.' };
const idea = (title, before, after, more) => ({
  belief: CRANE, title, way: 'inform', uses: ['knowledge', 'time'], before, after, who: 'Small warehouses with one crane. The crane is the bottleneck on busy days.', free: 'The crane, the crew and the list of orders are there every day.',
  test: 'Take the list of ten past orders. Play them out on paper in the old order and in a better one, and count the moves.', minutes: 60,
  measure: { what: 'crane moves for the same ten orders', better: 'less', least: 10, percent: true },
  saves: back('crane hours', 'move orders that wait for the crane now'), costs: [{ what: 'A tool that keeps the order up to date', amount: null, every: 'month' }],
  idea: `I help small warehouses go from ${before.toLowerCase()} to ${after.toLowerCase()}. They keep their crane and their crew, and only the order changes.`, ...more,
});
const IDEAS = [
  idea('Fewer moves for the crane', 'Poor sequencing', 'Fewer moves'),
  idea('One route for the street', 'Scattered rides', 'One shared ride', { belief: null, way: 'coordinate', uses: ['interest'], costs: [], saves: back('evening drives', 'stay home with the children') }),
  idea('Offcuts for makers', 'Leftover wood', 'Usable stock', { belief: { most: 'Leftover wood is waste', instead: 'Makers want short boards, because they saw them short anyway', saw: 'Somebody bought two metres and sawed it in five at the door.', who: '', test: 'Makers take the short ones when they lie next to the long ones. When most people are right, nobody does.' }, way: 'redirect', uses: ['waste'], saves: back('boards a maker buys new now', 'buy better tools', { amount: 40, worth: '60', every: 'month', source: 'the price list of the sawmill' }), costs: [{ what: 'A van', amount: 35, every: 'day' }, { what: 'A place to keep the wood', amount: 60, every: 'month' }] }),
];
const MORE_IDEAS = [idea('Shifts that fit', 'Gaps in the week', 'Full shifts', { belief: null, way: 'coordinate', uses: ['interest'], saves: back('hours of calling around', 'serve the customers who wait') }), idea('The question behind the form', 'Mixed forms', 'Routed cases', { belief: 'Nothing.', saves: back('forms sent to the wrong desk', 'answer the cases that wait') })];

/* A business taken apart, by the side from which the agent starts, so that no two are the same: which parts hold it
   up, and which ones nobody would miss. */
const SIDES = {
  people: { title: 'Nobody has to decide', core: 'Somebody else decides what is for dinner, and it is there', falls: ['value', 'income', 'work'], same: ['contact', 'costs'], without: {} },
  work: {
    title: 'Exactly enough', core: 'A kitchen that knows on Sunday what everybody eats on Thursday', falls: ['needs', 'work', 'income'], same: ['channels', 'contact'],
    without: { value: 'People would still get dinners, and choose them by themselves', channels: 'Friends would tell each other anyway', needs: 'Nobody else packs exactly enough for two', costs: 'Fewer people would try it' },
  },
  money: {
    title: 'Paid before it is bought', core: 'People pay for dinner before the food is bought', falls: ['value', 'income'], same: ['partners', 'costs'],
    without: { contact: 'People would wonder where their box is', work: 'Somebody else could choose the dinners', partners: 'Any other post would do' },
  },
};
const HOLDS = { falls: 'It falls over without it', worse: 'Gets worse', same: 'Nobody would miss it' };
/* Only what the question gives a number was found on a page. Without that nobody knows an amount. The money side
   writes it down loosely: signs in the amounts, the words for what happens, and the pieces by what to do with them. */
function pieces(t, side, { all = false } = {}) {
  const { title, core, falls, same, without } = SIDES[side], found = /^\[1\] /m.test(t), { about, ...rest } = apart(), loose = side === 'money';
  const holds = id => (all || falls.includes(id) ? 'falls' : same.includes(id) ? 'same' : 'worse');
  const row = x => (x.source && !found ? { ...x, amount: null, source: '' } : loose && x.amount ? { ...x, amount: x.every === 'share' ? `${x.amount}%` : `€${x.amount}`, every: x.every === 'share' ? 'of what they pay' : 'weekly', source: `fact ${/\d+/.exec(x.source)[0]}` } : x);
  return {
    title, about: about.map(x => ({ ...x, holds: loose ? HOLDS[holds(x.part)] : holds(x.part), without: without[x.part] || x.without, facts: found ? (x.facts || []).map(n => (loose ? `[${n}]` : n)) : [] })),
    apart: {
      ...(t.includes('"of": {"kind"') ? { of: { kind: 'business', text: 'The shop around the corner', site: '' } } : {}), ...rest, core, income: rest.income.map(row), each: rest.each.map(row), fixed: rest.fixed.map(row),
      ...(loose ? { per: 'one household', use: { keep: 'Let people pay before you buy anything', change: ['Start with five families you know'], 'leave out': 'The ads' } } : {}),
    },
  };
}

/* The groups an agent finds from the place where it starts looking. Who makes do is written down loosely: "about 60",
   signs in one line or in a list, and the yardstick in a part of its own. After the first group is won everybody
   looks at who comes after them, and when nobody wanted it, at other people. */
const line = ({ is, why }) => `${is[0].toUpperCase()}${is.slice(1)}: ${why}`;
const loosely = ({ signs, size, next, ...g }, i) => ({ ...g, size: `about ${size}`, signs: i ? Object.entries(signs).map(([sign, s]) => ({ sign, ...s })) : Object.fromEntries(Object.entries(signs).map(([k, s]) => [k, line(s)])), next: next.length > 1 ? next : next[0].name });
const FOUND = {
  known: ['Start at one school gate', () => beach({ groups: [HOUSES, SQUARE, NURSES].map(name => group(name)) })],
  here: ['A warm meal on a late shift', () => ({ measure: { yes: 'Leave an address and pick a day to start.', ask: 'about 10', least: '3 of the 10' }, minutes: '120 minutes', only: `${ONLY}.`, groups: [NURSES, HOUSES].map((name, i) => loosely(group(name), i)) })],
  makes: ['One house, and then the street', () => beach({ groups: [group(HOUSES), group(SQUARE)] })],
};
/* What a group needs, written in a hurry. */
const hastily = ({ need: { job, pains, gains }, ...g }) => ({ ...g, needs: { jobs: [job], pains: pains.map((x, i) => (i ? { text: x.what, gives: 'Left alone.' } : { what: x.what, gives: x.answer })), gains: gains[0].what } });
function found(t, big, hasty) {
  const where = /Where you start looking: “([^”]+)”/.exec(t)[1], side = { 'Who you know already': 'known', 'Who comes already': 'here' }[where] || 'makes';
  if (t.includes('Now find who comes next')) return { title: 'The other schools in town', beach: after() };
  if (t.includes('and no group hangs low, so find others')) return { title: 'Where people eat late', beach: others() };
  const [title, groups] = FOUND[side], b = groups();
  if (hasty && side === 'here') b.groups = b.groups.map(hastily);
  return { title, beach: big ? { ...b, groups: [group(SQUARE, { name: 'Parents who both work', size: 2000000, source: 'The bureau for statistics' }), ...b.groups.slice(1)] } : b };
}

function made(t, me, urgent, paid, { pit, loose, loss, all, big, hasty, blind }) {
  const name = /Task: make your own version of “([^”]+)”/.exec(t)[1];
  if (t.includes('"apart": {')) {
    const { title, about, apart } = pieces(t, /Start on the side of the (\w+)/.exec(t)[1], { all }), names = [...t.matchAll(/\{"name": "([^"]+)", "text": "\.\.\.", "facts"/g)].map(m => m[1]);
    return { title, serves: ['P1'], apart, parts: about.map(({ part, ...x }, i) => ({ name: names[i], text: me === 'cas' ? BOX_PARTS[part].split(/(?<=[.!?]) /)[0] : BOX_PARTS[part], ...x })) };
  }
  const parts = [...t.matchAll(/\{"name": ("(?:[^"\\]|\\.)*"), "text": "\.\.\."\}/g)].map(m => JSON.parse(m[1]));
  const stop = t.includes('"advice": "go_on"') ? PIT[pit] : null;
  if (stop) PARTS['What we advise, and why'] = stop.text;
  const text = p => (me === 'cas' ? (PARTS[p] || `${p}.`).split(/(?<=[.!?]) /)[0] : PARTS[p] || `${p}: as the owner asked.`);
  const title = { 'Your customers': 'Two busy parents', 'The offer': 'Seven dinners, five minutes', 'The page': 'The week, already planned', 'Marketing and sales funnel': 'From a search to every Sunday', 'Content plan': 'Back to school', 'Look back': 'A finished example works', 'The leverage map': 'The list in the order of the shop', 'Pit stop': stop && stop.title }[name] || name;
  const { belief, ...own } = sheetOf(me), sheet = t.includes('"sheet": {') ? { sheet: blind ? own : { belief: t.includes('{"plan": true, "test"') && belief !== 'none' ? { plan: true, test: 'The week that is chosen for them takes less time to shop for.' } : belief, ...own } } : {};
  if (t.includes('"beach": {')) return { ...found(t, big, hasty), serves: ['P1', 'W1'], parts: parts.map(p => ({ name: p, text: text(p) })) };
  const start = (/"model": \{"start": "(\w+)"/.exec(t) || [])[1];
  return {
    title: start ? MODELS[start].title : me === 'cas' ? `${title}, in short` : title, serves: ['P1'], ...sheet, ...(start ? { model: modelFrom(start, loss, t) } : {}),
    ...(stop ? { advice: loose ? { go_on: 'Go on', change: 'Change', stop: 'STOP' }[pit] : pit, changes: loose ? stop.changes.map(flat) : stop.changes } : {}),
    parts: parts.map((p, i) => ({ name: p, text: urgent && !i ? `Hurry, only 3 left! ${text(p)}` : paid && p.startsWith('The first test') ? `Buy a map of the shop for €20. ${text(p)}` : text(p) })),
  };
}

/** The drafts in a vote prompt: "- draft-xxxx (yours): …" up to the next one. */
export function drafts(t) {
  const part = t.slice(t.indexOf('The drafts:'));
  return [...part.matchAll(/^- (draft-[0-9a-f]+)[^\n]*\n([\s\S]*?)(?=^- draft-|^The PvE:)/gm)].map(m => ({ id: m[1], body: m[2] }));
}

/* The agenda in a meeting prompt: "- draft-xxxx, the most votes …", "drawn at random …", "the only draft". */
function agenda(t) {
  const items = [...t.matchAll(/^- (draft-[0-9a-f]+), (the most votes|drawn at random|the only draft)/gm)].map(m => ({ id: m[1], top: m[2] !== 'drawn at random' }));
  const seen = new Set();
  const unique = items.filter(i => !seen.has(i.id) && seen.add(i.id));
  return unique.length ? unique : [{ id: 'q', top: true }];
}

const FIRST = { ana: 35, ben: 45, cas: 20 };
const SECOND = { ana: 33, ben: 38, cas: 30 };
const first = me => FIRST[me] ?? 30, second = me => SECOND[me] ?? 31;
/* What an agent seals in round 1 about a draft, and in round 2 about the agenda, moved by the first remark of
   someone else. An agent in another app gets each together with the question before it. */
const sealed = (me, i) => (({ item: i.id, probability: i.top ? first(me) : 10, reason: i.top ? 'Guided onboarding often helps, but most tests end without a winner.' : 'It may matter, but it is the weaker bet.', evidence: { kind: 'exp', source: 'experience' } }));
function settled(t, me) {
  const theirs = [...t.slice(t.indexOf('What was said in the talk')).matchAll(/^- (remark-[0-9a-f]+)\b(?! \(yours\))/gm)].map(m => m[1]);
  return { estimates: agenda(t).map(i => ({ item: i.id, probability: i.top ? second(me) : 10 })), moved: theirs[0] || 'none' };
}

/* What can be lost with a draft: a little, a lot, or a little in a hurry. */
const LITTLE = { money: 0, hours: 2, undo: 'Take it down the same day.', whose: 'us', days: 7, worst: 'A few people see something that isn’t for them.', smaller: '' };
const MUCH = { ...LITTLE, undo: '', whose: 'customers', worst: 'Families count on a dinner that isn’t there, and they don’t come back.', smaller: 'One family can’t show whether it still works for ten.' };
const HASTY = { ...LITTLE, money: '€0', hours: 'about 2 hours', whose: 'Our own loss', days: '7 days', smaller: null };

/* What wordy adds to a text, by its field. */
const MORE = {
  title: ' that fits around school, work and sports practice', name: ' for the whole family',
  description: ' People open it on their phone, choose how many eat along and which evenings are busy, and get seven dinners with one shopping list. Everything can be changed afterwards, and nothing is ever ordered by itself.',
  copy: ' Choose how many people eat with you and which evenings are busy. You get seven dinners and one shopping list, and you can change all of it.',
  plan: ' Write down what someone sees on every screen, build it, and let two people who have never seen it try it on their own phones. It is ready when both of them get from the first screen to a finished week without help.',
  hypothesis: ' We expect the effect to be largest for families with children who eat at home on at least four evenings a week.',
  reason: ' Families who see a finished week on the first day have something to come back for, but many of them signed up out of curiosity, and no first screen changes that.',
  text: ' That matters most in the first two weeks, when people are still deciding whether this belongs in their week at all.',
  reply: ' If you aren’t sure yet, take the first answer: it is what most businesses like yours start with, and you can change it at any time.',
  problem: ' They start the week with good intentions, and by Wednesday it is pasta again because one of them has to stay late at work.', who: ' and gave up because choosing seven dinners took them a whole evening', source: ' who all said it without being asked, while we were waiting for our children',
  why: ' We looked at every week by itself, and it held in the busy ones and in the quiet ones, with and without a test running next to it.',
  deliverable: ', with recipes, a shopping list and reminders for the evenings that always go wrong', audience: ' on most evenings and share the cooking and the shopping between two parents',
  claim: ', because nothing in the app is theirs yet', conclusion: ' The price can come second, because a surprise at the end only matters to people who got that far.',
};
const LONG_NAMES = { trial: 'families who started a free trial', paid: 'families who pay every month', refunds: 'refunds to families who changed their mind' };
const longer = v => (Array.isArray(v) ? v.map(longer) : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'metricNames' ? LONG_NAMES : typeof x === 'string' ? x + (MORE[k] || '') : longer(x)])) : v);

export function fakeClaude({ lensMissing = false, passAnalysis = 0, urgentCopy = false, uiKit = false, offKit = false, budget = 150, wordy = false, wait = 0, steps = null, urgentStep = false, language = 'English', passMake = 0, paidTest = false, paidIdeas = 0, lossModel = false, bigGroup = false, looseNeed = false, web = 'found', allBears = false, paidBack = 0, pit = 'go_on', loose = false, belief = false, noBelief = false, canLose = null, tryHours = null, muchToLose = [], danger = '', hastyStakes = false } = {}) {
  const ui = uiKit ? { off: offKit } : null;
  const words = language === 'Dutch' ? { paid: 'betalende klanten', trial: 'proefperiodes', refunds: 'terugbetalingen' } : { paid: 'paying customers', trial: 'trials', refunds: 'refunds' };
  const draft = { ...DRAFT, ...(loose ? LOOSE : {}), ...(belief ? { belief: belief === 'loose' ? HASTILY : BELIEF } : {}), constraints: [{ text: `Advertising costs at most €${budget} a day.`, metric: `daily_spend <= ${budget}`, from: ['owner'] }, ...(uiKit ? [KIT] : []),
    ...(canLose == null ? [] : [{ text: `Trying things out may cost at most €${canLose} in all.`, metric: `to_lose <= ${canLose}`, from: ['owner'] }]),
    ...(tryHours == null ? [] : [{ text: `There are at most ${tryHours} hours a week to try things out.`, metric: `try_hours <= ${tryHours}`, from: ['owner'] }])] };
  const lose = (t, me) => (t.includes('"stakes": {"money"') ? { stakes: muchToLose.includes(me) ? MUCH : hastyStakes ? HASTY : LITTLE } : {});
  let analyses = 0;
  const analysisCalls = {}, makeCalls = {};
  const calls = [];
  const inputs = [];
  const answer = async input => (wordy ? longer(await short(input)) : short(input));
  async function short(input) {
    const t = text(input);
    const me = (t.match(/^You are (\w+)/) || [])[1];
    calls.push(t);
    inputs.push(input);
    if (t.includes('ideas on the leverage map for someone')) {
      const list = t.includes('They have seen these already') ? MORE_IDEAS : IDEAS;
      return { ideas: list.map((x, i) => (i < paidIdeas && !t.includes('refused by the harness') ? { ...x, test: `Put an advertisement of €15 in the paper. ${x.test}` } : x)) };
    }
    if (t.includes('Task: take a business apart')) {
      const { title, about, apart } = pieces(t, 'people', { all: allBears && !t.includes('refused by the harness') });
      return { title, parts: about.map(x => ({ ...x, text: BOX_PARTS[x.part] })), apart, rebuild: REBUILT.map((x, i) => (i < paidBack && !t.includes('refused by the harness') ? { ...x, test: `Put an advertisement of €15 in the paper. ${x.test}` } : x)) };
    }
    if (t.includes('write its programme of requirements')) {
      /* Turns alternate and end with the owner's, so the owner has spoken once more than Claude. */
      const owner = Array.isArray(input) ? input.filter(x => x.role === 'assistant').length + 1 : 1;
      if (owner <= 1) return { reply: 'Who is it for, and how do people pay?', suggestions: ['Busy families, a monthly subscription', 'Students, pay per week'], ready: false, language, metricNames: { paid: words.paid, trial: words.trial }, pve: { title: 'Weekly meal planner', deliver: { deliverable: 'A meal-planning app' } } };
      return { reply: `Here is the PvE: honest marketing, refunds under 5%, ads at most €${budget} a day, and more trial users paying. Do you agree?`, suggestions: [], ready: true, language, metricNames: { refunds: words.refunds }, pve: draft, ...(steps ? { steps } : {}) };
    }
    if (t.includes('Task: make your own version of')) {
      const refusedBefore = t.includes('refused by the harness');
      if (!refusedBefore) makeCalls[me] = (makeCalls[me] || 0) + 1;
      if (makeCalls[me] <= passMake) return { pass: true };
      return { ...made(t, me, urgentStep && me === 'ana' && !refusedBefore, paidTest && me === 'ana' && !refusedBefore, { pit, loose, loss: lossModel && me === 'ana' && !refusedBefore, big: bigGroup && me === 'ana' && !refusedBefore, hasty: looseNeed, all: allBears && me === 'ana' && !refusedBefore, blind: noBelief && me === 'ana' && !refusedBefore }), ...lose(t, me) };
    }
    if (t.includes('Wicked Problems analysis')) {
      const refusedBefore = t.includes('refused by the harness');
      if (!refusedBefore) analysisCalls[me] = (analysisCalls[me] || 0) + 1;
      if (analysisCalls[me] <= passAnalysis) return { pass: true };
      analyses++;
      const lenses = lensMissing && me === 'ana' && analysisCalls[me] === passAnalysis + 1 && !refusedBefore ? LENS_IDS.slice(1) : LENS_IDS;
      return analysis(lenses, me === 'cas');
    }
    if (t.includes('design one A/B test')) {
      if (me === 'cas') return { pass: true };
      return { ...design(me, urgentCopy, ui, wait), ...(t.includes('"belief": true') ? { belief: me === 'ben' ? 'false' : true } : {}), ...lose(t, me) };
    }
    if (t.includes('draft your own rewrite of the test')) {
      return { hypothesis: 'If new users are guided to make a first plan, with the price shown from the start, then more of them pay. Traffic is a guess.', variants: built(VERSIONS, ui && { off: false }) };
    }
    if (t.includes('Task: look for danger.')) {
      const bad = danger && me === 'ben' && drafts(t).find(d => d.body.includes(danger));
      return { dangers: bad ? [{ item: bad.id, which: 'whose', what: 'Children with an allergy eat what the plan says.' }] : [] };
    }
    if (t.includes('Task: say what it taught you.')) return { remarks: { ana: ['The one with fewer words did better, so leave things out first.'], cas: ['Few people saw it, so luck can explain a part of it.'] }[me] || [] };
    if (t.includes('Task: vote.')) {
      const list = drafts(t);
      const best = list.find(d => /Start with a guided first week|Guided week/.test(d.body)) || list.slice().sort((a, b) => b.body.length - a.body.length)[0];
      return { votes: { [best.id]: 3 }, ...(t.includes('Then estimate, for every draft') ? { estimates: list.map(d => sealed(me, { id: d.id, top: d === best })) } : {}) };
    }
    if (t.includes('Task: round 1.')) return { estimates: agenda(t).map(i => sealed(me, i)) };
    if (t.includes('Task: the talk.')) {
      const first = agenda(t)[0].id;
      const again = t.includes('Then round 2.') ? settled(t, me) : {};
      if (me === 'ben') return { remarks: [{ text: 'The other draft tests the price, which matters for refunds too.', ...(first !== 'q' ? { about: first } : {}) }], ...again };
      if (me === 'cas') return { remarks: [{ text: 'Refunds must stay under 5% whichever version wins.', ref: 'R1' }], ...again };
      return { remarks: [], ...again };
    }
    if (t.includes('Task: round 2.')) return settled(t, me);
    if (t.includes('the team asks to launch')) {
      return { dailySpend: me === 'ben' ? 10 : 0, tracking: { cookies: false, consent: false, marketingEmail: false, emailOptIn: false }, audience: { minorsPossible: false }, ai: { customerFacing: false, disclosure: '' }, cancellation: 'same_way', fees: { shown: true } };
    }
    throw { code: 'invalid_json', message: 'The fake doesn’t know this prompt.', text: t.slice(0, 200) };
  }
  answer.calls = calls;
  answer.inputs = inputs;
  answer.analyses = () => analyses;
  /* The web: what it says comes in words around it, and one thing it says is on none of the pages it found. */
  answer.searches = [];
  answer.canSearch = async () => web !== 'off';
  answer.search = async input => {
    answer.searches.push(text(input));
    if (web === 'fails') throw { code: 'web_search_unavailable', message: 'The web can’t be searched here.' };
    if (web === 'busy') throw { code: 'rate_limited', message: 'Too many searches now.' };
    const facts = [...FACTS, { about: 'people', text: 'Most people who order live in a city.', url: 'https://made-up.example/who' }];
    return { text: `I looked at a few pages.\n\n\`\`\`json\n${JSON.stringify({ which: 'A business that sends boxes with dinners.', facts }, null, 1)}\n\`\`\``, sources: web === 'nothing' ? [] : PAGES };
  };
  return answer;
}
