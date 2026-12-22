/* The app page in a real browser, the way its owner uses it: on a phone, from an idea to a test that is
   finished with real numbers, and through what can go wrong on the way. browser.js holds the stand-ins
   for Claude, the database and the viewer. Skipped where Playwright isn't installed.

   Every "shoot" checks that the page fits four widths and that each text can be read, in light and dark.
   APP_SHOTS=<folder> also saves those screens as pictures. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { open, agreedBusiness, shooter, noBrowser } from './browser.js';

/* Nothing an owner reads may look like code: no metric names, ids, comparisons or leaked values. */
const CODE = /\b[a-z]+_[a-z_]+\b|\b(?:exp|task|round|analysis|finding|growth)-\d+\b|\b(?:draft|remark|estimate)-[0-9a-f]{8}\b|[<>]=|\bbusiness:[A-Z]\d|paid\/trial|\bundefined\b|\bNaN\b|\[object|\bnull\b/;
async function plainWords(page, where) {
  const text = await page.locator('body').innerText();
  assert.doesNotMatch(text, CODE, `${where} reads like code`);
  return text;
}

/* Opens a page, runs the steps and closes it. On a failure the screen's text comes with it. */
async function using(faults, options, steps) {
  const app = await open(faults, options);
  try {
    await steps({ ...app, text: sel => app.page.locator(sel).innerText(), shoot: shooter(app.page), wait: (sel, hasText) => app.page.locator(sel, hasText ? { hasText } : {}).first().waitFor() });
  } catch (e) {
    const screen = await app.page.locator('body').innerText().catch(() => '(closed)');
    throw new Error(`${e.message}\n${(e.stack || '').split('\n').filter(l => l.includes('app-page.test.js')).join('\n')}\n\nOn the screen:\n${screen}\n\nConsole: ${app.problems.join('\n')}`);
  } finally {
    await app.close();
  }
}

const cell = (day, version, field) => `[id="n|${day}|exp-1|${version}|${field}"]`;
const today = page => page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
const speed = (page, ms) => page.evaluate(x => { window.__delay = x; }, ms);

describe('the app page', { concurrency: 3, skip: noBrowser }, () => {
  it('leads someone with only an idea to a running test: the plan, the team, the yes and the first numbers', () => using(undefined, {}, async ({ page, url, stored, problems, text, shoot, wait }) => {
    await page.goto(url);
    await wait('#list', 'None yet');
    await shoot('home');
    await page.click('#start');
    await wait('#toast', 'Describe your idea first');
    await page.click('#idea-1');
    assert.equal(await page.inputValue('#idea'), 'Bookkeeping help for freelancers');

    /* The interview: what to do about Claude's permission question shows until Claude answers. */
    await page.fill('#idea', 'A weekly meal-planning app for busy families. A free trial, then €6 a month.');
    await speed(page, 300);
    await page.click('#start');
    await wait('#permission', 'choose Allow');
    await wait('#b-answer-0', 'Busy families, a monthly subscription');
    assert.equal(await page.locator('#permission').count(), 0);
    assert.match(await text('#draft'), /The plan so far\s*1 of 5 settled/);
    assert.equal(await page.locator('#b-agree').count(), 0, 'an unfinished plan can’t be agreed on');
    await plainWords(page, 'the first question');
    await shoot('question');

    /* Claude is busy once: the tapped answer isn't lost. */
    await page.evaluate(() => { window.__failNext = true; window.__delay = 20; });
    await page.click('#b-answer-0');
    await wait('#chat', 'Claude is busy');
    await page.click('#b-retry-talk');
    await wait('#agree-card', 'The plan is complete');
    assert.equal(await page.locator('#chat .msg.owner').count(), 2);
    assert.match(await text('#draft'), /People who pay stay glad they did\.\s*Refunds: at most 5 for every 100 paying customers/);
    assert.match(await text('#draft'), /More paying customers for every 100 trials/);
    assert.match(await text('#agree-card'), /about 30 questions to Claude/);
    await plainWords(page, 'the plan');
    await shoot('plan');

    /* Agreeing starts the team. Stop stops it, and what is done stays. */
    await speed(page, 250);
    await page.click('#b-agree');
    await wait('#now-title', 'What to test first');
    await wait('.stages .now', 'Vote');
    await wait('#flow .now', /^\s*Team at work\s*What to test first\s*$/);
    assert.equal(await page.locator('#flow .crew.busy .face').count(), 3, 'the whole team is on it');
    await shoot('working');
    await page.click('#b-stop');
    await wait('#b-go');
    assert.match(await text('#flow .now'), /^Ready to go on\s*What to test first$/);
    assert.match(await text('#panel'), /The team can go on\s*Next: what to test first/);
    assert.equal(await page.evaluate(() => window.__most) <= 2, true, 'never more than two questions at once');
    await speed(page, 5);
    await page.click('#b-go');
    await wait('h2', 'How will the numbers come in?');
    await page.waitForFunction(() => document.getElementById('where').textContent !== 'The team is working'); /* the question shows while the team finishes its last step */
    assert.match(await text('#where'), /^Waits for you: how will the numbers come in\?$/);
    assert.match(await text('#tab-today'), /^Today\s*1\s*waiting for you$/);
    /* On a phone the flow is wider than the screen: where the business is, is in the middle. */
    assert.match(await text('#flow .now'), /^Your turn\s*Choose how the numbers come in$/);
    const [left, right] = await page.evaluate(() => { const r = document.querySelector('#flow .now').getBoundingClientRect(); return [r.left, window.innerWidth - r.right]; });
    assert.ok(left > 0 && Math.abs(left - right) <= 2, `the station now is in the middle: ${left} and ${right}`);
    await plainWords(page, 'the question about numbers');

    /* The meetings show what was proposed, the votes and what was said, never who. */
    await page.click('#tab-team');
    const meeting = await text('#at-round-2');
    assert.match(meeting, /Decided\s*Which test to run next\s*A guided first week[\s\S]*9 votes[\s\S]*What they expect[\s\S]*20 to 45 in 100, then 33[\s\S]*What they said\s[\s\S]*Refunds must stay under 5%/);
    assert.doesNotMatch(meeting, /\b(ana|ben|cas)\b/i);
    assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('#panel .face').length, document.querySelectorAll('[id^=at-round] .face').length]), [3, 0], 'the faces show the team, never who said what');
    assert.match(await text('#panel'), /^3 agents\s*Your budget of €150 a day pays for 3 agents[^\n]*\s*Nobody is in charge[^\n]*\s*Ana\s*Ben\s*Cas\s*Their meetings/);
    await plainWords(page, 'the team');
    await shoot('team');

    /* Typing the numbers in is one tap; then the team asks for a yes. */
    await page.click('#tab-today');
    await page.click('#b-type-in');
    await wait('h2', 'Start “A guided first week”?');
    await plainWords(page, 'the question to start');

    /* The building instructions can be copied, also where the browser refuses. */
    await page.click('#b-copy-brief-exp-1');
    await wait('#toast', 'Copied');
    assert.match(await page.evaluate(() => window.__copied), /Version B: Guided week[\s\S]*async function versionFor\(id\)/);
    await page.evaluate(() => { window.__noCopy = true; });
    await page.click('#b-copy-brief-exp-1');
    await wait('#copy-box[open]');
    assert.match(await page.inputValue('#copy-text'), /versionFor/);
    await page.click('#copy-box button');

    /* Ticking work off can be undone. */
    await page.check('#task-task-1');
    await wait('#story', 'You finished “Build the guided first week”');
    await page.uncheck('#task-task-1');
    await wait('#story', '“Build the guided first week” is open again');

    /* Asking for a change needs a reason, and the team works on it by itself. */
    await page.click('[id="b-ask-change:exp-1"]');
    await page.click('[data-act=send-back]');
    await wait('#toast', 'Say what should be different');
    await page.fill('#change-exp-1', 'Show the price from the start.');
    await page.click('[data-act=send-back]');
    await wait('blockquote', '€6 a month after the 14-day trial');
    await wait('[id="b-ask-start:exp-1"]');
    await shoot('approval');

    /* Starting with work open asks once. */
    await page.click('[id="b-ask-start:exp-1"]');
    await wait('#panel', '2 things on the list aren’t ticked off yet. Is everything ready?');
    await page.click('[data-act=approve]');
    await wait('h2', '“A guided first week” is running');

    /* What is behind the business in its flow leads to its place. */
    assert.match(await text('#flow'), /^Agreed\s*The plan\s*The team chose\s*A guided first week\s*You said yes\s*Started today\s*Running\s*Day 1 of about 18\s*The numbers\s*Decide which one wins$/);
    await page.click('#b-flow-meet');
    await wait('#tab-tests[aria-selected=true]');
    assert.equal(await page.locator('#flow').isVisible(), false, 'the flow is on the first tab only');
    await page.click('#tab-today');
    await page.click('#b-flow-plan');
    await wait('#panel', 'Must always be true');
    await page.click('#tab-today');

    /* The numbers for a day: a likely slip is asked about, and the profit shows beside the name. */
    const day = await today(page);
    await page.click('[data-act=fill]');
    await wait('#day-form h2', 'Numbers for today');
    const values = { trial: ['1200', '11'], paid: ['1', '2'], '@in': ['6', '12,00'] };
    for (const [field, [a, b]] of Object.entries(values)) { await page.fill(cell(day, 'A', field), a); await page.fill(cell(day, 'B', field), b); }
    await page.locator(cell(day, 'A', 'trial')).press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), `n|${day}|exp-1|B|trial`, 'Enter goes on, and never saves half a day');
    await page.click('[data-act=save-day]');
    await wait('#day-form', '1,200 trials for version A in one day is far more than the 50 the team expected.');
    await page.fill(cell(day, 'A', 'trial'), '12');
    assert.equal(await page.locator('#day-form', { hasText: 'far more' }).count(), 0, 'the question goes when the number changes');
    await page.click('[data-act=save-day]');
    await wait('#day-form .good', 'Saved the numbers for today.');
    assert.match(await text('#profit'), /€18\s*profit in 4 weeks/);
    assert.equal(await page.inputValue(cell(day, 'B', '@in')), '12');
    await plainWords(page, 'the numbers');
    await shoot('numbers');

    /* The test, and who sees which version. */
    await page.click('#tab-tests');
    assert.match(await text('#at-exp-1'), /Running\s*A guided first week[\s\S]*12 of 882 trials[\s\S]*11 of 882 trials/);
    assert.match(await text('#panel'), /What the team thinks[\s\S]*Where a few could decide: one picky eater decides what the whole family plans\./);
    await page.click('#who-exp-1 summary');
    await page.fill('#person-exp-1', 'sam@example.com');
    await page.press('#person-exp-1', 'Enter');
    await wait('#who-exp-1 [role=status]', /sam@example\.com sees version [AB]\./);
    await plainWords(page, 'the tests');
    await shoot('tests');

    /* The plan, and a pause for everything. */
    await page.click('#tab-plan');
    await shoot('plan-agreed');
    await page.click('#b-pause');
    assert.equal(await text('#where'), 'Everything is paused');
    await page.click('#b-go-on');
    assert.match(await text('#where'), /“A guided first week” is running, day 1 of about 18/);

    /* Back leads to the list, and a reload comes back to the same business. */
    await wait('#saved', /^Saved$/);
    await page.reload();
    await wait('#tab-plan[aria-selected=true]');
    await page.click('#back');
    await wait('#list', /^\s*Running\s*Weekly meal planner\s*“A guided first week” is running\s*€18 profit in 4 weeks\s*Saved today, \d\d:\d\d\s*Open\s*$/);
    assert.equal(await page.evaluate(() => document.querySelector('#home').firstElementChild.id), 'mine', 'a returning owner sees the businesses first');
    await shoot('home-again');

    /* What an earlier version of the page saved has no turn and no team yet: its card starts with the name. */
    for (const [path, saved] of stored) if (!path.includes('/chunks/')) { const { turn, team, ...earlier } = JSON.parse(saved); assert.deepEqual([turn, team], ['live', 3]); stored.set(path, JSON.stringify(earlier)); }
    await page.reload();
    await wait('#list', /^\s*Weekly meal planner\s*“A guided first week” is running\s*€18 profit in 4 weeks/);
    assert.equal(await page.locator('.biz-card .top').count(), 0);
    await page.click('[data-act=open]');
    await wait('h2', '“A guided first week” is running');
    await page.goBack();
    await wait('#list [data-act=open]');
    await page.goForward();
    await wait('#tabs');
    assert.ok([...stored.keys()].some(k => k.startsWith('data/users/viewer-1/') && k.includes('/chunks/')), 'saved in the viewer’s private space');

    /* Deleting asks first, then removes every document. */
    await page.click('#tab-plan');
    await page.click('#b-ask-delete');
    await wait('#panel', 'Delete this business?');
    await page.click('#b-delete');
    await wait('#list', 'None yet');
    assert.equal(stored.size, 0);
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('goes on day after day until the numbers decide, and the team picks what comes next', () => using(undefined, {}, async ({ page, url, problems, text, shoot, wait }) => {
    const at = async iso => { await page.clock.setFixedTime(new Date(iso)); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); };
    await page.clock.setFixedTime(new Date('2027-03-01T18:00:00+01:00'));
    await agreedBusiness(page, url);
    await speed(page, 2);
    await page.click('#b-type-in', { timeout: 20000 });
    await page.click('[id="b-ask-start:exp-1"]', { timeout: 20000 });
    await page.click('[data-act=approve]');
    await wait('h2', '“A guided first week” is running');

    /* Four days later the missing days wait, the oldest first. */
    await at('2027-03-05T09:00:00+01:00');
    await wait('#panel', 'Numbers are missing for 4 days.');
    assert.match(await text('#tab-today'), /^Today\s*1\s*waiting for you$/);
    assert.match(await text('#flow .now'), /^Your turn\s*Day 4 of about 18$/);
    await page.click('[data-act=fill]');
    const fill = async (day, a, b) => {
      for (const [version, [trial, paid, money]] of [['A', a], ['B', b]]) {
        await page.fill(cell(day, version, 'trial'), String(trial));
        await page.fill(cell(day, version, 'paid'), String(paid));
        await page.fill(cell(day, version, '@in'), String(money));
      }
      await page.fill(`[id="n|${day}|rest||cost"]`, '20');
      await page.click('[data-act=save-day]');
    };
    await wait('#day-form h2', /Numbers for Mon,? 1 Mar/);
    await fill('2027-03-01', [240, 19, 114], [240, 40, 240]);
    await wait('#day-form .good', 'Now the next one.');
    await wait('#day-form h2', /Numbers for Tue,? 2 Mar/);
    await shoot('missing-days');
    await fill('2027-03-02', [240, 20, 120], [240, 38, 228]);
    await wait('#day-form h2', /Numbers for Wed,? 3 Mar/);
    /* More people paid than came: refused in words, and nothing typed is lost. */
    await fill('2027-03-03', [2, 500, 3000], [240, 41, 246]);
    await wait('#day-form [role=alert]', 'Version A would have more');
    assert.equal(await page.inputValue(cell('2027-03-03', 'B', 'paid')), '41');
    await fill('2027-03-03', [240, 18, 108], [240, 41, 246]);
    await wait('#day-form h2', 'Numbers for yesterday');

    /* The last numbers finish the test, so the page asks to look once more; then the team goes on. */
    await fill('2027-03-04', [240, 21, 126], [240, 39, 234]);
    await wait('#day-form', 'These numbers finish “A guided first week”. Look at them once more');
    await page.click('[data-act=save-day][data-sure=yes]');
    await wait('#toast', '“A guided first week” is finished.');
    await wait('[id="b-ask-start:exp-2"]');
    await wait('#story', /“A guided first week” is finished\s*Version B won/);

    /* Every customer gets the winner now, and whoever built the test hears how. */
    assert.match(await text('#where'), /^Waits for you: show everyone version B$/);
    assert.match(await text('#panel'), /^Show everyone version B\s*“A guided first week” is finished\. Version B won: 16\.\d+ paying customers for every 100 trials, against 8\.\d+ for version A\.[^\n]* From now on everyone gets “Guided week”, and the test can be taken out\./);
    assert.match(await text('#flow .now'), /^Your turn\s*Version B for everyone$/);
    assert.equal(await page.locator('#flow .crew.happy').count(), 1, 'the team is glad about it');
    await shoot('after');
    await page.click('#b-copy-after-exp-1');
    await wait('#toast', 'Copied');
    assert.match(await page.evaluate(() => window.__copied), /Take out version A \(Control\), and the code that chose a version for each person/);
    await page.click('#b-shown-exp-1');
    await wait('#story', 'Everyone gets version B of “A guided first week” now');
    assert.match(await text('#where'), /^Waits for you: start “A guided first week”\?$/);
    await plainWords(page, 'the next question');
    await page.click('#tab-tests');
    assert.match(await text('#at-exp-1'), /From then on everyone gets version B, “Guided week”\./);
    assert.match(await text('#at-exp-1'), /Version B won\s*A guided first week\s*Version B won: 16\.\d+ paying customers for every 100 trials, against 8\.\d+ for version A\. Profit for every 100 trials/);
    await shoot('result');

    /* What the money did, and a day changed afterwards. */
    await page.click('#tab-numbers');
    assert.match(await text('#panel'), /Came in\s*€1,416\s*Went out\s*€80\s*Profit\s*€1,336/);
    assert.match(await text('.weeks'), /1 Mar to 7 Mar|\d+ \w+ to \d+ \w+\s*€1,336/);
    await page.locator('.days button', { hasText: /Mon,? 1 Mar/ }).click();
    assert.equal(await page.inputValue('[id="n|2027-03-01|rest||cost"]'), '20');
    await wait('#day-form', 'What you filled in for “A guided first week” stays as it is, because the result depends on it.');
    await page.fill('[id="n|2027-03-01|rest||cost"]', '50');
    await page.click('[data-act=save-day]');
    await wait('#profit', '€1,306');

    /* A file from somewhere else, with a slip in it first. */
    await page.click('#file-box summary');
    await page.fill('#import-from', 'Web shop');
    await page.fill('#import-text', 'at;metric;value;currency\n2027-03-04;payment;x;EUR');
    await page.click('#b-import');
    await wait('#file-box [role=alert]');
    await page.fill('#import-text', 'at;metric;value;currency\n2027-03-04;payment;12,50;EUR');
    await page.click('#b-import');
    await wait('#file-box .good', 'Brought in 1 row.');
    await wait('#profit', '€1,318.50');
    await plainWords(page, 'the numbers');
    await shoot('money');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));

  it('keeps what is typed and saved when something goes wrong', () => using(undefined, { width: 1280, height: 900 }, async ({ page, url, db, text, wait, another }) => {
    /* The viewer doesn't allow Claude: say what to do, and offer nothing that can't work. */
    await page.goto(url);
    await wait('#list', 'None yet');
    await page.evaluate(() => { window.__deny = true; });
    await page.fill('#idea', 'Bike repairs at home.');
    await page.click('#start');
    await wait('#chat .card', 'open it again, and choose Allow');
    assert.equal(await page.locator('#b-retry-talk').count(), 0);
    await wait('#saved', /^Saved$/);
    await page.reload();
    await wait('#chat', 'Claude hasn’t answered this yet.');
    await page.click('#b-retry-talk');
    await wait('#b-answer-any');

    /* A new version of the page: an answer being typed comes back. */
    await page.fill('#say', 'Families, and they pay per');
    db.hot = await page.evaluate(() => { const was = JSON.stringify(window.__snapshot()); localStorage.clear(); window.dispatchEvent = () => true; return was; });
    await page.reload();
    await wait('#b-answer-any');
    assert.equal(await page.inputValue('#say'), 'Families, and they pay per');
    /* And when a phone unloads the page in the background, too. */
    await page.fill('#say', 'Families, and they pay per month');
    await page.reload();
    await wait('#b-answer-any');
    assert.equal(await page.inputValue('#say'), 'Families, and they pay per month');

    /* Saving fails: it says so, the business stays in the page, and saving again works. */
    db.down = true;
    await page.press('#say', 'Enter');
    await wait('#notice', 'Saving didn’t work.');
    await wait('#agree-card');
    await page.click('#back');
    await wait('#list', 'Only on this page: not saved');
    await page.click('[data-act=open]');
    await wait('#agree-card');
    db.down = false;
    await page.click('#notice-do');
    await wait('#saved', /^Saved$/);
    assert.equal(await page.locator('#notice').isVisible(), false);

    /* Another device was first: nothing is overwritten, and the newest version is one tap away. */
    const other = await another();
    await other.goto(page.url());
    await other.locator('#agree-card').waitFor();
    await other.evaluate(() => { window.__delay = 2; });
    await other.click('#b-agree');
    await other.locator('#b-type-in').waitFor({ timeout: 20000 });
    await other.locator('#saved', { hasText: /^Saved$/ }).waitFor();
    await page.fill('#say', 'Cancelling takes one click.');
    await page.click('#send');
    await wait('#notice', 'changed in another tab or on another device');
    await page.click('#notice-do');
    await wait('h2', 'How will the numbers come in?');
    assert.match(await text('#tab-today'), /^Today\s*1\s*waiting for you$/);
  }));

  it('fits a team of twelve and texts as long as Claude writes them, and never asks Claude too much at once', () => using({ budget: 600, wordy: true, uiKit: true, wait: 14 }, {}, async ({ page, url, problems, text, shoot, wait }) => {
    await agreedBusiness(page, url);
    await speed(page, 1);
    await page.locator('#b-type-in').waitFor({ timeout: 40000 });
    assert.ok(await page.evaluate(() => window.__asked) > 120, 'two meetings of twelve');
    assert.ok(await page.evaluate(() => window.__most) <= 2, 'two questions at a time');
    await page.click('#tab-team');
    assert.match(await text('#panel'), /^12 agents\s[\s\S]*\sAna\s*Ben\s*Cas\s*Dex\s*Eli\s*Fay\s*Gus\s*Hal\s*Ivy\s*Jon\s*Kai\s*Lou\s*Their meetings/);
    await page.locator('[id="why-round-2-0"] summary').click();
    await plainWords(page, 'a meeting of twelve');
    await shoot('long-team');
    await page.click('#tab-today');
    await page.click('#b-type-in');
    await wait('[id="b-ask-start:exp-1"]');
    await shoot('long-approval');
    await page.click('[id="b-ask-start:exp-1"]');
    await wait('#panel', 'So it takes about 32 days in all.');
    await page.click('[data-act=approve]');
    await wait('#toast', /^Started\. The first people count on \w{3},? \d+ \w{3}\.$/);
    assert.match(await text('#flow .now'), /^\+7\s*Running\s*Day 1 of about 32$/, 'a big team shows five faces and how many more');
    assert.match(await text('#panel'), /The first people count on \w{3},? \d+ \w{3}, 14 days after they started: only then it’s clear what they do\. Until then there’s nothing to fill in for this test\./);
    await page.click('#tab-numbers');
    await wait('#day-form', /has nothing to fill in for this day\. People count 14 days after they started, the first ones on \w{3},? \d+ \w{3}\./);
    await plainWords(page, 'waiting for the free trials to end');
    await shoot('long-numbers');
    await page.click('#tab-tests');
    await plainWords(page, 'a long test');
    await shoot('long-tests');
    await page.click('#tab-plan');
    await shoot('long-plan');
    assert.deepEqual(problems, []);
  }));

  it('works without a place to save, and says so', () => using(undefined, { without: ['db'] }, async ({ page, url, problems, wait }) => {
    await agreedBusiness(page, url);
    await wait('#notice', 'can’t be saved in this view');
    await page.click('#back');
    await wait('#list', 'Only on this page: not saved');
    await page.click('[data-act=open]');
    await wait('#tabs');
    assert.deepEqual(problems, []);
  }));

  it('lets the owner decide when the team can’t agree, and shows what pages are built with', () => using({ passAnalysis: 2, uiKit: true, budget: 250 }, { width: 1280, height: 900 }, async ({ page, url, problems, text, shoot, wait }) => {
    await agreedBusiness(page, url);
    await speed(page, 2);
    await page.locator('h2', { hasText: 'The team couldn’t agree' }).waitFor({ timeout: 20000 });
    assert.match(await text('#panel'), /They met 2 times about “what to test first” and didn’t go ahead\./);
    await plainWords(page, 'the stuck team');
    await shoot('stuck');
    await page.click('#tab-team');
    assert.match(await text('#panel'), /^5 agents\s*Your budget of €250 a day pays for 5 agents, one for every €50\.[\s\S]*Ana\s*Ben\s*Cas\s*Dex\s*Eli\s*Their meetings/);
    assert.equal((await page.locator('#panel').innerText()).match(/No decision/g).length, 2);
    await page.click('#tab-today');
    await page.click('[data-act=retry-work]');
    await page.locator('#b-type-in').waitFor({ timeout: 20000 });
    await page.click('#tab-plan');
    assert.match(await text('#panel'), /Pages are built with shadcn\/ui, Sonner and Lucide\. Animated effects come from Magic UI, at most 1 on a page\./);
    await page.click('#tab-tests');
    assert.equal((await text('#at-exp-1')).match(/Built with shadcn\/ui and Sonner/g).length, 2, 'each version says what it is built with');
    await shoot('kit');
    assert.deepEqual(problems, [], 'no errors in the console');
  }));
});
