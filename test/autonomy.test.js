import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { workspace, meet, readyTest } from './helpers.js';

/** n plain rounds, answered yes and no in turn unless `outcome` says otherwise. Each agent in `forecasts`
    gives its first probability when the answer will be yes and its second when it will be no; the
    others don't take part. The team's answer is the median. */
function track(h, n, forecasts, { from = 0, outcome = i => (i % 2 ? 'no' : 'yes') } = {}) {
  for (let i = from; i < from + n; i++) {
    const answer = outcome(i);
    const r = h.meeting.open(OWNER, { question: `Question ${i}?` });
    for (const [agent, [yes, no]] of Object.entries(forecasts)) {
      h.meeting.estimate(agent, r.id, { probability: answer === 'yes' ? yes : no, reason: 'x' });
    }
    h.meeting.resolve(OWNER, r.id, answer);
  }
}

test('the team earns its level with sealed answers that beat the best fixed guess', () => {
  const { h } = workspace({ agents: ['ana', 'ben', 'cas', 'dan'] });
  h.setPolicy(OWNER, { team: { perAgent: 30 } });
  assert.equal(h.teamSeats().active.length, 4, 'at one agent for every 30 EUR, the budget of 150 EUR seats all four');
  assert.equal(h.autonomy.team().level, 0);
  // ben is confidently wrong and dan always says 50%; the team's answer, the median, still tells yes from no.
  const agents = { ana: [90, 10], ben: [10, 90], cas: [80, 20], dan: [50, 50] };
  track(h, 9, agents);
  assert.equal(h.autonomy.team().level, 0, 'nine scored answers are not enough');
  track(h, 1, agents, { from: 9 });
  const team = h.autonomy.team();
  assert.equal(team.team, true);
  assert.equal(team.level, 1);
  assert.equal(team.name, 'Proven');
  assert.equal(team.limits.launchAlone, true);
  assert.equal(team.limits.dailySpend, 20);
  assert.match(team.next.needs, /20 scored forecasts, with skill above 0.05 at 80% confidence/);
  assert.equal(h.meeting.teamRecord().resolved, 10);

  /* Each agent's own record is kept, for the agent and the owner to see. It gates nothing. */
  assert.equal(h.autonomy.level('ana').level, 1);
  assert.equal(h.autonomy.level('ben').level, 0, 'confidently wrong');
  assert.equal(h.meeting.record('dan').skill, 0, 'half came true, and always 50% is exactly the best fixed guess');
  assert.equal(h.autonomy.level('dan').level, 0, 'no skill earns nothing');

  track(h, 10, agents, { from: 10 });
  assert.equal(h.autonomy.team().level, 2);
  assert.throws(() => h.autonomy.capTeam('ana', 0), /owner/);
  h.autonomy.capTeam(OWNER, 0);
  const capped = h.autonomy.team();
  assert.equal(capped.level, 0);
  assert.equal(capped.earned, 2);
  assert.equal(capped.cappedByOwner, true);
  assert.equal(capped.limits.launchAlone, false);
  h.autonomy.capTeam(OWNER, null);
  assert.equal(h.autonomy.team().level, 2);
});

test('a fixed guess earns nothing, even one that matches how often things come true', () => {
  // Nine in ten come true. The first team says 90% every time; the second tells the misses from the hits.
  const nineInTen = { outcome: i => (i % 10 === 9 ? 'no' : 'yes') };
  const { h } = workspace();
  track(h, 30, { ana: [90, 90], ben: [90, 90], cas: [90, 90] }, nineInTen);
  const fixed = h.meeting.teamRecord();
  assert.ok(fixed.skillVs50 > 0.6, 'against always saying 50% it would look skilled');
  assert.ok(Math.abs(fixed.skill) < 0.01, 'against the best fixed guess it has none');
  assert.equal(h.autonomy.team().level, 0);

  const { h: h2 } = workspace();
  track(h2, 30, { ana: [95, 5], ben: [95, 5], cas: [90, 10] }, nineInTen);
  assert.equal(h2.autonomy.team().level, 2, '30 answers: level 3 needs 40');
});

test('spending: the team’s pick, alone within its level, with the owner above it, never over the business budget', () => {
  const { h } = workspace();
  const spend = (amount, purpose) => {
    const asked = h.spend.request('ana', { amount, purpose, serves: ['business:P2'] });
    assert.equal(asked.state, 'draft', 'a request is a draft: the team decides');
    const v = meet(h, 'spend', '', { p: 70 });
    return h.spend.get(v.decision.work.id);
  };
  const waits = spend(10, 'Search ads');
  assert.equal(waits.status, 'pending');
  assert.equal(waits.by, 'team');
  const approval = h.approvals.get(waits.approval);
  assert.match(approval.reasons[0], /At level 0 \(New\) the team can commit 0 EUR a day alone/);
  assert.match(approval.summary, /^Spend 10 EUR for one day: Search ads\. The team's meeting \(round-1\) picked it\.$/);

  /* What the team doesn't give at least even odds of earning back more than it costs isn't asked for. */
  const doubted = meet(h, 'spend', '', { drafts: { ben: { amount: 5, purpose: 'Flyers', serves: ['business:P2'] } }, p: 40 });
  assert.equal(doubted.state, 'closed');
  assert.equal(doubted.decision.why, 'The team gives it 40%, below the 50% it needs to go ahead.');
  assert.equal(h.spend.list().length, 1);

  track(h, 10, { ana: [90, 10], ben: [90, 10], cas: [90, 10] });
  assert.equal(h.autonomy.team().level, 1);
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
  const e = readyTest(h, 'ana', { title: 'T', hypothesis: 'H', variants: [{ name: 'A' }, { name: 'B' }] });
  h.experiments.launch('ana', e.id);
  const s = h.stop(OWNER, 'Checking the refunds');
  assert.deepEqual(s.paused, [e.id]);
  assert.match(h.experiments.launch('ana', e.id).blocked.join(' '), /stopped all launches/);
  h.spend.request('ana', { amount: 1, purpose: 'x', serves: ['business:P1'] });
  const spent = h.spend.get(meet(h, 'spend', '', { p: 70 }).decision.work.id);
  assert.equal(spent.status, 'refused');
  assert.match(spent.blocked[0], /stopped all spending/);
  const late = h.data.ingest(OWNER, 'analytics', [{ at: h.now(), metric: 'exposures', value: 1, experiment: e.id, version: 'A' }]);
  assert.deepEqual(late.experiments, [{ experiment: e.id, status: 'paused' }], 'data still comes in; nothing is decided while paused');
  assert.throws(() => h.stop('ana', 'x'), /owner/);
  h.resume(OWNER);
  assert.equal(h.experiments.get(e.id).status, 'paused');
  assert.equal(h.experiments.launch('ana', e.id).launched, true);
});

test('suspended agents can do nothing, and no meeting waits for them', () => {
  const { h } = workspace();
  h.setAgent(OWNER, 'ben', { status: 'suspended' });
  assert.throws(() => h.status('ben'), /suspended/);
  assert.throws(() => h.understand.addFinding('ben', { summary: 'x' }), /suspended/);
  assert.equal(h.meeting.open(OWNER, { question: 'x' }).invited, 2, 'only active agents are invited');
  h.setAgent(OWNER, 'ben', { status: 'active' });
  const r = h.meeting.open(OWNER, { question: 'y' });
  h.meeting.estimate('ana', r.id, { probability: 60, reason: 'a' });
  h.meeting.estimate('cas', r.id, { probability: 40, reason: 'c' });
  assert.deepEqual(h.meeting.waitingOn(h.meeting.get(r.id)), ['ben']);
  h.setAgent(OWNER, 'ben', { status: 'suspended' });
  assert.equal(h.meeting.get(r.id).state, 'talk', 'the meeting goes on without a suspended agent');
  assert.throws(() => h.meeting.talk('ben', r.id, { remarks: [] }), /suspended/);
});

test('tasks are the team’s, serve the PvE, and report every binding check honestly', () => {
  const { h } = workspace();
  assert.throws(() => h.tasks.create('ana', { pve: 'business', title: 'Something' }), /serves/);
  const t = h.tasks.create('ana', { pve: 'business', title: 'Refund survey', serves: ['business:R1', 'business:P1'] });
  assert.equal(t.by, 'team', 'whoever raises it');
  assert.throws(() => h.tasks.complete('ana', t.id, { checks: [] }), /Report the check for business:R1/);
  assert.throws(() => h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'pass' }] }), /evidence/);
  assert.throws(() => h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'pass', evidence: 'x', checkedBy: 'person' }] }), /Only the owner/);
  const draft = h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'not_run' }] });
  assert.equal(draft.state, 'draft', 'a report is a draft: the team decides what counts');
  assert.equal(h.tasks.get(t.id).status, 'open');
  assert.throws(() => h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'not_run' }] }), /already sealed your draft/);
  meet(h, 'task', t.id, { p: 80 });
  assert.equal(h.tasks.get(t.id).status, 'unverified');
  assert.equal(h.tasks.get(t.id).completedBy, 'team');

  /* A report the team doesn't believe doesn't count. */
  h.tasks.complete('ben', t.id, { checks: [{ ref: 'business:R1', result: 'pass', evidence: 'Looked fine.' }] });
  assert.equal(meet(h, 'task', t.id, { p: 30 }).state, 'closed');
  assert.equal(h.tasks.get(t.id).status, 'unverified');

  h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'fail', evidence: 'Refunds were 7%.' }] });
  assert.equal(h.pve.trace().summary.failing, 0, 'not failing before its meeting');
  meet(h, 'task', t.id, { p: 80 });
  assert.equal(h.tasks.get(t.id).status, 'failed');
  assert.equal(h.pve.trace().summary.failing, 1);
  assert.throws(() => h.tasks.reopen('ana', t.id), /Only the owner reopens a task/);
  assert.equal(h.tasks.reopen(OWNER, t.id).status, 'open');
  assert.equal(h.tasks.get(t.id).checks, undefined, 'its report is in the log, not on the open task');
  assert.deepEqual(h.store.events().filter(e => e.type === 'task.reopened').map(e => [e.subject, e.data]), [[t.id, { was: 'failed' }]]);
  assert.throws(() => h.tasks.reopen(OWNER, t.id), /is open already/);
  assert.equal(h.tasks.complete(OWNER, t.id, { checks: [{ ref: 'business:R1', result: 'pass', evidence: 'I read the refunds myself.' }] }).checks[0].checkedBy, 'person');
});
