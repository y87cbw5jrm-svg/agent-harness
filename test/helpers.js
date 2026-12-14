/* Shared set-up for the tests: an in-memory workspace with a clock the test controls. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Harness, OWNER } from '../src/harness.js';
import { LENSES } from '../src/lenses.js';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const BUSINESS_MD = fs.readFileSync(path.join(ROOT, 'examples', 'business.pve.md'), 'utf8');
export const DAY = 86400000;

/** A workspace with the example business PvE and three agents. `clock.advance(days)` moves time. */
export function workspace({ agents = ['ana', 'ben', 'cas'], pve = true, path: file = ':memory:' } = {}) {
  let t = Date.parse('2027-01-04T09:00:00Z');
  const clock = { advance(days = 1) { t += days * DAY; }, now: () => new Date(t).toISOString() };
  const h = new Harness({ path: file, now: clock.now });
  h.init(OWNER, { name: 'Weekly meal planner' });
  for (const id of agents) h.addAgent(OWNER, id, { model: 'test' });
  if (pve) h.pve.importMarkdown(OWNER, BUSINESS_MD, { id: 'business' });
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

/** Adds counts to every version until the test ends: rates per version for paid/trial, refunds/paid
    and complaints/paid. Counts are exact expectations, so results don't depend on chance. */
export function feed(h, id, rates, { perDay = 300, days = 60, actor = 'ana', clock } = {}) {
  let last = null;
  for (let day = 0; day < days; day++) {
    const exp = h.experiments.get(id);
    if (exp.status !== 'running') break;
    if (clock) clock.advance(1);
    const share = Math.floor(perDay / exp.variants.length);
    for (const v of exp.variants) {
      const r = rates[v.id];
      const paid = Math.round(share * r.paid);
      last = h.experiments.record(actor, id, {
        variant: v.id, exposures: share,
        counts: { trial: share, paid, refunds: Math.round(paid * (r.refunds || 0)), complaints: Math.round(paid * (r.complaints || 0)) },
      });
      if (last.stopped || last.concluded) return last;
    }
  }
  return last;
}
