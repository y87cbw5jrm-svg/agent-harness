/* The app's team and the owner's workflow: whichever steps are plugged in, the agents take the next one
   that has work, wait where the owner said they should, and build on what earlier steps made. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { appState, agree, interviewTurn, nextStep, questionsAhead, reopen, retryWork, run, todo } from '../app/agents.js';
import { fakeClaude } from './fake-claude.js';
import { agreed, clock, connect, working } from './business.js';

const MEETING = ['draft', 'vote', 'estimate', 'talk', 'reestimate'];
/** A business that has agreed on its plan, with these steps plugged in. */
const having = async (steps, faults, now) => {
  const { h, ask } = await working(faults, now);
  h.workflow.use(OWNER, typeof steps === 'string' ? steps : { format: 'agent-harness/workflow@1', steps });
  return { h, ask };
};
/* The ready-made funnel from its second step on: finding out whom to capture first has tests of its own, in
   beachhead-team.test.js. */
const FUNNEL = ['funnel', 'understand', 'test', 'lookback', 'growth'];
const last = (ask, marker) => ask.calls.filter(c => c.includes(marker)).at(-1);
const yes = h => h.made.use(OWNER, todo(h).find(x => x.kind === 'made').id);

test('a new business: the team goes through the steps in the owner’s order, and each builds on the ones before', async () => {
  const { h, ask } = await having('new-business');
  assert.equal(questionsAhead(h), 30, 'two meetings of three agents, up to the first yes');
  let r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['team', ...MEETING, ...MEETING], 'the customers, and then the offer');
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'made', made: 'made-2', step: 'offer' });
  assert.equal(h.made.get('made-1').status, 'in_use');
  assert.equal(h.made.get('made-2').title, 'Seven dinners, five minutes');
  assert.deepEqual(todo(h).map(x => [x.kind, x.id, x.step]), [['made', 'made-2', 'offer']]);
  const offer = last(ask, 'Task: make your own version of “The offer”');
  assert.match(offer, /in this order: Your customers → The offer → The page → Test with real people\. Beside them: Watch for growth\./);
  assert.match(offer, /What the team made in earlier steps, and works from:\nmade-1 “Two busy parents” \(Your customers\):\n- Who they are: Parents who both work/);
  assert.match(offer, /Customers will read it: use their words\. No urgency or scarcity/);
  assert.match(offer, /"parts": \[\{"name": "What you get", "text": "\.\.\."\}, \{"name": "Who it is for"/);

  /* The owner wants something else: the team makes it again, with the owner's words. */
  h.made.back(OWNER, 'made-2', 'Say that it works for children who are picky.');
  assert.deepEqual(nextStep(h).call, { work: 'make', subject: 'offer' });
  r = await run(h, ask);
  assert.deepEqual([r.done.length, r.waiting.made], [5, 'made-3']);
  assert.match(last(ask, 'Task: make your own version of “The offer”'), /The owner sent it back and asks for this change, so do what the owner asks: "Say that it works for children who are picky\."/);
  yes(h);

  /* The page, and then a test: without the step that understands the business, straight from the plan. */
  r = await run(h, ask);
  assert.deepEqual([r.done.length, r.waiting.step], [5, 'pages']);
  yes(h);
  assert.equal(questionsAhead(h), 15);
  r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), MEETING);
  const design = last(ask, 'design one A/B test');
  assert.match(design, /The owner wants tests straight from the plan, without an analysis first/);
  assert.match(design, /made-4 “The week, already planned” \(The page\)/);
  assert.doesNotMatch(design, /"explanation": "E1"/);
  const exp = h.experiments.get('exp-1');
  assert.deepEqual([exp.status, exp.analysis, h.store.all('analysis').length], ['draft', null, 0]);
  assert.ok(todo(h).some(x => x.kind === 'data'));
  assert.equal(ask.analyses(), 0);
});

test('the marketing and sales funnel comes first, the test follows, and after it the team looks back', async () => {
  const now = clock();
  const { h, ask } = await having(FUNNEL, {}, now);
  let r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['team', ...MEETING, ...MEETING, ...MEETING], 'the funnel, what is going on, and the test');
  assert.match(last(ask, 'Wicked Problems analysis'), /- The weakest stage, and what to test there: The first small step/);
  assert.equal(h.experiments.get('exp-1').explanation, 'E1');
  connect(h);
  await run(h, ask);
  h.approvals.decide(OWNER, todo(h).find(x => x.kind === 'approval').id, 'approve');
  assert.deepEqual(nextStep(h), { kind: 'wait', why: 'owner' });
  h.experiments.abort(OWNER, 'exp-1', 'Enough seen.');
  assert.deepEqual(nextStep(h).call, { work: 'make', subject: 'lookback' });
  r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), [...MEETING, ...MEETING, 'launch'], 'the look back, and then the next test');
  assert.deepEqual(h.made.inUse().map(m => m.step), ['funnel', 'lookback']);
  assert.match(last(ask, 'design one A/B test'), /made-2 “A finished example works” \(Look back\)/);
  assert.equal(h.store.all('experiment').length, 2);
});

test('a content plan comes back every week, and is never mistaken for a team that can’t decide', async () => {
  const now = clock();
  const { h, ask } = await having(['customers', { step: 'content', ask: false }], {}, now);
  let r = await run(h, ask);
  assert.equal(r.done.length, 11);
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'later', step: 'content', next: '2027-03-08' });
  assert.deepEqual(todo(h), [], 'nothing waits for the owner');
  assert.equal(questionsAhead(h), 0);
  for (let week = 1; week <= 3; week++) {
    now.add(7 * 86400000);
    r = await run(h, ask);
    assert.deepEqual(r.done.map(d => d.kind), MEETING, `week ${week + 1}`);
  }
  assert.match(last(ask, 'Task: make your own version of “Content plan”'), /The last one, which yours replaces:\nmade-4 “Back to school” \(Content plan\):/);
  assert.equal(h.made.list({ step: 'content', status: 'in_use' }).length, 1);
  /* With nothing that comes back, the team is done, and says so. */
  h.workflow.set(OWNER, 'content', { repeat: 'once' });
  assert.deepEqual(nextStep(h), { kind: 'wait', why: 'done' });
  assert.deepEqual(todo(h).map(x => x.kind), ['done']);
});

test('what customers will read can’t push them: the harness refuses it, and the agent writes it again', async () => {
  const { h, ask } = await having(['pages'], { urgentStep: true });
  const statuses = [];
  await run(h, ask, { onStatus: s => statuses.push(s) });
  assert.ok(statuses.some(s => /The harness refused an answer: It says "only 3 left"\./.test(s)));
  assert.doesNotMatch(JSON.stringify(h.made.get('made-1')), /Hurry/);
});

test('the owner changes the workflow while the team is on it: the team goes on with what is plugged in', async () => {
  const { h, ask } = await having(FUNNEL);
  await run(h, ask, { max: 3 });
  assert.equal(nextStep(h).kind, 'estimate');
  h.workflow.unplug(OWNER, 'funnel');
  assert.deepEqual(nextStep(h).call, { work: 'analysis', subject: '' });
  h.workflow.unplug(OWNER, 'understand');
  assert.deepEqual(nextStep(h).call, { work: 'experiment', subject: '' });
  /* Taken out twice and plugged in again: the team never failed to decide, so nothing waits for the owner. */
  for (let i = 0; i < 3; i++) {
    h.workflow.plug(OWNER, 'funnel');
    await run(h, ask, { max: 1 });
    h.workflow.unplug(OWNER, 'funnel');
  }
  h.workflow.plug(OWNER, 'funnel');
  assert.deepEqual(nextStep(h).call, { work: 'make', subject: 'funnel' });
  /* The owner writes it instead. */
  h.made.save(OWNER, 'funnel', { title: 'Mine', parts: h.workflow.step('funnel').parts.map(name => ({ name, text: 'My words.' })), serves: [] });
  const r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), MEETING);
  assert.match(last(ask, 'design one A/B test'), /made-1 “Mine” \(Marketing and sales funnel\):\n- How people find you: My words\./);
});

test('something the team can’t agree on waits for the owner, like any other decision', async () => {
  const { h, ask } = await having('new-business', { passMake: 2 });
  let r = await run(h, ask);
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'stuck', work: 'make', subject: 'customers' });
  const x = todo(h).find(t => t.kind === 'stuck');
  assert.deepEqual([x.id, x.tries], ['make:customers', 2]);
  retryWork(h, x.id);
  r = await run(h, ask);
  assert.equal(r.waiting.why, 'made');
});

test('without tests, growth still gets its research, and nothing else does', async () => {
  const { h, ask } = await having('content');
  await run(h, ask);
  h.understand.addFinding('system', { kind: 'observation', summary: 'Something else.' });
  assert.equal(nextStep(h).why, 'made');
  h.understand.addFinding('system', { kind: 'growth', summary: 'More people come by themselves.', data: { growth: 'growth-1' } });
  assert.deepEqual(nextStep(h).call, { work: 'analysis', subject: 'finding-2' });
});

test('the interview proposes steps with the plan; what the owner chose stays', async () => {
  const own = { name: 'Recipe of the week', task: 'Write one recipe families can cook in 20 minutes.', parts: ['The recipe'], repeat: 'week', ask: true, seen: true };
  const ask = fakeClaude({ steps: ['customers', 'no-such-step', own, 'test', 'growth', 'test'] });
  const h = await agreed(ask);
  assert.match(ask.calls[0], /The team works through steps, like building blocks[\s\S]*- funnel: Marketing and sales funnel\. The way from never having heard of you to buying/);
  assert.match(ask.calls[0], /"steps": \["understand", "test", "growth"\]/);
  assert.equal(h.workflow.get().set, 'test-and-learn', 'nothing was proposed yet');
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  assert.deepEqual(h.workflow.get().steps.map(s => s.name), ['Your customers', 'Recipe of the week', 'Test with real people', 'Watch for growth'], 'a step it can’t read, or names twice, is passed over');
  assert.match(ask.calls[1], /The steps so far: \["understand","test","growth"\]/);
  await interviewTurn(h, ask, 'And a bit shorter.');
  assert.equal(h.store.all('step').filter(s => !s.gone).length, 1, 'the same step again is the same step');
  h.workflow.unplug(OWNER, 'customers');
  await interviewTurn(h, ask, 'Fine like this.');
  assert.deepEqual(h.workflow.get().steps.map(s => s.id), ['own-1', 'test', 'growth'], 'the owner’s choice counts');
  assert.doesNotMatch(ask.calls.at(-1), /"steps":/);
  agree(h);
  reopen(h);
  await interviewTurn(h, ask, 'Change the price.');
  assert.doesNotMatch(ask.calls.at(-1), /The steps there are/);
  assert.deepEqual(appState(h).problems, []);
});
