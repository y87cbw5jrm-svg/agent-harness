/* What others don't see: what most people think about the problem, what this business believes instead, and who turns out
   to be right. Two things are found out about it, and that gives four corners. The owner and what people did decide, never
   a plan and never an agent. What was made on something that turns out not to be so, the team makes again. A business that
   never said anything about it goes on as it was. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER, SYSTEM } from '../src/harness.js';
import { LEVERAGE, checkSheet, sheetLines } from '../src/leverage.js';
import { asks, fromMarkdown, normalizeDoc, toMarkdown } from '../src/pve.js';
import { ASK, BY_HAND, CHECKS, CORNERS, MAX_SAID, WEARS, beliefLines, byHand, checkBelief, cornerOf, cornersLeft, knownText, sameBelief } from '../src/edge.js';
import { DAY, belief, feed, makes, meet, readyTest, sheet, testSpec, version, workspace } from './helpers.js';
import { canLose, small } from './stakes.js';

const refused = (fn, message, code) => assert.throws(fn, e => e.name === 'HarnessError' && message.test(e.message) && (!code || e.code === code), String(message));
const { most: MOST, instead: OURS } = belief();
const events = (h, type) => h.store.events({ limit: 1000 }).filter(e => e.type === type);
const context = (h, step) => h.made.forMeeting(step).context;
/** A business that says what others don't see, and whose team looks for a change first. */
function believing(more = {}, { workflow = 'zero', ...options } = {}) {
  const w = workspace(options);
  w.h.edge.set(OWNER, belief(more));
  w.h.workflow.use(OWNER, workflow);
  return w;
}
/** The same with an idea the owner tries now. */
function trying(own = { plan: true }, options) {
  const w = believing({}, options), m = makes(w.h, LEVERAGE, { sheet: sheet({ belief: own }) });
  return { ...w, id: w.h.made.use(OWNER, m.id).id };
}
const asked = (h, is = 'yes', from) => h.edge.found(OWNER, 'others', { is, source: 'Five parents at the gate: they all said they want more recipes.', from });

/* ---------- the words ---------- */

test('a belief says what most people think and what is so instead, and an agent also what it saw and how to find out', () => {
  assert.deepEqual(checkBelief({ ...belief(), most: ` ${MOST}. `, instead: `${OURS}!`, who: 'parents\n who gave up ' }), belief({ who: 'parents who gave up' }), 'written loosely, it is read as meant');
  for (const nothing of [undefined, null, '', {}, { most: ' ', saw: '' }]) assert.equal(checkBelief(nothing), null);
  for (const [more, says, owners] of [
    [{ most: '' }, /^Say in belief\.most what most people think about this problem, the way they would say it themselves\.$/, /^Say what most people think about this problem\.$/],
    [{ instead: '' }, /^Say in belief\.instead how it really is, by what you saw\.$/, /^Say what you believe instead\.$/],
    [{ instead: `${MOST.toUpperCase()}.` }, /are the same, so there is nothing others don’t see/, /are the same/],
    [{ saw: '' }, /^Say in belief\.saw what you saw that doesn’t fit what most people think\. Without that it is only disagreeing\.$/],
    [{ test: '' }, /^Say in belief\.test what people do when it is so, and what you see when most people are right\./],
  ]) {
    refused(() => checkBelief(belief(more)), says);
    if (owners) refused(() => checkBelief(belief(more), { owner: true }), owners); else assert.ok(checkBelief(belief(more), { owner: true }), 'the owner can leave that open');
  }
  for (const odd of ['they are tired', [belief()], 7]) refused(() => checkBelief(odd), /comes as belief: \{ most, instead, saw, who, test \}, or as null when there is nothing/);
  assert.ok(sameBelief(belief(), { most: `${MOST}!`, instead: OURS.toLowerCase() }) && !sameBelief(belief(), belief({ instead: 'They have no time' })) && !sameBelief(null, null));
});

test('two things to find out make four corners, and only one of them is an edge', () => {
  assert.deepEqual([cornerOf(), cornerOf('yes'), cornerOf(null, 'yes'), cornerOf('yes', 'yes')], ['', '', '', 'edge']);
  assert.deepEqual([cornerOf('no'), cornerOf('no', 'yes'), cornerOf('yes', 'no'), cornerOf(null, 'no'), cornerOf('no', 'no')], ['shared', 'shared', 'wrong', 'wrong', 'nobody'], 'what most people see too is no edge, whatever a test shows');
  assert.deepEqual([cornersLeft(), cornersLeft('yes'), cornersLeft('no'), cornersLeft(null, 'yes'), cornersLeft('yes', 'yes')], [Object.keys(CORNERS), ['edge', 'wrong'], ['shared', 'nobody'], ['edge', 'shared'], ['edge']]);
  for (const [k, c] of Object.entries(CORNERS)) assert.ok(c.name && c.text && /\?$|\.$/.test(c.next) && cornerOf(c.others, c.so) === k, k);
  const says = (others, so) => knownText({ others: others && { is: others }, so: so && { is: so }, corner: cornerOf(others, so) }, { you: true });
  assert.equal(says(), 'Nobody checked yet whether most people think that, or whether they are wrong.');
  assert.equal(says('yes'), 'Most people do think that. Nobody knows yet whether they are wrong.');
  assert.equal(says(null, 'yes'), 'What people did shows that it is so. Nobody checked yet whether most people really think otherwise.');
  assert.equal(says('yes', 'yes'), 'Most people think that, and they are wrong: this is your edge.');
  assert.equal(says('yes', 'no'), 'Most people were right.');
});

/* ---------- in the plan ---------- */

test('it stands in the plan next to the problem, goes along in a file, and an old plan stays as it was', () => {
  const { h } = workspace(), before = h.pve.get('business'), text = h.pve.markdown('business');
  assert.ok(!('belief' in before) && !/others don’t see/.test(text) && h.edge.now() === null && !('edge' in h.status(OWNER)));
  h.edge.set(OWNER, belief());
  const doc = h.pve.get('business');
  assert.deepEqual([doc.belief, doc.version], [belief(), before.version + 1]);
  assert.match(h.pve.markdown('business'), new RegExp(`\\n## What others don’t see\\n- Most people think — ${MOST}\\n- We believe — ${OURS}\\n- Why we think so — They save forty recipes and cook the same five\\.\\n- Who feels it already — parents who gave up on every recipe app\\n- What shows who is right — They follow one plan .*\\n- So far — Nobody checked yet .*\\n\\n`));
  /* In a file, and back: also when somebody wrote more under it, or typed a straight apostrophe. */
  assert.deepEqual(fromMarkdown(h.pve.markdown('business')).doc.belief, belief());
  const typed = h.pve.markdown('business').replace('## What others don’t see', "## What others don't see").replace('- So far —', '- A neighbour told me so too\n- So far —');
  assert.deepEqual(fromMarkdown(typed).doc.belief, belief({ saw: `${belief().saw} A neighbour told me so too` }));
  assert.deepEqual(fromMarkdown('# Plan\n\n## What others don’t see\nNothing much.\n').doc.notes, [{ heading: 'What others don’t see', body: 'Nothing much.' }], 'something else under that name stays a note');
  assert.equal(toMarkdown(normalizeDoc({ ...fromMarkdown(toMarkdown(doc)).doc, id: 'business' })).split('\n').slice(1).join('\n'), toMarkdown(doc).split('\n').slice(1).join('\n'));
  /* What the plan asks for changes with the words, and not with what was found out about them. */
  const was = asks(doc);
  asked(h);
  assert.equal(asks(h.pve.get('business')), was);
  h.edge.set(OWNER, belief({ instead: 'They want to stop thinking about dinner' }));
  assert.notEqual(asks(h.pve.get('business')), was);
  /* Out again, and the plan is what it was. */
  h.edge.set(OWNER, null);
  const { version: _v, updatedAt: _a, ...out } = h.pve.get('business'), { version: _w, updatedAt: _b, ...own } = before;
  assert.deepEqual([out, h.edge.now()], [own, null]);
});

test('the owner says what the business believes; an agent proposes it, and the owner decides', () => {
  const { h } = workspace();
  refused(() => h.edge.set('ana', belief()), /Only the owner says what the business believes/, 'forbidden');
  refused(() => h.edge.set(OWNER, belief({ instead: '' })), /^Say what you believe instead\.$/);
  const v = meet(h, 'proposal', 'business', { drafts: { ana: { change: { op: 'set', field: 'belief', value: belief() }, reason: 'It decides what to go for.' } }, p: 70 });
  assert.ok(v.decision.work.waiting, 'it waits for the owner');
  assert.equal(h.pve.get('business').belief, undefined);
  assert.match(h.approvals.list({ status: 'pending' })[0].summary, new RegExp(`Change what others don’t see in business: most people think “${MOST}”, and we believe “${OURS}” \\(scope\\)`));
  h.approvals.decide(OWNER, v.decision.work.waiting, 'approve');
  assert.deepEqual(h.pve.get('business').belief, belief());
  refused(() => workspace({ pve: false }).h.edge.set(OWNER, belief()), /There is no business PvE yet/, 'conflict');
});

/* ---------- finding out ---------- */

test('the owner finds out both, and only then it is an edge; what a plan or an agent says about that counts for nothing', () => {
  const { h, clock } = believing();
  assert.deepEqual([h.edge.now().left, h.edge.now().corner, h.edge.now().from], [['others', 'so'], '', 'plan']);
  refused(() => h.edge.found('ana', 'so', { is: 'yes', source: 'I am sure.' }), /Only the owner says how it turned out/, 'forbidden');
  refused(() => h.edge.found(OWNER, 'both', { is: 'yes', source: 'x' }), /others \(whether most people think that\) or so/);
  refused(() => h.edge.found(OWNER, 'so', { is: 'maybe' }), /yes, no or guess/);
  refused(() => h.edge.found(OWNER, 'others', { is: 'yes' }), /^Say whom you asked, and what they said\.$/);
  refused(() => h.edge.found(OWNER, 'so', { is: 'yes', source: ' ' }), /^Say what people did\. That they agree with you proves nothing\.$/);
  const status = () => h.status(OWNER).edge;
  assert.equal(status().next.length, 2);
  assert.match(status().next[0], /^Do most people think that\? Ask five people .* Then: harness edge others yes\|no --source "whom you asked, and what they said"$/);
  asked(h);
  assert.deepEqual([h.edge.now().left, h.edge.now().corner], [['so'], '']);
  const x = h.edge.found(OWNER, 'so', { is: 'yes', source: 'Eight of ten kept to the plan for a week, and nobody asked for another dish.' });
  assert.deepEqual([x.corner, x.left, x.so.by], ['edge', [], OWNER]);
  assert.deepEqual([status().corner, status().next, h.status('ana').edge.known], ['edge', undefined, 'Most people think that, and they are wrong: this is an edge.']);
  assert.deepEqual(events(h, 'edge.found').map(e => [e.data.which, e.data.is, e.data.corner]), [['so', 'yes', 'edge'], ['others', 'yes', undefined]]);
  assert.match(h.pve.markdown('business'), /- So far — Most people think that, and they are wrong: this is an edge\./);
  /* Nobody brings it in with a file: a plan holds words. */
  const other = workspace({ pve: false });
  other.h.pve.importMarkdown(OWNER, h.pve.markdown('business'), { id: 'business' });
  assert.deepEqual(other.h.edge.now().left, ['others', 'so']);
  /* Others come to see it: after a while the owner asks around again. */
  clock.advance(WEARS / DAY);
  assert.equal(h.edge.now().again, undefined);
  clock.advance(1);
  assert.equal(h.edge.now().again, true);
  assert.match(status().next[0], /harness edge others/);
  asked(h);
  assert.equal(h.edge.now().again, undefined);
  h.edge.found(OWNER, 'others', { is: 'no', source: 'Now every parent I ask says the same as I do.' });
  assert.equal(h.edge.now().corner, 'shared');
  /* Nobody knows it after all. */
  h.edge.found(OWNER, 'others', { is: 'guess' });
  h.edge.found(OWNER, 'so', { is: 'guess' });
  assert.deepEqual([h.edge.now().left, h.edge.now().corner], [['others', 'so'], '']);
});

test('what was found out stays with the words: the owner can leave it, come back to it, and never starts from it again', () => {
  const { h } = believing();
  h.edge.found(OWNER, 'so', { is: 'no', source: 'Nine of ten asked for more dishes.' });
  assert.equal(h.edge.now().corner, 'wrong');
  h.edge.set(OWNER, belief({ most: 'Cooking takes too long', instead: 'Shopping does' }));
  assert.deepEqual([h.edge.now().corner, h.edge.now().left.length, h.edge.had().map(x => x.instead)], ['', 2, [OURS]]);
  assert.match(context(h, LEVERAGE), new RegExp(`This turned out not to be so, so start from none of it again: “${OURS}”\\.`));
  h.edge.set(OWNER, { most: `${MOST}.`, instead: OURS });
  assert.equal(h.edge.now().corner, 'wrong');
  asked(h, 'no');
  assert.equal(h.edge.now().corner, 'nobody');
});

test('what people who see it too say is kept for its words, and never shows who is right', () => {
  const { h } = believing();
  h.edge.heard(OWNER, '“I thought it was just me.”');
  assert.deepEqual([h.edge.now().said.map(x => x.text), h.edge.now().corner, h.edge.now().so], [['I thought it was just me.'], '', null]);
  refused(() => h.edge.heard(OWNER, 'i thought it was JUST me'), /You wrote that down already/);
  refused(() => h.edge.heard(OWNER, ' '), /in their own words/);
  refused(() => h.edge.heard('ana', 'Lovely!'), /Only the owner/, 'forbidden');
  for (let i = 0; i < MAX_SAID; i++) h.edge.heard(OWNER, `Somebody else says it too ${i}`);
  assert.equal(h.edge.now().said.length, MAX_SAID);
  refused(() => h.edge.unheard(OWNER, 40), /Pick one from 1 to/);
  assert.equal(h.edge.unheard(OWNER, 0).said.length, MAX_SAID - 1);
  refused(() => workspace().h.edge.heard(OWNER, 'Me too'), /The plan doesn’t say yet what others don’t see\. What do most people think about this problem that you believe is wrong\?/, 'conflict');
});

/* ---------- in every idea ---------- */

test('every idea answers the question: what the plan says, something of its own, or that there is nothing', () => {
  refused(() => checkSheet(sheet({ belief: undefined })), /^Say in belief what most people think about this problem that isn’t so, .*Take \{ plan: true, test \} when it is what the plan says already, and null when you see nothing that others don’t\.$/);
  assert.equal(checkSheet(sheet({ belief: null })).belief, null);
  assert.ok(!('belief' in checkSheet(sheet({ belief: undefined }), [], { owner: true })), 'the owner can leave it open');
  assert.deepEqual(checkSheet(sheet({ belief: belief() })).belief, belief());
  refused(() => checkSheet(sheet({ belief: belief({ saw: '' }) })), /belief\.saw/);
  for (const same of ['plan', { plan: true }]) assert.deepEqual(checkSheet(sheet({ belief: same }), [], { plan: belief() }).belief, belief());
  const own = checkSheet(sheet({ belief: { plan: true, test: 'They walk past the shelf with new things.' } }), [], { plan: { most: MOST, instead: OURS } }).belief;
  assert.deepEqual(own, { most: MOST, instead: OURS, test: 'They walk past the shelf with new things.' }, 'its own test shows it in its own way');
  refused(() => checkSheet(sheet({ belief: { plan: true } })), /The plan doesn’t say yet what others don’t see, so write it out/);
  const lines = more => Object.fromEntries(sheetLines({ sheet: sheet(more) }, 'EUR'));
  assert.deepEqual([lines({ belief: belief() })['Most people think'], lines({ belief: belief() })['We believe'], lines()['What others don’t see']], [MOST, OURS, 'Nothing, so everybody can make this change']);
  assert.ok(!Object.keys(lines({ belief: undefined })).some(k => /people think|others/.test(k)), 'an idea from before this says nothing about it');
  assert.deepEqual(beliefLines({ ...belief(), others: { is: 'no', text: 'I asked five' }, so: { is: 'yes', text: 'They did it.' } }, { you: true, found: true }).slice(-2), [['Do most people think that', 'no, they see it too. I asked five.'], ['Are they wrong', 'yes. They did it.']]);
});

test('the first test of an idea shows who is right, by what was agreed before', () => {
  const { h, id } = trying({ plan: true, test: 'They finish the walk without looking for anything else.' });
  assert.match(context(h, LEVERAGE), new RegExp(`What others don’t see yet: most people think “${MOST}”, and this business believes “${OURS}”\\. Why: They save forty recipes and cook the same five\\. Nobody checked yet .* Start from it: when it is so, which change helps these people that nobody else makes, because they think otherwise\\?`));
  h.made.tried(OWNER, id, { before: 40, after: 20 });
  const x = h.edge.now();
  assert.deepEqual([x.so.is, x.so.made, x.from, x.left, x.test], ['yes', id, 'plan', ['others'], 'They finish the walk without looking for anything else.']);
  assert.match(x.so.text, /From 40 to 20: 50% less\. It holds/);
  assert.equal(asked(h).corner, 'edge');
  /* The owner's own new version of the idea keeps its test, and that counts once. */
  h.made.save(OWNER, LEVERAGE, version(h, LEVERAGE, { title: 'The same, with a map', sheet: h.made.get(id).sheet }));
  assert.deepEqual([h.edge.now().proof.length, h.edge.now().corner], [1, 'edge']);
  /* Say something else with it, and nobody has tested that. */
  h.made.save(OWNER, LEVERAGE, version(h, LEVERAGE, { title: 'For another reason', sheet: { ...h.made.get(id).sheet, belief: belief({ instead: 'They have no time' }) } }));
  assert.deepEqual([h.edge.now().instead, h.edge.now().proof, h.edge.now().corner], ['They have no time', [], '']);
  assert.equal(h.edge.of(belief()).corner, 'edge');
});

test('an idea that doesn’t hold says most people are right, and one that held isn’t undone by the next', () => {
  const lost = trying();
  lost.h.made.tried(OWNER, lost.id, { before: 40, after: 39 });
  assert.deepEqual([lost.h.edge.now().corner, lost.h.edge.now().so.is], ['wrong', 'no']);
  assert.match(context(lost.h, LEVERAGE), /start from none of it again/);
  const { h, clock, id } = trying();
  h.made.tried(OWNER, id, { before: 40, after: 20 });
  asked(h);
  clock.advance();
  const next = makes(h, 'offer');
  assert.equal(h.made.use(OWNER, next.id).status, 'in_use');
  h.made.back(OWNER, id, 'Find another change.');
  const again = h.made.use(OWNER, makes(h, LEVERAGE, { title: 'A second walk', sheet: sheet({ belief: { plan: true } }) }).id);
  clock.advance();
  h.made.tried(OWNER, again.id, { before: 40, after: 41 });
  assert.deepEqual([h.edge.now().proof.map(x => x.is), h.edge.now().corner], [['yes', 'no'], 'edge'], 'a change can fail for a reason of its own');
  assert.equal(h.made.passed(h.made.get(next.id)), '');
  clock.advance();
  assert.equal(h.edge.found(OWNER, 'so', { is: 'no', source: 'I looked again: they went back to their recipes.' }).corner, 'wrong');
  assert.equal(h.made.passed(h.made.get(next.id)), 'belief', 'only the owner takes it back');
});

test('an idea with something of its own: that is what the business stands for once the team builds on it', () => {
  const own = belief({ most: 'A longer list means a longer trip', instead: 'The order of the list decides' }), { h, id } = trying(own);
  assert.equal(h.edge.now().most, MOST);
  assert.equal(asked(h, 'yes', id).corner, '');
  assert.equal(h.edge.now().others, null, 'that was about the idea');
  h.made.tried(OWNER, id, { before: 40, after: 20 });
  assert.deepEqual([h.edge.now().most, h.edge.now().from, h.edge.now().corner], [own.most, id, 'edge']);
  assert.equal(h.pve.get('business').belief.most, MOST, 'the plan stays as the owner wrote it');
  refused(() => h.edge.found(OWNER, 'so', { is: 'yes', source: 'x', from: makes(h, 'offer').id }), /doesn’t say what others don’t see/, 'conflict');
  /* An idea that didn't hold is gone, and the plan's counts again. */
  const lost = trying(own);
  lost.h.made.tried(OWNER, lost.id, { before: 40, after: 41 });
  assert.deepEqual([lost.h.edge.now().most, lost.h.edge.now().from, lost.h.edge.now().corner], [MOST, 'plan', '']);
  assert.match(context(lost.h, LEVERAGE), new RegExp(`What others don’t see yet: most people think “${MOST}”.*start from none of it again: “The order of the list decides”`));
  /* One that is so, and that others see too, makes room for the plan's, for as long as that one can be an edge. */
  asked(h, 'no', id);
  assert.deepEqual([h.edge.now().from, h.edge.now().corner], ['plan', '']);
  h.edge.found(OWNER, 'so', { is: 'no', source: 'They picked another recipe every time.' });
  assert.deepEqual([h.edge.now().from, h.edge.now().corner], [id, 'shared']);
});

/* ---------- what follows from it ---------- */

test('what the team makes rests on it: a guess is no fact, an edge says whom to speak to and how, and no edge claims nothing', () => {
  const { h } = believing();
  h.workflow.use(OWNER, 'beachhead-first');
  for (const id of ['model']) if (!h.workflow.has(id)) h.workflow.plug(OWNER, id);
  assert.match(context(h, 'offer'), new RegExp(`What this business believes: most people think “${MOST}”, and this business believes “${OURS}”\\. Nobody checked yet .* so that what people do with it helps to show who is right, and let nobody read it as a fact yet\\.`));
  assert.match(context(h, 'beachhead'), new RegExp(`Look first at the people who feel already that “${OURS}”, while everybody around them thinks “${MOST}” \\(parents who gave up on every recipe app\\)\\. .*they tell others who feel the same\\.`));
  assert.match(context(h, 'model'), /What others can’t copy by looking at this business is what it sees and they don’t: .* So it is one of the things that have to be true\. It wears off once others see it too/);
  asked(h);
  h.edge.found(OWNER, 'so', { is: 'yes', source: 'Eight of ten kept to it.' });
  h.edge.heard(OWNER, 'I thought it was just me');
  const edge = context(h, 'offer');
  assert.match(edge, new RegExp(`This business has an edge: most people think “${MOST}”, and it turned out that “${OURS}”\\. Make this from it\\. Speak first to the people who felt that already and thought they were the only ones \\(parents who gave up on every recipe app\\)\\. Say what most people get wrong, so that they recognise themselves and come for that, and not for a feature\\.`));
  assert.match(edge, /What people who see it too say, in their own words: “I thought it was just me”\. Use their words, and make none up\./);
  assert.doesNotMatch(context(h, 'model'), /have to be true\. It wears off/);
  asked(h, 'no');
  assert.match(context(h, 'offer'), new RegExp(`Most people see it too that “${OURS}”, so don’t say that only this business does\\.`));
  assert.doesNotMatch(context(h, 'beachhead') + context(h, 'model'), /most people think|Look first at/);
  /* Without one no step says a word about it. */
  const plain = workspace().h;
  plain.workflow.use(OWNER, 'beachhead-first');
  for (const s of plain.workflow.get().steps.filter(x => x.type === 'make')) assert.doesNotMatch(context(plain, s.id), /most people think|others don’t see|edge/i, s.id);
  assert.doesNotMatch(plain.experiments.forMeeting().context, /who is right/);
});

test('when it turns out not to be so, the team makes again what it made on it, and that doesn’t repeat itself', () => {
  const { h } = believing({}, { workflow: 'new-business' });
  makes(h, 'customers');
  const offer = h.made.use(OWNER, makes(h, 'offer').id), page = makes(h, 'pages');
  assert.deepEqual(offer.sees, { most: MOST, instead: OURS });
  assert.equal(page.status, 'waiting');
  const own = h.made.save(OWNER, 'offer', version(h, 'offer', { title: 'My own offer' }));
  assert.equal(h.made.passed(own), '');
  h.made.back(OWNER, own.id, 'Let the team do it.');
  const next = h.made.use(OWNER, makes(h, 'offer').id);
  h.edge.found(OWNER, 'so', { is: 'no', source: 'Nine of ten asked for more dishes.' });
  assert.deepEqual([h.made.get(page.id).status, h.made.get(page.id).gone, h.made.passed(h.made.get(next.id))], ['replaced', 'belief', 'belief']);
  assert.deepEqual(h.made.state(h.workflow.step('offer')).why, 'belief');
  assert.match(context(h, 'offer'), new RegExp(`The last one is ${next.id}\\. It was made on something that turned out not to be so: “${OURS}”\\. Keep what helps people all the same, and change what doesn’t\\..*“${OURS}” turned out not to be so, so nothing rests on it\\.`));
  /* Who these people are was written down with it in mind too, so that comes first. */
  assert.equal(h.workflow.next().step, 'customers');
  assert.equal(makes(h, 'customers').sees, undefined);
  const made = h.made.use(OWNER, makes(h, 'offer', { title: 'Without it' }).id);
  assert.deepEqual([made.sees, h.made.passed(made), h.made.state(h.workflow.step('offer')).due], [undefined, '', false]);
  /* A meeting that started from it starts again, and one that doesn't rest on it goes on. */
  const open = (workflow, step) => {
    const b = believing({}, { workflow }).h, { id } = b.meeting.call(SYSTEM, 'make', step);
    b.edge.found(OWNER, 'so', { is: 'no', source: 'Nine of ten asked for more dishes.' });
    return b.meeting.get(id).state;
  };
  assert.deepEqual([open('new-business', 'customers'), open('zero', LEVERAGE)], ['void', 'draft']);
});

/* ---------- side by side, and with visitors ---------- */

test('ideas next to each other: one that holds is enough, and the others say what they showed', () => {
  const w = workspace();
  canLose(w.h, 0, 8);
  w.h.edge.set(OWNER, belief());
  w.h.workflow.use(OWNER, 'zero');
  const idea = (title, own) => version(w.h, LEVERAGE, { title, sheet: sheet({ belief: own }), stakes: small() });
  const v = meet(w.h, 'make', LEVERAGE, { drafts: { ana: idea('A walk', { plan: true }), ben: idea('A map', { plan: true }), cas: idea('A box', null) } }), t = w.h.tries.get(v.decision.work.id);
  const id = title => t.versions.find(x => x.draft.title === title).id;
  w.h.tries.fill(OWNER, t.id, { [id('A walk')]: { before: 40, after: 20 }, [id('A map')]: { before: 40, after: 40 } });
  assert.equal(w.h.edge.now().so, null, 'as long as they run, nothing is decided');
  w.h.tries.fill(OWNER, t.id, { [id('A box')]: { before: 40, after: 38 } }, { done: true });
  const x = w.h.edge.now();
  assert.deepEqual([x.so.is, x.proof.map(p => [p.title, p.is]).sort()], ['yes', [['A map', 'no'], ['A walk', 'yes']]]);
  /* None of them holds: then most people are right. */
  const lost = workspace();
  canLose(lost.h, 0, 8);
  lost.h.edge.set(OWNER, belief());
  lost.h.workflow.use(OWNER, 'zero');
  const l = meet(lost.h, 'make', LEVERAGE, { drafts: { ana: idea('A walk', { plan: true }) } }), s = lost.h.tries.get(l.decision.work.id);
  lost.h.tries.fill(OWNER, s.id, { A: { before: 40, after: 40 } }, { done: true });
  assert.equal(lost.h.edge.now().corner, 'wrong');
});

test('a test with visitors shows who is right when it is marked for that: a version that wins, or one that loses clearly', () => {
  const run = rates => {
    const { h, clock } = believing({}, { workflow: 'quick-tests' });
    assert.match(h.experiments.forMeeting().context, new RegExp(`Nobody knows yet who is right about this: most people think “${MOST}”, and this business believes “${OURS}”\\. .* Mark that one with belief: true\\.`));
    const exp = readyTest(h, 'ana', { belief: true });
    assert.deepEqual([exp.shows.versions, exp.shows.most], [['B'], MOST]);
    h.experiments.launch(OWNER, exp.id, { force: true });
    const last = feed(h, exp.id, rates, { clock });
    return { h, last, x: h.edge.now() };
  };
  const won = run({ A: { paid: 0.04 }, B: { paid: 0.07 } });
  assert.deepEqual([won.last.result.winner, won.x.so.is, won.x.so.test], ['B', 'yes', 'exp-1']);
  assert.equal(won.h.experiments.forMeeting().context.includes('Nobody knows yet who is right'), false);
  const lost = run({ A: { paid: 0.07 }, B: { paid: 0.04 } });
  assert.deepEqual([lost.last.result.winner, lost.x.corner], [null, 'wrong']);
  const same = run({ A: { paid: 0.05 }, B: { paid: 0.05 } });
  assert.deepEqual([same.last.result.winner, same.x.so], [null, null], 'no difference shows nothing');
  const { h } = workspace();
  refused(() => h.experiments.check(testSpec({ belief: true }), { owner: true }), /Nobody said yet what others don’t see about this problem/);
  assert.ok(!('sees' in h.experiments.check(testSpec(), { owner: true })));
  assert.match(ASK, /\?$/);
  assert.deepEqual(Object.keys(CHECKS), ['others', 'so']);
});

test('what many people do in a test with visitors counts for more than what was tried by hand', () => {
  /* The owner tries it once and it holds; whether it also holds for more people is what the next test is for. */
  const held = () => {
    const { h, clock, id } = trying();
    h.made.tried(OWNER, id, { before: 40, after: 20 });
    asked(h);
    clock.advance();
    const [offer] = ['offer', 'content'].map(step => h.made.use(OWNER, makes(h, step).id));
    return { h, clock, offer };
  };
  const visitors = ({ h, clock }, rates) => {
    const exp = readyTest(h, 'ana', { belief: true });
    h.experiments.launch(OWNER, exp.id, { force: true });
    feed(h, exp.id, rates, { clock });
    return h.edge.now();
  };
  const one = held(), { h, offer } = one, stand = () => h.edge.standing(h.edge.now(), 'plan');
  assert.deepEqual([h.edge.now().corner, byHand(h.edge.now()), !!h.edge.toTest()], ['edge', true, true]);
  assert.equal(stand().luck, BY_HAND);
  assert.match(h.experiments.forMeeting().context, new RegExp(`This held when it was tried by hand, and nobody knows yet whether it holds for more people: most people think “${MOST}”`));
  assert.match(context(h, 'offer'), new RegExp(`it turned out that “${OURS}”, so far in what was tried by hand\\. Make this from it\\.`));
  /* With visitors it goes the other way: then most people were right, and what was made on it the team makes again. */
  const no = visitors(one, { A: { paid: 0.07 }, B: { paid: 0.04 } });
  assert.deepEqual([no.corner, no.so.test, no.proof.map(x => x.is), h.edge.toTest()], ['wrong', 'exp-1', ['yes', 'no'], null]);
  assert.equal(h.made.passed(offer), 'belief');
  /* It holds there too: then no test has to show it again. */
  const two = held(), yes = visitors(two, { A: { paid: 0.04 }, B: { paid: 0.07 } });
  assert.deepEqual([yes.corner, yes.so.test, byHand(yes), two.h.edge.toTest(), two.h.edge.standing(yes, 'plan').luck], ['edge', 'exp-1', false, null, '']);
  assert.doesNotMatch(context(two.h, 'offer'), /tried by hand/);
  /* The owner has the last word, and a test after that counts again. */
  one.clock.advance();
  assert.equal(h.edge.found(OWNER, 'so', { is: 'yes', source: 'I sat next to ten of them, and they chose the shorter list every time.' }).corner, 'edge');
  assert.deepEqual([byHand(h.edge.now()), stand().luck, h.edge.toTest().instead], [false, '', OURS]);
  assert.match(h.experiments.forMeeting().context, /The owner saw that this is so, and no test with visitors showed it yet: most people think/);
  /* One that others see too needs no test: whoever is right, everybody can do it. */
  asked(h, 'no');
  assert.deepEqual([h.edge.toTest(), h.experiments.forMeeting().context.includes('Mark that one with belief')], [null, false]);
});
