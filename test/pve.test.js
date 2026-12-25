import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseMetric, formatMetric, isRate, meets, classifyChange, applyChange, withChanges, weights, thinSpots, fromMarkdown, toMarkdown, normalizeDoc, asks, boundariesOf, risksOf, withNotes } from '../src/pve.js';
import { OWNER } from '../src/harness.js';
import { workspace, meet, BUSINESS_MD, EXAMPLE_MD, ROOT } from './helpers.js';

const withoutHeader = md => md.split('\n').filter(l => !l.startsWith('<!-- harness:')).join('\n').trim();

test('metrics: limits are rates or amounts, preferences are goals', () => {
  assert.deepEqual(parseMetric('refunds/paid <= 5%'), { name: 'refunds', per: 'paid', op: '<=', value: 0.05, percent: true });
  assert.deepEqual(parseMetric('daily_spend <= 150'), { name: 'daily_spend', op: '<=', value: 150 });
  assert.deepEqual(parseMetric('paid/trial: increase', 'preferences'), { name: 'paid', per: 'trial', goal: 'increase' });
  assert.equal(formatMetric(parseMetric('refunds/paid <= 5%')), 'refunds/paid <= 5%');
  assert.equal(formatMetric(parseMetric('plan_day1/trial >= 60%')), 'plan_day1/trial >= 60%');
  assert.ok(isRate(parseMetric('refunds/paid <= 5%')));
  assert.ok(!isRate(parseMetric('daily_spend <= 150')), 'a budget is an amount, not a rate');
  assert.ok(meets(parseMetric('refunds/paid <= 5%'), 0.05));
  assert.ok(!meets(parseMetric('refunds/paid <= 5%'), 0.051));
  assert.throws(() => parseMetric('refunds/paid <= 5%', 'preferences'), /goal/);
  assert.throws(() => parseMetric('paid: increase', 'requirements'), /limit/);
  assert.throws(() => parseMetric('paid/paid <= 1%'), /per itself/);
  assert.throws(() => parseMetric('lots of refunds'), /Can't read/);
});

test('the example PvE survives import and export unchanged, with its wishes and without', () => {
  for (const [md, wishes] of [[BUSINESS_MD, 0], [EXAMPLE_MD, 3]]) {
    const { h } = workspace({ pve: false });
    const doc = h.pve.importMarkdown(OWNER, md, { id: 'business' });
    assert.deepEqual([doc.wishes, doc.requirements, doc.constraints, doc.preferences].map(x => x.length), [wishes, 3, 2, 2]);
    assert.equal(withoutHeader(h.pve.markdown('business')), withoutHeader(md));
  }
  /* The example shows the whole method: a problem, wishes with a source or a guess, and who asks for what.
     One wish is still open, for a pit stop to find. */
  const { doc } = fromMarkdown(EXAMPLE_MD), example = normalizeDoc({ ...doc, id: 'business' });
  assert.match(example.problem, /^At six o’clock/);
  assert.deepEqual(example.wishes.map(w => w.known), ['heard', 'guess', 'heard']);
  assert.deepEqual(thinSpots(example).map(t => `${t.text} ${t.ids}`), ['This wish is a guess: no customer said it, and no number shows it. W2', 'Nothing in it answers this wish. W2']);
});

test('the harness’s own PvE is written the same way', () => {
  const md = fs.readFileSync(path.join(ROOT, 'PVE.md'), 'utf8');
  const own = normalizeDoc({ ...fromMarkdown(md).doc, id: 'harness' });
  assert.equal(withoutHeader(toMarkdown(own)), withoutHeader(md));
  assert.deepEqual(thinSpots(own).map(t => [t.kind, t.ids]), [['guess', ['W4']], ['no_origin', ['C2']]], 'nobody who fits W4 has tried it yet, and nobody asked for C2: that is the builder’s choice');
  assert.ok(own.requirements.every(r => r.check), 'every requirement says how it is checked');
  for (const file of own.requirements.flatMap(r => r.check.match(/\b(?:test|bench)\/[\w-]+\.js\b/g) || [])) assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} is there`);
});

test('nothing in a PvE gets cut off: a text that is too long is refused, with what to do', () => {
  const item = n => ({ id: 'long', title: 'Long', requirements: [{ text: `${'word '.repeat(n)}end`, check: 'Look.' }] });
  assert.equal(normalizeDoc(item(300)).requirements[0].text.length, 1503, 'a long one arrives whole');
  assert.throws(() => normalizeDoc(item(400)), /“word word word word word word word word…” has 2003 characters, and at most 2000 fit\. Make it shorter, or split it in two\./);
  const long = 'x'.repeat(9000);
  assert.throws(() => normalizeDoc({ id: 'long', title: 'Long', requirements: [{ text: 'Short.', check: long }] }), /The check of “Short\.” has 9000 characters/);
  assert.throws(() => normalizeDoc({ id: 'long', title: 'Long', problem: long }), /The problem to solve has 9000/);
  assert.throws(() => normalizeDoc({ id: 'long', title: 'Long', direction: [{ label: 'Who decides?', value: long }] }), /The decision on “Who decides\?” has 9000/);
});

test('a programme of requirements downloaded from Systems Engineering imports and exports exactly', () => {
  const md = fs.readFileSync(path.join(ROOT, 'test', 'fixtures', 'se-v2-portfolio.pve.md'), 'utf8');
  const { doc } = fromMarkdown(md);
  const normal = normalizeDoc({ ...doc, id: 'portfolio' });
  assert.equal(normal.requirements.length, 2);
  assert.equal(normal.requirements[0].check.startsWith('Starting on the home page'), true);
  assert.equal(normal.constraints.length, 1);
  assert.equal(normal.preferences.length, 1);
  // The export adds the harness header and item tags ([R1]); apart from those it is the same file.
  const exported = toMarkdown(normal);
  assert.match(exported, /^1\. \[R1\] Meet the intended outcome/m);
  assert.equal(withoutHeader(exported).replace(/\[[RCP]\d+\] /g, ''), md.trim());
  // And reading the export back gives the same PvE.
  const again = normalizeDoc({ ...fromMarkdown(exported).doc, id: 'portfolio' });
  assert.deepEqual(again, normal);
});

test('changes are classified by what they do', () => {
  const { h } = workspace();
  const doc = h.pve.get('business');
  const c = change => classifyChange(doc, change);
  assert.equal(c({ op: 'add', section: 'requirements', item: { text: 'Support answers within a day.' } }), 'tighten');
  assert.equal(c({ op: 'update', section: 'requirements', id: 'R1', item: { metric: 'refunds/paid <= 4%' } }), 'tighten');
  assert.equal(c({ op: 'update', section: 'requirements', id: 'R1', item: { metric: 'refunds/paid <= 8%' } }), 'relax');
  assert.equal(c({ op: 'update', section: 'requirements', id: 'R2', item: { metric: 'complaints/paid <= 1%' } }), 'tighten', 'adding a metric tightens');
  assert.equal(c({ op: 'update', section: 'requirements', id: 'R1', item: { text: 'People rarely ask for refunds.' } }), 'relax', 'rewording goes to the owner');
  assert.equal(c({ op: 'remove', section: 'requirements', id: 'R3' }), 'relax');
  assert.equal(c({ op: 'add', section: 'preferences', item: { text: 'More referrals.' } }), 'objective');
  assert.equal(c({ op: 'set', field: 'title', value: 'Something else' }), 'scope');
});

test('who may change what', () => {
  const { h } = workspace();
  const funnel = {
    id: 'trial', parent: 'business', kind: 'funnel', title: 'Trial to paid',
    requirements: [{ text: 'Trial users make a plan on day one.', check: 'Share of trials with a plan on day one.', serves: ['business:P1'] }],
    preferences: [{ text: 'More trial users pay.', metric: 'paid/trial: increase', serves: ['business:P1'] }],
  };
  // A change an agent drafts is the team's decision. At level 0, a new PvE then waits for the owner.
  const drafted = h.pve.propose('ana', { change: { op: 'create', doc: funnel }, reason: 'The weakest step is trial to paid.' });
  assert.equal(drafted.state, 'draft');
  assert.equal(drafted.question, 'What change to the PvE "business" should the team make?');
  const v = meet(h, 'proposal', 'business', { p: 70 });
  const created = h.pve.proposal(v.decision.work.id);
  assert.equal(created.status, 'pending');
  assert.equal(created.by, 'team');
  assert.deepEqual(v.link, { proposal: created.id }, 'the owner’s answer scores the team’s forecast');
  assert.match(h.approvals.get(created.approval).summary, /The team's meeting \(round-1\) picked it and gives it 70% that you agree\. Why: The weakest step is trial to paid\.$/);
  h.approvals.decide(OWNER, created.approval, 'approve');
  assert.equal(h.pve.get('trial').parent, 'business');
  assert.equal(h.meeting.get(v.id).state, 'resolved');
  assert.equal(h.meeting.get(v.id).outcome, 1, 'the owner agreed');

  // A change the team doesn't think the owner would agree with isn't asked for.
  h.pve.propose('cas', { pve: 'business', change: { op: 'remove', section: 'requirements', id: 'R3' }, reason: 'Fewer limits.' });
  const doubted = meet(h, 'proposal', 'business', { p: 20 });
  assert.equal(doubted.state, 'closed');
  assert.equal(h.pve.proposals().length, 1);

  // New items below the business PvE must trace back to it.
  assert.throws(() => h.pve.propose('ana', { change: { op: 'create', doc: { id: 'loose', parent: 'business', title: 'Loose', requirements: [{ text: 'Something.', check: 'x' }] } }, reason: 'r' }), /serves/);
  assert.throws(() => h.pve.propose('ana', { change: { op: 'create', doc: { ...funnel, id: 'other', requirements: [{ text: 'x', check: 'y', serves: ['business:R9'] }] } }, reason: 'r' }), /doesn't exist/);

  // With pveLevel 0, the team tightens PvEs below the business one alone.
  h.setPolicy(OWNER, { pveLevel: 0 });
  h.pve.propose('ben', { pve: 'trial', change: { op: 'add', section: 'requirements', item: { text: 'A plan within ten minutes.', check: 'Median time to the first plan.', serves: ['business:P1'] } }, reason: 'From the cohort data.' });
  assert.equal(h.pve.get('trial').version, 1, 'nothing changes before the meeting');
  const tighter = meet(h, 'proposal', 'trial', { p: 70 });
  assert.equal(h.pve.proposal(tighter.decision.work.id).status, 'applied');
  assert.equal(h.pve.get('trial').version, 2);
  assert.equal(tighter.link, null, 'nobody has to answer it');

  // Relaxing, objectives, scope and the business PvE stay with the owner at any level.
  for (const [pve, change] of [
    ['trial', { op: 'remove', section: 'requirements', id: 'R1' }],
    ['trial', { op: 'add', section: 'preferences', item: { text: 'More referrals.' } }],
    ['trial', { op: 'set', field: 'title', value: 'Trial' }],
    ['business', { op: 'add', section: 'requirements', item: { text: 'Answer support within a day.', check: 'Median reply time.' } }],
  ]) {
    h.pve.propose('ben', { pve, change, reason: 'Testing the gate.' });
    const m = meet(h, 'proposal', pve, { p: 70 });
    assert.equal(h.pve.proposal(m.decision.work.id).status, 'pending', `${pve} ${change.op} should wait`);
  }
  // Agents can't write a PvE directly; the owner can.
  assert.throws(() => h.pve.put('ana', { id: 'x', title: 'x' }), /owner/);
  const own = h.pve.propose(OWNER, { pve: 'business', change: { op: 'update', section: 'requirements', id: 'R1', item: { metric: 'refunds/paid <= 8%' } } });
  assert.equal(own.status, 'applied');
});

test('ids are never reused, and every version is kept', () => {
  const { h } = workspace();
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'remove', section: 'requirements', id: 'R3' } });
  const added = h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'requirements', item: { text: 'Support answers within a day.', check: 'Median reply time.' } } });
  assert.equal(added.status, 'applied');
  const doc = h.pve.get('business');
  assert.deepEqual(doc.requirements.map(r => r.id), ['R1', 'R2', 'R4']);
  assert.deepEqual(h.pve.history('business').map(v => v.version), [1, 2, 3]);
  assert.throws(() => h.store.db.prepare('DELETE FROM versions').run(), /append-only/);
});

test('a PvE can be read the way it was in any version', () => {
  const { h } = workspace(), first = structuredClone(h.pve.get('business')), then = structuredClone(withWishes(h));
  assert.deepEqual(h.pve.at('business', 1), first);
  assert.deepEqual(h.pve.at('business', then.version), then);
  assert.equal(h.pve.at('business', then.version + 1), null, 'there is no newer one yet');
  assert.throws(() => h.pve.at('shop', 1), /shop/);

  /* What it asks for is the same when only more is known about a wish. */
  const now = h.pve.foundOut(OWNER, 'business', 'W2', { known: 'seen', source: 'Eight of ten families shop once' });
  assert.deepEqual([now.version, now.wishes[1].known], [then.version + 1, 'seen']);
  assert.equal(asks(now), asks(then));
  assert.notEqual(asks(now), asks(first));
});

test('what isn’t part of a plan and what can go wrong are notes, so a PvE from elsewhere has them too', () => {
  const doc = normalizeDoc({ id: 'x', title: 'X', notes: [
    { heading: 'Afbakening', body: '- Bezorgen aan huis.\n* Advies van een arts.' }, { heading: 'Planning', body: 'Voor de zomer.' },
    { heading: "Risico's", body: '1. Niemand doet mee — Begin met tien gezinnen.\n2) Het duurt te lang.' },
  ] });
  assert.deepEqual(boundariesOf(doc), ['Bezorgen aan huis.', 'Advies van een arts.']);
  assert.deepEqual(risksOf(doc), [{ risk: 'Niemand doet mee', measure: 'Begin met tien gezinnen.' }, { risk: 'Het duurt te lang.', measure: '' }]);

  const own = { boundaries: ['Delivering groceries.'], risks: [{ risk: 'Nobody joins.', measure: 'Ask ten families first.' }, { risk: 'It takes too long.', measure: '' }] };
  const next = normalizeDoc({ ...doc, notes: withNotes(doc.notes, own) });
  assert.deepEqual({ boundaries: boundariesOf(next), risks: risksOf(next) }, own, 'they come back as they went in');
  assert.deepEqual(next.notes.map(n => n.heading), ['Planning', 'Not part of it', 'What can go wrong'], 'and take the place of what was there');
  assert.deepEqual(boundariesOf(fromMarkdown(toMarkdown(next)).doc), own.boundaries, 'also through a file');
  assert.deepEqual(withNotes(next.notes, {}).map(n => n.heading), ['Planning'], 'taken out');
  assert.deepEqual([boundariesOf({}), risksOf({})], [[], []]);
});

test('the trace finds gaps', () => {
  const { h } = workspace();
  const t = h.pve.trace();
  assert.equal(t.summary.items, 7);
  assert.equal(t.summary.noWork, 5, 'requirements and preferences with nothing serving them');
  assert.equal(t.summary.noCheck, 0);
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'requirements', item: { text: 'Be kind.' } } });
  assert.equal(h.pve.trace().summary.noCheck, 1, 'a requirement nobody can check');
});

/* The example business, with the problem it solves, what customers want, and where each item comes from. */
const WISHES = [
  { text: 'Know on Sunday what everyone eats all week.', who: 'Parents who both work', importance: 'high', known: 'heard', source: 'Six parents at the school gate' },
  { text: 'Shop only once.', who: 'Parents who both work' },
];
const withWishes = h => {
  const set = change => h.pve.propose(OWNER, { pve: 'business', change });
  set({ op: 'set', field: 'problem', value: 'Families decide every evening what to eat, and it always ends in a shop.' });
  for (const item of WISHES) set({ op: 'add', section: 'wishes', item });
  set({ op: 'update', section: 'preferences', id: 'P1', item: { from: ['W1', 'W2'] } });
  set({ op: 'update', section: 'requirements', id: 'R1', item: { from: 'W1' } });
  set({ op: 'update', section: 'constraints', id: 'C1', item: { from: ['owner'] } });
  return h.pve.get('business');
};

test('customer wishes come before the requirements, and each item says where it comes from', () => {
  const { h } = workspace();
  const doc = withWishes(h);
  assert.deepEqual(doc.wishes, [{ id: 'W1', ...WISHES[0] }, { id: 'W2', text: 'Shop only once.', who: 'Parents who both work', importance: 'normal', known: 'guess' }]);
  assert.deepEqual([doc.preferences[0].from, doc.requirements[0].from, doc.constraints[0].from], [['W1', 'W2'], ['W1'], ['owner']]);
  /* As a file it is the same PvE, and the wishes stand before what follows from them. */
  const md = toMarkdown(doc);
  assert.match(md, /## The problem to solve\nFamilies decide every evening/);
  assert.match(md, /## Customer wishes\n- \[W1\] Know on Sunday what everyone eats all week\.\n  Who — Parents who both work\n  Importance — high\n  Known — heard: Six parents at the school gate\n- \[W2\] Shop only once\.\n  Who — Parents who both work\n  Known — guess\n/);
  assert.match(md, /Metric — paid\/trial: increase\n  From — W1, W2/);
  assert.ok(md.indexOf('## Customer wishes') < md.indexOf('## Requirements'));
  const read = fromMarkdown(md);
  assert.deepEqual(normalizeDoc({ ...read.doc, id: 'business' }), { ...normalizeDoc(doc), kind: 'business' });
  h.pve.importMarkdown(OWNER, md, { id: 'business' });
  assert.deepEqual(h.pve.get('business').wishes, doc.wishes);
  /* A line that only looks like one of the fields stays part of the text. */
  const loose = fromMarkdown('# X\n## Customer wishes\n- Eat well\n  Importance — it depends\n## Fixed constraints\n- Fresh food\n  From — the market in town\n').doc;
  assert.equal(loose.wishes[0].text, 'Eat well\nImportance — it depends');
  assert.deepEqual([loose.constraints[0].text, loose.constraints[0].from], ['Fresh food\nFrom — the market in town', undefined]);
});

test('a wish is a guess until there is a source for it, and an item comes only from what exists', () => {
  const { h } = workspace();
  const doc = withWishes(h);
  const change = c => applyChange(doc, c);
  const wish = (id, item) => ({ op: 'update', section: 'wishes', id, item });
  assert.throws(() => change(wish('W2', { known: 'heard' })), /W2 is only more than a guess with a source: say who said it/);
  assert.throws(() => change(wish('W2', { known: 'sure', source: 'me' })), /one of: heard, seen, guess/);
  assert.throws(() => change(wish('W2', { importance: 'very' })), /one of: high, normal, low/);
  assert.deepEqual(change(wish('W2', { known: 'seen', source: 'One order a week for 80 of 100\nfamilies' })).wishes[1], { id: 'W2', text: 'Shop only once.', who: 'Parents who both work', importance: 'normal', known: 'seen', source: 'One order a week for 80 of 100 families' });
  assert.equal(change(wish('W1', { known: 'guess' })).wishes[0].source, undefined, 'a guess has no source');
  assert.throws(() => change({ op: 'update', section: 'requirements', id: 'R2', item: { from: ['W9'] } }), /R2 comes from W9, but there is no customer wish W9/);
  assert.throws(() => change({ op: 'update', section: 'requirements', id: 'R2', item: { from: ['the boss'] } }), /isn't where an item can come from/);
  /* Without the wish, what came from it stays: only the reason falls away. */
  const without = change({ op: 'remove', section: 'wishes', id: 'W1' });
  assert.deepEqual([without.preferences[0].from, without.requirements[0].from, without.requirements.length], [['W2'], undefined, 3]);
  const next = applyChange(without, { op: 'add', section: 'wishes', item: { text: 'Eat less meat.' } });
  assert.deepEqual(next.wishes.map(w => w.id), ['W2', 'W3'], 'ids are never reused');
  /* Several changes at once, of which the wish was left out. */
  const both = [{ op: 'add', section: 'wishes', item: { text: 'Eat less meat.' } }, { op: 'add', section: 'preferences', item: { text: 'More plans without meat.', from: ['W3', 'owner'] } }];
  assert.deepEqual(withChanges(doc, both).preferences[2].from, ['W3', 'owner']);
  assert.deepEqual(withChanges(doc, both.slice(1)).preferences[2].from, ['owner']);
});

test('what customers want is the owner’s to confirm, at any level', () => {
  const { h } = workspace();
  withWishes(h);
  h.setPolicy(OWNER, { pveLevel: 0 });
  const change = { op: 'update', section: 'wishes', id: 'W2', item: { known: 'heard', source: 'Three people who stopped' } };
  assert.equal(classifyChange(h.pve.get('business'), change), 'wish');
  h.pve.propose('ana', { pve: 'business', change, reason: 'They said so when they left.' });
  const v = meet(h, 'proposal', 'business', { p: 70 });
  const asked = h.approvals.list({ status: 'pending' })[0];
  assert.match(asked.summary, /^Update business:W2, heard: Three people who stopped \(wish\)\./);
  assert.ok(asked.reasons.includes('What customers want, and how sure that is, is for the owner to confirm.'));
  h.approvals.decide(OWNER, asked.id, 'approve');
  assert.equal(h.pve.get('business').wishes[1].known, 'heard');
  assert.equal(h.meeting.get(v.id).outcome, 1);
  /* Work can serve a wish, and a PvE below the business can answer one. */
  h.pve.put(OWNER, { id: 'list', parent: 'business', title: 'The shopping list', requirements: [{ text: 'One list for the whole week.', check: 'Look at the list.', serves: ['business:W2'] }] });
  h.tasks.create('ana', { pve: 'business', title: 'Ask why people stopped', serves: ['business:W2'] });
  const w = h.pve.trace().wishes.find(x => x.ref === 'business:W2');
  assert.deepEqual([w.answeredBy, w.tasks, w.gaps], [['business:P1', 'list:R1'], ['task-1'], []]);
});

test('wishes weigh by how much they matter, and the trace says what is thin', () => {
  const { h } = workspace();
  /* Without wishes a plan is still a plan: only the two things that would make it stronger are said. */
  const plain = h.pve.trace();
  assert.deepEqual([plain.wishes, plain.summary.noOrigin, plain.thin.map(t => t.kind)], [[], 0, ['problem', 'wishes']]);
  withWishes(h);
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'wishes', item: { text: 'Cook together.', importance: 'low' } } });
  const doc = h.pve.get('business'), t = h.pve.trace();
  assert.deepEqual(weights(doc), { R1: 3, P1: 5 });
  assert.equal(t.items.find(r => r.ref === 'business:P1').weight, 5);
  assert.deepEqual({ ...t.summary }, { items: 7, noCheck: 0, noWork: 5, untraced: 0, failing: 0, wishes: 3, guesses: 2, unanswered: 1, noOrigin: 4 });
  assert.deepEqual(t.thin.map(x => [x.kind, x.ids]), [['guess', ['W2', 'W3']], ['unanswered', ['W3']], ['no_origin', ['R2', 'R3', 'C2', 'P2']]]);
  assert.deepEqual(thinSpots(null), []);
});

test('a PvE from before there were wishes works as it did', () => {
  const { h } = workspace();
  const { wishes: _wishes, problem: _problem, ...old } = h.pve.get('business');
  delete old.seq.W;
  h.store.put('pve', 'business', old, h.now());
  assert.equal(h.pve.list()[0].wishes, 0);
  assert.equal(h.pve.resolve('business:W1'), null);
  assert.equal(h.pve.trace().summary.items, 7);
  assert.equal(withoutHeader(h.pve.markdown('business')), withoutHeader(BUSINESS_MD));
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'wishes', item: { text: 'Shop only once.' } } });
  assert.deepEqual(h.pve.get('business').wishes.map(w => w.id), ['W1']);
});
