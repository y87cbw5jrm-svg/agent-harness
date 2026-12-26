/* Taking a business apart: what may be said about it, how anyone knows, the sums, and what the team does with it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { SYSTEM } from '../src/util.js';
import { LIBRARY, SETS } from '../src/workflow.js';
import { BLOCKS, MODEL_PARTS } from '../src/model.js';
import { AIM, ANY, APART, HOLDS, KINDS, LOOK, MAX_APART, MAX_BEARS, MAX_FACTS, REBUILD, USE, apartLines, apartText, checkApart, checkFacts, checkSubject, factText, hostOf, lessons, methodText, pageAt, pagesOf, partsOf, partsThat, readLookup, sameSubject, shareOf, siteOf, subjectName, subjectText } from '../src/apart.js';
import { DAY, BOXES, FACTS, PAGES, apart, makes, meet, model, version, workspace } from './helpers.js';

const refused = (fn, text, code = 'invalid') => assert.throws(fn, e => { assert.match(e.message, text); assert.equal(e.code, code); return true; });
/** What an agent says about it, checked. */
const check = (more, facts = FACTS) => checkApart(apart({ facts, ...more }), { of: BOXES });
const part = (id, more) => apart().about.map(x => (x.part === id ? { ...x, ...more } : x));

/** A business whose team takes one apart first. */
function taking(of = BOXES, agents) {
  const { h, clock } = workspace(agents ? { agents } : {});
  h.workflow.plug(OWNER, APART, { at: 1, of });
  return { h, clock };
}
/** The team takes it apart, and the owner says yes. */
const taken = (h, more = {}) => h.made.use(OWNER, makes(h, APART, more).id);

test('the step is an extra one, and a business without it goes on as it was', () => {
  const s = LIBRARY.find(x => x.id === APART);
  assert.deepEqual(s.parts, MODEL_PARTS);
  assert.deepEqual([s.type, s.ask, s.seen, s.repeat, s.apart], ['make', true, false, 'once', true]);
  assert.deepEqual(SETS.filter(x => x.steps.includes(APART)).map(x => x.id), ['take-apart']);
  assert.equal(SETS[0].id, 'test-and-learn');
  const { h } = workspace();
  h.workflow.use(OWNER, 'model-first');
  h.workflow.plug(OWNER, APART);
  assert.deepEqual(h.workflow.get().steps.map(x => x.id), ['customers', APART, 'model', 'offer', 'pages', 'test', 'pitstop', 'growth']);
  const without = workspace().h;
  without.workflow.use(OWNER, 'new-business');
  makes(without, 'customers');
  const offer = without.made.get(makes(without, 'offer').id);
  assert.ok(!('apart' in offer) && !('of' in without.workflow.step('offer')));
  assert.deepEqual(without.made.apart(), []);
  assert.doesNotMatch(without.made.forMeeting('offer').context, /apart/);
});

test('what to take apart: a business by its name, an idea or a model in words, or the business itself', () => {
  assert.deepEqual(checkSubject({ text: ' Boxful ', site: 'https://www.boxful.example/?ref=1', more: 'How do they keep people?' }), { kind: 'business', text: 'Boxful', site: 'boxful.example', more: 'How do they keep people?', look: true });
  assert.deepEqual(checkSubject({ kind: 'idea', text: 'A shop without a till.' }), { kind: 'idea', text: 'A shop without a till.', site: '', more: '', look: false }, 'words about an idea go to no search engine unless somebody says so');
  assert.equal(checkSubject({ kind: 'model', text: 'A subscription', look: true }).look, true);
  assert.equal(checkSubject({ kind: 'business', text: 'Boxful', look: false }).look, false);
  assert.deepEqual(checkSubject({ kind: 'ours', text: 'left out', look: true }), { kind: 'ours', text: '', site: '', more: '', look: false });
  assert.equal(checkSubject({ kind: 'idea', text: 'x', site: 'not a site' }).site, '', 'an idea has no website');
  refused(() => checkSubject({}), /Say which business it is\./);
  refused(() => checkSubject({ kind: 'idea' }), /Say what the idea is\./);
  refused(() => checkSubject({ kind: 'shop', text: 'x' }), /kind is one of: business, idea, model, ours\./);
  refused(() => checkSubject({ text: 'Boxful', site: 'the shop' }), /“the shop” isn’t the address of a website, like example\.com\. You can leave it empty\./);
  refused(() => checkSubject('Boxful'), /Say what to take apart/);
  assert.deepEqual(['boxful.example/nl/', 'http://BOXFUL.example', 'someone@boxful.example', 'localhost', 'a b.example', ''].map(siteOf), ['boxful.example/nl', 'boxful.example', '', '', '', '']);
  assert.ok(sameSubject(BOXES, { ...BOXES, text: 'boxful', more: 'something else' }));
  assert.ok(!sameSubject(BOXES, { ...BOXES, site: 'boxful.other' }) && !sameSubject(BOXES, null) && !sameSubject(null, null));
  assert.equal(subjectName(BOXES), 'Boxful');
  assert.equal(subjectName(checkSubject({ kind: 'idea', text: 'A shop without a till. People pay at home.' })), 'the idea “A shop without a till”');
  assert.match(subjectName(checkSubject({ kind: 'model', text: 'A subscription for things that people need every week and that they never want to think about again' })), /^the business model “A subscription for things [^]*…”$/);
  assert.deepEqual([subjectName({ kind: 'ours' }), subjectName({ kind: 'ours' }, { you: true }), subjectName(null)], ['this business', 'your business', ANY[0].toLowerCase() + ANY.slice(1)]);
  assert.equal(subjectText({ ...BOXES, more: 'How do they keep people?' }), 'An existing business: Boxful (boxful.example). The owner says about it: How do they keep people?');
  assert.equal(subjectText(checkSubject({ kind: 'idea', text: 'A shop without a till.' })), 'A business idea: A shop without a till.');
  assert.match(subjectText(null), /^What people use most now instead of this business: say which/);
});

test('only what has a page counts as found, and an address that was made up is no page', () => {
  const found = readLookup({ which: 'Boxful sends dinners', facts: [
    ...FACTS, { about: 'costs', text: 'It lost four million last year.', url: 'https://made-up.example/numbers' }, { about: 'people', text: 'Mostly couples.' },
    { about: 'income', text: 'a box with three dinners for two costs €48 a week', url: 'https://boxful.example/prices' }, { text: '' }, null, 'words',
  ] }, PAGES);
  assert.equal(found.which, 'Boxful sends dinners');
  assert.deepEqual(found.facts.map(f => [f.n, f.about, f.title, f.url]), [
    [1, 'income', 'Prices | Boxful', 'https://www.boxful.example/prices'], [2, 'partners', 'How your box gets to you', 'https://boxful.example/delivery'], [3, 'costs', 'Boxful spends a third on ads', 'https://news.example/2026/boxful'],
  ], 'the page as the search found it, without what follows who reads it');
  assert.deepEqual(found.hints, ['It lost four million last year.', 'Mostly couples.']);
  assert.equal(readLookup({ facts: Array.from({ length: 30 }, (_, i) => ({ text: `Fact ${i}`, url: PAGES[1].url })) }, PAGES).facts.length, MAX_FACTS);
  assert.deepEqual(readLookup(null, null), { which: '', facts: [], hints: [] });
  assert.deepEqual(['https://a.example/x?utm_source=1&id=2#top', 'ftp://a.example', 'https://me:secret@a.example', 'javascript:alert(1)', 'https://localhost/x', 'a.example'].map(pageAt), ['https://a.example/x?id=2', '', '', '', '', '']);
  assert.equal(hostOf('https://www.a.example/x'), 'a.example');
  /* An agent that looked for itself says where. */
  assert.deepEqual(checkFacts([{ about: 'What they pay for, and how', text: 'A box costs €48.', url: 'https://boxful.example/prices', title: '' }]), [{ n: 1, about: 'income', text: 'A box costs €48.', url: 'https://boxful.example/prices', title: 'boxful.example' }]);
  refused(() => checkFacts([{ text: 'A box costs €48.' }]), /Give the page where you read “A box costs €48\.”, in url, with https:\/\/ before it\. What has no page is a guess, and no fact\./);
  refused(() => checkFacts([{ url: 'https://boxful.example' }]), /Say what each fact is/);
  assert.equal(factText(found.facts[0]), '[1] (what they pay for, and how) A box with three dinners for two costs €48 a week. (boxful.example)');
});

test('an agent says all of it: the change, what holds it up, the sums, and what to do with it', () => {
  const a = check();
  assert.deepEqual(a.about.map(x => x.part), BLOCKS.map(b => b.id));
  assert.deepEqual(a.about.filter(x => x.known === 'found').map(x => [x.part, x.facts]), [['income', [1]], ['partners', [2]], ['costs', [3]]]);
  assert.ok(a.about.filter(x => !x.facts).every(x => x.known === 'guess'));
  assert.deepEqual(a.income, [{ what: 'The box', amount: 48, every: 'week', source: 'boxful.example', fact: 1 }]);
  assert.deepEqual(a.each[1], { what: 'Ads', amount: 33, every: 'share', source: 'news.example', fact: 3 });
  assert.equal(a.each[0].amount, null, 'what nobody knows stays open');
  assert.equal(a.saves.known, 'guess');
  for (const [more, says] of [
    [{ core: '' }, /core says in one sentence what it comes down to/],
    [{ after: '' }, /Say what it changes for people/], [{ after: 'deciding every evening' }, /Say what it changes for people/],
    [{ saves: undefined }, /saves says what people get back from it/], [{ saves: { what: 'minutes', use: 'Read', amount: 20, every: 'week' } }, /source|where/i],
    [{ shape: 'pyramid' }, /shape says how it earns\. It is one of: direct,/], [{ income: [] }, /income says what one household pays/],
    [{ each: [], fixed: [] }, /Every business costs something/],
    [{ each: [{ what: 'Food', amount: 20, every: 'week' }] }, /Say where the amount of “Food” comes from/],
    [{ each: [{ what: 'Food', amount: 20, every: 'week', source: 'a rough guess' }] }, /The amount of “Food” is a guess, and the harness does no sums with those\. Leave it null/],
    [{ each: [{ what: 'Food', amount: 20, every: 'week', source: '[7]' }] }, /The amount of “Food” is a guess/],
    [{ about: part('value', { holds: '' }) }, /Take out “What they get back” and say what happens: holds is falls, worse, same\./],
    [{ about: part('value', { without: '' }) }, /Say what would happen without “What they get back”/],
    [{ about: apart().about.map(x => ({ ...x, holds: 'worse' })) }, /Something holds it up/],
    [{ about: apart().about.map((x, i) => ({ ...x, holds: i <= MAX_BEARS ? 'falls' : 'same' })) }, /falls over without 6 of its nine parts\. Then nobody sees which ones matter\./],
    [{ must: [] }, /must says what it rests on/], [{ must: [{ text: 'People stay' }] }, /Say how the owner can find out whether “People stay” is true/],
    [{ must: Array.from({ length: 5 }, (_, i) => ({ text: `Thing ${i}`, find: 'Ask' })) }, /At most 4 things it rests on/],
    [{ use: [{ what: 'keep', text: 'The list' }] }, /use says what somebody can do with it: at least one piece to keep, and one to change or to leave out/],
    [{ use: [{ what: 'copy', text: 'Their name' }] }, /one of: keep, change, leave\./],
    [{ facts: [{ text: 'A box costs €48.' }] }, /Give the page where you read/],
  ]) refused(() => check(more), says);
  refused(() => checkApart(null, { of: BOXES }), /What was taken apart comes with apart/);
  refused(() => checkApart(apart()), /Say what to take apart/);
  assert.equal(checkApart(apart({ of: { text: 'The shop around the corner' }, facts: FACTS })).of.text, 'The shop around the corner', 'without a choice of the owner’s, the agent says which');
});

test('nobody can call a guess something else', () => {
  assert.equal(check({ about: part('people', { known: 'found' }) }).about[0].known, 'guess', 'found has a page');
  assert.equal(check({ about: part('people', { facts: [9, 'x'] }) }).about[0].known, 'guess', 'and the page is one that is there');
  assert.equal(check({ about: part('people', { known: 'said' }) }).about[0].known, 'guess', 'the owner said nothing about it');
  assert.equal(checkApart(apart({ facts: FACTS, about: part('people', { known: 'said' }) }), { of: { ...BOXES, more: 'Two people I know use it.' } }).about[0].known, 'said');
  assert.equal(check({ about: part('people', { known: 'seen', source: 'their numbers' }) }).about[0].known, 'guess', 'nobody sees somebody else’s numbers');
  const own = checkApart(apart({ facts: [], income: [{ what: 'The plan', amount: 6, every: 'month', source: 'the plan' }], each: [], about: part('people', { known: 'seen', source: 'the payments of November' }) }), { of: { kind: 'ours' } });
  assert.deepEqual([own.about[0].known, own.about[0].source], ['seen', 'the payments of November']);
  /* An amount that somebody remembers is a guess too, until it has a page. In the business itself the plan counts. */
  const remembered = { each: [{ what: 'Food', amount: 20, every: 'week', source: 'their yearly report' }] };
  assert.equal(check(remembered).each[0].guess, true);
  assert.match(apartLines({ apart: check(remembered) }).find(([what]) => what === 'What one household costs')[1], /^Food: €20 a week \(a guess, based on: their yearly report\)$/);
  assert.ok(!('guess' in own.income[0]) && !('guess' in check().income[0]));
  assert.equal(checkApart({ ...check(remembered) }, { owner: true }).each[0].guess, true, 'also after the owner looked at it');
  assert.ok(!('guess' in checkApart({ ...check(remembered), each: [{ what: 'Food', amount: 20, every: 'week', source: 'I asked them' }] }, { owner: true }).each[0]));
  assert.equal(checkApart(check(), { owner: true }).income[0].fact, 1, 'and a page stays a page');
  /* What the harness looked up is all there is: an agent can't add a page to it. */
  const looked = checkApart(apart({ facts: [{ text: 'It is the biggest', url: 'https://made-up.example' }], each: [], about: part('people', { facts: [1, 4] }) }), { of: BOXES, facts: [{ n: 1, about: '', text: 'x', url: PAGES[0].url, title: 'Prices' }] });
  assert.deepEqual([looked.facts.length, looked.about[0].facts], [1, [1]]);
  assert.equal(checkApart(apart({ facts: FACTS, income: [{ what: 'The box', amount: null }], each: [] }), { of: BOXES, facts: [] }).about.every(x => x.known === 'guess'), true, 'when nothing was found, everything is a guess');
  /* The agent can be somebody else's. A source without an end is only read as far as a source goes, or this would take minutes. */
  const at = Date.now(), endless = `${'!'.repeat(1e6)}1x`;
  check({ income: [{ what: 'The box', amount: null, source: endless }], saves: { ...apart().saves, source: endless } });
  assert.ok(Date.now() - at < 5000);
});

test('the owner may leave anything open', () => {
  const a = checkApart({ of: { text: 'Boxful' } }, { owner: true });
  assert.deepEqual([a.core, a.before, a.saves, a.shape, a.per, a.income, a.must, a.use, a.facts], ['', '', undefined, '', 'customer', [], [], [], []]);
  assert.ok(a.about.length === 9 && a.about.every(x => x.holds === '' && x.known === 'guess'));
  refused(() => checkApart({ of: BOXES, before: 'Only this' }, { owner: true }), /Say what it changes for people/);
  assert.equal(checkApart({ of: BOXES, each: [{ what: 'Food', amount: 20 }] }, { owner: true }).each[0].amount, 20, 'and knows an amount without a source');
  assert.deepEqual(apartLines({ apart: a }).map(([what]) => what), ['Taken apart', 'What does the work already']);
  assert.equal(apartText({ apart: a }), '');
});

test('in words: what it comes down to, the sums, what holds it up and what to do with it', () => {
  const m = { apart: check(), parts: MODEL_PARTS.map(name => ({ name, text: `${name}.` })) };
  assert.deepEqual(apartLines(m), [
    ['Taken apart', 'Boxful (boxful.example)'],
    ['What it comes down to', 'Somebody else decides what is for dinner, and it is there'],
    ['The change', 'Deciding every evening → Dinner is at the door'],
    ['Opportunity cost saved', '90 minutes of deciding and shopping a week. The best other use: an evening walk. Nobody knows yet what it is worth to them. A guess, based on: one week that a reader wrote down'],
    ['What does the work already', 'Spare capacity'],
    ['How it earns', 'People pay for what they get'],
    ['What one household pays', 'The box: €48 a week (boxful.example)'],
    ['What one household costs', 'Food and packing: nobody knows how much yet; Ads: 33% of what they pay (news.example)'],
    ['What is left of that', 'Nobody can tell yet, because this isn’t known: food and packing'],
    ['What it costs anyway', 'The kitchen where they pack: nobody knows how much yet'],
    ['When it pays for itself', 'Nobody can tell yet, because this isn’t known: food and packing and the kitchen where they pack'],
    ['It falls over without it', 'What they get back, what they pay and the work itself'],
    ['It gets worse without it', 'The people it is for, the way it reaches them, what it runs on and the others who do a part'],
    ['Nobody would miss it', 'The contact afterwards and what it spends its money on'],
    ['It rests on, 1', 'People stay long enough to earn back what the ads cost. To find out: Ask five people who stopped when they did, and why.'],
    ['Keep', 'Decide for people, and let them change it'],
    ['Change', 'Send a list for the shop they go to anyway, and no food'],
    ['Leave out', 'The box, and the ads that pay for it'],
  ]);
  assert.equal(apartText(m), 'What it comes down to: Somebody else decides what is for dinner, and it is there. It falls over without what they get back, what they pay and the work itself. Nobody would miss the contact afterwards and what it spends its money on.');
});

test('how to do it fits in one read, and says that a name and a text stay theirs', () => {
  const text = methodText();
  assert.ok(text.length < 5000, `${text.length}`);
  assert.ok(text.startsWith(AIM));
  for (const b of BLOCKS) assert.ok(text.includes(LOOK[b.id]), b.id);
  for (const x of [...Object.values(HOLDS), ...Object.values(USE)]) assert.ok(text.includes(x.name) && text.includes(x.what));
  for (const x of REBUILD) assert.ok(text.includes(x));
  assert.match(text, /its name, its texts and its pictures stay theirs, so never copy those\. Write about the business, and never about private people\.$/);
  assert.ok(Object.values(KINDS).every(k => k.name && k.what));
});

test('the team takes it apart in a meeting, and the owner says yes', () => {
  const { h } = taking();
  assert.equal(h.workflow.next(OWNER).text, '“Take a business apart”: the team takes Boxful apart.');
  assert.match(h.workflow.next().text, /read take_apart, and then draft your version \(make_draft, step "apart"\)\.$/);
  assert.equal(h.workflow.view('ana').steps[0].takesApart, 'Boxful');
  const q = h.made.forMeeting(APART);
  assert.equal(q.question, 'What holds Boxful up, and what can this business learn from it?');
  assert.match(q.context, /What to take apart: An existing business: Boxful \(boxful\.example\)\./);
  const m = makes(h, APART);
  assert.equal(m.status, 'waiting');
  const asked = h.approvals.get(m.approval);
  assert.match(asked.reasons[0], /^What it comes down to: Somebody else decides what is for dinner, and it is there\. It falls over without /);
  assert.match(h.meeting.view(OWNER, h.meeting.madeIt('made', m.id).id).drafts[0].text, /^The apart: What it comes down to: /);
  const used = h.made.use(OWNER, m.id);
  assert.equal(used.status, 'in_use');
  assert.equal(h.workflow.queue()[0].due, false);
  assert.ok(!('goesWith' in used), 'it goes with no business model');
  const text = h.made.text(m.id, { you: true });
  assert.match(text, /Who else does part of it\n[^\n]+\n\(Found on boxful\.example\)\nIt gets worse without it\. It would have to drive itself\.\n/);
  assert.match(text, /What was found\n\[1\] A box with three dinners for two costs €48 a week\. boxful\.example: https:\/\/boxful\.example\/prices/);
  assert.deepEqual(partsOf(used).map(x => x.name), MODEL_PARTS);
  assert.deepEqual(pagesOf(used.apart).map(p => [p.name, p.on]), [['boxful.example/prices', ''], ['boxful.example/delivery', ''], ['news.example/2026/boxful', '']], 'without a title a page goes by its address, so that no two have the same name');
  assert.deepEqual(partsThat(used.apart, 'same'), ['the contact afterwards', 'what it spends its money on']);
  assert.equal(shareOf(used.apart), null, 'nobody knows what it is worth to them');
});

test('every later step learns from it, and copies nothing', () => {
  const { h } = taking();
  taken(h);
  h.workflow.plug(OWNER, 'offer');
  const { context } = h.made.forMeeting('offer');
  assert.match(context, /The team took Boxful apart \(made-1\)\. What it comes down to: Somebody else decides what is for dinner, and it is there\./);
  assert.match(context, /Keep: Decide for people, and let them change it\. Change: Send a list for the shop they go to anyway, and no food\. Leave out: The box, and the ads that pay for it\./);
  assert.match(context, /copy no name, text or picture of it\. The plan leads\./);
  assert.equal(lessons(h.made.apart()[0].apart).split('. ').length, 3);
  h.workflow.plug(OWNER, 'pitstop');
  assert.doesNotMatch(h.made.forMeeting('pitstop').context, /copy no name/);
});

test('another subject is due at once, and the team learns from several at the same time', () => {
  const { h } = taking();
  taken(h);
  assert.equal(h.workflow.queue()[0].due, false);
  h.workflow.set(OWNER, APART, { of: { ...BOXES, more: 'And how do they start?' } });
  assert.equal(h.workflow.queue()[0].due, false, 'it is about the same business still');
  h.workflow.set(OWNER, APART, { of: { kind: 'idea', text: 'A shop without a till' } });
  assert.deepEqual([h.workflow.queue()[0].due, h.workflow.queue()[0].why], [true, 'subject']);
  assert.match(h.workflow.next().text, /It is about the idea “A shop without a till” now, and made-1 isn’t\.$/);
  assert.match(h.made.forMeeting(APART).context, /What was taken apart before this, Boxful \(made-1\), is something else: this one starts from nothing\./);
  const second = taken(h, { apart: apart({ facts: [], income: [{ what: 'What is in the bag', amount: null }], each: [] , fixed: [{ what: 'The shop', amount: null }] }) });
  assert.deepEqual(h.made.apart().map(m => subjectName(m.apart.of)), ['Boxful', 'the idea “A shop without a till”']);
  /* Back to the first one: that is done already. */
  h.workflow.set(OWNER, APART, { of: BOXES });
  assert.equal(h.workflow.queue()[0].due, false);
  /* At most three at a time: the oldest makes room. */
  for (const text of ['A third', 'A fourth']) { h.workflow.set(OWNER, APART, { of: { text } }); taken(h, { apart: apart({ facts: FACTS }) }); }
  assert.equal(h.made.apart().length, MAX_APART);
  assert.deepEqual(h.made.apart().map(m => m.apart.of.text), ['A shop without a till', 'A third', 'A fourth']);
  assert.equal(h.made.get('made-1').status, 'replaced');
  /* The same one again takes the place of the one before it. */
  h.made.back(OWNER, h.made.latest(APART).id, 'Look at how they keep people.');
  const again = taken(h, { title: 'Again', apart: apart({ facts: FACTS }) });
  assert.deepEqual(h.made.apart().map(m => m.id), [second.id, 'made-3', again.id]);
});

test('another subject ends the meeting on the old one, and what the owner knows about it doesn’t', () => {
  const { h } = taking();
  const first = h.meeting.call(SYSTEM, 'make', APART);
  h.workflow.set(OWNER, APART, { of: { ...BOXES, more: 'My sister works there.' } });
  assert.equal(h.meeting.get(first.id).state, 'draft');
  h.workflow.set(OWNER, APART, { note: 'Look at the money first.' });
  assert.equal(h.meeting.get(first.id).state, 'draft');
  assert.equal(h.workflow.step(APART).of.more, 'My sister works there.', 'a note leaves the subject as it is');
  h.workflow.set(OWNER, APART, { of: { text: 'Somebody else' } });
  assert.equal(h.meeting.get(first.id).state, 'void');
  assert.match(h.meeting.get(first.id).note, /The owner wants something else taken apart/);
  refused(() => h.workflow.set(OWNER, 'test', { of: BOXES }), /“Test with real people” takes nothing apart: that is the step “Take a business apart”\./, 'conflict');
  refused(() => h.workflow.set(OWNER, APART, { of: { text: '' } }), /Say which business it is/);
  h.workflow.set(OWNER, APART, { of: null });
  assert.equal(h.workflow.step(APART).of, undefined);
  assert.equal(h.made.forMeeting(APART).question, 'What do people use most now instead of this business, and what can this business learn from that?');
});

test('which business it is stays with the owner: in a proposal, with another workflow, and out of what is shared', () => {
  const { h } = taking();
  assert.deepEqual(h.workflow.share(APART), { format: 'agent-harness/step@1', step: APART });
  assert.ok(!JSON.stringify(h.workflow.share()).includes('Boxful'));
  h.workflow.use(OWNER, 'take-apart');
  assert.equal(h.workflow.step(APART).of.text, 'Boxful');
  h.workflow.unplug(OWNER, APART);
  h.workflow.undo(OWNER);
  assert.equal(h.workflow.step(APART).of.text, 'Boxful');
  /* Somebody else's step brings no subject along. */
  const other = workspace().h;
  other.workflow.plug(OWNER, JSON.stringify({ format: 'agent-harness/step@1', step: APART, of: BOXES }));
  assert.equal(other.workflow.step(APART).of, undefined);
  /* Claude may propose it with the plan, and says it once. */
  const fresh = workspace().h;
  fresh.workflow.propose([{ step: APART, of: { text: 'Boxful' } }, 'offer', 'test', 'growth']);
  assert.deepEqual(fresh.workflow.step(APART).of, { kind: 'business', text: 'Boxful', site: '', more: '', look: true });
  fresh.workflow.propose([APART, 'pages', 'test', 'growth']);
  assert.equal(fresh.workflow.step(APART).of.text, 'Boxful');
});

test('what was looked up is there once, for every draft, and for four weeks', () => {
  const { h, clock } = taking();
  assert.deepEqual(h.made.toLookUp(APART), BOXES);
  const kept = h.made.keepLookUp(BOXES, readLookup({ which: 'Boxful', facts: FACTS }, PAGES));
  assert.equal(h.made.toLookUp(APART), null);
  assert.equal(h.made.lookedUp(BOXES).id, kept.id);
  assert.equal(h.made.lookedUp({ ...BOXES, text: 'Somebody else' }), null);
  /* A draft says where the facts are, and what the team made has them. */
  const bare = apart({ facts: [{ text: 'It is the biggest', url: 'https://made-up.example' }] });
  const round = h.meeting.submit('ana', 'make', APART, version(h, APART, { apart: bare }));
  const draft = h.meeting.entry(round.id, 'ana').draft, sealed = h.store.get('draft', draft) || h.meeting.view('ana', round.id);
  assert.doesNotMatch(JSON.stringify(sealed), /made-up\.example/);
  const m = h.made.get(meet(h, 'make', APART, { p: 70 }).decision.work.id);
  assert.deepEqual(m.apart.facts.map(f => f.title), ['Prices | Boxful', 'How your box gets to you', 'Boxful spends a third on ads']);
  assert.ok(!('look' in m.apart));
  assert.equal(m.apart.income[0].source, 'Prices | Boxful');
  clock.advance(27);
  assert.ok(h.made.lookedUp(BOXES));
  clock.advance(1);
  assert.equal(h.made.lookedUp(BOXES), null, 'and then it is looked up again');
  assert.ok(DAY);
  /* Nothing is looked up when the owner doesn't want it, or for the business itself. */
  h.workflow.set(OWNER, APART, { of: { ...BOXES, look: false } });
  assert.equal(h.made.toLookUp(APART), null);
  h.workflow.set(OWNER, APART, { of: { kind: 'ours' } });
  assert.equal(h.made.toLookUp(APART), null);
});

test('this business itself is taken apart with its own numbers', () => {
  const { h } = taking({ kind: 'ours' });
  assert.equal(h.workflow.next(OWNER).text, '“Take a business apart”: the team takes your business apart.');
  const q = h.made.forMeeting(APART);
  assert.match(q.question, /^What holds this business up, and what can it do without\?$/);
  assert.match(q.facts, /The facts\. The business: /);
});

test('the owner can take one apart alone, before there is a plan, and choose another draft than the team', () => {
  const { h } = workspace({ pve: false, sources: false, agents: [] });
  const m = h.made.save(OWNER, APART, { ...version(h, APART), serves: [], apart: apart({ of: BOXES, facts: FACTS }), chosen: true });
  assert.deepEqual([m.status, m.by, m.pveVersion], ['in_use', OWNER, null]);
  assert.equal(h.made.apart()[0].apart.of.text, 'Boxful');
  /* What the owner changes about it stays about the same business, with the same pages. */
  const better = h.made.save(OWNER, APART, { title: 'Better', parts: m.parts, apart: { ...m.apart, core: 'It decides for you.' } });
  assert.deepEqual([better.apart.core, better.apart.facts.length, better.apart.income[0].source, h.made.apart().length], ['It decides for you.', 3, 'boxful.example', 1]);
  const { h: team } = taking();
  meet(team, 'make', APART, { drafts: { ana: version(team, APART), ben: version(team, APART, { title: 'Seen by Ben', apart: apart({ facts: FACTS, core: 'It is a shop that thinks ahead' }) }) }, p: 70 });
  const [other] = team.made.others(APART);
  assert.equal(team.made.choose(OWNER, APART, other.id).apart.core, 'It is a shop that thinks ahead');
  assert.ok(model());
});
