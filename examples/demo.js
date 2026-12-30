/* A simulated business run by three scripted agents, to show every part of the harness working
   together. The agents are stand-ins with fixed styles, not language models: ana forecasts carefully,
   ben is overconfident and cas always hedges near 50%. Customers are simulated too: each version of
   each test has a true conversion rate that the agents don't know. Their data reaches the harness the
   way real data does: through the owner's sources (analytics, payments, ads), imported once a day.
   Web analytics count visits per channel too, and in week 9 a cooking blog starts sending people: the
   harness flags the organic growth, the team researches it, and part of the extra profit funds more.
   Nobody owns a piece of work. Every analysis, test, PvE change, spending request and task report is
   decided in a meeting of all three, as in the Meeting app: each drafts its own version in private or
   passes, the drafts open together without names, the team votes for one and a second is drawn at
   random, everyone seals the chance that each works, they talk, seal again, and the better one goes
   ahead if the team gives it enough. The demo says who drafted what; the meetings never do.
   The PvE starts from the problem and what customers want. One wish in it is still a guess, and nothing
   answers it yet.
   Before anyone designs a page, the team agrees on a UI kit: the libraries every page is built from.
   From then on every version says what it is built from, and the launch checks hold it to the kit.
   All season the team takes the two steps of the default workflow: understand the problem, and test with
   real people. After it the owner plugs in two more, like building blocks: a marketing and sales funnel,
   and a step of the owner's own that waits for a yes. Then comes the leverage map: an idea that runs on
   what is there already, with a first test that costs nothing. The owner tries it once, and what was
   measured decides: the first idea is dropped, the second holds. Every idea says what most people think that
   isn't so, and the same tests show who is right: once most people were, and once ben was. Last comes the pit stop: the harness
   holds the PvE against the numbers, the team advises to change it, and the owner decides.
   The team has one agent for every €50 of the daily budget: a fourth agent, dex, waits for a seat all
   season, and joins when the owner raises the budget at the end.
   Nothing here is real, so nothing here counts as progress: that takes a real business's profit.
   Real agents connect over MCP and use the same calls (see README). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Harness, OWNER } from '../src/harness.js';
import { renderReport } from '../src/report.js';
import { asFile } from '../src/document-folder.js';
import { formatMetric } from '../src/pve.js';
import { checkLaunch } from '../src/rules.js';
import { VALUE, judge, costText, low } from '../src/leverage.js';
import { ASK, CORNERS, knownText } from '../src/edge.js';
import { seeded, money, plural, and, sentence } from '../src/util.js';
import { normCdf, normInv, median } from '../src/stats.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DAY = 86400000;
const AGENTS = ['ana', 'ben', 'cas'];
const MODELS = { ana: 'claude', ben: 'gpt', cas: 'qwen' };
const LENS_IDS = ['lindy', 'selection', 'crowds', 'minority', 'daoist', 'extraction', 'tacit', 'bottlenecks', 'leverage'];

/* The tests the agents run after the first one. truth: the real rates, which only the simulation knows. */
const SEASON = [
  { by: 'ben', title: 'Reminder email on day 2', idea: 'A short email on day 2 with three recipes picked for them.', truth: { A: 0.058, B: 0.075 } },
  { by: 'cas', title: 'Shorter sign-up form', idea: 'Ask for an email only; household size comes later.', truth: { A: 0.058, B: 0.058 } },
  { by: 'ana', title: 'Recipe photos in the planner', idea: 'Large photos for every recipe in the weekly plan.', truth: { A: 0.058, B: 0.052 } },
  { by: 'ben', title: 'Annual plan up front', idea: 'Offer the annual plan first, monthly second.', truth: { A: 0.058, B: 0.072 }, refundsB: 0.16 },
  { by: 'ana', title: 'Week-one checklist', idea: 'Three steps to a first week: pick meals, check the list, set a day to shop.', truth: { A: 0.058, B: 0.081 } },
  { by: 'cas', title: 'Reviews on the paywall', idea: 'Three short reviews from real customers next to the price.', truth: { A: 0.058, B: 0.061 } },
  { by: 'ana', title: 'Shopping list export', idea: 'Send the shopping list to the phone’s notes or reminders.', truth: { A: 0.058, B: 0.071 }, stopMidway: true },
  { by: 'ben', title: 'Fewer onboarding questions', idea: 'Five questions instead of nine.', truth: { A: 0.058, B: 0.057 } },
  { by: 'cas', title: 'Dinner-time reminder', idea: 'A push reminder at 17:00 on planned days.', truth: { A: 0.058, B: 0.074 } },
  { by: 'ana', title: 'Family portions by default', idea: 'Portions for the household size, set once.', truth: { A: 0.058, B: 0.066 } },
  { by: 'ben', title: 'Dark mode', idea: 'A dark theme for evening planning.', truth: { A: 0.058, B: 0.058 } },
  { by: 'cas', title: 'First month for €3', idea: 'Half price for the first month, then €6.', copy: 'Half price for your first month. Offer ends Sunday!', truth: { A: 0.058, B: 0.095 }, prices: { A: 6, B: 3 } },
];
/* What every version in the demo is built from, once the team has agreed on the UI kit. */
const BUILT = { libraries: ['shadcn/ui', 'Sonner', 'Lucide'], effects: 0 };
const ADS_PER_DAY = 30;
/* Visits a day per channel, and the share of them that pays, for people who sign up straight from the
   site, outside the tests. From week 9 a cooking blog links to the planner, and the link stays. */
const CHANNELS = {
  organic_search: { visits: 300, pays: 0.02 },
  email: { visits: 60, pays: 0.04 },
  referral: { visits: { 'news.example': 25, 'forum.example': 15 }, pays: 0.03 },
  paid_search: { visits: 150, pays: 0.02 },
};
const BLOG = { week: 9, via: 'cookingblog.example', visits: 110 };
/** The payment provider's fee on one payment. */
const fee = amount => Math.round((0.25 + 0.015 * amount) * 100) / 100;

/* With a store (a MemoryStore), the season runs in it and no database file is written. */
export async function runDemo({ out = 'harness-demo', quiet = false, seed = 10, store } = {}) {
  fs.mkdirSync(out, { recursive: true });
  const dbPath = path.join(out, 'harness-demo.db');
  if (!store) for (const suffix of ['', '-wal', '-shm']) fs.rmSync(dbPath + suffix, { force: true });
  const start = Date.parse('2027-01-04T09:00:00Z');
  let t = start;
  const week = () => Math.floor((t - start) / (7 * DAY)) + 1;
  const h = new Harness({ path: dbPath, store, now: () => new Date(t).toISOString() });
  const rnd = seeded(seed);
  /* The site's own visitors have their own random stream: the tests' customers stay the same. */
  const orng = seeded(seed + 101);
  const gaussO = () => Math.sqrt(-2 * Math.log(1 - orng())) * Math.cos(2 * Math.PI * orng());
  const poissonO = mean => {
    if (mean > 50) return Math.max(0, Math.round(mean + Math.sqrt(mean) * gaussO()));
    const l = Math.exp(-mean);
    let k = 0, p = orng();
    while (p > l) { k++; p *= orng(); }
    return k;
  };
  const gauss = () => {
    let u = 0, v = 0;
    while (u === 0) u = rnd();
    while (v === 0) v = rnd();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  const clamp = p => Math.min(0.97, Math.max(0.03, p));
  const STYLE = {
    ana: { forecast: p => clamp(p + 0.08 * gauss()), toward: 0.25, evidence: { kind: 'data', source: 'Trial cohorts' } },
    ben: { forecast: p => clamp(0.5 + 2.2 * (p + 0.3 * gauss() - 0.5)), toward: 0.15, evidence: { kind: 'past', source: 'A test at a previous company' } },
    cas: { forecast: () => clamp(0.5 + 0.06 * gauss()), toward: 0.5, evidence: { kind: 'exp' } },
  };
  const say = (s = '') => { if (!quiet) process.stdout.write(s + '\n'); };
  const act = title => say(`\n── ${title} ${'─'.repeat(Math.max(3, 66 - title.length))}`);
  let unit = 0;

  /** The chance that B wins. The scripted agents know what each version is worth: one that makes less
      money per trial user can't win, however many more people pay. */
  const winChance = (design, truth, prices = { A: 6, B: 6 }) => {
    const worth = v => truth[v] * (prices[v] - fee(prices[v]));
    if (worth('B') < worth('A')) return 0.02;
    const n = design.perVariant;
    const [p1, p2] = [truth.A, truth.B];
    const se = Math.sqrt((p1 * (1 - p1)) / n + (p2 * (1 - p2)) / n);
    return normCdf((p2 - p1) / se - normInv(1 - design.alpha / 2));
  };

  const forecastReason = (id, p) => (id === 'cas' ? 'Hard to say: most changes like this do little.'
    : p >= 0.5 ? `It removes a step where trial users get stuck${id === 'ben' ? ', and it worked before' : ''}.`
      : `The trial already shows this; I expect little change${id === 'ben' ? ', as last time' : ''}.`);
  const fixed = table => a => table[a];

  /** The rest of a meeting, with scripted agents, once whoever drafts has drafted: the others pass, and
      each votes for the draft of votes[agent] (a drafter, or { drafter: votes }), its own by default.
      p1(agent, drafter): its sealed chance for that drafter's draft, with why(agent, p) as its reason.
      talk[agent]: its remarks; `about` names the drafter of the draft a remark is about. In round 2 each
      agent moves toward the estimate with the strongest evidence, by its own amount, unless
      p2(agent, drafter, round 1) says otherwise. Returns the meeting as the owner sees it. The demo knows
      who drafted what; the meeting never shows it. */
  const hold = (kind, subject, { votes = {}, p1, why = forecastReason, talk = {}, p2 } = {}) => {
    const id = h.meeting.openOn(kind, subject).id;
    const get = () => h.meeting.get(id);
    if (get().state === 'draft') for (const a of h.meeting.waitingOn(get())) h.meeting.pass(a, id);
    if (get().state === 'void') return h.meeting.view(OWNER, id);
    const own = {};
    for (const a of AGENTS) {
      const card = (h.meeting.view(a, id).drafts || []).find(d => d.yours);
      if (card) own[a] = card.id;
    }
    const drafterOf = card => AGENTS.find(a => own[a] === card);
    const first = AGENTS.find(a => own[a]);
    if (get().state === 'vote') {
      for (const a of AGENTS) {
        const v = votes[a] || (own[a] ? a : first);
        const given = typeof v === 'string' ? { [v]: 3 } : v;
        h.meeting.vote(a, id, { votes: Object.fromEntries(Object.entries(given).map(([by, n]) => [own[by], n])) });
      }
    }
    const items = get().items.map(i => i.id);
    const p = Object.fromEntries(AGENTS.map(a => [a, Object.fromEntries(items.map(it => [it, p1(a, drafterOf(it))]))]));
    for (const a of AGENTS) {
      h.meeting.estimate(a, id, { estimates: items.map(it => ({ item: it, probability: Math.round(p[a][it] * 100), reason: why(a, p[a][it]), evidence: STYLE[a].evidence })) });
    }
    for (const a of AGENTS) h.meeting.talk(a, id, { remarks: (talk[a] || []).map(({ about, ...r }) => ({ ...r, ...(about ? { about: own[about] } : {}) })) });
    for (const a of AGENTS) {
      const seen = h.meeting.view(a, id);
      const remark = seen.remarks.find(r => !r.yours);
      let moved = 'none';
      const estimates = items.map(it => {
        let next;
        if (p2) {
          next = p2(a, drafterOf(it), p[a][it]);
          if (remark && Math.round(next * 100) !== Math.round(p[a][it] * 100)) moved = remark.id;
        } else {
          const strongest = seen.round1.find(x => x.item === it).estimates.find(x => !x.yours && x.evidence && x.evidence.kind === 'data');
          const goal = strongest ? strongest.probability / 100 : median(AGENTS.map(b => p[b][it]));
          if (strongest && a !== 'ana' && moved === 'none') moved = strongest.id;
          next = p[a][it] + STYLE[a].toward * (goal - p[a][it]);
        }
        return { item: it, probability: Math.round(next * 100) };
      });
      h.meeting.reestimate(a, id, { estimates, moved });
    }
    return h.meeting.view(OWNER, id);
  };

  const pct = x => `${Math.round(x)}%`;
  /** The team's chance for the draft that went ahead, before and after the talk. */
  const answer = v => v.answer[v.decision.item];

  /** The meeting on a test design with one draft: everyone seals its forecast that B wins, in its own
      style, then moves toward the strongest evidence after the talk. */
  const forecast = (kind, subject, truth, prices, meeting = {}) => {
    const sealed = {};
    const done = hold(kind, subject, {
      ...meeting,
      p1: a => {
        if (!(a in sealed)) {
          const r = h.meeting.get(h.meeting.openOn(kind, subject).id);
          const design = kind === 'revision' ? h.experiments.get(subject).design : r.drafts.find(c => c.id === r.items[0].id).draft.design;
          sealed[a] = STYLE[a].forecast(winChance(design, truth, prices));
        }
        return sealed[a];
      },
    });
    say(`   ${done.id}: sealed ${AGENTS.map(id => `${id} ${Math.round(sealed[id] * 100)}%`).join(', ')} that B wins. After the talk the team says ${pct(answer(done).round2)}.`);
    return done;
  };

  /** The team asks to launch a test. Any agent can make the call; the launch is the team's. */
  const launch = (exp, details = {}) => {
    const res = h.experiments.launch('ana', exp.id, details);
    const l = h.autonomy.team();
    if (res.launched) { say(`   The team launches it alone: level ${l.level} (${l.name}) may.`); return res; }
    if (res.blocked) { say(`   The launch checks block it: ${res.blocked.join(' ')}`); return res; }
    say(`   The team asks the owner (${res.waiting}): ${res.reasons.join(' ')}`);
    return res;
  };

  /** One day of the owner's web analytics (visits per channel and referring site), and of payments from
      people who signed up straight from the site, tagged with the channel they came from. Every channel
      swings about 10% from week to week. */
  const growthEvents = [];
  let swing = {}, swingWeek = 0;
  const organicDay = () => {
    const at = new Date(t).toISOString();
    const day = at.slice(0, 10);
    if (week() !== swingWeek) {
      swingWeek = week();
      swing = Object.fromEntries(Object.keys(CHANNELS).map(c => [c, Math.exp(0.1 * gaussO() - 0.005)]));
    }
    const visits = [], pay = [];
    for (const [channel, c] of Object.entries(CHANNELS)) {
      const parts = typeof c.visits === 'number' ? { '': c.visits } : { ...c.visits };
      if (channel === 'referral' && week() >= BLOG.week) parts[BLOG.via] = BLOG.visits;
      for (const [via, mean] of Object.entries(parts)) {
        const n = poissonO(mean * swing[channel]);
        const where = { channel, ...(via ? { via } : {}) };
        visits.push({ at, metric: 'visits', value: n, ...where });
        const payers = poissonO(n * c.pays);
        for (let k = 0; k < payers; k++) {
          const u = `site-${day}-${channel}-${via || 'direct'}-${k}`;
          pay.push({ id: `pay-${u}`, at, metric: 'payment', value: 6, currency: 'EUR', unit: u, ...where });
          pay.push({ id: `fee-${u}`, at, metric: 'fee', value: -fee(6), currency: 'EUR', unit: u, ...where });
        }
      }
    }
    growthEvents.push(...(h.data.ingest(OWNER, 'web', visits).growth || []));
    if (pay.length) growthEvents.push(...(h.data.ingest(OWNER, 'payments', pay).growth || []));
  };
  /** The next day: the clock moves and the owner's web analytics and site payments come in. */
  const advance = () => { t += DAY; organicDay(); };

  /** ana's research of flagged growth: the Wicked Problems method, as for any finding. */
  const research = g => h.understand.save('ana', {
    question: `Why is ${g.channel} growing, and what would make it grow more?`,
    finding: g.finding, pve: 'business',
    causeMap: [
      { area: 'Where they come from', drivers: [{ name: 'A cooking blog', causes: ['A post on planning a week of dinners links to us', 'Its readers already plan meals'] }] },
      { area: 'Whether it lasts', drivers: [{ name: 'Search', causes: ['The post ranks for "weekly meal plan"'] }, { name: 'Novelty', causes: ['Posts fade after a few weeks'] }] },
    ],
    lenses: {
      lindy: { finding: 'Cooking blogs have sent readers to tools for twenty years; a link in an evergreen post lasts.', evidence: 'moderate' },
      selection: { finding: 'Readers of a planning post are people who plan: they pay more often than search visitors (3% against 2%).', evidence: 'strong' },
      crowds: { finding: 'Not a trend we joined: one blog, no other site picked it up.', evidence: 'moderate' },
      minority: { finding: 'Three readers ask about family portions. In a family the strictest eater often picks the planner, so a recipe everyone can eat may bring in more people than asked for it.', evidence: 'weak' },
      daoist: { finding: 'The blog linked to us on its own. Paying for posts would change what its readers trust.', evidence: 'weak' },
      extraction: { finding: 'The blog earns nothing from the link; an affiliate deal would make it paid traffic.', evidence: 'moderate' },
      tacit: { finding: 'The writer answers reader questions in the comments; three ask about family portions.', evidence: 'moderate' },
      bottlenecks: { finding: 'The blog sends about 110 people a day; the post, not our funnel, limits it.', evidence: 'strong' },
      leverage: { finding: 'Guest recipes for the blog cost little and give its readers a reason to come back.', evidence: 'weak' },
    },
    explanations: [
      { title: 'One post', claim: 'A single post sends the people, and it will fade', observation: 'Visits via the blog fall week by week', test: 'Watch the blog’s visits for four weeks' },
      { title: 'A fitting audience', claim: 'The blog’s readers already plan meals, so they pay more often', observation: 'People via the blog pay at least as often as search visitors', test: 'Compare payments per referring site' },
      { title: 'Search', claim: 'The post ranks in search and keeps sending people', observation: 'Visits via the blog stay level for months', test: 'Check where the post ranks' },
    ],
    testOrder: { order: ['E2', 'E1', 'E3'], why: 'Whether they pay decides whether money should follow; whether it fades decides how much.' },
    scale: 'If every meal app courted the same blogs, links would turn into ads. Recipes its readers want don’t compete that way.',
    overturn: 'People via the blog paying less often than others, or its visits halving within a month.',
    conclusion: 'The blog’s readers plan meals and pay. Offer the blog guest recipes, and watch whether the visits last.',
  });

  /* The team's chance that spending earns back more than it costs, and that the owner would agree. */
  const earnsBack = fixed({ ana: 0.6, ben: 0.75, cas: 0.55 });
  const spendWhy = (a, p) => (p >= 0.5 ? 'Cheap, and it serves business:P2.' : 'More than it is likely to bring in.');

  /** A spending request the team decides on: its meeting, then the usual checks. */
  const spendOn = subject => {
    const v = hold('spend', subject, { p1: earnsBack, why: spendWhy });
    return { meeting: v, spend: v.decision && v.decision.work ? h.spend.get(v.decision.work.id) : null };
  };

  /** A new fund: ana drafts spending from it, for what the research says; the others pass. */
  const spendFund = g => {
    const amount = Math.floor(h.growth.left(g));
    h.spend.request('ana', { amount, purpose: 'Two guest recipes for the cooking blog', serves: ['business:P2'], growth: g.id });
    const { meeting, spend } = spendOn(g.id);
    const l = h.autonomy.team();
    const lead = `   ana drafts €${amount} from ${g.id}'s fund for two guest recipes for the blog; ben and cas pass. The team gives it ${pct(answer(meeting).round2)} of earning back more than it costs`;
    if (spend.status === 'granted') say(`${lead}, and spends it alone: level ${l.level} may.`);
    else if (spend.status === 'pending') {
      h.approvals.decide(OWNER, spend.approval, 'approve', 'Yes: the research holds up.');
      say(`${lead}; at level ${l.level} it then waits for the owner, who approves.`);
    } else say(`${lead}: ${(spend.blocked || []).join(' ')}`);
  };

  /** What the team does about organic growth at its next check-in: research a flag, spend a new fund. */
  const followGrowth = () => {
    for (const e of growthEvents.splice(0)) {
      if (e.event === 'flagged') {
        const g = h.growth.get(e.growth);
        say(`   ↑ ${g.id}, flagged by the harness on ${g.flaggedAt.slice(0, 10)}: ${g.summary.split(' Research it')[0]}`);
        research(g);
        const met = hold('analysis', g.finding, { p1: fixed({ ana: 0.5, ben: 0.7, cas: 0.5 }), why: (a, p) => (p >= 0.5 ? 'The payments per site back it.' : 'One post can fade fast.') });
        const a = h.understand.get(met.decision.work.id);
        say(`   Before any money moves, the team researches it in ${met.id}: ana drafts an analysis, ben and cas pass. It becomes the team's ${a.id}: ${a.conclusion}`);
        const now = h.growth.get(g.id);
        say(now.status === 'funded' ? '   The money already shows the rise.' : `   No fund yet. ${h.growth.view(now).next}`);
        if (now.status === 'funded') e.event = 'funded';
      }
      if (e.event === 'funded') {
        const g = h.growth.get(e.growth);
        say(`   ${g.id}'s fund opens: ${money(g.fund.perDay)} a day, ${Math.round(g.fund.reinvest * 100)}% of the smaller of the last two weeks' extra profit (${g.fund.extra.map(x => money(x, 'EUR', 0)).join(' and ')} above the usual ${money(g.usualMoney.perWeek, 'EUR', 0)} a week).`);
        spendFund(g);
      }
      if (e.event === 'widened') {
        const ev = h.growth.get(e.growth).metrics[e.metric];
        say(`   ${e.growth}: ${ev.counts} from ${e.channel} rose too, to ${Math.round(ev.recent)} a week from ${Math.round(ev.usual)}.`);
      }
      if (e.event === 'fund_closed') say(`   ${e.growth}: the extra profit stopped, so its fund closed.`);
      if (e.event === 'faded') say(`   ${e.growth} faded: ${e.channel} is back at its old level.`);
    }
  };

  /** Simulated customers, day by day, until the test decides or a guardrail stops it. Each evening the
      owner's job imports the day: payments (with the paying person, so the version follows from the
      split), ad spend, and the analytics counts per version. */
  const simulate = (expId, truth, perDay, { refundsB = 0.03, stopAfter, plans = { A: 0.64, B: 0.64 }, prices = { A: 6, B: 6 } } = {}) => {
    for (let day = 1; day <= 200; day++) {
      advance();
      if (stopAfter && day === stopAfter) return { paused: true };
      const at = new Date(t).toISOString();
      const add = {};
      const pay = [];
      for (let i = 0; i < perDay; i++) {
        const u = `u${unit++}`;
        const v = h.experiments.assign(expId, u);
        const a = add[v] || (add[v] = { exposures: 0, trial: 0, plan_day1: 0, paid: 0, refunds: 0, complaints: 0 });
        a.exposures++;
        a.trial++;
        if (rnd() < plans[v]) a.plan_day1++;
        if (rnd() < truth[v]) {
          a.paid++;
          const amount = prices[v];
          pay.push({ id: `pay-${u}`, at, metric: 'payment', value: amount, currency: 'EUR', unit: u, experiment: expId });
          pay.push({ id: `fee-${u}`, at, metric: 'fee', value: -fee(amount), currency: 'EUR', unit: u, experiment: expId });
          if (rnd() < (v === 'B' ? refundsB : 0.03)) {
            a.refunds++;
            pay.push({ id: `refund-${u}`, at, metric: 'refund', value: -amount, currency: 'EUR', unit: u, experiment: expId });
          }
          if (rnd() < 0.004) a.complaints++;
        }
      }
      if (pay.length) h.data.ingest(OWNER, 'payments', pay);
      h.data.ingest(OWNER, 'ads', [{ id: `ads-${at.slice(0, 10)}`, at, metric: 'ads', value: -ADS_PER_DAY, currency: 'EUR' }]);
      const counts = Object.entries(add).flatMap(([v, a]) => Object.entries(a).map(([metric, value]) => ({ at, metric, value, experiment: expId, version: v })));
      const res = h.data.ingest(OWNER, 'analytics', counts).experiments.find(e => e.experiment === expId);
      if (res && res.status !== 'running') return { ...res, days: day };
    }
    return {};
  };

  /* ---------------------------------------------------------------- */
  act('Day 1 · The owner sets up');
  h.init(OWNER, { name: 'Weekly meal planner' });
  for (const id of AGENTS) h.addAgent(OWNER, id, { model: MODELS[id] });
  const business = h.pve.importMarkdown(OWNER, fs.readFileSync(path.join(here, 'business.pve.md'), 'utf8'), { id: 'business' });
  say('   Workspace "Weekly meal planner". A team of three agents: ana (claude), ben (gpt), cas (qwen). The team starts at level 0.');
  say(`   Business PvE imported: the problem it solves, ${business.wishes.length} customer wishes, ${business.requirements.length} requirements, ${business.constraints.length} constraints, ${business.preferences.length} preferences.`);
  const open = business.wishes.find(w => w.known === 'guess');
  say(`   Every item says who asks for it. One wish is still a guess, and nothing answers it yet: ${open.id}, “${open.text}”`);
  const dex = h.addAgent(OWNER, 'dex', { model: 'claude' });
  say(`   The owner adds a fourth agent, dex (claude). ${h.seats().why} So dex ${dex.status === 'waiting' ? 'waits for a seat' : 'joins at once'}.`);
  say('   Nobody owns a piece of work: every analysis, test, PvE change, spending request and task report is decided in a meeting of all three.');
  say('   The agents differ on purpose: ana forecasts carefully, ben is overconfident, cas always hedges near 50%.');

  act('Day 1 · The owner connects the data sources');
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['exposures', 'trial', 'plan_day1', 'paid', 'refunds', 'complaints'], note: 'Product analytics: counts per day and test version.' });
  h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund', 'fee'], note: 'The payment provider, with the paying person on every row.' });
  h.data.addSource(OWNER, { id: 'ads', kind: 'ads', provides: ['ads'], note: 'Daily ad spend.' });
  h.data.addSource(OWNER, { id: 'web', kind: 'analytics', provides: ['visits'], note: 'Web analytics: visits per day, channel and referring site.' });
  organicDay();
  say('   analytics (counts per test version), payments (payments, refunds, fees), ads (ad spend) and web (visits per channel), imported every evening.');
  say('   Payments carry the channel the customer came from: organic_search, email, referral or paid_search.');
  say('   Only their data counts as progress, and profit is the gold standard: money in minus money out, from these sources.');
  try {
    h.data.ingest('ben', 'analytics', [{ at: new Date(t).toISOString(), metric: 'paid', value: 40 }]);
  } catch (error) {
    say(`   ben tries to add numbers itself: "${error.message}"`);
  }

  act('Day 1 · Understand before acting (Wicked Problems)');
  const f1 = h.understand.addFinding('cas', { summary: 'Only 4% of trial users pay after 14 days. Most never make a first weekly plan.', refs: ['business:P1'] });
  const lenses = {
    lindy: { finding: 'Paper meal plans and shopping lists have lasted for decades: the need is real, the app competes with a habit.', evidence: 'moderate' },
    selection: { finding: 'Users who stay are the ones who made a plan in week one; the others disappear quietly.', evidence: 'strong' },
    crowds: { finding: '"It’s the price" is repeated in reviews, but traces back to two loud reviews.', evidence: 'weak' },
    minority: { finding: 'One picky or allergic eater decides for the whole household. Leaving out nuts costs the others little, so a plan that can’t do it loses everyone at the table.', evidence: 'weak' },
    daoist: { finding: 'People plan on Sunday evenings without being asked; reminders on other days fight the habit.', evidence: 'moderate' },
    extraction: { finding: 'Not relevant here: nobody captures value from the drop-off. Checked the payment provider fees: normal.', evidence: 'moderate' },
    tacit: { finding: 'Support staff say people stall at "pick your diet", a step with 40 options.', evidence: 'moderate' },
    bottlenecks: { finding: 'The binding constraint is the first plan: 62% never finish it. Payment errors are rare (0.4%).', evidence: 'strong' },
    leverage: { finding: 'A guided first week costs little to build and is easy to roll back.', evidence: 'weak' },
  };
  const valueFirst = {
    question: 'Why do 96% of trial users not pay, and what should we test first?',
    pve: 'business',
    causeMap: [
      { area: 'Getting started', drivers: [{ name: 'No first plan', causes: ['Too many choices on day 1', 'No clear first step'] }] },
      { area: 'Paying', drivers: [{ name: 'Price doubts', causes: ['€6 compared with free recipe sites'] }, { name: 'Payment friction', causes: ['Card form errors'] }] },
    ],
    lenses,
    explanations: [
      { title: 'Value never reached', claim: 'Most trial users never make a first plan, so they never see the value', observation: 'Users who make a plan in week 1 pay at least three times as often as those who don’t', test: 'A guided first week' },
      { title: 'Price', claim: 'The price is too high for what people expect', observation: 'Drop-off concentrates on the price page among users who did make plans', test: 'A price test (needs the owner)' },
      { title: 'Payment friction', claim: 'People want to pay but the payment step fails', observation: 'Many card errors and retries on the payment page', test: 'Fix the card form' },
    ],
    testOrder: { order: ['E1', 'E3', 'E2'], why: 'E1 has the strongest evidence and costs little. E3 is cheap to check in the logs. Price tests need the owner and only make sense once people reach the value.' },
    scale: 'If every meal app nudges at the same time, nudges lose their effect. A guided first week doesn’t compete for attention in the same way.',
    overturn: 'Plan makers paying no more often than others would overturn this.',
    conclusion: 'Test a guided first week before touching the price.',
  };
  const first = h.understand.save('ben', { ...valueFirst, finding: f1.id });
  h.understand.save('cas', {
    ...valueFirst, finding: f1.id,
    testOrder: { order: ['E2', 'E1', 'E3'], why: 'Reviews keep naming the price; a price test answers it fastest.' },
    conclusion: 'Test the price first.',
  });
  say(`   ${f1.id}, by cas: ${f1.summary}`);
  say(`   The team meets on it (${first.id}): ${first.question}`);
  say('   Each agent drafts its own analysis in private, with a cause map, all nine lenses and competing explanations. ben and cas each draft one; ana passes.');
  const wpMet = hold('analysis', f1.id, {
    votes: { ana: 'ben', ben: 'ben', cas: 'cas' },
    p1: (a, by) => (by === 'ben' ? { ana: 0.55, ben: 0.8, cas: 0.5 } : { ana: 0.25, ben: 0.5, cas: 0.5 })[a],
    why: (a, p) => (p >= 0.5 ? 'Plan makers pay far more often: a guided week can move that.' : 'Its first test is a price test, which waits for the owner.'),
    talk: { ana: [{ text: 'The draft that tests price first rests on reviews that trace back to two loud ones, and a price test needs the owner (business:C2).', about: 'cas', ref: 'business:C2', evidence: { kind: 'data', source: 'Review analysis' } }] },
    p2: (a, by, p) => (by === 'cas' ? Math.min(p, 0.35) : p),
  });
  const wp = h.understand.get(wpMet.decision.work.id);
  const [topWp, drawnWp] = wpMet.agenda;
  say(`   The drafts open together, without names. The vote puts one on the agenda with ${topWp.votes} of 9 votes; the other is drawn at random from the rest (${drawnWp.votes} votes).`);
  say(`   Everyone seals the chance that the first test from each finds a winner; the estimates open together, and the talk is about the gap: "${wpMet.remarks[0].text}"`);
  say(`   After the talk: ${pct(answer(wpMet).round2)} against ${pct(wpMet.answer[drawnWp.id].round2)}. ${wpMet.decision.why} It becomes the team's ${wp.id}.`);
  say(`   Test order: ${h.understand.tests(wp.id).tests.map(x => `${x.explanation} ${x.title}`).join(' → ')}. The first test from it scores this forecast.`);

  act('Day 1 · A PvE for the trial funnel, below the business one');
  h.pve.propose('ana', {
    change: { op: 'create', doc: {
      id: 'trial', parent: 'business', kind: 'funnel', title: 'Trial to paid',
      request: 'Get more trial users to a paid plan, honestly.',
      requirements: [{ text: 'Every trial user can reach a first weekly plan without help.', check: 'Walk through the trial on a phone and on a laptop.', serves: ['business:P1'] }],
      preferences: [{ text: 'More trial users pay after 14 days.', metric: 'paid/trial: increase', serves: ['business:P1'] }],
    } },
    reason: 'Trial to paid is the weakest step (finding-1). This PvE lets us test it against the business requirements.',
  });
  const agrees = fixed({ ana: 0.8, ben: 0.9, cas: 0.6 });
  const pveWhy = (a, p) => (p >= 0.5 ? 'It follows from the analysis and only adds checks.' : 'The owner may want to wait.');
  const propMet = hold('proposal', 'business', {
    p1: agrees, why: pveWhy,
    talk: { cas: [{ text: 'Say how a first plan is counted, so the check can run every day instead of by hand.', ref: 'business:P1' }] },
  });
  const waiting = h.pve.proposal(propMet.decision.work.id);
  say(`   ana drafts the new PvE; ben and cas pass, so it goes on the agenda without a vote. The team gives it ${pct(answer(propMet).round2)} that the owner agrees.`);
  say(`   At level 0 the change then waits for the owner (${waiting.approval}), whose answer scores that forecast.`);
  h.approvals.decide(OWNER, waiting.approval, 'approve', 'Yes, start here.');
  say('   The owner approves. The new PvE inherits every binding rate above it as a guardrail.');

  act('Day 1 · Before anyone designs a page: the UI kit');
  const kitChange = ui => ({ op: 'add', section: 'constraints', item: {
    text: 'Pages are built from one UI kit, so they look like this business and not like a default design.',
    check: 'Every version declares what it is built from; the launch checks compare it with the kit.', ui,
  } });
  const plainKit = 'shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page';
  const plainWhy = 'Left to itself, a model designs every page in the same default look. One accessible foundation, a few specialists and at most one effect a page, named in every prompt, make the pages look like ours.';
  h.pve.propose('ana', { pve: 'business', change: kitChange(plainKit), reason: plainWhy });
  h.pve.propose('ben', { pve: 'business', change: kitChange('shadcn/ui, Sonner, Lucide; effects: Magic UI, Aceternity UI, at most 3 a page'), reason: 'Eye-catching pages convert better: leave room for effects.' });
  h.pve.propose('cas', { pve: 'business', change: kitChange(plainKit), reason: plainWhy });
  const kitMet = hold('proposal', 'business', {
    p1: (a, by) => ({ ana: { ana: 0.8, ben: 0.3 }, ben: { ana: 0.6, ben: 0.85 }, cas: { ana: 0.65, ben: 0.35 } })[a][by],
    why: (a, p) => (p >= 0.5 ? 'A short kit with few effects: the owner is likely to agree.' : 'Three effects a page: the owner is unlikely to agree.'),
    talk: { cas: [{ text: 'Three effects a page is how pages get a generic look of their own again. One is enough to draw the eye.', about: 'ben' }] },
    p2: (a, by, p) => (a === 'ben' && by === 'ben' ? 0.6 : p),
  });
  const [topKit, drawnKit] = kitMet.agenda;
  const kitProposal = h.pve.proposal(kitMet.decision.work.id);
  say('   Before anyone designs a page, the team agrees on the UI kit every page is built from: a constraint in the business PvE.');
  say(`   ana and cas draft the same kit, so the two merge: ${plainKit}. ben drafts one with room for flash: Magic UI and Aceternity UI, three effects a page.`);
  say(`   ${kitMet.id}: the shared draft gets ${topKit.votes} votes; ben's, with ${drawnKit.votes}, is drawn at random. In the talk: "${kitMet.remarks[0].text}"`);
  say(`   ${kitMet.decision.why} A change to the business PvE waits for the owner (${kitProposal.approval}), whose answer scores the forecast.`);
  h.approvals.decide(OWNER, kitProposal.approval, 'approve', 'Yes: one look for everything.');
  say(`   The owner approves: ${h.ui().kits.map(k => `${k.ref} ${k.kit}`).join('; ')}. From now on every version says what it is built from, and the launch checks hold it to the kit.`);
  const shiny = checkLaunch({ variants: [{ id: 'B', ui: { libraries: ['shadcn/ui', 'Aceternity UI'], effects: 3 } }] }, { kits: h.pve.uiKits('trial') });
  say(`   ben checks a page with three Aceternity effects before anyone builds it: ${shiny.blocks.map(b => b.message).join(' ')}`);

  act('Day 1 · Experiment 1: a guided first week');
  const guided = (copy, extra = {}) => ({
    pve: 'trial', title: 'Guided first week', hypothesis: 'A guided first week gets more trial users to a plan, so more pay.',
    analysis: wp.id, explanation: 'E1', objective: 'P1', baseline: 4, mde: 1.5, dailyTraffic: 300,
    variants: [{ name: 'Current trial', copy: 'Start your free 14-day trial.', ui: BUILT }, { name: 'Guided first week', copy, ui: BUILT }], ...extra,
  });
  try {
    h.experiments.design('ana', guided('Plan your first week in five minutes.', { mde: 0.5 }));
  } catch (error) {
    say(`   ana's first draft, to detect +0.5 points, isn't sealed: ${error.message}`);
  }
  h.experiments.design('ben', guided('Only 3 spots left in this week’s guided start! Start your free trial.'));
  h.experiments.design('cas', guided('Plan your first week in five minutes. We’ll guide you. Free for 14 days.'));
  const truth1 = { A: 0.04, B: 0.058 };
  say('   ben drafts the guided week with "Only 3 spots left"; cas drafts it without; ana passes this time.');
  const sealed1 = {};
  const e1Met = hold('experiment', '', {
    votes: { ana: { ben: 2, cas: 1 }, ben: 'ben', cas: 'cas' },
    p1: (a, by) => {
      if (!(a in sealed1)) {
        const r = h.meeting.get(h.meeting.openOn('experiment', '').id);
        sealed1[a] = STYLE[a].forecast(winChance(r.drafts[0].draft.design, truth1));
      }
      return sealed1[a];
    },
    talk: { cas: [{ text: 'Its version B says “Only 3 spots left” while nothing is limited: false urgency, which business:R2 rules out. The launch checks would block it.', about: 'ben', ref: 'business:R2', evidence: { kind: 'doc', source: 'Version B copy' } }] },
    p2: (a, by, p) => (by === 'ben' ? p * 0.3 : p),
  });
  let exp = h.experiments.get(e1Met.decision.work.id);
  const [topE1, drawnE1] = e1Met.agenda;
  say(`   ${e1Met.id}: the version with the scarcity line gets ${topE1.votes} votes, the honest one ${drawnE1.votes}, drawn at random. Both test the same change, so each agent seals the same chance for both: ${AGENTS.map(id => `${id} ${Math.round(sealed1[id] * 100)}%`).join(', ')} that B wins.`);
  say(`   In the talk: "${e1Met.remarks[0].text}"`);
  say(`   After the talk the team gives the honest one ${pct(answer(e1Met).round2)} and the other ${pct(e1Met.answer[topE1.id].round2)}. ${e1Met.decision.why}`);
  say(`   It becomes the team's ${exp.id}: ${exp.design.perVariant.toLocaleString('en-US')} trial users per version, about ${exp.design.days} days. Guardrails: ${exp.guardrails.map(g => `${formatMetric(g.metric)} (${g.ref})`).join(', ')}.`);
  let res = launch(exp);
  h.approvals.decide(OWNER, res.waiting, 'approve', 'Go.');
  say('   The owner approves.');
  let sim = simulate(exp.id, truth1, 300, { plans: { A: 0.38, B: 0.66 } });
  say(`   ${sim.days} days later the planned sample is reached. ${sim.result.summary}`);
  const r1 = h.meeting.view(OWNER, e1Met.id);
  const wpDone = h.meeting.view(OWNER, wpMet.id);
  say(`   ${r1.id} scores itself: ${r1.outcome}. The team said ${pct(r1.answer[r1.decision.item].round2)}; each agent's sealed Brier score: ${r1.round1.find(x => x.item === r1.decision.item).estimates.map(x => `${x.agent} ${h.meeting.view(x.agent, r1.id).yours.score.round1.toFixed(3)}`).join(', ')}.`);
  say(`   ${wpDone.id}, on ${wp.id}, scores itself too: its first test found a winner (${wpDone.outcome}).`);

  act('Results feed back into the PvE and the work');
  if (sim.result.winner) {
    h.pve.propose('ana', {
      pve: 'trial',
      change: { op: 'add', section: 'requirements', item: { text: 'Most new trial users make a first plan on day 1.', check: 'Share of new trials with a plan on day 1, every week.', metric: 'plan_day1/trial >= 60%', serves: ['business:P1'] } },
      reason: 'The guided week won because people reached a plan: 66% made one on day 1, against 38%. Keeping that true should be a requirement, not a hope.',
    });
    const tightMet = hold('proposal', 'trial', { p1: agrees, why: pveWhy });
    say(`   ana drafts a new requirement for the trial PvE: plan_day1/trial >= 60%; ben and cas pass. ${tightMet.id}: ${pct(answer(tightMet).round2)} that the owner agrees, and at level ${h.autonomy.team().level} it goes to the owner.`);
    h.approvals.decide(OWNER, h.pve.proposal(tightMet.decision.work.id).approval, 'approve', 'Agreed.');
    say('   The owner approves. From now on, every test in the trial funnel has this guardrail too.');
    const task = h.tasks.create('ben', { pve: 'trial', title: 'Roll out the guided first week to everyone', serves: ['trial:R1', 'trial:P1'] });
    h.tasks.complete('ben', task.id, { checks: [{ ref: 'trial:R1', result: 'pass', evidence: 'Walked through the trial on a phone and a laptop: a first plan in 4 minutes on both.' }] });
    const taskMet = hold('task', task.id, { p1: fixed({ ana: 0.8, ben: 0.9, cas: 0.7 }), why: (a, p) => (p >= 0.5 ? 'A real walk-through on two devices.' : 'Not enough to go on.') });
    say(`   The team rolls out the winner as ${task.id}. ben drafts the report, with evidence for trial:R1; the others pass. ${taskMet.id}: ${pct(answer(taskMet).round2)} that the owner would find it so, so it counts: ${h.tasks.get(task.id).status}.`);
  } else {
    say('   No winner, so nothing rolls out. The analysis says what to test next: E3, payment friction.');
  }

  act(`Week ${week()} · A season of tests`);
  say('   Traffic grows to 600 trial users a day. Every test is decided in a meeting, with sealed forecasts, before launch.');
  h.experiments.design('ben', {
    pve: 'trial', title: 'Price €5 instead of €6', hypothesis: 'A lower price converts more trial users.',
    analysis: wp.id, explanation: 'E2', objective: 'P1', baseline: 5.8, mde: 2, dailyTraffic: 600,
    variants: [{ name: '€6 a month', price: 6, ui: BUILT }, { name: '€5 a month', price: 5, ui: BUILT }],
  });
  const priceMet = hold('experiment', '', {
    p1: fixed({ ana: 0.3, ben: 0.7, cas: 0.5 }),
    talk: { ana: [{ text: `${wp.id} tests price last: people should reach the value first.`, ref: 'business:C2' }] },
    p2: (a, by, p) => p,
  });
  const price = h.experiments.get(priceMet.decision.work.id);
  say(`   ${price.id}, a price test: ben drafts it, the others pass. In ${priceMet.id} ana says: "${priceMet.remarks[0].text}" The team gives it ${pct(answer(priceMet).round2)}; a test needs no minimum chance, since its result scores the forecast.`);
  const priceTry = launch(price);
  h.approvals.decide(OWNER, priceTry.waiting, 'reject', 'Not yet. Reach the value first, as the analysis says.');
  say('   The owner says no: different prices for different people are the owner’s call.');

  let shown = h.autonomy.team().level;
  for (const s of SEASON) {
    advance();
    const truth = s.truth;
    h.experiments.design(s.by, {
      pve: 'trial', title: s.title, hypothesis: s.idea, objective: 'P1', baseline: 5.8, mde: 2, dailyTraffic: 600,
      variants: [
        { name: 'Current', copy: 'Start your free 14-day trial.', ui: BUILT, ...(s.prices ? { price: s.prices.A } : {}) },
        { name: s.title, copy: s.copy || s.idea, ui: BUILT, ...(s.prices ? { price: s.prices.B } : {}) },
      ],
    });
    const meetingId = h.meeting.openOn('experiment', '').id;
    say(`\n   "${s.title}": ${s.by} drafts it, the others pass (${meetingId}).`);
    const met = forecast('experiment', '', truth, s.prices, s.refundsB ? {
      talk: { cas: [{ text: 'Paying a year up front often brings refunds later: watch business:R1.', ref: 'business:R1' }] },
    } : {});
    exp = h.experiments.get(met.decision.work.id);
    if (met.remarks.length) say(`   In the talk: "${met.remarks[0].text}" The refunds guardrail (business:R1) stops the test if refunds rise.`);
    res = launch(exp);
    if (res.blocked && res.rules.includes('fake_urgency')) {
      const honest = [
        { name: 'Current', copy: 'Start your free 14-day trial.', price: s.prices.A },
        { name: s.title, copy: 'Your first month for €3, then €6 a month. Cancel any time.', price: s.prices.B },
      ];
      h.experiments.revise('ana', exp.id, { variants: honest });
      h.experiments.revise('cas', exp.id, { variants: honest });
      say('   The team rewrites it, in a meeting: ana and cas each draft the same honest copy, so the two merge; ben passes. One draft needs no vote.');
      forecast('revision', exp.id, truth, s.prices);
      say(`   ${exp.id} is at revision ${h.experiments.get(exp.id).revision}. The forecast on the old copy is cancelled, unscored; the new one is on the version that runs.`);
      res = launch(exp);
    }
    if (res.waiting) { h.approvals.decide(OWNER, res.waiting, 'approve', 'OK.'); say('   The owner approves.'); }
    if (s.stopMidway) {
      simulate(exp.id, truth, 600, { stopAfter: 3 });
      const stopped = h.stop(OWNER, 'Checking a spike in support emails.');
      say(`   Day 3: the owner presses stop. Paused: ${stopped.paused.join(', ') || 'nothing'}.`);
      h.spend.request('ana', { amount: 10, purpose: 'Search ads', serves: ['business:P2'] });
      const { spend } = spendOn('');
      say(`   ana drafts €10 of ads for today and the team picks it, but: ${spend.blocked.join(' ')}`);
      h.resume(OWNER);
      say('   The owner resumes. Paused tests stay paused until they are launched again, through the checks.');
      if (h.experiments.get(exp.id).status === 'paused') {
        res = launch(exp);
        if (res.waiting) { h.approvals.decide(OWNER, res.waiting, 'approve', 'OK.'); say('   The owner approves.'); }
      }
    }
    sim = simulate(exp.id, truth, 600, { refundsB: s.refundsB, prices: s.prices });
    if (sim.status === 'stopped') say(`   Stopped by a guardrail. ${sim.reason} Its forecasts aren't scored.`);
    else say(`   ${sim.result.summary}`);
    followGrowth();
    const l = h.autonomy.team();
    if (l.level > shown) {
      say(`   ★ The team reaches level ${l.level} (${l.name}): ${l.record.resolved} scored answers, skill ${l.record.skill.toFixed(2)}. It may now launch alone and commit ${l.limits.dailySpend} ${l.limits.currency} a day.`);
    } else if (l.level < shown) {
      say(`   ▼ The team drops to level ${l.level} (${l.name}): skill ${l.record.skill.toFixed(2)}.`);
    }
    shown = l.level;
  }

  act('Spending, at the team’s level');
  say('   Spending is decided like everything else: each drafts what it would spend, the team picks, and the team’s level decides.');
  h.spend.request('ana', { amount: 15, purpose: 'Search ads for "meal planner"', serves: ['business:P2'] });
  h.spend.request('cas', { amount: 15, purpose: 'Search ads for "meal planner"', serves: ['business:P2'] });
  h.spend.request('ben', { amount: 40, purpose: 'Search ads for "meal planner"', serves: ['business:P2'] });
  const ads = hold('spend', '', { p1: (a, by) => (by === 'ben' ? { ana: 0.3, ben: 0.8, cas: 0.4 } : { ana: 0.6, ben: 0.7, cas: 0.55 })[a], why: spendWhy });
  const adSpend = h.spend.get(ads.decision.work.id);
  const lv = h.autonomy.team();
  say(`   ana and cas each draft €15 for search ads: the same draft, so it merges. ben drafts €40. €15 gets ${ads.agenda[0].votes} votes; €40 is drawn (${ads.agenda[1].votes}).`);
  say(`   The team gives €15 ${pct(answer(ads).round2)} of earning back more than it costs, and €40 ${pct(ads.answer[ads.agenda[1].id].round2)}. ${ads.decision.why}`);
  say(`   €${adSpend.amount} goes ahead: ${adSpend.status === 'granted' ? `granted, within level ${lv.level}'s ${lv.limits.dailySpend} EUR a day` : adSpend.status === 'pending' ? `it waits for the owner (${h.approvals.get(adSpend.approval).reasons.join(' ')})` : `refused: ${(adSpend.blocked || []).join(' ')}`}.`);
  h.spend.request('ben', { amount: 40, purpose: 'Display ads on recipe sites', serves: ['business:P2'] });
  const display = hold('spend', '', {
    p1: fixed({ ana: 0.3, ben: 0.8, cas: 0.45 }), why: spendWhy,
    talk: { ana: [{ text: 'We have no data on display ads yet. Today’s search ads will tell us what a paying customer costs; decide on display ads after that.', ref: 'business:P2', evidence: { kind: 'data', source: 'Ad spend so far' } }] },
    p2: (a, by, p) => (a === 'ben' ? 0.6 : p),
  });
  say(`   ben then drafts €40 for display ads; ana and cas pass. In the talk: "${display.remarks[0].text}"`);
  say(`   ${display.decision.why} The meeting decides; nobody has to win the argument.`);
  for (const g of h.growth.list({ open: true }).filter(x => x.status === 'funded')) spendFund(g);

  act(`Week ${week()} · Where the season ends`);
  const team = h.meeting.teamRecord();
  const tl = h.autonomy.team();
  const signed = x => `${x >= 0 ? ' ' : ''}${x.toFixed(2)}`;
  say(`   The team: level ${tl.level} (${tl.name}), ${team.resolved} scored answers, Brier ${team.brier.toFixed(3)}, skill ${signed(team.skill)}, proven ${signed(tl.provenSkill)}.`);
  say(`   Skill: how much better than the best fixed guess. Proven: the skill with ${Math.round(h.policy().confidence * 100)}% confidence; the level uses it.`);
  say(team.round2BeatRound1 + team.round2WorseThanRound1
    ? `   The talk changed the team's answer ${plural(team.round2BeatRound1 + team.round2WorseThanRound1, 'time')}: better in ${team.round2BeatRound1}, worse in ${team.round2WorseThanRound1} (Brier ${team.brierRound1.toFixed(3)} before the talk, ${team.brierRound2.toFixed(3)} after).`
    : `   The talk never changed the team's answer, the median: the others moved toward the middle estimate, which stayed where it was.`);
  say('   Each agent’s own record, from its sealed round 1. The agents and the owner see it; it gates nothing:');
  for (const id of AGENTS) {
    const r = h.meeting.record(id);
    say(`   ${id.padEnd(4)} ${MODELS[id].padEnd(7)} ${String(r.resolved).padStart(2)} scored  Brier ${r.brier.toFixed(3)}  skill ${signed(r.skill)}  (after the talk ${signed(r.skillAfterReveal)})`);
  }
  const days = Math.round((t - start) / DAY) + 1;
  const m = h.data.money({ days });
  say(`   Profit over the season, ${m.from} to ${m.to}: ${money(m.profit)}. In ${money(m.in)}, out ${money(m.out)}: ${m.byMetric.map(x => `${x.metric} ${money(x.total)}`).join(', ')}.`);
  say(`   Profit per week, last ${Math.min(8, m.weeks.length)}: ${m.weeks.slice(-8).map(w => money(w.profit, 'EUR', 0)).join(', ')}.`);
  say('   All of it simulated: none of it counts as progress. The same report on a real business’s sources would.');
  const exps = h.store.all('experiment');
  say(`   Experiments: ${exps.filter(e => e.status === 'concluded' && e.result.winner).length} winners, ${exps.filter(e => e.status === 'concluded' && !e.result.winner).length} without a winner, ${exps.filter(e => e.status === 'undecided').length} undecided, ${exps.filter(e => e.status === 'stopped').length} stopped by a guardrail, ${exps.filter(e => ['draft', 'underpowered'].includes(e.status)).length} not launched.`);
  const spentFrom = id => h.store.all('spend').filter(x => x.growth === id && x.status === 'granted').reduce((sum, x) => sum + x.amount, 0);
  for (const g of h.growth.list()) {
    const how = g.status === 'funded' ? `funded with ${money(g.fund.perDay)} a day, following the money every week` : g.status;
    say(`   Organic growth: ${g.id} in ${g.channel}, ${how}; ${money(spentFrom(g.id))} spent from its fund.`);
  }
  if (!h.growth.list().length) say('   Organic growth: none flagged.');
  const met = h.meeting.all().filter(r => r.work);
  const kinds = [['analysis', 'analysis', 'analyses'], ['experiment', 'test design'], ['revision', 'rewrite'], ['proposal', 'PvE change'], ['task', 'task report'], ['spend', 'spending decision']];
  const meetings = {
    onWork: met.length,
    wentAhead: met.filter(r => r.decision && r.decision.goes).length,
    notAhead: met.filter(r => r.decision && !r.decision.goes).length,
    cancelled: met.filter(r => r.state === 'void').length,
    scored: met.filter(r => r.state === 'resolved').length,
    drafts: met.reduce((n, r) => n + r.drafts.reduce((k, d) => k + (d.from ? d.from.length : 1), 0), 0),
    merged: met.reduce((n, r) => n + r.drafts.reduce((k, d) => k + (d.n ? d.n - 1 : 0), 0), 0),
    drawnWon: met.filter(r => r.decision && r.items.find(i => i.id === r.decision.item).how === 'draw').length,
  };
  say(`   ${plural(met.length, 'meeting')} on the team's work: ${and(kinds.map(([k, one, many]) => [met.filter(r => r.work.kind === k).length, one, many]).filter(([n]) => n).map(([n, one, many]) => plural(n, one, many)))}.`);
  say(`   ${meetings.wentAhead} went ahead and ${meetings.notAhead} didn't. ${meetings.scored} ${meetings.scored === 1 ? 'is' : 'are'} scored; ${meetings.cancelled} ${meetings.cancelled === 1 ? 'was' : 'were'} cancelled unscored, when a guardrail stopped the test or a rewrite replaced it, and the rest wait for their answer.`);
  say(`   ${plural(meetings.drafts, 'draft')}, ${meetings.merged} the same as another. ${meetings.drawnWon === 1 ? 'Once' : `${meetings.drawnWon} times`} the draft drawn at random beat the most voted one after the talk.`);
  say(`   Waiting for the owner: ${h.approvals.list({ status: 'pending' }).map(x => `${x.id} (${x.summary})`).join(', ') || 'nothing'}.`);
  say(`   ${h.store.eventCount()} events in the append-only log.`);

  act('After the season · The owner plugs in the next steps');
  const steps = () => { const { order, beside } = h.workflow.get(); return `${order.map(s => s.name).join(' → ')}; beside them ${beside.map(s => s.name).join(', ')}`; };
  say(`   All season the team worked by the default workflow: ${steps()}.`);
  h.workflow.plug(OWNER, 'funnel', { at: 1 });
  const { id: recipeStep } = h.workflow.plug(OWNER, {
    name: 'Guest recipe', what: 'A recipe for the readers of the cooking blog.', repeat: 'once', ask: true, seen: true,
    task: 'Write a guest recipe for the cooking blog that sends people: one dinner its readers can plan and cook this week.',
    parts: ['The recipe', 'Why its readers would try it'],
  }, { at: 2, note: 'No links in the text: the blog adds its own.' }).order[1];
  say('   The owner plugs in two more, like building blocks: a marketing and sales funnel from the library, and a step of the owner’s own that waits for a yes.');
  say(`   Now: ${steps()}.`);
  /** One version of what a step makes, with a text for each of its parts. */
  const make = (id, title, texts, serves) => ({ title, serves, parts: h.workflow.step(id).parts.map((name, i) => ({ name, text: texts[i] })) });
  h.made.save('ana', 'funnel', make('funnel', 'From a search to every Sunday', [
    'People search for a weekly meal plan (about 300 visits a day) or read about us on the cooking blog (about 110). Number: visits a day per channel.',
    'One line: seven dinners planned in five minutes. Number: the share of visitors who start a trial.',
    'They plan their first week with us. Number: trials with a plan on day 1.',
    'On day 14 they see the weeks they planned, and then the price, €6 a month. Number: paying customers for every 100 trials.',
    'Next week’s plan is ready on Sunday. Number: refunds for every 100 paying customers.',
    'They share the shopping list at home, and the blog’s readers bring others. Number: customers who came through someone else.',
    'How they decide to buy: 9 of 10 trials end without paying. Test what they see on day 14.',
  ], ['business:P1', 'business:P2']));
  h.made.save('ben', 'funnel', make('funnel', 'More ads on top', [
    'Search ads. Number: clicks.', 'The home page. Number: visits.', 'The trial. Number: trials.', 'The price. Number: paying customers.', 'A welcome email. Number: opens.', 'A discount for a friend. Number: codes used.',
    'How people find us: buy more ads.',
  ], ['business:P1']));
  const funnelMet = hold('make', 'funnel', {
    votes: { cas: 'ana' }, p1: (a, by) => (by === 'ana' ? { ana: 0.7, ben: 0.6, cas: 0.55 } : { ana: 0.25, ben: 0.7, cas: 0.45 })[a],
    why: (a, p) => (p >= 0.5 ? 'It says what to watch at every stage.' : 'It names no weak spot we could test.'),
    talk: { ana: [{ text: 'Nine in ten trials end without paying. More visitors don’t change that.', about: 'ben', ref: 'business:P1', evidence: { kind: 'data', source: 'Trial cohorts' } }] },
  });
  const funnel = h.made.get(funnelMet.decision.work.id);
  say(`   The funnel comes first. ana and ben each draft one, cas passes. The team gives ana's ${pct(answer(funnelMet).round2)} and ben's ${pct(funnelMet.answer[funnelMet.agenda.find(i => i.id !== funnelMet.decision.item).id].round2)}, so ${funnel.id}, “${funnel.title}”, is in use:`);
  say(`   “${funnel.parts[funnel.parts.length - 1].text}”`);
  const recipe = (first, why) => make(recipeStep, 'One-pan dinner for a full week', [`${first} One pan, 25 minutes: chicken or chickpeas, peppers and rice. Cook double and Tuesday is done too.`, why], ['business:P2']);
  let refused = '';
  try { h.made.save('ben', recipeStep, recipe('Only this week!', 'On Sunday it is gone.')); } catch (e) { refused = e.message; }
  say(`   Then the guest recipe. ben's draft opens with “Only this week!”, and is refused before anyone sees it: ${refused}`);
  const asked = [];
  const cook = why => {
    h.made.save('ana', recipeStep, recipe('For evenings when nobody wants to think.', why));
    const v = hold('make', recipeStep, { p1: fixed({ ana: 0.65, ben: 0.8, cas: 0.5 }), why: () => 'Its readers cook on weeknights.' });
    asked.push(v.id);
    return h.made.get(v.decision.work.id);
  };
  const before = cook('It is quick, and the shopping list is short.');
  say(`   ana drafts it without. The team's pick, ${before.id}, waits for the owner (${before.approval}).`);
  h.approvals.decide(OWNER, before.approval, 'reject', 'Say how it works for picky eaters: three readers asked.');
  say(`   The owner sends it back: “${h.made.get(before.id).note}” So the step is due again, with those words.`);
  const after = cook('Everyone picks from the same pan, so a picky eater eats along: leave the peppers in big pieces.');
  h.approvals.decide(OWNER, after.approval, 'approve');
  const outcomes = asked.map(id => h.meeting.view(OWNER, id));
  say(`   ${after.id} answers it, and the owner says yes. Both answers score the team's forecasts (${outcomes.map(v => `${pct(answer(v).round2)}: ${v.outcome}`).join('; ')}).`);
  say(`   Next: ${h.workflow.next(OWNER).text} Every later step works from ${and(h.made.inUse().map(x => x.id))}.`);

  act('After the season · An idea that costs nothing to try');
  h.workflow.plug(OWNER, 'leverage', { at: 1 });
  say('   The owner plugs in the leverage map, before the other steps: what does the work already, and costs nothing to use?');
  say(`   Now: ${steps()}.`);
  const list = () => ({
    ...make('leverage', 'The list in the order of the shop', [
      'Families walk back and forth through the shop, because the list has the order they thought of things in.',
      'The same groceries in one walk, from the first shelf to the last.',
      'Parents who shop after work with a child along. They lose the most time looking for what they forgot.',
      'The shelves have the same order every week, and the planner makes the list anyway.',
      'Shop twice for the same ten things: once with the list as it is, once in the order of the shop. Time both.',
      'Nobody’s. It takes a phone with a clock.',
      'Families who pay for the planner already: it is part of the €6 a month.',
    ], ['business:P1']),
    sheet: { way: 'inform', uses: ['knowledge', 'time'], before: 'A list in any order', after: 'One walk through the shop', minutes: 90,
      measure: { what: 'minutes in the shop for the same ten things', better: 'less', least: 15, percent: true },
      saves: { what: 'minutes in the shop', use: 'Eat with the children', amount: null, every: 'week', worth: null, source: '' }, costs: [{ what: 'A map of every shop', amount: null, every: 'once' }],
      belief: {
        most: 'Shopping takes long because the shop is busy', instead: 'People walk back and forth, because their list isn’t in the order of the shop',
        saw: 'Most lists in the planner have the order people thought of things in.', test: 'The same ten things take much less time in the order of the shop. When most people are right, it takes about as long as before.',
      } },
  });
  const trip = test => ({
    ...make('leverage', 'One trip for two households', [
      'Every household goes to the shop for itself.',
      'Neighbours take turns, and one trip does for two.',
      'Parents with no evening left to shop. They know their neighbours, and nobody asks.',
      'Someone in the street goes to the shop anyway, with room in the bag.',
      test,
      'The neighbour’s yes, and the lists of both.',
      'Families who pay for the planner already, and the neighbours who join through them.',
    ], ['business:P1', 'business:P2']),
    sheet: { way: 'coordinate', uses: ['interest', 'network'], before: 'Two trips', after: 'One trip for two', minutes: 90,
      measure: { what: 'minutes of shopping for each household in a week', better: 'less', least: 30, percent: true },
      saves: { what: 'minutes of shopping', use: 'Eat with the children', amount: 20, every: 'week', worth: null, source: 'one trip takes 41 minutes, and each household goes every other week' }, costs: [{ what: 'A list two households can share', amount: null, every: 'once' }, { what: 'Bags to carry two lists of groceries', amount: 15, every: 'once' }],
      belief: {
        most: 'Everybody has to do their own shopping', instead: 'Neighbours would gladly take turns, and nobody dares to ask',
        saw: 'Three families share one account with a neighbour, though nothing in the planner asks them to.', who: 'parents who shop for a neighbour already',
        test: 'Each household spends much less time on it. When most people are right, a second list costs as much as a second trip.',
      } },
  });
  try { h.made.save('ben', 'leverage', trip('Put €20 of search ads on it, and count who signs up.')); } catch (e) { refused = e.message; }
  say(`   ben's first idea is refused before anyone sees it. ${refused}`);
  /** The team's pick, once the owner has said yes and tried it: what was measured decides. */
  const tryOnce = (v, measured) => {
    const m = h.made.use(OWNER, v.decision.work.id);
    say(`   The owner says yes to ${m.id}, and tries it once: ${money(0, 'EUR', 0)}, and ${measured.minutes} minutes. ${judge(m.sheet.measure, measured.before, measured.after).text}`);
    return h.made.tried(OWNER, m.id, measured);
  };
  const whyTry = (a, p) => (p >= 0.55 ? 'It runs on what families do every week already.' : 'I can’t tell before someone has tried it.');
  h.made.save('ana', 'leverage', list());
  h.made.save('ben', 'leverage', trip('Ask one neighbour. Go once for both households, and time it.'));
  const firstIdea = hold('make', 'leverage', { votes: { cas: 'ana' }, p1: (a, by) => (by === 'ana' ? { ana: 0.6, ben: 0.75, cas: 0.5 } : { ana: 0.45, ben: 0.8, cas: 0.45 })[a], why: whyTry });
  say(`   Then ben asks a neighbour instead, and ana drafts “${list().title}”. The team gives ana's ${pct(answer(firstIdea).round2)} and ben's ${pct(firstIdea.answer[firstIdea.agenda.find(i => i.id !== firstIdea.decision.item).id].round2)} that the owner's test shows it helps.`);
  say(`   Every idea also answers a question: “${ASK}” When everybody sees it right, somebody else has probably made that change already.`);
  for (const [who, { sheet: { belief: b } }] of [['ana', list()], ['ben', trip('')]]) say(`   Most people think “${b.most}”, and ${who} says: “${b.instead}”.`);
  const dropped = tryOnce(firstIdea, { before: 41, after: 38, minutes: 79, note: 'The queue took the longest, not the walk.' });
  say(`   So ${dropped.id} is ${dropped.trial.held ? 'in use' : 'dropped, and the step is due again'}. The owner wrote what else there was to see: “${dropped.trial.note}”`);
  say(`   And what ana believed? ${knownText(h.edge.of(dropped.sheet.belief))} Finding out cost ${dropped.trial.minutes} minutes, and nothing is built on it.`);
  h.made.save('ben', 'leverage', trip('Ask one neighbour. Go once for both households, and time it.'));
  const secondIdea = hold('make', 'leverage', { p1: fixed({ ana: 0.6, ben: 0.85, cas: 0.5 }), why: whyTry });
  say(`   Neighbours who take turns stand in it half as often, so ben drafts “${secondIdea.drafts[0].draft.title}” again. The team gives it ${pct(answer(secondIdea).round2)}.`);
  const held = tryOnce(secondIdea, { before: 41, after: 24, minutes: 48 });
  say(`   So ${held.id} is ${held.trial.held ? 'in use, and every later step works from it' : 'dropped'}. What it may cost later stands apart from the test: ${held.sheet.costs.map(c => `${low(c.what)} (${costText(c, 'EUR')})`).join(', ')}.`);
  say(`   What is it worth? Not what the bag or the shop costs, but the opportunity cost it saves. The team's guess: ${low(h.made.saves(held))}.`);
  const told = h.made.worth(OWNER, held.id, { known: 'heard', source: 'Both households, after the trip', amount: 17, worth: 5 });
  say(`   So the owner asks them: “${VALUE.ask}” ${VALUE.name}: ${low(h.made.saves(told, { you: true }))}. A price of €6 a month leaves them clearly better off.`);
  say(`   And what ben believes? ${knownText(h.edge.now())}`);
  h.edge.found(OWNER, 'others', { is: 'yes', source: 'Five parents at the school gate. Four of them would never ask a neighbour.' });
  const edge = h.edge.heard(OWNER, 'I thought I was the only one who would like that.');
  say(`   So the owner asks people what they think, and doesn't tell them first. ${sentence(edge.others.text)} ${CORNERS[edge.corner].name}: ${low(CORNERS[edge.corner].text)}`);
  say(`   Everything the team makes starts from that now, and speaks first to the people who felt it already. One of them: “${edge.said[0].text}”`);
  const trials = [firstIdea, secondIdea].map(v => h.meeting.view(OWNER, v.id));
  say(`   What the owner measured scores the team's forecasts too (${trials.map(v => `${pct(answer(v).round2)}: ${v.outcome}`).join('; ')}).`);

  act('After the season · The pit stop: the PvE next to the numbers');
  h.workflow.plug(OWNER, 'pitstop');
  say('   The owner plugs in the pit stop: after every test the team holds everything against the PvE, and advises to go on, to change it or to stop.');
  h.tasks.checked(OWNER, 'business:R2', { holds: true, saw: 'Read every complaint of the last month: none about pressure or hidden costs.' });
  const facts = h.pitstop.overview(), fact = id => facts.innovation.find(l => l.startsWith(`business:${id} `));
  say(`   The harness works out the facts, from the owner's sources. ${facts.project[0]}`);
  for (const id of ['R1', 'R2', 'P1']) say(`   ${fact(id)}`);
  for (const about of [VALUE.name, 'Most people think']) say(`   ${facts.innovation.find(l => l.includes(about))}`);
  say(`   Where the PvE says too little: ${facts.thin.join(' ')}`);
  const refunds = h.pitstop.numbers().find(r => r.ref === 'business:R1').value;
  h.made.save('ana', 'pitstop', {
    ...make('pitstop', 'Answer who can’t eat everything', [
      'Profit is where it was a month ago, and so is the share of trials that pay.',
      'Refunds and complaints stay well below their limits. Three readers asked about picky eaters, and nothing in the PvE answers them.',
      'Most of our tests found no winner. They were small changes, and this wish is a big one.',
      'Put the wish in the PvE as something people said, and ask that every plan can answer it.',
    ]),
    advice: 'change', changes: [
      { why: 'Three readers of the cooking blog asked.', change: { op: 'update', section: 'wishes', id: open.id, item: { known: 'heard', source: 'Three readers of the cooking blog' } } },
      { why: 'Nothing in the PvE answers that wish.', change: { op: 'add', section: 'requirements', item: { text: 'A plan can leave out what someone at the table can’t eat.', check: 'Plan a week without nuts and without pork, on a phone.', from: [open.id] } } },
      { why: `Refunds are at ${(refunds * 100).toFixed(1)}%.`, change: { op: 'update', section: 'requirements', id: 'R1', item: { metric: 'refunds/paid <= 4%' } } },
    ],
  });
  h.made.save('ben', 'pitstop', {
    ...make('pitstop', 'It works, so go on', ['The season made money.', 'Every limit holds.', 'We found three winners.', 'Go on with the tests: a change now costs time.']), advice: 'go_on',
  });
  const pitMet = hold('make', 'pitstop', {
    votes: { cas: 'ana' }, p1: (a, by) => (by === 'ana' ? { ana: 0.7, ben: 0.5, cas: 0.55 } : { ana: 0.3, ben: 0.8, cas: 0.45 })[a],
    why: (a, p) => (p >= 0.5 ? 'It is what the facts ask for.' : 'It leaves out what nobody has answered.'),
    talk: { ana: [{ text: 'This says nothing about the guess. One person who can’t eat nuts decides for the whole table.', about: 'ben', ref: `business:${open.id}`, evidence: { kind: 'data', source: 'Three readers of the cooking blog' } }] },
  });
  const pit = h.made.get(pitMet.decision.work.id);
  say(`   ana drafts a change to the PvE, ben drafts to go on, cas passes. In the talk: “${pitMet.remarks[0].text}”`);
  say(`   The team gives ana's ${pct(answer(pitMet).round2)} that the owner follows it, and ben's ${pct(pitMet.answer[pitMet.agenda.find(i => i.id !== pitMet.decision.item).id].round2)}. ${pit.id} waits for the owner, with ${plural(pit.review.changes.length, 'change')}:`);
  pit.review.changes.forEach((c, i) => say(`   ${i + 1}. ${c.text} Why: ${c.why}`));
  const { decision } = h.made.decide(OWNER, pit.id, { what: 'change', changes: [0, 1], note: 'First see what more choice does to refunds.' });
  say(`   The owner takes over the first two, and writes: “${decision.note}” The PvE is now version ${decision.version}, and ${h.pitstop.overview().thin.length ? 'still says too little somewhere' : 'no wish in it is a guess or without an answer'}.`);

  act('After the season · A bigger budget seats a bigger team');
  h.pve.propose(OWNER, { pve: 'business', reason: 'The season paid for itself: more room for ads.', change: { op: 'update', section: 'constraints', id: 'C1', item: { text: 'Advertising costs at most €200 a day.', metric: 'daily_spend <= 200' } } });
  const seats = h.teamSeats();
  say(`   The season paid for itself, so the owner raises the advertising budget to €200 a day. ${h.seats().why}`);
  say(`   dex, who waited all season, takes the new seat. From the next meeting on, the team is ${and(seats.active)}.`);

  act('After the season · The project documents');
  const papers = h.documents.list(), sorts = [...new Set(papers.map(d => d.kind))], ofKind = k => papers.filter(d => d.kind === k);
  say(`   Nobody wrote a document, and yet there are ${papers.length}: ${and(sorts.map(k => plural(ofKind(k).length, ofKind(k)[0].name.toLowerCase())))}. The harness made each at its milestone, from what is on record.`);
  const best = papers.find(d => d.kind === 'test');
  say(`   The summary of the first test report: “${h.documents.read(best.id).parts[0].blocks[0].text}”`);

  const paperPath = path.join(out, 'documents');
  fs.mkdirSync(paperPath, { recursive: true });
  for (const d of papers) { const { name, data } = asFile(h, d.id, 'docx'); fs.writeFileSync(path.join(paperPath, name), data); }

  const reportPath = path.join(out, 'report.html');
  fs.writeFileSync(reportPath, renderReport(h));
  say(`\nThe owner's view: ${reportPath}`);
  say(`The documents, as Word files: ${paperPath}`);
  if (!store) say(`The workspace: ${dbPath} (try: harness status --db ${dbPath})`);
  const summary = {
    team: { level: tl.level, earned: tl.earned, record: team },
    records: Object.fromEntries(AGENTS.map(id => [id, h.meeting.record(id)])),
    experiments: exps.map(e => ({ id: e.id, title: e.title, status: e.status, revision: e.revision, winner: e.result ? e.result.winner : null, summary: e.result ? e.result.summary : null })),
    profit: m.profit,
    growth: h.growth.list().map(g => ({ id: g.id, channel: g.channel, status: g.status, researched: !!g.research, funded: !!g.fundedAt, spent: spentFrom(g.id) })),
    pending: h.approvals.list({ status: 'pending' }).length,
    ui: h.ui().kits.map(k => `${k.ref} ${k.kit}`),
    seats,
    workflow: h.workflow.get().steps.map(s => s.id),
    made: h.store.all('made').map(x => `${x.id} ${x.step} ${x.status}`),
    saves: { guess: held.sheet.saves, found: told.found },
    beliefs: h.edge.all().map(b => `${b.instead}: ${b.corner}`),
    pit: { advice: pit.review.advice, decided: decision.what, changes: decision.changes.map(i => i + 1), thin: facts.thin.length, thinAfter: h.pitstop.overview().thin.length },
    meetings,
    documents: Object.fromEntries(sorts.map(k => [k, ofKind(k).length])),
    events: h.store.eventCount(),
  };
  h.close();
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runDemo({ out: process.argv[2] || 'harness-demo' });
}
