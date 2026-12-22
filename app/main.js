/* The page: describe a business, agree on its plan with Claude, then let the team work and see what it
   needs from you. Claude answers through the artifact's sample capability, on the viewer's own Claude
   account; the businesses are saved in the viewer's private space of the artifact's database. The
   harness's rules run here, in the page, unchanged. This file holds the state of the screen, asks Claude,
   saves, and carries out what the owner taps; views.js says what it all looks like. */
import { Harness, OWNER } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import {
  appState, startBusiness, interviewTurn, agree, reopen, keepPlan, questionsAfter, run, nextStep, retryLaunch, retryWork, lookAgain, dropTest, goOn, shownToAll,
} from './agents.js';
import { crew, icon, me, sprite } from './art.js';
import { plain, planCopy, brief, afterBrief, story, turnOf, whereText, whenText, testView, onDay, localDay } from './words.js';
import { typeIn, typesIn, keepTyping, saveDay, wouldEnd, oddities, savedText, importFile, expectFile, exampleFile, openDays } from './numbers.js';
import { Saver, SaveConflict } from './persist.js';
import { TABS, chatView, draftView, flowStrip, homeList, howView, profitText, profitView, tabBar, waitingCount } from './views.js';

const $ = id => document.getElementById(id);
const clock = () => new Date().toISOString();
const narrow = window.matchMedia('(max-width: 860px)');
const mouse = window.matchMedia('(hover: hover) and (pointer: fine)');

/* Ideas to start from, for someone who wants to see how it goes first. */
const IDEAS = ['Meal plans for busy families, €6 a month', 'Bookkeeping help for freelancers', 'Bike repairs at people’s homes'];

/* The state of the screen. The business itself is in h. */
const ui = {
  claude: false, granted: false, denied: false, phone: narrow.matches, tab: 'today', opened: {}, more: {}, asking: '', problem: '', busy: null,
  day: null, odd: [], error: {}, note: {}, person: {}, file: null, ahead: 0,
};
let typed = {}; /* what is typed in fields the page draws, by field id, so that drawing again keeps it */
let sample = null, saver = null, h = null, bid = null;
let conflict = false, dirty = false, saving = null;
let businesses = [], listState = 'connecting', connected = false;
let retryText = '', turnsShown = 0, starting = false;
const here = new Map(); /* businesses that are only in this page: nothing can be saved, or saving failed */

/* ---------- Claude ---------- */

const DENIED = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];

/** Claude's first words show that the page may use it: the hint about permission can go. */
function heard() {
  if (ui.granted) return;
  ui.granted = true;
  $('permission')?.remove();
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
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Copied.');
  } catch {
    $('copy-text').value = text;
    $('copy-box').showModal();
    $('copy-text').select();
  }
}

/* ---------- saving ---------- */

const metaOf = x => ({ name: x.workspace()?.name, stage: whereText(x, { lasting: true }), profit: profitText(x), turn: turnOf(x), team: x.activeAgents().length });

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
const typedNow = () => ({ idea: $('idea').value, bid, tab: ui.tab, day: ui.day, say: h ? $('say').value : '', typed: h ? typed : {} });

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
  for (const f of el.querySelectorAll('[data-keep]')) if (f.id in typed) f.value = typed[f.id];
  if (!inside) return true;
  if ($(inside)) {
    $(inside).focus({ preventScroll: true });
    if (range) try { $(inside).setSelectionRange(...range); } catch { /* not every field has a selection */ }
  } else if (el.tabIndex === -1) el.focus({ preventScroll: true });
  return true;
}

function show(view) {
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
  if (!ui.busy || !$('elapsed')) return;
  const s = Math.round((Date.now() - ui.busy.started) / 1000);
  $('elapsed').textContent = s < 90 ? `${s} seconds so far.` : `${Math.round(s / 60)} minutes so far.`;
}
setInterval(tick, 1000);

/** Goes to a tab, and to one thing in it. */
function go(tab, id = '') {
  ui.tab = tab;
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
  try {
    do {
      keepTyping(mine);
      await run(mine, ask, { signal: ctl.signal, onProgress: p => { if (now()) { Object.assign(busy, p); render(); } }, onStep: () => { if (now()) render(); }, save: persist });
    } while (now() && !ctl.signal.aborted && keepTyping(mine));
  } catch (e) {
    if (now()) failed(e);
  }
  if (ui.busy === busy) ui.busy = null;
  if (h !== mine) return;
  render();
  persist();
  if (!ui.problem && !ctl.signal.aborted) $('status').textContent = `The team is done for now. ${whereText(h)}.`;
}

/** Something the owner decides. When that gives the team something to do, the team goes on with it.
    Returns whether it went well. */
function act(fn, { start = true } = {}) {
  const idle = nextStep(h).kind === 'wait';
  try {
    fn();
  } catch (e) {
    toast(message(e), true);
    render();
    persist(); /* part of it may have been done */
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
    problem: '', busy: null, odd: [], error: {}, note: {}, person: {}, file: null,
  });
  $('say').value = from.say || '';
  toast('');
  if ($('notice-do').dataset.act) notice('');
  show('biz');
  if (saver) address(id);
}

/** Time passes while the page is closed or in the background: a test may have run out of days. */
function catchUp() {
  if (!h || ui.busy) return;
  const before = h.store.eventCount();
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
    enter(here.get(id) || await saver.load(id), id, was);
    catchUp();
    if (here.has(id)) persist();
  } catch (e) {
    toast(message(e), true);
    address(bid || '');
  }
}

async function goHome() {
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

const field = id => (typed[id] ?? $(id)?.value ?? '').trim();
/** Something has to be filled in first: say what, and put the cursor there. */
function missing(id, text) { toast(text, true); $(id)?.focus(); }

const ACTIONS = {
  open: d => openBusiness(d.id),
  newest: () => openBusiness(bid, { ...typedNow(), opened: ui.opened, more: ui.more }),
  save: () => persist(),
  idea: d => { $('idea').value = d.text; $('idea').focus(); },
  /* the plan */
  answer: d => talk(d.text),
  'retry-talk': () => talk(retryText),
  'stop-talk': () => ui.busy?.ctl.abort(),
  'read-plan': () => { ui.opened['draft-box'] = true; render(); $('draft').scrollIntoView({ block: 'start' }); },
  agree: () => { ui.tab = 'today'; if (act(() => agree(h))) toTop(); },
  reopen: () => { if (act(() => reopen(h))) { turnsShown = 0; showTurn(); } },
  'keep-plan': () => { ui.tab = 'plan'; if (act(() => keepPlan(h), { start: false })) toTop(); },
  'copy-plan': () => copy(planCopy(h)),
  /* the team */
  go: () => work(),
  stop: () => { if (ui.busy) { ui.busy.stopping = true; ui.busy.ctl.abort(); render(); } },
  'retry-work': d => act(() => retryWork(h, d.id)),
  'retry-launch': d => act(() => retryLaunch(h, d.id)),
  'look-again': () => act(() => lookAgain(h)),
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
    const box = $(d.id.startsWith('change:') ? `change-${d.id.slice(7)}` : d.id === 'file' ? 'file-from' : 'b-never-mind');
    box?.focus();
  },
  'never-mind': () => { ui.asking = ''; ui.odd = []; render(); },
  'send-back': d => {
    const why = field(`change-${d.exp}`);
    if (!why) missing(`change-${d.exp}`, 'Say what should be different.');
    else if (act(() => h.approvals.decide(OWNER, d.id, 'reject', why))) { delete typed[`change-${d.exp}`]; toTop(); }
  },
  drop: d => act(() => dropTest(h, d.id)),
  'go-on': d => act(() => {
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
  tab: d => go(d.tab),
  see: d => go(d.tab, d.id || ''),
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

function pickDay(day) {
  Object.assign(ui, { day, odd: [], error: { ...ui.error, day: '' }, note: { ...ui.note, day: '' } });
  render();
}

/** What numbers did: a finished test shows on the first tab, and the team goes on with what it means. */
function counted(ended, idle) {
  if (ended.length) { ui.tab = 'today'; toast(`“${h.experiments.get(ended[0]).title}” is finished.`); }
  render();
  persist();
  keepTyped();
  if (ended.length) toTop();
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
      if (!ui.odd.length) ui.odd = wouldEnd(h, day, values).map(t => `These numbers finish “${t.title}”. Look at them once more: its result won’t change after this.`);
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
  counted(r.ended, idle);
  if (!r.ended.length) $('day-form')?.scrollIntoView({ block: 'start' });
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
  counted((r.experiments || []).filter(x => ['concluded', 'undecided', 'stopped'].includes(x.status)).map(x => x.experiment), idle);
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
  if (!e.target.matches('[data-keep]')) return;
  typed[e.target.id] = e.target.value;
  if (ui.odd.length && e.target.matches('[data-day]')) { ui.odd = []; render(); } /* the question was about the old number */
});

document.addEventListener('change', async e => {
  const el = e.target;
  if (el.dataset.task) {
    const t = h.tasks.get(el.dataset.task);
    act(() => (el.checked ? h.tasks.complete(OWNER, t.id, { checks: t.serves.map(ref => ({ ref, result: 'not_run', checkedBy: 'person' })), note: 'Ticked off by the owner. Not checked yet.' }) : h.tasks.reopen(OWNER, t.id)));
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
    /* A day is saved with its button, never halfway: here Enter goes to the next field. */
    const after = [...$('panel').querySelectorAll(el.closest('#day-form') ? '#day-form input[data-day], #day-form button.primary' : 'button.primary, button[data-act=who]')].find(x => el.compareDocumentPosition(x) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (el.closest('#day-form')) after?.focus(); else after?.click();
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
  if (!connected) {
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
  startBusiness(new Harness({ store, now: clock }), idea);
  $('idea').value = '';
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
$('steps').innerHTML = howView();
$('tries').innerHTML = IDEAS.map((text, i) => `<button type="button" id="idea-${i}" data-act="idea" data-text="${text}">${icon('up')}${text}</button>`).join('');

const use = async name => { try { return await window.claude.use(name); } catch { return null; } };
const inClaude = !!window.claude && typeof window.claude.use === 'function';

const claudeReady = (async () => {
  if (inClaude) sample = await use('sample');
  ui.claude = !!sample;
  connected = true;
  $('start').disabled = !sample;
  if (!inClaude) notice('Open this page in Claude. The team thinks with Claude there, and your businesses are saved there.');
  else if (!sample) notice('Claude isn’t available to this page here, so the team can’t work. Open the page in the Claude app or on claude.ai.');
  render();
})();

const storeReady = (async () => {
  const [db, user] = inClaude ? await Promise.all([use('db'), use('user')]) : [];
  const uid = user ? await user.id().catch(() => null) : null;
  const canWrite = user && typeof user.can === 'function' ? await user.can('data.write').catch(() => null) : null;
  if (db && uid && canWrite !== false) {
    saver = new Saver(db, uid);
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
  saver.watch(({ items, cached }) => {
    businesses = items;
    if (!cached) { listState = 'ok'; clearTimeout(slow); }
    renderHome();
  }, () => { clearTimeout(slow); listState = 'error'; renderHome(); });
}

/* A new version of the page reloads it. What the owner was looking at and typing comes back. */
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ ...typedNow(), opened: ui.opened, more: ui.more, asking: ui.asking }));

async function begin(was) {
  $('idea').value = was?.idea || leftBehind().idea || '';
  renderHome();
  const id = was?.bid || inAddress();
  if (!id) return;
  toast('Opening…');
  await storeReady;
  if (!h) await openBusiness(id, was || {});
}
if (hot?.ready) hot.ready(begin); else begin(hot?.data);
