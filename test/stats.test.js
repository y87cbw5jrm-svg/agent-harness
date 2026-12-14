import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normCdf, normInv, sampleSize, minDetectable, twoProportion, wilson, brier, median, mean } from '../src/stats.js';

const close = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);

test('normal distribution matches known values', () => {
  close(normInv(0.975), 1.959964, 1e-6, 'z 0.975');
  close(normInv(0.8), 0.841621, 1e-6, 'z 0.8');
  close(normInv(0.005), -2.575829, 1e-6, 'z 0.005');
  close(normCdf(1.959964), 0.975, 1e-6, 'cdf');
  for (const p of [0.001, 0.02, 0.3, 0.5, 0.77, 0.99]) close(normCdf(normInv(p)), p, 1e-7, `round trip ${p}`);
  assert.throws(() => normInv(0), RangeError);
});

test('sample sizes match the standard two-proportion formula', () => {
  assert.equal(sampleSize(0.05, 0.06), 8158);
  assert.equal(sampleSize(0.05, 0.075), 1471);
  assert.equal(sampleSize(0.04, 0.055), 3156);
  assert.ok(sampleSize(0.05, 0.06, { alpha: 0.025 }) > 8158, 'a stricter alpha needs more units');
  assert.throws(() => sampleSize(0.05, 0.05), RangeError);
  assert.throws(() => sampleSize(0, 0.05), RangeError);
});

test('the smallest detectable change is consistent with the sample size', () => {
  const n = sampleSize(0.04, 0.055);
  const d = minDetectable(0.04, n);
  close(d, 0.015, 0.0002, 'mde');
  assert.ok(sampleSize(0.04, 0.04 + d) <= n);
  assert.ok(minDetectable(0.04, 3) > 0.5, 'three units detect only huge changes');
  assert.equal(minDetectable(0.04, 0), null, 'no units detect nothing');
  const down = minDetectable(0.3, 2000, { direction: -1 });
  assert.ok(down > 0 && down < 0.3);
});

test('two-proportion test and Wilson interval', () => {
  const t = twoProportion(40, 1000, 60, 1000);
  close(t.diff, 0.02, 1e-12, 'diff');
  close(t.z, 2.052, 0.001, 'z');
  close(t.p, 0.0402, 0.0002, 'p-value');
  assert.ok(t.ci[0] < 0.02 && t.ci[1] > 0.02);
  const same = twoProportion(50, 1000, 50, 1000);
  close(same.p, 1, 1e-6, 'no difference');
  const [lo, hi] = wilson(10, 100, 0.95);
  close(lo, 0.0552, 0.0005, 'wilson low');
  close(hi, 0.1744, 0.0005, 'wilson high');
  assert.deepEqual(wilson(0, 0), [0, 1]);
});

test('Brier score, mean and median', () => {
  assert.equal(brier(0.5, 1), 0.25);
  assert.equal(brier(1, 1), 0);
  close(brier(0.8, 0), 0.64, 1e-12, 'brier');
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 2, 3]), 2.5);
  assert.equal(median([]), null);
  assert.equal(mean([]), null);
  assert.equal(mean([1, 2, 3]), 2);
});
