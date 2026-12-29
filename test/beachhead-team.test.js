/* The lowest hanging fruit and the app's agents: each of them looks for a small group with one need somewhere else,
   the owner asks a few people in the groups the team chose, and what those people did decides who the rest is made
   for: until that group is captured completely, and then the next one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { BEACH } from '../src/beachhead.js';
import { nextStep, questionsAhead, run, todo } from '../app/agents.js';
import { flowView, madeView, stepsNow, story, todoView } from '../app/words.js';
import { beachCard, besideBeach, wentText } from '../app/beachhead.js';
import { atPitStop, clock, connect, readable, working } from './business.js';
import { BOATS, CLUB, HOUSES, NEXT, NURSES, SQUARE } from './groups.js';

const MEETING = ['draft', 'vote', 'estimate', 'talk', 'reestimate'];
const MAKE = 'Task: make your own version of “Lowest hanging fruit”', OFFER = 'Task: make your own version of “The offer”', PAGE = 'Task: make your own version of “The page”', TEST = 'design one A/B test';
const DAY = 86400000;
const all = (ask, marker) => ask.calls.filter(c => c.includes(marker));
const last = (ask, marker) => all(ask, marker).at(-1);
const did = (asked, yes, paid = 0, got, out) => ({ asked, yes, paid, ...(got === undefined ? {} : { in: got, out }) });
/** What the owner sees them do once the group is captured completely. */
const ALL = { same: 'yes', back: 'yes', come: 'yes', tell: 'yes', whole: 'yes' }, YOURS = { ...did(30, 17, 10, 60, 22), seen: ALL };
const forecast = h => h.meeting.all().find(r => r.link && r.link.trial === 'made-1');
const line = h => flowView(h).map(s => `${{ now: '>', on: '+', done: 'done', next: 'later' }[s.state]} ${s.tag}: ${s.title}`);
const label = h => stepsNow(h).find(s => s.id === BEACH).label;

/** A business whose team starts with the lowest hanging fruit, and then makes an offer, a page and a test. */
const small = async (faults, now = clock()) => {
  const { h, ask } = await working(faults, now);
  h.workflow.use(OWNER, 'beachhead-first');
  return { h, ask, now };
};
/** The same, after the owner said yes and asked ten people in every group: counts, in the order of the sheet. */
const asked = async (counts, faults, now) => {
  const b = await small(faults, now);
  await run(b.h, b.ask);
  b.h.made.use(OWNER, 'made-1');
  b.h.made.asked(OWNER, 'made-1', Object.fromEntries(counts.map((c, n) => [n, c])));
  return b;
};
const GATE = [did(10, 6), did(10, 2), did(10, 1)];
/** The owner says yes to what the team made, until it waits for something else. */
async function agreeing(h, ask) {
  let r = await run(h, ask);
  while (r.waiting.why === 'made' && r.waiting.step !== BEACH) { h.made.use(OWNER, r.waiting.made); r = await run(h, ask); }
  return r;
}

test('each agent looks for a group somewhere else, and the owner says yes to who is asked', async () => {
  const { h, ask } = await small();
  assert.equal(questionsAhead(h), 15, 'one meeting, and then it is the owner’s turn');
  const r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['team', ...MEETING]);
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'made', made: 'made-1', step: BEACH });

  const drafts = all(ask, MAKE), p = drafts[0];
  assert.deepEqual(drafts.map(d => /Where you start looking: “([^”]+)”/.exec(d)[1]), ['Who you know already', 'Who comes already', 'Who makes do']);
  assert.match(p, /The meeting: Which minimum viable segment does this business capture now, and who comes after them\?/);
  assert.match(p, /How to find the lowest hanging fruit:\nWhich minimum viable segment can this business capture first/);
  assert.match(p, /everybody in it needs the same/);
  assert.match(p, /"same": /);
  assert.match(p, /"only": /);
  assert.match(p, /The plan leads/);
  assert.match(p, /What they say about it counts for nothing/);
  assert.match(p, /never by health, belief or origin/);
  assert.match(p, /"beach": \{/);
  assert.match(p, /usually two or three sentences/);
  assert.doesNotMatch(p, /Make the thing itself, ready to use|"sheet": \{|"model": \{|undefined|\[object/);

  /* What was written loosely is read as meant, and a guess stays a guess. */
  const vote = last(ask, 'Task: vote.');
  assert.equal([...vote.matchAll(/^- draft-/gm)].length, 3);
  assert.match(vote, /What counts: Leave an address and pick a day to start\. The owner asks 10 people of each group, and at least 3 of them have to do it\n/);
  assert.match(vote, new RegExp(`Group 1: ${SQUARE}\\. Hangs low, whoever wrote this thinks\\. Ask 10 of them\\n`));
  assert.doesNotMatch(vote, /the team thinks/);
  assert.match(last(ask, 'Task: round 1.'), /once (?:people in every group|they|people) were asked/);

  assert.deepEqual(todo(h).map(x => [x.kind, x.id]), [['made', 'made-1']]);
  assert.equal(todoView(h, todo(h)[0]).title, 'Which small group comes first?');
  assert.match(todoView(h, todo(h)[0]).text, /^The agents found 3 small groups that may be easy to capture, and in each everybody needs the same\./);
  assert.equal(line(h)[1], '> Your turn: See who hangs low');
  assert.deepEqual(h.made.get('made-1').beach.groups.map(g => g.name), [SQUARE, NURSES, HOUSES], 'the lowest first, by the team’s own signs');
  readable(h, 'groups that wait for a yes');
});

test('what people did decides who comes first, and the offer, the page and the test are for them', async () => {
  const { h, ask } = await small();
  await run(h, ask);
  h.made.use(OWNER, 'made-1');
  assert.deepEqual(nextStep(h), { kind: 'wait', why: 'ask', made: 'made-1', step: BEACH });
  assert.deepEqual([todo(h).map(x => x.kind), questionsAhead(h), label(h)], [['ask'], 0, 'You ask a few people']);
  assert.match(todoView(h, todo(h)[0]).text, /^Ask 10 people in every group for the same small step/);
  const before = ask.calls.length;
  await run(h, ask);
  assert.equal(ask.calls.length, before, 'nobody goes on before people were asked');
  readable(h, 'the owner asks people');

  h.made.asked(OWNER, 'made-1', { 0: did(10, 2), 1: did(10, 5) });
  assert.equal(nextStep(h).why, 'ask', 'one group wasn’t asked yet');
  h.made.asked(OWNER, 'made-1', { 2: { ...did(10, 1), note: 'The house has to agree.' } });
  assert.equal(h.made.beachNow().group.name, NURSES, 'and not the one the team put first');
  assert.equal(forecast(h).outcome, 0, 'so the team was wrong about its first group, and knows it');
  assert.deepEqual([nextStep(h).call, label(h)], [{ work: 'make', subject: 'offer' }, 'Product market fit']);
  assert.deepEqual(line(h).slice(1, 3), [`done Your beachhead: ${NURSES}`, '> Ready to go on: What the offer says']);
  assert.equal(story(h)[0].text, `Your beachhead is “${NURSES}”`);
  readable(h, 'a beachhead');

  await agreeing(h, ask);
  for (const [marker, what] of [[OFFER, 'the offer'], [PAGE, 'the page'], [TEST, 'the test']]) {
    const p = last(ask, marker);
    assert.match(p, new RegExp(`The team captures one small group of people completely, all with the same need, and then the one next to it, over and over, until this business is the only one\\. Now that is “${NURSES}”, and everybody else waits\\.`), what);
    assert.match(p, /The first step they were asked to take: leave an address and pick a day to start\. 5 of 10 did it\. Nobody pays yet\./, what);
    assert.match(p, /They all need this: a warm meal during a late shift\./, what);
  }
  assert.deepEqual(h.made.inUse().map(m => [m.step, m.aims ? m.aims.name : null]), [[BEACH, null], ['offer', NURSES], ['pages', NURSES]]);
  assert.match(last(ask, TEST), /about 60 people/, 'the group is too small for most tests, and whoever designs one knows that');
});

test('nobody wanted it: the team finds others, and knows what people did', async () => {
  const { h, ask } = await asked([{ ...did(10, 1), note: 'They have their own list.' }, did(10, 0), did(10, 2)]);
  assert.deepEqual([h.made.get('made-1').status, nextStep(h).call], ['failed', { work: 'make', subject: BEACH }]);
  assert.deepEqual([story(h)[0].text, story(h)[0].tone], ['No group hangs low enough', 'bad']);
  assert.equal(madeView(h, 'made-1').label, 'No group hangs low');
  assert.equal(forecast(h).outcome, 0, 'the forecast of the meeting is held against it');
  readable(h, 'no group hangs low');

  const r = await run(h, ask);
  assert.equal(r.waiting.made, 'made-2');
  const p = last(ask, MAKE);
  assert.match(p, /The owner asked these people, and no group hangs low, so find others, with what they did/);
  assert.match(p, new RegExp(`“${SQUARE}”: 1 of 10 did it \\(leave an address and pick a day to start\\), which is too few\\. They said: “They have their own list”\\.`));
  assert.deepEqual(all(ask, MAKE).slice(-3).map(d => /Where you start looking: “([^”]+)”/.exec(d)[1]), ['Who comes already', 'Who makes do', 'Who is together'], 'everybody looks somewhere else than the last time');
  assert.deepEqual(h.made.latest(BEACH).beach.groups.map(g => g.name), [CLUB, BOATS]);
  assert.equal(todoView(h, todo(h)[0]).title, 'Which small group comes first?', 'no group was captured yet');
  readable(h, 'other groups');
});

test('a group that is captured: the team goes on to the people next to it, and makes what it made again for them', async () => {
  const { h, ask, now } = await asked(GATE);
  await agreeing(h, ask);
  now.add(8 * DAY);
  h.made.asked(OWNER, 'made-1', { 0: YOURS });
  assert.deepEqual([nextStep(h).call, label(h)], [{ work: 'make', subject: BEACH }, 'Now']);
  assert.deepEqual([story(h)[0].text, story(h)[0].detail], [`You captured “${SQUARE}”`, 'Everybody there who needs this comes to you.']);
  let r = await run(h, ask);
  assert.deepEqual([r.waiting.why, r.waiting.step, h.made.get('made-1').status], ['made', BEACH, 'in_use'], 'the team keeps what it has until the next group is there');
  const p = last(ask, MAKE);
  assert.match(p, /The group the team captured is in it, so find who comes after them/);
  assert.match(p, new RegExp(`“${SQUARE}”: 17 of 30 did it, and 10 paid .*and that group is captured`));
  const item = todoView(h, todo(h)[0]);
  assert.equal(item.title, 'Which small group comes next?');
  assert.match(item.text, new RegExp(`2 small groups who may come after “${SQUARE}”, and in each everybody needs the same`));
  readable(h, 'who comes next');

  /* The next group, and everything that was made for the first one is held against it. */
  const next = h.made.latest(BEACH);
  h.made.use(OWNER, next.id);
  const n = next.beach.groups.findIndex(g => g.name === NEXT);
  h.made.asked(OWNER, next.id, Object.fromEntries(next.beach.groups.map((g, i) => [i, did(10, i === n ? 7 : 1)])));
  assert.equal(h.made.beachNow().group.name, NEXT);
  assert.deepEqual(h.made.rings().map(x => [x.name, x.state]).slice(0, 2), [[SQUARE, 'won'], [NEXT, 'now']]);
  assert.deepEqual(nextStep(h).call, { work: 'make', subject: 'offer' });
  r = await run(h, ask);
  assert.equal(r.waiting.step, 'offer');
  assert.match(last(ask, OFFER), new RegExp(`It wasn’t made for “${NEXT}”, the group the team captures now: keep what fits them, and change what doesn’t`));
  readable(h, 'the second beachhead');
});

test('nobody is left: the team stops looking for a next group and goes on with the rest, until there is somebody after all', async () => {
  const { h, ask, now } = await asked(GATE);
  await agreeing(h, ask);
  now.add(8 * DAY);
  h.made.asked(OWNER, 'made-1', { 0: YOURS });
  h.made.alone(OWNER, 'made-1');
  assert.deepEqual([label(h), story(h)[0].text], ['The only one', 'You are the only one in dinner plans for people who have no time to think about them']);
  const before = all(ask, MAKE).length;
  await agreeing(h, ask);
  assert.equal(all(ask, MAKE).length, before, 'nobody looks for a next group');
  readable(h, 'the only one');
  h.made.alone(OWNER, 'made-1', false);
  assert.deepEqual([nextStep(h).call, story(h)[0].text], [{ work: 'make', subject: BEACH }, 'There is somebody next after all']);
});

test('a group that is made smaller: the team works for them, on the one thing they all need', async () => {
  const { h, ask } = await asked(GATE);
  await agreeing(h, ask);
  h.made.narrow(OWNER, 'made-1', { name: 'Parents who fetch two children', same: 'One list for the whole week', size: 14 });
  assert.deepEqual([story(h)[0].text, story(h)[0].detail], ['You made your beachhead smaller: “Parents who fetch two children”', 'They all need this: one list for the whole week.']);
  assert.deepEqual(nextStep(h).call, { work: 'make', subject: 'offer' }, 'what was made for the bigger group is made again');
  await run(h, ask);
  const p = last(ask, OFFER);
  assert.match(p, /Now that is “Parents who fetch two children”/);
  assert.match(p, /They all need this: one list for the whole week\./);
  readable(h, 'a smaller group');
  h.made.narrow(OWNER, 'made-1', { same: 'One list, and one time shopping' });
  assert.equal(story(h)[0].text, 'You wrote down what “Parents who fetch two children” all need');
});

test('a whole market is no group: the agent is told why, and asked once more', async () => {
  const { h, ask } = await small({ bigGroup: true });
  const r = await run(h, ask);
  assert.equal(r.waiting.why, 'made');
  const again = all(ask, MAKE).filter(p => /has 2,000,000 people\. That is a market, and nobody captures that in one go/.test(p));
  assert.equal(again.length, 1);
  assert.equal(all(ask, MAKE).length, 4);
  assert.ok(!all(ask, 'Task: vote.').some(p => /2,000,000/.test(p)), 'nobody votes on a market');
});

test('once a week the owner is asked how it goes, and the team goes on meanwhile', async () => {
  const { h, ask, now } = await asked(GATE);
  await agreeing(h, ask);
  const kinds = () => todo(h).map(x => x.kind);
  assert.ok(!kinds().includes('count'), 'they were asked a moment ago');
  now.add(7 * DAY);
  assert.ok(kinds().includes('count'));
  assert.equal(todoView(h, todo(h).find(x => x.kind === 'count')).title, 'What do you see them do now?');
  readable(h, 'a week later');
  h.stop(OWNER, 'Paused by the owner.');
  assert.ok(!kinds().includes('count'), 'nothing is asked while everything is paused');
  h.resume(OWNER);
  h.made.asked(OWNER, 'made-1', { 0: { ...did(20, 11, 4, 24, 10), seen: { same: 'yes', back: 'yes' } } });
  assert.ok(!kinds().includes('count'));
  assert.equal(label(h), 'Organic growth', 'it fits, so now new ones have to come by themselves');
  assert.equal(story(h)[0].text, `You filled in how it goes with “${SQUARE}”`);
  now.add(7 * DAY);
  assert.ok(kinds().includes('count'));
  h.made.onward(OWNER, 'made-1');
  assert.ok(!kinds().includes('count'), 'a group that is captured needs no more counting');
});

test('when the owner takes the step out nobody promises to look further, and everything made for the first group stays until it is captured', async () => {
  const seen = x => String(x).replace(/<svg[^]*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const card = h => seen(beachCard(h, { asking: '', opened: {} })), offer = h => h.made.aimOf(h.workflow.step('offer'));
  const { h, ask } = await asked(GATE);
  await run(h, ask);
  assert.match(card(h), /Let the team look for others/);
  h.workflow.unplug(OWNER, BEACH);
  const { need, ...them } = offer(h);
  assert.deepEqual(them, { id: 'made-1', name: SQUARE }, 'the team still captures them');
  assert.deepEqual(Object.keys(need), ['job', 'pain', 'gain'], 'and works from what they need');
  assert.doesNotMatch(card(h), /Let the team look for others/);
  assert.match(card(h), /The step that finds small groups isn’t in your workflow\. Plug it in again, and the team looks for others\. Plug it in/);
  assert.match(seen(besideBeach(h)), new RegExp(`^One group after the other Now ${SQUARE} Next ${NEXT} In the end The only one in dinner plans .*Plug it in$`));
  h.made.asked(OWNER, 'made-1', { 0: { ...did(40, 20, 12, 72, 10), seen: ALL } });
  assert.equal(wentText(h), `You captured “${SQUARE}”, completely.`);
  assert.match(card(h), /This group is yours, completely\..*Plug it in again, and the team looks for who comes next\. Plug it in 12 people pay\. It earned €62 so far\./);
  assert.equal(offer(h), null, 'and after that everybody can come');
  h.workflow.plug(OWNER, BEACH);
  assert.equal(wentText(h), `You captured “${SQUARE}”, completely. The team looks for who comes next.`);
  assert.deepEqual(offer(h), { ...them, need });

  const none = await small();
  await run(none.h, none.ask);
  none.h.made.use(OWNER, 'made-1');
  none.h.workflow.unplug(OWNER, BEACH);
  none.h.made.asked(OWNER, 'made-1', { 0: did(10, 0), 1: did(10, 1), 2: did(10, 0) });
  assert.deepEqual([story(none.h)[0].text, story(none.h)[0].detail], ['No group hangs low enough', '']);
});

test('at a pit stop the team holds the beachhead against the facts as well', async () => {
  const now = clock(), { h, ask } = await asked(GATE, {}, now);
  await agreeing(h, ask);
  connect(h);
  await run(h, ask);
  h.approvals.decide(OWNER, todo(h).find(x => x.kind === 'approval').id, 'approve');
  now.add(2 * DAY);
  h.experiments.abort(OWNER, 'exp-1', 'Enough seen.');
  h.made.asked(OWNER, 'made-1', { 0: did(18, 9, 3, 18, 6) });
  await run(h, ask);
  const p = last(ask, 'Hold the group the team captures now against the facts too');
  assert.match(p, new RegExp(`The team captures one small group first: “${SQUARE}”, about 40 people \\(made-1\\)\\. They all need this: to know at three o’clock what is for dinner tonight\\. What they want to get done: [^:]+\\(still a guess\\)\\. What bothers them most: [^:]+\\(still a guess\\)\\. What they hope for most: [^:]+\\(still a guess\\)\\. 9 of 18 did it, and 3 paid\\. 3 people pay\\. It earned €12 so far\\. There by now: they pay, and something is left\\. Still to come: they all need the same;`));
  assert.deepEqual(h.made.latest('pitstop').facts.beach.name, SQUARE);
  readable(h, 'a pit stop with a beachhead');
});

test('a business without the step reads nothing about it', async () => {
  const { ask } = await atPitStop();
  const about = ask.calls.filter(c => /beachhead|hanging fruit|one small group/i.test(c));
  assert.ok(about.length && about.every(c => /The steps the team can go through/.test(c) || /beachhead: /.test(c)), 'only the interview names it, in the list of steps there are');
});

test('an answer that is written loosely is read as it was meant', async () => {
  const { h, ask } = await small();
  await run(h, ask, { max: 3 });
  const loose = h.meeting.all()[0].drafts.map(d => d.draft).find(d => d.title === 'A warm meal on a late shift').beach;
  assert.deepEqual(loose.measure, { yes: 'Leave an address and pick a day to start', ask: 10, least: 3 });
  assert.equal(loose.minutes, 120);
  assert.deepEqual(loose.groups.map(g => [g.name, g.size]), [[NURSES, 60], [HOUSES, 25]]);
  assert.deepEqual(loose.groups[0].signs.need, { is: 'yes', why: 'The kitchen is closed when they get their break.' });
  assert.deepEqual([loose.groups[0].same, loose.only], ['A warm meal during a late shift', 'Dinner plans for people who have no time to think about them']);
});
