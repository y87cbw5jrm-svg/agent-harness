/* The numbers an owner types in. Someone with an idea has no analytics export yet, but knows at the end
   of the day how many people signed up and what they paid. The page asks for one day at a time, in the
   plan's own words, and this turns the answers into the rows the harness judges tests on, from two
   sources of the owner's: typed-counts and typed-money. The rows are the only record: the form is
   filled from them again, and changing a day adds rows with the difference, because real-world data is
   never overwritten.

   A row's id: typed|<the owner's day>|<test, rest or from>|<version or channel>|<metric>|<payer>|<nth>.
   Money for a version is typed as the day's total and shared evenly over the people who paid that day;
   money paid back comes off the earliest payers who still have something to get back. */
import { OWNER } from '../src/harness.js';
import { need, clean, plural, and } from '../src/util.js';
import { nameOf, amount, addDays, localDay, dayText, onDay, countsFrom, cap } from './words.js';
import { copyOf } from './agents.js';

const COUNTS = 'typed-counts';
const MONEY = 'typed-money';
const NEW_PEOPLE = 'new_people';
const DAY = 86400000;
const LIVE = ['running', 'paused'];

/** Where people come from, for the owner who wants the team to notice growth nobody paid for. */
export const FROM = [
  ['organic_search', 'Search engines'], ['organic_social', 'Posts on social media'], ['referral', 'Other websites'],
  ['direct', 'Straight to you, or told by someone'], ['ads', 'Ads you pay for'],
];

/* Counts that say how many people paid, so the owner isn't asked twice. */
const PAYERS = /^(new_)?(paid|payers?|paying|paying_customers|buyers?|purchases?|orders?|sales|customers|subscribers|subscriptions|upgrades)$/;

/* ---------- reading what people type ---------- */

/** A number as people type it: 1.250, 1,250.50, 12,5 or €12. Empty is 0. NaN when it isn't one. */
export function parseNumber(text) {
  let s = String(text ?? '').replace(/[\s\u00a0'’]/g, '').replace(/^[^\d.,-]+|[^\d.,]+$/g, '');
  if (!String(text ?? '').trim()) return 0;
  if (!/^-?[\d.,]*\d[\d.,]*$/.test(s)) return NaN;
  const point = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (point >= 0) {
    const mark = s[point], both = s.includes('.') && s.includes(',');
    const thousands = !both && (s.split(mark).length > 2 || (/^-?[1-9]\d{0,2}$/.test(s.slice(0, point)) && s.length - point - 1 === 3));
    s = thousands ? s.replace(/[.,]/g, '') : `${s.slice(0, point).replace(/[.,]/g, '')}.${s.slice(point + 1)}`;
  }
  return Number(s);
}

const cents = x => Math.round(x * 100);

/* ---------- the owner's two sources ---------- */

const active = (h, but) => h.store.all('source').filter(s => s.status === 'active' && s.id !== but);
const live = h => h.store.all('experiment').filter(e => LIVE.includes(e.status) && e.startedAt);
const on = (h, id) => { const s = h.store.get('source', id); return !!s && s.status === 'active'; };

/** The owner types numbers in: at least one of the two sources is there. */
export const typesIn = h => on(h, COUNTS) || on(h, MONEY);

/** The owner chose to type the numbers in: the sources take whatever the tests need and nothing else
    brings in. Returns whether that changed anything. */
export function typeIn(h) {
  const others = active(h, COUNTS);
  const wanted = [...new Set(h.store.all('experiment').filter(e => ['draft', 'awaiting_approval', ...LIVE].includes(e.status)).flatMap(e => h.experiments.metricsNeeded(e)))]
    .filter(m => !others.some(s => s.provides.includes(m)));
  return provide(h, wanted) | (active(h, MONEY).some(s => s.kind === 'payments') ? 0 : money(h)) ? true : false;
}

function provide(h, metrics) {
  const s = h.store.get('source', COUNTS);
  if (!s) return metrics.length ? !!h.data.addSource(OWNER, { id: COUNTS, kind: 'analytics', provides: metrics, note: 'Typed in by the owner, day by day.' }) : false;
  const all = [...new Set([...s.provides, ...metrics])];
  return all.length > s.provides.length || s.status !== 'active' ? !!h.data.setSource(OWNER, COUNTS, { provides: all, status: 'active' }) : false;
}

function money(h) {
  const s = h.store.get('source', MONEY);
  if (!s) return !!h.data.addSource(OWNER, { id: MONEY, kind: 'payments', provides: ['payment', 'refund', 'cost'], note: 'Typed in by the owner, day by day.' });
  return s.status !== 'active' ? !!h.data.setSource(OWNER, MONEY, { status: 'active' }) : false;
}

/** A new test may need something new counted. Once the owner types numbers in, that needs no question. */
export const keepTyping = h => typesIn(h) && typeIn(h);

/* ---------- what was typed before ---------- */

/* Every typed cell: { total, n: rows so far, at }, by its id without the last part. */
function ledger(h) {
  const cells = new Map();
  for (const source of [COUNTS, MONEY]) {
    if (!h.store.get('source', source)) continue;
    for (const r of h.store.observations(source)) {
      const cut = r.id.lastIndexOf('|');
      if (!r.id.startsWith('typed|')) continue;
      const c = cells.get(r.id.slice(0, cut)) || { total: 0, n: 0, at: r.at };
      c.total += r.currency ? cents(r.value) : r.value;
      c.n = Math.max(c.n, Number(r.id.slice(cut + 1)));
      cells.set(r.id.slice(0, cut), c);
    }
  }
  return cells;
}

const key = (day, scope, part, metric, who = '') => ['typed', day, scope, part, metric, who].join('|');
const part = k => { const [, day, scope, p, metric, who] = k.split('|'); return { day, scope, part: p, metric, who }; };

/* ---------- the form for a day ---------- */

const startOf = day => new Date(`${day}T00:00:00`).getTime();

/** Whether a day belongs to the first go of a test whose best version goes once more: those numbers are decided on. */
const inFirst = (h, exp, day) => { const q = h.experiments.second(exp); return !!q && day < localDay(q.at); };

/** Whether a test was running at some moment of that day, where the owner is. */
export function ranOn(h, exp, day) {
  const from = Math.max(startOf(day), Date.parse(exp.startedAt)), to = Math.min(startOf(addDays(day, 1)), Date.parse(h.now()) + 1);
  if (from >= to) return false;
  const pauses = [...(exp.pauses || []), ...(exp.pause ? [{ ...exp.pause, until: null }] : [])];
  return !pauses.some(p => Date.parse(p.at) <= from && (p.until === null || Date.parse(p.until) >= to));
}

/* What is asked for a test: the counts nothing else brings in, people first, and the money. */
function asked(h, exp) {
  const others = active(h, COUNTS), typed = h.store.get('source', COUNTS);
  const m = exp.objective.metric;
  const names = [...new Set([m.per || 'exposures', ...h.experiments.metricsNeeded(exp)])];
  const counts = on(h, COUNTS) ? names.filter(x => typed.provides.includes(x) && !others.some(s => s.provides.includes(x))) : [];
  const pays = on(h, MONEY) && !active(h, MONEY).some(s => s.kind === 'payments');
  return { counts, pays, payers: counts.find(x => PAYERS.test(x)) || null };
}

const show = n => (n ? String(n) : '0');

/** The form for one day: what to ask, with what was filled in before. Values are texts, by field id. */
export function dayForm(h, day) {
  const cells = ledger(h);
  const at = k => cells.get(k);
  const cur = h.policy().currency;
  const sign = amount(0, cur).replace(/[\d.,\s\u00a0]/g, '');
  const values = {};
  const put = (id, cell, text) => { values[id] = cell ? text(cell.total) : ''; };
  const inMoney = c => show(Math.abs(c) / 100);
  const ran = live(h).filter(e => ranOn(h, e, day));
  const tests = ran.filter(e => day >= countsFrom(h, e)).map(exp => {
    const ask = asked(h, exp);
    const versions = h.experiments.shown(exp).map(v => ({ id: v.id, name: v.name }));
    /* Money paid back is asked too, so say which of the two is the number of refunds. */
    const fields = ask.counts.map(m => ({ id: m, label: `${cap(nameOf(h, m))}${ask.pays && /refund/.test(m) ? ' (how many)' : ''}`, money: false }));
    if (ask.pays) {
      if (!ask.payers) fields.push({ id: '@payers', label: 'People who paid', money: false });
      fields.push({ id: '@in', label: `Money in (${sign})`, money: true }, { id: '@back', label: `Money paid back (${sign})`, money: true });
    }
    for (const v of versions) {
      for (const m of ask.counts) put(`${exp.id}|${v.id}|${m}`, at(key(day, exp.id, v.id, m)), show);
      if (!ask.pays) continue;
      const mine = [...cells].filter(([k]) => k.startsWith(`typed|${day}|${exp.id}|${v.id}|`)).map(([k, c]) => ({ ...part(k), total: c.total }));
      const paid = mine.filter(c => c.metric === 'payment'), back = mine.filter(c => c.metric === 'refund');
      const sum = list => (list.length ? { total: list.reduce((n, c) => n + c.total, 0) } : null);
      put(`${exp.id}|${v.id}|@in`, sum(paid), inMoney);
      put(`${exp.id}|${v.id}|@back`, sum(back) || (paid.length ? { total: 0 } : null), inMoney);
      if (!ask.payers) values[`${exp.id}|${v.id}|@payers`] = paid.length ? show(paid.filter(c => c.total && c.who !== 'none').length) : '';
    }
    return { id: exp.id, title: exp.title, versions, fields, wait: exp.design.wait || 0 };
  }).filter(t => t.fields.length);
  const pays = on(h, MONEY) && !active(h, MONEY).some(s => s.kind === 'payments');
  const rest = on(h, MONEY) ? [...(pays ? [['payment', `Money in (${sign})`], ['refund', `Money paid back (${sign})`]] : []), ['cost', `Costs (${sign})`]] : [];
  for (const [m] of rest) put(`rest||${m}`, at(key(day, 'rest', '', m)), inMoney);
  for (const [c] of FROM) put(`from|${c}|${NEW_PEOPLE}`, at(key(day, 'from', c, NEW_PEOPLE)), show);
  /* A finished test keeps the numbers it was decided on, so they aren't asked again. */
  const closed = h.store.all('experiment').filter(e => (!LIVE.includes(e.status) || inFirst(h, e, day)) && [...cells.keys()].some(k => k.startsWith(`typed|${day}|${e.id}|`))).map(e => e.title);
  /* Nobody counts yet in a test that waits until it is clear what people do. */
  const early = ran.filter(e => day < countsFrom(h, e) && !inFirst(h, e, day)).map(e => ({ title: e.title, wait: e.design.wait, from: countsFrom(h, e) }));
  return {
    day, tests, early, closed, rest: rest.map(([id, label]) => ({ id, label })), from: FROM.map(([id, label]) => ({ id, label })), values,
    filled: [...cells.keys()].some(k => k.startsWith(`typed|${day}|`)), counted: FROM.some(([c]) => values[`from|${c}|${NEW_PEOPLE}`] !== ''),
  };
}

/** The days a running test still misses: all of them up to yesterday. Today isn't over yet. */
export function openDays(h) {
  const today = localDay(h.now());
  const done = new Set([...ledger(h).keys()].map(k => { const p = part(k); return `${p.day}|${p.scope}`; }));
  const out = new Set();
  for (const e of live(h)) {
    const ask = asked(h, e);
    if (!ask.counts.length && !ask.pays) continue;
    for (let d = countsFrom(h, e); d < today; d = addDays(d, 1)) if (!done.has(`${d}|${e.id}`) && ranOn(h, e, d)) out.add(d);
  }
  return [...out].sort();
}

/** The days filled in so far, newest first: [{ day, in, out }] in the plan's currency. */
export function filledDays(h) {
  const days = new Map();
  for (const [k, c] of ledger(h)) {
    const p = part(k);
    const d = days.get(p.day) || { day: p.day, in: 0, out: 0 };
    if (p.metric === 'payment') d.in += c.total / 100;
    if (p.metric === 'refund' || p.metric === 'cost') d.out += c.total / 100;
    days.set(p.day, d);
  }
  return [...days.values()].sort((a, b) => b.day.localeCompare(a.day));
}

/* ---------- saving a day ---------- */

/* What the owner typed, read and checked: { numbers by field id } or a refusal that says what to change. */
function read(h, form, values) {
  const out = {};
  const wrong = [];
  const take = (id, label, isMoney) => {
    const x = parseNumber(values[id]);
    if (!Number.isFinite(x) || x < 0) wrong.push(`${label}: fill in a number, 0 or more.`);
    else if (!isMoney && !Number.isInteger(x)) wrong.push(`${label}: fill in a whole number.`);
    else out[id] = isMoney ? cents(x) : x;
  };
  for (const t of form.tests) for (const v of t.versions) for (const f of t.fields) take(`${t.id}|${v.id}|${f.id}`, `Version ${v.id}, ${low(f.label)}`, f.money);
  for (const f of form.rest) take(`rest||${f.id}`, `Everything else, ${low(f.label)}`, true);
  for (const f of form.from) take(`from|${f.id}|${NEW_PEOPLE}`, f.label, false);
  need(!wrong.length, wrong.slice(0, 3).join(' '));
  return out;
}

const low = s => s[0].toLowerCase() + s.slice(1).replace(/ \(.+\)$/, '');

/** Numbers that are probably a slip: far more in a day than the test expects. [] when all looks right. */
export function oddities(h, day, values) {
  const form = dayForm(h, day);
  const n = read(h, form, values);
  return form.tests.flatMap(t => {
    const exp = h.experiments.get(t.id);
    const units = exp.objective.metric.per || 'exposures';
    const usual = Math.ceil(exp.design.dailyTraffic / h.experiments.shown(exp).length);
    return t.versions.filter(v => n[`${t.id}|${v.id}|${units}`] > Math.max(20, usual * 5))
      .map(v => `${n[`${t.id}|${v.id}|${units}`].toLocaleString('en-US')} ${nameOf(h, units)} for version ${v.id} in one day is far more than the ${usual.toLocaleString('en-US')} the team expected.`);
  });
}

/** The tests these numbers would finish, tried out on a copy: a result doesn't change afterwards, so the
    owner gets to look once more. again: they would decide which version goes once more. */
export function wouldEnd(h, day, values) {
  const { ended, again } = saveDay(copyOf(h), day, values);
  return [...ended, ...again].map(id => ({ id, title: h.experiments.get(id).title, ...(again.includes(id) ? { again: true } : {}) }));
}

/** Saves a day the owner filled in. Only what changed is added. Returns { added, ended, again, growth }. */
export function saveDay(h, day, values) {
  const today = localDay(h.now());
  need(/^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(startOf(day)), 'Choose a day.');
  need(day <= today, 'That day hasn’t come yet.');
  const form = dayForm(h, day);
  const n = read(h, form, values);
  const cells = ledger(h);
  const cur = h.policy().currency;
  const counts = [], paid = [];
  /* Noon of that day, but never later than now or before the test began. */
  const time = exp => { const noon = Date.parse(`${day}T12:00:00Z`), from = exp ? Date.parse(exp.startedAt) : -Infinity; return new Date(Math.min(Date.parse(h.now()), Math.max(noon, from))).toISOString(); };
  /* Adds what is missing from a cell to make it the number typed. */
  const set = (rows, k, to, row, always) => {
    const c = cells.get(k) || { total: 0, n: 0, at: row.at };
    const diff = to - c.total;
    if (!diff && (c.n || !always)) return;
    const value = row.currency ? diff / 100 : diff;
    rows.push({ ...row, id: `${k}|${c.n + 1}`, at: c.at, value });
    cells.set(k, { total: to, n: c.n + 1, at: c.at });
  };
  for (const t of form.tests) {
    const exp = h.experiments.get(t.id);
    const ask = asked(h, exp);
    const at = time(exp);
    for (const v of t.versions) {
      const of = f => n[`${t.id}|${v.id}|${f}`];
      const row = { at, experiment: t.id, version: v.id };
      for (const m of ask.counts) set(counts, key(day, t.id, v.id, m), of(m), { ...row, metric: m }, true);
      if (ask.pays) typedMoney(h, { cells, set, rows: paid, day, exp, v, row: { ...row, currency: cur }, people: of(ask.payers || '@payers'), total: of('@in'), back: of('@back') });
    }
    checkRates(h, exp, cells, ask);
  }
  for (const f of form.rest) {
    const x = n[`rest||${f.id}`];
    set(paid, key(day, 'rest', '', f.id), f.id === 'payment' ? x : -x, { at: time(), metric: f.id, currency: cur }, true);
  }
  const from = form.from.filter(f => n[`from|${f.id}|${NEW_PEOPLE}`] || form.counted);
  for (const f of from) set(counts, key(day, 'from', f.id, NEW_PEOPLE), n[`from|${f.id}|${NEW_PEOPLE}`], { at: time(), metric: NEW_PEOPLE, channel: f.id }, true);
  return h.store.tx(() => {
    if (from.length) provide(h, [NEW_PEOPLE]);
    const done = [[MONEY, paid], [COUNTS, counts]].filter(([, rows]) => rows.length).map(([source, rows]) => h.data.ingest(OWNER, source, rows, { note: `Typed in for ${day}` }));
    return {
      added: counts.length + paid.length,
      ended: [...new Set(done.flatMap(r => r.experiments).filter(e => ['concluded', 'undecided', 'stopped'].includes(e.status)).map(e => e.experiment))],
      again: [...new Set(done.flatMap(r => r.experiments).filter(e => e.again).map(e => e.experiment))],
      growth: done.flatMap(r => r.growth || []),
    };
  });
}

/* One version's money for one day, as amounts per person: the total shared over the people who paid,
   to the cent, and what was paid back taken off the earliest payers. */
function typedMoney(h, { cells, set, rows, day, exp, v, row, people, total, back }) {
  const of = (metric, d) => [...cells].map(([k, c]) => ({ ...part(k), k, total: c.total })).filter(c => c.scope === exp.id && c.part === v.id && c.metric === metric && (!d || c.day === d));
  const label = `Version ${v.id}`;
  const before = [...new Set(of('payment').filter(c => c.day < day && c.total > 0).map(c => c.who))];
  const today = Array.from({ length: people }, (_, i) => `${day} ${v.id} ${i + 1}`);
  const who = today.length ? today : total ? before : [];
  need(!total || who.length, `${label}: money came in, but nobody paid. Fill in how many people paid.`);
  need(!total || total >= who.length, `${label}: that is less than a cent for each person who paid.`);
  const was = of('payment', day).map(c => c.who);
  /* A day without money is stored too, as nobody's 0, so that it counts as filled in. */
  const all = [...new Set([...was, ...(total ? who : []), ...(!was.length && !total ? ['none'] : [])])];
  const share = who.length ? Math.floor(total / who.length) : 0, extra = who.length ? total - share * who.length : 0;
  for (const u of all) {
    const i = who.indexOf(u);
    set(rows, key(day, exp.id, v.id, 'payment', u), total && i >= 0 ? share + (i < extra ? 1 : 0) : 0, { ...row, metric: 'payment', unit: `${exp.id} ${u}` }, true);
  }
  /* What everyone has paid, less what they got back on other days. */
  const balance = new Map();
  for (const c of of('payment').sort((a, b) => a.day.localeCompare(b.day))) balance.set(c.who, (balance.get(c.who) || 0) + c.total);
  for (const c of of('refund').filter(x => x.day !== day)) balance.set(c.who, (balance.get(c.who) || 0) + c.total);
  let left = back;
  const refunds = new Map(of('refund', day).map(c => [c.who, 0]));
  for (const [u, has] of balance) {
    if (!left || u === 'none') continue;
    const take = Math.min(left, Math.max(0, has));
    if (take) refunds.set(u, -take);
    left -= take;
  }
  need(!left, `${label}: more was paid back than the ${amount((back - left) / 100, row.currency)} its people have paid. If it was for something else, fill it in under everything else.`);
  need([...balance].every(([u, has]) => has + (refunds.get(u) || 0) >= 0), `${label}: on a later day more was paid back than this leaves. Change that day first.`);
  for (const [u, to] of refunds) set(rows, key(day, exp.id, v.id, 'refund', u), to, { ...row, metric: 'refund', unit: `${exp.id} ${u}` });
}

/* A slip in one count can end a whole test without an answer, so it is refused here, in time. */
function checkRates(h, exp, cells, ask) {
  const total = (v, m) => [...cells].filter(([k]) => { const p = part(k); return p.scope === exp.id && p.part === v && p.metric === m; }).reduce((n, [, c]) => n + c.total, 0);
  const seen = new Set();
  for (const m of [exp.objective.metric, ...exp.guardrails.map(g => g.metric)]) {
    const per = m.per || 'exposures';
    if (!ask.counts.includes(m.name) || !ask.counts.includes(per) || seen.has(m.name + per)) continue;
    seen.add(m.name + per);
    for (const v of exp.variants) {
      const x = total(v.id, m.name), n = total(v.id, per);
      need(x <= n, `Version ${v.id} would have more ${nameOf(h, m.name)} (${x}) than ${nameOf(h, per)} (${n}) since the test began. Check both numbers, and fill in earlier days first.`);
    }
  }
}

/** What happened when a day was saved, in a sentence. */
export function savedText(h, day, r) {
  return r.added ? `Saved the numbers for ${dayText(day, localDay(h.now()))}.` : 'Nothing changed.';
}

/* ---------- numbers from a file ---------- */

/** A name in the file for a count: the metric's own name, or the plan's words for it. */
function metricFrom(h, text) {
  const s = clean(String(text ?? ''), 60).toLowerCase();
  const known = [...new Set(h.store.all('experiment').flatMap(e => h.experiments.metricsNeeded(e)))];
  return known.find(m => m === s || nameOf(h, m).toLowerCase() === s) || s.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

/** The harness's name for where a file comes from: Google Analytics is google-analytics. */
function sourceId(from) {
  const id = clean(from, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 22);
  need(id.length >= 2, 'Say where these numbers come from, like Stripe or Google Analytics.');
  need(!id.startsWith('typed'), 'That name is taken by the numbers you type in. Choose another.');
  return id;
}

/** Rows from a file or a pasted table, from wherever the owner says they come. The source is made or
    widened to fit. Returns what the harness says about the import, with the source's id. */
export function importFile(h, { from, text, name = '' }) {
  const id = sourceId(from);
  const byTitle = new Map(h.store.all('experiment').map(e => [e.title.toLowerCase(), e.id]));
  const rows = h.data.parse(text, name).map(r => {
    if (!r || typeof r !== 'object') return r;
    const value = typeof r.value === 'string' ? parseNumber(r.value) : r.value;
    const exp = r.experiment && byTitle.get(String(r.experiment).trim().toLowerCase());
    return { ...r, metric: metricFrom(h, r.metric), value: Number.isFinite(value) && String(r.value).trim() !== '' ? value : r.value, ...(exp ? { experiment: exp } : {}) };
  });
  need(rows.length, 'There are no rows in it yet.');
  const metrics = [...new Set(rows.map(r => r && r.metric).filter(Boolean))];
  need(metrics.length, 'Each row needs a metric: what it counts, like paid or payment.');
  const amounts = rows.filter(r => r && r.currency);
  const kind = amounts.some(r => r.value > 0) ? 'payments' : amounts.length ? 'costs' : 'analytics';
  const had = h.store.get('source', id);
  const source = had && had.kind !== 'payments' && kind === 'payments' ? `${id}-payments` : id;
  return h.store.tx(() => {
    const s = h.store.get('source', source);
    if (!s) h.data.addSource(OWNER, { id: source, kind, provides: metrics, note: clean(from, 60) });
    else if (s.status !== 'active' || metrics.some(m => !s.provides.includes(m))) h.data.setSource(OWNER, source, { provides: [...new Set([...s.provides, ...metrics])], status: 'active' });
    return { ...h.data.ingest(OWNER, source, rows, { note: clean(name, 200) }), source };
  });
}

/** The numbers will come in a file from somewhere: that settles what a test needs before it starts. */
export function expectFile(h, from) {
  const id = sourceId(from);
  const others = active(h);
  const wanted = [...new Set(h.store.all('experiment').filter(e => ['draft', 'awaiting_approval', ...LIVE].includes(e.status)).flatMap(e => h.experiments.metricsNeeded(e)))]
    .filter(m => !others.some(s => s.provides.includes(m)));
  const pays = !others.some(s => s.kind === 'payments');
  const provides = [...wanted, ...(pays ? ['payment', 'refund', 'fee'] : [])];
  need(provides.length, 'The numbers come in already.', 'conflict');
  const had = h.store.get('source', id);
  if (!had) h.data.addSource(OWNER, { id, kind: pays ? 'payments' : 'analytics', provides, note: clean(from, 60) });
  else if (pays && had.kind !== 'payments') h.data.addSource(OWNER, { id: `${id}-payments`, kind: 'payments', provides, note: clean(from, 60) });
  else h.data.setSource(OWNER, id, { provides: [...new Set([...had.provides, ...provides])], status: 'active' });
}

/** A file that would work now, with the test and the counts it needs filled in. */
export function exampleFile(h) {
  const day = localDay(h.now());
  const exp = live(h)[0] || h.store.all('experiment').filter(e => e.startedAt).pop();
  const cur = h.policy().currency;
  const lines = ['at,metric,value,currency,unit,experiment,version'];
  if (exp) {
    for (const v of h.experiments.shown(exp)) for (const m of h.experiments.metricsNeeded(exp)) lines.push(`${day},${m},0,,,${exp.id},${v.id}`);
    lines.push(`${day},payment,6.00,${cur},customer-1,${exp.id},${exp.variants[0].id}`);
  } else lines.push(`${day},payment,6.00,${cur},,,`, `${day},cost,-2.50,${cur},,,`);
  return lines.join('\n');
}

/** Where the numbers come from, for the page: [{ name, text, fresh }]. */
export function sourcesView(h) {
  return h.data.sources().filter(s => !(s.id === COUNTS || s.id === MONEY)).map(s => ({
    id: s.id, name: s.note || s.id, on: s.status === 'active',
    text: `${cap(and(s.provides.map(m => nameOf(h, m))))}: ${s.rows ? `${plural(s.rows, 'row')}, last brought in ${onDay(localDay(s.lastImport), localDay(h.now()))}` : 'nothing brought in yet'}.`,
    fresh: s.fresh,
  }));
}

/** The files a running test waits for: where its numbers come from, when the newest are over two days old. */
export function lateFiles(h, id) {
  const exp = h.experiments.get(id);
  const needs = new Set(h.experiments.metricsNeeded(exp));
  if (Date.parse(h.now()) - Date.parse(h.experiments.since(exp).at) < (2 + (exp.design.wait || 0)) * DAY) return [];
  return h.data.sources().filter(s => s.status === 'active' && s.id !== COUNTS && s.id !== MONEY && !s.fresh && (s.kind === 'payments' || s.provides.some(m => needs.has(m)))).map(s => s.note || s.id);
}
