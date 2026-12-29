/* What people need, looked at from every side: what they want to get done, what bothers them about it, and what they
   hope for. Next to what bothers them stands what takes it away, and next to what they hope for what brings it: that
   is what the business gives. Where the two sides meet, it fits. A need is a change people want, away from the one
   and towards the other, and that change is what this harness calls value (leverage.js).

   Where it comes from, in our own words and fitted to this harness:
   - "Value Proposition Design" by Alexander Osterwalder, Yves Pigneur, Greg Bernarda and Alan Smith, designed by Trish
     Papadakos (Wiley, 2014): what people try to get done and what goes badly or well with it, in the order that
     matters to them; answer a few of those extremely well and leave the rest; and find out whether you see these
     people right before you find out whether your answer helps, because otherwise a no says nothing.
   - "Business Model Generation" by Alexander Osterwalder and Yves Pigneur (Wiley, 2010): look at it with the eyes of
     these people, and call them another group when they need something else.

   The rest is this harness's own. A need belongs to one small group (beachhead.js), because everybody in such a group
   needs the same. What the team writes about it is a guess, side by side, until people say it themselves or the owner
   sees it. When the job, what bothers them most or what they hope for most turns out to be something else, the team
   makes again what it made on that guess (made.js). What people say only tells what to make for them. Who comes first
   is still decided by what they do. */
import { need, clean, list, sentence } from './util.js';
import { low } from './leverage.js';
import { sameWords } from './model.js';

/** The three sides of a need. name, most and too: what each is called, the first of them and the others. gives: what
    the business puts next to it. ask: what to ask one of these people. dig: what to ask after that. what: what an
    agent writes there. */
export const NEED = {
  job: {
    name: 'What they want to get done', most: 'What they want to get done',
    ask: 'What did you do the last time this came up?', dig: 'When does it come up, how often, and who else has a say in it?',
    what: 'one thing, the way they say it, with when and where it comes up. Think of how they want to feel and how others see them too, and not only of the task itself',
  },
  pains: {
    name: 'What bothers them', most: 'What bothers them most', too: 'What bothers them too', gives: 'What takes it away',
    ask: 'What was the worst part of it?', dig: 'How long did it take, how often does it happen, what did it cost, and why is that?',
    what: 'what goes wrong or takes too much, what keeps them from starting, or what they are afraid of: before, during or after it. The worst first, and so exact that somebody can check it: how long, how often or how much',
  },
  gains: {
    name: 'What they hope for', most: 'What they hope for most', too: 'What they hope for too', gives: 'What brings it',
    ask: 'When do you say: that went well?', dig: 'How would you notice, and why does that matter to you?',
    what: 'what they can’t do without, what they count on, or what would surprise them, the way they would notice it. What matters most first. The opposite of what bothers them says nothing new',
  },
};

/** How anybody knows a side of a need. */
export const NEED_KNOWN = { guess: 'Still a guess', heard: 'They said so', seen: 'You saw it', wrong: 'It isn’t so' };

/** How to talk to these people, before anybody offers them something. */
export const TALK = [
  'Ask about the last time, and never whether they would use something. That only gets you a kind answer.',
  'Listen more than you talk, and ask why. What have they tried, made or paid for already?',
  'Only then tell them what you have. What they do counts for more than what they say.',
  'End with: who else runs into this?',
];

/** What can take away what bothers people, or bring what they hope for. */
export const GIVES = ['something new', 'something that simply works better', 'something made to fit them', 'work they don’t have to do any more', 'something that is a joy to use', 'something that shows who they are', 'a lower price', 'lower costs', 'less that can go wrong', 'something they couldn’t have before', 'something that is easier'];

/** How many things bother people, or how many they hope for: at most this many from the team, and this many once the
    owner adds what people said. */
export const MAX_EACH = 3;
export const MAX_FOUND = 5;
const LONG = 200, WORDS = 400;
export const NEED_SHAPE = 'need: { job, pains: [{ what, answer }], gains: [{ what, answer }] }';

const bare = text => String(text).replace(/[.!?]$/, '');
const short = (x, max = LONG) => bare(clean(x && typeof x === 'object' ? x.what : x, max));
const KINDS = ['pains', 'gains'];
const real = xs => xs.filter(x => x.known !== 'wrong');

/** The need of one small group, checked: { job, pains, gains }, with each of the pains and gains as { what, answer }.
    answer: what takes it away or brings it, or '' when the business leaves it alone. The first one counts most. null
    when the owner didn't fill anything in. */
export function checkNeed(raw, name, { owner = false } = {}) {
  const given = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  need(owner || given, `Look at what “${name}” need from every side: ${NEED_SHAPE}.`);
  if (!given) return null;
  const job = short(given.job), [pains, gains] = KINDS.map(k => list(given[k]).filter(x => short(x)).map(x => ({ what: short(x), answer: bare(clean(x.answer, LONG)) })));
  need(owner || job, `Say in need.job what “${name}” want to get done: ${NEED.job.what}.`);
  need(owner || pains.length, `Say in need.pains what bothers “${name}”: ${NEED.pains.what}.`);
  need(owner || gains.length, `Say in need.gains what “${name}” hope for: ${NEED.gains.what}.`);
  need(owner || pains[0].answer, !owner && `Say in need.pains[0].answer what takes away what bothers “${name}” most: “${pains[0].what}”. When nothing you give does that, this isn’t the group for it.`);
  for (const [k, xs] of [['pains', pains], ['gains', gains]]) need(xs.length <= (owner ? MAX_FOUND : MAX_EACH), `At most ${owner ? MAX_FOUND : MAX_EACH} in need.${k} of “${name}”: only what matters most to them.`);
  const all = [...pains, ...gains], twice = all.find((x, i) => all.findIndex(y => sameWords(x.what, y.what)) !== i);
  need(!twice, twice && `“${twice.what}” is there twice in what “${name}” need.`);
  return job || all.length ? { job, pains, gains } : null;
}

/** The need of a group as it is known now: { job, pains, gains }, each with known (guess, heard, seen or wrong), said
    (what people said, or what the owner saw), was (what the team thought, when it turned out to be something else) and
    own (the owner added it). raw: what stands on the sheet. found: what the owner found out about it, from learnNeed. */
export const needOf = (raw, found) => found || (raw && raw.job && raw.job.known ? raw : {
  job: { what: (raw && raw.job) || '', known: 'guess' },
  ...Object.fromEntries(KINDS.map(k => [k, ((raw && raw[k]) || []).map(x => ({ ...x, known: 'guess' }))])),
});

/** Whether anybody wrote anything down about it. */
export const hasNeed = n => !!(n && (n.job.what || n.pains.length || n.gains.length));

/** Which side somebody means: { kind, at }, from “job”, “pain-1” or “gain 2”. Without a number at is null: a new one. */
export function sideIn(value) {
  const [, word, n] = /^(job|pain|gain)s?(?:[\s-]*(\d+))?$/i.exec(clean(String(value ?? ''), 20)) || [];
  need(word, 'Say which side of the need you mean: job, pain-1, gain-1, and so on. Without a number, pain or gain adds a new one.');
  const kind = { job: 'job', pain: 'pains', gain: 'gains' }[word.toLowerCase()];
  return { kind, at: kind === 'job' ? 0 : n ? Number(n) - 1 : null };
}
/** The other way around: “pain-1”. */
export const sideName = ({ kind, at }) => (kind === 'job' ? 'job' : `${kind.slice(0, -1)}${at == null ? '' : `-${at + 1}`}`);

/** What the owner found out about one side of a need, worked into it. known: heard (they said so), seen (the owner saw
    it), wrong (it isn't so) or guess (nobody knows after all). text: what it is instead, or what it is when nobody
    wrote it down yet. said: what people said, or what the owner saw. first: it matters most to them. answer: what
    takes it away or brings it. What the team thought first stays with it, so that the owner can go back to that. */
export function learnNeed(now, side, { known, text, said, answer, first = false } = {}) {
  const { kind, at } = sideIn(side), what = short(text), words = clean(said, WORDS), put = answer === undefined ? null : bare(clean(answer, LONG));
  need(Object.hasOwn(NEED_KNOWN, known ?? ''), 'Say how you know it: heard (they said so), seen (you saw it), wrong (it isn’t so) or guess (nobody knows it yet).');
  const old = kind === 'job' ? now.job : at === null ? null : now[kind][at], many = kind === 'job' ? 1 : now[kind].length, { name } = NEED[kind];
  need(at === null || old, many ? `“${name}” has ${many}: pick ${many === 1 ? 'that one' : `from 1 to ${many}`}, or add a new one without a number.` : `Nobody wrote anything down under “${name}” yet: add it without a number.`);
  const empty = !old || !old.what;
  need(!empty || what, `Say what it is, the way they say it. This is about: ${low(name)}.`);
  need(kind !== 'job' || known !== 'wrong' || what, 'Say what they want to get done instead, the way they say it.');
  need(kind === 'job' || !what || !now[kind].some((x, i) => i !== at && sameWords(x.what, what)), `“${what}” is there already.`);
  need(at !== null || now[kind].length < MAX_FOUND, `${MAX_FOUND} is enough. Say of one of those that it isn’t so, or put this in its place.`);
  /* How it stood before anybody found something out. */
  const { was, own } = old || {}, team = was || (empty || own ? null : { what: old.what, ...(old.answer === undefined ? {} : { answer: old.answer }) });
  const other = !!what && !(old && sameWords(old.what, what)), back = !!team && sameWords(team.what, what || (old || {}).what || '');
  let next;
  if (known === 'guess' && !what) next = own ? null : { ...team, known };
  else next = {
    what: what || old.what, ...(kind === 'job' ? {} : { answer: put ?? (back ? team.answer : other ? '' : old.answer) }),
    known: known === 'wrong' && what ? 'heard' : known, ...(words ? { said: words } : !other && old && old.said && known !== 'guess' ? { said: old.said } : {}),
    ...(team ? (back ? {} : { was: team }) : { own: true }),
  };
  if (kind === 'job') return { ...now, job: next || { what: '', known: 'guess' } };
  const rest = now[kind].filter((_, i) => i !== at), place = at === null ? real(rest).length : at;
  /* What isn't so goes to the back, and what matters most to the front. */
  const all = !next ? rest : first && next.known !== 'wrong' ? [next, ...rest] : [...rest.slice(0, place), next, ...rest.slice(place)];
  return { ...now, [kind]: [...real(all), ...all.filter(x => x.known === 'wrong')] };
}

/** What comes first to find out about a need, while something is still a guess: { kind, at, what }, or null. First what
    they want to get done, then what bothers them most and what they hope for most, and then the rest: without the
    first of those the others don't matter. at is null, and what is '', when nobody wrote it down yet. */
export function firstUnknown(now) {
  const rows = (k, some) => real(now[k]).map((x, at) => ({ kind: k, at, ...x })).slice(...some), one = k => (real(now[k]).length ? rows(k, [0, 1]) : [{ kind: k, at: null, what: '', known: 'guess' }]);
  const x = [{ kind: 'job', at: 0, ...now.job }, ...one('pains'), ...one('gains'), ...rows('pains', [1]), ...rows('gains', [1])].find(y => !y.what || y.known === 'guess');
  return x ? { kind: x.kind, at: x.at, what: x.what } : null;
}
/** That with what to ask one of these people: { side, what, ask, dig }, or null when they said all of it. */
export function askFirst(now) {
  const x = firstUnknown(now);
  return x && { side: sideName(x), what: x.what, ask: NEED[x.kind].ask, dig: NEED[x.kind].dig };
}

/** How sure a need is as a whole: none (nobody wrote it down), guess (nobody asked), some, or known (what they want to
    get done, what bothers them most and what they hope for most all come from these people). */
export function sureOf(now) {
  if (!hasNeed(now)) return 'none';
  const top = [now.job, real(now.pains)[0], real(now.gains)[0]], sure = x => !!x && !!x.what && x.known !== 'guess';
  return top.every(sure) ? 'known' : [now.job, ...now.pains, ...now.gains].some(sure) ? 'some' : 'guess';
}
export const SURE = { none: 'Nobody wrote it down yet', guess: 'Still a guess', some: 'Partly known', known: 'You know it from them' };

/** What everything made for these people rests on: { job, pain, gain }, or null while nobody wrote any of it down. */
export function restsOn(now) {
  const rows = [['job', now.job], ['pain', real(now.pains)[0]], ['gain', real(now.gains)[0]]].filter(([, x]) => x && x.what);
  return rows.length ? Object.fromEntries(rows.map(([k, x]) => [k, x.what])) : null;
}
/** Whether one of those turned out to be something else than when something was made. What nobody had written down then
    changes nothing. */
export const turned = (then, now) => Object.entries(then || {}).some(([k, what]) => !sameWords(what, (now || {})[k] || ''));

/** What the owner found out about a group, for a new sheet with the same group on it. was: the need as it was known,
    from needOf. What people said leads, and what is new on the sheet comes after that as a guess. null when nobody
    found anything out. */
export function carriedNeed(raw, was) {
  const known = x => !!x && !!x.what && (x.known !== 'guess' || x.own), now = needOf(raw);
  if (!was || ![was.job, ...was.pains, ...was.gains].some(known)) return null;
  const merge = k => {
    const old = was[k].filter(known), at = x => now[k].find(y => sameWords(y.what, x.what));
    const all = [...old.map(x => ({ ...x, answer: (at(x) || {}).answer || x.answer })), ...now[k].filter(x => !old.some(y => sameWords(x.what, y.what) || (y.was && sameWords(x.what, y.was.what))))];
    return [...real(all).slice(0, MAX_FOUND), ...all.filter(x => x.known === 'wrong')];
  };
  return { job: known(was.job) ? was.job : now.job, pains: merge('pains'), gains: merge('gains') };
}

/* ---- in words ---- */

const cut = (text, max) => (text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')}…` : text);
/** How anybody knows it, on one line: “they said so: “…””. you: the owner reads it. words: at most so many characters
    of what people said, or 0 for none of it. */
export const needKnown = ({ known, said }, { you = false, words = WORDS } = {}) => `${low(known === 'seen' && !you ? 'The owner saw it' : NEED_KNOWN[known])}${said && words ? `: “${cut(bare(said), words)}”` : ''}`;

/** Whether what the team makes next has to answer it: it counts most, or it turned out otherwise, and nobody has an
    answer yet. Anything else without an answer is left alone. place: how many come before it. */
export const unanswered = (x, place) => !x.answer && (!place || !!x.was || !!x.own);
export const answerText = ({ kind, answer, open }) => (answer ? `${NEED[kind].gives}: ${low(answer)}` : open ? `${NEED[kind].gives} has to come from what the team makes next` : 'The business leaves this one alone for now');
const ISNT = { pains: 'They don’t mind this', gains: 'They don’t hope for this' };

/** A need row by row, what isn't so last: { side, kind, at, name, what, known, said, was, own, answer, open }. side: how
    to call it when the owner fills in what they found out. open: it has to be answered, and nobody has an answer. */
export const needRows = now => [
  { side: 'job', kind: 'job', at: 0, name: NEED.job.name, ...now.job },
  ...KINDS.flatMap(k => now[k].map((x, at) => ({ side: sideName({ kind: k, at }), kind: k, at, name: x.known === 'wrong' ? ISNT[k] : at ? NEED[k].too : NEED[k].most, open: x.known !== 'wrong' && unanswered(x, at), ...x }))),
].filter(x => x.what).sort((a, b) => (a.known === 'wrong') - (b.known === 'wrong'));

/** A need in lines: [what, text]. you: the owner reads it. sure: only what people said and what the owner saw.
    words: as in needKnown. */
export function needLines(now, { you = false, sure = false, words = WORDS } = {}) {
  const rows = needRows(now), wrong = rows.filter(x => x.known === 'wrong');
  return [
    ...rows.filter(x => x.known !== 'wrong' && (!sure || x.known !== 'guess')).map(x => [x.name, `${x.what} (${needKnown(x, { you, words })})${sure || x.kind === 'job' ? '' : `. ${answerText(x)}`}`]),
    ...(wrong.length ? [['What isn’t so', wrong.map(x => `${x.name}: “${x.what}”`).join('. ')]] : []),
  ];
}

/** The same in sentences, for whoever makes something for these people. */
export const needText = (now, how = {}) => needLines(now, how).map(([what, text]) => `${what}: ${sentence(low(text))}`).join(' ');

/** What counts most in it with its answers, and the rest in one line each, for the question to a meeting. What people
    said about it stands in what is known. */
export function needShort(now) {
  const rest = Object.fromEntries(KINDS.map(k => [k, real(now[k]).slice(1).filter(x => x.what)]));
  return [
    needText({ job: now.job, pains: real(now.pains).slice(0, 1), gains: real(now.gains).slice(0, 1) }, { words: 0 }),
    ...KINDS.filter(k => rest[k].length).map(k => `${NEED[k].too}: ${rest[k].map((x, i) => `“${x.what}”${unanswered(x, i + 1) ? ' (nobody has an answer to it yet)' : x.answer ? '' : ' (left alone for now)'}`).join('; ')}.`),
  ].filter(Boolean).join(' ');
}

/** What a pit stop or a document keeps of a need: { job, pain, gain }, each { what, known }, or null. */
export function needKept(now) {
  const rows = [['job', now.job], ['pain', real(now.pains)[0]], ['gain', real(now.gains)[0]]].filter(([, x]) => x && x.what);
  return rows.length ? Object.fromEntries(rows.map(([k, { what, known }]) => [k, { what, known }])) : null;
}
/** That in sentences. */
export const keptText = kept => (kept ? [['job', NEED.job.name], ['pain', NEED.pains.most], ['gain', NEED.gains.most]].filter(([k]) => kept[k]).map(([k, name]) => `${name}: ${low(kept[k].what)} (${needKnown(kept[k])}).`).join(' ') : '');

/** How to look at what a group needs, as lines for an agent or the command line. */
export const needMethod = () => [
  'What they need, from every side. Write it without thinking of what you make, and as if one of them says it:',
  ...Object.entries(NEED).map(([k, x]) => `- ${low(x.name)} (${k === 'job' ? 'job' : `${k}, one to three`}): ${x.what}.`),
  `- Then put next to it what this business gives (answer): what takes it away, or what brings it. That can be ${GIVES.slice(0, -1).join(', ')} or ${GIVES[GIVES.length - 1]}.`,
  '- Take away what bothers them most, and do that far better than anything they have now. Leave alone what you don’t do well: an answer to something nobody minds is worth nothing.',
  '- People who want to get something else done, or who mind something else, are another group. And whoever pays or decides isn’t always the one who uses it: then look at both, and say whose it is.',
  '- All of it is a guess until these people say it or somebody sees it. First find out whether they need this, and only then whether your answer helps: otherwise a no tells you nothing.',
];
