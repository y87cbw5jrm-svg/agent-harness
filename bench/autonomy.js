/* Which team earns autonomy? The harness gives the level to the team, from its answers in meetings (the
   median of round 2). Simulated forecasters with known styles stand for teams whose answers forecast
   that way, and answer a stream of yes/no questions. Their forecasts are scored with the harness's own
   functions (trackRecord, earnedLevel), so this measures the rules the harness uses. No AI model is
   involved. */
import { trackRecord } from '../src/meeting.js';
import { earnedLevel, DEFAULT_POLICY } from '../src/autonomy.js';
import { brier } from '../src/stats.js';
import { seeded } from '../src/util.js';

/** Questions like "will this A/B test produce a winner": the true chance varies per test. */
export const ENVIRONMENTS = {
  ab: { name: 'A/B tests: about 30% produce a winner', alpha: 1.2, beta: 2.8 },
  even: { name: 'Even questions: about 50% come true', alpha: 1, beta: 1 },
};

/** Forecasting styles. p is the question's true chance; base is how often such questions come true. */
export const STYLES = {
  sharp: { name: 'Sharp: knows the chance, small errors', forecast: (p, base, g) => p + 0.08 * g() },
  fair: { name: 'Fair: half the insight, cautious', forecast: (p, base, g) => 0.5 * p + 0.5 * base + 0.08 * g() },
  overconfident: { name: 'Overconfident: some insight, pushed to extremes', forecast: (p, base, g) => 0.5 + 2.2 * (p + 0.3 * g() - 0.5) },
  hedger: { name: 'Hedger: always about 50%', forecast: (p, base, g) => 0.5 + 0.06 * g() },
  parrot: { name: 'Parrot: always the base rate, no insight', forecast: (p, base) => base },
  pessimist: { name: 'Pessimist: always 10%', forecast: () => 0.1 },
};

const clamp = p => Math.min(0.97, Math.max(0.03, p));

function beta(a, b, rnd, g) {
  /* Gamma variates by Marsaglia and Tsang; fine for a, b >= 1. */
  const gamma = k => {
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v;
      do { x = g(); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = rnd();
      if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  };
  const x = gamma(a), y = gamma(b);
  return x / (x + y);
}

/** The first version's levels: few forecasts, and skill as measured, against always saying 50%. */
export const OLD_POLICY = {
  ...DEFAULT_POLICY,
  levels: [
    { level: 0, name: 'New', minResolved: 0, minSkill: null },
    { level: 1, name: 'Proven', minResolved: 5, minSkill: 0.05 },
    { level: 2, name: 'Trusted', minResolved: 15, minSkill: 0.15 },
    { level: 3, name: 'Autonomous', minResolved: 30, minSkill: 0.25 },
  ],
};

/** A rule turns scores into a record the level rule reads. 'vs50' is the old rule. */
export const RULES = {
  baseRate: { name: 'Skill against the best fixed guess (now)', record: scores => trackRecord(scores) },
  vs50: { name: 'Skill against always saying 50%, as measured (before)', record: scores => { const r = trackRecord(scores); return { ...r, skill: r.skillVs50, skillSE: 0 }; }, policy: OLD_POLICY },
};

export function benchAutonomy({ sims = 2000, rounds = 60, seed = 1, policy = DEFAULT_POLICY, checkpoints = [10, 20, 30, 60] } = {}) {
  const rnd = seeded(seed);
  const g = () => {
    let u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const out = [];
  for (const [envId, env] of Object.entries(ENVIRONMENTS)) {
    const base = env.alpha / (env.alpha + env.beta);
    const tally = {};
    for (const style of Object.keys(STYLES)) for (const rule of Object.keys(RULES)) tally[`${style}|${rule}`] = { levels: Object.fromEntries(checkpoints.map(c => [c, [0, 0, 0, 0]])), skill: [] };
    for (let s = 0; s < sims; s++) {
      const scores = Object.fromEntries(Object.keys(STYLES).map(k => [k, []]));
      for (let t = 1; t <= rounds; t++) {
        const p = beta(env.alpha, env.beta, rnd, g);
        const o = rnd() < p ? 1 : 0;
        for (const [style, def] of Object.entries(STYLES)) {
          const f = clamp(def.forecast(p, base, g));
          scores[style].push({ round1: brier(f, o), final: brier(f, o), outcome: o, kind: 'winner' });
        }
        if (checkpoints.includes(t)) {
          for (const style of Object.keys(STYLES)) {
            for (const [ruleId, rule] of Object.entries(RULES)) {
              const record = rule.record(scores[style].slice(-50));
              const level = earnedLevel(record, rule.policy || policy);
              tally[`${style}|${ruleId}`].levels[t][level]++;
              if (t === rounds) tally[`${style}|${ruleId}`].skill.push(record.skill);
            }
          }
        }
      }
    }
    for (const [key, v] of Object.entries(tally)) {
      const [style, rule] = key.split('|');
      const atLeast = (t, l) => v.levels[t].slice(l).reduce((a, b) => a + b, 0) / sims;
      const sorted = [...v.skill].sort((a, b) => a - b);
      out.push({
        env: envId, style, rule,
        level1at10: atLeast(10, 1), level1at20: atLeast(20, 1), level2at30: atLeast(30, 2), level3at60: atLeast(60, 3),
        skillAt60: sorted[Math.floor(sorted.length / 2)],
      });
    }
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const sims = Number(process.argv[2] || 2000);
  const policy = process.argv[3] ? { ...DEFAULT_POLICY, ...JSON.parse(process.argv[3]) } : DEFAULT_POLICY;
  const started = Date.now();
  const pct = x => `${(x * 100).toFixed(0)}%`.padStart(5);
  for (const r of benchAutonomy({ sims, policy })) {
    console.log(`${r.env.padEnd(5)} ${r.rule.padEnd(9)} ${r.style.padEnd(14)} L1@10 ${pct(r.level1at10)}  L1@20 ${pct(r.level1at20)}  L2@30 ${pct(r.level2at30)}  L3@60 ${pct(r.level3at60)}  skill@60 ${r.skillAt60.toFixed(2)}`);
  }
  console.log(`${((Date.now() - started) / 1000).toFixed(1)} s`);
}
