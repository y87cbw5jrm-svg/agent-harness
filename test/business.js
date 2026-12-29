/* A business for the app's tests: started from an idea, agreed on in the interview, and worked on by
   the stand-in agents. */
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { startBusiness, interviewTurn, agree, run, shownToAll, nextStep, todo } from '../app/agents.js';
import { planView, thinView, detailsView, standsNow, sizeText, freedomText, stepView, growthViews, todoView, flowView, story, whereText, thinkingView, testView, meetingView, stepsNow, habit, madeView } from '../app/words.js';
import { fakeClaude } from './fake-claude.js';
import { textsOf } from './document-rules.js';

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

/** A business at a pit stop: its first test has ended, and what the team advises waits for the owner. share:
    how many trials pay, per version. refunds: how many of those want their money back. */
export async function atPitStop(faults = {}, { now = clock(), share = { A: 0.08, B: 0.14 }, refunds = 0.02 } = {}) {
  const { h, ask } = await working({ steps: ['understand', 'test', 'pitstop', 'growth'], ...faults }, now);
  await started(h, ask);
  now.add(20 * 86400000);
  const n = h.experiments.get('exp-1').design.perVariant, at = h.now(), paid = v => Math.round(n * share[v]);
  const row = version => (metric, value, more) => ({ at, metric, value, experiment: 'exp-1', version, ...more });
  h.data.ingest(OWNER, 'payments', ['A', 'B'].flatMap(v => Array.from({ length: paid(v) }, (_, k) => row(v)('payment', 6, { currency: 'EUR', unit: `${v}${k}` }))));
  h.data.ingest(OWNER, 'analytics', ['A', 'B'].flatMap(v => [['trial', n], ['paid', paid(v)], ['refunds', Math.round(paid(v) * refunds)]].map(([metric, value]) => row(v)(metric, value))));
  for (const x of todo(h)) if (x.kind === 'after') shownToAll(h, x.id);
  await run(h, ask);
  return { h, ask, now, stop: h.made.latest('pitstop') };
}

/* What an owner should never have to read: ids, metric code and command lines. */
export const CODE = /\b(?:exp|task|round|analysis|finding|growth|approval|draft|remark|estimate|made|own|step|try)-[0-9a-f]+\b|\b[a-z][a-z0-9-]*:[WRCP]\d\b|[<>]=|\b[a-z]+\/[a-z]+ (?:goes|[<>=])|\bharness [a-z]+ |\bundefined\b|\bnull\b|\bNaN\b|\[object/;
const texts = x => (typeof x === 'string' ? [x] : Array.isArray(x) ? x.flatMap(texts) : x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => (['id', 'ref', 'meeting', 'to', 'at', 'status', 'kind', 'experiment', 'test', 'step', 'when'].includes(k) ? [] : texts(v))) : []);

/** Everything the page says about a business, checked for code. */
export function readable(h, when) {
  const all = {
    plan: [planView(h), thinView(h), ...(h.pve.root() ? [detailsView(h), [...standsNow(h).values()]] : [])], size: sizeText(h), freedom: freedomText(h), step: stepView(h, nextStep(h)), growth: growthViews(h),
    todo: todo(h).map(x => todoView(h, x)), flow: [flowView(h), ...(nextStep(h).kind === 'wait' ? [flowView(h, { asks: true })] : [flowView(h, { step: nextStep(h) })])], story: story(h), where: [whereText(h), whereText(h, { lasting: true })], thinking: thinkingView(h),
    tests: h.store.all('experiment').map(e => testView(h, e.id)), meetings: h.meeting.all().map(r => meetingView(h, r.id)),
    steps: stepsNow(h).map(s => [s.name, s.label, habit(s)]), made: h.store.all('made').map(m => madeView(h, m.id)),
    documents: h.documents.list().map(d => textsOf(h.documents.read(d.id))),
  };
  assert.deepEqual(h.documents.failed, [], `${when}: a document that couldn’t be made`);
  for (const e of all.story) assert.ok(e.at && !Number.isNaN(Date.parse(e.at)), `${when}: “${e.text}” has no time`);
  for (const [part, value] of Object.entries(all)) for (const t of texts(value)) assert.doesNotMatch(t, CODE, `${when}, ${part}: ${t}`);
  return all;
}
