/* The project documents in the page, the way an owner reads them on a phone: the proposal before they agree, each
   document next to what it is about, all of them in the six phases, and the end of the project. Skipped where
   Playwright isn't installed. */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { using, plainWords, speed, plannedBusiness, savedBusiness, noBrowser } from './browser.js';
import { atPitStop, working, started, clock } from './business.js';
import { OWNER } from '../src/harness.js';
import { unzip, wellFormed } from './unzip.js';
import { DAY } from './helpers.js';

const focused = page => page.evaluate(() => document.activeElement && document.activeElement.id);
const saved = async page => (await page.evaluate(() => window.__saved)).map(f => ({ name: f.filename, data: Buffer.from(f.data, 'base64') }));
const sideways = page => page.evaluate(() => { const d = document.getElementById('docs'); return Math.max(d.scrollWidth - d.clientWidth, document.documentElement.scrollWidth - window.innerWidth); });
/* What kind of document it is stands in the bar at the top. */
const LIST = '#docs .phases', KIND = '#docs-title', DOC = '#docs article.doc', DONE = '#docs [data-act="docs-close"]', BACK = '#docs [data-act="docs"]';

/** Opens the page on a business that was made for the test, at the moment it is at. */
async function opened({ page, url, stored, wait }, h) {
  const address = await savedBusiness(stored, url, h);
  await page.clock.install({ time: new Date(h.now()) });
  await page.goto(address);
  await wait('#tabs');
}

describe('the project documents in the page', { concurrency: 2, skip: noBrowser }, () => {
  it('shows the proposal before the owner agrees, and the plan after that', () => using(undefined, {}, async ({ page, url, problems, text, shoot, wait }) => {
    await plannedBusiness(page, url);
    await speed(page, 250);
    assert.match(await text('#app, body'), /Read the project proposal/);
    await page.click('[data-act="doc"]');
    await wait(DOC);
    assert.equal(await focused(page), 'docs-title');
    assert.equal(await text(KIND), 'Project proposal');
    const said = await text(DOC);
    assert.match(said, /^Weekly meal planner\s*Project\s/);
    assert.match(said, /This is a draft: it changes along until the owner agrees\./);
    assert.match(said, /\nSummary\n[\s\S]*\n1 Introduction\n/);
    await shoot('document-proposal');
    await plainWords(page, 'the proposal');
    await page.click(DONE);
    assert.equal(await page.locator('#docs[open]').count(), 0);

    await page.click('#b-agree');
    await wait('#tabs');
    await page.click('#b-stop');
    await page.click('#tab-plan');
    assert.match(await text('#docs-card'), /^Project documents\s*Project plan\s*Weekly meal planner/);
    await page.click('#docs-card [data-act="docs"]');
    await wait(LIST);
    assert.match(await text(LIST), /Initiative\s*Project proposal[\s\S]*Definition\s*Project plan[\s\S]*Design\s*Design report\s*Comes when the team has picked a design\.[\s\S]*Aftercare\s*Final report\s*Comes when you close the project\.\s*Close the project$/);
    await shoot('documents-early');
    await plainWords(page, 'the documents');
    assert.deepEqual(problems, []);
  }));

  it('leads from each card to the document it is about, and from the list to every one', async () => {
    const { h, stop } = await atPitStop();
    await using(undefined, {}, async app => {
      const { page, problems, text, shoot, wait } = app;
      await opened(app, h);
      /* What waits for the owner comes with its evaluation, so that isn't news as well. */
      assert.match(await text('#panel'), /Read the evaluation/);
      await page.click('#panel [data-act="doc"]');
      await wait(DOC);
      assert.equal(await text(KIND), 'Evaluation');
      assert.match(await text(DOC), /^Advice: go on with the plan as it is[\s\S]*Decision\s*Not taken yet/);
      await shoot('document-evaluation');
      await plainWords(page, 'the evaluation');
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#docs[open]').count(), 0);
      assert.match(await focused(page), /doc/, 'back at the button it was opened with');

      await page.click('#tab-tests');
      assert.match(await text('.docs-of'), /^Test report\s*Progress report\s*Launch plan\s*Design report$/);
      await page.click('.docs-of [data-act="doc"]');
      assert.match(await text(DOC), /“Guided week” wins/);
      await page.click(BACK);
      await wait(LIST);
      for (const name of ['Project proposal', 'Project plan', 'Design report', 'Launch plan', 'Progress report', 'Test report', 'Evaluation']) assert.ok((await text(LIST)).includes(name), name);
      await shoot('documents');
      await plainWords(page, 'all documents');

      /* There and back: the list is where it was, on the document that was read. */
      for (const { id, title } of h.documents.list()) {
        await page.click(`#b-doc-all-${id}`);
        assert.ok((await text(`${DOC} h3`)).length > 3, title);
        assert.equal(await page.evaluate(() => document.getElementById('docs').scrollTop), 0);
        assert.ok(await sideways(page) <= 0, `${id} is wider than the phone`);
        await page.click(BACK);
        assert.equal(await focused(page), `b-doc-all-${id}`);
        assert.ok(await page.evaluate(x => { const r = document.getElementById(x).getBoundingClientRect(); return r.top >= 0 && r.top < window.innerHeight; }, `b-doc-all-${id}`), 'in sight');
      }
      assert.equal(await page.locator('#docs .tile.you').count(), 0, 'nothing is new any more');
      await page.click(DONE);
      await page.click('#tab-today');
      assert.equal(await page.locator('h2', { hasText: /new documents?$/i }).count(), 0);
      assert.ok(stop.id);
      assert.deepEqual(problems, []);
    });
  });

  it('gives a document as a Word file, or as text to paste, and all of them in one zip', async () => {
    const { h } = await atPitStop();
    await using(undefined, {}, async app => {
      const { page, problems, text, wait } = app;
      await opened(app, h);
      await page.click('#tab-plan');
      await page.click('#docs-card [data-act="docs"]');
      await page.click(`#b-doc-all-${h.documents.latest('test').id}`);
      await page.click('[data-act="doc-save"]');
      await wait('#toast', 'Saved.');
      const [word] = await saved(page);
      assert.equal(word.name, '2027-03-21 Test report Weekly meal planner, A guided first week.docx');
      const files = unzip(word.data);
      wellFormed(files['word/document.xml']);
      assert.match(String(files['word/document.xml']), /“Guided week” wins/);

      await page.click('[data-act="doc-copy"]');
      await wait('#toast', 'Copied.');
      const copied = await page.evaluate(() => [window.__copied, window.__copiedHtml]);
      assert.match(copied[0], /^# “Guided week” wins\n/);
      assert.match(copied[1], /<h1>“Guided week” wins<\/h1>[\s\S]*<table>/, 'with its layout, for a mail');
      await page.evaluate(() => { window.__noCopy = 'rich'; window.__copied = ''; });
      await page.click('[data-act="doc-copy"]');
      await page.waitForFunction(() => window.__copied);
      assert.match(await page.evaluate(() => window.__copied), /^# “Guided week” wins\n/, 'an older browser gets the words');

      /* What can go wrong, in words the owner can do something with. */
      for (const [code, says] of [['rate_limited', /That was too quick/], ['host_unavailable', /Open this page in your browser/], ['bad_request', /You can copy the text instead/]]) {
        await page.evaluate(x => { window.__noSave = x; }, code);
        await page.click('[data-act="doc-save"]');
        await page.waitForFunction(x => new RegExp(x).test(document.getElementById('toast').textContent), says.source);
      }
      await page.evaluate(() => { window.__noSave = 'declined'; });
      await page.click('[data-act="doc-save"]');
      assert.ok(await page.locator('[data-act="doc-save"]').count(), 'changing your mind is no problem');
      assert.equal(await page.locator('#toast').isVisible(), false, 'and what was said about the file before goes away');
      await page.evaluate(() => { window.__noSave = null; });

      await page.click(BACK);
      assert.match(await text('#docs .side'), /You get all 7 as Word files, together in one zip file\./);
      await page.click('[data-act="docs-save"]');
      await wait('#toast', 'Saved.');
      const zip = (await saved(page)).pop(), all = unzip(zip.data);
      assert.equal(zip.name, 'Weekly meal planner 2027-03-21.zip');
      assert.equal(Object.keys(all).length, 7);
      for (const [name, data] of Object.entries(all)) wellFormed(unzip(data)['word/document.xml'], name);

      await page.click(`#b-doc-all-${h.documents.latest('plan').id}`);
      await page.evaluate(() => { window.__noSave = 'capability_removed'; });
      await page.click('[data-act="doc-save"]');
      await page.waitForFunction(() => !document.querySelector('[data-act="doc-save"]'));
      assert.ok(await page.locator('[data-act="doc-copy"]').count(), 'where files can’t be saved the text can still be copied');
      assert.deepEqual(problems, []);
    });
  });

  it('works where files can’t be saved at all', async () => {
    const { h } = await atPitStop();
    await using(undefined, { without: ['downloads'] }, async app => {
      const { page, problems, text } = app;
      await opened(app, h);
      await page.click('#tab-plan');
      await page.click('#docs-card [data-act="docs"]');
      assert.doesNotMatch(await text('#docs'), /Save|zip/);
      await page.click(`#b-doc-all-${h.documents.latest('plan').id}`);
      assert.equal(await page.locator('[data-act="doc-save"]').count(), 0);
      assert.ok(await page.locator('[data-act="doc-copy"]').count());
      /* The table of contents opens with a tap on a phone, and leads to the chapters. */
      await page.click('.doc .contents summary');
      await page.click('.doc .contents a >> nth=4');
      assert.ok(await page.evaluate(() => document.getElementById('docs').scrollTop) > 300);
      assert.equal(await page.evaluate(() => location.hash), '#b-ready', 'without leaving the business');
      assert.deepEqual(problems, []);
    });
  });

  it('lets the owner choose the language and the documents', async () => {
    const { h, ask } = await working({}, clock());
    await started(h, ask);
    await using(undefined, {}, async app => {
      const { page, problems, text, wait, shoot } = app;
      await opened(app, h);
      await page.click('#tab-plan');
      await page.click('#docs-card [data-act="docs"]');
      await page.click('#docs [data-act="fold"], #docs .legend summary, #docs .legend button');
      assert.equal(await page.inputValue('#docs-lang'), 'en');
      await page.selectOption('#docs-lang', 'nl');
      await wait('#toast', 'New documents come in this language. Your plan is here in it already.');
      assert.match(await text(LIST), /Definition\s*Plan van aanpak/);
      assert.match(await text(LIST), /Initiative\s*Project proposal/, 'what there was stays in its own language');
      assert.equal(await page.locator('#get-final').count(), 0, 'the final report always comes');
      await page.uncheck('#get-progress');
      assert.match(await text(LIST), /Progress report\s*You chose not to get this one\./);
      await shoot('documents-choice');
      await page.clock.fastForward(8 * DAY);
      await page.click(DONE);
      await page.reload();
      await wait('#tabs');
      await page.click('#tab-plan');
      await page.click('#docs-card [data-act="docs"]');
      assert.match(await text(LIST), /Progress report\s*You chose not to get this one\./, 'a week later too');
      assert.equal(await page.inputValue('#docs-lang'), 'nl');
      await page.click(`#docs [lang="nl"] >> nth=0`);
      assert.equal(await page.getAttribute(DOC, 'lang'), 'nl');
      assert.match(await text(DOC), /Samenvatting[\s\S]*Inleiding/);
      assert.deepEqual(problems, []);
    });
  });

  it('closes the project with a final report, and lets it go on again', async () => {
    const { h } = await atPitStop();
    await using(undefined, {}, async app => {
      const { page, problems, text, shoot, wait } = app;
      await opened(app, h);
      await page.click('#tab-plan');
      await page.click('#panel [data-act="docs-end"]');
      await wait('#close-ask');
      assert.equal(await focused(page), 'close-ask', 'at the question, without the keyboard coming up');
      assert.match(await text('#close-ask'), /^Close the project\? Every test stops counting, the team does nothing any more, and you get the final report\. You can let everything go on later\.$/);
      await shoot('documents-close');
      await page.click('#docs [data-act="never-mind"]');
      assert.equal(await page.locator('#close-ask').count(), 0);
      await page.click('#docs [data-act="ask"][data-id="close"]');
      await page.fill('#close-note', 'My sister takes it over.');
      await page.click('[data-act="close-project"]');
      await wait(DOC);
      assert.equal(await text(KIND), 'Final report');
      assert.match(await text(DOC), /^€1,164 profit in 20 days\s[\s\S]*My sister takes it over\.[\s\S]*discharges the team/);
      await shoot('document-final');
      await plainWords(page, 'the final report');
      await page.click(BACK);
      assert.match(await text(LIST), /You closed the project\.\s*Let everything go on$/);
      await page.click(DONE);

      /* From then on nothing asks for the owner, and the final report comes first. */
      await page.click('#tab-today');
      assert.match(await text('#where'), /closed/i);
      assert.match(await text('#panel'), /The project is closed[\s\S]*Read the final report\s*Let everything go on/);
      assert.equal(await page.locator('#panel [data-act="decide"], #panel [data-act="yes"]').count(), 0);
      assert.equal((await text('#panel')).split('Read the final report').length, 2, 'once');
      await shoot('closed');
      await plainWords(page, 'a closed project');
      await speed(page, 250);
      await page.click('#panel [data-act="go-on"]');
      await page.waitForFunction(() => !/project is closed/.test(document.getElementById('panel').textContent));
      assert.match(await text('#panel'), /Read the evaluation/, 'the pit stop waits again');
      assert.deepEqual(problems, []);
    });
  });

  it('is still at the same document when the page loads again', async () => {
    const { h } = await atPitStop();
    await using(undefined, {}, async app => {
      const { page, db, problems, text, wait } = app;
      await opened(app, h);
      await page.click('#tab-plan');
      await page.click('#docs-card [data-act="docs"]');
      await page.click(`#b-doc-all-${h.documents.latest('launch').id}`);
      const before = await text(`${DOC} h3`);
      db.hot = JSON.stringify(await page.evaluate(() => window.__snapshot()));
      await page.reload();
      await wait(DOC);
      assert.equal(await text(`${DOC} h3`), before);
      await page.click(BACK);
      await wait(LIST);
      db.hot = JSON.stringify(await page.evaluate(() => window.__snapshot()));
      await page.reload();
      await wait(LIST);
      await page.click(DONE);
      assert.equal(await page.locator('#docs[open]').count(), 0);
      assert.deepEqual(problems, []);
    });
  });

  it('speaks Dutch with an owner who does, on the smallest phone', async () => {
    const { h, stop } = await atPitStop({ language: 'Dutch' });
    h.made.decide(OWNER, stop.id, { what: 'stop', note: 'Ik heb een baan gevonden.' });
    await using(undefined, { width: 320, height: 568 }, async app => {
      const { page, problems, text, wait } = app;
      await opened(app, h);
      await page.click('#panel [data-act="doc"]');
      await wait(DOC);
      assert.equal(await text(KIND), 'Eindverslag');
      assert.match(await text(DOC), /^€\s1\.164 winst in 20 dagen\s[\s\S]*Samenvatting[\s\S]*Ik heb een baan gevonden\./);
      assert.equal(await page.getAttribute(DOC, 'lang'), 'nl');
      await page.click(BACK);
      assert.ok(await sideways(page) <= 0, 'the list fits');
      for (const { id, kind } of h.documents.list()) {
        await page.click(`#b-doc-all-${id}`);
        assert.ok(await sideways(page) <= 0, `${kind} fits`);
        await page.click(BACK);
      }
      assert.deepEqual(problems, []);
    });
  });
});
