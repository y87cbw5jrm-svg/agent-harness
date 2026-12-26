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

   A pit stop (pitstop.js) comes with advice: go on, change the PvE, or stop. The owner doesn't use it but
   decides on it, and what the owner decides is carried out at once: the changes the owner takes over make
   one new version of the PvE, and stop pauses everything. */
import { need, clean, list, dayOf, plural, sentence, OWNER, SYSTEM, TEAM } from './util.js';
import { checkCopy } from './rules.js';
import { VALUE, checkSheet, checkSaves, judge, savesOf, savesText, sheetLines, trialText } from './leverage.js';
import { FOUND, MODEL, QUESTIONS, carried, checkModel, foundOut, modelLines, modelText, startFor } from './model.js';
import { APART, MAX_APART, SIDES, apartText, checkApart, checkSubject, lessons, questionOf, sameSubject, subjectName, subjectText, takenText } from './apart.js';
import { ADVICE_ON } from './pitstop.js';
import { SECTIONS } from './pve.js';

const DAY = 86400000;
/** Whether what a step makes goes with the business model: the offer does, and looking back on a test doesn't. */
const follows = s => !(s.sheet || s.model || s.review || s.needsTest || s.apart);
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

  /** Whether something the team made goes with a business model that was given up since, in a step after it.
      What the owner wrote, and what the owner put right in a model, the owner looks after. */
  outgrown(m) {
    if (!m.goesWith || m.by !== TEAM) return false;
    if (m.status === 'replaced') return this.latest(m.step).id === m.id; /* letGo took it back */
    if (m.status !== 'waiting' && !(m.status === 'in_use' && this.model())) return false;
    const order = this.h.workflow.get().order.map(s => s.id), models = this.list({ step: MODEL });
    return order.indexOf(m.step) >= order.indexOf(MODEL)
      && models.slice(models.findIndex(x => x.id === m.goesWith)).some((x, i) => x.status === 'sent_back' || (i > 0 && (x.by === TEAM || x.chosen) && !!x.usedAt));
  }

  /** What still waits for a yes when its business model is given up isn't worth the owner's time any more: the
      team makes it again for the next model. Nobody can tell whether the owner would have used it. */
  letGo() {
    for (const m of this.list({ status: 'waiting' })) {
      if (!this.outgrown(m)) continue;
      const note = 'The business model it goes with was given up.';
      for (const r of this.h.meeting.linkedTo('made', m.id)) this.h.meeting.void(SYSTEM, r.id, note, { replaced: true });
      this.settle(m, false, note, 'replaced');
    }
  }

  /** Where an agent starts its own business model. By turns, so that the drafts of one meeting differ. */
  startOf(agent) {
    return startFor(this.h.activeAgents().findIndex(a => a.id === agent), this.list({ step: MODEL }).length);
  }

  /** On which side an agent starts to take a business apart. By turns, so that the team looks at it from all sides. */
  sideOf(agent) {
    return SIDES[(Math.max(0, this.h.activeAgents().findIndex(a => a.id === agent)) + this.list({ step: APART }).length) % SIDES.length];
  }

  /** Whether a step has something to make now: { due, why }, { waiting } for the owner's yes or { trying }
      while the owner tries it, and what it made last. Something new is due after every test, or a week after
      the last one came into use, when the step says so, and when an idea didn't hold. early: it needs a test
      that has ended, and there is none yet. */
  state(step, rounds = this.h.workflow.rounds()) {
    const last = this.latest(step.id);
    if (!last) return step.needsTest && !rounds ? { due: false, early: true } : { due: true, why: 'new' };
    if (last.status === 'waiting') return { due: false, waiting: last.id, made: last.id };
    if (last.status === 'trying') return { due: false, trying: last.id, made: last.id };
    if (step.apart && step.of && !this.list({ step: step.id }).some(m => m.status !== 'replaced' && sameSubject(m.apart.of, step.of))) return { due: true, why: 'subject', made: last.id };
    if (last.status === 'sent_back' || last.status === 'failed') return { due: true, why: last.status, made: last.id };
    if (this.outgrown(last)) return { due: true, why: 'model', made: last.id };
    if (step.repeat === 'round') {
      const due = this.h.workflow.has('test') && last.round < rounds;
      return { due, made: last.id, ...(due ? { why: 'again' } : {}) };
    }
    if (step.repeat === 'week') {
      const next = dayOf(new Date(Date.parse(dayOf(last.usedAt || last.createdAt)) + 7 * DAY).toISOString());
      const due = dayOf(this.h.now()) >= next;
      return { due, made: last.id, ...(due ? { why: 'again' } : { next }) };
    }
    return { due: false, made: last.id };
  }

  /** An agent's version is its draft in the team's meeting on the step: the team's pick counts. The owner's
      own is in use at once, and an idea of the owner's own is tried first, unless its test was done already. */
  save(actor, step, input = {}) {
    this.h.requireActor(actor);
    if (actor !== OWNER) return this.h.meeting.submit(actor, 'make', clean(step, 40), input);
    return this.h.store.tx(() => {
      const s = this.stepOf(step);
      const last = this.latest(s.id);
      const d = this.check({ serves: last ? last.serves : [], ...input, sheet: input.sheet || (last && last.sheet && { ...last.sheet, saves: savesOf(last) }), model: input.model || (last && last.model) || {}, apart: input.apart || (last && last.apart) || {} }, s, { owner: true });
      const open = this.h.meeting.openOn('make', s.id);
      if (open) this.h.meeting.void(SYSTEM, open.id, 'The owner made it, so the team doesn’t have to.', { changed: true });
      if (last && ['waiting', 'trying'].includes(last.status)) this.settle(last, false, 'The owner changed it.', 'replaced');
      const m = this.insert(d, s, OWNER, input.chosen ? { chosen: true } : {});
      const tested = last && last.status === 'in_use' && last.trial && JSON.stringify(last.sheet.measure) === JSON.stringify(m.sheet.measure);
      return tested ? this.putInUse(this.update(m, { trial: last.trial }), OWNER) : this.accept(m, s, OWNER);
    });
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
    const missing = parts.filter(p => !p.text);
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
    return { title, parts, serves, ...(s.sheet ? { sheet: checkSheet(input.sheet, parts, { owner }) } : {}), ...(s.model ? { model: this.checkModel(input.model, owner) } : {}), ...(s.apart ? { apart: this.checkApart(input.apart, s, owner) } : {}), ...(s.review ? { review: this.h.pitstop.check(input) } : {}) };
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
    const root = this.h.pve.root(), model = follows(s) ? this.model() : null;
    const id = `made-${this.h.store.next('made')}`;
    const m = { id, step: s.id, name: s.name, ...d, ...(d.model ? { learned: carried(d.model, this.found()) } : {}), ...(d.apart ? { apart: this.whole(d.apart) } : {}), ...(model ? { goesWith: model.id } : {}), by, ...more, status: 'made', round: this.h.workflow.rounds(), pveVersion: root ? root.version : null, createdAt: this.h.now(), ...(s.review ? { facts: this.h.pitstop.facts() } : {}) };
    this.h.store.insert('made', id, m, m.createdAt);
    this.h.log(by, 'made.saved', id, { step: s.id, name: s.name, title: d.title, ...more });
    return m;
  }

  update(m, change) {
    const next = { ...m, ...change };
    this.h.store.put('made', m.id, next, this.h.now());
    return next;
  }

  /** What happens after the yes: the team works from it, or, with an idea, the owner tries it first. The
      advice of a pit stop is carried out. */
  accept(m, s, by) {
    if (s.review) return this.conclude(m, {}, by);
    if (!s.sheet) return this.putInUse(m, by);
    this.h.log(by, 'made.trying', m.id, { step: m.step, name: m.name });
    return this.update(m, { status: 'trying', yesAt: this.h.now() });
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

  /** The team's meeting picked this version. It is in use at once, or waits for the owner's yes. Advice to
      change the PvE or to stop always waits: the owner may only leave going on to the team. */
  adopt(d, stepId) {
    const s = this.h.workflow.step(stepId);
    need(s, 'The owner took this step out of the workflow.', 'conflict');
    const m = this.insert(d, s, TEAM);
    if (!s.ask && !(s.review && m.review.advice !== 'go_on')) {
      this.accept(m, s, TEAM);
      return { kind: 'made', id: m.id, note: s.sheet ? `The owner tries ${m.id}, “${m.title}”, once.` : s.review ? `${m.id}: the team goes on with the plan as it is.` : `${m.id}, “${m.title}”, is in use.` };
    }
    const approval = this.h.approvals.request(TEAM, {
      type: 'made', subject: m.id,
      summary: s.sheet ? `Try “${m.title}” once, at no cost (${s.name})` : s.review ? `${s.name}: the team advises to ${ADVICE_ON[m.review.advice]}. “${m.title}”` : `Use “${m.title}” (${s.name})`,
      reasons: s.sheet ? [`You try it once before the team builds on it: about ${m.sheet.minutes} minutes of your time, and no money.`,
        sentence(`${VALUE.name}: ${this.saves(m, { you: true })}`)]
        : s.review ? ['You decide: go on, change the plan or stop.', ...m.review.changes.map((c, i) => `${i + 1}. ${c.text} Why: ${c.why}`)]
          : [...(m.model ? [modelText(m, this.h.policy().currency)] : m.apart ? [apartText(m)] : []), `“${s.name}” waits for your yes before the team works from it.`],
    });
    this.update(m, { status: 'waiting', approval: approval.id });
    return { kind: 'made', id: m.id, waiting: approval.id, note: s.review ? `${m.id}: the team advises to ${ADVICE_ON[m.review.advice]}, and the owner decides.` : `${m.id}, “${m.title}”, waits for the owner’s yes.` };
  }

  /** What the team's meeting on a step decides. */
  forMeeting(stepId) {
    const s = this.h.workflow.step(stepId);
    need(s && s.type === 'make', `"${stepId}" isn't a step the team makes something in now.`, 'not_found');
    const last = this.latest(s.id);
    const other = s.apart && s.of && last && !sameSubject(last.apart.of, s.of);
    const before = !last ? ''
      : other ? `What was taken apart before this, ${subjectName(last.apart.of)} (${last.id}), is something else: this one starts from nothing.`
      : last.status === 'sent_back' ? `The owner sent ${last.id} back: ${last.note}`
        : last.status === 'failed' ? `The last idea, ${last.id}, “${last.title}”, was tried and dropped. ${trialText(last)} Find another, with what that test showed.`
          : s.sheet ? `The last idea is ${last.id}, “${last.title}”. Find another change, or a better way to make that one.`
            : this.outgrown(last) ? `The last one is ${last.id}, which goes with an earlier business model: keep what still fits, and change what doesn’t.`
              : last.decision ? `At the last one, ${last.id}, the owner decided to ${ADVICE_ON[last.decision.what]}. Look at what has happened since.`
              : `The last one is ${last.id}: make it better with what is known now.`;
    const facts = s.review || (s.apart && s.of && s.of.kind === 'ours') ? this.h.pitstop.lines() : null;
    /* A step that works for customers starts from what the change is worth to them. */
    const idea = s.sheet || s.review || s.apart ? null : this.idea();
    /* What a step makes goes with the business model, when there is one. */
    const model = follows(s) ? this.model() : null, found = s.model ? this.found() : [];
    /* What was learned from others is for every step that still has something to make up. */
    const learnt = s.apart || s.review || s.needsTest ? [] : this.apart();
    const told = wrong => found.filter(x => (x.known === 'wrong') === wrong).map(x => `“${x.text.replace(/\.$/, '')}” (${x.source})`).join('; ');
    return {
      question: s.sheet ? 'Which change does the owner try first, at no cost?' : s.model ? 'Which business model does the team work from?' : s.review ? 'What does the team advise the owner at this pit stop: go on, change the plan or stop?' : s.apart ? questionOf(s.of) : `What does the team make in “${s.name}”?`,
      context: [
        s.task, s.apart ? `What to take apart: ${subjectText(s.of)}` : '', `Its parts: ${s.parts.join('; ')}.`, before,
        ...learnt.map(m => `${m.by === OWNER ? 'The owner' : 'The team'} took ${subjectName(m.apart.of)} apart (${m.id}). ${apartText(m)} ${lessons(m.apart)}`),
        learnt.length ? 'Learn from how it works, and copy no name, text or picture of it. The plan leads.' : '',
        idea ? `The team builds on ${idea.id}, the change “${idea.sheet.before} → ${idea.sheet.after}”. ${sentence(`${VALUE.name}: ${this.saves(idea)}`)} Say what people get back from it. A price leaves them clearly better off: it takes a share of what the change is worth to them, and never all of it. A number that is still a guess is no promise, so customers don’t read it.` : '',
        model ? `The team works from the business model ${model.id}, “${model.title}”. ${modelText(model, this.h.policy().currency)} What this step makes goes with it: the same people, the same way to earn. What is still a guess is no promise.` : '',
        told(false) ? `The owner found out that this is true: ${told(false)}.` : '',
        told(true) ? `The owner found out that this isn’t true, so no model rests on it: ${told(true)}.` : '',
        s.review ? 'The owner decides on the advice.' : '',
        s.review && this.model() ? `Hold the business model against the facts too. Ask of it: ${QUESTIONS.join(' ')}` : '',
        s.seen ? 'Customers will read it: no urgency or scarcity, and no shaming.' : '',
        s.ask && !s.review ? `It waits for the owner’s yes before ${s.sheet ? 'the owner tries it' : 'the team works from it'}.` : '',
        s.sheet ? 'What the owner measures decides whether the team builds on it.' : '',
      ].filter(Boolean).join(' '),
      ...(facts ? { facts: `The facts. The business: ${facts.project.join(' ')} The plan next to the numbers: ${facts.innovation.join(' ')} The team: ${facts.team.join(' ')}` } : {}),
    };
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
    need(m.status === 'waiting', m.status === 'in_use' ? `${id} is in use already.` : m.status === 'trying' ? `You said yes to ${id} already: try it once, and fill in what you measured.` : `${id} doesn’t wait for a yes.`, 'conflict');
    this.h.approvals.decide(OWNER, m.approval, 'approve');
    return this.get(id);
  }

  /** The owner tried an idea once: before and after are what was measured, minutes the time it took. What was
      agreed before the test decides. The idea holds, and the team builds on it, or it is dropped, and the
      team looks for another. Either way the team's forecast is scored. */
  tried(actor, id, { before, after, minutes = null, note } = {}) {
    this.h.requireOwner(actor, 'Only the owner says what the test showed: it was done in the real world.');
    return this.h.store.tx(() => {
      const m = this.get(id);
      need(m.status === 'trying', m.status === 'waiting' ? `Say yes to ${id} first, and then try it.` : `${id} isn’t being tried now.`, 'conflict');
      const { held, text } = judge(m.sheet.measure, before, after);
      need(minutes === null || (typeof minutes === 'number' && Number.isFinite(minutes) && minutes >= 0), 'The time it took is a number of minutes.');
      const done = this.update(m, { trial: { before, after, minutes, note: clean(note, 1000), held, at: this.h.now() } });
      for (const r of this.h.meeting.linkedTo('trial', id)) this.h.meeting.resolve(SYSTEM, r.id, held, { note: text });
      this.h.log(OWNER, 'made.tried', id, { step: m.step, name: m.name, held, before, after });
      return held ? this.putInUse(done, OWNER) : this.update(done, { status: 'failed', endedAt: this.h.now() });
    });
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

  /** The owner goes on without the test: the team builds on the idea as it is, and nothing is scored. */
  skip(actor, id) {
    this.h.requireOwner(actor, 'Only the owner goes on without the test.');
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
      if (m.status !== 'in_use') return this.settle(m, false, 'The owner doesn’t use it.', 'dropped');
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
    const sheet = [...sheetLines(m, this.h.policy().currency, { you }), ...modelLines(m, this.h.policy().currency, { you })].map(([what, text]) => `${what}: ${text}`).join('\n');
    const advice = m.review ? [`The advice: ${ADVICE_ON[m.review.advice]}.${m.decision ? ` Decided: ${ADVICE_ON[m.decision.what]}.` : ''}`, ...m.review.changes.map((c, i) => `${i + 1}. ${c.text} Why: ${c.why}`)].join('\n') : '';
    return [m.title, ...(sheet ? [sheet] : []), ...(advice ? [advice] : []), ...m.parts.map(p => (m.parts.length > 1 ? `${p.name}\n${p.text}` : p.text))].join('\n\n');
  }
}
