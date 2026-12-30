/* The harness: one workspace (a SQLite file, or a MemoryStore in a browser) and every part that works on it. Every method takes the
   actor first: "owner", or an agent's id. The MCP server gives each agent the same methods, with its
   own id filled in; the owner's command line uses "owner". */
import { Store } from './store.js';
import { need, fail, clean, dayOf, plural, and, sentence, OWNER, SYSTEM, TEAM, AGENT_ID, HarnessError } from './util.js';
import { VALUE } from './leverage.js';
import { Pve } from './pve.js';
import { Tasks } from './tasks.js';
import { Tries } from './tries.js';
import { Meeting, SEALING } from './meeting.js';
import { Understand } from './understand.js';
import { Experiments, ENDED, daysText } from './experiments.js';
import { Data, SOURCE_KINDS, FRESH_DAYS } from './data.js';
import { Growth, GROWTH } from './growth.js';
import { Autonomy, Spend, DEFAULT_POLICY, ALWAYS_OWNER } from './autonomy.js';
import { Approvals } from './approvals.js';
import { Workflow } from './workflow.js';
import { Made } from './made.js';
import { PitStop, ADVICE_ON } from './pitstop.js';
import { Documents } from './documents.js';
import { checkLaunch } from './rules.js';
import { ADVICE, catalog, formatKit } from './ui.js';
import { firstGuess, modelText } from './model.js';
import { apartText } from './apart.js';
import { askFirst } from './needs.js';
import { beachText, countsText, courseText, farText, fillIn, groupText, needNext, roadText, saysOf, standingOf, yardText } from './beachhead.js';
import { HOW, checkOutside, newKey, hashOf, looksLikeKey } from './outside.js';
import { Edge, knownText, triesText } from './edge.js';

export { HarnessError, OWNER, SYSTEM, TEAM, DEFAULT_POLICY, ALWAYS_OWNER, SOURCE_KINDS, FRESH_DAYS, GROWTH, HOW, checkLaunch };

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
    this.workflow = new Workflow(this);
    this.tries = new Tries(this);
    this.made = new Made(this);
    this.edge = new Edge(this);
    this.pitstop = new PitStop(this);
    this.documents = new Documents(this);

    /* The owner's answer on a change the team proposed also scores the team's forecast that the owner
       would agree. */
    const answered = (id, yes, note) => {
      for (const r of this.meeting.linkedTo('proposal', id)) this.meeting.resolve(SYSTEM, r.id, yes, { note: `The owner ${yes ? 'approved' : 'rejected'} ${id}.${note ? ` ${note}` : ''}` });
    };
    this.approvals.on('pve_change', {
      approve: a => {
        const p = this.store.get('proposal', a.subject);
        need(p && p.status === 'pending', `${a.subject} isn't pending.`, 'conflict');
        const done = this.pve.applyProposal(p, OWNER);
        answered(p.id, true);
        return done;
      },
      reject: (a, note) => {
        const p = this.store.get('proposal', a.subject);
        const done = { ...p, status: 'rejected', decidedAt: this.now(), decidedBy: OWNER, note };
        this.store.put('proposal', p.id, done, this.now());
        answered(p.id, false, note);
        return done;
      },
    });
    this.approvals.on('launch', {
      approve: a => this.experiments.approveLaunch(a),
      reject: (a, note) => this.experiments.rejectLaunch(a, note),
    });
    this.approvals.on('made', {
      approve: (a, note, answer) => this.made.approved(a.subject, note, answer),
      reject: (a, note, answer) => this.made.rejected(a.subject, note, answer),
    });
    /* Every kind of agent work is decided in a meeting of all the agents (meeting.js): each drafts its
       own, the team picks one, estimates, talks and estimates again, and the pick becomes the team's.
       When it is time for which work is the owner's to say, in the workflow (workflow.js). stakes says which work
       can cost somebody something, and what the harness knows about that itself: with little to lose the drafts are
       tried side by side, and otherwise the owner decides (stakes.js). An analysis, a report on a task and the
       rewrite of a test lose nobody anything by themselves, and a change to the plan is the owner's to decide anyway. */
    const cur = () => this.policy().currency;
    const winsB = d => `The chance that version B (${d.variants[1].name}) beats the control`;
    this.meeting.on('analysis', {
      question: subject => this.understand.forMeeting(subject),
      check: (input, subject) => this.understand.check(input, subject),
      summary: d => `${d.title || d.question} → ${d.conclusion}`,
      forecast: () => 'The chance that the first test from it finds a winner',
      adopt: d => this.understand.adopt(d),
      link: work => ({ analysis: work.id }),
    });
    this.meeting.on('experiment', {
      question: (_subject, stakes) => this.experiments.forMeeting(stakes),
      /* With little to lose, a test needn't be large enough to be sure: the best one goes twice instead. */
      check: (input, _subject, round) => this.experiments.check(input, { few: !!(round && round.stakes) }),
      stakes: (_subject, d) => this.experiments.stakes(d),
      high: d => need(d.status === 'draft', `This test can’t reach a decision in time. ${d.advice}`),
      tries: (round, safe, aside) => this.experiments.sideBySide(round, safe, aside),
      summary: d => {
        const price = v => (v.price != null ? ` at ${v.price} ${v.currency}` : '');
        const shown = v => `"${v.name}"${v.copy ? ` (“${v.copy.slice(0, 70)}”)` : ''}${price(v)}`;
        return `${d.title}: ${d.variants.slice(1).map(shown).join(', ')} against "${d.variants[0].name}"${price(d.variants[0])}, on ${d.objective.ref}, ${d.stakes ? 'and being sure would take ' : ''}${d.design.perVariant} per version, ${daysText(d.design)}`;
      },
      forecast: winsB,
      adopt: (d, _round, why) => this.experiments.adopt(d, why),
      link: work => this.meeting.linkTo(work.id),
    });
    this.meeting.on('revision', {
      question: id => this.experiments.forRewrite(id),
      check: (input, id) => this.experiments.checkRevision(id, input),
      summary: d => d.variants.map(v => `${v.id}: ${v.name}${v.copy ? ` ("${v.copy.slice(0, 80)}")` : ''}`).join(' · '),
      forecast: winsB,
      adopt: (d, round) => this.experiments.applyRevision(round.work.subject, d),
      link: work => this.meeting.linkTo(work.id),
    });
    this.meeting.on('proposal', {
      question: pve => this.pve.forMeeting(pve),
      check: (input, pve) => this.pve.checkProposal(input, pve),
      summary: d => `${d.description} Why: ${d.reason}`,
      forecast: () => 'The chance that the owner agrees with this change',
      floor: 0.5,
      adopt: (d, round) => this.pve.adopt(d, round),
      link: work => (work.waiting ? { proposal: work.id } : null),
    });
    this.meeting.on('spend', {
      question: (growth, stakes) => this.spend.forMeeting(growth, stakes),
      check: (input, growth) => this.spend.check(input, growth),
      summary: d => `${d.amount} ${cur()} for one day${d.growth ? `, from ${d.growth}'s fund` : ''}: ${d.purpose}`,
      forecast: () => 'The chance that it earns back more than it costs',
      floor: 0.5,
      stakes: (growth, d) => this.spend.stakes(growth, d),
      adopt: (d, round, why) => this.spend.adopt(d, round, { why }),
      never: work => (this.spend.get(work.id).status === 'refused' ? 'The money was never spent, so there is nothing to score.' : null),
      notYet: work => {
        const s = this.spend.get(work.id);
        return s.status === 'pending' ? `the spending waits for your answer (${s.approval}). Score it once the money is spent.` : null;
      },
    });
    this.meeting.on('task', {
      question: id => this.tasks.forMeeting(id),
      check: (input, id) => this.tasks.checkReport(id, input),
      summary: d => `${d.outcome}: ${d.checks.map(c => `${c.ref} ${c.result}`).join(', ') || 'no binding checks'}${d.note ? `. ${d.note}` : ''}`,
      forecast: () => 'The chance that the owner would find the task as this report says',
      floor: 0.5,
      adopt: (d, round) => this.tasks.adopt(round.work.subject, d),
    });
    this.meeting.on('make', {
      question: (step, stakes) => this.made.forMeeting(step, stakes),
      check: (input, step) => this.made.check(input, step),
      summary: d => `${d.title}: ${d.sheet ? `${d.sheet.before} → ${d.sheet.after}. ` : ''}${d.model ? `${modelText(d, cur())} ` : ''}${d.apart ? `${apartText(d)} ` : ''}${d.beach ? `${beachText(d, cur(), this.now())} ` : ''}${d.review ? `${sentence(`Advice: ${ADVICE_ON[d.review.advice]}`)} ${d.review.changes.map(c => c.text).join(' ')} ` : ''}${d.parts.map(p => p.text).join(' ')}`,
      /* An idea with a test sheet is tried in the real world, and that answers its forecast. What people do in
         small groups answers which one hangs lowest, and what the owner decides answers the advice of a pit stop. */
      forecast: d => (d.sheet ? 'The chance that the first test shows it helps' : d.beach ? `The chance that “${d.beach.groups[0].name}” turns out to hang lowest, once people in every group were asked` : d.review ? 'The chance that the owner follows this advice' : 'The chance that the owner uses it without changes'),
      stakes: (step, d) => this.made.stakes(step, d),
      adopt: (d, round, why) => this.made.adopt(d, round.work.subject, why),
      link: (work, d) => (d.sheet || d.beach ? { trial: work.id } : work.waiting ? { made: work.id } : null),
      never: (work, d) => (d.sheet || d.beach || work.waiting ? null : 'This step doesn’t wait for the owner’s yes, so nothing answers this forecast.'),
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
        const met = this.meeting.madeIt('spend', s.id);
        if (met && met.state === 'answered') this.meeting.void(SYSTEM, met.id, 'The owner said no, so the money was never spent: there is nothing to score.');
        return done;
      },
    });
  }

  now() { return this.clock(); }

  log(actor, type, subject, data) {
    const seq = this.store.log(this.now(), actor, type, subject, data);
    this.documents.noticed(type);
    return seq;
  }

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
    for (let [key, value] of Object.entries(patch)) {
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
      } else if (key === 'team') {
        const shape = 'team is like {"perAgent": 50, "min": 3, "max": 12}: one agent for every 50 of the daily budget, at least 3 and at most 12.';
        need(value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).every(k => ['perAgent', 'min', 'max'].includes(k)), shape);
        value = { ...next.team, ...value };
        need(typeof value.perAgent === 'number' && value.perAgent > 0, 'team.perAgent is the daily budget that pays for one agent: a number above 0.');
        need(Number.isInteger(value.min) && value.min >= 1, 'team.min is the smallest team: a whole number, 1 or more.');
        need(Number.isInteger(value.max) && value.max >= value.min && value.max <= 50, 'team.max is the largest team: a whole number from team.min up to 50.');
      } else if (key === 'patience') {
        need(typeof value === 'number' && value >= 0 && value <= 720, 'patience is a number of hours from 0 to 720, like 24: how long a meeting waits for an outside agent that stays away. 0 waits for as long as it takes.');
      } else if (key === 'currency') {
        need(typeof value === 'string' && /^[A-Z]{3}$/.test(value), 'currency is a three-letter code, like EUR.');
        const stored = this.store.moneyCurrency();
        need(!stored || stored === value, `The money already imported is in ${stored}. Amounts can't be converted afterwards, so the currency stays.`, 'conflict');
      }
      next[key] = value;
    }
    return this.store.tx(() => {
      this.store.put('meta', 'policy', next, this.now());
      this.log(OWNER, 'policy.changed', '', patch);
      if ('team' in patch) this.seatTeam();
      return next;
    });
  }

  /* ---- who is acting ---- */

  agent(id) { return this.store.get('agent', id); }

  agents() { return this.store.all('agent'); }

  activeAgents() { return this.agents().filter(a => a.status === 'active'); }

  /** How many agents the team has: one for every `perAgent` of the business budget a day, at least `min`
      and at most `max` (policy `team`). Without a budget in the PvE, the smallest team. */
  seats() {
    const { perAgent, min, max } = this.policy().team;
    const budget = this.autonomy.budget();
    const pays = budget ? Math.floor(budget.limit / perAgent + 1e-9) : null;
    const size = pays == null ? min : Math.min(max, Math.max(min, pays));
    const currency = this.policy().currency;
    const why = !budget
      ? `There is no business budget in the PvE (a daily_spend limit), so the team has its smallest size: ${plural(size, 'agent')}.`
      : budget.limit === 0 ? `The business spends nothing (${budget.ref}), so the team has its smallest size: ${plural(size, 'agent')}.`
      : `The business budget of ${budget.limit} ${currency} a day (${budget.ref}) pays for ${plural(pays, 'agent')}, one for every ${perAgent} ${currency}${
        pays < min ? `; a team has at least ${min}` : pays > max ? `; a team has at most ${max}` : ''}.`;
    return { size, perAgent, min, max, budget, currency, why };
  }

  /** The team as the budget seats it: the agents the owner hasn't suspended, in the order they were
      added, take the seats; the rest wait. One added as `first` sits before the others: in the app that is
      an outside agent, which takes the seat of the agent the app added last. Called whenever the budget,
      the policy or the agents change. Returns who took a seat and who has to wait now. */
  seatTeam() {
    const { size } = this.seats();
    const joined = [], left = [];
    this.inLine().forEach((a, i) => {
      const status = i < size ? 'active' : 'waiting';
      if (a.status === status) return;
      (status === 'active' ? joined : left).push(a.id);
      this.store.put('agent', a.id, { ...a, status, ...(status === 'active' ? { seatedAt: this.now() } : {}) }, this.now());
      this.log(SYSTEM, 'agent.seated', a.id, { status, seats: size });
    });
    for (const id of joined) this.meeting.join(id);
    if (left.length) this.meeting.sweep();
    return { joined, left };
  }

  /** The agents in the order they take the seats, without the suspended ones. */
  inLine() {
    const line = this.agents().filter(a => a.status !== 'suspended');
    return [...line.filter(a => a.first), ...line.filter(a => !a.first)];
  }

  /** The team for status and the report: who has a seat, who waits, and why it is that size. */
  teamSeats() {
    const s = this.seats();
    const ids = status => this.agents().filter(a => a.status === status).map(a => a.id);
    return { seats: s.size, active: ids('active'), waiting: ids('waiting'), suspended: ids('suspended'), why: s.why };
  }

  /** Adds an agent. name: how it is shown, if that isn't its id. outside: an agent the owner brings along,
      and how it takes part (outside.js). first: it takes a seat before the others. */
  addAgent(actor, id, { model, name, outside, first = false } = {}) {
    this.requireOwner(actor);
    need(typeof id === 'string' && AGENT_ID.test(id) && ![OWNER, SYSTEM, TEAM].includes(id),
      'An agent id is 2 to 32 lowercase letters, digits and dashes, starting with a letter. "owner", "system" and "team" are taken.');
    const from = outside ? checkOutside(outside) : null;
    const shown = clean(name, 60);
    return this.store.tx(() => {
      const ahead = this.inLine().filter(a => !first || a.first).length;
      const agent = {
        id, model: clean(model, 80) || 'unknown', status: ahead < this.seats().size ? 'active' : 'waiting', addedAt: this.now(),
        ...(shown ? { name: shown } : {}), ...(from ? { outside: from } : {}), ...(first ? { first: true } : {}),
      };
      this.store.insert('agent', id, agent, this.now());
      this.log(OWNER, 'agent.added', id, { model: agent.model, status: agent.status, ...(from ? { outside: from.how } : {}) });
      const { left } = this.seatTeam();
      if (agent.status === 'active') this.meeting.join(id);
      return { ...this.agent(id), ...(left.length ? { left } : {}) };
    });
  }

  /** Suspend or reactivate an agent, or change what it is called or how an outside agent takes part. A
      meeting no longer waits for a suspended agent, and the first agent waiting for a seat takes its place.
      A reactivated agent gets its place in line back: if that is within the seats, the agent added last
      waits instead. */
  setAgent(actor, id, { status, name, model, outside } = {}) {
    this.requireOwner(actor);
    need(this.agent(id), `There is no agent "${id}".`, 'not_found');
    if (status !== undefined) need(['active', 'suspended'].includes(status), 'status is active or suspended.');
    const next = {};
    if (name !== undefined) { next.name = clean(name, 60); need(next.name, 'An agent needs a name.'); }
    if (model !== undefined) next.model = clean(model, 80) || 'unknown';
    if (outside !== undefined) next.outside = checkOutside(outside, this.agent(id).outside);
    return this.store.tx(() => {
      const was = this.agent(id);
      const changed = Object.keys(next).filter(k => JSON.stringify(next[k]) !== JSON.stringify(was[k]));
      if (changed.length) {
        this.store.put('agent', id, { ...was, ...next }, this.now());
        this.log(OWNER, 'agent.changed', id, { changed });
      }
      const agent = this.agent(id);
      if (status === 'suspended' && agent.status !== 'suspended') {
        this.store.put('agent', id, { ...agent, status }, this.now());
        this.log(OWNER, 'agent.changed', id, { status });
        this.meeting.sweep();
      } else if (status === 'active' && agent.status === 'suspended') {
        this.store.put('agent', id, { ...agent, status: 'waiting' }, this.now());
        this.log(OWNER, 'agent.changed', id, { status: 'active' });
      }
      const moved = this.seatTeam();
      return { ...this.agent(id), ...moved };
    });
  }

  /** Invites an outside agent that connects by itself: adds it if it isn't there yet, and makes it a key of
      its own. Only the key's hash is kept, so the key can be shown once. Inviting it again gives it a new
      key, and the old one stops working. */
  inviteAgent(actor, id, { model } = {}) {
    this.requireOwner(actor);
    return this.store.tx(() => {
      const had = this.agent(id);
      const added = had ? null : this.addAgent(OWNER, id, { model, outside: { how: 'remote' } });
      if (had) {
        need(had.status !== 'suspended', `Agent "${id}" is suspended. Let it take part again first: harness agent activate ${id}`, 'conflict');
        this.setAgent(OWNER, id, { ...(model ? { model } : {}), ...(had.outside && had.outside.how === 'remote' ? {} : { outside: { how: 'remote' } }) });
      }
      const again = !!this.store.get('key', id);
      const { key, hash } = newKey();
      this.store.put('key', id, { agent: id, hash, madeAt: this.now() }, this.now());
      this.log(OWNER, 'agent.invited', id, { again });
      return { ...this.agent(id), key, again, ...(added && added.left ? { left: added.left } : {}) };
    });
  }

  /** The agent a key belongs to, or null. */
  agentByKey(key) {
    if (!looksLikeKey(key)) return null;
    const hash = hashOf(key);
    const found = this.store.all('key').find(k => k.hash === hash);
    return found ? this.agent(found.agent) : null;
  }

  /** The agents that have a key, in the order they were added. */
  invited() {
    const keys = new Set(this.store.all('key').map(k => k.agent));
    return this.agents().filter(a => keys.has(a.id));
  }

  /** An agent used one of its tools just now. Kept to the minute. */
  seen(id) {
    const agent = this.agent(id);
    if (!agent || (agent.seenAt && Date.parse(this.now()) - Date.parse(agent.seenAt) < 60000)) return;
    this.store.put('agent', id, { ...agent, seenAt: this.now() }, this.now());
  }

  requireOwner(actor, message) {
    if (actor !== OWNER) fail('forbidden', message || 'Only the owner can do that.');
  }

  requireAgent(actor) {
    const agent = this.agent(actor);
    need(agent, `"${actor}" isn't an agent in this workspace. The owner adds agents with: harness agent add ${actor}`, 'forbidden');
    need(agent.status !== 'waiting', `Agent "${actor}" is waiting for a seat on the team. ${this.seats().why} It joins when the budget pays for another agent or a seat frees up.`, 'forbidden');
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
      const { ended } = this.stopState();
      const state = { on: true, reason: clean(reason, 500) || 'Stopped by the owner.', at: this.now(), ...(ended ? { ended } : {}) };
      this.store.put('meta', 'stop', state, this.now());
      const paused = this.experiments.pauseAll(state.reason);
      this.log(OWNER, 'harness.stopped', '', { reason: state.reason, paused });
      return { stopped: true, reason: state.reason, paused };
    });
  }

  /** The project is over: everything stops, and it counts as closed until the owner lets it go on. */
  end(actor, reason, note = '') {
    this.requireOwner(actor);
    this.store.tx(() => {
      if (!this.stopped()) this.stop(actor, reason);
      const at = this.now();
      this.store.put('meta', 'stop', { ...this.stopState(), ended: { at, note } }, at);
    });
  }

  resume(actor) {
    this.requireOwner(actor);
    this.store.put('meta', 'stop', { on: false, at: this.now() }, this.now());
    this.log(OWNER, 'harness.resumed', '', {});
    return { stopped: false, note: 'Paused experiments stay paused until someone launches them again, through the usual checks.' };
  }

  /* ---- overview ---- */

  /** Applies what the clock decides: tests past their days end undecided, weeks whose data is in are judged
      for organic growth, meetings go on without an outside agent that stayed away too long, and a running
      test gets its weekly progress report. Called before every overview. */
  tick() {
    return this.store.tx(() => {
      const done = { expired: this.experiments.expire(), growth: this.growth.check(), excused: this.meeting.goOn() };
      this.store.later(() => this.documents.flush());
      return done;
    });
  }

  /** The UI kits that bind pages for a PvE (or the business), how to build from them, and, to draft or
      change a kit, a starting list of libraries by role (always given when the PvE has no kit). */
  ui(pve, { withCatalog = false } = {}) {
    const kits = this.pve.uiKits(clean(pve, 40) || null).map(k => ({
      ref: k.ref, text: k.text, kit: formatKit(k.kit), libraries: k.kit.libraries, effects: k.kit.effects, maxEffects: k.kit.maxEffects,
    }));
    const out = { kits, advice: ADVICE };
    if (!kits.length) out.none = 'The PvE has no UI kit yet. Before anyone designs a page, the team drafts one as a change to the PvE: a constraint with a UI kit.';
    if (withCatalog || !kits.length) out.catalog = catalog();
    return out;
  }

  /** The kits in a line each, for status. */
  uiSummary() {
    const kits = this.pve.uiKits(null);
    return kits.length ? { kits: kits.map(k => `${k.ref}: ${formatKit(k.kit)}`) } : { kits: [], note: 'No UI kit in the PvE yet: draft one as a PvE change before anyone designs a page.' };
  }

  status(actor) {
    this.requireActor(actor);
    this.tick();
    const trace = this.pve.trace();
    const findings = this.understand.findings({ open: true }).map(f => ({ id: f.id, kind: f.kind, summary: f.summary }));
    const experiments = this.experiments.list(actor).filter(e => !ENDED.includes(e.status));
    const m = this.data.money({ days: 28 });
    const flow = this.workflow.view(actor), beach = this.made.beachNow(), edge = this.edge.now(), stand = edge && this.edge.standing(edge, edge.from);
    const unclassed = this.growth.channels().filter(c => c.kind === 'unknown').map(c => c.channel), room = this.tries.room(), tried = this.tries.lessons({ you: actor === OWNER });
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
      workflow: { name: flow.name, steps: flow.steps.map(({ step, name, state, tries, made }) => ({ step, name, state, ...(tries ? { tries } : {}), ...(made ? { made } : {}) })), next: flow.next },
      pves: this.pve.list(),
      ...(edge ? { edge: { most: edge.most, instead: edge.instead, from: edge.from, known: actor === OWNER ? stand.known : knownText(edge), ...(edge.corner ? { corner: edge.corner } : {}), ...(edge.said.length ? { said: edge.said.map(x => x.text) } : {}), ...(actor === OWNER && stand.find.length ? { next: stand.find.map(x => `${x.ask} Then: ${x.command}`) } : {}) } } : {}),
      ...(beach ? { beachhead: { made: beach.id, group: beach.group.name, ...(beach.group.size === null ? {} : { size: beach.group.size }), did: countsText(beach.group.counts), far: farText(beach, m.currency), ...(beach.won ? {} : { course: courseText(beach.course, { you: actor === OWNER }) }), says: saysOf(beach, { you: actor === OWNER }).join('. '), ...(roadText(beach) ? { goes: roadText(beach, { you: actor === OWNER }) } : {}), ...(actor === OWNER && !beach.won && askFirst(beach.group.need) ? { ask_first: needNext(beach.id, beach.group) } : {}), ...(actor === OWNER && beach.again ? { again: `It is a week since you filled this in: ${fillIn(beach.id, beach.group.n)}` } : {}) } } : {}),
      ...(room ? { canLose: { inAll: room.total, lostSoFar: room.lost, runningNow: room.open, left: room.left, mostForOne: room.most, ownerHoursAWeek: room.hours, currency: m.currency, ...(actor === OWNER ? {} : { alone: 'What has little to lose needs nobody’s yes: it goes to real people, and what they do decides.' }) } } : {}),
      ...(tried.length ? { tried } : {}),
      ui: this.uiSummary(),
      seats: this.teamSeats(),
      gaps: trace.summary,
      openFindings: findings,
      experiments,
    };
    const meetings = this.meeting.list(actor).filter(r => SEALING.includes(r.state));
    if (actor === OWNER) {
      const find = this.toFindOut();
      return {
        ...base,
        approvals: this.approvals.list({ status: 'pending' }).map(a => ({ id: a.id, type: a.type, subject: a.subject, summary: a.summary, requestedBy: a.requestedBy, reasons: a.reasons })),
        team: this.autonomy.team(),
        agents: this.agents().map(a => ({
          ...(a.status === 'active' ? this.autonomy.level(a.id) : { agent: a.id }), status: a.status,
          ...(a.name ? { name: a.name } : {}), ...(a.outside ? { outside: a.outside.how } : {}), ...(a.seenAt ? { seenAt: a.seenAt } : {}),
        })),
        meetings,
        documents: { made: this.documents.all().length, fresh: this.documents.news().map(d => ({ id: d.id, name: d.name, title: d.title, day: d.day })), closed: !!this.documents.closed() },
        toTry: [...this.tries.list({ open: true }).map(t => ({ try: t.id, title: t.name || 'Spending', now: this.tries.says(t, { you: true }), versions: t.go.ids.map(id => ({ version: id, title: this.tries.title(t, id), so_far: this.tries.didText(t, t.go.did[id]) })), next: `Fill in what people did: harness try ${t.id}` })), ...this.made.list({ status: 'trying' }).map(m => (m.beach ? { made: m.id, title: m.title, ask: `${yardText(m.beach.measure, m.beach.groups.length === 1)}.`, groups: standingOf(m).map(g => ({ group: g.n + 1, name: g.name, ask_first: needNext(m.id, g), say: g.say, so_far: groupText(g, m.beach.measure) })), next: `When you have asked them: harness made asked ${m.id} <group> --asked <number> --yes <number> --paid <number>` } : { made: m.id, title: m.title, measure: m.sheet.measure, ...(m.sheet.belief ? { shows: triesText(m.sheet.belief) } : {}), ask: VALUE.ask, next: `When you have tried it: harness made tried ${m.id} --before <number> --after <number>`, worth: `When the people who need it told you: harness made worth ${m.id} heard --source "who said it"` }))],
        ...(find ? { toFindOut: find } : {}),
        toScore: this.meeting.toScore()
          .map(r => ({ meeting: r.id, question: r.question, next: `When you know the answer: harness resolve ${r.id} yes|no` })),
      };
    }
    return {
      ...base,
      team: this.autonomy.team(),
      you: this.autonomy.level(actor),
      waitingForYou: meetings.filter(r => r.waitingForYou),
      teamRequests: this.approvals.list({ status: 'pending' }).filter(a => a.requestedBy !== OWNER).map(a => ({ id: a.id, type: a.type, summary: a.summary, reasons: a.reasons })),
      alwaysOwner: ALWAYS_OWNER,
      next: this.nextFor(meetings.filter(r => r.waitingForYou)),
    };
  }

  /** What the owner had better find out first about the business model the team works from, or null. */
  toFindOut() {
    const m = this.made.model(), x = m && firstGuess(m);
    return x ? { made: m.id, title: m.title, n: x.n + 1, text: x.text, find: x.find, next: `When you know: harness made learned ${m.id} ${x.n + 1} heard|seen|wrong --source "who said it, or which numbers show it"` } : null;
  }

  /** What an agent does now, in words: its meetings, then the step of the owner's workflow that is due. */
  nextFor(meetings) {
    if (!this.pve.root()) return 'There is no PvE yet. The owner writes it, and nothing starts before it.';
    const step = this.workflow.next(), room = this.tries.room();
    return [
      this.stopped() ? 'The owner stopped everything: nothing launches or spends until the owner goes on.' : '',
      meetings.length ? `Meetings waiting for you come first: ${and(meetings.map(r => `${r.id} (${r.stage})`))}. Draft your own version, ${room ? 'look for danger in all of them, ' : ''}vote, estimate, talk and estimate again${room ? ', and say afterwards what real people taught you' : ''}.` : 'No meeting waits for you.',
      step.wait ? `The workflow waits. ${step.text}` : `Then the next step of the workflow. ${step.text}`,
      step.wait ? 'Meanwhile, work on the team’s open tasks, on findings and on gaps in the PvE.' : '',
      'Nobody here owns a piece of work: whatever a step makes, every analysis, test design, PvE change, spending request and task report is decided in a meeting, and what the team picks is the team’s. Every task, experiment and euro must serve an item in the PvE. Only real-world data from the owner’s sources counts as progress, and profit is the gold standard.',
    ].filter(Boolean).join(' ');
  }
}
