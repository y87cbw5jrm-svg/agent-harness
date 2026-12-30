/* The version for feedback lies as a layer over the app. The app itself stays as it is: it gives this layer its state
   and a few of its functions (app, below; ../main.js), and the layer watches the page. It knows which stage is on the
   screen, takes notes about it, brings them to Claude, and walks past every stage with an example business. While the
   example is there, what belongs to the viewer is set aside, and nothing is saved and nothing is asked of Claude. */
import { newApart } from '../apart.js';
import { newMap } from '../map.js';
import { answers, Example, standIn } from './example.js';
import { letter, noteId, Notes } from './notes.js';
import { describe, partAt, seenOn } from './point.js';
import { STAGES, stageBy, stageNow } from './stages.js';
import { growthViews } from '../words.js';
import { about, barView, EXTRA, homeView, noteView, notesView, pointView, stripView, WHOLE } from './views.js';

const $ = id => document.getElementById(id);
const KEEP = 'agent-harness-feedback', MINE = 'agent-harness-has-business';
const EXAMPLE = 'example'; /* the example as a business: it is never saved */
const PACE = 900; /* how long an answer in the example takes, in milliseconds */
const MOST = 4096; /* bytes in one comment */
const touch = window.matchMedia('(pointer: coarse)');

let app = null; /* the app as main.js gives it */
let comments = null, watching = null;
let example = null, walk = null, walking = null, turn = 0;
let left = null; /* the business that was open when the page came back as a new version, in the middle of the example */
let mark = null; /* the part of the screen a note is about */
let scene = null; /* what was on the screen when the note was begun */

/* What the views show. stage: what is on the screen; last: how far the walk is; mode: note, answer, point or nothing;
   about and edit: which stage or note that is about; can: whether a note can go to Claude from here. */
const fb = { notes: null, stage: 'start', last: 'start', walk: false, busy: false, mode: '', about: 'start', edit: '', draft: null, problem: '', asking: '', can: 'off', sending: false, told: null };

/* What is not saved as a note yet stays on this device: the words by stage or note, and how far the walk is. */
let kept = { last: 'start', drafts: {} };
function keep() { try { localStorage.setItem(KEEP, JSON.stringify(kept)); } catch { /* a convenience */ } }

/* ---------- drawing ---------- */

const hide = (el, off) => { if (el.hidden !== off) el.hidden = off; };

/** Puts HTML in a place when it changed. What is typed there stays, and so does the cursor. */
function put(id, view) {
  const el = $(id), text = String(view);
  hide(el, !text);
  if ((el.drawn || '') === text) return;
  const at = document.activeElement, inside = at && at.id && at !== el && el.contains(at) ? at.id : '';
  const caret = inside === 'fb-text' ? [at.selectionStart, at.selectionEnd] : null;
  el.innerHTML = text;
  el.drawn = text;
  if (id === 'fb-note' && $('fb-text')) $('fb-text').value = fb.draft.text;
  if (!inside || !text) return;
  const again = $(inside) && !$(inside).disabled ? $(inside) : el.querySelector('[tabindex="-1"]') || el;
  again.focus({ preventScroll: true });
  if (caret) again.setSelectionRange(...caret);
}

/* The window that lies over the page. One for a short question isn't a stage. */
const topBox = () => [...document.querySelectorAll('dialog[open]')].pop() || null;
const inBox = () => { const box = topBox(); return box && box !== $('fb-notes') ? box : null; };
const screenOf = box => (box ? $(`${box.id}-body`) || box : document.querySelector('main:not([hidden])'));

/* Which stage is on the screen. Working that out takes a moment, so only when something changed. */
let lastKey = '', lastStage = 'start';
function stageHere() {
  const { h, ui } = app, box = inBox(), open = box ? box.id : '';
  const key = [app.bid, h && h.store.eventCount(), h && ui.tab, open, ui.busy && ui.busy.kind, ui.map.view, ui.apart.view, ui.docs.id].join('|');
  if (key !== lastKey) { lastKey = key; lastStage = stageNow(h, ui, open); }
  return lastStage;
}

/** Everything of this layer, as it should be now. */
function update() {
  const box = topBox(), small = !!box && !box.matches('.full'), all = box === $('fb-notes'), layer = $('fb'), place = box && !small ? box : document.body;
  if (layer.parentElement !== place) place.append(layer);
  if (!small && !all) {
    const now = stageHere();
    /* What the walk opened keeps its name until something else is on the screen. When that is the next stage, the walk
       is there too. */
    if (walk && !fb.busy && walk.shows !== now) {
      const next = STAGES[STAGES.findIndex(s => s.id === fb.last) + 1];
      walk.shows = now;
      if (next && next.id === now) at(now);
    }
    fb.stage = walk && walk.shows === now && walk.at === now ? fb.last : now;
  }
  layer.className = box || app.h ? 'canvas' : '';
  put('fb-bar', small || all || fb.mode ? '' : barView(fb));
  put('fb-note', fb.mode && fb.mode !== 'point' ? noteView(fb) : '');
  put('fb-ask', fb.mode === 'point' ? pointView() : '');
  put('fb-strip', walk ? stripView() : '');
  put('fb-home', !walk && !app.h ? homeView(fb) : '');
  if ($('fb-notes').open) put('fb-notes-body', notesView(fb));
  raise();
  cover();
  watching?.takeRecords(); /* what changed just now was this */
}

/** The bar stays above what is at the bottom of the screen already: the tabs of a business, the buttons of a window. */
function raise() {
  const box = inBox(), under = box ? box.querySelector('.ed-foot') : $('tabs'), there = under && under.getClientRects().length;
  const up = there ? Math.ceil(box ? under.offsetHeight : window.innerHeight - under.getBoundingClientRect().top) + 9 : 0;
  document.documentElement.style.setProperty('--fb-low', up ? `${up}px` : 'calc(12px + env(safe-area-inset-bottom,0px))');
}

/* ---------- pointing at a part ---------- */

/** The layer that takes the tap lies over everything there is to scroll past. */
function cover() {
  const veil = $('fb-veil'), on = fb.mode === 'point', box = inBox();
  hide(veil, !on);
  if (on) veil.style.height = `${(box || document.documentElement).scrollHeight}px`;
  around(fb.mode && mark && mark.isConnected ? mark : null);
}

/** Draws the line around a part. */
function around(el) {
  const line = $('fb-mark');
  hide(line, !el);
  if (!el) return;
  const r = el.getBoundingClientRect(), box = inBox(), b = box && box.getBoundingClientRect(), [x, y] = box ? [box.scrollLeft - b.left, box.scrollTop - b.top] : [window.scrollX, window.scrollY];
  /* A little outside of it, and never outside of the screen. */
  const from = Math.max(2, r.left - 5), to = Math.min(document.documentElement.clientWidth - 2, r.right + 5);
  Object.assign(line.style, { left: `${from + x}px`, top: `${Math.max(2, r.top + y - 5)}px`, width: `${Math.max(0, to - from)}px`, height: `${r.height + 10}px` });
}

const under = e => partAt(e.clientX, e.clientY, [$('fb-veil'), $('fb-mark')]);

/* ---------- writing a note ---------- */

const draftKey = () => (fb.mode === 'answer' ? `answer-${fb.edit}` : fb.edit || fb.about);

/** What somebody sees while they write a note: so whoever reads it knows what it was about. */
function look() {
  const { h, ui } = app, box = inBox(), s = stageBy(fb.stage);
  return {
    where: { example: !!walk, business: h ? String(h.workspace()?.name || '') : '', tab: h ? ui.tab : '', window: box ? box.id : '' },
    screen: { width: window.innerWidth, height: window.innerHeight, dark: getComputedStyle(document.documentElement).colorScheme === 'dark', touch: touch.matches },
    seen: seenOn(screenOf(box)), code: s ? s.code : '', version: VERSION,
  };
}

/** Opens a note about a stage, or one there is already. mode: answer when it is about what Claude said. */
function write(id, { edit = '', mode = 'note' } = {}) {
  const was = edit ? fb.notes.get(edit) : null;
  Object.assign(fb, { mode, about: id, edit, problem: '', asking: '' });
  const start = was && mode === 'note' ? { kind: was.kind, text: was.text, part: was.part } : { kind: '', text: '', part: null };
  fb.draft = { ...start, ...kept.drafts[draftKey()] };
  mark = null;
  scene = look();
  app.toast('');
  update();
  $('fb-title').focus({ preventScroll: true });
}

function changed(what) {
  Object.assign(fb.draft, what);
  fb.problem = '';
  kept.drafts[draftKey()] = fb.draft;
  keep();
}

function putDown() {
  const from = fb.mode;
  Object.assign(fb, { mode: '', problem: '' });
  mark = null;
  update();
  if (from) ($('b-fb-give') || $('fb-notes-title'))?.focus({ preventScroll: true });
}

function wrong(text) {
  fb.problem = text;
  update();
  $('fb-text').focus();
}

/** on: and then to the next stage. */
function save({ on = false } = {}) {
  const { kind, part } = fb.draft, text = $('fb-text').value.trim().slice(0, 4000), was = fb.edit && fb.notes.get(fb.edit), at = fb.notes.after(was);
  if (fb.mode === 'answer' && !text) { wrong('Write what you want to say first.'); return; }
  if (!kind && !text && !part) { wrong('Tap what you think of it, or write it down.'); return; }
  if (fb.mode === 'note' && ['unclear', 'change', 'broken'].includes(kind) && !text && !part) { wrong('Say in a few words what it is about, or point at it.'); return; }
  if (fb.mode === 'answer') fb.notes.save({ ...was, ok: '', more: [...(was.more || []), { at, text }] });
  else if (was) fb.notes.save({ ...was, kind, text, part, edited: at });
  else fb.notes.save({ id: noteId(), format: 1, at, stage: fb.about, stageName: about(fb.about).name, kind, text, part, ...scene });
  delete kept.drafts[draftKey()];
  keep();
  fb.told = null; /* that was about the notes before this one */
  const first = fb.notes.all.length === 1 && !was;
  putDown();
  if (on) { actions['fb-on'](); return; }
  app.toast(fb.notes.where === 'here' ? 'Saved on this device.' : first ? `Saved. When you are ready, tap ${walk ? 'the name of the stage' : '“1 note”'} and send it to Claude.` : 'Saved.');
}

/* ---------- to Claude ---------- */

/** Whether a note can go straight to the chat in which Claude makes the app. */
async function canSend() {
  let can = 'off';
  try { if (comments) can = await comments.canSendToClaude(); } catch { /* then it can't */ }
  if (can === fb.can) return;
  fb.can = can;
  update();
}

const GONE = ['forbidden', 'not_granted', 'capability_disabled', 'capability_removed'];
const ASK = 'Go to your chat with Claude, and say: read my feedback.';
const NOT_SENT = {
  consent_required: 'Nothing was sent, because this page may not comment for you. Tap Send again and allow it, or copy your notes.',
  claude_unavailable: `Claude can’t be reached from here now, so nothing was sent. ${ASK}`,
  rate_limited: 'That was too quick. Wait a minute, then send them again.',
  thread_limit: `This page can’t hold more comments, so nothing was sent. ${ASK}`,
  invalid: `These notes couldn’t be sent from here. ${ASK}`,
  transform_error: `These notes couldn’t be sent from here. ${ASK}`,
};

/** Sends the notes that Claude doesn't have yet, as one comment on this page. */
async function send() {
  const fresh = fb.notes.all.filter(n => fb.notes.stands(n) === 'new').reverse();
  if (!comments || fb.sending || !fresh.length) return;
  Object.assign(fb, { sending: true, told: null });
  update();
  try {
    const anchor = await comments.anchorFor(document.querySelector('main:not([hidden])'));
    const { text, shown } = letter(fresh, MOST);
    const { threadId } = await comments.sendToClaude({ anchor, text });
    /* What didn't fit, Claude finds in the database. When it isn't there, it goes with the next one. */
    for (const n of fb.notes.where === 'saved' ? fresh : fresh.slice(0, shown)) fb.notes.save({ ...n, sent: fb.notes.after(n), thread: threadId });
    fb.told = { text: `Sent. Claude answers ${fb.notes.where === 'here' ? 'under Comments' : 'here, with each note'}.` };
  } catch (e) {
    if (GONE.includes(e?.code)) fb.can = 'off';
    fb.told = { bad: true, text: NOT_SENT[e?.code] || (GONE.includes(e?.code) ? `Notes can’t be sent from here. ${ASK}` : `It isn’t sure that they arrived. Look under Comments first, or go to your chat with Claude and say: read my feedback.`) };
  }
  fb.sending = false;
  update();
}

/* ---------- the example ---------- */

const inStage = () => { const [, id] = /^#stage-([a-z]+)$/.exec(window.location.hash) || [], s = id && stageBy(id); return s && s.part !== 'other' ? id : ''; };

/** The walk is at a stage: in the address too, so that Back goes back one and a reload comes back here. */
function at(id) {
  fb.last = kept.last = id;
  keep();
  walk.at = walk.shows;
  if (inStage() !== id) window.location.hash = `#stage-${id}`;
}

/** Puts away what is open, and waits until the app has seen that. */
async function clear() {
  const { ui } = app;
  for (const x of [ui, ui.map, ui.apart]) x.busy?.ctl.abort();
  const open = [...document.querySelectorAll('dialog[open]')], closed = open.map(d => new Promise(r => { d.addEventListener('close', r, { once: true }); }));
  app.show($('biz').hidden ? 'home' : 'biz');
  for (const d of open) if (d.open) d.close();
  await Promise.all(closed);
}

/** Sets aside what belongs to the viewer, and lets the app work with the example instead. */
async function begin() {
  await app.ready();
  const mine = left || app.typedNow(), back = mine.bid || '';
  left = null;
  if (app.h) await app.goHome();
  await clear();
  let flag = null;
  try { flag = localStorage.getItem(MINE); } catch { /* it is about how the list begins, no more */ }
  const was = { sample: app.sample, saver: app.saver, clock: app.clock, typedNow: app.typedNow, businesses: app.businesses, listState: app.listState, here: [...app.here], ui: { ...app.ui }, idea: $('idea').value, picked: app.picked, along: app.along };
  walk = { was, mine, back, flag, late: {}, at: '', shows: '' };
  const ask = answers();
  example = new Example({ ask });
  /* What the viewer typed before stays what this device remembers. */
  Object.assign(app, { sample: standIn(ask, { ms: PACE, waits: () => !!fb.mode }), saver: null, typedNow: () => mine, businesses: [], listState: 'ok' });
  Object.assign(app.ui, { connected: true, claude: true, granted: true, denied: false, web: true });
  $('start').disabled = false;
  fb.walk = true;
}

const OPEN = {
  map: () => app.openMap(),
  ideas: ({ ideas }) => { app.ui.map = newMap({ view: 'ideas', picks: ['sequence'], ideas, fresh: ideas.length }); app.openMap(); },
  subject: () => app.openApart(),
  pieces: ({ taken }) => { app.ui.apart = newApart({ view: 'found', seen: taken.id, done: [taken] }); app.openApart(); },
  steps: () => app.openSteps(),
  work: () => { app.work(); },
  docs: () => app.openDocs(),
  doc: () => app.openDocs(app.h.documents.list({ kind: 'plan' }).pop().id),
};

/* Where a stage isn't at the top of its page. */
const BELOW = { edge: () => document.querySelector('#panel .belief h2'), growth: () => [...document.querySelectorAll('#panel h2')].find(x => x.textContent === growthViews(app.h)[0]?.title), needs: () => document.querySelector('#panel .needs h2'), beach: () => document.querySelector('#panel [id^="count-"]'), won: () => document.querySelector('#panel .beach h2'), only: () => document.querySelector('#panel .beach h2') };

/** Goes to a stage of the example. */
async function go(id) {
  const mine = turn + 1;
  try { await reach(id); } catch (e) {
    console.error(e);
    if (mine !== turn) return;
    if (!walk) walking = null;
    fb.busy = false;
    update();
    app.toast('This stage can’t be shown now. Try another one.', true);
  }
}

/* The last tap counts. */
async function reach(id) {
  const s = stageBy(id), mine = ++turn, late = () => mine !== turn;
  Object.assign(fb, { busy: true, mode: '', told: null });
  mark = null;
  update();
  walking ||= begin();
  await walking;
  if (late()) return;
  const moment = s.point && await example.at(s.point), extra = { ideas: s.open === 'ideas' && await example.ideas(), taken: s.open === 'pieces' && await example.pieces() };
  if (late()) return;
  await clear();
  if (late()) return;
  Object.assign(app, { h: null, bid: null, typed: {} });
  Object.assign(app.ui, { tab: 'today', busy: null, problem: '', asking: '', map: newMap(), apart: newApart() });
  app.here.clear();
  $('idea').value = '';
  app.pick(null);
  app.bring([]);
  if (moment) {
    const from = Date.parse(moment.now()), since = Date.now();
    app.clock = () => new Date(from + Date.now() - since).toISOString();
    app.enter(moment.store, EXAMPLE, { bid: EXAMPLE, tab: s.tab || 'today' });
    app.render();
  } else {
    app.clock = walk.was.clock;
    app.show('home');
    app.drawApart();
    app.renderHome();
  }
  if (s.open) OPEN[s.open](extra);
  const card = BELOW[id]?.()?.closest('.card');
  /* A card that doesn't fit on the screen starts at its top. */
  card?.scrollIntoView({ block: card.offsetHeight > innerHeight * 0.6 ? 'start' : 'center' });
  walk.shows = stageHere();
  at(id);
  fb.busy = false;
  update();
  $('status').textContent = `${s.name}. Stage ${STAGES.indexOf(s) + 1} of ${STAGES.length} in the example.`;
  /* The next one is made ready in the meantime. */
  const next = STAGES[STAGES.indexOf(s) + 1];
  if (next && next.point) setTimeout(() => { if (walk && !late()) example.at(next.point); }, 600);
}

/** The example goes, and what was there before it comes back. */
async function stop() {
  if (!walk) return;
  const mine = ++turn, { was, mine: typed, back, flag, late } = walk;
  Object.assign(fb, { mode: '', busy: true });
  mark = null;
  await clear();
  if (mine !== turn) return;
  const { phone, saves } = app.ui;
  Object.assign(app, { h: null, bid: null, typed: {}, sample: was.sample, saver: was.saver, clock: was.clock, typedNow: was.typedNow, businesses: was.businesses, listState: was.listState });
  Object.assign(app.ui, was.ui, { phone, saves });
  app.here.clear();
  for (const [id, store] of was.here) app.here.set(id, store);
  try { localStorage.setItem(MINE, flag || ''); } catch { /* as above */ }
  walk = walking = example = null;
  Object.assign(fb, { walk: false, busy: false });
  $('idea').value = was.idea;
  app.pick(was.picked);
  app.bring(was.along);
  $('start').disabled = !app.sample;
  app.show('home');
  app.drawApart();
  for (const came of Object.values(late)) came(); /* from the database, in the meantime */
  app.renderHome();
  if (back) await app.openBusiness(back, typed);
  else if (window.location.hash) window.location.hash = '';
  update();
}

/* ---------- what somebody taps ---------- */

const openAll = () => {
  Object.assign(fb, { mode: '', asking: '', told: fb.told && fb.told.bad ? fb.told : null });
  mark = null;
  if (!$('fb-notes').open) $('fb-notes').showModal();
  update();
  $('fb-notes').scrollTop = 0;
  $('fb-notes-title').focus({ preventScroll: true });
  canSend();
};

const actions = {
  'fb-walk': () => go(fb.last),
  'fb-on': () => { const next = STAGES[STAGES.findIndex(s => s.id === fb.last) + 1]; return next ? go(next.id) : openAll(); },
  'fb-back': () => go(STAGES[Math.max(0, STAGES.findIndex(s => s.id === fb.last) - 1)].id),
  'fb-see': d => go(d.id),
  'fb-stop': () => stop(),
  'fb-give': () => write(fb.stage),
  'fb-whole': () => write(WHOLE.id),
  'fb-kind': d => { changed({ kind: fb.draft.kind === d.id ? '' : d.id }); update(); if (!touch.matches) $('fb-text').focus({ preventScroll: true }); },
  'fb-point': () => { fb.mode = 'point'; mark = null; update(); },
  'fb-point-stop': () => { fb.mode = 'note'; update(); $('b-fb-point')?.focus({ preventScroll: true }); },
  'fb-part-off': () => { changed({ part: null }); mark = null; update(); },
  'fb-save': () => save(),
  'fb-next': () => save({ on: true }),
  'fb-close': () => putDown(),
  'fb-all': () => openAll(),
  'fb-done': () => $('fb-notes').close(),
  'fb-send': () => send(),
  'fb-copy': () => { const all = fb.notes.all, fresh = all.filter(n => fb.notes.stands(n) === 'new'); return app.copy(letter((fresh.length ? fresh : all).slice().reverse()).text, 'Copied. Paste it in your chat with Claude.'); },
  'fb-push': () => fb.notes.push(),
  'fb-change': d => write(fb.notes.get(d.id).stage, { edit: d.id }),
  'fb-answer': d => write(fb.notes.get(d.id).stage, { edit: d.id, mode: 'answer' }),
  'fb-right': d => { const n = fb.notes.get(d.id); fb.notes.save({ ...n, ok: new Date().toISOString() }); app.toast('Good. This one is settled.'); },
  'fb-ask': d => { fb.asking = d.id; update(); ($(`b-fb-drop-${d.id}`) || $('fb-title') || $('fb-notes-title')).focus({ preventScroll: true }); },
  'fb-drop': d => { fb.asking = ''; fb.notes.drop(d.id); app.toast('Thrown away.'); },
};

/* ---------- start ---------- */

function start(given) {
  app = given;
  try { kept = { ...kept, ...JSON.parse(localStorage.getItem(KEEP)) }; } catch { /* then it begins at the beginning */ }
  if (stageBy(kept.last)) fb.last = kept.last;
  fb.notes = new Notes(() => update());
  $('home').insertAdjacentHTML('beforebegin', '<section id="fb-strip" class="fb-ink" aria-label="The example" hidden></section><section id="fb-home" class="wrap" aria-label="Your feedback" hidden></section>');
  document.body.insertAdjacentHTML('beforeend', `<div id="fb"><svg width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(EXTRA).map(([id, lines]) => `<symbol id="i-${id}" viewBox="0 0 24 24">${lines}</symbol>`).join('')}</svg>
    <div id="fb-veil" hidden></div><div id="fb-mark" hidden></div><div id="fb-ask" class="fb-ink" role="status" hidden></div>
    <section id="fb-bar" class="fb-ink" aria-label="Feedback" hidden></section><section id="fb-note" class="fb-ink" role="dialog" aria-labelledby="fb-title" hidden></section></div>
    <dialog id="fb-notes" class="full canvas" aria-labelledby="fb-notes-title"><div id="fb-notes-body" tabindex="-1"></div></dialog>`);

  watching = new MutationObserver(update);
  watching.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
  addEventListener('resize', update);
  /* What stays in its place while the page moves, like the tabs, keeps its line too. */
  addEventListener('scroll', () => { if (fb.mode && mark && mark.isConnected) around(mark); }, { capture: true, passive: true });
  addEventListener('pagehide', () => { if (walk) try { localStorage.setItem(MINE, walk.flag || ''); } catch { /* as above */ } });
  /* The app knows no stages in the address: this comes first. */
  addEventListener('hashchange', e => {
    const id = inStage();
    if (!id && !walk) return;
    e.stopImmediatePropagation();
    if (id) { if (!walk || id !== fb.last) go(id); } else if (walk.at) stop(); /* before that it is still on its way in */
  }, true);

  document.addEventListener('input', e => { if (e.target.id === 'fb-text') { const { problem } = fb; changed({ text: e.target.value }); if (problem) update(); } });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.id === 'fb-text') { e.preventDefault(); save(); }
    if (!fb.mode || e.key !== 'Escape') return;
    e.preventDefault(); /* a window under it stays open */
    e.stopPropagation();
    actions[fb.mode === 'point' ? 'fb-point-stop' : 'fb-close']();
  }, true);

  const veil = $('fb-veil');
  veil.addEventListener('mousemove', e => { if (!touch.matches) around(under(e)); });
  veil.addEventListener('click', e => {
    const el = under(e);
    if (!el) return;
    mark = el;
    fb.mode = 'note';
    changed({ part: describe(el) });
    update();
    $('fb-text').focus({ preventScroll: true });
  });

  /* Once the page itself has begun. */
  queueMicrotask(() => {
    fb.notes.connect(app.use);
    app.use('comments').then(x => { comments = x; canSend(); });
    update();
  });
}

/** The app starts with what was there before. In the middle of the example that waits, business and all, until the
    example goes. */
function onBegin(was) {
  const id = inStage();
  if (!id) return was;
  left = was && was.bid ? was : null;
  setTimeout(() => go(id));
  return was && { ...was, bid: null };
}

/** What comes in from the database about the viewer's own businesses waits while the example is there. */
function guard(saver) {
  const own = Object.create(saver), later = (what, fn) => { if (walk) walk.late[what] = fn; else fn(); };
  own.watch = (next, fail) => saver.watch(x => later('list', () => next(x)), e => later('error', () => fail(e)));
  own.save = (id, ...more) => (id === EXAMPLE ? Promise.resolve() : saver.save(id, ...more));
  return own;
}

export const feedback = { start, guard, begin: onBegin, actions };
