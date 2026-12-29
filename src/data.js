/* Real-world data. Only data from the owner's sources counts as progress: a payment provider, analytics,
   an ad platform, bank statements. The owner registers each source with the metrics it provides, then
   imports its rows, by hand or from a scheduled job. Agents read the data; they never write it. Every
   row keeps its source and import batch, and can't be changed or deleted afterwards.

   A row: { id, at, metric, value, currency, unit, experiment, version, channel, via }
   - A count has no currency: value is a whole number of events, like 120 trials. With an experiment and
     a version, it is that version's count, usually for one day.
   - Money has a currency: value is an amount, positive for money in (payments) and negative for money
     out (refunds, fees, ads, tools). Profit is the sum of all money. Money for an experiment comes per
     unit, the person who paid, so that profit per unit can be tested. Without a version, the unit's
     version follows from the experiment's split.
   - channel says where the people came from, like organic_search, referral, direct or paid_search, and
     via says exactly where, like a referring site or a search term. Organic channels are watched for
     growth (growth.js). Tag payments with the channel the customer came from, so growth can be funded.
   - id is the source's own id for the row. Without one, the row's time, metric, experiment, version,
     unit and channel identify it. The same row twice is skipped; a different value for it is refused.
   - A correction is a new row with its own id, holding the difference. A count may go down that way too,
     as long as the day's total for it stays 0 or more.
   An import is all or nothing: one bad row and nothing is imported. */
import { need, clean, list, OWNER, SYSTEM, dayOf, plural } from './util.js';

export const SOURCE_KINDS = ['payments', 'analytics', 'ads', 'costs', 'other'];
const NAME = /^[a-z][a-z0-9_]*$/;
const SOURCE_ID = /^[a-z][a-z0-9-]{1,31}$/;
const TIME = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const DAY = 86400000;
/** A source is fresh when it has imported within this many days. Decisions wait for fresh data. */
export const FRESH_DAYS = 2;
const COLUMNS = ['id', 'at', 'metric', 'value', 'currency', 'unit', 'experiment', 'version', 'channel', 'via'];

/** A channel name as analytics tools write it, made into a name: "Organic Search" is organic_search. */
export function channelName(value) {
  return clean(String(value ?? ''), 60).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** An ISO time in UTC. Dates are midnight UTC; times without a zone are read as UTC. */
function asTime(value) {
  const s = String(value ?? '').trim();
  const m = TIME.exec(s);
  if (!m) return null;
  const iso = s.length === 10 ? `${s}T00:00:00Z`
    : m[1] ? s.replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2') : `${s.replace(' ', 'T')}Z`;
  const t = Date.parse(iso);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

export class Data {
  constructor(h) { this.h = h; }

  /* ---- sources ---- */

  source(id) {
    const s = this.h.store.get('source', id);
    need(s, `There is no source "${id}". The owner adds one with: harness source add ${id} --kind payments --provides payment,refund`, 'not_found');
    return s;
  }

  sources() {
    const stats = new Map(this.h.store.sourceStats().map(s => [s.source, s]));
    return this.h.store.all('source').map(s => {
      const st = stats.get(s.id) || { rows: 0, lastImport: null, first: null, last: null };
      return { ...s, rows: st.rows, lastImport: st.lastImport, dataFrom: st.first, dataTo: st.last, fresh: this.fresh(s, st.lastImport) };
    });
  }

  fresh(source, lastImport) {
    const last = lastImport !== undefined ? lastImport : (this.h.store.sourceStats().find(x => x.source === source.id) || {}).lastImport;
    return !!last && Date.parse(this.h.now()) - Date.parse(last) <= FRESH_DAYS * DAY;
  }

  /** Owner only: a source of real-world data, and the metrics it provides. */
  addSource(actor, { id, kind, provides, note } = {}) {
    this.h.requireOwner(actor, 'Only the owner connects data sources. Agents can’t write the data they are judged on.');
    need(typeof id === 'string' && SOURCE_ID.test(id), 'A source id is 2 to 32 lowercase letters, digits and dashes, like "stripe".');
    need(SOURCE_KINDS.includes(kind), `kind is one of: ${SOURCE_KINDS.join(', ')}.`);
    const metrics = [...new Set(list(provides).flatMap(p => String(p).split(/[,\s]+/)).map(p => p.trim().toLowerCase()).filter(Boolean))];
    need(metrics.length, 'Say which metrics this source provides, like --provides payment,refund,fee.');
    for (const m of metrics) need(NAME.test(m), `"${m}" isn't a metric name: lowercase letters, digits and underscores.`);
    return this.h.store.tx(() => {
      const s = { id, kind, provides: metrics, note: clean(note, 500), status: 'active', addedAt: this.h.now() };
      this.h.store.insert('source', id, s, this.h.now());
      this.h.log(OWNER, 'source.added', id, { kind, provides: metrics });
      return s;
    });
  }

  /** Owner only: change what a source provides, or stop counting its new imports. Its data stays. */
  setSource(actor, id, { provides, status } = {}) {
    this.h.requireOwner(actor, 'Only the owner changes data sources.');
    const s = this.source(id);
    if (provides !== undefined) {
      const metrics = [...new Set(list(provides).flatMap(p => String(p).split(/[,\s]+/)).map(p => p.trim().toLowerCase()).filter(Boolean))];
      need(metrics.length && metrics.every(m => NAME.test(m)), 'provides is a list of metric names.');
      s.provides = metrics;
    }
    if (status !== undefined) { need(['active', 'off'].includes(status), 'status is active or off.'); s.status = status; }
    this.h.store.put('source', id, s, this.h.now());
    this.h.log(OWNER, 'source.changed', id, { provides: s.provides, status: s.status });
    return s;
  }

  /** The metrics active sources provide and have imported since `since`. For these, a missing count is 0. */
  measured(since) {
    const out = new Set();
    for (const s of this.h.store.all('source')) {
      if (s.status === 'active' && (!since || this.h.store.importedSince(s.id, since))) s.provides.forEach(m => out.add(m));
    }
    return out;
  }

  covers(metric, since) {
    return this.measured(since).has(metric);
  }

  /** The sources a metric depends on: { covered, fresh, names }. */
  coverage(metric, since) {
    const all = this.sources().filter(s => s.status === 'active' && s.provides.includes(metric));
    const imported = all.filter(s => !since || this.h.store.importedSince(s.id, since));
    return { names: all.map(s => s.id), covered: imported.length > 0, fresh: imported.some(s => s.fresh) };
  }

  /** Money is measured when an active payments source has imported since `since`. */
  moneyCoverage(since) {
    const all = this.sources().filter(s => s.status === 'active' && s.kind === 'payments');
    const imported = all.filter(s => !since || this.h.store.importedSince(s.id, since));
    return { names: all.map(s => s.id), covered: imported.length > 0, fresh: imported.some(s => s.fresh) };
  }

  /* ---- imports ---- */

  /** Owner (or a job the owner runs): adds rows from a source. All or nothing. */
  ingest(actor, sourceId, rows, { note } = {}) {
    need(actor === OWNER || actor === SYSTEM, 'Only the owner’s sources write real-world data. Agents read it; they can’t report it.', 'forbidden');
    const source = this.source(sourceId);
    need(source.status === 'active', `Source "${sourceId}" is off. The owner turns it on with: harness source on ${sourceId}`, 'conflict');
    const input = list(rows);
    need(input.length, 'There are no rows to import.');
    const currency = this.h.policy().currency;
    const now = this.h.now();
    return this.h.store.tx(() => {
      const batch = `import-${this.h.store.next('import')}`;
      const problems = [];
      const touched = new Set();
      const lowered = [];
      let added = 0, duplicates = 0;
      input.forEach((raw, i) => {
        const problem = reason => problems.push({ row: i + 1, reason });
        if (!raw || typeof raw !== 'object') return problem('A row is an object with at, metric and value.');
        const at = asTime(raw.at);
        if (!at) return problem(`"at" is a date or time, like 2027-01-04 or 2027-01-04T09:30:00Z, not "${raw.at ?? ''}".`);
        if (Date.parse(at) > Date.parse(now) + DAY) return problem(`${at} is in the future.`);
        const metric = clean(raw.metric, 40).toLowerCase();
        if (!NAME.test(metric)) return problem(`"${raw.metric ?? ''}" isn't a metric name.`);
        if (!source.provides.includes(metric)) return problem(`${sourceId} doesn't provide "${metric}". It provides: ${source.provides.join(', ')}.`);
        const value = typeof raw.value === 'number' ? raw.value : Number(String(raw.value ?? '').trim());
        if (!Number.isFinite(value) || String(raw.value ?? '').trim() === '') return problem('value is a number.');
        const cur = clean(raw.currency, 8).toUpperCase() || null;
        if (cur && cur !== currency) return problem(`Money is in ${currency}, the workspace currency, not ${cur}.`);
        if (!cur && !Number.isInteger(value)) return problem('A count is a whole number, 0 or more. Money needs a currency.');
        if (!cur && value < 0 && !clean(raw.id, 200)) return problem('A count is a whole number, 0 or more. To correct one downward, send the difference as a new row with its own id.');
        const unit = clean(raw.unit, 200) || null;
        const experiment = clean(raw.experiment, 40) || null;
        let version = clean(raw.version ?? raw.variant, 4).toUpperCase() || null;
        if (experiment) {
          const exp = this.h.store.get('experiment', experiment);
          if (!exp) return problem(`There is no experiment "${experiment}".`);
          if (!exp.startedAt) return problem(`${experiment} never launched, so it has no data.`);
          if (dayOf(at) < dayOf(exp.startedAt)) return problem(`${at} is before ${experiment} started (${exp.startedAt}).`);
          if (cur && !unit) return problem('Money for an experiment comes per unit (the person who paid), so profit per unit can be tested.');
          if (version && !exp.variants.some(v => v.id === version)) return problem(`${experiment} has versions ${exp.variants.map(v => v.id).join(', ')}, not ${version}.`);
          if (!version && !cur) return problem(`A count for ${experiment} needs its version.`);
          /* People who count before it is clear what they do would look like people who do nothing. The
             two days' room is for time zones and for days that aren't counted from midnight. */
          const wait = exp.design.wait || 0, first = Date.parse(exp.startedAt) + wait * DAY;
          if (wait && value > 0 && metric === (exp.objective.metric.per || 'exposures') && Date.parse(at) < first - 2 * DAY) {
            return problem(`${metric} counts for ${experiment} only ${plural(wait, 'day')} after someone started, when it is clear what they did: from ${dayOf(new Date(first).toISOString())} on.`);
          }
          if (!version) version = this.h.experiments.split(exp, unit);
          touched.add(experiment);
        } else if (version) {
          return problem('A version needs its experiment.');
        }
        const channel = raw.channel == null || raw.channel === '' ? null : channelName(raw.channel);
        if (channel !== null && !NAME.test(channel)) return problem(`"${raw.channel}" isn't a channel name, like organic_search or referral.`);
        const via = clean(raw.via, 100) || null;
        if (via && !channel) return problem('via says where within a channel, so it needs the channel.');
        const extId = clean(raw.id, 200) || [at, metric, experiment || '', version || '', unit || ''].join('|') + (channel ? `|${channel}|${via || ''}` : '');
        const outcome = this.h.store.observe({ source: sourceId, extId, at, metric, value, currency: cur, unit, experiment, variant: version, channel, via, batch, importedAt: now });
        if (outcome === 'conflict') return problem(`Row "${extId}" was imported before with a different value. Real-world data isn't overwritten: send a correction as a new row with its own id.`);
        if (outcome === 'duplicate') duplicates++; else added++;
        if (!cur && value < 0) lowered.push({ row: i + 1, metric, day: dayOf(at), key: countKey({ at, metric, experiment, variant: version, channel }) });
      });
      if (lowered.length && !problems.length) {
        const totals = new Map();
        for (const r of this.h.store.observations(sourceId)) if (r.currency == null) totals.set(countKey(r), (totals.get(countKey(r)) || 0) + r.value);
        for (const l of lowered) if (totals.get(l.key) < 0) problems.push({ row: l.row, reason: `This would take ${l.metric} on ${l.day} below 0.` });
      }
      need(!problems.length, `Nothing was imported: ${plural(problems.length, 'row')} can't be read. ${problems.slice(0, 5).map(p => `Row ${p.row}: ${p.reason}`).join(' ')}`);
      this.h.log(actor, 'data.imported', sourceId, { batch, added, duplicates, experiments: [...touched], note: clean(note, 300) });
      const expired = this.h.experiments.expire();
      const seen = expired.map(e => e.experiment), ids = expired.filter(e => !e.again).map(e => e.experiment); /* one that goes once more hasn’t ended */
      const experiments = [...expired, ...this.h.experiments.updateAll([...touched].filter(id => !seen.includes(id)), seen)];
      const growth = this.h.growth.check();
      return { source: sourceId, batch, added, duplicates, experiments, ...(ids.length ? { expired: ids } : {}), ...(growth.length ? { growth } : {}) };
    });
  }

  /** Rows from a file: JSON Lines (one object per line), a JSON array, or CSV with a header row. The
      cells may also be split by semicolons or tabs, like a table pasted from a spreadsheet. */
  parse(text, name = '') {
    const body = String(text).replace(/^﻿/, '').replace(/^[\r\n ]+|\s+$/g, '');
    if (!body) return [];
    if (body.startsWith('[')) {
      try { return JSON.parse(body); } catch (e) { need(false, `The file isn't valid JSON: ${e.message}`); }
    }
    if (/\.jsonl?$/i.test(name) || body.startsWith('{')) {
      return body.split(/\r?\n/).filter(l => l.trim()).map((l, i) => {
        try { return JSON.parse(l); } catch { need(false, `Line ${i + 1} isn't JSON.`); }
        return null;
      });
    }
    const lines = body.split(/\r?\n/).filter(l => l.trim());
    const by = [',', ';', '\t'].map(d => [d, lines[0].split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const header = csvLine(lines[0], by).map(h => h.trim().toLowerCase());
    need(header.includes('at') && header.includes('metric') && header.includes('value'),
      `A CSV needs a header row with at least at, metric and value. Columns: ${COLUMNS.join(', ')}.`);
    return lines.slice(1).map(l => {
      const cells = csvLine(l, by);
      return Object.fromEntries(header.map((h, i) => [h, cells[i] ?? '']).filter(([, v]) => v !== ''));
    });
  }

  /* ---- money: profit is the gold standard ---- */

  /** Money in and out over the last `days` days, by metric and by week, from real data only. */
  money({ days = 28 } = {}) {
    const policy = this.h.policy();
    const end = Date.parse(`${dayOf(this.h.now())}T00:00:00Z`) + DAY;
    const start = end - days * DAY;
    const rows = this.h.store.money(new Date(start).toISOString(), new Date(end).toISOString());
    const byMetric = {};
    for (const r of rows) byMetric[r.metric] = (byMetric[r.metric] || 0) + r.total;
    const weeks = [];
    for (let w = Math.ceil(days / 7) - 1; w >= 0; w--) {
      const to = end - w * 7 * DAY, from = Math.max(start, to - 7 * DAY);
      const inWeek = rows.filter(r => { const t = Date.parse(`${r.day}T00:00:00Z`); return t >= from && t < to; });
      const moneyIn = inWeek.filter(r => r.total > 0).reduce((t, r) => t + r.total, 0);
      const moneyOut = inWeek.filter(r => r.total < 0).reduce((t, r) => t + r.total, 0);
      weeks.push({ from: new Date(from).toISOString().slice(0, 10), to: new Date(to - DAY).toISOString().slice(0, 10), in: round(moneyIn), out: round(moneyOut), profit: round(moneyIn + moneyOut) });
    }
    const metrics = Object.entries(byMetric).map(([metric, total]) => ({ metric, total: round(total) })).sort((a, b) => b.total - a.total);
    const payments = this.sources().filter(s => s.kind === 'payments' && s.status === 'active');
    const profit = round(Object.values(byMetric).reduce((t, v) => t + v, 0));
    return {
      currency: policy.currency, days, from: new Date(start).toISOString().slice(0, 10), to: new Date(end - DAY).toISOString().slice(0, 10),
      in: round(metrics.filter(m => m.total > 0).reduce((t, m) => t + m.total, 0)),
      out: round(metrics.filter(m => m.total < 0).reduce((t, m) => t + m.total, 0)),
      profit, byMetric: metrics, weeks,
      measured: payments.length > 0,
      note: payments.length ? (payments.some(s => s.fresh) ? null : 'The payments data is more than two days old.')
        : 'No payments source yet, so profit is unknown. Only real money from a real source counts.',
    };
  }

  /** What people really paid over the last `days` days, for each person who did, with what went back to them
      taken off: { people, average, currency, days }. null while no payment says who paid. at: up to when. */
  payers({ days = 28, at } = {}) {
    const { currency } = this.h.policy(), from = Date.parse(at || this.h.now()) - days * DAY, paid = new Map();
    for (const s of this.h.store.all('source').filter(x => x.kind === 'payments' && x.status === 'active')) {
      for (const r of this.h.store.observations(s.id)) {
        if (r.currency === currency && r.unit && Date.parse(r.at) >= from && (!at || r.at <= at) && (r.value > 0 || PAID_BACK.test(r.metric))) paid.set(r.unit, (paid.get(r.unit) || 0) + r.value);
      }
    }
    const totals = [...paid.values()].filter(x => x > 0);
    return totals.length ? { people: totals.length, average: round(totals.reduce((t, x) => t + x, 0) / totals.length), currency, days } : null;
  }
}

/* What goes back to someone who paid. */
const PAID_BACK = /refund|chargeback/;

function round(x) { return Math.round(x * 100) / 100; }

/** What a count adds up with: the same metric, test, version and channel on the same day. */
const countKey = r => [dayOf(r.at), r.metric, r.experiment || '', r.variant || '', r.channel || ''].join('|');

/** One CSV line, split by commas or whatever `by` is, with double quotes around cells that contain it. */
function csvLine(line, by = ',') {
  const out = [];
  let cell = '', quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === by) { out.push(cell); cell = ''; }
    else cell += c;
  }
  out.push(cell);
  return out.map(c => c.trim());
}
