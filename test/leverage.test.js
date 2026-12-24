/* The leverage map: an idea runs on what is there already, its first test costs nothing, what it may cost
   later stands apart, and what the owner measured once decides whether the team builds on it. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { LIBRARY, SETS } from '../src/workflow.js';
import { WAYS, SOURCES, CHANGES, PROCESSES, PAID, PARTS, LEVERAGE, MAX_MINUTES, amountsIn, checkSheet, judge, mapText, sheetLines } from '../src/leverage.js';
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
    assert.ok(c.name && c.before && c.after && c.who && c.test && c.measure, c.id);
    assert.deepEqual(amountsIn(c.test), [], c.id);
  }
  for (const way of Object.keys(WAYS)) assert.ok(CHANGES.some(c => c.way === way) && PROCESSES.some(p => p.way === way), way);
  /* As text for an agent it says all of it, and stays short enough to read before every draft. */
  const text = mapText();
  for (const x of [...SOURCES, ...CHANGES, ...PROCESSES]) assert.ok(text.includes(x.name), x.name);
  assert.ok(text.length < 8000, String(text.length));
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
    [{ costs: [{ amount: 5 }] }, /what each cost is for/], [{ costs: [{ what: 'A van', amount: 'a lot' }] }, /null while nobody knows it/], [{ costs: [{ what: 'A van', amount: 5, every: 'hour' }] }, /every is one of/],
  ]) refused(() => checkSheet(sheet(more)), message);
  refused(() => checkSheet(null), /comes with its test sheet/);
  /* A cost of nothing is no cost, and one nobody knows yet is said to be that. */
  assert.deepEqual(checkSheet(sheet({ costs: [{ what: 'A rack you have', amount: 0 }, { what: 'A van' }] })).costs, [{ what: 'A van', amount: null, every: 'once' }]);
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
