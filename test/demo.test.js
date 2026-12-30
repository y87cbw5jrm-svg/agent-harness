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
    assert.equal(s.team.level, 1, 'the team earns level 1 from its scored forecasts');
    const guided = s.experiments.find(e => e.title === 'Guided first week');
    assert.equal(guided.winner, 'B', 'the guided first week, as the team drafted it without false urgency, wins');
    assert.equal(s.experiments.filter(e => e.status === 'stopped').length, 1, 'one test stopped by a guardrail');
    const discount = s.experiments.find(e => e.title === 'First month for €3');
    assert.equal(discount.revision, 2, 'the team rewrote the discount after the launch checks blocked it');
    assert.equal(discount.winner, null);
    assert.match(discount.summary, /^No version wins\. B beat the control on paid\/trial but made less profit per unit/, 'more people pay, less money comes in');
    assert.ok(s.profit > 0);
    assert.deepEqual(s.growth.map(g => g.channel), ['referral'], 'the cooking blog’s referrals are flagged; paid search never is');
    const blog = s.growth[0];
    assert.ok(blog.researched && blog.funded && blog.spent > 0, 'researched first, then funded from its extra profit and spent from');
    assert.ok(s.records.cas.skill < 0, 'hedging near 50% scores worse than the best fixed guess');
    assert.ok(s.records.cas.skillAfterReveal > s.records.cas.skill, 'hedging, then moving toward the evidence, only helps after the talk');
    assert.deepEqual(s.ui, ['business:C3 shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page'], 'the team agreed on a UI kit before anyone designed a page');
    assert.deepEqual(s.meetings, { onWork: 26, wentAhead: 25, notAhead: 1, cancelled: 2, scored: 16, drafts: 33, merged: 3, drawnWon: 1 },
      'every piece of work had a meeting: one draft turned down, three drafts merged, and once the draft drawn at random won');
    assert.deepEqual(s.workflow, ['leverage', 'funnel', 'own-1', 'understand', 'test', 'pitstop', 'growth'], 'the owner plugged in four steps after the season');
    assert.deepEqual(s.made, ['made-1 funnel in_use', 'made-2 own-1 sent_back', 'made-3 own-1 in_use', 'made-4 leverage failed', 'made-5 leverage in_use', 'made-6 pitstop in_use'],
      'the guest recipe waited for the owner, went back, and came again; the first idea from the map was tried and dropped, the second held');
    assert.deepEqual([s.saves.guess, s.saves.found].map(x => [x.amount, x.every, x.worth, x.known]), [[20, 'week', null, 'guess'], [17, 'week', 5, 'heard']],
      'the team guessed what the second idea is worth to people, and the owner asked them');
    assert.deepEqual(s.beliefs, ['People walk back and forth, because their list isn’t in the order of the shop: wrong', 'Neighbours would gladly take turns, and nobody dares to ask: edge'],
      'the same two tests showed who was right about what most people think: first they were, and then ben was');
    assert.deepEqual(s.pit, { advice: 'change', decided: 'change', changes: [1, 2], thin: 2, thinAfter: 0 }, 'at the pit stop a wish that was a guess got its source and its answer, and the owner left out one change');
    assert.deepEqual([s.seats.seats, s.seats.active, s.seats.waiting], [4, ['ana', 'ben', 'cas', 'dex'], []], 'dex waited all season, and the bigger budget seats him');
    assert.ok(s.events > 150);
    assert.ok(fs.existsSync(path.join(dir, 'report.html')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
