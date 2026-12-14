/* Meeting, for agents: sealed forecasts, an anonymous reveal, a second round, and a Brier score once
   the answer is known. The protocol follows the Meeting app:
   1. Round 1: each invited agent seals a probability with a one-line reason and its evidence.
      Nobody sees anything until everyone has sealed (or the round is closed).
   2. The reveal shows every estimate and reason without names, in random order, plus the strongest
      minority argument.
   3. Round 2: each agent seals again and says which argument moved it most. The median of round 2
      is the group answer.
   4. When the outcome is known, every estimate gets a Brier score. Scores build each agent's track
      record, and the track record decides how much the agent may do alone (autonomy.js). */
import { randomBytes } from 'node:crypto';
import { need, clean, list, OWNER, SYSTEM } from './util.js';
import { brier, median, mean } from './stats.js';
import { ENDED } from './experiments.js';

export const EVIDENCE_KINDS = { data: 'Data or result', past: 'Past outcome', doc: 'Document', exp: 'Experience only' };
const RANK = { data: 4, past: 3, doc: 2, exp: 1 };
const OPEN = new Set(['round1', 'round2', 'answered']);

const token = () => randomBytes(4).toString('hex');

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

const pctOf = p => Math.round(p * 1000) / 10;

export class Meeting {
  constructor(h) { this.h = h; }

  get(id) {
    const round = this.h.store.get('round', id);
    need(round, `There is no round "${id}".`, 'not_found');
    return round;
  }

  estimates(roundId) {
    return this.h.store.all('estimate').filter(e => e.round === roundId);
  }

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
      let link = null;
      if (experiment) {
        const exp = this.h.experiments.get(experiment);
        need(!ENDED.includes(exp.status), 'That experiment has ended. Forecasts are sealed before results exist.', 'conflict');
        need(!this.h.experiments.hasData(exp), 'That experiment already has data. Forecasts are sealed before results come in.', 'conflict');
        const when = resolvesWhen || `winner:${exp.variants[1].id}`;
        const valid = when === 'no_winner' || exp.variants.some(v => `winner:${v.id}` === when && v.id !== exp.variants[0].id);
        need(valid, `resolvesWhen is "winner:" plus a version other than the control (${exp.variants.slice(1).map(v => v.id).join(', ')}), or "no_winner".`);
        link = { experiment: exp.id, resolvesWhen: when };
      }
      const id = `round-${this.h.store.next('round')}`;
      const round = {
        id, question, context: clean(context, 2000), openedBy: actor, openedAt: this.h.now(),
        invited, state: 'round1', link, answer: null, outcome: null,
      };
      this.h.store.insert('round', id, round, this.h.now());
      this.h.log(actor, 'meeting.opened', id, { question, invited, link });
      return this.view(actor, id);
    });
  }

  estimate(actor, roundId, { probability, reason, evidence } = {}) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(round.invited.includes(actor), 'You weren’t invited to this round.', 'forbidden');
      need(round.state === 'round1', round.state === 'round2'
        ? 'Round 1 is closed. Seal your second estimate with meeting_reestimate.' : 'This round is closed.', 'conflict');
      const key = `${roundId}:${actor}`;
      need(!this.h.store.get('estimate', key), 'You already sealed round 1. A sealed estimate can’t change.', 'conflict');
      const p = asProbability(probability);
      const why = clean(reason, 240);
      need(why, 'Add your reason in one line.');
      const record = { round: roundId, agent: actor, r1: { p, reason: why, evidence: asEvidence(evidence), token: token(), at: this.h.now() } };
      this.h.store.insert('estimate', key, record, this.h.now());
      this.h.log(actor, 'meeting.sealed', roundId, { round: 1 });
      if (this.estimates(roundId).length >= round.invited.length) this.closeRound1(SYSTEM, roundId);
      return this.view(actor, roundId);
    });
  }

  /** The owner or whoever opened the round can stop waiting for the rest. */
  closeRound1(actor, roundId) {
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      if (actor !== SYSTEM) need(actor === OWNER || actor === round.openedBy, 'Only the owner or whoever opened the round can close it.', 'forbidden');
      need(round.state === 'round1', 'Round 1 is already closed.', 'conflict');
      need(this.estimates(roundId).length > 0, 'Nobody has sealed an estimate yet.', 'conflict');
      round.state = 'round2';
      round.revealedAt = this.h.now();
      this.h.store.put('round', roundId, round, this.h.now());
      this.h.log(actor, 'meeting.revealed', roundId, { sealed: this.estimates(roundId).length });
      return round;
    });
  }

  reestimate(actor, roundId, { probability, moved } = {}) {
    this.h.requireAgent(actor);
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(round.state === 'round2', round.state === 'round1' ? 'Round 2 starts after everyone has sealed round 1.' : 'This round is closed.', 'conflict');
      const key = `${roundId}:${actor}`;
      const record = this.h.store.get('estimate', key);
      need(record, 'You didn’t seal round 1, so you can’t take part in round 2.', 'forbidden');
      need(!record.r2, 'You already sealed round 2.', 'conflict');
      const p = asProbability(probability);
      const others = this.estimates(roundId).filter(e => e.agent !== actor).map(e => e.r1.token);
      const what = moved == null || moved === '' ? 'none' : String(moved);
      need(what === 'none' || others.includes(what), `"moved" is the id of another agent's round 1 argument (${others.join(', ') || 'none yet'}), or "none".`);
      record.r2 = { p, moved: what, token: token(), at: this.h.now() };
      this.h.store.put('estimate', key, record, this.h.now());
      this.h.log(actor, 'meeting.sealed', roundId, { round: 2 });
      if (this.estimates(roundId).every(e => e.r2)) this.closeRound2(SYSTEM, roundId);
      return this.view(actor, roundId);
    });
  }

  /** Ends round 2. Anyone who didn't seal it keeps their round 1 estimate. */
  closeRound2(actor, roundId) {
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      if (actor !== SYSTEM) need(actor === OWNER || actor === round.openedBy, 'Only the owner or whoever opened the round can close it.', 'forbidden');
      need(round.state === 'round2', round.state === 'round1' ? 'Close round 1 first.' : 'Round 2 is already closed.', 'conflict');
      const all = this.estimates(roundId);
      round.state = 'answered';
      round.answer = {
        round1: median(all.map(e => e.r1.p)),
        round2: median(all.map(e => (e.r2 ? e.r2.p : e.r1.p))),
        n: all.length,
      };
      round.answeredAt = this.h.now();
      this.h.store.put('round', roundId, round, this.h.now());
      this.h.log(actor, 'meeting.answered', roundId, { n: all.length });
      return round;
    });
  }

  /** Scores the round. The owner resolves by hand; experiments resolve their own rounds. */
  resolve(actor, roundId, outcome, { note } = {}) {
    need(actor === OWNER || actor === SYSTEM, 'Only the owner resolves a round by hand. Rounds linked to an experiment resolve themselves.', 'forbidden');
    const o = outcome === true || outcome === 1 || outcome === 'yes' ? 1 : outcome === false || outcome === 0 || outcome === 'no' ? 0 : null;
    need(o !== null, 'The outcome is yes or no.');
    return this.h.store.tx(() => {
      let round = this.get(roundId);
      need(OPEN.has(round.state), `This round is already ${round.state}.`, 'conflict');
      if (round.state === 'round1') {
        if (!this.estimates(roundId).length) return this.void(actor, roundId, 'Nobody sealed an estimate before the answer was known.');
        this.closeRound1(SYSTEM, roundId);
      }
      round = this.get(roundId);
      if (round.state === 'round2') this.closeRound2(SYSTEM, roundId);
      round = this.get(roundId);
      const at = this.h.now();
      const kind = questionKind(round);
      for (const e of this.estimates(roundId)) {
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

  /** Cancels a round without scoring it. */
  void(actor, roundId, reason) {
    need(actor === OWNER || actor === SYSTEM, 'Only the owner can cancel a round.', 'forbidden');
    return this.h.store.tx(() => {
      const round = this.get(roundId);
      need(OPEN.has(round.state), `This round is already ${round.state}.`, 'conflict');
      round.state = 'void';
      round.note = clean(reason, 500);
      round.resolvedAt = this.h.now();
      this.h.store.put('round', roundId, round, this.h.now());
      this.h.log(actor, 'meeting.voided', roundId, { reason: round.note });
      return round;
    });
  }

  /** What this actor may see. Values stay sealed until the reveal; names stay hidden from agents. */
  view(actor, roundId) {
    const round = this.get(roundId);
    const all = this.estimates(roundId);
    const mine = actor !== OWNER ? all.find(e => e.agent === actor) : null;
    const out = {
      id: round.id, question: round.question, context: round.context, state: round.state,
      link: round.link, openedBy: round.openedBy,
      invited: round.invited.length, sealedRound1: all.length, sealedRound2: all.filter(e => e.r2).length,
    };
    if (actor !== OWNER) out.invitedYou = round.invited.includes(actor);
    if (mine) {
      out.yours = {
        round1: { probability: pctOf(mine.r1.p), reason: mine.r1.reason, evidence: mine.r1.evidence, id: mine.r1.token },
        round2: mine.r2 ? { probability: pctOf(mine.r2.p), moved: mine.r2.moved } : null,
        score: mine.score || null,
      };
    }
    const mayLook = actor === OWNER || !!mine;
    if (round.state !== 'round1' && mayLook) {
      const named = actor === OWNER && round.state === 'resolved';
      const pool = [...all].sort((a, b) => a.r1.token.localeCompare(b.r1.token));
      out.round1 = pool.map(e => ({
        id: e.r1.token, probability: pctOf(e.r1.p), reason: e.r1.reason, evidence: e.r1.evidence,
        ...(named ? { agent: e.agent } : {}),
      }));
      const ps = all.map(e => e.r1.p);
      out.spread = { low: pctOf(Math.min(...ps)), median: pctOf(median(ps)), high: pctOf(Math.max(...ps)) };
      out.minority = minority(all);
      if (round.state === 'round2' && mine && !mine.r2) {
        out.next = 'Read every argument, then seal round 2 with meeting_reestimate. Say which argument moved you most, by its id, or "none".';
      }
    }
    if ((round.state === 'answered' || round.state === 'resolved') && mayLook) {
      const counts = {};
      for (const e of all) if (e.r2 && e.r2.moved !== 'none') counts[e.r2.moved] = (counts[e.r2.moved] || 0) + 1;
      out.round2 = [...all].filter(e => e.r2).sort((a, b) => a.r2.token.localeCompare(b.r2.token))
        .map(e => ({ probability: pctOf(e.r2.p), moved: e.r2.moved }));
      out.movedMost = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, n }));
      out.answer = { round1: pctOf(round.answer.round1), round2: pctOf(round.answer.round2) };
    }
    if (round.state === 'resolved') {
      out.outcome = round.outcome ? 'yes' : 'no';
      out.groupScore = round.groupScore;
    }
    if (round.state === 'round1' && actor !== OWNER && round.invited.includes(actor) && !mine) {
      out.next = 'Seal your estimate with meeting_estimate: a probability from 0 to 100, a one-line reason and your evidence. You will see the others only after everyone has sealed.';
    }
    return out;
  }

  list(actor, { state } = {}) {
    return this.h.store.all('round')
      .filter(r => !state || r.state === state)
      .map(r => {
        const mine = actor !== OWNER ? this.h.store.get('estimate', `${r.id}:${actor}`) : null;
        let waiting = null;
        if (actor !== OWNER && r.invited.includes(actor)) {
          if (r.state === 'round1' && !mine) waiting = 'round 1';
          else if (r.state === 'round2' && mine && !mine.r2) waiting = 'round 2';
        }
        return { id: r.id, question: r.question, state: r.state, link: r.link, waitingForYou: waiting };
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

/** The estimate furthest from the median, at least 15 points away, with the strongest evidence. */
function minority(all) {
  if (all.length < 3) return null;
  const m = median(all.map(e => e.r1.p));
  const far = all.filter(e => Math.abs(e.r1.p - m) >= 0.15);
  if (!far.length) return null;
  const rank = e => (e.r1.evidence ? RANK[e.r1.evidence.kind] : 0);
  far.sort((a, b) => rank(b) - rank(a) || Math.abs(b.r1.p - m) - Math.abs(a.r1.p - m));
  const e = far[0];
  return { id: e.r1.token, probability: pctOf(e.r1.p), reason: e.r1.reason, evidence: e.r1.evidence };
}
