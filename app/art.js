/* The drawings in the page: the agents' faces, the icons, and the lines that join the stations of the
   flow. Bodies and icons are drawn once, in a sprite at the top of the page, and used from there by name.

   Every agent has its own shape and colour, so nobody is told apart by colour alone. The eyes say how the
   team is doing: they look around while it works, close when it is paused, and smile when a test is won. */
import { ICONS } from './icons.js';
import { NAMES } from './agents.js';

const at = (n, r, turn = 0) => Array.from({ length: n }, (_, i) => { const a = ((i + turn) / n) * 2 * Math.PI; return [24 + r * Math.sin(a), 24 - r * Math.cos(a)].map(x => Number(x.toFixed(1))); });
/** A body of petals around a middle. */
const petals = (n, r, size, turn = 0) => `<circle cx="24" cy="24" r="${r + 1}"/>${at(n, r, turn).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${size}"/>`).join('')}`;
/** A body with corners, rounded by its outline. */
const corners = (points, round) => `<path d="M${points.map(p => p.join(' ')).join('L')}z" stroke-width="${round}" stroke-linejoin="round"/>`;
const star = at(5, 17).flatMap((p, i) => [p, at(5, 11.5, .5)[i]]);

/* Colour, body, and where the eyes are: how far from the middle, how low, how big. */
const BODIES = [
  ['#e9fb33', '<circle cx="24" cy="24" r="21"/>', 6.8, 22, 6.2],
  ['#7fb0ff', '<rect x="4" y="4" width="40" height="40" rx="13"/>', 7.2, 20, 6],
  ['#ff8fe4', petals(8, 13.5, 7.6), 6.4, 23, 5.8],
  ['#6ff08f', corners([[24, 10], [40, 37], [8, 37]], 11), 5.8, 29, 5.4],
  ['#ff9a5c', corners(at(6, 16), 10), 6.6, 22, 5.9],
  ['#bfa6ff', '<rect x="2.5" y="9" width="43" height="30" rx="15"/>', 8.4, 23, 6.2],
  ['#4fe3d2', petals(12, 16, 5.4), 6.6, 24, 6],
  ['#ff8080', '<path d="M5 41V24a19 19 0 0 1 38 0v17a3.5 3.5 0 0 1-3.5 3.5h-31A3.5 3.5 0 0 1 5 41z"/>', 6.8, 24, 6.4],
  ['#b9ee3e', '<rect x="8.5" y="8.5" width="31" height="31" rx="8" transform="rotate(45 24 24)"/>', 6.2, 23, 5.6],
  ['#ffcb3d', petals(4, 13, 10.5, .5), 6.8, 24, 6],
  ['#74d2ff', corners(at(5, 16.5), 10), 6.4, 22, 5.8],
  ['#f07bff', corners(star, 9), 5.8, 23, 5.4],
];

/** The body and the lines of everything that is used by name. */
export function sprite() {
  const icons = Object.entries(ICONS).map(([id, lines]) => `<symbol id="i-${id}" viewBox="0 0 24 24">${lines}</symbol>`);
  const bodies = BODIES.map(([colour, body], i) => `<symbol id="f-${i}" viewBox="0 0 48 48"><g fill="${colour}" stroke="${colour}" stroke-width="0">${body}</g></symbol>`);
  return icons.concat(bodies).join('');
}

export const icon = name => `<svg class="i i-${name}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

const eyes = (dx, y, r, look) => {
  const both = f => f(24 - dx) + f(24 + dx);
  const n = x => Number(x.toFixed(1));
  return `<g class="open"><g fill="#fff">${both(x => `<circle cx="${n(x)}" cy="${y}" r="${r}"/>`)}</g><g class="pupils" fill="#0b0b0f" style="--x:${look}px">${both(x => `<circle cx="${n(x)}" cy="${y}" r="${n(r * .52)}"/>`)}</g></g>`
    + `<g class="lids">${both(x => `<path class="shut" d="M${n(x - r * .8)} ${y}q${n(r * .8)} ${n(r * .7)} ${n(r * 1.6)} 0"/><path class="glad" d="M${n(x - r * .8)} ${y + 2}q${n(r * .8)} ${n(-r)} ${n(r * 1.6)} 0"/>`)}</g>`;
};

/** One agent. They look at each other: the ones on the left to the right, and the other way round. */
export function face(id, i = 0, n = 1) {
  const k = NAMES.includes(id) ? NAMES.indexOf(id) : [...String(id)].reduce((s, c) => s + c.charCodeAt(0), 0) % BODIES.length;
  const [, , dx, y, r] = BODIES[k];
  return `<svg class="face" viewBox="0 0 48 48" aria-hidden="true"><use href="#f-${k}"/>${eyes(dx, y, r, n < 2 ? 0 : ((n - 1) / 2 - i > 0 ? 1.8 : (n - 1) / 2 === i ? 0 : -1.8))}</svg>`;
}

/** The app itself, which asks the questions about the plan: the same eyes, in the colour of the text. */
export const me = () => `<svg class="face me" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="currentColor"/>${eyes(6.8, 22, 6.2, 0)}</svg>`;

/** The team, side by side. mood: busy, asleep, happy or nothing. A big team shows a few and how many more. */
export function crew(ids, mood = '', most = 6) {
  const shown = ids.length > most ? ids.slice(0, most - 1) : ids;
  return `<span class="crew ${mood}" aria-hidden="true">${shown.map((id, i) => face(id, i, shown.length)).join('')}${ids.length > shown.length ? `<span class="more">+${ids.length - shown.length}</span>` : ''}</span>`;
}
