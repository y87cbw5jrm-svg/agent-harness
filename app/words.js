/* What the owner reads. The harness speaks in metrics, ids and percentages, so that nothing is vague; the
   owner is a person with an idea, probably on a phone. This turns what the harness holds into everyday
   sentences: the plan's limits and goals, the steps and what the team made in them, tests and their
   results, meetings, what waits for the owner, what happened, and why something was refused. It only reads: nothing here changes the business. */
import { OWNER, SYSTEM } from '../src/harness.js';
import { money, plural, and, timeText } from '../src/util.js';
import { parseMetric, thinSpots, asks, wishesOf } from '../src/pve.js';
import { parseKit } from '../src/ui.js';
import { speaker, common, cap, localDay, noon, addDays } from '../src/plain.js';
import { ENDED } from '../src/experiments.js';
import { beliefLines, byHand, knownText } from '../src/edge.js';
import { LEVERAGE, WAYS, PARTS, sourceOf, costText, judge, laterText, low as lowered, ruleText, backText, eachText, savesOf, savesTitle, unknownText, worthText } from '../src/leverage.js';
import { PIT_STOP } from '../src/pitstop.js';
import { MODEL, STARTS, modelText, standing } from '../src/model.js';
import { APART, apartText, subjectName } from '../src/apart.js';
import { SOON, cash, hoursText, reasonsOf, stakesRows } from '../src/stakes.js';
import { BEACH, STRETCHES, countsText, isWon, payText, saysOf, sizeText as peopleText, stretchOf } from '../src/beachhead.js';
import { ACTIVE, appState, checkDraft, looseDoc, nextStep, todo, turns, keeps } from './agents.js';
import { called, placeOf, recordOf, roomFor } from './outside.js';

export { cap, localDay, addDays };

const low = s => (/^(?:[A-Z][a-z]|A )/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);
const stop = s => { const t = String(s || '').trim(); return !t || /[.!?…]["”’)]?$/.test(t) ? t : `${t}.`; };
const num = n => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
/** A title between quotes, unless it has them already. */
const quoted = s => (/^“[^“”]*”$/.test(s) ? s : `“${s}”`);
/** The start of a longer text, cut between two words. */
export const start = (s, max) => (s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, '')}…`);

/** An amount the way people write it: €150, or €12.50. */
export const amount = (x, currency) => money(x, currency, Math.round(x * 100) % 100 === 0 ? 0 : 2);

/** The plan's currency: the draft's until the owner agrees. */
export function currencyOf(h) {
  const app = appState(h);
  const c = !app.agreedAt && app.draft && String(app.draft.currency || '').trim().toUpperCase();
  return /^[A-Z]{3}$/.test(c || '') ? c : h.policy().currency;
}

/* ---------- days ---------- */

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

/** The words for numbers: the ones agreed in the interview come first. */
const say = h => speaker({ currency: currencyOf(h), names: appState(h).words || {} });

/** What a metric counts, as the owner would say it. */
export const nameOf = (h, metric) => say(h).name(metric);

/** A limit or a goal in words. Takes the harness's metric, or the way a draft writes it. */
export const metricText = (h, metric, section) => say(h).metric(metric, section);

/* ---------- the plan ---------- */

/** What pages are built from, in a sentence. */
export function kitText(ui) {
  let kit = null;
  try { kit = parseKit(ui); } catch { return typeof ui === 'string' ? stop(ui) : ''; }
  if (!kit) return '';
  return `Pages are built with ${and(kit.libraries)}${kit.effects.length ? `. Animated effects come from ${and(kit.effects)}, at most ${kit.maxEffects} on a page` : ''}.`;
}

/* What customers want: how much it matters to them, and how anyone knows. */
const MATTERS = { high: 'Matters most', normal: '', low: 'Nice to have' };
const KNOWN_BY = { heard: ['They said so', 'good'], seen: ['The numbers show it', 'good'], guess: ['Still a guess', ''] };
export const bare = s => s.replace(/[.]$/, '');

/** Who asks for something in the plan: customers, with what they want, the owner or the law. */
function askedBy(from, wishes) {
  const wants = from.map(id => wishes.find(w => w.id === id)).filter(Boolean).map(w => quoted(bare(w.text)));
  const others = [from.includes('owner') ? 'you' : '', from.includes('law') ? 'the law' : ''].filter(Boolean);
  return [
    wants.length ? `Customers ask for it: ${and(wants)}.` : '',
    others.length ? `${cap(and(others))} ${others.join() === 'the law' ? 'asks' : 'ask'} for it${wants.length ? ' too' : ''}.` : '',
  ].filter(Boolean).join(' ');
}

/** The plan as it stands, agreed or still a draft: the programme of requirements in everyday words. */
export function planView(h) {
  const app = appState(h);
  const root = h.pve.root();
  const raw = app.agreedAt ? root : app.draft;
  if (!raw) return null;
  const d = looseDoc(raw);
  const item = section => x => ({ ref: `business:${x.id}`, text: x.text, check: x.check, measure: metricText(h, x.metric, section), kit: x.ui ? kitText(x.ui) : '', asked: askedBy(x.from, d.wishes) });
  return {
    title: d.title, version: app.agreedAt ? root.version : null, agreedAt: app.agreedAt, problem: d.problem, belief: beliefView(h, d.belief),
    wishes: d.wishes.map(w => ({ id: w.id, text: w.text, who: w.who, matters: MATTERS[w.importance], known: w.known, label: KNOWN_BY[w.known][0], tone: KNOWN_BY[w.known][1], source: w.source })),
    offer: [['What you offer', d.deliver.deliverable], ['Who it is for', d.deliver.audience], ['What it does for them', d.deliver.outcome]].filter(x => x[1]),
    must: d.requirements.map(item('requirements')), limits: d.constraints.map(item('constraints')), better: d.preferences.map(item('preferences')),
    decided: d.direction, check: d.howToCheck, not: d.boundaries, risks: d.risks,
  };
}

/** What a plan has to say before the owner can agree on it: [{ label, done }]. */
export function settled(h) {
  const p = planView(h);
  const has = label => !!p && p.offer.some(([k]) => k === label);
  return [
    { label: 'The problem it solves', done: !!p && !!p.problem },
    { label: 'Who it is for', done: has('Who it is for') },
    { label: 'What they want', done: !!p && p.wishes.length > 0 },
    { label: 'What you offer', done: has('What you offer') },
    { label: 'What must always be true', done: !!p && p.must.some(x => x.check || x.measure) },
    { label: 'What it may cost', done: !!p && p.limits.some(x => x.measure) },
    { label: 'What should get better', done: !!p && p.better.some(x => x.measure) },
  ];
}

/** What the plan still rests on or misses, in a few lines: good to know, and no reason to wait.
    [{ kind, text }] */
export function thinView(h) {
  const app = appState(h);
  const doc = app.agreedAt ? h.pve.root() : checkDraft(app.draft).doc;
  if (!doc) return [];
  const all = wishesOf(doc).length;
  const ask = app.agreedAt ? 'Ask a few of them, and fill in here what they said.' : 'That is a fine start: ask a few of them, and fill in under Plan what they said.';
  const SAYS = {
    problem: () => 'It doesn’t say yet which problem it solves.',
    wishes: () => 'It doesn’t say yet what your customers want.',
    guess: ids => `${ids.length < all ? `${ids.length} of the ${all} things customers want ${ids.length > 1 ? 'are' : 'is'}` : all > 1 ? 'What customers want is' : 'That customers want this is'} still a guess. ${ask}`,
    unanswered: ids => `Nothing in it answers this yet: ${and(ids.map(id => quoted(bare(doc.wishes.find(w => w.id === id).text))))}.`,
  };
  return thinSpots(doc).filter(x => SAYS[x.kind]).map(x => ({ kind: x.kind, text: SAYS[x.kind](x.ids) }));
}

/* How something in the plan stands, by the numbers of the last four weeks or by the last check. The first
   number is its place in a list: what is wrong comes first. */
const STANDS = {
  broken: [0, 'It doesn’t hold', 'bad'], worse: [0, 'Getting worse', 'bad'], close: [1, 'Too few people to tell', ''],
  holds: [2, 'It holds', 'good'], better: [2, 'Getting better', 'good'], same: [3, 'No clear change', ''], first: [3, 'Measured', ''], guarded: [4, 'Kept for you', 'good'], unknown: [5, 'Nobody knows yet', ''],
};

/** How one item of the plan stands: { ref, text, rank, label, tone, now, byHand }. r: what the harness found for
    it, now or at a pit stop. byHand: only a person can tell. */
export function standView(h, r) {
  const cur = currencyOf(h), today = localDay(h.now());
  const [rank, label, tone] = STANDS[r.state];
  const m = r.metric ? parseMetric(r.metric, r.section) : null;
  const what = m ? nameOf(h, m.name) : '', per = r.n == null ? '' : nameOf(h, m.per || 'exposures');
  const rate = v => num(Math.round(v * 1000) / 10);
  const worth = v => (r.money ? amount(v, cur) : num(v));
  const now = r.check ? `Checked ${dayText(localDay(r.check.at), today)}: ${stop(r.check.evidence)}`
    : r.by === 'lose' ? `${amount(r.value, cur)} is gone so far.`
    : r.state === 'guarded' ? (r.by === 'budget' ? `${r.lost ? `${amount(r.lost, cur)} is gone so far. ` : ''}The team can’t go over it.` : 'The team can’t start anything built differently.')
      : r.state === 'unknown' ? {
        unmeasured: `Nobody counts ${nameOf(h, r.missing)} yet.`, empty: `No ${nameOf(h, r.missing)} counted yet.`, old: `The last numbers are from ${dayText(r.last, today)}.`,
        by_hand: 'Your numbers can’t show this: someone has to look.', unchecked: 'Nobody has checked it yet.', no_number: 'Nothing counts this, so nobody can tell.',
      }[r.why]
        : r.n != null ? `${rate(r.value)} ${what} for every 100 ${per}${r.was != null ? `, against ${rate(r.was)} in the four weeks before` : ''}.${r.few ? ` That is only ${num(r.n)} ${per} so far.` : ''}`
          : r.day ? `${worth(r.value)} on the most expensive day, ${dayText(r.day, today)}.` : `${worth(r.value)}${r.money ? '' : ` ${what}`} in four weeks${r.was != null ? `, against ${worth(r.was)} in the four before` : ''}.`;
  return { ref: r.ref, text: r.text, rank, label, tone, now, known: r.state !== 'unknown', byHand: !!r.check || ['unchecked', 'by_hand'].includes(r.why) };
}

/** Everything in the plan with how it stands now, by its reference. */
export const standsNow = h => new Map(h.pitstop.numbers().map(r => [r.ref, standView(h, r)]));

/** What is settled by now, down to the last word: what won with real people, and what customers read. The
    building blocks of the pages are in the plan itself. */
export const detailsView = h => h.pitstop.details().filter(d => d.kind !== 'kit').map(d => (d.kind === 'won'
  ? { title: `${quoted(d.title)} won with real people`, text: d.text, to: ['tests', d.id] }
  : { title: `${cap(thing(h, h.made.get(d.id).step))}: ${quoted(d.title)}`, text: '', to: ['team', d.id] }));

/** The plan as text, to copy. */
export function planCopy(h) {
  const p = planView(h);
  if (!p) return '';
  const lines = (title, list) => (list.length ? [``, `## ${title}`, ...list.map(x => `- ${x.text}${x.measure ? ` (${x.measure})` : ''}${x.kit ? ` ${x.kit}` : ''}${x.asked ? `\n  ${x.asked}` : ''}${x.check ? `\n  How to check: ${x.check}` : ''}`)] : []);
  const settledNow = p.agreedAt ? detailsView(h) : [];
  return [
    `# ${p.title}`, ...p.offer.map(([k, v]) => `${k}: ${v}`),
    ...(p.problem ? ['', '## The problem it solves', p.problem] : []),
    ...(p.belief ? ['', '## What others don’t see', ...beliefLines(p.belief, { you: true, found: true }).map(([k, text]) => `- ${k}: ${text}`), `- So far: ${lowered(knownText(p.belief, { you: true }))}`] : []),
    ...(p.wishes.length ? ['', '## What customers want', ...p.wishes.map(w => `- ${w.text}${w.who ? ` (${w.who})` : ''}\n  ${[w.matters, `${w.label}${w.source ? `: ${w.source}` : ''}`].filter(Boolean).map(stop).join(' ')}`)] : []),
    ...lines('Must always be true', p.must), ...lines('Fixed limits', p.limits), ...lines('What the team improves', p.better),
    ...(p.decided.length ? ['', '## What you decided', ...p.decided.map(x => `- ${x.label} ${x.value}`)] : []),
    ...(p.not.length ? ['', '## What isn’t part of it', ...p.not.map(x => `- ${x}`)] : []),
    ...(p.risks.length ? ['', '## What can go wrong', ...p.risks.map(x => `- ${x.risk}${x.measure ? `\n  ${x.measure}` : ''}`)] : []),
    ...(settledNow.length ? ['', '## Settled by now', ...settledNow.map(x => `- ${x.title}${x.text ? `: ${x.text}` : ''}`)] : []),
    ...(p.check ? ['', '## How to check the work', p.check] : []),
  ].join('\n');
}

/* ---------- the pit stop ---------- */

/* What the team can advise at a pit stop, and what became of it. */
const ADVICE = { go_on: 'go on with the plan', change: 'change the plan', stop: 'stop' };
const DECIDED = { go_on: ['You went on', 'good'], change: ['You changed the plan', 'good'], stop: ['You stopped', ''] };
const PLACE = { wishes: 'what customers want', requirements: 'what must always be true', constraints: 'the fixed limits', preferences: 'what the team improves' };
const FIELD = { title: 'the name of the plan', request: 'what you asked for', problem: 'the problem it solves', belief: 'what others don’t see', deliver: 'what you offer', direction: 'what you decided', howToCheck: 'how to check the work' };

/** One change to the plan as the owner reads it: { title, was, now }, each a list of lines. doc: the plan it
    was written for. */
export function changeView(h, { op, section, id, item = {}, field, value }, doc) {
  const old = id ? (doc[section] || []).find(x => x.id === id) || {} : {};
  const LINES = {
    text: x => x.text, metric: x => metricText(h, x.metric, section), ui: x => (x.ui ? kitText(x.ui) : ''), check: x => (x.check ? `How to check: ${x.check}` : ''), who: x => (x.who ? `Who wants it: ${x.who}` : ''),
    importance: x => MATTERS[x.importance], known: x => (x.known ? `${KNOWN_BY[x.known][0]}${x.source ? `: ${x.source}` : ''}` : ''),
  };
  const said = (x, keys = Object.keys(LINES)) => keys.map(k => LINES[k](x)).filter(Boolean);
  if (op === 'add') return { title: `Add to ${PLACE[section]}`, was: [], now: said(item) };
  if (op === 'remove') return { title: `Take out of ${PLACE[section]}`, was: [old.text].filter(Boolean), now: [] };
  if (op === 'set') {
    const text = v => (field === 'belief' ? beliefLines(v, { you: true }).map(([k, x]) => `${k}: ${x}`) : typeof v === 'string' ? [v] : Array.isArray(v) ? v.map(x => `${x.label} ${x.value}`) : Object.values(v || {}));
    return { title: `Change ${FIELD[field]}`, was: text(doc[field]).filter(Boolean), now: text(value).filter(Boolean) };
  }
  const keys = Object.keys(LINES).filter(k => k in item);
  return { title: `Change ${quoted(bare(old.text || 'this'))}`, was: said(old, keys), now: said({ ...old, ...item }, keys) };
}

/** What the change the team builds on is worth to people, in one sentence. idea: { saves }, or nothing. */
function gainText(idea, currency) {
  const s = idea && idea.saves;
  return !idea ? '' : !s || s.known === 'guess' ? 'What the change is worth to people is still a guess.' : s.worth === 0 ? 'People have no other use for what the change gives them back.'
    : s.worth ? `The change is worth ${worthText(s, currency)} to the people who need it.` : '';
}

/** What others don't see, and how that stands, in one sentence. x: a belief with what is known about it. */
function edgeShort(x) {
  if (!x) return '';
  const it = quoted(bare(x.instead));
  if (x.corner) return { edge: `You have an edge: ${it}.${x.again ? ' Ask around again whether others see it by now.' : ''}`, shared: `Most people see it too that ${it}, so it is no edge.` }[x.corner] || `It turned out not to be so that ${it}.`;
  return x.so ? `What people did shows that ${it} is so. Nobody knows yet whether others see it too.` : `Nobody knows yet whether you are right that ${it}.`;
}

/* What a pit stop says about the small group that comes first: how many of them pay, and what comes first there. */
const firstText = b => (!b ? '' : b.stage === 'only' ? `${cap(saysOf(b, { you: true })[0])}.` : b.stage === 'won' ? `You captured ${quoted(b.name)}.` : `In ${quoted(b.name)}, ${lowered(payText(b))}.${['on', 'first', 'costs'].includes(b.stage) ? '' : ` ${cap(saysOf(b, { you: true })[0])}.`}`);

/** A pit stop as the owner reads it: how the business, the plan and the team are doing, in a line each and item
    by item, what the team advises, with the changes that go with it, and what was decided. */
export function stopView(h, m) {
  const { facts: f, review } = m;
  const cur = f.money.currency, all = f.numbers.length;
  const count = (...states) => f.numbers.filter(r => states.includes(r.state)).length;
  const wrong = count('broken', 'worse'), unknown = count('unknown'), wishes = f.wishes.heard.length + f.wishes.seen.length + f.wishes.guess.length, guesses = f.wishes.guess.length;
  const rests = f.model ? standing(f.model).filter(x => x.known === 'guess').length : 0, fits = m.status === 'waiting' ? h.pitstop.fits(review) : null;
  const doc = h.pve.at('business', f.version) || h.pve.root();
  return {
    advice: review.advice, advises: ADVICE[review.advice], at: f.at,
    business: {
      big: f.money.measured ? `${amount(f.money.profit, cur)} profit` : 'Profit unknown',
      small: `${f.money.measured ? `In four weeks${f.money.was != null ? `, against ${amount(f.money.was, cur)} in the four before` : ''}.` : 'Nobody brings in the money yet.'} ${!f.tests.last ? 'No test has ended yet.' : f.tests.last.winner ? `${quoted(f.tests.last.winner)} won the last test.` : 'Nothing won the last test.'}${f.beach ? ` ${firstText(f.beach)}` : ''}`,
    },
    plan: {
      tone: wrong ? 'bad' : '',
      big: wrong ? `${wrong} of ${all} ${wrong > 1 ? 'don’t' : 'doesn’t'} hold` : unknown === all ? 'Nothing measured yet' : 'What is known holds',
      small: [
        unknown && unknown < all ? `${unknown} of the ${all} things in it ${unknown > 1 ? 'aren’t' : 'isn’t'} known yet.` : '',
        !guesses ? '' : guesses < wishes ? `${guesses} of the ${wishes} things customers want ${guesses > 1 ? 'are' : 'is'} still a guess.` : 'What customers want is still a guess.',
        edgeShort(f.edge), gainText(f.idea, cur), rests ? `The business model still rests on ${plural(rests, 'guess', 'guesses')}.` : '',
      ].filter(Boolean).join(' '),
    },
    team: {
      big: f.team.called ? `${f.team.right} of ${plural(f.team.called, 'forecast')} right` : 'No forecast checked yet',
      small: !f.team.asked ? '' : f.team.agreed === f.team.asked ? 'You said yes to everything they asked for.' : f.team.agreed ? `You said yes to ${f.team.agreed} of the ${f.team.asked} things they asked for.` : 'You said no to what they asked for.',
    },
    stands: f.numbers.map(r => standView(h, r)).sort((a, b) => a.rank - b.rank),
    changes: review.changes.map((c, i) => ({ ...changeView(h, c.change, doc), why: tidy(h, c.why), fits: fits ? fits[i] : null, taken: m.decision ? (m.decision.changes || []).includes(i) : null })),
    own: !!(m.decision && m.decision.own), note: (m.decision && m.decision.note) || '',
  };
}

/** Whether the plan asks for something else since a version of it. Knowing more about what customers want
    doesn't change it. */
function planChanged(h, version) {
  const root = h.pve.root();
  if (!root || version === root.version) return false;
  const then = h.pve.at(root.id, version);
  return !then || asks(then) !== asks(root);
}

/* ---------- the steps, and what the team makes in them ---------- */

/* What each step makes: as the subject of a meeting, and as a thing. A step of the owner's own has only
   its name. */
const MAKES = {
  [LEVERAGE]: ['What to try first, at no cost', 'the idea'],
  customers: ['Who your customers are', 'the picture of your customers'], [APART]: ['What to learn from a business', 'what was taken apart'], [MODEL]: ['Which business model to work from', 'the business model'], [BEACH]: ['Which small group to capture now', 'the lowest hanging fruit'], offer: ['What the offer says', 'the offer'],
  funnel: ['How people find you and buy', 'the marketing and sales funnel'], pages: ['What the page says', 'the page'],
  content: ['What to post this week', 'the content plan'], ads: ['Where and how to advertise', 'the advertising plan'],
  service: ['How to help customers', 'the customer service guide'], lookback: ['What the last test taught', 'the look back'],
  [PIT_STOP]: ['How to go on', 'the pit stop'],
};
/** A step's name, also when it was thrown away. */
const stepName = (h, id) => (h.workflow.known(id) || h.store.get('step', id) || { name: 'a step' }).name;
const makes = (h, id) => MAKES[id] || [quoted(stepName(h, id)), quoted(stepName(h, id))];
/** What a step makes, as a thing: the offer, or “Recipe of the week”. */
export const thing = (h, id) => makes(h, id)[1];

/** How often a step is done and whether it waits for the owner. tests: whether the steps have a test. room: what the owner
    can still miss, when the plan says that: what can be lost then says who decides on what customers see. */
export function habit(s, tests = true, room = null) {
  if (s.type && s.type !== 'make') return '';
  if (s.needsTest && !tests) return 'It needs a test that has ended, and your steps have no test.';
  const often = s.beach ? 'Again once a group is captured' : { once: 'Once', week: 'Every week', round: tests ? 'Again after every test' : 'Once, because there is no test to come after' }[s.repeat];
  if (room && (s.seen || s.sheet)) return `${often}. With little to lose real people decide, and with much you do.`;
  return `${often}${s.review ? (s.ask ? ', and you decide' : ', and you decide unless the team advises to go on') : s.ask ? ', and it waits for your yes' : ''}.`;
}

/* What became of something the team made. */
const MADE = {
  waiting: ['Waits for your yes', 'you'], trying: ['You try it once', 'you'], in_use: ['In use', 'good'], sent_back: ['Being made again', 'team'], failed: ['Tried, and dropped', 'bad'],
  dropped: ['Put aside', ''], replaced: ['Earlier', ''],
};

/* The same for the groups of the lowest hanging fruit: there the owner asks people, and one group is captured. */
const BEACHED = { trying: ['You ask a few people', 'you'], sent_back: ['The team looks for others', 'team'], failed: ['No group hangs low', 'bad'] };
const madeLabel = m => (m.beach && m.focus && ['in_use', 'replaced'].includes(m.status) ? (isWon(m) ? [m.alone ? 'The only one' : 'Captured', 'good'] : m.status === 'in_use' ? ['Your beachhead', 'live'] : MADE.replaced) : (m.beach && BEACHED[m.status]) || MADE[m.status] || ['', '']);


/** What was taken apart, for the owner: Boxful, the idea “…”, or your business. */
const mine = of => subjectName(of, { you: true });
/** One thing that was made, as a thing. Several can be in use of what was taken apart, so that says about what. */
const thisThing = (h, m) => (m.apart ? `what was learned from ${mine(m.apart.of)}` : thing(h, m.step));

/* How anyone knows what a change is worth to people, or that something a business model rests on is true. */
export const WORTH_BY = { guess: ['A guess so far', ''], heard: ['They told you', 'good'], seen: ['The numbers show it', 'good'] };
const OPEN = ['waiting', 'trying', 'in_use'];

/** What an idea is worth to people, as the owner reads it: the opportunity cost it saves. known: what the owner
    can start from to fill in more. null: nobody looked at it, and it is too late to ask. */
export function savesView(x, currency) {
  const s = savesOf(x), title = savesTitle(x.trial), guess = x.found && x.sheet.saves;
  if (!s) return OPEN.includes(x.status) ? { title, label: '', text: 'Nobody has looked at this yet.', known: {} } : null;
  const none = s.worth === 0, [label, tone] = none ? ['Saves nothing yet', 'bad'] : WORTH_BY[s.known];
  return {
    title, label, tone, back: backText(s), use: cap(s.use), worth: none ? '' : worthText(s, currency), each: eachText(s, currency),
    text: none ? 'They have no other use for it. Look for people who do.' : unknownText(s) && `${unknownText(s)}.`,
    source: !s.source ? '' : s.known === 'guess' ? `Based on: ${s.source}` : s.source,
    first: guess && (guess.amount || guess.worth) ? `The first guess: ${lowered(backText(guess))}${guess.worth ? `, worth ${worthText(guess, currency)}` : ''}.` : '', known: s,
  };
}

/* The four answers in as few words as fit side by side, and what a row says when a danger in it makes the stakes high. */
const OF = ['lose', 'undo', 'whose', 'soon'];
const IN_SHORT = {
  lose: (s, cur) => (s.money ? `At most ${cash(s.money, cur)}` : s.hours ? 'Costs no money' : 'Costs nothing'), undo: s => (s.undo ? 'Can be undone' : 'Can’t be undone'),
  whose: s => ({ us: 'Your loss', customers: 'Your customers’ loss', others: 'Other people’s loss' }[s.whose]), soon: s => `Shows in ${plural(Math.max(1, Math.ceil(s.days)), 'day')}`,
};
const NOT_SO = { lose: 'Can cost more', undo: 'Can’t be undone', whose: 'Somebody else’s loss', soon: 'Shows too late' };
/* Why a row isn't small, where the answer itself doesn't say so. */
const beside = (w, cur) => (w.is === 'most' ? (w.most ? `One try may cost at most ${cash(w.most, cur)}.` : 'Trying things out may cost no money.') : w.is === 'left' ? `${w.left ? `${cash(w.left, cur)} is` : 'Nothing is'} left of what you can miss.`
  : w.is === 'hours' ? `You have ${hoursText(w.most)} a week for trying things out.` : w.of === 'soon' ? `Longer than ${plural(SOON, 'day')} is too long to find out by trying.` : '');

/** What can be lost with something, as the owner reads it: { high, rows: [{ label, text, small, short, more: [sentence], seen: [sentence] }],
    also: [sentence], worst, danger, smaller }. Every row says whether that is small, in a few words too (short), and what
    makes it not small (more), or the danger that one of the team sees there (seen); also: what makes the stakes high apart
    from these four; danger: the first one that somebody sees. why: all that, as weigh gives it (stakes.js). null when nobody
    can lose anything with it. */
export function stakesView(h, s, why) {
  if (!s) return null;
  const all = why || [], cur = h.policy().currency, dangers = of => all.filter(w => w.of === 'danger' && w.which === of);
  const rows = stakesRows(s, all, cur, { you: true }).map(([label, text, small], i) => ({
    label, text, small, short: dangers(OF[i]).length && !all.some(w => w.of === OF[i]) ? NOT_SO[OF[i]] : IN_SHORT[OF[i]](s, cur),
    more: all.filter(w => w.of === OF[i]).map(w => beside(w, cur)).filter(Boolean), seen: dangers(OF[i]).map(w => stop(tidy(h, w.what))),
  }));
  return { high: all.length > 0, rows, also: all.filter(w => w.of === 'known').map(w => stop(plain(h, w.text))), worst: stop(tidy(h, s.worst)), danger: rows.flatMap(r => r.seen)[0] || '', smaller: all.length && s.smaller ? stop(tidy(h, s.smaller)) : '' };
}

/* Whether what a meeting left to real people was stopped before they had decided. */
function stoppedEarly(h, { id, decision: { work } }) {
  const t = h.tries.list().find(x => x.round === id);
  return t ? !!t.end && t.end.how === 'stopped' : !!work && work.kind === 'experiment' && !!h.experiments.get(work.id).stop;
}

/** The test sheet of an idea from the leverage map, as the owner reads it. What it may cost later stands
    apart from the test, which costs nothing. x: something made, or an idea nobody has started yet. */
export function sheetView(x, currency) {
  const { sheet, trial } = x;
  if (!sheet) return null;
  const { way, uses, before, after, minutes, measure, costs } = sheet;
  return {
    way, wayName: WAYS[way].name, wayLine: WAYS[way].line, uses: uses.map(id => sourceOf(id).name), before, after, belief: sheet.belief, saves: savesView(x, currency),
    free: amount(0, currency), time: `about ${timeText(minutes)} of your time`, measure: cap(measure.what), rule: `It holds when that goes ${ruleText(measure)}. Anything less, and you drop the idea.`,
    later: laterText(trial), costs: costs.map(c => ({ what: cap(c.what), text: costText(c, currency) })),
    trial: !trial ? null : trial.skipped ? { skipped: true, text: 'You went on without trying it.' }
      : { held: trial.held, text: judge(measure, trial.before, trial.after).text, time: trial.minutes ? `It took you ${timeText(trial.minutes)}.` : '', note: trial.note || '', at: trial.at },
  };
}
/** What each part of the sheet is about, in the order of the sheet: today, then, who, free, test, ask, pays. */
export const sheetParts = m => Object.fromEntries(['today', 'then', 'who', 'free', 'test', 'ask', 'pays'].map((k, i) => [k, (m.parts.find(p => p.name === PARTS[i]) || m.parts[i] || {}).text || '']));

/** Everything the page shows about one thing the team, or the owner, made. */
export function madeView(h, id) {
  const m = h.made.get(id);
  const met = h.meeting.madeIt('made', id), on = m.beach ? h.made.beach() : null;
  const chance = met ? h.meeting.view(OWNER, met.id).decision : null, sheet = sheetView(m, h.policy().currency);
  if (sheet && sheet.belief) sheet.belief = beliefView(h, sheet.belief);
  const [label, tone] = m.decision ? (m.decision.by === OWNER ? DECIDED[m.decision.what] : ['The team went on', 'good']) : m.review && m.status === 'waiting' ? ['You decide', 'you'] : madeLabel(m);
  return {
    id, step: m.step, thing: thisThing(h, m), title: m.title, named: quoted(m.title) === thing(h, m.step), /* a title that only says the step's name */ parts: m.parts, label, tone, status: m.status, mine: m.by === OWNER, own: m.by === OWNER && !m.chosen, by: m.by === OWNER ? (m.chosen ? 'chosen by you' : 'written by you') : '',
    when: m.usedAt || m.createdAt, note: m.status === 'sent_back' ? m.note : '',
    chance: chance ? chance.chance : null, meeting: met ? met.id : null,
    serves: m.review ? [] : m.serves.map(ref => h.pve.resolve(ref)).filter(f => f && f.item && f.item.text).map(f => f.item.text.replace(/[.]$/, '')),
    plugged: h.workflow.has(m.step), seen: !!(h.workflow.known(m.step) || {}).seen,
    stale: m.status === 'in_use' && !m.review && planChanged(h, m.pveVersion), sheet, stop: m.review ? stopView(h, m) : null,
    business: m.model ? { model: m.model, learned: m.learned } : null, apart: m.apart || null, beach: m.beach || null, outgrown: h.made.passed(m),
    stakes: stakesView(h, m.stakes, m.why), tried: h.tries.cameFrom(m, { you: true }),
    /* the group the team stays with when this is put aside */
    stays: on && on.id !== id && !isWon(on) ? on.beach.groups[on.focus.n].name : '',
  };
}

/** What the team made, in the order of the steps: what counts now for each. all: what came before it too. */
export function madeList(h, { all = false } = {}) {
  const order = h.workflow.get().steps.map(s => s.id);
  const place = m => { const i = order.indexOf(m.step); return i < 0 ? order.length : i; };
  const every = h.store.all('made');
  const now = m => ['in_use', 'waiting', 'trying'].includes(m.status) || (m.status !== 'replaced' && h.made.latest(m.step).id === m.id);
  const kept = every.filter(now).sort((a, b) => place(a) - place(b));
  const earlier = every.filter(m => !now(m)).reverse();
  return { ids: [...kept, ...(all ? earlier : [])].map(m => m.id), earlier: earlier.length };
}

/** The steps with where each is: { id, type, name, label, tone }. */
export function stepsNow(h) {
  const LABELS = { beside: ['Beside the others', ''], now: ['Now', 'team'], waiting: ['Waits for your yes', 'you'], trying: ['You try it once', 'you'], done: ['Done', 'good'], running: ['Running', 'live'], later: ['Later', ''] };
  const states = new Map(h.workflow.view().steps.map(s => [s.step, s.state])), beach = h.made.beachNow();
  /* Done, for the group that is captured first, is when it is captured. Until then it is on one stretch of the way. */
  const group = { trying: BEACHED.trying, ...(beach ? { done: beach.won ? [beach.stage === 'only' ? 'The only one' : 'Captured', 'good'] : [stretchOf(beach.course) === 'whole' ? 'The last ones' : STRETCHES[stretchOf(beach.course)], 'live'] } : {}) };
  return h.workflow.get().steps.map(s => {
    const side = s.type === 'make' ? h.tries.on(s.id) : null;
    const [label, tone] = side ? (side.how === 'measure' ? ['You try them once', 'you'] : ['With real people', 'live'])
      : s.review && states.get(s.id) === 'waiting' ? ['You decide', 'you'] : (s.beach && group[states.get(s.id)]) || LABELS[states.get(s.id)] || LABELS.later;
    return { ...s, label, tone };
  });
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
    .replace(/\bmade-\d+\b(?:,? (?=“))?(?:“[^”]*”,?)?/g, m => titleOf(h, 'made', /made-\d+/.exec(m)[0]) || 'what the team made')
    .replace(/“?\bown-\d+\b”?/g, m => quoted(stepName(h, /own-\d+/.exec(m)[0]))).replace(/\btry-\d+\b/g, 'what was tried')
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
  [/^The owner took this step out of the workflow\./, () => 'You took this step out.'],
  [/^The owner changed this step, so the team starts it again\./, () => 'You changed this step, so the team starts it again.'],
  [/^The owner made it, so the team doesn’t have to\./, () => 'You wrote it yourself.'],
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
  [/^The data doesn’t add up: (.+?)\. Check/, (h, m) => `The numbers don’t add up: ${m[1].replace(/\b([a-z_]+)\b(?= but| units|$|;)/g, x => (common(x) ? nameOf(h, x) : x))}.`],
  [/^No money from units in this test/, () => 'No money was filled in for this test, so its effect on profit is unknown.'],
  [/^No active source measured (.+?) during the test/, (h, m) => `Nobody filled in ${listed(h, m[1])} during the test.`],
  [/^Version ([A-D]) beat the control on .+?, but (.+?) wasn’t measured/, (h, m) => `Version ${m[1]} did better, but a limit in your plan couldn’t be checked.`],
  [/^uses names 1 to 4 sources/, () => 'Tick one to four things that do the work already.'],
  [/^minutes is how long/, () => 'Fill in how many minutes the first test takes: a whole number, at most 480. That is one working day.'],
  [/^Say in belief what most people/, () => 'It doesn’t say what most people get wrong about this, or that there is nothing.'],
  [/^Say in belief\.(?:most|instead) /, () => 'It doesn’t say what most people think, and what is so instead.'],
  [/^Say in belief\.saw /, () => 'It doesn’t say what somebody saw that most people miss.'],
  [/^Say in belief\.test /, () => 'It doesn’t say how anybody finds out who is right.'],
  [/^What others don’t see comes as /, () => 'What others don’t see isn’t in the form that the team can read.'],
  [/^The plan doesn’t say yet what others don’t see, so/, () => 'It points at the plan for what others don’t see, and the plan doesn’t say that yet.'],
  [/^saves\.what /, () => 'Say what people get back, in a few words, like “crane hours”.'],
  [/^“(.+)” in saves\.what /, (h, m) => `Write “${m[1]}” without the number and how often: those have their own place.`],
  [/^saves\.use /, () => 'Say what the best other thing is that they would do with it.'],
  [/^saves\.amount /, () => 'Fill in how much they get back as a number, or leave it empty while nobody knows.'],
  [/^saves\.worth /, () => 'Fill in what it is worth to them as a number, or leave it empty while nobody knows.'],
  [/^Say what it changes for people, in a few words each/, () => 'Fill in both: how it is today, and how it is then. Or leave both empty.'],
  [/^core says in one sentence/, () => 'It doesn’t say what it comes down to.'],
  [/^(?:Take out|Say what would happen without) (“.+?”)/, (h, m) => `It doesn’t say what happens without ${m[1]}.`],
  [/^Something holds it up\./, () => 'It doesn’t say which part holds it up.'],
  [/^You say it falls over without \d+/, () => 'It says that nearly every part holds it up. Then nobody sees which ones matter.'],
  [/^measure\.what /, () => 'Say what you count or measure, before and after.'],
  [/^The amount of (“.+”) is a number/, (h, m) => `Fill in the amount for ${m[1]} as a number, or leave it empty while nobody knows it.`],
  [/^hours is how much of the owner’s time/, () => 'Fill in how many hours a week it takes you: a number up to 168. Or leave it empty.'],
  [/^measure\.least /, () => 'Fill in the smallest change that counts: a number above 0.'],
  [/^The cost of (“.+”) is a number/, (h, m) => `Fill in what ${m[1]} costs as a number, or leave it empty while nobody knows.`],
  [/^There is no JSON object in this answer/, () => 'It isn’t in the form that the team can read, or a part of it is missing.'],
  [/^You have \d+ votes: /, () => 'It gave no votes, or more than it has.'],
  [/^Look through every lens\. Missing: /, () => 'It left out some of the ways to look at the problem.'],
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

/* What only an agent needs: ids, names in code, and anything between braces. */
const CODE = /\b[a-z]+-[0-9a-f]{6,}|\b[a-z]+_[a-z]+|\b[a-z]+[A-Z][a-z]+|\w\.\w+[A-Z.]|[{}[\]]|"/;
/** Why an answer of an agent in another app can't be used, for the owner who passes it on. The agent gets the reason
    itself, which speaks to the agent; when only an agent understands it, the owner hears that much. */
export function refusalText(h, reason) {
  const text = plain(h, reason);
  return CODE.test(text) || text.length > 200 ? 'Something in it is missing, or isn’t in the form that the team can read.' : `The harness says: “${text}”`;
}

/* ---------- tests ---------- */

const STATUS = {
  draft: ['Getting ready', ''], underpowered: ['Too few people for this test', 'bad'], awaiting_approval: ['Waits for your yes', 'you'],
  running: ['Running', 'live'], paused: ['Paused', ''], concluded: ['Finished', 'good'], undecided: ['No answer', ''], stopped: ['Ended early', 'bad'],
};

/** Who a test counts: trials, visits, or the people who saw it. */
export const unitsOf = (h, exp) => nameOf(h, exp.objective.metric.per || 'exposures');

/* A test with little to lose, which didn't have to be sure: the best one had to do it again with other people. */
function quickText(h, exp, rates, profit, counted) {
  const { goes = [], comparisons, winner } = exp.result, again = goes.length > 1, best = again && comparisons.find(c => c.version === goes[0].best);
  const count = (go, id) => { const r = go.rows.find(x => x.version === id); return `${num(r.did)} of ${num(r.units)}`; };
  if (!best) {
    const broke = comparisons.filter(c => c.better && !c.guardrailsOk).map(c => `version ${c.version}`);
    return `No new version did clearly better, so what you have now stays. ${comparisons.map(c => `Version ${c.version}: ${rates(c)}.`).join(' ')}${broke.length ? ` ${cap(and(broke))} broke a limit in your plan.` : ''}${profit}`;
  }
  const twice = `${cap(counted)}: ${count(goes[0], best.version)} the first time, against ${count(goes[0], 'A')} with version A, and ${count(goes[1], best.version)} the second time, against ${count(goes[1], 'A')}.`;
  if (winner) return `Version ${winner} won: it did better twice, with other people each time. ${twice}${profit}`;
  if (!best.again) return `Version ${best.version} did best the first time, but not again with other people. So that was luck, and what you have now stays. ${twice}${profit}`;
  return `Version ${best.version} did better twice, but it ${best.guardrailsOk ? 'made less profit' : 'broke a limit in your plan'}, so what you have now stays. ${twice}${profit}`;
}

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
  if (exp.quick) return quickText(h, exp, rates, profit, `${what} out of ${per}`);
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
export const countsFrom = (h, exp) => addDays(localDay(h.experiments.since(exp).at), exp.design.wait || 0);

/** What a test shows about what others don't see: the belief, with who is right once the test says so, and when it does.
    team: the belief came with an idea. null for a test about something else. */
function seesView(h, exp) {
  const s = h.experiments.about(exp);
  return s && { most: s.most, instead: s.instead, team: !s.own, so: s.shown ? { is: s.shown } : null, ended: ENDED.includes(exp.status), rule: s.rule, result: s.result };
}

/* The same in the story, when it did show that. */
const shownBy = (h, exp) => { const s = seesView(h, exp); return s && s.so ? ` ${s.result}` : ''; };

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
  const second = h.experiments.second(exp), here = h.experiments.shown(exp).map(x => x.id);
  const what = nameOf(h, exp.objective.metric.name);
  const wait = exp.design.wait || 0, days = exp.design.days + wait, best = second && exp.variants.find(x => x.id === second.leads);
  /* With little to lose it doesn't have to be sure beforehand how many people it takes: it runs for the days there are. */
  const quick = exp.quick ? { go: exp.quick.go, shown: here, gone: exp.variants.filter(x => !here.includes(x.id)).map(x => x.id), best: best ? { id: best.id, name: best.name } : null, held: [...exp.quick.held, ...exp.quick.left].map(x => ({ text: tidy(h, x.text), why: (x.dangers || []).map(d => stop(tidy(h, d.what))) })) } : null;
  const small = !exp.quick ? '' : best ? `Version ${best.id} did best the first time, and that can be luck. So it runs once more next to version A, with other people, for at most ${plural(exp.design.maxDays + wait, 'day')}. When it does better again, it wins.`
    : `It runs for at most ${plural(exp.design.maxDays + wait, 'day')}, with everyone who comes in: about ${num(exp.design.perVariant)} ${units} for each version. That is too few to be sure, so the best one then goes once more, with other people.`;
  return {
    id, title: exp.title, status: exp.status, label, tone, idea: tidy(h, exp.hypothesis), sees: seesView(h, exp), quick, stakes: stakesView(h, exp.stakes, exp.why),
    versions: exp.variants.map((x, i) => ({
      id: x.id, role: i ? 'The new idea' : 'To compare with', name: x.name, description: tidy(h, x.description), copy: x.copy,
      price: x.price != null ? amount(x.price, x.currency || cur) : '', built: x.ui && x.ui.libraries && x.ui.libraries.length ? `Built with ${and(x.ui.libraries)}${x.ui.effects ? `, with ${plural(x.ui.effects, 'effect')}` : ''}` : '',
    })),
    goal: metricText(h, exp.objective.metric), limits: exp.guardrails.map(g => metricText(h, g.metric)),
    size: small || `It needs ${num(exp.design.perVariant)} ${units} for each version: about ${plural(exp.design.days, 'day')} if ${num(exp.design.dailyTraffic)} come in a day.${wait ? ` People count ${plural(wait, 'day')} after they start, because only then it’s clear what they do. So it takes about ${num(days)} days in all.` : ''}`,
    wait: wait ? { days: wait, from: exp.startedAt ? countsFrom(h, exp) : null } : null,
    guess: `The team guesses that you have ${num(v.design.baseline)} ${what} for every 100 ${units} now. ${exp.quick ? 'Nobody has to know beforehand what works best: little can be lost with it, so what people do decides.' : `The test can show a change of ${num(v.design.smallestChange)} or more.`}`,
    units, progress: v.progress ? v.progress.map(p => ({ version: p.version, n: p.units, of: p.planned })) : null,
    day: h.experiments.day(exp),
    soFar: v.interim && v.interim.rates ? v.interim.rates.map(r => ({ version: r.version, text: r.units ? `${num(r.rate)} ${what} for every 100 ${units}${r.profitPerUnit != null ? `, ${amount(r.profitPerUnit * 100, cur)} profit` : ''}` : 'nothing yet' })) : null,
    chance: chance ? { before: chance.round1, after: chance.round2 } : null, meeting: met ? met.id : exp.quick ? exp.quick.round : null,
    waitsForNumbers: !!v.waitingForData, advice: v.advice ? plain(h, v.advice) : '', result: resultText(h, exp), after: keeps(exp),
  };
}

/* The code that gives everybody one version, and always the same one. In a second go it deals them out again. */
const dealer = (h, exp) => {
  const ids = h.experiments.shown(exp).map(v => v.id);
  return ['```js', 'async function versionFor(id) {', `  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('${h.experiments.splitKey(exp)}:' + id));`,
    `  return '${ids.join('')}'[Math.floor(new DataView(hash).getUint32(0) / 2 ** 32 * ${ids.length})];`, '}', '```'];
};

/** What whoever built a test's versions changes when the best one goes once more. */
export function againBrief(h, id) {
  const exp = h.experiments.get(id), { quick } = testView(h, id), named = v => `version ${v} (${exp.variants.find(x => x.id === v).name})`;
  return [
    `# ${exp.title}: the best one goes once more`, '', `This is an A/B test for ${planView(h).title}. ${cap(named(quick.best.id))} did best, and that can be luck. So only that one and version A go on, with other people.`,
    '', '## What to do', `- Stop showing ${and(quick.gone.map(named))}. Keep ${quick.gone.length > 1 ? 'them' : 'it'} for now.`, '- Put this in the place of the code that chose a version for each person. It deals everybody out again:', '', ...dealer(h, exp), '',
    '- Check that both versions still work from start to finish, on a phone first.',
  ].join('\n');
}

/** Instructions for whoever builds a test's versions: a person, or Claude in another chat. */
export function brief(h, id) {
  const exp = h.experiments.get(id);
  const t = testView(h, id);
  const p = planView(h);
  const metrics = h.experiments.metricsNeeded(exp).map(m => nameOf(h, m));
  const tasks = h.tasks.list().filter(x => x.experiment === id);
  const kit = p.limits.find(x => x.kit), first = h.made.aimed() && h.made.beachNow();
  return [
    `# ${exp.title}`, '', `Build the versions of an A/B test for ${p.title}.`, ...p.offer.map(([k, v]) => `${k}: ${v}`), ...(first ? [`This test is for one small group first: ${first.group.name}${first.group.size === null ? '' : `, ${peopleText(first.group.size)}`}. ${stop(first.group.who)}`.trim()] : []), ...(p.wishes.length ? [`What they want: ${and(p.wishes.map(w => `${quoted(bare(w.text))}${w.known === 'guess' ? ' (a guess)' : ''}`))}`] : []), `The test should bring: ${low(t.goal)}.`,
    ...t.versions.flatMap(v => ['', `## Version ${v.id}: ${v.name}`, v.description, ...(v.copy ? [`Text customers read: “${v.copy}”`] : []), ...(v.price ? [`Price: ${v.price}`] : []), ...(v.built ? [`${v.built}.`] : [])]),
    '', '## What must be true', '- Every version works from start to finish, on a phone first: no dead ends, no placeholder text.', ...(kit ? [`- ${kit.kit}`] : []),
    ...[...p.must, ...p.limits.filter(x => !x.kit)].map(x => `- ${x.text}${x.measure ? ` (${x.measure})` : ''}`),
    '', '## Who sees which version', `The same person always sees the same version. Give every person a fixed id, like their email address or account number, and use this:`,
    ...dealer(h, exp), ...(exp.quick && !t.quick.best ? [`After at most ${plural(exp.design.maxDays + (exp.design.wait || 0), 'day')} only version A and the best new one go on, with other people. For that you get a new version of this code, so keep it in one place.`] : []),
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
  if (kind === 'make') return makes(h, subject)[0];
  if (kind === 'revision') return `What to change in ${titleOf(h, 'experiment', subject) || 'the test'}`;
  if (kind === 'task') return `How ${titleOf(h, 'task', subject) || 'a task'} turned out`;
  return kind === 'spend' ? 'What to spend money on' : kind === 'proposal' ? 'A change to the plan' : 'A forecast';
}

const LIVE = ['draft', 'danger', 'vote', 'round1', 'talk', 'round2', 'learn'];

/* What came out of a meeting that left it to real people: the title of what the team works from now, or ''. */
function wonBy(h, work) {
  if (!work) return '';
  if (work.kind !== 'experiment') return (h.store.get(work.kind, work.id) || {}).title || '';
  const { result, variants } = h.experiments.get(work.id);
  return result && result.winner ? variants.find(v => v.id === result.winner).name : '';
}

/** What others don't see, with what is known about it by now in plain words; or null. hand: it only held in what the owner
    tried so far. */
export function beliefView(h, b) {
  const x = h.edge.of(b), tried = ({ sheet, trial }) => judge(sheet.measure, trial.before, trial.after).text;
  const say = y => y && { is: y.is, title: y.title, text: y.test ? resultText(h, h.experiments.get(y.test)) : y.made ? tried(h.made.get(y.made)) : tidy(h, y.text) };
  return x && { ...x, others: say(x.others), so: say(x.so), hand: byHand(x), proof: x.proof.length };
}
/** The one the business stands for now, the same way, with where it comes from: the plan, or an idea; or null. */
export function edgeNow(h) {
  const x = h.edge.now();
  return x && { ...beliefView(h, x), from: x.from };
}

/** What most people think against what an idea starts from, in one sentence. */
export const againstText = b => `Most people think ${quoted(bare(b.most))}, and this idea says ${quoted(bare(b.instead))}.`;

function proposalOf(h, kind, d) {
  if (kind === 'analysis') return [d.title || d.question, d.conclusion];
  if (kind === 'experiment') return [d.title, d.variants.slice(1).map(v => `${v.name}: ${v.description || v.copy}`).join(' ')];
  if (kind === 'make' && d.review) return [d.title, `The advice: ${ADVICE[d.review.advice]}. ${start(d.parts[d.parts.length - 1].text, 240)}`];
  if (kind === 'make' && d.model) return [d.title, `${d.model.start ? `It starts from ${lowered(STARTS[d.model.start].name)}. ` : ''}${modelText(d, h.policy().currency)}`];
  if (kind === 'make' && d.apart) return [d.title, apartText(d)];
  if (kind === 'make' && d.beach) return [d.title, `First ${d.beach.groups.map(g => `${quoted(g.name)}${g.size === null ? '' : ` (${peopleText(g.size)})`}`).join(', then ')}. What counts: ${lowered(d.beach.measure.yes)}.`];
  if (kind === 'make') return [d.title, d.sheet ? `${d.sheet.before} → ${d.sheet.after}. ${d.sheet.belief ? `${againstText(d.sheet.belief)} ` : ''}${d.sheet.saves ? `What people get back: ${lowered(backText(d.sheet.saves))}. ` : ''}${start(sheetParts(d).test, 240)}` : start(d.parts.map(p => p.text).join(' ').replace(/\s+/g, ' '), 280)];
  if (kind === 'revision') return [and(d.variants.slice(1).map(v => v.name)), d.variants.slice(1).map(v => (v.copy ? `“${v.copy}”` : v.description)).join(' ')];
  return [d.title || d.purpose || d.description || 'A proposal', d.reason || d.note || ''];
}

/** One meeting: what the agents proposed, how they voted, what they think the chances are, what they said
    and what they decided. Never who. */
export function meetingView(h, id) {
  const v = h.meeting.view(OWNER, id);
  const kind = v.work ? v.work.kind : 'forecast';
  const title = v.work ? workTitle(h, kind, v.work.subject) : v.question;
  const names = {}, round = h.meeting.get(id);
  const cards = (v.drafts || []).map(d => {
    const [name, text] = proposalOf(h, kind, d.draft);
    const twin = Object.values(names).filter(x => x === name || x.startsWith(`${name} (`)).length;
    names[d.id] = twin ? `${name} (${twin + 1})` : name;
    const labels = kind === 'analysis' ? Object.fromEntries(d.draft.explanations.map(e => [e.id, e.title])) : {};
    const why = d.stakes ? round.drafts.find(x => x.id === d.id).why : null;
    return { id: d.id, title: names[d.id], text: tidy(h, text, labels), votes: d.votes ?? null, same: d.draftedBy || 1, stakes: why ? stakesView(h, d.draft.stakes, why) : null, because: (d.because || []).map(x => tidy(h, x, names)) };
  });
  const agenda = new Map((v.agenda || []).map(a => [a.id, a]));
  const d = v.decision;
  const proposals = cards.map(c => ({ ...c, how: agenda.has(c.id) ? agenda.get(c.id).how : null, chosen: !!(d && d.goes && d.item === c.id) }));
  if (v.agenda) proposals.sort((a, b) => (b.votes || 0) - (a.votes || 0));
  const chances = (v.round1 || []).map(r => ({
    title: names[r.item] || title, before: r.spread, all: r.estimates.map(e => e.probability).sort((a, b) => a - b), after: v.answer && v.answer[r.item] ? v.answer[r.item].round2 : null,
    reasons: [...new Set(r.estimates.slice().sort((a, b) => a.probability - b.probability).map(e => `${num(e.probability)} in 100: ${stop(tidy(h, e.reason, names))}`))],
  }));
  const live = LIVE.includes(v.state), tried = !!(d && d.tried && !d.failed), out = tried && v.state !== 'trying', happened = (v.happened || []).map(x => tidy(h, x, names));
  const stopped = out && !d.goes && stoppedEarly(h, v);
  const waits = v.state === 'trying' && !!d.work && d.work.kind === 'experiment' && !h.experiments.get(d.work.id).startedAt; /* a test that isn't ready yet */
  let decided = '';
  if (tried) decided = out && happened.length ? happened[0] : LITTLE;
  else if (d && d.goes) {
    const pick = agenda.get(d.item), other = [...agenda.values()].find(a => a.id !== d.item);
    const now = i => num(v.answer[i].round2);
    decided = pick.how === 'only' ? 'It was the only proposal.'
      : pick.how === 'votes' ? `It got the most votes, and after talking the team gives it the better chance: ${now(d.item)} in 100${other ? `, against ${now(other.id)} for the other` : ''}.`
        : `It was drawn at random from the rest, and after talking the team gives it the better chance: ${now(d.item)} in 100${other ? `, against ${now(other.id)} for the one with the most votes` : ''}.`;
  } else if (d) decided = plain(h, d.why);
  else if (v.state === 'void') decided = v.replaced ? 'A newer version took its place.' : plain(h, v.note || 'It was cancelled.');
  /* What was decided stands, also when nothing ever showed whether the forecast was right. */
  const unanswered = !!(d && d.goes) && v.state === 'void' && !v.replaced && !v.changed;
  return {
    id, kind, title, live, state: v.state,
    label: v.state === 'trying' ? (waits ? 'Decided' : 'With real people') : live ? 'Now' : stopped ? 'Stopped' : tried && !d.goes ? 'Nothing stood out' : unanswered ? 'Decided' : v.state === 'void' ? (v.replaced ? 'Replaced' : v.changed ? 'Stopped' : 'No decision') : d && !d.goes ? 'Not going ahead' : 'Decided',
    tone: waits ? 'good' : live || v.state === 'trying' ? 'live' : tried && !d.goes ? '' : unanswered ? 'good' : (d && !d.goes && v.state !== 'void') || (v.state === 'void' && !v.replaced && !v.changed) ? 'bad' : v.state === 'void' ? '' : 'good',
    chosen: tried ? (out && d.goes ? wonBy(h, d.work) : '') : d && d.goes ? names[d.item] : '', decided, tried, happened: out ? happened.slice(1) : [], taught: (v.taught || []).map(x => tidy(h, x.text, names)), votes: proposals.reduce((n, x) => n + (x.votes || 0), 0),
    proposals, chances, chanceOf: kind === 'make' && v.work.subject === LEVERAGE ? 'The chance that your first test shows it helps' : kind === 'make' && v.work.subject === PIT_STOP ? 'The chance that you follow the advice' : kind === 'make' ? 'The chance that you use it as it is' : kind === 'analysis' ? 'The chance that the first test of it finds a winner' : ['experiment', 'revision'].includes(kind) ? 'The chance that the new version wins' : 'The chance that it works out',
    said: (v.remarks || []).map(r => tidy(h, r.text, names)),
    outcome: v.outcome ? (v.outcome === 'yes' ? 'The forecast came true.' : 'The forecast didn’t come true.') : unanswered ? 'Nothing showed whether their forecast was right.' : '',
    progress: v.progress, invited: v.invited, without: (v.excused || []).map(id => called(h, id)),
  };
}

/* ---------- the team at work ---------- */

const STAGES = [['draft', 'Propose'], ['vote', 'Vote'], ['estimate', 'Estimate'], ['talk', 'Discuss'], ['reestimate', 'Decide']];
/* When something can be lost, what that is says how it goes on after the drafts: little is tried, and much is judged. */
const FORK = [['draft', 'Propose'], ['danger', 'Look for danger'], ['fork', 'Try it, or judge it']];
const TRYING = [['draft', 'Propose'], ['danger', 'Look for danger'], ['trying', 'Real people'], ['learn', 'Learn']];
const LITTLE = 'Little can be lost with it, so nobody votes: what real people do decides.';
const DOING = {
  team: 'The agents join.',
  danger: 'The proposals are open, without names. Each agent looks for what can go wrong with them, and one who sees a danger is enough to hold one back.',
  learn: 'Real people have decided. Each agent says what it learned from that, for whatever the team makes next.',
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
  const stages = !round || !round.stakes ? STAGES : ['draft', 'danger'].includes(step.kind) ? FORK : step.kind === 'learn' ? TRYING : STAGES;
  const at = stages.findIndex(([k]) => k === step.kind);
  return {
    title: step.kind === 'team' ? 'Putting the team together' : step.kind === 'launch' ? `Getting ${titleOf(h, 'experiment', step.experiment)} ready to start` : work ? workTitle(h, work.kind, work.subject) : 'A forecast',
    doing: DOING[step.kind] || '', stages: at < 0 ? null : stages.map(([, label]) => label), at,
  };
}

/** How big the team is, and why. */
export function sizeText(h) {
  const s = h.seats();
  if (!s.budget) return `Your plan has no budget a day yet, so the team has its smallest size: ${plural(s.size, 'agent')}.`;
  if (!s.budget.limit) return `Your plan costs ${amount(0, s.currency)} a day, so the team has its smallest size: ${plural(s.size, 'agent')}.`;
  const pays = Math.floor(s.budget.limit / s.perAgent + 1e-9);
  const budget = `Your budget of ${amount(s.budget.limit, s.currency)} a day pays for ${plural(pays, 'agent')}, one for every ${amount(s.perAgent, s.currency)}`;
  return `${budget}.${pays < s.min ? ` A team has at least ${s.min}.` : pays > s.max ? ` A team has at most ${s.max}.` : ''}`;
}

/** Who is ready to work but has no place, because the budget doesn't pay for more. */
export function waitText(h) {
  const names = h.teamSeats().waiting.map(id => called(h, id));
  return names.length ? `${and(names)} ${names.length > 1 ? 'wait' : 'waits'} for a place on the team.` : '';
}

/* ---------- agents from outside ---------- */

/* How often an agent was right says little before this many forecasts came out. */
const ENOUGH = 3;

/** The agents from outside: what each is called, how it takes part, whether it is on the team, whether it has a
    question now, and how often it was right. */
export function guestsView(h) {
  const asked = new Set(turns(h).map(t => t.agent));
  return h.agents().filter(a => a.outside).map(a => {
    const { how } = a.outside, place = placeOf(a), { right, of } = recordOf(h, a.id);
    const [state, tone] = asked.has(a.id) ? ['Has a question', 'you'] : { active: ['On the team', 'team'], waiting: ['Waits for a place', ''], suspended: ['Off the team', ''] }[a.status];
    return {
      id: a.id, name: called(h, a.id), how, state, tone, asked: asked.has(a.id), off: a.status === 'suspended',
      tag: how === 'hand' ? place || 'another app' : how === 'instructions' ? 'from outside' : 'connects by itself',
      text: { hand: `It lives in ${place || 'another app'}. You pass its questions on.`, instructions: 'It works here by itself, from its own instructions.', remote: 'It connects by itself.' }[how],
      record: of >= ENOUGH ? `It was right about ${right} of the ${of} forecasts that came out so far.` : '',
    };
  });
}

/** What one more agent from outside does to the team. */
export function roomText(h) {
  const { steps, waits } = roomFor(h), n = h.seats().size;
  if (waits) return `All ${n} places are taken by agents from outside, so this one waits until a place is free.`;
  return steps ? `Your team stays ${plural(n, 'agent')}, because that is what your budget pays for. ${called(h, steps)} makes room, and comes back when there is a place.` : '';
}

/* What an agent in another app does with its question, at each stage of a meeting. */
const ASKED = {
  draft: n => `${n} writes its own proposal, without seeing the others’.`,
  danger: n => `${n} looks for what can go wrong with the proposals.`,
  learn: n => `${n} says what it learned from what real people did.`,
  vote: n => `${n} votes on the proposals, and estimates how likely each one is to work.`,
  round1: n => `${n} estimates how likely the proposals are to work.`,
  talk: n => `${n} reads what the others found, says what it thinks, and estimates again.`,
  round2: n => `${n} estimates again, now that it knows what the others think.`,
};

/** What the team may do without the owner, and how it earns more. */
export function freedomText(h) {
  const t = h.autonomy.team(), p = h.policy();
  const cur = p.currency;
  const room = h.tries.room(), next = p.levels.find(l => l.level === t.earned + 1);
  const more = next ? `It earns more freedom when ${next.minResolved} of its forecasts have been checked against real results and are clearly better than guessing.` : '';
  /* Once the plan says what the owner can miss, what can be lost decides who decides, and not how new the team is. */
  if (room) return `When little can be lost with something, the team tries it with real people without asking you${room.most ? `: at most ${cash(room.most, cur)} at a time` : ', as long as it costs nothing'}. When much can be lost, you always decide, however good the team is.${more ? ` ${more}` : ''}`;
  const now = t.level >= p.launchLevel
    ? `The team may start tests on its own${t.limits.dailySpend ? `, and spend up to ${amount(t.limits.dailySpend, cur)} a day` : ''}.`
    : 'The team is new: it starts nothing and spends nothing without your yes.';
  return next ? `${now} ${more}` : now;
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

/* The groups the team found, which wait for a yes. won: the group before them, if there was one. */
function askable(h, many) {
  const won = h.made.rings().filter(r => r.state === 'won').pop();
  return {
    title: `Which small group comes ${won ? 'next' : 'first'}?`,
    text: `The agents found ${plural(many, 'small group')} ${won ? `who may come after ${quoted(won.name)}` : 'that may be easy to capture'}, and in ${many > 1 ? 'each' : 'it'} everybody needs the same. If you say yes, you ask a few people in ${many > 1 ? 'each' : 'it'}, for nothing. What they do then decides who comes ${won ? 'next' : 'first'}.`, points: [],
  };
}

/* What the owner does with the versions that run side by side now. */
function sideText(h, t) {
  const n = t.go.ids.length, many = n > 1, name = id => quoted(h.tries.title(t, id)), other = t.go.ids.find(id => id !== t.go.again), risky = t.go.ids.filter(id => h.tries.version(t, id).let).length;
  if (t.kind === 'spend') return { title: 'What came in?', text: 'The money went out in small amounts, one for each idea. What came in decides which of them gets more.', points: [] };
  if (t.how === 'measure') return { title: many ? `Try these ${n} ideas once` : `Try ${name(t.go.ids[0])} once`, text: `${many ? 'They cost' : 'It costs'} no money and little time. What you measure decides${many ? ' about each of them' : ''}: the team builds on what holds, and drops the rest.`, points: [] };
  if (t.go.again) return { title: `Show ${name(t.go.again)} once more, to other people`, text: `It did best, and that can be luck. So it goes once more${t.now ? ', next to what you use now' : other ? `, next to ${name(other)}` : ''}. When it does it again, the team works from it.`, points: [] };
  return { title: `Show ${many ? `these ${n} versions` : 'this version'} of ${thing(h, t.subject)} to real people`, text: `${risky ? `Much can be lost with ${!many ? 'this one' : risky > 1 ? 'the ones you let in' : 'the one you let in'}, so look at that first.` : `Little can be lost with ${many ? 'them' : 'it'}, so nobody has to know beforehand what works.`} What people do decides${many ? ', and most may fail' : ''}.`, points: [] };
}

/** A to-do as the owner reads it: { title, text, points }. */
/** The money that waits for the owner's yes, when that is what a card is about; or null. */
export function spendOf(h, x) {
  const a = x.kind === 'approval' && !x.experiment ? h.approvals.get(x.id) : null;
  return a && a.type === 'spend' ? h.store.get('spend', a.subject) : null;
}

export function todoView(h, x) {
  const exp = ['data', 'blocked', 'running', 'paused', 'after', 'again'].includes(x.kind) ? h.experiments.get(x.id) : x.experiment ? h.store.get('experiment', x.experiment) : null;
  /* What makes the stakes high has its own place, next to the four answers. */
  const of = exp || spendOf(h, x), told = new Set(of && of.why ? reasonsOf(of.stakes, of.why, h.policy().currency) : []), points = (x.reasons || []).filter(r => !told.has(r)).map(r => plain(h, r));
  switch (x.kind) {
    case 'side': return sideText(h, h.tries.get(x.id));
    case 'again': {
      const { quick } = testView(h, x.id);
      return { title: `Only ${quoted(quick.best.name)} goes on, next to version A`, text: `It did best in “${exp.title}”, and that can be luck. So show people only ${and(quick.shown.map(v => `version ${v}`))} now. Everybody is dealt out again, so that other people decide.`, points: [] };
    }
    case 'stuck': {
      const [kind, ...rest] = x.id.split(':');
      return { title: 'The team couldn’t agree', text: `They met ${x.tries} times about ${quoted(low(workTitle(h, kind, rest.join(':'))))} and didn’t go ahead.`, points };
    }
    case 'made': return (h.made.get(x.id).why || []).length ? { title: `Decide on ${thing(h, x.step)}`, text: 'Much can be lost with this, so nobody tries it before you have decided. Look at what happens when it goes wrong first, and only then at what it can bring.', points: [] }
      : h.made.get(x.id).sheet ? { title: 'Read the idea the team found', text: 'If you say yes, you try it once. What you measure then decides whether the team builds on it.', points: [] }
      : h.made.get(x.id).model ? { title: 'Read the business model', text: 'The agents drafted a few that really differ, and chose this one. If you say yes, what they make after it goes with it.', points: [] }
      : h.made.get(x.id).beach ? askable(h, h.made.get(x.id).beach.groups.length)
      : h.made.get(x.id).apart ? { title: `See ${mine(h.made.get(x.id).apart.of)} taken apart`, text: 'Every agent took it apart, and they chose this one. If you say yes, the team learns from it in what it makes after this.', points: [] }
      : { title: `Read ${thing(h, x.step)}`, text: 'The team made it. Nothing is done with it until you say yes.', points: [] };
    case 'outside': {
      const { work } = h.meeting.get(x.round), name = called(h, x.agent);
      return { title: `A question for ${name}`, text: `The team is meeting about ${quoted(low(workTitle(h, work ? work.kind : '', work ? work.subject : '')))}. ${ASKED[x.stage](name)}`, points: [] };
    }
    case 'pitstop': return { title: `The team advises you to ${ADVICE[h.made.get(x.id).review.advice]}`, text: 'At this pit stop they held everything against your plan. You decide what happens.', points: [] };
    case 'try': return { title: `Try ${quoted(h.made.get(x.id).title)} once`, text: 'What you measure decides: the team builds on it, or drops it and looks for another.', points: [] };
    case 'ask': { const { measure, groups } = h.made.get(x.id).beach; return { title: 'Ask a few people', text: `Ask ${num(measure.ask)} people${groups.length > 1 ? ' in every group' : ''} for the same small step, and write down how many did it. What they do decides which group comes first, and what they say they would do doesn’t count.`, points: [] }; }
    case 'count': return { title: 'What do you see them do now?', text: `“${h.made.beachNow().group.name}” comes first, and you are the one who sees what they do. Fill it in once a week. Then you know what to work on now, and when this group is yours, completely.`, points: [] };
    case 'done': return { title: 'Every step is done', text: 'Plug in another step, or let one come back every week, and the team goes on.', points: [] };
    case 'after': return {
      title: `Show everyone version ${x.version}${x.won ? '' : ' again'}`,
      text: `“${exp.title}” ${x.won ? 'is finished' : 'is over'}. ${resultText(h, exp)} ${x.won ? `From now on everyone gets “${x.name}”` : `Everyone gets “${x.name}” again`}, and the test can be taken out.`, points: [],
    };
    case 'stopped': return h.documents.closed() ? { title: 'The project is closed', text: `No test runs, and the team does nothing any more.${h.documents.latest('final') ? ' What the project brought, and what is left to do, is in the final report.' : ''}`, points: [] }
      : { title: 'Everything is paused', text: 'No test runs, and the team does nothing until you start again.', points: [] };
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

/** When the step that comes back first is due again. */
export const againText = (h, next) => `${cap(thing(h, next.step))} is due again ${onDay(next.next, localDay(h.now()))}`;

/** Where the business is, in a line: for its header, and for the list of businesses, where it has to stay
    true for days (lasting). */
export function whereText(h, { lasting = false } = {}) {
  if (!appState(h).agreedAt) return h.pve.root() ? 'Changing the plan' : 'Making the plan';
  if (h.stopped()) return h.documents.closed() ? 'The project is closed' : 'Everything is paused';
  const next = nextStep(h);
  if (next.kind !== 'wait') return 'The team can go on';
  const x = todo(h).find(t => t.kind !== 'task');
  if (!x) return next.why === 'later' ? againText(h, next) : 'Nothing waits for you';
  if (x.kind === 'done') return 'Every step is done';
  if (x.kind !== 'running') return `Waits for you: ${low(todoView(h, x).title)}`;
  const t = testView(h, x.id);
  return `“${t.title}” is running${lasting ? '' : `, ${low(dayOf(t))}`}`;
}

/* How far a test is. One that tries things side by side ends when its days are over, however many people came. */
const dayOf = t => (t.quick ? `Day ${Math.min(t.day.n, t.day.of)} of at most ${t.day.of}` : `Day ${t.day.n} of about ${t.day.of}`);

/* What the owner does at the station where a test gets its yes. */
const YES = { data: 'Choose how the numbers come in', approval: 'Get it ready and start it', blocked: 'Fix what stands in the way' };

/* The stations of a test, from choosing it to the numbers that decide. */
const TEST = ['meet', 'yes', 'people', 'win'];
/** The icon of a step: most have their own. */
export const stepPic = id => ({ test: 'tests', growth: 'grow' }[id] || (/^own-/.test(id) ? 'own' : id));

/** The stations of this business, in the order of its steps: the plan, one for each thing the team makes,
    and four for a test. It says what is done, what happens now and whose turn it is, what goes on beside
    that, and what comes next. step: what the agents do at this moment, if they are at work. asks: a running
    test waits for numbers from the owner. Each station leads to its place in the app. */
export function flowView(h, { step = null, asks = false } = {}) {
  const today = localDay(h.now());
  const next = nextStep(h);
  const does = step || (next.kind !== 'wait' ? next : null);
  const waiting = todo(h), first = waiting.find(x => x.kind !== 'task') || waiting[0] || {};
  const work = does ? (does.round ? h.meeting.get(does.round).work : does.call ? { kind: does.call.work, subject: does.call.subject } : null)
    : first.kind === 'stuck' ? { kind: next.work, subject: next.subject } : next.why === 'outside' ? h.meeting.get(next.round).work : null;
  const { order } = h.workflow.get();
  const testAt = order.findIndex(s => s.type === 'test');
  const exps = h.store.all('experiment');
  const active = exps.filter(e => ACTIVE.includes(e.status) && (testAt >= 0 || e.status !== 'draft')).pop() || null;

  /* Where it is now. Finding out what is going on, right before a test, is part of choosing that test. */
  const apart = order.some((s, i) => s.type === 'understand' && i + 1 !== testAt);
  const looks = order.some(s => s.type === 'understand') ? (apart ? 'understand' : 'meet') : 'growth';
  const place = w => (w.kind === 'make' ? w.subject : w.kind === 'analysis' ? looks : 'meet');
  let at = null;
  if (does) at = does.kind === 'launch' ? 'yes' : work ? place(work) : null;
  else if (first.kind === 'after') at = 'win';
  else if (work) at = place(work);
  else if (['made', 'try', 'ask', 'side'].includes(next.why)) at = next.step;
  else if (active) at = ['running', 'paused'].includes(active.status) ? 'people' : 'yes';
  else if (next.why === 'done') at = 'more';
  else if (next.why === 'later') at = next.step;
  else if (next.why === 'stopped') { const s = h.workflow.next(); at = s.kind ? place(s) : s.step || 'more'; }

  /* The test it is about, and how far that is. */
  const behind = testAt >= 0 && order.slice(testAt + 1).some(s => s.id === at);
  const exp = first.kind === 'after' && at === 'win' ? h.experiments.get(first.id)
    : does && TEST.includes(at) ? (does.kind === 'launch' ? h.experiments.get(does.experiment) : work && work.kind === 'revision' ? h.experiments.get(work.subject) : null)
      : active || (behind ? exps.filter(e => e.startedAt && ENDED.includes(e.status)).pop() : null) || null;
  const over = !!exp && ENDED.includes(exp.status);
  const far = TEST.includes(at) ? TEST.indexOf(at) : active ? (['running', 'paused'].includes(active.status) ? 2 : 1) : behind ? TEST.length : -1;
  const t = exp && testView(h, exp.id);

  const closed = h.documents.closed();
  const [turn, tone] = closed ? ['Closed', ''] : h.stopped() || (at === 'people' && exp.status === 'paused') ? ['Paused', '']
    : step ? ['Team at work', 'team'] : does ? ['Ready to go on', 'you']
      : first.kind && (first.kind !== 'running' || asks) ? ['Your turn', 'you'] : at === 'people' ? ['Running', 'live'] : ['Done for now', ''];
  const about = does ? stepView(h, does).title : work ? workTitle(h, work.kind, work.subject) : '';

  const stations = [{ id: 'plan', by: 'you', state: 'done', done: ['Agreed', 'The plan'], to: ['plan'] }];
  const testing = () => {
    const own = waiting.find(x => exp && x.kind !== 'task' && (x.id === exp.id || x.experiment === exp.id)) || {};
    [
      { id: 'meet', by: 'team', done: ['The team chose', exp && exp.title], now: exp ? exp.title : about || (first.kind === 'tested' ? 'Look for new ideas' : 'What to test next'), next: ['The team', 'Chooses a test'], to: exp ? ['tests', exp.id] : ['team'] },
      { id: 'yes', by: 'you', done: ['You said yes', exp && exp.startedAt ? `Started ${dayText(localDay(exp.startedAt), today)}` : ''], now: does && at === 'yes' ? 'A last check before the start' : YES[own.kind] || 'Start it', on: ['Your turn', 'you'], next: ['You', 'Say yes to start it'], to: ['tests', exp && exp.id] },
      { id: 'people', by: 'live', done: ['Real people', 'Tried the versions'], now: t && t.day ? dayOf(t) : '', on: exp && exp.status === 'paused' ? ['Paused', ''] : asks ? ['Your turn', 'you'] : ['Running', 'live'], next: ['Real people', 'Try the versions'], to: ['numbers'] },
      { id: 'win', by: 'good', done: ['The numbers', t ? t.label : ''], now: at === 'win' ? `Version ${first.version} for everyone` : '', next: ['The numbers', 'Decide which one wins'], to: ['tests', exp && exp.id] },
    ].forEach((s, i) => stations.push({ ...s, state: i < far ? 'done' : i > far ? 'next' : s.id === at ? 'now' : 'on' }));
  };
  const queue = new Map(h.workflow.queue().map(s => [s.id, s]));
  order.forEach((s, i) => {
    if (s.type === 'test') { testing(); return; }
    if (s.type === 'understand' && i + 1 === testAt) return;
    const q = queue.get(s.id); /* none for a step that starts once a test has ended */
    const state = s.id === at ? 'now' : q && (q.waiting || q.trying) ? 'on' : !q || q.due || q.early || (s.repeat === 'round' && i > testAt && !over) ? 'next' : 'done';
    if (s.type === 'understand') {
      stations.push({ id: s.id, by: 'team', state, done: ['The team looked into', 'What is really going on'], now: about || s.name, next: ['The team', s.name], to: ['tests'] });
      return;
    }
    const m = h.made.list({ step: s.id, status: 'in_use' }).pop() || h.made.latest(s.id);
    stations.push({
      id: s.id, by: 'team', state, done: m && m.apart && m.status !== 'dropped' ? [`${m.by === OWNER ? 'You' : 'The team'} took apart`, cap(mine(m.apart.of))] : m && m.focus && m.status !== 'dropped' ? [isWon(m) ? 'You captured' : 'Your beachhead', m.beach.groups[m.focus.n].name] : m && m.decision ? [m.decision.by === OWNER ? 'You decided' : 'The team decided', `To ${ADVICE[m.decision.what]}`] : m ? [m.status === 'dropped' ? 'Put aside' : m.trial && m.trial.held ? 'You tried it, and it holds' : m.tried && h.tries.get(m.tried.try).end.how === 'owner' ? 'You chose' : m.tried && m.tried.shown ? 'Real people chose' : m.by === OWNER ? (m.chosen ? 'You chose' : 'You wrote') : m.sheet ? 'The team found' : 'The team made', m.title] : ['You went on without', cap(thing(h, s.id))], /* stopped while real people were still deciding */
      now: about || (q && q.waiting ? (s.review ? 'Decide how to go on' : m && m.apart ? `See ${mine(m.apart.of)} taken apart` : s.beach ? 'See who hangs low' : `Read ${thing(h, s.id)}`) : q && q.trying ? (s.beach ? 'Ask a few people' : q.side ? (h.tries.get(q.trying).how === 'measure' ? 'Try the ideas once' : 'Show them to real people') : 'Try the idea once') : next.why === 'later' ? `Again ${onDay(next.next, today)}` : s.name),
      on: ['Your turn', 'you'], next: ['The team', s.name], to: ['team', m ? m.id : (h.tries.last(s.id) || {}).round],
    });
  });
  /* A test goes on until it has its answer, also when the owner took the step that tests out. */
  if (testAt < 0 && (active || at === 'win')) testing();
  if (at === 'growth') stations.push({ id: 'growth', by: 'team', state: 'now', now: about });
  if (at === 'more') stations.push({ id: 'more', by: 'you', state: 'now', now: 'Plug in the next step' });
  if (!stations.some(s => s.state === 'now')) Object.assign(stations[1], { state: 'now', now: about || stations[1].now });

  return stations.map(s => {
    const [tag, title] = s.state === 'now' ? [turn, closed ? 'This is how far it got' : s.now] : s.state === 'on' ? [s.on[0], s.now] : s[s.state];
    return {
      id: s.id, pic: s.id === 'more' ? 'plus' : stepPic(s.id), by: s.by, state: s.state, tag, tone: s.state === 'now' ? tone : s.state === 'on' ? s.on[1] : '', title,
      to: s.state === 'done' || (s.state === 'on' && s.id === 'people') ? s.to.filter(Boolean) : null,
    };
  });
}

/** Whose turn it is, for the list of businesses: you, live (a test runs), paused, closed or ''. Like everything in
    that list it has to stay true while the business is closed, so it leaves out what one day changes. */
export function turnOf(h) {
  if (!appState(h).agreedAt) return 'you';
  const now = flowView(h).find(s => s.state === 'now');
  return { Paused: 'paused', Closed: 'closed' }[now.tag] ?? now.tone;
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
const titled = (h, step, title) => (thing(h, step) === quoted(title) ? thing(h, step) : `${thing(h, step)}: ${quoted(title)}`);
const madeThing = (h, id) => { const m = h.store.get('made', id); return m ? thisThing(h, m) : 'what the team made'; };
/* What the owner did with the steps. */
const ACTS = { plugged: 'plugged in', unplugged: 'took out', moved: 'moved', set: 'changed', replaced: 'switched to' };

/* Events that tell the owner something, in words. The rest stay in the full log. */
const EVENTS = {
  'pve.created': () => ({ text: 'You agreed on the plan' }),
  'pve.changed': () => ({ text: 'You agreed on a new version of the plan' }),
  'wish.found': (h, e) => ({ text: `${{ heard: 'Customers told you that they want this', seen: 'The numbers show that customers want this', no: 'You found out that customers don’t want this' }[e.data.known]}: ${quoted(bare(e.data.text))}`, detail: e.data.source ? stop(e.data.source) : '', to: ['plan'] }),
  'edge.set': (h, e) => (e.data.instead ? { text: `You wrote down what others don’t see: ${quoted(bare(e.data.instead))}`, detail: `Most people think ${quoted(bare(e.data.most))}.`, to: ['plan'] } : { text: 'You took out what others don’t see', to: ['plan'] }),
  'edge.found': (h, e) => {
    const { which, is, corner, source } = e.data, [most, it] = [e.data.most, e.data.instead].map(x => quoted(bare(x))), detail = source ? stop(source) : '';
    if (is === 'guess') return { text: which === 'others' ? `Nobody knows after all whether most people think ${most}` : `Nobody knows after all whether it is so that ${it}` };
    if (corner === 'edge') return { text: `You have an edge: ${it}`, detail: `${which === 'others' ? 'Most people do think otherwise.' : 'What people did shows it.'} ${detail}`.trim(), tone: 'good' };
    if (which === 'others') return is === 'yes' ? { text: `Most people do think ${most}`, detail } : { text: `Most people see it your way: ${it}`, detail: `${detail} So everybody can do the same.`.trim(), tone: 'bad' };
    return is === 'yes' ? { text: `You found out that it is so: ${it}`, detail, tone: 'good' } : { text: `You found out that it isn’t so: ${it}`, detail, tone: 'bad' };
  },
  'edge.heard': (h, e) => ({ text: `Somebody sees it too: ${quoted(e.data.text)}` }),
  'agent.added': (h, e) => ({ text: `You added ${called(h, e.subject)}, an agent from outside`, to: ['team'] }),
  'agent.seated': (h, e) => ({ text: `${called(h, e.subject)} ${e.data.status !== 'active' ? 'waits for a place on the team' : (h.agent(e.subject) || {}).outside ? 'got a place on the team' : 'is back on the team'}` }),
  'agent.changed': (h, e) => ({ suspended: { text: `You took ${called(h, e.subject)} off the team` }, active: { text: `You brought ${called(h, e.subject)} back` } }[e.data.status]
    || (e.data.changed && e.data.changed.includes('outside') ? { text: `You changed how ${called(h, e.subject)} takes part` } : null)),
  'meeting.excused': (h, e) => ({ text: `The team went on without ${called(h, e.data.agent)}`, detail: `In the meeting about ${quoted(low(meetingView(h, e.subject).title))}.`, to: ['team', e.subject] }),
  'meeting.decided': (h, e) => {
    const m = meetingView(h, e.subject);
    const to = ['team', e.subject];
    if (!m.chosen) return { text: `The team met about ${quoted(low(m.title))} and didn’t go ahead`, detail: m.decided, tone: 'bad', to };
    if (m.kind === 'make') { const { work } = h.meeting.get(e.subject); return { text: work.subject === PIT_STOP ? `The team held a pit stop: ${quoted(m.chosen)}` : work.subject === APART ? `The team took ${mine(h.made.get(h.meeting.get(e.subject).decision.work.id).apart.of)} apart` : `The team ${[LEVERAGE, BEACH].includes(work.subject) ? 'found' : 'made'} ${titled(h, work.subject, m.chosen)}`, detail: m.decided, to: ['team', h.meeting.get(e.subject).decision.work.id] }; }
    const pick = m.proposals.find(p => p.chosen);
    if (m.kind === 'experiment') return { text: `The team chose a test: “${m.chosen}”`, detail: m.decided, to };
    if (m.kind === 'analysis') return { text: `${m.title}: the team decided`, detail: pick.text, to };
    return { text: `${m.title}: the team decided`, detail: m.decided, to };
  },
  'meeting.tried': (h, e) => {
    const { decision, work } = h.meeting.get(e.subject), exp = work.kind === 'experiment' && decision.work ? h.experiments.get(decision.work.id) : null;
    return exp ? { text: `The team chose a test: “${exp.title}”`, detail: LITTLE, to: ['tests', exp.id] } : decision && decision.failed ? { text: `The team met about ${quoted(low(workTitle(h, work.kind, work.subject)))} and couldn’t go ahead`, detail: plain(h, decision.why), tone: 'bad', to: ['team', e.subject] } : null;
  },
  'meeting.taught': (h, e) => (e.data.said ? { text: 'The team wrote down what it learned', detail: meetingView(h, e.subject).taught.map(stop).join(' '), to: ['team', e.subject] } : null),
  'try.started': (h, e) => {
    const t = h.tries.get(e.subject), n = e.data.versions, held = e.data.held;
    return {
      text: t.kind === 'spend' ? `The team spends a little on ${plural(n, 'idea')}, side by side` : t.how === 'measure' ? `The team found ${plural(n, 'idea')} to try` : `The team made ${plural(n, 'version')} of ${thing(h, t.subject)} to try with real people`,
      detail: `Little can be lost with ${n > 1 ? 'them' : 'it'}, so nobody voted.${held ? ` ${held === 1 ? 'One was' : `${held} were`} held back.` : ''}`, to: ['team', t.round],
    };
  },
  'try.filled': (h, e) => {
    if (!e.data.done) return null;
    const t = h.tries.get(e.subject), own = Object.entries(e.data.did).filter(([id]) => id !== 'now');
    return { text: t.how === 'measure' ? 'You filled in what you measured' : t.kind === 'spend' ? 'You filled in what came in' : `You filled in what people did with ${thing(h, t.subject)}`, detail: own.map(([id, x]) => `${quoted(h.tries.title(t, id))}: ${h.tries.didText(t, x)}.`).join(' '), to: ['team', t.round] };
  },
  'try.left': (h, e) => ({ text: `You left ${quoted(h.tries.title(h.tries.get(e.subject), e.data.version))} out` }),
  'try.let_in': (h, e) => ({ text: `You let ${quoted(h.tries.title(h.tries.get(e.subject), e.data.version))} in, which was held back` }),
  'try.again': (h, e) => ({ text: `You asked for other versions of ${thing(h, e.data.subject)}`, detail: `“${e.data.note}”` }),
  'try.ended': (h, e) => {
    const t = h.tries.get(e.subject), { how, title } = e.data, it = t.kind === 'spend' ? 'the money that was spent' : thing(h, t.subject), mine = e.actor === OWNER, detail = tidy(h, h.tries.says({ ...t, end: { ...t.end, how } }, { you: true }));
    if (how === 'held') return { text: `${t.how === 'count' ? 'Real people chose' : 'It works:'} ${quoted(title)}`, detail, tone: 'good', to: ['team', t.end.made || t.round] };
    if (how === 'owner') return { text: `You chose ${quoted(title)} before people had decided`, to: ['team', t.end.made] };
    if (how === 'stopped') return { text: `${mine ? 'You stopped trying' : 'Nobody tries'} ${t.kind === 'spend' ? 'what the money went to' : t.how === 'measure' ? 'these ideas' : `these versions of ${it}`}${mine ? '' : ' any more'}`, detail: t.end.note && t.end.by !== SYSTEM ? `“${t.end.note}”` : plain(h, t.end.note || ''), to: ['team', t.round] };
    return { text: how === 'refused' ? 'Nobody may spend this money today' : t.how === 'measure' ? 'None of these ideas held' : t.kind === 'spend' ? 'Nothing that money went to earned it back' : `No version of ${it} stood out`, detail, to: ['team', t.round] };
  },
  'experiment.again': (h, e) => { const exp = h.experiments.get(e.subject); return { text: `${quoted(exp.variants.find(v => v.id === e.data.leads).name)} did best in ${expName(h, e.subject)}, and goes once more`, detail: 'That can be luck, so other people decide now.', to: ['tests', e.subject] }; },
  'meeting.voided': (h, e) => {
    const m = meetingView(h, e.subject);
    return e.data.replaced || e.data.changed || m.chosen ? null : { text: `A meeting ended without a decision: ${low(m.title)}`, detail: m.decided, tone: 'bad', to: ['team', e.subject] };
  },
  'approval.requested': (h, e) => (e.data.type === 'launch' ? { text: `The team asked you to start ${expName(h, e.data.subject)}` } : null),
  'approval.approved': (h, e) => ({ launch: { text: `You started ${expName(h, e.data.subject)}`, to: ['tests', e.data.subject] }, made: { text: `You said yes to ${madeThing(h, e.data.subject)}`, to: ['team', e.data.subject] } }[e.data.type]),
  'approval.rejected': (h, e) => (['launch', 'made'].includes(e.data.type) ? { text: `You sent ${e.data.type === 'made' ? madeThing(h, e.data.subject) : expName(h, e.data.subject)} back to the team`, detail: e.data.note ? `“${e.data.note}”` : '' } : null),
  'made.saved': (h, e) => {
    if (e.actor !== OWNER) return null;
    const { apart } = h.made.get(e.subject), to = ['team', e.subject];
    if (apart) return { text: e.data.chosen ? `You took ${mine(apart.of)} apart` : `You changed what the team learns from ${mine(apart.of)}`, to };
    return { text: `You ${e.data.chosen ? 'chose' : 'wrote'} ${titled(h, e.data.step, e.data.title)}`, to };
  },
  'made.looked_up': (h, e) => ({ text: `Claude looked up ${e.data.name} on the web`, detail: e.data.facts ? `It found ${plural(e.data.facts, 'fact')} with a page to show for ${e.data.facts === 1 ? 'it' : 'them'}.` : 'It found nothing with a page to show for it.' }),
  'made.learned': (h, e) => ({ text: `${{ heard: 'People told you that this is true', seen: 'The numbers show that this is true', wrong: 'You found out that this isn’t true' }[e.data.known]}: ${quoted(bare(e.data.text))}`, detail: e.data.source ? stop(e.data.source) : '', tone: e.data.known === 'wrong' ? 'bad' : '', to: ['team', e.subject] }),
  'made.tried': (h, e) => { const m = h.made.get(e.subject); return { text: `You tried ${quoted(m.title)}, and it ${e.data.held ? 'holds' : 'doesn’t hold'}`, detail: `${judge(m.sheet.measure, e.data.before, e.data.after).text}${!m.sheet.belief ? '' : e.data.held ? ` That shows it is so: ${stop(quoted(bare(m.sheet.belief.instead)))}` : ` So most people were right: ${stop(quoted(bare(m.sheet.belief.most)))}`}`, tone: e.data.held ? 'good' : 'bad', to: ['team', e.subject] }; },
  'made.decided': (h, e) => ({
    text: e.actor === OWNER ? { go_on: 'You decided at the pit stop to go on', change: 'You changed the plan at the pit stop', stop: 'You decided at the pit stop to stop' }[e.data.what] : 'The team went on after a pit stop',
    detail: e.actor === OWNER && e.data.what !== e.data.advice ? `The team advised you to ${ADVICE[e.data.advice]}.` : '', to: ['team', e.subject],
  }),
  'made.worth': (h, e) => {
    const s = e.data.saves, currency = h.policy().currency;
    return { text: `You found out what ${quoted(h.made.get(e.subject).title)} is worth to people`, detail: s.worth === 0 ? 'They have no other use for what they get back, so it saves them nothing yet.' : `${backText(s)}${s.worth ? `, worth ${worthText(s, currency)} to them` : ''}. ${stop(s.source)}`, tone: s.worth === 0 ? 'bad' : 'good', to: ['team', e.subject] };
  },
  'made.asked': (h, e) => {
    const xs = e.data.groups, one = xs.length === 1, m = h.made.get(e.subject);
    return { text: one && m.focus ? `You filled in how it goes with ${quoted(xs[0].name)}` : one ? `You asked people in ${quoted(xs[0].name)}` : `You asked people in ${xs.length} groups`, detail: xs.map(x => `${one ? '' : `${quoted(x.name)}: `}${countsText(x)}.`).join(' '), to: ['team', e.subject] };
  },
  'made.landed': (h, e) => ({ text: `Your beachhead is ${quoted(e.data.group)}`, detail: e.data.by === OWNER ? 'You picked this group.' : 'What people did there decided it.', tone: 'good', to: ['team', e.subject] }),
  'made.missed': (h, e) => ({ text: 'No group hangs low enough', detail: h.workflow.has('beachhead') ? 'The team looks for other people, with what you found out.' : '', tone: 'bad', to: ['team', e.subject] }),
  'made.won': (h, e) => ({ text: `You captured ${quoted(e.data.group)}`, detail: e.data.by === OWNER ? 'You said so yourself.' : e.data.seen ? 'Everybody there who needs this comes to you.' : 'Enough of them pay, and it earns money.', tone: 'good', to: ['team', e.subject] }),
  'made.narrowed': (h, e) => ({ text: e.data.group === e.data.was ? `You wrote down what ${quoted(e.data.group)} all need` : `You made your beachhead smaller: ${quoted(e.data.group)}`, detail: e.data.same ? `They all need this: ${stop(low(e.data.same))}` : '', to: ['team', e.subject] }),
  'made.needs': (h, e) => {
    const { group, side, what, known, was, said, first } = e.data, whom = quoted(group), it = { job: `what ${whom} want to get done`, pains: `what bothers ${whom}`, gains: `what ${whom} hope for` }[side];
    return {
      text: known === 'wrong' ? `You found out that this isn’t so for ${whom}` : known === 'guess' ? `It is a guess again ${it}` : was ? `${whom} need something else than the team thought` : `You found out ${it}${first && side !== 'job' ? ' most' : ''}`,
      detail: `${stop(quoted(bare(what)))}${was ? ` And not ${stop(quoted(bare(was)))}` : ''}${said ? ` ${known === 'seen' ? 'You saw it' : 'They said'}: ${stop(quoted(bare(said)))}` : ''}`,
      tone: known === 'wrong' || was ? 'bad' : known === 'guess' ? '' : 'good', to: ['team', e.subject],
    };
  },
  'made.alone': (h, e) => ({ text: `You are the only one${e.data.only ? ` in ${low(e.data.only)}` : ''}`, detail: 'Nobody is left who needs this and goes somewhere else.', tone: 'good', to: ['team', e.subject] }),
  'made.next': (h, e) => ({ text: 'There is somebody next after all', detail: 'The team looks for them.', to: ['team', e.subject] }),
  'made.skipped': (h, e) => (h.made.get(e.subject).beach ? null : { text: `You went on with ${quoted(h.made.get(e.subject).title)} without trying it`, to: ['team', e.subject] }),
  'made.sent_back': (h, e) => ({ text: `You sent ${madeThing(h, e.subject)} back to the team`, detail: `“${e.data.note}”` }),
  'made.dropped': (h, e) => ({ text: `You put ${madeThing(h, e.subject)} aside` }),
  'experiment.blocked': (h, e) => ({ text: `${expName(h, e.subject)} was held back by the rules for starting`, detail: e.data.blocks.map(b => plain(h, b)).join(' '), tone: 'bad', to: ['tests', e.subject] }),
  'experiment.launched': (h, e) => ({ text: e.actor === OWNER ? `${expName(h, e.subject)} goes on` : `The team started ${expName(h, e.subject)}`, to: ['tests', e.subject] }),
  'experiment.paused': (h, e) => ({ text: `${expName(h, e.subject)} was paused` }),
  'experiment.stopped': (h, e) => ({ text: e.actor === OWNER ? `You ended ${expName(h, e.subject)}` : `${expName(h, e.subject)} was stopped for safety`, detail: e.actor === OWNER ? '' : plain(h, e.data.reason), tone: e.actor === OWNER ? '' : 'bad', to: ['tests', e.subject] }),
  'experiment.concluded': (h, e) => ({ text: `${expName(h, e.subject)} is finished`, detail: `${resultText(h, h.experiments.get(e.subject))}${shownBy(h, h.experiments.get(e.subject))}`, tone: 'good', to: ['tests', e.subject] }),
  'experiment.undecided': (h, e) => ({ text: `${expName(h, e.subject)} ended without an answer`, detail: plain(h, e.data.reason), to: ['tests', e.subject] }),
  'experiment.adopted': (h, e) => ({ text: `Everyone gets version ${e.data.version} of ${expName(h, e.subject)} now`, to: ['tests', e.subject] }),
  'task.completed': (h, e) => {
    const t = h.tasks.get(e.subject), [c] = t.checks || [], found = c && t.title.startsWith('Check: ') && h.pve.resolve(c.ref);
    return found ? { text: `You checked ${quoted(bare(found.item.text))}: it ${c.result === 'pass' ? 'holds' : 'doesn’t hold'}`, detail: stop(c.evidence), tone: c.result === 'pass' ? 'good' : 'bad', to: ['plan'] } : { text: `You finished ${titleOf(h, 'task', e.subject)}` };
  },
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
  'project.closed': (h, e) => ({ text: 'You closed the project', detail: e.data.note ? `“${e.data.note}”` : '', to: ['docs', (h.documents.latest('final') || {}).id] }),
  /* The other documents come with something that is told here already. */
  'document.made': (h, e) => { const d = e.data.kind === 'progress' && !e.data.again && h.documents.get(e.subject); return d && !d.late ? { text: 'A progress report is ready', detail: `${stop(d.title)}${d.about && d.about !== d.project ? ` ${stop(d.about)}` : ''}`, to: ['docs', d.id] } : null; },
};
/* One act of the owner can log several events: this says nothing new when one of those came with it. */
const TOGETHER = {
  'experiment.launched': ['approval.approved'], 'approval.approved': ['made.decided'], 'approval.rejected': ['experiment.stopped', 'made.decided'], 'experiment.paused': ['harness.stopped'],
  'harness.stopped': ['made.decided', 'project.closed'], 'try.filled': ['try.ended'], 'pve.changed': ['made.decided', 'wish.found', 'edge.set'],
};

/** What happened, newest first: [{ at, text, detail, tone, to: [tab, id] }]. */
export function story(h, { limit = 60 } = {}) {
  const events = h.store.events({ limit: -1 });
  const at = new Set(events.map(e => `${e.type} ${e.at}`));
  const back = new Set(events.filter(e => e.type === 'agent.changed' && e.data.status === 'active').map(e => `${e.subject} ${e.at}`));
  const out = [];
  let joined = [], acts = [], undone = 0;
  /* Arranging the steps takes several taps: that is one thing that happened. */
  const arranged = () => {
    if (!acts.length) return;
    const did = new Map();
    for (const e of [...acts].reverse()) did.set(e.data.what, [...new Set([...(did.get(e.data.what) || []), `“${e.data.name}”`])]);
    const said = [...did].map(([what, names]) => `You ${ACTS[what]} ${and(names)}`);
    out.push({ at: acts[0].at, text: said.length > 1 ? 'You changed the steps' : said[0], ...(said.length > 1 ? { detail: `${said.join('. ')}.` } : {}) });
    acts = [];
  };
  for (const e of events) {
    if (e.type === 'workflow.changed') {
      if (e.data.what === 'undone') undone += 1;
      else if (undone) undone -= 1;
      else acts.push(e);
      continue;
    }
    if (e.type === 'agent.added' && !e.data.outside) { joined.unshift(called(h, e.subject)); joined.at = e.at; continue; }
    if (joined.length) { out.push({ at: joined.at, text: `${joined.length === 1 ? 'An agent' : `${cap(plural(joined.length, 'agent'))}`} joined the team: ${and(joined)}`, to: ['team'] }); joined = []; }
    if (out.length >= limit) break;
    if ((TOGETHER[e.type] || []).some(type => at.has(`${type} ${e.at}`))) continue;
    if (e.type === 'agent.seated' && back.has(`${e.subject} ${e.at}`)) continue; /* the owner brought it back */
    const said = EVENTS[e.type] && EVENTS[e.type](h, e);
    if (!said) continue;
    arranged();
    const last = out[out.length - 1];
    if (last && last.text === said.text && !said.detail) continue; /* two sources, one act */
    out.push({ at: e.at, ...said });
  }
  arranged();
  return out.slice(0, limit);
}
