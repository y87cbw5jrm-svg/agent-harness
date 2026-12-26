/* What somebody points at: the part of the screen under a tap, in words they know and in words that find it back in
   the code. */

const PARTS = 'button,a,label,summary,input,textarea,select,h1,h2,h3,h4,li,p,blockquote,dt,dd,th,td,caption,legend,.tile,.pill,.msg,.part,.card,.block,section,article,dialog';
const HEADS = 'h1,h2,h3,h4,caption,legend,summary b';
const short = (text, most) => { const s = String(text || '').replace(/\s+/g, ' ').trim(); return s.length > most ? `${s.slice(0, most - 1).trimEnd()}…` : s; };
const words = el => short(el.matches('input,textarea,select') ? (el.labels && el.labels[0] && el.labels[0].innerText) || el.getAttribute('aria-label') || el.placeholder : el.getAttribute('aria-label') || el.innerText, 140);

/** The part that belongs with a spot on the screen, or null where there is only the page. */
export function partAt(x, y, but) {
  const hidden = but.filter(el => !el.hidden);
  for (const el of hidden) el.hidden = true;
  const hit = document.elementFromPoint(x, y);
  for (const el of hidden) el.hidden = false;
  let el = hit && hit.closest(PARTS);
  while (el && !words(el)) el = el.parentElement && el.parentElement.closest(PARTS);
  return el && !el.matches('body,main') ? el : null;
}

/** Where a part is, for who has to find it in the code. */
function path(el) {
  const out = [];
  for (let p = el; p && p !== document.body && out.length < 7; p = p.parentElement) {
    if (p.id) { out.unshift(`#${p.id}`); break; }
    const same = p.parentElement ? [...p.parentElement.children].filter(c => c.tagName === p.tagName) : [];
    out.unshift(`${p.tagName.toLowerCase()}${[...p.classList].slice(0, 3).map(c => `.${c}`).join('')}${same.length > 1 ? `:nth-of-type(${same.indexOf(p) + 1})` : ''}`);
  }
  return out.join(' > ');
}

/** A part as it goes along with a note. */
export function describe(el) {
  const says = words(el);
  let inside = '';
  for (let p = el.parentElement; p && !inside && p !== document.body; p = p.parentElement) {
    const head = p.matches('section,article,dialog,main,details,li,.card,.block,.part') && [...p.querySelectorAll(HEADS)].find(x => !x.closest('.sr') && x.innerText.trim());
    if (head && !el.contains(head) && short(head.innerText, 90) !== says) inside = short(head.innerText, 90);
  }
  return { says, inside, path: path(el) };
}

/** The text on the screen, as much as somebody needs to see what it was about. */
export function seenOn(place, most = 6000) {
  const text = (place ? place.innerText : '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return text.length > most ? `${text.slice(0, most)}\n[…]` : text;
}
