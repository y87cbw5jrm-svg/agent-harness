/* The plan in the app, from the problem to the pit stop: what the talk with the owner starts from, what
   customers want and how anyone knows, what the owner finds out and checks, and what becomes of the team's
   advice. The page itself is tested in app-plan.test.js, and the core in pve.test.js and pitstop.test.js. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { PIT_STOP } from '../src/pitstop.js';
import { appState, agree, interviewTurn, keepPlan, reopen, run, startBusiness, todo } from '../app/agents.js';
import { planView, planCopy, thinView, standsNow, detailsView, madeView, stepsNow, story, whereText, flowView, todoView, habit, meetingView, plain } from '../app/words.js';
import { fakeClaude } from './fake-claude.js';
import { agreed, working, atPitStop, readable, clock } from './business.js';

const root = h => h.pve.root();
const byRef = (h, id) => standsNow(h).get(`business:${id}`);
const last = (h, n = 1) => story(h, { limit: n }).map(e => e.text);

test('the talk works from the problem and what customers want to what must hold, and leaves the details for last', async () => {
  const { h, ask } = await working();
  const [first] = ask.inputs[0];
  const says = first.content || first;
  assert.match(says, /1\. The problem: [\s\S]*2\. What others don't see, right after the problem[\s\S]*3\. The customers: [\s\S]*4\. What must hold: [\s\S]*5\. What to improve first[\s\S]*6\. The details, last/);
  assert.match(says, /The owner isn't the customer/);
  assert.match(says, /never write down a guess as something customers said/);
  const p = root(h);
  assert.match(p.problem, /^Parents who both work decide at six/);
  assert.deepEqual(p.wishes.map(w => [w.id, w.importance, w.known, w.source || '']), [['W1', 'high', 'guess', ''], ['W2', 'normal', 'heard', 'Three parents at school']]);
  assert.deepEqual([...p.requirements, ...p.constraints, ...p.preferences].map(x => [x.id, x.from]), [['R1', ['W2', 'owner']], ['R2', ['owner', 'law']], ['C1', ['owner']], ['P1', ['W1']]]);
  assert.match(appState(h).log.at(-1).summary, /^2 customer wishes, 2 requirements, 1 constraint/);
});

test('the plan says what customers want, how anyone knows, and who asks for each thing in it', async () => {
  const { h } = await working();
  const v = planView(h);
  assert.deepEqual(v.wishes, [
    { id: 'W1', text: 'I don’t want to think about dinner at six.', who: '', matters: 'Matters most', known: 'guess', label: 'Still a guess', tone: '', source: '' },
    { id: 'W2', text: 'I want to stop whenever I like.', who: 'Parents who tried a planner before', matters: '', known: 'heard', label: 'They said so', tone: 'good', source: 'Three parents at school' },
  ]);
  assert.deepEqual([...v.must, ...v.limits, ...v.better].map(x => x.asked), [
    'Customers ask for it: “I want to stop whenever I like”. You ask for it too.', 'You and the law ask for it.', 'You ask for it.', 'Customers ask for it: “I don’t want to think about dinner at six”.',
  ]);
  assert.deepEqual(thinView(h), [{ kind: 'guess', text: '1 of the 2 things customers want is still a guess. Ask a few of them, and fill in here what they said.' }]);
  assert.match(planCopy(h), /## The problem it solves\nParents who both work[^\n]*\n\n## What customers want\n- I don’t want to think about dinner at six\.\n {2}Matters most\. Still a guess\.\n- I want to stop whenever I like\. \(Parents who tried a planner before\)\n {2}They said so: Three parents at school\.\n\n## Must always be true/);
});

test('what isn’t part of the plan and what can go wrong come out of the talk, and stay until the owner changes them', async () => {
  const { h } = await working();
  const v = planView(h);
  assert.deepEqual(v.not, ['Delivering groceries.', 'Advice for people on a diet from a doctor.']);
  assert.deepEqual(v.risks, [{ risk: 'Families stop after the first week, because planning feels like work.', measure: 'The first plan is ready within five minutes.' }, { risk: 'Too few people try it to learn anything.', measure: 'Start with parents at two schools nearby.' }]);
  assert.match(planCopy(h), /\n## What isn’t part of it\n- Delivering groceries\.\n[^#]*\n## What can go wrong\n- Families stop after the first week, because planning feels like work\.\n {2}The first plan is ready within five minutes\.\n/);

  /* Claude changes the plan: once without a word about them, and once with others, written down loosely. */
  const says = change => { const ask = fakeClaude({ budget: 200 }); return async (...a) => { const r = await ask(...a); if (r.pve) change(r.pve); return r; }; };
  const talk = async (ask, text) => { reopen(h); await interviewTurn(h, ask, text); agree(h); return planView(h); };
  const same = await talk(says(d => { delete d.boundaries; delete d.risks; }), 'We can spend a little more on ads.');
  assert.deepEqual([root(h).version, same.not, same.risks], [2, v.not, v.risks]);
  const next = await talk(says(d => { d.boundaries = ['Recipes for restaurants.', '']; d.risks = ['A big shop copies it.', { text: 'It costs too much.', measure: '' }]; }), 'We do deliver groceries.');
  assert.deepEqual([next.not, next.risks], [['Recipes for restaurants.'], [{ risk: 'A big shop copies it.', measure: '' }, { risk: 'It costs too much.', measure: '' }]]);
  const none = await talk(says(d => { d.boundaries = []; d.risks = []; }), 'Leave those out.');
  assert.deepEqual([none.not, none.risks], [[], []]);
  assert.doesNotMatch(planCopy(h), /isn’t part of it|can go wrong/);
  readable(h, 'a plan without them');
});

test('a plan a model writes down loosely keeps what it says, and nothing it can’t know', async () => {
  const { h, ask } = await working({ loose: true });
  const p = root(h);
  assert.deepEqual(p.wishes.map(w => [w.id, w.text, w.importance, w.known]), [
    ['W1', 'I don’t want to think about dinner at six.', 'high', 'guess'], ['W2', 'I want to stop whenever I like.', 'normal', 'heard'],
    ['W3', 'I want to eat what is in season.', 'normal', 'guess'],
  ], 'an id used twice, one that is missing, and “heard” without who said it');
  assert.deepEqual(p.requirements.map(x => x.from), [['W1', 'owner'], ['law']], 'a wish that isn’t there asks for nothing');
  readable(h, 'a loose plan');

  /* The advice of a pit stop comes in as loosely, and means the same. */
  const loose = await atPitStop({ loose: true, pit: 'change' }), neat = await atPitStop({ pit: 'change' });
  const meant = x => x.stop.review.changes.map(c => [c.why, c.change]);
  assert.equal(loose.stop.review.advice, 'change');
  assert.deepEqual(meant(loose), meant(neat));
  assert.ok(ask.calls.length);
});

test('a plan from before there were wishes reads as it did', async () => {
  const h = new Harness({ store: new MemoryStore(), now: clock() });
  startBusiness(h, 'A weekly meal-planning app for busy families.');
  const plain = { reply: 'Here it is.', ready: true, language: 'English', metricNames: {}, pve: {
    title: 'Weekly meal planner', deliver: { deliverable: 'A meal planner', audience: 'Busy families', outcome: 'They plan a week in minutes' },
    requirements: [{ text: 'People who pay stay glad they did.', check: 'Refunds, every week.', metric: 'refunds/paid <= 5%' }],
    constraints: [{ text: 'Advertising costs at most €150 a day.', metric: 'daily_spend <= 150' }], preferences: [{ text: 'More trial users pay.', metric: 'paid/trial: increase' }],
  } };
  await interviewTurn(h, async () => plain, '');
  agree(h);
  const v = planView(h);
  assert.deepEqual([v.problem, v.wishes, [...v.must, ...v.limits, ...v.better].map(x => x.asked)], ['', [], ['', '', '']]);
  assert.deepEqual(thinView(h).map(x => x.kind), ['problem', 'wishes'], 'only what it could still say');
  assert.doesNotMatch(planCopy(h), /problem|What customers want|ask for it/i);
  await run(h, fakeClaude(), { max: 30 });
  readable(h, 'an older plan');
});

test('what the owner finds out about a wish goes into the plan, and a wish that isn’t so goes out', async () => {
  const { h, ask } = await working();
  h.pve.foundOut(OWNER, 'business', 'W1', { known: 'heard', source: 'Four of the five parents I asked' });
  assert.deepEqual(planView(h).wishes[0], { id: 'W1', text: 'I don’t want to think about dinner at six.', who: '', matters: 'Matters most', known: 'heard', label: 'They said so', tone: 'good', source: 'Four of the five parents I asked' });
  assert.deepEqual(thinView(h), []);
  assert.deepEqual(last(h), ['Customers told you that they want this: “I don’t want to think about dinner at six”']);
  await run(h, ask, { max: 1 });
  h.pve.foundOut(OWNER, 'business', 'W2', { known: 'no' });
  assert.equal(last(h)[0], 'You found out that customers don’t want this: “I want to stop whenever I like”');
  assert.deepEqual(planView(h).must[0].asked, 'You ask for it.', 'what customers no longer ask for, the owner still does');
  readable(h, 'what was found out');
});

test('what the team made is out of date when the plan asks for something else, not when more is known', async () => {
  const { h, ask } = await working({ steps: ['offer', 'test'] });
  await run(h, ask);
  const [m] = h.made.list({ step: 'offer' }), stale = () => madeView(h, m.id).stale;
  h.made.use(OWNER, m.id);
  assert.equal(stale(), false);
  h.pve.foundOut(OWNER, 'business', 'W1', { known: 'heard', source: 'Four of the five parents I asked' });
  assert.deepEqual([root(h).version, stale()], [2, false], 'the plan has a new version, and asks for the same');
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'requirements', item: { text: 'Every question gets an answer within a day.', check: 'Look at ten questions.' } } });
  assert.equal(stale(), true);
});

test('what no number shows is as good as the owner’s last check', async () => {
  const { h } = await working();
  assert.deepEqual([byRef(h, 'R2').label, byRef(h, 'R2').now, byRef(h, 'R2').byHand], ['Nobody knows yet', 'Nobody has checked it yet.', true]);
  h.tasks.checked(OWNER, 'business:R2', { holds: true, saw: 'I read every page out loud. Nothing hurries anyone.' });
  assert.deepEqual([byRef(h, 'R2').label, byRef(h, 'R2').now], ['It holds', 'Checked today: I read every page out loud. Nothing hurries anyone.']);
  assert.deepEqual(last(h), ['You checked “Marketing is honest: no false urgency, hidden costs or pressure”: it holds']);
  h.tasks.checked(OWNER, 'business:R2', { holds: false, saw: 'The page says “only today”' });
  assert.deepEqual([byRef(h, 'R2').label, byRef(h, 'R2').tone, byRef(h, 'R2').now], ['It doesn’t hold', 'bad', 'Checked today: The page says “only today”.']);
  assert.equal(last(h)[0], 'You checked “Marketing is honest: no false urgency, hidden costs or pressure”: it doesn’t hold');
  readable(h, 'what was checked');
});

test('at a pit stop the team starts from the facts, and the owner reads three lines, the advice and what it changes', async () => {
  const { h, ask, stop } = await atPitStop({ pit: 'change' });
  const wrote = ask.calls.filter(c => c.includes('Task: make your own version of “Pit stop”'));
  assert.equal(wrote.length, 3, 'every agent wrote one');
  for (const c of wrote) {
    assert.match(c, /In the last 28 days €1,164\.00 came in and €0\.00 went out/);
    assert.match(c, /business:R1 \(refunds\/paid <= 5%\): holds/);
    assert.match(c, /Customer wish W1: still a guess/);
    assert.match(c, /What doesn't hold asks for better work, not for a looser limit/);
  }
  const votes = ask.calls.filter(c => c.includes('Task: vote.') && c.includes('The advice:'));
  assert.equal(votes.length, 3);
  assert.match(votes[0], /The advice: change the plan\.\n1\. [^\n]+ Why: Fewer than 3 of every 100 people/);
  assert.ok(ask.calls.some(c => c.includes('Task: round 1.') && c.includes('It only comes true if the owner decides what this draft advises')));

  assert.deepEqual(todo(h).filter(x => x.kind === 'pitstop').map(x => x.id), [stop.id]);
  assert.equal(whereText(h), 'Waits for you: the team advises you to change the plan');
  assert.deepEqual(stepsNow(h).filter(s => s.id === PIT_STOP).map(s => [s.label, s.tone, habit(s)]), [['You decide', 'you', 'Again after every test, and you decide.']]);
  assert.equal(flowView(h).at(-1).title, 'Decide how to go on');
  const v = madeView(h, stop.id);
  assert.deepEqual([v.label, v.tone, v.stop.advises], ['You decide', 'you', 'change the plan']);
  assert.deepEqual([v.stop.business, v.stop.plan, v.stop.team].map(x => [x.big, x.small]), [
    ['€1,164 profit', 'In four weeks. “Guided week” won the last test.'],
    ['What is known holds', '1 of the 4 things in it isn’t known yet. 1 of the 2 things customers want is still a guess.'],
    ['0 of 2 forecasts right', 'You said yes to everything they asked for.'],
  ]);
  assert.deepEqual(v.stop.changes, [
    { title: 'Change “People who pay stay glad they did”', was: ['Refunds: at most 5 for every 100 paying customers'], now: ['Refunds: at most 3 for every 100 paying customers'], why: 'Fewer than 3 of every 100 people wanted their money back, four weeks in a row.', fits: true, taken: null },
    { title: 'Add to what customers want', was: [], now: ['I want one shopping list for the whole week.', 'Matters most', 'They said so: Three customers who wrote in'], why: 'Three customers asked for it in the same week.', fits: true, taken: null },
  ]);
  readable(h, 'a pit stop that waits');
});

test('the owner takes over the changes they want, and what was changed can be read back', async () => {
  const { h, ask, stop } = await atPitStop({ pit: 'change' });
  h.made.decide(OWNER, stop.id, { what: 'change', changes: [1] });
  assert.deepEqual(root(h).wishes.map(w => [w.id, w.text]).at(-1), ['W3', 'I want one shopping list for the whole week.']);
  assert.equal(planView(h).must[0].measure, 'Refunds: at most 5 for every 100 paying customers', 'what wasn’t ticked stays as it was');
  const v = madeView(h, stop.id);
  assert.deepEqual([v.label, v.stop.changes.map(c => [c.taken, c.was])], ['You changed the plan', [[false, ['Refunds: at most 5 for every 100 paying customers']], [true, []]]]);
  assert.deepEqual(last(h), ['You changed the plan at the pit stop']);
  assert.equal(todo(h).filter(x => x.kind === 'pitstop').length, 0);
  assert.equal(whereText(h), 'The team can go on');
  readable(h, 'a pit stop where the plan was changed');
  await run(h, ask);
  assert.equal(todo(h).filter(x => x.kind === 'pitstop').length, 0, 'the next one comes after the next test');
  readable(h, 'after the pit stop');
});

test('going on and stopping read as what they are, and after a stop the owner can go on', async () => {
  const on = await atPitStop({ pit: 'go_on' });
  assert.equal(todoView(on.h, todo(on.h).find(x => x.kind === 'pitstop')).title, 'The team advises you to go on with the plan');
  on.h.made.decide(OWNER, on.stop.id, { what: 'go_on', note: 'Ask the five customers first.' });
  assert.deepEqual([madeView(on.h, on.stop.id).label, madeView(on.h, on.stop.id).stop.note, last(on.h)[0]], ['You went on', 'Ask the five customers first.', 'You decided at the pit stop to go on']);
  readable(on.h, 'a pit stop, and on');

  const off = await atPitStop({ pit: 'stop' }, { refunds: 0.09 });
  const v = madeView(off.h, off.stop.id);
  assert.deepEqual([v.stop.plan.tone, v.stop.plan.big, v.stop.stands[0].label, v.stop.stands[0].now], ['bad', '1 of 4 doesn’t hold', 'It doesn’t hold', '8.8 refunds for every 100 paying customers.']);
  assert.equal(v.stop.business.small, 'In four weeks. Nothing won the last test.', 'a version that breaks a limit doesn’t win');
  off.h.made.decide(OWNER, off.stop.id, { what: 'stop' });
  assert.equal(whereText(off.h), 'The project is closed', 'stopping at a pit stop is the end of the project');
  assert.equal(last(off.h)[0], 'You decided at the pit stop to stop');
  assert.equal(off.h.documents.latest('final').title, '€1,164 profit in 20 days', 'with the final report');
  readable(off.h, 'a pit stop, and stopped');
});

test('from a pit stop the owner can talk the plan over with Claude, and a plan that says something else is the decision', async () => {
  const { h, stop } = await atPitStop({ pit: 'change' });
  const ask = fakeClaude({ budget: 200 });
  reopen(h);
  const [turn] = appState(h).turns.slice(-1);
  assert.match(turn.text, /^The team advises you to change the plan\. Shall I make those changes/);
  assert.equal(turn.suggestions[0], 'Make all the changes the team advises');
  keepPlan(h);
  assert.equal(h.made.get(stop.id).status, 'waiting', 'leaving the plan as it was decides nothing');

  reopen(h);
  await interviewTurn(h, ask, 'Yes, and advertise a little more.');
  const [says] = ask.inputs[0];
  assert.match(says.content || says, /What has happened since the owner agreed on a plan[\s\S]*€1,164\.00 came in[\s\S]*The owner comes here from a pit stop[\s\S]*Ask more of ourselves on refunds/);
  agree(h);
  const v = madeView(h, stop.id);
  assert.deepEqual([v.label, v.stop.own, root(h).version], ['You changed the plan', true, 2]);
  assert.equal(todo(h).filter(x => x.kind === 'pitstop').length, 0);
  assert.deepEqual(v.stop.changes.map(c => c.taken), [false, false], 'the changes went in in the owner’s own words, not the team’s');
  readable(h, 'a plan changed in the owner’s own words');

  /* Agreeing on the same plan again changes nothing, so the pit stop still waits. */
  const same = await atPitStop({ pit: 'go_on' });
  reopen(same.h);
  assert.match(appState(same.h).turns.at(-1).text, /^The team advises you to go on with the plan as it is\./);
  await interviewTurn(same.h, same.ask, 'Leave it like this.');
  agree(same.h);
  assert.equal(same.h.made.get(same.stop.id).status, 'waiting');
});

test('what is settled by now is listed apart from the plan, and a meeting on a pit stop reads as one', async () => {
  const { h, stop } = await atPitStop({ pit: 'change' });
  assert.deepEqual(detailsView(h), [{ title: '“Guided week” won with real people', text: 'Make your first plan now: it takes three minutes.', to: ['tests', 'exp-1'] }]);
  assert.match(planCopy(h), /## Settled by now\n- “Guided week” won with real people: Make your first plan now/);
  const met = meetingView(h, madeView(h, stop.id).meeting);
  assert.equal(met.title, 'How to go on');
  assert.match(JSON.stringify(met), /The chance that you follow the advice/);
  assert.equal(plain(h, 'The team wrote no changes. Change the plan yourself, or go on with it as it is.'), 'The team wrote no changes. Change the plan yourself, or go on with it as it is.');
});
