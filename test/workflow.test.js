/* The workflow as building blocks: every step can be plugged in, taken out, moved, changed, made and
   shared, each works on its own, and nothing the harness guards can be taken out with them. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { LIBRARY, SETS, REPEATS, MAX_PARTS, MAX_STEPS, STEP_FORMAT, WORKFLOW_FORMAT, checkStep, readShared } from '../src/workflow.js';
import { checkCopy } from '../src/rules.js';
import { workspace, analysis, testSpec, designTest, meet, makes, version, readyTest, feed, DAY } from './helpers.js';

const order = h => h.workflow.get().order.map(s => s.id);
const all = h => h.workflow.get().steps.map(s => s.id);
const refused = (fn, message, code) => assert.throws(fn, e => e.name === 'HarnessError' && message.test(e.message) && (!code || e.code === code), String(message));

const NEWSLETTER = { name: 'Newsletter', task: 'Write this month’s newsletter for families who use the app.', parts: ['Subject line', 'The text'], repeat: 'week', ask: true, seen: true };

test('without a choice the team works as it always did: understand, test, and watch for growth', () => {
  const { h } = workspace();
  const w = h.workflow.get();
  assert.equal(w.name, 'Test and learn');
  assert.equal(w.set, 'test-and-learn');
  assert.deepEqual(w.order.map(s => s.id), ['understand', 'test']);
  assert.deepEqual(w.beside.map(s => s.id), ['growth']);
  assert.equal(h.workflow.next().kind, 'analysis');
  meet(h, 'analysis', '', { drafts: { ana: analysis() } });
  assert.deepEqual(h.workflow.next(), { step: 'test', kind: 'experiment', subject: '', text: '“Test with real people”: draft the next test (experiment_design).' });
});

test('every step that comes with the harness is complete, and every ready-made workflow works at once', () => {
  assert.equal(new Set(LIBRARY.map(s => s.id)).size, LIBRARY.length);
  for (const s of LIBRARY) {
    assert.ok(s.name && s.what && s.rank && s.group, s.id);
    if (s.type !== 'make') continue;
    /* A business model always has its nine parts, and so does a business that is taken apart. */
    assert.ok(s.task.length <= 1000 && s.parts.length >= 1 && s.parts.length <= (s.model || s.apart ? 9 : MAX_PARTS) && s.repeat in REPEATS, s.id);
    assert.equal(new Set(s.parts).size, s.parts.length, s.id);
    /* What customers read waits for the owner's yes, until the owner turns that off. */
    if (s.seen) assert.equal(s.ask, true, s.id);
  }
  for (const set of SETS) {
    const { h } = workspace();
    const w = h.workflow.use(OWNER, set.id);
    assert.deepEqual(w.steps.map(s => s.id), set.steps);
    assert.equal(w.name, set.name);
    assert.equal(w.set, set.id);
    /* The team has something to do straight away, whichever is chosen. */
    assert.ok(h.workflow.next().kind, set.id);
    assert.equal(h.workflow.next().step, set.steps[0]);
    h.close();
  }
});

test('a step goes where it fits best, or where the owner puts it', () => {
  const { h } = workspace();
  h.workflow.plug(OWNER, 'lookback');
  h.workflow.plug(OWNER, 'offer');
  h.workflow.plug(OWNER, 'customers');
  assert.deepEqual(all(h), ['customers', 'understand', 'offer', 'test', 'lookback', 'growth']);
  assert.equal(h.workflow.get().name, 'Your own workflow');
  h.workflow.plug(OWNER, 'funnel', { at: 1 });
  h.workflow.plug(OWNER, 'content', { at: 99 });
  assert.deepEqual(all(h), ['funnel', 'customers', 'understand', 'offer', 'test', 'lookback', 'content', 'growth']);
  h.workflow.move(OWNER, 'content', 2);
  h.workflow.move(OWNER, 'funnel', 99);
  assert.deepEqual(all(h), ['content', 'customers', 'understand', 'offer', 'test', 'lookback', 'funnel', 'growth']);
});

test('what can’t be: a step twice, a step nobody has, an empty workflow, growth in the order, too many steps', () => {
  const { h } = workspace();
  refused(() => h.workflow.plug(OWNER, 'test'), /“Test with real people” is in the workflow already/, 'conflict');
  refused(() => h.workflow.plug(OWNER, 'magic'), /There is no step "magic"\. There are: leverage, customers, apart, understand,/, 'not_found');
  refused(() => h.workflow.unplug(OWNER, 'offer'), /"offer" isn't in the workflow/, 'not_found');
  refused(() => h.workflow.move(OWNER, 'growth', 1), /runs beside the other steps/, 'conflict');
  refused(() => h.workflow.move(OWNER, 'test', 0), /from 1/);
  h.workflow.unplug(OWNER, 'understand');
  refused(() => h.workflow.unplug(OWNER, 'test'), /Keep at least one step for the team to do/, 'conflict');
  assert.deepEqual(all(h), ['test', 'growth'], 'a refused change changes nothing');
  for (let i = 0; all(h).length < MAX_STEPS; i++) h.workflow.plug(OWNER, { name: `Step ${i}`, task: 'Write something.' });
  refused(() => h.workflow.plug(OWNER, 'offer'), /at most 12 steps/, 'conflict');
});

test('only the owner changes the workflow', () => {
  const { h } = workspace();
  for (const fn of ['plug', 'unplug', 'move', 'set', 'use']) refused(() => h.workflow[fn]('ana', 'test', 1), /Only the owner changes the workflow/, 'forbidden');
  assert.equal(h.store.events({ limit: 100 }).filter(e => e.type === 'workflow.changed').length, 0);
  h.workflow.plug(OWNER, 'offer');
  const e = h.store.events({ limit: 100 }).filter(x => x.type === 'workflow.changed').pop();
  assert.deepEqual([e.actor, e.type, e.subject, e.data], [OWNER, 'workflow.changed', 'offer', { what: 'plugged', name: 'The offer' }]);
});

test('a step the team makes something in works through a meeting, and the steps after it read what it made', () => {
  const { h } = workspace();
  h.workflow.plug(OWNER, 'funnel', { at: 1 });
  assert.equal(h.workflow.next().step, 'funnel');
  assert.match(h.workflow.next().text, /make_draft, step "funnel"/);
  const m = makes(h, 'funnel');
  assert.deepEqual([m.id, m.step, m.name, m.status, m.by], ['made-1', 'funnel', 'Marketing and sales funnel', 'in_use', 'team']);
  assert.equal(m.parts.length, 7);
  /* It doesn't wait for a yes, so its forecast has nothing to answer it and isn't scored. */
  const round = h.meeting.madeIt('made', 'made-1');
  assert.equal(round.state, 'closed');
  assert.match(round.decision.unscored, /doesn’t wait for the owner’s yes/);
  assert.equal(h.meeting.toScore().length, 0);
  assert.equal(h.workflow.next().step, 'understand');
  assert.match(h.meeting.kinds.experiment.question().context, /What the team made and works from: made-1 “The funnel” \(Marketing and sales funnel\)/);
  refused(() => h.made.save('ana', 'funnel', version(h, 'funnel')), /“Marketing and sales funnel” is done: made-1/, 'conflict');
});

test('a step can wait for the owner’s yes: the answer scores the team’s forecast, and nothing after it starts before', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  const m = makes(h, 'offer');
  assert.equal(m.status, 'waiting');
  assert.equal(h.approvals.get(m.approval).type, 'made');
  assert.deepEqual([h.workflow.next().step, h.workflow.next().wait], ['offer', 'owner']);
  refused(() => h.made.save('ben', 'pages', version(h, 'pages')), /First comes “The offer”: made-2 waits for the owner’s yes/, 'conflict');
  refused(() => designTest(h, 'ana'), /First comes “The offer”/, 'conflict');
  /* The owner sends it back with what should be different. The forecast that it could be used as it is
     didn't come true, and the team makes it again with those words. */
  refused(() => h.approvals.decide(OWNER, m.approval, 'reject'), /Say what should be different/);
  assert.equal(h.made.get('made-2').status, 'waiting');
  h.approvals.decide(OWNER, m.approval, 'reject', 'Name the price on the first line.');
  assert.equal(h.meeting.madeIt('made', 'made-2').outcome, 0);
  assert.match(h.workflow.next().text, /The owner sent made-2 back: Name the price on the first line\./);
  const again = meet(h, 'make', 'offer', { drafts: { ben: version(h, 'offer', { title: 'Six euros a month' }) }, p: 80 });
  assert.match(again.context, /The owner sent made-2 back: Name the price on the first line\./);
  assert.equal(h.made.use(OWNER, 'made-3').status, 'in_use');
  assert.equal(h.meeting.madeIt('made', 'made-3').outcome, 1);
  assert.deepEqual(h.made.inUse().map(x => x.id), ['made-1', 'made-3']);
  assert.equal(h.workflow.next().step, 'pages');
});

test('the owner changes what was made, sends back what is in use, or goes on without it', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  makes(h, 'offer');
  /* Changed by the owner: the owner's version is in use, and nobody has to answer the request any more. */
  const own = h.made.save(OWNER, 'offer', { ...version(h, 'offer'), title: 'Our offer' });
  assert.deepEqual([own.id, own.by, own.status, own.serves], ['made-3', OWNER, 'in_use', ['business:P1']]);
  assert.equal(h.made.get('made-2').status, 'replaced');
  assert.equal(h.approvals.get('approval-1').status, 'withdrawn');
  assert.equal(h.meeting.madeIt('made', 'made-2').outcome, 0);
  assert.equal(h.workflow.next().step, 'pages');
  /* In use, and still not right. */
  refused(() => h.made.back(OWNER, 'made-1', ' '), /Say what should be different/);
  h.made.back(OWNER, 'made-1', 'Students use it too.');
  assert.deepEqual([h.workflow.next().step, h.made.inUse().map(x => x.id)], ['customers', ['made-3']]);
  makes(h, 'customers');
  assert.equal(h.workflow.next().step, 'pages');
  /* Not needed after all: the team goes on without it. */
  makes(h, 'pages');
  assert.equal(h.workflow.next().wait, 'owner');
  h.made.drop(OWNER, 'made-5');
  assert.equal(h.made.get('made-5').status, 'dropped');
  assert.equal(h.workflow.next().step, 'test');
  refused(() => h.made.drop(OWNER, 'made-5'), /isn’t in use, and doesn’t wait for a yes/);
  /* And wanted after all: the team makes it again. */
  h.made.back(OWNER, 'made-5', 'Shorter, please.');
  refused(() => h.made.back(OWNER, 'made-5', 'Shorter, please.'), /is making made-5 again already/, 'conflict');
  refused(() => h.made.back(OWNER, 'made-2', 'Shorter, please.'), /There is something newer than made-2/, 'conflict');
  assert.deepEqual([h.workflow.next().step, h.workflow.next().kind], ['pages', 'make']);
  /* The owner writes it while the team meets on it: the team doesn't have to any more. */
  h.made.save('ana', 'pages', version(h, 'pages'));
  assert.equal(h.made.save(OWNER, 'pages', version(h, 'pages')).status, 'in_use');
  assert.equal(h.meeting.deciding().length, 0);
  assert.equal(h.meeting.about('make', 'pages').decision.work.id, 'made-5', 'the cancelled meeting isn’t the last one on it');
  assert.equal(h.workflow.next().step, 'test');
  for (const fn of ['use', 'back', 'drop']) refused(() => h.made[fn]('ana', 'made-3', 'x'), /Only the owner/, 'forbidden');
});

test('the owner takes the last change back, and only that one', () => {
  const { h } = workspace();
  const now = () => h.workflow.get().steps.map(s => s.id).join(' ');
  refused(() => h.workflow.undo(OWNER), /no change to take back/, 'conflict');
  h.workflow.plug(OWNER, 'offer');
  refused(() => h.workflow.undo('ana'), /Only the owner/);
  h.workflow.undo(OWNER);
  assert.deepEqual([now(), h.workflow.get().set, h.workflow.canUndo()], ['understand test growth', 'test-and-learn', false]);
  assert.equal(h.workflow.get().by, 'system', 'as if nothing was changed, so Claude may still propose steps');
  /* A change of settings isn't taken back, and neither is what came before it. */
  h.workflow.plug(OWNER, 'offer');
  h.workflow.set(OWNER, 'offer', { note: 'For teachers.', ask: false });
  assert.equal(h.workflow.canUndo(), false);
  /* What the step was told, its choices and its place come back with it. */
  h.workflow.unplug(OWNER, 'offer');
  assert.equal(now(), 'understand test growth');
  h.workflow.undo(OWNER);
  assert.equal(now(), 'understand offer test growth');
  assert.deepEqual([h.workflow.step('offer').note, h.workflow.step('offer').ask], ['For teachers.', false]);
  /* A meeting that a change ended starts anew once the step is back. */
  h.workflow.move(OWNER, 'offer', 1);
  h.meeting.submit('ana', 'make', 'offer', version(h, 'offer'));
  const id = h.meeting.openOn('make', 'offer').id;
  h.workflow.use(OWNER, 'quick-tests');
  assert.equal(h.meeting.get(id).state, 'void');
  h.workflow.undo(OWNER);
  assert.deepEqual([now(), h.meeting.openOn('make', 'offer') || null], ['offer understand test growth', null]);
  /* What was thrown away for good doesn't come back. */
  h.workflow.plug(OWNER, { name: 'Mine', task: 'Make it.' });
  h.workflow.unplug(OWNER, 'own-1');
  h.workflow.forget(OWNER, 'own-1');
  assert.equal(h.workflow.canUndo(), false);
});

test('agents work in the owner’s order; the owner may do anything at any time', () => {
  const { h, clock } = workspace();
  h.workflow.plug(OWNER, 'lookback');
  h.workflow.plug(OWNER, 'funnel', { at: 1 });
  refused(() => designTest(h, 'ana'), /First comes “Marketing and sales funnel”/, 'conflict');
  refused(() => h.made.save('ana', 'lookback', version(h, 'lookback')), /“Look back” comes after the tests/, 'conflict');
  refused(() => h.made.save('ana', 'offer', version(h, 'offer')), /“The offer” isn’t in the owner’s workflow now\. The steps: “Marketing and sales funnel”, /, 'conflict');
  refused(() => h.made.save('ana', 'magic', {}), /There is no step "magic"/, 'not_found');
  assert.equal(h.made.save(OWNER, 'offer', version(h, 'offer')).status, 'in_use');
  h.workflow.unplug(OWNER, 'understand');
  refused(() => h.understand.save('ana', analysis()), /“Understand the problem” isn’t in the owner’s workflow now/, 'conflict');
  assert.equal(h.understand.save(OWNER, analysis()).by, OWNER);
  makes(h, 'funnel');
  /* The look back starts once a test has ended, and again after the next one. */
  const e = readyTest(h);
  h.experiments.launch(OWNER, e.id);
  assert.deepEqual([h.workflow.next().step, h.workflow.next().wait], ['test', 'data']);
  feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.075 } }, { clock });
  assert.equal(h.workflow.next().step, 'lookback');
  refused(() => designTest(h, 'ana'), /First comes “Look back”/, 'conflict');
  assert.equal(makes(h, 'lookback').round, 1);
  assert.equal(h.workflow.next().step, 'test');
  const f = readyTest(h, 'ana', { title: 'The next one' });
  h.experiments.launch(OWNER, f.id);
  feed(h, f.id, { A: { paid: 0.04 }, B: { paid: 0.04 } }, { clock });
  assert.equal(h.workflow.next().step, 'lookback');
});

test('a step can come back every week, or again before every new test', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'content');
  h.workflow.set(OWNER, 'content', { ask: false });
  makes(h, 'customers');
  makes(h, 'content');
  const later = h.workflow.next();
  assert.deepEqual([later.wait, later.text], ['time', 'Every step is done. “Content plan” is due again on 2027-01-11.']);
  clock.advance(6);
  assert.equal(h.workflow.next().wait, 'time');
  clock.advance(1);
  assert.deepEqual([h.workflow.next().step, h.workflow.next().kind], ['content', 'make']);
  makes(h, 'content');
  assert.deepEqual(h.made.list({ step: 'content' }).map(m => m.status), ['replaced', 'in_use']);
  assert.equal(h.workflow.next().wait, 'time');
  /* Before every new test: with the result of the last one. */
  h.workflow.use(OWNER, 'quick-tests');
  h.workflow.plug(OWNER, 'funnel');
  h.workflow.set(OWNER, 'funnel', { repeat: 'round' });
  makes(h, 'funnel');
  const e = readyTest(h);
  h.experiments.launch(OWNER, e.id);
  assert.equal(h.workflow.next().wait, 'data');
  feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.075 } }, { clock });
  assert.equal(h.workflow.next().step, 'funnel');
  /* Without tests there is nothing to come back after. */
  h.workflow.plug(OWNER, 'offer');
  h.workflow.unplug(OWNER, 'test');
  assert.equal(h.workflow.next().step, 'offer');
});

test('looking back waits for a test that has ended, wherever it stands', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, { format: WORKFLOW_FORMAT, steps: ['lookback', 'test'] });
  assert.equal(h.workflow.next().step, 'test');
  assert.equal(h.workflow.view().steps[0].state, 'later');
  refused(() => h.meeting.submit('ana', 'make', 'lookback', version(h, 'lookback')), /starts once a test has ended/, 'conflict');
  h.workflow.use(OWNER, { format: WORKFLOW_FORMAT, steps: ['pages', 'lookback'] });
  h.made.save(OWNER, 'pages', version(h, 'pages'));
  assert.deepEqual([h.workflow.next().wait, h.workflow.view().steps.map(s => s.state)], ['done', ['done', 'later']], 'without a test there is nothing to look back on');
  /* The owner may always write one. */
  assert.equal(h.made.save(OWNER, 'lookback', version(h, 'lookback')).status, 'in_use');
});

test('taking a step out stops its meeting and starts nothing new; what was made stays', () => {
  const { h, clock } = workspace();
  h.workflow.plug(OWNER, 'funnel', { at: 1 });
  h.made.save('ana', 'funnel', version(h, 'funnel'));
  assert.equal(h.meeting.deciding().length, 1);
  h.workflow.unplug(OWNER, 'funnel');
  assert.equal(h.meeting.deciding().length, 0);
  assert.equal(h.meeting.get('round-1').state, 'void');
  assert.match(h.meeting.get('round-1').note, /took this step out/);
  /* Plugged in again, it goes on: with what was made, if there is something. */
  h.workflow.plug(OWNER, 'funnel', { at: 1 });
  makes(h, 'funnel');
  h.workflow.unplug(OWNER, 'funnel');
  assert.deepEqual(h.made.inUse().map(m => m.id), ['made-1']);
  h.workflow.plug(OWNER, 'funnel', { at: 1 });
  assert.equal(h.workflow.next().step, 'understand');
  h.workflow.unplug(OWNER, 'funnel');
  refused(() => h.made.back(OWNER, 'made-1', 'Shorter.'), /isn’t in the workflow, so nobody would make it again/, 'conflict');
  /* A test that runs goes on until it has its answer, and no new one starts. */
  meet(h, 'analysis', '', { drafts: { ana: analysis() } });
  const e = readyTest(h);
  h.experiments.launch(OWNER, e.id);
  h.workflow.unplug(OWNER, 'test');
  assert.equal(h.experiments.get(e.id).status, 'running');
  refused(() => designTest(h, 'ana'), /“Test with real people” isn’t in the owner’s workflow now/, 'conflict');
  feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.075 } }, { clock });
  assert.equal(h.experiments.get(e.id).status, 'concluded');
  assert.deepEqual([h.workflow.next().step, h.workflow.next().kind], ['understand', 'analysis']);
});

test('without the first step the team tests straight from the plan; plugged in later, it starts from the newest result', () => {
  const { h, clock } = workspace();
  h.workflow.use(OWNER, 'quick-tests');
  for (const title of ['One', 'Two']) {
    const e = readyTest(h, 'ana', { title });
    h.experiments.launch(OWNER, e.id);
    feed(h, e.id, { A: { paid: 0.04 }, B: { paid: 0.075 } }, { clock });
    assert.equal(h.workflow.next().kind, 'experiment');
  }
  assert.equal(h.understand.findings({ open: true }).length, 2);
  h.workflow.plug(OWNER, 'understand');
  const open = h.understand.findings({ open: true });
  assert.deepEqual([open.length, h.workflow.next().subject], [1, open[0].id]);
  assert.match(open[0].summary, /^Two/);
  assert.equal(h.understand.findings().length, 2, 'the older one is still there to read');
});

test('watching for growth works without the first step, and stops when it is taken out', () => {
  const rows = (h, from, weeks, per) => h.data.ingest(OWNER, 'analytics', Array.from({ length: weeks * 7 }, (_, i) => {
    const at = new Date(Date.parse(from) + i * DAY).toISOString();
    return { id: `s-${at}`, at, metric: 'exposures', value: per, channel: 'organic_search' };
  }));
  const { h, clock } = workspace({ sources: false });
  h.data.addSource(OWNER, { id: 'analytics', kind: 'analytics', provides: ['exposures'] });
  h.workflow.use(OWNER, 'quick-tests');
  clock.advance(7 * 11);
  rows(h, '2027-01-04T12:00:00Z', 8, 20);
  rows(h, '2027-03-01T12:00:00Z', 2, 60);
  h.tick();
  assert.equal(h.growth.get('growth-1').status, 'flagged');
  assert.deepEqual([h.workflow.next().step, h.workflow.next().subject], ['growth', 'finding-1']);
  /* Its research is its own: the team may do it without the step that understands the business. */
  h.understand.save('ana', analysis({ finding: 'finding-1' }));
  assert.equal(h.meeting.deciding().length, 1);
  h.workflow.unplug(OWNER, 'growth');
  assert.equal(h.meeting.deciding().length, 0);
  assert.equal(h.growth.get('growth-1').status, 'closed');
  assert.equal(h.understand.findings({ open: true }).length, 0);
  assert.equal(h.workflow.next().step, 'test');
  h.tick();
  assert.equal(h.growth.list({ open: true }).length, 0);
  /* Plugged in again, it looks at the last week at once. */
  h.workflow.plug(OWNER, 'growth');
  h.tick();
  assert.equal(h.growth.get('growth-2').status, 'flagged');
});

test('a step of the owner’s own is only text, works like the others, and can change', () => {
  const { h } = workspace();
  const odd = checkStep({ ...NEWSLETTER, type: 'test', id: 'test', run: 'rm -rf /', rank: 1, parts: ['Subject line', 'Subject line', '', 'The text'] });
  assert.deepEqual(odd, { ...NEWSLETTER, what: '' });
  assert.deepEqual(checkStep({ name: 'Slogan', task: 'Write a slogan.' }), { name: 'Slogan', what: '', task: 'Write a slogan.', parts: ['The text'], repeat: 'once', ask: false, seen: false });
  assert.equal(checkStep({ name: 'Slogan', task: 'Write a slogan.', seen: true }).ask, true, 'what customers read waits for a yes, unless the owner says otherwise');
  refused(() => checkStep({ name: 'Slogan' }), /Say what the team should make/);
  refused(() => checkStep({ task: 'x' }), /Give the step a name/);
  refused(() => checkStep({ ...NEWSLETTER, parts: Array.from({ length: 9 }, (_, i) => `Part ${i}`) }), /at most 8 parts/);
  refused(() => checkStep({ ...NEWSLETTER, repeat: 'hourly' }), /How often is one of: once, round, week/);
  const w = h.workflow.plug(OWNER, NEWSLETTER);
  assert.deepEqual(w.steps.map(s => s.id), ['understand', 'own-1', 'test', 'growth']);
  h.workflow.move(OWNER, 'own-1', 1);
  h.made.save('ana', 'own-1', version(h, 'own-1'));
  /* What the team should know changes nothing about the meeting; what the step asks for starts it again. */
  h.workflow.set(OWNER, 'own-1', { note: 'We also ship to Belgium.' });
  assert.equal(h.meeting.deciding().length, 1);
  h.workflow.set(OWNER, 'own-1', { parts: ['Subject line', 'The text', 'The button'] });
  assert.equal(h.meeting.deciding().length, 0);
  assert.match(h.meeting.get('round-1').note, /changed this step/);
  const v = meet(h, 'make', 'own-1', { drafts: { ana: version(h, 'own-1') } });
  assert.match(v.context, /The owner says about this step: We also ship to Belgium\./);
  assert.equal(h.made.get('made-1').parts.length, 3);
  /* It stays the owner's when it is taken out, until the owner throws it away. */
  refused(() => h.workflow.forget(OWNER, 'own-1'), /take it out first/, 'conflict');
  h.workflow.unplug(OWNER, 'own-1');
  assert.ok(h.workflow.library().some(s => s.id === 'own-1' && !s.plugged));
  h.workflow.forget(OWNER, 'own-1');
  assert.ok(!h.workflow.library().some(s => s.id === 'own-1'));
  assert.equal(h.made.get('made-1').name, 'Newsletter');
});

test('the choices of a step: what the team should know, how often, and whether it waits', () => {
  const { h } = workspace();
  h.workflow.plug(OWNER, 'content');
  h.workflow.set(OWNER, 'content', { note: '  Only Instagram.  ', repeat: 'once', ask: false });
  const s = h.workflow.step('content');
  assert.deepEqual([s.note, s.repeat, s.ask], ['Only Instagram.', 'once', false]);
  refused(() => h.workflow.set(OWNER, 'content', { repeat: 'daily' }), /How often is one of/);
  refused(() => h.workflow.set(OWNER, 'content', { task: 'Something else.' }), /comes with the harness/, 'conflict');
  refused(() => h.workflow.set(OWNER, 'test', { ask: false }), /“Test with real people” has no such choice/, 'conflict');
  h.workflow.set(OWNER, 'test', { note: 'Never test the price.' });
  assert.match(h.meeting.call(OWNER, 'experiment').context, /The owner says about this step: Never test the price\./);
  /* Another ready-made workflow keeps what the team should know. */
  h.workflow.use(OWNER, 'content');
  assert.deepEqual([h.workflow.step('content').note, h.workflow.step('content').repeat], ['Only Instagram.', 'week']);
});

test('steps and workflows can be shared, without what is about this business', () => {
  const a = workspace().h, b = workspace().h;
  a.workflow.plug(OWNER, NEWSLETTER);
  a.workflow.plug(OWNER, 'funnel');
  a.workflow.set(OWNER, 'funnel', { note: 'Our margin is 40%.', ask: true });
  a.workflow.set(OWNER, 'own-1', { note: 'Our margin is 40%.' });
  const step = a.workflow.share('own-1'), flow = a.workflow.share();
  assert.deepEqual(step, { format: STEP_FORMAT, ...NEWSLETTER });
  assert.deepEqual(flow, { format: WORKFLOW_FORMAT, name: 'Your own workflow', steps: ['understand', { step: 'funnel', ask: true }, { ...NEWSLETTER }, 'test', 'growth'] });
  assert.doesNotMatch(JSON.stringify([step, flow]), /40%/);
  /* Someone else plugs in the step, or uses the whole workflow. Copied from a chat, it may stand in a block. */
  b.workflow.plug(OWNER, readShared('```json\n' + JSON.stringify(step, null, 2) + '\n```').step);
  assert.deepEqual(all(b), ['understand', 'own-1', 'test', 'growth']);
  b.workflow.use(OWNER, JSON.parse(JSON.stringify({ ...flow, name: 'Anna’s way' })));
  assert.deepEqual(all(b), ['understand', 'funnel', 'own-1', 'test', 'growth'], 'the same step twice is one step');
  assert.equal(b.workflow.get().name, 'Anna’s way');
  b.workflow.unplug(OWNER, 'growth');
  assert.equal(b.workflow.get().name, 'Anna’s way', 'it is still theirs, with a change');
  b.workflow.use(OWNER, 'new-business');
  b.workflow.unplug(OWNER, 'growth');
  assert.equal(b.workflow.get().name, 'Your own workflow');
  b.workflow.use(OWNER, { ...flow, name: 'Anna’s way' });
  assert.equal(b.workflow.step('funnel').ask, true);
  for (const bad of ['hello', '{', '[]', '{}', '{"format":"other@1"}']) refused(() => readShared(bad), /isn’t a step or a workflow/);
  refused(() => readShared(''), /Paste a step or a workflow first/);
  refused(() => readShared({ format: WORKFLOW_FORMAT, steps: [] }), /1 to 12 steps/);
  refused(() => readShared({ format: STEP_FORMAT, step: 'magic' }), /no step called "magic"/, 'not_found');
  refused(() => b.workflow.plug(OWNER, flow), /That is a workflow, not one step/, 'conflict');
  refused(() => b.workflow.use(OWNER, step), /That is one step, not a workflow/, 'conflict');
  refused(() => b.workflow.use(OWNER, { format: WORKFLOW_FORMAT, steps: ['test', 'test'] }), /only once/);
});

test('what customers will read holds to the rules for a page', () => {
  assert.deepEqual(checkCopy('Plan your week in five minutes. Stop whenever you like.'), []);
  assert.match(checkCopy('Hurry, only 3 left!')[0], /It says "only 3 left"/);
  assert.match(checkCopy('No thanks, I don’t want to save money')[0], /mustn’t shame/);
  const { h } = workspace();
  h.workflow.plug(OWNER, 'pages', { at: 1 });
  const bad = version(h, 'pages', { title: 'Last chance' });
  refused(() => h.made.save('ana', 'pages', bad), /It says "Last chance"/, 'invalid');
  assert.equal(h.meeting.deciding().length, 0);
  /* What isn't for customers may talk about it. */
  h.workflow.plug(OWNER, 'funnel', { at: 1 });
  h.made.save('ana', 'funnel', version(h, 'funnel', { title: 'Never say “last chance”' }));
  /* In another language every part may have another name: then its place says which one it is. */
  const dutch = ['Hoe mensen je vinden', 'Wat ze zien', 'De eerste stap', 'Hoe ze kiezen', 'Na het kopen', 'Terugkomen', 'De zwakste plek'];
  assert.deepEqual(h.made.check({ ...version(h, 'funnel'), parts: dutch.map(name => ({ name, text: name })) }, 'funnel').parts[6], { name: 'The weakest stage, and what to test there', text: 'De zwakste plek' });
  /* Every part is needed, and it serves something in the PvE. */
  refused(() => h.made.save('ben', 'funnel', { ...version(h, 'funnel'), parts: [{ name: 'How people find you', text: 'Search.' }] }), /needs every part\. Missing: What they see first, The first small step/);
  refused(() => h.made.save('ben', 'funnel', version(h, 'funnel', { serves: [] })), /Say what in the PvE it serves/);
  refused(() => h.made.save('ben', 'funnel', version(h, 'funnel', { serves: ['business:P99'] })), /business:P99 doesn't exist/, 'not_found');
});

test('Claude proposes steps with the plan; from the owner’s first change on, only the owner does', () => {
  const { h } = workspace();
  assert.deepEqual(h.workflow.propose(['customers', NEWSLETTER, 'test']).steps.map(s => s.id), ['customers', 'own-1', 'test']);
  assert.deepEqual(h.workflow.propose(['test', { ...NEWSLETTER, name: 'Monthly newsletter' }, 'growth']).steps.map(s => s.id), ['test', 'own-2', 'growth']);
  assert.ok(!h.workflow.library().some(s => s.id === 'own-1'), 'what was proposed before is gone');
  assert.deepEqual(h.workflow.propose(['test', 'test', 'growth', { ...NEWSLETTER, name: 'Monthly newsletter' }]).steps.map(s => s.id), ['test', 'own-2', 'growth'], 'the same step twice is one step');
  refused(() => h.workflow.propose(['magic']), /no step called "magic"/);
  refused(() => h.workflow.propose(['growth']), /Keep at least one step/);
  assert.deepEqual(all(h), ['test', 'own-2', 'growth']);
  h.workflow.move(OWNER, 'own-2', 1);
  h.workflow.propose(['understand', 'test']);
  assert.deepEqual(all(h), ['own-2', 'test', 'growth']);
});

test('everyone can read the workflow: every step, where it is, and what comes next', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'funnel');
  h.workflow.unplug(OWNER, 'beachhead');
  h.workflow.set(OWNER, 'funnel', { ask: true, note: 'Mind the price page.' });
  const states = () => Object.fromEntries(h.workflow.view().steps.map(s => [s.step, s.state]));
  assert.deepEqual(states(), { funnel: 'now', understand: 'later', test: 'later', lookback: 'later', growth: 'beside' });
  assert.equal(h.workflow.view('ana').next, '“Marketing and sales funnel”: draft your version (make_draft, step "funnel").');
  assert.equal(h.workflow.view(OWNER).next, '“Marketing and sales funnel”: the team makes it.');
  makes(h, 'funnel');
  assert.equal(h.status(OWNER).workflow.next, '“Marketing and sales funnel”: made-1 waits for your yes.');
  assert.equal(h.status('ana').workflow.next, '“Marketing and sales funnel”: made-1 waits for the owner’s yes.');
  assert.deepEqual(states(), { funnel: 'waiting', understand: 'later', test: 'later', lookback: 'later', growth: 'beside' });
  h.made.use(OWNER, 'made-1');
  h.understand.save('ana', analysis());
  assert.deepEqual(states(), { funnel: 'done', understand: 'now', test: 'later', lookback: 'later', growth: 'beside' });
  meet(h, 'analysis', '');
  const e = readyTest(h);
  h.experiments.launch(OWNER, e.id);
  assert.deepEqual(states(), { funnel: 'done', understand: 'done', test: 'running', lookback: 'later', growth: 'beside' });
  const v = h.workflow.view();
  assert.equal(v.name, 'Marketing and sales funnel');
  const s = v.steps[0];
  assert.deepEqual([s.ownerSays, s.waitsForOwner, s.repeat, s.made], ['Mind the price page.', true, 'once', { id: 'made-1', title: 'The funnel', status: 'in_use' }]);
  assert.match(v.next, /exp-1 is running, and the owner’s data decides it/);
  assert.match(h.workflow.view(OWNER).next, /exp-1 is running, and your data decides it/);
});

test('a saved business keeps its steps and what was made, in the memory of a browser too', () => {
  const store = new MemoryStore();
  const { h } = workspace();
  const m = new Harness({ store, now: h.clock });
  m.init(OWNER, { name: 'Weekly meal planner' });
  for (const id of ['ana', 'ben', 'cas']) m.addAgent(OWNER, id, { model: 'test' });
  m.pve.importMarkdown(OWNER, h.pve.markdown('business'), { id: 'business' });
  m.workflow.plug(OWNER, NEWSLETTER, { at: 1 });
  makes(m, 'own-1');
  const again = new Harness({ store: MemoryStore.load(JSON.parse(JSON.stringify(store.dump()))), now: h.clock });
  assert.deepEqual(again.workflow.view(), m.workflow.view());
  assert.deepEqual(again.made.list(), m.made.list());
  /* A step from a later version of the harness that this one doesn't know is passed over. */
  const w = m.store.get('meta', 'workflow');
  m.store.put('meta', 'workflow', { ...w, steps: [{ id: 'from-the-future' }, ...w.steps] }, m.now());
  assert.deepEqual(all(m), ['own-1', 'understand', 'test', 'growth']);
});
