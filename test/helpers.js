/* Shared set-up for the tests: an in-memory workspace with a clock the test controls. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Harness, OWNER } from '../src/harness.js';
import { SYSTEM } from '../src/util.js';
import { LENSES } from '../src/lenses.js';
import { BOXES, FACTS, PAGES, apart } from './boxful.js';
import { beach } from './groups.js';

export { BOXES, FACTS, PAGES, apart };

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** The example business as it was before a PvE had wishes, like a file from Systems Engineering: most tests
    run on it, so such a PvE keeps working. EXAMPLE_MD is the example as it is now, with the wishes. */
export const BUSINESS_MD = fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'business.pve.md'), 'utf8');
export const EXAMPLE_MD = fs.readFileSync(path.join(ROOT, 'examples', 'business.pve.md'), 'utf8');
export const DAY = 86400000;

/** A workspace with the example business PvE, three agents and the owner's two sources: analytics counts
    every step of the funnel per version, and payments has the money. `clock.advance(days)` moves time. */
export function workspace({ agents = ['ana', 'ben', 'cas'], pve = true, sources = true, path: file = ':memory:' } = {}) {
  let t = Date.parse('2027-01-04T09:00:00Z');
  const clock = { advance(days = 1) { t += days * DAY; }, now: () => new Date(t).toISOString() };
  const h = new Harness({ path: file, now: clock.now });
  h.init(OWNER, { name: 'Weekly meal planner' });
  for (const id of agents) h.addAgent(OWNER, id, { model: 'test' });
  if (pve) h.pve.importMarkdown(OWNER, BUSINESS_MD, { id: 'business' });
  if (sources) {
    h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['exposures', 'trial', 'paid', 'refunds', 'complaints'] });
    h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund'] });
  }
  return { h, clock };
}

/** A complete, valid Wicked Problems analysis. */
export function analysis(overrides = {}) {
  return {
    question: 'Why do so few trial users pay?',
    causeMap: [{ area: 'Trial', drivers: [{ name: 'No plan made', causes: ['Setup takes long', 'Unclear first step'] }] }],
    lenses: Object.fromEntries(LENSES.map(l => [l.id, { finding: `Looked through ${l.name}.`, evidence: 'weak' }])),
    explanations: [
      { title: 'Value never reached', claim: 'Most trial users never make a first plan', observation: 'Users who plan in week one pay far more often', test: 'A guided first week' },
      { title: 'Price', claim: 'The price is too high', observation: 'Drop-off concentrates on the price page', test: 'A price test, with the owner' },
    ],
    testOrder: { order: ['E1', 'E2'], why: 'Cheapest test first; price tests need the owner.' },
    scale: 'Nothing changes at this size.',
    overturn: 'Plan makers pay no more often than the rest.',
    conclusion: 'Test the guided first week first.',
    ...overrides,
  };
}

/** A two-version test on business:P1 (paid/trial), baseline 4%, detecting +1.5 points at 300 trials a day. */
export function testSpec(overrides = {}) {
  return {
    pve: 'business', title: 'Guided first week', hypothesis: 'A guided first week gets more trial users to pay.',
    variants: [{ name: 'Current trial', copy: 'Start your free trial.' }, { name: 'Guided first week', copy: 'Plan your first week in five minutes.' }],
    objective: 'P1', baseline: 4, mde: 1.5, dailyTraffic: 300, ...overrides,
  };
}

/** The owner's design needs no meeting: it returns the test as the owner sees it. An agent's design is its
    draft in the team's meeting on the next test: it returns that meeting as the agent sees it. */
export function designTest(h, actor = OWNER, overrides = {}) {
  return h.experiments.design(actor, testSpec(overrides));
}

const chance = (x, i) => (Array.isArray(x) ? x[i] ?? x[x.length - 1] : x);

/** Runs the team's meeting on a decision to its end, calling it if none is open. drafts[agent] is that
    agent's draft; whoever has none and hasn't drafted yet passes. At the vote everyone puts its 3 votes on
    the draft of `pick` (the first agent in drafts by default). Round 1 is probs[agent] or p, round 2
    probs2[agent] or p2, else round 1 again: a number for every draft on the agenda, or a list with one
    for each (the most voted first). remarks[agent] are said in the talk. dangers[agent]: what that agent
    warns for when something can be lost, as { "title of the draft": [which, what] }. Returns the meeting as
    the owner sees it. */
export function meet(h, kind, subject = '', { drafts = {}, pick, p = 50, probs = {}, p2, probs2 = {}, remarks = {}, dangers = {} } = {}) {
  const id = (h.meeting.openOn(kind, subject) || h.meeting.call(SYSTEM, kind, subject)).id;
  const round = () => h.meeting.get(id);
  if (round().state === 'draft') {
    for (const a of h.meeting.waitingOn(round())) {
      if (drafts[a] !== undefined) h.meeting.draft(a, id, drafts[a]); else h.meeting.pass(a, id);
    }
  }
  if (round().state === 'danger') {
    const of = title => round().drafts.find(d => d.text.startsWith(title)).id;
    for (const a of h.meeting.waitingOn(round())) h.meeting.danger(a, id, { dangers: Object.entries(dangers[a] || {}).map(([title, [which, what]]) => ({ item: of(title), which, what })) });
  }
  if (round().state === 'vote') {
    const by = pick || Object.keys(drafts)[0] || round().invited.find(a => h.meeting.entry(id, a)?.draft);
    const mine = h.meeting.entry(id, by).draft;
    const card = round().drafts.find(d => d.from.includes(mine));
    for (const a of h.meeting.waitingOn(round())) h.meeting.vote(a, id, { votes: { [card.id]: 3 } });
  }
  if (round().state === 'round1') {
    const items = round().items;
    for (const a of h.meeting.waitingOn(round())) {
      h.meeting.estimate(a, id, { estimates: items.map((it, i) => ({ item: it.id, probability: chance(probs[a] ?? p, i), reason: 'Weighed against the PvE and the data so far.' })) });
    }
  }
  if (round().state === 'talk') for (const a of h.meeting.waitingOn(round())) h.meeting.talk(a, id, { remarks: remarks[a] || [] });
  if (round().state === 'round2') {
    const items = round().items;
    for (const a of h.meeting.waitingOn(round())) {
      const x = probs2[a] ?? p2 ?? probs[a] ?? p;
      h.meeting.reestimate(a, id, { estimates: items.map((it, i) => ({ item: it.id, probability: chance(x, i) })) });
    }
  }
  return h.meeting.view(OWNER, id);
}

/** The sums of a business model: families who pay every month for a meal plan that is there on Sunday. */
export const model = (more = {}) => ({
  start: 'people', shape: 'direct', per: 'family',
  income: [{ what: 'Subscription', amount: 6, every: 'month', source: 'the plan' }],
  each: [{ what: 'Fee on a payment', amount: 2, every: 'share', source: 'the price list of the bank' }],
  fixed: [{ what: 'A place for the website', amount: 10, every: 'month', source: 'the bill of last month' }],
  hours: 2,
  must: [
    { text: 'Families would rather pay €6 a month than plan their meals themselves.', part: 'income', find: 'Ask five families to pay for next month today.' },
    { text: 'Schools let us tell parents about it', part: 'channels', find: 'Ask the head of one school.' },
  ], ...more,
});

/** The test sheet of an idea from the leverage map: a shopping list in the order of the shop. */
export const sheet = (more = {}) => ({
  way: 'inform', uses: ['knowledge', 'time'], before: 'A list in any order', after: 'A list in the order of the shop', minutes: 40,
  measure: { what: 'minutes in the shop for the same list', better: 'less', least: 10, percent: true },
  saves: { what: 'minutes in the shop', use: 'Eat with the children', amount: 10, every: 'week', worth: null, known: 'guess', source: 'one trip the owner timed' },
  costs: [{ what: 'A map of every shop', amount: 12, every: 'month' }, { what: 'Someone who keeps the maps right', amount: null, every: 'month' }], belief: null, ...more,
});

/** Something about planning meals that most people get wrong, by whoever writes it down. */
export const belief = (more = {}) => ({
  most: 'Families want more recipes to choose from', instead: 'They are tired of choosing', saw: 'They save forty recipes and cook the same five.',
  who: 'parents who gave up on every recipe app', test: 'They follow one plan without a choice for a week. If most people are right, they ask for more to choose from.', ...more,
});

/** A version of what a step of the workflow makes, with every part filled in. */
export const version = (h, step, more = {}) => ({
  title: `The ${step}`, serves: ['business:P1'], ...(h.workflow.known(step).sheet ? { sheet: sheet() } : {}), ...(h.workflow.known(step).model ? { model: model() } : {}), ...(h.workflow.known(step).apart ? { apart: apart({ of: BOXES, facts: FACTS }) } : {}), ...(h.workflow.known(step).beach ? { beach: beach() } : {}), ...(h.workflow.known(step).review ? { advice: 'go_on' } : {}),
  parts: h.workflow.known(step).parts.map(name => ({ name, text: `${name}: for busy families who plan their meals on Sunday.` })), ...more,
});

/** The team makes what a step asks for, in a meeting. Returns what it made. */
export function makes(h, step, more = {}, meeting = {}) {
  const v = meet(h, 'make', step, { drafts: { ana: version(h, step, more) }, p: 70, ...meeting });
  return h.made.get(v.decision.work.id);
}

/** A test the team decided on: `actor` drafts it, the others pass, and the meeting runs as `meeting`
    says (see meet). Returns the test as that agent sees it. The owner's own design needs no meeting. */
export function readyTest(h, actor = 'ana', overrides = {}, meeting = {}) {
  if (actor === OWNER) return designTest(h, OWNER, overrides);
  const v = meet(h, 'experiment', '', { ...meeting, drafts: { [actor]: testSpec(overrides), ...(meeting.drafts || {}) } });
  if (!v.decision || !v.decision.goes) throw new Error(`The team didn't go ahead with the test: ${v.decision ? v.decision.why : v.state}`);
  return h.experiments.view(actor, v.decision.work.id);
}

/** The owner's data for a running test, one day at a time, until the test ends: per version, analytics
    counts for paid/trial, refunds/paid and complaints/paid, and a payment for each paying unit (minus a
    refund for each refund) from the payments source. Payments come in first, then the day's counts.
    Counts are exact expectations, so results don't depend on chance. rates[v]: { paid, refunds,
    complaints, price }. A version people don't see any more gets no numbers. Stops when the test ends, or when its sample is in and the decision waits for a
    source. Returns the test's last update: { status, result, reason, progress, waitingFor }. */
export function feed(h, id, rates, { perDay = 300, days = 60, clock, price = 10, payments = true } = {}) {
  let last = null;
  const provided = new Set(h.data.source('analytics').provides);
  for (let day = 0; day < days; day++) {
    const exp = h.experiments.get(id);
    if (exp.status !== 'running') break;
    if (clock) clock.advance(1);
    const at = h.now();
    const shown = h.experiments.shown(exp), share = Math.floor(perDay / shown.length);
    const counts = [], money = [];
    for (const v of shown) {
      const r = rates[v.id];
      const paid = Math.round(share * r.paid);
      const refunds = Math.round(paid * (r.refunds || 0));
      const complaints = Math.round(paid * (r.complaints || 0));
      for (const [metric, value] of Object.entries({ exposures: share, trial: share, paid, refunds, complaints })) {
        if (provided.has(metric)) counts.push({ id: `${id}-${v.id}-${at}-${day}-${metric}`, at, metric, value, experiment: id, version: v.id });
      }
      const amount = r.price ?? price;
      for (let k = 0; k < paid; k++) {
        const unit = `${id}-${v.id}-${at}-${day}-${k}`;
        money.push({ id: `pay-${unit}`, at, metric: 'payment', value: amount, currency: 'EUR', unit, experiment: id, version: v.id });
        if (k < refunds) money.push({ id: `ref-${unit}`, at, metric: 'refund', value: -amount, currency: 'EUR', unit, experiment: id, version: v.id });
      }
    }
    if (payments && money.length) h.data.ingest(OWNER, 'payments', money);
    last = h.data.ingest(OWNER, 'analytics', counts).experiments.find(e => e.experiment === id);
    if (last.status !== 'running' || last.waitingFor) return last;
  }
  return last;
}
