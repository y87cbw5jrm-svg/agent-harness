/* The app page in a real browser, from a prompt to real data. Claude, the database and the viewer are
   stand-ins for the artifact's capabilities: the fake Claude answers the page's real prompts, and the
   database lives in this test, so it survives a reload. Skipped where Playwright isn't installed.

   APP_SHOTS=<folder> also saves screenshots at phone and desktop widths, light and dark. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { buildApp } from '../app/build.js';

const here = dirname(fileURLToPath(import.meta.url));
let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }

/* What the artifact gives the page: claude.use('sample' | 'db' | 'user'). */
const MOCK = `(() => {
  const answer = window.__fakeClaude(window.__faults || { lensMissing: true });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const cancelled = () => ({ code: 'cancelled', message: 'Cancelled.' });
  async function json(input, o = {}) {
    if (o.signal && o.signal.aborted) throw cancelled();
    window.__asked = (window.__asked || 0) + 1;
    if (window.__failNext) { window.__failNext = false; await wait(20); throw { code: 'rate_limited', message: 'Busy.' }; }
    const value = await answer(input);
    const text = JSON.stringify(value);
    for (let i = 1; i <= 3; i++) {
      await wait(window.__delay || 25);
      if (o.signal && o.signal.aborted) throw cancelled();
      if (o.onText) o.onText({ text: text.slice(0, Math.ceil(text.length * i / 3)), delta: '' });
    }
    return value;
  }
  const sample = (input, o) => json(input, o).then(v => ({ text: JSON.stringify(v), truncated: false, modelTierApplied: 'default' }));
  sample.json = json;
  const snap = (path, data) => ({ id: path.split('/').pop(), exists: data != null, data: () => (data == null ? undefined : Object.freeze(JSON.parse(data))) });
  const listeners = new Set();
  const changed = () => { for (const l of listeners) l(); };
  const doc = path => ({
    path, id: path.split('/').pop(),
    get: async () => snap(path, await window.__db('get', path)),
    set: async d => { await window.__db('set', path, JSON.stringify(d)); changed(); },
    delete: async () => { await window.__db('delete', path); changed(); },
    collection: name => collection(path + '/' + name),
  });
  const query = (docs, fromCache) => ({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache, hasPendingWrites: false } });
  const collection = path => ({
    path, doc: id => doc(path + '/' + id),
    get: async () => query((await window.__db('list', path)).map(([p, d]) => snap(p, d)), false),
    /* Like the real store: first an unconfirmed, empty copy, then what is stored, then every change. */
    onSnapshot(next, error) {
      const run = async () => { try { next(query((await window.__db('list', path)).map(([p, d]) => snap(p, d)), false)); } catch (e) { if (error) error(e); } };
      setTimeout(() => next(query([], true)), 0);
      setTimeout(() => { listeners.add(run); run(); }, 60);
      return () => listeners.delete(run);
    },
  });
  const user = { id: async () => 'viewer-1', isOwner: async () => true, canEdit: async () => true, can: async () => true };
  window.claude = { use: async name => (name === 'sample' ? sample : name === 'db' ? { doc, collection } : name === 'user' ? user : null) };
})();`;

async function open(faults) {
  const dir = mkdtempSync(join(tmpdir(), 'harness-app-'));
  const { out } = await buildApp({ out: join(dir, 'index.html') });
  const fake = (await build({
    stdin: { contents: "import { fakeClaude } from './fake-claude.js'; window.__fakeClaude = fakeClaude;", resolveDir: here },
    bundle: true, format: 'iife', platform: 'browser', write: false, logLevel: 'silent',
  })).outputFiles[0].text;

  const stored = new Map();
  const db = (op, path, data) => {
    if (op === 'get') return stored.get(path) ?? null;
    if (op === 'set') {
      if (Buffer.byteLength(data) > 262144) throw new Error('resource_exhausted: a document is at most 256 KiB');
      stored.set(path, data);
      return null;
    }
    if (op === 'delete') { stored.delete(path); return null; }
    const depth = path.split('/').length + 1;
    return [...stored.keys()].filter(k => k.startsWith(`${path}/`) && k.split('/').length === depth).sort().map(k => [k, stored.get(k)]);
  };

  const browser = await chromium.launch();
  const problems = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.exposeFunction('__db', db);
  await context.addInitScript({ content: `${fake}\n${faults ? `window.__faults = ${JSON.stringify(faults)};` : ''}\n${MOCK}` });
  await context.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const page = await context.newPage();
  page.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', e => problems.push(e.message));
  const close = async () => { await browser.close(); rmSync(dir, { recursive: true, force: true }); };
  return { page, url: pathToFileURL(out).href, stored, problems, close };
}

/* From the prompt to an agreed PvE, the quick way. */
async function agreedBusiness(page, url) {
  await page.goto(url);
  await page.locator('#list', { hasText: 'None yet' }).waitFor();
  await page.fill('#idea', 'A weekly meal-planning app for busy families. A free trial, then €6 a month.');
  await page.click('#start');
  await page.locator('#send:enabled').waitFor();
  await page.fill('#say', 'Busy families who cook at home. 14 days free, then €6 a month.');
  await page.click('#send');
  await page.locator('#chat .msg.claude', { hasText: 'Do you agree' }).waitFor();
  await page.click('#pve button[data-act=agree]');
  await page.locator('#work').waitFor();
}

/* Screenshots at phone and desktop widths, light and dark, with APP_SHOTS=<folder>. Never sideways scrolling. */
function shooter(page) {
  const shots = process.env.APP_SHOTS;
  const noSideways = async label => {
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    assert.ok(w[0] <= w[1], `${label}: the page scrolls sideways (${w[0]} > ${w[1]})`);
  };
  return async name => {
    if (!shots) return;
    for (const [width, tag] of [[390, 'phone'], [1280, 'desktop']]) {
      for (const scheme of ['light', 'dark']) {
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ colorScheme: scheme });
        await noSideways(`${name} ${tag} ${scheme}`);
        await page.screenshot({ path: join(shots, `${name}-${tag}-${scheme}.png`), fullPage: true });
      }
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ colorScheme: 'light' });
  };
}

test('the app page: a prompt, the PvE interview, the agents at work, data, and a reload', { skip: !chromium && 'Playwright isn’t installed' }, async () => {
  const { page, url, stored, problems, close } = await open();
  const shoot = shooter(page);
  try {
    const text = sel => page.locator(sel).innerText();

    await page.goto(url);
    await page.locator('#list', { hasText: 'None yet' }).waitFor();
    await shoot('home');

    /* The prompt starts the interview. */
    await page.fill('#idea', 'A weekly meal-planning app for busy families. A free trial, then €6 a month.');
    await page.click('#start');
    await page.locator('#chat .msg.claude', { hasText: 'Who is it for' }).waitFor();
    assert.ok(await page.locator('#live').count() || await page.locator('#send:enabled').count(), 'the reply streams in');
    await page.locator('#send:enabled').waitFor();
    assert.match(await text('#pve'), /Draft PvE[\s\S]*Weekly meal planner/);
    assert.ok(await page.locator('#pve button[data-act=agree]').isDisabled(), 'a draft the harness can’t accept can’t be agreed');
    assert.match(await text('#pve'), /Before you can agree/);

    /* Claude is busy once; the answer isn't lost, and Try again sends it. */
    await page.evaluate(() => { window.__failNext = true; });
    await page.fill('#say', 'Busy families who cook at home. 14 days free, then €6 a month; cancelling takes one click.');
    await page.click('#send');
    await page.locator('#chat .problem', { hasText: 'Claude is busy' }).waitFor();
    await page.locator('#send:enabled').waitFor();
    assert.match(await page.inputValue('#say'), /Busy families/, 'the answer stays in the box');
    await page.click('button[data-act=retry-talk]');
    await page.locator('#chat .msg.claude', { hasText: 'Do you agree' }).waitFor();
    await page.locator('#send:enabled').waitFor();
    assert.ok(await page.locator('#agree-talk').isVisible(), 'the PvE can be agreed from the chat too');
    assert.equal(await page.inputValue('#say'), '');
    assert.equal(await page.locator('#chat .msg.owner').count(), 2);
    assert.match(await text('#pve'), /refunds\/paid <= 5%/);
    assert.match(await text('#pve'), /Claude thinks this is complete/);
    await shoot('interview');
    await page.click('#pve button[data-act=agree]');
    await page.locator('#work').waitFor();
    assert.match(await text('#pve'), /Version 1, agreed/);
    assert.match(await text('#runbar'), /Next: Adding the agents/);
    assert.equal(await page.locator('#pve-box').getAttribute('open'), '', 'the PvE is open beside the work on a wide screen');
    await page.setViewportSize({ width: 390, height: 900 });
    await page.waitForFunction(() => !document.getElementById('pve-box').open, null, { timeout: 3000 });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.waitForFunction(() => document.getElementById('pve-box').open, null, { timeout: 3000 });

    /* The agents run; Stop ends a run between Claude's answers, and nothing is lost. */
    await page.evaluate(() => { window.__delay = 150; });
    await page.click('button[data-act=run]');
    await page.locator('#log', { hasText: 'Three agents joined' }).waitFor();
    await page.click('button[data-act=stop]');
    await page.locator('button[data-act=run]').waitFor();
    assert.match(await text('#runbar'), /Next: (A meeting|Drafting): What is going on in the business, and what should the team test first\?/);
    await page.evaluate(() => { window.__delay = 10; });
    await page.click('button[data-act=run]');
    await page.locator('#runbar', { hasText: 'waiting for you' }).waitFor({ timeout: 20000 });
    const log = await page.locator('#log').textContent();
    const analysis = 'What is going on in the business, and what should the team test first?';
    const design = 'Which test does the team run next?';
    for (const line of ['Three agents joined', ...['Everyone drafted', 'The team voted', 'Round 1 sealed', 'The talk', 'The team decided'].flatMap(x => [`${x}: ${analysis}`, `${x}: ${design}`])]) assert.ok(log.includes(line), line);
    assert.doesNotMatch(log, /\b(ana|ben|cas) (analysed|designed|planned|answered)/, 'nobody owns a piece of work');
    assert.match(await text('#tests'), /A guided first week[\s\S]*The team picked it in round-2\.[\s\S]*The team’s forecast that B wins: 35% before the talk, 33% after/);
    const meetings = await page.locator('#meetings').textContent();
    assert.match(meetings, /Went ahead\s*Test design\s*round-2[\s\S]*Went ahead\s*Analysis\s*round-1/, 'the newest meeting first');
    assert.match(meetings, /The team goes ahead with draft-\w+\. It had the most votes/);
    assert.match(meetings, /2 drafted the same/, 'identical drafts merge');
    assert.match(meetings, /Refunds must stay under 5%/, 'what was said in the talk');
    const said = await page.locator('#meet-round-2 .item').allTextContents();
    assert.ok(said.length >= 4 && said.every(o => !/\b(ana|ben|cas)\b/.test(o)), 'drafts, estimates and the talk carry no names');
    assert.match(await text('#todo'), /Connect your data for exp-1[\s\S]*Build the guided first week/);
    await shoot('agents');

    /* The owner connects real data; the team asks to launch; the owner approves. */
    await page.click('button[data-act=prefill][data-kind=analytics]');
    assert.equal(await page.inputValue('#src-provides'), 'paid, trial, refunds');
    await page.click('#source-form button[type=submit]');
    await page.locator('#source-result', { hasText: 'Connected analytics' }).waitFor();
    await page.click('button[data-act=prefill][data-kind=payments]');
    await page.click('#source-form button[type=submit]');
    await page.locator('#source-result', { hasText: 'Connected payments' }).waitFor();
    assert.match(await text('#runbar'), /Next: The team asks to launch exp-1/);
    await page.click('button[data-act=run]');
    await page.locator('#todo button[data-act=approve]').waitFor();
    assert.match(await text('#todo'), /Launch "A guided first week"/);
    await page.click('#todo button[data-act=approve]');
    await page.locator('#todo', { hasText: 'runs: bring in its real data' }).waitFor();

    /* Real data comes in. */
    const today = new Date().toISOString().slice(0, 10);
    await page.click('button[data-act=open-import]');
    await page.selectOption('#import-source', 'analytics');
    await page.fill('#import-text', `at,metric,value,experiment,version\n${today},trial,12,exp-1,A\n${today},trial,11,exp-1,B`);
    await page.click('#import-form button[type=submit]');
    await page.locator('#import-result', { hasText: 'Imported 2 rows' }).waitFor();
    await page.selectOption('#import-source', 'payments');
    await page.fill('#import-text', `at,metric,value,currency,unit,experiment\n${today},payment,6,EUR,family-81,exp-1`);
    await page.click('#import-form button[type=submit]');
    await page.locator('#import-result', { hasText: 'Imported 1 rows' }).waitFor();
    assert.match(await text('#money'), /€6\.00[\s\S]*profit, last 28 days/);
    assert.match(await text('#tests'), /A: 12 of [\d,]+ \(\d+%\) · B: 11 of/);
    await page.fill('#import-text', `at,metric,value\n${today},trial,x`);
    await page.click('#import-form button[type=submit]');
    await page.locator('#import-result.problem', { hasText: 'Nothing was imported' }).waitFor();
    await shoot('data');

    /* Everything is saved: home, reload, open. */
    const steps = await page.locator('#log .card').count();
    await page.click('#back');
    await page.locator('#list', { hasText: 'Weekly meal planner' }).waitFor();
    await page.reload();
    await page.locator('#list button[data-act=open]').click();
    await page.locator('#work').waitFor();
    assert.equal(await page.locator('#log .card').count(), steps);
    assert.match(await text('#money'), /€6\.00/);
    assert.match(await text('#biz-name'), /Weekly meal planner/);
    assert.ok([...stored.keys()].some(k => k.startsWith('data/users/viewer-1/') && k.includes('/chunks/')), 'saved in the viewer’s private space, in chunks');

    /* Delete asks first, then removes every document. */
    await page.click('button[data-act=delete]');
    await page.click('button[data-act=delete-yes]');
    await page.locator('#list', { hasText: 'None yet' }).waitFor();
    assert.equal(stored.size, 0);
    assert.deepEqual(problems, [], 'no errors in the console');
  } finally {
    await close();
  }
});

test('the app page: a decision the team can’t settle waits for the owner, who lets the team meet on it again', { skip: !chromium && 'Playwright isn’t installed' }, async () => {
  const { page, url, problems, close } = await open({ passAnalysis: 2, uiKit: true, budget: 250 });
  try {
    const text = sel => page.locator(sel).innerText();
    await agreedBusiness(page, url);
    assert.match(await text('#pve'), /Pages are built from one UI kit[\s\S]*UI kit: shadcn\/ui Sonner Lucide\s+Effects, at most 1 a page: Magic UI/, 'the PvE shows the kit the pages are built from');
    await page.evaluate(() => { window.__delay = 5; });
    await page.click('button[data-act=run]');
    await page.locator('#runbar', { hasText: 'You decide' }).waitFor({ timeout: 30000 });
    const todo = await text('#todo');
    assert.match(todo, /The team couldn't settle "What is going on in the business, and what should the team test first\?"/);
    assert.match(todo, /Nobody drafted anything, so there was nothing to decide/);
    assert.match(todo, /The team met on it 2 times without going ahead/);
    await shooter(page)('stuck');
    const log = await page.locator('#log').textContent();
    assert.match(log, /Five agents joined: ana, ben, cas, dex and eli[\s\S]*The business budget of 250 EUR a day \(business:C1\) pays for 5 agents, one for every 50 EUR\./, 'the budget of 250 EUR a day seats five');
    assert.equal((log.match(/Everyone passed, so there was nothing to decide/g) || []).length, 2);
    assert.match(await page.locator('#meetings').textContent(), /Cancelled\s*Analysis\s*round-2[\s\S]*Nobody drafted anything[\s\S]*Cancelled\s*Analysis\s*round-1/);

    await page.click('#todo button[data-act=retry-work]');
    await page.locator('#runbar', { hasText: 'Next: A meeting: What is going on in the business' }).waitFor();
    await page.click('button[data-act=run]');
    await page.locator('#runbar', { hasText: 'waiting for you' }).waitFor({ timeout: 30000 });
    assert.match(await text('#todo'), /Connect your data for exp-1/);
    assert.equal((await text('#tests')).match(/Built from shadcn\/ui Sonner/g).length, 2, 'each version says what it is built from');
    await shooter(page)('kit');
    assert.match(await page.locator('#meetings').textContent(), /Went ahead\s*Test design\s*round-4[\s\S]*Went ahead\s*Analysis\s*round-3/);
    assert.deepEqual(problems, [], 'no errors in the console');
  } finally {
    await close();
  }
});
