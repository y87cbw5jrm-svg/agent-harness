/* The plan and the pit stop on the app page, in a real browser: what customers want stands in the plan from
   the start, the owner fills in what they found out and checked, and at a pit stop the team advises and the
   owner decides. The set-up is the same as for the other tests of the page (browser.js), and so is what
   "shoot" checks. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, plannedBusiness, savedBusiness, noBrowser } from './browser.js';
import { atPitStop, clock } from './business.js';

const DAY = 86400000;
const flat = t => t.replace(/\s+/g, ' ').trim();
const at = id => `[id="${id}"]`;
const focus = page => page.evaluate(() => document.activeElement.id);
/** Opens a business whose pit stop ended yesterday and waits for its owner. */
const waiting = async (pit, { page, url, stored, wait }, options = {}) => {
  const { h, stop } = await atPitStop({ pit }, { now: clock(new Date(Date.now() - 21 * DAY).toISOString()), ...options });
  await page.goto(await savedBusiness(stored, url, h));
  await wait('#panel .card.you h2', 'The team advises you to');
  await speed(page, 10);
  return stop.id;
};

describe('the plan and the pit stop on the app page', { concurrency: 3, skip: noBrowser }, () => {
  it('shows what the plan rests on, and takes in what the owner found out and checked', () => using(undefined, {}, async ({ page, url, problems, text, shoot, wait }) => {
    await plannedBusiness(page, url);
    assert.match(flat(await text('#agree-card')), /Good to know 1 of the 2 things customers want is still a guess\. That is a fine start: ask a few of them, and fill in under Plan what they said\./);
    assert.match(flat(await text('#draft')), /The problem it solves Parents who both work decide at six .* What customers want I don’t want to think about dinner at six\. Matters most Still a guess I want to stop whenever I like\. Parents who tried a planner before They said so Three parents at school Must always be true/);
    assert.equal(await page.locator('#draft button', { hasText: 'I found out' }).count(), 0, 'before the plan is agreed on, the owner tells Claude');
    await plainWords(page, 'the plan before it is agreed on');
    await shoot('plan-draft');

    await page.click('#b-agree');
    await page.locator('#tabs').waitFor();
    await page.click('#tab-plan');
    await page.click(at('b-ask-wish:W1'));
    assert.equal(await focus(page), 'wish-W1-how');
    await shoot('found-out');
    await page.click('#b-found-out-W1');
    await wait('#toast', 'Choose what you found out.');
    await page.selectOption('#wish-W1-how', 'heard');
    await page.click('#b-found-out-W1');
    await wait('#toast', 'Say who told you.');
    assert.equal(await focus(page), 'wish-W1-source');
    await page.fill('#wish-W1-source', 'Four of the five parents I asked');
    await page.click('#b-found-out-W1');
    await wait('#toast', 'Saved. The team knows it now.');
    assert.match(flat(await text('#panel')), /I don’t want to think about dinner at six\. Matters most They said so Four of the five parents I asked/);
    assert.equal(await page.locator('#panel button', { hasText: 'I found out' }).count(), 0, 'nothing in it is a guess any more');

    await page.click(at('b-ask-check:R2'));
    assert.equal(await focus(page), 'check-R2-holds');
    await page.click('#b-checked-R2');
    await wait('#toast', 'Choose whether it holds.');
    await page.selectOption('#check-R2-holds', 'no');
    await page.click('#b-checked-R2');
    await wait('#toast', 'Say what you looked at, and what you saw.');
    await page.fill('#check-R2-saw', 'The page says “only today”');
    await page.click('#b-checked-R2');
    await wait('#panel .items', 'It doesn’t hold');
    assert.match(flat(await text('#panel')), /Marketing is honest: no false urgency, hidden costs or pressure\. It doesn’t hold Checked today: The page says “only today”\. I checked it again/);
    await plainWords(page, 'the agreed plan');
    await shoot('plan-checked');

    /* It is saved, and it is part of what happened. */
    await wait('#saved', 'Saved');
    await page.reload();
    await wait('#tabs');
    await page.click('#tab-plan');
    await wait('#panel', 'Four of the five parents I asked');
    await page.click('#tab-today');
    await wait('.story', 'Customers told you that they want this: “I don’t want to think about dinner at six”');
    await wait('.story', 'You checked “Marketing is honest: no false urgency, hidden costs or pressure”: it doesn’t hold');
    assert.deepEqual(problems, []);
  }));

  it('lets the owner take over the changes they want at a pit stop, and read it back', () => using({ pit: 'change' }, {}, async app => {
    const { page, problems, text, shoot, wait } = app;
    const id = await waiting('change', app);
    const card = flat(await text('#panel .card.you'));
    assert.match(card, /^The team advises you to change the plan At this pit stop they held everything against your plan\. You decide what happens\. The business €1,164 profit In four weeks\. “Guided week” won the last test\. The plan What is known holds .* The team 0 of 2 forecasts right/);
    assert.match(card, /Change “People who pay stay glad they did” It was: Refunds: at most 5 for every 100 paying customers It becomes: Refunds: at most 3 for every 100 paying customers Fewer than 3 of every 100/);
    const crossed = await page.locator('.swaps').evaluate(ul => [...ul.querySelectorAll('b, ins')].filter(x => getComputedStyle(x).textDecorationLine !== 'none').length);
    assert.equal(crossed, 0, 'only what it was before is crossed out, not the change itself');
    await page.click(`#stands-${id} summary`);
    await page.click(`#seen-${id} summary`);
    assert.match(flat(await text(`#stands-${id}`)), /People who pay stay glad they did\. It holds 1\.5 refunds for every 100 paying customers\./);
    assert.match(flat(await text(`#seen-${id}`)), /Where the business stands People find the planner .* How the team works/);
    await plainWords(page, 'the pit stop');
    await shoot('pit-stop');

    /* Without a tick there is nothing to change. What was unticked stays that way when the page draws itself again. */
    await page.uncheck(`#pit-${id}-0`);
    await page.uncheck(`#pit-${id}-1`);
    await page.click(`#b-decide-${id}-change`);
    await wait('#toast', 'Tick at least one change, or go on without them.');
    await page.check(`#pit-${id}-1`);
    await page.click('#tab-plan');
    await page.click('#tab-today');
    assert.deepEqual([await page.isChecked(`#pit-${id}-0`), await page.isChecked(`#pit-${id}-1`)], [false, true]);
    await page.click(`#b-decide-${id}-change`);
    await wait('#toast', 'Your plan has changed. You can read it under Plan.');
    await wait('.story', 'You changed the plan at the pit stop');
    await page.click('#tab-plan');
    const plan = flat(await text('#panel'));
    assert.match(plan, /I want one shopping list for the whole week\. Matters most They said so Three customers who wrote in/);
    assert.match(plan, /Refunds: at most 5 for every 100 paying customers/, 'the other change wasn’t ticked');
    assert.match(plan, /Settled by now “Guided week” won with real people Make your first plan now/);
    assert.match(plan, /Version 2\. /);

    await page.click('#tab-team');
    await page.click(`#${id} summary`);
    const back = flat(await text(`#${id}`));
    assert.match(back, /You changed the plan .* What it advised to change Change “People who pay stay glad they did” .* Left as it was Add to what customers want .* Changed/);
    await plainWords(page, 'a pit stop to read back');
    await shoot('pit-stop-past');
    assert.deepEqual(problems, []);
  }));

  it('asks before everything stops, and can be sent back to the team or gone past', () => using({ pit: 'stop' }, {}, async app => {
    const { page, problems, text, shoot, wait } = app;
    const id = await waiting('stop', app, { refunds: 0.09 });
    assert.match(flat(await text('#panel .card.you')), /^The team advises you to stop .* The plan 1 of 4 doesn’t hold .* What needs a look People who pay stay glad they did\. It doesn’t hold 8\.8 refunds for every 100 paying customers\. Nobody stays after the trial/);
    await shoot('pit-stop-stop');

    /* The team looks again, with what the owner says about it. */
    await page.click(at(`b-ask-change:${id}`));
    await page.click(`#b-back-made-${id}`);
    await wait('#toast', 'Say what should be different.');
    await page.fill(`#change-${id}`, 'Look at the refunds by themselves.');
    await page.click(`#b-back-made-${id}`);
    await page.locator(`#b-ask-stop\\:${id}`).waitFor({ state: 'detached' });
    await wait('#panel .card.you h2', 'The team advises you to stop');
    const next = await page.locator('[id^="stands-"]').first().getAttribute('id');
    assert.notEqual(next, `stands-${id}`, 'they held a new one');
    const again = next.slice('stands-'.length);

    await page.click(at(`b-ask-stop:${again}`));
    assert.match(flat(await text('#panel .card.you')), /Stop and close the project\? Every test stops counting, the team does nothing any more, and you get the final report\. You can let everything go on later\./);
    await page.click('#b-never-mind');
    await page.click(at(`b-ask-stop:${again}`));
    await page.click(`#b-decide-${again}-stop`);
    await wait('#panel', 'The project is closed');
    await wait('.story', 'You decided at the pit stop to stop');
    await plainWords(page, 'after a stop');
    await shoot('pit-stop-stopped');
    assert.deepEqual(problems, []);
  }));

  it('leads from a pit stop to the plan talk, and what is agreed there is the decision', () => using({ pit: 'go_on', budget: 200 }, { width: 1280, height: 900 }, async app => {
    const { page, problems, text, shoot, wait } = app;
    const id = await waiting('go_on', app);
    assert.match(flat(await text('#panel .card.you')), /^The team advises you to go on with the plan /);
    assert.equal(await page.locator('.swaps').count(), 0, 'there is nothing to change');
    await shoot('pit-stop-on');
    await page.click('#b-reopen');
    await wait('#chat', 'The team advises you to go on with the plan as it is. What would you like to change?');
    await page.fill('#say', 'We can spend a little more on ads.');
    await page.click('#send');
    await wait('#agree-card');
    await shoot('plan-from-pit-stop');
    await page.click('#b-agree');
    await wait('#tabs');
    await wait('.story', 'You changed the plan at the pit stop');
    await page.click('#tab-team');
    await page.click(`#${id} summary`);
    assert.match(flat(await text(`#${id}`)), /You changed the plan .* You changed the plan in your own words\./);
    await plainWords(page, 'a pit stop decided in the plan talk');
    assert.deepEqual(problems, []);
  }));
});
