/* Earned autonomy. An agent's level comes from its Meeting track record: how many forecasts have been
   scored and how surely they beat the best fixed guess (see trackRecord in meeting.js). A level needs
   the skill to clear its bar with the policy's confidence, so a lucky streak isn't enough. The level
   sets what it may do without
   asking: launch, spend up to a daily amount, and tighten or extend PvEs below the business one.
   Some things always need the owner, whatever the level. */
import { need, OWNER, SYSTEM, dayOf, clean, list, opinions, sentence } from './util.js';
import { normInv } from './stats.js';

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

  level(agentId) {
    const agent = this.h.agent(agentId);
    need(agent, `There is no agent "${agentId}".`, 'not_found');
    const policy = this.h.policy();
    const record = this.h.meeting.record(agentId);
    const earned = earnedLevel(record, policy);
    const level = agent.maxLevel != null ? Math.min(earned, agent.maxLevel) : earned;
    const info = policy.levels.find(l => l.level === level) || { name: String(level) };
    const next = policy.levels.find(l => l.level === earned + 1);
    return {
      agent: agentId, model: agent.model, level, name: info.name, earned,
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

  gatePve(actor, doc, cls) {
    if (actor === OWNER) return { allowed: true, reasons: [] };
    const reasons = [];
    if (this.h.stopped()) reasons.push('The owner has stopped autonomous changes.');
    if (!doc.parent && cls !== 'create') reasons.push('The business PvE is the owner’s alone.');
    if (cls === 'relax') reasons.push('Relaxing, removing or rewording a requirement or constraint always needs the owner.');
    if (cls === 'scope') reasons.push('Changing the scope always needs the owner.');
    if (cls === 'objective') reasons.push('What counts as success is the owner’s choice.');
    if ((cls === 'tighten' && doc.parent) || cls === 'create') {
      const l = this.level(actor);
      const min = this.h.policy().pveLevel;
      if (l.level < min) reasons.push(`At level ${l.level} (${l.name}) this waits for the owner. From level ${min} you can do it alone.`);
    }
    return { allowed: reasons.length === 0, reasons };
  }

  /** Spending already committed today: granted requests plus running experiments' daily spend. With
      growth: false, without money from growth funds. */
  committed(by, { growth = true } = {}) {
    const today = dayOf(this.h.now());
    const granted = this.h.store.all('spend')
      .filter(s => s.status === 'granted' && s.day === today && (!by || s.by === by) && (growth || !s.growth))
      .reduce((t, s) => t + s.amount, 0);
    const running = this.h.store.all('experiment')
      .filter(e => e.status === 'running' && e.launch && (!by || e.launch.by === by))
      .reduce((t, e) => t + (e.launch.dailySpend || 0), 0);
    return granted + running;
  }

  /** The business budget, if the PvE sets one: a binding item with metric daily_spend. */
  budget() {
    let limit = null, ref = null;
    for (const doc of this.h.pve.all()) {
      for (const section of ['requirements', 'constraints']) {
        for (const item of doc[section]) {
          const m = item.metric;
          if (m && m.name === 'daily_spend' && !m.per && (m.op === '<=' || m.op === '<') && (limit === null || m.value < limit)) {
            limit = m.value; ref = `${doc.id}:${item.id}`;
          }
        }
      }
    }
    return limit === null ? null : { limit, ref };
  }

  /** Can this actor commit `amount` more today? Today counts grants made today plus the daily spend of
      running experiments, and the business budget keeps what growth funds haven't spent yet today. Money
      from a growth fund (`growth`) doesn't count against the agent's own daily limit: the fund is the
      limit. Blocks are hard; reasons go to the owner. */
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
      const l = this.level(actor);
      if (growth) {
        if (!(l.limits.dailySpend > 0)) reasons.push(`At level ${l.level} (${l.name}) all spending waits for the owner, from growth funds too.`);
      } else {
        const mine = this.committed(actor, { growth: false });
        if (mine + amount > l.limits.dailySpend) {
          reasons.push(`At level ${l.level} (${l.name}) you can commit ${l.limits.dailySpend} ${policy.currency} a day alone; this would make ${mine + amount} today.`);
        }
      }
    }
    return { blocks, reasons };
  }

  /** Launch gate: rule approvals, the agent's level and spending. */
  gateLaunch(actor, { dailySpend = 0, ruleApprovals = [] } = {}) {
    const spend = this.gateSpend(actor, dailySpend);
    if (actor === OWNER) return { blocks: spend.blocks, reasons: [] };
    const reasons = ruleApprovals.map(a => a.message);
    if (this.h.stopped()) spend.blocks.push('The owner has stopped all launches.');
    const l = this.level(actor);
    const min = this.h.policy().launchLevel;
    if (l.level < min) reasons.push(`At level ${l.level} (${l.name}) launches wait for the owner. From level ${min} you can launch alone.`);
    return { blocks: spend.blocks, reasons: [...reasons, ...spend.reasons] };
  }
}

/** Spending requests: every euro serves a requirement or preference, inside the budget and the agent's limit.
    A grant covers one day, the day it is granted. Ask again on another day; running experiments' daily
    spend counts every day they run. With `growth`, the money comes from that growth's fund. */
export class Spend {
  constructor(h) { this.h = h; }

  request(actor, { amount, purpose, serves, growth } = {}) {
    this.h.requireActor(actor);
    need(typeof amount === 'number' && amount > 0 && Number.isFinite(amount), 'The amount is a positive number: what you want to spend today.');
    purpose = clean(purpose, 500);
    need(purpose, 'Say what the money is for.');
    const refs = list(serves);
    need(refs.length, 'Say which requirement or preference this spending serves, like ["business:P1"].');
    for (const r of refs) need(this.h.pve.resolve(r), `${r} doesn't exist.`, 'not_found');
    const cur = this.h.policy().currency;
    if (growth != null) {
      const g = this.h.growth.get(clean(growth, 40));
      need(g.status === 'funded', `${g.id} has no fund now. ${this.h.growth.view(g).next}`, 'conflict');
      const left = this.h.growth.left(g);
      need(amount <= left + 1e-9, `${g.id}'s fund has ${left} ${cur} left today. Ask for that much or less; anything more is ordinary spending, without growth.`, 'blocked');
      growth = g.id;
    }
    return this.h.store.tx(() => {
      const gate = this.h.autonomy.gateSpend(actor, amount, { growth });
      const id = `spend-${this.h.store.next('spend')}`;
      const record = { id, by: actor, amount, purpose, serves: refs, ...(growth ? { growth } : {}), day: dayOf(this.h.now()), createdAt: this.h.now() };
      if (gate.blocks.length) {
        this.h.log(actor, 'spend.blocked', id, { amount, blocks: gate.blocks });
        return { id, granted: false, blocked: gate.blocks };
      }
      if (actor !== OWNER) {
        this.h.store.insert('spend', id, { ...record, status: 'meeting' }, this.h.now());
        this.h.log(actor, 'spend.requested', id, { amount, purpose, ...(growth ? { growth } : {}) });
        const round = this.h.meeting.convene('spend', id);
        return { id, granted: false, meeting: round.id, note: `Every agent gives its opinion and findings in ${round.id} first. When it clears, the usual checks decide: granted within your limit, otherwise sent to the owner.` };
      }
      if (gate.reasons.length) {
        const approval = this.h.approvals.request(actor, { type: 'spend', subject: id, reasons: gate.reasons, summary: `Spend ${amount} ${cur} for one day${growth ? `, from ${growth}'s fund` : ''}: ${purpose}` });
        this.h.store.insert('spend', id, { ...record, status: 'pending', approval: approval.id }, this.h.now());
        return { id, granted: false, waiting: approval.id, reasons: gate.reasons };
      }
      this.h.store.insert('spend', id, { ...record, status: 'granted' }, this.h.now());
      this.h.log(actor, 'spend.granted', id, { amount, purpose, ...(growth ? { growth } : {}) });
      return { id, granted: true, ...(growth ? { growth, leftToday: this.h.growth.left(this.h.growth.get(growth)) } : {}) };
    });
  }

  get(id) {
    const s = this.h.store.get('spend', id);
    need(s, `There is no spending request "${id}".`, 'not_found');
    return s;
  }

  /** What a meeting on a spending request is about. */
  forMeeting(id) {
    const s = this.get(id);
    const cur = this.h.policy().currency;
    return {
      by: s.by,
      question: `Should ${s.id} go ahead? ${s.amount} ${cur} for one day: ${sentence(s.purpose)}`,
      context: `It serves ${s.serves.join(', ')}${s.growth ? `, from ${s.growth}'s fund` : ''}.`,
    };
  }

  /** Its meeting cleared: the usual checks decide, today. Granted within the agent's limit, sent to the
      owner above it, refused when the budget or the stop button stops it. When the owner overruled the
      meeting, that was the owner's decision: only the budget and the stop button still count. */
  goAhead(id, round) {
    const s = this.get(id);
    if (s.status !== 'meeting' && s.status !== 'blocked') return s;
    const cur = this.h.policy().currency;
    const blocks = [];
    if (s.growth) {
      const g = this.h.growth.get(s.growth);
      if (g.status !== 'funded') blocks.push(`${g.id} has no fund now.`);
      else if (s.amount > this.h.growth.left(g) + 1e-9) blocks.push(`${g.id}'s fund has ${this.h.growth.left(g)} ${cur} left today.`);
    }
    const gate = this.h.autonomy.gateSpend(s.by, s.amount, { growth: s.growth });
    blocks.push(...gate.blocks);
    const at = this.h.now();
    if (blocks.length) {
      this.h.store.put('spend', id, { ...s, status: 'refused', blocked: blocks, decidedAt: at }, at);
      this.h.log(SYSTEM, 'spend.blocked', id, { amount: s.amount, blocks });
      return this.get(id);
    }
    if (gate.reasons.length && round.review.status !== 'overruled') {
      const approval = this.h.approvals.request(s.by, {
        type: 'spend', subject: id, reasons: gate.reasons,
        summary: `Spend ${s.amount} ${cur} for one day${s.growth ? `, from ${s.growth}'s fund` : ''}: ${sentence(s.purpose)} The agents' meeting (${round.id}): ${opinions(round.review.tally)}.`,
      });
      this.h.store.put('spend', id, { ...s, status: 'pending', approval: approval.id }, at);
      return this.get(id);
    }
    this.h.store.put('spend', id, { ...s, status: 'granted', day: dayOf(at), decidedAt: at }, at);
    this.h.log(s.by, 'spend.granted', id, { amount: s.amount, purpose: s.purpose, ...(s.growth ? { growth: s.growth } : {}) });
    return this.get(id);
  }

  /** A request its meeting blocked, cancelled or couldn't carry on. */
  mark(id, status, note) {
    const s = this.get(id);
    if (s.status !== 'meeting' && s.status !== 'blocked') return s;
    this.h.store.put('spend', id, { ...s, status, ...(note ? { note } : {}), decidedAt: this.h.now() }, this.h.now());
    return this.get(id);
  }

  list({ status } = {}) {
    return this.h.store.all('spend').filter(s => !status || s.status === status);
  }
}

export { SYSTEM };
