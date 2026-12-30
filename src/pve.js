/* The programme of requirements (PvE): the backbone every other part refers to.

   A PvE starts with the problem it solves and the wishes of its customers (klantwensen): what the people
   it is for want, how much it matters to them, and how we know. The requirements and constraints (eisen:
   binding) and the preferences (succescriteria: what to improve among acceptable results) each say where
   they come from: a wish, the owner or the law. A PvE grows with the business. A wish starts as a guess,
   until customers said it or the numbers show it, and at a pit stop (pitstop.js) the whole PvE is held
   against what happened. This way of working follows Oskam and others, "Ontwerpen van technische
   innovaties" (4th edition, 2026), chapter 1.

   Next to the problem a PvE can say what most people get wrong about it (edge.js). That is where a business starts that
   does something nobody else does. It stays a belief here: what was found out about it isn't written in the PvE.

   PvEs form layers: one for the business, others below it for products and funnels. Items lower down say
   which item above them they serve, as "business:R1".

   The owner writes PvEs. Agents propose changes. Whether a proposal applies at once or waits for
   the owner depends on what it does (see classifyChange) and on the agent's level (autonomy.js). */
import { fail, need, clean, list, DOC_ID, OWNER, TEAM } from './util.js';
import { parseKit, formatKit, kitChange } from './ui.js';
import { beliefLines, checkBelief, knownText as howFar } from './edge.js';

/** What the result is judged by. The customers' wishes come before them, in a section of their own. */
export const SECTIONS = ['requirements', 'constraints', 'preferences'];
export const WISHES = 'wishes';
const ALL = [WISHES, ...SECTIONS];
export const PREFIX = { wishes: 'W', requirements: 'R', constraints: 'C', preferences: 'P' };
export const BINDING = new Set(['requirements', 'constraints']);
export const FIELDS = ['title', 'request', 'problem', 'belief', 'deliver', 'direction', 'howToCheck'];
export const REF = /^[a-z][a-z0-9-]{0,39}:[WRCP]\d+$/;
/** How much a wish matters to customers, and what that counts for. */
export const IMPORTANCE = { high: 3, normal: 2, low: 1 };
/** How a wish is known: customers said it, the numbers show it, or nobody checked. */
export const KNOWN = ['heard', 'seen', 'guess'];
const SECTION_OF = { W: WISHES, R: 'requirements', C: 'constraints', P: 'preferences' };
/** Where an item comes from: customers' wishes by id, the owner, or the law. */
const ORIGIN = /^(?:W\d+|owner|law)$/;
const NAME = /^[a-z][a-z0-9_]*$/;
const METRIC = /^([a-z][a-z0-9_]*)(?:\s*\/\s*([a-z][a-z0-9_]*))?\s*(?:(<=|>=|<|>|=)\s*(-?\d+(?:\.\d+)?)\s*(%)?|:?\s*(increase|decrease))\s*$/i;

/* ---------- metrics ---------- */

/** "refunds/paid <= 5%" → { name: 'refunds', per: 'paid', op: '<=', value: 0.05, percent: true }
    "paid: increase"     → { name: 'paid', goal: 'increase' } (preferences only) */
export function parseMetric(input, section) {
  if (input == null || input === '') return null;
  if (typeof input === 'object') return checkMetric(input, section);
  const m = METRIC.exec(String(input).trim());
  need(m, `Can't read the metric "${input}". Write a limit like "refunds/paid <= 5%" or a goal like "paid: increase".`);
  const [, name, per, op, num, pct, goal] = m;
  const metric = { name: name.toLowerCase() };
  if (per) metric.per = per.toLowerCase();
  if (op) {
    metric.op = op;
    metric.value = Number(num) / (pct ? 100 : 1);
    if (pct) metric.percent = true;
  } else {
    metric.goal = goal.toLowerCase();
  }
  return checkMetric(metric, section);
}

function checkMetric(m, section) {
  need(typeof m.name === 'string' && NAME.test(m.name), 'A metric needs a name of lowercase letters, digits and underscores.');
  const out = { name: m.name };
  if (m.per != null && m.per !== '') {
    need(NAME.test(m.per), 'The part after "/" must be another metric name.');
    need(m.per !== m.name, 'A metric can’t be measured per itself.');
    out.per = m.per;
  }
  if (section === 'preferences') {
    need(m.op == null, 'A preference has a goal (increase or decrease), not a limit. Limits belong in requirements or constraints.');
    need(m.goal === 'increase' || m.goal === 'decrease', 'A preference metric needs a goal: increase or decrease.');
    out.goal = m.goal;
  } else {
    need(m.goal == null, 'Requirements and constraints need a limit, such as "<= 5%". Goals belong in preferences.');
    need(['<=', '>=', '<', '>', '='].includes(m.op), 'A limit needs one of <=, >=, <, > or =.');
    need(Number.isFinite(Number(m.value)), 'A limit needs a number.');
    out.op = m.op;
    out.value = Number(m.value);
    if (m.percent) out.percent = true;
  }
  return out;
}

export function formatMetric(m) {
  if (!m) return '';
  const base = m.name + (m.per ? '/' + m.per : '');
  if (m.goal) return `${base}: ${m.goal}`;
  const value = m.percent ? `${+(m.value * 100).toFixed(6)}%` : String(+m.value.toFixed(9));
  return `${base} ${m.op} ${value}`;
}

/** A limit that experiments can watch: a rate, written with "/" or "%". Amounts such as daily_spend are not. */
export function isRate(metric) {
  return !!metric && !metric.goal && (!!metric.per || !!metric.percent);
}

export function meets(metric, value) {
  switch (metric.op) {
    case '<=': return value <= metric.value;
    case '<': return value < metric.value;
    case '>=': return value >= metric.value;
    case '>': return value > metric.value;
    default: return value === metric.value;
  }
}

/* ---------- documents ---------- */

/** The longest a requirement or its check may be, in characters. */
export const TEXT_MAX = 2000;

/** Text that has to arrive whole: a requirement that is cut short says something else. */
function whole(value, max, what = '') {
  const text = clean(value, Infinity);
  need(text.length <= max, `${what || `“${text.slice(0, 40).trim()}…”`} has ${text.length} characters, and at most ${max} fit. Make it shorter, or split it in two.`);
  return text;
}

/** One line of text: what goes behind a label. */
const oneLine = (value, max) => clean(typeof value === 'string' ? value.replace(/\s+/g, ' ') : '', max);

function normalizeItem(raw, section) {
  need(raw && typeof raw === 'object', `Each item in ${section} must be an object with text.`);
  const item = {};
  if (raw.id != null && raw.id !== '') {
    need(new RegExp(`^${PREFIX[section]}\\d+$`).test(raw.id), `Ids in ${section} look like ${PREFIX[section]}1, not "${raw.id}".`);
    item.id = raw.id;
  }
  item.text = whole(raw.text, TEXT_MAX);
  need(item.text, `Each item in ${section} needs text.`);
  if (section === WISHES) return { ...item, ...normalizeWish(raw, item.id) };
  if (section !== 'preferences') item.check = whole(raw.check, TEXT_MAX, `The check of “${item.text.slice(0, 40).trim()}${item.text.length > 40 ? '…' : ''}”`);
  const metric = parseMetric(raw.metric, section);
  if (metric) item.metric = metric;
  if (raw.ui != null && raw.ui !== '') {
    need(section === 'constraints', `A UI kit is a constraint: put it under constraints, not ${section}.`);
    item.ui = parseKit(raw.ui);
  }
  const serves = list(raw.serves).map(s => clean(s, 80)).filter(Boolean);
  for (const s of serves) need(REF.test(s), `"${s}" isn't a reference. Write it like business:R1.`);
  if (serves.length) item.serves = [...new Set(serves)];
  const from = list(raw.from).flatMap(x => clean(x, 200).split(/[,\s]+/)).filter(Boolean).map(x => (/^w\d+$/i.test(x) ? x.toUpperCase() : x.toLowerCase()));
  for (const x of from) need(ORIGIN.test(x), `"${x}" isn't where an item can come from. Name the customer wishes it answers, like W1, or say owner or law.`);
  if (from.length) item.from = [...new Set(from)];
  return item;
}

/** A customer wish beside its text: whose it is, how much it matters to them and how it is known. Only a
    wish with a source is more than a guess: who said it, or which numbers show it. */
function normalizeWish(raw, id = 'A wish') {
  const importance = raw.importance == null || raw.importance === '' ? 'normal' : raw.importance;
  const known = raw.known == null || raw.known === '' ? 'guess' : raw.known;
  need(Object.hasOwn(IMPORTANCE, importance), `How much a wish matters is one of: ${Object.keys(IMPORTANCE).join(', ')}.`);
  need(KNOWN.includes(known), `How a wish is known is one of: ${KNOWN.join(', ')}.`);
  const who = oneLine(raw.who, 200), source = known === 'guess' ? '' : oneLine(raw.source, 500);
  need(known === 'guess' || source, `${id} is only more than a guess with a source: say who said it, or which numbers show it.`);
  return { ...(who ? { who } : {}), importance, known, ...(source ? { source } : {}) };
}

/** Validates a PvE and gives every item an id. Ids are never reused within a document. */
export function normalizeDoc(raw, fixed = {}) {
  need(raw && typeof raw === 'object', 'A PvE must be an object.');
  const id = fixed.id ?? raw.id;
  const parent = (fixed.parent !== undefined ? fixed.parent : raw.parent) || null;
  const deliver = raw.deliver && typeof raw.deliver === 'object' ? raw.deliver : {};
  const belief = checkBelief(raw.belief, { owner: true });
  const doc = {
    id,
    kind: clean(fixed.kind ?? raw.kind, 40) || (parent ? 'part' : 'business'),
    parent,
    title: clean(raw.title, 200),
    request: whole(raw.request, 8000, 'The request'),
    problem: whole(raw.problem, 4000, 'The problem to solve'),
    ...(belief ? { belief } : {}),
    deliver: {
      deliverable: clean(deliver.deliverable, 500),
      audience: clean(deliver.audience, 500),
      outcome: clean(deliver.outcome, 1000),
    },
    direction: list(raw.direction)
      .map(d => ({ label: clean(d && d.label, 300), value: whole(d && d.value, 2000, `The decision on “${clean(d && d.label, 60)}”`) }))
      .filter(d => d.label || d.value),
    wishes: [],
    requirements: [],
    constraints: [],
    preferences: [],
    howToCheck: whole(raw.howToCheck, 4000, 'How to check the result'),
    notes: list(raw.notes)
      .map(n => ({ heading: clean(n && n.heading, 200), body: whole(n && n.body, 8000, `“${clean(n && n.heading, 60)}”`) }))
      .filter(n => n.heading || n.body),
    seq: {},
  };
  need(typeof doc.id === 'string' && DOC_ID.test(doc.id), 'A PvE id is lowercase letters, digits and dashes, like "trial-funnel".');
  need(doc.parent === null || DOC_ID.test(doc.parent), 'The parent must be the id of another PvE.');
  need(doc.parent !== doc.id, 'A PvE can’t be its own parent.');
  need(/^[a-z][a-z0-9-]*$/.test(doc.kind), 'The kind is one lowercase word, like "funnel".');
  need(doc.title, 'A PvE needs a title.');
  const seqIn = raw.seq && typeof raw.seq === 'object' ? raw.seq : {};
  for (const section of ALL) {
    const prefix = PREFIX[section];
    const items = list(raw[section]).map(x => normalizeItem(x, section));
    const used = new Set();
    let top = Number.isInteger(seqIn[prefix]) ? seqIn[prefix] : 0;
    for (const item of items) {
      if (!item.id) continue;
      need(!used.has(item.id), `${item.id} appears twice in ${section}.`);
      used.add(item.id);
      top = Math.max(top, Number(item.id.slice(1)));
    }
    for (const item of items) if (!item.id) item.id = prefix + (++top);
    doc[section] = items.map(({ id: itemId, ...rest }) => ({ id: itemId, ...rest }));
    doc.seq[prefix] = top;
  }
  for (const section of SECTIONS) {
    for (const item of doc[section]) {
      for (const x of item.from || []) need(!/^W/.test(x) || doc.wishes.some(w => w.id === x), `${item.id} comes from ${x}, but there is no customer wish ${x}.`, 'not_found');
    }
  }
  return doc;
}

/** The wishes of a PvE; one written before there were wishes has none. */
export const wishesOf = doc => doc.wishes || [];

/* Two things a plan says beside its items: what isn't part of it, and what can go wrong. In the document
   they are notes under a heading of their own, so a PvE from elsewhere brings them along in its own words. */
const NOTES = {
  boundaries: ['Not part of it', 'Boundaries', 'Project boundaries', 'Out of scope', 'Afbakening', 'Projectgrenzen', 'Hoort er niet bij'],
  risks: ['What can go wrong', 'Risks', 'Risico’s'],
};
const noteOf = heading => Object.keys(NOTES).find(k => NOTES[k].some(x => x.toLowerCase() === String(heading).replace(/'/g, '’').trim().toLowerCase()));
const lines = body => body.split('\n').map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean);

/** What isn't part of the plan, as a list of texts. */
export const boundariesOf = doc => (doc.notes || []).filter(n => noteOf(n.heading) === 'boundaries').flatMap(n => lines(n.body));
/** What can go wrong, each with what is done about it if the plan says so: [{ risk, measure }]. */
export const risksOf = doc => (doc.notes || []).filter(n => noteOf(n.heading) === 'risks').flatMap(n => lines(n.body))
  .map(l => { const [risk, measure] = splitDash(l); return { risk, measure }; });
/** A PvE's notes with these boundaries and risks in them. The other notes stay. */
export const withNotes = (notes, { boundaries = [], risks = [] }) => [
  ...list(notes).filter(n => n && !noteOf(n.heading)),
  ...(boundaries.length ? [{ heading: NOTES.boundaries[0], body: boundaries.map(x => `- ${x}`).join('\n') }] : []),
  ...(risks.length ? [{ heading: NOTES.risks[0], body: risks.map(r => `- ${r.risk}${r.measure ? ` — ${r.measure}` : ''}`).join('\n') }] : []),
];
/** What a PvE asks for, as text to compare: the same in two versions that only differ in what is known by now. */
export const asks = doc => toMarkdown({ ...doc, version: 0, wishes: wishesOf(doc).map(w => ({ ...w, known: 'guess', source: '' })) });

export function findItem(doc, itemId) {
  const section = SECTION_OF[String(itemId)[0]];
  if (!section) return null;
  const item = (doc[section] || []).find(x => x.id === itemId);
  return item ? { section, item } : null;
}

/** What each item of a PvE weighs for its customers: the wishes it answers added up, a wish that matters
    most for three and one that matters little for one. Items no wish asks for are left out. */
export function weights(doc) {
  const worth = Object.fromEntries(wishesOf(doc).map(w => [w.id, IMPORTANCE[w.importance]]));
  const sum = item => (item.from || []).reduce((t, x) => t + (worth[x] || 0), 0);
  return Object.fromEntries(SECTIONS.flatMap(s => doc[s]).map(item => [item.id, sum(item)]).filter(([, n]) => n));
}

const EDITABLE = ['text', 'check', 'metric', 'ui', 'serves', 'from', 'who', 'importance', 'known', 'source'];
/** Returns the document with the change applied. Changes: add, update, remove (an item) or set (a field). */
export function applyChange(doc, change) {
  need(change && typeof change === 'object', 'A change must be an object.');
  const next = structuredClone(doc);
  if (change.op === 'set') {
    need(FIELDS.includes(change.field), `"field" must be one of: ${FIELDS.join(', ')}.`);
    next[change.field] = change.value;
  } else if (change.op === 'add' || change.op === 'update' || change.op === 'remove') {
    need(ALL.includes(change.section), `"section" must be one of: ${ALL.join(', ')}.`);
    const items = (next[change.section] ||= []);
    if (change.op === 'add') {
      need(change.item && typeof change.item === 'object', 'An add needs an item.');
      const { id: _ignored, ...item } = change.item;
      items.push(item);
    } else {
      const i = items.findIndex(x => x.id === change.id);
      need(i >= 0, `${doc.id} has no ${change.id} in ${change.section}.`, 'not_found');
      if (change.op === 'remove') {
        items.splice(i, 1);
        /* What came from a wish that is gone stays, for the owner to judge: only the reason falls away. */
        if (change.section === WISHES) for (const item of SECTIONS.flatMap(s => next[s])) if (item.from) item.from = item.from.filter(x => x !== change.id);
      } else {
        need(change.item && typeof change.item === 'object', 'An update needs an item with the fields to change.');
        const merged = { ...items[i] };
        for (const key of EDITABLE) if (key in change.item) merged[key] = change.item[key];
        items[i] = merged;
      }
    }
  } else {
    fail('invalid', 'A change has op add, update, remove or set. A new PvE is proposed with op create.');
  }
  return { ...normalizeDoc(next, { id: doc.id, kind: doc.kind, parent: doc.parent }), ...keep(doc) };
}

function keep(doc) {
  const out = {};
  for (const key of ['version', 'updatedAt', 'updatedBy']) if (key in doc) out[key] = doc[key];
  return out;
}

/** What a change does, which decides who may make it:
    tighten   – adds a binding item, adds a check or metric, or makes a limit stricter
    relax     – removes, rewords or loosens a binding item (a UI kit that allows more is looser)
    objective – changes a preference: what agents try to improve
    wish      – changes what customers want, or how that is known
    scope     – changes the title, request, problem, what others don't see, deliverable, direction or how to check
    create    – a new PvE below an existing one */
export function classifyChange(doc, change) {
  if (change.op === 'create') return 'create';
  if (change.op === 'set') return 'scope';
  if (change.section === WISHES) return 'wish';
  if (change.section === 'preferences') return 'objective';
  if (change.op === 'add') return 'tighten';
  if (change.op === 'remove') return 'relax';
  const before = (doc[change.section] || []).find(x => x.id === change.id);
  need(before, `${doc.id} has no ${change.id} in ${change.section}.`, 'not_found');
  const after = applyChange(doc, change)[change.section].find(x => x.id === change.id);
  if (after.text !== before.text) return 'relax';
  if (before.check && after.check !== before.check) return 'relax';
  const mb = before.metric, ma = after.metric;
  if (mb && !ma) return 'relax';
  if (mb && ma) {
    if (mb.name !== ma.name || (mb.per || '') !== (ma.per || '') || mb.op !== ma.op) return 'relax';
    if (ma.value !== mb.value) {
      const stricter = mb.op === '<=' || mb.op === '<' ? ma.value < mb.value
        : mb.op === '>=' || mb.op === '>' ? ma.value > mb.value : false;
      if (!stricter) return 'relax';
    }
  }
  if (kitChange(before.ui, after.ui) === 'relax') return 'relax';
  return 'tighten';
}

/* ---------- Markdown, in the format Systems Engineering downloads (…-pve.md) ---------- */

const TITLE_SUFFIX = /\s+[—–-]\s+programme of requirements \(PvE\)\s*$/i;
const BOILERPLATE = [
  'Carry out the following project. Use the requirements to judge the result.',
  'Where my reviewed decisions below revise the original request, follow those decisions. Keep the remaining details of the request.',
  'Check the work against the requirements above. Report any unmet condition, uncertainty or test that could not be run. Do not claim that a person has tested or approved it unless they have.',
  'If two binding instructions conflict, ask me to resolve the conflict. Do not silently relax one to satisfy a preference.',
];
const HEADINGS = {
  'original request': 'request',
  'the problem to solve': 'problem',
  'what others don’t see': 'belief',
  'what to deliver': 'deliver',
  'customer wishes': 'wishes',
  'agreed direction': 'direction',
  'requirements and acceptance checks': 'requirements',
  'fixed constraints': 'constraints',
  'preferences among acceptable results': 'preferences',
  'how to check the work': 'howToCheck',
};
const DELIVER_LABELS = {
  'deliverable': 'deliverable', 'eventual deliverable': 'deliverable',
  'intended audience': 'audience', 'intended outcome': 'outcome',
};
/* The lines of what others don't see. How far that is by now is for the reader: nobody can bring it in with a file. */
const BELIEF_LABELS = { 'most people think': 'most', 'we believe': 'instead', 'why we think so': 'saw', 'who feels it already': 'who', 'what shows who is right': 'test', 'so far': '' };
/* A line below an item that names one of its fields. Who, Importance and Known belong to a wish, and From
   counts only when it says where an item can come from; anything else stays part of the text. */
const KEYED = /^(Check|Metric|Serves|UI kit|From)\s+[—–-]\s+(.*)$/;
const FROM_LINE = /^(?:W\d+|owner|law)(?:[,\s]+(?:W\d+|owner|law))*$/i;
const WISH_LINE = /^(Who|Importance|Known)\s+[—–-]\s+(.*)$/;
const TAG = /^\[([RCP]\d+)\]\s*/;
const WISH_TAG = /^\[(W\d+)\]\s*/;

function splitDash(s) {
  const i = s.indexOf(' — ');
  return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 3).trim()];
}

/** Groups "- item" and "1. item" lines with their indented continuation lines. */
function items(lines) {
  const out = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const bullet = /^(?:-|\*|\d+\.)\s+(.*)$/.exec(line);
    if (bullet && !/^\s/.test(line)) out.push({ first: bullet[1].trim(), rest: [], numbered: /^\d/.test(line) });
    else if (out.length) out[out.length - 1].rest.push(line.trim());
    else out.push({ first: line.trim(), rest: [], numbered: false, loose: true });
  }
  return out;
}

function parseItem(entry) {
  const item = { text: entry.first };
  const tag = TAG.exec(item.text);
  if (tag) { item.id = tag[1]; item.text = item.text.slice(tag[0].length); }
  const extra = [];
  for (const line of entry.rest) {
    const keyed = KEYED.exec(line);
    if (!keyed) { extra.push(line); continue; }
    const [, key, value] = keyed;
    if (key === 'Check') item.check = value;
    else if (key === 'Metric') item.metric = value;
    else if (key === 'UI kit') item.ui = value;
    else if (key === 'Serves') item.serves = value.split(/[,\s]+/).filter(Boolean);
    else if (FROM_LINE.test(value)) item.from = value;
    else extra.push(line);
  }
  if (extra.length) item.text = [item.text, ...extra].join('\n');
  return item;
}

/** A customer wish: its text, and below it whose it is, how much it matters and how it is known, like
    "Known — heard: six parents at the school gate". */
function parseWish(entry) {
  const wish = { text: entry.first };
  const tag = WISH_TAG.exec(wish.text);
  if (tag) { wish.id = tag[1]; wish.text = wish.text.slice(tag[0].length); }
  const extra = [];
  for (const line of entry.rest) {
    const [, key, value = ''] = WISH_LINE.exec(line) || [];
    const known = key === 'Known' && /^(heard|seen|guess)(?:\s*:\s*(.*))?$/i.exec(value);
    if (key === 'Who') wish.who = value;
    else if (key === 'Importance' && /^(high|normal|low)$/i.test(value)) wish.importance = value.toLowerCase();
    else if (known) Object.assign(wish, { known: known[1].toLowerCase(), source: known[2] || '' });
    else extra.push(line);
  }
  if (extra.length) wish.text = [wish.text, ...extra].join('\n');
  return wish;
}

/** What others don't see, like "Most people think — they want more to choose from". Text without a label says why. null when
    it isn't that at all, but a note under the same heading. */
function parseBelief(lines) {
  const belief = {}, more = [];
  for (const entry of items(lines)) {
    const [label, value] = splitDash(entry.first), key = BELIEF_LABELS[label.toLowerCase().replace(/'/g, '’')], full = [key === undefined ? entry.first : value, ...entry.rest].join(' ');
    if (key === undefined) more.push(full); else if (key) belief[key] = full;
  }
  if (!belief.most && !belief.instead) return null;
  return more.length ? { ...belief, saw: [belief.saw, ...more].filter(Boolean).join(' ') } : belief;
}

/** Reads a PvE written by Systems Engineering or exported by the harness. Returns { doc, meta }. */
export function fromMarkdown(markdown) {
  const lines = String(markdown).replace(/\r\n?/g, '\n').split('\n');
  const doc = { title: '', request: '', problem: '', deliver: {}, direction: [], wishes: [], requirements: [], constraints: [], preferences: [], howToCheck: '', notes: [] };
  const meta = {};
  const sections = [];
  let current = null;
  for (const line of lines) {
    const comment = /^<!--\s*harness:(.*?)-->$/.exec(line.trim());
    if (comment) {
      for (const pair of comment[1].trim().split(/\s+/)) {
        const at = pair.indexOf('=');
        if (at > 0) meta[pair.slice(0, at)] = pair.slice(at + 1);
      }
      continue;
    }
    const h1 = /^#\s+(.+?)\s*$/.exec(line);
    if (h1 && !current && !doc.title) { doc.title = h1[1].replace(TITLE_SUFFIX, '').trim(); continue; }
    const h2 = /^##\s+(.+?)\s*$/.exec(line);
    if (h2) { current = { heading: h2[1], key: HEADINGS[h2[1].toLowerCase().replace(/'/g, '’')] || null, lines: [] }; sections.push(current); continue; }
    if (current) current.lines.push(line);
  }
  for (const s of sections) {
    const body = s.lines.join('\n').trim();
    switch (s.key) {
      case 'request':
      case 'problem': doc[s.key] = body; break;
      case 'belief': {
        const belief = parseBelief(s.lines);
        if (belief) doc.belief = belief; else doc.notes.push({ heading: s.heading, body });
        break;
      }
      case 'wishes':
        for (const entry of items(s.lines)) doc.wishes.push(parseWish(entry));
        break;
      case 'howToCheck':
        doc.howToCheck = s.lines.map(l => l.trim()).filter(l => l && !BOILERPLATE.includes(l)).join('\n');
        break;
      case 'deliver':
        for (const entry of items(s.lines)) {
          const [label, value] = splitDash(entry.first);
          const key = DELIVER_LABELS[label.toLowerCase()];
          const full = [value, ...entry.rest].filter(Boolean).join('\n');
          if (key && full) doc.deliver[key] = full;
          else doc.direction.push({ label, value: full });
        }
        break;
      case 'direction':
        for (const entry of items(s.lines)) {
          if (entry.rest.length) doc.direction.push({ label: entry.first, value: entry.rest.join('\n') });
          else { const [label, value] = splitDash(entry.first); doc.direction.push({ label, value }); }
        }
        break;
      case 'requirements':
        for (const entry of items(s.lines)) {
          if (!entry.numbered && /^Further detail\s+—\s+/i.test(entry.first)) {
            doc.requirements.push({ text: splitDash(entry.first)[1], check: '' });
          } else {
            doc.requirements.push(parseItem(entry));
          }
        }
        break;
      case 'constraints':
      case 'preferences':
        for (const entry of items(s.lines)) doc[s.key].push(parseItem(entry));
        break;
      default:
        doc.notes.push({ heading: s.heading, body });
    }
  }
  return { doc, meta };
}

/** Writes a PvE in the Systems Engineering format, with ids, metrics and references added. known: how far what others
    don't see is by now, for whoever reads it. */
export function toMarkdown(doc, { known = '' } = {}) {
  const out = [];
  const meta = [`id=${doc.id}`, `kind=${doc.kind}`];
  if (doc.parent) meta.push(`parent=${doc.parent}`);
  if (doc.version) meta.push(`version=${doc.version}`);
  out.push(`<!-- harness: ${meta.join(' ')} -->`);
  out.push(`# ${doc.title} — programme of requirements (PvE)`, '', BOILERPLATE[0], '', BOILERPLATE[1], '');
  if (doc.request) out.push('## Original request', doc.request, '');
  if (doc.problem) out.push('## The problem to solve', doc.problem, '');
  if (doc.belief) out.push('## What others don’t see', ...beliefLines(doc.belief).map(([label, text]) => `- ${label} — ${text}`), ...(known ? [`- So far — ${known}`] : []), '');
  const d = doc.deliver || {};
  if (d.deliverable || d.audience || d.outcome) {
    out.push('## What to deliver');
    if (d.deliverable) out.push(`- Deliverable — ${d.deliverable}`);
    if (d.audience) out.push(`- Intended audience — ${d.audience}`);
    if (d.outcome) out.push(`- Intended outcome — ${d.outcome}`);
    out.push('');
  }
  const textLines = (item, lead, pad) => {
    const [first, ...more] = item.text.split('\n');
    return [`${lead}[${item.id}] ${first}`, ...more.map(l => pad + l)];
  };
  if (wishesOf(doc).length) {
    out.push('## Customer wishes');
    for (const w of doc.wishes) {
      out.push(...textLines(w, '- ', '  '));
      if (w.who) out.push(`  Who — ${w.who}`);
      if (w.importance !== 'normal') out.push(`  Importance — ${w.importance}`);
      out.push(`  Known — ${w.known}${w.source ? `: ${w.source}` : ''}`);
    }
    out.push('');
  }
  if (doc.direction.length) {
    out.push('## Agreed direction');
    for (const x of doc.direction) {
      out.push(`- ${x.label}`);
      if (x.value) out.push(...x.value.split('\n').map(l => '  ' + l));
    }
    out.push('');
  }
  const extras = (item, pad) => {
    const lines = [];
    if (item.check) lines.push(`${pad}Check — ${item.check}`);
    if (item.metric) lines.push(`${pad}Metric — ${formatMetric(item.metric)}`);
    if (item.ui) lines.push(`${pad}UI kit — ${formatKit(item.ui)}`);
    if (item.serves && item.serves.length) lines.push(`${pad}Serves — ${item.serves.join(', ')}`);
    if (item.from && item.from.length) lines.push(`${pad}From — ${item.from.join(', ')}`);
    return lines;
  };
  out.push('## Requirements and acceptance checks');
  doc.requirements.forEach((r, i) => out.push(...textLines(r, `${i + 1}. `, '   '), ...extras(r, '   ')));
  out.push('');
  if (doc.constraints.length) {
    out.push('## Fixed constraints');
    for (const c of doc.constraints) out.push(...textLines(c, '- ', '  '), ...extras(c, '  '));
    out.push('');
  }
  if (doc.preferences.length) {
    out.push('## Preferences among acceptable results');
    for (const p of doc.preferences) out.push(...textLines(p, '- ', '  '), ...extras(p, '  '));
    out.push('');
  }
  for (const n of doc.notes) out.push(`## ${n.heading}`, n.body, '');
  out.push('## How to check the work');
  if (doc.howToCheck) out.push(doc.howToCheck);
  out.push(BOILERPLATE[2], BOILERPLATE[3]);
  return out.join('\n') + '\n';
}

/* ---------- the PvE store, as the harness uses it ---------- */

export class Pve {
  constructor(h) { this.h = h; }

  find(id) { return this.h.store.get('pve', id); }

  get(id) {
    const doc = this.find(id);
    need(doc, `There is no PvE "${id}".`, 'not_found');
    return doc;
  }

  all() { return this.h.store.all('pve'); }

  root() { return this.all().find(d => !d.parent) || null; }

  list() {
    return this.all().map(d => ({
      id: d.id, kind: d.kind, parent: d.parent, title: d.title, version: d.version,
      wishes: wishesOf(d).length, requirements: d.requirements.length, constraints: d.constraints.length, preferences: d.preferences.length,
    }));
  }

  /** The chain above a PvE, nearest first. */
  ancestors(id) {
    const chain = [];
    let doc = this.get(id);
    const seen = new Set([id]);
    while (doc.parent) {
      need(!seen.has(doc.parent), 'The PvE layers loop back on themselves.');
      seen.add(doc.parent);
      doc = this.get(doc.parent);
      chain.push(doc);
    }
    return chain;
  }

  /** "business:R1" → { doc, section, item, ref } or null. */
  resolve(ref) {
    if (typeof ref !== 'string' || !REF.test(ref)) return null;
    const [docId, itemId] = ref.split(':');
    const doc = this.find(docId);
    const found = doc && findItem(doc, itemId);
    return found ? { doc, ...found, ref } : null;
  }

  /** Binding items that apply to a PvE: its own and everything above it. */
  bindingFor(id) {
    const out = [];
    for (const doc of [this.get(id), ...this.ancestors(id)]) {
      for (const section of ['requirements', 'constraints']) {
        for (const item of doc[section]) out.push({ ref: `${doc.id}:${item.id}`, section, item, doc: doc.id });
      }
    }
    return out;
  }

  /** The binding UI kits that apply to pages for a PvE: its own and those above it, as
      [{ ref, text, kit }]. Without a PvE, those of every PvE at the top. */
  uiKits(id) {
    const ids = id ? [id] : this.all().filter(d => !d.parent).map(d => d.id);
    const out = [];
    for (const pid of ids) {
      for (const b of this.bindingFor(pid)) {
        if (b.item.ui && !out.some(k => k.ref === b.ref)) out.push({ ref: b.ref, text: b.item.text, kit: b.item.ui });
      }
    }
    return out;
  }

  checkReferences(doc, { strict = false } = {}) {
    const above = doc.parent ? [this.get(doc.parent), ...this.ancestors(doc.parent)] : [];
    const ids = new Set(above.map(d => d.id));
    for (const section of SECTIONS) {
      for (const item of doc[section]) {
        for (const ref of item.serves || []) {
          const [docId] = ref.split(':');
          need(ids.has(docId), `${doc.id}:${item.id} serves ${ref}, but ${docId} isn't above ${doc.id}.`);
          need(this.resolve(ref), `${ref} doesn't exist.`, 'not_found');
        }
        if (strict && doc.parent && section !== 'constraints') {
          need(item.serves && item.serves.length, `${item.id} must say which item above it serves, as serves: ["${doc.parent}:R1"]. New goals have to trace back to the business.`);
        }
      }
    }
  }

  write(actor, doc, note) {
    const store = this.h.store;
    const previous = this.find(doc.id);
    const at = this.h.now();
    const saved = { ...doc, version: previous ? previous.version + 1 : 1, updatedAt: at, updatedBy: actor };
    store.put('pve', doc.id, saved, at);
    store.saveVersion(doc.id, saved.version, saved, at, actor, note || '');
    this.h.log(actor, previous ? 'pve.changed' : 'pve.created', doc.id, { version: saved.version, note: note || '' });
    this.h.seatTeam();
    return saved;
  }

  /** Owner only: create a PvE, or replace one completely (a new version). */
  put(actor, input, { note } = {}) {
    this.h.requireOwner(actor, 'Only the owner writes a PvE directly. Agents use propose.');
    return this.h.store.tx(() => {
      const doc = normalizeDoc(input);
      const existing = this.find(doc.id);
      if (!doc.parent) {
        const root = this.root();
        need(!root || root.id === doc.id, `There is already a business PvE ("${root && root.id}"). Others go below it, with a parent.`, 'conflict');
      } else {
        this.get(doc.parent);
      }
      if (existing) need(!!existing.parent === !!doc.parent, 'A PvE can’t switch between being the business PvE and being below it.', 'conflict');
      if (existing) doc.seq = mergeSeq(existing.seq, doc.seq);
      this.checkReferences(doc);
      return this.write(actor, doc, note || (existing ? 'Replaced' : 'Created'));
    });
  }

  importMarkdown(actor, markdown, options = {}) {
    const { doc, meta } = fromMarkdown(markdown);
    const id = options.id || meta.id;
    need(id, 'Give the PvE an id, for example "business".');
    const existing = this.find(id);
    const parent = options.parent !== undefined ? options.parent : meta.parent !== undefined ? meta.parent : existing ? existing.parent : null;
    const kind = options.kind || meta.kind || (existing && existing.kind) || undefined;
    return this.put(actor, { ...doc, id, parent, kind }, { note: options.note || 'Imported from Markdown' });
  }

  /** As text, with how far what others don't see is by now. */
  markdown(id) {
    const doc = this.get(id);
    return toMarkdown(doc, doc.belief ? { known: howFar(this.h.edge.of(doc.belief)) } : {});
  }

  history(id) { this.get(id); return this.h.store.versions(id); }

  /** A PvE the way it was in an earlier version, or null. */
  at(id, version) {
    this.get(id);
    return this.h.store.version(id, version);
  }

  /** The owner's change applies at once. An agent's is its draft in the team's meeting on changing that
      PvE (meeting.js): the team's pick goes ahead if the team gives it at least even odds, and then the
      usual checks decide: applied if the team's level allows it, otherwise sent to the owner. */
  propose(actor, { pve, change, reason, evidence } = {}) {
    this.h.requireActor(actor);
    need(change && typeof change === 'object', 'A proposal needs a change.');
    if (actor !== OWNER) {
      const subject = change.op === 'create' ? clean(change.doc && change.doc.parent, 40) : clean(pve, 40);
      need(subject, change.op === 'create' ? 'A new PvE goes below an existing one: give it a parent.' : 'Name the PvE to change.');
      this.get(subject);
      return this.h.meeting.submit(actor, 'proposal', subject, { change, reason, evidence });
    }
    return this.h.store.tx(() => {
      const d = this.checkProposal({ change, reason, evidence }, change.op === 'create' ? clean(change.doc && change.doc.parent, 40) : clean(pve, 40), { owner: true });
      const proposal = { id: `change-${this.h.store.next('change')}`, ...d, by: OWNER, status: 'pending', createdAt: this.h.now() };
      return { ...this.applyProposal(proposal, OWNER), note: 'Applied.' };
    });
  }

  /** A change, checked against the PvE it changes (`subject`; for a new PvE, its parent). */
  checkProposal({ change, reason, evidence } = {}, subject, { owner = false } = {}) {
    need(change && typeof change === 'object', 'A proposal needs a change.');
    reason = clean(reason, 1000);
    need(reason || owner, 'Say why, in one or two sentences.');
    let cls, target, prepared;
    if (change.op === 'create') {
      need(change.doc && typeof change.doc === 'object', 'A create needs the new PvE as "doc".');
      prepared = normalizeDoc(change.doc);
      need(prepared.parent, 'A new PvE goes below an existing one: give it a parent.');
      need(!subject || prepared.parent === subject, `This meeting is on changes below ${subject}.`);
      need(!this.find(prepared.id), `There is already a PvE "${prepared.id}".`, 'conflict');
      target = this.get(prepared.parent);
      this.checkReferences(prepared, { strict: !owner });
      cls = 'create';
    } else {
      target = this.get(subject);
      prepared = applyChange(target, change);
      this.checkReferences(prepared);
      cls = classifyChange(target, change);
    }
    return {
      pve: change.op === 'create' ? prepared.id : target.id, ...(change.op === 'create' ? { parent: target.id } : {}),
      change, class: cls, reason, evidence: clean(evidence, 2000), basedOn: target.version,
      description: describeChange(change, target, cls),
    };
  }

  /** What the team's meeting on changing a PvE decides. */
  forMeeting(subject) {
    const doc = this.get(subject);
    return {
      question: `What change to the PvE "${doc.id}" should the team make?`,
      context: `${doc.title || doc.id}, version ${doc.version}.${doc.parent ? '' : ' It is the business PvE: every change to it waits for the owner.'}`,
    };
  }

  proposal(id) {
    const p = this.h.store.get('proposal', id);
    need(p, `There is no proposal "${id}".`, 'not_found');
    return p;
  }

  /** The team's meeting picked this change and gives it at least even odds: the usual checks decide.
      Applied when the team may make it alone, otherwise sent to the owner. The owner's answer scores the
      forecast. */
  adopt(d, round) {
    const target = this.get(d.change.op === 'create' ? d.parent : d.pve);
    const id = `change-${this.h.store.next('change')}`;
    const proposal = { id, ...d, by: TEAM, status: 'pending', meeting: round.id, createdAt: this.h.now() };
    const gate = this.h.autonomy.gatePve(TEAM, target, d.class);
    if (gate.allowed) {
      const done = this.applyProposal(proposal, TEAM);
      return { kind: 'proposal', id, note: `Applied: ${done.pve} is at version ${done.appliedVersion}.` };
    }
    const chance = round.answer ? Math.max(...Object.values(round.answer).map(a => a.round2)) : null;
    const approval = this.h.approvals.request(TEAM, {
      type: 'pve_change', subject: id, reasons: gate.reasons,
      summary: `${d.description} The team's meeting (${round.id}) picked it${chance != null ? ` and gives it ${Math.round(chance * 100)}% that you agree` : ''}. Why: ${d.reason}`,
    });
    this.h.store.insert('proposal', id, { ...proposal, approval: approval.id }, this.h.now());
    this.h.log(TEAM, 'pve.proposed', proposal.pve, { proposal: id, class: d.class });
    return { kind: 'proposal', id, waiting: approval.id, note: `Sent to the owner: ${gate.reasons.join(' ')}` };
  }

  /** Several changes as one new version, like the ones the owner takes over at a pit stop. */
  applyAll(actor, id, changes, note) {
    const next = withChanges(this.get(id), changes);
    this.checkReferences(next);
    return this.write(actor, next, note);
  }

  /** Applies a proposal now. Used for allowed proposals and by the owner's approval. */
  applyProposal(proposal, decidedBy) {
    const change = proposal.change;
    let saved;
    if (change.op === 'create') {
      const doc = normalizeDoc(change.doc);
      need(!this.find(doc.id), `There is already a PvE "${doc.id}".`, 'conflict');
      this.get(doc.parent);
      this.checkReferences(doc, { strict: proposal.by !== OWNER });
      saved = this.write(proposal.by, doc, `${proposal.id}: ${proposal.reason || 'created'}`);
    } else {
      const current = this.get(proposal.pve);
      const next = applyChange(current, change);
      this.checkReferences(next);
      saved = this.write(proposal.by, next, `${proposal.id}: ${proposal.reason || describeChange(change, current, proposal.class)}`);
    }
    const done = { ...proposal, status: 'applied', appliedVersion: saved.version, decidedAt: this.h.now(), decidedBy };
    this.h.store.put('proposal', proposal.id, done, this.h.now());
    return done;
  }

  proposals({ status } = {}) {
    return this.h.store.all('proposal').filter(p => !status || p.status === status);
  }

  /** What the owner found out about a wish that was a guess. known: heard, with who said it, or seen, with
      which numbers show it; or no, when it isn't so, and then the wish goes out of the PvE. */
  foundOut(actor, id, wish, { known, source } = {}) {
    this.h.requireOwner(actor, 'Only the owner says what customers told them. An agent proposes a change to the wish.');
    const doc = this.get(id), was = wishesOf(doc).find(w => w.id === wish);
    need(was, `There is no customer wish ${wish} in ${doc.id}.`, 'not_found');
    need(['heard', 'seen', 'no'].includes(known), 'Say how you know: heard (customers said so), seen (the numbers show it) or no (it isn’t so).');
    return this.h.store.tx(() => {
      const change = known === 'no' ? { op: 'remove', section: WISHES, id: wish } : { op: 'update', section: WISHES, id: wish, item: { known, source } };
      const saved = this.applyAll(OWNER, doc.id, [change], `What the owner found out about ${wish}: ${known === 'no' ? 'it isn’t so' : known}`);
      this.h.log(OWNER, 'wish.found', `${doc.id}:${wish}`, { known, text: was.text, source: clean(source, 500) });
      return saved;
    });
  }

  /** Every item, what serves it, and the gaps: no check, no work, untraced, no origin, failing. And every
      customer wish, what answers it, and its gaps: a guess, or unanswered. */
  trace() {
    const docs = this.all();
    const tasks = this.h.store.all('task');
    const experiments = this.h.store.all('experiment');
    const rows = [], wishes = [];
    const under = (doc, ref) => docs.filter(d => d.parent === doc.id)
      .flatMap(d => SECTIONS.flatMap(s => d[s].filter(x => (x.serves || []).includes(ref)).map(x => `${d.id}:${x.id}`)));
    for (const doc of docs) {
      const weight = weights(doc);
      /* Only a business PvE that knows its wishes can say where everything comes from. */
      const traced = !doc.parent && wishesOf(doc).length > 0;
      for (const w of wishesOf(doc)) {
        const ref = `${doc.id}:${w.id}`;
        const answeredBy = [...SECTIONS.flatMap(s => doc[s]).filter(x => (x.from || []).includes(w.id)).map(x => `${doc.id}:${x.id}`), ...under(doc, ref)];
        wishes.push({
          ref, text: w.text, who: w.who || '', importance: w.importance, known: w.known, source: w.source || '', answeredBy,
          tasks: tasks.filter(t => t.serves.includes(ref)).map(t => t.id),
          gaps: [...(w.known === 'guess' ? ['guess'] : []), ...(answeredBy.length ? [] : ['unanswered'])],
        });
      }
      for (const section of SECTIONS) {
        for (const item of doc[section]) {
          const ref = `${doc.id}:${item.id}`;
          const below = under(doc, ref);
          const byTasks = tasks.filter(t => t.serves.includes(ref));
          const byExperiments = experiments.filter(e => (e.objective && e.objective.ref === ref) || (e.guardrails || []).some(g => g.ref === ref));
          const gaps = [];
          if (section === 'requirements' && !item.check && !item.metric) gaps.push('no_check');
          if (section !== 'constraints' && !below.length && !byTasks.length && !byExperiments.length) gaps.push('no_work');
          if (doc.parent && section !== 'constraints' && !(item.serves && item.serves.length)) gaps.push('untraced');
          if (traced && !item.from && !item.ui) gaps.push('no_origin');
          const failing = byTasks.filter(t => t.status === 'failed' && (t.checks || []).some(c => c.ref === ref && c.result === 'fail'));
          if (failing.length) gaps.push('failing');
          rows.push({
            ref, section, text: item.text, binding: BINDING.has(section), from: item.from || [], weight: weight[item.id] || 0,
            servedBy: below, tasks: byTasks.map(t => t.id), experiments: byExperiments.map(e => e.id),
            failing: failing.map(t => t.id), gaps,
          });
        }
      }
    }
    const count = (gap, of = rows) => of.filter(r => r.gaps.includes(gap)).length;
    return {
      items: rows,
      wishes,
      gaps: [...wishes, ...rows].filter(r => r.gaps.length),
      summary: {
        items: rows.length, noCheck: count('no_check'), noWork: count('no_work'), untraced: count('untraced'), failing: count('failing'),
        wishes: wishes.length, guesses: count('guess', wishes), unanswered: count('unanswered', wishes), noOrigin: count('no_origin'),
      },
      thin: thinSpots(this.root(), docs.flatMap(d => SECTIONS.flatMap(s => d[s].flatMap(x => x.serves || [])))),
    };
  }
}

/** What a business PvE still misses before it can be the backbone: the problem, the customers' wishes, or
    where an item comes from. Advice for the owner and the team; it never stops a PvE. serves: what items
    in the PvEs below it serve. */
export function thinSpots(doc, serves = []) {
  if (!doc) return [];
  const wishes = wishesOf(doc), all = SECTIONS.flatMap(s => doc[s]);
  const spot = (kind, ids, one, many) => (ids.length ? [{ kind, ids, text: ids.length > 1 ? many : one }] : []);
  return [
    ...(doc.problem ? [] : [{ kind: 'problem', ids: [], text: 'It doesn’t say which problem it solves.' }]),
    ...(wishes.length ? [] : [{ kind: 'wishes', ids: [], text: 'It has no customer wishes: what the people it is for want, in their own words.' }]),
    ...spot('guess', wishes.filter(w => w.known === 'guess').map(w => w.id), 'This wish is a guess: no customer said it, and no number shows it.', 'These wishes are a guess: no customer said it, and no number shows it.'),
    ...spot('unanswered', wishes.filter(w => !all.some(x => (x.from || []).includes(w.id)) && !serves.includes(`${doc.id}:${w.id}`)).map(w => w.id), 'Nothing in it answers this wish.', 'Nothing in it answers these wishes.'),
    ...(wishes.length ? spot('no_origin', all.filter(x => !x.from && !x.ui).map(x => x.id), 'It doesn’t say who asked for this: a customer wish, the owner or the law.', 'It doesn’t say who asked for these: a customer wish, the owner or the law.') : []),
  ];
}

/** The document with several changes made in turn. Where only some of the changes are made, an item can
    come from a wish that was left out: then only that reason falls away. */
export function withChanges(doc, changes) {
  return changes.reduce((next, change) => {
    const from = change.item && change.item.from;
    if (from == null) return applyChange(next, change);
    const known = list(from).flatMap(x => String(x).split(/[,\s]+/)).filter(x => !/^w\d+$/i.test(x) || wishesOf(next).some(w => w.id === x.toUpperCase()));
    return applyChange(next, { ...change, item: { ...change.item, from: known } });
  }, doc);
}

function mergeSeq(a = {}, b = {}) {
  const out = { ...b };
  for (const k of Object.keys(a)) out[k] = Math.max(a[k] || 0, b[k] || 0);
  return out;
}

/** ", heard: …" for a change that says how a wish is known. */
const knownText = item => (item && item.known ? `, ${item.known}${item.known !== 'guess' && item.source ? `: ${clean(item.source, 200)}` : ''}` : '');

/** ", with UI kit: …" for a change that sets one. */
function kitText(item) {
  if (!item || item.ui == null || item.ui === '') return '';
  try { return `, with UI kit: ${formatKit(parseKit(item.ui))}`; } catch { return ''; }
}

/** What a change puts in an item, field by field: ", metric refunds/paid <= 3%, from W1". */
const LINES = ['check', 'metric', 'serves', 'from', 'who', 'importance'];
function fieldText(item, fields = LINES) {
  return fields.filter(k => item && k in item).map(k => {
    const v = item[k];
    if (v == null || v === '' || (Array.isArray(v) && !v.length)) return `, no ${k}`;
    if (k === 'metric') return `, ${k} ${typeof v === 'object' ? formatMetric(v) : clean(String(v), 120)}`;
    return `, ${k} ${Array.isArray(v) ? v.join(', ') : ['text', 'check'].includes(k) ? `“${clean(String(v), 200)}”` : clean(String(v), 200)}`;
  }).join('');
}

/** ": most people think “…”, and we believe “…”" for a change that sets it. */
function beliefText(value) {
  try { const b = checkBelief(value, { owner: true }); return b ? `: most people think “${b.most}”, and we believe “${b.instead}”` : ': take it out'; } catch { return ''; }
}

export function describeChange(change, doc, cls) {
  const where = doc ? doc.id : '';
  switch (change.op) {
    case 'create': return `Create PvE "${change.doc && change.doc.id}" below ${where} (${cls}).`;
    case 'set': return `${change.field === 'belief' ? `Change what others don’t see in ${where}${beliefText(change.value)}` : `Change ${change.field} of ${where}${typeof change.value === 'string' ? ` to “${clean(change.value, 200)}”` : ''}`} (${cls}).`;
    case 'add': return `Add to ${where} ${change.section}: "${clean(change.item && change.item.text, 120)}"${fieldText(change.item)}${kitText(change.item)}${knownText(change.item)} (${cls}).`;
    case 'remove': return `Remove ${where}:${change.id} (${cls}).`;
    case 'update': return `Update ${where}:${change.id}${fieldText(change.item, ['text', ...LINES])}${kitText(change.item)}${knownText(change.item)} (${cls}).`;
    default: return `Change ${where}.`;
  }
}
