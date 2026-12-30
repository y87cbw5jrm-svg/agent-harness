import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, workspace, testSpec, meet, makes } from './helpers.js';
import { Harness } from '../src/harness.js';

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
    assert.match(status.out, /The team: level 0 New\. 0 answers scored, skill –\. Alone: 0 EUR a day: everything waits for you\./);
    assert.match(status.out, /Agents \(their own records; the team earns the level\):\n {2}ana +claude +0 scored, sealed skill –/);
    assert.match(run('pve', 'show', 'business').out, /R1 {2}People who pay stay glad they did\.\n {6}check: .*\n {6}metric: refunds\/paid <= 5%/);
    assert.match(status.out, /\nUI kit: none yet\. Pages get one before anyone designs them: see harness ui\n/);
    const noKit = run('ui').out;
    assert.match(noKit, /^The PvE has no UI kit yet\./);
    assert.match(noKit, /\n {2}UI kit — shadcn\/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page\n/, 'how to write one');
    assert.match(noKit, /\n {2}foundation: .*\n {4}shadcn\/ui +Components copied into your own code/, 'with the starting list');
    fs.writeFileSync(path.join(dir, 'kit.pve.md'), fs.readFileSync(path.join(ROOT, 'examples', 'business.pve.md'), 'utf8')
      .replace('## Preferences among acceptable results', '- [C3] Pages are built from one UI kit.\n  UI kit — daisyUI, Lucide\n\n## Preferences among acceptable results'));
    assert.match(run('pve', 'import', 'kit.pve.md', '--id', 'business').out, /3 requirements, 3 constraints/);
    assert.match(run('pve', 'show', 'business').out, /C3 {2}Pages are built from one UI kit\.\n {6}UI kit: daisyUI, Lucide/);
    assert.match(run('ui').out, /^business:C3 {2}Pages are built from one UI kit\.\n {6}UI kit: daisyUI, Lucide\n\nWhat the agents are told before they design anything:\n {2}- Before you design anything/);
    assert.doesNotMatch(run('ui').out, /foundation:/, 'the list only when asked for');
    assert.match(run('ui', '--catalog').out, /\n {2}effects: .*\n {4}Magic UI/);
    assert.match(run('status').out, /\nUI kit: business:C3: daisyUI, Lucide\n/);
    assert.match(run('ui', 'nope').err, /There is no PvE "nope"/);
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

test('the workflow on the command line: plugged together, shared, and what the team made in it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-cli-'));
  const file = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args, '--db', file], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const reopen = fn => { const h = new Harness({ path: file }); try { return fn(h); } finally { h.close(); } };
  const ids = () => JSON.parse(run('workflow', '--json').out).steps.map(s => s.step).join(' ');
  workspace({ path: file }).h.close();
  try {
    assert.match(run('workflow').out, /^Test and learn\n {2}1\. {2}understand {2}Understand the problem: now\n[\s\S]*\n {2}\+ {3}growth {6}Watch for growth: beside the others\n[\s\S]*\nNext: “Understand the problem”: the team drafts an analysis\./);
    const list = run('workflow', 'list').out;
    assert.match(list, /\n {2}✓ understand {2}Understand the problem: .*\n {4}model {7}The business model: .*\n {4}beachhead {3}Lowest hanging fruit: .*\n {4}offer {7}The offer: /);
    assert.match(list, /\n {4}new-business {4}New business: .*\n +Your customers → The offer → The page → Test with real people → Watch for growth\n/);

    /* A step of the owner's own in the second place, with what the team should know: one change, so one undo. */
    assert.match(run('workflow', 'use', 'new-business').out, /^New business\n/);
    const own = ['workflow', 'add', '--name', 'Recipe of the week', '--task', 'One recipe that a family can cook in 20 minutes.', '--parts', 'The recipe; What it costs', '--seen', 'yes', '--repeat', 'week', '--at', '2', '--note', 'Nothing with nuts.'];
    assert.match(run(...own).out, /\n {2}2\. {2}own-1 {7}Recipe of the week: later\n {6}One recipe that a family can cook in 20 minutes\.\n {6}Every week, waits for your yes, customers read it\. Its parts: The recipe; What it costs\n {6}You told the team: Nothing with nuts\.\n/);
    assert.equal(ids(), 'customers own-1 offer pages test growth');
    run('workflow', 'undo');
    assert.equal(ids(), 'customers offer pages test growth');
    assert.match(run('workflow', 'undo').err, /There is no change to take back/);
    run('workflow', 'add', 'content', '--ask', 'no', '--note', 'Only Instagram.');
    run('workflow', 'move', 'pages', '1');
    run('workflow', 'remove', 'customers');
    assert.equal(ids(), 'pages offer content test growth');
    assert.deepEqual(reopen(h => [h.workflow.step('content').ask, h.workflow.step('content').note]), [false, 'Only Instagram.']);
    for (const [args, message] of [
      [['add', 'offer'], /“The offer” is in the workflow already/], [['add', 'nope'], /There is no step "nope"/], [['set', 'offer', '--ask', 'maybe'], /--ask is yes or no/],
      [['set', 'offer', '--task', 'Something else.'], /“The offer” comes with the harness/], [['move', 'offer'], /A place is a whole number, from 1/], [['use', 'nope'], /There is no ready-made workflow "nope"/], [['bogus'], /harness workflow list \| use/],
    ]) { const r = run('workflow', ...args); assert.equal(r.code, 1, args.join(' ')); assert.match(r.err, message); }

    /* Shared: without the owner's notes, and someone else uses it as it is. */
    run('workflow', 'export', '--out', 'flow.json');
    run('workflow', 'export', 'own-1', '--out', 'step.json');
    assert.doesNotMatch(fs.readFileSync(path.join(dir, 'flow.json'), 'utf8'), /Instagram/);
    run('workflow', 'use', 'quick-tests');
    run('workflow', 'forget', 'own-1');
    run('workflow', 'add', 'step.json', '--at', '1');
    assert.equal(ids(), 'own-2 test growth');
    run('workflow', 'use', 'flow.json');
    assert.equal(ids(), 'pages offer content test growth');
    run('workflow', 'set', 'content', '--note', 'Only Instagram.');
    assert.match(run('workflow', 'add', 'flow.json').err, /That is a workflow, not one step: use it as a whole/);

    /* What the team made waits for a yes; the owner reads it, sends it back, and writes one. */
    assert.match(run('made').out, /^Nothing yet\./);
    reopen(h => makes(h, 'pages', { title: 'The week, already planned' }));
    assert.match(run('status').out, /Waiting for you \(1\):\n {2}approval-1 {2}made {7}Use “The week, already planned” \(The page\) {2}\(team\)\n {6}· “The page” waits for your yes before the team works from it\.\n {6}· Read it: harness made made-1\n/);
    assert.match(run('status').out, /\nWorkflow: Your own workflow\n {2}The page +waits for your yes, made-1\n {2}The offer +later\n[\s\S]*\n {2}Next: “The page”: made-1 waits for your yes\.\n/);
    assert.match(run('made').out, /^made-1 {3}The page: “The week, already planned” {2}waits for your yes\n$/);
    assert.match(run('made', 'made-1').out, /^made-1 .*\nServes business:P1\n\nThe week, already planned\n\nHeadline\nHeadline: for busy families/);
    assert.match(run('made', 'back', 'made-1').err, /Say what should be different/);
    assert.match(run('made', 'back', 'made-1', '--note', 'Shorter.').out, /being made again/);
    reopen(h => makes(h, 'pages', { title: 'Dinner, done' }));
    assert.match(run('approve', 'approval-2').out, /approval-2 approved/);
    assert.match(run('made', 'export', 'made-2', '--out', 'page.md').out, /Wrote page\.md\. Change it, and then: harness made write pages page\.md/);
    const page = fs.readFileSync(path.join(dir, 'page.md'), 'utf8');
    assert.match(page, /^# Dinner, done\n\n## Headline\n\nHeadline: for busy families/);
    fs.writeFileSync(path.join(dir, 'page.md'), page.replace('# Dinner, done', '# My own page').replace('Headline: for busy families', '## Not a part of it\nDinner for busy families'));
    assert.match(run('made', 'write', 'pages', 'page.md').out, /^made-3 {3}The page: “My own page” {2}in use, written by you/);
    assert.match(reopen(h => h.made.get('made-3').parts[0].text), /^## Not a part of it\nDinner for busy families/, 'a heading that names no part is text');
    assert.match(run('made', 'drop', 'made-3').out, /put aside/);
    assert.equal(run('made', 'list').out.trim().split('\n').length, 3);

    /* The report shows the steps, and what waits for a yes in full. */
    reopen(h => makes(h, 'offer', { title: 'Seven <dinners>' }));
    run('report', '--out', 'report.html');
    const report = fs.readFileSync(path.join(dir, 'report.html'), 'utf8');
    assert.match(report, /<h2>The workflow<\/h2><div class="card"><p><b>Your own workflow<\/b><\/p>/);
    assert.match(report, /waits for you<\/span><b>The offer<\/b> <span class="id">offer<\/span>/);
    assert.match(report, /You told the team: Only Instagram\./);
    assert.match(report, /Use “Seven &lt;dinners&gt;” \(The offer\)[\s\S]*<h4>What you get<\/h4><p>What you get: for busy families/);
    assert.doesNotMatch(report, /undefined|\[object/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the leverage map on the command line: read it, say yes to an idea, and try it once', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-cli-'));
  const file = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args, '--db', file], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const reopen = fn => { const h = new Harness({ path: file }); try { return fn(h); } finally { h.close(); } };
  try {
    /* Whoever has no idea yet has no workspace either: the map is there first. */
    const map = run('leverage').out;
    assert.match(map, /^The leverage map\nWhere is a lot of energy, intelligence, attention or motivation already being spent/);
    assert.match(map, /\nRedirect \(redirect\): [\s\S]*\nCoordinate \(coordinate\): [\s\S]*\nInform \(inform\): [\s\S]*\nWhat still costs something:\n/);
    assert.match(map, /\n {4}Poor sequencing → Fewer moves, for: warehouse\n {6}Gives back: crane hours\. The best other use: orders that wait for the crane now\n/);
    assert.match(map, /\nOpportunity cost saved, or what a change is worth: what people get back, [\s\S]*Only the best other use counts\.[\s\S]*\n {4}Orders wait for the crane: €270 a week\. .*\n {4}Nothing waits for the crane: €0\. /);
    const one = run('leverage', 'inform').out;
    assert.match(one, /^Inform \(inform\): /);
    assert.doesNotMatch(one, /Redirect|What still costs something|Only the best other use counts/);
    assert.match(run('leverage', 'oil').err, /harness leverage \[redirect\|coordinate\|inform\]/);

    workspace({ path: file }).h.close();
    assert.match(run('workflow', 'use', 'zero').out, /^Start at zero cost\n {2}1\. {2}leverage {4}The leverage map: now\n/);
    reopen(h => makes(h, 'leverage', { title: 'The list in the order of the shop' }));
    assert.match(run('status').out, /Waiting for you \(1\):\n {2}approval-1 {2}made {7}Try “The list in the order of the shop” once, at no cost \(The leverage map\) {2}\(team\)\n {6}· You try it once before the team builds on it: about 40 minutes of your time, and no money\.\n {6}· Opportunity cost saved: 10 minutes in the shop a week\. The best other use: eat with the children\. Nobody knows yet what it is worth to them\. A guess, based on: one trip the owner timed\.\n/);
    const idea = run('made', 'made-1').out;
    assert.match(idea, /\nThe change: A list in any order → A list in the order of the shop\nWhat others don’t see: Nothing, so everybody can make this change\nHow: Inform: improve a decision\nRuns on: Existing knowledge, Time and repetition\nOpportunity cost saved: 10 minutes in the shop a week\. .*\nThe first test costs: €0, and about 40 minutes of your time\n/);
    assert.match(idea, /\nWhat it may cost later, only if it holds: A map of every shop: €12 a month; Someone who keeps the maps right: nobody knows how much yet\n/);

    /* First the yes, then the test, and then what was measured: two numbers. */
    assert.match(run('made', 'tried', 'made-1', '--before', '40', '--after', '30').err, /Say yes to made-1 first/);
    assert.match(run('approve', 'approval-1').out, /approval-1 approved/);
    assert.match(run('made').out, /^made-1 .*you try it once\n$/);
    assert.match(run('status').out, /Waiting for you \(1\):\n {2}made-1 {2}try once {3}“The list in the order of the shop”\n {6}· Measure minutes in the shop for the same list, before and after\. It has to go down by at least 10%\.\n {6}· Read it: harness made made-1\. Then: harness made tried made-1 --before <number> --after <number>\n {6}· Ask the people who need it: “What would you do with what you get back, and what is that worth to you\?” Then: harness made worth made-1 heard --source "who said it"\n/);
    assert.match(run('status').out, /\n {2}The leverage map +you try it once, made-1\n[\s\S]*\n {2}Next: “The leverage map”: try made-1 once, and fill in what you measured\.\n/);
    for (const [args, message] of [[['--before', '40'], /after the change: a number, 0 or more/], [['--before', 'many', '--after', '3'], /--before is a number/], [['--before', '40', '--after', ' '], /--after is a number/]]) {
      const r = run('made', 'tried', 'made-1', ...args);
      assert.equal(r.code, 1, args.join(' '));
      assert.match(r.err, message);
    }
    /* What it is worth is for the people who need it to say. The owner asks them, and fills in what they know now. */
    for (const [args, message] of [[['maybe'], /harness made worth <id> heard\|seen --source .* none --source/], [['heard'], /Say who told you/], [['heard', '--source', 'A parent', '--worth', 'a lot'], /--worth is a number/], [['heard', '--source', 'A parent', '--every', 'hour'], /every is one of: once, day, week, month, year/]]) {
      const r = run('made', 'worth', 'made-1', ...args);
      assert.equal(r.code, 1, args.join(' '));
      assert.match(r.err, message);
    }
    assert.equal(run('made', 'worth', 'made-1', 'heard', '--source', 'Three parents | after their trip', '--amount', '12', '--worth', '5').out,
      'made-1  Opportunity cost saved: 12 minutes in the shop a week. The best other use: eat with the children. That is worth €5 a week, or €0.42 for each. They told you so: Three parents | after their trip.\n');
    run('report', '--out', 'try.html');
    const report = fs.readFileSync(path.join(dir, 'try.html'), 'utf8');
    assert.match(report, /<b>1<\/b><span class="mut">waiting for you<\/span>/);
    assert.match(report, /<th>Opportunity cost saved<\/th><td>12 minutes in the shop a week\. [^<]*They told you so: Three parents[^<]*<\/td>/);
    assert.match(report, /Ask the people who need it: “What would you do with what you get back[^<]*” Then: <code>harness made worth made-1 heard --source "…"<\/code>/);
    assert.match(report, /to try once<\/span><b>The list in the order of the shop<\/b>[\s\S]*It has to go down by at least 10%, or the team drops the idea and looks further\.[\s\S]*<th>The first test costs<\/th><td>€0, and about 40 minutes of your time<\/td>[\s\S]*<th>What it may cost later, only if it holds<\/th>/);
    assert.match(report, /<code>harness made tried made-1 --before &lt;number&gt; --after &lt;number&gt;<\/code>/);
    assert.doesNotMatch(report, /undefined|\[object/);

    /* Too little: the team looks for another. The owner changes the idea in an editor, sheet and all, and tries that. */
    run('made', 'export', 'made-1', '--out', 'idea.md');
    assert.match(run('made', 'tried', 'made-1', '--before', '40', '--after', '38', '--minutes', '55', '--note', 'I waited at the till.').out, /^made-1 .*tried, and dropped\n.*From 40 to 38: 5% less\. It doesn’t hold, because it had to go down by at least 10%\. It took 55 minutes\. You wrote: I waited at the till\.\n$/);
    assert.match(run('status').out, /\n {2}Next: “The leverage map”: the team looks for another idea, because made-1 didn’t hold\.\n/);
    const md = fs.readFileSync(path.join(dir, 'idea.md'), 'utf8');
    assert.match(md, /\n## Test sheet\n\n- way: inform\n- runs on: knowledge, time\n- before: A list in any order\n- after: A list in the order of the shop\n- most people think: the same as you\n- minutes: 40\n- measure: minutes in the shop for the same list\n- it holds from: 10% less\n- gives back: minutes in the shop \| 12 \| a week\n- best other use: Eat with the children\n- worth to them: 5\n- how you know: heard \| Three parents, after their trip\n- later cost: A map of every shop \| 12 \| a month\n- later cost: Someone who keeps the maps right \| unknown \| a month\n$/);
    fs.writeFileSync(path.join(dir, 'idea.md'), md.replace('- minutes: 40', '- minutes: 25').replace('- most people think: the same as you', '- most people think: Shopping takes long because the shop is busy\n- you believe: They walk back for what they forgot\n- why you think so: I passed the bread three times.').replace('- it holds from: 10% less', '- it holds from: 4 less').replace(/- later cost: Someone.*\n/, ''));
    assert.match(run('made', 'write', 'leverage', 'idea.md').out, /^made-2 .*you try it once, written by you\nTry it once: measure minutes in the shop for the same list, before and after\. It has to go down by at least 4\. Then: harness made tried made-2 --before <number> --after <number>\n$/, 'people said what it is worth already, so nobody has to ask them again');
    assert.deepEqual(reopen(h => h.made.get('made-2').sheet.saves), { what: 'minutes in the shop', use: 'Eat with the children', amount: 12, every: 'week', worth: 5, known: 'heard', source: 'Three parents, after their trip' });
    assert.deepEqual(reopen(h => h.made.get('made-2').sheet.belief), { most: 'Shopping takes long because the shop is busy', instead: 'They walk back for what they forgot', saw: 'I passed the bread three times.' });
    assert.match(run('made', 'made-2').out, /\nMost people think: Shopping takes long because the shop is busy\nYou believe: They walk back for what they forgot\nWhy you think so: I passed the bread three times\.\nHow: Inform/);
    assert.deepEqual(reopen(h => { const { sheet } = h.made.get('made-2'); return [sheet.minutes, sheet.measure.least, sheet.measure.percent, sheet.costs]; }), [25, 4, false, [{ what: 'A map of every shop', amount: 12, every: 'month' }]]);
    assert.match(run('made', 'tried', 'made-2', '--before', '40', '--after', '30').out, /^made-2 .*in use, written by you\n.*From 40 to 30: 10 less\. It holds, because it had to go down by at least 4\.\nMost people think “Shopping takes long because the shop is busy”, and you believe “They walk back for what they forgot”\. What people did shows that it is so\. Nobody checked yet whether most people really think otherwise\.\n$/);
    assert.match(run('status').out, /\n {2}Next: “The offer”: the team makes it\.\n/);
    fs.writeFileSync(path.join(dir, 'idea.md'), md.replace('- it holds from: 10% less', '- it holds from: a bit'));
    assert.match(run('made', 'write', 'leverage', 'idea.md').err, /smallest change that counts|"more" or "less"/);
    fs.writeFileSync(path.join(dir, 'idea.md'), md.replace('- gives back: minutes in the shop | 12', '- gives back: minutes in the shop | a lot'));
    assert.match(run('made', 'write', 'leverage', 'idea.md').err, /saves\.amount is how much they get back/);

    /* Or go on without the test: that is said too. */
    fs.writeFileSync(path.join(dir, 'idea.md'), md.replace(/- gives back[\s\S]*after their trip\n/, ''));
    assert.match(run('made', 'write', 'leverage', 'idea.md').out, /\nAsk the people who need it: “What would you do/, 'the owner can leave it open, and then it is still to be asked');
    assert.match(run('made', 'skip', 'made-3').out, /^made-3 .*in use, written by you\n$/);
    assert.match(run('made', 'made-3').out, /\nOpportunity cost saved: Nobody has looked at this yet\n[\s\S]*\nTried: .*Not tried: you went on without the test/);

    /* They have no other use for it: then it saves them nothing yet, and it stays so in the file. */
    assert.equal(run('made', 'worth', 'made-3', 'none', '--gives', '12 minutes in the shop a week', '--source', 'Two parents who shop online').out,
      'made-3  Opportunity cost saved: 12 minutes in the shop a week, but they have no other use for it, so it saves them nothing yet. They told you so: Two parents who shop online.\n');
    run('made', 'export', 'made-3', '--out', 'none.md');
    assert.match(fs.readFileSync(path.join(dir, 'none.md'), 'utf8'), /\n- gives back: minutes in the shop \| 12 \| a week\n- best other use: none\n- worth to them: 0\n- how you know: heard \| Two parents who shop online\n/);
    run('made', 'write', 'leverage', 'none.md');
    assert.deepEqual(reopen(h => { const { use, worth, known } = h.made.latest('leverage').sheet.saves; return [use, worth, known]; }), ['', 0, 'heard']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('wishes, what the owner found out, and a pit stop on the command line', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-cli-'));
  const file = path.join(dir, 'harness.db');
  const at = (db, ...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args, '--db', path.join(dir, db)], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const run = (...args) => at('harness.db', ...args);
  const reopen = fn => { const h = new Harness({ path: file }); try { return fn(h); } finally { h.close(); } };
  try {
    reopen(h => {
      h.init('owner', { name: 'Weekly meal planner' });
      for (const id of ['ana', 'ben', 'cas']) h.addAgent('owner', id, { model: 'test' });
      h.data.addSource('owner', { id: 'analytics', kind: 'analytics', provides: ['trial', 'paid', 'refunds'] });
    });
    assert.match(run('pve', 'check').err, /There is no business PvE yet/);
    const example = path.join(ROOT, 'examples', 'business.pve.md');
    assert.match(run('pve', 'import', example, '--id', 'business').out, /^Imported business, version 1: 3 customer wishes, 3 requirements, 2 constraints, 2 preferences\.$/m);

    /* The PvE starts from the problem and what customers want, and every item says who asks for it. */
    const plan = run('pve', 'show', 'business').out;
    assert.match(plan, /\n\nThe problem it solves:\n {2}At six o’clock busy households .*\n\nWhat customers want:\n {2}W1 {2}I don’t want to decide at six what we eat\.\n {6}Parents who both work: matters most, customers said so \(Nine of the twelve households we asked in November\)\n {2}W2 {2}It has to fit .*\n {6}Households with .*: matters most, still a guess\n {2}W3 .*\n {6}.*: matters, customers said so \(Four of those twelve households\)\n\nRequirements:\n/);
    assert.match(plan, /R1 {2}People who pay stay glad they did\.\n {6}check: .*\n {6}metric: refunds\/paid <= 5%\n {6}asked for by: W1 and you\n/);
    assert.match(plan, /R2 {2}.*\n {6}check: .*\n {6}asked for by: W3 and the law\n/);
    const gaps = run('pve', 'trace').out;
    assert.match(gaps, /^7 items\. Gaps: 5 no work, 0 no check, 0 untraced, 0 failing\.\nCustomer wishes: 3, 1 still a guess, 1 that nothing answers\.\n {2}business:W2 +guess, unanswered +It has to fit what we can and want to eat\.\n/);
    assert.match(run('status').out, /\nCustomer wishes: 3, 1 still a guess, 1 that nothing answers\n/);

    /* What the owner found out about a wish goes into the PvE, with who said it. */
    assert.match(run('pve', 'found', 'W2', 'heard').err, /W2 is only more than a guess with a source: say who said it, or which numbers show it\./);
    assert.match(run('pve', 'found', 'W2', 'maybe').err, /harness pve found <wish> heard\|seen --source/);
    assert.match(run('pve', 'found', 'W9', 'no').err, /There is no customer wish W9 in business\./);
    assert.match(run('pve', 'found', 'w2', 'heard', '--source', 'Three parents at school').out, /^business:W2: customers said so\. The PvE is now version 2\.$/m);
    assert.match(run('pve', 'found', 'business:W3', 'no').out, /^business:W3 is out of the PvE, now version 3\. What came from it stays, for you to judge: harness pve trace$/m);

    /* What no number shows is as good as the owner's last check. */
    assert.match(run('pve', 'checked', 'R2', 'yes').err, /Say what you looked at, and what you saw\./);
    assert.match(run('pve', 'checked', 'P1', 'yes', '--note', 'x').err, /business:P1 isn’t a requirement or a constraint\./);
    assert.match(run('pve', 'checked', 'r2', 'no', '--note', 'The page says “only today”.').out, /^business:R2 doesn’t hold: The page says “only today”\. \(task-1\)$/m);
    const today = new Date().toISOString().slice(0, 10);
    fs.writeFileSync(path.join(dir, 'counts.csv'), `at,metric,value\n${today},trial,400\n${today},paid,60\n${today},refunds,1\n`);
    assert.equal(run('import', 'counts.csv', '--source', 'analytics').code, 0);
    const check = run('pve', 'check').out;
    assert.match(check, /^The last 28 days, from your own sources\.\n\nThe business:\n[\s\S]*\n\nThe PvE next to the numbers:\n {2}business:R1 \(refunds\/paid <= 5%\): holds, 1 of 60, 1\.7%\.\n {2}business:R2 “.*”: DOESN’T HOLD: The page says “only today”\. \(checked by a person, task-1\)\.\n/);
    assert.match(check, /\n {2}Customer wishes W1 and W2: customers said so\.\n[\s\S]*\n\nWhere the PvE says too little:\n {2}Nothing in it answers this wish \(W2\)\.\n$/);
    assert.equal(JSON.parse(run('pve', 'check', '--json').out).numbers.length, 7);

    /* The pit stop: the advice and the changes, numbered, and how to decide, wherever the owner looks. */
    reopen(h => {
      h.workflow.plug('owner', 'pitstop');
      for (const step of ['understand', 'test']) h.workflow.unplug('owner', step);
      makes(h, 'pitstop', { title: 'Answer the wish that nothing answers', advice: 'change', changes: [
        { why: 'Hardly anyone wants their money back.', change: { op: 'update', section: 'requirements', id: 'R1', item: { metric: 'refunds/paid <= 3%' } } },
        { why: 'Three parents asked for it.', change: { op: 'add', section: 'requirements', item: { text: 'A plan can leave out what someone can’t eat.', check: 'Plan a week without nuts.', from: ['W2'] } } }] });
    });
    const how = 'harness made decide made-1 go_on\\|change\\|stop \\(some of the changes: change --only 1\\)';
    assert.match(run('status').out, new RegExp(`Waiting for you \\(1\\):\\n {2}approval-1 +made +Pit stop: the team advises to change the plan\\. “Answer the wish that nothing answers” {2}\\(team\\)\\n {6}· You decide: go on, change the plan or stop\\.\\n {6}· 1\\. Update business:R1, .*\\n {6}· 2\\. Add to business requirements: .*\\n {6}· Read it: harness made made-1\\n {6}· Decide: ${how}\\n`));
    assert.match(run('approvals').out, new RegExp(`\\n {4}· Decide: ${how}\\n`));
    assert.match(run('status').out, /\n {2}Pit stop +you decide, made-1\n[\s\S]*\n {2}Next: “Pit stop”: decide on made-1: go on, change the plan or stop\.\n/);
    assert.match(run('made').out, /^made-1 +Pit stop: “Answer the wish that nothing answers” {2}you decide$/m);
    const read = run('made', 'made-1').out;
    assert.match(read, new RegExp(`you decide\\nDecide: ${how}\\n\\nAnswer the wish that nothing answers\\n\\nThe advice: change the plan\\.\\n1\\. Update business:R1`));
    assert.match(read, /\n\nThe PvE next to the numbers:\n {2}business:R1 \(refunds\/paid <= 5%\): holds, 1 of 60, 1\.7%\.\n/, 'with the facts it rests on');
    assert.doesNotMatch(read, /\nServes /);
    assert.equal(run('report', '--out', 'before.html').code, 0);

    /* Each way to decide, on a copy of its own. */
    for (const db of ['stop.db', 'go.db', 'own.db', 'all.db']) fs.copyFileSync(file, path.join(dir, db));
    assert.match(at('stop.db', 'made', 'decide', 'made-1', 'stop', '--note', 'First I ask ten parents.').out, /you decided to stop\. The project is closed, and everything has stopped\. harness docs final gives the final report\. harness resume lets it go on\.$/m);
    assert.match(at('stop.db', 'status').out, /STOPPED since/);
    assert.match(at('go.db', 'made', 'decide', 'made-1', 'go_on').out, /you decided to go on with the plan as it is\.$/m);
    assert.match(at('all.db', 'made', 'use', 'made-1').out, /^made-1 +Pit stop: “.*” {2}you decided to change the plan$/m, 'a plain yes follows the advice');
    assert.match(at('own.db', 'made', 'decide', 'made-1', 'own').err, /The plan is still as it was at this pit stop\. Change it first, or go on with it as it is\./);
    assert.equal(at('own.db', 'pve', 'import', example, '--id', 'business').code, 0);
    assert.match(at('own.db', 'made', 'decide', 'made-1', 'own').out, /you decided to change the plan\. The PvE is now version 4\.$/m);

    /* Some of the changes, counted as they are printed. */
    assert.match(run('made', 'decide').err, /harness made <id> \| use <id> .* \| decide <id> go_on\|change\|own\|stop/);
    assert.match(run('made', 'decide', 'made-1').err, /Decide one of: go_on, change, stop\./);
    assert.match(run('made', 'decide', 'made-1', 'change', '--only', '3').err, /The team wrote 2 changes: pick from 1 to 2\./);
    assert.match(run('made', 'decide', 'made-1', 'go_on', '--only', '1').err, /Only with change do you pick from the team’s changes\./);
    assert.match(run('made', 'decide', 'made-1', 'change', '--only', '2', '--note', 'The refunds stay as they are.').out, /^made-1 +Pit stop: “.*” {2}you decided to change the plan\. The PvE is now version 4, with 1 of the 2 changes\.$/m);
    assert.match(run('pve', 'show', 'business').out, /metric: refunds\/paid <= 5%[\s\S]*R4 {2}A plan can leave out what someone can’t eat\.\n {6}check: Plan a week without nuts\.\n {6}asked for by: W2\n/);
    assert.match(run('made', 'decide', 'made-1', 'stop').err, /You decided on made-1 already\./);
    assert.match(run('workflow').out, /made-1 “Answer the wish that nothing answers”, you decided to change the plan\n/);

    /* The report says it all too, while the pit stop waits and after it. */
    assert.equal(run('report', '--out', 'after.html').code, 0);
    const [before, after] = ['before.html', 'after.html'].map(f => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\s+/g, ' '));
    for (const html of [before, after]) assert.doesNotMatch(html, /undefined|\[object|NaN/);
    assert.match(before, /<b>Pit stop: the team advises to change the plan\. “Answer the wish that nothing answers”<\/b>[\s\S]*<ol><li>Update business:R1, [\s\S]*<code>harness made decide made-1 go_on\|change\|stop<\/code>/);
    assert.match(before, /The problem it solves\.<\/b> At six o’clock/);
    assert.match(before, /<span class="id">W2<\/span>It has to fit what we can and want to eat\. <span class="[^"]*green[^"]*">customers said so<\/span><span class="[^"]*amber[^"]*">Nothing answers it<\/span>/);
    assert.match(before, /<span class="id">R2<\/span>Marketing is honest: .* <span class="[^"]*red[^"]*">doesn’t hold<\/span>/);
    assert.match(before, /Asked for by W1 and you/);
    assert.match(after, /You decided to change the plan, with 1 of the 2 changes\. You wrote: The refunds stay as they are\./);
    assert.doesNotMatch(after, /Nothing answers it/);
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

test('meetings on the command line: drafts without names, the owner closes, cancels, scores and caps', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-cli-'));
  const file = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args, '--db', file], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const reopen = fn => { const h = new Harness({ path: file, now: clock.now }); try { fn(h); } finally { h.close(); } };
  const { h, clock } = workspace({ path: file });
  try {
    /* ana and ben each draft the guided week, with different copy; cas passes. */
    h.experiments.design('ana', testSpec());
    h.experiments.design('ben', testSpec({ variants: [{ name: 'Current trial', copy: 'Start your free trial.' }, { name: 'Guided first week', copy: 'Your first week, planned with you in five minutes.' }] }));
    h.meeting.pass('cas', 'round-1');
    h.close();
    assert.match(run('status').out, /Meetings open: \n {2}round-1 +Pick +Which test does the team run next\? \(waiting for ana, ben and cas\)/);
    assert.match(run('meetings').out, /^round-1 +Pick +test design: Which test does the team run next\?$/m);
    let shown = run('meeting', 'round-1').out;
    assert.match(shown, /^round-1 {2}Pick {2}test design\nWhich test does the team run next\?/);
    assert.match(shown, /Of 3: 2 drafted, 1 passed, 0 voted/);
    const drafts = shown.slice(shown.indexOf('Drafts (2, opened without names):'), shown.indexOf('Next:'));
    assert.match(drafts, /draft-[0-9a-f]+ {2}Guided first week: "Guided first week" \(“Plan your first week in five minutes\.”\) against "Current trial"/);
    assert.match(drafts, /draft-[0-9a-f]+ {2}Guided first week: "Guided first week" \(“Your first week, planned with you in five minutes\.”\) against "Current trial"/);
    assert.doesNotMatch(drafts, /\bana\b|\bben\b|\bcas\b/, 'drafts never carry names');
    assert.match(shown, /Next: Waiting for ana, ben and cas at Pick\. To go on without them: harness close round-1/);

    /* Everyone votes for ana's draft except ben; all estimate and talk; cas never seals round 2. */
    reopen(h => {
      const r = h.meeting.get('round-1');
      const card = who => r.drafts.find(d => d.from.includes(h.meeting.entry('round-1', who).draft)).id;
      const [anas, bens] = [card('ana'), card('ben')];
      h.meeting.vote('ana', 'round-1', { votes: { [anas]: 3 } });
      h.meeting.vote('ben', 'round-1', { votes: { [bens]: 2, [anas]: 1 } });
      h.meeting.vote('cas', 'round-1', { votes: [anas, anas] });
      const est = (p, q) => ({ estimates: [{ item: anas, probability: p, reason: 'People stall at the diet step; the guided week removes it.', evidence: { kind: 'data', source: 'Support tickets' } }, { item: bens, probability: q, reason: 'The same change, in warmer words.' }] });
      h.meeting.estimate('ana', 'round-1', est(60, 55));
      h.meeting.estimate('ben', 'round-1', est(70, 75));
      h.meeting.estimate('cas', 'round-1', est(40, 45));
      h.meeting.talk('ana', 'round-1', { remarks: [{ text: 'Warmer words rarely move payment; the plan does.', about: bens, ref: 'business:P1' }] });
      h.meeting.talk('ben', 'round-1', { remarks: [] });
      h.meeting.talk('cas', 'round-1', { remarks: [] });
      h.meeting.reestimate('ana', 'round-1', { estimates: [{ item: anas, probability: 60 }, { item: bens, probability: 50 }], moved: 'none' });
      h.meeting.reestimate('ben', 'round-1', { estimates: [{ item: anas, probability: 65 }, { item: bens, probability: 60 }], moved: h.meeting.view('ben', 'round-1').remarks[0].id });
    });
    shown = run('meeting', 'round-1').out;
    assert.match(shown, /Agenda:\n {2}draft-[0-9a-f]+ {2}most votes \(6\)\. Forecast: The chance that version B \(Guided first week\) beats the control\n {2}draft-[0-9a-f]+ {2}drawn at random from 1\./);
    assert.match(shown, /Round 1 on draft-[0-9a-f]+: 40% to 70%, median 60%\n {2}estimate-[0-9a-f]+ {2}\d+%: People stall at the diet step; the guided week removes it\. \[Data or result: Support tickets\]/);
    assert.match(shown, /Talk:\n {2}remark-[0-9a-f]+ \(draft-[0-9a-f]+, business:P1\) {2}Warmer words rarely move payment; the plan does\./);
    assert.doesNotMatch(shown, /\(ana\)|\(ben\)|\(cas\)/, 'no names on estimates before the forecast is scored');
    assert.match(shown, /Next: Waiting for cas at Re-estimate\. To go on without them: harness close round-1/);
    assert.match(run('close', 'round-1').out, /^round-1 is at Waiting for the answer\. The team goes ahead with draft-[0-9a-f]+\. It had the most votes, and the team gives it 60% against 50% for the draft drawn at random\.$/m);
    shown = run('meeting', 'round-1').out;
    assert.match(shown, /The team's answer: draft-[0-9a-f]+ 60% \(60% after round 1\); draft-[0-9a-f]+ 50% \(55% after round 1\)\./);
    assert.match(shown, /Decision: the team goes ahead with draft-[0-9a-f]+, at 60%\. .*exp-1, "Guided first week"/);
    assert.match(run('meetings').out, /^round-1 +Waiting for the answer test design: .* → goes ahead at 60%: experiment exp-1$/m);
    assert.match(run('close', 'round-1').err, /isn't waiting for anyone/);

    /* A spending meeting the owner cancels; one that waits for the owner, then is scored; one the owner turns down. */
    reopen(h => h.spend.request('ana', { amount: 10, purpose: 'Search ads', serves: ['business:P2'] }));
    assert.match(run('cancel', 'round-2', '--note', 'Not this week.').out, /^round-2 is cancelled\.$/m);
    reopen(h => { h.spend.request('cas', { amount: 12, purpose: 'Search ads', serves: ['business:P2'] }); meet(h, 'spend', '', { p: 70 }); });
    assert.match(run('status').out, /Waiting for you \(1\):\n {2}approval-1 {2}spend +Spend 12 EUR for one day: Search ads\. The team's meeting \(round-3\) picked it\. {2}\(team\)/);
    assert.doesNotMatch(run('status').out, /Forecasts only you can score/, 'nothing to score before the money is spent');
    assert.match(run('resolve', 'round-3', 'yes').err, /round-3 can’t be scored yet: the spending waits for your answer \(approval-1\)\. Score it once the money is spent\./);
    assert.equal(run('approve', 'approval-1').code, 0);
    assert.match(run('status').out, /Forecasts only you can score \(1\):\n {2}round-3 +What should the team spend money on today\? {2}harness resolve round-3 yes\|no/);
    assert.match(run('resolve', 'round-3', 'maybe').err, /harness resolve <meeting-id> yes\|no/);
    assert.match(run('resolve', 'round-3', 'yes').out, /^round-3 scored: yes\.$/m);
    reopen(h => { h.spend.request('ben', { amount: 9, purpose: 'More search ads', serves: ['business:P2'] }); meet(h, 'spend', '', { p: 70 }); });
    assert.equal(run('reject', 'approval-2', '--note', 'Not now.').code, 0);
    assert.match(run('meeting', 'round-4').out, /^round-4 {2}Cancelled {2}spending\n[\s\S]*Note: The owner said no, so the money was never spent: there is nothing to score\./);

    assert.match(run('cap', '0').out, /^The team is capped at level 0: it acts at level 0, New\.$/m);
    assert.match(run('status').out, /The team: level 0 New \(cap 0\)/);
    assert.match(run('cap', 'none').out, /^The team has no cap: it acts at level 0, New\.$/m);
    assert.match(run('cap', 'x').err, /harness cap <level\|none>/);
    assert.match(run('agent', 'cap', 'ana', '1').err, /Agents have no level of their own: the team earns one\./);
    assert.equal(run('report', '--out', 'report.html').code, 0);
    const html = fs.readFileSync(path.join(dir, 'report.html'), 'utf8');
    assert.match(html, /<h2>Meetings<\/h2>/);
    assert.doesNotMatch(html.slice(html.indexOf('<h2>Meetings</h2>'), html.indexOf('<h2>Findings')), />(ana|ben|cas)</, 'the report shows no names on open meetings');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
