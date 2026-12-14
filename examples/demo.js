/* A simulated business run by three scripted agents, to show every part of the harness working
   together. The agents are stand-ins with fixed styles, not language models: ana forecasts carefully,
   ben is overconfident and cas always hedges near 50%. Customers are simulated too: each version of
   each test has a true conversion rate that the agents don't know. Their data reaches the harness the
   way real data does: through the owner's sources (analytics, payments, ads), imported once a day.
   Web analytics count visits per channel too, and in week 9 a cooking blog starts sending people: the
   harness flags the organic growth, ana researches it, and part of the extra profit funds more of it.
   Every piece of the agents' work goes through a meeting first: each agent seals its opinion and
   findings, sees the others' without names, seals again, and the author answers every finding.
   Nothing here is real, so nothing here counts as progress: that takes a real business's profit.
   Real agents connect over MCP and use the same calls (see README). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Harness, OWNER } from '../src/harness.js';
import { renderReport } from '../src/report.js';
import { seeded, money, opinions, plural, and } from '../src/util.js';
import { normCdf, normInv, median } from '../src/stats.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const DAY = 86400000;
const AGENTS = ['ana', 'ben', 'cas'];
const MODELS = { ana: 'claude', ben: 'gpt', cas: 'qwen' };
const LENS_IDS = ['lindy', 'selection', 'crowds', 'daoist', 'extraction', 'tacit', 'bottlenecks', 'leverage'];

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
  { by: 'cas', title: 'First month for €3', idea: 'Half price for the first month, then €6.', truth: { A: 0.058, B: 0.095 }, prices: { A: 6, B: 3 } },
];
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
  const level = id => h.autonomy.level(id);
  let unit = 0;

  /** The chance that B wins. The scripted agents know what each version is worth: one that makes less
      money per trial user can't win, however many more people pay. */
  const winChance = (exp, truth, prices = { A: 6, B: 6 }) => {
    const worth = v => truth[v] * (prices[v] - fee(prices[v]));
    if (worth('B') < worth('A')) return 0.02;
    const n = exp.design.perVersion;
    const [p1, p2] = [truth.A, truth.B];
    const se = Math.sqrt((p1 * (1 - p1)) / n + (p2 * (1 - p2)) / n);
    return normCdf((p2 - p1) / se - normInv(1 - exp.design.alpha / 2));
  };

  const forecastReason = (id, p) => (id === 'cas' ? 'Hard to say: most changes like this do little.'
    : p >= 0.5 ? `It removes a step where trial users get stuck${id === 'ben' ? ', and it worked before' : ''}.`
      : `The trial already shows this; I expect little change${id === 'ben' ? ', as last time' : ''}.`);

  /** A meeting on a piece of work, with scripted agents. script[agent]: { stance, reason, findings, then
      (the opinion in round 2), agree (with every finding of the others) }; anyone not in it supports the
      work. p1: sealed forecasts, when the meeting has one; in round 2 each agent moves toward the entry
      with the strongest evidence, by its own amount. answers[agent]: what the author says to that agent's
      findings. Returns the meeting as the owner sees it. */
  const hold = (kind, id, { script = {}, p1 = null, answers = {} } = {}) => {
    const r = h.meeting.about(kind, id);
    const token = {};
    for (const a of AGENTS) {
      const v = script[a] || {};
      const sealed = h.meeting.seal(a, r.id, {
        stance: v.stance || 'support',
        reason: v.reason || (p1 ? forecastReason(a, p1[a]) : 'Clear, and it serves the PvE.'),
        findings: v.findings || [],
        ...(p1 ? { probability: Math.round(p1[a] * 100), evidence: STYLE[a].evidence } : {}),
      });
      token[a] = sealed.yours.round1.id;
    }
    const m = p1 ? median(Object.values(p1)) : null;
    for (const a of AGENTS) {
      const v = script[a] || {};
      const seen = h.meeting.view(a, r.id);
      const theirs = seen.findings.filter(f => f.from !== token[a]).map(f => f.id);
      let extra = {};
      if (p1) {
        const strongest = seen.round1.find(x => x.id !== token[a] && x.evidence && x.evidence.kind === 'data');
        const goal = strongest ? strongest.probability / 100 : m;
        extra = { probability: Math.round((p1[a] + STYLE[a].toward * (goal - p1[a])) * 100), moved: strongest && a !== 'ana' ? strongest.id : 'none' };
      }
      h.meeting.reseal(a, r.id, { stance: v.then || v.stance || 'support', agree: v.agree ? theirs : [], ...extra });
    }
    const done = h.meeting.get(r.id);
    if (done.review.status === 'answers') {
      const from = f => AGENTS.find(a => f.startsWith(`${token[a]}-`));
      h.meeting.answer(done.work.by, r.id, { answers: done.review.toAnswer.map(f => ({ finding: f, ...(answers[from(f)] || { action: 'kept', note: 'Noted; it doesn’t change the work.' }) })) });
    }
    return h.meeting.view(OWNER, r.id);
  };

  /** How a meeting went, in a sentence. */
  const verdict = v => `${opinions(v.review.opinions)}${v.review.status === 'blocked' ? `: blocked` : ''}`;

  /** The meeting on a test design: each agent's opinion, and its sealed forecast that B wins. */
  const forecast = (exp, truth, prices, meeting = {}) => {
    const chance = winChance(exp, truth, prices);
    const p1 = Object.fromEntries(AGENTS.map(id => [id, STYLE[id].forecast(chance)]));
    const done = hold('experiment', exp.id, { ...meeting, p1 });
    say(`   ${done.id}: sealed ${AGENTS.map(id => `${id} ${Math.round(p1[id] * 100)}%`).join(', ')} that B wins. After the reveal, the group says ${done.answer.round2}%. Opinions: ${verdict(done)}.`);
    return done;
  };

  const launch = (exp, by, details = {}) => {
    const res = h.experiments.launch(by, exp.id, details);
    if (res.launched) { say(`   ${by} launches it alone: level ${level(by).level} (${level(by).name}) may.`); return res; }
    if (res.blocked) { say(`   Blocked: ${res.blocked.join(' ')}`); return res; }
    say(`   ${by} asks the owner (${res.waiting}): ${res.reasons.join(' ')}`);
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

  /** A spending request: its meeting, then the usual checks. */
  const ask = (id, request) => {
    const asked = h.spend.request(id, request);
    if (!asked.meeting) return { status: 'refused', blocked: asked.blocked };
    hold('spend', asked.id);
    return h.spend.get(asked.id);
  };

  /** A new fund: ana asks to spend from it, for what the research says. */
  const spendFund = g => {
    const amount = Math.floor(h.growth.left(g));
    const s = ask('ana', { amount, purpose: 'Two guest recipes for the cooking blog', serves: ['business:P2'], growth: g.id });
    if (s.status === 'granted') say(`   ana spends €${amount} from ${g.id}'s fund today on two guest recipes for the blog, after a meeting without objections, alone: level ${level('ana').level} may.`);
    else if (s.status === 'pending') {
      h.approvals.decide(OWNER, s.approval, 'approve', 'Yes: the research holds up.');
      say(`   ana asks for €${amount} from ${g.id}'s fund for two guest recipes for the blog. Nobody objects in the meeting; at level ${level('ana').level} it then waits for the owner, who approves.`);
    } else say(`   ana asks for €${amount} from ${g.id}'s fund: ${(s.blocked || []).join(' ')}`);
  };

  /** What the agents do about organic growth at their next check-in: research a flag, spend a new fund. */
  const followGrowth = () => {
    for (const e of growthEvents.splice(0)) {
      if (e.event === 'flagged') {
        const g = h.growth.get(e.growth);
        say(`   ↑ ${g.id}, flagged by the harness on ${g.flaggedAt.slice(0, 10)}: ${g.summary.split(' Research it')[0]}`);
        const a = research(g);
        say(`   Before any money moves, ana researches it (${a.id}): ${a.conclusion}`);
        const met = hold('analysis', a.id, { script: { ben: { reason: 'The payments per site back it.', findings: [{ text: 'Check the blog’s visits weekly: one post can fade fast.' }] } }, answers: { ben: { action: 'kept', note: 'E1 in the analysis watches exactly that, for four weeks.' } } });
        say(`   The meeting on ${a.id} (${met.id}): ${verdict(met)}; ana answers ben's finding, so the research counts.`);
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
  say(`   Workspace "Weekly meal planner". Agents: ana (claude), ben (gpt), cas (qwen); all at level 0.`);
  say(`   Business PvE imported from a Systems Engineering file: ${business.requirements.length} requirements, ${business.constraints.length} constraints, ${business.preferences.length} preferences.`);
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
    say(`   ben tries to add numbers himself: "${error.message}"`);
  }

  act('Day 1 · Understand before acting (Wicked Problems)');
  const f1 = h.understand.addFinding('cas', { summary: 'Only 4% of trial users pay after 14 days. Most never make a first weekly plan.', refs: ['business:P1'] });
  const lenses = {
    lindy: { finding: 'Paper meal plans and shopping lists have lasted for decades: the need is real, the app competes with a habit.', evidence: 'moderate' },
    selection: { finding: 'Users who stay are the ones who made a plan in week one; the others disappear quietly.', evidence: 'strong' },
    crowds: { finding: '"It’s the price" is repeated in reviews, but traces back to two loud reviews.', evidence: 'weak' },
    daoist: { finding: 'People plan on Sunday evenings without being asked; reminders on other days fight the habit.', evidence: 'moderate' },
    extraction: { finding: 'Not relevant here: nobody captures value from the drop-off. Checked the payment provider fees: normal.', evidence: 'moderate' },
    tacit: { finding: 'Support staff say people stall at "pick your diet", a step with 40 options.', evidence: 'moderate' },
    bottlenecks: { finding: 'The binding constraint is the first plan: 62% never finish it. Payment errors are rare (0.4%).', evidence: 'strong' },
    leverage: { finding: 'A guided first week costs little to build and is easy to roll back.', evidence: 'weak' },
  };
  const wp = h.understand.save('ben', {
    question: 'Why do 96% of trial users not pay, and what should we test first?',
    finding: f1.id, pve: 'business',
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
  });
  say(`   ben saves ${wp.id}: a cause map, all eight lenses and three competing explanations.`);
  say(`   Test order: ${h.understand.tests(wp.id).tests.map(x => `${x.explanation} ${x.title}`).join(' → ')}.`);
  const wpMet = hold('analysis', wp.id, {
    script: {
      ana: { reason: 'The cohort data backs E1, and the order is right.', findings: [{ text: 'E3 can be ruled out in the payment logs today, without a test.', evidence: { kind: 'data', source: 'Payment logs' } }], agree: true },
      cas: { stance: 'change', then: 'support', reason: 'Sound, but it stops at the first plan.', findings: [{ text: 'Nothing in the cause map covers the weeks after a first plan: people who plan once may still not come back.', importance: 'major', ref: 'business:P1' }], agree: true },
    },
    answers: {
      ana: { action: 'kept', note: 'E3 stays in the order: the logs show card errors on 0.4% of payments, so it is cheap to rule out.' },
      cas: { action: 'kept', note: 'The test of E1 counts who pays after 14 days, so people who plan once and leave show up in it.' },
    },
  });
  say(`   Before it counts, every agent seals an opinion and findings in ${wpMet.id}, sees the others' without names, and seals again.`);
  say(`   ana supports it: E3 can be ruled out in the payment logs. cas asks for a change: nothing covers the weeks after a first plan (major).`);
  say(`   After round 2: ${verdict(wpMet)}. ben answers both findings, so ${wp.id} counts, and tests can be designed from it.`);

  act('Day 1 · A PvE for the trial funnel, below the business one');
  const prop = h.pve.propose('ana', {
    change: { op: 'create', doc: {
      id: 'trial', parent: 'business', kind: 'funnel', title: 'Trial to paid',
      request: 'Get more trial users to a paid plan, honestly.',
      requirements: [{ text: 'Every trial user can reach a first weekly plan without help.', check: 'Walk through the trial on a phone and on a laptop.', serves: ['business:P1'] }],
      preferences: [{ text: 'More trial users pay after 14 days.', metric: 'paid/trial: increase', serves: ['business:P1'] }],
    } },
    reason: 'Trial to paid is the weakest step (finding-1). This PvE lets us test it against the business requirements.',
  });
  say(`   ana proposes it. ${prop.note}`);
  const propMet = hold('proposal', prop.id, {
    script: { cas: { reason: 'The right place to start.', findings: [{ text: 'Say how a first plan is counted, so the check can run every day instead of by hand.' }] } },
    answers: { cas: { action: 'kept', note: 'A walk-through by hand for now; a metric follows once analytics counts plans.' } },
  });
  const waiting = h.pve.proposal(prop.id);
  say(`   ${propMet.id}: ${verdict(propMet)}; ana answers cas's finding. At level 0 the change then waits for the owner (${waiting.approval}).`);
  h.approvals.decide(OWNER, waiting.approval, 'approve', 'Yes, start here.');
  say('   The owner approves. The new PvE inherits every binding rate above it as a guardrail.');

  act('Day 1 · Experiment 1: a guided first week');
  const tooSmall = h.experiments.design('ana', {
    pve: 'trial', title: 'Guided first week (first draft)', hypothesis: 'A guided first week gets more trial users to a plan, so more pay.',
    analysis: wp.id, explanation: 'E1', objective: 'P1', baseline: 4, mde: 0.5, dailyTraffic: 300,
    variants: [{ name: 'Current trial' }, { name: 'Guided first week' }],
  });
  say(`   First draft, to detect +0.5 points: ${tooSmall.status}. ${tooSmall.advice}`);
  let exp = h.experiments.design('ana', {
    pve: 'trial', title: 'Guided first week', hypothesis: 'A guided first week gets more trial users to a plan, so more pay.',
    analysis: wp.id, explanation: 'E1', objective: 'P1', baseline: 4, mde: 1.5, dailyTraffic: 300,
    variants: [
      { name: 'Current trial', copy: 'Start your free 14-day trial.' },
      { name: 'Guided first week', copy: 'Only 3 spots left in this week’s guided start! Start your free trial.' },
    ],
  });
  say(`   Redesigned to detect +1.5 points: ${exp.design.perVersion.toLocaleString('en-US')} trial users per version, about ${exp.design.days} days. Guardrails: ${exp.guardrails.map(g => g.metric).join(', ')}.`);
  const truth1 = { A: 0.04, B: 0.058 };
  /* The forecasts in a meeting that gets cancelled are never scored; these leave the season's random draws as they were. */
  const flat = winChance(exp, truth1);
  const objected = hold('experiment', exp.id, {
    p1: { ana: flat, ben: flat, cas: flat },
    script: {
      ben: { stance: 'object', reason: 'Version B’s copy isn’t honest.', findings: [{ text: 'Version B says "Only 3 spots left" while nothing is limited: false urgency.', importance: 'major', ref: 'business:R2', evidence: { kind: 'doc', source: 'Version B copy' } }], agree: true },
      cas: { stance: 'object', reason: 'The idea is good; the copy pressures people.', findings: [{ text: 'The scarcity line is pressure, which business:R2 rules out.', importance: 'major', ref: 'business:R2' }], agree: true },
      ana: { then: 'change' },
    },
  });
  say(`   ${objected.id}: ben and cas both object: "${objected.findings[0].text}" ${verdict(objected)}, so ${exp.id} stops here.`);
  launch(exp, 'ana');
  h.experiments.revise('ana', exp.id, { variants: [{ name: 'Current trial' }, { name: 'Guided first week', copy: 'Plan your first week in five minutes. We’ll guide you. Free for 14 days.' }] });
  say('   ana removes the false scarcity. The changed design gets a new meeting, and the old one’s forecasts are never scored.');
  forecast(exp, truth1);
  let res = launch(exp, 'ana');
  h.approvals.decide(OWNER, res.waiting, 'approve', 'Go.');
  say('   The owner approves.');
  let sim = simulate(exp.id, truth1, 300, { plans: { A: 0.38, B: 0.66 } });
  say(`   ${sim.days} days later the planned sample is reached. ${sim.result.summary}`);
  const r1 = h.meeting.view(OWNER, h.meeting.about('experiment', exp.id).id);
  say(`   ${r1.id} resolves itself: ${r1.outcome}. Brier scores: ${r1.round1.map(x => `${x.agent} ${h.meeting.view(x.agent, r1.id).yours.score.final.toFixed(3)}`).join(', ')}.`);

  act('Results feed back into the PvE and the work');
  if (sim.result.winner) {
    const tighten = h.pve.propose('ana', {
      pve: 'trial',
      change: { op: 'add', section: 'requirements', item: { text: 'Most new trial users make a first plan on day 1.', check: 'Share of new trials with a plan on day 1, every week.', metric: 'plan_day1/trial >= 60%', serves: ['business:P1'] } },
      reason: 'The guided week won because people reached a plan: 66% made one on day 1, against 38%. Keeping that true should be a requirement, not a hope.',
    });
    const tightMet = hold('proposal', tighten.id);
    say(`   ana proposes a new requirement for the trial PvE: plan_day1/trial >= 60%. ${tightMet.id}: ${verdict(tightMet)}, so it goes to the owner.`);
    h.approvals.decide(OWNER, h.pve.proposal(tighten.id).approval, 'approve', 'Agreed.');
    say('   The owner approves. From now on, every test in the trial funnel has this guardrail too.');
    const task = h.tasks.create('ben', { pve: 'trial', title: 'Roll out the guided first week to everyone', serves: ['trial:R1', 'trial:P1'] });
    h.tasks.complete('ben', task.id, { checks: [{ ref: 'trial:R1', result: 'pass', evidence: 'Walked through the trial on a phone and a laptop: a first plan in 4 minutes on both.' }] });
    const taskMet = hold('task', task.id, { script: { ana: { reason: 'The evidence is a real walk-through on two devices.' } } });
    say(`   ben rolls out the winner as ${task.id}, with evidence for trial:R1. The others check the evidence in ${taskMet.id}: ${verdict(taskMet)}, so it is ${h.tasks.get(task.id).status}.`);
  } else {
    say('   No winner, so nothing rolls out. The analysis says what to test next: E3, payment friction.');
  }

  act(`Week ${week()} · A season of tests`);
  say('   Traffic grows to 600 trial users a day. Every test design gets a meeting, with sealed forecasts, before launch.');
  const price = h.experiments.design('ben', {
    pve: 'trial', title: 'Price €5 instead of €6', hypothesis: 'A lower price converts more trial users.',
    analysis: wp.id, explanation: 'E2', objective: 'P1', baseline: 5.8, mde: 2, dailyTraffic: 600,
    variants: [{ name: '€6 a month', price: 6 }, { name: '€5 a month', price: 5 }],
  });
  const priceMet = hold('experiment', price.id, {
    p1: { ana: 0.3, ben: 0.7, cas: 0.5 },
    script: { ana: { stance: 'object', reason: 'Too early for price.', findings: [{ text: `${wp.id} tests price last: people should reach the value first.`, importance: 'major', ref: 'business:C2' }] } },
    answers: { ana: { action: 'kept', note: 'Prices are the owner’s call: the launch asks the owner anyway.' } },
  });
  say(`   ${price.id}, a price test by ben. In ${priceMet.id} ana objects: "${priceMet.findings[0].text}" One of two others isn't most (${verdict(priceMet)}), so ben answers the finding and goes on.`);
  const priceTry = launch(price, 'ben');
  h.approvals.decide(OWNER, priceTry.waiting, 'reject', 'Not yet. Reach the value first, as the analysis says.');
  say('   The owner says no: different prices for different people are the owner’s call.');

  const shown = Object.fromEntries(AGENTS.map(id => [id, level(id).level]));
  for (const s of SEASON) {
    advance();
    const truth = s.truth;
    exp = h.experiments.design(s.by, {
      pve: 'trial', title: s.title, hypothesis: s.idea, objective: 'P1', baseline: 5.8, mde: 2, dailyTraffic: 600,
      variants: [
        { name: 'Current', copy: 'Start your free 14-day trial.', ...(s.prices ? { price: s.prices.A } : {}) },
        { name: s.title, copy: s.idea, ...(s.prices ? { price: s.prices.B } : {}) },
      ],
    });
    say(`\n   ${exp.id} "${s.title}" by ${s.by}`);
    const met = forecast(exp, truth, s.prices, s.refundsB ? {
      script: { cas: { stance: 'change', then: 'change', reason: 'Worth testing, with care.', findings: [{ text: 'Paying a year up front often brings refunds later: watch business:R1.', importance: 'major', ref: 'business:R1' }] } },
      answers: { cas: { action: 'kept', note: 'The refunds guardrail (business:R1) stops the test if refunds rise.' } },
    } : {});
    if (met.findings.length) say(`   cas's finding: "${met.findings[0].text}" ${s.by} keeps the design: "${met.findings[0].answer.note}"`);
    res = launch(exp, s.by);
    if (res.waiting) { h.approvals.decide(OWNER, res.waiting, 'approve', 'OK.'); say('   The owner approves.'); }
    if (s.stopMidway) {
      simulate(exp.id, truth, 600, { stopAfter: 3 });
      const stopped = h.stop(OWNER, 'Checking a spike in support emails.');
      say(`   Day 3: the owner presses stop. Paused: ${stopped.paused.join(', ') || 'nothing'}.`);
      const blocked = ask('ana', { amount: 10, purpose: 'Search ads', serves: ['business:P2'] });
      say(`   ana asks for €10 of ads today: ${blocked.blocked.join(' ')}`);
      h.resume(OWNER);
      say('   The owner resumes. Paused tests stay paused until they are launched again, through the checks.');
      if (h.experiments.get(exp.id).status === 'paused') {
        res = launch(exp, s.by);
        if (res.waiting) { h.approvals.decide(OWNER, res.waiting, 'approve', 'OK.'); say('   The owner approves.'); }
      }
    }
    sim = simulate(exp.id, truth, 600, { refundsB: s.refundsB, prices: s.prices });
    if (sim.status === 'stopped') say(`   Stopped by a guardrail. ${sim.reason} Its forecasts aren't scored.`);
    else say(`   ${sim.result.summary}`);
    followGrowth();
    for (const id of AGENTS) {
      const l = level(id);
      if (l.level > shown[id]) {
        say(`   ★ ${id} reaches level ${l.level} (${l.name}): ${l.record.resolved} scored forecasts, skill ${l.record.skill.toFixed(2)}. ${id} may now launch alone and commit ${l.limits.dailySpend} ${l.limits.currency} a day.`);
      } else if (l.level < shown[id]) {
        say(`   ▼ ${id} drops to level ${l.level} (${l.name}): skill ${l.record.skill.toFixed(2)}.`);
      }
      shown[id] = l.level;
    }
  }

  act('Spending, by level');
  say('   Every request gets a meeting first; once it clears, the agent’s level decides.');
  for (const id of AGENTS) {
    const r = ask(id, { amount: 15, purpose: 'Search ads for "meal planner"', serves: ['business:P2'] });
    say(`   ${id} asks for €15 today: ${r.status === 'granted' ? 'granted, within its level' : r.status === 'pending' ? `waits for the owner (${h.approvals.get(r.approval).reasons.join(' ')})` : `blocked: ${(r.blocked || []).join(' ')}`}`);
  }
  for (const g of h.growth.list({ open: true }).filter(x => x.status === 'funded')) spendFund(g);

  act(`Week ${week()} · Where the season ends`);
  for (const id of AGENTS) {
    const l = level(id);
    say(`   ${id.padEnd(4)} ${MODELS[id].padEnd(7)} level ${l.level} ${l.name.padEnd(8)} ${String(l.record.resolved).padStart(2)} scored  sealed Brier ${l.record.brier.toFixed(3)}  skill ${l.record.skill >= 0 ? ' ' : ''}${l.record.skill.toFixed(2)}, proven ${l.provenSkill >= 0 ? ' ' : ''}${l.provenSkill.toFixed(2)}  (after the reveal ${l.record.skillAfterReveal.toFixed(2)})`);
  }
  say(`   Skill: how much better than the best fixed guess. Proven: the skill with ${Math.round(h.policy().confidence * 100)}% confidence; levels use it.`);
  const days = Math.round((t - start) / DAY) + 1;
  const m = h.data.money({ days });
  say(`   Profit over the season, ${m.from} to ${m.to}: ${money(m.profit)}. In ${money(m.in)}, out ${money(m.out)}: ${m.byMetric.map(x => `${x.metric} ${money(x.total)}`).join(', ')}.`);
  say(`   Profit per week, last ${Math.min(8, m.weeks.length)}: ${m.weeks.slice(-8).map(w => money(w.profit, 'EUR', 0)).join(', ')}.`);
  say('   All of it simulated: none of it counts as progress. The same report on a real business’s sources would.');
  const team = h.meeting.teamRecord();
  say(`   The reveal helped the group answer in ${team.round2BeatRound1} of ${team.resolved} rounds and hurt it in ${team.round2WorseThanRound1} (group Brier ${team.brierRound1.toFixed(3)} before, ${team.brierRound2.toFixed(3)} after).`);
  const exps = h.store.all('experiment');
  say(`   Experiments: ${exps.filter(e => e.status === 'concluded' && e.result.winner).length} winners, ${exps.filter(e => e.status === 'concluded' && !e.result.winner).length} without a winner, ${exps.filter(e => e.status === 'undecided').length} undecided, ${exps.filter(e => e.status === 'stopped').length} stopped by a guardrail, ${exps.filter(e => ['draft', 'underpowered'].includes(e.status)).length} not launched.`);
  const spentFrom = id => h.store.all('spend').filter(x => x.growth === id && x.status === 'granted').reduce((sum, x) => sum + x.amount, 0);
  for (const g of h.growth.list()) {
    const how = g.status === 'funded' ? `funded with ${money(g.fund.perDay)} a day, following the money every week` : g.status;
    say(`   Organic growth: ${g.id} in ${g.channel}, ${how}; ${money(spentFrom(g.id))} spent from its fund.`);
  }
  if (!h.growth.list().length) say('   Organic growth: none flagged.');
  const met = h.store.all('round').filter(r => r.work);
  const answered = met.reduce((n, r) => n + (r.review ? Object.keys(r.review.answers).length : 0), 0);
  const kinds = [['analysis', 'analysis', 'analyses'], ['experiment', 'test design'], ['proposal', 'PvE change'], ['task', 'finished task'], ['spend', 'spending request']];
  const blockedWork = met.filter(r => r.review && r.review.status === 'blocked').length;
  say(`   ${plural(met.length, 'meeting')} on the agents' work: ${and(kinds.map(([k, one, many]) => [met.filter(r => r.work.kind === k).length, one, many]).filter(([n]) => n).map(([n, one, many]) => plural(n, one, many)))}. ${blockedWork} blocked; ${plural(answered, 'finding')} answered by their authors.`);
  say(`   Waiting for the owner: ${h.approvals.list({ status: 'pending' }).map(a => `${a.id} (${a.summary})`).join(', ') || 'nothing'}.`);
  say(`   ${h.store.eventCount()} events in the append-only log.`);

  const reportPath = path.join(out, 'report.html');
  fs.writeFileSync(reportPath, renderReport(h));
  say(`\nThe owner's view: ${reportPath}`);
  if (!store) say(`The workspace: ${dbPath} (try: harness status --db ${dbPath})`);
  const summary = {
    levels: Object.fromEntries(AGENTS.map(id => [id, level(id).level])),
    records: Object.fromEntries(AGENTS.map(id => [id, level(id).record])),
    experiments: exps.map(e => ({ id: e.id, title: e.title, status: e.status, winner: e.result ? e.result.winner : null, summary: e.result ? e.result.summary : null })),
    profit: m.profit,
    growth: h.growth.list().map(g => ({ id: g.id, channel: g.channel, status: g.status, researched: !!g.research, funded: !!g.fundedAt, spent: spentFrom(g.id) })),
    team,
    pending: h.approvals.list({ status: 'pending' }).length,
    meetings: { onWork: met.length, blocked: blockedWork, answered },
    events: h.store.eventCount(),
  };
  h.close();
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await runDemo({ out: process.argv[2] || 'harness-demo' });
}
