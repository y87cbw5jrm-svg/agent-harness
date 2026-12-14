/* Shared set-up for the tests: an in-memory workspace with a clock the test controls. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Harness, OWNER } from '../src/harness.js';
import { LENSES } from '../src/lenses.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BUSINESS_MD = fs.readFileSync(path.join(ROOT, 'examples', 'business.pve.md'), 'utf8');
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
export function designTest(h, actor = 'ana', overrides = {}) {
  return h.experiments.design(actor, {
    pve: 'business', title: 'Guided first week', hypothesis: 'A guided first week gets more trial users to pay.',
    variants: [{ name: 'Current trial', copy: 'Start your free trial.' }, { name: 'Guided first week', copy: 'Plan your first week in five minutes.' }],
    objective: 'P1', baseline: 4, mde: 1.5, dailyTraffic: 300, ...overrides,
  });
}

/** Runs the meeting on a piece of work to its end. Every agent it waits for seals an opinion (stance, or
    stances[agent]) with findings[agent] and, when it forecasts, probs[agent] or p; round 2 repeats round
    1; the author answers every finding with `answer` (none when answer is null). Returns the meeting as
    the owner sees it. */
export function meet(h, kind, id, { stance = 'support', stances = {}, p = 50, probs = {}, findings = {}, answer = 'kept' } = {}) {
  const round = h.meeting.about(kind, id);
  for (const a of h.meeting.waitingOn(round)) {
    h.meeting.seal(a, round.id, { stance: stances[a] || stance, reason: `${a} read it through.`, probability: probs[a] ?? p, findings: findings[a] || [] });
  }
  for (const a of h.meeting.waitingOn(h.meeting.get(round.id))) h.meeting.reseal(a, round.id, { probability: probs[a] ?? p });
  const r = h.meeting.get(round.id);
  if (answer && r.review && r.review.status === 'answers') {
    h.meeting.answer(r.work.by, r.id, { answers: r.review.toAnswer.map(f => ({ finding: f, action: answer, note: 'Noted, thank you.' })) });
  }
  return h.meeting.view(OWNER, round.id);
}

/** designTest, then its meeting: everyone supports the design, forecasting as `meeting` says (see meet). */
export function readyTest(h, actor = 'ana', overrides = {}, meeting = {}) {
  const e = designTest(h, actor, overrides);
  if (h.meeting.about('experiment', e.id)) meet(h, 'experiment', e.id, meeting);
  return h.experiments.view(actor, e.id);
}

/** The owner's data for a running test, one day at a time, until the test ends: per version, analytics
    counts for paid/trial, refunds/paid and complaints/paid, and a payment for each paying unit (minus a
    refund for each refund) from the payments source. Payments come in first, then the day's counts.
    Counts are exact expectations, so results don't depend on chance. rates[v]: { paid, refunds,
    complaints, price }. Stops when the test ends, or when its sample is in and the decision waits for a
    source. Returns the test's last update: { status, result, reason, progress, waitingFor }. */
export function feed(h, id, rates, { perDay = 300, days = 60, clock, price = 10, payments = true } = {}) {
  let last = null;
  const provided = new Set(h.data.source('analytics').provides);
  for (let day = 0; day < days; day++) {
    const exp = h.experiments.get(id);
    if (exp.status !== 'running') break;
    if (clock) clock.advance(1);
    const at = h.now();
    const share = Math.floor(perDay / exp.variants.length);
    const counts = [], money = [];
    for (const v of exp.variants) {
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
