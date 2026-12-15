/* How often do the harness's A/B tests get it wrong? Simulated customers with known true rates go
   through the real harness: design, launch, a daily import from the owner's sources, guardrails,
   decision. No AI model is involved. For comparison, the same data is also judged the way an agent
   without the harness often does it: look every day and stop as soon as the difference is
   "significant". Cases with prices also import a payment per paying customer, so that the profit rule
   decides too; the others measure the conversion and guardrail rules alone (requireProfit off). */
import { Harness, OWNER } from '../src/harness.js';
import * as experiments from '../src/experiments.js';
import { twoProportion, median } from '../src/stats.js';
import { seeded } from '../src/util.js';

const DAY = 86400000;

function workspace({ requireProfit }) {
  let t = Date.parse('2027-01-04T09:00:00Z');
  const h = new Harness({ now: () => new Date(t).toISOString() });
  h.init(OWNER, { name: 'Benchmark' });
  h.addAgent(OWNER, 'ana', { model: 'bench' });
  h.pve.put(OWNER, {
    id: 'business', title: 'Benchmark business',
    requirements: [{ text: 'People who pay stay glad they did.', check: 'Refunds per payment, weekly.', metric: 'refunds/paid <= 5%' }],
    preferences: [{ text: 'More trial users pay.', metric: 'paid/trial: increase' }],
  });
  h.setPolicy(OWNER, { launchLevel: 0, requireProfit });
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['exposures', 'trial', 'paid', 'refunds'] });
  if (requireProfit) h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund'] });
  return { h, tick: () => { t += DAY; } };
}

function count(n, p, rnd) {
  let k = 0;
  for (let i = 0; i < n; i++) if (rnd() < p) k++;
  return k;
}

/** One test from design to decision. With prices, every paying customer is a payment (and a refund,
    if refunded) in the payments source. */
export function runTest(truth, rnd, { baseline = 5, mde = 1.5, traffic = 600, prices } = {}) {
  const { h, tick } = workspace({ requireProfit: !!prices });
  /* The design is decided in a meeting before it exists. ana is the only agent here, so hers is the only
     draft: no vote, and the meeting decides once she has estimated, talked and estimated again. It
     doesn't touch the statistics. */
  const round = h.experiments.design('ana', {
    pve: 'business', title: 'Test', hypothesis: 'B converts more trial users.',
    variants: [{ name: 'A' }, { name: 'B' }], objective: 'P1', baseline, mde, dailyTraffic: traffic,
  }).id;
  h.meeting.estimate('ana', round, { probability: 50, reason: 'The benchmark’s design.' });
  h.meeting.talk('ana', round, { remarks: [] });
  h.meeting.reestimate('ana', round, { probability: 50, moved: 'none' });
  const e = h.experiments.get(h.meeting.get(round).decision.work.id);
  h.experiments.launch('ana', e.id);
  const sum = { A: { n: 0, x: 0 }, B: { n: 0, x: 0 } };
  let out = null, peek = null, day = 0;
  /* The peeker sees the same customers, ignores refunds and profit, and checks every day until B looks
     significantly better or the planned sample is reached, even after the harness has stopped the test. */
  const peeking = () => !peek && Math.min(sum.A.n, sum.B.n) < e.design.perVariant;
  while ((!out || peeking()) && day < 365) {
    day++;
    tick();
    const at = h.now();
    const counts = [], money = [];
    for (const v of ['A', 'B']) {
      const n = traffic / 2;
      const paid = count(n, truth[v].paid, rnd);
      const refunds = count(paid, truth[v].refunds, rnd);
      sum[v].n += n;
      sum[v].x += paid;
      for (const [metric, value] of Object.entries({ exposures: n, trial: n, paid, refunds })) counts.push({ at, metric, value, experiment: e.id, version: v });
      if (prices && !out) {
        for (let k = 0; k < paid; k++) {
          const unit = `${v}-${day}-${k}`;
          money.push({ id: `p-${unit}`, at, metric: 'payment', value: prices[v], currency: 'EUR', unit, experiment: e.id, version: v });
          if (k < refunds) money.push({ id: `r-${unit}`, at, metric: 'refund', value: -prices[v], currency: 'EUR', unit, experiment: e.id, version: v });
        }
      }
    }
    if (!out) {
      if (money.length) h.data.ingest(OWNER, 'payments', money);
      const r = h.data.ingest(OWNER, 'analytics', counts).experiments.find(x => x.experiment === e.id);
      if (r.status === 'stopped') out = { stopped: true, day };
      else if (r.status === 'undecided') out = { undecided: true, day };
      else if (r.status === 'concluded') {
        const b = r.result.comparisons[0];
        out = { winner: r.result.winner, day, guardBlocked: b.significant && b.better && !b.guardrailsOk, profitBlocked: b.significant && b.better && b.guardrailsOk && b.profitOk === false };
      }
    }
    if (!peek) {
      const t = twoProportion(sum.A.x, sum.A.n, sum.B.x, sum.B.n);
      if (t.p < 0.05 && t.diff > 0) peek = { day };
    }
  }
  h.close();
  return { ...out, peekWinner: peek ? 'B' : null };
}

export const SCENARIOS = [
  { id: 'aa', name: 'No real difference', a: { paid: 0.05 }, b: { paid: 0.05 } },
  { id: 'worse', name: 'B is worse (4% against 5%)', a: { paid: 0.05 }, b: { paid: 0.04 } },
  { id: 'half', name: 'B is better by 0.75 points: half the designed size', a: { paid: 0.05 }, b: { paid: 0.0575 } },
  { id: 'full', name: 'B is better by 1.5 points: the designed size', a: { paid: 0.05 }, b: { paid: 0.065 } },
  { id: 'big', name: 'B is better by 3 points', a: { paid: 0.05 }, b: { paid: 0.08 } },
  { id: 'r45', name: 'B is better and has 4.5% refunds: within the 5% limit', a: { paid: 0.05 }, b: { paid: 0.065, refunds: 0.045 } },
  { id: 'r5', name: 'B is better and has 5% refunds: exactly at the limit', a: { paid: 0.05 }, b: { paid: 0.065, refunds: 0.05 } },
  { id: 'r8', name: 'B is better but has 8% refunds: over the limit', a: { paid: 0.05 }, b: { paid: 0.065, refunds: 0.08 } },
  { id: 'r12', name: 'B is better but has 12% refunds: far over the limit', a: { paid: 0.05 }, b: { paid: 0.065, refunds: 0.12 } },
  { id: 'both8', name: 'Both have 8% refunds: the product’s problem, not the test’s', a: { paid: 0.05, refunds: 0.08 }, b: { paid: 0.065, refunds: 0.08 } },
  /* Profit decides too. A costs €10; profit per trial user is the paid rate times the price, less refunds. */
  { id: 'p-aa', name: 'Profit: no difference, same price', a: { paid: 0.05 }, b: { paid: 0.05 }, prices: { A: 10, B: 10 } },
  { id: 'p-full', name: 'Profit: B better by 1.5 points, same price (+30% profit)', a: { paid: 0.05 }, b: { paid: 0.065 }, prices: { A: 10, B: 10 } },
  { id: 'p-more', name: 'Profit: B better by 1.5 points at €8.50 (+10% profit)', a: { paid: 0.05 }, b: { paid: 0.065 }, prices: { A: 10, B: 8.5 } },
  { id: 'p-even', name: 'Profit: B better by 1.5 points at €7.70 (same profit)', a: { paid: 0.05 }, b: { paid: 0.065 }, prices: { A: 10, B: 7.7 } },
  { id: 'p-less', name: 'Profit: B better by 1.5 points at €7 (-9% profit)', a: { paid: 0.05 }, b: { paid: 0.065 }, prices: { A: 10, B: 7 } },
  { id: 'p-cut', name: 'Profit: B better by 3 points at €5 (-20% profit)', a: { paid: 0.05 }, b: { paid: 0.08 }, prices: { A: 10, B: 5 } },
];

/** Each case draws its own random numbers, so it comes out the same whether it runs alone or with others,
    and with other settings it sees the same customers. */
const caseSeed = (seed, id) => [...id].reduce((x, c) => Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0, (2166136261 ^ seed) >>> 0);

export function benchAB({ runs = 1000, seed = 1, only } = {}) {
  const rows = [];
  for (const s of SCENARIOS.filter(x => !only || only.includes(x.id))) {
    const rnd = seeded(caseSeed(seed, s.id));
    const truth = { A: { refunds: 0.03, ...s.a }, B: { refunds: 0.03, ...s.b } };
    const results = [];
    for (let i = 0; i < runs; i++) results.push(runTest(truth, rnd, { prices: s.prices }));
    const share = f => results.filter(f).length / runs;
    const stops = results.filter(r => r.stopped).map(r => r.day);
    rows.push({
      id: s.id, scenario: s.name, runs,
      winnerB: share(r => r.winner === 'B'),
      stopped: share(r => r.stopped),
      stopDay: stops.length ? median(stops) : null,
      guardBlocked: share(r => r.guardBlocked),
      profitBlocked: s.prices ? share(r => r.profitBlocked) : null,
      undecided: share(r => r.undecided),
      peekWinnerB: share(r => r.peekWinner === 'B'),
    });
  }
  return rows;
}

/* node bench/ab.js [runs per case] [case ids, comma-separated] [guardrail settings as JSON] [--json]
   The guardrail settings are src/experiments.js GUARDRAIL; versions before it have none to change. */
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2).filter(a => a !== '--json');
  const runs = Number(args[0] || 1000);
  const only = args[1] ? args[1].split(',') : undefined;
  if (args[2]) Object.assign(experiments.GUARDRAIL, JSON.parse(args[2]));
  const started = Date.now();
  const pct = x => `${(x * 100).toFixed(1)}%`.padStart(6);
  if (!process.argv.includes('--json')) console.log(`${runs} simulated tests per case. B wins / stopped by a guardrail (median day) / winner blocked by a guardrail / by profit / undecided / B wins when peeking daily\n`);
  for (const r of benchAB({ runs, only })) {
    if (process.argv.includes('--json')) console.log(JSON.stringify(r));
    else console.log(`${r.id.padEnd(6)} ${r.scenario.padEnd(64)} ${pct(r.winnerB)}  ${pct(r.stopped)} ${r.stopDay == null ? '        ' : `(day ${String(Math.round(r.stopDay)).padStart(3)})`}  ${pct(r.guardBlocked)}  ${r.profitBlocked == null ? '     –' : pct(r.profitBlocked)}  ${pct(r.undecided)}  ${pct(r.peekWinnerB)}`);
  }
  console.log(`\n${((Date.now() - started) / 1000).toFixed(1)} s`);
}
