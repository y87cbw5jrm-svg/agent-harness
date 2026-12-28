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
   don't pay, in every version, and a real difference would disappear. */
import { need, clean, list, OWNER, SYSTEM, TEAM, percent, points, plural, perUnit, hashFraction } from './util.js';
import { sampleSize, minDetectable, twoProportion, wilson, normInv, normCdf } from './stats.js';
import { isRate, meets, formatMetric, parseMetric, REF } from './pve.js';
import { checkLaunch } from './rules.js';
import { parseUse } from './ui.js';
import { subjectName } from './apart.js';
import { aimText, progressOf } from './beachhead.js';
import { STAGES } from './meeting.js';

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
                  in, before it ends undecided */
export const GUARDRAIL = { min: 50, breach: 0.99, controlWithin: 0.9, worse: 0.99, profit: 0.5, graceDays: 2 };
/** An experiment in one of these states has ended. */
export const ENDED = ['concluded', 'undecided', 'stopped'];
/** How long a test takes, in words. */
export const daysText = d => `about ${plural(d.days, 'day')}${d.wait ? ` and a wait of ${d.wait}: people count ${plural(d.wait, 'day')} after they start` : ''}`;
const DAY = 86400000;
const cents = x => Math.round(x * 100) / 100;
/** A rate's name without its goal: paid/trial. */
const rateOf = m => (m.per ? `${m.name}/${m.per}` : m.name);
const small = x => Math.round(x * 10000) / 10000;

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

  /** The version a unit sees: sha256("<experiment>:<unit>"), first 4 bytes, times the number of versions. */
  split(exp, unit) {
    const x = hashFraction(`${exp.id}:${unit}`);
    return exp.variants[Math.floor(x * exp.variants.length)].id;
  }

  /** Units counted toward the sample: exposures, or the objective's denominator. */
  units(exp, variant) {
    const d = exp.data[variant];
    return exp.objective.metric.per ? (d.counts[exp.objective.metric.per] || 0) : d.exposures;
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
      underpowered one and force its launch. tasks: the real-world work the test needs, each serving an
      item in the PvE. */
  check(spec = {}, { owner = false } = {}) {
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

    need(owner || status === 'draft', `This test can’t reach a decision in time. ${advice}`);

    let analysis = null, explanation = null;
    if (spec.analysis) {
      const a = this.h.understand.get(clean(spec.analysis, 40));
      analysis = a.id;
      if (spec.explanation) {
        need(a.explanations.some(e => e.id === spec.explanation), `${a.id} has no explanation ${spec.explanation}.`);
        explanation = spec.explanation;
      }
    }
    const tasks = list(spec.tasks).slice(0, 6).map(t => this.h.tasks.check(pve.id, t));
    return {
      title, hypothesis, pve: pve.id, pveVersion: pve.version, analysis, explanation,
      variants: vs, objective, guardrails, design, advice, status, ...(tasks.length ? { tasks } : {}),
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

  /** The team's meeting picked this design: it becomes the team's test. */
  adopt(d) {
    const exp = this.insert(d, TEAM);
    return { kind: 'experiment', id: exp.id, note: `${exp.id}, "${exp.title}": ${exp.design.perVariant} per version, ${daysText(exp.design)}.` };
  }

  /** What the team's meeting on its next test decides. */
  forMeeting() {
    const going = this.h.store.all('experiment').filter(e => !ENDED.includes(e.status)).map(e => `${e.id} "${e.title}" (${e.status})`);
    const analyses = this.h.store.all('analysis');
    const a = analyses[analyses.length - 1];
    const made = this.h.made.inUse().filter(m => !m.apart).map(m => `${m.id} “${m.title}” (${m.name})`), learnt = this.h.made.apart().map(m => `${subjectName(m.apart.of)} (${m.id})`);
    /* A test for a small group can only have as many people as there are in it. */
    const beach = this.h.made.aimed(), size = beach && progressOf(beach, this.h.now()).group.size;
    return {
      question: 'Which test does the team run next?',
      context: `${a ? `The latest analysis, ${a.id}: ${a.conclusion} ` : ''}${made.length ? `What the team made and works from: ${made.join(', ')}. ` : ''}${learnt.length ? `Taken apart, to learn from: ${learnt.join(', ')}. ` : ''}${beach ? `The team captures one small group first (${beach.id}). ${aimText(beach, this.h.policy().currency, this.h.now())} The test is for these people. ${this.h.made.fitting(beach)}${size ? ` There are only about ${size.toLocaleString('en-US')} of them, and two versions share them: look for a change that is so big that this many people can show it. Say so when the test needs more people than there are.` : ''} ` : ''}${going.length ? `Not ended yet: ${going.join(', ')}.` : 'No test is running.'}`,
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
      const gate = this.h.autonomy.gateLaunch(actor, { dailySpend, ruleApprovals: rules.approvals });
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
    return exp.variants.every(v => this.units(exp, v.id) >= exp.design.perVariant);
  }

  /** After each import, for every running experiment: safety checks, then the decision once every
      version has its planned sample and the sources it depends on are up to date. */
  update(id) {
    const exp = this.load(id);
    if (exp.status !== 'running') return { experiment: id, status: exp.status };
    const stopped = this.watch(exp);
    if (stopped) return { experiment: id, status: 'stopped', reason: stopped };
    const progress = this.progress(exp);
    if (!this.reached(exp)) return { experiment: id, status: 'running', progress };
    const stale = this.stale(exp);
    if (stale.length) {
      return { experiment: id, status: 'running', progress, waitingFor: stale,
        note: `The planned sample is reached. The decision waits for up-to-date data from ${stale.join(', ')}.` };
    }
    const result = this.conclude(id);
    return { experiment: id, status: result.undecided ? 'undecided' : 'concluded', result };
  }

  /** Updates every running experiment, and any other the import touched. */
  updateAll(touched = []) {
    const ids = new Set([...touched, ...this.h.store.all('experiment').filter(e => e.status === 'running').map(e => e.id)]);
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

  /** A test that runs past its days, its wait and the grace period ends undecided: its data never came
      in. Days paused don't count. Returns what ended: [{ experiment, status, result }]. */
  expire() {
    const now = Date.parse(this.h.now());
    const out = [];
    for (const e of this.h.store.all('experiment').filter(x => x.status === 'running')) {
      const days = Math.max(e.design.days, e.design.maxDays) + (e.design.wait || 0) + GUARDRAIL.graceDays;
      if (now < Date.parse(e.startedAt) + (e.pausedMs || 0) + days * DAY) continue;
      const exp = this.load(e.id);
      if (this.reached(exp) && !this.stale(exp).length) {
        const result = this.conclude(exp.id);
        out.push({ experiment: exp.id, status: result.undecided ? 'undecided' : 'concluded', result });
        continue;
      }
      const reason = this.reached(exp)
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
    return exp.result;
  }

  progress(exp) {
    return exp.variants.map(v => ({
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
      for (const v of exp.variants.slice(1)) {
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
      const n = this.units(exp, v.id), p = per[v.id];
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

  /** The decision, once every version has its planned sample. Nobody can call it earlier. */
  conclude(id) {
    const exp = this.load(id);
    need(exp.status === 'running', `${id} isn't running.`, 'conflict');
    need(this.reached(exp),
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
    const direction = m.goal === 'decrease' ? -1 : 1;
    const control = exp.variants[0];
    const nA = this.units(exp, control.id), xA = exp.data[control.id].counts[m.name] || 0;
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
    const comparisons = exp.variants.slice(1).map((v, i) => {
      const n = this.units(exp, v.id), x = exp.data[v.id].counts[m.name] || 0;
      const t = twoProportion(xA, nA, x, n, { alpha: exp.design.alphaPerComparison });
      const better = Math.sign(t.diff) === direction;
      const guards = guardrailCheck(v);
      const profit = profits ? this.compareProfit(profits[0], profits[i + 1]) : null;
      return {
        version: v.id, control: +(t.p1 * 100).toFixed(2), rate: +(t.p2 * 100).toFixed(2),
        difference: +(t.diff * 100).toFixed(2), interval: t.ci.map(c => +(c * 100).toFixed(2)),
        pValue: +t.p.toPrecision(3), significant: t.p < exp.design.alphaPerComparison, better,
        guardrails: guards, guardrailsOk: guards.every(g => g.ok !== false),
        profit, profitOk: profit ? !profit.lower : null,
      };
    });
    const profitSummary = profits
      ? ` Profit per unit: ${profits.map(p => `${p.version} ${perUnit(p.perUnit, currency)}`).join(', ')}.`
      : '';
    const result = extra => ({ comparisons, profit: profits && profits.map(p => ({ version: p.version, units: p.units, payers: p.payers, total: p.total, perUnit: small(p.perUnit) })), ...extra });
    if (!profits && this.h.policy().requireProfit) {
      return this.undecided(exp, 'No money from units in this test came in from the owner’s sources, so its effect on profit is unknown. Profit is the gold standard: a test without it can’t produce a winner.', result({}));
    }
    const candidates = comparisons.filter(c => c.significant && c.better && c.guardrailsOk)
      .sort((a, b) => direction * (b.difference - a.difference));
    const blockedByProfit = candidates.filter(c => c.profitOk === false);
    const winners = candidates.filter(c => c.profitOk !== false);
    const top = winners[0] || null;
    const unmeasured = top ? top.guardrails.filter(g => g.ok === null).map(g => g.ref ? `${g.ref} (${g.metric})` : g.metric) : [];
    if (unmeasured.length) {
      return this.undecided(exp, `Version ${top.version} beat the control on ${rateOf(m)}, but ${unmeasured.join(', ')} wasn’t measured, so a binding limit couldn’t be checked.`, result({}));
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
    exp.status = 'concluded';
    exp.result = { decidedAt: this.h.now(), winner, ...result({}), summary };
    this.save(exp);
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
      if (exp.status === 'running' && this.reached(exp)) {
        const stale = this.stale(exp);
        if (stale.length) out.waitingForData = stale;
      }
      if (actor === OWNER) {
        const profits = this.profit(exp);
        out.interim = {
          warning: 'Interim numbers. Don’t decide on them: the test decides when the planned sample is reached.',
          rates: exp.variants.map((v, i) => {
            const n = this.units(exp, v.id), x = exp.data[v.id].counts[m.name] || 0;
            return { version: v.id, units: n, rate: n ? +(x / n * 100).toFixed(2) : null, ...(profits ? { profitPerUnit: small(profits[i].perUnit) } : {}) };
          }),
        };
      } else {
        out.interim = 'Hidden until the planned sample is reached, so that nobody stops early on a lucky streak.';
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
