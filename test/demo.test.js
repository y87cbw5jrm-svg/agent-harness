import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runDemo } from '../examples/demo.js';

test('the demo runs a season and tells the intended story', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harness-demo-'));
  try {
    const s = await runDemo({ out: dir, quiet: true });
    assert.deepEqual(s.levels, { ana: 1, ben: 0, cas: 0 }, 'the careful forecaster earns autonomy; overconfidence and hedging don’t');
    assert.equal(s.experiments[1].winner, 'B', 'the guided first week wins');
    assert.equal(s.experiments.filter(e => e.status === 'stopped').length, 1, 'one test stopped by a guardrail');
    assert.ok(s.records.ben.skill < 0, 'overconfidence scores worse than the best fixed guess');
    assert.ok(s.records.cas.skillAfterReveal > s.records.cas.skill, 'hedging, then copying the group, only helps after the reveal');
    assert.ok(s.events > 150);
    assert.ok(fs.existsSync(path.join(dir, 'report.html')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
