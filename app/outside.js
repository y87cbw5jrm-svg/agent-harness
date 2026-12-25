/* Outside agents in the app: agents the owner brings along. A page can't reach other apps and other apps can't
   reach a page, so there are two ways in. An agent that lives in another app takes part through the owner, who
   copies its question, pastes that in the other app and brings the answer back. An agent that comes as a piece
   of text, the instructions its maker wrote, works here by itself: on the viewer's Claude, like the others.
   Here is who they are and how their answers are read; what they are asked is in agents.js. */
import { OWNER } from '../src/harness.js';
import { AGENT_ID, SYSTEM, TEAM, clean, fail, need } from '../src/util.js';

/** Apps an agent can live in, with the address each opens at. */
export const APPS = [['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/'], ['Copilot', 'https://copilot.microsoft.com/'], ['Grok', 'https://grok.com/'], ['Claude', 'https://claude.ai/new']];
const NAME_MAX = 24;

/** The owner passes its questions on: it lives in another app. */
export const byHand = a => !!(a && a.outside && a.outside.how === 'hand');
/** It works here by itself, on Claude: the app's own agents, and an outside one with instructions. */
export const onClaude = a => !!a && (!a.outside || a.outside.how === 'instructions');
/** What an agent is called. The app's own agents are called by their id. */
export const called = (h, id) => (h.agent(id) || {}).name || `${String(id).charAt(0).toUpperCase()}${String(id).slice(1)}`;
/** Where an agent in another app opens: at its own link, or else at the app. */
export const opensAt = a => [a.outside.link, (APPS.find(([name]) => name === a.outside.app) || [])[1]].find(x => /^https:\/\//.test(x || '')) || '';

/** What the place is called where an agent in another app lives: the app, or else the address of its link. */
export const placeOf = a => a.outside.app || (/^https:\/\/(?:www\.)?([^/:]+)/.exec(a.outside.link || '') || [])[1] || '';

/** The id an agent goes by in the harness: its name in small letters. */
export function idFor(h, name) {
  const plain = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const base = (/^[a-z]/.test(plain) && plain.length > 1 ? plain : `agent${plain && `-${plain}`}`).slice(0, 28).replace(/-+$/, '');
  for (let n = base === 'agent' ? 1 : 0; ; n += n ? 1 : 2) {
    const id = n ? `${base}-${n}` : base;
    if (AGENT_ID.test(id) && ![OWNER, SYSTEM, TEAM].includes(id) && !h.agent(id)) return id;
  }
}

/** Instructions as someone pastes them. A file made for an agent often starts with a few lines about it, between
    two lines of dashes: its name is taken from there, and the lines themselves aren't instructions. */
export function readInstructions(text) {
  const raw = String(text ?? '').replace(/\r\n?/g, '\n').trim();
  const m = /^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/.exec(raw);
  if (!m) return { text: raw, name: '' };
  const name = /^name:[ \t]*(.+)$/m.exec(m[1]);
  const words = name ? name[1].trim().replace(/^["']|["']$/g, '').replace(/[-_]+/g, ' ').trim() : '';
  return { text: m[2].trim(), name: words && `${words[0].toUpperCase()}${words.slice(1)}`.slice(0, NAME_MAX).trim() };
}

function named(h, name, except = null) {
  const text = clean(name, 200).replace(/\s+/g, ' ');
  need(text, 'Give your agent a name.');
  need(text.length <= NAME_MAX, `A name has at most ${NAME_MAX} characters.`);
  const same = h.agents().find(a => a.id !== except && called(h, a.id).toLowerCase() === text.toLowerCase());
  if (same) fail('conflict', same.status === 'suspended' ? `There is already an agent called ${text}, and it is off the team now. Bring it back, or choose another name.` : `There is already an agent called ${text}. Choose another name.`);
  return text;
}

const madeOf = ({ how, app, link, instructions }) => (how === 'instructions' ? { how, app: '', instructions: readInstructions(instructions).text } : { how, app, link });
const modelOf = x => (x.how === 'instructions' ? 'Claude' : clean(x.app, 60) || 'another app');

/** The owner brings an agent along. It takes its seat before the app's own agents, so that the team stays as big as
    the budget pays for. x: { name, how, app, link, instructions }. Returns the agent, with who has to wait now. */
export function addOutside(h, x) {
  const name = named(h, clean(x.name) || (x.how === 'instructions' ? readInstructions(x.instructions).name : ''));
  return h.addAgent(OWNER, idFor(h, name), { name, model: modelOf(x), outside: madeOf(x), first: true });
}

/** The owner changes what it is called or how it takes part. */
export function changeOutside(h, id, x) {
  return h.setAgent(OWNER, id, { name: named(h, x.name, id), model: modelOf(x), outside: madeOf(x) });
}

/** Who makes room for one more agent from outside: { steps: id } for the agent of the app's own that was added last,
    { waits: true } when agents from outside have every place, and {} when there is a place left. */
export function roomFor(h) {
  const { seats, active } = h.teamSeats();
  if (active.length < seats) return {};
  const steps = active.filter(id => !h.agent(id).first).pop();
  return steps ? { steps } : { waits: true };
}

/** Whether an agent that just got its place is in the meeting that is going on: one still at its proposals lets it in. */
export const inMeeting = (h, id) => h.meeting.all().some(r => r.state === 'draft' && r.invited.includes(id));

export const takeOff = (h, id) => h.setAgent(OWNER, id, { status: 'suspended' });
export const bringBack = (h, id) => h.setAgent(OWNER, id, { status: 'active' });

/** How often an agent was right about what most likely happens, in the estimates that reality has answered:
    { right, of }. Only its first, sealed estimate counts: after the talk it knows what the others think. */
export function recordOf(h, id) {
  let right = 0, of = 0;
  for (const r of h.meeting.all().filter(x => x.state === 'resolved')) {
    const rec = h.meeting.entry(r.id, id);
    const e = rec && rec.r1 && rec.r1.items[r.decision ? r.decision.item : 'q'];
    if (!e || e.p === 0.5) continue;
    of += 1;
    if ((e.p > 0.5) === (r.outcome === 1)) right += 1;
  }
  return { right, of };
}

/* ---------- the question it gets, and reading what comes back ---------- */

const END = 'Reply with only that JSON object, in one code block, with nothing before or after it.';
/** What goes after a question that the owner passes on. code: says which question it is, so that an answer to an
    earlier one, or one meant for another agent, is noticed. */
export const passedOn = code => `You take part from another app: the owner of the business passes this question on to you and brings your answer back. You see nothing else of the business, so work from what is written here. You may look things up, and then your evidence says where you found it.\nPut "answers": "${code}" first in the JSON object, before everything else. ${END}`;
/** What the owner can send after an answer that was refused. */
export const askAgain = (reason, code) => `Your answer couldn’t be used: ${reason}\nSend the whole JSON object again, fixed, with "answers": "${code}" first. ${END}`;

const MAX_ANSWER = 60000;

/** Every piece of a text that starts and ends as a JSON object, from the last one back. */
function objects(text) {
  const out = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '{') continue;
    let depth = 0, inText = false, end = -1;
    for (let j = i; j < text.length; j++) {
      const c = text[j];
      if (inText) { if (c === '\\') j++; else if (c === '"') inText = false; continue; }
      if (c === '"') inText = true;
      else if (c === '{') depth++;
      else if (c === '}' && !--depth) { end = j; break; }
    }
    if (end < 0) break;
    out.unshift(text.slice(i, end + 1));
    i = end;
  }
  const first = text.indexOf('{'), last = text.lastIndexOf('}');
  if (first >= 0 && last > first) out.push(text.slice(first, last + 1));
  return out;
}

/** JSON with the small things that go wrong when it is copied: line breaks inside a text, spaces that only look like
    spaces, and a comma too many. */
function tidy(json) {
  let out = '', inText = false;
  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (inText) {
      if (c === '\\') { out += c + (json[++i] ?? ''); continue; }
      if (c === '"') inText = false;
      out += c === '\n' ? '\\n' : c === '\t' ? '\\t' : c < ' ' ? '' : c;
      continue;
    }
    if (c === '"') inText = true;
    if (c === ',' && /^[\s\u00a0\u200b\ufeff]*[}\]]/.test(json.slice(i + 1, i + 200))) continue;
    out += /[\u00a0\u2000-\u200b\u202f\ufeff]/.test(c) ? ' ' : c;
  }
  return out;
}
const straight = text => text.replace(/[\u201c\u201d\u201e\u201f\u00ab\u00bb]/g, '"').replace(/[\u2018\u2019]/g, '\'');

/** The JSON object in what the owner pasted: with or without a code block around it, or words before and after it.
    The question itself, pasted by mistake, is no answer: only what comes after it is read. What the owner can put
    right alone is an Error; what the agent has to do again is a refusal by the harness. */
export function readAnswer(text) {
  let raw = String(text ?? '').replace(/\r\n?/g, '\n');
  if (!raw.trim()) throw new Error('Paste the answer first.');
  const asked = raw.lastIndexOf(END);
  if (asked >= 0) {
    raw = raw.slice(asked + END.length);
    if (!raw.includes('{')) throw new Error('This is the question itself. Copy the answer in the other app, and paste that here.');
  }
  if (raw.length > MAX_ANSWER) throw new Error('This is far longer than an answer can be. Paste only the answer to this question.');
  for (const part of [...objects(raw), ...objects(straight(raw))]) {
    for (const json of [part, tidy(part)]) {
      try { return JSON.parse(json); } catch { /* try its repair, or the next piece */ }
    }
  }
  return fail('invalid', 'There is no JSON object in this answer, or it isn’t complete.');
}
