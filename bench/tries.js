/* What does it bring to try several things at once, and to let the best one go once more? The rules are the harness's own:
   clearly, standout and holds from src/tries.js decide which of a step's versions goes once more, and whether it stays. A
   quick test (src/experiments.js) goes by the same. No AI model is involved.

   Two things are measured:
   - A year in a shop. Four in a hundred visitors buy at the start. Every new version changes that: six in ten hardly do, a
     quarter makes it worse, the others make it better, and in some cases one in so many is a hit that brings two to four
     times as many. Three ways to go through that year see the same kind of versions.
   - A beginning. Nothing is in use yet, there are three versions, and the team needs one to go on with.
   The rates are made up, and so is how often a hit comes along: that is why there are several cases. */
import { clearly, holds, standout } from '../src/tries.js';
import { SOON } from '../src/stakes.js';
import { twoProportion, median } from '../src/stats.js';
import { seeded } from '../src/util.js';

const YEAR = 364, START = 0.04, TOP = 0.3;
/* Below this it is worse. Less than two in a hundred is nothing anybody would notice. */
const WORSE = 0.98;
const at = (did, shown) => ({ did, shown, cost: 0, in: 0 }), add = (a, b) => at(a.did + b.did, a.shown + b.shown);
const between = (a, b, rnd) => a + rnd() * (b - a);

/** How many of n people do it. Large numbers are drawn from the normal curve that they follow by then. */
function count(n, p, rnd) {
  if (n * p > 60) {
    const z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    return Math.max(0, Math.min(n, Math.round(n * p + z * Math.sqrt(n * p * (1 - p)))));
  }
  let k = 0;
  for (let i = 0; i < n; i++) if (rnd() < p) k++;
  return k;
}

/** What a new version does to the share that buys: 1 is nothing. */
function version(hits, rnd) {
  if (rnd() < hits) return between(2, 4, rnd);
  const u = rnd();
  return u < 0.6 ? between(0.93, 1.07, rnd) : u < 0.85 ? between(0.7, 0.93, rnd) : between(1.07, 1.3, rnd);
}

/** The three ways: how many new versions at once, for how many days, and whether the best one goes once more. */
export const WAYS = {
  one: { name: 'One full A/B test at a time', versions: 1, days: 28 },
  tries: { name: 'The harness, with little to lose', versions: 3, days: SOON, again: true },
  once: { name: 'The same, but nothing goes twice', versions: 3, days: SOON },
};

/** A year in one shop. Returns how many times as many people buy at the end, how many versions stayed, and how many of
    those made it worse. */
export function year(way, { visitors, hits }, rnd) {
  const { versions, days, again } = WAYS[way];
  let p = START, kept = 0, worse = 0;
  const show = (n, q) => at(count(n, Math.min(TOP, q), rnd), n);
  for (let day = days; day <= YEAR; day += days) {
    const n = Math.floor((days * visitors) / (versions + 1)), now = show(n, p);
    const shown = Array.from({ length: versions }, () => { const does = version(hits, rnd); return { does, x: show(n, p * does) }; });
    const best = shown.reduce((a, b) => (b.x.did > a.x.did ? b : a));
    let stays;
    if (way === 'one') {
      const t = twoProportion(now.did, n, best.x.did, n);
      stays = t.diff > 0 && t.p < 0.05;
    } else {
      stays = clearly(best.x, now, false);
      if (stays && again) {
        day += days;
        if (day > YEAR) break;
        const m = Math.floor((days * visitors) / 2), now2 = show(m, p), x2 = show(m, p * best.does);
        stays = holds(x2, add(best.x, x2), now2, add(now, now2)).held;
      }
    }
    if (!stays) continue;
    kept++;
    if (best.does < WORSE) worse++;
    p = Math.min(TOP, p * best.does);
  }
  return { times: p / START, kept, worse };
}

/** A beginning with three versions, each shown to n people: the share that does it with the version the team ends up with, when it
    looks at the first time, at the second time only, or at both, as the harness does; and with the best of the three. Or
    null when nobody did it with any of them. */
export function beginning(n, rnd) {
  /* Most ideas do little, and now and then one does a lot: one in eight on average. */
  const p = [0, 1, 2].map(() => Math.min(...Array.from({ length: 7 }, rnd))), ids = ['0', '1', '2'];
  const first = Object.fromEntries(ids.map(id => [id, { id, ...at(count(n, p[id], rnd), n) }]));
  const { best, next } = standout(Object.values(first));
  if (best == null) return null;
  const go = id => at(count(n, p[id], rnd), n), x = go(best), other = next == null ? null : go(next);
  const end = holds(x, add(first[best], x), other, other && add(first[next], other), false);
  return {
    first: p[best], second: p[other && other.did > x.did ? next : best], best: Math.max(...p),
    both: end.held ? p[end.other ? next : best] : null,
  };
}

const HITS = [[0, 'never a hit'], [0.01, 'one hit in a hundred'], [0.03, 'three hits in a hundred']];
export const SCENARIOS = [10, 40, 200, 1000].flatMap(visitors => HITS.map(([hits, say]) => ({ id: `${visitors}-${hits * 100}`, name: `${visitors.toLocaleString('en-US')} visitors a day, ${say}`, visitors, hits })));
export const PEOPLE = [10, 25, 60];

/** Each case draws its own random numbers, so it comes out the same whether it runs alone or with others. */
const caseSeed = (seed, id) => [...id].reduce((x, c) => Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0, (2166136261 ^ seed) >>> 0);
const mean = xs => xs.reduce((a, b) => a + b, 0) / xs.length;

export function benchYear({ runs = 4000, seed = 1, only } = {}) {
  return SCENARIOS.filter(s => !only || only.includes(s.id)).map(s => ({
    id: s.id, scenario: s.name, runs,
    ways: Object.fromEntries(Object.keys(WAYS).map(way => {
      const rnd = seeded(caseSeed(seed, `${s.id} ${way}`)), shops = Array.from({ length: runs }, () => year(way, s, rnd));
      const kept = shops.reduce((n, x) => n + x.kept, 0);
      return [way, {
        middle: median(shops.map(x => x.times)), average: mean(shops.map(x => x.times)), worseOff: shops.filter(x => x.times < WORSE).length / runs,
        kept: kept / runs, keptWorse: kept ? shops.reduce((n, x) => n + x.worse, 0) / kept : null,
      }];
    })),
  }));
}

export function benchBeginning({ runs = 4000, seed = 1 } = {}) {
  return PEOPLE.map(people => {
    const rnd = seeded(caseSeed(seed, `begin-${people}`)), all = Array.from({ length: runs * 50 }, () => beginning(people, rnd));
    /* Only beginnings where every way ends up with a version can be compared. */
    const same = all.filter(x => x && x.both != null);
    return { people, runs: all.length, none: 1 - same.length / all.length, ...Object.fromEntries(['first', 'second', 'both', 'best'].map(k => [k, mean(same.map(x => x[k]))])) };
  });
}

/* node bench/tries.js [shops per case] [case ids, comma-separated, or begin] [--json] */
if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2).filter(a => a !== '--json'), json = process.argv.includes('--json');
  const runs = Number(args[0] || 4000), only = args[1] ? args[1].split(',') : undefined, started = Date.now();
  const pct = x => (x == null ? '–' : `${(x * 100).toFixed(1)}%`).padStart(6), times = x => `×${x.toFixed(2)}`;
  if (!json) console.log(`${runs} shops of a year per case. How many times as many people buy at the end, in the middle shop and on average / shops that end worse off / versions kept / of those, the ones that made it worse\n`);
  for (const r of benchYear({ runs, only })) {
    if (json) { console.log(JSON.stringify(r)); continue; }
    console.log(r.scenario);
    for (const [way, x] of Object.entries(r.ways)) console.log(`  ${WAYS[way].name.padEnd(34)} ${times(x.middle)}  ${times(x.average)}  ${pct(x.worseOff)}  ${x.kept.toFixed(1).padStart(4)}  ${pct(x.keptWorse)}`);
  }
  if (!only || only.includes('begin')) {
    if (!json) console.log('\nNothing in use yet, three versions. The share that does it with the version the team goes on with: after the first time / the second time only / both times together, as the harness does / the best of the three. And how often it has none to go on with');
    for (const r of benchBeginning({ runs })) console.log(json ? JSON.stringify(r) : `  ${String(r.people).padStart(3)} people for each  ${pct(r.first)}  ${pct(r.second)}  ${pct(r.both)}  ${pct(r.best)}   ${pct(r.none)}`);
  }
  if (!json) console.log(`\n${((Date.now() - started) / 1000).toFixed(1)} s`);
}
