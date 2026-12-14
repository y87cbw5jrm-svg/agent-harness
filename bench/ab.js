/* How often do the harness's A/B tests get it wrong? Simulated customers with known true rates go
   through the real harness: design, launch, record, guardrails, decision. No AI model is involved.
   For comparison, the same data is also judged the way an agent without the harness often does it:
   look every day and stop as soon as the difference is "significant". */
import { Harness, OWNER } from '../src/harness.js';
import * as experiments from '../src/experiments.js';
import { twoProportion, median } from '../src/stats.js';
import { seeded } from '../src/util.js';

const DAY = 86400000;

function workspace() {
  let t = Date.parse('2027-01-04T09:00:00Z');
  const h = new Harness({ now: () => new Date(t).toISOString() });
  h.init(OWNER, { name: 'Benchmark' });
  h.addAgent(OWNER, 'ana', { model: 'bench' });
  h.pve.put(OWNER, {
    id: 'business', title: 'Benchmark business',
    requirements: [{ text: 'People who pay stay glad they did.', check: 'Refunds per payment, weekly.', metric: 'refunds/paid <= 5%' }],
    preferences: [{ text: 'More trial users pay.', metric: 'paid/trial: increase' }],
  });
  h.setPolicy(OWNER, { launchLevel: 0 });
  return { h, tick: () => { t += DAY; } };
}

function count(n, p, rnd) {
  let k = 0;
  for (let i = 0; i < n; i++) if (rnd() < p) k++;
  return k;
}

/** One test from design to decision. */
function runTest(truth, rnd, { baseline = 5, mde = 1.5, traffic = 600 } = {}) {
  const { h, tick } = workspace();
  const e = h.experiments.design('ana', {
    pve: 'business', title: 'Test', hypothesis: 'B converts more trial users.',
    variants: [{ name: 'A' }, { name: 'B' }], objective: 'P1', baseline, mde, dailyTraffic: traffic,
  });
  h.experiments.launch('ana', e.id);
  const sum = { A: { n: 0, x: 0 }, B: { n: 0, x: 0 } };
  let out = null, peek = null, day = 0;
  while (!out && day < 365) {
    day++;
    tick();
    for (const v of ['A', 'B']) {
      const n = traffic / 2;
      const paid = count(n, truth[v].paid, rnd);
      const refunds = count(paid, truth[v].refunds, rnd);
      sum[v].n += n;
      sum[v].x += paid;
      const r = h.experiments.record('ana', e.id, { variant: v, exposures: n, counts: { trial: n, paid, refunds } });
      if (r.stopped) out = { stopped: true, day };
      else if (r.concluded) {
        const b = r.result.comparisons[0];
        out = { winner: r.result.winner, day, guardBlocked: b.significant && b.better && !b.guardrailsOk };
      }
      if (out) break;
    }
    if (!out && !peek) {
      const t = twoProportion(sum.A.x, sum.A.n, sum.B.x, sum.B.n);
      if (t.p < 0.05 && t.diff > 0) peek = { day };
    }
  }
  h.close();
  return { ...out, peekWinner: peek ? 'B' : out.winner || null };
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
];

export function benchAB({ runs = 1000, seed = 1, only } = {}) {
  const rnd = seeded(seed);
  const rows = [];
  for (const s of SCENARIOS.filter(x => !only || only.includes(x.id))) {
    const truth = { A: { refunds: 0.03, ...s.a }, B: { refunds: 0.03, ...s.b } };
    const results = [];
    for (let i = 0; i < runs; i++) results.push(runTest(truth, rnd));
    const share = f => results.filter(f).length / runs;
    const stops = results.filter(r => r.stopped).map(r => r.day);
    rows.push({
      id: s.id, scenario: s.name, runs,
      winnerB: share(r => r.winner === 'B'),
      stopped: share(r => r.stopped),
      stopDay: stops.length ? median(stops) : null,
      guardBlocked: share(r => r.guardBlocked),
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
  if (!process.argv.includes('--json')) console.log(`${runs} simulated tests per case. B wins / stopped by a guardrail (median day) / winner blocked by a guardrail / B wins when peeking daily\n`);
  for (const r of benchAB({ runs, only })) {
    if (process.argv.includes('--json')) console.log(JSON.stringify(r));
    else console.log(`${r.id.padEnd(6)} ${r.scenario.padEnd(64)} ${pct(r.winnerB)}  ${pct(r.stopped)} ${r.stopDay == null ? '        ' : `(day ${String(Math.round(r.stopDay)).padStart(3)})`}  ${pct(r.guardBlocked)}  ${pct(r.peekWinnerB)}`);
  }
  console.log(`\n${((Date.now() - started) / 1000).toFixed(1)} s`);
}
