/* Organic growth: people who come on their own, through search, referrals, word of mouth or posts
   nobody paid for. When the owner's data shows it, the harness flags it, has an agent research it, and
   puts money behind it.

   1. Flag. Once a week, each organic channel's last two weeks are compared with its usual level, the
      eight weeks before them. A rise is flagged when it is large (at least 20%), real (at least 2.75
      standard deviations, counting the week-to-week swings the channel showed before) and not tiny (at
      least 30 a week). Every week is judged once, when the data for it is in, so looking more often
      doesn't flag more.
   2. Research. A flag opens a finding, and no money moves until an agent answers it with an analysis
      (understand.js): where the people come from, who they are, why now, what would make it grow, and
      whether it brings in money.
   3. Fund. After the research, the harness reinvests part of the extra profit the channel brings in:
      money tagged with the channel, above its level before the rise by more than its usual week-to-week
      swing, two weeks running. The fund is a daily amount, set aside in the business budget, that agents
      spend with spend_request and the growth's id. It follows the money every week, closes when the
      extra profit stops, and the growth fades when the channel is back at its old level.

   Only the owner's data counts, and only the owner decides which channels are paid: a channel an agent
   could call organic would turn ad spend into a fund. */
import { need, OWNER, SYSTEM, dayOf, money, plural } from './util.js';
import { mean } from './stats.js';
import { STAGES } from './meeting.js';

/** The rules for judging a week. Benchmarked in bench/growth.js. */
export const GROWTH = {
  recentWeeks: 2,       // the weeks judged together
  baselineWeeks: 8,     // the weeks before them: the channel's usual level
  minBaselineWeeks: 3,  // with fewer, a channel isn't judged yet
  minGrowth: 0.2,       // the recent weeks at least 20% above the usual level
  minCount: 30,         // and at least 30 a week
  z: 2.75,              // and at least 2.75 standard deviations above it
  cvFloor: 0.1,         // week-to-week swings are counted as at least 10%, so a calm stretch doesn't flag noise
  fadeWithin: 0.1,      // a growth fades when its weeks are back within 10% of the old level
  fundWeeks: 2,         // a fund follows extra profit in each of the last two weeks
};

/** Channels nobody pays for per visit, and channels that are bought. The owner decides the rest. */
export const ORGANIC = ['organic', 'organic_search', 'seo', 'direct', 'referral', 'referrals', 'organic_social', 'social',
  'email', 'newsletter', 'community', 'word_of_mouth', 'press', 'organic_video', 'organic_shopping', 'app_store'];
export const PAID = ['paid', 'paid_search', 'paid_social', 'paid_video', 'paid_shopping', 'paid_other', 'ads', 'cpc', 'ppc',
  'display', 'affiliate', 'affiliates', 'sponsored', 'influencer', 'cross_network', 'audio'];
export const OPEN = ['flagged', 'researched', 'funded'];

const DAY = 86400000;
const iso = t => new Date(t).toISOString().slice(0, 10);
const addDays = (day, n) => iso(Date.parse(`${day}T00:00:00Z`) + n * DAY);
const mondayOf = day => { const t = Date.parse(`${day}T00:00:00Z`); return iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY); };
/** The first Monday on or after a time: the first week its data covers fully. */
const firstFullWeek = at => { const d = dayOf(at); const m = mondayOf(d); return m === d ? d : addDays(m, 7); };
const start = day => `${day}T00:00:00.000Z`;
const r1 = x => Math.round(x * 10) / 10;
const r2 = x => Math.round(x * 100) / 100;
const pct = x => `${Math.round(x * 100)}%`;

/** One judgment: the recent weeks against the usual level. Null when there aren't enough usual weeks.
    The standard deviations are counted on a log scale: traffic swings by a share of its level, and one
    lucky week shouldn't weigh more than an unlucky one. bench/growth.js measures the difference. */
export function judge(recent, baseline, p = GROWTH) {
  const k = baseline.length;
  if (k < p.minBaselineWeeks || !recent.length) return null;
  const m = mean(baseline), r = mean(recent);
  const log = x => Math.log(x + 1);
  const lm = mean(baseline.map(log));
  const s2 = k > 1 ? baseline.reduce((t, x) => t + (log(x) - lm) ** 2, 0) / (k - 1) : 0;
  /* At least the swing of counting (1 / the level) plus cvFloor, so a calm stretch doesn't flag noise. */
  const v = Math.max(s2, 1 / Math.max(m, 1) + p.cvFloor ** 2);
  const z = (mean(recent.map(log)) - lm) / Math.sqrt(v / recent.length + v / k);
  const growth = m > 0 ? r / m - 1 : null;
  return { recent: r, baseline: m, growth, z, flagged: r >= p.minCount && (m === 0 || growth >= p.minGrowth) && z >= p.z };
}

export class Growth {
  constructor(h) { this.h = h; }

  /* ---- channels: the owner says which are organic ---- */

  classOf(channel) {
    const set = this.h.store.get('channel', channel);
    if (set) return set.kind;
    return ORGANIC.includes(channel) ? 'organic' : PAID.includes(channel) ? 'paid' : 'unknown';
  }

  channels() {
    return this.h.store.channelStats().map(c => {
      const set = this.h.store.get('channel', c.channel);
      return { channel: c.channel, kind: this.classOf(c.channel), setBy: set ? OWNER : 'default', rows: c.rows, first: c.first, last: c.last };
    });
  }

  /** Owner only: whether a channel is organic (watched for growth) or paid. */
  setChannel(actor, name, kind) {
    this.h.requireOwner(actor, 'Only the owner says which channels are paid. Calling a paid channel organic would turn ad spend into a growth fund.');
    const channel = String(name ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    need(/^[a-z][a-z0-9_]*$/.test(channel), 'A channel name is lowercase letters, digits and underscores, like organic_search.');
    need(['organic', 'paid'].includes(kind), 'A channel is organic or paid.');
    return this.h.store.tx(() => {
      this.h.store.put('channel', channel, { channel, kind, setAt: this.h.now() }, this.h.now());
      this.h.log(OWNER, 'channel.set', channel, { kind });
      const closed = [];
      if (kind === 'paid') {
        for (const g of this.list({ open: true }).filter(x => x.channel === channel)) {
          this.end(g, 'closed', 'The owner classed the channel as paid.');
          closed.push(g.id);
        }
      }
      return { channel, kind, ...(closed.length ? { closed } : {}) };
    });
  }

  /* ---- growths ---- */

  get(id) {
    const g = this.h.store.get('growth', id);
    need(g, `There is no growth "${id}".`, 'not_found');
    return g;
  }

  list({ open } = {}) {
    return this.h.store.all('growth').filter(g => !open || OPEN.includes(g.status));
  }

  openFor(channel) {
    return this.list({ open: true }).find(g => g.channel === channel) || null;
  }

  /** Granted today from a growth's fund. */
  grantedToday(id) {
    const today = dayOf(this.h.now());
    return this.h.store.all('spend').filter(s => s.growth === id && s.status === 'granted' && s.day === today).reduce((t, s) => t + s.amount, 0);
  }

  /** What is left of a fund today. */
  left(g) {
    return g.status === 'funded' && g.fund ? r2(Math.max(0, g.fund.perDay - this.grantedToday(g.id))) : 0;
  }

  /** Money set aside today for growth funds, other than `except`: the rest of the budget is for everything else. */
  reserved(except) {
    return r2(this.list({ open: true }).filter(g => g.id !== except).reduce((t, g) => t + this.left(g), 0));
  }

  /** What an agent or the owner sees: the evidence, the research and the fund, and what happens next. */
  view(g) {
    const cur = this.h.policy().currency;
    const next = g.status === 'flagged'
      ? this.researchNext(g)
      : g.status === 'researched' ? (g.fund && g.fund.note) || 'Funds open when the channel brings in clear extra profit, above its usual swing, two weeks running.'
        : g.status === 'funded' ? `Spend from it with spend_request and growth "${g.id}": ${money(this.left(g), cur)} left today.`
          : g.note || 'Closed.';
    return { ...g, leftToday: this.left(g), next };
  }

  /* ---- the weekly judgment ---- */

  /** Judges every week that has ended and whose data is in, once. Then funds follow the money. When the
      owner took watching for growth out of the workflow, the weeks pass without a judgment. */
  check() {
    return this.h.store.tx(() => {
      const coverage = this.h.store.channelCoverage();
      if (!coverage.length) return [];
      const watching = this.h.workflow.has('growth');
      const lastEnded = addDays(mondayOf(dayOf(this.h.now())), -7);
      const state = this.h.store.get('meta', 'growth') || { judged: {}, money: null };
      const lastData = new Map(this.h.store.sourceStats().map(s => [s.source, dayOf(s.last)]));
      const span = rows => ({
        first: rows.reduce((m, r) => (r.first < m ? r.first : m), rows[0].first),
        end: rows.reduce((m, r) => { const d = lastData.get(r.source) || ''; return d < m ? d : m; }, '9999-12-31'),
      });
      const moneyRows = coverage.filter(c => c.money);
      const moneyCov = moneyRows.length ? span(moneyRows) : null;
      if (moneyCov) {
        state.moneyFrom = firstFullWeek(moneyCov.first);
        this.h.store.put('meta', 'growth', state, this.h.now());
      }
      const events = [];
      for (const metric of [...new Set(coverage.map(c => c.metric))]) {
        const cov = span(coverage.filter(c => c.metric === metric));
        let week = state.judged[metric] ? addDays(state.judged[metric], 7) : firstFullWeek(cov.first);
        while (week <= lastEnded && addDays(week, 6) <= cov.end) {
          if (watching) events.push(...this.judgeWeek(metric, week, firstFullWeek(cov.first)));
          state.judged[metric] = week;
          week = addDays(week, 7);
        }
      }
      if (moneyCov) {
        let week = state.money ? addDays(state.money, 7) : state.moneyFrom;
        while (week <= lastEnded && addDays(week, 6) <= moneyCov.end) {
          state.money = week;
          this.h.store.put('meta', 'growth', state, this.h.now());
          events.push(...this.fundAll());
          week = addDays(week, 7);
        }
      }
      this.h.store.put('meta', 'growth', state, this.h.now());
      return events;
    });
  }

  /** The step went out of the workflow: no money is set aside for growth any more, and research that hadn't
      started isn't needed. */
  unplugged() {
    for (const g of this.list({ open: true })) {
      this.end(g, 'closed', 'The owner took watching for growth out of the workflow.');
      if (g.status === 'flagged') this.h.understand.pass(g.finding);
    }
  }

  /** The step came into the workflow: the last week is judged again, so it works at once. */
  plugged() {
    const state = this.h.store.get('meta', 'growth');
    if (!state) return;
    state.judged = Object.fromEntries(Object.entries(state.judged).map(([metric, week]) => [metric, addDays(week, -7)]));
    this.h.store.put('meta', 'growth', state, this.h.now());
  }

  /** One week of one metric, for every organic channel that has it. */
  judgeWeek(metric, week, covered) {
    const p = GROWTH;
    const recentWeeks = Array.from({ length: p.recentWeeks }, (_, i) => addDays(week, -7 * (p.recentWeeks - 1 - i)));
    if (recentWeeks[0] < covered) return [];
    const baselineWeeks = Array.from({ length: p.baselineWeeks }, (_, i) => addDays(recentWeeks[0], -7 * (p.baselineWeeks - i)))
      .filter(w => w >= covered);
    const rows = this.h.store.channelWeeks(start(baselineWeeks[0] || recentWeeks[0]), start(addDays(week, 7))).filter(r => r.metric === metric);
    const events = [];
    for (const channel of [...new Set(rows.map(r => r.channel))]) {
      if (this.classOf(channel) !== 'organic') continue;
      const value = w => { const r = rows.find(x => x.channel === channel && x.week === w); return r ? (r.money ? r.positive : r.total) : 0; };
      const recent = recentWeeks.map(value), baseline = baselineWeeks.map(value);
      const isMoney = rows.some(r => r.money);
      const open = this.openFor(channel);
      if (open) { events.push(...this.follow(open, metric, recent, baseline, week, { recentWeeks, isMoney })); continue; }
      const j = judge(recent, baseline);
      if (j && j.flagged) events.push(this.flag(channel, metric, j, { week, recentWeeks, baselineWeeks, isMoney }));
    }
    return events;
  }

  evidence(metric, j, recentWeeks, money) {
    return {
      metric, counts: money ? 'payments' : metric, usual: r1(j.baseline), recent: r1(j.recent),
      growth: j.growth == null ? null : r2(j.growth), z: r1(j.z), since: recentWeeks[0], back: false,
    };
  }

  flag(channel, metric, j, { week, recentWeeks, baselineWeeks, isMoney }) {
    const id = `growth-${this.h.store.next('growth')}`;
    const ev = this.evidence(metric, j, recentWeeks, isMoney);
    const vias = this.vias(channel, metric, recentWeeks, baselineWeeks);
    const usualMoney = this.usualMoney(channel, baselineWeeks);
    const what = `${ev.counts} ${Math.round(ev.recent).toLocaleString('en-US')} a week over the last ${plural(recentWeeks.length, 'week')}`;
    const rise = ev.growth == null ? `from none before` : `${pct(ev.growth)} above the usual ${Math.round(ev.usual).toLocaleString('en-US')}`;
    const top = vias.length ? ` Biggest rise via ${vias[0].via} (+${Math.round(vias[0].rise).toLocaleString('en-US')} a week).` : '';
    const summary = `Organic growth in ${channel}: ${what}, ${rise} (z ${ev.z}).${top} Research it before money moves: where do these people come from, who are they, why now, what would make it grow, and does it bring in money?`;
    const finding = this.h.understand.addFinding(SYSTEM, { kind: 'growth', summary, data: { growth: id } });
    const g = {
      id, channel, status: 'flagged', flaggedAt: this.h.now(), week, summary,
      metrics: { [metric]: ev }, vias, usualMoney, finding: finding.id, research: null, fund: null,
    };
    this.h.store.insert('growth', id, g, this.h.now());
    this.h.log(SYSTEM, 'growth.flagged', id, { channel, metric, usual: ev.usual, recent: ev.recent, z: ev.z, finding: finding.id });
    return { growth: id, event: 'flagged', channel, summary };
  }

  /** The vias that rose most: weekly averages in the recent weeks against the usual weeks. */
  vias(channel, metric, recentWeeks, baselineWeeks) {
    const end = start(addDays(recentWeeks[recentWeeks.length - 1], 7));
    const recent = this.h.store.viaTotals(channel, metric, start(recentWeeks[0]), end);
    const before = baselineWeeks.length ? this.h.store.viaTotals(channel, metric, start(baselineWeeks[0]), start(recentWeeks[0])) : [];
    return recent.filter(v => v.via).map(v => {
      const b = before.find(x => x.via === v.via);
      const usual = b && baselineWeeks.length ? b.total / baselineWeeks.length : 0;
      return { via: v.via, recent: r1(v.total / recentWeeks.length), usual: r1(usual), rise: r1(v.total / recentWeeks.length - usual) };
    }).filter(v => v.rise > 0).sort((a, b) => b.rise - a.rise).slice(0, 3);
  }

  /** The channel's money per week before the rise, from weeks the money data covers, and how much it
      swings from week to week: at least what counting single payments swings. Null without enough weeks. */
  usualMoney(channel, baselineWeeks) {
    const state = this.h.store.get('meta', 'growth') || {};
    const from = state.moneyFrom;
    const weeks = from ? baselineWeeks.filter(w => w >= from) : [];
    if (weeks.length < GROWTH.minBaselineWeeks) return null;
    const rows = this.moneyWeeks(channel, weeks);
    const net = rows.map(r => r.net), perWeek = mean(net);
    const sd = Math.sqrt(net.reduce((t, x) => t + (x - perWeek) ** 2, 0) / (net.length - 1));
    const counting = Math.sqrt(mean(rows.map(r => r.sq)));
    return { perWeek: r2(perWeek), swing: r2(Math.max(sd, counting)), weeks: weeks.length };
  }

  /** Money tagged with a channel, per week: the net amount, and the sum of squared amounts. */
  moneyWeeks(channel, weeks) {
    const rows = this.h.store.channelWeeks(start(weeks[0]), start(addDays(weeks[weeks.length - 1], 7))).filter(r => r.channel === channel && r.money);
    return weeks.map(w => {
      const these = rows.filter(r => r.week === w);
      return { net: these.reduce((t, r) => t + r.total, 0), sq: these.reduce((t, r) => t + r.sq, 0) };
    });
  }

  /** An open growth's channel, another week: a newly rising metric joins it, and it fades when it is back. */
  follow(g, metric, recent, baseline, week, { recentWeeks, isMoney }) {
    const events = [];
    const ev = g.metrics[metric];
    if (ev) {
      ev.latest = r1(mean(recent));
      ev.back = ev.latest <= ev.usual * (1 + GROWTH.fadeWithin);
    } else {
      const j = judge(recent, baseline);
      if (!(j && j.flagged)) return events;
      g.metrics[metric] = this.evidence(metric, j, recentWeeks, isMoney);
      this.h.log(SYSTEM, 'growth.widened', g.id, { metric, usual: g.metrics[metric].usual, recent: g.metrics[metric].recent });
      events.push({ growth: g.id, event: 'widened', channel: g.channel, metric });
    }
    g.week = week;
    this.h.store.put('growth', g.id, g, this.h.now());
    if (Object.values(g.metrics).every(m => m.back)) {
      this.end(g, 'faded', `${g.channel} is back within ${pct(GROWTH.fadeWithin)} of its level before the rise.`);
      events.push({ growth: g.id, event: 'faded', channel: g.channel });
    }
    return events;
  }

  end(g, status, note) {
    const done = { ...g, status, note, endedAt: this.h.now(), fund: g.fund ? { ...g.fund, perDay: 0 } : null };
    this.h.store.put('growth', g.id, done, this.h.now());
    this.h.log(SYSTEM, `growth.${status}`, g.id, { note });
    return done;
  }

  /* ---- research and funds ---- */

  /** What a flagged growth waits for: the team's analysis that answers its finding. */
  researchNext(g) {
    const m = this.h.meeting.openOn('analysis', g.finding);
    if (m) return `The team is researching it in ${m.id}, at ${STAGES[m.state]}. No money moves before the team has picked its analysis.`;
    return `Research it: draft an analysis that answers ${g.finding} (understand_save with finding "${g.finding}"). Every agent drafts its own; no money moves before the team has picked one.`;
  }

  /** Called when an analysis that answers a growth's finding is saved: the owner's, or the one the
      team's meeting picked. The research is done; funds may follow. */
  researched(finding, analysis) {
    const g = this.list().find(x => x.finding === finding.id);
    if (!g || g.status !== 'flagged') return null;
    const done = { ...g, status: 'researched', research: analysis.id, researchedBy: analysis.by, researchedAt: this.h.now() };
    this.h.store.put('growth', g.id, done, this.h.now());
    this.h.log(analysis.by, 'growth.researched', g.id, { analysis: analysis.id });
    this.fundAll();
    return this.get(g.id);
  }

  /** Every researched growth's fund, from the last complete week of money, within the budget's share. */
  fundAll() {
    const state = this.h.store.get('meta', 'growth') || {};
    const policy = this.h.policy();
    const cur = policy.currency;
    const live = this.list({ open: true }).filter(g => g.status !== 'flagged');
    if (!live.length || !state.money) return [];
    const wanted = new Map(live.map(g => [g.id, this.wanted(g, state.money, policy)]));
    const budget = this.h.autonomy.budget();
    const cap = budget ? budget.limit * policy.growthShare : Infinity;
    const total = [...wanted.values()].reduce((t, w) => t + w.perDay, 0);
    const factor = total > cap ? cap / total : 1;
    const events = [];
    for (const g of live) {
      const w = wanted.get(g.id);
      const perDay = r2(w.perDay * factor);
      const capped = factor < 1 && w.perDay > 0;
      const note = w.note || (capped
        ? `Growth funds can hold ${pct(policy.growthShare)} of the business budget (${budget.ref}), so this one gets ${money(perDay, cur)} of the ${money(w.perDay, cur)} a day it earned. Only the owner can raise the budget.`
        : null);
      const before = g.fund ? g.fund.perDay : 0;
      const fund = { perDay, wanted: r2(w.perDay), extra: w.extra, week: state.money, reinvest: policy.reinvest, capped, note };
      const status = perDay > 0 ? 'funded' : 'researched';
      this.h.store.put('growth', g.id, { ...g, status, fund, ...(perDay > 0 && !g.fundedAt ? { fundedAt: this.h.now() } : {}) }, this.h.now());
      if (perDay !== before) {
        const event = before === 0 ? 'funded' : perDay === 0 ? 'fund_closed' : 'fund_changed';
        this.h.log(SYSTEM, `growth.${event}`, g.id, { perDay, extra: w.extra });
        events.push({ growth: g.id, event, channel: g.channel, perDay });
      }
    }
    return events;
  }

  /** What a growth has earned: the reinvested share of its extra profit, the smallest of the last weeks.
      Every one of those weeks must be above the usual level by more than the usual swing: a good week
      by chance isn't extra profit. */
  wanted(g, week, policy) {
    if (!g.usualMoney) {
      return { perDay: 0, extra: null, note: 'There is no money tagged with this channel from before the rise, so its extra profit can’t be measured. Tag payments with the channel the customer came from.' };
    }
    const weeks = Array.from({ length: GROWTH.fundWeeks }, (_, i) => addDays(week, -7 * (GROWTH.fundWeeks - 1 - i)));
    const extra = this.moneyWeeks(g.channel, weeks).map(r => r2(r.net - g.usualMoney.perWeek));
    const swing = g.usualMoney.swing || 0;
    if (!extra.every(x => x > 0 && x > swing)) {
      const cur = policy.currency;
      return { perDay: 0, extra, note: `Funds open when ${g.channel} brings in more than its usual ${money(g.usualMoney.perWeek, cur)} a week, by more than its usual swing of ${money(swing, cur)}, ${plural(GROWTH.fundWeeks, 'week')} running.` };
    }
    return { perDay: (policy.reinvest * Math.min(...extra)) / 7, extra, note: null };
  }
}

