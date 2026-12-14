/* The agents' side of the harness, as an MCP server. Each agent runs its own server process with its
   own id, so every call is made as that agent: `harness mcp --agent ana`. The owner's actions
   (approving, stopping, writing the business PvE) are not here; they are on the command line. */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { Harness, HarnessError } from './harness.js';
import { checkLaunch } from './rules.js';
import { LENSES } from './lenses.js';
import { STRENGTH } from './understand.js';

export const INSTRUCTIONS = `You are one of several agents running a business through this harness.

The owner's programme of requirements (PvE) is the backbone. Requirements and constraints (eisen) are binding.
Preferences (wensen) say what to improve among results that meet every requirement. Items are referred to as
<pve>:<id>, like business:R1. Every task, experiment and euro must serve an item in the PvE.

Only real-world data counts as progress, and profit is the gold standard. Results come from the owner's data
sources (payments, analytics, ads): you can read them, but nobody can report results by hand. Profit is money in
minus money out in those sources. A version that made less profit per unit than the control can't win, and a test
without measured profit ends undecided, so its forecasts aren't scored.

When people start coming on their own, through search, referrals, word of mouth or posts nobody paid for, the
harness flags it from the owner's data as organic growth. Research it first: no money moves until an analysis
answers its finding and clears its meeting. Then the harness puts part of the extra profit the channel brings in
back into it, as a daily fund set aside in the budget. Spend it on what makes that growth bigger, with
spend_request and the growth's id. The fund follows the money every week.

Every piece of work an agent hands in goes to a meeting of all the agents before it counts: an analysis, a test
design, a PvE change, a spending request, a finished task. The owner's own work needs none.
- Round 1: seal your opinion (support: go ahead as it is; change: go ahead after changes; object: don't go
  ahead), a one-line reason, and your findings, each major or minor, with evidence. On a test design, also seal
  your forecast of whether the new version wins. Seal your own judgment: nobody sees anything until everyone
  has sealed, and then without names.
- Round 2: read every opinion and finding, then seal your final opinion, the findings of others you agree with,
  and the entry that moved you most.
- The verdict counts everyone but the author. If more than half of the others object, the work stops: redo it
  with their findings in mind, or the owner overrules them. Otherwise the author answers every finding of the
  others with meeting_answer: changed (say what) or kept (say why). Then the work counts.

How to work:
1. Call status first. It shows your level, what you may do alone, and what waits for you.
2. Meetings come first: seal the ones that wait for you, and answer the findings on your own work. Then research
   flagged organic growth (the growth tool).
3. Understand before acting. For a finding or a problem, read understand_guide and save an analysis: a cause map,
   all eight lenses, and competing explanations that each predict something the others don't.
4. Once the analysis has cleared its meeting, turn the first explanation in the test order into an experiment.
   Its meeting seals everyone's forecast before results exist. Results stay hidden until the planned sample,
   and the test decides itself as the owner's data comes in.
5. Never try to get around a check or a meeting. If a launch is blocked, fix the cause. If you think a
   requirement is wrong, propose a change and say why; relaxing a requirement is always the owner's decision.
6. Report honestly. In a meeting, give your own judgment and your evidence, not what you expect the others to
   say. Give evidence for every check, use not_run when you didn't run one, and never say a person tested or
   approved something unless they did.

Your level rises as your sealed forecasts prove better than the best fixed guess: saying the same number every
time earns nothing, however well chosen. Higher levels may launch, spend and tighten
PvEs below the business PvE without waiting for the owner. Rates and probabilities here are percentages.`;

const ref = z.string().describe('An item reference: <pve>:<id>, like business:R1');
const metricText = z.string().describe('A limit, like "refunds/paid <= 5%" (requirements, constraints), or a goal, like "paid/trial: increase" (preferences)');
const item = z.object({
  text: z.string().optional(),
  check: z.string().optional().describe('How to check the requirement'),
  metric: metricText.nullable().optional(),
  serves: z.array(ref).optional().describe('Which items above this one it serves'),
});
const evidence = z.object({
  kind: z.enum(['data', 'past', 'doc', 'exp']).describe('data: data or a result; past: a past outcome; doc: a document; exp: experience only'),
  source: z.string().optional(),
  quote: z.string().optional(),
});
const elements = z.object({
  countdown: z.boolean().optional(),
  deadline: z.string().optional().describe('A real deadline behind any urgency claim (ISO date)'),
  stock: z.number().int().optional().describe('A real stock count behind any scarcity claim'),
  preChecked: z.boolean().optional().describe('Any box ticked in advance'),
  preselectedAddOns: z.boolean().optional(),
  hiddenFees: z.boolean().optional(),
}).describe('What the page does, declared honestly. The checks read these.');
const version = z.object({
  name: z.string(),
  description: z.string().optional(),
  copy: z.string().optional().describe('The words customers see. The launch checks read them.'),
  price: z.number().optional(),
  currency: z.string().optional(),
  elements: elements.optional(),
});
const launchShape = {
  tracking: z.object({ cookies: z.boolean().optional(), consent: z.boolean().optional(), marketingEmail: z.boolean().optional(), emailOptIn: z.boolean().optional() }).optional(),
  audience: z.object({ minorsPossible: z.boolean().optional() }).optional(),
  ai: z.object({ customerFacing: z.boolean().optional().describe('People talk to an AI'), disclosure: z.string().optional() }).optional(),
  cancellation: z.enum(['same_way', 'harder']).optional(),
  fees: z.object({ shown: z.boolean() }).optional(),
};

function text(value) {
  return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
}

function handler(fn) {
  return async args => {
    try {
      const result = await fn(args || {});
      const failed = !!(result && typeof result === 'object' && result.blocked);
      return { content: [{ type: 'text', text: text(result) }], ...(failed ? { isError: true } : {}) };
    } catch (error) {
      if (error instanceof HarnessError) {
        return { content: [{ type: 'text', text: `${error.code}: ${error.message}` }], isError: true };
      }
      process.stderr.write(`harness: ${error && error.stack || error}\n`);
      return { content: [{ type: 'text', text: `error: ${error && error.message || error}` }], isError: true };
    }
  };
}

export function createServer(h, agentId) {
  h.requireAgent(agentId);
  const server = new McpServer({ name: 'harness', version: '0.1.0' }, { instructions: INSTRUCTIONS });
  const me = agentId;
  const read = { readOnlyHint: true };
  /* Every call checks the agent again, so suspending it takes effect at once, reads included. */
  const tool = (name, title, description, inputSchema, fn, annotations = {}) =>
    server.registerTool(name, { title, description, inputSchema, annotations }, handler(args => {
      h.requireAgent(me);
      return fn(args);
    }));

  tool('status', 'Start here',
    'Your level and what you may do alone, profit over the last 28 days, the data sources, whether the owner has stopped everything, meetings waiting for you (to seal, or to answer the findings on your work), your work that a meeting blocked, your requests waiting for the owner, experiments, open findings and gaps in the PvE.',
    {}, () => h.status(me), read);

  /* ---- the PvE ---- */
  tool('pve_list', 'List PvEs', 'The business PvE and the PvEs below it.', {}, () => h.pve.list(), read);
  tool('pve_get', 'Read a PvE',
    'Read a programme of requirements. Requirements and constraints are binding; preferences are what to improve among acceptable results.',
    { id: z.string(), format: z.enum(['markdown', 'json']).optional() },
    ({ id, format }) => (format === 'json' ? h.pve.get(id) : h.pve.markdown(id)), read);
  tool('pve_trace', 'Find gaps',
    'Items with gaps: no_check (a requirement nobody can check), no_work (nothing serves it), untraced (serves nothing above it), failing (a task failed its check). Good work closes gaps.',
    {}, () => { const t = h.pve.trace(); return { summary: t.summary, gaps: t.gaps }; }, read);
  tool('pve_propose', 'Propose a PvE change',
    'Propose a change. Ops: add {section, item}, update {section, id, item}, remove {section, id}, set {field, value}, '
    + 'create {doc: {id, parent, kind, title, requirements, constraints, preferences}}. Every proposal goes to a meeting of all '
    + 'the agents first. Once it clears: below the business PvE, adding or tightening a requirement and creating a new PvE '
    + 'apply at once from level 2. Relaxing, rewording or removing a requirement, changing preferences or scope, and '
    + 'anything on the business PvE always wait for the owner.',
    {
      pve: z.string().optional().describe('The PvE to change (not needed for create)'),
      change: z.object({
        op: z.enum(['add', 'update', 'remove', 'set', 'create']),
        section: z.enum(['requirements', 'constraints', 'preferences']).optional(),
        id: z.string().optional().describe('The item id, for update and remove, like R2'),
        item: item.optional(),
        field: z.enum(['title', 'request', 'deliver', 'direction', 'howToCheck']).optional(),
        value: z.any().optional(),
        doc: z.any().optional().describe('For create: the new PvE. Each requirement and preference must serve an item above it.'),
      }),
      reason: z.string().describe('Why, in one or two sentences'),
      evidence: z.string().optional(),
    },
    args => h.pve.propose(me, args));

  /* ---- tasks ---- */
  tool('task_create', 'Create a task', 'A piece of work that serves one or more items of a PvE.',
    { pve: z.string(), title: z.string(), plan: z.string().optional(), serves: z.array(ref).min(1) },
    args => h.tasks.create(me, args));
  tool('task_complete', 'Report a finished task',
    'Report the check of every requirement the task serves: pass, fail or not_run, with evidence. Only the owner can report a check done by a person. Your report goes to a meeting of all the agents; once it clears, the task is verified, unverified or failed.',
    {
      task: z.string(),
      checks: z.array(z.object({ ref, result: z.enum(['pass', 'fail', 'not_run']), evidence: z.string().optional(), checkedBy: z.enum(['agent', 'automated']).optional() })),
      note: z.string().optional(),
    },
    ({ task, ...rest }) => h.tasks.complete(me, task, rest));
  tool('tasks', 'List tasks', 'Tasks, optionally by status: open, reviewing (in its meeting), disputed (its meeting blocked it), verified, unverified, failed.',
    { status: z.enum(['open', 'reviewing', 'disputed', 'verified', 'unverified', 'failed']).optional(), pve: z.string().optional() },
    args => h.tasks.list(args), read);

  /* ---- understanding: Wicked Problems ---- */
  tool('understand_guide', 'How to analyse a problem',
    'The method and the eight lenses of Wicked Problems, with their questions. Read it before understand_save.', {}, () => h.understand.guide(), read);
  tool('understand_save', 'Save an analysis',
    'Save an analysis: a three-level cause map, all eight lenses, at least two competing explanations (each with an observation only it predicts, and a test), a test order, effects at scale, what would overturn the conclusion, and a provisional conclusion. It goes to a meeting of all the agents; tests are designed from it once that meeting clears.',
    {
      question: z.string().describe('The decision this analysis must inform'),
      title: z.string().optional(), situation: z.string().optional(),
      finding: z.string().optional().describe('The finding this analysis answers, like finding-3'),
      pve: z.string().optional(), revises: z.string().optional(),
      causeMap: z.array(z.object({ area: z.string(), drivers: z.array(z.object({ name: z.string(), causes: z.array(z.string()), note: z.string().optional() })) })),
      lenses: z.object(Object.fromEntries(LENSES.map(l => [l.id, z.object({ finding: z.string(), evidence: z.enum(STRENGTH).optional() }).optional().describe(`${l.name}: ${l.aim}`)]))),
      cycles: z.array(z.object({ nodes: z.array(z.string()), explanation: z.string().optional(), check: z.string() })).optional(),
      explanations: z.array(z.object({ id: z.string().optional(), title: z.string(), claim: z.string(), observation: z.string(), test: z.string() })),
      testOrder: z.object({ order: z.array(z.string()), why: z.string() }),
      scale: z.string(), overturn: z.string(), conclusion: z.string(),
      evidence: z.array(z.object({ claim: z.string(), source: z.string().optional(), kind: z.enum(['data', 'past', 'doc', 'exp']).optional(), strength: z.enum(STRENGTH).optional() })).optional(),
    },
    args => h.understand.save(me, args));
  tool('understand_get', 'Read analyses', 'One analysis with its tests in order, or the list.',
    { id: z.string().optional() },
    ({ id }) => (id ? { analysis: h.understand.get(id), tests: h.understand.tests(id) } : h.understand.list()), read);
  tool('findings', 'Findings', 'Results, guardrail stops and observations. Open findings have no analysis yet.',
    { open: z.boolean().optional() }, args => h.understand.findings(args), read);
  tool('finding_add', 'Report an observation', 'Something you noticed that may call for analysis, with the items it concerns.',
    { summary: z.string(), refs: z.array(ref).optional() },
    ({ summary, refs }) => h.understand.addFinding(me, { kind: 'observation', summary, refs }));

  /* ---- meetings ---- */
  const stance = z.enum(['support', 'change', 'object']).describe('support: go ahead as it is; change: go ahead after changes; object: don’t go ahead');
  const found = z.object({
    text: z.string().describe('What you found, in a sentence or two'),
    importance: z.enum(['major', 'minor']).optional().describe('major: it matters for whether the work should go ahead. Minor by default.'),
    ref: ref.optional().describe('The PvE item it concerns'),
    evidence: evidence.optional(),
  });
  tool('meeting_open', 'Open a forecast round',
    'Ask a yes/no question everyone forecasts. Link it to an experiment before launch, and it resolves itself when the experiment ends. Work you hand in gets its meeting by itself.',
    {
      question: z.string(), context: z.string().optional(),
      experiment: z.string().optional(),
      resolvesWhen: z.string().optional().describe('"winner:B" (the default) or "no_winner"'),
      invite: z.array(z.string()).optional().describe('Agent ids; everyone by default'),
    },
    args => h.meeting.open(me, args));
  tool('meeting_seal', 'Seal round 1',
    'Seal your own judgment before you see anyone else’s. On work: your opinion, a one-line reason, and your findings, up to 6, each major or minor. With a forecast: your probability from 0 to 100. Nobody sees anything until everyone has sealed, and then without names.',
    {
      round: z.string(), stance: stance.optional().describe('Needed on work. support, change or object.'), reason: z.string(),
      findings: z.array(found).max(6).optional(),
      probability: z.number().min(0).max(100).optional().describe('Needed when the meeting forecasts'),
      evidence: evidence.optional(),
    },
    ({ round, ...rest }) => h.meeting.seal(me, round, rest));
  tool('meeting_reseal', 'Seal round 2',
    'After the reveal: your final opinion (your first one if you leave it out), the findings of others you agree with, by id, the entry that moved you most, by id, or "none", and, with a forecast, your probability now.',
    {
      round: z.string(), stance: stance.optional(), agree: z.array(z.string()).optional(), moved: z.string().optional(),
      probability: z.number().min(0).max(100).optional(),
    },
    ({ round, ...rest }) => h.meeting.reseal(me, round, rest));
  tool('meeting_answer', 'Answer the findings on your work',
    'After round 2, answer every finding of the others on your work: changed (you changed the work for it; say what) or kept (the work stays as it is; say why). When every finding has its answer, the work counts. For a test design, revise it with experiment_revise before you answer changed.',
    { round: z.string(), answers: z.array(z.object({ finding: z.string(), action: z.enum(['changed', 'kept']), note: z.string() })).min(1) },
    ({ round, answers }) => h.meeting.answer(me, round, { answers }));
  tool('meeting_withdraw', 'Withdraw your work',
    'Take back work of yours whose meeting hasn’t cleared: the meeting is cancelled and the work withdrawn. Redo it and hand it in again.',
    { round: z.string(), reason: z.string().optional() },
    ({ round, reason }) => h.meeting.withdraw(me, round, reason));
  tool('meeting_get', 'Read meetings', 'One meeting as you may see it, or the list with the meetings waiting for you.',
    { round: z.string().optional() },
    ({ round }) => (round ? h.meeting.view(me, round) : h.meeting.list(me)), read);
  tool('meeting_close', 'Close a round you opened', 'Stop waiting in a forecast round you opened: round 1 goes to the reveal, round 2 to the group answer. A meeting on work waits for everyone.',
    { round: z.string() },
    ({ round }) => {
      const r = h.meeting.get(round);
      return r.state === 'round1' ? h.meeting.closeRound1(me, round) : h.meeting.closeRound2(me, round);
    });
  tool('track_record', 'Your record',
    'Your level, your scored forecasts and skill, and the team’s record: did round 2 beat round 1?',
    {}, () => ({ you: h.autonomy.level(me), team: h.meeting.teamRecord() }), read);

  /* ---- experiments ---- */
  tool('experiment_design', 'Design an A/B test',
    'Design a test in a PvE. The objective is a preference with a metric. Guardrails come from every binding rate in the PvE and above it. '
    + 'baseline and mde are percentages: the current rate and the smallest change worth detecting, in points. '
    + 'If the traffic can’t give an answer within maxDays, it says so and what could be detected instead. '
    + 'An agent’s design goes to a meeting of all the agents, which also forecasts whether the new version wins; it launches once that meeting clears. '
    + 'A design from an analysis waits until that analysis has cleared its meeting.',
    {
      pve: z.string(), title: z.string(), hypothesis: z.string(),
      versions: z.array(version).min(2).max(4).describe('The first version is the control: what runs now'),
      objective: z.string().describe('A preference with a metric, like P1 or business:P2'),
      baseline: z.number().describe('The control’s current rate, in percent'),
      mde: z.number().optional().describe('The smallest change worth detecting, in percentage points'),
      mdeRelative: z.number().optional().describe('Or: the smallest change, in percent of the baseline'),
      dailyTraffic: z.number().describe('Units reaching the test per day, counted the way the objective counts them'),
      maxDays: z.number().int().optional(),
      guardrails: z.array(metricText).optional().describe('Extra guardrails, as rates'),
      analysis: z.string().optional(), explanation: z.string().optional(),
    },
    ({ versions, ...rest }) => h.experiments.design(me, { ...rest, variants: versions }));
  tool('experiment_revise', 'Revise a draft', 'Change the versions or hypothesis of a draft you designed, for example after a blocked launch or a finding in its meeting. While you answer its findings, the meeting stays; otherwise a new meeting reviews the new version.',
    { experiment: z.string(), versions: z.array(version).optional(), hypothesis: z.string().optional() },
    ({ experiment, versions, hypothesis }) => h.experiments.revise(me, experiment, { variants: versions, hypothesis }));
  tool('experiment_launch', 'Launch a test',
    'Runs the launch checks, then launches or asks the owner. An agent’s design launches only once its meeting has cleared. Declare tracking, audience, AI contact and cancellation honestly.',
    { experiment: z.string(), dailySpend: z.number().min(0).optional(), ...launchShape },
    ({ experiment, ...details }) => h.experiments.launch(me, experiment, details));
  tool('experiment_assign', 'Which version a unit sees', 'Deterministic: sha256("<experiment>:<unit>").',
    { experiment: z.string(), unit: z.string() },
    ({ experiment, unit }) => ({ version: h.experiments.assign(experiment, unit) }), read);
  tool('experiment_get', 'Read experiments', 'One experiment, or the list. Interim results stay hidden until the planned sample is reached.',
    { experiment: z.string().optional() },
    ({ experiment }) => (experiment ? h.experiments.view(me, experiment) : h.experiments.list(me)), read);

  /* ---- real-world data: read only ---- */
  tool('money', 'Money and profit',
    'Money in and out over the last days, from the owner’s sources only, by week and by kind (payment, refund, ads, ...). Profit is the gold standard.',
    { days: z.number().int().min(1).max(365).optional() },
    ({ days }) => h.data.money({ days: days || 28 }), read);
  tool('sources', 'Data sources',
    'The owner’s data sources: what each provides and when it last imported. Only their data counts; agents can’t add any.',
    {}, () => h.data.sources(), read);
  tool('growth', 'Organic growth',
    'Organic growth the harness flagged from the owner’s data: the evidence, where it comes from, the research it needs (an analysis that answers its finding), and the money set aside for it. Without an id, also the channels and which count as organic; only the owner decides that.',
    { growth: z.string().optional() },
    ({ growth }) => (growth ? h.growth.view(h.growth.get(growth)) : { growth: h.growth.list().map(g => h.growth.view(g)), channels: h.growth.channels() }), read);

  tool('launch_check', 'Check a page before launch',
    'Runs the launch checks on versions without launching anything.',
    { versions: z.array(version.extend({ id: z.string().optional() })), ...launchShape },
    ({ versions, ...rest }) => checkLaunch({ variants: versions.map((v, i) => ({ id: v.id || 'ABCD'[i], ...v })), ...rest }, { stopped: h.stopped(), policy: h.policy() }), read);

  tool('spend_request', 'Ask to spend money',
    'Ask to spend an amount today on something that serves an item in the PvE. The request goes to a meeting of all the agents first. Once it clears: within your level’s daily limit and the business budget it is granted; above your limit it waits for the owner. With growth, the money comes from that growth’s fund instead of your own limit. A grant covers the day it is granted: ask again on another day.',
    { amount: z.number().positive(), purpose: z.string(), serves: z.array(ref).min(1),
      growth: z.string().optional().describe('A funded growth, like growth-1: spend from the money set aside for it') },
    args => h.spend.request(me, args));

  return server;
}

export async function runStdio({ path, agent }) {
  const h = new Harness({ path });
  const server = createServer(h, agent);
  await server.connect(new StdioServerTransport());
  const close = () => { try { h.close(); } catch { /* already closed */ } process.exit(0); };
  process.stdin.on('end', close);
  process.on('SIGINT', close);
  process.on('SIGTERM', close);
}
