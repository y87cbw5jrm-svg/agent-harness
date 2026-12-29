/* Meetings, for agents, the way the Meeting app runs them. No agent owns a piece of work: whatever the
   team does, it decides in a meeting of all its agents, and the work that comes out belongs to the team.
   1. Draft (the app's Ask): every agent seals its own draft of the work in private, or passes. Nothing
      opens until everyone has sealed.
   2. Sort: the drafts open together, without names, in random order. Identical drafts merge.
   3. Pick: every agent has 3 votes, sealed until everyone has voted. The draft with the most votes is
      on the agenda; one more is drawn at random from the rest, so an awkward draft can't simply be
      outvoted. With one draft there is nothing to vote on.
   4. Estimate (round 1): for each draft on the agenda, every agent seals the chance that it works,
      with a one-line reason and its evidence.
   5. Reveal: every estimate opens at once, without names: the spread, every reason with its evidence,
      the strongest minority argument and the team's record on questions like it.
   6. Talk: every agent says what it found, about the gap and not the average. Remarks carry no names
      either.
   7. Re-estimate (round 2): every agent seals again and says what moved it most. The team's answer is
      the median of round 2.
   8. The team goes ahead with the draft on the agenda it gives the better chance (the one with the most
      votes when the two are level), if the chance is high enough for that kind of work. The forecast is
      scored with a Brier score once reality answers it. Scores build each agent's own record, which
      only it and the owner see, and the team's record, which decides what the team may do without the
      owner (autonomy.js).
   A plain round asks one forecast question, so it starts at round 1. The owner's own work needs no
   meeting.

   What is at stake says how it goes on after the drafts (stakes.js), once the plan says what the owner can miss.
   Every draft then says what can be lost with it, and there is a stage more:
   - Danger: before anybody votes, every agent looks at every draft and names what could go badly wrong. One who
     sees a danger is enough to hold a draft back.
   - Small stakes: the drafts run side by side with real people, and what they do decides (tries.js, and quick tests
     in experiments.js). Nobody votes on them or guesses their chances. Once it is over, every agent says what it
     taught them, sealed until all have.
   - High stakes: only when nothing small is left does the team judge, as in 3 to 7. The draft with the least that can
     go wrong comes first, and only then the better chance. The owner decides on it, whatever the team's level is,
     because the loss is the owner's.

   An agent that comes by only now and then can do its part in fewer visits: an estimate for every draft
   along with its votes, and its second estimate along with what it says in the talk. */
import { need, fail, clean, list, and, OWNER, SYSTEM, TEAM, randomHex, randomInt, HarnessError } from './util.js';
import { brier, median, mean } from './stats.js';
import { ENDED } from './experiments.js';
import { LEVERAGE } from './leverage.js';
import { PIT_STOP } from './pitstop.js';
import { BEACH } from './beachhead.js';
import { HOURS, STAKES_ASK, careful, checkDangers, checkStakes, weigh, whyText } from './stakes.js';

export const EVIDENCE_KINDS = { data: 'Data or result', past: 'Past outcome', doc: 'Document', exp: 'Experience only' };
export const WORK = {
  analysis: 'analysis', experiment: 'test design', revision: 'rewrite of a test',
  proposal: 'PvE change', spend: 'spending', task: 'task report', make: 'version of what the step makes',
};
export const STAGES = {
  draft: 'Draft', danger: 'Look for danger', vote: 'Pick', round1: 'Estimate', talk: 'Talk', round2: 'Re-estimate',
  trying: 'With real people', learn: 'What it taught',
  answered: 'Waiting for the answer', resolved: 'Scored', closed: 'Decided', void: 'Cancelled',
};
export const VOTES = 3;
export const MAX_REMARKS = 3;
/** The stages at which a meeting waits for its agents, in order. */
export const SEALING = ['draft', 'danger', 'vote', 'round1', 'talk', 'round2', 'learn'];
const OPEN = new Set([...SEALING, 'trying', 'answered']);
const RANK = { data: 4, past: 3, doc: 2, exp: 1 };
const VERSION = 2;

const token = () => randomHex(4);
const pctOf = p => Math.round(p * 1000) / 10;
const pct = p => `${pctOf(p)}%`;

function asProbability(value, what = 'the probability') {
  need(typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100,
    `Give ${what} as a number from 0 to 100.`);
  return Math.round(value * 10) / 1000;
}

function asEvidence(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = String(raw.kind || '');
  need(kind in EVIDENCE_KINDS, `Evidence kind is one of: ${Object.keys(EVIDENCE_KINDS).join(', ')}.`);
  return { kind, source: clean(raw.source, 120), quote: clean(raw.quote, 300) };
}

/** The same text for the same draft, whatever the order of its keys or its spacing: identical drafts merge, also when
    their agents don't see the same at stake. */
function fingerprint({ stakes: _stakes, ...value }) {
  const norm = v => (Array.isArray(v) ? v.map(norm)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, norm(v[k])]))
      : typeof v === 'string' ? v.toLowerCase().replace(/\s+/g, ' ').trim() : v);
  return JSON.stringify(norm(value));
}

export class Meeting {
  constructor(h) {
    this.h = h;
    this.kinds = {};
  }

  /** How a kind of work takes part. question(subject, stakes) gives { question, context, facts }: what the meeting
      decides; stakes: whether what is at stake says how. check(input, subject) gives a draft, cleaned, or throws; summary(draft) a line about it;
      forecast(draft) what round 1 estimates for it ("The chance that …"); adopt(draft, round) makes it
      the team's work and gives { kind, id, note }; link(work, draft) how its forecast resolves, if
      reality answers it by itself; floor is the chance it needs to go ahead, if any. stakes(subject, draft):
      nothing when this kind of work has no stakes, or else what the harness knows about them by itself, as in
      checkStakes and weigh, with fund: the money of the business's own it comes from. high(draft) throws when
      a draft with high stakes isn't good enough to judge. tries(round, small, aside) runs the small ones side
      by side, when that isn't how tries.js does it. */
  on(kind, handler) { this.kinds[kind] = handler; }

  get(id) {
    const round = this.h.store.get('round', id);
    need(round, `There is no meeting "${id}".`, 'not_found');
    return round.v === VERSION ? round : legacy(round);
  }

  all() { return this.h.store.all('round').map(r => (r.v === VERSION ? r : legacy(r))); }

  /** Every agent's private record in a meeting: what it sealed at each stage. Only the agent and the
      harness read it; everything else the meeting shows carries no names. */
  entries(roundId) { return this.h.store.all('estimate').filter(e => e.round === roundId && e.v === VERSION); }

  entry(roundId, agent) {
    const e = this.h.store.get('estimate', `${roundId}:${agent}`);
    return e && e.v === VERSION ? e : null;
  }

  saveEntry(e) { this.h.store.put('estimate', `${e.round}:${e.agent}`, e, this.h.now()); }

  save(round) { this.h.store.put('round', round.id, round, this.h.now()); }

  /** The meeting deciding something now, if one is. */
  openOn(kind, subject = '') {
    const r = this.busyOn(kind, subject);
    return r && r.state !== 'learn' ? r : null;
  }

  /** The same, or the one in which the agents still say what it taught them. */
  busyOn(kind, subject = '') {
    return this.all().find(r => r.work && r.work.kind === kind && r.work.subject === (subject || '') && SEALING.includes(r.state)) || null;
  }

  /** Every meeting that is deciding on a piece of work now. */
  deciding() { return this.all().filter(r => r.work && SEALING.includes(r.state)); }

  /** The last meeting on a decision, cancelled ones left out. */
  about(kind, subject = '') {
    let found = null;
    for (const r of this.all()) if (r.work && r.work.kind === kind && r.work.subject === (subject || '') && r.state !== 'void') found = r;
    return found;
  }

  /** The meeting whose decision made a piece of work. */
  madeIt(kind, id) {
    let found = null;
    for (const r of this.all()) if (r.decision && r.decision.work && r.decision.work.kind === kind && r.decision.work.id === id) found = r;
    return found;
  }

  /** The open forecast on an experiment's outcome, if there is one. Each outcome is scored once. */
  forecastOn(experiment) {
    return this.all().find(r => r.link && r.link.experiment === experiment && OPEN.has(r.state)) || null;
  }

  /** The open forecast on an analysis: will the first test from it find a winner? */
  forecastOnAnalysis(analysis) {
    return this.all().find(r => r.link && r.link.analysis === analysis && OPEN.has(r.state)) || null;
  }

  /** Every open forecast an experiment answers when it ends. */
  linked(experiment) { return this.linkedTo('experiment', experiment); }

  /** Every open forecast that something answers: an experiment, an analysis, the owner's answer on a
      proposal. */
  linkedTo(key, id) {
    return this.all().filter(r => r.link && r.link[key] === id && OPEN.has(r.state));
  }

  /** Who the meeting waits for at its current stage: invited agents, still active, who haven't sealed and
      aren't excused. Everyone may see who has sealed, never what. */
  waitingOn(round) {
    if (!SEALING.includes(round.state)) return [];
    const active = new Set(this.h.activeAgents().map(a => a.id));
    const recs = new Map(this.entries(round.id).map(e => [e.agent, e]));
    const out = new Set(round.excused || []);
    return round.invited.filter(a => active.has(a) && !out.has(a) && !sealed(round.state, recs.get(a)));
  }

  /** An agent that takes a seat joins the meetings that are still at their drafts: nothing is open there
      yet. In the others it would have seen less than everyone else, so there it waits for the next one. */
  join(agentId) {
    for (const round of this.all()) {
      if (round.state !== 'draft' || round.invited.includes(agentId)) continue;
      round.invited = [...round.invited, agentId];
      this.save(round);
      this.h.log(SYSTEM, 'meeting.joined', round.id, { agent: agentId });
    }
  }

  mayTakePart(round, actor) {
    need(round.invited.includes(actor), `You weren’t invited to ${round.id}: it opened before you joined. You take part in the next meeting.`, 'forbidden');
  }

  blank(roundId, agent) { return { v: VERSION, round: roundId, agent }; }

  insert(actor, { question, context, work, items, link, state, stakes = false }) {
    const invited = this.h.activeAgents().map(a => a.id);
    need(invited.length, 'There are no active agents to hold a meeting.', 'conflict');
    const id = `round-${this.h.store.next('round')}`;
    const round = {
      v: VERSION, id, question, context: clean(context, 6000), openedAt: this.h.now(), stageAt: this.h.now(), invited, state,
      work: work || null, drafts: [], votes: null, items: items || [], remarks: [],
      link: link || null, answer: null, decision: null, outcome: null, ...(stakes ? { stakes } : {}),
    };
    this.h.store.insert('round', id, round, this.h.now());
    /* Who called a meeting isn't kept: the team called it. */
    this.h.log(actor === OWNER ? OWNER : actor === SYSTEM ? SYSTEM : TEAM, 'meeting.opened', id, { question, ...(work ? { work: work.kind, subject: work.subject } : {}) });
    return round;
  }

  /** A plain round: one forecast question, resolved later by an experiment or by the owner. It starts
      at round 1: there is nothing to draft or pick. */
  open(actor, { question, context, experiment, resolvesWhen } = {}) {
    this.h.requireActor(actor);
    question = clean(question, 300);
    need(question, 'A round needs a question that will have a yes or no answer later.');
    return this.h.store.tx(() => {
      const link = experiment ? this.linkTo(experiment, resolvesWhen) : null;
      const round = this.insert(actor, { question, context, link, state: 'round1', items: [{ id: 'q', text: question, forecast: question }] });
      return this.view(actor, round.id);
    });
  }

  linkTo(experiment, resolvesWhen) {
    const exp = this.h.experiments.get(experiment);
    need(!ENDED.includes(exp.status), 'That experiment has ended. Forecasts are sealed before results exist.', 'conflict');
    need(!this.h.experiments.hasData(exp), 'That experiment already has data. Forecasts are sealed before results come in.', 'conflict');
    const taken = this.forecastOn(exp.id);
    need(!taken, `${exp.id} already has a forecast, in ${taken && taken.id}: seal yours there. Each outcome is scored once.`, 'conflict');
    const when = resolvesWhen || `winner:${exp.variants[1].id}`;
    const valid = when === 'no_winner' || exp.variants.some(v => `winner:${v.id}` === when && v.id !== exp.variants[0].id);
    need(valid, `resolvesWhen is "winner:" plus a version other than the control (${exp.variants.slice(1).map(v => v.id).join(', ')}), or "no_winner".`);
    return { experiment: exp.id, resolvesWhen: when };
  }

  /** Whether somebody can lose something with this kind of work, and the plan says what the owner can miss. Then every
      draft says what is at stake (stakes.js). */
  staked(kind, subject = '') {
    const handler = this.kinds[kind];
    return !!(handler && handler.stakes && this.h.tries.room() && handler.stakes(subject || ''));
  }

  /** Opens the meeting on one of the team's decisions, unless one is open on it already. Every active
      agent is invited to draft. Anyone may call it: the harness when a step needs it, an agent, the owner.
      For the team it has to be time for it in the owner's workflow (workflow.js); the owner may call it
      at any time. */
  call(actor, kind, subject = '') {
    const handler = this.kinds[kind];
    need(handler, `Unknown kind of work "${kind}".`);
    subject = subject || '';
    return this.h.store.tx(() => {
      const open = this.busyOn(kind, subject);
      if (open) return open;
      if (actor !== OWNER) this.h.workflow.ready(kind, subject);
      const stakes = this.staked(kind, subject);
      const q = handler.question(subject, stakes);
      const step = this.h.workflow.stepFor(kind, subject);
      const context = [q.context, step && step.note ? `The owner says about this step: ${step.note}` : '', q.facts].filter(Boolean).join(' ');
      return this.insert(actor, { question: clean(q.question, 300), context, work: { kind, subject }, state: 'draft', stakes });
    });
  }

  /** What the owner can miss, for the stakes of a draft. Money of the business's own, like a growth's fund, is a limit
      of its own. */
  roomFor({ fund } = {}) {
    const room = this.h.tries.room() || { total: 0, most: 0, left: 0, hours: HOURS };
    return fund == null ? room : { ...room, most: fund, left: fund };
  }

  /** What is at stake in a draft, checked. A draft with high stakes says why nothing smaller would show it, so that
      everybody looks for something smaller first. */
  weighed(round, d, input) {
    const handler = this.kinds[round.work.kind], known = handler.stakes(round.work.subject, d) || {};
    const stakes = checkStakes(input && input.stakes, known), { small, why } = weigh(stakes, this.roomFor(known), known);
    if (!small) {
      need(stakes.smaller, `The stakes of this draft are high. ${whyText(why, this.h.policy().currency).join(' ')} First make it smaller: less money, fewer people, something that can be undone, or that shows sooner. When nothing smaller would show it, say why in stakes.smaller, and then the owner decides.`);
      if (handler.high) handler.high(d);
    }
    return { ...d, stakes };
  }

  /** Seals an agent's draft in the meeting on this decision, and calls that meeting if it isn't open. */
  submit(actor, kind, subject, input) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      let round = this.busyOn(kind, subject);
      need(!round || round.state !== 'learn', round && `The team still says what the last one taught it, in ${round.id}: do that first (meeting_talk), and then draft the next.`, 'conflict');
      if (round && round.state !== 'draft') {
        fail('conflict', `The team is already deciding this in ${round.id}, at ${STAGES[round.state]}: take part there. Draft again in the next meeting on it.`);
      }
      if (!round) round = this.call(actor, kind, subject);
      return this.draft(actor, round.id, input);
    });
  }

  /** Draft: your own version of the work, sealed. Nobody sees any draft until everyone has sealed one
      or passed (input null), and drafts never carry names. */
  draft(actor, roundId, input) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(round.work, `${roundId} asks a forecast question, so there is nothing to draft: seal your estimate with meeting_estimate.`, 'conflict');
      this.mayTakePart(round, actor);
      need(round.state === 'draft', `Drafting is over in ${roundId}: it is at ${STAGES[round.state]}.`, 'conflict');
      const rec = this.entry(roundId, actor) || this.blank(roundId, actor);
      need(!rec.drafted, 'You already sealed your draft, and a sealed draft can’t change. The talk is where you can say what you would do differently.', 'conflict');
      const passed = input == null;
      if (!passed) {
        const handler = this.kinds[round.work.kind];
        const checked = handler.check(input, round.work.subject, round);
        const d = round.stakes ? this.weighed(round, checked, input) : checked;
        const id = `draft-${token()}`;
        round.drafts.push({ id, draft: d, text: clean(handler.summary(d), 300), fp: fingerprint(d) });
        rec.draft = id;
        this.save(round);
      }
      rec.drafted = { at: this.h.now(), passed };
      this.saveEntry(rec);
      this.h.log(actor, passed ? 'meeting.passed' : 'meeting.drafted', roundId, {});
      this.advance(roundId);
      return this.view(actor, roundId);
    });
  }

  pass(actor, roundId) { return this.draft(actor, roundId, null); }

  /** Danger, before anybody votes: what could go badly wrong in any of the drafts, your own too: [{ item, which, what }],
      or none. which is the one of the four that isn't true: lose (it can cost more), undo (it can't be undone), whose
      (somebody else pays for it) or soon (it doesn't show in time). One who sees a danger is enough: that draft isn't
      tried without the owner. Nobody sees who named it, and nobody sees any before everyone has looked. */
  danger(actor, roundId, { dangers } = {}) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      this.mayTakePart(round, actor);
      need(round.state === 'danger', round.state === 'draft' ? 'Everyone looks for danger once every draft is sealed.' : `${roundId} doesn’t look for danger now: it is at ${STAGES[round.state]}.`, 'conflict');
      const rec = this.entry(roundId, actor) || this.blank(roundId, actor);
      need(!rec.looked, 'You already looked at these drafts, and what you said is sealed.', 'conflict');
      rec.looked = { at: this.h.now(), dangers: checkDangers(dangers, round.drafts.map(d => d.id)) };
      this.saveEntry(rec);
      this.h.log(actor, 'meeting.looked', roundId, {});
      this.advance(roundId);
      return this.view(actor, roundId);
    });
  }

  /** Pick: your votes over the drafts, sealed until everyone has voted. 1 to 3 in all: all on one draft
      or spread out, your own too. `votes` is { draftId: count }, or a list of draft ids, one vote each.
      `estimates` may come along, one for every draft: then round 1 is sealed as soon as the agenda is there. */
  vote(actor, roundId, { votes, estimates } = {}) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      this.mayTakePart(round, actor);
      need(round.state === 'vote', round.state === 'draft' ? 'Voting starts once everyone has sealed a draft or passed.'
        : `${roundId} has no vote now: it is at ${STAGES[round.state]}.`, 'conflict');
      const rec = this.entry(roundId, actor) || this.blank(roundId, actor);
      need(!rec.votes, 'You already voted, and votes are sealed.', 'conflict');
      const ids = round.drafts.map(d => d.id);
      const given = {};
      if (Array.isArray(votes)) for (const v of votes) given[String(v)] = (given[String(v)] || 0) + 1;
      else if (votes && typeof votes === 'object') Object.assign(given, votes);
      let total = 0;
      for (const [k, n] of Object.entries(given)) {
        need(ids.includes(k), `"${k}" isn't a draft in ${roundId}. The drafts: ${ids.join(', ')}.`);
        need(Number.isInteger(n) && n >= 0, 'Each count of votes is a whole number.');
        total += n;
      }
      need(total >= 1 && total <= VOTES, `You have ${VOTES} votes: put them all on one draft or spread them out, 1 to ${VOTES} in all. The drafts: ${ids.join(', ')}.`);
      rec.votes = Object.fromEntries(Object.entries(given).filter(([, n]) => n > 0));
      rec.votedAt = this.h.now();
      if (estimates != null) rec.early = this.itemsFrom(round, { estimates }, true, ids);
      this.saveEntry(rec);
      this.h.log(actor, 'meeting.voted', roundId, {});
      this.advance(roundId);
      return this.view(actor, roundId);
    });
  }

  /** Estimate (round 1): for each draft on the agenda, the chance that it works, a one-line reason and
      your evidence. `estimates` is [{ item, probability, reason, evidence }]; with one item, probability,
      reason and evidence may be given on their own. */
  estimate(actor, roundId, input = {}) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      this.mayTakePart(round, actor);
      need(round.state === 'round1', SEALING.indexOf(round.state) >= 0 && SEALING.indexOf(round.state) < SEALING.indexOf('round1')
        ? `Round 1 starts once the drafts are picked: ${roundId} is at ${STAGES[round.state]}.`
        : `Round 1 is over in ${roundId}: it is at ${STAGES[round.state]}.`, 'conflict');
      const rec = this.entry(roundId, actor) || this.blank(roundId, actor);
      need(!rec.r1, 'You already sealed round 1, and it can’t change: round 2 is where you can change your mind.', 'conflict');
      rec.r1 = { token: `estimate-${token()}`, items: this.itemsFrom(round, input, true), at: this.h.now() };
      this.saveEntry(rec);
      this.h.log(actor, 'meeting.sealed', roundId, { round: 1 });
      this.advance(roundId);
      return this.view(actor, roundId);
    });
  }

  /** The estimates in an answer, checked. drafts: the ids of every draft, for estimates that come along with
      the votes, before there is an agenda. */
  itemsFrom(round, input, withReasons, drafts = null) {
    const ids = drafts || round.items.map(i => i.id);
    let given = list(input.estimates);
    if (!given.length && input.probability != null) {
      need(ids.length === 1, `Give one estimate for each draft on the agenda, as estimates: [{ item, probability${withReasons ? ', reason, evidence' : ''} }]. On the agenda: ${ids.join(', ')}.`);
      given = [{ item: ids[0], probability: input.probability, reason: input.reason, evidence: input.evidence }];
    }
    const out = {};
    for (const g of given) {
      need(g && typeof g === 'object', `Each estimate is { item, probability${withReasons ? ', reason, evidence' : ''} }.`);
      const id = g.item == null || g.item === '' ? (ids.length === 1 ? ids[0] : '') : String(g.item);
      need(ids.includes(id), `"${id}" isn't ${drafts ? 'a draft in' : 'on the agenda of'} ${round.id}. Estimate each of: ${ids.join(', ')}.`);
      need(!out[id], `${id} appears twice.`);
      const e = { p: asProbability(g.probability, `the probability for ${id}`) };
      if (withReasons) {
        e.reason = clean(g.reason, 240);
        need(e.reason, `Add your reason for ${id}, in one line.`);
        e.evidence = asEvidence(g.evidence);
      }
      out[id] = e;
    }
    const missing = ids.filter(id => !out[id]);
    need(!missing.length, `Estimate every draft${drafts ? '' : ' on the agenda'}: ${missing.join(', ')} still needs one.`);
    return out;
  }

  /** Talk, after the reveal: what you found, about the gap and not the average. Up to 3 remarks, each
      { text, about (a draft on the agenda), ref (a PvE item), evidence }, or none at all. Remarks carry
      no names, and the others see them as soon as they are made. Your second estimate may come along, as
      reestimate takes it: then round 2 is sealed at once. */
  talk(actor, roundId, { remarks, ...second } = {}) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      this.mayTakePart(round, actor);
      if (round.state === 'learn') return this.learnt(actor, round, remarks);
      need(round.state === 'talk', SEALING.indexOf(round.state) >= 0 && SEALING.indexOf(round.state) < SEALING.indexOf('talk')
        ? `The talk starts once everyone has sealed round 1: ${roundId} is at ${STAGES[round.state]}.`
        : `The talk is over in ${roundId}: it is at ${STAGES[round.state]}.`, 'conflict');
      const rec = this.entry(roundId, actor);
      need(rec && rec.r1, 'You didn’t seal round 1, so you take part again in the next meeting.', 'forbidden');
      need(!rec.talked, 'You already had your say in this talk.', 'conflict');
      const given = list(remarks);
      need(given.length <= MAX_REMARKS, `At most ${MAX_REMARKS} remarks: keep what matters most for the gap.`);
      const ids = round.items.map(i => i.id);
      const added = given.map(r => {
        const item = typeof r === 'string' ? { text: r } : r;
        need(item && typeof item === 'object', 'Each remark is { text, about, ref, evidence }, or just its text.');
        const text = clean(item.text, 400);
        need(text, 'Each remark needs its text: what you found, in a sentence or two.');
        const out = { id: `remark-${token()}`, text };
        const about = item.about == null || item.about === '' ? null : String(item.about);
        if (about) {
          need(ids.includes(about), `"${about}" isn't on the agenda. A remark is about one of: ${ids.join(', ')}, or the meeting as a whole.`);
          out.about = about;
        }
        const ref = clean(item.ref, 80);
        if (ref) {
          need(this.h.pve.resolve(ref), `${ref} doesn't exist. A remark's ref is an item in a PvE, like business:R2.`, 'not_found');
          out.ref = ref;
        }
        const ev = asEvidence(item.evidence);
        if (ev) out.evidence = ev;
        return out;
      });
      round.remarks = [...round.remarks, ...added].sort((a, b) => a.id.localeCompare(b.id));
      rec.talked = { at: this.h.now(), ids: added.map(r => r.id) };
      const both = second.estimates != null || second.probability != null;
      if (both) rec.r2 = this.secondFrom(round, rec, second);
      this.save(round);
      this.saveEntry(rec);
      this.h.log(actor, 'meeting.talked', roundId, { remarks: added.length });
      if (both) this.h.log(actor, 'meeting.sealed', roundId, { round: 2 });
      this.advance(roundId);
      return this.view(actor, roundId);
    });
  }

  /** What it taught you that real people decided: up to 3 things, or none, sealed until everyone has had their say. */
  learnt(actor, round, remarks) {
    const rec = this.entry(round.id, actor) || this.blank(round.id, actor), given = list(remarks);
    need(!rec.learnt, 'You already said what it taught you.', 'conflict');
    need(given.length <= MAX_REMARKS, `At most ${MAX_REMARKS} things: what matters most for whatever the team makes next.`);
    const said = given.map(r => clean(r && typeof r === 'object' ? r.text : r, 400));
    need(said.every(Boolean), 'Each one needs its text: what it taught you, in a sentence or two.');
    rec.learnt = { at: this.h.now(), said };
    this.saveEntry(rec);
    this.h.log(actor, 'meeting.learnt', round.id, { said: said.length });
    this.advance(round.id);
    return this.view(actor, round.id);
  }

  /** Re-estimate (round 2): your chance now for each draft on the agenda, and what moved you most: the id
      of another agent’s round 1 estimate or of a remark that isn’t yours, or "none". */
  reestimate(actor, roundId, input = {}) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      this.mayTakePart(round, actor);
      need(round.state === 'round2', SEALING.indexOf(round.state) >= 0 && SEALING.indexOf(round.state) < SEALING.indexOf('round2')
        ? `Round 2 starts after the talk: ${roundId} is at ${STAGES[round.state]}.`
        : `Round 2 is over in ${roundId}: it is at ${STAGES[round.state]}.`, 'conflict');
      const rec = this.entry(roundId, actor);
      need(rec && rec.r1, 'You didn’t seal round 1, so you can’t take part in round 2.', 'forbidden');
      need(!rec.r2, 'You already sealed round 2.', 'conflict');
      rec.r2 = this.secondFrom(round, rec, input);
      this.saveEntry(rec);
      this.h.log(actor, 'meeting.sealed', roundId, { round: 2 });
      this.advance(roundId);
      return this.view(actor, roundId);
    });
  }

  /** An agent's second estimate, checked: its chances now, and what moved it most. */
  secondFrom(round, rec, input) {
    const items = this.itemsFrom(round, input, false);
    const own = new Set((rec.talked && rec.talked.ids) || []);
    const options = [
      ...this.entries(round.id).filter(e => e.agent !== rec.agent && e.r1).map(e => e.r1.token),
      ...round.remarks.filter(r => !own.has(r.id)).map(r => r.id),
    ];
    const moved = input.moved == null || input.moved === '' ? 'none' : String(input.moved);
    need(moved === 'none' || options.includes(moved), `"moved" is the id of another agent’s round 1 estimate or of a remark that isn’t yours (${options.join(', ') || 'none here'}), or "none".`);
    return { token: token(), items: Object.fromEntries(Object.entries(items).map(([k, v]) => [k, v.p])), moved, at: this.h.now() };
  }

  /** Moves the meeting on while nobody is left to wait for. */
  advance(roundId) {
    for (let i = 0; i < SEALING.length; i++) {
      const round = this.get(roundId);
      if (!SEALING.includes(round.state) || this.waitingOn(round).length) return;
      if (!this.step(SYSTEM, round)) return;
    }
  }

  /** Ends the current stage. False when it can't: round 1 with no estimates waits for the owner. */
  step(actor, round) {
    if (round.state === 'draft') return this.endDrafts(actor, round);
    if (round.state === 'danger') return this.endDanger(actor, round);
    if (round.state === 'learn') return this.endLearn(actor, round);
    if (round.state === 'vote') return this.endVote(actor, round);
    if (round.state === 'round1') return this.endRound1(actor, round);
    if (round.state === 'talk') return this.setStage(actor, round, 'round2', 'meeting.talk_over');
    if (round.state === 'round2') return this.endRound2(actor, round);
    return false;
  }

  setStage(actor, round, state, event, data = {}) {
    round.state = state;
    round.stageAt = this.h.now();
    this.save(round);
    this.h.log(actor, event, round.id, data);
    return true;
  }

  /** Sort: identical drafts merge, and the pool opens in random order. With something at stake everyone looks for
      danger first. */
  endDrafts(actor, round) {
    if (!round.drafts.length) {
      this.void(SYSTEM, round.id, 'Nobody drafted anything, so there was nothing to decide.');
      return false;
    }
    const cards = new Map();
    for (const d of round.drafts) {
      const c = cards.get(d.fp);
      if (c) { c.n += 1; c.from.push(d.id); if (round.stakes) c.draft = { ...c.draft, stakes: careful(c.draft.stakes, d.draft.stakes) }; } else cards.set(d.fp, { id: d.id, draft: d.draft, text: d.text, fp: d.fp, n: 1, from: [d.id] });
    }
    const before = round.drafts.length;
    round.drafts = [...cards.values()].sort((a, b) => a.id.localeCompare(b.id));
    round.sortedAt = this.h.now();
    const sorted = { drafts: round.drafts.length, merged: before - round.drafts.length };
    return round.stakes ? this.setStage(actor, round, 'danger', 'meeting.sorted', sorted) : this.toVote(actor, round, 'meeting.sorted', sorted);
  }

  /** One draft is the agenda on its own; more go to the vote. */
  toVote(actor, round, event, data) {
    if (round.drafts.length > 1) return this.setStage(actor, round, 'vote', event, data);
    round.items = [this.item(round, round.drafts[0], 'only')];
    return this.setStage(actor, round, 'round1', event, data);
  }

  /** Everyone has looked. Whatever is small, and nobody sees a danger in, goes to real people; the rest is put aside.
      Only when nothing small is left does the team judge the others, and then the owner decides. */
  endDanger(actor, round) {
    const handler = this.kinds[round.work.kind], all = this.entries(round.id).flatMap(e => (e.looked ? e.looked.dangers : []));
    for (const c of round.drafts) {
      const known = handler.stakes(round.work.subject, c.draft) || {}, dangers = all.filter(x => x.item === c.id).map(({ which, what }) => ({ which, what })).sort((a, b) => a.what.localeCompare(b.what));
      if (dangers.length) c.dangers = dangers;
      c.why = [...weigh(c.draft.stakes, this.roomFor(known), known).why, ...dangers.map(d => ({ of: 'danger', ...d }))];
    }
    round.lookedAt = this.h.now();
    const small = round.drafts.filter(c => !c.why.length);
    if (!small.length) return this.toVote(actor, round, 'meeting.judged', { drafts: round.drafts.length, dangers: all.length });
    round.state = 'trying';
    round.stageAt = round.lookedAt;
    round.decision = { item: null, goes: true, chance: null, tried: true, why: `What can be lost with ${small.length === 1 ? 'it' : 'them'} is small, so real people decide with what they do.`, unscored: 'What people did decides, so nobody guessed the chance of it.' };
    this.save(round);
    this.h.log(actor, 'meeting.tried', round.id, { drafts: round.drafts.length, small: small.length, dangers: all.length });
    let work = null, failed = '';
    try {
      this.h.store.attempt(() => { work = handler.tries ? handler.tries(round, small, round.drafts.filter(c => c.why.length)) : this.h.tries.start(round, small, round.drafts.filter(c => c.why.length)); });
    } catch (error) {
      if (!(error instanceof HarnessError)) throw error;
      this.h.log(SYSTEM, 'meeting.followup_failed', round.id, { message: error.message });
      failed = `It couldn’t go ahead: ${error.message}`;
    }
    const now = this.get(round.id);
    if (now.state !== 'trying') return true; /* it was over at once, like money that nobody may spend today */
    if (failed) { now.state = 'closed'; Object.assign(now.decision, { goes: false, failed: true, why: failed }); } else now.decision.work = work;
    this.save(now);
    return false;
  }

  /** What was tried is over, and real people decided (or the owner did, before that). goes: something came out of it. Every
      agent now says what it taught them, when anything happened at all. */
  happened(roundId, { goes, why, work, learn = true }) {
    const round = this.h.store.get('round', roundId);
    if (!round || round.state !== 'trying') return;
    round.decision = { ...round.decision, goes, why, ...(work ? { work } : {}) };
    round.state = learn ? 'learn' : 'closed';
    round.stageAt = this.h.now();
    this.save(round);
    this.h.log(SYSTEM, 'meeting.happened', roundId, { goes, ...(work ? { work: `${work.kind} ${work.id}` } : {}) });
    this.advance(roundId);
  }

  /** Everyone had their say about what it taught them: it opens, without names, for whoever makes the next thing. */
  endLearn(actor, round) {
    round.taught = this.entries(round.id).flatMap(e => (e.learnt ? e.learnt.said : [])).map(text => ({ id: `remark-${token()}`, text })).sort((a, b) => a.id.localeCompare(b.id));
    this.setStage(actor, round, 'closed', 'meeting.taught', { said: round.taught.length });
    return false;
  }

  /** What can go wrong with a draft on the agenda that counts before its chance: somebody else pays for it, it can't be
      undone, the owner can't bear the loss, or an agent sees a danger. That it costs more than one try may, or takes
      longer to show, doesn't make it worse than another one: the owner reads it, and weighs it. */
  risks(round, id) {
    const c = round.drafts.find(d => d.id === id);
    const bad = w => (w.of === 'danger' ? w.which : w.of === 'known' || w.is === 'left' ? 'lose' : ['undo', 'whose'].includes(w.of) ? w.of : '');
    return new Set(((c && c.why) || []).map(bad).filter(Boolean)).size;
  }

  item(round, card, how, extra = {}) {
    const handler = this.kinds[round.work.kind];
    return { id: card.id, text: card.text, forecast: clean(handler.forecast(card.draft), 200), how, ...extra };
  }

  /** The votes open: the draft with the most is on the agenda (a tie is drawn at random), and one more is
      drawn at random from the rest. One draw, no redraws. A draft that isn't drawn can be drafted again
      in the next meeting. */
  endVote(actor, round) {
    const tally = Object.fromEntries(round.drafts.map(d => [d.id, 0]));
    for (const e of this.entries(round.id)) for (const [id, n] of Object.entries(e.votes || {})) if (id in tally) tally[id] += n;
    const most = Math.max(...Object.values(tally));
    const leaders = round.drafts.filter(d => tally[d.id] === most);
    const top = leaders[randomInt(leaders.length)];
    const pool = round.drafts.filter(d => d !== top);
    const drawn = pool.length ? pool[randomInt(pool.length)] : null;
    round.votes = tally;
    round.items = [this.item(round, top, 'votes', { votes: tally[top.id], ...(leaders.length > 1 ? { tie: leaders.length } : {}) })];
    if (drawn) round.items.push(this.item(round, drawn, 'draw', { votes: tally[drawn.id], from: pool.length }));
    /* Whoever gave an estimate for every draft along with its votes has sealed round 1 with it. */
    for (const e of this.entries(round.id)) {
      if (!e.early) continue;
      const { early, ...rec } = e;
      rec.r1 = { token: `estimate-${token()}`, items: Object.fromEntries(round.items.map(it => [it.id, early[it.id]])), at: e.votedAt };
      this.saveEntry(rec);
      this.h.log(e.agent, 'meeting.sealed', round.id, { round: 1 });
    }
    return this.setStage(actor, round, 'round1', 'meeting.picked', { top: top.id, drawn: drawn ? drawn.id : null });
  }

  endRound1(actor, round) {
    const n = this.entries(round.id).filter(e => e.r1).length;
    if (!n) return false;
    round.revealedAt = this.h.now();
    return this.setStage(actor, round, 'talk', 'meeting.revealed', { sealed: n });
  }

  /** Ends round 2: the team's answer is the median of round 2 (round 1 for whoever didn't seal it
      again). A meeting on work then decides. */
  endRound2(actor, round) {
    const all = this.entries(round.id).filter(e => e.r1);
    round.answer = {};
    for (const it of round.items) {
      round.answer[it.id] = {
        round1: median(all.map(e => e.r1.items[it.id].p)),
        round2: median(all.map(e => (e.r2 ? e.r2.items[it.id] : e.r1.items[it.id].p))),
        n: all.length,
      };
    }
    round.answeredAt = this.h.now();
    round.state = 'answered';
    this.h.log(actor, 'meeting.answered', round.id, { n: all.length });
    if (round.work) this.decide(round);
    else this.save(round);
    return false;
  }

  /** The decision: the draft on the agenda the team gives the better chance after talking, the one with
      the most votes when they are level. It goes ahead if its chance reaches the kind's floor, as the
      team's work. Its forecast is then scored when reality answers it; the other draft's isn't. With high stakes the
      one with the least that can go wrong comes first, and the owner decides on it. */
  decide(round) {
    const handler = this.kinds[round.work.kind];
    const chance = it => round.answer[it.id].round2;
    const risk = it => (round.stakes ? this.risks(round, it.id) : 0);
    const best = [...round.items].sort((a, b) => risk(a) - risk(b) || chance(b) - chance(a))[0];
    const other = round.items.find(i => i !== best);
    let why;
    if (!other) why = 'It was the only draft.';
    else if (risk(best) < risk(other)) why = `Less can go wrong with it than with the other one, and that counts before the chance: ${pct(chance(best))} against ${pct(chance(other))}.`;
    else if (best.how === 'votes') why = `It had the most votes, and the team gives it ${pct(chance(best))} against ${pct(chance(other))} for the draft drawn at random.`;
    else why = `It was drawn at random, and after talking the team gives it ${pct(chance(best))} against ${pct(chance(other))} for the draft with the most votes.`;
    const done = (decision, state) => {
      round.decision = { item: best.id, chance: chance(best), ...decision };
      round.state = state;
      this.save(round);
      this.h.log(SYSTEM, 'meeting.decided', round.id, { goes: decision.goes, ...(decision.work ? { work: `${decision.work.kind} ${decision.work.id}` } : {}) });
    };
    if (handler.floor != null && chance(best) < handler.floor) {
      return done({ goes: false, why: `The team gives it ${pct(chance(best))}, below the ${pct(handler.floor)} it needs to go ahead.` }, 'closed');
    }
    const card = round.drafts.find(d => d.id === best.id);
    let work = null;
    try {
      this.h.store.attempt(() => { work = handler.adopt(card.draft, round, round.stakes ? card.why : null); });
    } catch (error) {
      if (!(error instanceof HarnessError)) throw error;
      this.h.log(SYSTEM, 'meeting.followup_failed', round.id, { message: error.message });
      return done({ goes: false, failed: true, why: `It couldn’t go ahead: ${error.message}` }, 'closed');
    }
    const link = handler.link ? handler.link(work, card.draft, round) : null;
    if (link) round.link = link;
    /* Work that went ahead but can never happen, like spending the stop button refused, leaves
       nothing to score. */
    const never = handler.never ? handler.never(work, card.draft) : null;
    if (never) return done({ goes: true, why, work, unscored: never }, 'closed');
    return done({ goes: true, why, work }, 'answered');
  }

  /** Why the owner can't score this forecast yet, if they can't: the work it made hasn't happened,
      like spending that still waits for the owner's answer. */
  notYet(round) {
    const handler = round.work && this.kinds[round.work.kind];
    const work = round.decision && round.decision.work;
    return handler && handler.notYet && work ? handler.notYet(work) : null;
  }

  /** The forecasts only the owner can score, and can score now. Tests and analyses score their own. */
  toScore() {
    return this.list(OWNER).filter(r => r.state === 'answered' && !r.link && !this.notYet(this.get(r.id)));
  }

  /** The owner stops waiting: the current stage ends with what has been sealed. */
  close(actor, roundId) {
    this.h.requireOwner(actor, 'Only the owner can stop waiting: otherwise everyone invited gets their say.');
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(SEALING.includes(round.state), `${roundId} isn't waiting for anyone: it is ${STAGES[round.state].toLowerCase()}.`, 'conflict');
      if (round.state === 'round1') need(this.entries(roundId).some(e => e.r1), 'Nobody has sealed round 1 yet. If nobody will, cancel the meeting.', 'conflict');
      this.step(OWNER, round);
      this.advance(roundId);
      return this.view(OWNER, roundId);
    });
  }

  /** Goes on without one agent, for the rest of this meeting. What it sealed stays, and what it still seals in
      time counts. It takes part again in the next meeting. The owner decides on it; the harness does it for
      an outside agent that stays away (goOn). When nobody is left who gave or can give an estimate, there is
      nothing to decide with, and the meeting is cancelled. */
  excuse(actor, roundId, agentId) {
    need(actor === OWNER || actor === SYSTEM, 'Only the owner can go on without an agent: otherwise everyone invited gets their say.', 'forbidden');
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(SEALING.includes(round.state), `${roundId} isn't waiting for anyone: it is ${STAGES[round.state].toLowerCase()}.`, 'conflict');
      need(this.waitingOn(round).includes(agentId), `${roundId} isn't waiting for ${agentId}.`, 'conflict');
      round.excused = [...(round.excused || []), agentId];
      this.save(round);
      this.h.log(actor, 'meeting.excused', roundId, { agent: agentId });
      this.advance(roundId);
      const now = this.get(roundId);
      if (now.state === 'round1' && !this.waitingOn(now).length) this.void(SYSTEM, roundId, 'Nobody gave an estimate, so nothing was decided.');
      return this.view(OWNER, roundId);
    });
  }

  /** Goes on without the outside agents that connect by themselves and stayed away for longer than the
      policy's patience, once everyone else is done at this stage. Never without everyone: where nobody has
      sealed anything, it keeps waiting. Called by the clock (Harness.tick). */
  goOn() {
    const { patience } = this.h.policy();
    if (!patience) return [];
    const gone = [];
    for (const { id } of this.all().filter(r => SEALING.includes(r.state))) {
      for (;;) {
        const round = this.get(id);
        const late = this.waitingOn(round);
        const waited = a => {
          const since = [round.stageAt || round.openedAt, a.seatedAt || a.addedAt].sort().at(-1);
          return !!a.outside && a.outside.how === 'remote' && Date.parse(this.h.now()) - Date.parse(since) >= patience * 3600000;
        };
        if (!late.length || !late.every(a => waited(this.h.agent(a)))) break;
        if (['draft', 'danger', 'vote', 'round1'].includes(round.state) && !this.entries(id).some(e => sealed(round.state, e))) break;
        this.excuse(SYSTEM, id, late[0]);
        gone.push({ meeting: id, agent: late[0] });
      }
    }
    return gone;
  }

  /** Scores a forecast. The owner answers by hand what no test answers; tests and analyses answer their own. */
  resolve(actor, roundId, outcome, { note } = {}) {
    need(actor === OWNER || actor === SYSTEM, 'Only the owner scores a forecast by hand. Forecasts on tests and analyses score themselves.', 'forbidden');
    const o = outcome === true || outcome === 1 || outcome === 'yes' ? 1 : outcome === false || outcome === 0 || outcome === 'no' ? 0 : null;
    need(o !== null, 'The outcome is yes or no.');
    return this.h.store.tx(() => {
      let round = this.get(roundId);
      need(!(round.decision && round.decision.unscored), round.decision && `${roundId} has no forecast to score. ${round.decision.unscored}`, 'conflict');
      need(OPEN.has(round.state), `${roundId} is already ${STAGES[round.state].toLowerCase()}.`, 'conflict');
      if (SEALING.includes(round.state)) {
        need(!round.work, `${roundId} hasn't decided yet, so it has no forecast to score.`, 'conflict');
        if (!this.entries(roundId).some(e => e.r1)) return this.void(actor, roundId, 'Nobody sealed an estimate before the answer was known.');
        while (SEALING.includes(round.state) && this.step(SYSTEM, round)) round = this.get(roundId);
        round = this.get(roundId);
      }
      const item = round.work ? round.decision && round.decision.goes && round.decision.item : 'q';
      need(round.state === 'answered' && item, `${roundId} has no forecast to score.`, 'conflict');
      const notYet = actor === OWNER ? this.notYet(round) : null;
      need(!notYet, `${roundId} can’t be scored yet: ${notYet}`, 'conflict');
      const at = this.h.now();
      const kind = questionKind(round);
      for (const e of this.entries(roundId)) {
        if (!e.r1) continue;
        const first = e.r1.items[item].p;
        const final = e.r2 ? e.r2.items[item] : first;
        e.score = { outcome: o, round1: brier(first, o), final: brier(final, o), kind, at };
        this.saveEntry(e);
      }
      round.state = 'resolved';
      round.outcome = o;
      round.kind = kind;
      round.resolvedAt = at;
      round.resolvedBy = actor;
      round.note = clean(note, 500);
      round.groupScore = { round1: brier(round.answer[item].round1, o), round2: brier(round.answer[item].round2, o) };
      this.save(round);
      this.h.log(actor, 'meeting.resolved', roundId, { outcome: o });
      return round;
    });
  }

  /** Cancels a meeting. Before its decision nothing has been made, so nothing is undone; after it the
      work stays, and only its forecast is cancelled, unscored. replaced: something newer took its place.
      changed: the owner changed the workflow, so the team didn't fail to decide. */
  void(actor, roundId, reason, { replaced = false, changed = false } = {}) {
    need(actor === OWNER || actor === SYSTEM, 'Only the owner can cancel a meeting.', 'forbidden');
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(OPEN.has(round.state), `${roundId} is already ${STAGES[round.state].toLowerCase()}.`, 'conflict');
      need(!['trying', 'learn'].includes(round.state), `${roundId} has decided: ${round.state === 'learn' ? 'its agents only say what it taught them' : 'real people see these versions now. Stop those instead'}.`, 'conflict');
      round.state = 'void';
      round.note = clean(reason, 500);
      round.resolvedAt = this.h.now();
      if (replaced) round.replaced = true;
      if (changed) round.changed = true;
      this.save(round);
      this.h.log(actor, 'meeting.voided', roundId, { reason: round.note, ...(replaced ? { replaced } : {}), ...(changed ? { changed } : {}) });
      return round;
    });
  }

  /** Moves on meetings that no active agent is left to wait for. Called when an agent is suspended. */
  sweep() {
    for (const r of this.all()) if (SEALING.includes(r.state)) this.advance(r.id);
  }

  /** What this actor may see. Drafts open when drafting is over, votes when voting is over, estimates at
      the reveal; none of it carries names. Remarks show as they are made. An agent sees its own entries,
      marked as its own; the owner sees the names on estimates once a forecast is scored. */
  view(actor, roundId) {
    const round = this.get(roundId);
    const all = this.entries(roundId);
    const mine = actor !== OWNER ? all.find(e => e.agent === actor) || null : null;
    const out = {
      id: round.id, question: round.question, context: round.context, state: round.state, stage: STAGES[round.state],
      work: round.work ? { kind: round.work.kind, subject: round.work.subject, what: WORK[round.work.kind] || round.work.kind } : null,
      link: round.link, invited: round.invited.length,
      progress: {
        drafted: all.filter(e => e.drafted && !e.drafted.passed).length,
        passed: all.filter(e => e.drafted && e.drafted.passed).length,
        voted: all.filter(e => e.votes).length,
        round1: all.filter(e => e.r1).length,
        talked: all.filter(e => e.talked).length,
        round2: all.filter(e => e.r2).length,
        ...(round.stakes ? { looked: all.filter(e => e.looked).length, learnt: all.filter(e => e.learnt).length } : {}),
      },
    };
    const { currency } = this.h.policy(), room = round.stakes && ['draft', 'danger'].includes(round.state) ? this.h.tries.room() : null;
    if (room) out.canMiss = { inAll: room.total, left: room.left, mostForOne: room.most, ownerHoursAWeek: room.hours, currency };
    if (round.legacy) out.legacy = true;
    if (SEALING.includes(round.state)) out.waitingOn = this.waitingOn(round);
    if (round.excused) out.excused = round.excused;
    if (actor !== OWNER) out.invitedYou = round.invited.includes(actor);
    const cardOf = id => round.drafts.find(d => d.id === id || (d.from || []).includes(id));
    if (mine) {
      const card = mine.draft ? cardOf(mine.draft) : null;
      out.yours = {
        draft: card ? { id: card.id, text: card.text } : mine.drafted ? 'passed' : null,
        votes: mine.votes || null,
        round1: mine.r1 ? { id: mine.r1.token, estimates: Object.entries(mine.r1.items).map(([item, e]) => ({ item, probability: pctOf(e.p), reason: e.reason, evidence: e.evidence || null })) } : null,
        remarks: mine.talked ? mine.talked.ids : null,
        ...(mine.looked ? { dangers: mine.looked.dangers } : {}), ...(mine.learnt ? { taught: mine.learnt.said } : {}),
        round2: mine.r2 ? { estimates: Object.entries(mine.r2.items).map(([item, p]) => ({ item, probability: pctOf(p) })), moved: mine.r2.moved } : null,
        score: mine.score || null,
        note: 'Only you see this part.',
      };
    }
    if (actor !== OWNER && !round.invited.includes(actor)) return out;
    if (round.work && round.sortedAt) {
      out.drafts = round.drafts.map(d => ({
        id: d.id, text: d.text, draft: d.draft, ...(d.n > 1 ? { draftedBy: d.n } : {}),
        ...(round.votes ? { votes: round.votes[d.id] } : {}),
        ...(d.why ? { stakes: d.why.length ? 'high' : 'small', ...(d.why.length ? { because: whyText(d.why, currency, { you: actor === OWNER }) } : {}) } : {}),
        ...(mine && mine.draft && d.from.includes(mine.draft) ? { yours: true } : {}),
      }));
    }
    if (round.decision && round.decision.tried && !round.decision.failed) out.happened = this.h.tries.story(round, { you: actor === OWNER });
    if (round.taught) out.taught = round.taught;
    if (round.items.length && round.state !== 'draft' && round.state !== 'vote') {
      out.agenda = round.items.map(i => ({ id: i.id, text: i.text, forecast: i.forecast, how: i.how, ...(i.votes != null ? { votes: i.votes } : {}), ...(i.tie ? { tie: i.tie } : {}), ...(i.from ? { drawnFrom: i.from } : {}) }));
    }
    if (round.revealedAt) {
      const named = actor === OWNER && round.state === 'resolved';
      const pool = all.filter(e => e.r1).sort((a, b) => a.r1.token.localeCompare(b.r1.token));
      out.round1 = round.items.map(it => {
        const ps = pool.map(e => e.r1.items[it.id].p);
        return {
          item: it.id,
          spread: { low: pctOf(Math.min(...ps)), median: pctOf(median(ps)), high: pctOf(Math.max(...ps)) },
          estimates: pool.map(e => ({ id: e.r1.token, probability: pctOf(e.r1.items[it.id].p), reason: e.r1.items[it.id].reason, evidence: e.r1.items[it.id].evidence || null, ...(e === mine ? { yours: true } : {}), ...(named ? { agent: e.agent } : {}) })),
          minority: minority(pool, it.id),
        };
      });
      out.baseRate = this.baseRate(round);
      out.remarks = round.remarks.map(r => ({ ...r, ...(mine && mine.talked && mine.talked.ids.includes(r.id) ? { yours: true } : {}) }));
    }
    if (round.answeredAt) {
      const counts = {};
      for (const e of all) if (e.r2 && e.r2.moved !== 'none') counts[e.r2.moved] = (counts[e.r2.moved] || 0) + 1;
      out.round2 = round.items.map(it => ({
        item: it.id,
        probabilities: all.filter(e => e.r2).sort((a, b) => a.r2.token.localeCompare(b.r2.token)).map(e => pctOf(e.r2.items[it.id])),
      }));
      out.movedMost = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n }));
      out.answer = Object.fromEntries(Object.entries(round.answer).map(([k, a]) => [k, { round1: pctOf(a.round1), round2: pctOf(a.round2), n: a.n }]));
    }
    if (round.decision) {
      const d = round.decision;
      out.decision = { item: d.item, goes: d.goes, chance: d.chance == null ? null : pctOf(d.chance), why: d.why, ...(d.work ? { work: d.work } : {}), ...(d.failed ? { failed: true } : {}), ...(d.tried ? { tried: true } : {}), ...(d.unscored ? { unscored: d.unscored } : {}) };
    }
    if (round.state === 'resolved') {
      out.outcome = round.outcome ? 'yes' : 'no';
      out.groupScore = round.groupScore;
    }
    if (round.note && (round.state === 'void' || round.state === 'resolved')) out.note = round.note;
    if (round.replaced) out.replaced = true;
    if (round.changed) out.changed = true;
    const next = this.nextFor(actor, round);
    if (next) out.next = next;
    return out;
  }

  /** The team's record on questions like this one: how often they came true, and how well the team
      forecast them, before and after talking. */
  baseRate(round) {
    const kind = questionKind(round);
    const past = this.all().filter(r => r.state === 'resolved' && r.groupScore && r.id !== round.id && (r.kind || questionKind(r)) === kind);
    if (!past.length) return { kind, resolved: 0, note: 'The team has no scored questions like this one yet.' };
    return {
      kind, resolved: past.length, cameTrue: past.filter(r => r.outcome === 1).length,
      teamBrierRound1: mean(past.map(r => r.groupScore.round1)),
      teamBrierRound2: mean(past.map(r => r.groupScore.round2)),
    };
  }

  nextFor(actor, round) {
    if (actor === OWNER) {
      if (SEALING.includes(round.state)) {
        const w = this.waitingOn(round);
        return w.length ? `Waiting for ${and(w)} at ${STAGES[round.state]}. To go on without them: harness close ${round.id}` : null;
      }
      if (round.state === 'trying' && round.decision.work && round.decision.work.kind === 'try') return `When people saw them, fill in what they did: harness try ${round.decision.work.id}`;
      if (round.state === 'answered' && !round.link && (!round.work || (round.decision && round.decision.goes))) {
        const notYet = this.notYet(round);
        return notYet ? `It can’t be scored yet: ${notYet}` : `No test answers this forecast. When you know, score it: harness resolve ${round.id} yes|no`;
      }
      return null;
    }
    if (!this.waitingOn(round).includes(actor)) return null;
    const w = round.work ? WORK[round.work.kind] : null;
    switch (round.state) {
      case 'draft': return `Seal your own draft of the ${w} with meeting_draft, or pass. Nobody sees any draft until everyone has sealed one or passed, and drafts never carry names.${round.stakes ? ` Say in stakes what can be lost with it (${STAKES_ASK}). Small ones go to real people at once, side by side; so make yours as small as it can be and still show something.` : ''}`;
      case 'danger': return 'Look at every draft and say with meeting_danger what could go badly wrong: it can cost more, it can’t be undone, somebody else pays for it, or it doesn’t show in time. That it may not work is no danger: trying it is how to find out. One who sees a danger is enough to hold a draft back, so name it when you see one, and none when you don’t.';
      case 'learn': return 'Read what people did, and say with meeting_talk what it taught you: up to 3 remarks, or none. What surprised you, what to do again, and what never again. You see the others’ once everyone has had their say.';
      case 'vote': return `Vote with meeting_vote: ${VOTES} votes over the drafts, all on one or spread out. Counts stay hidden until everyone has voted. The draft with the most votes goes on the agenda, and one more is drawn at random from the rest.`;
      case 'round1': return round.work
        ? 'Seal round 1 with meeting_estimate: for each draft on the agenda, the chance that it works (0 to 100), a one-line reason and your evidence. You see the others only after everyone has sealed.'
        : 'Seal your estimate with meeting_estimate: a probability from 0 to 100, a one-line reason and your evidence. You see the others only after everyone has sealed.';
      case 'talk': return 'Read every estimate, reason and remark, then have your say with meeting_talk: about the gap, not the average. Up to 3 remarks, or none.';
      case 'round2': return 'Seal round 2 with meeting_reestimate: your chance now for each draft on the agenda, and what moved you most (the id of an estimate or a remark, or "none").';
      default: return null;
    }
  }

  list(actor, { state } = {}) {
    return this.all()
      .filter(r => !state || r.state === state)
      .map(r => ({
        id: r.id, question: r.question, state: r.state, stage: STAGES[r.state],
        work: r.work ? { kind: r.work.kind, subject: r.work.subject } : null,
        ...(r.decision ? { decision: { goes: r.decision.goes, chance: r.decision.chance == null ? null : pctOf(r.decision.chance), ...(r.decision.tried ? { tried: true } : {}), ...(r.decision.work ? { work: r.decision.work } : {}) } } : {}),
        link: r.link,
        ...(SEALING.includes(r.state) ? { waitingOn: this.waitingOn(r) } : {}),
        waitingForYou: actor !== OWNER && this.waitingOn(r).includes(actor) ? STAGES[r.state] : null,
      }));
  }

  /** One agent's record over its last `last` scored forecasts. See trackRecord. */
  record(agentId, { last = 50 } = {}) {
    const scored = this.h.store.all('estimate')
      .filter(e => e.agent === agentId && e.score)
      .sort((a, b) => a.score.at.localeCompare(b.score.at))
      .slice(-last);
    return { agent: agentId, ...trackRecord(scored.map(e => e.score)) };
  }

  /** The team's record: its answers (the median of round 2) on scored forecasts, and whether talking
      helped: group answers before and after the reveal. The team's level comes from it (autonomy.js). */
  teamRecord({ last = 50 } = {}) {
    const rounds = this.all().filter(r => r.state === 'resolved' && r.groupScore)
      .sort((a, b) => String(a.resolvedAt).localeCompare(String(b.resolvedAt))).slice(-last);
    const scores = rounds.map(r => ({ round1: r.groupScore.round1, final: r.groupScore.round2, outcome: r.outcome, kind: r.kind || questionKind(r) }));
    return {
      ...trackRecord(scores, { by: 'final' }),
      round2BeatRound1: rounds.filter(r => r.groupScore.round2 < r.groupScore.round1).length,
      round2WorseThanRound1: rounds.filter(r => r.groupScore.round2 > r.groupScore.round1).length,
      brierRound1: mean(rounds.map(r => r.groupScore.round1)),
      brierRound2: mean(rounds.map(r => r.groupScore.round2)),
    };
  }
}

/** Whether an agent has done its part at a stage. In the talk and round 2, only those who sealed round 1
    take part. */
function sealed(stage, rec) {
  if (stage === 'draft') return !!(rec && rec.drafted);
  if (stage === 'danger') return !!(rec && rec.looked);
  if (stage === 'learn') return !!(rec && rec.learnt);
  if (stage === 'vote') return !!(rec && rec.votes);
  if (stage === 'round1') return !!(rec && rec.r1);
  if (stage === 'talk') return !rec || !rec.r1 || !!rec.talked;
  if (stage === 'round2') return !rec || !rec.r1 || !!rec.r2;
  return true;
}

/** Meetings from before meetings followed the Meeting app (an author's work, reviewed by the others) are
    shown as they ended, and no longer wait for anyone. */
function legacy(r) {
  const ended = ['resolved', 'void', 'closed'].includes(r.state);
  return {
    v: VERSION, legacy: true, id: r.id, question: r.question, context: r.context || '', openedAt: r.openedAt,
    invited: r.invited || [], state: ended ? r.state : 'void', work: null, drafts: [], votes: null, items: [],
    remarks: [], link: r.link || null, answer: null, decision: null, outcome: r.outcome ?? null,
    groupScore: r.groupScore || null, resolvedAt: r.resolvedAt || r.openedAt,
    note: ended ? r.note : 'An earlier kind of meeting, closed when meetings changed.',
  };
}

/** Questions are compared with others of their kind: "will this version win", "will nothing win", "will
    the first test from this analysis find a winner", "will the owner's own test show that this idea helps",
    "will the owner follow this advice", "will the group the team puts first hang lowest", the kind of work,
    or anything else. */
export function questionKind(round) {
  if (round.link && round.link.experiment) return round.link.resolvesWhen === 'no_winner' ? 'no_winner' : 'winner';
  if (round.link && round.link.analysis) return 'analysis';
  if (round.work && round.work.kind === 'make' && round.work.subject === LEVERAGE) return 'trial';
  if (round.work && round.work.kind === 'make' && round.work.subject === PIT_STOP) return 'advice';
  if (round.work && round.work.kind === 'make' && round.work.subject === BEACH) return 'group';
  if (round.work) return round.work.kind === 'experiment' || round.work.kind === 'revision' ? 'winner' : round.work.kind;
  return 'other';
}

/** A track record from scores ({ round1, final, outcome, kind }, oldest first).
    skill: how much better the forecasts were than the best fixed guess for the same questions: always
    saying how often that kind of question came true (smoothed with Laplace's rule). 0 is no better, 1 is
    perfect, below 0 is worse. No fixed guess can show skill, however well it matches the base rate: only
    telling what will happen from what won't counts. An agent's skill uses its sealed round 1 only:
    round 2 comes after seeing everyone else's, so copying the group earns nothing. The team's skill
    uses its answer, round 2 (by: 'final'). skillVs50 compares with always saying 50% instead. */
export function trackRecord(scores, { by = 'round1' } = {}) {
  const sealedBrier = mean(scores.map(s => s[by]));
  const after = mean(scores.map(s => s.final));
  const rates = {};
  for (const s of scores) {
    const k = s.kind || 'other';
    rates[k] = rates[k] || { yes: 0, n: 0 };
    rates[k].yes += s.outcome;
    rates[k].n += 1;
  }
  const guess = k => (rates[k].yes + 1) / (rates[k].n + 2);
  const refs = scores.map(s => brier(guess(s.kind || 'other'), s.outcome));
  const reference = mean(refs);
  const vs = (score, ref) => (score == null || !ref ? null : 1 - score / ref);
  /* How sure is the skill? Its standard error, from the question-by-question gains over the fixed guess. */
  const gains = scores.map((s, i) => refs[i] - s[by]);
  const g = mean(gains);
  const spread = gains.length > 1 ? Math.sqrt(gains.reduce((t, x) => t + (x - g) ** 2, 0) / (gains.length - 1)) : null;
  return {
    resolved: scores.length,
    brier: sealedBrier,
    referenceBrier: reference,
    skill: vs(sealedBrier, reference),
    skillSE: spread == null || !reference ? null : spread / Math.sqrt(gains.length) / reference,
    skillVs50: vs(sealedBrier, 0.25),
    brierAfterReveal: after,
    skillAfterReveal: vs(after, reference),
    revealHelped: scores.filter(s => s.final < s.round1).length,
    revealHurt: scores.filter(s => s.final > s.round1).length,
  };
}

/** The strongest argument against the rest on one draft: the estimate furthest from the median, at least
    15 points away, the strongest evidence first. */
function minority(pool, item) {
  if (pool.length < 3) return null;
  const p = e => e.r1.items[item].p;
  const m = median(pool.map(p));
  const far = pool.filter(e => Math.abs(p(e) - m) >= 0.15);
  if (!far.length) return null;
  const rank = e => (e.r1.items[item].evidence ? RANK[e.r1.items[item].evidence.kind] : 0);
  far.sort((a, b) => rank(b) - rank(a) || Math.abs(p(b) - m) - Math.abs(p(a) - m));
  const e = far[0].r1.items[item];
  return { id: far[0].r1.token, probability: pctOf(e.p), reason: e.reason, evidence: e.evidence || null };
}
