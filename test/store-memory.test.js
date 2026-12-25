import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runDemo } from '../examples/demo.js';
import { Harness, OWNER } from '../src/harness.js';
import { Store } from '../src/store.js';
import { MemoryStore, DUMP_FORMAT } from '../src/store-memory.js';
import { renderReport } from '../src/report.js';
import { seeded } from '../src/util.js';

/* A SQLite workspace in the format of MemoryStore.dump(), so the two can be compared row by row. */
function dumpSqlite(store) {
  const all = sql => store.db.prepare(sql).all();
  const records = {};
  for (const r of all('SELECT kind, id, data, created_at, updated_at FROM records ORDER BY rowid')) {
    (records[r.kind] ||= []).push([r.id, r.data, r.created_at, r.updated_at]);
  }
  return {
    format: DUMP_FORMAT,
    counters: Object.fromEntries(all('SELECT name, n FROM counters ORDER BY name').map(r => [r.name, Number(r.n)])),
    records,
    events: all('SELECT * FROM events ORDER BY seq').map(r => [Number(r.seq), r.at, r.actor, r.type, r.subject, r.data]),
    versions: all('SELECT * FROM versions ORDER BY rowid').map(r => [r.doc, Number(r.version), r.data, r.at, r.by, r.note]),
    observations: all('SELECT * FROM observations ORDER BY seq').map(r => [Number(r.seq), r.source, r.ext_id, r.at, r.metric, r.value, r.currency, r.unit, r.experiment, r.variant, r.channel, r.via, r.batch, r.imported_at]),
  };
}

/* The same "random" bytes in every run, so two runs can be compared. */
function fixedRandom(fn) {
  const original = Object.getOwnPropertyDescriptor(globalThis.crypto, 'getRandomValues');
  const next = seeded(7);
  globalThis.crypto.getRandomValues = a => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(next() * 256); return a; };
  const restore = () => { if (original) Object.defineProperty(globalThis.crypto, 'getRandomValues', original); else delete globalThis.crypto.getRandomValues; };
  return Promise.resolve().then(fn).finally(restore);
}

async function season(store) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-parity-'));
  const lines = [];
  const write = process.stdout.write;
  process.stdout.write = chunk => { lines.push(String(chunk)); return true; };
  try {
    const summary = await fixedRandom(() => runDemo({ out: dir, store }));
    process.stdout.write = write;
    const dump = store ? store.dump() : (() => { const s = new Store(path.join(dir, 'harness-demo.db')); try { return dumpSqlite(s); } finally { s.close(); } })();
    return { summary, dump, text: lines.join('').split('\n').filter(l => !/^The (workspace|owner's view|documents, as Word files):/.test(l)).join('\n'), report: fs.readFileSync(path.join(dir, 'report.html'), 'utf8') };
  } finally {
    process.stdout.write = write;
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('in memory, the demo season ends in the same workspace as in SQLite, row by row', async () => {
  const sqlite = await season();
  const memory = await season(new MemoryStore());
  assert.ok(sqlite.dump.observations.length > 1000 && sqlite.dump.events.length > 150);
  for (const table of ['counters', 'records', 'events', 'versions', 'observations']) {
    assert.deepEqual(memory.dump[table], sqlite.dump[table], `${table} differ`);
  }
  assert.deepEqual(memory.summary, sqlite.summary);
  assert.equal(memory.text, sqlite.text, 'every number the demo prints is the same');
  assert.equal(memory.report, sqlite.report, 'the owner’s report is the same');
});

test('a saved workspace loads back whole, and works on', async () => {
  const store = new MemoryStore();
  await fixedRandom(() => runDemo({ quiet: true, out: fs.mkdtempSync(path.join(os.tmpdir(), 'harness-load-')), store }));
  const saved = JSON.parse(JSON.stringify(store.dump()));
  const copy = MemoryStore.load(saved);
  assert.deepEqual(copy.dump(), store.dump());
  const at = '2027-06-01T09:00:00.000Z';
  const a = new Harness({ store, now: () => at });
  const b = new Harness({ store: copy, now: () => at });
  assert.equal(renderReport(b), renderReport(a));
  assert.deepEqual(b.status(OWNER), a.status(OWNER));
  b.data.ingest(OWNER, 'payments', [{ at: '2027-05-31', metric: 'payment', value: 6, currency: 'EUR', id: 'after-load-1' }]);
  assert.equal(copy.dump().observations.length, store.dump().observations.length + 1, 'only the copy took the new row');
  assert.throws(() => MemoryStore.load({ format: 'something-else' }), /saved workspace/);
});

test('a failed transaction leaves nothing behind, in memory as in SQLite', () => {
  const at = '2027-01-10T09:00:00.000Z';
  const run = store => {
    const h = new Harness({ store, now: () => at });
    h.init(OWNER, { name: 'Shop' });
    h.data.addSource(OWNER, { id: 'shop', kind: 'payments', provides: ['payment'] });
    h.data.ingest(OWNER, 'shop', [{ at: '2027-01-09', metric: 'payment', value: 6, currency: 'EUR', id: 'p1' }]);
    const before = store instanceof MemoryStore ? store.dump() : dumpSqlite(store);
    assert.throws(() => h.data.ingest(OWNER, 'shop', [
      { at: '2027-01-09', metric: 'payment', value: 7, currency: 'EUR', id: 'p2' },
      { at: 'not a date', metric: 'payment', value: 8, currency: 'EUR', id: 'p3' },
    ]), /Nothing was imported/);
    const after = store instanceof MemoryStore ? store.dump() : dumpSqlite(store);
    assert.deepEqual(after, before, 'the good row, its batch number and its event are all undone');
    return after;
  };
  const memory = run(new MemoryStore());
  const sqlite = run(new Store());
  assert.deepEqual(memory, sqlite);
});

test('what has to wait until a change is saved waits, and falls away with a change that is undone, in memory as in SQLite', () => {
  for (const store of [new MemoryStore(), new Store()]) {
    const done = [], later = x => store.later(() => done.push([x, !!store.get('meta', x)]));
    const change = (x, fail) => store.tx(() => { later(x); store.put('meta', x, { x }, '2027-01-10T09:00:00.000Z'); if (fail) throw new Error('no'); assert.deepEqual(done.map(d => d[0]).includes(x), false, 'not before it is saved'); });
    later('outside');
    change('saved');
    assert.throws(() => change('undone', true), /no/);
    store.tx(() => { later('first'); store.tx(() => later('inner')); });
    store.tx(() => {});
    assert.deepEqual(done, [['outside', false], ['saved', true], ['inner', false]], 'once, and the last one counts');
    /* It may change something itself. */
    store.tx(() => store.later(() => store.tx(() => { store.put('meta', 'after', {}, '2027-01-10T09:00:00.000Z'); later('again'); })));
    assert.deepEqual([!!store.get('meta', 'after'), done.at(-1)[0]], [true, 'again']);
  }
});

test('the memory store keeps the logs append-only and refuses a second record with the same id', () => {
  const store = new MemoryStore();
  for (const name of ['update', 'delete', 'remove', 'exec', 'prepare']) assert.equal(typeof store[name], 'undefined');
  store.insert('agent', 'ana', { id: 'ana' }, '2027-01-01');
  assert.throws(() => store.insert('agent', 'ana', { id: 'ana' }, '2027-01-01'), /already exists/);
  store.saveVersion('business', 1, {}, '2027-01-01', OWNER);
  assert.throws(() => store.saveVersion('business', 1, {}, '2027-01-01', OWNER), /UNIQUE/);
  assert.equal(store.observe({ source: 's', extId: 'x', at: '2027-01-01', metric: 'visits', value: 3, batch: 'b', importedAt: '2027-01-02' }), 'added');
  assert.equal(store.observe({ source: 's', extId: 'x', at: '2027-01-01', metric: 'visits', value: 3, batch: 'b', importedAt: '2027-01-02' }), 'duplicate');
  assert.equal(store.observe({ source: 's', extId: 'x', at: '2027-01-01', metric: 'visits', value: 4, batch: 'b', importedAt: '2027-01-02' }), 'conflict');
});

test('sums come out as SQLite’s, to the last digit', () => {
  const at = '2027-01-20T09:00:00.000Z';
  const sums = store => {
    const h = new Harness({ store, now: () => at });
    h.init(OWNER, { name: 'Shop' });
    h.data.addSource(OWNER, { id: 'shop', kind: 'payments', provides: ['payment', 'fee'] });
    const rows = [];
    for (let i = 0; i < 10; i++) rows.push({ at: '2027-01-12', metric: 'payment', value: 0.1, currency: 'EUR', id: `p${i}`, channel: 'referral', via: 'blog.example' });
    rows.push({ at: '2027-01-13', metric: 'payment', value: 1e16, currency: 'EUR', id: 'big', channel: 'referral' });
    rows.push({ at: '2027-01-13', metric: 'payment', value: 1, currency: 'EUR', id: 'one', channel: 'referral' });
    rows.push({ at: '2027-01-13', metric: 'payment', value: -1e16, currency: 'EUR', id: 'back', channel: 'referral' });
    rows.push({ at: '2027-01-14', metric: 'fee', value: -0.3, currency: 'EUR', id: 'f1' });
    h.data.ingest(OWNER, 'shop', rows);
    return {
      money: store.money('2027-01-01', '2027-02-01'),
      weeks: store.channelWeeks('2027-01-01', '2027-02-01'),
      via: store.viaTotals('referral', 'payment', '2027-01-01', '2027-02-01'),
    };
  };
  const sqlite = sums(new Store());
  assert.equal(sqlite.money[0].total, 1, 'SQLite adds ten times 0.1 up to exactly 1');
  assert.equal(sqlite.money[1].total, 1, 'and keeps the 1 between two huge amounts that cancel');
  assert.deepEqual(sums(new MemoryStore()), sqlite);
});

test('what one source sent comes back whole, in memory as in SQLite', () => {
  const at = '2027-01-20T09:00:00.000Z';
  const read = store => {
    const h = new Harness({ store, now: () => at });
    h.init(OWNER, { name: 'Shop' });
    h.data.addSource(OWNER, { id: 'shop', kind: 'payments', provides: ['payment', 'orders'] });
    h.data.addSource(OWNER, { id: 'ads', kind: 'ads', provides: ['ads'] });
    h.data.ingest(OWNER, 'shop', [{ at: '2027-01-13', metric: 'payment', value: 6.5, currency: 'EUR', id: 'p2', unit: 'ann' }, { at: '2027-01-12', metric: 'orders', value: 3, id: 'o1', channel: 'referral' }]);
    h.data.ingest(OWNER, 'ads', [{ at: '2027-01-13', metric: 'ads', value: -4, currency: 'EUR', id: 'a1' }]);
    return [store.observations('shop'), store.observations('ads').map(r => r.id), store.observations('nobody')];
  };
  const sqlite = read(new Store());
  assert.deepEqual(sqlite, [[
    { id: 'p2', at: '2027-01-13T00:00:00.000Z', metric: 'payment', value: 6.5, currency: 'EUR', unit: 'ann', experiment: null, variant: null, channel: null },
    { id: 'o1', at: '2027-01-12T00:00:00.000Z', metric: 'orders', value: 3, currency: null, unit: null, experiment: null, variant: null, channel: 'referral' },
  ], ['a1'], []], 'in the order it came in');
  assert.deepEqual(read(new MemoryStore()), sqlite);
});
