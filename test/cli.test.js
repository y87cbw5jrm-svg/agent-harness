import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, workspace, designTest } from './helpers.js';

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

test('the owner’s data on the command line: sources, imports and money', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-cli-'));
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  try {
    run('init', '--name', 'Weekly meal planner');
    assert.match(run('status').out, /Profit: unknown\. No payments source yet/);
    assert.match(run('source', 'add', 'stripe', '--kind', 'payments', '--provides', 'payment,refund,fee').out, /Added stripe \(payments\), providing payment, refund, fee/);
    assert.equal(run('source', 'add', 'x', '--kind', 'nope', '--provides', 'a').code, 1);
    const today = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(path.join(dir, 'stripe.csv'), `id,at,metric,value,currency\nch_1,${today},payment,60,EUR\nch_2,${today},payment,60,EUR\nfee_1,${today},fee,-2.10,EUR\n`);
    assert.match(run('import', 'stripe.csv', '--source', 'stripe').out, /^Imported 3 rows from stripe \(import-1\)\./);
    assert.match(run('import', 'stripe.csv', '--source', 'stripe').out, /^Imported 0 rows from stripe \(import-2\); 3 were already there\./);
    fs.writeFileSync(path.join(dir, 'bad.csv'), `at,metric,value,currency\n${today},payment,60,USD\n`);
    assert.match(run('import', 'bad.csv', '--source', 'stripe').err, /Nothing was imported: 1 row can't be read\. Row 1: Money is in EUR/);
    const money = run('money', '--days', '7');
    assert.match(money.out, /Total +€120\.00 +-€2\.10 +€117\.90/);
    assert.match(money.out, /By kind: payment €120\.00, fee -€2\.10/);
    assert.match(run('status').out, /Profit, last 28 days: €117\.90 \(€120\.00 in, -€2\.10 out\)\nSources: stripe \(payments\)/);
    assert.match(run('source', 'list').out, /stripe +payments +active +3 rows/);
    assert.equal(run('source', 'off', 'stripe').code, 0);
    assert.match(run('import', 'stripe.csv', '--source', 'stripe').err, /is off/);
    assert.match(run('help').out, /harness import <file> --source <id>/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('organic growth on the command line: channels, a flag from an import, and the owner’s say', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-cli-'));
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  try {
    run('init', '--name', 'Weekly meal planner');
    run('source', 'add', 'web', '--kind', 'analytics', '--provides', 'visits');
    assert.match(run('growth').out, /No organic growth flagged yet/);
    /* Ten weeks up to last Sunday: referrals triple in the last two. */
    const DAY = 86400000;
    const today = Date.parse(new Date().toISOString().slice(0, 10));
    const monday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY;
    const lines = ['at,metric,value,channel,via'];
    for (let t = monday - 70 * DAY; t < monday; t += DAY) {
      const day = new Date(t).toISOString().slice(0, 10);
      const late = t >= monday - 14 * DAY;
      lines.push(`${day},visits,100,Organic Search,`, `${day},visits,20,referral,news.example`, `${day},visits,30,partner_feed,`);
      if (late) lines.push(`${day},visits,40,referral,cookingblog.example`);
    }
    fs.writeFileSync(path.join(dir, 'web.csv'), lines.join('\n') + '\n');
    const imported = run('import', 'web.csv', '--source', 'web');
    assert.equal(imported.code, 0, imported.err);
    assert.match(imported.out, /growth-1 referral: Organic growth in referral: visits 280 a week over the last 2 weeks, 100% above the usual 140/);
    assert.match(run('status').out, /Organic growth:\n {2}growth-1 {2}referral, flagged: Research it/);
    assert.match(run('status').out, /Without a class: partner_feed/);
    const growth = run('growth').out;
    assert.match(growth, /growth-1 {2}referral {2}flagged \(flagged \d{4}-\d\d-\d\d\)\n {2}visits: 280 a week, usual 140 \(\+100%\), z [\d.]+; latest 420/);
    assert.match(growth, /via cookingblog\.example \+140 a week/, 'flagged after the first week of the rise');
    assert.match(run('channel', 'list').out, /organic_search +organic +default/);
    assert.match(run('channel', 'partner_feed', 'organic').out, /partner_feed is organic\./);
    assert.match(run('channel', 'referral', 'paid').out, /referral is paid\. Closed: growth-1\./);
    assert.match(run('channel', 'referral', 'free').err, /organic or paid/);
    assert.match(run('help').out, /harness channel list \| <name> organic\|paid/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('meetings on the command line: every opinion and finding without names, and the owner’s overrule', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-cli-'));
  const file = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args, '--db', file], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  try {
    const { h } = workspace({ path: file });
    designTest(h, 'ana');
    h.meeting.seal('ana', 'round-1', { stance: 'support', reason: 'My design.', probability: 60 });
    h.meeting.seal('ben', 'round-1', { stance: 'object', reason: 'Too small a change to show.', probability: 30, findings: [{ text: 'The copy barely differs from the control.', importance: 'major' }] });
    h.meeting.seal('cas', 'round-1', { stance: 'object', reason: 'The same doubt.', probability: 35 });
    for (const a of ['ana', 'ben', 'cas']) h.meeting.reseal(a, 'round-1', { probability: 40 });
    h.close();

    assert.match(run('status').out, /Blocked by the other agents \(1\):\n {2}round-1 {2}experiment exp-1 by ana\. Read the findings: harness meeting round-1\. To let it go on anyway: harness overrule round-1 --note "why"/);
    assert.match(run('meetings').out, /^round-1 +answered +test design exp-1 by ana: blocked$/m);
    const shown = run('meeting', 'round-1').out;
    assert.match(shown, /^round-1 {2}answered {2}test design exp-1 by ana, revision 1\nShould exp-1, "Guided first week", run as designed\? And will version B \(Guided first week\) win\?/);
    assert.match(shown, /\(the author\) {2}for, 60%: My design\./);
    assert.match(shown, /Findings:\n {2}[0-9a-f]+-1 {2}major: The copy barely differs from the control\./);
    assert.match(shown, /Verdict: blocked\. 0 for, 0 for after changes, 2 against, of 2 other agents\./);
    assert.doesNotMatch(shown, /\bben\b|\bcas\b/, 'no names before the meeting is over');
    assert.equal(run('report', '--out', 'report.html').code, 0);
    const html = fs.readFileSync(path.join(dir, 'report.html'), 'utf8');
    assert.match(html, /<h2>Waiting for you<\/h2>.*badge red">blocked<\/span><b>test design exp-1 by ana<\/b>.*harness overrule round-1 --note/s);
    assert.match(html, /<h2>Meetings<\/h2>.*badge amber">major<\/span>The copy barely differs from the control\./s);
    assert.match(run('overrule', 'round-1').err, /^harness overrule <meeting-id> --note "why": the agents read your reason\./, 'an overrule says why');
    assert.match(run('overrule', 'round-1', '--note', 'I want to learn from it anyway.').out, /^round-1: overruled\. experiment exp-1 goes on\.$/m);
    assert.match(run('meeting', 'round-1').out, /Verdict: overruled\. 0 for, 0 for after changes, 2 against, of 2 other agents\. I want to learn from it anyway\./);
    assert.doesNotMatch(run('status').out, /Blocked by the other agents/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
