/* Small things run side by side with real people, and what these people do decides: the best one goes twice, because a good
   week can be luck. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER, SYSTEM } from '../src/harness.js';
import { BEACH } from '../src/beachhead.js';
import { clearly, holds, howTo, standout } from '../src/tries.js';
import { workspace, testSpec, version, makes, meet, sheet, feed, designTest } from './helpers.js';
import { canLose, small } from './stakes.js';

const row = (id, shown, did, more = {}) => ({ id, shown, did, cost: 0, in: 0, hours: 0, ...more });
const TEAM3 = ['ana', 'ben', 'cas'];

const TITLES = ['The whole week', 'Only the list', 'One dinner tonight'];
/** A business with a total to lose, at the offer, and up to three offers with real people now. week, list and tonight are
    their letters: with the same stakes chance orders them. inUse: there is an offer already, and it is time for a new one. */
function offers(stakes = [{}, {}, {}], { total = 200, hours, inUse = false } = {}) {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  if (inUse) {
    h.workflow.set(OWNER, 'offer', { repeat: 'round' });
    h.approvals.decide(OWNER, makes(h, 'offer', { title: 'What we had' }).approval, 'approve');
    h.approvals.decide(OWNER, makes(h, 'pages').approval, 'approve');
    h.experiments.launch(OWNER, designTest(h).id, {});
    h.experiments.abort(OWNER, 'exp-1', 'Enough.');
  }
  canLose(h, total, hours);
  const drafts = Object.fromEntries(TITLES.slice(0, stakes.length).map((title, i) => [TEAM3[i], version(h, 'offer', { title, stakes: small(stakes[i]) })]));
  const v = meet(h, 'make', 'offer', { drafts }), [week, list, tonight] = TITLES.map(title => (h.tries.get('try-1').versions.find(x => x.draft.title === title) || {}).id);
  return { h, clock, v, id: v.id, week, list, tonight };
}
const learn = (h, id, said = []) => { for (const [i, a] of TEAM3.entries()) h.meeting.talk(a, id, { remarks: i ? [] : said }); };

test('better than what works already means at least three people, and half as many again or enough people to be sure', () => {
  assert.equal(clearly(row('A', 100, 6), row('now', 100, 4)), true);
  assert.equal(clearly(row('A', 100, 5), row('now', 100, 4)), false, 'a hair better can be anything');
  assert.equal(clearly(row('A', 20, 2), row('now', 20, 0)), false, 'two people say too little');
  assert.equal(clearly(row('A', 20, 3), row('now', 20, 0)), true);
  assert.equal(clearly(row('A', 10000, 480), row('now', 10000, 400)), true, 'with many people less than that is sure as well');
  assert.equal(clearly(row('A', 100, 9, { in: 90, cost: 80 }), row('now', 100, 5, { in: 50 })), false, 'once money came in, what is left of it counts');
});

test('which one stands out after the first time: next to what is in use, next to nothing, and with money', () => {
  assert.deepEqual(standout([row('A', 30, 3), row('B', 30, 9)], row('now', 30, 4)), { best: 'B' });
  assert.deepEqual(standout([row('A', 30, 3), row('B', 30, 5)], row('now', 30, 4)), { best: null, why: 'close' });
  assert.deepEqual(standout([row('A', 30, 0), row('B', 30, 2)], row('now', 30, 0)), { best: null, why: 'few' });
  assert.deepEqual(standout([row('A', 30, 0)], row('now', 30, 0)), { best: null, why: 'nobody' });
  assert.deepEqual(standout([row('A', 30, 1), row('B', 30, 4), row('C', 30, 0)]), { best: 'B', next: 'A' }, 'with nothing in use yet the two best go again');
  assert.deepEqual(standout([row('A', 40, 8, { in: 8 }), row('B', 40, 3, { in: 60, cost: 10 })]), { best: 'B', next: 'A' }, 'three who pay well beat eight who hardly pay');
  assert.deepEqual(standout([row('A', 40, 3, { in: 5, cost: 20 })]), { best: null, why: 'loss' });
});

test('the second time it only has to do better again, with other people', () => {
  assert.deepEqual(holds(row('A', 50, 4), row('A', 100, 12), row('now', 50, 3), row('now', 100, 6)), { held: true });
  assert.deepEqual(holds(row('A', 50, 3), row('A', 100, 11), row('now', 50, 3), row('now', 100, 6)), { held: false, why: 'luck' });
  assert.deepEqual(holds(row('A', 50, 0), row('A', 100, 8)), { held: false, why: 'luck' }, 'with nothing in use: somebody has to do it again');
  assert.deepEqual(holds(row('A', 10, 1), row('A', 20, 2)), { held: false, why: 'few' });
  assert.deepEqual(holds(row('A', 50, 2), row('A', 100, 9), row('B', 50, 12), row('B', 100, 14), false), { held: true, other: true }, 'over both times the other one was better');
  assert.deepEqual(holds(row('A', 50, 3, { cost: 60, in: 20 }), row('A', 100, 9, { cost: 90, in: 60 })), { held: false, why: 'loss' });
  assert.deepEqual(holds(row('A', 30, 1), row('A', 54, 10), row('B', 30, 3), row('B', 55, 5), false), { held: true, sum: true }, 'not better this time, but ahead over both times');
  assert.deepEqual(holds(row('A', 30, 0), row('A', 54, 9), row('B', 30, 3), row('B', 55, 5), false), { held: true, other: true }, 'nobody did it again for the one that was ahead');
  assert.deepEqual(holds(row('A', 30, 0), row('A', 54, 9), row('B', 30, 1), row('B', 55, 2), false), { held: false, why: 'luck' }, 'and two people for the other one say too little');
});

test('with nothing in use yet both times together decide, and the words say how it was won', () => {
  const twice = (first, second) => {
    const { h } = offers([{}, {}]), go = (rows, t = h.tries.get('try-1')) => h.tries.fill(OWNER, 'try-1', Object.fromEntries(t.go.ids.map(id => [id, rows[h.tries.title(t, id)]])), { done: true });
    go(first);
    const t = go(second);
    return [t.end.how, t.end.best && h.tries.title(t, t.end.best), h.tries.says(t)];
  };
  const [a, b] = TITLES, did = (x, y) => ({ [a]: { shown: x[1], did: x[0] }, [b]: { shown: y[1], did: y[0] } });
  assert.deepEqual(twice(did([9, 24], [2, 25]), did([11, 30], [3, 30])), ['held', a, `“${a}” did it again with other people: 20 of 54 people said yes. The team works from it now.`]);
  assert.deepEqual(twice(did([9, 24], [2, 25]), did([1, 30], [3, 30])), ['held', a, `“${a}” did best over both times together: 10 of 54 people said yes. The team works from it now.`]);
  assert.deepEqual(twice(did([4, 24], [3, 25]), did([1, 30], [6, 30])), ['held', b, `“${b}” did best over both times together: 9 of 55 people said yes. The team works from it now.`]);
  assert.deepEqual(twice(did([9, 24], [2, 25]), did([0, 30], [3, 30])), ['held', b, `“${b}” did it both times, and the one that was ahead didn’t: 5 of 55 people said yes. The team works from it now.`]);
  assert.deepEqual(twice(did([9, 24], [0, 25]), did([0, 30], [3, 30])).slice(0, 2), ['luck', null], 'only the one that somebody did goes once more');
});

test('from three versions to one that works, without another yes from the owner, and what it taught', () => {
  const { h, clock, id } = offers([{}, { money: 5 }, { money: 10 }]);
  assert.deepEqual(h.tries.room(), { total: 200, ref: 'business:C3', most: 20, lost: 0, open: 15, left: 185, hours: 8 });
  assert.throws(() => h.tries.fill('ana', 'try-1', { A: { shown: 3, did: 1 } }), /Only the owner says what people did/);
  assert.throws(() => h.tries.fill(OWNER, 'try-1', { A: { shown: 3, did: 4 } }), /More people did it than saw it, for version A: 4 of 3/);
  assert.throws(() => h.tries.fill(OWNER, 'try-1', { D: { shown: 3 } }), /Version D isn’t with people now\. These are: A, B, C/);
  h.tries.fill(OWNER, 'try-1', { A: { shown: 12, did: 2, saw: 'Two asked whether it works for one person.' }, B: { shown: 11, did: 4, cost: 4 } });
  assert.throws(() => h.tries.fill(OWNER, 'try-1', {}, { done: true }), /Nobody saw version C yet\. Fill it in, or leave it out\./);
  let t = h.tries.fill(OWNER, 'try-1', { C: { shown: 12, did: 0, cost: 9 } }, { done: true });
  assert.deepEqual([t.state, t.go.n, t.go.again, t.go.ids], ['open', 2, 'B', ['B', 'A']], 'the best one again, next to the one after it');
  assert.equal(h.tries.says(t), '“Only the list” did best: 4 of 11 people said yes, nothing came in and it cost €4. That can be luck, so it goes once more, with other people.');
  assert.equal(h.made.inUse().find(m => m.step === 'offer'), undefined, 'nothing is used on one good week');
  clock.advance(5);
  t = h.tries.fill(OWNER, 'try-1', { A: { shown: 10, did: 1 }, B: { shown: 14, did: 5, cost: 5 } }, { done: true });
  assert.deepEqual([t.state, t.end.how, t.end.best, t.end.by], ['done', 'held', 'B', 'system']);
  const m = h.made.get(t.end.made);
  assert.deepEqual([m.title, m.status, m.by, m.tried], ['Only the list', 'in_use', 'team', { try: 'try-1', version: 'B', shown: 25, did: 9, cost: 9, in: 0, hours: 0 }]);
  assert.equal(h.approvals.list().length, 0, 'the owner said yes beforehand, to what can be lost');
  assert.deepEqual(h.tries.room().lost, 18);
  assert.equal(h.tries.room().left, 182);
  const v = h.meeting.view('ana', id);
  assert.deepEqual([v.state, v.decision.why], ['learn', '“Only the list” did it again with other people: 9 of 25 people said yes, nothing came in and it cost €9. The team works from it now.']);
  assert.match(v.next, /what it taught you/);
  assert.equal(h.workflow.next('ana').step, 'pages', 'the next step doesn’t wait for the talk');
  learn(h, id, ['People buy what saves them a trip, not a plan.']);
  assert.equal(h.meeting.view('ana', id).state, 'closed');
  assert.deepEqual(h.tries.lessons({ step: 'offer' }), ['The offer (try-1): “Only the list”: 9 of 25 people said yes, nothing came in and it cost €9; “The whole week”: 3 of 22 people said yes; “One dinner tonight”: 0 of 12 people said yes, nothing came in and it cost €9. “Only the list” did it again with other people: 9 of 25 people said yes, nothing came in and it cost €9. The team works from it now. Nobody was looking for this: “Two asked whether it works for one person.” (The whole week). What it taught, by the team: People buy what saves them a trip, not a plan.']);
  assert.match(h.meeting.call(SYSTEM, 'make', 'pages').context, /When little can be lost with a version, real people see it next to those of the others/);
  assert.equal(h.meeting.toScore().length, 0, 'there was no forecast, so there is nothing to score');
});

test('what is in use now runs along, stays when nothing beats it, and what was learned goes into the next drafts', () => {
  const { h, id } = offers([{}, {}], { inUse: true });
  const now = h.made.inUse().find(m => m.step === 'offer');
  assert.deepEqual([h.tries.get('try-1').now.title, now.title], ['What we had', 'What we had']);
  h.tries.fill(OWNER, 'try-1', { A: { shown: 30, did: 6 }, B: { shown: 30, did: 5 } });
  assert.throws(() => h.tries.fill(OWNER, 'try-1', {}, { done: true }), /Nobody saw what is in use now yet/);
  const t = h.tries.fill(OWNER, 'try-1', { now: { shown: 30, did: 5 } }, { done: true });
  assert.deepEqual([t.state, t.end.how, t.end.best], ['done', 'none', null]);
  assert.equal(h.tries.says(t, { you: true }), 'None did clearly better than what you use now. What you use now stays.');
  assert.equal(h.made.inUse().find(m => m.step === 'offer').id, now.id);
  assert.deepEqual([h.meeting.view(OWNER, id).state, h.meeting.view(OWNER, id).decision.goes], ['learn', false]);
  learn(h, id, ['The words didn’t matter, the price did.']);
  assert.equal(h.workflow.next(OWNER).step, 'test', 'there is an offer that works, so the team goes on');
});

test('a hit that was luck: the ones that waited get their turn, and after them the team makes others', () => {
  const { h, id } = offers([{ money: 18 }, { money: 18 }, { money: 18 }], { total: 180 });
  let t = h.tries.get('try-1');
  assert.deepEqual([t.go.ids, h.tries.waiting(t)], [['A', 'B', 'C'], []]);
  h.tries.fill(OWNER, 'try-1', { A: { shown: 20, did: 4, cost: 18 }, B: { shown: 20, did: 0, cost: 18 }, C: { shown: 20, did: 0, cost: 18 } }, { done: true });
  t = h.tries.fill(OWNER, 'try-1', { A: { shown: 25, did: 0, cost: 18 } }, { done: true });
  assert.deepEqual([t.state, t.end.how], ['done', 'luck']);
  assert.equal(h.tries.says(t), 'The best one didn’t do it again with other people, so it was luck.');
  learn(h, id);
  const next = h.workflow.next('ana');
  assert.deepEqual([next.step, next.kind], ['offer', 'make']);
  assert.match(next.text, /Nothing came out of try-1: make others, with what it taught\./);
  assert.match(h.workflow.next(OWNER).text, /the team makes others, with what try-1 taught it/);
  const again = h.meeting.call(SYSTEM, 'make', 'offer');
  assert.match(again.context, /Nothing came out of try-1: make others, with what it taught\. What was tried in this step, newest first: The offer \(try-1\)/);
  assert.equal(h.tries.room().left, 108);
});

test('no more run at once than fit in what the owner can miss and in their week; the rest waits its turn', () => {
  const { h } = offers([{ hours: 3 }, { hours: 3 }, { hours: 3 }], { hours: 7 });
  let t = h.tries.get('try-1');
  assert.deepEqual([t.go.ids, h.tries.waiting(t)], [['A', 'B'], ['C']]);
  t = h.tries.fill(OWNER, 'try-1', { A: { shown: 9, did: 0 }, B: { shown: 9, did: 0 } }, { done: true });
  assert.deepEqual([t.state, t.go.n, t.go.ids], ['open', 2, ['C']]);
  t = h.tries.fill(OWNER, 'try-1', { C: { shown: 9, did: 0 } }, { done: true });
  assert.equal(h.tries.says(t), 'Nobody did what it asks.');
});

test('what came in makes room again: bolder with profit, more careful with a loss', () => {
  const { h, week, list } = offers([{ money: 20 }, { money: 20 }]);
  h.tries.fill(OWNER, 'try-1', { [week]: { shown: 40, did: 1, cost: 20, in: 0 }, [list]: { shown: 40, did: 5, cost: 20, in: 75 } }, { done: true });
  assert.deepEqual([h.tries.room().lost, h.tries.room().open], [0, 40]);
  const t = h.tries.fill(OWNER, 'try-1', { [week]: { shown: 40, did: 0, cost: 20 }, [list]: { shown: 40, did: 4, cost: 20, in: 60 } }, { done: true });
  assert.deepEqual([h.tries.title(t, t.end.best), h.tries.room().lost, h.tries.room().left], ['Only the list', 0, 200]);
});

test('what a version cost stays gone when the owner leaves it out, and the others go on', () => {
  const { h, week, list } = offers([{ money: 10 }, { money: 10 }]);
  h.tries.fill(OWNER, 'try-1', { [week]: { shown: 12, did: 1, cost: 8 } });
  assert.deepEqual([h.tries.room().lost, h.tries.room().open], [0, 20], 'while it runs the most it can cost counts');
  h.tries.leave(OWNER, 'try-1', week);
  assert.deepEqual([h.tries.room().lost, h.tries.room().open, h.tries.room().left], [8, 10, 182]);
  const t = h.tries.fill(OWNER, 'try-1', { [list]: { shown: 12, did: 0, cost: 10 } }, { done: true });
  assert.deepEqual([t.state, h.tries.room().lost, h.tries.room().open], ['done', 18, 0]);
  assert.equal(h.tries.rows(t).find(r => r.id === week).did.cost, 8, 'and what people did with it is kept');
});

test('the owner is above it: use one now, leave one out, stop them, or ask for others afterwards', () => {
  const a = offers();
  assert.throws(() => a.h.tries.use('ana', 'try-1', 'A'), /Only the owner/);
  const used = a.h.tries.use(OWNER, 'try-1', a.tonight);
  assert.deepEqual([used.end.how, a.h.made.get(used.end.made).title, a.h.made.get(used.end.made).by], ['owner', 'One dinner tonight', 'team']);
  assert.equal(a.h.tries.says(used, { you: true }), 'You chose “One dinner tonight” before people had decided.');
  assert.equal(a.h.meeting.view(OWNER, a.id).state, 'closed', 'nobody saw them, so there is nothing to learn from');

  const b = offers();
  b.h.tries.leave(OWNER, 'try-1', 'A');
  assert.deepEqual(b.h.tries.get('try-1').go.ids, ['B', 'C']);
  b.h.tries.leave(OWNER, 'try-1', 'B');
  assert.throws(() => b.h.tries.leave(OWNER, 'try-1', 'C'), /This is the last one\. Stop trying instead/);
  const stopped = b.h.tries.stop(OWNER, 'try-1', 'Shorter, and for one person');
  assert.equal(b.h.tries.says(stopped), 'The owner stopped it. Shorter, and for one person.');
  assert.match(b.h.workflow.next('ana').text, /The owner wants others than in try-1: Shorter, and for one person/);

  const c = offers();
  c.h.tries.stop(OWNER, 'try-1');
  assert.equal(c.h.workflow.next(OWNER).step, 'pages', 'without a note the team goes on without them');
  assert.equal(c.h.tries.canAsk(c.h.tries.get('try-1')), true, 'but they can still ask for others');
  assert.throws(() => c.h.tries.again(OWNER, 'try-1', ''), /Say what should be different/);
  c.h.tries.again(OWNER, 'try-1', 'With a price in it.');
  assert.equal(c.h.workflow.next(OWNER).step, 'offer');
  assert.equal(c.h.tries.canAsk(c.h.tries.get('try-1')), false);
  assert.match(c.h.meeting.call(SYSTEM, 'make', 'offer').context, /The owner wants others than in try-1: With a price in it\./);

  const d = offers();
  d.h.tries.stop(OWNER, 'try-1');
  d.clock.advance(1);
  d.h.made.save(OWNER, 'offer', version(d.h, 'offer', { title: 'My own' }));
  assert.equal(d.h.tries.canAsk(d.h.tries.get('try-1')), false, 'the owner made one since');
  assert.throws(() => d.h.tries.again(OWNER, 'try-1', 'With a price in it.'), /There is something newer than try-1\./);
});

test('a step that goes takes its tries along, and a new version by the owner ends them', () => {
  const a = offers();
  a.h.workflow.unplug(OWNER, 'offer');
  assert.deepEqual([a.h.tries.get('try-1').state, a.h.tries.says(a.h.tries.get('try-1'))], ['done', 'It stopped. The owner took this step out of the workflow.']);
  const b = offers();
  b.h.made.save(OWNER, 'offer', version(b.h, 'offer', { title: 'My own' }));
  assert.equal(b.h.tries.get('try-1').state, 'done');
  assert.equal(b.h.tries.canAsk(b.h.tries.get('try-1')), false);
  assert.equal(b.h.made.inUse().find(m => m.step === 'offer').title, 'My own');
});

test('ideas for the leverage map: what was agreed beforehand decides about each, and the biggest change wins', () => {
  const { h } = workspace();
  canLose(h, 0);
  h.workflow.use(OWNER, 'zero');
  const idea = title => version(h, 'leverage', { title, sheet: sheet({ minutes: 40 }), stakes: small() });
  const { id } = meet(h, 'make', 'leverage', { drafts: { ana: idea('In the order of the shop'), ben: idea('One pan for the week') } });
  const [shop, pan] = ['In the order of the shop', 'One pan for the week'].map(title => h.tries.get('try-1').versions.find(x => x.draft.title === title).id);
  h.tries.fill(OWNER, 'try-1', { [shop]: { before: 40, after: 38 }, [pan]: { before: 40, after: 25, minutes: 30, saw: 'The children helped.' } });
  const t = h.tries.fill(OWNER, 'try-1', {}, { done: true });
  assert.deepEqual([t.end.how, t.end.best], ['held', pan]);
  const m = h.made.get(t.end.made);
  assert.deepEqual([m.status, m.title, m.trial.held, m.trial.minutes], ['in_use', 'One pan for the week', true, 30]);
  assert.equal(h.made.idea().id, m.id, 'the team builds on it');
  assert.equal(h.meeting.view(OWNER, id).state, 'learn');
  assert.deepEqual(h.tries.room(), { total: 0, ref: 'business:C3', most: 0, lost: 0, open: 0, left: 0, hours: 8 });
});

test('small amounts go out at once, within the budget of the day, and what came in decides', () => {
  const { h, clock } = workspace();
  canLose(h);
  h.pve.applyAll(OWNER, 'business', [{ op: 'update', section: 'constraints', id: 'C1', item: { text: 'Advertising costs at most €15 a day.', metric: 'daily_spend <= 15' } }], 'Less');
  const v = h.meeting.call(SYSTEM, 'spend', '');
  for (const [a, amount, purpose] of [['ana', 5, 'A post in the local group'], ['ben', 8, 'Flyers at the school gate'], ['cas', 10, 'An ad for parents']]) h.meeting.draft(a, v.id, { amount, purpose, serves: ['business:P1'], stakes: small({ money: 0, undo: 'Stop paying for it.' }) });
  for (const a of TEAM3) h.meeting.danger(a, v.id, {});
  let t = h.tries.get('try-1');
  assert.deepEqual(t.versions.map(x => [x.id, x.draft.stakes.money, !!x.out]), [['A', 5, false], ['B', 8, false], ['C', 10, true]], 'the amount is the least that can be lost, whatever an agent says');
  assert.match(t.versions[2].no, /over the business budget of 15 EUR a day/);
  assert.deepEqual(h.store.all('spend').map(s => s.status), ['granted', 'granted', 'refused']);
  clock.advance(2);
  t = h.tries.fill(OWNER, 'try-1', { A: { in: 0 }, B: { in: 24, saw: 'Grandparents came too.' } }, { done: true });
  assert.equal(h.tries.says(t), '“Flyers at the school gate” earned back more than it cost: €24 came in and it cost €8.');
  assert.deepEqual([h.tries.room().lost, h.meeting.view(OWNER, v.id).state], [0, 'learn']);
  learn(h, v.id);
  assert.match(h.meeting.call(SYSTEM, 'spend', '').context, /What was tried before, newest first: Spending \(try-1\): “Flyers at the school gate”/);
});

test('money that was held back goes out once the owner lets it, within the budget of the day', () => {
  const { h } = workspace();
  canLose(h);
  const v = h.meeting.call(SYSTEM, 'spend', '');
  for (const [a, amount, purpose] of [['ana', 10, 'A note on the board'], ['ben', 60, 'A stall at the market'], ['cas', 90, 'A week of adverts']]) h.meeting.draft(a, v.id, { amount, purpose, serves: ['business:P1'], stakes: small({ undo: 'Stop paying for it.', smaller: 'A smaller one shows nothing.' }) });
  for (const a of TEAM3) h.meeting.danger(a, v.id, {});
  const held = purpose => h.tries.get('try-1').held.find(x => x.draft.purpose === purpose).id, amounts = () => h.store.all('spend').filter(s => s.status === 'granted').map(s => s.amount);
  assert.deepEqual([h.tries.get('try-1').versions.map(x => x.draft.purpose), h.tries.get('try-1').held.length, amounts()], [['A note on the board'], 2, [10]]);
  assert.throws(() => h.tries.letIn('ana', 'try-1', held('A stall at the market')), /Only the owner/);
  const stall = held('A stall at the market');
  h.tries.letIn(OWNER, 'try-1', stall);
  assert.deepEqual([amounts(), h.tries.get('try-1').go.ids.includes(stall), h.tries.room().open], [[10, 60], true, 70]);
  assert.throws(() => h.tries.letIn(OWNER, 'try-1', held('A week of adverts')), /over the business budget of 150 EUR a day/);
  assert.deepEqual([amounts(), h.tries.get('try-1').held.length], [[10, 60], 1], 'what doesn’t fit in the budget stays where it was');
  assert.throws(() => h.tries.leave(OWNER, 'try-1', stall), /try-1 is about money that was spent already: fill in what came in\. Nothing is 0\./);
  assert.throws(() => h.tries.fill(OWNER, 'try-1', { A: { in: 5 } }, { done: true }), /Nothing is filled in for version .+ yet\. Fill (it|them) in: when nothing came in, that is 0\./);
});

const offer = (title, name, copy, more = {}) => testSpec({ title, variants: [{ name: 'Current trial', copy: 'Start your free trial.' }, { name, copy }], stakes: small({ undo: 'Put the old page back.' }), ...more });
const VERSIONS = [offer('A guided week', 'Guided first week', 'Plan your first week in five minutes.'), offer('Only the list', 'List first', 'Your shopping list, in the order of your shop.'), offer('Tonight', 'Dinner tonight', 'Know what you eat tonight in one minute.')];

/** A quick test with three new versions of three agents next to what runs now, started by the owner's yes. */
function quick(specs = VERSIONS, total = 200) {
  const { h, clock } = workspace();
  canLose(h, total);
  h.workflow.use(OWNER, 'quick-tests');
  h.setPolicy(OWNER, { launchLevel: 0 });
  const v = meet(h, 'experiment', '', { drafts: Object.fromEntries(specs.map((s, i) => [TEAM3[i], s])) });
  const at = name => h.experiments.get('exp-1').variants.find(x => x.name === name).id;
  const rates = more => Object.fromEntries(h.experiments.get('exp-1').variants.map(x => [x.id, { paid: more[x.name] ?? 0.04 }]));
  return { h, clock, v, id: v.id, at, rates };
}

test('a test with little to lose holds the versions of several agents, for two weeks instead of until it is sure', () => {
  const { h, v } = quick(), e = h.experiments.get('exp-1');
  assert.deepEqual([v.state, v.decision.work.id, e.variants.length, e.status], ['trying', 'exp-1', 4, 'draft']);
  assert.deepEqual([e.design.days <= 14, e.design.maxDays, e.design.perVariant], [true, 14, 1050]);
  assert.equal(e.hypothesis, 'A guided first week gets more trial users to pay.', 'the same reason is said once');
  assert.equal(h.workflow.next('ana').kind, 'launch');
  h.experiments.launch('ana', 'exp-1', {});
  assert.equal(h.experiments.get('exp-1').status, 'running', 'a team that may start tests starts it');
  assert.deepEqual(h.experiments.view(OWNER, 'exp-1').sideBySide.versions, ['A', 'B', 'C', 'D']);
});

test('the best one goes once more, next to what ran before and nothing else, and wins when it does better again', () => {
  const { h, clock, id, at, rates } = quick();
  h.experiments.launch('ana', 'exp-1', {});
  const best = at('List first');
  feed(h, 'exp-1', rates({ 'List first': 0.1 }), { clock, days: 16, perDay: 80 });
  const e = h.experiments.get('exp-1'), s = h.experiments.view(OWNER, 'exp-1').sideBySide;
  assert.deepEqual([e.status, e.quick.go, e.quick.leads, s.versions], ['running', 2, best, ['A', best]]);
  assert.match(s.first, /\(List first\) did best\. That can be luck, so it goes once more with other people, next to what runs now\. paid\/trial: A 13 of 260/, 'as soon as its two weeks are over');
  assert.equal(h.meeting.view(OWNER, id).state, 'trying');
  clock.advance(1);
  feed(h, 'exp-1', rates({ 'List first': 0.07 }), { clock, days: 16, perDay: 80 });
  const done = h.experiments.get('exp-1');
  assert.deepEqual([done.status, done.result.winner, done.result.goes.length], ['concluded', best, 2]);
  assert.match(done.result.summary, /\(List first\) wins on paid\/trial: it did better twice, with different people\./);
  assert.equal(h.meeting.view('ana', id).state, 'learn');
  learn(h, id, ['A list is worth more than a plan.']);
  assert.match(h.meeting.call(SYSTEM, 'experiment', '').context, /What was tried before, newest first: Test \(exp-1\), .*What it taught, by the team: A list is worth more than a plan\./);
  assert.equal(h.meeting.toScore().length, 0);
});

test('numbers that come in all at once, after its two weeks: it goes once more, and nobody calls that ended', () => {
  const { h, clock, at } = quick();
  h.experiments.launch('ana', 'exp-1', {});
  const best = at('List first'), from = Date.parse(h.now()), day = n => new Date(from + n * 864e5).toISOString().slice(0, 10), ids = h.experiments.get('exp-1').variants.map(x => x.id);
  clock.advance(15);
  const counts = [];
  for (let n = 1; n < 15; n++) for (const id of ids) for (const [metric, value] of [['trial', 40], ['paid', id === best ? 6 : 2], ['refunds', 0], ['complaints', 0]]) counts.push({ at: day(n), metric, value, experiment: 'exp-1', version: id });
  const first = h.data.ingest(OWNER, 'analytics', counts).experiments[0];
  assert.deepEqual([first.status, first.waitingFor, first.note], ['running', ['payments'], 'Its days are over. The decision waits for up-to-date data from payments.']);
  const r = h.data.ingest(OWNER, 'payments', ids.map(id => ({ at: day(14), metric: 'payment', value: id === best ? 90 : 30, currency: 'EUR', unit: `one-${id}`, experiment: 'exp-1', version: id })));
  assert.deepEqual([r.experiments.length, r.experiments[0].status, r.experiments[0].again, r.expired], [1, 'running', best, undefined]);
  assert.deepEqual(r.experiments[0].progress.map(p => [p.version, p.units]), [['A', 0], [best, 0]]);
});

test('a test where nothing stands out, or only by luck, changes nothing', () => {
  const a = quick();
  a.h.experiments.launch('ana', 'exp-1', {});
  feed(a.h, 'exp-1', a.rates({ 'List first': 0.045 }), { clock: a.clock, days: 16, perDay: 80 });
  assert.deepEqual([a.h.experiments.get('exp-1').status, a.h.experiments.get('exp-1').result.winner], ['concluded', null]);
  assert.match(a.h.experiments.get('exp-1').result.summary, /clearly better/);
  const b = quick();
  b.h.experiments.launch('ana', 'exp-1', {});
  feed(b.h, 'exp-1', b.rates({ 'Dinner tonight': 0.1 }), { clock: b.clock, days: 16, perDay: 80 });
  b.clock.advance(1);
  feed(b.h, 'exp-1', b.rates({ 'Dinner tonight': 0.01 }), { clock: b.clock, days: 16, perDay: 80 });
  assert.equal(b.h.experiments.get('exp-1').result.winner, null);
  assert.match(b.h.experiments.get('exp-1').result.summary, /luck/);
});

test('versions that differ in price are high stakes, a version the rules forbid is refused, and a dear start waits for the owner', () => {
  const { h } = workspace();
  canLose(h);
  h.workflow.use(OWNER, 'quick-tests');
  h.setPolicy(OWNER, { launchLevel: 0 });
  const priced = offer('A price', 'Six euros', 'Dinner for the week.', { variants: [{ name: 'Current trial', price: 5, currency: 'EUR' }, { name: 'Six euros', price: 6, currency: 'EUR' }] });
  assert.throws(() => h.experiments.design('ana', priced), /The stakes of this draft are high/);
  h.experiments.design('ana', { ...priced, stakes: { ...priced.stakes, smaller: 'A price can only be tested as a price.' } });
  h.meeting.pass('ben', 'round-1');
  const v = h.meeting.pass('cas', 'round-1');
  assert.equal(v.state, 'danger');
  for (const a of TEAM3) h.meeting.danger(a, 'round-1', {});
  meet(h, 'experiment', '', { p: 70 });
  h.experiments.launch('ana', 'exp-1', {});
  assert.equal(h.experiments.get('exp-1').status, 'awaiting_approval', 'the owner decides, whatever the team’s level');
  assert.match(h.approvals.list({ status: 'pending' })[0].reasons.join(' '), /Too much can be lost with this for the team to decide it alone/);
});

test('the owner’s own test and a team without a total go on as before', () => {
  const { h, clock } = workspace();
  const e = designTest(h);
  assert.equal(h.experiments.get(e.id).quick, undefined);
  assert.equal(h.experiments.get(e.id).design.perVariant, 3156);
  h.experiments.launch(OWNER, e.id, {});
  feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.06 } }, { clock });
  const done = h.experiments.get(e.id);
  assert.deepEqual([done.status, done.result.winner, done.result.goes], ['concluded', 'B', undefined]);
});

test('the pit stop knows what trying cost and what was good enough to keep', () => {
  const { h, id, week, list } = offers([{ money: 5 }, { money: 5 }]);
  assert.equal(h.pitstop.facts().tries, undefined, 'nothing is over yet');
  h.tries.fill(OWNER, 'try-1', { [week]: { shown: 20, did: 5, cost: 5 }, [list]: { shown: 20, did: 1, cost: 5 } }, { done: true });
  h.tries.fill(OWNER, 'try-1', { [week]: { shown: 20, did: 4, cost: 5 }, [list]: { shown: 20, did: 1, cost: 5 } }, { done: true });
  learn(h, id);
  const f = h.pitstop.facts();
  assert.deepEqual(f.tries, { ended: 1, versions: 2, worked: ['The whole week'], total: 200, lost: 20, left: 180 });
  assert.ok(h.pitstop.lines(f).innovation.includes('2 versions went to real people, side by side. One was good enough to keep: “The whole week”. €20 is gone of the €200 that the owner can miss.'));
  assert.ok(h.pitstop.lines(f).innovation.some(l => /^business:C3 \(to_lose <= 200\): kept by the harness: €20\.00 is gone so far, and nothing that goes over it can start\.$/.test(l)), h.pitstop.lines(f).innovation.join('\n'));
});

test('in a small group it says how many can see each one, so that enough are left for the second time', () => {
  const advice = (size, many = 3) => {
    const { h } = workspace(), did = { asked: 10, yes: 4, paid: 1 };
    h.workflow.use(OWNER, 'beachhead-first');
    const { id } = h.made.use(OWNER, makes(h, BEACH).id);
    h.made.asked(OWNER, id, { 0: { ...did, size }, 1: { ...did, yes: 1 }, 2: { ...did, yes: 1 } });
    canLose(h);
    meet(h, 'make', 'offer', { drafts: Object.fromEntries(TITLES.slice(0, many).map((title, i) => [TEAM3[i], version(h, 'offer', { title, stakes: small() })])) });
    return howTo(h.tries.get('try-1'))[0];
  };
  assert.equal(advice(40), 'Show each one to other people, about as many for each. There are about 40 people in this group, so take 6 for each: then enough are left for the best ones to go once more.', 'ten of the 40 were asked before');
  assert.equal(advice(14), 'Show each one to other people, about as many for each. There are only about 14 people in this group, so leave some who haven’t seen any: the best ones go once more.');
  assert.equal(advice(1200), 'Show each one to other people, about as many for each. Ten people is a start.');
  assert.equal(advice(20, 1), 'Show it to a few people. There are about 20 people in this group, so take 5: then enough are left for it to go once more.');
  assert.equal(advice(40, 1), 'Show it to a few people. Ten is a start.');
});
