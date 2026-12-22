import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { run, nextStep, todo, goOn } from '../app/agents.js';
import { parseNumber, typeIn, typesIn, keepTyping, dayForm, openDays, filledDays, saveDay, oddities, wouldEnd, savedText, importFile, expectFile, exampleFile, sourcesView, lateFiles, ranOn } from '../app/numbers.js';
import { addDays, localDay, growthViews } from '../app/words.js';
import { clock, working, started } from './business.js';

const DAY = 86400000, HOUR = 3600000;

/** A running test whose owner types the numbers in. */
async function typing(now = clock(), faults) {
  const { h, ask } = await working(faults, now);
  await started(h, ask, typeIn);
  return { h, ask, now };
}

/** Fills in a day: { A: [trials, paid, refunds, money in, paid back], B: [...] } and everything else. */
const fill = (h, day, versions, rest = {}) => saveDay(h, day, {
  ...Object.fromEntries(Object.entries(versions).flatMap(([v, [trial, paid, refunds, into, back]]) => [['trial', trial], ['paid', paid], ['refunds', refunds], ['@in', into], ['@back', back]].filter(([, x]) => x !== undefined).map(([f, x]) => [`exp-1|${v}|${f}`, String(x)]))),
  ...Object.fromEntries(Object.entries(rest).map(([k, x]) => [`rest||${k}`, String(x)])),
});
const total = h => h.data.money({ days: 84 });
const seen = (h, day) => Object.fromEntries(Object.entries(dayForm(h, day).values).filter(([, x]) => x !== ''));

test('numbers are read the way people type them', () => {
  const says = { '': 0, ' ': 0, 12: 12, '1.250': 1250, '1,250.50': 1250.5, '1.234,56': 1234.56, '12,5': 12.5, '€12': 12, '€ 1.250': 1250, '12.50 EUR': 12.5, '0,125': 0.125, '12.345.678': 12345678, '3 000': 3000, '-3': -3 };
  for (const [text, n] of Object.entries(says)) assert.equal(parseNumber(text), n, text);
  for (const text of ['abc', '12a5', '--3', '.', '€']) assert.ok(Number.isNaN(parseNumber(text)), text);
});

test('typing the numbers in settles what a test needs, and the team goes on', async () => {
  const { h, ask } = await working();
  assert.equal(typesIn(h), false);
  assert.equal(keepTyping(h), false, 'nothing is set up until the owner chooses it');
  await run(h, ask);
  assert.equal(todo(h)[0].kind, 'data');
  assert.equal(typeIn(h), true);
  assert.equal(typeIn(h), false, 'once is enough');
  assert.deepEqual(h.store.get('source', 'typed-counts').provides, ['paid', 'trial', 'refunds']);
  assert.equal(h.store.get('source', 'typed-money').kind, 'payments');
  assert.equal(nextStep(h).kind, 'launch');
  await run(h, ask);
  assert.equal(todo(h)[0].kind, 'approval');

  /* Without a test, the owner can already keep the money. */
  const early = await working();
  typeIn(early.h);
  assert.deepEqual(early.h.data.sources().map(s => s.id), ['typed-money']);
  const today = localDay(early.h.now());
  saveDay(early.h, today, { 'rest||payment': '120', 'rest||cost': '€ 45,50' });
  assert.equal(total(early.h).profit, 74.5);
  assert.deepEqual(filledDays(early.h), [{ day: today, in: 120, out: -45.5 }]);
  /* When the team designs a test later, its counts join by themselves. */
  await run(early.h, early.ask);
  assert.equal(keepTyping(early.h), true);
  assert.equal(nextStep(early.h).kind, 'launch');
});

test('a day is asked in the plan’s words, saved as rows, and read back into the form', async () => {
  const { h, now } = await typing();
  now.add(DAY);
  const day = localDay(h.now()), before = addDays(day, -1);
  const form = dayForm(h, before);
  assert.deepEqual(form.tests[0].fields.map(f => f.label), ['Trials', 'Paying customers', 'Refunds (how many)', 'Money in (€)', 'Money paid back (€)']);
  assert.deepEqual(form.tests[0].versions, [{ id: 'A', name: 'Control' }, { id: 'B', name: 'Guided week' }]);
  assert.deepEqual(form.rest.map(f => f.label), ['Money in (€)', 'Money paid back (€)', 'Costs (€)']);
  assert.equal(form.filled, false);
  assert.deepEqual(openDays(h), [before]);

  const r = fill(h, before, { A: [51, 4, 0, 24], B: [49, 7, '', '42,01'] }, { payment: 10, cost: 30 });
  assert.equal(savedText(h, before, r), 'Saved the numbers for yesterday.');
  assert.deepEqual(openDays(h), []);
  const values = dayForm(h, before).values;
  assert.deepEqual([values['exp-1|A|trial'], values['exp-1|B|paid'], values['exp-1|B|refunds'], values['exp-1|B|@in'], values['exp-1|A|@back'], values['rest||cost']], ['49', '7', '0', '42.01', '0', '30'].map((x, i) => (i ? x : '51')));
  assert.equal(total(h).profit, 46.01);
  const people = h.experiments.profit(h.experiments.load('exp-1'));
  assert.deepEqual(people.map(p => [p.units, p.payers, p.total]), [[51, 4, 24], [49, 7, 42.01]], 'the money is shared over the people who paid, to the cent');

  assert.equal(savedText(h, before, saveDay(h, before, dayForm(h, before).values)), 'Nothing changed.');
});

test('changing a day adds the difference, and never rewrites a row', async () => {
  const { h, now } = await typing();
  now.add(DAY);
  const day = addDays(localDay(h.now()), -1);
  fill(h, day, { A: [51, 4, 0, 24], B: [49, 7, 0, 42] });
  const first = ['typed-counts', 'typed-money'].flatMap(s => h.store.observations(s));
  now.add(HOUR);
  fill(h, day, { A: [50, 3, 0, 18], B: [60, 7, 1, 49, 7] }, { payment: 5 });
  const all = ['typed-counts', 'typed-money'].flatMap(s => h.store.observations(s));
  assert.deepEqual(all.filter(r => first.some(f => f.id === r.id)), first, 'the first rows are as they were');
  assert.ok(all.some(r => r.metric === 'trial' && r.value === -1), 'a count goes down with a row of its own');
  assert.ok(all.every(r => all.filter(x => x.id === r.id).length === 1));
  const exp = h.experiments.load('exp-1');
  assert.deepEqual([exp.data.A.counts, exp.data.B.counts], [{ trial: 50, paid: 3, refunds: 0 }, { trial: 60, paid: 7, refunds: 1 }]);
  assert.deepEqual(h.experiments.profit(exp).map(p => [p.payers, p.total]), [[3, 18], [6, 42]], 'who got everything back paid nothing');
  assert.equal(total(h).profit, 18 + 42 + 5);
  assert.deepEqual(seen(h, day), {
    'exp-1|A|trial': '50', 'exp-1|A|paid': '3', 'exp-1|A|refunds': '0', 'exp-1|A|@in': '18', 'exp-1|A|@back': '0', 'exp-1|B|trial': '60', 'exp-1|B|paid': '7', 'exp-1|B|refunds': '1', 'exp-1|B|@in': '49', 'exp-1|B|@back': '7',
    'rest||payment': '5', 'rest||refund': '0', 'rest||cost': '0',
  });
  /* Taking the refund away again, and all the money. */
  fill(h, day, { A: [50, 3, 0, 18], B: [60, 7, 0, 0, 0] });
  assert.deepEqual(h.experiments.profit(h.experiments.load('exp-1')).map(p => [p.payers, p.total]), [[3, 18], [0, 0]]);
});

test('a slip that would spoil the test is refused in words that say what to change', async () => {
  const { h, now } = await typing();
  const d1 = localDay(h.now()), d2 = addDays(d1, 1);
  now.add(2 * DAY);
  const count = () => h.store.dump().observations.length;
  const refuse = (day, versions, re, rest) => { const n = count(); assert.throws(() => fill(h, day, versions, rest), re); assert.equal(count(), n, 'nothing is saved'); };
  refuse(d1, { A: [10, 12, 0, 72], B: [10, 1, 0, 6] }, /^HarnessError: Version A would have more paying customers \(12\) than trials \(10\) since the test began\. Check both numbers/);
  refuse(d1, { A: [10, 0, 0, 72], B: [10, 1, 0, 6] }, /Version A: money came in, but nobody paid\. Fill in how many people paid\./);
  refuse(d1, { A: ['ten', 1, 0, 6], B: [10, 1.5, 0, 6] }, /Version A, trials: fill in a number, 0 or more\. Version B, paying customers: fill in a whole number\./);
  refuse(d1, { A: [10, 1, 1, 6, 7], B: [10, 1, 0, 6] }, /Version A: more was paid back than the €6 its people have paid/);
  refuse(d1, { A: [10, 1, 0, 6], B: [10, 1, 0, 6] }, /Everything else, costs: fill in a number, 0 or more/, { cost: '-5' });
  refuse(addDays(d1, 9), {}, /That day hasn’t come yet/);
  fill(h, d1, { A: [30, 5, 0, 30], B: [30, 5, 0, 30] });
  /* The next day: a renewal without anyone new goes to the people who paid before, and so do refunds. */
  fill(h, d2, { A: [20, 0, 1, 30, 6], B: [20, 1, 6, 6, 36] });
  assert.deepEqual(h.experiments.profit(h.experiments.load('exp-1')).map(p => [p.payers, p.total]), [[5, 54], [0, 0]]);
  refuse(d1, { A: [30, 5, 0, 30], B: [30, 1, 0, 6] }, /Version B: on a later day more was paid back than this leaves\. Change that day first\./);
  assert.deepEqual(oddities(h, d2, { 'exp-1|A|trial': '40', 'exp-1|B|trial': '4000' }), ['4,000 trials for version B in one day is far more than the 50 the team expected.']);
});

test('typed numbers decide a test like any real data, and the team goes on', async () => {
  const { h, ask, now } = await typing();
  const n = h.experiments.get('exp-1').design.perVariant;
  const days = 10, each = Math.ceil(n / days);
  let ended = [];
  for (let i = 0; i < days; i++) {
    const day = localDay(h.now());
    now.add(DAY);
    assert.equal(h.experiments.get('exp-1').status, 'running');
    const paid = [Math.round(each * 0.08), Math.round(each * 0.16)];
    /* The owner hears it before the numbers that finish the test are saved: they can't change afterwards. */
    const rows = h.store.dump().observations.length;
    assert.deepEqual(wouldEnd(h, day, { 'exp-1|A|trial': String(each), 'exp-1|A|paid': String(paid[0]), 'exp-1|A|@in': String(paid[0] * 6), 'exp-1|B|trial': String(each), 'exp-1|B|paid': String(paid[1]), 'exp-1|B|@in': String(paid[1] * 6) }),
      i === days - 1 ? [{ id: 'exp-1', title: 'A guided first week' }] : []);
    assert.equal(h.store.dump().observations.length, rows, 'trying it out saves nothing');
    ended = fill(h, day, { A: [each, paid[0], 0, paid[0] * 6], B: [each, paid[1], i % 3 ? 0 : 1, paid[1] * 6, i % 3 ? 0 : 6] }, { cost: 20 }).ended;
  }
  assert.deepEqual(ended, ['exp-1']);
  const exp = h.experiments.get('exp-1');
  assert.equal(exp.status, 'concluded');
  assert.equal(exp.result.winner, 'B');
  assert.equal(nextStep(h).kind, 'draft', 'what it showed is the next meeting');
  assert.deepEqual(dayForm(h, localDay(h.now())).tests, [], 'a finished test asks for nothing');
  assert.deepEqual(dayForm(h, addDays(localDay(h.now()), -1)).closed, ['A guided first week'], 'and says so on a day it was filled in for');
  assert.deepEqual(dayForm(h, localDay(h.now())).closed, []);
  await run(h, ask);
});

test('only what nothing else brings in is asked, and who paid when no count says it', async () => {
  const { h, now } = await typing();
  now.add(DAY);
  const day = addDays(localDay(h.now()), -1);
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['trial', 'paid'] });
  assert.deepEqual(dayForm(h, day).tests[0].fields.map(f => f.id), ['refunds', '@payers', '@in', '@back']);
  saveDay(h, day, { 'exp-1|A|@payers': '2', 'exp-1|A|@in': '12', 'exp-1|B|@payers': '3', 'exp-1|B|@in': '18' });
  assert.equal(dayForm(h, day).values['exp-1|B|@payers'], '3');
  assert.deepEqual(h.store.experimentMoney('exp-1').filter(r => r.total).length, 5);
  h.data.addSource(OWNER, { id: 'stripe', kind: 'payments', provides: ['payment', 'refund'] });
  const form = dayForm(h, day);
  assert.deepEqual([form.tests[0].fields.map(f => f.id), form.rest.map(f => f.id)], [['refunds'], ['cost']]);
});

test('the days to fill in follow the test: from its start, without the days it was paused', async () => {
  const { h, now } = await typing();
  const d = i => addDays(localDay('2027-03-01T09:00:00Z'), i);
  assert.deepEqual(openDays(h), [], 'the first day isn’t over yet');
  now.add(DAY);
  h.stop(OWNER, 'Holiday');
  now.add(3 * DAY);
  goOn(h);
  now.add(DAY);
  assert.deepEqual(openDays(h), [d(0), d(1), d(4)]);
  assert.equal(ranOn(h, h.experiments.get('exp-1'), d(2)), false);
  saveDay(h, d(1), {});
  assert.deepEqual(openDays(h), [d(0), d(4)], 'an empty day is a day with zeros');
  assert.equal(h.data.coverage('trial', h.experiments.get('exp-1').startedAt).fresh, true);
});

test('a day can be filled in at any hour, wherever the owner is', async () => {
  const zone = process.env.TZ;
  try {
    for (const tz of ['Pacific/Kiritimati', 'America/Los_Angeles', 'Europe/Amsterdam']) {
      process.env.TZ = tz;
      for (const hour of [0, 5, 11, 13, 19, 23]) {
        const { h, now } = await typing(clock(new Date(Date.UTC(2027, 2, 1, hour, 30)).toISOString()));
        const first = localDay(h.now());
        fill(h, first, { A: [5, 1, 0, 6], B: [5, 1, 0, 6] }, { cost: 1 });
        now.add(3 * HOUR);
        fill(h, first, { A: [4, 1, 0, 6], B: [6, 1, 0, 6] }, { cost: 2 });
        now.add(DAY);
        const next = localDay(h.now());
        assert.notEqual(next, first);
        fill(h, next, { A: [5, 0, 0, 0], B: [5, 0, 0, 0] });
        const exp = h.experiments.load('exp-1');
        assert.deepEqual([exp.data.A.counts.trial, exp.data.B.counts.trial, total(h).profit], [9, 11, 10], `${tz}, started at ${hour}:30 UTC`);
        assert.equal(dayForm(h, first).values['exp-1|A|trial'], '4');
        /* The first minute of the first day people count, for a test that waits. */
        const late = await typing(clock(new Date(Date.UTC(2027, 2, 1, hour, 30)).toISOString()), { wait: 3 });
        const day = addDays(localDay(late.h.now()), 3);
        late.now.set(new Date(`${day}T00:01:00`).toISOString());
        fill(late.h, day, { A: [5, 1, 0, 6], B: [5, 1, 0, 6] });
        assert.equal(late.h.experiments.load('exp-1').data.A.counts.trial, 5, `${tz}, a wait of 3 from ${hour}:30 UTC`);
      }
    }
  } finally {
    if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
  }
});

test('where people came from is optional, and lets the team notice organic growth', async () => {
  const { h } = await working();
  typeIn(h);
  const now = clock('2027-03-01T09:00:00Z');
  h.now = now;
  const flagged = [];
  for (let week = 0; week < 8; week++) {
    const day = localDay(h.now());
    const r = saveDay(h, day, { 'from|organic_social|new_people': String(week < 5 ? 40 + week : 90 + week * 10), 'from|ads|new_people': '50' });
    flagged.push(...r.growth);
    now.add(7 * DAY);
  }
  saveDay(h, localDay(h.now()), {});
  assert.equal(h.growth.list({ open: true }).length, 1);
  const [g] = growthViews(h);
  assert.equal(g.title, 'More people come through social media posts');
  assert.match(g.text, /^About \d+ new people a week, up from about \d+\.$/);
  assert.match(g.next, /^Nobody paid for that\. The team finds out why/);
});

test('a file or a pasted table comes in from wherever the owner says', async () => {
  const { h, now } = await typing();
  now.add(DAY);
  const day = addDays(localDay(h.now()), -1);
  /* Semicolons and decimal commas, as a spreadsheet writes them in much of Europe. */
  const r = importFile(h, { from: 'My web shop', text: `at;metric;value;currency;unit;experiment;version\n${day};payment;"12,50";EUR;anna@example.com;A guided first week;B\n${day};payment;6;eur;bob;exp-1;A`, name: 'march.csv' });
  assert.deepEqual([r.source, r.added], ['my-web-shop', 2]);
  assert.equal(h.store.get('source', 'my-web-shop').kind, 'payments');
  assert.equal(total(h).profit, 18.5);
  /* Tabs, as pasted from a table, and the plan's own words for what is counted. */
  const t = importFile(h, { from: 'My web shop', text: `at\tmetric\tvalue\texperiment\tversion\n${day}\tPaying customers\t2\tA guided first week\tB\n${day}\tTrials\t1.200\texp-1\tB` });
  assert.equal(t.added, 2);
  assert.deepEqual(h.experiments.load('exp-1').data.B.counts, { paid: 2, trial: 1200 });
  assert.deepEqual(dayForm(h, day).tests[0].fields.map(f => f.id), ['refunds'], 'what the file brings in isn’t asked any more');
  assert.match(sourcesView(h)[0].text, /^Payments, paying customers and trials: 4 rows, last brought in today\.$/);

  assert.throws(() => importFile(h, { from: '', text: 'at,metric,value' }), /Say where these numbers come from/);
  assert.throws(() => importFile(h, { from: 'Stripe', text: 'date,amount\n1,2' }), /needs a header row with at least at, metric and value/);
  assert.throws(() => importFile(h, { from: 'Stripe', text: `at,metric,value\n22-12-2026,paid,3` }), /"at" is a date or time/);
  assert.equal(h.store.get('source', 'stripe'), null, 'a file that can’t be read leaves nothing behind');

  /* The example works as it is. */
  const { h: fresh } = await typing();
  assert.ok(importFile(fresh, { from: 'Example', text: exampleFile(fresh) }).added >= 7);
});

test('typed numbers survive saving and loading', async () => {
  const { h, now } = await typing();
  now.add(DAY);
  const day = addDays(localDay(h.now()), -1);
  fill(h, day, { A: [51, 4, 0, 24], B: [49, 7, 0, 42] });
  const again = new Harness({ store: MemoryStore.load(JSON.parse(JSON.stringify(h.store.dump()))), now });
  assert.deepEqual(dayForm(again, day), dayForm(h, day));
  saveDay(again, day, { ...dayForm(again, day).values, 'exp-1|A|trial': '52' });
  assert.equal(again.experiments.load('exp-1').data.A.counts.trial, 52);
});

test('the owner can say the numbers will come in a file, and hears when one is late', async () => {
  const now = clock();
  const { h, ask } = await working({}, now);
  await started(h, ask, () => expectFile(h, 'Google Analytics'));
  assert.deepEqual(h.data.sources().map(s => [s.id, s.kind, s.provides]), [['google-analytics', 'payments', ['paid', 'trial', 'refunds', 'payment', 'refund', 'fee']]]);
  assert.throws(() => expectFile(h, 'Stripe'), /come in already/);
  assert.throws(() => expectFile(h, 'My typed notes and'.slice(3)), /taken by the numbers you type in/);
  now.add(DAY);
  assert.deepEqual(lateFiles(h, 'exp-1'), [], 'a test that just started waits a little');
  now.add(2 * DAY);
  assert.deepEqual(lateFiles(h, 'exp-1'), ['Google Analytics']);
  importFile(h, { from: 'Google Analytics', text: exampleFile(h) });
  assert.deepEqual(lateFiles(h, 'exp-1'), []);

  /* Counts come from one place and payments from another: only what is missing is expected. */
  const two = await working();
  await run(two.h, two.ask);
  two.h.data.addSource(OWNER, { id: 'web-shop', kind: 'analytics', provides: ['trial', 'paid'] });
  expectFile(two.h, 'Web shop');
  assert.deepEqual(two.h.data.sources().map(s => [s.id, s.kind, s.provides]), [['web-shop', 'analytics', ['trial', 'paid']], ['web-shop-payments', 'payments', ['refunds', 'payment', 'refund', 'fee']]]);
  assert.equal(nextStep(two.h).kind, 'launch');
});

test('when people pay only after a free trial, nobody is asked for or counted before it is over', async () => {
  const { h, now } = await typing(clock(), { wait: 14 });
  const d = i => addDays(localDay('2027-03-01T09:00:00Z'), i);
  now.add(3 * DAY);
  const early = dayForm(h, d(2));
  assert.deepEqual([early.tests, early.early], [[], [{ title: 'A guided first week', wait: 14, from: d(14) }]]);
  assert.deepEqual(openDays(h), [], 'the days before that aren’t missing');
  saveDay(h, d(2), { 'rest||cost': '5' });
  assert.equal(total(h).profit, -5, 'other money can be kept all along');
  assert.throws(() => importFile(h, { from: 'Google Analytics', text: `at,metric,value,experiment,version\n${d(2)},trial,9,exp-1,A` }), /only 14 days after someone started/);
  now.add(11 * DAY);
  assert.deepEqual([openDays(h), dayForm(h, d(14)).tests.map(t => t.wait), dayForm(h, d(14)).early], [[], [14], []], 'today they count for the first time');
  now.add(DAY);
  assert.deepEqual(openDays(h), [d(14)]);
  fill(h, d(14), { A: [50, 4, 0, 24], B: [50, 7, 0, 42] });
  assert.deepEqual(h.experiments.profit(h.experiments.load('exp-1')).map(p => [p.units, p.payers]), [[50, 4], [50, 7]]);

  const later = clock();
  const files = await working({ wait: 14 }, later);
  await started(files.h, files.ask, () => expectFile(files.h, 'Stripe'));
  later.add(15 * DAY);
  assert.deepEqual(lateFiles(files.h, 'exp-1'), []);
  later.add(DAY);
  assert.deepEqual(lateFiles(files.h, 'exp-1'), ['Stripe']);
});
