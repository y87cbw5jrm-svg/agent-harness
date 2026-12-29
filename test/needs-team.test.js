/* What people need, and the app's agents: each of them looks at it with the eyes of these people before it says what the
   business gives them, everything that is made for a group rests on it, and what the owner found out goes before what
   the team thought. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { BEACH, standingOf } from '../src/beachhead.js';
import { GIVES, NEED, sureOf } from '../src/needs.js';
import { nextStep, run, todo } from '../app/agents.js';
import { madeView, story } from '../app/words.js';
import { agreed, atPitStop, clock, connect, readable, working } from './business.js';
import { fakeClaude } from './fake-claude.js';
import { HOUSES, NURSES, SQUARE, group } from './groups.js';

const MAKE = 'Task: make your own version of “Lowest hanging fruit”', OFFER = 'Task: make your own version of “The offer”', PAGE = 'Task: make your own version of “The page”', TEST = 'design one A/B test';
const all = (ask, marker) => ask.calls.filter(c => c.includes(marker));
const last = (ask, marker) => all(ask, marker).at(-1);
const did = (asked, yes, paid = 0) => ({ asked, yes, paid });
const NEEDS = group(SQUARE).need, SAID = 'It’s the second trip that I hate', TWICE = 'They walk to the shop twice, with two children';

const small = async (faults, now = clock()) => {
  const { h, ask } = await working(faults, now);
  h.workflow.use(OWNER, 'beachhead-first');
  return { h, ask, now };
};
/** The parents are the beachhead: six of the ten did it. */
const landed = async (faults, now) => {
  const b = await small(faults, now);
  await run(b.h, b.ask);
  b.h.made.use(OWNER, 'made-1');
  b.h.made.asked(OWNER, 'made-1', { 0: did(10, 6), 1: did(10, 2), 2: did(10, 1) });
  return b;
};
/** The owner says yes to what the team made, until the team waits for something else. */
async function agreeing(h, ask) {
  let r = await run(h, ask);
  while (r.waiting.why === 'made' && r.waiting.step !== BEACH) { h.made.use(OWNER, r.waiting.made); r = await run(h, ask); }
  return r;
}
const needNow = h => h.made.beachNow().group.need;

test('every agent looks at the need with their eyes first, and the team votes on what somebody can check', async () => {
  const { h, ask } = await small();
  await run(h, ask);
  const p = last(ask, MAKE);
  assert.match(p, /\nWhat they need, from every side\. Write it without thinking of what you make, and as if one of them says it:\n- what they want to get done \(job\): one thing, the way they say it, with when and where it comes up\./);
  for (const x of [...Object.values(NEED).map(n => n.what), ...GIVES]) assert.ok(p.includes(x), x);
  assert.match(p, /\n- Look at that need with their eyes before you think of what this business makes: .* What bothers them most gets the best answer, by far, and what this business doesn't do well you leave alone\. When somebody else pays or decides, look at that side too, and say whose it is\.\n/);
  assert.match(p, /"need": \{"job": "[^"]+", "pains": \[\{"what": "[^"]+", "answer": "[^"]+"\}, \{"what": "[^"]+", "answer": ""\}\], "gains": \[/);
  assert.match(p, /pains and gains hold 1 to 3 each, with what counts most for them first\. .* the first of pains always has one\./);
  /* The team reads all of it before it votes. */
  const vote = last(ask, 'Task: vote.');
  assert.match(vote, /What bothers them most is so exact that the owner can check it, and what this business gives takes that away\./);
  assert.ok(vote.includes(NEEDS.job) && vote.includes(NEEDS.pains[0].what), 'every side is in the drafts');
  /* The owner says yes to people, and reads what the team thinks they need. */
  assert.deepEqual(h.made.get('made-1').beach.groups.map(g => [g.name, g.need.job]), [SQUARE, NURSES, HOUSES].map(n => [n, group(n).need.job]));
  assert.deepEqual(standingOf(h.made.get('made-1')).map(g => sureOf(g.need)), ['guess', 'guess', 'guess']);
  readable(h, 'groups with what they need');
});

test('what is made for the group rests on what they need, and says which of it is still a guess', async () => {
  const { h, ask } = await landed();
  h.made.needs(OWNER, 'made-1', 0, 'job', { known: 'heard', said: 'At six, or nobody eats' });
  await agreeing(h, ask);
  for (const [marker, what] of [[OFFER, 'the offer'], [PAGE, 'the page']]) {
    const p = last(ask, marker);
    assert.match(p, /What they want to get done: have dinner on the table at six on school days, without thinking about it all afternoon \(they said so\)\. What bothers them most: four days out of five .* \(still a guess\)\. What takes it away: the whole week is planned on Sunday, in ten minutes\./, what);
    assert.match(p, /Start with what bothers them most, and let everything in it take away something that bothers them or bring something they hope for\. A guess is no promise\./, what);
    assert.match(p, /- What they want to get done: Have dinner on the table .* \(they said so: “At six, or nobody eats”\)\n/, 'in their own words');
    assert.doesNotMatch(p, /undefined|\[object/, what);
  }
  /* The two versions of a test show which side matters most to them. */
  assert.match(last(ask, TEST), /\n- These people have one need with several sides\. Let each version lead with another one of those: .* Start with a side that is still a guess\.\n/);
  readable(h, 'work that rests on a need');
});

test('when they need something else than the team thought, the team makes it again for that', async () => {
  const { h, ask } = await landed();
  await agreeing(h, ask);
  const before = [OFFER, PAGE].map(m => all(ask, m).length), [offer, page] = ['offer', 'pages'].map(s => h.made.latest(s).id);
  h.made.needs(OWNER, 'made-1', 0, 'pain-2', { known: 'heard', said: 'Every Thursday' });
  assert.notEqual(nextStep(h).call && nextStep(h).call.subject, 'offer', 'what they confirm changes nothing');
  assert.deepEqual([story(h)[0].text, story(h)[0].detail, story(h)[0].tone], [`You found out what bothers “${SQUARE}”`, '“They go back to the shop for one thing they forgot, twice a week”. They said: “Every Thursday”.', 'good']);

  h.made.needs(OWNER, 'made-1', 0, 'pain-1', { known: 'wrong', text: TWICE, said: SAID });
  assert.deepEqual([story(h)[0].text, story(h)[0].detail, story(h)[0].tone], [`“${SQUARE}” need something else than the team thought`, `“${TWICE}”. And not “${NEEDS.pains[0].what}”. They said: “${SAID}”.`, 'bad']);
  assert.deepEqual([nextStep(h).call, madeView(h, offer).outgrown], [{ work: 'make', subject: 'offer' }, 'need']);
  assert.deepEqual(h.made.remakes().map(m => m.id).sort(), [offer, page].sort());
  readable(h, 'they need something else');
  await agreeing(h, ask);
  assert.ok(all(ask, OFFER).length > before[0] && all(ask, PAGE).length > before[1], 'the offer, and the page that rests on it');
  const p = last(ask, OFFER);
  assert.match(p, new RegExp(`The owner found out since that “${SQUARE}” need something else than the team thought then: keep what still helps them, and change what doesn’t`));
  assert.match(p, /What bothers them most: they walk to the shop twice, with two children \(they said so\)\. What takes it away has to come from what the team makes next\./);
  assert.match(p, new RegExp(`- What bothers them most: ${TWICE} \\(they said so: “${SAID}”\\)`));
  assert.deepEqual([h.made.remakes(), h.made.latest('offer').aims.need.pain], [[], TWICE]);
  readable(h, 'made again');
});

test('the next groups the team finds build on what people said', async () => {
  const now = clock(), { h, ask } = await small({}, now);
  await run(h, ask);
  h.made.use(OWNER, 'made-1');
  h.made.needs(OWNER, 'made-1', 0, 'pain-1', { known: 'wrong', text: TWICE, said: SAID });
  h.made.asked(OWNER, 'made-1', { 0: did(10, 1), 1: did(10, 0), 2: did(10, 2) });
  assert.equal(h.made.get('made-1').status, 'failed');
  await run(h, ask);
  assert.match(last(ask, MAKE), new RegExp(`What people said about what they need, and what the owner saw: “${SQUARE}”: What bothers them most: they walk to the shop twice, with two children \\(they said so: “${SAID}”\\)`));
  readable(h, 'other groups, with what was learned');
});

test('the interview and a pit stop ask for it too', async () => {
  const ask = fakeClaude();
  await agreed(ask);
  assert.match(ask.calls[0], /what they try to get done, what bothers them about it and what they hope for\. And how the owner knows\./);
  assert.match(ask.calls[0], /- wishes: what customers want to get done, what they want to be rid of, or what they hope for, two to five of them/);

  const now = clock(), b = await landed({}, now);
  await agreeing(b.h, b.ask);
  connect(b.h);
  await run(b.h, b.ask);
  b.h.approvals.decide(OWNER, todo(b.h).find(x => x.kind === 'approval').id, 'approve');
  now.add(2 * 86400000);
  b.h.experiments.abort(OWNER, 'exp-1', 'Enough seen.');
  b.h.made.needs(OWNER, 'made-1', 0, 'job', { known: 'seen', said: 'Six of the ten cook at six' });
  await run(b.h, b.ask);
  const p = last(b.ask, 'Hold the group the team captures now against the facts too');
  assert.match(p, /Which side of what they need has nobody asked them about yet, and what can the owner ask them this week\?/);
  assert.match(p, /What they want to get done: have dinner on the table [^(]+\(the owner saw it\)\. What bothers them most: [^(]+\(still a guess\)\./);
});

test('a business that doesn’t know what they need is asked nothing new, and gets no advice about it', async () => {
  const { ask } = await atPitStop();
  assert.ok(!ask.calls.some(c => /one need with several sides|What bothers them most|Which side of what they need/.test(c)), 'without the step');
  const { h, ask: asked } = await landed();
  /* As a business was saved before a group had these sides. */
  const old = structuredClone(h.made.get('made-1'));
  for (const g of old.beach.groups) delete g.need;
  h.store.put('made', 'made-1', old, h.now());
  await agreeing(h, asked);
  for (const marker of [OFFER, PAGE, TEST]) assert.doesNotMatch(last(asked, marker), /one need with several sides|What bothers them most:|Start with what bothers them most|undefined/, marker);
  assert.equal(sureOf(needNow(h)), 'none');
  assert.deepEqual(h.made.latest('offer').aims, { id: 'made-1', name: SQUARE });
  readable(h, 'a business from before');
});

test('an answer that is written loosely is read as it was meant', async () => {
  const { h, ask } = await small({ looseNeed: true });
  await run(h, ask, { max: 3 });
  const need = h.meeting.all()[0].drafts.map(d => d.draft).find(d => d.title === 'A warm meal on a late shift').beach.groups[0].need;
  assert.deepEqual(need, { job: group(NURSES).need.job, pains: [{ what: group(NURSES).need.pains[0].what, answer: group(NURSES).need.pains[0].answer }, { what: 'They cook at midnight for the next day', answer: '' }], gains: [{ what: 'Not to come home hungry at midnight', answer: '' }] });
});
