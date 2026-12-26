/* What the version for feedback lays over the app. All of it is in the colour of the text, black on a light screen and
   white on a dark one, so that nobody takes it for a part of the app itself. */
import { html, raw, button, tile, row, pill } from '../html.js';
import { icon } from '../art.js';
import { plural } from '../../src/util.js';
import { whenText } from '../words.js';
import { STAGES, PARTS, stageBy } from './stages.js';

/* Icons that only this version needs, from Lucide like the others (../icons.js). */
export const EXTRA = {
  note: '<path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z"/><path d="M7 11h10"/><path d="M7 15h6"/><path d="M7 7h8"/>',
  unclear: '<circle cx="12" cy="12" r="10"/><path d="M9 9.5a3 2.5 0 0 1 6 0c0 2-2 2-3 3.5"/><path d="M12 17h.01"/>',
  point: '<path d="M14 4.1 12 6"/><path d="m5.1 8-2.9-.8"/><path d="m6 12-1.9 2"/><path d="M7.2 2.2 8 5.1"/><path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  send: '<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/><path d="M20.7 3.3 9.34 14.66"/>',
};

/* The four things somebody can think of a screen: the icon, its colour, the button, what a note with it is called,
   and what to write about. */
export const KINDS = {
  good: ['check', 'good', 'Good', 'Good', 'What works well? You can leave this empty.'],
  unclear: ['unclear', '', 'Unclear', 'Unclear', 'What don’t you understand?'],
  change: ['edit', '', 'Change', 'Change this', 'What should be different?'],
  broken: ['risk', 'bad', 'Broken', 'Doesn’t work', 'What happens, and what did you expect?'],
};

/* A note without one of those. */
const NOTE = ['note', '', '', 'Note'];

/* What Claude did with a note: what that is called, and what the viewer can say to it. */
const DID = { changed: ['Changed', 'good'], kept: ['Left as it was', ''], question: ['A question for you', 'you'] };
const SAY = { changed: ['That’s right now', 'Not right yet'], kept: ['That’s fine', 'I still want it'], question: ['It’s fine like this', 'Answer'] };

/* Something about all of it, and not about one screen. */
export const WHOLE = { id: 'app', part: '', pic: 'note', name: 'The whole app', ask: 'What do you miss? What is too much? What would make you use it every day?', code: '' };
export const about = id => (id === WHOLE.id ? WHOLE : stageBy(id));

const number = id => STAGES.findIndex(s => s.id === id) + 1;

/* ---------- on every screen ---------- */

/** The bar in the example, or the one button in a business of your own. fb: the state of this layer (layer.js). */
export function barView(fb) {
  const here = fb.notes.all.filter(n => n.stage === fb.stage).length, answers = fb.notes.all.filter(n => fb.notes.stands(n) === 'answer').length;
  const all = fb.notes.all.length, count = here ? html`<span class="fb-n">${here}<span class="sr">${here === 1 ? ' note' : ' notes'} here</span></span>` : '';
  const give = html`<button type="button" id="b-fb-give" class="fb-give" data-act="fb-give">${raw(icon('note'))}<span>Feedback</span>${count}</button>`;
  if (!fb.walk) return html`${answers ? button('fb-all', plural(answers, 'answer'), { kind: 'fb-new', says: `${plural(answers, 'answer')} from Claude` }) : all ? button('fb-all', plural(all, 'note'), { says: 'See your notes' }) : ''}${give}`;
  const n = number(fb.last), shown = stageBy(fb.stage), off = shown.id !== fb.last;
  return html`${button('fb-back', '', { pic: 'back', kind: 'round', off: n < 2 || fb.busy, says: n < 2 ? 'This is the first stage' : `Back to ${STAGES[n - 2].name}` })}
    <button type="button" id="b-fb-all" class="fb-where" data-act="fb-all"><b>${shown.name}</b><span>${fb.busy ? 'One moment…' : html`${off ? 'In the example' : `${n} of ${STAGES.length}`}${all ? html`<span class="fb-more">, ${answers ? plural(answers, 'answer') : plural(all, 'note')}</span>` : ''}`}</span><span class="sr">See all stages and your notes</span></button>
    ${give}${button('fb-on', '', { pic: 'back', kind: 'round flip', off: fb.busy, says: n === STAGES.length ? 'That was the last stage. See your notes' : `On to ${STAGES[n].name}` })}`;
}

/** Above the page while the example is there. */
export const stripView = () => html`<p><b>An example.</b> Nothing is saved<span class="fb-wide">, and what the agents say is made up</span>.</p>${button('fb-stop', 'Stop', { says: 'Stop the example' })}`;

/** On the start page of this version, above the app itself. */
export function homeView(fb) {
  const all = fb.notes.all, seen = new Set(all.map(n => n.stage)), done = STAGES.filter(s => seen.has(s.id)).length;
  return html`<div class="fb-card fb-ink"><div><h2>Say what has to change</h2><p>This version of the app is for your feedback. An example business walks you past every stage. Tap Feedback wherever something is good, unclear, wrong or not how you want it. Claude reads your notes and changes the app.</p>
    ${row(button('fb-walk', fb.busy ? 'One moment…' : fb.last === 'start' ? 'See every stage' : `Go on at “${stageBy(fb.last).name}”`, { kind: 'primary', pic: 'on', off: fb.busy }), all.length ? button('fb-all', plural(all.length, 'note'), { n: 'home', pic: 'note' }) : button('fb-all', 'All stages', { n: 'home' }))}</div>
    <div class="fb-far"><p>${done ? `You gave feedback on ${done} of the ${STAGES.length} stages` : `${STAGES.length} stages to look at`}</p><ol aria-hidden="true">${Object.keys(PARTS).filter(p => p !== 'other').map(p => html`<li>${STAGES.filter(s => s.part === p).map(s => html`<i class="${toneOf(all, s.id)}"></i>`)}</li>`)}</ol></div></div>`;
}

/* What somebody thinks of a stage, all their notes together: what is wrong counts most. */
function toneOf(all, id) {
  const kinds = all.filter(n => n.stage === id).map(n => n.kind);
  return !kinds.length ? '' : kinds.includes('broken') ? 'bad' : kinds.some(k => k !== 'good') ? 'said' : 'good';
}

/* ---------- a note ---------- */

/** Pointing at a part: what to do, at the bottom of the screen. */
export const pointView = () => html`<p><b>Tap the part you mean.</b> You can scroll to it.</p>${button('fb-point-stop', 'Never mind')}`;

/** Writing a note, or answering what Claude said about one. */
export function noteView(fb) {
  const s = about(fb.about), d = fb.draft, was = fb.edit ? fb.notes.get(fb.edit) : null, answering = fb.mode === 'answer' && was;
  const earlier = was || s === WHOLE ? [] : fb.notes.all.filter(n => n.stage === s.id);
  return html`<div class="fb-top"><h2 id="fb-title" tabindex="-1">${s.name}</h2>${button('fb-close', '', { pic: 'close', kind: 'round', says: 'Close. What you wrote stays' })}</div>
    <div class="fb-body">${answering ? html`<ul class="fb-list">${itemView(fb, was, { bare: true })}</ul>`
    : html`<p>${s.ask}</p><div class="fb-kinds" role="group" aria-label="What do you think of it?">${Object.entries(KINDS).map(([k, [pic, tone, label]]) => html`<button type="button" id="b-fb-kind-${k}" data-act="fb-kind" data-id="${k}" aria-pressed="${String(d.kind === k)}" class="${tone}">${raw(icon(pic))}<span>${label}</span></button>`)}</div>`}
    <label for="fb-text">${answering ? 'What do you want to say about it?' : d.kind ? KINDS[d.kind][4] : 'What do you think of it?'}</label><textarea id="fb-text" rows="3"></textarea>
    ${answering || s === WHOLE ? '' : d.part ? html`<div class="fb-part">${raw(icon('point'))}<span><span class="sr">About: </span>${d.part.says}</span>${button('fb-part-off', '', { pic: 'close', kind: 'round', says: 'Not about this part' })}</div>` : was ? '' : button('fb-point', 'Point at a part of the screen', { pic: 'point', kind: 'link' })}
    ${fb.problem ? html`<p role="alert" class="bad">${fb.problem}</p>` : ''}
    ${row(button('fb-save', was ? 'Save it' : 'Save this note', { kind: 'primary', pic: 'check' }), fb.walk && !was && s !== WHOLE ? button('fb-next', number(s.id) === STAGES.length ? 'Save and finish' : 'Save and go on') : '')}
    ${was || s === WHOLE ? '' : html`<p class="small mut">What is on the screen now goes along, so that Claude sees what you saw.</p>`}
    ${earlier.length ? html`<h3>What you said here before</h3><ul class="fb-list">${earlier.map(n => itemView(fb, n))}</ul>` : ''}</div>`;
}

/** One note, with what was said about it since. bare: without the buttons; named: with the stage it is about. */
export function itemView(fb, n, { bare = false, named = false } = {}) {
  const [pic, tone, , name] = KINDS[n.kind] || NOTE, how = fb.notes.stands(n), talk = fb.notes.talk(n), now = new Date().toISOString();
  const says = { new: 'Claude doesn’t have this yet', sent: `Sent ${whenText(n.sent || n.at, now).replace(/^(Today|Yesterday)/, w => w.toLowerCase())}`, read: 'Claude has read this', answer: '', right: 'Settled' }[how];
  const acts = {
    answer: () => {
      const { state } = talk[talk.length - 1], [fine, more] = SAY[state] || ['That’s fine', 'Say something back'], asks = state === 'question';
      const both = [button('fb-right', fine, { id: n.id, kind: asks ? '' : 'primary', pic: 'check' }), button('fb-answer', more, { id: n.id, kind: asks ? 'primary' : '' })];
      return asks ? both.reverse() : both;
    },
    right: () => [button('fb-answer', 'It isn’t right after all', { id: n.id, kind: 'link' })],
  }[how] || (() => [button('fb-change', 'Change it', { id: n.id, kind: 'link', says: `Change your note: ${n.text || name}` })]);
  const s = about(n.stage), title = s ? s.name : n.stageName;
  return html`<li id="at-${n.id}" class="${how}">${!named ? '' : s && s.part && s.part !== 'other' ? html`<div class="fb-at">${button('fb-see', title, { id: s.id, n: n.id, kind: 'link', says: `Look at ${title}` })}</div>` : html`<div class="fb-at"><b>${title}</b></div>`}<div class="fb-line">${raw(icon(pic))}${pill(name, tone)}<span class="small mut">${says}</span></div>
    ${n.text ? html`<p>${n.text}</p>` : ''}${n.part ? html`<p class="small mut">About “${n.part.says}”</p>` : ''}
    ${talk.map(t => html`<div class="fb-said ${t.who}"><p class="small"><b>${t.who === 'you' ? 'You' : 'Claude'}</b> ${t.who === 'claude' && DID[t.state] ? pill(...DID[t.state]) : ''}</p><p>${t.text}</p></div>`)}
    ${bare ? '' : fb.asking === n.id ? html`<p><b>Throw this note away?</b></p>${row(button('fb-drop', 'Throw it away', { id: n.id, kind: 'primary', pic: 'bin' }), button('fb-ask', 'Keep it', { id: '' }))}`
      : row(...acts(), button('fb-ask', 'Throw away', { id: n.id, kind: 'link', says: `Throw away your note: ${n.text || name}` }))}</li>`;
}

/* ---------- all of them ---------- */

/** How new notes get to Claude: by themselves, or with the viewer's help. one: when there is one. */
function way({ can, notes }, one) {
  const it = one ? 'it' : 'them', here = notes.where === 'here';
  if (can === 'available') return `Claude gets ${it} in the chat where this app is made, changes the app, and answers ${here ? 'under Comments' : 'you here'}.`;
  /* Claude can't read the notes of somebody the app was only shown to: those are private. */
  if (can === 'writers_only') return `Copy ${it}, and give ${it} to whoever shared this app with you.`;
  if (here) return `Copy ${it}, and paste ${it} in your chat with Claude.`;
  if (notes.failed) return '';
  return notes.busy ? `One moment, ${one ? 'it is' : 'they are'} being saved.` : `${one ? 'It is' : 'They are'} saved. Go to the chat where Claude makes this app, and say: read my feedback. The answer${one ? ' comes' : 's come'} here.`;
}

/** What there is to send, and how it gets to Claude. */
function sendCard(fb) {
  const all = fb.notes.all, fresh = all.filter(n => fb.notes.stands(n) === 'new'), answers = all.filter(n => fb.notes.stands(n) === 'answer');
  if (!all.length) return html`<section class="card"><h2>No notes yet</h2><p>Open a stage below, and tap Feedback there. Say what is good too: then it stays as it is.</p>${row(button('fb-whole', 'Say something about the whole app', { pic: 'note' }))}</section>`;
  const direct = fb.can === 'available', told = fb.told && (fb.told.bad || !answers.length) ? fb.told : null, here = fb.notes.where === 'here', one = fresh.length === 1;
  const says = fresh.length ? way(fb, one) : answers.length ? 'Look at what changed, and say with each note whether it is right now.' : here ? '' : 'The answers come here, with each note.';
  return html`<section class="card ${fresh.length || answers.length ? 'you' : ''}" id="fb-send"><h2>${answers.length ? `Claude answered ${plural(answers.length, 'note')}` : fresh.length ? `${plural(fresh.length, 'note')} for Claude` : 'Claude has all your notes'}</h2>
    ${here ? html`<p>Your notes can’t be saved in this view, so they stay on this device.</p>` : ''}
    ${told ? html`<p role="status" class="${told.bad ? 'bad' : 'good'}">${told.text}</p>` : says ? html`<p>${says}</p>` : ''}
    ${fb.notes.failed ? html`<p>Saving didn’t work just now. Your notes are still on this device.</p>${row(button('fb-push', 'Save them again', { pic: 'again' }))}` : ''}
    ${row(direct && fresh.length ? button('fb-send', fb.sending ? 'Sending…' : `Send ${one ? 'it' : 'them'} to Claude`, { kind: 'primary', pic: 'send', off: fb.sending }) : '', button('fb-copy', one || all.length === 1 ? 'Copy it' : fresh.length ? 'Copy them' : 'Copy all notes', { pic: 'copy', kind: direct || !fresh.length ? '' : 'primary' }), button('fb-whole', 'Say something about the whole app', { kind: 'link' }))}</section>`;
}

function stageRow(fb, s) {
  const notes = fb.notes.all.filter(n => n.stage === s.id);
  return html`<li class="fb-stage"><button type="button" class="fb-row" id="b-fb-see-${s.id}" data-act="fb-see" data-id="${s.id}" ${raw(fb.busy ? 'disabled' : '')}>${tile(s.pic, notes.length ? toneOf(notes, s.id).replace('said', '') : 'none')}<span class="about"><b>${s.name}</b><span class="tag">${notes.length ? plural(notes.length, 'note') : 'No note yet'}</span></span><span class="fb-look">Look</span></button></li>`;
}

/* What waits for the viewer comes first, and what is settled last. */
const ORDER = ['answer', 'new', 'sent', 'read', 'right'];

/** What the viewer said, what Claude answered, and every stage to look at. */
export function notesView(fb) {
  const all = fb.notes.all.map(n => [ORDER.indexOf(fb.notes.stands(n)), n]).sort((a, b) => a[0] - b[0]).map(([, n]) => n);
  const parts = Object.entries(PARTS).filter(([p]) => p !== 'other').map(([p, name]) => [name, STAGES.filter(s => s.part === p)]);
  return html`<div class="ed-top"><div class="wrap"><h2 id="fb-notes-title" tabindex="-1">Your feedback</h2>${button('fb-done', 'Done', { kind: 'primary' })}</div></div>
    <div class="wrap two"><div class="side"><div class="fb-side">${sendCard(fb)}${fb.walk ? row(button('fb-stop', 'Stop the example', { n: 'all', kind: 'link' })) : ''}</div></div>
    <div class="main">${all.length ? html`<section class="card fb-mine" aria-label="Your notes"><ul class="fb-list">${all.map(n => itemView(fb, n, { named: true }))}</ul></section>` : ''}<ol class="phases">${parts.map(([name, stages], i) => html`${i ? html`<li class="join" aria-hidden="true"></li>` : ''}<li class="block"><h3>${name}</h3><ul class="fb-stages">${stages.map(s => stageRow(fb, s))}</ul></li>`)}</ol></div></div>`;
}
