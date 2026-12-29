/* What people need, outside the app: on the owner's command line and report, in the agents' tools, at a pit stop and in
   the project documents. What people said goes before what the team thought, and a guess is called a guess. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ROOT, workspace, meet, makes, version } from './helpers.js';
import { HOUSES, NURSES, SQUARE, beach, group } from './groups.js';
import { CASES } from './document-cases.js';
import { blocksOf } from './document-rules.js';
import { standingOf } from '../src/beachhead.js';
import { NEED, NEED_KNOWN, TALK, sureOf } from '../src/needs.js';
import { givesName, needName, needSure } from '../src/document-words.js';
import { Harness, OWNER } from '../src/harness.js';
import { createServer } from '../src/mcp.js';
import { renderReport } from '../src/report.js';

const NEEDS = group(SQUARE).need, TWICE = 'They walk to the shop twice, with two children', SAID = 'It’s the second trip that I hate';
const DID = { 0: { asked: 10, yes: 6 }, 1: { asked: 10, yes: 2 }, 2: { asked: 10, yes: 1 } };

test('the owner’s command line: what they need, what to ask first, and what the owner found out', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-needs-')), db = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  try {
    /* It is in the method and in the help, with whose ideas they are. */
    const how = run('beachhead').out;
    assert.match(how, /\nWhat they need, from every side\. Write it without thinking of what you make, and as if one of them says it:\n- what they want to get done \(job\): /);
    assert.match(how, /What people need, and what you give for it, comes from Value Proposition Design \(2014\) and Business Model Generation \(2010\), by Alexander Osterwalder, Yves Pigneur and others\./);
    assert.deepEqual(Object.keys(JSON.parse(run('beachhead', '--json').out).need), Object.keys(NEED));
    assert.match(run('help').out, /\n {2}harness made needs <id> <group> <side> heard\|seen\|wrong\|guess /);

    run('init', '--name', 'Meals');
    for (const a of ['ana', 'ben', 'cas']) run('agent', 'add', a, '--model', 'm');
    run('pve', 'import', path.join(ROOT, 'examples', 'business.pve.md'), '--id', 'business');
    run('workflow', 'use', 'beachhead-first');
    const inside = fn => { const h = new Harness({ path: db }); try { return fn(h); } finally { h.close(); } };
    inside(h => makes(h, 'beachhead'));

    /* While the owner asks people, how it goes now comes before the small step they are asked to take. */
    assert.match(run('made', 'use', 'made-1').out, /\nFirst ask them how it goes now: harness made needs made-1 <group>\nOnly then what to say to each of them: harness made made-1\n/);
    const read = run('made', 'needs', 'made-1', '1').out;
    assert.match(read, /^Parents on one school square, who all need this: to know at three o’clock what is for dinner tonight\.\n {2}job {5}What they want to get done: [^\n]+ \(still a guess\)\n {2}pain-1 {2}What bothers them most: [^\n]+ \(still a guess\)\n {10}What takes it away: the whole week is planned on Sunday, in ten minutes\n/);
    assert.match(read, /\n {2}pain-3 {2}What bothers them too: One of the children doesn’t eat it \(still a guess\)\n {10}The business leaves this one alone for now\n/);
    assert.match(read, /\nAsk them this first, because “[^”]+” is still a guess: “What did you do the last time this came up\?” When does it come up, how often, and who else has a say in it\?\nFill in what you found out: harness made needs made-1 1 job heard --said "what they said", or wrong --what "what it is instead"\n/);
    for (const x of TALK) assert.ok(read.includes(`\n- ${x}\n`), x);

    /* What the owner found out, in one line each. What doesn't fit is refused in words the owner can work with. */
    for (const [args, says] of [[['made-1', '1', 'job'], /harness made needs <id> <group> <side> guess\|heard\|seen\|wrong /], [['made-1', '1', 'job', 'maybe'], /guess\|heard\|seen\|wrong/], [['made-1', '9'], /They are numbered from 1 in: harness made made-1/], [['made-1', '1', 'price', 'heard'], /Say which side of the need you mean/],
      [['made-1', '1', 'pain-9', 'heard'], /pick from 1 to 3, or add a new one without a number/], [['made-1', '1', 'job', 'wrong'], /Say what they want to get done instead/], [['made-1', '1', 'gain', 'heard'], /Say what it is, the way they say it\. This is about: what they hope for\./], [[], /needs <id> <group> \[<side> heard\|seen\|wrong\|guess/]]) {
      const r = run('made', 'needs', ...args);
      assert.equal(r.code, 1, args.join(' '));
      assert.match(r.err, says, args.join(' '));
    }
    assert.match(run('made', 'needs', 'made-1', '2', 'job', 'seen', '--said', 'Four of them stood at the machine').out, /\n {2}job {5}What they want to get done: [^\n]+ \(you saw it: “Four of them stood at the machine”\)\n/);
    inside(h => h.made.asked(OWNER, 'made-1', DID));
    assert.match(run('status').out, /\n {2}Ask them this first about what they need: “What did you do the last time this came up\?” [^\n]+ When you know: harness made needs made-1 1 job heard --said "what they said"\n/);
    assert.match(run('beachhead').out, /\nThey all need this: to know at three o’clock what is for dinner tonight\.\n {2}job {5}What they want to get done: /);

    /* Something else than the team thought: what was made for it is made again, and the command line names it. */
    const [offer, page] = inside(h => { const o = makes(h, 'offer'); h.made.use(OWNER, o.id); return [o.id, makes(h, 'pages').id]; });
    assert.doesNotMatch(run('made', 'needs', 'made-1', '1', 'job', 'heard', '--said', 'At six, or nobody eats').out, /The team makes again/);
    const other = run('made', 'needs', 'made-1', '1', 'pain-1', 'wrong', '--what', TWICE, '--said', SAID).out;
    assert.ok(other.includes(`\n  pain-1  What bothers them most: ${TWICE} (they said so: “${SAID}”)\n          What takes it away has to come from what the team makes next\n`), other);
    assert.match(other, new RegExp(`\\nThe team makes again what it made on that guess: ${offer} “The offer” and ${page} “The pages”\\.\\n$`));
    assert.doesNotMatch(run('made', 'needs', 'made-1', '1', 'gain', 'heard', '--what', 'That everybody eats it').out, /The team makes again/, 'said once');
    assert.match(run('made', 'needs', 'made-1', '1', 'gain-3', 'heard', '--first').out, /\n {2}gain-1 {2}What they hope for most: That everybody eats it \(they said so\)\n/);
    assert.match(run('status').out, new RegExp(`the team makes it again, because “${SQUARE}” need something else than it thought\\.`));
    const json = JSON.parse(run('made', 'needs', 'made-1', '--json').out);
    assert.deepEqual([json.group, json.need.pains[0].was.what, json.ask.side], [SQUARE, NEEDS.pains[0].what, 'pain-2'], 'without a number it is the group the team captures now');

    /* Out to an editor and back: what the team wrote is in the file, and what people said stays with the group. */
    run('made', 'export', 'made-1', '--out', 'groups.md');
    const text = fs.readFileSync(path.join(dir, 'groups.md'), 'utf8');
    assert.ok(text.includes(`\n- what they want to get done: ${NEEDS.job}\n- what bothers them: ${NEEDS.pains[0].what} | ${NEEDS.pains[0].answer}\n`), text.slice(-3000));
    const back = JSON.parse(run('made', 'write', 'beachhead', 'groups.md', '--json').out), was = JSON.parse(run('made', 'made-1', '--json').out);
    assert.deepEqual(back.beach.groups.map(g => g.need), was.beach.groups.map(g => g.need));
    assert.deepEqual([back.needs[0].pains[0].what, back.needs[1].job.known], [TWICE, 'seen']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the agents’ tools: how to look at a need, and what these people said about it', async () => {
  const { h } = workspace(), clients = {};
  h.workflow.use(OWNER, 'beachhead-first');
  for (const a of ['ana', 'ben']) {
    const [mine, theirs] = InMemoryTransport.createLinkedPair();
    await createServer(h, a).connect(theirs);
    clients[a] = new Client({ name: a, version: '1.0.0' });
    await clients[a].connect(mine);
  }
  const call = async (who, name, args = {}) => { const r = await clients[who].callTool({ name, arguments: args }); return { error: !!r.isError, text: r.content[0].text }; };
  try {
    assert.match((await call('ana', 'beachhead')).text, /What they need, from every side\./);
    /* A draft says what they need, from every side, and what takes away the worst of it. */
    const draft = need => call('ana', 'make_draft', { step: 'beachhead', ...version(h, 'beachhead', { beach: beach({ groups: [group(SQUARE, { need }), group(NURSES)] }) }) });
    for (const [need, says] of [[undefined, /need/], [{ ...NEEDS, pains: [] }, /need/], [{ ...NEEDS, pains: [{ what: NEEDS.pains[0].what }] }, /^invalid: Say in need\.pains\[0\]\.answer what takes away what bothers “Parents on one school square” most/], [{ ...NEEDS, job: '' }, /^invalid: Say in need\.job what “Parents on one school square” want to get done/]]) {
      const r = await draft(need);
      assert.ok(r.error);
      assert.match(r.text, says);
    }
    const round = JSON.parse((await draft(NEEDS)).text).id;
    assert.ok(!(await call('ben', 'make_draft', { step: 'beachhead', ...version(h, 'beachhead', { title: 'The same people', beach: beach({ groups: [group(SQUARE), group(HOUSES)] }) }) })).error);
    h.meeting.pass('cas', round);
    /* Whoever votes reads all of it. */
    const votes = JSON.parse((await call('ben', 'meeting_get', { round })).text).drafts;
    assert.deepEqual(votes.map(d => d.draft.beach.groups.find(g => g.name === SQUARE).need.pains[0]), [NEEDS.pains[0], NEEDS.pains[0]]);

    const { work } = meet(h, 'make', 'beachhead', { p: 70, pick: 'ana' }).decision;
    h.made.use(OWNER, work.id);
    h.made.asked(OWNER, work.id, { 0: DID[0], 1: DID[1] });
    h.made.needs(OWNER, work.id, 0, 'pain-1', { known: 'wrong', text: TWICE, said: SAID });
    h.made.needs(OWNER, work.id, 1, 'job', { known: 'heard', said: 'Something warm, that is all' });
    const now = (await call('ben', 'beachhead')).text;
    assert.match(now, /What they want to get done: have dinner on the table at six [^(]+ \(still a guess\)\. What bothers them most: they walk to the shop twice, with two children \(they said so: “It’s the second trip that I hate”\)\. What takes it away has to come from what the team makes next\./);
    assert.match(now, /What people in other groups said about what they need, and what the owner saw: “Nurses on late shifts in one hospital”: What they want to get done: eat something warm [^(]+ \(they said so: “Something warm, that is all”\)/);
    const status = JSON.parse((await call('ana', 'status')).text);
    assert.ok(!('ask_first' in status.beachhead), 'an agent can’t ask them');
    /* Nobody but the owner fills in what people said. */
    const { tools } = await clients.ana.listTools();
    assert.ok(!tools.some(t => /needs/.test(t.name)));
  } finally { for (const c of Object.values(clients)) await c.close(); }
});

test('the owner’s report shows what they need next to what the business gives them', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'beachhead-first');
  const words = () => renderReport(h).replace(/<style>[^]*?<\/style>/g, '').replace(/<summary[^>]*>/g, '\n').replace(/<\/(?:p|li|h[1-4]|tr|summary|details|div)>/g, '\n').replace(/<\/t[dh]>/g, ' | ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s*\n\s*/g, '\n');
  assert.doesNotMatch(words(), /What they need/);
  const { id } = makes(h, 'beachhead');
  h.made.use(OWNER, id);
  assert.match(words(), /First ask each of them how it goes now, and only then for that step\. What to ask, and where to fill in what they said: harness made needs made-1 &lt;group&gt;/);
  h.made.asked(OWNER, id, DID);
  const rows = () => words().split('What they need |')[1].split('\n').slice(1);
  assert.deepEqual(rows().slice(0, 2), [`What they want to get done | ${NEEDS.job} | – | Still a guess |`, `What bothers them most | ${NEEDS.pains[0].what} | ${NEEDS.pains[0].answer} | Still a guess |`]);
  assert.match(words(), /Ask them this first about what they need: “What did you do the last time this came up\?” [^\n]+ Then: harness made needs made-1 1 job heard --said "…"/);
  h.made.needs(OWNER, id, 0, 'pain-1', { known: 'wrong', text: TWICE, said: SAID });
  h.made.needs(OWNER, id, 0, 'gain-2', { known: 'wrong' });
  assert.match(words(), new RegExp(`\\nWhat bothers them most \\| ${TWICE} \\| Nothing yet: it has to come from what the team makes next \\| They said so“${SAID}”\\n`));
  assert.match(words(), /\nThey don’t hope for this \| Nobody asks what is for dinner \| – \| It isn’t so \|/);
  /* What people said is theirs, and never markup. */
  h.made.needs(OWNER, id, 0, 'job', { known: 'heard', said: '<img src=x onerror=alert(1)>' });
  assert.ok(!renderReport(h).includes('<img src=x'));
  assert.doesNotMatch(words(), /undefined|\[object|NaN/);
  /* Once that group is captured it still says what they need, and there is nothing to ask them first any more. */
  assert.match(words(), /\nAsk them this first/);
  h.made.onward(OWNER, id);
  assert.ok(rows().length > 3);
  assert.doesNotMatch(words(), /Ask them this first/);
});

test('a pit stop keeps what was known then, and says what is still a guess', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'beachhead-first');
  const { id } = makes(h, 'beachhead'), line = f => h.pitstop.lines(f).innovation.find(x => x.includes(SQUARE));
  h.made.use(OWNER, id);
  h.made.asked(OWNER, id, DID);
  const then = h.pitstop.facts(), was = line(then);
  assert.match(was, /What they want to get done: [^(]+\(still a guess\)\. What bothers them most: [^(]+\(still a guess\)\. What they hope for most: [^(]+\(still a guess\)\./);
  clock.advance(1);
  h.made.needs(OWNER, id, 0, 'pain-1', { known: 'wrong', text: TWICE, said: SAID });
  assert.equal(line(then), was, 'what a pit stop kept stays as it was');
  assert.match(line(h.pitstop.facts()), /What bothers them most: they walk to the shop twice, with two children \(they said so\)\./);
});

test('the project documents say what they need and how anybody knows it, in both languages', () => {
  const read = (h, kind) => h.documents.read(h.documents.latest(kind).id), flat = s => s.replace(/\u00a0/g, ' '), all = d => flat(JSON.stringify(d));
  const need = (d, lang) => blocksOf(d).filter(b => b.type === 'facts').flatMap(b => b.rows).filter(([k]) => k === (lang === 'nl' ? 'Hun behoefte, van alle kanten' : 'Their need, from every side')).map(([, v]) => flat(v).split('\n'))[0];
  for (const lang of ['en', 'nl']) {
    const nl = lang === 'nl', fruit = CASES.fruit(lang), heard = CASES.heard(lang);
    const said = [[needName('job', lang), NEEDS.job, 'heard'], [needName('pain', lang), TWICE, 'heard'], [needName('gain', lang), NEEDS.gains[0].what, 'seen']].map(([name, what, known]) => `${name}: “${what}” (${needSure(known, lang)})`);
    for (const kind of ['plan', 'design', 'progress', 'evaluation', 'final']) assert.deepEqual(need(read(heard, kind), lang), said, `${lang} ${kind}`);
    assert.ok(need(read(fruit, 'final'), lang).every(x => x.endsWith(`(${needSure('guess', lang)})`)), 'what nobody asked is called a guess');
    /* As long as it is a guess, the owner has something to ask. */
    const ask = nl ? `Vraagt de mensen in “${SQUARE}” wat ze de laatste keer deden, en wat daar het vervelendst aan was` : `Asks the people in “${SQUARE}” what they did the last time it came up, and what was the worst part of it`;
    assert.ok(all(read(fruit, 'evaluation')).includes(ask));
    assert.ok(!all(read(heard, 'evaluation')).includes(ask));
    /* Where the groups are all there is, each is written out in full, with what the business gives them. */
    const full = all(read(CASES.alone1(lang), 'design')), pain = NEEDS.pains[0];
    assert.ok(full.includes(`${needName('pains', lang)}: ${pain.what} (${givesName('pains', lang)}: ${pain.answer})`), lang);
    /* What nobody knows isn't filled in: one side, or nothing at all. */
    assert.deepEqual(need(read(CASES.oneside(lang), 'progress'), lang), [`${needName('job', lang)}: “Eat with somebody else twice a week” (${needSure('heard', lang)})`]);
    assert.equal(need(read(CASES.hunches(lang), 'progress'), lang), undefined);
  }
  for (const side of ['job', 'pain', 'gain', 'pains', 'gains']) assert.notEqual(needName(side, 'nl'), needName(side, 'en'));
  for (const known of Object.keys(NEED_KNOWN).filter(k => k !== 'wrong')) assert.notEqual(needSure(known, 'nl'), needSure(known, 'en'));
  assert.equal(sureOf(standingOf(CASES.heard('en').made.beach())[0].need), 'known');
});
