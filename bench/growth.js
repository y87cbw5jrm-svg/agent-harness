/* How well does the harness see organic growth? A simulated organic channel goes through the real
   harness: a weekly import of daily visits and payments, the weekly judgment, research the moment a
   flag goes up, and the fund. Each channel swings from week to week, as real traffic does. No AI model
   is involved. For comparison, the same weeks are also judged the way a dashboard alert often does it:
   a week 20% above the week before. */
import { Harness, OWNER } from '../src/harness.js';
import * as growth from '../src/growth.js';
import { mean, median } from '../src/stats.js';
import { seeded } from '../src/util.js';
import { LENSES } from '../src/lenses.js';

const DAY = 86400000;
const WEEKS = 30;
const CHANGE = 16;

const ANALYSIS = {
  question: 'Why is this channel growing, and what would make it grow more?',
  causeMap: [{ area: 'Channel', drivers: [{ name: 'More people', causes: ['A mention', 'Search ranking'] }] }],
  lenses: Object.fromEntries(LENSES.map(l => [l.id, { finding: 'Looked.', evidence: 'weak' }])),
  explanations: [
    { title: 'A mention', claim: 'Someone mentioned us', observation: 'One referrer brings most of the rise', test: 'Ask the referrer' },
    { title: 'Ranking', claim: 'We rank higher', observation: 'Search terms spread across many queries', test: 'Check rankings' },
  ],
  testOrder: { order: ['E1', 'E2'], why: 'Cheapest first.' },
  scale: 'None.', overturn: 'The rise stops.', conclusion: 'Look at the referrer first.',
};

/** Poisson draws, by inversion for small means and a normal approximation for large ones. */
function poisson(mean, rnd) {
  if (mean > 50) return Math.max(0, Math.round(mean + Math.sqrt(mean) * normal(rnd)));
  const l = Math.exp(-mean);
  let k = 0, p = rnd();
  while (p > l) { k++; p *= rnd(); }
  return k;
}
function normal(rnd) {
  return Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
}

/** One channel over 30 weeks. Each week's level swings by `cv` (a lognormal factor); the change starts in week 16. */
function runChannel(c, rnd) {
  let t = Date.parse('2027-01-04T09:00:00Z');
  const h = new Harness({ now: () => new Date(t).toISOString() });
  h.init(OWNER, { name: 'Benchmark' });
  h.addAgent(OWNER, 'ana', { model: 'bench' });
  h.data.addSource(OWNER, { id: 'shop', kind: 'payments', provides: ['visits', 'payment'] });
  const sigma = Math.sqrt(Math.log(1 + c.cv ** 2));
  const weeks = [], flagged = [], funded = [], aside = [];
  for (let w = 1; w <= WEEKS; w++) {
    const swing = Math.exp(sigma * normal(rnd) - sigma ** 2 / 2);
    const lift = c.change(w - CHANGE);
    const rows = [];
    let visits = 0;
    for (let d = 0; d < 7; d++) {
      const day = new Date(t).toISOString().slice(0, 10);
      const n = poisson(c.perDay * swing * lift, rnd);
      const payers = poisson(n * 0.02, rnd);
      visits += n;
      rows.push({ at: day, metric: 'visits', value: n, channel: 'referral' });
      for (let k = 0; k < payers; k++) rows.push({ id: `p-${day}-${k}`, at: day, metric: 'payment', value: 10, currency: 'EUR', channel: 'referral', unit: `u-${day}-${k}` });
      t += DAY;
    }
    weeks.push(visits);
    /* The import on Monday of week w + 1 brings week w, and judges it. The research follows at once. */
    for (const e of h.data.ingest(OWNER, 'shop', rows).growth || []) {
      if (e.event === 'flagged') {
        flagged.push(w);
        const round = h.understand.save('ana', { ...ANALYSIS, finding: h.growth.get(e.growth).finding }).id;
        /* The analysis counts once the team has picked it. ana is the only agent, so hers is the only
           draft, and the meeting decides once she has estimated, talked and estimated again. */
        h.meeting.estimate('ana', round, { probability: 50, reason: 'The weekly numbers show it.' });
        h.meeting.talk('ana', round, { remarks: [] });
        h.meeting.reestimate('ana', round, { probability: 50, moved: 'none' });
        /* The research can open the fund at once, when the money already shows it. */
        if (h.growth.get(e.growth).status === 'funded') funded.push(w);
      }
      if (e.event === 'funded') funded.push(w);
    }
    /* What the funds set aside for the coming week. */
    aside.push(h.growth.list({ open: true }).filter(g => g.status === 'funded').reduce((t, g) => t + g.fund.perDay * 7, 0));
  }
  h.close();
  /* The dashboard alert: a week 20% above the week before. */
  const alerts = [];
  for (let w = 2; w <= WEEKS; w++) if (weeks[w - 1] >= 30 && weeks[w - 1] >= 1.2 * weeks[w - 2]) alerts.push(w);
  return { flagged, funded, alerts, aside };
}

/** Weeks judged per channel: from week 5, when three usual weeks come before the two recent ones. */
const JUDGED = WEEKS - 4;

export const CASES = [
  { id: 'steady', name: 'Steady: 700 visits a week, swinging 10%', perDay: 100, cv: 0.1, change: () => 1 },
  { id: 'swing', name: 'Steady, swinging 20% from week to week', perDay: 100, cv: 0.2, change: () => 1 },
  { id: 'small', name: 'Steady and small: 70 visits a week', perDay: 10, cv: 0.1, change: () => 1 },
  { id: 'up30', name: 'Up 30% from week 16, and it stays', perDay: 100, cv: 0.1, change: k => (k >= 0 ? 1.3 : 1) },
  { id: 'up60', name: 'Up 60% from week 16, and it stays', perDay: 100, cv: 0.1, change: k => (k >= 0 ? 1.6 : 1) },
  { id: 'double', name: 'Doubles from week 16, and it stays', perDay: 100, cv: 0.1, change: k => (k >= 0 ? 2 : 1) },
  { id: 'trend', name: 'Grows 5% a week from week 16', perDay: 100, cv: 0.1, change: k => (k >= 0 ? 1.05 ** (k + 1) : 1) },
  { id: 'spike', name: 'Triples for one week (16), then back', perDay: 100, cv: 0.1, change: k => (k === 0 ? 3 : 1) },
];

const caseSeed = (seed, id) => [...id].reduce((x, c) => Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0, (2166136261 ^ seed) >>> 0);

export function benchGrowth({ runs = 1000, seed = 1, only } = {}) {
  const rows = [];
  for (const c of CASES.filter(x => !only || only.includes(x.id))) {
    const rnd = seeded(caseSeed(seed, c.id));
    const results = Array.from({ length: runs }, () => runChannel(c, rnd));
    const share = f => results.filter(f).length / runs;
    const steady = c.change(0) === 1 && c.change(5) === 1;
    /* For a change: the first flag, fund or alert in a week from the change on, counted from 1. */
    const after = list => { const w = list.find(x => x >= CHANGE); return w == null ? null : w - CHANGE + 1; };
    const perYear = (key, weeks) => (results.reduce((t, r) => t + r[key].length, 0) / (runs * weeks)) * 52;
    rows.push({
      id: c.id, name: c.name, runs,
      flagged: share(r => r.flagged.length > 0),
      flagsPerYear: steady ? perYear('flagged', JUDGED) : null,
      falseBefore: steady ? null : share(r => r.flagged.some(w => w < CHANGE)),
      weeksToFlag: steady ? null : median(results.map(r => after(r.flagged)).filter(x => x != null)),
      flaggedWithin4: steady ? null : share(r => { const k = after(r.flagged); return k != null && k <= 4; }),
      funded: steady ? share(r => r.funded.length > 0) : share(r => after(r.funded) != null),
      weeksToFund: steady ? null : median(results.map(r => after(r.funded)).filter(x => x != null)),
      /* Set aside per week, on average: over all weeks for a steady channel, from the change on otherwise.
         The change brings (lift - 1) × €140 a week of extra money; half of that is what a perfect fund holds. */
      asidePerWeek: mean(results.map(r => { const a = steady ? r.aside : r.aside.slice(CHANGE - 1); return a.reduce((t, x) => t + x, 0) / a.length; })),
      alertsPerYear: steady ? perYear('alerts', WEEKS - 1) : null,
      alertWithin4: steady ? null : share(r => { const k = after(r.alerts); return k != null && k <= 4; }),
    });
  }
  return rows;
}

/* node bench/growth.js [runs per case] [case ids, comma-separated] [GROWTH settings as JSON] [--json] */
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2).filter(a => a !== '--json');
  const runs = Number(args[0] || 1000);
  const only = args[1] ? args[1].split(',') : undefined;
  if (args[2]) Object.assign(growth.GROWTH, JSON.parse(args[2]));
  const started = Date.now();
  const pct = x => (x == null ? '     –' : `${(x * 100).toFixed(1)}%`.padStart(6));
  const num = (x, d = 1) => (x == null ? '   –' : x.toFixed(d).padStart(4));
  if (!process.argv.includes('--json')) console.log(`${runs} simulated channels per case, ${WEEKS} weeks each. Flagged / false flags per channel-year / median weeks to flag / flagged within 4 weeks / funded / median weeks to fund / € set aside a week // dashboard alert: per channel-year / within 4 weeks\n`);
  for (const r of benchGrowth({ runs, only })) {
    if (process.argv.includes('--json')) console.log(JSON.stringify(r));
    else console.log(`${r.id.padEnd(7)} ${r.name.padEnd(44)} ${pct(r.flagged)} ${num(r.flagsPerYear, 2)} ${num(r.weeksToFlag)} ${pct(r.flaggedWithin4)} ${pct(r.funded)} ${num(r.weeksToFund)} ${num(r.asidePerWeek)}  // ${num(r.alertsPerYear, 2)} ${pct(r.alertWithin4)}`);
  }
  console.log(`\n${((Date.now() - started) / 1000).toFixed(1)} s`);
}
