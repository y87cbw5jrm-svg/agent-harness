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
    const discount = s.experiments.find(e => e.title === 'First month for €3');
    assert.equal(discount.winner, null);
    assert.match(discount.summary, /^No version wins\. B beat the control on paid\/trial but made less profit per unit/, 'more people pay, less money comes in');
    assert.ok(s.profit > 0);
    assert.deepEqual(s.growth.map(g => g.channel), ['referral'], 'the cooking blog’s referrals are flagged; paid search never is');
    const blog = s.growth[0];
    assert.ok(blog.researched && blog.funded && blog.spent > 0, 'researched first, then funded from its extra profit and spent from');
    assert.ok(s.records.ben.skill < 0, 'overconfidence scores worse than the best fixed guess');
    assert.ok(s.records.cas.skillAfterReveal > s.records.cas.skill, 'hedging, then copying the group, only helps after the reveal');
    assert.deepEqual(s.meetings, { onWork: 25, blocked: 1, answered: 6 }, 'every piece of agent work had a meeting; the false-urgency design was blocked');
    assert.ok(s.events > 150);
    assert.ok(fs.existsSync(path.join(dir, 'report.html')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
