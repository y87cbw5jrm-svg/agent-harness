/* What is at stake says how a decision is taken, in every step where somebody can lose something: small things go to
   real people at once, side by side, and with high stakes the team judges first and the owner decides. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER, SYSTEM } from '../src/harness.js';
import { careful, checkDangers, checkStakes, mostOf, reasonsOf, stakesRows, stakesText, weigh, whyText } from '../src/stakes.js';
import { workspace, analysis, version, makes, meet, sheet } from './helpers.js';
import { canLose, small } from './stakes.js';

const room = { total: 200, most: 20, lost: 0, open: 0, left: 200, hours: 6 };
const checked = (more, known) => checkStakes(small(more), known);

test('four questions decide, and one “no” is enough to make the stakes high', () => {
  const of = more => { const { small: ok, why } = weigh(checked(more), room); return [ok, why.map(w => w.of)]; };
  assert.deepEqual(of(), [true, []]);
  assert.deepEqual(of({ money: 20 }), [true, []], 'a tenth of what the owner can miss, so there is enough for ten tries');
  assert.deepEqual(of({ money: 21 }), [false, ['lose']]);
  assert.deepEqual(of({ hours: 7 }), [false, ['lose']], 'the owner’s own hours count too');
  assert.deepEqual(of({ undo: '' }), [false, ['undo']]);
  for (const no of ['No', 'nothing', 'It can’t be undone.', "can't", 'Not']) assert.deepEqual(of({ undo: no }), [false, ['undo']], no);
  assert.deepEqual(of({ whose: 'customers' }), [false, ['whose']]);
  assert.deepEqual(of({ whose: 'others' }), [false, ['whose']]);
  assert.deepEqual(of({ days: 14 }), [true, []]);
  assert.deepEqual(of({ days: 15 }), [false, ['soon']]);
  assert.deepEqual(of({ money: 500, undo: '', whose: 'customers', days: 90 })[1], ['lose', 'undo', 'whose', 'soon']);
  assert.deepEqual(weigh(checked({ money: 15 }), { ...room, left: 10 }).why, [{ of: 'lose', is: 'left', money: 15, left: 10 }], 'and with what is left');
  assert.equal(mostOf(200), 20);
  assert.equal(mostOf(33), 3.3);
  assert.equal(weigh(checked({ money: 0 }), { ...room, total: 0, most: 0, left: 0 }).small, true, 'who can miss nothing can still try what costs nothing');
  assert.equal(weigh(checked({ money: 1 }), { ...room, total: 0, most: 0, left: 0 }).small, false);
});

test('every answer has to be there, and what the harness knows itself counts for more than what an agent says', () => {
  assert.throws(() => checkStakes(undefined), /Say what is at stake, as stakes: \{ money, hours, undo, whose, days, worst, smaller \}/);
  for (const [more, say] of [[{ money: '' }, /stakes\.money is a number/], [{ hours: -1 }, /stakes\.hours is a number/], [{ days: 'soon' }, /stakes\.days is a number/], [{ undo: true }, /how it is undone/], [{ whose: 'nobody' }, /who pays when it goes wrong/], [{ worst: ' ' }, /what happens when it goes wrong/]]) assert.throws(() => checked(more), say);
  assert.equal(checked({ whose: 'Owner' }).whose, 'us');
  assert.deepEqual([checked({ money: 0 }, { money: 8 }).money, checked({ hours: 0 }, { hours: 2 }).hours, checked({ days: 1 }, { days: 30 }).days], [8, 2, 30]);
  assert.throws(() => checked({ money: 5 }, { free: true }), /costs no money: stakes\.money is 0/);
  assert.equal(checked({ days: 60 }, { run: 60, days: 9 }).days, 9, 'how long being sure would take says nothing about a small test');
  assert.equal(checked({ days: 90 }, { run: 60, days: 9 }).days, 90, 'but something that only shows after that does');
  assert.deepEqual(weigh(checked(), room, { why: ['Versions have different prices.'] }).why, [{ of: 'known', text: 'Versions have different prices.' }]);
});

test('in words: why it is high, the four answers, and the reasons the owner gets', () => {
  const s = checked({ money: 150, hours: 7, undo: '', whose: 'customers', days: 60, worst: 'Families pay and get nothing', smaller: 'a week says nothing about a year' }), { why } = weigh(s, room);
  assert.deepEqual(whyText(why, 'EUR'), ['It can cost €150, and one try may cost at most €20.', 'It takes 7 hours of the owner’s time, and there are 6 hours a week for trying things out.', 'It can’t be undone.', 'When it goes wrong, customers pay for it.', 'It takes 60 days before it shows what it did.']);
  assert.match(whyText(why, 'EUR', { you: true }).join(' '), /7 hours of your time.*your customers pay for it/);
  assert.deepEqual(reasonsOf(s, why.slice(2, 3), 'EUR'), ['Too much can be lost with this for the team to decide it alone. It can’t be undone.', 'When it goes wrong: Families pay and get nothing.', 'Why nothing smaller would show it: a week says nothing about a year.']);
  assert.deepEqual(stakesRows(s, why, 'EUR', { you: true }), [['Costs at most', '€150 and 7 hours', false], ['To undo it', 'It can’t be undone.', false], ['Whose loss', 'Your customers’', false], ['It shows', 'Within 60 days', false]]);
  assert.deepEqual(stakesRows(checked({ hours: 0 }), [], 'EUR').map(r => r.slice(1)), [['Nothing', true], ['Take it off the page again.', true], ['The business’s own', true], ['Within 7 days', true]]);
  assert.equal(stakesText(checked({ money: 2.5, hours: 0.5 }), 'EUR'), 'At most €2.50 and 30 minutes. Undone: Take it off the page again. Who pays when it goes wrong: the business itself. It shows within 7 days. When it goes wrong: A few people see an offer they don’t want.');
  assert.deepEqual(careful(checked({ money: 5, whose: 'others', days: 2 }), checked({ money: 9, undo: '', days: 1 })), { money: 9, hours: 1, undo: '', whose: 'others', days: 2, worst: 'A few people see an offer they don’t want.' }, 'two agents with the same draft: the most careful answers count');
});

test('a danger names one of the four; that something may not work is no danger', () => {
  assert.deepEqual(checkDangers([{ item: 'a', which: 'Whose', what: ' Children see it. ' }], ['a', 'b']), [{ item: 'a', which: 'whose', what: 'Children see it.' }]);
  assert.deepEqual(checkDangers([{ which: 'undo', what: 'It stays online.' }], ['a'])[0].item, 'a', 'with one draft it is clear which');
  assert.deepEqual(checkDangers(undefined, ['a']), []);
  assert.throws(() => checkDangers([{ item: 'c', which: 'undo', what: 'x' }], ['a', 'b']), /isn’t a draft here/);
  assert.throws(() => checkDangers([{ item: 'a', which: 'chance', what: 'Nobody will want it.' }], ['a', 'b']), /That it may not work is no danger/);
  assert.throws(() => checkDangers([{ item: 'a', which: 'lose' }], ['a', 'b']), /what would happen, and to whom/);
  assert.throws(() => checkDangers([{ item: 'a', which: 'lose', what: 'x' }, { item: 'a', which: 'undo', what: 'y' }], ['a', 'b']), /One danger for each draft/);
});

test('without a total in the plan everything goes as it always did, and nobody has to say what is at stake', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  assert.equal(h.tries.room(), null);
  const v = h.made.save('ana', 'offer', version(h, 'offer', { stakes: small() }));
  assert.equal(v.canMiss, undefined);
  assert.doesNotMatch(v.next || '', /stakes/);
  for (const a of ['ben', 'cas']) h.meeting.pass(a, v.id);
  assert.equal(h.meeting.view('ana', v.id).state, 'round1', 'one draft: straight to the estimates, as before');
  const m = makes(h, 'offer');
  assert.deepEqual([m.status, m.stakes, h.tries.list().length], ['waiting', undefined, 0]);
  assert.deepEqual(h.approvals.list({ status: 'pending' })[0].reasons, ['“The offer” waits for your yes before the team works from it.']);
  assert.equal(h.status(OWNER).canLose, undefined);
});

test('the total is a limit in the plan: the owner sets it, and the team can only ask to make it smaller', () => {
  const { h } = workspace();
  canLose(h, 200, 6);
  assert.deepEqual(h.tries.room(), { total: 200, ref: 'business:C3', most: 20, lost: 0, open: 0, left: 200, hours: 6 });
  const change = n => ({ pve: 'business', reason: 'We learn more that way.', change: { op: 'update', section: 'constraints', id: 'C3', item: { text: `Trying things out may cost at most €${n} in all.`, metric: `to_lose <= ${n}` } } });
  h.setPolicy(OWNER, { launchLevel: 0, pveLevel: 0 });
  const p = meet(h, 'proposal', 'business', { drafts: { ana: change(400) }, p: 80 });
  assert.equal(p.decision.work.waiting, 'approval-1', 'more to lose is the owner’s to say, at every level');
  assert.equal(h.tries.room().total, 200);
  h.approvals.decide(OWNER, 'approval-1', 'approve');
  assert.equal(h.tries.room().total, 400);
  assert.deepEqual(h.status(OWNER).canLose, { inAll: 400, lostSoFar: 0, runningNow: 0, left: 400, mostForOne: 40, ownerHoursAWeek: 6, currency: 'EUR' });
});

test('an analysis or a change to the plan loses nobody anything, so nobody is asked', () => {
  const { h } = workspace();
  canLose(h);
  const v = h.understand.save('ana', analysis());
  assert.equal(v.canMiss, undefined);
  for (const a of ['ben', 'cas']) h.meeting.pass(a, v.id);
  assert.equal(h.meeting.view('ana', v.id).state, 'round1');
  h.workflow.use(OWNER, 'new-business');
  assert.equal(h.meeting.call(SYSTEM, 'make', 'customers').canMiss, undefined, 'and neither does a text only the team reads');
});

test('a meeting with something at stake: every draft says so, in private, and high stakes need a reason first', () => {
  const { h } = workspace();
  canLose(h);
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  const id = h.meeting.call(SYSTEM, 'make', 'offer').id, draft = (a, more, stakes) => h.meeting.draft(a, id, version(h, 'offer', { ...more, ...(stakes ? { stakes: small(stakes) } : {}) }));
  assert.deepEqual(h.meeting.view('ana', id).canMiss, { inAll: 200, left: 200, mostForOne: 20, ownerHoursAWeek: 8, currency: 'EUR' });
  assert.match(h.meeting.view('ana', id).next, /Say in stakes what can be lost with it.*make yours as small as it can be and still show something/);
  assert.throws(() => draft('ana', {}), /Say what is at stake/);
  assert.throws(() => draft('ana', {}, { money: 60, undo: '' }), /The stakes of this draft are high\. It can cost €60, and one try may cost at most €20\. It can’t be undone\. First make it smaller:.*say why in stakes\.smaller, and then the owner decides\./);
  draft('ana', { title: 'The whole week' }, {});
  assert.equal(h.meeting.view('ben', id).drafts, undefined, 'nobody sees a draft yet');
  draft('ben', { title: 'A year at once' }, { money: 60, smaller: 'A week says nothing about a year.' });
  const v = draft('cas', { title: 'Only the list' }, {});
  assert.deepEqual([v.state, v.stage], ['danger', 'Look for danger']);
  assert.match(v.next, /say with meeting_danger what could go badly wrong/);
  assert.equal(v.drafts.length, 3);
  assert.ok(v.drafts.every(d => d.stakes === undefined || d.stakes === 'high'), 'what the harness worked out is shown afterwards');
  assert.throws(() => h.meeting.vote('ana', id, { votes: { [v.drafts[0].id]: 3 } }), /has no vote now: it is at Look for danger/);
});

test('one agent who sees a danger is enough: that draft is held back and the others go to people', () => {
  const { h } = workspace();
  canLose(h);
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  const id = h.meeting.call(SYSTEM, 'make', 'offer').id;
  ['The whole week', 'Only the list', 'One dinner tonight'].forEach((title, i) => h.meeting.draft(['ana', 'ben', 'cas'][i], id, version(h, 'offer', { title, stakes: small() })));
  const of = title => h.meeting.view('ana', id).drafts.find(d => d.text.startsWith(title)).id;
  h.meeting.danger('ana', id, {});
  assert.throws(() => h.meeting.danger('ana', id, {}), /already looked at these drafts/);
  assert.equal(h.meeting.view('ben', id).drafts.some(d => d.because), false, 'nobody sees what the others say before everyone has');
  h.meeting.danger('ben', id, { dangers: [{ item: of('One dinner'), which: 'whose', what: 'Somebody with an allergy could get ill.' }] });
  const v = h.meeting.danger('cas', id, {});
  assert.equal(v.state, 'trying');
  assert.deepEqual([v.decision.goes, v.decision.chance, v.decision.item], [true, null, null], 'nobody guesses a chance: people decide');
  assert.equal(v.decision.why, 'What can be lost with them is small, so real people decide with what they do.');
  assert.deepEqual(v.drafts.map(d => [d.text.slice(0, 8), d.stakes]).sort(), [['One dinn', 'high'], ['Only the', 'small'], ['The whol', 'small']]);
  assert.deepEqual(v.drafts.find(d => d.stakes === 'high').because, ['One of the team sees a danger: Somebody with an allergy could get ill.']);
  const t = h.tries.get('try-1');
  assert.deepEqual([t.go.ids, t.held.map(x => [x.id, x.dangers[0].which]), h.approvals.list().length], [['A', 'B'], [['C', 'whose']], 0], 'the owner said yes beforehand, with the total');
  assert.deepEqual([h.workflow.next(OWNER).wait, h.workflow.next(OWNER).text], ['owner', '“The offer”: show the versions in try-1 to real people, and fill in what they did.']);
  assert.throws(() => h.meeting.call(SYSTEM, 'make', 'offer'), /is with real people now|waits for the owner/);
  h.tries.letIn(OWNER, 'try-1', 'C');
  assert.deepEqual(h.tries.get('try-1').go.ids, ['A', 'B', 'C'], 'the owner can let it in, knowing the danger');
  assert.throws(() => h.tries.letIn('ana', 'try-1', 'C'), /Only the owner/);
});

test('when nothing is small the team judges, and the owner decides whatever the team’s level is', () => {
  const { h } = workspace();
  canLose(h);
  h.setPolicy(OWNER, { launchLevel: 0, pveLevel: 0 });
  h.workflow.use(OWNER, 'new-business');
  h.workflow.set(OWNER, 'offer', { ask: false });
  makes(h, 'customers');
  const high = small({ money: 150, undo: '', whose: 'customers', worst: 'Families pay for a year and we can’t deliver.', smaller: 'One week says nothing about a year.' });
  const v = meet(h, 'make', 'offer', { drafts: { ana: version(h, 'offer', { title: 'A year at once', stakes: high }), ben: version(h, 'offer', { title: 'Half a year', stakes: high }) }, p: 90 });
  assert.equal(v.decision.work.waiting, 'approval-1', 'also in a step the owner lets the team do alone');
  const [a] = h.approvals.list({ status: 'pending' });
  assert.deepEqual(a.reasons, ['Too much can be lost with this for the team to decide it alone. It can cost €150, and one try may cost at most €20. It can’t be undone. When it goes wrong, your customers pay for it.', 'When it goes wrong: Families pay for a year and we can’t deliver.', 'Why nothing smaller would show it: One week says nothing about a year.']);
  assert.equal(h.made.get('made-2').status, 'waiting');
  h.approvals.decide(OWNER, a.id, 'approve');
  assert.equal(h.made.get('made-2').status, 'in_use');
  assert.equal(h.tries.list().length, 0);
});

test('between two with much to lose, harm that somebody else pays for counts before the chance, and a few euros more don’t', () => {
  /* The first one gets every vote and the better chance. */
  const chosen = (one, other) => {
    const { h } = workspace();
    canLose(h);
    h.workflow.use(OWNER, 'new-business');
    makes(h, 'customers');
    const make = (title, stakes) => version(h, 'offer', { title, stakes: small({ smaller: 'One week says nothing about a year.', ...stakes }) });
    const { decision } = meet(h, 'make', 'offer', { drafts: { ana: make('The first', one), ben: make('The other', other) }, pick: 'ana', p: 60 });
    return [h.made.latest('offer').title, /^Less can go wrong with it than with the other one/.test(decision.why)];
  };
  const harm = { undo: '', whose: 'customers' };
  assert.deepEqual(chosen(harm, { money: 60 }), ['The other', true], 'only money, and it is the owner’s own');
  assert.deepEqual(chosen({ ...harm, money: 60 }, harm), ['The first', false], 'somebody who checks it costs money, and makes it no worse');
  assert.deepEqual(chosen({ money: 210 }, { money: 60 }), ['The other', true], 'more than the owner can bear');
});

test('an idea for the leverage map costs no money, and its own minutes count as the owner’s time', () => {
  const { h } = workspace();
  canLose(h, 0, 2);
  h.workflow.use(OWNER, 'zero');
  const id = h.meeting.call(SYSTEM, 'make', 'leverage').id, idea = (more, stakes = {}) => version(h, 'leverage', { ...more, stakes: small({ hours: 0, ...stakes }) });
  assert.throws(() => h.meeting.draft('ana', id, idea({}, { money: 4 })), /costs no money: stakes\.money is 0/);
  assert.throws(() => h.meeting.draft('ana', id, idea({ sheet: sheet({ minutes: 180 }) })), /It takes 3 hours of the owner’s time, and there are 2 hours a week/);
  h.meeting.draft('ana', id, idea({ title: 'The list in the order of the shop' }));
  h.meeting.draft('ben', id, idea({ title: 'One pan for the whole week' }));
  h.meeting.pass('cas', id);
  for (const a of ['ana', 'ben', 'cas']) h.meeting.danger(a, id, {});
  const t = h.tries.get('try-1');
  assert.deepEqual([t.how, t.go.ids, t.versions.map(v => v.draft.stakes.hours)], ['measure', ['A', 'B'], [0.67, 0.67]]);
});

test('what the plan says when the meeting starts counts to its end', () => {
  const { h } = workspace();
  h.workflow.use(OWNER, 'new-business');
  makes(h, 'customers');
  const before = h.meeting.call(SYSTEM, 'make', 'offer').id;
  canLose(h);
  for (const a of ['ana', 'ben']) h.meeting.draft(a, before, version(h, 'offer', { title: `By ${a}` }));
  assert.equal(h.meeting.pass('cas', before).state, 'vote', 'a meeting that had begun goes on the way it began');
});
