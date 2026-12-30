import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { appState, saveApp, run, nextStep, todo, dropTest, goOn, lookAgain, questionsAhead, questionsAfter, interviewTurn, agree, reopen, keepPlan, keeps, shownToAll } from '../app/agents.js';
import { metricText, nameOf, planCopy, settled, plain, tidy, testView, brief, afterBrief, meetingView, stepView, story, todoView, whereText, thinkingView, sizeText, freedomText, dayText, addDays, workTitle, flowView, turnOf, habit, madeList, madeView, sheetParts, stepsNow, stopView } from '../app/words.js';
import { fakeClaude } from './fake-claude.js';
import { clock, agreed, working, connect, started, readable } from './business.js';

const DAY = 86400000;

test('limits and goals read the way people count', async () => {
  const { h } = await working();
  const says = {
    'refunds/paid <= 5%': 'Refunds: at most 5 for every 100 paying customers',
    'complaints/order < 0.5%': 'Complaints: less than 1 for every 200 orders',
    'answered/asked >= 99.9%': 'Answered: at least 999 for every 1,000 asked',
    'daily_spend <= 150': 'Spending: at most €150 a day',
    'monthly_ad_spend <= 1250.5': 'Spending on ads: at most €1,250.50 a month',
    'price <= 9.99': 'Price: at most €9.99',
    'uptime >= 99%': 'Uptime: at least 99%',
    'minutes_to_plan <= 3': 'Minutes to plan: at most 3',
  };
  for (const [metric, text] of Object.entries(says)) assert.equal(metricText(h, metric), text);
  assert.equal(metricText(h, 'paid/trial: increase', 'preferences'), 'More paying customers for every 100 trials');
  assert.equal(metricText(h, 'refunds/paid: decrease', 'preferences'), 'Fewer refunds for every 100 paying customers');
  assert.equal(metricText(h, 'profit: increase', 'preferences'), 'More profit');
  assert.equal(metricText(h, 'ad_spend: decrease', 'preferences'), 'Less spending on ads');
  assert.equal(metricText(h, 'as low as we can'), 'as low as we can', 'what the harness can’t read is shown as written');
  /* The words agreed in the interview come first. */
  const app = appState(h);
  app.words = { ...app.words, paid: 'betalende klanten' };
  saveApp(h, app);
  assert.equal(nameOf(h, 'paid'), 'betalende klanten');
  assert.equal(metricText(h, 'refunds/paid <= 5%'), 'Refunds: at most 5 for every 100 betalende klanten');
});

test('days are the owner’s own, next to today', () => {
  assert.equal(addDays('2027-02-28', 1), '2027-03-01');
  assert.equal(addDays('2027-03-28', 1), '2027-03-29', 'also over a change of the clocks');
  assert.equal(dayText('2027-03-01', '2027-03-01'), 'today');
  assert.equal(dayText('2027-02-28', '2027-03-01'), 'yesterday');
  assert.match(dayText('2027-02-26', '2027-03-01'), /^Fri,? 26 Feb$/);
});

test('nothing the owner reads holds an id, a metric or a command, from the plan to a result', async () => {
  const now = clock();
  const { h, ask } = await working({ uiKit: true }, now);
  readable(h, 'agreed');
  await run(h, ask, { onStep: e => { now.add(60000); readable(h, `after ${e.kind}`); } });
  let all = readable(h, 'waiting for data');
  assert.equal(all.todo[0].title, 'How will the numbers come in?');
  assert.match(all.todo[0].text, /For each version it needs paying customers, trials, refunds and the money that comes in\./);
  assert.deepEqual(all.meetings.map(m => [m.title, m.label, m.chosen]), [['What to test first', 'Decided', 'What to test first'], ['Which test to run next', 'Decided', 'A guided first week']]);
  assert.match(all.meetings[1].decided, /^It got the most votes, and after talking the team gives it the better chance: 33 in 100, against 10 for the other\.$/);
  assert.equal(all.meetings[1].proposals[0].chosen, true);
  assert.deepEqual(all.meetings[1].chances[0].all, [20, 35, 45], 'the estimates are shown without saying whose they are');

  connect(h);
  await run(h, ask);
  all = readable(h, 'waiting for a yes');
  assert.equal(all.todo[0].title, 'Start “A guided first week”?');
  assert.deepEqual(all.todo[0].points, ['The team is still new. Until its forecasts have proved right often enough, it asks you before every start.']);
  const t = testView(h, 'exp-1');
  assert.equal(t.goal, 'More paying customers for every 100 trials');
  assert.match(t.size, /^It needs [\d,]+ trials for each version: about \d+ days if 100 come in a day\.$/);
  assert.equal(t.versions[1].built, 'Built with shadcn/ui and Sonner');

  h.approvals.decide(OWNER, todo(h).find(x => x.kind === 'approval').id, 'approve');
  now.add(3 * DAY);
  all = readable(h, 'running');
  assert.deepEqual(all.tests[0].day.n, 4, 'the fourth day');
  assert.match(all.where[0], /^“A guided first week” is running, day 4 of about \d+$/);
  assert.equal(all.where[1], '“A guided first week” is running', 'the list of businesses keeps this for days, so it leaves the day out');
  assert.deepEqual(all.tests[0].progress.map(p => [p.version, p.n]), [['A', 0], ['B', 0]]);
  assert.ok(all.tests[0].progress.every(p => p.of === h.experiments.get('exp-1').design.perVariant));
  assert.equal(all.tests[0].units, 'trials');
  assert.equal(all.tests[0].after, null, 'nobody has won while it runs');
  assert.deepEqual(all.thinking.ideas.map(i => [i.title, i.state]), [['No first plan', 'Running'], ['Price shock', 'Not tested yet']]);
  assert.equal(all.thinking.few, 'One picky eater decides what the whole family plans.');

  const n = h.experiments.get('exp-1').design.perVariant;
  const rows = [['A', 0.08], ['B', 0.14]].flatMap(([version, rate]) => [
    { metric: 'trial', value: n }, { metric: 'paid', value: Math.round(n * rate) }, { metric: 'refunds', value: 1 },
  ].map(r => ({ at: h.now().slice(0, 10), experiment: 'exp-1', version, ...r })));
  const pay = ['A', 'B'].flatMap((version, i) => Array.from({ length: Math.round(n * [0.08, 0.14][i]) }, (_, k) => ({ at: h.now(), metric: 'payment', value: 6, currency: 'EUR', unit: `${version}${k}`, experiment: 'exp-1', version })));
  h.data.ingest(OWNER, 'payments', pay);
  h.data.ingest(OWNER, 'analytics', rows);
  all = readable(h, 'decided');
  assert.equal(all.tests[0].label, 'Version B won');
  assert.equal(all.thinking.ideas[0].state, 'Version B won');
  assert.match(all.tests[0].result, /^Version B won: 13\.\d+ paying customers for every 100 trials, against \d\.\d+ for version A\. Profit for every 100 trials: €[\d.]+ with version A, €[\d.]+ with version B\.$/);
  assert.equal(all.story[0].text, '“A guided first week” is finished');
  assert.equal(workTitle(h, 'analysis', 'finding-1'), 'What “A guided first week” showed');
  assert.equal(stepView(h, nextStep(h)).title, 'What “A guided first week” showed');
  await run(h, ask, { onStep: e => { now.add(60000); readable(h, `after the result, ${e.kind}`); } });
});

test('a blocked start, a pause, a dropped test and a stuck team read as what they mean', async () => {
  const now = clock();
  const blocked = await working({ urgentCopy: true }, now);
  await run(blocked.h, blocked.ask);
  connect(blocked.h);
  await run(blocked.h, blocked.ask, { onStep: e => { now.add(1000); readable(blocked.h, `held back, ${e.kind}`); } });
  assert.ok(story(blocked.h).some(e => e.text === '“A guided first week” was held back by the rules for starting' && /^Version B pushes people with “offer ends”, and nothing real is behind it\./.test(e.detail)));
  assert.equal(workTitle(blocked.h, 'revision', 'exp-1'), 'What to change in “A guided first week”');

  const stuck = await working({ passAnalysis: 9 }, clock());
  await run(stuck.h, stuck.ask);
  const seen = readable(stuck.h, 'stuck');
  assert.equal(seen.todo[0].title, 'The team couldn’t agree');
  assert.match(seen.todo[0].text, /^They met 2 times about “what to test first” and didn’t go ahead\.$/);

  const { h, ask } = await working({}, now);
  await started(h, ask);
  now.add(DAY);
  h.stop(OWNER, 'Holiday');
  let all = readable(h, 'paused');
  assert.equal(all.todo[0].title, 'Everything is paused');
  assert.equal(all.story.filter(e => e.at === h.now()).length, 1, 'one act of the owner is one line');
  assert.deepEqual(goOn(h), []);
  assert.equal(h.experiments.get('exp-1').status, 'running');
  now.add(DAY);
  assert.equal(questionsAhead(h), 0, 'nothing to ask while the test runs');
  dropTest(h, 'exp-1', 'We changed the price.');
  all = readable(h, 'dropped');
  assert.equal(all.tests[0].result, 'You ended it. We changed the price.');
  assert.ok(questionsAhead(h) > 0);
  lookAgain(h);
  assert.equal(stepView(h, nextStep(h)).title, 'What to test first');
});

test('what the harness refuses is said in the plan’s own words', async () => {
  const { h, ask } = await working();
  await run(h, ask);
  const exp = h.experiments.get('exp-1');
  const said = h.experiments.dataBlocks(exp).map(m => plain(h, m));
  assert.deepEqual(said, [
    'Nobody brings in paying customers and trials yet, so this test could never show a result.',
    'Nobody brings in refunds yet, so a limit in your plan couldn’t be checked.',
    'Nobody brings in the money yet, so profit can’t be measured.',
  ]);
  const says = {
    'At level 0 (New) launches wait for the owner. From level 1 the team can launch alone.': 'The team is still new. Until its forecasts have proved right often enough, it asks you before every start.',
    'At level 1 (Trusted with tests) the team can commit 0 EUR a day alone; this would make 40 today.': 'It costs €40 a day, and the team may not spend money without asking you yet.',
    'It can’t launch now: The owner has stopped the harness.': 'You paused everything.',
    'The versions show different prices (6 EUR and 8 EUR). Price tests need the owner’s approval.': 'Different people would pay different prices (6 EUR and 8 EUR). That needs your yes.',
    'The planned sample wasn’t reached within 30 days (A: 400 of 882, B: 390 of 882).': 'Too few people came in within 30 days (A: 400 of 882, B: 390 of 882).',
    'There is no source "x". The owner adds one with: harness source add x --kind payments --provides payment,refund': 'There is no source “x”.',
    'Version B uses "offer ends", backed by a declared deadline (Sunday at midnight). The owner confirms it is true.': 'Version B says “offer ends” (Sunday at midnight). Say yes only if that is true.',
    'Version B uses Aceternity UI, which isn’t in the UI kit (business:C2: shadcn/ui, Sonner). Build it from the kit, or draft a change.': 'Version B is built with Aceternity UI, which your plan doesn’t include.',
    'Version C uses 3 effects; the UI kit allows 1 a page (business:C2).': 'Version C has 3 effects on a page; your plan allows 1.',
    'exp-1 is running.': '“A guided first week” is running.',
  };
  for (const [from, to] of Object.entries(says)) assert.equal(plain(h, from), to);
  assert.equal(tidy(h, 'It breaks business:R1, says draft-0a1b2c3d about exp-1 "A guided first week".', { 'draft-0a1b2c3d': 'The price first' }),
    'It breaks “People who pay stay glad they did”, says “The price first” about “A guided first week”.');
});

test('the plan and the building instructions can be copied as text', async () => {
  const { h, ask } = await working({ uiKit: true });
  await run(h, ask);
  assert.match(planCopy(h), /^# Weekly meal planner\nWhat you offer: A subscription business that pays for itself[\s\S]*## Fixed limits\n- Advertising costs at most €150 a day\. \(Spending: at most €150 a day\)\n {2}You ask for it\.\n- Pages are built from one UI kit[^\n]* Pages are built with shadcn\/ui, Sonner and Lucide\. Animated effects come from Magic UI, at most 1 on a page\./);
  const b = brief(h, 'exp-1');
  assert.match(b, /## Version B: Guided week\nA guided first plan on day one/);
  assert.match(b, /Every version works from start to finish, on a phone first/);
  assert.match(b, /- paying customers\n- trials\n- refunds\n- money that came in/);
  /* The split in the instructions is the harness's own. */
  const code = b.slice(b.indexOf('async function versionFor'), b.indexOf('```\n\n## What to count'));
  const versionFor = new Function(`${code}; return versionFor;`)();
  const exp = h.experiments.get('exp-1');
  for (let i = 0; i < 40; i++) assert.equal(await versionFor(`person-${i}`), h.experiments.split(exp, `person-${i}`));
});

test('the plan fills in part by part, and changing it can still be called off', async () => {
  const done = h => settled(h).filter(p => p.done).map(p => p.label);
  const ask = fakeClaude();
  const h = await agreed(ask);
  assert.deepEqual(settled(h).map(p => p.label), ['The problem it solves', 'Who it is for', 'What they want', 'What you offer', 'What must always be true', 'What it may cost', 'What should get better']);
  assert.deepEqual(done(h), ['What you offer'], 'after the first answer only the offer is clear');
  assert.equal(whereText(h), 'Making the plan');
  assert.equal(questionsAfter(h), 0, 'there is nothing to agree on yet');
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  assert.equal(done(h).length, 7);
  assert.equal(questionsAfter(h), 30, 'three agents, two meetings, five questions each');
  assert.equal(h.pve.root(), null, 'counting ahead agrees on nothing');
  agree(h);
  assert.equal(whereText(h), 'The team can go on');
  assert.equal(questionsAhead(h), 30);

  const before = planCopy(h), saved = h.pve.root().version;
  reopen(h);
  assert.equal(whereText(h), 'Changing the plan');
  await interviewTurn(h, fakeClaude({ budget: 600 }), 'Ads at most €600 a day.');
  assert.equal(questionsAfter(h), 120, 'a budget of 600 pays for twelve agents');
  keepPlan(h);
  assert.equal(whereText(h), 'The team can go on');
  assert.equal(planCopy(h), before);
  assert.equal(h.pve.root().version, saved, 'leaving it as it was makes no new version');
  assert.equal(h.seats().size, 3);
  assert.throws(() => keepPlan(new h.constructor({ now: h.now })), /no agreed plan yet/);
});

/** Brings in all of exp-1's numbers at once, with this share of trials paying per version. */
function decide(h, share) {
  const exp = h.experiments.get('exp-1'), n = exp.design.perVariant, at = h.now();
  const paid = v => Math.round(n * share[v]);
  h.data.ingest(OWNER, 'payments', ['A', 'B'].flatMap(version => Array.from({ length: paid(version) }, (_, k) => ({ at, metric: 'payment', value: 6, currency: 'EUR', unit: `${version}${k}`, experiment: 'exp-1', version }))));
  h.data.ingest(OWNER, 'analytics', ['A', 'B'].flatMap(version => [['trial', n], ['paid', paid(version)], ['refunds', 0]].map(([metric, value]) => ({ at, metric, value, experiment: 'exp-1', version }))));
  return h.experiments.get('exp-1');
}

test('after a test everyone gets one version: the winner, or what was there before', async () => {
  const now = clock();
  const { h, ask } = await working({}, now);
  await run(h, ask);
  assert.equal(keeps(h.experiments.get('exp-1')), null, 'a test that hasn’t started changes nothing for anyone');
  await started(h, ask);
  assert.throws(() => shownToAll(h, 'exp-1'), /hasn’t ended/);
  now.add(20 * DAY);
  assert.equal(decide(h, { A: 0.08, B: 0.16 }).result.winner, 'B');
  assert.deepEqual(keeps(h.experiments.get('exp-1')), { version: 'B', name: 'Guided week', won: true });
  const card = todoView(h, todo(h)[0]);
  assert.equal(card.title, 'Show everyone version B');
  assert.match(card.text, /^“A guided first week” is finished\. Version B won: .* From now on everyone gets “Guided week”, and the test can be taken out\.$/);
  readable(h, 'a winner');

  const todos = afterBrief(h, 'exp-1');
  assert.match(todos, /^# A guided first week: the test has ended\n\nThis was an A\/B test for Weekly meal planner\. Version B won, so everyone gets it\./);
  assert.match(todos, /## Version B: Guided week\nA guided first plan on day one\nText customers read: “Make your first plan now: it takes three minutes\.”/);
  assert.match(todos, /- Show version B to everyone, also to people who had version A\.\n- Take out version A \(Control\), and the code that chose a version for each person \(versionFor\)\./);

  /* The agents take it from there, whether or not the owner has said so yet. */
  const asked = ask.calls.length;
  await run(h, ask, { onStep: e => { now.add(1000); readable(h, `next, ${e.kind}`); } });
  const design = ask.calls.slice(asked).find(c => c.includes('design one A/B test'));
  assert.match(design, /exp-1 "A guided first week": concluded\. .* From then on everyone gets version B, "Guided week"\./);
  assert.match(design, /The first is the control: what everyone gets now, with every version that won an earlier test in it/);
  assert.equal(todo(h)[0].kind, 'after', 'it still waits, above the next yes');
  assert.match(whereText(h), /^Waits for you: show everyone version B$/);
  shownToAll(h, 'exp-1');
  assert.ok(!todo(h).some(x => x.kind === 'after'));
  assert.equal(story(h)[0].text, 'Everyone gets version B of “A guided first week” now');
  assert.deepEqual(h.store.events().filter(e => e.type === 'experiment.adopted').map(e => [e.actor, e.subject, e.data]), [[OWNER, 'exp-1', { version: 'B' }]]);
});

test('the flow shows what is done, where the business is now and whose turn it is', async () => {
  const now = clock();
  const { h, ask } = await working({}, now);
  const at = o => flowView(h, o).map(s => (s.state === 'now' ? `> ${s.tag}: ${s.title}` : `${s.state === 'done' ? 'done' : 'later'} ${s.tag}: ${s.title}`));
  assert.deepEqual(at(), ['done Agreed: The plan', '> Ready to go on: Putting the team together', 'later You: Say yes to start it', 'later Real people: Try the versions', 'later The numbers: Decide which one wins']);
  assert.equal(at({ step: nextStep(h) })[1], '> Team at work: Putting the team together');
  assert.equal(turnOf(h), 'you');

  await run(h, ask);
  assert.deepEqual(at().slice(1, 3), ['done The team chose: A guided first week', '> Your turn: Choose how the numbers come in']);
  assert.deepEqual(flowView(h).map(s => s.to), [['plan'], ['tests', 'exp-1'], null, null, null], 'what is done leads to its place');
  connect(h);
  await run(h, ask);
  assert.equal(at()[2], '> Your turn: Get it ready and start it');
  h.approvals.decide(OWNER, todo(h).find(x => x.kind === 'approval').id, 'approve');
  assert.deepEqual(at().slice(2, 4), ['done You said yes: Started today', '> Running: Day 1 of about 18']);
  assert.equal(at({ asks: true })[3], '> Your turn: Day 1 of about 18', 'the owner has numbers to fill in');
  assert.equal(turnOf(h), 'live', 'in the list a running test is running, whatever the day asks');

  h.stop(OWNER, 'Paused by the owner.');
  assert.equal(at()[3], '> Paused: Day 1 of about 18');
  assert.equal(turnOf(h), 'paused');
  goOn(h);
  now.add(20 * DAY);
  decide(h, { A: 0.08, B: 0.16 });
  assert.match(at()[1], /^> Ready to go on: What “A guided first week” showed$/, 'the team goes round again');
  await run(h, ask);
  assert.deepEqual(at().slice(3), ['done Real people: Tried the versions', '> Your turn: Version B for everyone']);
  shownToAll(h, 'exp-1');
  assert.equal(at()[2], '> Your turn: Get it ready and start it', 'the next test');

  const stuck = await working({ passAnalysis: 2 }, clock());
  await run(stuck.h, stuck.ask);
  assert.deepEqual([turnOf(stuck.h), flowView(stuck.h)[1].tag, flowView(stuck.h)[1].title], ['you', 'Your turn', 'What to test first']);
  reopen(stuck.h);
  assert.equal(turnOf(stuck.h), 'you', 'the plan is the owner’s');
});

/* A business with these steps, and its flow in a line for each station: what is done, > where it is now,
   + what goes on beside that, and what comes later. */
const having = async (steps, now = clock(), faults = {}) => {
  const { h, ask } = await working(faults, now);
  h.workflow.use(OWNER, typeof steps === 'string' ? steps : { format: 'agent-harness/workflow@1', steps });
  return { h, ask, now };
};
const line = (h, o) => flowView(h, o).map(s => `${{ now: '>', on: '+', done: 'done', next: 'later' }[s.state]} ${s.tag}: ${s.title}`);
const use = h => h.made.use(OWNER, todo(h).find(x => x.kind === 'made').id);

test('the flow has a station for every step that is plugged in, in the owner’s order', async () => {
  const { h, ask } = await having('new-business');
  assert.deepEqual(line(h), ['done Agreed: The plan', '> Ready to go on: Putting the team together', 'later The team: The offer', 'later The team: The page', 'later The team: Chooses a test', 'later You: Say yes to start it', 'later Real people: Try the versions', 'later The numbers: Decide which one wins']);
  await run(h, ask, { max: 1 });
  assert.equal(line(h, { step: nextStep(h) })[1], '> Team at work: Who your customers are');
  await run(h, ask);
  assert.deepEqual(line(h).slice(1, 4), ['done The team made: Two busy parents', '> Your turn: Read the offer', 'later The team: The page']);
  assert.deepEqual(flowView(h).map(s => s.to), [['plan'], ['team', 'made-1'], null, null, null, null, null, null]);
  assert.deepEqual(flowView(h).map(s => s.pic), ['plan', 'customers', 'offer', 'pages', 'meet', 'yes', 'people', 'win']);
  assert.deepEqual([whereText(h), turnOf(h)], ['Waits for you: read the offer', 'you']);
  readable(h, 'an offer that waits');
  h.stop(OWNER, 'Paused by the owner.');
  assert.equal(line(h)[2], '> Paused: Read the offer');
  goOn(h);

  /* The owner writes the offer, and does without the page. */
  h.made.save(OWNER, 'offer', { title: 'My own offer', parts: h.workflow.step('offer').parts.map(name => ({ name, text: 'My words.' })) });
  await run(h, ask);
  h.made.drop(OWNER, todo(h).find(x => x.kind === 'made').id);
  assert.deepEqual(line(h).slice(2, 5), ['done You wrote: My own offer', 'done Put aside: The week, already planned', '> Ready to go on: Which test to run next']);
  readable(h, 'an offer of the owner’s own');
});

test('what goes on beside the step it is about shows too: a test runs while the team makes something', async () => {
  const { h, ask, now } = await having(['funnel', 'understand', 'test', 'lookback', 'growth']);
  await run(h, ask);
  connect(h);
  await run(h, ask);
  h.approvals.decide(OWNER, todo(h).find(x => x.kind === 'approval').id, 'approve');
  assert.deepEqual(line(h), ['done Agreed: The plan', 'done The team made: From a search to every Sunday', 'done The team chose: A guided first week', 'done You said yes: Started today', '> Running: Day 1 of about 18', 'later The numbers: Decide which one wins', 'later The team: Look back']);
  h.workflow.plug(OWNER, 'content', { at: 1 });
  assert.deepEqual([line(h)[1], line(h)[5]], ['> Ready to go on: What to post this week', '+ Running: Day 1 of about 18']);
  assert.deepEqual(flowView(h)[5].to, ['numbers'], 'the numbers are for the owner to fill in, also now');
  assert.equal(line(h, { asks: true })[5], '+ Your turn: Day 1 of about 18');
  await run(h, ask);
  assert.deepEqual([line(h)[1], line(h)[5]], ['> Your turn: Read the content plan', '+ Running: Day 1 of about 18']);
  assert.equal(stepsNow(h).map(s => `${s.name}: ${s.label}`).join(', '), 'Content plan: Waits for your yes, Marketing and sales funnel: Done, Understand the problem: Done, Test with real people: Running, Look back: Later, Watch for growth: Beside the others');
  readable(h, 'two things at once');
  use(h);

  /* Without its step the test still goes on until it has its answer. */
  h.workflow.unplug(OWNER, 'test');
  assert.deepEqual(line(h).slice(-4), ['done The team chose: A guided first week', 'done You said yes: Started today', '> Running: Day 1 of about 18', 'later The numbers: Decide which one wins']);
  h.workflow.undo(OWNER);

  /* After the test the team first looks back on it; then everyone gets the version that won. */
  now.add(20 * DAY);
  decide(h, { A: 0.08, B: 0.16 });
  assert.deepEqual(line(h).slice(-2), ['done The numbers: Version B won', '> Ready to go on: What the last test taught']);
  await run(h, ask);
  assert.deepEqual(line(h).slice(-2), ['> Your turn: Version B for everyone', 'done The team made: A finished example works']);
  readable(h, 'after a test');
});

test('steps that are all done say what the owner can do, or when one comes back', async () => {
  const once = await having(['pages']);
  await run(once.h, once.ask);
  use(once.h);
  assert.deepEqual(line(once.h), ['done Agreed: The plan', 'done The team made: The week, already planned', '> Your turn: Plug in the next step']);
  assert.deepEqual([whereText(once.h), turnOf(once.h), todoView(once.h, todo(once.h)[0]).title], ['Every step is done', 'you', 'Every step is done']);
  readable(once.h, 'every step done');

  /* A test was designed, but the owner took testing out before it started: it asks for nothing any more. */
  const weekly = await having(['test', 'content']);
  await run(weekly.h, weekly.ask);
  assert.ok(todo(weekly.h).some(x => x.kind === 'task'));
  weekly.h.workflow.unplug(OWNER, 'test');
  await run(weekly.h, weekly.ask);
  use(weekly.h);
  assert.deepEqual(todo(weekly.h), []);
  assert.deepEqual(line(weekly.h), ['done Agreed: The plan', '> Done for now: Again on Mon 8 Mar']);
  assert.deepEqual([whereText(weekly.h), turnOf(weekly.h)], ['The content plan is due again on Mon 8 Mar', '']);
  readable(weekly.h, 'a step that comes back');
  weekly.now.add(7 * DAY);
  assert.deepEqual(line(weekly.h)[1], '> Ready to go on: What to post this week');
});

test('the story tells what was made and what the owner did with it, and arranging the steps is one thing', async () => {
  const { h, ask } = await having('new-business');
  const said = n => story(h, { limit: n }).map(e => e.text);
  assert.deepEqual(said(1), ['You switched to “New business”']);
  h.workflow.plug(OWNER, { name: 'Recipe of the week', task: 'One recipe.', parts: ['The recipe', 'What it costs'] }, { at: 1 });
  h.workflow.move(OWNER, 'own-1', 2);
  h.workflow.unplug(OWNER, 'growth');
  h.workflow.unplug(OWNER, 'test');
  h.workflow.undo(OWNER);
  const [one] = story(h, { limit: 1 });
  assert.deepEqual([one.text, one.detail], ['You changed the steps', 'You switched to “New business”. You plugged in “Recipe of the week”. You moved “Recipe of the week”. You took out “Watch for growth”.'], 'what was undone didn’t happen');
  await run(h, ask);
  assert.deepEqual(said(3), ['The team made the offer: “Seven dinners, five minutes”', 'The team made “Recipe of the week”', 'The team made the picture of your customers: “Two busy parents”']);
  assert.deepEqual(story(h, { limit: 1 })[0].to, ['team', 'made-3']);
  h.made.back(OWNER, 'made-3', 'Say what it costs first.');
  assert.deepEqual([said(1)[0], story(h, { limit: 1 })[0].detail], ['You sent the offer back to the team', '“Say what it costs first.”']);
  assert.deepEqual([madeView(h, 'made-3').label, madeView(h, 'made-3').note], ['Being made again', 'Say what it costs first.']);
  await run(h, ask);
  use(h);
  assert.equal(said(1)[0], 'You said yes to the offer');
  h.made.drop(OWNER, 'made-4');
  assert.equal(said(1)[0], 'You put the offer aside');
  h.made.save(OWNER, 'offer', { title: 'Mine', parts: h.workflow.step('offer').parts.map(name => ({ name, text: 'My words.' })) });
  assert.equal(said(1)[0], 'You wrote the offer: “Mine”');
  /* What counts now, in the order of the steps; what came before it only when asked for. */
  assert.deepEqual(madeList(h), { ids: ['made-1', 'made-2', 'made-5'], earlier: 2 });
  assert.deepEqual(madeList(h, { all: true }).ids, ['made-1', 'made-2', 'made-5', 'made-4', 'made-3']);
  assert.deepEqual(['made-1', 'made-5'].map(id => madeView(h, id)).map(m => [m.label, m.mine, m.thing, m.serves, m.chance]), [['In use', false, 'the picture of your customers', ['More trial users become paying customers'], 33], ['In use', true, 'the offer', ['More trial users become paying customers'], null]]);

  /* A meeting that a change of the steps ended isn't a failure of the team's. */
  await run(h, ask, { max: 2 });
  h.workflow.unplug(OWNER, 'pages');
  const met = meetingView(h, h.meeting.all().at(-1).id);
  assert.deepEqual([met.title, met.label, met.tone, met.decided], ['What the page says', 'Stopped', '', 'You took this step out.']);
  assert.equal(said(1)[0], 'You took out “The page”');
  readable(h, 'steps of the owner’s own');
});

test('an idea from the leverage map reads as what it is worth, what to try, what it costs, and what came of it', async () => {
  const { h, ask, now } = await having('zero', clock(), { budget: 0 });
  assert.equal(sizeText(h), 'Your plan costs €0 a day, so the team has its smallest size: 3 agents.');
  await run(h, ask);
  const card = () => { const v = todoView(h, todo(h)[0]); return [v.title, v.text]; };
  assert.deepEqual(card(), ['Read the idea the team found', 'If you say yes, you try it once. What you measure then decides whether the team builds on it.']);
  assert.deepEqual([line(h)[1], whereText(h), turnOf(h)], ['> Your turn: Read the idea', 'Waits for you: read the idea the team found', 'you']);
  /* The test is free, in the owner's time. What it may cost later is a list of its own, and what nobody knows is said. */
  const { sheet } = madeView(h, 'made-1');
  assert.deepEqual([sheet.wayName, sheet.wayLine, sheet.uses, sheet.before, sheet.after], ['Inform', 'Improve a decision', ['Existing knowledge', 'Time and repetition'], 'A list in any order', 'One walk through the shop']);
  assert.deepEqual([sheet.free, sheet.time, sheet.measure, sheet.rule, sheet.trial], ['€0', 'about 60 minutes of your time', 'Minutes in the shop for the same ten things', 'It holds when that goes down by at least 15%. Anything less, and you drop the idea.', null]);
  assert.deepEqual(sheet.costs, [{ what: 'A map of every shop', text: 'nobody knows how much yet' }, { what: 'Someone who keeps the maps right', text: '€200 a month' }]);
  /* What it is worth to people is a guess until they were asked. */
  const { saves } = sheet;
  assert.deepEqual([saves.title, saves.label, saves.back, saves.use, saves.worth, saves.text, saves.source, saves.first], ['Opportunity cost saved', 'A guess so far', '15 minutes in the shop a week', 'Eat with the children', '', 'Nobody knows yet what it is worth to them.', 'Based on: one trip the owner timed', '']);
  const p = sheetParts(madeView(h, 'made-1'));
  assert.ok(Object.values(p).length === 7 && Object.values(p).every(Boolean));
  assert.match(p.test, /^Shop twice with the same ten things/);
  const met = () => meetingView(h, h.meeting.all()[0].id);
  assert.deepEqual([met().title, met().label], ['What to try first, at no cost', 'Decided']);
  assert.match(met().proposals[0].text, /^A list in any order → One walk through the shop\. Most people think “[^”]+”, and this idea says “[^”]+”\. What people get back: 15 minutes in the shop a week\. Shop twice/);
  readable(h, 'an idea to read');

  h.made.use(OWNER, 'made-1');
  now.add(1000);
  assert.deepEqual(card(), ['Try “The list in the order of the shop” once', 'What you measure decides: the team builds on it, or drops it and looks for another.']);
  assert.deepEqual([line(h)[1], whereText(h), madeView(h, 'made-1').label, stepsNow(h)[0].label], ['> Your turn: Try the idea once', 'Waits for you: try “The list in the order of the shop” once', 'You try it once', 'You try it once']);
  assert.deepEqual(madeList(h).ids, ['made-1']);
  readable(h, 'an idea to try');

  /* It doesn't hold: what was measured is said, and the team looks for another. */
  h.made.tried(OWNER, 'made-1', { before: 40, after: 39, minutes: 100, note: 'I waited at the till.' });
  now.add(1000);
  assert.deepEqual(story(h, { limit: 1 }).map(e => [e.text, e.detail]), [['You tried “The list in the order of the shop”, and it doesn’t hold', 'From 40 to 39: 2.5% less. It doesn’t hold, because it had to go down by at least 15%. So most people were right: “Shopping takes long because the shop is big and busy”.']]);
  assert.deepEqual([madeView(h, 'made-1').label, madeView(h, 'made-1').sheet.trial.time, madeView(h, 'made-1').sheet.trial.note], ['Tried, and dropped', 'It took you 1.5 hours.', 'I waited at the till.']);
  assert.equal(madeView(h, 'made-1').sheet.saves.title, 'Opportunity cost it would have saved', 'nobody gets anything back from an idea that was dropped');
  assert.deepEqual([line(h)[1], met().outcome], ['> Ready to go on: What to try first, at no cost', 'The forecast didn’t come true.']);
  readable(h, 'an idea that didn’t hold');

  /* The next one does. It is the first thing the flow says is done. */
  await run(h, ask);
  h.made.use(OWNER, 'made-2');
  h.made.tried(OWNER, 'made-2', { before: 40, after: 30 });
  now.add(1000);
  assert.deepEqual(line(h).slice(1, 3), ['done You tried it, and it holds: The list in the order of the shop', '> Ready to go on: What the offer says']);
  assert.equal(story(h, { limit: 1 })[0].text, 'You tried “The list in the order of the shop”, and it holds');
  readable(h, 'an idea that holds');

  /* Without the test, that is what it says; and a forecast nothing answered was still a decision. */
  const went = await having('zero');
  await run(went.h, went.ask);
  went.h.made.use(OWNER, 'made-1');
  went.now.add(1000);
  went.h.made.skip(OWNER, 'made-1');
  const [skipped] = went.h.meeting.all().map(r => meetingView(went.h, r.id));
  assert.deepEqual([skipped.label, skipped.outcome], ['Decided', 'Nothing showed whether their forecast was right.']);
  assert.equal(story(went.h, { limit: 1 })[0].text, 'You went on with “The list in the order of the shop” without trying it');
  assert.equal(madeView(went.h, 'made-1').sheet.trial.text, 'You went on without trying it.');
  assert.equal(line(went.h)[1], 'done The team found: The list in the order of the shop');
  readable(went.h, 'an idea without its test');
});

test('what a change is worth to people reads as they said it, in the card, the story and the pit stop', async () => {
  const { h, ask, now } = await having('zero', clock(), { budget: 0 });
  await run(h, ask);
  h.made.use(OWNER, 'made-1');
  const saves = () => madeView(h, 'made-1').sheet.saves, last = () => { const [e] = story(h, { limit: 1 }); return [e.text, e.detail, e.tone]; };
  const found = more => { now.add(1000); h.made.worth(OWNER, 'made-1', { known: 'heard', source: 'My neighbour and her sister', ...more }); };
  found({ amount: 25, worth: 7.5 });
  assert.deepEqual([saves().label, saves().tone, saves().back, saves().worth, saves().each, saves().text, saves().source, saves().first], ['They told you', 'good', '25 minutes in the shop a week', '€7.50 a week', '€0.30 for each', '', 'My neighbour and her sister', 'The first guess: 15 minutes in the shop a week.']);
  assert.deepEqual(last(), ['You found out what “The list in the order of the shop” is worth to people', '25 minutes in the shop a week, worth €7.50 a week to them. My neighbour and her sister.', 'good']);
  readable(h, 'what people said');
  found({ known: 'seen', source: 'The till slips of four weeks', worth: 6 });
  assert.deepEqual([saves().label, saves().worth], ['The numbers show it', '€6 a week']);

  /* They have no other use for it: that is said as plainly, and what to do about it. */
  found({ none: true, source: 'Two neighbours who shop online' });
  assert.deepEqual([saves().label, saves().tone, saves().use, saves().worth, saves().text], ['Saves nothing yet', 'bad', '', '', 'They have no other use for it. Look for people who do.']);
  assert.deepEqual(last().slice(1), ['They have no other use for what they get back, so it saves them nothing yet.', 'bad']);
  readable(h, 'a change that saves nobody anything');

  /* At the pit stop it is one of the facts next to the plan. */
  const small = () => stopView(h, { facts: h.pitstop.facts(), review: { advice: 'go_on', changes: [] } }).plan.small;
  assert.doesNotMatch(small(), /change/, 'the team doesn’t build on it before it was tried');
  h.made.tried(OWNER, 'made-1', { before: 40, after: 30 });
  assert.match(small(), /People have no other use for what the change gives them back\./);
  found({ use: 'Read to the children', worth: 5 });
  assert.match(small(), /The change is worth €5 a week to the people who need it\./);

  /* An idea from before this was asked: nobody has looked at it, and nothing is made up. */
  const m = h.made.get('made-1'), { saves: _, ...sheet } = m.sheet;
  h.store.put('made', 'made-1', { ...m, sheet, found: undefined }, h.now());
  assert.deepEqual([saves().title, saves().label, saves().text], ['Opportunity cost saved', '', 'Nobody has looked at this yet.']);
  assert.match(small(), /What the change is worth to people is still a guess\./);
  readable(h, 'an idea from before');
});

test('what an idea still misses is asked for in the words of the form', async () => {
  const { h, ask } = await having('zero');
  await run(h, ask);
  const was = h.made.get('made-1');
  const says = fn => { try { fn(); } catch (e) { return plain(h, e.message); } return assert.fail('nothing was refused'); };
  const save = sheet => () => h.made.save(OWNER, 'leverage', { title: 'Mine', parts: was.parts, sheet: { ...was.sheet, ...sheet } });
  const measure = more => ({ measure: { ...was.sheet.measure, ...more } }), gain = more => ({ saves: { ...was.sheet.saves, ...more } });
  for (const [sheet, text] of [
    [{ uses: [] }, 'Tick one to four things that do the work already.'],
    [{ minutes: NaN }, 'Fill in how many minutes the first test takes: a whole number, at most 480. That is one working day.'],
    [measure({ what: '' }), 'Say what you count or measure, before and after.'],
    [measure({ least: NaN }), 'Fill in the smallest change that counts: a number above 0.'],
    [gain({ what: '' }), 'Say what people get back, in a few words, like “crane hours”.'],
    [gain({ what: '3 hours a day' }), 'Write “3 hours a day” without the number and how often: those have their own place.'],
    [gain({ use: '' }), 'Say what the best other thing is that they would do with it.'],
    [gain({ amount: NaN }), 'Fill in how much they get back as a number, or leave it empty while nobody knows.'],
    [gain({ worth: NaN }), 'Fill in what it is worth to them as a number, or leave it empty while nobody knows.'],
    [gain({ known: 'heard', source: '' }), 'Say who told you, or which numbers show it. Without that it is a guess.'],
    [{ costs: [{ what: 'A van', amount: NaN }] }, 'Fill in what “A van” costs as a number, or leave it empty while nobody knows.'],
  ]) assert.equal(says(save(sheet)), text);
  assert.equal(says(() => h.made.tried(OWNER, 'made-1', { before: 1, after: 1 })), 'Say yes to “The list in the order of the shop” first, and then try it.');
  h.made.use(OWNER, 'made-1');
  assert.equal(says(() => h.made.tried(OWNER, 'made-1', { before: 40 })), 'Fill in what you measured after the change: a number, 0 or more.');
  assert.equal(says(() => h.made.tried(OWNER, 'made-1', { before: 0, after: 0 })), 'It was 0 before, so it can’t go down. Measure something that is there, or go on without the test.');
  h.made.tried(OWNER, 'made-1', { before: 40, after: 30 });
  assert.equal(says(() => h.made.skip(OWNER, 'made-1')), '“The list in the order of the shop” isn’t being tried now.');
});

test('without a winner everyone gets version A again, unless a newer test has started', async () => {
  const now = clock();
  const { h, ask } = await working({}, now);
  await started(h, ask);
  now.add(20 * DAY);
  assert.equal(decide(h, { A: 0.08, B: 0.08 }).result.winner, null);
  let card = todoView(h, todo(h)[0]);
  assert.equal(card.title, 'Show everyone version A again');
  assert.match(card.text, /^“A guided first week” is over\. .* Everyone gets “Control” again, and the test can be taken out\.$/);
  assert.match(afterBrief(h, 'exp-1'), /Everyone gets version A again\.[\s\S]*- Take out version B \(Guided week\)/);
  /* The next test replaces it on the page, so the card for the old one goes. */
  await run(h, ask);
  h.approvals.decide(OWNER, todo(h).find(x => x.kind === 'approval').id, 'approve');
  assert.equal(h.experiments.get('exp-2').status, 'running');
  assert.ok(!todo(h).some(x => x.kind === 'after'));
  dropTest(h, 'exp-2', 'The page broke.');
  assert.equal(todo(h)[0].id, 'exp-2');
  card = todoView(h, todo(h)[0]);
  assert.match(card.text, /^“A guided first week” is over\. You ended it\. The page broke\. Everyone gets “Control” again/);

  /* A test dropped before it started was never shown to anyone. */
  const early = await working({}, clock());
  await run(early.h, early.ask);
  connect(early.h);
  await run(early.h, early.ask);
  dropTest(early.h, 'exp-1');
  assert.equal(early.h.experiments.get('exp-1').status, 'stopped');
  assert.ok(!todo(early.h).some(x => x.kind === 'after'));
});

test('a test that waits for free trials to end says so, wherever its length is read', async () => {
  const now = clock();
  const { h, ask } = await working({ wait: 14 }, now);
  await run(h, ask, { onStep: e => { now.add(1000); readable(h, `waiting, ${e.kind}`); } });
  assert.match(ask.calls.find(c => c.includes('Task: vote.') && c.includes('Guided week')), /units per version at 100 a day: about 18 days and a wait of 14: people count 14 days after they start\./);
  assert.match(ask.calls.find(c => c.includes('design one A/B test')), /- wait: how many days pass before it is clear whether someone does it: 14 when people pay after a 14-day free trial, 0 when they decide at once\./);
  assert.equal(testView(h, 'exp-1').size, 'It needs 882 trials for each version: about 18 days if 100 come in a day. People count 14 days after they start, because only then it’s clear what they do. So it takes about 32 days in all.');
  assert.match(brief(h, 'exp-1'), /every day and for each version\nCount each person 14 days after they started, not before: only then it’s clear what they did\.\n- paying customers/);
  await started(h, ask);
  const t = testView(h, 'exp-1');
  assert.deepEqual([t.day, t.wait], [{ n: 1, of: 32 }, { days: 14, from: '2027-03-15' }]);
  assert.equal(whereText(h), '“A guided first week” is running, day 1 of about 32');
  readable(h, 'running with a wait');
});
