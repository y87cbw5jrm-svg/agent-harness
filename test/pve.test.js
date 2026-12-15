import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { parseMetric, formatMetric, isRate, meets, classifyChange, fromMarkdown, toMarkdown, normalizeDoc } from '../src/pve.js';
import { OWNER } from '../src/harness.js';
import { workspace, meet, BUSINESS_MD, ROOT } from './helpers.js';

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

test('the example PvE survives import and export unchanged', () => {
  const { h } = workspace();
  const doc = h.pve.get('business');
  assert.equal(doc.requirements.length, 3);
  assert.equal(doc.constraints.length, 2);
  assert.equal(doc.preferences.length, 2);
  assert.equal(withoutHeader(h.pve.markdown('business')), withoutHeader(BUSINESS_MD));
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

test('the trace finds gaps', () => {
  const { h } = workspace();
  const t = h.pve.trace();
  assert.equal(t.summary.items, 7);
  assert.equal(t.summary.noWork, 5, 'requirements and preferences with nothing serving them');
  assert.equal(t.summary.noCheck, 0);
  h.pve.propose(OWNER, { pve: 'business', change: { op: 'add', section: 'requirements', item: { text: 'Be kind.' } } });
  assert.equal(h.pve.trace().summary.noCheck, 1, 'a requirement nobody can check');
});
