/* The business model: nine parts that fit each other, sums that the harness does, and what has to be true for
   it to work, which stays a guess until the owner finds out. An extra step: whoever doesn't plug it in never
   notices it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OWNER, TEAM } from '../src/harness.js';
import { LIBRARY, SETS } from '../src/workflow.js';
import { low } from '../src/leverage.js';
import { MODEL, MODEL_GROUPS, MODEL_PARTS, BLOCKS, STARTS, SHAPES, WHAT_IFS, QUESTIONS, checkModel, firstGuess, leftText, methodText, modelLines, needText, standing, startFor, sumsOf, takes, withCount } from '../src/model.js';
import { workspace, meet, makes, version, model, BUSINESS_MD } from './helpers.js';

const refused = (fn, message, code) => assert.throws(fn, e => e.name === 'HarnessError' && message.test(e.message) && (!code || e.code === code), String(message));
const row = (what, amount, every = 'month', source = 'the plan') => ({ what, amount, every, source });
const sums = (more, currency = 'EUR') => { const m = checkModel(model({ income: [], each: [], fixed: [], ...more }), { owner: true }); return { ...sumsOf(m), leaves: leftText(m, currency), pays: needText(m) }; };
/** A business that has the step in its workflow. */
function planned(options) {
  const { h, clock } = workspace(options);
  h.workflow.use(OWNER, 'model-first');
  makes(h, 'customers');
  return { h, clock };
}
/** The same, with a model the owner said yes to. */
function modelled(more = {}, options) {
  const { h, clock } = planned(options);
  const m = makes(h, MODEL, more);
  return { h, clock, id: h.made.use(OWNER, m.id).id };
}

test('the step is an extra one: every step and every ready-made workflow that was there is as it was', () => {
  const s = LIBRARY.find(x => x.id === MODEL);
  assert.deepEqual(s.parts, MODEL_PARTS);
  assert.deepEqual([s.type, s.ask, s.seen, s.repeat, s.model], ['make', true, false, 'once', true]);
  /* Only the workflows that came with it or after it have it. */
  assert.deepEqual(SETS.filter(x => x.steps.includes(MODEL)).map(x => x.id), ['take-apart', 'model-first']);
  assert.equal(SETS[SETS.length - 1].id, 'model-first');
  assert.equal(SETS[0].id, 'test-and-learn');
  /* Plugged in, it goes after what is known about the customers and before the offer. */
  const { h } = workspace();
  h.workflow.use(OWNER, 'wishes-first');
  h.workflow.plug(OWNER, MODEL);
  assert.deepEqual(h.workflow.get().steps.map(x => x.id), ['customers', 'understand', MODEL, 'offer', 'pages', 'test', 'pitstop', 'growth']);
  /* A business without it has nothing of it in what it makes. */
  const without = workspace().h;
  without.workflow.use(OWNER, 'new-business');
  makes(without, 'customers');
  const offer = without.made.get(makes(without, 'offer').id);
  assert.ok(!('model' in offer) && !('goesWith' in offer) && !('learned' in offer));
  assert.equal(without.made.model(), null);
  assert.doesNotMatch(without.made.forMeeting('offer').context, /business model/);
});

test('the method is whole, and short enough to read before every draft', () => {
  assert.equal(BLOCKS.length, 9);
  assert.deepEqual([...new Set(BLOCKS.map(b => b.group))].sort(), Object.keys(MODEL_GROUPS).sort());
  const text = methodText();
  for (const b of BLOCKS) assert.ok(text.includes(`${b.id}, ${low(b.name)}: ${b.ask}`), b.id);
  for (const all of [STARTS, SHAPES]) for (const [id, x] of Object.entries(all)) assert.ok(text.includes(`${id}, ${low(x.name)}: ${x.what}`), id);
  for (const x of [...WHAT_IFS, ...QUESTIONS]) assert.ok(text.includes(x), x);
  assert.ok(text.length < 5000, String(text.length));
});

test('the harness does the sums: what one customer pays, costs and leaves, and how many it takes', () => {
  /* Every month, with a fee that is a share of what they pay. */
  const month = sums({ income: [row('Subscription', 9)], each: [row('Fee', 1.5, 'share'), row('Fee on each payment', 0.25)], fixed: [row('Hosting', 50), row('A sign', 30, 'once')] });
  assert.deepEqual([month.again, month.in, month.out, month.left, month.rest, month.begin, month.need], [true, 9, 0.39, 8.61, 50, 30, 6]);
  assert.deepEqual([month.leaves, month.pays], ['€8.61 a month', 'From 6 paying customers on']);
  /* Other periods come to a month. */
  assert.deepEqual([['Membership', 24, 'year', 2], ['A lesson', 12, 'week', 52], ['Coffee', 1, 'day', 30.42]].map(([what, amount, every]) => sums({ income: [row(what, amount, every)] }).in), [2, 52, 30.42]);
  /* A sale: they pay once, so it is counted for each sale. */
  const sale = sums({ income: [row('The job', 49, 'once')], each: [row('Material', 12, 'once')], fixed: [row('The van', 20, 'week')] });
  assert.deepEqual([sale.again, sale.left, sale.rest, sale.need], [false, 37, 86.67, 3]);
  assert.deepEqual([sale.leaves, sale.pays], ['€37 of each sale', 'From 3 sales a month on']);
  assert.equal(sums({ income: [row('The job', 49, 'once')], fixed: [row('The van', 20)] }).pays, 'From one sale a month on');
  /* What it costs to win one comes back after a while. */
  const won = sums({ income: [row('Subscription', 9)], each: [row('Ads for one', 20, 'once'), row('Help', 1)] });
  assert.deepEqual([won.first, won.months, won.need], [20, 3, 0]);
  assert.equal(won.leaves, '€8 a month. One family costs €20 at the start, and has earned that back after 3 months');
  assert.equal(won.pays, 'From the first paying customer on');
  /* Paid once, and it costs something every month: then it lasts for a while. */
  const licence = sums({ income: [row('Licence', 50, 'once')], each: [row('Hosting', 1)], fixed: [row('Rent', 20)] });
  assert.deepEqual([licence.ahead, licence.lasts, licence.need], [true, 50, null]);
  assert.deepEqual([licence.leaves, licence.pays], ['They pay at the start, and that covers what they cost for 50 months', 'That depends on how many new customers come every month']);
  assert.match(sums({ income: [row('Licence', 50, 'once'), row('Subscription', 1)], each: [row('Hosting', 1)] }).leaves, /They pay at the start, €50 more than they cost/);
  /* Nothing is left, or less than nothing. */
  const loss = sums({ income: [row('Subscription', 5)], each: [row('Hosting', 6)], fixed: [row('Rent', 1)] });
  assert.deepEqual([loss.left, loss.need, loss.leaves, loss.pays], [-1, Infinity, 'Nothing: one family costs €1 a month more than they pay', 'Never, the way it is now']);
  assert.equal(sums({ income: [row('Subscription', 5)], each: [row('Hosting', 5)] }).leaves, 'Nothing: one family costs as much as they pay');
  /* An amount nobody knows leaves open what depends on it, and nothing more. */
  const open = sums({ income: [row('Subscription', 9)], each: [row('AI', null), row('Card fees', null)], fixed: [row('Hosting', 5)] });
  assert.deepEqual([open.in, open.out, open.left, open.rest, open.need, open.open], [9, null, null, 5, null, ['AI', 'Card fees']]);
  assert.equal(open.leaves, 'Nobody can tell yet, because this isn’t known: AI and card fees');
  assert.deepEqual([sums({ income: [row('Subscription', 9)], fixed: [row('Hosting', null)] })].map(s => [s.left, s.leaves, s.pays])[0], [9, '€9 a month', 'Nobody can tell yet, because this isn’t known: hosting']);
  assert.equal(sums({}).leaves, 'Nobody can tell yet');
  assert.equal(sums({ income: [row('Subscription', 9)], each: [row('Fee', null, 'share')] }).left, null);
});

test('how much is left with so many customers, and for each hour of the owner', () => {
  const m = checkModel(model(), { owner: true });
  assert.deepEqual([0, 1, 2, 20].map(n => withCount(m, n)), [{ total: -10, hour: -1.15, back: 0 }, { total: -4.12, hour: -0.48, back: 0 }, { total: 1.76, hour: 0.2, back: 0 }, { total: 107.6, hour: 12.42, back: 0 }]);
  assert.equal(withCount({ ...m, hours: null }, 20).hour, null);
  assert.equal(withCount({ ...m, fixed: [row('Hosting', null)] }, 20), null);
  assert.equal(withCount(m, NaN), null);
  /* What it cost to start is earned back from what is left, so not before something is. */
  assert.deepEqual([0, 1, 2, 20].map(n => withCount({ ...m, fixed: [...m.fixed, row('A logo', 150, 'once')] }, n).back), [null, null, 86, 2]);
});

test('a price takes a share of what the change is worth to them, counted over the same time and by the same people', () => {
  const m = checkModel(model(), { owner: true });
  assert.equal(takes(m, { worth: 24, every: 'month' }), 0.25);
  assert.equal(Math.round(takes(m, { worth: 270, every: 'week' }) * 1000), 5);
  assert.equal(takes({ ...m, shape: 'sides' }, { worth: 24, every: 'month' }), null, 'others may pay than the ones it is worth something to');
  for (const saves of [null, { worth: null, every: 'week' }, { worth: 0, every: 'week' }, { worth: 24, every: 'once' }]) assert.equal(takes(m, saves), null);
  assert.equal(takes({ ...m, income: [row('The job', 49, 'once')], each: [] }, { worth: 98, every: 'once' }), 0.5);
});

test('what an agent writes is checked: no number out of thin air, and no sums that can’t work', () => {
  assert.deepEqual(checkModel(model()), { ...model(), must: model().must });
  /* By their name in words too, and one of them is “family”, however it was written. */
  const said = checkModel(model({ start: 'What people need', shape: 'Two groups who need each other', per: 'One family', must: [{ text: 'A', part: 'Channels', find: 'x' }, { text: 'B', part: 'What they pay for, and how', find: 'y' }] }));
  assert.deepEqual([said.start, said.shape, said.per, ...said.must.map(x => x.part)], ['people', 'sides', 'family', 'channels', 'income']);
  /* A cost of nothing is no cost. */
  assert.deepEqual(checkModel(model({ fixed: [row('A website we have already', 0)] })).fixed, []);
  const agent = (more, options) => () => checkModel(model(more), options);
  for (const [fn, message] of [
    [() => checkModel(null), /A business model comes with its sums/],
    [agent({ start: 'somewhere' }), /start says where this model starts\. It is one of: have, people, offer, money\./],
    [agent({ shape: '' }), /shape says how it earns\. It is one of: direct, focus, niche, sides, free, open\./],
    [agent({ income: [] }), /A model in which nobody pays earns nothing/],
    [agent({ income: [row('Subscription', 6, 'month', '')] }), /Say where the amount of “Subscription” comes from[\s\S]*never make one up/],
    [agent({ income: [row('Subscription', 'six')] }), /The amount of “Subscription” is a number, or null/], [agent({ income: [row('Subscription', -6)] }), /is a number/],
    [agent({ income: [row('Subscription', 6, 'share')] }), /How often “Subscription” is paid is one of: once, day, week, month, year\./],
    [agent({ each: [row('Fee', 120, 'share')] }), /at most 100%/], [agent({ each: ['a fee'] }), /Every line in each is/], [agent({ each: [row('', 5)] }), /Say what each amount is for/],
    [agent({ fixed: Array.from({ length: 7 }, (_, i) => row(`Cost ${i}`, 1)) }), /At most 6 lines/],
    [agent({ hours: 200 }), /hours is how much of the owner’s time/],
    [agent({ must: [model().must[0]] }), /2 to 5 things, the most important first/], [agent({ must: Array.from({ length: 6 }, (_, i) => ({ text: `Thing ${i}`, find: 'ask' })) }), /At most 5 things/],
    [agent({ must: [{ text: 'They pay' }, { text: 'They stay' }] }), /Say how the owner can find out whether “They pay” is true/],
    [agent({ must: [{ text: 'They pay', part: 'price', find: 'ask' }] }), /part says which part of the model/],
    [agent({ each: [row('A cook', 6)] }), /One family costs €6 a month and pays €6, so nothing is left, and more customers make it worse\./],
    [agent({}, { limit: 0 }), /The plan spends no money, and this model costs money before anybody pays/], [agent({ fixed: [row('Hosting', null)] }, { limit: 0 }), /The plan spends no money/],
    [agent({ fixed: [row('Rent', 200)] }, { limit: 5 }), /The plan spends at most €5 a day, about €152\.08 a month, and this model costs €200 a month before anybody pays\. Stay within the plan\./],
    [agent({}, { wrong: ['schools let us tell parents about it'] }), /The owner found out that “Schools let us tell parents about it” isn’t true\. Make a model that doesn’t rest on it\./],
  ]) refused(fn, message);
  assert.ok(checkModel(model({ fixed: [row('Rent', 150)] }), { limit: 5 }));
  assert.ok(checkModel(model({ income: [row('Licence', 50, 'once')], each: [row('Hosting', 1)] })), 'paid at the start');
  assert.ok(checkModel(model({ income: [row('Subscription', null)], each: [row('A cook', 60)] })), 'nobody knows yet what they would pay');
  /* The owner may leave things open, write a number down without saying where it comes from, and lose money. */
  assert.deepEqual(checkModel({}, { owner: true }), { start: '', shape: '', per: 'customer', income: [], each: [], fixed: [], hours: null, must: [] });
  assert.ok(checkModel({ income: [row('Subscription', 5, 'month', '')], each: [row('Help', 6, 'month', '')], fixed: [row('Rent', 500)], must: ['They pay'] }, { owner: true, limit: 0 }));
  refused(() => checkModel({ start: 'somewhere' }, { owner: true }), /start says where/);
});

test('the team chooses one model from several, each from another start, and the owner says yes', () => {
  const { h } = planned();
  assert.deepEqual(['ana', 'ben', 'cas'].map(a => h.made.startOf(a)), ['have', 'people', 'offer'], 'by turns');
  assert.deepEqual([startFor(3), startFor(4), startFor(0, 1), startFor(-1)], ['money', 'have', 'people', 'have']);
  const asked = h.made.forMeeting(MODEL);
  assert.equal(asked.question, 'Which business model does the team work from?');
  assert.match(asked.context, /The plan leads: its price, its promises, its limits and its budget stay as they are\./);
  assert.match(asked.context, new RegExp(`Its parts: ${MODEL_PARTS.join('; ')}\\.`));
  const v = meet(h, 'make', MODEL, { p: 70, pick: 'ben', drafts: { ana: version(h, MODEL, { title: 'A plan by post' }), ben: version(h, MODEL, { title: 'Free for families, paid by shops', model: model({ start: 'money', shape: 'sides', per: 'shop' }) }) } });
  const m = h.made.get(v.decision.work.id);
  assert.equal(m.title, 'Free for families, paid by shops');
  assert.equal(m.model.shape, 'sides');
  assert.equal(m.status, 'waiting');
  /* What the owner says yes to is said with its sums and its guesses. */
  const yes = h.approvals.list().find(a => a.subject === m.id);
  assert.match(yes.reasons[0], /^Two groups who need each other\. Left of what one shop pays: €5\.88 a month\. It pays for itself: from 2 paying customers on\. Still a guess: “Families would rather pay €6 a month than plan their meals themselves”; “Schools let us tell parents about it”\.$/);
  h.made.use(OWNER, m.id);
  assert.equal(h.made.model().id, m.id);
  assert.equal(h.made.startOf('ana'), 'people', 'next time everyone starts somewhere else');
  /* Everything about it as text, for whoever hands it on. */
  const text = h.made.text(m.id, { you: true });
  for (const line of ['It starts from: Another way to earn', 'How it earns: Two groups who need each other', 'What one shop pays: Subscription: €6 a month (the plan)', 'What one shop costs: Fee on a payment: 2% of what they pay (the price list of the bank)',
    'What is left of that: €5.88 a month', 'What it costs anyway: A place for the website: €10 a month (the bill of last month)', 'When it pays for itself: From 2 paying customers on', 'Your time: About 2 hours a week',
    'Has to be true, 1: Families would rather pay €6 a month than plan their meals themselves. Still a guess. To find out: Ask five families to pay for next month today.']) assert.ok(text.includes(line), line);
  for (const name of MODEL_PARTS) assert.ok(text.includes(name), name);
});

test('the steps after it work from the model', () => {
  const { h, id } = modelled();
  const { context } = h.made.forMeeting('offer');
  assert.match(context, new RegExp(`The team works from the business model ${id}, “The model”\\. People pay for what they get\\. Left of what one family pays: €5\\.88 a month\\.[\\s\\S]*What this step makes goes with it: the same people, the same way to earn\\. What is still a guess is no promise\\.`));
  assert.equal(h.made.get(makes(h, 'offer').id).goesWith, id);
  /* In the meeting every model came with its sums, so that they could be told apart. */
  assert.match(h.meeting.all().find(r => r.work && r.work.subject === MODEL).drafts[0].text, /^The model: People pay for what they get\. Left of what one family pays: €5\.88 a month\./);
});

test('what has to be true is a guess, until people say so or the numbers show it', () => {
  const { h, id } = modelled();
  assert.deepEqual(standing(h.made.get(id)).map(x => x.known), ['guess', 'guess']);
  assert.equal(firstGuess(h.made.get(id)).n, 0);
  refused(() => h.made.learned('ana', id, 0, { known: 'heard', source: 'x' }), /Only the owner says what turned out to be true/, 'forbidden');
  refused(() => h.made.learned(OWNER, id, 0, { known: 'heard' }), /Say who told you\./);
  refused(() => h.made.learned(OWNER, id, 0, { known: 'seen' }), /Say which numbers show it\./);
  refused(() => h.made.learned(OWNER, id, 0, { known: 'wrong' }), /Say how you found out\./);
  refused(() => h.made.learned(OWNER, id, 0, { source: 'x' }), /heard \(they told you so\), seen \(the numbers show it\) or wrong/);
  refused(() => h.made.learned(OWNER, id, 7, { known: 'heard', source: 'x' }), /names 2 things that have to be true: pick from 1 to 2/);
  refused(() => h.made.learned(OWNER, makes(h, 'offer').id, 0, { known: 'heard', source: 'x' }), /isn’t a business model/);
  h.made.learned(OWNER, id, 0, { known: 'heard', source: 'Four of five families paid' });
  assert.equal(firstGuess(h.made.get(id)).n, 1);
  assert.match(modelLines(h.made.get(id), 'EUR', { you: true }).find(([what]) => what === 'Has to be true, 1')[1], /They told you so: Four of five families paid$/);
  h.made.learned(OWNER, id, 1, { known: 'seen', source: 'Two schools sent it round' });
  assert.equal(firstGuess(h.made.get(id)), null);
  assert.doesNotMatch(h.made.forMeeting('offer').context, /Still a guess:/);
  /* The owner writes the model again: what is known stays known, for as long as it says the same. */
  const next = h.made.save(OWNER, MODEL, { ...version(h, MODEL, { title: 'The same, sharper' }), model: model({ must: [{ text: 'Families would rather pay €6 a month than plan their meals themselves' }, { text: 'They tell each other' }] }) });
  assert.deepEqual(standing(next).map(x => [x.known, x.source]), [['heard', 'Four of five families paid'], ['guess', '']]);
});

test('what turns out not to be true sends the model back, and what was made for it follows', () => {
  const { h, id } = modelled();
  const offer = makes(h, 'offer');
  h.made.use(OWNER, offer.id);
  const page = makes(h, 'pages');
  h.made.use(OWNER, page.id);
  assert.equal(h.workflow.next('ana').kind, 'experiment');
  const back = h.made.learned(OWNER, id, 0, { known: 'wrong', source: 'I asked five families, and none would pay' });
  assert.deepEqual([back.status, back.note], ['sent_back', '“Families would rather pay €6 a month than plan their meals themselves” isn’t true. I asked five families, and none would pay']);
  assert.equal(standing(back)[0].known, 'wrong');
  refused(() => h.made.learned(OWNER, id, 1, { known: 'heard', source: 'x' }), /The team doesn’t work with/);
  /* The team makes another one. Nothing that turned out wrong can be in it, however it is written. */
  assert.match(h.workflow.next('ana').text, /The owner sent made-\d+ back: “Families would rather pay/);
  assert.match(h.made.forMeeting(MODEL).context, /The owner found out that this isn’t true, so no model rests on it: “Families would rather pay €6 a month than plan their meals themselves” \(I asked five families, and none would pay\)\./);
  const met = h.meeting.call('ana', 'make', MODEL);
  refused(() => h.made.save('ana', MODEL, version(h, MODEL, { model: model({ must: [{ text: 'families would rather pay €6 a month, than plan their meals themselves', find: 'ask' }, { text: 'B', find: 'ask' }] }) })), /isn’t true\. Make a model that doesn’t rest on it/);
  h.meeting.void(OWNER, met.id, 'Again');
  const next = makes(h, MODEL, { title: 'Shops pay', model: model({ shape: 'sides', per: 'shop', must: [{ text: 'Shops pay to be on the list', find: 'Ask two shops.' }, { text: 'Families use it every week', find: 'Look at who opens it on Sunday.' }] }) });
  /* Until the owner says yes there is no other model, so nothing is made again yet. */
  assert.equal(h.made.outgrown(h.made.get(offer.id)), false);
  h.made.use(OWNER, next.id);
  assert.equal(h.workflow.next('ana').step, 'offer');
  assert.match(h.workflow.next('ana').text, new RegExp(`${offer.id} goes with an earlier business model: make it fit the one in use now\\.`));
  assert.match(h.workflow.next(OWNER).text, /the team makes it again, because the business model changed/);
  assert.match(h.made.forMeeting('offer').context, new RegExp(`The last one is ${offer.id}, which goes with an earlier business model: keep what still fits, and change what doesn’t\\.`));
  const newer = makes(h, 'offer');
  assert.equal(newer.goesWith, next.id);
  h.made.use(OWNER, newer.id);
  assert.equal(h.workflow.next('ana').step, 'pages');
  /* What the owner wrote stays as it is. */
  h.made.save(OWNER, 'pages', version(h, 'pages'));
  assert.equal(h.workflow.next('ana').kind, 'experiment');
});

test('nobody reads what waits for a yes when its model is given up', () => {
  const { h, id } = modelled();
  const offer = makes(h, 'offer');
  assert.deepEqual([offer.status, offer.goesWith, h.approvals.list({ status: 'pending' }).length], ['waiting', id, 1]);
  h.made.learned(OWNER, id, 0, { known: 'wrong', source: 'I asked five families, and none would pay' });
  assert.deepEqual([h.made.get(offer.id).status, h.approvals.list({ status: 'pending' }).length], ['replaced', 0], 'only the model has to be made again now');
  assert.equal(h.meeting.madeIt('made', offer.id).state, 'void', 'whether the owner would have used it isn’t scored');
  assert.equal(h.workflow.next('ana').step, MODEL);
  const next = makes(h, MODEL, { title: 'Shops pay', model: model({ shape: 'sides', per: 'shop', must: [{ text: 'Shops pay to be on the list', find: 'Ask two shops.' }, { text: 'Families use it every week', find: 'Look at who opens it on Sunday.' }] }) });
  h.made.use(OWNER, next.id);
  /* The offer is made again for the new model, and starts from the one nobody read. */
  assert.equal(h.workflow.next('ana').step, 'offer');
  assert.match(h.made.forMeeting('offer').context, new RegExp(`The last one is ${offer.id}, which goes with an earlier business model`));
  const newer = makes(h, 'offer');
  assert.deepEqual([newer.goesWith, newer.status, h.made.outgrown(h.made.get(offer.id))], [next.id, 'waiting', false]);
  /* Another model of the team's own does the same, and so does another draft the owner picks. */
  h.made.back(OWNER, next.id, 'Look for something without shops.');
  assert.equal(h.made.get(newer.id).status, 'replaced');
});

test('the owner takes another draft than the one the team chose', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'model-first');
  h.workflow.unplug(OWNER, 'customers');
  const drafts = { ana: { title: 'Shops pay', model: model({ shape: 'sides', per: 'shop' }) }, ben: { title: 'Free for most', model: model({ shape: 'free' }) } };
  const met = meet(h, 'make', MODEL, { drafts: { ana: version(h, MODEL, drafts.ana), ben: version(h, MODEL, drafts.ben) } });
  const first = h.made.latest(MODEL), [other] = h.made.others(MODEL);
  assert.deepEqual([first.status, h.made.others(MODEL).length], ['waiting', 1]);
  assert.notEqual(other.draft.title, first.title);
  refused(() => h.made.choose('ana', MODEL, other.id), /Only the owner can use another draft/, 'forbidden');
  refused(() => h.made.choose(OWNER, MODEL, 'draft-00000000'), /The other drafts of “The business model” are draft-/, 'not_found');
  refused(() => h.made.choose(OWNER, 'offer', other.id), /There is no other draft of “The offer”\./, 'not_found');
  const mine = h.made.choose(OWNER, MODEL, other.id);
  assert.deepEqual([mine.title, mine.status, mine.by, mine.chosen, h.made.get(first.id).status, h.approvals.list({ status: 'pending' }).length], [other.draft.title, 'in_use', OWNER, true, 'replaced', 0]);
  assert.equal(h.meeting.get(met.id).outcome, 0, 'the team thought the owner would use the other one');
  assert.deepEqual(h.made.others(MODEL).map(d => d.draft.title), [first.title], 'the first one is still there to go back to');
  /* It is another model, so what the team made for the one before it follows. */
  const offer = makes(h, 'offer');
  h.made.use(OWNER, offer.id);
  h.made.choose(OWNER, MODEL, h.made.others(MODEL)[0].id);
  assert.equal(h.made.outgrown(h.made.get(offer.id)), true);
  assert.equal(h.workflow.next('ana').step, 'offer');
});

test('a change of the owner’s own in the model leaves what was made alone', () => {
  const { h } = modelled();
  const offer = makes(h, 'offer');
  h.made.use(OWNER, offer.id);
  const mine = h.made.save(OWNER, MODEL, { title: 'The model, with a word put right', parts: version(h, MODEL).parts });
  assert.deepEqual([mine.by, mine.status], [OWNER, 'in_use']);
  assert.deepEqual(mine.model, h.made.list({ step: MODEL })[0].model, 'the sums stay when the owner only changes the text');
  assert.equal(h.workflow.next('ana').step, 'pages', 'the offer isn’t made again');
});

test('a model stays when its step is taken out, and what isn’t true is known all the same', () => {
  const { h, id } = modelled();
  h.workflow.unplug(OWNER, MODEL);
  const m = h.made.learned(OWNER, id, 0, { known: 'wrong', source: 'Nobody would' });
  assert.deepEqual([m.status, standing(m)[0].known], ['in_use', 'wrong']);
  assert.match(h.made.text(id), /It isn’t true: Nobody would/);
});

test('a model keeps to the budget of the plan', () => {
  const { h } = workspace({ pve: false });
  h.pve.importMarkdown(OWNER, BUSINESS_MD.replace('[C1] Advertising costs at most €150 a day.', '[C1] It starts with nothing: no money for advertising.').replace('daily_spend <= 150', 'daily_spend <= 0'), { id: 'business' });
  h.workflow.use(OWNER, 'model-first');
  makes(h, 'customers');
  h.meeting.call('ana', 'make', MODEL);
  refused(() => h.made.save('ana', MODEL, version(h, MODEL)), /The plan spends no money, and this model costs money before anybody pays/);
  assert.ok(h.made.save('ana', MODEL, version(h, MODEL, { model: model({ fixed: [] }) })));
});

test('a business model the owner writes needs no sums, and the team works from it at once', () => {
  const { h } = planned();
  const m = h.made.save(OWNER, MODEL, { title: 'Mine', parts: version(h, MODEL).parts });
  assert.deepEqual([m.status, m.by, m.model.per], ['in_use', OWNER, 'customer']);
  assert.match(h.made.text(m.id), /What one customer pays: Nobody has filled this in yet/);
  assert.equal(h.workflow.next('ana').step, 'offer');
  assert.ok(![TEAM].includes(m.by));
});
