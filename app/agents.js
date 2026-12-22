/* The app's agents. Claude interviews the owner until they agree on a PvE; then a team of agents runs
   the business through the harness on their own: one agent for every 50 of the daily budget, at least
   three and at most twelve (the policy's team setting), named ana, ben, cas, dex and so on as they join.
   None of them owns a piece of work: the team does, and each of them is responsible for all of it. Every
   analysis, test design and rewrite is decided in a meeting of all of them, the way the Meeting app runs
   one: each drafts its own version in private; the drafts open together without names and each votes; the draft with the most votes and one
   drawn at random go on the agenda; each estimates the chance that they work, talks about the gap and
   estimates again; and the team goes ahead with the draft it gives the better chance, which becomes the
   team's work. A launch is the team's too: each agent declares how the test reaches customers, and the
   most careful answer to each question is the team's.
   Every answer from Claude goes through the harness, which checks it with the same rules as the command
   line. An answer it refuses goes back to Claude once, with the reason.

   Nothing here talks to Claude itself. ask(input, options) does: sample.json in the artifact, a fake in
   the tests. The next step always follows from what is saved, so a run can stop anywhere and go on
   later. */
import { Harness, OWNER, SYSTEM, DEFAULT_POLICY } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { clean, money, plural, and, HarnessError } from '../src/util.js';
import { normalizeDoc, toMarkdown, formatMetric, isRate } from '../src/pve.js';
import { ENDED, daysText } from '../src/experiments.js';
import { LENSES } from '../src/lenses.js';
import { METHOD } from '../src/understand.js';
import { RULES } from '../src/rules.js';
import { formatKit, parseKit } from '../src/ui.js';
import { WORK, VOTES, MAX_REMARKS, EVIDENCE_KINDS } from '../src/meeting.js';

/* The names agents get, in the order they join: as many as the most seats a team has by default. */
export const NAMES = ['ana', 'ben', 'cas', 'dex', 'eli', 'fay', 'gus', 'hal', 'ivy', 'jon', 'kai', 'lou'];
const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const TEAM_RULE = (({ perAgent, min, max }) => `one agent for every ${perAgent} of the daily budget, at least ${min} and at most ${max}`)(DEFAULT_POLICY.team);

/** Agents to add so that every seat the budget pays for is taken. Agents waiting for a seat count:
    they take a seat first when one frees up. */
function toAdd(h) {
  const have = h.agents().filter(a => a.status !== 'suspended').length;
  return NAMES.filter(n => !h.agent(n)).slice(0, Math.max(0, h.seats().size - have));
}
export const ACTIVE = ['draft', 'awaiting_approval', 'running', 'paused'];
/* Blocks a rewrite of the versions can fix: their copy, what they declare, or the UI they are built from. */
const REWRITE_RULES = new Set(['fake_urgency', 'urgency_minors', 'confirmshaming', 'pre_checked', 'sneaking', 'hidden_fees', 'ui_undeclared', 'ui_off_kit', 'ui_effects']);
/* How often the team rewrites a test whose versions the launch checks blocked, before the owner decides. */
export const REWRITES = 2;
/* How many meetings in a row on the same decision may end without going ahead before the owner decides. */
export const MISSES = 2;

/* ---------- app state, kept in the workspace beside the harness's own records ---------- */

export function appState(h) {
  const app = h.store.get('app', 'state') || { prompt: '', turns: [], draft: null, problems: [], ready: false, language: 'English', agreedAt: null, log: [], launch: {}, tasksFor: {} };
  if (!app.retries) app.retries = {};
  if (!app.shown) app.shown = {};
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

const INTERVIEW = `You help the owner of a business write its programme of requirements (PvE, "programma van eisen" in Systems Engineering). A team of AI agents will run the business inside a harness that enforces this PvE: every task, experiment and euro must serve an item in it, binding items can't be broken, and only real-world data from the owner's own sources counts as progress, with profit as the gold standard. The team has ${TEAM_RULE}.

The owner is a person with an idea, not a specialist, and probably reads this on a phone. Use everyday words and short sentences in your replies: no jargon, no metric names, no ids. Call the PvE "the plan", and explain any other term you can't avoid.

Interview the owner, one short question at a time, until the PvE is clear enough to agree on; about five questions is usually enough. Ask what matters most first: what they sell and to whom, how people pay and how much, what must never happen (refunds, complaints, dishonest marketing, legal limits), the budget a day (it also decides how many agents work on the business), what to improve first, and the numbers they know today (visitors, trials, buyers a day). Near the end, propose the UI kit the pages are built from. When they don't know, offer a sensible default and say it is one. Once you know what they sell, to whom and at what price, fill in the rest with sensible defaults, say which ones are yours, and let the owner correct them. Never invent facts about their business.

The PvE has:
- requirements: binding. Each has text, a check (how anyone can tell it holds) and, where it can be counted, a metric limit. One of them is that everything customers see works and fits them: they can do what they came for, on the device they use, in words they know.
- constraints: fixed limits, like the budget or the price. A metric where it is a number.
- a UI kit: one constraint, with "ui", names the UI libraries every page customers see is built from. Left to itself, a model designs every page in the same default look; built from real libraries, named in every prompt, the pages look like this business. One foundation (like shadcn/ui, Radix UI or Base UI) or one complete kit (like daisyUI or Mantine), specialists for jobs it lacks (like Sonner for toasts or Lucide for icons) and, if any, libraries for effects with how many a page may use, written like "shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page". Effects sparingly. Propose one that fits the business and its audience, and say it is a default the owner can change.
- preferences: what to improve among acceptable results. Each has a metric with a goal. The agents test these.
- direction: decisions the owner made in this interview, as a question and their answer.
- deliver: the deliverable, the audience and the outcome.

Metrics are counts the owner's data can give, in lowercase with underscores: visits, trial, paid, refunds, complaints, signup, order, payment, daily_spend.
- A limit: "refunds/paid <= 5%" (a rate: with "/" or "%") or "daily_spend <= 150" (an amount).
- A goal, for preferences only: "paid/trial: increase" or "refunds/paid: decrease".

Write in the owner's language. Keep your reply short: one question, or once the PvE is complete, two lines on what it says and the question whether they agree. With a question, give two to four answers the owner can tap instead of typing, in "suggestions": each a complete answer in their own words, your recommended default first. Leave it empty when only they can know the answer.`;

const DRAFT_SHAPE = `{"reply": "your next message to the owner", "suggestions": ["an answer to tap", "another"], "ready": false, "language": "English",
 "metricNames": {"trial": "trials", "paid": "paying customers"},
 "pve": {"title": "...", "request": "the owner's request in a few sentences",
  "deliver": {"deliverable": "...", "audience": "...", "outcome": "..."},
  "direction": [{"label": "a question you asked", "value": "the owner's answer"}],
  "requirements": [{"text": "...", "check": "...", "metric": "refunds/paid <= 5%"}],
  "constraints": [{"text": "...", "metric": "daily_spend <= 150"}, {"text": "Pages are built from one UI kit, so they look like this business", "ui": "shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page"}],
  "preferences": [{"text": "...", "metric": "paid/trial: increase"}],
  "howToCheck": "...", "currency": "EUR"}}`;

function interviewInput(app) {
  const head = [
    INTERVIEW,
    `Reply with only one JSON object:\n${DRAFT_SHAPE}\nAlways send the whole PvE as it stands, improved by the owner's last message. "ready" is true only when it has a deliverable, an audience, a requirement with a check, a budget constraint and a preference with a metric, and the owner hasn't asked for more changes. "language" is the language the owner writes in. "metricNames" says for every metric in the PvE what it counts, as a plural the owner would use, in their language.`,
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

/** Answers the owner can tap: a few short, different texts. */
const asSuggestions = v => [...new Set((Array.isArray(v) ? v : []).map(s => clean(s, 160)).filter(Boolean))].slice(0, 4);

/** What each metric counts, in the owner's words: { paid: 'paying customers' }. */
function asNames(raw, before = {}) {
  const out = { ...before };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [name, words] of Object.entries(raw)) if (/^[a-z][a-z0-9_]{0,39}$/.test(name) && clean(words, 60)) out[name] = clean(words, 60);
  }
  return out;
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
  const suggestions = asSuggestions(answer.suggestions);
  app.turns.push({ role: 'claude', text: reply, at: h.now(), ...(suggestions.length ? { suggestions } : {}) });
  if (answer.pve && typeof answer.pve === 'object') app.draft = answer.pve;
  app.words = asNames(answer.metricNames, app.words);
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
    const before = new Set(h.activeAgents().map(a => a.id));
    const saved = h.pve.put(OWNER, doc, { note: 'Agreed with the owner in the interview' });
    h.store.put('meta', 'workspace', { ...h.workspace(), name: doc.title }, h.now());
    app.agreedAt = h.now();
    app.log.push({ at: h.now(), agent: 'owner', kind: 'pve', title: `You agreed on the PvE, version ${saved.version}`, summary: `${doc.requirements.length} requirements, ${doc.constraints.length} constraints, ${doc.preferences.length} preferences.` });
    /* A new budget can change how many agents the team has: say who waits now, and who is back. */
    const after = new Set(h.activeAgents().map(a => a.id));
    const left = [...before].filter(id => !after.has(id)), back = [...after].filter(id => !before.has(id));
    if (left.length || back.length) {
      app.log.push({ at: h.now(), agent: 'owner', kind: 'team', title: [back.length ? `${and(back)} ${back.length > 1 ? 'are' : 'is'} back on the team` : '', left.length ? `${and(left)} ${left.length > 1 ? 'wait' : 'waits'} for a seat` : ''].filter(Boolean).join('; '), summary: `${h.seats().why} The team has ${h.activeAgents().length} agents now.` });
    }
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

/** The owner leaves the agreed PvE as it was after all. */
export function keepPlan(h) {
  const app = appState(h);
  const pve = h.pve.root();
  if (!pve) throw new Error('There is no agreed plan yet.');
  app.agreedAt = pve.updatedAt;
  app.draft = { ...pve, currency: h.policy().currency };
  app.problems = [];
  saveApp(h, app);
}

/** The business as it is now, apart from the real one: to see what something would lead to. */
export const copyOf = h => new Harness({ store: MemoryStore.load(JSON.parse(JSON.stringify(h.store.dump()))), now: () => h.now() });

/** About how many questions the agents will ask Claude once the owner agrees on the draft. */
export function questionsAfter(h) {
  const copy = copyOf(h);
  try { agree(copy); } catch { return 0; }
  return questionsAhead(copy);
}

/* ---------- what the agents know ---------- */

function preamble(h, id, app) {
  const team = h.activeAgents().map(a => a.id);
  return `You are ${id}, one of ${team.length} AI agents (${and(team)}) that run a business together inside an agent harness. None of you owns a piece of work: the team does, and each of you is responsible for all of it. The team decides everything in meetings, the way the Meeting app runs them: each of you drafts your own version in private, the drafts open together without names, you vote, estimate the chance that the picks work, talk about the gap and estimate again.
The owner's programme of requirements (PvE) is the backbone: every task, experiment and euro serves an item in it, and binding items are never broken. Only real-world data from the owner's own sources counts as progress, and profit is the gold standard. You can't act outside the harness: you analyse, design tests, plan work for the owner and judge in meetings. Give your own judgment, not what you expect the others to say, and say what you don't know.
Write every text for people in ${app.language || 'English'}. Keep texts short: a sentence or two. The owner reads them and is no specialist: use everyday words, the way you would explain it to a friend, without ids, metric names or symbols. Say "paying customers", not paid/trial.`;
}

function known(h) {
  const lines = [];
  const sources = h.data.sources();
  if (!sources.length) lines.push('No real-world data yet: the owner hasn’t connected a data source.');
  else lines.push(`Data sources: ${sources.map(s => `${s.id} (${s.kind}: ${s.provides.join(', ')}; ${s.rows} rows)`).join('; ')}.`);
  const m = h.data.money({ days: 28 });
  if (m.measured) lines.push(`Profit in the last 28 days: ${money(m.profit, m.currency)} (in ${money(m.in, m.currency)}, out ${money(m.out, m.currency)}).`);
  for (const e of h.store.all('experiment')) {
    const k = keeps(e);
    lines.push(`${e.id} "${e.title}": ${e.status.replace('_', ' ')}${e.result ? `. ${e.result.summary}` : ''}${k ? `${e.result ? '' : '.'} From then on everyone gets version ${k.version}, "${k.name}".` : ''}`);
  }
  return lines.join('\n');
}

const pveText = h => toMarkdown(h.pve.root());

function versionsText(variants) {
  const built = u => (u && Array.isArray(u.libraries) ? ` Built from: ${u.libraries.join(', ')}${u.effects ? `, with ${plural(u.effects, 'effect')}` : ''}.` : '');
  return variants.map((v, i) => `${v.id || 'ABCD'[i]}${i ? '' : ' (control)'} ${v.name}: ${v.description || ''}${v.copy ? ` Copy: "${v.copy}"` : ''}${built(v.ui)}`).join('\n');
}

/** The UI kit the pages are built from, for the prompts that design versions: '' without one. */
function kitRules(h) {
  const kits = h.pve.uiKits(h.pve.root().id);
  if (!kits.length) return '';
  return `The UI kit every page is built from, binding: ${kits.map(k => `${k.ref} ${formatKit(k.kit)}`).join('; ')}. Each version says what it is built from in "ui": {"libraries": [...], "effects": 0}, from the kit only and with no more effects than it allows; the launch checks hold it to the kit. Build every version from the same kit unless the look is what the test is about. Whoever builds a version names these libraries and the components in their prompt.`;
}

/** A version in the JSON the prompts ask for: with "ui" when the PvE has a UI kit. */
function versionShape(h, name = '...', description = '...', copy = '...') {
  const kits = h.pve.uiKits(h.pve.root().id);
  const ui = kits.length ? `, "ui": {"libraries": ${JSON.stringify(kits[0].kit.libraries.slice(0, 2))}, "effects": 0}` : '';
  return `{"name": "${name}", "description": "${description}", "copy": "${copy}"${ui}}`;
}

/** A draft in full, for the agents who vote on it and estimate it. */
function draftText(h, kind, d) {
  if (kind === 'analysis') {
    return [
      `${d.title ? `"${d.title}". ` : ''}Question: ${d.question}`,
      d.situation ? `Situation: ${d.situation}` : '',
      `Cause map: ${d.causeMap.map(c => `${c.area}: ${c.drivers.map(x => `${x.name} (${x.causes.join('; ')})`).join(', ')}`).join(' | ')}`,
      `Through each lens:\n${Object.entries(d.lenses).map(([k, v]) => `- ${k}: ${v.finding} (evidence: ${v.evidence})`).join('\n')}`,
      `Competing explanations:\n${d.explanations.map(e => `- ${e.id} ${e.title}: ${e.claim}. Only this one predicts: ${e.observation}. Test: ${e.test}`).join('\n')}`,
      `Test order: ${d.testOrder.order.join(', ')}. Why: ${d.testOrder.why}`,
      `At scale: ${d.scale}`, `What would overturn it: ${d.overturn}`, `Conclusion, for now: ${d.conclusion}`,
      (d.evidence || []).length ? `Evidence: ${d.evidence.map(e => `${e.claim} (${e.kind}, ${e.strength})`).join('; ')}` : '',
    ].filter(Boolean).join('\n');
  }
  if (kind === 'experiment') {
    return [
      `"${d.title}". Hypothesis: ${d.hypothesis}`,
      versionsText(d.variants),
      `Objective ${d.objective.ref} ${formatMetric(d.objective.metric)}. Guardrails: ${d.guardrails.map(g => formatMetric(g.metric)).join(', ') || 'none'}. It needs ${d.design.perVariant.toLocaleString('en-US')} units per version at ${d.design.dailyTraffic} a day: ${daysText(d.design)}.${d.analysis ? ` It tests ${d.explanation || 'an explanation'} of ${d.analysis}.` : ''}`,
      (d.tasks || []).length ? `The work it needs:\n${d.tasks.map(t => `- ${t.title}${t.plan ? `: ${t.plan}` : ''} (serves ${t.serves.join(', ')})`).join('\n')}` : '',
    ].filter(Boolean).join('\n');
  }
  if (kind === 'revision') return `Hypothesis: ${d.hypothesis}\n${versionsText(d.variants)}`;
  return JSON.stringify(d).slice(0, 4000);
}

/** The meeting's question, with what it is about. */
function meetingHead(h, round) {
  return [`The meeting: ${round.question}`, round.context ? `Context: ${round.context}` : ''].filter(Boolean).join('\n');
}

const SCORING = 'Every forecast is scored with the Brier score once reality answers it: overconfidence costs more than caution. The team’s answers decide how much the team may later do without the owner, and your own sealed estimates make your own record.';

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

/** Asks, applies the answer through the harness, and on a refusal asks once more with the reason. Every
    question here asks for a judgment, so none goes to the quick tier. */
async function askApply(ask, prompt, apply, ctx) {
  const options = () => ({ modelTier: 'default', cache: false, signal: linked(ctx.signal), onText: ctx.onText });
  const raw = await ask(prompt, options());
  try {
    return apply(raw);
  } catch (e) {
    if (!refusable(e)) throw e;
    ctx.onStatus?.(`The harness refused an answer: ${e.message} Asking once more.`);
    const again = `${prompt}\n\nYour last answer was refused by the harness: ${e.message}\nYour last answer was: ${JSON.stringify(raw).slice(0, 8000)}\nSend the whole JSON object again, fixed.`;
    return apply(await ask(again, options()));
  }
}

/* Claude works on two questions at once for one viewer, lets a few more wait, and refuses the rest as
   too many. So the agents take turns: never more questions at the same time than this. */
export const AT_ONCE = 2;

/** Asks every agent in ids, a few at a time, each answer going through the harness as it comes in. When
    one fails or the owner stops the run, no new question goes out, the answers that came in are kept,
    and then the failure is thrown. of: everyone the stage waits for, those who were done before too. */
async function together(ids, ctx, one, of = ids.length) {
  const queue = ids.map((id, i) => [id, i]);
  const results = [], failed = [];
  let done = of - ids.length;
  const tell = () => ctx.onProgress?.({ done, of });
  tell();
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, ids.length) }, async () => {
    while (queue.length && !failed.length && !ctx.signal?.aborted) {
      const [id, i] = queue.shift();
      try {
        results[i] = await one(id, ctx);
        done += 1;
        tell();
      } catch (e) {
        failed.push(e);
      }
    }
  }));
  if (failed.length) throw failed.find(e => e?.code !== 'cancelled') || failed[0];
  if (queue.length) throw { code: 'cancelled', message: 'Stopped.' };
  return results;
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
const refOf = (h, r) => {
  if (!r) return null;
  const ref = String(r).includes(':') ? String(r) : `${h.pve.root().id}:${r}`;
  return h.pve.resolve(ref) ? ref : null;
};
const passing = raw => !!(raw && typeof raw === 'object' && raw.pass === true);

/** The team's latest analysis: the one tests are designed from. */
const latestAnalysis = h => { const all = h.store.all('analysis'); return all[all.length - 1] || null; };

/* ---------- drafting ---------- */

/** A lens for the prompt. The minority rule is easily mistaken for "a few customers are loud", so its
    conditions, and what it looks like in a business, go with it. */
const lensText = l => `  ${l.id} (${l.name}): ${[l.aim, ...(l.inBusiness ? [l.guidance, l.inBusiness] : [])].join(' ')}`;

const PASS = 'If you truly have nothing of your own to add, reply {"pass": true} instead: the others draft. Draft when you can: the team chooses better from more than one.';

function draftPrompt(h, id, round, app) {
  const kind = round.work.kind;
  const head = [preamble(h, id, app), meetingHead(h, round)];
  const tail = [`The PvE:\n${pveText(h)}`, `What is known:\n${known(h)}`];
  if (kind === 'analysis') {
    const f = round.work.subject ? h.understand.finding(round.work.subject) : null;
    const pve = h.pve.root();
    const goal = pve.preferences.find(p => p.metric);
    const earlier = h.store.all('analysis');
    return [
      ...head,
      `Task: draft your own Wicked Problems analysis for this meeting. Each of you drafts one in private; the team votes on the drafts without names and goes ahead with one. ${f ? `It answers ${f.id} (${f.kind}): ${f.summary}` : `The decision it informs: what to test first to improve ${goal ? `business:${goal.id} "${goal.text}" (${formatMetric(goal.metric)})` : 'the preferences'} without breaking a requirement or constraint.`}`,
      ...tail,
      earlier.length ? `The team's earlier analyses:\n${earlier.map(a => `${a.id}: ${a.question} Conclusion: ${a.conclusion}`).join('\n')}` : '',
      `The method. Every step is required:\n${METHOD.map(m => `- ${m.step}: ${m.text}`).join('\n')}\nThe lenses, by id:\n${LENSES.map(lensText).join('\n')}`,
      `Reply with only one JSON object:
{"title": "...", "question": "...", "situation": "...",
 "causeMap": [{"area": "...", "drivers": [{"name": "...", "causes": ["...", "..."]}]}],
 "lenses": {"lindy": {"finding": "...", "evidence": "weak"}, ...every lens id...},
 "explanations": [{"id": "E1", "title": "...", "claim": "...", "observation": "something you would see only if this one is right", "test": "an A/B test the business can run on its own customers"}, {"id": "E2", ...}],
 "testOrder": {"order": ["E2", "E1"], "why": "..."},
 "scale": "...", "overturn": "...", "conclusion": "...",
 "evidence": [{"claim": "...", "source": "...", "kind": "exp", "strength": "weak"}]}
Evidence strength is none, weak, moderate or strong; evidence kind is data, past, doc or exp (experience only). Without real data, say so: most evidence is then weak or none. Give two to four explanations.
${PASS}`,
    ].filter(Boolean).join('\n\n');
  }
  if (kind === 'experiment') {
    const a = latestAnalysis(h);
    const pve = h.pve.root();
    const exps = h.store.all('experiment').filter(e => e.analysis === a.id);
    const tests = h.understand.tests(a.id).tests;
    const prefs = pve.preferences.filter(p => p.metric).map(p => `${p.id}: ${p.text} (${formatMetric(p.metric)})`);
    const guards = h.pve.bindingFor(pve.id).filter(b => isRate(b.item.metric)).map(b => `${b.ref} ${formatMetric(b.item.metric)}`);
    return [
      ...head,
      `Task: design one A/B test for this meeting, from the team's analysis ${a.id}, for the owner to run on real customers. Each of you drafts one in private; the team votes on the drafts without names, estimates the chance that each finds a winner, and goes ahead with one. The analysis's explanations, in its test order:\n${tests.map(t => `- ${t.explanation} ${t.title}: ${t.claim}. Only this one predicts: ${t.observation}. Test idea: ${t.test}${exps.some(e => e.explanation === t.explanation) ? ` (tested already: ${exps.filter(e => e.explanation === t.explanation).map(e => `${e.id}, ${e.status}`).join('; ')})` : ''}`).join('\n')}\nWhy this order: ${a.testOrder.why}`,
      ...tail,
      `The objective is one of these preferences; its metric is what the test improves:\n${prefs.join('\n')}\nEvery binding rate in the PvE guards the test on its own: ${guards.join(', ') || 'none'}.`,
      `Rules:
- Test one explanation that hasn't been tested yet; the first in the test order unless you have a reason. Name it in "explanation".
- Two versions. The first is the control: what everyone gets now, with every version that won an earlier test in it, or, for a new business, the plainest honest version.
- Copy is what customers read. Honest: no false urgency or scarcity, no shaming the way to say no, the full price shown.
- Every version works and fits the audience in the PvE: its description says what people can do there, on a phone first, and nothing on it is a dead end or a placeholder.${kitRules(h) ? `\n- ${kitRules(h)}` : ''}
- The numbers are your best estimates from the PvE and what the owner said. Say in the hypothesis which ones are guesses.
- baseline: the objective's rate today, in percent (4 means 4%).
- mde: the smallest change worth detecting, in percentage points (2 means from 4% to 6%).
- dailyTraffic: units that reach the test each day, counted the way the objective counts them (for paid/trial: trials a day).
- maxDays: 28 at most, unless the owner said otherwise. A test that can't reach a decision in time is refused.
- wait: how many days pass before it is clear whether someone does it: 14 when people pay after a 14-day free trial, 0 when they decide at once. Each person counts only once those days are over, so the test takes that much longer than maxDays.
- tasks: two to four pieces of real-world work the test needs, for the owner or a person they choose, since the agents can't act outside the harness: building version B, showing each person the same version every time (the harness assigns a version to every person id), counting what the test needs per version and day, and bringing those numbers into the harness with payments per person. The plan says what is ready when it is done, so that someone who wasn't in the meeting can do it. Each serves PvE items, like business:R1 or business:P1.`,
      `Reply with only one JSON object:
{"explanation": "E1", "title": "...", "hypothesis": "If ..., then ..., because ...", "objective": "P1",
 "variants": [${versionShape(h, 'Control', 'what it is', 'what customers read')}, ${versionShape(h)}],
 "baseline": 4, "mde": 2, "dailyTraffic": 40, "maxDays": 28, "wait": 0,
 "tasks": [{"title": "...", "plan": "short steps", "serves": ["business:P1"]}]}
${PASS}`,
    ].filter(Boolean).join('\n\n');
  }
  if (kind === 'revision') {
    const exp = h.experiments.get(round.work.subject);
    return [
      ...head,
      `Task: draft your own rewrite of the test ${exp.id} "${exp.title}" for this meeting. Each of you drafts one in private; the team votes on them without names and goes ahead with one. Keep what the test is about and fix what stopped it.`,
      exp.blocked ? `The launch checks blocked it:\n${exp.blocked.reasons.map(r => `- ${r}`).join('\n')}` : '',
      exp.rejected && exp.rejected.note ? `The owner said no to launching it, and asks for this change: "${exp.rejected.note}" The rewrite does what the owner asks.` : '',
      `The test now:\nHypothesis: ${exp.hypothesis}\n${versionsText(exp.variants)}`,
      `The launch rules:\n${RULES.map(([code, kind2, text]) => `- ${code} (${kind2 === 'block' ? 'blocks' : 'needs the owner'}): ${text}`).join('\n')}`,
      ...tail,
      'Copy is what customers read. Honest: no false urgency or scarcity, no shaming the way to say no, the full price shown.',
      kitRules(h),
      `Reply with only one JSON object: {"hypothesis": "...", "variants": [${versionShape(h)}]} with all ${exp.variants.length} versions, in order.\n${PASS}`,
    ].filter(Boolean).join('\n\n');
  }
  return [...head, `Task: this meeting decides a ${WORK[kind] || kind}, which the agents in this app don't draft. Reply {"pass": true}.`].join('\n\n');
}

function applyDraft(h, id, round, raw) {
  const kind = round.work.kind;
  if (passing(raw) || !['analysis', 'experiment', 'revision'].includes(kind)) return h.meeting.pass(id, round.id);
  const d = raw && typeof raw === 'object' ? raw : {};
  const pve = h.pve.root();
  if (kind === 'analysis') return h.meeting.draft(id, round.id, { ...coerceAnalysis(d), pve: pve.id });
  if (kind === 'revision') {
    return h.meeting.draft(id, round.id, { variants: Array.isArray(d.variants) ? d.variants : Array.isArray(d.versions) ? d.versions : undefined, hypothesis: clean(d.hypothesis) || undefined });
  }
  const a = latestAnalysis(h);
  const explanation = String(d.explanation || '').trim().toUpperCase();
  if (!a.explanations.some(x => x.id === explanation)) {
    throw new HarnessError('invalid', `Say which explanation of ${a.id} the test is for, in "explanation": ${a.explanations.map(x => x.id).join(', ')}.`);
  }
  const tasks = (Array.isArray(d.tasks) ? d.tasks : []).slice(0, 6).map(t => ({
    title: t && t.title, plan: t && t.plan,
    serves: (Array.isArray(t && t.serves) ? t.serves : [t && t.serves]).filter(Boolean).map(s => (String(s).includes(':') ? String(s) : `${pve.id}:${s}`)),
  }));
  return h.meeting.draft(id, round.id, {
    title: d.title, hypothesis: d.hypothesis, variants: Array.isArray(d.variants) ? d.variants : d.versions,
    baseline: num(d.baseline), mde: num(d.mde), dailyTraffic: num(d.dailyTraffic), maxDays: d.maxDays == null ? undefined : Math.round(num(d.maxDays)), wait: d.wait == null ? undefined : Math.round(num(d.wait)),
    objective: String(d.objective || '').replace(/^business:/, ''), pve: pve.id, analysis: a.id, explanation, tasks,
  });
}

/* ---------- the rest of a meeting ---------- */

/** The drafts as one agent sees them after they open: no names, its own marked. */
function draftsText(h, round, v) {
  return v.drafts.map(d => `- ${d.id}${d.yours ? ' (yours)' : ''}${d.draftedBy ? ` (${d.draftedBy} agents drafted the same)` : ''}${d.votes != null ? `, ${plural(d.votes, 'vote')}` : ''}:\n${draftText(h, round.work.kind, d.draft)}`).join('\n\n');
}

function votePrompt(h, id, round, app) {
  const v = h.meeting.view(id, round.id);
  return [
    preamble(h, id, app),
    meetingHead(h, round),
    `Task: vote. Everyone has sealed a draft or passed. The drafts open together, in random order and without names; identical drafts merged. You have ${VOTES} votes: put them all on one draft or spread them out, your own included if you think it is best. Counts stay hidden until everyone has voted. The draft with the most votes goes on the agenda, and one more is drawn at random from the rest, so the team weighs two. Vote for what serves the PvE best, not for your own.`,
    `The drafts:\n${draftsText(h, round, v)}`,
    `The PvE:\n${pveText(h)}`,
    `Reply with only one JSON object: {"votes": {"${v.drafts[0].id}": ${VOTES}}}: draft ids and how many of your ${VOTES} votes each gets, 1 to ${VOTES} in all.`,
  ].join('\n\n');
}

function votesOf(raw) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const v = d.votes;
  if (Array.isArray(v)) return v.map(String);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, n]) => [k, Math.round(num(n))]));
  return v;
}

/** What each item on the agenda asks, in one line. */
const agendaLines = (round, v) => (round.work
  ? v.agenda.map(i => `- ${i.id}, ${i.how === 'votes' ? `the most votes (${i.votes})` : i.how === 'draw' ? `drawn at random from the other ${i.drawnFrom}` : 'the only draft'}. The forecast: ${i.forecast}.`).join('\n')
  : `- q: ${round.question}`);

function estimatePrompt(h, id, round, app) {
  const v = h.meeting.view(id, round.id);
  const ids = round.items.map(i => i.id);
  const card = i => (v.drafts || []).find(d => d.id === i);
  return [
    preamble(h, id, app),
    meetingHead(h, round),
    `Task: round 1. ${round.work ? 'On the agenda:' : 'The question:'}\n${agendaLines(round, v)}\nFor each, seal the chance, from 0 to 100, that it comes true, with a one-line reason and your evidence. Seal your own judgment: nobody sees anything until everyone has sealed, and then every estimate opens at once, without names.`,
    round.work ? ids.map(i => `${i}:\n${draftText(h, round.work.kind, card(i).draft)}`).join('\n\n') : '',
    round.work && ['experiment', 'revision'].includes(round.work.kind) ? 'B only wins if it beats A on the objective with confidence, breaks no guardrail and makes no less profit per unit than A; without measured profit nothing wins, and most tests end without a winner.' : '',
    `The PvE:\n${pveText(h)}`,
    `What is known:\n${known(h)}`,
    SCORING,
    `Reply with only one JSON object: {"estimates": [${ids.map(i => `{"item": "${i}", "probability": 30, "reason": "one line, under 200 characters", "evidence": {"kind": "exp", "source": "where it comes from"}}`).join(', ')}]}\nEvidence kinds: data (a result or data), past (a past outcome), doc (a document), exp (experience only).`,
  ].filter(Boolean).join('\n\n');
}

function estimatesOf(raw, round, withReasons) {
  const d = raw && typeof raw === 'object' ? raw : {};
  let list = Array.isArray(d.estimates) ? d.estimates : Array.isArray(raw) ? raw : [];
  if (!list.length && d.probability != null && round.items.length === 1) list = [{ item: round.items[0].id, ...d }];
  return list.map(e => (e && typeof e === 'object' ? {
    item: e.item == null ? undefined : String(e.item), probability: num(e.probability),
    ...(withReasons ? { reason: e.reason, evidence: evidenceOf(e.evidence) } : {}),
  } : e));
}

/** Round 1 as it opened, for the talk and round 2: without names, an agent's own marked. */
function revealText(v, round) {
  const parts = v.round1.map(r => `${round.work ? `On ${r.item}` : 'Round 1'}: ${r.spread.low}% to ${r.spread.high}%, median ${r.spread.median}%.\n${r.estimates.map(e => `- ${e.id}${e.yours ? ' (yours)' : ''}: ${e.probability}%, "${e.reason}"${e.evidence ? ` (evidence: ${e.evidence.kind}${e.evidence.source ? `, ${e.evidence.source}` : ''})` : ''}`).join('\n')}${r.minority ? `\nThe strongest minority view: ${r.minority.id}, ${r.minority.probability}%: "${r.minority.reason}"` : ''}`);
  const b = v.baseRate;
  parts.push(b.resolved ? `The team on questions like this: ${b.resolved} scored, ${b.cameTrue} came true.` : 'The team has no scored questions like this one yet.');
  return parts.join('\n\n');
}

const remarksText = v => (v.remarks.length ? `What was said in the talk, without names:\n${v.remarks.map(r => `- ${r.id}${r.yours ? ' (yours)' : ''}${r.about ? `, about ${r.about}` : ''}${r.ref ? `, ${r.ref}` : ''}: ${r.text}`).join('\n')}` : 'Nobody has said anything in the talk.');

function talkPrompt(h, id, round, app) {
  const v = h.meeting.view(id, round.id);
  return [
    preamble(h, id, app),
    meetingHead(h, round),
    `Task: the talk. Everyone has sealed round 1, and it opened at once, without names:\n${revealText(v, round)}`,
    round.work ? `On the agenda:\n${agendaLines(round, v)}` : '',
    remarksText(v),
    `Say what you found, about the gap and not the average: what the others may have missed, what would settle the difference, what in the PvE it concerns. Up to ${MAX_REMARKS} remarks, each about one item on the agenda${round.work ? ` (${round.items.map(i => i.id).join(', ')})` : ''} or the meeting as a whole, with the PvE item it concerns if there is one. No remarks is fine when you have nothing to add. Remarks carry no names.`,
    `The PvE:\n${pveText(h)}`,
    `Reply with only one JSON object: {"remarks": [{"text": "...", "about": "${round.items[0].id}", "ref": "business:R1"}]}`,
  ].filter(Boolean).join('\n\n');
}

function remarksOf(h, raw, round) {
  const d = raw && typeof raw === 'object' ? raw : {};
  const list = Array.isArray(d.remarks) ? d.remarks : Array.isArray(raw) ? raw : [];
  const ids = new Set(round.items.map(i => i.id));
  return list.slice(0, MAX_REMARKS).map(r => (typeof r === 'string' ? { text: r } : r && typeof r === 'object' ? r : {}))
    .filter(r => clean(r.text))
    .map(r => ({ text: r.text, ...(ids.has(String(r.about)) && round.work ? { about: String(r.about) } : {}), ...(refOf(h, r.ref) ? { ref: refOf(h, r.ref) } : {}) }));
}

function reestimatePrompt(h, id, round, app) {
  const v = h.meeting.view(id, round.id);
  const mine = v.yours.round1.estimates.map(e => `${round.work ? `${e.item}: ` : ''}${e.probability}%`).join(', ');
  return [
    preamble(h, id, app),
    meetingHead(h, round),
    `Task: round 2. Round 1, without names:\n${revealText(v, round)}`,
    round.work ? `On the agenda:\n${agendaLines(round, v)}` : '',
    remarksText(v),
    `Yours in round 1: ${mine}. Seal your chance now${round.work ? ' for each item on the agenda' : ''}; change it only for a reason. Say what moved you most: the id of another agent's estimate (estimate-…) or of a remark that isn't yours (remark-…), or "none". The team's answer is the median of round 2.${round.work ? ' The team goes ahead with the draft it gives the better chance.' : ''}`,
    `Reply with only one JSON object: {"estimates": [${round.items.map(i => `{"item": "${i.id}", "probability": 30}`).join(', ')}], "moved": "none"}`,
  ].filter(Boolean).join('\n\n');
}

/** What an agent may name as what moved it: the others' round 1 estimates and remarks, never its own. */
function movable(v) {
  return new Set([
    ...v.round1.flatMap(r => r.estimates).filter(e => !e.yours).map(e => e.id),
    ...v.remarks.filter(r => !r.yours).map(r => r.id),
  ]);
}

/* ---------- launching ---------- */

function launchPrompt(h, id, exp, app) {
  return [
    preamble(h, id, app),
    `Task: the team asks to launch its test ${exp.id} "${exp.title}". Each of you declares how the test reaches customers, on your own; the most careful answer to each question is the team's. The launch checks block dark patterns, and below the team's launch level the owner approves every launch. Declare honestly.`,
    `The versions:\n${versionsText(exp.variants)}`,
    `The launch rules:\n${RULES.map(([code, kind, text]) => `- ${code} (${kind === 'block' ? 'blocks' : 'needs the owner'}): ${text}`).join('\n')}`,
    `The PvE:\n${pveText(h)}`,
    `Reply with only one JSON object:
{"dailySpend": 0, "tracking": {"cookies": false, "consent": false, "marketingEmail": false, "emailOptIn": false},
 "audience": {"minorsPossible": false}, "ai": {"customerFacing": false, "disclosure": ""},
 "cancellation": "same_way", "fees": {"shown": true}}
dailySpend is extra ad money a day for this test, in ${h.policy().currency}; 0 if none.`,
  ].join('\n\n');
}

/** The team's declaration: for every question, the most careful of the answers. Something that needs a
    check counts if anyone says so; a safeguard counts only if everyone says it is there. */
export function carefulDeclaration(list) {
  const at = (d, path) => path.reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), d);
  const any = path => list.some(d => at(d, path) === true);
  const all = path => list.length > 0 && list.every(d => at(d, path) === true);
  const spend = list.map(d => num(at(d, ['dailySpend']))).map(x => (Number.isFinite(x) && x > 0 ? x : 0));
  return {
    dailySpend: spend.length ? Math.min(...spend) : 0,
    tracking: { cookies: any(['tracking', 'cookies']), consent: all(['tracking', 'consent']), marketingEmail: any(['tracking', 'marketingEmail']), emailOptIn: all(['tracking', 'emailOptIn']) },
    audience: { minorsPossible: any(['audience', 'minorsPossible']) },
    ai: { customerFacing: any(['ai', 'customerFacing']), disclosure: list.map(d => clean(at(d, ['ai', 'disclosure']), 300)).find(Boolean) || '' },
    cancellation: list.some(d => at(d, ['cancellation']) === 'harder') ? 'harder' : 'same_way',
    fees: { shown: all(['fees', 'shown']) },
  };
}

/* ---------- the steps ---------- */

const STAGE_STEP = { draft: 'draft', vote: 'vote', round1: 'estimate', talk: 'talk', round2: 'reestimate' };

/** The meetings on one decision, oldest first. */
const meetingsOn = (h, kind, subject = '') => h.meeting.all().filter(r => r.work && r.work.kind === kind && r.work.subject === subject);

/** How many meetings in a row on a decision ended without going ahead: cancelled, or not going ahead. */
function misses(h, kind, subject) {
  let n = 0;
  for (const r of meetingsOn(h, kind, subject).reverse()) {
    if (r.state === 'void' && r.replaced) continue;
    if (r.state === 'void' || r.state === 'closed') n += 1;
    else break;
  }
  return n;
}

const missKey = (kind, subject) => `${kind}:${subject || ''}`;
const stuck = (h, app, kind, subject) => misses(h, kind, subject) >= MISSES + (app.retries[missKey(kind, subject)] || 0);

/** A launch the checks blocked, unless the owner let the team try again since. */
function blockedLaunch(app, e) {
  if (!e.blocked || (app.launch[e.id] && app.launch[e.id].retried === e.blocked.at)) return null;
  return { reasons: e.blocked.reasons, copy: (e.blocked.rules || []).some(c => REWRITE_RULES.has(c)) };
}

const rewritesLeft = (h, app, id) => REWRITES + ((app.launch[id] && app.launch[id].extra) || 0) - meetingsOn(h, 'revision', id).length;

/** What the agents do next, decided from what is saved. { kind: 'wait' } when they need the owner or data. */
export function nextStep(h) {
  const app = appState(h);
  const pve = h.pve.root();
  if (!pve || !app.agreedAt) return { kind: 'wait', why: 'pve' };
  if (h.stopped()) return { kind: 'wait', why: 'stopped' };
  if (toAdd(h).length) return { kind: 'team' };
  /* Meetings first, at whatever stage they are. */
  for (const r of h.meeting.all()) {
    if (STAGE_STEP[r.state] && h.meeting.waitingOn(r).length) return { kind: STAGE_STEP[r.state], round: r.id, about: r.question };
  }
  const call = (kind, subject = '') => (stuck(h, app, kind, subject)
    ? { kind: 'wait', why: 'stuck', work: kind, subject }
    : { kind: 'draft', call: { work: kind, subject }, about: h.meeting.kinds[kind].question(subject).question });
  const open = h.understand.findings({ open: true });
  if (open.length) return call('analysis', open[0].id);
  const latest = latestAnalysis(h);
  if (!latest || app.again === latest.id) return call('analysis');
  const exps = h.store.all('experiment');
  for (const e of exps.filter(x => x.status === 'draft')) {
    if (dataNeeds(h, e).missing) continue;
    if (e.rejected && e.rejected.note) return call('revision', e.id); /* the owner said no, and why */
    const block = blockedLaunch(app, e);
    if (!block) return { kind: 'launch', experiment: e.id };
    if (block.copy && rewritesLeft(h, app, e.id) > 0) return call('revision', e.id);
  }
  if (!exps.some(e => ACTIVE.includes(e.status))) {
    const tested = new Set(exps.filter(e => e.analysis === latest.id && e.status !== 'underpowered').map(e => e.explanation));
    if (latest.explanations.every(x => tested.has(x.id))) return { kind: 'wait', why: 'tested', analysis: latest.id };
    return call('experiment');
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

/** The decision of a meeting that has ended, in a sentence or two. */
function decisionText(v) {
  if (v.state === 'void') return v.note || 'It was cancelled.';
  const d = v.decision;
  if (!d) return v.answer ? `The team's answer: ${Object.values(v.answer).map(a => `${a.round2}%`).join(', ')}.` : '';
  if (!d.goes) return `Not going ahead. ${d.why}`;
  return `The team goes ahead with ${d.item}, at ${d.chance}%. ${d.why}${d.work && d.work.note ? ` ${d.work.note}` : ''}`;
}

const STEPS = {
  async team(h) {
    const first = !h.agents().length;
    const added = toAdd(h);
    for (const id of added) h.addAgent(OWNER, id, { model: 'Claude' });
    const n = h.activeAgents().length;
    const why = h.seats().why;
    if (first) return { agent: 'owner', title: `${COUNT[n] || n} ${n === 1 ? 'agent' : 'agents'} joined: ${and(added)}`, summary: `${why} None of them owns a piece of work: the team does. Every analysis, test design and rewrite is decided in a meeting of all of them: each drafts its own in private, they vote without names, estimate, talk and estimate again. The team starts at level 0: you approve every launch and every euro.` };
    return { agent: 'owner', title: `${and(added)} joined the team`, summary: `${why} The team has ${n} agents now; meetings already open go on without ${added.length > 1 ? 'them' : 'it'}.` };
  },

  async draft(h, ask, step, ctx) {
    const round = step.round ? h.meeting.get(step.round) : h.meeting.call(SYSTEM, step.call.work, step.call.subject);
    const ids = h.meeting.waitingOn(round);
    ctx.onStatus?.(`${and(ids)} ${ids.length === 1 ? 'drafts' : 'each draft'} on ${ids.length === 1 ? 'its' : 'their'} own: ${round.question}`);
    await together(ids, ctx, (id, c) => askApply(ask, draftPrompt(h, id, round, ctx.app), raw => applyDraft(h, id, round, raw), c), round.invited.length);
    const v = h.meeting.view(OWNER, round.id);
    const p = v.progress;
    const merged = v.drafts ? v.drafts.reduce((n, d) => n + (d.draftedBy ? d.draftedBy - 1 : 0), 0) : 0;
    const summary = v.state === 'void' ? 'Everyone passed, so there was nothing to decide.'
      : v.state === 'draft' ? `${p.drafted} drafted and ${p.passed} passed so far. Nobody sees a draft until everyone has sealed one or passed.`
        : `${plural(p.drafted, 'draft')}${p.passed ? `, ${p.passed} passed` : ''}${merged ? `; ${plural(merged, 'was', 'were')} the same as another and merged` : ''}. ${v.state === 'vote' ? 'They open without names, and the team votes next.' : 'One draft, so it goes on the agenda without a vote.'}`;
    return { agent: 'team', ref: round.id, title: `Everyone drafted: ${round.question}`, summary };
  },

  async vote(h, ask, step, ctx) {
    const round = h.meeting.get(step.round);
    const ids = h.meeting.waitingOn(round);
    ctx.onStatus?.(`${and(ids)} ${ids.length === 1 ? 'votes' : 'vote'} on the drafts, without names…`);
    await together(ids, ctx, (id, c) => askApply(ask, votePrompt(h, id, round, ctx.app), raw => h.meeting.vote(id, round.id, { votes: votesOf(raw) }), c), round.invited.length);
    const v = h.meeting.view(OWNER, round.id);
    const summary = v.agenda
      ? `On the agenda: ${v.agenda.map(i => `${i.id} (${i.how === 'votes' ? `most votes, ${i.votes}${i.tie ? `, drawn from a tie of ${i.tie}` : ''}` : `drawn at random, ${plural(i.votes, 'vote')}`})`).join(' and ')}. Next, everyone estimates the chance that each works.`
      : `${v.progress.voted} of ${v.invited} voted. The counts stay hidden until everyone has.`;
    return { agent: 'team', ref: round.id, title: `The team voted: ${round.question}`, summary };
  },

  async estimate(h, ask, step, ctx) {
    const round = h.meeting.get(step.round);
    const ids = h.meeting.waitingOn(round);
    ctx.onStatus?.(`${and(ids)} ${ids.length === 1 ? 'seals' : 'seal'} round 1: the chance that each draft on the agenda works…`);
    await together(ids, ctx, (id, c) => askApply(ask, estimatePrompt(h, id, round, ctx.app), raw => h.meeting.estimate(id, round.id, { estimates: estimatesOf(raw, round, true) }), c), round.invited.length);
    const v = h.meeting.view(OWNER, round.id);
    const summary = v.round1
      ? `${v.round1.map(r => `${round.work ? `${r.item}: ` : ''}${r.spread.low}% to ${r.spread.high}%, median ${r.spread.median}%`).join('; ')}. Nobody saw the others before sealing; now everyone sees every estimate and reason, without names.`
      : `${v.progress.round1} of ${v.invited} sealed. Nobody sees anything until everyone has.`;
    return { agent: 'team', ref: round.id, title: `Round 1 sealed: ${round.question}`, summary };
  },

  async talk(h, ask, step, ctx) {
    const round = h.meeting.get(step.round);
    const ids = h.meeting.waitingOn(round);
    ctx.onStatus?.(`${and(ids)} ${ids.length === 1 ? 'reads' : 'read'} every estimate and ${ids.length === 1 ? 'says' : 'say'} what ${ids.length === 1 ? 'it' : 'they'} found…`);
    await together(ids, ctx, (id, c) => askApply(ask, talkPrompt(h, id, round, ctx.app), raw => h.meeting.talk(id, round.id, { remarks: remarksOf(h, raw, round) }), c), round.invited.length);
    const v = h.meeting.view(OWNER, round.id);
    return { agent: 'team', ref: round.id, title: `The talk: ${round.question}`, summary: v.remarks.length ? `${plural(v.remarks.length, 'remark')}, without names: ${v.remarks.map(r => r.text).join(' · ')}` : 'Nobody had anything to add.' };
  },

  async reestimate(h, ask, step, ctx) {
    const round = h.meeting.get(step.round);
    const ids = h.meeting.waitingOn(round);
    ctx.onStatus?.(`${and(ids)} ${ids.length === 1 ? 'seals' : 'seal'} round 2…`);
    await together(ids, ctx, (id, c) => {
      const can = movable(h.meeting.view(id, round.id));
      return askApply(ask, reestimatePrompt(h, id, round, ctx.app), raw => {
        const d = raw && typeof raw === 'object' ? raw : {};
        /* Naming your own entry, or one that isn't there, is dropped rather than refused. */
        const moved = String(d.moved ?? 'none').trim();
        return h.meeting.reestimate(id, round.id, { estimates: estimatesOf(raw, round, false), moved: can.has(moved) ? moved : 'none' });
      }, c);
    }, round.invited.length);
    const v = h.meeting.view(OWNER, round.id);
    const done = !['round2'].includes(v.state);
    return {
      agent: 'team', ref: round.id,
      title: done ? `The team decided: ${round.question}` : `Round 2: ${round.question}`,
      summary: done ? decisionText(v) : `${v.progress.round2} of ${v.progress.round1} sealed again.`,
      ...(v.decision && !v.decision.goes ? { problem: true } : {}),
    };
  },

  async launch(h, ask, step, ctx) {
    const exp = h.experiments.get(step.experiment);
    const ids = h.activeAgents().map(a => a.id);
    ctx.onStatus?.(`${and(ids)} each declare how ${exp.id} reaches customers…`);
    const declared = await together(ids, ctx, (id, c) => askApply(ask, launchPrompt(h, id, exp, ctx.app), raw => (raw && typeof raw === 'object' ? raw : {}), c));
    const details = carefulDeclaration(declared);
    const r = h.experiments.launch(ids[0], exp.id, details);
    const after = h.experiments.get(exp.id);
    if (r.blocked) {
      ctx.app.launch[exp.id] = { ...(ctx.app.launch[exp.id] || {}), at: h.now() };
      const block = blockedLaunch(ctx.app, after);
      const again = block && block.copy && rewritesLeft(h, ctx.app, exp.id) > 0;
      return { agent: 'team', title: `The launch checks blocked ${exp.id}`, summary: `${r.blocked.join(' ')} ${again ? 'The team rewrites it next, in a meeting.' : 'You decide: see Waiting for you.'}`, ref: exp.id, problem: true };
    }
    ctx.app.launch[exp.id] = { ...(ctx.app.launch[exp.id] || {}), at: h.now(), waiting: r.waiting || null };
    if (r.waiting) return { agent: 'team', title: `The team asks you to approve the launch of ${exp.id}`, summary: r.reasons.join(' '), ref: r.waiting };
    return { agent: 'team', title: `The team launched ${exp.id}`, summary: 'It runs now. Bring in real data as it comes.', ref: exp.id };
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

/** Runs steps until the agents need the owner or data, the owner stops them, or max steps are done. A
    meeting is five steps, so a run from an agreed PvE to a launch request takes about a dozen.
    onProgress({ step, done, of }) says how many of the agents are done with the step. */
export async function run(h, ask, { signal, max = 30, onStep, onStatus, onProgress, save } = {}) {
  const done = [];
  for (let i = 0; i < max; i++) {
    if (signal?.aborted) break;
    const step = nextStep(h);
    if (step.kind === 'wait') return { done, waiting: step };
    onStatus?.(describe(step));
    onProgress?.({ step, done: 0, of: 0 });
    const entry = await runStep(h, ask, step, { signal, onStatus, onProgress: p => onProgress?.({ step, ...p }) });
    done.push(entry);
    await save?.();
    onStep?.(entry);
  }
  return { done, waiting: nextStep(h) };
}

/** About how many questions the agents ask Claude before they need the owner again: five for each agent
    in a meeting (draft, vote, estimate, talk, estimate again) and one each for a launch. */
export function questionsAhead(h) {
  const step = nextStep(h);
  if (step.kind === 'wait') return 0;
  const n = h.agents().length ? h.activeAgents().length + toAdd(h).length : h.seats().size;
  if (step.kind === 'launch') return n;
  const left = { draft: 5, vote: 4, estimate: 3, talk: 2, reestimate: 1 }[step.kind] || 5;
  const work = step.round ? h.meeting.get(step.round).work.kind : step.call ? step.call.work : latestAnalysis(h) ? 'experiment' : 'analysis';
  return (left + (work === 'analysis' ? 5 : 0)) * n;
}

/** A line for the step that is about to run. */
export function describe(step) {
  switch (step.kind) {
    case 'team': return 'Adding the agents…';
    case 'draft': return `${step.call ? 'A meeting' : 'Drafting'}: ${step.about} Each agent drafts its own…`;
    case 'vote': return `Voting on the drafts, without names: ${step.about}…`;
    case 'estimate': return `Round 1, each on its own: ${step.about}…`;
    case 'talk': return `The talk, about the gap: ${step.about}…`;
    case 'reestimate': return `Round 2, after the talk: ${step.about}…`;
    case 'launch': return `The team asks to launch ${step.experiment}…`;
    default: return '';
  }
}

/** Lets the team try a blocked launch again, after the owner changed something: one launch, and one
    more rewrite if the copy is what blocks it. */
export function retryLaunch(h, id) {
  const app = appState(h);
  const exp = h.experiments.get(id);
  const prev = app.launch[id] || {};
  app.launch[id] = { ...prev, retried: exp.blocked ? exp.blocked.at : null, extra: (prev.extra || 0) + 1 };
  saveApp(h, app);
}

/** Every explanation is tested or dropped, and the owner wants the team to look for new ones. */
export function lookAgain(h) {
  const app = appState(h);
  const latest = latestAnalysis(h);
  if (latest) app.again = latest.id;
  saveApp(h, app);
}

/** The owner drops a test: one that waits for their yes, or one that runs. */
export function dropTest(h, id, reason = '') {
  return h.store.tx(() => {
    const exp = h.experiments.get(id);
    if (exp.status === 'awaiting_approval') h.approvals.decide(OWNER, exp.approval, 'reject', reason || 'Dropped');
    return h.experiments.abort(OWNER, id, reason || 'Dropped by the owner.');
  });
}

/** The version everyone gets once a test that ran has ended: the winner, or else version A, which was
    there before it. null while it runs, and for a test that never started. */
export function keeps(exp) {
  if (!exp.startedAt || !ENDED.includes(exp.status)) return null;
  const won = (exp.result && exp.result.winner) || null;
  const v = exp.variants.find(x => x.id === won) || exp.variants[0];
  return { version: v.id, name: v.name, won: !!won };
}

/** The owner says that everyone gets that version now, and the test is gone. */
export function shownToAll(h, id) {
  const k = keeps(h.experiments.get(id));
  if (!k) throw new Error('This test hasn’t ended.');
  h.store.tx(() => {
    const app = appState(h);
    app.shown[id] = k.version;
    saveApp(h, app);
    h.log(OWNER, 'experiment.adopted', id, { version: k.version });
  });
}

/** The owner lets everything go on after a pause: the tests start again through the usual checks. What
    can't start stays paused; returns why, as [{ id, reasons }]. */
export function goOn(h, ids = null) {
  if (h.stopped()) h.resume(OWNER);
  const refused = [];
  for (const e of h.store.all('experiment').filter(x => x.status === 'paused' && (!ids || ids.includes(x.id)))) {
    const l = e.launch || {};
    const r = h.experiments.launch(OWNER, e.id, { ...(l.details || {}), dailySpend: l.dailySpend || 0 });
    if (r.blocked) refused.push({ id: e.id, reasons: r.blocked });
  }
  return refused;
}

/** Lets the team hold meetings on a decision it couldn't settle once more. */
export function retryWork(h, key) {
  const app = appState(h);
  app.retries[key] = (app.retries[key] || 0) + 1;
  saveApp(h, app);
}

/** The draft or the agreed PvE, readable even when the harness can't accept it yet. */
export function looseDoc(draft) {
  const d = coerceDraft(draft);
  const metric = m => (m && typeof m === 'object' ? formatMetric(m) : clean(m, 120));
  const kit = k => { if (k == null || k === '') return ''; try { return formatKit(parseKit(k)); } catch { return typeof k === 'string' ? clean(k, 300) : ''; } };
  const items = (list, prefix) => list.map((x, i) => ({ id: clean(x.id, 6) || `${prefix}${i + 1}`, text: clean(x.text, 1000), check: clean(x.check, 1000), metric: metric(x.metric), ui: kit(x.ui) }));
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
  const next = nextStep(h);
  /* Real people still see the versions of a test that has ended: that comes first. Once another test has
     started, it is about that one. */
  const ran = h.store.all('experiment').filter(e => e.startedAt).pop();
  const after = ran && !app.shown[ran.id] && keeps(ran);
  if (after) out.push({ kind: 'after', id: ran.id, text: `${ran.id} "${ran.title}" has ended: show everyone version ${after.version}`, ...after });
  if (next.kind === 'wait' && next.why === 'stuck') {
    const tried = meetingsOn(h, next.work, next.subject).filter(r => !(r.state === 'void' && r.replaced)).slice(-misses(h, next.work, next.subject));
    const last = tried[tried.length - 1];
    out.push({
      kind: 'stuck', id: missKey(next.work, next.subject), by: 'team',
      text: `The team couldn't settle "${last ? last.question : next.work}"`,
      reasons: [...new Set(tried.map(r => (r.decision ? r.decision.why : r.note)).filter(Boolean))],
      tries: tried.length,
    });
  }
  if (h.stopped()) out.push({ kind: 'stopped', id: 'stop', text: 'Everything is paused', reasons: [h.stopState().reason].filter(Boolean) });
  for (const a of h.approvals.list({ status: 'pending' })) out.push({ kind: 'approval', id: a.id, text: a.summary, reasons: a.reasons, by: a.requestedBy, ...(a.type === 'launch' ? { experiment: a.subject } : {}) });
  const exps = h.store.all('experiment');
  if (!h.stopped()) for (const e of exps.filter(x => x.status === 'paused')) out.push({ kind: 'paused', id: e.id, text: `${e.id} "${e.title}" is paused` });
  for (const e of exps.filter(x => x.status === 'draft')) {
    const n = dataNeeds(h, e);
    const block = blockedLaunch(app, e);
    if (n.missing) out.push({ kind: 'data', id: e.id, text: `Connect your data for ${e.id} "${e.title}"`, metrics: n.metrics, payments: n.payments });
    else if (block && !(block.copy && rewritesLeft(h, app, e.id) > 0)) out.push({ kind: 'blocked', id: e.id, text: `The team couldn't launch ${e.id} "${e.title}"`, reasons: block.reasons });
  }
  for (const e of exps.filter(x => x.status === 'running')) out.push({ kind: 'running', id: e.id, text: `${e.id} "${e.title}" runs: bring in its real data as it comes` });
  for (const t of h.tasks.list({ status: 'open' })) out.push({ kind: 'task', id: t.id, text: t.title, plan: t.plan, serves: t.serves, by: t.by, ...(t.experiment ? { experiment: t.experiment } : {}) });
  if (next.kind === 'wait' && next.why === 'tested') out.push({ kind: 'tested', id: next.analysis, text: 'Every explanation in the latest analysis has been tested' });
  return out;
}
