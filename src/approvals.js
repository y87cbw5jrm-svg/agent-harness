/* The owner's queue. Anything an agent may not do alone waits here; approving it carries it out. */
import { need, clean, OWNER, SYSTEM } from './util.js';

export class Approvals {
  constructor(h) {
    this.h = h;
    this.handlers = {};
  }

  on(type, handler) { this.handlers[type] = handler; }

  request(actor, { type, subject, reasons = [], summary, payload } = {}) {
    need(type in this.handlers, `Unknown approval type "${type}".`);
    const id = `approval-${this.h.store.next('approval')}`;
    const record = {
      id, type, subject, requestedBy: actor, reasons, summary: clean(summary, 500), payload: payload || null,
      status: 'pending', createdAt: this.h.now(),
    };
    this.h.store.insert('approval', id, record, record.createdAt);
    this.h.log(actor, 'approval.requested', id, { type, subject, reasons });
    return record;
  }

  get(id) {
    const a = this.h.store.get('approval', id);
    need(a, `There is no approval "${id}".`, 'not_found');
    return a;
  }

  list({ status } = {}) {
    return this.h.store.all('approval').filter(a => !status || a.status === status);
  }

  /** Closes a request nobody has to answer any more: what it was about has changed. */
  withdraw(id, note) {
    const a = this.get(id);
    need(a.status === 'pending', `${id} was already ${a.status}.`, 'conflict');
    const done = { ...a, status: 'withdrawn', decidedAt: this.h.now(), note: clean(note, 1000) };
    this.h.store.put('approval', id, done, this.h.now());
    this.h.log(SYSTEM, 'approval.withdrawn', id, { type: a.type, subject: a.subject, note: done.note });
    return done;
  }

  /** Yes or no. answer: what the owner decided beside that, for requests that leave more to decide. */
  decide(actor, id, decision, note, answer) {
    this.h.requireOwner(actor, 'Only the owner approves.');
    need(decision === 'approve' || decision === 'reject', 'Decide approve or reject.');
    return this.h.store.tx(() => {
      const a = this.get(id);
      need(a.status === 'pending', `${id} was already ${a.status}.`, 'conflict');
      const handler = this.handlers[a.type];
      const result = decision === 'approve' ? handler.approve(a, clean(note, 1000), answer) : handler.reject(a, clean(note, 1000), answer);
      const done = { ...a, status: decision === 'approve' ? 'approved' : 'rejected', decidedAt: this.h.now(), note: clean(note, 1000) };
      this.h.store.put('approval', id, done, this.h.now());
      this.h.log(OWNER, decision === 'approve' ? 'approval.approved' : 'approval.rejected', id, { type: a.type, subject: a.subject, note: done.note });
      return { approval: done, result };
    });
  }
}
