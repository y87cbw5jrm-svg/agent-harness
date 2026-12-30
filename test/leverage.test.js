/* The leverage map: an idea runs on what is there already, its first test costs nothing, what it may cost
   later stands apart, and what the owner measured once decides whether the team builds on it. What it is worth
   is the opportunity cost it saves: a guess, until the people who need the change have said so. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { LIBRARY, SETS } from '../src/workflow.js';
import { WAYS, SOURCES, CHANGES, PROCESSES, PAID, PARTS, LEVERAGE, MAX_MINUTES, EXAMPLE, VALUE, amountsIn, checkSaves, checkSheet, eachText, judge, low, mapText, savesOf, savesText, sheetLines } from '../src/leverage.js';
import { workspace, meet, makes, version, sheet, readyTest, designTest, BUSINESS_MD } from './helpers.js';

const refused = (fn, message, code) => assert.throws(fn, e => e.name === 'HarnessError' && message.test(e.message) && (!code || e.code === code), String(message));
/** A business whose team works from the map first, with an idea the owner said yes to. */
function trying(more = {}, { p = 70, ...options } = {}) {
  const { h, clock } = workspace(options);
  h.workflow.use(OWNER, 'zero');
  const m = makes(h, LEVERAGE, more, { p });
  return { h, clock, id: h.made.use(OWNER, m.id).id };
}

test('the map is whole: every change has a way, real sources and a first test that names no money', () => {
  const ids = list => new Set(list.map(x => x.id));
  assert.equal(ids(SOURCES).size, 15);
  assert.equal(ids(CHANGES).size, 13);
  assert.equal(PROCESSES.length, 14);
  assert.equal(PAID.length, 6);
  for (const x of [...SOURCES, ...CHANGES, ...PROCESSES]) assert.ok(x.way in WAYS, x.name);
  for (const c of CHANGES) {
    assert.ok(c.uses.length && c.uses.every(id => SOURCES.some(s => s.id === id && s.way === c.way)), c.id);
    assert.ok(c.name && c.before && c.after && c.who && c.gives && c.use && c.test && c.measure, c.id);
    assert.deepEqual(amountsIn(c.test), [], c.id);
  }
  for (const way of Object.keys(WAYS)) assert.ok(CHANGES.some(c => c.way === way) && PROCESSES.some(p => p.way === way), way);
  /* As text for an agent it says all of it, with what each change gives back and how to count that, and stays
     short enough to read before every draft. */
  const text = mapText();
  for (const x of [...SOURCES, ...CHANGES, ...PROCESSES]) assert.ok(text.includes(x.name), x.name);
  for (const c of CHANGES) assert.ok(text.includes(`Gives back: ${low(c.gives)}; the best other use: ${low(c.use)}.`), c.id);
  for (const [rule, why] of VALUE.rules) assert.ok(text.includes(`${rule} ${why}`), rule);
  assert.match(text, /Which change is still there to make\? What do most people think about this problem that you believe is wrong\? Start from what everybody agrees on/);
  assert.ok(text.length < 10500, String(text.length));
});

test('the crane is worth what it can do with the hours it gets back, and nothing while no work waits for it', () => {
  const [hours, each] = [6, 45], [waits, idle] = EXAMPLE.cases;
  assert.match(EXAMPLE.value, new RegExp(`Say that is ${hours} hours a week, and an hour of moving orders is worth €${each}\\.`));
  assert.deepEqual([waits.worth, idle.worth], [hours * each, 0]);
  /* The same as an idea of the team would say it, once the owner has asked. */
  const saves = checkSaves({ what: 'crane hours', use: 'Move orders that wait for the crane', amount: hours, every: 'week', worth: waits.worth, known: 'seen', source: 'the crane’s log of March' }, { owner: true });
  assert.equal(savesText(saves, 'EUR', { you: true }), '6 crane hours a week. The best other use: move orders that wait for the crane. That is worth €270 a week, or €45 for each. The numbers show it: the crane’s log of March');
  const nobody = checkSaves({ ...saves, worth: idle.worth }, { owner: true });
  assert.equal(nobody.use, '', 'what they have no use for has no best other use');
  assert.equal(savesText(nobody, 'EUR', { you: true }), '6 crane hours a week, but they have no other use for it, so it saves them nothing yet. The numbers show it: the crane’s log of March');
});

test('what an idea saves people is checked: one best other use, and no number that somebody made up', () => {
  const guess = { what: 'crane hours', use: 'Move orders that wait for the crane now' };
  assert.deepEqual(checkSaves(guess), { ...guess, amount: null, every: 'week', worth: null, known: 'guess', source: '' });
  /* The number and the period have their own place, also when they were written in one line. */
  for (const [what, amount, every, left] of [['6 crane hours a week', 6, 'week', 'crane hours'], ['1,5 uur zoeken per dag', 1.5, 'day', 'uur zoeken'], ['3 hours of searching each month', 3, 'month', 'hours of searching'], ['hours of waiting', null, 'week', 'hours of waiting']]) {
    const s = checkSaves({ ...guess, what, source: 'the log' });
    assert.deepEqual([s.amount, s.every, s.what], [amount, every, left], what);
  }
  const agent = more => () => checkSaves({ ...guess, ...more });
  for (const [fn, message] of [
    [() => checkSaves(null), /An idea says what opportunity cost it saves, because that is what it is worth to people/],
    [agent({ what: '' }), /saves\.what says what people get back/], [agent({ use: '' }), /saves\.use says the best other thing they would do/],
    [agent({ amount: 6 }), /saves\.source says where a number comes from[\s\S]*never make one up/], [agent({ worth: 270 }), /saves\.source/],
    [agent({ amount: 0, source: 'the log' }), /saves\.amount is how much/], [agent({ amount: 'a lot', source: 'the log' }), /saves\.amount/], [agent({ worth: -5, source: 'the log' }), /saves\.worth/],
    [agent({ every: 'hour' }), /every is one of/], [agent({ what: '6 crane hours a week', amount: 8, source: 'the log' }), /doesn’t go with amount 8/],
    [agent({ worth: 0, source: 'the log' }), /What people have no other use for saves them nothing\. Find who does have a use for it/],
  ]) refused(fn, message);
  /* An agent can’t say that people told it so. The owner can, and says who. */
  assert.equal(checkSaves({ ...guess, amount: 6, known: 'heard', source: 'the plan' }).known, 'guess');
  refused(() => checkSaves({ ...guess, amount: 6, known: 'heard' }, { owner: true }), /Say who told you, or which numbers show it/);
  assert.equal(checkSaves({ ...guess, amount: 6, known: 'heard', source: 'Two crane drivers' }, { owner: true }).known, 'heard');
  /* What one of it is worth is only said when it says something. */
  assert.deepEqual([[270, 6], [5, 17], [20, 1], [null, 6], [270, null]].map(([worth, amount]) => eachText({ worth, amount }, 'EUR')), ['€45 for each', '€0.29 for each', '', '', '']);
});

test('money is found in any language, and nothing else is taken for it', () => {
  for (const paid of ['Put €20 on it', 'Koop er een voor 15 euro', '$1,000 of ads', 'USD 5 a day', '3.50 € per piece', 'Pay 12 dollars', '€0.50 each']) assert.equal(amountsIn(paid).length, 1, paid);
  assert.deepEqual(amountsIn('Print it for €20. Or for 5,50 euro, at home.'), ['€20', '5,50 euro']);
  for (const free of ['It costs €0', 'for 0 euro', 'Replay 10 orders', '20% fewer moves', 'Take 3 CAD drawings', 'Weigh 20 pounds of offcuts', 'Meet at 14:00', '']) assert.deepEqual(amountsIn(free), [], free);
});

test('a test sheet is checked: what changes, what does the work, how long it takes, and when to drop the idea', () => {
  const good = checkSheet(sheet());
  assert.deepEqual(good, sheet());
  /* A source by its name is fine too, and so are numbers written as text. */
  assert.deepEqual(checkSheet(sheet({ uses: ['Existing knowledge', 'TIME'], minutes: '40', measure: { ...sheet().measure, least: '10' } })), sheet());
  for (const [more, message] of [
    [{ way: 'magic' }, /way is one of: redirect, coordinate, inform/],
    [{ uses: [] }, /1 to 4 sources/], [{ uses: ['oil'] }, /"oil" isn't one\. The sources: gravity/],
    [{ after: '' }, /what changes/], [{ after: 'a list in any order' }, /what changes/],
    [{ minutes: 0 }, /minutes/], [{ minutes: MAX_MINUTES + 1 }, /one working day\. Make the test smaller/], [{ minutes: 'a while' }, /minutes/],
    [{ measure: null }, /measure\.what/], [{ measure: { what: 'moves', better: 'fewer', least: 1 } }, /"more" or "less"/],
    [{ measure: { what: 'moves', better: 'less', least: 0 } }, /smallest change that counts/], [{ measure: { what: 'moves', better: 'less', least: 120, percent: true } }, /more than 100%/],
    [{ saves: null }, /An idea says what opportunity cost it saves/], [{ saves: { ...sheet().saves, use: '' } }, /saves\.use/],
    [{ costs: [{ amount: 5 }] }, /what each cost is for/], [{ costs: [{ what: 'A van', amount: 'a lot' }] }, /null while nobody knows it/], [{ costs: [{ what: 'A van', amount: 5, every: 'hour' }] }, /every is one of/],
  ]) refused(() => checkSheet(sheet(more)), message);
  refused(() => checkSheet(null), /comes with its test sheet/);
  /* A cost of nothing is no cost, and one nobody knows yet is said to be that. */
  assert.deepEqual(checkSheet(sheet({ costs: [{ what: 'A rack you have', amount: 0 }, { what: 'A van' }] })).costs, [{ what: 'A van', amount: null, every: 'once' }]);
  /* The owner may leave open what it saves, and then nothing is filled in for them. */
  for (const saves of [undefined, null, {}, { what: '', use: '', amount: null, worth: null, every: 'week', known: 'guess' }]) assert.ok(!('saves' in checkSheet(sheet({ saves }), [], { owner: true })));
});

test('zero cost is a rule: an agent’s first test names no money, and what it may cost later stands apart', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'zero');
  const paid = version(h, LEVERAGE);
  paid.parts[4] = { name: PARTS[4], text: 'Put an advertisement of €20 in the local paper and count who calls.' };
  refused(() => h.made.save('ana', LEVERAGE, paid), /The first test costs nothing, so it names no money, and yours says “€20”/);
  /* The same money apart from the test is fine, and so is what someone would pay. */
  const free = version(h, LEVERAGE, { sheet: sheet({ costs: [{ what: 'An advertisement in the local paper', amount: 20, every: 'once' }] }) });
  free.parts[6] = { name: PARTS[6], text: 'A shop would pay €50 a month, or a share of the time it saves.' };
  assert.equal(h.made.save('ana', LEVERAGE, free).state, 'draft');
  const lines = Object.fromEntries(sheetLines(h.meeting.get('round-1').drafts[0].draft, 'EUR'));
  assert.equal(lines['The first test costs'], '€0, and about 40 minutes of the owner’s time');
  assert.equal(lines['What it may cost later, only if it holds'], 'An advertisement in the local paper: €20 once');
  /* A draft without its sheet is no idea to try. Other steps have none. */
  refused(() => h.made.save('ben', LEVERAGE, { ...version(h, LEVERAGE), sheet: undefined }), /comes with its test sheet/);
  assert.equal(h.made.check({ ...version(h, 'offer'), sheet: sheet() }, 'offer').sheet, undefined);
});

test('the idea goes first, the owner says yes and tries it, and nothing after it starts before', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'zero');
  assert.deepEqual(h.workflow.get().order.map(s => s.id), [LEVERAGE, 'offer', 'content', 'test']);
  assert.equal(h.workflow.next().kind, 'make');
  refused(() => h.made.save('ana', 'offer', version(h, 'offer')), /First comes “The leverage map”/, 'conflict');
  const v = meet(h, 'make', LEVERAGE, { drafts: { ana: version(h, LEVERAGE), ben: version(h, LEVERAGE, { title: 'Swap leftovers', sheet: sheet({ way: 'coordinate', uses: ['interest'] }) }) }, p: 60 });
  assert.equal(v.question, 'Which change does the owner try first, at no cost?');
  assert.ok(v.agenda.every(i => i.forecast === 'The chance that the first test shows it helps'));
  assert.equal(v.state, 'answered');
  const id = v.decision.work.id;
  assert.equal(h.made.get(id).status, 'waiting');
  assert.match(h.approvals.list({ status: 'pending' })[0].summary, /^Try “The leverage” once, at no cost/);
  assert.match(h.approvals.list({ status: 'pending' })[0].reasons[0], /about 40 minutes of your time, and no money/);

  refused(() => h.made.tried(OWNER, id, { before: 40, after: 30 }), /Say yes to made-1 first/, 'conflict');
  h.made.use(OWNER, id);
  assert.equal(h.made.get(id).status, 'trying');
  assert.equal(h.meeting.get(v.id).state, 'answered', 'only the test itself answers the forecast');
  assert.deepEqual(h.made.inUse(), [], 'the team doesn’t build on it before it was tried');
  assert.equal(h.workflow.next().wait, 'owner');
  assert.match(h.workflow.next().text, /the owner tries made-1 once/);
  assert.match(h.workflow.next(OWNER).text, /try made-1 once, and fill in what you measured/);
  assert.equal(h.workflow.view(OWNER).steps[0].state, 'trying');
  refused(() => h.made.save('ana', LEVERAGE, version(h, LEVERAGE)), /waits for the owner, who tries made-1 once/, 'conflict');
  refused(() => h.made.save('ana', 'offer', version(h, 'offer')), /First comes “The leverage map”: the owner tries made-1 once/, 'conflict');
  refused(() => designTest(h, 'ana'), /First comes “The leverage map”/, 'conflict');
  refused(() => h.made.use(OWNER, id), /You said yes to made-1 already/, 'conflict');
  assert.deepEqual(h.status(OWNER).toTry.map(x => x.made), [id]);
});

test('what was measured decides: it holds, the team builds on it, and the forecast is scored', () => {
  const { h, id } = trying();
  refused(() => h.made.tried('ana', id, { before: 40, after: 30 }), /Only the owner/, 'forbidden');
  for (const x of [{ after: 30 }, { before: 40 }, { before: -1, after: 3 }, { before: '40', after: 30 }, { before: 0, after: 0 }]) refused(() => h.made.tried(OWNER, id, x), /Fill in what you measured|It was 0 before/);
  refused(() => h.made.tried(OWNER, id, { before: 40, after: 30, minutes: 'long' }), /a number of minutes/);
  const m = h.made.tried(OWNER, id, { before: 40, after: 31, minutes: 65, note: 'The cheese was hard to find.' });
  assert.equal(m.status, 'in_use');
  assert.equal(m.trial.held, true);
  const round = h.meeting.all().find(r => r.link && r.link.trial === id);
  assert.equal(round.state, 'resolved');
  assert.equal(round.outcome, 1);
  assert.equal(round.kind, 'trial');
  assert.equal(h.workflow.next().subject, 'offer');
  assert.match(h.made.text(id), /The change: A list in any order → A list in the order of the shop/);
  assert.match(h.made.text(id), /From 40 to 31: 22\.5% less\. It holds, because it had to go down by at least 10%\. It took 65 minutes\. The owner wrote: The cheese/);
  assert.match(h.made.text(id, { you: true }), /minutes of your time[\s\S]*\nWhat it may cost later: [\s\S]*You wrote: The cheese/);
  assert.deepEqual(h.status(OWNER).toTry, []);
  refused(() => h.made.tried(OWNER, id, { before: 40, after: 31 }), /isn’t being tried now/, 'conflict');
});

test('too little is not enough: the idea is dropped, and the team looks for another with what it learned', () => {
  const { h, id } = trying({}, { p: 80 });
  const m = h.made.tried(OWNER, id, { before: 40, after: 38, minutes: 50, note: 'Most of the time is waiting at the till.' });
  assert.equal(m.status, 'failed');
  assert.equal(h.meeting.all().find(r => r.link && r.link.trial === id).outcome, 0);
  assert.deepEqual(h.made.inUse(), []);
  assert.match(h.made.text(id), /\nWhat it would have cost later: A map of every shop: €12 a month/);
  assert.deepEqual(h.made.state(h.workflow.step(LEVERAGE)), { due: true, why: 'failed', made: id });
  assert.match(h.workflow.next().text, /made-1 was tried and dropped: find another idea/);
  assert.match(h.workflow.next(OWNER).text, /looks for another idea, because made-1 didn’t hold/);
  const { context } = h.made.forMeeting(LEVERAGE);
  assert.match(context, /was tried and dropped\. 2027-01-04\. From 40 to 38: 5% less\. It doesn’t hold/);
  assert.match(context, /waiting at the till/);
  refused(() => h.made.save('ana', 'offer', version(h, 'offer')), /First comes “The leverage map”\./, 'conflict');
  const again = makes(h, LEVERAGE, { title: 'Shop when it is quiet', sheet: sheet({ after: 'No wait at the till' }) });
  assert.equal(again.id, 'made-2');
  assert.equal(again.status, 'waiting');
});

test('never tried, never scored: going on without the test, sending it back, putting it aside, or writing your own', () => {
  const forecast = (h, id) => h.meeting.all().find(r => r.link && r.link.trial === id);
  const went = trying();
  refused(() => went.h.made.skip('ana', went.id), /Only the owner/, 'forbidden');
  assert.equal(went.h.made.skip(OWNER, went.id).status, 'in_use');
  assert.equal(forecast(went.h, went.id).state, 'void');
  assert.match(went.h.made.text(went.id), /Not tried: the owner went on without the test/);
  assert.equal(went.h.workflow.next().subject, 'offer');

  const back = trying();
  assert.equal(back.h.made.back(OWNER, back.id, 'I don’t shop there. Take the market.').status, 'sent_back');
  assert.equal(forecast(back.h, back.id).state, 'void');
  assert.match(back.h.workflow.next().text, /Take the market/);

  const aside = trying();
  assert.equal(aside.h.made.drop(OWNER, aside.id).status, 'dropped');
  assert.equal(forecast(aside.h, aside.id).state, 'void');
  assert.equal(aside.h.workflow.next().subject, 'offer', 'nobody has to make it again');

  const own = trying();
  const mine = own.h.made.save(OWNER, LEVERAGE, { ...version(own.h, LEVERAGE), title: 'My own list' });
  assert.equal(own.h.made.get(own.id).status, 'replaced');
  assert.equal(forecast(own.h, own.id).state, 'void');
  assert.equal(mine.status, 'trying', 'an idea of the owner’s own is tried too');

  /* Sent back before the yes: the same. */
  const { h } = workspace();
  h.workflow.use(OWNER, 'zero');
  const m = makes(h, LEVERAGE);
  h.approvals.decide(OWNER, m.approval, 'reject', 'Nearer to home, please.');
  assert.equal(h.made.get(m.id).status, 'sent_back');
  assert.equal(forecast(h, m.id).state, 'void');
  assert.equal(h.meeting.teamRecord().resolved, 0);
});

test('what a change is worth stays a guess until the owner fills in what people said', () => {
  const { h, id } = trying();
  const line = you => Object.fromEntries(sheetLines(h.made.get(id), 'EUR', { you }))[VALUE.name];
  assert.equal(line(false), '10 minutes in the shop a week. The best other use: eat with the children. Nobody knows yet what it is worth to them. A guess, based on: one trip the owner timed');
  for (const [who, how, message] of [
    ['ana', { known: 'heard', source: 'A parent' }, /Only the owner says what a change is worth to people/],
    [OWNER, { source: 'A parent' }, /heard \(they told you\) or seen/], [OWNER, { known: 'guess', source: 'A parent' }, /heard \(they told you\)/],
    [OWNER, { known: 'heard' }, /Say who told you/], [OWNER, { known: 'heard', source: 'A parent', worth: 'a lot' }, /saves\.worth/],
  ]) refused(() => h.made.worth(who, id, how), message);

  /* What the owner leaves out stays as it was, and what the team wrote stays on the sheet. */
  h.made.worth(OWNER, id, { known: 'heard', source: 'Three parents, after their trip', amount: 12, worth: 5 });
  assert.equal(line(true), '12 minutes in the shop a week. The best other use: eat with the children. That is worth €5 a week, or €0.42 for each. They told you so: Three parents, after their trip');
  assert.match(line(false), /They told the owner so: Three parents/);
  assert.deepEqual(h.made.get(id).sheet, sheet());
  assert.equal(savesOf(h.made.get(id)).amount, 12);
  assert.deepEqual(h.store.events().filter(e => e.type === 'made.worth').map(e => [e.actor, e.subject, e.data.saves.worth]), [[OWNER, id, 5]]);

  /* They have no other use for it: it saves nothing yet. When somebody does, what it is worth is open again. */
  h.made.worth(OWNER, id, { known: 'heard', none: true, source: 'Two parents who shop online' });
  assert.equal(line(true), '12 minutes in the shop a week, but they have no other use for it, so it saves them nothing yet. They told you so: Two parents who shop online');
  refused(() => h.made.worth(OWNER, id, { known: 'heard', source: 'A parent of three' }), /saves\.use says the best other thing/);
  h.made.worth(OWNER, id, { known: 'heard', source: 'A parent of three', use: 'Sleep longer' });
  assert.match(line(true), /The best other use: sleep longer\. Nobody knows yet what it is worth to them\./);

  /* It goes with the idea when it holds, and an idea that was dropped has nothing left to fill in. */
  h.made.tried(OWNER, id, { before: 40, after: 30 });
  assert.equal(h.made.idea().id, id);
  h.made.worth(OWNER, id, { known: 'seen', source: 'The till slips of four weeks', worth: 6 });
  assert.match(line(true), /That is worth €6 a week, or €0\.50 for each\. The numbers show it: The till slips of four weeks$/);
  const other = trying();
  other.h.made.tried(OWNER, other.id, { before: 40, after: 39 });
  assert.match(Object.fromEntries(sheetLines(other.h.made.get(other.id), 'EUR'))['Opportunity cost it would have saved'], /^10 minutes in the shop a week\./);
  refused(() => other.h.made.worth(OWNER, other.id, { known: 'heard', source: 'A parent' }), /doesn’t work with made-1 any more/);
  const offer = makes(h, 'offer');
  refused(() => h.made.worth(OWNER, offer.id, { known: 'heard', source: 'A parent' }), /isn’t an idea from the leverage map/);
});

test('an idea from before this was asked goes on as it was, and can still be filled in', () => {
  const { h, id } = trying(), m = h.made.get(id), { saves, ...old } = m.sheet;
  h.store.put('made', id, { ...m, sheet: old }, h.now());
  assert.equal(savesOf(h.made.get(id)), null);
  assert.equal(Object.fromEntries(sheetLines(h.made.get(id), 'EUR'))[VALUE.name], 'Nobody has looked at this yet');
  refused(() => h.made.worth(OWNER, id, { known: 'heard', source: 'A parent' }), /saves\.what says what people get back/);
  const mine = h.made.save(OWNER, LEVERAGE, { ...version(h, LEVERAGE), sheet: undefined });
  assert.ok(!('saves' in mine.sheet), 'the owner’s own version asks for nothing either');
  const { found } = h.made.worth(OWNER, mine.id, { known: 'heard', source: 'A parent', what: saves.what, use: saves.use, amount: 8 });
  assert.deepEqual([found.amount, found.known, found.worth], [8, 'heard', null]);
});

test('every step that works for customers starts from what the change is worth to them, and never asks all of it', () => {
  const { h, id } = trying();
  h.made.worth(OWNER, id, { known: 'heard', source: 'Three parents', worth: 5 });
  const about = step => h.made.forMeeting(step).context;
  assert.ok(!about('offer').includes(VALUE.name), 'nobody builds on an idea that hasn’t been tried');
  h.made.tried(OWNER, id, { before: 40, after: 30 });
  assert.match(about('offer'), /The team builds on made-1, the change “A list in any order → A list in the order of the shop”\. Opportunity cost saved: 10 minutes in the shop a week\.[\s\S]*That is worth €5 a week, or €0\.50 for each\.[\s\S]*it takes a share of what the change is worth to them, and never all of it\. A number that is still a guess is no promise/);
  assert.ok(!about(LEVERAGE).includes('never all of it'), 'the map asks for a new idea, not for a price');
});

test('the owner’s own words don’t undo a test that was done, and another test asks for a new one', () => {
  const { h, id } = trying();
  h.made.tried(OWNER, id, { before: 40, after: 30 });
  const better = h.made.save(OWNER, LEVERAGE, { ...version(h, LEVERAGE), title: 'The list, in better words' });
  assert.equal(better.status, 'in_use');
  assert.equal(better.trial.after, 30);
  /* Without a sheet of its own the owner's version keeps the last one. */
  assert.deepEqual(h.made.save(OWNER, LEVERAGE, { ...version(h, LEVERAGE), sheet: undefined }).sheet, sheet());
  const other = h.made.save(OWNER, LEVERAGE, { ...version(h, LEVERAGE), sheet: sheet({ measure: { what: 'forgotten things', better: 'less', least: 1, percent: false } }) });
  assert.equal(other.status, 'trying');
  assert.equal(other.trial, undefined);
});

test('without a yes the owner still tries it, and another idea every week when the owner wants that', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'zero');
  h.workflow.set(OWNER, LEVERAGE, { ask: false, repeat: 'week' });
  const m = makes(h, LEVERAGE);
  assert.equal(m.status, 'trying');
  assert.equal(h.approvals.list({ status: 'pending' }).length, 0);
  h.made.tried(OWNER, m.id, { before: 40, after: 20 });
  assert.equal(h.workflow.next().subject, 'offer');
  clock.advance(7);
  assert.equal(h.workflow.next().subject, LEVERAGE);
  const next = makes(h, LEVERAGE, { title: 'Another one' });
  assert.deepEqual(h.made.inUse().map(x => x.id), [m.id], 'the one that held stays until another does');
  h.made.tried(OWNER, next.id, { before: 40, after: 39 });
  assert.deepEqual(h.made.inUse().map(x => x.id), [m.id]);
  const third = makes(h, LEVERAGE, { title: 'A third' });
  h.made.tried(OWNER, third.id, { before: 40, after: 30 });
  assert.deepEqual(h.made.inUse().map(x => x.id), [third.id]);
});

test('the numbers are held against what was agreed, up or down, in a percentage or in all', () => {
  const m = (better, least, percent) => ({ what: 'x', better, least, percent });
  for (const [measure, before, after, held, text] of [
    [m('less', 10, true), 40, 36, true, /From 40 to 36: 10% less\. It holds, because it had to go down by at least 10%\./],
    [m('less', 10, true), 40, 37, false, /7\.5% less\. It doesn’t hold/], [m('less', 10, true), 40, 50, false, /25% more\. It doesn’t hold/],
    [m('more', 2, false), 0, 2, true, /From 0 to 2: 2 more\. It holds, because it had to go up by at least 2\./], [m('more', 2, false), 5, 5, false, /no difference/],
    [m('more', 20, true), 0, 1, true, /something where there was nothing/], [m('more', 20, true), 0, 0, false, /no difference/],
    [m('more', 0.3, false), 0.1, 0.4, true, /0\.3 more/], [m('more', 5, false), 1200, 1100, false, /From 1,200 to 1,100: 100 less/],
  ]) {
    const r = judge(measure, before, after);
    assert.equal(r.held, held, r.text);
    assert.match(r.text, text);
  }
});

test('a business that spends nothing works: the smallest team, no money granted, and a free test launches', () => {
  const { h } = workspace({ pve: false });
  h.pve.importMarkdown(OWNER, BUSINESS_MD.replace('[C1] Advertising costs at most €150 a day.', '[C1] It starts with nothing: no money for advertising.').replace('daily_spend <= 150', 'daily_spend <= 0'), { id: 'business' });
  assert.equal(h.autonomy.budget().limit, 0);
  assert.equal(h.seats().size, 3);
  assert.equal(h.seats().why, 'The business spends nothing (business:C1), so the team has its smallest size: 3 agents.');
  assert.match(h.spend.request(OWNER, { amount: 5, purpose: 'A flyer', serves: ['business:P1'] }).blocked[0], /business budget of 0 EUR/);
  h.workflow.use(OWNER, 'zero');
  const m = makes(h, LEVERAGE);
  h.made.use(OWNER, m.id);
  h.made.tried(OWNER, m.id, { before: 40, after: 30 });
  for (const step of ['offer', 'content']) h.made.use(OWNER, makes(h, step).id);
  const paid = readyTest(h);
  assert.match(h.experiments.launch(OWNER, paid.id, { dailySpend: 10 }).blocked[0], /business budget of 0 EUR/);
  assert.equal(h.experiments.launch(OWNER, paid.id, { dailySpend: 0 }).launched, true);
  assert.equal(h.experiments.get(paid.id).status, 'running');
});

test('the step comes with the harness and is never the default', () => {
  const s = LIBRARY.find(x => x.id === LEVERAGE);
  assert.equal(s.sheet, true);
  assert.equal(LIBRARY.filter(x => x.sheet).length, 1);
  assert.equal(s.rank, Math.min(...LIBRARY.map(x => x.rank)));
  assert.notEqual(SETS[0].id, 'zero');
  /* Plugged into any workflow it goes first, and shared it is only its name. */
  const { h } = workspace();
  h.workflow.plug(OWNER, LEVERAGE);
  assert.equal(h.workflow.get().order[0].id, LEVERAGE);
  assert.deepEqual(h.workflow.share().steps[0], LEVERAGE);
});
