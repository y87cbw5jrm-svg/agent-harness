/* The lowest hanging fruit on the app page, in a real browser: the owner sees which small groups may hang low, asks
   a few people in each, and what those people did decides who comes first. From then on the page shows how far that
   group is, until it is won. The set-up is the same as for the other tests of the page (browser.js), and so is what
   "shoot" checks. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, savedBusiness, noBrowser } from './browser.js';
import { clock, working } from './business.js';
import { HOUSES, NEXT, NURSES, SQUARE } from './groups.js';
import { run } from '../app/agents.js';
import { OWNER } from '../src/harness.js';
import { BEACH } from '../src/beachhead.js';

const DAY = 86400000;
const flat = t => t.replace(/\s+/g, ' ').trim();
const at = id => `[id="${id}"]`;
const focus = page => page.evaluate(() => document.activeElement.id);
const did = (asked, yes, paid = 0, got, out) => ({ asked, yes, paid, ...(got === undefined ? {} : { in: got, out }) });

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
    assert.ok(guesses[0][1] > guesses[2][1], 'the lower a fruit hangs, the easier that group is to win');
    const card = flat(await text('#panel .card.you'));
    assert.match(card, /Nobody was asked yet, so this is a guess\. In the yellow part at least 3 of the 10 people you ask do it\. The small step you ask them all to take Leave an address and pick a day to start\. You ask 10 people in each group, for nothing\. That takes about 3 hours of your time\. What they do counts, and not what they say about it\./);
    assert.match(card, new RegExp(`The team gives it a chance of \\d+ in 100 that “${SQUARE}” turns out to hang lowest\\.`));
    await page.click('#group-made-1-0 > summary');
    assert.match(flat(await text('#group-made-1-0')), /About 40 people\. Counted at the gate on a Tuesday\. Why they may hang low They need it now Yes They think about dinner at the gate, every day at three\. .*Nobody serves them well Partly .*What makes it clearly better for them .*What you say to them first What are you having tonight\? .*Who comes after them Parents of the other schools in town They know each other from sports\. Grandparents who cook once a week$/);
    await plainWords(page, 'groups to decide on');
    await shoot('beachhead');

    /* The owner asks people. What isn't right is said where it is, and nothing that was typed gets lost. */
    await page.click('#b-use-made-made-1');
    await wait('#panel .card.you h2', 'Ask a few people');
    assert.match(flat(await text('#panel .card.you')), new RegExp(`^Ask a few people Ask 10 people in every group for the same small step, and write down how many did it\\..* Who does this\\? Leave an address and pick a day to start\\. Ask them one by one, where that is allowed, and never push\\..* 1 ${SQUARE} They stand together at the gate, and they have a group chat\\. Not asked yet What you say to them first`));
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
    assert.match(flat(await text('#panel .card.you')), new RegExp(`^What people did “${SQUARE}” comes first: 6 of 10 did it\\. .* 2 of 10 did it .* 1 of 10 did it In the yellow part at least 3 of every 10 people did it\\. This becomes your beachhead: the first small group you win, before you go on to the next\\. Everything the team makes from here on is for them\\. Is this what people did\\? Yes, save it Change the numbers$`));
    await shoot('beachhead-decides');
    await page.click('#b-never-mind');
    assert.equal(await page.inputValue(at(f(2, 'yes'))), '1', 'what was typed is still there');
    await page.click(save);
    await page.click(at('b-asked-made-1-none'));
    await wait('#toast', `Saved. The team works for “${SQUARE}” first now.`);

    /* The beachhead on the Today tab, and in the line of steps. The team goes on by itself, and the offer is for them. */
    await wait('#panel .card.you h2', 'Read the offer');
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${SQUARE} About 40 people 0 of 10 pay Nobody filled in the money yet\\. After them: “${NEXT}”\\. Nobody pays yet\\. Win the first one by hand\\..* Fill in how it goes See the groups Go on to another group A beachhead is the first small group you win, before you go on to the next\\.$`));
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
    assert.match(flat(await text('#panel .card.you')), new RegExp(`The team looks for other people, with what you found out\\. Is this what they did\\? Yes, save it Change the numbers Start with “${SQUARE}” all the same$`));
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

  it('shows how far the first group is, asks once a week, and goes on when it is won', () => using(undefined, {}, async app => {
    const { page, problems, text, shoot, wait } = app, now = clock(), b = await asked(GATE, now);
    await agreeing(b);
    now.add(8 * DAY);
    await opened(app, b.h);
    const weekly = page.locator('#panel .card.you', { hasText: 'How many of them pay now?' }), f = k => at(`count-made-1-${k}`);
    await weekly.waitFor();
    assert.match(flat(await weekly.innerText()), new RegExp(`^How many of them pay now\\? “${SQUARE}” comes first, and you are the one who sees what they do\\. Fill it in once a week, and you know when this group is won\\. Fill in the totals since you started with this group\\. You asked Did it Pay What they paid you, in EUR What you spent on them, in EUR What did they say\\? In their own words, without names Save it$`));
    assert.deepEqual([await page.inputValue(f('asked')), await page.inputValue(f('yes')), await page.inputValue(f('paid')), await page.inputValue(f('in'))], ['10', '6', '0', '']);
    await shoot('beachhead-week');
    for (const [values, field, said] of [
      [{ paid: '' }, 'paid', 'Fill in how many people pay. Nobody is 0.'], [{ paid: '9' }, 'paid', 'More people paid (9) than took the first step (6)'], [{ asked: '24', yes: '13', paid: '4', in: 'a lot' }, 'in', 'Fill in a number, like 40.'],
    ]) {
      await fill(page, 'count-made-1', values);
      await page.click('#b-counted-made-1');
      await wait('#toast', said);
      assert.equal(await focus(page), `count-made-1-${field}`);
    }
    await fill(page, 'count-made-1', { in: '24', out: '22' });
    await page.click('#b-counted-made-1');
    await wait('#toast', 'Saved. Somebody new paid in the last four weeks.');
    assert.equal(await weekly.count(), 0, 'and again in a week');
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${SQUARE} About 40 people 4 of 10 pay It earned €2 so far\\. .*Somebody new paid in the last four weeks\\. Stay with this group, and leave the others alone until enough of them pay\\.`));
    assert.match(flat(await text('#story')), new RegExp(`You filled in how it goes with “${SQUARE}” 13 of 24 did it, and 4 paid\\.`));
    await plainWords(page, 'some of them pay');

    /* Enough of them pay, and it earns money: this group is won, and the team looks for who comes next. */
    await page.click(at('b-ask-count:made-1'));
    assert.equal(await focus(page), 'count-made-1-asked');
    await fill(page, 'count-made-1', { asked: '30', yes: '17', paid: '10', in: '90' });
    await page.click('#b-counted-made-1');
    await wait('#toast', `You won “${SQUARE}”. The team looks for who comes next.`);
    assert.match(flat(await text('.beach')), new RegExp(`^You won your beachhead ${SQUARE} About 40 people 10 of 10 pay It earned €68 so far\\. After them: “${NEXT}”\\. This group is won\\. Go on to the people next to them`));
    assert.equal(await page.getAttribute('.rings', 'aria-label'), `Won: ${SQUARE}. Next: ${NEXT}`);
    await shoot('beachhead-won');
    await wait('#panel .card.you h2', 'Which small group comes next?');
    assert.match(flat(await page.locator('#panel .card.you').first().innerText()), new RegExp(`^Which small group comes next\\? The agents found 2 groups who may come after “${SQUARE}”\\.`));
    const id = await page.locator('#panel .card.you [data-act="use-made"]').getAttribute('data-id');
    await page.click(`#b-use-made-${id}`);
    await fill(page, `ask-${id}-0`, { asked: 10, yes: 7 });
    await fill(page, `ask-${id}-1`, { asked: 10, yes: 1 });
    await page.click(`#b-asked-${id}`);
    await page.click(at(`b-asked-${id}-none`));
    await wait('#toast', `Saved. The team works for “${NEXT}” first now.`);
    assert.match(await page.getAttribute('.rings', 'aria-label'), new RegExp(`^Won: ${SQUARE}\\. Now: ${NEXT}\\. Next: `));
    await page.click('#tab-team');
    const offer = page.locator('#panel details.card', { hasText: 'The offer' }).first();
    await offer.locator('> summary').click();
    assert.match(flat(await offer.innerText()), /The team wins another small group first now, so it makes this again\./);
    await plainWords(page, 'the next group');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('lets the owner take another group, have the team look for others, or say that it is won', () => using(undefined, {}, async app => {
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
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${NURSES} About 60 people 0 of 15 pay`));

    /* The owner's word is enough to go on. */
    if (!(await page.locator('#ways-made-1').getAttribute('open') !== null)) await page.click(ways);
    await page.click(at('b-ask-won:made-1'));
    assert.match(flat(await text('.beach')), new RegExp(`Have you won “${NURSES}”\\? The team then looks for the people who come after them\\. Otherwise the numbers say when: a quarter of them pay, and it earns money\\. Yes, on to the next Not yet`));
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
    h.made.asked(OWNER, 'made-1', { 0: did(30, 17, 12, 90, 22) });
    await run(h, ask);
    const first = h.made.latest(BEACH).id, card = page.locator('#panel .card.you').first(), said = 'This group is won. You went on without a next group, so the team works for everybody now.';
    h.made.drop(OWNER, first);
    h.workflow.unplug(OWNER, BEACH);
    await opened(app, h);
    assert.match(flat(await text('.beach')), new RegExp(`^You won your beachhead ${SQUARE} About 40 people 12 pay, and it takes 10 It earned €68 so far\\..* ${said} Fill in how it goes See the groups Let the team look for who comes next A beachhead is`));
    await shoot('beachhead-without');
    /* One tap plugs the step in again, and the team looks. */
    await page.click(`#b-next-group-${first}`);
    await wait('#toast', 'The team looks for who comes next.');
    await wait('#panel .card.you h2', 'Which small group comes next?');
    const second = await card.locator('[data-act="use-made"]').getAttribute('data-id');
    assert.notEqual(second, first);
    assert.match(flat(await text('.beach')), /This group is won\. Go on to the people next to them, and take what worked along\./);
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
    await fill(page, 'w-beachhead', { '1-name': 'Our own street', '1-size': '', '1-say': 'Shall I cook for you on Friday?', '2-name': '', '2-size': '', '2-say': '' });
    await page.click('#b-write-made-beachhead');
    await wait('#toast', 'Saved. Now ask a few people.');
    assert.match(flat(await text('.asks')), new RegExp(`^1 ${SQUARE} They stand together at the gate, and they have a group chat\\. Not asked yet .* 2 Our own street Not asked yet What you say to them first Shall I cook for you on Friday\\? Copy it`), 'a group that keeps its name keeps what the team wrote about it');
    await page.click('#sheet-made-2 > summary');
    assert.match(flat(await text('.branch')), new RegExp(`1 ${SQUARE} Hangs low, the team thinks 2 Our own street Nobody knows yet$`));
    await plainWords(page, 'groups of their own');

    /* Without asking it is a guess, and the page says so. */
    await page.click(at('b-ask-skip:made-2'));
    assert.match(flat(await text('#panel .card.you')), new RegExp(`Start without asking\\? The team then starts with “${SQUARE}”, because it thinks they hang lowest\\. Nobody asked them, so that is a guess\\. Start with them I’ll ask them first`));
    await page.click('#b-skip-made-made-2');
    await wait('.beach h2', 'Your beachhead');
    assert.match(flat(await text('.beach')), new RegExp(`^Your beachhead ${SQUARE} About 40 people 0 of 10 pay`));
    await plainWords(page, 'started without asking');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('is one tap away for a business that doesn’t have the step', () => using(undefined, { width: 1280, height: 900 }, async app => {
    const { page, problems, text, wait } = app, { h, ask } = await working({}, clock());
    await run(h, ask);
    await opened(app, h);
    await page.click('#tab-plan');
    const card = page.locator('#panel .side .card', { hasText: 'Who comes first' });
    assert.match(flat(await card.innerText()), /^Who comes first A business that wants everybody wins nobody\. .*What people really do says who that is\. Plug it in$/);
    await page.click('#b-add-beach');
    await wait('#editor[open]');
    const block = page.locator('#editor .block', { hasText: 'Lowest hanging fruit' });
    assert.match(flat(await block.innerText()), /^Lowest hanging fruit Finds the small group of people that is easiest to win now\. .*Again once a group is won, and it waits for your yes\./);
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
