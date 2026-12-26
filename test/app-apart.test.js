/* Taking a business apart on the app page, in a real browser: somebody names a business they like, sees what holds
   it up and where every fact comes from, and starts their own from the pieces. In a running business the team does
   it. The set-up is the same as for the other tests of the page (browser.js), and so is what "shoot" checks. Boxful
   is made up (boxful.js), and so is the web it is looked up in. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, savedBusiness, noBrowser } from './browser.js';
import { clock, working } from './business.js';
import { BOXES, REBUILT } from './boxful.js';
import { run } from '../app/agents.js';
import { OWNER } from '../src/harness.js';

const flat = t => t.replace(/\s+/g, ' ').trim();
const at = id => `[id="${id}"]`;
const focus = page => page.evaluate(() => document.activeElement.id);
const asked = page => page.evaluate(() => window.__asked);
const saved = stored => [...stored].filter(([, d]) => JSON.parse(d).kind === 'apart').map(([, d]) => JSON.parse(JSON.parse(d).t));

/** The start page, with the screen to take something apart open over it. */
async function opened({ page, url, wait }) {
  await page.goto(url);
  await wait('#list', /None yet|can’t be saved|Saved/);
  await speed(page, 2);
  await page.click('#to-apart');
  await wait('#apart[open]');
}
/** Has Claude take Boxful apart. */
async function boxful({ page, wait }) {
  await page.fill('#apart-name', 'Boxful');
  await page.fill('#apart-site', 'https://www.boxful.example/');
  await page.click('#b-apart-go');
  await wait('#b-apart-use');
}
/** Opens the page on a business that was made for the test, at the moment it is at. */
async function running({ page, url, stored, wait }, h) {
  const address = await savedBusiness(stored, url, h);
  await page.clock.install({ time: new Date(h.now()) });
  await page.goto(address);
  await wait('#tabs');
  await speed(page, 2);
}

describe('taking a business apart on the app page', { concurrency: 3, skip: noBrowser }, () => {
  it('shows what holds a business up, with the page behind everything that was found', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app;
    await opened(app);
    assert.equal(await focus(page), 'apart-title');
    assert.match(flat(await text('#apart')), /^Take a business apart Close See what holds a business up Claude lays out its nine parts and takes them out one by one\. .* An existing business Somebody else’s, or your own\. A business idea One that nobody has started yet\. A business model A way to earn, like a subscription or a marketplace\. Which business\? Its website, if you know it What do you know about it, or want to find out\? Look it up on the web You see on which pages things were found\. A search engine gets the name and the website, and nothing else you typed\. How to read it Nobody would miss it /);
    await shoot('apart-form');
    const refused = async (says, there) => { await page.click('#b-apart-go'); await wait('#toast.bad', says); assert.equal(await focus(page), there); };
    await refused('Say which business it is.', 'apart-name');
    await page.fill('#apart-name', 'Boxful');
    await page.fill('#apart-site', 'the one with the boxes');
    await refused('“the one with the boxes” isn’t the address of a website, like example.com. You can leave it empty.', 'apart-site');
    assert.equal(await asked(page), 0, 'nothing was asked for what can’t be taken apart');

    await boxful(app);
    assert.equal(await asked(page), 2, 'one question to look it up, and one to take it apart');
    assert.equal(await focus(page), 'apart-title', 'from the top');
    assert.equal(flat(await text('#apart .core')), 'Boxful, taken apart · boxful.example Somebody else decides what is for dinner, and it is there That is what it comes down to, when you take away everything it can do without. Deciding every evening becomes Dinner is at the door Opportunity cost saved A guess so far 90 minutes of deciding and shopping a week . The best other use: An evening walk Nobody knows yet what it is worth to them. Based on: one week that a reader wrote down');
    assert.equal(flat(await text('#apart .hint')), 'Claude looked at this: a business that sends boxes with dinners. What has a link was found on that page. Everything else is a guess. Not the one you meant?');
    assert.deepEqual((await page.locator('#apart .held li').allInnerTexts()).map(flat), ['3 parts hold it up', '4 parts help', '2 parts nobody would miss']);
    assert.deepEqual(await page.locator('#apart .bits h4').allInnerTexts(), ['The people', 'The work', 'The money']);

    /* In each group what holds it up comes first, and what nobody would miss comes last. */
    assert.deepEqual(await page.locator('#apart .bits section').evaluateAll(xs => xs.map(s => [...s.querySelectorAll('li')].map(li => `${li.className}: ${li.querySelector('h5').textContent}`))), [
      ['falls: What they get back', 'worse: Who it is for', 'worse: How it reaches them', 'same: How you stay in touch'],
      ['falls: What has to be done', 'worse: What it runs on', 'worse: Who else does part of it'],
      ['falls: What they pay for, and how', 'same: What it costs to run'],
    ]);
    assert.deepEqual((await page.locator('#apart .bits .sure').allInnerTexts()).sort(), [...Array(6).fill('A guess'), 'Found on boxful.example', 'Found on boxful.example', 'Found on news.example']);

    /* Every link goes to the website that was given or to a page that was found, and to nothing else. */
    const links = await page.locator('#apart a').evaluateAll(xs => [...new Set(xs.map(x => x.href))].sort());
    assert.deepEqual(links, ['https://boxful.example/', 'https://boxful.example/delivery', 'https://news.example/2026/boxful', 'https://www.boxful.example/prices'], 'without what an ad put behind it');
    await page.click('#taken-facts-' + (await page.locator('#apart details[id^="taken-facts-"]').getAttribute('id')).slice('taken-facts-'.length) + ' > summary');
    assert.equal(flat(await text('#apart details[id^="taken-facts-"]')), '3 things that were found, and where A box with three dinners for two costs €48 a week. Prices | Boxful on boxful.example The post brings the boxes. How your box gets to you on boxful.example A third of what comes in goes to ads. Boxful spends a third on ads on news.example');
    await page.click('#apart details[id^="taken-sums-"] > summary');
    assert.match(flat(await text('#apart .sums')), /^One household Pays €208 a month Costs Nobody knows yet Leaves Nobody knows yet When it pays for itself Nobody can tell yet, because this isn’t known: food and packing and the kitchen where they pack\. Where the amounts come from .*The box €48 a week .*Found on boxful\.example/);
    assert.match(flat(await text('#apart')), /What it rests on People stay long enough to earn back what the ads cost Ask five people who stopped when they did, and why\. What does the work already Spare capacity What you can do with the pieces Keep .* Decide for people, and let them change it Change .* Send a list for the shop they go to anyway, and no food Leave out .* The box, and the ads that pay for it Put it together again in your own way The list for tonight /);
    assert.match(flat(await text('#apart')), /This is for learning how it works\. Its name, its texts and its pictures stay theirs\./);
    await plainWords(page, 'a business that was taken apart');
    await shoot('apart-found');
    await page.click('#b-apart-copy');
    await wait('#toast', 'Copied');
    const copied = await page.evaluate(() => window.__copied);
    assert.match(copied, /Boxful/);
    assert.match(copied, /https:\/\/news\.example\/2026\/boxful/);
    assert.doesNotMatch(copied, /undefined|null|\[object/);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('takes along what somebody learned into the business they start', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app;
    await opened(app);
    await boxful(app);

    /* Along with an idea of their own, or not after all. */
    await page.click('#b-apart-use');
    await wait('#toast', 'Now say what your own idea is. This goes along with it.');
    assert.equal(await page.locator('#apart[open]').count(), 0);
    assert.deepEqual([await focus(page), flat(await text('#taken'))], ['idea', 'What you learned from Boxful Claude and the team take it along.']);
    assert.match(flat(await text('#to-apart')), /^Take another business apart\? What you learned from Boxful is in here too\.$/);
    await shoot('apart-along');
    await page.locator('#taken button').click();
    assert.equal(await page.locator('#taken').isVisible(), false);

    /* Or an idea that was made from the pieces. */
    await page.click('#to-apart');
    await wait('#b-apart-use');
    await page.click('#b-apart-idea-2');
    assert.deepEqual([await page.inputValue('#idea'), await focus(page), flat(await text('#taken'))], [REBUILT[2].idea, 'start', 'What you learned from Boxful Claude and the team take it along.']);
    await page.click('#start');
    await wait('#b-answer-any');
    await page.fill('#say', 'Busy families who cook at home. 14 days free, then €6 a month.');
    await page.click('#send');
    await wait('#b-agree');
    await page.click('#b-agree');
    await wait('#tabs');
    await page.click('#tab-plan');
    const card = page.locator('#panel section.card', { hasText: 'What you learn from others' });
    assert.equal(flat(await card.innerText()), 'What you learn from others Boxful Somebody else decides what is for dinner, and it is there. Read it Take another one apart');
    await card.locator('button', { hasText: 'Read it' }).click();
    await wait('#panel details.card[open]', 'Boxful, taken apart');
    const made = flat(await page.locator('#panel details.card[open]', { hasText: 'Boxful, taken apart' }).innerText());
    assert.match(made, /^In use .* Somebody else decides what is for dinner, and it is there Deciding every evening becomes Dinner is at the door /);
    assert.match(made, /3 parts hold it up 4 parts help 2 parts nobody would miss/);
    await plainWords(page, 'a business that was started with what somebody learned');
    await shoot('apart-in-business');

    /* The next idea starts without it. */
    await page.click('#back');
    await wait('#start-form');
    assert.equal(await page.locator('#taken').isVisible(), false);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('keeps it for later, puts a better one in its place, and asks before throwing it away', () => using(undefined, {}, async app => {
    const { page, stored, problems, text, shoot, wait } = app;
    await opened(app);
    await page.fill('#apart-name', 'Boxful');
    await page.fill('#apart-more', 'Why do people stay?');
    await page.click('#b-apart-go');
    await wait('#b-apart-use');
    await page.click('#b-apart-use');
    await page.waitForFunction(() => window.__copied === undefined);
    assert.deepEqual(saved(stored).map(x => x.apart.of), [{ ...BOXES, site: '', more: 'Why do people stay?' }]);

    /* It is there again after a reload, and still goes along. */
    await page.reload();
    await wait('#to-apart', 'Take another business apart?');
    await speed(page, 2);
    assert.equal(flat(await text('#taken')), 'What you learned from Boxful Claude and the team take it along.');
    await page.click('#to-apart');
    await wait('#b-apart-form');
    await page.click('#b-apart-form');
    assert.equal(await page.inputValue('#apart-name'), '', 'another one starts empty');
    assert.equal(flat(await page.locator('#apart section.card', { hasText: 'What you took apart before' }).innerText()), 'What you took apart before Boxful Somebody else decides what is for dinner, and it is there');
    await shoot('apart-before');
    await page.locator('#apart .shelf button').click();
    await wait('#b-apart-use');

    /* It wasn't the right one. Its fields are as they were, and the new one comes in its place, also in what goes along. */
    await page.click('#b-apart-redo');
    assert.deepEqual([await focus(page), await page.inputValue('#apart-name'), await page.inputValue('#apart-site'), await page.inputValue('#apart-more')], ['apart-site', 'Boxful', '', 'Why do people stay?']);
    await page.fill('#apart-site', 'boxful.example');
    await page.click('#b-apart-go');
    await wait('#b-apart-use');
    await page.click('#b-apart-close');
    assert.equal(flat(await text('#to-apart')), 'Take another business apart? What you learned from Boxful is in here too.');
    assert.equal(flat(await text('#taken')), 'What you learned from Boxful Claude and the team take it along.');
    await assert.doesNotReject(async () => { for (let i = 0; i < 40 && saved(stored).length !== 1; i++) await new Promise(r => setTimeout(r, 25)); });
    assert.deepEqual(saved(stored).map(x => x.apart.of), [{ ...BOXES, more: 'Why do people stay?' }], 'one is left, about the right one');

    /* An idea is another thing: it stands beside it. */
    await page.click('#to-apart');
    await page.click('#b-apart-form');
    await page.click('#b-apart-kind-idea');
    await page.click('#b-apart-go');
    await wait('#toast.bad', 'Say what the idea is.');
    assert.equal(await focus(page), 'apart-idea');
    await page.fill('#apart-idea', 'Soup that comes by bicycle');
    await page.click('#b-apart-go');
    await wait('#b-apart-use');
    assert.match(flat(await text('#apart')), /The idea “Soup that comes by bicycle”, taken apart/);
    assert.equal(flat(await text('#apart .hint')), 'Nobody does this yet, as far as we know. So this is how it would have to work, and most of it is a guess until somebody tries it.');
    assert.equal(await page.locator('#apart a').count(), 0, 'nothing was looked up, so there is no page to go to');
    await shoot('apart-idea');

    /* Throwing it away asks first. */
    await page.click('#b-apart-ask');
    assert.equal(await focus(page), 'b-apart-keep');
    assert.match(flat(await text('#apart')), /Throw it away\? What you learned from the idea “Soup that comes by bicycle” is gone then\. Throw it away Keep it/);
    await page.click('#b-apart-keep');
    await page.click('#b-apart-ask');
    await page.locator('#apart button.primary', { hasText: 'Throw it away' }).click();
    await wait('#apart .shelf', 'Boxful');
    assert.doesNotMatch(flat(await text('#apart .shelf')), /Soup/);
    assert.deepEqual(saved(stored).map(x => x.apart.of.text), ['Boxful']);
    await page.keyboard.press('Escape');
    assert.deepEqual([await page.locator('#apart[open]').count(), await page.locator('#taken').isVisible()], [0, true]);
    await plainWords(page, 'the start page with something that goes along');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('says so when nothing was found, when the search fails, and when it can’t search', async () => {
    const result = (web, steps) => using({ lensMissing: true, web }, {}, async app => {
      await opened(app);
      await steps(app);
      assert.deepEqual(app.problems, [], 'no errors in the console');
    });
    const memory = /So it all comes from memory, which may be old or wrong\./;
    await Promise.all([
      result('nothing', async app => {
        await boxful(app);
        const said = flat(await app.text('#apart .hint'));
        assert.match(said, /^Claude searched the web and found no page that tells how this works\./);
        assert.match(said, memory);
        assert.match(said, /Not the one you meant\?$/);
        assert.equal(await app.page.locator('#apart .sure').count(), 0, 'said once, and not nine times');
        assert.equal(await app.page.locator('#apart details[id^="taken-facts-"]').count(), 0);
      }),
      result('busy', async app => {
        await boxful(app);
        const said = flat(await app.text('#apart .hint'));
        assert.match(said, /^Looking it up didn’t work this time\./);
        assert.match(said, memory);
        assert.match(said, /Try it again$/);
        await app.page.click('#b-apart-redo');
        assert.equal(await app.page.inputValue('#apart-name'), 'Boxful');
        assert.equal(await app.page.isChecked('#apart-look'), true);
      }),
      result('fails', async app => {
        await boxful(app);
        assert.equal(flat(await app.text('#apart .hint')), 'Looking it up didn’t work this time. So it all comes from memory, which may be old or wrong.', 'trying it again wouldn’t help when the page can’t search at all');
        await app.page.click('#b-apart-form');
        assert.equal(await app.page.locator('#apart-look').count(), 0);
      }),
      result('off', async app => {
        assert.match(flat(await app.text('#apart .write')), /Claude can’t search the web from here, so it works from memory\. That may be old or wrong, and everything in it is called a guess\.$/);
        assert.equal(await app.page.locator('#apart-look').count(), 0);
        await boxful(app);
        assert.equal(await asked(app.page), 1, 'no question to look it up');
        assert.equal(flat(await app.text('#apart .hint')), 'Nothing was looked up, so it all comes from what Claude knows and what you told it. That may be old or wrong.');
        assert.equal(await app.page.locator('#b-apart-redo').count(), 0);
        await app.shoot('apart-memory');
      }),
    ]);
  });

  it('can be stopped, and says what to do when Claude is busy or not allowed', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app;
    await opened(app);
    await page.click('#b-apart-kind-model');
    assert.equal(await page.isChecked('#apart-look'), false, 'the words of a business model don’t go to a search engine by themselves');
    await page.click('#b-apart-shape-sides');
    assert.match(await page.inputValue('#apart-model'), /^Two groups who need each other\. /);
    assert.equal(await focus(page), 'apart-model');
    await speed(page, 1500);
    await page.click('#b-apart-go');
    await wait('#apart .next-up', 'Claude takes the business model “Two groups who need each other” apart.');
    await shoot('apart-busy');
    await page.click('#b-apart-stop');
    await wait('#b-apart-go');
    assert.equal(await page.locator('#apart [role=alert]').count(), 0, 'who stops it isn’t told that something went wrong');
    await speed(page, 2);
    await page.evaluate(() => { window.__failNext = true; });
    await page.click('#b-apart-go');
    await wait('#apart [role=alert]');
    assert.match(await page.inputValue('#apart-model'), /^Two groups who need each other\. /, 'what was filled in stays');
    await page.evaluate(() => { window.__deny = true; });
    await page.click('#b-apart-go');
    await wait('#apart', /allow/i);
    await plainWords(page, 'when Claude isn’t allowed');
    await page.evaluate(() => { window.__deny = false; });
    await page.click('#b-apart-go');
    await wait('#b-apart-use');
    assert.match(flat(await text('#apart')), /The business model “Two groups who need each other”, taken apart/);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('is a step in a business: the owner names one, the team takes it apart, and the owner decides', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await working({}, clock());
    await running(app, h);
    await page.click('#tab-plan');
    const card = page.locator('#panel section.card', { hasText: 'Learn from a business' });
    assert.equal(flat(await card.innerText()), 'Learn from a business The team takes one apart, or this business itself: which parts hold it up, what nobody would miss, and what you can do with the pieces. Take one apart');
    await card.locator('button').click();
    await wait('#editor[open]');
    assert.deepEqual([await focus(page), await page.inputValue('#s-apart-kind')], ['s-apart-name', 'business']);
    await shoot('apart-step');
    const save = async (says, there) => { await page.click('#b-save-step-apart'); await wait('#toast.bad', says); assert.equal(await focus(page), there); };
    await save('Say which business it is.', 's-apart-name');
    await page.selectOption('#s-apart-kind', 'model');
    await page.click('#b-apart-shape-free');
    assert.match(await page.inputValue('#s-apart-model'), /^Free for most people\. /);
    await page.selectOption('#s-apart-kind', '');
    assert.equal(await page.locator('#s-apart-more').count(), 0, 'what people use now needs no words from the owner');
    await wait('#block-apart', 'The team says which one that is, from memory. So all of it is called a guess. Name one to have it looked up on the web.');
    await shoot('apart-step-open');
    await page.selectOption('#s-apart-kind', 'business');
    await page.fill('#s-apart-name', 'Boxful');
    await page.fill('#s-apart-site', 'boxful');
    await save('“boxful” isn’t the address of a website, like example.com. You can leave it empty.', 's-apart-site');
    await page.fill('#s-apart-site', 'boxful.example');
    await page.click('#b-save-step-apart');
    await wait('#block-apart', 'It takes apart: Boxful (boxful.example).');
    await plainWords(page, 'the step that takes a business apart');
    await page.click('#b-steps-done');
    await wait('#panel section.card', 'Boxful comes next, when the team is at that step.');

    /* The team looks it up once, for all of them, and then every agent takes it apart. */
    await speed(page, 300);
    await page.click('#tab-today');
    await page.click('#b-go');
    await wait('#panel', 'First Claude looks up Boxful on the web, once for all of them.');
    await speed(page, 2);
    await wait('#panel .card.you h2', 'See Boxful taken apart');
    await wait('#flow', 'See Boxful taken apart');
    assert.match(flat(await text('#flow')), /Your turn See Boxful taken apart/);
    await wait('#story', 'Claude looked up Boxful on the web');
    assert.match(flat(await text('#story')), /The team took Boxful apart .* Claude looked up Boxful on the web It found 3 facts with a page to show for them\./);
    const paper = flat(await text('#panel .card.you .taken'));
    assert.match(paper, /^boxful\.example /);
    assert.match(paper, /The parts, pulled apart .* What this business can do with the pieces Keep /);
    await plainWords(page, 'a business the team took apart');
    await shoot('apart-yes');

    /* The owner changes it: what was found keeps its page, and what they wrote is their word. */
    await page.click(at('b-ask-write:apart'));
    assert.equal(await focus(page), 'w-apart-title');
    await shoot('apart-write');
    await page.fill('#w-apart-core', 'Dinner is settled before anybody is hungry');
    await page.fill('#w-apart-3', 'They call everybody who stops.');
    await page.selectOption('#w-apart-holds-contact', 'falls');
    await page.fill('#w-apart-without-contact', '');
    await page.click('#b-write-made-apart');
    await wait('#toast', 'Saved. The team works from yours now.');
    await wait('#story', 'You changed what the team learns from Boxful');
    await page.click('#tab-team');
    const mine = page.locator('#panel details.card', { hasText: 'Boxful, taken apart' }).first();
    if (await mine.getAttribute('open') === null) await mine.locator('> summary').click();
    const said = flat(await mine.innerText());
    assert.match(said, /Dinner is settled before anybody is hungry/);
    assert.match(said, /How you stay in touch They call everybody who stops\. You said so It falls over without it\./);
    assert.match(said, /Found on boxful\.example/);
    await plainWords(page, 'what the owner changed');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('takes in one from the start page at once, and stands beside what the team took apart', () => using(undefined, {}, async app => {
    const { page, stored, problems, text, shoot, wait } = app, { h, ask } = await working({}, clock());
    h.workflow.plug(OWNER, 'apart', { at: 1, of: { kind: 'ours', more: 'What could we stop doing?' } });
    await run(h, ask);
    h.made.use(OWNER, h.made.latest('apart').id);
    const address = await savedBusiness(stored, app.url, h);
    await page.clock.install({ time: new Date(h.now()) });
    await opened(app);
    await boxful(app);
    await page.click('#b-apart-close');
    await page.goto(address);
    await wait('#tabs');
    await speed(page, 2);
    await page.click('#tab-plan');
    const card = page.locator('#panel section.card', { hasText: 'What you learn from others' });
    assert.match(flat(await card.innerText()), /^What you learn from others Your business .* Read it Take another one apart You took this apart before you started: Use Boxful$/);
    await card.locator('button', { hasText: 'Use Boxful' }).click();
    await wait('#toast', 'The team learns from Boxful now.');
    const both = flat(await card.innerText());
    assert.match(both, /Boxful Somebody else decides what is for dinner, and it is there\. Read it/);
    assert.match(both, /Your business /);
    assert.doesNotMatch(both, /You took this apart before/);
    await shoot('apart-both');
    await plainWords(page, 'two that were taken apart');

    /* One of them is put aside on the Team tab, and the other stays. */
    await page.click('#tab-team');
    const box = page.locator('#panel details.card', { hasText: 'Boxful, taken apart' }).first();
    if (await box.getAttribute('open') === null) await box.locator('> summary').click();
    await box.locator('button', { hasText: 'Stop using it' }).click();
    await box.locator('button.primary', { hasText: 'Stop using it' }).click();
    await wait('#panel details.card', 'Put aside');
    await page.click('#tab-plan');
    assert.doesNotMatch(flat(await card.innerText()), /Boxful Somebody/);
    assert.match(flat(await card.innerText()), /Your business /);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));
});
