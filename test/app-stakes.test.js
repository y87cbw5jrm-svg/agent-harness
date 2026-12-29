/* What can be lost with a decision, on the app page in a real browser. With little to lose, the versions stand side by
   side and the owner fills in what real people did with each. With much to lose, the card starts with what happens when it
   goes wrong, and the owner decides. The set-up is the same as for the other tests of the page (browser.js), and so is
   what "shoot" checks. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, savedBusiness, noBrowser } from './browser.js';
import { clock, working } from './business.js';
import { DAY } from './helpers.js';
import { run, todo } from '../app/agents.js';
import { saveDay, typeIn } from '../app/numbers.js';
import { localDay } from '../app/words.js';
import { OWNER } from '../src/harness.js';

const flat = t => t.replace(/\s+/g, ' ').trim();
const at = id => `[id="${id}"]`;
const focus = page => page.evaluate(() => document.activeElement.id);
const LONG = 'Seven dinners, five minutes', SHORT = `${LONG}, in short`;

/** A business whose owner can miss €200, with the team as far as it gets alone. */
async function risking(faults = {}, now = clock()) {
  const { h, ask } = await working({ canLose: 200, tryHours: 8, steps: ['customers', 'offer', 'test'], ...faults }, now);
  await run(h, ask);
  return { h, ask, now };
}
async function opened({ page, url, stored, wait }, h) {
  await page.clock.install({ time: new Date(h.now()) });
  await page.goto(await savedBusiness(stored, url, h));
  await wait('#tabs');
  await speed(page, 2);
}
/** Versions that stand side by side now: their letters by title, and typing in what people did with each. */
const sides = (page, h) => {
  const t = h.tries.list({ open: true }).at(-1), letter = title => t.versions.find(v => v.draft.title === title).id, f = (id, k) => at(`side-${t.id}-${id}-${k}`);
  return {
    t, letter, field: (title, k) => `side-${t.id}-${letter(title)}-${k}`,
    fill: async (id, shown, did, more = {}) => { await page.fill(f(id, 'shown'), String(shown)); await page.fill(f(id, 'did'), String(did)); for (const [k, x] of Object.entries(more)) { if (!(await page.locator(f(id, k)).isVisible())) await page.click(`${at(`more-${t.id}-${id}`)} summary`); await page.fill(f(id, k), String(x)); } },
  };
};
/** The offer is made again after a test, next to the one in use. */
async function nextTo() {
  const b = await risking(), { h, ask, now } = b, t = () => h.tries.list({ open: true }).at(-1);
  for (const [good, rest] of [[9, 2], [11, 3]]) { now.add(3 * DAY); h.tries.fill(OWNER, t().id, Object.fromEntries(t().go.ids.map(id => [id, { shown: 24, did: h.tries.version(t(), id).draft.title === LONG ? good : rest }])), { done: true }); }
  h.workflow.set(OWNER, 'offer', { repeat: 'round' });
  await run(h, ask);
  typeIn(h);
  await run(h, ask);
  h.approvals.decide(OWNER, todo(h).find(x => x.kind === 'approval').id, 'approve');
  now.add(2 * DAY);
  h.experiments.abort(OWNER, h.store.all('experiment').at(-1).id, 'Enough.');
  await run(h, ask);
  return b;
}
/** The numbers of n days of a test, each filled in at the end of its day. per: { A: [who came, who paid] } a day. */
function days(h, now, n, per) {
  for (let i = 0; i < n; i++) {
    const e = h.store.all('experiment').at(-1), { go } = e.quick;
    saveDay(h, localDay(h.now()), { ...Object.fromEntries(h.experiments.shown(e).flatMap(({ id }) => { const [came, paid] = per[id], k = x => `${e.id}|${id}|${x}`; return [[k('trial'), String(came)], [k('paid'), String(paid)], [k('refunds'), '0'], [k('@in'), String(paid * 6)], [k('@back'), '0']]; })), 'rest||out': '0' });
    now.add(DAY);
    const after = h.store.all('experiment').at(-1);
    if (after.status !== 'running' || after.quick.go !== go) break;
  }
}
/** The meeting on the Team tab with this title, opened: the newest one of them, or the one before (n = 1). */
async function meetingOf(page, title, n = 0) {
  await page.click('#tab-team');
  const id = await page.evaluate(([t, i]) => [...document.querySelectorAll('[id^="meet-round-"]')].filter(x => x.querySelector('summary').innerText.includes(t))[i].id, [title, n]);
  if (await page.locator(`#${id}`).getAttribute('open') === null) await page.click(`#${id} > summary`);
  return flat(await page.innerText(`#${id}`));
}
const SEE = '[data-act=side-done]', SAVE = `${SEE}[data-sure=yes]`;

describe('what can be lost, on the app page', { concurrency: 3, skip: noBrowser }, () => {
  it('puts the versions side by side, and what people do decides, twice', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h } = await risking();
    await opened(app, h);
    const s = sides(page, h), [a, b] = [s.letter(LONG), s.letter(SHORT)], card = async () => flat(await text('.sides'));
    assert.match(await card(), /^Show these 2 versions of the offer to real people Little can be lost with them, so nobody has to know beforehand what works\. What people do decides, and most may fail\. Little can be lost with this .*Costs no money .*Can be undone .*Your loss .*Shows in 7 days Show each one to other people, about as many for each\./);
    assert.match(flat(await text('#flow .now')), /^Your turn Show them to real people$/);
    await plainWords(page, 'versions side by side');
    await shoot('side by side');

    await page.click(SEE);
    assert.match(await text('#toast'), /^Fill in how many people saw “.+”, or leave it out\.$/);
    assert.equal(await focus(page), `side-try-1-A-shown`);
    await s.fill(a, 24, 9, { cost: 4, saw: 'Two asked for the shopping list only' });
    await page.click('[data-act=side-save]');
    await wait('#toast', 'Saved. Go on when more people have seen them.');
    await page.click('#back');
    await wait('#start-form');
    await page.click('.biz-card [data-act=open]');
    await wait('.sides');
    assert.deepEqual([await page.inputValue(at(s.field(LONG, 'shown'))), await page.inputValue(at(s.field(LONG, 'cost'))), await page.inputValue(at(s.field(LONG, 'saw')))], ['24', '4', 'Two asked for the shopping list only'], 'what was filled in is still there');

    await s.fill(b, 25, 26);
    await page.click(SEE);
    assert.equal(await text('#toast'), `More people did it than saw it, for “${SHORT}”.`);
    await page.fill(at(s.field(SHORT, 'did')), '2');
    await page.click(SEE);
    await wait('.sides', 'What people did');
    assert.equal(await focus(page), 'b-side-done-try-1', 'the cursor is at the answer');
    assert.match(await card(), new RegExp(`^What people did “${LONG}” did best\\. .* Said yes Only saw it That can be luck, so it goes once more, to other people, next to “${SHORT}”\\. The others stop here\\. Is this what people did\\? It can’t be changed after this\\. Yes, save it Change the numbers$`));
    assert.match(await card(), /9 of 24 /);
    assert.match(await card(), /2 of 25 /);
    await shoot('what people did');
    await page.click('[data-act=never-mind]');
    assert.equal(await page.inputValue(at(s.field(SHORT, 'did'))), '2');
    await page.click(SEE);
    await page.click(SAVE);

    await wait('.sides', `Show “${LONG}” once more, to other people`);
    assert.equal(await text('#toast'), 'Saved. The best one goes once more, to other people.');
    assert.match(await card(), /It did best, and that can be luck\. .*The first time .*9 of 24 .*Only people who haven’t seen any of these yet count now\./);
    assert.equal(await page.inputValue(at(s.field(LONG, 'shown'))), '', 'these are other people, so it starts at nothing');
    assert.match(flat(await text('.miss')), /^What you can still miss €196 of the €200 for trying things out €4 is gone\. One try may cost at most €20\./);
    await shoot('once more');
    await s.fill(a, 30, 11);
    await s.fill(b, 30, 3);
    await page.click(SEE);
    await wait('.sides', `“${LONG}” did it again, with other people.`);
    await page.click(SAVE);
    await wait('.card.you', 'How will the numbers come in?');
    assert.equal(await text('#toast'), `Saved. The team works from “${LONG}” now.`);
    assert.match(flat(await text('#flow')), new RegExp(`Real people chose ${LONG} `));

    await page.click('#tab-team');
    assert.match(flat(await text('#panel')), /The offer Once\. With little to lose real people decide, and with much you do\. Done /);
    const meeting = await meetingOf(page, 'What the offer says');
    assert.match(meeting, new RegExp(`“${LONG}” did it again with other people: 20 of 54 people said yes, nothing came in and it cost €4\\. The team works from it now\\.`));
    assert.match(meeting, /What people did The first time .*9 of 24 .*Once more, with other people .*11 of 30 .*What nobody was looking for “Two asked for the shopping list only”, with “Seven dinners, five minutes” What it taught them (?=.*Few people saw it, so luck can explain a part of it\.).*The one with fewer words did better, so leave things out first\./, 'what they learned, in any order: nobody can tell who said what');
    await plainWords(page, 'the meeting about it');
    await page.click('#made-2 > summary');
    assert.match(flat(await text('#made-2')), /Real people decided for it, in two goes: 20 of 54 people said yes, nothing came in and it cost €4\./);
    await shoot('the team');
    assert.deepEqual(problems, []);
  }));

  it('holds back what one of the team sees a danger in, until the owner lets it in, and lets the owner choose or stop', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h } = await risking({ danger: 'in short' });
    await opened(app, h);
    const card = async () => flat(await text('.sides')), t = h.tries.list({ open: true })[0], held = `held-${t.id}`, rest = `else-${t.id}`;
    assert.match(await card(), /^Show this version of the offer to real people Little can be lost with it, so nobody has to know beforehand what works\. .*1 version is held back Choose yourself, or stop$/);
    await page.click(`${at(held)} summary`);
    await page.click(`${at(rest)} summary`);
    assert.match(flat(await text(at(held))), new RegExp(`${SHORT} .*Somebody else’s loss .*One of the team sees this: Children with an allergy eat what the plan says\\. Show it to people anyway When you let one in and it goes wrong, you carry that loss\\.$`));
    await plainWords(page, 'one held back');
    await shoot('one held back');
    await page.click('[data-act=side-in]');
    await wait('.sides', 'Show these 2 versions of the offer to real people');
    assert.match(await card(), /You let this one in/);
    assert.equal(await page.locator(at(held)).count(), 0, 'nothing is held back any more');
    assert.match(await card(), /^Show these 2 versions of the offer to real people Much can be lost with the one you let in, so look at that first\. What people do decides, and most may fail\. When it goes wrong Children with an allergy eat what the plan says\. One of the team sees this\. The proposal itself says: .*Whose loss Yours One of the team doubts this\./, 'the danger comes first now');
    await shoot('the one that was let in');

    await page.click(`[data-act=side-leave][data-id=${t.id}] >> nth=0`);
    await wait('.sides', 'Show this version of the offer to real people');
    assert.equal(await page.locator('[data-act=side-leave]').count(), 0, 'the last one can’t be left out: then the owner stops');
    if (!await page.locator('[data-act=side-stop]').isVisible()) await page.click(`${at(rest)} summary`);
    await page.click('[data-act=side-stop]');
    await wait('#flow', 'Choose how the numbers come in');
    assert.match(flat(await text('#flow')), /You went on without The offer /);
    assert.match(await meetingOf(page, 'What the offer says'), /^Stopped What the offer says You stopped it\. The proposals .*Ask for others$/);
    await page.click(`[data-act=ask][data-id="afresh:${t.id}"]`);
    assert.equal(await focus(page), `afresh-${t.id}`);
    await shoot('ask for others');
    await page.click('[data-act=afresh]');
    assert.equal(await text('#toast'), 'Say what should be different, so the team can make others.');
    await page.fill(at(`afresh-${t.id}`), 'Write it for teachers');
    await page.click('[data-act=afresh]');
    await wait('#toast', 'Saved. The team makes others for “The offer”.');
    assert.deepEqual(problems, []);
  }));

  it('lets the owner stop and say what should be different, and the team makes others', () => using(undefined, {}, async app => {
    const { page, text, wait, problems } = app, { h } = await risking();
    await opened(app, h);
    const t = h.tries.list({ open: true })[0];
    await page.click(`${at(`else-${t.id}`)} summary`);
    await page.fill(at(`side-${t.id}-stop`), 'Write it for teachers');
    await page.click('[data-act=side-stop]');
    await wait('.sides', 'Show these 2 versions of the offer to real people');
    assert.match(await meetingOf(page, 'What the offer says', 1), /teachers/);
    await page.click('#tab-today');
    await page.click(`${at('else-try-2')} summary`);
    await page.click('[data-act=side-use] >> nth=0');
    await wait('.card.you', 'How will the numbers come in?');
    assert.match(flat(await text('#flow')), /You chose Seven dinners, five minutes/);
    assert.deepEqual(problems, []);
  }));

  it('puts new versions next to what is in use, which stays when none of them wins', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h } = await nextTo();
    await opened(app, h);
    const s = sides(page, h), card = async () => flat(await text('.sides')), ids = s.t.go.ids;
    assert.match(await card(), /Now What you use now Seven dinners, five minutes Show this to about as many people\. Without it nobody can tell whether a new one is better\./);
    await plainWords(page, 'next to what is in use');
    await shoot('next to what is in use');
    for (const id of ids) await s.fill(id, 20, 2);
    await page.click(SEE);
    assert.equal(await text('#toast'), 'Fill in how many people saw what you use now. Without that nobody can tell whether a new one is better.');
    assert.equal(await focus(page), `side-${s.t.id}-now-shown`);
    await s.fill('now', 20, 6);
    await page.click(SEE);
    await wait('.sides', 'What people did');
    assert.match(await card(), /^What people did (None of them wins|It doesn’t win)\. .*What you use now stays\. .*Do you want others\? Then say what should be different\. Is this what people did\?/);
    await shoot('none of them wins');
    await page.fill(at(`side-${s.t.id}-note`), 'Say what it costs first');
    await page.click(SAVE);
    await wait('.sides', 'of the offer to real people');
    assert.match(await text('#toast'), /^Saved\. The team makes others for “The offer”\.$/);
    assert.deepEqual(problems, []);
  }));

  it('adds both times together when nothing is in use yet', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h, now } = await risking();
    now.add(3 * DAY);
    const t = h.tries.list({ open: true })[0], [a, b] = [LONG, SHORT].map(x => t.versions.find(v => v.draft.title === x).id);
    h.tries.fill(OWNER, t.id, { [a]: { shown: 24, did: 9 }, [b]: { shown: 25, did: 2 } }, { done: true });
    await opened(app, h);
    const s = sides(page, h);
    await s.fill(a, 30, 3);
    await s.fill(b, 30, 4, { in: 12 });
    await page.click(SEE);
    await wait('.sides', 'What people did');
    const card = flat(await text('.sides'));
    assert.match(card, /Money came in, so what each one earned for everybody who saw it decides\.|did best over both times together\./);
    await plainWords(page, 'both times together');
    await page.click('[data-act=never-mind]');
    await page.fill(at(`side-${t.id}-${b}-in`), '');
    await page.click(SEE);
    await wait('.sides', `“${LONG}” did best over both times together.`);
    assert.match(flat(await text('.sides')), new RegExp(`This time it didn’t do better than “${SHORT}”, so part of the first time was luck\\. The team works from “${LONG}” from now on\\.`));
    assert.match(flat(await text('.sides')), /Both times together .*12 of 54 .*6 of 55/);
    await shoot('both times together');
    assert.deepEqual(problems, []);
  }));

  it('starts with what happens when it goes wrong once much can be lost, and leaves it to the owner', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h } = await risking({ muchToLose: ['sam', 'ana', 'ben', 'cas', 'dex'] });
    await opened(app, h);
    const card = async () => flat(await text('.card.you'));
    assert.match(await card(), /^Decide on the offer Much can be lost with this, so nobody tries it before you have decided\. .*When it goes wrong Families count on a dinner that isn’t there, and they don’t come back\. .*To undo it It can’t be undone\. .*Whose loss Your customers’ .*Why nothing smaller would show it: one family can’t show whether it still works for ten\. /);
    const [wrong, first] = await page.evaluate(() => [document.querySelector('.card.you .stake').offsetTop, document.querySelector('.card.you .paper, .card.you .parts, .card.you .items')?.offsetTop ?? Infinity]);
    assert.ok(wrong < first, 'what can go wrong comes before what it says');
    await plainWords(page, 'much to lose');
    await shoot('much to lose');
    assert.match(await meetingOf(page, 'What the offer says'), /The proposals .*Can’t be undone .*Your customers’ loss .*votes/);
    await page.click('#tab-today');
    await page.click('.card.you .primary');
    await wait('.card.you', 'How will the numbers come in?');
    assert.deepEqual(problems, []);
  }));

  it('starts a quick test of several versions when little can be lost with them', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h, ask, now } = await risking({ steps: ['test'] });
    typeIn(h);
    await run(h, ask);
    await opened(app, h);
    assert.match(flat(await text('.card.you')), /Little can be lost with this .*Costs no money/);
    await plainWords(page, 'a quick test');
    await shoot('a quick test');
    for (const id of h.tasks.list({ status: 'open' }).map(t => t.id)) await page.check(at(`task-${id}`));
    await page.click('[data-act=approve]');
    await wait('#flow', 'Day 1 of at most 14');
    assert.match(flat(await text('#panel')), /3 versions side by side: what people do decides, and the best one then goes once more\./);

    assert.deepEqual(problems, []);
  }));

  it('shows two of them to other people once the days are over, and the tests tell what people did both times', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h, ask, now } = await risking({ steps: ['test'] });
    typeIn(h);
    await run(h, ask);
    const e = h.store.all('experiment').at(-1), id = name => e.variants.find(v => v.name === name).id;
    h.approvals.decide(OWNER, todo(h).find(x => x.kind === 'approval').id, 'approve');
    await run(h, ask);
    const good = id('Guided week'), other = id('Price shown'), old = e.variants[0].id;
    days(h, now, 14, { [old]: [30, 3], [good]: [30, 6], [other]: [30, 2] });
    await opened(app, h);
    await wait('.card.you', 'Only');
    assert.match(flat(await text('.card.you')), new RegExp(`^Only “Guided week” goes on, next to version ${old} It did best in .*, and that can be luck\\. So show people only version ${old} and version ${good} now\\. Everybody is dealt out again, so that other people decide\\. The first time .*42 of 420 .*84 of 420`));
    await plainWords(page, 'only two go on');
    await shoot('only two go on');
    await page.click('[data-act=split-done]');
    await wait('#panel', 'goes once more');
    await page.click('#tab-tests');
    assert.match(flat(await text('#panel')), /The first time .*42 of 420 .*84 of 420 /);
    await shoot('the tests');
    assert.deepEqual(problems, []);
  }));

  it('asks a business that was made before what the owner can miss, quietly, and goes on without an answer', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h } = await risking({ canLose: null, tryHours: null });
    await opened(app, h);
    assert.match(flat(await text('.miss')), /^What can you afford to lose\? .*Until you fill this in, everything goes on as it did\.$/);
    await plainWords(page, 'the quiet question');
    await shoot('the quiet question');
    await page.click('[data-act=can-miss]');
    assert.equal(await text('#toast'), 'Fill in how much money you can miss in all. Nothing is 0.');
    assert.equal(await focus(page), 'miss-money');
    await page.fill('#miss-money', 'lots');
    await page.click('[data-act=can-miss]');
    assert.equal(await text('#toast'), 'Fill in an amount, like 200.');
    await page.click('[data-act=miss-later]');
    await wait('#toast', '');
    assert.equal(await page.locator('.miss').count(), 0, 'it doesn’t ask again');
    await page.click('#tab-plan');
    assert.match(flat(await text('.miss')), /^What can you afford to lose\?/, 'it is still there with the plan');
    await page.fill('#miss-money', '200');
    await page.fill('#miss-hours', '4');
    await page.click('[data-act=can-miss]');
    await wait('.miss', 'What you can still miss');
    assert.match(flat(await text('.miss')), /^What you can still miss €200 of the €200 for trying things out Nothing is gone\. One try may cost at most €20\. You have 4 hours a week for it\. Change it$/);
    assert.match(flat(await text('#panel')), /Trying things out/);
    await shoot('what is left to miss');
    await page.click('.miss [data-act=ask]');
    assert.equal(await focus(page), 'miss-money');
    await page.fill('#miss-money', '0');
    await page.click('[data-act=can-miss]');
    await wait('.miss', 'Trying things out may cost no money, so only what is free is tried.');
    assert.deepEqual(problems, []);
  }));

  it('tries ideas from the leverage map next to each other, each with its own measurement', () => using(undefined, {}, async app => {
    const { page, text, wait, shoot, problems } = app, { h } = await risking({ steps: ['leverage', 'test'] });
    await opened(app, h);
    const t = h.tries.list({ open: true })[0], f = (id, k) => at(`side-${t.id}-${id}-${k}`), [a, b] = t.go.ids;
    assert.match(flat(await text('.sides')), /^Try these \d ideas once /);
    await plainWords(page, 'ideas next to each other');
    await shoot('ideas next to each other');
    await page.fill(f(a, 'before'), '40');
    await page.click(SEE);
    assert.match(await text('#toast'), /^Fill in what you measured after the change, for “.+”\.$/);
    assert.equal(await focus(page), `side-${t.id}-${a}-after`);
    for (const id of t.go.ids) { const down = h.tries.version(t, id).draft.sheet.measure.better === 'less'; await page.fill(f(id, 'before'), '40'); await page.fill(f(id, 'after'), id === a ? (down ? '10' : '90') : '40'); await page.fill(f(id, 'minutes'), '20'); }
    assert.ok(b, 'more than one idea');
    await page.click(SEE);
    await wait('.sides', 'What you measured');
    assert.match(flat(await text('.sides')), / works\. .*It holds .*Not enough .*The team builds on it from here\. Is this what you measured\? /);
    await shoot('which idea works');
    await page.click(SAVE);
    await wait('.card.you', 'How will the numbers come in?');
    assert.deepEqual(problems, []);
  }));
});
