/* What people need, on the app page in a real browser: next to what bothers them stands what the business gives them
   for it, the owner fills in what they said, and what the team made on a guess that turned out otherwise is made
   again. The set-up is the same as for the other tests of the page (browser.js), and so is what "shoot" checks. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, savedBusiness, noBrowser } from './browser.js';
import { clock, working } from './business.js';
import { NURSES, SQUARE, group } from './groups.js';
import { run } from '../app/agents.js';
import { OWNER } from '../src/harness.js';
import { BEACH } from '../src/beachhead.js';
import { NEED, TALK } from '../src/needs.js';

const flat = t => t.replace(/\s+/g, ' ').trim();
const at = id => `[id="${id}"]`;
const focus = page => page.evaluate(() => document.activeElement.id);
const did = (asked, yes, paid = 0) => ({ asked, yes, paid });
const GATE = { 0: did(10, 6), 1: did(10, 2), 2: did(10, 1) };
const NEEDS = group(SQUARE).need, [GOES, LIST, CHILD] = NEEDS.pains, [HOUR, QUIET] = NEEDS.gains;
const TWICE = 'They walk to the shop twice, with two children', SAID = 'It’s the second trip that I hate';
const FIRST = 'What did you do the last time this came up?';

/** A business that asks people in three groups. */
async function asking(now = clock()) {
  const { h, ask } = await working({}, now);
  h.workflow.use(OWNER, 'beachhead-first');
  await run(h, ask);
  h.made.use(OWNER, 'made-1');
  return { h, ask, now };
}
/** The parents are the beachhead, and the owner said yes to everything that was made for them so far. */
async function landed(change = () => {}) {
  const b = await asking();
  b.h.made.asked(OWNER, 'made-1', GATE);
  change(b.h);
  let r = await run(b.h, b.ask);
  while (r.waiting.why === 'made' && r.waiting.step !== BEACH) { b.h.made.use(OWNER, r.waiting.made); r = await run(b.h, b.ask); }
  return b;
}
async function opened({ page, url, stored, wait }, h) {
  await page.clock.install({ time: new Date(h.now()) });
  await page.goto(await savedBusiness(stored, url, h));
  await wait('#tabs');
  await speed(page, 2);
}
/** One side of the need on the page, and the fields, answers and buttons of its form. n: the group, counted from 0. */
const side = (page, name, n = 0) => {
  const f = `need-made-1-${n}-${name}`, id = `made-1:${n}:${name}`;
  return {
    open: () => page.click(at(`b-ask-need:${id}`)), save: () => page.click(at(`b-found-need-${id}`)), buttons: page.locator(at(`b-ask-need:${id}`)),
    tap: how => page.locator(`label:has([id="${f}-how-${how}"])`).click(), fill: (k, v) => page.fill(at(`${f}-${k}`), v), value: k => page.inputValue(at(`${f}-${k}`)), field: k => `${f}-${k}`,
  };
};
const pills = page => page.locator('.needs .fit:visible .pill').allInnerTexts();

describe('what people need, on the app page', { concurrency: 3, skip: noBrowser }, () => {
  it('has the owner fill in what they said, and the team makes again what rested on a wrong guess', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await landed();
    await opened(app, h);
    const card = async () => flat(await text('.needs'));
    assert.match(await card(), new RegExp(`^What they need So far this is what the team thinks\\. Ask a few of them how it went the last time, and fill in what they say\\. What they want to get done ${NEEDS.job} Still a guess ?Ask this first “${FIRST.replace('?', '\\?')}” When does it come up, how often, and who else has a say in it\\? I found out What bothers them most ${GOES.what} Still a guess ?I found out What takes it away ${GOES.answer} What they hope for most ${HOUR.what} Still a guess ?I found out What brings it ${HOUR.answer} What else they need 3 How to ask them What they need is theirs: you can only find it out\\. What you give is yours to choose\\. It works where the two meet\\.$`));
    await page.click('#talk-made-1 > summary');
    for (const x of [...Object.values(NEED).map(n => n.ask), ...TALK]) assert.ok((await card()).includes(x), x);
    await plainWords(page, 'what they need');
    await shoot('needs');

    /* What isn't filled in yet is asked for where it is, and nothing that was typed or tapped gets lost. */
    const job = side(page, 'job');
    await job.open();
    assert.equal(await focus(page), job.field('how-heard'), 'the first answer is next');
    for (const [does, field, said] of [
      [() => {}, 'how-heard', 'Choose what you found out.'], [() => job.tap('heard'), 'said', 'Write down what they said.'], [() => job.tap('seen'), 'said', 'Write down what you saw.'], [() => job.tap('other'), 'what', 'Say what it is instead, the way they say it.'],
    ]) {
      await does();
      await job.save();
      await wait('#toast', said);
      assert.equal(await focus(page), job.field(field), said);
    }
    await job.fill('said', 'At six, or nobody eats');
    await page.click('#talk-made-1 > summary');
    assert.equal(await job.value('said'), 'At six, or nobody eats');
    await job.tap('heard');
    await job.save();
    await wait('#toast', 'Saved. The team knows it now.');
    await wait('.needs', 'You know a part of it from them. The rest is still a guess.');
    assert.match(await card(), new RegExp(`${NEEDS.job} “At six, or nobody eats” They said so ?I know more now What bothers them most ${GOES.what} Still a guess ?Ask this first “What was the worst part of it\\?”`));
    assert.match(flat(await text('#story')), new RegExp(`You found out what “${SQUARE}” want to get done “${NEEDS.job}”\\. They said: “At six, or nobody eats”\\.`));

    /* It is something else: the guess goes, nobody has an answer to it yet, and the offer that rests on it is made again. */
    const pain = side(page, 'pain-1');
    await pain.open();
    await pain.tap('other');
    await pain.fill('what', TWICE);
    await pain.fill('said', SAID);
    await shoot('needs-found');
    await pain.save();
    await wait('#toast', 'Saved. The team makes again what it made on that guess.');
    assert.match(await card(), new RegExp(`What bothers them most ${TWICE} “${SAID}” The team thought: four days out of five they stand at the gate and don’t know yet what to cook\\. They said so ?I know more now What takes it away Nothing yet`));
    assert.match(flat(await text('#story')), new RegExp(`“${SQUARE}” need something else than the team thought “${TWICE}”\\. And not “${GOES.what}”\\. They said: “${SAID}”\\.`));
    await wait('#panel .card.you h2', 'Read the offer');
    await plainWords(page, 'they need something else');
    await shoot('needs-other');
    await wait('#saved', 'Saved');
    await page.reload();
    await wait('.needs', TWICE);
    assert.deepEqual((await pills(page)).slice(0, 3), ['They said so', 'They said so', 'Still a guess']);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('takes what nobody wrote down, puts first what matters most to them, and last what isn’t so', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await landed();
    await opened(app, h);
    const else1 = '#else-made-1-0', rest = async () => flat(await text(else1));
    await page.click(`${else1} > summary`);
    assert.match(await rest(), new RegExp(`^What else they need 3 What bothers them too ${LIST.what} What takes it away: one shopping list for the whole week\\. Still a guess ?I found out ${CHILD.what} The business leaves this one alone for now\\. Still a guess ?I found out What they hope for too ${QUIET.what} What brings it: the plan hangs on the fridge\\. Still a guess ?I found out Something else bothers them They hope for something else$`));

    /* They don't hope for it: it goes to the end, and is kept as what isn't so. */
    const quiet = side(page, 'gain-2');
    await quiet.open();
    await quiet.tap('wrong');
    await quiet.fill('said', 'I like it when they ask');
    await quiet.save();
    await wait('#toast', 'Saved. The team knows it now.');
    assert.match(await rest(), new RegExp(`What isn’t so ${QUIET.what} They don’t hope for this\\. “I like it when they ask” I know more now`));

    /* Something new. Without what it is, or how the owner knows it, nothing is saved. */
    const fresh = side(page, 'gain');
    await fresh.open();
    await fresh.save();
    await wait('#toast', 'Say what it is, the way they say it.');
    assert.equal(await focus(page), fresh.field('what'));
    await fresh.fill('what', 'That everybody eats what is on the table');
    await fresh.save();
    await wait('#toast', 'Choose how you know it.');
    await fresh.tap('heard');
    await page.locator(`label:has([id="${fresh.field('first')}"])`).click();
    await shoot('needs-new');
    await fresh.save();
    await wait('#toast', 'Saved. The team makes again what it made on that guess.');
    assert.match(flat(await text('.needs')), /What they hope for most That everybody eats what is on the table They said so ?I know more now What brings it Nothing yet/);
    assert.match(flat(await text('#story')), new RegExp(`You found out what “${SQUARE}” hope for most “That everybody eats what is on the table”\\.`));
    /* What is refused is said in the owner's words, and the form stays open with what was typed. */
    const pain = side(page, 'pain');
    if (!(await page.locator(else1).evaluate(x => x.open))) await page.click(`${else1} > summary`);
    await pain.open();
    await pain.fill('what', `${GOES.what}.`);
    await pain.tap('seen');
    await pain.save();
    await wait('#toast', `“${GOES.what}” is there already.`);
    assert.equal(await pain.value('what'), `${GOES.what}.`);
    await page.click(at('b-never-mind'));
    await plainWords(page, 'what else they need');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('asks about it before anything else while the owner asks people, group by group', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await asking();
    await opened(app, h);
    await wait('#panel .card.you h2', 'Ask a few people');
    assert.equal(await page.locator('.needs').count(), 0, 'nobody comes first yet');
    await page.click('#needs-made-1-1 > summary');
    const fold = async () => flat(await text('#needs-made-1-1'));
    assert.match(await fold(), new RegExp(`^What do they need\\? Still a guess So far this is what the team thinks\\. .* What they want to get done ${group(NURSES).need.job} Still a guess ?Ask this first `));
    /* What was typed in the numbers stays when something is found out in between. */
    await page.fill(at('ask-made-1-0-asked'), '10');
    const job = side(page, 'job', 1);
    await job.open();
    await job.tap('heard');
    await job.fill('said', 'Something warm, that is all');
    await shoot('needs-asking');
    await job.save();
    await wait('#toast', 'Saved. The team knows it now.');
    assert.match(await fold(), /^What do they need\? Partly known You know a part of it from them\. .*“Something warm, that is all” They said so/);
    assert.equal(await page.inputValue(at('ask-made-1-0-asked')), '10');
    await plainWords(page, 'asking about their need');
    /* It comes along when that group turns out to come first. */
    for (const [n, asked, yes] of [[0, 10, 1], [1, 10, 7], [2, 10, 0]]) { await page.fill(at(`ask-made-1-${n}-asked`), String(asked)); await page.fill(at(`ask-made-1-${n}-yes`), String(yes)); }
    await page.click('#b-asked-made-1');
    await page.click(at('b-asked-made-1-none'));
    await wait('.needs', 'You know a part of it from them.');
    assert.match(flat(await text('.needs')), new RegExp(`What they want to get done ${group(NURSES).need.job} “Something warm, that is all” They said so`));
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('stands next to the work on a computer, and right after the group on a phone', async () => {
    const { h } = await landed();
    const seen = {}, place = async (on, width, height) => using(undefined, { width, height }, async app => {
      await opened(app, h);
      seen[on] = await app.page.evaluate(() => {
        const box = q => { const r = document.querySelector(q).getBoundingClientRect(); return { top: r.top, left: r.left, width: r.width }; };
        return { column: document.querySelector('.needs').parentElement.className, needs: box('.needs'), beach: box('.beach') };
      });
    });
    await Promise.all([place('phone', 390, 844), place('computer', 1280, 900)]);
    const { phone, computer } = seen;
    assert.ok(phone.column.includes('side') && phone.needs.top > phone.beach.top && phone.needs.left === phone.beach.left);
    assert.ok(computer.column.includes('main') && computer.needs.left < computer.beach.left && computer.needs.width > computer.beach.width, JSON.stringify(computer));
  });

  it('a business from before the needs goes on, and fills them in when somebody knows them', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await landed(x => {
      const old = structuredClone(x.made.get('made-1'));
      for (const g of old.beach.groups) delete g.need;
      x.store.put('made', 'made-1', old, x.now());
    });
    const offer = h.made.latest('offer').id;
    await opened(app, h);
    assert.match(flat(await text('.needs')), /^What they need Nobody wrote it down yet\. Ask a few of them how it went the last time, and fill in what they say\. What they want to get done Nobody knows yet\. Ask this first “[^”]+” [^?]+\? I know it now What bothers them most Nobody knows yet\. I know it now What they hope for most Nobody knows yet\. I know it now /);
    await plainWords(page, 'nothing written down yet');
    await shoot('needs-none');
    for (const [name, what] of [['job', 'Have dinner at six'], ['pain', 'They stand at the gate without an idea']]) {
      const x = side(page, name);
      await x.open();
      await x.fill('what', what);
      await x.tap('heard');
      await x.save();
      await wait('.needs', what);
      await wait('#toast', 'Saved. The team knows it now.');
    }
    assert.match(flat(await text('.needs')), /What they want to get done Have dinner at six They said so ?I know more now What bothers them most They stand at the gate without an idea They said so ?I know more now What takes it away Nothing yet/);
    /* Nobody had written it down when the offer was made, so nothing is made again. */
    await page.click('#tab-team');
    assert.equal(await page.locator(`[id="${offer}"]`).count(), 1);
    assert.doesNotMatch(await text('#panel'), /turned out to need something else/);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('is only to read while everything is paused, and gone once the group is captured', async () => {
    const { h } = await landed();
    h.stop(OWNER, 'Paused by the owner.');
    await using(undefined, {}, async app => {
      await opened(app, h);
      await app.wait('.needs', NEEDS.job);
      assert.equal(await app.page.locator('.needs .fit button').count(), 0);
      assert.deepEqual(app.problems, [], 'no errors in the console');
    });
    h.resume(OWNER);
    h.made.asked(OWNER, 'made-1', { 0: { ...did(30, 17, 12), in: 90, out: 22, seen: { same: 'yes', back: 'yes', come: 'yes', tell: 'yes', whole: 'yes' } } });
    await using(undefined, {}, async app => {
      await opened(app, h);
      await app.wait('.beach', 'This group is yours, completely.');
      assert.equal(await app.page.locator('.needs').count(), 0);
      assert.deepEqual(app.problems, [], 'no errors in the console');
    });
  });
});
