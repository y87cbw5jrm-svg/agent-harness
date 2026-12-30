/* The page: describe a business, agree on its plan with Claude, then let the team work and see what it
   needs from you. Claude answers through the artifact's sample capability, on the viewer's own Claude
   account; the businesses are saved in the viewer's private space of the artifact's database. The
   harness's rules run here, in the page, unchanged. This file holds the state of the screen, asks Claude,
   saves, and carries out what the owner taps; views.js says what it all looks like. */
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { readShared } from '../src/workflow.js';
import { fileName, toArchive, toBody, toMarkdown, toWord } from '../src/document-files.js';
import {
  appState, saveApp, startBusiness, findIdeas, takeApart, interviewTurn, agree, reopen, keepPlan, questionsAfter, run, nextStep, retryLaunch, retryWork, lookAgain, dropTest, goOn, shownToAll, hidden, canMiss, believes,
  turns, questionFor, askOnceMore, handIn, speaksLike, writeIn,
} from './agents.js';
import { docsView, newDocs } from './documents.js';
import { addOutside, bringBack, called, changeOutside, inMeeting, placeOf, takeOff } from './outside.js';
import { crew, icon, me, sprite } from './art.js';
import { plain, planCopy, brief, afterBrief, againBrief, story, turnOf, whereText, whenText, testView, onDay, localDay, madeList } from './words.js';
import { decidedBy, leftToAsk, readAsked, readBeach, readCounts, readSmaller, wentText } from './beachhead.js';
import { alongView, apartView, apartWay, newApart, readSubject, readTaken, seenNow, subjectField, subjectNow, takenField } from './apart.js';
import { beliefField, readFoundOut, readMine } from './edge.js';
import { fieldOf, mapView, mapWay, newMap, pickedView, readSheet, readWorth, worthField } from './map.js';
import { countOf, countView, modelField, readModel } from './model.js';
import { readFound } from './needs.js';
import { readMiss, readSide, wouldDecide } from './stakes.js';
import { parseNumber, typeIn, typesIn, keepTyping, saveDay, wouldEnd, oddities, savedText, importFile, expectFile, exampleFile, openDays } from './numbers.js';
import { Saver, SaveConflict } from './persist.js';
import { TABS, blocksView, chatView, draftView, editorView, flowStrip, homeList, howView, permission, profitText, profitView, tabBar, waitingCount } from './views.js';
import { APART, MAX_APART, checkSubject, sameSubject, subjectName, takenText } from '../src/apart.js';
import { BEACH } from '../src/beachhead.js';
import { judge } from '../src/leverage.js';
import { MODEL, SHAPES, WHAT_IFS } from '../src/model.js';
import { and } from '../src/util.js';
import { feedback } from './feedback/layer.js';

const $ = id => document.getElementById(id);
let clock = () => new Date().toISOString();
const narrow = window.matchMedia('(max-width: 860px)');
const mouse = window.matchMedia('(hover: hover) and (pointer: fine)');

/* Ideas to start from, for someone who wants to see how it goes first. */
const IDEAS = ['Meal plans for busy families, €6 a month', 'Bookkeeping help for freelancers', 'Bike repairs at people’s homes'];

/* The steps while the owner arranges them: what editorView shows, whether they are open and from which button,
   and whether the team goes on when they are put away. kind and blank are about what the team takes apart: what the
   owner just chose, and whether it is another one. */
const arranging = (more = {}) => ({ open: false, go: false, add: null, mode: '', shared: null, edit: '', fresh: '', kind: null, blank: false, ...more });

/* The state of the screen. The business itself is in h. */
const ui = {
  connected: false, claude: false, granted: false, denied: false, phone: narrow.matches, tab: 'today', opened: {}, more: {}, asking: '', problem: '', busy: null,
  day: null, odd: [], error: {}, note: {}, person: {}, file: null, ahead: 0, found: null, passed: '', refused: null, steps: arranging(), map: newMap(), apart: newApart(), docs: newDocs(), saves: false,
  web: null, /* whether Claude can search the web from this page. null: not known yet */
};
let picked = null; /* the idea from the leverage map that the words on the start page are about */
let along = []; /* what somebody took apart, and takes along into the business they start */
let typed = {}; /* what is typed in fields the page draws, by field id, so that drawing again keeps it */
let sample = null, downloads = null, saver = null, h = null, bid = null;
let conflict = false, dirty = false, saving = null;
let businesses = [], listState = 'connecting';
let retryText = '', turnsShown = 0, starting = false;
const here = new Map(); /* businesses that are only in this page: nothing can be saved, or saving failed */

/* ---------- Claude ---------- */

const DENIED = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];

/** Claude's first words show that the page may use it: the hint about permission can go. */
function heard() {
  if (ui.granted) return;
  ui.granted = true;
  for (const hint of document.querySelectorAll('.permission')) hint.remove();
}

async function ask(input, o = {}) {
  try {
    const answer = await sample.json(input, { modelTier: o.modelTier, cache: o.cache, signal: o.signal, onText: e => { heard(); o.onText?.(e); } });
    heard();
    return answer;
  } catch (e) {
    if (DENIED.includes(e?.code)) ui.denied = true;
    throw e;
  }
}

/* A question for which Claude may search the web first: { text, sources }. */
ask.search = async (input, o = {}) => {
  try {
    const { text, sources } = await sample(input, { modelTier: o.modelTier, cache: o.cache, signal: o.signal, webSearch: true, onText: e => { heard(); o.onText?.(e); } });
    heard();
    return { text, sources: sources || [] };
  } catch (e) {
    if (DENIED.includes(e?.code)) ui.denied = true;
    if (e?.code === 'web_search_unavailable') ui.web = false;
    throw e;
  }
};
ask.canSearch = async () => { await claudeReady; return ui.web === true; };

function message(e, unknown = 'Something went wrong. Try again.') {
  if (e?.name === 'HarnessError') return h ? plain(h, e.message) : e.message;
  if (DENIED.includes(e?.code)) return 'This page may not use Claude, so the team can’t think. Close this page, open it again, and choose Allow when Claude asks.';
  switch (e?.code) {
    case 'rate_limited': return e.reason === 'usage_limit' ? 'Your Claude usage is used up for now. Try again when it resets.' : 'Claude is busy. Wait a minute, then try again.';
    case 'session_expired': return 'Sign in to Claude again, then try again.';
    case 'invalid_json': return 'Claude’s answer couldn’t be read. Try again.';
    case 'refused': return 'Claude didn’t want to answer this. Try again, or say it differently.';
    case 'prompt_too_large': return 'This business has grown too big to send to Claude in one go.';
    default:
  }
  if (e?.constructor === Error && e.message && !e.code) return e.message; /* our own words */
  console.error(e);
  return unknown;
}

/* ---------- small messages ---------- */

let toastTimer = null;
function toast(text, bad = false) {
  clearTimeout(toastTimer);
  /* An open dialog covers the rest of the page: the message goes in it. */
  const place = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  if ($('toast').parentElement !== place) place.append($('toast'));
  $('toast').textContent = text;
  $('toast').className = bad ? 'bad' : '';
  $('toast').hidden = !text;
  if (text) toastTimer = setTimeout(() => { $('toast').hidden = true; }, bad ? 12000 : 5000);
}

function notice(text, act = '', label = '') {
  $('notice').hidden = !text;
  $('notice-text').textContent = text;
  $('notice-do').hidden = !act;
  $('notice-do').dataset.act = act;
  $('notice-do').textContent = label;
}

/** Copies a text. Where the browser refuses, it is shown to copy by hand. */
async function copy(text, said = 'Copied.') {
  try {
    await navigator.clipboard.writeText(text);
    toast(said);
  } catch {
    $('copy-text').value = text;
    $('copy-box').showModal();
    $('copy-text').select();
  }
}

/* ---------- saving ---------- */

const metaOf = x => ({ name: x.workspace()?.name, stage: whereText(x, { lasting: true }), profit: profitText(x), turn: turnOf(x), team: x.activeAgents().length, guests: x.activeAgents().filter(a => a.outside).length });

function persist() {
  if (!h || conflict) return Promise.resolve();
  if (!saver) { here.set(bid, h.store); return Promise.resolve(); }
  dirty = true;
  saving ||= save({ h, bid });
  return saving;
}

async function save(target) {
  while (dirty && !conflict) {
    dirty = false;
    $('saved').textContent = 'Saving…';
    try {
      await saver.save(target.bid, target.h.store, metaOf(target.h));
      here.delete(target.bid);
      $('saved').textContent = 'Saved';
      if ($('notice-do').dataset.act === 'save') notice('');
    } catch (e) {
      $('saved').textContent = 'Not saved';
      if (e instanceof SaveConflict) {
        conflict = true;
        ui.busy?.ctl.abort(); /* what the team does from here on couldn't be kept */
        notice('This business was changed in another tab or on another device.', 'newest', 'Open the newest version');
      } else {
        here.set(target.bid, target.h.store);
        notice('Saving didn’t work. Keep this page open, or the latest changes are lost.', 'save', 'Save again');
      }
    }
  }
  saving = null;
}

/* Where the owner is, and what is typed but not sent, stays on this device for half a day: a phone may
   unload the page while its owner looks something up in another app. */
const KEEP = 'agent-harness-here';
const MINE = 'agent-harness-has-business';
const HALF_DAY = 12 * 3600 * 1000;
let typedNow = () => ({ idea: $('idea').value, picked, along, map: mapNow(), apart: apartNow(), bid, tab: ui.tab, day: ui.day, passed: ui.passed, doc: ui.docs.open ? ui.docs.id || 'all' : '', say: h ? $('say').value : '', typed: h ? typed : {} });

function keepTyped() {
  try {
    localStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), ...typedNow() }));
  } catch { /* a convenience: it works without */ }
}

function leftBehind() {
  try {
    const t = JSON.parse(localStorage.getItem(KEEP));
    return t && Date.now() - t.at < HALF_DAY ? t : {};
  } catch { return {}; }
}

/* ---------- drawing ---------- */

/** Puts HTML in a place, but only when it changed, and keeps what is typed there and where the owner was.
    Returns whether it changed. */
function draw(id, view) {
  const el = $(id), text = String(view);
  if (el.drawn === text) return false;
  const at = document.activeElement;
  const inside = at && at.id && el.contains(at) ? at.id : '';
  const range = inside && at.selectionStart != null ? [at.selectionStart, at.selectionEnd] : null;
  el.innerHTML = text;
  el.drawn = text;
  for (const f of el.querySelectorAll('[data-keep]')) if (f.type === 'radio') { if (f.name in typed) f.checked = typed[f.name] === f.value; } else if (f.id in typed) { f[f.type === 'checkbox' ? 'checked' : 'value'] = typed[f.id]; if (f.dataset.count) tally(f); }
  if (!inside) return true;
  if ($(inside) && !$(inside).disabled) {
    $(inside).focus({ preventScroll: true });
    if (range) try { $(inside).setSelectionRange(...range); } catch { /* not every field has a selection */ }
  } else if (el.tabIndex === -1) el.focus({ preventScroll: true });
  return true;
}

/** What is left of a business model with as many customers as its slider says. */
function tally(slider) {
  const id = slider.dataset.count, { model } = h.made.get(id), n = Number(slider.value), currency = h.policy().currency;
  $(`with-${id}`).innerHTML = String(countView(model, n, currency));
  slider.setAttribute('aria-valuetext', countOf(model, n, currency).says);
}

function show(view) {
  putAway();
  if ($('map').open) $('map').close();
  if ($('apart').open) $('apart').close();
  if ($('docs').open) { ui.docs = newDocs(); $('docs').close(); }
  $('home').hidden = view !== 'home';
  $('biz').hidden = view !== 'biz';
  $('back').hidden = view !== 'biz';
  $('brand').hidden = view === 'biz';
  $('saved').textContent = '';
  window.scrollTo(0, 0);
}

function homeItems() {
  const only = [...here].map(([id, store]) => ({ id, ...metaOf(new Harness({ store, now: clock })), savedAt: '' }));
  return [...only, ...businesses.filter(b => !here.has(b.id))];
}

function renderHome() {
  const items = homeItems();
  const say = text => `<p class="mut">${text}</p>`;
  draw('list', items.length ? homeList(items, listState)
    : ['connecting', 'loading'].includes(listState) ? say('Loading…')
      : listState === 'none' ? say('Businesses can’t be saved in this view.')
        : listState === 'error' ? say('Your businesses couldn’t be loaded. Open this page again later.')
          : listState === 'slow' ? say('Your businesses can’t be reached yet. They appear here once they load.')
            : say('None yet. Your first one appears here.'));
  let had = false;
  try {
    had = localStorage.getItem(MINE) === '1';
    if (listState === 'ok') { had = items.length > 0; localStorage.setItem(MINE, had ? '1' : ''); }
  } catch { /* then the list shows below until it has loaded */ }
  /* Someone who has a business comes for that, not for a new one. But nothing moves while they type. */
  const first = items.length > 0 || had;
  if ($('idea').value || document.activeElement === $('idea')) return;
  if (first !== ($('home').firstElementChild === $('mine'))) $('home')[first ? 'prepend' : 'append']($('mine'));
  $('start-title').textContent = first ? 'Start another business' : 'Start a business';
}

function render() {
  if (!h) return;
  const app = appState(h);
  const talking = !app.agreedAt;
  const running = !!ui.busy && ui.busy.kind === 'run';
  if (ui.steps.open) draw('editor-body', editorView(h, ui));
  if (ui.docs.open) draw('docs-body', docsView(h, ui));
  $('biz-name').textContent = h.workspace()?.name || 'A business';
  $('where').textContent = running ? 'The team is working' : whereText(h);
  $('where').hidden = !talking && ui.tab === 'today'; /* there the flow shows it */
  draw('profit', talking ? '' : profitView(h));
  $('talk').hidden = !talking;
  $('tabs').hidden = talking;
  $('panel').hidden = talking;
  $('flow').hidden = talking || ui.tab !== 'today';
  if (talking) {
    ui.ahead = app.draft && !app.problems.length ? questionsAfter(h) : 0;
    draw('chat', chatView(h, ui));
    draw('draft', draftView(h, ui));
    $('send').disabled = !!ui.busy || !sample;
    $('stop-talk').hidden = !ui.busy;
    $('keep-plan').hidden = !h.pve.root() || !!ui.busy;
    const shown = app.turns.length + (ui.busy ? 1 : 0);
    if (shown !== turnsShown) { turnsShown = shown; showTurn(); }
    return;
  }
  draw('tabs', tabBar(ui.tab, waitingCount(h)));
  if (ui.tab === 'today' && draw('flow', flowStrip(h, ui))) centre();
  $('panel').setAttribute('aria-labelledby', `tab-${ui.tab}`);
  draw('panel', TABS.find(t => t[0] === ui.tab)[2](h, ui));
  tick();
}

/** Where the flow doesn't fit, it scrolls sideways: the station where the business is, is in the middle. */
function centre() {
  const line = $('line'), now = line?.querySelector('.now');
  if (now) line.scrollLeft = now.offsetLeft - (line.clientWidth - now.offsetWidth) / 2;
}

/** Brings the newest question into view, with the answers to it and the box to type in where that fits. */
function showTurn() {
  const msgs = $('chat').querySelectorAll('.msg');
  if (turnsShown < 3 || !msgs.length) return;
  const last = msgs[msgs.length - 1], end = $('say-form').getBoundingClientRect().bottom;
  const fits = end - last.getBoundingClientRect().top < window.innerHeight;
  (fits ? $('say-form') : last).scrollIntoView({ block: fits ? 'end' : 'start' });
}

function tick() {
  for (const [busy, place] of [[ui.busy, $('elapsed')], [ui.map.busy, $('map-elapsed')], [ui.apart.busy, $('apart-elapsed')]]) {
    if (!busy || !place) continue;
    const s = Math.round((Date.now() - busy.started) / 1000);
    place.textContent = s < 90 ? `${s} ${s === 1 ? 'second' : 'seconds'} so far.` : `${Math.round(s / 60)} minutes so far.`;
  }
}
setInterval(tick, 1000);

/** Goes to a tab, and to one thing in it. */
function go(tab, id = '') {
  ui.tab = tab;
  if (/^made-/.test(id) && !madeList(h).ids.includes(id)) ui.more.made = true;
  if (id) ui.opened[/^round-/.test(id) ? `meet-${id}` : id] = true;
  render();
  const at = id && ($(`at-${id}`) || $(id));
  if (at) at.scrollIntoView({ block: 'start' });
  else window.scrollTo(0, Math.min(window.scrollY, $('biz-head').offsetTop + $('biz-head').offsetHeight));
}

const toTop = () => window.scrollTo(0, 0);

/* ---------- the interview and the team's work ---------- */

/** What went wrong, for on the screen. A stop by the owner isn't wrong. */
function failed(e) {
  if (e?.code === 'cancelled') return;
  if (e?.code && !DENIED.includes(e.code)) heard();
  ui.problem = e?.name === 'HarnessError' ? 'An agent’s answer didn’t follow the rules, even on the second try. Try again.' : message(e, 'Claude couldn’t answer just now. Try again.');
}

async function talk(text) {
  if (ui.busy || !sample || !h) return;
  const mine = h, ctl = new AbortController();
  const busy = { kind: 'talk', ctl, started: Date.now(), said: text, text: '' };
  ui.busy = busy;
  ui.problem = '';
  retryText = text;
  render();
  try {
    const app = await interviewTurn(h, ask, text, {
      signal: ctl.signal,
      onText: ({ text: json }) => {
        const m = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(json);
        if (!m || ui.busy !== busy) return;
        try { busy.text = JSON.parse(`"${m[1].replace(/\\$/, '')}"`); } catch { return; }
        if ($('live') && busy.text) { $('live').textContent = busy.text; $('live').classList.remove('wait'); }
      },
    });
    if (h === mine) {
      if ($('say').value.trim() === text) $('say').value = '';
      $('status').textContent = app.turns[app.turns.length - 1].text;
    }
  } catch (e) {
    if (h === mine) {
      failed(e);
      if (!ui.problem && text && !$('say').value) $('say').value = text; /* stopped: the answer is there to change */
    }
  }
  if (ui.busy === busy) ui.busy = null;
  if (h !== mine) return;
  render();
  persist();
}

/** The team works by itself until it needs the owner. What a new test needs counted, an owner who types
    the numbers in is asked for without a question first. */
async function work() {
  if (ui.busy || !sample || !h) return;
  const mine = h, ctl = new AbortController();
  const busy = { kind: 'run', ctl, started: Date.now(), step: null, done: 0, of: 0 };
  ui.busy = busy;
  ui.problem = '';
  render();
  const now = () => h === mine && ui.busy === busy;
  /* What the last agent's answer leads to shows once it is saved, all at once. */
  const progress = p => {
    if (!now()) return;
    Object.assign(busy, p);
    if (!p.of || p.done < p.of) render();
    else if ($('count')) $('count').textContent = `${p.done} of ${p.of} agents ready. `;
  };
  try {
    do {
      keepTyping(mine);
      await run(mine, ask, { signal: ctl.signal, onProgress: progress, onStep: () => { if (now()) render(); }, onLook: of => { busy.looks = of; if (now()) render(); }, save: persist });
    } while (now() && !ctl.signal.aborted && keepTyping(mine));
  } catch (e) {
    if (now() && !busy.changed) failed(e);
  }
  if (ui.busy === busy) ui.busy = null;
  if (h !== mine) return;
  render();
  persist();
  if (busy.again) work();
  else if (!ui.problem && !ctl.signal.aborted) $('status').textContent = `The team is done for now. ${whereText(h).replace(/[^.?!]$/, '$&.')}`;
}

/** Something the owner decides. When that gives the team something to do, the team goes on with it.
    Returns whether it went well. */
function act(fn, { start = true, at = null } = {}) {
  const idle = nextStep(h).kind === 'wait';
  try {
    fn();
  } catch (e) {
    toast(message(e), true);
    render();
    persist(); /* part of it may have been done */
    if (at) $(at(e.message))?.focus();
    return false;
  }
  ui.asking = '';
  ui.problem = '';
  toast('');
  render();
  persist();
  if (start && idle && nextStep(h).kind !== 'wait') work();
  return true;
}

/* ---------- the leverage map ---------- */

/* How many ideas stay to look at again. */
const IDEAS_KEPT = 12;

const mapNow = () => ({ open: ui.map.open, view: ui.map.view, picks: ui.map.picks, words: ui.map.words, wrong: ui.map.wrong, ideas: ui.map.ideas, fresh: ui.map.fresh });

function drawMap() {
  if (!ui.map.open) return;
  draw('map-body', mapView(ui, permission(ui)));
  tick();
}

/** Opens the map over the page, where it was. */
function openMap() {
  ui.map.open = true;
  $('map').showModal();
  drawMap();
  mapTop();
}
function mapTop() {
  $('map').scrollTop = 0;
  $('map-title').focus({ preventScroll: true });
}

/** The map is put away. What Claude was still looking for isn't needed any more. */
function mapClosed() {
  if (!ui.map.open) return;
  ui.map.busy?.ctl.abort();
  Object.assign(ui.map, { open: false, busy: null, problem: '' });
  keepTyped();
  if (!picked) $('to-map').focus({ preventScroll: true });
}

/** Claude looks for ideas with the changes that are picked. */
async function find() {
  const m = ui.map;
  if (m.busy) return;
  const busy = { ctl: new AbortController(), started: Date.now() };
  Object.assign(m, { busy, problem: '' });
  drawMap();
  try {
    await claudeReady;
    const ideas = sample ? await findIdeas(ask, { picks: m.picks, words: m.words, wrong: m.wrong, seen: m.ideas.map(x => x.title) }, { signal: busy.ctl.signal }) : [];
    if (m.busy !== busy) return;
    m.busy = null;
    if (ideas.length) Object.assign(m, { view: 'ideas', ideas: [...ideas, ...m.ideas].slice(0, IDEAS_KEPT), fresh: ideas.length });
    drawMap();
    if (ideas.length) mapTop();
    keepTyped();
  } catch (e) {
    if (m.busy !== busy) return;
    m.busy = null;
    if (e?.code !== 'cancelled') m.problem = e?.name === 'HarnessError' ? 'What Claude found didn’t start at no cost, even on the second try. Try again, or pick other changes.' : message(e, 'Claude couldn’t answer just now. Try again.');
    drawMap();
  }
}

/** The idea that goes with the words on the start page, or none any more. */
function pick(idea) {
  picked = idea;
  draw('picked', idea ? pickedView(idea) : '');
  $('picked').hidden = !idea;
  draw('to-map', mapWay(!!idea));
}

/* ---------- taking a business apart, before there is one ---------- */

/* How many stay on this device when nothing can be saved. */
const APART_KEPT = 12;

/* What is saved in the viewer's own space comes back from there: only the one that is open stays here too. */
const apartNow = () => { const { busy, problem, asking, done, ...a } = ui.apart; return { ...a, done: saver ? done.filter(x => x.id === a.seen) : done.slice(0, APART_KEPT) }; };
const stored = new Set(); /* the ones that were saved, by id */

function drawApart() {
  draw('to-apart', apartWay(ui.apart.done));
  if (!ui.apart.open) return;
  draw('apart-body', apartView(ui, permission(ui)));
  tick();
}

/** Opens it over the page, where it was. */
function openApart() {
  ui.apart.open = true;
  $('apart').showModal();
  drawApart();
  apartTop();
}
function apartTop() {
  $('apart').scrollTop = 0;
  $('apart-title').focus({ preventScroll: true });
}

/** It is put away. What Claude was still taking apart isn't needed any more. */
function apartClosed() {
  if (!ui.apart.open) return;
  ui.apart.busy?.ctl.abort();
  Object.assign(ui.apart, { open: false, busy: null, problem: '', asking: '' });
  toast('');
  drawApart();
  keepTyped();
  if (!along.length) $('to-apart').focus({ preventScroll: true });
}

/** Claude takes apart what is filled in, after looking it up when that may. */
async function takeItApart() {
  const a = ui.apart;
  if (a.busy) return;
  let of;
  try { of = checkSubject(subjectNow(a)); } catch (e) { missing(`apart-${subjectField(e.message)}`, e.message); return; }
  const busy = { ctl: new AbortController(), started: Date.now(), phase: 'apart', of };
  toast('');
  Object.assign(a, { busy, problem: '' });
  drawApart();
  try {
    await claudeReady;
    const got = sample ? await takeApart(ask, of, { signal: busy.ctl.signal, onPhase: phase => { if (a.busy === busy) { busy.phase = phase; drawApart(); } } }) : null;
    if (a.busy !== busy) return;
    a.busy = null;
    if (got) {
      const x = { id: `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, at: clock(), ...got }, old = a.done.filter(y => y.id === a.redo || sameSubject(y.apart.of, of));
      Object.assign(a, { view: 'found', seen: x.id, redo: '', done: [x, ...a.done.filter(y => !old.includes(y))] });
      if (along.some(y => old.some(z => z.id === y.id))) bringSeen(old);
      keepOne(x, old);
    }
    drawApart();
    if (got) apartTop();
    keepTyped();
  } catch (e) {
    if (a.busy !== busy) return;
    a.busy = null;
    if (e?.code !== 'cancelled') a.problem = e?.name === 'HarnessError' ? 'What Claude made of it didn’t hold up, even on the second try. Try again, or say more about it.' : message(e, 'Claude couldn’t answer just now. Try again.');
    drawApart();
  }
}

/** Saves one, in the place of what there was about the same thing. */
async function keepOne(x, old = []) {
  if (!saver) return;
  try {
    await saver.keepApart(x);
    stored.add(x.id);
    for (const y of old) await saver.dropApart(y.id);
  } catch { toast('This couldn’t be saved. It stays here while the page is open.', true); }
}

/** What is saved, from this device or another. One that isn't saved yet stays in the list. This comes in every time
    anything is saved, so only a change in the list draws the page again, and not while the team works: it draws
    after every step already, and in between it isn't done yet. */
function gotApart(xs) {
  const a = ui.apart, ids = all => all.map(x => x.id).join(), done = [...a.done.filter(x => !xs.some(y => y.id === x.id) && !stored.has(x.id)), ...xs];
  for (const x of xs) stored.add(x.id);
  if (ids(done) === ids(a.done)) return;
  a.done = done;
  drawApart();
  if (h && !ui.busy) render();
}

/** What goes along with the words on the start page. */
function bring(xs) {
  along = xs;
  draw('taken', alongView(along));
  $('taken').hidden = !along.length;
}
/* The one that is open goes along, in the place of what there was about the same thing. */
const bringSeen = (old = []) => { const x = seenNow(ui.apart); bring([x, ...along.filter(y => !old.some(z => z.id === y.id) && !sameSubject(y.apart.of, x.apart.of))].slice(0, MAX_APART)); return x; };

/* ---------- the project documents ---------- */

/** Opens the documents over the page: one to read, or all of them, where the owner was. */
function openDocs(id = '') {
  const box = $('docs'), was = ui.docs.id;
  if (!ui.docs.open) ui.docs = { ...newDocs(), open: true, from: document.activeElement?.id || '' };
  else if (!was) ui.docs.top = box.scrollTop;
  ui.docs.id = id;
  if (id && !h.documents.about(h.documents.get(id)).seen) { h.documents.seen(OWNER, id); persist(); }
  if (!box.open) box.showModal();
  render();
  box.scrollTop = id ? 0 : ui.docs.top;
  ((!id && $(`b-doc-all-${was}`)) || $('docs-title')).focus({ preventScroll: true });
  keepTyped();
}

function docsClosed() {
  if (!ui.docs.open) return;
  const { from } = ui.docs;
  ui.docs = newDocs();
  if (ui.asking === 'close') ui.asking = '';
  toast('');
  if (!h) return;
  render();
  ($(from) || $('panel')).focus({ preventScroll: true });
  keepTyped();
}

/** The owner closes the project, or thinks about it: the question is where the final report comes. */
function askToClose() {
  ui.asking = 'close';
  openDocs();
  $('close-ask').scrollIntoView({ block: 'center' });
  $('close-ask').focus({ preventScroll: true });
}

/* Where this view can't save files, now or ever, the button for it goes. */
const NO_FILES = ['unavailable', 'not_granted', 'capability_disabled', 'capability_removed'];
const FILE = {
  rate_limited: 'That was too quick. Wait a moment, then save it again.', too_large: 'This is too big to save in one go. Save the documents one by one.',
  host_unavailable: 'Files can’t be saved here. Open this page in your browser or on a computer, or copy the text.',
};
/** Gives the owner a file, right in their tap. When they decide not to save it after all, that is that. */
async function saveFile(filename, data) {
  toast('');
  try {
    await downloads.save({ filename, data });
    toast('Saved.');
  } catch (e) {
    if (e?.code === 'declined') return;
    if (NO_FILES.includes(e?.code)) { ui.saves = false; render(); }
    toast(FILE[e?.code] || 'Saving didn’t work. You can copy the text instead.', true);
  }
}

/** Copies a document with its headings and tables, for a mail or a text of one's own, and as plain text for
    whatever takes nothing else. */
async function copyDoc(id) {
  const doc = h.documents.read(id), text = toMarkdown(doc);
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([toBody(doc)], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    toast('Copied.');
  } catch { await copy(text); }
}

/* ---------- arranging the steps ---------- */

/** Opens the steps over the page. Until they are put away, the team starts nothing because of them: half of
    a new order isn't one yet. */
function openSteps() {
  ui.steps = arranging({ open: true, from: document.activeElement?.id });
  $('editor').showModal();
  render();
  $('editor').scrollTop = 0;
  $('editor-title').focus();
}

function putAway() {
  ui.steps = arranging();
  if ($('editor').open) $('editor').close();
  toast('');
}

/** The steps are put away: the team goes on when they gave it something to do. */
function stepsDone() {
  if (!ui.steps.open) return;
  const { go: goes, from } = ui.steps;
  putAway();
  if (!h) return;
  render();
  $(from)?.focus({ preventScroll: true });
  if (!goes || nextStep(h).kind === 'wait') return;
  if (ui.busy) ui.busy.again = true; /* it is still putting down what the steps no longer have */
  else work();
}

/** What the team has in its hands now. When a change of the steps changes this, it starts again. */
function inHand() {
  const { kind, call, round } = ui.busy.step || {};
  if (kind === 'launch') return h.workflow.has('test') ? kind : 'gone';
  if (round) return h.meeting.get(round).state === 'void' ? 'gone' : round;
  if (!call) return '';
  const met = h.meeting.openOn(call.work, call.subject);
  return met ? met.id : JSON.stringify([nextStep(h).call, h.workflow.stepFor(call.work, call.subject)]);
}

/** What is open in the steps, in place of what was. */
const opened = (more = {}) => { ui.steps = arranging({ open: true, go: ui.steps.go, from: ui.steps.from, ...more }); };

/** A change of the steps. A team that had nothing to do, or that was busy with what changed, goes on once they
    are put away; one that the owner stopped doesn't. Returns whether it went well. */
function arrange(fn, more) {
  const busy = ui.busy && ui.busy.kind === 'run' && !ui.busy.ctl.signal.aborted ? ui.busy : null;
  const had = busy && inHand();
  const idle = !ui.busy && nextStep(h).kind === 'wait';
  if (!act(() => { fn(); opened(more); }, { start: false })) return false;
  if (idle) ui.steps.go = true;
  if (busy && inHand() !== had) {
    busy.changed = true;
    ui.steps.go = true;
    busy.ctl.abort();
  }
  return true;
}

/** Something opened or closed in the steps, where the owner looks next. */
function lookAt(id, block = 'nearest') {
  render();
  $(id)?.scrollIntoView({ block });
  $(id)?.focus({ preventScroll: true });
}

/** Plugs a step in, and shows it in its place. */
function plugIn(what) {
  const { add } = ui.steps;
  const had = new Set(h.workflow.get().steps.map(s => s.id));
  if (!arrange(() => h.workflow.plug(OWNER, what, add ? { at: add } : {}))) return false;
  ui.steps.fresh = h.workflow.get().steps.find(s => !had.has(s.id)).id;
  lookAt(`block-${ui.steps.fresh}`, 'center');
  return true;
}

/** Moves a step. It stays where it is on the screen, so that the next tap moves it on. */
function shift(d, arrow, other) {
  const top = () => $(`block-${d.id}`).getBoundingClientRect().top;
  const was = top();
  if (!arrange(() => h.workflow.move(OWNER, d.id, Number(d.to)), { fresh: d.id })) return;
  $('editor').scrollTop += top() - was;
  if ($(`b-${arrow}-${d.id}`).disabled) $(`b-${other}-${d.id}`).focus({ preventScroll: true });
}

/** What is filled in about a step. own: a step of the owner's own, with everything that makes it. */
function stepFields(id, { own, make }) {
  const f = k => `s-${id}-${k}`;
  return {
    ...(own ? { name: field(f('name')), task: field(f('task')), parts: field(f('parts')).split('\n').map(p => p.trim()).filter(Boolean), seen: ticked(f('seen')) } : {}),
    ...(make ? { ...($(f('repeat')) ? { repeat: field(f('repeat')) } : {}), ask: ticked(f('ask')) } : {}),
    ...(id === APART ? { of: readSubject(f, { field, ticked }, ui.web, h.workflow.step(id).of) } : {}),
  };
}

/** Says what a step of the owner's own still misses. */
function incomplete(id) {
  if (!field(`s-${id}-name`)) missing(`s-${id}-name`, 'Give the step a name.');
  else if (!field(`s-${id}-task`)) missing(`s-${id}-task`, 'Say what the team should make.');
  else return false;
  return true;
}

function forget(start) { for (const id of Object.keys(typed)) if (id.startsWith(start)) delete typed[id]; }

/** Saves what the owner wrote instead of the team. of: what it starts from, when there are more than one. */
function writeMade(step, of) {
  const s = h.made.stepOf(step), was = of ? h.made.get(of) : h.made.latest(step), how = { field, ticked, number: parseNumber };
  const title = field(`w-${step}-title`);
  const parts = s.parts.map((name, i) => ({ name, text: field(`w-${step}-${i}`) }));
  const empty = s.beach ? -1 : parts.findIndex(p => !p.text), groups = s.beach ? readBeach(step, (was || {}).beach, how) : {};
  if (!title) missing(`w-${step}-title`, 'Give it a title.');
  else if (groups.at) missing(groups.at, groups.text);
  else if (empty >= 0) missing(`w-${step}-${empty}`, s.parts.length > 1 ? `Fill in “${s.parts[empty]}” too.` : 'Write the text first.');
  else if (act(() => h.made.save(OWNER, step, {
    title, parts, ...(s.sheet ? { sheet: readSheet(step, how) } : {}), ...(s.model ? { model: readModel(step, (was || {}).model, how) } : {}), ...(s.apart ? { apart: readTaken(step, was, how) } : {}), ...(s.beach ? { beach: groups.beach } : {}),
  }), { at: refusal => (s.apart ? takenField(step, refusal, field) : s.model ? modelField(step, refusal, field) : fieldOf(step, refusal)) })) {
    forget(`w-${step}-`);
    toast(h.made.latest(step).status === 'trying' ? (s.beach ? 'Saved. Now ask a few people.' : 'Saved. Now try it once.') : 'Saved. The team works from yours now.');
    return true;
  }
  return false;
}

/* ---------- agents from outside ---------- */

/** Adds an agent from outside, or saves what the owner changed about one. */
function saveGuest(id, how) {
  const f = k => `out-${id}-${k}`;
  const x = { name: field(f('name')), how, ...(how === 'hand' ? { app: field(f('app')), link: field(f('link')) } : { instructions: field(f('text')) }) };
  let a = null;
  const wrong = refusal => f(/ link /.test(refusal) ? 'link' : /instructions/.test(refusal) ? 'text' : 'name');
  if (!act(() => { a = id === 'new' ? addOutside(h, x) : changeOutside(h, id, x); }, { at: wrong })) return;
  forget(f(''));
  const name = called(h, a.id), left = (a.left || []).map(one => called(h, one));
  toast(id !== 'new' ? 'Saved.' : a.status !== 'active' ? `${name} waits for a place on the team.`
    : `${name} is on the team${left.length ? `, and ${left.join(' and ')} makes room` : ''}. ${turns(h).some(t => t.agent === a.id) ? 'Its first question waits for you under Today.'
      : inMeeting(h, a.id) ? 'It joins the meeting that is going on.' : 'It takes part from the next meeting on.'}`);
}

/* Which question a button is about: the meeting, the agent and the stage, as passCard names them. */
const asked = id => { const [round, agent] = id.split(':'); return { round, agent, name: called(h, agent), place: placeOf(h.agent(agent)) }; };

/** Copies something for an agent in another app, and shows what comes next. */
function passOn(id, text) {
  const { place } = asked(id);
  const copying = copy(text, `Copied. Now paste it in ${place || 'the other app'}.`);
  ui.passed = id;
  render();
  keepTyped();
  return copying;
}

/** Hands in what the owner pasted. What the agent has to do again shows with its question. */
function handOver(id) {
  const { round, agent, name } = asked(id), box = `pass-${id}`;
  let no = null;
  const ok = act(() => {
    try { handIn(h, agent, round, field(box)); } catch (e) {
      if (e?.name === 'HarnessError') no = { id, reason: e.message };
      delete typed[box];
      throw e;
    }
  }, { at: () => box });
  if (ok) {
    Object.assign(ui, { passed: '', refused: null });
    delete typed[box];
    render();
    toast(`${name}’s part is in.`);
    toTop();
  } else if (no) {
    Object.assign(ui, { passed: '', refused: no });
    toast('');
    render();
    $(`b-copy-again-${id}`)?.focus();
  }
  keepTyped();
}

/** What the owner measured when they tried an idea. It is shown with what it means first, because it decides
    and can't be changed later. */
function tried(id, sure) {
  const f = k => `try-${id}-${k}`;
  const { sheet } = h.made.get(id);
  const [before, after, minutes] = ['before', 'after', 'minutes'].map(k => (field(f(k)) ? parseNumber(field(f(k))) : null));
  for (const [k, value, text] of [['before', before, 'Fill in what you measured before the change.'], ['after', after, 'Fill in what you measured after the change.'], ['minutes', minutes ?? 0, '']]) {
    if (value === null) { missing(f(k), text); return; }
    if (Number.isNaN(value)) { missing(f(k), 'Fill in a number, like 40 or 12.5.'); return; }
  }
  if (!sure) {
    try { ui.found = judge(sheet.measure, before, after); } catch (e) { missing(f(/ after the change/.test(e.message) ? 'after' : 'before'), message(e)); return; }
    toast('');
    ui.asking = `tried:${id}`;
    render();
    $(`b-tried-${id}`).focus();
    return;
  }
  if (!act(() => h.made.tried(OWNER, id, { before, after, minutes, note: field(f('note')) }))) return;
  forget(`try-${id}-`);
  toTop();
}

/** What people did, of the groups the owner asked. A part of it is saved at once. What decides who comes first is
    shown before it counts: n is the group the owner picks, or none when the numbers do. */
function askedPeople(id, n, sure) {
  const m = h.made.get(id), number = parseNumber;
  if (sure) {
    const { counts, best, most } = ui.found;
    if (!act(() => h.made.asked(OWNER, id, counts, n === 'none' ? {} : { pick: Number(n) }))) return;
    forget(`ask-${id}-`);
    const now = h.made.beachNow();
    toast(best || (most && now && now.id === id) ? `Saved. The team works for “${now.group.name}” first now.` : h.workflow.has(BEACH) ? 'Saved. The team looks for others.' : 'Saved.');
    toTop();
    return;
  }
  const x = readAsked(m, { field, number });
  if (x.at) { missing(x.at, x.text); return; }
  const found = decidedBy(m, x.counts);
  if (found) {
    ui.found = found;
    toast('');
    ui.asking = `asked:${id}`;
    render();
    $('panel').querySelector('.card.you .primary')?.focus();
    return;
  }
  if (!act(() => h.made.asked(OWNER, id, x.counts))) return;
  forget(`ask-${id}-`);
  toast(`Saved. Now ask ${and(leftToAsk(h.made.get(id)))}.`);
}

/** What people did with the versions that stand side by side. A part of it can be saved while it goes on. What the numbers
    decide is shown before it counts. note: what should be different, when none of them wins. */
function besides(id, sure) {
  const t = h.tries.get(id);
  if (sure) {
    const { rows, after } = ui.found, note = field(`side-${id}-note`), was = t.name;
    if (!act(() => { h.tries.fill(OWNER, id, rows, { done: true }); if (note && after.state === 'done' && !after.end.best) h.tries.again(OWNER, id, note); })) return;
    forget(`side-${id}-`);
    const { state, end, go } = h.tries.get(id);
    toast(state === 'open' ? (go.again ? 'Saved. The best one goes once more, to other people.' : 'Saved. The next ones go to people now.') : end.best && t.kind === 'make' ? `Saved. The team works from “${h.tries.title(t, end.best).replace(/[.]$/, '')}” now.` : note ? `Saved. The team makes others for “${was}”.` : 'Saved. The team knows it now.');
    toTop();
    return;
  }
  const x = readSide(h, t, { field, number: parseNumber }, true);
  if (x.at) { missing(x.at, x.text); return; }
  try { ui.found = wouldDecide(h, id, x.rows); } catch (e) { toast(message(e), true); return; }
  toast('');
  ui.asking = `side:${id}`;
  render();
  $('panel').querySelector('.card.you .primary')?.focus();
}

/** What the owner sees the group do that the team captures now, once a week. */
function countedPeople(id) {
  const x = readCounts(h.made.get(id), { field, number: parseNumber });
  if (x.at) { missing(x.at, x.text); return; }
  if (!act(() => h.made.asked(OWNER, id, { [h.made.get(id).focus.n]: x.row }))) return;
  forget(`count-${id}-`);
  toast(wentText(h));
}

/* ---------- opening and leaving a business ---------- */

/* The open business is in the address, so that the browser's Back leads to the list and a reload comes
   back to the same place. */
const inAddress = () => (/^#(b-[a-z0-9-]+)$/.exec(location.hash) || [])[1] || '';
function address(id) { if (inAddress() !== id) location.hash = id ? `#${id}` : ''; }

function enter(store, id, was = {}) {
  const left = leftBehind();
  const from = was.bid === id ? was : left.bid === id ? left : {};
  h = new Harness({ store, now: clock });
  bid = id;
  conflict = false;
  typed = { ...from.typed };
  turnsShown = 0;
  retryText = '';
  Object.assign(ui, {
    tab: from.tab || 'today', opened: { ...from.opened }, more: { ...from.more }, asking: from.asking || '', day: from.day || null,
    problem: '', busy: null, odd: [], error: {}, note: {}, person: {}, file: null, found: null, passed: from.passed || '', refused: null,
  });
  $('say').value = from.say || '';
  toast('');
  if ($('notice-do').dataset.act) notice('');
  show('biz');
  if (saver) address(id);
  return from;
}

/** Time passes while the page is closed or in the background: a test may have run out of days. */
function catchUp() {
  if (!h || ui.busy) return;
  const before = h.store.eventCount();
  speaksLike(h);
  h.tick();
  render();
  if (h.store.eventCount() !== before) persist();
}

async function openBusiness(id, was) {
  ui.busy?.ctl.abort();
  await saving;
  toast('Opening…');
  try {
    if (!here.has(id) && !saver) throw new Error('This business can’t be opened in this view.');
    const { doc } = enter(here.get(id) || await saver.load(id), id, was);
    catchUp();
    if (here.has(id)) persist();
    if (doc === 'all' || (doc && h.store.get('document', doc))) openDocs(doc === 'all' ? '' : doc);
  } catch (e) {
    toast(message(e), true);
    address(bid || '');
  }
}

async function goHome() {
  putAway();
  ui.tab = 'today'; /* that is where it opens again, with what was typed */
  keepTyped();
  ui.busy?.ctl.abort();
  await persist();
  h = null;
  bid = null;
  typed = {};
  ui.busy = null;
  if ($('notice-do').dataset.act) notice('');
  toast('');
  show('home');
  address('');
  renderHome();
}

/* ---------- what the owner taps ---------- */

const field = id => String(typed[id] ?? ($(id) || document.querySelector(`input[name="${id}"]:checked`))?.value ?? '').trim();
const ticked = id => typed[id] ?? $(id)?.checked ?? false;
/** Where the cursor goes in a question with buttons to tap: the one that is chosen, or else the first. */
const tapOf = id => (document.querySelector(`input[name="${id}"]:checked`) || document.querySelector(`input[name="${id}"]`))?.id;
/** Something has to be filled in first: say what, and put the cursor there. */
function missing(id, text) {
  const at = $(id), shut = at && at.closest('details:not([open])');
  if (shut) { ui.opened[shut.id] = true; shut.open = true; }
  toast(text, true);
  at?.focus();
}

const ACTIONS = {
  open: d => openBusiness(d.id),
  newest: () => openBusiness(bid, { ...typedNow(), opened: ui.opened, more: ui.more }),
  save: () => persist(),
  idea: d => { $('idea').value = d.text; pick(null); $('idea').focus(); },
  /* the leverage map */
  map: () => openMap(),
  'map-close': () => $('map').close(),
  pick: d => { const m = ui.map; m.picks = m.picks.includes(d.id) ? m.picks.filter(x => x !== d.id) : [...m.picks, d.id]; drawMap(); keepTyped(); },
  find: () => find(),
  'find-stop': () => ui.map.busy?.ctl.abort(),
  'map-back': () => { Object.assign(ui.map, { view: 'map', problem: '' }); drawMap(); mapTop(); },
  'map-ideas': () => { Object.assign(ui.map, { view: 'ideas', problem: '' }); drawMap(); mapTop(); },
  'take-idea': d => {
    const idea = ui.map.ideas[d.n];
    pick(idea);
    $('idea').value = idea.idea;
    $('map').close();
    keepTyped();
    $('start').focus({ preventScroll: true });
    $('start-form').scrollIntoView({ block: 'center' });
  },
  'drop-idea': () => { pick(null); keepTyped(); $('idea').focus(); },
  /* taking a business apart */
  apart: () => openApart(),
  'apart-close': () => $('apart').close(),
  'apart-kind': d => { ui.apart.kind = d.id; delete typed['apart-look']; drawApart(); keepTyped(); },
  'apart-shape': d => {
    const text = $(d.to).value = typed[d.to] = `${SHAPES[d.id].name}. ${SHAPES[d.id].what}`;
    if (d.to === 'apart-model') ui.apart.model = text;
    keepTyped();
    $(d.to).focus();
  },
  'apart-go': () => takeItApart(),
  'apart-stop': () => ui.apart.busy?.ctl.abort(),
  'apart-open': d => { Object.assign(ui.apart, { view: 'found', seen: d.id, problem: '', asking: '' }); drawApart(); apartTop(); keepTyped(); },
  'apart-form': () => { Object.assign(ui.apart, { view: 'form', problem: '', asking: '', name: '', site: '', idea: '', model: '', more: '', look: {}, redo: '' }); forget('apart-'); drawApart(); apartTop(); keepTyped(); },
  /* The same one over, in its place: its fields as they were, to add its website or to say more. */
  'apart-redo': () => {
    const { id, apart: { of } } = seenNow(ui.apart);
    ACTIONS['apart-form']();
    Object.assign(ui.apart, { redo: id, kind: of.kind, site: of.site, more: of.more, [of.kind === 'business' ? 'name' : of.kind]: of.text, look: { [of.kind]: true } });
    drawApart();
    keepTyped();
    $(`apart-${of.kind === 'business' ? 'site' : of.kind}`).focus();
  },
  'apart-copy': () => copy(takenText(seenNow(ui.apart), { you: true })),
  'apart-ask': () => { ui.apart.asking = 'drop'; drawApart(); $('b-apart-keep').focus({ preventScroll: true }); },
  'apart-keep': () => { ui.apart.asking = ''; drawApart(); },
  'apart-drop': async d => {
    const a = ui.apart;
    if (saver) await saver.dropApart(d.id);
    Object.assign(a, { view: 'form', seen: '', asking: '', done: a.done.filter(x => x.id !== d.id) });
    bring(along.filter(x => x.id !== d.id));
    drawApart();
    apartTop();
    keepTyped();
  },
  'apart-idea': d => {
    const x = bringSeen();
    pick(null);
    $('idea').value = x.rebuild[d.n].idea;
    $('apart').close();
    apartClosed();
    $('start').focus({ preventScroll: true });
    $('start-form').scrollIntoView({ block: 'center' });
  },
  'apart-use': () => {
    bringSeen();
    $('apart').close();
    apartClosed(); /* now, and not when the page hears of it: that would wipe what is said here */
    $('start-form').scrollIntoView({ block: 'center' });
    $('idea').focus({ preventScroll: true });
    toast($('idea').value.trim() ? 'It goes along with your idea.' : 'Now say what your own idea is. This goes along with it.');
  },
  'apart-off': d => { bring(along.filter(x => x.id !== d.id)); keepTyped(); $('idea').focus(); },
  /* and in a business: the step that does it, or what the owner took apart before there was one */
  'add-apart': d => {
    openSteps();
    if (!h.workflow.has(APART) && !plugIn(APART)) return;
    ACTIONS['edit-step']({ id: APART });
    if (d.n) { Object.assign(ui.steps, { kind: 'business', blank: true }); render(); $(`s-${APART}-name`).focus({ preventScroll: true }); }
  },
  'apart-in': d => {
    const x = ui.apart.done.find(y => y.id === d.id);
    if (act(() => h.made.save(OWNER, APART, { title: x.title, parts: x.parts, apart: x.apart, chosen: true }))) toast(`The team learns from ${subjectName(x.apart.of, { you: true })} now.`);
  },
  /* the plan */
  answer: d => talk(d.text),
  'retry-talk': () => talk(retryText),
  'stop-talk': () => ui.busy?.ctl.abort(),
  'read-plan': () => { ui.opened['draft-box'] = true; render(); $('draft').scrollIntoView({ block: 'start' }); },
  agree: () => { ui.tab = 'today'; if (act(() => agree(h))) toTop(); },
  reopen: () => { if (act(() => reopen(h))) { turnsShown = 0; showTurn(); } },
  'keep-plan': () => { ui.tab = 'plan'; if (act(() => keepPlan(h), { start: false })) toTop(); },
  'copy-plan': () => copy(planCopy(h)),
  'found-out': d => {
    const f = k => `wish-${d.id}-${k}`, known = field(f('how')), source = field(f('source'));
    if (!known) missing(f('how'), 'Choose what you found out.');
    else if (known !== 'no' && !source) missing(f('source'), known === 'heard' ? 'Say who told you.' : 'Say which numbers show it.');
    else if (act(() => h.pve.foundOut(OWNER, 'business', d.id, { known, source }))) { forget(f('')); toast(known === 'no' ? 'It is out of the plan.' : 'Saved. The team knows it now.'); }
  },
  'found-worth': d => {
    const f = k => `worth-${d.id}-${k}`, how = field(f('how')), source = field(f('source'));
    if (!how) missing(f('how'), 'Choose what you found out.');
    else if (!source) missing(f('source'), how === 'seen' ? 'Say which numbers show it.' : 'Say who told you.');
    else if (act(() => h.made.worth(OWNER, d.id, { ...readWorth(f, { field, number: parseNumber }), known: how === 'seen' ? 'seen' : 'heard', none: how === 'none', source }), { at: refusal => f(worthField(refusal)) })) { forget(f('')); toast('Saved. The team knows it now.'); }
  },
  checked: d => {
    const f = k => `check-${d.id}-${k}`, holds = field(f('holds')), saw = field(f('saw'));
    if (!holds) missing(f('holds'), 'Choose whether it holds.');
    else if (!saw) missing(f('saw'), 'Say what you looked at, and what you saw.');
    else if (act(() => h.tasks.checked(OWNER, `business:${d.id}`, { holds: holds === 'yes', saw }))) { forget(f('')); toast('Saved. The team knows it now.'); }
  },
  /* the team */
  go: () => work(),
  stop: () => { if (ui.busy) { ui.busy.stopping = true; ui.busy.ctl.abort(); render(); } },
  'retry-work': d => act(() => retryWork(h, d.id)),
  'retry-launch': d => act(() => retryLaunch(h, d.id)),
  'look-again': () => act(() => lookAgain(h)),
  /* agents from outside */
  'save-guest': d => saveGuest(d.id, d.n),
  'change-guest': d => { forget(`out-${d.id}-`); ACTIONS.ask({ id: `outside:${d.id}:${h.agent(d.id).outside.how}` }); },
  'guest-off': d => { const name = called(h, d.id); if (act(() => takeOff(h, d.id))) toast(`${name} is off the team. You can bring it back at any time.`); },
  'guest-back': d => { const name = called(h, d.id); if (act(() => bringBack(h, d.id))) toast(h.agent(d.id).status === 'active' ? `${name} is on the team again.` : `${name} waits for a place on the team.`); },
  'copy-question': d => { const { round, agent } = asked(d.id); ui.refused = null; return passOn(d.id, questionFor(h, agent, round)); },
  'copy-again': d => { const { round, agent } = asked(d.id); return passOn(d.id, askOnceMore(h, agent, round, ui.refused.reason)); },
  'hand-in': d => handOver(d.id),
  'go-without': d => {
    const { round, agent, name } = asked(d.id);
    if (act(() => h.meeting.excuse(OWNER, round, agent))) { delete typed[`pass-${d.id}`]; toast(`The team goes on without ${name}. It takes part again in the next meeting.`); toTop(); }
  },
  /* what the team made */
  'use-made': d => { if (act(() => h.made.use(OWNER, d.id))) toTop(); },
  'back-made': d => {
    const why = field(`change-${d.id}`);
    if (!why) missing(`change-${d.id}`, 'Say what should be different.');
    else if (act(() => h.made.back(OWNER, d.id, why))) { delete typed[`change-${d.id}`]; if (ui.tab === 'today') toTop(); }
  },
  'drop-made': d => act(() => h.made.drop(OWNER, d.id)),
  /* a business model */
  'found-must': d => {
    const [id, n] = d.id.split(':'), f = k => `must-${id}-${n}-${k}`, how = field(f('how')), source = field(f('source')), redo = how === 'wrong' && h.workflow.has(MODEL);
    if (!how) missing(f('how'), 'Choose what you found out.');
    else if (!source) missing(f('source'), { heard: 'Say who told you.', seen: 'Say which numbers show it.', wrong: 'Say how you found out.' }[how]);
    else if (act(() => h.made.learned(OWNER, id, Number(n), { known: how, source }))) {
      forget(f(''));
      toast(redo ? 'Saved. The team makes another one, that doesn’t rest on it.' : 'Saved. The team knows it now.');
      if (redo && ui.tab === 'today') toTop();
    }
  },
  'use-draft': d => {
    if (act(() => h.made.choose(OWNER, MODEL, d.id))) { toast(`The team works from “${h.made.latest(MODEL).title}” now.`); if (ui.tab === 'today') toTop(); }
  },
  'what-if': d => { const id = `change-${d.id}`, was = field(id); $(id).value = typed[id] = `${was ? `${was}\n` : ''}${WHAT_IFS[d.n]}`; keepTyped(); $(id).focus(); },
  'add-model': () => { openSteps(); plugIn(MODEL); },
  'write-made': d => { if (writeMade(d.id, d.of) && ui.tab === 'today') toTop(); },
  'copy-made': d => copy(h.made.text(d.id, { you: true })),
  /* the lowest hanging fruit, and the group that is captured first */
  asked: d => askedPeople(d.id, d.n, d.sure === 'yes'),
  counted: d => countedPeople(d.id),
  'copy-say': d => copy(h.made.get(d.id).beach.groups[d.n].say),
  'pick-group': d => {
    const n = field(`group-${d.id}`);
    if (!n) missing(`group-${d.id}`, 'Choose a group.');
    else if (act(() => h.made.pick(OWNER, d.id, Number(n)))) { delete typed[`group-${d.id}`]; toast(`The team works for “${h.made.beachNow().group.name}” first now.`); }
  },
  'other-groups': d => {
    if (act(() => h.made.back(OWNER, d.id, field(`others-${d.id}`) || 'These people aren’t the ones to begin with. Look for others.'))) { delete typed[`others-${d.id}`]; toast('The team looks for others.'); toTop(); }
  },
  /* the owner went on without who comes next, or took the step out, and wants them after all */
  'next-group': d => {
    if (!h.workflow.has(BEACH) && !plugIn(BEACH)) return;
    if (act(() => h.made.back(OWNER, d.id, 'Look for who comes next.'))) { toast('The team looks for who comes next.'); toTop(); }
  },
  'group-won': d => { if (act(() => h.made.onward(OWNER, d.id))) { toast(wentText(h)); toTop(); } },
  /* a smaller group, in which everybody needs the same */
  'narrow-group': d => {
    const x = readSmaller(h.made.get(d.id), { field, number: parseNumber });
    if (x.at) missing(x.at, x.text);
    else if (act(() => h.made.narrow(OWNER, d.id, x.change))) { forget(`small-${d.id}-`); toast(`The team works for “${h.made.beachNow().group.name}” now.`); }
  },
  /* what the people in a group need, now that the owner knows more about it */
  'found-need': d => {
    const [id, n, side] = d.id.split(':'), x = readFound(h.made.get(id), Number(n), side, { field, ticked }), due = h.made.remakes().length;
    if (x.at) missing($(x.at) ? x.at : tapOf(x.at), x.text);
    else if (act(() => h.made.needs(OWNER, id, Number(n), side, x.found))) {
      forget(`need-${id}-${n}-${side}-`);
      toast(h.made.remakes().length > due ? 'Saved. The team makes again what it made on that guess.' : 'Saved. The team knows it now.');
    }
  },
  /* what others don't see, and what the owner found out about it */
  'edge-save': () => {
    const b = readMine({ field });
    if (!b) missing('edge-most', 'Fill in what most people think about it.');
    else if (act(() => believes(h, b), { at: e => `edge-${beliefField(e) || 'most'}` })) { forget('edge-'); toast('Saved. The team looks for what follows from it.'); }
  },
  'edge-out': () => { if (act(() => believes(h, null))) toast('Your plan doesn’t say it any more.'); },
  'edge-later': () => { if (act(() => saveApp(h, { ...appState(h), edgeLater: true }), { start: false })) toast('You find it under Plan, whenever you like.'); },
  'found-edge': d => {
    const [from, which] = d.id.split(':'), x = readFoundOut(from, which, { field }), due = h.made.remakes('belief').length;
    let now = null;
    if (x.at) missing($(x.at) ? x.at : tapOf(x.at), x.text);
    else if (act(() => { now = h.edge.found(OWNER, which, x.found); })) {
      forget(`edge-${from}-${which}-`);
      toast(now.corner === 'edge' ? 'That is your edge. The team makes everything from it now.' : h.made.remakes('belief').length > due ? 'Saved. The team makes again what it made on that.' : 'Saved. The team knows it now.');
    }
  },
  'edge-heard': d => {
    const at = `edge-${d.id}-said`;
    if (!field(at)) missing(at, 'Write down what they said.');
    else if (act(() => h.edge.heard(OWNER, field(at), { from: d.id }), { start: false })) { delete typed[at]; toast('Saved. The team uses their words from now on.'); }
  },
  'edge-unheard': d => { if (act(() => h.edge.unheard(OWNER, Number(d.n), { from: d.id }), { start: false })) toast('Taken out.'); },
  /* nobody is left to capture, or somebody after all */
  'only-one': d => { if (act(() => h.made.alone(OWNER, d.id, d.n === 'yes'))) { toast(d.n === 'yes' ? 'You are the only one.' : 'The team looks for who comes next.'); toTop(); } },
  'add-beach': () => { openSteps(); plugIn(BEACH); },
  /* a pit stop: n is what the owner decides */
  decide: d => {
    const box = i => `pit-${d.id}-${i}`;
    /* One change has no tick: the button is about that one. */
    const changes = d.n === 'change' ? h.made.get(d.id).review.changes.map((_, i) => i).filter(i => !$(box(i)) || (!$(box(i)).disabled && ticked(box(i)))) : null;
    if (changes && !changes.length) { missing(box(0), 'Tick at least one change, or go on without them.'); return; }
    if (!act(() => h.made.decide(OWNER, d.id, { what: d.n, changes }))) return;
    forget(box(''));
    if (changes) toast('Your plan has changed. You can read it under Plan.');
    toTop();
  },
  tried: d => tried(d.id, d.sure === 'yes'),
  'skip-made': d => { if (act(() => h.made.skip(OWNER, d.id))) toTop(); },
  /* the project documents */
  docs: () => openDocs(),
  doc: d => openDocs(d.id),
  'docs-close': () => $('docs').close(),
  'docs-end': () => askToClose(),
  'doc-save': d => { const doc = h.documents.read(d.id); return saveFile(fileName(doc), toWord(doc)); },
  'docs-save': () => { const { name, data } = toArchive(h.documents.all().map(d => h.documents.read(d.id)), h.now()); return saveFile(name, data); },
  'doc-copy': d => copyDoc(d.id),
  'close-project': () => {
    const note = field('close-note');
    ui.busy?.ctl.abort();
    if (!act(() => h.documents.close(OWNER, { note }), { start: false })) return;
    delete typed['close-note'];
    openDocs(h.documents.latest('final').id);
  },
  /* the steps */
  steps: () => openSteps(),
  'steps-done': () => $('editor').close(),
  'undo-steps': () => arrange(() => h.workflow.undo(OWNER)),
  add: d => { opened({ add: Number(d.n) }); lookAt('choose'); },
  'ready-made': () => lookAt('ready', 'start'),
  'add-own': () => { ui.steps.mode = 'own'; lookAt('choose', 'start'); $('s-new-name').focus({ preventScroll: true }); },
  'add-paste': d => { Object.assign(ui.steps, { mode: 'paste', shared: null, edit: '' }, d.n ? { add: null } : {}); lookAt(d.n ? 'share' : 'choose'); $('s-shared').focus({ preventScroll: true }); },
  'add-stop': () => { opened(); forget('s-shared'); render(); },
  plug: d => plugIn(d.id),
  'plug-own': () => { if (!incomplete('new') && plugIn(stepFields('new', { own: true, make: true }))) forget('s-new-'); },
  'look-shared': () => {
    const text = field('s-shared');
    if (!text) { missing('s-shared', 'Paste it first.'); return; }
    ui.steps.shared = { ...readShared(text), text };
    lookAt(ui.steps.add == null ? 'share' : 'choose');
  },
  'plug-shared': () => {
    const { shared } = ui.steps;
    if (shared.kind === 'step' ? !plugIn(shared.step) : !arrange(() => h.workflow.use(OWNER, shared.text))) return;
    forget('s-shared');
    if (shared.kind === 'workflow') changedAll();
  },
  'use-set': d => { if (arrange(() => h.workflow.use(OWNER, d.id))) changedAll(); },
  'step-up': d => shift(d, 'step-up', 'step-down'),
  'step-down': d => shift(d, 'step-down', 'step-up'),
  'take-out': d => arrange(() => h.workflow.unplug(OWNER, d.id)),
  'edit-step': d => {
    const id = d.id || ui.steps.edit;
    forget(`s-${id}-`);
    opened({ edit: d.id || '' });
    lookAt(d.id ? `block-${id}` : `b-edit-step-${id}`);
    if (d.id) $(`block-${id}`).querySelector('[data-keep]').focus({ preventScroll: true });
  },
  'save-step': d => {
    const s = h.workflow.step(d.id);
    if (s.own && incomplete(d.id)) return;
    const note = $(`s-${d.id}-note`) ? { note: field(`s-${d.id}-note`) } : {}, make = s.type === 'make';
    if (s.apart) try { const { of } = stepFields(d.id, { make }); if (of) checkSubject(of); } catch (e) { missing(`s-${d.id}-${subjectField(e.message)}`, e.message); return; }
    if (!arrange(() => h.workflow.set(OWNER, d.id, { ...note, ...stepFields(d.id, { own: s.own, make }) }), { fresh: d.id })) return;
    forget(`s-${d.id}-`);
    lookAt(`b-edit-step-${d.id}`);
  },
  'forget-step': d => act(() => h.workflow.forget(OWNER, d.id), { start: false }),
  'copy-step': d => copy(JSON.stringify(h.workflow.share(d.id), null, 1)),
  'copy-steps': () => copy(JSON.stringify(h.workflow.share(), null, 1)),
  /* a test */
  approve: d => {
    if (!act(() => h.approvals.decide(OWNER, d.id, 'approve')) || !d.exp) return;
    const { wait } = testView(h, d.exp);
    toast(wait ? `Started. The first people count ${onDay(wait.from, localDay(h.now()))}.` : typesIn(h) ? 'Started. Fill in the numbers at the end of each day.' : 'Started. Bring in the newest numbers as they come.');
    toTop();
  },
  refuse: d => act(() => h.approvals.decide(OWNER, d.id, 'reject', 'The owner said no.')),
  ask: d => {
    ui.asking = d.id;
    render();
    const [what, about, how] = d.id.split(':');
    $({ close: 'close-ask', change: `change-${about}`, afresh: `afresh-${about}`, write: `w-${about}-title`, file: 'file-from', miss: 'miss-money', wish: `wish-${about}-how`, must: `must-${about}-${how}-how`, check: `check-${about}-holds`, count: tapOf(`count-${about}-same`), small: `small-${about}-name`, group: `group-${about}`, others: `others-${about}`, belief: 'edge-most', edge: tapOf(`edge-${about}-${how}-is`), heard: `edge-${about}-said`, need: document.querySelector(`[id^="${d.id.replaceAll(':', '-')}-"]`)?.id, outside: how ? `out-${about}-name` : `b-ask-outside:${about}:hand` }[what] || 'b-never-mind')?.focus();
  },
  'never-mind': () => { ui.asking = ''; ui.odd = []; render(); },
  'send-back': d => {
    const why = field(`change-${d.exp}`);
    if (!why) missing(`change-${d.exp}`, 'Say what should be different.');
    else if (act(() => h.approvals.decide(OWNER, d.id, 'reject', why))) { delete typed[`change-${d.exp}`]; toTop(); }
  },
  drop: d => act(() => dropTest(h, d.id)),
  'go-on': d => act(() => {
    if (ui.docs.open) $('docs').close();
    const refused = goOn(h, d.id ? [d.id] : null);
    if (refused.length) throw new Error(refused.map(r => `“${h.experiments.get(r.id).title}” can’t go on. ${r.reasons.map(x => plain(h, x)).join(' ')}`).join(' '));
  }),
  pause: () => { ui.busy?.ctl.abort(); act(() => h.stop(OWNER, 'Paused by the owner.')); },
  who: d => {
    const name = field(`person-${d.id}`);
    if (!name) { missing(`person-${d.id}`, 'Fill in a name, email address or number.'); return; }
    ui.person[d.id] = { name, version: h.experiments.assign(d.id, name) };
    render();
  },
  'copy-brief': d => copy(brief(h, d.id)),
  'copy-after': d => copy(afterBrief(h, d.id)),
  shown: d => act(() => shownToAll(h, d.id)),
  'copy-split': d => copy(againBrief(h, d.id)),
  'split-done': d => act(() => hidden(h, d.id)),
  /* what real people decide, and what the owner can miss for it */
  'side-copy': d => { const t = h.tries.get(d.id), draft = d.n === 'now' ? t.now : h.tries.version(t, d.n).draft; copy([draft.title, ...draft.parts.map(p => (draft.parts.length > 1 ? `${p.name}\n${p.text}` : p.text))].join('\n\n')); },
  'side-save': d => {
    const x = readSide(h, h.tries.get(d.id), { field, number: parseNumber }, false);
    if (x.at) missing(x.at, x.text);
    else if (act(() => h.tries.fill(OWNER, d.id, x.rows))) { forget(`side-${d.id}-`); render(); toast('Saved. Go on when more people have seen them.'); }
  },
  'side-done': d => besides(d.id, d.sure === 'yes'),
  'side-in': d => act(() => h.tries.letIn(OWNER, d.id, d.n)),
  'side-leave': d => { if (act(() => h.tries.leave(OWNER, d.id, d.n))) forget(`side-${d.id}-${d.n}-`); },
  'side-use': d => { const name = h.tries.title(h.tries.get(d.id), d.n); if (act(() => h.tries.use(OWNER, d.id, d.n))) { forget(`side-${d.id}-`); toast(`The team works from “${name.replace(/[.]$/, '')}” now.`); toTop(); } },
  afresh: d => {
    const at = `afresh-${d.id}`, note = field(at), { name } = h.tries.get(d.id);
    if (!note) missing(at, 'Say what should be different, so the team can make others.');
    else if (act(() => h.tries.again(OWNER, d.id, note))) { delete typed[at]; toast(`Saved. The team makes others for “${name}”.`); toTop(); }
  },
  'side-stop': d => { if (act(() => h.tries.stop(OWNER, d.id, field(`side-${d.id}-stop`)))) { forget(`side-${d.id}-`); toTop(); } },
  'can-miss': () => {
    const x = readMiss({ field, number: parseNumber });
    if (x.at) missing(x.at, x.text);
    else if (act(() => canMiss(h, x))) { forget('miss-'); toast('Saved. From the next meeting on, what can be lost decides who judges.'); }
  },
  'miss-later': () => { if (act(() => saveApp(h, { ...appState(h), missLater: true }), { start: false })) toast('You find it under Plan, whenever you like.'); },
  /* the numbers */
  'type-in': () => act(() => typeIn(h)),
  'expect-file': () => {
    const from = field('file-from');
    if (!from) missing('file-from', 'Say where the file will come from.');
    else if (act(() => expectFile(h, from))) typed['import-from'] = from;
  },
  day: d => pickDay(d.day),
  fill: d => { pickDay(d.day); go('numbers', 'day-form'); },
  'save-day': d => fillIn(d.day, d.sure === 'yes'),
  import: () => bringIn(),
  'copy-example': () => copy(exampleFile(h)),
  /* getting around */
  'flow-back': () => $('line').scrollBy({ left: -552, behavior: 'smooth' }),
  'flow-on': () => $('line').scrollBy({ left: 552, behavior: 'smooth' }),
  tab: d => go(d.tab),
  see: d => (d.tab === 'docs' ? openDocs(d.id) : go(d.tab, d.id || '')),
  more: d => { ui.more[d.id] = !ui.more[d.id]; render(); },
  'copy-close': () => $('copy-box').close(),
  delete: async () => {
    ui.busy?.ctl.abort();
    await saving;
    if (saver) await saver.remove(bid);
    here.delete(bid);
    conflict = true; /* nothing of it is saved again on the way out */
    typed = {};
    $('say').value = '';
    await goHome();
    conflict = false;
    toast('Deleted.');
  },
};

/** All the steps are other ones: the owner sees them from the top. */
function changedAll() {
  $('editor').scrollTop = 0;
  $('editor-title').focus({ preventScroll: true });
  toast('These are your steps now. Undo brings the old ones back.');
}

function pickDay(day) {
  Object.assign(ui, { day, odd: [], error: { ...ui.error, day: '' }, note: { ...ui.note, day: '' } });
  render();
}

/** What numbers did: a finished test shows on the first tab, and the team goes on with what it means. */
function counted(ended, idle, again = []) {
  const [id] = [...ended, ...again];
  if (id) { ui.tab = 'today'; toast(ended.length ? `“${h.experiments.get(id).title}” is finished.` : `The best version of “${h.experiments.get(id).title}” goes once more.`); }
  render();
  persist();
  keepTyped();
  if (id) toTop();
  if (idle && nextStep(h).kind !== 'wait') work();
}

/** Saves a day of numbers. What looks like a slip, or finishes a test for good, is asked about once. */
function fillIn(day, sure) {
  const values = Object.fromEntries([...$('day-form').querySelectorAll('[data-day][data-keep]')].map(i => [i.id.split('|').slice(2).join('|'), i.value]));
  const idle = nextStep(h).kind === 'wait';
  ui.note.day = '';
  ui.error.day = '';
  ui.odd = [];
  let r;
  try {
    if (!sure) {
      ui.odd = oddities(h, day, values);
      if (!ui.odd.length) ui.odd = wouldEnd(h, day, values).map(t => (t.again ? `These numbers decide which version of “${t.title}” goes once more. Look at them again: you can’t change them after this.` : `These numbers finish “${t.title}”. Look at them once more: its result won’t change after this.`));
    }
    if (!ui.odd.length) r = saveDay(h, day, values);
  } catch (e) {
    ui.error.day = message(e);
  }
  if (!r) { render(); return; }
  for (const id of Object.keys(typed)) if (id.startsWith(`n|${day}|`)) delete typed[id];
  const rest = openDays(h);
  ui.day = rest.length ? null : day;
  ui.note.day = savedText(h, day, r) + (rest.length ? ' Now the next one.' : '');
  counted(r.ended, idle, r.again);
  if (!r.ended.length && !r.again.length) $('day-form')?.scrollIntoView({ block: 'start' });
}

function bringIn() {
  const text = field('import-text');
  const idle = nextStep(h).kind === 'wait';
  ui.note.file = '';
  ui.error.file = '';
  let r;
  try {
    if (!text && !ui.file) throw new Error('Choose a file or paste a table first.');
    r = importFile(h, { from: field('import-from'), ...(text ? { text } : ui.file) });
  } catch (e) {
    ui.error.file = message(e);
    render();
    return;
  }
  ui.note.file = `Brought in ${r.added.toLocaleString('en-US')} ${r.added === 1 ? 'row' : 'rows'}.${r.duplicates ? ` ${r.duplicates.toLocaleString('en-US')} were here already.` : ''}`;
  ui.file = null;
  delete typed['import-text'];
  const on = f => (r.experiments || []).filter(f).map(x => x.experiment);
  counted(on(x => ['concluded', 'undecided', 'stopped'].includes(x.status)), idle, on(x => x.again));
}

/* The version for feedback lays a layer over this page, which gets hold of the state here. Whoever builds the app itself
   (build.js) says that FEEDBACK is false, and then nothing of it is in the page. */
if (FEEDBACK) {
  feedback.start({
    ui, here, toast, copy, show, render, renderHome, drawApart, pick, bring, enter, openBusiness, goHome, openMap, openApart, openDocs, openSteps, work,
    use: name => use(name), ready: () => Promise.all([claudeReady, storeReady]),
    get h() { return h; }, set h(x) { h = x; }, get bid() { return bid; }, set bid(x) { bid = x; }, get typed() { return typed; }, set typed(x) { typed = x; },
    get sample() { return sample; }, set sample(x) { sample = x; }, get saver() { return saver; }, set saver(x) { saver = x; },
    get clock() { return clock; }, set clock(x) { clock = x; }, get typedNow() { return typedNow; }, set typedNow(x) { typedNow = x; },
    get businesses() { return businesses; }, set businesses(x) { businesses = x; }, get listState() { return listState; }, set listState(x) { listState = x; },
    get picked() { return picked; }, get along() { return along; },
  });
  Object.assign(ACTIONS, feedback.actions);
}

document.addEventListener('click', async e => {
  const b = e.target.closest('button[data-act]');
  if (!b || b.disabled) return;
  try {
    await ACTIONS[b.dataset.act]?.(b.dataset);
  } catch (err) {
    toast(message(err), true);
  }
});

/* A document's table of contents leads to its chapters. The address of the page is about the business. */
document.addEventListener('click', e => {
  const to = e.target.closest('.doc a[href^="#"]');
  if (!to) return;
  e.preventDefault();
  $(to.getAttribute('href').slice(1))?.scrollIntoView();
});

/* A tap on a fold's title is the owner's choice and stays; a fold the page draws open or closed is not. */
document.addEventListener('click', e => {
  const fold = e.target.closest('summary')?.parentElement;
  if (!fold || !fold.id) return;
  ui.opened[fold.id] = !fold.open;
  if (fold.id === 'log') setTimeout(render); /* the full log is only drawn when it is open */
}, true);

let keepSoon = null;
document.addEventListener('input', e => {
  clearTimeout(keepSoon);
  keepSoon = setTimeout(keepTyped, 400); /* a page that is killed gets no chance to do it later */
  if (e.target === $('idea') && !e.target.value.trim() && picked) pick(null); /* other words, so another idea */
  if (!e.target.matches('[data-keep]')) return;
  if (e.target.id === 'map-words') ui.map.words = e.target.value;
  if (e.target.id === 'map-wrong') ui.map.wrong = e.target.value;
  if (/^apart-/.test(e.target.id)) {
    const k = e.target.id.slice(6), a = ui.apart;
    if (k === 'look') a.look = { ...a.look, [a.kind]: e.target.checked }; else a[k] = e.target.value;
  }
  if (e.target.dataset.count) tally(e.target);
  typed[e.target.type === 'radio' ? e.target.name : e.target.id] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
  if (ui.odd.length && e.target.matches('[data-day]')) { ui.odd = []; render(); } /* the question was about the old number */
});

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.task) {
    const t = h.tasks.get(el.dataset.task);
    act(() => (el.checked ? h.tasks.complete(OWNER, t.id, { checks: t.serves.map(ref => ({ ref, result: 'not_run', checkedBy: 'person' })), note: 'Ticked off by the owner. Not checked yet.' }) : h.tasks.reopen(OWNER, t.id)));
  } else if (el.id === `s-${APART}-kind`) {
    ui.steps.kind = el.value;
    delete typed[`s-${APART}-look`];
    render();
  } else if (el.dataset.kind) act(() => h.documents.turn(OWNER, el.dataset.kind, el.checked), { start: false });
  else if (el.id === 'docs-lang') {
    if (act(() => writeIn(h, el.value), { start: false })) toast(h.pve.root() ? 'New documents come in this language. Your plan is here in it already.' : 'The documents come in this language.');
  } else if (el.id === 'day' && el.value) pickDay(el.value);
  else if (el.id === 'import-file') {
    const f = el.files && el.files[0];
    ui.file = f ? { name: f.name, text: await f.text() } : null;
    ui.error.file = '';
    render();
  }
});

document.addEventListener('keydown', e => {
  const el = e.target;
  if (e.key === 'Enter' && el.matches('#panel input:not([type=checkbox],[type=file],[type=date])')) {
    e.preventDefault();
    /* A form of several fields is saved with its button, never halfway: there Enter goes to the next field. */
    const form = el.closest('#day-form, .write');
    const after = [...$('panel').querySelectorAll(form ? '#day-form input[data-day], #day-form button.primary, .write [data-keep]' : 'button.primary, button[data-act=who]')].find(x => el.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (form) after?.focus(); else after?.click();
  }
  if (el.getAttribute?.('role') === 'tab') {
    const i = TABS.findIndex(t => t[0] === ui.tab), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    go(TABS[(to + TABS.length) % TABS.length][0]);
    $(`tab-${ui.tab}`).focus();
  }
});

$('start-form').addEventListener('submit', async e => {
  e.preventDefault();
  const idea = $('idea').value.trim();
  if (!idea) { missing('idea', 'Describe your idea first, in a sentence or two.'); return; }
  if (starting || h) return;
  starting = true;
  if (!ui.connected) {
    const label = $('start').firstElementChild, text = label.textContent;
    label.textContent = 'Connecting to Claude…';
    const slow = setTimeout(() => toast('Connecting takes longer than usual. Your idea stays here.'), 10000);
    await claudeReady;
    clearTimeout(slow);
    label.textContent = text;
  }
  starting = false;
  if (!sample || h) return;
  const store = new MemoryStore();
  startBusiness(new Harness({ store, now: clock }), idea, { idea: picked, apart: along });
  $('idea').value = '';
  pick(null);
  bring([]);
  ui.map.view = 'map';
  ui.apart.view = 'form';
  enter(store, `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  persist();
  talk('');
});

$('say-form').addEventListener('submit', e => {
  e.preventDefault();
  const text = $('say').value.trim();
  if (text) talk(text);
  else missing('say', 'Write your answer first, or tap one above.');
});
/* With a keyboard and mouse, Enter sends. On a phone it starts a new line, and Send sends. */
$('say').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing && (e.metaKey || e.ctrlKey || (mouse.matches && !e.shiftKey))) { e.preventDefault(); $('say-form').requestSubmit(); }
});
$('back').addEventListener('click', goHome);
$('editor').addEventListener('close', stepsDone); /* also with Escape */
$('map').addEventListener('close', mapClosed);
$('apart').addEventListener('close', apartClosed);
$('docs').addEventListener('close', docsClosed);
narrow.addEventListener('change', () => { ui.phone = narrow.matches; render(); });
addEventListener('resize', centre);
addEventListener('hashchange', () => {
  const id = inAddress();
  if (id === (bid || '') || (location.hash.length > 1 && !id)) return;
  if (id) openBusiness(id); else goHome();
});
document.addEventListener('visibilitychange', () => { if (document.hidden) keepTyped(); else catchUp(); });
addEventListener('pagehide', keepTyped);
/* Someone who exports the page gets all of what happened, not only what is on the screen. */
addEventListener('claude:export', e => {
  if (h && $('story')) e.detail.setRows('#story', story(h, { limit: 500 }).map(x => ({ When: whenText(x.at, h.now()), What: x.text, Details: x.detail || '' })));
});

/* ---------- start ---------- */

$('sprite').innerHTML = sprite();
$('brand').innerHTML = `${me()}Agent harness`;
$('peek').innerHTML = crew(['ana', 'cas', 'dex']);
pick(null);
drawApart();
$('steps').innerHTML = howView();
$('blocks').innerHTML = String(blocksView());
$('tries').innerHTML = IDEAS.map((text, i) => `<button type="button" id="idea-${i}" data-act="idea" data-text="${text}">${icon('up')}${text}</button>`).join('');

const use = async name => { try { return await window.claude.use(name); } catch { return null; } };
const inClaude = !!window.claude && typeof window.claude.use === 'function';

const claudeReady = (async () => {
  if (inClaude) sample = await use('sample');
  ui.claude = !!sample;
  ui.connected = true;
  $('start').disabled = !sample;
  try { if (sample) ui.web = !!(await sample.limits()).webSearch; } catch { ui.web = false; }
  drawMap();
  drawApart();
  if (!inClaude) notice('Open this page in Claude. The team thinks with Claude there, and your businesses are saved there.');
  else if (!sample) notice('Claude isn’t available to this page here, so the team can’t work. Open the page in the Claude app or on claude.ai.');
  render();
})();

if (inClaude) use('downloads').then(x => { downloads = x; ui.saves = !!x; render(); });

const storeReady = (async () => {
  const [db, user] = inClaude ? await Promise.all([use('db'), use('user')]) : [];
  const uid = user ? await user.id().catch(() => null) : null;
  const canWrite = user && typeof user.can === 'function' ? await user.can('data.write').catch(() => null) : null;
  if (db && uid && canWrite !== false) {
    saver = new Saver(db, uid);
    if (FEEDBACK) saver = feedback.guard(saver);
    if (h) { address(bid); persist(); }
    watchList();
    return;
  }
  listState = 'none';
  renderHome();
  await claudeReady;
  if (sample) {
    notice(canWrite === false ? 'Your businesses can’t be saved here: that needs Contributor access to this page. You can try it, but it’s gone when you close the page.'
      : 'Your businesses can’t be saved in this view. Sign in to keep them. You can try it, but it’s gone when you close the page.');
  }
})();

/* The list stays live: a save here or on another device shows at once. */
function watchList() {
  listState = 'loading';
  const slow = setTimeout(() => { if (listState === 'loading') { listState = 'slow'; renderHome(); } }, 10000);
  saver.watch(({ items, apart, cached }) => {
    businesses = items;
    if (!cached) { listState = 'ok'; clearTimeout(slow); gotApart(apart); }
    renderHome();
  }, () => { clearTimeout(slow); listState = 'error'; renderHome(); });
}

/* A new version of the page reloads it. What the owner was looking at and typing comes back. */
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ...typedNow(), opened: ui.opened, more: ui.more, asking: ui.asking }));

async function begin(was) {
  if (FEEDBACK) was = feedback.begin(was);
  const left = was?.idea || was?.map ? was : leftBehind();
  $('idea').value = left.idea || '';
  if (left.idea && left.picked) pick(left.picked);
  if (left.map) ui.map = newMap({ ...left.map, open: false });
  if (left.apart) ui.apart = newApart({ ...left.apart, open: false });
  bring(left.along || []);
  drawApart();
  renderHome();
  const id = was?.bid || inAddress();
  if (!id) { if (left.map?.open) openMap(); else if (left.apart?.open) openApart(); return; }
  toast('Opening…');
  await storeReady;
  if (!h) await openBusiness(id, was || {});
}
if (hot?.ready) hot.ready(begin); else begin(hot?.data);
