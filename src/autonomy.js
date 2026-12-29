/* Earned autonomy, for the team. No agent acts alone: the team decides in meetings and acts as one, so
   the team earns its level, from its Meeting track record: how many of its answers (the median of round
   2) have been scored and how surely they beat the best fixed guess (see trackRecord in meeting.js). A
   level needs the skill to clear its bar with the policy's confidence, so a lucky streak isn't enough.
   The level sets what the team may do without asking: launch, spend up to a daily amount, and tighten
   or extend PvEs below the business one. Some things always need the owner, whatever the level. Each
   agent's own record is kept too, for the agent and the owner to see; it doesn't gate anything. */
import { need, OWNER, SYSTEM, TEAM, dayOf, clean, list, sentence } from './util.js';
import { normInv } from './stats.js';
import { reasonsOf } from './stakes.js';

export const DEFAULT_POLICY = {
  levels: [
    { level: 0, name: 'New', minResolved: 0, minSkill: null },
    { level: 1, name: 'Proven', minResolved: 10, minSkill: 0 },
    { level: 2, name: 'Trusted', minResolved: 20, minSkill: 0.05 },
    { level: 3, name: 'Autonomous', minResolved: 40, minSkill: 0.1 },
  ],
  confidence: 0.8,
  dailySpend: [0, 20, 100, 500],
  launchLevel: 1,
  pveLevel: 2,
  allowPriceTests: false,
  currency: 'EUR',
  /* Profit is the gold standard: without money from the test in the owner's sources, a test can't produce
     a winner and its forecasts aren't scored. */
  requireProfit: true,
  /* Organic growth (growth.js): the share of a researched growth's extra profit put back into it, and the
     most of the business budget that growth funds together may hold. */
  reinvest: 0.5,
  growthShare: 0.5,
  /* The team's size follows the business budget: one agent for every perAgent of the daily budget, at
     least min and at most max. Agents beyond that wait for a seat (see Harness.seats). */
  team: { perAgent: 50, min: 3, max: 12 },
  /* How many hours a meeting waits, at one stage, for an outside agent that connects by itself (outside.js)
     once everyone else is done. After that it goes on without it. 0 waits for as long as it takes. */
  patience: 24,
};

export const ALWAYS_OWNER = [
  'Changing the business PvE',
  'Relaxing, removing or rewording any requirement or constraint',
  'Changing what counts as success (preferences) or the scope',
  'Different prices for different people',
  'Anything that may reach minors',
  'Confirming that a declared deadline or stock count is true',
  'Spending above the business budget in the PvE',
];

/** The skill an agent has shown with the policy's confidence: its skill minus the uncertainty. */
export function provenSkill(record, policy = DEFAULT_POLICY) {
  if (record.skill == null) return null;
  const confidence = policy.confidence ?? DEFAULT_POLICY.confidence;
  return record.skill - (record.skillSE == null ? Infinity : normInv(confidence) * record.skillSE);
}

/** The highest level whose conditions the record meets, and every level below it. The proven skill
    must be above the bar: a fixed guess that happens to equal the base rate shows exactly 0. */
export function earnedLevel(record, policy = DEFAULT_POLICY) {
  const proven = provenSkill(record, policy);
  const qualifies = l => record.resolved >= l.minResolved && (l.minSkill == null || (proven != null && proven > l.minSkill));
  let earned = 0;
  for (const l of [...policy.levels].sort((a, b) => a.level - b.level)) {
    if (qualifies(l)) earned = l.level; else break;
  }
  return earned;
}

export class Autonomy {
  constructor(h) { this.h = h; }

  /** The team's level: earned from the team's record, capped by the owner if the owner set a cap. */
  team() {
    const policy = this.h.policy();
    const record = this.h.meeting.teamRecord();
    const earned = earnedLevel(record, policy);
    const cap = (this.h.store.get('meta', 'team') || {}).maxLevel;
    const level = cap != null ? Math.min(earned, cap) : earned;
    return this.describe(level, earned, record, { team: true, ...(cap != null ? { cap } : {}) });
  }

  /** An agent's own record, and the level it would have earned on it alone. Only for the agent and the
      owner to see: what the team may do comes from the team's record. */
  level(agentId) {
    const agent = this.h.agent(agentId);
    need(agent, `There is no agent "${agentId}".`, 'not_found');
    const record = this.h.meeting.record(agentId);
    const earned = earnedLevel(record, this.h.policy());
    return { agent: agentId, model: agent.model, ...this.describe(earned, earned, record, {}) };
  }

  describe(level, earned, record, extra) {
    const policy = this.h.policy();
    const info = policy.levels.find(l => l.level === level) || { name: String(level) };
    const next = policy.levels.find(l => l.level === earned + 1);
    return {
      ...extra, level, name: info.name, earned,
      cappedByOwner: level < earned,
      record,
      provenSkill: provenSkill(record, policy),
      limits: {
        dailySpend: policy.dailySpend[level] ?? 0,
        currency: policy.currency,
        launchAlone: level >= policy.launchLevel,
        changePvesBelowBusinessAlone: level >= policy.pveLevel,
      },
      next: next ? {
        level: next.level, name: next.name,
        needs: `${next.minResolved} scored forecasts${next.minSkill != null ? `, with skill above ${next.minSkill} at ${Math.round((policy.confidence ?? DEFAULT_POLICY.confidence) * 100)}% confidence` : ''}`,
      } : null,
    };
  }

  /** The owner caps the team's level, or lifts the cap (null). */
  capTeam(actor, maxLevel) {
    this.h.requireOwner(actor);
    need(maxLevel === null || (Number.isInteger(maxLevel) && maxLevel >= 0), 'The cap is a level number, or none.');
    this.h.store.put('meta', 'team', { maxLevel }, this.h.now());
    this.h.log(OWNER, 'team.capped', '', { maxLevel });
    return this.team();
  }

  gatePve(actor, doc, cls) {
    if (actor === OWNER) return { allowed: true, reasons: [] };
    const reasons = [];
    if (this.h.stopped()) reasons.push('The owner has stopped autonomous changes.');
    if (!doc.parent && cls !== 'create') reasons.push('The business PvE is the owner’s alone.');
    if (cls === 'relax') reasons.push('Relaxing, removing or rewording a requirement or constraint always needs the owner.');
    if (cls === 'scope') reasons.push('Changing the scope always needs the owner.');
    if (cls === 'objective') reasons.push('What counts as success is the owner’s choice.');
    if (cls === 'wish') reasons.push('What customers want, and how sure that is, is for the owner to confirm.');
    if ((cls === 'tighten' && doc.parent) || cls === 'create') {
      const l = this.team();
      const min = this.h.policy().pveLevel;
      if (l.level < min) reasons.push(`At level ${l.level} (${l.name}) this waits for the owner. From level ${min} the team can do it alone.`);
    }
    return { allowed: reasons.length === 0, reasons };
  }

  /** Spending already committed today: granted requests plus running experiments' daily spend. With
      team: true, only the team's (whatever an agent did is the team's); with growth: false, without
      money from growth funds. */
  committed({ team = false, growth = true } = {}) {
    const today = dayOf(this.h.now());
    const ours = by => !team || by !== OWNER;
    const granted = this.h.store.all('spend')
      .filter(s => s.status === 'granted' && s.day === today && ours(s.by) && (growth || !s.growth))
      .reduce((t, s) => t + s.amount, 0);
    const running = this.h.store.all('experiment')
      .filter(e => e.status === 'running' && e.launch && ours(e.launch.by))
      .reduce((t, e) => t + (e.launch.dailySpend || 0), 0);
    return granted + running;
  }

  /** The business budget, if the PvE sets one: a binding item with metric daily_spend. */
  budget() { return this.limit('daily_spend'); }

  /** The strictest limit with this name in any PvE, { limit, ref }, or null: a requirement or a constraint like
      "daily_spend <= 100", or "to_lose <= 200" for what the owner can miss in all (stakes.js). */
  limit(name) {
    let limit = null, ref = null;
    for (const doc of this.h.pve.all()) {
      for (const section of ['requirements', 'constraints']) {
        for (const item of doc[section]) {
          const m = item.metric;
          if (m && m.name === name && !m.per && (m.op === '<=' || m.op === '<') && (limit === null || m.value < limit)) {
            limit = m.value; ref = `${doc.id}:${item.id}`;
          }
        }
      }
    }
    return limit === null ? null : { limit, ref };
  }

  /** Can the owner, or the team (any other actor), commit `amount` more today? Today counts grants made
      today plus the daily spend of running experiments, and the business budget keeps what growth funds
      haven't spent yet today. Money from a growth fund (`growth`) doesn't count against the team's daily
      limit: the fund is the limit. Blocks are hard; reasons go to the owner. */
  gateSpend(actor, amount, { growth } = {}) {
    const blocks = [], reasons = [];
    if (!(amount > 0)) return { blocks, reasons };
    const policy = this.h.policy();
    if (this.h.stopped()) blocks.push('The owner has stopped all spending.');
    const budget = this.budget();
    const reserved = this.h.growth.reserved(growth);
    if (budget && this.committed() + reserved + amount > budget.limit + 1e-9) {
      blocks.push(`That would go over the business budget of ${budget.limit} ${policy.currency} a day (${budget.ref})${reserved ? `: ${reserved} ${policy.currency} of today's is set aside for organic growth` : ''}. Only the owner can change the PvE.`);
    }
    if (actor !== OWNER) {
      const l = this.team();
      if (growth) {
        if (!(l.limits.dailySpend > 0)) reasons.push(`At level ${l.level} (${l.name}) all of the team's spending waits for the owner, from growth funds too.`);
      } else {
        const ours = this.committed({ team: true, growth: false });
        if (ours + amount > l.limits.dailySpend) {
          reasons.push(`At level ${l.level} (${l.name}) the team can commit ${l.limits.dailySpend} ${policy.currency} a day alone; this would make ${ours + amount} today.`);
        }
      }
    }
    return { blocks, reasons };
  }

  /** Launch gate: rule approvals, the team's level and spending. small: what can be lost with it is small, and the
      owner said yes to that beforehand with what they can miss in all, so the team's level doesn't matter. */
  gateLaunch(actor, { dailySpend = 0, ruleApprovals = [], small = false } = {}) {
    const spend = this.gateSpend(actor, dailySpend);
    if (actor === OWNER) return { blocks: spend.blocks, reasons: [] };
    const reasons = ruleApprovals.map(a => a.message);
    if (this.h.stopped()) spend.blocks.push('The owner has stopped all launches.');
    if (small) return { blocks: spend.blocks, reasons };
    const l = this.team();
    const min = this.h.policy().launchLevel;
    if (l.level < min) reasons.push(`At level ${l.level} (${l.name}) launches wait for the owner. From level ${min} the team can launch alone.`);
    return { blocks: spend.blocks, reasons: [...reasons, ...spend.reasons] };
  }
}

/** Spending requests: every euro serves a requirement or preference, inside the budget and the agent's limit.
    A grant covers one day, the day it is granted. Ask again on another day; running experiments' daily
    spend counts every day they run. With `growth`, the money comes from that growth's fund. */
export class Spend {
  constructor(h) { this.h = h; }

  /** The owner spends directly, within the budget. An agent's request is its draft in the team's meeting
      on spending (from a growth's fund, the meeting on that fund): the team's pick goes ahead if the team
      gives it at least even odds of earning back more than it costs, and then the usual checks decide:
      granted within the team's limit, otherwise sent to the owner. When the owner said what they can miss in all, what
      is at stake decides instead (stakes.js): small amounts are granted side by side, and what comes in judges them;
      the owner decides on the rest. */
  request(actor, input = {}) {
    this.h.requireActor(actor);
    if (actor !== OWNER) {
      const subject = input.growth != null ? clean(String(input.growth), 40) : '';
      if (subject) this.h.growth.get(subject);
      return this.h.meeting.submit(actor, 'spend', subject, input);
    }
    const d = this.check(input, input.growth != null ? clean(String(input.growth), 40) : '');
    const cur = this.h.policy().currency;
    return this.h.store.tx(() => {
      const gate = this.h.autonomy.gateSpend(OWNER, d.amount, { growth: d.growth });
      const id = `spend-${this.h.store.next('spend')}`;
      if (gate.blocks.length) {
        this.h.log(OWNER, 'spend.blocked', id, { amount: d.amount, blocks: gate.blocks });
        return { id, granted: false, blocked: gate.blocks };
      }
      this.h.store.insert('spend', id, { id, by: OWNER, ...d, status: 'granted', day: dayOf(this.h.now()), createdAt: this.h.now() }, this.h.now());
      this.h.log(OWNER, 'spend.granted', id, { amount: d.amount, purpose: d.purpose, ...(d.growth ? { growth: d.growth } : {}) });
      return { id, granted: true, ...(d.growth ? { growth: d.growth, leftToday: this.h.growth.left(this.h.growth.get(d.growth)) } : {}), note: `${d.amount} ${cur} for today.` };
    });
  }

  /** A spending request, checked. Every euro serves an item in the PvE; money from a growth's fund stays
      within what the fund has left today. */
  check({ amount, purpose, serves } = {}, growth = '') {
    need(typeof amount === 'number' && amount > 0 && Number.isFinite(amount), 'The amount is a positive number: what to spend today.');
    purpose = clean(purpose, 500);
    need(purpose, 'Say what the money is for.');
    const refs = list(serves).map(r => clean(r, 80)).filter(Boolean);
    need(refs.length, 'Say which requirement or preference this spending serves, like ["business:P1"].');
    for (const r of refs) need(this.h.pve.resolve(r), `${r} doesn't exist.`, 'not_found');
    const cur = this.h.policy().currency;
    if (growth) {
      const g = this.h.growth.get(growth);
      need(g.status === 'funded', `${g.id} has no fund now. ${this.h.growth.view(g).next}`, 'conflict');
      const left = this.h.growth.left(g);
      need(amount <= left + 1e-9, `${g.id}'s fund has ${left} ${cur} left today. Ask for that much or less; anything more is ordinary spending, without growth.`, 'blocked');
    }
    return { amount, purpose, serves: refs, ...(growth ? { growth } : {}) };
  }

  /** What is at stake in spending, by what the harness knows itself: at least the amount. Money from a growth's fund is
      what that growth earned, so the fund is the limit of it (stakes.js). */
  stakes(growth, d) {
    const g = growth ? this.h.growth.get(growth) : null;
    return { ...(d ? { money: d.amount } : {}), ...(g ? { fund: g.status === 'funded' ? this.h.growth.left(g) : 0 } : {}) };
  }

  get(id) {
    const s = this.h.store.get('spend', id);
    need(s, `There is no spending request "${id}".`, 'not_found');
    return s;
  }

  /** What the team's meeting on spending decides. */
  forMeeting(growth, stakes = false) {
    const cur = this.h.policy().currency, tried = this.h.tries.lessons({ step: '', last: 3 });
    const before = `${tried.length ? ` What was tried before, newest first: ${tried.join(' ')}` : ''}${stakes ? ' Small amounts are spent side by side, one for each idea, and what comes in decides which one gets more.' : ''}`;
    if (growth) {
      const g = this.h.growth.get(growth);
      return { question: `What should the team spend from ${g.id}'s fund today?`, context: `${g.id}: organic growth on ${g.channel}. Left today: ${g.status === 'funded' ? `${this.h.growth.left(g)} ${cur}` : 'nothing'}.${before}` };
    }
    const budget = this.h.autonomy.budget();
    return {
      question: 'What should the team spend money on today?',
      context: `${budget ? `The business budget is ${budget.limit} ${cur} a day (${budget.ref}); ` : ''}${this.h.autonomy.committed()} ${cur} is committed today.${before}`,
    };
  }

  /** The team's meeting picked this spending and gives it at least even odds of earning back more than it
      costs: the usual checks decide, today. Granted within the team's limit, sent to the owner above it,
      refused when the budget, a fund or the stop button stops it. why: what makes its stakes high, and then it always
      goes to the owner. tried: the try it is a part of, and then its stakes are small, so no level has to allow it. */
  adopt(d, round, { why = null, tried = null } = {}) {
    const cur = this.h.policy().currency;
    const id = `spend-${this.h.store.next('spend')}`;
    const at = this.h.now();
    const record = { id, by: TEAM, ...d, meeting: round.id, ...(tried ? { tried } : {}), ...(why ? { why } : {}), day: dayOf(at), createdAt: at };
    const blocks = [];
    if (d.growth) {
      const g = this.h.growth.get(d.growth);
      if (g.status !== 'funded') blocks.push(`${g.id} has no fund now.`);
      else if (d.amount > this.h.growth.left(g) + 1e-9) blocks.push(`${g.id}'s fund has ${this.h.growth.left(g)} ${cur} left today.`);
    }
    const gate = this.h.autonomy.gateSpend(TEAM, d.amount, { growth: d.growth });
    blocks.push(...gate.blocks);
    if (blocks.length) {
      this.h.store.insert('spend', id, { ...record, status: 'refused', blocked: blocks, decidedAt: at }, at);
      this.h.log(SYSTEM, 'spend.blocked', id, { amount: d.amount, blocks });
      return { kind: 'spend', id, note: `Refused: ${blocks.join(' ')}` };
    }
    const reasons = why ? reasonsOf(d.stakes, why, cur) : tried ? [] : gate.reasons;
    if (reasons.length) {
      const approval = this.h.approvals.request(TEAM, {
        type: 'spend', subject: id, reasons,
        summary: `Spend ${d.amount} ${cur} for one day${d.growth ? `, from ${d.growth}'s fund` : ''}: ${sentence(d.purpose)} The team's meeting (${round.id}) picked it.`,
      });
      this.h.store.insert('spend', id, { ...record, status: 'pending', approval: approval.id }, at);
      return { kind: 'spend', id, waiting: approval.id, note: `Sent to the owner: ${reasons.join(' ')}` };
    }
    this.h.store.insert('spend', id, { ...record, status: 'granted', decidedAt: at }, at);
    this.h.log(TEAM, 'spend.granted', id, { amount: d.amount, purpose: d.purpose, ...(d.growth ? { growth: d.growth } : {}) });
    return { kind: 'spend', id, note: `Granted: ${d.amount} ${cur} for today.` };
  }

  list({ status } = {}) {
    return this.h.store.all('spend').filter(s => !status || s.status === status);
  }
}

export { SYSTEM };
