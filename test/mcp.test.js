import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer, INSTRUCTIONS } from '../src/mcp.js';
import { OWNER } from '../src/harness.js';
import { workspace, analysis, version, sheet, belief, meet, EXAMPLE_MD, ROOT } from './helpers.js';

async function connect(h, agent) {
  const server = createServer(h, agent);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(clientSide);
  return client;
}

const call = async (client, name, args = {}) => {
  const r = await client.callTool({ name, arguments: args });
  const text = r.content[0].text;
  let value;
  try { value = JSON.parse(text); } catch { value = text; }
  return { error: !!r.isError, value, text };
};

test('every agent gets the same tools, acting as itself', async () => {
  const { h } = workspace();
  const ana = await connect(h, 'ana');
  try {
    const { tools } = await ana.listTools();
    assert.equal(tools.length, 42);
    for (const name of ['status', 'documents', 'workflow', 'leverage_map', 'business_model', 'take_apart', 'beachhead', 'make_draft', 'made_get', 'pve_get', 'pve_trace', 'pve_check', 'pve_propose', 'ui_kit', 'launch_check', 'meeting_get', 'meeting_draft', 'meeting_danger', 'meeting_vote', 'meeting_estimate', 'meeting_talk', 'meeting_reestimate', 'meeting_open', 'track_record', 'understand_save', 'experiment_design', 'experiment_revise', 'experiment_launch', 'spend_request', 'task_complete', 'money', 'sources', 'growth']) {
      assert.ok(tools.some(t => t.name === name), name);
    }
    assert.ok(!tools.some(t => /approve|stop|resolve|close|cancel|cap/.test(t.name)), 'the owner’s decisions are not tools');
    assert.ok(!tools.some(t => /plug|step|workflow_/.test(t.name)), 'only the owner changes the steps');
    assert.ok(!tools.some(t => t.name === 'experiment_record' || /import|ingest|source_add/.test(t.name)), 'agents can’t write the data they are judged on');
    assert.ok(!tools.some(t => /seal|reseal|answer|withdraw|overrule/.test(t.name)), 'no author answers or withdraws work: the team decides');
    const instructions = ana.getInstructions();
    /* Claude Code cuts both off after 4,096 characters, so what comes later is never read. */
    assert.ok(instructions.length <= 4096, `the instructions are ${instructions.length} characters`);
    for (const t of tools) assert.ok(t.description.length <= 4096, t.name);
    for (const [name] of instructions.matchAll(/\b[a-z]+_[a-z]+\b/g)) assert.ok(tools.some(t => t.name === name) || name === 'not_run', `${name} is no tool`);
    assert.match(instructions, /The owner plugs the team's work together from steps, like building blocks/);
    assert.match(instructions, /programme of requirements/);
    assert.match(instructions, /It starts from the problem and the customers' wishes:\s+a wish stays a guess until a customer said it or numbers show it\./);
    assert.match(instructions, /A pit stop: read pve_check, hold everything against the PvE, and draft your advice/);
    assert.match(instructions, /Only real-world data counts as progress, and profit is the gold standard/);
    assert.match(instructions, /Research it first: no money moves\s+until the team has picked an analysis that answers its finding/);
    assert.match(instructions, /Nobody here owns a piece of work: the team does, and every agent is responsible for all of it\./);
    assert.match(instructions, /Draft: every agent seals its own draft of the work, or passes/);
    assert.match(instructions, /Before you design anything customers see, read ui_kit and build from the kit in the PvE/);

    // Before anyone designs a page: the kit, or how to draft one.
    const none = (await call(ana, 'ui_kit')).value;
    assert.deepEqual(none.kits, []);
    assert.equal(none.catalog.length, 4);
    const kitted = await call(ana, 'pve_propose', { pve: 'business', change: { op: 'add', section: 'constraints', item: { text: 'Pages are built from one UI kit.', ui: 'shadcn/ui, Sonner; effects: Magic UI' } }, reason: 'One look for the business.' });
    assert.equal(kitted.error, false);
    assert.equal(kitted.value.state, 'draft', 'a kit is a change to the PvE: the team decides it in a meeting');
    h.pve.importMarkdown(OWNER, h.pve.markdown('business').replace('## Preferences among acceptable results', '- [C3] Pages are built from one UI kit.\n  UI kit — shadcn/ui, Sonner; effects: Magic UI, at most 1 a page\n\n## Preferences among acceptable results'), { id: 'business' });
    assert.deepEqual((await call(ana, 'ui_kit')).value.kits.map(k => k.kit), ['shadcn/ui, Sonner; effects: Magic UI, at most 1 a page']);
    const page = await call(ana, 'launch_check', { versions: [{ name: 'Control', ui: { libraries: ['shadcn/ui'] } }, { name: 'Shiny', ui: { libraries: ['shadcn/ui', 'Aceternity UI'], effects: 2 } }] });
    assert.deepEqual(page.value.blocks.map(b => `${b.variant} ${b.code}`), ['B ui_off_kit', 'B ui_effects']);
    assert.deepEqual((await call(ana, 'growth')).value, { growth: [], channels: [] });
    assert.ok(!tools.some(t => /channel/.test(t.name)), 'only the owner says which channels are organic');
    const money = await call(ana, 'money', { days: 14 });
    assert.equal(money.value.days, 14);
    assert.equal(money.value.measured, true, 'a payments source is connected');
    assert.deepEqual((await call(ana, 'sources')).value.map(s => s.id), ['analytics', 'payments']);

    const status = await call(ana, 'status');
    assert.equal(status.error, false);
    assert.equal(status.value.you.agent, 'ana');
    assert.equal(status.value.team.level, 0, 'the team earns the level, not the agent');
    const records = (await call(ana, 'track_record')).value;
    assert.equal(records.team.level, 0);
    assert.equal(records.you.agent, 'ana');

    const md = await call(ana, 'pve_get', { id: 'business' });
    assert.match(md.text, /## Requirements and acceptance checks/);

    const finding = await call(ana, 'finding_add', { summary: 'Most trial users never make a plan.', refs: ['business:P1'] });
    assert.equal(finding.value.by, 'ana', 'calls are made as the agent the server belongs to');
  } finally {
    await ana.close();
  }
});

test('mistakes and blocks come back as errors the agent can read', async () => {
  const { h } = workspace();
  const [ana, ben, cas] = await Promise.all(['ana', 'ben', 'cas'].map(a => connect(h, a)));
  try {
    const missing = await call(ana, 'meeting_get', { round: 'round-9' });
    assert.equal(missing.error, true);
    assert.match(missing.text, /^not_found: There is no meeting "round-9"/);
    const drafted = await call(ana, 'experiment_design', {
      pve: 'business', title: 'Scarcity', hypothesis: 'Scarcity sells.', objective: 'P1', baseline: 4, mde: 1.5, dailyTraffic: 300,
      versions: [{ name: 'Current', copy: 'Start your trial.' }, { name: 'Scarce', copy: 'Only 3 spots left!' }],
    });
    assert.equal(drafted.error, false);
    const round = drafted.value.id;
    assert.equal(drafted.value.stage, 'Draft');
    assert.deepEqual(drafted.value.waitingOn, ['ben', 'cas']);
    assert.match((await call(ben, 'meeting_vote', { round, votes: ['x'] })).text, /^conflict: Voting starts once everyone has sealed a draft or passed\./);
    const empty = await call(cas, 'meeting_draft', { round });
    assert.equal(empty.error, true);
    assert.deepEqual(empty.value, { blocked: 'Give your draft, or pass: true.' });
    await call(ben, 'meeting_draft', { round, pass: true });
    const one = (await call(cas, 'meeting_draft', { round, pass: true })).value;
    assert.equal(one.stage, 'Estimate', 'one draft needs no vote');
    const item = one.agenda[0].id;
    const bad = await call(ana, 'meeting_estimate', { round, probability: 150, reason: 'x' });
    assert.equal(bad.error, true, 'schema validation');
    const noReason = await call(ana, 'meeting_estimate', { round, estimates: [{ item, probability: 40 }] });
    assert.equal(noReason.error, true);
    assert.match(noReason.text, /reason/, 'every estimate carries its reason');
    for (const c of [ana, ben, cas]) await call(c, 'meeting_estimate', { round, probability: 40, reason: 'Scarcity copy rarely lasts.', evidence: { kind: 'exp' } });
    const tooMany = await call(ana, 'meeting_talk', { round, remarks: [1, 2, 3, 4].map(n => ({ text: `Remark ${n}` })) });
    assert.equal(tooMany.error, true, 'at most 3 remarks');
    const talked = (await call(ana, 'meeting_talk', { round, remarks: [{ text: 'Nothing is limited, so "Only 3 spots left" is false urgency.', about: item, ref: 'business:R2' }] })).value;
    const mine = talked.remarks.find(r => r.yours).id;
    assert.match((await call(ana, 'meeting_talk', { round, remarks: [] })).text, /^conflict: You already had your say in this talk\./);
    for (const c of [ben, cas]) await call(c, 'meeting_talk', { round, remarks: [] });
    assert.match((await call(ana, 'meeting_reestimate', { round, probability: 30, moved: mine })).text, /^invalid: "moved" is the id of another agent’s round 1 estimate or of a remark that isn’t yours/);
    for (const c of [ana, ben, cas]) await call(c, 'meeting_reestimate', { round, probability: 30, moved: c === ana ? 'none' : mine });
    const decided = (await call(ana, 'meeting_get', { round })).value;
    assert.equal(decided.decision.goes, true, 'a test needs no minimum chance: its result scores the forecast');
    const exp = decided.decision.work.id;
    const launch = await call(ana, 'experiment_launch', { experiment: exp });
    assert.equal(launch.error, true);
    assert.ok(launch.value.blocked.some(b => /no real deadline or stock/.test(b)), 'the launch checks catch the false urgency');
    const rewrite = await call(ben, 'experiment_revise', { experiment: exp, versions: [{ name: 'Current', copy: 'Start your trial.' }, { name: 'Guided', copy: 'Plan your first week in five minutes.' }] });
    assert.equal(rewrite.error, false);
    assert.equal(rewrite.value.work.kind, 'revision', 'the rewrite is the team’s too: ben’s draft is sealed in a meeting on it');
  } finally {
    await Promise.all([ana, ben, cas].map(c => c.close()));
  }
});

test('work goes to a meeting: drafts without names, a vote, a reveal, talk, and the team’s pick', async () => {
  const { h } = workspace();
  const [ana, ben, cas] = await Promise.all(['ana', 'ben', 'cas'].map(a => connect(h, a)));
  try {
    const saved = (await call(ana, 'understand_save', analysis())).value;
    const round = saved.id;
    assert.equal(round, 'round-1');
    assert.equal(saved.yours.draft.text, 'Why do so few trial users pay? → Test the guided first week first.');
    assert.equal(saved.drafts, undefined, 'nobody sees any draft before everyone has drafted or passed');
    const early = await call(ben, 'experiment_design', {
      pve: 'business', title: 'Guided first week', hypothesis: 'Guidance gets people to pay.', objective: 'P1', baseline: 4, mde: 1.5,
      dailyTraffic: 300, analysis: 'wp-1', versions: [{ name: 'Current' }, { name: 'Guided week' }],
    });
    assert.equal(early.error, true, 'no test from an analysis the team hasn’t picked');
    await call(ben, 'understand_save', analysis({ conclusion: 'Test the price first.' }));
    const waiting = (await call(cas, 'status')).value;
    assert.ok(waiting.waitingForYou.some(m => m.id === round && m.waitingForYou === 'Draft'), 'cas is asked to draft or pass');
    const opened = (await call(cas, 'meeting_draft', { round, pass: true })).value;
    assert.equal(opened.stage, 'Pick');
    assert.equal(opened.drafts.length, 2);
    assert.ok(opened.drafts.every(d => !('by' in d) && !('agent' in d) && !d.yours), 'drafts carry no names, and cas drafted none');
    const anas = opened.drafts.find(d => d.text.endsWith('Test the guided first week first.')).id;
    const bens = opened.drafts.find(d => d.text.endsWith('Test the price first.')).id;
    assert.equal((await call(ana, 'meeting_get', { round })).value.drafts.find(d => d.yours).id, anas, 'each sees which draft is its own');

    await call(ana, 'meeting_vote', { round, votes: { [anas]: 3 } });
    const voted = (await call(ben, 'meeting_vote', { round, votes: { [bens]: 3 } })).value;
    assert.ok(voted.drafts.every(d => d.votes === undefined), 'counts stay hidden until everyone has voted');
    const picked = (await call(cas, 'meeting_vote', { round, votes: [anas, anas, bens] })).value;
    assert.equal(picked.stage, 'Estimate');
    assert.deepEqual(picked.agenda.map(i => [i.id, i.how]), [[anas, 'votes'], [bens, 'draw']], 'the most votes, and one drawn at random from the rest');

    const est = (a, b, reason) => ({ round, estimates: [{ item: anas, probability: a, reason, evidence: { kind: 'data', source: 'Trial cohorts' } }, { item: bens, probability: b, reason }] });
    await call(ana, 'meeting_estimate', est(60, 30, 'Plan makers pay three times as often.'));
    const sealed = (await call(ben, 'meeting_estimate', est(45, 55, 'Reviews keep naming the price.'))).value;
    assert.equal(sealed.round1, undefined, 'nothing opens before everyone has sealed');
    assert.equal(sealed.yours.round1.estimates.length, 2);
    const revealed = (await call(cas, 'meeting_estimate', est(50, 40, 'Hard to say.'))).value;
    assert.equal(revealed.stage, 'Talk');
    assert.equal(revealed.round1.length, 2, 'one reveal for each draft on the agenda');
    assert.ok(revealed.round1.every(r => r.estimates.length === 3 && r.estimates.every(e => !('agent' in e))), 'no names in the reveal');
    assert.deepEqual(revealed.round1[0].spread, { low: 45, median: 50, high: 60 });

    const talk = (await call(ana, 'meeting_talk', { round, remarks: [{ text: 'The price reviews trace back to two loud ones.', about: bens, ref: 'business:P1', evidence: { kind: 'data', source: 'Review analysis' } }] })).value;
    assert.equal(talk.remarks.length, 1);
    await call(ben, 'meeting_talk', { round, remarks: [] });
    await call(cas, 'meeting_talk', { round, remarks: [] });
    const remark = talk.remarks[0].id;
    await call(ana, 'meeting_reestimate', { round, estimates: [{ item: anas, probability: 60 }, { item: bens, probability: 25 }], moved: 'none' });
    await call(ben, 'meeting_reestimate', { round, estimates: [{ item: anas, probability: 55 }, { item: bens, probability: 40 }], moved: remark });
    const done = (await call(cas, 'meeting_reestimate', { round, estimates: [{ item: anas, probability: 55 }, { item: bens, probability: 35 }], moved: remark })).value;
    assert.equal(done.stage, 'Waiting for the answer', 'the analysis is forecast until its first test answers');
    assert.equal(done.decision.item, anas);
    assert.match(done.decision.why, /^It had the most votes, and the team gives it 55% against 35% for the draft drawn at random\.$/);
    assert.deepEqual(done.movedMost, [{ id: remark, n: 2 }]);
    assert.equal(h.understand.get(done.decision.work.id).by, 'team', 'the pick belongs to the team');

    const designed = await call(ben, 'experiment_design', {
      pve: 'business', title: 'Guided first week', hypothesis: 'Guidance gets people to pay.', objective: 'P1', baseline: 4, mde: 1.5,
      dailyTraffic: 300, analysis: done.decision.work.id, versions: [{ name: 'Current' }, { name: 'Guided week' }],
    });
    assert.equal(designed.error, false, 'once the team has picked an analysis, tests are drafted from it');
    assert.equal(designed.value.work.kind, 'experiment');
  } finally {
    await Promise.all([ana, ben, cas].map(c => c.close()));
  }
});

test('the owner’s workflow over MCP: agents see the step that is next, draft it, and build on what is in use', async () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'new-business');
  h.workflow.set(OWNER, 'customers', { note: 'Only families with children.' });
  const [ana, ben, cas] = await Promise.all(['ana', 'ben', 'cas'].map(a => connect(h, a)));
  try {
    const first = (await call(ana, 'status')).value;
    assert.match(first.next, /^No meeting waits for you\. Then the next step of the workflow\. “Your customers”: draft your version \(make_draft, step "customers"\)\./);
    assert.deepEqual(first.workflow.steps.map(s => `${s.step} ${s.state}`), ['customers now', 'offer later', 'pages later', 'test later', 'growth beside']);
    const steps = (await call(ana, 'workflow')).value;
    assert.equal(steps.name, 'New business');
    assert.deepEqual([steps.steps[0].ownerSays, steps.steps[0].parts.length, steps.steps[1].waitsForOwner, steps.steps[1].customersReadIt], ['Only families with children.', 6, true, true]);
    assert.deepEqual((await call(ana, 'made_get')).value, [], 'nothing made yet');

    /* What comes later waits, and work of a step that isn't plugged in isn't done. */
    assert.match((await call(ana, 'make_draft', { step: 'offer', ...version(h, 'offer') })).text, /^conflict: First comes “Your customers”\.$/);
    assert.match((await call(ana, 'understand_save', analysis())).text, /^conflict: “Understand the problem” isn’t in the owner’s workflow now\. The steps: “Your customers”/);
    assert.match((await call(ana, 'make_draft', { step: 'customers', ...version(h, 'customers', { parts: [{ name: 'Who they are', text: 'Busy families.' }] }) })).text, /^invalid: “Your customers” needs every part\. Missing: What they want to get done, /);

    /* ana and ben each draft a version, cas passes; the team picks one, and works from it at once. */
    const round = (await call(ana, 'make_draft', { step: 'customers', ...version(h, 'customers', { title: 'Two busy parents' }) })).value.id;
    assert.match((await call(ben, 'status')).value.next, new RegExp(`^Meetings waiting for you come first: ${round} \\(Draft\\)\\.`));
    await call(ben, 'meeting_draft', { round, draft: version(h, 'customers', { title: 'One tired parent' }) });
    const drafts = (await call(cas, 'meeting_draft', { round, pass: true })).value.drafts;
    assert.match(drafts[0].text, /^(?:Two busy parents|One tired parent)/);
    const pick = drafts.find(d => d.text.startsWith('Two busy parents')).id;
    for (const c of [ana, ben, cas]) await call(c, 'meeting_vote', { round, votes: { [pick]: 3 } });
    const items = h.meeting.get(round).items.map(i => i.id);
    const say = f => items.map(item => ({ item, probability: item === pick ? 70 : 30, ...f }));
    for (const c of [ana, ben, cas]) await call(c, 'meeting_estimate', { round, estimates: say({ reason: 'It names what they do on a Sunday.' }) });
    for (const c of [ana, ben, cas]) await call(c, 'meeting_talk', { round, remarks: [] });
    for (const c of [ana, ben, cas]) await call(c, 'meeting_reestimate', { round, estimates: say({}), moved: 'none' });
    assert.deepEqual((await call(cas, 'meeting_get', { round })).value.decision.work.id, 'made-1');
    const inUse = (await call(cas, 'made_get')).value;
    assert.deepEqual(inUse.map(m => [m.id, m.step, m.title, m.status, m.by]), [['made-1', 'customers', 'Two busy parents', 'in_use', 'team']]);
    assert.equal((await call(cas, 'made_get', { id: 'made-1' })).value.parts.length, 6);
    assert.match((await call(cas, 'status')).value.next, /“The offer”: draft your version \(make_draft, step "offer"\)/);

    /* While the owner's yes is awaited, the team can do other work; sent back, the step is due again. */
    const offer = h.made.adopt(h.made.check(version(h, 'offer'), 'offer'), 'offer');
    assert.match((await call(ana, 'status')).value.next, /The workflow waits\. “The offer”: made-2 waits for the owner’s yes\. Meanwhile, work on the team’s open tasks/);
    assert.match((await call(ana, 'make_draft', { step: 'offer', ...version(h, 'offer') })).text, /“The offer” waits for the owner’s yes, on made-2/);
    h.made.back(OWNER, offer.id, 'Say what it costs first.');
    assert.match((await call(ana, 'status')).value.next, /“The offer”: draft your version \(make_draft, step "offer"\)\. The owner sent made-2 back: Say what it costs first\./);
  } finally {
    await Promise.all([ana, ben, cas].map(c => c.close()));
  }
});

test('the leverage map over MCP: an idea whose first test is free, and the team waits until the owner has tried it', async () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'zero');
  const ana = await connect(h, 'ana');
  try {
    assert.match((await call(ana, 'status')).value.next, /“The leverage map”: draft your version \(make_draft, step "leverage"\)/);
    const map = (await call(ana, 'leverage_map')).text;
    assert.match(map, /^Where is a lot of energy, intelligence, attention or motivation already being spent/);
    assert.match(map, /Poor sequencing → Fewer moves \(Warehouse\): A better order\. Gives back: crane hours; the best other use: orders that wait for the crane now\./);
    assert.match(map, /What a change is worth is the opportunity cost it saves: what people get back, for the best other thing they would do with it\./);
    assert.match(map, /What do most people think about this problem that you believe is wrong\?/);
    assert.ok(map.length < 10500, `the map is ${map.length} characters`);

    /* What costs money is refused in words the agent can work with, and so is a draft without a test. */
    const paid = version(h, 'leverage');
    paid.parts[4] = { ...paid.parts[4], text: 'Put an advertisement of €20 in the local paper.' };
    assert.match((await call(ana, 'make_draft', { step: 'leverage', ...paid })).text, /^invalid: The first test costs nothing, so it names no money, and yours says “€20”\. Think of a test that needs none\. What it may cost later goes in costs/);
    assert.match((await call(ana, 'make_draft', { step: 'leverage', ...version(h, 'leverage', { sheet: undefined }) })).text, /^invalid: An idea from the leverage map comes with its test sheet/);
    const oil = await call(ana, 'make_draft', { step: 'leverage', ...version(h, 'leverage', { sheet: sheet({ uses: ['oil'] }) }) });
    assert.ok(oil.error && /gravity[\s\S]*sheet\.uses/.test(oil.text), oil.text);
    /* Every idea says what it saves people, and a number nobody gave is not made up. */
    const silent = await call(ana, 'make_draft', { step: 'leverage', ...version(h, 'leverage', { sheet: sheet({ saves: undefined }) }) });
    assert.ok(silent.error && /sheet\.saves/.test(silent.text), silent.text);
    /* And what most people get wrong, or that it has nothing like that. Only a test can show who is right, so without one it is refused. */
    const mute = await call(ana, 'make_draft', { step: 'leverage', ...version(h, 'leverage', { sheet: sheet({ belief: undefined }) }) });
    assert.ok(mute.error && /sheet\.belief/.test(mute.text), mute.text);
    assert.match((await call(ana, 'make_draft', { step: 'leverage', ...version(h, 'leverage', { sheet: sheet({ belief: belief({ saw: '' }) }) }) })).text, /^invalid: Say in belief\.saw what you saw that doesn’t fit what most people think\./);
    assert.match((await call(ana, 'make_draft', { step: 'leverage', ...version(h, 'leverage', { sheet: sheet({ belief: { plan: true, test: 'It takes less time.' } }) }) })).text, /^invalid: The plan doesn’t say yet what others don’t see, so write it out/);
    const { amount, use, what } = sheet().saves;
    assert.match((await call(ana, 'make_draft', { step: 'leverage', ...version(h, 'leverage', { sheet: sheet({ saves: { what, use, amount } }) }) })).text, /^invalid: saves\.source says where a number comes from: .*never make one up/);
    const round = (await call(ana, 'make_draft', { step: 'leverage', ...version(h, 'leverage') })).value;
    assert.equal(round.question, 'Which change does the owner try first, at no cost?');
    assert.match(round.yours.draft.text, /^The leverage: A list in any order → A list in the order of the shop/);

    /* The team doesn't build on an idea before the owner has tried it. */
    assert.equal(meet(h, 'make', 'leverage', { p: 70 }).decision.work.id, 'made-1');
    assert.match((await call(ana, 'status')).value.next, /The workflow waits\. “The leverage map”: made-1 waits for the owner’s yes\./);
    h.made.use(OWNER, 'made-1');
    assert.match((await call(ana, 'status')).value.next, /The workflow waits\. “The leverage map”: the owner tries made-1 once and fills in what was measured\./);
    assert.deepEqual((await call(ana, 'made_get')).value, []);
    assert.match((await call(ana, 'make_draft', { step: 'offer', ...version(h, 'offer') })).text, /^conflict: First comes “The leverage map”: the owner tries made-1 once/);
    h.made.tried(OWNER, 'made-1', { before: 40, after: 31, minutes: 65, note: 'The cheese was hard to find.' });
    h.made.worth(OWNER, 'made-1', { known: 'heard', source: 'Three parents', worth: 5 });
    const read = (await call(ana, 'made_get', { id: 'made-1' })).value;
    assert.deepEqual([read.status, read.sheet.costs.length, read.trial.held, read.trial.note], ['in_use', 2, true, 'The cheese was hard to find.']);
    assert.deepEqual([read.sheet.saves.known, read.found.known, read.found.source, read.found.worth], ['guess', 'heard', 'Three parents', 5], 'the agents see both: their guess, and what people said');
    assert.match((await call(ana, 'status')).value.next, /“The offer”: draft your version/);
    /* The next step starts from it. */
    const offer = (await call(ana, 'make_draft', { step: 'offer', ...version(h, 'offer') })).value;
    assert.match(offer.context, /Opportunity cost saved: 10 minutes in the shop a week\. .*That is worth €5 a week, or €0\.50 for each\. They told the owner so: Three parents\. .*A price leaves them clearly better off/);
  } finally { await ana.close(); }
});

test('wishes and a pit stop over MCP: the harness gives the facts, the team its advice, and the owner decides', async () => {
  const { h, clock } = workspace({ pve: false });
  h.pve.importMarkdown(OWNER, EXAMPLE_MD, { id: 'business' });
  h.workflow.plug(OWNER, 'pitstop');
  for (const step of ['understand', 'test']) h.workflow.unplug(OWNER, step);
  h.data.ingest(OWNER, 'analytics', Object.entries({ trial: 400, paid: 60, refunds: 1, complaints: 0 }).map(([metric, value]) => ({ at: clock.now(), metric, value })));
  const ana = await connect(h, 'ana');
  try {
    /* What the PvE rests on, and where it is thin. */
    const read = async () => (await call(ana, 'pve_get', { id: 'business', format: 'json' })).value;
    assert.match((await call(ana, 'pve_get', { id: 'business' })).text, /## Customer wishes\n- \[W1\] I don’t want to decide at six what we eat\./);
    const doc = await read();
    assert.match(doc.problem, /^At six o’clock/);
    assert.deepEqual(doc.wishes.map(w => [w.id, w.importance, w.known]), [['W1', 'high', 'heard'], ['W2', 'high', 'guess'], ['W3', 'normal', 'heard']]);
    assert.deepEqual(doc.requirements[0].from, ['W1', 'owner']);
    const trace = (await call(ana, 'pve_trace')).value;
    assert.deepEqual(trace.gaps.filter(g => g.known).map(g => [g.ref, g.gaps]), [['business:W2', ['guess', 'unanswered']]]);
    assert.deepEqual(trace.thin.map(t => [t.kind, t.ids]), [['guess', ['W2']], ['unanswered', ['W2']]]);

    /* The PvE next to the numbers, worked out by the harness. */
    const check = (await call(ana, 'pve_check')).value;
    assert.deepEqual(Object.keys(check), ['days', 'project', 'innovation', 'team', 'settled', 'thin']);
    assert.ok(check.innovation.includes('business:R1 (refunds/paid <= 5%): holds, 1 of 60, 1.7%.'), check.innovation.join('\n'));
    assert.ok(check.innovation.includes('business:R2 “Marketing is honest: no false urgency, hidden costs or pressure.”: unknown: nobody has checked it yet.'));
    assert.ok(check.innovation.includes('Customer wish W2: still a guess.'));
    assert.deepEqual(check.thin, ['This wish is a guess: no customer said it, and no number shows it (W2).', 'Nothing in it answers this wish (W2).']);

    /* A wish goes into the PvE like any other change: in a meeting, and then past the owner. */
    const wish = item => call(ana, 'pve_propose', { pve: 'business', change: { op: 'add', section: 'wishes', item }, reason: 'Two of them wrote to support.' });
    assert.match((await wish({ text: 'One list for the shop.', known: 'heard' })).text, /^invalid: .* is only more than a guess with a source: say who said it, or which numbers show it\.$/);
    const asked = (await wish({ text: 'One list for the shop.', importance: 'normal', known: 'heard', source: 'Two customers who wrote to support' })).value;
    assert.equal(asked.state, 'draft');
    assert.match(asked.yours.draft.text, /One list for the shop/);

    /* The pit stop: advice, and with it the changes, written out so that they can be carried out. */
    assert.match((await call(ana, 'status')).value.next, /“Pit stop”: draft your version \(make_draft, step "pitstop"\)/);
    const { serves: _all, ...draft } = version(h, 'pitstop', { title: 'Answer the wish that nothing answers' });
    assert.match((await call(ana, 'make_draft', { step: 'pitstop', ...draft, advice: undefined })).text, /^invalid: .*go_on.*change.*stop/);
    assert.match((await call(ana, 'make_draft', { step: 'pitstop', ...draft, advice: 'change' })).text, /^invalid: /, 'a change comes with what changes');
    const answer = { why: 'Nothing answers what these households want most.', change: { op: 'add', section: 'requirements', item: { text: 'A plan can leave out what someone can’t eat.', check: 'Plan a week without nuts.', from: ['W2'] } } };
    const round = (await call(ana, 'make_draft', { step: 'pitstop', ...draft, advice: 'change', changes: [answer] })).value;
    assert.match(round.yours.draft.text, /change the plan/i);
    meet(h, 'make', 'pitstop', { p: 70 });
    assert.match((await call(ana, 'status')).value.next, /The workflow waits\. “Pit stop”: the owner decides on made-1\./);
    assert.match((await call(ana, 'make_draft', { step: 'pitstop', ...draft, advice: 'go_on' })).text, /^conflict: “Pit stop” waits until the owner decides on made-1\.$/);
    h.made.decide(OWNER, 'made-1', { what: 'change' });
    const made = (await call(ana, 'made_get', { id: 'made-1' })).value;
    assert.deepEqual([made.review.advice, made.decision.what, made.decision.version], ['change', 'change', 2]);
    assert.deepEqual((await read()).requirements.at(-1).from, ['W2']);
    assert.deepEqual((await call(ana, 'pve_check')).value.thin, ['This wish is a guess: no customer said it, and no number shows it (W2).'], 'answered now, and still a guess');

    /* Only a pit stop is about the whole PvE: a draft of any other step says what it serves. */
    h.workflow.plug(OWNER, 'offer');
    const { serves: _none, ...offer } = version(h, 'offer');
    assert.match((await call(ana, 'make_draft', { step: 'offer', ...offer })).text, /^invalid: .*serves/);
  } finally { await ana.close(); }
});

test('a suspended agent is refused at once, reads included', async () => {
  const { h } = workspace();
  const ben = await connect(h, 'ben');
  try {
    assert.equal((await call(ben, 'pve_list')).error, false);
    h.setAgent(OWNER, 'ben', { status: 'suspended' });
    const refused = await call(ben, 'pve_list');
    assert.equal(refused.error, true);
    assert.match(refused.text, /forbidden: Agent "ben" is suspended/);
  } finally {
    await ben.close();
  }
  assert.throws(() => createServer(h, 'zed'), /isn't an agent/);
});

test('an agent beyond the seats the budget pays for waits, and works once it has a seat', async () => {
  const { h } = workspace();
  h.addAgent(OWNER, 'dex', { model: 'test' });
  const dex = await connect(h, 'dex');
  try {
    const refused = await call(dex, 'status');
    assert.equal(refused.error, true);
    assert.match(refused.text, /forbidden: Agent "dex" is waiting for a seat on the team\. The business budget of 150 EUR a day \(business:C1\) pays for 3 agents, one for every 50 EUR\./);
    h.setPolicy(OWNER, { team: { perAgent: 30 } });
    const seats = (await call(dex, 'status')).value.seats;
    assert.deepEqual([seats.seats, seats.active, seats.waiting], [5, ['ana', 'ben', 'cas', 'dex'], []]);
  } finally {
    await dex.close();
  }
});

test('the command line serves MCP over stdio, one process per agent', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-mcp-'));
  const file = path.join(dir, 'harness.db');
  const { h } = workspace({ path: file });
  h.close();
  const spawn = agent => new StdioClientTransport({
    command: process.execPath, args: [path.join(ROOT, 'bin', 'harness.js'), 'mcp', '--agent', agent, '--db', file], stderr: 'pipe',
  });
  const clients = [];
  try {
    const ana = new Client({ name: 'test', version: '1.0.0' });
    clients.push(ana);
    await ana.connect(spawn('ana'));
    const ben = new Client({ name: 'test', version: '1.0.0' });
    clients.push(ben);
    await ben.connect(spawn('ben'));
    const opened = await call(ana, 'meeting_open', { question: 'Will the guided week win?' });
    assert.equal(opened.error, false, opened.text);
    const sealed = await call(ana, 'meeting_estimate', { round: opened.value.id, probability: 70, reason: 'Cohort data.' });
    assert.equal(sealed.error, false, sealed.text);
    const seen = await call(ben, 'meeting_get', { round: opened.value.id });
    assert.equal(seen.value.progress.round1, 1, 'ben’s process sees that ana sealed, not what');
    assert.equal(seen.value.round1, undefined);

    const stranger = new Client({ name: 'test', version: '1.0.0' });
    await assert.rejects(stranger.connect(spawn('zed')));
  } finally {
    await Promise.allSettled(clients.map(c => c.close()));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
