/* Taking a business apart, on the page (src/apart.js). Somebody names a business they like, an idea or a way to
   earn, and sees what it comes down to, with its nine parts pulled away from each other. What holds it up stays
   on the line, and the looser a part is, the further it stands from it. This works before there is a business at
   all, and what somebody learned goes along when they start one. In a running business it is a step that the team
   does (workflow.js), and the same picture shows what came out.

   What was found on the web has a link to its page. Everything else says whose word it is, or that it is a guess. */
import { ANY, APART, APART_MUSTS, HOLDS, KINDS, MAX_APART, MAX_USE, REBUILD, USE, hostOf, pageName, partsOf, sameSubject, shareOf, subjectName } from '../src/apart.js';
import { low, sourceOf } from '../src/leverage.js';
import { BLOCKS, MODEL_GROUPS, SHAPES, needText } from '../src/model.js';
import { plural } from '../src/util.js';
import { icon } from './art.js';
import { area, button, choice, fold, html, line, list, raw, row, tickbox, tile } from './html.js';
import { SURE, change, readWorth, worthBlock, worthField, worthFields } from './map.js';
import { GROUP_PIC, amountsOf, earnFields, modelField, mustFields, oneOf, readEarn, readMusts } from './model.js';
import { bare, cap, savesView } from './words.js';

/** What is open and what was found: kind is what somebody wants to take apart, with what they typed for each kind,
    look whether to look it up, by kind, when they said so, done what was taken apart before, the newest first, seen
    the one that is open now, and redo the one that is done over. */
export const newApart = (was = {}) => ({ open: false, view: 'form', kind: 'business', name: '', site: '', idea: '', model: '', more: '', look: {}, done: [], seen: '', redo: '', ...was, busy: null, problem: '', asking: '' });

const YOU = { you: true };
/** What was taken apart, at the start of a sentence. */
export const nameOf = a => cap(subjectName(a.of, YOU));

/* ---------- the parts, pulled away from each other ---------- */

const linked = (url, label) => (/^https?:\/\//.test(url) ? html`<a href="${url}" rel="noopener noreferrer">${label}</a>` : label);
const joined = xs => xs.map((x, i) => html`${i ? (i === xs.length - 1 ? ' and ' : ', ') : ''}${x}`);
/** The pages behind some facts, each once. Two pages of one website go by their titles. */
function pagesFor(a, ns) {
  const pages = a.facts.filter(f => ns.includes(f.n)).filter((f, i, all) => all.findIndex(y => y.url === f.url) === i), host = f => hostOf(f.url);
  return joined(pages.map(f => linked(f.url, pages.filter(y => host(y) === host(f)).length > 1 ? pageName(f).name : host(f))));
}

const HELD = { falls: ['part holds it up', 'parts hold it up'], worse: ['part helps', 'parts help'], same: ['part nobody would miss', 'parts nobody would miss'] };
const LOOSE = [...Object.keys(HOLDS), '']; /* from what holds it up to what nobody would miss, and then what nobody said anything about */

/** A part, with how anyone knows it, and then what happens without it: that is a judgment, whatever was found. guessed:
    nothing in it was found, and the page says so once. */
const bit = (a, x, guessed) => html`<li class="${x.holds || 'open'}"><div class="bit"><h5>${x.name}</h5><p>${x.text}</p>
  ${guessed ? '' : html`<p class="sure">${x.known === 'found' ? html`Found on ${pagesFor(a, x.facts)}` : x.sure}</p>`}${x.holds ? html`<p class="gone-by"><b>${HOLDS[x.holds].name}.</b>${x.without ? ` ${cap(bare(x.without))}.` : ''}</p>` : ''}</div></li>`;

/** The nine parts in their three groups. In each of them the looser ones come last. */
export function pulled(m) {
  const a = m.apart, xs = partsOf(m, YOU), guessed = xs.every(x => x.known === 'guess');
  const counted = Object.keys(HELD).map(k => [k, xs.filter(x => x.holds === k).length]).filter(([, n]) => n);
  return html`<div class="pulled">${counted.length ? html`<ul class="held">${counted.map(([k, n]) => html`<li class="${k}"><i aria-hidden="true"></i><span><b>${n}</b> ${HELD[k][n === 1 ? 0 : 1]}</span></li>`)}</ul>` : ''}
    <div class="bits">${Object.entries(MODEL_GROUPS).map(([g, name]) => html`<section><h4>${tile(GROUP_PIC[g])}<span>${name}</span></h4><ul>${LOOSE.flatMap(k => xs.filter(x => x.holds === k && BLOCKS.find(b => b.id === x.part).group === g)).map(x => bit(a, x, guessed))}</ul></section>`)}</div></div>`;
}

/* ---------- what else came out ---------- */

function shareText(a) {
  const share = shareOf(a);
  return share === null ? '' : html`<p class="small ${share >= 1 ? 'bad' : ''}">${share >= 1 ? 'They pay as much as it is worth to them, or more.' : `They pay about ${Math.max(1, Math.round(share * 100))}% of what it is worth to them.`}</p>`;
}
/** What it really changes for people, and what that is worth to them. */
const valueOf = a => html`${a.before ? change(a) : ''}${worthBlock({ saves: savesView({ sheet: { saves: a.saves } }, a.currency) }, shareText(a))}`;
const uses = a => (a.uses.length ? html`<ul class="chips loose">${a.uses.map(id => html`<li>${sourceOf(id).name}</li>`)}</ul>` : html`<p>Nothing we know of: it pays for what it runs on.</p>`);
/** What one customer pays, costs and leaves. What it costs anyway says nothing about one of them. */
const sumsOfIt = (ui, id, a) => html`<div class="sums">${oneOf({ ...a, fixed: [] }, a.currency)}<h4>When it pays for itself</h4><p>${needText(a)}.</p>
  ${fold(ui, `taken-sums-${id}`, 'Where the amounts come from', amountsOf({ ...a, hours: null }, a.currency, x => (x.fact ? html`Found on ${pagesFor(a, [x.fact])}` : '')))}</div>`;
const shapeOf = a => (a.shape ? html`<p><b>${SHAPES[a.shape].name}.</b> ${SHAPES[a.shape].what}</p>` : '');
const restsOn = a => list(a.must.map(x => html`<b>${cap(bare(x.text))}</b>${x.find ? html`<span>${x.find}</span>` : ''}`), 'items');

const USE_PIC = { keep: 'check', change: 'edit', leave: 'away' };
/** What to do with the pieces, for somebody else and with what they have already. */
const pieces = a => Object.entries(USE).map(([k, u]) => [k, u, a.use.filter(x => x.what === k)]).filter(([, , xs]) => xs.length)
  .map(([k, u, xs]) => html`<section><h4 class="with-pic">${raw(icon(USE_PIC[k]))}${u.name}</h4><p class="small mut">${u.what}</p>${list(xs.map(x => x.text), 'items')}</section>`);

const factsOf = (ui, id, a) => (a.facts.length ? fold(ui, `taken-facts-${id}`, `${plural(a.facts.length, 'thing')} that ${a.facts.length === 1 ? 'was' : 'were'} found, and where`, html`<ul class="items">${a.facts.map(f => html`<li><span>${f.text}</span><span class="small">${linked(f.url, pageName(f).name)}${pageName(f).on ? html`<span class="mut"> on ${pageName(f).on}</span>` : ''}</span></li>`)}</ul>`, { cls: 'card' }) : '');
const THEIRS = 'This is for learning how it works. Its name, its texts and its pictures stay theirs.';
const siteLink = a => linked(`https://${a.of.site}`, a.of.site);

/** What the team took apart, or the owner. m is what madeView gives. */
export function takenView(ui, m) {
  const a = m.apart, { kind, text } = a.of, about = kind === 'business' ? (a.of.site ? siteLink(a) : '') : text;
  return html`<div class="sheet taken"><div class="paper">${about ? html`<p class="small mut">${about}</p>` : ''}<h3>${a.core ? bare(a.core) : m.title}</h3>${valueOf(a)}
      <h3>The parts, pulled apart</h3>${pulled(m)}
      ${a.shape || a.income.length ? html`<h3>How it earns</h3>${shapeOf(a)}${a.income.length ? sumsOfIt(ui, m.id, a) : ''}` : ''}
      <div class="cols">${a.must.length ? html`<section><h3>What it rests on</h3>${restsOn(a)}</section>` : ''}<section><h3>What does the work already</h3>${uses(a)}</section></div>${a.use.length ? html`<h3>What this business can do with the pieces</h3><div class="cols pieces">${pieces(a)}</div>` : ''}</div>
    ${factsOf(ui, m.id, a)}${a.of.kind === 'business' ? html`<p class="small mut">${THEIRS}</p>` : ''}</div>`;
}

/* ---------- what to take apart ---------- */

const TELLS = {
  business: (f, x) => html`${line(f('name'), KINDS.business.ask, x.name, 'Its name, as people know it')}${line(f('site'), 'Its website, if you know it', x.site, 'example.com', 'url')}`,
  idea: (f, x) => area(f('idea'), KINDS.idea.ask, x.idea, { place: 'What it sells, and to whom. A sentence is enough.' }),
  model: (f, x) => html`${area(f('model'), KINDS.model.ask, x.model, { rows: 2, place: 'A subscription for something people buy every month anyway' })}
    <p class="small mut">Or tap one of these:</p><div class="answers">${Object.entries(SHAPES).map(([id, s]) => button('apart-shape', s.name, { id, to: f('model'), pic: 'up' }))}</div>`,
};
const MORE = { business: ['What do you know about it, or want to find out?', 'Why do people stay with them?'], ours: ['What do you want to find out?', 'What could we stop doing?'], '': ['What else do you want to say about it?', 'It has to work without a shop.'] };
/** The fields for what to take apart. f gives a field its id, x is what is filled in now, and web says whether this
    page can search the web. Only a name, a website and the words of an idea can go to a search engine: what
    somebody adds stays with Claude. Without a kind the team chooses one, and then there is no name yet to look up. */
const subjectFields = (f, kind, x, web) => html`${TELLS[kind] ? TELLS[kind](f, x) : ''}${kind ? area(f('more'), ...(MORE[kind] || MORE['']).slice(0, 1), x.more, { rows: 2, place: (MORE[kind] || MORE[''])[1] }) : ''}
  ${!kind ? html`<p class="small mut">The team says which one that is, from memory. So all of it is called a guess.${web === false ? '' : ' Name one to have it looked up on the web.'}</p>` : !TELLS[kind] ? '' : web === false ? html`<p class="small mut">Claude can’t search the web from here, so it works from memory. That may be old or wrong, and everything in it is called a guess.</p>`
    : tickbox(f('look'), 'Look it up on the web', x.look, kind === 'business' ? 'You see on which pages things were found. A search engine gets the name and the website, and nothing else you typed.' : 'Words from your text then go to a search engine.')}`;
/** What is filled in there, for checkSubject. */
const wanted = (kind, x) => ({ kind, text: { business: x.name, idea: x.idea, model: x.model }[kind] || '', site: x.site, more: x.more, look: x.look });
const SAYS = [[/^Say which business it is/, 'name'], [/isn’t the address of a website/, 'site'], [/^Say what the idea is/, 'idea'], [/^Say which business model/, 'model']];
/** The field that goes with what the harness refuses about it. */
export const subjectField = refusal => (SAYS.find(([re]) => re.test(refusal)) || ['', ''])[1];

/* ---------- on the start page ---------- */

export const looksUp = a => a.look[a.kind] ?? KINDS[a.kind].look === true;
/** What somebody wants to take apart on the start page. */
export const subjectNow = a => wanted(a.kind, { ...a, look: looksUp(a) });

/** Three layers of a business, pulled apart. A block is drawn from its middle: the top and the two sides you see. */
function layers() {
  const block = (x, y) => `<path d="M${x} ${y - 12}l22 12-22 12-22-12z"/><path d="M${x - 22} ${y}v13l22 12v-13z"/><path d="M${x + 22} ${y}v13l-22 12v-13z"/>`;
  const layer = (cls, y, xs) => `<g class="${cls}">${xs.map(i => block(75 + i * 24, y + i * 13)).join('')}</g>`;
  const rods = (y, xs) => `<path class="rod" d="${xs.map(i => `M${75 + i * 24} ${y + i * 13}v82`).join('')}"/>`;
  return raw(`<svg class="layers" viewBox="27 0 96 252" aria-hidden="true">${layer('falls', 196, [-1, 0, 1])}${rods(114, [-1, 0, 1])}${layer('worse', 114, [-1, 0, 1])}${rods(32, [-1, 1])}${layer('same', 32, [-1, 1])}</svg>`);
}
const reading = html`<section class="card layered"><h3>How to read it</h3><div>${layers()}<ul>${['same', 'worse', 'falls'].map(k => html`<li><b>${HOLDS[k].name}</b><span>${HOLDS[k].what}</span></li>`)}</ul></div>
  <p>What holds it up is what it comes down to. You keep what works for you too, change what has to be different, and leave out the rest.</p></section>`;

const before = a => (a.done.length ? html`<section class="card"><h3>What you took apart before</h3><ul class="shelf">${a.done.map(x => html`<li><button type="button" id="b-apart-open-${x.id}" data-act="apart-open" data-id="${x.id}">${tile(APART)}<span class="about"><b>${nameOf(x.apart)}</b><span>${bare(x.apart.core)}</span></span>${raw(icon('on'))}</button></li>`)}</ul></section>` : '');

function formPage(ui) {
  const a = ui.apart, f = k => `apart-${k}`;
  return html`<div class="wrap map"><div class="words"><h2>See what holds a business up</h2><p class="big">Claude lays out its nine parts and takes them out one by one. What is left is what it really comes down to. Then you put it together again in your own way.</p></div>
    <div class="two"><section class="card"><h3>What do you want to take apart?</h3>
        <div class="either three" role="group" aria-label="What do you want to take apart?">${['business', 'idea', 'model'].map(k => html`<button type="button" id="b-apart-kind-${k}" data-act="apart-kind" data-id="${k}" aria-pressed="${String(a.kind === k)}">${tile({ business: 'customers', idea: 'inform', model: 'model' }[k])}<span class="about"><b>${KINDS[k].name}</b><span>${KINDS[k].what}</span></span></button>`)}</div>
        <div class="write">${subjectFields(f, a.kind, { ...a, look: looksUp(a) }, ui.web)}</div></section>
      <div class="side">${before(a)}${reading}</div></div></div>`;
}

const LOOKED = {
  nothing: 'Claude searched the web and found no page that tells how this works. So it all comes from memory, which may be old or wrong.',
  failed: 'Looking it up didn’t work this time. So it all comes from memory, which may be old or wrong.',
  off: 'Nothing was looked up, so it all comes from what Claude knows and what you told it. That may be old or wrong.',
};
/** How much of it anyone can know, said before the parts, with a way to do it over when it was looked up. web: whether
    this page can search the web, as far as anyone knows. */
function howSure({ looked, which, apart: a }, web) {
  const again = looked === 'failed' ? (web === false ? '' : 'Try it again') : looked !== 'off' && a.of.kind === 'business' ? 'Not the one you meant?' : '';
  return html`<div class="hint"><p>${looked === 'found' ? `${which ? `Claude looked at this: ${low(bare(which))}. ` : ''}What has a link was found on that page. Everything else is a guess.`
    : a.of.kind === 'idea' && looked === 'off' ? 'Nobody does this yet, as far as we know. So this is how it would have to work, and most of it is a guess until somebody tries it.' : LOOKED[looked] || LOOKED.off}</p>${again ? button('apart-redo', again, { kind: 'link' }) : ''}</div>`;
}

/** An idea to start from, with what it takes over and what it does in another way. */
const again = (x, n) => html`<article class="card idea"><h3>${x.title}</h3><p>${x.idea}</p><dl class="facts"><div><dt>What it keeps</dt><dd>${x.keeps}</dd></div><div><dt>What it does in another way</dt><dd>${x.changes}</dd></div><div><dt>The first test, without money</dt><dd>${x.test}</dd></div></dl>
  ${row(button('apart-idea', 'Start with this idea', { n, kind: 'primary', pic: 'on' }))}</article>`;

function foundPage(ui, x) {
  const a = x.apart;
  return html`<div class="wrap map taken"><div class="search core"><div><p class="mut">${nameOf(a)}, taken apart${a.of.site ? html` · ${siteLink(a)}` : ''}</p><h2>${bare(a.core)}</h2><p class="mut">That is what it comes down to, when you take away everything it can do without.</p></div><div>${valueOf(a)}</div></div>
    ${howSure(x, ui.web)}${pulled(x)}
    <div class="two"><section class="card"><h3>How it earns</h3>${shapeOf(a)}${sumsOfIt(ui, x.id, a)}</section>
      <div class="side"><section class="card"><h3>What it rests on</h3>${restsOn(a)}</section><section class="card"><h3>What does the work already</h3>${uses(a)}</section></div></div>
    <h2>What you can do with the pieces</h2><div class="cols pieces card">${pieces(a)}</div>
    <h2>Put it together again in your own way</h2><div class="ideas">${x.rebuild.map(again)}</div>
    ${fold(ui, 'taken-ask', 'Questions that help you find another way', list(REBUILD), { cls: 'card' })}${factsOf(ui, x.id, a)}
    ${ui.apart.asking === 'drop' ? html`<p><b>Throw it away?</b> What you learned from ${subjectName(a.of, YOU)} is gone then.</p>${row(button('apart-drop', 'Throw it away', { id: x.id, kind: 'primary' }), button('apart-keep', 'Keep it'))}`
    : row(button('apart-copy', 'Copy it', { pic: 'copy' }), button('apart-ask', 'Throw it away', { kind: 'link' }))}${a.of.kind === 'business' ? html`<p class="small mut">${THEIRS}</p>` : ''}</div>`;
}

const PHASES = { look: of => `Claude looks up ${subjectName(of, YOU)} on the web.`, apart: of => `Claude takes ${subjectName(of, YOU)} apart.` };
export const seenNow = a => a.done.find(x => x.id === a.seen) || null;

/** The screen over the start page, with what to do next always in sight. waits: the hint for someone whom Claude
    asks for permission. */
export function apartView(ui, waits = '') {
  const a = ui.apart, x = a.view === 'found' ? seenNow(a) : null, alone = ui.connected && !ui.claude;
  const foot = a.busy ? html`<p>${PHASES[a.busy.phase](a.busy.of)} <span id="apart-elapsed"></span></p>${button('apart-stop', 'Stop', { pic: 'stop' })}`
    : x ? html`${button('apart-form', 'Another one', { says: 'Take another one apart' })}${button('apart-use', 'Use it for my idea', { kind: 'primary', pic: 'on' })}`
      : html`<p>${alone ? 'Claude isn’t available to this page here, so it can’t take anything apart.' : 'It takes a few minutes, on your own Claude usage.'}</p>${button('apart-go', 'Take it apart', { kind: 'primary', pic: APART, off: alone })}`;
  return html`<div class="ed-top"><div class="wrap"><h2 id="apart-title" tabindex="-1">Take a business apart</h2>${button('apart-close', 'Close', {})}</div></div>
    ${x ? foundPage(ui, x) : formPage(ui)}
    <div class="ed-foot"><div class="wrap">${a.problem ? html`<p role="alert" class="bad">${a.problem}</p>` : ''}${a.busy ? waits : ''}<div class="next-up">${foot}</div></div></div>`;
}

/** What somebody learned from others, under the words about their own idea: it goes along when they start. */
export const alongView = xs => xs.map(x => html`<div class="picked">${tile(APART)}<span><b>What you learned from ${subjectName(x.apart.of, YOU)}</b><span>Claude and the team take it along.</span></span>${button('apart-off', '', { id: x.id, pic: 'away', kind: 'round', says: `Leave out what you learned from ${subjectName(x.apart.of, YOU)}` })}</div>`);

/** The way in, for someone who knows a business they like. */
export function apartWay(done) {
  const n = done.length;
  return html`${Object.values(GROUP_PIC).map(p => tile(p))}<span><b>${n ? 'Take another business apart?' : 'Seen a business you like?'}</b><span>${n ? `What you learned from ${subjectName(done[0].apart.of, YOU)}${n > 1 ? ` and ${n - 1} ${n > 2 ? 'others' : 'other'}` : ''} is in here too.` : 'Take it apart, and see what holds it up.'}</span></span>${raw(icon('on'))}`;
}

/* ---------- in a running business ---------- */

const NOW = Object.fromEntries(['business', 'idea', 'model', 'ours'].map(k => [k, KINDS[k].name]));
/** What the step takes apart, on its block. */
export const subjectLine = s => html`<p class="small">It takes apart: <b>${s.of ? subjectName(s.of, YOU) : low(ANY)}</b>${s.of && s.of.site ? ` (${s.of.site})` : ''}.</p>`;
/** Its choices, when they are open. ui.steps.kind is what the owner just chose, before it is saved, and blank says
    that it is about another one than before. */
export function stepSubject(f, s, { web, steps: { kind, blank } }) {
  const of = (!blank && s.of) || { kind: '', text: '', site: '', more: '', look: true }, now = kind ?? of.kind, same = now === of.kind;
  return html`${choice(f('kind'), 'What do you want taken apart?', now, [...Object.entries(NOW), ['', ANY]])}
    ${subjectFields(f, now, { name: of.kind === 'business' ? of.text : '', idea: of.kind === 'idea' ? of.text : '', model: of.kind === 'model' ? of.text : '', site: of.site, more: of.more, look: same ? of.look : (KINDS[now] || {}).look === true }, web)}`;
}
/** What the owner chose there: { kind, text, site, more, look }, or null for what people use most now. was: what it
    was about, for whether to look it up when this page can't ask that. */
export function readSubject(f, { field, ticked }, web, was) {
  const kind = field(f('kind')), x = Object.fromEntries(['name', 'site', 'idea', 'model', 'more'].map(k => [k, field(f(k))]));
  return kind ? wanted(kind, { ...x, look: web === false ? (was && was.kind === kind ? was.look : KINDS[kind].look === true) : ticked(f('look')) }) : null;
}

/** Beside the plan: what the team can learn from others, or learned already. ready: what the owner took apart on the
    start page, which can go in at once. */
export function besideApart(h, ready = []) {
  if (h.stopped()) return '';
  const xs = h.made.apart(), s = h.workflow.has(APART) ? h.workflow.get().steps.find(y => y.id === APART) : null, last = h.made.latest(APART);
  const waits = last && last.status === 'waiting', free = ready.filter(x => !xs.some(m => sameSubject(m.apart.of, x.apart.of))).slice(0, MAX_APART);
  const coming = s && !waits && !(s.of ? xs.some(m => sameSubject(m.apart.of, s.of)) : xs.length);
  return html`<section class="card"><h2>${xs.length ? 'What you learn from others' : 'Learn from a business'}</h2>
    ${xs.length ? html`<ul class="items">${xs.map(m => html`<li><b>${nameOf(m.apart)}</b><span>${bare(m.apart.core || m.title)}.</span>${button('see', 'Read it', { tab: 'team', id: m.id, kind: 'link', says: `Read what you learn from ${subjectName(m.apart.of, YOU)}` })}</li>`)}</ul>`
    : html`<p>The team takes one apart, or this business itself: which parts hold it up, what nobody would miss, and what you can do with the pieces.</p>`}
    ${coming ? html`<p>${s.of ? cap(subjectName(s.of, YOU)) : ANY} comes next, when the team is at that step.</p>` : ''}
    ${row(...(waits ? [button('see', 'Decide on it', { tab: 'today', kind: 'primary' })] : []), button('add-apart', coming ? 'Change what they take apart' : xs.length || waits ? 'Take another one apart' : 'Take one apart', { pic: coming ? 'edit' : 'plus', n: coming ? '' : 'new' }))}
    ${free.length ? html`<p class="small mut">You took ${free.length === 1 ? 'this' : 'these'} apart before you started:</p>${row(...free.map(x => button('apart-in', `Use ${subjectName(x.apart.of, YOU)}`, { id: x.id, pic: 'check' })))}` : ''}</section>`;
}

/* ---------- when the owner writes it ---------- */

/** Everything about it, to change. m: what it starts from. */
export function apartFields(step, m, currency) {
  const f = k => `w-${step}-${k}`, a = m.apart, s = a.saves || {};
  return html`${line(f('core'), 'What does it come down to, in one sentence?', a.core)}
    <fieldset><legend>The nine parts</legend><p class="small mut">Take each of them out in your head, and see what happens to the others.</p>
      ${BLOCKS.map((b, i) => html`<div class="must">${area(f(i), b.name, m.parts[i].text)}<div class="pairs long"><div>${choice(f(`holds-${b.id}`), 'Take it out, and', a.about[i].holds, [['', 'I don’t know yet'], ...Object.entries(HOLDS).map(([id, x]) => [id, low(x.name)])])}</div><div>${line(f(`without-${b.id}`), 'What happens then?', a.about[i].without)}</div></div></div>`)}</fieldset>
    <fieldset><legend>What it changes for people</legend><div class="pairs long"><div>${line(f('before'), 'Today, in short', a.before, 'Deciding every evening')}</div><div>${line(f('after'), 'Then, in short', a.after, 'Dinner is at the door')}</div></div>
      ${worthFields(f, s, currency)}${choice(f('known'), 'How do you know?', s.known || 'guess', SURE)}${line(f('source'), 'Who said it, or which numbers show it?', s.source)}</fieldset>
    ${line(f('per'), 'Who pays? One of them', a.per, 'household')}${earnFields(f, a, currency)}
    ${mustFields(f, a.must, { title: 'What it rests on', max: APART_MUSTS.max })}
    <fieldset><legend>What to do with the pieces</legend>${Array.from({ length: Math.min(MAX_USE, Math.max(3, a.use.length + 1)) }, (_, i) => { const x = a.use[i] || {}; return html`<div class="cost"><div>${line(f(`use-${i}-text`), `${i + 1}. This piece`, x.text)}</div><div>${choice(f(`use-${i}-what`), 'What do we do with it?', x.what || 'keep', Object.entries(USE).map(([id, u]) => [id, u.name]))}</div></div>`; })}</fieldset>`;
}
/** What the owner filled in. A part whose text stayed the same keeps how anyone knows it, and one the owner wrote
    is known because the owner says so. */
export function readTaken(step, m, how) {
  const { field } = how, f = k => `w-${step}-${k}`, a = m.apart;
  const about = a.about.map((x, i) => ({ ...(field(f(i)) === m.parts[i].text.trim() ? x : { part: x.part, known: 'said' }), holds: field(f(`holds-${x.part}`)), without: field(f(`without-${x.part}`)) }));
  const use = Array.from({ length: MAX_USE }, (_, i) => ({ what: field(f(`use-${i}-what`)), text: field(f(`use-${i}-text`)) })).filter(x => x.text);
  return { ...a, core: field(f('core')), before: field(f('before')), after: field(f('after')), saves: { ...readWorth(f, how), known: field(f('known')), source: field(f('source')) }, ...readEarn(step, a, how), about, must: readMusts(step, a.must, how), use };
}
/** The field that goes with what the harness refuses about it. */
export function takenField(step, refusal, field) {
  if (/^Say what it changes/.test(refusal)) return `w-${step}-${field(`w-${step}-before`) ? 'after' : 'before'}`;
  if (/^(?:saves\.|“.*” in saves\.|Say who told you)/.test(refusal)) return `w-${step}-${worthField(refusal)}`;
  return modelField(step, refusal, field);
}
