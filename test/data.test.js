import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER, SYSTEM } from '../src/harness.js';
import { workspace, readyTest } from './helpers.js';

const pay = (h, id, value, extra = {}) => ({ id, at: h.now(), metric: 'payment', value, currency: 'EUR', ...extra });

test('only the owner connects sources and imports data; agents only read it', () => {
  const { h } = workspace({ sources: false });
  assert.throws(() => h.data.addSource('ana', { id: 'stripe', kind: 'payments', provides: 'payment' }), /Only the owner connects data sources/);
  assert.throws(() => h.data.addSource(OWNER, { id: 'Stripe!', kind: 'payments', provides: 'payment' }), /A source id is/);
  assert.throws(() => h.data.addSource(OWNER, { id: 'stripe', kind: 'bank', provides: 'payment' }), /kind is one of: payments, analytics, ads, costs, other/);
  assert.throws(() => h.data.addSource(OWNER, { id: 'stripe', kind: 'payments' }), /Say which metrics/);
  assert.throws(() => h.data.addSource(OWNER, { id: 'stripe', kind: 'payments', provides: 'payment-amount' }), /isn't a metric name/);
  const s = h.data.addSource(OWNER, { id: 'stripe', kind: 'payments', provides: 'payment, refund,fee' });
  assert.deepEqual(s.provides, ['payment', 'refund', 'fee']);
  assert.throws(() => h.data.ingest('ana', 'stripe', [pay(h, 'p1', 6)]), /Agents read it; they can’t report it/);
  assert.equal(h.data.ingest(SYSTEM, 'stripe', [pay(h, 'p1', 6)]).added, 1, 'a scheduled job the owner runs may import');
  assert.equal(h.data.sources()[0].rows, 1);
  assert.equal(h.data.sources()[0].fresh, true);
});

test('an import is all or nothing, and never overwrites what came before', () => {
  const { h } = workspace();
  const good = pay(h, 'p1', 6);
  assert.throws(() => h.data.ingest(OWNER, 'payments', [good, { at: h.now(), metric: 'ads', value: -30, currency: 'EUR' }]),
    /^HarnessError: Nothing was imported: 1 row can't be read\. Row 2: payments doesn't provide "ads"/);
  assert.equal(h.data.sources().find(s => s.id === 'payments').rows, 0, 'the good row went back out too');
  assert.deepEqual(h.data.ingest(OWNER, 'payments', [good, pay(h, 'p2', 6)]).added, 2);
  const again = h.data.ingest(OWNER, 'payments', [good, pay(h, 'p2', 6)]);
  assert.deepEqual([again.added, again.duplicates], [0, 2], 'importing the same file twice changes nothing');
  assert.throws(() => h.data.ingest(OWNER, 'payments', [pay(h, 'p1', 60)]), /Row "p1" was imported before with a different value/);
  const errors = [
    [{ at: h.now(), metric: 'trial', value: 1.5 }, /A count is a whole number/],
    [{ at: h.now(), metric: 'trial', value: -1 }, /A count is a whole number/],
    [{ at: h.now(), metric: 'trial', value: '' }, /value is a number/],
    [{ at: 'yesterday', metric: 'trial', value: 1 }, /"at" is a date or time/],
    [{ at: '2030-01-01', metric: 'trial', value: 1 }, /is in the future/],
    [{ at: h.now(), metric: 'trial', value: 1, version: 'B' }, /A version needs its experiment/],
  ];
  for (const [row, message] of errors) assert.throws(() => h.data.ingest(OWNER, 'analytics', [row]), message);
  assert.throws(() => h.data.ingest(OWNER, 'payments', [pay(h, 'p9', 6, { currency: 'USD' })]), /Money is in EUR, the workspace currency, not USD/);
  assert.throws(() => h.setPolicy(OWNER, { currency: 'USD' }), /The money already imported is in EUR/);
});

test('real-world data is append-only in the database itself', () => {
  const { h } = workspace();
  h.data.ingest(OWNER, 'payments', [pay(h, 'p1', 6)]);
  assert.throws(() => h.store.db.prepare('UPDATE observations SET value = 600').run(), /append-only/);
  assert.throws(() => h.store.db.prepare('DELETE FROM observations').run(), /append-only/);
});

test('rows for a test: counts need their version, money needs the person who paid, and the split gives the version', () => {
  const { h } = workspace();
  const e = readyTest(h);
  const row = extra => ({ at: h.now(), metric: 'trial', value: 1, experiment: e.id, ...extra });
  assert.throws(() => h.data.ingest(OWNER, 'analytics', [row({ version: 'A' })]), /never launched, so it has no data/);
  h.setPolicy(OWNER, { launchLevel: 0 });
  h.experiments.launch('ana', e.id);
  assert.throws(() => h.data.ingest(OWNER, 'analytics', [row({})]), /needs its version/);
  assert.throws(() => h.data.ingest(OWNER, 'analytics', [row({ version: 'C' })]), /has versions A, B, not C/);
  assert.throws(() => h.data.ingest(OWNER, 'analytics', [row({ version: 'A', at: '2027-01-01' })]), /before exp-1 started/);
  assert.throws(() => h.data.ingest(OWNER, 'payments', [pay(h, 'p1', 6, { experiment: e.id })]), /comes per unit \(the person who paid\)/);
  h.data.ingest(OWNER, 'payments', [pay(h, 'p1', 6, { experiment: e.id, unit: 'user-7' })]);
  const [money] = h.store.experimentMoney(e.id);
  assert.deepEqual(money, { variant: h.experiments.assign(e.id, 'user-7'), unit: 'user-7', total: 6 });
});

test('files: CSV with a header, JSON Lines and JSON arrays; times become UTC', () => {
  const { h } = workspace();
  const csv = 'id,at,metric,value,currency,note\n' +
    'ch_1,2027-01-04,payment,6.00,EUR,"first, of many"\n' +
    'ch_2,2027-01-04 10:00,payment,6,EUR,\n' +
    're_1,2027-01-04T10:30:00+0100,refund,-6,eur,"a ""quoted"" reason"';
  const rows = h.data.parse(csv, 'stripe.csv');
  assert.equal(rows.length, 3);
  assert.equal(rows[0].note, 'first, of many');
  assert.equal(rows[2].note, 'a "quoted" reason');
  assert.equal(h.data.ingest(OWNER, 'payments', rows).added, 3);
  const stored = h.store.db.prepare('SELECT ext_id, at, value, currency FROM observations ORDER BY seq').all().map(r => ({ ...r }));
  assert.deepEqual(stored.map(r => r.at), ['2027-01-04T00:00:00.000Z', '2027-01-04T10:00:00.000Z', '2027-01-04T09:30:00.000Z']);
  assert.deepEqual(stored.map(r => r.currency), ['EUR', 'EUR', 'EUR']);
  assert.equal(h.data.parse('{"at":"2027-01-04","metric":"trial","value":3}\n\n{"at":"2027-01-04","metric":"paid","value":1}', 'day.jsonl').length, 2);
  assert.equal(h.data.parse('[{"at":"2027-01-04","metric":"trial","value":3}]').length, 1);
  assert.throws(() => h.data.parse('[{"at":', 'x.json'), /isn't valid JSON/);
  assert.throws(() => h.data.parse('date,amount\n2027-01-04,6', 'x.csv'), /needs a header row with at least at, metric and value/);
  assert.deepEqual(h.data.parse('', 'empty.csv'), []);
});

test('money: profit is money in minus money out, per week, from the sources only', () => {
  const { h, clock } = workspace();
  h.data.addSource(OWNER, { id: 'ads', kind: 'ads', provides: ['ads'] });
  for (let day = 0; day < 10; day++) {
    h.data.ingest(OWNER, 'payments', [pay(h, `p${day}`, 60)]);
    h.data.ingest(OWNER, 'ads', [{ at: h.now(), metric: 'ads', value: -20, currency: 'EUR' }]);
    clock.advance(1);
  }
  h.data.ingest(OWNER, 'payments', [{ id: 'r1', at: h.now(), metric: 'refund', value: -60, currency: 'EUR' }]);
  const m = h.data.money({ days: 14 });
  assert.deepEqual([m.in, m.out, m.profit], [600, -260, 340]);
  assert.deepEqual(m.byMetric, [{ metric: 'payment', total: 600 }, { metric: 'refund', total: -60 }, { metric: 'ads', total: -200 }]);
  assert.equal(m.weeks.length, 2);
  assert.equal(m.weeks.reduce((t, w) => t + w.profit, 0), 340);
  assert.equal(m.measured, true);
  assert.equal(m.note, null);
  clock.advance(3);
  assert.match(h.data.money().note, /more than two days old/);
  assert.match(h.status('ana').profit.note, /more than two days old/, 'agents see profit too');
  const { h: empty } = workspace({ sources: false });
  assert.equal(empty.data.money().measured, false);
  assert.match(empty.data.money().note, /No payments source yet, so profit is unknown/);
});

test('a source that is off can’t import, and its metrics stop counting as measured', () => {
  const { h, clock } = workspace();
  const since = h.now();
  clock.advance(1);
  h.data.ingest(OWNER, 'analytics', [{ at: h.now(), metric: 'trial', value: 5 }]);
  assert.ok(h.data.measured(since).has('refunds'), 'every metric of a source that imported counts as measured: a missing count is 0');
  assert.ok(!h.data.measured(since).has('payment'), 'payments hasn’t imported since then');
  assert.throws(() => h.data.setSource('ana', 'analytics', { status: 'off' }), /Only the owner/);
  h.data.setSource(OWNER, 'analytics', { status: 'off' });
  assert.throws(() => h.data.ingest(OWNER, 'analytics', [{ at: h.now(), metric: 'trial', value: 5 }]), /is off/);
  assert.ok(!h.data.measured(since).has('refunds'));
});

test('a count can be corrected downward with a row of its own, but a day never goes below 0', () => {
  const { h } = workspace();
  const count = (id, value, extra = {}) => ({ id, at: '2027-01-03', metric: 'trial', value, ...extra });
  h.data.ingest(OWNER, 'analytics', [count('a', 10)]);
  assert.throws(() => h.data.ingest(OWNER, 'analytics', [{ at: '2027-01-03', metric: 'trial', value: -2 }]), /To correct one downward, send the difference as a new row with its own id/);
  assert.equal(h.data.ingest(OWNER, 'analytics', [count('a-2', -4)]).added, 1);
  assert.throws(() => h.data.ingest(OWNER, 'analytics', [count('a-3', -7)]), /Row 1: This would take trial on 2027-01-03 below 0/);
  assert.throws(() => h.data.ingest(OWNER, 'analytics', [count('b', -1, { at: '2027-01-04' })]), /on 2027-01-04 below 0/, 'another day has its own total');
  assert.throws(() => h.data.ingest(OWNER, 'analytics', [count('c', -1, { channel: 'referral' })]), /below 0/, 'and so has a channel');
  assert.equal(h.data.ingest(OWNER, 'analytics', [count('a-4', -7), count('a-5', 1)]).added, 2, 'the rows of one import count together');
  assert.equal(h.store.observations('analytics').reduce((n, r) => n + r.value, 0), 0);
});

test('a table may be split by semicolons or tabs, as spreadsheets write and paste it', () => {
  const { h } = workspace();
  const want = [{ at: '2027-01-03', metric: 'payment', value: '6,50', note: 'a; b, c' }, { at: '2027-01-04', metric: 'refund', value: '-6,50' }];
  assert.deepEqual(h.data.parse('at;metric;value;note\n2027-01-03;payment;6,50;"a; b, c"\n2027-01-04;refund;-6,50;', 'x.csv'), want);
  assert.deepEqual(h.data.parse('\r\nat\tmetric\tvalue\tnote\r\n2027-01-03\tpayment\t6,50\ta; b, c\r\n2027-01-04\trefund\t-6,50\t\r\n'), want);
});
