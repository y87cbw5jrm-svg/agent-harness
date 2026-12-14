/* Meetings, for agents. Every piece of work an agent hands in goes through one before it counts: an
   analysis, a test design, a change to a PvE, a request to spend money, a finished task. A meeting
   follows the Meeting app:
   1. Round 1: every invited agent seals its opinion (support, change or object, with a one-line
      reason) and its findings: what it noticed, each major or minor, with its evidence. A meeting on a
      test design also asks for a forecast: how likely the new version is to win. Nobody sees anything
      until everyone has sealed (or the owner closes the round).
   2. The reveal shows every opinion and finding without names, in random order, plus the strongest
      minority argument.
   3. Round 2: everyone seals again: a final opinion, the findings of others they agree with, the
      argument that moved them most and, with a forecast, a new probability.
   4. The verdict counts the final opinions of everyone except the author. If more than half of them
      object, the work is blocked: it stops until the author redoes it or the owner overrules them.
      Otherwise the author answers every finding of the others (changed the work for it, or kept it as it
      is, and why), and then the work counts. Work without findings counts at once.
   5. Forecasts get a Brier score when the answer is known. Scores build each agent's track record, and
      the track record decides how much the agent may do alone (autonomy.js).
   A plain round asks a forecast question with no work to review: no opinion is needed, and nobody
   answers its findings. The owner's own work needs no meeting. */
import { need, clean, list, plural, and, OWNER, SYSTEM, randomHex, HarnessError } from './util.js';
import { brier, median, mean } from './stats.js';
import { ENDED } from './experiments.js';

export const EVIDENCE_KINDS = { data: 'Data or result', past: 'Past outcome', doc: 'Document', exp: 'Experience only' };
export const STANCES = { support: 'Go ahead as it is', change: 'Go ahead after changes', object: 'Don’t go ahead' };
export const WORK = { analysis: 'analysis', experiment: 'test design', proposal: 'PvE change', spend: 'spending request', task: 'finished task' };
const RANK = { data: 4, past: 3, doc: 2, exp: 1 };
const OPEN = new Set(['round1', 'round2', 'answered']);
const SETTLED = new Set(['cleared', 'overruled']);
const MAX_FINDINGS = 6;

const token = () => randomHex(4);

/** Rounds from before meetings reviewed work were all forecasts. */
const forecasts = round => round.forecast !== false;

function asProbability(value) {
  need(typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100,
    'Give the probability as a number from 0 to 100.');
  return Math.round(value * 10) / 1000;
}

function asEvidence(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const kind = String(raw.kind || '');
  need(kind in EVIDENCE_KINDS, `Evidence kind is one of: ${Object.keys(EVIDENCE_KINDS).join(', ')}.`);
  return { kind, source: clean(raw.source, 120), quote: clean(raw.quote, 300) };
}

function asStance(value) {
  const s = String(value ?? '');
  need(s in STANCES, `Your opinion is support (${STANCES.support.toLowerCase()}), change (${STANCES.change.toLowerCase()}) or object (${STANCES.object.toLowerCase()}).`);
  return s;
}

const pctOf = p => Math.round(p * 1000) / 10;

export class Meeting {
  constructor(h) {
    this.h = h;
    this.kinds = {};
  }

  /** How a kind of work takes part. describe(id) gives { by, question, context, forecast, experiment,
      revision }; cleared(round) carries the work on once its meeting clears or the owner overrules;
      blocked, voided and failed(round, message) are optional; revision(id) names the version reviewed. */
  on(kind, handler) { this.kinds[kind] = handler; }

  get(id) {
    const round = this.h.store.get('round', id);
    need(round, `There is no meeting "${id}".`, 'not_found');
    return round;
  }

  /** Every sealed entry in a meeting. (Stored as "estimate", from before meetings had opinions.) */
  seals(roundId) {
    return this.h.store.all('estimate').filter(e => e.round === roundId);
  }

  /** The meeting on a piece of work: the latest one that wasn't cancelled. */
  about(kind, id) {
    let found = null;
    for (const r of this.h.store.all('round')) if (r.work && r.work.kind === kind && r.work.id === id && r.state !== 'void') found = r;
    return found;
  }

  /** The open forecast on an experiment, if it has one. Each outcome is scored once. */
  forecastOn(experiment) {
    return this.h.store.all('round').find(r => r.link && r.link.experiment === experiment && OPEN.has(r.state)) || null;
  }

  /** Who the meeting still waits for: invited agents, still active, who haven't sealed this round. */
  waitingOn(round) {
    const active = new Set(this.h.activeAgents().map(a => a.id));
    const all = this.seals(round.id);
    if (round.state === 'round1') {
      const sealed = new Set(all.map(e => e.agent));
      return round.invited.filter(a => active.has(a) && !sealed.has(a));
    }
    if (round.state === 'round2') return all.filter(e => !e.r2 && active.has(e.agent)).map(e => e.agent);
    return [];
  }

  /** A plain round: a forecast question, resolved later by an experiment or by the owner. */
  open(actor, { question, context, invite, experiment, resolvesWhen } = {}) {
    this.h.requireActor(actor);
    question = clean(question, 300);
    need(question, 'A round needs a question that will have a yes or no answer later.');
    return this.h.store.tx(() => {
      const active = this.h.activeAgents().map(a => a.id);
      const invited = list(invite).length ? [...new Set(list(invite))] : [...active];
      for (const a of invited) need(active.includes(a), `"${a}" isn't an active agent.`);
      if (actor !== OWNER && !invited.includes(actor)) invited.push(actor);
      need(invited.length > 0, 'There are no active agents to invite.');
      const link = experiment ? this.linkTo(experiment, resolvesWhen) : null;
      const round = this.insert(actor, { question, context, invited, link, work: null, forecast: true });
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

  insert(actor, { question, context, invited, link, work, forecast }) {
    const id = `round-${this.h.store.next('round')}`;
    const round = {
      id, question, context: clean(context, 2000), openedBy: actor, openedAt: this.h.now(),
      invited, state: 'round1', link, answer: null, outcome: null, work, forecast, review: null,
    };
    this.h.store.insert('round', id, round, this.h.now());
    this.h.log(actor, 'meeting.opened', id, { question, invited, link, ...(work ? { work: `${work.kind} ${work.id}` } : {}) });
    return round;
  }

  /** Opens the meeting on work an agent handed in. Every active agent is invited, the author too: the
      author's opinion and forecast are sealed like anyone's, but the verdict leaves the author's own
      opinion out. A test design's meeting also forecasts whether the new version wins. */
  convene(kind, id) {
    const handler = this.kinds[kind];
    need(handler, `Unknown kind of work "${kind}".`);
    return this.h.store.tx(() => {
      const d = handler.describe(id);
      const invited = this.h.activeAgents().map(a => a.id);
      need(invited.length, 'There are no active agents to hold a meeting.', 'conflict');
      const link = d.experiment && !this.forecastOn(d.experiment) ? this.linkTo(d.experiment) : null;
      return this.insert(d.by, {
        question: clean(`${d.question}${link && d.forecast ? ` ${d.forecast}` : ''}`, 300), context: d.context, invited, link,
        work: { kind, id, by: d.by, ...(d.revision != null ? { revision: d.revision } : {}) },
        forecast: !!link,
      });
    });
  }

  /** The work changed after its meeting: cancel the meeting, so that a new one reviews the new version.
      The work itself goes on, so it isn't withdrawn. */
  supersede(kind, id, reason) {
    const r = this.about(kind, id);
    if (r && OPEN.has(r.state)) this.void(SYSTEM, r.id, reason, { replaced: true });
    return r;
  }

  /** The last meeting on a piece of work, cancelled ones included. */
  last(kind, id) {
    let found = null;
    for (const r of this.h.store.all('round')) if (r.work && r.work.kind === kind && r.work.id === id) found = r;
    return found;
  }

  /** Whether a piece of work counts yet: its meeting cleared, or the owner overruled the objections, for
      the version the work has now. If not, why says what it waits for. Work without a meeting gets one
      now (with open: false, it doesn't). The owner's own work needs none. */
  check(kind, id, { open = true } = {}) {
    const handler = this.kinds[kind];
    need(handler, `Unknown kind of work "${kind}".`);
    const d = handler.describe(id);
    if (d.by === OWNER) return { ok: true, round: null };
    const rev = handler.revision ? handler.revision(id) : null;
    const counts = r => !!(r.review && SETTLED.has(r.review.status) && (rev == null || r.review.revision === rev));
    let round = this.about(kind, id);
    if (!round) {
      /* A meeting cancelled after it cleared (say, its forecast was cancelled) still cleared the work. */
      const gone = this.last(kind, id);
      if (gone && counts(gone)) return { ok: true, round: gone.id };
      if (gone) return { ok: false, round: gone.id, why: `${id}'s meeting (${gone.id}) was cancelled: ${gone.note || 'no reason given.'}` };
      if (!open) return { ok: false, round: null, why: `${id} has no meeting yet.` };
      round = this.convene(kind, id);
    }
    if (counts(round)) return { ok: true, round: round.id };
    return { ok: false, round: round.id, why: this.waitsFor(round) };
  }

  /** What a meeting on work waits for, in a sentence. */
  waitsFor(round) {
    const w = round.work;
    const head = `${w.id} waits for its meeting (${round.id})`;
    if (round.state === 'round1' || round.state === 'round2') {
      const names = this.waitingOn(round);
      return `${head}: round ${round.state === 'round1' ? 1 : 2}, ${names.length ? `waiting for ${and(names)} to seal${round.state === 'round2' ? ' again' : ''}` : 'with nobody left to seal; the owner can close it'}.`;
    }
    const r = round.review;
    if (r && r.status === 'answers') {
      return `${head}: ${w.by} still answers ${plural(r.toAnswer.filter(f => !r.answers[f]).length, 'finding')} of the others, with meeting_answer.`;
    }
    if (r && r.status === 'blocked') {
      return `${w.id} is blocked: ${r.tally.object} of the ${plural(r.reviewers, 'other agent')} object in ${round.id}. Redo it with their findings in mind, or the owner overrules them (harness overrule ${round.id}).`;
    }
    return `${head}.`;
  }

  /** Round 1: your opinion and findings and, with a forecast, your probability. Sealed: nobody sees them
      until everyone has sealed. */
  seal(actor, roundId, { stance, reason, findings, probability, evidence } = {}) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(round.invited.includes(actor), 'You weren’t invited to this meeting.', 'forbidden');
      need(round.state === 'round1', round.state === 'round2'
        ? 'Round 1 is closed. Seal round 2 with meeting_reseal.' : 'This meeting is closed.', 'conflict');
      const key = `${roundId}:${actor}`;
      need(!this.h.store.get('estimate', key), 'You already sealed round 1. A sealed entry can’t change: round 2 is where you can change your mind.', 'conflict');
      const r1 = { token: token() };
      if (round.work || (stance != null && stance !== '')) r1.stance = asStance(stance);
      if (forecasts(round)) r1.p = asProbability(probability);
      r1.reason = clean(reason, 240);
      need(r1.reason, round.work ? 'Add the reason for your opinion, in one line.' : 'Add your reason in one line.');
      r1.evidence = asEvidence(evidence);
      r1.findings = this.asFindings(findings, r1.token);
      r1.at = this.h.now();
      this.h.store.insert('estimate', key, { round: roundId, agent: actor, r1 }, this.h.now());
      this.h.log(actor, 'meeting.sealed', roundId, { round: 1 });
      if (!this.waitingOn(round).length) this.closeRound1(SYSTEM, roundId);
      return this.view(actor, roundId);
    });
  }

  asFindings(raw, tok) {
    const items = list(raw);
    need(items.length <= MAX_FINDINGS, `At most ${MAX_FINDINGS} findings: keep the ones that matter most.`);
    return items.map((f, i) => {
      const item = typeof f === 'string' ? { text: f } : f;
      need(item && typeof item === 'object', 'Each finding is { text, importance, ref, evidence }, or just its text.');
      const text = clean(item.text, 400);
      need(text, 'Each finding needs its text: what you found, in a sentence or two.');
      const importance = item.importance == null || item.importance === '' ? 'minor' : String(item.importance);
      need(importance === 'major' || importance === 'minor', 'A finding is major (it matters for whether the work should go ahead) or minor.');
      const out = { id: `${tok}-${i + 1}`, text, importance };
      const ref = clean(item.ref, 80);
      if (ref) {
        need(this.h.pve.resolve(ref), `${ref} doesn't exist. A finding's ref is an item in a PvE, like business:R2.`, 'not_found');
        out.ref = ref;
      }
      const ev = asEvidence(item.evidence);
      if (ev) out.evidence = ev;
      return out;
    });
  }

  mayClose(actor, round) {
    if (actor === SYSTEM || actor === OWNER) return;
    need(!round.work && actor === round.openedBy, round.work
      ? 'Only the owner can close a meeting on work early: everyone invited gets their say.'
      : 'Only the owner or whoever opened the round can close it.', 'forbidden');
  }

  /** Stops waiting for round 1 and reveals it. The harness does this when the last invited agent seals;
      the owner can do it earlier, and so can whoever opened a plain round. */
  closeRound1(actor, roundId) {
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      this.mayClose(actor, round);
      need(round.state === 'round1', 'Round 1 is already closed.', 'conflict');
      need(this.seals(roundId).length > 0, 'Nobody has sealed round 1 yet.', 'conflict');
      round.state = 'round2';
      round.revealedAt = this.h.now();
      this.h.store.put('round', roundId, round, this.h.now());
      this.h.log(actor, 'meeting.revealed', roundId, { sealed: this.seals(roundId).length });
      return round;
    });
  }

  /** Round 2, after the reveal: your final opinion, the findings of others you agree with, the argument
      that moved you most and, with a forecast, your probability now. */
  reseal(actor, roundId, { stance, agree, moved, probability } = {}) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(round.state === 'round2', round.state === 'round1' ? 'Round 2 starts after everyone has sealed round 1.' : 'This meeting is closed.', 'conflict');
      const key = `${roundId}:${actor}`;
      const record = this.h.store.get('estimate', key);
      need(record, 'You didn’t seal round 1, so you can’t take part in round 2.', 'forbidden');
      need(!record.r2, 'You already sealed round 2.', 'conflict');
      const others = this.seals(roundId).filter(e => e.agent !== actor);
      const r2 = { token: token() };
      if (record.r1.stance) r2.stance = stance == null || stance === '' ? record.r1.stance : asStance(stance);
      if (forecasts(round)) r2.p = asProbability(probability);
      const ids = others.map(e => e.r1.token);
      const what = moved == null || moved === '' ? 'none' : String(moved);
      need(what === 'none' || ids.includes(what), `"moved" is the id of another agent's round 1 entry (${ids.join(', ') || 'none yet'}), or "none".`);
      r2.moved = what;
      const theirs = new Set(others.flatMap(e => (e.r1.findings || []).map(f => f.id)));
      const agreed = [...new Set(list(agree).map(String))];
      for (const f of agreed) need(theirs.has(f), `"${f}" isn't a finding of another agent here. Theirs: ${[...theirs].join(', ') || 'none'}.`);
      r2.agree = agreed;
      r2.at = this.h.now();
      record.r2 = r2;
      this.h.store.put('estimate', key, record, this.h.now());
      this.h.log(actor, 'meeting.sealed', roundId, { round: 2 });
      if (!this.waitingOn(this.get(roundId)).length) this.closeRound2(SYSTEM, roundId);
      return this.view(actor, roundId);
    });
  }

  /** Ends round 2 and gives the meeting its answer: the verdict on the work, and the group's forecast.
      Anyone who didn't seal round 2 keeps their round 1 entry. */
  closeRound2(actor, roundId) {
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      this.mayClose(actor, round);
      need(round.state === 'round2', round.state === 'round1' ? 'Close round 1 first.' : 'Round 2 is already closed.', 'conflict');
      const all = this.seals(roundId);
      round.state = 'answered';
      if (forecasts(round)) {
        round.answer = {
          round1: median(all.map(e => e.r1.p)),
          round2: median(all.map(e => (e.r2 ? e.r2.p : e.r1.p))),
          n: all.length,
        };
      }
      round.answeredAt = this.h.now();
      if (round.work) round.review = verdict(round, all);
      this.h.store.put('round', roundId, round, this.h.now());
      this.h.log(actor, 'meeting.answered', roundId, { n: all.length, ...(round.review ? { verdict: round.review.status, ...round.review.tally } : {}) });
      if (round.review) this.after(round, actor);
      return this.get(roundId);
    });
  }

  /** The author answers the findings of the others: changed (the work was changed for it) or kept (the
      work stays as it is, and why). When every finding has its answer, the meeting clears and the work
      counts. On blocked work the answers are kept for the owner to read. */
  answer(actor, roundId, { answers } = {}) {
    this.h.requireActor(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(round.work, 'This round reviews no work, so there is nothing to answer.', 'conflict');
      need(actor === round.work.by || actor === OWNER, `Only the author of ${round.work.id} (${round.work.by}) answers its findings.`, 'forbidden');
      need(round.review, 'Findings are answered after round 2.', 'conflict');
      need(round.review.status === 'answers' || round.review.status === 'blocked', `This meeting is already ${round.review.status}.`, 'conflict');
      const open = new Set(round.review.toAnswer);
      const given = list(answers);
      need(given.length, `Give the answers as a list of { finding, action: changed or kept, note }. To answer: ${round.review.toAnswer.join(', ') || 'none'}.`);
      for (const a of given) {
        need(a && typeof a === 'object' && open.has(a.finding), `"${a && a.finding}" isn't a finding to answer here. To answer: ${round.review.toAnswer.join(', ') || 'none'}.`);
        need(a.action === 'changed' || a.action === 'kept', 'action is changed (you changed the work for it) or kept (the work stays as it is; say why).');
        const note = clean(a.note, 300);
        need(note, `Say what you changed for ${a.finding}, or why the work stays as it is.`);
        round.review.answers[a.finding] = { action: a.action, note, by: actor, at: this.h.now() };
      }
      const left = round.review.toAnswer.filter(f => !round.review.answers[f]);
      this.h.log(actor, 'meeting.responded', roundId, { answered: given.length, left: left.length });
      if (!left.length && round.review.status === 'answers') {
        round.review.status = 'cleared';
        this.after(round, actor);
      } else {
        this.h.store.put('round', roundId, round, this.h.now());
      }
      return this.view(actor, roundId);
    });
  }

  /** The owner lets blocked work go on anyway. */
  overrule(actor, roundId, note) {
    this.h.requireOwner(actor, 'Only the owner can overrule a meeting.');
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(round.review && round.review.status === 'blocked', `Only a blocked meeting can be overruled; ${roundId} is ${round.review ? round.review.status : round.state}.`, 'conflict');
      round.review.status = 'overruled';
      round.review.note = clean(note, 500) || 'The owner overruled the objections.';
      this.after(round, OWNER);
      return this.view(OWNER, roundId);
    });
  }

  /** What follows a verdict: cleared work goes on, blocked work stops. */
  after(round, actor) {
    const handler = this.kinds[round.work.kind] || {};
    const status = round.review.status;
    const work = `${round.work.kind} ${round.work.id}`;
    if (SETTLED.has(status)) {
      round.review.settledAt = this.h.now();
      if (handler.revision) round.review.revision = handler.revision(round.work.id);
      if (!forecasts(round)) round.state = 'closed';
      this.h.store.put('round', round.id, round, this.h.now());
      this.h.log(actor, `meeting.${status}`, round.id, { work });
      this.follow(round, handler.cleared);
    } else {
      this.h.store.put('round', round.id, round, this.h.now());
      if (status === 'blocked') {
        this.h.log(actor, 'meeting.blocked', round.id, { work, object: round.review.tally.object, of: round.review.reviewers });
        this.follow(round, handler.blocked);
      }
    }
  }

  /** Carries the work on. If it can't go on any more (say, the PvE changed and a proposal no longer
      applies), only that step is taken back: the work is marked failed, with the reason. */
  follow(round, fn) {
    if (!fn) return;
    try {
      this.h.store.attempt(() => fn(round));
    } catch (error) {
      if (!(error instanceof HarnessError)) throw error;
      const handler = this.kinds[round.work.kind] || {};
      if (handler.failed) handler.failed(round, error.message);
      this.h.log(SYSTEM, 'meeting.followup_failed', round.id, { work: `${round.work.kind} ${round.work.id}`, message: error.message });
    }
  }

  /** Scores a forecast. The owner resolves by hand; experiments resolve their own. */
  resolve(actor, roundId, outcome, { note } = {}) {
    need(actor === OWNER || actor === SYSTEM, 'Only the owner resolves a round by hand. Rounds linked to an experiment resolve themselves.', 'forbidden');
    const o = outcome === true || outcome === 1 || outcome === 'yes' ? 1 : outcome === false || outcome === 0 || outcome === 'no' ? 0 : null;
    need(o !== null, 'The outcome is yes or no.');
    return this.h.store.tx(() => {
      let round = this.get(roundId);
      need(forecasts(round), `${roundId} reviews work and has no forecast to score.`, 'conflict');
      need(OPEN.has(round.state), `This round is already ${round.state}.`, 'conflict');
      if (round.state === 'round1') {
        if (!this.seals(roundId).length) return this.void(actor, roundId, 'Nobody sealed an estimate before the answer was known.');
        this.closeRound1(SYSTEM, roundId);
      }
      round = this.get(roundId);
      if (round.state === 'round2') this.closeRound2(SYSTEM, roundId);
      round = this.get(roundId);
      const at = this.h.now();
      const kind = questionKind(round);
      for (const e of this.seals(roundId)) {
        const final = e.r2 ? e.r2.p : e.r1.p;
        e.score = { outcome: o, round1: brier(e.r1.p, o), final: brier(final, o), kind, at };
        this.h.store.put('estimate', `${roundId}:${e.agent}`, e, at);
      }
      round.state = 'resolved';
      round.outcome = o;
      round.resolvedAt = at;
      round.resolvedBy = actor;
      round.note = clean(note, 500);
      round.groupScore = { round1: brier(round.answer.round1, o), round2: brier(round.answer.round2, o) };
      this.h.store.put('round', roundId, round, at);
      this.h.log(actor, 'meeting.resolved', roundId, { outcome: o });
      return round;
    });
  }

  /** Cancels a meeting without scoring it. Work whose meeting is cancelled before it cleared is withdrawn,
      unless a new version of it replaces it (replaced). */
  void(actor, roundId, reason, { replaced = false } = {}) {
    need(actor === OWNER || actor === SYSTEM, 'Only the owner can cancel a round.', 'forbidden');
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(OPEN.has(round.state), `This round is already ${round.state}.`, 'conflict');
      round.state = 'void';
      round.note = clean(reason, 500);
      round.resolvedAt = this.h.now();
      if (replaced) round.replaced = true;
      this.h.store.put('round', roundId, round, this.h.now());
      this.h.log(actor, 'meeting.voided', roundId, { reason: round.note, ...(replaced ? { replaced } : {}) });
      if (round.work && !replaced && !(round.review && SETTLED.has(round.review.status))) this.follow(round, (this.kinds[round.work.kind] || {}).voided);
      return round;
    });
  }

  /** The author takes back work whose meeting hasn't cleared: the meeting is cancelled and the work
      withdrawn. The owner can do it too. */
  withdraw(actor, roundId, reason) {
    this.h.requireActor(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(round.work, 'This round reviews no work, so there is nothing to withdraw.', 'conflict');
      need(actor === round.work.by || actor === OWNER, `Only the author of ${round.work.id} (${round.work.by}) or the owner can withdraw it.`, 'forbidden');
      need(OPEN.has(round.state) && !(round.review && SETTLED.has(round.review.status)), `${round.work.id}'s meeting has already ${round.review ? round.review.status : round.state}.`, 'conflict');
      return this.void(SYSTEM, roundId, clean(reason, 500) || `${actor === OWNER ? 'The owner' : round.work.by} withdrew ${round.work.id}.`);
    });
  }

  /** Closes meetings nobody active is left to seal. Called when an agent is suspended. */
  sweep() {
    for (const r of this.h.store.all('round')) {
      if (r.state !== 'round1' && r.state !== 'round2') continue;
      if (this.waitingOn(r).length) continue;
      if (r.state === 'round1') {
        if (!this.seals(r.id).length) continue;
        this.closeRound1(SYSTEM, r.id);
      }
      const now = this.get(r.id);
      if (now.state === 'round2' && !this.waitingOn(now).length) this.closeRound2(SYSTEM, r.id);
    }
  }

  /** What this actor may see. Entries stay sealed until the reveal and carry no names; the owner sees
      names once the meeting is over. */
  view(actor, roundId) {
    const round = this.get(roundId);
    const all = this.seals(roundId);
    const mine = actor !== OWNER ? all.find(e => e.agent === actor) : null;
    const author = round.work ? round.work.by : null;
    const out = {
      id: round.id, question: round.question, context: round.context, state: round.state,
      work: round.work || null, forecast: forecasts(round), link: round.link, openedBy: round.openedBy,
      invited: round.invited.length, sealedRound1: all.length, sealedRound2: all.filter(e => e.r2).length,
    };
    if (round.state === 'round1' || round.state === 'round2') out.waitingOn = this.waitingOn(round);
    if (actor !== OWNER) out.invitedYou = round.invited.includes(actor);
    if (mine) {
      out.yours = { round1: entry(mine.r1, { full: true }), round2: mine.r2 ? later(mine.r2) : null, score: mine.score || null };
    }
    const mayLook = actor === OWNER || !!mine;
    if (round.revealedAt && mayLook) {
      const named = actor === OWNER && (round.state === 'resolved' || round.state === 'closed');
      const pool = [...all].sort((a, b) => a.r1.token.localeCompare(b.r1.token));
      out.round1 = pool.map(e => ({ ...entry(e.r1), ...(author && e.agent === author ? { author: true } : {}), ...(named ? { agent: e.agent } : {}) }));
      if (forecasts(round)) {
        const ps = all.map(e => e.r1.p);
        out.spread = { low: pctOf(Math.min(...ps)), median: pctOf(median(ps)), high: pctOf(Math.max(...ps)) };
      }
      out.minority = minority(all, forecasts(round));
      const agreed = {};
      for (const e of all) for (const f of (e.r2 && e.r2.agree) || []) agreed[f] = (agreed[f] || 0) + 1;
      const answers = (round.review && round.review.answers) || {};
      out.findings = pool.flatMap(e => (e.r1.findings || []).map(f => ({
        ...f, from: e.r1.token, agreed: agreed[f.id] || 0,
        ...(author && e.agent === author ? { byAuthor: true } : {}),
        ...(answers[f.id] ? { answer: { action: answers[f.id].action, note: answers[f.id].note } } : {}),
      }))).sort((a, b) => (a.importance === b.importance ? 0 : a.importance === 'major' ? -1 : 1) || b.agreed - a.agreed);
    }
    if (round.answeredAt && mayLook) {
      const counts = {};
      for (const e of all) if (e.r2 && e.r2.moved !== 'none') counts[e.r2.moved] = (counts[e.r2.moved] || 0) + 1;
      out.round2 = [...all].filter(e => e.r2).sort((a, b) => a.r2.token.localeCompare(b.r2.token)).map(e => later(e.r2));
      out.movedMost = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n }));
      if (round.answer) out.answer = { round1: pctOf(round.answer.round1), round2: pctOf(round.answer.round2) };
    }
    if (round.review) {
      const r = round.review;
      out.review = {
        status: r.status, opinions: r.tally, reviewers: r.reviewers,
        toAnswer: r.toAnswer.filter(f => !r.answers[f]).length,
        ...(r.revision != null ? { revision: r.revision } : {}),
        ...(r.note ? { note: r.note } : !r.reviewers ? { note: 'No other agent took part, so nobody else reviewed this work.' } : {}),
      };
    }
    if (round.state === 'resolved') {
      out.outcome = round.outcome ? 'yes' : 'no';
      out.groupScore = round.groupScore;
    }
    if (round.state === 'void') {
      if (round.note) out.note = round.note;
      if (round.replaced) out.replaced = true;
    }
    const next = this.nextFor(actor, round, mine);
    if (next) out.next = next;
    return out;
  }

  nextFor(actor, round, mine) {
    const r = round.review;
    if (actor === OWNER) {
      return r && r.status === 'blocked'
        ? `Most of the other agents object. Read their findings; to let the work go on anyway: harness overrule ${round.id} --note "why"` : null;
    }
    if (round.state === 'round1' && round.invited.includes(actor) && !mine) {
      return round.work
        ? `Seal your opinion with meeting_seal: support, change or object, a one-line reason, and your findings, each major or minor${forecasts(round) ? ', plus your forecast from 0 to 100' : ''}. You see the others only after everyone has sealed.`
        : 'Seal your estimate with meeting_seal: a probability from 0 to 100, a one-line reason and your evidence. You will see the others only after everyone has sealed.';
    }
    if (round.state === 'round2' && mine && !mine.r2) {
      return round.work
        ? `Read every opinion and finding, then seal round 2 with meeting_reseal: your final opinion, the findings of others you agree with (by id), the entry that moved you most (or "none")${forecasts(round) ? ' and your forecast now' : ''}.`
        : 'Read every argument, then seal round 2 with meeting_reseal. Say which argument moved you most, by its id, or "none".';
    }
    if (r && actor === round.work.by) {
      if (r.status === 'answers') return `Answer every finding of the others with meeting_answer: changed (you changed the work for it) or kept (say why). Then ${round.work.id} counts.`;
      if (r.status === 'blocked') return `Most of the other agents object, so ${round.work.id} stops here. Redo it with their findings in mind, or wait for the owner to overrule them.`;
    }
    return null;
  }

  list(actor, { state } = {}) {
    return this.h.store.all('round')
      .filter(r => !state || r.state === state)
      .map(r => {
        const mine = actor !== OWNER ? this.h.store.get('estimate', `${r.id}:${actor}`) : null;
        let waiting = null;
        if (actor !== OWNER) {
          if (r.state === 'round1' && r.invited.includes(actor) && !mine) waiting = 'round 1';
          else if (r.state === 'round2' && mine && !mine.r2) waiting = 'round 2';
          else if (r.review && r.review.status === 'answers' && r.work.by === actor) waiting = 'your answers';
        }
        return { id: r.id, question: r.question, state: r.state, work: r.work || null, review: r.review ? r.review.status : null, link: r.link, waitingForYou: waiting };
      });
  }

  /** One agent's record over its last `last` scored forecasts. See trackRecord. */
  record(agentId, { last = 50 } = {}) {
    const scored = this.h.store.all('estimate')
      .filter(e => e.agent === agentId && e.score)
      .sort((a, b) => a.score.at.localeCompare(b.score.at))
      .slice(-last);
    return { agent: agentId, ...trackRecord(scored.map(e => e.score)) };
  }

  /** Did talking help? Group answers before and after the reveal, on resolved rounds. */
  teamRecord() {
    const rounds = this.h.store.all('round').filter(r => r.state === 'resolved');
    return {
      resolved: rounds.length,
      round2BeatRound1: rounds.filter(r => r.groupScore.round2 < r.groupScore.round1).length,
      round2WorseThanRound1: rounds.filter(r => r.groupScore.round2 > r.groupScore.round1).length,
      brierRound1: mean(rounds.map(r => r.groupScore.round1)),
      brierRound2: mean(rounds.map(r => r.groupScore.round2)),
    };
  }
}

/** The verdict on work: the final opinions of everyone except the author. More than half against blocks
    it; otherwise the author answers the findings of the others, if there are any. */
function verdict(round, all) {
  const others = all.filter(e => e.agent !== round.work.by);
  const tally = { support: 0, change: 0, object: 0 };
  for (const e of others) tally[(e.r2 && e.r2.stance) || e.r1.stance || 'support'] += 1;
  const toAnswer = others.flatMap(e => (e.r1.findings || []).map(f => f.id));
  const blocked = tally.object * 2 > others.length;
  return { status: blocked ? 'blocked' : toAnswer.length ? 'answers' : 'cleared', tally, reviewers: others.length, toAnswer, answers: {} };
}

/** A round 1 entry as others see it: no findings (they are listed apart), unless it is your own. */
function entry(r, { full = false } = {}) {
  return {
    id: r.token,
    ...(r.stance ? { stance: r.stance } : {}),
    ...(r.p != null ? { probability: pctOf(r.p) } : {}),
    reason: r.reason, evidence: r.evidence || null,
    ...(full ? { findings: r.findings || [] } : { findings: (r.findings || []).length }),
  };
}

function later(r) {
  return { ...(r.stance ? { stance: r.stance } : {}), ...(r.p != null ? { probability: pctOf(r.p) } : {}), moved: r.moved, agree: r.agree || [] };
}

/** Questions are compared with others of their kind: "will this version win", "will nothing win", or
    anything else the owner resolves by hand. */
export function questionKind(round) {
  if (!round.link) return 'other';
  return round.link.resolvesWhen === 'no_winner' ? 'no_winner' : 'winner';
}

/** A track record from scores ({ round1, final, outcome, kind }, oldest first).
    skill: how much better the sealed round 1 forecasts were than the best fixed guess for the same
    questions: always saying how often that kind of question came true (smoothed with Laplace's rule).
    0 is no better, 1 is perfect, below 0 is worse. No fixed guess can show skill, however well it
    matches the base rate: only telling what will happen from what won't counts. Earned autonomy uses
    the sealed round only. Round 2 comes after seeing everyone else's, so copying the group earns
    nothing. skillVs50 compares with always saying 50% instead. */
export function trackRecord(scores) {
  const sealed = mean(scores.map(s => s.round1));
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
  /* How sure is the skill? Its standard error, from the round-by-round gains over the fixed guess. */
  const gains = scores.map((s, i) => refs[i] - s.round1);
  const g = mean(gains);
  const spread = gains.length > 1 ? Math.sqrt(gains.reduce((t, x) => t + (x - g) ** 2, 0) / (gains.length - 1)) : null;
  return {
    resolved: scores.length,
    brier: sealed,
    referenceBrier: reference,
    skill: vs(sealed, reference),
    skillSE: spread == null || !reference ? null : spread / Math.sqrt(gains.length) / reference,
    skillVs50: vs(sealed, 0.25),
    brierAfterReveal: after,
    skillAfterReveal: vs(after, reference),
    revealHelped: scores.filter(s => s.final < s.round1).length,
    revealHurt: scores.filter(s => s.final > s.round1).length,
  };
}

/** The strongest argument against the rest. With a forecast: the estimate furthest from the median, at
    least 15 points away. On work: an opinion other than the most common one, objections first. The
    strongest evidence goes first either way. */
function minority(all, forecast) {
  if (all.length < 3) return null;
  const rank = e => (e.r1.evidence ? RANK[e.r1.evidence.kind] : 0);
  let far, weight;
  if (forecast) {
    const m = median(all.map(e => e.r1.p));
    far = all.filter(e => Math.abs(e.r1.p - m) >= 0.15);
    weight = e => Math.abs(e.r1.p - m);
  } else {
    const counts = {};
    for (const e of all) if (e.r1.stance) counts[e.r1.stance] = (counts[e.r1.stance] || 0) + 1;
    const top = Math.max(0, ...Object.values(counts));
    far = all.filter(e => e.r1.stance && counts[e.r1.stance] < top);
    weight = e => (e.r1.stance === 'object' ? 2 : e.r1.stance === 'change' ? 1 : 0);
  }
  if (!far.length) return null;
  far.sort((a, b) => rank(b) - rank(a) || weight(b) - weight(a));
  return entry(far[0].r1);
}
