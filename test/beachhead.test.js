/* The lowest hanging fruit and beachheading: which small group of people, all with the same need, a business can
   capture first, and then the next one, until it is the only one. The team guesses, the owner asks, and what people
   do decides who the beachhead is, when it is captured and when the next group comes. An extra step: whoever doesn't
   plug it in never notices it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OWNER, TEAM } from '../src/harness.js';
import { LIBRARY, SETS } from '../src/workflow.js';
import { low } from '../src/leverage.js';
import { MODEL } from '../src/model.js';
import {
  BEACH, BEACHHEADING, BEACH_PARTS, BEACH_QUESTIONS, BEACH_SIDES, COURSE, GROUPS, MARKS, MAX_SIZE, SEEN, SEGMENT, SIGNS, STAGES, STRETCHES, beachMethod, checkBeach, checkCounts,
  checkSeen, countAgain, courseOf, courseText, farText, fromLow, groupText, guessOf, isText, isWon, judgeGroup, narrowed, progressOf, ringsOf, roadText, saysOf, sideFor, standingOf,
  stretchOf, triedOf, verdictOf, verdictText, yardText,
} from '../src/beachhead.js';
import { workspace, meet, makes, version, testSpec, DAY } from './helpers.js';
import { HOUSES, NEXT, NURSES, ONLY, SQUARE, beach, group } from './groups.js';

const refused = (fn, message, code) => assert.throws(fn, e => e.name === 'HarnessError' && message.test(e.message) && (!code || e.code === code), String(message));
const did = (asked, yes, paid = 0, more = {}) => ({ asked, yes, paid, ...more });
/** What has to happen before a group is captured, as the owner fills it in: it fits, and then all of it. */
const FIT = { same: 'yes', back: 'yes' }, ALL = { ...FIT, come: 'yes', tell: 'yes', whole: 'yes' };
/** A group that is captured completely. */
const YOURS = did(30, 14, 10, { in: 60, out: 22, seen: ALL });
/** A business with the step in its workflow. */
function planned(set = 'beachhead-first', options) {
  const { h, clock } = workspace(options);
  h.workflow.use(OWNER, set);
  return { h, clock };
}
/** The same, with groups the owner said yes to asking. */
function asking(more = {}, options) {
  const { h, clock } = planned('beachhead-first', options);
  const m = makes(h, BEACH, more);
  return { h, clock, id: h.made.use(OWNER, m.id).id };
}
/** The same, with the parents as the beachhead: 4 of 10 took the first step, against 3 nurses and 1 house. */
function landed(more, options) {
  const { h, clock, id } = asking(more, options);
  h.made.asked(OWNER, id, { 0: did(10, 4, 1), 1: did(10, 3), 2: did(10, 1) });
  return { h, clock, id };
}
/** What everything made for a group rests on in what they need, and how a pit stop keeps it while nobody asked them. */
const rests = name => { const { job, pains, gains } = group(name === NEXT ? SQUARE : name).need; return { job, pain: pains[0].what, gain: gains[0].what }; };
const kept = name => Object.fromEntries(Object.entries(rests(name)).map(([k, what]) => [k, { what, known: 'guess' }]));
const KEPT = 'What they want to get done: have dinner on the table at six on school days, without thinking about it all afternoon (still a guess). What bothers them most: four days out of five they stand at the gate and don’t know yet what to cook (still a guess). What they hope for most: an hour with the children after school (still a guess).';
/** A sheet as it is kept, for the rules on their own. */
const sheetWith = (counts, more = {}) => ({ id: 'made-1', status: 'in_use', beach: checkBeach(beach()), counts, ...more });
const context = (h, step) => h.made.forMeeting(step).context;
const events = (h, type) => h.store.events({ limit: 1000 }).filter(e => e.type === type);

test('the step is a new one, and what was there stays: a business with the funnel of before has its name and its steps', () => {
  const s = LIBRARY.find(x => x.id === BEACH);
  assert.deepEqual(s.parts, BEACH_PARTS);
  assert.deepEqual([s.type, s.ask, s.seen, s.repeat, s.beach], ['make', true, false, 'once', true]);
  assert.deepEqual(SETS.filter(x => x.steps.includes(BEACH)).map(x => [x.id, x.name, x.steps]), [
    ['funnel', 'Marketing and sales funnel', [BEACH, 'funnel', 'understand', 'test', 'lookback', 'growth']],
    ['beachhead-first', 'One small group first', [BEACH, 'offer', 'pages', 'test', 'pitstop', 'growth']],
  ]);
  /* Whoever took the funnel before this step was in it, still has the funnel. */
  const { h } = workspace();
  h.store.put('meta', 'workflow', { name: '', steps: ['funnel', 'understand', 'test', 'lookback', 'growth'].map(id => ({ id })), by: OWNER, at: h.now() }, h.now());
  assert.equal(h.workflow.get().name, 'Marketing and sales funnel');
  h.workflow.plug(OWNER, BEACH);
  assert.equal(h.workflow.get().name, 'Marketing and sales funnel');
  assert.deepEqual(h.workflow.get().steps.map(x => x.id), [BEACH, 'funnel', 'understand', 'test', 'lookback', 'growth']);
  /* Plugged in anywhere, it goes after what is known about the customers and before the offer. */
  h.workflow.use(OWNER, 'wishes-first');
  h.workflow.plug(OWNER, BEACH);
  assert.deepEqual(h.workflow.get().steps.map(x => x.id).slice(0, 4), ['customers', 'understand', BEACH, 'offer']);
  /* A business without it has nothing of it, in what it makes or in what it reads. */
  const without = workspace().h;
  without.workflow.use(OWNER, 'new-business');
  makes(without, 'customers');
  const offer = without.made.get(makes(without, 'offer').id);
  assert.ok(!('beach' in offer) && !('aims' in offer) && !('counts' in offer));
  assert.equal(without.made.beach(), null);
  assert.equal(without.made.beachNow(), null);
  assert.ok(!('beachhead' in without.status(OWNER)) && !('beachhead' in without.status('ana')));
  for (const text of [context(without, 'offer'), without.experiments.forMeeting().context, without.understand.forMeeting('').context]) assert.doesNotMatch(text, /small group/);
});

test('the method is whole, and short enough to read before every draft', () => {
  const text = beachMethod();
  for (const [id, x] of Object.entries(SIGNS)) assert.ok(text.includes(`${id}, ${low(x.name)}: ${x.ask}`), id);
  for (const [id, x] of Object.entries(BEACH_SIDES)) assert.ok(text.includes(`${id}, ${low(x.name)}: ${x.what}`), id);
  for (const x of BEACH_QUESTIONS) assert.ok(text.includes(x), x);
  assert.ok(text.length < 7600, String(text.length));
  /* Beachheading in three sentences: the smallest group with one need, all of it, and then the next, until the end. */
  for (const x of [SEGMENT, BEACHHEADING]) assert.ok(text.includes(x), x);
  assert.match(SEGMENT, /minimum viable segment is the smallest group of people who all need the same thing/);
  assert.match(BEACHHEADING, /capturing one such group completely, and then the one next to it, over and over, until you are the only one/);
  /* No number says when a group is captured. What people do says it, in this order. */
  assert.match(text, /No number says when that is\./);
  assert.ok(text.includes(Object.values(COURSE).map(x => low(x.name)).join('; ')));
  assert.doesNotMatch(text, /quarter|percent|%/);
  assert.match(text, /By hand first\. No advertising and nothing in bulk before it fits them/);
});

test('what an agent writes is checked: a small group that exists, a yardstick that is an act, and nothing that costs money', () => {
  const ok = checkBeach(beach());
  assert.deepEqual(ok.measure, { yes: 'Leave an address and pick a day to start', ask: 10, least: 3 });
  assert.deepEqual([ok.only, ok.groups[0].same], [ONLY, 'To know at three o’clock what is for dinner tonight']);
  /* The lowest first, by their signs: the houses can’t decide by themselves. */
  assert.deepEqual(ok.groups.map(g => g.name), [SQUARE, NURSES, HOUSES]);
  assert.deepEqual(ok.groups.map(g => guessOf(g).level), ['low', 'low', 'middle']);
  const one = (more, name = SQUARE) => beach({ groups: [group(name, more), group(NURSES)] });
  /* What people say, or think, counts for nothing. */
  for (const yes of ['Say they would buy it', 'They are interested', 'They like the idea', 'Ze zouden het kopen']) refused(() => checkBeach(beach({ yes })), /something they do/);
  refused(() => checkBeach(beach({ yes: '' })), /one small step/);
  refused(() => checkBeach(beach({ ask: 4 })), /from 5 to 30/);
  refused(() => checkBeach(beach({ ask: 10, least: 1 })), /At least 2 of 10/);
  refused(() => checkBeach(beach({ least: 11 })), /from 1 to 10/);
  refused(() => checkBeach(beach({ minutes: 481 })), /one working day/);
  assert.equal(checkBeach(beach({ least: null })).measure.least, 3, '3 of 10 when it doesn’t say');
  /* Everybody in a group needs the same, and it is clear where it goes. */
  refused(() => checkBeach(one({ same: '' })), /the one thing that everybody in it needs[^]*When it takes two, they are two groups/);
  refused(() => checkBeach(beach({ only: '' })), /what this business is the only one in/);
  /* A market is won one group at a time. */
  refused(() => checkBeach(one({ size: MAX_SIZE + 1 })), /That is a market/);
  refused(() => checkBeach(one({ size: 8 })), /has 8 people, and you ask 10/);
  refused(() => checkBeach(one({ size: null })), /how many people/);
  refused(() => checkBeach(one({ source: '' })), /where the number of people/);
  refused(() => checkBeach(beach({ groups: [group(SQUARE)] })), new RegExp(`Lay ${GROUPS.min} to ${GROUPS.max} groups`));
  refused(() => checkBeach(beach({ groups: [group(SQUARE), group(NURSES, { name: 'parents on one school square.' })] })), /there twice/);
  refused(() => checkBeach(one({ signs: { ...group(SQUARE).signs, pay: { is: 'maybe', why: 'x' } } })), /They decide|they decide and pay themselves/);
  refused(() => checkBeach(one({ signs: { ...group(SQUARE).signs, need: { is: 'yes', why: '' } } })), /how you know/);
  refused(() => checkBeach(one({ signs: { ...group(SQUARE).signs, tell: undefined } })), /they tell each other/);
  refused(() => checkBeach(one({ better: '' })), /clearly better/);
  refused(() => checkBeach(one({ say: '' })), /ready to use/);
  refused(() => checkBeach(one({ next: [] })), /comes after them/);
  /* What the owner says to them is held to the same rules as what customers read. */
  refused(() => checkBeach(one({ say: 'Hurry, only 3 places left.' })), /No urgency or scarcity/);
  /* Asking costs nothing. */
  refused(() => checkBeach(one({ signs: { ...group(SQUARE).signs, reach: { is: 'yes', why: 'With an advert of €20.' } } })), /for nothing/);
  refused(() => checkBeach(beach(), [{ name: BEACH_PARTS[1], text: 'Buy 100 flyers for €15.' }]), /names no money/);
  /* The owner may leave out nearly everything. */
  const mine = checkBeach({ yes: 'They say yes', groups: [{ name: 'My street' }] }, [], { owner: true });
  assert.deepEqual([mine.groups[0].size, 'same' in mine.groups[0], 'only' in mine], [null, false, false]);
  /* A sheet from before anybody asked whether they tell each other is judged by the other five signs. */
  const { tell: _tell, ...five } = group(SQUARE).signs;
  assert.deepEqual([guessOf({ signs: five }).of, guessOf({ signs: five }).level, guessOf(group(SQUARE)).of], [10, 'low', 12]);
});

test('groups that were captured, tried in vain or given up don’t come back', () => {
  const before = [['won', /is captured already\. Take people next to them/], ['high', /was asked already: 1 of 10 did it/], ['left', /gave up on/]];
  for (const [state, message] of before) refused(() => checkBeach(beach(), [], { before: [{ name: SQUARE, state, counts: did(10, 1) }] }), message);
  assert.ok(checkBeach(beach(), [], { before: [{ name: SQUARE, state: 'low', counts: did(10, 4) }] }), 'one that hung low may');
  assert.ok(checkBeach(beach(), [], { owner: true, before: [{ name: SQUARE, state: 'high', counts: did(10, 1) }] }), 'and the owner decides anyway');
});

test('every agent starts looking somewhere else', () => {
  const sides = Object.keys(BEACH_SIDES);
  assert.deepEqual(sides.map((_, i) => sideFor(i)), sides);
  assert.equal(sideFor(0, 1), sides[1]);
  assert.equal(sideFor(-1), sides[0], 'one that isn’t in the team yet starts at the first');
  const { h } = planned();
  assert.equal(new Set(['ana', 'ben', 'cas'].map(a => h.made.lookFrom(a))).size, 3);
});

test('one yardstick for all: what people did says how a group hangs, and more people asked means the same part of them', () => {
  const yard = { ask: 10, least: 3 };
  const says = (...x) => { const { state, more } = judgeGroup(yard, did(...x)); return more ? `${state} ${more}` : state; };
  assert.deepEqual([says(0, 0), says(4, 1), says(4, 3), says(8, 0), says(8, 1), says(10, 2), says(10, 3), says(20, 5), says(20, 6)],
    ['open 10', 'more 6', 'low', 'high', 'more 2', 'high', 'low', 'high', 'low']);
  const text = (counts, more) => groupText(standingOf(sheetWith({ 0: counts }, more))[0], yard);
  assert.equal(text(undefined), 'Ask 10 of them');
  assert.equal(text(did(4, 1)), '1 of 4 did it. Ask 6 more');
  assert.equal(text(did(10, 4, 1)), '4 of 10 did it, and 1 paid. That is enough: it had to be 3');
  assert.equal(text(did(20, 5)), '5 of 20 did it. That is too few: it had to be 3 of every 10');
  assert.equal(text(did(20, 5), { focus: { n: 0, at: '2027-01-04T09:00:00Z', asked: 10 } }), '5 of 20 did it. This is the beachhead');
  assert.equal(yardText(checkBeach(beach()).measure), 'Ask 10 of each group. A group hangs low when at least 3 of them do this: leave an address and pick a day to start');
});

test('who paid counts most, then who took the first step, and a small difference is called what it is', () => {
  const best = counts => { const v = verdictOf(sheetWith(counts)); return [v.done, v.best && v.best.name, v.close && v.close.name]; };
  assert.deepEqual(best({}), [false, null, null]);
  assert.deepEqual(best({ 0: did(10, 4), 1: did(10, 5) }), [false, NURSES, SQUARE], 'the houses are still to be asked');
  assert.deepEqual(best({ 0: did(10, 4, 2), 1: did(10, 6), 2: did(10, 0) }), [true, SQUARE, NURSES]);
  assert.deepEqual(best({ 0: did(30, 24, 12), 1: did(30, 10, 1), 2: did(10, 0) }), [true, SQUARE, null], 'a clear difference');
  assert.deepEqual(best({ 0: did(10, 1), 1: did(10, 2), 2: did(10, 0) }), [true, null, null]);
  assert.deepEqual(best({ 0: did(10, 4), 1: did(10, 4), 2: did(10, 0) }), [true, SQUARE, NURSES], 'as many: the one the team put first');
  assert.equal(verdictText(sheetWith({ 0: did(10, 4, 1), 1: did(10, 3), 2: did(10, 1) })), `The beachhead is “${SQUARE}”: 4 of 10 did it, and 1 paid. “${NURSES}” is so close that it can be chance: 3 of 10 did it.`);
  assert.equal(verdictText(sheetWith({ 0: did(10, 1), 1: did(10, 2), 2: did(10, 0) })), `No group hangs low. “${SQUARE}”: 1 of 10 did it; “${NURSES}”: 2 of 10 did it; “${HOUSES}”: 0 of 10 did it.`);
  assert.deepEqual(fromLow(sheetWith({ 0: did(10, 1), 2: did(10, 5) })).map(g => g.name), [HOUSES, NURSES, SQUARE], 'low, still to be asked, high');
});

test('the counts are the owner’s, and they have to add up', () => {
  assert.deepEqual(checkCounts({ asked: '10', yes: 4 }, SQUARE), { asked: 10, yes: 4, paid: 0, in: null, out: null });
  assert.deepEqual(checkCounts({ paid: 3 }, SQUARE, did(10, 4, 1, { in: 6, out: null, note: 'Too dear' })), { asked: 10, yes: 4, paid: 3, in: 6, out: null, note: 'Too dear' });
  assert.equal(checkCounts({ note: '' }, SQUARE, did(10, 4, 1, { note: 'Too dear' })).note, undefined);
  refused(() => checkCounts({ asked: 3, yes: 4 }, SQUARE), /More people did it \(4\) than you asked \(3\)/);
  refused(() => checkCounts({ asked: 5, yes: 2, paid: 3 }, SQUARE), /More people paid \(3\)/);
  refused(() => checkCounts({ asked: 2.5 }, SQUARE), /whole number/);
  refused(() => checkCounts({ asked: 5, yes: 1, in: -2 }, SQUARE), /amount of money/);
  refused(() => checkCounts({ asked: 50, yes: 5, size: 40 }, SQUARE), /at least as many/);
  refused(() => checkCounts(7, SQUARE), /Fill in/);
});

const START = '2027-01-04T09:00:00.000Z', after = days => new Date(Date.parse(START) + days * DAY).toISOString();
/** The beachhead after some days, with what the owner counted and saw. */
const at = (counts, seen = {}, { days = 1, size = 40, ...more } = {}) => {
  const m = sheetWith({ 0: counts }, { focus: { n: 0, at: START, by: 'numbers', asked: 10, ...(seen ? { seen } : {}) }, ...more });
  m.beach.groups[0].size = size;
  return progressOf(m, after(days));
};
const EARNS = did(30, 14, 10, { in: 60, out: 22 });

test('what people do says how far the beachhead is: it fits, it grows by itself, it goes viral, and then it is all of them', () => {
  const stage = (...x) => at(...x).stage;
  assert.deepEqual(Object.values(COURSE).map(x => STRETCHES[x.of]), ['Product market fit', 'Product market fit', 'Product market fit', 'Organic growth', 'Viral growth', 'Captured completely']);
  /* What comes first now is the first thing that is still missing. */
  assert.deepEqual([
    stage(did(10, 4)), stage(did(10, 4), { same: 'some' }), stage(did(10, 4), { same: 'yes' }), stage(did(10, 4, 1), { same: 'yes' }), stage(did(12, 4, 1, { in: 6, out: 30 }), { same: 'yes' }),
    stage(EARNS, { same: 'yes' }), stage(EARNS, FIT), stage(EARNS, { ...FIT, come: 'yes' }), stage(EARNS, { ...FIT, come: 'yes', tell: 'yes' }), stage(EARNS, ALL),
  ], ['same', 'same', 'first', 'money', 'costs', 'back', 'come', 'tell', 'whole', 'won']);
  assert.equal(stage(EARNS, { ...ALL, same: 'no' }), 'same', 'however far the rest is');
  /* No number of people makes a group captured, and none stands in the way. */
  assert.deepEqual([at(did(40, 40, 40, { in: 400, out: 10 })).won, at(did(12, 4, 1, { in: 6, out: 2 }), ALL).won], [false, true]);
  assert.equal(at(did(12, 4, 1), ALL).won, false, 'nobody knows whether something is left');
  /* Nobody looked is something else than not yet. */
  assert.deepEqual([at(did(10, 4)).unseen, at(did(10, 4), { same: 'no' }).unseen, at(did(10, 4), { same: 'yes' }).unseen], [true, false, false]);
  assert.equal(saysOf(at(EARNS, FIT))[0], 'Nobody looked yet whether new ones come by themselves');
  assert.equal(saysOf(at(EARNS, { ...FIT, come: 'some' }))[0], STAGES.come[0]);
  assert.deepEqual(Object.keys(COURSE).filter(k => k !== 'pay' && !STAGES[k]), []);
  assert.deepEqual(Object.keys(STAGES).filter(k => STAGES[k].length !== 2 || STAGES[k].some(x => /[.]$/.test(x))), []);
  /* These may not be the people. */
  assert.equal(stage(did(20, 6), { same: 'yes' }), 'nobody', 'half of them were asked');
  assert.equal(stage(did(10, 4), { same: 'yes' }, { size: 10 }), 'first', 'who said yes a moment ago still gets the chance to pay');
  assert.equal(stage(did(12, 4, 1), { same: 'yes' }, { days: 28 }), 'still');
  assert.equal(stage(did(12, 4, 1), { same: 'yes' }, { days: 28, moved: after(20) }), 'money');
  assert.equal(stage(EARNS, FIT, { days: 28 }), 'come', 'once it fits, standing still is no reason to leave them');
  /* The owner may say so, and that nobody is left. */
  assert.equal(stage(did(10, 4), {}, { won: { at: START, by: OWNER } }), 'won');
  assert.equal(stage(EARNS, ALL, { alone: { at: START } }), 'only');
  /* The size is what the owner found out, and never less than how many were asked. */
  assert.deepEqual([at({ ...EARNS, size: 100 }).group.size, at(EARNS, {}, { size: 20 }).group.size], [100, 30]);
  assert.equal(farText({ paid: 4, profit: 38 }, 'EUR'), '4 people pay. It earned €38 so far');
  assert.equal(farText({ paid: 1, profit: -2.5 }, 'EUR'), '1 person pays. It cost €2.50 more than it brought in');
  assert.deepEqual([{ paid: 0, profit: null }, { paid: 0, profit: -8 }, { paid: 2, profit: null }].map(x => farText(x, 'EUR')), ['Nobody pays yet', 'Nobody pays yet. It cost €8 more than it brought in', '2 people pay. Nobody filled in the money yet']);
  /* Once a week, until the group is captured. */
  const m = sheetWith({}, { focus: { n: 0, at: START, asked: 0, seen: {} }, askedAt: after(2) });
  assert.deepEqual([countAgain(m, after(8)), countAgain(m, after(9)), countAgain({ ...m, won: { at: START, by: OWNER } }, after(9))], [false, true, false]);
});

test('how far it is, in words, and which stretch of the way comes now', () => {
  const now = at(EARNS, { ...FIT, come: 'some', tell: 'no' });
  assert.equal(courseText(now.course), 'There by now: they all need the same; they pay, and something is left; they come back by themselves. Still to come: new ones come by themselves (some do); one brings the next; everybody who needs this comes to this business');
  assert.match(courseText(now.course, { you: true }), /; everybody who needs this comes to you$/);
  assert.deepEqual(now.course.map(x => isText(x, now.profit)), ['Yes', 'Yes', 'Yes', 'Some do', 'Not yet', 'Nobody looked yet']);
  assert.deepEqual([stretchOf(now.course), stretchOf(at(did(10, 4)).course), stretchOf(at(EARNS, { ...FIT, come: 'yes' }).course), stretchOf(at(EARNS, ALL).course)], ['organic', 'fit', 'viral', '']);
  /* Some of the way is not the same as nothing. */
  const pays = (paid, profit) => isText(courseOf({}, paid, profit)[1], profit);
  assert.deepEqual([pays(0, null), pays(2, null), pays(2, -4), pays(2, 9)], ['Not yet', 'They pay', 'Nothing left yet', 'Yes']);
  /* Where it goes: for the owner, for whoever else reads it, and once it is there. */
  const goes = 'the only one in dinner plans for people who have no time to think about them';
  assert.deepEqual([roadText(beach(), { you: true }), roadText(beach()), roadText({}), roadText({ only: ONLY, stage: 'only' })], [`Group by group, until you are ${goes}`, `Group by group, until this business is ${goes}`, '', '']);
  assert.deepEqual([saysOf({ stage: 'only', only: ONLY }, { you: true })[0], saysOf({ stage: 'only', only: ONLY })[0], saysOf({ stage: 'only' }, { you: true })[0]], [`You are ${goes}`, `This business is ${goes}`, 'You are the only one']);
  assert.deepEqual([saysOf({ stage: 'won' }, { you: true })[0], saysOf({ stage: 'won' })[0]], ['This group is yours, completely', 'This group is captured completely']);
  assert.equal(roadText(beach({ only: '' })), '');
});

test('what the owner sees is checked, and a smaller group keeps what was known about it', () => {
  assert.deepEqual(checkSeen({ same: 'Yes', back: 'Some do', come: '' }, { tell: 'no' }), { tell: 'no', same: 'yes', back: 'some' });
  assert.deepEqual(Object.keys(SEEN), ['yes', 'some', 'no']);
  refused(() => checkSeen({ pay: 'yes' }), /follows from the numbers/);
  refused(() => checkSeen({ happy: 'yes' }), /is one of: same, back, come, tell, whole/);
  refused(() => checkSeen({ back: 'maybe' }), /“Do they come back without you reminding them\?” is answered with yes, some or no/);
  refused(() => checkSeen(7), /Say what you see/);
  const g = checkBeach(beach()).groups[0], small = narrowed(g, { name: 'Parents who fetch two children.', same: 'One list for the whole week', size: '14' }, [NURSES, HOUSES]);
  assert.deepEqual([small.name, small.same, small.size, small.source, small.was, small.say], ['Parents who fetch two children', 'One list for the whole week', 14, '', [SQUARE], g.say]);
  assert.deepEqual(narrowed(small, { name: 'Parents who fetch three children' }).was, [SQUARE, 'Parents who fetch two children']);
  const same = narrowed(g, { same: 'One list for the whole week' });
  assert.deepEqual([same.name, same.size, 'was' in same], [SQUARE, 40, false], 'the same people, and now it is known what they all need');
  refused(() => narrowed(g, {}), /who still belongs to the group, or what they all need/);
  refused(() => narrowed(g, { name: `${NURSES}.` }, [NURSES, HOUSES]), /is there already/);
  refused(() => narrowed(g, { name: 'Two of them', size: 2.5 }), /whole number/);
});

test('a group that was won when a quarter of it paid stays won, and one that wasn’t goes on by what people do', () => {
  /* Before December 2026 nobody filled in what these people do. */
  assert.deepEqual([at(EARNS, null).stage, at({ ...EARNS, paid: 9 }, null).stage, at({ ...EARNS, out: 80 }, null).stage, at(EARNS, null, { size: null }).stage], ['won', 'same', 'same', 'same']);
  assert.equal(at(EARNS, {}).stage, 'same', 'that no longer goes for a group the team begins with now');
  /* A pit stop of that time kept how many it took. */
  assert.equal(farText({ need: 10, paid: 4, profit: 38 }, 'EUR'), '4 people pay, and it takes 10 to win this group. It earned €38 so far');
  /* It also stays won when the owner fills that in for the first time. */
  const { h, id } = landed();
  h.made.asked(OWNER, id, { 0: EARNS });
  const m = h.made.get(id), { seen: _seen, ...focus } = m.focus;
  h.store.put('made', id, { ...m, focus }, h.now());
  assert.equal(h.made.beachNow().stage, 'won');
  h.made.asked(OWNER, id, { 0: { seen: { come: 'some' } } });
  assert.deepEqual([h.made.beachNow().stage, h.made.get(id).won.by, h.made.get(id).focus.seen], ['won', 'numbers', { come: 'some' }]);
});

test('the owner asks people, and what they do decides: the group that hangs lowest is the beachhead', () => {
  const { h } = planned();
  const m = makes(h, BEACH);
  assert.deepEqual([m.status, m.by, m.beach.groups[0].name], ['waiting', TEAM, SQUARE]);
  const round = h.meeting.all().pop();
  assert.equal(round.question, 'Which minimum viable segment does this business capture now, and who comes after them?');
  assert.equal(h.meeting.view(OWNER, round.id).agenda[0].forecast, `The chance that “${SQUARE}” turns out to hang lowest, once people in every group were asked`);
  const ask = h.approvals.list({ status: 'pending' })[0];
  assert.equal(ask.summary, 'Ask a few people of each of 3 groups, for nothing: “The beachhead” (Lowest hanging fruit)');
  assert.ok(ask.reasons.some(r => /about 3 hours of your time, and no money/.test(r)));
  /* Nothing is asked before the yes, and nobody else fills in what people did. */
  refused(() => h.made.asked(OWNER, m.id, { 0: did(10, 4) }), /Say yes to made-1 first/, 'conflict');
  h.made.use(OWNER, m.id);
  assert.equal(h.made.get(m.id).status, 'trying');
  assert.match(h.workflow.next('ana').text, /the owner asks a few people of each group/);
  refused(() => h.made.asked('ana', m.id, { 0: did(10, 4) }), /Only the owner/);
  refused(() => h.made.tried(OWNER, m.id, { before: 1, after: 2 }), /no number to measure/);
  refused(() => h.made.asked(OWNER, m.id, {}), /at least one group/);
  refused(() => h.made.asked(OWNER, m.id, { 3: did(1, 0) }), /has 3 groups/);
  refused(() => h.made.asked(OWNER, m.id, { 0: did(10, 4, 1, { seen: FIT }) }), /is about the group the team captures now, and there is none yet/, 'conflict');
  h.made.asked(OWNER, m.id, { 0: did(10, 4, 1) });
  assert.equal(h.made.get(m.id).status, 'trying', 'two groups are still to be asked');
  const got = h.made.asked(OWNER, m.id, { 1: did(10, 3), 2: did(10, 1, 0, { note: 'The house has to agree.' }) });
  assert.deepEqual([got.status, got.focus.n, got.focus.by, got.focus.asked], ['in_use', 0, 'numbers', 10]);
  /* The team’s forecast is scored by what happened. */
  const v = h.meeting.view(OWNER, round.id);
  assert.deepEqual([v.state, v.outcome], ['resolved', 'yes']);
  assert.match(v.note, new RegExp(`The beachhead is “${SQUARE}”`));
  assert.deepEqual(events(h, 'made.landed').map(e => [e.actor, e.data.group, e.data.by]), [[OWNER, SQUARE, 'numbers']]);
  assert.equal(h.made.beach().id, m.id);
  /* Another group than the one the team put first: its forecast didn’t come true. */
  const b = asking();
  b.h.made.asked(OWNER, b.id, { 0: did(10, 1), 1: did(10, 5, 2), 2: did(10, 3) });
  assert.equal(b.h.made.beachNow().group.name, NURSES);
  assert.equal(b.h.meeting.view(OWNER, b.h.meeting.all().pop().id).outcome, 'no');
});

test('when no group hangs low the team looks for others, and knows what these people did', () => {
  const { h, id } = asking();
  h.made.asked(OWNER, id, { 0: did(10, 1), 1: did(10, 0), 2: did(10, 2, 0, { note: 'Too much to set up' }) });
  assert.equal(h.made.get(id).status, 'failed');
  assert.equal(h.made.beach(), null);
  assert.equal(h.meeting.view(OWNER, h.meeting.all().pop().id).outcome, 'no');
  assert.deepEqual(events(h, 'made.missed').length, 1);
  assert.match(h.workflow.next('ana').text, /No group in made-1 hangs low: find others/);
  assert.match(h.workflow.next(OWNER).text, /looks for other groups/);
  assert.match(context(h, BEACH), /No group in made-1 hangs low/);
  assert.match(context(h, BEACH), new RegExp(`“${HOUSES}”: 2 of 10 did it \\(leave an address and pick a day to start\\), which is too few. They said: “Too much to set up”`));
  /* The same groups don’t come back. */
  h.meeting.call('system', 'make', BEACH);
  refused(() => h.made.save('ana', BEACH, version(h, BEACH)), new RegExp(`“${NURSES}” was asked already: 0 of 10 did it`));
  assert.ok(h.made.save('ana', BEACH, version(h, BEACH, { beach: beach({ groups: [group(SQUARE, { name: NEXT }), group(NURSES, { name: 'Bakers who start at four' })] }) })));
});

test('what comes after it is made for that group alone', () => {
  const { h, clock, id } = landed();
  const said = context(h, 'offer');
  assert.match(said, new RegExp(`captures one small group first, and makes this for them alone \\(made-1\\). The beachhead is “${SQUARE}”, about 40 people`));
  assert.match(said, /They all need this: to know at three o’clock what is for dinner tonight\. What they want to get done: [^]*\. They need it now: they think about dinner at the gate/);
  assert.match(said, /about the one thing they all need\. [^]*Everybody else waits until this group is captured completely/);
  const offer = makes(h, 'offer');
  assert.deepEqual(offer.aims, { id, name: SQUARE, need: rests(SQUARE) });
  h.made.use(OWNER, offer.id);
  for (const text of [h.experiments.forMeeting().context, h.understand.forMeeting('').context]) assert.match(text, new RegExp(`captures one small group first \\(made-1\\). The beachhead is “${SQUARE}”`));
  assert.match(h.experiments.forMeeting().context, /There are only about 40 of them/);
  /* The numbers of the group count, not what it was made for: the same group keeps what was made. */
  clock.advance(1);
  h.made.asked(OWNER, id, { 0: did(12, 5, 2) });
  assert.equal(h.made.get(offer.id).status, 'in_use');
  assert.equal(h.workflow.next('ana').step, 'pages');
});

test('a test that needs more people than there are in the group says so, and waits for the owner', () => {
  const { h } = landed();
  h.made.use(OWNER, makes(h, 'offer').id);
  h.made.use(OWNER, makes(h, 'pages').id);
  const v = meet(h, 'experiment', '', { drafts: { ana: testSpec() }, p: 70 });
  const exp = h.experiments.get(v.decision.work.id);
  const text = h.experiments.wider(exp);
  assert.match(text, new RegExp(`^This test needs about [\\d,]+ people, and there are about 40 in “${SQUARE}”`));
  h.setPolicy(OWNER, { launchLevel: 1 });
  const done = h.experiments.launch('ana', exp.id);
  assert.equal(done.launched, false);
  assert.ok(done.reasons.includes(text));
  /* With enough people, or without a beachhead, there is nothing to say. */
  h.made.asked(OWNER, 'made-1', { 0: { size: 100000 } });
  assert.equal(h.experiments.wider(exp), '');
  h.made.drop(OWNER, 'made-1');
  assert.equal(h.experiments.wider(exp), '');
});

test('the group is captured when it fits, new ones come and bring each other, and nobody goes elsewhere: then come the people next to them', () => {
  const { h, clock, id } = landed();
  const offer = makes(h, 'offer');
  h.made.use(OWNER, offer.id);
  clock.advance(7);
  assert.equal(h.made.beachNow().again, true);
  assert.match(h.status(OWNER).beachhead.again, /harness made asked made-1 1 --asked/);
  assert.ok(!('again' in h.status('ana').beachhead));
  h.made.asked(OWNER, id, { 0: did(30, 14, 10) });
  assert.deepEqual([h.made.beachNow().stage, h.made.beachNow().unseen, h.made.beachNow().again], ['same', true, false]);
  h.made.asked(OWNER, id, { 0: { seen: { same: 'yes' } } });
  assert.deepEqual([h.made.beachNow().stage, isWon(h.made.get(id))], ['money', false]);
  assert.match(context(h, 'offer'), /What comes first now: they pay, and nobody filled in the money yet/);
  h.made.asked(OWNER, id, { 0: { in: 60, out: 22, seen: { back: 'yes', come: 'some' } } });
  assert.deepEqual([h.made.beachNow().stage, h.made.beachNow().unseen], ['come', false]);
  assert.equal(h.workflow.next('ana').step, 'pages', 'the team goes on with this group');
  refused(() => h.made.asked(OWNER, id, { 1: did(12, 4, 0, { seen: FIT }) }), new RegExp(`is about the group the team captures now, “${SQUARE}”`), 'conflict');
  h.made.asked(OWNER, id, { 0: { seen: { come: 'yes', tell: 'yes', whole: 'yes' } } });
  assert.equal(h.made.beachNow().stage, 'won');
  assert.deepEqual(events(h, 'made.won').map(e => [e.data.group, e.data.by, e.data.seen]), [[SQUARE, undefined, ALL]]);
  assert.match(h.workflow.next('ana').text, /The group in made-1 is captured completely: find who comes next to them/);
  assert.match(context(h, BEACH), new RegExp(`“${SQUARE}” is captured completely \\(made-1\\)[^]*${NEXT} \\(They know each other from sports.\\); Grandparents`));
  /* The next groups: the first one stays the beachhead until people showed which one is next. */
  const second = makes(h, BEACH, { beach: beach({ groups: [group(SQUARE, { name: NEXT, size: 200 }), group(NURSES)] }) });
  assert.deepEqual(second.counts, { 1: { asked: 10, yes: 3, paid: 0, in: null, out: null } }, 'the nurses were asked for the same step already');
  h.made.use(OWNER, second.id);
  assert.equal(h.made.beach().id, id);
  assert.deepEqual(h.made.rings().map(r => [r.name, r.state]), [[SQUARE, 'won'], [NEXT, 'next']]);
  h.made.asked(OWNER, second.id, { 0: did(10, 6) });
  assert.deepEqual([h.made.beach().id, h.made.get(id).status], [second.id, 'replaced']);
  assert.deepEqual(h.made.rings().map(r => [r.name, r.state, r.paid]), [[SQUARE, 'won', 10], [NEXT, 'now', 0], ['Grandparents who cook once a week', 'next', undefined]]);
  /* What was made for the first group is made again for this one. It stays in use until then. */
  assert.equal(h.made.get(offer.id).status, 'in_use');
  assert.equal(h.made.passed(h.made.get(offer.id)), 'group');
  assert.match(h.workflow.next('ana').text, new RegExp(`made-2 wasn’t made for “${NEXT}”, the group the team captures now`));
  assert.match(context(h, 'offer'), new RegExp(`The last one is made-2, which wasn’t made for “${NEXT}”`));
  assert.deepEqual(makes(h, 'offer').aims, { id: second.id, name: NEXT, need: rests(NEXT) });
});

test('the owner makes the group smaller until everybody in it needs the same, and what they did stays', () => {
  const { h, clock, id } = landed(), SMALL = 'Parents who fetch two children';
  const offer = makes(h, 'offer');
  h.made.use(OWNER, offer.id);
  h.made.asked(OWNER, id, { 0: did(12, 5, 2, { size: 44, seen: { same: 'some' } }) });
  assert.equal(h.made.beachNow().stage, 'same');
  refused(() => h.made.narrow('ana', id, { name: SMALL }), /Only the owner/);
  refused(() => h.made.narrow(OWNER, id, { name: NURSES }), /is there already/);
  refused(() => h.made.narrow(OWNER, offer.id, { name: SMALL }), /isn’t the beachhead/, 'conflict');
  clock.advance(1);
  h.made.narrow(OWNER, id, { name: SMALL, same: 'One list for the whole week', size: 14 });
  const now = h.made.beachNow();
  assert.deepEqual([now.group.name, now.group.same, now.group.size, now.group.was, now.paid, now.stage], [SMALL, 'One list for the whole week', 14, [SQUARE], 2, 'money']);
  assert.deepEqual(events(h, 'made.narrowed').map(e => [e.data.group, e.data.was, e.data.same]), [[SMALL, SQUARE, 'One list for the whole week']]);
  /* What was made for the bigger group is made again, for them. */
  assert.equal(h.made.passed(h.made.get(offer.id)), 'group');
  assert.match(context(h, 'offer'), new RegExp(`The beachhead is “${SMALL}”, part of “${SQUARE}”, about 14 people`));
  assert.match(context(h, 'offer'), new RegExp(`which wasn’t made for “${SMALL}”`));
  /* Only what they all need, or only how many there are: then they are still the same people. */
  const made = makes(h, 'offer');
  assert.equal(made.aims.name, SMALL);
  h.made.narrow(OWNER, id, { same: 'One list, and one time shopping', size: 15 });
  assert.deepEqual([h.made.beachNow().group.size, h.made.passed(h.made.get(made.id))], [15, '']);
  /* The groups people were asked in before are told to the team by both names. */
  assert.match(context(h, BEACH), new RegExp(`“${SMALL}”, part of “${SQUARE}”: 5 of 12 did it`));
  h.made.onward(OWNER, id);
  refused(() => h.made.narrow(OWNER, id, { name: 'Two of them' }), /captured already/, 'conflict');
});

test('group after group, until nobody is left: then this business is the only one, and nobody looks for a next group', () => {
  const { h, clock, id } = landed();
  refused(() => h.made.alone(OWNER, id), /Capture this group completely first/, 'conflict');
  h.made.asked(OWNER, id, { 0: YOURS });
  assert.deepEqual([h.workflow.next('ana').step, h.made.seeks(h.made.beach())], [BEACH, true]);
  const open = h.meeting.call('system', 'make', BEACH);
  refused(() => h.made.alone('ana', id), /Only the owner/);
  clock.advance(1);
  h.made.alone(OWNER, id);
  assert.deepEqual([h.made.beachNow().stage, h.made.seeks(h.made.beach()), h.meeting.view(OWNER, open.id).state], ['only', false, 'void']);
  assert.equal(h.workflow.next('ana').step, 'offer', 'the team goes on with everything else, for the same people');
  const told = h.status(OWNER).beachhead;
  assert.equal(told.says.split('. ')[0], 'You are the only one in dinner plans for people who have no time to think about them');
  assert.deepEqual([told.goes, h.made.rings().map(r => r.state)], [undefined, ['won']], 'there is no road left, and nobody next');
  assert.deepEqual(events(h, 'made.alone').map(e => [e.actor, e.data.only]), [[OWNER, ONLY]]);
  refused(() => h.made.alone(OWNER, id), /You are the only one already/, 'conflict');
  /* Somebody next after all. */
  clock.advance(1);
  h.made.alone(OWNER, id, false);
  assert.deepEqual([h.made.beachNow().stage, h.workflow.next('ana').step, events(h, 'made.next').length], ['won', BEACH, 1]);
  refused(() => h.made.alone(OWNER, id, false), /looks for the next group already/, 'conflict');
  /* Not while the next groups wait for a yes or are being asked. */
  const next = makes(h, BEACH, { beach: beach({ groups: [group(SQUARE, { name: NEXT, size: 200 }), group(NURSES)] }) });
  refused(() => h.made.alone(OWNER, id), new RegExp(`The next groups are there already, in ${next.id}`), 'conflict');
});

test('the team works on what fits first, and on people coming by themselves only after that', () => {
  const { h, id } = landed();
  h.made.asked(OWNER, id, { 0: did(12, 4, 2, { in: 12, out: 2, seen: { same: 'yes' } }) });
  assert.match(context(h, 'offer'), /It doesn’t fit them well enough yet, so work on that first\. More people, advertising and volume come after that\./);
  h.made.asked(OWNER, id, { 0: { seen: { back: 'yes' } } });
  assert.match(context(h, 'offer'), /It fits the ones who are there, so help the others in this group to come by themselves and to bring each other\./);
  h.made.onward(OWNER, id);
  assert.doesNotMatch(context(h, 'offer'), /fits the ones|fit them well/);
});

test('the owner is the boss: picks another group, calls it captured, starts without asking, or lets the team look again', () => {
  const { h, clock, id } = landed();
  const offer = makes(h, 'offer');
  refused(() => h.made.pick('ana', id, 1), /Only the owner/);
  refused(() => h.made.pick(OWNER, id, 0), /beachhead already/);
  clock.advance(1);
  /* The parents weren’t asked again since, so nobody gave up on them: they may come back. */
  h.made.pick(OWNER, id, 1);
  assert.deepEqual([h.made.beachNow().group.name, h.made.get(id).focus.by, h.made.get(id).had], [NURSES, OWNER, []]);
  /* What still waited for a yes for the first group is made again. */
  assert.equal(h.made.get(offer.id).status, 'replaced');
  assert.equal(h.approvals.list({ status: 'pending' }).length, 0);
  h.made.asked(OWNER, id, { 1: did(30, 6) });
  assert.equal(h.made.beachNow().stage, 'nobody');
  h.made.pick(OWNER, id, 0);
  assert.deepEqual(h.made.get(id).had.map(x => [x.n, x.what]), [[1, 'left']]);
  assert.match(groupText(standingOf(h.made.get(id))[1], h.made.get(id).beach.measure, { you: true }), /You gave up on this group/);
  assert.deepEqual(h.made.groupsTried().map(x => [x.name, x.state]), [[SQUARE, 'now'], [NURSES, 'left'], [HOUSES, 'high']]);
  /* Captured, by the owner’s word. */
  refused(() => h.made.onward('ana', id), /Only the owner/);
  h.made.onward(OWNER, id);
  assert.equal(h.made.beachNow().stage, 'won');
  refused(() => h.made.onward(OWNER, id), /captured already/);
  assert.equal(h.workflow.next('ana').step, BEACH);
  /* A correction takes that back only when what was filled in had said so. */
  h.made.asked(OWNER, id, { 0: did(12, 4, 1) });
  assert.equal(isWon(h.made.get(id)), true);
  /* Starting without asking: with the group the team put first, and nothing is scored. */
  const b = asking();
  b.h.made.skip(OWNER, b.id);
  assert.deepEqual([b.h.made.beachNow().group.name, b.h.made.beach().focus.by], [SQUARE, OWNER]);
  assert.equal(b.h.meeting.view(OWNER, b.h.meeting.all().pop().id).state, 'void');
  /* The team looks for another group. */
  b.h.made.back(OWNER, b.id, 'These people move away in summer.');
  assert.equal(b.h.made.beach(), null);
  assert.match(b.h.workflow.next('ana').text, /The owner sent made-1 back: These people move away in summer/);
  assert.deepEqual(b.h.made.groupsTried().map(x => [x.name, x.state]), [[SQUARE, 'left']]);
});

test('the owner may go on without the next group: then it is all for everybody, until the team looks for them after all', () => {
  const offer = h => (h.made.aimOf(h.workflow.step('offer')) || { name: 'everybody' }).name, WINS = { 0: YOURS };
  const { h, clock, id } = landed();
  h.made.asked(OWNER, id, WINS);
  assert.equal(offer(h), SQUARE);
  clock.advance(1);
  const next = makes(h, BEACH, { beach: beach({ groups: [group(SQUARE, { name: NEXT, size: 200 }), group(NURSES)] }) });
  h.made.drop(OWNER, next.id);
  assert.deepEqual([offer(h), h.made.beachNow().stage], ['everybody', 'won'], 'what was captured stays captured');
  assert.equal(h.workflow.next('ana').step, 'offer', 'nobody looks for them any more');
  assert.doesNotMatch(context(h, 'offer'), /one small group first/);
  clock.advance(1);
  h.made.back(OWNER, next.id, 'Look for who comes next.');
  assert.match(h.workflow.next('ana').text, new RegExp(`The owner sent ${next.id} back: Look for who comes next`));
  assert.match(context(h, BEACH), new RegExp(`The owner sent ${next.id} back: Look for who comes next\\. “${SQUARE}” is captured completely \\(${id}\\)\\. Now find who comes next`));
  assert.equal(offer(h), SQUARE);

  /* Groups of the owner's own that are put aside again change nothing: the team stays with the group it had. */
  const own = () => {
    const b = landed();
    b.clock.advance(1);
    b.h.made.drop(OWNER, b.h.made.save(OWNER, BEACH, { title: 'Others', beach: { yes: 'Come to my kitchen', ask: 5, least: 2, groups: [{ name: 'My street' }] } }).id);
    b.clock.advance(1);
    return b;
  };
  const b = own();
  assert.deepEqual([offer(b.h), b.h.workflow.next('ana').step], [SQUARE, 'offer']);
  b.h.made.asked(OWNER, b.id, WINS);
  assert.match(b.h.workflow.next('ana').text, /The group in made-1 is captured completely: find who comes next to them/);
  const c = own();
  c.h.made.back(OWNER, c.id, 'These people move away in summer.');
  assert.match(c.h.workflow.next('ana').text, /The owner sent made-1 back: These people move away in summer/);
  assert.match(context(c.h, BEACH), /The owner sent made-1 back: These people move away in summer\./);
  assert.equal(offer(c.h), 'everybody');
  const d = asking();
  d.h.made.drop(OWNER, d.id);
  assert.deepEqual([offer(d.h), d.h.workflow.next('ana').step], ['everybody', 'offer'], 'whoever goes on without any group isn’t asked again');
});

test('the owner corrects what was filled in, and the team stays with the group', () => {
  for (const [row, stage] of [[{ seen: { whole: 'some' } }, 'whole'], [{ out: 80 }, 'costs']]) {
    const { h, id } = landed();
    h.made.asked(OWNER, id, { 0: YOURS });
    const open = h.meeting.call('system', 'make', BEACH);
    h.made.asked(OWNER, id, { 0: row });
    assert.equal(h.made.beachNow().stage, stage);
    const v = h.meeting.view(OWNER, open.id);
    assert.deepEqual([v.state, /isn’t captured yet/.test(v.note)], ['void', true]);
    assert.notEqual(h.workflow.next('ana').step, BEACH);
  }
});

test('the owner’s own groups: with the same group in it the beachhead goes on, with other groups people are asked first', () => {
  const { h, id } = landed();
  h.made.asked(OWNER, id, { 0: did(20, 8, 3) });
  const mine = h.made.save(OWNER, BEACH, { title: 'My groups', beach: { yes: 'Leave an address and pick a day to start', groups: [{ name: 'My street' }, { name: SQUARE, size: 44 }] } });
  assert.deepEqual([mine.status, mine.focus.n, mine.counts[1].paid, h.made.beachNow().group.size], ['in_use', 1, 3, 44]);
  assert.ok(mine.tally.every(x => x.n === 1), 'the counting of the group goes along, and the rest stays with the old sheet');
  const others = h.made.save(OWNER, BEACH, { title: 'Others', beach: { yes: 'Come to my kitchen', ask: 5, least: 2, groups: [{ name: 'My street' }] } });
  assert.equal(others.status, 'trying');
  assert.equal(h.made.beach().id, mine.id, 'until then the team goes on with the old one');
  h.made.asked(OWNER, others.id, { 0: did(5, 2) });
  assert.equal(h.made.beachNow().group.name, 'My street');
  assert.deepEqual([h.made.beachNow().stage, h.made.beachNow().unseen], ['same', true]);
});

test('the business model looks at the beachhead first, and the beachhead at the business model', () => {
  const { h } = planned('wishes-first');
  h.workflow.plug(OWNER, MODEL);
  h.workflow.plug(OWNER, BEACH);
  assert.deepEqual(h.workflow.get().steps.map(s => s.id).slice(0, 4), ['customers', 'understand', MODEL, BEACH]);
  makes(h, 'customers');
  meet(h, 'analysis', '', { drafts: {} });
  h.workflow.unplug(OWNER, 'understand');
  h.made.use(OWNER, makes(h, MODEL).id);
  assert.match(context(h, BEACH), /works from the business model made-2[^]*Look for a small part of the people it is for/);
  const m = makes(h, BEACH);
  assert.ok(!('goesWith' in m), 'another model doesn’t take the groups away');
  h.made.use(OWNER, m.id);
  h.made.skip(OWNER, m.id);
  assert.match(context(h, MODEL), new RegExp(`The model works for them first`));
});

test('a pit stop keeps how the beachhead stood', () => {
  const { h, id } = landed();
  h.made.asked(OWNER, id, { 0: did(12, 5, 2, { in: 12, out: 3, seen: { same: 'yes', back: 'some' } }) });
  const f = h.pitstop.facts();
  assert.deepEqual(f.beach, { id, title: 'The beachhead', name: SQUARE, same: group(SQUARE).same, sides: kept(SQUARE), size: 40, counts: did(12, 5, 2, { in: 12, out: 3 }), paid: 2, profit: 9, course: courseOf({ same: 'yes', back: 'some' }, 2, 9), stage: 'back', only: ONLY, won: 0 });
  assert.ok(h.pitstop.lines(f).innovation.includes(`The team captures one small group first: “${SQUARE}”, about 40 people (made-1). They all need this: to know at three o’clock what is for dinner tonight. ${KEPT} 5 of 12 did it, and 2 paid. 2 people pay. It earned €9 so far. There by now: they all need the same; they pay, and something is left. Still to come: they come back by themselves (some do); new ones come by themselves; one brings the next; everybody who needs this comes to this business. ${STAGES.back[0]}. ${STAGES.back[1]}.`));
  /* What was kept before December 2026 still reads as it did then. */
  const { course: _course, only: _only, same: _same, sides: _sides, ...old } = { ...f.beach, need: 10, stage: 'on' };
  assert.ok(h.pitstop.lines({ ...f, beach: old }).innovation.some(x => /2 people pay, and it takes 10 to win this group\. It earned €9 so far\. Somebody new paid in the last four weeks\. Stay with this group/.test(x)));
});

test('what was asked stays, over all sheets, the newest word on each', () => {
  const first = sheetWith({ 0: did(10, 4), 1: did(10, 1) }, { id: 'made-1', status: 'replaced', focus: { n: 0, at: '2027-01-04T09:00:00Z', asked: 10 }, won: { at: '2027-01-05T09:00:00Z', by: OWNER } });
  const second = { id: 'made-2', status: 'trying', beach: checkBeach(beach({ groups: [group(NURSES), group(HOUSES)] })), counts: { 1: did(10, 6) } };
  assert.deepEqual(triedOf([first, second]).map(x => [x.name, x.state]), [[SQUARE, 'won'], [NURSES, 'high'], [HOUSES, 'low']]);
  assert.deepEqual(ringsOf([first, second]).map(r => [r.name, r.state]), [[SQUARE, 'won'], [NURSES, 'next']]);
  assert.deepEqual(ringsOf([]), []);
  assert.equal(MARKS.partly.points, 1);
});
