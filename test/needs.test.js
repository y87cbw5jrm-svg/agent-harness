/* What people need, from every side: what they want to get done, what bothers them about it and what they hope for,
   each next to what the business gives. The team guesses, people say how it is, and the owner fills that in. What was
   made on a guess that turns out otherwise, the team makes again. A business from before this goes on as it was. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { BEACH, checkBeach, standingOf } from '../src/beachhead.js';
import {
  GIVES, MAX_EACH, MAX_FOUND, NEED, SURE, TALK, askFirst, carriedNeed, checkNeed, hasNeed, keptText, learnNeed, needKept, needLines, needMethod, needOf, needRows, needShort, needText, restsOn, sideIn, sideName,
  sureOf, turned,
} from '../src/needs.js';
import { DAY, makes, meet, version, workspace } from './helpers.js';
import { HOUSES, NURSES, SQUARE, beach, group } from './groups.js';

const refused = (fn, message, code) => assert.throws(fn, e => e.name === 'HarnessError' && message.test(e.message) && (!code || e.code === code), String(message));
const raw = (more = {}) => ({ ...group(SQUARE).need, ...more });
const JOB = raw().job, [GATE, SHOP, CHILD] = raw().pains.map(x => x.what), [HOUR, QUIET] = raw().gains.map(x => x.what);
const PLANNED = raw().pains[0].answer;
/** The need of the parents while nobody asked them, and with what somebody found out worked into it. */
const guess = () => needOf(checkNeed(raw(), SQUARE));
const learn = (now, ...found) => found.reduce((n, [side, x]) => learnNeed(n, side, x), now);
const whats = xs => xs.map(x => x.what);
const did = (asked, yes, paid = 0) => ({ asked, yes, paid });

/** A business that asks people in three groups, and the same with the parents as its beachhead. */
function asking(more = {}) {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'beachhead-first');
  const m = makes(h, BEACH, more);
  return { h, clock, id: h.made.use(OWNER, m.id).id };
}
function landed(more = {}) {
  const b = asking(more);
  b.h.made.asked(OWNER, b.id, { 0: did(10, 6), 1: did(10, 2), 2: did(10, 1) });
  return b;
}
const here = h => h.made.beachNow().group.need;
const context = (h, step) => h.made.forMeeting(step).context;
const events = (h, type) => h.store.events({ limit: 1000 }).filter(e => e.type === type);
const OTHER = { known: 'wrong', text: 'They walk to the shop twice, with two children', said: 'It’s the second trip that I hate.' };

/* ---------- the rules ---------- */

test('the team looks at a need from every side, and what bothers them most has an answer', () => {
  const need = checkNeed({ job: ` ${JOB}. `, pains: [{ what: `${GATE}!`, answer: `${PLANNED}.` }, CHILD, '', { what: ' ' }], gains: [{ what: HOUR }] }, SQUARE);
  assert.deepEqual(need, { job: JOB, pains: [{ what: GATE, answer: PLANNED }, { what: CHILD, answer: '' }], gains: [{ what: HOUR, answer: '' }] }, 'written loosely, it is read as meant');
  for (const [given, says] of [
    [undefined, /^Look at what “Parents on one school square” need from every side: need: \{ job, pains: \[\{ what, answer \}\], gains: \[\{ what, answer \}\] \}\.$/],
    ['dinner', /from every side/], [[raw()], /from every side/],
    [raw({ job: '' }), /^Say in need\.job what “Parents on one school square” want to get done: one thing, the way they say it/],
    [raw({ pains: [] }), /^Say in need\.pains what bothers “Parents on one school square”: .* The worst first, and so exact that somebody can check it/],
    [raw({ gains: undefined }), /^Say in need\.gains what “Parents on one school square” hope for: .*The opposite of what bothers them says nothing new\.$/],
    [raw({ pains: [{ what: GATE }, { what: SHOP, answer: 'One list' }] }), /^Say in need\.pains\[0\]\.answer what takes away what bothers “Parents on one school square” most: “Four days out of five .*”\. When nothing you give does that, this isn’t the group for it\.$/],
    [raw({ gains: [HOUR, QUIET, 'A quiet evening', 'Less to throw away'] }), new RegExp(`^At most ${MAX_EACH} in need\\.gains`)],
    [raw({ gains: [{ what: GATE.toUpperCase() }] }), /is there twice in what “Parents on one school square” need/],
  ]) refused(() => checkNeed(given, SQUARE), says);
  /* The owner fills in what they know. The rest is asked. */
  for (const nothing of [undefined, null, {}, { job: '', pains: [], gains: [] }]) assert.equal(checkNeed(nothing, SQUARE, { owner: true }), null);
  assert.deepEqual(checkNeed({ pains: [CHILD] }, SQUARE, { owner: true }), { job: '', pains: [{ what: CHILD, answer: '' }], gains: [] });
  const many = n => ({ pains: Array.from({ length: n }, (_, i) => `Something ${i}`) });
  assert.equal(checkNeed(many(MAX_FOUND), SQUARE, { owner: true }).pains.length, MAX_FOUND);
  refused(() => checkNeed(many(MAX_FOUND + 1), SQUARE, { owner: true }), new RegExp(`^At most ${MAX_FOUND} in need\\.pains`));
  /* A sheet with groups comes with the need of each of them. */
  assert.deepEqual(checkBeach(beach()).groups.map(g => g.need), [SQUARE, NURSES, HOUSES].map(n => checkNeed(group(n).need, n)), 'with the lowest group first');
  refused(() => checkBeach(beach({ groups: [group(NURSES, { need: undefined }), group(SQUARE)] })), /^Look at what “Nurses on late shifts in one hospital” need from every side/);
  assert.ok(!('need' in checkBeach({ yes: 'Leave an address', groups: [{ name: 'Our street' }] }, [], { owner: true }).groups[0]));
});

test('people name a side the way they say it, and the harness names it the same way', () => {
  for (const [said, side] of [['job', ['job', 0]], ['pain-1', ['pains', 0]], ['Pain 2', ['pains', 1]], ['gains3', ['gains', 2]], ['pain', ['pains', null]], [' gain ', ['gains', null]]]) assert.deepEqual(Object.values(sideIn(said)), side, said);
  for (const name of ['job', 'pain-1', 'pain-3', 'gain-2', 'pain', 'gain']) assert.equal(sideName(sideIn(name)), name);
  for (const not of ['', undefined, 'price', 'pain-one', '1', 'gain-1-2']) refused(() => sideIn(not), /^Say which side of the need you mean: job, pain-1, gain-1, and so on\. Without a number, pain or gain adds a new one\.$/);
});

test('what people say takes the place of a guess, and what the team thought stays with it', () => {
  const now = guess(), was = JSON.stringify(now);
  assert.equal(sureOf(now), 'guess');

  /* They say so, in their own words, or the owner saw it. */
  const said = learn(now, ['job', { known: 'heard', said: 'It has to be there at six.' }], ['pain-1', { known: 'seen', said: 'Six of the ten asked me at three.' }]);
  assert.deepEqual(said.job, { what: JOB, known: 'heard', said: 'It has to be there at six.' });
  assert.deepEqual(said.pains[0], { what: GATE, answer: PLANNED, known: 'seen', said: 'Six of the ten asked me at three.' });
  assert.deepEqual([said.pains[1].known, said.gains[0].known, sureOf(said)], ['guess', 'guess', 'some']);
  assert.equal(JSON.stringify(now), was, 'what was there before isn’t touched');

  /* It is something else. Nobody has an answer to that yet, and the guess stays readable. */
  const other = learn(said, ['pain-1', OTHER]).pains[0];
  assert.deepEqual(other, { what: OTHER.text, answer: '', known: 'heard', said: OTHER.said, was: { what: GATE, answer: PLANNED } });
  /* The team was right after all, or nobody knows after all: both lead back to what the team wrote. */
  assert.deepEqual(learn(said, ['pain-1', OTHER], ['pain-1', { known: 'heard', text: GATE.toLowerCase(), said: 'It is both, really.' }]).pains[0], { what: GATE.toLowerCase(), answer: PLANNED, known: 'heard', said: 'It is both, really.' });
  assert.deepEqual(learn(said, ['pain-1', OTHER], ['pain-1', { known: 'guess' }]).pains[0], { what: GATE, answer: PLANNED, known: 'guess' });
  /* Known once more without new words keeps the words that were there. */
  assert.equal(learn(said, ['job', { known: 'seen' }]).job.said, 'It has to be there at six.');

  /* It isn't so: it goes to the back, and the next one counts most now. */
  const not = learn(now, ['pain-1', { known: 'wrong', said: 'I like not knowing yet.' }]);
  assert.deepEqual(whats(not.pains), [SHOP, CHILD, GATE]);
  assert.deepEqual([not.pains[2].known, restsOn(not).pain], ['wrong', SHOP]);

  /* Something nobody wrote down goes behind the rest, or in front when it matters most to them. */
  const more = learn(not, ['pain', { known: 'heard', text: 'They argue about it on Sunday' }], ['gain', { known: 'heard', text: 'That everybody eats it', first: true, answer: 'Everybody picks one dinner.' }]);
  assert.deepEqual(whats(more.pains), [SHOP, CHILD, 'They argue about it on Sunday', GATE]);
  assert.deepEqual(more.pains[2], { what: 'They argue about it on Sunday', answer: '', known: 'heard', own: true });
  assert.deepEqual(more.gains.map(x => [x.what, x.answer]), [['That everybody eats it', 'Everybody picks one dinner'], [HOUR, 'Everything is in the house, so cooking takes half an hour'], [QUIET, 'The plan hangs on the fridge']]);
  assert.deepEqual(whats(learn(more, ['pain-2', { known: 'heard', first: true }]).pains).slice(0, 2), [CHILD, SHOP], 'what was there can matter most as well');
  /* What the owner added and nobody knows after all, goes. */
  assert.deepEqual(whats(learn(more, ['gain-1', { known: 'guess' }]).gains), [HOUR, QUIET]);
  assert.deepEqual(learn(needOf(null), ['job', { known: 'heard', text: 'Dinner at six.' }]).job, { what: 'Dinner at six', known: 'heard', own: true });
  assert.deepEqual(learn(needOf(null), ['job', { known: 'heard', text: 'Dinner at six' }], ['job', { known: 'guess' }]).job, { what: '', known: 'guess' });
});

test('what doesn’t add up is refused, in words that say what to do', () => {
  const now = guess(), full = learn(now, ...['One', 'Two'].map(text => ['pain', { known: 'heard', text }]));
  assert.equal(full.pains.length, MAX_FOUND);
  for (const [n, side, found, says] of [
    [now, 'job', {}, /^Say how you know it: heard \(they said so\), seen \(you saw it\), wrong \(it isn’t so\) or guess \(nobody knows it yet\)\.$/],
    [now, 'job', { known: 'yes' }, /^Say how you know it/], [now, 'job', { known: 'toString' }, /^Say how you know it/],
    [now, 'job', { known: 'wrong' }, /^Say what they want to get done instead, the way they say it\.$/],
    [now, 'pain-9', { known: 'heard' }, /^“What bothers them” has 3: pick from 1 to 3, or add a new one without a number\.$/],
    [now, 'pain-0', { known: 'heard' }, /pick from 1 to 3/],
    [needOf(null), 'gain-1', { known: 'heard' }, /^Nobody wrote anything down under “What they hope for” yet: add it without a number\.$/],
    [now, 'pain', { known: 'heard' }, /^Say what it is, the way they say it\. This is about: what bothers them\.$/],
    [needOf(null), 'job', { known: 'heard', said: 'Yes' }, /^Say what it is, the way they say it/],
    [now, 'pain-1', { known: 'wrong', text: SHOP }, /^“They go back to the shop for one thing they forgot, twice a week” is there already\.$/],
    [full, 'pain', { known: 'heard', text: 'Three' }, new RegExp(`^${MAX_FOUND} is enough\\. Say of one of those that it isn’t so, or put this in its place\\.$`)],
  ]) refused(() => learnNeed(n, side, found), says);
  assert.equal(learn(full, ['pain-4', { known: 'wrong', text: 'Three' }]).pains[3].what, 'Three', 'and that place can be used');
});

test('what to ask first is what the rest hangs on, and it is known once they said what counts most', () => {
  const heard = { known: 'heard', said: 'Yes.' }, sides = [], now = [guess()];
  while (askFirst(now[0])) { const { side, ask } = askFirst(now[0]); sides.push(side); assert.ok(Object.values(NEED).some(x => x.ask === ask)); now.unshift(learnNeed(now[0], side, heard)); }
  assert.deepEqual(sides, ['job', 'pain-1', 'gain-1', 'pain-2', 'pain-3', 'gain-2']);
  assert.deepEqual(now.reverse().map(sureOf), ['guess', 'some', 'some', 'known', 'known', 'known', 'known']);
  assert.deepEqual(askFirst(guess()), { side: 'job', what: JOB, ask: 'What did you do the last time this came up?', dig: 'When does it come up, how often, and who else has a say in it?' });
  /* Nobody wrote it down: then somebody has to ask, and there is nothing to be right or wrong about. */
  assert.deepEqual([sureOf(needOf(null)), hasNeed(needOf(null)), askFirst(needOf(null)).side, askFirst(needOf(null)).what], ['none', false, 'job', '']);
  const job = learn(needOf(null), ['job', { known: 'heard', text: 'Dinner at six' }]);
  assert.deepEqual([askFirst(job).side, askFirst(job).what, sureOf(job)], ['pain', '', 'some']);
  /* When none of what bothers them is so, that is what to ask about. */
  const none = learn(guess(), ['job', heard], ['pain-1', { known: 'wrong' }], ['pain-1', { known: 'wrong' }], ['pain-1', { known: 'wrong' }]);
  assert.deepEqual([askFirst(none).side, askFirst(none).what, restsOn(none)], ['pain', '', { job: JOB, gain: HOUR }]);
  for (const known of ['none', 'guess', 'some', 'known']) assert.ok(SURE[known]);
});

test('only what counts most can turn out otherwise for what was made on it', () => {
  const then = restsOn(guess());
  assert.deepEqual(then, { job: JOB, pain: GATE, gain: HOUR });
  const after = (...found) => turned(then, restsOn(learn(guess(), ...found)));
  assert.equal(after(['job', { known: 'heard' }], ['pain-1', { known: 'seen' }], ['gain-1', { known: 'heard' }]), false, 'they say what the team thought');
  assert.equal(after(['job', { known: 'heard', text: `${JOB.toUpperCase()}.` }]), false, 'in other letters it is the same');
  assert.equal(after(['pain-2', OTHER], ['gain-2', { known: 'wrong' }], ['pain', { known: 'heard', text: 'They argue about it' }]), false, 'what comes after it doesn’t carry the rest');
  assert.equal(after(['job', { known: 'wrong', text: 'Eat out more' }]), true);
  assert.equal(after(['pain-1', OTHER]), true);
  assert.equal(after(['gain-1', { known: 'wrong' }]), true);
  assert.equal(after(['pain', { known: 'heard', text: 'They argue about it', first: true }]), true, 'something else matters more');
  /* Nobody had written it down when it was made: filling that in is no news about it. */
  assert.equal(restsOn(needOf(null)), null);
  for (const before of [undefined, null, {}]) assert.equal(turned(before, then), false);
  assert.equal(turned({ job: JOB }, then), false);
});

test('what people said goes along to a new sheet, and what is new there comes after it as a guess', () => {
  const was = learn(guess(), ['job', { known: 'heard', said: 'At six.' }], ['pain-1', OTHER], ['gain-2', { known: 'wrong' }], ['pain', { known: 'heard', text: 'They argue about it' }]);
  const next = carriedNeed({ job: 'Eat together', pains: [{ what: 'They argue about it', answer: 'Everybody picks one dinner' }, { what: GATE, answer: PLANNED }, { what: 'Nobody shops on Thursday', answer: '' }], gains: [{ what: QUIET, answer: 'A plan on the fridge' }, { what: 'To sleep early', answer: '' }] }, was);
  assert.deepEqual(next.job, was.job);
  assert.deepEqual(next.pains.map(x => [x.what, x.known, x.answer]), [[OTHER.text, 'heard', ''], ['They argue about it', 'heard', 'Everybody picks one dinner'], ['Nobody shops on Thursday', 'guess', '']], 'the guess that wasn’t so doesn’t come back');
  assert.deepEqual(next.gains.map(x => [x.what, x.known]), [['To sleep early', 'guess'], [QUIET, 'wrong']]);
  assert.equal(carriedNeed(raw(), guess()), null, 'nobody found anything out');
  assert.equal(carriedNeed(raw(), undefined), null);
  const only = carriedNeed(undefined, was);
  assert.deepEqual([only.job.what, only.gains.map(x => x.known)], [JOB, ['wrong']], 'a sheet without it still knows what people said');
});

test('a need in words says how anybody knows it, and leaves open what nobody can answer yet', () => {
  const now = learn(guess(), ['pain-1', OTHER], ['gain-2', { known: 'wrong', said: 'I like it.' }], ['job', { known: 'seen', said: 'Six of ten.' }]);
  assert.deepEqual(needRows(now).map(x => [x.side, x.name, !!x.open]), [
    ['job', 'What they want to get done', false], ['pain-1', 'What bothers them most', true], ['pain-2', 'What bothers them too', false], ['pain-3', 'What bothers them too', false], ['gain-1', 'What they hope for most', false], ['gain-2', 'They don’t hope for this', false],
  ]);
  const lines = Object.fromEntries(needLines(now, { you: true }));
  assert.equal(lines['What they want to get done'], `${JOB} (you saw it: “Six of ten”)`);
  assert.equal(needLines(now)[0][1], `${JOB} (the owner saw it: “Six of ten”)`, 'the agents read about the owner');
  assert.equal(lines['What bothers them most'], `${OTHER.text} (they said so: “It’s the second trip that I hate”). What takes it away has to come from what the team makes next`);
  assert.equal(lines['What isn’t so'], `They don’t hope for this: “${QUIET}”`);
  assert.match(needText(now), /What bothers them too: One of the children doesn’t eat it \(still a guess\)\. The business leaves this one alone for now\./i);
  assert.deepEqual(needLines(now, { sure: true }).map(([what]) => what), ['What they want to get done', 'What bothers them most', 'What isn’t so']);
  assert.match(needShort(now), /^What they want to get done: .* What they hope for most: an hour with the children after school \(still a guess\)\. What brings it: everything is in the house, so cooking takes half an hour\. What bothers them too: “They go back to the shop for one thing they forgot, twice a week”; “One of the children doesn’t eat it” \(left alone for now\)\.$/);
  assert.doesNotMatch(needShort(now), /second trip/, 'what people said stands with what is known');
  assert.equal(keptText(needKept(now)), `What they want to get done: ${JOB[0].toLowerCase()}${JOB.slice(1)} (the owner saw it). What bothers them most: ${OTHER.text[0].toLowerCase()}${OTHER.text.slice(1)} (they said so). What they hope for most: ${HOUR[0].toLowerCase()}${HOUR.slice(1)} (still a guess).`);
  for (const f of [needText, needShort]) assert.equal(f(needOf(null)), '');
  assert.deepEqual([needKept(needOf(null)), keptText(null), needRows(needOf(null))], [null, '', []]);
  /* How to look at it, for whoever writes it down. */
  const how = needMethod().join('\n');
  for (const x of [...GIVES, ...Object.values(NEED).map(n => n.what)]) assert.ok(how.includes(x), x);
  assert.match(how, /otherwise a no tells you nothing/);
  assert.equal(TALK.length, 4);
});

/* ---------- in a business ---------- */

test('only the owner fills in what people said, about a group the team works with', () => {
  const { h, id } = asking();
  refused(() => h.made.needs('ana', id, 0, 'job', { known: 'heard' }), /^Only the owner says what people need: they told the owner, or the owner saw it\.$/);
  refused(() => h.made.needs(OWNER, id, 5, 'job', { known: 'heard' }), /pick from 1 to 3/);
  refused(() => h.made.needs(OWNER, id, 0, 'price', { known: 'heard' }), /^Say which side of the need you mean/);
  const m = h.made.needs(OWNER, id, 0, 'pain-1', { known: 'heard', said: 'Every day at three.' });
  assert.deepEqual(Object.keys(m.needs), ['0']);
  assert.equal(m.beach.groups[0].need.pains[0].known, undefined, 'the sheet stays as the team wrote it');
  assert.deepEqual(standingOf(m).map(g => sureOf(g.need)), ['some', 'guess', 'guess']);
  h.made.needs(OWNER, id, 1, 'gain-1', { known: 'wrong', text: 'To sleep before one', said: 'I just want my bed.', first: true });
  assert.deepEqual(events(h, 'made.needs').map(e => e.data).reverse().map(({ group: g, side, what, known, was, said, first }) => ({ g, side, what, known, was, said, first })), [
    { g: SQUARE, side: 'pains', what: GATE, known: 'heard', was: undefined, said: 'Every day at three.', first: undefined },
    { g: NURSES, side: 'gains', what: 'To sleep before one', known: 'heard', was: 'Not to come home hungry at midnight', said: 'I just want my bed.', first: true },
  ]);
  /* It is there when the group comes first, and everybody who makes something reads it. */
  h.made.asked(OWNER, id, { 0: did(10, 6), 1: did(10, 2), 2: did(10, 1) });
  assert.equal(here(h).pains[0].said, 'Every day at three.');
  assert.match(context(h, 'offer'), /What bothers them most: four days out of five they stand at the gate and don’t know yet what to cook \(they said so\)\. What takes it away: the whole week is planned on Sunday, in ten minutes\..*Start with what bothers them most, and let everything in it take away something that bothers them or bring something they hope for\. A guess is no promise\./s);
  /* Something else of the team has no groups of people, and what was dropped isn't worked with any more. */
  const offer = makes(h, 'offer');
  refused(() => h.made.needs(OWNER, offer.id, 0, 'job', { known: 'heard' }), /has no groups of people in it/, 'conflict');
  h.made.drop(OWNER, id);
  refused(() => h.made.needs(OWNER, id, 0, 'job', { known: 'heard' }), /^The team doesn’t work with made-1 any more\.$/, 'conflict');
});

test('when what counts most turns out to be something else, the team makes again what it made on that guess', () => {
  const { h, id } = landed(), offer = makes(h, 'offer');
  assert.deepEqual(offer.aims, { id, name: SQUARE, need: { job: JOB, pain: GATE, gain: HOUR } });
  /* They say what the team thought, or something that comes after it is different: that changes nothing. */
  h.made.needs(OWNER, id, 0, 'pain-1', { known: 'heard', said: 'Every day.' });
  h.made.needs(OWNER, id, 0, 'pain-2', { known: 'wrong', text: 'They buy things they have already' });
  assert.deepEqual([h.made.get(offer.id).status, h.made.passed(h.made.get(offer.id))], ['waiting', '']);
  /* It is something else: what waits for a yes isn't worth the owner's time any more. */
  h.made.needs(OWNER, id, 0, 'pain-1', OTHER);
  const gone = h.made.get(offer.id);
  assert.deepEqual([gone.status, gone.gone, h.approvals.get(gone.approval).note], ['replaced', 'need', 'The owner found out that these people need something else.']);
  assert.match(h.workflow.next('ana').text, new RegExp(`draft your version \\(make_draft, step "offer"\\)\\. The owner found out since ${offer.id} that “${SQUARE}” need something else than the team thought: make it for what they do need\\.`));
  assert.match(h.workflow.next(OWNER).text, new RegExp(`the team makes it again, because “${SQUARE}” need something else than it thought\\.`));
  assert.match(context(h, 'offer'), new RegExp(`The last one is ${offer.id}\\. The owner found out since that “${SQUARE}” need something else than the team thought then: keep what still helps them, and change what doesn’t\\.`));
  assert.match(context(h, 'offer'), /What bothers them most: they walk to the shop twice, with two children \(they said so\)\. What takes it away has to come from what the team makes next\./);
  /* The next one is made for what they do need, and an offer the owner uses already goes the same way. */
  const next = makes(h, 'offer');
  assert.equal(next.aims.need.pain, OTHER.text);
  h.made.use(OWNER, next.id);
  assert.equal(h.workflow.next('ana').step, 'pages');
  h.made.needs(OWNER, id, 0, 'gain-1', { known: 'wrong', text: 'That everybody eats what is on the table' });
  assert.deepEqual([h.made.get(next.id).status, h.made.passed(h.made.get(next.id)), h.workflow.next('ana').step], ['in_use', 'need', 'offer'], 'it stays in use until there is a better one');
  /* Going back to what the team thought first makes it fit again. */
  h.made.needs(OWNER, id, 0, 'gain-1', { known: 'heard', text: HOUR, said: 'No, that is it.' });
  assert.deepEqual([h.made.passed(h.made.get(next.id)), h.workflow.next('ana').step], ['', 'pages']);
});

test('what the owner wrote stays, and a group nobody works for changes nothing', () => {
  const { h, id } = landed();
  const mine = h.made.save(OWNER, 'offer', { title: 'My own offer', parts: h.workflow.known('offer').parts.map(name => ({ name, text: 'As I say it myself.' })) });
  h.made.needs(OWNER, id, 0, 'pain-1', OTHER);
  assert.deepEqual([h.made.get(mine.id).status, h.made.passed(h.made.get(mine.id)), h.workflow.next('ana').step], ['in_use', '', 'pages']);
  const page = makes(h, 'pages');
  h.made.needs(OWNER, id, 1, 'pain-1', { known: 'wrong', text: 'They forget to eat' });
  assert.equal(h.made.get(page.id).status, 'waiting', 'the nurses aren’t the beachhead');
});

test('a meeting that is on when it turns out otherwise starts again, with what is known now', () => {
  const { h, id } = landed();
  h.meeting.call('harness', 'make', 'offer');
  const first = h.meeting.openOn('make', 'offer').id;
  h.meeting.draft('ana', first, version(h, 'offer'));
  h.made.needs(OWNER, id, 0, 'gain-2', { known: 'heard', said: 'Yes.' });
  assert.equal(h.meeting.openOn('make', 'offer').id, first, 'what they confirm disturbs nobody');
  h.made.needs(OWNER, id, 0, 'job', { known: 'wrong', text: 'Eat together at six', said: 'It’s about sitting down together.' });
  assert.equal(h.meeting.openOn('make', 'offer'), null);
  assert.equal(h.workflow.next('ana').step, 'offer');
  const v = meet(h, 'make', 'offer', { drafts: { ana: version(h, 'offer') }, p: 70 });
  assert.notEqual(v.id, first);
  assert.equal(h.made.get(v.decision.work.id).aims.need.job, 'Eat together at six');
});

test('what people said stays with a group: on a next sheet, in the owner’s own groups, and when it gets smaller', () => {
  const { h, clock, id } = landed();
  h.made.needs(OWNER, id, 0, 'pain-1', OTHER);
  h.made.needs(OWNER, id, 1, 'job', { known: 'heard', said: 'Something warm, that is all.' });
  /* A smaller group is a part of the same people, so what they said still counts. */
  h.made.narrow(OWNER, id, { name: 'Parents with two children at that school' });
  assert.equal(here(h).pains[0].what, OTHER.text);
  /* The owner writes down groups without a word about what they need. */
  clock.advance(1);
  const own = h.made.save(OWNER, BEACH, { title: 'My own groups', beach: { yes: 'Leave an address', ask: 10, least: 3, only: 'Dinner plans', groups: [{ name: NURSES, size: 60 }, { name: 'Our own street' }] } });
  assert.deepEqual(standingOf(h.made.get(own.id)).map(g => [sureOf(g.need), g.need.job.said]), [['some', 'Something warm, that is all.'], ['none', undefined]]);
  assert.match(context(h, BEACH), /What people said about what they need, and what the owner saw: “Parents with two children at that school”: What bothers them most: they walk to the shop twice, with two children \(they said so: “It’s the second trip that I hate”\).* “Nurses on late shifts in one hospital”: What they want to get done: /s);
});

test('a pit stop keeps how the need stood, and the owner sees what to ask first', () => {
  const { h, id } = landed(), said = () => h.status(OWNER).beachhead.ask_first;
  assert.equal(said(), `“What did you do the last time this came up?” When does it come up, how often, and who else has a say in it? When you know: harness made needs ${id} 1 job heard --said "what they said"`);
  assert.ok(!('ask_first' in h.status('ana').beachhead), 'the agents can’t ask them');
  for (const side of ['job', 'pain-1', 'gain-1', 'pain-2', 'pain-3', 'gain-2']) h.made.needs(OWNER, id, 0, side, { known: 'heard', said: 'Yes.' });
  assert.equal(said(), undefined);
  assert.deepEqual(h.made.beachKept().sides, { job: { what: JOB, known: 'heard' }, pain: { what: GATE, known: 'heard' }, gain: { what: HOUR, known: 'heard' } });
  assert.match(h.pitstop.lines().innovation.join('\n'), /They all need this: to know at three o’clock what is for dinner tonight\. What they want to get done: have dinner on the table at six .* \(they said so\)\. What bothers them most: /);
});

test('a business from before goes on as it was: nothing about needs, and filling it in changes nothing that was made', () => {
  const { h, id } = landed(), offer = makes(h, 'offer');
  /* As it was saved before a group had these sides. */
  const old = structuredClone(h.made.get(id)), made = structuredClone(h.made.get(offer.id));
  for (const g of old.beach.groups) delete g.need;
  delete made.aims.need;
  h.store.put('made', id, old, h.now());
  h.store.put('made', offer.id, made, h.now());
  assert.deepEqual([sureOf(here(h)), h.made.aimOf(h.workflow.step('offer')), h.made.passed(h.made.get(offer.id))], ['none', { id, name: SQUARE }, '']);
  assert.ok(!('sides' in h.made.beachKept()));
  for (const text of [context(h, 'pages'), h.pitstop.lines().innovation.join('\n')]) assert.doesNotMatch(text, /What bothers them|What they hope for|Start with what bothers|undefined/);
  /* The owner fills in what they know by now, side by side. */
  h.made.needs(OWNER, id, 0, 'job', { known: 'heard', text: 'Have dinner at six', said: 'At six, or nobody eats.' });
  h.made.needs(OWNER, id, 0, 'pain', { known: 'seen', text: 'They stand at the gate without an idea' });
  assert.deepEqual([h.made.get(offer.id).status, h.made.passed(h.made.get(offer.id))], ['waiting', ''], 'nobody wrote it down when this was made');
  assert.deepEqual(h.made.aimOf(h.workflow.step('offer')).need, { job: 'Have dinner at six', pain: 'They stand at the gate without an idea' });
  assert.match(context(h, 'pages'), /What they want to get done: have dinner at six \(they said so\)\. What bothers them most: they stand at the gate without an idea \(the owner saw it\)\. What takes it away has to come from what the team makes next\./);
});
