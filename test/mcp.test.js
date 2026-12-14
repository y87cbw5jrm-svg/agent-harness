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
import { workspace, ROOT } from './helpers.js';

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
  assert.equal(tools.length, 29);
  for (const name of ['status', 'pve_get', 'pve_propose', 'meeting_estimate', 'understand_save', 'experiment_design', 'experiment_launch', 'spend_request', 'money', 'sources', 'growth']) {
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
  const bad = await call(ana, 'meeting_estimate', { round: 'round-1', probability: 150, reason: 'x' });
  assert.equal(bad.error, true, 'schema validation');
  const missing = await call(ana, 'meeting_get', { round: 'round-9' });
  assert.equal(missing.error, true);
  assert.match(missing.text, /^not_found: There is no round "round-9"/);
  const design = await call(ana, 'experiment_design', {
    pve: 'business', title: 'Scarcity', hypothesis: 'Scarcity sells.', objective: 'P1', baseline: 4, mde: 1.5, dailyTraffic: 300,
    versions: [{ name: 'Current', copy: 'Start your trial.' }, { name: 'Scarce', copy: 'Only 3 spots left!' }],
  });
  assert.equal(design.value.status, 'draft');
  const launch = await call(ana, 'experiment_launch', { experiment: design.value.id });
  assert.equal(launch.error, true);
  assert.match(launch.value.blocked[0], /no real deadline or stock/);
  await ana.close();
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
    await call(ana, 'meeting_estimate', { round: opened.value.id, probability: 70, reason: 'Cohort data.' });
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
