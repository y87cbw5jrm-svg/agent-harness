/* A/B tests with the PvE built in. The objective is a preference (wens) with a metric; the guardrails
   are every binding requirement and constraint with a rate limit, in the experiment's PvE and the PvEs
   above it. Agents can add guardrails but never remove one.

   No peeking: the sample size is fixed when the test is designed, nobody decides before it is reached,
   and agents don't see interim results at all. A guardrail can stop a test early: that is a safety
   stop, not a decision about the winner. Rates and probabilities in this API are percentages. */
import { createHash } from 'node:crypto';
import { need, clean, list, OWNER, SYSTEM, percent, points, plural } from './util.js';
import { sampleSize, minDetectable, twoProportion, wilson } from './stats.js';
import { isRate, meets, formatMetric, parseMetric, REF } from './pve.js';
import { checkLaunch } from './rules.js';

const IDS = ['A', 'B', 'C', 'D'];
/* Guardrail settings. bench/ab.js measures what they do: see BENCHMARKS.md.
   min            units a rate needs before it is judged
   breach         confidence that a version breaks a limit, before it is stopped
   controlWithin  one-sided confidence that the control meets the limit, so the version caused the breach
   worse          one-sided confidence that the version is worse than the control, when the control doesn't
                  clearly meet the limit */
export const GUARDRAIL = { min: 50, breach: 0.99, controlWithin: 0.9, worse: 0.99 };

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

  hasData(exp) {
    return Object.values(exp.data).some(d => d.exposures > 0 || Object.values(d.counts).some(c => c > 0));
  }

  /** Units counted toward the sample: exposures, or the objective's denominator. */
  units(exp, variant) {
    const d = exp.data[variant];
    return exp.objective.metric.per ? (d.counts[exp.objective.metric.per] || 0) : d.exposures;
  }

  design(actor, spec = {}) {
    this.h.requireActor(actor);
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
    const comparisons = vs.length - 1;
    const alphaPer = alpha / comparisons;
    const perVariant = sampleSize(baseline, target, { alpha: alphaPer, power });
    const days = Math.ceil((perVariant * vs.length) / dailyTraffic);
    const design = { baseline, mde, target, alpha, alphaPerComparison: alphaPer, power, dailyTraffic, maxDays, perVariant, days };
    let status = 'draft', advice = null;
    if (days > maxDays) {
      status = 'underpowered';
      const available = Math.floor((dailyTraffic * maxDays) / vs.length);
      const smallest = minDetectable(baseline, available, { alpha: alphaPer, power, direction });
      advice = `Too little traffic. Detecting ${points(direction * mde)} needs ${plural(perVariant, 'unit')} per version: ${days} days at ${dailyTraffic} a day. `
        + (smallest ? `In ${maxDays} days you could detect ${points(direction * smallest)} or more. ` : `In ${maxDays} days no realistic change could be detected. `)
        + 'Test a bolder change, use fewer versions, or test higher in the funnel where more people pass.';
    }

    let analysis = null, explanation = null;
    if (spec.analysis) {
      const a = this.h.understand.get(spec.analysis);
      analysis = a.id;
      if (spec.explanation) {
        need(a.explanations.some(e => e.id === spec.explanation), `${a.id} has no explanation ${spec.explanation}.`);
        explanation = spec.explanation;
      }
    }

    return this.h.store.tx(() => {
      const id = `exp-${this.h.store.next('experiment')}`;
      const exp = {
        id, title, hypothesis, pve: pve.id, pveVersion: pve.version, analysis, explanation,
        createdBy: actor, createdAt: this.h.now(),
        variants: vs, objective, guardrails, design, advice, status,
        data: Object.fromEntries(vs.map(v => [v.id, { exposures: 0, counts: {} }])),
      };
      this.h.store.insert('experiment', id, exp, exp.createdAt);
      this.h.log(actor, 'experiment.designed', id, { title, status, perVariant, days });
      return this.view(actor, id);
    });
  }

  /** Changes the versions of a draft: names, descriptions, copy, prices. Their number stays the same. */
  revise(actor, id, { variants, hypothesis } = {}) {
    this.h.requireActor(actor);
    return this.h.store.tx(() => {
      const exp = this.get(id);
      need(['draft', 'underpowered'].includes(exp.status), `Only a draft can be revised; ${id} is ${exp.status}.`, 'conflict');
      need(actor === OWNER || actor === exp.createdBy, 'Only whoever designed the experiment, or the owner, can revise it.', 'forbidden');
      if (variants !== undefined) {
        const vs = list(variants);
        need(vs.length === exp.variants.length, `Give all ${exp.variants.length} versions, in order. To change how many there are, design a new experiment.`);
        exp.variants = vs.map((v, i) => {
          const old = exp.variants[i];
          need(v && typeof v === 'object', 'Each version is an object.');
          const out = { id: old.id, name: clean(v.name, 120) || old.name, description: v.description !== undefined ? clean(v.description, 2000) : old.description, copy: v.copy !== undefined ? clean(v.copy, 4000) : old.copy };
          const price = v.price !== undefined ? v.price : old.price;
          if (price != null) { need(typeof price === 'number' && price >= 0, 'A price is a number.'); out.price = price; out.currency = clean(v.currency, 8) || old.currency || this.h.policy().currency; }
          const elements = v.elements !== undefined ? v.elements : old.elements;
          if (elements && typeof elements === 'object') out.elements = elements;
          return out;
        });
      }
      if (hypothesis !== undefined) { exp.hypothesis = clean(hypothesis, 1000); need(exp.hypothesis, 'The hypothesis can’t be empty.'); }
      this.h.store.put('experiment', id, exp, this.h.now());
      this.h.log(actor, 'experiment.revised', id, {});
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
      const rules = checkLaunch(request, { stopped: this.h.stopped(), policy: this.h.policy() });
      const gate = this.h.autonomy.gateLaunch(actor, { dailySpend, ruleApprovals: rules.approvals });
      const blocks = [...new Set([...rules.blocks.map(b => b.message), ...gate.blocks])];
      if (blocks.length) {
        this.h.log(actor, 'experiment.blocked', id, { blocks });
        return { launched: false, blocked: blocks, rules: rules.blocks.map(b => b.code) };
      }
      const launch = { by: actor, dailySpend, details: request, at: this.h.now() };
      if (gate.reasons.length) {
        const approval = this.h.approvals.request(actor, {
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

  launchRequest(exp, details) {
    return {
      variants: exp.variants.map(v => ({ id: v.id, copy: v.copy, price: v.price, currency: v.currency, elements: v.elements })),
      tracking: details.tracking || {}, audience: details.audience || {}, ai: details.ai || {},
      cancellation: details.cancellation, fees: details.fees,
    };
  }

  start(exp, launch) {
    exp.status = 'running';
    exp.launch = launch;
    exp.startedAt = exp.startedAt || this.h.now();
    delete exp.approval;
    this.h.store.put('experiment', exp.id, exp, this.h.now());
    this.h.log(launch.by, 'experiment.launched', exp.id, { dailySpend: launch.dailySpend });
  }

  /** Approved by the owner: check that nothing blocks it now, then start. */
  approveLaunch(approval) {
    const exp = this.get(approval.subject);
    need(exp.status === 'awaiting_approval', `${exp.id} is ${exp.status}.`, 'conflict');
    const rules = checkLaunch(approval.payload.details, { stopped: this.h.stopped(), policy: this.h.policy() });
    const spend = this.h.autonomy.gateSpend(OWNER, approval.payload.dailySpend || 0);
    const blocks = [...rules.blocks.map(b => b.message), ...spend.blocks];
    need(!blocks.length, `It can’t launch now: ${blocks.join(' ')}`, 'blocked');
    this.start(exp, { ...approval.payload, approvedBy: OWNER });
    return { launched: exp.id };
  }

  rejectLaunch(approval, note) {
    const exp = this.get(approval.subject);
    exp.status = 'draft';
    exp.rejected = { at: this.h.now(), note };
    delete exp.approval;
    this.h.store.put('experiment', exp.id, exp, this.h.now());
    return { experiment: exp.id, status: 'draft' };
  }

  /** Deterministic split: sha256("<experiment>:<unit>"), first 4 bytes, times the number of versions. */
  assign(id, unit) {
    const exp = this.get(id);
    need(exp.status === 'running', `${id} isn't running.`, 'conflict');
    const x = createHash('sha256').update(`${id}:${unit}`).digest().readUInt32BE(0) / 2 ** 32;
    return exp.variants[Math.floor(x * exp.variants.length)].id;
  }

  /** Adds counts for one version. Guardrails are checked after every update. */
  record(actor, id, { variant, exposures = 0, counts = {} } = {}) {
    if (actor !== SYSTEM) this.h.requireActor(actor);
    return this.h.store.tx(() => {
      const exp = this.get(id);
      need(exp.status === 'running', exp.status === 'paused' ? `${id} is paused. Nothing is recorded until it is launched again.` : `${id} isn't running (${exp.status}).`, 'conflict');
      need(exp.data[variant], `Version is one of ${exp.variants.map(v => v.id).join(', ')}.`);
      need(Number.isInteger(exposures) && exposures >= 0, 'exposures is a whole number, 0 or more.');
      need(counts && typeof counts === 'object' && !Array.isArray(counts), 'counts maps metric names to whole numbers.');
      const d = exp.data[variant];
      d.exposures += exposures;
      for (const [name, n] of Object.entries(counts)) {
        need(/^[a-z][a-z0-9_]*$/.test(name), `"${name}" isn't a metric name.`);
        need(Number.isInteger(n) && n >= 0, `The count for ${name} is a whole number, 0 or more.`);
        d.counts[name] = (d.counts[name] || 0) + n;
      }
      this.h.store.put('experiment', id, exp, this.h.now());
      const stopped = this.watch(exp);
      if (stopped) return { recorded: true, stopped: true, reason: stopped };
      if (exp.variants.every(v => this.units(exp, v.id) >= exp.design.perVariant)) {
        return { recorded: true, concluded: true, result: this.conclude(exp.id) };
      }
      const missing = this.unreported(exp, variant);
      return { recorded: true, progress: this.progress(exp), ...(missing.length ? { notReported: missing, note: `The guardrails need ${missing.join(', ')} for version ${variant}. Report them, even when the count is 0: unmeasured limits can't be checked.` } : {}) };
    });
  }

  progress(exp) {
    return exp.variants.map(v => ({
      version: v.id, units: this.units(exp, v.id), planned: exp.design.perVariant,
      done: Math.min(100, Math.round((this.units(exp, v.id) / exp.design.perVariant) * 100)),
    }));
  }

  /** A guardrail's rate for one version. Not measured until its metrics have been reported at least once. */
  guardRate(exp, variant, g) {
    const d = exp.data[variant];
    const measured = g.metric.name in d.counts && (!g.metric.per || g.metric.per in d.counts);
    const n = g.metric.per ? (d.counts[g.metric.per] || 0) : d.exposures;
    const x = d.counts[g.metric.name] || 0;
    return { measured, n, x, value: measured && n ? x / n : null };
  }

  /** Metrics the guardrails need that this version hasn't reported yet. */
  unreported(exp, variant) {
    const d = exp.data[variant];
    const names = new Set();
    for (const g of exp.guardrails) {
      if (!(g.metric.name in d.counts)) names.add(g.metric.name);
      if (g.metric.per && !(g.metric.per in d.counts)) names.add(g.metric.per);
    }
    return [...names];
  }

  /** Is this rate beyond the limit, with 99% confidence? */
  confidentBreach(metric, r) {
    if (!r.measured || r.n < GUARDRAIL.min) return false;
    const [lo, hi] = wilson(r.x, r.n, GUARDRAIL.breach);
    const op = metric.op;
    return op === '<=' || op === '<' ? lo > metric.value : op === '>=' || op === '>' ? hi < metric.value : lo > metric.value || hi < metric.value;
  }

  /** Is this rate within the limit, with the given one-sided confidence? */
  confidentlyWithin(metric, r, level) {
    if (!r.measured || r.n < GUARDRAIL.min) return false;
    const [lo, hi] = wilson(r.x, r.n, 2 * level - 1);
    const op = metric.op;
    return op === '<=' || op === '<' ? hi <= metric.value : op === '>=' || op === '>' ? lo >= metric.value : false;
  }

  /** Is the version's rate worse than the control's? One-sided test at the given level. */
  worseThan(metric, r, c, alpha = 0.05) {
    if (!(r.n > 0 && c.n > 0)) return false;
    const t = twoProportion(c.x, c.n, r.x, r.n);
    const op = metric.op;
    const worse = op === '<=' || op === '<' ? t.diff > 0 : op === '>=' || op === '>' ? t.diff < 0 : true;
    return worse && t.p / 2 < alpha;
  }

  /** A safety stop. A version is stopped when it breaks a guardrail with 99% confidence and the test
      caused it: the control meets the limit (90%, one-sided), or the version is worse than the control
      (99%, one-sided), or the control doesn't report the metric at all. While the control has too little
      data, the check waits. When the control breaks the limit with 99% confidence, the product already
      has the problem: that is reported once, as an observation. */
  watch(exp) {
    const control = exp.variants[0];
    for (const g of exp.guardrails) {
      const c = this.guardRate(exp, control.id, g);
      if (this.confidentBreach(g.metric, c)) this.reportGap(exp, g, c, g.ref || 'an added guardrail');
      for (const v of exp.variants.slice(1)) {
        const r = this.guardRate(exp, v.id, g);
        if (!this.confidentBreach(g.metric, r)) continue;
        if (c.measured && c.n < GUARDRAIL.min) continue;
        if (c.measured && !this.confidentlyWithin(g.metric, c, GUARDRAIL.controlWithin) && !this.worseThan(g.metric, r, c, 1 - GUARDRAIL.worse)) continue;
        const label = g.ref || 'an added guardrail';
        const [lo, hi] = wilson(r.x, r.n, GUARDRAIL.breach);
        const reason = `Version ${v.id} breaks ${label} (${formatMetric(g.metric)}): ${percent(r.x / r.n)} measured, 99% interval ${percent(lo)} to ${percent(hi)}`
          + (c.measured ? `, against ${percent(c.value)} for the control.` : '. The control doesn’t report it.');
        exp.status = 'stopped';
        exp.stop = { at: this.h.now(), by: SYSTEM, variant: v.id, guardrail: g.ref, reason };
        this.h.store.put('experiment', exp.id, exp, this.h.now());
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
    this.h.store.put('experiment', exp.id, exp, this.h.now());
    this.h.understand.addFinding(SYSTEM, {
      kind: 'observation', experiment: exp.id, refs: g.ref ? [g.ref] : [],
      summary: `The current version already breaks ${label} (${key}): ${percent(c.value)} in the control of ${exp.id}. That is a gap in the product, not something the test caused.`,
    });
  }

  /** The decision, once every version has its planned sample. Nobody can call it earlier. */
  conclude(id) {
    const exp = this.get(id);
    need(exp.status === 'running', `${id} isn't running.`, 'conflict');
    need(exp.variants.every(v => this.units(exp, v.id) >= exp.design.perVariant),
      'No decision before the planned sample is reached. Deciding early, because the numbers look good, finds winners that aren’t there.', 'conflict');
    const m = exp.objective.metric;
    const direction = m.goal === 'decrease' ? -1 : 1;
    const control = exp.variants[0];
    const nA = this.units(exp, control.id), xA = exp.data[control.id].counts[m.name] || 0;
    /* A version passes a guardrail when its measured rate meets the limit: binding means binding. When
       the control's measured rate breaks the limit too, the version passes if it is no worse. Not
       measured: ok is null, and the summary says so. */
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
    const comparisons = exp.variants.slice(1).map(v => {
      const n = this.units(exp, v.id), x = exp.data[v.id].counts[m.name] || 0;
      const t = twoProportion(xA, nA, x, n, { alpha: exp.design.alphaPerComparison });
      const better = Math.sign(t.diff) === direction;
      const guards = guardrailCheck(v);
      return {
        version: v.id, control: +(t.p1 * 100).toFixed(2), rate: +(t.p2 * 100).toFixed(2),
        difference: +(t.diff * 100).toFixed(2), interval: t.ci.map(c => +(c * 100).toFixed(2)),
        pValue: +t.p.toPrecision(3), significant: t.p < exp.design.alphaPerComparison, better,
        guardrails: guards, guardrailsOk: guards.every(g => g.ok !== false),
      };
    });
    const winners = comparisons.filter(c => c.significant && c.better && c.guardrailsOk)
      .sort((a, b) => direction * (b.difference - a.difference));
    const winner = winners.length ? winners[0].version : null;
    const blockedByGuardrail = comparisons.filter(c => c.significant && c.better && !c.guardrailsOk).map(c => c.version);
    const unmeasured = winner ? winners[0].guardrails.filter(g => g.ok === null).map(g => g.metric) : [];
    const summary = (winner
      ? `Version ${winner} (${exp.variants.find(v => v.id === winner).name}) wins on ${formatMetric(m)}: ${winners[0].rate}% against ${winners[0].control}% (${points(winners[0].difference / 100)}, p = ${winners[0].pValue}).`
      : `No version beat the control on ${formatMetric(m)} by a margin the test could detect.`)
      + (blockedByGuardrail.length ? ` ${blockedByGuardrail.join(', ')} looked better but broke a guardrail.` : '')
      + (unmeasured.length ? ` Not measured, so not checked: ${unmeasured.join(', ')}.` : '');
    exp.status = 'concluded';
    exp.result = { decidedAt: this.h.now(), winner, comparisons, summary };
    this.h.store.put('experiment', id, exp, this.h.now());
    this.h.log(SYSTEM, 'experiment.concluded', id, { winner, summary });
    this.h.understand.addFinding(SYSTEM, { kind: 'result', summary: `${exp.title}: ${summary}`, refs: [exp.objective.ref], experiment: id, data: { winner } });
    for (const r of this.h.store.all('round').filter(r => r.link && r.link.experiment === id && ['round1', 'round2', 'answered'].includes(r.state))) {
      const when = r.link.resolvesWhen;
      const outcome = when === 'no_winner' ? (winner ? 0 : 1) : (winner && when === `winner:${winner}` ? 1 : 0);
      this.h.meeting.resolve(SYSTEM, r.id, outcome, { note: summary });
    }
    return exp.result;
  }

  voidRounds(exp, reason) {
    for (const r of this.h.store.all('round').filter(r => r.link && r.link.experiment === exp.id && ['round1', 'round2', 'answered'].includes(r.state))) {
      this.h.meeting.void(SYSTEM, r.id, reason);
    }
  }

  /** The owner ends an experiment without a decision. Its forecasts are not scored. */
  abort(actor, id, reason) {
    this.h.requireOwner(actor, 'Only the owner ends an experiment early.');
    return this.h.store.tx(() => {
      const exp = this.get(id);
      need(!['concluded', 'stopped'].includes(exp.status), `${id} has already ended.`, 'conflict');
      exp.status = 'stopped';
      exp.stop = { at: this.h.now(), by: OWNER, reason: clean(reason, 500) || 'Stopped by the owner.' };
      this.h.store.put('experiment', id, exp, this.h.now());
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
      this.h.store.put('experiment', exp.id, exp, this.h.now());
      this.h.log(OWNER, 'experiment.paused', exp.id, { reason });
      paused.push(exp.id);
    }
    return paused;
  }

  /** Agents see progress and guardrail status, never interim results. The owner sees them, marked as interim. */
  view(actor, id) {
    const exp = this.get(id);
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
        maxDays: exp.design.maxDays, alpha: exp.design.alpha, power: exp.design.power,
      },
      rounds: this.h.store.all('round').filter(r => r.link && r.link.experiment === id).map(r => ({ id: r.id, question: r.question, state: r.state })),
    };
    if (exp.advice) out.advice = exp.advice;
    if (exp.approval) out.waitingFor = exp.approval;
    if (exp.rejected) out.rejected = exp.rejected;
    if (exp.pause) out.pause = exp.pause;
    if (exp.stop) out.stop = exp.stop;
    if (['running', 'paused'].includes(exp.status)) {
      out.progress = this.progress(exp);
      if (actor === OWNER) {
        out.interim = {
          warning: 'Interim numbers. Don’t decide on them: the test decides when the planned sample is reached.',
          rates: exp.variants.map(v => {
            const n = this.units(exp, v.id), x = exp.data[v.id].counts[m.name] || 0;
            return { version: v.id, units: n, rate: n ? +(x / n * 100).toFixed(2) : null };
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
