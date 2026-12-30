/* What this business sees about the problem that most people don't. A change is worth making when it helps people, and it
   is there for you to make when others leave it alone, because they think something about the problem that isn't so. So
   wherever this harness looks for the change to go for, in the plan and in every idea, it asks one question: what do most
   people think about this problem that you believe is wrong?

   The answer is a belief, and nobody can tell from the words whether it is an edge. Two things have to be found out:
   whether most people really think that, and whether they are wrong. That gives four corners:
   - they think so and it isn't so    an edge: you go for something nobody else goes for;
   - they think so and they are right finding out cost little, and nothing is built on it;
   - they see it the way you do       it can still help people, and everybody can do the same;
   - nobody has it right              what is really going on can be the edge.

   Where it comes from, in our own words and fitted to this harness: "Zero to One" by Peter Thiel with Blake Masters
   (Crown Business, 2014). A good business rests on something true that few people see, a secret, and the way to one goes
   past what everybody agrees on. People who felt it already gather around whoever says it out loud. That following looks
   like a cult, and one thing sets it apart: a cult is wrong about what others miss, and a good business is right. A secret
   wears off as others come to see it, so one small group is captured completely first, and the search goes on.

   The rest is this harness's own. A belief is words: in the plan (pve.js) and on the sheet of an idea (leverage.js). What
   was found out about it is kept here, by those words and apart from them, so that no plan and no agent can say of a
   belief that it is so. What people do shows who is right: in the first test of an idea (made.js), next to each other
   (tries.js), in a test with visitors (experiments.js), or where the owner saw it. That people agree, or cheer, shows
   nothing. What many people did in a test with visitors counts for more than what somebody tried by hand, so a belief that
   held once is still put to that test. Of what the people say who see it too, only the words are kept, to speak to others
   like them. */
import { need, clean, sentence, OWNER } from './util.js';

/** The question, and what to ask whoever has no answer to it yet. */
export const ASK = 'What do most people think about this problem that you believe is wrong?';
export const WAYS_IN = [
  'What does everybody agree on here that nobody ever checks?',
  'What do people with this problem never say out loud, or not notice about themselves?',
  'What does everybody pass by because it seems too small or too odd to matter?',
];
/** What comes after it: the change that follows when it is so. */
export const THEN = 'If you are right, what would you change for them that nobody else does?';

/** The two things to find out. how: how to do that for nothing. ask: what the owner fills in with the answer. */
export const CHECKS = {
  others: {
    name: 'Do most people think that?', how: 'Ask five people who know this problem what they think about it, and don’t tell them first what you believe.',
    yes: 'Yes, most of them do', no: 'No, most of them see it my way', ask: 'Whom did you ask, and what did they say?',
  },
  so: {
    name: 'Are they wrong?', how: 'Look at what people do, in a test that goes another way when most people are right. That somebody agrees with you proves nothing.',
    yes: 'Yes, what people did shows it', no: 'No, it isn’t the way I thought', ask: 'What did people do?',
  },
};

/* What the owner writes down with it, on the command line. */
const FILL = { others: 'whom you asked, and what they said', so: 'what people did' };

/** Where a belief can end up. others: whether most people think otherwise. so: whether it is so. next: what follows. */
export const CORNERS = {
  edge: { others: 'yes', so: 'yes', name: 'Your edge', text: 'Most people don’t see it, and it is so.', next: 'Make everything from it, and begin with the people who felt it already. One day others see it too, so capture that first group completely, and look for the next thing most people get wrong.' },
  shared: { others: 'no', so: 'yes', name: 'True, but no edge', text: 'Most people see it too.', next: 'It can still help people, but everybody can do the same. What do these same people get wrong?' },
  wrong: { others: 'yes', so: 'no', name: 'Most people were right', text: 'It isn’t so.', next: 'Build nothing on it. Finding out cost you little. What else does everybody agree on here?' },
  nobody: { others: 'no', so: 'no', name: 'Nobody has it right', text: 'It isn’t so, and most people thought the same as you.', next: 'What is really going on can be your edge. What explains what people did?' },
};

/** For whoever writes a belief down for somebody else to judge. */
export const METHOD = [
  'Start from what everybody agrees on about this problem, and ask of each of those things whether it is so.',
  'Don’t disagree to be different. Write down what you saw that doesn’t fit what most people think.',
  'When most people would nod at it, it says nothing new. When people have argued about it for years, it is one side of an old argument. Neither is a belief to build on.',
  'There has to be a test that can go against you. What nobody can ever find out is no use.',
  'When you see nothing that others don’t, say so. The change can still help people, but then everybody can make it.',
];

const LONG = 200, MORE = 400;
/** How long it stays likely that others don't see it yet. After that the owner asks around again. */
export const WEARS = 90 * 86400000;
/** How many things people said are kept. */
export const MAX_SAID = 12;
export const BELIEF_SHAPE = 'belief: { most, instead, saw, who, test }';
const WORDS = ['most', 'instead', 'saw', 'who', 'test'];

const line = (x, max) => clean(x, max).replace(/\s+/g, ' '), bare = text => text.replace(/[.!]+$/, '');
const same = text => String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Whether two beliefs say the same, apart from capitals and punctuation. Why, who and how to find out can differ. */
export const sameBelief = (a, b) => !!a && !!b && same(a.most) === same(b.most) && same(a.instead) === same(b.instead);
/** Only the words of a belief, without what is known about it. */
export const wordsOf = b => Object.fromEntries(WORDS.filter(k => b[k]).map(k => [k, b[k]]));

/** A belief, checked: most (what most people think about the problem), instead (what is so, by whoever writes this down),
    saw (what they saw that doesn't fit what most people think), who (the people who feel it already, and think they are the
    only ones) and test (what people do when it is so, and what you see when most people are right). The owner can leave
    out the last three. null: nobody says anything here that others don't see. */
export function checkBelief(raw, { owner = false } = {}) {
  if (raw == null || raw === '') return null;
  need(typeof raw === 'object' && !Array.isArray(raw), `What others don’t see comes as ${BELIEF_SHAPE}, or as null when there is nothing.`);
  const [most, instead, who] = ['most', 'instead', 'who'].map(k => bare(line(raw[k], LONG))), [saw, test] = ['saw', 'test'].map(k => line(raw[k], MORE));
  if (![most, instead, saw, who, test].some(Boolean)) return null;
  need(most, owner ? 'Say what most people think about this problem.' : 'Say in belief.most what most people think about this problem, the way they would say it themselves.');
  need(instead, owner ? 'Say what you believe instead.' : 'Say in belief.instead how it really is, by what you saw.');
  need(same(most) !== same(instead), 'What most people think and what you believe are the same, so there is nothing others don’t see.');
  need(owner || saw, 'Say in belief.saw what you saw that doesn’t fit what most people think. Without that it is only disagreeing.');
  need(owner || test, 'Say in belief.test what people do when it is so, and what you see when most people are right. Without that nobody can find out who is right.');
  return { most, instead, ...(saw ? { saw } : {}), ...(who ? { who } : {}), ...(test ? { test } : {}) };
}

/** The corner a belief is in, by what was found out: '' while that is still open. When most people see it too it is no
    edge, whatever a test shows. */
export const cornerOf = (others, so) => (so === 'no' ? (others === 'no' ? 'nobody' : 'wrong') : others === 'no' ? 'shared' : others === 'yes' && so === 'yes' ? 'edge' : '');
/** What it is called there. With one of the two still open, the name says no more than what was found out. */
export const cornerName = x => (x.corner === 'shared' && !x.so ? 'Others see it too' : x.corner === 'wrong' && !x.others ? 'It isn’t so' : x.corner ? CORNERS[x.corner].name : '');
/** The corners it can still end up in. */
export const cornersLeft = (others, so) => Object.keys(CORNERS).filter(k => (!others || CORNERS[k].others === others) && (!so || CORNERS[k].so === so));

export class Edge {
  constructor(h) { this.h = h; }

  /** What the owner found out about a belief, by its words; or null. */
  kept(b) { return this.h.store.all('belief').find(x => sameBelief(x, b)) || null; }

  /** What tests showed about a belief, oldest first: [{ is, title, text, at }], with where it comes from. */
  shows(b) {
    return [...this.h.made.shows(b), ...this.h.tries.shows(b), ...this.h.experiments.shows(b)].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0));
  }

  /** A belief with what is known about it: others and so, each { is, text, at } or null while nobody knows; corner; left,
      what there is still to find out; proof, everything that says whether it is so; said, what people who see it too said;
      and again, when it is time to ask whether others see it by now.
      Once it has shown in what people did, it stands: a change can fail for a reason of its own, so after that only the
      owner says that it isn't so, or a test with visitors when it had only held by hand. What many people did counts for
      more than what somebody tried, and what the owner says for more than what came before it.
      at: no more than was found out by then, for a document that is made afterwards. */
  of(b, at = '') {
    if (!b) return null;
    const then = x => (x && (!at || x.at <= at) ? x : null), r = this.kept(b) || {}, asked = then(r.others), own = then(r.so);
    const others = asked && asked.is !== 'guess' ? asked : null;
    const proof = [...(own && own.is !== 'guess' ? [{ ...own, by: OWNER }] : []), ...this.shows(b).filter(x => then(x) && (!own || x.at > own.at))];
    const many = proof.filter(x => x.test), best = many.length ? many : proof;
    const so = best.filter(x => x.is === 'yes').at(-1) || best.at(-1) || null, corner = cornerOf(others && others.is, so && so.is);
    return {
      ...wordsOf(b), others, so, corner, left: corner ? [] : ['others', 'so'].filter(k => !{ others, so }[k]), proof, said: (r.said || []).filter(then),
      ...(corner === 'edge' && Date.parse(at || this.h.now()) - Date.parse(others.at) > WEARS ? { again: true } : {}),
    };
  }

  /** The belief this business stands for now, or null: the one behind the change the team builds on, or else the plan's.
      One that turned out to be no edge makes room for the other, while that one still can be. from: 'plan', or the idea it
      comes from. at and plan: the one it stood for at that moment, with what the plan said then. */
  now({ at = '', plan = (this.h.pve.root() || {}).belief || null } = {}) {
    const m = this.h.made.idea(), idea = m && (!at || m.usedAt <= at) ? m : null, own = (idea && idea.sheet.belief) || null;
    if (!own || !plan || sameBelief(own, plan)) return own || plan ? { ...this.of({ ...plan, ...own }, at), from: plan ? 'plan' : idea.id } : null;
    const both = [{ ...this.of(own, at), from: idea.id }, { ...this.of(plan, at), from: 'plan' }];
    return both.find(x => !x.corner || x.corner === 'edge') || both[0];
  }

  /** The belief of now that a test with visitors can still show something about, or null: it can be an edge, and no such test
      showed it yet. */
  toTest() {
    const x = this.now();
    return x && (!x.corner || x.corner === 'edge') && !(x.so && x.so.test) ? x : null;
  }

  /** What runs now and can show who is right about a belief: an idea that waits for its first test, one of several that are
      tried side by side, or a test with visitors. { made, try or test: its id, title }, or null. */
  underWay(b) {
    const { made, tries, store } = this.h, idea = made.list({ status: 'trying' }).find(m => m.sheet && sameBelief(m.sheet.belief, b));
    if (idea) return { made: idea.id, title: idea.title };
    for (const t of tries.list({ open: true, kind: 'make' }).filter(x => x.how === 'measure')) {
      const id = (t.go ? t.go.ids : []).find(v => sameBelief(tries.version(t, v).draft.sheet.belief, b));
      if (id) return { try: t.id, title: tries.title(t, id) };
    }
    const e = store.all('experiment').find(x => x.sees && ['draft', 'awaiting_approval', 'running', 'paused'].includes(x.status) && sameBelief(x.sees, b));
    return e ? { test: e.id, title: e.title } : null;
  }

  /** The one somebody means: without a name the one of now, and otherwise that of the plan or of an idea. */
  about(from) {
    const b = !from ? this.now() : from === 'plan' ? (this.h.pve.root() || {}).belief : (this.h.made.get(from).sheet || {}).belief;
    need(b, from && from !== 'plan' ? `${from} doesn’t say what others don’t see.` : `The plan doesn’t say yet what others don’t see. ${ASK}`, 'conflict');
    return b;
  }

  /** Whether the owner believes this: what the plan says, or an idea in the owner's own words. Otherwise it comes with an
      idea of the team, or with one that Claude found. */
  own(from) { return from === 'plan' || (m => m.by === OWNER && !m.chosen)(this.h.made.get(from)); }

  /** Where the owner stands with a belief (x, from the plan or an idea), for the command line and the report: whose it is
      (own), where it comes from, its lines, what is known and whether that can still be luck, what follows, what to find
      out now and how to fill that in (find: [{ ask, command }]), and what shows by itself who is right. */
  standing(x, from) {
    const own = this.own(from), id = from === 'plan' ? '' : ` --id ${from}`, runs = this.underWay(x), at = runs && (!x.so || (runs.test && !x.so.test)) ? runs : null;
    return {
      own, source: from === 'plan' ? '' : `It comes from ${from}, “${this.h.made.get(from).title}”.`, lines: beliefLines(x, { you: own, found: true }), known: knownText(x, { you: own }), luck: byHand(x) ? BY_HAND : '', next: x.corner ? CORNERS[x.corner].next : '',
      find: [...x.left, ...(x.again ? ['others'] : [])].map(k => ({ ask: `${k === 'others' && x.again ? 'It is a while ago that you asked around. ' : ''}${CHECKS[k].name} ${CHECKS[k].how}`, command: `harness edge ${k} yes|no --source "${FILL[k]}"${id}` })),
      shows: at ? `${at.test ? `The test ${at.test}` : at.try ? `What is with real people in ${at.try}` : `The first test of ${at.made}`} shows ${x.so ? 'whether it holds for more people' : 'it'}: “${at.title}”.` : '',
      say: x.corner === 'edge' ? `harness edge heard "…"${id}` : '',
    };
  }

  /** Every belief there ever was, each with what is known about it. */
  all() {
    const out = [];
    for (const b of [(this.h.pve.root() || {}).belief, ...this.h.made.list().map(m => m.sheet && m.sheet.belief), ...this.h.store.all('belief')]) if (b && !out.some(x => sameBelief(x, b))) out.push(b);
    return out.map(b => this.of(b));
  }

  /** Whether to ask the owner for it: as long as nobody ever said anything about it, in the plan or in an idea. */
  asks() { return !this.all().length; }

  /** The ones that turned out not to be so: nobody starts from those again. */
  had() { return this.all().filter(x => x.so && x.so.is === 'no'); }

  /* ---- the owner ---- */

  /** The owner says what most people get wrong, in the plan; null takes it out. What was found out about it before is
      still known when the owner comes back to it. */
  set(actor, raw) {
    this.h.requireOwner(actor, 'Only the owner says what the business believes. An agent proposes it as a change to the plan.');
    const root = this.h.pve.root(), b = checkBelief(raw, { owner: true });
    need(root, 'There is no business PvE yet, and this is part of it. Make that first.', 'conflict');
    if (JSON.stringify(b) === JSON.stringify(root.belief || null)) return this.of(b);
    return this.h.store.tx(() => {
      this.h.pve.applyAll(OWNER, root.id, [{ op: 'set', field: 'belief', value: b }], b ? 'What others don’t see' : 'What others don’t see was taken out');
      this.h.log(OWNER, 'edge.set', root.id, b ? { most: b.most, instead: b.instead } : {});
      return this.of(b);
    });
  }

  /** What the owner found out. which: others (whether most people think that) or so (whether they are wrong). is: yes, no, or
      guess when nobody knows it after all. source: whom the owner asked and what they said, or what people did. from: the
      idea it is about, or the plan. */
  found(actor, which, { is, source, from } = {}) {
    this.h.requireOwner(actor, 'Only the owner says how it turned out: the owner asked people, or saw what they did.');
    need(Object.hasOwn(CHECKS, which ?? ''), 'Say what you found out: others (whether most people think that) or so (whether they are wrong).');
    need(['yes', 'no', 'guess'].includes(is), 'Say yes, no or guess (nobody knows it after all).');
    const text = clean(source, MORE), b = this.about(from);
    need(is === 'guess' || text, which === 'others' ? 'Say whom you asked, and what they said.' : 'Say what people did. That they agree with you proves nothing.');
    return this.h.store.tx(() => this.during([b], () => {
      this.keep(b, { [which]: { is, ...(text ? { text } : {}), at: this.h.now() } });
      const now = this.of(b);
      this.h.log(OWNER, 'edge.found', this.kept(b).id, { which, is, most: b.most, instead: b.instead, ...(text ? { source: text } : {}), ...(now.corner ? { corner: now.corner } : {}) });
      return now;
    }));
  }

  /** What somebody said who sees it too, in their own words. It says how to speak to others like them, and nothing about who
      is right. */
  heard(actor, text, { from } = {}) {
    this.h.requireOwner(actor, 'Only the owner says what people said.');
    const b = this.about(from), what = clean(text, LONG).replace(/^[“"']+|[”"']+$/g, '');
    need(what, 'Write down what they said, in their own words.');
    const had = (this.kept(b) || {}).said || [];
    need(!had.some(x => same(x.text) === same(what)), 'You wrote that down already.');
    return this.h.store.tx(() => {
      this.keep(b, { said: [...had, { text: what, at: this.h.now() }].slice(-MAX_SAID) });
      this.h.log(OWNER, 'edge.heard', this.kept(b).id, { text: what });
      return this.of(b);
    });
  }

  /** The owner takes one of those back. n: which one, from 0. */
  unheard(actor, n, { from } = {}) {
    this.h.requireOwner(actor, 'Only the owner says what people said.');
    const b = this.about(from), had = (this.kept(b) || {}).said || [];
    need(had[n], had.length ? `Pick one from 1 to ${had.length}.` : 'Nobody’s words are written down yet.');
    this.keep(b, { said: had.filter((_, i) => i !== n) });
    return this.of(b);
  }

  keep(b, change) {
    const r = this.kept(b), at = this.h.now(), id = r ? r.id : `belief-${this.h.store.next('belief')}`;
    this.h.store.put('belief', id, { ...(r || { id, most: b.most, instead: b.instead }), ...change }, at);
  }

  /** Does something that can show who is right about these beliefs. When one turns out not to be so, the team makes again
      what it made on it. */
  during(beliefs, change) {
    const own = beliefs.filter(Boolean), gone = b => (this.of(b).so || {}).is === 'no', was = own.map(gone), out = change();
    if (own.some((b, i) => !was[i] && gone(b))) this.h.made.rethink('What this was made on turned out not to be so.');
    return out;
  }

  /* ---- in words, for the team ---- */

  /** What a step of the workflow does with it; '' when there is nothing to say. */
  forStep(s) {
    const x = this.now(), had = s.sheet ? this.had() : [], open = x && !x.corner, edge = x && x.corner === 'edge';
    const gone = had.length ? `This turned out not to be so, so start from none of it again: ${had.map(b => `“${b.instead}”`).join('; ')}.` : '';
    if (!x) return gone;
    const says = `most people think “${x.most}”, and this business believes “${x.instead}”`;
    if (s.review) return `Hold what this business believes against the facts too: ${says}. ${knownText(x)} Does what people did show who is right, do others see it by now, and what else do most people get wrong here?`;
    if (s.sheet) return [
      !(open || edge) ? '' : `What others don’t see yet: ${says}.${x.saw ? ` Why: ${sentence(x.saw)}` : ''} ${knownText(x)} Start from it: when it is so, which change helps these people that nobody else makes, because they think otherwise?`,
      x.corner === 'shared' ? `“${x.instead}” is no edge, because most people see it too. What do they get wrong?` : '', gone,
    ].filter(Boolean).join(' ');
    if (!(open || edge)) return s.beach || s.model ? '' : x.corner === 'shared' ? `Most people see it too that “${x.instead}”, so don’t say that only this business does.` : `“${x.instead}” turned out not to be so, so nothing rests on it.`;
    const who = x.who ? ` (${x.who})` : '';
    if (s.beach) return `Look first at the people who feel already that “${x.instead}”, while everybody around them thinks “${x.most}”${who}. They want it most, they put up with what isn’t finished, and they tell others who feel the same.`;
    if (s.model) return `What others can’t copy by looking at this business is what it sees and they don’t: ${says}. ${open ? `${knownText(x)} So it is one of the things that have to be true. ` : ''}It wears off once others see it too, so the model has to get stronger with every customer.`;
    if (open) return `What this business believes: ${says}. ${knownText(x)} Make this from it, so that what people do with it helps to show who is right, and let nobody read it as a fact yet.`;
    return `This business has an edge: most people think “${x.most}”, and it turned out that “${x.instead}”${byHand(x) ? ', so far in what was tried by hand' : ''}. Make this from it. Speak first to the people who felt that already and thought they were the only ones${who}. Say what most people get wrong, so that they recognise themselves and come for that, and not for a feature. Whoever hasn’t noticed it yet reads what it does for them.${x.said.length ? ` What people who see it too say, in their own words: ${x.said.slice(-5).map(y => `“${y.text}”`).join('; ')}. Use their words, and make none up.` : ''}`;
  }

  /** The same for the team's next test: what nobody knows yet, or what only held by hand so far, is worth a test first. */
  forTest() {
    const x = this.toTest();
    if (!x) return '';
    return `${openText(x)}: most people think “${x.most}”, and this business believes “${x.instead}”. A test that shows it is worth more than one that makes something a little better: what runs now, or what follows from what most people think, against a version that follows from what this business believes. Mark that one with belief: true.`;
  }
}

/* ---- in words ---- */

/** What is known about a belief, in one or two sentences. you: the owner reads it. */
export function knownText(x, { you = false } = {}) {
  const { others, so, corner } = x;
  if (corner === 'edge') return `Most people think that, and they are wrong: this is ${you ? 'your' : 'an'} edge.`;
  if (corner === 'shared') return so ? 'It is so, and most people see it too, so it is no edge.' : 'Most people see it the same way, so it is no edge, whether it is so or not.';
  if (corner === 'wrong') return others ? 'Most people were right.' : 'It turned out not to be so.';
  if (corner === 'nobody') return 'It turned out not to be so, and most people thought the same. What is really going on can be the edge.';
  return others ? 'Most people do think that. Nobody knows yet whether they are wrong.' : so ? 'What people did shows that it is so. Nobody checked yet whether most people really think otherwise.' : 'Nobody checked yet whether most people think that, or whether they are wrong.';
}

/** Whether it only held in what the owner tried, so that luck can still play a part. */
export const byHand = x => !!x.so && x.so.is === 'yes' && !!(x.so.made || x.so.try);
export const BY_HAND = 'So far it held in what you tried yourself, so luck can play a part. A test with more people makes it surer.';
/** What a test with visitors can still show about it, for the team. */
export const openText = x => (byHand(x) ? 'This held when it was tried by hand, and nobody knows yet whether it holds for more people' : x.so ? 'The owner saw that this is so, and no test with visitors showed it yet' : 'Nobody knows yet who is right about this');

/** What the first test of an idea shows as well, for the owner who tries it. */
export const triesText = b => `It also shows who is right: most people think “${b.most}”, and this idea says “${b.instead}”.`;

/** How far anybody knows a belief, with the belief itself, in one line. */
export const edgeText = (x, more = {}) => `Most people think “${x.most}”, and ${more.you ? 'you believe' : 'this business believes'} “${x.instead}”. ${knownText(x, more)}${x.again ? ' That was found out a while ago, so ask around again whether others see it by now.' : ''}`;

/** A belief as lines: [what, text]. you: the owner reads it. found: also what was found out about it. */
export function beliefLines(x, { you = false, found = false } = {}) {
  if (!x) return [];
  const answer = (y, no) => `${y.is === 'yes' ? 'yes' : no}. ${sentence(y.text)}`;
  return [
    ['Most people think', x.most], [you ? 'You believe' : 'We believe', x.instead],
    ...(x.saw ? [[you ? 'Why you think so' : 'Why we think so', x.saw]] : []), ...(x.who ? [['Who feels it already', x.who]] : []), ...(x.test ? [['What shows who is right', x.test]] : []),
    ...(found && x.others ? [['Do most people think that', answer(x.others, 'no, they see it too')]] : []), ...(found && x.so ? [['Are they wrong', answer(x.so, 'no')]] : []),
  ];
}
