/* The app's agents. Claude interviews the owner until they agree on a PvE; then three agents, ana, ben
   and cas, follow the harness's steps on their own: analysis, test design, tasks and the launch request.
   Every analysis and test design goes to a meeting of all three before it counts: each seals an opinion
   and findings (and, on a test design, a forecast) before seeing the others', then everything is shown
   without names and each seals again. If most of the others object, the author redoes the work, twice at
   most, and then the owner decides. Otherwise the author answers every finding, and the work counts.
   Every answer from Claude goes through the harness, which checks it with the same rules as the command
   line. An answer it refuses goes back to Claude once, with the reason.

   Nothing here talks to Claude itself. ask(input, options) does: sample.json in the artifact, a fake in
   the tests. The next step always follows from what is saved, so a run can stop anywhere and go on
   later. */
import { OWNER } from '../src/harness.js';
import { clean, money, opinions, plural, and, HarnessError } from '../src/util.js';
import { normalizeDoc, toMarkdown, formatMetric, isRate } from '../src/pve.js';
import { LENSES } from '../src/lenses.js';
import { METHOD } from '../src/understand.js';
import { RULES } from '../src/rules.js';
import { WORK, EVIDENCE_KINDS } from '../src/meeting.js';

export const TEAM = [
  { id: 'ana', role: 'the analyst', how: 'You work from evidence and keep what is known apart from what is guessed.' },
  { id: 'ben', role: 'the builder', how: 'You think about what customers see and do, and design tests that are cheap to run.' },
  { id: 'cas', role: 'the skeptic', how: 'You look for what could go wrong: costs, risks, rules, and the ways a test can mislead.' },
];
const ACTIVE = ['draft', 'awaiting_approval', 'running', 'paused'];
const COPY_RULES = new Set(['fake_urgency', 'urgency_minors', 'confirmshaming', 'pre_checked', 'sneaking', 'hidden_fees']);
/* How often an author redoes work that most of the others objected to, before the owner decides. */
export const REDOS = 2;
/* How often ben rewrites copy that the launch checks blocked, before the owner decides. */
const REWRITES = 2;
const STANCE = { support: 'for', change: 'for after changes', object: 'against' };

/* ---------- app state, kept in the workspace beside the harness's own records ---------- */

export function appState(h) {
  const app = h.store.get('app', 'state') || { prompt: '', turns: [], draft: null, problems: [], ready: false, language: 'English', agreedAt: null, log: [], launch: {}, tasksFor: {} };
  if (!app.retries) app.retries = {};
  return app;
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
The owner's programme of requirements (PvE) is the backbone: every task, experiment and euro serves an item in it, and binding items are never broken. Only real-world data from the owner's own sources counts as progress, and profit is the gold standard. Every analysis and test design goes to a meeting of all three agents before it counts. You can't act outside the harness: you analyse, design tests, give your opinion and findings in meetings, seal forecasts and plan work for the owner. Say what you don't know.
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

/** The work a meeting is about, in full, for the agents who review it. */
function workText(h, round) {
  const w = round.work;
  if (w && w.kind === 'analysis') {
    const a = h.understand.get(w.id);
    return [
      `${a.id}${a.title ? `, "${a.title}"` : ''}. Question: ${a.question}`,
      a.situation ? `Situation: ${a.situation}` : '',
      `Cause map: ${a.causeMap.map(c => `${c.area}: ${c.drivers.map(d => `${d.name} (${d.causes.join('; ')})`).join(', ')}`).join(' | ')}`,
      `The eight lenses:\n${Object.entries(a.lenses).map(([k, v]) => `- ${k}: ${v.finding} (evidence: ${v.evidence})`).join('\n')}`,
      `Competing explanations:\n${a.explanations.map(e => `- ${e.id} ${e.title}: ${e.claim}. Only this one predicts: ${e.observation}. Test: ${e.test}`).join('\n')}`,
      `Test order: ${a.testOrder.order.join(', ')}. Why: ${a.testOrder.why}`,
      `At scale: ${a.scale}`, `What would overturn it: ${a.overturn}`, `Conclusion, for now: ${a.conclusion}`,
      (a.evidence || []).length ? `Evidence: ${a.evidence.map(e => `${e.claim} (${e.kind || 'exp'}, ${e.strength || 'weak'})`).join('; ')}` : '',
    ].filter(Boolean).join('\n');
  }
  if (w && w.kind === 'experiment') {
    const exp = h.experiments.get(w.id);
    const v = h.experiments.view(OWNER, exp.id);
    return `${exp.id} "${exp.title}", revision ${exp.revision || 1}. Hypothesis: ${exp.hypothesis}
${versionsText(exp)}
Objective ${v.objective.ref} ${v.objective.metric}. Guardrails: ${v.guardrails.map(g => g.metric).join(', ') || 'none'}. It needs ${v.design.perVersion.toLocaleString('en-US')} units per version: about ${v.design.days} days at ${v.design.dailyTraffic} a day.${exp.analysis ? ` It tests ${exp.explanation} of ${exp.analysis}.` : ''}`;
  }
  return [round.question, round.context].filter(Boolean).join('\n');
}

/** "the analysis wp-1", "the test design exp-1", or the question of a plain forecast. */
const about = round => (round.work ? `the ${WORK[round.work.kind]} ${round.work.id}` : `"${round.question}"`);

/* ---------- asking, and checking the answer with the harness ---------- */

const refusable = e => e && e.name === 'HarnessError' && ['invalid', 'not_found', 'conflict'].includes(e.code);

/** One AbortController for each call, which the run's Stop aborts too. */
function linked(signal) {
  const c = new AbortController();
  if (signal) {
    if (signal.aborted) c.abort();
    else signal.addEventListener('abort', () => c.abort(), { once: true });
  }
  return c.signal;
}

/** Asks, applies the answer through the harness, and on a refusal asks once more with the reason. */
async function askApply(ask, prompt, apply, ctx, tier = 'default') {
  const options = () => ({ modelTier: tier, cache: false, signal: linked(ctx.signal), onText: ctx.onText });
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

/** Asks every agent in ids at once, each answer going through the harness as it comes in. When one
    fails or the owner stops the run, the answers that came in are kept; then the failure is thrown. */
async function together(ids, ctx, one) {
  const texts = {};
  const show = () => ctx.onText?.({ text: ids.filter(id => texts[id]).map(id => `${id}:\n${texts[id]}`).join('\n\n') });
  const results = await Promise.allSettled(ids.map(id => one(id, { ...ctx, onText: ({ text }) => { texts[id] = text; show(); } })));
  const failed = results.filter(r => r.status === 'rejected').map(r => r.reason);
  if (failed.length) throw failed.find(e => e?.code !== 'cancelled') || failed[0];
  return results.map(r => r.value);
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
const evidenceOf = raw => (raw && typeof raw === 'object'
  ? { kind: String(raw.kind || 'exp').toLowerCase() in EVIDENCE_KINDS ? String(raw.kind || 'exp').toLowerCase() : 'exp', source: raw.source }
  : { kind: 'exp' });

/** A sealed entry as the harness takes it. A finding's PvE item is kept only if it exists. */
function sealOf(h, raw, round) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const pve = h.pve.root();
  const out = { reason: clean(d.reason, 240) };
  if (round.work) {
    out.stance = String(d.stance ?? d.opinion ?? '').toLowerCase().trim();
    out.findings = (Array.isArray(d.findings) ? d.findings : []).slice(0, 6).map(f => {
      const x = typeof f === 'string' ? { text: f } : f && typeof f === 'object' ? f : {};
      const ref = x.ref ? (String(x.ref).includes(':') ? String(x.ref) : `${pve.id}:${x.ref}`) : null;
      return { text: x.text, importance: String(x.importance || 'minor').toLowerCase() === 'major' ? 'major' : 'minor', ...(ref && h.pve.resolve(ref) ? { ref } : {}) };
    }).filter(f => clean(f.text));
  }
  if (round.forecast !== false) {
    out.probability = num(d.probability);
    out.evidence = evidenceOf(d.evidence);
  }
  return out;
}

/* ---------- meetings ---------- */

function sealPrompt(h, id, round, app) {
  const w = round.work;
  const forecast = round.forecast !== false;
  const what = round.link ? (round.link.resolvesWhen === 'no_winner' ? 'no version wins' : `version ${round.link.resolvesWhen.slice(7)} wins`) : 'the answer is yes';
  const scoring = `B only wins if it beats A on the objective with confidence, breaks no guardrail and makes no less profit per unit than A; without measured profit nothing wins. You are scored with the Brier score of your probability against what happens: overconfidence costs more than caution, and your track record decides how much you may do alone.`;
  if (!w) {
    return [
      preamble(h, id, app),
      'Task: seal your forecast in a meeting round. Nobody sees it until everyone has sealed; then every argument is shown without names, and everyone seals once more.',
      `Question: ${round.question}`, round.context || '',
      `What is known:\n${known(h)}`, scoring,
      'Reply with only one JSON object: {"probability": 30, "reason": "one line, under 200 characters", "evidence": {"kind": "exp", "source": "where it comes from"}}\nprobability is 0 to 100. Evidence kinds: data (a result or data), past (a past outcome), doc (a document), exp (experience only).',
    ].filter(Boolean).join('\n\n');
  }
  const mine = w.by === id;
  return [
    preamble(h, id, app),
    `Task: round 1 of the meeting on the ${WORK[w.kind]} ${w.id}, by ${mine ? 'you' : w.by}. Every piece of work an agent hands in goes to a meeting of all three before it counts. Each of you seals an opinion and findings before seeing anyone else's; then everything is shown without names, and everyone seals once more. If more than half of the others object, the work stops until its author redoes it or the owner overrules them; otherwise the author answers every finding.${mine ? ' It is your own work: say honestly what you think of it now. The verdict counts only the others.' : ''}`,
    `The question: ${round.question}`,
    `The work:\n${workText(h, round)}`,
    `The PvE:\n${pveText(h)}`,
    `What is known:\n${known(h)}`,
    'Your opinion: "support" (go ahead as it is), "change" (go ahead, after the changes your findings name) or "object" (don\'t go ahead: it breaks the PvE, misleads, or can\'t answer its question). Findings: what the author should answer, each "major" (it matters for whether the work should go ahead) or "minor", with the PvE item it concerns, like business:R1, if there is one. At most four. No findings is fine when you have none; don\'t repeat the work back.',
    forecast ? `Also seal your forecast: the probability, 0 to 100, that ${what}. ${scoring}` : '',
    `Reply with only one JSON object:\n{"stance": "support", "reason": "one line, under 200 characters", "findings": [{"text": "...", "importance": "minor", "ref": "business:R1"}]${forecast ? ', "probability": 30, "evidence": {"kind": "exp", "source": "where it comes from"}' : ''}}${forecast ? '\nEvidence kinds: data (a result or data), past (a past outcome), doc (a document), exp (experience only).' : ''}`,
  ].filter(Boolean).join('\n\n');
}

function entryLine(e) {
  const parts = [e.stance ? STANCE[e.stance] : null, e.probability != null ? `${e.probability}%` : null].filter(Boolean).join(', ');
  return `- entry ${e.id}${e.author ? ' (the author)' : ''}: ${parts ? `${parts}: ` : ''}"${e.reason}"${e.evidence ? ` (evidence: ${e.evidence.kind}${e.evidence.source ? `, ${e.evidence.source}` : ''})` : ''}`;
}

function resealPrompt(h, id, round, app) {
  const v = h.meeting.view(id, round.id);
  const w = round.work;
  const y = v.yours.round1;
  const forecast = v.forecast;
  const findings = v.findings || [];
  return [
    preamble(h, id, app),
    w ? `Task: round 2 of the meeting on the ${WORK[w.kind]} ${w.id}${w.by === id ? ', your own work' : `, by ${w.by}`}. Everyone has sealed round 1; here is all of it, without names.`
      : `Task: round 2 of the meeting round "${round.question}". Everyone has sealed round 1; here are all the arguments, without names.`,
    w ? `The question: ${round.question}` : '',
    `Yours: entry ${y.id}: ${[y.stance ? STANCE[y.stance] : null, y.probability != null ? `${y.probability}%` : null].filter(Boolean).join(', ')}, "${y.reason}"`,
    `All of round 1:\n${v.round1.map(entryLine).join('\n')}`,
    w ? (findings.length ? `All findings:\n${findings.map(f => `- finding ${f.id} (${f.importance}${f.from === y.id ? ', yours' : ''}${f.ref ? `, ${f.ref}` : ''}): ${f.text}`).join('\n')}` : 'Nobody had findings.') : '',
    v.minority ? `The strongest minority view: entry ${v.minority.id}, "${v.minority.reason}"` : '',
    w ? `Seal your final opinion: support, change or object. Change it only for a reason. Name the findings of others you agree with, by id, and the entry that moved you most, by id, or "none".${forecast ? ' Seal your forecast again too.' : ''}\nReply with only one JSON object: {"stance": "support", "agree": [], "moved": "none"${forecast ? ', "probability": 30' : ''}}`
      : 'Seal your second estimate. Change it only for a reason. Say which other argument moved you most, by its id, or "none".\nReply with only one JSON object: {"probability": 30, "moved": "none"}',
  ].filter(Boolean).join('\n\n');
}

function answerPrompt(h, id, round, app) {
  const v = h.meeting.view(id, round.id);
  const w = round.work;
  const left = (v.findings || []).filter(f => !f.byAuthor && !f.answer);
  const exp = w.kind === 'experiment' ? h.experiments.get(w.id) : null;
  return [
    preamble(h, id, app),
    `Task: answer the findings of the others on your ${WORK[w.kind]} ${w.id}. The meeting is over: ${opinions(v.review.opinions)}, of ${plural(v.review.reviewers, 'other agent')}. Before your work counts, answer every finding: "changed" (you change the work for it: say what) or "kept" (it stays as it is: say why, briefly and honestly).`,
    `The work:\n${workText(h, round)}`,
    `The findings to answer:\n${left.map(f => `- finding ${f.id} (${f.importance}${f.ref ? `, ${f.ref}` : ''}${f.agreed ? `, ${plural(f.agreed, 'other agrees', 'others agree')}` : ''}): ${f.text}`).join('\n')}`,
    exp ? `If you change the test for a finding, send the revised hypothesis and all ${exp.variants.length} versions in "revise", in order: the same meeting goes on, and its forecasts stay. Leave "revise" out if the test stays as it is. Copy stays honest: no false urgency or scarcity, no shaming, the full price shown.`
      : w.kind === 'analysis' ? 'The analysis itself stays as it was saved: a "changed" answer says what changes in how the team acts on it. The test design that follows reads your answers.' : '',
    `Reply with only one JSON object: {"answers": [${left.map(f => `{"finding": "${f.id}", "action": "kept", "note": "..."}`).join(', ')}]${exp ? ', "revise": {"hypothesis": "...", "variants": [{"name": "...", "description": "...", "copy": "..."}]}' : ''}}`,
  ].filter(Boolean).join('\n\n');
}

/** What the others said in a meeting, for the author who redoes the work. */
function heardText(h, round) {
  const v = h.meeting.view(round.work.by, round.id);
  return [
    `All opinions, without names:\n${v.round1.map(entryLine).join('\n')}`,
    (v.findings || []).length ? `Findings:\n${v.findings.map(f => `- ${f.importance}${f.byAuthor ? ', yours' : ''}${f.agreed ? `, ${plural(f.agreed, 'agrees', 'agree')}` : ''}: ${f.text}`).join('\n')}` : '',
  ].filter(Boolean).join('\n');
}

/** The analyses an analysis revises, newest first: wp-3, wp-2, wp-1. */
function chain(h, id) {
  const out = [];
  for (let a = h.store.get('analysis', id); a && !out.includes(a.id); a = a.revises ? h.store.get('analysis', a.revises) : null) out.push(a.id);
  return out;
}

const redoKey = (h, round) => (round.work.kind === 'analysis' ? `analysis:${chain(h, round.work.id).pop()}` : `${round.work.kind}:${round.work.id}`);

/** How often this work was blocked, its earlier versions included. */
function timesBlocked(h, round) {
  const w = round.work;
  const ids = new Set(w.kind === 'analysis' ? chain(h, w.id) : [w.id]);
  return h.store.all('round').filter(r => r.work && r.work.kind === w.kind && ids.has(r.work.id) && r.review && r.review.status === 'blocked').length;
}

function redoLeft(h, app, round) {
  if (round.work.kind !== 'analysis' && round.work.kind !== 'experiment') return false;
  return timesBlocked(h, round) <= REDOS + (app.retries[redoKey(h, round)] || 0);
}

/** Opinions in a few words, leaving out the ones nobody gave: "2 for, 1 against". */
const stances = t => Object.entries(STANCE).filter(([k]) => t[k]).map(([k, word]) => `${t[k]} ${word}`).join(', ') || 'no opinions';

/** A meeting's verdict in a sentence, for the log. */
function verdictText(v) {
  const r = v.review;
  if (!r) return v.answer ? `The group's forecast: ${v.answer.round1}% before the reveal, ${v.answer.round2}% after.` : '';
  const { by, id } = v.work;
  const forecast = v.answer ? ` The forecast that B wins: ${v.answer.round1}% before the reveal, ${v.answer.round2}% after.` : '';
  if (r.status === 'blocked') return `Blocked: ${r.opinions.object} of the ${plural(r.reviewers, 'other agent')} object.${forecast}`;
  if (r.status === 'overruled') return `The owner overruled the objections: ${r.note}${forecast}`;
  const others = r.reviewers ? `The others: ${stances(r.opinions)}.` : 'Nobody else took part.';
  if (r.status === 'answers') return `${others} ${by} answers ${plural(r.toAnswer, 'finding')} before ${id} counts.${forecast}`;
  return `${others} ${id} counts now.${forecast}`;
}

/* ---------- the steps ---------- */

/** What the agents do next, decided from what is saved. { kind: 'wait' } when they need the owner or data. */
export function nextStep(h) {
  const app = appState(h);
  const pve = h.pve.root();
  if (!pve || !app.agreedAt) return { kind: 'wait', why: 'pve' };
  if (h.stopped()) return { kind: 'wait', why: 'stopped' };
  if (TEAM.some(t => !h.agent(t.id))) return { kind: 'team' };
  const rounds = h.store.all('round');
  const active = new Set(h.activeAgents().map(a => a.id));
  /* Meetings first: seal, seal again, answer the findings. */
  for (const r of rounds) {
    if (r.state === 'round1' && h.meeting.waitingOn(r).length) return { kind: 'seal', round: r.id, about: about(r) };
    if (r.state === 'round2' && h.meeting.waitingOn(r).length) return { kind: 'reseal', round: r.id, about: about(r) };
    if (r.state === 'answered' && r.review && r.review.status === 'answers' && active.has(r.work.by)) return { kind: 'answer', round: r.id, agent: r.work.by, about: about(r) };
  }
  /* Work most of the others objected to: its author redoes it, then the owner decides. */
  for (const r of rounds) {
    if (r.state !== 'answered' || !r.review || r.review.status !== 'blocked' || r.work.by === OWNER) continue;
    if (!active.has(r.work.by) || !redoLeft(h, app, r)) return { kind: 'wait', why: 'blocked', round: r.id };
    if (r.work.kind === 'analysis') return { kind: 'research', agent: r.work.by, revises: r.work.id, round: r.id };
    return { kind: 'revise', agent: r.work.by, round: r.id, experiment: r.work.id };
  }
  const open = h.understand.findings({ open: true });
  if (open.length) return { kind: 'research', agent: 'ana', finding: open[0].id };
  const analyses = h.store.all('analysis');
  if (!analyses.length) return { kind: 'research', agent: 'ana' };
  const exps = h.store.all('experiment');
  /* Work saved before meetings had none: it gets one now. */
  const latest = analyses[analyses.length - 1];
  if (latest.by !== OWNER && !h.meeting.last('analysis', latest.id)) return { kind: 'convene', work: 'analysis', id: latest.id };
  const unreviewed = exps.find(e => h.experiments.reviewed(e) && !h.meeting.last('experiment', e.id));
  if (unreviewed) return { kind: 'convene', work: 'experiment', id: unreviewed.id };
  const cleared = (kind, id) => h.meeting.check(kind, id, { open: false }).ok;
  const planned = exps.find(e => ACTIVE.includes(e.status) && cleared('experiment', e.id) && !app.tasksFor[e.id]);
  if (planned) return { kind: 'tasks', agent: 'cas', experiment: planned.id };
  const ready = exps.find(e => e.status === 'draft' && cleared('experiment', e.id) && !dataNeeds(h, e).missing && !app.launch[e.id]?.blocked);
  if (ready) return { kind: 'launch', agent: 'ben', experiment: ready.id };
  if (!exps.some(e => ACTIVE.includes(e.status))) {
    if (!cleared('analysis', latest.id)) return { kind: 'wait', why: 'owner' };
    /* The latest analysis's explanations, in its test order. A design too weak to decide gets one more try. */
    const next = latest.testOrder.order.find(id => {
      const mine = exps.filter(e => e.analysis === latest.id && e.explanation === id);
      return mine.length < 2 && mine.every(e => e.status === 'underpowered');
    });
    if (next) return { kind: 'design', agent: 'ben', analysis: latest.id, explanation: next };
    return { kind: 'wait', why: 'tested', analysis: latest.id };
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
    return { agent: 'owner', title: 'Three agents joined: ana, ben and cas', summary: 'ana analyses, ben designs tests, cas looks for what could go wrong. Every analysis and test design goes to a meeting of all three. They start at level 0: you approve every launch and every euro.' };
  },

  async research(h, ask, step, ctx) {
    const pve = h.pve.root();
    const prev = step.revises ? h.understand.get(step.revises) : null;
    const blocked = step.round ? h.meeting.get(step.round) : null;
    const findingId = step.finding || (prev && prev.finding) || null;
    const f = findingId ? h.understand.finding(findingId) : null;
    const goal = pve.preferences.find(p => p.metric);
    const earlier = h.store.all('analysis').filter(a => !prev || a.id !== prev.id);
    const lenses = LENSES.map(l => `  ${l.id} (${l.name}): ${l.aim}`).join('\n');
    const author = step.agent || 'ana';
    const prompt = [
      preamble(h, author, ctx.app),
      f ? `Task: a Wicked Problems analysis of this finding, before anyone acts on it.\n${f.id} (${f.kind}): ${f.summary}`
        : `Task: the first Wicked Problems analysis for this business. The decision it informs: what to test first to improve ${goal ? `business:${goal.id} "${goal.text}" (${formatMetric(goal.metric)})` : 'the preferences'} without breaking a requirement or constraint.`,
      prev ? `Your earlier analysis ${prev.id} was blocked in its meeting (${blocked.id}): ${verdictText(h.meeting.view(OWNER, blocked.id))} Write a new analysis that answers what they said; it replaces ${prev.id}.\nYour earlier conclusion: ${prev.conclusion}\n${heardText(h, blocked)}` : '',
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
    const a = await askApply(ask, prompt, raw => h.understand.save(author, { ...coerceAnalysis(raw), finding: f ? f.id : undefined, pve: pve.id, ...(prev ? { revises: prev.id } : {}) }), ctx);
    return {
      agent: author, ref: a.id,
      title: prev ? `${author} redid the analysis: ${a.id} replaces ${prev.id}` : `${author} analysed: ${a.question}`,
      summary: `${a.conclusion}${a.meeting ? ` Next, all three give their opinion in ${a.meeting}.` : ''}`,
    };
  },

  async convene(h, ask, step) {
    const r = h.meeting.convene(step.work, step.id);
    return { agent: 'team', title: `${step.id} goes to a meeting`, summary: `It was saved before every piece of work had a meeting. All three give their opinion in ${r.id} before it counts.`, ref: r.id };
  },

  async seal(h, ask, step, ctx) {
    const round = h.meeting.get(step.round);
    const ids = h.meeting.waitingOn(round);
    ctx.onStatus?.(`${and(ids)} ${ids.length === 1 ? 'seals' : 'seal'} ${round.work ? 'an opinion and findings' : 'a forecast'} on ${about(round)}…`);
    await together(ids, ctx, (id, c) => askApply(ask, sealPrompt(h, id, round, ctx.app), raw => h.meeting.seal(id, round.id, sealOf(h, raw, round)), c));
    const v = h.meeting.view(OWNER, round.id);
    const revealed = v.round1 || [];
    const tally = Object.entries(STANCE).map(([k, word]) => [revealed.filter(e => e.stance === k).length, word]).filter(([n]) => n).map(([n, word]) => `${n} ${word}`).join(', ');
    const findings = v.findings || [];
    const majors = findings.filter(f => f.importance === 'major').length;
    const summary = revealed.length
      ? [round.work ? `Opinions: ${tally}. ${findings.length ? `${plural(findings.length, 'finding')}${majors ? `, ${majors} major` : ''}.` : 'No findings.'}` : '',
        v.spread ? `Forecasts: ${revealed.map(e => `${e.probability}%`).join(', ')}.` : '', 'Nobody saw the others before sealing; now everyone sees everything, without names.'].filter(Boolean).join(' ')
      : `${v.sealedRound1} of ${v.invited} sealed. Nobody sees anything until everyone has.`;
    return { agent: 'team', title: `Round 1 on ${about(round)}: opinions and findings sealed`, summary, ref: round.id };
  },

  async reseal(h, ask, step, ctx) {
    const round = h.meeting.get(step.round);
    const ids = h.meeting.waitingOn(round);
    ctx.onStatus?.(`${and(ids)} ${ids.length === 1 ? 'reads' : 'read'} everything and ${ids.length === 1 ? 'seals' : 'seal'} round 2 on ${about(round)}…`);
    await together(ids, ctx, (id, c) => {
      /* Naming your own entry or finding, or one that isn't there, is dropped rather than refused. */
      const seen = h.meeting.view(id, round.id);
      const mine = seen.yours.round1.id;
      const entries = new Set(seen.round1.map(e => e.id).filter(e => e !== mine));
      const theirs = new Set((seen.findings || []).filter(f => f.from !== mine).map(f => f.id));
      return askApply(ask, resealPrompt(h, id, round, ctx.app), raw => {
        const d = raw && typeof raw === 'object' ? raw : {};
        const moved = String(d.moved ?? 'none').trim();
        const out = { moved: entries.has(moved) ? moved : 'none' };
        if (round.work) {
          if (d.stance != null && d.stance !== '') out.stance = String(d.stance).toLowerCase().trim();
          out.agree = [...new Set((Array.isArray(d.agree) ? d.agree : []).map(String))].filter(f => theirs.has(f));
        }
        if (round.forecast !== false) out.probability = num(d.probability);
        return h.meeting.reseal(id, round.id, out);
      }, c, 'quick');
    });
    const v = h.meeting.view(OWNER, round.id);
    return { agent: 'team', title: `Round 2 on ${about(round)}, after the reveal`, summary: v.state === 'round2' ? `${v.sealedRound2} of ${v.sealedRound1} sealed again.` : verdictText(v), ref: round.id };
  },

  async answer(h, ask, step, ctx) {
    const round = h.meeting.get(step.round);
    const w = round.work;
    const r = await askApply(ask, answerPrompt(h, w.by, round, ctx.app), raw => h.store.tx(() => {
      const d = raw && typeof raw === 'object' ? raw : {};
      const rev = d.revise && typeof d.revise === 'object' ? d.revise : null;
      if (w.kind === 'experiment' && rev && (Array.isArray(rev.variants) || clean(rev.hypothesis))) {
        h.experiments.revise(w.by, w.id, { variants: Array.isArray(rev.variants) ? rev.variants : undefined, hypothesis: clean(rev.hypothesis) || undefined });
      }
      const answers = (Array.isArray(d.answers) ? d.answers : []).map(a => ({ finding: String(a && a.finding || ''), action: String(a && a.action || '').toLowerCase().trim(), note: a && a.note }));
      const view = h.meeting.answer(w.by, round.id, { answers });
      if (view.review.status === 'answers') {
        const left = (view.findings || []).filter(f => !f.byAuthor && !f.answer).map(f => f.id);
        throw new HarnessError('invalid', `Answer every finding. Still to answer: ${left.join(', ')}.`);
      }
      return view;
    }), ctx);
    const given = (r.findings || []).filter(f => f.answer && !f.byAuthor);
    const changed = given.filter(f => f.answer.action === 'changed').length;
    const kept = given.length - changed;
    const revision = w.kind === 'experiment' ? h.experiments.get(w.id).revision : null;
    return {
      agent: w.by, ref: round.id,
      title: `${w.by} answered the findings on ${about(round)}`,
      summary: `${[changed ? `Changed the work for ${plural(changed, 'finding')}` : '', kept ? `${changed ? 'kept' : 'Kept'} it as it was for ${plural(kept, 'finding')}, saying why` : ''].filter(Boolean).join(' and ')}. ${w.id} counts now${revision > (w.revision || 1) ? `, as revision ${revision}` : ''}.`,
    };
  },

  async design(h, ask, step, ctx) {
    const pve = h.pve.root();
    const a = h.understand.get(step.analysis);
    const t = h.understand.tests(a.id).tests.find(x => x.explanation === step.explanation);
    const weak = h.store.all('experiment').filter(e => e.analysis === a.id && e.explanation === step.explanation);
    const prefs = pve.preferences.filter(p => p.metric).map(p => `${p.id}: ${p.text} (${formatMetric(p.metric)})`);
    const guards = h.pve.bindingFor(pve.id).filter(b => isRate(b.item.metric)).map(b => `${b.ref} ${formatMetric(b.item.metric)}`);
    const met = h.meeting.about('analysis', a.id);
    const heard = met && met.revealedAt ? h.meeting.view(OWNER, met.id).findings || [] : [];
    const prompt = [
      preamble(h, 'ben', ctx.app),
      `Task: design one A/B test of explanation ${t.explanation} from ${a.by}'s analysis ${a.id}, for the owner to run on real customers.\n${t.title}: ${t.claim}\nOnly this explanation predicts: ${t.observation}\nTest idea: ${t.test}`,
      heard.length ? `What the team found in the meeting on ${a.id}, and ${a.by}'s answers:\n${heard.map(f => `- ${f.importance}: ${f.text}${f.answer ? ` (${a.by}: ${f.answer.action}, ${f.answer.note})` : ''}`).join('\n')}` : '',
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
- maxDays: 28 at most, unless the owner said otherwise.
- All three agents review the design in a meeting, and seal their forecasts there, before it can launch.`,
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
      summary: v.status === 'underpowered' ? v.advice : `${v.versions.length} versions, ${v.design.perVersion.toLocaleString('en-US')} units each: about ${v.design.days} days at ${v.design.dailyTraffic} a day.${v.meeting ? ` Next, all three give their opinion and forecast in ${v.meeting.id}.` : ''}`,
    };
  },

  async revise(h, ask, step, ctx) {
    const round = h.meeting.get(step.round);
    const exp = h.experiments.get(round.work.id);
    const by = round.work.by;
    const prompt = [
      preamble(h, by, ctx.app),
      `Task: revise your test design ${exp.id}. Its meeting (${round.id}) blocked it: ${verdictText(h.meeting.view(OWNER, round.id))} Change what they object to and keep what the test is about. A new meeting reviews the revision.`,
      `The design:\n${workText(h, round)}`,
      heardText(h, round),
      `The PvE:\n${pveText(h)}`,
      'Copy is what customers read. Honest: no false urgency or scarcity, no shaming the way to say no, the full price shown.',
      `Reply with only one JSON object: {"hypothesis": "...", "variants": [{"name": "...", "description": "...", "copy": "..."}]} with all ${exp.variants.length} versions, in order.`,
    ].join('\n\n');
    const v = await askApply(ask, prompt, raw => {
      const d = raw && typeof raw === 'object' ? raw : {};
      return h.experiments.revise(by, exp.id, { variants: Array.isArray(d.variants) ? d.variants : undefined, hypothesis: clean(d.hypothesis) || undefined });
    }, ctx);
    return { agent: by, title: `${by} revised ${exp.id} after its meeting blocked it`, summary: `Revision ${v.revision}: ${v.hypothesis}${v.meeting ? ` A new meeting, ${v.meeting.id}, reviews it.` : ''}`, ref: exp.id };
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
      if (!list.length) throw new HarnessError('invalid', 'Give the tasks as {"tasks": [...]}.');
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
      `Task: ask to launch ${exp.id} "${exp.title}". Its meeting has cleared it. The launch checks block dark patterns, and at your level the owner approves every launch. Declare honestly how the test reaches customers.`,
      `The versions:\n${versionsText(exp)}`,
      `The launch rules:\n${RULES.map(([code, kind, text]) => `- ${code} (${kind === 'block' ? 'blocks' : 'needs the owner'}): ${text}`).join('\n')}`,
      `Budget: the PvE's constraints apply.\nReply with only one JSON object:
{"dailySpend": 0, "tracking": {"cookies": false, "consent": false, "marketingEmail": false, "emailOptIn": false},
 "audience": {"minorsPossible": false}, "ai": {"customerFacing": false, "disclosure": ""},
 "cancellation": "same_way", "fees": {"shown": true}}
dailySpend is extra ad money a day for this test, in ${h.policy().currency}; 0 if none.`,
    ].join('\n\n');
    let details = null;
    const r = await askApply(ask, prompt, raw => {
      details = raw && typeof raw === 'object' ? { ...raw, dailySpend: num(raw.dailySpend) || 0 } : {};
      return h.experiments.launch('ben', exp.id, details);
    }, ctx, 'quick');
    const state = ctx.app.launch[exp.id] || {};
    if (r.blocked && (r.rules || []).some(c => COPY_RULES.has(c)) && (state.rewrites || 0) < REWRITES) {
      ctx.onStatus?.('The launch checks blocked the copy. ben rewrites it…');
      const v = await askApply(ask, `${prompt}\n\nThe launch checks blocked it:\n${r.blocked.join('\n')}\nRewrite the versions so they pass, keeping what each version tests. Reply with only one JSON object: {"variants": [{"name": "...", "description": "...", "copy": "..."}]} with all ${exp.variants.length} versions, in order.`,
        raw => {
          if (!Array.isArray(raw && raw.variants)) throw new HarnessError('invalid', `Send all ${exp.variants.length} versions as {"variants": [...]}.`);
          return h.experiments.revise('ben', exp.id, { variants: raw.variants });
        }, ctx, 'quick');
      ctx.app.launch[exp.id] = { rewrites: (state.rewrites || 0) + 1, at: h.now() };
      return { agent: 'ben', title: `ben rewrote the copy of ${exp.id}: the launch checks blocked it`, summary: `${r.blocked.join(' ')} Revision ${v.revision} goes to a new meeting${v.meeting ? `, ${v.meeting.id},` : ''} before it can launch.`, ref: exp.id, problem: true };
    }
    if (r.blocked) {
      ctx.app.launch[exp.id] = { ...state, blocked: r.blocked, at: h.now() };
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
export async function run(h, ask, { signal, max = 20, onStep, onStatus, onText, save } = {}) {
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
    case 'research': return step.revises ? `${step.agent} redoes the analysis ${step.revises}…` : step.finding ? `ana analyses ${step.finding}…` : 'ana works out what to test first…';
    case 'convene': return `${step.id} goes to a meeting…`;
    case 'seal': return `The agents give their opinion and findings on ${step.about}…`;
    case 'reseal': return `Round 2 on ${step.about}: the agents read everything and seal again…`;
    case 'answer': return `${step.agent} answers the findings on ${step.about}…`;
    case 'design': return `ben designs a test of ${step.explanation}…`;
    case 'revise': return `${step.agent} revises ${step.experiment} after its meeting blocked it…`;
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

/** Lets the author redo blocked work once more. */
export function retryWork(h, roundId) {
  const app = appState(h);
  const key = redoKey(h, h.meeting.get(roundId));
  app.retries[key] = (app.retries[key] || 0) + 1;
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
  const app = appState(h);
  for (const r of h.store.all('round')) {
    if (r.state !== 'answered' || !r.review || r.review.status !== 'blocked' || r.work.by === OWNER || redoLeft(h, app, r)) continue;
    const v = h.meeting.view(OWNER, r.id);
    out.push({
      kind: 'meeting', id: r.id, by: r.work.by, work: r.work,
      text: `The agents blocked ${about(r)}: ${r.review.tally.object} of the ${plural(r.review.reviewers, 'other agent')} object`,
      reasons: [...new Set([...(v.round1 || []).filter(e => e.stance === 'object').map(e => e.reason), ...(v.findings || []).filter(f => f.importance === 'major' && !f.byAuthor).map(f => f.text)])],
      tries: timesBlocked(h, r),
    });
  }
  for (const a of h.approvals.list({ status: 'pending' })) out.push({ kind: 'approval', id: a.id, text: a.summary, reasons: a.reasons, by: a.requestedBy });
  const exps = h.store.all('experiment');
  /* A draft asks for data once its meeting has cleared it: before that, the team may still change or drop it. */
  for (const e of exps.filter(x => x.status === 'draft' && h.meeting.check('experiment', x.id, { open: false }).ok)) {
    const n = dataNeeds(h, e);
    if (n.missing) out.push({ kind: 'data', id: e.id, text: `Connect your data for ${e.id} "${e.title}"`, metrics: n.metrics, payments: n.payments });
    else if (app.launch[e.id]?.blocked) out.push({ kind: 'blocked', id: e.id, text: `ben couldn't launch ${e.id} "${e.title}"`, reasons: app.launch[e.id].blocked });
  }
  for (const e of exps.filter(x => x.status === 'running')) out.push({ kind: 'running', id: e.id, text: `${e.id} "${e.title}" runs: bring in its real data as it comes` });
  for (const t of h.tasks.list({ status: 'open' })) out.push({ kind: 'task', id: t.id, text: t.title, plan: t.plan, serves: t.serves, by: t.by });
  return out;
}
