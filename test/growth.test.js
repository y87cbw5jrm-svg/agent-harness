import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { OWNER } from '../src/harness.js';
import { judge, GROWTH } from '../src/growth.js';
import { Store } from '../src/store.js';
import { workspace, analysis, meet } from './helpers.js';

const WIGGLE = [3, -2, 1, -3, 2, 0, -1];

/** A week of the owner's data, one import a day: visits per channel from web analytics, and a payment for
    each paying customer, tagged with the channel the customer came from. visits[channel] is a day's count,
    or { via: count } to say exactly where from; total adds the day's visits without a channel. Returns
    every import's growth events. */
function week(h, clock, { visits = {}, payers = {}, price = 10, total } = {}) {
  const events = [];
  for (let d = 0; d < 7; d++) {
    const day = h.now().slice(0, 10);
    const rows = total ? [{ at: day, metric: 'visits', value: total }] : [];
    for (const [channel, v] of Object.entries(visits)) {
      const parts = typeof v === 'number' ? { '': v } : v;
      for (const [via, n] of Object.entries(parts)) rows.push({ at: day, metric: 'visits', value: Math.max(0, n + WIGGLE[d]), channel, ...(via ? { via } : {}) });
    }
    const money = [];
    for (const [channel, n] of Object.entries(payers)) {
      for (let k = 0; k < n; k++) money.push({ id: `pay-${day}-${channel}-${k}`, at: day, metric: 'payment', value: price, currency: 'EUR', channel, unit: `cus-${day}-${channel}-${k}` });
    }
    if (money.length) events.push(...(h.data.ingest(OWNER, 'payments', money).growth || []));
    events.push(...(h.data.ingest(OWNER, 'web', rows).growth || []));
    clock.advance(1);
  }
  return events;
}

function shop({ dailySpend } = {}) {
  const { h, clock } = workspace();
  h.data.addSource(OWNER, { id: 'web', kind: 'analytics', provides: ['visits'] });
  if (dailySpend) h.setPolicy(OWNER, { dailySpend });
  return { h, clock };
}

const usual = { visits: { organic_search: 100, referral: { 'news.example': 20 }, paid_search: 100 }, payers: { organic_search: 3, referral: 1 } };
const rise = { visits: { organic_search: 100, referral: { 'news.example': 20, 'cookingblog.example': 40 }, paid_search: 200 }, payers: { organic_search: 3, referral: 4 } };

test('judging a week: large, real and not tiny', () => {
  assert.equal(judge([150, 150], [100, 100]), null, 'three usual weeks at least');
  assert.equal(judge([105, 110], [100, 100, 100, 100]).flagged, false, 'too small a rise');
  assert.equal(judge([160, 170], [100, 100, 100, 100]).flagged, true);
  const swings = judge([160, 170], [60, 140, 70, 130, 100, 100]);
  assert.equal(swings.flagged, false, 'the same rise is noise in a channel that swings this much');
  assert.equal(judge([25, 28], [10, 12, 9, 11]).flagged, false, 'fewer than 30 a week');
  assert.equal(judge([40, 45], [0, 0, 0]).flagged, true, 'a channel that had nothing and now has people');
  assert.equal(GROWTH.minGrowth, 0.2);
});

test('organic growth is flagged once its week is in, with where it came from; paid growth isn’t', () => {
  const { h, clock } = shop();
  for (let w = 0; w < 8; w++) assert.deepEqual(week(h, clock, { ...usual, total: 1000 + w * 500 }), [], `week ${w + 1}: steady channels raise nothing, and visits without a channel don't count`);
  const events = week(h, clock, rise);
  assert.deepEqual(events, [], 'week 9 is judged only once it has ended');
  const flagged = week(h, clock, rise).filter(e => e.event === 'flagged');
  assert.equal(flagged.length, 1, 'one flag: referral. paid_search doubled too, but it is bought');
  const g = h.growth.get(flagged[0].growth);
  assert.equal(g.channel, 'referral');
  assert.equal(g.status, 'flagged');
  assert.equal(g.week, '2027-03-01', 'week 9 was judged on Monday of week 10');
  assert.deepEqual([g.metrics.visits.usual, g.metrics.visits.recent], [140, 280]);
  assert.equal(g.vias[0].via, 'cookingblog.example');
  assert.match(g.summary, /^Organic growth in referral: visits 280 a week over the last 2 weeks, 100% above the usual 140 \(z [\d.]+\)\. Biggest rise via cookingblog\.example \(\+140 a week\)\. Research it before money moves/);
  const f = h.understand.finding(g.finding);
  assert.equal(f.kind, 'growth');
  assert.equal(f.by, 'system');
  const s = h.status('ana');
  assert.deepEqual(s.growth.open.map(x => [x.id, x.channel, x.status]), [[g.id, 'referral', 'flagged']]);
  assert.match(s.growth.open[0].next, /^Research it: draft an analysis that answers (finding-\d+) \(understand_save with finding "\1"\)\. Every agent drafts its own; no money moves before the team has picked one\.$/);
  assert.ok(s.openFindings.some(x => x.id === g.finding && x.kind === 'growth'));
  assert.throws(() => h.understand.addFinding('ana', { kind: 'growth', summary: 'Referrals are up!' }), /Growth is flagged by the harness/);
  assert.deepEqual(week(h, clock, rise).filter(e => e.event === 'flagged'), [], 'an open growth isn’t flagged again');
});

test('no money moves before research; then half the extra profit goes back into the channel', () => {
  const { h, clock } = shop({ dailySpend: [5, 20, 100, 500] });
  for (let w = 0; w < 8; w++) week(h, clock, usual);
  week(h, clock, rise);
  const g = h.growth.get(week(h, clock, rise).find(e => e.event === 'flagged').growth);
  assert.throws(() => h.spend.request('ana', { amount: 5, purpose: 'Recipes for the blog', serves: ['business:P2'], growth: g.id }), /has no fund now\. Research it/);
  const drafted = h.understand.save('ana', analysis({ question: 'Why are referrals up, and what would make them grow?', finding: g.finding }));
  assert.equal(h.growth.get(g.id).status, 'flagged', 'research counts once the team has picked it');
  assert.equal(h.growth.view(h.growth.get(g.id)).next, `The team is researching it in ${drafted.id}, at Draft. No money moves before the team has picked its analysis.`);
  const a = meet(h, 'analysis', g.finding).decision.work.id;
  let now = h.growth.get(g.id);
  assert.equal(now.status, 'researched');
  assert.equal(now.research, a);
  assert.match(h.growth.view(now).next, /Funds open when referral brings in more than its usual €70\.00 a week, by more than its usual swing of €26\.46, 2 weeks running/, 'week 8 had no extra profit yet; seven €10 payments a week swing about €26 by chance');
  week(h, clock, rise);
  now = h.growth.get(g.id);
  assert.equal(now.status, 'funded', 'weeks 9 and 10 each brought €210 above the usual €70');
  assert.deepEqual(now.fund.extra, [210, 210]);
  assert.equal(now.fund.perDay, 15, 'half of €210 a week, per day');
  const spend = request => {
    assert.equal(h.spend.request('ana', { serves: ['business:P2'], ...request }).state, 'draft');
    return h.spend.get(meet(h, 'spend', request.growth || '', { p: 70 }).decision.work.id);
  };
  assert.equal(spend({ amount: 12, purpose: 'Two guest recipes for the cooking blog', growth: g.id }).status, 'granted');
  assert.equal(h.growth.left(h.growth.get(g.id)), 3, 'more than the team’s own €5 a day: the fund is the limit');
  assert.throws(() => h.spend.request('ana', { amount: 4, purpose: 'More', serves: ['business:P2'], growth: g.id }), /has 3 EUR left today/);
  assert.equal(spend({ amount: 5, purpose: 'A tool' }).status, 'granted', 'the team’s own limit is untouched');
  assert.equal(h.growth.reserved(), 3);
  const owner = h.spend.request(OWNER, { amount: 131, purpose: 'Ads', serves: ['business:P2'] });
  assert.equal(owner.granted, false);
  assert.match(owner.blocked[0], /business budget of 150 EUR a day \(business:C1\): 3 EUR of today's is set aside for organic growth/);
  assert.equal(h.spend.request(OWNER, { amount: 128, purpose: 'Ads', serves: ['business:P2'] }).granted, true);
});

test('funds follow the money: they close when the extra profit stops, and the growth fades', () => {
  const { h, clock } = shop();
  for (let w = 0; w < 8; w++) week(h, clock, usual);
  week(h, clock, rise);
  const g = h.growth.get(week(h, clock, rise).find(e => e.event === 'flagged').growth);
  h.understand.save('ana', analysis({ finding: g.finding }));
  meet(h, 'analysis', g.finding);
  assert.deepEqual(week(h, clock, rise).map(e => e.event), ['funded'], 'week 10 judged: weeks 9 and 10 brought extra profit');
  assert.deepEqual(week(h, clock, usual).map(e => e.event), [], 'week 11 judged: it was a rise week too');
  assert.deepEqual(week(h, clock, usual).map(e => e.event), ['fund_closed'], 'week 12 judged: no extra profit');
  assert.equal(h.growth.get(g.id).status, 'researched');
  assert.deepEqual(week(h, clock, usual).map(e => e.event), ['faded'], 'week 13 judged: weeks 12 and 13 are back at the old level');
  const done = h.growth.get(g.id);
  assert.equal(done.status, 'faded');
  assert.equal(done.fund.perDay, 0);
  assert.equal(h.status(OWNER).growth.open.length, 0);
});

test('only the owner says which channels are paid; a channel without a class isn’t watched', () => {
  const { h, clock } = shop();
  const odd = { visits: { ...usual.visits, partner_feed: 30 }, payers: usual.payers };
  for (let w = 0; w < 8; w++) week(h, clock, odd);
  assert.deepEqual(h.status(OWNER).growth.channelsWithoutAClass, ['partner_feed']);
  assert.throws(() => h.growth.setChannel('ana', 'partner_feed', 'organic'), /Only the owner says which channels are paid/);
  assert.throws(() => h.growth.setChannel(OWNER, 'partner_feed', 'free'), /organic or paid/);
  assert.deepEqual(h.growth.setChannel(OWNER, 'Partner Feed', 'organic'), { channel: 'partner_feed', kind: 'organic' });
  assert.equal(h.status(OWNER).growth.channelsWithoutAClass, undefined);
  week(h, clock, rise);
  const g = h.growth.get(week(h, clock, rise).find(e => e.event === 'flagged').growth);
  assert.equal(g.channel, 'referral');
  assert.deepEqual(h.growth.setChannel(OWNER, 'referral', 'paid').closed, [g.id], 'reclassing the channel as paid closes its growth');
  assert.equal(h.growth.get(g.id).status, 'closed');
});

test('spending from a fund waits for the owner where the level allows no spending', () => {
  const { h, clock } = shop();
  for (let w = 0; w < 8; w++) week(h, clock, usual);
  week(h, clock, rise);
  const g = h.growth.get(week(h, clock, rise).find(e => e.event === 'flagged').growth);
  h.understand.save('ana', analysis({ finding: g.finding }));
  meet(h, 'analysis', g.finding);
  week(h, clock, rise);
  const r = h.spend.request('ana', { amount: 10, purpose: 'Guest recipes', serves: ['business:P2'], growth: g.id });
  assert.deepEqual(r.work, { kind: 'spend', subject: g.id, what: 'spending' }, 'the meeting on spending from that fund');
  const s = h.spend.get(meet(h, 'spend', g.id, { p: 70 }).decision.work.id);
  const approval = h.approvals.get(s.approval);
  assert.match(approval.reasons[0], /At level 0 \(New\) all of the team's spending waits for the owner, from growth funds too/);
  assert.match(approval.summary, /from growth-1's fund/);
  assert.equal(h.growth.reserved(), 15, 'not granted yet: still set aside');
  h.approvals.decide(OWNER, approval.id, 'approve');
  assert.equal(h.growth.left(h.growth.get(g.id)), 5);
});

test('a week waits until its data is in', () => {
  const { h, clock } = shop();
  for (let w = 0; w < 8; w++) week(h, clock, usual);
  /* Week 9's web data stops on Saturday, and nothing more comes in until Tuesday. */
  for (let d = 0; d < 6; d++) {
    h.data.ingest(OWNER, 'web', [{ at: h.now().slice(0, 10), metric: 'visits', value: 60, channel: 'referral' }]);
    clock.advance(1);
  }
  clock.advance(2);
  h.tick();
  assert.equal(h.growth.list().length, 0, 'Sunday of week 9 is missing, so week 9 waits');
  const late = h.data.ingest(OWNER, 'web', [{ at: '2027-03-07', metric: 'visits', value: 60, channel: 'referral' }]);
  assert.deepEqual(late.growth.map(e => e.event), ['flagged'], 'when Sunday arrives, week 9 is judged');
});

test('workspaces from before channels get the columns, and their rows stay', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-'));
  const file = path.join(dir, 'old.db');
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE observations (seq INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT NOT NULL, ext_id TEXT NOT NULL, at TEXT NOT NULL,
    metric TEXT NOT NULL, value REAL NOT NULL, currency TEXT, unit TEXT, experiment TEXT, variant TEXT, batch TEXT NOT NULL,
    imported_at TEXT NOT NULL, UNIQUE (source, ext_id))`);
  db.prepare('INSERT INTO observations (source, ext_id, at, metric, value, batch, imported_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run('web', 'r1', '2027-01-04T00:00:00.000Z', 'visits', 5, 'import-1', '2027-01-04T09:00:00.000Z');
  db.close();
  const store = new Store(file);
  assert.deepEqual(store.sourceStats().map(s => s.rows), [1]);
  assert.equal(store.observe({ source: 'web', extId: 'r2', at: '2027-01-05T00:00:00.000Z', metric: 'visits', value: 7, channel: 'referral', via: 'x.example', batch: 'import-2', importedAt: '2027-01-05T09:00:00.000Z' }), 'added');
  assert.deepEqual(store.channelStats().map(c => [c.channel, c.rows]), [['referral', 1]]);
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
