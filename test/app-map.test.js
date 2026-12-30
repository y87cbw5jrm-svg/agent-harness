/* The leverage map on the app page, in a real browser: someone without an idea finds one that starts at no
   cost, and in a business the team finds one, the owner tries it once, and what they measured decides. What
   it is worth, the opportunity cost it saves, is a guess until the owner fills in what people said. The
   set-up is the same as for the other tests of the page (browser.js), and so is what "shoot" checks. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, agreedBusiness, plannedBusiness, noBrowser } from './browser.js';

const flat = t => t.replace(/\s+/g, ' ').trim();
/* An amount of money that isn't nothing. */
const PAID = /€\s?(?!0\b)[\d.,]+/;

describe('the leverage map on the app page', { concurrency: 3, skip: noBrowser }, () => {
  it('finds an idea that starts at no cost, for someone without one', () => using(undefined, {}, async ({ page, url, stored, problems, text, shoot, wait }) => {
    const focus = () => page.evaluate(() => document.activeElement.id);
    await page.goto(url);
    await wait('#list', 'None yet');
    assert.equal(flat(await text('#to-map')), 'No idea yet? Find one on the leverage map, and try it for €0.');
    await page.click('#to-map');
    await wait('#map[open]');
    assert.equal(await focus(), 'map-title', 'who can’t see the screen hears where they are');
    assert.match(await text('#map'), /Where is a lot of energy, intelligence, attention or motivation already being spent[\s\S]*€0\s*is what your first test costs\.[\s\S]*Redirect\s*Find another use[\s\S]*Coordinate[\s\S]*Inform[\s\S]*Nothing picked yet: then you get an idea for each way\./);
    assert.equal(await page.locator('.way .lit').count(), 0);
    /* What a change is worth is on the map from the start: with each change, with the crane, and how to count it. */
    assert.equal(await page.locator('.changes button', { hasText: 'Gives back: ' }).count(), await page.locator('.changes button').count());
    assert.match(flat(await text('.crane')), /What is that worth\? Not what the crane costs: that is paid for already\. .* Orders wait for the crane €270 a week It moves them in those 6 hours\. Nothing waits for the crane €0 Nobody uses those 6 hours yet\.$/);
    assert.match(flat(await text('#map-value')), /^How to count the opportunity cost saved What people get back, for the best other thing they would do with it\. Only the best other use counts\. .* It is a guess until they say so\. /);

    /* A tapped change shows what does its work already, and what it is worth and its first test right below it. */
    await page.click('#b-pick-sequence');
    assert.equal(await page.getAttribute('#b-pick-sequence', 'aria-pressed'), 'true');
    assert.deepEqual(await page.locator('.sources .lit b').allInnerTexts(), ['Existing knowledge', 'Time and repetition']);
    const [button, card] = await page.evaluate(() => ['#b-pick-sequence', '.firsts .card'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.bottom]; }));
    assert.ok(card[0] >= button[1] && card[0] - button[1] < 30, `the test is ${card[0] - button[1]}px below the change it belongs to`);
    assert.match(flat(await text('.firsts')), /^A better order Opportunity cost saved Crane hours \. The best other use: Orders that wait for the crane now A first test, for €0 Replay ten orders .* What you measure .* What it could become /);
    await page.click('#b-pick-capacity');
    await page.click('#b-pick-logistics');
    assert.match(await text('#map .next-up'), /^3 changes picked/);
    await page.click('#b-pick-logistics');
    assert.match(await text('#map .next-up'), /^2 changes picked/);
    await page.click('#map-paid summary');
    assert.match(await text('#map-paid'), /Your first test needs none of this\.[\s\S]*It costs: /);
    await plainWords(page, 'the leverage map');
    await shoot('map');

    /* Claude looks. Stopped, or too busy, nothing that was picked or typed is lost. */
    await page.fill('#map-words', 'The bakery in my street throws away bread every evening.');
    await speed(page, 400);
    await page.click('#b-find');
    await wait('#map .permission', 'choose Allow');
    await page.click('#b-find-stop');
    await wait('#b-find');
    assert.equal(await page.locator('#map .bad').count(), 0, 'stopping isn’t a problem');
    await page.evaluate(() => { window.__delay = 10; window.__failNext = true; });
    await page.click('#b-find');
    await wait('#map [role=alert]', 'Claude is busy');
    assert.equal(await page.inputValue('#map-words'), 'The bakery in my street throws away bread every evening.');
    await page.click('#b-find');
    await wait('.idea');

    /* Three ideas. The test of each is free; what it may cost later is never in the same place. */
    assert.equal(await page.evaluate(() => document.getElementById('map').scrollTop), 0);
    assert.deepEqual(await page.locator('.idea h3').allInnerTexts(), ['Fewer moves for the crane', 'One route for the street', 'Offcuts for makers']);
    const parts = await page.locator('.idea').evaluateAll(all => all.map(x => ({ test: x.querySelector('.facts').innerText, later: x.querySelector('.apart').innerText })));
    for (const p of parts) { assert.match(p.test, /€0\s*and about 60 minutes of your time\./); assert.doesNotMatch(p.test, PAID); }
    assert.deepEqual((await page.locator('.idea .worth').allInnerTexts()).map(flat), ['Crane hours . The best other use: Move orders that wait for the crane now Nobody knows yet how much that is, or what it is worth to them.', 'Evening drives . The best other use: Stay home with the children Nobody knows yet how much that is, or what it is worth to them.',
      '40 boards a maker buys new now a month . The best other use: Buy better tools €60 a month €1.50 for each Based on: the price list of the sawmill'].map(t => `Opportunity cost saved A guess so far ${t}`), 'what an idea is worth to people stands apart from what its test costs');
    assert.deepEqual(parts.map(p => flat(p.later)), ['What it may cost later, only if it holds A tool that keeps the order up to date Nobody knows how much yet', 'What it may cost later, only if it holds Nothing we know of.', 'What it may cost later, only if it holds A van €35 a day A place to keep the wood €60 a month']);
    await plainWords(page, 'the ideas');
    await shoot('ideas');
    await page.click('#b-find');
    await wait('.idea', 'Shifts that fit');
    assert.match(flat(await text('#map .search')), /^Two ideas you can try for €0/);
    assert.deepEqual(await page.locator('.idea h3').allInnerTexts(), ['Shifts that fit', 'The question behind the form', 'Fewer moves for the crane', 'One route for the street', 'Offcuts for makers']);

    /* The idea goes along to the start page, and stays there through a reload. */
    await page.locator('.idea', { hasText: 'Fewer moves for the crane' }).locator('button').click();
    await page.waitForFunction(() => !document.getElementById('map').open);
    assert.equal(await focus(), 'start');
    const words = await page.inputValue('#idea');
    assert.match(words, /crane/i);
    assert.equal(flat(await text('#picked')), 'Poor sequencing → fewer moves From the leverage map. The first test costs €0.');
    assert.equal(flat(await text('#to-map')), 'Another idea? Look at the leverage map again.');
    await shoot('home-idea');
    await page.reload();
    await wait('#list', 'None yet');
    assert.deepEqual([await page.inputValue('#idea'), await page.locator('#picked').isVisible()], [words, true]);

    /* Other words, another idea: the one from the map is taken off. The map is where it was, and the idea still there. */
    await page.fill('#idea', '');
    assert.equal(await page.locator('#picked').isVisible(), false);
    await page.click('#to-map');
    assert.equal(await page.locator('.idea').count(), 5);
    await page.click('#b-map-back');
    assert.deepEqual([await page.getAttribute('#b-pick-sequence', 'aria-pressed'), await page.getAttribute('#b-pick-logistics', 'aria-pressed')], ['true', 'false']);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.activeElement.id === 'to-map');
    await page.click('#to-map');
    await page.click('#b-map-ideas');
    await page.locator('.idea', { hasText: 'Fewer moves for the crane' }).locator('button').click();

    /* The plan is made from it: the test, and that it starts without money. */
    await page.fill('#idea', `${words} My brother runs a warehouse.`);
    await page.click('#start');
    await wait('#b-answer-any');
    await wait('#saved', /^Saved$/);
    const saved = [...stored.values()].join('');
    assert.match(saved, /My brother runs a warehouse/);
    assert.match(saved, /Poor sequencing/);
    assert.equal(await page.locator('#picked').isVisible(), false);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('lets the owner try the team’s idea once, and what was measured decides', () => using({ budget: 0 }, {}, async ({ page, url, problems, text, shoot, wait }) => {
    await plannedBusiness(page, url);
    await page.click('#b-steps-plan');
    await page.click('#b-use-set-zero');
    assert.deepEqual(await page.locator('#editor .chain h3').allInnerTexts(), ['The plan', 'The leverage map', 'The offer', 'Content plan', 'Test with real people']);
    assert.match(flat(await text('#block-leverage')), /You try it once before the team builds on it\./);
    await page.click('#b-steps-done');
    await speed(page, 2);
    await page.click('#b-agree');

    /* The idea, in the rows of the sheet, with what others don’t see right after the change. The test costs nothing; what comes later stands apart. */
    await wait('h2', 'Read the idea the team found');
    assert.deepEqual(await page.locator('.sheet .paper section h3').allInnerTexts(), ['The change', 'What others don’t see', 'The fit', 'The trial', 'The evidence', 'The outcome']);
    assert.match(flat(await text('.sheet .paper')), /A list in any order becomes One walk through the shop .* The trial The first test Shop twice .* €0 and about 60 minutes of your time .* The outcome What came of it You fill this in after the trial\./);
    assert.doesNotMatch(await text('.sheet .paper'), PAID);
    assert.equal(flat(await text('.sheet .apart')), 'What it may cost later, only if it holds A map of every shop Nobody knows how much yet Someone who keeps the maps right €200 a month');
    assert.match(await text('#panel'), /The team gives it a chance of 33 in 100 that your test shows it helps\./);
    assert.match(flat(await text('.sheet .worth')), /^Opportunity cost saved A guess so far 15 minutes in the shop a week \. The best other use: Eat with the children Nobody knows yet what it is worth to them\. Based on: /);
    await plainWords(page, 'an idea to read');
    await shoot('idea');

    /* The owner tries it, and fills in two numbers. What they mean is shown before they count. */
    await page.click('[data-act=use-made]');
    await wait('h2', 'Try “The list in the order of the shop” once');
    assert.match(flat(await text('#flow .now')), /^Your turn Try the idea once$/);
    assert.match(flat(await text('#panel .paper >> nth=0')), /What to ask the people who need it “What would you do with what you get back, and what is that worth to you\?”$/);

    /* They say what they would do with it: the owner fills that in, and is led to what is still missing. */
    const focus = () => page.evaluate(() => document.activeElement.id), save = () => page.click('#b-found-worth-made-1');
    await page.click('[id="b-ask-worth:made-1"]');
    assert.deepEqual([await page.inputValue('#worth-made-1-gives'), await page.inputValue('#worth-made-1-back'), await page.inputValue('#worth-made-1-every'), await page.inputValue('#worth-made-1-best'), await page.inputValue('#worth-made-1-worth')], ['minutes in the shop', '15', 'week', 'Eat with the children', ''], 'the owner starts from the team’s guess');
    await save();
    await wait('#toast.bad', 'Choose what you found out.');
    assert.equal(await focus(), 'worth-made-1-how');
    await page.selectOption('#worth-made-1-how', 'heard');
    await save();
    await wait('#toast.bad', 'Say who told you.');
    assert.equal(await focus(), 'worth-made-1-source');
    await page.fill('#worth-made-1-source', 'My neighbour and her sister');
    for (const [field, wrong, says, right] of [['worth', 'a lot', 'Fill in what it is worth to them as a number, or leave it empty while nobody knows.', '7,50'], ['best', '', 'Say what the best other thing is that they would do with it.', 'Read to the children'], ['back', '0', 'Fill in how much they get back as a number, or leave it empty while nobody knows.', '25']]) {
      await page.fill(`#worth-made-1-${field}`, wrong);
      await save();
      await wait('#toast.bad', says);
      assert.equal(await focus(), `worth-made-1-${field}`);
      await page.fill(`#worth-made-1-${field}`, right);
    }
    await plainWords(page, 'what people said it is worth');
    await shoot('idea-worth');
    await save();
    await wait('#toast', 'Saved. The team knows it now.');
    assert.equal(flat(await text('#panel .worth >> nth=0')), 'Opportunity cost saved They told you 25 minutes in the shop a week . The best other use: Read to the children €7.50 a week €0.30 for each My neighbour and her sister The first guess: 15 minutes in the shop a week. I know more now');
    await wait('#story', 'You found out what “The list in the order of the shop” is worth to people');
    await page.click('[data-act=tried]');
    await wait('#toast.bad', 'Fill in what you measured before the change.');
    await page.fill('#try-made-1-before', '40');
    await page.fill('#try-made-1-after', 'faster');
    await page.click('[data-act=tried]');
    await wait('#toast.bad', 'Fill in a number, like 40 or 12.5.');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'try-made-1-after');
    /* Numbers that can't be: said in words, at the right field. */
    for (const [before, after, says, at] of [['0', '0', 'It was 0 before, so it can’t go down.', 'before'], ['40', '-3', 'Fill in what you measured after the change: a number, 0 or more.', 'after']]) {
      await page.fill('#try-made-1-before', before);
      await page.fill('#try-made-1-after', after);
      await page.click('[data-act=tried]');
      await wait('#toast.bad', says);
      assert.equal(await page.evaluate(() => document.activeElement.id), `try-made-1-${at}`);
    }
    await page.fill('#try-made-1-after', '38');
    await page.fill('#try-made-1-note', 'I waited at the till.');
    await page.click('[data-act=tried]');
    await wait('#panel .big', 'From 40 to 38: 5% less. It doesn’t hold, because it had to go down by at least 15%.');
    assert.equal(await page.locator('#toast').isVisible(), false, 'the old mistake is gone');
    assert.match(await text('#panel'), /The team drops it, and looks for another\. Is this what you measured\?/);
    await plainWords(page, 'what the test says');
    await shoot('idea-says');
    await page.click('[data-act=never-mind]');
    assert.deepEqual([await page.inputValue('#try-made-1-before'), await page.inputValue('#try-made-1-after'), await page.inputValue('#try-made-1-note')], ['40', '38', 'I waited at the till.'], 'nothing typed is lost');
    await shoot('idea-try');

    /* Too little: the team looks for another idea by itself, and it is there to read again. */
    await page.click('[data-act=tried]');
    await page.click('[data-act=tried][data-sure=yes]');
    await wait('#story', 'You tried “The list in the order of the shop”, and it doesn’t hold');
    await wait('[data-act=use-made][data-id=made-2]');

    /* The owner changes it in their own words. What is missing is asked for in the words of the form. */
    await page.click('[id="b-ask-write:leverage"]');
    assert.deepEqual([await page.inputValue('#w-leverage-title'), await page.inputValue('#w-leverage-least'), await page.isChecked('#w-leverage-use-knowledge')], ['The list in the order of the shop', '15', true], 'the owner starts from what the team made');
    assert.deepEqual([await page.inputValue('#w-leverage-gives'), await page.inputValue('#w-leverage-known')], ['minutes in the shop', 'guess']);
    await page.fill('#w-leverage-title', 'My own list');
    await page.uncheck('#w-leverage-use-knowledge');
    await page.uncheck('#w-leverage-use-time');
    await page.click('#b-write-made-leverage');
    await wait('#toast.bad', 'Tick one to four things that do the work already.');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'w-leverage-use-gravity', 'it leads to what is missing');
    await page.check('#w-leverage-use-knowledge');
    await page.selectOption('#w-leverage-known', 'heard');
    await page.fill('#w-leverage-source', '');
    await page.click('#b-write-made-leverage');
    await wait('#toast.bad', 'Say who told you');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'w-leverage-source');
    await page.fill('#w-leverage-source', 'My neighbour');
    await page.fill('#w-leverage-minutes', '25');
    await page.fill('#w-leverage-cost-2-what', 'A phone holder');
    await page.fill('#w-leverage-cost-2-amount', '12,50');
    await plainWords(page, 'an idea in the owner’s own words');
    await shoot('idea-write');
    await page.click('#b-write-made-leverage');
    await wait('#toast', 'Saved. Now try it once.');
    await wait('h2', 'Try “My own list” once');
    await page.click('[id="sheet-made-3"] summary');
    assert.match(flat(await text('.sheet .apart')), /A phone holder €12\.50 once$/);
    assert.match(flat(await text('#panel .paper >> nth=0')), /€0 and about 25 minutes of your time\./);
    assert.match(flat(await text('#panel .worth >> nth=0')), /^Opportunity cost saved They told you 15 minutes in the shop a week .* My neighbour I know more now$/);

    /* It holds, so the team builds on it. */
    await page.fill('#try-made-3-before', '40');
    await page.fill('#try-made-3-after', '30');
    await page.fill('#try-made-3-minutes', '70');
    await page.click('[data-act=tried]');
    await wait('#panel .big', 'From 40 to 30: 25% less. It holds, because it had to go down by at least 15%.');
    await page.click('[data-act=tried][data-sure=yes]');
    await wait('h2', 'Read the offer');
    assert.match(flat(await text('#line')), /You tried it, and it holds My own list Your turn Read the offer/);
    await page.click('#tab-team');
    assert.match(flat(await text('#panel')), /In use My own list The idea, written by you/);
    await page.click('#made-3 summary');
    assert.match(flat(await text('#made-3 .sheet')), /The outcome What came of it From 40 to 30: 25% less\. It holds, .* It took you 70 minutes\. .*Today/);
    assert.equal(await text('#made-3 .sheet .apart h4'), 'What it may cost later');

    /* Later the owner finds out more: they have no other use for it, so it saves them nothing yet. */
    await page.click('[id="b-ask-worth:made-3"]');
    await page.selectOption('#worth-made-3-how', 'none');
    await page.fill('#worth-made-3-source', 'Two neighbours who shop online');
    await page.click('#b-found-worth-made-3');
    await wait('#made-3 .worth', 'Saves nothing yet');
    assert.match(flat(await text('#made-3 .worth')), /^Opportunity cost saved Saves nothing yet 15 minutes in the shop a week They have no other use for it\. Look for people who do\. Two neighbours who shop online /);
    await plainWords(page, 'what came of the idea');
    await shoot('idea-team');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('goes on without the test when the owner wants that, and says so on a computer too', () => using({ budget: 0 }, { width: 1280, height: 900 }, async ({ page, url, problems, text, wait }) => {
    await agreedBusiness(page, url);
    await speed(page, 2);
    await page.click('#b-steps-flow');
    await page.click('#b-use-set-zero');
    await page.click('#b-steps-done');
    await page.click('[data-act=use-made]');
    await page.click('[id="b-ask-skip:made-1"]');
    await wait('#panel', 'Skip the test? The team then builds on the idea without knowing whether it helps.');
    await page.click('[data-act=never-mind]');
    assert.equal(await page.locator('#try-made-1-before').count(), 1);
    await page.click('[id="b-ask-skip:made-1"]');
    await page.click('[data-act=skip-made]');
    await wait('h2', 'Read the offer');
    await wait('#story', 'You went on with “The list in the order of the shop” without trying it');
    await page.click('#tab-team');
    await page.click('#made-1 summary');
    assert.match(flat(await text('#made-1 .sheet')), /What came of it You went on without trying it\./);
    assert.deepEqual(problems, []);
  }));

  it('says when Claude can’t look for ideas in this view, and still shows the map', () => using(undefined, { without: ['sample'] }, async ({ page, url, problems, text, wait }) => {
    await page.goto(url);
    await wait('#notice', 'Claude isn’t available to this page here');
    await page.click('#to-map');
    await wait('#map .next-up', 'Claude isn’t available to this page here, so it can’t look for ideas.');
    assert.ok(await page.locator('#b-find').isDisabled());
    await page.click('#b-pick-trade');
    assert.match(flat(await text('.firsts')), /A first test, for €0/);
    await page.click('#b-map-close');
    await page.waitForFunction(() => !document.getElementById('map').open);
    assert.deepEqual(problems, []);
  }));
});
