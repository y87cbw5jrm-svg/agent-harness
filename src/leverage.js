/* The leverage map. Value comes from changing something people need changed, and a lot of what can do the
   work is there already: energy that is released, effort that is spent, attention, knowledge, machines
   that stand idle. There are three ways to put it to use for almost no money:
   - redirect    find another use for energy or effort that is already being spent;
   - coordinate  bring people together whose own plans fit each other;
   - inform      improve a decision, so that what is there already does more.

   A business that starts from the map starts at no cost. The team finds one change with leverage behind
   it and writes a test sheet for it: what changes for whom, what already does the work, and a first test
   that costs the owner some time and no money. What it may cost later is on the sheet too, apart from the
   test. What is measured, and which result means dropping the idea, is fixed before the test. The owner
   then tries it once, fills in two numbers, and those decide (made.js): real numbers, not opinions.

   What a change is worth to people is the opportunity cost it saves: what they get back, for the best other
   thing they would do with it. An idea says from the start what that is. A number that nobody knows stays
   unknown, and all of it is a guess until the people who need the change say so, or numbers show it. Only
   the owner can tell, so only the owner fills that in.

   The map is a place to look, not a list to choose from: the best change is one somebody can't stop
   thinking about, for people who need it. And it is one that others leave alone, because they think something
   about the problem that isn't so. So an idea also says what that is, or that there is nothing like it, and its
   first test shows who is right (edge.js). */
import { need, clean, list, money, dayOf } from './util.js';
import { KNOWN } from './pve.js';
import { ASK, METHOD, beliefLines, checkBelief } from './edge.js';

/** The step of the workflow that works from the map. */
export const LEVERAGE = 'leverage';

/** Where to look, in one question. */
export const SEARCH = 'Where is a lot of energy, intelligence, attention or motivation already being spent that could do much more if it were organised differently?';
/** What makes a test a good first one. */
export const USEFUL_TEST = 'Can someone see or measure a benefit before anybody buys anything?';

export const WAYS = {
  redirect: { name: 'Redirect', line: 'Find another use', what: 'Put energy or effort that is already being spent to another use.', look: 'Look for a process that pays to throw away what another process pays to get.' },
  coordinate: { name: 'Coordinate', line: 'Align people’s plans', what: 'Bring people together who each have their own reason, and whose reasons fit each other.', look: 'Where would two willing people be helped by finding each other at the right moment?' },
  inform: { name: 'Inform', line: 'Improve a decision', what: 'Change a decision, so that what is there already gives more.', look: 'One decision about where to put something today can save a whole crew work tomorrow.' },
};

/** Leverage that exists without anybody's help and costs nothing to use. equipment: it may take equipment
    to catch it, so it is seldom where to start with no money at all. */
export const SOURCES = [
  { id: 'gravity', way: 'redirect', name: 'Gravity', gives: 'Movement, separation, drainage', equipment: true },
  { id: 'sunlight', way: 'redirect', name: 'Sunlight', gives: 'Heating, drying, light', equipment: true },
  { id: 'wind', way: 'redirect', name: 'Wind', gives: 'Movement, cooling, evaporation', equipment: true },
  { id: 'temperature', way: 'redirect', name: 'Temperature differences', gives: 'Heat that moves by itself', equipment: true },
  { id: 'waste', way: 'redirect', name: 'Waste streams', gives: 'Materials and energy that are thrown away' },
  { id: 'spare', way: 'redirect', name: 'Spare capacity', gives: 'Machines, rooms and hours that stand idle' },
  { id: 'interest', way: 'coordinate', name: 'Self-interest', gives: 'Activity that organises itself' },
  { id: 'attraction', way: 'coordinate', name: 'Social attraction', gives: 'Attention and introductions' },
  { id: 'reputation', way: 'coordinate', name: 'Reputation', gives: 'Trust that is there already' },
  { id: 'competition', way: 'coordinate', name: 'Competition', gives: 'Many people solving the same problem' },
  { id: 'network', way: 'coordinate', name: 'Network effects', gives: 'Users who create value for other users' },
  { id: 'curiosity', way: 'inform', name: 'Curiosity', gives: 'People who look into things because they want to' },
  { id: 'knowledge', way: 'inform', name: 'Existing knowledge', gives: 'Thinking that somebody already did' },
  { id: 'information', way: 'inform', name: 'Available information', gives: 'A better use of what is there already' },
  { id: 'time', way: 'inform', name: 'Time and repetition', gives: 'Results that add up' },
];

/** What a change is worth, and how to count it. Every rule is there because people easily forget it. */
export const VALUE = {
  name: 'Opportunity cost saved',
  what: 'What people get back, for the best other thing they would do with it.',
  rules: [
    ['Only the best other use counts.', 'You can use an hour once, so don’t add up everything you could do with it.'],
    ['What nobody uses is worth nothing yet.', 'Hours that a crane gets back save nobody anything while no work waits for it.'],
    ['What is paid for already isn’t saved.', 'The crane costs the same, whatever it does.'],
    ['The change asks something too.', 'Take off the time and effort it costs the people who work with it.'],
    ['It is a guess until they say so.', 'Only the people who need the change know what they would do with what they get back.'],
  ],
  /* What to ask them, best while the owner tries the idea with them. */
  ask: 'What would you do with what you get back, and what is that worth to you?',
};

/** Changes to get good at, each with what it gives people back, the best other use they may have for that, and
    a first test at no cost. business: what it could become. */
export const CHANGES = [
  { id: 'capacity', way: 'redirect', name: 'Capacity brokerage', before: 'Idle machine', after: 'Booked hours', who: 'Machine shop', uses: ['spare'], business: 'Bringing spare capacity to people with work for it',
    gives: 'The machine hours that stand idle now', use: 'A job that someone waits for',
    test: 'Match an idle machine slot with one real job. Ask both sides to check the timing and the specifications.', measure: 'Hours both sides would book at an agreed rate.' },
  { id: 'offcuts', way: 'redirect', name: 'By-product matching', before: 'Leftover offcuts', after: 'Usable stock', who: 'Workshop', uses: ['waste'], business: 'Finding someone who needs what somebody else throws away',
    gives: 'The material that is thrown away now', use: 'Parts that a maker would buy new',
    test: 'Compare a workshop’s spare offcuts with a nearby maker’s list of materials, sizes and quantities.', measure: 'Usable pieces, after checking size, collection and transport.' },
  { id: 'heat', way: 'redirect', name: 'Heat recovery', before: 'Discarded heat', after: 'Hot wash water', who: 'Dairy', uses: ['temperature', 'waste'],
    gives: 'The fuel that heats the water now', use: 'That money, for what the dairy needs most',
    test: 'Ask a site manager when cooling runs and when hot water is needed. Put both on one timeline.', measure: 'Hours that overlap. Temperature and cost still need checking.' },
  { id: 'drying', way: 'redirect', name: 'Air-dried linen', before: 'Wet laundry', after: 'Dry linen', who: 'Laundry', uses: ['wind', 'sunlight'],
    gives: 'Dryer hours', use: 'Loads that wait for the dryer now',
    test: 'With a rack you already own, time two similar damp cloths. Give one more airflow and keep the light the same.', measure: 'Minutes to the same dryness. Repeat it with the places swapped.' },
  { id: 'irrigation', way: 'redirect', name: 'Watering by gravity', before: 'Water higher up', after: 'Watered crops', who: 'Grower', uses: ['gravity'],
    gives: 'The hours it takes to pump or carry water', use: 'Work that makes the harvest better',
    test: 'Sketch a tank and a garden that are there already. Mark the height of the water and of the highest outlet.', measure: 'The difference in height. A drop alone doesn’t promise enough flow.' },
  { id: 'logistics', way: 'coordinate', name: 'Planning together', before: 'Scattered tasks', after: 'Shared schedule', who: 'Dispatcher', uses: ['interest'], business: 'Planning the work of people who drive and carry already',
    gives: 'The hours drivers wait now', use: 'One more delivery on the same day',
    test: 'Take three delivery windows and two drivers who are free. Draft one schedule and ask both drivers to check it.', measure: 'Conflicts and minutes of waiting, compared with the old plan.' },
  { id: 'trade', way: 'coordinate', name: 'Trade brokerage', before: 'Offers and needs', after: 'Agreed trade', who: 'Buyer and seller', uses: ['interest', 'competition'], business: 'Bringing buyers and sellers to a deal',
    gives: 'The hours of searching and comparing', use: 'The work they earn their money with',
    test: 'Find one buyer’s request and two competing offers. Compare the full cost and the delivery dates with the buyer.', measure: 'An offer the buyer and the supplier are both willing to accept.' },
  { id: 'introductions', way: 'coordinate', name: 'Introductions', before: 'Two strangers', after: 'An introduction', who: 'Friends of friends', uses: ['attraction', 'network'], business: 'Introductions by people who know you both',
    gives: 'The evenings spent on people who don’t fit', use: 'An evening with someone who does',
    test: 'Ask a few friends who like the idea to suggest introductions. Keep the group small enough to answer everyone yourself.', measure: 'Pairs who both agree, and want to talk a second time.' },
  { id: 'referral', way: 'coordinate', name: 'Referrals', before: 'A good reputation', after: 'A warm referral', who: 'New client', uses: ['reputation'], business: 'A network of people who vouch for each other',
    gives: 'The weeks of looking for someone to trust', use: 'The job itself, done weeks sooner',
    test: 'Ask a former client if you may introduce a provider to someone with a specific need. Check first that they fit.', measure: 'Introductions that lead to a useful conversation.' },
  { id: 'brief', way: 'inform', name: 'Research brief', before: 'Scattered facts', after: 'A clear brief', who: 'Founder', uses: ['information', 'curiosity'], business: 'Research for people who have to decide',
    gives: 'The hours of reading', use: 'Talking to customers',
    test: 'Turn five public sources into a short answer to one founder’s question. Link every claim to its source.', measure: 'Time to find a right answer, with and without the brief.' },
  { id: 'decision', way: 'inform', name: 'Decision support', before: 'Uncertain choice', after: 'A decision rule', who: 'Buyer', uses: ['information'], business: 'Helping people choose with data anyone can get',
    gives: 'The money a wrong choice costs', use: 'The offer that fits better',
    test: 'Ask a buyer for three criteria before comparing offers. Change the most uncertain assumption and compare again.', measure: 'The point where the preferred offer changes.' },
  { id: 'research', way: 'inform', name: 'Research together', before: 'Individual insights', after: 'Shared findings', who: 'Research team', uses: ['curiosity', 'knowledge'], business: 'A network of curious people who answer hard questions',
    gives: 'The hours of finding out the same thing twice', use: 'The next question',
    test: 'Ask three volunteers to look into the same question on their own. Check where their answers differ.', measure: 'Checked findings that one person alone would have missed.' },
  { id: 'sequence', way: 'inform', name: 'A better order', before: 'Poor sequencing', after: 'Fewer moves', who: 'Warehouse', uses: ['knowledge', 'time'], business: 'Making work go faster by doing it in another order',
    gives: 'Crane hours', use: 'Orders that wait for the crane now',
    test: 'Replay ten orders with the old rule and with a new one. Use only what was known when each order came in.', measure: 'All moves and missed deadlines under each rule.' },
];

/** The same change in other lines of work: where else a skill could help. */
export const PROCESSES = [
  { name: 'Industrial heating', way: 'redirect', before: 'Waste heat', after: 'Hot water', leverage: 'Heat pumps', ask: 'When do cooling and heating overlap?' },
  { name: 'Power supply', way: 'redirect', before: 'Steady input', after: 'Power at peaks', leverage: 'Batteries or flywheels', ask: 'Which peak goes over the grid limit?' },
  { name: 'Desalination', way: 'redirect', before: 'Seawater', after: 'Fresh water', leverage: 'Pumps and membranes', ask: 'Where could the pressure of the brine be used again?' },
  { name: 'Food processing', way: 'redirect', before: 'Fresh produce', after: 'Longer shelf life', leverage: 'Cooling and drying', ask: 'Where does produce wait the longest?' },
  { name: 'Demolition', way: 'redirect', before: 'Old buildings', after: 'Reusable parts', leverage: 'Tools and salvage lists', ask: 'Who could use a door or a beam from the list again?' },
  { name: 'Construction', way: 'coordinate', before: 'Plans', after: 'Built structures', leverage: 'Prefabrication and cranes', ask: 'Which late delivery stalls the assembly?' },
  { name: 'Logistics', way: 'coordinate', before: 'Stored cargo', after: 'Timed deliveries', leverage: 'Cranes and scheduling', ask: 'Which loads are moved twice?' },
  { name: 'Manufacturing', way: 'coordinate', before: 'Raw stock', after: 'Precision parts', leverage: 'CNC tools and robots', ask: 'Which jobs could share one tool setup?' },
  { name: 'Steel recycling', way: 'inform', before: 'Mixed scrap', after: 'Cleaner scrap', leverage: 'Sensors and sorters', ask: 'Which rejects contain copper?' },
  { name: 'Textile recycling', way: 'inform', before: 'Mixed fabrics', after: 'Sorted fibres', leverage: 'Infrared sensors and AI', ask: 'Which blends are hardest to recognise?' },
  { name: 'Mining', way: 'inform', before: 'Mixed rock', after: 'Sorted ore', leverage: 'Sensors and separators', ask: 'Which rock could skip the crusher?' },
  { name: 'Agriculture', way: 'inform', before: 'Weedy rows', after: 'Fewer weeds', leverage: 'Cameras and lasers', ask: 'Which weeds are missed in sample pictures?' },
  { name: 'Engineering', way: 'inform', before: 'Design idea', after: 'Tested model', leverage: 'Models and simulation', ask: 'Does the model predict a test from the past?' },
  { name: 'Administration', way: 'inform', before: 'Mixed forms', after: 'Routed cases', leverage: 'Rules and AI', ask: 'Which cases go to the wrong desk?' },
];

/** Leverage that still costs something, and what: why costs are listed apart from the first test. */
export const PAID = [
  { what: 'Gravity, sun, wind and waste heat', lets: 'Move water, dry materials or win back heat', costs: 'Equipment to catch and convert it' },
  { what: 'Oil, electricity and compressed air', lets: 'Power engines, motors or air tools', costs: 'Fuel, power and maintenance' },
  { what: 'Tools, robots and catalysts', lets: 'Repeat a movement or speed up a reaction', costs: 'Equipment, materials and control' },
  { what: 'Computing, software and AI', lets: 'Repeat a useful decision many times', costs: 'Computing time, and people who check it' },
  { what: 'Expertise, trust and networks', lets: 'Bring the right people together', costs: 'People’s time and attention' },
  { what: 'Capital, and the use of equipment', lets: 'Put a machine that is there to work on a job', costs: 'The owner’s terms, and running costs' },
];

/** What an idea from the map looks like when it works. */
export const EXAMPLE = {
  title: 'Fewer moves for the same crane',
  text: 'In a warehouse, someone moves steel coils of 30 tonnes with a crane. A better order to store them in takes away 20% of the crane’s moves. That is room for more work without another crane, another worker or more fuel, and it can be paid from a share of the savings that were checked.',
  /* Why nobody had made it yet: what everybody thought, and what was so (edge.js). */
  why: 'Why had nobody made that change?', most: 'More work needs another crane', instead: 'The coils are stored in the wrong order',
  /* The same change as opportunity cost: what the freed hours are worth, and when they are worth nothing. */
  ask: 'What is that worth?',
  value: 'Not what the crane costs: that is paid for already. It is worth the best other thing the crane can do with the hours it gets back. Say that is 6 hours a week, and an hour of moving orders is worth €45.',
  cases: [
    { when: 'Orders wait for the crane', worth: 270, what: 'It moves them in those 6 hours.' },
    { when: 'Nothing waits for the crane', worth: 0, what: 'Nobody uses those 6 hours yet.' },
  ],
};

/** The parts of an idea, in the order of the test sheet. */
export const PARTS = ['What happens today', 'What becomes possible', 'Who needs it, and where they are stuck', 'What already does the work, for free',
  'The first test, at no cost', 'Whose permission or equipment it needs', 'Who would pay to repeat it, and on what terms'];
const TEST_PART = PARTS[4];

export const EVERY = { once: 'once', day: 'a day', week: 'a week', month: 'a month', year: 'a year' };
/** The most of the owner's time a first test may take: one working day. */
export const MAX_MINUTES = 480;
const MAX_COSTS = 8;

export const sourceOf = id => SOURCES.find(s => s.id === id) || null;

/* An amount of money above zero: €20, 20 euro, USD 5. €0 is no amount. */
const CODES = 'EUR|USD|GBP|CHF|AUD|JPY|CNY|INR|SEK|NOK|DKK|PLN|kr|euros?|dollars?|cents?';
const N = '(\\d(?:[\\d.,]*\\d)?)';
const MONEY = new RegExp(`[€$£¥₹]\\s?${N}|${N}\\s?[€£¥₹]|\\b(?:${CODES})\\s?${N}|${N}\\s?(?:${CODES})\\b`, 'gi');
/** The amounts of money a text names, above zero. */
export function amountsIn(text) {
  return [...String(text).matchAll(MONEY)].filter(m => /[1-9]/.test(m[1] || m[2] || m[3] || m[4])).map(m => m[0].trim());
}

/** In the middle of a sentence: "Use" becomes "use", and "AI" and "I" stay as they are. */
export const low = text => (/^(?:[A-Z][A-Z]|I\b)/.test(text) ? text : text[0].toLowerCase() + text.slice(1));

const numeric = x => (typeof x === 'string' && x.trim() && Number.isFinite(Number(x)) ? Number(x) : x);
const count = x => x.toLocaleString('en-US', { maximumFractionDigits: 2 });
const sayMoney = (x, currency) => money(x, currency, Number.isInteger(x) ? 0 : 2);

/* The number and the period have their own place, so "3 hours of searching a week" is 3 a week, of hours of
   searching. */
const PERIODS = Object.entries({ day: 'day|dag|tag|jour', week: 'week|woche|semaine', month: 'month|maand|monat|mois', year: 'year|jaar|jahr|an' })
  .map(([id, words]) => [id, new RegExp(`\\s+(?:an?|per|each|every|elke|pro|par)\\s+(?:${words})$`, 'i')]);
function takeApart(raw) {
  const [, first, rest] = /^(\d+(?:[.,]\d{1,2})?)\s+(\S.*)$/.exec(raw) || [];
  const what = rest || raw, [every, words] = PERIODS.find(([, re]) => re.test(what)) || [];
  return { what: every ? what.replace(words, '') : what, amount: first ? Number(first.replace(',', '.')) : null, every };
}

/** The opportunity cost an idea saves, checked. what: what people get back; use: the best other thing they
    would do with it, one thing; amount: how much they get back, and worth: what that is worth to them in
    money, both for every day, week, month or year, and null while nobody knows it; source: where that comes
    from. From an agent it is always a guess, and a number without a source is made up. The owner can say
    that people told them (known: heard) or that numbers show it (seen), and that it is worth nothing to
    them, because they have no other use for it (worth: 0). */
export function checkSaves(raw, { owner = false } = {}) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'An idea says what opportunity cost it saves, because that is what it is worth to people: saves: { what, use, amount, every, worth, source }. what is what they get back, like "crane hours", and use the best other thing they would do with it.');
  const text = clean(raw.what, 80), said = takeApart(text), number = x => (x == null || x === '' ? null : numeric(x)), isNumber = x => typeof x === 'number' && Number.isFinite(x);
  const what = said.what, source = clean(raw.source, 300);
  const amount = number(raw.amount) ?? said.amount, worth = number(raw.worth);
  const use = worth === 0 ? '' : clean(raw.use, 200);
  const every = clean(raw.every, 10).toLowerCase() || said.every || 'week';
  const known = (owner && clean(raw.known, 10).toLowerCase()) || 'guess';
  need(what, 'saves.what says what people get back, in a few words, like "crane hours".');
  need(use || worth === 0, 'saves.use says the best other thing they would do with what they get back: one thing, like "move orders that wait for the crane".');
  need(amount === null || (isNumber(amount) && amount > 0), 'saves.amount is how much they get back: a number above 0, or null while nobody knows it.');
  need(worth === null || (isNumber(worth) && worth >= 0), 'saves.worth is what that is worth to them in money: a number, or null while nobody knows it.');
  need(every in EVERY, `every is one of: ${Object.keys(EVERY).join(', ')}.`);
  need((said.amount ?? amount) === amount && (said.every || every) === every, `“${text}” in saves.what doesn’t go with amount ${amount} and every ${every}. Leave the number and the period out of what.`);
  need(KNOWN.includes(known), `How it is known is one of: ${KNOWN.join(', ')}.`);
  need(known === 'guess' || source, 'Say who told you, or which numbers show it. Without that it is a guess.');
  need(owner || worth !== 0, 'What people have no other use for saves them nothing. Find who does have a use for it, or leave saves.worth null while nobody knows it.');
  need(owner || source || (amount === null && worth === null), 'saves.source says where a number comes from: the plan, the owner’s own numbers, or a public source by its name. Leave a number null while nobody knows it, and never make one up.');
  return { what, use, amount, every, worth, known, source };
}

/** What an idea says about the problem that others don't see, checked. plan: what the plan says about that. An idea that
    rests on the same says { plan: true, test }, with what its own test shows. undefined: nobody asked, on a sheet from before
    there was such a question, or the owner's. null: there is nothing others don't see, and then anybody can do the same. */
function seen(raw, plan, owner) {
  if (raw === undefined && owner) return undefined;
  need(raw !== undefined, 'Say in belief what most people think about this problem that isn’t so, and why this change is there for the taking because of it: belief: { most, instead, saw, who, test }. Take { plan: true, test } when it is what the plan says already, and null when you see nothing that others don’t.');
  const same = raw === 'plan' || (raw && raw.plan === true);
  need(!same || plan, 'The plan doesn’t say yet what others don’t see, so write it out: belief: { most, instead, saw, who, test }.');
  return same ? checkBelief({ ...plan, ...(clean(raw.test) ? { test: raw.test } : {}) }, { owner: true }) : checkBelief(raw, { owner });
}

/** The test sheet of an idea, checked: which way, what already does the work, what changes, how long the
    first test takes, what is measured and when the idea is dropped, and apart from the test, what it may
    cost later and the opportunity cost it saves. parts is the text beside it. An agent's first test names
    no amount of money at all: that is a rule anyone can check, in every language. An agent always says what
    the idea saves, and what others don't see; the owner may leave both open. plan: what the plan says that
    others don't see. */
export function checkSheet(raw, parts = [], { owner = false, plan = null } = {}) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'An idea from the leverage map comes with its test sheet: { way, uses, before, after, minutes, measure, saves, belief, costs }.');
  const way = clean(raw.way, 20).toLowerCase();
  need(way in WAYS, `way is one of: ${Object.keys(WAYS).join(', ')}.`);
  const uses = [...new Set(list(raw.uses).map(x => { const k = clean(x, 60).toLowerCase(); return (SOURCES.find(s => s.id === k || s.name.toLowerCase() === k) || { id: k }).id; }).filter(Boolean))];
  const odd = uses.filter(id => !sourceOf(id));
  need(uses.length && uses.length <= 4 && !odd.length, `uses names 1 to 4 sources on the map${odd.length ? `, and "${odd[0]}" isn't one` : ''}. The sources: ${SOURCES.map(s => s.id).join(', ')}.`);
  const before = clean(raw.before, 60), after = clean(raw.after, 60);
  need(before && after && before.toLowerCase() !== after.toLowerCase(), 'Say what changes in a few words each: before, like "Poor sequencing", and after, like "Fewer moves".');
  const minutes = numeric(raw.minutes);
  need(Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES, `minutes is how long the first test takes the owner: a whole number up to ${MAX_MINUTES}, one working day. Make the test smaller if it takes longer.`);
  const m = raw.measure && typeof raw.measure === 'object' ? raw.measure : {};
  const measure = { what: clean(m.what, 120), better: clean(m.better, 10).toLowerCase(), least: numeric(m.least), percent: m.percent === true };
  need(measure.what, 'measure.what says what is counted or measured before and after, like "crane moves for the same ten orders".');
  need(['more', 'less'].includes(measure.better), 'measure.better is "more" or "less": which way the number goes when the idea helps.');
  need(typeof measure.least === 'number' && Number.isFinite(measure.least) && measure.least > 0, 'measure.least is the smallest change that counts: a number above 0. Anything less means dropping the idea.');
  need(!measure.percent || measure.better === 'more' || measure.least <= 100, 'Nothing can go down by more than 100%.');
  const costs = list(raw.costs).map(c => {
    need(c && typeof c === 'object', 'Each cost is { what, amount, every }.');
    const what = clean(c.what, 120), amount = c.amount == null || c.amount === '' ? null : numeric(c.amount), every = clean(c.every, 10).toLowerCase() || 'once';
    need(what, 'Say what each cost is for.');
    need(amount === null || (typeof amount === 'number' && Number.isFinite(amount) && amount >= 0), `The cost of “${what}” is a number, or null while nobody knows it.`);
    need(every in EVERY, `every is one of: ${Object.keys(EVERY).join(', ')}.`);
    return { what, amount, every };
  }).filter(c => c.amount !== 0);
  need(costs.length <= MAX_COSTS, `At most ${MAX_COSTS} costs: only what matters.`);
  const s = raw.saves, open = owner && (!s || !['what', 'use', 'amount', 'worth'].some(k => s[k] != null && s[k] !== ''));
  const saves = open ? null : checkSaves(s, { owner });
  if (!owner) {
    const paid = amountsIn((parts.find(p => p.name === TEST_PART) || {}).text || '');
    need(!paid.length, `The first test costs nothing, so it names no money, and yours says “${paid[0]}”. Think of a test that needs none. What it may cost later goes in costs; what someone would pay goes in “${PARTS[6]}”.`);
  }
  const belief = seen(raw.belief, plan, owner);
  return { way, uses, before, after, minutes, measure, costs, ...(saves ? { saves } : {}), ...(belief === undefined ? {} : { belief }) };
}

/** What is known now about the opportunity cost an idea saves: what the owner found out, or else what is on
    its sheet. null: nobody has looked at it yet. */
export const savesOf = m => m.found || (m.sheet && m.sheet.saves) || null;

/* ---- in words ---- */

/** How much the number has to change, like "down by at least 10%". */
export const ruleText = m => `${m.better === 'more' ? 'up' : 'down'} by at least ${count(m.least)}${m.percent ? '%' : ''}`;

/** What something costs later, like "€12 a month". */
export const costText = (c, currency) => (c.amount == null ? 'nobody knows how much yet' : `${sayMoney(c.amount, currency)} ${EVERY[c.every]}`);

/** What people get back, like "6 crane hours a week". */
export const backText = s => (s.amount == null ? `${s.what[0].toUpperCase()}${s.what.slice(1)}` : `${count(s.amount)} ${low(s.what)} ${EVERY[s.every]}`);

/** What that is worth to them, like "€270 a week". '' while nobody knows it. */
export const worthText = (s, currency) => (s.worth == null ? '' : `${sayMoney(s.worth, currency)} ${EVERY[s.every]}`);

/** The same for one of what they get back, like "€45 for each", so that anyone can see whether it makes sense. */
export const eachText = (s, currency) => (s.worth && s.amount && s.amount !== 1 ? `${sayMoney(Math.round((s.worth / s.amount) * 100) / 100, currency)} for each` : '');

/** What it says when an amount is missing: what the owner can still ask. */
export const unknownText = s => (s.worth !== null ? '' : `Nobody knows yet ${s.amount === null ? 'how much that is, or what' : 'what'} it is worth to them`);

/** How anyone knows it. you: the owner reads it. */
export const sourceText = (s, { you = false } = {}) => (s.known === 'heard' ? `They told ${you ? 'you' : 'the owner'} so: ${s.source}`
  : s.known === 'seen' ? `The numbers show it: ${s.source}` : s.source ? `A guess, based on: ${s.source}` : 'A guess so far');

/** What the opportunity cost is called. Of an idea that was dropped, nobody gets anything back. */
export const savesTitle = trial => (trial && !trial.skipped && !trial.held ? 'Opportunity cost it would have saved' : VALUE.name);

/** The opportunity cost an idea saves, in a few sentences. */
export function savesText(s, currency, { you = false } = {}) {
  if (!s) return 'Nobody has looked at this yet';
  const parts = s.worth === 0 ? [`${backText(s)}, but they have no other use for it, so it saves them nothing yet`]
    : [backText(s), `The best other use: ${low(s.use).replace(/\.$/, '')}`, s.worth === null ? unknownText(s) : `That is worth ${[worthText(s, currency), eachText(s, currency)].filter(Boolean).join(', or ')}`];
  return [...parts, sourceText(s, { you })].join('. ');
}

/** What the costs on a sheet are called. Until the idea is tried, nobody has to think about them. */
export const laterText = trial => (!trial ? 'What it may cost later, only if it holds' : trial.skipped || trial.held ? 'What it may cost later' : 'What it would have cost later');

/** What two measurements say, held against what was agreed before the test. far: how far it went, compared with what was
    agreed, so that ideas with different measures can be laid side by side. */
export function judge(measure, before, after) {
  for (const [name, x] of [['before', before], ['after', after]]) need(typeof x === 'number' && Number.isFinite(x) && x >= 0, `Fill in what you measured ${name} the change: a number, 0 or more.`);
  const up = measure.better === 'more';
  need(!measure.percent || before > 0 || up, 'It was 0 before, so it can’t go down. Measure something that is there, or go on without the test.');
  const moved = up ? after - before : before - after;
  /* From nothing there is no percentage: then anything at all counts. */
  const size = !measure.percent ? moved : before > 0 ? (moved / before) * 100 : after > 0 ? Infinity : 0;
  const held = size >= measure.least - 1e-9;
  const change = !moved ? 'no difference' : size === Infinity ? 'something where there was nothing'
    : `${count(Math.abs(Math.round(size * 10) / 10))}${measure.percent ? '%' : ''} ${(moved > 0) === up ? 'more' : 'less'}`;
  return { held, far: size / measure.least, text: `From ${count(before)} to ${count(after)}: ${change}. ${held ? 'It holds' : 'It doesn’t hold'}, because it had to go ${ruleText(measure)}.` };
}

/** What a sheet says beside its text, a line for each thing: [what, text]. you: the owner reads it. */
export function sheetLines({ sheet, trial, found }, currency, { you = false } = {}) {
  if (!sheet) return [];
  const { way, uses, before, after, minutes, measure, costs } = sheet;
  return [
    ['The change', `${before} → ${after}`],
    ...(sheet.belief ? beliefLines(sheet.belief, { you }) : sheet.belief === null ? [['What others don’t see', 'Nothing, so everybody can make this change']] : []),
    ['How', `${WAYS[way].name}: ${low(WAYS[way].line)}`],
    ['Runs on', uses.map(id => sourceOf(id).name).join(', ')],
    [savesTitle(trial), savesText(savesOf({ sheet, found }), currency, { you })],
    ['The first test costs', `${money(0, currency, 0)}, and about ${minutes} minutes of ${you ? 'your' : 'the owner’s'} time`],
    ['Measured', `${measure.what[0].toUpperCase()}${measure.what.slice(1)}. It has to go ${ruleText(measure)}, or the idea is dropped`],
    [laterText(trial), costs.map(c => `${c.what}: ${costText(c, currency)}`).join('; ') || 'nothing we know of'],
    ...(trial ? [['Tried', trialText({ sheet, trial }, { you })]] : []),
  ];
}

/** What came of the test, in a line. */
export function trialText({ sheet, trial }, { you = false } = {}) {
  if (trial.skipped) return `Not tried: ${you ? 'you' : 'the owner'} went on without the test.`;
  return `${dayOf(trial.at)}. ${judge(sheet.measure, trial.before, trial.after).text}${trial.minutes ? ` It took ${trial.minutes} minutes.` : ''}${trial.note ? ` ${you ? 'You wrote' : 'The owner wrote'}: ${trial.note}` : ''}`;
}

/** The map as text, for whoever looks for an idea on it. */
export function mapText() {
  const change = c => `${c.before} → ${c.after} (${c.who}): ${c.name}. Gives back: ${low(c.gives)}; the best other use: ${low(c.use)}. First test: ${c.test} Measure: ${c.measure}`;
  return [
    `${SEARCH} Three ways to use leverage that exists already:`,
    ...Object.entries(WAYS).map(([id, w]) => [
      `${w.name.toUpperCase()} (${id}): ${w.what} ${w.look}`,
      `  Sources: ${SOURCES.filter(s => s.way === id).map(s => `${s.id} (${s.name}: ${low(s.gives)}${s.equipment ? '; may take equipment' : ''})`).join('; ')}`,
      ...CHANGES.filter(c => c.way === id).map(c => `  - ${change(c)}`),
      `  In other lines of work: ${PROCESSES.filter(p => p.way === id).map(p => `${p.name}, ${low(p.before)} → ${low(p.after)}: ${p.ask}`).join(' ')}`,
    ].join('\n')),
    `Which change is still there to make? ${ASK} ${METHOD.join(' ')}`,
    `What still costs something: ${PAID.map(p => `${low(p.what)}: ${low(p.costs)}`).join('; ')}.`,
    `What a change is worth is the opportunity cost it saves: ${low(VALUE.what)} ${VALUE.rules.map(r => r.join(' ')).join(' ')}`,
    `An example: ${EXAMPLE.text} ${EXAMPLE.ask} ${EXAMPLE.value} ${EXAMPLE.cases.map(c => `${c.when}: ${low(c.what)} That saves ${c.worth ? `€${c.worth} a week` : 'nothing'}.`).join(' ')}`,
  ].join('\n');
}
