/* Meetings on the agents' work: every analysis, test design, PvE change, spending request and finished
   task goes to a meeting of all the agents before it counts. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { workspace, analysis, designTest, meet } from './helpers.js';

const seal = (h, agent, round, stance, findings = [], extra = {}) =>
  h.meeting.seal(agent, round, { stance, reason: `${agent}: ${stance}.`, findings, ...extra });

test('work counts once its meeting clears: sealed opinions and findings, a reveal without names, answers', () => {
  const { h } = workspace();
  const a = h.understand.save('ana', analysis());
  const round = a.meeting;
  assert.match(h.meeting.check('analysis', a.id).why, /^wp-1 waits for its meeting \(round-1\): round 1, waiting for ana, ben and cas to seal\.$/);
  assert.throws(() => designTest(h, 'ana', { analysis: a.id }), /A test is designed from an analysis once its meeting has cleared/);

  seal(h, 'ana', round, 'support');
  seal(h, 'ben', round, 'change', [{ text: 'E2 has no observation the owner can check this month.', importance: 'major', ref: 'business:P1' }]);
  const before = h.meeting.view('ben', round);
  assert.equal(before.round1, undefined, 'nothing shows before everyone has sealed');
  assert.equal(before.yours.round1.findings[0].id.endsWith('-1'), true);
  assert.throws(() => h.meeting.closeRound1('ana', round), /Only the owner can close a meeting on work early/);
  seal(h, 'cas', round, 'support', ['Week-one cohorts would make E1 sharper.']);

  const shown = h.meeting.view('ben', round);
  assert.equal(shown.state, 'round2');
  assert.ok(shown.round1.every(e => !('agent' in e)), 'no names');
  assert.deepEqual(shown.round1.filter(e => e.author).map(e => e.stance), ['support'], 'the author is marked, not named');
  assert.deepEqual(shown.findings.map(f => [f.importance, f.text.slice(0, 8)]), [['major', 'E2 has n'], ['minor', 'Week-one']]);
  assert.equal(h.meeting.view(OWNER, round).round1.length, 3, 'the owner sees it too');
  const [major, minor] = shown.findings;
  assert.throws(() => h.meeting.reseal('ben', round, { agree: [major.id] }), /isn't a finding of another agent here/);
  h.meeting.reseal('ben', round, { stance: 'support', agree: [minor.id], moved: minor.from });
  h.meeting.reseal('cas', round, {});
  h.meeting.reseal('ana', round, {});

  let r = h.meeting.view('ana', round);
  assert.deepEqual(r.review, { status: 'answers', opinions: { support: 2, change: 0, object: 0 }, reviewers: 2, toAnswer: 2 });
  assert.equal(r.findings.find(f => f.id === minor.id).agreed, 1);
  assert.equal(h.meeting.list('ana').find(m => m.id === round).waitingForYou, 'your answers');
  assert.throws(() => h.meeting.answer('ben', round, { answers: [{ finding: minor.id, action: 'kept', note: 'x' }] }), /Only the author of wp-1 \(ana\) answers its findings/);
  assert.throws(() => h.meeting.answer('ana', round, { answers: [{ finding: minor.id, action: 'ignored', note: 'x' }] }), /action is changed/);
  h.meeting.answer('ana', round, { answers: [{ finding: major.id, action: 'kept', note: 'E2 waits for the owner anyway.' }] });
  assert.equal(h.meeting.check('analysis', a.id).ok, false, 'one answer is still missing');
  r = h.meeting.answer('ana', round, { answers: [{ finding: minor.id, action: 'changed', note: 'The test compares week-one cohorts.' }] });
  assert.equal(r.state, 'closed', 'a meeting without a forecast closes once the work counts');
  assert.equal(r.review.status, 'cleared');
  assert.deepEqual(h.meeting.check('analysis', a.id), { ok: true, round });
  assert.equal(designTest(h, 'ana', { analysis: a.id }).status, 'draft');
  const named = h.meeting.view(OWNER, round).round1.map(e => e.agent).sort();
  assert.deepEqual(named, ['ana', 'ben', 'cas'], 'the owner sees names once it is over');
});

test('most of the others against stops the work until it is redone or the owner overrules them', () => {
  const { h } = workspace();
  const s = h.spend.request('ana', { amount: 20, purpose: 'Ads for the meal planner', serves: ['business:P1'] });
  assert.equal(s.granted, false);
  assert.equal(h.spend.get(s.id).status, 'meeting');
  seal(h, 'ana', s.meeting, 'support');
  seal(h, 'ben', s.meeting, 'object', [{ text: 'No test shows ads bring paying users.', importance: 'major' }]);
  seal(h, 'cas', s.meeting, 'object');
  for (const a of ['ana', 'ben', 'cas']) h.meeting.reseal(a, s.meeting, {});

  assert.equal(h.spend.get(s.id).status, 'blocked');
  const why = h.meeting.check('spend', s.id).why;
  assert.equal(why, 'spend-1 is blocked: 2 of the 2 other agents object in round-1. Redo it with their findings in mind, or the owner overrules them (harness overrule round-1).');
  assert.deepEqual(h.status('ana').yourBlockedWork, [{ meeting: 'round-1', work: 'spend spend-1' }]);
  assert.equal(h.status(OWNER).blockedWork[0].work, 'spend spend-1');
  assert.match(h.meeting.view('ana', s.meeting).next, /stops here\. Redo it with their findings in mind, or wait for the owner/);

  const finding = h.meeting.view('ana', s.meeting).findings[0].id;
  h.meeting.answer('ana', s.meeting, { answers: [{ finding, action: 'kept', note: 'Ads are how people find us.' }] });
  assert.equal(h.meeting.get(s.meeting).review.status, 'blocked', 'answers don’t clear blocked work');
  assert.throws(() => h.meeting.overrule('ana', s.meeting, 'Please.'), /Only the owner can overrule/);

  const v = h.meeting.overrule(OWNER, s.meeting, 'A small trial is worth it.');
  assert.equal(v.review.status, 'overruled');
  assert.equal(v.review.note, 'A small trial is worth it.');
  assert.equal(v.state, 'closed');
  const granted = h.spend.get(s.id);
  assert.equal(granted.status, 'granted', 'the overrule is the owner’s decision: no second approval');
  assert.deepEqual(h.status(OWNER).blockedWork, []);
});

test('one objection of two doesn’t block; a disputed task can be finished again', () => {
  const { h } = workspace();
  const t = h.tasks.create('ana', { pve: 'business', title: 'Refund check script', serves: ['business:R1'] });
  const done = h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'pass', evidence: 'Refunds 3% over 4 weeks.' }] });
  assert.equal(done.status, 'reviewing');
  assert.throws(() => h.tasks.complete('ana', t.id, { checks: [] }), /is in its meeting/);
  let v = meet(h, 'task', t.id, { stances: { ana: 'support', ben: 'object', cas: 'object' } });
  assert.equal(v.review.status, 'blocked');
  assert.equal(h.tasks.get(t.id).status, 'disputed');

  const again = h.tasks.complete('ana', t.id, { checks: [{ ref: 'business:R1', result: 'pass', evidence: 'Refunds 3% over 6 weeks, from the payments source.' }] });
  assert.equal(again.status, 'reviewing', 'finishing it again starts a new meeting');
  assert.equal(again.meeting, 'round-2');
  assert.equal(h.meeting.get('round-1').state, 'void');
  v = meet(h, 'task', t.id, { stances: { ana: 'support', ben: 'object', cas: 'support' } });
  assert.deepEqual(v.review.opinions, { support: 1, change: 0, object: 1 });
  assert.equal(v.review.status, 'cleared', 'one of two against isn’t most');
  assert.equal(h.tasks.get(t.id).status, 'verified');
});

test('the author can withdraw work that hasn’t cleared; nobody else but the owner can', () => {
  const { h } = workspace();
  const p = h.pve.propose('ana', { pve: 'business', change: { op: 'update', section: 'requirements', id: 'R3', item: { text: 'Prices are shown before checkout.' } }, reason: 'Clearer.' });
  assert.equal(p.status, 'meeting');
  assert.throws(() => h.meeting.withdraw('ben', p.meeting, 'Not mine.'), /Only the author of change-1 \(ana\) or the owner can withdraw it/);
  const w = h.meeting.withdraw('ana', p.meeting, 'Wrong item.');
  assert.equal(w.state, 'void');
  assert.equal(h.pve.proposal(p.id).status, 'withdrawn');
  assert.match(h.meeting.check('proposal', p.id).why, /^change-1's meeting \(round-1\) was cancelled: Wrong item\.$/);

  const e = designTest(h, 'ana');
  meet(h, 'experiment', e.id);
  const m = h.meeting.about('experiment', e.id);
  assert.throws(() => h.meeting.withdraw('ana', m.id), /has already cleared/);
  h.meeting.void(OWNER, m.id, 'The owner cancels the forecast.');
  assert.equal(h.meeting.check('experiment', e.id).ok, true, 'cleared work stays cleared when its forecast is cancelled');
});

test('a suspended agent doesn’t hold a meeting up', () => {
  const { h } = workspace();
  const p = h.pve.propose('ana', { pve: 'business', change: { op: 'update', section: 'requirements', id: 'R3', item: { text: 'Prices are shown before checkout.' } }, reason: 'Clearer.' });
  seal(h, 'ana', p.meeting, 'support');
  seal(h, 'ben', p.meeting, 'support');
  h.setAgent(OWNER, 'cas', { status: 'suspended' });
  assert.equal(h.meeting.get(p.meeting).state, 'round2', 'round 1 is revealed without cas');
  h.meeting.reseal('ana', p.meeting, {});
  h.meeting.reseal('ben', p.meeting, {});
  const r = h.meeting.get(p.meeting);
  assert.equal(r.review.status, 'cleared');
  assert.equal(r.review.reviewers, 1);
  assert.equal(h.pve.proposal(p.id).status, 'pending', 'cleared, then the usual rule: the business PvE waits for the owner');
});

test('a follow-up that can’t go on any more marks the work failed and keeps the meeting', () => {
  const { h } = workspace();
  const p = h.pve.propose('ana', { pve: 'business', change: { op: 'update', section: 'requirements', id: 'R3', item: { text: 'Prices are shown before checkout.' } }, reason: 'Clearer.' });
  meet(h, 'proposal', p.id, { stances: { ana: 'support', ben: 'object', cas: 'object' } });
  assert.equal(h.pve.proposal(p.id).status, 'blocked');
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'remove', section: 'requirements', id: 'R3' }, reason: 'Covered by R1.' });
  const v = h.meeting.overrule(OWNER, p.meeting, 'Go ahead.');
  assert.equal(v.review.status, 'overruled', 'the overrule stands');
  const failed = h.pve.proposal(p.id);
  assert.equal(failed.status, 'failed');
  assert.match(failed.note, /R3/);
  assert.ok(h.store.events({ limit: 5 }).some(e => e.type === 'meeting.followup_failed' && e.subject === p.meeting));
  assert.equal(h.pve.get('business').requirements.some(r => r.id === 'R3'), false, 'nothing half-applied');
});

test('revising a design while answering its findings keeps the meeting; after that, a revision needs a new one', () => {
  const { h } = workspace();
  const e = designTest(h, 'ana');
  const round = h.meeting.about('experiment', e.id).id;
  assert.throws(() => h.experiments.revise('ana', e.id, { hypothesis: 'Changed early.' }), /is still sealing/);
  meet(h, 'experiment', e.id, { findings: { ben: [{ text: 'Say how long the guided week takes.', importance: 'minor' }] }, answer: null });
  const f = h.meeting.view('ana', round).findings[0].id;
  h.experiments.revise('ana', e.id, { hypothesis: 'A five-minute guided first week gets more trial users to pay.' });
  assert.equal(h.meeting.about('experiment', e.id).id, round, 'the same meeting');
  h.meeting.answer('ana', round, { answers: [{ finding: f, action: 'changed', note: 'The hypothesis says five minutes.' }] });
  assert.equal(h.meeting.get(round).review.revision, 2);
  assert.equal(h.meeting.check('experiment', e.id).ok, true);

  h.experiments.revise('ana', e.id, { hypothesis: 'A ten-minute guided first week gets more trial users to pay.' });
  const fresh = h.meeting.about('experiment', e.id);
  assert.notEqual(fresh.id, round);
  assert.equal(h.meeting.get(round).state, 'void');
  assert.equal(h.experiments.get(e.id).status, 'draft', 'a revision replaces the meeting, it doesn’t withdraw the work');
  const launch = h.experiments.launch('ana', e.id);
  assert.equal(launch.blocked[0], `exp-1 waits for its meeting (${fresh.id}): round 1, waiting for ana, ben and cas to seal.`);
});

test('the owner’s own work needs no meeting', () => {
  const { h } = workspace();
  const a = h.understand.save(OWNER, analysis());
  assert.equal(a.meeting, undefined);
  const e = designTest(h, OWNER, { analysis: a.id });
  assert.equal(h.experiments.view(OWNER, e.id).meeting, undefined);
  assert.equal(h.experiments.launch(OWNER, e.id).launched, true);
  const p = h.pve.propose(OWNER, { pve: 'business', change: { op: 'update', section: 'requirements', id: 'R3', item: { text: 'Prices are shown before checkout.' } } });
  assert.equal(p.note, 'Applied.');
  const t = h.tasks.create(OWNER, { pve: 'business', title: 'Check refunds', serves: ['business:R1'] });
  assert.equal(h.tasks.complete(OWNER, t.id, { checks: [{ ref: 'business:R1', result: 'pass', evidence: 'Looked myself.' }] }).status, 'verified');
  assert.equal(h.store.all('round').length, 0);
});
