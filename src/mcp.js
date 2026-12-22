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
harness flags it from the owner's data as organic growth. Research it first: no money moves until the team has
picked an analysis that answers its finding. Then the harness puts part of the extra profit the channel brings in
back into it, as a daily fund set aside in the budget. Spend it on what makes that growth bigger, with
spend_request and the growth's id. The fund follows the money every week.

Nobody here owns a piece of work: the team does, and every agent is responsible for all of it. Every analysis,
test design, rewrite of a test, PvE change, spending request and task report is decided in a meeting of all the
agents, run the way the Meeting app runs one, and what the team picks belongs to the team. The owner's own work
needs no meeting.
1. Draft: every agent seals its own draft of the work, or passes. The tool for that kind of work seals your draft
   in the meeting on it, and calls that meeting if none is open: understand_save, experiment_design,
   experiment_revise, pve_propose, spend_request, task_complete. meeting_draft does the same for a meeting you
   name, and passes. Nobody sees any draft until everyone has sealed one or passed, and drafts never carry names.
2. Pick: the drafts open together, in random order; identical drafts merge. You have 3 votes (meeting_vote), all
   on one draft or spread out, sealed until everyone has voted. The draft with the most votes goes on the agenda,
   and one more is drawn at random from the rest, so an awkward draft can't simply be outvoted.
3. Estimate (round 1): for each draft on the agenda, seal the chance that it works, from 0 to 100, with a one-line
   reason and your evidence (meeting_estimate). The meeting says what "works" means for that kind of work.
4. Reveal and talk: every estimate opens at once, without names: the spread, every reason with its evidence, the
   strongest minority argument and the team's record on questions like it. Say what you found, about the gap and
   not the average, in up to 3 remarks (meeting_talk). Remarks carry no names either.
5. Re-estimate (round 2): seal your chance again, and say what moved you most: the id of an estimate or a remark,
   or "none" (meeting_reestimate). The team's answer is the median of round 2.
6. The team goes ahead with the draft on the agenda it gives the better chance (the one with the most votes when
   they are level), if that chance is high enough for the kind of work. The forecast is scored when reality
   answers it: a test's result, the owner's answer, or the owner by hand.

How to work:
1. Call status first. It shows the team's level, what the team may do alone, and what waits for you.
2. Meetings come first: take your part in every meeting that waits for you, at whatever stage it is. Then research
   flagged organic growth (the growth tool).
3. Understand before acting. For a finding or a problem, read understand_guide and draft an analysis: a cause map,
   a finding through every lens, and competing explanations that each predict something the others don't.
4. Once the team has picked an analysis, draft the test of the first explanation in its test order. The team's
   pick becomes the team's test, and its meeting seals everyone's forecast before results exist. Results stay
   hidden until the planned sample, and the test decides itself as the owner's data comes in.
5. Before you design anything customers see, read ui_kit and build from the kit in the PvE: name its libraries
   and the components you want in your prompt, keep effects within its limit, and declare on every version what
   it is built from (ui). Left to itself, a model designs every page in the same default look. With no kit in
   the PvE yet, draft one as a PvE change first.
6. Never try to get around a check or a meeting. If a launch is blocked, fix the cause: draft a rewrite of the
   test. If you think a requirement is wrong, draft a change and say why; relaxing a requirement is always the
   owner's decision.
7. Report honestly. In a meeting, give your own judgment and your evidence, not what you expect the others to
   say. Give evidence for every check, use not_run when you didn't run one, and never say a person tested or
   approved something unless they did.

The team's level rises as its answers (the median of round 2) prove better than the best fixed guess: saying the
same number every time earns nothing, however well chosen. Your own record, from your sealed round 1 estimates,
is for you and the owner to see; the team earns the level. Higher levels may launch, spend and tighten
PvEs below the business PvE without waiting for the owner. Rates and probabilities here are percentages.`;

const ref = z.string().describe('An item reference: <pve>:<id>, like business:R1');
const metricText = z.string().describe('A limit, like "refunds/paid <= 5%" (requirements, constraints), or a goal, like "paid/trial: increase" (preferences)');
const kitShape = z.union([
  z.string(),
  z.object({ libraries: z.array(z.string()), effects: z.array(z.string()).optional(), maxEffects: z.number().int().optional() }),
]);
const item = z.object({
  text: z.string().optional(),
  check: z.string().optional().describe('How to check the requirement'),
  metric: metricText.nullable().optional(),
  ui: kitShape.nullable().optional().describe('Constraints only: the UI kit pages are built from, like "shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page". null removes it.'),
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
const uiUse = z.object({
  libraries: z.array(z.string()).describe('Every UI library the page is built from, like ["shadcn/ui", "Sonner"]'),
  effects: z.number().int().min(0).optional().describe('How many effects (finished, animated pieces) the page uses'),
}).describe('What the page is built from, declared honestly. With a UI kit in the PvE, the launch checks hold it to the kit.');
const version = z.object({
  name: z.string(),
  description: z.string().optional(),
  copy: z.string().optional().describe('The words customers see. The launch checks read them.'),
  price: z.number().optional(),
  currency: z.string().optional(),
  elements: elements.optional(),
  ui: uiUse.optional(),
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
  /* An agent waiting for a seat may start its server: each call is refused until it has one. */
  if ((h.agent(agentId) || {}).status !== 'waiting') h.requireAgent(agentId);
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
    'The team’s level and what the team may do alone, your own record, profit over the last 28 days, the data sources, whether the owner has stopped everything, the meetings waiting for you and at which stage, the team’s requests waiting for the owner, experiments, open findings and gaps in the PvE.',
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
  tool('pve_propose', 'Draft a PvE change',
    'Draft a change. Ops: add {section, item}, update {section, id, item}, remove {section, id}, set {field, value}, '
    + 'create {doc: {id, parent, kind, title, requirements, constraints, preferences}}. Your draft is sealed in the team’s '
    + 'meeting on changes to that PvE (for create, to its parent), where every agent drafts its own; the team picks one '
    + 'and forecasts whether the owner would agree. If the team goes ahead: below the business PvE, adding or tightening '
    + 'a requirement and creating a new PvE apply at once from the team’s level 2. Relaxing, rewording or removing a '
    + 'requirement, changing preferences or scope, and anything on the business PvE always wait for the owner.',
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
  tool('task_create', 'Create a task', 'A piece of work that serves one or more items of a PvE. It belongs to the team: any agent may do the work.',
    { pve: z.string(), title: z.string(), plan: z.string().optional(), serves: z.array(ref).min(1) },
    args => h.tasks.create(me, args));
  tool('task_complete', 'Draft the report of a finished task',
    'Draft the check of every requirement the task serves: pass, fail or not_run, with evidence. Only the owner can report a check done by a person. Your draft is sealed in the team’s meeting on the task, where every agent drafts its own report; the team picks one, and if it gives that report at least even odds of being right, the task is verified, unverified or failed by it.',
    {
      task: z.string(),
      checks: z.array(z.object({ ref, result: z.enum(['pass', 'fail', 'not_run']), evidence: z.string().optional(), checkedBy: z.enum(['agent', 'automated']).optional() })),
      note: z.string().optional(),
    },
    ({ task, ...rest }) => h.tasks.complete(me, task, rest));
  tool('tasks', 'List tasks', 'Tasks, optionally by status: open, verified, unverified, failed.',
    { status: z.enum(['open', 'verified', 'unverified', 'failed']).optional(), pve: z.string().optional() },
    args => h.tasks.list(args), read);

  /* ---- understanding: Wicked Problems ---- */
  tool('understand_guide', 'How to analyse a problem',
    'The method and the lenses of Wicked Problems, with their questions. Read it before understand_save.', {}, () => h.understand.guide(), read);
  tool('understand_save', 'Draft an analysis',
    'Draft an analysis: a three-level cause map, a finding through every lens, at least two competing explanations (each with an observation only it predicts, and a test), a test order, effects at scale, what would overturn the conclusion, and a provisional conclusion. Your draft is sealed in the team’s meeting on that finding (or on the business as a whole), where every agent drafts its own; the analysis the team picks is the one tests are designed from.',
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
  const prob = z.number().min(0).max(100);
  tool('meeting_get', 'Read meetings',
    'One meeting as you may see it, with what it waits for from you, or the list with the stage each meeting waiting for you is at.',
    { round: z.string().optional() },
    ({ round }) => (round ? h.meeting.view(me, round) : h.meeting.list(me)), read);
  tool('meeting_draft', 'Seal your draft, or pass',
    'In a meeting at Draft: seal your own version of the work, in the same shape the tool for that kind of work takes (understand_save, experiment_design, experiment_revise without the experiment, pve_propose, spend_request, task_complete without the task), or pass: true to leave the draft to the others. A sealed draft can’t change. Nobody sees any draft until everyone has sealed one or passed, and drafts never carry names.',
    { round: z.string(), draft: z.record(z.string(), z.any()).optional(), pass: z.boolean().optional() },
    ({ round, draft, pass }) => {
      if (pass) return h.meeting.pass(me, round);
      if (!draft) return { blocked: 'Give your draft, or pass: true.' };
      const { versions, ...rest } = draft;
      return h.meeting.draft(me, round, versions !== undefined && rest.variants === undefined ? { ...rest, variants: versions } : draft);
    });
  tool('meeting_vote', 'Vote on the drafts',
    'In a meeting at Pick: your 3 votes over the drafts, all on one or spread out, 1 to 3 in all, your own draft too. Give { draftId: count }, or a list of draft ids, one vote each. Counts stay hidden until everyone has voted. The draft with the most votes goes on the agenda, and one more is drawn at random from the rest.',
    { round: z.string(), votes: z.union([z.record(z.string(), z.number().int().min(0)), z.array(z.string())]) },
    ({ round, votes }) => h.meeting.vote(me, round, { votes }));
  tool('meeting_estimate', 'Seal round 1',
    'In a meeting at Estimate: for each draft on the agenda (or the one question of a forecast round), the chance that it works, from 0 to 100, with a one-line reason and your evidence. Seal your own judgment: nobody sees anything until everyone has sealed, and then without names.',
    {
      round: z.string(),
      estimates: z.array(z.object({ item: z.string().describe('The id of a draft on the agenda'), probability: prob, reason: z.string(), evidence: evidence.optional() })).optional(),
      probability: prob.optional().describe('With one item on the agenda, instead of estimates'),
      reason: z.string().optional(), evidence: evidence.optional(),
    },
    ({ round, ...rest }) => h.meeting.estimate(me, round, rest));
  tool('meeting_talk', 'Have your say',
    'In a meeting at Talk, after the reveal: what you found, about the gap and not the average. Up to 3 remarks, each about a draft on the agenda or the meeting as a whole, with the PvE item it concerns and your evidence; or none. Remarks carry no names, and the others see them as soon as they are made.',
    {
      round: z.string(),
      remarks: z.array(z.object({
        text: z.string().describe('What you found, in a sentence or two'),
        about: z.string().optional().describe('The id of a draft on the agenda'),
        ref: ref.optional().describe('The PvE item it concerns'),
        evidence: evidence.optional(),
      })).max(3),
    },
    ({ round, remarks }) => h.meeting.talk(me, round, { remarks }));
  tool('meeting_reestimate', 'Seal round 2',
    'In a meeting at Re-estimate: your chance now for each draft on the agenda, and what moved you most: the id of another agent’s round 1 estimate or of a remark that isn’t yours, or "none". The team’s answer is the median of round 2.',
    {
      round: z.string(),
      estimates: z.array(z.object({ item: z.string(), probability: prob })).optional(),
      probability: prob.optional().describe('With one item on the agenda, instead of estimates'),
      moved: z.string().optional(),
    },
    ({ round, ...rest }) => h.meeting.reestimate(me, round, rest));
  tool('meeting_open', 'Ask the team a forecast question',
    'A yes/no question every agent estimates, talks over and estimates again. Link it to an experiment before launch, and it resolves itself when the experiment ends; otherwise the owner scores it. Work needs no question of its own: its meeting forecasts it.',
    {
      question: z.string(), context: z.string().optional(),
      experiment: z.string().optional(),
      resolvesWhen: z.string().optional().describe('"winner:B" (the default) or "no_winner"'),
    },
    args => h.meeting.open(me, args));
  tool('track_record', 'Records',
    'The team’s level and record: its answers scored, its skill, and whether round 2 beat round 1. And your own record, from your sealed round 1 estimates, which only you and the owner see.',
    {}, () => ({ team: h.autonomy.team(), teamRecord: h.meeting.teamRecord(), you: h.autonomy.level(me) }), read);

  /* ---- experiments ---- */
  tool('experiment_design', 'Draft an A/B test',
    'Draft a test in a PvE. The objective is a preference with a metric. Guardrails come from every binding rate in the PvE and above it. '
    + 'baseline and mde are percentages: the current rate and the smallest change worth detecting, in points. '
    + 'A draft that can’t give an answer within maxDays is refused, with what could be detected instead. '
    + 'Your draft is sealed in the team’s meeting on which test to run next, where every agent drafts its own; the team picks one, '
    + 'forecasts whether its new version wins, and the pick becomes the team’s test, with the tasks it needs.',
    {
      pve: z.string(), title: z.string(), hypothesis: z.string(),
      versions: z.array(version).min(2).max(4).describe('The first version is the control: what runs now'),
      objective: z.string().describe('A preference with a metric, like P1 or business:P2'),
      baseline: z.number().describe('The control’s current rate, in percent'),
      mde: z.number().optional().describe('The smallest change worth detecting, in percentage points'),
      mdeRelative: z.number().optional().describe('Or: the smallest change, in percent of the baseline'),
      dailyTraffic: z.number().describe('Units reaching the test per day, counted the way the objective counts them'),
      maxDays: z.number().int().optional(),
      wait: z.number().int().optional().describe('Days before it is clear what someone does: 14 when people pay after a 14-day free trial, 0 (the default) when they decide at once. Each person counts only once those days are over, and the test runs that much longer'),
      guardrails: z.array(metricText).optional().describe('Extra guardrails, as rates'),
      analysis: z.string().optional(), explanation: z.string().optional(),
      tasks: z.array(z.object({ title: z.string(), plan: z.string().optional(), serves: z.array(ref).min(1) })).max(6).optional()
        .describe('The real-world work the test needs, such as building version B. They become the team’s tasks.'),
    },
    ({ versions, ...rest }) => h.experiments.design(me, { ...rest, variants: versions }));
  tool('experiment_revise', 'Draft a rewrite of a test', 'New versions or a new hypothesis for a test that hasn’t launched, for example after a blocked launch. Your draft is sealed in the team’s meeting on rewriting it, where every agent drafts its own; the team picks one. A rewrite cancels the forecast on the earlier versions, and the new one is forecast in that meeting.',
    { experiment: z.string(), versions: z.array(version).optional(), hypothesis: z.string().optional() },
    ({ experiment, versions, hypothesis }) => h.experiments.revise(me, experiment, { variants: versions, hypothesis }));
  tool('experiment_launch', 'Launch a test',
    'Runs the launch checks, then launches the team’s test or asks the owner: below the team’s launch level, every launch waits for the owner. If the checks block it, draft a rewrite. Declare tracking, audience, AI contact and cancellation honestly.',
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
    'Runs the launch checks on versions without launching anything, including the UI kit in the PvE.',
    { versions: z.array(version.extend({ id: z.string().optional() })), ...launchShape,
      pve: z.string().optional().describe('The PvE the page serves: its UI kits and those above it apply. Without it, the business PvE’s.') },
    ({ versions, pve, ...rest }) => checkLaunch({ variants: versions.map((v, i) => ({ id: v.id || 'ABCD'[i], ...v })), ...rest }, { stopped: h.stopped(), policy: h.policy(), kits: h.pve.uiKits(pve || null) }), read);

  tool('ui_kit', 'Before you design anything',
    'The UI kit the PvE binds pages to: the libraries every page is built from, the libraries for effects and how many effects a page may use, with how to build from it. Read it before you design anything customers see. With no kit, or with catalog, it also lists well-known libraries by role, to draft a kit from: a starting list, not binding.',
    { pve: z.string().optional().describe('The PvE the page serves: its kits and those above it apply. Without it, the business PvE’s.'),
      catalog: z.boolean().optional().describe('Also list well-known libraries by role') },
    ({ pve, catalog }) => h.ui(pve, { withCatalog: !!catalog }), read);

  tool('spend_request', 'Ask to spend money',
    'Draft a request to spend an amount today on something that serves an item in the PvE. Your draft is sealed in the team’s meeting on spending, where every agent drafts its own; the team picks one and goes ahead if it gives it at least even odds of earning back more than it costs. Then: within the team’s daily limit and the business budget it is granted; above the limit it waits for the owner. With growth, the money comes from that growth’s fund instead of the team’s limit. A grant covers the day it is granted.',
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
