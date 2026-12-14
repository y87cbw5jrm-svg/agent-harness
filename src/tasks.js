/* Work items. A task names the requirements or preferences it serves, and is finished with a result
   for the check of every requirement it serves. Only the owner can report a check done by a person. */
import { need, clean, list, OWNER, SYSTEM } from './util.js';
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

  create(actor, { pve, title, plan, serves } = {}) {
    this.h.requireActor(actor);
    const doc = this.h.pve.get(clean(pve, 40));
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
    return this.h.store.tx(() => {
      const id = `task-${this.h.store.next('task')}`;
      const t = { id, pve: doc.id, pveVersion: doc.version, title, plan: clean(plan, 4000), serves: refs, by: actor, status: 'open', createdAt: this.h.now() };
      this.h.store.insert('task', id, t, t.createdAt);
      this.h.log(actor, 'task.created', id, { title, serves: refs });
      return t;
    });
  }

  /** checks: [{ ref, result: pass | fail | not_run, evidence, checkedBy: agent | automated | person }]
      A task an agent finishes goes through a meeting first: the other agents look at the checks and
      their evidence before the result counts. */
  complete(actor, id, { checks, note } = {}) {
    this.h.requireActor(actor);
    return this.h.store.tx(() => {
      const t = this.get(id);
      need(t.status !== 'verified', `${id} is already verified.`, 'conflict');
      need(t.status !== 'reviewing', `${id} is in its meeting. Finish it again only if the meeting blocks it.`, 'conflict');
      const given = list(checks);
      const binding = t.serves.filter(r => BINDING.has(this.h.pve.resolve(r)?.section));
      const out = [];
      for (const ref of binding) {
        const c = given.find(x => x && x.ref === ref);
        need(c, `Report the check for ${ref}: pass, fail or not_run, with evidence.`);
        need(RESULTS.includes(c.result), `The result for ${ref} is pass, fail or not_run.`);
        const by = c.checkedBy || (actor === OWNER ? 'person' : 'agent');
        need(['agent', 'automated', 'person'].includes(by), 'checkedBy is agent, automated or person.');
        need(by !== 'person' || actor === OWNER, 'Only the owner can report a check done by a person. Don’t claim a person tested or approved something unless they did.', 'forbidden');
        const evidence = clean(c.evidence, 1000);
        need(c.result === 'not_run' || evidence, `Give evidence for the ${ref} check.`);
        out.push({ ref, result: c.result, evidence, checkedBy: by, at: this.h.now() });
      }
      t.checks = out;
      t.note = clean(note, 2000);
      const status = out.some(c => c.result === 'fail') ? 'failed' : out.some(c => c.result === 'not_run') ? 'unverified' : 'verified';
      t.completedAt = this.h.now();
      t.completedBy = actor;
      if (actor === OWNER) {
        t.status = status;
        delete t.outcome;
        this.h.store.put('task', id, t, this.h.now());
        this.h.log(actor, 'task.completed', id, { status });
        return t;
      }
      t.status = 'reviewing';
      t.outcome = status;
      this.h.store.put('task', id, t, this.h.now());
      this.h.log(actor, 'task.completed', id, { status: 'reviewing', outcome: status });
      this.h.meeting.supersede('task', id, `${id} was finished again, so a new meeting reviews that.`);
      const round = this.h.meeting.convene('task', id);
      return { ...t, meeting: round.id, note: `Every agent looks at your checks and evidence in ${round.id}. When it clears, ${id} is ${status}.` };
    });
  }

  /** What a meeting on a finished task is about. */
  forMeeting(id) {
    const t = this.get(id);
    const checks = (t.checks || []).map(c => `${c.ref} ${c.result}${c.evidence ? ` (${c.evidence})` : ''}`).join('; ');
    return {
      by: t.completedBy,
      question: `Is ${t.id} done as reported? "${t.title}": ${t.outcome}.`,
      context: `${checks ? `Checks: ${checks}.` : 'No binding checks.'}${t.note ? ` Note: ${t.note}` : ''}`,
    };
  }

  /** Its meeting cleared: the result counts. */
  goAhead(id) {
    const t = this.get(id);
    if (t.status !== 'reviewing' && t.status !== 'disputed') return t;
    const done = { ...t, status: t.outcome };
    delete done.outcome;
    this.h.store.put('task', id, done, this.h.now());
    this.h.log(SYSTEM, 'task.reviewed', id, { status: done.status });
    return done;
  }

  /** A finished task its meeting blocked (disputed), cancelled or couldn't carry on (open again). */
  mark(id, status, note) {
    const t = this.get(id);
    if (t.status !== 'reviewing' && t.status !== 'disputed') return t;
    const done = { ...t, status, ...(note ? { note } : {}) };
    if (status === 'open') delete done.outcome;
    this.h.store.put('task', id, done, this.h.now());
    return done;
  }
}
