/* What can be lost, outside the app: on the owner's command line and report, in the agents' tools and in the project
   documents. With little to lose real people decide, with much the owner does, and everywhere it says which of the two it is. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ROOT, workspace, makes, meet, sheet, testSpec, version } from './helpers.js';
import { canLose, small } from './stakes.js';
import { CASES } from './document-cases.js';
import { blocksOf } from './document-rules.js';
import { Harness, OWNER } from '../src/harness.js';
import { createServer } from '../src/mcp.js';
import { renderReport } from '../src/report.js';

const TEAM3 = ['ana', 'ben', 'cas'], WEEK = 'The whole week', LIST = 'Only the list', YEAR = 'A year ahead';
const YEARS = { undo: '', worst: 'People paid for a year and we can’t give it back.', smaller: 'Nobody pays a year ahead for a week.' };
const letter = (h, title) => [...h.tries.get('try-1').versions, ...h.tries.get('try-1').held].find(v => v.draft.title === title).id;
/** Three offers: two with little to lose, and one that can't be undone. */
const three = h => meet(h, 'make', 'offer', { drafts: { ana: version(h, 'offer', { title: WEEK, stakes: small({ money: 10 }) }), ben: version(h, 'offer', { title: LIST, stakes: small() }), cas: version(h, 'offer', { title: YEAR, stakes: small(YEARS) }) } });

/** A folder with a business in it, for the command line: run gives what a command says, inside opens the same business here. */
function folder(work) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-stakes-')), db = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const inside = fn => { const h = new Harness({ path: db }); try { return fn(h); } finally { h.close(); } };
  try {
    run('init', '--name', 'Meals');
    for (const a of TEAM3) run('agent', 'add', a, '--model', 'm');
    work({ run, inside, refused: (says, ...args) => { const r = run(...args); assert.equal(r.code, 1, args.join(' ')); assert.match(r.err, says, args.join(' ')); } });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const plan = run => run('pve', 'import', path.join(ROOT, 'examples', 'business.pve.md'), '--id', 'business');

test('the owner’s command line: what they can miss, versions side by side, a second time, and what it taught', () => folder(({ run, inside, refused }) => {
  /* The rule is in the method and in the help, with whose idea it is. */
  const how = run('stakes').out;
  assert.match(how, /^What can be lost says who decides\. It is part of every step, and not a step of its own\.\n/);
  assert.match(how, /\n1\. You know the most it can cost, .+\n2\. It can be undone\.\n3\. The loss is yours, .+\n4\. It shows within 14 days what it did\.\n/);
  assert.match(how, /It comes from Antifragile \(2012\) and Skin in the Game \(2018\), by Nassim Nicholas Taleb\. The words and the rules here are our own\./);
  assert.match(run('help').out, /\n {2}harness stakes [^\n]+[^]*\n {2}harness try /);

  refused(/There is no business PvE yet/, 'stakes', '200');
  plan(run);
  run('workflow', 'use', 'new-business');
  assert.match(run('stakes').out, /You haven’t said yet what you can afford to lose on trying things out, so everything is decided beforehand\./);
  for (const x of ['lots', '-5']) refused(/0 is a fine amount\./, 'stakes', x);
  assert.match(run('stakes', '200', '--hours', '4').out, /^The PvE business says it now, in version 2\. €200 is left of the €200 that you can miss in all on trying things out\. Nothing is gone\. One try may cost at most €20\. You have 4 hours a week for it\.\n/);
  assert.match(run('pve', 'show', 'business').out, /to_lose <= 200[^]*try_hours <= 4/);
  assert.deepEqual(JSON.parse(run('stakes', '--json').out).canMiss, { total: 200, ref: 'business:C3', most: 20, lost: 0, open: 0, left: 200, hours: 4 });

  inside(h => { makes(h, 'customers'); three(h); });
  const [week, list, year] = inside(h => [WEEK, LIST, YEAR].map(x => letter(h, x)));
  assert.match(run('status').out, /\nWaiting for you \(1\):\n {2}try-1 {3}show them {2}“The offer”\n {6}· 2 versions side by side: what people do decides\.\n/);
  assert.match(run('status').out, /\n {2}The offer {20}with real people \(try-1\)\n/);
  const one = run('try', 'try-1').out;
  assert.match(one, /\n {2}Show each one to other people, about as many for each\. Ten people is a start\.\n/);
  assert.match(one, /\n {2}Together they can cost at most €10 and 2 hours of your time\.\n/);
  assert.match(one, new RegExp(`\\nHeld back, because much can be lost:\\n {2}${year}\\. {3}“A year ahead”: It can’t be undone\\.\\n {7}Show it to people anyway: harness try try-1 let ${year}\\. When it goes wrong, that is your loss\\.\\n`));
  assert.match(run('try', 'try-1', year).out, /^\w\. A year ahead {2}\(held back\)\n[^]*\n {2}To undo it: {4}It can’t be undone\. {2}← much\n/);

  /* What people did, in one line for each version. What doesn't fit is refused in words the owner can work with. */
  refused(/--before says nothing here\. For try-1: harness try try-1 \w --shown 20 --did 6/, 'try', 'try-1', week, '--before', '4');
  refused(/--shown is a number\./, 'try', 'try-1', week, '--shown', 'x');
  refused(/More people did it than saw it, for version \w: 5 of 3\./, 'try', 'try-1', week, '--shown', '3', '--did', '5');
  refused(/Nothing was in use yet when try-1 began\./, 'try', 'try-1', 'now');
  refused(/try-1 has no version Z\. There are: A, B, C\./, 'try', 'try-1', 'Z');
  refused(/Nobody saw version A and version B yet\. Fill them in, or leave them out\./, 'try', 'try-1', 'done');
  assert.match(run('try', 'try-1', week, '--shown', '24', '--did', '9', '--cost', '6', '--saw', 'Two people asked for the shopping list only').out, new RegExp(`\\n {2}${week}\\. {3}“The whole week”: 9 of 24 people said yes, nothing came in and it cost €6\\n`));
  run('try', 'try-1', list, '--shown', '25', '--did', '2');
  const again = run('try', 'try-1', 'done').out;
  assert.match(again, /“The whole week” did best: 9 of 24 people said yes, nothing came in and it cost €6\. That can be luck, so it goes once more, with other people\./);
  assert.match(again, /\nThe first time:\n[^]*\nNow, with other people:\n/);
  run('try', 'try-1', week, '--shown', '30', '--did', '11');
  run('try', 'try-1', list, '--shown', '30', '--did', '3');
  const over = run('try', 'try-1', 'done').out;
  assert.match(over, /“The whole week” did it again with other people: 20 of 54 people said yes/);
  assert.match(over, /Nobody was looking for this: Two people asked for the shopping list only\./);
  assert.match(over, /\nRead it: harness made made-2\n$/);
  assert.equal(run('try').out, 'Nothing is with real people now.\n');
  assert.match(run('made', 'made-2').out, /^made-2 {3}The offer: “The whole week” {2}in use\n[^]*Real people decided for it, in two goes: 20 of 54 people said yes/);
  assert.match(run('stakes').out, /€194 is left of the €200 that you can miss in all on trying things out\. €6 is gone\./);
  /* Afterwards the agents say what it taught them, and the step itself is done already. */
  assert.match(run('meetings').out, /round-\d+ +What it taught +version of what the step makes: What does the team make in “The offer”\? {2}→ real people decided: made made-2\n/);
  assert.match(run('workflow').out, /\n {2}2\. {2}offer {7}The offer: done\n/);
  inside(h => { const { id } = h.meeting.list(OWNER).at(-1); for (const [i, a] of TEAM3.entries()) h.meeting.talk(a, id, { remarks: i ? [] : ['People want less to decide, and not more dishes.'] }); });
  assert.match(run('try', 'try-1').out, /\nWhat it taught the team:\n.*People want less to decide, and not more dishes\.\n/);
}));

test('the owner’s command line: let one in, leave one out, stop them, ask for others, and next to what is in use', () => folder(({ run, inside, refused }) => {
  plan(run);
  run('workflow', 'use', 'new-business');
  run('stakes', '200');
  inside(h => { makes(h, 'customers'); three(h); });
  const [week, list, year] = inside(h => [WEEK, LIST, YEAR].map(x => letter(h, x)));
  assert.match(run('try', 'try-1', 'let', year).out, new RegExp(`\\n {2}${year}\\. {3}“A year ahead”: nothing filled in yet\\n`));
  assert.doesNotMatch(run('try', 'try-1').out, /Held back/);
  run('try', 'try-1', week, '--shown', '12', '--did', '1');
  assert.doesNotMatch(run('try', 'try-1', 'leave', week).out, /“The whole week”/, 'only what runs has to be filled in');
  refused(/try-1 is still with people\. Stop it first, and say what should be different\./, 'try', 'try-1', 'others', '--note', 'Shorter');
  const stopped = run('try', 'try-1', 'stop').out;
  assert.match(stopped, /You stopped it\./);
  assert.match(stopped, new RegExp(`\\n {2}${week}\\. {3}“The whole week”: 1 of 12 people said yes, and you left it out\\n`));
  assert.match(stopped, /\nTo have others made: harness try try-1 others --note "what should be different"\n/);
  assert.match(run('workflow').out, /\nNext: “The page”: /, 'without a word the team goes on without them');
  refused(/Say what should be different, so the team can make others\./, 'try', 'try-1', 'others');
  run('try', 'try-1', 'others', '--note', 'Shorter, and for one person');
  assert.match(run('workflow').out, /\nNext: “The offer”: the team makes others\. You asked for something else than try-1: Shorter, and for one person/);

  /* First they say what the ones before taught them, because somebody saw one. Then they make others. */
  inside(h => { const { id } = h.meeting.list(OWNER).at(-1); for (const a of TEAM3) h.meeting.talk(a, id, { remarks: [] }); });
  const m = inside(h => meet(h, 'make', 'offer', { drafts: { ana: version(h, 'offer', { title: 'For one person', stakes: small() }), ben: version(h, 'offer', { title: 'One dinner a week', stakes: small() }) } }));
  assert.equal(m.state, 'trying');
  const one = inside(h => h.tries.get('try-2').versions.find(v => v.draft.title === 'For one person').id);
  const used = run('try', 'try-2', 'use', one).out;
  assert.match(used, /You chose “For one person” before people had decided\./);
  assert.match(run('made').out, /“For one person” {2}in use/);
  assert.doesNotMatch(run('status').out, /undefined|null|NaN/);
}));

test('the agents’ tools: every draft says what can be lost, everybody looks for danger, and nobody but the owner fills in what people did', async () => {
  const { h } = workspace(), clients = {};
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  for (const a of ['ana', 'ben']) {
    const [mine, theirs] = InMemoryTransport.createLinkedPair();
    await createServer(h, a).connect(theirs);
    clients[a] = new Client({ name: a, version: '1.0.0' });
    await clients[a].connect(mine);
  }
  const call = async (who, name, args = {}) => { const r = await clients[who].callTool({ name, arguments: args }); return { error: !!r.isError, text: r.content[0].text }; };
  const draft = (who, title, stakes) => call(who, 'make_draft', { step: 'offer', ...version(h, 'offer', { title }), ...(stakes ? { stakes } : {}) });
  try {
    /* As long as the owner said nothing, no agent hears of it and none has to say it. */
    const before = JSON.parse((await call('ana', 'status')).text);
    assert.equal(before.canLose, undefined);
    assert.doesNotMatch(before.next, /danger/);

    canLose(h);
    const status = JSON.parse((await call('ana', 'status')).text);
    assert.deepEqual([status.canLose.inAll, status.canLose.mostForOne, status.canLose.ownerHoursAWeek], [200, 20, 8]);
    assert.match(status.canLose.alone, /needs nobody’s yes: it goes to real people, and what they do decides\./);
    const missing = await draft('ana', WEEK);
    assert.ok(missing.error);
    assert.match(missing.text, /^invalid: .*stakes/);
    const vague = await draft('ana', WEEK, { ...small(), worst: '' });
    assert.ok(vague.error);
    const high = await draft('ana', YEAR, small({ ...YEARS, smaller: undefined }));
    assert.match(high.text, /^invalid: The stakes of this draft are high\. It can’t be undone\. First make it smaller: /);
    const round = JSON.parse((await draft('ana', WEEK, small())).text).id;
    assert.ok(!(await draft('ben', LIST, small({ money: 10 }))).error);
    h.meeting.draft('cas', round, version(h, 'offer', { title: YEAR, stakes: small(YEARS) }));

    /* All drafts open without names, and every agent looks for danger in all of them. One who sees one is enough. */
    const open = JSON.parse((await call('ana', 'meeting_get', { round })).text);
    assert.equal(open.state, 'danger');
    assert.match(open.next, /meeting_danger/);
    assert.match(JSON.parse((await call('ana', 'status')).text).next, /Draft your own version, look for danger in all of them, vote, .*say afterwards what real people taught you\./);
    const theirs = open.drafts.find(d => d.draft.title === LIST).id;
    assert.match((await call('ana', 'meeting_danger', { round, dangers: [{ item: theirs, which: 'dull', what: 'It is dull' }] })).text, /dull|which/i);
    assert.ok(!(await call('ana', 'meeting_danger', { round, dangers: [{ item: theirs, which: 'whose', what: 'Children with an allergy eat what the list says' }] })).error);
    assert.ok(!(await call('ben', 'meeting_danger', { round, dangers: [] })).error);
    h.meeting.danger('cas', round, {});
    const now = JSON.parse((await call('ben', 'meeting_get', { round })).text), by = title => now.drafts.find(d => d.draft.title === title);
    assert.deepEqual([now.state, by(WEEK).stakes, by(LIST).stakes, by(YEAR).stakes], ['trying', 'small', 'high', 'high']);
    assert.match(by(LIST).because.join(' '), /One of the team sees a danger: Children with an allergy eat what the list says\./);
    assert.deepEqual(h.tries.get('try-1').versions.map(v => v.draft.title), [WEEK]);

    /* What people did is the owner's to fill in: no tool does it, and none lets one in, leaves one out or chooses. */
    const { tools } = await clients.ana.listTools();
    assert.ok(tools.some(t => t.name === 'meeting_danger'));
    assert.ok(!tools.some(t => /^try|stakes|fill|choose/.test(t.name)), tools.map(t => t.name).join(' '));
    for (const act of ['fill', 'use', 'leave', 'letIn', 'stop', 'again', 'canMiss']) assert.throws(() => h.tries[act]('ana', ...(act === 'canMiss' ? [{ money: 5 }] : act === 'fill' ? ['try-1', {}] : ['try-1', 'A', 'Other ones'])), /[Oo]nly the owner/, act);
    for (const [shown, did] of [[20, 7], [22, 6]]) h.tries.fill(OWNER, 'try-1', { A: { shown, did } }, { done: true });

    /* Then the same meeting asks each agent what it taught them, with what happened in it. */
    const after = JSON.parse((await call('ben', 'meeting_get', { round })).text);
    assert.equal(after.state, 'learn');
    assert.match(after.happened.join(' '), /13 of 42 people said yes/);
    assert.ok(!(await call('ben', 'meeting_talk', { round, remarks: [{ text: 'A whole week is not too much to ask.' }] })).error);
    for (const a of ['ana', 'cas']) h.meeting.talk(a, round, { remarks: [] });
    assert.deepEqual(JSON.parse((await call('ana', 'meeting_get', { round })).text).taught.map(x => x.text), ['A whole week is not too much to ask.']);
    const { tried } = JSON.parse((await call('ana', 'status')).text);
    assert.match(tried[0], /^The offer \(try-1\): “The whole week”.+What it taught, by the team: A whole week is not too much to ask\. Not tried yet: /, 'and every next step knows it');
    for (const x of ['“A year ahead”', '“Only the list”, held back because of a danger: Children with an allergy eat what the list says']) assert.ok(tried[0].split('Not tried yet: ')[1].includes(x), tried[0]);
  } finally { for (const c of Object.values(clients)) await c.close(); }
});

test('the agents’ tools: a test and money say what can be lost too', async () => {
  const { h } = workspace(), [mine, theirs] = InMemoryTransport.createLinkedPair();
  h.workflow.use(OWNER, 'quick-tests');
  canLose(h);
  await createServer(h, 'ana').connect(theirs);
  const client = new Client({ name: 'ana', version: '1.0.0' });
  await client.connect(mine);
  const call = async (name, args) => { const r = await client.callTool({ name, arguments: args }); return { error: !!r.isError, text: r.content[0].text }; };
  try {
    const { variants, ...design } = testSpec();
    assert.match((await call('experiment_design', { ...design, versions: variants })).text, /^invalid: .*stakes/);
    const drafted = await call('experiment_design', { ...design, versions: variants, stakes: small() });
    assert.ok(!drafted.error, drafted.text);
    const spend = { amount: 5, purpose: 'A note on the board of the sports club', serves: ['business:P1'] };
    assert.match((await call('spend_request', spend)).text, /^invalid: .*stakes/);
    const r = await call('spend_request', { ...spend, stakes: small({ money: 0, undo: 'Stop paying for it.' }) });
    assert.ok(!r.error, r.text);
    const { drafts } = h.meeting.get(JSON.parse(r.text).id);
    assert.equal((Array.isArray(drafts) ? drafts : Object.values(drafts))[0].draft.stakes.money, 5, 'the amount is the least that can be lost');
  } finally { await client.close(); }
});

const words = h => renderReport(h).replace(/<style>[^]*?<\/style>/g, '').replace(/<summary[^>]*>/g, '\n').replace(/<\/(?:p|li|h[1-4]|tr|summary|details|div)>/g, '\n').replace(/<\/t[dh]>/g, ' | ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s*\n\s*/g, '\n');
const part = (h, title) => words(h).split(`\n${title}\n`)[1].split(/\n(?:Waiting for you|What can be lost|The workflow|Project documents|The team|Experiments|Meetings)\n/)[0];

test('the owner’s report: what is with people now, what the owner can miss, and what trying taught', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  assert.match(part(h, 'What can be lost'), /^You haven’t said yet what you can afford to lose on trying things out, so everything is decided beforehand\.\nSay it with harness stakes <amount> --hours <a week>\. 0 is a fine amount: .+ Until then everything goes on as it does now\.$/);
  assert.doesNotMatch(words(h), /Alone, the team may try/);
  canLose(h);
  three(h);
  const [week, list, year] = [WEEK, LIST, YEAR].map(x => letter(h, x));
  const wait = part(h, 'Waiting for you');
  assert.match(wait, /^to fill inThe offer try-1\n2 versions side by side: what people do decides\.\nShow each one to other people, about as many for each\. Ten people is a start\.\n/);
  assert.match(wait, new RegExp(`\\n${week} \\| “The whole week” \\| nothing filled in yet \\| €10 and 60 minutes \\|\\n`));
  assert.match(wait, new RegExp(`\\n“A year ahead”: It can’t be undone\\. Show it to people anyway: harness try try-1 let ${year}\\. When it goes wrong, that is your loss\\.\\n`));
  assert.match(words(h), /Alone, the team may try with real people what has little to lose, at most €20 at a time\./);
  assert.match(part(h, 'The workflow'), /\nwith real peopleThe offer offer\n[^\n]+With little to lose real people decide, and with much you do\.\n/);
  assert.match(part(h, 'Meetings'), /With real peopleWhat does the team make in “The offer”\? round-\d\nversion of what the step makes · 3 drafts · with real people: try-1\n/);

  h.tries.fill(OWNER, 'try-1', { [week]: { shown: 24, did: 9, cost: 6, saw: '<img src=x onerror=alert(1)>' }, [list]: { shown: 25, did: 2 } }, { done: true });
  assert.match(part(h, 'Waiting for you'), new RegExp(`\\n${week} \\| “The whole week”The first time: 9 of 24 people said yes\\n\\| nothing filled in yet \\|`));
  clock.advance(1);
  const { end } = h.tries.fill(OWNER, 'try-1', { [week]: { shown: 30, did: 11 }, [list]: { shown: 30, did: 3 } }, { done: true });
  assert.equal(end.how, 'held');
  for (const [i, a] of TEAM3.entries()) h.meeting.talk(a, h.tries.get('try-1').round, { remarks: i ? [] : ['Less to decide is worth more than more dishes.'] });
  const lost = part(h, 'What can be lost');
  assert.match(lost, /^€194 is left of the €200 that you can miss in all on trying things out\. €6 is gone\./);
  assert.match(lost, /\n2 versions went to real people, side by side\. One was good enough to keep: “The whole week”\.\n/);
  assert.match(lost, /\nThe offer try-1 2027-01-\d\d\n“The whole week” did it again with other people: 20 of 54 people said yes[^\n]+ The team works from it now\.\n/);
  assert.match(lost, /\nWhat it taught the team\nLess to decide is worth more than more dishes\.$/);
  assert.ok(!renderReport(h).includes('<img src=x'), 'what people said is never markup');
  assert.doesNotMatch(words(h), /undefined|\[object|NaN|\bnull\b/);
});

test('the owner’s report: with much to lose, the four answers and what happens when it goes wrong', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  canLose(h);
  const high = title => version(h, 'offer', { title, stakes: small({ ...YEARS, whose: 'customers' }) });
  meet(h, 'make', 'offer', { p: 70, drafts: { ana: high(YEAR), ben: high('Two years ahead') } });
  const [a] = h.approvals.list({ status: 'pending' });
  assert.equal(a.type, 'made');
  const wait = part(h, 'Waiting for you');
  assert.match(wait, /\nToo much can be lost with this for the team to decide it alone\. It can’t be undone\. When it goes wrong, your customers pay for it\.\nWhen it goes wrong: People paid for a year and we can’t give it back\.\nWhy nothing smaller would show it: Nobody pays a year ahead for a week\.\n/);
  assert.match(wait, /\nTo undo it \| It can’t be undone\. much \|\nWhose loss \| Your customers’ much \|\nIt shows \| Within 7 days \|\n/);
});

test('the project documents say what can be lost and what trying taught, in both languages', () => {
  const read = (h, kind) => h.documents.read(h.documents.latest(kind).id), kinds = h => [...new Set(h.documents.all().map(d => d.kind))], flat = d => JSON.stringify(d).replace(/\u00a0/g, ' ');
  for (const [lang, chapter, little, plan, risk, kept, gone] of [
    ['en', 'What can be lost', 'Little can be lost with it, so nobody has to know beforehand what works.', 'At most €200 in all, and 6 hours of the owner’s time a week. One try may cost at most €20', 'The best one goes once more, with other people. It only stays when it does better again.',
      '2 versions went to real people, side by side. One was good enough to keep: “The whole week”. €16 is gone of the €200 that the owner can miss.', 'The team can’t go over it. €16 is gone so far'],
    ['nl', 'Wat er te verliezen valt', 'Er valt met de test weinig te verliezen, dus hoeft niemand vooraf te weten wat werkt.', 'Hoogstens € 200 in totaal, en 6 uur per week van de opdrachtgever. Eén poging mag hoogstens € 20 kosten', '',
      '2 versies gingen naar echte mensen, naast elkaar. Eén was goed genoeg om te houden: “The whole week”. Van de € 200 die de opdrachtgever kan missen, is € 16 weg.', 'Het team kan er niet overheen. Tot nu toe is € 16 weg'],
  ]) {
    /* The plan says what the owner can miss and that luck is no reason to keep something. The test report before it starts has the four answers. */
    const h = CASES.tries(lang), first = flat(read(h, 'plan'));
    for (const x of [plan, risk]) assert.ok(first.includes(x), `${lang}: ${x}`);
    const part = read(h, 'design').parts.find(p => p.heading === chapter);
    assert.equal(part.blocks[0].text, little);
    assert.equal(blocksOf({ parts: [part] }).find(b => b.type === 'facts').rows.length, 5);
    /* What came of it is told to whoever orders the work, next to what it cost. */
    const over = CASES.chose(lang), all = kinds(over).map(k => flat(read(over, k))).join('\n');
    for (const x of [kept, gone]) assert.ok(all.includes(x), `${lang}: ${x}`);
    /* A business whose owner never said it has nothing of this in its documents. */
    const old = CASES.fruit(lang), before = kinds(old).map(k => flat(read(old, k))).join('\n');
    for (const x of [chapter, plan, lang === 'nl' ? 'uitproberen' : 'rying things out']) assert.ok(!before.includes(x), `${lang}: ${x}`);
  }
});

test('ideas next to each other on the command line: what was agreed beforehand decides about each', () => folder(({ run, inside, refused }) => {
  plan(run);
  run('workflow', 'use', 'zero');
  assert.match(run('stakes', '0', '--hours', '4').out, /Trying things out may cost no money, so only what is free is tried\. You decide on the rest\. You have 4 hours a week for it\./);
  const idea = (h, title) => version(h, 'leverage', { title, sheet: sheet(), stakes: small() });
  inside(h => meet(h, 'make', 'leverage', { drafts: { ana: idea(h, 'In the order of the shop'), ben: idea(h, 'One pan for the week') } }));
  assert.match(run('try').out, /^try-1 {4}The leverage map: 2 ideas side by side: what you measure decides\.\n$/);
  assert.match(run('try', 'try-1').out, /\n {2}For A and B, measure .+, before and after\. It has to go (up|down) by at least 10%\.\n/);
  refused(/--shown says nothing here\. For try-1: harness try try-1 A --before 40 --after 31/, 'try', 'try-1', 'A', '--shown', '4');
  refused(/Fill in what you measured after the change/, 'try', 'try-1', 'A', '--before', '40');
  run('try', 'try-1', 'A', '--before', '40', '--after', '20');
  run('try', 'try-1', 'B', '--before', '40', '--after', '39');
  assert.match(run('try', 'try-1', 'done').out, /” works\. From 40 to 20: 50% less\. It holds, because it had to go down by at least 10%\. The team works from it now\./);
  assert.match(run('status').out, /\n {2}The leverage map {13}done, made-1\n/, 'the agents still say what it taught them, but it is decided');
}));
