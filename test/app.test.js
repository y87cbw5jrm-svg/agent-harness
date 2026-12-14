import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { startBusiness, interviewTurn, agree, reopen, appState, run, nextStep, todo, retryLaunch, retryWork, REDOS } from '../app/agents.js';
import { Saver, SaveConflict, parts, fromParts, pieces } from '../app/persist.js';
import { fakeClaude } from './fake-claude.js';

function clock(start = '2027-03-01T09:00:00Z') {
  let t = Date.parse(start);
  const now = () => new Date(t).toISOString();
  now.add = ms => { t += ms; };
  return now;
}

async function agreed(ask, now = clock()) {
  const h = new Harness({ store: new MemoryStore(), now });
  startBusiness(h, 'A weekly meal-planning app for busy families.');
  await interviewTurn(h, ask, '');
  return h;
}

test('the interview asks, drafts the PvE as it goes, and the owner agrees on it', async () => {
  const ask = fakeClaude();
  const h = await agreed(ask);
  let app = appState(h);
  assert.equal(app.turns.length, 2);
  assert.equal(app.turns[1].text, 'Who is it for, and how do people pay?');
  assert.ok(app.problems.length, 'a first draft isn’t complete yet');
  assert.equal(app.ready, false);
  assert.throws(() => agree(h), /requirement|preference|metric|deliver/i);
  assert.match(ask.calls[0], /The business|PvE so far: nothing yet/);

  app = await interviewTurn(h, ask, 'Busy families. A 14-day trial, then €6 a month. Ads at most €150 a day.');
  assert.deepEqual(app.problems, []);
  assert.equal(app.ready, true);
  assert.match(ask.calls[1], /"title":"Weekly meal planner"/, 'Claude sees the draft so far');
  const turns = ask.inputs[1];
  assert.deepEqual(turns.map(x => x.role), ['user', 'assistant', 'user'], 'turns alternate and end with the owner’s');
  assert.match(turns[0].content, /programme of requirements[\s\S]*A weekly meal-planning app/, 'the instructions and the first message are one turn');
  const pve = agree(h);
  assert.equal(pve.id, 'business');
  assert.equal(pve.version, 1);
  assert.equal(h.pve.root().preferences[0].metric.goal, 'increase');
  assert.equal(h.workspace().name, 'Weekly meal planner');
  await assert.rejects(interviewTurn(h, ask, 'More?'), /agreed/);

  reopen(h);
  assert.equal(appState(h).agreedAt, null);
  await interviewTurn(h, ask, 'Keep it, and agree.');
  assert.equal(agree(h).version, 2, 'agreeing again makes a new version');
});

const STEPS = ['team', 'research', 'seal', 'reseal', 'answer', 'design', 'seal', 'reseal', 'answer', 'tasks'];

async function working(faults) {
  const ask = fakeClaude(faults);
  const h = await agreed(ask);
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  agree(h);
  return { h, ask };
}

test('the agents follow the steps on their own until they need the owner, and go on after', async () => {
  const ask = fakeClaude({ lensMissing: true });
  const now = clock();
  const h = await agreed(ask, now);
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  agree(h);

  const statuses = [];
  let r = await run(h, ask, { onStatus: s => statuses.push(s) });
  assert.deepEqual(r.done.map(d => d.kind), STEPS, 'the analysis and the test design each go through a meeting');
  assert.equal(r.waiting.kind, 'wait');
  assert.equal(ask.analyses(), 2, 'the analysis missing a lens was refused and asked again');
  assert.ok(statuses.some(s => /refused/.test(s)));
  const a = h.store.all('analysis')[0];
  assert.equal(a.by, 'ana');
  assert.equal(Object.keys(a.lenses).length, 8);

  /* The meeting on the analysis: everyone sealed an opinion and findings, then again after the reveal;
     ana answered the findings of the others, and only then did ben design a test from it. */
  const [onAnalysis, onDesign] = h.store.all('round');
  assert.deepEqual(onAnalysis.work, { kind: 'analysis', id: a.id, by: 'ana' });
  assert.equal(onAnalysis.state, 'closed');
  assert.equal(onAnalysis.review.status, 'cleared');
  assert.deepEqual(onAnalysis.review.tally, { support: 2, change: 0, object: 0 }, 'cas changed to support after the reveal');
  assert.equal(onAnalysis.review.toAnswer.length, 2, 'ben’s finding and cas’s');
  assert.deepEqual(Object.values(onAnalysis.review.answers).map(x => x.action).sort(), ['changed', 'kept']);
  const sealedOn = round => h.store.all('estimate').filter(e => e.round === round.id).sort((x, y) => x.agent.localeCompare(y.agent));
  assert.deepEqual(sealedOn(onAnalysis).map(e => [e.agent, e.r1.stance, e.r1.findings.length, e.r2.stance, e.r2.agree.length]),
    [['ana', 'support', 0, 'support', 1], ['ben', 'support', 1, 'support', 1], ['cas', 'change', 1, 'support', 1]]);
  const designPrompt = ask.calls.find(c => c.includes('design one A/B test'));
  assert.match(designPrompt, /What the team found in the meeting on wp-1, and ana’s answers|What the team found in the meeting on wp-1, and ana's answers/);
  assert.match(designPrompt, /ana: kept, Refunds are a guardrail/);
  const roundTwo = ask.calls.find(c => c.includes('Task: round 2 of the meeting on the analysis'));
  assert.doesNotMatch(roundTwo.slice(roundTwo.indexOf('All of round 1')), /\b(ana|ben|cas)\b/, 'round 2 shows everything without names');

  const exp = h.store.all('experiment')[0];
  assert.equal(exp.status, 'draft');
  assert.equal(exp.createdBy, 'ben');
  assert.equal(exp.explanation, 'E1');
  assert.equal(exp.revision, 2, 'ben changed the design for cas’s finding while answering it');
  assert.match(exp.variants[1].copy, /€6 a month/);
  assert.equal(onDesign.state, 'answered', 'the forecast waits for the result');
  assert.equal(onDesign.link.experiment, exp.id);
  assert.equal(onDesign.review.status, 'cleared');
  assert.equal(onDesign.review.revision, 2, 'the meeting cleared the version that will run');
  assert.deepEqual(sealedOn(onDesign).map(e => [e.agent, e.r1.p, e.r2.p]), [['ana', 0.3, 0.28], ['ben', 0.45, 0.38], ['cas', 0.2, 0.28]]);
  assert.equal(h.tasks.list().length, 2);
  assert.ok(h.tasks.list().every(t => t.by === 'cas' && t.serves.length));
  const log = appState(h).log;
  assert.ok(log.some(x => x.title === 'Round 1 on the test design exp-1: opinions and findings sealed'));
  assert.ok(log.some(x => /^The others: 2 for\. ben answers 1 finding before exp-1 counts\. The forecast that B wins: 30% before the reveal, 28% after\.$/.test(x.summary)));

  const waiting = todo(h);
  const data = waiting.find(x => x.kind === 'data');
  assert.ok(data, 'the launch waits for the owner’s data');
  assert.deepEqual(data.metrics.sort(), ['paid', 'refunds', 'trial']);
  assert.equal(data.payments, true);

  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['trial', 'paid', 'refunds'] });
  h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund', 'fee'] });
  r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['launch']);
  const approval = todo(h).find(x => x.kind === 'approval');
  assert.ok(approval, 'at level 0 every launch waits for the owner');
  h.approvals.decide(OWNER, approval.id, 'approve');
  assert.equal(h.experiments.get(exp.id).status, 'running');
  assert.ok(todo(h).some(x => x.kind === 'running'));
  r = await run(h, ask);
  assert.deepEqual(r.done, [], 'nothing to do until real data comes in');

  /* A result comes in as a finding: ana analyses it first, and the team meets on that analysis. */
  h.understand.addFinding('system', { kind: 'observation', summary: 'Trials from the cooking blog pay twice as often.' });
  assert.equal(nextStep(h).kind, 'research');
  r = await run(h, ask, { max: 2 });
  assert.deepEqual(r.done.map(d => d.kind), ['research', 'seal']);
  assert.equal(h.understand.findings({ open: true }).length, 0);
});

test('work most of the others object to is redone, twice at most; then the owner decides', async () => {
  const { h, ask } = await working({ blockAnalysis: true, blockDesign: Infinity });
  let r = await run(h, ask, { max: 30 });
  assert.deepEqual(r.done.map(d => d.kind), [
    'team', 'research', 'seal', 'reseal',
    'research', 'seal', 'reseal', 'answer',
    'design', 'seal', 'reseal', 'revise', 'seal', 'reseal', 'revise', 'seal', 'reseal',
  ], 'ana redid the blocked analysis; ben revised the blocked design twice');
  const [first, second] = h.store.all('analysis');
  assert.equal(second.revises, first.id);
  assert.match(ask.calls.find(c => c.includes('was blocked in its meeting')), /Nothing here is measured/, 'the redo hears what the others said');
  const rounds = h.store.all('round');
  assert.equal(rounds[0].state, 'void', 'the blocked analysis’s meeting gave way to the new one');
  assert.equal(rounds[0].replaced, true);
  assert.equal(h.store.all('experiment')[0].status, 'draft', 'a blocked design isn’t withdrawn: it waits');
  assert.match(ask.calls.find(c => c.includes('Task: revise your test design')), /Show the price in the guided version too/);

  const blocked = rounds[rounds.length - 1];
  assert.equal(blocked.review.status, 'blocked');
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'blocked', round: blocked.id });
  const item = todo(h).find(x => x.kind === 'meeting');
  assert.ok(item, 'the owner decides');
  assert.equal(item.id, blocked.id);
  assert.equal(item.tries, REDOS + 1);
  assert.deepEqual(item.reasons, ['The copy pushes people to start before they know the price.', 'Show the price in the guided version too.']);
  assert.ok(!todo(h).some(x => x.kind === 'data'), 'no data is asked for a design the team blocked');

  retryWork(h, blocked.id);
  assert.equal(nextStep(h).kind, 'revise', 'one more try');
  r = await run(h, ask, { max: 3 });
  assert.deepEqual(r.done.map(d => d.kind), ['revise', 'seal', 'reseal']);
  assert.equal(r.waiting.why, 'blocked');

  const last = h.store.all('round').at(-1);
  h.meeting.overrule(OWNER, last.id, 'I accept the risk: the price is on the next screen.');
  r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['tasks'], 'the owner overruled them, so the design goes on');
  assert.ok(todo(h).some(x => x.kind === 'data'));
});

test('copy the launch checks block is rewritten by ben, and the new version meets first', async () => {
  const { h, ask } = await working({ urgentCopy: true });
  await run(h, ask);
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['trial', 'paid', 'refunds'] });
  h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund', 'fee'] });
  const r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['launch', 'seal', 'reseal', 'answer', 'launch']);
  assert.match(r.done[0].title, /ben rewrote the copy of exp-1/);
  assert.equal(r.done[0].problem, true);
  const exp = h.experiments.get('exp-1');
  assert.equal(exp.status, 'awaiting_approval', 'the honest version waits for the owner’s approval');
  assert.doesNotMatch(exp.variants[1].copy, /hurry|ends tonight/i);
  const [old, now] = h.store.all('round').filter(x => x.work && x.work.id === 'exp-1');
  assert.equal(old.state, 'void');
  assert.equal(old.replaced, true, 'the meeting on the old copy gave way to one on the new copy');
  assert.equal(now.review.status, 'cleared');
  assert.equal(now.review.revision, 2);
  assert.equal(now.link.experiment, 'exp-1', 'the forecast is sealed again, on the version that runs');
});

test('a blocked launch waits until the owner lets ben try again', async () => {
  const ask = fakeClaude();
  const h = await agreed(ask);
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  agree(h);
  await run(h, ask);
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['trial', 'paid', 'refunds'] });
  h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund', 'fee'] });
  h.stop(OWNER, 'Holiday');
  assert.deepEqual(nextStep(h), { kind: 'wait', why: 'stopped' });
  h.resume(OWNER);
  const app = appState(h);
  app.launch['exp-1'] = { blocked: ['Something blocked it.'] };
  h.store.put('app', 'state', app, h.now());
  assert.ok(todo(h).some(x => x.kind === 'blocked' && x.id === 'exp-1'));
  assert.equal(nextStep(h).kind, 'wait');
  retryLaunch(h, 'exp-1');
  assert.equal(nextStep(h).kind, 'launch');
});

test('a Stop during a step leaves a workspace that goes on where it stopped', async () => {
  const ask = fakeClaude();
  const h = await agreed(ask);
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  agree(h);
  await run(h, ask, { max: 6 });
  assert.equal(nextStep(h).kind, 'seal', 'the meeting on the test design comes next');
  const ctl = new AbortController();
  let n = 0;
  const stopping = async (input, opts) => {
    if (++n === 2) { ctl.abort(); throw { code: 'cancelled', message: 'Stopped' }; }
    return ask(input, opts);
  };
  await assert.rejects(run(h, stopping, { signal: ctl.signal }), e => e.code === 'cancelled');
  const round = h.store.all('round').at(-1);
  assert.equal(h.store.all('estimate').filter(e => e.round === round.id).length, 2, 'the answers that came in before the Stop were sealed');
  assert.deepEqual(h.meeting.waitingOn(round), ['ben']);
  assert.equal(nextStep(h).kind, 'seal');
  const r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['seal', 'reseal', 'answer', 'tasks']);
  assert.equal(h.store.all('estimate').filter(e => e.round === round.id).length, 3);
});

/* A database like the artifact's, in memory: documents at even paths, collections at odd ones. */
function fakeDb() {
  const docs = new Map();
  const writes = [];
  const snap = (path, data) => ({ id: path.split('/').pop(), exists: data !== undefined, data: () => (data === undefined ? undefined : JSON.parse(data)), metadata: { fromCache: false, hasPendingWrites: false } });
  const doc = path => ({
    path,
    get: async () => snap(path, docs.get(path)),
    set: async data => { const s = JSON.stringify(data); if (new TextEncoder().encode(s).length > 262144) throw { code: 'invalid_argument', message: 'Too big' }; writes.push(path); docs.set(path, s); },
    delete: async () => { docs.delete(path); },
    collection: name => collection(`${path}/${name}`),
  });
  const collection = path => ({
    path,
    doc: id => doc(`${path}/${id}`),
    get: async () => { const list = [...docs.keys()].filter(k => k.startsWith(path + '/') && k.split('/').length === path.split('/').length + 1).sort().map(k => snap(k, docs.get(k))); return { docs: list, size: list.length, empty: !list.length }; },
  });
  return { db: { doc, collection }, docs, writes };
}

test('a business saves in chunks named by content, writes only what changed, and loads back whole', async () => {
  const ask = fakeClaude();
  const h = await agreed(ask);
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  agree(h);
  await run(h, ask);
  const { db, docs, writes } = fakeDb();
  const saver = new Saver(db, 'u1');
  const first = await saver.save('b-1', h.store, { name: 'Weekly meal planner', stage: 'Real data' });
  assert.ok(first.written > 3);
  assert.deepEqual((await saver.list()).map(b => [b.id, b.name, b.stage]), [['b-1', 'Weekly meal planner', 'Real data']]);
  writes.length = 0;
  h.log(OWNER, 'note', '', {});
  const second = await saver.save('b-1', h.store, { name: 'Weekly meal planner', stage: 'Real data' });
  assert.equal(second.written, 1, 'one new event touches one chunk');
  assert.equal(writes.length, 2, 'that chunk and the manifest');

  const loaded = await new Saver(db, 'u1').load('b-1');
  assert.deepEqual(loaded.dump(), h.store.dump());
  const again = new Harness({ store: loaded, now: () => h.now() });
  assert.equal(again.pve.root().title, 'Weekly meal planner');
  assert.equal(appState(again).log.length, appState(h).log.length);

  const elsewhere = new Saver(db, 'u1');
  await elsewhere.load('b-1');
  await elsewhere.save('b-1', h.store, { name: 'x', stage: 'y' });
  await assert.rejects(saver.save('b-1', h.store, {}), SaveConflict, 'a save from another tab is never overwritten');

  const chunks = [...docs.keys()].filter(k => k.includes('/chunks/'));
  assert.ok(chunks.length > 0);
  await elsewhere.remove('b-1');
  assert.equal([...docs.keys()].length, 0, 'deleting a business removes every chunk');
});

test('big parts are split under the document cap, and logs group their rows', () => {
  const big = 'é'.repeat(300000);
  const ps = pieces(big);
  assert.ok(ps.length >= 3);
  assert.equal(ps.join(''), big);
  for (const p of ps) assert.ok(new TextEncoder().encode(JSON.stringify({ t: p })).length <= 200000);
  const store = new MemoryStore();
  for (let i = 0; i < 1200; i++) store.log('2027-01-01', 'owner', 'x', '', { i });
  const named = parts(store.dump());
  assert.deepEqual(named.map(([n]) => n).filter(n => n.startsWith('e.')), ['e.0', 'e.1', 'e.2']);
  assert.deepEqual(MemoryStore.load(fromParts(new Map(named))).dump(), store.dump());
});
