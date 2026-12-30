/* What the team makes in a step of the workflow (workflow.js): an offer, a marketing and sales funnel, a
   content plan, or whatever a step of the owner's own asks for. Every agent drafts its own version, the
   team picks one in a meeting (meeting.js), and that becomes the team's. The steps after it, and every
   later meeting, work from what is in use.

   A step can wait for the owner's yes. The owner then uses what was made, changes it, or sends it back
   with what should be different, and that answer scores the team's forecast. The owner can do the same
   later with anything that is in use already, but then there is no forecast to score.

   An idea from the leverage map (leverage.js) is tried before it is used. After the owner's yes, the owner
   does its test once, for free, and fills in what was measured. What was agreed beforehand decides: the
   idea holds and the team builds on it, or it is dropped and the team looks for another with what it
   learned. That outcome scores the team's forecast, so here too only the real world counts. What the idea is
   worth to people, the opportunity cost it saves, is a guess until the owner fills in what they said.

   A business model (model.js) says what has to be true for it to work, and that is a guess too until the
   owner finds out. What isn't true sends the model back: the team makes another one, with what the owner
   found out, and nothing that turned out wrong can be in it again. What the team made for the old model
   follows, step by step.

   A business that was taken apart (apart.js) is there to learn from. The owner can have several of them taken
   apart, one after the other, and the team learns from each that is in use.

   The lowest hanging fruit (beachhead.js) is a guess until the owner has asked a few people of every group. What
   they did decides which group is the beachhead, and the steps after it work for that group alone. The owner
   fills in what happens there, and makes the group smaller while not everybody in it needs the same. Once it is
   captured completely the team looks for the people next to them, over and over, until the owner says that nobody
   is left. When a group hangs too high, or the owner gives up on it, the team looks for another with what was
   learned. What these people need is a guess as well, side by side (needs.js), until they say it or the owner sees
   it. When it turns out to be something else, the team makes again what it made on that guess.

   What the team makes for customers rests on what this business sees about the problem and others don't (edge.js). That
   is a belief until what people do shows who is right. When it turns out not to be so, the team makes again what it made
   on it.

   Once the plan says what the owner can miss, what customers see is tried first, when little can be lost with it: the
   versions of several agents run side by side, and what people do decides which one the team works from (tries.js). What
   can cost more always waits for the owner's yes, whatever the step says.

   A pit stop (pitstop.js) comes with advice: go on, change the PvE, or stop. The owner doesn't use it but
   decides on it, and what the owner decides is carried out at once: the changes the owner takes over make
   one new version of the PvE, and stop pauses everything. */
import { need, clean, list, dayOf, plural, sentence, timeText, OWNER, SYSTEM, TEAM } from './util.js';
import { checkCopy } from './rules.js';
import { VALUE, checkSheet, checkSaves, judge, savesOf, savesText, sheetLines, trialText } from './leverage.js';
import { FOUND, MODEL, QUESTIONS, carried, checkModel, foundOut, modelLines, modelText, sameWords, startFor } from './model.js';
import { APART, MAX_APART, SIDES, apartText, checkApart, checkSubject, lessons, questionOf, sameSubject, subjectName, subjectText, takenText } from './apart.js';
import { BEACH, aimText, beachLines, beachText, carriedCounts, carriedNeeds, checkBeach, checkCounts, checkSeen, countAgain, isWon, narrowed, needsFound, needsText, progressOf, ringsOf, sideFor, standingOf, triedOf, triedText, verdictOf, verdictText } from './beachhead.js';
import { hasNeed, learnNeed, needKept, needOf, restsOn, sideIn, turned } from './needs.js';
import { ADVICE_ON } from './pitstop.js';
import { SECTIONS } from './pve.js';
import { reasonsOf } from './stakes.js';
import { sameBelief } from './edge.js';

const DAY = 86400000;
/** Whether what a step makes goes with the business model and is made for the beachhead: the offer does, and
    looking back on a test doesn't. */
const follows = s => !(s.sheet || s.model || s.review || s.needsTest || s.apart || s.beach);
/** How much of the counting is kept, for the line it makes. */
const MAX_TALLY = 60;
/** How long what was looked up about a business stays fresh. */
const FRESH = 28 * DAY;
/** The longest a part may be, in characters. */
export const PART_MAX = 3000;

export class Made {
  constructor(h) { this.h = h; }

  get(id) {
    const m = this.h.store.get('made', id);
    need(m, `There is no "${id}": the team made nothing with that id.`, 'not_found');
    return m;
  }

  list({ step, status } = {}) {
    return this.h.store.all('made').filter(m => (!step || m.step === step) && (!status || m.status === status));
  }

  /** The newest the team made in a step, whatever became of it. */
  latest(step) {
    const all = this.list({ step });
    return all[all.length - 1] || null;
  }

  /** What the team works from: for each step the one in use, in the order of the workflow, and every business
      that was taken apart to learn from. What a step made stays in use when the step is taken out. */
  inUse() {
    const order = this.h.workflow.get().steps.map(s => s.id);
    const place = m => { const i = order.indexOf(m.step); return i < 0 ? order.length : i; };
    return this.list({ status: 'in_use' }).sort((a, b) => place(a) - place(b));
  }

  /** The change the team builds on: an idea from the leverage map that is in use, or null. */
  idea() {
    return this.inUse().find(m => m.sheet) || null;
  }

  /** The business model the team works from, or null. */
  model() {
    return this.inUse().find(m => m.model) || null;
  }

  /** The businesses, ideas and models that were taken apart, and that the team learns from. */
  apart() {
    return this.inUse().filter(m => m.apart);
  }

  /** The sheet with the small group the team captures now, or null. */
  beach() {
    return this.inUse().find(m => m.beach) || null;
  }

  /** The same, for as long as everything is made for that group alone. Once it is captured and nobody looks for who
      comes next, the business is there for everybody again. */
  aimed() {
    const m = this.beach();
    return m && (!isWon(m) || this.seeks(m)) ? m : null;
  }

  /** Whether the team looks for who comes after the group that was captured in m: not without the step, not when the
      owner went on without them, and not when nobody is left to capture. */
  seeks(m) {
    return isWon(m) && !m.alone && this.h.workflow.has(BEACH) && !this.without(m);
  }

  /** The sheet with who might come after the group that was captured in m, when the owner put that aside; or null. */
  without(m) {
    const last = this.latest(BEACH);
    return last.status === 'dropped' && last.rests === m.beach.groups[m.focus.n].name ? last : null;
  }

  /** What the team goes on from in a step: the last thing it made there. Of the small groups, what the owner put aside
      doesn't count while the team still has a group, or when the owner sent that one back since. */
  onFrom(step) {
    const last = this.latest(step.id);
    if (!step.beach || !last || last.status !== 'dropped') return last;
    return this.beach() || this.list({ step: step.id }).find(m => m.status === 'sent_back' && m.endedAt > last.endedAt) || last;
  }

  /** How far that is, as in progressOf, with again: it is time to fill it in again. null without one. */
  beachNow() {
    const m = this.beach(), now = this.h.now();
    return m ? { id: m.id, title: m.title, ...progressOf(m, now), again: countAgain(m, now) } : null;
  }

  /** The same as a pit stop or a document keeps it: { id, title, name, same, sides, size, counts, paid, profit, course,
      stage, unseen, only, won }. same: the one thing they all need. sides: what everything rests on in it, and
      how anybody knows that. only: where it goes in the end. won: how many groups were captured so far, this one too. */
  beachKept() {
    const x = this.beachNow(), sides = x && needKept(x.group.need);
    return x && { id: x.id, title: x.title, name: x.group.name, ...(x.group.same ? { same: x.group.same } : {}), ...(sides ? { sides } : {}), size: x.group.size, counts: x.group.counts, paid: x.paid, profit: x.profit, course: x.course, stage: x.stage, ...(x.unseen ? { unseen: true } : {}), ...(x.only ? { only: x.only } : {}), won: this.rings().filter(r => r.state === 'won').length };
  }

  /** What became of every group that people were asked in, whatever sheet it was on. */
  groupsTried() {
    return triedOf(this.list({ step: BEACH }));
  }

  /** What the owner found out about what the people in each of those groups need. */
  needsFound() {
    return needsFound(this.list({ step: BEACH }));
  }

  /** The groups that were captured, the one the team captures now, and who may come next. */
  rings() {
    return ringsOf(this.list({ step: BEACH }));
  }

  /** The group a step works for, { id, name, need }: the beachhead, in every step after it that makes something for
      customers. need: what everything made for them rests on, as in restsOn. null: it works for everybody. */
  aimOf(s) {
    const m = follows(s) ? this.aimed() : null, order = m ? this.h.workflow.get().order.map(x => x.id) : [];
    if (!m || order.indexOf(s.id) < order.indexOf(BEACH)) return null;
    const { name, need: raw } = m.beach.groups[m.focus.n], sides = restsOn(needOf(raw, (m.needs || {})[m.focus.n]));
    return { id: m.id, name, ...(sides ? { need: sides } : {}) };
  }

  /** What was looked up on the web about a business, once for all agents, as long as it is fresh; or null. */
  lookedUp(of) {
    return this.h.store.all('facts').filter(x => sameSubject(x.of, of) && Date.parse(this.h.now()) - Date.parse(x.at) < FRESH).pop() || null;
  }

  /** What the step still has to look up before anybody drafts, or null. The owner says whether it may. */
  toLookUp(step) {
    const { of } = this.stepOf(step);
    return of && of.look && !this.lookedUp(of) ? of : null;
  }

  /** Keeps what a look-up brought, from readLookup, for every agent's draft. */
  keepLookUp(of, { which, facts, hints }) {
    const id = `facts-${this.h.store.next('facts')}`;
    this.h.store.insert('facts', id, { id, of, which, facts, hints, at: this.h.now() }, this.h.now());
    this.h.log(SYSTEM, 'made.looked_up', id, { name: subjectName(of), facts: facts.length });
    return this.h.store.get('facts', id);
  }

  /** What was taken apart, with the facts themselves in it instead of where they are kept. */
  whole({ look, ...a }) {
    return look ? { ...a, facts: (this.h.store.get('facts', look) || { facts: [] }).facts } : a;
  }

  /** What the owner found out about everything a business model ever rested on. */
  found() {
    return foundOut(this.list({ step: MODEL }));
  }

  /** What a step makes goes with this now: the business model (goesWith), the small group it is for (aims), and what others
      don't see (sees), as long as that didn't turn out to be wrong. */
  fits(s) {
    const model = follows(s) ? this.model() : null, aims = this.aimOf(s), b = follows(s) ? this.h.edge.now() : null;
    return { ...(model ? { goesWith: model.id } : {}), ...(aims ? { aims } : {}), ...(b && !(b.so && b.so.is === 'no') ? { sees: { most: b.most, instead: b.instead } } : {}) };
  }

  /** What the first tests of ideas showed about what others don't see (edge.js). The owner's new version of an idea keeps its
      test, and what was tested is what the first one said. */
  shows(b) {
    const tested = this.list().filter(m => m.sheet && m.trial && !m.trial.skipped).filter((m, i, all) => all.findIndex(x => x.trial.at === m.trial.at && trialText(x) === trialText(m)) === i);
    return tested.filter(m => sameBelief(m.sheet.belief, b)).map(m => ({ is: m.trial.held ? 'yes' : 'no', made: m.id, title: m.title, text: trialText(m), at: m.trial.at }));
  }

  /** Whether something the team made has had its time, because of what it was made for: see passed. */
  outgrown(m) {
    return !!this.passed(m);
  }

  /** Why something the team made has had its time: the business model it goes with was given up since ('model'), what it
      was made on turned out not to be so ('belief'), the team captures another group first than the one it was made for
      ('group'), or these people turned out to need something else than the team thought when it made this ('need'), in a
      step after that. '' while it fits. What the owner wrote, and what the owner put right in a model, the owner looks
      after. */
  passed(m) {
    if (m.by !== TEAM) return '';
    if (m.status === 'replaced') return this.latest(m.step).id === m.id ? m.gone || (m.goesWith ? 'model' : '') : ''; /* letGo took it back */
    if (!['waiting', 'in_use'].includes(m.status)) return '';
    if (m.goesWith && (m.status === 'waiting' || this.model())) {
      const order = this.h.workflow.get().order.map(s => s.id), models = this.list({ step: MODEL });
      if (order.indexOf(m.step) >= order.indexOf(MODEL)
        && models.slice(models.findIndex(x => x.id === m.goesWith)).some((x, i) => x.status === 'sent_back' || (i > 0 && (x.by === TEAM || x.chosen) && !!x.usedAt))) return 'model';
    }
    const s = this.h.workflow.step(m.step), aim = s && this.aimOf(s);
    if (s && m.sees && (this.h.edge.of(m.sees).so || {}).is === 'no') return 'belief';
    return !aim ? '' : !(m.aims && sameWords(m.aims.name, aim.name)) ? 'group' : turned(m.aims.need, aim.need) ? 'need' : '';
  }

  /** What the team makes again because these people need something else than it thought when it made this, or for another
      reason, as in passed. */
  remakes(why = 'need') {
    return this.list().filter(m => this.passed(m) === why);
  }

  /** What it was made on turned out not to be so: the team makes it again, and meetings on it start again. */
  rethink(note) {
    this.letGo();
    for (const s of this.h.workflow.get().steps) if (s.type === 'make' && follows(s)) this.stay(s.id, note);
  }

  /** What still waits for a yes when the business model or the group it was made for is given up, when what it was made on
      isn't so, or when these people need something else, isn't worth the owner's time any more: the team makes it again.
      Nobody can tell whether the owner would have used it. */
  letGo() {
    for (const m of this.list({ status: 'waiting' })) {
      const why = this.passed(m);
      if (!why) continue;
      const note = { model: 'The business model it goes with was given up.', belief: 'What it was made on turned out not to be so.', group: 'The team captures another group first now.', need: 'The owner found out that these people need something else.' }[why];
      for (const r of this.h.meeting.linkedTo('made', m.id)) this.h.meeting.void(SYSTEM, r.id, note, { replaced: true });
      this.update(this.settle(m, false, note, 'replaced'), { gone: why });
    }
    this.h.tries.letGo();
  }

  /** Where an agent starts its own business model. By turns, so that the drafts of one meeting differ. */
  startOf(agent) {
    return startFor(this.h.activeAgents().findIndex(a => a.id === agent), this.list({ step: MODEL }).length);
  }

  /** On which side an agent starts to take a business apart. By turns, so that the team looks at it from all sides. */
  sideOf(agent) {
    return SIDES[(Math.max(0, this.h.activeAgents().findIndex(a => a.id === agent)) + this.list({ step: APART }).length) % SIDES.length];
  }

  /** Where an agent starts to look for a group that hangs low. By turns, so that the team can choose from groups
      that really differ. */
  lookFrom(agent) {
    return sideFor(this.h.activeAgents().findIndex(a => a.id === agent), this.list({ step: BEACH }).length);
  }

  /** Whether a step has something to make now: { due, why }, { waiting } for the owner's yes or { trying }
      while the owner tries it, and what it made last. side: several versions run side by side with real people, and
      trying is that try. Something new is due after every test, or a week after
      the last one came into use, when the step says so, and when an idea didn't hold. A beachhead that is
      captured asks for the next group. early: it needs a test that has ended, and there is none yet. */
  state(step, rounds = this.h.workflow.rounds()) {
    const last = this.onFrom(step), side = this.h.tries.on(step.id);
    if (side) return { due: false, trying: side.id, side: true, ...(last ? { made: last.id } : {}) };
    /* The last try, when nothing came out of it and nothing else came since. The team makes others when it has nothing yet or
       the owner asked for them. An owner who stopped it without a word goes on without. */
    const none = this.h.tries.fruitless(step.id), asked = none && none.end.by === OWNER;
    if (none && (asked ? !!none.end.note : !last)) return { due: true, why: 'tried', tried: none.id, ...(last ? { made: last.id } : {}) };
    if (!last && !asked) return step.needsTest && !rounds ? { due: false, early: true } : { due: true, why: 'new' };
    if (last && last.status === 'waiting') return { due: false, waiting: last.id, made: last.id };
    if (last && last.status === 'trying') return { due: false, trying: last.id, made: last.id };
    /* A week, or a round, also counts from the versions that were tried: the owner had those to show. */
    const again = () => {
      if (step.repeat === 'round') return this.h.workflow.has('test') && Math.max(last ? last.round : 0, none ? none.rounds : 0) < rounds ? { due: true, why: 'again' } : { due: false };
      if (step.repeat !== 'week') return { due: false };
      const from = [last && (last.usedAt || last.createdAt), none && none.at].filter(Boolean).sort().at(-1), next = dayOf(new Date(Date.parse(dayOf(from)) + 7 * DAY).toISOString());
      return dayOf(this.h.now()) >= next ? { due: true, why: 'again' } : { due: false, next };
    };
    if (!last || asked) return { ...again(), ...(last ? { made: last.id } : {}) };
    if (step.apart && step.of && !this.list({ step: step.id }).some(m => m.status !== 'replaced' && sameSubject(m.apart.of, step.of))) return { due: true, why: 'subject', made: last.id };
    if (last.status === 'sent_back' || last.status === 'failed') return { due: true, why: last.status, made: last.id };
    if (step.beach) return last.status === 'in_use' && this.seeks(last) ? { due: true, why: 'won', made: last.id } : { due: false, made: last.id };
    const passed = this.passed(last);
    if (passed) return { due: true, why: passed, made: last.id };
    return { ...again(), made: last.id };
  }

  /** What is at stake in what a step makes: null when nobody sees it, or else what the harness knows about it by itself
      (stakes.js). Small groups are laid side by side already, and what they do decides (beachhead.js). The first test of an
      idea costs no money, and takes the minutes that are on its sheet. */
  stakes(stepId, d) {
    const s = this.h.workflow.step(stepId);
    if (!s || !(s.seen || s.sheet)) return null;
    return s.sheet && d ? { free: true, hours: Math.round((d.sheet.minutes / 60) * 100) / 100 } : {};
  }

  /** An agent's version is its draft in the team's meeting on the step: the team's pick counts. The owner's
      own is in use at once, and an idea of the owner's own is tried first, unless its test was done already. */
  save(actor, step, input = {}) {
    this.h.requireActor(actor);
    if (actor !== OWNER) return this.h.meeting.submit(actor, 'make', clean(step, 40), input);
    return this.h.store.tx(() => {
      const s = this.stepOf(step);
      const last = this.onFrom(s);
      const d = this.check({ serves: last ? last.serves : [], ...input, sheet: input.sheet || (last && last.sheet && { ...last.sheet, saves: savesOf(last) }), model: input.model || (last && last.model) || {}, apart: input.apart || (last && last.apart) || {}, beach: input.beach || (last && last.beach) || {} }, s, { owner: true });
      const open = this.h.meeting.openOn('make', s.id);
      if (open) this.h.meeting.void(SYSTEM, open.id, 'The owner made it, so the team doesn’t have to.', { changed: true });
      this.h.tries.stopOn(s.id, 'The owner made one, so nobody has to try these.');
      if (last && ['waiting', 'trying'].includes(last.status)) this.settle(last, false, 'The owner changed it.', 'replaced');
      const m = this.insert(d, s, OWNER, input.chosen ? { chosen: true } : {});
      const tested = last && last.status === 'in_use' && last.trial && JSON.stringify(last.sheet.measure) === JSON.stringify(m.sheet.measure);
      const held = m.beach && last && last.status === 'in_use' ? this.holds(m, last) : null;
      return tested ? this.putInUse(this.update(m, { trial: last.trial }), OWNER) : held ? this.putInUse(this.update(m, held), OWNER) : this.accept(m, s, OWNER);
    });
  }

  /** What a new version of the owner's keeps of the beachhead: everything, when the group is still in it. null when
      it isn't, and then the owner asks people first. */
  holds(m, last) {
    const place = i => m.beach.groups.findIndex(g => sameWords(g.name, last.beach.groups[i].name)), n = place(last.focus.n), { focus, moved, askedAt, tally, won, alone, had } = last;
    if (n < 0) return null;
    return {
      focus: { ...focus, n }, counts: { ...m.counts, ...(last.counts[focus.n] ? { [n]: last.counts[focus.n] } : {}) },
      ...(moved ? { moved } : {}), ...(askedAt ? { askedAt } : {}), ...(won ? { won } : {}), ...(alone ? { alone } : {}),
      ...(tally ? { tally: tally.map(x => ({ ...x, n: place(x.n) })).filter(x => x.n >= 0) } : {}), ...(had ? { had: had.map(x => ({ ...x, n: place(x.n) })).filter(x => x.n >= 0) } : {}),
    };
  }

  /** The other drafts of the team's last meeting on a step, next to what came of it: [{ id, draft, votes }]. */
  others(step) {
    const last = this.latest(step), met = this.h.meeting.all().filter(r => r.work && r.work.kind === 'make' && r.work.subject === step && ['answered', 'resolved'].includes(r.state)).pop();
    const says = d => JSON.stringify([d.title, d.parts]);
    return met && last ? this.h.meeting.view(OWNER, met.id).drafts.filter(d => d.draft && says(d.draft) !== says(last)).map(({ id, draft, votes }) => ({ id, draft, votes })) : [];
  }

  /** The owner uses one of those instead of the one the team chose. */
  choose(actor, step, draft) {
    this.h.requireOwner(actor, 'Only the owner can use another draft than the one the team chose.');
    const s = this.stepOf(step), all = this.others(s.id), x = all.find(d => d.id === draft);
    need(x, all.length ? `The other drafts of “${s.name}” are ${all.map(d => `${d.id} (“${d.draft.title}”)`).join(', ')}.` : `There is no other draft of “${s.name}”.`, 'not_found');
    return this.save(OWNER, s.id, { ...x.draft, chosen: true });
  }

  /** The step, as it is in the workflow, or as it was when it made something before it was taken out. */
  stepOf(id) {
    const s = this.h.workflow.step(id) || this.h.workflow.known(id);
    need(s && s.type === 'make', `"${id}" isn't a step the team makes something in.`, 'not_found');
    return s;
  }

  /** A version, checked: every part the step asks for, and what in the PvE it serves. What customers will
      read is held to the rules for a page: no made-up urgency, no shaming. */
  check(input = {}, step, { owner = false } = {}) {
    const s = typeof step === 'string' ? this.stepOf(step) : step;
    need(input && typeof input === 'object', 'A version is { title, parts: [{ name, text }], serves }.');
    const title = clean(input.title, 120);
    need(title, 'Give it a title.');
    const given = Array.isArray(input.parts) ? input.parts : input.parts && typeof input.parts === 'object' ? Object.entries(input.parts).map(([name, text]) => ({ name, text })) : [];
    const key = x => clean(String(x ?? ''), 80).toLowerCase();
    /* By name; and when every part is there under another name, like in another language, by place. */
    const parts = s.parts.map((name, i) => {
      const p = given.find(x => x && key(x.name) === key(name)) || (given.length === s.parts.length ? given[i] : null);
      const text = clean(p && (typeof p === 'string' ? p : p.text), PART_MAX + 1);
      need(text.length <= PART_MAX, `“${name}” is too long: at most ${PART_MAX} characters.`);
      return { name, text };
    });
    /* The owner's own groups need no text beside them: what people do decides anyway. */
    const missing = s.beach && owner ? [] : parts.filter(p => !p.text);
    need(!missing.length, `“${s.name}” needs every part. Missing: ${missing.map(p => p.name).join(', ')}.`);
    const named = [...new Set(list(input.serves).map(x => clean(x, 80)).filter(Boolean))];
    /* A pit stop is about the whole business PvE. */
    const root = s.review && this.h.pve.root();
    const serves = root ? SECTIONS.flatMap(x => root[x].map(item => `${root.id}:${item.id}`)) : named;
    need(serves.length || owner, 'Say what in the PvE it serves, like ["business:P1"]. Work that serves nothing in the PvE isn’t done.');
    for (const r of serves) need(this.h.pve.resolve(r), `${r} doesn't exist.`, 'not_found');
    if (s.seen && !owner) {
      const wrong = checkCopy([title, ...parts.map(p => p.text)].join('\n'));
      need(!wrong.length, wrong.join(' '));
    }
    return { title, parts: s.beach ? parts.filter(p => p.text) : parts, serves, ...(s.sheet ? { sheet: checkSheet(input.sheet, parts, { owner, plan: (this.h.pve.root() || {}).belief }) } : {}), ...(s.model ? { model: this.checkModel(input.model, owner) } : {}), ...(s.apart ? { apart: this.checkApart(input.apart, s, owner) } : {}), ...(s.beach ? { beach: checkBeach(input.beach, parts, { owner, before: this.groupsTried() }) } : {}), ...(s.review ? { review: this.h.pitstop.check(input) } : {}) };
  }

  /** The sums of a business model, held against the plan's budget and what the owner found out. */
  checkModel(raw, owner) {
    const budget = this.h.autonomy.budget();
    return checkModel(raw, { owner, currency: this.h.policy().currency, limit: budget && budget.limit, wrong: this.found().filter(x => x.known === 'wrong').map(x => x.text) });
  }

  /** What was taken apart: what the owner wanted taken apart, held against what was looked up about it. */
  checkApart(raw, s, owner) {
    const { currency } = this.h.policy();
    if (owner) return checkApart(this.whole(raw || {}), { owner, of: raw && raw.of ? checkSubject(raw.of) : s.of || null, currency });
    const look = s.of ? this.lookedUp(s.of) : null;
    const a = checkApart(raw, { of: s.of || null, facts: look && look.facts, currency });
    return look ? { ...a, facts: [], look: look.id } : a;
  }

  insert(d, s, by, more = {}) {
    const root = this.h.pve.root();
    const id = `made-${this.h.store.next('made')}`;
    const m = { id, step: s.id, name: s.name, ...d, ...(d.model ? { learned: carried(d.model, this.found()) } : {}), ...(d.apart ? { apart: this.whole(d.apart) } : {}), ...(d.beach ? { counts: carriedCounts(d.beach, this.groupsTried()), ...this.carriedNeeds(d.beach) } : {}), ...this.fits(s), by, ...more, status: 'made', round: this.h.workflow.rounds(), pveVersion: root ? root.version : null, createdAt: this.h.now(), ...(s.review ? { facts: this.h.pitstop.facts() } : {}) };
    this.h.store.insert('made', id, m, m.createdAt);
    this.h.log(by, 'made.saved', id, { step: s.id, name: s.name, title: d.title, ...more });
    return m;
  }

  /** What the owner found out before about what the people in the groups of a new sheet need: { needs }, or nothing. */
  carriedNeeds(beach) {
    const needs = carriedNeeds(beach, this.needsFound());
    return Object.keys(needs).length ? { needs } : {};
  }

  update(m, change) {
    const next = { ...m, ...change };
    this.h.store.put('made', m.id, next, this.h.now());
    return next;
  }

  /** What happens after the yes: the team works from it, or, with an idea, the owner tries it first. With small
      groups the owner asks a few people of each, unless they were asked before. The advice of a pit stop is
      carried out. */
  accept(m, s, by) {
    if (s.review) return this.conclude(m, {}, by);
    if (!s.sheet && !s.beach) return this.putInUse(m, by);
    this.h.log(by, 'made.trying', m.id, { step: m.step, name: m.name });
    const now = this.update(m, { status: 'trying', yesAt: this.h.now() });
    return s.beach ? this.land(now, null, by) : now;
  }

  /** From now on the team works from this one, and the one before it has had its time. Another business that was
      taken apart stays beside it, until there are too many to learn from. */
  putInUse(m, by) {
    const others = this.list({ step: m.step, status: 'in_use' }).filter(old => old.id !== m.id), beside = m.apart ? others.filter(old => !sameSubject(old.apart.of, m.apart.of)).slice(1 - MAX_APART) : [];
    for (const old of others) if (!beside.includes(old)) this.update(old, { status: 'replaced', replacedAt: this.h.now() });
    const now = this.update(this.get(m.id), { status: 'in_use', usedAt: this.h.now() });
    this.h.log(by, 'made.used', m.id, { step: m.step, name: m.name });
    if (m.model) this.letGo();
    return now;
  }

  /** Real people decided for this version (tries.js), or the owner did before they had: the team works from it. */
  adoptTried(d, stepId, tried, trial, by) {
    const m = this.insert(d, this.stepOf(stepId), TEAM, { tried });
    return this.putInUse(trial ? this.update(m, { trial }) : m, by);
  }

  /** The team's meeting picked this version. It is in use at once, or waits for the owner's yes. Advice to
      change the PvE or to stop always waits: the owner may only leave going on to the team. why: what makes its stakes
      high, as in weigh (stakes.js), and then it always waits, whatever the step says. */
  adopt(d, stepId, why = null) {
    const s = this.h.workflow.step(stepId);
    need(s, 'The owner took this step out of the workflow.', 'conflict');
    const m = this.insert(d, s, TEAM, why ? { why } : {});
    if (!s.ask && !why && !(s.review && m.review.advice !== 'go_on')) {
      this.accept(m, s, TEAM);
      return { kind: 'made', id: m.id, note: s.sheet ? `The owner tries ${m.id}, “${m.title}”, once.` : s.beach ? `The owner asks a few people of each group in ${m.id}, “${m.title}”.` : s.review ? `${m.id}: the team goes on with the plan as it is.` : `${m.id}, “${m.title}”, is in use.` };
    }
    const approval = this.h.approvals.request(TEAM, {
      type: 'made', subject: m.id,
      summary: s.sheet ? `Try “${m.title}” once, at no cost (${s.name})` : s.beach ? `Ask a few people of ${m.beach.groups.length === 1 ? 'one group' : `each of ${m.beach.groups.length} groups`}, for nothing: “${m.title}” (${s.name})` : s.review ? `${s.name}: the team advises to ${ADVICE_ON[m.review.advice]}. “${m.title}”` : `Use “${m.title}” (${s.name})`,
      reasons: [...(why ? reasonsOf(m.stakes, why, this.h.policy().currency) : []), ...(s.sheet ? [`You try it once before the team builds on it: about ${m.sheet.minutes} minutes of your time, and no money.`,
        sentence(`${VALUE.name}: ${this.saves(m, { you: true })}`)]
        : s.beach ? [beachText(m, this.h.policy().currency, this.h.now()), `You ask them yourself, one by one: about ${timeText(m.beach.minutes)} of your time, and no money. What they do decides which group the team captures first.`]
        : s.review ? ['You decide: go on, change the plan or stop.', ...m.review.changes.map((c, i) => `${i + 1}. ${c.text} Why: ${c.why}`)]
          : [...(m.model ? [modelText(m, this.h.policy().currency)] : m.apart ? [apartText(m)] : []), ...(why ? [] : [`“${s.name}” waits for your yes before the team works from it.`])])],
    });
    this.update(m, { status: 'waiting', approval: approval.id });
    return { kind: 'made', id: m.id, waiting: approval.id, note: s.review ? `${m.id}: the team advises to ${ADVICE_ON[m.review.advice]}, and the owner decides.` : `${m.id}, “${m.title}”, waits for the owner’s yes.` };
  }

  /** What the team's meeting on a step decides. */
  forMeeting(stepId, stakes = false) {
    const s = this.h.workflow.step(stepId);
    need(s && s.type === 'make', `"${stepId}" isn't a step the team makes something in now.`, 'not_found');
    const last = this.onFrom(s);
    const other = s.apart && s.of && last && !sameSubject(last.apart.of, s.of), { currency } = this.h.policy(), now = this.h.now(), why = last ? this.passed(last) : '';
    /* What a step makes for customers is for the beachhead alone, when there is one. */
    const aim = this.aimOf(s), beach = aim || s.model || s.review || s.beach ? this.aimed() : null, group = beach && beach.beach.groups[beach.focus.n];
    /* What real people did with the versions that were tried here, and what the team learned from it. */
    const taught = this.h.tries.lessons({ step: s.id, last: 3 }), t = this.h.tries.last(s.id), others = this.state(s).why === 'tried' ? (t.end.by === OWNER && t.end.note ? `The owner wants others than in ${t.id}: ${sentence(t.end.note)}` : `Nothing came out of ${t.id}: make others, with what it taught.`) : '';
    const before = others ? others
      : !last ? ''
      : other ? `What was taken apart before this, ${subjectName(last.apart.of)} (${last.id}), is something else: this one starts from nothing.`
      : s.beach ? [last.status === 'sent_back' ? sentence(`The owner sent ${last.id} back: ${last.note}`) : last.status === 'failed' ? `No group in ${last.id} hangs low. Find others, with what these people did.` : '',
          group && isWon(beach) ? `“${group.name}” is captured completely (${beach.id}). Now find who comes next, for the next beachhead: again the smallest group in which everybody needs the same, right next to them, who need nearly the same as they did.${group.next.length ? ` The team named then: ${group.next.map(x => (x.why ? `${x.name} (${x.why})` : x.name)).join('; ')}.` : ''} Take along what worked.${beach.beach.only ? ` It goes on like this until the business is the only one in this: ${beach.beach.only}. Keep that in "only", unless what people did says something else.` : ''}` : ''].filter(Boolean).join(' ')
      : last.status === 'sent_back' ? `The owner sent ${last.id} back: ${last.note}`
        : last.status === 'failed' ? `The last idea, ${last.id}, “${last.title}”, was tried and dropped. ${trialText(last)} Find another, with what that test showed.`
          : s.sheet ? `The last idea is ${last.id}, “${last.title}”. Find another change, or a better way to make that one.`
            : why === 'model' ? `The last one is ${last.id}, which goes with an earlier business model: keep what still fits, and change what doesn’t.`
            : why === 'belief' ? `The last one is ${last.id}. It was made on something that turned out not to be so: “${last.sees.instead}”. Keep what helps people all the same, and change what doesn’t.`
            : why === 'group' ? `The last one is ${last.id}, which wasn’t made for “${group.name}”: keep what fits them, and change what doesn’t.`
            : why === 'need' ? `The last one is ${last.id}. The owner found out since that “${group.name}” need something else than the team thought then: keep what still helps them, and change what doesn’t.`
              : last.decision ? `At the last one, ${last.id}, the owner decided to ${ADVICE_ON[last.decision.what]}. Look at what has happened since.`
              : `The last one is ${last.id}: make it better with what is known now.`;
    const facts = s.review || (s.apart && s.of && s.of.kind === 'ours') ? this.h.pitstop.lines() : null;
    /* Who comes by themselves already is the first place to look for people who are easy to capture. */
    const grows = s.beach ? this.h.growth.list({ open: true }).map(g => this.h.understand.finding(g.finding).summary) : [], tried = s.beach ? this.groupsTried() : [], said = s.beach ? needsText(this.needsFound()) : '';
    /* A step that works for customers starts from what the change is worth to them. */
    const idea = s.sheet || s.review || s.apart ? null : this.idea();
    /* What a step makes goes with the business model, when there is one. */
    const model = follows(s) || s.beach ? this.model() : null, found = s.model ? this.found() : [];
    /* What was learned from others is for every step that still has something to make up. */
    const learnt = s.apart || s.review || s.needsTest ? [] : this.apart();
    const told = wrong => found.filter(x => (x.known === 'wrong') === wrong).map(x => `“${x.text.replace(/\.$/, '')}” (${x.source})`).join('; ');
    return {
      question: s.sheet ? 'Which change does the owner try first, at no cost?' : s.model ? 'Which business model does the team work from?' : s.review ? 'What does the team advise the owner at this pit stop: go on, change the plan or stop?' : s.apart ? questionOf(s.of) : s.beach ? 'Which minimum viable segment does this business capture now, and who comes after them?' : `What does the team make in “${s.name}”?`,
      context: [
        s.task, s.apart ? `What to take apart: ${subjectText(s.of)}` : '', `Its parts: ${s.parts.join('; ')}.`, before,
        taught.length ? `What was tried in this step, newest first: ${taught.join(' ')}` : '',
        ...learnt.map(m => `${m.by === OWNER ? 'The owner' : 'The team'} took ${subjectName(m.apart.of)} apart (${m.id}). ${apartText(m)} ${lessons(m.apart)}`),
        learnt.length ? 'Learn from how it works, and copy no name, text or picture of it. The plan leads.' : '',
        s.sheet || s.model || s.beach || s.review || follows(s) ? this.h.edge.forStep(s) : '',
        idea ? `The team builds on ${idea.id}, the change “${idea.sheet.before} → ${idea.sheet.after}”. ${sentence(`${VALUE.name}: ${this.saves(idea)}`)} ${s.beach ? 'The fruit hangs lowest where this saves each of them the most.' : 'Say what people get back from it. A price leaves them clearly better off: it takes a share of what the change is worth to them, and never all of it. A number that is still a guess is no promise, so customers don’t read it.'}` : '',
        model ? `The team works from the business model ${model.id}, “${model.title}”. ${modelText(model, currency)} ${s.beach ? 'Look for a small part of the people it is for, who all need the same and pay the way it earns.' : 'What this step makes goes with it: the same people, the same way to earn. What is still a guess is no promise.'}` : '',
        aim ? `The team captures one small group first, and makes this for them alone (${beach.id}). ${aimText(beach, currency, now)} Speak to these people and to nobody else, about the one thing they all need. ${hasNeed(standingOf(beach)[beach.focus.n].need) ? 'Start with what bothers them most, and let everything in it take away something that bothers them or bring something they hope for. A guess is no promise. ' : ''}${this.fitting(beach)} Everybody else waits until this group is captured completely.` : '',
        beach && s.model ? `The team captures one small group first (${beach.id}). ${aimText(beach, currency, now)} The model works for them first, and what they do counts for more than a guess.` : '',
        beach && s.review ? `Hold the beachhead against the facts too: is “${group.name}” still the group to capture first, do they all need the same, what about that is still a guess, and what is still missing there?` : '',
        tried.length ? `What people did when the owner asked them, group by group: ${triedText(tried)}` : '',
        said ? `What people said about what they need, and what the owner saw: ${said}` : '',
        grows.length ? `People who come by themselves already: ${grows.join(' ')}` : '',
        s.beach ? 'Nobody asked these people yet when you write it, so how low a group hangs is a guess. The owner asks them all for the same first step, and what they do decides.' : '',
        told(false) ? `The owner found out that this is true: ${told(false)}.` : '',
        told(true) ? `The owner found out that this isn’t true, so no model rests on it: ${told(true)}.` : '',
        s.review ? 'The owner decides on the advice.' : '',
        s.review && this.model() ? `Hold the business model against the facts too. Ask of it: ${QUESTIONS.join(' ')}` : '',
        s.seen ? 'Customers will read it: no urgency or scarcity, and no shaming.' : '',
        stakes ? `When little can be lost with ${s.sheet ? 'an idea, the owner tries it next to those of the others, and what was measured decides' : 'a version, real people see it next to those of the others, and what they do decides'}. When more can be lost, the owner decides.` : s.ask && !s.review ? `It waits for the owner’s yes before ${s.sheet ? 'the owner tries it' : s.beach ? 'the owner asks anybody' : 'the team works from it'}.` : '',
        s.sheet ? 'What the owner measures decides whether the team builds on it.' : '',
      ].filter(Boolean).join(' '),
      ...(facts ? { facts: `The facts. The business: ${facts.project.join(' ')} The plan next to the numbers: ${facts.innovation.join(' ')} The team: ${facts.team.join(' ')}` } : {}),
    };
  }

  /** What a step that makes something for the beachhead helps with now: first that it fits them, and only then that
      there are more of them. */
  fitting(m) {
    const p = progressOf(m, this.h.now()), fits = !p.course.some(x => x.of === 'fit' && x.is !== 'yes');
    return p.won ? '' : fits ? 'It fits the ones who are there, so help the others in this group to come by themselves and to bring each other.' : 'It doesn’t fit them well enough yet, so work on that first. More people, advertising and volume come after that.';
  }

  /* ---- the owner's answer ---- */

  /** The owner's yes, through the approval. At a pit stop the owner follows the advice; answer then says
      what the owner takes over of it. */
  approved(id, note, answer) {
    const m = this.get(id);
    need(m.status === 'waiting', `${id} doesn’t wait for a yes.`, 'conflict');
    this.answered(id, true, m.review ? `The owner followed the advice to ${ADVICE_ON[m.review.advice]}.` : `The owner uses ${id} as it is.`);
    return m.review ? this.conclude(m, { ...answer, note }, OWNER) : this.accept(m, this.stepOf(m.step), OWNER);
  }

  /** The owner's no, through the approval, with what should be different: the team makes it again. At a pit
      stop the owner may decide something else than the advice, and then the pit stop is done too. */
  rejected(id, note, answer) {
    const m = this.get(id);
    need(m.status === 'waiting', `${id} doesn’t wait for a yes.`, 'conflict');
    if (answer) {
      this.answered(id, false, `The team advised to ${ADVICE_ON[m.review.advice]}, and the owner decided to ${ADVICE_ON[answer.what]}.`);
      return this.conclude(m, { ...answer, note }, OWNER);
    }
    need(note, 'Say what should be different, so the team can make it again.');
    this.answered(id, false, `The owner sent ${id} back: ${note}`);
    this.untried(id, `The owner sent ${id} back before trying it.`);
    return this.update(m, { status: 'sent_back', note, endedAt: this.h.now() });
  }

  /** The owner decides at a pit stop. what: go_on, change or stop. With change, changes says which of the
      team's changes the owner takes over, counted from 0: all of them when it is left out. own: the owner
      changed the PvE already, in the owner's own words. Deciding what the team advised scores its forecast
      as right, and anything else as wrong. */
  decide(actor, id, { what, changes, own = false, note } = {}) {
    this.h.requireOwner(actor, 'Only the owner decides at a pit stop: the PvE is the owner’s.');
    const m = this.get(id);
    need(m.review, `${id} isn’t a pit stop.`, 'conflict');
    need(m.status === 'waiting', m.decision ? `You decided on ${id} already. The next pit stop comes after the next test.` : `${id} doesn’t wait for you.`, 'conflict');
    need(Object.hasOwn(ADVICE_ON, what), `Decide one of: ${Object.keys(ADVICE_ON).join(', ')}.`);
    const n = m.review.changes.length;
    need(what !== 'change' || own || n, 'The team wrote no changes. Change the plan yourself, or go on with it as it is.', 'conflict');
    need(!own || this.h.pve.root().version > m.pveVersion, 'The plan is still as it was at this pit stop. Change it first, or go on with it as it is.', 'conflict');
    need(changes == null || (what === 'change' && !own), 'Only with change do you pick from the team’s changes.');
    need(changes == null || list(changes).every(i => Number.isInteger(i) && i >= 0 && i < n), `The team wrote ${plural(n, 'change')}: pick from ${n > 1 ? `1 to ${n}` : 'that one'}.`);
    this.h.approvals.decide(OWNER, m.approval, what === m.review.advice ? 'approve' : 'reject', note, { what, changes, own });
    return this.get(id);
  }

  /** Carries out what was decided at a pit stop, and keeps it with the facts it was decided on. */
  conclude(m, { what = m.review.advice, changes, own = false, note = '' }, by) {
    const root = this.h.pve.root();
    const done = { what, by, at: this.h.now(), ...(note ? { note: clean(note, 1000) } : {}) };
    if (what === 'change' && own) Object.assign(done, { own: true, changes: [], version: root.version });
    else if (what === 'change') {
      const picked = m.review.changes.map((c, i) => ({ ...c, i })).filter(c => changes == null || list(changes).includes(c.i));
      need(picked.length, 'Take over at least one of the changes, or go on with the plan as it is.');
      const saved = this.h.pve.applyAll(OWNER, root.id, picked.map(c => c.change), `${m.id}: ${plural(picked.length, 'change')} taken over at the pit stop`);
      Object.assign(done, { changes: picked.map(c => c.i), version: saved.version });
    }
    if (what === 'stop') this.h.end(OWNER, note || `Decided at the pit stop (${m.id}).`, done.note);
    this.h.log(by, 'made.decided', m.id, { step: m.step, name: m.name, what, advice: m.review.advice, ...(done.version ? { version: done.version } : {}) });
    return this.putInUse(this.update(m, { decision: done }), by);
  }

  /** The owner uses what waits for a yes. */
  use(actor, id) {
    this.h.requireOwner(actor, 'Only the owner says yes to what the team made.');
    const m = this.get(id);
    need(m.status === 'waiting', m.status === 'in_use' ? `${id} is in use already.` : m.status === 'trying' ? `You said yes to ${id} already: ${m.beach ? 'ask a few people of each group, and fill in what they did' : 'try it once, and fill in what you measured'}.` : `${id} doesn’t wait for a yes.`, 'conflict');
    this.h.approvals.decide(OWNER, m.approval, 'approve');
    return this.get(id);
  }

  /** The owner tried an idea once: before and after are what was measured, minutes the time it took. What was
      agreed before the test decides. The idea holds, and the team builds on it, or it is dropped, and the
      team looks for another. Either way the team's forecast is scored. */
  tried(actor, id, { before, after, minutes = null, note } = {}) {
    this.h.requireOwner(actor, 'Only the owner says what the test showed: it was done in the real world.');
    return this.h.store.tx(() => this.h.edge.during([(this.get(id).sheet || {}).belief], () => {
      const m = this.get(id);
      need(m.sheet, `${id} has no number to measure before and after.`, 'conflict');
      need(m.status === 'trying', m.status === 'waiting' ? `Say yes to ${id} first, and then try it.` : `${id} isn’t being tried now.`, 'conflict');
      const { held, text } = judge(m.sheet.measure, before, after);
      need(minutes === null || (typeof minutes === 'number' && Number.isFinite(minutes) && minutes >= 0), 'The time it took is a number of minutes.');
      const done = this.update(m, { trial: { before, after, minutes, note: clean(note, 1000), held, at: this.h.now() } });
      for (const r of this.h.meeting.linkedTo('trial', id)) this.h.meeting.resolve(SYSTEM, r.id, held, { note: text });
      this.h.log(OWNER, 'made.tried', id, { step: m.step, name: m.name, held, before, after });
      return held ? this.putInUse(done, OWNER) : this.update(done, { status: 'failed', endedAt: this.h.now() });
    }));
  }

  /** What the owner found out about the opportunity cost an idea saves: the people who need the change told
      the owner (known: heard, with who said it as source), or numbers show it (seen, with which numbers).
      What the owner leaves out stays as it was. none: they have no other use for what they get back, so it
      saves them nothing yet. What the team wrote before stays on the sheet. */
  worth(actor, id, { known, none = false, source, ...found } = {}) {
    this.h.requireOwner(actor, 'Only the owner says what a change is worth to people: they told the owner, or the numbers show it.');
    return this.h.store.tx(() => {
      const m = this.get(id), was = savesOf(m);
      need(m.sheet, `${id} isn’t an idea from the leverage map: there is no opportunity cost to fill in.`, 'conflict');
      need(['waiting', 'trying', 'in_use'].includes(m.status), `The team doesn’t work with ${id} any more.`, 'conflict');
      need(['heard', 'seen'].includes(known), 'Say how you know it: heard (they told you) or seen (the numbers show it).');
      const given = Object.fromEntries(Object.entries(found).filter(([, x]) => x !== undefined));
      const saves = checkSaves({ ...was, ...(was && was.worth === 0 ? { worth: null } : {}), ...given, ...(none ? { use: '', worth: 0 } : {}), known, source }, { owner: true });
      this.h.log(OWNER, 'made.worth', id, { step: m.step, name: m.name, saves });
      return this.update(m, { found: { ...saves, at: this.h.now() } });
    });
  }

  /** What the owner found out about something a business model rests on: people told the owner (known: heard,
      with who as source), the numbers show it (seen, with which), or it isn't true (wrong, with how the owner
      knows). n is which one, from 0. What isn't true sends the model back to the team, as long as the step is
      in the workflow. */
  learned(actor, id, n, { known, source } = {}) {
    this.h.requireOwner(actor, 'Only the owner says what turned out to be true: people told the owner, or the numbers show it.');
    return this.h.store.tx(() => {
      const m = this.get(id);
      need(m.model, `${id} isn’t a business model: there is nothing it rests on to fill in.`, 'conflict');
      need(['waiting', 'in_use'].includes(m.status), `The team doesn’t work with ${id} any more.`, 'conflict');
      const x = m.model.must[n];
      need(x, m.model.must.length ? `${id} names ${plural(m.model.must.length, 'thing')} that ${m.model.must.length === 1 ? 'has' : 'have'} to be true: pick ${m.model.must.length === 1 ? 'that one' : `from 1 to ${m.model.must.length}`}.` : `${id} doesn’t say what has to be true.`);
      need(FOUND.includes(known), 'Say what you found out: heard (they told you so), seen (the numbers show it) or wrong (it isn’t true).');
      source = clean(source, 300);
      need(source, known === 'heard' ? 'Say who told you.' : known === 'seen' ? 'Say which numbers show it.' : 'Say how you found out.');
      this.h.log(OWNER, 'made.learned', id, { step: m.step, name: m.name, text: x.text, known, source });
      const now = this.update(m, { learned: { ...m.learned, [n]: { known, source, at: this.h.now() } } });
      return known === 'wrong' && this.h.workflow.has(m.step) ? this.back(OWNER, id, `“${x.text.replace(/\.$/, '')}” isn’t true. ${source}`) : now;
    });
  }

  /** The opportunity cost an idea saves, in words. */
  saves(m, { you = false } = {}) {
    return savesText(savesOf(m), this.h.policy().currency, { you });
  }

  /** What people did in the groups of a sheet, by the owner: rows is { n: { asked, yes, paid, in, out, size, note } },
      with n counted from 0, and every number a total from the start. Once every group has its answer the group that
      hangs lowest is the beachhead, or the one the owner picks along with the numbers; when none hangs low, the team
      looks for others. Later the owner fills in the beachhead the same way, with seen: what happens there, as in
      checkSeen. Once all of that is there, the group is captured completely. */
  asked(actor, id, rows, { pick } = {}) {
    this.h.requireOwner(actor, 'Only the owner says what people did: it happened in the real world.');
    return this.h.store.tx(() => {
      const m = this.get(id);
      need(m.beach, `${id} has no groups of people to ask.`, 'conflict');
      need(['trying', 'in_use'].includes(m.status), m.status === 'waiting' ? `Say yes to ${id} first, and then ask them.` : `The team doesn’t work with ${id} any more.`, 'conflict');
      const given = Object.entries(rows && typeof rows === 'object' ? rows : {}).map(([n, row]) => [Number(n), row]);
      need(given.length, 'Fill in what people did in at least one group.');
      const counts = { ...m.counts }, at = this.h.now(), was = isWon(m);
      let seen = null;
      for (const [n, row] of given) {
        counts[n] = checkCounts(row, this.groupOf(m, n).name, counts[n]);
        if (!row.seen) continue;
        need(m.focus && m.focus.n === n, `What you see happen is about the group the team captures now${m.focus ? `, “${m.beach.groups[m.focus.n].name}”` : ', and there is none yet'}.`, 'conflict');
        seen = checkSeen(row.seen, m.focus.seen);
      }
      const more = m.focus && counts[m.focus.n] && counts[m.focus.n].paid > ((m.counts || {})[m.focus.n] || { paid: 0 }).paid;
      /* A group that was won by a number, before December 2026, stays won when the owner fills this in for the first time. */
      const kept = seen && !m.focus.seen && !m.won && isWon({ ...m, counts }) ? { won: { at, by: 'numbers' } } : {};
      const now = this.update(m, { counts, askedAt: at, ...(more ? { moved: at } : {}), ...(seen ? { focus: { ...m.focus, seen } } : {}), ...kept, tally: [...(m.tally || []), ...given.map(([n, row]) => { const { asked, yes, paid, in: got, out } = counts[n]; return { at, n, asked, yes, paid, in: got, out, ...(row.seen ? { seen } : {}) }; })].slice(-MAX_TALLY) });
      this.h.log(OWNER, 'made.asked', id, { step: m.step, name: m.name, groups: given.map(([n, row]) => ({ name: m.beach.groups[n].name, ...counts[n], ...(row.seen ? { seen } : {}) })) });
      if (m.status === 'trying') return this.land(now, pick);
      if (isWon(now) && !was) this.h.log(OWNER, 'made.won', id, { step: m.step, name: m.name, group: m.beach.groups[m.focus.n].name, ...(now.focus.seen ? { seen: now.focus.seen } : {}) });
      if (!isWon(now) && was) this.stay(m.step, 'By what the owner filled in, the group isn’t captured yet, so the team doesn’t look for the next one now.');
      return pick == null || pick === m.focus.n ? now : this.pick(OWNER, id, pick);
    });
  }

  /** What the owner found out about what the people in a group need. n: which group, from 0. side: which side of the
      need, as in sideIn: job, pain 1, gain 2, or pain or gain for something nobody wrote down yet. known: heard (they
      said so), seen (the owner saw it), wrong (it isn't so) or guess (nobody knows it after all). text: what it is
      instead. said: their own words, or what the owner saw. first: it matters most to them. When what everything rests
      on turns out to be something else, the team makes again what it made for them. */
  needs(actor, id, n, side, found = {}) {
    this.h.requireOwner(actor, 'Only the owner says what people need: they told the owner, or the owner saw it.');
    return this.h.store.tx(() => {
      const m = this.get(id);
      need(m.beach, `${id} has no groups of people in it.`, 'conflict');
      need(['waiting', 'trying', 'in_use'].includes(m.status), `The team doesn’t work with ${id} any more.`, 'conflict');
      const g = this.groupOf(m, n), was = needOf(g.need, (m.needs || {})[n]), now = learnNeed(was, side, found);
      const { kind, at } = sideIn(side), old = kind === 'job' ? was.job : was[kind][at] || { what: '' }, text = clean(found.text, 200), other = !!old.what && !!text && !sameWords(old.what, text);
      this.update(m, { needs: { ...m.needs, [n]: now } });
      this.h.log(OWNER, 'made.needs', id, { step: m.step, name: m.name, group: g.name, side: kind, what: text || old.what, known: found.known === 'wrong' && text ? 'heard' : found.known, ...(other ? { was: old.what } : {}), ...(found.said ? { said: clean(found.said, 400) } : {}), ...(found.first ? { first: true } : {}) });
      if (m.status === 'in_use' && m.focus.n === n && turned(restsOn(was), restsOn(now))) {
        this.letGo();
        this.restart(`The owner found out that “${g.name}” need something else, so the team starts this again.`);
      }
      return this.get(id);
    });
  }

  groupOf(m, n) {
    const g = Number.isInteger(n) ? m.beach.groups[n] : null, many = m.beach.groups.length;
    need(g, many === 1 ? `${m.id} has one group: pick that one.` : `${m.id} has ${many} groups: pick from 1 to ${many}.`);
    return g;
  }

  /** Once every group has its answer, or the owner picks one, the team knows whom to capture first, and its forecast that
      this would be the group it put first is scored. pick: which one, from 0. */
  land(m, pick = null, by = OWNER) {
    const v = verdictOf(m), n = pick ?? (v.best ? v.best.n : null), at = this.h.now();
    if (pick == null && !v.done) return m;
    if (pick != null) this.groupOf(m, pick);
    const done = n == null ? this.update(m, { status: 'failed', endedAt: at }) : this.update(m, { focus: { n, at, by: pick == null ? 'numbers' : OWNER, asked: standingOf(m)[n].counts.asked, seen: {} } });
    const first = standingOf(m)[0], note = verdictText(done);
    for (const r of this.h.meeting.linkedTo('trial', m.id)) {
      if (first.counts.asked) this.h.meeting.resolve(SYSTEM, r.id, n === 0, { note });
      else this.h.meeting.void(SYSTEM, r.id, 'The owner picked a group before anybody in the first one was asked, so nothing answers this forecast.');
    }
    this.h.log(by, n == null ? 'made.missed' : 'made.landed', m.id, { step: m.step, name: m.name, ...(n == null ? {} : { group: m.beach.groups[n].name, by: done.focus.by }) });
    if (n == null) return done;
    const now = this.putInUse(done, by);
    this.letGo();
    return now;
  }

  /** The owner picks which group the team captures: before everybody was asked, or instead of the one it has now. The
      one it leaves is captured, or given up when more people in it were asked since the team began with it. */
  pick(actor, id, n) {
    this.h.requireOwner(actor, 'Only the owner picks the group. Otherwise what people do decides.');
    return this.h.store.tx(() => {
      const m = this.get(id);
      need(m.beach, `${id} has no groups to pick from.`, 'conflict');
      need(['trying', 'in_use'].includes(m.status), m.status === 'waiting' ? `Say yes to ${id} first.` : `The team doesn’t work with ${id} any more.`, 'conflict');
      const g = this.groupOf(m, n);
      if (m.status === 'trying') return this.land(m, n);
      need(m.focus.n !== n, `“${g.name}” is the beachhead already.`, 'conflict');
      const all = standingOf(m), last = this.latest(m.step), at = this.h.now(), { moved: _moved, won: _won, alone: _alone, ...rest } = m;
      need(last.id === id || !['waiting', 'trying'].includes(last.status), `The next groups are there already, in ${last.id}: go on with those, or put them aside first.`, 'conflict');
      const what = isWon(m) ? 'won' : all[m.focus.n].counts.asked > m.focus.asked ? 'left' : '';
      this.stay(m.step, 'The owner picked another group.');
      this.update(rest, { focus: { n, at, by: OWNER, asked: all[n].counts.asked, seen: {} }, had: [...(m.had || []).filter(x => x.n !== n), ...(what ? [{ n: m.focus.n, what, at }] : [])] });
      this.h.log(OWNER, 'made.landed', id, { step: m.step, name: m.name, group: g.name, by: OWNER });
      this.letGo();
      this.restart(`The team captures “${g.name}” first now, so it starts this again.`);
      return this.get(id);
    });
  }

  /** The owner makes the beachhead smaller, until everybody in it needs the same: its new name, what they all need, and
      how many there are, once anybody knows. What these people did stays. What was made for the group as it was, the
      team makes again for the smaller one. */
  narrow(actor, id, change = {}) {
    this.h.requireOwner(actor, 'Only the owner says who belongs to the group: the owner talks to them.');
    return this.h.store.tx(() => {
      const m = this.get(id);
      need(m.beach && m.status === 'in_use', `${id} isn’t the beachhead the team captures now.`, 'conflict');
      need(!isWon(m), 'This group is captured already.', 'conflict');
      const { n } = m.focus, was = m.beach.groups[n], g = narrowed(was, change, m.beach.groups.filter((_, i) => i !== n).map(x => x.name)), { size: _size, ...counts } = (m.counts || {})[n] || {};
      this.update(m, {
        beach: { ...m.beach, groups: m.beach.groups.map((x, i) => (i === n ? g : x)) }, focus: { ...m.focus, seen: { ...m.focus.seen, same: 'yes' } },
        ...((g.name !== was.name || ![null, undefined, ''].includes(change.size)) && (m.counts || {})[n] ? { counts: { ...m.counts, [n]: counts } } : {}),
      });
      this.h.log(OWNER, 'made.narrowed', id, { step: m.step, name: m.name, group: g.name, was: was.name, same: g.same || '' });
      this.letGo();
      if (!sameWords(g.name, was.name)) this.restart(`The group is smaller now, “${g.name}”, so the team starts this again.`);
      return this.get(id);
    });
  }

  /** The owner says the group is captured, whatever else was filled in: the team looks for the people next to them. */
  onward(actor, id) {
    this.h.requireOwner(actor, 'Only the owner says that a group is captured: the owner sees what these people do.');
    return this.h.store.tx(() => {
      const m = this.get(id);
      need(m.beach && m.status === 'in_use', `${id} isn’t the beachhead the team captures now.`, 'conflict');
      need(!isWon(m), 'This group is captured already.', 'conflict');
      this.h.log(OWNER, 'made.won', id, { step: m.step, name: m.name, group: m.beach.groups[m.focus.n].name, by: OWNER });
      return this.update(m, { won: { at: this.h.now(), by: OWNER } });
    });
  }

  /** The owner says that nobody is left to capture: everybody who needs this comes to this business, so it is the only one,
      and the team stops looking for a next group. on: false when there is somebody next after all. */
  alone(actor, id, on = true) {
    this.h.requireOwner(actor, 'Only the owner says that nobody is left to capture.');
    return this.h.store.tx(() => {
      const m = this.get(id), last = this.latest(m.step), { alone: was, ...rest } = m;
      need(m.beach && m.status === 'in_use', `${id} isn’t the beachhead the team captures now.`, 'conflict');
      need(isWon(m), 'Capture this group completely first.', 'conflict');
      need(!!was !== !!on, on ? 'You are the only one already.' : 'The team looks for the next group already.', 'conflict');
      need(last.id === id || !['waiting', 'trying'].includes(last.status), `The next groups are there already, in ${last.id}: go on with those, or put them aside first.`, 'conflict');
      if (on) this.stay(m.step, 'The owner says that nobody is left to capture.');
      this.h.log(OWNER, on ? 'made.alone' : 'made.next', id, { step: m.step, name: m.name, ...(m.beach.only ? { only: m.beach.only } : {}) });
      return this.update(on ? m : rest, on ? { alone: { at: this.h.now() } } : {});
    });
  }

  /** Meetings on what the team makes for the beachhead start again, because it is for others now, or because these
      people need something else: what was drafted there was for the group as it was. */
  restart(note) {
    for (const s of this.h.workflow.get().steps) if (s.type === 'make' && this.aimOf(s)) this.stay(s.id, note);
  }

  /** A meeting about the next group stops, because the team stays with the one it has. */
  stay(step, note) {
    const open = this.h.meeting.openOn('make', step);
    if (open) this.h.meeting.void(SYSTEM, open.id, note, { changed: true });
  }

  /** The owner goes on without the test: the team builds on the idea as it is, and nothing is scored. Without
      asking anybody, the team starts with the group it put first. */
  skip(actor, id) {
    this.h.requireOwner(actor, 'Only the owner goes on without the test.');
    if (this.get(id).beach) return this.pick(actor, id, 0);
    return this.h.store.tx(() => {
      const m = this.get(id);
      need(m.status === 'trying', `${id} isn’t being tried now.`, 'conflict');
      this.untried(id, 'The owner went on without the test, so nothing answers this forecast.');
      this.h.log(OWNER, 'made.skipped', id, { step: m.step, name: m.name });
      return this.putInUse(this.update(m, { trial: { skipped: true, at: this.h.now() } }), OWNER);
    });
  }

  /** The owner wants it made again, and says what should be different: something that waits for a yes or is
      being tried, something in use, or something the owner put aside. */
  back(actor, id, note) {
    this.h.requireOwner(actor, 'Only the owner sends back what the team made.');
    const m = this.get(id);
    note = clean(note, 1000);
    need(!m.decision, `You decided on ${id} already. The next pit stop comes after the next test.`, 'conflict');
    const last = this.latest(m.step).id === id;
    need(['waiting', 'trying', 'in_use'].includes(m.status) || (m.status === 'dropped' && last), last ? `The team is making ${id} again already.` : `There is something newer than ${id}.`, 'conflict');
    need(this.h.workflow.has(m.step), `“${m.name}” isn’t in the workflow, so nobody would make it again. Plug the step in first.`, 'conflict');
    need(note, 'Say what should be different, so the team can make it again.');
    if (m.status === 'waiting') {
      this.h.approvals.decide(OWNER, m.approval, 'reject', note);
      return this.get(id);
    }
    return this.h.store.tx(() => {
      this.h.log(OWNER, 'made.sent_back', id, { step: m.step, name: m.name, note });
      this.untried(id, `The owner sent ${id} back before trying it.`);
      const now = this.update(m, { status: 'sent_back', note, endedAt: this.h.now() });
      if (m.model) this.letGo();
      return now;
    });
  }

  /** The owner doesn't use it, and nobody has to make it again: the team goes on without it. */
  drop(actor, id) {
    this.h.requireOwner(actor, 'Only the owner puts aside what the team made.');
    return this.h.store.tx(() => {
      const m = this.get(id);
      need(['waiting', 'trying', 'in_use'].includes(m.status), `${id} isn’t in use, and doesn’t wait for a yes.`, 'conflict');
      this.h.log(OWNER, 'made.dropped', id, { step: m.step, name: m.name });
      /* After a group that was won, the owner goes on without the next one. */
      const on = m.beach ? this.beach() : null, rests = on && on.id !== id && isWon(on) ? { rests: on.beach.groups[on.focus.n].name } : {};
      if (m.status !== 'in_use') return this.update(this.settle(m, false, 'The owner doesn’t use it.', 'dropped'), rests);
      return this.update(m, { status: 'dropped', endedAt: this.h.now() });
    });
  }

  /** What waited for a yes, or was being tried, gets another answer: its approval closes, and the team's
      forecast that the owner would use it as it is didn't come true. */
  settle(m, yes, note, status) {
    if (m.status === 'waiting') this.h.approvals.withdraw(m.approval, note);
    this.answered(m.id, yes, note);
    this.untried(m.id, note);
    return this.update(m, { status, endedAt: this.h.now() });
  }

  answered(id, yes, note) {
    for (const r of this.h.meeting.linkedTo('made', id)) this.h.meeting.resolve(SYSTEM, r.id, yes, { note });
  }

  /** An idea that is never tried leaves the forecast on its test without an answer. */
  untried(id, note) {
    for (const r of this.h.meeting.linkedTo('trial', id)) this.h.meeting.void(SYSTEM, r.id, note);
  }

  /** One made thing as text, for whoever reads it or hands it on. */
  text(id, { you = false } = {}) {
    const m = this.get(id);
    if (m.apart) return takenText(m, { you });
    const sheet = [...sheetLines(m, this.h.policy().currency, { you }), ...modelLines(m, this.h.policy().currency, { you }), ...beachLines(m, this.h.policy().currency, this.h.now(), { you })].map(([what, text]) => `${what}: ${text}`).join('\n');
    const advice = m.review ? [`The advice: ${ADVICE_ON[m.review.advice]}.${m.decision ? ` Decided: ${ADVICE_ON[m.decision.what]}.` : ''}`, ...m.review.changes.map((c, i) => `${i + 1}. ${c.text} Why: ${c.why}`)].join('\n') : '';
    return [m.title, ...(sheet ? [sheet] : []), ...(advice ? [advice] : []), ...m.parts.map(p => (m.parts.length > 1 ? `${p.name}\n${p.text}` : p.text))].join('\n\n');
  }
}
