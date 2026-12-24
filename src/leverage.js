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

   The map is a place to look, not a list to choose from: the best change is one somebody can't stop
   thinking about, for people who need it. */
import { need, clean, list, money, dayOf } from './util.js';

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

/** Changes to get good at, each with a first test at no cost. business: what it could become. */
export const CHANGES = [
  { id: 'capacity', way: 'redirect', name: 'Capacity brokerage', before: 'Idle machine', after: 'Booked hours', who: 'Machine shop', uses: ['spare'], business: 'Bringing spare capacity to people with work for it',
    test: 'Match an idle machine slot with one real job. Ask both sides to check the timing and the specifications.', measure: 'Hours both sides would book at an agreed rate.' },
  { id: 'offcuts', way: 'redirect', name: 'By-product matching', before: 'Leftover offcuts', after: 'Usable stock', who: 'Workshop', uses: ['waste'], business: 'Finding someone who needs what somebody else throws away',
    test: 'Compare a workshop’s spare offcuts with a nearby maker’s list of materials, sizes and quantities.', measure: 'Usable pieces, after checking size, collection and transport.' },
  { id: 'heat', way: 'redirect', name: 'Heat recovery', before: 'Discarded heat', after: 'Hot wash water', who: 'Dairy', uses: ['temperature', 'waste'],
    test: 'Ask a site manager when cooling runs and when hot water is needed. Put both on one timeline.', measure: 'Hours that overlap. Temperature and cost still need checking.' },
  { id: 'drying', way: 'redirect', name: 'Air-dried linen', before: 'Wet laundry', after: 'Dry linen', who: 'Laundry', uses: ['wind', 'sunlight'],
    test: 'With a rack you already own, time two similar damp cloths. Give one more airflow and keep the light the same.', measure: 'Minutes to the same dryness. Repeat it with the places swapped.' },
  { id: 'irrigation', way: 'redirect', name: 'Watering by gravity', before: 'Water higher up', after: 'Watered crops', who: 'Grower', uses: ['gravity'],
    test: 'Sketch a tank and a garden that are there already. Mark the height of the water and of the highest outlet.', measure: 'The difference in height. A drop alone doesn’t promise enough flow.' },
  { id: 'logistics', way: 'coordinate', name: 'Planning together', before: 'Scattered tasks', after: 'Shared schedule', who: 'Dispatcher', uses: ['interest'], business: 'Planning the work of people who drive and carry already',
    test: 'Take three delivery windows and two drivers who are free. Draft one schedule and ask both drivers to check it.', measure: 'Conflicts and minutes of waiting, compared with the old plan.' },
  { id: 'trade', way: 'coordinate', name: 'Trade brokerage', before: 'Offers and needs', after: 'Agreed trade', who: 'Buyer and seller', uses: ['interest', 'competition'], business: 'Bringing buyers and sellers to a deal',
    test: 'Find one buyer’s request and two competing offers. Compare the full cost and the delivery dates with the buyer.', measure: 'An offer the buyer and the supplier are both willing to accept.' },
  { id: 'introductions', way: 'coordinate', name: 'Introductions', before: 'Two strangers', after: 'An introduction', who: 'Friends of friends', uses: ['attraction', 'network'], business: 'Introductions by people who know you both',
    test: 'Ask a few friends who like the idea to suggest introductions. Keep the group small enough to answer everyone yourself.', measure: 'Pairs who both agree, and want to talk a second time.' },
  { id: 'referral', way: 'coordinate', name: 'Referrals', before: 'A good reputation', after: 'A warm referral', who: 'New client', uses: ['reputation'], business: 'A network of people who vouch for each other',
    test: 'Ask a former client if you may introduce a provider to someone with a specific need. Check first that they fit.', measure: 'Introductions that lead to a useful conversation.' },
  { id: 'brief', way: 'inform', name: 'Research brief', before: 'Scattered facts', after: 'A clear brief', who: 'Founder', uses: ['information', 'curiosity'], business: 'Research for people who have to decide',
    test: 'Turn five public sources into a short answer to one founder’s question. Link every claim to its source.', measure: 'Time to find a right answer, with and without the brief.' },
  { id: 'decision', way: 'inform', name: 'Decision support', before: 'Uncertain choice', after: 'A decision rule', who: 'Buyer', uses: ['information'], business: 'Helping people choose with data anyone can get',
    test: 'Ask a buyer for three criteria before comparing offers. Change the most uncertain assumption and compare again.', measure: 'The point where the preferred offer changes.' },
  { id: 'research', way: 'inform', name: 'Research together', before: 'Individual insights', after: 'Shared findings', who: 'Research team', uses: ['curiosity', 'knowledge'], business: 'A network of curious people who answer hard questions',
    test: 'Ask three volunteers to look into the same question on their own. Check where their answers differ.', measure: 'Checked findings that one person alone would have missed.' },
  { id: 'sequence', way: 'inform', name: 'A better order', before: 'Poor sequencing', after: 'Fewer moves', who: 'Warehouse', uses: ['knowledge', 'time'], business: 'Making work go faster by doing it in another order',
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

/** In the middle of a sentence: "Use" becomes "use", and "AI" stays "AI". */
export const low = text => (/^[A-Z][A-Z]/.test(text) ? text : text[0].toLowerCase() + text.slice(1));

const numeric = x => (typeof x === 'string' && x.trim() && Number.isFinite(Number(x)) ? Number(x) : x);
const count = x => x.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** The test sheet of an idea, checked: which way, what already does the work, what changes, how long the
    first test takes, what is measured and when the idea is dropped, and apart from the test, what it may
    cost later. parts is the text beside it. An agent's first test names no amount of money at all: that is
    a rule anyone can check, in every language. */
export function checkSheet(raw, parts = [], { owner = false } = {}) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'An idea from the leverage map comes with its test sheet: { way, uses, before, after, minutes, measure, costs }.');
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
  if (!owner) {
    const paid = amountsIn((parts.find(p => p.name === TEST_PART) || {}).text || '');
    need(!paid.length, `The first test costs nothing, so it names no money, and yours says “${paid[0]}”. Think of a test that needs none. What it may cost later goes in costs; what someone would pay goes in “${PARTS[6]}”.`);
  }
  return { way, uses, before, after, minutes, measure, costs };
}

/* ---- in words ---- */

/** How much the number has to change, like "down by at least 10%". */
export const ruleText = m => `${m.better === 'more' ? 'up' : 'down'} by at least ${count(m.least)}${m.percent ? '%' : ''}`;

/** What something costs later, like "€12 a month". */
export const costText = (c, currency) => (c.amount == null ? 'nobody knows how much yet' : `${money(c.amount, currency, Number.isInteger(c.amount) ? 0 : 2)} ${EVERY[c.every]}`);

/** What the costs on a sheet are called. Until the idea is tried, nobody has to think about them. */
export const laterText = trial => (!trial ? 'What it may cost later, only if it holds' : trial.skipped || trial.held ? 'What it may cost later' : 'What it would have cost later');

/** What two measurements say, held against what was agreed before the test. */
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
  return { held, text: `From ${count(before)} to ${count(after)}: ${change}. ${held ? 'It holds' : 'It doesn’t hold'}, because it had to go ${ruleText(measure)}.` };
}

/** What a sheet says beside its text, a line for each thing: [what, text]. you: the owner reads it. */
export function sheetLines({ sheet, trial }, currency, { you = false } = {}) {
  if (!sheet) return [];
  const { way, uses, before, after, minutes, measure, costs } = sheet;
  return [
    ['The change', `${before} → ${after}`],
    ['How', `${WAYS[way].name}: ${low(WAYS[way].line)}`],
    ['Runs on', uses.map(id => sourceOf(id).name).join(', ')],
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
  const change = c => `${c.before} → ${c.after} (${c.who}): ${c.name}. First test: ${c.test} Measure: ${c.measure}`;
  return [
    `${SEARCH} Three ways to use leverage that exists already:`,
    ...Object.entries(WAYS).map(([id, w]) => [
      `${w.name.toUpperCase()} (${id}): ${w.what} ${w.look}`,
      `  Sources: ${SOURCES.filter(s => s.way === id).map(s => `${s.id} (${s.name}: ${low(s.gives)}${s.equipment ? '; may take equipment' : ''})`).join('; ')}`,
      ...CHANGES.filter(c => c.way === id).map(c => `  - ${change(c)}`),
      `  In other lines of work: ${PROCESSES.filter(p => p.way === id).map(p => `${p.name}, ${low(p.before)} → ${low(p.after)}: ${p.ask}`).join(' ')}`,
    ].join('\n')),
    `What still costs something: ${PAID.map(p => `${low(p.what)}: ${low(p.costs)}`).join('; ')}.`,
    `An example: ${EXAMPLE.text}`,
  ].join('\n');
}
