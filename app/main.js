/* The page: start a business from a prompt, agree on its PvE with Claude, then let the agents work.
   Claude answers through the artifact's sample capability, on the viewer's own Claude account; the
   businesses are saved in the viewer's private space of the artifact's database. The harness's rules
   run here, in the page, unchanged. */
import { Harness, OWNER, SOURCE_KINDS } from '../src/harness.js';
import { MemoryStore } from '../src/store-memory.js';
import { money } from '../src/util.js';
import { formatMetric } from '../src/pve.js';
import { parseKit } from '../src/ui.js';
import { appState, startBusiness, interviewTurn, agree, reopen, run, nextStep, describe, todo, retryLaunch, retryWork, looseDoc, checkDraft } from './agents.js';
import { WORK, STAGES } from '../src/meeting.js';
import { Saver, SaveConflict } from './persist.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* One chip per library, so a kit wraps inside a narrow panel. */
const chips = xs => xs.map(x => `<span class="chip">${esc(x)}</span>`).join(' ');
function kitHtml(ui) {
  let kit = null;
  try { kit = parseKit(ui); } catch { /* a draft the interview hasn't settled: show it as written */ }
  if (!kit) return `<div class="small">UI kit: ${esc(typeof ui === 'string' ? ui : JSON.stringify(ui))}</div>`;
  return `<div class="small">UI kit: ${chips(kit.libraries)}</div>${kit.effects.length ? `<div class="small">Effects, at most ${kit.maxEffects} a page: ${chips(kit.effects)}</div>` : ''}`;
}
/* What a version says it is built from. */
function builtHtml(ui) {
  if (!ui || !Array.isArray(ui.libraries) || !ui.libraries.length) return '';
  return `<div class="small">Built from ${chips(ui.libraries)}${ui.effects ? ` with ${ui.effects === 1 ? '1 effect' : `${ui.effects} effects`}` : ''}</div>`;
}
const clock = () => new Date().toISOString();
const when = iso => { const d = new Date(iso); return Number.isFinite(d.getTime()) ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : ''; };
const NAMES = { ana: 'ana', ben: 'ben', cas: 'cas', owner: 'You', team: 'The team', system: 'Harness' };
const BADGE = { ana: 'a', ben: 'b', cas: 'c', owner: 'you', team: 'all' };
const badge = who => `<span class="who ${esc(who)}" aria-hidden="true">${esc(BADGE[who] || String(who || '?')[0])}</span>`;
const and = list => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
/* Which folded parts the viewer opened, so that a new render keeps them as they were. */
const opened = {};
const isOpen = (id, fallback = false) => (id in opened ? opened[id] : fallback);
const phone = () => window.matchMedia('(max-width: 860px)').matches;
const STATIONS = [['pve', 'PvE'], ['team', 'Team'], ['analysis', 'Analysis'], ['design', 'Test design'], ['launch', 'Launch'], ['data', 'Real data'], ['profit', 'Profit']];
const HOW = { votes: 'Most votes', draw: 'Drawn at random', only: 'The only draft' };
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : s);
const LAUNCHED = ['awaiting_approval', 'running', 'paused', 'concluded', 'undecided', 'stopped'];

let sample = null;
let saver = null;
let h = null;
let bid = null;
let busy = null;
let problem = '';
let pending = '';
let retryText = '';
let conflict = false;
let dirty = false;
let saving = null;
let confirming = false;
let file = null;
let listState = 'connecting';
let slowTimer = null;
let booted = false;
let businesses = [];
let ticker = null;
let turnsShown = 0;

/* ---------- Claude ---------- */

const ask = (input, o = {}) => sample.json(input, { modelTier: o.modelTier, cache: o.cache, signal: o.signal, onText: o.onText });

function message(e) {
  if (!e) return 'Something went wrong.';
  if (e.name === 'HarnessError') return `The harness refused it: ${e.message}`;
  switch (e.code) {
    case 'not_granted': case 'sampling_disabled': case 'not_declared': case 'capability_disabled': case 'capability_removed':
      return 'This page isn’t allowed to use Claude here, so the agents can’t work.';
    case 'rate_limited': return e.reason === 'usage_limit' ? 'Your Claude usage limit is reached. Try again when it resets.' : 'Claude is busy. Wait a minute, then try again.';
    case 'session_expired': return 'Sign in to Claude again, then try again.';
    case 'invalid_json': return 'Claude’s answer couldn’t be read. Try again.';
    case 'refused': return 'Claude declined this step. Try again, or change what you asked.';
    case 'prompt_too_large': return 'This business has grown too big to send to Claude in one go.';
    case 'invalid_argument': case 'resource_exhausted': case 'quota_exceeded': case 'unavailable':
      return `Saving failed: ${e.message || e.code}`;
    default: return e.message ? String(e.message) : 'Claude couldn’t answer just now. Try again.';
  }
}

/* ---------- saving ---------- */

function stage() {
  const s = stations();
  return (s.find(x => x.now) || s[s.length - 1]).label;
}

function persist() {
  if (!saver || !h || conflict) return Promise.resolve();
  dirty = true;
  if (!saving) {
    const target = { h, bid };
    saving = (async () => {
      while (dirty && !conflict) {
        dirty = false;
        $('saved').textContent = 'Saving…';
        try {
          await saver.save(target.bid, target.h.store, { name: target.h.workspace()?.name, stage: stage() });
          $('saved').textContent = 'Saved';
        } catch (e) {
          if (e instanceof SaveConflict) { conflict = true; notice(e.message); $('saved').textContent = 'Not saved'; }
          else $('saved').textContent = `Not saved: ${message(e)}`;
        }
      }
      saving = null;
    })();
  }
  return saving;
}

function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = !text;
}

/* ---------- where the business is ---------- */

function stations() {
  const app = appState(h);
  const exps = h.store.all('experiment');
  const sources = h.data.sources();
  const done = {
    pve: !!app.agreedAt,
    team: h.agents().length >= 3,
    analysis: h.store.all('analysis').length > 0,
    design: exps.some(e => e.status !== 'underpowered'),
    launch: exps.some(e => LAUNCHED.includes(e.status) && e.status !== 'awaiting_approval'),
    data: sources.some(s => s.rows > 0),
    profit: sources.some(s => s.kind === 'payments' && s.rows > 0),
  };
  const first = STATIONS.findIndex(([id]) => !done[id]);
  return STATIONS.map(([id, label], i) => ({ id, label, done: done[id], now: i === first }));
}

/* ---------- views ---------- */

function show(view) {
  $('home').hidden = view !== 'home';
  $('biz').hidden = view !== 'biz';
  $('back').hidden = view !== 'biz';
  window.scrollTo(0, 0);
}

function renderList() {
  const el = $('list');
  if (listState === 'connecting') { el.innerHTML = '<p class="mut">Loading…</p>'; return; }
  if (!saver) { el.innerHTML = '<p class="mut">Nothing is saved in this view.</p>'; return; }
  if (listState === 'error') { el.innerHTML = '<p class="problem">Your businesses couldn’t be loaded. Open this page again later.</p>'; return; }
  if (!businesses.length) {
    el.innerHTML = listState === 'ok' ? '<p class="mut">None yet. Describe one above to start.</p>'
      : listState === 'slow' ? '<p class="mut">Your businesses can’t be reached yet. They appear here once they load.</p>' : '<p class="mut">Loading…</p>';
    return;
  }
  el.innerHTML = (listState === 'ok' ? '' : '<p class="small mut">This list may be out of date: your saved businesses can’t be reached yet.</p>')
    + businesses.map(b => `<div class="card"><h3>${esc(b.name || 'A business')}</h3>
    <p class="small mut">${esc(b.stage)} · saved ${esc(when(b.savedAt))}</p>
    <div class="row"><button class="primary" data-act="open" data-id="${esc(b.id)}">Open</button></div></div>`).join('');
}

/* The list stays live from the start: a save here or on another device shows at once. */
function watchList() {
  listState = 'loading';
  renderList();
  slowTimer = setTimeout(() => { if (listState === 'loading') { listState = 'slow'; renderList(); } }, 10000);
  saver.watch(({ items, cached }) => {
    businesses = items;
    if (!cached) { listState = 'ok'; clearTimeout(slowTimer); }
    renderList();
  }, () => {
    clearTimeout(slowTimer);
    listState = 'error';
    renderList();
  });
}

function pveHtml(doc, { draft = false, head = true } = {}) {
  if (!doc) return '<h2>PvE</h2><p class="mut">Claude drafts it here as you answer.</p>';
  const items = (title, list, prefix) => (list.length ? `<h3>${title}</h3>${list.map(x => `<div class="item"><span class="id">${esc(x.id || prefix)}</span>${esc(x.text)}
    ${x.check ? `<div class="small mut">Check: ${esc(x.check)}</div>` : ''}${x.metric ? `<div><span class="chip">${esc(typeof x.metric === 'object' ? formatMetric(x.metric) : x.metric)}</span></div>` : ''}${x.ui ? kitHtml(x.ui) : ''}</div>`).join('')}` : '');
  const d = doc.deliver || {};
  return `${head ? `<h2>${draft ? 'Draft PvE' : 'PvE'}</h2>` : ''}
    <h3>${esc(doc.title || 'Untitled')}</h3>
    ${d.deliverable ? `<p><b>Deliverable</b>: ${esc(d.deliverable)}</p>` : ''}${d.audience ? `<p><b>For</b>: ${esc(d.audience)}</p>` : ''}${d.outcome ? `<p><b>Outcome</b>: ${esc(d.outcome)}</p>` : ''}
    ${(doc.direction || []).length ? `<h3>Agreed direction</h3>${doc.direction.map(x => `<div class="item"><b>${esc(x.label)}</b><div>${esc(x.value)}</div></div>`).join('')}` : ''}
    ${items('Requirements', doc.requirements || [], 'R')}${items('Constraints', doc.constraints || [], 'C')}${items('Preferences', doc.preferences || [], 'P')}
    ${doc.howToCheck ? `<h3>How to check the work</h3><p>${esc(doc.howToCheck)}</p>` : ''}`;
}

function renderPve() {
  const app = appState(h);
  const el = $('pve');
  if (!app.agreedAt) {
    const { problems } = checkDraft(app.draft);
    el.innerHTML = `${pveHtml(app.draft ? looseDoc(app.draft) : null, { draft: true })}
      ${app.draft ? (problems.length ? `<p class="small problem">Before you can agree: ${esc(problems[0])}</p>` : `<p class="small">${app.ready ? 'Claude thinks this is complete.' : 'The harness can accept this.'} Agree when it says what you want.</p>`) : ''}
      <div class="row"><button class="primary" data-act="agree" ${app.draft && !problems.length && !busy ? '' : 'disabled'}>Agree to this PvE</button></div>`;
  } else {
    const pve = h.pve.root();
    el.innerHTML = `<details id="pve-box" ${isOpen('pve-box', !phone()) ? 'open' : ''}><summary><h2>PvE</h2><span class="small mut">version ${pve.version}</span></summary>
      ${pveHtml(pve, { head: false })}<p class="small mut">Version ${pve.version}, agreed ${esc(when(pve.updatedAt))}.</p>
      <div class="row"><button class="ghost" data-act="reopen" ${busy ? 'disabled' : ''}>Change the PvE</button></div></details>`;
  }
}

function renderChat() {
  const app = appState(h);
  const bubbles = app.turns.map(t => `<div class="msg ${t.role === 'owner' ? 'owner' : 'claude'}">${esc(t.text)}</div>`);
  if (busy && busy.kind === 'talk') {
    if (pending) bubbles.push(`<div class="msg owner">${esc(pending)}</div>`);
    bubbles.push(`<div class="msg claude${busy.text ? '' : ' wait'}" id="live">${busy.text ? esc(busy.text) : `Thinking… <span id="elapsed">${seconds()}</span>`}</div>`);
  }
  if (problem && !busy) bubbles.push(`<div class="card alert"><p class="problem">${esc(problem)}</p><div class="row"><button class="primary" data-act="retry-talk">Try again</button></div></div>`);
  $('chat').innerHTML = bubbles.join('');
  $('send').disabled = !!busy || !sample;
  $('stop-talk').hidden = !(busy && busy.kind === 'talk');
  const agreeable = !!app.draft && !app.problems.length;
  $('agree-talk').hidden = !agreeable || !!busy;
  const shown = app.turns.length + (busy ? 1 : 0);
  if (shown !== turnsShown) { turnsShown = shown; $('chat').lastElementChild?.scrollIntoView({ block: 'nearest' }); }
}

const seconds = () => (busy ? `${Math.round((Date.now() - busy.started) / 1000)} s` : '');

function renderRunbar() {
  const el = $('runbar');
  if (busy && busy.kind === 'run') {
    el.innerHTML = `<p class="big">${esc(busy.label)}</p><p class="small mut">Working for <span id="elapsed">${seconds()}</span>. You can leave this page open and come back; Stop ends it after saving what is done.</p>
      <div class="row"><button class="danger" data-act="stop">Stop</button></div>
      <details id="stream-box" ${isOpen('stream-box') ? 'open' : ''}><summary>What Claude is writing</summary><pre id="stream">${esc(busy.text || 'Thinking…')}</pre></details>`;
    return;
  }
  const next = nextStep(h);
  const why = {
    owner: 'The agents are waiting for you, or for real data. See below.',
    tested: 'Every explanation in the latest analysis has a test. Real data decides what comes next.',
    stopped: 'You stopped everything. Nothing launches until you resume.',
    pve: 'Agree on the PvE first.',
    stuck: 'The team couldn’t settle a decision in two meetings in a row. You decide: see below.',
  };
  el.innerHTML = `${problem ? `<p class="problem">${esc(problem)}</p>` : ''}
    ${next.kind === 'wait' ? `<p class="big">${esc(why[next.why] || 'Nothing to do right now.')}</p>` : `<p class="big">Next: ${esc(describe(next).replace(/…$/, ''))}</p>
      <p class="small mut">The agents go on by themselves, one step after the other, until they need you. Each step is a call to Claude on your account.</p>`}
    <div class="row">${next.kind === 'wait' ? (next.why === 'stopped' ? '<button class="primary" data-act="resume">Resume</button>' : '') : `<button class="primary" data-act="run" ${sample ? '' : 'disabled'}>Run the agents</button>`}</div>`;
}

function renderTodo() {
  const items = todo(h);
  $('todo').innerHTML = items.length ? items.map(x => {
    if (x.kind === 'approval') {
      return `<div class="card alert"><p>${badge(x.by)}<b>${esc(x.text)}</b></p>
      ${x.reasons && x.reasons.length ? `<ul>${x.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      <div class="row"><button class="primary" data-act="approve" data-id="${esc(x.id)}">Approve</button><button class="ghost" data-act="reject" data-id="${esc(x.id)}">Reject</button></div></div>`;
    }
    if (x.kind === 'data') {
      const need = [...(x.metrics.length ? [`a source provides ${and(x.metrics)}`] : []), ...(x.payments ? ['you connect your payments, so profit can be measured'] : [])];
      return `<div class="card alert"><p><b>${esc(x.text)}</b></p><p>It can’t launch until ${esc(need.join(', and '))}. Only real data counts.</p>
      <div class="row">${x.metrics.length ? `<button class="primary" data-act="prefill" data-kind="analytics" data-provides="${esc(x.metrics.join(', '))}">Connect analytics</button>` : ''}${x.payments ? `<button class="${x.metrics.length ? 'ghost' : 'primary'}" data-act="prefill" data-kind="payments" data-provides="payment, refund, fee">Connect payments</button>` : ''}</div></div>`;
    }
    if (x.kind === 'stuck') {
      return `<div class="card alert"><p>${badge(x.by)}<b>${esc(x.text)}</b></p>
      ${x.reasons.length ? `<ul>${x.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      <p class="small mut">The team met on it ${x.tries} times without going ahead. Change the PvE or the data if something stands in the way, then let them meet on it again.</p>
      <div class="row"><button class="primary" data-act="retry-work" data-id="${esc(x.id)}">Let the team try again</button></div></div>`;
    }
    if (x.kind === 'blocked') {
      return `<div class="card alert"><p><b>${esc(x.text)}</b></p><ul>${x.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
      <div class="row"><button class="primary" data-act="retry-launch" data-id="${esc(x.id)}">Let the team try again</button></div></div>`;
    }
    if (x.kind === 'running') {
      return `<div class="card"><p><b>${esc(x.text)}</b></p><div class="row"><button class="ghost" data-act="open-import">Bring in data</button></div></div>`;
    }
    return `<div class="card"><p>${badge(x.by)}<b>${esc(x.text)}</b> <span class="small mut">${esc(x.id)}</span></p>
      ${x.plan ? `<p class="small">${esc(x.plan)}</p>` : ''}<p>${x.serves.map(s => `<span class="chip">${esc(s)}</span>`).join('')}</p>
      <div class="row"><button class="ghost" data-act="task-done" data-id="${esc(x.id)}">Mark done</button></div></div>`;
  }).join('') : '<p class="mut">Nothing waits for you.</p>';
}

function renderLog() {
  const log = appState(h).log.slice().reverse();
  const card = e => `<div class="card${e.problem ? ' alert' : ''}"><p>${badge(e.agent)}<b>${esc(e.title)}</b></p>
    ${e.summary ? `<p class="small">${esc(e.summary)}</p>` : ''}<p class="small mut">${esc(NAMES[e.agent] || e.agent)} · ${esc(when(e.at))}</p></div>`;
  const recent = log.slice(0, 5), earlier = log.slice(5);
  $('log').innerHTML = log.length ? recent.map(card).join('')
    + (earlier.length ? `<details id="log-more" ${isOpen('log-more') ? 'open' : ''}><summary>${earlier.length} earlier ${earlier.length === 1 ? 'step' : 'steps'}</summary>${earlier.map(card).join('')}</details>` : '')
    : '<p class="mut">Nothing yet. Run the agents to start.</p>';
}

function renderTests() {
  const exps = h.store.all('experiment').slice().reverse();
  $('tests').innerHTML = exps.length ? exps.map(e => {
    const v = h.experiments.view(OWNER, e.id);
    const round = h.meeting.all().filter(r => r.link && r.link.experiment === e.id && r.state !== 'void').pop();
    const rv = round ? h.meeting.view(OWNER, round.id) : null;
    const a = rv && rv.answer ? rv.answer[rv.decision ? rv.decision.item : 'q'] : null;
    const m = v.meeting;
    return `<div class="card"><p><span class="state">${esc(e.status.replace('_', ' '))}</span><b>${esc(e.title)}</b> <span class="small mut">${esc(e.id)}</span></p>
      <p class="small">${esc(e.hypothesis)}</p>
      ${e.variants.map((x, i) => `<div class="item"><span class="id">${esc(x.id)}</span><b>${esc(x.name)}</b>${i ? '' : ' <span class="small mut">control</span>'}<div class="small">${esc(x.description)}</div>${x.copy ? `<div class="small mut">“${esc(x.copy)}”</div>` : ''}${builtHtml(x.ui)}</div>`).join('')}
      <p class="small">Improves <span class="chip">${esc(v.objective.metric)}</span> · guarded by ${v.guardrails.map(g => `<span class="chip">${esc(g.metric)}</span>`).join('') || 'nothing'}</p>
      <p class="small mut">${v.design.perVersion.toLocaleString()} per version, to see a change of ${v.design.smallestChange} points from ${v.design.baseline}%: about ${v.design.days} days at ${v.design.dailyTraffic} a day.</p>
      ${v.progress ? `<p class="small">${v.progress.map(p => `${esc(p.version)}: ${p.units.toLocaleString()} of ${p.planned.toLocaleString()} (${p.done}%)`).join(' · ')}</p>` : ''}
      ${v.advice ? `<p class="small problem">${esc(v.advice)}</p>` : ''}
      ${m ? `<p class="small">The team picked it in ${esc(m.id)}. ${esc(m.why)}</p>` : `<p class="small mut">Designed by ${esc(NAMES[e.createdBy] || e.createdBy)}.</p>`}
      ${v.rewriting ? `<p class="small">The team is rewriting it in ${esc(v.rewriting.id)}.</p>` : ''}
      ${a ? `<p class="small">The team’s forecast that B wins: ${a.round1}% before the talk, ${a.round2}% after${rv.outcome ? `; it ${rv.outcome === 'yes' ? 'did' : 'didn’t'}` : ''}.</p>` : ''}
      ${v.interim && v.interim.rates ? `<p class="small mut">${esc(v.interim.warning)} ${v.interim.rates.map(r => `${esc(r.version)}: ${r.units} people${r.rate == null ? '' : `, ${r.rate}%`}`).join(' · ')}</p>` : ''}
      ${e.result ? `<p><b>${esc(e.result.summary)}</b></p>` : ''}</div>`;
  }).join('') : '<p class="mut">No tests yet.</p>';
}

/* Every meeting, newest first: the drafts and votes, the estimates, the talk and the team's decision,
   all without names. */
function renderMeetings() {
  const rounds = h.meeting.all().slice().reverse();
  if (!rounds.length) { $('meetings').innerHTML = '<p class="mut">None yet. The team decides every analysis, test design and rewrite in a meeting of all three agents.</p>'; return; }
  const shown = rounds.slice(0, 12);
  $('meetings').innerHTML = shown.map((r, i) => {
    const v = h.meeting.view(OWNER, r.id);
    const w = v.work;
    const d = v.decision;
    const what = w ? cap(WORK[w.kind]) : 'A forecast';
    const tag = v.state === 'void' ? [v.replaced ? 'Replaced' : 'Cancelled', '']
      : v.state === 'resolved' ? [`Scored: ${v.outcome}`, 'good']
        : v.state === 'closed' ? ['Not going ahead', 'bad']
          : d ? ['Went ahead', 'good'] : [STAGES[v.state], ''];
    const p = v.progress;
    const live = ['draft', 'vote', 'round1', 'talk', 'round2'].includes(v.state);
    const waiting = live ? `<p class="small mut">${esc(STAGES[v.state])}: ${w ? `${p.drafted} drafted, ${p.passed} passed, ${p.voted} voted, ` : ''}${p.round1} estimated, ${p.talked} talked, ${p.round2} estimated again${v.waitingOn && v.waitingOn.length ? `; waiting for ${esc(and(v.waitingOn))}` : ''}. Nothing opens until everyone has sealed.</p>` : '';
    const agendaIds = new Set((v.agenda || []).map(x => x.id));
    const drafts = v.drafts ? `<h3>Drafts</h3><p class="small mut">Each drafted in private. They opened together, without names${v.state === 'draft' || v.state === 'vote' ? '' : ', and are shown here by their votes'}.</p>${(v.state === 'draft' || v.state === 'vote' ? v.drafts : v.drafts.slice().sort((x, y) => (y.votes || 0) - (x.votes || 0))).map(x => `<div class="item"><span class="id">${esc(x.id)}</span>${x.votes != null ? `<b>${x.votes} ${x.votes === 1 ? 'vote' : 'votes'}</b> · ` : ''}${esc(x.text)}${x.draftedBy ? ` <span class="small mut">${x.draftedBy} drafted the same</span>` : ''}${agendaIds.has(x.id) ? ' <span class="chip">on the agenda</span>' : ''}</div>`).join('')}` : '';
    const agenda = w && v.agenda ? `<h3>On the agenda</h3>${v.agenda.map(x => `<div class="item"><span class="id">${esc(x.id)}</span><b>${esc(HOW[x.how] || x.how)}</b><div class="small">${esc(x.forecast)}</div></div>`).join('')}` : '';
    const round1 = v.round1 ? `<h3>Round 1</h3><p class="small mut">Each sealed before seeing anyone else’s. Shown without names.</p>${v.round1.map(x => `<div class="item">${w ? `<span class="id">${esc(x.item)}</span>` : ''}<b>${x.spread.low}% to ${x.spread.high}%</b>, median ${x.spread.median}%
      ${x.estimates.map(e => `<div class="small">${e.probability}%: ${esc(e.reason)}${e.evidence ? ` <span class="mut">(${esc(e.evidence.kind)})</span>` : ''}</div>`).join('')}
      ${x.minority ? `<div class="small mut">Strongest minority view: ${x.minority.probability}%, “${esc(x.minority.reason)}”</div>` : ''}</div>`).join('')}` : '';
    const talk = v.remarks && v.remarks.length ? `<h3>The talk</h3>${v.remarks.map(x => `<div class="item">${esc(x.text)}${x.about ? ` <span class="chip">${esc(x.about)}</span>` : ''}${x.ref ? ` <span class="chip">${esc(x.ref)}</span>` : ''}</div>`).join('')}` : '';
    const round2 = v.answer ? `<h3>Round 2</h3>${Object.entries(v.answer).map(([k, x]) => `<p class="small">${w ? `<b>${esc(k)}</b>: ` : ''}${x.round1}% before the talk, ${x.round2}% after (the median of ${x.n})</p>`).join('')}` : '';
    const decision = d ? `<p class="small"><b>${d.goes ? `The team goes ahead with ${esc(d.item)}` : 'Not going ahead'}</b>. ${esc(d.why)}${d.work && d.work.note ? ` ${esc(d.work.note)}` : ''}</p>` : '';
    const outcome = v.outcome ? `<p class="small">Scored: ${v.outcome === 'yes' ? 'it came true' : 'it didn’t come true'}.</p>` : '';
    const note = v.state === 'void' && v.note ? `<p class="small mut">${esc(v.note)}</p>` : '';
    return `<details id="meet-${esc(r.id)}" class="card${v.state === 'closed' ? ' alert' : ''}" ${isOpen(`meet-${r.id}`, i === 0) ? 'open' : ''}><summary><span><span class="state ${tag[1]}">${esc(tag[0])}</span><b>${esc(what)}</b> <span class="small mut">${esc(r.id)}</span></span></summary>
      <p class="small">${esc(v.question)}</p>${waiting}${decision}${drafts}${agenda}${round1}${talk}${round2}${outcome}${note}</details>`;
  }).join('') + (rounds.length > shown.length ? `<p class="small mut">The newest ${shown.length} of ${rounds.length} meetings.</p>` : '');
}

function renderData() {
  const m = h.data.money({ days: 28 });
  $('money').innerHTML = m.measured
    ? `<div class="figs"><div><b>${esc(money(m.profit, m.currency))}</b>profit, last 28 days</div><div><b>${esc(money(m.in, m.currency))}</b>in</div><div><b>${esc(money(m.out, m.currency))}</b>out</div></div>${m.note ? `<p class="small problem">${esc(m.note)}</p>` : ''}`
    : `<p>${esc(m.note)}</p>`;
  const sources = h.data.sources();
  $('sources').innerHTML = sources.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Source</th><th>Kind</th><th>Provides</th><th>Rows</th><th>Last import</th></tr></thead><tbody>
    ${sources.map(s => `<tr><td data-l="Source"><b>${esc(s.id)}</b></td><td data-l="Kind">${esc(s.kind)}</td><td data-l="Provides">${esc(s.provides.join(', '))}</td><td data-l="Rows">${s.rows}</td><td data-l="Last import">${s.lastImport ? esc(when(s.lastImport)) + (s.fresh ? '' : ' <span class="problem">old</span>') : 'never'}</td></tr>`).join('')}</tbody></table></div>`
    : '<p class="mut">No sources connected.</p>';
  const select = $('import-source');
  const keep = select.value;
  select.innerHTML = sources.map(s => `<option value="${esc(s.id)}">${esc(s.id)} (${esc(s.kind)})</option>`).join('');
  if (sources.some(s => s.id === keep)) select.value = keep;
}

function renderActivity() {
  const events = h.store.events({ limit: 30 });
  $('activity').innerHTML = `<div class="scroll"><table class="stack"><thead><tr><th>When</th><th>Who</th><th>What</th><th>About</th></tr></thead><tbody>
    ${events.map(e => `<tr><td data-l="When">${esc(when(e.at))}</td><td data-l="Who">${esc(NAMES[e.actor] || e.actor)}</td><td data-l="What">${esc(e.type.replace('.', ' '))}</td><td data-l="About">${esc(e.subject)}</td></tr>`).join('')}</tbody></table></div>
    <p class="small mut">The newest 30 of ${h.store.eventCount()} events. The log is append-only: nothing in it is ever changed.</p>`;
  $('activity-sum').textContent = `Every event: ${h.store.eventCount()} so far`;
  $('danger').innerHTML = confirming
    ? `<p><b>Delete this business and everything in it?</b> This can’t be undone.</p><button class="danger" data-act="delete-yes">Delete</button><button class="ghost" data-act="delete-no">Keep it</button>`
    : `<button class="ghost danger" data-act="delete" ${busy ? 'disabled' : ''}>Delete this business</button>`;
}

/* The route, with the current step in view where it doesn't fit. */
function drawStations() {
  const el = $('stations');
  el.innerHTML = stations().map(s => `<div role="listitem" class="${s.done ? 'done' : ''}${s.now ? ' now' : ''}"${s.now ? ' aria-current="step"' : ''}>${esc(s.label)}</div>`).join('');
  const now = el.querySelector('.now');
  if (now && el.scrollWidth > el.clientWidth) {
    const r = now.getBoundingClientRect(), box = el.getBoundingClientRect();
    el.scrollLeft += r.left - box.left - (box.width - r.width) / 2;
  }
}

function renderBiz() {
  if (!h) return;
  const app = appState(h);
  $('biz-name').textContent = h.workspace()?.name || 'A business';
  drawStations();
  $('talk').hidden = !!app.agreedAt;
  $('work').hidden = !app.agreedAt;
  $('biz').className = app.agreedAt ? 'working' : 'interviewing';
  renderPve();
  if (!app.agreedAt) { renderChat(); return; }
  renderRunbar();
  renderTodo();
  renderLog();
  renderMeetings();
  renderTests();
  renderData();
  renderActivity();
}

function startTicker() {
  clearInterval(ticker);
  ticker = setInterval(() => {
    if (!busy) { clearInterval(ticker); return; }
    const el = $('elapsed');
    if (el) el.textContent = seconds();
  }, 1000);
}

/* ---------- actions ---------- */

async function talk(text) {
  if (busy || !sample || !h) return;
  busy = { kind: 'talk', ctl: new AbortController(), started: Date.now(), text: '' };
  pending = text;
  problem = '';
  renderBiz();
  startTicker();
  try {
    await interviewTurn(h, ask, text, {
      signal: busy.ctl.signal,
      onText: ({ text: raw }) => {
        const m = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(raw);
        if (!m || !busy) return;
        try { busy.text = JSON.parse(`"${m[1].replace(/\\$/, '')}"`); } catch { return; }
        const live = $('live');
        if (live) { live.textContent = busy.text; live.classList.remove('wait'); }
      },
    });
    if (text && $('say').value.trim() === text) $('say').value = '';
    retryText = '';
  } catch (e) {
    retryText = text;
    if (e?.code !== 'cancelled') problem = message(e);
  } finally {
    busy = null;
    pending = '';
    renderBiz();
    persist();
  }
}

async function runAgents() {
  if (busy || !sample || !h) return;
  busy = { kind: 'run', ctl: new AbortController(), started: Date.now(), label: 'Starting…', text: '' };
  problem = '';
  renderBiz();
  startTicker();
  try {
    await run(h, ask, {
      signal: busy.ctl.signal,
      onStatus: s => { if (busy) { busy.label = s; busy.text = ''; renderRunbar(); } },
      onText: ({ text }) => { if (busy) { busy.text = text; const el = $('stream'); if (el) el.textContent = text; } },
      onStep: () => { renderLog(); renderMeetings(); renderTests(); renderTodo(); drawStations(); },
      save: persist,
    });
  } catch (e) {
    if (e?.code !== 'cancelled') problem = message(e);
  } finally {
    busy = null;
    renderBiz();
    persist();
  }
}

function act(fn) {
  try {
    problem = '';
    fn();
  } catch (e) {
    problem = message(e);
  }
  renderBiz();
  persist();
}

async function openBusiness(id) {
  if (busy || !saver) return;
  await saving;
  $('list').insertAdjacentHTML('afterbegin', '<p class="mut" id="opening">Opening…</p>');
  try {
    const store = await saver.load(id);
    h = new Harness({ store, now: clock });
    bid = id;
    conflict = false;
    problem = '';
    confirming = false;
    turnsShown = 0;
    notice('');
    const before = h.store.eventCount();
    h.tick();
    show('biz');
    renderBiz();
    if (h.store.eventCount() !== before) persist();
  } catch (e) {
    $('opening')?.remove();
    $('list').insertAdjacentHTML('afterbegin', `<p class="problem">${esc(message(e))}</p>`);
  }
}

async function goHome() {
  if (busy) busy.ctl.abort();
  await saving;
  h = null;
  bid = null;
  confirming = false;
  show('home');
  renderList();
}

/* A tap on a fold's summary is the viewer's choice; a fold drawn open or closed by the page is not. */
document.addEventListener('click', e => {
  const s = e.target.closest('summary');
  if (s && s.parentElement.id) opened[s.parentElement.id] = !s.parentElement.open;
}, true);
window.matchMedia('(max-width: 860px)').addEventListener('change', () => { if (h && !busy) renderBiz(); });

document.addEventListener('click', e => {
  const b = e.target.closest('button[data-act]');
  if (!b || b.disabled) return;
  const id = b.dataset.id;
  switch (b.dataset.act) {
    case 'open': openBusiness(id); break;
    case 'agree': act(() => { agree(h); }); window.scrollTo(0, 0); break;
    case 'reopen': act(() => { reopen(h); }); break;
    case 'retry-talk': talk(retryText); break;
    case 'run': runAgents(); break;
    case 'stop': busy?.ctl.abort(); break;
    case 'resume': act(() => h.resume(OWNER)); break;
    case 'approve': act(() => h.approvals.decide(OWNER, id, 'approve')); break;
    case 'reject': act(() => h.approvals.decide(OWNER, id, 'reject', 'Rejected in the app')); break;
    case 'retry-launch': act(() => retryLaunch(h, id)); break;
    case 'retry-work': act(() => retryWork(h, id)); break;
    case 'task-done': act(() => {
      const t = h.tasks.get(id);
      h.tasks.complete(OWNER, id, { checks: t.serves.map(ref => ({ ref, result: 'not_run', checkedBy: 'person' })), note: 'Done, marked in the app. Checks not run yet.' });
    }); break;
    case 'prefill':
      $('source-box').open = true;
      $('src-kind').value = b.dataset.kind;
      $('src-provides').value = b.dataset.provides;
      $('src-id').value = b.dataset.kind === 'payments' ? 'payments' : 'analytics';
      $('src-id').focus();
      break;
    case 'open-import': $('import-box').open = true; $('import-text').focus(); break;
    case 'delete': confirming = true; renderActivity(); break;
    case 'delete-no': confirming = false; renderActivity(); break;
    case 'delete-yes': (async () => {
      try { if (saver) { await saving; await saver.remove(bid); } } catch (err) { problem = message(err); }
      goHome();
    })(); break;
    default: break;
  }
});

$('start-form').addEventListener('submit', async e => {
  e.preventDefault();
  const idea = $('idea').value.trim();
  if (!idea || busy) return;
  if (!booted) {
    $('start').disabled = true;
    $('start').textContent = 'Connecting…';
    await ready;
    $('start').disabled = false;
    $('start').textContent = 'Start';
  }
  if (!sample) { notice('Claude isn’t available to this page here, so the agents can’t work.'); return; }
  h = new Harness({ store: new MemoryStore(), now: clock });
  startBusiness(h, idea);
  bid = `b-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  conflict = false;
  turnsShown = 0;
  problem = '';
  $('idea').value = '';
  show('biz');
  persist();
  talk('');
});

$('say-form').addEventListener('submit', e => {
  e.preventDefault();
  const text = $('say').value.trim();
  if (text) talk(text);
});

$('say').addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); $('say-form').requestSubmit(); }
});

$('stop-talk').addEventListener('click', () => busy?.ctl.abort());
$('back').addEventListener('click', goHome);

$('source-form').addEventListener('submit', e => {
  e.preventDefault();
  const out = $('source-result');
  try {
    const s = h.data.addSource(OWNER, { id: $('src-id').value.trim().toLowerCase(), kind: $('src-kind').value, provides: $('src-provides').value, note: $('src-note').value });
    out.textContent = `Connected ${s.id}. Bring in its data below.`;
    out.className = 'small';
    for (const f of ['src-id', 'src-provides', 'src-note']) $(f).value = '';
    renderBiz();
    persist();
  } catch (err) {
    out.textContent = message(err);
    out.className = 'small problem';
  }
});

$('import-file').addEventListener('change', async e => {
  const f = e.target.files && e.target.files[0];
  file = f ? { name: f.name, text: await f.text() } : null;
  $('import-result').textContent = file ? `${file.name} is ready to import.` : '';
});

$('import-form').addEventListener('submit', e => {
  e.preventDefault();
  const out = $('import-result');
  try {
    const source = $('import-source').value;
    if (!source) throw new Error('Connect a source first.');
    const typed = $('import-text').value.trim();
    const rows = file && !typed ? h.data.parse(file.text, file.name) : h.data.parse(typed, '');
    if (!rows.length) throw new Error('There are no rows to import.');
    const r = h.data.ingest(OWNER, source, rows, { note: file && !typed ? file.name : 'Pasted in the app' });
    const parts = [`Imported ${r.added} rows${r.duplicates ? `; ${r.duplicates} were already there` : ''}.`];
    for (const x of r.experiments || []) parts.push(x.result ? `${x.experiment}: ${x.result.summary}` : x.reason ? `${x.experiment} stopped: ${x.reason}` : `${x.experiment}: ${x.status.replace('_', ' ')}.`);
    if (r.growth && r.growth.length) parts.push('Organic growth was flagged: the agents research it next.');
    out.textContent = parts.join(' ');
    out.className = 'small';
    $('import-text').value = '';
    $('import-file').value = '';
    file = null;
    renderBiz();
    persist();
  } catch (err) {
    out.textContent = message(err);
    out.className = 'small problem';
  }
});

$('src-kind').innerHTML = SOURCE_KINDS.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('');

/* ---------- start ---------- */

const ready = (async () => {
  const c = window.claude;
  if (!c || typeof c.use !== 'function') {
    notice('Open this page in Claude: it asks Claude for the agents’ work and saves your businesses there.');
    return;
  }
  const [s, db, user] = await Promise.all([c.use('sample'), c.use('db'), c.use('user')]).catch(() => [null, null, null]);
  sample = s;
  const uid = user ? await user.id().catch(() => null) : null;
  const canWrite = user && typeof user.can === 'function' ? await user.can('data.write').catch(() => null) : null;
  if (db && uid && canWrite !== false) saver = new Saver(db, uid);
  if (!sample) notice('Claude isn’t available to this page here, so the agents can’t work. Open it in the Claude app or on claude.ai.');
  else if (!saver) notice(canWrite === false ? 'Your businesses can’t be saved here: that needs Contributor access to this page. You can still try it; it’s gone when you close the page.'
    : 'Your businesses can’t be saved in this view: sign in to keep them. You can still try it; it’s gone when you close the page.');
})().finally(() => {
  booted = true;
  if (listState === 'connecting') listState = 'none';
  if (saver) watchList();
  else renderList();
});
