/* The project documents: which one comes at which milestone, what stays as it was, and whether a reader with
   little time gets what the document promises. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { Facts } from '../src/document-facts.js';
import { KINDS } from '../src/document-words.js';
import { chapter, p, paper, part, section, table, tableNo, ul } from '../src/paper.js';
import { guessLanguage, languageOf, speaker } from '../src/plain.js';
import { startBusiness, interviewTurn, agree, writeIn, speaksLike, appState } from '../app/agents.js';
import { workspace, readyTest, feed, designTest, DAY } from './helpers.js';
import { working, atPitStop, agreed, clock as appClock } from './business.js';
import { fakeClaude } from './fake-claude.js';
import { faults, blocksOf, textsOf } from './document-rules.js';
import { CASES, before } from './document-cases.js';

const kinds = h => h.documents.list().map(d => d.kind);
const read = (h, kind, subject) => { const d = h.documents.latest(kind, subject); return d && h.documents.read(d.id); };
const full = d => textsOf(d).join('\n');
/** What the owner decided about a document, as it stands in it: { Decision: …, Date: … }. */
const decided = d => Object.fromEntries(blocksOf(d).find(b => b.type === 'decision').rows);
const minutes = (clock, n) => clock.advance(n / 1440);
const change = (h, fn) => { const d = structuredClone(h.pve.root()); fn(d); return h.pve.put(OWNER, d, {}); };

test('the rules for a good report see what is wrong with one', async () => {
  const good = read(await CASES.stopped('en'), 'evaluation'), at = role => good.parts.findIndex(p => p.role === role);
  assert.deepEqual(faults(good), []);
  /** The faults of the same report after fn has spoiled it. */
  const spoiled = fn => { const d = structuredClone(good); fn(d); return faults(d).join('\n'); };
  const para = (d, text) => { d.parts[at('chapter')].blocks.push({ type: 'p', text }); };
  for (const [name, fn, says] of [
    ['no summary', d => d.parts.shift(), /it starts with introduction/],
    ['a summary that isn’t one', d => { d.parts[0].blocks = [{ type: 'p', text: 'See chapter 3.' }]; }, /the summary has 3 words/],
    ['a summary you can’t read by itself', d => d.parts[0].blocks.push({ type: 'p', text: 'Table 2 gives the numbers.' }), /the summary refers to the rest/],
    ['no question', d => { d.question = 'The pit stop'; }, /the question is/],
    ['a title without a message', d => { d.title = 'Evaluation'; }, /the title only says what kind/],
    ['an empty chapter', d => { d.parts[at('chapter')].blocks = []; d.parts[at('chapter')].sections = []; }, /” is empty/],
    ['a chapter that isn’t there', d => para(d, 'More about it is in chapter 9.'), /it refers to chapter 9 of/],
    ['a table nobody leads you to', d => d.parts[at('conclusion')].blocks.push({ type: 'table', no: '9', caption: 'Numbers', head: ['A', 'B'], rows: [['1', '2']] }), /the text doesn’t lead to table 9/],
    ['advice without a when', d => blocksOf(d).find(b => b.type === 'actions').rows.push(['The team', 'Does something', '']), /a recommendation is/],
    ['no conclusion', d => { d.parts = d.parts.filter(p => p.role !== 'conclusion'); }, /it doesn’t end with a conclusion/],
    ['a sentence without end', d => para(d, `${'and then another word '.repeat(9)}ends.`), /a sentence has 37 words/],
    ['an id', d => para(d, 'It is about exp-1.'), /code in/],
    ['a gap', d => para(d, 'There were undefined people.'), /code in/],
    ['another language', d => para(d, 'Dit is het rapport.'), /another language/],
  ]) assert.match(spoiled(fn), says, name);
});

for (const lang of ['en', 'nl']) {
  test(`every document in ${lang === 'en' ? 'English' : 'Dutch'} is written for a reader with little time`, async () => {
    const seen = new Set();
    for (const [name, make] of Object.entries(CASES)) {
      const h = await make(lang);
      assert.deepEqual(h.documents.failed, [], name);
      for (const { id, kind, lang: l } of h.documents.list()) {
        seen.add(`${kind} ${l}`);
        assert.deepEqual(faults(h.documents.read(id), [h.pve.root().problem]), [], `${name}, ${id}`);
      }
    }
    for (const k of Object.keys(KINDS)) assert.ok(seen.has(`${k} ${lang}`), `no ${k} in ${lang}`);
  });
}

test('chapters, tables and appendices get their numbers, and what is empty falls away', () => {
  const x = paper({
    title: 'Week 2: on track', about: 'A guided first week', reader: 'The owner', question: 'Does it go as planned?',
    parts: [
      part('summary', 'sum', 'Summary', p('All of it.')), part('introduction', 'intro', 'Introduction', p(`Chapter ${chapter('two')} and table ${tableNo('b')}. Appendix ${chapter('more')}.`)),
      part('chapter', 'none', 'Nothing here', null, ul(['', null]), table('gone', 'Gone', ['a'], [])), null,
      part('chapter', 'one', 'One', table('a', 'First', ['Who', 'What', 'Empty'], [['Ana', '', ''], ['Ben', 'Reads', '']])),
      part('chapter', 'two', 'Two', section('Inside', table('b', 'Second', ['Who'], [['Cas']])), section('Empty', null)),
      part('appendix', 'full', 'The text', p('…')), part('appendix', 'more', 'More', p('…')),
    ],
  });
  assert.deepEqual(x.parts.map(y => [y.no, y.heading]), [['', 'Summary'], ['1', 'Introduction'], ['2', 'One'], ['3', 'Two'], ['A', 'The text'], ['B', 'More']]);
  assert.equal(x.parts[1].blocks[0].text, 'Chapter 3 and table 2. Appendix B.');
  assert.deepEqual(x.parts[2].blocks, [{ type: 'table', no: '1', caption: 'First', head: ['Who', 'What'], rows: [['Ana', '–'], ['Ben', 'Reads']] }], 'an empty column falls away, and an empty cell gets a dash');
  assert.deepEqual(x.parts[3].sections.map(s => [s.no, s.heading, s.blocks[0].no]), [['3.1', 'Inside', '2']]);
  assert.equal(x.about, 'A guided first week');
  assert.equal(paper({ title: 'A guided first week wins', about: 'a guided first week', parts: [] }).about, '', 'the title says it already');
});

test('limits, goals, amounts and dates read the way people write them, in English and in Dutch', () => {
  const [en, nl] = ['en', 'nl'].map(lang => speaker({ lang, names: lang === 'nl' ? { refunds: 'terugbetalingen', paid: 'betalende klanten', daily_spend: 'advertenties per dag' } : {} }));
  assert.deepEqual(['refunds/paid <= 5%', 'daily_spend <= 150', 'paid/trial: increase'].map(m => en.metric(m, m.includes(':') ? 'preferences' : 'requirements')),
    ['Refunds: at most 5 for every 100 paying customers', 'Spending: at most €150 a day', 'More paying customers for every 100 trials']);
  assert.deepEqual(['refunds/paid <= 0.5%', 'daily_spend <= 1250.5'].map(m => nl.metric(m)),
    ['Terugbetalingen: hoogstens 1 op elke 200 betalende klanten', 'Advertenties per dag: hoogstens €\u00a01.250,50']);
  assert.deepEqual([en, nl].map(s => s.date('2027-03-01T23:30:00.000Z')), [en, nl].map(s => s.date('2027-03-01')), 'a moment falls on the owner’s own day');
  assert.deepEqual([en.date('2027-03-01'), nl.date('2027-03-01')], ['1 March 2027', '1 maart 2027']);
  assert.deepEqual([en.money(-12.5), nl.money(1164), en.num(1234.567), nl.num(1234.567)], ['-€12.50', '€\u00a01.164', '1,234.57', '1.234,57']);
  assert.deepEqual([1, 3].map(n => nl.some(n, '', 'Eén taak staat open|# taken staan open')), ['Eén taak staat open', '3 taken staan open']);
  assert.deepEqual([['a'], ['a', 'b'], ['a', 'b', 'c']].map(nl.and), ['a', 'a en b', 'a, b en c']);
  assert.deepEqual(['Dutch', 'nl', 'Nederlands', 'nl-BE', 'English', '', null].map(languageOf), ['nl', 'nl', 'nl', 'nl', 'en', 'en', 'en']);
  assert.deepEqual(['Een weekmenu voor gezinnen die het druk hebben', 'A weekly menu for families that are busy', ''].map(guessLanguage), ['nl', 'en', 'en']);
});

test('how often the team was right reads well at every number', () => {
  const team = (lang, right, called) => new Facts(null, speaker({ lang })).teamText({ team: { agents: 3, right, called, asked: 0, agreed: 0, open: 0 } });
  const all = lang => [[0, 0], [0, 1], [1, 1], [0, 2], [1, 2], [2, 2]].map(([right, called]) => team(lang, right, called));
  assert.deepEqual(all('en'), ['None of its forecasts has been checked yet', 'Its only forecast so far was wrong', 'Its only forecast so far was right', 'None of its 2 forecasts so far was right',
    '1 of its 2 forecasts so far was right', '2 of its 2 forecasts so far were right'].map(x => `3 AI agents. ${x}.`));
  assert.deepEqual(all('nl'), ['Nog geen van zijn voorspellingen is nagekeken', 'Zijn enige voorspelling tot nu toe was fout', 'Zijn enige voorspelling tot nu toe was goed', 'Geen van zijn 2 voorspellingen tot nu toe was goed',
    '1 van zijn 2 voorspellingen tot nu toe was goed', '2 van zijn 2 voorspellingen tot nu toe waren goed'].map(x => `3 AI-agents. ${x}.`));
});

describe('each document comes at its milestone', () => {
  test('from the idea to the final report', () => {
    const { h, clock } = workspace({ pve: false });
    assert.deepEqual(kinds(h), [], 'nothing without a plan');
    h.pve.importMarkdown(OWNER, workspace().h.pve.markdown('business'), { id: 'business' });
    assert.deepEqual(kinds(h), ['proposal', 'plan']);

    clock.advance(1);
    const e = readyTest(h);
    assert.deepEqual(kinds(h).slice(2), ['design']);
    clock.advance(1);
    h.experiments.launch('ana', e.id, { dailySpend: 25 });
    assert.deepEqual(kinds(h).slice(3), ['launch'], 'made when it waits for the owner, who decides with it');
    assert.equal(decided(read(h, 'launch')).Decision, 'Not taken yet');
    clock.advance(1);
    h.approvals.decide(OWNER, h.approvals.list({ status: 'pending' })[0].id, 'approve', 'Go.');
    assert.deepEqual(decided(read(h, 'launch')), { Decision: 'The owner said yes', Date: '7 January 2027', Explanation: 'Go.', Started: '7 January 2027' }, 'the decision is added, like a signature');
    assert.equal(kinds(h).length, 4, 'and the start gives no second launch plan');

    clock.advance(7);
    h.tick();
    assert.deepEqual(kinds(h).slice(4), ['progress']);
    feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.07 } }, { clock });
    assert.equal(h.experiments.get(e.id).status, 'concluded');
    assert.equal(kinds(h).pop(), 'test');
    assert.match(read(h, 'test').title, /^“Guided first week” wins$/);
    clock.advance(1);
    const report = h.documents.close(OWNER, { note: 'It works.' });
    assert.equal(report.kind, 'final');
    assert.equal(kinds(h).pop(), 'final');

    const all = h.documents.list();
    assert.deepEqual(all.map(d => d.phase), [...all.map(d => d.phase)].sort(), 'in the order of the six phases');
    assert.deepEqual(all.map(d => [d.kind, d.day]).filter(([k]) => k !== 'progress').slice(0, 4), [['proposal', '2027-01-04'], ['plan', '2027-01-04'], ['design', '2027-01-05'], ['launch', '2027-01-06']]);
    assert.deepEqual(h.documents.phases('en').map(p => [p.n, p.name, p.kinds.filter(k => k.docs.length).map(k => k.kind)]), [
      [1, 'Initiative', ['proposal']], [2, 'Definition', ['plan']], [3, 'Design', ['design']], [4, 'Preparation', ['launch']], [5, 'Realisation', ['progress', 'test']], [6, 'Aftercare', ['final']]]);
    assert.deepEqual(h.store.events({ limit: 500 }).filter(x => x.type === 'document.made').map(x => x.actor).filter(a => a !== 'system'), [], 'no agent writes one');
  });

  test('a pit stop gives an evaluation, with what the owner decided added later', async () => {
    const { h, stop, now } = await atPitStop();
    const d = read(h, 'evaluation', stop.id);
    assert.equal(decided(d).Decision, 'Not taken yet');
    assert.equal(kinds(h).pop(), 'evaluation');
    now.add(DAY);
    h.made.decide(OWNER, stop.id, { what: 'go_on', note: 'I trust it.' });
    assert.deepEqual(decided(read(h, 'evaluation')), { Decision: 'The owner went on with the plan as it is', Date: '22 March 2027', Explanation: 'I trust it.' });
    assert.equal(h.documents.latest('evaluation').id, d.id, 'it is the same document');
    assert.equal(h.documents.latest('final'), null);
  });

  test('work without a test: a design report when the last text is in use, and then a report every week', async () => {
    const h = await CASES.text('en');
    assert.deepEqual(h.documents.list().map(d => [d.kind, d.subject]), [['proposal', 'project'], ['plan', 'project'], ['design', 'work'], ['progress', 'work']]);
    const { kinds: now } = h.documents.phases('en')[4];
    assert.deepEqual(now.map(k => [k.kind, k.when]), [['progress', 'every week, once the work is in use']], 'no test report without a test');
    assert.match(full(read(h, 'design')), /The posts, ready to use/, 'the texts are in the appendices');
  });

  /** What a document says a change is worth, or undefined: the row of facts about it. */
  const worth = d => { const row = blocksOf(d).flatMap(b => (b.type === 'facts' ? b.rows : [])).find(([name]) => /^(?:Opportunity cost saved|Bespaarde opportuniteitskosten)$/.test(name)); return row && row[1].split('\n'); };

  test('what a change is worth to people stands with the benefits, in both languages, and never as more than is known', () => {
    for (const [lang, name, says, left] of [
      ['en', 'gain', ['What people get back: 12 minutes in the shop a week', 'The best other thing they would do with it: read to the children', 'What that is worth to them: €5 a week', 'They said so themselves: Three parents, after their trip'], /worth to the people who need it|no other use/],
      ['nl', 'gain', ['Wat mensen terugkrijgen: 12 minutes in the shop per week', 'Wat ze er het liefst mee zouden doen: read to the children', 'Wat dat hun waard is: € 5 per week', 'Dat zeiden ze zelf: Three parents, after their trip'], /waard is voor de mensen|geen andere bestemming/],
      ['en', 'hunch', ['What people get back: 10 minutes in the shop a week', 'The best other thing they would do with it: eat with the children', 'What that is worth to them isn’t known yet', 'Still a guess, based on: one trip the owner timed'], 'Nobody knows for sure yet what the change is worth to the people who need it.'],
      ['nl', 'idle', ['Wat mensen terugkrijgen: 10 minutes in the shop per week', 'Ze hebben er geen andere bestemming voor, dus het bespaart hun nog niets', 'Dat zeiden ze zelf: Three parents, after their trip'], 'De mensen die de verandering nodig hebben, hebben geen andere bestemming voor wat ze terugkrijgen.'],
    ]) {
      const h = CASES[name](lang), nbsp = d => worth(d).map(x => x.replace(/\u00a0/g, ' '));
      const [first, second] = h.documents.list().filter(d => d.kind === 'plan').map(d => h.documents.read(d.id));
      assert.equal(worth(first), undefined, 'the first plan is from before the idea');
      const benefits = second.parts.flatMap(p => p.sections).find(s => /^(?:Benefits|Baten)$/.test(s.heading));
      assert.match(benefits.blocks[0].text, /leaves them clearly better off|zij er zelf duidelijk beter van worden/);
      assert.match(benefits.blocks.at(-1).text, /doesn’t promise an amount|belooft geen bedrag/);
      for (const kind of ['plan', 'design', 'evaluation', 'final']) assert.deepEqual(nbsp(read(h, kind)), says, `${name}, ${kind}, ${lang}`);
      /* What is still to find out about it is said where the reader looks for that. */
      for (const kind of ['evaluation', 'final']) { if (typeof left === 'string') assert.ok(full(read(h, kind)).includes(left), `${name}, ${kind}`); else assert.doesNotMatch(full(read(h, kind)), left, `${name}, ${kind}`); }
    }
    assert.deepEqual(worth(read(CASES.basis('en'), 'design')).slice(2), ['What that is worth to them: €4.50 a week', 'The numbers show it: The till slips of four weeks']);
    /* Nothing of it in a business that doesn’t start from the map. */
    const h = CASES.win('en');
    for (const { id } of h.documents.list()) assert.doesNotMatch(full(h.documents.read(id)), /pportunity cost/, id);
  });

  test('a document keeps what was known when it was made', () => {
    const h = CASES.gain('en'), was = worth(read(h, 'evaluation')), { id } = h.made.idea();
    h.made.worth(OWNER, id, { known: 'seen', source: 'The till slips of four weeks', worth: 9 });
    h.tick();
    assert.deepEqual(worth(read(h, 'evaluation')), was);
  });

  test('a design gets a new version when the team changes the test, and every test its own first one', () => {
    const { h, clock } = workspace(), e = readyTest(h);
    clock.advance(1);
    const other = designTest(h, OWNER, { title: 'Reminder on Sunday' });
    assert.deepEqual(h.documents.list({ kind: 'design' }).map(d => [d.subject, d.version, d.topic]), [[e.id, 1, 'Guided first week'], [other.id, 1, 'Reminder on Sunday']]);
    h.experiments.revise(OWNER, e.id, { hypothesis: 'A shorter first week gets more trial users to pay.' });
    const again = h.documents.list({ kind: 'design', subject: e.id });
    assert.deepEqual(again.map(d => d.version), [1, 2]);
    assert.match(full(h.documents.read(again[1].id)), /A shorter first week gets more trial users to pay\./);
    assert.doesNotMatch(full(h.documents.read(again[0].id)), /shorter/, 'the first one stays as it was');
  });
});

describe('the project plan', () => {
  test('changes along within the hour, and gets a new version after that', () => {
    const { h, clock } = workspace();
    minutes(clock, 30);
    change(h, d => { d.requirements[0].text = 'Nobody regrets paying.'; });
    assert.equal(h.documents.list({ kind: 'plan' }).length, 1);
    assert.match(full(read(h, 'plan')), /Nobody regrets paying\./);

    clock.advance(1);
    change(h, d => { d.constraints[0].text = 'Ads cost at most €40 a day.'; d.constraints[0].metric = 'daily_spend <= 40'; });
    const [one, two] = h.documents.list({ kind: 'plan' });
    assert.deepEqual([one.version, two.version, two.day], [1, 2, '2027-01-05']);
    assert.match(full(h.documents.read(two.id)), /This is different:\n“Advertising costs at most €150 a day” has become “Ads cost at most €40 a day”\n/);
    assert.doesNotMatch(full(h.documents.read(one.id)), /€40/, 'the first version stays as it was, its programme of requirements too');
  });

  test('only a plan that asks for something else is a new version', () => {
    const { h, clock } = workspace();
    clock.advance(1);
    change(h, () => {});
    assert.equal(h.documents.list({ kind: 'plan' }).length, 1, 'the same plan again');
    h.workflow.plug(OWNER, 'pitstop');
    assert.equal(h.documents.list({ kind: 'plan' }).length, 2, 'another step');
    clock.advance(1);
    /* The harness says better what one of its own steps has to do. That isn't another plan, and what the owner asks of it is. */
    const was = h.store.get('document', read(h, 'plan').id);
    for (const x of Object.values(was.basis.steps).flat()) Object.assign(x, { task: 'What it had to do in an earlier version.', what: 'What it was for in an earlier version.' });
    h.store.put('document', was.id, was, h.now());
    h.tick();
    assert.equal(h.documents.list({ kind: 'plan' }).length, 2, 'the same steps');
    h.workflow.set(OWNER, 'understand', { note: 'Ask the parents first.' });
    assert.match(full(read(h, 'plan')), /This is different:\nA step is done differently\n/);
    assert.equal(h.documents.list({ kind: 'plan' }).length, 3);
    clock.advance(1);
    h.documents.set(OWNER, { lang: 'nl' });
    const nl = read(h, 'plan');
    assert.deepEqual([nl.version, nl.lang, nl.name], [4, 'nl', 'Plan van aanpak']);
    assert.match(full(nl), /Dit is het plan van 6 januari 2027 in het Nederlands\. Alleen de taal is anders\./);
    assert.equal(read(h, 'proposal').lang, 'en', 'what was made before stays in its own language');
    clock.advance(1);
    h.documents.set(OWNER, { lang: 'nl' });
    assert.equal(h.documents.list({ kind: 'plan' }).length, 4, 'choosing it twice changes nothing');
  });
});

describe('the weekly report', () => {
  const running = () => { const { h, clock } = workspace(); h.setPolicy(OWNER, { launchLevel: 0 }); const e = readyTest(h); h.experiments.launch('ana', e.id, {}); return { h, clock, e, weekly: () => h.documents.list({ kind: 'progress' }) }; };

  test('takes in the numbers that come within the hour, and is never a second version', () => {
    const { h, clock, e, weekly } = running();
    clock.advance(7);
    h.tick();
    assert.equal(weekly().length, 1);
    const none = full(h.documents.read(weekly()[0].id));
    minutes(clock, 20);
    h.data.ingest(OWNER, 'analytics', ['A', 'B'].flatMap(version => [['trial', 900], ['paid', 40]].map(([metric, value]) => ({ at: h.now(), metric, value, experiment: e.id, version }))));
    assert.equal(weekly().length, 1, 'written again, not added to');
    assert.notEqual(full(h.documents.read(weekly()[0].id)), none);
    const after = full(h.documents.read(weekly()[0].id));
    minutes(clock, 120);
    h.data.ingest(OWNER, 'analytics', [{ at: h.now(), metric: 'trial', value: 5, experiment: e.id, version: 'A' }]);
    assert.equal(full(h.documents.read(weekly()[0].id)), after, 'after the hour it stays as it is');
    clock.advance(7);
    h.tick();
    assert.deepEqual(weekly().map(d => d.version), [1, 1], 'a report is about its own week');
    assert.deepEqual(weekly().map(d => /^Week (\d)/.exec(d.title)[1]), ['1', '2']);
  });

  test('doesn’t count the days a test stood still', () => {
    const { h, clock, e, weekly } = running();
    clock.advance(5);
    h.stop(OWNER, 'On holiday');
    clock.advance(10);
    h.tick();
    assert.equal(weekly().length, 0, 'nothing runs');
    h.resume(OWNER);
    h.experiments.launch(OWNER, e.id, {});
    clock.advance(1);
    h.tick();
    assert.equal(weekly().length, 0, 'six days');
    clock.advance(1);
    h.tick();
    assert.equal(weekly().length, 1, 'seven');
  });

  test('says it when more is spent than agreed, and doesn’t hold the ordinary ads against a test', () => {
    const money = (h, lang) => blocksOf(read(h, 'progress')).find(b => b.type === 'table').rows.find(r => r[0] === (lang === 'nl' ? 'Geld' : 'Money'));
    /* The test may cost €10 a day, and the ads that carry its name cost €20 a day. */
    const over = CASES.spend('en');
    assert.equal(money(over)[3], 'Over the limit');
    assert.match(full(read(over, 'progress')), /The ads for this test cost €140, and €70 was agreed\./);
    assert.equal(money(CASES.spend('nl'), 'nl')[3], 'Boven de grens');

    /* A test that costs nothing extra, next to ads that ran before it as well. */
    const { h, clock } = workspace(), day = n => ({ at: new Date(Date.parse(h.now()) + n * DAY).toISOString(), metric: 'ad_spend', value: -90, currency: 'EUR' });
    h.setPolicy(OWNER, { launchLevel: 0 });
    h.data.addSource(OWNER, { id: 'ads', kind: 'ads', provides: ['ad_spend'] });
    h.data.ingest(OWNER, 'ads', [day(-3), day(-2), day(-1)]);
    h.data.ingest(OWNER, 'payments', [{ at: h.now(), metric: 'payment', value: 6, currency: 'EUR' }]);
    h.experiments.launch('ana', readyTest(h).id, {});
    clock.advance(7);
    h.data.ingest(OWNER, 'ads', [-6, -5, -4, -3, -2, -1].map(day));
    assert.deepEqual(money(h).slice(1), ['Nothing extra for this test\nAll ads together: at most €150 a day, so €1,050 by now', '€6 came in, €540 went out, all of it for ads', 'Within the limit']);
    /* All ads together still have their limit. */
    h.data.ingest(OWNER, 'ads', [{ ...day(0), value: -600 }]);
    assert.equal(money(h)[3], 'Over the limit');
    assert.match(full(read(h, 'progress')), /The ad account spent €1,140, and €1,050 was agreed\./);
  });

  test('comes with the numbers, also when nobody looks at the harness', () => {
    const { h, clock, e, weekly } = running();
    clock.advance(8);
    h.data.ingest(OWNER, 'analytics', [{ at: h.now(), metric: 'trial', value: 5, experiment: e.id, version: 'A' }]);
    assert.equal(weekly().length, 1);
  });
});

describe('the end of the project', () => {
  test('the owner closes it, lets it go on, and closes it again', () => {
    const { h, clock } = workspace();
    assert.throws(() => h.documents.close('ana'), /Only the owner ends the project/);
    assert.throws(() => workspace({ pve: false }).h.documents.close(OWNER), /no agreed plan yet/);
    assert.equal(h.documents.closed(), null);
    h.setPolicy(OWNER, { launchLevel: 0 });
    const e = readyTest(h);
    h.experiments.launch('ana', e.id, {});
    clock.advance(3);
    const one = h.documents.close(OWNER, { note: 'We move abroad.' });
    assert.deepEqual(h.documents.closed(), { at: h.now(), note: 'We move abroad.' });
    assert.equal(h.stopState().reason, 'We move abroad.');
    assert.equal(h.experiments.get(e.id).status, 'paused', 'every test stops counting');
    const said = full(h.documents.read(one.id));
    assert.match(said, /We move abroad\./);
    assert.match(said, /The test “Guided first week” was not finished\./, 'what is left to do');
    assert.match(said, /Checks that nobody sees a test version any more/);
    assert.match(said, /discharges the team/, 'the owner signs for the result');
    assert.throws(() => h.documents.close(OWNER), /closed already/);
    h.stop(OWNER, 'Really');
    assert.ok(h.documents.closed(), 'pausing what is closed doesn’t open it');

    clock.advance(1);
    h.resume(OWNER);
    assert.equal(h.documents.closed(), null);
    h.stop(OWNER, 'On holiday');
    assert.equal(h.documents.closed(), null, 'a pause isn’t the end');
    clock.advance(1);
    h.documents.close(OWNER);
    assert.deepEqual(h.documents.list({ kind: 'final' }).map(d => d.version), [1, 2]);
    assert.equal(h.stopState().reason, 'On holiday', 'the reason of the pause stays');
    assert.equal(h.store.events({ limit: 500 }).filter(x => x.type === 'project.closed').length, 2);
  });

  test('stopping at a pit stop closes it too', async () => {
    const { h, stop, now } = await atPitStop();
    now.add(DAY);
    h.made.decide(OWNER, stop.id, { what: 'stop', note: 'I found a job.' });
    assert.equal(h.documents.closed().note, 'I found a job.');
    assert.equal(kinds(h).pop(), 'final');
    assert.match(full(read(h, 'final')), /At the pit stop of 22 March 2027 the owner decided to stop\./);
    assert.throws(() => h.documents.close(OWNER), /closed already/);
    h.resume(OWNER);
    assert.equal(h.documents.closed(), null);
  });

  test('the clock may tick while it is being closed', () => {
    let t = Date.parse('2027-01-04T09:00:00Z');
    const h = new Harness({ path: ':memory:', now: () => new Date(t++).toISOString() });
    h.init(OWNER, { name: 'Clock' });
    h.pve.importMarkdown(OWNER, workspace().h.pve.markdown('business'), { id: 'business' });
    h.documents.close(OWNER);
    assert.ok(h.documents.closed());
    assert.equal(h.documents.list({ kind: 'final' }).length, 1);
  });
});

describe('what the owner wants', () => {
  test('a kind can be switched off, except the final report of a project the owner closes', async () => {
    const { h } = workspace();
    h.setPolicy(OWNER, { launchLevel: 0 });
    for (const k of ['design', 'launch', 'final']) h.documents.turn(OWNER, k, false);
    const e = readyTest(h);
    h.experiments.launch('ana', e.id, {});
    assert.deepEqual(kinds(h), ['proposal', 'plan']);
    assert.deepEqual(h.documents.phases('en')[2].kinds, [{ kind: 'design', name: 'Design report', when: 'when the team has picked a design', off: true, docs: [] }]);
    h.documents.close(OWNER);
    assert.equal(kinds(h).pop(), 'final');
    h.documents.turn(OWNER, 'design', true);
    assert.equal(kinds(h).pop(), 'design', 'what was missed is made when it is switched on again');

    const x = await atPitStop();
    x.h.documents.turn(OWNER, 'final', false);
    x.h.made.decide(OWNER, x.stop.id, { what: 'stop' });
    assert.equal(x.h.documents.latest('final'), null);
    assert.ok(x.h.documents.closed());
  });

  test('only the owner chooses, and only what there is', () => {
    const { h } = workspace();
    for (const fn of [() => h.documents.set('ana', { lang: 'nl' }), () => h.documents.turn('ana', 'plan', false), () => h.documents.seen('ana', 'doc-1')]) assert.throws(fn, e => e.code === 'forbidden' || /owner/.test(e.message));
    assert.throws(() => h.documents.set(OWNER, { lang: 'fr' }), /English \(en\) or Dutch \(nl\)/);
    assert.throws(() => h.documents.set(OWNER, { off: ['memo'] }), /A document is one of: proposal, plan/);
    assert.throws(() => h.documents.turn(OWNER, 'toString', false), /A document is one of/);
    assert.throws(() => h.documents.read('doc-99'), /There is no document "doc-99"/);
    const n = h.store.eventCount();
    h.documents.set(OWNER, { lang: 'en' });
    h.documents.set(OWNER, { lang: 'en' });
    assert.equal(h.store.eventCount(), n + 1, 'choosing what is chosen already isn’t news');
  });

  test('they are in the language of the plan, unless the owner chose one', () => {
    const { h } = workspace({ pve: false });
    h.pve.put(OWNER, {
      id: 'business', title: 'Kaas aan huis', request: 'Een abonnement op kaas van de boer.', problem: 'De meeste mensen vinden de kaas uit de supermarkt niet lekker, maar hebben geen tijd voor de boer.',
      deliver: { deliverable: 'Elke week een pakket kaas van een boer uit de buurt', audience: 'Mensen die van kaas houden', outcome: 'Ze eten lekkerder en blijven klant' },
      requirements: [{ text: 'De kaas komt vers aan.', check: 'Meet de temperatuur bij de deur.' }], constraints: [{ text: 'Er gaat niet meer dan €20 per dag naar advertenties.', metric: 'daily_spend <= 20' }],
      preferences: [{ text: 'Meer bezoekers nemen een abonnement.', metric: 'paid/visits: increase' }],
    });
    assert.deepEqual(h.documents.list().map(d => d.name), ['Projectvoorstel', 'Plan van aanpak']);
    assert.deepEqual(faults(read(h, 'plan')), []);
  });
});

describe('what is new', () => {
  test('a document is news for a week, until the owner opens it or a newer one takes its place', () => {
    const { h, clock } = workspace();
    const news = () => h.documents.news().map(d => `${d.kind} ${d.version}`);
    assert.deepEqual(news(), ['proposal 1', 'plan 1']);
    h.documents.seen(OWNER, h.documents.latest('proposal').id);
    assert.deepEqual(news(), ['plan 1']);
    clock.advance(1);
    h.workflow.plug(OWNER, 'pitstop');
    assert.deepEqual(news(), ['plan 2']);
    h.documents.seen(OWNER, h.documents.latest('plan').id);
    assert.deepEqual(news(), []);
    assert.ok(h.documents.list({ kind: 'plan' }).every(d => d.seen), 'with the newest the earlier one is read');
    clock.advance(1);
    readyTest(h);
    assert.deepEqual(news(), ['design 1']);
    clock.advance(7);
    assert.deepEqual(news(), [], 'after a week it isn’t news any more');
    assert.equal(h.documents.latest('design') && h.documents.list({ kind: 'design' })[0].seen, false);
  });

  test('a business from before gets its documents afterwards, and they say so', () => {
    const h = before(() => { const { h: x, clock } = workspace(); x.setPolicy(OWNER, { launchLevel: 0 }); const e = readyTest(x); x.experiments.launch('ana', e.id, {}); feed(x, e.id, { A: { paid: 0.04 }, B: { paid: 0.07 } }, { clock }); clock.advance(30); return x; });
    assert.deepEqual(kinds(h), ['proposal', 'plan', 'design', 'launch', 'test'], 'no weekly reports for weeks that are over');
    for (const d of h.documents.list()) {
      assert.ok(d.late && d.seen, d.kind);
      assert.match(h.documents.read(d.id).note, /^Made afterwards, on \d+ \w+ 2027, from what was kept\.$/);
    }
    assert.deepEqual(h.documents.news(), []);
    assert.equal(h.documents.latest('proposal').milestone, h.pve.history('business')[0].at, 'with the day of the milestone itself');
  });
});

describe('making them never gets in the way', () => {
  test('one that can’t be made is told, and made at the next change', () => {
    const { h, clock } = workspace(), { writer } = h.documents;
    h.documents.writer = lang => { const w = writer.call(h.documents, lang), write = w.write.bind(w); w.write = (kind, about) => { if (kind === 'design') throw new Error('No paper'); return write(kind, about); }; return w; };
    const e = readyTest(h);
    assert.equal(h.experiments.get(e.id).status, 'draft', 'the design itself stands');
    assert.deepEqual(h.documents.failed.map(f => [f.kind, f.error]), [['design', 'No paper']]);
    assert.deepEqual(kinds(h), ['proposal', 'plan']);
    delete h.documents.writer;
    clock.advance(1);
    h.tick();
    assert.deepEqual(kinds(h), ['proposal', 'plan', 'design']);
    assert.deepEqual(h.documents.failed, []);
  });

  test('nothing is made of a change that is undone', () => {
    const { h } = workspace({ pve: false }), text = workspace().h.pve.markdown('business');
    assert.throws(() => h.store.tx(() => { h.pve.importMarkdown(OWNER, text, { id: 'business' }); throw new Error('Never mind'); }), /Never mind/);
    assert.deepEqual(kinds(h), []);
    h.pve.importMarkdown(OWNER, text, { id: 'business' });
    assert.deepEqual(kinds(h), ['proposal', 'plan']);
  });

  test('two processes on one business make each document once', async () => {
    const { mkdtempSync, rmSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
    const dir = mkdtempSync(join(tmpdir(), 'harness-docs-')), file = join(dir, 'harness.db');
    const { h, clock } = workspace({ path: file }), other = new Harness({ path: file, now: clock.now });
    try {
      readyTest(h);
      clock.advance(1);
      other.tick();
      h.tick();
      other.workflow.plug(OWNER, 'pitstop');
      h.tick();
      assert.deepEqual(kinds(h), ['proposal', 'plan', 'design', 'plan']);
      assert.deepEqual(kinds(other), kinds(h));
    } finally { h.close(); other.close(); rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('in the app', () => {
  const idea = async (words = 'A weekly meal-planning app for busy families.') => {
    const now = appClock(), h = new Harness({ store: new (await import('../src/store-memory.js')).MemoryStore(), now }), ask = fakeClaude();
    startBusiness(h, words);
    return { h, ask, now };
  };

  test('the proposal is there before the owner agrees, follows the idea, and stays as it was agreed on', async () => {
    const { h, ask, now } = await idea();
    await interviewTurn(h, ask, '');
    assert.deepEqual(kinds(h), [], 'nothing to judge yet');
    await interviewTurn(h, ask, 'Busy families, €6 a month.');
    const [d] = h.documents.list();
    assert.deepEqual([d.kind, d.open, d.version], ['proposal', true, 1]);
    assert.match(h.documents.read(d.id).note, /This is a draft: it changes along until the owner agrees\./);
    assert.equal(decided(h.documents.read(d.id)).Decision, 'Not taken yet');
    now.add(3 * DAY);
    await interviewTurn(h, ask, 'At most €20 a day for ads.');
    assert.equal(h.documents.list().length, 1);
    now.add(DAY);
    agree(h);
    assert.deepEqual(h.documents.list().map(x => [x.kind, x.open, x.version]), [['proposal', false, 1], ['plan', false, 1]]);
    const kept = h.documents.read(d.id);
    assert.equal(kept.note, '');
    assert.deepEqual(decided(kept), { Decision: 'The owner agreed: the idea has become a plan', Date: '5 March 2027' });
    assert.deepEqual(faults(kept, [h.pve.root().problem]), []);
  });

  test('they are in the owner’s language, until the owner chooses another', async () => {
    const { h } = await working();
    assert.equal(h.documents.settings().lang, 'en');
    assert.equal(h.documents.settings().hands, 'owner', 'the owner has things built, with the team’s texts');
    assert.deepEqual((await working({ language: 'Dutch' })).h.documents.list().map(d => d.name), ['Projectvoorstel', 'Plan van aanpak'], 'an owner who writes Dutch');
    writeIn(h, 'nl');
    assert.equal(read(h, 'plan').lang, 'nl');
    assert.equal(appState(h).docLang, 'nl');
    speaksLike(h);
    assert.equal(h.documents.settings().lang, 'nl', 'the choice stays');
    writeIn(h, 'en');
    assert.equal(h.documents.settings().lang, 'en');
  });

  test('a test’s report says what the owner sees', async () => {
    const { h } = await atPitStop();
    const d = read(h, 'test');
    assert.equal(d.title, '“Guided week” wins');
    assert.match(full(d), /13\.95 paying customers for every 100 trials/);
  });
});
