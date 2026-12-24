/* Work items. A task names the requirements or preferences it serves, and is finished with a result for
   the check of every requirement it serves. Tasks belong to the team, never to one agent: any agent may
   raise one or do the work, and when one is finished every agent drafts its own report of the checks
   in the team's meeting on it (meeting.js). The team's pick counts if the team gives it at least even
   odds that the owner would find the task as it says. Only the owner can report a check done by a
   person, and the owner's own report needs no meeting. */
import { need, clean, list, OWNER, TEAM } from './util.js';
import { BINDING } from './pve.js';

const RESULTS = ['pass', 'fail', 'not_run'];

export class Tasks {
  constructor(h) { this.h = h; }

  get(id) {
    const t = this.h.store.get('task', id);
    need(t, `There is no task "${id}".`, 'not_found');
    return t;
  }

  list({ status, pve } = {}) {
    return this.h.store.all('task').filter(t => (!status || t.status === status) && (!pve || t.pve === pve));
  }

  /** A new task: the team's, whoever raises it. */
  create(actor, { pve, ...input } = {}) {
    this.h.requireActor(actor);
    const t = this.check(clean(pve, 40), input);
    return this.h.store.tx(() => this.insert(actor === OWNER ? OWNER : TEAM, t));
  }

  /** A task, checked: a title, a plan and the PvE items it serves, in this PvE or one above it. */
  check(pveId, { title, plan, serves } = {}) {
    const doc = this.h.pve.get(pveId);
    title = clean(title, 200);
    need(title, 'A task needs a title.');
    const refs = [...new Set(list(serves).map(s => clean(s, 80)).filter(Boolean))];
    need(refs.length, `Say which requirement or preference this task serves, like ["${doc.id}:R1"]. Work that serves nothing in the PvE isn't done.`);
    const allowed = new Set([doc.id, ...this.h.pve.ancestors(doc.id).map(d => d.id)]);
    for (const r of refs) {
      const found = this.h.pve.resolve(r);
      need(found, `${r} doesn't exist.`, 'not_found');
      need(allowed.has(found.doc.id), `${r} isn't in ${doc.id} or a PvE above it.`);
    }
    return { pve: doc.id, pveVersion: doc.version, title, plan: clean(plan, 4000), serves: refs };
  }

  insert(by, t) {
    const id = `task-${this.h.store.next('task')}`;
    const task = { id, ...t, by, status: 'open', createdAt: this.h.now() };
    this.h.store.insert('task', id, task, task.createdAt);
    this.h.log(by, 'task.created', id, { title: task.title, serves: task.serves });
    return task;
  }

  /** checks: [{ ref, result: pass | fail | not_run, evidence, checkedBy: agent | automated | person }].
      The owner's report counts at once. An agent's is its draft in the team's meeting on the task. */
  complete(actor, id, input = {}) {
    this.h.requireActor(actor);
    if (actor !== OWNER) {
      const t = this.get(id);
      need(t.status !== 'verified', `${id} is already verified.`, 'conflict');
      return this.h.meeting.submit(actor, 'task', id, input);
    }
    return this.h.store.tx(() => this.finish(id, this.checkReport(id, input, { owner: true }), OWNER));
  }

  /** The owner looked at a requirement or constraint and says whether it holds: a task that is done at once,
      with what the owner saw. */
  checked(actor, ref, { holds, saw } = {}) {
    this.h.requireOwner(actor, 'Only the owner says that a person checked something. An agent reports a check on a task.');
    const found = this.h.pve.resolve(ref);
    need(found && BINDING.has(found.section), `${ref} isn’t a requirement or a constraint.`, 'not_found');
    need(typeof holds === 'boolean', 'Say whether it holds.');
    need(clean(saw, 1000), 'Say what you looked at, and what you saw.');
    return this.h.store.tx(() => {
      const t = this.create(OWNER, { pve: found.doc.id, title: `Check: ${clean(found.item.text, 180)}`, serves: [ref] });
      return this.complete(OWNER, t.id, { checks: [{ ref, result: holds ? 'pass' : 'fail', evidence: saw }] });
    });
  }

  /** A report on a task, checked: a result with evidence for every binding item it serves. */
  checkReport(id, { checks, note } = {}, { owner = false } = {}) {
    const t = this.get(id);
    need(t.status !== 'verified', `${id} is already verified.`, 'conflict');
    const given = list(checks);
    const binding = t.serves.filter(r => BINDING.has(this.h.pve.resolve(r)?.section));
    const out = [];
    for (const ref of binding) {
      const c = given.find(x => x && x.ref === ref);
      need(c, `Report the check for ${ref}: pass, fail or not_run, with evidence.`);
      need(RESULTS.includes(c.result), `The result for ${ref} is pass, fail or not_run.`);
      const by = c.checkedBy || (owner ? 'person' : 'agent');
      need(['agent', 'automated', 'person'].includes(by), 'checkedBy is agent, automated or person.');
      need(by !== 'person' || owner, 'Only the owner can report a check done by a person. Don’t claim a person tested or approved something unless they did.', 'forbidden');
      const evidence = clean(c.evidence, 1000);
      need(c.result === 'not_run' || evidence, `Give evidence for the ${ref} check.`);
      out.push({ ref, result: c.result, evidence, checkedBy: by });
    }
    const outcome = out.some(c => c.result === 'fail') ? 'failed' : out.some(c => c.result === 'not_run') ? 'unverified' : 'verified';
    return { checks: out, note: clean(note, 2000), outcome };
  }

  finish(id, report, by) {
    const t = this.get(id);
    const at = this.h.now();
    const done = { ...t, checks: report.checks.map(c => ({ ...c, at })), note: report.note, status: report.outcome, completedAt: at, completedBy: by };
    this.h.store.put('task', id, done, at);
    this.h.log(by, 'task.completed', id, { status: done.status });
    return done;
  }

  /** The owner says a finished task isn't done after all: it is open again. Its report stays in the log. */
  reopen(actor, id) {
    this.h.requireOwner(actor, 'Only the owner reopens a task.');
    return this.h.store.tx(() => {
      const t = this.get(id);
      need(t.status !== 'open', `${id} is open already.`, 'conflict');
      const { checks: _checks, note: _note, completedAt: _at, completedBy: _by, ...rest } = t;
      const open = { ...rest, status: 'open' };
      this.h.store.put('task', id, open, this.h.now());
      this.h.log(OWNER, 'task.reopened', id, { was: t.status });
      return open;
    });
  }

  /** What the team's meeting on a finished task decides. */
  forMeeting(id) {
    const t = this.get(id);
    return {
      question: `How do the checks of ${t.id} come out? "${t.title}"`,
      context: `${t.plan ? `Plan: ${t.plan} ` : ''}It serves ${t.serves.join(', ')}.`,
    };
  }

  /** The team's meeting picked this report and gives it at least even odds: it counts. */
  adopt(id, report) {
    const done = this.finish(id, report, TEAM);
    return { kind: 'task', id, note: `${id} is ${done.status}.` };
  }
}

