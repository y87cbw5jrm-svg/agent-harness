/* What others don't see, and the app's agents: the interview asks what most people think that isn't so, every idea says it
   too, what the team makes follows from it, and what people do shows who is right. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { agree, appState, findIdeas, interviewTurn, keepPlan, nextStep, reopen, run, startBusiness, todo } from '../app/agents.js';
import { atPitStop, clock, connect, readable, working } from './business.js';
import { fakeClaude } from './fake-claude.js';

const MAP = 'Task: make your own version of “The leverage map”', OFFER = 'Task: make your own version of “The offer”', TEST = 'design one A/B test', TALK = 'write its programme of requirements';
const all = (ask, marker) => ask.calls.filter(c => c.includes(marker));
const last = (ask, marker) => all(ask, marker).at(-1);
const MOST = 'Families want more recipes to choose from', INSTEAD = 'They are tired of choosing';
const LIST = 'People walk back and forth, because their list isn’t in the order of the shop';
const zero = async (faults, now) => {
  const { h, ask } = await working({ budget: 0, ...faults }, now);
  h.workflow.use(OWNER, 'zero');
  return { h, ask };
};
/** A talk in which Claude answers what it is told to, so that only what the harness makes of it counts. */
const talk = async (...answers) => {
  const h = new Harness({ store: new MemoryStore(), now: clock() }), calls = [];
  startBusiness(h, 'A weekly meal-planning app for busy families.');
  const ask = async input => { calls.push(input); return { reply: 'Is this right?', suggestions: [], ready: false, language: 'English', ...answers[Math.min(calls.length, answers.length) - 1] }; };
  for (const _ of answers) await interviewTurn(h, ask, 'Go on.');
  return { h, calls };
};

test('the talk asks what most people have wrong, right after the problem, and puts it in the plan as a belief', async () => {
  const { h, ask } = await working({ belief: true });
  const says = all(ask, TALK)[0];
  assert.match(says, /1\. The problem: [^\n]*\n2\. What others don't see, right after the problem, because it says which change to go for\. Ask one question: what do most people think about this problem that the owner believes is wrong\?/);
  assert.match(says, /if they are right, what would they change for these people that nobody else does\?/);
  assert.match(says, /What does everybody agree on here that nobody ever checks\?/);
  assert.match(says, /Not knowing is a fine answer: then go on/);
  assert.match(says, /Never make one up for them, and never tell them that it is an edge: it is a belief until what people do shows who is right\./);
  assert.match(says, /- belief: what others don't see, only when the owner said something like that, and otherwise null\./);
  assert.match(says, /there is one answer to tap: that they don't know yet\./);
  assert.deepEqual([h.pve.root().belief.most, h.pve.root().belief.instead, h.pve.root().belief.who], [MOST, INSTEAD, 'parents who gave up on every recipe app']);
  assert.deepEqual([h.edge.now().from, h.edge.now().corner, h.edge.now().left], ['plan', '', ['others', 'so']], 'nobody knows yet who is right');
  readable(h, 'a plan with a belief');
  /* The owner opens the plan again: it is in what Claude works on, and it stays when nothing is said about it. */
  reopen(h);
  assert.equal(appState(h).draft.belief.instead, INSTEAD);
  await interviewTurn(h, ask, 'Make it €7 a month.');
  assert.match(last(ask, TALK), /"belief":\s*\{\s*"most":\s*"Families want more recipes/);
  keepPlan(h);
  assert.equal(h.pve.root().belief.instead, INSTEAD);
});

test('written down in a hurry it is read as it was meant, and half of one never holds up the plan', async () => {
  const { h } = await working({ belief: 'loose' });
  assert.deepEqual(h.pve.root().belief, { most: MOST, instead: INSTEAD, saw: 'They save forty recipes and cook the same five.', test: 'More of them pay when the week is chosen for them. When most people are right, more of them pay with more recipes.' });
  const pve = (await (async () => { const { h: b } = await working(); return appState(b).log && b.pve.root(); })());
  const { title, request, problem, deliver, wishes, requirements, constraints, preferences } = pve, plan = { title, request, problem, deliver, wishes, requirements, constraints, preferences };
  const saw = async (...beliefs) => { const { h: b } = await talk(...beliefs.map(x => ({ ready: true, pve: { ...plan, ...x } }))); agree(b); return b.pve.root().belief; };
  assert.equal(await saw({ belief: { most: MOST } }), undefined, 'only what most people think');
  assert.equal(await saw({ belief: { most: MOST, instead: MOST } }), undefined, 'the same twice');
  assert.equal(await saw({ belief: 'none' }), undefined);
  assert.equal(await saw({ belief: null }), undefined);
  assert.equal(await saw({}), undefined, 'a plan like before');
  assert.equal((await saw({ belief: { most: MOST, instead: INSTEAD } })).instead, INSTEAD, 'both sides are enough from the owner');
  /* An answer that says nothing about it leaves it as it is, and only null takes it out. */
  assert.equal((await saw({ belief: { most: MOST, instead: INSTEAD } }, {})).instead, INSTEAD);
  assert.equal(await saw({ belief: { most: MOST, instead: INSTEAD } }, { belief: null }), undefined);
});

test('ideas start from what somebody says most people have wrong, and each says what others don’t see, or that there is nothing', async () => {
  const ask = fakeClaude(), WRONG = 'Everybody says you need more storage. Most of it is never opened.';
  const ideas = await findIdeas(ask, { wrong: WRONG });
  assert.ok(ask.calls[0].includes(`They said: "${WRONG}" Look there first: when that is so, which change helps people that nobody makes, because everybody thinks otherwise?`));
  assert.match(ask.calls[0], /Which change is still there to make\? What do most people think about this problem that you believe is wrong\? Start from what everybody agrees on/);
  assert.match(ask.calls[0], /\{"ideas": \[\{"belief": \{"most": "Loading takes long/);
  assert.deepEqual(ideas.map(x => x.sheet.belief && x.sheet.belief.most), ['Loading takes long because there is only one crane', null, 'Leftover wood is waste']);
  assert.deepEqual((await findIdeas(ask, { seen: ['x'] })).map(x => x.sheet.belief), [null, null], '“Nothing.” is nothing too');
  assert.doesNotMatch(ask.calls[1], /They were asked what most people think/);
  /* Picked, it is Claude's guess: the talk asks whether the owner sees it that way too. */
  const h = new Harness({ store: new MemoryStore(), now: clock() });
  startBusiness(h, ideas[0].idea, { idea: ideas[0] });
  await interviewTurn(h, ask, '');
  assert.match(last(ask, TALK), /What it says that most people get wrong is only a guess\. So ask the owner early whether they see it that way too, and what they saw themselves/);
  const plain = new Harness({ store: new MemoryStore(), now: clock() });
  startBusiness(plain, ideas[1].idea, { idea: ideas[1] });
  await interviewTurn(plain, ask, '');
  assert.doesNotMatch(last(ask, TALK), /is only a guess\. So ask the owner early/);
});

test('every idea of the team answers the question, and one that says nothing about it is asked again', async () => {
  const { h, ask } = await zero({ noBelief: true });
  await run(h, ask);
  const p = all(ask, MAP)[0];
  assert.match(p, /\n- "belief" says what most people think about this problem that isn't so, because that is why a change is still there to make\. Find it the way the map says, and then ask yourself: if you are right, what would you change for them that nobody else does\?\n/);
  assert.doesNotMatch(p, /"plan": true/, 'the plan says nothing about it');
  const again = all(ask, MAP).filter(c => c.includes('refused by the harness'));
  assert.equal(again.length, 1);
  assert.match(again[0], /Say in belief what most people think about this problem that isn’t so/);
  assert.match(last(ask, 'Task: vote.'), /an idea that stands on something others don’t see is worth more than one that everybody can have, when there is something behind it and its test can go against it\. What most people would nod at adds nothing\./);
  assert.deepEqual([h.made.get('made-1').sheet.belief.instead, h.edge.now()], [LIST, null], 'before it is in use the business doesn’t stand for it');
  readable(h, 'an idea with a belief');
});

test('the owner’s test shows who is right: the team makes everything from it, and speaks to the people who felt it already', async () => {
  const { h, ask } = await zero();
  await run(h, ask);
  h.made.use(OWNER, 'made-1');
  h.made.tried(OWNER, 'made-1', { before: 40, after: 30 });
  await run(h, ask);
  assert.match(last(ask, OFFER), /What this business believes: most people think “Shopping takes long because the shop is big and busy”, and this business believes “People walk back and forth[^”]*”\. What people did shows that it is so\. Nobody checked yet whether most people really think otherwise\./);
  h.edge.found(OWNER, 'others', { is: 'yes', source: 'Five parents. Four said it is the queue.' });
  h.edge.heard(OWNER, 'I thought it was me');
  h.made.back(OWNER, h.made.latest('offer').id, 'Shorter.');
  await run(h, ask);
  const p = last(ask, OFFER);
  assert.match(p, /This business has an edge: most people think “[^”]*”, and it turned out that “People walk back and forth[^”]*”, so far in what was tried by hand\. Make this from it\. Speak first to the people who felt that already and thought they were the only ones \(parents who shop with a child along\)\./);
  assert.match(p, /What people who see it too say, in their own words: “I thought it was me”\. Use their words, and make none up\./);
  assert.doesNotMatch(p, /undefined|\[object/);
  readable(h, 'an edge');
});

test('when most people were right, nothing stays built on it, and the team starts from something else', async () => {
  const { h, ask } = await zero();
  await run(h, ask);
  h.made.use(OWNER, 'made-1');
  h.made.tried(OWNER, 'made-1', { before: 40, after: 39 });
  await run(h, ask);
  assert.match(last(ask, MAP), new RegExp(`This turned out not to be so, so start from none of it again: “${LIST}”\\.`));

  /* It held, and later the owner saw that something else was behind it. */
  const { h: b, ask: say } = await zero();
  await run(b, say);
  b.made.use(OWNER, 'made-1');
  b.made.tried(OWNER, 'made-1', { before: 40, after: 30 });
  await run(b, say);
  const offer = b.made.latest('offer');
  b.made.use(OWNER, offer.id);
  assert.equal(b.made.passed(b.made.get(offer.id)), '');
  b.edge.found(OWNER, 'so', { is: 'no', source: 'The second time there was no queue.' });
  assert.deepEqual([b.made.passed(b.made.get(offer.id)), nextStep(b).call], ['belief', { work: 'make', subject: 'offer' }]);
  await run(b, say);
  assert.match(last(say, OFFER), new RegExp(`It was made on something that turned out not to be so, “${LIST}”: keep what helps people all the same, and change what doesn’t`));
  assert.match(last(say, OFFER), /turned out not to be so, so nothing rests on it\./);
  readable(b, 'a belief that was wrong');
});

test('the plan’s belief goes along: an idea can stand on it, an analysis looks at it, and a test shows who is right', async () => {
  const { h, ask } = await zero({ belief: true });
  await run(h, ask);
  assert.match(last(ask, MAP), /When your change rests on what the plan says others don’t see, write \{"plan": true, "test": "what your own test shows about it"\}\./);
  assert.match(last(ask, MAP), new RegExp(`What others don’t see yet: most people think “${MOST}”, and this business believes “${INSTEAD}”\\. Why: They save forty recipes`));
  assert.match(last(ask, MAP), new RegExp(`## What others don’t see\\n- Most people think — ${MOST}\\n- We believe — ${INSTEAD}\\n`), 'and so does the plan they read');
  assert.deepEqual(h.made.get('made-1').sheet.belief, { ...h.pve.root().belief, test: 'The week that is chosen for them takes less time to shop for.' });

  const { h: b, ask: say } = await working({ belief: true });
  connect(b);
  await run(b, say);
  assert.match(last(say, 'Wicked Problems analysis'), new RegExp(`Nobody knows yet who is right about this, and the business stands on it: most people think “${MOST}”, and this business believes “${INSTEAD}”\\.`));
  const p = last(say, TEST);
  assert.match(p, /A test that shows it is worth more than one that makes something a little better/);
  assert.match(p, /\n- belief: true when version B follows from what this business believes, and the control from what most people think or from what everyone gets now\./);
  assert.match(p, /"belief": true, "title"/);
  assert.match(last(say, 'Task: vote.'), new RegExp(`It shows who is right: most people think “${MOST}”, and this business believes “${INSTEAD}”\\. What follows from that belief: version B\\.`));
  assert.deepEqual(b.experiments.get('exp-1').sees, { most: MOST, instead: INSTEAD, versions: ['B'] });
  readable(b, 'a test that shows who is right');
});

test('a pit stop holds it against the facts, and can change it', async () => {
  const { h, ask } = await atPitStop({ belief: true });
  const p = last(ask, '"advice": "go_on"');
  assert.match(p, new RegExp(`Hold what this business believes against the facts too: most people think “${MOST}”, and this business believes “${INSTEAD}”\\. What people did shows that it is so\\.`), 'the first test was won by the version that follows from it');
  assert.match(p, new RegExp(`- Most people think “${MOST}”, and this business believes`), 'among the facts');
  assert.match(p, /field is title, request, problem, belief, deliver, direction or howToCheck\. The value of belief is \{"most"/);
  assert.equal(h.edge.now().so.is, 'yes');
  readable(h, 'at the pit stop');
});

test('a business without one is asked nothing new', async () => {
  const { h, ask } = await atPitStop();
  assert.equal(h.edge.now(), null);
  for (const c of ask.calls.filter(x => !x.includes(TALK))) assert.doesNotMatch(c, /others don’t see|this business believes|"belief"|undefined/);
  assert.equal(h.experiments.get('exp-1').sees, undefined);
  assert.doesNotMatch(h.pve.markdown('business'), /others don’t see/i);
  assert.ok(!todo(h).some(x => /belie/.test(x.text)));
});
