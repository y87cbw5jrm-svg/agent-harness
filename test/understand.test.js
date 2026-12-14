import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate } from '../src/understand.js';
import { LENSES } from '../src/lenses.js';
import { workspace, analysis } from './helpers.js';

test('the eight lenses come from Wicked Problems, each with three questions', () => {
  assert.deepEqual(LENSES.map(l => l.id), ['lindy', 'selection', 'crowds', 'daoist', 'extraction', 'tacit', 'bottlenecks', 'leverage']);
  for (const l of LENSES) assert.equal(l.questions.length, 3, l.id);
});

test('an analysis must follow every step of the method', () => {
  assert.ok(validate(analysis()));
  const { leverage, ...seven } = analysis().lenses;
  assert.throws(() => validate(analysis({ lenses: seven })), /Missing: leverage/);
  assert.throws(() => validate(analysis({ explanations: [analysis().explanations[0]] })), /at least two competing/);
  const same = analysis().explanations.map(e => ({ ...e, observation: 'Users who plan in week one pay far more often' }));
  assert.throws(() => validate(analysis({ explanations: same })), /predict the same observation/);
  assert.throws(() => validate(analysis({ causeMap: [{ area: 'Trial', drivers: [{ name: 'No plan', causes: [] }] }] })), /underlying cause/);
  assert.throws(() => validate(analysis({ testOrder: { order: ['E1'], why: 'x' } })), /lists every explanation once/);
  assert.throws(() => validate(analysis({ overturn: '' })), /overturn/);
  assert.throws(() => validate(analysis({ cycles: [{ nodes: ['A'], check: 'x' }] })), /at least two steps/);
});

test('saved analyses answer findings and turn explanations into hypotheses, in test order', () => {
  const { h } = workspace();
  const f = h.understand.addFinding('ben', { summary: 'Only 4% of trial users pay.', refs: ['business:P1'] });
  assert.equal(h.understand.findings({ open: true }).length, 1);
  const a = h.understand.save('ben', analysis({ finding: f.id, testOrder: { order: ['E2', 'E1'], why: 'Price first, for the sake of the test.' } }));
  assert.equal(a.id, 'wp-1');
  assert.equal(h.understand.findings({ open: true }).length, 0, 'the finding has an analysis now');
  const t = h.understand.tests(a.id);
  assert.deepEqual(t.tests.map(x => x.explanation), ['E2', 'E1']);
  assert.equal(t.tests[1].hypothesis, 'If most trial users never make a first plan, then users who plan in week one pay far more often.');
  assert.throws(() => h.understand.addFinding('ben', { summary: 'x', refs: ['business:R9'] }), /doesn't exist/);
  assert.throws(() => h.understand.save('ben', analysis({ finding: 'finding-9' })), /no finding/);
});
