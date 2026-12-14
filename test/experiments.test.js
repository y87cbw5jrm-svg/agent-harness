import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { OWNER } from '../src/harness.js';
import { workspace, designTest, feed } from './helpers.js';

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
  const e = designTest(h);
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
  const e = designTest(h);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const out = h.experiments.record('ana', e.id, { variant: 'B', exposures: 500, counts: { trial: 500, paid: 40, refunds: 0, complaints: 0 } });
  assert.equal(out.concluded, undefined);
  assert.deepEqual(Object.keys(out).sort(), ['progress', 'recorded']);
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
  const e = designTest(h);
  const r = h.meeting.open('ana', { question: 'Will B win?', experiment: e.id });
  h.meeting.estimate('ana', r.id, { probability: 80, reason: 'a' });
  h.meeting.estimate('ben', r.id, { probability: 30, reason: 'b' });
  h.meeting.estimate('cas', r.id, { probability: 50, reason: 'c' });
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const end = feed(h, e.id, { A: { paid: 0.04, refunds: 0.03 }, B: { paid: 0.06, refunds: 0.03 } }, { clock });
  assert.equal(end.concluded, true);
  assert.equal(end.result.winner, 'B');
  assert.match(end.result.summary, /^Version B \(Guided first week\) wins/);
  const round = h.meeting.get(r.id);
  assert.equal(round.state, 'resolved');
  assert.equal(round.outcome, 1);
  assert.equal(h.meeting.record('ana').resolved, 1);
  assert.equal(h.understand.findings().filter(f => f.kind === 'result').length, 1);
  assert.throws(() => h.experiments.record('ana', e.id, { variant: 'A', exposures: 1 }), /isn't running/);
});

test('no winner when the difference is within noise', () => {
  const { h, clock } = workspace();
  const e = designTest(h);
  const r = h.meeting.open('ana', { question: 'Will nothing win?', experiment: e.id, resolvesWhen: 'no_winner' });
  h.meeting.estimate('ana', r.id, { probability: 60, reason: 'a' });
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const end = feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.041 } }, { clock });
  assert.equal(end.result.winner, null);
  assert.equal(h.meeting.get(r.id).outcome, 1, 'the round asked "no winner", and there was none');
});

test('a guardrail stops a version that breaks a limit the control meets; the forecasts are voided', () => {
  const { h, clock } = workspace();
  const e = designTest(h);
  const r = h.meeting.open('ana', { question: 'Will B win?', experiment: e.id });
  h.meeting.estimate('ana', r.id, { probability: 80, reason: 'a' });
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const end = feed(h, e.id, { A: { paid: 0.05, refunds: 0.02 }, B: { paid: 0.08, refunds: 0.2 } }, { clock });
  assert.equal(end.stopped, true);
  assert.match(end.reason, /Version B breaks business:R1 \(refunds\/paid <= 5%\)/);
  assert.equal(h.experiments.get(e.id).status, 'stopped');
  assert.equal(h.meeting.get(r.id).state, 'void');
  assert.equal(h.understand.findings().filter(f => f.kind === 'guardrail').length, 1);
});

test('unmeasured guardrails are not a breach, and a limit the control breaks too is reported once, not blamed', () => {
  const { h, clock } = workspace();
  const e = designTest(h);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const first = h.experiments.record('ana', e.id, { variant: 'B', exposures: 150, counts: { trial: 150, paid: 9 } });
  assert.deepEqual(first.notReported, ['refunds', 'complaints']);
  // Both versions have 20% refunds: a gap in the product, not something the test caused.
  const end = feed(h, e.id, { A: { paid: 0.05, refunds: 0.2 }, B: { paid: 0.07, refunds: 0.2 } }, { clock });
  assert.equal(end.concluded, true, 'the test runs to its planned sample');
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
  const e = designTest(h);
  level0Launch(h);
  h.experiments.launch('ana', e.id);
  const end = feed(h, e.id, { A: { paid: 0.06, refunds: 0.08 }, B: { paid: 0.06, refunds: 0.4 } }, { clock });
  assert.equal(end.stopped, true);
  assert.match(end.reason, /against .* for the control\./);
});

test('only a draft can be revised; a blocked launch can be fixed', () => {
  const { h } = workspace();
  const e = designTest(h, 'ana', { variants: [{ name: 'Current', copy: 'Start your trial.' }, { name: 'Scarce', copy: 'Only 3 spots left!' }] });
  level0Launch(h);
  const blocked = h.experiments.launch('ana', e.id);
  assert.equal(blocked.launched, false);
  assert.deepEqual(blocked.rules, ['fake_urgency']);
  assert.throws(() => h.experiments.revise('ben', e.id, { hypothesis: 'x' }), /creator|owner/);
  h.experiments.revise('ana', e.id, { variants: [{ name: 'Current', copy: 'Start your trial.' }, { name: 'Guided', copy: 'Plan your week in five minutes.' }] });
  assert.equal(h.experiments.launch('ana', e.id).launched, true);
  assert.throws(() => h.experiments.revise('ana', e.id, { hypothesis: 'x' }), /Only a draft/);
});

test('launches wait for the owner below the launch level; the owner can approve or reject', () => {
  const { h } = workspace();
  const e = designTest(h);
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
