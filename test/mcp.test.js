import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/mcp.js';
import { OWNER } from '../src/harness.js';
import { workspace, analysis, ROOT } from './helpers.js';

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
  const { tools } = await ana.listTools();
  assert.equal(tools.length, 31);
  for (const name of ['status', 'pve_get', 'pve_propose', 'meeting_seal', 'meeting_reseal', 'meeting_answer', 'meeting_withdraw', 'understand_save', 'experiment_design', 'experiment_launch', 'spend_request', 'money', 'sources', 'growth']) {
    assert.ok(tools.some(t => t.name === name), name);
  }
  assert.ok(!tools.some(t => /approve|stop|resolve/.test(t.name)), 'the owner’s decisions are not tools');
  assert.ok(!tools.some(t => t.name === 'experiment_record' || /import|ingest|source_add/.test(t.name)), 'agents can’t write the data they are judged on');
  assert.match(ana.getInstructions(), /programme of requirements/);
  assert.match(ana.getInstructions(), /Only real-world data counts as progress, and profit is the gold standard/);
  assert.match(ana.getInstructions(), /Research it first: no money moves until an analysis\nanswers its finding/);
  assert.deepEqual((await call(ana, 'growth')).value, { growth: [], channels: [] });
  assert.ok(!tools.some(t => /channel/.test(t.name)), 'only the owner says which channels are organic');
  const money = await call(ana, 'money', { days: 14 });
  assert.equal(money.value.days, 14);
  assert.equal(money.value.measured, true, 'a payments source is connected');
  assert.deepEqual((await call(ana, 'sources')).value.map(s => s.id), ['analytics', 'payments']);

  const status = await call(ana, 'status');
  assert.equal(status.error, false);
  assert.equal(status.value.you.agent, 'ana');
  assert.equal(status.value.you.level, 0);

  const md = await call(ana, 'pve_get', { id: 'business' });
  assert.match(md.text, /## Requirements and acceptance checks/);

  const finding = await call(ana, 'finding_add', { summary: 'Most trial users never make a plan.', refs: ['business:P1'] });
  assert.equal(finding.value.by, 'ana', 'calls are made as the agent the server belongs to');
  await ana.close();
});

test('mistakes and blocks come back as errors the agent can read', async () => {
  const { h } = workspace();
  const ana = await connect(h, 'ana');
  const bad = await call(ana, 'meeting_seal', { round: 'round-1', probability: 150, reason: 'x' });
  assert.equal(bad.error, true, 'schema validation');
  const missing = await call(ana, 'meeting_get', { round: 'round-9' });
  assert.equal(missing.error, true);
  assert.match(missing.text, /^not_found: There is no meeting "round-9"/);
  const design = await call(ana, 'experiment_design', {
    pve: 'business', title: 'Scarcity', hypothesis: 'Scarcity sells.', objective: 'P1', baseline: 4, mde: 1.5, dailyTraffic: 300,
    versions: [{ name: 'Current', copy: 'Start your trial.' }, { name: 'Scarce', copy: 'Only 3 spots left!' }],
  });
  assert.equal(design.value.status, 'draft');
  const launch = await call(ana, 'experiment_launch', { experiment: design.value.id });
  assert.equal(launch.error, true);
  assert.equal(launch.value.blocked[0], 'exp-1 waits for its meeting (round-1): round 1, waiting for ana, ben and cas to seal.');
  assert.match(launch.value.blocked[1], /no real deadline or stock/);
  const noStance = await call(ana, 'meeting_seal', { round: 'round-1', reason: 'Looks fine.', probability: 40 });
  assert.equal(noStance.error, true);
  assert.match(noStance.text, /^invalid: Your opinion is support/);
  await ana.close();
});

test('work goes to a meeting: sealed opinions and findings, a reveal without names, then the author answers', async () => {
  const { h } = workspace();
  const [ana, ben, cas] = await Promise.all(['ana', 'ben', 'cas'].map(a => connect(h, a)));
  const saved = await call(ana, 'understand_save', analysis());
  const round = saved.value.meeting;
  assert.equal(round, 'round-1');
  assert.match(saved.value.note, /Every agent gives its opinion and findings on wp-1 in round-1/);

  const early = await call(ana, 'experiment_design', {
    pve: 'business', title: 'Guided first week', hypothesis: 'Guidance gets people to pay.', objective: 'P1', baseline: 4, mde: 1.5,
    dailyTraffic: 300, analysis: 'wp-1', versions: [{ name: 'Current' }, { name: 'Guided week' }],
  });
  assert.equal(early.error, true, 'no test from an analysis before its meeting clears');
  assert.match(early.text, /^blocked: wp-1 waits for its meeting \(round-1\): round 1, waiting for ana, ben and cas to seal\. A test is designed from an analysis once its meeting has cleared\.$/);

  const waiting = (await call(ben, 'status')).value;
  assert.ok(waiting.waitingForYou.some(m => m.id === round && m.waitingForYou === 'round 1'), 'ben is asked to seal');
  await call(ana, 'meeting_seal', { round, stance: 'support', reason: 'My own analysis.' });
  const sealed = await call(ben, 'meeting_seal', {
    round, stance: 'change', reason: 'The price explanation is tested too late.',
    findings: [{ text: 'E2 has no observation the owner can check this month.', importance: 'major', ref: 'business:P1' }],
  });
  assert.equal(sealed.value.round1, undefined, 'nothing is revealed before everyone has sealed');
  assert.equal(sealed.value.yours.round1.findings[0].importance, 'major');
  await call(cas, 'meeting_seal', { round, stance: 'support', reason: 'The cause map fits the data.', findings: [{ text: 'Week-one cohorts would make E1 sharper.' }] });

  const revealed = (await call(ben, 'meeting_get', { round })).value;
  assert.equal(revealed.state, 'round2');
  assert.equal(revealed.round1.length, 3);
  assert.ok(revealed.round1.every(e => !('agent' in e)), 'no names in the reveal');
  assert.equal(revealed.round1.filter(e => e.author).length, 1, 'the author is marked, not named');
  assert.deepEqual(revealed.findings.map(f => f.importance), ['major', 'minor'], 'major findings first');
  const casFinding = revealed.findings.find(f => f.importance === 'minor');

  const refused = await call(ben, 'meeting_reseal', { round, agree: [revealed.findings[0].id] });
  assert.equal(refused.error, true, 'you agree with the findings of others, not your own');
  await call(ben, 'meeting_reseal', { round, stance: 'support', agree: [casFinding.id], moved: casFinding.from });
  await call(cas, 'meeting_reseal', { round });
  const answered = (await call(ana, 'meeting_reseal', { round })).value;
  assert.equal(answered.state, 'answered');
  assert.deepEqual(answered.review, { status: 'answers', opinions: { support: 2, change: 0, object: 0 }, reviewers: 2, toAnswer: 2 });
  assert.match(answered.next, /^Answer every finding of the others with meeting_answer/);

  const notYours = await call(ben, 'meeting_answer', { round, answers: [{ finding: casFinding.id, action: 'kept', note: 'x' }] });
  assert.equal(notYours.error, true);
  assert.match(notYours.text, /^forbidden: Only the author of wp-1 \(ana\) answers its findings\./);
  const ids = answered.findings.map(f => f.id);
  const done = (await call(ana, 'meeting_answer', { round, answers: [
    { finding: ids[0], action: 'kept', note: 'E2 waits for the owner anyway; E1 comes first.' },
    { finding: ids[1], action: 'changed', note: 'The test compares week-one cohorts.' },
  ] })).value;
  assert.equal(done.state, 'closed', 'a meeting without a forecast closes once its work counts');
  assert.equal(done.review.status, 'cleared');
  assert.deepEqual(done.findings.map(f => f.answer.action), ['kept', 'changed']);

  const designed = await call(ana, 'experiment_design', {
    pve: 'business', title: 'Guided first week', hypothesis: 'Guidance gets people to pay.', objective: 'P1', baseline: 4, mde: 1.5,
    dailyTraffic: 300, analysis: 'wp-1', versions: [{ name: 'Current' }, { name: 'Guided week' }],
  });
  assert.equal(designed.error, false);
  assert.deepEqual(designed.value.meeting, { id: 'round-2', state: 'round1', review: null });
  const withdrawn = (await call(ana, 'meeting_withdraw', { round: 'round-2', reason: 'A bolder version first.' })).value;
  assert.equal(withdrawn.state, 'void');
  assert.equal(h.experiments.get('exp-1').status, 'withdrawn');
  await Promise.all([ana, ben, cas].map(c => c.close()));
});

test('a suspended agent is refused at once, reads included', async () => {
  const { h } = workspace();
  const ben = await connect(h, 'ben');
  assert.equal((await call(ben, 'pve_list')).error, false);
  h.setAgent(OWNER, 'ben', { status: 'suspended' });
  const refused = await call(ben, 'pve_list');
  assert.equal(refused.error, true);
  assert.match(refused.text, /forbidden: Agent "ben" is suspended/);
  await ben.close();
  assert.throws(() => createServer(h, 'zed'), /isn't an agent/);
});

test('the command line serves MCP over stdio, one process per agent', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-mcp-'));
  const file = path.join(dir, 'harness.db');
  const { h } = workspace({ path: file });
  h.close();
  const spawn = agent => new StdioClientTransport({
    command: process.execPath, args: [path.join(ROOT, 'bin', 'harness.js'), 'mcp', '--agent', agent, '--db', file], stderr: 'pipe',
  });
  try {
    const ana = new Client({ name: 'test', version: '1.0.0' });
    await ana.connect(spawn('ana'));
    const ben = new Client({ name: 'test', version: '1.0.0' });
    await ben.connect(spawn('ben'));
    const opened = await call(ana, 'meeting_open', { question: 'Will the guided week win?' });
    await call(ana, 'meeting_seal', { round: opened.value.id, probability: 70, reason: 'Cohort data.' });
    const seen = await call(ben, 'meeting_get', { round: opened.value.id });
    assert.equal(seen.value.sealedRound1, 1, 'ben’s process sees ana’s seal, not its value');
    assert.equal(seen.value.round1, undefined);
    await ana.close();
    await ben.close();

    const stranger = new Client({ name: 'test', version: '1.0.0' });
    await assert.rejects(stranger.connect(spawn('zed')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
