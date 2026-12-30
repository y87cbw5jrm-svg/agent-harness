/* Taking a business apart: what it really changes for people, what does the work, which parts it would fall
   over without, and what is only there out of habit. It can be a business that exists, somebody else's or the
   owner's own, an idea nobody has started yet, or a business model. It is a step the owner can plug in
   (workflow.js), and in the app somebody can do it before there is a business at all. Nothing else needs it.

   It goes the way you take a machine apart to learn from it: lay out every part, take them out one at a time,
   and see what happens. The parts are the nine of the business model (model.js), so what was taken apart can lie
   next to a model of one's own. What is left when everything loose is gone is one sentence: what it comes down
   to. From there anybody can put it together again in their own way.

   Nobody sees everything of somebody else's business. So every part says how anyone knows it: found on a page
   that is named, said by the owner, seen in the owner's own numbers, or a guess. Only what has a page counts as
   found, an amount nobody knows stays open, and the harness does the sums, never an agent. Taking a business
   apart is for learning how it works: its name, its texts and its pictures stay theirs. */
import { need, clean, list, and } from './util.js';
import { EVERY, SOURCES, VALUE, checkSaves, low, savesText, sourceOf } from './leverage.js';
import { BLOCKS, EACH_EVERY, MAX_ROWS, MODEL_GROUPS, SHAPES, amountText, blockOf, checkMusts, checkRows, idIn, leftText, needText, perIn, sameWords, sumsOf, takes } from './model.js';

/** The step of the workflow that does it. */
export const APART = 'apart';

export const AIM = 'What does it really change for people, what does the work, and which parts would it fall over without?';

/** What can be taken apart. ask: what to fill in. look: it is looked up on the web unless somebody says no,
    because everything about it is public already. Words about an idea go to a search engine only on a yes. */
export const KINDS = {
  business: { name: 'An existing business', what: 'Somebody else’s, or your own.', ask: 'Which business?', look: true,
    how: 'Take it as it is now. What it does counts, and not what it says about itself.' },
  idea: { name: 'A business idea', what: 'One that nobody has started yet.', ask: 'What is the idea?',
    how: 'Nobody does this yet, as far as the idea says. Describe each part the way it would have to be for the idea to work. Where the idea says nothing about a part, say that first: a gap that is seen is worth more than a nice guess.' },
  model: { name: 'A business model', what: 'A way to earn, like a subscription or a marketplace.', ask: 'Which business model?',
    how: 'Take it the way most businesses work that earn like this, and name one as an example where that helps. What holds for all of them matters most.' },
  ours: { name: 'This business', what: 'The plan as it is, with the real numbers.',
    how: 'Take the business as it is now. What the numbers don’t show is a guess, also when the plan says it. Look hardest at what the team does only because it was in the plan, or because everybody does it.' },
};
/** What a step without a subject takes apart. */
export const ANY = 'What people use most now instead of this business';

/** What to look for in each of the nine parts. A model of one's own asks how it could be (model.js), and this
    asks how it is. */
export const LOOK = {
  people: 'Who pays, and who uses it? Who tried it and left, and who never comes?',
  value: 'What do they really get back, and is that what the business says it sells?',
  channels: 'How do they hear of it, and what happens between that and paying?',
  contact: 'Who or what do they deal with, and why do they stay, or leave?',
  income: 'Who pays for what, when and how much, and who doesn’t pay at all?',
  needs: 'What does it have that somebody else doesn’t: people, machines, a place, a name, knowledge?',
  work: 'What has to go right every day, and who does that?',
  partners: 'Which part do others do, what do they get for it, and what if they stop?',
  costs: 'What costs it most, and does that grow with every customer?',
};

/** What to look for on the web, for whoever may look it up. */
export const LOOK_FOR = {
  business: 'Look up how this business works: what it sells and to whom, what it costs people, how they find it, get it and stop with it, what it has and what it does itself, who does a part of it, what it spends most on, what it earns, and what people say who left or complain. Its own pages tell how it wants to be seen, so look at others too: newspapers, yearly reports, people who used it.',
  idea: 'Look up whether somebody does this already, or tried it, and what became of that: who it was, for whom, at what price, what went well and what went wrong. Look up too what the people who need this do now, and what that costs them.',
  model: 'Look up how businesses do that earn this way: what people pay, what it costs the business, what goes wrong with it, and why some of them stopped. Take a few that many people know as examples.',
};

/** What happens when a part is taken out. */
export const HOLDS = {
  falls: { name: 'It falls over without it', what: 'This part holds the others up.' },
  worse: { name: 'It gets worse without it', what: 'This part helps, but the others still stand.' },
  same: { name: 'Nobody would miss it', what: 'This part is there out of habit, or for show.' },
};
/** The most parts that can hold it up: when everything is needed, nothing was taken apart. */
export const MAX_BEARS = 5;

/** What to do with a piece of it when putting it together again. */
export const USE = {
  keep: { name: 'Keep', what: 'What works here too.' },
  change: { name: 'Change', what: 'What has to be different for your own people, or with what you have already.' },
  leave: { name: 'Leave out', what: 'What nobody would miss, or what only works for them.' },
};

/** How anyone knows a part. */
export const SURE = ['found', 'said', 'seen', 'guess'];

/** The sides from which somebody can start: the people, the work and the money. */
export const SIDES = Object.keys(MODEL_GROUPS);

/** Questions that help to put it together again in another way. */
export const REBUILD = [
  'Which people does it leave out, or treat badly?',
  'What is there already that could do the part that costs it most?',
  'What does it do only because it is big, old or well known?',
  'What if the people who use it did a part of it themselves, and liked that?',
  'What would it look like if somebody started it today, without any money?',
  'What did it see in the beginning that most people thought was wrong? And now that everybody sees that, what do they get wrong today?',
];

export const MAX_FACTS = 14;
export const MAX_USE = 6;
export const APART_MUSTS = { min: 1, max: 4 };
/** How many businesses the team can learn from at the same time. */
export const MAX_APART = 3;

const cap = text => text[0].toUpperCase() + text.slice(1);
const bare = text => String(text).replace(/\.$/, '');
export const partName = id => (BLOCKS.find(b => b.id === id) || { name: id }).name;
/* The nine parts in the middle of a sentence. */
export const SHORT = {
  people: 'the people it is for', value: 'what they get back', channels: 'the way it reaches them', contact: 'the contact afterwards', income: 'what they pay',
  needs: 'what it runs on', work: 'the work itself', partners: 'the others who do a part', costs: 'what it spends its money on',
};

/* ---- what is taken apart ---- */

/** The address of a website without what comes before and after it: boxful.example. '' when it isn't one. */
export function siteOf(text) {
  const typed = clean(text, 300).replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/^[^/]+/, x => x.toLowerCase());
  try {
    const u = new URL(`https://${typed}`);
    return /^[^.\s]+(?:\.[^.\s]+)+$/.test(u.hostname) && !/[\s@]/.test(typed) ? typed : '';
  } catch { return ''; }
}

/** What somebody wants to take apart, checked: { kind, text, site, more, look }. text: the name of a business, or
    the idea or the model in their words. more: what they know about it or want to find out. That stays with the
    agents and never goes to a search engine. look: whether to look it up on the web. */
export function checkSubject(raw) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'Say what to take apart: { kind, text, site, more, look }.');
  const kind = idIn(raw.kind, KINDS) || (clean(raw.kind) ? '' : 'business');
  need(kind, `kind is one of: ${Object.keys(KINDS).join(', ')}.`);
  if (kind === 'ours') return { kind, text: '', site: '', more: clean(raw.more, 1000), look: false };
  const text = clean(raw.text, kind === 'business' ? 120 : 2000), typed = kind === 'business' ? clean(raw.site, 300) : '', site = siteOf(typed);
  need(text, { business: 'Say which business it is.', idea: 'Say what the idea is.', model: 'Say which business model it is.' }[kind]);
  need(!typed || site, `“${typed.slice(0, 60)}” isn’t the address of a website, like example.com. You can leave it empty.`);
  return { kind, text, site, more: clean(raw.more, 1000), look: raw.look == null ? KINDS[kind].look === true : raw.look === true };
}

/** Whether two of those are about the same thing. */
export const sameSubject = (a, b) => !!a && !!b && a.kind === b.kind && sameWords(a.text, b.text) && (a.site || '') === (b.site || '');

/** What is taken apart, in full, for whoever does it. says: whose words come after it. */
export function subjectText(of, says = 'The owner says about it') {
  if (!of) return `${ANY}: say which business or habit that is.`;
  const more = of.more ? ` ${says}: ${of.more}` : '';
  if (of.kind === 'ours') return `This business, as it is now.${more}`;
  return `${KINDS[of.kind].name}: ${of.text}${of.site ? ` (${of.site})` : ''}${/[.!?]$/.test(of.text) && !of.site ? '' : '.'}${more}`;
}

/** What is taken apart, in a few words: a business by its name, and an idea or a model by how it starts. */
export function subjectName(of, { you = false } = {}) {
  if (!of || of.kind === 'ours') return of ? (you ? 'your business' : 'this business') : low(ANY);
  if (of.kind === 'business') return of.text;
  return `the ${of.kind === 'idea' ? 'idea' : 'business model'} “${startOf(of)}”`;
}
/** What the team's meeting on it is about. */
export const questionOf = of => (!of ? 'What do people use most now instead of this business, and what can this business learn from that?'
  : of.kind === 'ours' ? 'What holds this business up, and what can it do without?' : `What holds ${subjectName(of)} up, and what can this business learn from it?`);
/** How an idea or a model starts, in the words it was told in. */
export function startOf(of) {
  const first = of.text.split(/[.!?\n]/)[0].trim() || of.text;
  return first.length > 60 ? `${first.slice(0, 58).replace(/\s+\S*$/, '')}…` : first;
}

/* ---- what was found about it ---- */

/** The address of a page, tidied: only http and https, and nothing in it that follows who reads it. */
export function pageAt(text) {
  try {
    const u = new URL(clean(text, 1000));
    if (!/^https?:$/.test(u.protocol) || u.username || u.password || !u.hostname.includes('.')) return '';
    u.hash = '';
    for (const k of [...u.searchParams.keys()]) if (/^(?:utm_\w+|gclid|fbclid|msclkid)$/i.test(k)) u.searchParams.delete(k);
    return u.href;
  } catch { return ''; }
}
/** The website a page is on. */
export const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const placed = (url, query) => { const u = new URL(url); return `${hostOf(url)}${u.pathname.replace(/\/+$/, '').toLowerCase()}${query ? u.search : ''}`; };

const asFact = x => { const block = blockOf(x.about); return { about: block ? block.id : '', text: clean(x.text, 300) }; };
const numbered = facts => facts.slice(0, MAX_FACTS).map((x, i) => ({ n: i + 1, ...x }));

/** What a look-up on the web brought: { which, facts, hints }. raw is the answer, and pages are the ones the search
    really found: [{ url, title }]. A fact counts only when its page is one of those, because an address can be made
    up. What has no page is kept as a hint, and rests on nothing but memory. */
export function readLookup(raw, pages) {
  const found = list(pages).map(p => ({ url: pageAt(p && p.url), title: clean(p && p.title, 120) })).filter(p => p.url);
  const at = url => { const u = pageAt(url); return u && (found.find(p => placed(p.url, true) === placed(u, true)) || found.find(p => placed(p.url) === placed(u))); };
  const facts = [], hints = [];
  for (const x of list(raw && raw.facts)) {
    if (!x || typeof x !== 'object' || !clean(x.text)) continue;
    const page = at(x.url), fact = asFact(x);
    if (!page) hints.push(fact.text);
    else if (!facts.some(y => sameWords(y.text, fact.text))) facts.push({ ...fact, url: page.url, title: page.title || hostOf(page.url) });
  }
  return { which: clean(raw && raw.which, 200), facts: numbered(facts), hints: hints.slice(0, 6) };
}

/** What an agent found by itself, checked: every fact has the page it was read on. */
export function checkFacts(raw) {
  return numbered(list(raw).filter(x => x != null && x !== '').map(x => {
    need(typeof x === 'object' && !Array.isArray(x), 'Every fact is { text, url }, with the page where you read it.');
    const fact = asFact(x), url = pageAt(x.url);
    need(fact.text, 'Say what each fact is, in one sentence.');
    need(url, `Give the page where you read “${fact.text.slice(0, 80)}”, in url, with https:// before it. What has no page is a guess, and no fact.`);
    return { ...fact, url, title: clean(x.title, 120) || hostOf(url) };
  }));
}

/** The facts as text for an agent, each by its number. */
export const factText = f => `[${f.n}] ${f.about ? `(${low(partName(f.about))}) ` : ''}${f.text} (${hostOf(f.url)})`;

/** What a look-up brought, for an agent that takes it apart. look: what readLookup gave, or null. */
export const foundText = look => (!look ? 'Nothing was looked up about it, so what you know comes from memory and may be old: all of it is a guess.'
  : [look.facts.length ? `What was found about it on the web, each with its page:\n${look.facts.map(factText).join('\n')}` : 'It was looked up on the web, and nothing was found with a page to show for it.',
    look.hints.length ? `Said by the search without a page to show for it, so no more than a guess:\n${look.hints.map(x => `- ${x}`).join('\n')}` : ''].filter(Boolean).join('\n'));

/* ---- checking what came out ---- */

/* A source that only says that nobody knows, or the number of a fact that isn't there. */
const GUESSED = /^[\W\d]{0,6}$|^\W*(?:(?:an?|my|our|own|rough|educated|een|mijn|eigen|ruwe)\s+)*(?:guess|guesses|estimate|estimates|estimated|estimation|assumption|assumed|memory|experience|schatting|geschat|gok|aanname|inschatting|ervaring)\W*$/i;
const numbersIn = x => [...new Set(list(x).flatMap(y => String(y ?? '').match(/\d+/g) || []).map(Number))];

/** What somebody made of it, checked:
      of                         what was taken apart
      core                       what it comes down to, in one sentence
      before, after, saves       what it changes for people, and the opportunity cost that saves them (leverage.js)
      uses                       what does the work that was there already, from the leverage map
      shape, per, income, each, fixed, currency    how it earns, and its sums (model.js)
      about                      the nine parts: { part, holds, without, known, facts, source }
      must                       what it rests on: { text, part, find }
      use                        what to keep, change or leave out: { what, text }
      facts                      what was found, each with its page: { n, about, text, url, title }
    An agent says all of it, says where every number comes from, and tells the parts that hold it up from the
    ones it can do without. The owner may leave anything open. of: what the owner wants taken apart. facts: what
    the harness looked up about it, and then nothing else counts as found. Without those, whoever takes it apart
    says what it is and brings the pages. */
export function checkApart(raw, { owner = false, of = null, facts = null, currency = 'EUR' } = {}) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'What was taken apart comes with apart: { of, core, before, after, saves, uses, shape, per, income, each, fixed, about, must, use, facts }.');
  const subject = of || checkSubject(raw.of);
  const found = facts || checkFacts(raw.facts);
  const fact = n => found.find(f => f.n === n);

  const core = clean(raw.core, 200);
  need(core || owner, 'core says in one sentence what it comes down to: what is left when you take away everything it can do without.');
  const before = clean(raw.before, 60), after = clean(raw.after, 60);
  need(owner ? !before === !after : before && after && before.toLowerCase() !== after.toLowerCase(), 'Say what it changes for people, in a few words each: before, like “Deciding every evening”, and after, like “Dinner is at the door”.');
  /* A source can be the number of a fact, or the page it was read on: then that page is where it comes from. */
  const cited = x => { const t = clean(String(x ?? ''), 300), n = (/^\W*(?:facts?\W*)?\[(\d{1,2})\]/i.exec(t) || /^\W*(?:facts?)?\W*(\d{1,2})(?:[\W\d]|and)*$/i.exec(t) || [])[1]; return fact(Number(n)) || found.find(f => f.title === t) || null; };
  const from = x => (cited(x) ? cited(x).title : x);
  const s = raw.saves, open = owner && (!s || !['what', 'use', 'amount', 'worth'].some(k => s[k] != null && s[k] !== ''));
  need(open || (s && typeof s === 'object'), 'saves says what people get back from it, because that is what they really pay for: { what, use, amount, every, worth, source }.');
  const saves = open ? null : checkSaves({ ...s, source: from(s.source) }, { owner });
  const uses = [...new Set(list(raw.uses).map(x => { const k = clean(x, 60).toLowerCase(); return (SOURCES.find(y => y.id === k || y.name.toLowerCase() === k) || {}).id; }).filter(Boolean))].slice(0, 4);

  const shape = idIn(raw.shape, SHAPES), per = perIn(raw.per);
  need(shape || (owner && !clean(raw.shape)), `shape says how it earns. It is one of: ${Object.keys(SHAPES).join(', ')}.`);
  const code = clean(raw.currency, 3).toUpperCase(), cur = /^[A-Z]{3}$/.test(code) ? code : currency;
  /* The page goes along through the check as a mark, and comes back with its name. An amount without a page is a
     guess, also when somebody remembers where it was. Only the owner's own plan and numbers are no guess. */
  const rows = (key, every, says) => checkRows({ [key]: list(raw[key]).map(x => (x && cited(x.source) ? { ...x, source: `#${cited(x.source).n}` } : x)) }, key, every, says, { owner })
    .map(x => {
      const f = fact(Number((/^#(\d+)$/.exec(x.source) || [])[1])), was = list(raw[key]).find(y => y && clean(y.what, 80) === x.what && clean(y.source, 300) === x.source);
      need(owner || f || x.amount === null || !GUESSED.test(x.source), `The amount of “${x.what}” is a guess, and the harness does no sums with those. Leave it null, or say where somebody can read it.`);
      return f ? { ...x, source: f.title, fact: f.n } : x.amount !== null && x.source && (owner ? was && was.guess === true : subject.kind !== 'ours') ? { ...x, guess: true } : x;
    });
  const income = rows('income', EVERY, `what one ${per} pays`), each = rows('each', EACH_EVERY, `what one ${per} costs`), fixed = rows('fixed', EVERY, 'what it costs anyway');
  need(owner || income.length, `income says what one ${per} pays, a line for each thing: [{ what, amount, every, source }]. Leave an amount null while nobody knows it.`);
  need(owner || each.length || fixed.length, `Every business costs something: say what one ${per} costs in each, and what it costs anyway in fixed. Leave an amount null while nobody knows it.`);

  const given = list(raw.about), named = given.some(x => x && blockOf(x.part));
  const about = BLOCKS.map((b, i) => {
    const x = (named ? given.find(y => y && blockOf(y.part) === b) : given.length === BLOCKS.length && given[i]) || {};
    const holds = idIn(x.holds, HOLDS), without = clean(x.without, 240);
    need(owner || holds, `Take out “${b.name}” and say what happens: holds is ${Object.keys(HOLDS).join(', ')}.`);
    need(owner || without, `Say what would happen without “${b.name}”, in without.`);
    const facts = numbersIn(x.facts).filter(fact), source = clean(x.source, 300), says = clean(x.known, 10).toLowerCase();
    /* What was found has a page, and only the owner's own business shows in the owner's numbers. An agent can only
       say that the owner said it when there are words of the owner to go by. */
    const known = facts.length ? 'found' : says === 'said' && (owner || subject.kind !== 'business' || subject.more) ? 'said' : says === 'seen' && subject.kind === 'ours' && source ? 'seen' : 'guess';
    return { part: b.id, holds, without, known, ...(facts.length ? { facts } : {}), ...(known === 'seen' ? { source } : {}) };
  });
  const bears = about.filter(x => x.holds === 'falls').length;
  need(owner || bears, 'Something holds it up. Say which part it falls over without: holds: "falls".');
  need(owner || bears <= MAX_BEARS, `You say it falls over without ${bears} of its nine parts. Then nobody sees which ones matter. Take each of them out again, and keep the ${MAX_BEARS} at most that really hold it up.`);

  const must = checkMusts(raw.must, { owner });
  need(must.length <= APART_MUSTS.max, `At most ${APART_MUSTS.max} things it rests on: only what would sink it.`);
  need(owner || must.length >= APART_MUSTS.min, 'must says what it rests on: what has to stay true for it to go on, the most important first: [{ text, part, find }].');
  const use = list(raw.use).filter(x => x && typeof x === 'object' && (clean(x.text) || clean(x.what))).map(x => {
    const what = idIn(x.what, USE), text = clean(x.text, 240);
    need(what, `What to do with each piece is one of: ${Object.keys(USE).join(', ')}.`);
    need(text, 'Say which piece it is, and why.');
    return { what, text };
  }).filter((x, i, all) => all.findIndex(y => sameWords(x.text, y.text)) === i);
  need(use.length <= MAX_USE, `At most ${MAX_USE} pieces in use: only what somebody can do something with.`);
  need(owner || (use.some(x => x.what === 'keep') && use.some(x => x.what !== 'keep')), 'use says what somebody can do with it: at least one piece to keep, and one to change or to leave out: [{ what: "keep", text }].');

  return { of: subject, core, before, after, ...(saves ? { saves } : {}), uses, shape, per, currency: cur, income, each, fixed, about, must, use, facts: found };
}

/* ---- in words ---- */

/** The parts for which something happens when they are taken out, as you say them in a sentence. */
export const partsThat = (a, holds) => a.about.filter(x => x.holds === holds).map(x => SHORT[x.part]);
/** Whether anybody said of a part what happens without it. */
export const judged = a => a.about.some(x => x.holds);

/** How anyone knows a part. you: the owner reads it. */
export function sureText(a, x, { you = false } = {}) {
  if (x.known === 'found') return `Found on ${and([...new Set(x.facts.map(n => hostOf((a.facts.find(f => f.n === n) || {}).url)).filter(Boolean))])}`;
  return x.known === 'said' ? `${you ? 'You' : 'The owner'} said so` : x.known === 'seen' ? `The numbers show it: ${x.source}` : 'A guess';
}

/** What happens without a part, in one line. That is always a judgment, however well the part itself is known. */
export const withoutText = x => (x.holds ? `${HOLDS[x.holds].name}.${x.without ? ` ${cap(bare(x.without))}.` : ''}` : '');

/** Which part of what it is worth to people they pay for it, from 0 to 1, or null. */
export const shareOf = a => takes(a, a.saves);

/** What was taken apart, a line for each thing: [what, text]. The nine parts themselves are texts beside it.
    you: the owner reads it. */
export function apartLines(m, { you = false } = {}) {
  if (!m.apart) return [];
  const a = m.apart, sale = !sumsOf(a).again, share = shareOf(a);
  const rows = xs => xs.map(x => `${cap(x.what)}: ${amountText(x, a.currency, { sale })}${x.source ? ` (${x.guess ? 'a guess, based on: ' : ''}${x.source})` : ''}`).join('; ');
  const held = Object.keys(HOLDS).map(k => [HOLDS[k].name, partsThat(a, k)]).filter(([, names]) => names.length);
  return [
    ['Taken apart', `${cap(subjectName(a.of, { you }))}${a.of.site ? ` (${a.of.site})` : ''}`],
    ...(a.core ? [['What it comes down to', bare(a.core)]] : []),
    ...(a.before ? [['The change', `${a.before} → ${a.after}`]] : []),
    ...(a.saves ? [[VALUE.name, savesText(a.saves, a.currency, { you })]] : []),
    ['What does the work already', a.uses.map(id => sourceOf(id).name).join(', ') || 'Nothing we know of: it pays for what it runs on'],
    ...(a.shape ? [['How it earns', SHAPES[a.shape].name]] : []),
    ...(a.income.length ? [[`What one ${a.per} pays`, `${rows(a.income)}${share === null ? '' : `. That is about ${Math.max(1, Math.round(share * 100))}% of what it is worth to them`}`]] : []),
    ...(a.each.length ? [[`What one ${a.per} costs`, rows(a.each)]] : []),
    ...(a.income.length ? [['What is left of that', leftText({ ...a, fixed: [] }, a.currency)]] : []), /* what it costs anyway says nothing about one of them */
    ...(a.fixed.length ? [['What it costs anyway', rows(a.fixed)]] : []),
    ...(a.income.length ? [['When it pays for itself', needText(a)]] : []),
    ...held.map(([name, names]) => [name, cap(and(names))]),
    ...a.must.map((x, i) => [`It rests on, ${i + 1}`, `${bare(x.text)}${x.find ? `. To find out: ${x.find}` : ''}`]),
    ...Object.keys(USE).map(k => [USE[k].name, a.use.filter(x => x.what === k).map(x => bare(x.text)).join('; ')]).filter(([, text]) => text),
  ];
}

/** The same in two sentences, for whoever decides on it or builds on it. */
export function apartText({ apart: a }) {
  const bears = partsThat(a, 'falls'), loose = partsThat(a, 'same');
  return [a.core ? `What it comes down to: ${bare(a.core)}.` : '', bears.length ? `It falls over without ${and(bears)}.` : '', loose.length ? `Nobody would miss ${and(loose)}.` : ''].filter(Boolean).join(' ');
}

/** What to do with the pieces, in one line, for the steps that build on it. */
export const lessons = a => Object.keys(USE).map(k => [USE[k].name, a.use.filter(x => x.what === k).map(x => bare(x.text)).join('; ')]).filter(([, text]) => text).map(([name, text]) => `${name}: ${text}.`).join(' ');

/** The nine parts as they are, each with what happens without it and how anyone knows: [{ part, name, text, holds,
    without, known, sure }]. */
export const partsOf = (m, opts) => m.apart.about.map((x, i) => ({ ...x, name: m.parts[i].name, text: m.parts[i].text, sure: sureText(m.apart, x, opts) }));

/** All of it as text, for whoever reads it or takes it along. */
export const takenText = (m, opts) => [m.title, apartLines(m, opts).map(([what, text]) => `${what}: ${text}`).join('\n'),
  ...partsOf(m, opts).map(x => [x.name, x.text, `(${x.sure})`, withoutText(x)].filter(Boolean).join('\n')),
  ...(m.apart.facts.length ? [`What was found\n${m.apart.facts.map(f => `[${f.n}] ${f.text} ${f.title}: ${f.url}`).join('\n')}`] : [])].join('\n\n');

/** What to call a page, and the website it is on when its name doesn't say so already. A page without a title of its own
    goes by its address, so that two pages of one website don't have the same name. */
export function pageName({ url, title }) {
  const host = hostOf(url), name = title === host ? url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : title;
  return { name, on: name.startsWith(host) ? '' : host };
}
/** The pages it was found on, each once: [{ url, name, on }]. */
export const pagesOf = a => a.facts.filter((f, i, all) => all.findIndex(y => y.url === f.url) === i).map(f => ({ url: f.url, ...pageName(f) }));

/** How to take a business apart, as text for an agent or the command line. */
export function methodText() {
  const named = all => Object.entries(all).map(([id, x]) => `   - ${id}: ${x.name}. ${x.what}`);
  return [
    AIM,
    '', '1. The change. How was it for these people before, and how is it after? What do they get back, and what is the best other thing they do with that? That is what they really pay for, whatever the business says it sells.',
    '2. What does the work. Which energy, effort, attention or knowledge was there already, and costs it nothing to use? What does it pay for?',
    '3. The nine parts, as they are, and not as the business tells about itself:',
    ...Object.entries(MODEL_GROUPS).flatMap(([g, name]) => [`   ${name}:`, ...BLOCKS.filter(b => b.group === g).map(b => `   - ${b.id}, ${low(b.name)}: ${LOOK[b.id]}`)]),
    '4. Take every part out, one at a time, and see what happens to the others:', ...named(HOLDS),
    `   At most ${MAX_BEARS} parts hold it up. What everybody in the trade does is often only habit, so ask of each part who would notice.`,
    '5. The sums. What does one customer pay, what does one cost, and what does it cost anyway? The harness does the sums. An amount nobody knows stays open.',
    '6. What it rests on. What has to stay true for it to go on, and how can somebody find out whether it is true for them as well?',
    '7. What it comes down to: one sentence that leaves out everything it can do without.',
    '8. What to do with the pieces, for other people and with what is there already:', ...named(USE),
    '', 'To put it together again in another way:', ...REBUILD.map(x => `- ${x}`),
    '', 'Say how you know each part. What you read on a page has the address of that page. Everything else is a guess, also when it sounds right. This is for learning how a business works: its name, its texts and its pictures stay theirs, so never copy those. Write about the business, and never about private people.',
  ].join('\n');
}
export { MAX_ROWS };
