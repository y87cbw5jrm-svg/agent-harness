/* What others don't see, in the words of the page: the same belief in the plan, on an idea, in a meeting, in a test, at a
   pit stop and in the story of the business. The owner reads who is right only when people showed it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { agree, appState, believes, interviewTurn, nextStep, run, startBusiness, todo } from '../app/agents.js';
import { beliefView, changeView, edgeNow, madeView, meetingView, planCopy, planView, refusalText, stopView, story, testView } from '../app/words.js';
import { atPitStop, clock, connect, readable, working } from './business.js';

const MOST = 'Families want more recipes to choose from', INSTEAD = 'They are tired of choosing', PAIR = { most: MOST, instead: INSTEAD };
const LIST = 'People walk back and forth, because their list isn’t in the order of the shop';
const zero = async (faults, now) => { const { h, ask } = await working({ budget: 0, ...faults }, now); h.workflow.use(OWNER, 'zero'); await run(h, ask); return { h, ask }; };
const told = (h, n = 1) => story(h, { limit: n }).map(e => [e.text, e.detail || '', e.tone || '']);
const others = (h, is = 'yes') => h.edge.found(OWNER, 'others', { is, source: 'Five parents at school. Four want more choice.' });

test('the plan says it, with how far it is known, and so does the copy of it', async () => {
  const { h } = await working({ belief: true });
  const { belief } = planView(h);
  assert.deepEqual([belief.most, belief.instead, belief.others, belief.so, belief.corner, belief.left], [MOST, INSTEAD, null, null, '', ['others', 'so']]);
  assert.match(planCopy(h), /\n## The problem it solves\n[^\n]+\n\n## What others don’t see\n- Most people think: Families want more recipes to choose from\n- You believe: They are tired of choosing\n- Why you think so: They save forty recipes and cook the same five\.\n- Who feels it already: parents who gave up on every recipe app\n- What shows who is right: [^\n]+\n- So far: nobody checked yet whether most people think that, or whether they are wrong\.\n/);
  others(h);
  h.edge.found(OWNER, 'so', { is: 'yes', source: 'They cooked more often when the week was chosen for them.' });
  assert.match(planCopy(h), /- Do most people think that: yes\. Five parents at school\. Four want more choice\.\n- Are they wrong: yes\. They cooked more often when the week was chosen for them\.\n- So far: most people think that, and they are wrong: this is your edge\.\n/);
  readable(h, 'an edge');
  const plain = (await working()).h;
  assert.equal(planView(plain).belief, null);
  assert.doesNotMatch(planCopy(plain), /others don’t see/i, 'a plan without one reads as it did');
});

test('a change to it reads as what it was and what it becomes', async () => {
  const { h } = await working({ belief: true }), doc = h.pve.root();
  const change = value => { const { title, was, now } = changeView(h, { op: 'set', field: 'belief', value }, doc); return { title, was, now }; };
  assert.deepEqual(change({ ...PAIR, instead: 'They have no time to cook' }), {
    title: 'Change what others don’t see',
    was: [`Most people think: ${MOST}`, `You believe: ${INSTEAD}`, 'Why you think so: They save forty recipes and cook the same five.', 'Who feels it already: parents who gave up on every recipe app', `What shows who is right: ${doc.belief.test}`],
    now: [`Most people think: ${MOST}`, 'You believe: They have no time to cook'],
  });
  assert.deepEqual(change(null).now, [], 'taken out');
});

test('the owner writes it down or takes it out, and the plan and the story say so', async () => {
  const { h } = await working(), v = h.pve.root().version, last = () => { const { kind, title, summary } = appState(h).log.at(-1); return [kind, title, summary]; };
  const x = believes(h, PAIR);
  assert.deepEqual([x.instead, h.pve.root().belief, h.pve.root().version], [INSTEAD, PAIR, v + 1]);
  assert.deepEqual(last(), ['pve', 'You wrote down what others don’t see', `Most people think “${MOST}”, and you believe “${INSTEAD}”. It stays a guess until people show who is right.`]);
  assert.deepEqual(told(h), [[`You wrote down what others don’t see: “${INSTEAD}”`, `Most people think “${MOST}”.`, '']], 'once, although the plan has a new version too');
  believes(h, PAIR);
  assert.equal(h.pve.root().version, v + 1, 'the same words change nothing');
  assert.throws(() => believes(h, { most: MOST }), /^HarnessError: Say what you believe instead\.$/);
  believes(h, null);
  assert.deepEqual([edgeNow(h), last()[1], told(h)[0][0]], [null, 'You took out what others don’t see', 'You took out what others don’t see']);
  readable(h, 'taken out');
});

test('what the owner finds out reads as what it says, and only both together are an edge', async () => {
  const at = async (...found) => {
    const now = clock(), { h } = await working({ belief: true }, now);
    for (const [which, is, source = 'They cooked the same five.'] of found) { now.add(60000); h.edge.found(OWNER, which, { is, source }); }
    readable(h, JSON.stringify(found));
    return told(h)[0];
  };
  assert.deepEqual(await at(['others', 'yes', 'Four of five parents.']), [`Most people do think “${MOST}”`, 'Four of five parents.', '']);
  assert.deepEqual(await at(['others', 'no', 'All five were tired of it']), [`Most people see it your way: “${INSTEAD}”`, 'All five were tired of it. So everybody can do the same.', 'bad']);
  assert.deepEqual(await at(['so', 'yes']), [`You found out that it is so: “${INSTEAD}”`, 'They cooked the same five.', 'good']);
  assert.deepEqual(await at(['so', 'no']), [`You found out that it isn’t so: “${INSTEAD}”`, 'They cooked the same five.', 'bad']);
  assert.deepEqual(await at(['others', 'yes'], ['so', 'yes']), [`You have an edge: “${INSTEAD}”`, 'What people did shows it. They cooked the same five.', 'good']);
  assert.deepEqual(await at(['so', 'yes'], ['others', 'yes', 'Four of five.']), [`You have an edge: “${INSTEAD}”`, 'Most people do think otherwise. Four of five.', 'good']);
  assert.deepEqual(await at(['others', 'yes'], ['others', 'guess', '']), [`Nobody knows after all whether most people think “${MOST}”`, '', '']);
  const { h } = await working({ belief: true });
  h.edge.heard(OWNER, 'I thought it was just me');
  assert.deepEqual(told(h), [['Somebody sees it too: “I thought it was just me”', '', '']]);
});

test('an idea says it in the meeting and on its own page, and trying it shows who is right', async () => {
  const { h } = await zero();
  assert.match(meetingView(h, h.meeting.all()[0].id).proposals.find(p => p.chosen).text, new RegExp(`^A list in any order → One walk through the shop\\. Most people think “Shopping takes long because the shop is big and busy”, and this idea says “${LIST}”\\. What people get back: `));
  const at = () => { const { others: o, so, corner } = madeView(h, 'made-1').sheet.belief; return [o, so, corner]; };
  assert.deepEqual(at(), [null, null, '']);
  h.made.use(OWNER, 'made-1');
  assert.deepEqual(h.edge.underWay(h.made.get('made-1').sheet.belief), { made: 'made-1', title: 'The list in the order of the shop' });
  h.made.tried(OWNER, 'made-1', { before: 40, after: 30 });
  const [o, so, corner] = at();
  assert.deepEqual([o, so.is, so.title, corner], [null, 'yes', 'The list in the order of the shop', '']);
  assert.match(so.text, /^From 40 to 30: 25% less\. It holds/);
  assert.match(told(h)[0][1], new RegExp(`It holds.* That shows it is so: “${LIST}”\\.$`));
  assert.equal(edgeNow(h).from, 'made-1');
  readable(h, 'an idea that shows who is right');

  const { h: b } = await zero();
  b.made.use(OWNER, 'made-1');
  b.made.tried(OWNER, 'made-1', { before: 40, after: 39 });
  assert.match(told(b)[0][1], / So most people were right: “Shopping takes long because the shop is big and busy”\.$/);
  assert.equal(madeView(b, 'made-1').sheet.belief.corner, 'wrong');
  readable(b, 'an idea that shows that most people are right');
});

test('a test says beforehand when it shows who is right, and afterwards what it showed', async () => {
  const { h, ask } = await working({ belief: true });
  connect(h);
  await run(h, ask);
  const rule = 'When version B wins, you are right. When version A does clearly better, most people are. Anything else says nothing about it.';
  assert.deepEqual(testView(h, 'exp-1').sees, { ...PAIR, team: false, so: null, ended: false, rule, result: 'This test didn’t show who is right.' });
  assert.deepEqual(h.edge.underWay(h.pve.root().belief), { test: 'exp-1', title: 'A guided first week' });
  assert.equal(testView((await atPitStop()).h, 'exp-1').sees, null, 'a test about something else says nothing about it');

  const ended = async share => (await atPitStop({ belief: true }, { share })).h;
  const won = await ended({ A: 0.08, B: 0.14 }), s = testView(won, 'exp-1').sees;
  assert.deepEqual([s.so, s.ended, s.result], [{ is: 'yes' }, true, 'This test shows that you are right.']);
  assert.equal(won.edge.underWay(won.pve.root().belief), null, 'it has ended');
  assert.match(edgeNow(won).so.text, /^Version B won: [\d.]+ paying customers for every 100 trials, against [\d.]+ for version A\./, 'in words, and not the way the harness writes it down');
  assert.match(story(won, { limit: 200 }).find(e => /is finished$/.test(e.text)).detail, / This test shows that you are right\.$/);
  const stop = stopView(won, won.made.latest('pitstop'));
  assert.match(stop.plan.small, new RegExp(`What people did shows that “${INSTEAD}” is so\\. Nobody knows yet whether others see it too\\.`));
  const lost = await ended({ A: 0.14, B: 0.08 });
  assert.deepEqual([testView(lost, 'exp-1').sees.result, edgeNow(lost).corner], ['This test shows that most people are right.', 'wrong']);
  assert.match(stopView(lost, lost.made.latest('pitstop')).plan.small, new RegExp(`It turned out not to be so that “${INSTEAD}”\\.`));
  readable(lost, 'a test that shows that most people are right');
});

test('what the harness sends back about it reads as what was missing', async () => {
  const { h } = await working();
  const says = {
    'Say in belief what most people think about this problem that isn’t so, and why this change is there for the taking because of it: belief: { most, instead, saw, who, test }.': 'It doesn’t say what most people get wrong about this, or that there is nothing.',
    'Say in belief.most what most people think about this problem, the way they would say it themselves.': 'It doesn’t say what most people think, and what is so instead.',
    'Say in belief.instead how it really is, by what you saw.': 'It doesn’t say what most people think, and what is so instead.',
    'Say in belief.saw what you saw that doesn’t fit what most people think. Without that it is only disagreeing.': 'It doesn’t say what somebody saw that most people miss.',
    'Say in belief.test what people do when it is so, and what you see when most people are right. Without that nobody can find out who is right.': 'It doesn’t say how anybody finds out who is right.',
    'What others don’t see comes as belief: { most, instead, saw, who, test }, or as null when there is nothing.': 'What others don’t see isn’t in the form that the team can read.',
    'The plan doesn’t say yet what others don’t see, so write it out: belief: { most, instead, saw, who, test }.': 'It points at the plan for what others don’t see, and the plan doesn’t say that yet.',
  };
  for (const [refusal, text] of Object.entries(says)) assert.equal(refusalText(h, refusal), `The harness says: “${text}”`);
});

test('the page asks for it once: not again when Claude asked it in the talk', async () => {
  const h = new Harness({ store: new MemoryStore(), now: clock() }), { h: whole } = await working();
  const { title, request, problem, deliver, wishes, requirements, constraints, preferences } = whole.pve.root(), plan = { title, request, problem, deliver, wishes, requirements, constraints, preferences };
  const talk = async (...pves) => { startBusiness(h, 'A weekly meal-planning app for busy families.'); const left = [...pves]; for (const _ of pves) await interviewTurn(h, async () => ({ reply: 'Is this right?', suggestions: [], ready: true, language: 'English', pve: left.shift() }), 'Go on.'); agree(h); return appState(h).edgeLater; };
  assert.equal(await talk(plan, { ...plan, belief: null }), true);
  assert.equal(appState(whole).edgeLater, undefined, 'in a talk that never came to it, the page still can');
  assert.equal(beliefView(whole, null), null);
  assert.ok(!todo(whole).some(x => /belie/.test(x.text)) && nextStep(whole));
});
