/* What the page shows, as HTML made from the business and the state of the screen. Nothing here changes
   either. The words come from words.js and the day's form from numbers.js; this gives them their place:
   the flow, with what the owner has to do first joined to it, how much the business earns, and behind
   that the tests, the numbers, what the team made, its meetings and the plan, and the steps as blocks to
   plug together. The drawings come from art.js.
   html.js holds the template, which escapes everything that isn't HTML itself, and the parts all views share. */
import { OWNER } from '../src/harness.js';
import { KINDS } from '../src/document-words.js';
import { plural, and } from '../src/util.js';
import { LIBRARY, ONE_PART } from '../src/workflow.js';
import { apartFields, besideApart, nameOf as tookApart, stepSubject, subjectLine, takenView } from './apart.js';
import { appState, checkDraft, nextStep, todo, questionsAhead, NAMES, STAGE_STEP } from './agents.js';
import { crew, face, icon, looks, me } from './art.js';
import { askGroups, beachCard, beachFields, besideBeach, countForm, decidedView, groupsView } from './beachhead.js';
import { beliefPart, edgeCard, hasBeliefPart, testSees, testShows } from './edge.js';
import { askNow, needCard } from './needs.js';
import { goesOfTest, goesView, missCard, onlyThese, othersPart, sideCard, stakeBlock, stakeLine, wentPart } from './stakes.js';
import { CLOSING, besideIt, docsCard, goOnRow, newsCard, readIt, testDocs } from './documents.js';
import { html, raw, askForm, button, outward, tile, row, list, pill, fold, line, area, choice, tickbox } from './html.js';
import { sameSubject, subjectName } from '../src/apart.js';
import { VALUE, low, savesOf } from '../src/leverage.js';
import { change, costsNothing, sheetCard, sheetFields, worthBlock, worthFields } from './map.js';
import { besidePlan, modelFields, modelView, restsCard, whatIfs } from './model.js';
import { APPS, called, opensAt, placeOf } from './outside.js';
import {
  againText, amount, cap, currencyOf, dayText, detailsView, flowView, freedomText, growthViews, guestsView, habit, localDay, madeList, madeView, meetingView, nameOf, onDay, openTasks, plain, planView,
  refusalText, roomText, settled, sheetParts, sizeText, spendOf, stakesView, standsNow, stepPic, stepsNow, stepView, story, testView, thinkingView, thinView, tidy, todoView, waitText, whenText,
} from './words.js';
import { dayForm, filledDays, openDays, sourcesView, typesIn, lateFiles } from './numbers.js';

/** The letter of a test's version: outlined for the one to compare with, filled for a new one. */
const letter = (id, fresh) => html`<span class="letter ${fresh ? 'new' : ''}">${id}</span>`;
const meter = (label, value, of, text, says = label) => html`<div class="meter"><div class="meter-top"><b>${label}</b><span>${text}</span></div>
  <div class="track" role="img" aria-label="${says}: ${text}"><i style="width:${Math.max(0, Math.min(100, Math.round((value / of) * 100)))}%"></i></div></div>`;

/* The steps, wherever they are named. A step is the team's work, but a test is about real people. */
const stepTile = s => tile(stepPic(s.id), { test: 'live', growth: 'good' }[s.type] || 'team');
/** Steps side by side, small, joined by lines. What runs beside the others isn't joined. */
const chips = steps => html`<ol class="chips">${steps.map(s => html`<li class="${s.type === 'growth' ? 'beside' : ''}">${raw(icon(stepPic(s.id)))}${s.name}</li>`)}</ol>`;
const changeSteps = (n, kind = '') => button('steps', 'Change the steps', { pic: 'steps', kind, n });

/* ---------- the list of businesses ---------- */

const TURN = { you: 'Your turn', live: 'Running', paused: 'Paused', closed: 'Closed' };

export function homeList(items, state) {
  const late = ['slow', 'error'].includes(state) ? html`<p class="small mut">This list may be out of date: your saved businesses can’t be reached right now.</p>` : '';
  /* While the plan is being made there is no team yet, and what an earlier version saved doesn't say. */
  const top = b => (TURN[b.turn] || b.team ? html`<div class="top">${TURN[b.turn] ? pill(TURN[b.turn], b.turn) : html`<span></span>`}${b.team ? raw(crew([...NAMES.slice(0, b.team - b.guests), ...Array.from({ length: b.guests }, (_, guest) => ({ guest }))], '', 5)) : ''}</div>` : '');
  return html`${late}${items.map(b => html`<article class="card biz-card">${top(b)}
    <div><h3>${b.name || 'A business'}</h3><p>${b.stage}</p></div>
    ${b.profit ? html`<p class="fig"><b>${b.profit}</b> profit in 4 weeks</p>` : ''}
    <div class="foot"><span class="small mut">${b.savedAt ? `Saved ${when(b.savedAt, new Date().toISOString())}` : 'Only on this page: not saved'}</span>${button('open', 'Open', { id: b.id, kind: b.turn === 'you' ? 'primary' : '', pic: 'on' })}</div></article>`)}`;
}
const lowFirst = s => (s ? low(s) : s);
/** A moment inside a sentence: today and yesterday get a small letter, a weekday keeps its capital. */
const when = (iso, now) => whenText(iso, now).replace(/^(To|Yester)day/, lowFirst);

/* ---------- making the plan ---------- */

/** What Claude and the owner said, with answers to tap under the last question. */
export function chatView(h, ui) {
  const app = appState(h);
  const talking = ui.busy && ui.busy.kind === 'talk';
  const last = app.turns[app.turns.length - 1];
  const complete = !!app.draft && !app.problems.length && !talking;
  const tap = !talking && !ui.problem && last.role === 'claude';
  const quiet = !talking && !ui.problem && last.role === 'owner'; /* stopped, or closed before the answer came */
  const thin = complete ? thinView(h).map(x => x.text) : [];
  /* With one answer to tap, that says that they don't know it yet: what others don't see nobody can choose for them. */
  const said = last.suggestions || [], taps = !tap ? [] : [...said.map((s, i) => button('answer', s, { n: i, text: s, pic: 'up', off: !ui.claude })),
    ...((complete && app.ready) || said.length === 1 ? [] : [button('answer', 'I don’t know, you choose', { n: 'any', text: 'I don’t know. Choose what usually works best, and tell me what you chose.', pic: 'up', off: !ui.claude })])];
  return html`${app.turns.map(t => (t.role === 'owner' ? html`<div class="msg owner">${t.text}</div>` : html`<div class="by">${raw(me())}<div class="msg claude">${t.text}</div></div>`))}
    ${talking && ui.busy.said ? html`<div class="msg owner">${ui.busy.said}</div>` : ''}
    ${talking ? html`<div class="by busy">${raw(me())}<div class="msg claude ${ui.busy.text ? '' : 'wait'}" id="live">${ui.busy.text || 'Claude is thinking…'}</div></div>${ui.busy.text ? '' : permission(ui)}` : ''}
    ${ui.problem && !talking ? html`<div class="card you"><p>${ui.problem}</p>${ui.denied ? '' : row(button('retry-talk', 'Try again', { kind: 'primary' }))}</div>` : ''}
    ${quiet ? html`<div class="card you"><p>Claude hasn’t answered this yet.</p>${row(button('retry-talk', 'Ask Claude', { kind: 'primary', off: !ui.claude }))}</div>` : ''}
    ${taps.length ? html`<div class="answers" role="group" aria-label="Answers to tap">${taps}</div>` : ''}
    ${complete ? html`<div class="card you" id="agree-card"><h2>${app.ready ? 'The plan is complete' : 'You can agree on this plan'}</h2>
      <p>Read it, and say so if something should be different. Once you agree, the team starts and works by itself until it needs you.</p>
      ${thin.length ? html`<h3>Good to know</h3>${list(thin)}` : ''}
      <h3>The steps it takes</h3>${chips(h.workflow.get().steps)}${row(changeSteps('plan'))}
      ${ui.ahead ? html`<p class="small mut">Until it needs you, that takes about ${ui.ahead} questions to Claude, on your own usage. You can stop it at any time.</p>` : ''}
      ${row(button('agree', 'Agree and start the team', { kind: 'primary', pic: 'check', off: !ui.claude }), ui.phone ? button('read-plan', 'Read the plan') : '', h.pve.root() ? '' : readIt(h, 'proposal'))}</div>` : ''}`;
}

/** Claude's own question whether this page may use it can hide behind other things: say what to do. */
/** Before Claude's first word: what to do when it asks for permission. */
export const permission = ui => (ui.granted ? '' : html`<p class="small permission">If Claude asks whether this page may use your account, choose Allow. Without it nothing here can think.</p>`);

const items = (xs, more) => xs.map(x => html`<li><b>${x.text}</b>${x.measure ? html`<span>${x.measure}</span>` : ''}${x.kit ? html`<span>${x.kit}</span>` : ''}${more(x)}${x.asked ? html`<span class="mut">${x.asked}</span>` : ''}${x.check ? html`<span class="mut">How to check: ${x.check}</span>` : ''}</li>`);
const part = (pic, tone, title, body) => html`<section class="part">${tile(pic, tone)}<div><h3>${title}</h3>${body}</div></section>`;
const points = (pic, tone, title, xs, more = () => '') => (xs.length ? part(pic, tone, title, html`<ul class="items">${items(xs, more)}</ul>`) : '');

/** Something customers want. In the agreed plan the owner says of a guess what they found out about it. */
function wish(ui, w, agreed) {
  const id = `wish:${w.id}`, f = k => `wish-${w.id}-${k}`;
  return html`<li><b>${w.text}</b>${w.who ? html`<span>${w.who}</span>` : ''}${w.matters ? html`${pill(w.matters, '')} ` : ''}${pill(w.label, w.tone)}${w.source ? html`<span class="mut">${w.source}</span>` : ''}
    ${!agreed || w.known !== 'guess' ? '' : ui.asking !== id ? button('ask', 'I found out', { id, kind: 'link', says: `I found out: ${w.text}` })
      : askForm('found-out', w.id, choice(f('how'), 'What did you find out?', '', [['', 'Choose'], ['heard', 'Customers said it themselves'], ['seen', 'The numbers show it'], ['no', 'It isn’t so: take it out of the plan']]),
        area(f('source'), 'Who said it, or which numbers show it?', '', { rows: 2, place: 'Three of the five people I asked' }))}</li>`;
}

/** How something in the agreed plan stands now. Of what only a person can tell, the owner says it here. */
function standing(ui, s) {
  if (!s) return '';
  const n = s.ref.split(':')[1], id = `check:${n}`, f = k => `check-${n}-${k}`;
  return html`${!s.known ? '' : s.rank < 4 ? html`${pill(s.label, s.tone)}<span>${s.now}</span>` : html`<span>${s.now}</span>`}
    ${!s.byHand ? '' : ui.asking !== id ? button('ask', s.known ? 'I checked it again' : 'I checked it', { id, kind: 'link', says: `I checked it${s.known ? ' again' : ''}: ${s.text}` })
      : askForm('checked', n, choice(f('holds'), 'Does it hold?', '', [['', 'Choose'], ['yes', 'Yes, it holds'], ['no', 'No, it doesn’t hold']]), area(f('saw'), 'What did you look at, and what did you see?', '', { rows: 2 }))}`;
}

/** The plan, from the problem to the details: what customers want, what must hold, what gets better, and what
    is settled by now. Once it is agreed it also says how everything in it stands. */
function planBody(h, ui) {
  const p = planView(h);
  if (!p) return html`<p class="mut">It takes shape here as you answer.</p>`;
  const stands = p.agreedAt ? standsNow(h) : new Map(), found = p.agreedAt ? detailsView(h) : [];
  const now = x => standing(ui, stands.get(x.ref));
  const guess = p.agreedAt && thinView(h).find(x => x.kind === 'guess');
  return html`<dl class="offer">${p.offer.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    ${p.problem ? part('problem', 'live', 'The problem it solves', html`<p>${p.problem}</p>`) : ''}
    ${hasBeliefPart(p) ? part('sees', 'you', 'What others don’t see', beliefPart(h, ui, p)) : ''}
    ${p.wishes.length ? part('wishes', 'live', 'What customers want', html`${guess ? html`<p class="mut">${guess.text}</p>` : ''}<ul class="items">${p.wishes.map(w => wish(ui, w, p.agreedAt))}</ul>`) : ''}
    ${points('must', 'you', 'Must always be true', p.must, now)}${points('limit', 'you', 'Fixed limits', p.limits, now)}${points('better', 'team', 'What the team improves', p.better, now)}
    ${p.decided.length ? part('yes', 'you', 'What you decided', html`<ul class="items">${p.decided.map(d => html`<li><b>${d.label}</b><span>${d.value}</span></li>`)}</ul>`) : ''}
    ${p.not.length ? part('fence', 'you', 'What isn’t part of it', html`<ul class="items">${p.not.map(x => html`<li><span>${x}</span></li>`)}</ul>`) : ''}
    ${p.risks.length ? part('risk', '', 'What can go wrong', html`<ul class="items">${p.risks.map(x => html`<li><b>${x.risk}</b>${x.measure ? html`<span>${x.measure}</span>` : ''}</li>`)}</ul>`) : ''}
    ${found.length ? part('check', 'good', 'Settled by now', html`<ul class="items">${found.map(d => html`<li><b>${d.title}</b>${d.text ? html`<span>${d.text}</span>` : ''}${button('see', linkTo(d.to), { tab: d.to[0], id: d.to[1], n: 'settled', kind: 'link' })}</li>`)}</ul>`) : ''}
    ${p.check ? part('eye', '', 'How to check the work', html`<p>${p.check}</p>`) : ''}`;
}

/** The plan while it is being made, beside the conversation. */
export function draftView(h, ui) {
  const parts = settled(h), done = parts.filter(x => x.done).length;
  const p = planView(h);
  const app = appState(h);
  const { problems } = checkDraft(app.draft);
  const all = done === parts.length;
  return fold(ui, 'draft-box', html`<h2>${all ? 'The plan' : 'The plan so far'}</h2>${all ? '' : html`<span class="small mut">${done} of ${parts.length} settled</span>`}`, html`
    ${p && p.title ? html`<p class="big">${p.title}</p>` : ''}
    ${all ? '' : html`<ul class="ticks">${parts.map(x => html`<li class="${x.done ? 'done' : ''}">${x.label}<span class="sr">${x.done ? ', settled' : ', still open'}</span></li>`)}</ul>`}
    ${all && problems.length ? html`<p class="small mut">Still open: ${plain(h, problems[0])}</p>` : ''}
    ${planBody(h, ui)}`, { open: !ui.phone || all, cls: 'legend' });
}

/* ---------- today ---------- */

/** What waits for the owner, as the page groups it: a test's work is part of its own card, and work for a
    test that isn't up for a yes yet can still change, so it isn't shown. */
export function forOwner(h) {
  const days = openDays(h);
  return todo(h).filter(x => x.kind !== 'task' || !x.experiment).map(x => {
    if (x.kind !== 'running') return { ...x, asks: !h.documents.closed() };
    const files = lateFiles(h, x.id);
    return { ...x, days, files, asks: days.length + files.length > 0 };
  });
}

/** How many things wait, for the mark on the tab. */
export const waitingCount = h => forOwner(h).filter(x => x.asks).length;

/** The flow of a business: a station for each step, joined by lines, the team on the one where it is now, and
    a line from there to what has to be done. What is done leads to its place in the app. With more stations
    than fit side by side it scrolls. */
export function flowStrip(h, ui) {
  const step = ui.busy && ui.busy.kind === 'run' ? ui.busy.step || { kind: 'team' } : null;
  const stations = flowView(h, { step, asks: forOwner(h).some(x => x.kind === 'running' && x.asks) });
  const at = stations.findIndex(s => s.state === 'now'), now = stations[at];
  const mood = step ? 'busy' : ['Paused', 'Closed'].includes(now.tag) ? 'asleep' : now.id === 'win' && todo(h)[0].won ? 'happy' : '';
  const inside = s => html`${tile(s.pic, s.state === 'next' ? '' : s.by, s.state === 'done')}<span class="about">${['now', 'on'].includes(s.state) ? pill(s.tag, s.tone) : html`<span class="tag">${s.tag}</span>`}<b>${s.title}</b></span>`;
  const long = stations.length > 5;
  return html`<div class="wrap over"><p>${h.workflow.get().name}</p>${long && !ui.phone ? html`${button('flow-back', '', { pic: 'back', kind: 'round', says: 'Look at earlier steps' })}${button('flow-on', '', { pic: 'back', kind: 'round flip', says: 'Look at later steps' })}` : ''}${changeSteps('flow', 'link')}</div>
    <ol class="flow ${long ? 'long' : ''}" id="line" style="--at:${at};--n:${Math.max(stations.length, 5)}" aria-label="Where this business is">${stations.map((s, i) => html`<li class="${s.state}" ${raw(s.state === 'now' ? 'aria-current="step"' : '')}>${i ? wire(i, s.state) : ''}
    ${s.state === 'now' ? raw(crew(looks(h), mood)) : ''}${s.to ? html`<button type="button" class="node" id="b-flow-${s.id}" data-act="see" data-tab="${s.to[0]}" data-id="${s.to[1] || ''}">${inside(s)}</button>` : html`<div class="node">${inside(s)}</div>`}</li>`)}<li class="into ${at < 3 || long ? 'straight' : ''}" aria-hidden="true"></li></ol>`;
}
/** The line from the station before: down to every second one, and up again. */
const wire = (i, state) => raw(`<svg class="wire ${i % 2 ? 'down' : 'up'} ${state === 'next' ? 'later' : ''}" viewBox="0 0 40 32" aria-hidden="true"><path d="${i % 2 ? 'M0 0h9a11 11 0 0 1 11 11v10a11 11 0 0 0 11 11h9' : 'M0 32h9a11 11 0 0 0 11-11v-10a11 11 0 0 1 11-11h9'}"/><circle cx="0" cy="${i % 2 ? 0 : 32}" r="4"/><circle cx="40" cy="${i % 2 ? 32 : 0}" r="4"/></svg>`);

const stages = s => (s.stages ? html`<ol class="stages" aria-label="Where the meeting is">${s.stages.map((label, i) => html`<li class="${i < s.at ? 'done' : i === s.at ? 'now' : ''}" ${raw(i === s.at ? 'aria-current="step"' : '')}>${label}</li>`)}</ol>` : '');

function working(h, ui) {
  const s = ui.busy.step ? stepView(h, ui.busy.step) : { title: 'The team starts', doing: '', stages: null };
  return html`<section class="card now" aria-labelledby="now-title"><h2 id="now-title">${s.title}</h2>
    ${stages(s)}<p>${ui.busy.looks ? `First Claude looks up ${subjectName(ui.busy.looks, { you: true })} on the web, once for all of them.` : s.doing}</p>
    <p class="small mut"><span id="count">${ui.busy.of ? `${ui.busy.done} of ${ui.busy.of} agents ready. ` : ''}</span><span id="elapsed"></span></p>${permission(ui)}
    ${row(button('stop', 'Stop', { pic: 'stop', off: ui.busy.stopping }))}
    <p class="small mut">Keep this page open. If you close it, the team goes on from here when you come back.</p></section>`;
}

function goCard(h, ui, next) {
  const s = stepView(h, next);
  if (ui.problem) {
    return html`<section class="card you"><h2>The team stopped halfway</h2><p>${ui.problem}</p>${ui.denied ? '' : row(button('go', 'Try again', { kind: 'primary', pic: 'again', off: !ui.claude }))}
      <p class="small mut">What was done is saved.</p></section>`;
  }
  const n = questionsAhead(h);
  return html`<section class="card you"><h2>The team can go on</h2><p>Next: ${lowFirst(s.title)}.</p>
    ${row(button('go', 'Let the team go on', { kind: 'primary', pic: 'play', off: !ui.claude }))}
    <p class="small mut">${n ? `About ${n} questions to Claude, on your own usage. ` : ''}It works by itself until it needs you.</p></section>`;
}

/** What an agent in another app is asked now: the owner copies the question, pastes it there and brings the
    answer back. ui.passed is the question that was copied, ui.refused the answer that couldn't be used. */
function passCard(h, ui, x) {
  const v = todoView(h, x), a = h.agent(x.agent), name = called(h, x.agent), place = placeOf(a), link = opensAt(a);
  const id = `${x.round}:${x.agent}:${x.stage}`;
  const copied = ui.passed === id, no = ui.refused && ui.refused.id === id ? ui.refused : null;
  const step = (n, body) => html`<li><span class="letter ${n === (copied ? 2 : 1) ? 'new' : ''}">${n}</span><div>${body}</div></li>`;
  return html`<section class="card you pass" id="at-${x.agent}"><div class="head">${raw(face(looks(h, [a])[0]))}<div><h2>${v.title}</h2><p>${v.text}</p></div></div>
    ${stages(stepView(h, { kind: STAGE_STEP[x.stage], round: x.round }))}
    ${no ? html`<div role="alert" class="apart"><h4>The team can’t use this answer yet</h4><p>${refusalText(h, no.reason)}</p><p>Tell ${name} what is wrong, and paste its new answer below.</p></div>` : ''}
    <ol class="do">${step(1, no ? button('copy-again', `Copy what to tell ${name}`, { id, pic: 'copy', kind: copied ? '' : 'primary' }) : button('copy-question', copied ? 'Copy the question again' : 'Copy the question', { id, pic: 'copy', kind: copied ? '' : 'primary' }))}
      ${step(2, html`<p>Paste it in ${place || `the app where ${name} lives`} and send it.</p>${link ? row(outward(link, `Open ${place}`, copied ? 'primary' : '')) : ''}`)}
      ${step(3, html`${area(`pass-${id}`, 'Paste the whole answer here', '', { rows: 3 })}${row(button('hand-in', 'Hand it in', { id, pic: 'check', kind: copied ? 'primary' : '' }))}`)}</ol>
    <div class="skip">${button('go-without', `Go on without ${name}`, { id, kind: 'link' })}<p class="small mut">It takes part again in the next meeting.</p></div></section>`;
}

const versions = t => html`<div class="versions">${t.versions.map((v, i) => html`<div class="version"><p class="role">${letter(v.id, i)}<span>${v.role}</span></p><h4>${v.name}</h4><p>${v.description}</p>
  ${v.copy ? html`<blockquote>${v.copy}</blockquote>` : ''}${v.price ? html`<p>${v.price}</p>` : ''}${v.built ? html`<p class="small mut">${v.built}</p>` : ''}</div>`)}</div>`;

const chanceLine = t => (t.chance ? html`<p>The team gives the new version a chance of ${t.chance.after} in 100 to win.</p>${t.meeting ? button('see', 'See how they decided', { tab: 'team', id: t.meeting, kind: 'link' }) : ''}` : '');

/** What a test needs before people can see it, to tick off, and the instructions to hand on. */
function buildList(h, id, { title = 'First, get it ready' } = {}) {
  const tasks = h.tasks.list().filter(t => t.experiment === id);
  return html`<h3>${title}</h3>
    ${tasks.length ? html`<ul class="tasks">${tasks.map(t => html`<li><label><input type="checkbox" id="task-${t.id}" data-task="${t.id}" ${raw(t.status === 'open' ? '' : 'checked')}><span><b>${t.title}</b>${t.plan ? html`<span class="mut">${tidy(h, t.plan)}</span>` : ''}</span></label></li>`)}</ul>` : ''}
    <p>The agents can’t build it themselves. Give these instructions to whoever does: someone you know, or Claude in a new chat.</p>
    ${row(button('copy-brief', 'Copy the instructions', { id, pic: 'copy' }))}`;
}

function approvalCard(h, ui, x) {
  const v = todoView(h, x);
  const spend = spendOf(h, x);
  if (!x.experiment) return html`<section class="card you"><h2>${v.title}</h2>${spend ? stakeBlock(stakesView(h, spend.stakes, spend.why)) : ''}${list(v.points)}${row(button('approve', 'Say yes', { id: x.id, kind: 'primary' }), button('refuse', 'Say no', { id: x.id }))}</section>`;
  const t = testView(h, x.experiment);
  const change = ui.asking === `change:${t.id}`, drop = ui.asking === `drop:${t.id}`, sure = ui.asking === `start:${t.id}`;
  const open = openTasks(h, t.id).length;
  const high = !!t.stakes && t.stakes.high;
  return html`<section class="card you"><h2>${v.title}</h2>${high ? stakeBlock(t.stakes) : ''}<p>${t.idea}</p>${versions(t)}${testSees(t.sees)}${high ? '' : stakeBlock(t.stakes)}<p>${t.size}</p>${chanceLine(t)}${besideIt(h, x)}
    ${buildList(h, t.id)}
    <h3>Then start it</h3><p>${v.text} So start once ${t.versions.length > 2 ? 'every version works' : 'both versions work'}.</p>${v.points.map(p => html`<p class="small mut">${p}</p>`)}
    ${change ? html`<label for="change-${t.id}">What should be different?</label><textarea id="change-${t.id}" rows="3" data-keep></textarea>
      ${row(button('send-back', 'Send it back to the team', { id: x.id, exp: t.id, kind: 'primary' }), button('never-mind', 'Never mind'))}`
    : drop ? html`<p><b>Drop this test?</b> The team then looks for another one.</p>${row(button('drop', 'Drop it', { id: t.id, kind: 'primary' }), button('never-mind', 'Keep it'))}`
    : sure ? html`<p><b>${open === 1 ? 'One thing on the list isn’t' : `${open} things on the list aren’t`} ticked off yet. Is everything ready?</b> The days count from the start, so without working versions the test runs out of time.</p>${row(button('approve', 'Yes, start it', { id: x.id, exp: t.id, kind: 'primary' }), button('never-mind', 'Not yet'))}`
      : row(open ? button('ask', 'Start the test', { id: `start:${t.id}`, kind: 'primary', pic: 'play' }) : button('approve', 'Start the test', { id: x.id, exp: t.id, kind: 'primary', pic: 'play' }), button('ask', 'Ask for a change', { id: `change:${t.id}`, pic: 'edit' }), button('ask', 'Drop it', { id: `drop:${t.id}`, kind: 'link' }))}</section>`;
}

/** What the owner found out about what an idea is worth to people: best while they try it, and later too. */
function askWorth(h, ui, m) {
  const id = `worth:${m.id}`, f = k => `worth-${m.id}-${k}`, s = m.sheet && m.sheet.saves;
  if (!s || !['waiting', 'trying', 'in_use'].includes(m.status)) return '';
  if (ui.asking !== id) return row(button('ask', ['heard', 'seen'].includes(s.known.known) ? 'I know more now' : 'I found out', { id, kind: 'link', says: `I found out what ${m.title} is worth to them` }));
  return askForm('found-worth', m.id, choice(f('how'), 'What did you find out?', '', [['', 'Choose'], ['heard', 'They told me what they’d do'], ['seen', 'The numbers show it'], ['none', 'They have no other use for it']]),
    worthFields(f, s.known, currencyOf(h)), area(f('source'), 'Who said it, or which numbers show it?', '', { rows: 2, place: 'The planner, after a day with the new order' }));
}

const partsOf = (h, ui, m, worth = '') => (m.sheet ? sheetCard(m, h.now(), worth) : m.business ? modelView(h, ui, m) : m.beach ? groupsView(h, ui, m) : m.apart ? takenView(ui, m) : html`<div class="paper"><h3>${m.title}</h3>${m.parts.map(p => html`${m.parts.length > 1 ? html`<h4>${p.name}</h4>` : ''}<p>${p.text}</p>`)}</div>`);
const servesText = m => (m.serves.length ? html`<p class="small mut">It serves this in your plan: ${and(m.serves.map(lowFirst))}.</p>` : '');

/** What the owner writes instead of the team: a title and every part, starting from what was made last, or from the
    one it is about when several are in use. */
function writeForm(h, step, about = '') {
  const s = h.made.stepOf(step), last = s.apart && about ? h.made.get(about) : h.made.latest(step);
  const text = (name, i) => (last && ((last.parts.find(p => p.name === name) || last.parts[i] || {}).text)) || '';
  if (s.apart) return html`<div class="write">${line(`w-${step}-title`, 'Title', last.title)}${apartFields(step, last, currencyOf(h))}</div>
    ${row(button('write-made', 'Save it and use it', { id: step, of: last.id, kind: 'primary', pic: 'check' }), button('never-mind', 'Never mind'))}`;
  /* Of groups the owner fills in, the words beside them can wait. */
  if (s.beach) return html`<div class="write">${line(`w-${step}-title`, 'Title', last ? last.title : '', 'Start at one school gate')}${beachFields(step, last && last.beach)}<details><summary>More about it, if you like</summary><div class="fold">${s.parts.map((name, i) => area(`w-${step}-${i}`, name, text(name, i), { rows: 2 }))}</div></details></div>
    ${row(button('write-made', 'Save it', { id: step, kind: 'primary', pic: 'check' }), button('never-mind', 'Never mind'))}`;
  return html`<div class="write">${line(`w-${step}-title`, 'Title', last ? last.title : '')}${s.parts.map((name, i) => area(`w-${step}-${i}`, name, text(name, i), { rows: s.sheet || s.model ? 2 : 4 }))}${s.sheet ? sheetFields(step, last && last.sheet && { ...last.sheet, saves: savesOf(last) }, currencyOf(h)) : ''}${s.model ? modelFields(step, last && last.model, currencyOf(h)) : ''}</div>
    ${row(button('write-made', s.sheet ? 'Save it' : 'Save it and use it', { id: step, kind: 'primary', pic: 'check' }), button('never-mind', 'Never mind'))}`;
}

/** What the owner can do with something that was made, or the question that one of those asks first. */
function madeActions(ui, m, buttons) {
  if (ui.asking === `change:${m.id}`) {
    return html`${area(`change-${m.id}`, 'What should be different?', '')}${m.business ? whatIfs(ui, m.id) : ''}${row(button('back-made', 'Send it back to the team', { id: m.id, kind: 'primary' }), button('never-mind', 'Never mind'))}`;
  }
  if (ui.asking === `drop:${m.id}`) {
    const waits = m.status !== 'in_use', idea = m.sheet && waits;
    return html`<p><b>${idea ? 'Drop' : waits ? 'Go on without' : 'Stop using'} ${m.thing}?</b> ${m.stays ? `The team stays with “${m.stays}”.` : m.beach ? 'The team then works for everybody at once, and not for one small group first.' : 'The team no longer works from it.'} You can still ask for another one later, under Team.</p>
      ${row(button('drop-made', idea ? 'Drop it' : waits ? 'Go on without it' : 'Stop using it', { id: m.id, kind: 'primary' }), button('never-mind', 'Keep it'))}`;
  }
  return row(...buttons);
}
const askChange = m => button('ask', m.beach && m.status === 'in_use' ? 'Let the team look for others' : 'Ask for a change', { id: `change:${m.id}`, pic: 'edit' });
const writeIt = (step, label, about = '') => button('ask', label, { id: `write:${step}${about && `:${about}`}` });

/* What happens with a version of the owner's own. */
const OWN = { sheet: 'You try yours once, and the team builds on it when it holds.', beach: 'You ask people in the groups you fill in here, and what they do decides.' };
/* What the team gave a chance to. */
const bet = m => (m.sheet ? 'your test shows it helps' : m.beach ? `“${m.beach.groups[0].name}” turns out to hang lowest` : 'you use it as it is');

/** Something the team made, that waits for the owner's yes. */
function madeCard(h, ui, x) {
  const v = todoView(h, x), m = madeView(h, x.id);
  if (ui.asking === `write:${m.step}`) return html`<section class="card you"><h2>Change ${m.thing}</h2><p>${m.sheet ? OWN.sheet : m.beach ? OWN.beach : 'The team works from yours as soon as you save it.'}</p>${writeForm(h, m.step)}</section>`;
  const high = !!m.stakes && m.stakes.high;
  return html`<section class="card you"><h2>${v.title}</h2><p>${v.text}</p>${high ? stakeBlock(m.stakes) : ''}${partsOf(h, ui, m, askWorth(h, ui, m))}${high ? '' : stakeBlock(m.stakes)}${servesText(m)}
    ${m.chance == null ? '' : html`<p>The team gives it a chance of ${m.chance} in 100 that ${bet(m)}.</p>${button('see', 'See how they decided', { tab: 'team', id: m.meeting, kind: 'link' })}`}
    ${madeActions(ui, m, [button('use-made', m.sheet ? 'I’ll try it' : m.beach ? 'I’ll ask them' : 'Use it', { id: m.id, kind: 'primary', pic: 'check' }), askChange(m), writeIt(m.step, 'Change it yourself'), button('ask', m.sheet ? 'Drop the idea' : 'Go on without it', { id: `drop:${m.id}`, kind: 'link' })])}
    ${m.seen ? html`<p class="small mut">The agents can’t put it online themselves. After your yes you find it under Team, to copy.</p>` : ''}</section>`;
}

/** An idea the owner tries once. What they measured is shown with what it means before it counts, because it
    decides. */
function tryCard(h, ui, x) {
  const v = todoView(h, x), m = madeView(h, x.id), p = sheetParts(m), f = k => `try-${m.id}-${k}`;
  const found = ui.asking === `tried:${m.id}` && ui.found;
  const skip = ui.asking === `skip:${m.id}`;
  if (ui.asking === `write:${m.step}`) return html`<section class="card you"><h2>Change ${m.thing}</h2><p>${OWN.sheet}</p>${writeForm(h, m.step)}</section>`;
  return html`<section class="card you"><h2>${v.title}</h2><p>${v.text}</p>
    <div class="paper">${change(m.sheet)}${costsNothing(m.sheet)}<p>${p.test}</p><h4>Whose permission or equipment it needs</h4><p>${p.ask}</p><h4>What to ask the people who need it</h4><p>“${VALUE.ask}”</p></div>
    <h3>${m.sheet.measure}</h3><p>${m.sheet.rule}</p>
    ${found ? html`<p class="big">${found.text}</p>${testShows(h, ui, m, found)}<p>${found.held ? 'The team builds on it from here.' : 'The team drops it, and looks for another.'} Is this what you measured? It can’t be changed after this.</p>
      ${row(button('tried', 'Yes, save it', { id: m.id, sure: 'yes', kind: 'primary', pic: 'check' }), button('never-mind', 'Change the numbers'))}`
    : skip ? html`<p><b>Skip the test?</b> The team then builds on the idea without knowing whether it helps.</p>${row(button('skip-made', 'Skip it', { id: m.id, kind: 'primary' }), button('never-mind', 'I’ll try it first'))}`
      : [`change:${m.id}`, `drop:${m.id}`].includes(ui.asking) ? madeActions(ui, m, [])
        : html`<div class="write"><div class="pairs"><div>${line(f('before'), 'Before the change', '', '', 'decimal')}</div><div>${line(f('after'), 'After the change', '', '', 'decimal')}</div></div>
            <div class="pairs"><div>${line(f('minutes'), 'Minutes it took you, if you know', '', '', 'numeric')}</div></div>${area(f('note'), 'What did you notice? You can leave this empty.', '', { rows: 2 })}</div>
          ${row(button('tried', 'See what it says', { id: m.id, kind: 'primary', pic: 'on' }), askChange(m), writeIt(m.step, 'Change it yourself'), button('ask', 'Skip the test', { id: `skip:${m.id}` }), button('ask', 'Drop the idea', { id: `drop:${m.id}`, kind: 'link' }))}`}
    ${found ? '' : testShows(h, ui, m)}${worthBlock(m.sheet, askWorth(h, ui, m))}${fold(ui, `sheet-${m.id}`, 'The whole idea', partsOf(h, ui, m))}</section>`;
}

/** The owner asks a few people in every group. What the numbers decide is shown before it counts, because the team
    goes on with it at once. */
function askCard(h, ui, x) {
  const v = todoView(h, x), m = madeView(h, x.id), sheet = h.made.get(x.id), yard = sheet.beach.measure;
  const found = ui.asking === `asked:${m.id}` && ui.found, skip = ui.asking === `skip:${m.id}`;
  if (ui.asking === `write:${m.step}`) return html`<section class="card you"><h2>Change ${m.thing}</h2><p>${OWN.beach}</p>${writeForm(h, m.step)}</section>`;
  if (found) return html`<section class="card you"><h2>What people did</h2>${decidedView(h, sheet, found)}</section>`;
  return html`<section class="card you"><h2>${v.title}</h2><p>${v.text}</p><h3>First: how does it go now?</h3>${askNow()}<h3>Then: who does this?</h3><p class="big">${yard.yes}.</p>
    ${skip ? html`<p><b>Start without asking?</b> The team then starts with “${sheet.beach.groups[0].name}”, because it thinks they hang lowest. Nobody asked them, so that is a guess.</p>${row(button('skip-made', 'Start with them', { id: m.id, kind: 'primary' }), button('never-mind', 'I’ll ask them first'))}`
      : [`change:${m.id}`, `drop:${m.id}`].includes(ui.asking) ? madeActions(ui, m, [])
        : html`${askGroups(ui, sheet)}
          ${row(button('asked', 'Save what they did', { id: m.id, kind: 'primary', pic: 'on' }), m.plugged ? askChange(m) : '', writeIt(m.step, 'Change it yourself'), button('ask', 'Start without asking', { id: `skip:${m.id}` }), button('ask', 'Go on without it', { id: `drop:${m.id}`, kind: 'link' }))}`}
    ${fold(ui, `sheet-${m.id}`, 'Everything about these groups', partsOf(h, ui, m))}</section>`;
}

/** Once a week the owner fills in what they see the group do that is captured first. */
function countCard(h, ui, x) {
  const v = todoView(h, x);
  return html`<section class="card you"><h2>${v.title}</h2><p>${v.text}</p>${countForm(h.made.get(x.id), currencyOf(h), true)}</section>`;
}

/** How the business, the plan and the team are doing at a pit stop, in a line each. */
const threeOf = s => html`<dl class="trio">${[['numbers', 'The business', s.business], ['plan', 'The plan', s.plan], ['team', 'The team', s.team]].map(([pic, label, x]) => html`<div><dt>${raw(icon(pic))}${label}</dt><dd><b class="${x.tone || ''}">${x.big}</b>${x.small ? html`<span>${x.small}</span>` : ''}</dd></div>`)}</dl>`;
const standList = xs => html`<ul class="items">${xs.map(x => html`<li><b>${x.text}</b>${pill(x.label, x.tone)}<span>${x.now}</span></li>`)}</ul>`;

/** The changes to the plan that go with the advice. While the owner decides on more than one, each has a
    tick, on from the start; after that it says whether it was made. */
const swaps = (m, s, deciding) => html`<ul class="tasks swaps">${s.changes.map((c, i) => {
  const says = html`<b>${c.title}</b>${c.was.map(x => html`<del><span class="sr">It was: </span>${x}</del>`)}${c.now.map(x => html`<ins><span class="sr">It becomes: </span>${x}</ins>`)}<span class="mut">${c.why}</span>${c.fits === false ? html`<span class="bad">Your plan has changed since, so this no longer fits.</span>` : ''}`;
  return deciding && s.changes.length > 1 ? html`<li><label><input type="checkbox" id="pit-${m.id}-${i}" data-keep ${raw(c.fits === false ? 'disabled' : 'checked')}><span>${says}</span></label></li>`
    : html`<li class="told"><div>${says}</div>${c.taken == null ? '' : pill(c.taken ? 'Changed' : 'Left as it was', c.taken ? 'good' : '')}</li>`;
})}</ul>`;

/** A pit stop: the team held everything against the plan and advises, and the owner decides. What it takes to
    decide comes first; everything else is a tap away. */
function pitStopCard(h, ui, x) {
  const v = todoView(h, x), m = madeView(h, x.id), s = m.stop;
  const wrong = s.stands.filter(y => y.rank < 2), many = s.changes.length > 1;
  const said = m.parts[m.parts.length - 1];
  const decide = (what, label, more) => button('decide', label, { id: m.id, n: what, ...more });
  const talk = button('reopen', 'Change the plan with Claude', { pic: 'edit', off: !!ui.busy || !ui.claude });
  const halt = kind => button('ask', 'Stop', { id: `stop:${m.id}`, kind, pic: 'stop' });
  const choices = {
    go_on: [decide('go_on', 'Go on', { kind: 'primary', pic: 'play' }), talk, halt()],
    change: [decide('change', many ? 'Make the ticked changes' : 'Make this change', { kind: 'primary', pic: 'check', off: s.changes.every(c => c.fits === false) }), decide('go_on', `Go on without ${many ? 'them' : 'it'}`), talk, halt()],
    stop: [halt('primary'), decide('go_on', 'Go on anyway'), talk],
  }[s.advice];
  return html`<section class="card you"><h2>${v.title}</h2><p>${v.text}</p>${threeOf(s)}
    ${wrong.length ? html`<h3>What needs a look</h3>${standList(wrong)}` : ''}
    <div class="paper"><h3>${m.title}</h3><p>${said.text}</p></div>
    ${s.changes.length ? html`<h3>${many ? 'The changes' : 'The change'} to your plan</h3>${swaps(m, s, true)}` : ''}
    ${m.chance == null ? '' : html`<p>The team gives it a chance of ${m.chance} in 100 that you follow this advice.</p>`}<div class="row docs-of">${m.chance == null ? '' : button('see', 'See how they decided', { tab: 'team', id: m.meeting, kind: 'link' })}${besideIt(h, x)}</div>
    ${ui.asking === `stop:${m.id}` ? html`<p><b>Stop and close the project?</b> ${CLOSING}</p>${row(decide('stop', 'Close it', { kind: 'primary', pic: 'stop' }), button('never-mind', 'Never mind'))}`
    : madeActions(ui, m, [...choices, button('ask', 'Let them look again', { id: `change:${m.id}`, kind: 'link' })])}
    ${fold(ui, `stands-${m.id}`, 'Everything in your plan, one by one', standList(s.stands))}
    ${fold(ui, `seen-${m.id}`, 'What the team saw', m.parts.slice(0, -1).map(p => html`<h4>${p.name}</h4><p>${p.text}</p>`))}</section>`;
}

/** A pit stop to read back: what was advised, on what, and what was decided. */
const pastStop = (h, ui, m) => html`${threeOf(m.stop)}${partsOf(h, ui, m)}
  ${m.stop.changes.length ? html`<h3>What it advised to change</h3>${swaps(m, m.stop, false)}` : ''}${m.stop.own ? html`<p>You changed the plan in your own words.</p>` : ''}${m.stop.note ? html`<p>You said: “${m.stop.note}”</p>` : ''}
  ${fold(ui, `stands-${m.id}`, 'How everything in your plan stood', standList(m.stop.stands))}`;

function dataCard(h, ui, x) {
  const v = todoView(h, x);
  return html`<section class="card you"><h2>${v.title}</h2><p>${v.text}</p>
    ${ui.asking === 'file' ? html`<label for="file-from">Where will the file come from?</label><input id="file-from" data-keep autocomplete="off" placeholder="Stripe, your web shop, a spreadsheet">
      ${row(button('expect-file', 'Use this', { kind: 'primary' }), button('never-mind', 'Never mind'))}`
    : html`${row(button('type-in', 'I’ll type them in', { kind: 'primary', pic: 'edit' }), button('ask', 'They come in a file', { id: 'file', pic: 'file' }))}
      <p class="small mut">Typing takes a minute at the end of each day: how many people came, how many paid, and how much.</p>`}</section>`;
}

/* A quick test ends when its days are over, however many people came: so its days are what fills up. */
const daysOf = t => { const n = Math.min(t.day.n, t.day.of); return html`<div class="meters">${meter('Days', n, t.day.of, `Day ${n} of at most ${t.day.of}`)}</div>`; };
const progress = t => (t.quick && t.day ? daysOf(t) : t.progress ? html`<div class="meters">${t.progress.map((p, i) => meter(letter(p.version, i), p.n, p.of, `${p.n.toLocaleString('en-US')} of ${p.of.toLocaleString('en-US')} ${t.units}`, `Version ${p.version}`))}</div>` : '');

function runningCard(h, ui, x) {
  const t = testView(h, x.id);
  const today = localDay(h.now());
  const typed = typesIn(h);
  const days = x.days;
  const late = days.length ? `Numbers are missing for ${days.length <= 3 ? days.map(d => dayText(d, today)).join(', ') : `${days.length} days`}.` : '';
  const files = sourcesView(h).some(s => s.on);
  const early = t.wait && today < t.wait.from;
  const over = h.experiments.over(h.experiments.get(x.id));
  return html`<section class="card ${x.asks ? 'you' : ''}"><h2>“${t.title}” ${t.quick && t.quick.best ? 'goes once more' : 'is running'}</h2>
    ${!t.quick ? '' : html`<p>${t.quick.best ? `Version ${t.quick.best.id}, “${t.quick.best.name}”, did best, and that can be luck. Now other people decide, between that one and version A.` : `${cap(plural(t.versions.length, 'version'))} side by side: what people do decides, and the best one then goes once more.`}</p>`}
    ${over ? html`<p>Its days are over. It ends as soon as the numbers of its last days are in.</p>` : ''}
    ${t.waitsForNumbers && !t.quick ? html`<p>Enough people came in; the result waits for the newest numbers.</p>` : ''}${progress(t)}
    ${early ? html`<p>The first people count ${onDay(t.wait.from, today)}, ${plural(t.wait.days, 'day')} after they started: only then it’s clear what they do. Until then there’s nothing to fill in for this test.</p>` : ''}
    ${typed && !early ? html`<p>${late || (t.wait && today === t.wait.from ? 'The first people count today. Fill in the numbers at the end of the day, or tomorrow.' : t.day.n > 1 ? 'All days up to today are filled in.' : 'Fill in the numbers for today at the end of the day, or tomorrow.')}</p>${row(button('fill', days.length ? `Fill in ${dayText(days[0], today)}` : 'Fill in today', { day: days[0] || today, kind: days.length ? 'primary' : '', pic: 'edit' }))}` : ''}
    ${files ? html`<p>${x.files.length ? `The newest numbers from ${and(x.files)} are more than two days old.` : 'Bring in the newest file as it comes.'}</p>${row(button('see', 'Bring in a file', { tab: 'numbers', id: 'file-box', pic: 'file', kind: x.files.length && !days.length ? 'primary' : '' }))}` : ''}
    ${besideIt(h, x)}${openTasks(h, t.id).length ? buildList(h, t.id, { title: 'Still to do' }) : ''}</section>`;
}

function todoCard(h, ui, x) {
  if (x.kind === 'approval') return approvalCard(h, ui, x);
  if (x.kind === 'data') return dataCard(h, ui, x);
  if (x.kind === 'running') return runningCard(h, ui, x);
  if (x.kind === 'made') return madeCard(h, ui, x);
  if (x.kind === 'pitstop') return pitStopCard(h, ui, x);
  if (x.kind === 'try') return tryCard(h, ui, x);
  if (x.kind === 'side') return sideCard(h, ui, x);
  if (x.kind === 'again') return onlyThese(h, x);
  if (x.kind === 'ask') return askCard(h, ui, x);
  if (x.kind === 'count') return countCard(h, ui, x);
  if (x.kind === 'outside') return passCard(h, ui, x);
  const v = todoView(h, x);
  const actions = {
    after: () => html`<p class="small mut">Whoever built it can do that. Give them the instructions.</p>${row(button('shown', 'Done', { id: x.id, kind: 'primary', pic: 'check' }), button('copy-after', 'Copy the instructions', { id: x.id, pic: 'copy' }))}`,
    stuck: () => {
      const again = button('retry-work', 'Let the team try again', { id: x.id, kind: 'primary', pic: 'again' });
      const [, step] = /^make:(.+)$/.exec(x.id) || [];
      if (!step || h.workflow.step(step).review) return row(again, button('see', 'Look at the plan', { tab: 'plan' }));
      return ui.asking === `write:${step}` ? writeForm(h, step) : row(again, writeIt(step, 'Write it yourself'), changeSteps('stuck'));
    },
    done: () => row(changeSteps('next', 'primary')),
    blocked: () => row(button('retry-launch', 'Let the team try again', { id: x.id, kind: 'primary', pic: 'again' }), button('drop', 'Drop this test', { id: x.id, kind: 'link' })),
    stopped: () => goOnRow(h),
    paused: () => row(button('go-on', 'Let it go on', { id: x.id, kind: 'primary', pic: 'play' }), button('drop', 'End this test', { id: x.id, kind: 'link' })),
    tested: () => row(button('look-again', 'Look for new ideas', { kind: 'primary' }), button('see', 'See what was tested', { tab: 'tests' })),
    task: () => html`<ul class="tasks"><li><label><input type="checkbox" id="task-${x.id}" data-task="${x.id}"><span><b>Done</b></span></label></li></ul>`,
  }[x.kind];
  /* A win is worth a moment. */
  return html`<section class="card ${x.asks === false ? '' : 'you'}">${x.won ? html`<div class="glow cheer">${raw(crew(looks(h).slice(0, 5), 'happy'))}</div>` : ''}<h2>${v.title}</h2>${v.text ? html`<p>${v.text}</p>` : ''}${list(v.points)}${besideIt(h, x)}${actions ? actions() : ''}</section>`;
}

/** The profit over four weeks, from the numbers that came in. '' while nobody brings the money in. */
export function profitText(h) {
  const m = h.data.money({ days: 28 });
  return m.measured && h.data.sources().some(s => s.kind === 'payments' && s.rows) ? amount(m.profit, m.currency) : '';
}

/** The profit beside the business's name, where it always shows. */
export function profitView(h) {
  const text = profitText(h);
  return text ? html`<button type="button" id="b-profit" class="profit" data-act="see" data-tab="numbers"><b>${text}</b><span>profit in 4 weeks</span></button>` : '';
}

/** What the profit is made of. */
function profitTile(h) {
  if (!profitText(h)) return '';
  const m = h.data.money({ days: 28 });
  return html`<section class="card"><h2>The last 4 weeks</h2><dl class="sum"><div><dt>Came in</dt><dd>${amount(m.in, m.currency)}</dd></div><div><dt>Went out</dt><dd>${amount(Math.abs(m.out), m.currency)}</dd></div><div><dt>Profit</dt><dd><b>${amount(m.profit, m.currency)}</b></dd></div></dl>
    ${m.note ? html`<p class="small mut">The newest numbers are more than two days old.</p>` : ''}</section>`;
}

const linkTo = ([tab, id]) => (tab === 'docs' || /^made-/.test(id) ? 'Read it' : { tests: 'See the test', team: 'See the meeting', numbers: 'See the numbers' }[tab]);

function storyView(h, ui) {
  const all = story(h);
  if (!all.length) return '';
  const shown = ui.more.story ? all : all.slice(0, 5);
  const now = h.now();
  return html`<section class="card story"><h2>What happened</h2><ol id="story">${shown.map((e, i) => html`<li class="${e.tone || ''}"><p><b>${e.text}</b></p>${e.detail ? html`<p>${e.detail}</p>` : ''}
    <p class="small mut">${whenText(e.at, now)} ${e.to && e.to[1] ? button('see', linkTo(e.to), { tab: e.to[0], id: e.to[1], n: i, kind: 'link' }) : ''}</p></li>`)}</ol>
    ${all.length > 5 ? button('more', ui.more.story ? 'Show less' : `Show ${all.length > 40 ? 'more' : `${all.length - 5} more`}`, { id: 'story', kind: 'link' }) : ''}</section>`;
}

/** Everything that matters now: what the team does, what waits for the owner, the profit, what happened. */
export function todayView(h, ui) {
  const next = nextStep(h);
  const busy = ui.busy && ui.busy.kind === 'run';
  const waits = forOwner(h);
  const first = busy ? working(h, ui) : next.kind !== 'wait' ? goCard(h, ui, next) : '';
  const cards = waits.map(x => todoCard(h, ui, x));
  if (!first && !cards.length) {
    cards.push(next.why === 'later' ? html`<section class="card"><h2>${againText(h, next)}</h2><p>Until then every step is done. Open this page that day or later, and the team goes on.</p></section>`
      : html`<section class="card"><h2>Nothing waits for you</h2><p>The team has done what it can for now.</p></section>`);
  }
  const growth = growthViews(h).map(g => html`<section class="card"><h2>${g.title}</h2><p>${g.text}</p><p class="small mut">${g.next}</p></section>`);
  /* On a wide screen what people need stands next to what they get for it, and that takes the wide column. */
  const needs = needCard(h, ui);
  return html`<div class="two today"><div class="main">${first}${cards}${ui.phone ? '' : needs}</div><div class="side">${newsCard(h, waits)}${beachCard(h, ui)}${edgeCard(h, ui)}${ui.phone ? needs : ''}${missCard(h, ui)}${restsCard(h, ui)}${growth}${storyView(h, ui)}</div></div>`;
}

/* ---------- tests ---------- */

/* The versions of a quick test that weren't shown to anybody, and why. */
const heldOf = t => (!t.quick || !t.quick.held.length ? '' : html`<h4>Not shown to anybody</h4><ul class="items">${t.quick.held.map(x => html`<li><b>${x.text}</b>${x.why.map(w => html`<span>${w}</span>`)}</li>`)}</ul>`);

function testCard(h, ui, id, docs) {
  const t = testView(h, id);
  const ended = ['concluded', 'undecided', 'stopped'].includes(t.status);
  const live = ['running', 'paused'].includes(t.status);
  const who = ui.person[id];
  const end = ui.asking === `end:${id}`;
  return html`<article class="card test" id="at-${id}"><p>${pill(t.label, t.tone)}</p><h2>${t.title}</h2>
    ${t.result ? html`<p class="big">${t.result}</p>` : ''}${t.after ? html`<p>From then on everyone gets version ${t.after.version}, “${t.after.name}”.</p>` : ''}<p>${t.idea}</p>
    ${t.day && !t.quick ? html`<p>Day ${t.day.n} of about ${t.day.of}.</p>` : ''}${progress(t)}${goesView(goesOfTest(h, h.experiments.get(id)))}${testSees(t.sees)}
    ${t.soFar ? fold(ui, `far-${id}`, 'How it goes so far', html`<ul class="items">${t.soFar.map(s => html`<li><b>Version ${s.version}</b><span>${s.text}</span></li>`)}</ul>
      <p class="small mut">Don’t decide on this. An early lead often disappears, so the test only decides ${t.quick ? 'when its days are over' : 'once enough people have come in'}.</p>`) : ''}
    ${t.advice ? html`<p>${t.advice}</p>` : ''}
    ${fold(ui, `what-${id}`, 'The versions', html`${versions(t)}<ul class="items"><li><b>It should bring</b><span>${t.goal}</span></li>${t.limits.length ? html`<li><b>It must not break</b>${t.limits.map(l => html`<span>${l}</span>`)}</li>` : ''}</ul>${ended ? '' : stakeBlock(t.stakes)}${heldOf(t)}
      <p>${t.size}</p><p class="small mut">${t.guess}</p>`, { open: !ended })}
    ${t.chance && !ended ? chanceLine(t) : t.meeting ? html`<p>${button('see', 'How the team decided on it', { tab: 'team', id: t.meeting, kind: 'link' })}</p>` : ''}
    ${testDocs(docs, id)}${t.status === 'awaiting_approval' ? row(button('see', 'Decide on it', { tab: 'today', id: '', kind: 'primary' })) : ''}
    ${live || t.status === 'awaiting_approval' ? fold(ui, `build-${id}`, 'Building it', buildList(h, id, { title: 'What it needs' })) : ''}
    ${t.status === 'running' ? fold(ui, `who-${id}`, 'Who sees which version?', html`<p>The same person always sees the same version. To place people by hand, fill in their name, email address or number.</p>
      <label for="person-${id}">Person</label><input id="person-${id}" data-keep autocomplete="off" autocapitalize="none" spellcheck="false">
      ${row(button('who', 'Look it up', { id }))}<p role="status">${who ? `${who.name} sees version ${who.version}.` : ''}</p>`) : ''}
    ${live ? (end ? html`<p><b>End this test?</b> It stops without an answer, and can’t start again.</p>${row(button('drop', 'End it', { id, kind: 'primary' }), button('never-mind', 'Keep it'))}`
      : row(...(t.status === 'paused' ? [button('go-on', 'Let it go on', { id, kind: 'primary' })] : []), button('ask', 'End this test', { id: `end:${id}`, kind: 'link' }))) : ''}</article>`;
}

export function testsView(h, ui) {
  const ids = h.store.all('experiment').map(e => e.id).reverse();
  const think = thinkingView(h), docs = h.documents.list();
  return html`<div class="two"><div class="main">${ids.length ? ids.map(id => testCard(h, ui, id, docs)) : html`<section class="card"><h2>No tests yet</h2>
      <p>The team chooses the first one in a meeting. A test shows versions side by side to real people, and real numbers say which one is better.</p></section>`}</div>
    <div class="side">${think ? html`<section class="card"><h2>What the team thinks</h2><p class="small mut">${think.question}</p><p>${think.conclusion}</p>
      <ul class="items">${think.ideas.map(i => html`<li><b>${i.title}</b><span>${i.claim}</span><span>${pill(i.state, i.tone)}</span></li>`)}</ul>
      ${think.few ? html`<p class="small mut">Where a few could decide: ${lowFirst(think.few)}</p>` : ''}
      ${think.overturn ? html`<p class="small mut">What would change their mind: ${lowFirst(think.overturn)}</p>` : ''}</section>` : ''}</div></div>`;
}

/* ---------- numbers ---------- */

/** Profit per week, as rows with bars from one zero line. */
function weeks(h) {
  const m = h.data.money({ days: 56 });
  const rows = m.weeks.slice(m.weeks.findIndex(w => w.in || w.out)).reverse();
  if (!m.weeks.some(w => w.in || w.out)) return '';
  const top = Math.max(0, ...rows.map(w => w.profit)), low = Math.min(0, ...rows.map(w => w.profit)), span = top - low || 1;
  const short = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return html`<section class="card"><table class="weeks"><caption>Profit per week</caption><thead class="sr"><tr><th>Week</th><th>Profit</th><th></th></tr></thead><tbody>${rows.map(w => html`<tr title="${amount(w.in, m.currency)} in, ${amount(Math.abs(w.out), m.currency)} out"><th scope="row">${short(w.from)} to ${short(w.to)}</th>
    <td class="num">${amount(w.profit, m.currency)}</td><td class="plot" aria-hidden="true"><i class="zero" style="left:${(-low / span) * 100}%"></i><i class="${w.profit < 0 ? 'neg' : 'pos'}" style="left:${((Math.min(0, w.profit) - low) / span) * 100}%;width:${(Math.abs(w.profit) / span) * 100}%"></i></td></tr>`)}</tbody></table></section>`;
}

const field = (id, label, value, { money = false, sr = false } = {}) => html`<label class="${sr ? 'sr' : ''}" for="${id}">${label}</label><input id="${id}" data-keep data-day inputmode="${money ? 'decimal' : 'numeric'}" autocomplete="off" value="${value}">`;

/** A day to fill in: per version what came in, and the rest of the business. */
function dayView(h, ui) {
  const today = localDay(h.now());
  const open = openDays(h);
  const day = ui.day || open[0] || today;
  const f = dayForm(h, day);
  const name = dayText(day, today);
  const id = x => `n|${day}|${x}`;
  return html`<section class="card" id="day-form"><h2>Numbers for ${name}</h2>
    ${ui.note.day ? html`<p role="status" class="good">${ui.note.day}</p>` : ''}
    ${open.length ? html`<p>${open.length === 1 && open[0] === day ? 'This day isn’t filled in yet.' : 'Not filled in yet:'}</p>${open.length === 1 && open[0] === day ? '' : html`<div class="row">${open.slice(0, 8).map(d => button('day', cap(dayText(d, today)), { day: d, kind: d === day ? 'on' : '' }))}</div>`}` : ''}
    <div class="pick"><label for="day">Day</label><input id="day" type="date" max="${today}" value="${day}"></div>
    ${f.tests.map(t => html`<fieldset><legend>“${t.title}”</legend><div class="grid" style="--n:${t.versions.length}">
      ${t.versions.map((v, i) => html`<p class="role">${letter(v.id, i)}<span>${v.name}</span></p>`)}
      ${t.fields.map(x => html`<p class="what">${x.label}</p>${t.versions.map(v => html`<div>${field(id(`${t.id}|${v.id}|${x.id}`), `${x.label}, version ${v.id}`, f.values[`${t.id}|${v.id}|${x.id}`], { money: x.money, sr: true })}</div>`)}`)}</div>
      <p class="small mut">${t.wait ? `Count people ${plural(t.wait, 'day')} after they started, with everything they have paid by then. The money is shared evenly over who paid.` : 'Money in is everything that version’s people paid that day. It is shared evenly over who paid.'}</p></fieldset>`)}
    ${f.early.map(t => html`<p>“${t.title}” has nothing to fill in for this day. People count ${plural(t.wait, 'day')} after they started, the first ones ${onDay(t.from, today)}.</p>`)}
    ${f.closed.length ? html`<p class="small mut">What you filled in for ${f.closed.map(x => `“${x}”`).join(' and ')} stays as it is, because the result depends on it.</p>` : ''}
    ${f.rest.length ? html`<fieldset><legend>${f.tests.length ? 'Everything else' : 'Money'}</legend><div class="pairs">${f.rest.map(x => html`<div>${field(id(`rest||${x.id}`), x.label, f.values[`rest||${x.id}`], { money: true })}</div>`)}</div>
      ${f.tests.length ? html`<p class="small mut">Only what isn’t in the test above.</p>` : ''}</fieldset>` : ''}
    ${fold(ui, 'from-box', 'Where did new people come from? (optional)', html`<p>Fill this in, and the team notices when more people come without you paying for it. That needs a few weeks of numbers.</p>
      <div class="pairs">${f.from.map(x => html`<div>${field(id(`from|${x.id}|new_people`), x.label, f.values[`from|${x.id}|new_people`])}</div>`)}</div>`, { open: f.counted })}
    <p class="small mut">Leave a field empty for 0. You can change a day later.</p>
    ${ui.error.day ? html`<p role="alert" class="bad">${ui.error.day}</p>` : ''}
    ${ui.odd.length ? html`<div role="alert">${ui.odd.map(o => html`<p><b>${o}</b></p>`)}<p>Is that right?</p></div>${row(button('save-day', 'Yes, save it', { day, sure: 'yes', kind: 'primary' }), button('never-mind', 'Change it'))}`
    : row(button('save-day', `Save the numbers for ${name}`, { day, kind: 'primary', pic: 'check' }))}</section>`;
}

function fileView(h, ui) {
  const sources = sourcesView(h);
  return fold(ui, 'file-box', 'Bring in a file', html`
    ${sources.length ? html`<ul class="items">${sources.map(s => html`<li><b>${s.name}</b><span>${s.text}</span></li>`)}</ul>` : ''}
    <label for="import-from">Where is it from?</label><input id="import-from" data-keep list="import-names" autocomplete="off" placeholder="Stripe, your web shop, a spreadsheet"><datalist id="import-names">${sources.map(s => html`<option value="${s.name}">`)}</datalist>
    <label for="import-file">The file</label><input id="import-file" type="file" accept=".csv,.tsv,.txt,.json,.jsonl,text/csv,application/json">
    <p class="small" role="status">${ui.file ? `${ui.file.name} is ready to bring in.` : ''}</p>
    <label for="import-text">Or paste a table</label><textarea id="import-text" rows="5" data-keep autocapitalize="none" spellcheck="false" placeholder="at, metric, value, …"></textarea>
    ${ui.error.file ? html`<p role="alert" class="bad">${ui.error.file}</p>` : ''}${ui.note.file ? html`<p role="status" class="good">${ui.note.file}</p>` : ''}
    ${row(button('import', 'Bring it in', { kind: 'primary', pic: 'file' }))}
    <h3>What the table needs</h3><p>A row for each number, with a first line that names the columns. Rows that are already here are skipped.</p>
    <ul class="items"><li><b>at</b><span>The day, like ${localDay(h.now())}</span></li><li><b>metric</b><span>${countable(h)}</span></li><li><b>value</b><span>The number. Money that went out has a minus sign.</span></li>
      <li><b>currency</b><span>Only for money: ${currencyOf(h)}</span></li><li><b>unit</b><span>Who paid, for money from a test</span></li><li><b>experiment and version</b><span>Which test and version it belongs to</span></li><li><b>channel</b><span>Where people came from, if you know it</span></li></ul>
    ${row(button('copy-example', 'Copy an example', { pic: 'copy' }))}`, { cls: 'card', open: !typesIn(h) && sources.length > 0 });
}
const countable = h => {
  const names = [...new Set(h.store.all('experiment').flatMap(e => h.experiments.metricsNeeded(e)).map(m => nameOf(h, m)))];
  return `What it is. For money: payment, refund or cost.${names.length ? ` For a count: ${names.join(', ')}.` : ''}`;
};

export function numbersView(h, ui) {
  const typed = typesIn(h);
  const today = localDay(h.now());
  const cur = h.policy().currency;
  const days = filledDays(h).slice(0, ui.more.days ? 60 : 7);
  return html`<div class="two"><div class="main">${typed ? dayView(h, ui) : html`<section class="card"><h2>Keep the numbers here</h2><p>Only real numbers count for the team, and profit counts most. Fill in what came in and went out at the end of each day.</p>
      ${row(button('type-in', 'I’ll type them in', { kind: 'primary', pic: 'edit' }))}</section>`}${fileView(h, ui)}</div>
    <div class="side">${profitTile(h)}${weeks(h)}
      ${days.length ? html`<section class="card"><h2>Days you filled in</h2><ul class="days">${days.map(d => html`<li>${button('day', cap(dayText(d.day, today)), { day: d.day, n: 'done', kind: 'link' })}<span class="num">${amount(d.in, cur)} in</span><span class="num">${amount(Math.abs(d.out), cur)} out</span></li>`)}</ul>
        ${filledDays(h).length > 7 ? button('more', ui.more.days ? 'Show less' : 'Show more', { id: 'days', kind: 'link' }) : ''}</section>` : ''}</div></div>`;
}

/* ---------- the team ---------- */

/** The estimates on one line from 0 to 100: a dot for each agent, and a mark for what they settled on. */
const strip = c => html`<div class="strip" role="img" aria-label="Before talking: ${c.before.low} to ${c.before.high} in 100. ${c.after == null ? '' : `After: ${c.after} in 100.`}">
  <i class="range" style="left:${c.before.low}%;width:${c.before.high - c.before.low}%"></i>${c.all.map(p => html`<i class="dot" style="left:${p}%"></i>`)}${c.after == null ? '' : html`<i class="mark" style="left:${c.after}%"></i>`}</div>`;

function meetingCard(h, ui, id, first) {
  const m = meetingView(h, id);
  const p = m.progress;
  const most = Math.max(1, ...m.proposals.map(x => x.votes || 0));
  const title = html`<span class="meet-title"><span>${pill(m.label, m.tone)}</span><b>${m.title}</b>${m.chosen && m.chosen !== m.title ? html`<span class="mut">${m.chosen}</span>` : ''}</span>`;
  return html`<div id="at-${id}">${fold(ui, `meet-${id}`, title, html`
    ${m.decided ? html`<p><b>${m.decided}</b></p>` : ''}
    ${m.live && p ? html`<p>${[p.drafted && `${p.drafted} proposed`, p.passed && `${p.passed} had no proposal`, p.looked && `${p.looked} looked for danger`, p.voted && `${p.voted} voted`, p.round1 && `${p.round1} estimated`, p.talked && `${p.talked} discussed`, p.learnt && `${p.learnt} said what it taught`].filter(Boolean).join(', ') || 'It has just begun'}. Nobody sees the others’ work until everyone is done.</p>` : ''}
    ${m.proposals.length ? html`<h3>The proposals</h3><ul class="votes">${m.proposals.map(x => html`<li><b>${x.title}</b>${x.text ? html`<span>${x.text}</span>` : ''}${x.same > 1 ? html`<span class="small mut">${x.same} agents proposed this.</span>` : ''}${stakeLine(x)}
      ${x.votes == null || !m.votes ? '' : html`<span class="score"><i style="width:${(x.votes / most) * 100}%"></i><span>${plural(x.votes, 'vote')}</span></span>`}</li>`)}</ul>` : ''}
    ${m.chances.length ? html`<h3>What they expect</h3><p class="small mut">${m.chanceOf}, on a line from 0 to 100. Each dot is one agent, before they talked${m.chances.some(c => c.after != null) ? '; the mark is what they settled on after' : ''}.</p>
      ${m.chances.map(c => html`<div class="chance"><p><b>${c.title}</b>: ${c.before.low === c.before.high ? c.before.low : `${c.before.low} to ${c.before.high}`} in 100${c.after == null ? '' : `, then ${c.after}`}</p>${strip(c)}${fold(ui, `why-${id}-${m.chances.indexOf(c)}`, 'Why they think so', list(c.reasons))}</div>`)}` : ''}
    ${wentPart(h, m)}${m.taught.length ? html`<h3>What it taught them</h3>${list(m.taught)}` : ''}${m.tried ? othersPart(h, ui, id) : ''}
    ${m.said.length ? html`<h3>What they said</h3>${list(m.said)}` : ''}${m.outcome ? html`<p><b>${m.outcome}</b></p>` : ''}
    ${m.without.length ? html`<p class="small mut">The team went on without ${and(m.without)}.</p>` : ''}`, { open: first, cls: 'card' })}</div>`;
}

/* ---------- agents from outside ---------- */

/* The two ways an agent from outside takes part here. The first is the owner's work, the second the team's. */
const WAYS_IN = [
  ['hand', 'pass', 'you', 'You pass its questions on', 'It lives in another app, like ChatGPT or Gemini. In a meeting you copy three or four questions to it, and paste its answers here.'],
  ['instructions', 'plug', 'team', 'It works here by itself', 'You paste the instructions it was made with. It runs on your Claude, like the others.'],
];

/** An agent from outside, to add or to change: how it takes part first, and then what that needs. id: 'new', or
    the agent that is changed. */
function guestForm(h, ui, id, how) {
  const a = id === 'new' ? null : h.agent(id), was = a ? a.outside : {};
  const f = k => `out-${id}-${k}`;
  const room = a ? '' : roomText(h);
  const about = {
    hand: () => html`${line(f('name'), 'What is it called?', a ? called(h, id) : '', 'Max')}
      ${choice(f('app'), 'Where does it live?', a && was.how === 'hand' ? was.app || '' : APPS[0][0], [...APPS.map(([name]) => [name, name === 'Claude' ? 'Claude, in a chat or project of your own' : name]), ['', 'Another app']])}
      ${line(f('link'), 'Its own link, if it has one', was.link || '', 'https://chatgpt.com/g/…', 'url')}
      <p class="small mut">Its questions hold your plan, your numbers and what the team made. The company behind that app gets to see them.</p>`,
    instructions: () => html`${line(f('name'), 'What is it called?', a ? called(h, id) : '', 'Max')}
      ${area(f('text'), 'Its instructions', was.instructions || '', { rows: 6, place: 'You are a sales coach. You look at every plan through the eyes of someone who has to pay for it.' })}
      <p class="small mut">The text it was made with, for example as a custom GPT or a Gem. Read it first, because the agent follows it in every meeting. It has at most 8,000 characters.</p>`,
  }[how];
  return html`<div class="either" role="group" aria-label="How does it take part?">${WAYS_IN.map(([key, pic, tone, title, text]) => html`<button type="button" id="b-ask-outside:${id}:${key}" data-act="ask" data-id="outside:${id}:${key}" aria-pressed="${String(how === key)}">${tile(pic, tone, how === key)}<span class="about"><b>${title}</b><span>${text}</span></span></button>`)}</div>
    ${about ? html`<div class="write">${about()}</div>${room ? html`<p>${room}</p>` : ''}${row(button('save-guest', a ? 'Save it' : 'Add it to the team', { id, n: how, kind: 'primary', pic: 'check' }), button('never-mind', 'Never mind'))}` : row(button('never-mind', 'Never mind'))}`;
}

/** The agents from outside, and the form to add one, where the owner asked for it. */
function guestsPart(h, ui) {
  const [what, id, how = ''] = ui.asking.split(':');
  const asked = what === 'outside' ? id : '';
  const guests = guestsView(h);
  return html`${asked === 'new' ? html`<section class="card you" id="add-guest"><h2>Add an agent from outside</h2><p>It follows the same rules and gets the same votes as the others. The team weighs what it says, and never takes orders from it.</p>${guestForm(h, ui, 'new', how)}</section>` : ''}
    ${guests.length ? html`<section class="card"><h2>From outside</h2><ul class="guests">${guests.map(g => html`<li id="at-${g.id}"><div class="head">${raw(face(looks(h, [h.agent(g.id)])[0]))}<div><div class="named"><h3>${g.name}</h3>${pill(g.state, g.tone)}</div><p>${g.text}</p>${g.record ? html`<p class="small mut">${g.record}</p>` : ''}</div></div>
      ${asked === g.id ? guestForm(h, ui, g.id, how) : row(...(g.asked ? [button('see', 'See its question', { tab: 'today', id: g.id, kind: 'primary' })] : []), button('change-guest', 'Change', { id: g.id, says: `Change ${g.name}` }),
    g.off ? button('guest-back', 'Bring it back', { id: g.id, says: `Bring ${g.name} back` }) : button('guest-off', 'Take it off the team', { id: g.id, says: `Take ${g.name} off the team` }))}</li>`)}</ul></section>` : ''}`;
}

/** Whether the team would take the same thing apart again: only the newest one, while the step is still about that. */
function redone(h, m) {
  const { of } = h.workflow.step(m.step);
  return h.made.latest(m.step).id === m.id && (!of || sameSubject(of, m.apart.of));
}

/** One thing the team made, to read, copy, change or put aside. */
function madeFold(h, ui, id) {
  const m = madeView(h, id);
  const title = html`<span class="meet-title"><span>${pill(m.label, m.tone)}</span><b>${m.title}</b><span class="mut">${m.named ? (m.mine ? cap(m.by) : 'A step of your own') : `${m.apart ? `${tookApart(m.apart)}, taken apart` : cap(m.thing)}${m.mine ? `, ${m.by}` : ''}`}</span></span>`;
  const copy = button('copy-made', 'Copy it', { id, pic: 'copy' });
  const again = !m.plugged || m.stop ? [] : [...(m.apart && !redone(h, m) ? [] : [askChange(m)]), writeIt(m.step, 'Change it yourself', id)];
  const actions = {
    in_use: m.stop ? [copy] : [copy, ...again, button('ask', 'Stop using it', { id: `drop:${id}`, kind: 'link' })],
    waiting: [button('see', 'Decide on it', { tab: 'today', kind: 'primary' })],
    trying: [button('see', m.beach ? 'Fill in what people did' : 'Fill in what you measured', { tab: 'today', kind: 'primary' }), copy],
    dropped: again, replaced: [copy], failed: [copy],
  }[m.status] || [];
  return html`<div id="at-${id}">${fold(ui, id, title, ui.asking === `write:${m.step}:${id}` ? writeForm(h, m.step, id) : html`${m.stop ? pastStop(h, ui, m) : partsOf(h, ui, m, askWorth(h, ui, m))}${servesText(m)}${m.tried ? html`<p>${m.tried}</p>` : ''}
    ${m.note ? html`<p>You asked for a change: “${m.note}”</p>` : ''}${m.stale ? html`<p>Your plan has changed since. Ask for a change if this no longer fits it.</p>` : ''}${m.outgrown ? html`<p>${{ group: 'The team captures another small group now, so it makes this again.', need: 'These people turned out to need something else, so the team makes this again.', model: 'The business model has changed since, so the team makes this again.', belief: 'What this was made on turned out not to be so, so the team makes this again.' }[m.outgrown]}</p>` : ''}
    ${actions.length ? madeActions(ui, m, actions) : ''}${m.meeting ? html`<p>${button('see', 'How the team decided on it', { tab: 'team', id: m.meeting, n: id, kind: 'link' })}</p>` : ''}`, { cls: 'card' })}</div>`;
}

function fullLog(h, ui) {
  if (!ui.opened.log) return '';
  const who = id => (id === OWNER ? 'you' : (h.agent(id) || {}).name || id);
  return html`<div class="scroll"><table class="log"><thead><tr><th>When</th><th>Who</th><th>What</th><th>About</th></tr></thead><tbody>${h.store.events({ limit: 1000 }).map(e => html`<tr><td>${new Date(e.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>${who(e.actor)}</td><td>${e.type.replace('.', ' ').replace(/_/g, ' ')}</td><td>${who(e.subject)}</td></tr>`)}</tbody></table></div>`;
}

export function teamView(h, ui) {
  const agents = h.activeAgents(), faces = looks(h), waits = waitText(h);
  const tags = new Map(guestsView(h).map(g => [g.id, g.tag]));
  const t = h.autonomy.team(), p = h.policy();
  const next = p.levels.find(l => l.level === t.earned + 1);
  const rounds = h.meeting.all().map(r => r.id).reverse();
  const shown = ui.more.meetings ? rounds : rounds.slice(0, 8);
  const mood = ui.busy && ui.busy.kind === 'run' ? 'busy' : h.stopped() ? 'asleep' : '';
  const made = madeList(h, { all: ui.more.made });
  const tests = h.workflow.has('test'), room = h.tries.room();
  return html`<section class="card us"><div><h2>${agents.length ? plural(agents.length, 'agent') : 'The team'}</h2><p>${sizeText(h)}${waits ? ` ${waits}` : ''}</p>
      <p class="mut small">Nobody is in charge. They decide everything together, and nobody sees who said what.</p></div>
    <div>${agents.length ? html`<ul class="faces ${mood}">${agents.map((a, i) => html`<li>${raw(face(faces[i], i, agents.length))}<span>${called(h, a.id)}</span>${tags.has(a.id) ? html`<span class="tag">${tags.get(a.id)}</span>` : ''}</li>`)}</ul>` : ''}
      ${ui.asking.startsWith('outside:new') ? '' : row(button('ask', 'Add an agent from outside', { id: 'outside:new', pic: 'plus' }))}</div></section>
    <div class="two"><div class="main">${guestsPart(h, ui)}<section class="card"><h2>The steps they take</h2>
        <ol class="steps">${stepsNow(h).map(s => html`<li>${stepTile(s)}<span class="about"><b>${s.name}</b>${s.type === 'make' ? html`<span class="tag">${habit(s, tests, room)}</span>` : ''}</span>${pill(s.label, s.tone)}</li>`)}</ol>${row(changeSteps('team'))}</section>
      ${made.ids.length ? html`<h2>What they made</h2>${made.ids.map(id => madeFold(h, ui, id))}
        ${made.earlier ? button('more', ui.more.made ? 'Show less' : `Show ${plural(made.earlier, 'earlier one')}`, { id: 'made', kind: 'link' }) : ''}` : ''}
      <h2>Their meetings</h2>
      ${rounds.length ? shown.map((id, i) => meetingCard(h, ui, id, i === 0)) : html`<section class="card"><p>They haven’t met yet. The team decides everything in a meeting: ${room ? 'each agent proposes something in private and says what can be lost with it. With little to lose, real people decide. With much to lose, the team weighs it together, and you decide.' : 'each agent proposes something in private, they vote without names, estimate how likely it is to work, discuss it and decide.'}</p></section>`}
      ${rounds.length > 8 ? button('more', ui.more.meetings ? 'Show less' : `Show all ${rounds.length} meetings`, { id: 'meetings', kind: 'link' }) : ''}</div>
    <div class="side"><section class="card"><h2>What they may do alone</h2><p>${freedomText(h)}</p>${next ? meter('Forecasts checked', t.record.resolved || 0, next.minResolved, `${t.record.resolved || 0} of ${next.minResolved}`) : ''}</section>
      ${fold(ui, 'log', `The full log: ${h.store.eventCount().toLocaleString('en-US')} events`, html`<p class="small mut">Everything that happened, as the harness wrote it down. Nothing in it is ever changed.</p>${fullLog(h, ui)}`, { cls: 'card' })}</div></div>`;
}

/* ---------- the steps, to plug together ---------- */

const OFTEN = [['once', 'Once'], ['round', 'Again after every test'], ['week', 'Every week']];
const GROUPS = [['understand', 'Understand'], ['make', 'Make'], ['sell', 'Sell'], ['learn', 'Learn'], ['own', 'Your own']];

/** How a step is done: how often, and whether it waits for a yes. At a pit stop only going on can be left to
    the team. */
const habits = (f, s, room = null) => html`${s.beach ? '' : choice(f('repeat'), 'How often?', s.repeat || 'once', OFTEN)}${s.review ? tickbox(f('ask'), 'It always waits for me', s.ask, 'Without this, the team goes on by itself when that is its advice. A change to the plan or a stop always waits for you.')
  : tickbox(f('ask'), 'It waits for my yes', s.ask ?? true, room && (s.seen || s.sheet) ? 'With little to lose, what real people do decides instead. With much to lose it always waits for you.' : 'Nothing is done with it before you have read it.')}`;
/** What makes a step the owner's own. */
const ownFields = (f, s = {}) => html`${line(f('name'), 'Name', s.name, 'Recipe of the week')}
  ${area(f('task'), 'What should the team make?', s.task, { place: 'One recipe that a family can cook in 20 minutes, with what is in season.' })}
  ${area(f('parts'), 'What has to be in it? One on each line.', (s.parts || []).filter(p => p !== ONE_PART).join('\n'), { place: 'The recipe\nWhat it costs' })}
  ${tickbox(f('seen'), 'Customers will read it', s.seen, 'Then it may not rush or push them.')}`;

/** A step that is plugged in, as a block. now: where the team is with it, once it is at work. */
function block(h, ui, s, i, tests, now) {
  const n = h.workflow.get().order.length;
  const f = k => `s-${s.id}-${k}`;
  const open = ui.steps.edit === s.id;
  const form = () => html`<div class="write">${s.own ? ownFields(f, s) : ''}${s.apart ? stepSubject(f, s, ui) : ''}${s.type === 'make' ? habits(f, s, h.tries.room()) : ''}
      ${s.apart && !s.note ? '' : area(f('note'), 'What should the team know about it?', s.note, { rows: 2, place: 'Write it for teachers, and keep it short.' })}</div>
    ${s.type === 'make' && !s.own ? html`<p class="small mut">It has these parts: ${and(s.parts.map(lowFirst))}.</p>` : ''}
    ${row(button('save-step', 'Save', { id: s.id, kind: 'primary', pic: 'check' }), button('edit-step', 'Never mind', { id: '' }), s.own ? button('copy-step', 'Copy it to share', { id: s.id, pic: 'copy' }) : '')}`;
  return html`<li class="block ${ui.steps.fresh === s.id ? 'fresh' : ''}" id="block-${s.id}" tabindex="-1"><div class="head">${stepTile(s)}<div><h3>${s.name}</h3><p>${h.workflow.about(s)}</p></div>${now ? pill(now.label, now.tone) : ''}</div>
    ${s.type === 'make' && !open ? html`<p class="small mut">${habit(s, tests, h.tries.room())}</p>` : ''}${s.apart && !open ? subjectLine(s) : ''}${s.note && !open ? html`<p class="small">You told the team: “${s.note}”</p>` : ''}
    ${open ? form() : row(...(i < 0 ? [] : [button('step-up', '', { id: s.id, to: i, pic: 'up', kind: 'round', says: `Move “${s.name}” up`, off: !i }), button('step-down', '', { id: s.id, to: i + 2, pic: 'down', kind: 'round', says: `Move “${s.name}” down`, off: i === n - 1 })]),
      button('edit-step', 'Change', { id: s.id, says: `Change “${s.name}”` }), button('take-out', 'Take out', { id: s.id, says: `Take out “${s.name}”` }))}</li>`;
}

/** A step someone shared, in full: whoever plugs it in has seen all that it asks of the team. */
function sharedStep(h, x) {
  const s = x.step ? { ...h.workflow.known(x.step), ...x } : { ...x, type: 'make' };
  return html`<li><b>${s.name}</b>${s.what ? html`<span>${s.what}</span>` : ''}${x.step ? '' : html`<span>The team makes: ${s.task}</span><span>What has to be in it: ${and(s.parts)}.</span>`}
    ${s.type === 'make' ? html`<span class="mut">${habit(s)}${s.seen ? ' Customers will read it.' : ''}</span>` : ''}</li>`;
}

function pasteView(h, ui) {
  const x = ui.steps.shared;
  if (!x) {
    return html`${area('s-shared', 'Paste the step or the steps that someone shared', '', { rows: 5 })}
      ${row(button('look-shared', 'Look at it', { kind: 'primary' }), button('add-stop', 'Never mind'))}`;
  }
  const steps = x.kind === 'step' ? [x.step] : x.steps;
  return html`<h3>${x.kind === 'step' ? 'This is the step' : `These are the steps${x.name ? ` of “${x.name}”` : ''}`}</h3><ul class="items">${steps.map(s => sharedStep(h, s))}</ul>
    ${x.kind === 'step' ? '' : html`<p>They take the place of the steps you have now.</p>`}
    ${row(button('plug-shared', x.kind === 'step' ? 'Plug it in' : 'Use these steps', { kind: 'primary', pic: 'check' }), button('add-stop', 'Never mind'))}`;
}

/** What can be plugged in, in the place the owner chose. */
function chooser(h, ui) {
  const { add, mode } = ui.steps;
  if (mode === 'paste') return pasteView(h, ui);
  if (mode === 'own') {
    const f = k => `s-new-${k}`;
    return html`<h3>Make your own step</h3><p>The team makes it the way it makes everything: each agent writes one, and together they choose the best.</p>
      <div class="write">${ownFields(f)}${habits(f, {})}</div>${row(button('plug-own', 'Plug it in', { kind: 'primary', pic: 'check' }), button('add', 'Never mind', { n: add }))}`;
  }
  const { order } = h.workflow.get();
  const free = h.workflow.library().filter(s => !s.plugged);
  const where = !add ? 'It goes where it fits best. You can move it after that.' : add === 1 ? 'It goes first.' : `It goes after “${order[add - 2].name}”.`;
  return html`<h3>Plug in a step</h3><p class="mut">${where}</p>
    ${GROUPS.map(([id, label]) => [label, free.filter(s => s.group === id)]).filter(([, xs]) => xs.length).map(([label, xs]) => html`<h4>${label}</h4><ul class="shelf">${xs.map(s => html`<li><button type="button" id="b-plug-${s.id}" data-act="plug" data-id="${s.id}">${stepTile(s)}<span class="about"><b>${s.name}</b><span>${s.what || s.task}</span></span>${raw(icon('plus'))}</button>
      ${!s.own ? '' : ui.asking === `forget:${s.id}` ? html`<p><b>Throw “${s.name}” away?</b> What the team made in it stays.</p>${row(button('forget-step', 'Throw it away', { id: s.id, kind: 'primary' }), button('never-mind', 'Keep it'))}` : button('ask', 'Throw it away', { id: `forget:${s.id}`, kind: 'link' })}</li>`)}</ul>`)}
    ${row(button('add-own', 'Make your own step', { pic: 'own' }), button('add-paste', 'Paste one', { pic: 'copy' }), button('add-stop', 'Never mind', { kind: 'link' }))}`;
}

/** The steps as blocks the owner plugs together. ui.steps says what is open: add (where a new step goes: its
    place, or 0 for where it fits best), mode (own or paste), shared (what was pasted, to look at first), edit
    (the step whose choices are open) and fresh (the step that was just put somewhere). */
export function editorView(h, ui) {
  const { order, beside } = h.workflow.get();
  const { add, mode } = ui.steps;
  const test = order.findIndex(s => s.type === 'test');
  const states = appState(h).agreedAt ? new Map(stepsNow(h).filter(s => s.tone).map(s => [s.id, s])) : new Map();
  const join = (n, says) => (add === n ? html`<li class="choose" id="choose" tabindex="-1">${chooser(h, ui)}</li>`
    : html`<li class="join">${n && test >= 0 && n === test + 2 ? html`<span class="small">Once a test has ended</span>` : ''}${button('add', n ? '' : 'Plug in a step', { n, pic: 'plus', kind: n ? 'plug' : '', says })}</li>`);
  return html`<div class="ed-top"><div class="wrap"><h2 id="editor-title" tabindex="-1">The steps</h2>${button('undo-steps', 'Undo', { pic: 'undo', off: !h.workflow.canUndo() })}${button('steps-done', 'Done', { kind: 'primary' })}</div></div>
    <div class="wrap two"><div class="main"><p>The team takes them from top to bottom. Plug in what your business needs, and take out what it doesn’t.${ui.phone ? html` ${button('ready-made', 'Or start from a ready-made workflow', { kind: 'link' })}` : ''}</p>
      <ol class="chain"><li class="block"><div class="head">${tile('plan', 'you')}<div><h3>The plan</h3><p>It always comes first: everything the team does has to serve it.</p></div></div></li>
        ${order.map((s, i) => html`${join(i + 1, i ? `Plug in a step between “${order[i - 1].name}” and “${s.name}”` : `Plug in a step before “${s.name}”`)}${block(h, ui, s, i, test >= 0, states.get(s.id))}`)}
        ${join(0)}</ol>
      ${test >= 0 ? html`<p class="again">${raw(icon('again'))}<span>After every test the team starts at the top again, with what it learned.</span></p>` : ''}
      ${beside.length ? html`<h2>Beside the steps</h2><ol>${beside.map(s => block(h, ui, s, -1, test >= 0))}</ol>` : ''}</div>
    <div class="side" id="ready" tabindex="-1"><h2>Ready-made</h2>${h.workflow.sets().map(x => html`<section class="card set"><h3>${x.name}</h3><p>${x.what}</p>${chips(x.steps)}
        ${x.current ? html`<p>${pill('These are your steps now', 'good')}</p>` : row(button('use-set', 'Use these', { id: x.id }))}</section>`)}
      <section class="card" id="share" tabindex="-1">${mode === 'paste' && add == null ? pasteView(h, ui) : html`<h3>Share your steps</h3><p>Someone else can paste them into their own business. What you told the team stays with you.</p>
        ${row(button('copy-steps', 'Copy my steps', { pic: 'copy' }), button('add-paste', 'Paste someone else’s', { n: 'all' }))}`}</section></div></div>`;
}

/* ---------- the plan ---------- */

export function planTab(h, ui) {
  const p = planView(h);
  const off = !!ui.busy;
  const thin = thinView(h).filter(x => x.kind !== 'guess').map(x => x.text);
  return html`<div class="two"><div class="main">${ui.phone ? docsCard(h) : ''}<section class="legend"><h2>${p.title}</h2>${planBody(h, ui)}
      ${row(button('reopen', 'Change the plan', { pic: 'edit', off: off || !ui.claude }), button('copy-plan', 'Copy the plan', { pic: 'copy' }))}
      <p class="small mut">Version ${p.version}. You agreed on it ${when(p.agreedAt, h.now())}.</p></section></div>
    <div class="side">${ui.phone ? '' : docsCard(h)}${missCard(h, ui, { always: true })}${besideBeach(h)}${besidePlan(h)}${besideApart(h, ui.apart.done)}${thin.length ? html`<section class="card"><h2>Good to know</h2>${list(thin)}<p>Fill it in with Claude, under “Change the plan”.</p></section>` : ''}
      <section class="card"><h2>What the plan does</h2><p>It is the programme of requirements (<span lang="nl">programma van eisen</span>). It starts from the problem and what customers want. Everything the team does has to serve something in it, and it never breaks what must be true or a fixed limit.</p><p>It grows with what you find out, and only you can change it.</p></section>
      <section class="card">${h.stopped() ? html`<h2>${h.documents.closed() ? 'The project is closed' : 'Everything is paused'}</h2>${goOnRow(h, button('docs-end', 'Close the project', { kind: 'link' }))}`
    : html`<h2>Pause everything</h2><p>Every test stops counting, and the team does nothing until you let it go on.</p>${row(button('pause', 'Pause everything', { pic: 'pause' }), button('docs-end', 'Close the project', { kind: 'link' }))}`}</section>
      <section class="card">${ui.asking === 'delete' ? html`<h2>Delete this business?</h2><p>The plan, the tests and all its numbers go. This can’t be undone.</p>${row(button('delete', 'Delete it', { kind: 'primary' }), button('never-mind', 'Keep it'))}`
    : html`<h2>Delete this business</h2>${row(button('ask', 'Delete it', { id: 'delete', pic: 'bin', off }))}`}</section></div></div>`;
}

export const TABS = [['today', 'Today', todayView], ['tests', 'Tests', testsView], ['numbers', 'Numbers', numbersView], ['team', 'Team', teamView], ['plan', 'Plan', planTab]];

/** The toolbar with the tabs. n: how many things wait on the first. */
export const tabBar = (tab, n) => TABS.map(([id, label]) => html`<button type="button" role="tab" id="tab-${id}" data-act="tab" data-tab="${id}" aria-controls="panel" aria-selected="${String(tab === id)}" tabindex="${tab === id ? 0 : -1}">${raw(icon(id))}<span>${label}</span>${id === 'today' && n ? html` <span class="count">${n}<span class="sr"> waiting for you</span></span>` : ''}</button>`).join('');

/* How a business goes, for someone who starts one: the same stations as in its flow. */
const HOW = [
  ['plan', 'you', 'You', 'Make a plan with Claude', 'The problem you solve and what most people get wrong about it, what customers want, what must never go wrong, and what you can afford to lose.'],
  ['meet', 'team', 'The team', 'Decides what to try', 'Each agent proposes something and says what can be lost with it. With little to lose they try several side by side. With much to lose they weigh it first, and you decide.'],
  ['yes', 'you', 'You', 'Put it in front of people', 'Nothing goes out without you. You get the texts to copy, and instructions for building the rest: for yourself, for someone you know or for Claude in a new chat.'],
  ['people', 'live', 'Real people', 'Try the versions', 'You fill in how many saw each one, how many said yes or paid, and how much.'],
  ['win', 'good', 'The numbers', 'Decide which one wins', 'The best one has to do it again with other people, because the first time can be luck. What really works stays, and profit counts most.'],
];
/** What can be plugged in, for someone who starts a business. */
export const blocksView = () => html`<h3>You choose the steps</h3><p>They work like building blocks. Plug in what your business needs, take out what it doesn’t, put them in another order, or make your own.</p>
  <ul class="chips loose">${LIBRARY.map(s => html`<li>${raw(icon(stepPic(s.id)))}${s.name}</li>`)}<li>${raw(icon('own'))}Your own step</li></ul>
  <h3>The project documents come by themselves</h3><p>At every milestone you get the document that belongs to it, to read, to share or to save as a Word file.</p>
  <ul class="chips loose">${Object.values(KINDS).map(k => html`<li>${raw(icon('doc'))}${k.en[0]}</li>`)}</ul>`;
export const howView = () => html`${HOW.map(([id, by, tag, title, text], i) => html`<li>${i ? html`<i class="turn"></i>${wire(i, 'done')}` : ''}<div class="node">${tile(id, by)}<span class="about">${pill(tag, by)}<b>${title}</b><span>${text}</span></span>${id === 'meet' ? raw(crew(NAMES.slice(0, 3))) : ''}</div></li>`)}`;

