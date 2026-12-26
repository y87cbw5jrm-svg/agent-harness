/* The business model and the app's agents: each of them starts from another place, they choose one with the
   sums in view, and what they make after it goes with the model the owner said yes to. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { MODEL } from '../src/model.js';
import { nextStep, questionsAhead, run, todo } from '../app/agents.js';
import { madeView } from '../app/words.js';
import { working, readable } from './business.js';

const MEETING = ['draft', 'vote', 'estimate', 'talk', 'reestimate'];
const MAKE = 'Task: make your own version of “The business model”', OFFER = 'Task: make your own version of “The offer”';
const all = (ask, marker) => ask.calls.filter(c => c.includes(marker));
const last = (ask, marker) => all(ask, marker).at(-1);
const model = async (faults, now) => {
  const { h, ask } = await working(faults, now);
  h.workflow.use(OWNER, 'model-first');
  h.workflow.unplug(OWNER, 'customers');
  return { h, ask };
};

test('each agent starts its business model somewhere else, and the owner says yes to one', async () => {
  const { h, ask } = await model();
  assert.equal(questionsAhead(h), 15, 'one meeting, and then it is the owner’s turn');
  const r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['team', ...MEETING]);
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'made', made: 'made-1', step: MODEL });
  assert.deepEqual(todo(h).map(x => [x.kind, x.id]), [['made', 'made-1']]);

  const asked = all(ask, MAKE);
  assert.deepEqual(asked.map(p => /Where yours starts: (\w+), “([^”]+)”/.exec(p).slice(1)), [['have', 'What is there already'], ['people', 'What people need'], ['offer', 'A new offer']]);
  assert.deepEqual(asked.map(p => /"model": \{"start": "(\w+)"/.exec(p)[1]), ['have', 'people', 'offer']);
  const p = asked[0];
  assert.match(p, /The meeting: Which business model does the team work from\?/);
  assert.match(p, /How to make a business model:\nHow does this business make something people need/);
  assert.match(p, /The plan leads: its price, its promises, its limits and its budget go in as they are, also in the sums\. .*Only the owner changes the plan\./);
  assert.match(p, /What they pay is a share of what it is worth to them, and never all of it/);
  assert.match(p, /An amount nobody knows is null\. The harness does the sums/);
  assert.match(p, /usually two or three sentences, concrete enough to act on, and at most 3000 characters/);
  assert.doesNotMatch(p, /Make the thing itself, ready to use|The leverage map, to look|"sheet": \{|undefined|\[object/);

  /* Three models that differ, each with the sums the harness did. What was written loosely is read as meant. */
  const vote = last(ask, 'Task: vote.');
  assert.equal([...vote.matchAll(/^- draft-/gm)].length, 3);
  assert.match(vote, /Of these business models, that is the one you would bet on: people give something up for it, something is left of what they pay, and it leans on the fewest guesses\./);
  assert.match(vote, /It starts from: What is there already\nHow it earns: People pay for what they get\nWhat one family pays: Subscription: €6 a month \(the plan\)\nWhat one family costs: Fee on a payment: 2% of what they pay \(the price list of the bank\)\nWhat is left of that: €5\.88 a month\n/);
  assert.match(vote, /It starts from: What people need\n[\s\S]*?Help by email: nobody knows how much yet\nWhat is left of that: Nobody can tell yet, because this isn’t known: help by email\n[\s\S]*?The owner’s time: About 3 hours a week\n/);
  assert.match(vote, /How it earns: Two groups who need each other\nWhat one shop pays: A place on the list: €25 a month/);
  assert.match(last(ask, 'Task: round 1.'), /It only comes true if the owner says yes and changes nothing\. Weigh what the owner sees first: does it keep to the plan/);
  readable(h, 'a business model waits');
});

test('what is made after it goes with the model, and leans on nothing that is still a guess', async () => {
  const { h, ask } = await model();
  await run(h, ask);
  const m = h.made.use(OWNER, 'made-1');
  h.made.learned(OWNER, m.id, 0, { known: 'heard', source: 'Four of five families paid' });
  let r = await run(h, ask);
  assert.deepEqual([r.waiting.why, r.waiting.step], ['made', 'offer']);
  const p = last(ask, OFFER);
  assert.match(p, new RegExp(`The team works from the business model made-1, “${m.title}”\\. .* What this step makes goes with it: the same people, the same way to earn\\. What is still a guess is no promise\\.`));
  assert.match(p, /What the team made in earlier steps, and works from:\nmade-1 “[^”]+” \(The business model\):\n- It starts from: [\s\S]*- Has to be true, 1: [^\n]*They told the owner so: Four of five families paid\n- Has to be true, 2: [^\n]*Still a guess\. To find out: /);
  assert.match(p, /Make the thing itself, ready to use/);
  /* The first test comes straight from the plan here, so it looks at what the model still rests on. */
  h.made.use(OWNER, r.waiting.made);
  h.workflow.unplug(OWNER, 'pages');
  r = await run(h, ask);
  const rest = h.made.get('made-1').model.must[1].text.replace(/\.$/, '');
  const design = last(ask, 'design one A/B test');
  assert.ok(design.includes(`Nobody knows yet whether this is true, and the business model rests on it: “${rest}”. A test that improves the objective and would also show that one of these is wrong tells the owner most.`));
  assert.ok(ask.calls.every(c => !/undefined|\[object|NaN/.test(c)));
  readable(h, 'the offer after a business model');
});

test('a model that isn’t true comes back with what the owner found out, and the offer follows the new one', async () => {
  const { h, ask } = await model();
  await run(h, ask);
  h.made.use(OWNER, 'made-1');
  let r = await run(h, ask);
  h.made.use(OWNER, r.waiting.made);
  const wrong = h.made.get('made-1').model.must[0].text.replace(/\.$/, '');
  h.made.learned(OWNER, 'made-1', 0, { known: 'wrong', source: 'I asked five, and none would' });
  assert.deepEqual(nextStep(h).call, { work: 'make', subject: MODEL });
  const before = ask.calls.length;
  r = await run(h, ask);
  const asked = ask.calls.slice(before).filter(c => c.includes(MAKE));
  assert.match(asked[0], new RegExp(`The last one, which yours replaces\\. The owner sent it back and asks for this change, so do what the owner asks: "“${wrong}” isn’t true\\. I asked five, and none would"`));
  assert.ok(asked[0].includes(`The owner found out that this isn’t true, so no model rests on it: “${wrong}” (I asked five, and none would).`));
  /* Everyone starts somewhere else than last time. An agent whose model rests on it all the same is asked once more. */
  assert.deepEqual(asked.filter(c => !c.includes('refused by the harness')).map(c => /Where yours starts: (\w+)/.exec(c)[1]), ['people', 'offer', 'money']);
  assert.ok(asked.some(c => c.includes('refused by the harness') && c.includes('isn’t true. Make a model that doesn’t rest on it.')));
  readable(h, 'a business model after one that wasn’t true');
  if (r.waiting.why === 'made') {
    h.made.use(OWNER, r.waiting.made);
    r = await run(h, ask);
    assert.equal(r.waiting.step, 'offer');
    assert.match(last(ask, OFFER), /The last one, which yours replaces\. It goes with an earlier business model: keep what still fits the one in use now, and change what doesn’t:/);
  } else assert.fail(`the team stopped at ${JSON.stringify(r.waiting)}`);
});

test('a model in which every customer costs more than they pay is refused, and the agent makes another', async () => {
  const { h, ask } = await model({ lossModel: true });
  await run(h, ask);
  const again = all(ask, MAKE).filter(c => c.includes('refused by the harness'));
  assert.equal(again.length, 1);
  assert.match(again[0], /One family costs €9 a month and pays €6, so nothing is left, and more customers make it worse\. Change what they pay for, who pays, or what it costs\./);
  assert.equal(h.made.get('made-1').status, 'waiting');
});

test('at a pit stop the team holds the model against what people really paid, and the owner reads what it still rests on', async () => {
  const PIT = 'Task: make your own version of “Pit stop”', HOLD = /- Hold the business model against the facts too: does what people really paid fit what it counts on/;
  const { h, ask } = await model();
  for (const s of ['offer', 'pages', 'test', 'growth']) h.workflow.unplug(OWNER, s);
  await run(h, ask);
  h.made.use(OWNER, 'made-1');
  h.made.learned(OWNER, 'made-1', 0, { known: 'heard', source: 'Four of the five parents I asked' });
  h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund'] });
  h.data.ingest(OWNER, 'payments', [{ at: h.now(), metric: 'payment', value: 4, currency: 'EUR', unit: 'a' }]);
  await run(h, ask);
  const p = last(ask, PIT);
  assert.match(p, HOLD);
  assert.match(p, /Do these people really give something up for it: money, time, or how they do it now\?/);
  assert.match(p, /\n- The team works from the business model “.*One person paid €4 in the last 4 weeks\. The model counts on €6 a month\.\n/);
  assert.doesNotMatch(p, /undefined|\[object/);
  const stop = madeView(h, 'made-2');
  assert.match(stop.stop.plan.small, /The business model still rests on 1 guess\.$/);
  readable(h, 'a pit stop with a business model');
  /* Reading it back later says what was known then. */
  h.made.decide(OWNER, 'made-2', { what: 'go_on' });
  h.made.learned(OWNER, 'made-1', 1, { known: 'heard', source: 'The head of one school' });
  assert.match(madeView(h, 'made-2').stop.plan.small, /The business model still rests on 1 guess\.$/);

  /* Without a model there is nothing to hold against the facts. */
  const { h: other, ask: asked } = await model();
  for (const s of [MODEL, 'offer', 'pages', 'test', 'growth']) other.workflow.unplug(OWNER, s);
  await run(other, asked);
  assert.doesNotMatch(last(asked, PIT), HOLD);
  assert.doesNotMatch(madeView(other, 'made-1').stop.plan.small, /business model/);
});

test('nothing changes for a business without the step', async () => {
  const { h, ask } = await working({ steps: ['offer', 'understand', 'test', 'growth'] });
  await run(h, ask);
  h.made.use(OWNER, h.made.latest('offer').id);
  await run(h, ask);
  assert.ok(ask.calls.every(c => c.includes('write its programme of requirements') || !/business model/i.test(c)), 'nobody reads about it');
  assert.match(ask.calls.find(c => c.includes('write its programme of requirements')), /- model: The business model\. How it all fits together and earns money\./);
});
