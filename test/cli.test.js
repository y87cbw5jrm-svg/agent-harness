import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from './helpers.js';

test('the owner’s command line, end to end', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-cli-'));
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  try {
    assert.match(run('status').err, /No workspace at harness\.db/);
    assert.equal(run('init', '--name', 'Weekly meal planner').code, 0);
    assert.equal(run('init').code, 1, 'never overwrites a workspace');
    assert.match(run('agent', 'add', 'ana', '--model', 'claude').out, /harness mcp --agent ana --db /);
    assert.equal(run('agent', 'add', 'Bad Id').code, 1);
    assert.match(run('pve', 'import', path.join(ROOT, 'examples', 'business.pve.md'), '--id', 'business').out, /3 requirements, 2 constraints, 2 preferences/);
    const status = run('status');
    assert.equal(status.code, 0);
    assert.match(status.out, /Waiting for you \(0\)/);
    assert.match(status.out, /ana +claude +level 0 New/);
    assert.match(run('pve', 'show', 'business').out, /R1 {2}People who pay stay glad they did\.\n {6}check: .*\n {6}metric: refunds\/paid <= 5%/);
    assert.equal(run('policy', 'set', 'launchLevel', '2').code, 0);
    assert.match(run('policy', 'set', 'nonsense', '1').err, /Unknown policy setting/);
    assert.match(run('stop', 'Checking refunds').out, /Stopped/i);
    assert.match(run('status').out, /STOPPED since .*: Checking refunds/);
    assert.equal(run('resume').code, 0);
    assert.equal(run('report', '--out', 'report.html').code, 0);
    assert.match(fs.readFileSync(path.join(dir, 'report.html'), 'utf8'), /<title>.*Weekly meal planner/);
    assert.match(run('log').out, /pve\.created/);
    assert.match(run('help').out, /harness init --name/);
    assert.equal(run('bogus').code, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
