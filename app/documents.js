/* The project documents in the app: the ways to them, all of them in the six phases of the project, and one to
   read, to copy or to save as a file. src/documents.js makes them and src/document-files.js lays them out, so
   what is read here is what is in the file. */
import { KINDS } from '../src/document-words.js';
import { toBody } from '../src/document-files.js';
import { plural } from '../src/util.js';
import { appState } from './agents.js';
import { icon } from './art.js';
import { html, raw, button, tile, row, pill, fold, area } from './html.js';

/** What of the documents is open. id: the one that is read, or '' for all of them. from: the button they were
    opened with. top: how far the owner was in the list. */
export const newDocs = () => ({ open: false, id: '', from: '', top: 0 });

const LANGUAGES = [['en', 'English'], ['nl', 'Nederlands']];
/** What a kind is called inside a sentence. */
const called = kind => KINDS[kind].en[0].toLowerCase();
const dated = day => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
/** When a document comes, said to the owner. */
const comes = when => when.replace('the owner agrees', 'you agree').replace('the owner ends', 'you close');

/** A document in a list: what it is, what it says in a line, and from when. Yellow is what is still to read. */
const item = (d, at) => html`<li><button type="button" id="b-doc-${at}-${d.id}" data-act="doc" data-id="${d.id}">${tile('doc', d.fresh ? 'you' : '')}<span class="about"><b lang="${d.lang}">${d.name}</b><span lang="${d.lang}">${d.title}${d.about && d.about !== d.project ? `. ${d.about}` : ''}</span><span class="small">${d.fresh ? html`${pill('New', 'you')} ` : ''}${d.open ? 'Draft, ' : d.version > 1 ? `Version ${d.version}, ` : ''}${dated(d.day)}</span></span>${raw(icon('on'))}</button></li>`;
const shelf = (docs, at) => html`<ul class="shelf">${docs.map(d => item(d, at))}</ul>`;

/* ---------- the ways to them ---------- */

/** The button to the newest document of a kind, about one test or pit stop if subject is given. n: where it is,
    when there can be two of them on a screen. */
export function readIt(h, kind, subject, { primary = false, n = '' } = {}) {
  const d = h.documents.latest(kind, subject);
  return d ? button('doc', `Read the ${called(kind)}`, { id: d.id, n, pic: 'doc', kind: primary ? 'primary' : 'link' }) : '';
}

/** The document that belongs to something that waits for the owner: its kind, and what it is about. */
const BESIDE = { approval: x => ['launch', x.experiment], pitstop: x => ['evaluation', x.id], after: x => ['test', x.id], running: x => ['progress', x.id], tested: () => ['test'] };
const beside = (h, x) => { const [kind, subject] = BESIDE[x.kind]?.(x) || []; return kind && (subject || x.kind === 'tested') ? h.documents.latest(kind, subject) : null; };
/** The button to it, for the card about it. */
export const besideIt = (h, x) => { const d = beside(h, x); return d ? readIt(h, d.kind, d.subject, { n: x.kind }) : ''; };

/** The documents the owner hasn't read yet, apart from those the cards on the same screen lead to. */
export function newsCard(h, cards) {
  const there = new Set([...cards.map(x => beside(h, x)), h.documents.closed() && h.documents.latest('final')].map(d => d?.id));
  const fresh = h.documents.news().filter(d => !there.has(d.id)).reverse();
  return !fresh.length ? '' : html`<section class="card"><h2>${fresh.length > 1 ? `${fresh.length} new documents` : 'A new document'}</h2>${shelf(fresh.slice(0, 3), 'new')}${fresh.length > 3 ? button('docs', 'See all documents', { n: 'new', kind: 'link' }) : ''}</section>`;
}

/** The documents on the tab of the plan: the newest, and the way to the rest. */
export function docsCard(h) {
  const docs = h.documents.list().reverse();
  return html`<section class="card" id="docs-card"><h2>Project documents</h2>${docs.length ? shelf(docs.slice(0, 2), 'plan') : html`<p>They come by themselves, each when the project is that far.</p>`}
    ${row(button('docs', docs.length > 2 ? `See all ${docs.length} documents` : 'See the documents', { n: 'plan', pic: 'doc' }))}</section>`;
}

/** The newest document of each kind about one test. docs: the list of all of them. */
export const testDocs = (docs, id) => {
  const about = docs.filter(d => d.subject === id), last = ['test', 'progress', 'launch', 'design'].map(k => about.filter(d => d.kind === k).pop()).filter(Boolean);
  return last.length ? html`<div class="row docs-of">${last.map(d => button('doc', KINDS[d.kind].en[0], { id: d.id, pic: 'doc', kind: 'link' }))}</div>` : '';
};

/* ---------- all of them ---------- */

/** One kind in its phase: its newest documents, or when the first one comes. */
function kindView(ui, k) {
  const docs = [...k.docs].reverse(), id = `docs-${k.kind}`, all = ui.more[id];
  if (!docs.length) return html`<li class="due">${tile('doc')}<span class="about"><b>${k.name}</b><span>${k.off ? 'You chose not to get this one.' : `Comes ${comes(k.when)}.`}</span></span></li>`;
  return html`${(all ? docs : docs.slice(0, 3)).map(d => item(d, 'all'))}${docs.length > 3 ? html`<li>${button('more', all ? 'Show less' : `Show ${docs.length - 3} more`, { id, kind: 'link', says: `${all ? 'Show less' : `Show ${docs.length - 3} more`}: ${k.name}` })}</li>` : ''}`;
}

/** What closing the project does, for the owner who is about to. */
export const CLOSING = 'Every test stops counting, the team does nothing any more, and you get the final report. You can let everything go on later.';

/** Everything stands still: the way on again. After closing the final report comes first. paused: what else there
    is to do when it was only paused. */
export function goOnRow(h, paused = '') {
  const over = !!h.documents.closed(), report = over ? readIt(h, 'final', '', { primary: true }) : '';
  return row(report, button('go-on', 'Let everything go on', { kind: report ? '' : 'primary', pic: 'play' }), over ? '' : paused);
}

/** The end of the project: the owner closes it, and can let it go on again. */
function ending(h, ui) {
  if (!appState(h).agreedAt) return '';
  if (h.documents.closed()) return html`<p>You closed the project.</p>${row(button('go-on', 'Let everything go on', { n: 'docs', pic: 'play' }))}`;
  if (ui.asking !== 'close') return row(button('ask', 'Close the project', { id: 'close', pic: 'stop' }));
  return html`<p id="close-ask" tabindex="-1"><b>Close the project?</b> ${CLOSING}</p>
    ${area('close-note', 'What do you want to say about it? You can leave this empty.', '', { rows: 2 })}${row(button('close-project', 'Close it', { kind: 'primary', pic: 'stop' }), button('never-mind', 'Never mind'))}`;
}

function listView(h, ui) {
  const phases = h.documents.phases('en'), docs = h.documents.all().length, { lang } = h.documents.settings();
  const last = Math.max(0, ...phases.filter(p => p.kinds.some(k => k.docs.length)).map(p => p.n));
  const choices = phases.flatMap(p => p.kinds).filter(k => k.kind !== 'final');
  return html`<div class="ed-top"><div class="wrap"><h2 id="docs-title" tabindex="-1">Project documents</h2>${button('docs-close', 'Done', { kind: 'primary' })}</div></div>
    <div class="wrap two"><div class="main"><p>A project goes through six phases. Each has its own documents, and they come by themselves when the project is that far.</p>
      <ol class="phases">${phases.map(p => html`${p.n > 1 ? html`<li class="join ${p.n > last ? 'later' : ''}" aria-hidden="true"></li>` : ''}
        <li class="block"><div class="head"><span class="letter ${p.n > last ? '' : 'new'}">${p.n}</span><h3>${p.name}</h3></div>
          ${p.kinds.length ? html`<ul class="shelf">${p.kinds.map(k => kindView(ui, k))}</ul>` : html`<p class="mut">Your steps need no document here.</p>`}${p.n === 6 ? ending(h, ui) : ''}</li>`)}</ol></div>
    <div class="side">${ui.saves && docs > 1 ? html`<section class="card"><h2>Take them along</h2><p>You get all ${docs} as Word files, together in one zip file.</p>${row(button('docs-save', 'Save them all', { pic: 'save' }))}</section>` : ''}
      ${fold(ui, 'docs-choice', html`<h2>Choose what you get</h2>`, html`<label for="docs-lang">Language</label><select id="docs-lang">${LANGUAGES.map(([id, name]) => html`<option value="${id}" ${raw(id === lang ? 'selected' : '')}>${name}</option>`)}</select>
        <div class="kinds">${choices.map(k => html`<label class="check"><input type="checkbox" id="get-${k.kind}" data-kind="${k.kind}" ${raw(k.off ? '' : 'checked')}><span>${k.name}<span class="small mut">Comes ${comes(k.when)}</span></span></label>`)}</div>`, { open: !ui.phone, cls: 'legend' })}
      <section class="card"><h2>How they are made</h2><p>Everything in them comes from what happened here. No agent writes them, so nothing is made up and they cost no questions to Claude.</p>
        <p>Which document belongs to which phase follows Roel Grit’s <cite lang="nl">Projectmanagement</cite>. How they are written follows <cite lang="nl">Rapportagetechniek</cite> by Rien Elling and others: for readers with little time.</p></section></div></div>`;
}

/* ---------- one of them ---------- */

function readView(h, ui) {
  const d = h.documents.read(ui.docs.id);
  const same = h.documents.list({ kind: d.kind, subject: d.subject }), newest = same[same.length - 1];
  const before = same.slice(0, same.findIndex(x => x.id === d.id)).reverse(), weekly = d.kind === 'progress';
  return html`<div class="ed-top"><div class="wrap">${button('docs', '', { pic: 'back', kind: 'round', n: 'back', says: 'All documents' })}<h2 id="docs-title" tabindex="-1" lang="${d.lang}">${d.name}</h2>${button('docs-close', 'Done', { kind: ui.saves ? '' : 'primary' })}</div></div>
    <div class="wrap reader">${newest.id === d.id ? '' : html`<p class="newer">${weekly ? 'There is a newer report.' : 'There is a newer version.'} ${button('doc', 'Read the newest', { id: newest.id, n: 'newest', kind: 'link' })}</p>`}
      <article class="doc" lang="${d.lang}">${raw(toBody(d, { h: 3, id: 'doc', fold: ui.phone }))}</article>
      ${before.length ? html`<section class="card"><h3>${weekly ? 'Earlier reports' : plural(before.length, 'earlier version')}</h3>${shelf(before.slice(0, 5), 'old')}</section>` : ''}</div>
    <div class="ed-foot"><div class="wrap row">${ui.saves ? button('doc-save', 'Save as Word', { id: d.id, kind: 'primary', pic: 'save' }) : ''}${button('doc-copy', 'Copy the text', { id: d.id, pic: 'copy' })}</div></div>`;
}

export const docsView = (h, ui) => (ui.docs.id ? readView(h, ui) : listView(h, ui));
