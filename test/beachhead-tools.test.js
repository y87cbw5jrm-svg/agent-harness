/* The lowest hanging fruit outside the app: on the owner's command line and report, in the agents' tools, at a pit
   stop and in the project documents. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ROOT, workspace, meet, makes, version } from './helpers.js';
import { HOUSES, NEXT, NURSES, SQUARE, after, beach, group } from './groups.js';
import { CASES } from './document-cases.js';
import { blocksOf } from './document-rules.js';
import { BEACH_PARTS, BEACH_SIDES, SIGNS, STAGES } from '../src/beachhead.js';
import { askedName, markName, partName, signName, stageAsk, stageName } from '../src/document-words.js';
import { Harness, OWNER } from '../src/harness.js';
import { createServer } from '../src/mcp.js';
import { renderReport } from '../src/report.js';
import { madeView } from '../app/words.js';

/** A business whose first step is the lowest hanging fruit, with the three groups waiting for the owner's yes. */
const found = h => meet(h, 'make', 'beachhead', { drafts: { ana: version(h, 'beachhead', { title: 'The school square first' }), ben: version(h, 'beachhead', { title: 'The hospital first', beach: beach({ groups: [group(NURSES), group(HOUSES)] }) }) }, p: 70 }).decision.work.id;
const asked = { 0: { asked: 10, yes: 5 }, 1: { asked: 10, yes: 2, note: 'The kitchen closes at nine' }, 2: { asked: 10, yes: 1 } };

test('the owner’s command line: how to find them, whom to ask, what they did, and which group is won first', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-beachhead-')), db = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  try {
    /* How to find them needs no business yet, and says whose ideas these are. */
    const how = run('beachhead').out;
    assert.match(how, /^Which small group of people can this business win first, now and with what is there already, and who comes after them\?\n/);
    for (const s of Object.values(SIGNS)) assert.ok(how.includes(`, ${s.name.toLowerCase()}: ${s.ask}\n`), s.name);
    assert.match(how, /harness workflow use beachhead-first[^]*Zero to One, by Peter Thiel with Blake Masters \(2014\), in our own words\. The word beachhead is from Crossing the Chasm, by Geoffrey Moore \(1991\)\.\n$/);
    assert.deepEqual(Object.keys(JSON.parse(run('beachhead', '--json').out).signs), Object.keys(SIGNS));

    run('init', '--name', 'Meals');
    for (const a of ['ana', 'ben', 'cas']) run('agent', 'add', a, '--model', 'm');
    run('pve', 'import', path.join(ROOT, 'examples', 'business.pve.md'), '--id', 'business');
    assert.match(run('workflow', 'use', 'funnel').out, /\n {2}1\. +beachhead +Lowest hanging fruit: now\n[^]*\n {2}2\. +funnel +/, 'the marketing and sales funnel starts with it');
    assert.match(run('workflow', 'use', 'beachhead-first').out, /\n {2}1\. +beachhead +Lowest hanging fruit: now\n[^]*\n {2}2\. +offer +/);
    const h = new Harness({ path: db });
    found(h);
    h.close();

    /* It waits for the owner's yes, and says what the asking takes. */
    assert.match(run('status').out, /Ask a few people of each of 3 groups, for nothing: “The school square first” \(Lowest hanging fruit\) {2}\(team\)\n {6}· 3 groups, the lowest first: “Parents on one school square” \(hangs low\)[^\n]*\n {6}· You ask them yourself, one by one: about 3 hours of your time, and no money\./);
    const read = run('made', 'made-1').out;
    assert.match(read, /\nGroup 1: Parents on one school square\. Hangs low, the team thinks\. Ask 10 of them\n {2}Who exactly: [^\n]+\n {2}How many there are: About 40\. Counted at the gate on a Tuesday\n {2}They need it now: Yes\. /);
    assert.match(read, /\n {2}Who comes after them: Parents of the other schools in town: they know each other from sports; Grandparents who cook once a week\nGroup 2: /);
    assert.match(run('made', 'use', 'made-1').out, /^made-1 +Lowest hanging fruit: “The school square first” {2}you ask a few people\nAsk 10 of each group\. A group hangs low when at least 3 of them do this: leave an address and pick a day to start\.\n {2}1\. Parents on one school square: ask 10 of them\n/);

    /* What people did. What isn't clear is refused in words the owner can work with. */
    for (const [args, says] of [[['made-1', '1'], /harness made asked <id> <group> --asked 10 --yes 4/], [['made-1', '9', '--asked', '3'], /pick from 1 to 3/], [['made-1', '1', '--asked', 'many'], /--asked is a number/], [['made-1', '1', '--asked', '3', '--yes', '4'], /More people did it \(4\) than you asked \(3\) in “Parents on one school square”/], [['made-1', '--asked', '3'], /pick from 1 to 3/]]) {
      const r = run('made', 'asked', ...args);
      assert.equal(r.code, 1, args.join(' '));
      assert.match(r.err, says, args.join(' '));
    }
    assert.match(run('status').out, /\nWaiting for you \(1\):\n {2}made-1 +ask them +“The school square first”\n[^]*\n {6}· 1\. Parents on one school square: ask 10 of them\n[^]*harness made asked made-1 <group> /, 'the asking stands under what waits for the owner');
    assert.match(run('made', 'asked', 'made-1', '1', '--asked', '10', '--yes', '5').out, /\n {2}1\. Parents on one school square: 5 of 10 did it\. That is enough: it had to be 3\n {2}2\. Nurses on late shifts in one hospital: ask 10 of them\n/);
    run('made', 'asked', 'made-1', '2', '--asked', '10', '--yes', '2', '--note', 'The kitchen closes at nine');
    const landed = run('made', 'asked', 'made-1', '3', '--asked', '10', '--yes', '1').out;
    assert.match(landed, /^made-1 +Lowest hanging fruit: “The school square first” {2}you win “Parents on one school square” first\nThe beachhead is “Parents on one school square”: 5 of 10 did it\./);
    assert.match(landed, /\nNobody pays yet\. Win the first one by hand\./);
    assert.match(run('workflow').out, /\n {6}made-1 “The school square first”, you win “Parents on one school square” first\n {2}2\. +offer +The offer: now\n/);
    assert.match(run('status').out, /\nThe group you win first: “Parents on one school square”, about 40 people \(made-1\)\. Nobody pays yet, and it takes 10 to win this group\./);

    /* Out to an editor and back: nothing is lost on the way, not even what people did. */
    run('made', 'export', 'made-1', '--out', 'groups.md');
    const text = fs.readFileSync(path.join(dir, 'groups.md'), 'utf8'), was = JSON.parse(run('made', 'made-1', '--json').out);
    assert.match(text, /\n## The groups\n\n- what counts: Leave an address and pick a day to start\n- you ask: 10\n- it takes: 3\n- minutes: 180\n\n?- group: Parents on one school square \| 40 \| Counted at the gate on a Tuesday\n/);
    const same = JSON.parse(run('made', 'write', 'beachhead', 'groups.md', '--json').out);
    assert.deepEqual([same.beach, same.focus.n], [was.beach, was.focus.n]);
    assert.deepEqual([same.counts[0].asked, same.counts[1].note], [10, 'The kitchen closes at nine']);
    assert.match(run('made', 'write', 'beachhead', 'groups.md').out, /you win “Parents on one school square” first, written by you/);
    fs.writeFileSync(path.join(dir, 'groups.md'), text.replace('- it takes: 3', '- it takes: 12'));
    assert.match(run('made', 'write', 'beachhead', 'groups.md').err, /a whole number from 1 to 10/, 'more people than are asked');

    /* Won: a quarter of them pay and it earned money. Then come the people next to them. */
    const won = run('made', 'asked', JSON.parse(run('beachhead', '--json').out).beachhead.id, '--asked', '20', '--yes', '14', '--paid', '10', '--in', '60', '--out', '12').out;
    assert.match(won, /“Parents on one school square” is won/);
    assert.match(won, /10 people pay, and it takes 10 to win this group\. It earned €48 so far\.\nThis group is won\. Go on to the people next to them, and take what worked along\.\nThe team looks for the people next to them\.\n$/);
    assert.match(run('beachhead').out, /\nWhere you stand:\n {2}Won +Parents on one school square, about 40 people: 10 pay\n {2}Next +Parents of the other schools in town\n/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the agents’ tools: how to find them, where each starts, and whom the team wins first', async () => {
  const { h } = workspace(), clients = {};
  h.workflow.use(OWNER, 'beachhead-first');
  for (const a of ['ana', 'ben']) {
    const [mine, theirs] = InMemoryTransport.createLinkedPair();
    await createServer(h, a).connect(theirs);
    clients[a] = new Client({ name: a, version: '1.0.0' });
    await clients[a].connect(mine);
  }
  const call = async (who, name, args = {}) => { const r = await clients[who].callTool({ name, arguments: args }); return { error: !!r.isError, text: r.content[0].text }; };
  const read = async who => (await call(who, 'beachhead')).text;
  try {
    assert.match(JSON.parse((await call('ana', 'status')).text).next, /“Lowest hanging fruit”: read beachhead, and then draft your version \(make_draft, step "beachhead"\)\./);
    const [ana, ben] = [await read('ana'), await read('ben')], sides = Object.values(BEACH_SIDES);
    assert.match(ana, /^Which small group of people can this business win first/);
    assert.ok(ana.includes(`Where you start this time: `), ana.slice(-600));
    const start = text => sides.findIndex(s => text.split('Where you start this time: ')[1].toLowerCase().includes(s.name.toLowerCase()));
    assert.ok(start(ana) >= 0 && start(ben) >= 0 && start(ana) !== start(ben), 'every agent looks somewhere else');

    /* What isn't a small group, or what costs money, is refused in words an agent can work with. */
    const draft = more => call('ana', 'make_draft', { step: 'beachhead', ...version(h, 'beachhead', more) });
    assert.match((await draft({ beach: undefined })).text, /^invalid: The lowest hanging fruit comes with its groups/);
    assert.ok((await draft({ beach: beach({ groups: [group(SQUARE, { size: 90000 }), group(NURSES)] }) })).error, 'a market is no small group');
    assert.match((await draft({ beach: beach({ yes: 'Say that they like it' }) })).text, /what people say, and that counts for nothing/);
    const paid = group(SQUARE);
    paid.signs.reach.why = 'An advert of €40 in the school paper';
    assert.match((await draft({ beach: beach({ groups: [paid, group(NURSES)] }) })).text, /^invalid: The owner reaches “Parents on one school square” for nothing, and signs\.reach\.why says “€40”/);
    const round = JSON.parse((await draft()).text);
    assert.match(round.question, /\?$/);
    assert.match(round.yours.draft.text, /Parents on one school square/);

    /* What people did decides, and every agent reads whom the team wins first now. */
    const { work } = meet(h, 'make', 'beachhead', { p: 70, agents: ['ben', 'cas'] }).decision;
    h.made.use(OWNER, work.id);
    h.made.asked(OWNER, work.id, asked);
    h.made.asked(OWNER, work.id, { 0: { asked: 20, yes: 9, paid: 4, in: 24, out: 5 } });
    const now = await read('ben');
    assert.match(now, /Parents on one school square[^]*4 people pay, and it takes 10 to win this group\. It earned €19 so far\./);
    assert.match(now, /The kitchen closes at nine/, 'also what the others said');
    assert.match(JSON.parse((await call('ana', 'status')).text).next, /offer/i);
    assert.match((await call('ana', 'made_get', { id: work.id })).text, /Parents on one school square/);
  } finally { for (const c of Object.values(clients)) await c.close(); }
});

test('the owner’s report: whom to ask, group by group, and how far the first group is', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'beachhead-first');
  assert.doesNotMatch(renderReport(h), /The group you win first/, 'nothing about a group there isn’t');
  const id = found(h), words = () => renderReport(h).replace(/<style>[^]*?<\/style>/g, '').replace(/<summary[^>]*>/g, '\n').replace(/<\/(?:p|li|h[1-4]|tr|summary|details|div)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s*\n\s*/g, '\n');
  assert.match(words(), /\n1\. Parents on one school square\. Hangs low, the team thinks\. Ask 10 of them\n/);
  h.made.use(OWNER, id);
  h.made.asked(OWNER, id, { 1: asked[1] });
  const asks = words();
  assert.match(asks, /to askThe school square first made-1\nAsk 10 of each group\. A group hangs low when at least 3 of them do this: leave an address and pick a day to start\.\n/);
  assert.match(asks, /\n2\. Nurses on late shifts in one hospital\. 2 of 10 did it\. That is too few: it had to be 3\n[^]*They said“The kitchen closes at nine”\n/);
  assert.match(asks, /harness made asked made-1 &lt;group&gt; --asked/);
  h.made.asked(OWNER, id, asked);
  assert.match(words(), /\nThe group you win first\n[^]*Parents on one school square[^]*Nobody pays yet, and it takes 10 to win this group/);
  clock.advance(8);
  assert.match(words(), /to countHow many of “Parents on one school square” pay now\? made-1\nIt is a week since you filled in the numbers\. harness made asked made-1 1 --asked/);
  h.made.asked(OWNER, id, { 0: { asked: 24, yes: 16, paid: 11, in: 66, out: 12 } });
  assert.match(words(), /\nThe group you win first\n[^]*It earned €54 so far/);
  assert.doesNotMatch(words(), /undefined|NaN|\[object/);
});

test('a pit stop holds the first group against the numbers, and keeps that as it was', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'beachhead-first');
  const said = f => h.pitstop.lines(f).innovation.find(x => x.includes(SQUARE));
  assert.equal(h.pitstop.facts().beach || null, null, 'without a group nothing about one');
  const id = found(h);
  h.made.use(OWNER, id);
  assert.equal(said(h.pitstop.facts()), undefined, 'not while the owner still asks');
  h.made.asked(OWNER, id, asked);
  h.made.asked(OWNER, id, { 0: { asked: 20, yes: 9, paid: 4, in: 24, out: 5 } });
  const then = h.pitstop.facts(), line = said(then);
  assert.match(line, /4 people pay, and it takes 10 to win this group\. It earned €19 so far\./);
  assert.ok(line.includes(STAGES[then.beach.stage][1].slice(0, 20)), line);
  /* The card in the app says it in a few words. */
  for (const step of ['offer', 'pages', 'test']) h.workflow.unplug(OWNER, step);
  assert.match(madeView(h, makes(h, 'pitstop').id).stop.business.small, /In “Parents on one school square”, 4 people pay, and it takes 10 to win this group\.$/);
  clock.advance(3);
  h.made.asked(OWNER, id, { 0: { asked: 25, yes: 14, paid: 10, in: 60, out: 5 } });
  assert.equal(said(then), line, 'what a pit stop kept stays as it was');
  assert.match(said(h.pitstop.facts()), /10 people pay/);
  assert.equal(h.pitstop.facts().beach.won, 1);
});

test('the project documents name the group that comes first, in both languages, and never as more than people did', () => {
  const read = (h, kind) => h.documents.read(h.documents.latest(kind).id), flat = s => s.replace(/\u00a0/g, ' ');
  const row = (d, name) => blocksOf(d).filter(b => b.type === 'facts').flatMap(b => b.rows).filter(([k]) => name.test(k)).map(([, v]) => flat(v).split('\n'))[0];
  const table = (d, head) => { const t = blocksOf(d).find(b => b.type === 'table' && b.head[1] === head); return t && t.rows.map(r => r.map(flat)); };
  for (const [lang, first, now, size, did, pay, before, step, wins, won, few, comes] of [
    ['en', /^The group to win first$/, /^The group to win now$/, `“${SQUARE}”, about 40 people`, '9 of the 20 who were asked took the small first step', '6 of them pay, and it takes 10 to win this group', 'One group was won before this one', 'Took the first step', 'This group comes first', 'This group is won', 'Too few', '9 of 20'],
    ['nl', /^De groep om eerst te winnen$/, /^De groep om nu te winnen$/, `“${SQUARE}”, ongeveer 40 mensen`, '9 van de 20 die gevraagd werden, zetten de kleine eerste stap', '6 van hen betalen, en met 10 is deze groep gewonnen', 'Eén groep is hiervoor al gewonnen', 'Zette de eerste stap', 'Deze groep komt het eerst', 'Deze groep is gewonnen', 'Te weinig', '9 van de 20'],
  ]) {
    const fruit = CASES.fruit(lang), rings = CASES.rings(lang);
    for (const kind of ['plan', 'design', 'evaluation', 'final']) assert.deepEqual(row(read(fruit, kind), first).slice(0, 3), [size, did, pay], `${lang} ${kind}`);
    assert.equal(row(fruit.documents.read(fruit.documents.list({ kind: 'plan' })[0].id), first), undefined, 'the first plan came before anybody was asked');
    /* Who was asked, what they did and what that means, with the group that comes first in front. */
    const rows = table(read(fruit, 'final'), step);
    assert.deepEqual(rows[0], [SQUARE, comes, '6', wins]);
    assert.deepEqual([rows.length, rows.find(r => r[0] === HOUSES)[3]], [3, few]);
    /* The next group: what was won before it stays in sight. */
    const second = row(read(rings, 'final'), now);
    assert.match(second[0], /^“Bakers who start at four”/);
    assert.ok(second.includes(before), second.join(' / '));
    const all = table(read(rings, 'final'), step);
    assert.equal(all.find(r => r[0] === SQUARE)[3], won);
    assert.ok(all.some(r => r[0] === NEXT), 'also the group that the team passed by');
    /* A test that needs more people than there are in the group says little about the group. */
    assert.match(flat(JSON.stringify(read(fruit, 'design'))), lang === 'nl' ? /De test vraagt ongeveer 6\.312 mensen, en in “Parents on one school square” zitten er ongeveer 40/ : /The test needs about 6,312 people, and there are about 40 in “Parents on one school square”/);
    /* A week later nobody counted again: that is something for the owner to do. */
    assert.match(flat(JSON.stringify(read(CASES.alone1(lang), 'progress'))), lang === 'nl' ? /Vult in hoeveel mensen in “Parents on one school square” nu betalen/ : /Fills in how many people in “Parents on one school square” pay now/);
    /* No group hangs low: then no group comes first either. */
    const none = read(CASES.high(lang), 'final');
    assert.equal(row(none, first), undefined);
    assert.deepEqual(table(none, step).map(r => r[1]), lang === 'nl' ? ['1 van de 10', '0 van de 10', '0 van de 6'] : ['1 of 10', '0 of 10', '0 of 6']);
    /* What the owner doesn’t know yet isn’t filled in for them. */
    assert.equal(row(read(CASES.hunches(lang), 'progress'), first)[0], '“Neighbours in our street”');
  }
});

test('every word about the first group exists in Dutch too', () => {
  for (const id of Object.keys(SIGNS)) assert.ok(signName(id, 'nl') && signName(id, 'nl') !== signName(id, 'en'), id);
  for (const is of ['yes', 'partly', 'no']) assert.notEqual(markName(is, 'nl'), markName(is, 'en'));
  for (const state of ['won', 'now', 'left', 'low', 'high', 'more']) assert.ok(askedName(state, 'nl') && askedName(state, 'nl') !== askedName(state, 'en'), state);
  for (const name of BEACH_PARTS) assert.notEqual(partName('beachhead', name, 'nl'), name);
  for (const stage of Object.keys(STAGES)) {
    assert.ok(stageName(stage, 'nl') && stageName(stage, 'nl') !== stageName(stage, 'en'), stage);
    const [en, nl] = ['en', 'nl'].map(lang => stageAsk(stage, 'Our street', lang));
    assert.ok(!en || (en.who === nl.who && en.what.includes('Our street') === nl.what.includes('Our street') && en.what !== nl.what), stage);
  }
});
