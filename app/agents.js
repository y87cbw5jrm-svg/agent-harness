/* The app's agents. Claude interviews the owner until they agree on a PvE; then three agents, ana, ben
   and cas, follow the harness's steps on their own: analysis, test design, sealed forecasts, tasks and
   the launch request. Every answer from Claude goes through the harness, which checks it with the same
   rules as the command line. An answer it refuses goes back to Claude once, with the reason.

   Nothing here talks to Claude itself. ask(input, options) does: sample.json in the artifact, a fake in
   the tests. The next step always follows from what is saved, so a run can stop anywhere and go on
   later. */
import { OWNER } from '../src/harness.js';
import { clean, money } from '../src/util.js';
import { normalizeDoc, toMarkdown, formatMetric, isRate } from '../src/pve.js';
import { LENSES } from '../src/lenses.js';
import { METHOD } from '../src/understand.js';
import { RULES } from '../src/rules.js';

export const TEAM = [
  { id: 'ana', role: 'the analyst', how: 'You work from evidence and keep what is known apart from what is guessed.' },
  { id: 'ben', role: 'the builder', how: 'You think about what customers see and do, and design tests that are cheap to run.' },
  { id: 'cas', role: 'the skeptic', how: 'You look for what could go wrong: costs, risks, rules, and the ways a test can mislead.' },
];
const ACTIVE = ['draft', 'awaiting_approval', 'running', 'paused'];
const COPY_RULES = new Set(['fake_urgency', 'urgency_minors', 'confirmshaming', 'pre_checked', 'sneaking', 'hidden_fees']);

/* ---------- app state, kept in the workspace beside the harness's own records ---------- */

export function appState(h) {
  return h.store.get('app', 'state') || { prompt: '', turns: [], draft: null, problems: [], ready: false, language: 'English', agreedAt: null, log: [], launch: {}, tasksFor: {} };
}

export function saveApp(h, app) {
  h.store.put('app', 'state', { ...app, log: app.log.slice(-200) }, h.now());
}

/** A new workspace for a business described in the owner's words. */
export function startBusiness(h, prompt) {
  const words = clean(prompt, 4000);
  if (!words) throw new Error('Describe the business first.');
  h.init(OWNER, { name: words.split(/[.!?\n]/)[0].slice(0, 80) || 'My business' });
  const app = appState(h);
  app.prompt = words;
  app.turns = [{ role: 'owner', text: words, at: h.now() }];
  saveApp(h, app);
  return app;
}

/* ---------- the interview ---------- */

const INTERVIEW = `You help the owner of a business write its programme of requirements (PvE, "programma van eisen" in Systems Engineering). Three AI agents will run parts of the business inside a harness that enforces this PvE: every task, experiment and euro must serve an item in it, binding items can't be broken, and only real-world data from the owner's own sources counts as progress, with profit as the gold standard.

Interview the owner, one short question at a time, until the PvE is clear enough to agree on. Ask what matters most first: what they sell and to whom, how people pay and how much, what must never happen (refunds, complaints, dishonest marketing, legal limits), the budget, what to improve first, and the numbers they know today (visitors, trials, buyers a day). When they don't know, offer a sensible default and say it is one. Never invent facts about their business.

The PvE has:
- requirements: binding. Each has text, a check (how anyone can tell it holds) and, where it can be counted, a metric limit.
- constraints: fixed limits, like the budget or the price. A metric where it is a number.
- preferences: what to improve among acceptable results. Each has a metric with a goal. The agents test these.
- direction: decisions the owner made in this interview, as a question and their answer.
- deliver: the deliverable, the audience and the outcome.

Metrics are counts the owner's data can give, in lowercase with underscores: visits, trial, paid, refunds, complaints, signup, order, payment, daily_spend.
- A limit: "refunds/paid <= 5%" (a rate: with "/" or "%") or "daily_spend <= 150" (an amount).
- A goal, for preferences only: "paid/trial: increase" or "refunds/paid: decrease".

Write in the owner's language. Keep your reply short: one question, or once the PvE is complete, two lines on what it says and the question whether they agree.`;

const DRAFT_SHAPE = `{"reply": "your next message to the owner", "ready": false, "language": "English",
 "pve": {"title": "...", "request": "the owner's request in a few sentences",
  "deliver": {"deliverable": "...", "audience": "...", "outcome": "..."},
  "direction": [{"label": "a question you asked", "value": "the owner's answer"}],
  "requirements": [{"text": "...", "check": "...", "metric": "refunds/paid <= 5%"}],
  "constraints": [{"text": "...", "metric": "daily_spend <= 150"}],
  "preferences": [{"text": "...", "metric": "paid/trial: increase"}],
  "howToCheck": "...", "currency": "EUR"}}`;

function interviewInput(app) {
  const head = [
    INTERVIEW,
    `Reply with only one JSON object:\n${DRAFT_SHAPE}\nAlways send the whole PvE as it stands, improved by the owner's last message. "ready" is true only when it has a deliverable, an audience, a requirement with a check, a budget constraint and a preference with a metric, and the owner hasn't asked for more changes. "language" is the language the owner writes in.`,
    `The PvE so far: ${app.draft ? JSON.stringify(app.draft) : 'nothing yet.'}`,
    app.problems.length ? `The harness can't accept the draft yet: ${app.problems.join(' ')} Fix that in this answer.` : '',
  ].filter(Boolean).join('\n\n');
  const turns = [{ role: 'user', content: head }];
  for (const t of app.turns.slice(-24)) {
    const role = t.role === 'owner' ? 'user' : 'assistant';
    /* Turns alternate: two of the same speaker in a row become one. */
    if (turns[turns.length - 1].role === role) turns[turns.length - 1].content += `\n\n${t.text}`;
    else turns.push({ role, content: t.text });
  }
  return turns;
}

const asItems = v => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []).map(x => (typeof x === 'string' ? { text: x } : x));

function coerceDraft(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  return {
    title: d.title, request: d.request, deliver: d.deliver, howToCheck: d.howToCheck,
    direction: asItems(d.direction).map(x => ({ label: x.label ?? x.question, value: x.value ?? x.answer })),
    requirements: asItems(d.requirements), constraints: asItems(d.constraints), preferences: asItems(d.preferences),
  };
}

/** The draft as the harness would store it, and what still stands in the way. */
export function checkDraft(draft) {
  if (!draft) return { doc: null, problems: ['There is no draft yet.'] };
  let doc;
  try {
    doc = normalizeDoc({ ...coerceDraft(draft), id: 'business', parent: null, kind: 'business' });
  } catch (e) {
    return { doc: null, problems: [e.message] };
  }
  const problems = [];
  if (!doc.deliver.deliverable) problems.push('Say what the business delivers.');
  if (!doc.requirements.length) problems.push('Add at least one requirement, with a check.');
  if (!doc.preferences.some(p => p.metric)) problems.push('Add a preference with a metric, like "paid/trial: increase": the agents need something to improve.');
  return { doc, problems };
}

/** One turn: the owner's message in, Claude's reply and the improved draft out. */
export async function interviewTurn(h, ask, message, { signal, onText } = {}) {
  const app = appState(h);
  if (app.agreedAt) throw new Error('This PvE is agreed. Reopen it to change it.');
  const text = clean(message, 4000);
  if (text) app.turns.push({ role: 'owner', text, at: h.now() });
  if (app.turns[app.turns.length - 1]?.role !== 'owner') throw new Error('Write your answer first.');
  const raw = await ask(interviewInput(app), { modelTier: 'default', cache: false, signal, onText });
  const answer = raw && typeof raw === 'object' ? raw : {};
  const reply = clean(answer.reply, 4000) || 'Could you tell me more?';
  app.turns.push({ role: 'claude', text: reply, at: h.now() });
  if (answer.pve && typeof answer.pve === 'object') app.draft = answer.pve;
  if (typeof answer.language === 'string' && answer.language.trim()) app.language = clean(answer.language, 40);
  app.problems = checkDraft(app.draft).problems;
  app.ready = !!answer.ready && !app.problems.length;
  saveApp(h, app);
  return app;
}

/** The owner agrees: the draft becomes the business PvE (a new version if there was one). */
export function agree(h) {
  const app = appState(h);
  const { doc, problems } = checkDraft(app.draft);
  if (problems.length) throw new Error(problems[0]);
  return h.store.tx(() => {
    const currency = clean(app.draft.currency, 3).toUpperCase();
    if (/^[A-Z]{3}$/.test(currency) && currency !== h.policy().currency) h.setPolicy(OWNER, { currency });
    const saved = h.pve.put(OWNER, doc, { note: 'Agreed with the owner in the interview' });
    h.store.put('meta', 'workspace', { ...h.workspace(), name: doc.title }, h.now());
    app.agreedAt = h.now();
    app.log.push({ at: h.now(), agent: 'owner', kind: 'pve', title: `You agreed on the PvE, version ${saved.version}`, summary: `${doc.requirements.length} requirements, ${doc.constraints.length} constraints, ${doc.preferences.length} preferences.` });
    saveApp(h, app);
    return saved;
  });
}

/** The owner wants changes: the interview goes on from the agreed PvE. */
export function reopen(h) {
  const app = appState(h);
  const pve = h.pve.root();
  app.agreedAt = null;
  if (pve) app.draft = { ...pve, currency: h.policy().currency };
  app.turns.push({ role: 'claude', text: 'What would you like to change?', at: h.now() });
  app.problems = checkDraft(app.draft).problems;
  app.ready = false;
  saveApp(h, app);
  return app;
}

/* ---------- what the agents know ---------- */

function preamble(h, id, app) {
  const me = TEAM.find(t => t.id === id);
  return `You are ${id}, ${me.role}, one of three AI agents (ana, ben and cas) that run parts of a business inside an agent harness. ${me.how}
The owner's programme of requirements (PvE) is the backbone: every task, experiment and euro serves an item in it, and binding items are never broken. Only real-world data from the owner's own sources counts as progress, and profit is the gold standard. You can't act outside the harness: you analyse, design tests, seal forecasts and plan work for the owner. Say what you don't know.
Write every text for people in ${app.language || 'English'}. Keep texts short: a sentence or two.`;
}

function known(h) {
  const lines = [];
  const sources = h.data.sources();
  if (!sources.length) lines.push('No real-world data yet: the owner hasn’t connected a data source.');
  else lines.push(`Data sources: ${sources.map(s => `${s.id} (${s.kind}: ${s.provides.join(', ')}; ${s.rows} rows)`).join('; ')}.`);
  const m = h.data.money({ days: 28 });
  if (m.measured) lines.push(`Profit in the last 28 days: ${money(m.profit, m.currency)} (in ${money(m.in, m.currency)}, out ${money(m.out, m.currency)}).`);
  for (const e of h.store.all('experiment')) lines.push(`${e.id} "${e.title}": ${e.status.replace('_', ' ')}${e.result ? `. ${e.result.summary}` : ''}`);
  return lines.join('\n');
}

const pveText = h => toMarkdown(h.pve.root());

function versionsText(exp) {
  return exp.variants.map((v, i) => `${v.id}${i ? '' : ' (control)'} ${v.name}: ${v.description}${v.copy ? ` Copy: "${v.copy}"` : ''}`).join('\n');
}

/* ---------- asking, and checking the answer with the harness ---------- */

const refusable = e => e && e.name === 'HarnessError' && ['invalid', 'not_found', 'conflict'].includes(e.code);

/** Asks, applies the answer through the harness, and on a refusal asks once more with the reason. */
async function askApply(ask, prompt, apply, ctx, tier = 'default') {
  const options = () => ({ modelTier: tier, cache: false, signal: ctx.signal, onText: ctx.onText });
  const raw = await ask(prompt, options());
  try {
    return apply(raw);
  } catch (e) {
    if (!refusable(e)) throw e;
    ctx.onStatus?.(`The harness refused the answer: ${e.message} Asking once more.`);
    const again = `${prompt}\n\nYour last answer was refused by the harness: ${e.message}\nYour last answer was: ${JSON.stringify(raw).slice(0, 8000)}\nSend the whole JSON object again, fixed.`;
    return apply(await ask(again, options()));
  }
}

const STRENGTHS = { none: 'none', weak: 'weak', low: 'weak', moderate: 'moderate', medium: 'moderate', strong: 'strong', high: 'strong' };

function coerceAnalysis(raw) {
  const a = raw && typeof raw === 'object' ? { ...raw } : {};
  if (Array.isArray(a.lenses)) a.lenses = Object.fromEntries(a.lenses.map(l => [l && (l.id || l.lens), l]));
  if (a.lenses && typeof a.lenses === 'object') {
    for (const [k, v] of Object.entries(a.lenses)) {
      if (typeof v === 'string') a.lenses[k] = { finding: v, evidence: 'none' };
      else if (v && typeof v === 'object') a.lenses[k] = { ...v, evidence: STRENGTHS[String(v.evidence || 'none').toLowerCase()] || v.evidence };
    }
  }
  if (Array.isArray(a.testOrder)) a.testOrder = { order: a.testOrder, why: a.testOrderWhy || '' };
  a.evidence = (Array.isArray(a.evidence) ? a.evidence : []).map(e => (e && typeof e === 'object' ? { ...e, strength: STRENGTHS[String(e.strength || 'weak').toLowerCase()] || e.strength } : e));
  return a;
}

const num = v => (typeof v === 'string' ? Number(v.replace(/[%\s]/g, '').replace(',', '.')) : v);

/* ---------- the steps ---------- */

/** What the agents do next, decided from what is saved. { kind: 'wait' } when they need the owner or data. */
export function nextStep(h) {
  const app = appState(h);
  const pve = h.pve.root();
  if (!pve || !app.agreedAt) return { kind: 'wait', why: 'pve' };
  if (h.stopped()) return { kind: 'wait', why: 'stopped' };
  if (TEAM.some(t => !h.agent(t.id))) return { kind: 'team' };
  const open = h.understand.findings({ open: true });
  if (open.length) return { kind: 'research', agent: 'ana', finding: open[0].id };
  const analyses = h.store.all('analysis');
  if (!analyses.length) return { kind: 'research', agent: 'ana' };
  const rounds = h.store.all('round');
  const r2 = rounds.find(r => r.state === 'round2');
  if (r2) return { kind: 'reveal', round: r2.id };
  const r1 = rounds.find(r => r.state === 'round1');
  if (r1) return { kind: 'forecast', round: r1.id };
  const exps = h.store.all('experiment');
  const roundOf = e => rounds.find(r => r.link && r.link.experiment === e.id);
  const unforecast = exps.find(e => e.status === 'draft' && !roundOf(e));
  if (unforecast) return { kind: 'forecast', experiment: unforecast.id };
  const forecast = e => ['answered', 'resolved'].includes(roundOf(e)?.state);
  const planned = exps.find(e => ACTIVE.includes(e.status) && forecast(e) && !app.tasksFor[e.id]);
  if (planned) return { kind: 'tasks', agent: 'cas', experiment: planned.id };
  const ready = exps.find(e => e.status === 'draft' && forecast(e) && !dataNeeds(h, e).missing && !app.launch[e.id]?.blocked);
  if (ready) return { kind: 'launch', agent: 'ben', experiment: ready.id };
  if (!exps.some(e => ACTIVE.includes(e.status))) {
    /* The latest analysis's explanations, in its test order. A design too weak to decide gets one more try. */
    const a = analyses[analyses.length - 1];
    const next = a.testOrder.order.find(id => {
      const mine = exps.filter(e => e.analysis === a.id && e.explanation === id);
      return mine.length < 2 && mine.every(e => e.status === 'underpowered');
    });
    if (next) return { kind: 'design', agent: 'ben', analysis: a.id, explanation: next };
    return { kind: 'wait', why: 'tested', analysis: a.id };
  }
  return { kind: 'wait', why: 'owner' };
}

/** The metrics no active source provides yet, for one experiment, and whether money is measured. */
export function dataNeeds(h, exp) {
  const active = h.store.all('source').filter(s => s.status === 'active');
  const provided = new Set(active.flatMap(s => s.provides));
  const metrics = h.experiments.metricsNeeded(exp).filter(m => !provided.has(m));
  const payments = h.policy().requireProfit && !active.some(s => s.kind === 'payments');
  return { metrics, payments, missing: metrics.length > 0 || payments };
}

const STEPS = {
  async team(h) {
    for (const t of TEAM) if (!h.agent(t.id)) h.addAgent(OWNER, t.id, { model: 'Claude' });
    return { agent: 'owner', title: 'Three agents joined: ana, ben and cas', summary: 'ana analyses, ben designs tests, cas looks for what could go wrong. They start at level 0: you approve every launch and every euro.' };
  },

  async research(h, ask, step, ctx) {
    const pve = h.pve.root();
    const f = step.finding ? h.understand.finding(step.finding) : null;
    const goal = pve.preferences.find(p => p.metric);
    const earlier = h.store.all('analysis');
    const lenses = LENSES.map(l => `  ${l.id} (${l.name}): ${l.aim}`).join('\n');
    const prompt = [
      preamble(h, 'ana', ctx.app),
      f ? `Task: a Wicked Problems analysis of this finding, before anyone acts on it.\n${f.id} (${f.kind}): ${f.summary}`
        : `Task: the first Wicked Problems analysis for this business. The decision it informs: what to test first to improve ${goal ? `business:${goal.id} "${goal.text}" (${formatMetric(goal.metric)})` : 'the preferences'} without breaking a requirement or constraint.`,
      `The PvE:\n${pveText(h)}`,
      `What is known:\n${known(h)}`,
      earlier.length ? `Earlier analyses:\n${earlier.map(a => `${a.id}: ${a.question} Conclusion: ${a.conclusion}`).join('\n')}` : '',
      `The method. Every step is required:\n${METHOD.map(m => `- ${m.step}: ${m.text}`).join('\n')}\nThe eight lenses, by id:\n${lenses}`,
      `Reply with only one JSON object:
{"title": "...", "question": "...", "situation": "...",
 "causeMap": [{"area": "...", "drivers": [{"name": "...", "causes": ["...", "..."]}]}],
 "lenses": {"lindy": {"finding": "...", "evidence": "weak"}, ...all eight lens ids...},
 "explanations": [{"id": "E1", "title": "...", "claim": "...", "observation": "something you would see only if this one is right", "test": "an A/B test the business can run on its own customers"}, {"id": "E2", ...}],
 "testOrder": {"order": ["E2", "E1"], "why": "..."},
 "scale": "...", "overturn": "...", "conclusion": "...",
 "evidence": [{"claim": "...", "source": "...", "kind": "exp", "strength": "weak"}]}
Evidence strength is none, weak, moderate or strong; evidence kind is data, past, doc or exp (experience only). Without real data, say so: most evidence is then weak or none. Give two to four explanations.`,
    ].filter(Boolean).join('\n\n');
    const a = await askApply(ask, prompt, raw => h.understand.save('ana', { ...coerceAnalysis(raw), finding: f ? f.id : undefined, pve: pve.id }), ctx);
    return { agent: 'ana', title: `ana analysed: ${a.question}`, summary: a.conclusion, ref: a.id };
  },

  async design(h, ask, step, ctx) {
    const pve = h.pve.root();
    const a = h.understand.get(step.analysis);
    const t = h.understand.tests(a.id).tests.find(x => x.explanation === step.explanation);
    const weak = h.store.all('experiment').filter(e => e.analysis === a.id && e.explanation === step.explanation);
    const prefs = pve.preferences.filter(p => p.metric).map(p => `${p.id}: ${p.text} (${formatMetric(p.metric)})`);
    const guards = h.pve.bindingFor(pve.id).filter(b => isRate(b.item.metric)).map(b => `${b.ref} ${formatMetric(b.item.metric)}`);
    const prompt = [
      preamble(h, 'ben', ctx.app),
      `Task: design one A/B test of explanation ${t.explanation} from ana's analysis ${a.id}, for the owner to run on real customers.\n${t.title}: ${t.claim}\nOnly this explanation predicts: ${t.observation}\nTest idea: ${t.test}`,
      weak.length ? `Your earlier design of it can't reach a decision: ${weak.map(e => e.advice).filter(Boolean).join(' ')} Make the change bolder, or test higher in the funnel where more people pass.` : '',
      `The PvE:\n${pveText(h)}`,
      `What is known:\n${known(h)}`,
      `The objective is one of these preferences; its metric is what the test improves:\n${prefs.join('\n')}\nEvery binding rate in the PvE guards the test on its own: ${guards.join(', ') || 'none'}.`,
      `Rules:
- Two versions. The first is the control: what runs now or, for a new business, the plainest honest version.
- Copy is what customers read. Honest: no false urgency or scarcity, no shaming the way to say no, the full price shown.
- The numbers are your best estimates from the PvE and what the owner said. Say in the hypothesis which ones are guesses.
- baseline: the objective's rate today, in percent (4 means 4%).
- mde: the smallest change worth detecting, in percentage points (2 means from 4% to 6%).
- dailyTraffic: units that reach the test each day, counted the way the objective counts them (for paid/trial: trials a day).
- maxDays: 28 at most, unless the owner said otherwise.`,
      `Reply with only one JSON object:
{"title": "...", "hypothesis": "If ..., then ..., because ...", "objective": "P1",
 "variants": [{"name": "Control", "description": "what it is", "copy": "what customers read"}, {"name": "...", "description": "...", "copy": "..."}],
 "baseline": 4, "mde": 2, "dailyTraffic": 40, "maxDays": 28}`,
    ].filter(Boolean).join('\n\n');
    const v = await askApply(ask, prompt, raw => {
      const d = raw && typeof raw === 'object' ? raw : {};
      return h.experiments.design('ben', {
        ...d, baseline: num(d.baseline), mde: num(d.mde), dailyTraffic: num(d.dailyTraffic), maxDays: d.maxDays == null ? undefined : Math.round(num(d.maxDays)),
        objective: String(d.objective || '').replace(/^business:/, ''), pve: pve.id, analysis: a.id, explanation: t.explanation,
      });
    }, ctx);
    return {
      agent: 'ben', title: `ben designed ${v.id}: ${v.title}`, ref: v.id,
      summary: v.status === 'underpowered' ? v.advice : `${v.versions.length} versions, ${v.design.perVersion.toLocaleString('en-US')} units each: about ${v.design.days} days at ${v.design.dailyTraffic} a day.`,
    };
  },

  async forecast(h, ask, step, ctx) {
    let roundId = step.round;
    if (!roundId) {
      const exp = h.experiments.get(step.experiment);
      const b = exp.variants[1];
      roundId = h.meeting.open('ben', { question: `Will "${exp.title}" end with version B (${b.name}) as the winner?`.slice(0, 300), context: exp.hypothesis, experiment: exp.id, resolvesWhen: `winner:${b.id}` }).id;
    }
    const round = h.meeting.get(roundId);
    const exp = round.link ? h.experiments.get(round.link.experiment) : null;
    const view = exp ? h.experiments.view('ben', exp.id) : null;
    const sealed = [];
    for (const id of round.invited) {
      if (h.store.get('estimate', `${roundId}:${id}`)) continue;
      ctx.onStatus?.(`${id} seals a forecast…`);
      const prompt = [
        preamble(h, id, ctx.app),
        'Task: seal your forecast in a Meeting round. Nobody sees it until everyone has sealed; then every argument is shown without names, and everyone seals once more.',
        `Question: ${round.question}`,
        exp ? `The test: ${exp.title} (${exp.id}). Hypothesis: ${exp.hypothesis}\n${versionsText(exp)}\nObjective ${view.objective.ref} ${view.objective.metric}. Guardrails: ${view.guardrails.map(g => g.metric).join(', ') || 'none'}. It needs ${view.design.perVersion.toLocaleString('en-US')} units per version: about ${view.design.days} days at ${view.design.dailyTraffic} a day.
B only wins if it beats A on the objective with confidence, breaks no guardrail and makes no less profit per unit than A. Without measured profit nothing wins.` : round.context,
        `What is known:\n${known(h)}`,
        'You are scored with the Brier score of your probability against what happens. Overconfidence costs more than caution, and your track record decides how much you may do alone.',
        'Reply with only one JSON object: {"probability": 30, "reason": "one line, under 200 characters", "evidence": {"kind": "exp", "source": "where it comes from"}}\nprobability is 0 to 100. Evidence kinds: data (a result or data), past (a past outcome), doc (a document), exp (experience only).',
      ].join('\n\n');
      const r = await askApply(ask, prompt, raw => {
        const d = raw && typeof raw === 'object' ? raw : {};
        const ev = d.evidence && typeof d.evidence === 'object' ? { kind: String(d.evidence.kind || 'exp').toLowerCase(), source: d.evidence.source } : { kind: 'exp' };
        h.meeting.estimate(id, roundId, { probability: num(d.probability), reason: String(d.reason || '').slice(0, 240), evidence: ev });
        return num(d.probability);
      }, ctx);
      sealed.push(`${id} ${r}%`);
    }
    return { agent: 'team', title: `Forecasts sealed${exp ? ` for ${exp.id}` : ''}: ${round.question}`, summary: `${sealed.join(', ')}. Nobody saw the others before sealing.`, ref: roundId };
  },

  async reveal(h, ask, step, ctx) {
    const round = h.meeting.get(step.round);
    const done = [];
    for (const id of round.invited) {
      const mine = h.store.get('estimate', `${round.id}:${id}`);
      if (!mine || mine.r2) continue;
      ctx.onStatus?.(`${id} reads the others' arguments…`);
      const v = h.meeting.view(id, round.id);
      const prompt = [
        preamble(h, id, ctx.app),
        `Task: round 2 of the Meeting round "${round.question}". Everyone has sealed round 1; here are all the arguments, without names.`,
        `Yours: ${v.yours.round1.probability}%, "${v.yours.round1.reason}" (id ${v.yours.round1.id})`,
        `All of round 1:\n${v.round1.map(e => `- id ${e.id}: ${e.probability}%, "${e.reason}"${e.evidence ? ` (evidence: ${e.evidence.kind}${e.evidence.source ? `, ${e.evidence.source}` : ''})` : ''}`).join('\n')}`,
        v.minority ? `The strongest minority argument: ${v.minority.probability}%, "${v.minority.reason}" (id ${v.minority.id})` : '',
        `Seal your second estimate. Change it only for a reason. Say which other argument moved you most, by its id, or "none".\nReply with only one JSON object: {"probability": 30, "moved": "none"}`,
      ].filter(Boolean).join('\n\n');
      const p = await askApply(ask, prompt, raw => {
        const d = raw && typeof raw === 'object' ? raw : {};
        const moved = String(d.moved ?? 'none').trim();
        h.meeting.reestimate(id, round.id, { probability: num(d.probability), moved: moved === v.yours.round1.id ? 'none' : moved || 'none' });
        return num(d.probability);
      }, ctx, 'quick');
      done.push(`${id} ${p}%`);
    }
    const after = h.meeting.get(round.id);
    const answer = after.answer ? ` The group's answer: ${(after.answer.round1 * 100).toFixed(0)}% before the reveal, ${(after.answer.round2 * 100).toFixed(0)}% after.` : '';
    return { agent: 'team', title: `Round 2, after the reveal: ${round.question}`, summary: `${done.join(', ')}.${answer}`, ref: round.id };
  },

  async tasks(h, ask, step, ctx) {
    const exp = h.experiments.get(step.experiment);
    const pve = h.pve.root();
    const metrics = h.experiments.metricsNeeded(exp);
    const prompt = [
      preamble(h, 'cas', ctx.app),
      `Task: plan the real-world work that ${exp.id} "${exp.title}" needs before and while it runs. The agents can't act outside this harness yet, so every task is for the owner or a person they choose. Every task serves an item in the PvE.`,
      `The test:\n${versionsText(exp)}\nIt counts: ${metrics.join(', ')}, per version and per day, and money per person.`,
      'Think of: building version B; showing each person the same version every time (the harness assigns a version to every person id, so the owner can look ids up in the app); counting what the test needs per version and day; and bringing those numbers into the harness, with payments per person. Name what could go wrong.',
      `The PvE:\n${pveText(h)}`,
      'Reply with only one JSON object: {"tasks": [{"title": "...", "plan": "short steps", "serves": ["business:R1"]}]}\nTwo to four tasks. serves lists the PvE items each task serves, like business:R1, business:C1 or business:P1.',
    ].join('\n\n');
    const made = await askApply(ask, prompt, raw => h.store.tx(() => {
      const list = Array.isArray(raw) ? raw : raw && Array.isArray(raw.tasks) ? raw.tasks : [];
      if (!list.length) throw Object.assign(new Error('Give the tasks as {"tasks": [...]}.'), { name: 'HarnessError', code: 'invalid' });
      return list.slice(0, 6).map(t => h.tasks.create('cas', {
        pve: pve.id, title: t && t.title, plan: t && t.plan,
        serves: (Array.isArray(t && t.serves) ? t.serves : [t && t.serves]).filter(Boolean).map(s => (String(s).includes(':') ? String(s) : `${pve.id}:${s}`)),
      }));
    }), ctx, 'quick');
    ctx.app.tasksFor[exp.id] = made.map(t => t.id);
    return { agent: 'cas', title: `cas planned the work for ${exp.id}`, summary: made.map(t => t.title).join(' · '), ref: exp.id };
  },

  async launch(h, ask, step, ctx) {
    const exp = h.experiments.get(step.experiment);
    const prompt = [
      preamble(h, 'ben', ctx.app),
      `Task: ask to launch ${exp.id} "${exp.title}". The launch checks block dark patterns, and at your level the owner approves every launch. Declare honestly how the test reaches customers.`,
      `The versions:\n${versionsText(exp)}`,
      `The launch rules:\n${RULES.map(([code, kind, text]) => `- ${code} (${kind === 'block' ? 'blocks' : 'needs the owner'}): ${text}`).join('\n')}`,
      `Budget: the PvE's constraints apply.\nReply with only one JSON object:
{"dailySpend": 0, "tracking": {"cookies": false, "consent": false, "marketingEmail": false, "emailOptIn": false},
 "audience": {"minorsPossible": false}, "ai": {"customerFacing": false, "disclosure": ""},
 "cancellation": "same_way", "fees": {"shown": true}}
dailySpend is extra ad money a day for this test, in ${h.policy().currency}; 0 if none.`,
    ].join('\n\n');
    let details = null;
    let r = await askApply(ask, prompt, raw => {
      details = raw && typeof raw === 'object' ? { ...raw, dailySpend: num(raw.dailySpend) || 0 } : {};
      return h.experiments.launch('ben', exp.id, details);
    }, ctx, 'quick');
    if (r.blocked && (r.rules || []).some(c => COPY_RULES.has(c))) {
      ctx.onStatus?.('The launch checks blocked the copy. ben rewrites it…');
      await askApply(ask, `${prompt}\n\nThe launch checks blocked it:\n${r.blocked.join('\n')}\nRewrite the versions so they pass, keeping what each version tests. Reply with only one JSON object: {"variants": [{"name": "...", "description": "...", "copy": "..."}]} with all ${exp.variants.length} versions, in order.`,
        raw => h.experiments.revise('ben', exp.id, { variants: raw && raw.variants }), ctx, 'quick');
      r = h.experiments.launch('ben', exp.id, details);
    }
    if (r.blocked) {
      ctx.app.launch[exp.id] = { blocked: r.blocked, at: h.now() };
      return { agent: 'ben', title: `ben couldn't launch ${exp.id}`, summary: r.blocked.join(' '), ref: exp.id, problem: true };
    }
    ctx.app.launch[exp.id] = { at: h.now(), waiting: r.waiting || null };
    if (r.waiting) return { agent: 'ben', title: `ben asks you to approve the launch of ${exp.id}`, summary: r.reasons.join(' '), ref: r.waiting };
    return { agent: 'ben', title: `ben launched ${exp.id}`, summary: 'It runs now. Bring in real data as it comes.', ref: exp.id };
  },
};

/** Runs one step. Returns the entry it adds to the log. */
export async function runStep(h, ask, step, ctx = {}) {
  const app = appState(h);
  const entry = await STEPS[step.kind](h, ask, step, { ...ctx, app });
  const done = { at: h.now(), kind: step.kind, ...entry };
  app.log.push(done);
  saveApp(h, app);
  return done;
}

/** Runs steps until the agents need the owner or data, the owner stops them, or max steps are done. */
export async function run(h, ask, { signal, max = 10, onStep, onStatus, onText, save } = {}) {
  const done = [];
  for (let i = 0; i < max; i++) {
    if (signal?.aborted) break;
    const step = nextStep(h);
    if (step.kind === 'wait') return { done, waiting: step };
    onStatus?.(describe(step));
    const entry = await runStep(h, ask, step, { signal, onStatus, onText });
    done.push(entry);
    await save?.();
    onStep?.(entry);
  }
  return { done, waiting: nextStep(h) };
}

/** A line for the step that is about to run. */
export function describe(step) {
  switch (step.kind) {
    case 'team': return 'Adding the agents…';
    case 'research': return step.finding ? `ana analyses ${step.finding}…` : 'ana works out what to test first…';
    case 'design': return `ben designs a test of ${step.explanation}…`;
    case 'forecast': return 'The agents seal their forecasts…';
    case 'reveal': return 'The agents read each other’s arguments and seal again…';
    case 'tasks': return 'cas plans the real-world work…';
    case 'launch': return `ben asks to launch ${step.experiment}…`;
    default: return '';
  }
}

/** Lets ben try a blocked launch again, after the owner changed something. */
export function retryLaunch(h, id) {
  const app = appState(h);
  delete app.launch[id];
  saveApp(h, app);
}

/** The draft or the agreed PvE, readable even when the harness can't accept it yet. */
export function looseDoc(draft) {
  const d = coerceDraft(draft);
  const metric = m => (m && typeof m === 'object' ? formatMetric(m) : clean(m, 120));
  const items = (list, prefix) => list.map((x, i) => ({ id: clean(x.id, 6) || `${prefix}${i + 1}`, text: clean(x.text, 1000), check: clean(x.check, 1000), metric: metric(x.metric) }));
  const deliver = d.deliver && typeof d.deliver === 'object' ? d.deliver : {};
  return {
    title: clean(d.title, 200), request: clean(d.request, 2000),
    deliver: { deliverable: clean(deliver.deliverable, 500), audience: clean(deliver.audience, 500), outcome: clean(deliver.outcome, 1000) },
    direction: d.direction.map(x => ({ label: clean(x.label, 300), value: clean(x.value, 2000) })).filter(x => x.label || x.value),
    requirements: items(d.requirements, 'R'), constraints: items(d.constraints, 'C'), preferences: items(d.preferences, 'P'),
    howToCheck: clean(d.howToCheck, 2000),
  };
}

/** What waits for the owner, most urgent first. */
export function todo(h) {
  const out = [];
  for (const a of h.approvals.list({ status: 'pending' })) out.push({ kind: 'approval', id: a.id, text: a.summary, reasons: a.reasons, by: a.requestedBy });
  const exps = h.store.all('experiment');
  const app = appState(h);
  for (const e of exps.filter(x => x.status === 'draft')) {
    const n = dataNeeds(h, e);
    if (n.missing) out.push({ kind: 'data', id: e.id, text: `Connect your data for ${e.id} "${e.title}"`, metrics: n.metrics, payments: n.payments });
    else if (app.launch[e.id]?.blocked) out.push({ kind: 'blocked', id: e.id, text: `ben couldn't launch ${e.id} "${e.title}"`, reasons: app.launch[e.id].blocked });
  }
  for (const e of exps.filter(x => x.status === 'running')) out.push({ kind: 'running', id: e.id, text: `${e.id} "${e.title}" runs: bring in its real data as it comes` });
  for (const t of h.tasks.list({ status: 'open' })) out.push({ kind: 'task', id: t.id, text: t.title, plan: t.plan, serves: t.serves, by: t.by });
  return out;
}
