/* The business model on the app page, in a real browser: the owner reads the one the team drafted, sees with
   how many customers it pays for itself, says what turned out to be true and what didn't, takes another draft,
   or fills in their own. The set-up is the same as for the other tests of the page (browser.js), and so is what
   "shoot" checks. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, savedBusiness, noBrowser } from './browser.js';
import { clock, working } from './business.js';
import { run } from '../app/agents.js';
import { OWNER } from '../src/harness.js';

const flat = t => t.replace(/\s+/g, ' ').trim();
const at = id => `[id="${id}"]`;
const focus = page => page.evaluate(() => document.activeElement.id);
const line = (what, amount, every = 'month', source = 'The plan') => ({ what, amount, every, source });

/** A business whose team has made a business model, waiting for the owner's yes. */
async function drafted() {
  const { h, ask } = await working({}, clock());
  h.workflow.use(OWNER, 'model-first');
  h.workflow.unplug(OWNER, 'customers');
  await run(h, ask);
  assert.equal(h.made.latest('model').status, 'waiting');
  return { h, ask };
}
/** The owner fills in the sums, and the team works from it. */
const filled = (h, more = {}) => {
  const m = h.made.latest('model');
  return h.made.save(OWNER, 'model', {
    title: m.title, parts: m.parts, model: {
      ...m.model, each: [line('Fee on a payment', 2, 'share', 'The price list of the bank'), line('AI for four plans', 1.1, 'month', 'The bill of last month'), line('A welcome letter', 4, 'once', 'My own count')],
      fixed: [line('A place for the website', 25, 'month', 'The bill of last month'), line('A logo', 150, 'once', 'What a friend asks')], ...more,
    },
  });
};
/** Opens the page on a business that was made for the test, at the moment it is at. */
async function opened({ page, url, stored, wait }, h) {
  const address = await savedBusiness(stored, url, h);
  await page.clock.install({ time: new Date(h.now()) });
  await page.goto(address);
  await wait('#tabs');
  await speed(page, 2);
}

describe('the business model on the app page', { concurrency: 3, skip: noBrowser }, () => {
  it('shows the one the team drafted, and lets the owner take another, or none of them as it is', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await drafted(), id = h.made.latest('model').id;
    await opened(app, h);
    await wait('#panel .card.you h2', 'Read the business model');
    const paper = flat(await text('.model .paper'));
    assert.match(paper, /^Dinner, decided for you People pay for what they get One offer for one kind of people, who pay for it themselves\. One family Pays €6 a month Costs Nobody knows yet Leaves Nobody knows yet When does it pay for itself\? Nobody can tell yet, because this isn’t known: help by email\. Where the amounts come from What has to be true /);
    assert.match(paper, /Families pay before their first plan is there A guess so far Find this out first Ask five families to pay for next month today\. I found out They still use it after two months A guess so far Look who opens the plan on Sunday\. I found out The people Who it is for /);
    assert.deepEqual(await page.locator('.model .paper section h3').allInnerTexts(), ['What has to be true', 'The people', 'The work', 'The money']);
    assert.equal(await page.locator('.model .paper section h4').count(), 9, 'the nine parts');
    assert.equal(await page.locator('.till').count(), 0, 'nothing to slide while nobody can do the sums');
    await page.click(`#amounts-${id} > summary`);
    assert.equal(flat(await text(`#amounts-${id}`)), 'Where the amounts come from What one family pays Subscription €6 a month The plan What one family costs Fee on a payment 2% of what they pay The price list of the bank Help by email Nobody knows yet What it costs anyway A place for the website €10 a month The bill of last month It takes about 3 hours of your time a week, which isn’t counted as a cost. Tax is only in it when it stands here.');

    /* The others started from another place, each with its own sums. */
    await page.click(`#others-${id} > summary`);
    assert.match(flat(await text(`#others-${id}`)), /^The other 2 models they drafted Every agent started from another place\. .*A plan every Sunday It starts from what is there already\. People pay for what they get\. Left of what one family pays: €5\.88 a month\. It pays for itself: from 2 paying customers on\. It rests on this: “Families pay before their first plan is there” and “Schools put it in the letter they send to parents”\. Use this one instead/);
    await page.click(`#judge-${id} > summary`);
    assert.equal(await page.locator(`#judge-${id} li`).count(), 7);
    await plainWords(page, 'a business model to read');
    await shoot('model');

    /* Asked for a change, with a question that gets a model away from the usual. */
    await page.click(at(`b-ask-change:${id}`));
    assert.equal(await focus(page), `change-${id}`);
    await page.click(`#if-${id} > summary`);
    await page.click(`#b-what-if-${id}-2`);
    assert.deepEqual([await page.inputValue(`#change-${id}`), await focus(page)], ['What if somebody else paid for it?', `change-${id}`]);
    await page.click(`#b-what-if-${id}-7`);
    assert.equal(await page.inputValue(`#change-${id}`), 'What if somebody else paid for it?\nWhat if it had to run for a month without you?');
    await shoot('model-change');
    await page.click('#b-never-mind');

    /* Another draft instead: what comes after goes with that one. */
    await page.locator(`#others-${id} li`, { hasText: 'A plan every Sunday' }).locator('button').click();
    await wait('#toast', 'The team works from “A plan every Sunday” now.');
    await wait('#panel .card.you h2', 'Read the offer');
    assert.match(flat(await text('#flow')), /You chose A plan every Sunday/);
    await wait('#story', 'You chose the business model: “A plan every Sunday”');
    await page.click('#tab-team');
    const now = page.locator('#panel details.card', { hasText: 'The business model, chosen by you' });
    await now.locator('> summary').click();
    assert.match(flat(await now.innerText()), /^In use A plan every Sunday The business model, chosen by you A plan every Sunday /);
    assert.match(flat(await now.innerText()), /The other 2 models they drafted/);
    await plainWords(page, 'another draft in use');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('counts what is left with more or fewer customers, next to what people really paid', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h, ask } = await drafted(), { id } = filled(h);
    h.data.addSource(OWNER, { id: 'bank', kind: 'payments', provides: ['payment', 'refund'] });
    h.data.ingest(OWNER, 'bank', Array.from({ length: 12 }, (_, i) => ({ at: h.now(), metric: 'payment', value: i % 3 ? 6 : 4.8, currency: 'EUR', unit: `family ${i}` })));
    await run(h, ask);
    await opened(app, h);
    await page.click('#tab-team');
    await page.click(`#${id} > summary`);
    const till = `#many-${id}`, left = `#with-${id}`;
    assert.match(flat(await text(`#${id} .sums`)), /^One family Pays €6 a month Costs €1\.22 a month Leaves €4\.78 a month One family costs €4 at the start, and has earned that back after 1 month\. Real people 12 people paid, €5\.60 each on average, in the last 4 weeks\. The model counts on €6 a month\. It pays for itself from 6 paying customers on /);
    assert.deepEqual([await page.getAttribute(till, 'max'), await page.inputValue(till)], ['50', '12']);
    assert.equal(flat(await text(left)), 'With 12 paying customers €32.36 is left every month That is €2.49 for each hour of your time. The €150 it costs to start is earned back in 5 months.');
    assert.equal(await page.getAttribute(till, 'aria-valuetext'), '12 paying customers: €32.36 is left every month');

    /* With the keyboard too, and what was chosen stays when the page is drawn again. */
    await page.focus(till);
    await page.keyboard.press('Home');
    assert.equal(flat(await text(left)), 'With 0 paying customers €25 is missing every month');
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    assert.equal(flat(await text(left)), 'With 5 paying customers €1.10 is missing every month');
    assert.equal(await page.getAttribute(till, 'aria-valuetext'), '5 paying customers: €1.10 is missing every month');
    await page.keyboard.press('ArrowRight');
    assert.match(flat(await text(left)), /^With 6 paying customers €3\.68 is left every month /);
    await page.click(`#amounts-${id} > summary`);
    await page.click(at(`b-ask-must:${id}:0`));
    assert.deepEqual([await page.inputValue(till), flat(await text(left)).slice(0, 27)], ['6', 'With 6 paying customers €3.']);
    assert.equal(await page.getAttribute(till, 'aria-valuetext'), '6 paying customers: €3.68 is left every month');
    await page.click('#b-never-mind');
    await plainWords(page, 'the sums of a business model');
    await shoot('model-sums');

    /* Beside the plan it is one glance. */
    await page.click('#tab-plan');
    const beside = page.locator('#panel section.card', { hasText: 'The business model' });
    assert.equal(flat(await beside.innerText()), 'The business model Dinner, decided for you Left of what one family pays €4.78 a month. One family costs €4 at the start, and has earned that back after 1 month. It pays for itself From 6 paying customers on. Still a guess 2 things that have to be true. Read it');
    await beside.locator('button').click();
    await wait(`#${id}[open]`);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('keeps what the owner found out, and has the team start over when it rests on something that isn’t true', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h, ask } = await drafted(), { id } = filled(h);
    await run(h, ask);
    await opened(app, h);

    /* The first guess stands on the Today tab, with the way to find out. */
    const rests = page.locator('#panel section.card', { hasText: 'Find this out first' });
    assert.equal(flat(await rests.innerText()), 'Find this out first Families pay before their first plan is there The business model rests on it, and nobody knows yet whether it is true. Ask five families to pay for next month today. I found out See 1 other guess too');
    const [how, source] = [`#must-${id}-0-how`, `#must-${id}-0-source`], save = at(`b-found-must-${id}:0`);
    await page.click(at(`b-ask-must:${id}:0`));
    assert.equal(`#${await focus(page)}`, how);
    await page.click(save);
    await wait('#toast.bad', 'Choose what you found out.');
    await page.selectOption(how, 'heard');
    await page.click(save);
    await wait('#toast.bad', 'Say who told you.');
    assert.equal(`#${await focus(page)}`, source);
    await page.fill(source, 'Four of the five families I asked');
    await shoot('model-found');
    await page.click(save);
    await wait('#toast', 'Saved. The team knows it now.');
    await wait('#story', 'People told you that this is true: “Families pay before their first plan is there”');
    assert.match(flat(await rests.innerText()), /^Find this out first They still use it after two months The business model rests on it, .* See the business model$/);
    await plainWords(page, 'what the business model rests on');

    /* The second one isn't true. The team makes another, that doesn't rest on it, and knows the first already. */
    const next = `must-${id}-1`;
    await page.click(at(`b-ask-must:${id}:1`));
    await page.selectOption(`#${next}-how`, 'wrong');
    await page.fill(`#${next}-source`, 'Six of the eight stopped after three weeks');
    await page.click(at(`b-found-must-${id}:1`));
    await wait('#toast', 'Saved. The team makes another one, that doesn’t rest on it.');
    await wait('#panel .card.you h2', 'Read the business model');
    await wait('#story', 'You found out that this isn’t true: “They still use it after two months”');
    const said = flat(await text('#panel .card.you .model'));
    assert.doesNotMatch(said, /They still use it after two months/);
    assert.match(said, /Families pay before their first plan is there They told you Four of the five families I asked I know more now/);
    await page.click('#tab-team');
    assert.match(flat(await text('#panel')), /The business model Once, and it waits for your yes\. Waits for your yes The offer Once, and it waits for your yes\. Later /, 'the offer that went with it isn’t there to read any more');
    await plainWords(page, 'a business model that is made again');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('takes in one the owner fills in, and leads to what isn’t right yet', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await drafted();
    await opened(app, h);
    await wait('#panel .card.you h2', 'Read the business model');
    await page.click(at('b-ask-write:model'));
    assert.equal(await focus(page), 'w-model-title');
    const f = k => `#w-model-${k}`, save = () => page.click('#b-write-made-model');
    assert.deepEqual([await page.inputValue(f('per')), await page.inputValue(f('hours')), await page.inputValue(f('shape')), await page.inputValue(f('income-0-amount')), await page.inputValue(f('each-0-every')), await page.inputValue(f('each-1-amount')), await page.inputValue(f('must-0-text'))],
      ['family', '3', 'direct', '6', 'share', '', 'Families pay before their first plan is there.']);
    await plainWords(page, 'the form for a business model');
    await shoot('model-form');
    await page.fill(f('title'), 'Paid by the club');
    for (const [fields, says, there] of [
      [{ 'each-1-amount': '2-3' }, 'Fill in the amount for “Help by email” as a number, or leave it empty while nobody knows it.', 'each-1-amount'],
      [{ 'each-1-amount': '0,50', 'fixed-1-amount': '12' }, 'Say what each amount is for.', 'fixed-1-what'],
      [{ 'fixed-1-what': 'An accountant', hours: '200' }, 'Fill in how many hours a week it takes you: a number up to 168. Or leave it empty.', 'hours'],
      [{ hours: '4', 'must-2-find': 'Ask the club' }, 'Say what has to be true.', 'must-2-text'],
      [{ 'must-2-text': 'The club pays for its members', 'each-1-amount': '140' }, '“Help by email” is a share of what they pay: at most 100%.', 'each-1-amount'],
    ]) {
      for (const [k, v] of Object.entries(fields)) await page.fill(f(k), v);
      if (fields['each-1-amount'] === '140') await page.selectOption(f('each-1-every'), 'share');
      await save();
      await wait('#toast.bad', says);
      assert.equal(await focus(page), `w-model-${there}`, says);
    }
    await page.selectOption(f('each-1-every'), 'month');
    await page.fill(f('each-1-amount'), '0,50');
    await save();
    await wait('#toast', 'Saved. The team works from yours now.');
    await wait('#panel .card.you h2', 'Read the offer');
    await page.click('#tab-team');
    const now = page.locator('#panel details.card', { hasText: 'The business model, written by you' });
    await now.locator('> summary').click();
    const said = flat(await now.innerText());
    assert.match(said, /One family Pays €6 a month Costs €0\.62 a month Leaves €5\.38 a month It pays for itself from 5 paying customers on /);
    assert.match(said, /The club pays for its members A guess so far Ask the club I found out/);
    const id = await now.getAttribute('id');
    await page.click(`#amounts-${id} > summary`);
    assert.match(flat(await text(`#amounts-${id}`)), /Fee on a payment 2% of what they pay The price list of the bank Help by email €0\.50 a month What it costs anyway A place for the website €10 a month The bill of last month An accountant €12 a month It takes about 4 hours/, 'what stayed the same keeps where it came from');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('says so when it never pays for itself, and is a step to plug in from the plan', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await working({}, clock());
    await opened(app, h);
    await page.click('#tab-plan');
    assert.equal(flat(await page.locator('#panel section.card', { hasText: 'A business model' }).innerText()), 'A business model How the business makes something people need, gets it to them, and has something left of what they pay. The agents each draft another one, with the sums, and you choose. It is a step you can plug in. Plug it in');
    await page.click('#b-add-model');
    await wait('#editor[open]');
    await wait('#block-model', 'The business model');
    assert.match(flat(await text('#block-model')), /^The business model How it all fits together and earns money\. .* Once, and it waits for your yes\. Change Take out$/);
    await shoot('model-step');
    await page.click('#b-steps-done');
    await wait('#panel section.card', 'The team makes it when that step comes.');
    await page.click('#tab-today');
    await page.click('#b-go');
    await wait('#panel .card.you h2', 'Read the business model');

    /* The owner's own can lose money on every customer: it says so, and doesn't refuse it. */
    await page.click(at('b-ask-write:model'));
    await page.fill('#w-model-each-1-amount', '7,50');
    await page.click('#b-write-made-model');
    await wait('#toast', 'Saved. The team works from yours now.');
    await page.click('#tab-team');
    const now = page.locator('#panel details.card', { hasText: 'The business model, written by you' });
    await now.locator('> summary').click();
    assert.match(flat(await now.innerText()), /One family Pays €6 a month Costs €7\.62 a month Loses €1\.62 a month It never pays for itself this way More customers make it worse\. Change what they pay for, who pays, or what it costs\./);
    await shoot('model-loss');
    await plainWords(page, 'a business model that loses money');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));
});
