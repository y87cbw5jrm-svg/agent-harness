/* The harness: one workspace (a SQLite file, or a MemoryStore in a browser) and every part that works on it. Every method takes the
   actor first: "owner", or an agent's id. The MCP server gives each agent the same methods, with its
   own id filled in; the owner's command line uses "owner". */
import { Store } from './store.js';
import { need, fail, clean, dayOf, OWNER, SYSTEM, AGENT_ID, HarnessError } from './util.js';
import { Pve } from './pve.js';
import { Tasks } from './tasks.js';
import { Meeting } from './meeting.js';
import { Understand } from './understand.js';
import { Experiments, ENDED } from './experiments.js';
import { Data, SOURCE_KINDS, FRESH_DAYS } from './data.js';
import { Growth, GROWTH } from './growth.js';
import { Autonomy, Spend, DEFAULT_POLICY, ALWAYS_OWNER } from './autonomy.js';
import { Approvals } from './approvals.js';
import { checkLaunch } from './rules.js';

export { HarnessError, OWNER, SYSTEM, DEFAULT_POLICY, ALWAYS_OWNER, SOURCE_KINDS, FRESH_DAYS, GROWTH, checkLaunch };

export class Harness {
  constructor({ path = ':memory:', now, store } = {}) {
    this.store = store || new Store(path);
    this.clock = now || (() => new Date().toISOString());
    this.pve = new Pve(this);
    this.tasks = new Tasks(this);
    this.meeting = new Meeting(this);
    this.understand = new Understand(this);
    this.experiments = new Experiments(this);
    this.data = new Data(this);
    this.growth = new Growth(this);
    this.autonomy = new Autonomy(this);
    this.spend = new Spend(this);
    this.approvals = new Approvals(this);

    this.approvals.on('pve_change', {
      approve: a => {
        const p = this.store.get('proposal', a.subject);
        need(p && p.status === 'pending', `${a.subject} isn't pending.`, 'conflict');
        return this.pve.applyProposal(p, OWNER);
      },
      reject: (a, note) => {
        const p = this.store.get('proposal', a.subject);
        const done = { ...p, status: 'rejected', decidedAt: this.now(), decidedBy: OWNER, note };
        this.store.put('proposal', p.id, done, this.now());
        return done;
      },
    });
    this.approvals.on('launch', {
      approve: a => this.experiments.approveLaunch(a),
      reject: (a, note) => this.experiments.rejectLaunch(a, note),
    });
    /* Every kind of agent work goes through a meeting before it counts (meeting.js). */
    this.meeting.on('analysis', {
      describe: id => this.understand.forMeeting(id),
      cleared: round => this.understand.cleared(round.work.id),
    });
    this.meeting.on('experiment', {
      describe: id => this.experiments.forMeeting(id),
      revision: id => this.experiments.get(id).revision || 1,
      voided: round => this.experiments.withdrawn(round.work.id, round.note),
    });
    this.meeting.on('proposal', {
      describe: id => this.pve.forMeeting(id),
      cleared: round => this.pve.goAhead(round.work.id, round),
      blocked: round => this.pve.markProposal(round.work.id, 'blocked'),
      voided: round => this.pve.markProposal(round.work.id, 'withdrawn', round.note),
      failed: (round, message) => this.pve.markProposal(round.work.id, 'failed', message),
    });
    this.meeting.on('spend', {
      describe: id => this.spend.forMeeting(id),
      cleared: round => this.spend.goAhead(round.work.id, round),
      blocked: round => this.spend.mark(round.work.id, 'blocked'),
      voided: round => this.spend.mark(round.work.id, 'withdrawn', round.note),
      failed: (round, message) => this.spend.mark(round.work.id, 'refused', message),
    });
    this.meeting.on('task', {
      describe: id => this.tasks.forMeeting(id),
      cleared: round => this.tasks.goAhead(round.work.id),
      blocked: round => this.tasks.mark(round.work.id, 'disputed'),
      voided: round => this.tasks.mark(round.work.id, 'open', round.note),
    });

    this.approvals.on('spend', {
      approve: a => {
        const s = this.store.get('spend', a.subject);
        const fund = s.growth ? this.growth.get(s.growth) : null;
        if (fund) need(fund.status === 'funded' && s.amount <= this.growth.left(fund) + 1e-9, `It can’t be granted now: ${s.growth}'s fund has ${this.growth.left(fund)} ${this.policy().currency} left today.`, 'blocked');
        const gate = this.autonomy.gateSpend(OWNER, s.amount, { growth: s.growth });
        need(!gate.blocks.length, `It can’t be granted now: ${gate.blocks.join(' ')}`, 'blocked');
        const done = { ...s, status: 'granted', day: dayOf(this.now()), decidedAt: this.now() };
        this.store.put('spend', s.id, done, this.now());
        this.log(OWNER, 'spend.granted', s.id, { amount: s.amount });
        return done;
      },
      reject: (a, note) => {
        const s = this.store.get('spend', a.subject);
        const done = { ...s, status: 'rejected', decidedAt: this.now(), note };
        this.store.put('spend', s.id, done, this.now());
        return done;
      },
    });
  }

  now() { return this.clock(); }

  log(actor, type, subject, data) { return this.store.log(this.now(), actor, type, subject, data); }

  close() { this.store.close(); }

  /* ---- workspace ---- */

  workspace() { return this.store.get('meta', 'workspace'); }

  init(actor, { name } = {}) {
    this.requireOwner(actor);
    need(!this.workspace(), 'This workspace is already set up.', 'conflict');
    return this.store.tx(() => {
      const ws = { name: clean(name, 120) || 'My business', createdAt: this.now() };
      this.store.put('meta', 'workspace', ws, this.now());
      this.store.put('meta', 'policy', DEFAULT_POLICY, this.now());
      this.log(OWNER, 'workspace.created', '', { name: ws.name });
      return ws;
    });
  }

  policy() {
    return { ...DEFAULT_POLICY, ...(this.store.get('meta', 'policy') || {}) };
  }

  setPolicy(actor, patch = {}) {
    this.requireOwner(actor);
    const next = { ...this.policy() };
    for (const [key, value] of Object.entries(patch)) {
      need(key in DEFAULT_POLICY, `Unknown policy setting "${key}". Settings: ${Object.keys(DEFAULT_POLICY).join(', ')}.`);
      if (key === 'levels') {
        need(Array.isArray(value) && value.length && value.every((l, i) => l.level === i && Number.isInteger(l.minResolved)), 'levels is a list starting at level 0, each with minResolved and minSkill.');
      } else if (key === 'confidence') {
        need(typeof value === 'number' && value >= 0.5 && value < 1, 'confidence is a number from 0.5 to 1, like 0.8: how sure a level needs the skill to be.');
      } else if (key === 'dailySpend') {
        need(Array.isArray(value) && value.every(v => typeof v === 'number' && v >= 0), 'dailySpend is a list of amounts, one per level.');
      } else if (key === 'launchLevel' || key === 'pveLevel') {
        need(Number.isInteger(value) && value >= 0, `${key} is a level number.`);
      } else if (key === 'allowPriceTests' || key === 'requireProfit') {
        need(typeof value === 'boolean', `${key} is true or false.`);
      } else if (key === 'reinvest' || key === 'growthShare') {
        need(typeof value === 'number' && value >= 0 && value <= 1, `${key} is a share from 0 to 1, like 0.5.`);
      } else if (key === 'currency') {
        need(typeof value === 'string' && /^[A-Z]{3}$/.test(value), 'currency is a three-letter code, like EUR.');
        const stored = this.store.moneyCurrency();
        need(!stored || stored === value, `The money already imported is in ${stored}. Amounts can't be converted afterwards, so the currency stays.`, 'conflict');
      }
      next[key] = value;
    }
    this.store.put('meta', 'policy', next, this.now());
    this.log(OWNER, 'policy.changed', '', patch);
    return next;
  }

  /* ---- who is acting ---- */

  agent(id) { return this.store.get('agent', id); }

  agents() { return this.store.all('agent'); }

  activeAgents() { return this.agents().filter(a => a.status === 'active'); }

  addAgent(actor, id, { model } = {}) {
    this.requireOwner(actor);
    need(typeof id === 'string' && AGENT_ID.test(id) && id !== OWNER && id !== SYSTEM,
      'An agent id is 2 to 32 lowercase letters, digits and dashes, starting with a letter. "owner" and "system" are taken.');
    return this.store.tx(() => {
      const agent = { id, model: clean(model, 80) || 'unknown', status: 'active', maxLevel: null, addedAt: this.now() };
      this.store.insert('agent', id, agent, this.now());
      this.log(OWNER, 'agent.added', id, { model: agent.model });
      return agent;
    });
  }

  /** Suspend or reactivate an agent, or cap its level (null removes the cap). */
  setAgent(actor, id, { status, maxLevel } = {}) {
    this.requireOwner(actor);
    const agent = this.agent(id);
    need(agent, `There is no agent "${id}".`, 'not_found');
    if (status !== undefined) { need(['active', 'suspended'].includes(status), 'status is active or suspended.'); agent.status = status; }
    if (maxLevel !== undefined) { need(maxLevel === null || (Number.isInteger(maxLevel) && maxLevel >= 0), 'maxLevel is a level number, or null for no cap.'); agent.maxLevel = maxLevel; }
    return this.store.tx(() => {
      this.store.put('agent', id, agent, this.now());
      this.log(OWNER, 'agent.changed', id, { status: agent.status, maxLevel: agent.maxLevel });
      if (agent.status === 'suspended') this.meeting.sweep();
      return agent;
    });
  }

  requireOwner(actor, message) {
    if (actor !== OWNER) fail('forbidden', message || 'Only the owner can do that.');
  }

  requireAgent(actor) {
    const agent = this.agent(actor);
    need(agent, `"${actor}" isn't an agent in this workspace. The owner adds agents with: harness agent add ${actor}`, 'forbidden');
    need(agent.status === 'active', `Agent "${actor}" is suspended.`, 'forbidden');
    return agent;
  }

  requireActor(actor) {
    if (actor !== OWNER) this.requireAgent(actor);
  }

  /* ---- the owner's stop button ---- */

  stopped() {
    const s = this.store.get('meta', 'stop');
    return !!(s && s.on);
  }

  stopState() {
    return this.store.get('meta', 'stop') || { on: false };
  }

  stop(actor, reason) {
    this.requireOwner(actor);
    return this.store.tx(() => {
      const state = { on: true, reason: clean(reason, 500) || 'Stopped by the owner.', at: this.now() };
      this.store.put('meta', 'stop', state, this.now());
      const paused = this.experiments.pauseAll(state.reason);
      this.log(OWNER, 'harness.stopped', '', { reason: state.reason, paused });
      return { stopped: true, reason: state.reason, paused };
    });
  }

  resume(actor) {
    this.requireOwner(actor);
    this.store.put('meta', 'stop', { on: false, at: this.now() }, this.now());
    this.log(OWNER, 'harness.resumed', '', {});
    return { stopped: false, note: 'Paused experiments stay paused until someone launches them again, through the usual checks.' };
  }

  /* ---- overview ---- */

  /** Applies what the clock decides: tests past their days end undecided, and weeks whose data is in are
      judged for organic growth. Called before every overview. */
  tick() {
    return this.store.tx(() => ({ expired: this.experiments.expire(), growth: this.growth.check() }));
  }

  status(actor) {
    this.requireActor(actor);
    this.tick();
    const trace = this.pve.trace();
    const findings = this.understand.findings({ open: true }).map(f => ({ id: f.id, kind: f.kind, summary: f.summary }));
    const experiments = this.experiments.list(actor).filter(e => !ENDED.includes(e.status));
    const m = this.data.money({ days: 28 });
    const unclassed = this.growth.channels().filter(c => c.kind === 'unknown').map(c => c.channel);
    const base = {
      workspace: (this.workspace() || {}).name,
      stopped: this.stopState(),
      profit: { days: m.days, currency: m.currency, in: m.in, out: m.out, profit: m.profit, measured: m.measured, ...(m.note ? { note: m.note } : {}) },
      growth: {
        open: this.growth.list({ open: true }).map(g => {
          const v = this.growth.view(g);
          return { id: g.id, channel: g.channel, status: g.status, since: g.flaggedAt, metrics: Object.values(g.metrics).map(x => ({ metric: x.counts, usual: x.usual, recent: x.recent, growth: x.growth })), fund: g.fund ? { perDay: g.fund.perDay, leftToday: v.leftToday } : null, next: v.next };
        }),
        ...(unclassed.length ? { channelsWithoutAClass: unclassed, note: `Only organic channels are watched for growth. The owner classes these: harness channel <name> organic|paid` } : {}),
      },
      sources: this.data.sources().map(s => ({ id: s.id, kind: s.kind, status: s.status, provides: s.provides, lastImport: s.lastImport, fresh: s.fresh })),
      pves: this.pve.list(),
      gaps: trace.summary,
      openFindings: findings,
      experiments,
    };
    if (actor === OWNER) {
      return {
        ...base,
        approvals: this.approvals.list({ status: 'pending' }).map(a => ({ id: a.id, type: a.type, summary: a.summary, requestedBy: a.requestedBy, reasons: a.reasons })),
        agents: this.agents().map(a => (a.status === 'active' ? { ...this.autonomy.level(a.id), status: a.status } : { agent: a.id, status: a.status })),
        rounds: this.meeting.list(OWNER).filter(r => ['round1', 'round2', 'answered'].includes(r.state)),
        blockedWork: this.meeting.list(OWNER).filter(r => r.review === 'blocked' && r.state === 'answered')
          .map(r => ({ meeting: r.id, work: `${r.work.kind} ${r.work.id}`, by: r.work.by, next: `Read the findings: harness meeting ${r.id}. To let it go on anyway: harness overrule ${r.id} --note "why"` })),
      };
    }
    const mine = this.meeting.list(actor);
    return {
      ...base,
      you: this.autonomy.level(actor),
      waitingForYou: mine.filter(r => r.waitingForYou),
      yourBlockedWork: mine.filter(r => r.review === 'blocked' && r.state === 'answered' && r.work.by === actor).map(r => ({ meeting: r.id, work: `${r.work.kind} ${r.work.id}` })),
      yourRequests: this.approvals.list({ status: 'pending' }).filter(a => a.requestedBy === actor).map(a => ({ id: a.id, type: a.type, summary: a.summary, reasons: a.reasons })),
      alwaysOwner: ALWAYS_OWNER,
      next: 'Meetings waiting for you come first: seal your opinion and findings, then answer the findings on your own work. Every analysis, test design, PvE change, spending request and finished task of yours counts only once its meeting has cleared; if most of the others object, redo it. Then research flagged organic growth: no money moves until an analysis answers its finding and that analysis clears its meeting. Then work on open findings and gaps: every task, experiment and euro must serve an item in the PvE. Only real-world data from the owner’s sources counts as progress, and profit is the gold standard.',
    };
  }
}
