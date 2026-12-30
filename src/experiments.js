/* A/B tests with the PvE built in. The objective is a preference (wens) with a metric; the guardrails
   are every binding requirement and constraint with a rate limit, in the experiment's PvE and the PvEs
   above it. Agents can add guardrails but never remove one.

   Only real-world data counts. Results come from the owner's data sources (data.js), never from agents.
   Profit is the gold standard: a version that lowers profit per unit can't win, and without measured
   profit no version wins at all (unless the owner turns requireProfit off).

   No peeking: the sample size is fixed when the test is designed, nobody decides before it is reached,
   and agents don't see interim results at all. A guardrail can stop a test early: that is a safety
   stop, not a decision about the winner. Rates and probabilities in this API are percentages.

   When it takes days before it is clear what someone does, like paying after a free trial, the design
   says how many (wait). Each person then counts only once those days are over, on that day, and the test
   runs that much longer. Counted on the day they start, the newest people would look like people who
   don't pay, in every version, and a real difference would disappear.

   With little to lose, a test needn't be sure before it may start (stakes.js). Then the new versions of several agents run
   side by side in one test, next to what runs now, for two weeks at most, however few people that are. The one that does
   clearly better goes once more with other people, only next to what runs now: a good week can be luck, and luck seldom
   comes twice. The limits, profit and hidden numbers count there just as much. Most of these versions may fail, because each
   costs little. BENCHMARKS.md measures what this way brings, and what it costs, next to one full test at a time. */
import { need, clean, list, OWNER, SYSTEM, TEAM, percent, points, plural, perUnit, hashFraction, sentence } from './util.js';
import { sampleSize, minDetectable, twoProportion, wilson, normInv, normCdf } from './stats.js';
import { isRate, meets, formatMetric, parseMetric, REF } from './pve.js';
import { sameBelief } from './edge.js';
import { checkLaunch } from './rules.js';
import { parseUse } from './ui.js';
import { subjectName } from './apart.js';
import { aimText, progressOf } from './beachhead.js';
import { STAGES } from './meeting.js';
import { AT_ONCE, CLEAR, FEW, clearly } from './tries.js';
import { SOON, careful, cash, reasonsOf } from './stakes.js';

const IDS = ['A', 'B', 'C', 'D'];
/* Guardrail settings. bench/ab.js measures what they do: see BENCHMARKS.md.
   min            units a rate needs before it is judged
   breach         confidence that a version breaks a limit, before it is stopped
   controlWithin  one-sided confidence that the control meets the limit, so the version caused the breach
   worse          one-sided confidence that the version is worse than the control, when the control doesn't
                  clearly meet the limit
   profit         one-sided confidence that a version made less profit per unit than the control, before it
                  is barred from winning. At 0.5, any measured shortfall bars it: a win on a funnel metric
                  that brought in less money isn't progress.
   graceDays      days a test may run past its planned days (or maxDays, if longer) while late data comes
                  in, before it ends undecided
   lateDays       days more that a quick test waits for the numbers of its last days: only its days end it, so it needs
                  the numbers of all of them, and with little to lose there is no hurry */
export const GUARDRAIL = { min: 50, breach: 0.99, controlWithin: 0.9, worse: 0.99, profit: 0.5, graceDays: 2, lateDays: 14 };
/** An experiment in one of these states has ended. */
export const ENDED = ['concluded', 'undecided', 'stopped'];
/** How long a test takes, in words. */
export const daysText = d => `about ${plural(d.days, 'day')}${d.wait ? ` and a wait of ${d.wait}: people count ${plural(d.wait, 'day')} after they start` : ''}`;
const DAY = 86400000;
const NO_MONEY = 'No money from units in this test came in from the owner’s sources, so its effect on profit is unknown. Profit is the gold standard: a test without it can’t produce a winner.';
const cents = x => Math.round(x * 100) / 100;
/** A rate's name without its goal: paid/trial. */
const rateOf = m => (m.per ? `${m.name}/${m.per}` : m.name);
const small = x => Math.round(x * 10000) / 10000;
/** Two agents can think of the same version: the same text at the same price. */
const sameVersion = v => JSON.stringify([v.copy || v.description || v.name, v.price ?? null]).toLowerCase().replace(/\s+/g, ' ');

function rate(value, name) {
  need(typeof value === 'number' && value > 0 && value < 100, `${name} is a percentage between 0 and 100.`);
  return value / 100;
}

export class Experiments {
  constructor(h) { this.h = h; }

  get(id) {
    const e = this.h.store.get('experiment', id);
    need(e, `There is no experiment "${id}".`, 'not_found');
    return e;
  }

  /** The experiment with its counts from the owner's sources, as exp.data, and the metrics an active
      source has measured since it started, as exp.measured. Neither is stored. */
  load(id) {
    const exp = this.get(id);
    exp.data = this.data(exp);
    exp.measured = exp.startedAt ? this.h.data.measured(exp.startedAt) : new Set();
    return exp;
  }

  /** Counts per version from the owner's sources: { A: { exposures, counts: { trial: 120 } } }. */
  data(exp) {
    const out = Object.fromEntries(exp.variants.map(v => [v.id, { exposures: 0, counts: {} }]));
    for (const r of this.h.store.experimentCounts(exp.id)) {
      const d = out[r.variant];
      if (!d) continue;
      if (r.metric === 'exposures') d.exposures += r.total;
      else d.counts[r.metric] = (d.counts[r.metric] || 0) + r.total;
    }
    return out;
  }

  save(exp) {
    const { data: _data, measured: _measured, ...stored } = exp;
    this.h.store.put('experiment', exp.id, stored, this.h.now());
  }

  hasData(exp) {
    return this.h.store.hasObservations(exp.id);
  }

  /** The second go of a quick test, when it has come that far: { leads, at, first }, or null. */
  second(exp) { return exp.quick && exp.quick.go > 1 ? exp.quick : null; }

  /** The versions people see now: all of them, or in a second go what runs now and the one that did best. */
  shown(exp) {
    const q = this.second(exp);
    return q ? exp.variants.filter((v, i) => !i || v.id === q.leads) : exp.variants;
  }

  /** What a person's own version is worked out from. A second go deals them out again, so it isn't the same people. */
  splitKey(exp) { return this.second(exp) ? `${exp.id}:2` : exp.id; }

  /** The version a unit sees: sha256("<experiment>:<unit>"), first 4 bytes, times the number of versions. */
  split(exp, unit) {
    const x = hashFraction(`${this.splitKey(exp)}:${unit}`), shown = this.shown(exp);
    return shown[Math.floor(x * shown.length)].id;
  }

  /** When this go started, and how long it was paused since: { at, pausedMs }. Only a quick test has a second one. */
  since(exp) {
    const q = this.second(exp);
    return q ? { at: q.at, pausedMs: (exp.pausedMs || 0) - q.first.pausedMs } : { at: exp.startedAt, pausedMs: exp.pausedMs || 0 };
  }

  /** Which of its days a test is at: { n, of }, or null when it doesn't run. Days paused don't count. */
  day(exp) {
    if (!exp.startedAt || !['running', 'paused'].includes(exp.status)) return null;
    const { at, pausedMs } = this.since(exp), now = Date.parse(exp.pause ? exp.pause.at : this.h.now());
    return { n: Math.floor((now - Date.parse(at) - pausedMs) / DAY) + 1, of: exp.design.days + (exp.design.wait || 0) };
  }

  /** A quick test whose days are over. It ends as soon as the numbers of its last days are in. */
  over(exp) {
    const day = exp.quick && this.day(exp);
    return !!day && day.n > day.of;
  }

  /** Units counted toward the sample: exposures, or the objective's denominator. In a second go only the new ones, unless
      all is asked for. */
  units(exp, variant, { all = false } = {}) {
    const { per } = exp.objective.metric, of = d => (!d ? 0 : per ? (d.counts[per] || 0) : d.exposures), q = this.second(exp);
    return of(exp.data[variant]) - (q && !all ? of(q.first.data[variant]) : 0);
  }

  /** How many of those did what the test wants more, or less, of. */
  did(exp, variant, { all = false } = {}) {
    const { name } = exp.objective.metric, of = d => (d && d.counts[name]) || 0, q = this.second(exp);
    return of(exp.data[variant]) - (q && !all ? of(q.first.data[variant]) : 0);
  }

  /** The owner designs a test directly. An agent's design is its draft in the team's meeting on which
      test to run next (meeting.js): the team's pick becomes the team's test. */
  design(actor, spec = {}) {
    this.h.requireActor(actor);
    if (actor !== OWNER) return this.h.meeting.submit(actor, 'experiment', '', spec);
    const d = this.check(spec, { owner: true });
    return this.h.store.tx(() => this.view(OWNER, this.insert(d, OWNER).id));
  }

  /** A design, checked and worked out, without saving it: the sample each version needs and the days
      that takes. A draft for the team must be able to reach a decision; the owner may save an
      underpowered one and force its launch. few: with little to lose it may go ahead with fewer people than it needs to be
      sure. tasks: the real-world work the test needs, each serving an item in the PvE. belief: true when the test shows who
      is right about what others don't see (edge.js): the new versions follow from that, and the control doesn't. */
  check(spec = {}, { owner = false, few = false } = {}) {
    const pve = this.h.pve.get(clean(spec.pve, 40));
    const title = clean(spec.title, 200);
    need(title, 'Give the experiment a title.');
    const hypothesis = clean(spec.hypothesis, 1000);
    need(hypothesis, 'State the hypothesis: what you expect, and why.');

    const variants = list(spec.variants);
    need(variants.length >= 2 && variants.length <= 4, 'An experiment has 2 to 4 versions. The first is the control: what runs now.');
    const vs = variants.map((v, i) => {
      need(v && typeof v === 'object', 'Each version is an object with a name.');
      const name = clean(v.name, 120);
      need(name, `Version ${IDS[i]} needs a name.`);
      const out = { id: IDS[i], name, description: clean(v.description, 2000), copy: clean(v.copy, 4000) };
      if (v.price != null) { need(typeof v.price === 'number' && v.price >= 0, 'A price is a number.'); out.price = v.price; out.currency = clean(v.currency, 8) || this.h.policy().currency; }
      if (v.elements && typeof v.elements === 'object') out.elements = v.elements;
      if (v.ui != null) out.ui = parseUse(v.ui);
      return out;
    });

    /* With little to lose nobody looks at it again before it goes live, so it can't be something the rules forbid. */
    if (few) {
      const { blocks } = checkLaunch(this.launchRequest({ variants: vs }, {}), { policy: this.h.policy(), kits: this.h.pve.uiKits(pve.id) });
      need(!blocks.length, `It could never go live like this. ${blocks.map(b => b.message).join(' ')}`);
    }

    const objective = this.resolveObjective(pve, spec.objective);
    const guardrails = this.h.pve.bindingFor(pve.id)
      .filter(b => isRate(b.item.metric))
      .map(b => ({ ref: b.ref, text: b.item.text, metric: b.item.metric }));
    for (const g of list(spec.guardrails)) {
      const metric = parseMetric(g, 'requirements');
      need(isRate(metric), `Guardrail "${g}" must be a rate, written with "/" or "%".`);
      guardrails.push({ ref: null, text: 'Added by the experiment', metric, added: true });
    }

    const baseline = rate(spec.baseline, 'baseline');
    const direction = objective.metric.goal === 'decrease' ? -1 : 1;
    let mde;
    if (spec.mde != null) mde = rate(spec.mde, 'mde (the smallest change worth detecting, in points)');
    else if (spec.mdeRelative != null) mde = baseline * rate(spec.mdeRelative, 'mdeRelative');
    else need(false, 'Give mde: the smallest change worth detecting, in percentage points (or mdeRelative, in percent of the baseline).');
    const target = baseline + direction * mde;
    need(target > 0 && target < 1, 'The baseline plus the change must stay between 0% and 100%.');
    const alpha = spec.alpha != null ? rate(spec.alpha, 'alpha') : 0.05;
    const power = spec.power != null ? rate(spec.power, 'power') : 0.8;
    const dailyTraffic = Number(spec.dailyTraffic);
    need(Number.isFinite(dailyTraffic) && dailyTraffic > 0, 'Give dailyTraffic: how many units reach this test each day, counted the way the objective counts them.');
    const maxDays = spec.maxDays != null ? Number(spec.maxDays) : 28;
    need(Number.isInteger(maxDays) && maxDays >= 1 && maxDays <= 365, 'maxDays is a whole number of days, up to 365.');
    const wait = spec.wait != null ? Number(spec.wait) : 0;
    need(Number.isInteger(wait) && wait >= 0 && wait <= 90, 'wait is a whole number of days, up to 90: how long it takes before it is clear what someone does, like the length of a free trial.');
    const comparisons = vs.length - 1;
    const alphaPer = alpha / comparisons;
    const perVariant = sampleSize(baseline, target, { alpha: alphaPer, power });
    const days = Math.ceil((perVariant * vs.length) / dailyTraffic);
    const design = { baseline, mde, target, alpha, alphaPerComparison: alphaPer, power, dailyTraffic, maxDays, perVariant, days, ...(wait ? { wait } : {}) };
    let status = 'draft', advice = null;
    if (days > maxDays) {
      status = 'underpowered';
      const available = Math.floor((dailyTraffic * maxDays) / vs.length);
      const smallest = minDetectable(baseline, available, { alpha: alphaPer, power, direction });
      advice = `Too little traffic. Detecting ${points(direction * mde)} needs ${plural(perVariant, 'unit')} per version: ${days} days at ${dailyTraffic} a day. `
        + (smallest ? `In ${maxDays} days you could detect ${points(direction * smallest)} or more. ` : `In ${maxDays} days no realistic change could be detected. `)
        + 'Test a bolder change, use fewer versions, or test higher in the funnel where more people pass.';
    }

    need(owner || few || status === 'draft', `This test can’t reach a decision in time. ${advice}`);

    let analysis = null, explanation = null;
    if (spec.analysis) {
      const a = this.h.understand.get(clean(spec.analysis, 40));
      analysis = a.id;
      if (spec.explanation) {
        need(a.explanations.some(e => e.id === spec.explanation), `${a.id} has no explanation ${spec.explanation}.`);
        explanation = spec.explanation;
      }
    }
    const tasks = list(spec.tasks).slice(0, 6).map(t => this.h.tasks.check(pve.id, t)), sees = spec.belief === true ? this.h.edge.now() : null;
    need(spec.belief !== true || sees, 'Nobody said yet what others don’t see about this problem, so no test can show who is right. Leave belief out.');
    return {
      title, hypothesis, pve: pve.id, pveVersion: pve.version, analysis, explanation,
      variants: vs, objective, guardrails, design, advice, status, ...(tasks.length ? { tasks } : {}),
      ...(sees ? { sees: { most: sees.most, instead: sees.instead, versions: vs.slice(1).map(v => v.id) } } : {}),
    };
  }

  /** Saves a checked design as an experiment, with its tasks. */
  insert(d, by) {
    const { tasks, ...rest } = d;
    const id = `exp-${this.h.store.next('experiment')}`;
    const exp = { id, ...rest, createdBy: by, createdAt: this.h.now(), revision: 1 };
    this.h.store.insert('experiment', id, exp, exp.createdAt);
    this.h.log(by, 'experiment.designed', id, { title: exp.title, status: exp.status, perVariant: exp.design.perVariant, days: exp.design.days });
    for (const t of tasks || []) this.h.tasks.insert(by, { ...t, experiment: id });
    return exp;
  }

  /** The team's meeting picked this design: it becomes the team's test. why: what makes its stakes high, and then the owner
      decides on the launch, whatever the team's level is. */
  adopt(d, why = null) {
    const exp = this.insert({ ...d, ...(why ? { why } : {}) }, TEAM);
    return { kind: 'experiment', id: exp.id, note: `${exp.id}, "${exp.title}": ${exp.design.perVariant} per version, ${daysText(exp.design)}.` };
  }

  /* ---- with little to lose ---- */

  /** What is at stake in a test, by what the harness knows itself. It shows within the wait and a day, and it needn't be sure,
      so the days a full test would take say nothing. What the rules leave to the owner is never small. */
  stakes(d) {
    if (!d) return {};
    const wait = d.design.wait || 0, run = Math.min(d.design.days, d.design.maxDays) + wait, rules = checkLaunch(this.launchRequest(d, {}), { policy: this.h.policy(), kits: [] });
    return { days: wait < SOON ? Math.min(SOON, run) : wait + 1, run, ...(rules.approvals.length ? { why: [...new Set(rules.approvals.map(a => a.message))] } : {}) };
  }

  /** The meeting's small drafts go to real people in one test: the new versions of each, in turn, next to what runs now, as
      many as fit in what the owner can miss. safe: these drafts; aside: the ones that are held back. Drafts that want
      something else to change than the others wait. */
  sideBySide(round, safe, aside = []) {
    const groups = new Map(), order = [...safe].sort((a, b) => a.draft.stakes.money - b.draft.stakes.money || a.draft.stakes.hours - b.draft.stakes.hours || a.id.localeCompare(b.id));
    for (const c of order) { const key = `${c.draft.pve} ${c.draft.objective.ref}`; groups.set(key, [...(groups.get(key) || []), c]); }
    const cards = [...groups.values()].sort((a, b) => b.length - a.length)[0], left = (this.h.tries.room() || { left: 0 }).left;
    const now = cards[0].draft.variants[0], picked = [], used = new Set(), had = new Set([sameVersion(now)]);
    let money = 0;
    for (let i = 1; i < IDS.length; i++) {
      for (const c of cards) {
        const v = c.draft.variants[i];
        if (!v || picked.length >= AT_ONCE - 1 || had.has(sameVersion(v)) || (!used.has(c) && used.size && money + c.draft.stakes.money > left + 1e-9)) continue;
        if (!used.has(c)) money += c.draft.stakes.money;
        used.add(c);
        had.add(sameVersion(v));
        picked.push({ v, c });
      }
    }
    need(picked.length, 'Every new version is the same as what runs now, so there is nothing to try.');
    const from = cards.filter(c => used.has(c)).map(c => c.draft), one = from.length === 1, first = from[0], unique = (xs, key) => [...new Map(xs.map(x => [key(x), x])).values()];
    const wait = Math.max(...from.map(d => d.design.wait || 0)), dailyTraffic = Math.max(...from.map(d => d.design.dailyTraffic));
    const variants = [{ ...now, id: IDS[0] }, ...picked.map(({ v }, i) => ({ ...v, id: IDS[i + 1] }))], names = picked.map(({ v }) => v.name), named = `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
    const why = from.find(d => d.analysis), about = from.find(d => d.sees), tasks = unique(from.flatMap(d => d.tasks || []), t => t.title.toLowerCase()).slice(0, 6), rest = c => ({ text: c.text, ...(c.dangers ? { dangers: c.dangers } : {}) });
    const exp = this.insert({
      title: one ? first.title : clean(names.length > 1 ? named : names[0], 200), hypothesis: one ? first.hypothesis : clean([...new Set(from.map(d => sentence(d.hypothesis)))].join(' '), 1000),
      pve: first.pve, pveVersion: first.pveVersion, analysis: why ? why.analysis : null, explanation: why ? why.explanation : null,
      variants, objective: first.objective, guardrails: unique(from.flatMap(d => d.guardrails), g => formatMetric(g.metric)),
      design: this.quickDesign({ ...first.design, wait, dailyTraffic }, variants.length), advice: null, status: 'draft', ...(tasks.length ? { tasks } : {}),
      ...(about ? { sees: { ...about.sees, versions: picked.map(({ c }, i) => (sameBelief(c.draft.sees, about.sees) ? IDS[i + 1] : '')).filter(Boolean) } } : {}),
      stakes: { ...from.map(d => d.stakes).reduce(careful), money: cents(money) },
      quick: { round: round.id, go: 1, money: cents(money), from: Object.fromEntries(picked.map(({ c }, i) => [IDS[i + 1], c.id])), held: aside.map(rest), left: safe.filter(c => !used.has(c)).map(rest) },
    }, TEAM);
    return { kind: 'experiment', id: exp.id, note: `${exp.id}: ${plural(picked.length, 'new version')} next to what runs now, for at most ${plural(exp.design.maxDays + wait, 'day')}.` };
  }

  /** The size of one go: what a full test needs, or as many people as come by in the days there are. */
  quickDesign(design, versions) {
    const { wait, ...d } = design, run = Math.max(1, SOON - (wait || 0)), alphaPerComparison = d.alpha / (versions - 1);
    const perVariant = Math.max(1, Math.min(sampleSize(d.baseline, d.target, { alpha: alphaPerComparison, power: d.power }), Math.floor((d.dailyTraffic * run) / versions)));
    return { ...d, alphaPerComparison, maxDays: run, perVariant, days: Math.max(1, Math.min(run, Math.ceil((perVariant * versions) / d.dailyTraffic))), ...(wait ? { wait } : {}) };
  }

  /** Clearly better than what runs now, by the rule in tries.js; for something that should go down, so many fewer. */
  leads(exp, id) {
    const a = { shown: this.units(exp, exp.variants[0].id), did: this.did(exp, exp.variants[0].id) }, x = { shown: this.units(exp, id), did: this.did(exp, id) };
    if (!(a.shown > 0 && x.shown > 0)) return false;
    if (exp.objective.metric.goal !== 'decrease') return clearly(x, a, false);
    const same = (a.did / a.shown) * x.shown; /* as many as there would have been in what runs now */
    return x.did < same && ((same - x.did >= FEW && x.did * CLEAR <= same) || twoProportion(a.did, a.shown, x.did, x.shown).p < 0.05);
  }

  /** The quick tests: all, or only the ones that ended after they had begun. */
  quick({ ended = false } = {}) {
    return this.h.store.all('experiment').filter(e => e.quick && (!ended || (e.startedAt && ENDED.includes(e.status))));
  }

  /** What quick tests cost so far, what the people in them paid back of that, and what they can still cost: it counts in
      what the owner can miss (tries.js). */
  quickSpend() {
    return this.quick().map(e => {
      const until = (e.result && e.result.decidedAt) || (e.stop && e.stop.at) || (e.pause && e.pause.at) || this.h.now(), daily = (e.startedAt && e.launch && e.launch.dailySpend) || 0;
      const cost = daily ? cents(daily * Math.max(1, Math.ceil((Date.parse(until) - Date.parse(e.startedAt) - (e.pausedMs || 0)) / DAY - 1e-6))) : 0;
      const got = cost ? this.h.store.experimentMoney(e.id).reduce((sum, r) => sum + r.total, 0) : 0;
      return { cost, in: Math.min(cost, Math.max(0, got)), open: ENDED.includes(e.status) ? 0 : Math.max(0, cents(e.quick.money - cost)) };
    });
  }

  /** It is over, and real people decided, or it stopped before they could: the meeting it came from goes on (meeting.js). */
  happened(exp, goes, why) {
    if (exp.quick) this.h.meeting.happened(exp.quick.round, { goes, why, learn: this.hasData(exp) });
  }

  /** What the team's meeting on its next test decides. stakes: what can be lost says how. */
  forMeeting(stakes = false) {
    const going = this.h.store.all('experiment').filter(e => !ENDED.includes(e.status)).map(e => `${e.id} "${e.title}" (${e.status})`);
    const analyses = this.h.store.all('analysis');
    const a = analyses[analyses.length - 1];
    const made = this.h.made.inUse().filter(m => !m.apart).map(m => `${m.id} “${m.title}” (${m.name})`), learnt = this.h.made.apart().map(m => `${subjectName(m.apart.of)} (${m.id})`);
    /* A test for a small group can only have as many people as there are in it. */
    const beach = this.h.made.aimed(), size = beach && progressOf(beach, this.h.now()).group.size, tried = this.h.tries.lessons({ step: 'test', last: 3 });
    return {
      question: 'Which test does the team run next?',
      context: `${a ? `The latest analysis, ${a.id}: ${a.conclusion} ` : ''}${tried.length ? `What was tried before, newest first: ${tried.join(' ')} ` : ''}${this.h.edge.forTest() ? `${this.h.edge.forTest()} ` : ''}${stakes ? `When little can be lost with a test, it doesn’t have to be sure: the new versions of several of you run side by side for ${SOON} days at most, and the one that does clearly better goes once more. A big change shows with few people, and a small one doesn’t. ` : ''}${made.length ? `What the team made and works from: ${made.join(', ')}. ` : ''}${learnt.length ? `Taken apart, to learn from: ${learnt.join(', ')}. ` : ''}${beach ? `The team captures one small group first (${beach.id}). ${aimText(beach, this.h.policy().currency, this.h.now())} The test is for these people. ${this.h.made.fitting(beach)}${size ? ` There are only about ${size.toLocaleString('en-US')} of them, and two versions share them: look for a change that is so big that this many people can show it. Say so when the test needs more people than there are.` : ''} ` : ''}${going.length ? `Not ended yet: ${going.join(', ')}.` : 'No test is running.'}`,
    };
  }

  /** What the team's meeting on rewriting a test decides. */
  forRewrite(id) {
    const exp = this.get(id);
    return {
      question: `How should ${exp.id}, "${exp.title}", be rewritten?`,
      context: exp.blocked ? `Its launch was blocked: ${exp.blocked.reasons.join(' ')}`
        : exp.rejected && exp.rejected.note ? `The owner said no to its launch: ${exp.rejected.note}` : `Revision ${exp.revision || 1}. ${exp.hypothesis}`,
    };
  }

  /** New versions for a draft: names, descriptions, copy, prices. Their number stays the same, and what a
      version leaves out it keeps. */
  revisedVersions(exp, variants) {
    const vs = list(variants);
    need(vs.length === exp.variants.length, `Give all ${exp.variants.length} versions, in order. To change how many there are, design a new experiment.`);
    return vs.map((v, i) => {
      const old = exp.variants[i];
      need(v && typeof v === 'object', 'Each version is an object.');
      const out = { id: old.id, name: clean(v.name, 120) || old.name, description: v.description !== undefined ? clean(v.description, 2000) : old.description, copy: v.copy !== undefined ? clean(v.copy, 4000) : old.copy };
      const price = v.price !== undefined ? v.price : old.price;
      if (price != null) { need(typeof price === 'number' && price >= 0, 'A price is a number.'); out.price = price; out.currency = clean(v.currency, 8) || old.currency || this.h.policy().currency; }
      const elements = v.elements !== undefined ? v.elements : old.elements;
      if (elements && typeof elements === 'object') out.elements = elements;
      const ui = v.ui !== undefined ? v.ui : old.ui;
      if (ui != null) out.ui = parseUse(ui);
      return out;
    });
  }

  /** A rewrite, checked: { variants, hypothesis }. */
  checkRevision(id, { variants, hypothesis } = {}) {
    const exp = this.get(id);
    need(['draft', 'underpowered'].includes(exp.status), `Only a test that hasn't launched can be rewritten; ${id} is ${exp.status}.`, 'conflict');
    need(variants !== undefined || hypothesis !== undefined, 'A rewrite gives new versions, a new hypothesis, or both.');
    const out = { variants: variants !== undefined ? this.revisedVersions(exp, variants) : exp.variants, hypothesis: hypothesis !== undefined ? clean(hypothesis, 1000) : exp.hypothesis };
    need(out.hypothesis, 'The hypothesis can’t be empty.');
    return out;
  }

  /** Applies a rewrite. A forecast sealed on the earlier versions can't be scored any more: it is cancelled. */
  applyRevision(id, d, by = TEAM) {
    const exp = this.get(id);
    need(['draft', 'underpowered'].includes(exp.status), `Only a test that hasn't launched can be rewritten; ${id} is ${exp.status}.`, 'conflict');
    exp.variants = d.variants;
    exp.hypothesis = d.hypothesis;
    exp.revision = (exp.revision || 1) + 1;
    exp.revisedAt = this.h.now();
    delete exp.blocked;
    delete exp.rejected;
    this.save(exp);
    this.h.log(by, 'experiment.revised', id, { revision: exp.revision });
    for (const r of this.h.meeting.linked(id)) {
      this.h.meeting.void(SYSTEM, r.id, `${id} was rewritten, so the forecast on its earlier versions can’t be scored.`, { replaced: true });
    }
    return { kind: 'experiment', id, note: `${id} is at revision ${exp.revision}.` };
  }

  /** Changes the versions of a draft. The owner does it directly; an agent drafts the rewrite in the
      team's meeting on it. */
  revise(actor, id, input = {}) {
    this.h.requireActor(actor);
    if (actor !== OWNER) return this.h.meeting.submit(actor, 'revision', id, input);
    return this.h.store.tx(() => {
      this.applyRevision(id, this.checkRevision(id, input), OWNER);
      return this.view(actor, id);
    });
  }

  resolveObjective(pve, ref) {
    ref = clean(ref, 80);
    need(ref, 'Name the objective: a preference with a metric, like "P1" or "business:P2".');
    const full = REF.test(ref) ? ref : `${pve.id}:${ref}`;
    const found = this.h.pve.resolve(full);
    need(found, `${full} doesn't exist.`, 'not_found');
    const inChain = [pve.id, ...this.h.pve.ancestors(pve.id).map(d => d.id)].includes(found.doc.id);
    need(inChain, `${full} isn't in ${pve.id} or a PvE above it.`);
    need(found.section === 'preferences', `${full} is a ${found.section.slice(0, -1)}. The objective is a preference: requirements are limits, preferences are what to improve.`);
    need(found.item.metric, `${full} has no metric yet, so nobody can tell whether it improved. Propose one first, like "paid: increase".`);
    return { ref: full, text: found.item.text, metric: found.item.metric };
  }

  /** Checks the rules, then launches, or asks the owner. Re-launching resumes a paused experiment. */
  launch(actor, id, details = {}) {
    this.h.requireActor(actor);
    return this.h.store.tx(() => {
      const exp = this.get(id);
      const force = details.force === true;
      if (exp.status === 'underpowered') {
        need(actor === OWNER && force, 'This experiment is underpowered: it can’t reach a decision in time. Redesign it, or the owner can launch it anyway with force.', 'conflict');
      } else {
        need(['draft', 'paused', 'awaiting_approval'].includes(exp.status), `This experiment is ${exp.status}.`, 'conflict');
      }
      if (exp.status === 'awaiting_approval') {
        need(actor === OWNER, 'This launch is already waiting for the owner.', 'conflict');
      }
      const dailySpend = details.dailySpend != null ? Number(details.dailySpend) : 0;
      need(Number.isFinite(dailySpend) && dailySpend >= 0, 'dailySpend is a number of euros a day, 0 or more.');
      const request = this.launchRequest(exp, details);
      const rules = checkLaunch(request, { stopped: this.h.stopped(), policy: this.h.policy(), kits: this.h.pve.uiKits(exp.pve) });
      /* What is at stake decides who says yes, when the plan says what the owner can miss: with little to lose nobody has to,
         and otherwise always the owner, whatever the team's level is. */
      const gate = this.h.autonomy.gateLaunch(actor, { dailySpend, ruleApprovals: rules.approvals, small: !!(exp.quick || exp.why) });
      if (actor !== OWNER && exp.why) gate.reasons.unshift(...reasonsOf(exp.stakes, exp.why, this.h.policy().currency));
      if (actor !== OWNER && exp.quick) gate.reasons.push(...this.dearer(exp, dailySpend), ...this.unready(exp));
      const rewriting = this.h.meeting.openOn('revision', id);
      const blocks = [...new Set([
        ...(rewriting ? [`The team is rewriting ${id} in ${rewriting.id}: launch it once that meeting has decided.`] : []),
        ...rules.blocks.map(b => b.message), ...gate.blocks, ...this.dataBlocks(exp)])];
      if (blocks.length) {
        this.h.log(actor, 'experiment.blocked', id, { blocks });
        if (!rewriting) this.save({ ...exp, blocked: { at: this.h.now(), reasons: blocks, rules: rules.blocks.map(b => b.code) } });
        return { launched: false, blocked: blocks, rules: rules.blocks.map(b => b.code) };
      }
      /* An agent launches for the team: the test is the team's, and so is the launch. */
      const launch = { by: actor === OWNER ? OWNER : TEAM, dailySpend, details: request, at: this.h.now() };
      /* A test that needs more people than there are in the group the team captures first, is mostly about others. */
      const wide = actor === OWNER ? '' : this.wider(exp);
      if (wide) gate.reasons.push(wide);
      if (gate.reasons.length) {
        const approval = this.h.approvals.request(actor === OWNER ? OWNER : TEAM, {
          type: 'launch', subject: id, reasons: gate.reasons, summary: `Launch "${exp.title}"`, payload: launch,
        });
        exp.status = 'awaiting_approval';
        exp.approval = approval.id;
        this.h.store.put('experiment', id, exp, this.h.now());
        return { launched: false, waiting: approval.id, reasons: gate.reasons };
      }
      this.start(exp, launch);
      return { launched: true, experiment: this.view(actor, id) };
    });
  }

  /** A quick test that would cost more than the meeting thought isn't small any more. It can go twice. */
  dearer(exp, dailySpend) {
    const most = cents(dailySpend * exp.design.maxDays * (this.second(exp) ? 1 : 2)), cur = this.h.policy().currency;
    return most > exp.quick.money + 1e-9 ? [`It can cost ${cash(most, cur)} in all, and the team’s meeting counted on ${cash(exp.quick.money, cur)} at most.`] : [];
  }

  /** Nobody has to judge a quick test before it starts, but people can only see what is there. While work for it is open the
      owner says when it is ready, and the days count from then. */
  unready(exp) {
    const open = exp.startedAt ? [] : this.h.tasks.list({ status: 'open' }).filter(t => t.experiment === exp.id);
    return open.length ? [`Little can be lost with it, so nobody has to judge it first. Before people can see it, ${open.length === 1 ? 'one thing has' : `${open.length} things have`} to be done: say yes once it is ready.`] : [];
  }

  /** The beachhead of a test that needs more people than there are in it: { name, size, takes }, or null. */
  beyond({ design, variants }) {
    const beach = this.h.made.aimed() && this.h.made.beachNow(), size = beach && beach.group.size, takes = design.perVariant * variants.length;
    return size && takes > size ? { name: beach.group.name, size, takes } : null;
  }

  /** What to know about such a test, for the owner. '' when there are enough of them. */
  wider(exp) {
    const x = this.beyond(exp);
    return x ? `This test needs about ${x.takes.toLocaleString('en-US')} people, and there are about ${x.size.toLocaleString('en-US')} in “${x.name}”, the group you capture first. So most of them would be other people, and it says little about that group.` : '';
  }

  /** A test that could never see a real result, or never produce a winner, isn't launched. */
  dataBlocks(exp) {
    const active = this.h.store.all('source').filter(s => s.status === 'active');
    const provided = new Set(active.flatMap(s => s.provides));
    const m = exp.objective.metric;
    const objective = [m.name, m.per || 'exposures'].filter(x => !provided.has(x));
    const guards = this.metricsNeeded(exp).filter(x => !provided.has(x) && !objective.includes(x));
    const blocks = [];
    if (objective.length) {
      blocks.push(`No data source provides ${objective.join(' and ')}, so this test could never see a real result. The owner connects one: harness source add <id> --kind analytics --provides ${objective.join(',')}`);
    }
    if (guards.length) {
      blocks.push(`No data source provides ${guards.join(', ')}, so a guardrail could never be checked and the test could never produce a winner. The owner connects one that does, or the test is designed without that guardrail.`);
    }
    if (this.h.policy().requireProfit && !active.some(s => s.kind === 'payments')) {
      blocks.push('No payments source is connected, so profit can’t be measured and no test can produce a winner. Profit is the gold standard: the owner connects one (harness source add <id> --kind payments), or turns this off with: harness policy set requireProfit false');
    }
    return blocks;
  }

  launchRequest(exp, details) {
    return {
      variants: exp.variants.map(v => ({ id: v.id, copy: v.copy, price: v.price, currency: v.currency, elements: v.elements, ui: v.ui })),
      tracking: details.tracking || {}, audience: details.audience || {}, ai: details.ai || {},
      cancellation: details.cancellation, fees: details.fees,
    };
  }

  start(exp, launch) {
    if (exp.pause) {
      exp.pausedMs = (exp.pausedMs || 0) + (Date.parse(this.h.now()) - Date.parse(exp.pause.at));
      exp.pauses = [...(exp.pauses || []), { ...exp.pause, until: this.h.now() }];
      delete exp.pause;
    }
    exp.status = 'running';
    exp.launch = launch;
    exp.startedAt = exp.startedAt || this.h.now();
    delete exp.approval;
    this.save(exp);
    this.h.log(launch.by, 'experiment.launched', exp.id, { dailySpend: launch.dailySpend });
  }

  /** Approved by the owner: check that nothing blocks it now, then start. */
  approveLaunch(approval) {
    const exp = this.get(approval.subject);
    need(exp.status === 'awaiting_approval', `${exp.id} is ${exp.status}.`, 'conflict');
    const rules = checkLaunch(approval.payload.details, { stopped: this.h.stopped(), policy: this.h.policy(), kits: this.h.pve.uiKits(exp.pve) });
    const spend = this.h.autonomy.gateSpend(OWNER, approval.payload.dailySpend || 0);
    const blocks = [...rules.blocks.map(b => b.message), ...spend.blocks, ...this.dataBlocks(exp)];
    need(!blocks.length, `It can’t launch now: ${blocks.join(' ')}`, 'blocked');
    this.start(exp, { ...approval.payload, approvedBy: OWNER });
    return { launched: exp.id };
  }

  rejectLaunch(approval, note) {
    const exp = this.get(approval.subject);
    exp.status = exp.startedAt ? 'paused' : 'draft';
    exp.rejected = { at: this.h.now(), note };
    delete exp.approval;
    this.save(exp);
    return { experiment: exp.id, status: exp.status };
  }

  /** The version a unit sees, for the owner's site or app. */
  assign(id, unit) {
    const exp = this.get(id);
    need(exp.status === 'running', `${id} isn't running.`, 'conflict');
    need(clean(String(unit ?? ''), 200), 'Give the unit: the id of the person or visitor.');
    return this.split(exp, clean(String(unit), 200));
  }

  reached(exp) {
    return this.shown(exp).every(v => this.units(exp, v.id) >= exp.design.perVariant);
  }

  /** After each import, for every running experiment: safety checks, then the decision once every
      version has its planned sample and the sources it depends on are up to date. */
  update(id) {
    const exp = this.load(id);
    if (exp.status !== 'running') return { experiment: id, status: exp.status };
    const stopped = this.watch(exp);
    if (stopped) return { experiment: id, status: 'stopped', reason: stopped };
    const progress = this.progress(exp), reached = this.reached(exp), stale = this.behind(exp);
    if (stale.length) {
      return { experiment: id, status: 'running', progress, waitingFor: stale,
        note: `${reached ? 'The planned sample is reached' : 'Its days are over'}. The decision waits for up-to-date data from ${stale.join(', ')}.` };
    }
    return reached ? this.ending(id, this.conclude(id)) : { experiment: id, status: 'running', progress };
  }

  /** What became of a test, for whoever brought the numbers in. */
  ending(id, result) {
    if (result.again) return { experiment: id, status: 'running', again: result.again, progress: this.progress(this.load(id)), note: result.summary };
    return { experiment: id, status: result.undecided ? 'undecided' : 'concluded', result };
  }

  /** Updates every running experiment, and any other the import touched. done: those that were just looked at. */
  updateAll(touched = [], done = []) {
    const ids = new Set([...touched, ...this.h.store.all('experiment').filter(e => e.status === 'running' && !done.includes(e.id)).map(e => e.id)]);
    return [...ids].map(id => this.update(id));
  }

  /** The metrics a decision depends on: the objective's and every guardrail's. */
  metricsNeeded(exp) {
    const m = exp.objective.metric;
    return [...new Set([m, ...exp.guardrails.map(g => g.metric)].flatMap(x => [x.name, x.per || 'exposures']))];
  }

  /** Active sources the decision depends on that haven't imported in the last FRESH_DAYS days. A
      decision on old refund data would let a version through on refunds nobody has seen yet. */
  stale(exp) {
    const active = this.h.data.sources().filter(s => s.status === 'active');
    const out = new Set();
    const check = group => { if (group.length && !group.some(s => s.fresh)) group.forEach(s => out.add(s.id)); };
    for (const name of this.metricsNeeded(exp)) check(active.filter(s => s.provides.includes(name)));
    check(active.filter(s => s.kind === 'payments'));
    return [...out];
  }

  /** The sources a decision waits for, once it is time for one: enough people came by, or a quick test’s days are over. */
  behind(exp) {
    return this.reached(exp) || this.over(exp) ? this.stale(exp) : [];
  }

  /** Whether people were counted up to some moment: the numbers of the days before it are in. */
  upTo(exp, moment) {
    const per = exp.objective.metric.per || 'exposures';
    return this.h.data.sources().some(s => s.status === 'active' && s.provides.includes(per) && s.dataTo && Date.parse(s.dataTo) >= moment);
  }

  /** A test that runs past its days, its wait and the grace period ends undecided: its data never came
      in. Days paused don't count. A quick test only had so many days to begin with, so it is decided with whoever came by, as
      soon as the numbers of its last day are in, or after the grace days those of up to three days before its end.
      Returns what ended, or goes once more: [{ experiment, status, result }]. */
  expire() {
    const now = Date.parse(this.h.now());
    const out = [];
    for (const e of this.h.store.all('experiment').filter(x => x.status === 'running')) {
      const days = Math.max(e.design.days, e.design.maxDays) + (e.design.wait || 0) + GUARDRAIL.graceDays;
      const since = this.since(e);
      const over = Date.parse(since.at) + since.pausedMs + days * DAY, end = over - GUARDRAIL.graceDays * DAY;
      if (now < (e.quick ? end : over)) continue;
      const exp = this.load(e.id), enough = exp.quick ? this.shown(exp).every(v => this.units(exp, v.id) > 0) : this.reached(exp);
      const late = exp.quick && now < over + GUARDRAIL.lateDays * DAY; /* there is still time for what is missing */
      if (enough && !this.stale(exp).length && (!late || this.upTo(exp, end - (now < over ? 1 : 3) * DAY))) {
        out.push(this.ending(exp.id, this.conclude(exp.id, { over: !!exp.quick })));
        continue;
      }
      if (late) continue;
      const reason = enough
        ? `Up-to-date data from ${this.stale(exp).join(', ')} didn’t come in within ${days} days.`
        : `The planned sample wasn’t reached within ${days} days (${this.progress(exp).map(p => `${p.version}: ${p.units} of ${p.planned}`).join(', ')}).`;
      out.push({ experiment: exp.id, status: 'undecided', result: this.undecided(exp, reason) });
    }
    return out;
  }

  /** Ends a test without a decision. Nobody wins, and its forecasts are not scored. */
  undecided(exp, reason, extra = {}) {
    exp.status = 'undecided';
    const summary = `Undecided. ${reason} No version wins, and the forecasts on this test are not scored.`;
    exp.result = { decidedAt: this.h.now(), winner: null, undecided: true, reason, summary, ...extra };
    this.save(exp);
    this.h.log(SYSTEM, 'experiment.undecided', exp.id, { reason });
    this.h.understand.addFinding(SYSTEM, { kind: 'result', summary: `${exp.title}: ${summary}`, refs: [exp.objective.ref], experiment: exp.id, data: { winner: null, undecided: true } });
    this.voidRounds(exp, `The test ended undecided, so its forecasts are not scored. ${reason}`);
    this.happened(exp, false, summary);
    return exp.result;
  }

  progress(exp) {
    return this.shown(exp).map(v => ({
      version: v.id, units: this.units(exp, v.id), planned: exp.design.perVariant,
      done: Math.min(100, Math.round((this.units(exp, v.id) / exp.design.perVariant) * 100)),
    }));
  }

  /** A guardrail's rate for one version. Measured when an active source provides both of its metrics
      and has imported since the test started: then a missing count is 0. */
  guardRate(exp, variant, g) {
    const d = exp.data[variant];
    const measured = exp.measured.has(g.metric.name) && exp.measured.has(g.metric.per || 'exposures');
    const n = g.metric.per ? (d.counts[g.metric.per] || 0) : d.exposures;
    const x = d.counts[g.metric.name] || 0;
    return { measured, n, x, value: measured && n && x <= n ? x / n : null };
  }

  /** Is this rate beyond the limit, with 99% confidence? */
  confidentBreach(metric, r) {
    if (!r.measured || r.n < GUARDRAIL.min || r.x > r.n) return false;
    const [lo, hi] = wilson(r.x, r.n, GUARDRAIL.breach);
    const op = metric.op;
    return op === '<=' || op === '<' ? lo > metric.value : op === '>=' || op === '>' ? hi < metric.value : lo > metric.value || hi < metric.value;
  }

  /** Is this rate within the limit, with the given one-sided confidence? */
  confidentlyWithin(metric, r, level) {
    if (!r.measured || r.n < GUARDRAIL.min || r.x > r.n) return false;
    const [lo, hi] = wilson(r.x, r.n, 2 * level - 1);
    const op = metric.op;
    return op === '<=' || op === '<' ? hi <= metric.value : op === '>=' || op === '>' ? lo >= metric.value : false;
  }

  /** Is the version's rate worse than the control's? One-sided test at the given level. */
  worseThan(metric, r, c, alpha = 0.05) {
    if (!(r.n > 0 && c.n > 0) || r.x > r.n || c.x > c.n) return false;
    const t = twoProportion(c.x, c.n, r.x, r.n);
    const op = metric.op;
    const worse = op === '<=' || op === '<' ? t.diff > 0 : op === '>=' || op === '>' ? t.diff < 0 : true;
    return worse && t.p / 2 < alpha;
  }

  /** A safety stop. A version is stopped when it breaks a guardrail with 99% confidence and the test
      caused it: the control meets the limit (90%, one-sided), or the version is worse than the control
      (99%, one-sided). While the control has too little data, the check waits. When the control breaks
      the limit with 99% confidence, the product already has the problem: that is reported once, as an
      observation. */
  watch(exp) {
    const control = exp.variants[0];
    for (const g of exp.guardrails) {
      const c = this.guardRate(exp, control.id, g);
      if (this.confidentBreach(g.metric, c)) this.reportGap(exp, g, c, g.ref || 'an added guardrail');
      for (const v of this.shown(exp).slice(1)) {
        const r = this.guardRate(exp, v.id, g);
        if (!this.confidentBreach(g.metric, r)) continue;
        if (c.n < GUARDRAIL.min) continue;
        if (!this.confidentlyWithin(g.metric, c, GUARDRAIL.controlWithin) && !this.worseThan(g.metric, r, c, 1 - GUARDRAIL.worse)) continue;
        const label = g.ref || 'an added guardrail';
        const [lo, hi] = wilson(r.x, r.n, GUARDRAIL.breach);
        const reason = `Version ${v.id} breaks ${label} (${formatMetric(g.metric)}): ${percent(r.x / r.n)} measured, 99% interval ${percent(lo)} to ${percent(hi)}, against ${percent(c.value)} for the control.`;
        exp.status = 'stopped';
        exp.stop = { at: this.h.now(), by: SYSTEM, variant: v.id, guardrail: g.ref, reason };
        this.save(exp);
        this.h.log(SYSTEM, 'experiment.stopped', exp.id, { reason });
        this.h.understand.addFinding(SYSTEM, { kind: 'guardrail', summary: `${exp.title}: ${reason}`, refs: g.ref ? [g.ref] : [], experiment: exp.id });
        this.voidRounds(exp, 'The experiment was stopped by a guardrail, so its forecasts are not scored.');
        this.happened(exp, false, reason);
        return reason;
      }
    }
    return null;
  }

  /** The control itself breaks a limit: a gap in the product. Reported once per experiment and limit. */
  reportGap(exp, g, c, label) {
    const key = formatMetric(g.metric);
    exp.knownGaps = exp.knownGaps || [];
    if (exp.knownGaps.includes(key)) return;
    exp.knownGaps.push(key);
    this.save(exp);
    this.h.understand.addFinding(SYSTEM, {
      kind: 'observation', experiment: exp.id, refs: g.ref ? [g.ref] : [],
      summary: `The current version already breaks ${label} (${key}): ${percent(c.value)} in the control of ${exp.id}. That is a gap in the product, not something the test caused.`,
    });
  }

  /** Counts that can't be true: more paid than trials, more payers than units. */
  problems(exp) {
    const out = [];
    for (const v of exp.variants) {
      const d = exp.data[v.id];
      for (const r of [exp.objective.metric, ...exp.guardrails.map(g => g.metric)]) {
        const n = r.per ? (d.counts[r.per] || 0) : d.exposures;
        const x = d.counts[r.name] || 0;
        if (x > n) out.push(`version ${v.id} has ${x} ${r.name} but only ${n} ${r.per || 'exposures'}`);
      }
    }
    for (const p of this.profit(exp) || []) {
      if (p.payers > p.units) out.push(`version ${p.version} has money from ${p.payers} units but counts only ${p.units}`);
    }
    return [...new Set(out)];
  }

  /** Profit per unit in each version: all money tagged with this experiment, over every unit counted,
      so a unit that paid nothing counts as 0. Null when no money came in from the test at all. */
  profit(exp) {
    const rows = this.h.store.experimentMoney(exp.id);
    if (!rows.length) return null;
    const per = Object.fromEntries(exp.variants.map(v => [v.id, { sum: 0, squares: 0, payers: 0 }]));
    for (const r of rows) {
      const p = per[r.variant];
      if (!p) continue;
      p.sum += r.total;
      p.squares += r.total * r.total;
      if (cents(r.total) !== 0) p.payers++; /* money corrected or refunded to nothing is nobody's money */
    }
    return exp.variants.map(v => {
      const n = this.units(exp, v.id, { all: true }), p = per[v.id];
      const mean = n ? p.sum / n : 0;
      const variance = n > 1 ? Math.max(0, (p.squares - n * mean * mean) / (n - 1)) : 0;
      return { version: v.id, units: n, payers: p.payers, total: cents(p.sum), perUnit: mean, variance };
    });
  }

  /** A version against the control on profit per unit: the difference, a 95% interval (Welch), and
      whether it counts as lower (see GUARDRAIL.profit). */
  compareProfit(c, v) {
    const difference = v.perUnit - c.perUnit;
    const se = Math.sqrt(v.variance / Math.max(1, v.units) + c.variance / Math.max(1, c.units));
    const z = se > 0 ? difference / se : Math.sign(difference) * Infinity;
    const half = normInv(0.975) * se;
    return {
      perUnit: small(v.perUnit), control: small(c.perUnit), difference: small(difference),
      interval: [small(difference - half), small(difference + half)],
      lower: difference < 0 && normCdf(-z) >= GUARDRAIL.profit,
    };
  }

  /** The decision, once every version has its planned sample. Nobody can call it earlier. over: the days of a quick test are
      over, so it is decided with whoever came by. */
  conclude(id, { over = false } = {}) {
    const exp = this.load(id);
    need(exp.status === 'running', `${id} isn't running.`, 'conflict');
    need(over || this.reached(exp),
      'No decision before the planned sample is reached. Deciding early, because the numbers look good, finds winners that aren’t there.', 'conflict');
    const m = exp.objective.metric;
    const currency = this.h.policy().currency;
    const problems = this.problems(exp);
    if (problems.length) {
      return this.undecided(exp, `The data doesn’t add up: ${problems.join('; ')}. Check the sources before trusting them.`);
    }
    const unmeasuredObjective = [m.name, m.per || 'exposures'].filter(x => !exp.measured.has(x));
    if (unmeasuredObjective.length) {
      return this.undecided(exp, `No active source measured ${unmeasuredObjective.join(' and ')} during the test, so ${rateOf(m)} can’t be judged.`);
    }
    if (exp.quick) return this.concludeQuick(exp);
    const direction = m.goal === 'decrease' ? -1 : 1;
    const { comparisons, profits } = this.compare(exp);
    const { profitSummary, result } = this.reported(profits);
    if (!profits && this.h.policy().requireProfit) {
      return this.undecided(exp, NO_MONEY, result({ comparisons }));
    }
    const candidates = comparisons.filter(c => c.significant && c.better && c.guardrailsOk)
      .sort((a, b) => direction * (b.difference - a.difference));
    const blockedByProfit = candidates.filter(c => c.profitOk === false);
    const winners = candidates.filter(c => c.profitOk !== false);
    const top = winners[0] || null;
    const unmeasured = top ? top.guardrails.filter(g => g.ok === null).map(g => g.ref ? `${g.ref} (${g.metric})` : g.metric) : [];
    if (unmeasured.length) {
      return this.undecided(exp, `Version ${top.version} beat the control on ${rateOf(m)}, but ${unmeasured.join(', ')} wasn’t measured, so a binding limit couldn’t be checked.`, result({ comparisons }));
    }
    const winner = top ? top.version : null;
    const blockedByGuardrail = comparisons.filter(c => c.significant && c.better && !c.guardrailsOk).map(c => c.version);
    const beat = comparisons.some(c => c.significant && c.better);
    const summary = (winner
      ? `Version ${winner} (${exp.variants.find(v => v.id === winner).name}) wins on ${rateOf(m)}: ${top.rate}% against ${top.control}% (${points(top.difference / 100)}, p = ${top.pValue}).`
      : beat ? 'No version wins.' : `No version beat the control on ${rateOf(m)} by a margin the test could detect.`)
      + (blockedByGuardrail.length ? ` ${blockedByGuardrail.join(', ')} beat the control on ${rateOf(m)} but broke a guardrail.` : '')
      + blockedByProfit.map(c => ` ${c.version} beat the control on ${rateOf(m)} but made less profit per unit (${perUnit(c.profit.perUnit, currency)} against ${perUnit(c.profit.control, currency)}), and profit is the gold standard.`).join('')
      + profitSummary;
    return this.decided(exp, winner, summary, result({ comparisons }));
  }

  /** The profit of each version in words, and what a result keeps of it. */
  reported(profits) {
    const { currency } = this.h.policy();
    return {
      profitSummary: profits ? ` Profit per unit: ${profits.map(p => `${p.version} ${perUnit(p.perUnit, currency)}`).join(', ')}.` : '',
      result: ({ comparisons, ...extra }) => ({ comparisons, profit: profits && profits.map(p => ({ version: p.version, units: p.units, payers: p.payers, total: p.total, perUnit: small(p.perUnit) })), ...extra }),
    };
  }

  /** Every new version that is shown next to the control: its rate, the limits and the profit. all: both goes of a quick test
      together. */
  compare(exp, { all = false } = {}) {
    const m = exp.objective.metric, direction = m.goal === 'decrease' ? -1 : 1;
    const control = exp.variants[0];
    const nA = this.units(exp, control.id, { all }), xA = this.did(exp, control.id, { all });
    const profits = this.profit(exp);
    /* A version passes a guardrail when its measured rate meets the limit: binding means binding. When
       the control's measured rate breaks the limit too, the version passes if it is no worse. Not
       measured: ok is null. */
    const guardrailCheck = v => exp.guardrails.map(g => {
      const r = this.guardRate(exp, v.id, g);
      const c = this.guardRate(exp, control.id, g);
      let ok = null, note;
      if (r.value != null) {
        ok = meets(g.metric, r.value);
        if (!ok && c.value != null && !meets(g.metric, c.value)) {
          const op = g.metric.op;
          ok = op === '<=' || op === '<' ? r.value <= c.value : op === '>=' || op === '>' ? r.value >= c.value : false;
          note = ok ? 'The control breaks this limit too, and this version is no worse.' : 'The control breaks this limit too, but this version is worse.';
        }
      }
      return { ref: g.ref, metric: formatMetric(g.metric), value: r.value == null ? null : +(r.value * 100).toFixed(2), control: c.value == null ? null : +(c.value * 100).toFixed(2), ok, ...(note ? { note } : {}) };
    });
    const comparisons = this.shown(exp).slice(1).map(v => {
      const n = this.units(exp, v.id, { all }), x = this.did(exp, v.id, { all });
      const t = twoProportion(xA, nA, x, n, { alpha: exp.design.alphaPerComparison });
      const better = Math.sign(t.diff) === direction;
      const guards = guardrailCheck(v);
      const profit = profits ? this.compareProfit(profits[0], profits.find(p => p.version === v.id)) : null;
      return {
        version: v.id, control: +(t.p1 * 100).toFixed(2), rate: +(t.p2 * 100).toFixed(2),
        difference: +(t.diff * 100).toFixed(2), interval: t.ci.map(c => +(c * 100).toFixed(2)),
        pValue: +t.p.toPrecision(3), significant: t.p < exp.design.alphaPerComparison, better,
        guardrails: guards, guardrailsOk: guards.every(g => g.ok !== false),
        profit, profitOk: profit ? !profit.lower : null,
      };
    });
    return { comparisons, profits };
  }

  /** The decision in a quick test. After its first go: the version that does clearly better than what runs now, and stays
      within the limits, goes once more; when none does, nothing changes. After its second go: it wins when it does better
      again, and both goes together stay within the limits and didn't earn less. */
  concludeQuick(exp) {
    const { requireProfit, currency } = this.h.policy(), q = this.second(exp), m = exp.objective.metric, control = exp.variants[0].id, name = id => exp.variants.find(v => v.id === id).name;
    const count = id => `${this.did(exp, id).toLocaleString('en-US')} of ${this.units(exp, id).toLocaleString('en-US')}`, rows = this.shown(exp).map(v => ({ version: v.id, units: this.units(exp, v.id), did: this.did(exp, v.id) }));
    const go = { from: this.since(exp).at, until: this.h.now(), rows };
    if (!q) {
      const { comparisons, profits } = this.compare(exp), direction = m.goal === 'decrease' ? -1 : 1;
      const clear = comparisons.filter(c => this.leads(exp, c.version)), top = clear.filter(c => c.guardrailsOk).sort((a, b) => direction * (b.difference - a.difference))[0];
      const each = `${rateOf(m)}: ${rows.map(r => `${r.version} ${count(r.version)}`).join(', ')}.`, broke = clear.filter(c => !c.guardrailsOk).map(c => c.version);
      if (!top) {
        const summary = `No version did clearly better than what runs now, so that stays. ${each}${broke.length ? ` ${broke.join(', ')} did, but broke a guardrail.` : ''}`;
        return this.decided(exp, null, summary, this.reported(profits).result({ comparisons, goes: [broke.length ? { ...go, broke } : go] }));
      }
      const summary = `Version ${top.version} (${name(top.version)}) did best. That can be luck, so it goes once more with other people, next to what runs now. ${each}`;
      exp.quick = { ...exp.quick, go: 2, leads: top.version, at: go.until, first: { ...go, data: exp.data, comparisons, pausedMs: exp.pausedMs || 0, design: exp.design, summary } };
      exp.design = this.quickDesign({ ...exp.design, days: undefined }, 2);
      this.save(exp);
      this.h.log(SYSTEM, 'experiment.again', exp.id, { leads: top.version, summary });
      return { again: top.version, summary };
    }
    const { comparisons: [now] } = this.compare(exp), { comparisons: [both], profits } = this.compare(exp, { all: true }), { profitSummary, result } = this.reported(profits);
    const c = { ...both, again: now.better && (m.goal === 'decrease' || this.did(exp, q.leads) > 0) }, id = `Version ${q.leads} (${name(q.leads)})`;
    const extra = result({ comparisons: q.first.comparisons.map(x => (x.version === q.leads ? c : x)), goes: [{ from: q.first.from, until: q.first.until, rows: q.first.rows, best: q.leads }, go] });
    const counts = `The first time ${q.first.rows.filter(r => [control, q.leads].includes(r.version)).map(r => `${r.version} ${r.did.toLocaleString('en-US')} of ${r.units.toLocaleString('en-US')}`).join(' and ')}; the second time ${count(control)} and ${count(q.leads)}.`;
    if (!c.again) return this.decided(exp, null, `${id} did best in a first go, and not again with other people. So that was luck, and what runs now stays. ${counts}${profitSummary}`, extra);
    if (!c.guardrailsOk) return this.decided(exp, null, `${id} did better twice, but broke a guardrail, so what runs now stays. ${counts}${profitSummary}`, extra);
    if (!profits && requireProfit) return this.undecided(exp, NO_MONEY, extra);
    if (c.profitOk === false) return this.decided(exp, null, `${id} did better twice, but made less profit per unit (${perUnit(c.profit.perUnit, currency)} against ${perUnit(c.profit.control, currency)}), and profit is the gold standard. So what runs now stays. ${counts}`, extra);
    /* A limit nobody got far enough for, like money back without a payment yet, isn't broken; one nobody measured is unknown. */
    const unmeasured = exp.guardrails.filter(g => !this.guardRate(exp, q.leads, g).measured).map(g => (g.ref ? `${g.ref} (${formatMetric(g.metric)})` : formatMetric(g.metric)));
    if (unmeasured.length) return this.undecided(exp, `${id} did better twice on ${rateOf(m)}, but ${unmeasured.join(', ')} wasn’t measured, so a binding limit couldn’t be checked.`, extra);
    return this.decided(exp, q.leads, `${id} wins on ${rateOf(m)}: it did better twice, with different people. ${counts}${profitSummary}`, extra);
  }

  /** What a test shows about what others don't see, for the owner: whose that is (own: the owner's), what it showed (shown:
      yes or no, '' while nobody knows), when it says so (rule), and what came out (result). null for another test. */
  about(exp) {
    if (!exp.sees) return null;
    const { most, instead, versions } = exp.sees, own = sameBelief(exp.sees, (this.h.pve.root() || {}).belief), right = own ? 'you are right' : 'the idea is right';
    const shown = (this.shows(exp.sees).find(x => x.test === exp.id) || {}).is || '';
    return {
      most, instead, own, shown,
      rule: `When version ${versions.join(' or ')} wins, ${right}. When version A does clearly better${versions.length > 1 ? ' than each of them' : ''}, most people are. Anything else says nothing about it.`,
      result: !shown ? 'This test didn’t show who is right.' : shown === 'yes' ? `This test shows that ${right}.` : 'This test shows that most people are right.',
    };
  }

  /** What tests with visitors showed about what others don't see (edge.js). A version that follows from it wins: it is so.
      What runs now does better than every one of those, and not by chance: it isn't. Anything else shows nothing. */
  shows(b) {
    return this.h.store.all('experiment').filter(e => e.sees && e.status === 'concluded' && sameBelief(e.sees, b)).flatMap(e => {
      const { winner, comparisons = [], summary: text, decidedAt: at } = e.result, ours = e.sees.versions;
      const is = ours.includes(winner) ? 'yes' : !winner && ours.every(id => comparisons.some(c => c.version === id && c.significant && !c.better)) ? 'no' : '';
      return is ? [{ is, test: e.id, title: e.title, text, at }] : [];
    });
  }

  /** A test that reached a decision: what it says is kept, and every forecast it answers is scored. */
  decided(exp, winner, summary, result) {
    const { id } = exp;
    exp.status = 'concluded';
    exp.result = { decidedAt: this.h.now(), winner, ...result, summary };
    this.h.edge.during([exp.sees], () => this.save(exp));
    this.h.log(SYSTEM, 'experiment.concluded', id, { winner, summary });
    this.h.understand.addFinding(SYSTEM, { kind: 'result', summary: `${exp.title}: ${summary}`, refs: [exp.objective.ref], experiment: id, data: { winner } });
    for (const r of this.h.meeting.linked(id)) {
      const when = r.link.resolvesWhen;
      const outcome = when === 'no_winner' ? (winner ? 0 : 1) : (winner && when === `winner:${winner}` ? 1 : 0);
      this.h.meeting.resolve(SYSTEM, r.id, outcome, { note: summary });
    }
    /* The first test from an analysis that reaches a decision answers the analysis's forecast. */
    const a = exp.analysis ? this.h.meeting.forecastOnAnalysis(exp.analysis) : null;
    if (a) this.h.meeting.resolve(SYSTEM, a.id, winner ? 1 : 0, { note: `${id}, the first test from ${exp.analysis} to reach a decision: ${summary}` });
    this.happened(exp, !!winner, summary);
    return exp.result;
  }

  voidRounds(exp, reason) {
    for (const r of this.h.meeting.linked(exp.id)) this.h.meeting.void(SYSTEM, r.id, reason);
  }

  /** The owner ends an experiment without a decision. Its forecasts are not scored. */
  abort(actor, id, reason) {
    this.h.requireOwner(actor, 'Only the owner ends an experiment early.');
    return this.h.store.tx(() => {
      const exp = this.get(id);
      need(!ENDED.includes(exp.status), `${id} has already ended.`, 'conflict');
      exp.status = 'stopped';
      exp.stop = { at: this.h.now(), by: OWNER, reason: clean(reason, 500) || 'Stopped by the owner.' };
      this.save(exp);
      this.h.log(OWNER, 'experiment.stopped', id, { reason: exp.stop.reason });
      this.voidRounds(exp, 'The owner stopped the experiment, so its forecasts are not scored.');
      this.happened(exp, false, `The owner stopped it. ${sentence(exp.stop.reason)}`);
      return this.view(OWNER, id);
    });
  }

  /** Pauses every running experiment (the owner's stop). */
  pauseAll(reason) {
    const paused = [];
    for (const exp of this.h.store.all('experiment').filter(e => e.status === 'running')) {
      exp.status = 'paused';
      exp.pause = { at: this.h.now(), reason };
      this.save(exp);
      this.h.log(OWNER, 'experiment.paused', exp.id, { reason });
      paused.push(exp.id);
    }
    return paused;
  }

  /** Agents see progress and guardrail status, never interim results. The owner sees them, marked as interim. */
  view(actor, id) {
    const exp = this.load(id);
    const m = exp.objective.metric;
    const out = {
      id: exp.id, title: exp.title, status: exp.status, pve: exp.pve, pveVersion: exp.pveVersion,
      hypothesis: exp.hypothesis, analysis: exp.analysis, explanation: exp.explanation, createdBy: exp.createdBy,
      versions: exp.variants,
      objective: { ref: exp.objective.ref, text: exp.objective.text, metric: formatMetric(m) },
      guardrails: exp.guardrails.map(g => ({ ref: g.ref, metric: formatMetric(g.metric), text: g.text })),
      design: {
        baseline: +(exp.design.baseline * 100).toFixed(3), smallestChange: +(exp.design.mde * 100).toFixed(3),
        perVersion: exp.design.perVariant, days: exp.design.days, dailyTraffic: exp.design.dailyTraffic,
        maxDays: exp.design.maxDays, ...(exp.design.wait ? { wait: exp.design.wait } : {}), alpha: exp.design.alpha, power: exp.design.power,
      },
      rounds: this.h.meeting.all().filter(r => r.link && r.link.experiment === id).map(r => ({ id: r.id, question: r.question, state: r.state })),
      revision: exp.revision || 1,
    };
    if (exp.quick) {
      const q = this.second(exp);
      out.sideBySide = { go: exp.quick.go, versions: this.shown(exp).map(v => v.id), ...(q ? { bestSoFar: q.leads, first: q.first.summary } : {}), rule: `The one that does clearly better than what runs now goes once more with other people, for at most ${plural(SOON, 'day')} each time. When it does better again, it wins.` };
    }
    if (exp.stakes) out.stakes = exp.stakes;
    if (exp.sees) out.shows = { most: exp.sees.most, instead: exp.sees.instead, versions: exp.sees.versions, rule: 'When one of these versions wins, it is so. When what runs now does clearly better than all of them, most people are right.' };
    const made = this.h.meeting.madeIt('experiment', id);
    if (made) out.meeting = { id: made.id, why: made.decision.why };
    const rewriting = this.h.meeting.openOn('revision', id);
    if (rewriting) out.rewriting = { id: rewriting.id, stage: STAGES[rewriting.state] };
    if (exp.blocked) out.blocked = exp.blocked;
    if (exp.advice) out.advice = exp.advice;
    if (exp.approval) out.waitingFor = exp.approval;
    if (exp.rejected) out.rejected = exp.rejected;
    if (exp.pause) out.pause = exp.pause;
    if (exp.stop) out.stop = exp.stop;
    if (['running', 'paused'].includes(exp.status)) {
      out.progress = this.progress(exp);
      if (out.sideBySide) out.sideBySide.day = this.day(exp);
      const stale = exp.status === 'running' ? this.behind(exp) : [];
      if (stale.length) out.waitingForData = stale;
      if (actor === OWNER) {
        const profits = this.profit(exp);
        out.interim = {
          warning: `Interim numbers. Don’t decide on them: the test decides when ${exp.quick ? 'its days are over' : 'the planned sample is reached'}.`,
          rates: this.shown(exp).map(v => {
            const n = this.units(exp, v.id), x = this.did(exp, v.id);
            return { version: v.id, units: n, rate: n ? +(x / n * 100).toFixed(2) : null, ...(profits ? { profitPerUnit: small(profits.find(p => p.version === v.id).perUnit) } : {}) };
          }),
        };
      } else {
        out.interim = `Hidden until ${exp.quick ? 'its days are over' : 'the planned sample is reached'}, so that nobody stops early on a lucky streak.`;
      }
    }
    if (exp.result) out.result = exp.result;
    return out;
  }

  list(actor, { status } = {}) {
    return this.h.store.all('experiment').filter(e => !status || e.status === status).map(e => ({
      id: e.id, title: e.title, status: e.status, pve: e.pve, objective: e.objective.ref,
      winner: e.result ? e.result.winner : undefined,
    }));
  }
}
