import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, workspace } from './helpers.js';
import { OWNER } from '../src/harness.js';

const setBudget = (h, amount) => h.pve.propose(OWNER, {
  pve: 'business', reason: 'The owner sets the budget.',
  change: { op: 'update', section: 'constraints', id: 'C1', item: { text: `Advertising costs at most €${amount} a day.`, metric: `daily_spend <= ${amount}` } },
});

test('the team has one agent for every 50 of the daily budget, at least 3 and at most 12', () => {
  const { h } = workspace({ pve: false });
  assert.equal(h.seats().size, 3);
  assert.equal(h.seats().why, 'There is no business budget in the PvE (a daily_spend limit), so the team has its smallest size: 3 agents.');
  h.pve.importMarkdown(OWNER, fs.readFileSync(path.join(ROOT, 'examples', 'business.pve.md'), 'utf8'), { id: 'business' });
  assert.deepEqual(h.seats(), {
    size: 3, perAgent: 50, min: 3, max: 12, budget: { limit: 150, ref: 'business:C1' }, currency: 'EUR',
    why: 'The business budget of 150 EUR a day (business:C1) pays for 3 agents, one for every 50 EUR.',
  });
  setBudget(h, 349);
  assert.equal(h.seats().size, 6, 'every full 50 pays for an agent');
  setBudget(h, 1000);
  assert.equal(h.seats().size, 12);
  assert.match(h.seats().why, /pays for 20 agents, one for every 50 EUR; a team has at most 12\.$/);
  setBudget(h, 40);
  assert.equal(h.seats().size, 3);
  assert.match(h.seats().why, /pays for 0 agents, one for every 50 EUR; a team has at least 3\.$/);

  h.setPolicy(OWNER, { team: { perAgent: 10, min: 2 } });
  assert.deepEqual(h.policy().team, { perAgent: 10, min: 2, max: 12 }, 'a change to the team setting keeps what it doesn’t name');
  assert.equal(h.seats().size, 4);
  assert.throws(() => h.setPolicy(OWNER, { team: { perAgent: 0 } }), /team\.perAgent is the daily budget that pays for one agent/);
  assert.throws(() => h.setPolicy(OWNER, { team: { min: 0 } }), /team\.min is the smallest team/);
  assert.throws(() => h.setPolicy(OWNER, { team: { max: 1 } }), /team\.max is the largest team: a whole number from team\.min up to 50/);
  assert.throws(() => h.setPolicy(OWNER, { team: { size: 5 } }), /team is like \{"perAgent": 50, "min": 3, "max": 12\}/);
  assert.throws(() => h.setPolicy('ana', { team: { perAgent: 20 } }), /Only the owner/);
});

test('agents beyond the seats wait in the order they were added, and take a seat when one frees up', () => {
  const { h } = workspace();
  assert.equal(h.addAgent(OWNER, 'dex', { model: 'test' }).status, 'waiting');
  assert.equal(h.addAgent(OWNER, 'eli', { model: 'test' }).status, 'waiting');
  assert.deepEqual(h.teamSeats(), {
    seats: 3, active: ['ana', 'ben', 'cas'], waiting: ['dex', 'eli'], suspended: [],
    why: 'The business budget of 150 EUR a day (business:C1) pays for 3 agents, one for every 50 EUR.',
  });
  assert.throws(() => h.meeting.open('dex', { question: 'Will it rain?' }), /Agent "dex" is waiting for a seat on the team\. The business budget of 150 EUR a day \(business:C1\) pays for 3 agents, one for every 50 EUR\. It joins when the budget pays for another agent or a seat frees up\./);

  /* The owner suspends ben: dex, first in line, takes the seat. ben comes back to his own place in the
     line, so dex, who was added after him, waits again. */
  assert.deepEqual(h.setAgent(OWNER, 'ben', { status: 'suspended' }), { ...h.agent('ben'), joined: ['dex'], left: [] });
  assert.deepEqual(h.teamSeats().active, ['ana', 'cas', 'dex']);
  const back = h.setAgent(OWNER, 'ben', { status: 'active' });
  assert.deepEqual([back.status, back.joined, back.left], ['active', ['ben'], ['dex']]);
  assert.equal(h.setAgent(OWNER, 'eli', { status: 'active' }).status, 'waiting', 'activating doesn’t skip the line');

  /* A bigger budget seats everyone waiting; a smaller one sends the last added back to wait, and the
     meetings they were in stop waiting for them. */
  const r = h.meeting.open('ana', { question: 'Will it rain?' });
  setBudget(h, 250);
  assert.deepEqual(h.teamSeats().active, ['ana', 'ben', 'cas', 'dex', 'eli']);
  assert.equal(h.meeting.open('ana', { question: 'Will it snow?' }).invited, 5);
  for (const a of ['ana', 'ben', 'cas']) h.meeting.estimate(a, r.id, { probability: 40, reason: 'Clouds.' });
  assert.equal(h.meeting.get(r.id).state, 'talk', 'the earlier meeting only had the three');
  const later = h.meeting.all().at(-1);
  for (const a of ['ana', 'ben', 'cas']) h.meeting.estimate(a, later.id, { probability: 20, reason: 'Too warm.' });
  assert.deepEqual(h.meeting.waitingOn(later), ['dex', 'eli']);
  setBudget(h, 150);
  assert.deepEqual(h.teamSeats().waiting, ['dex', 'eli']);
  assert.equal(h.meeting.get(later.id).state, 'talk', 'it went on without the two who lost their seats');
  const seated = h.store.events({ limit: 50 }).filter(e => e.type === 'agent.seated').map(e => `${e.subject} ${e.data.status}`);
  assert.deepEqual(seated.slice(0, 4), ['eli waiting', 'dex waiting', 'eli active', 'dex active'], 'every change of seat is in the log, newest first');
});

test('seats on the command line: who waits, what is free, and what a change did', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-team-'));
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  try {
    run('init', '--name', 'Weekly meal planner');
    run('agent', 'add', 'ana', '--model', 'claude');
    run('pve', 'import', path.join(ROOT, 'examples', 'business.pve.md'), '--id', 'business');
    assert.match(run('status').out, /\nSeats: 3 \(ana\)\. The business budget of 150 EUR a day \(business:C1\) pays for 3 agents, one for every 50 EUR\.\n {2}2 seats free: harness agent add <id> --model <label>\nAgents/);
    run('agent', 'add', 'ben', '--model', 'gpt');
    run('agent', 'add', 'cas', '--model', 'qwen');
    assert.match(run('agent', 'add', 'dex', '--model', 'claude').out, /^Added dex \(claude\)\. It waits for a seat: the team is full\. The business budget of 150 EUR a day \(business:C1\) pays for 3 agents, one for every 50 EUR\. It joins when the budget pays for another agent or a seat frees up\. Its MCP command: harness mcp --agent dex/);
    assert.match(run('agent', 'list').out, /dex {10}claude {7}waiting for a seat\n\nSeats: 3 \(ana, ben and cas\)\. .*\n {2}Waiting for a seat: dex\. It joins when the budget pays for more agents or a seat frees up\./);
    assert.equal(run('agent', 'suspend', 'ben').out.trim(), 'ben is suspended. dex takes the seat.');
    assert.equal(run('agent', 'activate', 'ben').out.trim(), 'ben is on the team. dex waits for a seat now.');
    assert.equal(run('policy', 'set', 'team', '{"perAgent": 30}').code, 0);
    assert.match(run('status').out, /\nSeats: 5 \(ana, ben, cas and dex\)\. The business budget of 150 EUR a day \(business:C1\) pays for 5 agents, one for every 30 EUR\.\n {2}1 seat free/);
    assert.equal(JSON.parse(run('agent', 'list', '--json').out).seats.seats, 5);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
