/* Every kind of moment a project document can be about. Each case makes a business that is at that moment, with
   its documents in English (en) or Dutch (nl), and returns it. */
import { atPitStop, working, started, clock } from './business.js';
import { workspace, readyTest, designTest, testSpec, meet, feed, makes, model, version, apart, sheet, belief, BOXES, FACTS, DAY } from './helpers.js';
import { canLose, small } from './stakes.js';
import { BOX_PARTS } from './boxful.js';
import { after, beach } from './groups.js';
import { OWNER } from '../src/harness.js';
import { LIBRARY } from '../src/workflow.js';

/* ---- a business from the app ---- */

/* In the app the documents are in the language the owner speaks. */
const speaks = lang => ({ language: lang === 'nl' ? 'Dutch' : 'English' });
const inApp = async lang => { const now = clock(), { h, ask } = await working(speaks(lang), now); return { h, ask, now }; };
/** What came in for its first test. share: how many trials pay, per version. n: how many came. */
export function came(h, share, n) {
  const at = h.now(), paid = v => Math.round(n[v] * share[v]);
  const row = version => (metric, value, more) => ({ at, metric, value, experiment: 'exp-1', version, ...more });
  h.data.ingest(OWNER, 'payments', ['A', 'B'].flatMap(v => Array.from({ length: paid(v) }, (_, k) => row(v)('payment', 6, { currency: 'EUR', unit: `${v}${k}-${at}` }))));
  h.data.ingest(OWNER, 'analytics', ['A', 'B'].flatMap(v => [['trial', n[v]], ['paid', paid(v)], ['refunds', Math.round(paid(v) * (share.refunds ?? 0.02))]].map(([metric, value]) => row(v)(metric, value))));
}
const running = async (lang, days, share, n) => { const x = await inApp(lang); await started(x.h, x.ask); x.now.add(days * DAY); if (share) came(x.h, share, n); x.h.tick(); return x; };
const stopAt = async lang => { const x = await atPitStop(speaks(lang)); x.now.add(DAY); return x; };

/* ---- a business on the command line ---- */

const onLine = (lang, more) => { const x = workspace(more); x.h.documents.set(OWNER, { lang }); return x; };
/** A test that ran without the owner's yes, and what it measured. */
const ran = (lang, rates, { spec = {}, ...more } = {}) => {
  const x = onLine(lang);
  x.h.setPolicy(OWNER, { launchLevel: 0 });
  const e = readyTest(x.h, 'ana', spec);
  x.h.experiments.launch('ana', e.id, {});
  if (rates) feed(x.h, e.id, rates, { clock: x.clock, ...more });
  return { ...x, e };
};
const paid = (a, b) => ({ A: { paid: a }, B: { paid: b } });
/** The team finds a change, and the owner tries it: it holds. found: what the owner found out it is worth. */
const holds = (h, found) => {
  const { id } = makes(h, 'leverage');
  h.made.use(OWNER, id);
  h.made.tried(OWNER, id, { before: 40, after: 30, minutes: 55 });
  if (found) h.made.worth(OWNER, id, { known: 'heard', source: 'Three parents, after their trip', ...found });
};
/** The team works out a business model, and the owner says yes to it. more: what is different in its sums. */
const earns = (h, more = {}) => {
  h.workflow.use(OWNER, 'model-first');
  makes(h, 'customers');
  return h.made.use(OWNER, makes(h, 'model', { model: model(more) }).id);
};
/** The team takes something apart, and the owner says yes to it. of: what it is. more: what is different. */
const learns = (h, of, { title = 'Nobody has to decide', facts = FACTS, ...more } = {}) => {
  if (h.workflow.has('apart')) h.workflow.set(OWNER, 'apart', { of }); else h.workflow.plug(OWNER, 'apart', { at: 1, of });
  const parts = h.workflow.known('apart').parts.map((name, i) => ({ name, text: Object.values(BOX_PARTS)[i] }));
  return h.made.use(OWNER, makes(h, 'apart', { title, parts, apart: apart({ facts, ...more }) }).id);
};
/** Everything the owner can see in a group, once it is captured completely. */
const ALL = { same: 'yes', back: 'yes', come: 'yes', tell: 'yes', whole: 'yes' };
/** The team finds small groups, the owner asks people in them, and one of them comes first. did: what people did, by
    group: [asked, first step, paid, came in, went out]. */
const did = counts => Object.fromEntries(counts.map(([asked, yes, paid = 0, got, out], n) => [n, { asked, yes, paid, ...(got === undefined ? {} : { in: got, out }) }]));
const finds = (h, counts, more = {}) => {
  if (!h.workflow.has('beachhead')) h.workflow.plug(OWNER, 'beachhead');
  const { id } = h.made.use(OWNER, makes(h, 'beachhead', { beach: beach(more) }).id);
  h.made.asked(OWNER, id, did(counts));
  return id;
};
const IDEA = { kind: 'idea', text: 'A stall where neighbours swap leftovers. Everybody brings one thing, and takes another.' };
/* Nobody looked anything up: an amount stays open, or somebody remembers it, and that is a guess. */
const FROM_MEMORY = {
  title: 'Eating what is there', facts: [], currency: 'USD', core: 'Food that is left goes to somebody who eats it tonight', before: 'Leftovers in the bin', after: 'A neighbour eats them',
  uses: ['waste', 'network'], shape: 'sides', per: 'neighbour', income: [{ what: 'A place at the stall', amount: 2, every: 'week', source: 'what a stall cost at the school fair' }],
  each: [{ what: 'Paper bags', amount: 1, every: 'once', source: 'the price in the shop last year' }], fixed: [{ what: 'A permit', amount: 30, every: 'year', source: 'what the baker said' }],
};
/** Then the plan changes, a test runs, the team holds a pit stop, and the owner ends the project. first: what the
    team makes before that, when it isn't a change from the leverage map. */
const builds = (lang, found, first) => {
  const { h, clock: c } = onLine(lang);
  if (first) first(h);
  else {
    h.workflow.use(OWNER, 'zero');
    h.workflow.plug(OWNER, 'pitstop');
    holds(h, found);
  }
  c.advance(1);
  const d = structuredClone(h.pve.root());
  h.pve.put(OWNER, { ...d, requirements: [...d.requirements, { id: '', text: 'Works on every phone sold since 2020.', check: 'Try it on three old phones.' }] }, {});
  const e = designTest(h);
  h.experiments.launch(OWNER, e.id, {});
  feed(h, e.id, paid(0.04, 0.07), { clock: c });
  makes(h, 'pitstop');
  c.advance(1);
  h.documents.close(OWNER, { note: 'It works, and it runs by itself now.' });
  return h;
};

/* ---- the owner said what they can miss ---- */

const TEAM3 = ['ana', 'ben', 'cas'];
const page = (title, name, copy, more = {}) => testSpec({ title, variants: [{ name: 'Current trial', copy: 'Start your free trial.' }, { name, copy }], stakes: small({ undo: 'Put the old page back.', days: 14 }), ...more });
const PAGES = [page('A guided week', 'Guided first week', 'Plan your first week in five minutes.'), page('Only the list', 'List first', 'Your shopping list, in the order of your shop.'), page('Tonight', 'Dinner tonight', 'Know what you eat tonight in one minute.')];
/** A test with little to lose, with the versions of up to three agents side by side. goes: what came in, a go at a time:
    { "name of a version": rates as feed takes them, or how many trials pay }. days: how long numbers come in each time.
    uncounted: nobody counts the complaints any more once it runs. */
const short = (lang, goes = [], { pages = PAGES, days = 16, start = {}, uncounted = false } = {}) => {
  const x = onLine(lang), { h, clock: c } = x;
  canLose(h, 200, 6);
  if (uncounted) {
    h.data.setSource(OWNER, 'analytics', { provides: ['exposures', 'trial', 'paid', 'refunds'] });
    h.data.addSource(OWNER, { id: 'support', kind: 'other', provides: ['complaints'] });
  }
  h.workflow.use(OWNER, 'quick-tests');
  h.workflow.plug(OWNER, 'pitstop');
  h.setPolicy(OWNER, { launchLevel: 0 });
  meet(h, 'experiment', '', { drafts: Object.fromEntries(pages.map((p, i) => [TEAM3[i], p])) });
  c.advance(1);
  h.experiments.launch('ana', 'exp-1', start);
  if (uncounted) h.data.setSource(OWNER, 'support', { status: 'off' });
  for (const [n, go] of goes.entries()) {
    if (n) c.advance(1);
    const rate = v => { const r = go[v.name] ?? 0.04; return typeof r === 'number' ? { paid: r } : r; };
    feed(h, 'exp-1', Object.fromEntries(h.experiments.get('exp-1').variants.map(v => [v.id, rate(v)])), { clock: c, days, perDay: 80 });
  }
  return x;
};
/** A test with much to lose: another price. The team judges it, and the owner decides. */
const priced = lang => {
  const x = onLine(lang), variants = [{ name: 'Five euros', price: 5, currency: 'EUR' }, { name: 'Six euros', price: 6, currency: 'EUR' }];
  canLose(x.h);
  readyTest(x.h, 'ana', { title: 'What a month may cost', hypothesis: 'Families who eat better pay a euro more.', variants,
    stakes: small({ money: 60, hours: 12, undo: '', whose: 'customers', days: 40, worst: 'Families pay a euro too much and leave.', smaller: 'Nobody can say beforehand what they would pay: only a real price shows that.' }) },
  { dangers: { ben: { 'What a month may cost': ['whose', 'Families who paid six will hear that others paid five'] } } });
  x.h.experiments.launch('ana', 'exp-1', {});
  return x;
};
/** Two or three offers go to people, in a workflow with or without a test. times: how many of the 20 people who saw one
    said yes to the first offer, each time. cost: what each of them cost, each time. */
const OFFERS = ['The whole week', 'Only the list', 'One dinner tonight'];
const offers = (lang, times, { without = [], n = 2, cost = 4 } = {}) => {
  const x = onLine(lang), { h, clock: c } = x;
  h.workflow.use(OWNER, 'new-business');
  h.workflow.plug(OWNER, 'pitstop');
  for (const step of without) h.workflow.unplug(OWNER, step);
  makes(h, 'customers');
  canLose(h, 200, 6);
  const v = meet(h, 'make', 'offer', { drafts: Object.fromEntries(OFFERS.slice(0, n).map((title, i) => [TEAM3[i], version(h, 'offer', { title, stakes: small({ money: 4 }) })])) });
  for (const did of times) {
    const t = h.tries.get('try-1');
    if (t.state !== 'open') break;
    c.advance(3);
    h.tries.fill(OWNER, 'try-1', Object.fromEntries(t.go.ids.map(id => [id, { shown: 20, did: h.tries.title(t, id) === OFFERS[0] ? did : 1, cost }])), { done: true });
  }
  for (const [i, a] of TEAM3.entries()) if (h.meeting.get(v.id).state === 'learn') h.meeting.talk(a, v.id, { remarks: i ? [] : ['A week is what they come for.'] });
  c.advance(1);
  h.tick();
  return x;
};
const ends = ({ h }) => { h.documents.close(OWNER, { note: 'I know what I wanted to know.' }); return h; };
/** The same, after a test of the owner and a pit stop. */
const stops = ({ h, clock: c }) => {
  h.approvals.decide(OWNER, makes(h, 'pages', { stakes: small({ whose: 'customers', smaller: 'Everybody reads the same page.' }) }).approval, 'approve');
  h.experiments.launch(OWNER, designTest(h).id, {});
  feed(h, 'exp-1', paid(0.04, 0.07), { clock: c });
  makes(h, 'pitstop');
  return h;
};

/* ---- the owner says what others don't see ---- */

/** A business that believes something about the problem which most people would call wrong. asks: what the owner heard when
    asking around, or ''. hand: the owner tried a change for it first, and it held. rates: what a test about it measured. said: what people who see it too told the owner. then: what
    happens after the test. days: how long after that the team holds its pit stop. */
const believes = (lang, { asks = '', hand = false, rates, said = [], days = 1, then = () => {}, pit = {} } = {}) => {
  const x = onLine(lang), { h, clock: c } = x;
  h.edge.set(OWNER, belief());
  h.workflow.plug(OWNER, 'pitstop');
  c.advance(1);
  if (asks) h.edge.found(OWNER, 'others', { is: asks, source: asks === 'yes' ? 'Five parents at the gate. They all want more recipes.' : 'Five parents at the gate. Four of them are tired of it too' });
  if (hand) {
    h.workflow.plug(OWNER, 'leverage', { at: 1 });
    const { id } = makes(h, 'leverage', { sheet: sheet({ belief: { plan: true, test: 'They go through the shop without looking for anything else.' } }) });
    h.made.use(OWNER, id);
    h.made.tried(OWNER, id, { before: 40, after: 30, minutes: 55 });
    c.advance(1);
  }
  h.setPolicy(OWNER, { launchLevel: 0 });
  const e = readyTest(h, 'ana', { belief: true });
  if (rates) { h.experiments.launch('ana', e.id, {}); feed(h, e.id, rates, { clock: c }); }
  for (const text of said) h.edge.heard(OWNER, text);
  then(h);
  c.advance(days);
  makes(h, 'pitstop', pit);
  c.advance(1);
  h.documents.close(OWNER, { note: 'I go on with it by myself.' });
  return h;
};
const OTHER = { most: 'Families cook less because they have no time', instead: 'They have the time, and nobody at home says what they want', saw: '', who: '', test: '' };

export const CASES = {
  week: async lang => (await running(lang, 7, { A: 0.08, B: 0.14 }, { A: 350, B: 350 })).h,
  slow: async lang => (await running(lang, 8, { A: 0.08, B: 0.14 }, { A: 300, B: 310 })).h,
  refunds: async lang => { const { h, now } = await running(lang, 8, { A: 0.08, B: 0.14, refunds: 0.2 }, { A: 90, B: 80 }); now.add(6 * DAY + 1000); h.tick(); return h; },
  dark: async lang => (await running(lang, 7)).h,
  pit: async lang => (await stopAt(lang)).h,
  stopped: async lang => { const { h, stop } = await stopAt(lang); h.made.decide(OWNER, stop.id, { what: 'stop', note: 'I found a job.' }); return h; },
  closed: async lang => { const { h, stop, now } = await stopAt(lang); h.made.decide(OWNER, stop.id, { what: 'go_on' }); now.add(40 * DAY); h.documents.close(OWNER, { note: 'It works, and it runs by itself now.' }); return h; },
  win: lang => ran(lang, paid(0.04, 0.07)).h,
  none: lang => ran(lang, paid(0.04, 0.041)).h,
  worse: lang => ran(lang, paid(0.07, 0.04)).h,
  limit: lang => ran(lang, { A: { paid: 0.05, refunds: 0.02 }, B: { paid: 0.08, refunds: 0.2 } }).h,
  few: lang => { const { h, clock: c, e } = ran(lang, paid(0.04, 0.06), { days: 3 }); c.advance(e.design.maxDays + 2); h.tick(); return h; },
  wrong: lang => {
    const { h, clock: c, e } = ran(lang);
    c.advance(1);
    h.data.ingest(OWNER, 'analytics', [{ id: 'bogus', at: h.now(), metric: 'paid', value: 9999, experiment: e.id, version: 'A' }]);
    feed(h, e.id, paid(0.04, 0.06), { clock: c });
    return h;
  },
  ended: lang => { const { h, e } = ran(lang, paid(0.04, 0.06), { days: 3 }); h.experiments.abort(OWNER, e.id, 'We move to another shop next week.'); return h; },
  three: lang => ran(lang, { A: { paid: 0.04 }, B: { paid: 0.07 }, C: { paid: 0.05 } }, { spec: {
    variants: [{ name: 'Current trial', copy: 'Start your free trial.' }, { name: 'Guided first week', copy: 'Plan your first week in five minutes.' }, { name: 'Recipe box', copy: 'Start with ten recipes your children eat.' }], dailyTraffic: 700,
  } }).h,
  wait: lang => { const { h, clock: c } = ran(lang, null, { spec: { wait: 14 } }); c.advance(7); h.tick(); return h; },
  asks: lang => { const { h } = onLine(lang), e = readyTest(h); h.experiments.launch('ana', e.id, { dailySpend: 25 }); return h; },
  no: lang => { const h = CASES.asks(lang); h.approvals.decide(OWNER, h.approvals.list({ status: 'pending' })[0].id, 'reject', 'Wait until after the holidays.'); return h; },
  own: lang => { const { h } = onLine(lang), e = designTest(h); h.experiments.launch(OWNER, e.id, { dailySpend: 40 }); return h; },
  spend: lang => {
    const { h, clock: c } = onLine(lang), e = designTest(h);
    h.data.addSource(OWNER, { id: 'ads', kind: 'ads', provides: ['ad_spend'] });
    h.experiments.launch(OWNER, e.id, { dailySpend: 10 });
    feed(h, e.id, paid(0.04, 0.06), { clock: c, days: 7 });
    h.data.ingest(OWNER, 'ads', [{ at: h.now(), metric: 'ad_spend', value: -140, currency: 'EUR' }]);
    return h;
  },
  /* a workflow without a test: texts for customers, and then the work itself */
  text: lang => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'content');
    for (const step of ['customers', 'content']) {
      makes(h, step);
      const a = h.approvals.list({ status: 'pending' })[0];
      if (a) h.approvals.decide(OWNER, a.id, 'approve');
      c.advance(1);
    }
    c.advance(8);
    h.tick();
    return h;
  },
  /* the plan changes: another limit, a day later another requirement and another step, and then the language */
  plan: lang => {
    const { h, clock: c } = onLine(lang), change = fn => { const d = structuredClone(h.pve.root()); fn(d); h.pve.put(OWNER, d, {}); };
    change(d => { d.title = 'Weekly meal planner'; Object.assign(d.constraints[0], { metric: 'daily_spend <= 40', text: 'Advertising costs at most €40 a day.' }); });
    c.advance(1);
    change(d => { d.requirements = [...d.requirements.filter(x => x.id !== 'R2'), { id: '', text: 'Works on every phone sold since 2020.', check: 'Try it on three old phones.' }]; });
    h.workflow.plug(OWNER, 'pitstop');
    c.advance(1);
    h.documents.set(OWNER, { lang: lang === 'nl' ? 'en' : 'nl' });
    return h;
  },
  /* the team builds on a change from the leverage map: people said what it is worth to them, nobody asked them
     yet, or they have no other use for what they get back */
  gain: lang => builds(lang, { amount: 12, use: 'Read to the children', worth: 5 }),
  hunch: lang => builds(lang),
  idle: lang => builds(lang, { none: true }),
  /* the same in a workflow without a test */
  basis: lang => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'content');
    h.workflow.plug(OWNER, 'leverage', { at: 1 });
    holds(h, { known: 'seen', source: 'The till slips of four weeks', worth: 4.5 });
    for (const step of ['customers', 'content']) {
      makes(h, step);
      const a = h.approvals.list({ status: 'pending' })[0];
      if (a) h.approvals.decide(OWNER, a.id, 'approve');
    }
    c.advance(1);
    h.tick();
    return h;
  },
  /* the team works from a business model: one of the things it rests on is true, and the other a guess; or the owner
     fills in one of their own, for a sale at a time or with amounts nobody knows yet */
  earns: lang => builds(lang, null, h => {
    const m = earns(h, { each: [{ what: 'Fee on a payment', amount: 2, every: 'share', source: 'the price list of the bank' }, { what: 'A welcome letter', amount: 4, every: 'once', source: 'the printer' }] });
    h.made.learned(OWNER, m.id, 0, { known: 'heard', source: 'Four of the five parents I asked' });
  }),
  sale: lang => builds(lang, null, h => {
    h.workflow.use(OWNER, 'model-first');
    h.made.save(OWNER, 'model', { ...version(h, 'model'), model: { shape: 'niche', per: 'customer', income: [{ what: 'A book with recipes', amount: 24, every: 'once' }], each: [{ what: 'Print and post', amount: 9.5, every: 'once' }], fixed: [{ what: 'A stall on the market', amount: 60 }], must: ['People buy a book with recipes'] } });
  }),
  open: lang => builds(lang, null, h => {
    h.workflow.use(OWNER, 'model-first');
    h.made.save(OWNER, 'model', { ...version(h, 'model'), model: { per: 'customer', income: [{ what: 'Subscription', amount: null }] } });
  }),
  /* the same in a workflow without a test: the model stands in an appendix in full */
  worked: lang => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'content');
    h.workflow.plug(OWNER, 'model');
    for (const step of ['customers', 'model', 'content']) {
      makes(h, step);
      const a = h.approvals.list({ status: 'pending' })[0];
      if (a) h.approvals.decide(OWNER, a.id, 'approve');
    }
    c.advance(1);
    h.tick();
    return h;
  },
  /* only a business model: there is nothing for customers to see yet */
  alone: lang => {
    const { h } = onLine(lang);
    h.workflow.use(OWNER, 'model-first');
    for (const step of ['customers', 'offer', 'pages', 'test', 'pitstop', 'growth']) h.workflow.unplug(OWNER, step);
    h.made.use(OWNER, makes(h, 'model', { model: model() }).id);
    h.tick();
    return h;
  },
  /* the team takes a business apart first, to learn from it: with a test, in a workflow without one, together with
     something else, or with nothing made of it yet */
  learns: lang => builds(lang, null, h => { h.workflow.use(OWNER, 'take-apart'); learns(h, BOXES); }),
  pieces: lang => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'content');
    learns(h, BOXES);
    learns(h, IDEA, FROM_MEMORY);
    for (const step of ['customers', 'content']) {
      makes(h, step);
      const a = h.approvals.list({ status: 'pending' })[0];
      if (a) h.approvals.decide(OWNER, a.id, 'approve');
    }
    c.advance(1);
    h.tick();
    return h;
  },
  lesson: lang => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'take-apart');
    for (const step of ['customers', 'model', 'offer', 'pages', 'test', 'pitstop', 'growth']) h.workflow.unplug(OWNER, step);
    learns(h, BOXES);
    c.advance(9);
    h.tick();
    return h;
  },
  lessons: lang => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'take-apart');
    for (const step of ['customers', 'model', 'offer', 'pages', 'test', 'pitstop', 'growth']) h.workflow.unplug(OWNER, step);
    h.documents.set(OWNER, { off: ['design'] });
    learns(h, IDEA, FROM_MEMORY);
    learns(h, { kind: 'ours' }, { facts: [], income: [{ what: 'Subscription', amount: 6, every: 'month', source: 'the plan' }], each: [], fixed: [{ what: 'The website', amount: 10, every: 'month', source: 'the bill' }],
      about: apart().about.map(({ facts, ...x }) => (x.part === 'income' ? { ...x, known: 'seen', source: '31 payments of €6 in four weeks' } : x)) });
    /* what the owner writes down about a way to earn may stay half open */
    h.made.save(OWNER, 'apart', { title: 'Free at first', parts: h.workflow.known('apart').parts.map(name => ({ name, text: `${name}: as with most of them.` })), apart: { of: { kind: 'model', text: 'Free for the first month' }, core: 'People pay because stopping takes effort' } });
    h.documents.set(OWNER, { off: [] });
    c.advance(1);
    h.tick();
    return h;
  },
  /* the team starts with the group that is easiest to capture: it fits them, and now it has to grow, while a test runs
     that needs more people than there are in it */
  fruit: lang => builds(lang, null, h => {
    h.workflow.use(OWNER, 'beachhead-first');
    const id = finds(h, [[10, 4, 1], [10, 3], [10, 1]]);
    h.made.asked(OWNER, id, { 0: { asked: 20, yes: 9, paid: 6, in: 36, out: 11, seen: { same: 'yes', back: 'yes', come: 'some' } } });
  }),
  /* these people said what they need, and part of it is something else than the team thought */
  heard: lang => builds(lang, null, h => {
    h.workflow.use(OWNER, 'beachhead-first');
    const id = finds(h, [[10, 4, 1], [10, 3], [10, 1]]);
    h.made.needs(OWNER, id, 0, 'job', { known: 'heard', said: 'At six, or nobody eats' });
    h.made.needs(OWNER, id, 0, 'pain-1', { known: 'wrong', text: 'They walk to the shop twice, with two children', said: 'It’s the second trip that I hate' });
    h.made.needs(OWNER, id, 0, 'gain-1', { known: 'seen', said: 'Six of the ten stayed at the playground' });
  }),
  /* the first group is captured completely and the team is on to the next, which costs more than it brings in */
  rings: lang => builds(lang, null, h => {
    h.workflow.use(OWNER, 'beachhead-first');
    const id = finds(h, [[10, 4, 1], [10, 3], [10, 1]]);
    h.made.asked(OWNER, id, { 0: { asked: 25, yes: 14, paid: 12, in: 72, out: 20, seen: ALL } });
    const next = h.made.use(OWNER, makes(h, 'beachhead', { beach: after() }).id);
    h.made.asked(OWNER, next.id, { 0: { asked: 10, yes: 2 }, 1: { asked: 10, yes: 5, paid: 1 } });
    h.made.asked(OWNER, next.id, { 1: { asked: 10, yes: 5, paid: 2, in: 12, out: 30, seen: { same: 'yes' } } });
  }),
  /* the last group is captured completely, and the owner says that nobody is left */
  onlyone: lang => builds(lang, null, h => {
    h.workflow.use(OWNER, 'beachhead-first');
    const id = finds(h, [[10, 4, 1], [10, 3], [10, 1]]);
    h.made.asked(OWNER, id, { 0: { asked: 25, yes: 14, paid: 12, in: 72, out: 20, seen: ALL } });
    h.made.alone(OWNER, id, true);
  }),
  /* only the groups, without a test or anything customers see; a week later nobody counted again */
  alone1: lang => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'beachhead-first');
    for (const step of ['offer', 'pages', 'test', 'pitstop', 'growth']) h.workflow.unplug(OWNER, step);
    finds(h, [[10, 4, 1, 6, 2], [10, 3], [10, 1]]);
    c.advance(8);
    h.tick();
    return h;
  },
  /* the owner knows a group and nothing much about it yet, next to a text for customers */
  hunches: (lang, job) => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'content');
    h.workflow.plug(OWNER, 'beachhead');
    makes(h, 'customers');
    const m = h.made.save(OWNER, 'beachhead', { title: 'The street', parts: [], beach: { yes: 'Pay for a week', groups: [{ name: 'Neighbours in our street' }] } });
    h.made.pick(OWNER, m.id, 0);
    if (job) h.made.needs(OWNER, m.id, 0, 'job', { known: 'heard', text: job, said: 'Eating alone, that is the worst' });
    makes(h, 'content');
    const a = h.approvals.list({ status: 'pending' })[0];
    if (a) h.approvals.decide(OWNER, a.id, 'approve');
    c.advance(9);
    h.tick();
    return h;
  },
  /* the same, with one thing these people told the owner */
  oneside: lang => CASES.hunches(lang, 'Eat with somebody else twice a week'),
  /* no group hangs low, and the owner stops there */
  high: lang => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'beachhead-first');
    finds(h, [[10, 1], [10, 0], [6, 0]]);
    c.advance(1);
    h.documents.close(OWNER, { note: 'Nobody needs it badly enough.' });
    return h;
  },
  /* little to lose: a test with the versions of three agents is a week on its way, or its days are over and the last
     numbers are missing, or nothing was counted at all */
  tries: lang => short(lang, [{ 'List first': 0.1 }], { days: 8 }).h,
  trying1: lang => { const { h, clock: c } = short(lang, [{ 'List first': 0.1 }], { days: 11 }); c.advance(5); h.tick(); return h; },
  uncounted: lang => { const { h, clock: c } = short(lang); c.advance(8); h.tick(); return h; },
  missed: lang => { const { h, clock: c } = short(lang, [{ 'List first': 0.1 }], { days: 9 }); c.advance(60); h.tick(); return h; },
  /* the best one goes once more, and does better again, or not */
  second: lang => { const x = short(lang, [{ 'List first': 0.1 }]); x.clock.advance(1); feed(x.h, 'exp-1', { A: { paid: 0.04 }, B: { paid: 0.07 }, C: { paid: 0.07 }, D: { paid: 0.07 } }, { clock: x.clock, days: 8, perDay: 80 }); return x.h; },
  twice: lang => short(lang, [{ 'List first': 0.1 }, { 'List first': 0.07 }]).h,
  luck: lang => short(lang, [{ 'List first': 0.1 }, { 'List first': 0.02 }]).h,
  /* nothing stands out, one version by itself or next to others, or what stands out breaks a limit */
  flat: lang => short(lang, [{ 'List first': 0.045 }]).h,
  single: lang => short(lang, [{ 'Guided first week': 0.045 }], { pages: PAGES.slice(0, 1) }).h,
  broke: lang => short(lang, [{ 'List first': { paid: 0.2, refunds: 0.3 } }], { days: 40 }).h,
  /* the best one did better twice, but earns less, or nobody counted what the plan sets a limit to */
  less: lang => short(lang, [{ 'List first': { paid: 0.1, price: 2 } }, { 'List first': { paid: 0.1, price: 2 } }]).h,
  loose: lang => short(lang, [{ 'List first': 0.1 }, { 'List first': 0.1 }], { uncounted: true }).h,
  /* a start that costs more than the team counted on, and a test with much to lose */
  dear: lang => short(lang, [], { start: { dailySpend: 20 } }).h,
  price: lang => { const { h, clock: c } = priced(lang); h.approvals.decide(OWNER, h.approvals.list({ status: 'pending' })[0].id, 'approve', 'We tell everyone about it first.'); c.advance(8); h.tick(); return h; },
  priceasks: lang => priced(lang).h,
  /* real people chose the offer, or none of them; with a test after it or without, and it cost more than was agreed */
  chosen: lang => offers(lang, [9, 7], { without: ['pages', 'test', 'pitstop', 'growth'] }).h,
  chose: lang => ends(offers(lang, [9, 7])),
  chosenone: lang => ends(offers(lang, [1, 1], { n: 3 })),
  toomuch: lang => stops(offers(lang, [9, 7], { cost: 60 })),
  within: lang => stops(offers(lang, [9, 7])),
  /* a plan with as many steps as a workflow can hold, for an owner who said what they can miss, and one with seven */
  moststeps: async lang => { const { h } = await working({ ...speaks(lang), canLose: 200, tryHours: 8 }, clock()); h.workflow.use(OWNER, 'take-apart'); for (const { id } of LIBRARY) if (!h.workflow.has(id) && h.workflow.get().steps.length < 12) h.workflow.plug(OWNER, id); h.tick(); return h; },
  sevensteps: async lang => { const { h } = await working({ ...speaks(lang), canLose: 200, tryHours: 8 }, clock()); h.workflow.use(OWNER, 'take-apart'); h.tick(); return h; },
  /* what others don't see, as the owner said it in the talk about the plan; it is so and most people think otherwise, which wears off; most people see it too; they were
     right; nobody was; a test that can't tell; or it is so, and nobody asked around */
  believed: async lang => { const { h } = await working({ ...speaks(lang), belief: true }, clock()); h.tick(); return h; },
  /* the same in a plan with seven steps, for an owner who said what they can miss; and in as many words as fit */
  crowded: async lang => { const { h } = await working({ ...speaks(lang), belief: true, canLose: 200, tryHours: 8 }, clock()); h.workflow.use(OWNER, 'take-apart'); h.tick(); return h; },
  fullest: async lang => {
    const { h } = await working({ ...speaks(lang), belief: true, canLose: 0, tryHours: 8 }, clock());
    h.edge.set(OWNER, { most: 'Families would cook more often at home if they only had more recipes to choose from, with better pictures and a clearer explanation of every single step', instead: 'They are tired of having to choose every evening, and look for somebody they trust who says what is for dinner so that nobody at home has to argue about it' });
    h.workflow.use(OWNER, 'take-apart'); h.tick();
    return h;
  },
  edge: lang => believes(lang, { asks: 'yes', rates: paid(0.04, 0.07), said: ['I thought it was just me', 'Finally somebody who says it'], days: 95 }),
  everybody: lang => believes(lang, { asks: 'no', rates: paid(0.04, 0.041) }),
  mistaken: lang => believes(lang, { asks: 'yes', rates: paid(0.07, 0.04) }),
  nobody: lang => believes(lang, { asks: 'no', rates: paid(0.07, 0.04) }),
  unsaid: lang => believes(lang, { rates: paid(0.04, 0.07) }),
  /* it held when the owner tried it, and the test with visitors showed nothing, or that most people were right */
  byhand: lang => believes(lang, { asks: 'yes', hand: true, rates: paid(0.04, 0.041) }),
  undone: lang => believes(lang, { asks: 'yes', hand: true, rates: paid(0.07, 0.04) }),
  /* the owner says it in other words, or not at all any more, and the team proposes another one */
  rethought: lang => believes(lang, { asks: 'yes', rates: paid(0.07, 0.04), then: h => h.edge.set(OWNER, OTHER), pit: { advice: 'change', changes: [{ change: { op: 'set', field: 'belief', value: belief() }, why: 'The test was too short to tell.' }] } }),
  unsees: lang => believes(lang, { rates: paid(0.04, 0.041), then: h => h.edge.set(OWNER, null), pit: { advice: 'change', changes: [{ change: { op: 'set', field: 'belief', value: { ...OTHER, saw: 'They ask it every evening.', test: 'They answer when somebody asks.' } }, why: 'Four parents said so.' }] } }),
  /* it comes with a change from the leverage map, and people who tried that showed that it is so; in a workflow without a
     test, after another one that wasn't */
  thinks: lang => {
    const { h, clock: c } = onLine(lang);
    h.workflow.use(OWNER, 'content');
    h.workflow.plug(OWNER, 'leverage', { at: 1 });
    for (const [own, after] of [[belief({ who: '' }), 39], [OTHER, 30]]) {
      const { id } = makes(h, 'leverage', { sheet: sheet({ belief: { ...own, saw: own.saw || 'They stand in front of the fridge every evening.', test: own.test || 'They cook more when somebody asks them.' } }) });
      h.made.use(OWNER, id);
      h.made.tried(OWNER, id, { before: 40, after, minutes: 55 });
      c.advance(1);
    }
    for (const step of ['customers', 'content']) {
      makes(h, step);
      const a = h.approvals.list({ status: 'pending' })[0];
      if (a) h.approvals.decide(OWNER, a.id, 'approve');
    }
    c.advance(1);
    h.documents.close(OWNER, { note: 'I know what I wanted to know.' });
    return h;
  },
  /* a business from before there were documents: they are all made at once, afterwards */
  before: lang => before(() => ran(lang, paid(0.04, 0.07)).h),
};

/** Makes a business without a document, as versions before this one did, and then opens it in this one. */
export function before(make) {
  const flush = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(workspace().h.documents), 'flush');
  const docs = Object.getPrototypeOf(workspace().h.documents);
  docs.flush = () => {};
  let h;
  try { h = make(); } finally { Object.defineProperty(docs, 'flush', flush); }
  h.tick();
  return h;
}
