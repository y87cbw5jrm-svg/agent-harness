/* Meetings on the team's work, as in the Meeting app. Nobody owns a piece of work: every agent drafts its
   own in private; identical drafts merge; the drafts open together without names and the team votes; the
   draft with the most votes and one drawn at random go on the agenda; everyone estimates each, the
   estimates open together, the team talks and estimates again. The draft the team gives the better chance
   goes ahead, as the team's work. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER, SYSTEM } from '../src/harness.js';
import { workspace, analysis, testSpec, meet } from './helpers.js';

const priceFirst = testSpec({ title: 'Price on day one', variants: [{ name: 'Current trial' }, { name: 'Price shown', copy: 'Then €6 a month.' }] });

/** ana and ben draft the guided week (the same draft), cas the price test: the meeting is at the vote. */
function toVote(h) {
  h.experiments.design('ana', testSpec());
  h.experiments.design('ben', testSpec());
  const v = h.experiments.design('cas', priceFirst);
  return { id: v.id, guided: v.drafts.find(d => d.draftedBy === 2).id, price: v.drafts.find(d => !d.draftedBy).id };
}

test('every agent drafts in private; identical drafts merge; the drafts open together, without names', () => {
  const { h } = workspace();
  const v = h.experiments.design('ana', testSpec());
  assert.equal(v.id, 'round-1');
  assert.equal(v.question, 'Which test does the team run next?');
  assert.deepEqual(v.work, { kind: 'experiment', subject: '', what: 'test design' });
  assert.equal(v.yours.draft.text, 'Guided first week: "Guided first week" (“Plan your first week in five minutes.”) against "Current trial", on business:P1, 3156 per version, about 22 days');
  assert.equal(v.drafts, undefined, 'nobody sees a draft before everyone has drafted or passed');
  h.experiments.design('ben', { ...testSpec(), title: '  guided FIRST week ' });
  assert.throws(() => h.experiments.design('ben', priceFirst), /already sealed your draft/);
  assert.deepEqual(h.meeting.view(OWNER, v.id).progress, { drafted: 2, passed: 0, voted: 0, round1: 0, talked: 0, round2: 0 });
  assert.equal(h.meeting.view(OWNER, v.id).drafts, undefined, 'not even the owner');
  assert.throws(() => h.meeting.vote('ana', v.id, { votes: ['x'] }), /Voting starts once everyone has sealed a draft or passed/);
  const opened = h.experiments.design('cas', priceFirst);
  assert.equal(opened.state, 'vote');
  assert.equal(opened.drafts.length, 2, 'the same draft in other spacing and case merged');
  const merged = opened.drafts.find(d => d.draftedBy === 2);
  assert.ok(merged);
  assert.ok(!JSON.stringify(opened.drafts).match(/"(ana|ben|cas)"|by":/), 'no names');
  assert.equal(h.meeting.view('ben', v.id).drafts.find(d => d.yours).id, merged.id, 'each sees which is its own');
  assert.notEqual(opened.drafts.find(d => d.yours).id, merged.id);
  assert.equal(h.store.all('experiment').length, 0, 'nothing is made before the team decides');
});

test('the vote: three each, sealed until everyone has voted; the most votes and one drawn at random go on the agenda', () => {
  const { h } = workspace();
  const { id, guided, price } = toVote(h);
  assert.throws(() => h.meeting.vote('ana', id, { votes: { [guided]: 4 } }), /You have 3 votes/);
  assert.throws(() => h.meeting.vote('ana', id, { votes: {} }), /You have 3 votes/);
  assert.throws(() => h.meeting.vote('ana', id, { votes: { 'draft-00000000': 1 } }), /isn't a draft in round-1/);
  assert.throws(() => h.meeting.vote('ana', id, { votes: { [guided]: 1.5 } }), /whole number/);
  h.meeting.vote('ana', id, { votes: { [guided]: 3 } });
  h.meeting.vote('ben', id, { votes: [guided, guided, price] });
  assert.throws(() => h.meeting.vote('ben', id, { votes: [price] }), /already voted/);
  const before = h.meeting.view('cas', id);
  assert.ok(before.drafts.every(d => d.votes === undefined), 'the counts stay hidden until everyone has voted');
  assert.deepEqual(before.waitingOn, ['cas']);
  const after = h.meeting.vote('cas', id, { votes: { [price]: 3 } });
  assert.equal(after.state, 'round1');
  assert.deepEqual(Object.fromEntries(after.drafts.map(d => [d.id, d.votes])), { [guided]: 5, [price]: 4 });
  assert.deepEqual(after.agenda.map(i => [i.id, i.how, i.votes]), [[guided, 'votes', 5], [price, 'draw', 4]]);
  assert.equal(after.agenda[1].drawnFrom, 1);
  assert.equal(after.agenda[0].forecast, 'The chance that version B (Guided first week) beats the control');
  assert.equal(after.agenda[1].forecast, 'The chance that version B (Price shown) beats the control');
});

test('a tie for the most votes is drawn by lot, and one more draft is drawn from the rest', () => {
  const { h } = workspace();
  const specs = { ana: testSpec(), ben: priceFirst, cas: testSpec({ title: 'Recipes first' }) };
  for (const [a, s] of Object.entries(specs)) h.experiments.design(a, s);
  for (const a of Object.keys(specs)) {
    const own = h.meeting.view(a, 'round-1').drafts.find(d => d.yours).id;
    h.meeting.vote(a, 'round-1', { votes: { [own]: 3 } });
  }
  const v = h.meeting.view(OWNER, 'round-1');
  assert.deepEqual(v.agenda.map(i => i.how), ['votes', 'draw']);
  assert.equal(v.agenda[0].tie, 3);
  assert.equal(v.agenda[1].drawnFrom, 2);
  assert.notEqual(v.agenda[0].id, v.agenda[1].id);
});

test('each estimates every draft on the agenda; after the talk round 2 decides, and the pick becomes the team’s work', () => {
  const { h } = workspace();
  const { id, guided, price } = toVote(h);
  for (const a of ['ana', 'ben', 'cas']) h.meeting.vote(a, id, { votes: { [guided]: 3 } });
  assert.throws(() => h.meeting.estimate('ana', id, { probability: 40, reason: 'x' }), /Give one estimate for each draft on the agenda/);
  assert.throws(() => h.meeting.estimate('ana', id, { estimates: [{ item: guided, probability: 40, reason: 'x' }] }), new RegExp(`${price} still needs one`));
  const est = (a, g, p, reason = 'Weighed it.') => h.meeting.estimate(a, id, { estimates: [{ item: guided, probability: g, reason }, { item: price, probability: p, reason }] });
  est('ana', 30, 20);
  est('ben', 35, 15);
  const revealed = est('cas', 20, 45, 'People who see the price early stay.');
  assert.equal(revealed.state, 'talk');
  assert.deepEqual(revealed.round1.map(x => [x.item, x.spread.median]), [[guided, 30], [price, 20]]);
  assert.equal(revealed.round1[1].minority.probability, 45);
  h.meeting.talk('cas', id, { remarks: [{ text: 'The price test also protects refunds.', about: price, ref: 'business:R1' }] });
  h.meeting.talk('ana', id, { remarks: [] });
  h.meeting.talk('ben', id, { remarks: [] });
  const remark = h.meeting.view('ana', id).remarks[0].id;
  h.meeting.reestimate('ana', id, { estimates: [{ item: guided, probability: 25 }, { item: price, probability: 35 }], moved: remark });
  h.meeting.reestimate('ben', id, { estimates: [{ item: guided, probability: 30 }, { item: price, probability: 30 }], moved: remark });
  const done = h.meeting.reestimate('cas', id, { estimates: [{ item: guided, probability: 20 }, { item: price, probability: 45 }] });
  assert.equal(done.state, 'answered');
  assert.deepEqual(done.answer, { [guided]: { round1: 30, round2: 25, n: 3 }, [price]: { round1: 20, round2: 35, n: 3 } });
  assert.equal(done.decision.item, price, 'after talking, the team gives the drawn draft the better chance');
  assert.equal(done.decision.goes, true);
  assert.equal(done.decision.why, 'It was drawn at random, and after talking the team gives it 35% against 25% for the draft with the most votes.');
  const exp = h.experiments.get(done.decision.work.id);
  assert.equal(exp.title, 'Price on day one');
  assert.equal(exp.createdBy, 'team');
  assert.deepEqual(done.link, { experiment: exp.id, resolvesWhen: 'winner:B' }, 'the forecast on the pick is scored by its test');
  assert.deepEqual(done.movedMost, [{ id: remark, n: 2 }]);
  assert.deepEqual(h.experiments.view(OWNER, exp.id).meeting, { id, why: done.decision.why });
});

test('on a tie in round 2 the draft with the most votes goes ahead; below the floor nothing does', () => {
  const { h } = workspace();
  const flyers = { amount: 5, purpose: 'Flyers', serves: ['business:P2'] };
  const ads = { amount: 8, purpose: 'Search ads', serves: ['business:P2'] };
  const tie = meet(h, 'spend', '', { drafts: { ana: flyers, ben: ads }, pick: 'ana', p: 60 });
  assert.equal(tie.decision.item, tie.agenda[0].id);
  assert.equal(tie.decision.why, 'It had the most votes, and the team gives it 60% against 60% for the draft drawn at random.');
  assert.equal(h.spend.get(tie.decision.work.id).purpose, 'Flyers');
  const low = meet(h, 'spend', '', { drafts: { cas: ads }, p: 45 });
  assert.equal(low.agenda[0].how, 'only', 'one draft needs no vote');
  assert.equal(low.state, 'closed');
  assert.deepEqual(low.decision, { item: low.agenda[0].id, goes: false, chance: 45, why: 'The team gives it 45%, below the 50% it needs to go ahead.' });
  assert.equal(h.spend.list().length, 1);
});

test('everyone passing cancels the meeting; the owner can stop waiting or cancel, and only the owner', () => {
  const { h } = workspace();
  const r = h.meeting.call(SYSTEM, 'analysis', '');
  assert.equal(r.state, 'draft');
  assert.equal(h.meeting.call('ben', 'analysis', '').id, r.id, 'one meeting at a time on a decision');
  for (const a of ['ana', 'ben', 'cas']) h.meeting.pass(a, r.id);
  const gone = h.meeting.view(OWNER, r.id);
  assert.equal(gone.state, 'void');
  assert.equal(gone.note, 'Nobody drafted anything, so there was nothing to decide.');

  const next = h.understand.save('ana', analysis());
  assert.equal(next.id, 'round-2');
  assert.throws(() => h.meeting.close('ana', next.id), /Only the owner/);
  const closed = h.meeting.close(OWNER, next.id);
  assert.equal(closed.state, 'round1', 'without ben and cas: one draft, so no vote');
  assert.deepEqual(closed.waitingOn, ['ana', 'ben', 'cas'], 'everyone estimates, drafted or not');
  assert.throws(() => h.meeting.void('ana', next.id, 'x'), /Only the owner/);
  assert.equal(h.meeting.void(OWNER, next.id, 'Not now.').state, 'void');
  assert.equal(h.store.all('analysis').length, 0, 'nothing was made');
  assert.throws(() => h.meeting.estimate('ana', next.id, { probability: 50, reason: 'x' }), /Round 1 is over/);
});

test('work that can’t go ahead any more when the team decides closes the meeting, marked failed', () => {
  const { h } = workspace();
  const e = h.experiments.design(OWNER, testSpec());
  h.experiments.revise('ana', e.id, { hypothesis: 'A guided week gets more people to make a first plan.' });
  h.experiments.abort(OWNER, e.id, 'Not this quarter.');
  const v = meet(h, 'revision', e.id, { p: 60 });
  assert.equal(v.state, 'closed');
  assert.equal(v.decision.failed, true);
  assert.equal(v.decision.why, 'It couldn’t go ahead: Only a test that hasn\'t launched can be rewritten; exp-1 is stopped.');
  assert.equal(h.experiments.get(e.id).revision, 1);
});

test('each agent is told what to do next, and the owner who the meeting waits for', () => {
  const { h } = workspace();
  h.understand.save('ana', analysis());
  assert.deepEqual(h.meeting.list('ben').map(m => [m.id, m.stage, m.waitingForYou, m.waitingOn]), [['round-1', 'Draft', 'Draft', ['ben', 'cas']]]);
  assert.match(h.meeting.view('ben', 'round-1').next, /^Seal your own draft of the analysis with meeting_draft, or pass\./);
  assert.equal(h.meeting.view('ana', 'round-1').next, undefined, 'ana has done its part');
  assert.equal(h.meeting.view(OWNER, 'round-1').next, 'Waiting for ben and cas at Draft. To go on without them: harness close round-1');
  h.understand.save('ben', analysis({ conclusion: 'Test the price first.' }));
  h.meeting.pass('cas', 'round-1');
  assert.match(h.meeting.view('cas', 'round-1').next, /^Vote with meeting_vote: 3 votes over the drafts/);
});

test('meetings from before keep how they ended, and wait for nobody', () => {
  const { h } = workspace();
  h.store.next('round');
  h.store.next('round');
  h.store.insert('round', 'round-1', { id: 'round-1', question: 'Old?', state: 'round1', invited: ['ana'], openedAt: h.now() }, h.now());
  h.store.insert('round', 'round-2', { id: 'round-2', question: 'Older?', state: 'resolved', outcome: 1, invited: ['ana'], openedAt: h.now(), resolvedAt: h.now(), groupScore: { round1: 0.1, round2: 0.05 } }, h.now());
  const [open, done] = h.meeting.all();
  assert.equal(open.legacy, true);
  assert.equal(open.state, 'void');
  assert.equal(open.note, 'An earlier kind of meeting, closed when meetings changed.');
  assert.equal(done.state, 'resolved');
  assert.equal(h.meeting.view(OWNER, 'round-1').legacy, true);
  assert.deepEqual(h.meeting.list('ana').map(m => m.waitingForYou), [null, null]);
  assert.throws(() => h.meeting.estimate('ana', 'round-1', { probability: 50, reason: 'x' }), /Round 1 is over/);
  assert.equal(h.meeting.teamRecord().resolved, 1, 'what was scored still counts');
  assert.equal(h.meeting.open(OWNER, { question: 'New?' }).id, 'round-3');
});
