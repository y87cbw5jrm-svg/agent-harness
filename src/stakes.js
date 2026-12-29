/* What is at stake says how a decision is taken. This isn't a step of the workflow: it is part of every decision in which
   somebody can lose something, whatever step it belongs to.

   Small stakes: nobody has to know beforehand what will work. The versions of several agents run side by side, real people
   see them, and what these people do decides (tries.js, and quick tests in experiments.js). Most may fail, because each
   costs little, and one that hits can bring a lot.
   High stakes: the team judges first, and it judges what happens when it goes wrong instead of how likely that is. It looks
   for a smaller way to find out before anything else. The loss is the owner's, so the owner decides, whatever the team's
   level is.

   The stakes are what can be lost, and not how important something is: "does anybody want this?" is an important question
   that costs next to nothing to ask. They are small only when all four are true:
   1. the most it can cost is known, and the owner can miss that even if every try fails;
   2. it can be undone;
   3. the loss is the business's own, and not its customers' or somebody else's;
   4. what it did shows soon.
   No agent gets to say that its own idea is small. It says what can be lost, the harness works out the rest, every other agent
   looks for a danger, and one who sees one is enough. In doubt the stakes are high.

   How much the owner can miss in all is a limit in the plan, like "to_lose <= 200", so only the owner changes it. A plan
   without that limit has no such total, and then everything is decided in a meeting beforehand.

   The idea is convex tinkering: many small tries with a loss that is known and a gain that is open. It comes from Nassim
   Nicholas Taleb, Antifragile (2012) and Skin in the Game (2018); the words and the rules here are our own. */
import { need, clean, list, money as cashText, plural, sentence, timeText } from './util.js';

/** The names of the limits in the plan: what the owner can miss in all, and their own hours a week for it. */
export const TO_LOSE = 'to_lose';
export const TRY_HOURS = 'try_hours';
/** The most days until it shows what something did, for small stakes. */
export const SOON = 14;
/** The part of what the owner can miss that one version may cost: so there is always enough for ten of them. */
export const SHARE = 0.1;
/** The owner's own hours a week for trying things out, when the plan doesn't say. */
export const HOURS = 8;

/** Who pays when it goes wrong. */
export const WHOSE = { us: 'the business itself', customers: 'customers', others: 'other people' };
/** What a danger says isn't true: which of the four. */
export const DANGERS = { lose: 'It can cost more than that.', undo: 'It can’t be undone.', whose: 'Somebody else pays for it.', soon: 'It doesn’t show in time.' };

/** What an agent fills in, for whoever has to ask it. */
export const STAKES_SHAPE = '{ money, hours, undo, whose, days, worst, smaller }';
export const STAKES_ASK = 'money: the most it can cost in all; hours: the owner’s own time; undo: how to go back to how it was, apart from money that is gone, or "" when that can’t be; '
  + 'whose: us, customers or others, whoever pays when it goes wrong; days: until it shows what it did; worst: what happens when it goes wrong; '
  + 'smaller: only when the stakes are high, why nothing smaller would show it';

/** An amount without needless cents: €20, or €2.50. */
export const cash = (x, currency = 'EUR') => cashText(x, currency, Number.isInteger(x) ? 0 : 2);
export const hoursText = hours => timeText(Math.round(hours * 60));

/** The most one version may cost, out of what the owner can miss in all. */
export const mostOf = total => Math.floor(total * SHARE * 100 + 1e-6) / 100;

const NEVER = /^(?:no|none|not|n\/a|never|nothing|nee|niet|impossible|(?:it )?(?:can['’]?t|cannot)(?: be(?: undone)?)?)[.!]?$/i;

/** What is at stake in one version, checked. known: what the harness knows by itself: money, hours and days (at least), free
    (it costs no money, whatever anybody says), and run: the days a test would take to be sure, which it needn't be when the
    stakes are small, so up to there what somebody says about days says nothing. */
export function checkStakes(raw, known = {}) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), `Say what is at stake, as stakes: ${STAKES_SHAPE}. ${STAKES_ASK}.`);
  const number = (key, what) => {
    const n = raw[key] === '' || raw[key] == null ? NaN : Number(raw[key]);
    need(Number.isFinite(n) && n >= 0, `stakes.${key} is a number, 0 or more: ${what}.`);
    return Math.round(n * 100) / 100;
  };
  const cost = number('money', 'the most it can cost in all, in money');
  need(!known.free || cost === 0, 'This test costs no money: stakes.money is 0. Something that costs money isn’t this first test.');
  const hours = number('hours', 'the owner’s own time it takes, in hours');
  const days = number('days', 'how many days until it shows what it did');
  need(days <= 3650, 'stakes.days is a number of days until it shows what it did, up to 3650.');
  need(raw.undo !== true, 'Say in stakes.undo how it is undone, in a few words, or "" when it can’t be.');
  const undo = clean(raw.undo, 200), whose = { ours: 'us', owner: 'us', we: 'us' }[clean(raw.whose, 20).toLowerCase()] || clean(raw.whose, 20).toLowerCase();
  need(whose in WHOSE, 'stakes.whose is who pays when it goes wrong: us, customers or others.');
  const worst = clean(raw.worst, 300), smaller = clean(raw.smaller, 300);
  need(worst, 'Say in stakes.worst what happens when it goes wrong, in one sentence.');
  return {
    money: Math.max(cost, known.money || 0), hours: Math.max(hours, known.hours || 0), undo: NEVER.test(undo) ? '' : undo, whose,
    days: known.run && days <= known.run ? known.days : Math.max(days, known.days || 0), worst, ...(smaller ? { smaller } : {}),
  };
}

/** Small or high? room: what the owner can miss, as in Tries.room. known.why: what makes it high that only the harness
    knows. why says which of the four aren't true, and is empty when the stakes are small. */
export function weigh(s, room, known = {}) {
  const why = [];
  if (room.most && s.money > room.left + 1e-9) why.push({ of: 'lose', is: 'left', money: s.money, left: room.left });
  else if (s.money > room.most + 1e-9) why.push({ of: 'lose', is: 'most', money: s.money, most: room.most });
  if (s.hours > room.hours + 1e-9) why.push({ of: 'lose', is: 'hours', hours: s.hours, most: room.hours });
  if (!s.undo) why.push({ of: 'undo' });
  if (s.whose !== 'us') why.push({ of: 'whose', whose: s.whose });
  if (s.days > SOON) why.push({ of: 'soon', days: s.days });
  for (const text of known.why || []) why.push({ of: 'known', text });
  return { small: !why.length, why };
}

/** Why the stakes are high, in sentences. you: for the owner. */
export function whyText(why, currency, { you = false } = {}) {
  const miss = you ? 'you can miss' : 'the owner can miss';
  return why.map(w => {
    if (w.is === 'most') return w.most ? `It can cost ${cash(w.money, currency)}, and one try may cost at most ${cash(w.most, currency)}.` : `It can cost ${cash(w.money, currency)}, and trying things out may cost no money.`;
    if (w.is === 'left') return `It can cost ${cash(w.money, currency)}, and ${w.left ? `${cash(w.left, currency)} is` : 'nothing is'} left of what ${miss}.`;
    if (w.is === 'hours') return `It takes ${hoursText(w.hours)} of ${you ? 'your' : 'the owner’s'} time, and there ${w.most === 1 ? 'is' : 'are'} ${hoursText(w.most)} a week for trying things out.`;
    if (w.of === 'undo') return 'It can’t be undone.';
    if (w.of === 'whose') return `When it goes wrong, ${w.whose === 'customers' ? (you ? 'your customers' : 'customers') : WHOSE[w.whose]} pay for it.`;
    if (w.of === 'soon') return `It takes ${plural(w.days, 'day')} before it shows what it did.`;
    if (w.of === 'danger') return `One of the team sees a danger: ${sentence(w.what)}`;
    return sentence(w.text);
  });
}

/** Why the owner decides on it, in sentences for the owner: what makes the stakes high, what happens when it goes wrong,
    and why nothing smaller would do. */
export function reasonsOf(s, why, currency) {
  return [
    `Too much can be lost with this for the team to decide it alone. ${whyText(why, currency, { you: true }).join(' ')}`,
    `When it goes wrong: ${sentence(s.worst)}`,
    ...(s.smaller ? [`Why nothing smaller would show it: ${sentence(s.smaller)}`] : []),
  ];
}

/** How what can be lost says who decides, for an owner who wants to know how it works. */
export function stakesMethod() {
  return [
    'What can be lost says who decides. It is part of every step, and not a step of its own.', '',
    'Little can be lost when all four are true:',
    '1. You know the most it can cost, and you can miss that even if every try fails. One try may cost at most a tenth of what you can miss in all.',
    '2. It can be undone.',
    '3. The loss is yours, and not your customers’ or somebody else’s.',
    `4. It shows within ${plural(SOON, 'day')} what it did.`,
    'Then nobody has to know beforehand what works. What several agents made goes to real people side by side, and what these people do decides. Most of it may fail, because each costs little, and one that hits can bring a lot. The best one goes a second time, to other people, because the first time can be luck.', '',
    'When one of the four isn’t true, much can be lost. Then the team judges beforehand, on what happens when it goes wrong and not on how likely that is. It looks first for something smaller that shows the same. You decide, because the loss is yours.',
    'Every agent looks for a danger in what the others made, and one who sees one is enough.', '',
    'The idea is convex tinkering: many small tries, with a loss that is known and a gain that is open. It comes from Antifragile (2012) and Skin in the Game (2018), by Nassim Nicholas Taleb. The words and the rules here are our own.',
  ].join('\n');
}

/** The four answers as rows, for a screen, a report or a document: [what, answer, whether it is small there]. */
export function stakesRows(s, why, currency, { you = false } = {}) {
  const not = of => (why || []).some(w => w.of === of || (w.of === 'danger' && w.which === of));
  return [
    ['Costs at most', s.money ? `${cash(s.money, currency)}${s.hours ? ` and ${hoursText(s.hours)}` : ''}` : s.hours ? `${hoursText(s.hours)}, and no money` : 'Nothing', !not('lose')],
    ['To undo it', s.undo ? sentence(s.undo) : 'It can’t be undone.', !not('undo')],
    ['Whose loss', s.whose === 'us' ? (you ? 'Yours' : 'The business’s own') : s.whose === 'customers' ? (you ? 'Your customers’' : 'Customers’') : 'Other people’s', !not('whose')],
    ['It shows', `Within ${plural(Math.max(1, Math.ceil(s.days)), 'day')}`, !not('soon')],
  ];
}

/** The same in one line, for whoever judges it. */
export function stakesText(s, currency) {
  return `At most ${cash(s.money, currency)} and ${hoursText(s.hours)}. ${s.undo ? `Undone: ${sentence(s.undo)}` : 'It can’t be undone.'} Who pays when it goes wrong: ${WHOSE[s.whose]}. It shows within ${plural(Math.max(1, Math.ceil(s.days)), 'day')}. When it goes wrong: ${sentence(s.worst)}${s.smaller ? ` Why nothing smaller would do: ${sentence(s.smaller)}` : ''}`;
}

/** The most careful answers of two agents that drafted the same thing. */
export function careful(a, b) {
  if (!a || !b) return a || b;
  const rank = ['us', 'others', 'customers'];
  return {
    money: Math.max(a.money, b.money), hours: Math.max(a.hours, b.hours), undo: a.undo && b.undo ? a.undo : '',
    whose: rank.indexOf(a.whose) >= rank.indexOf(b.whose) ? a.whose : b.whose, days: Math.max(a.days, b.days),
    worst: a.worst.length >= b.worst.length ? a.worst : b.worst, ...(a.smaller || b.smaller ? { smaller: a.smaller || b.smaller } : {}),
  };
}

/** The dangers one agent sees, checked: [{ item, which, what }]. which: the one of the four that isn't true. That
    something may not work is no danger: finding that out is what trying it is for. */
export function checkDangers(raw, ids) {
  const given = list(raw), out = [];
  for (const x of given) {
    need(x && typeof x === 'object', 'Each danger is { item, which, what }.');
    const item = x.item == null || x.item === '' ? (ids.length === 1 ? ids[0] : '') : String(x.item);
    need(ids.includes(item), `"${item}" isn’t a draft here. The drafts: ${ids.join(', ')}.`);
    need(!out.some(o => o.item === item), `One danger for each draft: the worst you see in ${item}.`);
    const which = clean(x.which, 20).toLowerCase(), what = clean(x.what, 300);
    need(which in DANGERS, `A danger says which of the four isn’t true: ${Object.keys(DANGERS).join(', ')}. That it may not work is no danger: trying it is how to find out.`);
    need(what, 'Say what would happen, and to whom, in one sentence.');
    out.push({ item, which, what });
  }
  return out;
}
