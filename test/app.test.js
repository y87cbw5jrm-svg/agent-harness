import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { startBusiness, interviewTurn, agree, reopen, appState, run, nextStep, todo, retryLaunch } from '../app/agents.js';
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

test('the agents follow the steps on their own until they need the owner, and go on after', async () => {
  const ask = fakeClaude({ lensMissing: true });
  const now = clock();
  const h = await agreed(ask, now);
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  agree(h);

  const statuses = [];
  let r = await run(h, ask, { onStatus: s => statuses.push(s) });
  assert.deepEqual(r.done.map(d => d.kind), ['team', 'research', 'design', 'forecast', 'reveal', 'tasks']);
  assert.equal(r.waiting.kind, 'wait');
  assert.equal(ask.analyses(), 2, 'the analysis missing a lens was refused and asked again');
  assert.ok(statuses.some(s => /refused/.test(s)));
  const a = h.store.all('analysis')[0];
  assert.equal(a.by, 'ana');
  assert.equal(Object.keys(a.lenses).length, 8);

  const exp = h.store.all('experiment')[0];
  assert.equal(exp.status, 'draft');
  assert.equal(exp.createdBy, 'ben');
  assert.equal(exp.explanation, 'E1');
  const round = h.store.all('round')[0];
  assert.equal(round.state, 'answered', 'three sealed forecasts, a reveal, and a second round');
  assert.equal(round.link.experiment, exp.id);
  assert.deepEqual(h.store.all('estimate').map(e => [e.agent, e.r1.p, e.r2.p]), [['ana', 0.3, 0.28], ['ben', 0.45, 0.38], ['cas', 0.2, 0.28]]);
  assert.equal(h.tasks.list().length, 2);
  assert.ok(h.tasks.list().every(t => t.by === 'cas' && t.serves.length));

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

  /* A result comes in as a finding: ana analyses it first, then ben designs the next test. */
  h.understand.addFinding('system', { kind: 'observation', summary: 'Trials from the cooking blog pay twice as often.' });
  assert.equal(nextStep(h).kind, 'research');
  r = await run(h, ask, { max: 1 });
  assert.deepEqual(r.done.map(d => d.kind), ['research']);
  assert.equal(h.understand.findings({ open: true }).length, 0);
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
  await run(h, ask, { max: 3 });
  const ctl = new AbortController();
  let n = 0;
  const stopping = async (input, opts) => {
    if (++n === 2) { ctl.abort(); throw { code: 'cancelled', message: 'Stopped' }; }
    return ask(input, opts);
  };
  await assert.rejects(run(h, stopping, { signal: ctl.signal }), e => e.code === 'cancelled');
  assert.equal(h.store.all('estimate').length, 1, 'one forecast was sealed before the stop');
  assert.equal(nextStep(h).kind, 'forecast');
  const r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['forecast', 'reveal', 'tasks']);
  assert.equal(h.store.all('estimate').length, 3);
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
