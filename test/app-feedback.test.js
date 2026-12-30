/* The version for feedback in a real browser: somebody walks past every stage with the example, says what they think
   of a screen, points at a part of it, sends the notes to Claude and reads what Claude answered. What they already
   had in the app stays out of it. The set-up is the same as for the other tests of the page (browser.js). */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, savedBusiness, agreedBusiness, noBrowser } from './browser.js';
import { clock, started, working } from './business.js';
import { STAGES } from '../app/feedback/stages.js';

const flat = t => t.replace(/\s+/g, ' ').trim();
const LIST = 'data/users/viewer-1/lists';
const notesIn = stored => [...stored].filter(([k]) => k.startsWith(`${LIST}/feedback/`)).map(([k, d]) => ({ id: k.split('/').pop(), ...JSON.parse(d) })).sort((a, b) => a.at.localeCompare(b.at));
const focus = page => page.evaluate(() => document.activeElement.id);
const hash = page => page.evaluate(() => location.hash);
const kept = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const here = ({ page }, id, timeout = 8000) => page.waitForFunction(([n, all]) => new RegExp(`^${n} of ${all}`).test(document.querySelector('.fb-where > span')?.textContent || ''), [STAGES.findIndex(s => s.id === id) + 1, STAGES.length], { timeout });
const name = async ({ page }) => page.locator('.fb-where b').innerText();

/** Opens the page, at a stage of the example when there is one. */
async function opened(app, stage = '') {
  await app.page.goto(`${app.url}${stage ? `#stage-${stage}` : ''}`);
  if (stage) await here(app, stage); else await app.wait('#list', /None yet|can’t be saved|Saved/);
}
/** Writes a note about what is on the screen. */
async function say({ page, wait }, kind, text = '') {
  await page.click('#b-fb-give');
  if (kind) await page.click(`#b-fb-kind-${kind}`);
  if (text) await page.fill('#fb-text', text);
  await page.click('#b-fb-save');
  await page.locator('#fb-note').waitFor({ state: 'hidden' });
}
/** What the bar lies over that somebody has to get at, on a small phone, a phone and a computer: the buttons at the
    bottom of a window, the tabs of a business, and the end of what there is to read. */
async function covered(page) {
  const back = page.viewportSize(), all = [];
  for (const [width, height] of [[320, 640], [1280, 800], [back.width, back.height]]) {
    await page.setViewportSize({ width, height });
    all.push(...await page.evaluate(async () => {
      await new Promise(requestAnimationFrame);
      const box = [...document.querySelectorAll('dialog[open]')].pop(), scroller = box || document.documentElement, was = scroller.scrollTop, bar = document.getElementById('fb-bar').getBoundingClientRect(), over = [];
      const place = box ? box.firstElementChild : document.querySelector('main:not([hidden])'), low = box ? place.querySelector('.ed-foot') : document.querySelector('#tabs:not([hidden])');
      for (const y of [0, scroller.scrollHeight]) {
        scroller.scrollTop = y;
        const r = low && low.getBoundingClientRect();
        if (r && r.height && bar.bottom > r.top && bar.top < r.bottom) over.push(`${innerWidth}px: the buttons at the bottom`);
      }
      /* What has a scroll bar of its own ends where that ends. */
      const inner = x => { for (let p = x.parentElement; p && p !== place; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY)) return true; return false; };
      const end = Math.max(...[...place.querySelectorAll('p,button,a,li,input,textarea,h2,h3,h4,.card,.legend')].filter(x => !x.closest('.ed-foot,#tabs,#fb') && x.checkVisibility() && !inner(x)).map(x => x.getBoundingClientRect().bottom));
      if (end > bar.top) over.push(`${innerWidth}px: the last ${Math.round(end - bar.top)} pixels`);
      scroller.scrollTop = was;
      return over;
    }));
  }
  return all;
}
const OK = { feedback: true };

describe('the walk past every stage', { concurrency: 3, skip: noBrowser }, () => {
  it('goes from the start page to the last document, and says at each stage where you are', () => using(undefined, OK, async app => {
    const { page, problems, text, wait, stored } = app;
    await opened(app);
    assert.match(flat(await text('#fb-home')), /^Say what has to change This version of the app is for your feedback\. .* See every stage All stages 37 stages to look at$/);
    await page.click('#b-fb-walk');
    for (const [i, s] of STAGES.entries()) {
      await here(app, s.id);
      assert.equal(await name(app), s.name);
      assert.equal(await hash(page), `#stage-${s.id}`);
      await plainWords(page, s.name);
      assert.deepEqual(await covered(page), [], `what the bar covers at “${s.name}”`);
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.id).join()), { map: 'map', ideas: 'map', subject: 'apart', pieces: 'apart', steps: 'editor', docs: 'docs', doc: 'docs' }[s.id] || '', s.id);
      /* The page says that it is an example wherever it isn't covered. */
      if (!(await page.locator('dialog[open]').count())) assert.match(flat(await text('#fb-strip')), /^An example\. Nothing is saved.* Stop$/);
      if (i < STAGES.length - 1) await page.click('#b-fb-on');
    }
    assert.match(await page.locator('#b-fb-on').getAttribute('aria-label'), /That was the last stage/);
    await page.click('#b-fb-on');
    await wait('#fb-notes[open]');
    assert.equal(await focus(page), 'fb-notes-title');
    assert.equal(stored.size, 0, 'nothing of it is saved');
    assert.equal(await page.evaluate(() => window.__asked), 0, 'and nothing was asked of Claude');
    assert.deepEqual(problems, []);
  }));

  it('shows what is at each stage, and starts at the card that it is about', () => using(undefined, OK, async app => {
    const { page, text, wait } = app;
    await opened(app, 'agree');
    await wait('#b-agree');
    for (const [id, sel, says] of [['steps', '#editor', /Take a business apart/], ['pieces', '#apart', /Boxful, taken apart/], ['misses', '#talk', /What do most people think about families and dinner that you believe is wrong\?.* I don’t know yet /], ['try', '#panel', /Try these 2 ideas once.*Little can be lost with this.*The dinners you know already.*Most people think “Families want more recipes to choose from”, and this idea says “They are tired of choosing”\..*Two neighbours, one trip.*Others see this too.*See what it says/], ['edge', '#panel', /Your edge.*You are right so far They are tired of choosing So far it held in what you tried yourself, so luck can play a part\..*Who sees it too.*“I thought I was the only one who is done with choosing”/], ['side', '#panel', /Show these 3 versions of the offer to real people.*What people do decides, and most may fail.*take 6 for each.*See which one wins.*1 version is held back/], ['again', '#panel', /Show “One dinner, at three o’clock” once more, to other people.*The first time.*4 of 6.*See if it holds/], ['made', '#panel', /Decide on the offer.*When it goes wrong.*A child with an allergy gets a dinner with nuts in it.*Your customers’.*No nuts, and somebody checked.*Go on without it/], ['approve', '#panel', /Start “Guided week or Price shown”\?.*It shows who is right.*When version B wins, you are right\..*Little can be lost with this/], ['guest', '#panel', /A question for Max/], ['result', '#panel', /Show everyone version B/], ['groups', '#panel', /Start at one school gate.*Parents on one school square.*I’ll ask them/], ['asking', '#panel', /Ask a few people.*Save what they did/], ['beach', '#panel', /What do you see them do now\?.*Your beachhead.*Parents on one school square.*They don’t all come back by themselves yet/], ['won', '#panel', /You captured your beachhead.*Parents on one school square.*This group is yours, completely/], ['next', '#panel', /Which small group comes next\?.*Parents of the other schools in town/], ['only', '#panel', /Your monopoly\s+Captured\s+Parents on one school square\s+Captured\s+Parents of the other schools in town\s+Captured\s+Bakers who start at four\s+You are the only one in dinner plans for people who have no time to think about them/], ['pitstop', '#panel', /The team advises you to change the plan.*In “Parents on one school square”, 10 people pay/], ['growth', '#panel', /More people come straight to you/], ['doc', '#docs', /Weekly meal planner.*Version 2/]]) {
      await page.goto(`${app.url}#stage-${id}`);
      await here(app, id);
      assert.match(flat(await text(sel)), says, id);
      /* What others don't see nobody can choose for the owner. Not knowing it yet is the one answer to tap. */
      if (id === 'misses') assert.deepEqual(await page.locator('#chat .answers button').allInnerTexts(), ['I don’t know yet']);
      const own = { edge: 'Your edge', growth: 'More people come straight to you', beach: 'What do you see them do now?', won: 'You captured your beachhead', only: 'Your monopoly' }[id];
      if (!own) continue;
      /* All of the card is on the screen, or its top when it doesn't fit. */
      const card = await page.locator('#panel .card', { hasText: own }).first().boundingBox(), bar = await page.locator('#fb-bar').boundingBox(), top = await page.locator('#fb-strip').boundingBox();
      assert.ok(card.y >= Math.max(0, top.y + top.height) && (card.y + card.height < bar.y || card.y < bar.y / 3), `“${own}” is on the screen: ${JSON.stringify([card, bar, top])}`);
    }
  }));

  it('goes back and on, with the buttons and with the browser, and a page that is loaded again stays where it was', () => using(undefined, OK, async app => {
    const { page, problems, wait } = app;
    await opened(app);
    await page.click('#b-fb-walk');
    await here(app, 'start');
    assert.equal(await page.locator('#b-fb-back').isDisabled(), true);
    await page.click('#b-fb-on'); await here(app, 'map');
    await page.click('#b-fb-on'); await here(app, 'ideas');
    await page.click('#b-fb-back'); await here(app, 'map');
    await page.goBack(); await here(app, 'ideas');
    await page.goBack(); await here(app, 'map');
    await page.goForward(); await here(app, 'ideas');
    await page.reload(); await here(app, 'ideas');
    assert.equal(await page.locator('#map[open]').count(), 1);
    /* Somewhere else while a stage is still being made ready: the last one counts. */
    await page.evaluate(() => { location.hash = '#stage-growth'; });
    await wait('.fb-where', /One moment/);
    await page.evaluate(() => { location.hash = '#stage-talk'; });
    await here(app, 'talk');
    await page.waitForTimeout(1200);
    assert.equal(await name(app), 'Making the plan');
    assert.equal(await page.locator('dialog[open]').count(), 0);
    /* Out of the example and in again: it goes on where it was. */
    await page.click('#b-fb-stop');
    await wait('#fb-home', /Go on at “Making the plan”/);
    assert.equal(await hash(page), '');
    await page.click('#b-fb-walk'); await here(app, 'talk');
    /* With the browser, back to before it began. */
    while (await page.locator('#fb-strip').isVisible()) { await page.goBack(); await page.waitForTimeout(50); }
    await wait('#fb-home');
    assert.equal(await hash(page), '');
    assert.deepEqual(problems, []);
  }));

  it('the example works like the app: what you tap there does what it does in a business of your own', () => using(undefined, OK, async app => {
    const { page, problems, text, wait, stored } = app;
    await opened(app, 'made');
    /* Somewhere else in the example the bar says so, and back at the stage it is the stage again. */
    await page.click('#tab-team');
    await wait('.fb-where', /The team\s*In the example/);
    await page.click('#tab-today');
    await here(app, 'made');
    await page.locator('#panel button', { hasText: /^Use it$/ }).click();
    await page.locator('#panel button', { hasText: /^Use it$/ }).waitFor({ state: 'detached' });
    /* The start page of the example has the example's business, and an idea typed there makes a plan. */
    await page.click('#back');
    await wait('.fb-where', /The start page\s*In the example/);
    assert.match(flat(await text('#list')), /Weekly meal planner/);
    await page.fill('#idea', 'Bread at the door');
    await page.click('#start');
    await wait('.fb-where', /Making the plan\s*In the example/);
    await page.locator('#b-answer-any').waitFor();
    /* On from there it is the next stage again. */
    await page.click('#b-fb-on');
    await here(app, 'source');
    assert.equal(stored.size, 0);
    assert.equal(await page.evaluate(() => window.__asked), 0);
    assert.deepEqual(problems, []);
  }));

  it('the team at work waits while you write, and the walk follows when it is done', () => using(undefined, OK, async app => {
    const { page, problems, text } = app;
    await opened(app, 'working');
    const step = () => page.evaluate(() => document.querySelector('#panel .stages .now')?.innerText || '');
    assert.equal(await step(), 'Propose');
    await page.click('#b-fb-give');
    await page.fill('#fb-text', 'What is a proposal?');
    await page.waitForTimeout(2500);
    assert.equal(await step(), 'Propose', 'the meeting waits');
    assert.equal(await page.inputValue('#fb-text'), 'What is a proposal?', 'what is typed stays while the page changes');
    await page.click('#b-fb-save');
    await here(app, 'taken', 25000);
    assert.equal(await hash(page), '#stage-taken');
    assert.match(flat(await text('#panel')), /See Boxful taken apart/);
    assert.deepEqual(problems, []);
  }));
});

describe('a note', { concurrency: 3, skip: noBrowser }, () => {
  it('says what it is about: the stage, the part you point at and what was on the screen', () => using(undefined, OK, async app => {
    const { page, problems, text, stored, wait } = app;
    await opened(app, 'made');
    await page.click('#b-fb-give');
    assert.equal(await focus(page), 'fb-title');
    assert.match(flat(await text('#fb-note')), /^You decide Do you see what can go wrong here, and do you know enough to decide\? Good Unclear Change Broken What do you think of it\? Point at a part of the screen Save this note Save and go on What is on the screen now goes along/);
    assert.equal(await page.locator('#fb-bar').isHidden(), true);
    /* It says what is missing, and where. */
    const refused = async says => { await page.click('#b-fb-save'); assert.equal(await text('#fb-note [role=alert]'), says); assert.equal(await focus(page), 'fb-text'); };
    await refused('Tap what you think of it, or write it down.');
    await page.click('#b-fb-kind-unclear');
    assert.equal(await page.locator('#fb-note [role=alert]').count(), 0);
    assert.equal(await text('#fb-note label'), 'What don’t you understand?');
    await refused('Say in a few words what it is about, or point at it.');
    await page.click('#b-fb-kind-change');
    assert.deepEqual(await page.locator('.fb-kinds button').evaluateAll(xs => xs.map(x => x.getAttribute('aria-pressed'))), ['false', 'false', 'true', 'false']);

    /* Pointing: the page stays as it is, also when the part is a button. */
    await page.click('#b-fb-point');
    assert.match(flat(await text('#fb-ask')), /^Tap the part you mean\. You can scroll to it\. Never mind$/);
    await page.click('#b-fb-point-stop');
    await page.click('#b-fb-point');
    const yes = page.locator('#panel button', { hasText: /^Use it$/ });
    await yes.scrollIntoViewIfNeeded();
    const box = await yes.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await wait('.fb-part', /Use it/);
    assert.equal(await yes.count(), 1, 'it wasn’t pressed');
    const line = await page.locator('#fb-mark').boundingBox();
    assert.ok(Math.abs(line.x + 5 - box.x) < 2 && Math.abs(line.width - 10 - box.width) < 2, 'the line is around the button');
    await page.fill('#fb-text', '  I want to say no here too.  ');
    await page.click('#b-fb-save');
    await wait('#toast', 'Saved. When you are ready, tap the name of the stage and send it to Claude.');
    const [said, bar] = [await page.locator('#toast').boundingBox(), await page.locator('#fb-bar').boundingBox()];
    assert.ok(said.y + said.height <= bar.y, 'what the app says is above the bar');
    assert.equal(await focus(page), 'b-fb-give');

    await page.waitForFunction(() => localStorage.getItem('agent-harness-notes') === '{}');
    const [note, ...more] = notesIn(stored);
    assert.equal(more.length, 0);
    assert.deepEqual([note.kind, note.text, note.stage, note.stageName], ['change', 'I want to say no here too.', 'made', 'You decide']);
    assert.equal(note.part.says, 'Use it');
    assert.match(note.part.inside, /Decide on the offer/);
    assert.equal(await page.evaluate(p => document.querySelector(p)?.innerText.trim(), note.part.path), 'Use it', 'the path leads to it');
    assert.deepEqual(note.where, { example: true, business: 'Weekly meal planner', tab: 'today', window: '' });
    assert.deepEqual(note.screen, { width: 390, height: 844, dark: false, touch: false });
    assert.match(note.seen, /Decide on the offer[\s\S]*No nuts, and somebody checked/);
    assert.match(note.code, /todayView/);
    assert.match(note.version, /^[0-9a-f]{7,}\+?$/);

    assert.equal(flat(await text('#b-fb-give')), 'Feedback 1 note here');
    await page.click('#b-fb-give');
    assert.match(flat(await text('#fb-note')), /What you said here before Change this Claude doesn’t have this yet I want to say no here too\. About “Use it” Change it Throw away$/);
    assert.deepEqual(problems, []);
  }));

  it('can be about anything on the screen: the tabs, the buttons under a document, something further down', () => using(undefined, OK, async app => {
    const { page, problems, stored } = app;
    const point = async (stage, sel, says, which = 'first') => {
      await page.goto(`${app.url}#stage-${stage}`);
      await here(app, stage);
      await page.click('#b-fb-give');
      await page.click('#b-fb-kind-change');
      await page.click('#b-fb-point');
      const el = page.locator(sel)[which]();
      await el.scrollIntoViewIfNeeded();
      const box = await el.boundingBox();
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.locator('.fb-part').waitFor();
      const line = await page.locator('#fb-mark').boundingBox();
      assert.ok(Math.abs(line.y + 5 - (await el.boundingBox()).y) < 3, `the line is around “${says}”`);
      assert.match(flat(await page.locator('.fb-part').innerText()), new RegExp(`^About: ${says}`));
      await page.click('#b-fb-save');
    };
    await opened(app);
    await point('made', '#tab-numbers', 'Numbers');
    assert.equal(await page.locator('#tab-today[aria-selected=true]').count(), 1, 'the tab wasn’t pressed');
    await point('doc', '#docs .ed-foot button', 'Save as Word');
    await point('doc', '#docs .reader :is(h2,h3)', '', 'last');
    await point('start', '#to-map', '');
    assert.deepEqual(notesIn(stored).map(n => [n.stage, n.part.says.length > 2, !!n.part.path]), [['made', true, true], ['doc', true, true], ['doc', true, true], ['start', true, true]]);
    assert.deepEqual(problems, []);
  }));

  it('keeps what you were writing: closed, somewhere else, or after the page was loaded again', () => using(undefined, OK, async app => {
    const { page, problems, stored, wait } = app;
    await opened(app, 'docs');
    await page.click('#b-fb-give');
    await page.click('#b-fb-kind-broken');
    await page.fill('#fb-text', 'I can’t find the newest one.');
    /* Escape puts away the note, and not the window under it. */
    await page.keyboard.press('Escape');
    await page.locator('#fb-note').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#docs[open]').count(), 1);
    await page.click('#b-fb-on'); await here(app, 'doc');
    await page.click('#b-fb-give');
    assert.equal(await page.inputValue('#fb-text'), '', 'every stage has its own');
    await page.click('#b-fb-close');
    await page.click('#b-fb-back'); await here(app, 'docs');
    await page.click('#b-fb-give');
    assert.equal(await page.inputValue('#fb-text'), 'I can’t find the newest one.');
    await page.reload(); await here(app, 'docs');
    await page.click('#b-fb-give');
    assert.equal(await page.inputValue('#fb-text'), 'I can’t find the newest one.');
    assert.equal(await page.getAttribute('#b-fb-kind-broken', 'aria-pressed'), 'true');
    await page.focus('#fb-text');
    await page.keyboard.press('Control+Enter');
    await wait('#toast', /^Saved/);
    await page.click('#b-fb-give');
    assert.equal(await page.inputValue('#fb-text'), '', 'a saved one is gone from there');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.locator('#docs').waitFor({ state: 'hidden' });
    assert.deepEqual(notesIn(stored).map(n => [n.kind, n.stage, n.where.window]), [['broken', 'docs', 'docs']]);
    assert.deepEqual(problems, []);
  }));

  it('goes on to the next stage with one tap, and can be changed or thrown away', () => using(undefined, OK, async app => {
    const { page, problems, text, stored, wait } = app;
    await opened(app, 'map');
    await page.click('#b-fb-give');
    await page.click('#b-fb-kind-good');
    await page.click('#b-fb-next');
    await here(app, 'ideas');
    await page.click('#b-fb-give');
    await page.fill('#fb-text', 'Three is not enough.');
    await page.click('#b-fb-next');
    await here(app, 'subject');
    await page.click('#b-fb-all');
    assert.match(flat(await text('.fb-mine')), /^Ideas from the map Note Claude doesn’t have this yet Three is not enough\. Change it Throw away The leverage map Good Claude doesn’t have this yet Change it Throw away$/);
    await page.locator('.fb-mine [data-act="fb-change"]').first().click();
    assert.equal(await page.inputValue('#fb-text'), 'Three is not enough.');
    assert.equal(await page.locator('#b-fb-point').count(), 0, 'what it was about isn’t on the screen now');
    await page.click('#b-fb-kind-change');
    await page.fill('#fb-text', 'I want five.');
    await page.click('#b-fb-save');
    await wait('.fb-mine', /Change this/);
    assert.deepEqual(notesIn(stored).map(n => [n.stage, n.kind, n.text]), [['map', 'good', ''], ['ideas', 'change', 'I want five.']]);
    await page.locator('.fb-mine [data-act="fb-ask"]').last().click();
    assert.match(flat(await text('.fb-mine')), /Throw this note away\?/);
    await page.locator('.fb-mine [data-act="fb-drop"]').click();
    await page.waitForFunction(() => document.querySelectorAll('.fb-mine .fb-list > li').length === 1);
    assert.deepEqual(notesIn(stored).map(n => n.stage), ['ideas']);
    /* From a note to the screen it is about. */
    await page.locator('.fb-mine .fb-at button').click();
    await here(app, 'ideas');
    assert.equal(await page.locator('#fb-notes[open]').count(), 0);
    assert.deepEqual(problems, []);
  }));

  it('can be about the whole app', () => using(undefined, OK, async app => {
    const { page, text, stored } = app;
    await opened(app);
    await page.click('#b-fb-all-home');
    assert.match(flat(await text('#fb-notes')), /^Your feedback Done No notes yet Open a stage below, and tap Feedback there\./);
    await page.click('#b-fb-whole');
    assert.match(flat(await text('#fb-note')), /^The whole app .*What do you miss\? What is too much\?/);
    assert.equal(await page.locator('#b-fb-point').count(), 0);
    await page.fill('#fb-text', 'In Dutch, please.');
    await page.click('#b-fb-save');
    await page.locator('.fb-mine', { hasText: 'In Dutch, please.' }).waitFor();
    assert.deepEqual(notesIn(stored).map(n => [n.stage, n.kind]), [['app', '']]);
    await page.click('#b-fb-done');
    assert.match(flat(await text('#fb-home')), /1 note/);
  }));
});

describe('a business of your own in the version for feedback', { concurrency: 3, skip: noBrowser }, () => {
  it('has the button on every screen, and a note says which screen it was', () => using(undefined, OK, async app => {
    const { page, problems, stored, wait } = app;
    await agreedBusiness(page, app.url);
    await speed(page, 5000); /* the team stays at work */
    assert.equal(await page.locator('#fb-strip').isHidden(), true);
    assert.equal(await page.locator('.fb-where').count(), 0);
    await say(app, 'unclear', 'What does the team do now?');
    await page.click('#tab-team');
    await say(app, 'good');
    await page.click('#tab-plan');
    await page.locator('[data-act="docs"]').first().click();
    await page.locator('#docs[open]').waitFor();
    await say(app, 'change', 'Fewer of them.');
    await page.click('#docs .ed-top button.primary');
    await page.click('#back');
    await wait('#start-form');
    await say(app, 'good');
    const all = notesIn(stored);
    assert.deepEqual(all.map(n => [n.stage, n.where.window, n.where.tab, n.where.example]), [['working', '', 'today', false], ['team', '', 'team', false], ['docs', 'docs', 'plan', false], ['start', '', '', false]]);
    assert.equal(all[0].where.business, 'Weekly meal planner');
    assert.deepEqual(problems, []);
  }));

  it('is out of reach for the example, and is back as it was afterwards', () => using(undefined, OK, async app => {
    const { page, problems, text, stored, wait } = app;
    const { h, ask } = await working({}, clock());
    await started(h, ask);
    /* What is in the business. When it was saved changes each time somebody leaves it. */
    const address = await savedBusiness(stored, app.url, h), saved = () => [...stored].filter(([k]) => !k.includes('/lists/')).map(([k, d]) => [k, JSON.parse(d).parts || d]);
    await page.clock.install({ time: new Date(h.now()) });
    await page.goto(address);
    await wait('#tabs');
    await page.click('#tab-numbers');
    const field = page.locator('#panel input:not([type=date])').first(), id = await field.getAttribute('id');
    await field.fill('17');
    const screen = flat(await text('#panel')), flag = await page.evaluate(() => localStorage.getItem('agent-harness-has-business')), before = saved();
    await page.goto(`${app.url}#stage-growth`);
    await here(app, 'growth');
    await page.click('#b-fb-on'); await here(app, 'won');
    /* Meanwhile something changes in the database, from another device: that waits. */
    await page.evaluate(() => window.__changed());
    await page.click('#back');
    await wait('.fb-where', /The start page/);
    assert.equal(await page.locator('#list [data-act="open"]').count(), 1, 'the example has its own list');
    await page.click('#b-fb-stop');
    await wait('#tabs');
    await page.locator('#fb-strip').waitFor({ state: 'hidden' });
    assert.match(await hash(page), /^#b-ready$/);
    assert.equal(flat(await text('#panel')), screen);
    assert.equal(await page.inputValue(`[id="${id}"]`), '17', 'what was typed is there again');
    await page.click('#back');
    await wait('#list', /Weekly meal planner/);
    assert.equal(await page.locator('#list [data-act="open"]').count(), 1);
    assert.deepEqual([await page.evaluate(() => localStorage.getItem('agent-harness-has-business')), saved()], [flag, before]);
    assert.equal(await page.evaluate(() => window.__asked), 0);
    assert.deepEqual(problems, []);
  }));

  it('comes back too when a new version of the page came in the middle of the example', () => using(undefined, OK, async app => {
    const { page, problems, stored, wait, db } = app;
    const { h } = await working({}, clock());
    const address = await savedBusiness(stored, app.url, h);
    await page.clock.install({ time: new Date(h.now()) });
    await page.goto(address);
    await wait('#tabs');
    await page.click('#tab-plan');
    await page.evaluate(() => { location.hash = '#stage-numbers'; });
    await here(app, 'numbers');
    await page.click('#b-fb-give');
    await page.fill('#fb-text', 'Half a note');
    db.hot = await page.evaluate(() => JSON.stringify(window.__snapshot()));
    await page.reload();
    await here(app, 'numbers');
    await page.click('#b-fb-give');
    assert.equal(await page.inputValue('#fb-text'), 'Half a note');
    await page.click('#b-fb-close');
    await page.click('#b-fb-stop');
    await wait('#tab-plan[aria-selected=true]');
    assert.match(await hash(page), /^#b-ready$/);
    assert.equal(await page.locator('#fb-strip').isHidden(), true);
    assert.deepEqual(problems, []);
  }));

  it('an idea you were typing is still there after the example', () => using(undefined, OK, async app => {
    const { page, wait } = app;
    await opened(app);
    await page.fill('#idea', 'A bakery that knows what I want');
    await page.click('#b-fb-walk'); await here(app, 'start');
    assert.equal(await page.inputValue('#idea'), '');
    await page.fill('#idea', 'Something else');
    await page.click('#b-fb-on'); await here(app, 'map');
    await page.reload(); await here(app, 'map');
    await page.click('#b-fb-back'); await here(app, 'start');
    await page.click('#b-fb-stop');
    await wait('#fb-home', /Go on at|See every stage/);
    assert.equal(await page.inputValue('#idea'), 'A bakery that knows what I want');
    assert.equal((await kept(page, 'agent-harness-here')).idea, 'A bakery that knows what I want');
  }));
});

describe('the notes and Claude', { concurrency: 3, skip: noBrowser }, () => {
  const answered = async ({ page, stored }, id, d) => { stored.set(`${LIST}/answers/${id}`, JSON.stringify(d)); await page.evaluate(() => window.__changed()); };
  const later = () => new Date(Date.now() + 1000).toISOString();

  it('are sent together, and each answer comes back with its note', () => using(undefined, OK, async app => {
    const { page, problems, text, stored, wait } = app;
    await opened(app, 'made');
    await say(app, 'change', 'The price first.');
    await page.click('#b-fb-on'); await here(app, 'source');
    await say(app, 'unclear', 'Which file?');
    await say(app, 'good');
    await page.click('#b-fb-all');
    assert.match(flat(await text('#fb-send')), /^3 notes for Claude Claude gets them in the chat where this app is made, changes the app, and answers you here\. Send them to Claude Copy them Say something about the whole app$/);
    await page.click('#b-fb-send');
    await wait('#fb-send', /Claude has all your notes/);
    assert.deepEqual(await page.evaluate(() => window.__sent.map(t => t.split('\n\n'))), [['Feedback on the agent harness app: 3 notes.', '1. You decide, in the example: should change\n   The price first.', '2. How numbers come in, in the example: not clear\n   Which file?', '3. How numbers come in, in the example: good', 'How to read and answer them: app/feedback/README.md in agent-harness.']]);
    assert.match(flat(await text('#fb-send')), /Sent\. Claude answers here, with each note\./);
    assert.equal(await page.locator('#b-fb-send').count(), 0, 'there is nothing more to send');
    await page.waitForFunction(() => localStorage.getItem('agent-harness-notes') === '{}');
    const [price, file, good] = notesIn(stored);
    assert.ok([price, file, good].every(n => n.sent && n.thread === 't-1'));

    await answered(app, price.id, { got: later(), said: [{ at: later(), state: 'changed', text: 'The price is <b>under</b> the title now.' }] });
    await answered(app, file.id, { got: later(), said: [{ at: later(), state: 'question', text: 'Would “a table from your shop” be clearer?' }] });
    await answered(app, good.id, { got: later() });
    await wait('#fb-send', /Claude answered 2 notes/);
    assert.match(flat(await text('.fb-mine')), /How numbers come in Unclear Which file\? Claude A question for you Would “a table from your shop” be clearer\? Answer It’s fine like this Throw away You decide Change this The price first\. Claude Changed The price is <b>under<\/b> the title now\. That’s right now Not right yet Throw away How numbers come in Good Claude has read this/);
    await page.click(`#b-fb-right-${price.id}`);
    await wait('#toast', 'Good. This one is settled.');
    await page.click(`#b-fb-answer-${file.id}`);
    assert.match(flat(await text('#fb-note')), /^How numbers come in .*Which file\? Claude A question for you .* What do you want to say about it\? Save it$/);
    await page.click('#b-fb-save');
    assert.equal(await text('#fb-note [role=alert]'), 'Write what you want to say first.');
    await page.fill('#fb-text', 'Yes, much clearer.');
    await page.click('#b-fb-save');
    await wait('#fb-send', /1 note for Claude/);
    await page.click('#b-fb-send');
    await wait('#fb-send', /Claude has all your notes/);
    assert.match(await page.evaluate(() => window.__sent[1]), /1\. How numbers come in, in the example: not clear\n   Which file\?\n   Later: Yes, much clearer\./);
    assert.match(flat(await text('.fb-mine')), /Settled The price first\..*It isn’t right after all/);
    /* An answer shows on the button of a business of your own as well. */
    await answered(app, good.id, { got: later(), said: [{ at: later(), state: 'kept', text: 'Glad to hear it.' }] });
    await page.click('#b-fb-stop-all');
    await wait('#b-fb-all', /1 answer/);
    assert.deepEqual(problems, []);
  }));

  it('stay with you when sending doesn’t work, and the page says what to do', () => using(undefined, OK, async app => {
    const { page, problems, text, stored, wait } = app;
    await opened(app, 'made');
    await say(app, 'broken', 'Nothing happens when I tap yes.');
    await page.click('#b-fb-all');
    for (const [code, says] of [
      ['consent_required', /^Nothing was sent, because this page may not comment for you\. Tap Send again and allow it, or copy your notes\.$/],
      ['claude_unavailable', /^Claude can’t be reached from here now, so nothing was sent\. Go to your chat with Claude, and say: read my feedback\.$/],
      ['rate_limited', /^That was too quick\./], ['thread_limit', /can’t hold more comments, so nothing was sent/], ['invalid', /couldn’t be sent from here/],
      ['upstream_error', /^It isn’t sure that they arrived\. Look under Comments first/], ['something_new', /^It isn’t sure that they arrived/],
    ]) {
      await page.evaluate(c => { window.__refuse = c; }, code);
      await page.click('#b-fb-send');
      await wait('#fb-send [role=status].bad', says);
      assert.equal(notesIn(stored)[0].sent, undefined, code);
      assert.equal(await page.locator('#b-fb-send').isDisabled(), false, 'it can be tried again');
    }
    /* Where it can never be done, the button goes and the other way is there. */
    await page.evaluate(() => { window.__refuse = 'forbidden'; });
    await page.click('#b-fb-send');
    await wait('#fb-send', /Notes can’t be sent from here\. Go to your chat with Claude, and say: read my feedback\./);
    assert.equal(await page.locator('#b-fb-send').count(), 0);
    await page.click('#b-fb-copy');
    await wait('#toast', 'Copied. Paste it in your chat with Claude.');
    assert.match(await page.evaluate(() => window.__copied), /1\. You decide, in the example: doesn’t work\n   Nothing happens when I tap yes\./);
    await plainWords(page, 'the notes');
    assert.deepEqual(await page.evaluate(() => window.__sent), []);
    assert.match(flat(await text('.fb-mine')), /Nothing happens when I tap yes\./);
    assert.deepEqual(problems, []);
  }));

  it('without a way to send them they are in the database, and the page says how Claude gets them', () => using(undefined, { ...OK, without: ['comments'] }, async app => {
    const { page, text, wait, stored } = app;
    await opened(app, 'made');
    await say(app, 'good');
    await page.click('#b-fb-all');
    await wait('#fb-send', /It is saved/);
    assert.match(flat(await text('#fb-send')), /^1 note for Claude It is saved\. Go to the chat where Claude makes this app, and say: read my feedback\. The answer comes here\. Copy it Say something/);
    assert.equal(notesIn(stored).length, 1);
    await page.click('#b-fb-done');
    await say(app, 'good');
    await page.click('#b-fb-all');
    await wait('#fb-send', /They are saved\. Go to the chat where Claude makes this app, and say: read my feedback\. The answers come here\./);
  }));

  it('it only says that they are saved once they are', () => using(undefined, { ...OK, without: ['comments'] }, async app => {
    const { page, text, wait, stored, db } = app;
    await opened(app, 'made');
    db.slow = 1500;
    await say(app, 'good');
    await page.click('#b-fb-all');
    assert.match(flat(await text('#fb-send')), /^1 note for Claude One moment, it is being saved\. Copy it/);
    await wait('#fb-send', /It is saved\./);
    assert.equal(notesIn(stored).length, 1);
  }));

  it('are asked for again each time the overview opens: whether they can go may change', () => using(undefined, OK, async app => {
    const { page, wait } = app;
    await page.addInitScript(() => { window.__can = 'no_session'; });
    await opened(app, 'made');
    await say(app, 'good');
    await page.click('#b-fb-all');
    await wait('#fb-send', /say: read my feedback/);
    assert.equal(await page.locator('#b-fb-send').count(), 0);
    await page.click('#b-fb-done');
    await page.evaluate(() => { window.__can = 'available'; });
    await page.click('#b-fb-all');
    await page.locator('#b-fb-send').waitFor();
    /* Somebody the app was only shown to: Claude can't read their notes. */
    await page.click('#b-fb-done');
    await page.evaluate(() => { window.__can = 'writers_only'; });
    await page.click('#b-fb-all');
    await wait('#fb-send', /Copy it, and give it to whoever shared this app with you\./);
    assert.equal(await page.locator('#b-fb-send').count(), 0);
  }));

  it('without a database they stay on this device, also after the page is loaded again', () => using(undefined, { ...OK, without: ['db'] }, async app => {
    const { page, problems, text, wait } = app;
    await opened(app, 'made');
    await say(app, 'change', 'The price first.');
    await wait('#toast', 'Saved on this device.');
    await page.reload(); await here(app, 'made');
    await page.click('#b-fb-all');
    assert.match(flat(await text('#fb-send')), /Your notes can’t be saved in this view, so they stay on this device\. Claude gets it in the chat where this app is made, changes the app, and answers under Comments\. Send it to Claude/);
    assert.match(flat(await text('.fb-mine')), /The price first\./);
    await page.click('#b-fb-send');
    await wait('#fb-send', /Sent\. Claude answers under Comments\./);
    assert.match(flat(await text('#fb-send')), /Your notes can’t be saved in this view, so they stay on this device\. Sent\. Claude answers under Comments\. Copy it/);
    await page.click('#b-fb-done');
    await page.evaluate(() => { window.__can = 'no_session'; });
    await say(app, 'change', 'And bigger.');
    await page.click('#b-fb-all');
    await wait('#fb-send', /Copy it, and paste it in your chat with Claude\./);
    assert.deepEqual(problems, []);
  }));

  it('a database that is gone for a moment loses nothing', () => using(undefined, OK, async app => {
    const { page, text, stored, wait, db } = app;
    await opened(app, 'made');
    db.down = true;
    await say(app, 'change', 'The price first.');
    await page.click('#b-fb-all');
    await wait('#fb-send', /Saving didn’t work just now\. Your notes are still on this device\./);
    await page.evaluate(() => { window.__can = 'no_session'; });
    await page.click('#b-fb-done');
    await page.click('#b-fb-all');
    await page.locator('#b-fb-send').waitFor({ state: 'detached' });
    assert.doesNotMatch(flat(await text('#fb-send')), /(is|are) saved/);
    db.down = false;
    await page.click('#b-fb-push');
    await page.waitForFunction(() => !/Saving didn’t work/.test(document.getElementById('fb-send').innerText));
    assert.equal(notesIn(stored).length, 1);
    assert.match(flat(await text('.fb-mine')), /The price first\./);
  }));
});

describe('the version for feedback on every screen', { concurrency: 3, skip: noBrowser }, () => {
  it('fits and can be read on the start page, in the walk and while pointing', () => using(undefined, OK, async app => {
    const { page, shoot, wait } = app;
    await opened(app);
    await shoot('fb-home');
    /* The button stands in the corner, so that there is little under it. */
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      const { x, width: wide } = await page.locator('#fb-bar').boundingBox();
      assert.ok(width - x - wide > 8 && width - x - wide < 20, `${width - x - wide} pixels beside it at ${width}px`);
    }
    await opened(app, 'made');
    await say(app, 'change', 'The price first.');
    await wait('#toast', /^Saved/);
    await shoot('fb-bar');
    await page.click('#b-fb-give');
    await page.click('#b-fb-kind-broken');
    await page.click('#b-fb-point');
    await shoot('fb-point');
    const h2 = await page.locator('#panel h2').first().boundingBox();
    await page.mouse.click(h2.x + 10, h2.y + 10);
    await wait('.fb-part');
    await shoot('fb-note');
  }));

  it('fits and can be read over a window, a document and in the overview', () => using(undefined, OK, async app => {
    const { page, shoot, wait, stored } = app;
    await opened(app, 'doc');
    await shoot('fb-doc');
    await say(app, 'unclear', 'Who is this for?');
    await say(app, 'good', 'The summary says it all.');
    await say(app, 'broken', 'Save as Word does nothing.');
    await say(app, '', 'Just a thought.');
    await page.click('#b-fb-all');
    await page.waitForFunction(() => localStorage.getItem('agent-harness-notes') === '{}');
    const at = new Date(Date.now() + 1000).toISOString(), [a, b, c] = notesIn(stored);
    for (const [n, state] of [[a, 'question'], [b, 'kept'], [c, 'changed']]) stored.set(`${LIST}/answers/${n.id}`, JSON.stringify({ got: at, said: [{ at, state, text: 'This is what Claude said about it, in a sentence or two.' }] }));
    await page.evaluate(() => window.__changed());
    await wait('#fb-send', /Claude answered 3 notes/);
    await page.click(`#b-fb-ask-${c.id}`);
    await plainWords(page, 'the overview');
    await shoot('fb-all');
    await page.click(`#b-fb-answer-${a.id}`);
    await shoot('fb-answer');
  }));

  it('works on a phone with a large screen keyboard: little room, and the bar away while you type', () => using(undefined, { ...OK, width: 360, height: 380 }, async app => {
    const { page } = app;
    await opened(app, 'made');
    await page.click('#b-fb-give');
    const save = page.locator('#b-fb-save');
    await save.scrollIntoViewIfNeeded();
    const [box, panel] = [await save.boundingBox(), await page.locator('#fb-note').boundingBox()];
    assert.ok(box.y + box.height <= 380 && panel.y >= 0, 'everything can be reached');
    await page.fill('#fb-text', 'Works.');
    await save.click();
    await page.locator('#fb-note').waitFor({ state: 'hidden' });
  }));
});
