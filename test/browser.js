/* The app page in a real browser, for its tests. Claude, the database and the viewer are stand-ins for
   what the artifact gives the page: the fake Claude answers the page's real prompts, with a web of its own
   to look things up in, and the database lives in the test, so it survives a reload. What the tests may steer, in the page's window:
   __delay (ms between the parts of an answer), __failNext (the next question fails: busy), __deny (the
   viewer doesn't allow Claude), __noCopy (the browser refuses to copy; 'rich': only a text with its layout),
   __noSave (the code with which saving a file fails), __asked (questions so far), __most (the most at once),
   __copied, __copiedHtml (the same with its layout) and __saved (the files the viewer saved: { filename,
   data }, with the data in base64). For the comments on the page: __can (whether one can go to Claude: available,
   no_session …), __refuse (the code with which sending one fails) and __sent (the ones that went). __changed() says
   that something was written in the database from somewhere else. On the opened page's db: down = true makes every write fail,
   slow = 25 makes each take 25 ms, and hot = the text of window.__snapshot() is what the page gets back
   when it loads as a new version. */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { buildApp } from '../app/build.js';
import { Saver } from '../app/persist.js';

const here = dirname(fileURLToPath(import.meta.url));
let chromium = null;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { /* not installed */ }
export const noBrowser = !chromium && 'Playwright isn’t installed';

/* What the artifact gives the page: claude.use('sample' | 'db' | 'user' | 'downloads' | 'comments') and claude.hot. Like the real
   one, sample works on two questions at once, lets four wait and refuses the rest, and it says beforehand whether
   Claude can search the web for this viewer. */
const MOCK = `(() => {
  const answer = window.__fakeClaude(window.__faults || { lensMissing: true });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const error = (code, message) => ({ code, message });
  let running = 0;
  const line = [];
  window.__asked = 0; window.__most = 0;
  async function json(input, o = {}, reply = answer) {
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
      const value = await reply(input);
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
  const sample = async (input, o = {}) => {
    const { text, sources = [] } = o.webSearch ? await json(input, o, answer.search) : { text: JSON.stringify(await json(input, o)) };
    return { text, sources, truncated: false, modelTierApplied: 'default' };
  };
  sample.json = (input, o) => json(input, o);
  sample.limits = async () => ((await answer.canSearch()) ? { webSearch: { maxSearches: 5 } } : {});
  const snap = (path, data) => ({ id: path.split('/').pop(), exists: data != null, data: () => (data == null ? undefined : Object.freeze(JSON.parse(data))) });
  const listeners = new Set();
  const changed = () => { for (const l of listeners) l(); };
  window.__changed = changed;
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
  /* Like the real one it only takes a file while the viewer's tap still counts. */
  window.__saved = [];
  const downloads = { save: async ({ filename, data }) => {
    if (!navigator.userActivation.isActive) throw error('bad_request', 'Not in a tap.');
    if (window.__noSave) throw error(window.__noSave, 'Not saved.');
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    let text = ''; for (const b of bytes) text += String.fromCharCode(b);
    window.__saved.push({ filename, data: btoa(text) });
    return { status: 'saved' };
  } };
  /* A comment goes to Claude only right in the viewer's tap, and only when it is a short, plain text. */
  window.__sent = [];
  const comments = {
    canSendToClaude: async () => window.__can || 'available',
    anchorFor: async el => { if (!el || !el.isConnected) throw error('invalid', 'No such part.'); return { path: el.id, x: 0.5, y: 0.5 }; },
    sendToClaude: async ({ anchor, text }) => {
      if (!navigator.userActivation.isActive) throw error('invalid', 'Not in a tap.');
      await wait(20);
      if (window.__refuse) throw error(window.__refuse, 'Not sent.');
      if (!anchor || !text || new TextEncoder().encode(text).length > 4096 || /[\\u0000-\\u0008\\u000b-\\u001f\\u007f]/.test(text)) throw error('invalid', 'Not a comment.');
      window.__sent.push(text);
      return { threadId: 't-' + window.__sent.length, commentId: 'c-1' };
    },
  };
  const has = name => !(window.__without || []).includes(name);
  window.claude = {
    use: async name => (!has(name) ? null : name === 'sample' ? sample : name === 'db' ? { doc, collection } : name === 'user' ? user : name === 'downloads' ? downloads : name === 'comments' ? comments : null),
    hot: { snapshot: fn => { window.__snapshot = fn; }, ready: async fn => { const before = await window.__hot(); fn(before ? JSON.parse(before) : undefined); } },
  };
  const allowed = rich => { if (window.__noCopy === true || (rich && window.__noCopy)) throw new Error('Not allowed.'); };
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
    writeText: async t => { allowed(); window.__copied = t; },
    write: async ([item]) => {
      allowed(true);
      window.__copied = await (await item.getType('text/plain')).text(); window.__copiedHtml = await (await item.getType('text/html')).text();
    },
  } });
})();`;

/** Opens the built page. faults are the fake Claude's; without: capabilities the viewer doesn't give; feedback: the
    version for feedback. */
export async function open(faults, { width = 390, height = 844, without = [], timezoneId = 'Europe/Amsterdam', feedback = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'harness-app-'));
  const { out } = await buildApp({ feedback, out: join(dir, 'index.html') });
  const fake = (await build({
    stdin: { contents: "import { fakeClaude } from './fake-claude.js'; window.__fakeClaude = fakeClaude;", resolveDir: here },
    bundle: true, format: 'iife', platform: 'browser', write: false, logLevel: 'silent',
  })).outputFiles[0].text;

  const stored = new Map();
  const db = { down: false, slow: 0, hot: null };
  const answer = async (op, path, data) => {
    if (op === 'get') return stored.get(path) ?? null;
    if (db.down && op !== 'list') throw new Error('unavailable');
    if (db.slow && op !== 'list') await new Promise(r => setTimeout(r, db.slow));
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

/** Opens a page, runs the steps and closes it. On a failure the screen's text comes with it. */
export async function using(faults, options, steps) {
  const app = await open(faults, options);
  try {
    await steps({ ...app, text: sel => app.page.locator(sel).innerText(), shoot: shooter(app.page), wait: (sel, hasText) => app.page.locator(sel, hasText ? { hasText } : {}).first().waitFor() });
  } catch (e) {
    const screen = await app.page.locator('body').innerText().catch(() => '(closed)');
    throw new Error(`${e.message}\n${(e.stack || '').split('\n').filter(l => l.includes('.test.js')).join('\n')}\n\nOn the screen:\n${screen}\n\nConsole: ${app.problems.join('\n')}`);
  } finally {
    await app.close();
  }
}

/* Nothing an owner reads may look like code: no metric names, ids, comparisons or leaked values. */
const CODE = /\b[a-z]+_[a-z_]+\b|\b(?:exp|task|round|analysis|finding|growth|made|own|step)-\d+\b|\b(?:draft|remark|estimate)-[0-9a-f]{8}\b|[<>]=|\bbusiness:[A-Z]\d|paid\/trial|\bundefined\b|\bNaN\b|\[object|\bnull\b/;
export async function plainWords(page, where) {
  const text = await page.locator('body').innerText();
  assert.doesNotMatch(text, CODE, `${where} reads like code`);
  return text;
}

/** How long the stand-in for Claude takes between the parts of an answer. */
export const speed = (page, ms) => page.evaluate(x => { window.__delay = x; }, ms);

const IDEA = 'A weekly meal-planning app for busy families. A free trial, then €6 a month.';

/** From the idea to a plan that is complete, the quick way. */
export async function plannedBusiness(page, url) {
  await page.goto(url);
  await page.locator('#list', { hasText: /None yet|can’t be saved/ }).waitFor();
  await page.fill('#idea', IDEA);
  await page.click('#start');
  await page.locator('#b-answer-any').waitFor();
  await page.fill('#say', 'Busy families who cook at home. 14 days free, then €6 a month.');
  await page.click('#send');
  await page.locator('#b-agree').waitFor();
}

/** And agreed on. The team starts by itself then. */
export async function agreedBusiness(page, url) {
  await plannedBusiness(page, url);
  await page.click('#b-agree');
  await page.locator('#tabs').waitFor();
}

/** Puts a business in the database the way the page saves it, and gives the address that opens it: so a test
    can start at any moment in the life of a business. */
export async function savedBusiness(stored, url, h, id = 'b-ready') {
  const doc = path => ({
    get: async () => ({ exists: stored.has(path), data: () => JSON.parse(stored.get(path)) }), set: async d => { stored.set(path, JSON.stringify(d)); }, collection: name => ({ doc: x => doc(`${path}/${name}/${x}`) }),
  });
  await new Saver({ doc }, 'viewer-1').save(id, h.store, { name: h.workspace().name });
  return `${url}#${id}`;
}

/** Screenshots at phone and desktop widths, light and dark, with APP_SHOTS=<folder>. Never sideways
    scrolling, at any of the widths people have. */
/** Every text on the page that is hard to read: too little contrast with what is behind it (less than 4.5
    to 1, or 3 to 1 when it is large), or smaller than 13 pixels. */
const hardToRead = () => {
  const rgba = c => { const m = /rgba?\(([^)]+)\)/.exec(c); if (!m) return { r: 0, g: 0, b: 0, a: 0 }; const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).map(Number); return { r, g, b, a }; };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const light = c => { const [r, g, b] = [c.r, c.g, c.b].map(v => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const behind = el => {
    const layers = [];
    for (let p = el; p; p = p.parentElement) {
      const s = getComputedStyle(p);
      /* A card with a coloured line around it has its own colour as a gradient of one colour. */
      const plain = /^linear-gradient\((rgb[^)]*\))(?: 0%)?, \1/.exec(s.backgroundImage);
      const c = plain ? rgba(plain[1]) : rgba(s.backgroundColor);
      if (c.a) layers.push(c);
      if (c.a === 1) break;
    }
    return layers.reduceRight((under, top) => over(top, under), { r: 255, g: 255, b: 255, a: 1 });
  };
  const out = new Set(), texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (texts.nextNode()) {
    const text = texts.currentNode.data.trim(), el = texts.currentNode.parentElement;
    if (!text || el.closest('.sr, script, style, svg, [hidden], option, button:disabled') || !el.getBoundingClientRect().width) continue;
    const s = getComputedStyle(el), size = parseFloat(s.fontSize), back = behind(el), says = `“${text.slice(0, 40)}”`;
    const [a, b] = [light(over(rgba(s.color), back)), light(back)].sort((x, y) => y - x), contrast = (a + 0.05) / (b + 0.05);
    if (contrast < (size >= 24 || (size >= 18.66 && s.fontWeight >= 700) ? 3 : 4.5)) out.add(`${says} has a contrast of ${contrast.toFixed(1)}`);
    if (size < 13) out.add(`${says} is ${size}px`);
  }
  return [...out];
};

export function shooter(page) {
  const shots = process.env.APP_SHOTS;
  const back = page.viewportSize();
  return async name => {
    for (const [width, tag] of [[360, ''], [390, 'phone'], [720, ''], [1280, 'desktop']]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => new Promise(requestAnimationFrame)); /* what follows the size by script has done so */
      const [wide, over] = await page.evaluate(() => {
        const w = window.innerWidth, inScroller = el => { for (let p = el; p && p !== document.body; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && !p.matches('html')) return true; return false; };
        /* An open dialog scrolls by itself, but never sideways either. */
        const dialogs = [...document.querySelectorAll('dialog[open]')].map(d => width(d));
        function width(d) { return d.scrollWidth > d.clientWidth ? w + d.scrollWidth - d.clientWidth : 0; }
        return [Math.max(document.documentElement.scrollWidth, ...dialogs), [...document.body.querySelectorAll('*')].filter(el => { const r = el.getBoundingClientRect(); return r.width && r.right > w + 1 && !inScroller(el) && !el.closest('.sr'); }).map(el => `${el.tagName} ${el.id || el.className}`).slice(0, 3)];
      });
      if (wide > width || over.length) throw new Error(`${name} at ${width}px: wider than the screen (${wide}): ${over.join(', ')}`);
      const cut = await page.evaluate(() => { const t = document.getElementById('tabs'); return t ? Math.max(0, ...[t, ...t.children].map(x => x.scrollWidth - x.clientWidth)) : 0; });
      if (cut > 1) throw new Error(`${name} at ${width}px: the tabs need ${cut}px more than there is`);
      /* The tabs float over the page: at its end nothing stays below them. */
      const under = await page.evaluate(() => {
        const t = document.getElementById('tabs'), y = window.scrollY;
        if (!t || !t.offsetParent && getComputedStyle(t).display === 'none') return 0;
        window.scrollTo(0, document.documentElement.scrollHeight);
        const end = Math.max(...[...document.querySelectorAll('#panel .card, #panel .legend')].map(c => c.getBoundingClientRect().bottom));
        const over = end - t.getBoundingClientRect().top;
        window.scrollTo(0, y);
        return over;
      });
      if (under > 0) throw new Error(`${name} at ${width}px: the tabs cover the last ${Math.round(under)}px of the page`);
      if (!tag) continue;
      /* A picture shows all of an open dialog, like the steps, not only what fits on the screen. */
      if (shots) await page.setViewportSize({ width, height: Math.max(900, await page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('dialog[open]')].map(d => d.scrollHeight)))) });
      for (const scheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        const hard = await page.evaluate(hardToRead);
        if (hard.length) throw new Error(`${name} at ${width}px, ${scheme}: ${hard.slice(0, 5).join('; ')}`);
        if (shots) await page.screenshot({ path: join(shots, `${name}-${tag}-${scheme}.png`), fullPage: true });
      }
      await page.emulateMedia({ colorScheme: 'light', reducedMotion: null });
    }
    await page.setViewportSize(back);
  };
}
