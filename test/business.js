/* A business for the app's tests: started from an idea, agreed on in the interview, and worked on by
   the stand-in agents. */
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { startBusiness, interviewTurn, agree, run, todo } from '../app/agents.js';
import { fakeClaude } from './fake-claude.js';

export function clock(start = '2027-03-01T09:00:00Z') {
  let t = Date.parse(start);
  const now = () => new Date(t).toISOString();
  now.add = ms => { t += ms; };
  now.set = iso => { t = Date.parse(iso); };
  return now;
}

export async function agreed(ask, now = clock()) {
  const h = new Harness({ store: new MemoryStore(), now });
  startBusiness(h, 'A weekly meal-planning app for busy families.');
  await interviewTurn(h, ask, '');
  return h;
}

/** A business whose owner has agreed on the PvE; faults are the stand-in's. */
export async function working(faults, now) {
  const ask = fakeClaude(faults);
  const h = await agreed(ask, now);
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  agree(h);
  return { h, ask };
}

export const connect = h => {
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['trial', 'paid', 'refunds'] });
  h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund', 'fee'] });
};

/** Runs the agents until they ask to start the test; the owner says yes. settle(h) lets the owner say
    how the numbers come in, once a test waits for that. */
export async function started(h, ask, settle = connect) {
  await run(h, ask);
  assert.ok(todo(h).some(x => x.kind === 'data'));
  settle(h);
  await run(h, ask);
  h.approvals.decide(OWNER, todo(h).find(x => x.kind === 'approval').id, 'approve');
  assert.equal(h.experiments.get('exp-1').status, 'running');
}
