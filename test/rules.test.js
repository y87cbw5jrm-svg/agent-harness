import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLaunch } from '../src/rules.js';

const page = (copy, elements = {}, extra = {}) => ({ id: 'B', copy, elements, ...extra });
const codes = (request, context) => {
  const r = checkLaunch(request, context);
  return { blocks: r.blocks.map(b => b.code), approvals: r.approvals.map(a => a.code), ok: r.ok };
};

test('honest pages pass', () => {
  const r = codes({ variants: [page('Plan your week in five minutes. Cancel any time.')], cancellation: 'same_way', tracking: { cookies: true, consent: true } });
  assert.deepEqual(r, { blocks: [], approvals: [], ok: true });
});

test('false urgency and scarcity are blocked, in English and Dutch', () => {
  for (const copy of ['Only 3 spots left!', 'Hurry, offer ends soon', 'Last chance to join', '12 people are viewing this', 'Nog maar 2 plekken', 'OP = OP', 'Wees er snel bij', 'Only this week!', 'Today only: half price', 'Alleen deze week']) {
    assert.deepEqual(codes({ variants: [page(copy)] }).blocks, ['fake_urgency'], copy);
  }
  assert.deepEqual(codes({ variants: [page('You see only this week’s dinners, and next week’s on Sunday.')] }).blocks, []);
  assert.deepEqual(codes({ variants: [page('Plan your week.', { countdown: true })] }).blocks, ['fake_urgency'], 'a countdown with nothing behind it');
});

test('declared deadlines and stock go to the owner, and never reach minors', () => {
  const backed = codes({ variants: [page('Offer ends Friday', { deadline: '2027-02-05' })] });
  assert.deepEqual(backed.blocks, []);
  assert.deepEqual(backed.approvals, ['urgency_claim']);
  const minors = codes({ variants: [page('Only 5 left', { stock: 5 })], audience: { minorsPossible: true } });
  assert.deepEqual(minors.blocks, ['urgency_minors']);
  assert.deepEqual(minors.approvals, ['minors']);
});

test('dark patterns are blocked', () => {
  assert.deepEqual(codes({ variants: [page("No thanks, I don't like saving money")] }).blocks, ['confirmshaming']);
  assert.deepEqual(codes({ variants: [page('No thanks, I don’t like saving money')] }).blocks, ['confirmshaming'], 'curly apostrophes too');
  assert.deepEqual(codes({ variants: [page('Don’t miss out!')] }).blocks, ['fake_urgency']);
  assert.deepEqual(codes({ variants: [page('Join', { preChecked: true })] }).blocks, ['pre_checked']);
  assert.deepEqual(codes({ variants: [page('Join', { preselectedAddOns: true })] }).blocks, ['sneaking']);
  assert.deepEqual(codes({ variants: [page('Join', { hiddenFees: true })] }).blocks, ['hidden_fees']);
  assert.deepEqual(codes({ variants: [page('Join')], cancellation: 'harder' }).blocks, ['hard_to_cancel']);
  assert.deepEqual(codes({ variants: [page('Join')], tracking: { cookies: true } }).blocks, ['no_consent']);
  assert.deepEqual(codes({ variants: [page('Join')], tracking: { marketingEmail: true } }).blocks, ['no_opt_in']);
});

test('people are told when they talk to an AI', () => {
  assert.deepEqual(codes({ variants: [page('Chat with Sam')], ai: { customerFacing: true } }).blocks, ['no_ai_disclosure']);
  assert.deepEqual(codes({ variants: [page('Chat with Sam')], ai: { customerFacing: true, disclosure: 'Sam is here to help.' } }).blocks, ['unclear_ai_disclosure']);
  assert.deepEqual(codes({ variants: [page('Chat with Sam')], ai: { customerFacing: true, disclosure: 'Sam is an AI assistant.' } }).blocks, []);
});

test('different prices need the owner unless the policy allows price tests; the stop button blocks everything', () => {
  const priced = { variants: [{ id: 'A', copy: 'x', price: 6, currency: 'EUR' }, { id: 'B', copy: 'x', price: 5, currency: 'EUR' }] };
  assert.deepEqual(codes(priced).approvals, ['price_difference']);
  assert.deepEqual(codes(priced, { policy: { allowPriceTests: true } }).approvals, []);
  assert.deepEqual(codes({ variants: [page('Join')] }, { stopped: true }).blocks, ['stopped']);
});
