import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { workspace, meet } from './helpers.js';

/** n rounds, resolved yes and no in turn unless `outcome` says otherwise. Each agent gives its first
    probability when the answer will be yes and its second when it will be no. */
function track(h, n, forecasts, { from = 0, outcome = i => (i % 2 ? 'no' : 'yes') } = {}) {
  for (let i = from; i < from + n; i++) {
    const answer = outcome(i);
    const r = h.meeting.open(OWNER, { question: `Question ${i}?`, invite: Object.keys(forecasts) });
    for (const [agent, [yes, no]] of Object.entries(forecasts)) {
      h.meeting.seal(agent, r.id, { probability: answer === 'yes' ? yes : no, reason: 'x' });
    }
    h.meeting.resolve(OWNER, r.id, answer);
  }
}

test('levels are earned with sealed forecasts that beat the best fixed guess', () => {
  const { h } = workspace();
  assert.equal(h.autonomy.level('ana').level, 0);
  const agents = { ana: [90, 10], ben: [10, 90], cas: [50, 50] };
  track(h, 9, agents);
  assert.equal(h.autonomy.level('ana').level, 0, 'nine scored forecasts are not enough');
  track(h, 1, agents, { from: 9 });
  const ana = h.autonomy.level('ana');
  assert.equal(ana.level, 1);
  assert.equal(ana.name, 'Proven');
  assert.equal(ana.limits.launchAlone, true);
  assert.equal(ana.limits.dailySpend, 20);
  assert.match(ana.next.needs, /20 scored forecasts, with skill above 0.05 at 80% confidence/);
  assert.equal(h.autonomy.level('ben').level, 0, 'confidently wrong');
  const cas = h.meeting.record('cas');
  assert.equal(cas.skill, 0, 'half came true, and always 50% is exactly the best fixed guess');
  assert.equal(h.autonomy.level('cas').level, 0, 'no skill earns nothing');
  track(h, 10, agents, { from: 10 });
  assert.equal(h.autonomy.level('ana').level, 2);
  h.setAgent(OWNER, 'ana', { maxLevel: 0 });
  const capped = h.autonomy.level('ana');
  assert.equal(capped.level, 0);
  assert.equal(capped.earned, 2);
  assert.equal(capped.cappedByOwner, true);
});

test('a fixed guess earns nothing, even one that matches how often things come true', () => {
  const { h } = workspace();
  // Nine in ten come true. ana says 90% every time; ben tells the misses from the hits.
  track(h, 30, { ana: [90, 90], ben: [95, 5] }, { outcome: i => (i % 10 === 9 ? 'no' : 'yes') });
  const ana = h.meeting.record('ana');
  assert.ok(ana.skillVs50 > 0.6, 'against always saying 50% it would look skilled');
  assert.ok(Math.abs(ana.skill) < 0.01, 'against the best fixed guess it has none');
  assert.equal(h.autonomy.level('ana').level, 0);
  assert.equal(h.autonomy.level('ben').level, 2, '30 forecasts: level 3 needs 40');
});

test('spending: within the level alone, above it with the owner, never over the business budget', () => {
  const { h } = workspace();
  const spend = (amount, purpose) => {
    const asked = h.spend.request('ana', { amount, purpose, serves: ['business:P2'] });
    assert.equal(asked.granted, false, 'every agent gives its opinion first');
    meet(h, 'spend', asked.id);
    return h.spend.get(asked.id);
  };
  const waits = spend(10, 'Search ads');
  assert.equal(waits.status, 'pending');
  const approval = h.approvals.get(waits.approval);
  assert.match(approval.reasons[0], /At level 0 \(New\) you can commit 0 EUR a day alone/);
  assert.match(approval.summary, /The agents' meeting \(round-1\): 2 for/);
  track(h, 10, { ana: [90, 10] });
  assert.equal(spend(15, 'Search ads').status, 'granted');
  assert.equal(spend(10, 'More ads').status, 'pending', '25 is over the level 1 limit of 20');
  const over = h.spend.request(OWNER, { amount: 140, purpose: 'Big push', serves: ['business:P2'] });
  assert.match(over.blocked[0], /over the business budget of 150 EUR a day \(business:C1\)/, 'even the owner');
  assert.equal(h.spend.request(OWNER, { amount: 135, purpose: 'Push', serves: ['business:P2'] }).granted, true);
  assert.throws(() => h.spend.request('ana', { amount: 5, purpose: 'x', serves: [] }), /serves/);
  assert.throws(() => h.spend.request('ana', { amount: 5, purpose: 'x', serves: ['business:P9'] }), /doesn't exist/);
  // The owner approves the waiting request: it counts against today's budget too.
  assert.throws(() => h.approvals.decide(OWNER, waits.approval, 'approve'), /business budget/);
});

test('the stop button pauses experiments and blocks launches, spending and changes; resume does not relaunch', () => {
  const { h } = workspace();
  h.setPolicy(OWNER, { launchLevel: 0, pveLevel: 0 });
  const e = h.experiments.design('ana', { pve: 'business', title: 'T', hypothesis: 'H', variants: [{ name: 'A' }, { name: 'B' }], objective: 'P1', baseline: 4, mde: 1.5, dailyTraffic: 300 });
  meet(h, 'experiment', e.id);
  h.experiments.launch('ana', e.id);
  const s = h.stop(OWNER, 'Checking the refunds');
  assert.deepEqual(s.paused, [e.id]);
  assert.match(h.experiments.launch('ana', e.id).blocked.join(' '), /stopped all launches/);
  assert.match(h.spend.request('ana', { amount: 1, purpose: 'x', serves: ['business:P1'] }).blocked[0], /stopped all spending/);
  const late = h.data.ingest(OWNER, 'analytics', [{ at: h.now(), metric: 'exposures', value: 1, experiment: e.id, version: 'A' }]);
  assert.deepEqual(late.experiments, [{ experiment: e.id, status: 'paused' }], 'data still comes in; nothing is decided while paused');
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
  const done = h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'not_run' }] });
  assert.equal(done.status, 'reviewing', 'the others look at the checks first');
  assert.throws(() => h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'not_run' }] }), /in its meeting/);
  meet(h, 'task', t.id);
  assert.equal(h.tasks.get(t.id).status, 'unverified');
  h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'fail', evidence: 'Refunds were 7%.' }] });
  assert.equal(h.pve.trace().summary.failing, 0, 'not failing before its meeting');
  meet(h, 'task', t.id);
  assert.equal(h.tasks.get(t.id).status, 'failed');
  assert.equal(h.pve.trace().summary.failing, 1);
  assert.equal(h.tasks.complete(OWNER, t.id, { checks: [{ ref: 'business:R1', result: 'pass', evidence: 'I read the refunds myself.' }] }).checks[0].checkedBy, 'person');
});
