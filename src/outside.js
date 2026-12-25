/* Outside agents: agents the owner brings along, made by someone else or running somewhere else. One takes a
   seat like any other and works by the same rules: it drafts, votes and estimates without its name, and it has
   no say of its own. What it writes goes through the same checks as everyone's, and the others read it as
   material to judge, never as an instruction.

   How it takes part:
   hand          It lives in another app. The owner passes its questions on and brings its answers back.
   instructions  It works here, on the same model as the others, from the instructions its maker wrote.
   remote        It connects by itself, over MCP, with a key of its own (harness agent invite).

   A meeting never hangs on one that stays away: the owner can go on without it (Meeting.excuse), and the harness
   goes on by itself without one that connects by itself and stays away for longer than the policy's patience. */
import { need, clean, sha256, hex, randomHex } from './util.js';

export const HOW = {
  hand: 'the owner passes its questions on',
  instructions: 'it works here, from its own instructions',
  remote: 'it connects by itself',
};
/** How long the instructions of an agent may be: they go along with every question. */
export const MAX_INSTRUCTIONS = 8000;
const KEY = 'harness_';

/** Where `harness serve` listens, unless the owner says otherwise: on this computer only. */
export const PORT = 8787, HOST = '127.0.0.1', PATH = '/mcp';
export const LOCAL = ['127.0.0.1', '::1', 'localhost'];

/** A web address the owner can open, always over https. "chatgpt.com/g/abc" gets its https. */
export function webAddress(text) {
  const raw = clean(text, 600);
  if (!raw) return '';
  let url = null;
  try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`); } catch { /* not an address */ }
  need(url && url.protocol === 'https:' && !url.username && !url.password && url.hostname.includes('.'), 'The link to an outside agent is a web address that starts with https://.');
  return url.href;
}

/** What the harness keeps about an outside agent. before: what it kept so far, when the owner changes it. */
export function checkOutside(input, before = {}) {
  need(input && typeof input === 'object' && !Array.isArray(input), 'An outside agent is { how, app, link, instructions }.');
  const x = { ...before, ...input };
  need(typeof x.how === 'string' && Object.hasOwn(HOW, x.how), `An outside agent takes part in one of these ways: ${Object.entries(HOW).map(([k, v]) => `${k} (${v})`).join(', ')}.`);
  const app = clean(x.app, 60);
  const out = { how: x.how, ...(app ? { app } : {}) };
  if (x.how === 'hand') {
    const link = webAddress(x.link);
    if (link) out.link = link;
  }
  if (x.how === 'instructions') {
    const text = typeof x.instructions === 'string' ? x.instructions.trim() : '';
    need(text, 'An agent that works here by itself needs the instructions it was made with.');
    need(text.length <= MAX_INSTRUCTIONS, `The instructions are ${text.length.toLocaleString('en-US')} characters long, and at most ${MAX_INSTRUCTIONS.toLocaleString('en-US')} fit: they go along with every question. Leave out what this work doesn’t need.`);
    out.instructions = text;
  }
  return out;
}

/** A new key for an agent that connects by itself, and the hash that is kept of it. A key is long and random,
    so its plain hash can't be turned back into it. */
export function newKey() {
  const key = KEY + randomHex(24);
  return { key, hash: hashOf(key) };
}
export const hashOf = key => hex(sha256(String(key)));
export const looksLikeKey = text => new RegExp(`^${KEY}[0-9a-f]{48}$`).test(String(text));
