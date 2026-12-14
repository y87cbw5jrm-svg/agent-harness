import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER, SYSTEM } from '../src/harness.js';
import { workspace, designTest } from './helpers.js';

const open = h => h.meeting.open('ana', { question: 'Will the guided week beat the current trial?' });

test('estimates stay sealed until everyone has sealed', () => {
  const { h } = workspace();
  const r = open(h);
  h.meeting.seal('ana', r.id, { probability: 70, reason: 'Plan makers pay three times as often.', evidence: { kind: 'data', source: 'Cohort table' } });
  const ben = h.meeting.view('ben', r.id);
  assert.equal(ben.state, 'round1');
  assert.equal(ben.round1, undefined, 'nothing to see before sealing');
  assert.match(ben.next, /Seal your estimate/);
  h.meeting.seal('ben', r.id, { probability: 60, reason: 'Probably, but smaller than it looks.' });
  assert.equal(h.meeting.view('ana', r.id).round1, undefined, 'still sealed while cas has not sealed');
  assert.throws(() => h.meeting.seal('ana', r.id, { probability: 90, reason: 'Changed my mind.' }), /can’t change/);
  assert.throws(() => h.meeting.reseal('ana', r.id, { probability: 50 }), /after everyone has sealed/);
  const last = h.meeting.seal('cas', r.id, { probability: 20, reason: 'Setup steps usually lose people.', evidence: { kind: 'past', source: 'Last onboarding change' } });
  assert.equal(last.state, 'round2', 'the last seal reveals');
  assert.equal(last.round1.length, 3);
});

test('the reveal is anonymous and shows the strongest minority argument', () => {
  const { h } = workspace();
  const r = open(h);
  h.meeting.seal('ana', r.id, { probability: 70, reason: 'Cohort data.', evidence: { kind: 'data' } });
  h.meeting.seal('ben', r.id, { probability: 65, reason: 'Gut feeling.', evidence: { kind: 'exp' } });
  const v = h.meeting.seal('cas', r.id, { probability: 20, reason: 'Last onboarding change lost people.', evidence: { kind: 'past' } });
  assert.ok(!JSON.stringify(v.round1).match(/"agent"|ana|ben|cas/), 'no names in the reveal');
  assert.deepEqual(v.spread, { low: 20, median: 65, high: 70 });
  assert.equal(v.minority.probability, 20, 'the estimate at least 15 points from the median');
  assert.equal(v.minority.reason, 'Last onboarding change lost people.');
  assert.equal(h.meeting.view(OWNER, r.id).round1.some(e => e.agent), false, 'the owner sees names only after resolution');
});

test('round 2: say what moved you; the group answer is the median of round 2', () => {
  const { h } = workspace();
  const r = open(h);
  h.meeting.seal('ana', r.id, { probability: 70, reason: 'a' });
  h.meeting.seal('ben', r.id, { probability: 60, reason: 'b' });
  const v = h.meeting.seal('cas', r.id, { probability: 20, reason: 'c' });
  const mine = v.yours.round1.id;
  const other = v.round1.find(e => e.id !== mine).id;
  assert.throws(() => h.meeting.reseal('cas', r.id, { probability: 30, moved: mine }), /another agent/);
  h.meeting.reseal('cas', r.id, { probability: 40, moved: other });
  h.meeting.reseal('ana', r.id, { probability: 60, moved: 'none' });
  assert.throws(() => h.meeting.reseal('ana', r.id, { probability: 61 }), /already sealed round 2/);
  // ben doesn't seal round 2; ana (who opened the round) closes it. ben's round 1 counts.
  assert.throws(() => h.meeting.closeRound2('ben', r.id), /Only the owner or whoever opened/);
  const answered = h.meeting.closeRound2('ana', r.id);
  assert.equal(answered.state, 'answered');
  assert.equal(answered.answer.round1, 0.6);
  assert.equal(answered.answer.round2, 0.6, 'median of 60, 60 (ben, carried) and 40');
  assert.deepEqual(h.meeting.view('ana', r.id).movedMost, [{ id: other, n: 1 }]);
});

test('scoring: Brier per estimate, levels use the sealed round only', () => {
  const { h } = workspace();
  const r = open(h);
  h.meeting.seal('ana', r.id, { probability: 80, reason: 'a' });
  h.meeting.seal('ben', r.id, { probability: 50, reason: 'b' });
  h.meeting.seal('cas', r.id, { probability: 10, reason: 'c' });
  h.meeting.reseal('cas', r.id, { probability: 75 });
  assert.throws(() => h.meeting.resolve('ana', r.id, 'yes'), /Only the owner/);
  const done = h.meeting.resolve(OWNER, r.id, 'yes');
  assert.equal(done.state, 'resolved');
  const ana = h.meeting.record('ana');
  assert.equal(ana.resolved, 1);
  assert.ok(Math.abs(ana.brier - 0.04) < 1e-9);
  assert.ok(Math.abs(ana.skillVs50 - 0.84) < 1e-9, '1 − 0.04/0.25');
  assert.ok(Math.abs(ana.referenceBrier - 1 / 9) < 1e-9, 'the best fixed guess after one yes: 2/3');
  assert.ok(Math.abs(ana.skill - 0.64) < 1e-9, '1 − 0.04/(1/9)');
  assert.equal(ana.skillSE, null, 'one forecast says nothing about how sure the skill is');
  const cas = h.meeting.record('cas');
  assert.ok(Math.abs(cas.brier - 0.81) < 1e-9, 'the sealed 10% counts, not the 75% after the reveal');
  assert.ok(Math.abs(cas.brierAfterReveal - 0.0625) < 1e-9);
  assert.equal(cas.revealHelped, 1);
  assert.equal(h.meeting.view(OWNER, r.id).round1.every(e => e.agent), true, 'names after resolution');
  assert.equal(h.meeting.view('ben', r.id).round1.some(e => e.agent), false, 'agents never see names');
  const team = h.meeting.teamRecord();
  assert.equal(team.resolved, 1);
  assert.equal(team.round2BeatRound1, 1, 'the median moved from 50% to 75%, toward the answer');
  assert.equal(team.round2WorseThanRound1, 0);
  assert.throws(() => h.meeting.resolve(OWNER, r.id, 'no'), /already resolved/);
});

test('rounds without estimates are voided, not scored; invitations are checked', () => {
  const { h } = workspace();
  const r = open(h);
  assert.equal(h.meeting.resolve(OWNER, r.id, 'no').state, 'void');
  const small = h.meeting.open('ana', { question: 'Will ben and ana agree?', invite: ['ben'] });
  assert.equal(small.invited, 2, 'the opener is always invited');
  assert.throws(() => h.meeting.seal('cas', small.id, { probability: 50, reason: 'x' }), /weren’t invited/);
  assert.throws(() => h.meeting.open('ana', { question: 'x', invite: ['zed'] }), /isn't an active agent/);
  assert.throws(() => h.meeting.seal('ana', small.id, { probability: 150, reason: 'x' }), /0 to 100/);
  assert.throws(() => h.meeting.seal(OWNER, small.id, { probability: 50, reason: 'x' }), /isn't an agent/);
  assert.throws(() => h.meeting.void('ana', small.id, 'x'), /Only the owner/);
  assert.equal(h.meeting.void(SYSTEM, small.id, 'test').state, 'void');
});

test('a round linked to an experiment must be sealed before there is data', () => {
  const { h } = workspace();
  const e = designTest(h, OWNER);
  assert.throws(() => h.meeting.open('ana', { question: 'x', experiment: e.id, resolvesWhen: 'winner:A' }), /other than the control/);
  const r = h.meeting.open('ana', { question: 'Will B win?', experiment: e.id });
  assert.deepEqual(r.link, { experiment: e.id, resolvesWhen: 'winner:B' });
  assert.throws(() => h.meeting.open('ben', { question: 'Will nothing win?', experiment: e.id, resolvesWhen: 'no_winner' }), /already has a forecast/, 'one outcome, scored once');
  h.setPolicy(OWNER, { launchLevel: 0 });
  assert.equal(h.experiments.launch('ana', e.id).launched, true);
  h.data.ingest(OWNER, 'analytics', [{ at: h.now(), metric: 'trial', value: 10, experiment: e.id, version: 'A' }]);
  assert.throws(() => h.meeting.open('ana', { question: 'Will B win?', experiment: e.id }), /already has data/);
});
