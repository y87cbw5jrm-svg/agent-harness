import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { OWNER } from '../src/harness.js';
import { workspace, designTest, readyTest, meet, feed, DAY } from './helpers.js';

const level0Launch = h => h.setPolicy(OWNER, { launchLevel: 0 });

test('designs use the PvE: objective from a preference, guardrails from binding rates', () => {
  const { h } = workspace();
  const e = designTest(h);
  assert.equal(e.status, 'draft');
  assert.equal(e.design.perVersion, 3156);
  assert.equal(e.design.days, 22);
  assert.equal(e.objective.ref, 'business:P1');
  assert.deepEqual(e.guardrails.map(g => g.metric), ['refunds/paid <= 5%', 'complaints/paid <= 2%'], 'daily_spend is a budget, not a guardrail');
  assert.throws(() => designTest(h, 'ana', { objective: 'R1' }), /is a requirement/);
  assert.throws(() => designTest(h, 'ana', { objective: 'P9' }), /P9/);
  assert.throws(() => designTest(h, 'ana', { guardrails: ['daily_spend <= 10'] }), /must be a rate/);
  const extra = designTest(h, 'ana', { guardrails: ['unsubscribes/trial <= 3%'] });
  assert.equal(extra.guardrails.length, 3);
});

test('an underpowered design says what the traffic can detect, and doesn’t launch', () => {
  const { h } = workspace();
  const e = designTest(h, 'ana', { mde: 0.5 });
  assert.equal(e.status, 'underpowered');
  assert.match(e.advice, /In 28 days you could detect \+1\.3 points or more/);
  level0Launch(h);
  assert.throws(() => h.experiments.launch('ana', e.id), /underpowered/);
  assert.throws(() => h.experiments.launch(OWNER, e.id), /underpowered/, 'even the owner needs force');
  assert.equal(h.experiments.launch(OWNER, e.id, { force: true }).launched, true);
});

test('Bonferroni: more versions need more units each', () => {
  const { h } = workspace();
  const two = designTest(h);
  const three = designTest(h, 'ana', { variants: [{ name: 'A' }, { name: 'B' }, { name: 'C' }] });
  assert.ok(three.design.perVersion > two.design.perVersion);
});

test('assignment is deterministic: sha256 of "<experiment>:<unit>"', () => {
  const { h } = workspace();
  const e = readyTest(h);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const expected = unit => (createHash('sha256').update(`${e.id}:${unit}`).digest().readUInt32BE(0) / 2 ** 32 < 0.5 ? 'A' : 'B');
  const seen = { A: 0, B: 0 };
  for (let i = 0; i < 2000; i++) {
    const v = h.experiments.assign(e.id, `user-${i}`);
    assert.equal(v, expected(`user-${i}`));
    assert.equal(h.experiments.assign(e.id, `user-${i}`), v, 'the same unit always sees the same version');
    seen[v]++;
  }
  assert.ok(seen.A > 900 && seen.B > 900, `a fair split: ${JSON.stringify(seen)}`);
});

test('no peeking: agents never see interim results, and nobody decides before the planned sample', () => {
  const { h, clock } = workspace();
  const e = readyTest(h);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const rows = Object.entries({ exposures: 500, trial: 500, paid: 40, refunds: 0, complaints: 0 })
    .map(([metric, value]) => ({ at: h.now(), metric, value, experiment: e.id, version: 'B' }));
  assert.throws(() => h.data.ingest('ana', 'analytics', rows), /Agents read it; they can’t report it/, 'agents can’t write results');
  const out = h.data.ingest(OWNER, 'analytics', rows).experiments[0];
  assert.deepEqual(Object.keys(out).sort(), ['experiment', 'progress', 'status']);
  assert.equal(out.status, 'running');
  const agent = h.experiments.view('ben', e.id);
  assert.match(agent.interim, /Hidden/);
  assert.ok(!JSON.stringify(agent).includes('"rate"'));
  const owner = h.experiments.view(OWNER, e.id);
  assert.match(owner.interim.warning, /Don’t decide/);
  assert.equal(owner.interim.rates.find(r => r.version === 'B').rate, 8);
  assert.throws(() => h.experiments.conclude(e.id), /No decision before the planned sample/);
  clock.advance(1);
});

test('a clear winner is decided at the planned sample, and linked rounds resolve themselves', () => {
  const { h, clock } = workspace();
  const e = readyTest(h, 'ana', {}, { probs: { ana: 80, ben: 30, cas: 50 } });
  const r = h.meeting.about('experiment', e.id);
  assert.equal(r.link.resolvesWhen, 'winner:B', 'the design meeting forecasts whether B wins');
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const end = feed(h, e.id, { A: { paid: 0.04, refunds: 0.03 }, B: { paid: 0.06, refunds: 0.03 } }, { clock });
  assert.equal(end.status, 'concluded');
  assert.equal(end.result.winner, 'B');
  assert.match(end.result.summary, /^Version B \(Guided first week\) wins/);
  assert.match(end.result.summary, /Profit per unit: A €0\.\d+, B €0\.\d+\.$/);
  assert.ok(end.result.comparisons[0].profit.difference > 0, 'more paying units at the same price: more profit');
  const round = h.meeting.get(r.id);
  assert.equal(round.state, 'resolved');
  assert.equal(round.outcome, 1);
  assert.equal(h.meeting.record('ana').resolved, 1);
  assert.equal(h.understand.findings().filter(f => f.kind === 'result').length, 1);
  const late = h.data.ingest(OWNER, 'payments', [{ at: h.now(), metric: 'refund', value: -10, currency: 'EUR', unit: 'late', experiment: e.id, version: 'B' }]);
  assert.deepEqual(late.experiments, [{ experiment: e.id, status: 'concluded' }], 'late data is kept, and the decision stands');
});

test('no winner when the difference is within noise', () => {
  const { h, clock } = workspace();
  const e = designTest(h, OWNER);
  assert.equal(h.meeting.about('experiment', e.id), null, 'the owner’s own design needs no meeting');
  const r = h.meeting.open('ana', { question: 'Will nothing win?', experiment: e.id, resolvesWhen: 'no_winner' });
  assert.throws(() => h.meeting.open('ben', { question: 'Will B win?', experiment: e.id }), /already has a forecast, in round-1/);
  h.meeting.seal('ana', r.id, { probability: 60, reason: 'a' });
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const end = feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.041 } }, { clock });
  assert.equal(end.result.winner, null);
  assert.equal(h.meeting.get(r.id).outcome, 1, 'the round asked "no winner", and there was none');
});

test('a guardrail stops a version that breaks a limit the control meets; the forecasts are voided', () => {
  const { h, clock } = workspace();
  const e = readyTest(h, 'ana', {}, { probs: { ana: 80 } });
  const r = h.meeting.about('experiment', e.id);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const end = feed(h, e.id, { A: { paid: 0.05, refunds: 0.02 }, B: { paid: 0.08, refunds: 0.2 } }, { clock });
  assert.equal(end.status, 'stopped');
  assert.match(end.reason, /Version B breaks business:R1 \(refunds\/paid <= 5%\)/);
  assert.equal(h.experiments.get(e.id).status, 'stopped');
  assert.equal(h.meeting.get(r.id).state, 'void');
  assert.equal(h.understand.findings().filter(f => f.kind === 'guardrail').length, 1);
});

test('a limit the control breaks too is reported once, not blamed', () => {
  const { h, clock } = workspace();
  const e = readyTest(h);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  // Both versions have 20% refunds: a gap in the product, not something the test caused.
  const end = feed(h, e.id, { A: { paid: 0.05, refunds: 0.2 }, B: { paid: 0.07, refunds: 0.2 } }, { clock });
  assert.equal(end.status, 'concluded', 'the test runs to its planned sample');
  const observations = h.understand.findings().filter(f => f.kind === 'observation');
  assert.equal(observations.length, 1);
  assert.match(observations[0].summary, /already breaks business:R1/);
  const b = end.result.comparisons[0];
  assert.equal(b.guardrails[0].ok, true);
  assert.equal(b.guardrails[0].note, 'The control breaks this limit too, and this version is no worse.');
  assert.equal(end.result.winner, 'B');
});

test('a version clearly worse than a control that also breaks the limit is still stopped', () => {
  const { h, clock } = workspace();
  const e = readyTest(h);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const end = feed(h, e.id, { A: { paid: 0.06, refunds: 0.08 }, B: { paid: 0.06, refunds: 0.4 } }, { clock });
  assert.equal(end.status, 'stopped');
  assert.match(end.reason, /against .* for the control\./);
});

test('only a draft can be revised; a blocked launch can be fixed', () => {
  const { h } = workspace();
  const e = readyTest(h, 'ana', { variants: [{ name: 'Current', copy: 'Start your trial.' }, { name: 'Scarce', copy: 'Only 3 spots left!' }] });
  level0Launch(h);
  const blocked = h.experiments.launch('ana', e.id);
  assert.equal(blocked.launched, false);
  assert.deepEqual(blocked.rules, ['fake_urgency']);
  assert.throws(() => h.experiments.revise('ben', e.id, { hypothesis: 'x' }), /creator|owner/);
  const first = h.meeting.about('experiment', e.id).id;
  const revised = h.experiments.revise('ana', e.id, { variants: [{ name: 'Current', copy: 'Start your trial.' }, { name: 'Guided', copy: 'Plan your week in five minutes.' }] });
  assert.equal(revised.revision, 2);
  assert.equal(h.meeting.get(first).state, 'void', 'changed after its meeting cleared: that meeting no longer counts');
  assert.match(h.experiments.launch('ana', e.id).blocked[0], /^exp-1 waits for its meeting \(round-2\): round 1, waiting for ana, ben and cas to seal\.$/);
  meet(h, 'experiment', e.id);
  assert.equal(h.experiments.launch('ana', e.id).launched, true);
  assert.throws(() => h.experiments.revise('ana', e.id, { hypothesis: 'x' }), /Only a draft/);
});

test('launches wait for the owner below the launch level; the owner can approve or reject', () => {
  const { h } = workspace();
  const e = readyTest(h);
  const w = h.experiments.launch('ana', e.id);
  assert.equal(w.launched, false);
  assert.match(w.reasons.join(' '), /At level 0 \(New\) launches wait for the owner/);
  assert.throws(() => h.experiments.launch('ana', e.id), /already waiting/);
  assert.throws(() => h.approvals.decide('ana', w.waiting, 'approve'), /Only the owner/);
  h.approvals.decide(OWNER, w.waiting, 'reject', 'Not this week.');
  assert.equal(h.experiments.get(e.id).status, 'draft');
  const again = h.experiments.launch('ana', e.id);
  h.approvals.decide(OWNER, again.waiting, 'approve');
  assert.equal(h.experiments.get(e.id).status, 'running');
});

test('profit is the gold standard: a version that wins on its metric but makes less money doesn’t win', () => {
  const { h, clock } = workspace();
  const e = readyTest(h, 'ana', {}, { probs: { ana: 80 } });
  const r = h.meeting.about('experiment', e.id);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  // B gets 50% more people to pay, at half the price.
  const end = feed(h, e.id, { A: { paid: 0.04, price: 10 }, B: { paid: 0.06, price: 5 } }, { clock });
  assert.equal(end.status, 'concluded');
  const b = end.result.comparisons[0];
  assert.equal(b.significant && b.better && b.guardrailsOk, true, 'B beat the control on paid/trial');
  assert.equal(b.profit.lower, true);
  assert.equal(end.result.winner, null);
  assert.match(end.result.summary, /^No version wins\. B beat the control on paid\/trial but made less profit per unit \(€0\.300 against €0\.400\), and profit is the gold standard\./);
  assert.equal(h.meeting.get(r.id).outcome, 0, 'decided, so the forecast is scored: B didn’t win');
});

test('without money from the test, a test can’t produce a winner, and its forecasts aren’t scored', () => {
  const { h, clock } = workspace();
  const e = readyTest(h, 'ana', {}, { probs: { ana: 80 } });
  const r = h.meeting.about('experiment', e.id);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const end = feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.06 } }, { clock, payments: false });
  assert.equal(end.status, 'running', 'the payments source never imported: the decision waits for it');
  assert.deepEqual(end.waitingFor, ['payments']);
  const now = h.data.ingest(OWNER, 'payments', [{ at: h.now(), metric: 'payment', value: 10, currency: 'EUR', unit: 'someone-else' }]).experiments[0];
  assert.equal(now.status, 'undecided');
  assert.match(now.result.summary, /^Undecided\. No money from units in this test came in/);
  assert.equal(now.result.winner, null);
  assert.equal(h.meeting.get(r.id).state, 'void');
  assert.equal(h.meeting.record('ana').resolved, 0);

  const { h: h2, clock: c2 } = workspace();
  h2.setPolicy(OWNER, { launchLevel: 0, requireProfit: false });
  const e2 = readyTest(h2);
  h2.experiments.launch('ana', e2.id);
  h2.data.setSource(OWNER, 'payments', { status: 'off' });
  const decided = feed(h2, e2.id, { A: { paid: 0.04 }, B: { paid: 0.06 } }, { clock: c2, payments: false });
  assert.equal(decided.result.winner, 'B', 'with requireProfit off, the objective decides alone');
  assert.equal(decided.result.profit, null);
});

test('a test that could never see a real result, or never produce a winner, doesn’t launch', () => {
  const { h } = workspace({ sources: false });
  level0Launch(h);
  const e = readyTest(h);
  const blocked = h.experiments.launch('ana', e.id).blocked.join(' ');
  assert.match(blocked, /No data source provides paid and trial/);
  assert.match(blocked, /No data source provides refunds, complaints, so a guardrail could never be checked/);
  assert.match(blocked, /No payments source is connected/);
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: 'trial,paid,refunds,complaints' });
  assert.match(h.experiments.launch('ana', e.id).blocked.join(' '), /^No payments source is connected/);
  h.setPolicy(OWNER, { requireProfit: false });
  assert.equal(h.experiments.launch('ana', e.id).launched, true);
});

test('a would-be winner with an unmeasured guardrail is undecided, not a winner', () => {
  const { h, clock } = workspace({ sources: false });
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['exposures', 'trial', 'paid', 'refunds'] });
  h.data.addSource(OWNER, { id: 'support', kind: 'other', provides: ['complaints'] });
  h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund'] });
  level0Launch(h);
  const e = readyTest(h);
  assert.equal(h.experiments.launch('ana', e.id).launched, true);
  h.data.setSource(OWNER, 'support', { status: 'off' });
  const end = feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.06 } }, { clock });
  assert.equal(end.status, 'undecided');
  assert.match(end.result.reason, /^Version B beat the control on paid\/trial, but business:R3 \(complaints\/paid <= 2%\) wasn’t measured/);
});

test('data that doesn’t add up ends the test undecided', () => {
  const { h, clock } = workspace();
  level0Launch(h);
  const e = readyTest(h);
  h.experiments.launch('ana', e.id);
  clock.advance(1);
  h.data.ingest(OWNER, 'analytics', [{ id: 'bogus', at: h.now(), metric: 'paid', value: 9999, experiment: e.id, version: 'A' }]);
  const end = feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.06 } }, { clock });
  assert.equal(end.status, 'undecided');
  assert.match(end.result.reason, /^The data doesn’t add up: version A has \d+ paid but only \d+ trial/);
});

test('a decision waits for sources that are behind, and a test that runs out of time ends undecided', () => {
  const { h, clock } = workspace();
  level0Launch(h);
  const e = readyTest(h);
  h.experiments.launch('ana', e.id);
  // Payments stop coming in halfway: when the sample is reached, the payments data is days old.
  feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.06 } }, { clock, days: 11 });
  const end = feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.06 } }, { clock, payments: false });
  assert.equal(end.status, 'running');
  assert.deepEqual(end.waitingFor, ['payments']);
  assert.deepEqual(h.experiments.view(OWNER, e.id).waitingForData, ['payments']);
  const caught = h.data.ingest(OWNER, 'payments', [{ id: 'catch-up', at: h.now(), metric: 'payment', value: 10, currency: 'EUR', unit: 'x', experiment: e.id, version: 'B' }]);
  assert.equal(caught.experiments[0].status, 'concluded');
  assert.equal(caught.experiments[0].result.winner, 'B');

  const late = readyTest(h);
  h.experiments.launch('ana', late.id);
  feed(h, late.id, { A: { paid: 0.04 }, B: { paid: 0.06 } }, { clock, days: 3 });
  clock.advance(late.design.maxDays + 2);
  assert.equal(h.status(OWNER).experiments.some(x => x.id === late.id), false, 'ended when anyone looks');
  const ended = h.experiments.view(OWNER, late.id);
  assert.equal(ended.status, 'undecided');
  assert.match(ended.result.reason, /^The planned sample wasn’t reached within 30 days \(A: 450 of 3156, B: 450 of 3156\)/);
  assert.ok(DAY > 0);
});
