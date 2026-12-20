/* Plain rounds: one forecast question, answered later by a test or by the owner. Estimate, reveal, talk,
   re-estimate, score, as in the Meeting app. Meetings on the team's work are in work.test.js. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER, SYSTEM } from '../src/harness.js';
import { workspace, designTest } from './helpers.js';

const open = h => h.meeting.open('ana', { question: 'Will the guided week beat the current trial?' });
const sealAll = (h, id, ps) => {
  let v;
  for (const [agent, probability] of Object.entries(ps)) v = h.meeting.estimate(agent, id, { probability, reason: `${probability} it is.` });
  return v;
};
const quiet = (h, id) => { for (const a of ['ana', 'ben', 'cas']) h.meeting.talk(a, id, { remarks: [] }); };

test('estimates stay sealed until everyone has sealed', () => {
  const { h } = workspace();
  const r = open(h);
  assert.equal(r.state, 'round1', 'a forecast question has nothing to draft');
  assert.equal(r.stage, 'Estimate');
  h.meeting.estimate('ana', r.id, { probability: 70, reason: 'Plan makers pay three times as often.', evidence: { kind: 'data', source: 'Cohort table' } });
  const ben = h.meeting.view('ben', r.id);
  assert.equal(ben.round1, undefined, 'nothing to see before sealing');
  assert.deepEqual(ben.waitingOn, ['ben', 'cas'], 'everyone sees who has sealed, never what');
  assert.match(ben.next, /^Seal your estimate with meeting_estimate/);
  h.meeting.estimate('ben', r.id, { probability: 60, reason: 'Probably, but smaller than it looks.' });
  assert.equal(h.meeting.view('ana', r.id).round1, undefined, 'still sealed while cas has not sealed');
  assert.throws(() => h.meeting.estimate('ana', r.id, { probability: 90, reason: 'Changed my mind.' }), /can’t change/);
  assert.throws(() => h.meeting.talk('ana', r.id, { remarks: ['x'] }), /once everyone has sealed round 1/);
  assert.throws(() => h.meeting.reestimate('ana', r.id, { probability: 50 }), /Round 2 starts after the talk/);
  const last = h.meeting.estimate('cas', r.id, { probability: 20, reason: 'Setup steps usually lose people.', evidence: { kind: 'past', source: 'Last onboarding change' } });
  assert.equal(last.state, 'talk', 'the last seal reveals');
  assert.equal(last.round1[0].estimates.length, 3);
});

test('the reveal is anonymous and shows the strongest minority argument', () => {
  const { h } = workspace();
  const r = open(h);
  h.meeting.estimate('ana', r.id, { probability: 70, reason: 'Cohort data.', evidence: { kind: 'data' } });
  h.meeting.estimate('ben', r.id, { probability: 65, reason: 'Gut feeling.', evidence: { kind: 'exp' } });
  const v = h.meeting.estimate('cas', r.id, { probability: 20, reason: 'Last onboarding change lost people.', evidence: { kind: 'past' } });
  assert.ok(!JSON.stringify(v.round1).match(/"agent"|ana|ben|cas/), 'no names in the reveal');
  const [q] = v.round1;
  assert.equal(q.item, 'q');
  assert.deepEqual(q.spread, { low: 20, median: 65, high: 70 });
  assert.equal(q.minority.probability, 20, 'the estimate at least 15 points from the median');
  assert.equal(q.minority.reason, 'Last onboarding change lost people.');
  assert.equal(q.estimates.filter(e => e.yours).length, 1, 'each agent sees its own, marked');
  assert.deepEqual(v.baseRate, { kind: 'other', resolved: 0, note: 'The team has no scored questions like this one yet.' });
  assert.equal(h.meeting.view(OWNER, r.id).round1[0].estimates.some(e => e.agent), false, 'the owner sees names only once it is scored');
});

test('the talk: remarks about the gap, without names, seen as they are made', () => {
  const { h } = workspace();
  const r = open(h);
  sealAll(h, r.id, { ana: 70, ben: 60, cas: 20 });
  h.meeting.talk('ana', r.id, { remarks: [{ text: 'The cohort table is from before the price change.', ref: 'business:P1', evidence: { kind: 'data', source: 'Cohort table' } }] });
  const seen = h.meeting.view('ben', r.id);
  assert.equal(seen.remarks.length, 1, 'a remark shows at once');
  assert.match(seen.remarks[0].id, /^remark-[0-9a-f]{8}$/);
  assert.ok(!JSON.stringify(seen.remarks).match(/ana|ben|cas/), 'no names');
  assert.throws(() => h.meeting.talk('ben', r.id, { remarks: ['a', 'b', 'c', 'd'] }), /At most 3 remarks/);
  assert.throws(() => h.meeting.talk('ben', r.id, { remarks: [{ text: 'x', ref: 'business:R9' }] }), /doesn't exist/);
  assert.throws(() => h.meeting.talk('ben', r.id, { remarks: [{ text: 'x', about: 'draft-1' }] }), /isn't on the agenda/);
  assert.throws(() => h.meeting.talk('ben', r.id, { remarks: [{ about: 'q' }] }), /needs its text/);
  h.meeting.talk('ben', r.id, { remarks: [] });
  assert.throws(() => h.meeting.talk('ben', r.id, { remarks: ['Again.'] }), /already had your say/);
  const v = h.meeting.talk('cas', r.id, { remarks: ['Ask the two who paid in week one.'] });
  assert.equal(v.state, 'round2', 'when everyone has had a say, round 2 starts');
  assert.equal(v.remarks.length, 2);
  assert.equal(v.remarks.filter(x => x.yours).length, 1);
});

test('round 2: say what moved you; the team’s answer is the median of round 2', () => {
  const { h } = workspace();
  const r = open(h);
  sealAll(h, r.id, { ana: 70, ben: 60, cas: 20 });
  h.meeting.talk('ana', r.id, { remarks: ['The cohort table is from before the price change.'] });
  h.meeting.talk('ben', r.id, { remarks: [] });
  const v = h.meeting.talk('cas', r.id, { remarks: [] });
  const casView = h.meeting.view('cas', r.id);
  const mine = casView.yours.round1.id;
  const other = casView.round1[0].estimates.find(e => !e.yours).id;
  const remark = v.remarks[0].id;
  assert.throws(() => h.meeting.reestimate('cas', r.id, { probability: 30, moved: mine }), /another agent’s round 1 estimate or of a remark that isn’t yours/);
  assert.throws(() => h.meeting.reestimate('ana', r.id, { probability: 60, moved: remark }), /another agent’s round 1 estimate or of a remark that isn’t yours/, 'not your own remark');
  h.meeting.reestimate('cas', r.id, { probability: 40, moved: other });
  h.meeting.reestimate('ana', r.id, { probability: 60, moved: 'none' });
  assert.throws(() => h.meeting.reestimate('ana', r.id, { probability: 61 }), /already sealed round 2/);
  // ben doesn't seal round 2: only the owner stops waiting, and ben's round 1 counts.
  assert.throws(() => h.meeting.close('ana', r.id), /Only the owner can stop waiting/);
  const answered = h.meeting.close(OWNER, r.id);
  assert.equal(answered.state, 'answered');
  assert.deepEqual(answered.answer, { q: { round1: 60, round2: 60, n: 3 } }, 'the median of 60, 60 (ben, carried) and 40');
  assert.deepEqual(answered.round2, [{ item: 'q', probabilities: answered.round2[0].probabilities }]);
  assert.deepEqual([...answered.round2[0].probabilities].sort(), [40, 60]);
  assert.deepEqual(h.meeting.view('ana', r.id).movedMost, [{ id: other, n: 1 }]);
  assert.match(answered.next, /No test answers this forecast\. When you know, score it: harness resolve round-1 yes\|no/);
});

test('scoring: Brier per estimate; an agent’s record uses its sealed round only, the team’s its answer', () => {
  const { h } = workspace();
  const r = open(h);
  sealAll(h, r.id, { ana: 80, ben: 50, cas: 10 });
  quiet(h, r.id);
  h.meeting.reestimate('cas', r.id, { probability: 75 });
  assert.throws(() => h.meeting.resolve('ana', r.id, 'yes'), /Only the owner/);
  assert.throws(() => h.meeting.resolve(OWNER, r.id, 'maybe'), /yes or no/);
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
  assert.ok(Math.abs(cas.brier - 0.81) < 1e-9, 'the sealed 10% counts, not the 75% after the talk');
  assert.ok(Math.abs(cas.brierAfterReveal - 0.0625) < 1e-9);
  assert.equal(cas.revealHelped, 1);
  assert.equal(h.meeting.view(OWNER, r.id).round1[0].estimates.every(e => e.agent), true, 'names once it is scored');
  assert.equal(h.meeting.view('ben', r.id).round1[0].estimates.some(e => e.agent), false, 'agents never see names');
  const team = h.meeting.teamRecord();
  assert.equal(team.resolved, 1);
  assert.ok(Math.abs(team.brier - 0.0625) < 1e-9, 'the team is scored on its answer: the median of round 2, 75%');
  assert.equal(team.round2BeatRound1, 1, 'the median moved from 50% to 75%, toward the answer');
  assert.equal(team.round2WorseThanRound1, 0);
  assert.throws(() => h.meeting.resolve(OWNER, r.id, 'no'), /already scored/);
});

test('a round nobody estimated is cancelled, not scored; only invited, active agents take part', () => {
  const { h } = workspace();
  const r = open(h);
  assert.throws(() => h.meeting.close(OWNER, r.id), /Nobody has sealed round 1 yet/);
  assert.equal(h.meeting.resolve(OWNER, r.id, 'no').state, 'void');
  const later = open(h);
  assert.equal(h.addAgent(OWNER, 'dan', { model: 'test' }).status, 'waiting', 'the budget of 150 EUR a day pays for three agents');
  assert.throws(() => h.meeting.estimate('dan', later.id, { probability: 50, reason: 'x' }), /waiting for a seat/);
  h.setPolicy(OWNER, { team: { perAgent: 30 } });
  assert.throws(() => h.meeting.estimate('dan', later.id, { probability: 50, reason: 'x' }), /weren’t invited/);
  assert.equal(open(h).invited, 4, 'the next meeting invites dan');
  assert.throws(() => h.meeting.estimate('ana', later.id, { probability: 150, reason: 'x' }), /from 0 to 100/);
  assert.throws(() => h.meeting.estimate('ana', later.id, { probability: 50 }), /Add your reason/);
  assert.throws(() => h.meeting.estimate('ana', later.id, { probability: 50, reason: 'x', evidence: { kind: 'rumour' } }), /Evidence kind is one of: data, past, doc, exp/);
  assert.throws(() => h.meeting.estimate(OWNER, later.id, { probability: 50, reason: 'x' }), /isn't an agent/);
  assert.throws(() => h.meeting.draft('ana', later.id, { title: 'x' }), /asks a forecast question, so there is nothing to draft/);
  assert.throws(() => h.meeting.void('ana', later.id, 'x'), /Only the owner/);
  assert.equal(h.meeting.void(SYSTEM, later.id, 'test').state, 'void');
  assert.throws(() => h.meeting.open('ana', { question: '' }), /a question/);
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
