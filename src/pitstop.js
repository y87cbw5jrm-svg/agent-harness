/* The pit stop: the PvE held against what happened. Before the team goes on, it looks at three things at
   once: the project (where the business stands), the innovation (whether what was made does what the PvE
   asks for, and what is still a guess) and the team itself. Then it advises the owner to go on, to change
   the PvE, with the changes written out, or to stop. The team decides on its advice in a meeting, and the
   owner decides what happens: the PvE is what the two agreed on, so it changes only with the owner's yes.

   What the numbers say is worked out here, from the owner's sources, and never told by an agent. Anyone can
   ask for it at any time: which requirements hold, which goals come closer, and what nobody measures yet.

   The pit stop follows the PIT-stop (project, innovation, team) of Oskam and others, "Ontwerpen van
   technische innovaties" (4th edition, 2026), p. 36–39, where a team holds one at the end of every phase:
   first by itself, and then with the client, who decides to go on, to adjust or to stop. */
import { need, clean, list, dayOf, and, percent, sentence, money as amount, plural, OWNER, TEAM } from './util.js';
import { SECTIONS, BINDING, isRate, meets, formatMetric, applyChange, classifyChange, describeChange, wishesOf } from './pve.js';
import { wilson, twoProportion } from './stats.js';
import { GUARDRAIL, ENDED } from './experiments.js';
import { formatKit } from './ui.js';
import { cap } from './plain.js';
import { VALUE, savesOf, savesText } from './leverage.js';
import { modelText, reallyText } from './model.js';
import { apartText, lessons, subjectName } from './apart.js';
import { holdText, saysOf } from './beachhead.js';
import { TO_LOSE, TRY_HOURS } from './stakes.js';
import { recordText } from './tries.js';
import { edgeText } from './edge.js';

const DAY = 86400000;
/** How far back the numbers go: four weeks, next to the four weeks before. */
export const DAYS = 28;
/** The step of the workflow that holds a pit stop, and what the team writes in it. */
export const PIT_STOP = 'pitstop';
export const PIT_PARTS = ['Where the business stands', 'What we made, next to the plan', 'How the team works', 'What we advise, and why'];
/** What the team can advise, and the owner decide. */
export const ADVICE_ON = { go_on: 'go on with the plan as it is', change: 'change the plan', stop: 'stop' };
export const MAX_CHANGES = 5;
/* A goal came closer, or got further away, when chance would show such a difference 1 time in 20 or less. */
const CLEAR = 1.96;

const iso = t => new Date(t).toISOString();
const midnight = at => Date.parse(`${dayOf(at)}T00:00:00Z`);

export class PitStop {
  constructor(h) { this.h = h; }

  /* ---- what the numbers say ---- */

  /** Every item of the PvEs, held against the last four weeks there are numbers for.
      state, for a requirement or a constraint:
        holds    the numbers are within the limit, or the last check passed;
        broken   they aren't, or the last check failed;
        close    they aren't, but so few people are counted that it can be chance;
        guarded  the harness itself keeps it: nothing that breaks it can start;
        unknown  nobody measures or checks it, why says what is missing.
      state, for a preference: better, worse, same (nothing chance can't explain), first (measured, but there
      are no earlier weeks to compare with) or unknown. */
  numbers() {
    const totals = new Map();
    const count = (from, to) => {
      const key = `${from} ${to}`;
      if (!totals.has(key)) totals.set(key, this.h.store.metricTotals(from, to));
      return totals.get(key);
    };
    const sources = this.h.data.sources().filter(s => s.status === 'active');
    return this.h.pve.all().flatMap(doc => SECTIONS.flatMap(section => doc[section].map(item => {
      const ref = `${doc.id}:${item.id}`;
      return { ref, section, text: item.text, ...(item.metric ? { metric: formatMetric(item.metric) } : {}), ...this.judge(ref, section, item, { sources, count }) };
    })));
  }

  judge(ref, section, item, data) {
    const m = item.metric;
    if (item.ui) return { state: 'guarded', by: 'launch' };
    const measured = !m ? null : m.name === 'daily_spend' && !m.per ? this.spent(m, data) : [TO_LOSE, TRY_HOURS].includes(m.name) && !m.per ? this.missed(m) : m.goal ? this.goal(m, data) : this.limit(m, data);
    if (measured && measured.state !== 'unknown') return measured;
    return (BINDING.has(section) && this.checked(ref)) || measured || { state: 'unknown', why: section === 'preferences' ? 'no_number' : 'unchecked' };
  }

  /** The last four weeks for which all of these numbers are known, and the four before, or why there are none. */
  weeks(names, { sources }) {
    const own = names.map(name => ({ name, all: sources.filter(s => s.provides.includes(name)) }));
    const none = own.find(o => !o.all.length), empty = own.find(o => !o.all.some(s => s.dataTo));
    if (none) return { why: 'unmeasured', missing: none.name };
    if (empty) return { why: 'empty', missing: empty.name };
    const days = own.map(o => o.all.filter(s => s.dataTo).map(s => [midnight(s.dataFrom), midnight(s.dataTo)]));
    const first = Math.max(...days.map(d => Math.min(...d.map(x => x[0])))), last = Math.min(...days.map(d => Math.max(...d.map(x => x[1]))));
    const end = midnight(this.h.now()) + DAY;
    if (last + DAY <= end - DAYS * DAY) return { why: 'old', last: dayOf(iso(last)) };
    const to = Math.min(last + DAY, end), from = to - DAYS * DAY, before = from - DAYS * DAY;
    return { from: iso(from), to: iso(to), before: iso(before), whole: first <= before };
  }

  /** A limit on a rate, like at most 5 refunds for every 100 people who pay. */
  limit(m, data) {
    if (!isRate(m)) return { state: 'unknown', why: 'by_hand' };
    const per = m.per || 'exposures';
    const w = this.weeks([m.name, per], data);
    if (w.why) return { state: 'unknown', ...w };
    const { x, n } = counted(data.count(w.from, w.to), m.name, per);
    if (!n) return { state: 'unknown', why: 'empty', missing: per };
    const now = { x, n, value: x / n, from: dayOf(w.from), to: lastDay(w.to), ...(n < GUARDRAIL.min ? { few: true } : {}) };
    if (meets(m, x / n)) return { state: 'holds', ...now };
    const [lo, hi] = wilson(Math.min(x, n), n, GUARDRAIL.breach);
    const sure = m.op.startsWith('<') ? lo > m.value : m.op.startsWith('>') ? hi < m.value : lo > m.value || hi < m.value;
    return { state: n >= GUARDRAIL.min || sure ? 'broken' : 'close', ...now };
  }

  /** A goal: the last four weeks next to the four before. */
  goal(m, data) {
    const per = m.per || (m.percent ? 'exposures' : null);
    const w = this.weeks(per ? [m.name, per] : [m.name], data);
    if (w.why) return { state: 'unknown', ...w };
    const then = data.count(w.before, w.from), now = data.count(w.from, w.to);
    const up = m.goal === 'increase' ? 1 : -1;
    const verdict = z => (Math.abs(z) < CLEAR ? 'same' : z * up > 0 ? 'better' : 'worse');
    const period = { from: dayOf(w.from), to: lastDay(w.to) };
    if (per) {
      const a = counted(then, m.name, per), b = counted(now, m.name, per);
      if (!b.n) return { state: 'unknown', why: 'empty', missing: per };
      const seen = { x: b.x, n: b.n, value: b.x / b.n, ...period, ...(b.n < GUARDRAIL.min ? { few: true } : {}) };
      if (!a.n) return { state: 'first', ...seen };
      return { state: verdict(twoProportion(Math.min(a.x, a.n), a.n, Math.min(b.x, b.n), b.n).z), was: a.x / a.n, ...seen };
    }
    const [a, b] = [then, now].map(t => added(t, m.name));
    const seen = { value: b.total, ...(b.money ? { money: true } : {}), ...period };
    if (!w.whole) return { state: 'first', ...seen };
    /* Counts vary like people who come by themselves, and money by what each payment added. */
    const spread = b.money || a.money ? a.sq + b.sq : a.total + b.total;
    return { state: spread > 0 ? verdict((b.total - a.total) / Math.sqrt(spread)) : 'same', was: a.total, ...seen };
  }

  /** The most that may be spent in a day. What the team spends is held within it beforehand (autonomy.js);
      an ad account's own numbers show what it really came to. */
  spent(m, { sources }) {
    const ads = sources.filter(s => s.kind === 'ads' && s.dataTo);
    if (!m.op.startsWith('<')) return { state: 'unknown', why: 'by_hand' };
    if (!ads.length) return { state: 'guarded', by: 'budget' };
    const to = midnight(this.h.now()) + DAY, from = to - DAYS * DAY;
    const days = {};
    for (const r of ads.flatMap(s => this.h.store.observations(s.id))) {
      const t = Date.parse(r.at);
      if (r.currency && r.value < 0 && t >= from && t < to) days[dayOf(r.at)] = (days[dayOf(r.at)] || 0) - r.value;
    }
    const [day, most] = Object.entries(days).sort((a, b) => b[1] - a[1])[0] || [null, 0];
    return { state: meets(m, Math.round(most * 100) / 100) ? 'holds' : 'broken', value: Math.round(most * 100) / 100, money: true, day, from: dayOf(iso(from)), to: lastDay(iso(to)) };
  }

  /** What the owner can miss for trying things out, in money and in hours a week. Nothing starts that can go over it
      without the owner's yes (tries.js), so it is over only when the owner said so. */
  missed(m) {
    const room = m.op.startsWith('<') ? this.h.tries.room() : null;
    if (!room) return { state: 'unknown', why: 'by_hand' };
    if (m.name === TRY_HOURS) return { state: 'guarded', by: 'budget' };
    return meets(m, room.lost) ? { state: 'guarded', by: 'budget', lost: room.lost } : { state: 'broken', by: 'lose', value: room.lost, money: true };
  }

  /** The last check of a requirement or constraint on a task that was done. */
  checked(ref) {
    const done = this.h.store.all('task').flatMap(t => (t.checks || []).filter(c => c.ref === ref && c.result !== 'not_run').map(c => ({ ...c, task: t.id, at: c.at || t.completedAt })));
    const last = done.sort((a, b) => a.at.localeCompare(b.at)).pop();
    return last ? { state: last.result === 'pass' ? 'holds' : 'broken', check: { by: last.checkedBy, evidence: last.evidence, task: last.task, at: last.at } } : null;
  }

  /* ---- what is settled in detail ---- */

  /** What is settled down to the last word, the newest first: what won a test with real people, what customers
      read now, and the UI kit. In a PvE these specifications come last. Nobody types them in: something is
      settled when real people or the owner decided it. */
  details() {
    const won = this.h.store.all('experiment').filter(e => e.status === 'concluded' && e.result && e.result.winner).map(e => {
      const v = e.variants.find(x => x.id === e.result.winner);
      return { kind: 'won', id: e.id, title: v.name, of: e.title, text: v.copy || v.description || '', serves: [e.objective.ref], at: e.result.decidedAt };
    });
    const read = this.h.made.inUse().filter(m => (this.h.workflow.step(m.step) || this.h.workflow.known(m.step) || {}).seen)
      .map(m => ({ kind: 'made', id: m.id, title: m.title, of: m.name, text: '', serves: m.serves, at: m.usedAt }));
    const kits = this.h.pve.uiKits(null).map(k => ({ kind: 'kit', id: k.ref, title: k.text, of: 'UI kit', text: formatKit(k.kit), serves: [k.ref], at: null }));
    return [...[...won, ...read].sort((a, b) => String(b.at).localeCompare(String(a.at))), ...kits];
  }

  /* ---- everything at once ---- */

  /** The facts a pit stop starts from, as they are now. They are kept with it, so that it stays clear what
      the owner decided on. */
  facts() {
    const now = this.h.data.money({ days: DAYS });
    const start = Date.parse(`${now.from}T00:00:00Z`);
    const earlier = this.h.store.money(iso(start - DAYS * DAY), iso(start));
    const sum = f => Math.round(earlier.filter(f).reduce((t, r) => t + r.total, 0) * 100) / 100;
    const ended = this.h.store.all('experiment').filter(e => e.startedAt && ENDED.includes(e.status));
    const last = ended[ended.length - 1];
    const asked = this.h.approvals.list().filter(a => a.requestedBy === TEAM && ['approved', 'rejected'].includes(a.status));
    const called = this.h.meeting.all().filter(r => r.state === 'resolved' && r.work && r.decision && r.answer[r.decision.item])
      .map(r => ({ p: r.answer[r.decision.item].round2, yes: r.outcome === 1 })).filter(x => x.p !== 0.5);
    const root = this.h.pve.root();
    need(root, 'There is no business PvE yet, so there is nothing to hold against the numbers.', 'not_found');
    const known = k => wishesOf(root).filter(w => w.known === k).map(w => w.id);
    const before = this.h.made.list({ step: PIT_STOP }).filter(m => m.decision).pop(), idea = this.h.made.idea(), model = this.h.made.model(), real = model && this.h.data.payers(), taken = this.h.made.apart(), beach = this.h.made.beachKept(), tries = this.h.tries.record(), edge = this.h.edge.now();
    return {
      at: this.h.now(), days: DAYS, version: root.version,
      money: { currency: now.currency, measured: now.measured, in: now.in, out: now.out, profit: now.profit, ...(earlier.length ? { was: sum(() => true) } : {}) },
      tests: { ended: ended.length, won: ended.filter(e => e.result && e.result.winner).length, ...(last ? { last: { id: last.id, title: last.title, winner: last.result && last.result.winner ? last.variants.find(v => v.id === last.result.winner).name : null } } : {}) },
      numbers: this.numbers(),
      wishes: { heard: known('heard'), seen: known('seen'), guess: known('guess') },
      ...(edge ? { edge: { most: edge.most, instead: edge.instead, others: edge.others, so: edge.so, corner: edge.corner, ...(edge.said.length ? { said: edge.said.slice(-3) } : {}), ...(edge.again ? { again: true } : {}) } } : {}),
      ...(idea ? { idea: { id: idea.id, title: idea.title, saves: savesOf(idea) } } : {}),
      ...(model ? { model: { id: model.id, title: model.title, model: model.model, learned: model.learned || {}, ...(real ? { real } : {}) } } : {}),
      ...(beach ? { beach } : {}),
      ...(tries ? { tries } : {}),
      ...(taken.length ? { taken: taken.map(({ id, title, apart: { of, core, about, use } }) => ({ id, title, apart: { of, core, about: about.map(({ part, holds }) => ({ part, holds })), use } })) } : {}),
      team: { agents: this.h.activeAgents().length, called: called.length, right: called.filter(x => (x.p > 0.5) === x.yes).length, asked: asked.length, agreed: asked.filter(a => a.status === 'approved').length, open: this.h.tasks.list({ status: 'open' }).length },
      ...(before ? { before: { id: before.id, what: before.decision.what, at: before.decision.at } } : {}),
    };
  }

  /** The facts in lines, for an agent or the command line: { project, innovation, team }. */
  lines(f = this.facts()) {
    const cur = f.money.currency;
    return {
      project: [
        f.money.measured ? `In the last ${f.days} days ${amount(f.money.in, cur)} came in and ${amount(Math.abs(f.money.out), cur)} went out: ${amount(f.money.profit, cur)} profit${f.money.was != null ? `, against ${amount(f.money.was, cur)} in the ${f.days} days before` : ''}.` : 'Nobody keeps count of the money yet, so profit is unknown.',
        f.tests.ended ? `${plural(f.tests.ended, 'test')} ended, ${f.tests.won} with a winner. The last one, ${f.tests.last.id}, “${f.tests.last.title}”: ${f.tests.last.winner ? `“${f.tests.last.winner}” won` : 'nothing won'}.` : 'No test has ended yet.',
        ...(f.before ? [`The last pit stop was ${f.before.id}, on ${dayOf(f.before.at)}: the owner decided to ${ADVICE_ON[f.before.what]}.`] : []),
      ],
      innovation: [
        ...f.numbers.map(r => numberLine(r, cur)),
        ...['heard', 'seen', 'guess'].filter(k => f.wishes[k].length).map(k => `Customer ${f.wishes[k].length > 1 ? 'wishes' : 'wish'} ${and(f.wishes[k])}: ${{ heard: 'customers said so', seen: 'the numbers show it', guess: 'still a guess' }[k]}.`),
        ...(f.wishes.heard.length + f.wishes.seen.length + f.wishes.guess.length ? [] : ['The PvE has no customer wishes.']),
        ...(f.edge ? [edgeText(f.edge)] : []),
        ...(f.idea ? [sentence(`The team builds on the change “${f.idea.title}” (${f.idea.id}). ${VALUE.name}: ${savesText(f.idea.saves, cur)}`)] : []),
        ...(f.model ? [[`The team works from the business model “${f.model.title}” (${f.model.id}). ${modelText(f.model, cur)}`, reallyText(f.model.model, f.model.real, cur)].filter(Boolean).join(' ')] : []),
        ...(f.beach ? [`${holdText(f.beach, cur)} ${sentence(saysOf(f.beach).join('. '))}`] : []),
        ...(f.tries ? [recordText(f.tries, cur)] : []),
        ...(f.taken || []).map(x => [`${cap(subjectName(x.apart.of))} was taken apart, to learn from (${x.id}).`, apartText(x), lessons(x.apart)].filter(Boolean).join(' ')),
      ],
      team: [
        `${plural(f.team.agents, 'agent')}. ${f.team.called ? `What the team thought most likely happened ${f.team.right} of ${plural(f.team.called, 'time')}.` : 'None of its forecasts has been answered yet.'}`,
        ...(f.team.asked ? [`The team asked the owner for ${plural(f.team.asked, 'thing')}, and the owner said yes to ${f.team.agreed === f.team.asked ? 'all of it' : f.team.agreed || 'none'}.`] : []),
        ...(f.team.open ? [`${plural(f.team.open, 'task')} open.`] : []),
      ],
    };
  }

  /** All of it in lines, for an agent or the command line: the facts, what is settled in detail, and where the
      business PvE itself still says too little. */
  overview() {
    return {
      days: DAYS, ...this.lines(), settled: this.details().map(detailLine),
      thin: this.h.pve.trace().thin.map(t => (t.ids.length ? `${t.text.replace(/\.$/, '')} (${t.ids.join(', ')}).` : t.text)),
    };
  }

  /* ---- the team's advice, and the changes that go with it ---- */

  /** The advice in a draft, checked: go_on, change or stop, and with change the changes to the business PvE,
      each with why. Together they have to make a PvE that can be used. */
  check({ advice, changes }) {
    need(Object.hasOwn(ADVICE_ON, advice), `The advice is one of: ${Object.keys(ADVICE_ON).join(', ')}.`);
    const given = list(changes);
    need(advice === 'change' || !given.length, `Changes go with the advice "change". You advise to ${ADVICE_ON[advice]}, so leave them out, or advise to change the plan.`);
    need(advice !== 'change' || given.length, 'Write out what should change in the PvE: changes: [{ why, change: { op, section, id, item } }].');
    need(given.length <= MAX_CHANGES, `At most ${MAX_CHANGES} changes at a time: the ones that matter most.`);
    let doc = this.h.pve.root();
    const out = given.map((c, i) => {
      need(c && typeof c === 'object' && c.change && typeof c.change === 'object', `Change ${i + 1} needs a change and why: { why, change: { op, section, id, item } }.`);
      const why = clean(c.why, 500);
      need(why, `Say why for change ${i + 1}: which numbers or which customers ask for it.`);
      const change = plainChange(c.change);
      const next = applyChange(doc, change), cls = classifyChange(doc, change);
      need(JSON.stringify(next) !== JSON.stringify(doc), `Change ${i + 1} leaves the PvE as it is.`);
      const done = { why, change, class: cls, text: describeChange(change, doc, cls) };
      doc = next;
      return done;
    });
    this.h.pve.checkReferences(doc);
    return { advice, changes: out };
  }

  /** Which of the changes still fit the PvE as it is now: it may have changed since. */
  fits({ changes }) {
    let doc = this.h.pve.root();
    return changes.map(({ change }) => {
      try {
        const next = applyChange(doc, change);
        this.h.pve.checkReferences(next);
        if (JSON.stringify(next) === JSON.stringify(doc)) return false;
        doc = next;
        return true;
      } catch { return false; }
    });
  }
}

/** Only what a change is made of, so that nothing else is kept with it. */
function plainChange(c) {
  need(['add', 'update', 'remove', 'set'].includes(c.op), 'A change has op add, update, remove or set.');
  return JSON.parse(JSON.stringify(c.op === 'set' ? { op: c.op, field: c.field, value: c.value } : { op: c.op, section: c.section, id: c.op === 'add' ? undefined : c.id, item: c.op === 'remove' ? undefined : c.item }));
}

const lastDay = to => dayOf(iso(Date.parse(to) - DAY));
const added = (totals, name) => totals.filter(t => t.metric === name).sort((a, b) => b.money - a.money)[0] || { total: 0, sq: 0, money: false };
function counted(totals, name, per) {
  const of = metric => (totals.find(t => t.metric === metric && !t.money) || { total: 0 }).total;
  return { x: Math.max(0, of(name)), n: Math.max(0, of(per)) };
}

const WHY = {
  unmeasured: r => `no source counts ${r.missing}`, empty: r => `no ${r.missing} counted yet`, old: r => `the last numbers are from ${r.last}`,
  by_hand: () => 'the numbers can’t tell; a person has to check it', unchecked: () => 'nobody has checked it yet', no_number: () => 'it has no metric, so nobody can tell',
};
const STATE = { holds: 'holds', broken: 'DOESN’T HOLD', close: 'over the limit, but with so few people it can be chance', guarded: 'kept by the harness', better: 'better', worse: 'WORSE', same: 'no clear difference', first: 'measured, with nothing earlier to compare', unknown: 'unknown' };

/** What was seen of one item, or why nothing was: "4 of 120, 3.3%". */
export function seenText(r, currency) {
  const worth = v => (r.n != null ? percent(v) : r.money ? amount(v, currency) : String(v));
  return r.state === 'unknown' ? WHY[r.why](r)
    : r.check ? `${r.check.evidence} (${r.check.by === 'person' ? 'checked by a person' : r.check.by === 'automated' ? 'an automated check' : 'checked by an agent'}, ${r.check.task})`
      : r.state === 'guarded' ? (r.by === 'budget' ? `${r.lost ? `${amount(r.lost, currency)} is gone so far, and ` : ''}nothing that goes over it can start` : 'pages outside it can’t launch')
        : `${r.n != null ? `${r.x} of ${r.n}, ` : ''}${worth(r.value)}${r.was != null ? ` against ${worth(r.was)} in the ${DAYS} days before` : ''}${r.day ? ` on the most expensive day, ${r.day}` : ''}${r.few ? ', with few people so far' : ''}`;
}

/** The same with what it means: "holds, 4 of 120, 3.3%". */
export const standText = (r, currency) => `${STATE[r.state]}${r.check || ['unknown', 'guarded'].includes(r.state) ? ':' : ','} ${seenText(r, currency)}`;

/** The same with the item, for an agent: "business:R1 (refunds/paid <= 5%): holds, 4 of 120, 3.3%." */
export const numberLine = (r, currency) => `${r.ref}${r.metric ? ` (${r.metric})` : ` “${r.text}”`}: ${standText(r, currency)}.`;

/** Something that is settled, in a line. */
export const detailLine = d => sentence(d.kind === 'won' ? `“${d.title}” won ${d.id}, “${d.of}” (${d.serves.join(', ')})${d.text ? `: ${d.text}` : ''}`
  : d.kind === 'made' ? `“${d.title}” (${d.id}, ${d.of}): customers read it now` : `The UI kit (${d.id}): ${d.text}`);
