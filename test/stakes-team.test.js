/* What can be lost, and the app's agents: each of them says it about its own draft, everybody looks for danger before
   anything goes out, real people decide when it is little, and the team learns from what they did. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { appState, canMiss, handIn, hidden, nextStep, questionFor, questionsAhead, run, todo, turns } from '../app/agents.js';
import { addOutside } from '../app/outside.js';
import { dayForm, exampleFile, openDays, saveDay, typeIn, wouldEnd } from '../app/numbers.js';
import { againBrief, brief, resultText, testView } from '../app/words.js';
import { clock, connect, readable, working } from './business.js';

const MAKE = 'Task: make your own version of “The offer”', DANGER = 'Task: look for danger.', LEARN = 'Task: say what it taught you.', TEST = 'design one A/B test';
const all = (ask, marker) => ask.calls.filter(c => c.includes(marker));
const last = (ask, marker) => all(ask, marker).at(-1);
const said = (h, title) => appState(h).log.find(e => e.title.startsWith(title));
/** An owner who can miss €200 in all, and has eight hours a week. */
const able = (faults, now = clock()) => working({ canLose: 200, tryHours: 8, steps: ['customers', 'offer', 'test'], ...faults }, now);
const side = h => h.tries.get(todo(h).find(x => x.kind === 'side').id);
/** What people did in this go, by the title of a version; the ones left out were shown as often, and one did it. */
const people = (h, t, did, more = {}) => h.tries.fill(OWNER, t.id, Object.fromEntries([...t.go.ids.map(id => [id, { shown: 40, did: did[h.tries.title(t, id)] ?? 1, cost: 0, in: 0, hours: 1, saw: '', ...more }]), ...(t.now ? [['now', { shown: 40, did: 1 }]] : [])]), { done: true });
const LONG = 'Seven dinners, five minutes', SHORT = 'Seven dinners, five minutes, in short';

test('the interview asks what the owner can afford to lose, and it becomes two limits of the plan', async () => {
  const { h, ask } = await able();
  const p = ask.calls[0];
  assert.match(p, /what they can afford to lose: the money in all that they wouldn't miss if everything they try fails, and how many hours of their own a week they have/);
  assert.match(p, /"to_lose <= 200"/);
  assert.match(p, /"try_hours <= 4"/);
  assert.deepEqual(h.tries.room(), { ...h.tries.room(), total: 200, most: 20, lost: 0, left: 200, hours: 8 });
});

test('with little to lose nobody votes: every agent drafts, looks for danger, and real people decide', async () => {
  const { h, ask } = await able(), ahead = questionsAhead(h);
  const r = await run(h, ask);
  assert.equal(ask.calls.length - 2, ahead, 'five questions each for the customers, and two each for the offer');
  assert.equal(all(ask, 'Task: vote.').length, 3, 'only on the customers, with whom nobody can lose anything');
  const p = last(ask, MAKE);
  assert.match(p, /Each of you makes one in private; real people see those with which little can be lost side by side, and what they do decides\. Only when more can be lost with every one of them, the team votes and estimates, and the owner decides\./);
  assert.match(p, /\nWhat can be lost with your version decides who decides, so say it in "stakes"\. It isn't about how important this is, or how likely it goes wrong/);
  assert.match(p, /The owner can miss €200 in all for trying things out, and €200 of that is left\. One version may cost at most €20, and take at most 8 hours of the owner's own time\./);
  assert.match(p, /"stakes": \{"money": 0, "hours": 2, "undo": /);
  assert.match(p, /most of these may fail, because each costs little, and one that hits makes up for all of them/i);
  assert.ok(!last(ask, 'Task: make your own version of “Your customers”').includes('"stakes"'), 'who the customers are costs nobody anything');
  /* Everybody looks at every draft, with what can be lost with it. */
  const d = last(ask, DANGER);
  assert.equal(all(ask, DANGER).length, 3);
  assert.match(d, /That it may not work is no danger: finding that out is what trying it is for/);
  assert.equal(d.match(/What can be lost with it, says whoever drafted it: At most €0 and 2 hours\./g).length, 2);
  assert.match(d, /which is lose, undo, whose or soon\./);
  /* And then it waits for what people do. */
  assert.deepEqual([r.waiting.kind, r.waiting.why, r.waiting.step], ['wait', 'side', 'offer']);
  assert.equal(questionsAhead(h), 0);
  assert.deepEqual(side(h).versions.map(v => h.tries.title(side(h), v.id)).sort(), [LONG, SHORT]);
  assert.match(said(h, 'Little to lose: ').summary, /^Little can be lost with any of them, so real people decide with what they do\.$/);
  readable(h, 'versions side by side');
});

test('the best one goes once more, the team says what it taught, and the next step builds on that', async () => {
  const now = clock(), { h, ask } = await able({}, now);
  await run(h, ask);
  const before = ask.calls.length;
  people(h, side(h), { [SHORT]: 12 });
  now.add(86400000);
  await run(h, ask);
  assert.equal(ask.calls.length, before, 'once more with other people is no question for the team');
  assert.equal(side(h).go.n, 2);
  people(h, side(h), { [SHORT]: 11 });
  assert.equal(nextStep(h).kind, 'learn');
  readable(h, 'before the team says what it taught');
  const ahead = questionsAhead(h);
  await run(h, ask);
  assert.equal(ask.calls.length - before, ahead, 'one question each for what it taught, and two for the test after it');
  const p = last(ask, LEARN);
  assert.match(p, /The drafts of this meeting went to real people, and what they did decided\. What happened:\n- /);
  assert.match(p, /“Seven dinners, five minutes, in short” did it again with other people: 23 of 80 people said yes\./, 'both goes together');
  assert.match(p, /“Seven dinners, five minutes”: 2 of 80 people said yes\./);
  assert.match(p, /What nobody was looking for can be worth more than the one that won\./);
  assert.match(said(h, 'What it taught the team').summary, /The one with fewer words did better, so leave things out first\./);
  assert.equal(h.made.latest('offer').title, SHORT);
  const next = last(ask, TEST);
  assert.match(next, /\nWhat was tried with real people, newest first\./);
  assert.match(next, /What it taught, by the team: [^\n]*The one with fewer words did better, so leave things out first\./);
  readable(h, 'after a try that was kept');
});

test('one agent who sees a danger is enough: that version waits for the owner, and the others go on', async () => {
  const { h, ask } = await able({ danger: 'You keep your recipes' });
  await run(h, ask);
  const t = side(h);
  assert.deepEqual(t.go.ids.map(id => h.tries.title(t, id)), [SHORT]);
  assert.deepEqual(t.held.length + t.versions.filter(v => v.out).length >= 1, true);
  assert.match(said(h, 'Little to lose: ').summary, /^Little can be lost with 1 of the 2, so real people decide with what they do\. Held back: “Seven dinners, five minutes”: One of the team sees a danger: Children with an allergy eat what the plan says\.$/);
  readable(h, 'a version that was held back');
});

test('when more can be lost with every one of them, the team judges what happens when it goes wrong, and the owner decides', async () => {
  const { h, ask } = await able({ muchToLose: ['ana', 'ben', 'cas'] });
  const r = await run(h, ask);
  assert.deepEqual([r.waiting.why, r.waiting.made], ['made', 'made-2'], 'it waits for the owner’s yes');
  assert.equal(h.tries.list({}).length, 0);
  assert.match(said(h, 'Much to lose: ').summary, /^More can be lost with every one of them than the team may lose by itself, so the team judges first, and then you decide\. /);
  for (const marker of ['Task: vote.', 'Task: round 1.']) {
    const p = last(ask, marker);
    assert.match(p, /judge what happens when it goes wrong first, and not how likely that is/, marker);
    assert.match(p, /Why that is much to lose: It can’t be undone\. When it goes wrong, customers pay for it\./, marker);
    assert.match(p, /Why nothing smaller would do: One family can’t show whether it still works for ten\./, marker);
  }
  assert.match(last(ask, 'Task: the talk.'), /what would make it smaller/);
  assert.match(h.approvals.get(h.made.get('made-2').approval).reasons.join(' '), /Too much can be lost with this for the team to decide it alone\./);
  readable(h, 'a decision for the owner');
});

test('what a model writes in a hurry is understood, and what doesn’t say it plainly is asked again', async () => {
  const { h, ask } = await able({ hastyStakes: true });
  await run(h, ask);
  assert.deepEqual(side(h).versions.map(({ draft: { stakes: s } }) => [s.money, s.hours, s.whose, s.days]), [[0, 2, 'us', 7], [0, 2, 'us', 7]]);
  /* "€5 a day" says nothing about the most in all. */
  const other = await able(), real = other.ask;
  let first = true;
  const vague = Object.assign(async input => {
    const a = await real(input);
    if (!a.stakes || !first) return a;
    first = false;
    return { ...a, stakes: { ...a.stakes, money: '€5 a day' } };
  }, real);
  await run(other.h, vague);
  assert.equal(all(real, 'refused by the harness').length, 1);
  assert.match(last(real, 'refused by the harness'), /stakes\.money is a number, 0 or more: the most it can cost in all/);
  assert.equal(side(other.h).versions.length, 2);
});

test('versions of which none is good enough are no failed meeting: the team makes others, with what it taught', async () => {
  const now = clock(), { h, ask } = await able({}, now);
  /* With nothing in use yet, the best one goes once more, however few said yes. It didn't do better than the other then. */
  const none = async () => { for (const go of [1, 2]) { assert.equal(side(h).go.n, go); people(h, side(h), {}); now.add(86400000); await run(h, ask); } };
  await run(h, ask);
  await none();
  const t = h.tries.list({ open: true })[0];
  assert.equal(h.tries.list({}).length, 2, 'the team made others');
  assert.equal(t.subject, 'offer');
  const p = last(ask, MAKE);
  assert.match(p, /Nothing came out of try-1: make others, with what it taught\./);
  assert.match(p, /What was tried in this step, newest first: /);
  for (let i = 0; i < 3; i++) await none();
  assert.equal(nextStep(h).why, 'side', 'after five of them the team still goes on');
  readable(h, 'after tries without a winner');
});

test('a test with little to lose shows the versions of several agents, and in its second go only the best one', async () => {
  const now = clock(), { h, ask } = await able({ steps: ['understand', 'test'] }, now);
  await run(h, ask);
  assert.ok(last(ask, TEST).includes('the new versions of those with which little can be lost run side by side in one test, next to what everyone gets now, and what people do decides'));
  assert.match(last(ask, TEST), /it runs for 14 days at most, and the version that does clearly better goes once more with other people/);
  assert.match(last(ask, TEST), /A test that can't reach a decision in time is refused, unless little can be lost with it\./);
  const e = h.experiments.get('exp-1');
  assert.deepEqual([e.variants.length, !!e.quick], [3, true]);
  connect(h);
  await run(h, ask);
  assert.equal(h.experiments.get('exp-1').status, 'awaiting_approval', 'people can only see what is there');
  assert.deepEqual(h.approvals.get(h.experiments.get('exp-1').approval).reasons, ['Little can be lost with it, so nobody has to judge it first. Before people can see it, 3 things have to be done: say yes once it is ready.']);
  readable(h, 'a test that has to be built');
  h.approvals.decide(OWNER, h.experiments.get('exp-1').approval, 'approve');
  assert.equal(h.experiments.get('exp-1').status, 'running');
  assert.ok(!todo(h).some(x => x.kind === 'again'));
  const best = e.variants.find(v => v.name === 'Guided week').id, now_ = e.variants[0].id;
  const feed = share => {
    const at = h.now(), rows = h.experiments.shown(h.experiments.get('exp-1')).map(v => v.id);
    h.data.ingest(OWNER, 'payments', rows.flatMap(v => Array.from({ length: share[v] || 8 }, (_, k) => ({ at, metric: 'payment', value: 6, currency: 'EUR', unit: `${v}${k}${at}`, experiment: 'exp-1', version: v }))));
    h.data.ingest(OWNER, 'analytics', rows.flatMap(v => [['trial', 100], ['paid', share[v] || 8], ['refunds', 0]].map(([metric, value]) => ({ at, metric, value, experiment: 'exp-1', version: v }))));
  };
  now.add(12 * 86400000);
  feed({ [best]: 20 });
  now.add(6 * 86400000);
  h.tick();
  assert.deepEqual([h.experiments.get('exp-1').status, h.experiments.get('exp-1').quick.go], ['running', 1], 'its days are over, and it waits for the numbers of the last ones');
  feed({ [best]: 10 });
  await run(h, ask);
  h.tick();
  assert.equal(h.experiments.get('exp-1').quick.go, 2);
  const card = todo(h).find(x => x.kind === 'again');
  assert.deepEqual([card.id, card.versions], ['exp-1', [now_, best]], 'the owner hides the others');
  readable(h, 'the second go of a test');
  hidden(h, 'exp-1');
  assert.ok(!todo(h).some(x => x.kind === 'again'), 'and says so once');
  now.add(15 * 86400000);
  feed({ [best]: 16 });
  now.add(86400000);
  h.tick();
  await run(h, ask);
  assert.deepEqual([h.experiments.get('exp-1').status, h.experiments.get('exp-1').result.winner], ['concluded', best]);
  assert.match(last(ask, LEARN), /did better twice, with different people/);
  readable(h, 'after a test that was tried twice');
});

test('an owner who types the numbers in: a short test waits for its last days, and then asks for the best one only', async () => {
  const now = clock(), { h, ask } = await able({ steps: ['understand', 'test'] }, now);
  await run(h, ask);
  typeIn(h);
  await run(h, ask);
  h.approvals.decide(OWNER, h.experiments.get('exp-1').approval, 'approve');
  const best = h.experiments.get('exp-1').variants.find(v => v.name === 'Guided week').id, other = h.experiments.get('exp-1').variants.find(v => v.name === 'Price shown').id;
  const form = brief(h, 'exp-1');
  assert.match(form, /digest\('SHA-256', new TextEncoder\(\)\.encode\('exp-1:' \+ id\)\);\n  return 'ABC'\[/);
  assert.match(form, /After at most 14 days only version A and the best new one go on, with other people\./);
  const day = (d, did) => Object.fromEntries(dayForm(h, d).tests.flatMap(t => t.versions.flatMap(v => Object.entries({ trial: 20, paid: did[v.id] ?? 1, refunds: 0, '@in': (did[v.id] ?? 1) * 6, '@back': 0 }).map(([f, x]) => [`exp-1|${v.id}|${f}`, String(x)]))));
  now.add(17 * 86400000); /* the owner comes back days after it was over */
  h.tick();
  const days = openDays(h);
  assert.equal(days.length, 17);
  for (const d of days.slice(0, 11)) {
    assert.deepEqual(wouldEnd(h, d, day(d, { [best]: 3 })), [], `${d} is only one of its days`);
    saveDay(h, d, day(d, { [best]: 3 }));
    h.tick();
  }
  assert.equal(h.experiments.get('exp-1').quick.go, 1, 'the numbers of its last days are still to come');
  readable(h, 'a test whose days are over');
  const closes = days[11];
  assert.deepEqual(wouldEnd(h, closes, day(closes, { [best]: 3 })), [{ id: 'exp-1', title: h.experiments.get('exp-1').title, again: true }], 'the owner looks at them once more');
  assert.equal(h.experiments.get('exp-1').quick.go, 1, 'and that was on a copy');
  assert.deepEqual(saveDay(h, closes, day(closes, { [best]: 3 })).again, ['exp-1']);
  /* From now on it is about version A and the best one, and what the first go was decided on stays. */
  assert.deepEqual([openDays(h), dayForm(h, days[3]).tests, dayForm(h, days[3]).closed], [[], [], [h.experiments.get('exp-1').title]]);
  assert.deepEqual(testView(h, 'exp-1').quick.gone, [other]);
  assert.match(againBrief(h, 'exp-1'), new RegExp(`- Stop showing version ${other} \\(Price shown\\)\\. Keep it for now\\.[^]*encode\\('exp-1:2:' \\+ id\\)\\);\\n  return 'A${best}'\\[`));
  readable(h, 'typed numbers, once more');
  now.add(15 * 86400000);
  h.tick();
  assert.deepEqual(dayForm(h, openDays(h)[0]).tests[0].versions.map(v => v.id), ['A', best]);
  assert.ok(!exampleFile(h).includes(`,${other}\n`));
  for (const d of openDays(h)) saveDay(h, d, day(d, { [best]: 2 }));
  const e = h.experiments.get('exp-1');
  assert.deepEqual([e.status, e.result.winner], ['concluded', best]);
  assert.match(resultText(h, e), new RegExp(`^Version ${best} won: it did better twice, with other people each time\\. Paying customers out of trials: 36 of 240 the first time, against 12 of 240 with version A, and \\d+ of \\d+ the second time, against \\d+ of \\d+\\.`));
  readable(h, 'typed numbers, decided');
});

test('an idea is tried by the owner next to those of others, for no money at all', async () => {
  const { h, ask } = await able({ canLose: 0, steps: ['leverage', 'customers'] });
  await run(h, ask);
  const p = last(ask, 'Task: make your own version of “The leverage map”');
  assert.match(p, /The owner can miss no money for trying things out, only time\. One version may take at most 8 hours/);
  assert.match(p, /the owner tries them once, next to each other, and what was agreed beforehand decides about each/);
  const t = side(h);
  assert.equal(t.how, 'measure');
  assert.equal(t.versions.length, 2);
  readable(h, 'two ideas next to each other');
});

test('an agent in another app gets the same questions, and can hold something back too', async () => {
  const { h, ask } = await able({ steps: ['offer', 'test'] });
  addOutside(h, { name: 'Sam', how: 'hand', app: 'ChatGPT', link: '' });
  await run(h, ask);
  const now = () => { const [t] = turns(h); return { ...t, question: questionFor(h, t.agent, t.round) }; };
  const back = (t, answer) => handIn(h, t.agent, t.round, JSON.stringify({ answers: /Put "answers": "([^"]+)" first/.exec(t.question)[1], ...answer }));
  const q = now();
  assert.match(q.question, /"stakes": \{"money": 0/);
  const draft = { title: 'Dinner, decided', parts: ['What you get', 'Who it is for', 'What it costs', 'Why this one', 'If it isn’t for you'].map(name => ({ name, text: `${name}, in a few words.` })), serves: ['business:P1'], stakes: { money: 0, hours: 1, undo: 'Take it down.', whose: 'us', days: 5, worst: 'Nobody looks at it.', smaller: '' } };
  back(q, draft);
  await run(h, ask);
  const next = now();
  assert.match(next.question, /Task: look for danger\./);
  const bad = h.meeting.get(next.round).drafts.find(d => d.draft.title === LONG);
  back(next, { dangers: [{ item: bad.id, which: 'undo', what: 'People count on a price that isn’t there tomorrow.' }] });
  await run(h, ask);
  const t = side(h);
  assert.ok(!t.go.ids.some(id => h.tries.title(t, id) === LONG), 'it is held back');
  assert.deepEqual(t.go.ids.map(id => h.tries.title(t, id)), ['Dinner, decided'], 'and Sam’s own goes on');
  readable(h, 'a danger that an agent in another app sees');
});

test('an owner who stops them without a word finds everything still readable, and the step goes on without them', async () => {
  const { h, ask } = await able();
  await run(h, ask);
  h.tries.stop(OWNER, 'try-1');
  readable(h, 'stopped without a word');
  assert.equal(h.workflow.next(OWNER).step, 'test');
  await run(h, ask);
  readable(h, 'the team went on');
});

test('an owner who wants others gets one new thing to decide when much can be lost with it, and the team waits for that', async () => {
  const much = [], { h, ask } = await able({ muchToLose: much }), offers = () => h.made.list({ step: 'offer' });
  await run(h, ask);
  assert.equal(offers().length, 0, 'what real people decide on isn’t in use yet');
  h.tries.stop(OWNER, 'try-1', 'Make it for families where somebody has an allergy.');
  much.push('ana', 'ben', 'cas');
  await run(h, ask);
  assert.match(last(ask, MAKE), /Make it for families where somebody has an allergy\./);
  assert.deepEqual([offers().map(m => m.status), nextStep(h).why, nextStep(h).made], [['waiting'], 'made', offers()[0].id]);
  const asked = ask.calls.length;
  await run(h, ask);
  assert.deepEqual([offers().length, ask.calls.length], [1, asked], 'nobody makes another one while the owner decides');
  readable(h, 'others, with much to lose');
  h.made.use(OWNER, offers()[0].id);
  await run(h, ask);
  assert.equal(offers().length, 1, 'and the team goes on with the test');
  assert.ok(ask.calls.length > asked);
});

test('a business that was saved earlier goes on as it was, until its owner says what they can miss', async () => {
  const { h, ask } = await working({ steps: ['customers', 'offer', 'test'] });
  assert.equal(h.tries.room(), null);
  await run(h, ask);
  assert.ok(!ask.calls.some(c => /"stakes"|look for danger/.test(c)), 'nobody asks what can be lost');
  assert.equal(all(ask, 'Task: vote.').length, 6);
  assert.equal(nextStep(h).why, 'made');
  const v = h.pve.root().version;
  canMiss(h, { money: 100, hours: 3 });
  assert.deepEqual([h.tries.room().total, h.tries.room().hours, h.pve.root().version], [100, 3, v + 1]);
  assert.deepEqual(h.pve.root().constraints.slice(-2).map(c => [c.text, c.metric.raw ?? `${c.metric.name} ${c.metric.op} ${c.metric.value}`]), [['Trying things out may cost at most €100 in all.', 'to_lose <= 100'], ['The owner has at most 3 hours a week to try things out.', 'try_hours <= 3']]);
  assert.equal(nextStep(h).why, 'made', 'what waited for a yes still waits for it');
  readable(h, 'after the owner said what they can miss');
  h.made.use(OWNER, nextStep(h).made);
  await run(h, ask);
  assert.match(last(ask, TEST), /The owner can miss €100 in all for trying things out/, 'the next meeting goes the new way');
  /* The same answer changes nothing, and another one only that. */
  assert.equal(canMiss(h, { money: 100, hours: 3 }).version, v + 1);
  canMiss(h, { money: 100, hours: 1 });
  assert.deepEqual([h.tries.room().total, h.tries.room().hours, h.pve.root().version, h.pve.root().constraints.length], [100, 1, v + 2, 3]);
  assert.match(h.pve.root().constraints.at(-1).text, /at most 1 hour a week/);
  assert.throws(() => canMiss(h, { money: -1, hours: 1 }), /0 is a fine answer/);
  assert.throws(() => canMiss(h, { money: 10, hours: 0 }), /how many hours a week/);
});

test('a Dutch plan says it in Dutch, and an open meeting goes on the way it began', async () => {
  const { h, ask } = await working({ language: 'Dutch', steps: ['offer', 'test'] });
  let told = false;
  const one = async input => { const a = await ask(input); if (!told && all(ask, 'Task: round 1.').length) { told = true; canMiss(h, { money: 50, hours: 2.5 }); } return a; };
  await run(h, Object.assign(one, ask));
  assert.deepEqual(h.pve.root().constraints.slice(-2).map(c => c.text), ['Uitproberen mag in totaal hoogstens €50 kosten.', 'De eigenaar heeft hoogstens 2,5 uur per week om dingen uit te proberen.']);
  assert.equal(h.meeting.all()[0].decision.goes, true, 'that one was decided in a meeting');
  readable(h, 'a Dutch plan');
});
