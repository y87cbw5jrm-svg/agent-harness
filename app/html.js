/* How the page's HTML is put together: a template that escapes every value, and the small parts all views
   share: buttons, icons on their colour, lists, folds and the fields of a form. */
import { icon } from './art.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
class Html { constructor(text) { this.text = text; } toString() { return this.text; } }
const put = v => (v instanceof Html ? v.text : Array.isArray(v) ? v.map(put).join('') : v == null || v === false ? '' : esc(v));
/** A template whose values are escaped, unless they are HTML made the same way. */
export const html = (parts, ...values) => new Html(parts.reduce((out, p, i) => out + p + (i < values.length ? put(values[i]) : ''), ''));
export const raw = text => new Html(text);

/** A button the page's one click handler knows: what it does, and to what. says: what one without words
    does, for who can't see it. */
export function button(act, label, { id = '', kind = '', off = false, pic = '', says = '', ...data } = {}) {
  const extra = Object.entries({ id, ...data }).filter(([, v]) => v !== '').map(([k, v]) => ` data-${k}="${esc(v)}"`).join('');
  return raw(`<button type="button" id="b-${esc([act, id, data.tab, data.day, data.n].filter(x => x !== undefined && x !== '').join('-'))}"${kind ? ` class="${kind}"` : ''} data-act="${act}"${extra}${says ? ` aria-label="${esc(says)}"` : ''}${off ? ' disabled' : ''}>${pic ? icon(pic) : ''}${esc(label)}</button>`);
}
/** A link to another site that looks like a button. The viewer opens it outside the page. */
export const outward = (href, label, kind = '') => html`<a class="btn ${kind}" href="${href}" rel="noopener noreferrer">${raw(icon('out'))}${label}</a>`;
/** An icon on its colour. Colours have one meaning: what you do, what the team does, real people, a result,
    and each of the three ways on the leverage map. */
export const tile = (pic, tone = '', done = false) => html`<span class="tile ${tone}">${raw(icon(pic))}${done ? html`<span class="tick">${raw(icon('check'))}</span>` : ''}</span>`;
export const row = (...buttons) => html`<div class="row">${buttons}</div>`;
/** A short form in the place of the button that opened it. */
export const askForm = (act, id, ...fields) => html`<div class="write">${fields}</div>${row(button(act, 'Save it', { id, kind: 'primary', pic: 'check' }), button('never-mind', 'Never mind'))}`;
export const list = (points, cls = 'points') => (points && points.length ? html`<ul class="${cls}">${points.map(p => html`<li>${p}</li>`)}</ul>` : '');
export const pill = (label, tone) => html`<span class="pill ${tone}">${label}</span>`;
/** A part that folds away. It stays as the owner left it. */
export const fold = (ui, id, title, body, { open = false, cls = '' } = {}) => html`<details id="${id}" class="${cls}" ${raw((id in ui.opened ? ui.opened[id] : open) ? 'open' : '')}><summary>${title}</summary><div class="fold">${body}</div></details>`;

/* Fields in a form. What is typed in them stays when the page is drawn again. */
const hint = text => raw(text ? `placeholder="${esc(text)}"` : '');
/** One line. mode: the keyboard a phone shows for it. */
export const line = (id, label, value, place = '', mode = 'text') => html`<label for="${id}">${label}</label><input id="${id}" data-keep autocomplete="off" inputmode="${mode}" value="${value}" ${hint(place)}>`;
export const area = (id, label, value, { rows = 3, place = '' } = {}) => html`<label for="${id}">${label}</label><textarea id="${id}" rows="${rows}" data-keep ${hint(place)}>${value}</textarea>`;
export const choice = (id, label, value, options) => html`<label for="${id}">${label}</label><select id="${id}" data-keep>${options.map(([v, text]) => html`<option value="${v}" ${raw(v === value ? 'selected' : '')}>${text}</option>`)}</select>`;
/** A question with a few answers to tap. They share a name, and the page reads the answer by that. */
export const taps = (id, label, value, options, text = '') => html`<fieldset class="taps"><legend>${label}</legend>${text ? html`<p class="small mut">${text}</p>` : ''}<div>${options.map(([v, name]) => html`<label><input type="radio" name="${id}" id="${id}-${v}" value="${v}" data-keep ${raw(v === value ? 'checked' : '')}><span>${name}</span></label>`)}</div></fieldset>`;
export const tickbox = (id, label, on, text) => html`<label class="check"><input type="checkbox" id="${id}" data-keep ${raw(on ? 'checked' : '')}><span>${label}${text ? html`<span class="small mut">${text}</span>` : ''}</span></label>`;
