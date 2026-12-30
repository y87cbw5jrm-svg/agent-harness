/* What others don't see, on the app page in a real browser. The owner reads what most people think next to what they
   believe themselves, finds out whether most people do think that and whether it is so, and reads what follows: an edge,
   or one of the three other ways it can end. The set-up is the same as for the other tests of the page (browser.js), and
   so is what "shoot" checks. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, savedBusiness, noBrowser } from './browser.js';
import { atPitStop, clock, connect, working } from './business.js';
import { run } from '../app/agents.js';
import { OWNER } from '../src/harness.js';

const flat = t => t.replace(/\s+/g, ' ').trim();
const at = id => `[id="${id}"]`;
const focus = page => page.evaluate(() => document.activeElement.id);
/** Opens a part that folds away, unless it is open already: it stays as the owner left it. */
const unfold = async (page, id) => { if (await page.locator(`#${id}`).getAttribute('open') === null) await page.click(`#${id} > summary`); };
const CARD = '#panel .belief', EVERY = /./;
const PAIR = 'Most people think Families want more recipes to choose from You believe They are tired of choosing';
const ASK = 'What do most people think about this problem that you believe is wrong?';

async function opened({ page, url, stored, wait }, h) {
  await page.clock.install({ time: new Date(h.now()) });
  await page.goto(await savedBusiness(stored, url, h));
  await wait('#tabs');
  await speed(page, 2);
}
/** A business whose test waits for a yes, so nothing on the page moves by itself. */
async function waiting(faults = {}) {
  const { h, ask } = await working({ belief: true, ...faults });
  connect(h);
  await run(h, ask);
  return h;
}
/** Filling in what the owner found out about one of the two. */
const finding = page => {
  const f = (from, which, k) => `edge-${from}-${which}-${k}`, save = (which, from = 'plan') => page.click(at(`b-found-edge-${from}:${which}`));
  const tap = async (which, is, from = 'plan') => { const id = f(from, which, `is-${is}`); await page.locator(`label:has([id="${id}"])`).click(); assert.equal(await page.isChecked(at(id)), true); };
  const start = (which, from = 'plan') => page.click(at(`b-ask-edge:${from}:${which}`));
  return { f, save, tap, start, all: async (which, is, text, from = 'plan') => { await start(which, from); await tap(which, is, from); await page.fill(at(f(from, which, 'text')), text); await save(which, from); } };
};

describe('what others don’t see, on the app page', { concurrency: 2, skip: noBrowser }, () => {
  it('asks two things of the owner, and calls it an edge only when both are known', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, find = finding(page), card = async () => flat(await text(CARD));
    await opened(app, await waiting());
    assert.match(await card(), new RegExp(`^What you see and others don’t ${PAIR} If you are right and they aren’t, you can make something for these people that nobody else makes, .* Two things to find out Do most people think that\\? Ask five people .* I found out Are they wrong\\? Look at what people do, .* A test shows it: “A guided first week”\\. I found out How it can end$`));
    await unfold(page, 'edge-ends');
    assert.deepEqual(await page.locator('.corners li b').allInnerTexts(), ['Your edge', 'Most people were right', 'True, but no edge', 'Nobody has it right']);
    assert.equal(await page.locator('.corners .out').count(), 0);
    await plainWords(page, 'a belief nobody checked');
    await shoot('two things to find out');

    /* Nothing is saved without an answer and where it comes from, and the cursor goes to what is missing. */
    await find.start('others');
    assert.equal(await focus(page), 'edge-plan-others-is-yes');
    await find.save('others');
    await wait('#toast.bad', 'Choose what you found out.');
    assert.equal(await focus(page), 'edge-plan-others-is-yes');
    await find.tap('others', 'yes');
    await find.save('others');
    await wait('#toast.bad', 'Write down whom you asked, and what they said.');
    assert.equal(await focus(page), 'edge-plan-others-text');
    await page.fill(at('edge-plan-others-text'), 'Five parents at school. Four want more choice.');
    await shoot('what the owner asked');
    await find.save('others');
    await wait('#toast', 'Saved. The team knows it now.');
    assert.match(await card(), /^What you see and others don’t .* One thing left to find out Do most people think that\? Yes, most of them do\. Five parents at school\. Four want more choice\. I know more now Are they wrong\?/);
    assert.deepEqual((await page.locator('.corners .out b').allInnerTexts()), ['True, but no edge', 'Nobody has it right'], 'what it can’t be any more');

    /* What people did shows the other half: now it is an edge, and the card says what follows. */
    await find.all('so', 'yes', 'They cooked more often when the week was chosen for them.');
    await wait('#toast', 'That is your edge. The team makes everything from it now.');
    await wait(`${CARD} h2`, 'Your edge');
    assert.match(await card(), /^Your edge Most people think Families want more recipes to choose from You were right They are tired of choosing .* Who sees it too Begin with them: parents who gave up on every recipe app\. They felt it already, and thought nobody else did\. /);
    await page.click('#b-ask-heard\\:plan');
    assert.equal(await focus(page), 'edge-plan-said');
    await page.click('#b-edge-heard-plan');
    await wait('#toast.bad', 'Write down what they said.');
    await page.fill('#edge-plan-said', 'I thought it was just me');
    await page.click('#b-edge-heard-plan');
    await wait('#toast', 'Saved. The team uses their words from now on.');
    assert.match(await card(), /“I thought it was just me” Take it out Somebody else said something .* That people agree with you doesn’t show that you are right: only what they do does\./);
    await unfold(page, 'edge-known');
    assert.match(await card(), /How you know it Do most people think that\? Yes, .* Are they wrong\? Yes, .* They cooked more often when the week was chosen for them\. I know more now Your edge They think so, and they are wrong This is how it ended\. /);
    await plainWords(page, 'an edge');
    await shoot('your edge');

    /* All of it is still there after a visit to another tab, and in the plan. */
    await page.click('#tab-plan');
    assert.match(flat(await text('#panel')), /What others don’t see Most people think .* You were right They are tired of choosing .* Your edge Change it Take it out What customers want /);
    await wait('#saved', /^Saved$/);
    await page.reload();
    await wait('#tabs');
    await page.click('#tab-today');
    await wait(`${CARD} h2`, 'Your edge');
    assert.match(await card(), /“I thought it was just me”/);
    await page.click('#b-edge-unheard-plan-0');
    await wait('#toast', 'Taken out.');
    assert.doesNotMatch(await card(), /just me/);
    assert.deepEqual(problems, []);
  }));

  it('says that the team makes again what it made because of something that isn’t so', () => using(undefined, {}, async app => {
    const { page, wait, problems } = app, h = await waiting({ steps: ['customers', 'offer', 'test'] }), find = finding(page);
    const rests = h.made.list().filter(m => m.sees).map(m => m.id);
    assert.ok(rests.length, 'what these people are like rests on what the owner believes about them');
    await opened(app, h);
    await find.all('others', 'yes', 'Five parents. All of them want more.');
    await wait('#toast', 'Saved. The team knows it now.');
    await find.all('so', 'no', 'They asked for more recipes.');
    await wait('#toast', 'Saved. The team makes again what it made on that.');
    assert.deepEqual(problems, []);
  }));

  it('says so when most people were right, when others see it too and when nobody has it right, and asks for something else', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, find = finding(page), card = async () => flat(await text(CARD));
    await opened(app, await waiting());
    await find.all('so', 'no', 'They asked for more recipes.');
    await wait(`${CARD} h2`, 'It isn’t so');
    assert.match(await card(), /^It isn’t so Most people think Families want more recipes to choose from You believed They are tired of choosing /, 'who has it right nobody knows yet');
    assert.equal(await page.locator(`${CARD} .own del`).innerText(), 'They are tired of choosing');
    await unfold(page, 'edge-known');
    await find.all('others', 'no', 'Five parents. None of them wants more.');
    await wait(`${CARD} h2`, 'Nobody has it right');
    await shoot('nobody has it right');
    await find.all('others', 'yes', 'Ten more parents. Nine do.');
    await wait(`${CARD} h2`, 'Most people were right');
    await plainWords(page, 'most people were right');

    /* A new one starts empty, and half of one is refused where it is missing. */
    await page.click('#b-ask-belief');
    assert.equal(await focus(page), 'edge-most');
    assert.match(await card(), new RegExp(`^What else do they get wrong\\? ${ASK.replace('?', '\\?')} `));
    assert.deepEqual([await page.inputValue('#edge-most'), await page.inputValue('#edge-instead')], ['', '']);
    await page.click('#b-edge-save');
    await wait('#toast.bad', 'Fill in what most people think about it.');
    await page.fill('#edge-most', 'Cooking takes too long');
    await page.click('#b-edge-save');
    await wait('#toast.bad', 'Say what you believe instead.');
    assert.equal(await focus(page), 'edge-instead');
    await page.fill('#edge-instead', 'Cooking takes too long.');
    await page.click('#b-edge-save');
    await wait('#toast.bad', EVERY);
    assert.equal(await focus(page), 'edge-instead', 'what is the same is no belief of one’s own');
    await page.fill('#edge-instead', 'Clearing up is what they hate');
    await unfold(page, 'edge-ways');
    await shoot('something else');
    await page.click('#b-edge-save');
    await wait('#toast', 'Saved. The team looks for what follows from it.');
    assert.match(await card(), /^What you see and others don’t Most people think Cooking takes too long You believe Clearing up is what they hate .* Two things to find out /, 'nothing is known about the new one');

    /* The third way it can end. */
    await find.all('others', 'no', 'Everybody at the table said it.');
    await wait(`${CARD} h2`, 'Others see it too');
    assert.match(await card(), /^Others see it too Not what most people think Cooking takes too long You believe Clearing up is what they hate /);
    await unfold(page, 'edge-known');
    await find.all('so', 'yes', 'They paid for somebody who does it.');
    await wait(`${CARD} h2`, 'True, but no edge');
    await shoot('true but no edge');
    assert.deepEqual(problems, []);
  }));

  it('asks a business from before once, and leaves it at that until the owner fills it in under Plan', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, plan = async () => flat(await text('#panel'));
    await opened(app, await waiting({ belief: false }));
    /* One question at a time: first what the owner can miss. */
    assert.deepEqual([await page.locator(CARD).count(), await page.locator('#panel .miss').count()], [0, 1]);
    await page.click('#b-miss-later');
    await wait(`${CARD} h2`, 'What do others get wrong?');
    assert.match(flat(await text(CARD)), new RegExp(`^What do others get wrong\\? ${ASK.replace('?', '\\?')} .* What do most people think about it\\? And what do you believe\\? Save it Not now Nothing comes to mind\\? It stays a guess until people show who is right\\. Until you fill this in, everything goes on as it did\\.$`));
    await unfold(page, 'edge-ways');
    await plainWords(page, 'the question');
    await shoot('the question');
    await page.click('#b-edge-later');
    await wait('#toast', 'You find it under Plan, whenever you like.');
    assert.equal(await page.locator(CARD).count(), 0);
    await wait('#saved', /^Saved$/);
    await page.reload();
    await wait('#tabs');
    assert.equal(await page.locator(CARD).count(), 0, 'it isn’t asked again');

    await page.click('#tab-plan');
    assert.match(await plan(), new RegExp(`What others don’t see The plan doesn’t say it yet\\. ${ASK.replace('?', '\\?')} Fill it in What customers want `));
    await page.click('#b-ask-belief');
    assert.equal(await focus(page), 'edge-most');
    for (const [k, v] of Object.entries({ most: 'Families want more recipes to choose from', instead: 'They are tired of choosing', saw: 'They cook the same five', who: 'Parents who gave up' })) await page.fill(`#edge-${k}`, v);
    await shoot('filling it in');
    await page.click('#b-edge-save');
    await wait('#toast', 'Saved. The team looks for what follows from it.');
    assert.match(await plan(), new RegExp(`What others don’t see ${PAIR} Why you think so They cook the same five Who feels it already Parents who gave up Nobody knows yet What there is to find out stands under Today\\. Change it Take it out `));
    await page.click('#b-ask-belief');
    assert.equal(await page.inputValue('#edge-saw'), 'They cook the same five', 'a change starts from what is there');
    await page.click('#b-never-mind');
    await page.click('#b-edge-out');
    await wait('#toast', 'Your plan doesn’t say it any more.');
    assert.match(await plan(), /What others don’t see The plan doesn’t say it yet\./);
    assert.deepEqual(problems, []);
  }));

  it('says with an idea what others don’t see, and trying it once shows who is right', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h, ask } = await working({ budget: 0 });
    h.workflow.use(OWNER, 'zero');
    await run(h, ask);
    await opened(app, h);
    const LIST = 'Most people think Shopping takes long because the shop is big and busy This idea says People walk back and forth, because their list isn’t in the order of the shop';
    assert.match(flat(await text('.sheet')), new RegExp(`What others don’t see ${LIST} Why we think so Somebody with ten things on a list passed the bread three times\\. Who feels it already Parents who shop with a child along What shows who is right .* Nobody knows yet The fit `));

    /* The owner puts it right, in the owner's own words. Half of it is refused where it is missing. */
    await page.click('[id="b-ask-write:leverage"]');
    assert.equal(await page.inputValue('#w-leverage-most'), 'Shopping takes long because the shop is big and busy');
    await page.fill('#w-leverage-instead', '');
    await page.click('#b-write-made-leverage');
    await wait('#toast.bad', 'Say what you believe instead.');
    assert.equal(await focus(page), 'w-leverage-instead');
    await page.fill('#w-leverage-instead', 'Nobody writes a list in the order of the shop');
    await page.click('#b-write-made-leverage');
    await wait('#panel .card.you', 'Try “The list in the order of the shop” once');
    const mine = LIST.replace(/This idea says .*/, 'You believe Nobody writes a list in the order of the shop');
    assert.match(flat(await text('#panel .card.you')), new RegExp(`Your test shows who is right ${mine} When it holds, most people are wrong about this\\. When it doesn’t, they were right, and it cost you nothing to find out\\.`), 'an idea in the owner’s words is what the owner believes');
    await plainWords(page, 'an idea with what others don’t see');
    await shoot('an idea to try');

    /* What the numbers say about it is shown before they count. */
    await page.fill('#try-made-2-before', '40');
    await page.fill('#try-made-2-after', '39');
    await page.click('[data-act=tried]');
    await wait('#panel .card.you', 'You believed');
    await page.click('[data-act=never-mind]');
    await page.fill('#try-made-2-after', '28');
    await page.click('[data-act=tried]');
    await wait('#panel .card.you', 'You are right so far');
    await shoot('what it showed');
    await page.click('[data-act=tried][data-sure=yes]');
    /* It holds, so the business builds on it, and one question is left. */
    await wait(`${CARD} h2`, 'What you see and others don’t');
    assert.match(flat(await text(CARD)), /You are right so far Nobody writes a list in the order of the shop It comes from the idea “The list in the order of the shop”\. .* One thing left to find out Do most people think that\? .* Are they wrong\? Yes, .* Your test of “The list in the order of the shop”: From 40 to 28: 30% less\. It holds.* So far it held in what you tried yourself, so luck can play a part\. A test with more people makes it surer\./);
    assert.deepEqual(problems, []);
  }));

  it('says beforehand when a test shows who is right, and afterwards what it showed', () => using(undefined, { width: 1280, height: 900 }, async app => {
    const { page, text, wait, shoot, problems } = app, { h } = await atPitStop({ belief: true }, { share: { A: 0.08, B: 0.14 }, now: clock() });
    await opened(app, h);
    assert.match(flat(await text(CARD)), new RegExp(`^What you see and others don’t ${PAIR.replace('You believe', 'You were right')} .* One thing left to find out Do most people think that\\? .* I found out Are they wrong\\? Yes, .* Your test of “A guided first week”: Version B won: `));
    assert.match(flat(await text('#panel .card.you')), /What people did shows that “They are tired of choosing” is so\. Nobody knows yet whether others see it too\./, 'the pit stop says it too');
    await page.click('#tab-tests');
    await page.locator('#panel .card.test summary').first().click();
    assert.match(flat(await text('#panel .card.test')), new RegExp(`Who is right ${PAIR.replace('You believe', 'You were right')} This test shows that you are right\\.`));
    await plainWords(page, 'a test that shows who is right');
    await shoot('a test that shows who is right');
    assert.deepEqual(problems, []);
  }));

  it('asks it on the leverage map too, of somebody without an idea', () => using(undefined, {}, async app => {
    const { page, url, text, wait, shoot, problems } = app;
    await page.goto(url);
    await wait('#list', 'None yet');
    await page.click('#to-map');
    await wait('#map[open]');
    assert.match(flat(await text('.crane')), /Why had nobody made that change\? Most people think More work needs another crane .* The coils are stored in the wrong order/);
    await page.fill('#map-words', 'The bakery in my street throws away bread every evening.');
    await page.fill('#map-wrong', 'Everybody wants fresh bread. My neighbours don’t mind.');
    await speed(page, 2);
    await page.click('#b-find');
    await wait('.idea');
    const ideas = (await page.locator('.ideas .idea').allInnerTexts()).map(flat);
    assert.match(ideas[0], /Most people think Loading takes long because there is only one crane This idea says The crane goes back all the time, /);
    assert.match(ideas[1], /Others see this too, so everybody can make this change\./, 'nothing is made up when there is nothing');
    await plainWords(page, 'ideas with what others don’t see');
    await shoot('ideas that others don’t see');
    await page.click('#b-map-back');
    assert.equal(await page.inputValue('#map-wrong'), 'Everybody wants fresh bread. My neighbours don’t mind.', 'what was typed is still there');
    assert.deepEqual(problems, []);
  }));
});
