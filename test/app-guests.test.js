/* Agents from outside in the page, the way an owner adds one on a phone: one that lives in another app, whose
   questions they pass on, and one that works by itself from its own instructions. Skipped where Playwright
   isn't installed. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, plannedBusiness, agreedBusiness, noBrowser } from './browser.js';
import { fakeClaude } from './fake-claude.js';

const other = fakeClaude();
const chat = async question => {
  const code = /Put "answers": "([^"]+)" first/.exec(question)[1];
  return `Here is my answer:\n\`\`\`json\n${JSON.stringify({ answers: code, ...await other(question) }, null, 2)}\n\`\`\``;
};
const ADD = '[data-act="ask"][data-id="outside:new"]', SAVE = '[data-act="save-guest"]', BOX = '.pass textarea', HAND = '[data-act="hand-in"]';
const way = (how, id = 'new') => `[id="b-ask-outside:${id}:${how}"]`;
const copied = page => page.evaluate(() => window.__copied);
const focused = page => page.evaluate(() => document.activeElement && document.activeElement.id);
const idle = page => page.waitForFunction(() => document.getElementById('where').textContent !== 'The team is working');

describe('agents from outside in the page', { concurrency: 2, skip: noBrowser }, () => {
  it('adds one that lives in another app, and passes its questions on', () => using(undefined, {}, async ({ page, url, db, stored, problems, text, shoot, wait }) => {
    await plannedBusiness(page, url);
    await speed(page, 250);
    await page.click('#b-agree');
    await wait('.stages .now');
    await page.click('#b-stop');
    await wait('#b-go');

    /* The form: first how it takes part, and then what that needs. */
    await page.click('#tab-team');
    await page.click(ADD);
    assert.equal(await focused(page), 'b-ask-outside:new:hand');
    assert.equal(await page.locator(`${SAVE}, ${ADD}`).count(), 0);
    await shoot('guest-choose');
    await page.click(way('hand'));
    assert.equal(await focused(page), 'out-new-name');
    assert.equal(await page.getAttribute(way('hand'), 'aria-pressed'), 'true');
    assert.match(await text('#add-guest'), /The company behind that app gets to see them\.\s*Your team stays 3 agents, because that is what your budget pays for\. Cas makes room/);
    await shoot('guest-hand');
    await page.click(SAVE);
    await wait('#toast', 'Give your agent a name.');
    assert.equal(await focused(page), 'out-new-name');
    await page.fill('#out-new-name', 'Max');
    await page.fill('#out-new-link', 'my own bot');
    await page.click(SAVE);
    await wait('#toast', 'web address');
    assert.equal(await focused(page), 'out-new-link');
    await page.fill('#out-new-link', 'chatgpt.com/g/g-max');
    await page.click(SAVE);
    await wait('#toast', 'Max is on the team, and Cas makes room. Its first question waits for you under Today.');
    assert.match(await text('.us'), /^3 agents\s[\s\S]*Cas waits for a place on the team\.[\s\S]*Ana\s*Ben\s*Max\s*ChatGPT\s*Add an agent from outside$/);
    assert.match(await text('#at-max'), /^Max\s*Has a question\s*It lives in ChatGPT\. You pass its questions on\.\s*See its question\s*Change\s*Take it off the team$/);
    assert.equal(await page.locator('.us .face use[href^="#g-"]').count(), 1, 'it has a look of its own');
    await plainWords(page, 'the team with an agent from outside');
    await shoot('guest-team');

    /* Its question, in three steps. The question itself is only copied: it is written for an agent. */
    await page.click('[data-act="see"][data-id="max"]');
    await speed(page, 5);
    await page.click('#b-go');
    await idle(page);
    assert.equal(await text('#where'), 'Waits for you: a question for Max');
    assert.match(await text('#flow .now'), /^Your turn\s*What to test first$/);
    assert.match(await text('.pass'), /^A question for Max\s*The team is meeting about “what to test first”\. Max writes its own proposal, without seeing the others’\./);
    assert.equal(await page.getAttribute('.pass a.btn', 'href'), 'https://chatgpt.com/g/g-max');
    assert.equal(await page.locator('#flow .crew .face').count(), 3);
    await plainWords(page, 'the question for Max');
    await shoot('guest-question');
    await page.click(HAND);
    await wait('#toast', 'Paste the answer first.');
    await page.click('[data-act="copy-question"]');
    await wait('#toast', 'Copied. Now paste it in ChatGPT.');
    const question = await copied(page);
    assert.match(question, /^You are Max, one of 3 AI agents/);
    assert.equal(await text('[data-act="copy-question"]'), 'Copy the question again');
    assert.equal(await page.locator('.pass a.btn.primary').count(), 1, 'the next thing to do stands out');

    /* The page loads again, as a new version or because the phone put it away: what was pasted is still there. */
    await page.fill(BOX, 'I think it is a fine idea.');
    db.hot = JSON.stringify(await page.evaluate(() => window.__snapshot()));
    await page.reload();
    await wait('.pass');
    assert.equal(await page.inputValue(BOX), 'I think it is a fine idea.');
    assert.equal(await text('[data-act="copy-question"]'), 'Copy the question again');
    await speed(page, 5);

    /* An answer the team can't use: the owner sends the reason, and nothing was used. */
    await page.click(HAND);
    await wait('.pass [role=alert]', 'The harness says: “It isn’t in the form that the team can read, or a part of it is missing.”');
    assert.equal(await focused(page), 'b-copy-again-round-1:max:draft');
    assert.equal(await page.inputValue(BOX), '');
    await plainWords(page, 'a refused answer');
    await shoot('guest-refused');
    await page.click('[data-act="copy-again"]');
    await wait('#toast', 'Copied. Now paste it in ChatGPT.');
    assert.match(await copied(page), /^Your answer couldn’t be used: There is no JSON object[\s\S]*"answers": "round-1-draft-max" first/);
    await page.fill(BOX, await chat(question));
    await page.click(HAND);
    await wait('#toast', 'Max’s part is in.');

    /* The team goes on by itself, up to its next question. The answer to the last one doesn't fit there. */
    await wait('.pass .head p', 'Max estimates how likely the proposals are to work.');
    await idle(page);
    await page.fill(BOX, await chat(question));
    await page.click(HAND);
    await wait('#toast', 'This answers another question. Copy the question for Max here, and paste what it says to that one.');
    assert.equal(await page.locator('.pass [role=alert]').count(), 0);
    assert.match(await page.inputValue(BOX), /round-1-draft-max/, 'what was pasted stays, to look at');
    await page.click('[data-act="copy-question"]');
    await page.waitForFunction(() => /Task: round 1\./.test(window.__copied));
    await page.fill(BOX, await chat(await copied(page)));
    await page.click(HAND);
    await wait('.pass .head p', 'Max reads what the others found, says what it thinks, and estimates again.');
    await idle(page);

    /* No time for the rest: the team goes on without it, and asks it again in the next meeting. */
    await page.click('[data-act="go-without"]');
    await wait('#toast', 'The team goes on without Max. It takes part again in the next meeting.');
    await wait('.pass .head p', 'which test to run next');
    await page.click('#tab-team');
    await page.click('#at-round-1 summary');
    assert.match(await text('#at-round-1'), /The team went on without Max\./);
    assert.deepEqual(problems, []);

    /* The list of businesses shows who is on the team, also those from outside. */
    await page.click('#back');
    await wait('#list .face');
    assert.deepEqual(await page.locator('#list .crew use').evaluateAll(all => all.map(u => u.getAttribute('href').slice(0, 2))), ['#f', '#f', '#g']);
    const [saved] = [...stored].filter(([k]) => /business/.test(k) && k.split('/').length === 4 || JSON.parse(stored.get(k)).kind === 'business').map(([, v]) => JSON.parse(v));
    assert.deepEqual([saved.team, saved.guests], [3, 1]);

    /* One that works by itself joins a meeting that is still at its proposals. */
    await page.click('[data-act="open"]');
    await wait('.pass .head p', 'which test to run next');
    await page.click('#tab-team');
    await page.click(ADD);
    await page.click(way('instructions'));
    await page.fill('#out-new-name', 'Coach');
    await page.fill('#out-new-text', 'You are a sales coach.');
    await page.click(SAVE);
    await wait('#toast', 'Coach is on the team, and Ben makes room. It joins the meeting that is going on.');
    await page.click('#tab-today');
    await wait('.pass');
    await page.fill(BOX, await (async () => { await page.click('[data-act="copy-question"]'); return chat(await copied(page)); })());
    await page.click(HAND);
    await wait('#toast', 'Max’s part is in.');
    await idle(page);
    await page.click('#tab-team');
    assert.match(await text('#at-coach'), /^Coach\s*On the team/);
    assert.deepEqual(problems, []);
  }));

  it('adds one with its own instructions, which works by itself, and changes it or takes it off the team', () => using(undefined, { width: 1280, height: 900 }, async ({ page, url, problems, text, shoot, wait }) => {
    await agreedBusiness(page, url);
    await speed(page, 5);
    await wait('h2', 'How will the numbers come in?');
    await idle(page);
    await page.click('#tab-team');
    await page.click(ADD);
    await page.click(way('instructions'));
    await shoot('guest-instructions');
    await page.click(SAVE);
    await wait('#toast', 'Give your agent a name.');
    await page.fill('#out-new-name', 'Coach');
    await page.click(SAVE);
    await wait('#toast', 'needs the instructions it was made with');
    assert.equal(await focused(page), 'out-new-text');

    /* What was typed stays when the owner looks at the other way in between. */
    await page.fill('#out-new-text', 'You are a sales coach. Look at every plan as someone who has to pay for it.');
    await page.click(way('hand'));
    assert.equal(await page.inputValue('#out-new-name'), 'Coach');
    await page.click(way('instructions'));
    assert.match(await page.inputValue('#out-new-text'), /^You are a sales coach/);
    await page.click(SAVE);
    await wait('#toast', 'Coach is on the team, and Cas makes room. It takes part from the next meeting on.');
    assert.match(await text('#at-coach'), /^Coach\s*On the team\s*It works here by itself, from its own instructions\.\s*Change\s*Take it off the team$/);
    assert.match(await text('.faces'), /Ana\s*Ben\s*Coach\s*from outside/);

    /* A name that is taken, also by an agent that is off the team. */
    await page.click(ADD);
    await page.click(way('hand'));
    assert.equal(await page.inputValue('#out-new-name'), '', 'the form is empty again');
    await page.fill('#out-new-name', 'ben');
    await page.click(SAVE);
    await wait('#toast', 'There is already an agent called ben. Choose another name.');
    await page.click('#b-never-mind');
    assert.equal(await page.locator('#add-guest').count(), 0);

    /* Changing it starts from what it is. */
    await page.click('[data-act="change-guest"][data-id="coach"]');
    assert.equal(await page.inputValue('#out-coach-name'), 'Coach');
    assert.match(await page.inputValue('#out-coach-text'), /^You are a sales coach/);
    await shoot('guest-change');
    await page.click(way('hand', 'coach'));
    await page.selectOption('#out-coach-app', 'Gemini');
    await page.fill('#out-coach-name', 'Gem');
    await page.click(SAVE);
    await wait('#toast', 'Saved.');
    assert.match(await text('#at-coach'), /^Gem\s*On the team\s*It lives in Gemini\. You pass its questions on\./);

    await page.click('[data-act="guest-off"]');
    await wait('#toast', 'Gem is off the team. You can bring it back at any time.');
    assert.match(await text('.faces'), /^Ana\s*Ben\s*Cas$/);
    assert.match(await text('#at-coach'), /Off the team[\s\S]*Bring it back$/);
    await page.click('[data-act="guest-back"]');
    await wait('#toast', 'Gem is on the team again.');
    assert.match(await text('.faces'), /Ana\s*Ben\s*Gem\s*Gemini/);
    await page.click('#tab-today');
    await page.click('[data-act="more"][data-id="story"]');
    assert.match(await text('#story'), /You brought Gem back[\s\S]*You took Gem off the team[\s\S]*You changed how Gem takes part[\s\S]*You added Gem, an agent from outside/);
    await plainWords(page, 'the story of an agent from outside');
    await page.click('#tab-team');
    await page.click('#log-box summary, summary:has-text("The full log")');
    assert.match(await text('.log'), /Gem/);
    assert.deepEqual(problems, []);
  }));

  it('shows the question to copy by hand where the browser refuses to copy', () => using(undefined, {}, async ({ page, url, text, wait }) => {
    await plannedBusiness(page, url);
    await speed(page, 250);
    await page.click('#b-agree');
    await wait('.stages .now');
    await page.click('#b-stop');
    await wait('#b-go');
    await page.click('#tab-team');
    await page.click(ADD);
    await page.click(way('hand'));
    await page.fill('#out-new-name', 'Max');
    await page.selectOption('#out-new-app', '');
    await page.click(SAVE);
    await wait('#toast', 'Its first question waits');
    assert.match(await text('#at-max'), /It lives in another app\. You pass its questions on\./);
    await page.click('[data-act="see"][data-id="max"]');
    assert.match(await text('.pass'), /Paste it in the app where Max lives and send it\./);
    assert.equal(await page.locator('.pass a.btn').count(), 0, 'there is nowhere to go to');
    await page.evaluate(() => { window.__noCopy = true; });
    await page.click('[data-act="copy-question"]');
    await page.locator('dialog[open] textarea').waitFor();
    assert.match(await page.inputValue('dialog[open] textarea'), /^You are Max, one of 3 AI agents/);
  }));
});
