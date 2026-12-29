/* The lowest hanging fruit on the app page, in a real browser: the owner sees which small groups may hang low, asks
   a few people in each, and what those people did decides who comes first. From then on the page shows what happens
   in that group, until it is captured completely, and then in the one next to it, until nobody is left. The set-up is
   the same as for the other tests of the page (browser.js), and so is what "shoot" checks. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, savedBusiness, noBrowser } from './browser.js';
import { clock, working } from './business.js';
import { HOUSES, NEXT, NURSES, ONLY, SQUARE } from './groups.js';
import { run } from '../app/agents.js';
import { OWNER } from '../src/harness.js';
import { BEACH, STAGES } from '../src/beachhead.js';

const DAY = 86400000;
const flat = t => t.replace(/\s+/g, ' ').trim();
const at = id => `[id="${id}"]`;
const focus = page => page.evaluate(() => document.activeElement.id);
const did = (asked, yes, paid = 0, got, out) => ({ asked, yes, paid, ...(got === undefined ? {} : { in: got, out }) });
/* What the owner sees them do when everything happens there, and what the page says about it all over again. */
const ALL = { same: 'yes', back: 'yes', come: 'yes', tell: 'yes', whole: 'yes' };
const YOURS = { ...did(30, 17, 12, 90, 22), seen: ALL };
const GOES = 'the only one in dinner plans for people who have no time to think about them';
const ROAD = `Group by group, until you are ${GOES}\\.`;
const LAST = 'Beachheading is capturing one small group that all needs the same, completely, and then the next, over and over, until you are the only one: a monopoly\\.';
const NEED = 'They all need this: to know at three o’clock what is for dinner tonight\\.';
/* The way to all of it, as the card shows it: what is so by now, and what isn't yet. */
const course = (same, pay, back, come, tell, whole) => `Product market fit They all need the same ${same} They pay, and something is left ${pay} They come back by themselves ${back} Organic growth New ones come by themselves ${come} Viral growth One brings the next ${tell} Captured completely Everybody who needs this comes to you ${whole}`;
const OPEN = 'Nobody looked yet';
/* What they need from every side, as the page shows it while nobody asked them. */
const SIDES = 'What they want to get done Have dinner on the table at six on school days, without thinking about it all afternoon What bothers them most Four days out of five they stand at the gate and don’t know yet what to cook What takes it away The whole week is planned on Sunday, in ten minutes What they hope for most An hour with the children after school What brings it Everything is in the house, so cooking takes half an hour '
  + 'What bothers them too They go back to the shop for one thing they forgot, twice a week What takes it away: one shopping list for the whole week\\. One of the children doesn’t eat it The business leaves this one alone for now\\. What they hope for too Nobody asks what is for dinner What brings it: the plan hangs on the fridge\\. Nobody asked them yet, so this is what the team thinks\\.';

/** A business whose team found three small groups that may hang low, waiting for the owner's yes. */
async function found(now = clock()) {
  const { h, ask } = await working({}, now);
  h.workflow.use(OWNER, 'beachhead-first');
  await run(h, ask);
  assert.equal(h.made.latest(BEACH).status, 'waiting');
  return { h, ask, now };
}
/** The owner asks people, and in every group as many do it as counts says. */
async function asked(counts, now) {
  const b = await found(now);
  b.h.made.use(OWNER, 'made-1');
  if (counts) b.h.made.asked(OWNER, 'made-1', Object.fromEntries(counts.map((c, n) => [n, c])));
  return b;
}
const GATE = [did(10, 6), did(10, 2), did(10, 1)];
/** The owner says yes to what comes after, until the team waits for something else. */
async function agreeing({ h, ask }) {
  let r = await run(h, ask);
  while (r.waiting.why === 'made' && r.waiting.step !== BEACH) { h.made.use(OWNER, r.waiting.made); r = await run(h, ask); }
}
/** Opens the page on a business that was made for the test, at the moment it is at. */
async function opened({ page, url, stored, wait }, h) {
  const address = await savedBusiness(stored, url, h);
  await page.clock.install({ time: new Date(h.now()) });
  await page.goto(address);
  await wait('#tabs');
  await speed(page, 2);
}
const fill = async (page, prefix, values) => { for (const [k, v] of Object.entries(values)) await page.fill(at(`${prefix}-${k}`), String(v)); };
/** Taps the answer to a question about what the owner sees, by its words. */
const tap = async (page, id, value) => { await page.locator(`label:has([id="${id}-${value}"])`).click(); assert.equal(await page.isChecked(at(`${id}-${value}`)), true, `${id}: ${value}`); };
/** The fruits on the branch: how each looks, and how far down it hangs. */
const fruits = page => page.locator('.branch').first().locator('li').evaluateAll(all => all.map(li => [li.querySelector('.fruit').className.replace('fruit ', ''), Number.parseInt(li.style.getPropertyValue('--y'), 10)]));

describe('the lowest hanging fruit on the app page', { concurrency: 3, skip: noBrowser }, () => {
  it('shows which groups may hang low, has the owner ask people, and starts with the group that did it', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await found();
    await opened(app, h);
    await wait('#panel .card.you h2', 'Which small group comes first?');
    assert.match(flat(await text('#flow')), /Your turn See who hangs low/);
    assert.match(flat(await text('.branch')), new RegExp(`^Within your reach 1 ${SQUARE} Hangs low, the team thinks 2 ${NURSES} Hangs low, the team thinks 3 ${HOUSES} Hangs halfway, the team thinks$`));
    const guesses = await fruits(page);
    assert.deepEqual(guesses.map(f => f[0]), ['guess', 'guess', 'guess'], 'nobody was asked yet');
    assert.ok(guesses[0][1] > guesses[2][1], 'the lower a fruit hangs, the easier that group is to capture');
    const card = flat(await text('#panel .card.you'));
    assert.match(card, /^Which small group comes first\? The agents found 3 small groups that may be easy to capture, and in each everybody needs the same\. If you say yes, you ask a few people in each, for nothing\. What they do then decides who comes first\./);
    assert.match(card, new RegExp(`Where it goes ${ROAD} Why this group first `));
    assert.match(card, /Nobody was asked yet, so this is a guess\. In the yellow part at least 3 of the 10 people you ask do it\. A minimum viable segment is the smallest group of people who all need the same thing\. Every fruit is one, and the lowest is the easiest to capture now\. The small step you ask them all to take Leave an address and pick a day to start\. You ask 10 people in each group, for nothing\. That takes about 3 hours of your time\. What they do counts, and not what they say they would do\./);
    assert.match(card, new RegExp(`The team gives it a chance of \\d+ in 100 that “${SQUARE}” turns out to hang lowest\\.`));
    await page.click('#group-made-1-0 > summary');
    assert.match(flat(await text('#group-made-1-0')), new RegExp(`${NEED} ${SIDES} About 40 people\\. Counted at the gate on a Tuesday\\. Why they may hang low They need it now Yes They think about dinner at the gate, every day at three\\. .*Nobody serves them well Partly .*They tell each other Yes .*What makes it clearly better for them .*What you say to them first What are you having tonight\\? .*Who comes after them Parents of the other schools in town They know each other from sports\\. Grandparents who cook once a week$`));
    await plainWords(page, 'groups to decide on');
    await shoot('beachhead');

    /* The owner asks people. What isn't right is said where it is, and nothing that was typed gets lost. */
    await page.click('#b-use-made-made-1');
    await wait('#panel .card.you h2', 'Ask a few people');
    assert.match(flat(await text('#panel .card.you')), new RegExp(`^Ask a few people Ask 10 people in every group for the same small step, and write down how many did it\\..* First: how does it go now\\? “What did you do the last time this came up\\?” “What was the worst part of it\\?” “When do you say: that went well\\?” Ask about the last time, and never whether they would use something\\. .* Then: who does this\\? Leave an address and pick a day to start\\. Start with people you know, then the people they know, and then some whom you don’t know at all\\. What those do says most\\. Ask them one by one, where that is allowed, and never push\\..* Whoever keeps putting it off is a no for now\\. 1 ${SQUARE} They stand together at the gate, and they have a group chat\\. Not asked yet What do they need\\? Still a guess What you say to them first`));
    await page.click(at('b-copy-say-made-1-1'));
    await wait('#toast', 'Copied.');
    assert.match(await page.evaluate(() => window.__copied), /^What do you eat on a late shift\? I make a plan with meals that keep well\./);
    const save = '#b-asked-made-1', f = (n, k) => `ask-made-1-${n}-${k}`;
    for (const [values, field, said] of [
      [{}, f(0, 'asked'), 'Fill in how many people you asked, and how many did it.'],
      [{ [f(0, 'asked')]: '10' }, f(0, 'yes'), `Fill in how many people did it in “${SQUARE}”. Nobody is 0.`],
      [{ [f(0, 'yes')]: 'six' }, f(0, 'yes'), 'Fill in a whole number, like 10.'],
      [{ [f(0, 'yes')]: '12' }, f(0, 'yes'), `More people did it (12) than you asked (10) in “${SQUARE}”.`],
      [{ [f(0, 'yes')]: '6', [f(0, 'paid')]: '7' }, f(0, 'paid'), `More people paid (7) than took the first step (6) in “${SQUARE}”.`],
      [{ [f(0, 'paid')]: '', [f(1, 'yes')]: '2' }, f(1, 'asked'), `Fill in how many people you asked in “${NURSES}”.`],
    ]) {
      for (const [id, value] of Object.entries(values)) await page.fill(at(id), value);
      await page.click(save);
      await wait('#toast', said);
      assert.equal(await focus(page), field, said);
    }
    /* A part of it is saved too, and says what is left. */
    await page.fill(at(f(1, 'asked')), '6');
    await page.click('#note-made-1-0 > summary');
    await page.fill(at(f(0, 'note')), 'Can I have one for the grandparents too?');
    await page.click(save);
    await wait('#toast', `Saved. Now ask 4 more in “${NURSES}” and 10 in “${HOUSES}”.`);
    assert.deepEqual(await page.locator('.asks .head .pill').allInnerTexts(), ['Hangs low', 'Ask more of them', 'Not asked yet']);
    await wait('#saved', 'Saved');
    await page.reload();
    await wait('#panel .card.you h2', 'Ask a few people');
    assert.deepEqual([await page.inputValue(at(f(1, 'asked'))), await page.inputValue(at(f(1, 'yes'))), await page.inputValue(at(f(1, 'paid'))), await page.inputValue(at(f(2, 'asked')))], ['6', '2', '', ''], 'the totals from the start stand there already');
    await plainWords(page, 'asking people');
    await shoot('beachhead-ask');

    /* What decides is shown before it counts, and the owner can go back to the numbers. */
    await fill(page, 'ask-made-1-1', { asked: 10, yes: 2 });
    await fill(page, 'ask-made-1-2', { asked: 10, yes: 1 });
    await page.click(save);
    await wait('#panel .card.you h2', 'What people did');
    assert.equal(await focus(page), 'b-asked-made-1-none');
    const seen = await fruits(page);
    assert.deepEqual(seen.map(x => x[0]), ['enough', 'few', 'few']);
    assert.ok(seen[0][1] > 112 && seen[1][1] < 112 && seen[2][1] < seen[1][1], 'every fruit hangs where people put it');
    assert.match(flat(await text('#panel .card.you')), new RegExp(`^What people did “${SQUARE}” comes first: 6 of 10 did it\\. .* 2 of 10 did it .* 1 of 10 did it In the yellow part at least 3 of every 10 people did it\\. This becomes your beachhead: the group you capture completely, before you go on to the next\\. Everything the team makes from here on is for them\\. Is this what people did\\? Yes, save it Change the numbers$`));
    await shoot('beachhead-decides');
    await page.click('#b-never-mind');
    assert.equal(await page.inputValue(at(f(2, 'yes'))), '1', 'what was typed is still there');
    await page.click(save);
    await page.click(at('b-asked-made-1-none'));
    await wait('#toast', `Saved. The team works for “${SQUARE}” first now.`);

    /* The beachhead on the Today tab, and in the line of steps. The team goes on by itself, and the offer is for them. */
    await wait('#panel .card.you h2', 'Read the offer');
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${SQUARE} About 40 people ${NEED} ${course(OPEN, 'Not yet', OPEN, OPEN, OPEN, OPEN)} Nobody looked yet whether they all need the same\\. ${STAGES.same[1]}\\. Fill in what you see See the groups A smaller group, or another one Nobody pays yet\\. After them: “${NEXT}”\\. ${ROAD} ${LAST}$`));
    assert.equal(await page.locator('.course > li.now > b').innerText(), 'Product market fit', 'and it says which stretch of the way comes now');
    assert.equal(await page.getAttribute('.rings', 'aria-label'), `Now: ${SQUARE}. Next: ${NEXT}`);
    assert.match(flat(await text('#flow')), new RegExp(`Your beachhead ${SQUARE}`));
    assert.match(flat(await text('#story')), new RegExp(`Your beachhead is “${SQUARE}” What people did there decided it\\..*You asked people in 3 groups “${SQUARE}”: 6 of 10 did it\\. “${NURSES}”: 2 of 10 did it\\. “${HOUSES}”: 1 of 10 did it\\.`));
    await plainWords(page, 'a beachhead');
    await shoot('beachhead-first');

    /* The team's list keeps everything about the groups. */
    await page.click('#tab-team');
    await page.click('#made-1 > summary');
    assert.match(flat(await text('#made-1')), /^Your beachhead Start at one school gate The lowest hanging fruit Start at one school gate Within your reach 1 /);
    assert.match(flat(await text('#group-made-1-0')), /6 of 10 did it\. They said: “Can I have one for the grandparents too\?”/);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('lets the owner choose when it is close, and says so when nobody wanted it', () => using(undefined, {}, async app => {
    const { page, problems, text, wait } = app, { h } = await asked();
    await opened(app, h);
    await fill(page, 'ask-made-1-0', { asked: 10, yes: 5 });
    await fill(page, 'ask-made-1-1', { asked: 10, yes: 6 });
    await fill(page, 'ask-made-1-2', { asked: 10, yes: 0 });
    await page.click('#b-asked-made-1');
    await wait('#panel .card.you', 'That is so close that it can be chance');
    assert.match(flat(await text('#panel .card.you')), new RegExp(`^What people did “${NURSES}” did best, but not by much: 6 of 10 did it\\. .*With “${SQUARE}”, 5 of 10 did it\\. That is so close that it can be chance\\. Take the one you would love to help, or ask a few more people in both\\. .* Start with “${NURSES}” Start with “${SQUARE}” Change the numbers$`));
    await plainWords(page, 'two groups that are close');
    await page.click('#b-never-mind');

    /* Nobody wanted it. The one that did best can still be taken, as the owner's own choice. */
    await fill(page, 'ask-made-1-0', { yes: 2 });
    await fill(page, 'ask-made-1-1', { yes: 1 });
    await page.click('#b-asked-made-1');
    await wait('#panel .card.you', 'No group hangs low enough.');
    assert.match(flat(await text('#panel .card.you')), new RegExp(`The team looks for other people, with what you found out\\. Is this what they did\\? In “${SQUARE}” 2 of 10 did it all the same\\. When those few need it for the same thing, they are a smaller group of their own, and you can start with them\\. Yes, save it Start with the ones who did it Change the numbers$`));
    assert.deepEqual((await fruits(page)).map(f => f[0]), ['few', 'few', 'few']);
    await page.click(at('b-asked-made-1-none'));
    await wait('#toast', 'Saved. The team looks for others.');
    assert.equal(await page.locator('.beach').count(), 0, 'nobody comes first yet');
    assert.match(flat(await text('#story')), /No group hangs low enough The team looks for other people, with what you found out\./);
    await wait('#panel .card.you h2', 'Which small group comes first?');
    assert.match(flat(await text('.branch')), /Players of one football club .*Families who live on boats in one harbour/);
    await plainWords(page, 'other groups');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('shows what happens in the first group, asks once a week, and goes on when it is captured', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, now = clock(), b = await asked(GATE, now);
    await agreeing(b);
    now.add(8 * DAY);
    await opened(app, b.h);
    const weekly = page.locator('#panel .card.you', { hasText: 'What do you see them do now?' }), f = k => at(`count-made-1-${k}`);
    await weekly.waitFor();
    const answers = 'Yes Some do Not yet';
    assert.match(flat(await weekly.innerText()), new RegExp(`^What do you see them do now\\? “${SQUARE}” comes first, and you are the one who sees what they do\\. Fill it in once a week\\. Then you know what to work on now, and when this group is yours, completely\\. Do they all need it for the same thing\\? .* ${answers} Do they come back without you reminding them\\? .* ${answers} Do new ones come without you asking them or paying for it\\? .* ${answers} Does one of them bring the next\\? .* ${answers} Does everybody in this group who needs this come to you, and to nobody else\\? .* ${answers} The totals since you started with them You asked Did it Pay What they paid you, in EUR What you spent on them, in EUR What did you see, and what did they say\\? In their own words, without names Save it$`));
    assert.deepEqual([await page.inputValue(f('asked')), await page.inputValue(f('yes')), await page.inputValue(f('paid')), await page.inputValue(f('in'))], ['10', '6', '0', '']);
    assert.equal(await weekly.locator('input:checked').count(), 0, 'nobody looked yet, so nothing is chosen for the owner');
    await plainWords(page, 'what the owner sees');
    await shoot('beachhead-week');

    /* What was tapped stays when a number isn't right yet. */
    await tap(page, 'count-made-1-same', 'yes');
    await tap(page, 'count-made-1-back', 'some');
    for (const [values, field, said] of [
      [{ paid: '' }, 'paid', 'Fill in how many people pay. Nobody is 0.'], [{ paid: '9' }, 'paid', 'More people paid (9) than took the first step (6)'], [{ asked: '24', yes: '13', paid: '4', in: 'a lot' }, 'in', 'Fill in a number, like 40.'],
    ]) {
      await fill(page, 'count-made-1', values);
      await page.click('#b-counted-made-1');
      await wait('#toast', said);
      assert.equal(await focus(page), `count-made-1-${field}`);
    }
    assert.deepEqual(await weekly.locator('input:checked').evaluateAll(all => all.map(x => x.id)), ['count-made-1-same-yes', 'count-made-1-back-some']);
    await fill(page, 'count-made-1', { in: '24', out: '22' });
    await page.click('#b-counted-made-1');
    await wait('#toast', 'Saved. They don’t all come back by themselves yet.');
    assert.equal(await weekly.count(), 0, 'and again in a week');
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${SQUARE} About 40 people ${NEED} ${course('Yes', 'Yes', 'Some do', OPEN, OPEN, OPEN)} They don’t all come back by themselves yet\\. ${STAGES.back[1]}\\. .* 4 people pay\\. It earned €2 so far\\. After them: “${NEXT}”\\. ${ROAD}`));
    assert.match(flat(await text('#story')), new RegExp(`You filled in how it goes with “${SQUARE}” 13 of 24 did it, and 4 paid\\.`));
    await plainWords(page, 'it fits some of them');
    await shoot('beachhead-fits');

    /* It fits them, so now it can grow. The questions work with the keyboard too, and start at what was chosen. */
    await page.click(at('b-ask-count:made-1'));
    assert.equal(await focus(page), 'count-made-1-same-yes');
    await page.keyboard.press('Tab');
    assert.equal(await focus(page), 'count-made-1-back-some');
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Space');
    assert.deepEqual(await page.locator('.beach input:checked').evaluateAll(all => all.map(x => x.id)), ['count-made-1-same-yes', 'count-made-1-back-yes', 'count-made-1-come-yes']);
    await tap(page, 'count-made-1-tell', 'no');
    await page.click('#b-counted-made-1');
    await wait('#toast', 'Saved. They don’t bring each other yet.');
    assert.match(flat(await text('.beach')), new RegExp(` ${course('Yes', 'Yes', 'Yes', 'Yes', 'Not yet', OPEN)} They don’t bring each other yet\\. `));
    assert.deepEqual(await page.locator('.course > li').evaluateAll(all => all.map(x => x.className)), ['done', 'done', 'now', '']);

    /* Everybody who needs this comes to the owner: this group is captured, and the team looks for who comes next. */
    await page.click(at('b-ask-count:made-1'));
    await tap(page, 'count-made-1-tell', 'yes');
    await tap(page, 'count-made-1-whole', 'yes');
    await fill(page, 'count-made-1', { asked: '30', yes: '17', paid: '12', in: '90' });
    await page.click('#b-counted-made-1');
    await wait('#toast', `You captured “${SQUARE}”, completely. The team looks for who comes next.`);
    assert.match(flat(await text('.beach')), new RegExp(`^You captured your beachhead ${SQUARE} About 40 people ${NEED} This group is yours, completely\\. Now the next one, the same way: .* 12 people pay\\. It earned €68 so far\\. After them: “${NEXT}”\\. ${ROAD} ${LAST}$`));
    assert.equal(await page.getAttribute('.rings', 'aria-label'), `Captured: ${SQUARE}. Next: ${NEXT}`);
    await shoot('beachhead-won');
    await wait('#panel .card.you h2', 'Which small group comes next?');
    assert.match(flat(await page.locator('#panel .card.you').first().innerText()), new RegExp(`^Which small group comes next\\? The agents found 2 small groups who may come after “${SQUARE}”, and in each everybody needs the same\\.`));
    const id = await page.locator('#panel .card.you [data-act="use-made"]').getAttribute('data-id');
    await page.click(`#b-use-made-${id}`);
    await fill(page, `ask-${id}-0`, { asked: 10, yes: 7 });
    await fill(page, `ask-${id}-1`, { asked: 10, yes: 1 });
    await page.click(`#b-asked-${id}`);
    await page.click(at(`b-asked-${id}-none`));
    await wait('#toast', `Saved. The team works for “${NEXT}” first now.`);
    assert.match(await page.getAttribute('.rings', 'aria-label'), new RegExp(`^Captured: ${SQUARE}\\. Now: ${NEXT}\\. Next: `));
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${NEXT} .* ${course(OPEN, 'Not yet', OPEN, OPEN, OPEN, OPEN)} `), 'and the same again from the start');

    /* Beside the plan stands the whole road, up to being the only one. */
    await page.click('#tab-plan');
    assert.match(flat(await page.locator('#panel .side .card', { hasText: 'One group after the other' }).innerText()), new RegExp(`^One group after the other Captured ${SQUARE} Now ${NEXT} Next .* In the end The only one in dinner plans for people who have no time to think about them `));
    await page.click('#tab-team');
    const offer = page.locator('#panel details.card', { hasText: 'The offer' }).first();
    await offer.locator('> summary').click();
    assert.match(flat(await offer.innerText()), /The team captures another small group now, so it makes this again\./);
    await plainWords(page, 'the next group');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('lets the owner make the group smaller, until everybody in it needs the same', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, now = clock(), b = await asked(GATE, now);
    await agreeing(b);
    now.add(8 * DAY);
    b.h.made.asked(OWNER, 'made-1', { 0: { ...did(14, 9, 3, 18, 22), seen: { same: 'some' } } });
    await opened(app, b.h);
    assert.match(flat(await text('.beach')), new RegExp(` They don’t all need the same yet\\. ${STAGES.same[1]}\\. Make this group smaller Fill in what you see `));
    await page.click(at('b-ask-small:made-1'));
    const f = k => `small-made-1-${k}`, TWO = 'Parents on the square with two jobs', HOME = 'Dinner that is ready when they come home at seven';
    assert.deepEqual([await focus(page), await page.inputValue(at(f('name'))), await page.inputValue(at(f('same')))], [f('name'), SQUARE, 'To know at three o’clock what is for dinner tonight']);
    await plainWords(page, 'a smaller group');
    await shoot('beachhead-smaller');
    for (const [values, field, said] of [
      [{ name: '' }, 'name', 'Say who is still in it.'], [{ name: NURSES, same: HOME }, 'name', `“${NURSES}” is there already.`], [{ name: TWO, same: '' }, 'same', 'Say what they all need.'], [{ same: HOME, size: 'a few' }, 'size', 'Fill in a whole number, like 14.'],
    ]) {
      await fill(page, 'small-made-1', values);
      await page.click('#b-narrow-group-made-1');
      await wait('#toast', said);
      assert.equal(await focus(page), f(field), said);
    }
    await fill(page, 'small-made-1', { size: '14' });
    await page.click('#b-narrow-group-made-1');
    await wait('#toast', `The team works for “${TWO}” now.`);
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${TWO} About 14 people They all need this: dinner that is ready when they come home at seven\\. ${course('Yes', 'Nothing left yet', OPEN, OPEN, OPEN, OPEN)} It doesn’t earn more than it costs yet\\. `));
    assert.equal(await page.getAttribute('.rings', 'aria-label'), `Now: ${TWO}. Next: ${NEXT}`);
    assert.match(flat(await text('#story')), new RegExp(`You made your beachhead smaller: “${TWO}” They all need this: dinner that is ready when they come home at seven\\.`));
    /* What was made for all of them is made again for these few, and the group still says where it comes from. */
    await page.click('#tab-team');
    await page.click('#made-1 > summary');
    assert.match(flat(await text('#group-made-1-0')), new RegExp(`They are a part of “${SQUARE}”\\.`));
    const offer = page.locator('#panel details.card', { hasText: 'The offer' }).first();
    await offer.locator('> summary').click();
    assert.match(flat(await offer.innerText()), /The team captures another small group now, so it makes this again\./);
    await plainWords(page, 'the smaller group');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('is a monopoly once nobody is left, until there is somebody next after all', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, now = clock(), b = await asked(GATE, now);
    await agreeing(b);
    now.add(8 * DAY);
    b.h.made.asked(OWNER, 'made-1', { 0: YOURS });
    await opened(app, b.h);
    assert.match(flat(await text('.beach')), new RegExp(`^You captured your beachhead .* Fill in what you see Nobody is left See the groups `));
    await page.click(at('b-ask-only:made-1'));
    assert.match(flat(await text('.beach')), new RegExp(`Is nobody left who needs this and goes somewhere else\\? Then you are ${GOES}, and the team stops looking for who comes next\\. Yes, we are the only one Not yet`));
    await page.click('#b-never-mind');
    await page.click(at('b-ask-only:made-1'));
    await page.click(at('b-only-one-made-1-yes'));
    await wait('#toast', 'You are the only one.');
    assert.match(flat(await text('.beach')), new RegExp(`^Your monopoly ${SQUARE} About 40 people ${NEED} You are ${GOES}\\. ${STAGES.only[1]}\\. Fill in what you see See the groups There is somebody next after all 12 people pay\\. It earned €68 so far\\. ${LAST}$`));
    assert.equal(await page.getAttribute('.rings', 'aria-label'), `Captured: ${SQUARE}`, 'nobody comes next');
    assert.match(flat(await text('#story')), new RegExp(`You are ${GOES}`));
    await plainWords(page, 'the only one');
    await shoot('beachhead-only');
    await page.click('#tab-plan');
    assert.match(flat(await page.locator('#panel .side .card', { hasText: 'One group after the other' }).innerText()), new RegExp(`^One group after the other Captured ${SQUARE} Now The only one in dinner plans for people who have no time to think about them You are ${GOES}\\. `));
    await page.click('#tab-today');
    /* A need can change, and somebody new can need it: then it goes on from there. */
    await page.click(at('b-only-one-made-1-no'));
    await wait('#toast', 'The team looks for who comes next.');
    assert.match(flat(await text('.beach')), /^You captured your beachhead /);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('lets the owner take another group, have the team look for others, or say that it is captured', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await asked([did(10, 6), did(10, 4), did(10, 1)]);
    await opened(app, h);
    const ways = '#ways-made-1 > summary';
    await page.click(ways);
    await page.click(at('b-ask-group:made-1'));
    assert.equal(await focus(page), 'group-made-1');
    assert.deepEqual(await page.locator('#group-made-1 option').allInnerTexts(), ['Choose', `${NURSES}: 4 of 10 did it`, `${HOUSES}: 1 of 10 did it`]);
    await page.click('#b-pick-group-made-1');
    await wait('#toast', 'Choose a group.');
    await page.selectOption('#group-made-1', { label: `${NURSES}: 4 of 10 did it` });
    await shoot('beachhead-other');
    await page.click('#b-pick-group-made-1');
    await wait('#toast', `The team works for “${NURSES}” first now.`);
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${NURSES} About 60 people `));

    /* The owner's word is enough to go on. */
    if (!(await page.locator('#ways-made-1').getAttribute('open') !== null)) await page.click(ways);
    await page.click(at('b-ask-won:made-1'));
    assert.match(flat(await text('.beach')), new RegExp(`Have you captured “${NURSES}”, completely\\? Then everybody there who needs this comes to you, and to nobody else\\. The team goes on to the people who come after them\\. Yes, on to the next Not yet`));
    await page.click('#b-never-mind');
    await page.click(at('b-ask-others:made-1'));
    assert.equal(await focus(page), 'others-made-1');
    await page.fill('#others-made-1', 'They like it, but the hospital pays for their food.');
    await page.click('#b-other-groups-made-1');
    await wait('#toast', 'The team looks for others.');
    assert.equal(await page.locator('.beach').count(), 0);
    await page.click('#tab-team');
    await page.click('#made-1 > summary');
    assert.match(flat(await text('#made-1')), /^The team looks for others .*You asked for a change: “They like it, but the hospital pays for their food\.”/);
    await plainWords(page, 'another group');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('lets the owner go on without the next group, and has the team look for them after all', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, now = clock(), b = await asked(GATE, now), { h, ask } = b;
    await agreeing(b);
    now.add(8 * DAY);
    h.made.asked(OWNER, 'made-1', { 0: YOURS });
    await run(h, ask);
    const first = h.made.latest(BEACH).id, card = page.locator('#panel .card.you').first(), said = 'This group is yours, completely\\. You went on without a next group, so the team works for everybody now\\.';
    h.made.drop(OWNER, first);
    h.workflow.unplug(OWNER, BEACH);
    await opened(app, h);
    assert.match(flat(await text('.beach')), new RegExp(`^You captured your beachhead ${SQUARE} About 40 people ${NEED} ${said} Fill in what you see See the groups Let the team look for who comes next 12 people pay\\. It earned €68 so far\\. .*${LAST}$`));
    await shoot('beachhead-without');
    /* One tap plugs the step in again, and the team looks. */
    await page.click(`#b-next-group-${first}`);
    await wait('#toast', 'The team looks for who comes next.');
    await wait('#panel .card.you h2', 'Which small group comes next?');
    const second = await card.locator('[data-act="use-made"]').getAttribute('data-id');
    assert.notEqual(second, first);
    assert.match(flat(await text('.beach')), /This group is yours, completely\. Now the next one, the same way: the people next to them, who need nearly the same\. Take along what worked\./);
    await page.click(at(`b-ask-drop:${second}`));
    assert.match(flat(await card.innerText()), /Go on without the lowest hanging fruit\? The team then works for everybody at once, and not for one small group first\./);
    await page.click(`#b-drop-made-${second}`);
    await wait('.beach', 'You went on without a next group');
    assert.match(flat(await text('.beach')), new RegExp(said));
    await plainWords(page, 'without a next group');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('lets the owner fill in groups of their own, and start without asking', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, { h } = await found();
    await opened(app, h);
    await page.click(at('b-ask-write:beachhead'));
    const f = k => at(`w-beachhead-${k}`);
    assert.deepEqual([await focus(page), await page.inputValue(f('0-name')), await page.inputValue(f('1-size')), await page.inputValue(f('3-name'))], ['w-beachhead-title', SQUARE, '60', '']);
    await shoot('beachhead-own');
    for (const [values, field, said] of [
      [{ title: '' }, 'title', 'Give it a title.'], [{ title: 'Our own street first', yes: '' }, 'yes', 'Say what you ask them to do.'], [{ yes: 'Pay €5 for the first week', least: '12' }, 'least', 'Fill in a whole number from 1 to 10.'],
      [{ least: '2', '0-size': '8' }, '0-size', 'Fill in a whole number, and at least 10'], [{ '0-size': '40', '1-name': '' }, '1-name', 'Say who they are.'], [{ '1-name': SQUARE.toLowerCase() }, '1-name', 'This group is there already.'],
    ]) {
      await fill(page, 'w-beachhead', values);
      await page.click('#b-write-made-beachhead');
      await wait('#toast', said);
      assert.equal(await focus(page), `w-beachhead-${field}`, said);
    }
    await fill(page, 'w-beachhead', { '1-name': 'Our own street', '1-same': '', '1-size': '', '1-say': 'Shall I cook for you on Friday?', '2-name': '', '2-same': '', '2-size': '', '2-say': '' });
    await page.click('#b-write-made-beachhead');
    await wait('#toast', 'Saved. Now ask a few people.');
    assert.match(flat(await text('.asks')), new RegExp(`^1 ${SQUARE} They stand together at the gate, and they have a group chat\\. Not asked yet .* 2 Our own street Not asked yet What do they need\\? Nobody wrote it down yet What you say to them first Shall I cook for you on Friday\\? Copy it`), 'a group that keeps its name keeps what the team wrote about it');
    await page.click('#sheet-made-2 > summary');
    assert.match(flat(await text('.branch')), new RegExp(`1 ${SQUARE} Hangs low, the team thinks 2 Our own street Nobody knows yet$`));
    await plainWords(page, 'groups of their own');

    /* Without asking it is a guess, and the page says so. */
    await page.click(at('b-ask-skip:made-2'));
    assert.match(flat(await text('#panel .card.you')), new RegExp(`Start without asking\\? The team then starts with “${SQUARE}”, because it thinks they hang lowest\\. Nobody asked them, so that is a guess\\. Start with them I’ll ask them first`));
    await page.click('#b-skip-made-made-2');
    await wait('.beach h2', 'Your beachhead');
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${SQUARE} About 40 people ${NEED} `));
    await plainWords(page, 'started without asking');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('is one tap away for a business that doesn’t have the step', () => using(undefined, { width: 1280, height: 900 }, async app => {
    const { page, problems, text, wait } = app, { h, ask } = await working({}, clock());
    await run(h, ask);
    await opened(app, h);
    await page.click('#tab-plan');
    const card = page.locator('#panel .side .card', { hasText: 'Who comes first' });
    assert.match(flat(await card.innerText()), /^Who comes first A business that wants everybody wins nobody\. Find the smallest group of people who all need the same thing, and capture that one completely\. .*until you are the only one: a monopoly\. What people really do says who comes first\. Plug it in$/);
    await page.click('#b-add-beach');
    await wait('#editor[open]');
    const block = page.locator('#editor .block', { hasText: 'Lowest hanging fruit' });
    assert.match(flat(await block.innerText()), /^Lowest hanging fruit Finds the smallest group of people who all need the same thing and are easiest to capture now\. .*Again once a group is captured, and it waits for your yes\./);
    await block.locator('button', { hasText: 'Change' }).click();
    assert.equal(await page.locator('#editor .block select').count(), 0, 'when it comes again follows from the numbers, so there is nothing to choose');
    await plainWords(page, 'the step in the editor');
    await page.fill('#s-beachhead-note', 'Start with people I know.');
    await page.click('#b-save-step-beachhead');
    await wait('#b-edit-step-beachhead');
    assert.match(flat(await block.innerText()), /You told the team: “Start with people I know\.”/);
    assert.equal(await page.locator('#toast').innerText(), '', 'nothing was refused');
    await page.click('#editor .ed-top .primary');
    assert.match(flat(await card.innerText()), /The team looks for them when it is at that step\.$/);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));
});
