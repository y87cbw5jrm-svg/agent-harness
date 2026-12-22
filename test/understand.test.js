import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../src/understand.js';
import { LENSES } from '../src/lenses.js';
import { OWNER } from '../src/harness.js';
import { renderReport } from '../src/report.js';
import { thinkingView } from '../app/words.js';
import { workspace, analysis, meet } from './helpers.js';

test('the nine lenses come from Wicked Problems, each with three questions', () => {
  assert.deepEqual(LENSES.map(l => l.id), ['lindy', 'selection', 'crowds', 'minority', 'daoist', 'extraction', 'tacit', 'bottlenecks', 'leverage']);
  for (const l of LENSES) assert.equal(l.questions.length, 3, l.id);
});

test('an analysis must follow every step of the method', () => {
  assert.ok(validate(analysis()));
  for (const id of LENSES.map(l => l.id)) {
    const { [id]: left, ...rest } = analysis().lenses;
    assert.throws(() => validate(analysis({ lenses: rest })), new RegExp(`Missing: ${id}`));
  }
  assert.throws(() => validate(analysis({ explanations: [analysis().explanations[0]] })), /at least two competing/);
  const same = analysis().explanations.map(e => ({ ...e, observation: 'Users who plan in week one pay far more often' }));
  assert.throws(() => validate(analysis({ explanations: same })), /predict the same observation/);
  assert.throws(() => validate(analysis({ causeMap: [{ area: 'Trial', drivers: [{ name: 'No plan', causes: [] }] }] })), /underlying cause/);
  assert.throws(() => validate(analysis({ testOrder: { order: ['E1'], why: 'x' } })), /lists every explanation once/);
  assert.throws(() => validate(analysis({ overturn: '' })), /overturn/);
  assert.throws(() => validate(analysis({ cycles: [{ nodes: ['A'], check: 'x' }] })), /at least two steps/);
});

test('an analysis from before the minority rule keeps working', () => {
  const { h } = workspace();
  const { minority, ...eight } = validate(analysis()).lenses;
  const a = h.understand.insert({ ...validate(analysis()), lenses: eight }, OWNER);
  assert.deepEqual(h.understand.get(a.id).lenses, eight);
  assert.equal(h.understand.tests(a.id).tests.length, 2);
  assert.equal(thinkingView(h).few, '');
  assert.doesNotMatch(renderReport(h), /Where a few could decide|undefined/);
  h.understand.save(OWNER, analysis({ lenses: { ...eight, minority: { finding: 'One buyer in each office can say no.', evidence: 'weak' } } }));
  assert.equal(thinkingView(h).few, 'One buyer in each office can say no.');
  assert.match(renderReport(h), /Where a few could decide: One buyer in each office can say no\./);
  h.understand.save(OWNER, analysis({ lenses: { ...eight, minority: { finding: 'Not relevant, because everyone decides alone.' } } }));
  assert.equal(thinkingView(h).few, '', 'the app only mentions a few who could decide when there are any');
});

test('a meeting that was drafting before the minority rule goes on to its end', () => {
  const { minority, ...eight } = analysis().lenses;
  for (const [pick, lenses] of [['ana', 8], ['ben', 9]]) {
    const { h } = workspace();
    h.understand.save('ana', analysis());
    const round = h.meeting.openOn('analysis', '');
    round.drafts[0].draft.lenses = eight; /* as the version before this lens sealed it */
    h.meeting.save(round);
    assert.throws(() => h.understand.save('ben', analysis({ lenses: eight })), /Missing: minority/, 'a new draft looks through every lens');
    const v = meet(h, 'analysis', '', { drafts: { ben: analysis({ conclusion: 'Start with the price.' }) }, pick, p: [70, 30] });
    assert.equal(v.decision.goes, true);
    assert.equal(Object.keys(h.understand.get(v.decision.work.id).lenses).length, lenses);
  }
});

test('the team’s analyses answer findings and turn explanations into hypotheses, in test order', () => {
  const { h } = workspace();
  const f = h.understand.addFinding('ben', { summary: 'Only 4% of trial users pay.', refs: ['business:P1'] });
  assert.equal(h.understand.findings({ open: true }).length, 1);
  const drafted = h.understand.save('ben', analysis({ finding: f.id, testOrder: { order: ['E2', 'E1'], why: 'Price first, for the sake of the test.' } }));
  assert.deepEqual(drafted.work, { kind: 'analysis', subject: f.id, what: 'analysis' });
  assert.equal(drafted.question, `What explains ${f.id}, and what should the team test first?`);
  assert.equal(h.understand.findings({ open: true }).length, 1, 'open until the team decides');
  const v = meet(h, 'analysis', f.id);
  const a = h.understand.get(v.decision.work.id);
  assert.equal(a.id, 'wp-1');
  assert.equal(a.by, 'team');
  assert.equal(a.finding, f.id);
  assert.deepEqual(v.link, { analysis: 'wp-1' }, 'the first test from it scores the team’s forecast');
  assert.equal(h.understand.findings({ open: true }).length, 0, 'the finding has an analysis now');
  const t = h.understand.tests(a.id);
  assert.deepEqual(t.tests.map(x => x.explanation), ['E2', 'E1']);
  assert.equal(t.tests[1].hypothesis, 'If most trial users never make a first plan, then users who plan in week one pay far more often.');
  assert.throws(() => h.understand.addFinding('ben', { summary: 'x', refs: ['business:R9'] }), /doesn't exist/);
  assert.throws(() => h.understand.save('ben', analysis({ finding: 'finding-9' })), /no finding/);
  assert.equal(h.understand.save(OWNER, analysis()).by, OWNER, 'the owner saves an analysis directly');
});
