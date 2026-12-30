/* The documents of the project. At every milestone the harness itself makes the document that belongs there:
   a proposal when the idea is clear, the project plan when the owner agrees to it, a design report, a launch
   plan, progress reports, a test report, an evaluation at every pit stop and a final report at the end. Which
   document belongs to which phase follows Roel Grit, Projectmanagement (document-words.js); how each one is
   written follows Elling and others, Rapportagetechniek (paper.js, document-write.js).

   A document is made from the record, right after whatever reached the milestone has been saved, and stays as
   it is from then on. A new version is added next to it when the plan or a design changes. Three things are
   looked up when it is read, because they are kept elsewhere for good: a version of the plan, a text the
   team made, and what the owner decided about it, which is known only later, like a signature.

   No agent writes a document and no AI is asked, so they cost nothing and say nothing that isn't in the
   record. A document that can't be made never stops the work: the harness tries again at the next change. */
import { Writer } from './document-write.js';
import { KINDS, PHASES, givesName, holdsName, markName, needName, oftenWord, partName, sameSteps, shapeName, signName, sourceName, subjectWords, useName, whenMade } from './document-words.js';
import { asks, wishesOf, SECTIONS } from './pve.js';
import { ENDED } from './experiments.js';
import { PIT_STOP } from './pitstop.js';
import { speaker, cap, guessLanguage, localDay } from './plain.js';
import { SHARE } from './model.js';
import { USE, pagesOf, partsOf } from './apart.js';
import { quoted, say, table } from './paper.js';
import { need, clean, list, OWNER, SYSTEM, TEAM } from './util.js';

const HOUR = 3600000, DAY = 24 * HOUR;
/** A document made longer than this after its milestone was made afterwards, and says so. */
const LATE = 36 * HOUR;
/** What may have reached a milestone. */
const MOVES = /^(pve|workflow|experiment|approval|made|project|harness|documents)\./;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/* A part of a text the team made: its name, and what it says. Without anything to say it falls away. */
const part = (name, ...texts) => { const kept = texts.filter(Boolean); return kept.length ? [{ type: 'head', text: name }, ...kept.map(text => ({ type: 'text', text }))] : []; };
/* What the project plan says about a step, so that the next plan can tell what changed. */
const stepOf = ({ id, type, name, what, task, parts, repeat, ask, seen, own, note }) => ({ id, type, name, what, task, parts, repeat, ask, seen, ...(own ? { own } : {}), ...(note ? { note } : {}) });
const stepsOf = w => ({ steps: w.steps.map(stepOf), order: w.order.map(stepOf), beside: w.beside.map(stepOf) });

export { KINDS, PHASES };

export class Documents {
  constructor(h) {
    this.h = h;
    this.busy = false;
    /** What couldn't be made the last time: [{ kind, key, error }]. */
    this.failed = [];
    /** Called with every document right after it was made, or when a decision was added to it. */
    this.onMade = null;
  }

  /* ---- settings ---- */

  saved() { return this.h.store.get('meta', 'documents') || {}; }

  /** lang: the language the documents are written in. names: the owner's own words for what is counted.
      off: the kinds the owner doesn't want. hands: who builds what a test needs, the team, or the owner with
      the team's texts. */
  settings() {
    const s = this.saved();
    return { lang: s.lang || this.guess(), names: s.names || {}, off: s.off || [], hands: s.hands || 'team', closings: s.closings || [] };
  }

  /** The language of the plan. */
  guess() {
    const root = this.h.pve.root();
    return root ? guessLanguage([root.title, root.request, root.problem, root.deliver.deliverable, root.deliver.outcome, ...SECTIONS.flatMap(k => root[k].map(x => x.text))].join(' ')) : 'en';
  }

  set(actor, patch) {
    this.h.requireOwner(actor, 'Only the owner chooses the documents.');
    const next = { ...this.saved() };
    if ('lang' in patch) { need(['en', 'nl'].includes(patch.lang), 'The documents can be written in English (en) or Dutch (nl).'); next.lang = patch.lang; }
    if ('names' in patch) next.names = { ...patch.names };
    if ('folder' in patch) {
      if (patch.folder) next.folder = { dir: clean(patch.folder.dir, 500), as: clean(patch.folder.as, 10) };
      else delete next.folder;
      need(!next.folder || (next.folder.dir && next.folder.as), 'Say which folder, and as what.');
    }
    if ('hands' in patch) { need(['team', 'owner'].includes(patch.hands), 'What a test needs is built by the team or by the owner.'); next.hands = patch.hands; }
    if ('off' in patch) {
      need(list(patch.off).every(k => Object.hasOwn(KINDS, k)), `A document is one of: ${Object.keys(KINDS).join(', ')}.`);
      next.off = [...new Set(list(patch.off))];
    }
    if (same(next, this.saved())) return this.settings();
    return this.h.store.tx(() => {
      this.h.store.put('meta', 'documents', next, this.h.now());
      this.h.log(OWNER, 'documents.set', '', { changed: Object.keys(patch) });
      return this.settings();
    });
  }

  /** Whether the owner gets this kind. */
  turn(actor, kind, on) {
    need(Object.hasOwn(KINDS, kind), `A document is one of: ${Object.keys(KINDS).join(', ')}.`, 'not_found');
    const { off } = this.settings();
    return this.set(actor, { off: on ? off.filter(k => k !== kind) : [...off, kind] });
  }

  speaks(lang) {
    const s = this.settings();
    return speaker({ lang: lang || s.lang, currency: this.h.policy().currency, names: s.names });
  }

  writer(lang) {
    const { hands, off } = this.settings();
    return new Writer(this.h, this.speaks(lang), { hands, off });
  }

  /* ---- making them ---- */

  /** Harness.log tells about everything that happens. What may have reached a milestone is looked at as soon
      as it has been saved. New numbers only matter when a week of a running test is full. */
  noticed(type) { if (MOVES.test(type) || (type === 'data.imported' && this.weekly())) this.h.store.later(() => this.flush()); }

  /** Whether a running test has a full week that nothing has been written about, or only just. */
  weekly() {
    if (this.settings().off.includes('progress')) return false;
    return this.h.store.all('experiment').some(e => {
      const week = this.week(e), had = week && this.byKey(`progress:${e.id}:${week}`);
      return week > 0 && (!had || this.recent(had));
    });
  }

  /** How many full weeks a test has been running, without the time it was paused. */
  week(exp) { return exp.status === 'running' ? Math.floor((Date.parse(this.h.now()) - Date.parse(exp.startedAt) - (exp.pausedMs || 0)) / (7 * DAY)) : 0; }

  /** Whether a document was made within the last hour. Until then it is written again instead of added to. */
  recent(d) { return !!d && Date.parse(this.h.now()) - Date.parse(d.createdAt) < HOUR; }

  /** Makes what is due, right after a change has been saved. It never throws, because the change stands. */
  flush() {
    if (this.busy) return;
    this.busy = true;
    try {
      const done = this.h.store.tx(() => this.update());
      if (this.onMade) for (const id of done) this.onMade(this.get(id));
    } catch (error) {
      this.failed = [{ kind: '', key: '', error: error.message }];
    } finally {
      this.busy = false;
    }
  }

  /** Makes every document that is due, and returns the ids of what is new or has changed. */
  update() {
    const root = this.h.pve.root(), out = [];
    this.failed = [];
    if (!root) return out;
    const open = this.byKey('proposal:1');
    if (open && open.open) {
      const { open: gone, ...rest } = open;
      this.h.store.put('document', open.id, rest, this.h.now());
      out.push(open.id);
    }
    for (const m of this.reached(root)) {
      try {
        out.push(this.h.store.attempt(() => this.make(m)).id);
      } catch (error) {
        this.failed.push({ kind: m.kind, key: m.key, error: error.message });
      }
    }
    return [...out, ...this.decided()];
  }

  /** The documents whose decision has been taken since they were made. */
  decided() {
    const seen = this.h.store.get('meta', 'documents-decided') || {}, now = {};
    for (const d of this.all()) for (const b of d.parts.flatMap(x => x.blocks)) if (b.type === 'record' && b.of === 'decision') now[d.id] = JSON.stringify(this.decision(b, this.speaks(d.lang)));
    const changed = Object.keys(now).filter(id => seen[id] !== undefined && seen[id] !== now[id]);
    if (!same(seen, now)) this.h.store.put('meta', 'documents-decided', now, this.h.now());
    return changed;
  }

  /** The milestones that have been reached and have no document yet, oldest first:
      [{ kind, key, subject, at, about }]. at is when the milestone was reached. */
  reached(root) {
    const { h } = this, { off, closings, lang } = this.settings(), now = h.now();
    const docs = this.all(), have = new Set(docs.map(d => d.key)), out = [];
    const add = (kind, key, subject, at, about, more = {}) => { if (!have.has(key) && (more.always || !off.includes(kind))) out.push({ kind, key, subject, at, about, ...more }); };
    /* The sources send their numbers one after the other, so what comes in within the hour still counts. */
    const progress = (key, subject, about) => {
      const had = docs.find(d => d.key === key), basis = this.recent(had) || !had ? h.store.sourceStats().map(s => [s.source, s.rows, s.last]) : null;
      if (basis && !(had && same(had.basis, basis))) add('progress', had ? `${key}:again` : key, subject, now, about, { basis, ...(had ? { again: had } : {}) });
    };
    const flow = h.workflow.get(), steps = stepsOf(flow), first = h.pve.history(root.id)[0];

    add('proposal', 'proposal:1', 'project', first.at, { doc: h.pve.at(root.id, 1), steps, at: first.at });

    /* The plan, when it asks for something else or the steps are different. A plan that changes again within
       the hour is written again, not added to. */
    const plans = docs.filter(d => d.kind === 'plan'), last = plans[plans.length - 1], basis = { version: root.version, lang, steps };
    if (!last || !sameSteps(last.basis.steps, steps) || last.basis.lang !== lang || asks(h.pve.at(root.id, last.basis.version)) !== asks(root)) {
      const again = this.recent(last) ? last : null, before = again ? plans[plans.length - 2] : last;
      add('plan', `plan:${again ? `${again.version}:again` : plans.length + 1}`, 'project', last ? now : root.updatedAt, {
        doc: root, steps, at: last ? now : root.updatedAt, ...(before ? { before: { doc: h.pve.at(root.id, before.basis.version), steps: before.basis.steps, at: before.milestone, lang: before.lang } } : {}),
      }, { basis, ...(again ? { again } : {}) });
    }

    const tests = flow.steps.some(s => s.type === 'test');
    for (const { id } of h.store.all('experiment')) {
      const exp = h.experiments.get(id), rev = exp.revision || 1, ended = ENDED.includes(exp.status);
      if (exp.startedAt || !ended) add('design', `design:${id}:${rev}`, id, exp.revisedAt || exp.createdAt, { exp });
      const asked = h.approvals.list().filter(a => a.type === 'launch' && a.subject === id), waits = asked.find(a => a.status === 'pending');
      if (waits) add('launch', `launch:${id}:${rev}:${waits.id}`, id, waits.createdAt, { exp, launch: waits.payload, at: waits.createdAt, approval: waits.id });
      else if (exp.startedAt && exp.launch && ![...have].some(k => k.startsWith(`launch:${id}:${rev}:`))) {
        const yes = asked.find(a => a.status === 'approved'), at = yes ? yes.createdAt : exp.startedAt;
        add('launch', `launch:${id}:${rev}:${yes ? yes.id : 'start'}`, id, at, { exp, launch: exp.launch, at, ...(yes ? { approval: yes.id } : {}) });
      }
      const week = this.week(exp);
      if (week) progress(`progress:${id}:${week}`, id, { exp, week });
      if (exp.startedAt && ended) add('test', `test:${id}`, id, exp.result ? exp.result.decidedAt : exp.stop.at, { exp });
    }

    /* A workflow without a test: what the team made is the design, and the work itself goes week by week. */
    const work = tests ? null : this.work(flow);
    if (work) {
      add('design', 'design:work', 'work', work.at, { made: work.made });
      /* Nothing goes into use while the team only learns from others, so there is no progress to report on. */
      const week = h.stopped() || work.made.every(m => m.apart) ? 0 : Math.floor((Date.parse(now) - Date.parse(work.at)) / (7 * DAY));
      if (week) progress(`progress:work:${week}`, 'work', { week, since: work.at });
    }

    for (const m of h.made.list({ step: PIT_STOP })) {
      if (!m.review || !m.facts) continue;
      add('evaluation', `evaluation:${m.id}`, m.id, m.createdAt, { stop: m });
      if (m.decision && m.decision.what === 'stop') add('final', `final:${m.id}`, 'project', m.decision.at, { at: m.decision.at, why: 'pitstop', note: m.decision.note });
    }
    closings.forEach((c, i) => add('final', `final:close-${i + 1}`, 'project', c.at, { at: c.at, why: 'close', note: c.note }, { always: true }));
    return out.sort((a, b) => a.at.localeCompare(b.at) || KINDS[a.kind].phase - KINDS[b.kind].phase);
  }

  /** What the team has made once every step of a workflow without a test is done: { made, at }, or null. */
  work(flow) {
    const steps = flow.order.filter(s => s.type === 'make' && s.id !== PIT_STOP && s.id !== 'lookback');
    /* A step has one version in use, except the one that takes businesses apart: the team learns from several. */
    const made = steps.map(s => this.h.made.inUse().filter(m => m.step === s.id));
    if (!steps.length || !made.every(all => all.length)) return null;
    /* The first time counts: a step that is done again every week doesn't start the work again. */
    const firsts = steps.map(s => this.h.made.list({ step: s.id }).map(m => m.usedAt).filter(Boolean).sort()[0]);
    return { made: made.flat(), at: firsts.sort()[firsts.length - 1] };
  }

  make({ kind, key, subject, at, about, basis, again, open }) {
    const { h } = this, now = h.now(), { lang } = this.settings();
    const paper = this.writer(lang).write(kind, about);
    /* A progress report is about its own week, so the next one isn't a new version of it. */
    const id = again ? again.id : `doc-${h.store.next('doc')}`, version = again ? again.version : kind === 'progress' ? 1 : this.all().filter(d => d.kind === kind && d.subject === subject).length + 1;
    const late = Date.parse(now) - Date.parse(at) > LATE;
    const doc = {
      id, kind, key: again ? again.key : key, phase: KINDS[kind].phase, subject, version, lang, project: (about.doc || h.pve.root()).title, milestone: at, createdAt: now,
      ...(about.exp ? { topic: about.exp.title } : {}), ...(late ? { late } : {}), ...(open ? { open } : {}), ...(basis ? { basis } : {}), ...paper,
    };
    h.store.put('document', id, doc, now);
    if (late) this.mark(id);
    else if (again) this.mark(id, false);
    h.log(SYSTEM, 'document.made', id, { kind, subject, version, ...(again ? { again: true } : {}) });
    return doc;
  }

  /** The proposal, as soon as the idea is clear enough to judge and before the owner agrees to anything. It
      follows the idea until then. */
  propose({ doc }) {
    if (this.h.pve.root() || this.settings().off.includes('proposal')) return null;
    const had = this.byKey('proposal:1'), at = this.h.now();
    return this.h.store.tx(() => this.make({ kind: 'proposal', key: 'proposal:1', subject: 'project', at, about: { doc, steps: stepsOf(this.h.workflow.get()), at }, open: true, ...(had ? { again: had } : {}) }));
  }

  /** The owner ends the project: everything stops, and the final report is made. */
  close(actor, { note } = {}) {
    this.h.requireOwner(actor, 'Only the owner ends the project.');
    need(this.h.pve.root(), 'There is no agreed plan yet, so there is nothing to close.', 'conflict');
    need(!this.closed(), 'The project is closed already.', 'conflict');
    this.h.store.tx(() => {
      const said = clean(note, 2000), s = this.saved();
      this.h.end(OWNER, said || 'The project is closed.', said);
      const { at } = this.h.stopState().ended;
      this.h.store.put('meta', 'documents', { ...s, closings: [...(s.closings || []), { at, note: said }] }, at);
      this.h.log(OWNER, 'project.closed', '', { note: said });
    });
    return this.latest('final');
  }

  /** When the owner ended the project, here or at a pit stop, and what they said: { at, note }. null while it
      is open, or goes on again. */
  closed() { return this.h.stopState().ended || null; }

  /* ---- finding them ---- */

  all() { return this.h.store.all('document').sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4))); }

  byKey(key) { return this.all().find(d => d.key === key) || null; }

  get(id) {
    const d = this.h.store.get('document', id);
    need(d, `There is no document "${id}".`, 'not_found');
    return d;
  }

  /** The newest document of a kind, about one test or pit stop if subject is given, or null. */
  latest(kind, subject) { return this.all().filter(d => d.kind === kind && (!subject || d.subject === subject)).pop() || null; }

  /** What there is to know about a document without reading it. fresh: the owner hasn't opened it, and it is no
      older than a week. After that it isn't news any more. */
  about(d) {
    const seen = this.h.store.get('meta', 'documents-seen') || {};
    const { id, kind, phase, subject, version, lang, title, about, project, topic, milestone, createdAt } = d;
    return { id, kind, name: KINDS[kind][lang][0], phase, subject, version, lang, title, about: about || '', project, topic: topic || '', day: localDay(milestone), createdAt, late: !!d.late, open: !!d.open, seen: !!seen[id], fresh: !seen[id] && Date.parse(this.h.now()) - Date.parse(createdAt) < 7 * DAY };
  }

  /** Every document, oldest first. */
  list({ kind, subject } = {}) { return this.all().filter(d => (!kind || d.kind === kind) && (!subject || d.subject === subject)).map(d => this.about(d)); }

  /** The project in its six phases, with the documents each one has or is going to get:
      [{ n, name, kinds: [{ kind, name, when, off, docs }] }]. */
  phases(lang = this.settings().lang) {
    const { off } = this.settings(), docs = this.list(), flow = this.h.workflow.get(), kinds = this.writer(lang).kinds(flow), tests = flow.steps.some(s => s.type === 'test');
    return PHASES.map(x => ({
      n: x.n, name: x[lang],
      kinds: Object.keys(KINDS).filter(k => KINDS[k].phase === x.n && (kinds.includes(k) || docs.some(d => d.kind === k) || off.includes(k)))
        .map(k => ({ kind: k, name: KINDS[k][lang][0], when: whenMade(k, lang, tests), off: off.includes(k), docs: docs.filter(d => d.kind === k) })),
    }));
  }

  /** The new documents the owner hasn't opened yet. A newer one about the same takes its place. */
  news() {
    const all = this.list();
    return all.filter((d, i) => d.fresh && !all.some((x, j) => j > i && x.kind === d.kind && x.subject === d.subject));
  }

  /** The owner has opened it, and with it every earlier one about the same. */
  seen(actor, id) {
    this.h.requireOwner(actor);
    const d = this.get(id), all = this.all();
    for (const x of all.slice(0, all.findIndex(y => y.id === id) + 1)) if (x.kind === d.kind && x.subject === d.subject) this.mark(x.id);
  }

  mark(id, on = true) {
    const seen = this.h.store.get('meta', 'documents-seen') || {};
    if (!!seen[id] === on) return;
    const { [id]: was, ...rest } = seen;
    this.h.store.put('meta', 'documents-seen', on ? { ...rest, [id]: this.h.now() } : rest, this.h.now());
  }

  /* ---- reading them ---- */

  /** A document in full, with what is kept elsewhere filled in. */
  read(id) {
    const d = this.get(id), s = this.speaks(d.lang), { t } = s;
    let no = Math.max(0, ...d.parts.flatMap(x => [...x.blocks, ...x.sections.flatMap(y => y.blocks)]).filter(b => b.type === 'table').map(b => Number(b.no)));
    const number = ({ key, ...b }) => (b.type === 'table' ? { ...b, no: String(++no) } : b);
    const kept = { pve: 'pve', made: 'text', archive: 'archive', decision: 'decision' };
    /* {tables} in a text becomes the numbers of the tables that come with it. */
    const look = b => {
      const blocks = this[kept[b.of]](b, s).filter(Boolean).map(number), nos = blocks.filter(x => x.type === 'table').map(x => x.no);
      const tables = nos.length > 1 ? t(`Tables ${nos[0]} to ${nos[nos.length - 1]} give`, `Tabel ${nos[0]} tot en met ${nos[nos.length - 1]} geven`) : t(`Table ${nos[0]} gives`, `Tabel ${nos[0]} geeft`);
      return blocks.map(x => (x.type === 'p' ? { ...x, text: x.text.replace('{tables}', tables) } : x));
    };
    const fill = blocks => blocks.flatMap(b => (b.type === 'record' ? look(b) : [b]));
    return {
      ...this.about(d), reader: d.reader, question: d.question,
      note: d.open ? t('This is a draft: it changes along until the owner agrees.', 'Dit is een concept: het verandert mee totdat de opdrachtgever akkoord gaat.')
        : d.late ? t(`Made afterwards, on ${s.date(d.createdAt)}, from what was kept.`, `Achteraf gemaakt, op ${s.date(d.createdAt)}, uit wat er bewaard is.`) : '',
      parts: d.parts.map(x => ({ ...x, blocks: fill(x.blocks), sections: x.sections.map(y => ({ ...y, blocks: fill(y.blocks) })) })),
    };
  }

  /** A version of the plan in full, with its numbers: the programme of requirements. */
  pve({ version }, s) {
    const { t } = s, doc = this.h.pve.at(this.h.pve.root().id, version), facts = this.writer(s.lang);
    const from = x => s.and((x.from || []).filter(id => wishesOf(doc).some(w => w.id === id)));
    const no = t('No.', 'Nr.');
    return [
      { type: 'p', text: t(`{tables} the programme of requirements in full: version ${version}, of ${s.date(doc.updatedAt)}. The team holds its work against it, and uses the same numbers.`, `{tables} het volledige programma van eisen: versie ${version}, van ${s.date(doc.updatedAt)}. Het team toetst zijn werk eraan, en gebruikt dezelfde nummers.`) },
      table('wishes', t('Wishes of the people it is for', 'Wensen van de mensen voor wie het is'), [no, t('Wish', 'Wens'), t('Whose', 'Van wie')], wishesOf(doc).map(w => [w.id, w.text, w.who])),
      table('requirements', t('Requirements', 'Eisen'), [no, t('Requirement', 'Eis'), t('Check', 'Controle'), t('From wish', 'Uit wens')], doc.requirements.map(x => [x.id, x.text, [x.check, x.metric && s.metric(x.metric)].filter(Boolean).join('\n'), from(x)])),
      table('constraints', t('Fixed limits', 'Vaste grenzen'), [no, t('Limit', 'Grens'), t('Number', 'Getal')], doc.constraints.map(x => [x.id, x.text, x.metric ? s.metric(x.metric) : x.ui && facts.kit(x.ui)])),
      table('goals', t('Goals', 'Doelen'), [no, t('Goal', 'Doel'), t('What has to improve', 'Wat beter moet worden')], doc.preferences.map(x => [x.id, x.text, x.metric && s.metric(x.metric, 'preferences')])),
    ];
  }

  /** A text the team made, part by part. but: how many of the last parts to leave out. Of an idea with a test
      the parts hold everything, the numbers of the test too. What it is worth to people stands with what the
      project is for, as it was known when the document was made. */
  text({ id, but = 0 }, s) {
    const m = this.h.store.get('made', id);
    if (!m) return [{ type: 'p', text: s.t('This text isn’t kept any more.', 'Deze tekst is niet meer bewaard.') }];
    if (m.apart) return this.taken(m, s);
    const parts = but ? m.parts.slice(0, -but) : m.parts;
    return [...parts.flatMap(p => [parts.length > 1 ? { type: 'head', text: partName(m.step, p.name, s.lang) } : null, ...p.text.split(/\n{2,}/).map(text => ({ type: 'text', text }))]), ...(m.model ? this.sums(m.model, s) : []), ...(m.beach ? this.groups(m.beach, s) : [])];
  }

  /** The small groups the team laid side by side, as it saw them before anybody was asked: what counts, and of each
      group who they are, what makes them easy to capture or not, what the owner says to them, and who is next to them.
      What they did when they were asked stands with what the document is about, as it was known when it was made. */
  groups({ measure: { yes, ask, least }, groups, only }, s) {
    const { t } = s, bare = text => text.replace(/[.!?]$/, '');
    return [
      ...part(t('What counts', 'Wat telt'), say(yes, t(`The owner asks ${s.num(ask)} people of each group, and at least ${s.num(least)} of them have to do it`, `De opdrachtgever vraagt ${s.num(ask)} mensen uit elke groep, en minstens ${s.num(least)} van hen moeten het doen`))),
      ...groups.flatMap(g => part(g.name,
        say(g.who, g.size === null ? '' : `${s.some(g.size, 'There is one of them|There are about # of them', 'Er is er één|Het zijn er ongeveer #')}${g.source ? ` (${bare(g.source)})` : ''}`),
        g.same && `${t('What they all need', 'Wat ze allemaal nodig hebben')}: ${g.same}`,
        g.need && [g.need.job && `${needName('job', s.lang)}: ${g.need.job}`, ...['pains', 'gains'].map(k => g.need[k].length && `${needName(k, s.lang)}: ${g.need[k].map(x => (x.answer ? `${x.what} (${givesName(k, s.lang)}: ${x.answer})` : x.what)).join('; ')}`)].filter(Boolean).join('\n'),
        Object.entries(g.signs).map(([id, x]) => `${signName(id, s.lang)}: ${markName(x.is, s.lang).toLowerCase()}${x.why ? `. ${bare(x.why)}` : ''}`).join('\n'),
        g.better && `${t('What makes it clearly better for them', 'Wat het duidelijk beter voor hen maakt')}: ${g.better}`,
        g.say && `${t('What the owner says to them', 'Wat de opdrachtgever tegen hen zegt')}: “${bare(g.say)}”`,
        g.next.length ? `${t('Who comes after them', 'Wie er na hen komen')}: ${g.next.map(x => (x.why ? `${x.name} (${bare(x.why)})` : x.name)).join('; ')}` : '')),
      ...(only ? part(t('Where it goes', 'Waar het naartoe gaat'), t(`Group by group, until this business is the only one in ${quoted(only)}`, `Groep voor groep, tot dit bedrijf het enige is in ${quoted(only)}`)) : []),
    ];
  }

  /** The amounts of a business model, each with where it comes from, and what has to be true for it to work. What is
      left of them stands with what the project is for. Those of a business that was taken apart are said the same way. */
  sums({ income, each, fixed, hours = null, must, currency }, s) {
    const { t } = s;
    const amount = x => (x.amount === null ? t('nobody knows how much yet', 'nog niemand weet hoeveel') : x.every === SHARE ? t(`${s.num(x.amount)}% of what they pay`, `${s.num(x.amount)}% van wat die betaalt`) : `${s.money(x.amount, currency)} ${oftenWord(x.every, s.lang)}`);
    const rows = xs => (xs.length ? [xs.map(x => `${x.what}: ${amount(x)}${x.source ? ` (${x.guess ? t('a guess, based on: ', 'een aanname, op basis van: ') : ''}${x.source.replace(/\.$/, '')})` : ''}`).join('\n')] : []);
    return [
      ...part(t('What one customer pays', 'Wat één klant betaalt'), ...rows(income)),
      ...part(t('What one customer costs', 'Wat één klant kost'), ...rows(each)),
      ...part(t('What it costs anyway', 'Wat het sowieso kost'), ...rows(fixed)),
      ...part(t('What it asks of the owner', 'Wat het van de opdrachtgever vraagt'), ...(hours === null ? [] : [s.some(hours, 'About one hour a week|About # hours a week', 'Ongeveer één uur per week|Ongeveer # uur per week')])),
      ...part(t('What has to be true for it to work', 'Wat er waar moet zijn om het te laten werken'), ...must.map((x, i) => `${i + 1}. ${say(x.text, x.find)}`)),
    ];
  }

  /** What was taken apart, in full: what it comes down to and changes for people, its nine parts, each with what
      happens without it and how anyone knows, how it earns, what it rests on, what this business can do with the
      pieces, and the pages where it was found. */
  taken(m, s) {
    const { t } = s, a = m.apart, facts = this.writer(s.lang);
    return [
      ...part(t('What was taken apart', 'Wat er ontleed is'), `${cap(subjectWords(a.of, s.lang))}${a.of.site ? ` (${a.of.site})` : ''}`),
      ...part(t('What it comes down to', 'Waar het op neerkomt'), a.core),
      ...part(t('What it changes for people', 'Wat het voor mensen verandert'), a.before && `${a.before} → ${a.after}`),
      ...facts.worth(a.saves, a.currency).flatMap(([name, text]) => part(name, text)),
      ...part(t('What does the work already', 'Wat het werk al doet'), a.uses.map(id => sourceName(id, s.lang)).join('\n')),
      ...partsOf(m).flatMap(x => part(partName(m.step, x.name, s.lang), ...x.text.split(/\n{2,}/).map((text, i, all) => (i < all.length - 1 ? text : say(text, facts.sure(a, x)))), say(holdsName(x.holds, s.lang), cap(x.without)))),
      ...part(t('How it earns', 'Hoe het geld verdient'), shapeName(a.shape, s.lang)),
      ...this.sums({ ...a, must: [] }, s),
      ...part(t('What is left of that', 'Wat daarvan overblijft'), a.income.length ? facts.leaves(a, a.currency).join('\n') : ''),
      ...part(t('What it rests on', 'Waar het op rust'), ...a.must.map((x, i) => `${i + 1}. ${say(x.text, x.find)}`)),
      ...part(t('What this business can do with the pieces', 'Wat dit bedrijf met de stukken kan'), Object.keys(USE).flatMap(k => a.use.filter(x => x.what === k).map(x => `${useName(k, s.lang)}: ${x.text}`)).join('\n')),
      ...part(t('Where it was found', 'Waar het gevonden is'), pagesOf(a).map(x => (x.on ? `${x.name}: ${x.url}` : x.url)).join('\n')),
    ];
  }

  /** Every document of the project up to a moment. */
  archive({ until }, s) {
    const { t } = s, docs = this.list().filter(d => d.day <= localDay(until));
    return [
      { type: 'p', text: t('{tables} every document of the project. Together they are its archive.', '{tables} alle documenten van het project. Samen vormen ze het archief.') },
      table('archive', t('The archive', 'Het archief'), [t('Date', 'Datum'), 'Document', t('Title', 'Titel')], docs.map(d => [s.date(d.day), `${d.name}${d.version > 1 ? `, ${t('version', 'versie')} ${d.version}` : ''}`, d.about ? `${d.title}\n${d.about}` : d.title])),
    ];
  }

  /** What the owner decided about it, and when. */
  decision({ on, id, approval }, s) {
    const { t } = s, { h } = this;
    const box = (what, at, note, more = []) => [{ type: 'decision', rows: [[t('Decision', 'Beslissing'), what], ...(at ? [[t('Date', 'Datum'), s.date(at)]] : []), ...(note ? [[t('Explanation', 'Toelichting'), note]] : []), ...more] }];
    const waits = box(t('Not taken yet', 'Nog niet genomen'));
    if (on === 'proposal') {
      const root = h.pve.root();
      return root ? box(t('The owner agreed: the idea has become a plan', 'De opdrachtgever ging akkoord: het idee is een plan geworden'), h.pve.history(root.id)[0].at) : waits;
    }
    if (on === 'launch') {
      const exp = h.store.get('experiment', id), a = approval && h.store.get('approval', approval);
      const begun = exp && exp.startedAt ? [[t('Started', 'Begonnen'), s.date(exp.startedAt)]] : [];
      if (a) {
        return a.status === 'pending' ? waits : box({ approved: t('The owner said yes', 'De opdrachtgever zei ja'), rejected: t('The owner said no', 'De opdrachtgever zei nee') }[a.status] || t('Withdrawn: the test was changed or dropped', 'Ingetrokken: de test is gewijzigd of vervallen'), a.decidedAt, a.status === 'withdrawn' ? '' : a.note, begun);
      }
      return exp && exp.launch ? box(exp.launch.by === OWNER ? t('The owner started the test', 'De opdrachtgever startte de test') : exp.quick ? t('The team started the test, because little can be lost with it', 'Het team startte de test, omdat er weinig mee te verliezen valt') : t('The team started the test within the room it has', 'Het team startte de test binnen de ruimte die het heeft'), exp.startedAt) : waits;
    }
    const m = h.store.get('made', id), d = m && m.decision;
    if (!d) return m && m.status === 'sent_back' ? box(t('The owner sent it back to the team', 'De opdrachtgever stuurde het terug naar het team'), m.endedAt, m.note) : m && m.status === 'dropped' ? box(t('Dropped: the step was taken out of the workflow', 'Vervallen: de stap is uit de werkwijze gehaald')) : waits;
    const who = d.by === TEAM ? t('The team', 'Het team') : t('The owner', 'De opdrachtgever'), n = (d.changes || []).length;
    return box({
      go_on: t(`${who} went on with the plan as it is`, `${who} ging door met het plan zoals het is`), stop: t(`${who} stopped`, `${who} stopte`),
      change: d.own ? t(`${who} changed the plan in another way than the team advised`, `${who} wijzigde het plan anders dan het team adviseerde`) : s.some(n, `${who} changed the plan with one of the proposals|${who} changed the plan with # of the proposals`, `${who} wijzigde het plan met één van de voorstellen|${who} wijzigde het plan met # van de voorstellen`),
    }[d.what], d.at, d.note);
  }
}
