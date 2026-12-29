/* The workflow: the steps the owner plugs together for the team, in the order the owner wants. A step is a
   building block. It works as soon as it is plugged in, wherever it is put, and taking one out leaves
   the others working. There are four types:
   - understand  what is really going on, with the techniques of Wicked Problems (understand.js);
   - test        an A/B test with real customers, decided by the owner's numbers (experiments.js);
   - growth      watches for people who come by themselves, beside the other steps (growth.js);
   - make        something the team makes together, like an offer or a marketing and sales funnel (made.js).
                 One of them, the leverage map, makes an idea with a test at no cost, which the owner tries
                 once before anything is built on it (leverage.js). Another, the pit stop, holds the plan
                 against what happened and advises the owner to go on, change the plan or stop (pitstop.js).
                 The business model comes with sums, which the harness does, and with what has to be true for
                 it to work (model.js). Taking a business apart is about whatever the owner names: somebody
                 else's business, an idea or a model (apart.js). The lowest hanging fruit lays small groups of
                 people side by side; the owner asks a few of each, and what they do decides which group the
                 team captures first (beachhead.js).
   A step of the last type is text, never code: a name, what to make, and the parts it must have. So an
   owner can make one in a minute and share it, and it can't do more than ask the team for a text.

   Some things aren't steps, so nobody can take them out and no step can change them: the plan (PvE) that
   everything serves, the meetings everything is decided in, what is at stake in every decision and what the
   owner can miss in all (stakes.js), the checks and the owner's yes before customers see a test, the budget,
   the stop button, and that only real-world data counts.

   The team goes through the steps from top to bottom, and each waits for the ones before it. Steps after
   the tests start once a test has ended; then the team starts again at the top, with what it learned. */
import { need, fail, clean, list, and, OWNER, SYSTEM } from './util.js';
import { ENDED } from './experiments.js';
import { LEVERAGE, PARTS } from './leverage.js';
import { MODEL, MODEL_PARTS } from './model.js';
import { APART, checkSubject, sameSubject, subjectName } from './apart.js';
import { BEACH, BEACH_PARTS, isWon } from './beachhead.js';
import { PIT_STOP, PIT_PARTS } from './pitstop.js';

export const REPEATS = { once: 'once', round: 'again after every test', week: 'every week' };
export const MAX_STEPS = 12;
export const MAX_PARTS = 8;
export const STEP_FORMAT = 'agent-harness/step@1';
export const WORKFLOW_FORMAT = 'agent-harness/workflow@1';
/** The part of a step that names no parts. */
export const ONE_PART = 'The text';

const make = (id, rank, group, name, what, task, parts, more = {}) => ({
  id, type: 'make', rank, group, name, what, task, parts, repeat: 'once', ask: false, seen: false, ...more,
});
/* What customers will read waits for the owner's yes, unless the owner turns that off. */
const shown = { ask: true, seen: true };

/** The steps that come with the harness. rank says where a step fits best: a new one goes before the first
    step with a higher rank, and the owner can move it from there. A step with needsTest has nothing to say
    before a test has ended, wherever it stands. */
export const LIBRARY = [
  make(LEVERAGE, 5, 'understand', 'The leverage map',
    'Finds a change people need that runs on what is there already, what it is worth to them, and a first test that costs nothing. You try it once before the team builds on it.',
    'Find one change that people need and that this business can make with leverage that exists already: energy, effort, attention, knowledge or capacity that is there anyway and costs nothing to use. Say what opportunity cost it saves, because that is the value it creates: what these people get back, and the best other thing they would do with it. Then write the smallest test that shows whether the change helps, which the owner can do once, soon, without spending any money. Somebody has to be able to see or measure the benefit before anybody buys anything. What it may cost later is listed apart from the test.',
    PARTS, { ask: true, sheet: true }),
  make('customers', 10, 'understand', 'Your customers',
    'Who they are, what they want to get done, and what holds them back.',
    'Work out who the customers of this business are, so that every later step speaks to real people and not to everyone. Start from the customer wishes in the plan, if it has any, and use what the numbers and earlier tests say. Look at it with their eyes: what they want to get done, and how they want to feel and be seen then; what bothers them about it, the worst first; and what they hope for. People don’t always do what they say: believe what they do. Say what is known and what is a guess, and for every guess how the owner can find out this week, for nothing: whom to ask, and what.',
    ['Who they are', 'What they want to get done', 'What holds them back', 'Where to find them', 'The words they use', 'What we still guess, and how to find out']),
  make(APART, 15, 'understand', 'Take a business apart',
    'Takes a business, an idea or a business model apart: what holds it up, what nobody would miss, and what you can use. You say which one.',
    'Take it apart the way you take a machine apart to learn from it. Describe the nine parts as they are, and not as the business tells about itself. Then take each part out, one at a time, and say what happens to the others. Say what it really changes for people, what does the work that was there already, how it earns, and what has to stay true for it to go on. What is left when everything loose is gone is what it comes down to. End with what this business can keep of it, has to change, and leaves out, with what is there already and within the plan. It is for learning how it works: its name, its texts and its pictures stay theirs.',
    MODEL_PARTS, { ask: true, apart: true }),
  { id: 'understand', type: 'understand', rank: 20, group: 'understand', name: 'Understand the problem',
    what: 'Finds out what is really going on before anything is tried, and which explanations are worth testing.' },
  make(MODEL, 25, 'make', 'The business model',
    'How it all fits together and earns money. The team drafts models that really differ, each with its sums, and you see what has to be true for the best one to work.',
    'Work out the business model: who it is for, what they get back, how it reaches them, what they pay for, what it runs on, what has to be done and what it costs. The nine parts have to fit each other. The plan leads: its price, its promises, its limits and its budget stay as they are. Make a model that differs from the one everybody thinks of first, so that the team can choose from several. Start with what is there already and costs nothing to use, and let customers pay for what comes later. Write each part in two or three concrete sentences. The sums hold the amounts, each with where it comes from, and an amount nobody knows stays open. Then say what has to be true for this model to work, what would sink it first, and how the owner can find that out this week, for nothing.',
    MODEL_PARTS, { ask: true, model: true }),
  make(BEACH, 28, 'sell', 'Lowest hanging fruit',
    'Finds the smallest group of people who all need the same thing and are easiest to capture now. You ask a few of them, for nothing, and what they do decides which group is your beachhead. You capture that one completely, and then the one next to it, over and over, until you are the only one.',
    'Find the minimum viable segment that this business can capture first: the smallest group of people who all need the same thing, and the easiest one to capture now. Lay a few groups side by side that really differ: people who exist, are together somewhere and tell each other, need this now, are hardly served by anybody, and can say yes and pay themselves. Rather too small than too big: a few dozen people who all need the same thing badly are worth more than a thin slice of a big market. Agree on one small first step that shows it hangs low, the same for every group, which the owner can ask people for this week without spending any money. Write what the owner says to them. Then say how the team captures the whole group that hangs lowest, who comes after them, and what waits until then. The plan leads: it says where the business goes, and this says who comes first.',
    BEACH_PARTS, { ask: true, beach: true }),
  make('offer', 30, 'make', 'The offer',
    'What people get, what it costs, and why they would say yes.',
    'Write the offer of this business the way a customer reads it. The price, the promises and the limits in the plan stay as they are.',
    ['What you get', 'Who it is for', 'What it costs', 'Why this one', 'If it isn’t for you'], shown),
  make('funnel', 40, 'sell', 'Marketing and sales funnel',
    'The way from never having heard of you to buying and coming back, with a number to watch at every stage.',
    'Design the marketing and sales funnel: how someone goes from never having heard of this business to paying, and to coming back. For every stage, say what people see, what they do next, and the one number that shows whether it works. Then name the weakest stage, because the next test should be about that one.',
    ['How people find you', 'What they see first', 'The first small step', 'How they decide to buy', 'After they buy', 'How they come back and tell others', 'The weakest stage, and what to test there']),
  make('pages', 50, 'make', 'The page',
    'The text of your page, ready to put online.',
    'Write the text of the one page this business needs most now, from top to bottom, ready to put online. Short sentences, concrete, and nothing that isn’t true.',
    ['Headline', 'First lines', 'How it works', 'What it costs', 'Questions people ask', 'The button'], shown),
  make('content', 60, 'sell', 'Content plan',
    'What to post or write this week, so that people find you without ads.',
    'Make the content plan for this week: what to post or write so that people find this business by themselves, without paying for ads. Write the posts themselves, ready to use, and say where and when each goes.',
    ['What this week is about', 'The posts, ready to use', 'Where and when', 'How we see that it works'], { ...shown, repeat: 'week' }),
  make('ads', 65, 'sell', 'Advertising plan',
    'Where to advertise, for how much a day, and when to stop.',
    'Make an advertising plan that stays within the budget in the plan: where to advertise and for whom, the ads themselves, how much a day, what a new customer may cost, and at which number to stop. Start small enough to learn from.',
    ['Where, and for whom', 'The ads', 'How much a day', 'What a new customer may cost', 'When to stop'], shown),
  make('service', 70, 'make', 'Customer service',
    'Answers to what customers ask, and what to do when something goes wrong.',
    'Write how this business helps its customers: the answers to what they ask most, what happens with a complaint or a refund, and when a person takes over. Where an AI answers, it says that it is an AI.',
    ['What they ask most, with answers', 'Complaints', 'Refunds and cancelling', 'When a person takes over'], shown),
  { id: 'test', type: 'test', rank: 80, group: 'learn', name: 'Test with real people',
    what: 'Shows versions to real people and lets your numbers decide which one wins. You say yes before it starts.' },
  make('lookback', 90, 'learn', 'Look back',
    'After every test: what worked, what didn’t, and what to do differently.',
    'Look back on the last test and on everything before it. What did the team expect, what do the numbers say, where was it wrong, and what does it do differently from now on? Only what the numbers show counts as learned.',
    ['What we expected', 'What the numbers say', 'Where we were wrong', 'What we do differently now', 'What to try next'], { repeat: 'round', needsTest: true }),
  make(PIT_STOP, 95, 'learn', 'Pit stop',
    'The team holds everything against your plan: what holds, what doesn’t, and what is still a guess. It advises you to go on, change the plan or stop. You decide.',
    'Hold the whole business against the plan before the team goes on. Look at three things. The business: what came in and went out, and what the tests showed. What was made, next to the plan: go through every requirement, goal and customer wish, and say what holds, what doesn’t, which wishes are still a guess and how to find out, and where one requirement works against another. If the team builds on a change from the leverage map, say what is known about what it is worth to people, and what is still a guess. The team: what went well in the meetings, and what got stuck. Then advise the owner to go on, to change the plan, or to stop. The harness worked out the facts from the owner’s numbers: use those and no others.',
    PIT_PARTS, { repeat: 'round', ask: true, review: true }),
  { id: 'growth', type: 'growth', rank: 100, group: 'learn', name: 'Watch for growth',
    what: 'Notices when more people come by themselves, finds out why, and puts more money towards it.' },
];
/** Where a step of the owner's own fits: just before the test. */
const OWN_RANK = 75;

/** Ready-made workflows, to start from or to switch to. was: the steps one had before. A business that has those
    keeps its steps and the name. */
export const SETS = [
  { id: 'test-and-learn', name: 'Test and learn', what: 'Understand what is going on, test the best idea with real people, learn from it, and go again.', steps: ['understand', 'test', 'growth'] },
  { id: 'zero', name: 'Start at zero cost', what: 'Find a change that runs on what is there already, try it once for nothing, and only then make the offer, find people without ads, and test.', steps: [LEVERAGE, 'offer', 'content', 'test', 'growth'] },
  { id: 'wishes-first', name: 'From wish to proof', what: 'Start from what customers want, prove it with real people, and hold everything against your plan at a pit stop after every test.', steps: ['customers', 'understand', 'offer', 'pages', 'test', PIT_STOP, 'growth'] },
  { id: 'new-business', name: 'New business', what: 'From an idea to a page that real people see: your customers, the offer, the page, and then tests.', steps: ['customers', 'offer', 'pages', 'test', 'growth'] },
  { id: 'funnel', name: 'Marketing and sales funnel', what: 'Find the smallest group with one and the same need, draw the whole way to a sale for them, test the weakest stage first, and look back after every test. Once that group is yours, the next one.', steps: [BEACH, 'funnel', 'understand', 'test', 'lookback', 'growth'], was: [['funnel', 'understand', 'test', 'lookback', 'growth']] },
  { id: 'beachhead-first', name: 'One small group first', what: 'Ask a few people in small groups. Capture the group that hangs lowest completely, with an offer and a page made for them. Then the one next to it, over and over, until you are the only one.', steps: [BEACH, 'offer', 'pages', 'test', PIT_STOP, 'growth'] },
  { id: 'content', name: 'Found without ads', what: 'Know your customers, make a content plan every week, and put more towards what grows by itself.', steps: ['customers', 'content', 'growth'] },
  { id: 'quick-tests', name: 'Quick tests', what: 'Straight from the plan to a test, and to the next one after that.', steps: ['test', 'growth'] },
  { id: 'take-apart', name: 'Learn from a business', what: 'Take a business apart that works already, see what holds it up, and make your own model of it with what you have. Then the offer, the page and tests, with a pit stop after every test.', steps: [APART, 'customers', MODEL, 'offer', 'pages', 'test', PIT_STOP, 'growth'] },
  { id: 'model-first', name: 'Business model first', what: 'Work out how it earns money before you build it, and check what has to be true. Then the offer, the page and tests, with a pit stop after every test.', steps: ['customers', MODEL, 'offer', 'pages', 'test', PIT_STOP, 'growth'] },
];

const idsOf = steps => steps.map(s => s.id).join(' ');
/* What the owner does before the team can go on. */
const TRIES = s => (s.side ? `${s.sheet ? 'tries the ideas' : 'shows the versions'} in ${s.trying}${s.sheet ? '' : ' to real people'}, and fills in ${s.sheet ? 'what was measured' : 'what they did'}` : s.beach ? `asks a few people of each group in ${s.trying}` : `tries ${s.trying} once`);
const builtIn = id => LIBRARY.find(s => s.id === id) || null;
/** The settings of a step that differ from how it comes, as the workflow keeps them. */
const settingsOf = (s, base) => ({
  ...(s.note ? { note: s.note } : {}),
  ...(s.repeat && s.repeat !== base.repeat ? { repeat: s.repeat } : {}),
  ...(s.ask != null && s.ask !== base.ask ? { ask: s.ask } : {}),
  ...(s.of ? { of: s.of } : {}),
});

/** A step of someone's own, checked: only text, a few choices, and nothing else. */
export function checkStep(raw) {
  need(raw && typeof raw === 'object' && !Array.isArray(raw), 'A step has a name, what the team makes in it, and the parts that must be in it.');
  const name = clean(raw.name, 60);
  need(name, 'Give the step a name.');
  const task = clean(raw.task, 1000);
  need(task, 'Say what the team should make in this step.');
  const parts = [...new Set(list(raw.parts).map(p => clean(p, 80)).filter(Boolean))];
  need(parts.length <= MAX_PARTS, `A step has at most ${MAX_PARTS} parts.`);
  const seen = raw.seen === true;
  const out = { name, what: clean(raw.what, 200), task, parts: parts.length ? parts : [ONE_PART], repeat: raw.repeat || 'once', ask: raw.ask == null ? seen : raw.ask === true, seen };
  need(out.repeat in REPEATS, `How often is one of: ${Object.keys(REPEATS).join(', ')}.`);
  return out;
}

/** Reads a step or a workflow someone shared, from its text or from the object in it. Nothing is plugged
    in yet: whoever reads it can look at all of it first. */
export function readShared(input) {
  const no = 'That isn’t a step or a workflow. Copy it again, from the first { to the last }.';
  let v = input;
  if (typeof input === 'string') {
    const text = input.trim().replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '');
    need(text, 'Paste a step or a workflow first.');
    need(text.length <= 40000, 'That is too long for a step or a workflow.');
    try { v = JSON.parse(text); } catch { fail('invalid', no); }
  }
  need(v && typeof v === 'object' && !Array.isArray(v), no);
  if (v.format === WORKFLOW_FORMAT) {
    const steps = list(v.steps);
    need(steps.length && steps.length <= MAX_STEPS, `A workflow has 1 to ${MAX_STEPS} steps.`);
    return { kind: 'workflow', name: clean(v.name, 60), steps: steps.map(readStep) };
  }
  need(v.format === STEP_FORMAT, no);
  return { kind: 'step', step: readStep(v) };
}

/** One step as it is shared or proposed: the id of one that comes with the harness, with the choices made
    for it, or a step of someone's own in full. */
export function readStep(v) {
  const id = typeof v === 'string' ? v : v && typeof v === 'object' ? v.step : null;
  if (id == null) return checkStep(v);
  const base = builtIn(id);
  need(base, `There is no step called "${clean(String(id), 40)}" here.`, 'not_found');
  const out = { step: base.id };
  if (typeof v === 'string' || base.type !== 'make') return out;
  if (v.repeat != null) {
    need(v.repeat in REPEATS, `How often is one of: ${Object.keys(REPEATS).join(', ')}.`);
    out.repeat = v.repeat;
  }
  if (v.ask != null) out.ask = v.ask === true;
  return out;
}

export class Workflow {
  constructor(h) { this.h = h; }

  /* ---- the steps there are ---- */

  /** A step by its id, as it comes: one from the harness, or one of the owner's own. */
  known(id) {
    const own = this.h.store.get('step', id);
    return builtIn(id) || (own && !own.gone ? { ...own, type: 'make', own: true, rank: OWN_RANK, group: 'own' } : null);
  }

  /** Every step that can be plugged in, and whether it is. */
  library() {
    const own = this.h.store.all('step').filter(s => !s.gone).map(s => this.known(s.id));
    return [...LIBRARY, ...own].map(s => ({ ...s, plugged: this.has(s.id) }));
  }

  /** The ready-made workflows, and which one this is. */
  sets() {
    const { set } = this.get();
    return SETS.map(({ was: _was, ...s }) => ({ ...s, steps: s.steps.map(builtIn), current: s.id === set }));
  }

  /* ---- the workflow now ---- */

  /** The steps as they are plugged in: order has the ones the team goes through, beside the ones that run
      next to them. Without a choice of the owner's, it is the first ready-made workflow. */
  get() {
    const saved = this.h.store.get('meta', 'workflow');
    let steps = saved ? saved.steps.map(({ id, ...settings }) => { const s = this.known(id); return s && { ...s, ...settings }; }).filter(Boolean) : [];
    if (!steps.some(s => s.type !== 'growth')) steps = SETS[0].steps.map(builtIn);
    const set = SETS.find(x => x.steps.join(' ') === idsOf(steps)), old = SETS.find(x => (x.was || []).some(y => y.join(' ') === idsOf(steps)));
    return {
      set: set ? set.id : null, name: set ? set.name : (saved && saved.name) || (old && old.name) || 'Your own workflow', by: saved ? saved.by : null,
      steps, order: steps.filter(s => s.type !== 'growth'), beside: steps.filter(s => s.type === 'growth'),
    };
  }

  /** A step that is plugged in, or null. */
  step(id) { return this.get().steps.find(s => s.id === id) || null; }

  has(id) { return !!this.step(id); }

  /* ---- the owner changes it ---- */

  /** Plugs a step in: one of the harness's or the owner's own by its id, or a new one in full. at is its
      place, from 1; without it, the step goes where it fits best. note, repeat and ask as in set. */
  plug(actor, what, { at, ...patch } = {}) {
    return this.change(actor, steps => {
      const s = this.take(what, OWNER);
      need(!steps.some(x => x.id === s.id), `“${this.known(s.id).name}” is in the workflow already.`, 'conflict');
      const { rank } = this.known(s.id);
      const place = at != null ? this.place(at, steps) : steps.findIndex(x => this.known(x.id).rank > rank);
      steps.splice(place < 0 ? steps.length : place, 0, s);
      if (Object.keys(patch).length) this.adjust(steps, s.id, patch);
      return { what: 'plugged', step: s.id, name: this.known(s.id).name };
    });
  }

  /** Takes a step out. The team stops a meeting on it and starts nothing new for it. What it made stays, and
      a test that runs goes on until it has its answer. */
  unplug(actor, id) {
    return this.change(actor, steps => {
      const i = this.at(id, steps);
      const { name } = this.known(id);
      steps.splice(i, 1);
      return { what: 'unplugged', step: id, name };
    });
  }

  /** Puts a step in another place, from 1. */
  move(actor, id, to) {
    return this.change(actor, steps => {
      const i = this.at(id, steps);
      const s = this.known(id);
      need(s.type !== 'growth', `“${s.name}” runs beside the other steps, so it has no place in the order.`, 'conflict');
      const [one] = steps.splice(i, 1);
      steps.splice(this.place(to, steps), 0, one);
      return { what: 'moved', step: id, name: s.name };
    });
  }

  /** Changes how a step is done: note (what the team should know), repeat and ask, and for the step that takes
      a business apart, of: which one. A step of the owner's own can change altogether. A meeting on a step that
      is about something else now starts again. */
  set(actor, id, patch = {}) {
    return this.change(actor, steps => {
      this.adjust(steps, id, patch);
      return { what: 'set', step: id, name: this.known(id).name };
    });
  }

  /** One step in the list gets other settings, checked. */
  adjust(steps, id, patch) {
    const i = this.at(id, steps);
    const base = this.known(id);
    need(base.own || !['name', 'what', 'task', 'parts', 'seen'].some(k => k in patch), `“${base.name}” comes with the harness: only what the team should know, how often, and whether it waits for you can change. For something else, make a step of your own.`, 'conflict');
    need(base.type === 'make' || !['repeat', 'ask'].some(k => k in patch), `“${base.name}” has no such choice.`, 'conflict');
    need(base.apart || patch.of == null, `“${base.name}” takes nothing apart: that is the step “${builtIn(APART).name}”.`, 'conflict');
    const now = { ...base, ...steps[i], ...patch };
    now.note = clean(now.note, 500);
    if (base.apart) {
      now.of = now.of ? checkSubject(now.of) : null;
      const { of: was = null } = steps[i], open = this.h.meeting.openOn('make', id);
      if (open && !(was || now.of ? sameSubject(was, now.of) : true)) this.h.meeting.void(SYSTEM, open.id, 'The owner wants something else taken apart, so the team starts again.', { changed: true });
    }
    if (base.type === 'make') {
      need(now.repeat in REPEATS, `How often is one of: ${Object.keys(REPEATS).join(', ')}.`);
      now.ask = now.ask === true;
    }
    if (base.own) {
      const next = checkStep(now);
      this.h.store.put('step', id, { ...this.h.store.get('step', id), ...next }, this.h.now());
      const open = this.h.meeting.openOn('make', id);
      if (open && ['name', 'task', 'parts'].some(k => JSON.stringify(next[k]) !== JSON.stringify(base[k]))) {
        this.h.meeting.void(SYSTEM, open.id, 'The owner changed this step, so the team starts it again.', { changed: true });
      }
    }
    steps[i] = { id, ...settingsOf(now, this.known(id)) };
  }

  /** Switches to a ready-made workflow, by its id, or to one someone shared, also as the text it was copied
      as. What the team should know about a step stays with it, and so does everything that was made. */
  use(actor, what) {
    return this.change(actor, steps => {
      const kept = new Map(steps.map(({ id, note, of }) => [id, { ...(note ? { note } : {}), ...(of ? { of } : {}) }]));
      const set = typeof what === 'string' ? SETS.find(s => s.id === what) : null;
      need(set || typeof what !== 'string' || what.includes('{'), `There is no ready-made workflow "${what}". There are: ${SETS.map(s => s.id).join(', ')}.`, 'not_found');
      const shared = set ? { kind: 'workflow', name: set.name, steps: set.steps } : readShared(what);
      need(shared.kind === 'workflow', 'That is one step, not a workflow: plug it in.', 'conflict');
      steps.splice(0, steps.length, ...shared.steps.map(s => this.take(s, OWNER)).map(s => ({ ...s, ...kept.get(s.id) })));
      return { what: 'replaced', step: '', name: shared.name || 'Your own workflow', rename: set ? '' : shared.name };
    });
  }

  /** Takes the last change back: the steps are as they were before it. A meeting that the change ended
      starts anew. Only one change can be taken back, and not what set changed. */
  undo(actor) {
    this.h.requireOwner(actor, 'Only the owner changes the workflow: it says how the team works.');
    return this.h.store.tx(() => {
      const { before: was } = this.h.store.get('meta', 'workflow') || {};
      need(was, 'There is no change to take back.', 'conflict');
      const before = this.get();
      this.h.store.put('meta', 'workflow', { ...was, at: this.h.now() }, this.h.now());
      this.settle(before);
      this.h.log(OWNER, 'workflow.changed', '', { what: 'undone', name: this.get().name });
      return this.get();
    });
  }

  /** Whether there is a change to take back. */
  canUndo() { return !!(this.h.store.get('meta', 'workflow') || {}).before; }

  /** Throws away a step of the owner's own that isn't plugged in. What it made stays. */
  forget(actor, id) {
    this.h.requireOwner(actor);
    const own = this.h.store.get('step', id);
    need(own && !own.gone, `There is no step of yours called "${id}".`, 'not_found');
    need(!this.has(id), `“${own.name}” is in the workflow: take it out first.`, 'conflict');
    this.h.store.put('step', id, { ...own, gone: true }, this.h.now());
    const { before, ...now } = this.h.store.get('meta', 'workflow') || {};
    if (before && before.steps.some(s => s.id === id)) this.h.store.put('meta', 'workflow', now, this.h.now());
    return { forgotten: id };
  }

  /** What Claude proposes together with the plan. The owner sees it and agrees to it with the plan, and it
      counts until the owner changes a step: from then on only the owner does. */
  propose(steps) {
    return this.h.store.tx(() => {
      const now = this.h.store.get('meta', 'workflow');
      if (now && now.by === OWNER) return this.get();
      const before = this.get(), was = (before.steps.find(s => s.apart) || {}).of;
      /* Which business to take apart is the owner's to say, so it comes along with the step, and stays. */
      const about = s => (s && s.step === APART && s.of ? checkSubject(s.of) : was);
      const taken = list(steps).map(s => { const x = this.take(readStep(s), SYSTEM); return x.id === APART && about(s) ? { ...x, of: about(s) } : x; });
      this.keep(taken.filter((s, i) => taken.findIndex(x => x.id === s.id) === i), SYSTEM);
      for (const s of this.h.store.all('step')) if (s.by === SYSTEM && !s.gone && !this.has(s.id)) this.h.store.put('step', s.id, { ...s, gone: true }, this.h.now());
      if (idsOf(before.steps) !== idsOf(this.get().steps)) this.h.log(SYSTEM, 'workflow.proposed', '', { steps: this.get().steps.map(s => s.name) });
      return this.get();
    });
  }

  /** One step as the workflow keeps it, from an id, a step in full, or the text of one someone shared. A new
      step of someone's own joins the owner's; the same one twice is one step. */
  take(what, by) {
    if (typeof what === 'string' && !what.includes('{')) {
      const s = this.known(what);
      need(s, `There is no step "${what}". There are: ${this.library().map(x => x.id).join(', ')}.`, 'not_found');
      return { id: s.id };
    }
    const s = typeof what === 'string' || (what && what.format) ? readShared(what).step : what && what.step ? readStep(what) : checkStep(what);
    need(s, 'That is a workflow, not one step: use it as a whole.', 'conflict');
    if (s.step) return { id: s.step, ...settingsOf(s, builtIn(s.step)) };
    const same = this.h.store.all('step').find(x => !x.gone && ['name', 'task', 'parts', 'seen'].every(k => JSON.stringify(x[k]) === JSON.stringify(s[k])));
    if (same) return { id: same.id, ...settingsOf(s, same) };
    const id = `own-${this.h.store.next('step')}`;
    this.h.store.insert('step', id, { id, ...s, by, createdAt: this.h.now() }, this.h.now());
    return { id };
  }

  at(id, steps) {
    const i = steps.findIndex(s => s.id === id);
    need(i >= 0, `"${id}" isn't in the workflow. The steps: ${steps.map(s => s.id).join(', ')}.`, 'not_found');
    return i;
  }

  /** A place in the order, from 1, as a place in the list. */
  place(to, steps) {
    const n = steps.filter(s => s.id !== 'growth').length;
    need(Number.isInteger(to) && to >= 1, 'A place is a whole number, from 1.');
    return Math.min(to - 1, n);
  }

  /** Every change of the owner's goes through here: made, checked as a whole, and carried through. */
  change(actor, fn) {
    this.h.requireOwner(actor, 'Only the owner changes the workflow: it says how the team works.');
    return this.h.store.tx(() => {
      const before = this.get();
      const steps = before.steps.map(s => ({ id: s.id, ...settingsOf(s, this.known(s.id)) }));
      const { name = '', by = SYSTEM } = this.h.store.get('meta', 'workflow') || {};
      const was = { name, by, steps: [...steps] };
      const { rename, ...done } = fn(steps);
      this.keep(steps, OWNER, rename, done.what === 'set' ? null : was);
      this.settle(before);
      this.h.log(OWNER, 'workflow.changed', done.step, { what: done.what, name: done.name });
      return this.get();
    });
  }

  /** Saves the steps, if they make a workflow. before: how they were, for undo. */
  keep(steps, by, name, before = null) {
    need(new Set(steps.map(s => s.id)).size === steps.length, 'A step can be in the workflow only once.');
    need(steps.length <= MAX_STEPS, `A workflow has at most ${MAX_STEPS} steps.`, 'conflict');
    need(steps.some(s => s.id !== 'growth'), 'Keep at least one step for the team to do. To stop the team for a while, pause everything.', 'conflict');
    const sorted = [...steps.filter(s => s.id !== 'growth'), ...steps.filter(s => s.id === 'growth')];
    const was = this.h.store.get('meta', 'workflow');
    this.h.store.put('meta', 'workflow', { name: name ?? (was && was.name) ?? '', steps: sorted, by, at: this.h.now(), ...(before ? { before } : {}) }, this.h.now());
  }

  /** Carries a change through: a meeting on a step that is gone stops, and steps that just came in start from
      now, not from everything that happened without them. */
  settle(before) {
    const had = id => before.steps.some(s => s.id === id);
    for (const r of this.h.meeting.deciding()) {
      if (r.state !== 'learn' && this.stepFor(r.work.kind, r.work.subject) === null) this.h.meeting.void(SYSTEM, r.id, 'The owner took this step out of the workflow.', { changed: true });
    }
    this.h.tries.letGo();
    if (had('growth') && !this.has('growth')) this.h.growth.unplugged();
    if (!had('growth') && this.has('growth')) this.h.growth.plugged();
    if (!had('understand') && this.has('understand')) this.h.understand.plugged();
  }

  /* ---- what the team does now ---- */

  /** How many tests have run and ended: every one closes a round, and the team starts at the top again. */
  rounds() { return this.h.store.all('experiment').filter(e => e.startedAt && ENDED.includes(e.status)).length; }

  /** The step a piece of work belongs to. null: its step isn't plugged in. undefined: work no step is about,
      like a change to the plan, spending, or a report on a task. */
  stepFor(kind, subject = '') {
    if (kind === 'make') return this.step(subject);
    if (kind === 'experiment' || kind === 'revision') return this.step('test');
    if (kind !== 'analysis') return undefined;
    const f = subject ? this.h.store.get('finding', subject) : null;
    return this.step('understand') || (f && f.kind === 'growth' ? this.step('growth') : null);
  }

  /** The steps in the order the team looks at them now, each with whether it has work: once a test has
      ended, first what comes after the tests, because that is about the test just done; then from the top. */
  queue() {
    const { order } = this.get();
    const t = order.findIndex(s => s.type === 'test');
    const rounds = this.rounds();
    const steps = t < 0 ? order : [...(rounds ? order.slice(t + 1) : []), ...order.slice(0, t + 1)];
    return steps.map(s => {
      if (s.type === 'make') return { ...s, ...this.h.made.state(s, rounds) };
      if (s.type === 'understand') return { ...s, due: !!this.h.understand.work() };
      return s;
    });
  }

  /** Whether the team may start on a piece of work now. The steps are the owner's: work whose step isn't
      plugged in isn't done, and what a step makes comes before the steps after it. */
  ready(kind, subject = '') {
    const s = this.stepFor(kind, subject);
    if (s === undefined) return;
    const steps = `The steps: ${and(this.get().steps.map(x => `“${x.name}”`))}.`;
    if (!s) {
      const missing = kind === 'make' ? this.known(subject) : builtIn(kind === 'analysis' ? 'understand' : 'test');
      need(missing, `There is no step "${subject}". ${steps}`, 'not_found');
      fail('conflict', `“${missing.name}” isn’t in the owner’s workflow now. ${steps}`);
    }
    if (kind !== 'make' && kind !== 'experiment') return;
    if (kind === 'make') need(s.type === 'make', `“${s.name}” isn’t a step the team makes something in.`);
    const queue = this.queue();
    const i = queue.findIndex(x => x.id === s.id);
    need(i >= 0, `“${s.name}” comes after the tests: it starts once a test has ended.`, 'conflict');
    if (kind === 'make') {
      need(!queue[i].waiting, s.review ? `“${s.name}” waits until the owner decides on ${queue[i].waiting}.` : `“${s.name}” waits for the owner’s yes, on ${queue[i].waiting}.`, 'conflict');
      need(!queue[i].trying, `“${s.name}” waits for the owner, who ${TRIES(queue[i])}.`, 'conflict');
      need(!queue[i].early, `“${s.name}” starts once a test has ended.`, 'conflict');
      need(queue[i].due, `“${s.name}” is done: ${queue[i].made || 'nothing more to make'}.${queue[i].next ? ` It is due again on ${queue[i].next}.` : ''}`, 'conflict');
    }
    const first = queue.slice(0, i).find(x => (x.type === 'make' ? x.due || x.waiting || x.trying : kind === 'make' && x.due));
    need(!first, first && `First comes “${first.name}”${first.waiting ? `: ${first.review ? `the owner decides on ${first.waiting}` : `${first.waiting} waits for the owner’s yes`}` : first.trying ? `: the owner ${TRIES(first)}` : ''}.`, 'conflict');
  }

  /** What the team does next, by the steps: { step, kind, subject, text }, or { step, wait, text } when it
      waits for the owner, for real numbers, or for a next time. An agent reads what to do and with which
      tool, the owner what the team does. */
  next(reader) {
    const on = (s, agent, owner) => `“${s.name}”: ${reader === OWNER ? owner : agent}`;
    const analysis = (s, { subject }) => ({ step: s.id, kind: 'analysis', subject, text: on(s,
      `${subject ? `answer ${subject} with an analysis` : 'draft an analysis'} (understand_save).`, `the team ${subject ? `answers ${subject} with an analysis` : 'drafts an analysis'}.`) });
    const queue = this.queue();
    const growing = queue.some(s => s.type === 'understand') ? null : this.has('growth') && this.h.understand.work({ growth: true });
    if (growing) return analysis(this.step('growth'), growing);
    for (const s of queue) {
      const yours = id => ({ step: s.id, wait: 'owner', text: s.review ? on(s, `the owner decides on ${id}.`, `decide on ${id}: go on, change the plan or stop.`) : on(s, `${id} waits for the owner’s yes.`, `${id} waits for your yes.`) });
      if (s.type === 'make') {
        if (s.waiting) return yours(s.waiting);
        if (s.trying && s.side) return { step: s.id, wait: 'owner', text: on(s, `the owner ${TRIES(s)}.`, s.sheet ? `try the ideas in ${s.trying}, each once, and fill in what you measured.` : `show the versions in ${s.trying} to real people, and fill in what they did.`) };
        if (s.trying && s.beach) return { step: s.id, wait: 'owner', text: on(s, `the owner asks a few people of each group in ${s.trying} and fills in what they did.`, `ask a few people of each group in ${s.trying}, and fill in what they did.`) };
        if (s.trying) return { step: s.id, wait: 'owner', text: on(s, `the owner tries ${s.trying} once and fills in what was measured.`, `try ${s.trying} once, and fill in what you measured.`) };
        if (s.due) {
          const back = s.why === 'sent_back' ? this.h.made.get(s.made).note : '', failed = s.why === 'failed', old = s.why === 'model', other = s.why === 'subject', won = s.why === 'won', tried = s.why === 'tried' ? this.h.tries.get(s.tried) : null, group = s.why === 'group' ? this.h.made.aimOf(s).name : '', needs = s.why === 'need' ? this.h.made.aimOf(s).name : '';
          return { step: s.id, kind: 'make', subject: s.id, text: on(s, `${s.model ? 'read business_model, and then ' : s.apart ? 'read take_apart, and then ' : s.beach ? 'read beachhead, and then ' : ''}draft your version (make_draft, step "${s.id}").${back ? ` The owner sent ${s.made} back: ${back}` : tried ? ` ${tried.end.note && tried.end.by === OWNER ? `The owner wants others than in ${tried.id}: ${tried.end.note}` : `Nothing came out of ${tried.id}: make others, with what it taught.`}` : failed ? ` ${s.beach ? `No group in ${s.made} hangs low: find others.` : `${s.made} was tried and dropped: find another idea.`}` : won ? ` The group in ${s.made} is captured completely: find who comes next to them.` : old ? ` ${s.made} goes with an earlier business model: make it fit the one in use now.` : group ? ` ${s.made} wasn’t made for “${group}”, the group the team captures now: make it for them.` : needs ? ` The owner found out since ${s.made} that “${needs}” need something else than the team thought: make it for what they do need.` : other ? ` It is about ${subjectName(s.of)} now, and ${s.made} isn’t.` : ''}`,
            back ? `the team makes it again. You sent ${s.made} back: ${back}` : tried ? `the team makes others${tried.end.note && tried.end.by === OWNER ? `. You asked for something else than ${tried.id}: ${tried.end.note}` : `, with what ${tried.id} taught it.`}` : failed ? (s.beach ? 'the team looks for other groups, because none of these hangs low.' : `the team looks for another idea, because ${s.made} didn’t hold.`) : won ? 'the team looks for the people next to the group that is yours now.' : old ? 'the team makes it again, because the business model changed.' : group ? `the team makes it again, for “${group}”.` : needs ? `the team makes it again, because “${needs}” need something else than it thought.` : s.apart ? `the team takes ${subjectName(s.of, { you: true })} apart.` : s.beach ? 'the team looks for the group that is easiest to capture.' : 'the team makes it.') };
        }
      } else if (s.type === 'understand') {
        const w = this.h.understand.work();
        if (w) return analysis(s, w);
      } else {
        const all = this.h.store.all('experiment');
        const has = status => all.find(e => status.includes(e.status));
        const live = has(['running', 'paused']), asked = has(['awaiting_approval']), draft = has(['draft']);
        if (asked) return yours(asked.id);
        if (live) return { step: s.id, wait: 'data', text: on(s, `${live.id} is ${live.status}, and the owner’s data decides it.`, `${live.id} is ${live.status}, and your data decides it.`) };
        if (draft) {
          const again = draft.blocked || draft.rejected;
          return { step: s.id, kind: 'launch', subject: draft.id, text: on(s, `launch ${draft.id} (experiment_launch)${again ? ', after a rewrite (experiment_revise)' : ''}.`, `the team ${again ? 'rewrites and ' : ''}launches ${draft.id}.`) };
        }
        return { step: s.id, kind: 'experiment', subject: '', text: on(s, 'draft the next test (experiment_design).', 'the team drafts the next test.') };
      }
    }
    const later = queue.filter(s => s.next).sort((a, b) => a.next.localeCompare(b.next))[0];
    return { step: null, wait: later ? 'time' : 'done', text: later ? `Every step is done. “${later.name}” is due again on ${later.next}.` : 'Every step is done.' };
  }

  /** The workflow for anyone to read: every step, where it is, and what comes next. */
  view(reader) {
    const w = this.get(), next = this.next(reader);
    /* A meeting that only still says what real people taught it, has decided. */
    const met = new Set(this.h.meeting.deciding().filter(r => r.state !== 'learn').map(r => (this.stepFor(r.work.kind, r.work.subject) || {}).id));
    const tests = this.h.store.all('experiment');
    const stateOf = s => {
      if (s.type === 'growth') return 'beside';
      if (met.has(s.id)) return 'now';
      if (s.type === 'make') {
        const m = this.h.made.state(s);
        return m.waiting ? 'waiting' : m.trying ? 'trying' : m.early ? 'later' : !m.due ? 'done' : next.step === s.id ? 'now' : 'later';
      }
      if (s.type === 'test' && tests.some(e => e.status === 'awaiting_approval')) return 'waiting';
      if (s.type === 'test' && tests.some(e => ['running', 'paused'].includes(e.status))) return 'running';
      if (next.step === s.id) return 'now';
      return s.type === 'understand' && !this.h.understand.work() ? 'done' : 'later';
    };
    return {
      name: w.name,
      steps: w.steps.map(s => {
        /* Once the plan says what the owner can miss, what can be lost with something says who decides on it. */
        const last = s.type === 'make' ? this.h.made.onFrom(s) : null, on = s.type === 'make' && this.h.tries.on(s.id), staked = s.type === 'make' && this.h.meeting.staked('make', s.id);
        return {
          step: s.id, name: s.name, state: stateOf(s), what: this.about(s),
          ...(s.type === 'make' ? { parts: s.parts, repeat: s.beach ? 'Again once a group is captured' : REPEATS[s.repeat], ...(staked ? { decides: `With little to lose real people decide, and with much ${reader === OWNER ? 'you do' : 'the owner does'}` } : { waitsForOwner: s.ask }), customersReadIt: s.seen } : {}), ...(on ? { tries: on.id } : {}),
          ...(s.apart ? { takesApart: subjectName(s.of, { you: reader === OWNER }) } : {}), ...(s.note ? { ownerSays: s.note } : {}), ...(last ? { made: { id: last.id, title: last.title, status: last.status, ...(last.review ? { review: last.review.advice } : {}), ...(last.decision ? { decision: { what: last.decision.what, by: last.decision.by } } : {}), ...(last.focus ? { group: last.beach.groups[last.focus.n].name, won: isWon(last), ...(last.alone ? { alone: true } : {}) } : {}) } } : {}),
        };
      }),
      next: next.text,
    };
  }

  /** What a step does, in a sentence or two. Once the plan says what the owner can miss, only a test with much to lose waits
      for their yes. */
  about(s) {
    return s.type === 'test' && this.h.meeting.staked('experiment', '') ? 'Shows versions to real people and lets your numbers decide which one wins. With little to lose nobody has to judge it first, and with much you say yes before it starts.' : s.what || s.task;
  }

  /* ---- sharing ---- */

  /** A step or the whole workflow, to give to someone else. What the owner told the team about a step stays
      out, and so does which business it takes apart: that is about this business. */
  share(id) {
    const one = s => {
      if (!s.own) return { step: s.id, ...(({ note: _note, of: _of, ...rest }) => rest)(settingsOf(s, builtIn(s.id))) };
      return { name: s.name, ...(s.what ? { what: s.what } : {}), task: s.task, parts: s.parts, repeat: s.repeat, ask: s.ask, seen: s.seen };
    };
    if (id) {
      const s = this.step(id) || this.known(id);
      need(s, `There is no step "${id}".`, 'not_found');
      return { format: STEP_FORMAT, ...one(s) };
    }
    const w = this.get();
    return { format: WORKFLOW_FORMAT, name: w.name, steps: w.steps.map(one).map(s => (Object.keys(s).length === 1 ? s.step : s)) };
  }
}
