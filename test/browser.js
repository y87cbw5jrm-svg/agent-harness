/* The app page in a real browser, for its tests. Claude, the database and the viewer are stand-ins for
   what the artifact gives the page: the fake Claude answers the page's real prompts, and the database
   lives in the test, so it survives a reload. What the tests may steer, in the page's window:
   __delay (ms between the parts of an answer), __failNext (the next question fails: busy), __deny (the
   viewer doesn't allow Claude), __noCopy (the browser refuses to copy), __asked (questions so far),
   __most (the most at once) and __copied. On the opened page's db: down = true makes every write fail, and
   hot = the text of window.__snapshot() is what the page gets back when it loads as a new version. */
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
export const noBrowser = !chromium && 'Playwright isn’t installed';

/* What the artifact gives the page: claude.use('sample' | 'db' | 'user') and claude.hot. Like the real
   one, sample works on two questions at once, lets four wait and refuses the rest. */
const MOCK = `(() => {
  const answer = window.__fakeClaude(window.__faults || { lensMissing: true });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const error = (code, message) => ({ code, message });
  let running = 0;
  const line = [];
  window.__asked = 0; window.__most = 0;
  async function json(input, o = {}) {
    const stop = () => { if (o.signal && o.signal.aborted) throw error('cancelled', 'Cancelled.'); };
    stop();
    if (window.__deny) { await wait(20); throw error('not_granted', 'The viewer declined.'); }
    if (running + line.length >= 6) throw error('rate_limited', 'Too many requests at once.');
    window.__asked += 1;
    window.__most = Math.max(window.__most, running + line.length + 1);
    if (running >= 2) await new Promise(go => line.push(go)); else running += 1;
    try {
      if (window.__failNext) { window.__failNext = false; await wait(20); throw error('rate_limited', 'Busy.'); }
      stop();
      const value = await answer(input);
      const text = JSON.stringify(value);
      for (let i = 1; i <= 3; i++) {
        await wait(window.__delay ?? 25);
        stop();
        if (o.onText) o.onText({ text: text.slice(0, Math.ceil(text.length * i / 3)), delta: '' });
      }
      return value;
    } finally {
      if (line.length) line.shift()(); else running -= 1;
    }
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
    onSnapshot(next, fail) {
      const run = async () => { try { next(query((await window.__db('list', path)).map(([p, d]) => snap(p, d)), false)); } catch (e) { if (fail) fail(e); } };
      setTimeout(() => next(query([], true)), 0);
      setTimeout(() => { listeners.add(run); run(); }, 60);
      return () => listeners.delete(run);
    },
  });
  const user = { id: async () => 'viewer-1', isOwner: async () => true, canEdit: async () => true, can: async () => true };
  const has = name => !(window.__without || []).includes(name);
  window.claude = {
    use: async name => (!has(name) ? null : name === 'sample' ? sample : name === 'db' ? { doc, collection } : name === 'user' ? user : null),
    hot: { snapshot: fn => { window.__snapshot = fn; }, ready: async fn => { const before = await window.__hot(); fn(before ? JSON.parse(before) : undefined); } },
  };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { if (window.__noCopy) throw new Error('Not allowed.'); window.__copied = t; } } });
})();`;

/** Opens the built page. faults are the fake Claude's; without: capabilities the viewer doesn't give. */
export async function open(faults, { width = 390, height = 844, without = [], timezoneId = 'Europe/Amsterdam' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'harness-app-'));
  const { out } = await buildApp({ out: join(dir, 'index.html') });
  const fake = (await build({
    stdin: { contents: "import { fakeClaude } from './fake-claude.js'; window.__fakeClaude = fakeClaude;", resolveDir: here },
    bundle: true, format: 'iife', platform: 'browser', write: false, logLevel: 'silent',
  })).outputFiles[0].text;

  const stored = new Map();
  const db = { down: false, hot: null };
  const answer = (op, path, data) => {
    if (op === 'get') return stored.get(path) ?? null;
    if (db.down && op !== 'list') throw new Error('unavailable');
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
  const context = await browser.newContext({ viewport: { width, height }, timezoneId, locale: 'en-GB' });
  await context.exposeFunction('__db', answer);
  await context.exposeFunction('__hot', () => { const before = db.hot; db.hot = null; return before; });
  await context.addInitScript({ content: `${fake}\nwindow.__without = ${JSON.stringify(without)};${faults ? `window.__faults = ${JSON.stringify(faults)};` : ''}\n${MOCK}` });
  await context.route(/fonts\.(googleapis|gstatic)\.com/, r => r.fulfill({ status: 200, contentType: 'text/css', body: '' }));
  const watch = p => {
    p.on('console', m => { if (m.type() === 'error') problems.push(m.text()); });
    p.on('pageerror', e => problems.push(e.stack || e.message));
    p.setDefaultTimeout(8000);
    return p;
  };
  const page = watch(await context.newPage());
  const close = async () => { await browser.close(); rmSync(dir, { recursive: true, force: true }); };
  return { page, url: pathToFileURL(out).href, db, stored, problems, context, close, another: async () => watch(await context.newPage()) };
}

const IDEA = 'A weekly meal-planning app for busy families. A free trial, then €6 a month.';

/** From the idea to an agreed plan, the quick way. The team starts by itself then. */
export async function agreedBusiness(page, url) {
  await page.goto(url);
  await page.locator('#list', { hasText: /None yet|can’t be saved/ }).waitFor();
  await page.fill('#idea', IDEA);
  await page.click('#start');
  await page.locator('#b-answer-any').waitFor();
  await page.fill('#say', 'Busy families who cook at home. 14 days free, then €6 a month.');
  await page.click('#send');
  await page.click('#b-agree');
  await page.locator('#tabs').waitFor();
}

/** Screenshots at phone and desktop widths, light and dark, with APP_SHOTS=<folder>. Never sideways
    scrolling, at any of the widths people have. */
export function shooter(page) {
  const shots = process.env.APP_SHOTS;
  const back = page.viewportSize();
  return async name => {
    for (const [width, tag] of [[360, ''], [390, 'phone'], [720, ''], [1280, 'desktop']]) {
      await page.setViewportSize({ width, height: 900 });
      const [wide, over] = await page.evaluate(() => {
        const w = window.innerWidth, inScroller = el => { for (let p = el; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && !p.matches('html')) return true; return false; };
        return [document.documentElement.scrollWidth, [...document.body.querySelectorAll('*')].filter(el => { const r = el.getBoundingClientRect(); return r.width && r.right > w + 1 && !inScroller(el) && !el.closest('.sr'); }).map(el => `${el.tagName} ${el.id || el.className}`).slice(0, 3)];
      });
      if (wide > width || over.length) throw new Error(`${name} at ${width}px: wider than the screen (${wide}): ${over.join(', ')}`);
      const cut = await page.evaluate(() => { const t = document.getElementById('tabs'); return t && t.offsetParent ? t.scrollWidth - t.clientWidth : 0; });
      if (cut > 1) throw new Error(`${name} at ${width}px: the tabs need ${cut}px more than there is`);
      if (!shots || !tag) continue;
      for (const scheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.screenshot({ path: join(shots, `${name}-${tag}-${scheme}.png`), fullPage: true });
      }
      await page.emulateMedia({ colorScheme: 'light' });
    }
    await page.setViewportSize(back);
  };
}
