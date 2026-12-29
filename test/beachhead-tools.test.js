/* The lowest hanging fruit and the beachhead outside the app: on the owner's command line and report, in the agents'
   tools, at a pit stop and in the project documents. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ROOT, workspace, meet, makes, version } from './helpers.js';
import { HOUSES, NEXT, NURSES, ONLY, SQUARE, after, beach, group } from './groups.js';
import { CASES } from './document-cases.js';
import { blocksOf } from './document-rules.js';
import { BEACH_PARTS, BEACH_SIDES, COURSE, PART_WAS, SIGNS, STAGES } from '../src/beachhead.js';
import { askedName, courseWords, markName, partName, signName, stageAsk, stageName } from '../src/document-words.js';
import { Harness, OWNER } from '../src/harness.js';
import { createServer } from '../src/mcp.js';
import { renderReport } from '../src/report.js';
import { madeView } from '../app/words.js';

/** A business whose first step is the lowest hanging fruit, with the three groups waiting for the owner's yes. */
const found = h => meet(h, 'make', 'beachhead', { drafts: { ana: version(h, 'beachhead', { title: 'The school square first' }), ben: version(h, 'beachhead', { title: 'The hospital first', beach: beach({ groups: [group(NURSES), group(HOUSES)] }) }) }, p: 70 }).decision.work.id;
const asked = { 0: { asked: 10, yes: 5 }, 1: { asked: 10, yes: 2, note: 'The kitchen closes at nine' }, 2: { asked: 10, yes: 1 } };
/** Where every one of these groups goes, as the owner reads it. */
const ROAD = 'Group by group, until you are the only one in dinner plans for people who have no time to think about them.';

test('the owner’s command line: how to find them, whom to ask, what they did, and the way to all of the first group', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-beachhead-')), db = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  try {
    /* How to find them needs no business yet, and says whose ideas these are. */
    const how = run('beachhead').out;
    assert.match(how, /^Which minimum viable segment can this business capture first, now and with what is there already, and which one comes next\?\n/);
    assert.match(how, /\nA minimum viable segment is the smallest group of people who all need the same thing: [^\n]+\n\nThe lowest hanging fruit is the one that is easiest to capture now\. Beachheading is capturing one such group completely, and then the one next to it, over and over, until you are the only one: a monopoly\. /);
    for (const s of Object.values(SIGNS)) assert.ok(how.includes(`, ${s.name.toLowerCase()}: ${s.ask}\n`), s.name);
    assert.match(how, /harness workflow use beachhead-first[^]*these sources, in our own words: Zero to One, by Peter Thiel with Blake Masters \(2014\); the minimum viable segment, from Startup Secrets by Michael Skok; and Startup School by Y Combinator\. What people need, and what you give for it, comes from Value Proposition Design \(2014\) and Business Model Generation \(2010\), by Alexander Osterwalder, Yves Pigneur and others\. The word beachhead is from Crossing the Chasm, by Geoffrey Moore \(1991\)\.\n$/);
    const json = JSON.parse(run('beachhead', '--json').out);
    assert.deepEqual([Object.keys(json.signs), Object.keys(json.course)], [Object.keys(SIGNS), Object.keys(COURSE)]);

    run('init', '--name', 'Meals');
    for (const a of ['ana', 'ben', 'cas']) run('agent', 'add', a, '--model', 'm');
    run('pve', 'import', path.join(ROOT, 'examples', 'business.pve.md'), '--id', 'business');
    assert.match(run('workflow', 'use', 'funnel').out, /\n {2}1\. +beachhead +Lowest hanging fruit: now\n[^]*\n {2}2\. +funnel +/, 'the marketing and sales funnel starts with it');
    assert.match(run('workflow', 'use', 'beachhead-first').out, /\n {2}1\. +beachhead +Lowest hanging fruit: now\n[^]*\n {2}2\. +offer +/);
    const h = new Harness({ path: db });
    found(h);
    h.close();

    /* It waits for the owner's yes, and says what the asking takes. */
    assert.match(run('status').out, /Ask a few people of each of 3 groups, for nothing: “The school square first” \(Lowest hanging fruit\) {2}\(team\)\n {6}· 3 groups, the lowest first: “Parents on one school square” \(hangs low\)[^\n]*\n {6}· You ask them yourself, one by one: about 3 hours of your time, and no money\. What they do decides which group the team captures first\./);
    const read = run('made', 'made-1').out;
    assert.ok(read.includes(`\nWhere it goes: ${ROAD.slice(0, -1)}\n`), read.slice(0, 600));
    assert.match(read, /\nGroup 1: Parents on one school square\. Hangs low, the team thinks\. Ask 10 of them\n {2}Who exactly: [^\n]+\n {2}What they all need: To know at three o’clock what is for dinner tonight\n {2}What they want to get done: [^\n]+ \(still a guess\)\n {2}What bothers them most: [^\n]+\. What takes it away: the whole week is planned on Sunday, in ten minutes\n(?: {2}What (?:bothers them|they hope for) [^\n]+\n)+ {2}How many there are: About 40\. Counted at the gate on a Tuesday\n {2}They need it now: Yes\. /);
    assert.match(read, /\n {2}Who comes after them: Parents of the other schools in town: they know each other from sports; Grandparents who cook once a week\nGroup 2: /);
    assert.match(run('made', 'use', 'made-1').out, /^made-1 +Lowest hanging fruit: “The school square first” {2}you ask a few people\nAsk 10 of each group\. A group hangs low when at least 3 of them do this: leave an address and pick a day to start\.\n {2}1\. Parents on one school square: ask 10 of them\n/);

    /* What people did. What isn't clear is refused in words the owner can work with. */
    for (const [args, says] of [[['made-1', '1'], /harness made asked <id> <group> --asked 10 --yes 4/], [['made-1', '9', '--asked', '3'], /pick from 1 to 3/], [['made-1', '1', '--asked', 'many'], /--asked is a number/], [['made-1', '1', '--asked', '3', '--yes', '4'], /More people did it \(4\) than you asked \(3\) in “Parents on one school square”/], [['made-1', '--asked', '3'], /pick from 1 to 3/], [['made-1', '1', '--asked', '10', '--yes', '5', '--same', 'yes'], /What you see happen is about the group the team captures now, and there is none yet\./]]) {
      const r = run('made', 'asked', ...args);
      assert.equal(r.code, 1, args.join(' '));
      assert.match(r.err, says, args.join(' '));
    }
    assert.match(run('status').out, /\nWaiting for you \(1\):\n {2}made-1 +ask them +“The school square first”\n[^]*\n {6}· 1\. Parents on one school square: ask 10 of them\n[^]*harness made asked made-1 <group> /, 'the asking stands under what waits for the owner');
    assert.match(run('made', 'asked', 'made-1', '1', '--asked', '10', '--yes', '5').out, /\n {2}1\. Parents on one school square: 5 of 10 did it\. That is enough: it had to be 3\n {2}2\. Nurses on late shifts in one hospital: ask 10 of them\n/);
    run('made', 'asked', 'made-1', '2', '--asked', '10', '--yes', '2', '--note', 'The kitchen closes at nine');
    const landed = run('made', 'asked', 'made-1', '3', '--asked', '10', '--yes', '1').out;
    assert.match(landed, /^made-1 +Lowest hanging fruit: “The school square first” {2}you capture “Parents on one school square” first\nThe beachhead is “Parents on one school square”: 5 of 10 did it\. Nobody pays yet\.\nStill to come: they all need the same; /);
    assert.match(landed, /\nNobody looked yet whether they all need the same\. Ask each of them what they need it for\./);
    assert.ok(landed.includes(`\n${ROAD}\nWhat to ask them first about what they need: “What did you do the last time this came up?” More about that: harness made needs made-1 1\nFill it in again in a week: what you see them do, and the numbers as totals from the start.\n  --same   Do they all need it for the same thing?\n`), landed);
    assert.match(run('workflow').out, /\n {6}made-1 “The school square first”, you capture “Parents on one school square” first\n {2}2\. +offer +The offer: now\n/);
    assert.match(run('status').out, /\nYour beachhead: “Parents on one school square”, about 40 people \(made-1\)\. Nobody pays yet\.\n {2}Still to come: they all need the same; /);

    /* Out to an editor and back: nothing is lost on the way, not even what people did. */
    run('made', 'export', 'made-1', '--out', 'groups.md');
    const text = fs.readFileSync(path.join(dir, 'groups.md'), 'utf8'), was = JSON.parse(run('made', 'made-1', '--json').out);
    assert.match(text, /\n## The groups\n\n- what counts: Leave an address and pick a day to start\n- you ask: 10\n- it takes: 3\n- minutes: 180\n- the only one in: Dinner plans for people who have no time to think about them\n\n?- group: Parents on one school square \| 40 \| Counted at the gate on a Tuesday\n- who: [^\n]+\n- they all need: To know at three o’clock what is for dinner tonight\n/);
    const same = JSON.parse(run('made', 'write', 'beachhead', 'groups.md', '--json').out);
    assert.deepEqual([same.beach, same.focus.n], [was.beach, was.focus.n]);
    assert.deepEqual([same.counts[0].asked, same.counts[1].note], [10, 'The kitchen closes at nine']);
    assert.match(run('made', 'write', 'beachhead', 'groups.md').out, /you capture “Parents on one school square” first, written by you/);
    /* A file from before December 2026 has another heading for one of its parts, and is read all the same. */
    const [was2026, isNow] = Object.entries(PART_WAS)[0];
    assert.ok(text.includes(`\n## ${isNow}\n`), isNow);
    fs.writeFileSync(path.join(dir, 'before.md'), text.replace(`## ${isNow}`, `## ${was2026}`));
    assert.deepEqual(JSON.parse(run('made', 'write', 'beachhead', 'before.md', '--json').out).parts, same.parts);
    fs.writeFileSync(path.join(dir, 'groups.md'), text.replace('- it takes: 3', '- it takes: 12'));
    assert.match(run('made', 'write', 'beachhead', 'groups.md').err, /a whole number from 1 to 10/, 'more people than are asked');

    /* They don't all need the same: the group gets smaller, around the ones who do. */
    const { id } = JSON.parse(run('beachhead', '--json').out).beachhead, did = (...args) => run('made', 'asked', id, ...args).out;
    const differ = did('--same', 'some');
    assert.match(differ, /\nThey don’t all need the same yet\. Ask each of them what they need it for\. /);
    assert.ok(differ.includes(`\n${ROAD}\nMake the group smaller: harness made narrow ${id} --name "…" --need "…"\n`), differ);
    assert.match(run('made', 'asked', id, '--same', 'maybe').err, /“Do they all need it for the same thing\?” is answered with yes, some or no\./);
    assert.match(run('made', 'narrow', id).err, /Say who still belongs to the group, or what they all need\./);
    const small = run('made', 'narrow', id, '--name', 'Parents on the square with two jobs', '--need', 'Dinner that is ready when they come home at seven', '--size', '14').out;
    assert.match(small, /you capture “Parents on the square with two jobs” first, written by you\n5 of 10 did it\. Nobody pays yet\.\nThere by now: they all need the same\. Still to come: they pay, and something is left; [^\n]+\nNobody pays yet\. Win the first one by hand\./);

    /* It fits them, and then it has to grow: first by itself, then from one to the next. */
    const fits = did('--asked', '12', '--yes', '8', '--paid', '5', '--in', '30', '--out', '6', '--back', 'yes', '--come', 'some');
    assert.match(fits, /\n8 of 12 did it, and 5 paid\. 5 people pay\. It earned €24 so far\.\nThere by now: they all need the same; they pay, and something is left; they come back by themselves\. Still to come: new ones come by themselves \(some do\); one brings the next; everybody who needs this comes to you\.\nNew ones don’t come by themselves yet\. /);
    assert.match(run('made', 'only', id).err, /Capture this group completely first/);
    assert.match(run('beachhead').out, /\nWhere you stand:\n {2}Now +Parents on the square with two jobs, about 14 people: 5 pay\n {2}Next +Parents of the other schools in town\nThey all need this: dinner that is ready when they come home at seven\.\n/);

    /* Captured completely: whoever needs this there comes to this business. Then come the people next to them. */
    const won = did('--asked', '14', '--yes', '12', '--paid', '11', '--in', '90', '--out', '14', '--come', 'yes', '--tell', 'yes', '--whole', 'yes');
    assert.match(won, /“Parents on the square with two jobs” is yours, completely/);
    assert.ok(won.endsWith(`\n12 of 14 did it, and 11 paid. 11 people pay. It earned €76 so far.\nThis group is yours, completely. Now the next one, the same way: the people next to them, who need nearly the same. Take along what worked.\n${ROAD}\nThe team looks for the people next to them. Nobody is left? harness made only ${id}\n`), won);
    assert.match(run('beachhead').out, /\nWhere you stand:\n {2}Captured +Parents on the square with two jobs, about 14 people: 11 pay\n {2}Next +Parents of the other schools in town\n/);

    /* Over and over, until nobody is left. When there is somebody after all, the team goes on. */
    const only = run('made', 'only', id).out;
    assert.match(only, /is yours, and you are the only one/);
    assert.match(only, /\nYou are the only one in dinner plans for people who have no time to think about them\. Nobody is left who needs this and goes somewhere else\. Stay so much better that nobody comes close\.\nThere is somebody next after all\? harness made next made-\d+\n$/);
    assert.doesNotMatch(run('beachhead').out.split('Where you stand:')[1], /Next|Group by group/);
    assert.match(run('made', 'next', id).out, /The team looks for the people next to them\./);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the agents’ tools: how to find them, where each starts, and which group the team captures', async () => {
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
    assert.match(ana, /^Which minimum viable segment can this business capture first/);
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

    /* What people did decides, and every agent reads which group the team captures now, and what is missing there. */
    const { work } = meet(h, 'make', 'beachhead', { p: 70, agents: ['ben', 'cas'] }).decision;
    h.made.use(OWNER, work.id);
    h.made.asked(OWNER, work.id, asked);
    h.made.asked(OWNER, work.id, { 0: { asked: 20, yes: 9, paid: 4, in: 24, out: 5, seen: { same: 'yes', back: 'some' } } });
    const now = await read('ben');
    assert.match(now, /The team captures one small group now \(made-1\)\. The beachhead is “Parents on one school square”, about 40 people\.[^]*4 people pay\. It earned €19 so far\. There by now: they all need the same; they pay, and something is left\. Still to come: they come back by themselves \(some do\); [^]*everybody who needs this comes to this business\. Group by group, until this business is the only one in dinner plans/);
    assert.match(now, /They all need this: to know at three o’clock what is for dinner tonight\.[^]*What comes first now: they don’t all come back by themselves yet\. /);
    assert.match(now, /The kitchen closes at nine/, 'also what the others said');
    assert.match(JSON.parse((await call('ana', 'status')).text).next, /offer/i);
    assert.match((await call('ana', 'made_get', { id: work.id })).text, /Parents on one school square/);
  } finally { for (const c of Object.values(clients)) await c.close(); }
});

test('the owner’s report: whom to ask, group by group, and how far the beachhead is', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'beachhead-first');
  assert.doesNotMatch(renderReport(h), /Your beachhead/, 'nothing about a group there isn’t');
  const id = found(h), words = () => renderReport(h).replace(/<style>[^]*?<\/style>/g, '').replace(/<summary[^>]*>/g, '\n').replace(/<\/(?:p|li|h[1-4]|tr|summary|details|div)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s*\n\s*/g, '\n');
  assert.match(words(), /\n1\. Parents on one school square\. Hangs low, the team thinks\. Ask 10 of them\n/);
  h.made.use(OWNER, id);
  h.made.asked(OWNER, id, { 1: asked[1] });
  const asks = words();
  assert.match(asks, /to askThe school square first made-1\nAsk 10 of each group\. A group hangs low when at least 3 of them do this: leave an address and pick a day to start\.\n/);
  assert.match(asks, /\n2\. Nurses on late shifts in one hospital\. 2 of 10 did it\. That is too few: it had to be 3\n[^]*They said“The kitchen closes at nine”\n/);
  assert.match(asks, /harness made asked made-1 &lt;group&gt; --asked/);
  h.made.asked(OWNER, id, asked);
  assert.match(words(), /\nYour beachhead\n[^]*Parents on one school square made-1\nAbout 40 people\. They all need this: to know at three o’clock what is for dinner tonight\. Nobody pays yet\.\nNobody looked yet whether they all need the same\. /);
  assert.ok(words().includes(ROAD));
  clock.advance(8);
  assert.match(words(), /What do you see “Parents on one school square” do now\?[^]*harness made asked made-1 1 --asked/);
  h.made.asked(OWNER, id, { 0: { asked: 24, yes: 16, paid: 11, in: 66, out: 12, seen: { same: 'yes', back: 'yes', come: 'some' } } });
  assert.match(words(), /\nYour beachhead\n[^]*It earned €54 so far\.\nNew ones don’t come by themselves yet\. [^]*Organic growthNew ones come by themselvesSome do[^]*Viral growthOne brings the nextNobody looked yet/);
  h.made.asked(OWNER, id, { 0: { asked: 24, yes: 16, paid: 11, in: 66, out: 12, seen: { come: 'yes', tell: 'yes', whole: 'yes' } } });
  h.made.alone(OWNER, id, true);
  assert.match(words(), /\nYour beachhead\ncapturedParents on one school square made-1\n[^]*\nYou are the only one in dinner plans for people who have no time to think about them\. /);
  assert.doesNotMatch(words(), /undefined|NaN|\[object/);
});

test('a pit stop holds the beachhead against what people do, and keeps that as it was', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'beachhead-first');
  const said = f => h.pitstop.lines(f).innovation.find(x => x.includes(SQUARE));
  assert.equal(h.pitstop.facts().beach || null, null, 'without a group nothing about one');
  const id = found(h);
  h.made.use(OWNER, id);
  assert.equal(said(h.pitstop.facts()), undefined, 'not while the owner still asks');
  h.made.asked(OWNER, id, asked);
  h.made.asked(OWNER, id, { 0: { asked: 20, yes: 9, paid: 4, in: 24, out: 5, seen: { same: 'yes', back: 'no' } } });
  const then = h.pitstop.facts(), line = said(then);
  assert.match(line, /4 people pay\. It earned €19 so far\. There by now: they all need the same; they pay, and something is left\. Still to come: they come back by themselves; /);
  assert.ok(line.includes(STAGES[then.beach.stage][1].slice(0, 20)), line);
  /* The card in the app says it in a few words. */
  for (const step of ['offer', 'pages', 'test']) h.workflow.unplug(OWNER, step);
  assert.match(madeView(h, makes(h, 'pitstop').id).stop.business.small, /In “Parents on one school square”, 4 people pay\. They don’t all come back by themselves yet\.$/);
  clock.advance(3);
  h.made.asked(OWNER, id, { 0: { asked: 25, yes: 14, paid: 10, in: 60, out: 5, seen: { back: 'yes', come: 'yes', tell: 'yes', whole: 'yes' } } });
  assert.equal(said(then), line, 'what a pit stop kept stays as it was');
  assert.match(said(h.pitstop.facts()), /10 people pay/);
  assert.equal(h.pitstop.facts().beach.won, 1);
});

test('the project documents name the group that comes first, in both languages, and never as more than people did', () => {
  const read = (h, kind) => h.documents.read(h.documents.latest(kind).id), flat = s => s.replace(/\u00a0/g, ' ');
  const row = (d, name) => blocksOf(d).filter(b => b.type === 'facts').flatMap(b => b.rows).filter(([k]) => name.test(k)).map(([, v]) => flat(v).split('\n'))[0], all = d => flat(JSON.stringify(d));
  const table = (d, head) => { const t = blocksOf(d).find(b => b.type === 'table' && b.head[1] === head); return t && t.rows.map(r => r.map(flat)); };
  const need = 'To know at three o’clock what is for dinner tonight';
  for (const [lang, first, now, size, needs, did, pay, there, comes1, road, before, step, wins, won, few, comes, fits, isOnly, left] of [
    ['en', /^The group to capture first$/, /^The group to capture now$/, `“${SQUARE}”, about 40 people`, `They all need this: “${need}”`, '9 of the 20 who were asked took the small first step', '6 of them pay',
      'By now they all need the same, they pay and they come back by themselves', 'New ones don’t come by themselves yet', `Where it goes: group by group, until this business is the only one in “${ONLY}”`, 'One group was captured before this one', 'Took the first step', 'This group comes first', 'This group is captured', 'Too few', '9 of 20',
      `It fits the group “${SQUARE}”: they all need the same, they pay, and they come back by themselves. New ones don’t come by themselves yet.`, `Nobody is left: this business is the only one in “${ONLY}”`, `The group “${SQUARE}” is captured completely, and nobody is left. This business is the only one.`],
    ['nl', /^De groep om eerst te veroveren$/, /^De groep om nu te veroveren$/, `“${SQUARE}”, ongeveer 40 mensen`, `Dit hebben ze allemaal nodig: “${need}”`, '9 van de 20 die gevraagd werden, zetten de kleine eerste stap', '6 van hen betalen',
      'Tot nu toe geldt: ze hebben allemaal hetzelfde nodig, ze betalen en ze komen uit zichzelf terug', 'Nieuwe mensen komen nog niet uit zichzelf', `Waar het naartoe gaat: groep voor groep, tot dit bedrijf het enige is in “${ONLY}”`, 'Eén groep is hiervoor al veroverd', 'Zette de eerste stap', 'Deze groep komt het eerst', 'Deze groep is veroverd', 'Te weinig', '9 van de 20',
      `Het past bij de groep “${SQUARE}”: ze hebben allemaal hetzelfde nodig, ze betalen, en ze komen uit zichzelf terug. Nieuwe mensen komen nog niet uit zichzelf.`, `Er is niemand meer over: dit bedrijf is het enige in “${ONLY}”`, `De groep “${SQUARE}” is helemaal veroverd, en er is niemand meer over. Dit bedrijf is het enige.`],
  ]) {
    const fruit = CASES.fruit(lang), rings = CASES.rings(lang), only = CASES.onlyone(lang);
    for (const kind of ['plan', 'design', 'evaluation', 'final']) assert.deepEqual(row(read(fruit, kind), first).slice(0, 4), [size, needs, did, pay], `${lang} ${kind}`);
    /* What has happened there, what comes first now, and where it goes in the end. */
    assert.deepEqual(row(read(fruit, 'final'), first).slice(-3), [there, comes1, road]);
    const chapter = (d, role) => d.parts.find(p => p.role === 'chapter' && JSON.stringify(p).includes(SQUARE) && new RegExp(role).test(p.heading));
    assert.ok(all(chapter(read(fruit, 'evaluation'), lang === 'nl' ? 'Wat goed gaat' : 'What goes well').blocks).includes(fits), 'it goes well once it fits them');
    assert.equal(row(fruit.documents.read(fruit.documents.list({ kind: 'plan' })[0].id), first), undefined, 'the first plan came before anybody was asked');
    /* Who was asked, what they did and what that means, with the group that comes first in front. */
    const rows = table(read(fruit, 'final'), step);
    assert.deepEqual(rows[0], [SQUARE, comes, '6', wins]);
    assert.deepEqual([rows.length, rows.find(r => r[0] === HOUSES)[3]], [3, few]);
    /* The next group: what was won before it stays in sight. */
    const second = row(read(rings, 'final'), now);
    assert.match(second[0], /^“Bakers who start at four”/);
    assert.ok(second.includes(before), second.join(' / '));
    const tried = table(read(rings, 'final'), step);
    assert.equal(tried.find(r => r[0] === SQUARE)[3], won);
    assert.ok(tried.some(r => r[0] === NEXT), 'also the group that the team passed by');
    /* Nobody is left: that goes well, and there is nothing to do about it any more. */
    assert.equal(row(read(only, 'final'), first).pop(), isOnly);
    assert.ok(all(read(only, 'evaluation')).includes(left));
    assert.ok(!all(read(only, 'final').parts.find(p => p.role === 'chapter' && /left|doen|open/.test(p.heading))).includes(SQUARE));
    /* A test that needs more people than there are in the group says little about the group. */
    assert.match(flat(JSON.stringify(read(fruit, 'design'))), lang === 'nl' ? /De test vraagt ongeveer 6\.312 mensen, en in “Parents on one school square” zitten er ongeveer 40/ : /The test needs about 6,312 people, and there are about 40 in “Parents on one school square”/);
    /* A week later nobody counted again: that is something for the owner to do. */
    assert.match(flat(JSON.stringify(read(CASES.alone1(lang), 'progress'))), lang === 'nl' ? /Vult in wat mensen in “Parents on one school square” nu doen/ : /Fills in what people in “Parents on one school square” do now/);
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
  for (const name of [...BEACH_PARTS, ...Object.keys(PART_WAS)]) assert.notEqual(partName('beachhead', name, 'nl'), name);
  for (const [was, now] of Object.entries(PART_WAS)) assert.equal(partName('beachhead', was, 'nl'), partName('beachhead', now, 'nl'));
  for (const id of Object.keys(COURSE)) assert.ok(courseWords(id, 'nl') && courseWords(id, 'nl') !== courseWords(id, 'en'), id);
  for (const stage of Object.keys(COURSE).filter(k => k !== 'pay')) assert.match(stageName(stage, 'nl', true), /^Niemand keek nog of \p{Ll}/u);
  assert.equal(stageName('whole', 'en', true), 'Nobody looked yet whether everybody who needs this comes to this business');
  assert.equal(stageName('whole', 'nl', true), 'Niemand keek nog of iedereen die dit nodig heeft bij dit bedrijf komt');
  /* A document is read by others too: it speaks about the owner, and never to them. */
  for (const stage of Object.keys(STAGES)) assert.doesNotMatch(stageName(stage, 'en'), /\byou/i, stage);
  for (const stage of Object.keys(STAGES)) {
    assert.ok(stageName(stage, 'nl') && stageName(stage, 'nl') !== stageName(stage, 'en'), stage);
    const [en, nl] = ['en', 'nl'].map(lang => stageAsk(stage, 'Our street', lang));
    assert.ok(!en || (en.who === nl.who && en.what.includes('Our street') === nl.what.includes('Our street') && en.what !== nl.what), stage);
  }
});
