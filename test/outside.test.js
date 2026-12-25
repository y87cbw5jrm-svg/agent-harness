import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analysis, meet, testSpec, workspace } from './helpers.js';
import { OWNER, HOW } from '../src/harness.js';
import { SYSTEM } from '../src/util.js';
import { MAX_INSTRUCTIONS, webAddress } from '../src/outside.js';

const HAND = { how: 'hand', app: 'ChatGPT' };
const REMOTE = { how: 'remote' };
const events = (h, type) => h.store.events({ limit: 1000 }).filter(e => e.type === type).reverse();
const setBudget = (h, amount) => h.pve.propose(OWNER, {
  pve: 'business', reason: 'The owner sets the budget.',
  change: { op: 'update', section: 'constraints', id: 'C1', item: { text: `Advertising costs at most €${amount} a day.`, metric: `daily_spend <= ${amount}` } },
});
/** Brings the open meeting on the next test to its vote: everyone given drafts one of their own. */
const toVote = (h, who) => {
  const id = h.meeting.call(SYSTEM, 'experiment').id;
  who.forEach((a, i) => h.meeting.draft(a, id, testSpec({ title: `Idea ${i + 1}`, variants: [{ name: 'Now' }, { name: `Version ${i + 1}` }] })));
  return id;
};

test('an outside agent takes a seat like any other, and the team stays the size of its budget', () => {
  const { h } = workspace();
  const max = h.addAgent(OWNER, 'max', { model: 'ChatGPT', name: 'Max', outside: { ...HAND, link: 'chatgpt.com/g/g-abc' }, first: true });
  assert.equal(max.status, 'active');
  assert.deepEqual(max.left, ['cas'], 'added first, it takes the seat of the agent added last');
  assert.deepEqual(max.outside, { how: 'hand', app: 'ChatGPT', link: 'https://chatgpt.com/g/g-abc' });
  assert.deepEqual([h.teamSeats().seats, h.teamSeats().active, h.teamSeats().waiting], [3, ['ana', 'ben', 'max'], ['cas']]);

  /* Taken off the team, its seat goes back to whoever waits; back on it, it sits first again. */
  assert.deepEqual(h.setAgent(OWNER, 'max', { status: 'suspended' }).joined, ['cas']);
  const back = h.setAgent(OWNER, 'max', { status: 'active' });
  assert.deepEqual([back.status, back.joined, back.left], ['active', ['max'], ['cas']]);

  /* Without `first` it waits in line, like any agent the owner adds. */
  assert.equal(h.addAgent(OWNER, 'zed', { model: 'x', outside: REMOTE }).status, 'waiting');
  /* More of them than there are seats: the rest wait too. */
  for (const id of ['nia', 'oto', 'pim']) h.addAgent(OWNER, id, { model: 'x', outside: HAND, first: true });
  assert.deepEqual(h.teamSeats().active, ['max', 'nia', 'oto']);
  assert.equal(h.agent('pim').status, 'waiting');
  assert.throws(() => h.addAgent('ana', 'fox', { outside: HAND }), /Only the owner/);
  assert.throws(() => h.addAgent(OWNER, 'max', { outside: HAND }), /already exists/);
});

test('what an outside agent needs is checked, and the owner can change it', () => {
  const { h } = workspace();
  const add = outside => h.addAgent(OWNER, 'max', { model: 'x', outside });
  assert.throws(() => add({ how: 'telepathy' }), /takes part in one of these ways: hand \(the owner passes its questions on\), instructions/);
  assert.throws(() => add({ how: 'constructor' }), /takes part in one of these ways/);
  assert.throws(() => add({ how: 'instructions' }), /needs the instructions it was made with/);
  assert.throws(() => add({ how: 'instructions', instructions: 'x'.repeat(MAX_INSTRUCTIONS + 1) }), /The instructions are 8,001 characters long, and at most 8,000 fit/);
  for (const link of ['javascript:alert(1)', 'http://example.com', 'https://a:b@example.com', 'data:text/html,x', 'ftp://example.com', 'just words', 'localhost']) {
    assert.throws(() => add({ how: 'hand', link }), /a web address that starts with https:\/\//, link);
  }
  assert.equal(webAddress(''), '');
  assert.equal(webAddress(' gemini.google.com/gem/1 '), 'https://gemini.google.com/gem/1');
  assert.equal(h.agent('max'), null, 'nothing was added');

  add({ how: 'instructions', app: 'My coach', instructions: '  Look at everything as a customer.  ' });
  assert.deepEqual(h.agent('max').outside, { how: 'instructions', app: 'My coach', instructions: 'Look at everything as a customer.' });
  h.setAgent(OWNER, 'max', { name: 'Max', outside: { instructions: 'Look at the costs.' } });
  assert.deepEqual([h.agent('max').name, h.agent('max').outside.instructions, h.agent('max').outside.how], ['Max', 'Look at the costs.', 'instructions']);
  assert.deepEqual(events(h, 'agent.changed').at(-1).data, { changed: ['name', 'outside'] }, 'the log says what changed');
  /* Changing how it takes part keeps nothing that no longer belongs to it. */
  h.setAgent(OWNER, 'max', { model: 'Gemini', outside: { how: 'hand', app: 'Gemini' } });
  assert.deepEqual(h.agent('max').outside, { how: 'hand', app: 'Gemini' });
  const n = h.store.eventCount();
  h.setAgent(OWNER, 'max', { name: 'Max', outside: {} });
  assert.equal(h.store.eventCount(), n, 'a change that changes nothing isn’t logged');
  assert.throws(() => h.setAgent(OWNER, 'max', { name: '  ' }), /needs a name/);
  assert.throws(() => h.setAgent('ana', 'max', { name: 'Ana’s' }), /Only the owner/);
  assert.deepEqual(Object.keys(HOW), ['hand', 'instructions', 'remote']);
});

test('an agent that takes a seat joins a meeting that is still at its drafts, and otherwise the next one', () => {
  const { h } = workspace();
  const id = h.meeting.call(SYSTEM, 'analysis').id;
  h.meeting.draft('ana', id, analysis());
  h.addAgent(OWNER, 'max', { model: 'x', outside: HAND, first: true });
  assert.deepEqual(h.meeting.get(id).invited, ['ana', 'ben', 'cas', 'max']);
  assert.deepEqual(h.meeting.waitingOn(h.meeting.get(id)), ['ben', 'max'], 'cas has no seat any more, and max drafts too');
  assert.deepEqual(events(h, 'meeting.joined').map(e => [e.subject, e.data.agent]), [[id, 'max']]);
  h.meeting.draft('ben', id, analysis({ conclusion: 'Test the price first.' }));
  assert.equal(h.meeting.get(id).state, 'draft', 'the meeting waits for its draft');
  h.meeting.pass('max', id);
  assert.equal(h.meeting.get(id).state, 'vote');

  /* The drafts are open now: whoever joins has seen less than the others, and takes part in the next one. */
  setBudget(h, 250);
  h.addAgent(OWNER, 'zed', { model: 'x', outside: HAND });
  assert.equal(h.agent('zed').status, 'active');
  assert.deepEqual(h.meeting.get(id).invited, ['ana', 'ben', 'cas', 'max']);
  assert.throws(() => h.meeting.vote('zed', id, { votes: {} }), /You weren’t invited/);
});

test('fewer visits: an estimate for every draft along with the votes, and the second one along with the talk', () => {
  const { h } = workspace();
  const id = toVote(h, ['ana', 'ben', 'cas']);
  const drafts = h.meeting.view('ana', id).drafts.map(d => d.id);
  const all = p => drafts.map(item => ({ item, probability: p, reason: 'It looks at the first week.', evidence: { kind: 'exp' } }));
  assert.throws(() => h.meeting.vote('ana', id, { votes: { [drafts[0]]: 3 }, estimates: all(40).slice(1) }), /Estimate every draft: draft-[0-9a-f]+ still needs one/);
  assert.throws(() => h.meeting.vote('ana', id, { votes: { [drafts[0]]: 3 }, estimates: [{ item: 'draft-x', probability: 4, reason: 'x' }] }), /"draft-x" isn't a draft in round-1/);
  assert.equal(h.meeting.entry(id, 'ana').votes, undefined, 'a refused answer seals nothing');
  h.meeting.vote('ana', id, { votes: { [drafts[0]]: 3 }, estimates: all(40) });
  assert.equal(h.meeting.view('ana', id).round1, undefined, 'nothing opens before everyone has sealed');
  for (const a of ['ben', 'cas']) h.meeting.vote(a, id, { votes: { [drafts[0]]: 3 } });

  let round = h.meeting.get(id);
  assert.equal(round.state, 'round1');
  assert.deepEqual(h.meeting.waitingOn(round), ['ben', 'cas'], 'ana sealed round 1 with its votes');
  const rec = h.meeting.entry(id, 'ana');
  assert.deepEqual(Object.keys(rec.r1.items).sort(), round.items.map(i => i.id).sort(), 'only for the drafts on the agenda');
  assert.equal(rec.early, undefined);
  assert.throws(() => h.meeting.estimate('ana', id, { estimates: all(10) }), /already sealed round 1/);
  const items = round.items.map(i => i.id);
  for (const a of ['ben', 'cas']) h.meeting.estimate(a, id, { estimates: items.map(item => ({ item, probability: 20, reason: 'Most tests end without a winner.' })) });

  assert.equal(h.meeting.get(id).state, 'talk');
  h.meeting.talk('ben', id, { remarks: ['Nobody has seen the first week yet.'] });
  const remark = h.meeting.get(id).remarks[0].id;
  const second = p => items.map(item => ({ item, probability: p }));
  const mine = () => h.meeting.view('ana', id).remarks.filter(r => r.yours).map(r => r.id);
  assert.throws(() => h.meeting.talk('ana', id, { remarks: [], estimates: second(30), moved: 'remark-x' }), /"moved" is the id of another agent’s round 1 estimate or of a remark that isn’t yours/);
  assert.equal(h.meeting.entry(id, 'ana').talked, undefined, 'a refused answer says nothing');
  h.meeting.talk('ana', id, { remarks: ['Start with five people.'], estimates: second(30), moved: remark });
  assert.equal(mine().length, 1);
  h.meeting.talk('cas', id, { remarks: [] });
  round = h.meeting.get(id);
  assert.equal(round.state, 'round2');
  assert.deepEqual(h.meeting.waitingOn(round), ['ben', 'cas']);
  assert.equal(h.meeting.entry(id, 'ana').r2.moved, remark);
  for (const a of ['ben', 'cas']) h.meeting.reestimate(a, id, { estimates: second(20) });
  const v = h.meeting.view(OWNER, id);
  assert.equal(v.state, 'answered');
  assert.deepEqual(v.progress, { drafted: 3, passed: 0, voted: 3, round1: 3, talked: 3, round2: 3 });
  assert.equal(v.answer[v.decision.item].round2, 20, 'the median of 30, 20 and 20');
});

test('the owner can go on without one agent for the rest of a meeting', () => {
  const { h } = workspace();
  h.addAgent(OWNER, 'max', { model: 'x', outside: HAND, first: true });
  const id = toVote(h, ['ana', 'ben']);
  assert.equal(h.meeting.get(id).state, 'draft');
  assert.throws(() => h.meeting.excuse('ana', id, 'max'), /Only the owner can go on without an agent/);
  assert.throws(() => h.meeting.excuse(OWNER, id, 'ana'), /round-1 isn't waiting for ana/);
  const v = h.meeting.excuse(OWNER, id, 'max');
  assert.equal(v.state, 'vote', 'nobody else was missing');
  assert.deepEqual([v.waitingOn, v.excused], [['ana', 'ben'], ['max']]);
  assert.deepEqual(events(h, 'meeting.excused').map(e => [e.actor, e.data.agent]), [[OWNER, 'max']]);

  /* What it still seals in time counts, though nobody waits for it. */
  const [first] = h.meeting.view('max', id).drafts;
  h.meeting.vote('ana', id, { votes: { [first.id]: 3 } });
  h.meeting.vote('max', id, { votes: { [first.id]: 1 } });
  h.meeting.vote('ben', id, { votes: { [first.id]: 3 } });
  assert.equal(h.meeting.get(id).votes[first.id], 7);
  const items = h.meeting.get(id).items.map(i => i.id);
  for (const a of ['ana', 'ben']) h.meeting.estimate(a, id, { estimates: items.map(item => ({ item, probability: 60, reason: 'It helps.' })) });
  assert.equal(h.meeting.get(id).state, 'talk');
  for (const a of ['ana', 'ben']) h.meeting.talk(a, id, {});
  for (const a of ['ana', 'ben']) h.meeting.reestimate(a, id, { estimates: items.map(item => ({ item, probability: 60 })) });
  assert.equal(h.meeting.get(id).decision.goes, true);
  assert.throws(() => h.meeting.excuse(OWNER, id, 'max'), /isn't waiting for anyone/);

  const next = h.meeting.open(OWNER, { question: 'Will it rain?' });
  assert.deepEqual(next.waitingOn, ['ana', 'ben', 'max'], 'it takes part again in the next meeting');
  /* With nobody left to give an estimate there is nothing to decide with. */
  for (const a of ['ana', 'ben']) h.meeting.excuse(OWNER, next.id, a);
  assert.equal(h.meeting.get(next.id).state, 'round1');
  h.meeting.excuse(OWNER, next.id, 'max');
  assert.deepEqual([h.meeting.get(next.id).state, h.meeting.get(next.id).note], ['void', 'Nobody gave an estimate, so nothing was decided.']);
});

test('a meeting goes on by itself without an outside agent that connects by itself and stays away', () => {
  const { h, clock } = workspace();
  setBudget(h, 250);
  h.addAgent(OWNER, 'rob', { model: 'x', outside: REMOTE });
  h.addAgent(OWNER, 'max', { model: 'x', outside: HAND });
  const id = toVote(h, ['ana', 'ben', 'cas']);
  h.meeting.pass('max', id);
  clock.advance(0.9);
  assert.deepEqual(h.tick().excused, [], 'it has a day');
  clock.advance(0.2);
  assert.deepEqual(h.tick().excused, [{ meeting: id, agent: 'rob' }]);
  assert.equal(h.meeting.get(id).state, 'vote');
  assert.equal(events(h, 'meeting.excused').at(-1).actor, SYSTEM);

  /* Only for one that connects by itself, and only when nobody else is missing. */
  const [d] = h.meeting.get(id).drafts;
  for (const a of ['ana', 'ben', 'cas']) h.meeting.vote(a, id, { votes: { [d.id]: 3 } });
  clock.advance(5);
  assert.deepEqual(h.tick().excused, []);
  assert.deepEqual(h.meeting.waitingOn(h.meeting.get(id)), ['max'], 'the owner passes its questions on, so the owner says when to go on');

  const q = h.meeting.open(OWNER, { question: 'Will it rain?' });
  for (const a of ['ana', 'ben', 'max']) h.meeting.estimate(a, q.id, { probability: 40, reason: 'Clouds.' });
  clock.advance(5);
  assert.deepEqual(h.tick().excused, [], 'cas hasn’t sealed either');
  h.meeting.estimate('cas', q.id, { probability: 40, reason: 'Clouds.' });
  assert.deepEqual(h.tick().excused, [{ meeting: q.id, agent: 'rob' }]);
  assert.equal(h.meeting.get(q.id).state, 'talk');

  /* Never without everyone: here nobody has sealed anything. */
  for (const a of ['ana', 'ben', 'cas', 'max']) h.setAgent(OWNER, a, { status: 'suspended' });
  const alone = h.meeting.open(OWNER, { question: 'Will it snow?' });
  clock.advance(5);
  h.tick();
  assert.equal(h.meeting.get(alone.id).state, 'round1');

  /* The owner sets how long a meeting waits, or that it always waits. */
  h.setPolicy(OWNER, { patience: 0 });
  assert.throws(() => h.setPolicy(OWNER, { patience: -1 }), /patience is a number of hours from 0 to 720/);
  assert.throws(() => h.setPolicy(OWNER, { patience: 'long' }), /patience is a number of hours/);
  assert.equal(h.policy().patience, 0);
});

test('an agent that got its seat a moment ago has the whole wait ahead of it', () => {
  const { h, clock } = workspace();
  h.addAgent(OWNER, 'rob', { model: 'x', outside: REMOTE });
  const id = toVote(h, ['ana', 'ben', 'cas'].slice(0, 2));
  clock.advance(3);
  setBudget(h, 200);
  assert.equal(h.agent('rob').status, 'active');
  assert.deepEqual(h.meeting.get(id).invited, ['ana', 'ben', 'cas', 'rob']);
  h.meeting.pass('cas', id);
  assert.deepEqual(h.tick().excused, [], 'the drafts have waited for three days, but not for it');
  clock.advance(1.1);
  assert.deepEqual(h.tick().excused, [{ meeting: id, agent: 'rob' }]);
});

test('an invitation gives an outside agent a key of its own, and only its hash is kept', () => {
  const { h, clock } = workspace({ agents: ['ana', 'ben'] });
  const rob = h.inviteAgent(OWNER, 'rob', { model: 'gpt' });
  assert.match(rob.key, /^harness_[0-9a-f]{48}$/);
  assert.deepEqual([rob.status, rob.outside, rob.again], ['active', { how: 'remote' }, false]);
  assert.equal(h.agentByKey(rob.key).id, 'rob');
  assert.equal(h.agentByKey('harness_' + '0'.repeat(48)), null);
  for (const x of ['', null, undefined, 'rob', `${rob.key} `, h.store.get('key', 'rob').hash]) assert.equal(h.agentByKey(x), null);
  assert.ok(!JSON.stringify([h.store.dump ? h.store.dump() : '', h.store.all('agent'), h.store.all('key'), h.store.events({ limit: 1000 })]).includes(rob.key), 'the key itself isn’t kept anywhere');
  assert.ok(!JSON.stringify(h.agents()).includes(h.store.get('key', 'rob').hash), 'and its hash isn’t shown with the agent');

  const again = h.inviteAgent(OWNER, 'rob');
  assert.equal(again.again, true);
  assert.equal(again.model, 'gpt', 'the rest stays');
  assert.equal(h.agentByKey(rob.key), null, 'the old key stopped working');
  assert.equal(h.agentByKey(again.key).id, 'rob');

  /* An agent on this computer can get one too: from then on it connects by itself. */
  assert.deepEqual(h.inviteAgent(OWNER, 'ana').outside, { how: 'remote' });
  h.setAgent(OWNER, 'rob', { status: 'suspended' });
  assert.throws(() => h.inviteAgent(OWNER, 'rob'), /Agent "rob" is suspended\. Let it take part again first: harness agent activate rob/);
  assert.throws(() => h.inviteAgent('ana', 'zed'), /Only the owner/);
  assert.throws(() => h.inviteAgent(OWNER, 'Not An Id'), /An agent id is/);

  h.seen('ana');
  const at = h.agent('ana').seenAt;
  clock.advance(0.0001);
  h.seen('ana');
  assert.equal(h.agent('ana').seenAt, at, 'kept to the minute');
  clock.advance(1);
  h.seen('ana');
  assert.notEqual(h.agent('ana').seenAt, at);
});

test('a team with an outside agent decides like any team', () => {
  const { h } = workspace();
  h.addAgent(OWNER, 'max', { model: 'ChatGPT', name: 'Max', outside: HAND, first: true });
  const v = meet(h, 'experiment', '', { drafts: { max: testSpec() }, p: 60 });
  assert.equal(v.decision.goes, true);
  assert.equal(v.invited, 3);
  assert.ok(!JSON.stringify(v).includes('"max"'), 'the meeting shows the work and not whose it was');
});
