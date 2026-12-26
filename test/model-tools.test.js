/* The business model outside the app: on the owner's command line and report, in the agents' tools, at a pit
   stop and in the project documents. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ROOT, workspace, meet, makes, model, version } from './helpers.js';
import { CASES } from './document-cases.js';
import { blocksOf } from './document-rules.js';
import { Harness, OWNER } from '../src/harness.js';
import { BLOCKS, SHAPES } from '../src/model.js';
import { partName, shapeName } from '../src/document-words.js';
import { createServer } from '../src/mcp.js';
import { renderReport } from '../src/report.js';

/** The parts of a model, each saying which model it is. */
const drafted = (h, title, more) => version(h, 'model', { title, parts: BLOCKS.map(b => ({ name: b.name, text: `${b.name}: ${title.toLowerCase()}.` })), model: model(more) });

test('the owner’s command line: how to make one, read it, fill in what is true, change it and take another draft', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-model-')), db = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  try {
    /* How to make one needs no business yet, and says whose method it is. */
    const how = run('model').out;
    assert.match(how, /^How does this business make something people need/);
    for (const b of BLOCKS) assert.ok(how.includes(`(${b.term.toLowerCase()})`), b.term);
    assert.match(how, /harness workflow use model-first[^]*Business Model Generation, by Alexander Osterwalder, Yves Pigneur and others \(2010\), in our own words\.\n$/);
    assert.deepEqual(JSON.parse(run('model', '--json').out).parts.map(b => b.id), BLOCKS.map(b => b.id));

    run('init', '--name', 'Meals');
    for (const a of ['ana', 'ben', 'cas']) run('agent', 'add', a, '--model', 'm');
    run('pve', 'import', path.join(ROOT, 'examples', 'business.pve.md'), '--id', 'business');
    assert.match(run('workflow', 'use', 'model-first').out, /\n {2}2\. +model +The business model: later\n/);
    const h = new Harness({ path: db });
    makes(h, 'customers');
    meet(h, 'make', 'model', { drafts: { ana: drafted(h, 'Dinner, decided for you'), ben: drafted(h, 'Paid by the school', { start: 'money', shape: 'free', per: 'school' }) } });
    h.close();

    /* It waits with its sums, and with what to find out first. */
    assert.match(run('status').out, /Use “Dinner, decided for you” \(The business model\) {2}\(team\)\n {6}· People pay for what they get\. Left of what one family pays: €5\.88 a month\. It pays for itself: from 2 paying customers on\./);
    const read = run('made', 'made-2').out;
    assert.match(read, /\nFind out first: Families would rather pay €6 a month than plan their meals themselves\. Ask five families to pay for next month today\.\nThen: harness made learned made-2 1 heard\|seen\|wrong --source /);
    assert.match(read, /\nWhat one family pays: Subscription: €6 a month \(the plan\)\nWhat one family costs: Fee on a payment: 2% of what they pay \(the price list of the bank\)\nWhat is left of that: €5\.88 a month\n/);

    /* What the owner finds out. */
    for (const [args, says] of [[['made-2', '1'], /harness made learned <id> <n> heard\|seen\|wrong/], [['made-2', '1', 'heard'], /Say who told you/], [['made-2', '3', 'heard', '--source', 'x'], /pick from 1 to 2/], [['made-1', '1', 'heard', '--source', 'x'], /made-1 isn’t a business model/]]) {
      const r = run('made', 'learned', ...args);
      assert.equal(r.code, 1, args.join(' '));
      assert.match(r.err, says);
    }
    assert.equal(run('made', 'learned', 'made-2', '1', 'heard', '--source', 'Four of the five parents I asked').out,
      'made-2  Families would rather pay €6 a month than plan their meals themselves. They told you so: Four of the five parents I asked.\nmade-2   The business model: “Dinner, decided for you”  waits for your yes\n'
      + 'Find out first: Schools let us tell parents about it. Ask the head of one school.\nThen: harness made learned made-2 2 heard|seen|wrong --source "who said it, or which numbers show it"\n');

    /* Another draft than the one the team chose. */
    const others = run('made', 'others', 'made-2').out, [, id] = /^(\S+) {2}“Paid by the school”, 0 votes\n {2}Free for most people\. Left of what one school pays: €5\.88 a month\./.exec(others);
    assert.match(others, new RegExp(`\\n {2}To use this one: harness made choose model ${id}\\n$`));
    assert.match(run('made', 'choose', 'model', 'nothing').err, /The other drafts of “The business model” are .*Paid by the school/);
    assert.match(run('made', 'choose', 'model', id).out, /^made-3 {3}The business model: “Paid by the school” {2}in use, chosen by you\nFree for most people\./);
    assert.match(run('status').out, /\nFind out first, because the business model made-3 rests on it:\n {2}Schools let us tell parents about it\. Ask the head of one school\.\n {6}· When you know: harness made learned made-3 2 /);

    /* Changed in an editor: the sums come back as they were written, also with €, % and a decimal comma. */
    run('made', 'export', 'made-3', '--out', 'model.md');
    const text = fs.readFileSync(path.join(dir, 'model.md'), 'utf8');
    assert.match(text, /\n## The sums\n\n- starts from: money\n- earns: free\n- who pays: school\n- pays: Subscription \| 6 \| a month \| the plan\n- costs: Fee on a payment \| 2% \| of what they pay \| the price list of the bank\n/);
    const same = JSON.parse(run('made', 'write', 'model', 'model.md', '--json').out);
    assert.deepEqual(same.model, JSON.parse(run('made', 'made-3', '--json').out).model, 'nothing is lost on the way');
    fs.writeFileSync(path.join(dir, 'model.md'), text.replace(/- pays: .*/, '- pays: Subscription | €7,50 | a month | what two schools offered').replace(/- costs: .*/, '- costs: Fee on a payment | 1.5% | of what they pay\n- costs: A visit | unknown | once').replace(/- your hours.*/, '- your hours a week: unknown'));
    const mine = JSON.parse(run('made', 'write', 'model', 'model.md', '--json').out).model;
    assert.deepEqual([mine.income, mine.each, mine.hours], [[{ what: 'Subscription', amount: 7.5, every: 'month', source: 'what two schools offered' }],
      [{ what: 'Fee on a payment', amount: 1.5, every: 'share', source: '' }, { what: 'A visit', amount: null, every: 'once', source: '' }], null]);
    fs.writeFileSync(path.join(dir, 'model.md'), text.replace(/- pays: .*/, '- pays: Subscription | a lot | a month'));
    assert.match(run('made', 'write', 'model', 'model.md').err, /The amount of “Subscription” is a number, or null while nobody knows it\./);

    /* The report of the owner says the same, and what isn't true sends it back. */
    run('report', '--out', 'report.html');
    const report = fs.readFileSync(path.join(dir, 'report.html'), 'utf8');
    assert.match(report, /to find out<\/span><b>Schools let us tell parents about it<\/b> <span class="id">made-5<\/span>/);
    assert.match(report, /<th>What one school pays<\/th><td>Subscription: €7\.50 a month \(what two schools offered\)<\/td>/);
    assert.match(run('made', 'learned', 'made-5', '2', 'wrong', '--source', 'The head of the school said no').out, /It isn’t true: The head of the school said no\.\nThe team makes another model, one that doesn’t rest on this\.\n$/);
    assert.match(run('workflow').out, /The business model: now\n/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('the agents’ tools: how to make one, where each starts, and a draft with its sums', async () => {
  const { h } = workspace(), clients = {};
  h.workflow.use(OWNER, 'model-first');
  makes(h, 'customers');
  for (const a of ['ana', 'ben']) {
    const [mine, theirs] = InMemoryTransport.createLinkedPair();
    await createServer(h, a).connect(theirs);
    clients[a] = new Client({ name: a, version: '1.0.0' });
    await clients[a].connect(mine);
  }
  const call = async (who, name, args = {}) => { const r = await clients[who].callTool({ name, arguments: args }); return { error: !!r.isError, text: r.content[0].text }; };
  try {
    assert.match(JSON.parse((await call('ana', 'status')).text).next, /“The business model”: read business_model, and then draft your version \(make_draft, step "model"\)\./);
    const [ana, ben] = [(await call('ana', 'business_model')).text, (await call('ben', 'business_model')).text];
    assert.match(ana, /^How does this business make something people need[^]*\n\nWhere you start this time: have, what is there already\. Start from what the owner[^]*\n\nThe team doesn’t work from a business model now\.$/);
    assert.match(ben, /\n\nWhere you start this time: people, what people need\./, 'every agent starts somewhere else');

    /* Without its sums, or with a number out of thin air, it is refused in words an agent can work with. */
    assert.match((await call('ana', 'make_draft', { step: 'model', ...version(h, 'model', { model: undefined }) })).text, /^invalid: A business model comes with its sums/);
    const bare = await call('ana', 'make_draft', { step: 'model', ...version(h, 'model', { model: model({ must: [] }) }) });
    assert.ok(bare.error && /model\.must/.test(bare.text), bare.text);
    assert.match((await call('ana', 'make_draft', { step: 'model', ...version(h, 'model', { model: model({ fixed: [{ what: 'Hosting', amount: 10 }] }) }) })).text, /^invalid: Say where the amount of “Hosting” comes from/);
    const round = JSON.parse((await call('ana', 'make_draft', { step: 'model', ...version(h, 'model') })).text);
    assert.equal(round.question, 'Which business model does the team work from?');
    assert.match(round.yours.draft.text, /^The model: People pay for what they get\. Left of what one family pays: €5\.88 a month\./);

    /* The one in use, what the owner found out, and what people really paid. */
    const { work } = meet(h, 'make', 'model', { p: 70 }).decision;
    h.made.use(OWNER, work.id);
    h.made.learned(OWNER, work.id, 0, { known: 'seen', source: 'Nine of ten trials' });
    h.data.ingest(OWNER, 'payments', [6, 6, 3].map((value, i) => ({ at: h.now(), metric: 'payment', value, currency: 'EUR', unit: `f${i}` })));
    const now = (await call('ben', 'business_model')).text;
    assert.match(now, /\n\nThe team works from made-2, “The model”\.\nIt starts from: What people need\n[^]*\n3 people paid, €5 each on average, in the last 4 weeks\. The model counts on €6 a month\.\n\nWhat the owner found out:\n- Families would rather pay €6 a month than plan their meals themselves\. The numbers show it: Nine of ten trials$/);
  } finally { for (const c of Object.values(clients)) await c.close(); }
});

test('what people really paid: each person once, less what went back, and only from payments that say who', () => {
  const { h, clock } = workspace(), pay = (...rows) => h.data.ingest(OWNER, 'payments', rows.map(([unit, value, metric = 'payment'], i) => ({ id: `${h.now()}-${i}-${value}`, at: h.now(), metric, value, currency: 'EUR', ...(unit ? { unit } : {}) })));
  assert.equal(h.data.payers(), null, 'nobody paid yet');
  pay([null, 100]);
  assert.equal(h.data.payers(), null, 'nobody can tell how many people that is');
  pay(['a', 7], ['a', 5], ['b', 8], ['b', -2, 'refund'], ['c', 6], ['c', -6, 'refund']);
  assert.deepEqual(h.data.payers(), { people: 2, average: 9, currency: 'EUR', days: 28 }, 'less what went back, and who got everything back didn’t pay');
  const then = h.now();
  clock.advance(20);
  pay(['e', 3]);
  assert.deepEqual([h.data.payers().people, h.data.payers({ at: then }).people], [3, 2], 'also as it was then');
  clock.advance(20);
  assert.deepEqual(h.data.payers(), { people: 1, average: 3, currency: 'EUR', days: 28 }, 'only the last four weeks');
  h.data.setSource(OWNER, 'payments', { status: 'off' });
  assert.equal(h.data.payers(), null);
});

test('a pit stop holds the model against what people really paid, and keeps that as it was', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'model-first');
  const ASK = /Hold the business model against the facts too\. Ask of it: Do these people really give something up for it/;
  assert.equal(h.pitstop.facts().model, undefined, 'without a model nothing about one');
  assert.doesNotMatch(h.made.forMeeting('pitstop').context, ASK);
  makes(h, 'customers');
  const m = h.made.use(OWNER, makes(h, 'model').id);
  h.data.ingest(OWNER, 'payments', [{ at: h.now(), metric: 'payment', value: 4, currency: 'EUR', unit: 'a' }]);
  assert.match(h.made.forMeeting('pitstop').context, ASK, 'every agent gets the questions, also one outside the app');
  const facts = h.pitstop.facts(), said = f => h.pitstop.lines(f).innovation.find(x => /business model/.test(x));
  assert.match(said(facts), /^The team works from the business model “The model” \(made-2\)\. People pay for what they get\. .* Still a guess: “Families .*”; “Schools .*”\. One person paid €4 in the last 4 weeks\. The model counts on €6 a month\.$/);
  h.made.learned(OWNER, m.id, 0, { known: 'heard', source: 'Four parents' });
  assert.match(said(facts), /Still a guess: “Families/);
  assert.doesNotMatch(said(h.pitstop.facts()), /Still a guess: “Families/);
  assert.match(renderReport(h), /<th>Really paid<\/th><td>One person paid €4 in the last 4 weeks\. The model counts on €6 a month\.<\/td>/);
});

test('the project documents say how the business earns its money, in both languages, and never as more than is known', async () => {
  const said = d => blocksOf(d).filter(b => b.type === 'facts').flatMap(b => b.rows).filter(([k]) => /^(?:Business model|Bedrijfsmodel)$/.test(k)).map(([, v]) => v.replace(/\u00a0/g, ' ').split('\n'))[0];
  const read = (h, kind) => h.documents.read(h.documents.latest(kind).id), all = d => JSON.stringify(d);
  for (const [lang, sums, need, guess, sale, unknown] of [
    ['en', 'One customer pays €6 a month and costs €0.12, so €5.88 is left', 'It pays for itself from 2 paying customers on', 'One thing it rests on is still a guess', 'It pays for itself from 5 sales a month on', 'Nobody knows yet what is left of what one customer pays'],
    ['nl', 'Eén klant betaalt € 6 per maand en kost € 0,12, dus er blijft € 5,88 over', 'Het verdient zichzelf terug vanaf 2 betalende klanten', 'Eén ding waar het op rust, is nog een aanname', 'Het verdient zichzelf terug vanaf 5 verkopen per maand', 'Niemand weet nog wat er overblijft van wat één klant betaalt'],
  ]) {
    const h = CASES.earns(lang);
    for (const kind of ['plan', 'evaluation', 'final']) for (const line of [sums, need, guess]) assert.ok(said(read(h, kind)).includes(line), `${lang} ${kind}: ${line}`);
    assert.equal(said(h.documents.read(h.documents.list({ kind: 'plan' })[0].id)), undefined, 'the first plan came before the model');
    for (const kind of ['evaluation', 'final']) {
      const rests = all(read(h, kind));
      assert.ok(rests.includes('“Schools let us tell parents about it”') && !rests.includes('“Families would rather'), `${lang} ${kind}: only what is still a guess`);
    }
    assert.ok(said(read(CASES.sale(lang), 'final')).includes(sale));
    assert.equal(said(read(CASES.open(lang), 'final'))[1], unknown);
    /* Without a test the model stands in the design report, with every amount and where it comes from. */
    const worked = read(CASES.worked(lang), 'design'), part = worked.parts.find(p => p.role === 'appendix' && /model/i.test(p.heading));
    assert.deepEqual(part.blocks.filter(b => b.type === 'head').map(b => b.text).slice(0, 2), [partName('model', BLOCKS[0].name, lang), partName('model', BLOCKS[1].name, lang)]);
    assert.match(all(part).replace(/\u00a0/g, ' '), lang === 'nl' ? /"Fee on a payment: 2% van wat die betaalt \(the price list of the bank\)"/ : /"Fee on a payment: 2% of what they pay \(the price list of the bank\)"/);
    assert.ok(part.blocks.every(b => ['head', 'text'].includes(b.type)), 'all of it reads as what the team made');
    assert.deepEqual(part.blocks.slice(-2).map(b => b.text), ['1. Families would rather pay €6 a month than plan their meals themselves. Ask five families to pay for next month today.', '2. Schools let us tell parents about it. Ask the head of one school.']);
  }
  /* Nobody but the owner sees a business model, so a report about nothing else doesn't say it is ready for customers. */
  for (const [lang, title, other] of [['en', 'What the business is built on', 'Ready for customers'], ['nl', 'Waar het bedrijf op gebouwd is', 'Klaar voor de klant']]) {
    const alone = read(CASES.alone(lang), 'design');
    assert.equal(alone.title, title);
    assert.doesNotMatch(all(alone), /get to see|krijgen klanten/);
    assert.equal(read(CASES.worked(lang), 'design').title, other);
  }
  for (const id of Object.keys(SHAPES)) assert.ok(shapeName(id, 'nl') && shapeName(id, 'nl') !== shapeName(id, 'en'), id);
  for (const b of BLOCKS) assert.notEqual(partName('model', b.name, 'nl'), b.name);
});
