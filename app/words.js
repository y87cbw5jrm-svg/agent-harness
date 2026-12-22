/* What the owner reads. The harness speaks in metrics, ids and percentages, so that nothing is vague; the
   owner is a person with an idea, probably on a phone. This turns what the harness holds into everyday
   sentences: the plan's limits and goals, tests and their results, meetings, what waits for the owner,
   what happened, and why something was refused. It only reads: nothing here changes the business. */
import { OWNER } from '../src/harness.js';
import { money, plural, and } from '../src/util.js';
import { parseMetric } from '../src/pve.js';
import { parseKit } from '../src/ui.js';
import { ACTIVE, appState, looseDoc, nextStep, todo, keeps } from './agents.js';

const DAY = 86400000;
export const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
const low = s => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const stop = s => { const t = String(s || '').trim(); return !t || /[.!?…]["”’)]?$/.test(t) ? t : `${t}.`; };
const num = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** An amount the way people write it: €150, or €12.50. */
export const amount = (x, currency) => money(x, currency, Math.round(x * 100) % 100 === 0 ? 0 : 2);

/** The plan's currency: the draft's until the owner agrees. */
export function currencyOf(h) {
  const app = appState(h);
  const c = !app.agreedAt && app.draft && String(app.draft.currency || '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(c || '') ? c : h.policy().currency;
}

/* ---------- days ---------- */

/** The calendar day of a moment, where the owner is: 2026-12-22. */
export function localDay(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const noon = day => new Date(`${day}T12:00:00`);
export const addDays = (day, n) => { const d = noon(day); d.setDate(d.getDate() + n); return localDay(d); };

/** A day in words, next to today: today, yesterday, or Mon 21 Dec. */
export function dayText(day, today) {
  if (day === today) return 'today';
  if (today && day === addDays(today, -1)) return 'yesterday';
  return noon(day).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

/** The same after "it was" or "it comes": today, yesterday, or on Mon 21 Dec. */
export const onDay = (day, today) => dayText(day, today).replace(/^(?=[A-Z])/, 'on ');

export function whenText(iso, now) {
  const time = new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return `${cap(dayText(localDay(iso), localDay(now)))}, ${time}`;
}

/* ---------- numbers, limits and goals ---------- */

const COMMON = {
  visits: 'visits', visitors: 'visitors', exposures: 'people who saw it', trial: 'trials', signup: 'sign-ups', signups: 'sign-ups',
  paid: 'paying customers', order: 'orders', payment: 'payments', purchase: 'purchases', refund: 'money paid back', refunds: 'refunds',
  complaints: 'complaints', spend: 'spending', ad_spend: 'spending on ads', cost: 'costs', fee: 'fees', new_people: 'new people',
};
const MONEY = /(^|_)(spend|spending|cost|costs|budget|price|revenue|profit|income|turnover|fees?|sales_value)$/;
const EVERY = { daily: 'day', weekly: 'week', monthly: 'month' };
const OPS = { '<=': 'at most', '<': 'less than', '>=': 'at least', '>': 'more than', '=': 'exactly' };

/** What a metric counts, as the owner would say it: the words agreed in the interview come first. */
export function nameOf(h, metric) {
  const own = appState(h).words || {};
  return own[metric] || COMMON[metric] || String(metric).replace(/_/g, ' ');
}

/** A rate as people count: 5% is 5 of every 100, 0.5% is 1 of every 200. */
function outOf(rate) {
  for (const n of [100, 200, 400, 1000, 10000]) {
    const x = rate * n;
    if (x >= 1 - 1e-9 && Math.abs(x - Math.round(x)) < 1e-6) return [Math.round(x), n];
  }
  return [+(rate * 100).toFixed(2), 100];
}

function limitText(h, m) {
  const op = OPS[m.op] || m.op;
  if (m.per) {
    const [x, n] = outOf(m.value);
    return `${cap(nameOf(h, m.name))}: ${op} ${num(x)} for every ${num(n)} ${nameOf(h, m.per)}`;
  }
  const own = (appState(h).words || {})[m.name];
  const every = /^(daily|weekly|monthly)_(.+)$/.exec(m.name);
  const value = m.percent ? `${num(m.value * 100)}%` : MONEY.test(m.name) ? amount(m.value, currencyOf(h)) : num(m.value);
  return `${cap(own || nameOf(h, every ? every[2] : m.name))}: ${op} ${value}${every && !own ? ` a ${EVERY[every[1]]}` : ''}`;
}

function goalText(h, m) {
  const more = m.goal === 'increase' ? 'More' : MONEY.test(m.name) ? 'Less' : 'Fewer';
  return `${more} ${nameOf(h, m.name)}${m.per ? ` for every 100 ${nameOf(h, m.per)}` : ''}`;
}

/** A limit or a goal in words. Takes the harness's metric, or the way a draft writes it. */
export function metricText(h, metric, section = 'requirements') {
  if (!metric) return '';
  let m = metric;
  if (typeof metric === 'string') {
    try { m = parseMetric(metric, section); } catch { return metric; }
  }
  return m.goal ? goalText(h, m) : limitText(h, m);
}

/* ---------- the plan ---------- */

/** What pages are built from, in a sentence. */
export function kitText(ui) {
  let kit = null;
  try { kit = parseKit(ui); } catch { return typeof ui === 'string' ? stop(ui) : ''; }
  if (!kit) return '';
  return `Pages are built with ${and(kit.libraries)}${kit.effects.length ? `. Animated effects come from ${and(kit.effects)}, at most ${kit.maxEffects} on a page` : ''}.`;
}

/** The plan as it stands, agreed or still a draft: the programme of requirements in everyday words. */
export function planView(h) {
  const app = appState(h);
  const root = h.pve.root();
  const raw = app.agreedAt ? root : app.draft;
  if (!raw) return null;
  const d = looseDoc(raw);
  const item = section => x => ({ text: x.text, check: x.check, measure: metricText(h, x.metric, section), kit: x.ui ? kitText(x.ui) : '' });
  return {
    title: d.title, version: app.agreedAt ? root.version : null, agreedAt: app.agreedAt,
    offer: [['What you offer', d.deliver.deliverable], ['Who it is for', d.deliver.audience], ['What it does for them', d.deliver.outcome]].filter(x => x[1]),
    must: d.requirements.map(item('requirements')), limits: d.constraints.map(item('constraints')), better: d.preferences.map(item('preferences')),
    decided: d.direction, check: d.howToCheck,
  };
}

/** What a plan has to say before the owner can agree on it: [{ label, done }]. */
export function settled(h) {
  const p = planView(h);
  const has = label => !!p && p.offer.some(([k]) => k === label);
  return [
    { label: 'What you offer', done: has('What you offer') },
    { label: 'Who it is for', done: has('Who it is for') },
    { label: 'What must always be true', done: !!p && p.must.some(x => x.check || x.measure) },
    { label: 'What it may cost', done: !!p && p.limits.some(x => x.measure) },
    { label: 'What should get better', done: !!p && p.better.some(x => x.measure) },
  ];
}

/** The plan as text, to copy. */
export function planCopy(h) {
  const p = planView(h);
  if (!p) return '';
  const lines = (title, list) => (list.length ? [``, `## ${title}`, ...list.map(x => `- ${x.text}${x.measure ? ` (${x.measure})` : ''}${x.kit ? ` ${x.kit}` : ''}${x.check ? `\n  How to check: ${x.check}` : ''}`)] : []);
  return [
    `# ${p.title}`, ...p.offer.map(([k, v]) => `${k}: ${v}`),
    ...lines('Must always be true', p.must), ...lines('Fixed limits', p.limits), ...lines('What the team improves', p.better),
    ...(p.decided.length ? ['', '## What you decided', ...p.decided.map(x => `- ${x.label} ${x.value}`)] : []),
    ...(p.check ? ['', '## How to check the work', p.check] : []),
  ].join('\n');
}

/* ---------- names in place of ids ---------- */

const titleOf = (h, kind, id) => { const r = h.store.get(kind, id); return r && r.title ? `“${r.title}”` : ''; };

const curly = s => String(s || '').replace(/"([^"\n]*)"/g, '“$1”');

/** The agents' own words, with what an id stands for in place of the id. names: ids only this text knows. */
export function tidy(h, text, names = {}) {
  const known = m => (names[m] ? `“${names[m]}”` : null);
  return curly(text)
    .replace(/\b(?:draft|remark|estimate)-[0-9a-f]{8}\b/g, m => known(m) || (m.startsWith('draft') ? 'the proposal' : m.startsWith('remark') ? 'that remark' : 'that estimate'))
    .replace(/\bE\d+\b/g, m => known(m) || m)
    .replace(/\bexp-\d+\b(?:,? (?=“))?(?:“[^”]*”,?)?/g, m => titleOf(h, 'experiment', /exp-\d+/.exec(m)[0]) || 'the test')
    .replace(/\btask-\d+\b/g, m => titleOf(h, 'task', m) || 'the task')
    .replace(/\banalysis-\d+\b/g, 'the analysis').replace(/\bfinding-\d+\b/g, 'what the numbers showed').replace(/\bround-\d+\b/g, 'the meeting').replace(/\bgrowth-\d+\b/g, 'the growth')
    .replace(/\b[a-z][a-z0-9-]{0,39}:[A-Z]\d+\b/g, ref => { const f = h.pve.resolve(ref); return f && f.item && f.item.text ? `“${f.item.text.replace(/[.]$/, '')}”` : ref; })
    .replace(/\b([a-z][a-z_]*)\/([a-z][a-z_]*)\b/g, (m, a, b) => (isMetric(h, a) && isMetric(h, b) ? `${nameOf(h, a)} out of ${nameOf(h, b)}` : m));
}

function isMetric(h, name) {
  const root = h.pve.root();
  return !!root && ['requirements', 'constraints', 'preferences'].some(s => root[s].some(x => x.metric && (x.metric.name === name || x.metric.per === name)));
}

/* ---------- why something can't happen ---------- */

const listed = (h, names) => and(names.split(/, | and /).map(x => nameOf(h, x.trim())));

/* What the harness says → what the owner needs to know. The first that fits is used. */
const REASONS = [
  [/^At level \d+ \(.+?\) launches wait for the owner\./, () => 'The team is still new. Until its forecasts have proved right often enough, it asks you before every start.'],
  [/^At level \d+ \(.+?\) the team can commit ([\d.]+) ([A-Z]{3}) a day alone; this would make ([\d.]+) today\./, (h, m) => `It costs ${amount(+m[3], m[2])} a day, and the team may ${+m[1] ? `spend ${amount(+m[1], m[2])} a day` : 'not spend money'} without asking you yet.`],
  [/^That would go over the business budget of ([\d.]+) ([A-Z]{3}) a day/, (h, m) => `That goes over the ${amount(+m[1], m[2])} a day in your plan.`],
  [/^No data source provides (.+?), so this test could never see a real result\./, (h, m) => `Nobody brings in ${listed(h, m[1])} yet, so this test could never show a result.`],
  [/^No data source provides (.+?), so a guardrail could never be checked/, (h, m) => `Nobody brings in ${listed(h, m[1])} yet, so a limit in your plan couldn’t be checked.`],
  [/^No payments source is connected/, () => 'Nobody brings in the money yet, so profit can’t be measured.'],
  [/^The team is rewriting /, () => 'The team is still changing it.'],
  [/^The owner has stopped/, () => 'You paused everything.'],
  [/^Version ([A-D]) uses (.+?) with no real deadline or stock behind it\./, (h, m) => `Version ${m[1]} pushes people with ${m[2]}, and nothing real is behind it.`],
  [/^Version ([A-D]) uses (.+?), backed by a declared (?:deadline|stock count) \((.+)\)\. The owner confirms/, (h, m) => `Version ${m[1]} says ${m[2]} (${m[3]}). Say yes only if that is true.`],
  [/^Version ([A-D]) doesn’t say what it is built from\./, (h, m) => `Version ${m[1]} doesn’t say what it is built with.`],
  [/^Version ([A-D]) uses (.+?), which (?:isn’t|aren’t) in the UI kit/, (h, m) => `Version ${m[1]} is built with ${m[2]}, which your plan doesn’t include.`],
  [/^Version ([A-D]) uses (\d+ effects?); the UI kit allows (.+?)(?: a page)? \(/, (h, m) => `Version ${m[1]} has ${m[2]} on a page; your plan allows ${m[3]}.`],
  [/^This may reach minors, so the owner reviews it first\./, () => 'Children may see this, so look at it carefully first.'],
  [/^The versions show different prices \((.+)\)\./, (h, m) => `Different people would pay different prices (${m[1]}). That needs your yes.`],
  [/^Version ([A-D]) breaks (.+?) \((.+?)\): ([\d.]+%) measured/, (h, m) => `Version ${m[1]} broke a limit in your plan. ${metricText(h, m[3])}; it was ${m[4]}.`],
  [/^The planned sample wasn’t reached within (\d+) days \((.+)\)/, (h, m) => `Too few people came in within ${m[1]} days (${m[2]}).`],
  [/^Up-to-date data from .+? didn’t come in/, () => 'The newest numbers weren’t filled in on time.'],
  [/^The data doesn’t add up: (.+?)\. Check/, (h, m) => `The numbers don’t add up: ${m[1].replace(/\b([a-z_]+)\b(?= but| units|$|;)/g, x => (COMMON[x] ? nameOf(h, x) : x))}.`],
  [/^No money from units in this test/, () => 'No money was filled in for this test, so its effect on profit is unknown.'],
  [/^No active source measured (.+?) during the test/, (h, m) => `Nobody filled in ${listed(h, m[1])} during the test.`],
  [/^Version ([A-D]) beat the control on .+?, but (.+?) wasn’t measured/, (h, m) => `Version ${m[1]} did better, but a limit in your plan couldn’t be checked.`],
  [/^It couldn’t go ahead: /, (h, m, rest) => `It couldn’t go ahead. ${plain(h, rest)}`],
  [/^(?:It can’t launch now|It can’t be granted now|Nothing was imported): /, (h, m, rest) => plain(h, rest)],
];

/** A reason or a refusal, in words the owner can act on: no ids and no command lines. */
export function plain(h, message) {
  const text = curly(message).trim();
  for (const [re, say] of REASONS) {
    const m = re.exec(text);
    if (m) return say(h, m, text.slice(m[0].length));
  }
  const kept = text.replace(/\s*\([^()]*\bharness [a-z]+[^()]*\)/g, '')
    .split(/(?<=[.!?]) (?=[A-Z“"])/).filter(s => !/\bharness (?:source|agent|data|policy|close|resolve|approve|reject|channel|launch|experiment)\b/.test(s)).join(' ');
  return tidy(h, kept || text).trim();
}

/* ---------- tests ---------- */

const STATUS = {
  draft: ['Getting ready', ''], underpowered: ['Too few people for this test', 'bad'], awaiting_approval: ['Waits for your yes', 'you'],
  running: ['Running', 'live'], paused: ['Paused', ''], concluded: ['Finished', 'good'], undecided: ['No answer', ''], stopped: ['Ended early', 'bad'],
};

/** Who a test counts: trials, visits, or the people who saw it. */
export const unitsOf = (h, exp) => nameOf(h, exp.objective.metric.per || 'exposures');

/** How a test came out, in a few sentences. */
export function resultText(h, exp) {
  const r = exp.result;
  if (!r) return exp.stop ? (exp.stop.by === OWNER ? `You ended it.${exp.stop.reason && !/^(Stopped|Dropped) by the owner\.$/.test(exp.stop.reason) ? ` ${stop(exp.stop.reason)}` : ''}` : `It was stopped for safety. ${plain(h, exp.stop.reason)}`) : '';
  if (r.undecided) return `${plain(h, r.reason)} So nobody can say which version is better.`;
  const m = exp.objective.metric;
  const cur = h.policy().currency;
  const what = nameOf(h, m.name), per = unitsOf(h, exp);
  const rates = c => `${num(c.rate)} ${what} for every 100 ${per}, against ${num(c.control)} for version A`;
  const profit = r.profit ? ` Profit for every 100 ${per}: ${r.profit.map(p => `${amount(p.perUnit * 100, cur)} with version ${p.version}`).join(', ')}.` : '';
  const top = r.comparisons.find(c => c.version === r.winner);
  if (top) return `Version ${top.version} won: ${rates(top)}.${profit}`;
  const said = r.comparisons.map(c => {
    if (c.significant && c.better && !c.guardrailsOk) return `Version ${c.version} did better (${rates(c)}), but it broke a limit in your plan, so it doesn’t win.`;
    if (c.significant && c.better && c.profitOk === false) return `Version ${c.version} did better (${rates(c)}), but it made less profit, so it doesn’t win.`;
    return `Version ${c.version} made no clear difference: ${rates(c)}.`;
  });
  return `${said.join(' ')}${profit}`;
}

/** The first day anyone counts in a test: the day it started, or later when it takes days before it is
    clear what someone does. */
export const countsFrom = exp => addDays(localDay(exp.startedAt), exp.design.wait || 0);

/** Everything the page shows about one test. */
export function testView(h, id) {
  const v = h.experiments.view(OWNER, id);
  const exp = h.experiments.get(id);
  const cur = h.policy().currency;
  const units = unitsOf(h, exp);
  const met = h.meeting.all().filter(r => r.link && r.link.experiment === id && r.state !== 'void').pop();
  const answer = met ? h.meeting.view(OWNER, met.id) : null;
  const chance = answer && answer.answer && answer.decision ? answer.answer[answer.decision.item] : null;
  let [label, tone] = STATUS[exp.status] || [exp.status, ''];
  if (exp.status === 'concluded') [label, tone] = exp.result.winner ? [`Version ${exp.result.winner} won`, 'good'] : ['No clear difference', ''];
  if (exp.status === 'draft' && v.rewriting) label = 'Being changed';
  const ran = exp.startedAt ? Date.parse(h.now()) - Date.parse(exp.startedAt) - (exp.pausedMs || 0) - (exp.pause ? Date.parse(h.now()) - Date.parse(exp.pause.at) : 0) : 0;
  const what = nameOf(h, exp.objective.metric.name);
  const wait = exp.design.wait || 0, days = exp.design.days + wait;
  return {
    id, title: exp.title, status: exp.status, label, tone, idea: tidy(h, exp.hypothesis),
    versions: exp.variants.map((x, i) => ({
      id: x.id, role: i ? 'The new idea' : 'To compare with', name: x.name, description: tidy(h, x.description), copy: x.copy,
      price: x.price != null ? amount(x.price, x.currency || cur) : '', built: x.ui && x.ui.libraries && x.ui.libraries.length ? `Built with ${and(x.ui.libraries)}${x.ui.effects ? `, with ${plural(x.ui.effects, 'effect')}` : ''}` : '',
    })),
    goal: goalText(h, exp.objective.metric), limits: exp.guardrails.map(g => limitText(h, g.metric)),
    size: `It needs ${num(exp.design.perVariant)} ${units} for each version: about ${plural(exp.design.days, 'day')} if ${num(exp.design.dailyTraffic)} come in a day.${wait ? ` People count ${plural(wait, 'day')} after they start, because only then it’s clear what they do. So it takes about ${num(days)} days in all.` : ''}`,
    wait: wait ? { days: wait, from: exp.startedAt ? countsFrom(exp) : null } : null,
    guess: `The team guesses that you have ${num(v.design.baseline)} ${what} for every 100 ${units} now. The test can show a change of ${num(v.design.smallestChange)} or more.`,
    units, progress: v.progress ? v.progress.map(p => ({ version: p.version, n: p.units, of: p.planned })) : null,
    day: exp.startedAt && ['running', 'paused'].includes(exp.status) ? { n: Math.floor(ran / DAY) + 1, of: days } : null,
    soFar: v.interim && v.interim.rates ? v.interim.rates.map(r => ({ version: r.version, text: r.units ? `${num(r.rate)} ${what} for every 100 ${units}${r.profitPerUnit != null ? `, ${amount(r.profitPerUnit * 100, cur)} profit` : ''}` : 'nothing yet' })) : null,
    chance: chance ? { before: chance.round1, after: chance.round2 } : null, meeting: met ? met.id : null,
    waitsForNumbers: !!v.waitingForData, advice: v.advice ? plain(h, v.advice) : '', result: resultText(h, exp), after: keeps(exp),
  };
}

/** Instructions for whoever builds a test's versions: a person, or Claude in another chat. */
export function brief(h, id) {
  const exp = h.experiments.get(id);
  const t = testView(h, id);
  const p = planView(h);
  const n = exp.variants.length;
  const metrics = h.experiments.metricsNeeded(exp).map(m => nameOf(h, m));
  const tasks = h.tasks.list().filter(x => x.experiment === id);
  const kit = p.limits.find(x => x.kit);
  return [
    `# ${exp.title}`, '', `Build the versions of an A/B test for ${p.title}.`, ...p.offer.map(([k, v]) => `${k}: ${v}`), `The test should bring: ${low(t.goal)}.`,
    ...t.versions.flatMap(v => ['', `## Version ${v.id}: ${v.name}`, v.description, ...(v.copy ? [`Text customers read: “${v.copy}”`] : []), ...(v.price ? [`Price: ${v.price}`] : []), ...(v.built ? [`${v.built}.`] : [])]),
    '', '## What must be true', '- Every version works from start to finish, on a phone first: no dead ends, no placeholder text.', ...(kit ? [`- ${kit.kit}`] : []),
    ...[...p.must, ...p.limits.filter(x => !x.kit)].map(x => `- ${x.text}${x.measure ? ` (${x.measure})` : ''}`),
    '', '## Who sees which version', `The same person always sees the same version. Give every person a fixed id, like their email address or account number, and use this:`,
    '```js', 'async function versionFor(id) {', `  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('${id}:' + id));`,
    `  return '${exp.variants.map(v => v.id).join('')}'[Math.floor(new DataView(hash).getUint32(0) / 2 ** 32 * ${n})];`, '}', '```',
    '', '## What to count, every day and for each version', ...(t.wait ? [`Count each person ${plural(t.wait.days, 'day')} after they started, not before: only then it’s clear what they did.`] : []), ...metrics.map(m => `- ${m}`), '- money that came in, and money paid back',
    ...(tasks.length ? ['', '## The work', ...tasks.map(x => `- ${x.title}${x.plan ? `: ${tidy(h, x.plan)}` : ''}`)] : []),
  ].filter(x => x != null).join('\n');
}

/** What whoever built a test's versions does once it has ended. */
export function afterBrief(h, id) {
  const t = testView(h, id), k = t.after;
  const stays = t.versions.find(v => v.id === k.version), gone = t.versions.filter(v => v !== stays);
  return [
    `# ${t.title}: the test has ended`, '', `This was an A/B test for ${planView(h).title}. ${k.won ? `Version ${k.version} won, so everyone gets it.` : `Everyone gets version ${k.version} again.`}`,
    '', `## Version ${stays.id}: ${stays.name}`, stays.description, ...(stays.copy ? [`Text customers read: “${stays.copy}”`] : []), ...(stays.price ? [`Price: ${stays.price}`] : []),
    '', '## What to do', `- Show version ${stays.id} to everyone, also to people who had ${gone.length > 1 ? 'another version' : `version ${gone[0].id}`}.`,
    `- Take out ${and(gone.map(v => `version ${v.id} (${v.name})`))}, and the code that chose a version for each person (versionFor).`,
    '- Check that it works from start to finish, on a phone first.',
  ].join('\n');
}

/* ---------- meetings ---------- */

/** What a meeting is about. */
export function workTitle(h, kind, subject) {
  if (kind === 'analysis') {
    const f = subject ? h.store.get('finding', subject) : null;
    if (!f) return 'What to test first';
    const test = f.experiment ? titleOf(h, 'experiment', f.experiment) : '';
    if (f.kind === 'result') return `What ${test || 'the test'} showed`;
    if (f.kind === 'guardrail') return `Why ${test || 'the test'} was stopped`;
    if (f.kind === 'growth') { const g = f.data && h.store.get('growth', f.data.growth); return `Why more people come ${g ? channelText(g.channel) : 'on their own'}`; }
    return 'A limit the business already breaks';
  }
  if (kind === 'experiment') return 'Which test to run next';
  if (kind === 'revision') return `What to change in ${titleOf(h, 'experiment', subject) || 'the test'}`;
  if (kind === 'task') return `How ${titleOf(h, 'task', subject) || 'a task'} turned out`;
  return kind === 'spend' ? 'What to spend money on' : kind === 'proposal' ? 'A change to the plan' : 'A forecast';
}

const LIVE = ['draft', 'vote', 'round1', 'talk', 'round2'];

function proposalOf(h, kind, d) {
  if (kind === 'analysis') return [d.title || d.question, d.conclusion];
  if (kind === 'experiment') return [d.title, d.variants.slice(1).map(v => `${v.name}: ${v.description || v.copy}`).join(' ')];
  if (kind === 'revision') return [and(d.variants.slice(1).map(v => v.name)), d.variants.slice(1).map(v => (v.copy ? `“${v.copy}”` : v.description)).join(' ')];
  return [d.title || d.purpose || d.description || 'A proposal', d.reason || d.note || ''];
}

/** One meeting: what the agents proposed, how they voted, what they think the chances are, what they said
    and what they decided. Never who. */
export function meetingView(h, id) {
  const v = h.meeting.view(OWNER, id);
  const kind = v.work ? v.work.kind : 'forecast';
  const title = v.work ? workTitle(h, kind, v.work.subject) : v.question;
  const names = {};
  const cards = (v.drafts || []).map(d => {
    const [name, text] = proposalOf(h, kind, d.draft);
    const twin = Object.values(names).filter(x => x === name || x.startsWith(`${name} (`)).length;
    names[d.id] = twin ? `${name} (${twin + 1})` : name;
    const labels = kind === 'analysis' ? Object.fromEntries(d.draft.explanations.map(e => [e.id, e.title])) : {};
    return { id: d.id, title: names[d.id], text: tidy(h, text, labels), votes: d.votes ?? null, same: d.draftedBy || 1 };
  });
  const agenda = new Map((v.agenda || []).map(a => [a.id, a]));
  const d = v.decision;
  const proposals = cards.map(c => ({ ...c, how: agenda.has(c.id) ? agenda.get(c.id).how : null, chosen: !!(d && d.goes && d.item === c.id) }));
  if (v.agenda) proposals.sort((a, b) => (b.votes || 0) - (a.votes || 0));
  const chances = (v.round1 || []).map(r => ({
    title: names[r.item] || title, before: r.spread, all: r.estimates.map(e => e.probability).sort((a, b) => a - b), after: v.answer && v.answer[r.item] ? v.answer[r.item].round2 : null,
    reasons: [...new Set(r.estimates.slice().sort((a, b) => a.probability - b.probability).map(e => `${num(e.probability)} in 100: ${stop(tidy(h, e.reason, names))}`))],
  }));
  const live = LIVE.includes(v.state);
  let decided = '';
  if (d && d.goes) {
    const pick = agenda.get(d.item), other = [...agenda.values()].find(a => a.id !== d.item);
    const now = i => num(v.answer[i].round2);
    decided = pick.how === 'only' ? 'It was the only proposal.'
      : pick.how === 'votes' ? `It got the most votes, and after talking the team gives it the better chance: ${now(d.item)} in 100${other ? `, against ${now(other.id)} for the other` : ''}.`
        : `It was drawn at random from the rest, and after talking the team gives it the better chance: ${now(d.item)} in 100${other ? `, against ${now(other.id)} for the one with the most votes` : ''}.`;
  } else if (d) decided = plain(h, d.why);
  else if (v.state === 'void') decided = v.replaced ? 'A newer version took its place.' : plain(h, v.note || 'It was cancelled.');
  return {
    id, kind, title, live, state: v.state,
    label: live ? 'Now' : v.state === 'void' ? (v.replaced ? 'Replaced' : 'No decision') : v.state === 'closed' ? 'Not going ahead' : 'Decided',
    tone: live ? 'live' : v.state === 'closed' || (v.state === 'void' && !v.replaced) ? 'bad' : v.state === 'void' ? '' : 'good',
    chosen: d && d.goes ? names[d.item] : '', decided, votes: proposals.reduce((n, x) => n + (x.votes || 0), 0),
    proposals, chances, chanceOf: kind === 'analysis' ? 'The chance that the first test of it finds a winner' : ['experiment', 'revision'].includes(kind) ? 'The chance that the new version wins' : 'The chance that it works out',
    said: (v.remarks || []).map(r => tidy(h, r.text, names)),
    outcome: v.outcome ? (v.outcome === 'yes' ? 'The forecast came true.' : 'The forecast didn’t come true.') : '',
    progress: v.progress, invited: v.invited,
  };
}

/* ---------- the team at work ---------- */

const STAGES = [['draft', 'Propose'], ['vote', 'Vote'], ['estimate', 'Estimate'], ['talk', 'Discuss'], ['reestimate', 'Decide']];
const DOING = {
  team: 'The agents join.',
  draft: 'Each agent writes its own proposal, without seeing the others’.',
  vote: 'The proposals are open, without names. Each agent votes.',
  estimate: 'Each agent estimates the chance that the top proposals work.',
  talk: 'They discuss where their estimates differ.',
  reestimate: 'They estimate again. The proposal with the better chance goes ahead.',
  launch: 'They check it against the rules for starting: honest text, clear prices, easy to cancel.',
};

/** A step the agents take: what it is about, what happens in it, and where the meeting is. */
export function stepView(h, step) {
  const round = step.round ? h.meeting.get(step.round) : null;
  const work = round ? round.work : step.call ? { kind: step.call.work, subject: step.call.subject } : null;
  const at = STAGES.findIndex(([k]) => k === step.kind);
  return {
    title: step.kind === 'team' ? 'Putting the team together' : step.kind === 'launch' ? `Getting ${titleOf(h, 'experiment', step.experiment)} ready to start` : work ? workTitle(h, work.kind, work.subject) : 'A forecast',
    doing: DOING[step.kind] || '', stages: at < 0 ? null : STAGES.map(([, label]) => label), at,
  };
}

/** How big the team is, and why. */
export function sizeText(h) {
  const s = h.seats();
  if (!s.budget) return `Your plan has no budget a day yet, so the team has its smallest size: ${plural(s.size, 'agent')}.`;
  const pays = Math.floor(s.budget.limit / s.perAgent + 1e-9);
  const budget = `Your budget of ${amount(s.budget.limit, s.currency)} a day pays for ${plural(pays, 'agent')}, one for every ${amount(s.perAgent, s.currency)}`;
  return `${budget}.${pays < s.min ? ` A team has at least ${s.min}.` : pays > s.max ? ` A team has at most ${s.max}.` : ''}`;
}

/** What the team may do without the owner, and how it earns more. */
export function freedomText(h) {
  const t = h.autonomy.team(), p = h.policy();
  const cur = p.currency;
  const now = t.level >= p.launchLevel
    ? `The team may start tests on its own${t.limits.dailySpend ? `, and spend up to ${amount(t.limits.dailySpend, cur)} a day` : ''}.`
    : 'The team is new: it starts nothing and spends nothing without your yes.';
  const next = p.levels.find(l => l.level === t.earned + 1);
  return next ? `${now} It earns more freedom when ${next.minResolved} of its forecasts have been checked against real results and are clearly better than guessing.` : now;
}

/* ---------- where people come from ---------- */

const CHANNELS = {
  organic_search: 'through search engines', seo: 'through search engines', organic: 'on their own', direct: 'straight to you', referral: 'through other websites', referrals: 'through other websites',
  organic_social: 'through social media posts', social: 'through social media posts', word_of_mouth: 'because someone told them', email: 'through email', newsletter: 'through your newsletter',
  community: 'through a community', press: 'through the press', app_store: 'through the app store', ads: 'through ads',
};
export const channelText = c => CHANNELS[c] || `through ${String(c).replace(/_/g, ' ')}`;

/** Organic growth that is going on: what grows, and what happens with it. */
export function growthViews(h) {
  const cur = h.policy().currency;
  return h.growth.list({ open: true }).map(g => {
    const m = Object.values(g.metrics)[0];
    return {
      id: g.id, title: `More people come ${channelText(g.channel)}`,
      text: m ? `About ${num(Math.round(m.recent))} ${nameOf(h, m.counts || 'new_people')} a week, up from about ${num(Math.round(m.usual))}.` : '',
      next: g.status === 'flagged' ? 'Nobody paid for that. The team finds out why before any money goes to it.'
        : g.status === 'funded' && g.fund ? `${amount(g.fund.perDay, cur)} a day of your budget is set aside to build on it.`
          : 'The team has looked into it. Money goes to it once it clearly brings in extra profit, two weeks running.',
    };
  });
}

/* ---------- what waits for the owner ---------- */

/** The tasks of a test that aren't done yet. */
export const openTasks = (h, id) => h.tasks.list({ status: 'open' }).filter(t => t.experiment === id);

/** A to-do as the owner reads it: { title, text, points }. */
export function todoView(h, x) {
  const exp = ['data', 'blocked', 'running', 'paused', 'after'].includes(x.kind) ? h.experiments.get(x.id) : x.experiment ? h.store.get('experiment', x.experiment) : null;
  const points = (x.reasons || []).map(r => plain(h, r));
  switch (x.kind) {
    case 'stuck': {
      const [kind, ...rest] = x.id.split(':');
      return { title: 'The team couldn’t agree', text: `They met ${x.tries} times about “${low(workTitle(h, kind, rest.join(':')))}” and didn’t go ahead.`, points };
    }
    case 'after': return {
      title: `Show everyone version ${x.version}${x.won ? '' : ' again'}`,
      text: `“${exp.title}” ${x.won ? 'is finished' : 'is over'}. ${resultText(h, exp)} ${x.won ? `From now on everyone gets “${x.name}”` : `Everyone gets “${x.name}” again`}, and the test can be taken out.`, points: [],
    };
    case 'stopped': return { title: 'Everything is paused', text: 'No test runs, and the team does nothing until you start again.', points: [] };
    case 'paused': return { title: `“${exp.title}” is paused`, text: 'It counts nobody until you let it go on.', points: [] };
    case 'data': {
      const need = [...x.metrics.map(m => nameOf(h, m)), ...(x.payments ? ['the money that comes in'] : [])];
      return { title: 'How will the numbers come in?', text: `“${exp.title}” can’t start before that is settled, because only real numbers count. For each version it needs ${and(need)}.`, points: [] };
    }
    case 'blocked': return { title: `“${exp.title}” can’t start like this`, text: '', points };
    case 'approval': return exp
      ? { title: `Start “${exp.title}”?`, text: 'From then on real people see the versions, and the days count.', points }
      : { title: plain(h, x.text), text: '', points };
    case 'running': return { title: `“${exp.title}” is running`, text: '', points: [] };
    case 'tested': return { title: 'Every idea has been tested', text: 'The team can look for new ones, with what the tests have shown so far.', points: [] };
    default: return { title: x.text, text: tidy(h, x.plan), points: [] };
  }
}

/** Where the business is, in a line: for its header, and for the list of businesses, where it has to stay
    true for days (lasting). */
export function whereText(h, { lasting = false } = {}) {
  if (!appState(h).agreedAt) return h.pve.root() ? 'Changing the plan' : 'Making the plan';
  if (h.stopped()) return 'Everything is paused';
  if (nextStep(h).kind !== 'wait') return 'The team can go on';
  const x = todo(h).find(t => t.kind !== 'task');
  if (!x) return 'Nothing waits for you';
  if (x.kind !== 'running') return `Waits for you: ${low(todoView(h, x).title)}`;
  const t = testView(h, x.id);
  return `“${t.title}” is running${lasting ? '' : `, day ${t.day.n} of about ${t.day.of}`}`;
}

/* What the owner does at the station where a test gets its yes. */
const YES = { data: 'Choose how the numbers come in', approval: 'Get it ready and start it', blocked: 'Fix what stands in the way' };

/** The five stations every test passes, and where this business is: what is behind it, what happens now and
    whose turn it is, and what comes next. step: what the agents do at this moment, if they are at work.
    asks: a running test waits for numbers from the owner. Each station leads to its place in the app. */
export function flowView(h, { step = null, asks = false } = {}) {
  const next = nextStep(h);
  const does = step || (next.kind !== 'wait' ? next : null);
  const waiting = todo(h), first = waiting.find(x => x.kind !== 'task') || waiting[0] || {};
  let at = 1, exp = null;
  if (does) {
    const work = does.round ? h.meeting.get(does.round).work : does.call ? { kind: does.call.work, subject: does.call.subject } : null;
    exp = does.kind === 'launch' ? h.experiments.get(does.experiment) : work && work.kind === 'revision' ? h.experiments.get(work.subject) : null;
    at = does.kind === 'launch' ? 2 : 1;
  } else if (first.kind === 'after') {
    exp = h.experiments.get(first.id);
    at = 4;
  } else {
    exp = h.store.all('experiment').filter(e => ACTIVE.includes(e.status)).pop() || null;
    at = !exp || first.kind === 'stuck' ? 1 : ['running', 'paused'].includes(exp.status) ? 3 : 2;
  }
  const t = exp && testView(h, exp.id);
  const [turn, tone] = h.stopped() || (at === 3 && exp.status === 'paused') ? ['Paused', '']
    : step ? ['Team at work', 'team'] : does ? ['Ready to go on', 'you']
      : first.kind && (first.kind !== 'running' || asks) ? ['Your turn', 'you'] : at === 3 ? ['Running', 'live'] : ['Done for now', ''];
  const choosing = does ? stepView(h, does).title : first.kind === 'stuck' ? workTitle(h, ...first.id.split(/:(.*)/s)) : first.kind === 'tested' ? 'Look for new ideas' : 'What to test next';
  const stations = [
    { id: 'plan', by: 'you', done: ['Agreed', 'The plan'], to: ['plan'] },
    { id: 'meet', by: 'team', done: ['The team chose', exp && exp.title], now: exp ? exp.title : choosing, to: exp ? ['tests', exp.id] : ['team'] },
    { id: 'yes', by: 'you', done: ['You said yes', exp && exp.startedAt ? `Started ${dayText(localDay(exp.startedAt), localDay(h.now()))}` : ''], now: does ? 'A last check before the start' : YES[first.kind] || 'Start it', next: ['You', 'Say yes to start it'], to: ['tests', exp && exp.id] },
    { id: 'people', by: 'live', done: ['Real people', 'Tried the versions'], now: t && t.day ? `Day ${t.day.n} of about ${t.day.of}` : '', next: ['Real people', 'Try the versions'], to: ['numbers'] },
    { id: 'win', by: 'good', now: at === 4 ? `Version ${first.version} for everyone` : '', next: ['The numbers', 'Decide which one wins'], to: ['tests', exp && exp.id] },
  ];
  return stations.map((s, i) => {
    const state = i < at ? 'done' : i === at ? 'now' : 'next';
    const [tag, title] = state === 'now' ? [turn, s.now] : s[state];
    return { id: s.id, by: s.by, state, tag, tone: state === 'now' ? tone : '', title, to: state === 'done' ? s.to.filter(Boolean) : null };
  });
}

/** Whose turn it is, for the list of businesses: you, live (a test runs), paused or ''. Like everything in
    that list it has to stay true while the business is closed, so it leaves out what one day changes. */
export function turnOf(h) {
  if (!appState(h).agreedAt) return 'you';
  const now = flowView(h).find(s => s.state === 'now');
  return now.tag === 'Paused' ? 'paused' : now.tone;
}

/* ---------- what the team thinks is going on ---------- */

/** The latest analysis: its question, its conclusion so far, what became of each explanation, and where a
    few could decide for the rest: '' when the team found no such few, or never looked (an older analysis). */
export function thinkingView(h) {
  const a = h.store.all('analysis').pop();
  if (!a) return null;
  const exps = h.store.all('experiment').filter(e => e.analysis === a.id);
  const labels = Object.fromEntries(a.explanations.map(e => [e.id, e.title]));
  const few = a.lenses?.minority?.finding || '';
  return {
    question: tidy(h, a.question, labels), conclusion: tidy(h, a.conclusion, labels), overturn: tidy(h, a.overturn, labels),
    few: /^not relevant\b/i.test(few) ? '' : tidy(h, few, labels),
    ideas: a.explanations.map(e => {
      const tests = exps.filter(x => x.explanation === e.id && x.status !== 'underpowered');
      const last = tests[tests.length - 1];
      const t = last && testView(h, last.id);
      return { title: e.title, claim: tidy(h, e.claim, labels), state: t ? t.label : 'Not tested yet', tone: t ? t.tone : '', test: last ? last.id : null };
    }),
  };
}

/* ---------- what happened ---------- */

const expName = (h, id) => titleOf(h, 'experiment', id) || 'a test';

/* Events that tell the owner something, in words. The rest stay in the full log. */
const EVENTS = {
  'pve.created': () => ({ text: 'You agreed on the plan' }),
  'pve.changed': () => ({ text: 'You agreed on a new version of the plan' }),
  'agent.seated': (h, e) => ({ text: `${cap(e.subject)} ${e.data.status === 'active' ? 'is back on the team' : 'waits for a place on the team'}` }),
  'meeting.decided': (h, e) => {
    const m = meetingView(h, e.subject);
    const to = ['team', e.subject];
    if (!m.chosen) return { text: `The team met about “${low(m.title)}” and didn’t go ahead`, detail: m.decided, tone: 'bad', to };
    const pick = m.proposals.find(p => p.chosen);
    if (m.kind === 'experiment') return { text: `The team chose a test: “${m.chosen}”`, detail: m.decided, to };
    if (m.kind === 'analysis') return { text: `${m.title}: the team decided`, detail: pick.text, to };
    return { text: `${m.title}: the team decided`, detail: m.decided, to };
  },
  'meeting.voided': (h, e) => {
    const m = meetingView(h, e.subject);
    return e.data.replaced || m.chosen ? null : { text: `A meeting ended without a decision: ${low(m.title)}`, detail: m.decided, tone: 'bad', to: ['team', e.subject] };
  },
  'approval.requested': (h, e) => (e.data.type === 'launch' ? { text: `The team asked you to start ${expName(h, e.data.subject)}` } : null),
  'approval.approved': (h, e) => (e.data.type === 'launch' ? { text: `You started ${expName(h, e.data.subject)}`, to: ['tests', e.data.subject] } : null),
  'approval.rejected': (h, e) => (e.data.type === 'launch' ? { text: `You sent ${expName(h, e.data.subject)} back to the team`, detail: e.data.note ? `“${e.data.note}”` : '' } : null),
  'experiment.blocked': (h, e) => ({ text: `${expName(h, e.subject)} was held back by the rules for starting`, detail: e.data.blocks.map(b => plain(h, b)).join(' '), tone: 'bad', to: ['tests', e.subject] }),
  'experiment.launched': (h, e) => ({ text: e.actor === OWNER ? `${expName(h, e.subject)} goes on` : `The team started ${expName(h, e.subject)}`, to: ['tests', e.subject] }),
  'experiment.paused': (h, e) => ({ text: `${expName(h, e.subject)} was paused` }),
  'experiment.stopped': (h, e) => ({ text: e.actor === OWNER ? `You ended ${expName(h, e.subject)}` : `${expName(h, e.subject)} was stopped for safety`, detail: e.actor === OWNER ? '' : plain(h, e.data.reason), tone: e.actor === OWNER ? '' : 'bad', to: ['tests', e.subject] }),
  'experiment.concluded': (h, e) => ({ text: `${expName(h, e.subject)} is finished`, detail: resultText(h, h.experiments.get(e.subject)), tone: 'good', to: ['tests', e.subject] }),
  'experiment.undecided': (h, e) => ({ text: `${expName(h, e.subject)} ended without an answer`, detail: plain(h, e.data.reason), to: ['tests', e.subject] }),
  'experiment.adopted': (h, e) => ({ text: `Everyone gets version ${e.data.version} of ${expName(h, e.subject)} now`, to: ['tests', e.subject] }),
  'task.completed': (h, e) => ({ text: `You finished ${titleOf(h, 'task', e.subject)}` }),
  'task.reopened': (h, e) => ({ text: `${titleOf(h, 'task', e.subject)} is open again` }),
  'source.added': (h, e) => ({ text: e.subject.startsWith('typed-') ? 'You chose to type the numbers in' : `You connected numbers from ${e.subject}`, to: ['numbers'] }),
  'data.imported': (h, e) => {
    const day = /\d{4}-\d{2}-\d{2}/.exec(e.data.note || '');
    return { text: e.subject.startsWith('typed-') && day ? `You filled in the numbers for ${dayText(day[0])}` : `You brought in ${plural(e.data.added, 'row')} from ${e.subject}`, to: ['numbers'] };
  },
  'growth.flagged': (h, e) => ({ text: `More people come ${channelText(e.data.channel)}, and nobody paid for it`, tone: 'good' }),
  'growth.funded': (h, e) => ({ text: `Money goes to people who come ${channelText(h.growth.get(e.subject).channel)}`, tone: 'good' }),
  'growth.faded': (h, e) => ({ text: `The extra people who came ${channelText(h.growth.get(e.subject).channel)} are gone again` }),
  'harness.stopped': () => ({ text: 'You paused everything' }),
  'harness.resumed': () => ({ text: 'You let everything go on' }),
};
/* One act of the owner can log two events: the second says nothing new. [this, when this came with it] */
const TOGETHER = { 'experiment.launched': 'approval.approved', 'approval.rejected': 'experiment.stopped', 'experiment.paused': 'harness.stopped' };

/** What happened, newest first: [{ at, text, detail, tone, to: [tab, id] }]. */
export function story(h, { limit = 60 } = {}) {
  const events = h.store.events({ limit: -1 });
  const at = new Set(events.map(e => `${e.type} ${e.at}`));
  const out = [];
  let joined = [];
  for (const e of events) {
    if (e.type === 'agent.added') { joined.unshift(e.subject); joined.at = e.at; continue; }
    if (joined.length) { out.push({ at: joined.at, text: `${joined.length === 1 ? 'An agent' : `${cap(plural(joined.length, 'agent'))}`} joined the team: ${and(joined.map(cap))}`, to: ['team'] }); joined = []; }
    if (out.length >= limit) break;
    if (TOGETHER[e.type] && at.has(`${TOGETHER[e.type]} ${e.at}`)) continue;
    const said = EVENTS[e.type] && EVENTS[e.type](h, e);
    if (!said) continue;
    const last = out[out.length - 1];
    if (last && last.text === said.text && !said.detail) continue; /* two sources, one act */
    out.push({ at: e.at, ...said });
  }
  return out.slice(0, limit);
}
