import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { startBusiness, interviewTurn, agree, reopen, appState, run, nextStep, todo, retryLaunch, retryWork, carefulDeclaration, NAMES, MISSES } from '../app/agents.js';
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

const MEETING = ['draft', 'vote', 'estimate', 'talk', 'reestimate'];
const STEPS = ['team', ...MEETING, ...MEETING];

async function working(faults) {
  const ask = fakeClaude(faults);
  const h = await agreed(ask);
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  agree(h);
  return { h, ask };
}

const connect = h => {
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['trial', 'paid', 'refunds'] });
  h.data.addSource(OWNER, { id: 'payments', kind: 'payments', provides: ['payment', 'refund', 'fee'] });
};

/* What an agent read from a marker on: the part of a prompt after the preamble that names it. */
const after = (prompt, marker) => prompt.slice(prompt.indexOf(marker));

test('the team works through meetings on its own until it needs the owner, and goes on after', async () => {
  const ask = fakeClaude({ lensMissing: true });
  const now = clock();
  const h = await agreed(ask, now);
  await interviewTurn(h, ask, 'Busy families, €6 a month.');
  agree(h);

  const statuses = [];
  let r = await run(h, ask, { onStatus: s => statuses.push(s) });
  assert.deepEqual(r.done.map(d => d.kind), STEPS, 'the analysis and the test design are each decided in a meeting of all three');
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'owner' });
  assert.equal(ask.analyses(), 4, 'every agent drafted an analysis, and ana’s draft missing a lens was refused and asked again');
  assert.ok(statuses.some(s => /refused/.test(s)));
  assert.deepEqual(h.agents().map(a => a.id), NAMES.slice(0, 3), 'the budget of 150 EUR a day pays for three agents');

  /* The meeting on the analysis: everyone drafted; ana's and ben's drafts were the same and merged; the
     votes put the guided week on the agenda and drew cas's at random; the team went ahead with the one
     it gave the better chance, and the analysis is the team's. */
  const [onAnalysis, onDesign] = h.meeting.all();
  assert.deepEqual(onAnalysis.work, { kind: 'analysis', subject: '' });
  assert.equal(onAnalysis.drafts.length, 2);
  assert.deepEqual(onAnalysis.drafts.map(d => d.n).sort(), [1, 2], 'two identical drafts merged');
  assert.deepEqual(onAnalysis.items.map(i => i.how), ['votes', 'draw']);
  assert.deepEqual(Object.values(onAnalysis.votes).sort(), [0, 9]);
  const a = h.store.all('analysis')[0];
  assert.equal(a.by, 'team', 'nobody owns the analysis');
  assert.equal(a.conclusion, 'Start with a guided first week.');
  assert.equal(Object.keys(a.lenses).length, 8);
  assert.equal(onAnalysis.state, 'answered', 'its forecast waits for the first test from it');
  assert.deepEqual(onAnalysis.link, { analysis: a.id });
  assert.deepEqual(onAnalysis.decision.work, { kind: 'analysis', id: a.id, note: `${a.id}: Start with a guided first week.` });
  assert.equal(onAnalysis.answer[onAnalysis.items[0].id].round2, 0.33);

  /* What the agents saw carried no names: the drafts at the vote, the estimates at the talk. */
  for (const marker of ['Task: vote.', 'Task: the talk.', 'Task: round 2.']) {
    const prompt = ask.calls.find(c => c.includes(marker));
    assert.doesNotMatch(after(prompt, marker), /\b(ana|ben|cas)\b/, `${marker} shows everything without names`);
  }
  assert.match(after(ask.calls.find(c => c.includes('Task: round 2.')), 'Task: round 2.'), /What was said in the talk[\s\S]*Refunds must stay under 5%/);

  /* The meeting on the test: cas passed, the guided week had the votes, and it became the team's test,
     with the work it needs as the team's tasks. */
  const exp = h.store.all('experiment')[0];
  assert.equal(exp.status, 'draft');
  assert.equal(exp.createdBy, 'team');
  assert.equal(exp.explanation, 'E1');
  assert.equal(exp.analysis, a.id);
  assert.equal(onDesign.state, 'answered', 'the forecast waits for the result');
  assert.deepEqual(onDesign.link, { experiment: exp.id, resolvesWhen: 'winner:B' });
  assert.equal(h.meeting.view(OWNER, onDesign.id).progress.passed, 1);
  const sealed = h.meeting.entries(onDesign.id).sort((x, y) => x.agent.localeCompare(y.agent));
  const top = onDesign.items[0].id;
  assert.deepEqual(sealed.map(e => [e.agent, e.r1.items[top].p, e.r2.items[top]]), [['ana', 0.35, 0.33], ['ben', 0.45, 0.38], ['cas', 0.2, 0.3]]);
  assert.ok(sealed.every(e => e.r2.moved === 'none' || e.r2.moved.startsWith('remark-')));
  assert.deepEqual(h.tasks.list().map(t => [t.title, t.by, t.experiment]), [['Build the guided first week', 'team', exp.id], ['Count trials and payments per version', 'team', exp.id]]);
  const log = appState(h).log;
  assert.ok(log.some(x => x.title === 'The team decided: Which test does the team run next?' && /goes ahead with draft-\w+, at 33%\. It had the most votes/.test(x.summary)));

  const waiting = todo(h);
  const data = waiting.find(x => x.kind === 'data');
  assert.ok(data, 'the launch waits for the owner’s data');
  assert.deepEqual(data.metrics.sort(), ['paid', 'refunds', 'trial']);
  assert.equal(data.payments, true);

  connect(h);
  r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['launch']);
  assert.equal(h.experiments.get(exp.id).launch, undefined);
  const approval = todo(h).find(x => x.kind === 'approval');
  assert.ok(approval, 'at level 0 every launch waits for the owner');
  assert.equal(approval.by, 'team');
  assert.equal(h.approvals.get(approval.id).payload.dailySpend, 0, 'the most careful declaration: the smallest spend');
  h.approvals.decide(OWNER, approval.id, 'approve');
  assert.equal(h.experiments.get(exp.id).status, 'running');
  assert.equal(h.experiments.get(exp.id).launch.by, 'team');
  assert.ok(todo(h).some(x => x.kind === 'running'));
  r = await run(h, ask);
  assert.deepEqual(r.done, [], 'nothing to do until real data comes in');

  /* A finding comes in: the team meets on what explains it first. */
  h.understand.addFinding('system', { kind: 'observation', summary: 'Trials from the cooking blog pay twice as often.' });
  assert.deepEqual(nextStep(h).call, { work: 'analysis', subject: 'finding-1' });
  r = await run(h, ask, { max: 1 });
  assert.deepEqual(r.done.map(d => d.kind), ['draft']);
  assert.equal(h.meeting.all().at(-1).question, 'What explains finding-1, and what should the team test first?');
  assert.equal(nextStep(h).kind, 'vote');
});

test('the team’s declaration is the most careful answer to each question', () => {
  const d = carefulDeclaration([
    { dailySpend: 20, tracking: { cookies: true, consent: true }, audience: { minorsPossible: false }, fees: { shown: true }, cancellation: 'same_way' },
    { dailySpend: '5', tracking: { cookies: false, consent: false }, audience: { minorsPossible: true }, fees: { shown: true }, ai: { customerFacing: true, disclosure: 'You are talking to an AI.' } },
    { dailySpend: -3, tracking: {}, fees: { shown: false }, cancellation: 'harder' },
  ]);
  assert.deepEqual(d, {
    dailySpend: 0,
    tracking: { cookies: true, consent: false, marketingEmail: false, emailOptIn: false },
    audience: { minorsPossible: true },
    ai: { customerFacing: true, disclosure: 'You are talking to an AI.' },
    cancellation: 'harder',
    fees: { shown: false },
  });
});

test('a decision the team can’t settle in two meetings in a row waits for the owner', async () => {
  const { h, ask } = await working({ passAnalysis: 2 });
  let r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['team', 'draft', 'draft']);
  assert.ok(r.done.slice(1).every(d => d.summary === 'Everyone passed, so there was nothing to decide.'));
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'stuck', work: 'analysis', subject: '' });
  assert.deepEqual(h.meeting.all().map(m => m.state), ['void', 'void']);
  const item = todo(h).find(x => x.kind === 'stuck');
  assert.ok(item, 'the owner decides');
  assert.equal(item.tries, MISSES);
  assert.deepEqual(item.reasons, ['Nobody drafted anything, so there was nothing to decide.']);

  retryWork(h, item.id);
  assert.equal(nextStep(h).kind, 'draft', 'one more meeting');
  r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), STEPS.slice(1));
  assert.equal(h.store.all('analysis').length, 1);
  assert.ok(todo(h).some(x => x.kind === 'data'));
});

test('copy the launch checks block is rewritten in a meeting of the team, and forecast again', async () => {
  const { h, ask } = await working({ urgentCopy: true });
  await run(h, ask);
  connect(h);
  const r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['launch', 'draft', 'estimate', 'talk', 'reestimate', 'launch'], 'identical rewrites merge, so there is nothing to vote on');
  assert.equal(r.done[0].title, 'The launch checks blocked exp-1');
  assert.equal(r.done[0].problem, true);
  const exp = h.experiments.get('exp-1');
  assert.equal(exp.status, 'awaiting_approval', 'the honest version waits for the owner’s approval');
  assert.equal(exp.revision, 2);
  assert.doesNotMatch(exp.variants[1].copy, /hurry|ends tonight/i);
  assert.equal(exp.blocked, undefined);
  const [design, rewrite] = h.meeting.all().slice(1);
  assert.equal(design.state, 'void');
  assert.equal(design.replaced, true, 'the forecast on the old copy can’t be scored');
  assert.deepEqual(rewrite.work, { kind: 'revision', subject: 'exp-1' });
  assert.equal(rewrite.items[0].how, 'only');
  assert.deepEqual(rewrite.link, { experiment: 'exp-1', resolvesWhen: 'winner:B' }, 'the forecast is sealed again, on the version that runs');
  assert.match(ask.calls.find(c => c.includes('draft your own rewrite of the test')), /The launch checks blocked it:\n- Version B uses "offer ends"/);
});

test('a version built outside the UI kit is rewritten from the kit in a meeting of the team', async () => {
  const { h, ask } = await working({ uiKit: true, offKit: true });
  assert.match(ask.calls[0], /a UI kit: one constraint, with "ui", names the UI libraries every page customers see is built from/, 'the interview proposes a kit');
  assert.deepEqual(h.pve.uiKits('business').map(k => k.ref), ['business:C2']);
  await run(h, ask);
  const designed = ask.calls.find(c => c.includes('design one A/B test'));
  assert.match(designed, /The UI kit every page is built from, binding: business:C2 shadcn\/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page\./);
  assert.match(designed, /"ui": \{"libraries": \["shadcn\/ui","Sonner"\], "effects": 0\}/, 'the agents are shown how to declare it');
  connect(h);
  const r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), ['launch', 'draft', 'estimate', 'talk', 'reestimate', 'launch']);
  assert.equal(r.done[0].title, 'The launch checks blocked exp-1');
  const rewrite = ask.calls.find(c => c.includes('draft your own rewrite of the test'));
  assert.match(rewrite, /- Version B uses Aceternity UI, which isn’t in the UI kit \(business:C2: shadcn\/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page\)\. Build it from the kit, or draft a change to the PvE that adds it\./);
  assert.match(rewrite, /- Version B uses 2 effects; the UI kit allows 1 a page \(business:C2\)\./);
  assert.match(rewrite, /B Guided week: .* Built from: shadcn\/ui, Aceternity UI, with 2 effects\./);
  const exp = h.experiments.get('exp-1');
  assert.equal(exp.status, 'awaiting_approval', 'built from the kit, it waits for the owner’s approval');
  assert.deepEqual(exp.variants.map(v => v.ui), [{ libraries: ['shadcn/ui', 'Sonner'], effects: 0 }, { libraries: ['shadcn/ui', 'Sonner'], effects: 0 }]);
});

test('the team has one agent for every 50 of the daily budget, and follows the budget the owner agrees on', async () => {
  const { h, ask } = await working({ budget: 250 });
  let r = await run(h, ask, { max: 2 });
  assert.deepEqual(r.done.map(d => d.kind), ['team', 'draft']);
  assert.equal(r.done[0].title, 'Five agents joined: ana, ben, cas, dex and eli');
  assert.match(r.done[0].summary, /^The business budget of 250 EUR a day \(business:C1\) pays for 5 agents, one for every 50 EUR\. None of them owns/);
  const [first] = h.meeting.all();
  assert.equal(first.invited.length, 5, 'all five draft in the first meeting');
  assert.match(ask.calls.find(c => c.startsWith('You are dex')), /^You are dex, one of 5 AI agents \(ana, ben, cas, dex and eli\)/);
  assert.match(ask.calls.find(c => c.includes('write its programme of requirements')), /The team has one agent for every 50 of the daily budget, at least 3 and at most 12\./);

  /* The owner lowers the budget to 150 a day: the two who joined last wait for a seat, and the open
     meeting goes on without them. */
  reopen(h);
  await interviewTurn(h, fakeClaude({ budget: 150 }), 'Ads at most €150 a day.');
  agree(h);
  let last = appState(h).log.at(-1);
  assert.equal(last.title, 'dex and eli wait for a seat');
  assert.match(last.summary, /pays for 3 agents, one for every 50 EUR\. The team has 3 agents now\./);
  assert.deepEqual(h.meeting.waitingOn(h.meeting.get(first.id)), ['ana', 'ben', 'cas']);
  r = await run(h, ask);
  assert.deepEqual(r.waiting, { kind: 'wait', why: 'owner' });
  assert.equal(h.meeting.get(first.id).decision.goes, true, 'the meeting went ahead with the three who have a seat');
  assert.equal(h.meeting.all()[1].invited.length, 3, 'the next meeting has three');
  assert.ok(!ask.calls.some(c => c.startsWith('You are dex') && c.includes('Task: vote.')), 'dex drafted, then lost its seat before the vote');
  assert.ok(ask.calls.some(c => c.startsWith('You are ana') && c.includes('Task: vote.')));

  /* A budget of 300 a day pays for six: dex and eli are back, and fay joins. */
  reopen(h);
  await interviewTurn(h, fakeClaude({ budget: 300 }), 'Ads at most €300 a day.');
  agree(h);
  last = appState(h).log.at(-1);
  assert.equal(last.title, 'dex and eli are back on the team');
  assert.deepEqual(nextStep(h), { kind: 'team' });
  r = await run(h, ask, { max: 1 });
  assert.equal(r.done[0].title, 'fay joined the team');
  assert.match(r.done[0].summary, /pays for 6 agents, one for every 50 EUR\. The team has 6 agents now; meetings already open go on without it\./);
  assert.deepEqual(h.teamSeats().active, NAMES.slice(0, 6));
});

test('a blocked launch waits until the owner lets the team try again', async () => {
  const { h, ask } = await working();
  await run(h, ask);
  connect(h);
  h.stop(OWNER, 'Holiday');
  assert.deepEqual(nextStep(h), { kind: 'wait', why: 'stopped' });
  h.resume(OWNER);
  const exp = h.experiments.get('exp-1');
  h.store.put('experiment', exp.id, { ...exp, blocked: { at: h.now(), reasons: ['Something blocked it.'], rules: [] } }, h.now());
  assert.deepEqual(todo(h).find(x => x.kind === 'blocked'), { kind: 'blocked', id: 'exp-1', text: 'The team couldn\'t launch exp-1 "A guided first week"', reasons: ['Something blocked it.'] });
  assert.deepEqual(nextStep(h), { kind: 'wait', why: 'owner' });
  retryLaunch(h, 'exp-1');
  assert.equal(nextStep(h).kind, 'launch');
  assert.ok(!todo(h).some(x => x.kind === 'blocked'));
});

test('a Stop during a step leaves a workspace that goes on where it stopped', async () => {
  const { h, ask } = await working();
  await run(h, ask, { max: 6 });
  assert.deepEqual(nextStep(h).call, { work: 'experiment', subject: '' }, 'the meeting on the test design comes next');
  const ctl = new AbortController();
  let n = 0;
  const stopping = async (input, opts) => {
    if (++n === 2) { ctl.abort(); throw { code: 'cancelled', message: 'Stopped' }; }
    return ask(input, opts);
  };
  await assert.rejects(run(h, stopping, { signal: ctl.signal }), e => e.code === 'cancelled');
  const round = h.meeting.all().at(-1);
  assert.equal(round.state, 'draft');
  assert.equal(h.meeting.entries(round.id).length, 2, 'the drafts that came in before the Stop were sealed');
  assert.deepEqual(h.meeting.waitingOn(round), ['ben']);
  assert.deepEqual(nextStep(h), { kind: 'draft', round: round.id, about: 'Which test does the team run next?' });
  const r = await run(h, ask);
  assert.deepEqual(r.done.map(d => d.kind), MEETING);
  assert.equal(h.store.all('experiment').length, 1);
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
