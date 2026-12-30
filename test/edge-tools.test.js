/* What others don't see, outside the app: on the owner's command line and report, in the agents' tools and in the project
   documents. Everywhere it says the same: what most people think, what this business believes, what was found out about
   both, and what follows from it. Only the owner and what people did decide who is right. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { DAY, ROOT, belief, feed, makes, meet, readyTest, sheet, testSpec, version, workspace } from './helpers.js';
import { CASES } from './document-cases.js';
import { textsOf } from './document-rules.js';
import { Harness, OWNER } from '../src/harness.js';
import { LEVERAGE } from '../src/leverage.js';
import { createServer } from '../src/mcp.js';
import { renderReport } from '../src/report.js';
import { ASK, CHECKS, CORNERS, WEARS } from '../src/edge.js';

const { most: MOST, instead: OURS } = belief();
const PARENTS = 'Five parents at the gate: they all want more recipes';

/** A folder with a business in it, for the command line: run gives what a command says, inside opens the same business here. */
function folder(work, { plan = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-edge-')), db = path.join(dir, 'harness.db');
  const run = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
    assert.doesNotMatch(r.stdout + r.stderr, /undefined|\[object|NaN/, args.join(' '));
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  const inside = fn => { const h = new Harness({ path: db }); try { return fn(h); } finally { h.close(); } };
  const refused = (says, ...args) => { const r = run(...args); assert.equal(r.code, 1, args.join(' ')); assert.match(r.err, says, args.join(' ')); };
  try {
    if (plan) {
      run('init', '--name', 'Meals');
      for (const a of ['ana', 'ben', 'cas']) run('agent', 'add', a, '--model', 'm');
      run('pve', 'import', path.join(ROOT, 'examples', 'business.pve.md'), '--id', 'business');
    }
    work({ run, inside, refused });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const set = (run, more = {}) => run('edge', 'set', ...Object.entries(belief(more)).flatMap(([k, v]) => (v ? [`--${k}`, v] : [])));

test('the owner’s command line: the question, what makes a good answer, and how it can end, without a business yet', () => folder(({ run }) => {
  const how = run('edge').out;
  assert.ok(how.startsWith(`${ASK}\nIf you are right and they aren’t, you can make something for these people that nobody else makes`), how.slice(0, 200));
  for (const x of ['\nNothing comes to mind?\n- ', '\nWhat makes a good one:\n- ', '\nTwo things to find out:\n  others  Do most people think that? ', '\n  so      Are they wrong? ']) assert.ok(how.includes(x), x);
  for (const c of Object.values(CORNERS)) assert.ok(how.includes(`\n  ${c.name}: `), c.name);
  assert.match(how, /\nWhen it is so, people gather around it who felt it already and thought nobody else did\. .+ That they agree with you doesn’t show that you are right: only what people do does\.\n/);
  assert.match(how, /\nThe question, and what it says about a following, come from Zero to One, by Peter Thiel with Blake Masters \(2014\)\. The words and the rules here are our own\.\n/);
  assert.doesNotMatch(how, /Where you stand/, 'there is nothing to stand on yet');
  assert.match(run('help').out, /\n {2}harness edge [^\n]+/);
}, { plan: false }));

test('the owner’s command line: write it down, find out both things, and what follows from each end', () => folder(({ run, refused }) => {
  assert.match(run('status').out, /\nYou haven’t said yet what most people get wrong about this problem\. That question can show whether you have an edge: harness edge\n/);
  assert.match(run('edge').out, /\nWhere you stand:\n {2}Nobody wrote it down yet: harness edge set --most "…" --instead "…"\n/);
  refused(/^Say what you believe instead\./, 'edge', 'set', '--most', MOST);
  refused(/^The plan doesn’t say yet what others don’t see\. What do most people think/, 'edge', 'others', 'yes', '--source', PARENTS);
  for (const odd of [['maybe'], ['others'], ['so', 'perhaps']]) refused(/harness edge \| set --most "…" --instead "…"/, 'edge', ...odd);

  const said = set(run).out;
  assert.match(said, new RegExp(`^The PvE is now version 2\\.\\nMost people think: ${MOST}\\nYou believe: ${OURS}\\nWhy you think so: They save forty recipes and cook the same five\\.?\\n`));
  assert.match(said, /\nNobody checked yet whether most people think that, or whether they are wrong\.\n/);
  for (const [k, c] of Object.entries(CHECKS)) assert.ok(said.includes(`\n${c.name} ${c.how}\n  harness edge ${k} yes|no --source "`), k);
  assert.match(run('pve', 'show', 'business').out, new RegExp(`\\nWhat others don’t see:\\n {2}Most people think: ${MOST}\\n {2}You believe: ${OURS}\\n`));

  /* Both need whom or what it was. What somebody said about it is no proof that it is so. */
  refused(/^Say whom you asked, and what they said\./, 'edge', 'others', 'yes');
  refused(/^Say what people did/, 'edge', 'so', 'yes');
  assert.match(run('edge', 'others', 'yes', '--source', PARENTS).out, new RegExp(`\\nDo most people think that: yes\\. ${PARENTS}\\.?\\nMost people do think that\\. Nobody knows yet whether they are wrong\\.\\n`));
  const edge = run('edge', 'so', 'yes', '--source', 'They cooked more when the week was chosen for them').out;
  assert.match(edge, /\nMost people think that, and they are wrong: this is your edge\.\nMake everything from it, and begin with the people who felt it already\. /);
  assert.match(edge, /\nWho sees it too\? Write down what they say, in their own words: harness edge heard "…"\n/);
  assert.match(run('status').out, new RegExp(`\\nWhat others don’t see: most people think “${MOST}”, and you believe “${OURS}”\\. Most people think that, and they are wrong: this is your edge\\.\\n`));
  assert.match(run('edge', 'heard', 'I thought it was just me').out, /\nWho sees it too, in their own words:\n {2}1\. “I thought it was just me”\n/);
  assert.doesNotMatch(run('edge', 'unheard', '1').out, /just me/);

  /* Finding out that most people were right is an answer too: nothing is built on it, and something else can be written down. */
  const wrong = run('edge', 'so', 'no', '--source', 'They asked for more recipes after a month').out;
  assert.match(wrong, /\nMost people were right\.\nBuild nothing on it\. .+\nTo write down something else: harness edge set --most "…" --instead "…"\n/);
  assert.match(run('edge', 'set', '--most', MOST, '--instead', 'They have no time to cook').out, /^The PvE is now version 3\.\n[^]*\nNobody checked yet whether most people think that, or whether they are wrong\.\n/);
  assert.match(run('edge').out, new RegExp(`\\nThis turned out not to be so:\\n {2}“${OURS}”\\. Most people were right\\.\\n`));
  assert.deepEqual(['others', 'so', 'corner'].map(k => JSON.parse(run('edge', '--json').out).now[k]), [null, null, '']);
  assert.match(run('edge', 'others', 'no', '--source', 'All five said the same as I did').out, /\nIt can still help people, but everybody can do the same\./);
  assert.match(run('edge', 'none').out, /^The PvE doesn’t say any more what others don’t see\. It is now version 4\.\n/);
}));

test('the owner’s command line: an idea can rest on it too, its first test shows it, and what was made because of it is made again', () => folder(({ run, inside, refused }) => {
  run('workflow', 'use', 'zero');
  const id = inside(h => makes(h, LEVERAGE, { sheet: sheet({ belief: belief({ who: '' }) }) }).id);
  run('approve', 'approval-1');
  assert.match(run('made', id).out, new RegExp(`\\nMost people think: ${MOST}\\n`));
  /* It waits for its first test: the owner reads there what else that shows, and isn't asked for what an idea says already. */
  const waits = run('status').out;
  assert.ok(waits.includes(`\n      · It also shows who is right: most people think “${MOST}”, and this idea says “${OURS}”.\n`), waits);
  assert.doesNotMatch(waits, /You haven’t said yet what most people get wrong/);
  const held = run('made', 'tried', id, '--before', '40', '--after', '20').out;
  assert.match(held, new RegExp(`\\nMost people think “${MOST}”, and this business believes “${OURS}”\\. What people did shows that it is so\\. Nobody checked yet whether most people really think otherwise\\.\\n$`));
  assert.match(run('status').out, new RegExp(`\\nWhat others don’t see: most people think “${MOST}”, and ${id} says “${OURS}”\\. What people did shows that it is so\\. `));
  /* Without a name it is about what counts now, and that is what this idea says. */
  refused(/^The plan doesn’t say yet what others don’t see\./, 'edge', 'others', 'yes', '--source', PARENTS, '--id', 'plan');
  assert.match(run('edge', 'others', 'yes', '--source', PARENTS).out, /\nMost people think that, and they are wrong: this is an edge\.\n/);
  const offer = inside(h => { const m = makes(h, 'offer'); return h.made.use(OWNER, m.id).id; });
  const no = run('edge', 'so', 'no', '--source', 'They went back to their recipes', '--id', id).out;
  assert.match(no, /\nMost people were right\.\n/);
  /* What people measured stays, because the change did work. What was made because of the belief, the team makes again. */
  assert.ok(no.includes(offer) && !no.includes(`${id}: `), no);
  assert.match(run('status').out, new RegExp(`\\n {2}The leverage map +done, ${id}\\n {2}The offer +now, ${offer}\\n[^]*\\n {2}Next: “The offer”: the team makes it\\.\\n`));
}));

test('the agents’ tools: status says it, a test can say who is right, and nobody but the owner fills in what was found out', async () => {
  const { h } = workspace(), [mine, theirs] = InMemoryTransport.createLinkedPair();
  h.workflow.use(OWNER, 'quick-tests');
  await createServer(h, 'ana').connect(theirs);
  const client = new Client({ name: 'ana', version: '1.0.0' });
  await client.connect(mine);
  const call = async (name, args = {}) => { const r = await client.callTool({ name, arguments: args }); return { error: !!r.isError, text: r.content[0].text }; };
  const status = async () => JSON.parse((await call('status')).text);
  try {
    assert.equal((await status()).edge, undefined, 'a business that says nothing about it has nothing to read');
    const { variants, ...design } = testSpec();
    assert.match((await call('experiment_design', { ...design, versions: variants, belief: true })).text, /^invalid: .*what others don’t see/i);

    h.edge.set(OWNER, belief());
    assert.deepEqual((await status()).edge, { most: MOST, instead: OURS, from: 'plan', known: 'Nobody checked yet whether most people think that, or whether they are wrong.' });
    const drafted = await call('experiment_design', { ...design, versions: variants, belief: true });
    assert.ok(!drafted.error, drafted.text);
    const { drafts } = h.meeting.get(JSON.parse(drafted.text).id);
    assert.deepEqual((Array.isArray(drafts) ? drafts : Object.values(drafts))[0].draft.sees, { most: MOST, instead: OURS, versions: ['B'] });

    h.edge.found(OWNER, 'others', { is: 'yes', source: PARENTS });
    h.edge.found(OWNER, 'so', { is: 'yes', source: 'They cooked more when the week was chosen for them' });
    h.edge.heard(OWNER, 'I thought it was just me');
    const now = (await status()).edge;
    assert.deepEqual([now.corner, now.said], ['edge', ['I thought it was just me']], 'the words of whoever sees it too are there to build on');
    assert.ok(!now.next, 'what to find out is asked of the owner');
    const { tools } = await client.listTools();
    assert.ok(!tools.some(t => /edge|belief|found|heard/.test(t.name)), tools.map(t => t.name).join(' '));
    for (const act of [e => e.set('ana', belief()), e => e.found('ana', 'so', { is: 'yes', source: 'x' }), e => e.heard('ana', 'x'), e => e.unheard('ana', 0)]) assert.throws(() => act(h.edge), /[Oo]nly the owner/);
  } finally { await client.close(); }
});

const words = h => renderReport(h).replace(/<style>[^]*?<\/style>/g, '').replace(/<summary[^>]*>/g, '\n').replace(/<\/(?:p|li|h[1-4]|tr|summary|details|div)>/g, '\n').replace(/<\/t[dh]>/g, ' | ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\s*\n\s*/g, '\n');
const part = (h, title) => words(h).split(`\n${title}\n`)[1].split(/\n(?:Your beachhead|Waiting for you|What can be lost|The workflow|Project documents|The team|Experiments|Meetings)\n/)[0];

test('the owner’s report: nothing said yet, an edge and who sees it too, what wears off, and what turned out not to be so', () => {
  const { h, clock } = workspace(), here = () => part(h, 'What others don’t see');
  assert.match(here(), /^Nobody wrote down yet what most people get wrong about this problem\.\nWhat do most people think about this problem that you believe is wrong\? .+ How it works: harness edge$/);
  h.edge.set(OWNER, belief());
  assert.match(here(), new RegExp(`\\nMost people think \\| ${MOST} \\|\\nYou believe \\| ${OURS} \\|\\n`));
  assert.match(here(), /Do most people think that\? Ask five people who know this problem[^\n]+harness edge others yes\|no --source "/);
  h.edge.found(OWNER, 'others', { is: 'yes', source: '<img src=x onerror=alert(1)>' });
  const e = readyTest(h, 'ana', { belief: true });
  h.experiments.launch(OWNER, e.id, {});
  assert.match(words(h), /\nIt shows who is right\. /, 'the card of the test says what else it shows');
  feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.07 } }, { clock });
  h.edge.heard(OWNER, 'I thought it was just <b>me</b>');
  const edge = here();
  assert.match(edge, /^Your edge ?\|?\s?Most people think that, and they are wrong: this is your edge\.\n/);
  assert.match(edge, /\nAre they wrong \| Yes\. [^\n]*Guided first week/);
  assert.match(edge, /\nWho sees it too\n“I thought it was just <b>me<\/b>”\n/);
  assert.ok(!/<img src=x|just <b>me/.test(renderReport(h)), 'what people said is never markup');
  clock.advance(WEARS / DAY + 1);
  assert.match(here(), /It is a while ago that you asked around\./);

  h.edge.found(OWNER, 'so', { is: 'no', source: 'They asked for more recipes after a month' });
  assert.match(here(), /^Most people were right[^]*\nBuild nothing on it\. /);
  h.edge.set(OWNER, belief({ most: 'Families cook less because they have no time', instead: 'Nobody at home says what they want', saw: '', who: '', test: '' }));
  h.edge.found(OWNER, 'others', { is: 'no', source: 'All five said the same' });
  assert.match(here(), /^Others see it too[^]*\nWhat turned out not to be so\n[^\n]+Most people were right\.$/);
  assert.doesNotMatch(words(h), /undefined|\[object|NaN|\bnull\b/);
});

const read = (h, kind) => textsOf(h.documents.read(h.documents.latest(kind).id)).join('\n').replace(/\u00a0/g, ' ');

test('the project documents say it wherever it steers a decision, in both languages, and nowhere else', async () => {
  for (const [lang, name, says] of [
    ['en', 'What others don’t see', {
      open: 'Whether most people really think this, and whether they are wrong: “Families want more recipes to choose from”.', asks: 'Asks five people who know this problem what they think about it, without saying first how this business sees it',
      risk: 'Most people turn out to be right about the problem, and this business isn’t', win: 'When version B wins, this business is right', shows: 'The test also shows that this is so: “They are tired of choosing”.',
      edge: 'That is an edge, for as long as others don’t see it.', again: 'Asks around again whether most people still think otherwise', wrong: 'This turned out not to be so: “They are tired of choosing”. Most people were right.', none: 'The test doesn’t show whether this is so: “They are tired of choosing”.',
      shared: 'So others can do the same, and it is no edge.', nobody: 'What is really going on can be an edge.', new: 'What others don’t see has been described differently', gone: 'Gone: what others don’t see', add: 'Add what others don’t see', left: 'Nobody knows yet whether most people really think this: “Families cook less because they have no time”.',
    }],
    ['nl', 'Wat anderen niet zien', {
      open: 'Of de meeste mensen dit echt denken, en of ze ongelijk hebben: “Families want more recipes to choose from”.', asks: 'Vraagt vijf mensen die dit probleem kennen wat zij ervan denken, zonder eerst te zeggen hoe dit bedrijf het ziet',
      risk: 'De meeste mensen blijken gelijk te hebben over het probleem, en dit bedrijf niet', win: 'Wint versie B, dan heeft dit bedrijf gelijk', shows: 'De test laat ook zien dat dit zo is: “They are tired of choosing”.',
      edge: 'Dat is een voorsprong, zolang anderen het niet zien.', again: 'Vraagt opnieuw rond of de meeste mensen er nog steeds anders over denken', wrong: 'Dit bleek niet zo te zijn: “They are tired of choosing”. De meeste mensen hadden gelijk.', none: 'Of dit zo is, laat de test niet zien: “They are tired of choosing”.',
      shared: 'Anderen kunnen dus hetzelfde doen, en het is geen voorsprong.', nobody: 'Wat er echt speelt, kan een voorsprong zijn.', new: 'Wat anderen niet zien is anders beschreven', gone: 'Vervallen: wat anderen niet zien', add: 'Erbij: wat anderen niet zien', left: 'Niemand weet nog of de meeste mensen dit echt denken: “Families cook less because they have no time”.',
    }],
  ]) {
    const has = (h, kind, ...keys) => { const t = read(h, kind); for (const k of keys) assert.ok(t.includes(says[k]), `${lang} ${kind}: ${says[k]}\n${t.slice(0, 3000)}`); return t; };
    /* Said in the talk about the plan, it is in the proposal: still open, and with who finds it out. */
    const talk = await CASES.believed(lang), proposal = has(talk, 'proposal', 'open', 'asks');
    assert.ok(proposal.includes(name) && proposal.includes(MOST));
    has(talk, 'plan', 'risk');
    /* From the test that is designed to show it to the final report. */
    const edge = CASES.edge(lang);
    has(edge, 'design', 'win');
    has(edge, 'test', 'shows');
    has(edge, 'evaluation', 'edge', 'again');
    assert.ok(read(edge, 'final').includes('“I thought it was just me”'), 'and what people say who see it too');
    for (const kind of ['progress', 'launch']) for (const d of edge.documents.list().filter(x => x.kind === kind)) {
      const t = textsOf(edge.documents.read(d.id)).join('\n');
      assert.ok(!t.includes(name) && !t.includes(MOST), `${lang}: the ${kind} decides nothing about it`);
    }
    /* The other three ends, and a test without an answer. */
    has(CASES.mistaken(lang), 'evaluation', 'wrong');
    const all = CASES.everybody(lang);
    has(all, 'evaluation', 'shared');
    has(all, 'test', 'none');
    has(CASES.nobody(lang), 'evaluation', 'nobody');
    /* The plan changes: it says so, and what turned out before is still in the final report. */
    const other = CASES.rethought(lang);
    has(other, 'plan', 'new');
    has(other, 'final', 'wrong');
    const out = CASES.unsees(lang), plan = has(out, 'plan', 'gone');
    assert.ok(!plan.includes(MOST));
    has(out, 'evaluation', 'add');
    /* It can come with a change from the leverage map. */
    has(CASES.thinks(lang), 'final', 'left');

    /* A business that says nothing about it reads as before, except that a new proposal says it isn't known. */
    const old = CASES.stopped ? await CASES.stopped(lang) : null;
    for (const d of old.documents.list()) {
      const t = textsOf(old.documents.read(d.id)).join('\n'), line = lang === 'nl' ? 'Wat de meeste mensen verkeerd zien aan dit probleem.' : 'What most people get wrong about this problem.';
      assert.equal(t.includes(line), d.kind === 'proposal', `${lang} ${d.kind}`);
      assert.ok(!t.includes(name), `${lang} ${d.kind}`);
    }
  }
});

test('several drafts next to each other can rest on something different, and a vote sees both', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'zero');
  const m = meet(h, 'make', LEVERAGE, { drafts: { ana: version(h, LEVERAGE, { title: 'One plan for the week', sheet: sheet({ belief: belief() }) }), ben: version(h, LEVERAGE, { title: 'A list for the shop', sheet: sheet({ belief: null }) }) } });
  const shown = words(h);
  assert.ok(m.decision && shown.includes('One plan for the week') && shown.includes('A list for the shop'));
});
