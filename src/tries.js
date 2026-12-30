/* Small things are tried instead of discussed (stakes.js). When what a meeting is about has small stakes, the versions of
   several agents run side by side, next to what is in use now, and real people decide with what they do. Nobody votes on
   them or guesses their chances, and the owner said yes beforehand, with what they can miss in all.

   A try has goes. In a go every version is shown to other people, and the owner fills in how many saw it, how many did what
   it asks, what it cost and what came in. Then:
   - one that stands out goes once more, with other people, because a good week can be luck;
   - when it holds, the team works from it, and nobody has to say yes again: it was in use already. With nothing in use
     yet the two best go once more, and both times together decide;
   - when none stands out, the ones that didn't fit yet get their go, and after that the team drafts new ones, with what it
     learned. What is in use now stays in use.
   Money counts first: once any of them brought money in, the one that earned most for every person who saw it is the best.

   Ideas from the leverage map have a number of their own to measure before and after (leverage.js), and what was agreed
   beforehand decides about each. Money that was spent is judged by what came in. The versions of a test are tried in the
   test itself, where the numbers come from the owner's sources (experiments.js).

   A version somebody sees a danger in is held back. The owner sees why, and can let it in. So does the owner say when to use
   one at once, to leave one out, or to stop. BENCHMARKS.md measures the rule: several at once, and the best one twice. */
import { need, clean, plural, sentence, and, OWNER, SYSTEM, TEAM } from './util.js';
import { judge, low, ruleText } from './leverage.js';
import { cap } from './plain.js';
import { twoProportion } from './stats.js';
import { HOURS, TO_LOSE, TRY_HOURS, cash, hoursText, mostOf } from './stakes.js';
import { sameBelief } from './edge.js';

/** How many versions run at the same time, at most. */
export const AT_ONCE = 4;
/** To be better than what works already, this many people did it, and it did this many times as well. */
export const FEW = 3;
export const CLEAR = 1.5;
/* Ten people for each version is a start, when there are that many. */
const START = 10;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** What counts as "did it" in a step, after "9 of 34 people"; and in a step of the owner's own. */
export const YARDS = { offer: 'said yes', pages: 'pressed the button', content: 'came because of it', ads: 'came because of it', service: 'got their answer from it' };
export const YARD = 'did what it asks';

/** Whether money decides: any of them brought some in. */
const byMoney = rows => rows.some(x => x && x.in > 0);
/** How well a version did: what it earned for every person who saw it, or else how many of them did it. */
export const scoreOf = (x, money) => (!x || !x.shown ? 0 : (money ? x.in - x.cost : x.did) / x.shown);

/** Better than what is in use now, and not by a hair: enough people did it, and it did much better, or the numbers are
    large enough to be sure of less than that. */
export function clearly(x, now, money = byMoney([x, now])) {
  if (x.did < FEW) return false;
  const a = scoreOf(x, money), b = Math.max(0, scoreOf(now, money));
  return a > b && (a >= b * CLEAR || (!money && now.shown > 0 && twoProportion(now.did, now.shown, x.did, x.shown).p < 0.05));
}

/** The one that stands out after a first go: { best, why }. rows: [{ id, shown, did, cost, in }]; now: the same for what is
    in use, or null. why: nobody, few or close when none does. */
export function standout(rows, now = null) {
  const money = byMoney([...rows, now]), order = [...rows].sort((a, b) => scoreOf(b, money) - scoreOf(a, money) || b.did - a.did || a.id.localeCompare(b.id));
  const top = order.find(x => x.did > 0 && scoreOf(x, money) > 0);
  if (!top) return { best: null, why: rows.some(x => x.did > 0) ? 'loss' : 'nobody' };
  if (!now) return { best: top.id, next: (order.find(x => x !== top && x.did > 0) || {}).id || null };
  return clearly(top, now, money) ? { best: top.id } : { best: null, why: top.did < FEW ? 'few' : 'close' };
}

/** Whether it holds the second time, with other people. x: this go; all: both goes together; other and otherAll: the same
    for what is in use now, or for the one that came second. now: which of these two it is.
    Next to what is in use it has to do better again. With nothing in use the team needs one to go on with, so then both
    goes together decide between the two, as long as somebody did it the second time as well. other: the one that came
    second wins; sum: the best one wins, though it didn't do better this time. */
export function holds(x, all, other = null, otherAll = null, now = true) {
  const money = byMoney([all, otherAll]);
  if (other && now) return x.did > 0 && scoreOf(x, money) > scoreOf(other, money) ? { held: true } : { held: false, why: 'luck' };
  const fits = (go, both) => !!go && go.did > 0 && both.did >= FEW && scoreOf(both, money) > 0, mine = fits(x, all);
  if (fits(other, otherAll) && (!mine || scoreOf(otherAll, money) > scoreOf(all, money))) return { held: true, other: true };
  if (!mine) return { held: false, why: !x.did ? 'luck' : all.did < FEW ? 'few' : 'loss' };
  return other && scoreOf(x, money) <= scoreOf(other, money) ? { held: true, sum: true } : { held: true };
}
/** How the one that won its second go did that: better "again", best over both goes "together", or "both" times while
    nobody did it for the one that was ahead. */
export const wonBy = go => (go.best === go.again ? (go.sum ? 'together' : 'again') : ((go.did || {})[go.again] || NOTHING).did ? 'together' : 'both');
const WON = { again: 'did it again with other people', together: 'did best over both times together', both: 'did it both times, and the one that was ahead didn’t' };

const add = (a, b) => ({ shown: a.shown + b.shown, did: a.did + b.did, cost: a.cost + b.cost, in: a.in + b.in, hours: a.hours + b.hours });
const NOTHING = { shown: 0, did: 0, cost: 0, in: 0, hours: 0 };
const smallest = (a, b) => a.draft.stakes.money - b.draft.stakes.money || a.draft.stakes.hours - b.draft.stakes.hours || a.id.localeCompare(b.id);

export class Tries {
  constructor(h) { this.h = h; }

  get(id) {
    const t = this.h.store.get('try', id);
    need(t, `There is no "${id}": nothing was tried with that id.`, 'not_found');
    return t;
  }

  list({ open, subject, kind } = {}) {
    return this.h.store.all('try').filter(t => (open == null || (t.state === 'open') === open) && (subject == null || t.subject === subject) && (!kind || t.kind === kind));
  }

  /** What runs side by side in a step now, or null. */
  on(step) { return this.list({ open: true, subject: step, kind: 'make' }).pop() || null; }

  /** The last that was tried in a step, once it has ended; or null. */
  last(step) { return this.list({ open: false, subject: step, kind: 'make' }).pop() || null; }

  /** The last that was tried in a step, when nothing came out of it and nothing else came since; or null. */
  fruitless(step) {
    const t = this.on(step) ? null : this.last(step);
    return t && !t.end.best && t.end.was === this.newest(step) ? t : null;
  }

  /** What the step made last, and how that stands: whatever happens to it afterwards came later. */
  newest(step) {
    const m = this.h.made.latest(step);
    return m ? [m.id, m.status, m.usedAt, m.endedAt].filter(Boolean).join(' ') : '';
  }

  /** Whether the owner can still ask for others: nobody asked for them yet, and the team isn't making them. */
  canAsk({ id, kind, subject, end }) {
    const t = kind === 'make' && this.h.workflow.has(subject) ? this.fruitless(subject) : null;
    return !!t && t.id === id && (end.by === OWNER ? !end.note : end.how !== 'stopped') && !this.h.meeting.openOn('make', subject);
  }

  save(t) {
    this.h.store.put('try', t.id, t, this.h.now());
    return t;
  }

  /* ---- what the owner can miss ---- */

  /** What the owner can miss, and what is left of it: { total, ref, most, lost, open, left, hours }, or null when the plan
      doesn't say. most: for one version. lost: what trying cost so far, less what it brought in. open: what runs now can
      still cost. What was earned makes room again, so the team gets bolder with profit and more careful with a loss. */
  room() {
    const total = this.h.autonomy.limit(TO_LOSE);
    if (!total) return null;
    const { lost, open } = this.spent(), week = this.h.autonomy.limit(TRY_HOURS), round = x => Math.round(x * 100) / 100;
    return { total: total.limit, ref: total.ref, most: mostOf(total.limit), lost: round(lost), open: round(open), left: round(Math.max(0, total.limit - lost - open)), hours: week ? week.limit : HOURS };
  }

  /** The owner says what they can miss in all, also when every try fails, and how many hours a week they have for it. Both
      become limits in the business PvE. From the next meeting on, what can be lost says who decides. Without hours that
      limit stays as it was. lang: what the PvE is written in. */
  canMiss(actor, { money, hours = null, lang = 'en' } = {}) {
    this.h.requireOwner(actor, 'Only the owner says what they can miss: it is their loss.');
    const root = this.h.pve.root(), cur = this.h.policy().currency, nl = lang === 'nl';
    need(root, 'There is no business PvE yet, and what you can miss becomes a limit in it. Make that first.', 'conflict');
    need(Number.isFinite(money) && money >= 0, 'Fill in how much money you can miss in all: 0 is a fine answer.');
    need(hours === null || (Number.isFinite(hours) && hours > 0), 'Fill in how many hours a week you have for it.');
    const was = this.room(), time = String(hours).replace('.', nl ? ',' : '.');
    const said = {
      [TO_LOSE]: [money, nl ? (money ? `Uitproberen mag in totaal hoogstens ${cash(money, cur)} kosten.` : 'Uitproberen mag geen geld kosten.') : money ? `Trying things out may cost at most ${cash(money, cur)} in all.` : 'Trying things out may cost no money.'],
      ...(hours === null ? {} : { [TRY_HOURS]: [hours, nl ? `De eigenaar heeft hoogstens ${time} uur per week om dingen uit te proberen.` : `The owner has at most ${time} ${hours === 1 ? 'hour' : 'hours'} a week to try things out.`] }),
    };
    const changes = Object.entries(said).flatMap(([name, [value, text]]) => {
      const metric = `${name} <= ${value}`, at = ['constraints', 'requirements'].map(section => ({ section, item: root[section].find(x => x.metric && x.metric.name === name) })).find(x => x.item);
      if (!at) return [{ op: 'add', section: 'constraints', item: { text, metric, from: ['owner'] } }];
      return at.item.metric.value === value ? [] : [{ op: 'update', section: at.section, id: at.item.id, item: { text, metric } }];
    });
    return changes.length ? this.h.pve.applyAll(OWNER, root.id, changes, was ? 'What the owner can miss changed' : 'What the owner can miss for trying things out') : root;
  }

  spent() {
    let cost = 0, got = 0, open = 0;
    for (const t of this.list()) {
      if (t.fund) continue; /* money a growth's fund earned is a limit of its own */
      const gone = (go, running = []) => { for (const [id, x] of Object.entries(go.did || {})) if (id !== 'now' && t.how !== 'measure' && !running.includes(id)) { cost += x.cost; got += x.in; } };
      t.goes.forEach(go => gone(go));
      if (t.state !== 'open' || !t.go) continue;
      for (const id of t.go.ids) open += Math.max(this.version(t, id).draft.stakes.money, ((t.go.did || {})[id] || NOTHING).cost || 0);
      gone(t.go, t.go.ids); /* what was left out of this go cost what it cost */
    }
    for (const x of this.h.experiments.quickSpend()) { cost += x.cost; got += x.in; open += x.open; }
    return { lost: Math.max(0, cost - got), open };
  }

  /* ---- a try ---- */

  version(t, id) {
    const v = [...t.versions, ...t.held].find(x => x.id === id);
    need(v, `${t.id} has no version ${id}. There are: ${[...t.versions, ...t.held].map(x => x.id).join(', ')}.`, 'not_found');
    return v;
  }

  /** The meeting's small versions go to real people (meeting.js). safe: these; aside: the ones that are held back, each with
      why. Gives the work the meeting came to. */
  start(round, safe, aside = []) {
    const { kind, subject } = round.work, id = `try-${this.h.store.next('try')}`, at = this.h.now();
    const step = kind === 'make' ? this.h.workflow.step(subject) : null;
    need(kind !== 'make' || step, 'The owner took this step out of the workflow.', 'conflict');
    /* What is in use now runs along, unless it has had its time: last week's posts, or an offer for another group. */
    const how = kind === 'spend' ? 'money' : step.sheet ? 'measure' : 'count', now = how === 'count' && step.repeat !== 'week' ? this.h.made.inUse().find(m => m.step === subject && !this.h.made.passed(m)) : null;
    const cards = [...safe].sort(smallest), named = (list, from) => list.map((c, i) => ({ id: LETTERS[from + i], draft: c.draft, text: c.text, ...(c.n > 1 ? { n: c.n } : {}), ...(c.why && c.why.length ? { why: c.why } : {}), ...(c.dangers ? { dangers: c.dangers } : {}) }));
    const t = {
      id, kind, subject, how, name: step ? step.name : '', yard: YARDS[subject] || YARD, round: round.id, rounds: this.h.workflow.rounds(), at, state: 'open',
      ...(kind === 'spend' && subject ? { fund: subject } : {}), ...(how === 'count' ? this.h.made.fits(step) : {}), ...(now ? { now: { id: now.id, title: now.title, parts: now.parts } } : {}),
      versions: named(cards, 0), held: named(aside, cards.length), goes: [], go: null,
    };
    this.h.store.insert('try', id, t, at);
    this.h.log(SYSTEM, 'try.started', id, { subject, name: t.name, versions: t.versions.length, held: t.held.length });
    this.begin(t, t.versions.map(v => v.id));
    const { go } = this.get(id);
    return { kind: 'try', id, note: go ? `${plural(go.ids.length, 'version')} side by side, with real people (${id}).` : this.says(this.get(id)) };
  }

  /** Starts a go with as many of these as fit in what the owner can miss and in a week of their time. When not even one
      fits any more, the smallest goes, and the owner reads by how much it is over. again: the one that did best before. */
  begin(t, ids, again = null) {
    const room = this.room(), left = t.fund ? this.h.growth.left(this.h.growth.get(t.fund)) : room ? room.left : 0, hours = room ? room.hours : HOURS, out = [];
    let cost = 0, time = 0;
    for (const id of ids) {
      const s = this.version(t, id).draft.stakes;
      if (!again && (out.length >= AT_ONCE || cost + s.money > left + 1e-9 || (out.length && time + s.hours > hours + 1e-9))) continue;
      out.push(id);
      cost += s.money; time += s.hours;
    }
    if (!out.length) { out.push(ids[0]); cost = this.version(t, ids[0]).draft.stakes.money; }
    if (t.kind === 'spend') return this.spend(t, out, ids);
    const over = Math.round((cost - left) * 100) / 100, crowd = t.how === 'count' && !again ? this.crowd(t, out.length) : null;
    t.go = { n: t.goes.length + 1, at: this.h.now(), ids: out, ...(again ? { again } : {}), ...(over > 0 ? { over } : {}), ...(crowd ? { crowd } : {}), did: {} };
    return this.save(t);
  }

  /** When these are for one small group: about how many people there are in it, and how many of them can see each version
      now while enough are left for the best ones to go once more. null when there are plenty, or nobody knows. */
  crowd(t, n) {
    const { group } = (t.aims && this.h.made.beachNow()) || {}, now = t.now ? 1 : 0;
    if (!group || !group.size) return null;
    const had = t.goes.flatMap(go => Object.values(go.did || {})).reduce((sum, x) => sum + x.shown, group.counts.asked || 0);
    const each = Math.max(0, Math.floor((group.size - had) / (n + now + (now ? 2 : Math.min(2, n)))));
    return each < START ? { size: group.size, each } : null;
  }

  /** Money that may be spent goes out at once, within the budget of the day. What isn't allowed is left out, with why. */
  spend(t, out, ids) {
    const round = this.h.meeting.get(t.round), at = this.h.now(), granted = [];
    for (const id of out) {
      const v = this.version(t, id), { id: spent } = this.h.spend.adopt(v.draft, round, { tried: t.id }), s = this.h.spend.get(spent);
      v.spend = spent;
      if (s.status === 'granted') granted.push(id); else { v.out = at; v.no = s.blocked.join(' '); }
    }
    if (granted.length) { t.go = { n: t.goes.length + 1, at, ids: granted, did: {} }; return this.save(t); }
    const rest = ids.filter(id => !out.includes(id));
    return rest.length ? this.begin(t, rest) : this.end(t, 'refused');
  }

  /** The ones that wait for a go of their own. */
  waiting(t) {
    const had = new Set([...t.goes.flatMap(g => g.ids), ...(t.go ? t.go.ids : [])]);
    return t.versions.filter(v => !v.out && !had.has(v.id)).map(v => v.id);
  }

  /** What people did with a version so far, in all its goes; now: for what is in use. */
  tally(t, id) {
    return t.goes.reduce((all, go) => ((go.did || {})[id] ? add(all, { ...NOTHING, ...go.did[id] }) : all), NOTHING);
  }

  /* ---- the owner ---- */

  owner(actor, id, why) {
    this.h.requireOwner(actor, why);
    const t = this.get(id);
    need(t.state === 'open', `${id} is over: ${this.says(t, { you: true })}`, 'conflict');
    return t;
  }

  /** What people did, by the owner: rows is { A: { shown, did, cost, in, hours, saw }, now: … }, every number a total for this
      go; for an idea { before, after, minutes, note }, and for money that was spent { in, saw }. saw: what happened that
      nobody was looking for. done: everybody saw them, so the numbers decide. */
  fill(actor, id, rows, { done = false } = {}) {
    return this.h.store.tx(() => {
      const t = this.owner(actor, id, 'Only the owner says what people did: it happened in the real world.');
      for (const [key, row] of Object.entries(rows && typeof rows === 'object' ? rows : {})) {
        need(t.go.ids.includes(key) || (key === 'now' && t.now), `Version ${key} isn’t with people now. These are: ${[...(t.now ? ['now'] : []), ...t.go.ids].join(', ')}.`, 'conflict');
        t.go.did[key] = this.row(t, key, row && typeof row === 'object' ? row : {}, t.go.did[key]);
      }
      this.save(t);
      this.h.log(OWNER, 'try.filled', id, { subject: t.subject, name: t.name, go: t.go.n, did: t.go.did, ...(done ? { done: true } : {}) });
      return done ? this.h.edge.during(t.versions.map(v => (v.draft.sheet || {}).belief), () => this.settle(t)) : t;
    });
  }

  /** What ideas that ran next to each other showed about what others don't see (edge.js). The one the team builds on now
      has its test with it (made.js). */
  shows(b) {
    return this.list({ kind: 'make' }).filter(t => t.how === 'measure').flatMap(t => t.goes.filter(go => go.why !== 'stopped').flatMap(go => go.ids
      .filter(id => (go.did[id] || {}).text && !(t.end && t.end.made && t.end.best === id) && sameBelief(this.version(t, id).draft.sheet.belief, b))
      .map(id => ({ is: go.did[id].held ? 'yes' : 'no', try: t.id, version: id, title: this.title(t, id), text: go.did[id].text, at: go.until }))));
  }

  row(t, key, row, was = {}) {
    const name = key === 'now' ? 'what is in use now' : `version ${key}`, saw = row.saw === undefined ? was.saw : clean(row.saw, 400);
    const number = (k, what, whole = false) => {
      const x = row[k] == null || row[k] === '' ? was[k] ?? 0 : Number(row[k]);
      need(Number.isFinite(x) && x >= 0 && (!whole || Number.isInteger(x)), `${what} for ${name} is a ${whole ? 'whole ' : ''}number, 0 or more.`);
      return x;
    };
    const more = saw ? { saw } : {};
    if (t.how === 'measure') {
      const v = this.version(t, key), minutes = row.minutes == null || row.minutes === '' ? was.minutes ?? null : number('minutes', 'The time it took');
      const given = Object.fromEntries(['before', 'after'].map(k => [k, row[k] == null || row[k] === '' ? was[k] : Number(row[k])]));
      const { held, text, far } = judge(v.draft.sheet.measure, given.before, given.after);
      return { ...given, minutes, held, far: far === Infinity ? 1e9 : far, text, ...more };
    }
    if (t.how === 'money') return { ...NOTHING, cost: this.version(t, key).draft.amount, in: number('in', 'What came in'), hours: number('hours', 'The time it took'), ...more };
    const out = { shown: number('shown', 'How many people saw it', true), did: number('did', 'How many did it', true), cost: number('cost', 'What it cost'), in: number('in', 'What came in'), hours: number('hours', 'The time it took'), ...more };
    need(out.did <= out.shown, `More people did it than saw it, for ${name}: ${out.did} of ${out.shown}.`);
    return out;
  }

  /** Everybody saw them. What they did decides what happens next. */
  settle(t) {
    const go = t.go, did = go.did, all = [...(t.now && t.how === 'count' ? ['now'] : []), ...go.ids];
    const missing = all.filter(id => (t.how === 'count' ? !(did[id] && did[id].shown) : !did[id]));
    const many = missing.length > 1, out = t.kind === 'make' && missing.some(id => id !== 'now');
    need(!missing.length, `${t.how === 'count' ? 'Nobody saw' : 'Nothing is filled in for'} ${and(missing.map(id => (id === 'now' ? 'what is in use now' : `version ${id}`)))} yet. Fill ${many ? 'them' : 'it'} in${out ? `, or leave ${many && !missing.includes('now') ? 'them' : 'it'} out` : t.kind === 'spend' ? ': when nothing came in, that is 0' : ''}.`, 'conflict');
    const over = (end) => { t.goes.push({ ...go, until: this.h.now(), ...end }); t.go = null; this.save(t); };
    const rest = why => { const next = this.waiting(t); return next.length ? this.begin(t, next) : this.end(t, why); };
    if (t.how === 'measure') {
      const best = go.ids.filter(id => did[id].held).sort((a, b) => did[b].far - did[a].far)[0];
      over({ best: best || null, ...(best ? {} : { why: 'none' }) });
      return best ? this.end(t, 'held', best) : rest('none');
    }
    if (t.how === 'money') {
      const best = go.ids.filter(id => did[id].in > did[id].cost).sort((a, b) => did[b].in - did[b].cost - did[a].in + did[a].cost)[0];
      over({ best: best || null, ...(best ? {} : { why: 'loss' }) });
      return best ? this.end(t, 'held', best) : rest('none');
    }
    const row = id => ({ id, ...NOTHING, ...did[id] }), now = t.now ? row('now') : null;
    if (!go.again) {
      const { best, next, why } = standout(go.ids.map(row), now);
      over(best ? { best, ...(next ? { next } : {}) } : { best: null, why });
      return best ? this.begin(t, [best, ...(!now && next ? [next] : [])], best) : rest('none');
    }
    const other = go.ids.find(id => id !== go.again), both = id => add(this.tally(t, id), row(id));
    const v = holds(row(go.again), both(go.again), now || (other ? row(other) : null), now ? both('now') : other ? both(other) : null, !!now);
    const best = v.held ? (v.other ? other : go.again) : null;
    over(best ? { best, ...(v.sum ? { sum: true } : {}) } : { best: null, why: v.why });
    return best ? this.end(t, 'held', best) : rest(v.why === 'luck' ? 'luck' : 'none');
  }

  /** The owner uses one of them at once: it is the owner's loss when that turns out to be luck. */
  use(actor, id, version) {
    return this.h.store.tx(() => {
      const t = this.owner(actor, id, 'Only the owner uses one before people have decided.');
      need(t.kind === 'make', `${id} is about money that was spent: fill in what came in.`, 'conflict');
      const v = this.version(t, version);
      need(!t.held.includes(v), `Version ${version} is held back. Let it in first.`, 'conflict');
      need(!v.out, `Version ${version} was left out.`, 'conflict');
      return this.end(this.stopGo(t), 'owner', v.id, OWNER);
    });
  }

  /** The owner leaves one out of this go, and out of what comes after. What people did with it until then stays known. */
  leave(actor, id, version) {
    return this.h.store.tx(() => {
      const t = this.owner(actor, id, 'Only the owner leaves one out.');
      need(t.kind === 'make', `${id} is about money that was spent already: fill in what came in. Nothing is 0.`, 'conflict');
      const v = this.version(t, version);
      need(t.versions.includes(v) && !v.out, `Version ${version} doesn’t run.`, 'conflict');
      const ids = t.go.ids.filter(x => x !== version), next = this.waiting(t).filter(x => x !== version);
      need(ids.length || next.length || (t.go.again && t.go.again !== version), 'This is the last one. Stop trying instead, and say what should be different.', 'conflict');
      v.out = this.h.now();
      this.h.log(OWNER, 'try.left', id, { subject: t.subject, name: t.name, version });
      if (!ids.length) { this.stopGo(t); return this.begin(t, next); }
      const { again, ...go } = t.go;
      /* Without the one that had to prove itself, the other one does. */
      t.go = { ...go, ids, ...(again ? { again: again === version ? ids[0] : again } : {}) };
      return this.save(t);
    });
  }

  /** The owner lets one in that was held back, knowing what somebody warned for. When it is about money, that goes out at
      once, within the budget of the day. */
  letIn(actor, id, version) {
    return this.h.store.tx(() => {
      const t = this.owner(actor, id, 'Only the owner lets one in that was held back: it is the owner’s loss when it goes wrong.');
      const v = t.held.find(x => x.id === version);
      need(v, `Version ${version} isn’t held back.`, 'conflict');
      need(!t.go.again, 'The best one is being tried again now. Wait for that, or stop.', 'conflict');
      const spent = t.kind === 'spend' ? this.h.spend.get(this.h.spend.adopt(v.draft, this.h.meeting.get(t.round), { tried: t.id }).id) : null;
      need(!spent || spent.status === 'granted', spent && spent.blocked ? spent.blocked.join(' ') : '', 'blocked');
      t.held = t.held.filter(x => x !== v);
      t.versions.push({ ...v, ...(spent ? { spend: spent.id } : {}), let: this.h.now() });
      t.go.ids.push(v.id);
      this.h.log(OWNER, 'try.let_in', id, { subject: t.subject, name: t.name, version });
      return this.save(t);
    });
  }

  /** The owner stops trying these. note: what should be different, and then the team makes others. Without it the team
      goes on without them. */
  stop(actor, id, note) {
    return this.h.store.tx(() => this.end(this.stopGo(this.owner(actor, id, 'Only the owner stops a try.')), 'stopped', null, OWNER, clean(note, 1000)));
  }

  /** After a try that came to nothing, or that the owner stopped, the owner wants others after all, and says what should
      be different. */
  again(actor, id, note) {
    this.h.requireOwner(actor, 'Only the owner asks for others.');
    return this.h.store.tx(() => {
      const t = this.get(id);
      note = clean(note, 1000);
      need(t.kind === 'make' && t.state === 'done' && !t.end.best, t.state === 'open' ? `${id} is still with people. Stop it first, and say what should be different.` : `${id} came to something: send that back instead.`, 'conflict');
      need(this.h.workflow.has(t.subject), `“${t.name}” isn’t in the workflow, so nobody would make it again. Plug the step in first.`, 'conflict');
      const last = this.fruitless(t.subject);
      need(last && last.id === id, `There is something newer than ${id}.`, 'conflict');
      need(note, 'Say what should be different, so the team can make others.');
      this.h.log(OWNER, 'try.again', id, { subject: t.subject, name: t.name, note });
      return this.save({ ...t, end: { ...t.end, by: OWNER, note } });
    });
  }

  /** A go that ends before everybody saw them: what is filled in stays, and nothing is decided on it. */
  stopGo(t) {
    if (t.go) { t.goes.push({ ...t.go, until: this.h.now(), best: null, why: 'stopped' }); t.go = null; }
    return t;
  }

  /** It is over. how: held (it did it again), luck, none, refused (nobody may spend it today), owner (the owner chose) or
      stopped. The one that holds is what the team works from now. Then the agents say what it taught them (meeting.js),
      when anything happened that can teach them something. */
  end(t, how, best = null, by = SYSTEM, note = '') {
    t.state = 'done';
    t.end = { at: this.h.now(), by, how, best, ...(note ? { note } : {}), ...(t.kind === 'make' && !best ? { was: this.newest(t.subject) } : {}) };
    this.save(t);
    let work = null;
    if (best && t.kind === 'make') {
      const x = (t.goes.at(-1).did || {})[best] || {}, trial = t.how === 'measure' && x.text ? { before: x.before, after: x.after, minutes: x.minutes, note: x.saw || '', held: x.held, at: t.end.at } : null;
      const m = this.h.made.adoptTried(this.version(t, best).draft, t.subject, { try: t.id, version: best, ...(t.how === 'count' ? this.tally(t, best) : {}) }, trial, by);
      t.end.made = m.id;
      this.save(t);
      work = { kind: 'made', id: m.id, note: `${m.id}, “${m.title}”, is in use.` };
    }
    this.h.log(by, 'try.ended', t.id, { subject: t.subject, name: t.name, how, best, ...(best ? { title: this.title(t, best) } : {}) });
    this.h.meeting.happened(t.round, { goes: !!best, why: this.says(t), ...(work ? { work } : {}), learn: t.goes.some(g => Object.values(g.did || {}).some(x => x.shown || x.in || x.text)) });
    return this.get(t.id);
  }

  /** What runs side by side in a step stops, because of something else that happened. */
  stopOn(step, note) {
    const t = this.on(step);
    if (t) this.end(this.stopGo(t), 'stopped', null, SYSTEM, note);
  }

  /** What was tried for a group, a model or a need that has changed since, or in a step that is gone, stops. */
  letGo(note = 'What these were made for has changed since, so the team makes others.') {
    for (const t of this.list({ open: true, kind: 'make' })) {
      if (!this.h.workflow.has(t.subject)) this.end(this.stopGo(t), 'stopped', null, SYSTEM, 'The owner took this step out of the workflow.');
      else if (t.how === 'count' && this.h.made.passed({ by: TEAM, status: 'waiting', step: t.subject, ...(t.goesWith ? { goesWith: t.goesWith } : {}), ...(t.aims ? { aims: t.aims } : {}), ...(t.sees ? { sees: t.sees } : {}) })) this.end(this.stopGo(t), 'stopped', null, SYSTEM, note);
    }
  }

  /* ---- in words ---- */

  title(t, id) {
    const v = this.version(t, id);
    return v.draft.title || v.draft.purpose || v.text;
  }

  /** What people did with one, in words: "9 of 34 people said yes". */
  didText(t, x, { bare = false } = {}) {
    if (!x) return 'nothing filled in yet';
    if (t.how === 'measure') return x.text ? low(x.text.replace(/\.$/, '')) : `from ${x.before} to ${x.after}`;
    const money = this.moneyText(x);
    if (t.how === 'money') return money;
    return `${x.did.toLocaleString('en-US')} of ${plural(x.shown, 'person', 'people')} ${t.yard}${money && !bare ? `, ${money}` : ''}`;
  }

  /** The money of one: "€60 came in and it cost €10", or '' when there was none. */
  moneyText(x) {
    const cur = this.h.policy().currency;
    return x.in || x.cost ? `${x.in ? `${cash(x.in, cur)} came in` : 'nothing came in'}${x.cost ? ` and it cost ${cash(x.cost, cur)}` : ''}` : '';
  }

  /** How something the team made got there, when real people decided on it or the owner did before them; or ''. */
  cameFrom(m, { you = false } = {}) {
    const t = m.tried && this.h.store.get('try', m.tried.try);
    if (!t || t.how !== 'count') return '';
    return t.end && t.end.how === 'owner' ? `${you ? 'You' : 'The owner'} chose it before people had decided${m.tried.shown ? `: ${this.didText(t, m.tried)} so far` : ''}.` : `Real people decided for it, in two goes: ${this.didText(t, m.tried)}.`;
  }

  /** Why a go went the way it did, in one sentence. */
  whyText(why, { you = false } = {}) {
    return {
      nobody: 'Nobody did what it asks.', loss: 'They cost more than they brought in.', few: `Fewer than ${FEW} people did it, and that says too little.`,
      close: `None did clearly better than what ${you ? 'you use' : 'is in use'} now.`, luck: 'The best one didn’t do it again with other people, so it was luck.',
      none: 'None did what was agreed beforehand.', stopped: '',
    }[why] || '';
  }

  /** Where it is, or how it ended, in one or two sentences. you: for the owner. */
  says(t, { you = false } = {}) {
    const last = t.goes.at(-1), name = id => `“${this.title(t, id)}”`;
    if (t.state === 'open') {
      if (t.go.again) return `${name(t.go.again)} did best: ${this.didText(t, last.did[t.go.again])}. That can be luck, so it goes once more, with other people.`;
      const n = t.go.ids.length, [what, by] = { count: ['version', 'what people do'], measure: ['idea', `what ${you ? 'you measure' : 'the owner measures'}`], money: ['small amount', 'what comes in'] }[t.how];
      return `${plural(n, what)}${n > 1 || t.now ? ' side by side' : ''}${t.now ? `, next to what ${you ? 'you use' : 'is in use'} now` : ''}: ${by} decides.`;
    }
    const { how, best, by, note } = t.end;
    if (how === 'held' && t.how === 'measure') return `${name(best)} works. ${cap(sentence(this.didText(t, last.did[best])))} The team works from it now.`;
    if (how === 'held') return t.kind === 'spend' ? `${name(best)} earned back more than it cost: ${this.didText(t, last.did[best])}.` : `${name(best)} ${WON[wonBy(last)]}: ${this.didText(t, this.tally(t, best))}. The team works from it now.`;
    if (how === 'owner') return `${you ? 'You' : 'The owner'} chose ${name(best)} before people had decided.`;
    if (how === 'refused') return `Nobody may spend this today. ${t.versions.map(v => v.no).filter(Boolean).join(' ')}`;
    if (how === 'stopped') return `${by === OWNER ? `${you ? 'You' : 'The owner'} stopped it.` : 'It stopped.'}${note ? ` ${sentence(note)}` : ''}`;
    return `${this.whyText((last && last.why) || how, { you })} ${t.now ? `What ${you ? 'you use' : 'is in use'} now stays.` : ''}`.trim();
  }

  /** Every version with what people did in all, best first: [{ id, title, text, saw, state }]. */
  rows(t) {
    const all = t.versions.map(v => {
      const did = [...t.goes, ...(t.go ? [t.go] : [])].map(g => (g.did || {})[v.id]).filter(Boolean), sum = t.how === 'measure' ? did.at(-1) : did.length ? did.reduce((a, x) => add(a, { ...NOTHING, ...x }), NOTHING) : null;
      return { id: v.id, title: this.title(t, v.id), did: sum || null, text: sum ? this.didText(t, sum) : v.out ? 'left out' : 'not tried', saw: did.map(x => x.saw).filter(Boolean), ...(v.out ? { out: true } : {}) };
    });
    const money = byMoney(all.map(x => x.did)), far = x => (!x.did ? -2 : t.how === 'measure' ? x.did.far : t.how === 'money' ? x.did.in - x.did.cost : scoreOf(x.did, money));
    return all.sort((a, b) => far(b) - far(a) || a.id.localeCompare(b.id));
  }

  /** What one try taught, for whoever makes the next thing: what people did with each version, what nobody was looking for,
      what the agents said about it afterwards, and what still wasn't tried. */
  lesson(t, { you = false } = {}) {
    const rows = this.rows(t), saw = rows.flatMap(r => r.saw.map(x => `“${x}” (${r.title})`));
    const never = [...t.versions.filter(v => !v.out && !rows.find(r => r.id === v.id).did), ...t.held].map(v => ({ text: this.title(t, v.id), dangers: v.dangers }));
    return [
      `${t.name || 'Spending'} (${t.id}): ${rows.filter(r => r.did).map(r => `“${r.title}”: ${r.text}`).join('; ') || 'nothing was filled in'}.`, this.says(t, { you }),
      saw.length ? `Nobody was looking for this: ${saw.join('; ')}.` : '', this.afterwards(t.round, never),
    ].filter(Boolean).join(' ');
  }

  /** What a quick test taught, in the same way. Its own numbers say what people did. */
  lessonOf(e) {
    return [`Test (${e.id}), “${e.title}”: ${sentence(e.result ? e.result.summary : e.stop.reason)}`, this.afterwards(e.quick.round, [...e.quick.left, ...e.quick.held])].filter(Boolean).join(' ');
  }

  /** What the team said about it once real people had decided, and what is still waiting: [{ text, dangers }]. */
  afterwards(roundId, never) {
    const round = this.h.store.get('round', roundId), said = round && round.state === 'closed' ? round.taught || [] : [];
    return [
      said.length ? `What it taught, by the team: ${said.map(x => sentence(x.text)).join(' ')}` : '',
      never.length ? `Not tried yet: ${never.map(v => `“${v.text}”${v.dangers ? `, held back because of a danger: ${v.dangers.map(d => d.what.replace(/\.$/, '')).join('; ')}` : ''}`).join('; ')}.` : '',
    ].filter(Boolean).join(' ');
  }

  /** What happened after a meeting left it to real people: [line], for whoever took part. */
  story(round, { you = false } = {}) {
    const { work } = round.decision, t = this.list().find(x => x.round === round.id);
    if (t) return [this.says(t, { you }), ...this.rows(t).filter(r => r.did).flatMap(r => [`“${r.title}”: ${r.text}.`, ...r.saw.map(x => `Nobody was looking for this: “${x}” (“${r.title}”).`)])];
    const e = work && work.kind === 'experiment' ? this.h.experiments.get(work.id) : null;
    return !e ? [] : [e.result ? e.result.summary : e.stop ? e.stop.reason : e.quick && e.quick.first ? e.quick.first.summary : `${e.id}, “${e.title}”: what people do decides.`];
  }

  /** All of it in numbers, for a pit stop, a report or a document: { ended, versions, worked: [title], total, lost, left },
      or null when nothing was tried yet. worked: what was good enough to keep, the newest first. */
  record() {
    const tries = this.list({ open: false }).filter(t => t.goes.some(g => Object.keys(g.did || {}).length)), tests = this.h.experiments.quick({ ended: true });
    if (!tries.length && !tests.length) return null;
    const room = this.room(), held = [
      ...tries.filter(t => t.end.how === 'held').map(t => ({ at: t.end.at, title: this.title(t, t.end.best) })),
      ...tests.filter(e => e.result && e.result.winner).map(e => ({ at: e.result.decidedAt, title: e.variants.find(v => v.id === e.result.winner).name })),
    ];
    return {
      ended: tries.length + tests.length, versions: tries.reduce((n, t) => n + this.rows(t).filter(r => r.did).length, 0) + tests.reduce((n, e) => n + e.variants.length - 1, 0),
      worked: held.sort((a, b) => b.at.localeCompare(a.at)).map(x => x.title), ...(room ? { total: room.total, lost: room.lost, left: room.left } : {}),
    };
  }

  /** The lessons of what was tried last, quick tests too, newest first. step: only of that step of the workflow, "test" for
      the tests, or "" for money that was spent. not: of every step but that one. */
  lessons({ step, not = null, last = 5, you = false } = {}) {
    const asked = of => (step == null || of === step) && of !== not;
    const tries = this.list({ open: false }).filter(t => asked(t.kind === 'make' ? t.subject : '')).map(t => ({ at: t.end.at, text: () => this.lesson(t, { you }) }));
    const tests = asked('test') ? this.h.experiments.quick({ ended: true }).map(e => ({ at: e.result ? e.result.decidedAt : e.stop.at, text: () => this.lessonOf(e) })) : [];
    return [...tries, ...tests].sort((a, b) => a.at.localeCompare(b.at)).slice(-last).reverse().map(x => x.text());
  }
}

/** How the owner goes about it, now that these are with real people: what to do, in a sentence or two each. */
export function howTo(t) {
  const n = t.go.ids.length, { yard } = t, many = n > 1 || !!t.now, { size, each } = t.go.crowd || {};
  if (t.how !== 'count') return [];
  const few = !size ? '' : each >= FEW ? `There are about ${size.toLocaleString('en-US')} people in this group, so take ${each}${many ? ' for each' : ''}: then enough are left for ${n > 1 ? 'the best ones' : 'it'} to go once more.`
    : `There are only about ${size.toLocaleString('en-US')} people in this group, so leave some who haven’t seen ${many ? 'any' : 'it'}: ${n > 1 ? 'the best ones go' : 'it goes'} once more.`;
  return t.go.again ? ['Only people who haven’t seen any of these yet count now.', `Write down how many saw ${t.now || n > 1 ? 'each of them' : 'it'}, and how many ${yard}.`]
    : [many ? `Show each one to other people, about as many for each. ${few || 'Ten people is a start.'}` : `Show it to a few people. ${few || 'Ten is a start.'}`, `Write down how many saw it, and how many ${yard}. What people say they would do doesn’t count.`];
}

/** What to measure for each idea, now that these are with the owner: the same measure in one sentence. */
export function measures(t) {
  if (t.how !== 'measure') return [];
  const rules = new Map(), all = t.go.ids.map(id => t.versions.find(v => v.id === id));
  for (const { id, draft: { sheet: { measure } } } of all) { const text = `measure ${measure.what}, before and after. It has to go ${ruleText(measure)}.`; rules.set(text, [...(rules.get(text) || []), id]); }
  return [...rules].map(([text, ids]) => `For ${and(ids)}, ${text}`);
}

/** What the owner fills in for one version, by how it is decided: which numbers, an example to type, and what that is. */
export const FILL = {
  count: [['shown', 'did', 'in', 'cost', 'hours'], '--shown 20 --did 6', 'what people did'], measure: [['before', 'after', 'minutes'], '--before 40 --after 31', 'what you measured'], money: [['in', 'hours'], '--in 24', 'what came in'],
};

/** What is left of what the owner can miss, in a few sentences. room: as in Tries.room. */
export function roomText(room, currency, { you = false } = {}) {
  const { total, lost, open, left, most, hours } = room, c = x => cash(x, currency);
  return [
    total ? `${c(left)} is left of the ${c(total)} that ${you ? 'you' : 'the owner'} can miss in all on trying things out.` : `Trying things out may cost no money, so only what is free is tried. ${you ? 'You decide' : 'The owner decides'} on the rest.`,
    ...(total ? [`${lost ? `${c(lost)} is gone` : 'Nothing is gone'}${open ? `, and what runs now can still cost ${c(open)}` : ''}. One try may cost at most ${c(most)}.`] : []),
    `${you ? 'You have' : 'The owner has'} ${hoursText(hours)} a week for it.`,
  ].join(' ');
}

/** The record of what was tried, in one or two sentences. you: for the owner. */
export function recordText(r, currency, { you = false } = {}) {
  const n = r.worked.length, names = r.worked.slice(0, 3).map(x => `“${x}”`).join(', ');
  return `${plural(r.versions, 'version')} went to real people, side by side. ${n ? `${n === 1 ? 'One was' : `${n} were`} good enough to keep: ${names}${n > 3 ? ' and more' : ''}.` : 'None was good enough to keep.'}`
    + (r.total == null ? '' : ` ${r.lost ? cash(r.lost, currency) : 'Nothing'} is gone of the ${cash(r.total, currency)} that ${you ? 'you' : 'the owner'} can miss.`);
}
