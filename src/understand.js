/* Understanding a problem before acting on it, with the techniques of Wicked Problems:
   a cause map on three levels, the nine lenses, competing explanations that each predict something
   the others don't, a test order, effects at scale and what would overturn the conclusion.
   Findings (results and surprises) start this step; its explanations become tests. */
import { need, clean, list, OWNER, TEAM } from './util.js';
import { LENSES } from './lenses.js';
import { aimText } from './beachhead.js';

export const STRENGTH = ['none', 'weak', 'moderate', 'strong'];
const EVIDENCE = ['data', 'past', 'doc', 'exp'];

export const METHOD = [
  { step: 'question', text: 'The decision this analysis must inform, as a question.' },
  { step: 'causeMap', text: 'Causes on three levels: area → driver → underlying causes.' },
  { step: 'lenses', text: 'Every lens. Each gets a finding and the strength of its evidence (none, weak, moderate, strong). "Not relevant, because …" is a valid finding.' },
  { step: 'cycles', text: 'Optional: loops that keep the problem going, with a check for each.' },
  { step: 'explanations', text: 'At least two competing explanations. Each has a claim, an observation you would see only if it is the right one, and a test.' },
  { step: 'testOrder', text: 'The order to test them in, and why: what is cheapest, what would change the decision most, and what must hold before a later test makes sense.' },
  { step: 'scale', text: 'What changes when everyone does it, or at full scale. A gain for one group can be a cost for the next.' },
  { step: 'overturn', text: 'What would overturn the conclusion.' },
  { step: 'conclusion', text: 'A provisional verdict. It stays provisional until the tests are run.' },
];

export class Understand {
  constructor(h) { this.h = h; }

  guide() {
    return {
      method: METHOD,
      lenses: LENSES,
      evidenceStrength: STRENGTH,
      note: 'Save the analysis with understand_save. Its explanations, in test order, become the next experiments.',
    };
  }

  get(id) {
    const a = this.h.store.get('analysis', id);
    need(a, `There is no analysis "${id}".`, 'not_found');
    return a;
  }

  list() {
    return this.h.store.all('analysis').map(a => ({
      id: a.id, question: a.question, by: a.by, finding: a.finding || null,
      explanations: a.explanations.length, conclusion: a.conclusion, createdAt: a.createdAt,
    }));
  }

  /** The owner saves an analysis directly. An agent's analysis is its draft in the team's meeting on the
      question (meeting.js): the team's pick becomes the team's analysis. An analysis that answers a
      finding goes to the meeting on that finding. */
  save(actor, input = {}) {
    this.h.requireActor(actor);
    if (actor !== OWNER) {
      const subject = clean(input && input.finding, 40);
      if (subject) this.finding(subject);
      return this.h.meeting.submit(actor, 'analysis', subject, input);
    }
    return this.h.store.tx(() => this.insert(this.check(input), OWNER));
  }

  /** An analysis, checked: every step of the method is there, and what it refers to exists. In the
      meeting on a finding, it answers that finding. */
  check(input = {}, subject = '') {
    const a = validate(subject ? { ...input, finding: subject } : input);
    if (a.finding) this.finding(a.finding);
    if (a.pve) this.h.pve.get(a.pve);
    if (a.revises) this.get(a.revises);
    return a;
  }

  insert(a, by) {
    a = { ...a, id: `wp-${this.h.store.next('analysis')}`, by, createdAt: this.h.now() };
    this.h.store.insert('analysis', a.id, a, a.createdAt);
    if (a.finding) {
      const f = this.finding(a.finding);
      f.analyses = [...(f.analyses || []), a.id];
      this.h.store.put('finding', f.id, f, a.createdAt);
      /* The research is done: a growth it answers may get its fund. */
      if (f.kind === 'growth') this.h.growth.researched(f, a);
    }
    this.h.log(by, 'understand.saved', a.id, { question: a.question, explanations: a.explanations.length, finding: a.finding || null });
    return a;
  }

  /** The team's meeting picked this analysis: it becomes the team's. */
  adopt(d) {
    const a = this.insert(d, TEAM);
    return { kind: 'analysis', id: a.id, note: `${a.id}: ${a.conclusion}` };
  }

  /** What the team's meeting on an analysis decides: the open question, or a finding to answer. */
  forMeeting(subject) {
    if (subject) {
      const f = this.finding(subject);
      return { question: `What explains ${f.id}, and what should the team test first?`, context: f.summary };
    }
    const open = this.findings({ open: true }), beach = this.h.made.aimed();
    return {
      question: 'What is going on in the business, and what should the team test first?',
      context: (beach ? `The team captures one small group first (${beach.id}). ${aimText(beach, this.h.policy().currency, this.h.now())} Look at it the way these people live through it. ${this.h.made.fitting(beach)} ` : '') + (open.length ? `Open findings: ${open.slice(-5).map(f => `${f.id} (${f.kind}): ${f.summary}`).join(' ')}` : 'No open findings yet.'),
    };
  }

  /** The explanations in test order, as hypotheses for experiments. */
  tests(id) {
    const a = this.get(id);
    return {
      analysis: a.id,
      why: a.testOrder.why,
      tests: a.testOrder.order.map((eid, i) => {
        const e = a.explanations.find(x => x.id === eid);
        return {
          position: i + 1, explanation: e.id, title: e.title, claim: e.claim,
          observation: e.observation, test: e.test,
          hypothesis: `If ${lower(e.claim)}, then ${lower(e.observation)}.`,
        };
      }),
    };
  }

  /* ---- findings: results, guardrail stops, organic growth and observations that call for analysis ---- */

  addFinding(actor, { kind = 'observation', summary, refs, experiment, data } = {}) {
    if (actor !== 'system') this.h.requireActor(actor);
    summary = clean(summary, 1000);
    need(summary, 'A finding needs a summary.');
    need(['observation', 'result', 'guardrail', 'growth'].includes(kind), 'A finding is an observation, result, guardrail or growth.');
    need(kind !== 'growth' || actor === 'system', 'Growth is flagged by the harness, from the owner’s data. Report what you noticed as an observation.', 'forbidden');
    const refList = list(refs).map(r => clean(r, 80)).filter(Boolean);
    for (const r of refList) need(this.h.pve.resolve(r), `${r} doesn't exist.`, 'not_found');
    const id = `finding-${this.h.store.next('finding')}`;
    const f = { id, kind, summary, refs: refList, experiment: experiment || null, data: data || null, by: actor, createdAt: this.h.now(), analyses: [] };
    this.h.store.insert('finding', id, f, f.createdAt);
    this.h.log(actor, 'finding.added', id, { kind, summary });
    return f;
  }

  finding(id) {
    const f = this.h.store.get('finding', id);
    need(f, `There is no finding "${id}".`, 'not_found');
    return f;
  }

  findings({ open } = {}) {
    return this.h.store.all('finding').filter(f => !open || !(f.passed || (f.analyses && f.analyses.length)));
  }

  /* ---- as a step of the workflow (workflow.js) ---- */

  /** What there is to analyse now: the oldest open finding, or the business itself while nothing was
      analysed yet. null when there is nothing. growth: only what organic growth asks for. */
  work({ growth = false } = {}) {
    const f = this.findings({ open: true }).find(x => !growth || x.kind === 'growth');
    if (f) return { subject: f.id };
    return !growth && !this.h.store.all('analysis').length ? { subject: '' } : null;
  }

  /** A finding nobody has to analyse any more. It stays, for everyone to read. */
  pass(id) {
    this.h.store.put('finding', id, { ...this.finding(id), passed: this.h.now() }, this.h.now());
  }

  /** The step came into the workflow. The newest finding is worth an analysis, which reads all results
      anyway; the ones before it have had their time. */
  plugged() {
    for (const f of this.findings({ open: true }).filter(x => x.kind !== 'growth').slice(0, -1)) this.pass(f.id);
  }
}

function lower(s) {
  const t = s.replace(/[.!?]+$/, '');
  return /^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
}

function req(value, message, max = 2000) {
  const v = clean(value, max);
  need(v, message);
  return v;
}

/** Checks that every step of the method is there. Returns a clean copy. */
export function validate(input) {
  need(input && typeof input === 'object', 'An analysis must be an object.');
  const a = {
    title: clean(input.title, 200),
    question: req(input.question, 'State the decision this analysis must inform, as a question.', 300),
    situation: clean(input.situation, 3000),
    finding: clean(input.finding, 40) || null,
    pve: clean(input.pve, 40) || null,
    revises: clean(input.revises, 40) || null,
  };

  const areas = list(input.causeMap);
  need(areas.length, 'The cause map needs at least one area, each with drivers, each with underlying causes.');
  a.causeMap = areas.map(area => {
    need(area && typeof area === 'object', 'Each cause map area is an object: { area, drivers: [{ name, causes: [...] }] }.');
    const name = req(area.area, 'Each cause map entry needs an area.', 200);
    const drivers = list(area.drivers);
    need(drivers.length, `Area "${name}" needs at least one driver.`);
    return {
      area: name,
      drivers: drivers.map(d => {
        const dn = req(d && d.name, `Each driver in "${name}" needs a name.`, 200);
        const causes = list(d.causes).map(c => clean(c, 300)).filter(Boolean);
        need(causes.length, `Driver "${dn}" needs at least one underlying cause.`);
        return { name: dn, causes, note: clean(d.note, 1000) };
      }),
    };
  });

  const lenses = input.lenses && typeof input.lenses === 'object' ? input.lenses : {};
  const missing = LENSES.filter(l => !(lenses[l.id] && clean(lenses[l.id].finding)));
  need(!missing.length, `Look through every lens. Missing: ${missing.map(l => `${l.id} (${l.name})`).join(', ')}. "Not relevant, because …" counts.`);
  a.lenses = {};
  for (const l of LENSES) {
    const v = lenses[l.id];
    const strength = v.evidence || 'none';
    need(STRENGTH.includes(strength), `Evidence for ${l.id} is one of: ${STRENGTH.join(', ')}.`);
    a.lenses[l.id] = { finding: clean(v.finding, 1500), evidence: strength };
  }

  a.cycles = list(input.cycles).map(c => {
    const nodes = list(c && c.nodes).map(n => clean(n, 120)).filter(Boolean);
    need(nodes.length >= 2, 'A cycle needs at least two steps that lead back to the first.');
    return { nodes, explanation: clean(c.explanation, 1000), check: req(c.check, 'Each cycle needs a check.', 1000) };
  });

  const explanations = list(input.explanations);
  need(explanations.length >= 2, 'Give at least two competing explanations.');
  const ids = new Set();
  let n = 0;
  a.explanations = explanations.map(e => {
    need(e && typeof e === 'object', 'Each explanation is an object: { title, claim, observation, test }.');
    const id = clean(e.id, 10) || `E${++n}`;
    need(/^E\d+$/.test(id), 'Explanation ids look like E1.');
    need(!ids.has(id), `${id} appears twice.`);
    ids.add(id);
    return {
      id,
      title: req(e.title, `${id} needs a short title.`, 120),
      claim: req(e.claim, `${id} needs a claim.`, 600),
      observation: req(e.observation, `${id} needs an observation you would see only if it is the right explanation.`, 600),
      test: req(e.test, `${id} needs a test.`, 600),
    };
  });
  const seen = new Map();
  for (const e of a.explanations) {
    const key = e.observation.toLowerCase().replace(/\s+/g, ' ');
    need(!seen.has(key), `${e.id} and ${seen.get(key)} predict the same observation, so a test couldn't tell them apart.`);
    seen.set(key, e.id);
  }

  const order = list(input.testOrder && input.testOrder.order).map(String);
  need(order.length === a.explanations.length && order.every(id => ids.has(id)) && new Set(order).size === order.length,
    `testOrder.order lists every explanation once: ${[...ids].join(', ')}.`);
  a.testOrder = { order, why: req(input.testOrder.why, 'Say why the tests go in this order.', 1000) };

  a.scale = req(input.scale, 'Say what changes at scale, or when everyone does the same.', 1500);
  a.overturn = req(input.overturn, 'Say what would overturn the conclusion.', 1000);
  a.conclusion = req(input.conclusion, 'Give a provisional conclusion.', 1000);
  a.evidence = list(input.evidence).map(e => {
    const kind = clean(e && e.kind, 10) || 'exp';
    need(EVIDENCE.includes(kind), `Evidence kind is one of: ${EVIDENCE.join(', ')}.`);
    const strength = clean(e.strength, 10) || 'weak';
    need(STRENGTH.includes(strength), `Evidence strength is one of: ${STRENGTH.join(', ')}.`);
    return { claim: req(e.claim, 'Each piece of evidence supports a claim.', 600), source: clean(e.source, 300), kind, strength };
  });
  return a;
}
