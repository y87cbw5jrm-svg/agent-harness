/* The leverage map in the app: ideas for an owner without one, a plan that starts at no cost, and a team
   that makes an idea with a free test, waits while the owner tries it, and goes on from what came of it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { appState, findIdeas, interviewTurn, nextStep, questionsAhead, readIdea, run, startBusiness, todo } from '../app/agents.js';
import { fakeClaude } from './fake-claude.js';
import { clock, working } from './business.js';

const MEETING = ['draft', 'vote', 'estimate', 'talk', 'reestimate'];
const MAKE = 'Task: make your own version of “The leverage map”';
const last = (ask, marker) => ask.calls.filter(c => c.includes(marker)).at(-1);
const zero = async (faults, now) => {
  const { h, ask } = await working({ budget: 0, ...faults }, now);
  h.workflow.use(OWNER, 'zero');
  return { h, ask };
};

test('ideas from the map: three changes people need, each with a test that costs nothing', async () => {
  const ask = fakeClaude();
  const ideas = await findIdeas(ask, { picks: ['sequence', 'nonsense'], words: 'I love puzzles, and my brother runs a warehouse.' });
  assert.deepEqual(ideas.map(x => [x.title, x.sheet.way, x.sheet.minutes]), [['Fewer moves for the crane', 'inform', 60], ['One route for the street', 'coordinate', 60], ['Offcuts for makers', 'redirect', 60]]);
  assert.deepEqual(ideas[2].sheet.costs, [{ what: 'A van', amount: 35, every: 'day' }, { what: 'A place to keep the wood', amount: 60, every: 'month' }]);
  /* What each is worth to people is a guess, whatever Claude says about it, and what nobody knows stays open. */
  assert.deepEqual(ideas[0].sheet.saves, { what: 'crane hours', use: 'move orders that wait for the crane now', amount: null, every: 'week', worth: null, known: 'guess', source: '' });
  assert.deepEqual(ideas[2].sheet.saves, { what: 'boards a maker buys new now', use: 'buy better tools', amount: 40, every: 'month', worth: 60, known: 'guess', source: 'the price list of the sawmill' });
  assert.equal(ask.calls.length, 1);
  const p = ask.calls[0];
  assert.match(p, /The changes they would love to get good at: Poor sequencing → Fewer moves \(A better order\)\./);
  assert.match(p, /In their own words: "I love puzzles, and my brother runs a warehouse\."/);
  assert.match(p, /The first test costs no money at all\./);
  assert.match(p, /- saves: the opportunity cost it saves, because that is what the change is worth to people\. Give the ideas that save them most\. .*the one best other thing they would do with it\..* Never make up a number\./);
  assert.match(p, /"saves": \{"what": "crane hours", "use": "move orders that wait for the crane now", "amount": null/);
  assert.match(p, /REDIRECT \(redirect\)[\s\S]*COORDINATE \(coordinate\)[\s\S]*INFORM \(inform\)/);
  assert.doesNotMatch(p, /undefined|They have seen these already/);

  /* Others, without the ones they have seen; and without a pick there is one for each way. */
  const others = await findIdeas(ask, { seen: ideas.map(x => x.title) });
  assert.deepEqual(others.map(x => x.title), ['Shifts that fit', 'The question behind the form']);
  assert.match(ask.calls[1], /They have seen these already, so give others: Fewer moves for the crane; One route for the street; Offcuts for makers\./);
  assert.match(ask.calls[1], /They didn’t pick a change, so give one idea for each of the three ways\./);
});

test('an idea whose test costs money is left out, and when too few are left Claude is asked once more', async () => {
  const one = fakeClaude({ paidIdeas: 1 });
  assert.deepEqual((await findIdeas(one)).map(x => x.title), ['One route for the street', 'Offcuts for makers']);
  assert.equal(one.calls.length, 1);
  const two = fakeClaude({ paidIdeas: 2 });
  assert.equal((await findIdeas(two)).length, 3);
  assert.match(two.calls[1], /Your last answer was refused by the harness: The first test costs nothing, so it names no money, and yours says “€15”/);
  /* Twice nothing that costs nothing: that is said, and nothing is made up. */
  await assert.rejects(findIdeas(async () => ({ ideas: [] })), /Give 3 ideas/);
  await assert.rejects(findIdeas(async () => ({ ideas: [{ title: 'Only a name' }] })), /Every idea says who needs it/);
  assert.throws(() => readIdea(null), /what it is called/);
});

test('a picked idea goes into the interview as it is: no money to start with, and what it may cost later apart', async () => {
  const empty = () => new Harness({ store: new MemoryStore(), now: clock() });
  const h = empty();
  const ask = fakeClaude({ budget: 0 });
  const [idea] = await findIdeas(ask);
  startBusiness(h, `${idea.idea} My brother runs one.`, { idea });
  await interviewTurn(h, ask, '');
  const p = ask.calls.at(-1);
  assert.match(p, /The owner found this idea on the leverage map, where a business starts at no cost\. Where the owner's own words differ, those count\.\n“Fewer moves for the crane”\./);
  assert.match(p, /The change: Poor sequencing → Fewer moves\nMost people think: Loading takes long because there is only one crane\nWe believe: The crane goes back all the time, because the stones lie in the wrong order\nWhy we think so: It lifted the same stone three times to load one truck\.\nWho feels it already: crane drivers\nWhat shows who is right: .*\nHow: Inform: improve a decision\nRuns on: Existing knowledge, Time and repetition\nOpportunity cost saved: Crane hours\. The best other use: move orders that wait for the crane now\. Nobody knows yet how much that is, or what it is worth to them\. A guess so far\nThe first test costs: €0, and about 60 minutes of the owner’s time\n/);
  assert.match(p, /What it may cost later, only if it holds: A tool that keeps the order up to date: nobody knows how much yet\n/);
  assert.match(p, /So the budget is "daily_spend <= 0" until the owner says otherwise, .* and the steps start with leverage\. Don't ask again/);
  /* Without an idea from the map, nothing about it but that starting for free is fine. */
  const plain = empty();
  startBusiness(plain, 'A meal planner');
  await interviewTurn(plain, ask, '');
  assert.doesNotMatch(ask.calls.at(-1), /found this idea on the leverage map/);
  assert.match(ask.calls.at(-1), /a business can start at no cost/);
  assert.match(ask.calls.at(-1), /An owner who starts without money, or who doesn't know yet what people need, starts with leverage/);
});

test('the team makes an idea with a free test, and waits while the owner tries it', async () => {
  const { h, ask } = await zero();
  assert.equal(h.seats().size, 3);
  assert.equal(questionsAhead(h), 15, 'one meeting, and then it is the owner’s turn');
  let r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['team', ...MEETING]);
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'made', made: 'made-1', step: 'leverage' });
  const p = last(ask, MAKE);
  assert.match(p, /estimates the chance that the owner’s first test shows that each helps/);
  assert.match(p, /The leverage map, to look for a change on:\nWhere is a lot of energy/);
  assert.match(p, /Start from the change you are most curious about yourself/);
  assert.match(p, /"sheet": \{"belief": \{"most": "[^}]*\},\n  "way": "inform"/);
  assert.match(p, /- "saves" says what opportunity cost it saves, because that is what the change is worth to people\. Look for the change that saves them most\./);
  assert.match(p, /What is paid for already isn’t saved\./, 'how to count it is on the map they read');
  assert.doesNotMatch(p, /Make the thing itself, ready to use|undefined/);
  assert.match(last(ask, 'Task: vote.'), /The change: A list in any order → One walk through the shop\nMost people think: Shopping takes long because the shop is big and busy\nWe believe: People walk back and forth[^\n]*\n(?:[^\n]*\n){3}How: Inform/);
  assert.match(last(ask, 'Task: vote.'), /The change: Everyone shops alone → One shop for the street\nWhat others don’t see: Nothing, so everybody can make this change\nHow: Coordinate/);
  assert.match(last(ask, 'Task: vote.'), /Of these ideas, that is the one worth most to the people who need it: the opportunity cost it saves\. .*A number without a good source counts for nothing\./);
  assert.match(last(ask, 'Task: round 1.'), /It only comes true if the owner tries it and the number moves at least as far as agreed/);
  assert.deepEqual(todo(h).map(x => [x.kind, x.id]), [['made', 'made-1']]);
  /* What a model writes as text is read as numbers. */
  assert.deepEqual(h.made.get('made-1').sheet.measure, { what: 'minutes in the shop for the same ten things', better: 'less', least: 15, percent: true });

  h.made.use(OWNER, 'made-1');
  assert.deepEqual(nextStep(h), { kind: 'wait', why: 'try', made: 'made-1', step: 'leverage' });
  assert.equal(questionsAhead(h), 0);
  assert.deepEqual(todo(h).map(x => [x.kind, x.id, x.text]), [['try', 'made-1', 'Try “The list in the order of the shop” once']]);
  assert.equal((await run(h, ask)).done.length, 0);

  /* It holds: what was measured goes with it into everything the team makes after. */
  h.made.tried(OWNER, 'made-1', { before: 40, after: 30, minutes: 80, note: 'The bread was the only thing I went back for.' });
  h.made.worth(OWNER, 'made-1', { known: 'heard', source: 'My neighbour and her sister', worth: '7.50' });
  r = await run(h, ask);
  assert.equal(r.waiting.step, 'offer');
  assert.match(last(ask, 'Task: make your own version of “The offer”'), /made-1 “The list in the order of the shop” \(The leverage map\):\n- The change: A list in any order → One walk through the shop\n[\s\S]*- Tried: \d{4}-\d\d-\d\d\. From 40 to 30: 25% less\. It holds, because it had to go down by at least 15%\. It took 80 minutes\. The owner wrote: The bread/);
  assert.match(last(ask, 'Task: make your own version of “The offer”'), /Opportunity cost saved: 15 minutes in the shop a week\. .*That is worth €7\.50 a week, or €0\.50 for each\. They told the owner so: My neighbour and her sister\. .*A price leaves them clearly better off/);
  assert.ok(ask.calls.every(c => !/undefined|\[object/.test(c)));
});

test('an idea that didn’t hold: the team looks for another, and knows what was tried', async () => {
  const { h, ask } = await zero();
  h.workflow.set(OWNER, 'leverage', { ask: false });
  assert.equal(questionsAhead(h), 15, 'without a yes the owner still tries it');
  await run(h, ask);
  assert.equal(nextStep(h).why, 'try');
  h.made.tried(OWNER, 'made-1', { before: 40, after: 39, note: 'I waited at the till.' });
  assert.deepEqual(nextStep(h).call, { work: 'make', subject: 'leverage' });
  let r = await run(h, ask);
  assert.deepEqual([r.done.map(d => d.kind), r.waiting.made], [MEETING, 'made-2']);
  assert.match(last(ask, MAKE), /The last one\. The owner tried it once and it didn’t hold, so find another change, with what that test showed:\nmade-1 [\s\S]*It doesn’t hold[\s\S]*I waited at the till/);
  h.made.tried(OWNER, 'made-2', { before: 40, after: 38 });
  r = await run(h, ask);
  assert.match(last(ask, MAKE), /Tried and dropped before that:\n- “The list in the order of the shop”: A list in any order → One walk through the shop\. \d{4}-\d\d-\d\d\. From 40 to 39/);
  /* Sent back before trying: the owner's words count. */
  h.made.back(OWNER, 'made-3', 'Something in my own street.');
  await run(h, ask);
  assert.match(last(ask, MAKE), /The owner sent it back and asks for this change, so do what the owner asks: "Something in my own street\."/);
});

test('a first test that costs money is refused, and the agent makes it free', async () => {
  const { h, ask } = await zero({ paidTest: true });
  await run(h, ask);
  const again = ask.calls.filter(c => c.includes(MAKE) && c.includes('refused by the harness'));
  assert.equal(again.length, 1);
  assert.match(again[0], /The first test costs nothing, so it names no money, and yours says “€20”/);
  assert.ok(h.made.get('made-1').parts.every(p => !p.text.includes('€20')));
});

test('taken out of the steps while the owner tries it, the idea stays the owner’s to finish, and the team goes on', async () => {
  const { h, ask } = await zero();
  await run(h, ask);
  h.made.use(OWNER, 'made-1');
  h.workflow.unplug(OWNER, 'leverage');
  assert.deepEqual(nextStep(h).call, { work: 'make', subject: 'offer' });
  assert.deepEqual(todo(h).map(x => x.kind), ['try']);
  h.made.tried(OWNER, 'made-1', { before: 40, after: 30 });
  assert.deepEqual(h.made.inUse().map(m => m.id), ['made-1']);
  assert.equal(appState(h).agreedAt !== null, true);
});
