/* The workspace: one SQLite file. Records are JSON documents by kind and id. The event log, the PvE
   version history and the real-world data (observations) are append-only: triggers in the database
   refuse updates and deletes. In a browser, store-memory.js stands in for it with the same methods. */
import { fail } from './util.js';

let sqlite;

/* node:sqlite prints an "experimental" warning when it loads. It is stable enough for this use,
   and the warning would end up in every command's output, so it is filtered once, at load. */
function loadSqlite() {
  if (sqlite) return sqlite;
  const original = process.emitWarning;
  process.emitWarning = function filtered(warning, ...rest) {
    const type = typeof rest[0] === 'string' ? rest[0] : rest[0] && rest[0].type;
    const message = String((warning && warning.message) || warning);
    if (type === 'ExperimentalWarning' && /SQLite/i.test(message)) return;
    return original.call(process, warning, ...rest);
  };
  try {
    sqlite = process.getBuiltinModule('node:sqlite');
  } finally {
    process.emitWarning = original;
  }
  return sqlite;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS records (
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (kind, id)
);
CREATE TABLE IF NOT EXISTS versions (
  doc TEXT NOT NULL,
  version INTEGER NOT NULL,
  data TEXT NOT NULL,
  at TEXT NOT NULL,
  by TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (doc, version)
);
CREATE TABLE IF NOT EXISTS counters (name TEXT PRIMARY KEY, n INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL,
  actor TEXT NOT NULL,
  type TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}'
);
CREATE TRIGGER IF NOT EXISTS events_no_update BEFORE UPDATE ON events
  BEGIN SELECT RAISE(ABORT, 'The event log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS events_no_delete BEFORE DELETE ON events
  BEGIN SELECT RAISE(ABORT, 'The event log is append-only'); END;
CREATE TRIGGER IF NOT EXISTS versions_no_update BEFORE UPDATE ON versions
  BEGIN SELECT RAISE(ABORT, 'PvE versions are append-only'); END;
CREATE TRIGGER IF NOT EXISTS versions_no_delete BEFORE DELETE ON versions
  BEGIN SELECT RAISE(ABORT, 'PvE versions are append-only'); END;
CREATE TABLE IF NOT EXISTS observations (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  ext_id TEXT NOT NULL,
  at TEXT NOT NULL,
  metric TEXT NOT NULL,
  value REAL NOT NULL,
  currency TEXT,
  unit TEXT,
  experiment TEXT,
  variant TEXT,
  channel TEXT,
  via TEXT,
  batch TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  UNIQUE (source, ext_id)
);
CREATE INDEX IF NOT EXISTS observations_experiment ON observations (experiment, variant, metric);
CREATE INDEX IF NOT EXISTS observations_at ON observations (at);
CREATE INDEX IF NOT EXISTS observations_import ON observations (source, imported_at);
CREATE TRIGGER IF NOT EXISTS observations_no_update BEFORE UPDATE ON observations
  BEGIN SELECT RAISE(ABORT, 'Real-world data is append-only'); END;
CREATE TRIGGER IF NOT EXISTS observations_no_delete BEFORE DELETE ON observations
  BEGIN SELECT RAISE(ABORT, 'Real-world data is append-only'); END;
`;

export class Store {
  constructor(path = ':memory:') {
    const { DatabaseSync } = loadSqlite();
    this.path = path;
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA busy_timeout = 5000');
    if (path !== ':memory:') this.db.exec('PRAGMA journal_mode = WAL');
    this.db.exec(SCHEMA);
    /* Workspaces made before rows had a channel get the columns; nothing else changes. */
    const columns = this.db.prepare('PRAGMA table_info(observations)').all().map(c => c.name);
    for (const c of ['channel', 'via']) if (!columns.includes(c)) this.db.exec(`ALTER TABLE observations ADD COLUMN ${c} TEXT`);
    this.db.exec('CREATE INDEX IF NOT EXISTS observations_channel ON observations (channel, at)');
    this.depth = 0;
    const p = sql => this.db.prepare(sql);
    this.q = {
      get: p('SELECT data FROM records WHERE kind = ? AND id = ?'),
      all: p('SELECT data FROM records WHERE kind = ? ORDER BY rowid'),
      insert: p('INSERT INTO records (kind, id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'),
      put: p(`INSERT INTO records (kind, id, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
              ON CONFLICT (kind, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`),
      next: p(`INSERT INTO counters (name, n) VALUES (?, 1)
               ON CONFLICT (name) DO UPDATE SET n = n + 1 RETURNING n`),
      log: p('INSERT INTO events (at, actor, type, subject, data) VALUES (?, ?, ?, ?, ?)'),
      events: p('SELECT * FROM events ORDER BY seq DESC LIMIT ?'),
      eventsFor: p('SELECT * FROM events WHERE subject = ? ORDER BY seq DESC LIMIT ?'),
      eventCount: p('SELECT COUNT(*) AS n FROM events'),
      saveVersion: p('INSERT INTO versions (doc, version, data, at, by, note) VALUES (?, ?, ?, ?, ?, ?)'),
      versions: p('SELECT version, at, by, note FROM versions WHERE doc = ? ORDER BY version'),
      version: p('SELECT data FROM versions WHERE doc = ? AND version = ?'),
      observe: p(`INSERT INTO observations (source, ext_id, at, metric, value, currency, unit, experiment, variant, channel, via, batch, imported_at)
                  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
      observation: p('SELECT value, currency, channel, via FROM observations WHERE source = ? AND ext_id = ?'),
      ofSource: p('SELECT ext_id, at, metric, value, currency, unit, experiment, variant, channel FROM observations WHERE source = ? ORDER BY seq'),
      counts: p(`SELECT variant, metric, SUM(value) AS total FROM observations
                 WHERE experiment = ? AND currency IS NULL GROUP BY variant, metric`),
      moneyByUnit: p(`SELECT variant, unit, SUM(value) AS total FROM observations
                      WHERE experiment = ? AND currency IS NOT NULL GROUP BY variant, unit`),
      hasObservations: p('SELECT 1 AS yes FROM observations WHERE experiment = ? LIMIT 1'),
      money: p(`SELECT substr(at, 1, 10) AS day, metric, SUM(value) AS total, COUNT(*) AS n FROM observations
                WHERE currency IS NOT NULL AND at >= ? AND at < ? GROUP BY day, metric ORDER BY day`),
      metricTotals: p(`SELECT metric, currency IS NOT NULL AS money, SUM(value) AS total, SUM(value * value) AS sq FROM observations
                       WHERE at >= ? AND at < ? GROUP BY metric, money ORDER BY metric, money`),
      sourceStats: p(`SELECT source, COUNT(*) AS n, MAX(imported_at) AS lastImport, MIN(at) AS first, MAX(at) AS last
                      FROM observations GROUP BY source`),
      importedSince: p('SELECT 1 AS yes FROM observations WHERE source = ? AND imported_at >= ? LIMIT 1'),
      hasMoney: p('SELECT currency FROM observations WHERE currency IS NOT NULL LIMIT 1'),
      /* Weeks run Monday to Sunday, UTC; week is the Monday. For money, positive counts the payments. */
      channelWeeks: p(`SELECT channel, metric, currency IS NOT NULL AS money, date(at, 'weekday 0', '-6 days') AS week,
                              SUM(value) AS total, SUM(value > 0) AS positive, SUM(value * value) AS sq FROM observations
                       WHERE channel IS NOT NULL AND at >= ? AND at < ? GROUP BY channel, metric, week`),
      viaTotals: p(`SELECT via, SUM(CASE WHEN currency IS NULL THEN value ELSE value > 0 END) AS total FROM observations
                    WHERE channel = ? AND metric = ? AND at >= ? AND at < ? GROUP BY via`),
      channelStats: p(`SELECT channel, COUNT(*) AS n, MIN(at) AS first, MAX(at) AS last FROM observations
                       WHERE channel IS NOT NULL GROUP BY channel`),
      channelCoverage: p(`SELECT metric, source, currency IS NOT NULL AS money, MIN(at) AS first FROM observations
                          WHERE channel IS NOT NULL GROUP BY metric, source, money`),
    };
  }

  /** Runs fn inside one transaction. Nested calls join the outer transaction. */
  tx(fn) {
    if (this.depth > 0) {
      this.depth++;
      try { return fn(); } finally { this.depth--; }
    }
    this.db.exec('BEGIN IMMEDIATE');
    this.depth = 1;
    this.soon = null;
    let result;
    try {
      result = fn();
      this.db.exec('COMMIT');
    } catch (error) {
      this.soon = null;
      try { this.db.exec('ROLLBACK'); } catch { /* the original error matters more */ }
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
    const name = `attempt${this.depth}`;
    this.db.exec(`SAVEPOINT ${name}`);
    this.depth++;
    try {
      const result = fn();
      this.db.exec(`RELEASE ${name}`);
      return result;
    } catch (error) {
      try { this.db.exec(`ROLLBACK TO ${name}`); this.db.exec(`RELEASE ${name}`); } catch { /* the original error matters more */ }
      throw error;
    } finally {
      this.depth--;
    }
  }

  get(kind, id) {
    const row = this.q.get.get(kind, id);
    return row ? JSON.parse(row.data) : null;
  }

  all(kind) {
    return this.q.all.all(kind).map(row => JSON.parse(row.data));
  }

  insert(kind, id, data, at) {
    try {
      this.q.insert.run(kind, id, JSON.stringify(data), at, at);
    } catch (error) {
      if (/UNIQUE|PRIMARY KEY/i.test(error.message)) fail('conflict', `${kind} "${id}" already exists.`);
      throw error;
    }
    return data;
  }

  put(kind, id, data, at) {
    this.q.put.run(kind, id, JSON.stringify(data), at, at);
    return data;
  }

  /** Next number in a named sequence: 1, 2, 3… */
  next(name) {
    return Number(this.q.next.get(name).n);
  }

  log(at, actor, type, subject, data) {
    const result = this.q.log.run(at, actor, type, subject || '', JSON.stringify(data ?? {}));
    return Number(result.lastInsertRowid);
  }

  events({ limit = 50, subject } = {}) {
    const rows = subject ? this.q.eventsFor.all(subject, limit) : this.q.events.all(limit);
    return rows.map(r => ({ seq: Number(r.seq), at: r.at, actor: r.actor, type: r.type, subject: r.subject, data: JSON.parse(r.data) }));
  }

  eventCount() {
    return Number(this.q.eventCount.get().n);
  }

  saveVersion(doc, version, data, at, by, note = '') {
    this.q.saveVersion.run(doc, version, JSON.stringify(data), at, by, note);
  }

  versions(doc) {
    return this.q.versions.all(doc).map(r => ({ version: Number(r.version), at: r.at, by: r.by, note: r.note }));
  }

  version(doc, version) {
    const row = this.q.version.get(doc, version);
    return row ? JSON.parse(row.data) : null;
  }

  /* ---- real-world data ---- */

  /** Adds one observation. Returns 'added', 'duplicate' (same id, same value) or 'conflict'. */
  observe(o) {
    const before = this.q.observation.get(o.source, o.extId);
    if (before) {
      const same = before.value === o.value && (before.currency ?? null) === (o.currency ?? null)
        && (before.channel ?? null) === (o.channel ?? null) && (before.via ?? null) === (o.via ?? null);
      return same ? 'duplicate' : 'conflict';
    }
    this.q.observe.run(o.source, o.extId, o.at, o.metric, o.value, o.currency ?? null, o.unit ?? null,
      o.experiment ?? null, o.variant ?? null, o.channel ?? null, o.via ?? null, o.batch, o.importedAt);
    return 'added';
  }

  /** Every row one source sent, oldest first: [{ id, at, metric, value, currency, unit, experiment, variant, channel }]. */
  observations(source) {
    return this.q.ofSource.all(source).map(r => ({
      id: r.ext_id, at: r.at, metric: r.metric, value: Number(r.value), currency: r.currency, unit: r.unit, experiment: r.experiment, variant: r.variant, channel: r.channel,
    }));
  }

  /** Weekly totals per channel and metric, from (inclusive) to (exclusive): [{ channel, metric, money, week, total, positive }]. */
  channelWeeks(from, to) {
    return this.q.channelWeeks.all(from, to).map(r => ({
      channel: r.channel, metric: r.metric, money: !!r.money, week: r.week, total: Number(r.total), positive: Number(r.positive), sq: Number(r.sq),
    }));
  }

  /** Per via, one channel's count (or number of payments, for money) from (inclusive) to (exclusive). */
  viaTotals(channel, metric, from, to) {
    return this.q.viaTotals.all(channel, metric, from, to).map(r => ({ via: r.via, total: Number(r.total) }));
  }

  channelStats() {
    return this.q.channelStats.all().map(r => ({ channel: r.channel, rows: Number(r.n), first: r.first, last: r.last }));
  }

  /** Which sources send rows with a channel, per metric, and since when: [{ metric, source, money, first }]. */
  channelCoverage() {
    return this.q.channelCoverage.all().map(r => ({ metric: r.metric, source: r.source, money: !!r.money, first: r.first }));
  }

  /** Counts per version and metric for one experiment: [{ variant, metric, total }]. */
  experimentCounts(experiment) {
    return this.q.counts.all(experiment).map(r => ({ variant: r.variant, metric: r.metric, total: Number(r.total) }));
  }

  /** Money per unit for one experiment: [{ variant, unit, total }]. */
  experimentMoney(experiment) {
    return this.q.moneyByUnit.all(experiment).map(r => ({ variant: r.variant, unit: r.unit, total: Number(r.total) }));
  }

  hasObservations(experiment) {
    return !!this.q.hasObservations.get(experiment);
  }

  /** Money per day and metric, from (inclusive) to (exclusive), as ISO dates. */
  money(from, to) {
    return this.q.money.all(from, to).map(r => ({ day: r.day, metric: r.metric, total: Number(r.total), n: Number(r.n) }));
  }

  /** What each metric adds up to, tests included, from (inclusive) to (exclusive): [{ metric, money, total, sq }]. */
  metricTotals(from, to) {
    return this.q.metricTotals.all(from, to).map(r => ({ metric: r.metric, money: !!r.money, total: Number(r.total), sq: Number(r.sq) }));
  }

  sourceStats() {
    return this.q.sourceStats.all().map(r => ({ source: r.source, rows: Number(r.n), lastImport: r.lastImport, first: r.first, last: r.last }));
  }

  importedSince(source, at) {
    return !!this.q.importedSince.get(source, at);
  }

  /** The currency of the stored money, or null when there is none. */
  moneyCurrency() {
    const row = this.q.hasMoney.get();
    return row ? row.currency : null;
  }

  close() {
    this.db.close();
  }
}
