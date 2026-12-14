import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { workspace } from './helpers.js';

/** n rounds resolved "yes", with each agent's sealed probability. */
function track(h, n, probabilities) {
  for (let i = 0; i < n; i++) {
    const r = h.meeting.open(OWNER, { question: `Question ${i}?`, invite: Object.keys(probabilities) });
    for (const [agent, p] of Object.entries(probabilities)) h.meeting.estimate(agent, r.id, { probability: p, reason: 'x' });
    h.meeting.resolve(OWNER, r.id, 'yes');
  }
}

test('levels are earned with sealed forecasts that beat a 50% guess', () => {
  const { h } = workspace();
  assert.equal(h.autonomy.level('ana').level, 0);
  track(h, 4, { ana: 90, ben: 10, cas: 50 });
  assert.equal(h.autonomy.level('ana').level, 0, 'four scored forecasts are not enough');
  track(h, 1, { ana: 90, ben: 10, cas: 50 });
  const ana = h.autonomy.level('ana');
  assert.equal(ana.level, 1);
  assert.equal(ana.name, 'Proven');
  assert.equal(ana.limits.launchAlone, true);
  assert.equal(ana.limits.dailySpend, 20);
  assert.equal(h.autonomy.level('ben').level, 0, 'confidently wrong');
  assert.equal(h.autonomy.level('cas').level, 0, 'always 50% has no skill');
  h.setAgent(OWNER, 'ana', { maxLevel: 0 });
  const capped = h.autonomy.level('ana');
  assert.equal(capped.level, 0);
  assert.equal(capped.cappedByOwner, true);
});

test('spending: within the level alone, above it with the owner, never over the business budget', () => {
  const { h } = workspace();
  const waits = h.spend.request('ana', { amount: 10, purpose: 'Search ads', serves: ['business:P2'] });
  assert.equal(waits.granted, false);
  assert.match(waits.reasons[0], /At level 0 \(New\) you can commit 0 EUR a day alone/);
  track(h, 5, { ana: 90 });
  assert.equal(h.spend.request('ana', { amount: 15, purpose: 'Search ads', serves: ['business:P2'] }).granted, true);
  assert.equal(h.spend.request('ana', { amount: 10, purpose: 'More ads', serves: ['business:P2'] }).granted, false, '25 is over the level 1 limit of 20');
  const over = h.spend.request(OWNER, { amount: 140, purpose: 'Big push', serves: ['business:P2'] });
  assert.match(over.blocked[0], /over the business budget of 150 EUR a day \(business:C1\)/, 'even the owner');
  assert.equal(h.spend.request(OWNER, { amount: 135, purpose: 'Push', serves: ['business:P2'] }).granted, true);
  assert.throws(() => h.spend.request('ana', { amount: 5, purpose: 'x', serves: [] }), /serves/);
  assert.throws(() => h.spend.request('ana', { amount: 5, purpose: 'x', serves: ['business:P9'] }), /doesn't exist/);
  // The owner approves the waiting request: it counts against today's budget too.
  assert.throws(() => h.approvals.decide(OWNER, waits.waiting, 'approve'), /business budget/);
});

test('the stop button pauses experiments and blocks launches, spending and changes; resume does not relaunch', () => {
  const { h } = workspace();
  h.setPolicy(OWNER, { launchLevel: 0, pveLevel: 0 });
  const e = h.experiments.design('ana', { pve: 'business', title: 'T', hypothesis: 'H', variants: [{ name: 'A' }, { name: 'B' }], objective: 'P1', baseline: 4, mde: 1.5, dailyTraffic: 300 });
  h.experiments.launch('ana', e.id);
  const s = h.stop(OWNER, 'Checking the refunds');
  assert.deepEqual(s.paused, [e.id]);
  assert.match(h.experiments.launch('ana', e.id).blocked.join(' '), /stopped all launches/);
  assert.match(h.spend.request('ana', { amount: 1, purpose: 'x', serves: ['business:P1'] }).blocked[0], /stopped all spending/);
  assert.throws(() => h.experiments.record('ana', e.id, { variant: 'A', exposures: 1 }), /paused/);
  assert.throws(() => h.stop('ana', 'x'), /owner/);
  h.resume(OWNER);
  assert.equal(h.experiments.get(e.id).status, 'paused');
  assert.equal(h.experiments.launch('ana', e.id).launched, true);
});

test('suspended agents can do nothing', () => {
  const { h } = workspace();
  h.setAgent(OWNER, 'ben', { status: 'suspended' });
  assert.throws(() => h.status('ben'), /suspended/);
  assert.throws(() => h.understand.addFinding('ben', { summary: 'x' }), /suspended/);
  assert.throws(() => h.meeting.open(OWNER, { question: 'x', invite: ['ben'] }), /isn't an active agent/);
  assert.equal(h.meeting.open(OWNER, { question: 'x' }).invited, 2, 'only active agents are invited by default');
});

test('tasks serve the PvE and report every binding check honestly', () => {
  const { h } = workspace();
  assert.throws(() => h.tasks.create('ana', { pve: 'business', title: 'Something' }), /serves/);
  const t = h.tasks.create('ana', { pve: 'business', title: 'Refund survey', serves: ['business:R1', 'business:P1'] });
  assert.throws(() => h.tasks.complete('ana', t.id, { checks: [] }), /Report the check for business:R1/);
  assert.throws(() => h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'pass' }] }), /evidence/);
  assert.throws(() => h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'pass', evidence: 'x', checkedBy: 'person' }] }), /Only the owner/);
  assert.equal(h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'not_run' }] }).status, 'unverified');
  assert.equal(h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'fail', evidence: 'Refunds were 7%.' }] }).status, 'failed');
  assert.equal(h.pve.trace().summary.failing, 1);
  assert.equal(h.tasks.complete(OWNER, t.id, { checks: [{ ref: 'business:R1', result: 'pass', evidence: 'I read the refunds myself.' }] }).checks[0].checkedBy, 'person');
});
