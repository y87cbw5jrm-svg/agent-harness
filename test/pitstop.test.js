/* The pit stop: the PvE held against the owner's numbers, the team's advice with the changes written out,
   and the owner's decision, which is carried out at once and scores the team's forecast. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { SETS, LIBRARY } from '../src/workflow.js';
import { PIT_STOP, PIT_PARTS, MAX_CHANGES, numberLine } from '../src/pitstop.js';
import { workspace, meet, makes, version, readyTest, designTest, feed, DAY } from './helpers.js';

const refused = (fn, message, code) => assert.throws(fn, e => e.name === 'HarnessError' && message.test(e.message) && (!code || e.code === code), String(message));
const at = (clock, days) => new Date(Date.parse(clock.now()) + days * DAY).toISOString();
/** Counts on one day, `days` from now: { metric: value }. */
const count = (h, clock, days, counts, source = 'analytics') => h.data.ingest(OWNER, source,
  Object.entries(counts).map(([metric, value]) => ({ id: `${source} ${metric} ${at(clock, days)}`, at: at(clock, days), metric, value })));
const state = (h, id) => { const { ref, section, text, metric, ...rest } = h.pitstop.numbers().find(r => r.ref === `business:${id}`); return rest; };
const states = h => Object.fromEntries(h.pitstop.numbers().map(r => [r.ref.split(':')[1], r.state]));

/** A business that starts from wishes and has had one test, so its first pit stop is due. */
function due({ agents } = {}) {
  const { h, clock } = workspace({ agents });
  h.workflow.use(OWNER, 'wishes-first');
  h.workflow.unplug(OWNER, 'understand');
  for (const step of ['customers', 'offer', 'pages']) {
    const m = makes(h, step);
    if (m.status === 'waiting') h.made.use(OWNER, m.id);
  }
  const { id } = readyTest(h);
  h.experiments.launch('ana', id);
  h.approvals.decide(OWNER, h.approvals.list({ status: 'pending' })[0].id, 'approve');
  feed(h, id, { A: { paid: 0.04 }, B: { paid: 0.08 } }, { clock });
  return { h, clock, test: id };
}
/** The team's advice at the pit stop, waiting for the owner. */
const advised = (more = {}, options) => { const all = due(options); return { ...all, m: makes(all.h, PIT_STOP, more) }; };
const CHANGES = [
  { why: 'Refunds are at 0% and complaints ask for a softer limit on both.', change: { op: 'update', section: 'requirements', id: 'R1', item: { metric: 'refunds/paid <= 3%' } } },
  { why: 'Six of the people who stopped said so.', change: { op: 'add', section: 'wishes', item: { text: 'Shop only once a week.', known: 'heard', source: 'Six people who stopped' } } },
  { why: 'It follows from that wish.', change: { op: 'add', section: 'preferences', item: { text: 'More weeks with one trip to the shop.', from: ['W1'] } } },
];

test('without numbers nothing is taken for true: every item says what is missing', () => {
  const { h } = workspace();
  assert.deepEqual(states(h), { R1: 'unknown', R2: 'unknown', R3: 'unknown', C1: 'guarded', C2: 'unknown', P1: 'unknown', P2: 'unknown' });
  assert.deepEqual(state(h, 'R1'), { state: 'unknown', why: 'empty', missing: 'refunds' });
  assert.deepEqual(state(h, 'R2'), { state: 'unknown', why: 'unchecked' });
  assert.deepEqual(state(h, 'C1'), { state: 'guarded', by: 'budget' });
  assert.deepEqual(state(h, 'P2'), { state: 'unknown', why: 'unmeasured', missing: 'visit' });
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'preferences', item: { text: 'People enjoy it.' } } });
  assert.deepEqual(state(h, 'P3'), { state: 'unknown', why: 'no_number' });
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'constraints', item: { text: 'At most ten messages a week.', metric: 'messages <= 10' } } });
  assert.deepEqual(state(h, 'C3'), { state: 'unknown', why: 'by_hand' });
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'constraints', item: { text: 'Every page looks like it came from one hand.', ui: 'shadcn/ui, Lucide' } } });
  assert.deepEqual(state(h, 'C4'), { state: 'guarded', by: 'launch' });
  /* A source the owner switched off counts for nothing. */
  h.data.setSource(OWNER, 'analytics', { status: 'off' });
  assert.deepEqual(state(h, 'R1'), { state: 'unknown', why: 'unmeasured', missing: 'refunds' });
});

test('a limit holds, is close, or is broken, and how many people were counted decides which', () => {
  const see = (refunds, paid) => {
    const { h, clock } = workspace();
    count(h, clock, 0, { refunds, paid });
    return state(h, 'R1');
  };
  const { from, to, ...few } = see(1, 30);
  assert.deepEqual(few, { state: 'holds', x: 1, n: 30, value: 1 / 30, few: true });
  assert.deepEqual([from, to], ['2026-12-08', '2027-01-04']);
  assert.deepEqual([see(4, 120).state, see(4, 120).few], ['holds', undefined]);
  assert.equal(see(3, 30).state, 'close', 'over the limit, but 30 people is too few to say');
  assert.equal(see(20, 30).state, 'broken', 'so far over it that even 30 people are enough');
  assert.equal(see(9, 120).state, 'broken');
  assert.deepEqual(see(0, 0), { state: 'unknown', why: 'empty', missing: 'paid' });
  /* A limit from below, on people who saw a page. */
  const { h, clock } = workspace();
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'requirements', item: { text: 'Enough visitors try it.', check: 'Every week.', metric: 'trial >= 10%' } } });
  count(h, clock, 0, { exposures: 200, trial: 12 });
  assert.equal(state(h, 'R4').state, 'broken');
  count(h, clock, -1, { exposures: 200, trial: 60 });
  assert.equal(state(h, 'R4').state, 'holds');
});

test('a goal is held against the four weeks before, and chance is not progress', () => {
  const see = (then, now) => {
    const { h, clock } = workspace();
    if (then) count(h, clock, -40, { paid: then[0], trial: then[1] });
    count(h, clock, 0, { paid: now[0], trial: now[1] });
    return state(h, 'P1');
  };
  const { from, to, ...better } = see([40, 1000], [80, 1000]);
  assert.deepEqual(better, { state: 'better', was: 0.04, x: 80, n: 1000, value: 0.08 });
  assert.equal(see([80, 1000], [40, 1000]).state, 'worse');
  assert.equal(see([40, 1000], [44, 1000]).state, 'same');
  assert.deepEqual([see(null, [40, 1000]).state, see(null, [40, 1000]).was], ['first', undefined]);
  assert.equal(see([4, 100], [2, 20]).few, true);
  /* What should go down is better when it does. */
  const { h, clock } = workspace();
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'preferences', item: { text: 'Fewer complaints.', metric: 'complaints/paid: decrease' } } });
  count(h, clock, -40, { complaints: 80, paid: 1000 });
  count(h, clock, 0, { complaints: 40, paid: 1000 });
  assert.equal(state(h, 'P3').state, 'better');
});

test('an amount as a goal needs eight weeks of numbers, and counts and money each vary in their own way', () => {
  const { h, clock } = workspace();
  const goal = (text, metric) => h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'preferences', item: { text, metric } } });
  goal('More people who pay.', 'paid: increase');
  goal('More money comes in.', 'payment: increase');
  const pay = (days, n, value) => h.data.ingest(OWNER, 'payments', Array.from({ length: n }, (_, i) => ({ id: `${days} ${i}`, at: at(clock, days), metric: 'payment', value, currency: 'EUR', unit: `${days} ${i}` })));
  count(h, clock, 0, { paid: 150 });
  pay(0, 60, 10);
  assert.deepEqual([state(h, 'P3').state, state(h, 'P4').state], ['first', 'first'], 'nothing earlier to compare');
  count(h, clock, -30, { paid: 100 });
  pay(-30, 40, 10);
  assert.deepEqual([state(h, 'P3').state, state(h, 'P4').state], ['first', 'first'], 'the four weeks before are not all there');
  count(h, clock, -55, { paid: 0 });
  pay(-60, 1, 10);
  const people = state(h, 'P3'), money = state(h, 'P4');
  assert.deepEqual([people.state, people.was, people.value], ['better', 100, 150]);
  assert.deepEqual([money.state, money.was, money.value, money.money], ['better', 400, 600, true]);
  /* The same total in a few large payments says less. */
  const other = workspace();
  other.h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'preferences', item: { text: 'More money comes in.', metric: 'payment: increase' } } });
  other.h.data.ingest(OWNER, 'payments', [[-60, 1], [-30, 200], [-31, 200], [0, 300], [-1, 300]].map(([days, value], i) => ({ id: `p${i}`, at: at(other.clock, days), metric: 'payment', value, currency: 'EUR' })));
  assert.equal(state(other.h, 'P3').state, 'same');
});

test('the four weeks end where the numbers end, and old numbers don’t count as now', () => {
  const { h, clock } = workspace();
  count(h, clock, 0, { refunds: 1, paid: 100 });
  clock.advance(20);
  const seen = state(h, 'R1');
  assert.deepEqual([seen.state, seen.from, seen.to], ['holds', '2026-12-08', '2027-01-04']);
  clock.advance(8);
  assert.deepEqual(state(h, 'R1'), { state: 'unknown', why: 'old', last: '2027-01-04' });
  /* Refunds from one source, payments from another: the weeks that both know. */
  h.data.addSource(OWNER, { id: 'desk', kind: 'other', provides: ['complaints'] });
  h.data.setSource(OWNER, 'analytics', { provides: ['exposures', 'trial', 'paid', 'refunds'] });
  count(h, clock, 0, { paid: 100, refunds: 0 });
  count(h, clock, -7, { complaints: 1 }, 'desk');
  assert.deepEqual(state(h, 'R3'), { state: 'holds', x: 1, n: 100, value: 0.01, from: '2026-12-29', to: '2027-01-25' });
});

test('what is spent in a day is kept by the harness, until an ad account shows what it came to', () => {
  const { h, clock } = workspace();
  h.data.addSource(OWNER, { id: 'ads', kind: 'ads', provides: ['ad_spend'] });
  assert.deepEqual(state(h, 'C1'), { state: 'guarded', by: 'budget' });
  const spend = (days, amount, n = 0) => h.data.ingest(OWNER, 'ads', [{ id: `${days} ${n}`, at: at(clock, days), metric: 'ad_spend', value: -amount, currency: 'EUR' }]);
  spend(-2, 80); spend(-1, 90); spend(-1, 55.5, 1); spend(-30, 900);
  assert.deepEqual(state(h, 'C1'), { state: 'holds', value: 145.5, money: true, day: '2027-01-03', from: '2026-12-08', to: '2027-01-04' });
  spend(-1, 10, 2);
  assert.deepEqual([state(h, 'C1').state, state(h, 'C1').value], ['broken', 155.5]);
});

test('what no number shows is as good as its last check on a task', () => {
  const { h, clock } = workspace();
  const check = (by, result, evidence) => {
    clock.advance(1);
    const t = h.tasks.create(OWNER, { pve: 'business', title: 'Read every page', serves: ['business:R2'] });
    const checks = [{ ref: 'business:R2', result, evidence }];
    if (by === OWNER) h.tasks.complete(OWNER, t.id, { checks }); else meet(h, 'task', t.id, { drafts: { [by]: { checks } }, p: 80 });
    return state(h, 'R2');
  };
  const read = check('ana', 'pass', 'Read all four pages: no pressure anywhere.');
  assert.deepEqual(read, { state: 'holds', check: { by: 'agent', evidence: 'Read all four pages: no pressure anywhere.', task: 'task-1', at: '2027-01-05T09:00:00.000Z' } });
  assert.deepEqual(check(OWNER, 'not_run').check, read.check, 'a check that wasn’t run says nothing');
  const mine = check(OWNER, 'fail', 'The price page counts down to nothing.');
  assert.deepEqual([mine.state, mine.check.by, mine.check.task], ['broken', 'person', 'task-3']);
  /* A number, once there is one, goes before a check. */
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'update', section: 'requirements', id: 'R2', item: { metric: 'complaints/trial <= 1%' } } });
  assert.equal(state(h, 'R2').state, 'broken');
  count(h, clock, 0, { complaints: 1, trial: 400 });
  assert.deepEqual([state(h, 'R2').state, state(h, 'R2').n], ['holds', 400]);
});

test('for an agent every item is one line, with the numbers in it', () => {
  const { h, clock } = workspace();
  count(h, clock, -40, { paid: 40, trial: 1000 });
  count(h, clock, 0, { paid: 80, trial: 1000, refunds: 6, complaints: 1 });
  const lines = h.pitstop.lines();
  assert.deepEqual(lines.project, ['In the last 28 days €0.00 came in and €0.00 went out: €0.00 profit.', 'No test has ended yet.']);
  assert.deepEqual(lines.innovation.slice(0, 7), [
    'business:R1 (refunds/paid <= 5%): DOESN’T HOLD, 6 of 80, 7.5%.',
    'business:R2 “Marketing is honest: no false urgency, hidden costs or pressure.”: unknown: nobody has checked it yet.',
    'business:R3 (complaints/paid <= 2%): holds, 1 of 80, 1.3%.',
    'business:C1 (daily_spend <= 150): kept by the harness: nothing that goes over it can start.',
    'business:C2 “One price for everyone: €6 a month, unless the owner approves a test.”: unknown: nobody has checked it yet.',
    'business:P1 (paid/trial: increase): better, 80 of 1000, 8.0% against 4.0% in the 28 days before.',
    'business:P2 (trial/visit: increase): unknown: no source counts visit.',
  ]);
  assert.equal(lines.innovation[7], 'The PvE has no customer wishes.');
  assert.deepEqual(lines.team, ['3 agents. None of its forecasts has been answered yet.']);
  assert.equal(numberLine({ ref: 'b:P1', metric: 'payment: increase', state: 'better', value: 600, was: 400, money: true }, 'EUR'), 'b:P1 (payment: increase): better, €600.00 against €400.00 in the 28 days before.');
});

/* ---- the step ---- */

test('the pit stop is a step like any other: it starts once a test has ended, and starts from the facts', () => {
  const step = LIBRARY.find(s => s.id === PIT_STOP);
  assert.deepEqual([step.type, step.repeat, step.ask, step.parts], ['make', 'round', true, PIT_PARTS]);
  assert.ok(SETS.some(s => s.steps.includes(PIT_STOP)) && SETS[0].id === 'test-and-learn');
  const { h } = workspace();
  h.workflow.use(OWNER, 'wishes-first');
  assert.throws(() => h.made.save('ana', PIT_STOP, version(h, PIT_STOP)), /it starts once a test has ended/);
  const all = due();
  assert.deepEqual([all.h.workflow.next(OWNER).step, all.h.workflow.next(OWNER).text], [PIT_STOP, '“Pit stop”: the team makes it.']);
  const v = meet(all.h, 'make', PIT_STOP, { drafts: { ana: version(all.h, PIT_STOP) }, p: 70 });
  assert.equal(v.question, 'What does the team advise the owner at this pit stop: go on, change the plan or stop?');
  assert.match(v.context, /The facts\. The business: In the last 28 days €[\d,.]+ came in and €0\.00 went out/);
  assert.match(v.context, /1 test ended, 1 with a winner\. The last one, exp-1, “Guided first week”: “Guided first week” won\./);
  assert.match(v.context, /The plan next to the numbers: business:R1 \(refunds\/paid <= 5%\): holds, 0 of \d+, 0\.0%\./);
  assert.match(v.context, /The owner decides on the advice\./);
  assert.doesNotMatch(v.context, /waits for the owner’s yes before/);
  const m = all.h.made.get(v.decision.work.id);
  assert.deepEqual([m.status, m.review, m.serves.length], ['waiting', { advice: 'go_on', changes: [] }, 7]);
  assert.deepEqual([m.facts.version, m.facts.tests.won, m.facts.numbers.length, m.facts.money.measured], [1, 1, 7, true]);
  const asked = all.h.approvals.get(m.approval);
  assert.equal(asked.summary, 'Pit stop: the team advises to go on with the plan as it is. “The pitstop”');
  assert.deepEqual(asked.reasons, ['You decide: go on, change the plan or stop.']);
  assert.equal(v.agenda[0].forecast, 'The chance that the owner follows this advice');
});

test('what the change the team builds on is worth to people is one of the facts, as well as it is known', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'zero');
  h.workflow.plug(OWNER, PIT_STOP);
  const { id } = makes(h, 'leverage'), line = () => h.pitstop.lines().innovation.find(l => l.startsWith('The team builds on the change'));
  assert.equal(h.pitstop.facts().idea, undefined);
  h.made.use(OWNER, id);
  assert.equal(line(), undefined, 'nobody builds on an idea that hasn’t been tried');
  h.made.tried(OWNER, id, { before: 40, after: 30 });
  assert.equal(line(), 'The team builds on the change “The leverage” (made-1). Opportunity cost saved: 10 minutes in the shop a week. The best other use: eat with the children. Nobody knows yet what it is worth to them. A guess, based on: one trip the owner timed.');
  h.made.worth(OWNER, id, { known: 'heard', source: 'Three parents', worth: 5 });
  assert.match(line(), /That is worth €5 a week, or €0\.50 for each\. They told the owner so: Three parents\.$/);
  /* The team starts from it, and a pit stop keeps what was known then. */
  h.workflow.move(OWNER, PIT_STOP, 2);
  assert.match(h.made.forMeeting(PIT_STOP).facts, /Opportunity cost saved: 10 minutes in the shop a week\./);
  const stop = h.made.save(OWNER, PIT_STOP, { ...version(h, PIT_STOP), advice: 'go_on' });
  clock.advance(1);
  h.made.worth(OWNER, id, { known: 'heard', source: 'Two others', none: true });
  assert.deepEqual([h.made.get(stop.id).facts.idea.saves.worth, h.pitstop.facts().idea.saves.worth], [5, 0]);
});

test('the advice is go on, change or stop, and a change is written out, with why, so that it can be carried out', () => {
  const { h } = due();
  const ref = (more, message) => refused(() => h.made.save('ana', PIT_STOP, version(h, PIT_STOP, more)), message);
  ref({ advice: undefined }, /The advice is one of: go_on, change, stop/);
  ref({ advice: 'pause' }, /The advice is one of/);
  ref({ advice: 'toString' }, /The advice is one of/);
  ref({ advice: 'go_on', changes: [CHANGES[0]] }, /Changes go with the advice "change"/);
  ref({ advice: 'change' }, /Write out what should change/);
  ref({ advice: 'change', changes: Array(MAX_CHANGES + 1).fill(CHANGES[1]) }, /At most 5 changes/);
  ref({ advice: 'change', changes: [CHANGES[0].change] }, /Change 1 needs a change and why/);
  ref({ advice: 'change', changes: [{ change: CHANGES[0].change }] }, /Say why for change 1/);
  ref({ advice: 'change', changes: [{ why: 'x', change: { op: 'create', doc: {} } }] }, /op add, update, remove or set/);
  ref({ advice: 'change', changes: [CHANGES[0], { why: 'x', change: { op: 'remove', section: 'requirements', id: 'R9' } }] }, /R9/);
  ref({ advice: 'change', changes: [{ why: 'x', change: { op: 'update', section: 'requirements', id: 'R1', item: { text: 'People who pay stay glad they did.' } } }] }, /Change 1 leaves the PvE as it is/);
  /* Changes may build on each other, in the order they are given. */
  h.made.save('ana', PIT_STOP, version(h, PIT_STOP, { advice: 'change', changes: CHANGES }));
  assert.equal(h.pve.get('business').version, 1, 'nothing changes yet');
});

test('the owner takes over the changes, all of them or some, as one new version of the plan', () => {
  const all = advised({ advice: 'change', changes: CHANGES });
  const { h, m } = all;
  assert.deepEqual(m.review.changes.map(c => c.class), ['tighten', 'wish', 'objective']);
  assert.match(h.approvals.get(m.approval).reasons[2], /^2\. .*Shop only once a week.* Why: Six of the people who stopped said so\.$/);
  assert.deepEqual(h.pitstop.fits(m.review), [true, true, true]);
  refused(() => h.made.decide('ana', m.id, { what: 'change' }), /Only the owner decides/, 'forbidden');
  refused(() => h.made.decide(OWNER, m.id, { what: 'later' }), /Decide one of/);
  refused(() => h.made.decide(OWNER, m.id, { what: 'change', changes: [] }), /Take over at least one/);
  assert.deepEqual([h.made.get(m.id).status, h.pve.get('business').version, h.approvals.get(m.approval).status], ['waiting', 1, 'pending'], 'a refusal changes nothing');
  const done = h.made.decide(OWNER, m.id, { what: 'change', changes: [0, 1], note: 'The third one can wait.' });
  assert.deepEqual([done.status, done.decision.what, done.decision.changes, done.decision.version, done.decision.note], ['in_use', 'change', [0, 1], 2, 'The third one can wait.']);
  const doc = h.pve.get('business');
  assert.deepEqual([doc.version, doc.requirements[0].metric.value, doc.wishes.map(w => w.known), doc.preferences.length], [2, 0.03, ['heard'], 2]);
  assert.deepEqual(h.pve.history('business').map(v => v.version), [1, 2]);
  assert.match(JSON.stringify(h.pve.history('business')), /made-4: 2 changes taken over at the pit stop/);
  const met = h.meeting.madeIt('made', m.id);
  assert.deepEqual([met.state, met.outcome], ['resolved', 1], 'the owner followed the advice');
  refused(() => h.made.decide(OWNER, m.id, { what: 'go_on' }), /You decided on made-4 already/, 'conflict');
  refused(() => h.made.back(OWNER, m.id, 'Again'), /You decided on made-4 already/, 'conflict');
  /* The pit stop is done, and the team starts at the top again: with the next test. */
  assert.equal(h.workflow.next(OWNER).step, 'test');
  assert.match(h.made.text(m.id), /The advice: change the plan\. Decided: change the plan\.\n1\. /);
  /* The next one knows what was decided at this one. */
  assert.match(h.pitstop.lines().project[2], /^The last pit stop was made-4, on 2027-\d\d-\d\d: the owner decided to change the plan\.$/);
  /* The plan stands as a file, and reads back the same. */
  assert.match(h.pve.markdown('business'), /Known — heard: Six people who stopped/);
});

test('a plain yes follows the advice in full, and something else than the advice counts against the forecast', () => {
  const one = advised({ advice: 'change', changes: CHANGES });
  one.h.made.use(OWNER, one.m.id);
  assert.deepEqual([one.h.made.get(one.m.id).decision.changes, one.h.pve.get('business').preferences[2].from], [[0, 1, 2], ['W1']]);

  const two = advised({ advice: 'change', changes: CHANGES });
  two.h.made.decide(OWNER, two.m.id, { what: 'go_on', note: 'Not now.' });
  assert.deepEqual([two.h.made.get(two.m.id).status, two.h.pve.get('business').version], ['in_use', 1]);
  const met = two.h.meeting.madeIt('made', two.m.id);
  assert.deepEqual([met.state, met.outcome], ['resolved', 0]);
  assert.match(met.note, /The team advised to change the plan, and the owner decided to go on with the plan as it is\./);
  assert.equal(two.h.approvals.get(two.m.approval).status, 'rejected');
  assert.equal(two.h.workflow.next(OWNER).step, 'test', 'the pit stop is done all the same');

  /* The owner says it in their own words: the plan was changed already, in the talk with Claude. */
  const three = advised();
  refused(() => three.h.made.decide(OWNER, three.m.id, { what: 'change' }), /The team wrote no changes/, 'conflict');
  three.h.pve.propose(OWNER, { pve: 'business', change: { op: 'remove', section: 'preferences', id: 'P2' } });
  three.h.made.decide(OWNER, three.m.id, { what: 'change', own: true });
  assert.deepEqual([three.h.made.get(three.m.id).decision.own, three.h.made.get(three.m.id).decision.version], [true, 2]);
});

test('stop stops everything, and after it the owner can go on where they were', () => {
  const { h, m } = advised({ advice: 'stop' });
  h.made.decide(OWNER, m.id, { what: 'stop', note: 'It doesn’t earn its keep.' });
  assert.ok(h.stopped());
  assert.equal(h.store.get('meta', 'stop').reason, 'It doesn’t earn its keep.');
  assert.equal(h.made.get(m.id).decision.what, 'stop');
  h.resume(OWNER);
  assert.equal(h.workflow.next(OWNER).step, 'test');
});

test('a pit stop sent back is held again, and one that waits blocks what comes after it', () => {
  const { h, m } = advised({ advice: 'stop' });
  assert.match(h.workflow.next('ana').text, /“Pit stop”: the owner decides on made-4\./);
  refused(() => h.experiments.design('ana', {}), /First comes “Pit stop”: the owner decides on made-4\./, 'conflict');
  h.made.back(OWNER, m.id, 'Look at who stopped, and why.');
  assert.equal(h.made.get(m.id).status, 'sent_back');
  assert.match(h.workflow.next('ana').text, /The owner sent made-4 back: Look at who stopped, and why\./);
  const again = makes(h, PIT_STOP, { advice: 'go_on' });
  assert.equal(again.status, 'waiting');
});

test('with “waits for my yes” off the team goes on by itself, but never changes the plan or stops by itself', () => {
  const on = due();
  on.h.workflow.set(OWNER, PIT_STOP, { ask: false });
  const m = makes(on.h, PIT_STOP);
  assert.deepEqual([m.status, m.decision.what, m.decision.by, on.h.approvals.list({ status: 'pending' }).length], ['in_use', 'go_on', 'team', 0]);
  const off = due();
  off.h.workflow.set(OWNER, PIT_STOP, { ask: false });
  assert.equal(makes(off.h, PIT_STOP, { advice: 'change', changes: CHANGES }).status, 'waiting');
  const stop = due();
  stop.h.workflow.set(OWNER, PIT_STOP, { ask: false });
  assert.equal(makes(stop.h, PIT_STOP, { advice: 'stop' }).status, 'waiting');
  assert.equal(stop.h.stopped(), false);
});

test('a change that no longer fits the plan is said to be that, and the others can still be taken over', () => {
  const { h, m } = advised({ advice: 'change', changes: [CHANGES[0], { why: 'Nobody visits yet.', change: { op: 'remove', section: 'preferences', id: 'P2' } }] });
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'remove', section: 'preferences', id: 'P2' } });
  assert.deepEqual(h.pitstop.fits(m.review), [true, false]);
  refused(() => h.made.use(OWNER, m.id), /P2/);
  assert.equal(h.made.get(m.id).status, 'waiting');
  h.made.decide(OWNER, m.id, { what: 'change', changes: [0] });
  assert.equal(h.pve.get('business').requirements[0].metric.value, 0.03);
});

test('the owner can hold a pit stop too, and it can stand before the first test', () => {
  const { h } = workspace();
  h.workflow.plug(OWNER, PIT_STOP, { at: 1 });
  assert.equal(h.workflow.next(OWNER).step, PIT_STOP);
  const m = h.made.save(OWNER, PIT_STOP, version(h, PIT_STOP, { advice: 'change', changes: [CHANGES[1]] }));
  assert.deepEqual([m.status, m.decision.by, h.pve.get('business').wishes.length], ['in_use', OWNER, 1]);
  assert.equal(h.workflow.next(OWNER).step, 'understand');
});

test('what is settled in detail: what won with real people, what customers read, and the UI kit', () => {
  const { h, clock, test: id } = due();
  const [won, ...rest] = h.pitstop.details();
  assert.deepEqual([won.kind, won.id, won.title, won.text, won.serves], ['won', id, 'Guided first week', 'Plan your first week in five minutes.', ['business:P1']]);
  assert.deepEqual(rest.map(d => [d.kind, d.of]).sort(), [['made', 'The offer'], ['made', 'The page']]);
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'constraints', item: { text: 'Every page looks like it came from one hand.', ui: 'shadcn/ui, Lucide' } } });
  assert.deepEqual(h.pitstop.details().pop(), { kind: 'kit', id: 'business:C3', title: 'Every page looks like it came from one hand.', of: 'UI kit', text: 'shadcn/ui, Lucide', serves: ['business:C3'], at: null });
  /* A test without a winner settles nothing. */
  makes(h, PIT_STOP);
  h.made.use(OWNER, h.made.latest(PIT_STOP).id);
  const next = readyTest(h, 'ana', { title: 'Again' });
  h.experiments.launch('ana', next.id);
  for (const a of h.approvals.list({ status: 'pending' })) h.approvals.decide(OWNER, a.id, 'approve');
  feed(h, next.id, { A: { paid: 0.04 }, B: { paid: 0.04 } }, { clock });
  assert.deepEqual(h.pitstop.details().filter(d => d.kind === 'won').map(d => d.id), [id]);
});
