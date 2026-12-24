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
   learned. That outcome scores the team's forecast, so here too only the real world counts. */
import { need, clean, list, dayOf, OWNER, SYSTEM, TEAM } from './util.js';
import { checkCopy } from './rules.js';
import { checkSheet, judge, sheetLines, trialText } from './leverage.js';

const DAY = 86400000;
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

  /** What the team works from: for each step the one in use, in the order of the workflow. What a step made
      stays in use when the step is taken out. */
  inUse() {
    const order = this.h.workflow.get().steps.map(s => s.id);
    const place = m => { const i = order.indexOf(m.step); return i < 0 ? order.length : i; };
    return this.list({ status: 'in_use' }).sort((a, b) => place(a) - place(b));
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
    if (last.status === 'sent_back' || last.status === 'failed') return { due: true, why: last.status, made: last.id };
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
      const d = this.check({ serves: last ? last.serves : [], ...input, sheet: input.sheet || (last && last.sheet) }, s, { owner: true });
      const open = this.h.meeting.openOn('make', s.id);
      if (open) this.h.meeting.void(SYSTEM, open.id, 'The owner made it, so the team doesn’t have to.', { changed: true });
      if (last && ['waiting', 'trying'].includes(last.status)) this.settle(last, false, 'The owner changed it.', 'replaced');
      const m = this.insert(d, s, OWNER);
      const tested = last && last.status === 'in_use' && last.trial && JSON.stringify(last.sheet.measure) === JSON.stringify(m.sheet.measure);
      return tested ? this.putInUse(this.update(m, { trial: last.trial }), OWNER) : this.accept(m, s, OWNER);
    });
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
    const serves = [...new Set(list(input.serves).map(x => clean(x, 80)).filter(Boolean))];
    need(serves.length || owner, 'Say what in the PvE it serves, like ["business:P1"]. Work that serves nothing in the PvE isn’t done.');
    for (const r of serves) need(this.h.pve.resolve(r), `${r} doesn't exist.`, 'not_found');
    if (s.seen && !owner) {
      const wrong = checkCopy([title, ...parts.map(p => p.text)].join('\n'));
      need(!wrong.length, wrong.join(' '));
    }
    return { title, parts, serves, ...(s.sheet ? { sheet: checkSheet(input.sheet, parts, { owner }) } : {}) };
  }

  insert(d, s, by) {
    const root = this.h.pve.root();
    const id = `made-${this.h.store.next('made')}`;
    const m = { id, step: s.id, name: s.name, ...d, by, status: 'made', round: this.h.workflow.rounds(), pveVersion: root ? root.version : null, createdAt: this.h.now() };
    this.h.store.insert('made', id, m, m.createdAt);
    this.h.log(by, 'made.saved', id, { step: s.id, name: s.name, title: d.title });
    return m;
  }

  update(m, change) {
    const next = { ...m, ...change };
    this.h.store.put('made', m.id, next, this.h.now());
    return next;
  }

  /** What happens after the yes: the team works from it, or, with an idea, the owner tries it first. */
  accept(m, s, by) {
    if (!s.sheet) return this.putInUse(m, by);
    this.h.log(by, 'made.trying', m.id, { step: m.step, name: m.name });
    return this.update(m, { status: 'trying', yesAt: this.h.now() });
  }

  /** From now on the team works from this one, and the one before it has had its time. */
  putInUse(m, by) {
    for (const old of this.list({ step: m.step, status: 'in_use' })) if (old.id !== m.id) this.update(old, { status: 'replaced', replacedAt: this.h.now() });
    const now = this.update(this.get(m.id), { status: 'in_use', usedAt: this.h.now() });
    this.h.log(by, 'made.used', m.id, { step: m.step, name: m.name });
    return now;
  }

  /** The team's meeting picked this version. It is in use at once, or waits for the owner's yes. */
  adopt(d, stepId) {
    const s = this.h.workflow.step(stepId);
    need(s, 'The owner took this step out of the workflow.', 'conflict');
    const m = this.insert(d, s, TEAM);
    if (!s.ask) {
      this.accept(m, s, TEAM);
      return { kind: 'made', id: m.id, note: s.sheet ? `The owner tries ${m.id}, “${m.title}”, once.` : `${m.id}, “${m.title}”, is in use.` };
    }
    const approval = this.h.approvals.request(TEAM, {
      type: 'made', subject: m.id, summary: s.sheet ? `Try “${m.title}” once, at no cost (${s.name})` : `Use “${m.title}” (${s.name})`,
      reasons: [s.sheet ? `You try it once before the team builds on it: about ${m.sheet.minutes} minutes of your time, and no money.` : `“${s.name}” waits for your yes before the team works from it.`],
    });
    this.update(m, { status: 'waiting', approval: approval.id });
    return { kind: 'made', id: m.id, waiting: approval.id, note: `${m.id}, “${m.title}”, waits for the owner’s yes.` };
  }

  /** What the team's meeting on a step decides. */
  forMeeting(stepId) {
    const s = this.h.workflow.step(stepId);
    need(s && s.type === 'make', `"${stepId}" isn't a step the team makes something in now.`, 'not_found');
    const last = this.latest(s.id);
    const before = !last ? ''
      : last.status === 'sent_back' ? `The owner sent ${last.id} back: ${last.note}`
        : last.status === 'failed' ? `The last idea, ${last.id}, “${last.title}”, was tried and dropped. ${trialText(last)} Find another, with what that test showed.`
          : s.sheet ? `The last idea is ${last.id}, “${last.title}”. Find another change, or a better way to make that one.` : `The last one is ${last.id}: make it better with what is known now.`;
    return {
      question: s.sheet ? 'Which change does the owner try first, at no cost?' : `What does the team make in “${s.name}”?`,
      context: [
        s.task, `Its parts: ${s.parts.join('; ')}.`, before,
        s.seen ? 'Customers will read it: no urgency or scarcity, and no shaming.' : '',
        s.ask ? `It waits for the owner’s yes before ${s.sheet ? 'the owner tries it' : 'the team works from it'}.` : '',
        s.sheet ? 'What the owner measures decides whether the team builds on it.' : '',
      ].filter(Boolean).join(' '),
    };
  }

  /* ---- the owner's answer ---- */

  /** The owner's yes, through the approval. */
  approved(id) {
    const m = this.get(id);
    need(m.status === 'waiting', `${id} doesn’t wait for a yes.`, 'conflict');
    this.answered(id, true, `The owner uses ${id} as it is.`);
    return this.accept(m, this.stepOf(m.step), OWNER);
  }

  /** The owner's no, through the approval, with what should be different: the team makes it again. */
  rejected(id, note) {
    const m = this.get(id);
    need(m.status === 'waiting', `${id} doesn’t wait for a yes.`, 'conflict');
    need(note, 'Say what should be different, so the team can make it again.');
    this.answered(id, false, `The owner sent ${id} back: ${note}`);
    this.untried(id, `The owner sent ${id} back before trying it.`);
    return this.update(m, { status: 'sent_back', note, endedAt: this.h.now() });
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
      return this.update(m, { status: 'sent_back', note, endedAt: this.h.now() });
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
    const sheet = sheetLines(m, this.h.policy().currency, { you }).map(([what, text]) => `${what}: ${text}`).join('\n');
    return [m.title, ...(sheet ? [sheet] : []), ...m.parts.map(p => (m.parts.length > 1 ? `${p.name}\n${p.text}` : p.text))].join('\n\n');
  }
}
