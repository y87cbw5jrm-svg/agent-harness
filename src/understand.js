/* Understanding a problem before acting on it, with the techniques of Wicked Problems:
   a cause map on three levels, the eight lenses, competing explanations that each predict something
   the others don't, a test order, effects at scale and what would overturn the conclusion.
   Findings (results and surprises) start this step; its explanations become tests. */
import { need, clean, list, OWNER } from './util.js';
import { LENSES } from './lenses.js';

export const STRENGTH = ['none', 'weak', 'moderate', 'strong'];
const EVIDENCE = ['data', 'past', 'doc', 'exp'];

export const METHOD = [
  { step: 'question', text: 'The decision this analysis must inform, as a question.' },
  { step: 'causeMap', text: 'Causes on three levels: area → driver → underlying causes.' },
  { step: 'lenses', text: 'All eight lenses. Each gets a finding and the strength of its evidence (none, weak, moderate, strong). "Not relevant, because …" is a valid finding.' },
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

  save(actor, input = {}) {
    this.h.requireActor(actor);
    const a = validate(input);
    return this.h.store.tx(() => {
      if (a.finding) this.finding(a.finding);
      if (a.pve) this.h.pve.get(a.pve);
      if (a.revises) this.get(a.revises);
      a.id = `wp-${this.h.store.next('analysis')}`;
      a.by = actor;
      a.createdAt = this.h.now();
      this.h.store.insert('analysis', a.id, a, a.createdAt);
      if (a.finding) {
        const f = this.finding(a.finding);
        f.analyses = [...(f.analyses || []), a.id];
        this.h.store.put('finding', f.id, f, a.createdAt);
        if (f.kind === 'growth' && actor === OWNER) this.h.growth.researched(f, a);
      }
      this.h.log(actor, 'understand.saved', a.id, { question: a.question, explanations: a.explanations.length, finding: a.finding || null });
      if (actor === OWNER) return a;
      if (a.revises) this.h.meeting.supersede('analysis', a.revises, `${a.id} revises ${a.revises}, so a new meeting reviews that.`);
      const round = this.h.meeting.convene('analysis', a.id);
      return { ...a, meeting: round.id, note: `Every agent gives its opinion and findings on ${a.id} in ${round.id}. It counts once that meeting clears.` };
    });
  }

  /** What a meeting on an analysis is about. */
  forMeeting(id) {
    const a = this.get(id);
    return {
      by: a.by,
      question: `Can the team act on ${a.id}? It asks: ${a.question}`,
      context: `Conclusion: ${a.conclusion}${a.finding ? ` It answers ${a.finding}.` : ''}`,
    };
  }

  /** An agent's analysis counts once its meeting clears: the growth it researched may get its fund. */
  cleared(id) {
    const a = this.get(id);
    if (!a.finding) return null;
    const f = this.finding(a.finding);
    return f.kind === 'growth' ? this.h.growth.researched(f, a) : null;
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
    return this.h.store.all('finding').filter(f => !open || !(f.analyses && f.analyses.length));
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
  need(!missing.length, `Look through all eight lenses. Missing: ${missing.map(l => `${l.id} (${l.name})`).join(', ')}. "Not relevant, because …" counts.`);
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
