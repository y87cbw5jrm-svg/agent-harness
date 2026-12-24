/* Checks before anything reaches customers. Blocks can't be overridden: fix the page. Approvals go to
   the owner. The checks catch common problems in the copy and in what the launch declares; they can't
   prove that a page is honest, so the declared fields matter (deadline, stock, consent, cancellation,
   and the UI libraries a version is built from, which a UI kit in the PvE binds: see ui.js). */
import { filled } from './util.js';
import { checkUi } from './ui.js';

const URGENCY = [
  /\bonly\s+\d+\s+(?:left|spots?|seats?|places?|items?|available|remaining)\b/i,
  /\b(?:offer|sale|deal|price|discount)s?\s+(?:ends?|expires?)\b/i,
  /\bhurry\b/i, /\blast chance\b/i, /\blimited[- ]time\b/i, /\bselling (?:out )?fast\b/i,
  /\b\d+\s+(?:people|others|users|shoppers)\s+(?:are\s+)?(?:viewing|looking|watching)\b/i,
  /\b(?:almost|nearly) (?:gone|sold out)\b/i, /\bwhile (?:stocks?|supplies) last\b/i, /\bact now\b/i,
  /\bdon['’]?t miss out\b/i, /\bends (?:tonight|today|at midnight)\b/i,
  /\bnog (?:maar|slechts) \d+\b/i, /\bop\s*=\s*op\b/i, /\blaatste kans\b/i, /\bwees er snel bij\b/i,
  /\b(?:today|tonight|this week(?:end)?) only\b/i, /\bonly (?:today|tonight|this week(?:end)?)\b(?!['’]s)/i,
  /\balleen (?:vandaag|deze week)\b/i, /\bnu of nooit\b/i,
];
const SHAMING = [
  /\bno,? thanks?,? i\b.{0,40}\b(?:don['’]?t|do not|prefer not to|rather not|hate|like paying)\b/i,
  /\bi(?:['’]d| would)? rather (?:pay|lose|miss|stay|keep wasting)\b/i,
  /\bi (?:don['’]?t|do not) (?:want|like|care)\b.{0,30}\b(?:sav|money|deal|discount|health|success|better)/i,
  /\bnee,? (?:bedankt|dank je),? ik\b/i,
];
const AI_WORDS = /\b(?:AI|A\.I\.|artificial intelligence|bot|chatbot|automated|virtual assistant|KI|kunstmatige intelligentie)\b/i;

export const RULES = [
  ['stopped', 'block', 'The owner has stopped all launches.'],
  ['fake_urgency', 'block', 'Urgency or scarcity with no real deadline or stock behind it.'],
  ['urgency_minors', 'block', 'No urgency or scarcity where minors may see it.'],
  ['urgency_claim', 'approve', 'A declared deadline or stock count: the owner confirms it is true.'],
  ['confirmshaming', 'block', 'The way to say no mustn’t shame people.'],
  ['pre_checked', 'block', 'Boxes for consent, add-ons or marketing start unticked.'],
  ['sneaking', 'block', 'Nothing is added to an order that the customer didn’t choose.'],
  ['hidden_fees', 'block', 'Mandatory fees are shown with the price.'],
  ['hard_to_cancel', 'block', 'Cancelling is as easy as signing up.'],
  ['no_consent', 'block', 'Tracking cookies need consent before they are set.'],
  ['no_opt_in', 'block', 'Marketing email needs an opt-in.'],
  ['no_ai_disclosure', 'block', 'People are told when they are dealing with an AI (EU AI Act, article 50).'],
  ['unclear_ai_disclosure', 'block', 'The AI disclosure says plainly that it is an AI.'],
  ['price_difference', 'approve', 'Different prices for different people need the owner.'],
  ['minors', 'approve', 'Anything that may reach minors is reviewed by the owner.'],
  ['ui_undeclared', 'block', 'With a UI kit in the PvE, every version says what it is built from.'],
  ['ui_off_kit', 'block', 'Pages are built from the UI kit in the PvE.'],
  ['ui_effects', 'block', 'A page uses no more effects than the UI kit allows.'],
];

/** The rules on words, for a text customers will read that isn't a version in a test: what the team makes in
    a step of the workflow. Returns what is wrong with it, in sentences. */
export function checkCopy(text) {
  const out = [];
  const hit = URGENCY.map(r => r.exec(text)).find(Boolean);
  if (hit) out.push(`It says "${hit[0]}". No urgency or scarcity in what customers read: a real deadline or stock count belongs in a test, where it is declared and the owner confirms it.`);
  if (SHAMING.some(r => r.test(text))) out.push('The way to say no mustn’t shame people.');
  return out;
}

/** request: { variants: [{ id, copy, price, currency, elements: { countdown, deadline, stock, preChecked, preselectedAddOns, hiddenFees },
                             ui: { libraries, effects } }],
               tracking: { cookies, consent, marketingEmail, emailOptIn }, audience: { minorsPossible },
               ai: { customerFacing, disclosure }, cancellation: 'same_way' | 'harder', fees: { shown } }
    context: { stopped, policy: { allowPriceTests }, kits: [{ ref, kit }] (the UI kits that apply) } */
export function checkLaunch(request = {}, context = {}) {
  const blocks = [];
  const approvals = [];
  const add = (into, code, message, variant) => into.push({ code, message, ...(variant ? { variant } : {}) });
  if (context.stopped) add(blocks, 'stopped', 'The owner has stopped all launches. Nothing goes live until they resume.');
  const variants = Array.isArray(request.variants) ? request.variants : [];
  const minors = !!(request.audience && request.audience.minorsPossible);
  for (const v of variants) {
    const copy = typeof v.copy === 'string' ? v.copy : '';
    const el = v.elements || {};
    const hit = URGENCY.map(r => r.exec(copy)).find(Boolean);
    if (hit || el.countdown) {
      const backed = filled(el.deadline) || Number.isInteger(el.stock);
      const what = hit ? `"${hit[0]}"` : 'a countdown';
      if (minors) add(blocks, 'urgency_minors', `Version ${v.id} uses ${what}. No urgency or scarcity where minors may see it.`, v.id);
      else if (!backed) add(blocks, 'fake_urgency', `Version ${v.id} uses ${what} with no real deadline or stock behind it. Remove it, or declare the real deadline or stock count.`, v.id);
      else add(approvals, 'urgency_claim', `Version ${v.id} uses ${what}, backed by a declared ${filled(el.deadline) ? `deadline (${el.deadline})` : `stock count (${el.stock})`}. The owner confirms it is true.`, v.id);
    }
    if (SHAMING.some(r => r.test(copy))) add(blocks, 'confirmshaming', `Version ${v.id}: the way to say no mustn’t shame people.`, v.id);
    if (el.preChecked) add(blocks, 'pre_checked', `Version ${v.id}: boxes for consent, add-ons or marketing must start unticked.`, v.id);
    if (el.preselectedAddOns) add(blocks, 'sneaking', `Version ${v.id}: nothing may be added to the order that the customer didn’t choose.`, v.id);
    if (el.hiddenFees) add(blocks, 'hidden_fees', `Version ${v.id}: mandatory fees must be shown with the price.`, v.id);
  }
  for (const b of checkUi(variants, context.kits || [])) add(blocks, b.code, b.message, b.variant);
  if (request.fees && request.fees.shown === false) add(blocks, 'hidden_fees', 'Mandatory fees must be shown with the price.');
  const priced = variants.filter(v => v.price != null);
  if (priced.length > 1 && new Set(priced.map(v => `${Number(v.price)} ${v.currency || ''}`)).size > 1
      && !(context.policy && context.policy.allowPriceTests)) {
    add(approvals, 'price_difference', `The versions show different prices (${priced.map(v => `${v.id}: ${v.price}${v.currency ? ' ' + v.currency : ''}`).join(', ')}). Different prices for different people need the owner.`);
  }
  if (request.cancellation === 'harder') add(blocks, 'hard_to_cancel', 'Cancelling must be as easy as signing up.');
  const t = request.tracking || {};
  if (t.cookies && !t.consent) add(blocks, 'no_consent', 'Tracking cookies need consent before they are set.');
  if (t.marketingEmail && !t.emailOptIn) add(blocks, 'no_opt_in', 'Marketing email needs an opt-in.');
  if (minors) add(approvals, 'minors', 'This may reach minors, so the owner reviews it first.');
  const ai = request.ai || {};
  if (ai.customerFacing) {
    if (!filled(ai.disclosure)) add(blocks, 'no_ai_disclosure', 'People must be told they are dealing with an AI (EU AI Act, article 50). Add the disclosure text.');
    else if (!AI_WORDS.test(ai.disclosure)) add(blocks, 'unclear_ai_disclosure', 'The disclosure must say plainly that it is an AI.');
  }
  return { ok: blocks.length === 0, blocks, approvals };
}
