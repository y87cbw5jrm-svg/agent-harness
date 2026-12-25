/* The workspace in memory, for a browser: the same methods and the same answers as the SQLite store
   (store.js), so every rule of the harness runs unchanged. The event log, the PvE versions and the
   real-world data stay append-only: no method changes or removes them, and a transaction that fails is
   undone as a whole, as in SQLite. Sums use SQLite's own method (Kahan-Babuska-Neumaier), so totals
   come out the same to the last digit. dump() and MemoryStore.load() turn a workspace into plain JSON
   and back, for saving it elsewhere. */
import { fail } from './util.js';

export const DUMP_FORMAT = 'agent-harness/workspace@1';

/* SQLite's order for the values stored here: NULL first, then numbers, then text by code point (the
   order of its UTF-8 bytes). */
function compare(a, b) {
  if (a === b) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  const na = typeof a === 'number', nb = typeof b === 'number';
  if (na !== nb) return na ? -1 : 1;
  if (na) return a < b ? -1 : a > b ? 1 : 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const x = a.charCodeAt(i), y = b.charCodeAt(i);
    if (x === y) continue;
    const sx = x >= 0xd800 && x <= 0xdfff, sy = y >= 0xd800 && y <= 0xdfff;
    if (sx !== sy) return sx ? 1 : -1;
    return x < y ? -1 : 1;
  }
  return a.length - b.length;
}

const inRange = (at, from, to) => from != null && to != null && compare(at, from) >= 0 && compare(at, to) < 0;

/* SUM() as SQLite computes it: whole numbers add exactly; once a real number comes in, the rest is
   added with an error term. */
class Sum {
  constructor() { this.n = 0; this.int = 0; this.approx = false; this.r = 0; this.err = 0; }
  addInt(x) {
    this.n++;
    if (this.approx) this.step(x); else this.int += x;
  }
  addReal(x) {
    this.n++;
    if (!this.approx) { this.approx = true; this.r = this.int; this.err = 0; }
    this.step(x);
  }
  step(x) {
    const s = this.r, t = s + x;
    if (Math.abs(s) > Math.abs(x)) this.err += (s - t) + x;
    else this.err += (x - t) + s;
    this.r = t;
  }
  get value() {
    if (!this.n) return null;
    if (!this.approx) return this.int;
    return Number.isFinite(this.err) ? this.r + this.err : this.r;
  }
}

/** Groups rows by a key (a list of values), in SQLite's order of the keys. */
function groupBy(rows, key, start, add) {
  const groups = new Map();
  for (const row of rows) {
    const k = key(row);
    const id = JSON.stringify(k);
    let g = groups.get(id);
    if (!g) { g = { key: k, acc: start() }; groups.set(id, g); }
    add(g.acc, row);
  }
  return [...groups.values()].sort((x, y) => {
    for (let i = 0; i < x.key.length; i++) {
      const c = compare(x.key[i], y.key[i]);
      if (c) return c;
    }
    return 0;
  });
}

const minText = (a, b) => (a == null || compare(b, a) < 0 ? b : a);
const maxText = (a, b) => (a == null || compare(b, a) > 0 ? b : a);

/* The Monday (UTC) of the week a time falls in, like SQLite's date(at, 'weekday 0', '-6 days'). */
function weekOf(at) {
  const t = Date.parse(at);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  const day = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return day.toISOString().slice(0, 10);
}

const REQUIRED = ['source', 'extId', 'at', 'metric', 'value', 'batch', 'importedAt'];

export class MemoryStore {
  constructor() {
    this.path = ':memory:';
    this.depth = 0;
    this.undo = null;
    this.records = new Map();
    this.counters = new Map();
    this.eventRows = [];
    this.eventSeq = 0;
    this.versionRows = [];
    this.versionKeys = new Set();
    this.obs = [];
    this.obsKeys = new Map();
    this.obsSeq = 0;
  }

  /** Remembers how to take back a change, while a transaction is open. */
  remember(fn) {
    if (this.undo) this.undo.push(fn);
  }

  /** Runs fn inside one transaction. Nested calls join the outer transaction. */
  tx(fn) {
    if (this.depth > 0) {
      this.depth++;
      try { return fn(); } finally { this.depth--; }
    }
    this.depth = 1;
    this.undo = [];
    this.soon = null;
    let result;
    try {
      result = fn();
      this.undo = null;
    } catch (error) {
      const undo = this.undo || [];
      this.undo = null;
      this.soon = null;
      for (let i = undo.length - 1; i >= 0; i--) undo[i]();
      throw error;
    } finally {
      this.depth = 0;
    }
    if (this.soon) this.soon();
    return result;
  }

  /** Runs fn once the open transaction has been saved, or right away outside one. It is dropped when the
      transaction is taken back, and a later fn takes its place. */
  later(fn) {
    if (this.depth === 0) fn();
    else this.soon = fn;
  }

  /** Runs fn inside the open transaction. If it throws, only its own changes are taken back, and the
      error goes on to the caller. Outside a transaction it is one. */
  attempt(fn) {
    if (this.depth === 0) return this.tx(fn);
    const mark = this.undo.length;
    this.depth++;
    try {
      return fn();
    } catch (error) {
      const undone = this.undo.splice(mark);
      for (let i = undone.length - 1; i >= 0; i--) undone[i]();
      throw error;
    } finally {
      this.depth--;
    }
  }

  kind(kind) {
    let m = this.records.get(kind);
    if (!m) { m = new Map(); this.records.set(kind, m); }
    return m;
  }

  get(kind, id) {
    const row = this.records.get(kind)?.get(id);
    return row ? JSON.parse(row.data) : null;
  }

  all(kind) {
    return [...(this.records.get(kind)?.values() || [])].map(row => JSON.parse(row.data));
  }

  insert(kind, id, data, at) {
    const m = this.kind(kind);
    if (m.has(id)) fail('conflict', `${kind} "${id}" already exists.`);
    m.set(id, { data: JSON.stringify(data), createdAt: at, updatedAt: at });
    this.remember(() => m.delete(id));
    return data;
  }

  put(kind, id, data, at) {
    const m = this.kind(kind);
    const before = m.get(id);
    m.set(id, { data: JSON.stringify(data), createdAt: before ? before.createdAt : at, updatedAt: at });
    this.remember(() => (before ? m.set(id, before) : m.delete(id)));
    return data;
  }

  /** Next number in a named sequence: 1, 2, 3… */
  next(name) {
    const before = this.counters.get(name);
    const n = (before || 0) + 1;
    this.counters.set(name, n);
    this.remember(() => (before === undefined ? this.counters.delete(name) : this.counters.set(name, before)));
    return n;
  }

  log(at, actor, type, subject, data) {
    const seq = ++this.eventSeq;
    this.eventRows.push({ seq, at, actor, type, subject: subject || '', data: JSON.stringify(data ?? {}) });
    this.remember(() => { this.eventRows.pop(); this.eventSeq--; });
    return seq;
  }

  events({ limit = 50, subject } = {}) {
    const max = limit < 0 ? Infinity : limit;
    const out = [];
    for (let i = this.eventRows.length - 1; i >= 0 && out.length < max; i--) {
      const r = this.eventRows[i];
      if (subject && r.subject !== subject) continue;
      out.push({ seq: r.seq, at: r.at, actor: r.actor, type: r.type, subject: r.subject, data: JSON.parse(r.data) });
    }
    return out;
  }

  eventCount() {
    return this.eventRows.length;
  }

  saveVersion(doc, version, data, at, by, note = '') {
    const key = JSON.stringify([doc, version]);
    if (this.versionKeys.has(key)) throw new Error('UNIQUE constraint failed: versions.doc, versions.version');
    this.versionKeys.add(key);
    this.versionRows.push({ doc, version, data: JSON.stringify(data), at, by, note });
    this.remember(() => { this.versionRows.pop(); this.versionKeys.delete(key); });
  }

  versions(doc) {
    return this.versionRows.filter(r => r.doc === doc).sort((a, b) => a.version - b.version)
      .map(r => ({ version: Number(r.version), at: r.at, by: r.by, note: r.note }));
  }

  version(doc, version) {
    const v = typeof version === 'string' && version.trim() !== '' && Number.isFinite(Number(version)) ? Number(version) : version;
    const row = this.versionRows.find(r => r.doc === doc && r.version === v);
    return row ? JSON.parse(row.data) : null;
  }

  /* ---- real-world data ---- */

  /** Adds one observation. Returns 'added', 'duplicate' (same id, same value) or 'conflict'. */
  observe(o) {
    const key = JSON.stringify([o.source, o.extId]);
    const before = this.obsKeys.get(key);
    if (before) {
      const same = before.value === o.value && (before.currency ?? null) === (o.currency ?? null)
        && (before.channel ?? null) === (o.channel ?? null) && (before.via ?? null) === (o.via ?? null);
      return same ? 'duplicate' : 'conflict';
    }
    for (const field of REQUIRED) if (o[field] == null) throw new Error(`NOT NULL constraint failed: observations.${field}`);
    /* SQLite stores numeric text in a REAL column as a number. */
    const value = typeof o.value === 'string' && o.value.trim() !== '' && Number.isFinite(Number(o.value)) ? Number(o.value) : o.value;
    const row = {
      seq: ++this.obsSeq, source: o.source, extId: o.extId, at: o.at, metric: o.metric, value,
      currency: o.currency ?? null, unit: o.unit ?? null, experiment: o.experiment ?? null, variant: o.variant ?? null,
      channel: o.channel ?? null, via: o.via ?? null, batch: o.batch, importedAt: o.importedAt,
    };
    this.obs.push(row);
    this.obsKeys.set(key, row);
    this.remember(() => { this.obs.pop(); this.obsKeys.delete(key); this.obsSeq--; });
    return 'added';
  }

  /** Every row one source sent, oldest first: [{ id, at, metric, value, currency, unit, experiment, variant, channel }]. */
  observations(source) {
    return this.obs.filter(r => source != null && r.source === source).map(r => ({
      id: r.extId, at: r.at, metric: r.metric, value: r.value, currency: r.currency, unit: r.unit, experiment: r.experiment, variant: r.variant, channel: r.channel,
    }));
  }

  /** Weekly totals per channel and metric, from (inclusive) to (exclusive): [{ channel, metric, money, week, total, positive, sq }]. */
  channelWeeks(from, to) {
    const rows = this.obs.filter(r => r.channel != null && inRange(r.at, from, to));
    return groupBy(rows, r => [r.channel, r.metric, weekOf(r.at)],
      () => ({ money: 0, total: new Sum(), positive: new Sum(), sq: new Sum() }),
      (a, r) => { a.money = r.currency != null ? 1 : 0; a.total.addReal(r.value); a.positive.addInt(r.value > 0 ? 1 : 0); a.sq.addReal(r.value * r.value); })
      .map(({ key: [channel, metric, week], acc }) => ({
        channel, metric, money: !!acc.money, week, total: Number(acc.total.value), positive: Number(acc.positive.value), sq: Number(acc.sq.value),
      }));
  }

  /** Per via, one channel's count (or number of payments, for money) from (inclusive) to (exclusive). */
  viaTotals(channel, metric, from, to) {
    const rows = this.obs.filter(r => channel != null && metric != null && r.channel === channel && r.metric === metric && inRange(r.at, from, to));
    return groupBy(rows, r => [r.via], () => new Sum(), (s, r) => (r.currency == null ? s.addReal(r.value) : s.addInt(r.value > 0 ? 1 : 0)))
      .map(({ key: [via], acc }) => ({ via, total: Number(acc.value) }));
  }

  channelStats() {
    return groupBy(this.obs.filter(r => r.channel != null), r => [r.channel], () => ({ n: 0, first: null, last: null }),
      (a, r) => { a.n++; a.first = minText(a.first, r.at); a.last = maxText(a.last, r.at); })
      .map(({ key: [channel], acc }) => ({ channel, rows: acc.n, first: acc.first, last: acc.last }));
  }

  /** Which sources send rows with a channel, per metric, and since when: [{ metric, source, money, first }]. */
  channelCoverage() {
    return groupBy(this.obs.filter(r => r.channel != null), r => [r.metric, r.source, r.currency != null ? 1 : 0], () => ({ first: null }),
      (a, r) => { a.first = minText(a.first, r.at); })
      .map(({ key: [metric, source, money], acc }) => ({ metric, source, money: !!money, first: acc.first }));
  }

  /** Counts per version and metric for one experiment: [{ variant, metric, total }]. */
  experimentCounts(experiment) {
    const rows = this.obs.filter(r => experiment != null && r.experiment === experiment && r.currency == null);
    return groupBy(rows, r => [r.variant, r.metric], () => new Sum(), (s, r) => s.addReal(r.value))
      .map(({ key: [variant, metric], acc }) => ({ variant, metric, total: Number(acc.value) }));
  }

  /** Money per unit for one experiment: [{ variant, unit, total }]. */
  experimentMoney(experiment) {
    const rows = this.obs.filter(r => experiment != null && r.experiment === experiment && r.currency != null);
    return groupBy(rows, r => [r.variant, r.unit], () => new Sum(), (s, r) => s.addReal(r.value))
      .map(({ key: [variant, unit], acc }) => ({ variant, unit, total: Number(acc.value) }));
  }

  hasObservations(experiment) {
    return experiment != null && this.obs.some(r => r.experiment === experiment);
  }

  /** Money per day and metric, from (inclusive) to (exclusive), as ISO dates. */
  money(from, to) {
    const rows = this.obs.filter(r => r.currency != null && inRange(r.at, from, to));
    return groupBy(rows, r => [String(r.at).slice(0, 10), r.metric], () => ({ sum: new Sum(), n: 0 }), (a, r) => { a.sum.addReal(r.value); a.n++; })
      .map(({ key: [day, metric], acc }) => ({ day, metric, total: Number(acc.sum.value), n: acc.n }));
  }

  /** What each metric adds up to, tests included, from (inclusive) to (exclusive): [{ metric, money, total, sq }]. */
  metricTotals(from, to) {
    return groupBy(this.obs.filter(r => inRange(r.at, from, to)), r => [r.metric, r.currency != null ? 1 : 0], () => ({ total: new Sum(), sq: new Sum() }),
      (a, r) => { a.total.addReal(r.value); a.sq.addReal(r.value * r.value); })
      .map(({ key: [metric, money], acc }) => ({ metric, money: !!money, total: Number(acc.total.value), sq: Number(acc.sq.value) }));
  }

  sourceStats() {
    return groupBy(this.obs, r => [r.source], () => ({ n: 0, lastImport: null, first: null, last: null }),
      (a, r) => { a.n++; a.lastImport = maxText(a.lastImport, r.importedAt); a.first = minText(a.first, r.at); a.last = maxText(a.last, r.at); })
      .map(({ key: [source], acc }) => ({ source, rows: acc.n, lastImport: acc.lastImport, first: acc.first, last: acc.last }));
  }

  importedSince(source, at) {
    return at != null && this.obs.some(r => r.source === source && compare(r.importedAt, at) >= 0);
  }

  /** The currency of the stored money, or null when there is none. */
  moneyCurrency() {
    const row = this.obs.find(r => r.currency != null);
    return row ? row.currency : null;
  }

  close() {}

  /* ---- saving ---- */

  /** The whole workspace as plain JSON: records by kind (in the order they were made), counters, and the
      three append-only logs as rows. */
  dump() {
    const records = {};
    for (const [kind, m] of this.records) if (m.size) records[kind] = [...m].map(([id, r]) => [id, r.data, r.createdAt, r.updatedAt]);
    return {
      format: DUMP_FORMAT,
      counters: Object.fromEntries(this.counters),
      records,
      events: this.eventRows.map(r => [r.seq, r.at, r.actor, r.type, r.subject, r.data]),
      versions: this.versionRows.map(r => [r.doc, r.version, r.data, r.at, r.by, r.note]),
      observations: this.obs.map(r => [r.seq, r.source, r.extId, r.at, r.metric, r.value, r.currency, r.unit, r.experiment, r.variant, r.channel, r.via, r.batch, r.importedAt]),
    };
  }

  /** A store with a dumped workspace in it. */
  static load(dump) {
    if (!dump || dump.format !== DUMP_FORMAT) fail('invalid', 'That isn’t a saved workspace this version can read.');
    const s = new MemoryStore();
    for (const [name, n] of Object.entries(dump.counters || {})) s.counters.set(name, n);
    for (const [kind, rows] of Object.entries(dump.records || {})) {
      const m = s.kind(kind);
      for (const [id, data, createdAt, updatedAt] of rows) m.set(id, { data, createdAt, updatedAt });
    }
    for (const [seq, at, actor, type, subject, data] of dump.events || []) {
      if (seq <= s.eventSeq) fail('invalid', 'The saved event log is out of order.');
      s.eventRows.push({ seq, at, actor, type, subject, data });
      s.eventSeq = seq;
    }
    for (const [doc, version, data, at, by, note] of dump.versions || []) {
      s.versionKeys.add(JSON.stringify([doc, version]));
      s.versionRows.push({ doc, version, data, at, by, note });
    }
    for (const [seq, source, extId, at, metric, value, currency, unit, experiment, variant, channel, via, batch, importedAt] of dump.observations || []) {
      if (seq <= s.obsSeq) fail('invalid', 'The saved data is out of order.');
      const row = { seq, source, extId, at, metric, value, currency, unit, experiment, variant, channel, via, batch, importedAt };
      s.obs.push(row);
      s.obsKeys.set(JSON.stringify([source, extId]), row);
      s.obsSeq = seq;
    }
    return s;
  }
}
