/* The example business in the version for feedback: a meal planner that nobody has, from its idea to the day nobody is
   left who needs it and goes somewhere else. The harness really runs it, in the page, so that every screen is the
   real one. Only what the agents say is made up beforehand: a stand-in answers in the place of Claude. That costs
   nothing, and a business of months is there in a second. Nothing of it is saved. */
import { Harness, OWNER } from '../../src/harness.js';
import { MemoryStore } from '../../src/store-memory.js';
import { agree, interviewTurn, run, shownToAll, startBusiness, takeApart, findIdeas, todo } from '../agents.js';
import { openDays, saveDay, typeIn } from '../numbers.js';
import { addOutside } from '../outside.js';
import { localDay } from '../words.js';
import { fakeClaude } from '../../test/fake-claude.js';
import { BOXES } from '../../test/boxful.js';

const DAY = 86400000;
export const IDEA = 'A weekly meal-planning app for busy families. A free trial, then €6 a month.';
export const ANSWER = 'Busy families who cook at home. 14 days free, then €6 a month.';
/** The steps of the example: everything the harness has, once. */
export const STEPS = ['apart', 'leverage', 'model', 'beachhead', 'offer', 'understand', 'test', 'pitstop', 'growth'];

/* ---------- what the agents say ---------- */

/* What a lens on the problem showed, in words that somebody can judge. The stand-in of the tests says the same about
   each of them. */
const SEEN = {
  lindy: 'Families have planned meals on paper for as long as there are shops. The habit is old; only the app is new.',
  selection: 'We only hear from families who stayed. The ones who left in the first week never said why.',
  crowds: 'Parents copy what other parents at school do, so the first ten families count for more than the next hundred.',
  minority: 'One picky eater decides what the whole family plans.',
  daoist: 'The more the app asks, the less people plan. A week that is there already asks for nothing.',
  extraction: 'A price that shows up late feels like a trick, even when it was in the small print.',
  tacit: 'Parents know what their children eat, but nobody has ever written it down.',
  bottlenecks: 'Everything waits for the first plan. Until that is there, nothing else in the app is worth anything.',
  leverage: 'The shop, the kitchen and the shopping list are there already. Only the deciding takes time.',
};

/** What the stand-in answers in the example. It makes the reply in the talk about the plan sound as it does with Claude. */
export function answers() {
  const fake = fakeClaude({ steps: STEPS, pit: 'change' });
  const more = v => {
    if (v && v.lenses) return { ...v, lenses: Object.fromEntries(Object.entries(v.lenses).map(([id, x]) => [id, { ...x, finding: SEEN[id] || x.finding }])) };
    if (v && v.ready && v.pve) return { ...v, reply: 'This is the plan I made of it. Marketing stays honest, at most 5 in 100 people want their money back, and ads cost at most €150 a day. Is anything missing, or different from what you meant?' };
    return v;
  };
  const ask = async input => more(await fake(input));
  ask.search = input => fake.search(input);
  ask.canSearch = async () => true;
  return ask;
}

/** The stand-in as the page knows Claude: it answers in pieces, takes its time and can be stopped. ms: how long an
    answer takes; waits: whether it holds on for now. */
export function standIn(ask, { ms, waits = () => false }) {
  const say = async (input, o = {}, reply = ask) => {
    const value = await reply(input), text = JSON.stringify(value);
    for (let i = 1; i <= 6; i++) {
      do {
        await new Promise(r => setTimeout(r, ms / 6));
        if (o.signal?.aborted) throw { code: 'cancelled', message: 'Stopped.' };
      } while (waits());
      o.onText?.({ text: text.slice(0, Math.ceil((text.length * i) / 6)), delta: '' });
    }
    return value;
  };
  const sample = async (input, o = {}) => {
    const { text, sources = [] } = o.webSearch ? await say(input, o, ask.search) : { text: JSON.stringify(await say(input, o)) };
    return { text, sources, truncated: false };
  };
  sample.json = say;
  sample.limits = async () => ({ webSearch: { maxSearches: 5 } });
  return sample;
}

/* ---------- its story ---------- */

/* The numbers go up and down like real ones: so many more or fewer than usual on a day. */
const WAVES = [0, 3, -2, 4, 1, -3, 2, -1, 5, -4, 2, 0, 3, -2];
const wave = day => WAVES[day % WAVES.length];

/* A moment in between, so that the page goes on reacting while the next stage is made ready. */
const breath = () => new Promise(r => setTimeout(r));

/** The owner fills in some days: what came in, for each version while a test runs, and how many people came by
    themselves. from: how many days were filled in before these. */
async function fillIn(h, days, test, people, from = 0) {
  for (const [n, day] of days.entries()) {
    const i = from + n;
    const values = { 'rest||cost': '1,20' }, trials = { A: 50 + wave(i), B: 50 - wave(i) }, paid = { A: 4 + (i % 5 === 2 ? 1 : 0), B: 7 + (i % 3 === 1 ? 1 : 0) - (i % 7 === 5 ? 2 : 0) };
    if (test) {
      for (const v of ['A', 'B']) {
        const back = i % 9 === 4 && v === 'B' ? 1 : 0;
        Object.assign(values, { [`${test}|${v}|trial`]: `${trials[v]}`, [`${test}|${v}|paid`]: `${paid[v]}`, [`${test}|${v}|refunds`]: `${back}`, [`${test}|${v}|@in`]: `${paid[v] * 6}`, [`${test}|${v}|@back`]: `${back * 6}` });
      }
    } else Object.assign(values, { 'rest||payment': `${(5 + (i % 4)) * 6}`, 'rest||refund': i % 11 === 6 ? '6' : '0' });
    values['from|direct|new_people'] = `${people(i)}`;
    saveDay(h, day, values);
    await breath();
  }
}

/* How many people came by themselves on a day, before the business grew and after. */
const few = i => 6 + (i % 3);
const many = i => 16 + wave(i);

const first = (h, kind) => todo(h).find(x => x.kind === kind);
const yes = (h, kind) => { const x = first(h, kind); h.approvals.decide(OWNER, kind === 'approval' ? x.id : h.approvals.list({ status: 'pending' }).find(a => a.subject === x.id).id, 'approve'); };

/** What people did when the owner asked them, group by group. Before that the owner asked the first ones how it goes now,
    and one of the things the team thought turned out not to be so. */
function theyDid(h) {
  const { id } = first(h, 'ask');
  h.made.needs(OWNER, id, 0, 'job', { known: 'heard', said: 'It has to be on the table at six, or nobody eats before practice.' });
  h.made.needs(OWNER, id, 0, 'pain-1', { known: 'heard', said: 'Every day at three I stand here, and I have no idea.' });
  h.made.needs(OWNER, id, 0, 'gain-2', { known: 'wrong', said: 'They like it when somebody asks.' });
  h.made.asked(OWNER, id, { 0: { asked: 10, yes: 5, note: 'They want to see one week before they pay.' }, 1: { asked: 10, yes: 3, note: 'I had to ask at the desk first.' }, 2: { asked: 10, yes: 1 } });
}
/* The first group of forty people, week after week: how many the owner asked, how many did it and how many pay. They
   try it for two weeks, and then they pay every four. */
const COUNTS = [[10, 5, 0], [14, 7, 0], [16, 8, 2], [18, 9, 3], [20, 10, 5], [22, 12, 7], [24, 14, 9], [27, 17, 12], [30, 21, 15], [34, 25, 20], [38, 30, 27]], MONTH = 4, PRICE = 6;
/* What the owner sees them do from that week on: first it fits them, then new ones come by themselves, and then one
   brings the next. After ten weeks everybody there who needs it comes to this business. */
const SEES = { 2: { same: 'some' }, 3: { same: 'yes', back: 'some' }, 4: { back: 'yes', come: 'no' }, 5: { come: 'some' }, 7: { come: 'yes', tell: 'no' }, 8: { tell: 'some' }, 10: { tell: 'yes', whole: 'yes' } };
const HALF = { same: 'yes', back: 'yes', come: 'some' }, ALL = { same: 'yes', back: 'yes', come: 'yes', tell: 'yes', whole: 'yes' };
/** The owner fills in, as every week, what they see that group do. */
function countAgain(h, week) {
  const { id, group } = h.made.beachNow(), [asked, yes, paid] = COUNTS[week], times = COUNTS.filter((_, i) => i <= week && (week - i) % MONTH === 0).reduce((a, [, , n]) => a + n, 0);
  h.made.asked(OWNER, id, { [group.n]: { asked, yes, paid, in: times * PRICE, out: 2 * week, seen: SEES[week] || {} } });
}
/** And of the next ones, that go faster because one group tells the other: halfway, and when they are captured. */
function sees(h, seen, asked, yes, paid) {
  const { id, group } = h.made.beachNow();
  h.made.asked(OWNER, id, { [group.n]: { asked, yes, paid, in: paid * PRICE, out: 12, seen } });
}
/** The days go by until so many are left, and the owner fills in each of them. each: what else happens on a day, by
    its number. */
async function live({ h, wait, left }, until, people, each = () => {}) {
  for (let day = 0; left() > until + 0.5; day++) { wait(1); await fillIn(h, [localDay(h.now())], null, people(), day); each(day); }
}

/* Each point goes on from the one before it, or from the one it names. x: { h, ask, wait(days), left() }: left is how
   many days there are until today, where the story ends. */
const STORY = {
  asked: async ({ h, ask }) => { startBusiness(h, IDEA); await interviewTurn(h, ask, ''); },
  planned: async ({ h, ask }) => { await interviewTurn(h, ask, ANSWER); },
  agreed: async ({ h }) => { agree(h); h.workflow.set(OWNER, 'apart', { of: { kind: BOXES.kind, text: BOXES.text, site: BOXES.site, look: true } }); },
  taken: async ({ h, ask }) => { await run(h, ask); },
  free: async ({ h, ask, wait }) => { wait(1); yes(h, 'made'); await run(h, ask); },
  trying: async ({ h, wait }) => { wait(0.2); yes(h, 'made'); },
  model: async ({ h, ask, wait }) => { wait(2); h.made.tried(OWNER, first(h, 'try').id, { before: 40, after: 30, minutes: 55, note: 'I walked past the milk once instead of three times.' }); await run(h, ask); },
  groups: async ({ h, ask, wait }) => { wait(1); yes(h, 'made'); await run(h, ask); },
  asking: async ({ h, wait }) => { wait(0.2); yes(h, 'made'); },
  made: async ({ h, ask, wait }) => { wait(3); theyDid(h); await run(h, ask); },
  sources: async ({ h, ask, wait }) => { wait(1); yes(h, 'made'); await run(h, ask); },
  yes: async ({ h, ask }) => { typeIn(h); await run(h, ask); },
  running: async ({ h, wait }) => {
    wait(1);
    for (const t of h.tasks.list({ status: 'open' })) h.tasks.complete(OWNER, t.id, { checks: t.serves.map(ref => ({ ref, result: 'pass', checkedBy: 'person', evidence: 'Two families went through it on their own phones.' })), note: 'Two families tried it.' });
    yes(h, 'approval'); wait(12); await fillIn(h, openDays(h).slice(0, -1), 'exp-1', few); countAgain(h, 2);
  },
  result: async ({ h, ask, wait }) => {
    for (let i = 0; i < 20 && h.experiments.get('exp-1').status === 'running'; i++) { await fillIn(h, openDays(h), 'exp-1', few, 12 + i); wait(1); }
    countAgain(h, 3);
    await run(h, ask);
  },
  pitstop: async ({ h, ask }) => { shownToAll(h, 'exp-1'); await run(h, ask); },
  after: async ({ h, wait }) => { wait(1); h.made.decide(OWNER, first(h, 'pitstop').id, { what: 'change' }); },
  /* More people come by themselves in its last three weeks: two whole ones, whatever day of the week it is today. */
  growth: async x => live(x, REST, () => (x.left() < REST + 21 ? many : few), day => { if (day % 7 === 6) countAgain(x.h, 4 + Math.floor(day / 7)); }),
  /* The first group is captured, and then the ones next to it, one after the other, until nobody is left. */
  captured: async x => { await live(x, REST - 3, () => many); countAgain(x.h, 10); },
  next: async ({ h, ask }) => { await run(h, ask); },
  only: async x => {
    const { h, wait } = x;
    wait(0.2); yes(h, 'made');
    await live(x, 40, () => many);
    h.made.asked(OWNER, first(h, 'ask').id, { 0: { asked: 10, yes: 7, note: 'The parents at the other school told me.' }, 1: { asked: 10, yes: 4 } });
    await live(x, 28, () => many);
    sees(h, HALF, 60, 45, 34);
    await live(x, 16, () => many);
    sees(h, ALL, 150, 128, 112);
    h.made.pick(OWNER, h.made.beachNow().id, 1);
    await live(x, 8, () => many);
    sees(h, HALF, 18, 14, 11);
    await live(x, 0, () => many);
    sees(h, ALL, 28, 25, 24);
    h.made.alone(OWNER, h.made.beachNow().id);
  },
  /* A week after the owner decided how to go on, the first group is to be counted again: beside the story too. */
  counting: { from: 'after', then: async ({ h, wait }) => { wait(7); } },
  /* The first group is known, and the team doesn't work on it yet. */
  landed: { from: 'asking', then: async ({ h, wait }) => { wait(3); theyDid(h); } },
  /* An agent from outside joins, and its question waits: beside the story, not in it. */
  guest: { from: 'asking', then: async ({ h, ask, wait }) => { wait(3); theyDid(h); addOutside(h, { name: 'Max', how: 'hand', app: 'ChatGPT' }); await run(h, ask); } },
};
export const POINTS = Object.keys(STORY);
/* How many days ago the story began, and how many are left once it grows. */
const LONG = 121, REST = 46;

export class Example {
  constructor({ today = new Date(), ask = answers() } = {}) {
    const slow = fn => async input => { await breath(); return fn(input); };
    this.ask = Object.assign(slow(ask), { search: slow(ask.search), canSearch: ask.canSearch });
    /* It goes from noon to noon, so that no day is left out or comes twice when the clocks change. */
    this.today = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12).getTime();
    this.begin = this.today - LONG * DAY;
    this.kept = new Map();
  }

  /** The business as it is at a point of its story: a store of its own every time, and the clock that belongs to it. */
  async at(point) {
    const { text, time } = await this.reach(point);
    return { store: MemoryStore.load(JSON.parse(text)), now: () => new Date(time).toISOString() };
  }

  /** The way to a point goes past every point before it, and each is passed only once. */
  reach(point) {
    if (!this.kept.has(point)) this.kept.set(point, this.go(point));
    return this.kept.get(point);
  }

  async go(point) {
    const i = POINTS.indexOf(point), tale = STORY[point], from = tale.from || (i > 0 ? POINTS[i - 1] : '');
    const was = from ? await this.reach(from) : null;
    let time = was ? was.time : this.begin;
    const h = new Harness({ store: was ? MemoryStore.load(JSON.parse(was.text)) : new MemoryStore(), now: () => new Date(time).toISOString() });
    await (tale.then || tale)({ h, ask: this.ask, wait: days => { time += days * DAY; h.tick(); }, left: () => (this.today - time) / DAY });
    return { text: JSON.stringify(h.store.dump()), time };
  }

  /** Ideas from the leverage map, and a business taken apart: what the start page can show before there is a business. */
  async ideas() { return findIdeas(this.ask, { picks: ['sequence'], words: '', seen: [] }); }

  async pieces() { return { id: 'a-example', at: new Date(this.begin).toISOString(), ...(await takeApart(this.ask, { kind: BOXES.kind, text: BOXES.text, site: BOXES.site, more: '', look: true })) }; }
}
