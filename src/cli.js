/* The owner's command line. Agents never use it: they connect over MCP (`harness mcp --agent <id>`). */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { Harness, HarnessError, OWNER, SOURCE_KINDS } from './harness.js';
import { renderReport } from './report.js';
import { formatMetric } from './pve.js';
import { formatKit } from './ui.js';
import { WORK, EVIDENCE_KINDS } from './meeting.js';
import { WAYS, SOURCES, CHANGES, PROCESSES, PAID, SEARCH, USEFUL_TEST, EXAMPLE, EVERY, low, ruleText, trialText } from './leverage.js';
import { money, plural, and, TEAM } from './util.js';

const HELP = `harness: agents run the business, the owner's programme of requirements (PvE) decides what counts.

Set up
  harness init --name "My business"            create a workspace (harness.db) in this folder
  harness agent add <id> --model <label>       register an agent
  harness agent list | suspend <id> | activate <id>
  harness cap <level|none>                     cap the level the team may act at without you (none lifts the cap)
  harness mcp --agent <id>                     run the MCP server for one agent (put this in the agent's MCP config)

The PvE
  harness pve import <file.md> --id business   import a PvE (the …-pve.md that Systems Engineering downloads works)
  harness pve import <file.md> --id <id> --parent <id> --kind funnel
  harness pve list | show <id> | export <id> [--out file.md] | history <id> | trace
  harness ui [<pve>] [--catalog]               the UI kit pages are built from, what agents are told, libraries by role

The workflow: the steps the team takes, plugged together like building blocks
  harness workflow                             the steps in order, where each is, and what comes next
  harness workflow list                        the steps you can plug in, and the ready-made workflows
  harness workflow use <id|file.json>          switch to a ready-made workflow, or to one someone shared
  harness workflow add <id|file.json> [--at 2] plug in a step, in its natural place or in yours
  harness workflow add --name "…" --task "…"   plug in a step of your own. --parts "Name; Name": what has to be in
                                               it; --seen yes: customers will read it
  harness workflow set <step> --note "…"       what the team should know about a step. A step that makes something
                                               also takes --repeat once|round|week and --ask yes|no: whether it
                                               waits for your yes
  harness workflow move <step> <place> | remove <step> | forget <step> | undo
  harness workflow export [<step>] [--out file.json]   to share the steps, without your notes
  harness made [<id>]                          what the team made and works from, or one of them in full
  harness made use <id> | back <id> --note "…" | drop <id>   say yes, have it made again, or go on without it
  harness made export <id> --out file.md       to change it yourself; then: harness made write <step> <file.md>

The leverage map: start from what is there already, at zero cost
  harness leverage [redirect|coordinate|inform]   the map: what does the work already, changes to get good at with a
                                               first test for each, where else they help, and what still costs money
  harness workflow use zero                    a workflow that starts from the map; or: harness workflow add leverage
  harness made tried <id> --before 40 --after 31 [--minutes 60] [--note "…"]
                                               what you measured when you tried an idea once. What was agreed before
                                               the test decides: the team builds on it, or drops it and looks further
  harness made skip <id>                       go on without the test

Real-world data: only this counts as progress, and profit is the gold standard
  harness source add <id> --kind <kind> --provides a,b [--note "…"]
                                               connect a source: ${SOURCE_KINDS.join(', ')}
  harness source list | on <id> | off <id> | provides <id> a,b
  harness import <file> --source <id>          add its rows: CSV with a header, JSON, or JSON Lines. Columns:
                                               at, metric, value; currency for money (+ in, - out); experiment,
                                               version and unit for a test; channel and via for where people
                                               came from; id, the source's own row id
  harness money [--days 28]                    money in and out per week, and profit

Organic growth: flagged from your data, researched by the team, then funded from the extra profit
  harness growth [<id>]                        what was flagged, the research, and the money set aside
  harness channel list | <name> organic|paid   which channels count as organic: only these are watched

Your decisions
  harness status                               what waits for you, profit, agents, experiments, gaps
  harness approvals                            the queue
  harness approve <approval-id> [--note "…"]
  harness reject <approval-id> --note "…"
  harness close <meeting-id>                   stop waiting: the meeting's stage ends with what has been sealed
  harness cancel <meeting-id> --note "…"       cancel a meeting; work it already made stays, its forecast isn't scored
  harness resolve <meeting-id> yes|no          score a forecast no test answers, like a spending request or a task report
  harness abort <experiment-id> --note "…"     end an experiment without a decision
  harness stop "reason"                        pause every experiment and all launches and spending
  harness resume
  harness policy [set <key> <json>]            levels, confidence, dailySpend, launchLevel, pveLevel, allowPriceTests,
                                               currency, requireProfit, reinvest, growthShare

Looking
  harness meetings | meeting <id>              the team's meetings: drafts, votes, estimates, talk, and what the team decided
  harness experiments | experiment <id> | findings | log [--limit 30]
  harness report [--out report.html]           the owner's view as one HTML page
  harness demo [--out folder]                  a simulated business run by three scripted agents

Options: --db <path> (or HARNESS_DB) chooses the workspace file. --json prints JSON.`;

function say(line = '') { process.stdout.write(line + '\n'); }

function show(value, json) {
  if (json || typeof value !== 'string') say(typeof value === 'string' ? value : JSON.stringify(value, null, 2));
  else say(value);
}

function statusText(s) {
  const lines = [s.workspace || 'Harness'];
  lines.push(s.stopped.on ? `STOPPED since ${s.stopped.at}: ${s.stopped.reason}` : 'Running.');
  const p = s.profit;
  lines.push('', p.measured
    ? `Profit, last ${p.days} days: ${money(p.profit, p.currency)} (${money(p.in, p.currency)} in, ${money(p.out, p.currency)} out)${p.note ? `. ${p.note}` : ''}`
    : `Profit: unknown. ${p.note}`);
  lines.push(`Sources: ${s.sources.map(x => `${x.id} (${x.kind}${x.status !== 'active' ? ', off' : x.fresh ? '' : ', not up to date'})`).join(', ') || 'none yet. harness source add <id> --kind payments --provides payment,refund'}`);
  lines.push(s.growth.open.length ? 'Organic growth:' : 'Organic growth: none flagged');
  for (const g of s.growth.open) lines.push(`  ${g.id}  ${g.channel}, ${g.status}: ${g.next}`);
  if (s.growth.note) lines.push(`  ${s.growth.note}. Without a class: ${s.growth.channelsWithoutAClass.join(', ')}`);
  lines.push('', `Waiting for you (${s.approvals.length + s.toTry.length}):`);
  for (const a of s.approvals) {
    lines.push(`  ${a.id}  ${a.type.padEnd(10)} ${a.summary}  (${a.requestedBy})`);
    for (const r of a.reasons) lines.push(`      · ${r}`);
    if (a.type === 'made') lines.push(`      · ${READ(a.subject)}`);
  }
  for (const t of s.toTry) lines.push(`  ${t.made}  try once   “${t.title}”`, `      · Measure ${t.measure.what}, before and after. It has to go ${ruleText(t.measure)}.`, `      · ${READ(t.made)}. Then: harness made tried ${t.made} --before <number> --after <number>`);
  if (!s.approvals.length && !s.toTry.length) lines.push('  nothing');
  const t = s.team;
  lines.push('', `The team: level ${t.level} ${t.name}${t.cappedByOwner ? ` (capped by you; it earned ${t.earned})` : t.cap != null ? ` (cap ${t.cap})` : ''}. ${t.record.resolved} answers scored, skill ${skill(t.record.skill)}. Alone: ${t.limits.dailySpend} ${t.limits.currency} a day${t.limits.launchAlone ? ', launches' : ''}${t.limits.changePvesBelowBusinessAlone ? ', tightens PvEs below the business one' : ''}${!t.limits.dailySpend && !t.limits.launchAlone ? ': everything waits for you' : ''}.`);
  if (t.next) lines.push(`  Next level, ${t.next.name}: ${t.next.needs}.`);
  lines.push(...seatsText(s.seats));
  lines.push('Agents (their own records; the team earns the level):');
  for (const a of s.agents) {
    if (a.status !== 'active') { lines.push(`  ${a.agent}  ${a.status === 'waiting' ? 'waiting for a seat' : 'suspended'}`); continue; }
    const r = a.record;
    lines.push(`  ${a.agent.padEnd(10)} ${String(a.model).padEnd(10)} ${r.resolved} scored, sealed skill ${skill(r.skill)}`);
  }
  lines.push('', `Workflow: ${s.workflow.name}`, ...s.workflow.steps.map(x => `  ${x.name.padEnd(28)} ${STEP_STATE[x.state]}${x.made ? `, ${x.made.id}` : ''}`), `  Next: ${s.workflow.next}`);
  lines.push('', `PvEs: ${s.pves.map(p => `${p.id} v${p.version}${p.parent ? ` (below ${p.parent})` : ''}`).join(', ') || 'none yet'}`);
  if (s.pves.length) lines.push(`UI kit: ${s.ui.kits.join('; ') || 'none yet. Pages get one before anyone designs them: see harness ui'}`);
  lines.push(`Gaps: ${s.gaps.noWork} with no work, ${s.gaps.noCheck} without a check, ${s.gaps.untraced} untraced, ${s.gaps.failing} failing`);
  lines.push(`Experiments: ${s.experiments.map(e => `${e.id} ${e.status} "${e.title}"`).join('; ') || 'none open'}`);
  lines.push(`Meetings open: ${s.meetings.length ? '' : 'none'}`);
  for (const r of s.meetings) lines.push(`  ${r.id.padEnd(9)} ${r.stage.padEnd(12)} ${r.question}${r.waitingOn && r.waitingOn.length ? ` (waiting for ${and(r.waitingOn)})` : ''}`);
  if (s.toScore.length) {
    lines.push(`Forecasts only you can score (${s.toScore.length}):`);
    for (const x of s.toScore) lines.push(`  ${x.meeting.padEnd(9)} ${x.question}  harness resolve ${x.meeting} yes|no`);
  }
  lines.push(`Open findings: ${s.openFindings.length}`);
  for (const f of s.openFindings.slice(0, 5)) lines.push(`  ${f.id} ${f.kind}: ${f.summary}`);
  return lines.join('\n');
}

const READ = id => `Read it: harness made ${id}`;
const STEP_STATE = { done: 'done', now: 'now', waiting: 'waits for your yes', trying: 'you try it once', running: 'running', later: 'later', beside: 'beside the others' };
const MADE_STATE = { waiting: 'waits for your yes', trying: 'you try it once', in_use: 'in use', failed: 'tried, and dropped', sent_back: 'being made again', replaced: 'replaced', dropped: 'put aside' };

/** The steps in the owner's order, with where each is and how it is done. */
function workflowText(v) {
  let n = 0;
  const lines = [v.name];
  for (const s of v.steps) {
    lines.push(`  ${(s.state === 'beside' ? '+' : `${++n}.`).padEnd(3)} ${s.step.padEnd(11)} ${s.name}: ${STEP_STATE[s.state]}`, `      ${s.what}`);
    const how = [s.repeat, s.waitsForOwner ? 'waits for your yes' : null, s.customersReadIt ? 'customers read it' : null].filter(Boolean).join(', ');
    if (s.parts) lines.push(`      ${how[0].toUpperCase()}${how.slice(1)}. Its parts: ${s.parts.join('; ')}`);
    if (s.ownerSays) lines.push(`      You told the team: ${s.ownerSays}`);
    if (s.made) lines.push(`      ${s.made.id} “${s.made.title}”, ${MADE_STATE[s.made.status] || s.made.status}`);
  }
  lines.push('', `Next: ${v.next}`);
  return lines.join('\n');
}

/** What can be plugged in, and the workflows that are ready to use. */
function libraryText(steps, sets) {
  return ['Steps to plug in:', ...steps.map(s => `  ${s.plugged ? '✓' : ' '} ${s.id.padEnd(11)} ${s.name}: ${s.what || s.task}`),
    '', 'Ready-made workflows:', ...sets.flatMap(s => [`  ${s.current ? '✓' : ' '} ${s.id.padEnd(15)} ${s.name}: ${s.what}`, `    ${''.padEnd(15)} ${s.steps.map(x => x.name).join(' → ')}`]),
    '', 'harness workflow add <step>, or harness workflow use <workflow>'].join('\n');
}

const TRY = m => `Try it once: measure ${m.sheet.measure.what}, before and after. It has to go ${ruleText(m.sheet.measure)}. Then: harness made tried ${m.id} --before <number> --after <number>`;
const madeLine = m => `${m.id.padEnd(8)} ${m.name}: “${m.title}”  ${MADE_STATE[m.status] || m.status}${m.by === OWNER ? ', written by you' : ''}`;
/** What was made, as text the owner can change in an editor and hand back with made write. */
const madeMarkdown = m => [`# ${m.title}`, ...m.parts.map(p => `## ${p.name}\n\n${p.text}`), ...(m.sheet ? [`## ${SHEET}\n\n${sheetMarkdown(m.sheet)}`] : [])].join('\n\n') + '\n';

/* The test sheet of an idea in such a file: a line for each thing. */
const SHEET = 'Test sheet';
const sheetMarkdown = s => [
  `- way: ${s.way}`, `- runs on: ${s.uses.join(', ')}`, `- before: ${s.before}`, `- after: ${s.after}`, `- minutes: ${s.minutes}`,
  `- measure: ${s.measure.what}`, `- it holds from: ${s.measure.least}${s.measure.percent ? '%' : ''} ${s.measure.better}`,
  ...s.costs.map(c => `- later cost: ${c.what} | ${c.amount == null ? 'unknown' : c.amount} | ${EVERY[c.every]}`),
].join('\n');
function readSheet(text) {
  const lines = text.split('\n').map(l => /^\s*[-*]\s*([a-z ]+?)\s*:\s*(.*?)\s*$/i.exec(l)).filter(Boolean).map(([, k, v]) => [k.toLowerCase(), v]);
  const get = k => (lines.find(x => x[0] === k) || [])[1];
  const rule = /^([\d.]+)\s*(%)?\s*(\w+)/.exec(get('it holds from') || '') || [];
  return {
    way: get('way'), uses: (get('runs on') || '').split(',').map(x => x.trim()).filter(Boolean), before: get('before'), after: get('after'), minutes: Number(get('minutes')),
    measure: { what: get('measure'), least: Number(rule[1]), percent: !!rule[2], better: rule[3] },
    costs: lines.filter(x => x[0] === 'later cost').map(([, v]) => {
      const [what, amount = 'unknown', every = 'once'] = v.split('|').map(x => x.trim());
      return { what, amount: /^unknown$/i.test(amount) ? null : amount, every: Object.keys(EVERY).find(k => EVERY[k] === every) || every };
    }),
  };
}

/** The owner's own version, read back: a title, and a heading for each part. A heading that names no part
    is text. */
function readMade(text, step) {
  const names = [...step.parts, ...(step.sheet ? [SHEET] : [])];
  const out = { title: '', parts: [] };
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const title = /^#\s+(.+)/.exec(line), part = /^##\s+(.+?)\s*$/.exec(line);
    const name = part && names.find(x => x.toLowerCase() === part[1].toLowerCase());
    if (name) out.parts.push({ name, text: '' });
    else if (title && !out.title && !out.parts.length) out.title = title[1].trim();
    else if (out.parts.length) out.parts[out.parts.length - 1].text += `${line}\n`;
  }
  if (names.length === 1 && !out.parts.length) out.parts.push({ name: names[0], text: text.replace(/^#\s+.+/m, '').trim() });
  const at = step.sheet ? out.parts.findIndex(p => p.name === SHEET) : -1;
  if (at >= 0) out.sheet = readSheet(out.parts.splice(at, 1)[0].text);
  return out;
}

/** The leverage map, or one of its three ways. */
function leverageText(only) {
  const ways = Object.entries(WAYS).filter(([id]) => !only || id === only);
  const w = 24;
  return [
    ...(only ? [] : ['The leverage map', SEARCH, `A good first test: ${low(USEFUL_TEST)}`, '']),
    ...ways.flatMap(([id, x]) => [
      `${x.name} (${id}): ${low(x.line)}`, `  ${x.what} ${x.look}`, '', '  There already:',
      ...SOURCES.filter(s => s.way === id).map(s => `    ${s.name.padEnd(w)} ${s.gives}${s.equipment ? ' (may take equipment)' : ''}`), '', '  Changes to get good at:',
      ...CHANGES.filter(c => c.way === id).flatMap(c => [`    ${`${c.before} → ${c.after}`}, for: ${low(c.who)}`, `      First test: ${c.test}`, `      Measure: ${c.measure}`]), '', '  Where else:',
      ...PROCESSES.filter(p => p.way === id).map(p => `    ${p.name.padEnd(w)} ${p.before} → ${p.after}. ${p.ask}`), '',
    ]),
    ...(only ? [] : ['What still costs something:', ...PAID.map(p => `    ${p.what}: ${low(p.costs)}`), '', `${EXAMPLE.title}: ${EXAMPLE.text}`, '']),
    'To start from it: harness workflow use zero, or harness workflow add leverage',
  ].join('\n');
}

/** The team's seats: how many the budget pays for, who waits, and what is free. */
function seatsText(t) {
  const lines = [`Seats: ${t.seats}${t.active.length ? ` (${and(t.active)})` : ''}. ${t.why}`];
  if (t.waiting.length) lines.push(`  Waiting for a seat: ${and(t.waiting)}. ${t.waiting.length > 1 ? "They join in that order" : "It joins"} when the budget pays for more agents or a seat frees up.`);
  const free = t.seats - t.active.length;
  if (free > 0) lines.push(`  ${plural(free, 'seat')} free: harness agent add <id> --model <label>`);
  return lines;
}

/** What a change to an agent did to the seats, beyond the agent itself. */
function movedText(r, self) {
  const joined = r.joined.filter(x => x !== self), left = r.left.filter(x => x !== self);
  return [joined.length ? ` ${and(joined)} ${joined.length > 1 ? 'take seats' : 'takes the seat'}.` : '',
    left.length ? ` ${and(left)} ${left.length > 1 ? 'wait' : 'waits'} for a seat now.` : ''].join('');
}

const skill = x => (x == null ? '–' : x.toFixed(2));
const by = x => (x === TEAM ? 'the team' : x === OWNER ? 'you' : x);
const ev = e => (e ? ` [${EVIDENCE_KINDS[e.kind] || e.kind}${e.source ? `: ${e.source}` : ''}${e.quote ? `, "${e.quote}"` : ''}]` : '');
const HOW = { votes: 'most votes', draw: 'drawn at random', only: 'the only draft' };

function meetingText(v) {
  const lines = [`${v.id}  ${v.stage}  ${v.work ? v.work.what : 'a forecast question'}${v.legacy ? ' (an earlier kind of meeting)' : ''}`, v.question];
  if (v.context) lines.push(v.context);
  const p = v.progress;
  if (v.waitingOn) {
    lines.push(`${v.waitingOn.length ? `Waiting for ${and(v.waitingOn)}` : 'Waiting for nobody'} at ${v.stage}. Of ${v.invited}: ${v.work ? `${p.drafted} drafted, ${p.passed} passed, ${p.voted} voted, ` : ''}${p.round1} estimated, ${p.talked} talked, ${p.round2} re-estimated.`);
  }
  if (v.drafts) {
    lines.push('', `Drafts (${v.drafts.length}, opened without names):`);
    for (const d of v.drafts) lines.push(`  ${d.id}${d.votes != null ? `  ${plural(d.votes, 'vote')}` : ''}${d.draftedBy ? `  (${d.draftedBy} drafted the same)` : ''}  ${d.text}`);
  }
  if (v.agenda && v.work) {
    lines.push('', 'Agenda:');
    for (const i of v.agenda) lines.push(`  ${i.id}  ${HOW[i.how] || i.how}${i.how === 'votes' ? ` (${i.votes}${i.tie ? `, a tie of ${i.tie} drawn` : ''})` : i.how === 'draw' ? ` from ${i.drawnFrom}` : ''}. Forecast: ${i.forecast}`);
  }
  for (const r of v.round1 || []) {
    lines.push('', `Round 1${v.work ? ` on ${r.item}` : ''}: ${r.spread.low}% to ${r.spread.high}%, median ${r.spread.median}%`);
    for (const e of r.estimates) lines.push(`  ${e.id}${e.agent ? ` (${e.agent})` : ''}  ${e.probability}%: ${e.reason}${ev(e.evidence)}`);
    if (r.minority) lines.push(`  Strongest minority: ${r.minority.id}, ${r.minority.probability}%: ${r.minority.reason}`);
  }
  if (v.baseRate) {
    const b = v.baseRate;
    lines.push('', b.resolved ? `The team on questions like this: ${b.resolved} scored, ${b.cameTrue} came true; Brier ${b.teamBrierRound1.toFixed(3)} after round 1, ${b.teamBrierRound2.toFixed(3)} after round 2.` : b.note);
  }
  if (v.remarks && v.remarks.length) {
    lines.push('', 'Talk:');
    for (const r of v.remarks) lines.push(`  ${r.id}${[r.about, r.ref].filter(Boolean).length ? ` (${[r.about, r.ref].filter(Boolean).join(', ')})` : ''}  ${r.text}${ev(r.evidence)}`);
  }
  for (const r of v.round2 || []) lines.push('', `Round 2${v.work ? ` on ${r.item}` : ''}: ${r.probabilities.map(x => `${x}%`).join(', ') || 'nobody sealed it again'}`);
  if (v.movedMost && v.movedMost.length) lines.push(`Moved most: ${v.movedMost.map(m => `${m.id} (${m.n})`).join(', ')}`);
  if (v.answer) lines.push('', `The team's answer: ${Object.entries(v.answer).map(([k, x]) => `${v.work ? `${k} ` : ''}${x.round2}% (${x.round1}% after round 1)`).join('; ')}.`);
  if (v.decision) {
    const d = v.decision;
    lines.push(d.goes ? `Decision: the team goes ahead with ${d.item}, at ${d.chance}%. ${d.why}${d.work ? ` ${d.work.note || `Made ${d.work.kind} ${d.work.id}.`}` : ''}${d.unscored ? ` ${d.unscored}` : ''}` : `Decision: not going ahead. ${d.why}`);
  }
  if (v.outcome) lines.push(`Outcome: ${v.outcome}. The team's Brier: ${v.groupScore.round1.toFixed(3)} after round 1, ${v.groupScore.round2.toFixed(3)} after round 2.`);
  if (v.note) lines.push(`Note: ${v.note}`);
  if (v.next) lines.push('', `Next: ${v.next}`);
  return lines.join('\n');
}

function meetingsText(list) {
  return list.slice().reverse().map(r => {
    const d = r.decision;
    const outcome = d ? (d.goes ? `  → goes ahead at ${d.chance}%${d.work ? `: ${d.work.kind} ${d.work.id}` : ''}` : `  → not going ahead (${d.chance}%)`) : '';
    return `${r.id.padEnd(9)} ${r.stage.padEnd(22)} ${r.work ? `${WORK[r.work.kind]}: ` : ''}${r.question}${outcome}`;
  }).join('\n') || 'No meetings yet.';
}

function moneyText(m) {
  const lines = [`Money from ${m.from} to ${m.to}, from the owner's sources only (${m.currency})`];
  if (!m.measured) lines.push(m.note);
  const w = [12, 12, 12];
  lines.push(`  ${'Week'.padEnd(24)} ${'In'.padStart(w[0])} ${'Out'.padStart(w[1])} ${'Profit'.padStart(w[2])}`);
  for (const x of m.weeks) lines.push(`  ${`${x.from} to ${x.to}`.padEnd(24)} ${money(x.in, m.currency).padStart(w[0])} ${money(x.out, m.currency).padStart(w[1])} ${money(x.profit, m.currency).padStart(w[2])}`);
  lines.push(`  ${'Total'.padEnd(24)} ${money(m.in, m.currency).padStart(w[0])} ${money(m.out, m.currency).padStart(w[1])} ${money(m.profit, m.currency).padStart(w[2])}`);
  if (m.byMetric.length) lines.push('', `By kind: ${m.byMetric.map(x => `${x.metric} ${money(x.total, m.currency)}`).join(', ')}`);
  if (m.measured && m.note) lines.push(m.note);
  return lines.join('\n');
}

function importText(r) {
  const lines = [`Imported ${r.added} rows from ${r.source} (${r.batch})${r.duplicates ? `; ${r.duplicates} were already there` : ''}.`];
  for (const e of r.experiments) {
    if (e.result) lines.push(`  ${e.experiment} ${e.status}: ${e.result.summary}`);
    else if (e.reason) lines.push(`  ${e.experiment} stopped: ${e.reason}`);
    else if (e.waitingFor) lines.push(`  ${e.experiment}: ${e.note}`);
    else if (e.progress) lines.push(`  ${e.experiment} running: ${e.progress.map(x => `${x.version} ${x.done}%`).join(', ')} of the planned sample`);
  }
  if (r.expired) lines.push(`  Ended undecided, out of time: ${r.expired.join(', ')}`);
  for (const g of r.growth || []) lines.push(`  ${g.growth} ${g.channel}: ${g.summary || GROWTH_EVENT[g.event](g)}`);
  return lines.join('\n');
}

const GROWTH_EVENT = {
  widened: g => `${g.metric} is rising too.`,
  funded: g => `funded with ${g.perDay} a day from its extra profit.`,
  fund_changed: g => `its fund is now ${g.perDay} a day.`,
  fund_closed: () => 'its fund closed: the last two weeks didn’t both bring in clear extra profit.',
  faded: () => 'faded: back at its old level.',
};

function growthText(list, cur) {
  if (!list.length) return 'No organic growth flagged yet. Rows need a channel, like organic_search or referral, and a few weeks of history.';
  return list.slice().reverse().map(g => {
    const lines = [`${g.id}  ${g.channel}  ${g.status} (flagged ${g.flaggedAt.slice(0, 10)})`];
    for (const m of Object.values(g.metrics)) lines.push(`  ${m.counts}: ${Math.round(m.recent)} a week, usual ${Math.round(m.usual)}${m.growth == null ? '' : ` (+${Math.round(m.growth * 100)}%)`}, z ${m.z}${m.latest != null ? `; latest ${Math.round(m.latest)}` : ''}`);
    if (g.vias.length) lines.push(`  via ${g.vias.map(v => `${v.via} +${Math.round(v.rise)} a week`).join(', ')}`);
    lines.push(`  research: ${g.research ? `${g.research} by ${by(g.researchedBy)}` : `waiting, ${g.finding}`}`);
    if (g.fund) lines.push(`  fund: ${money(g.fund.perDay, cur)} a day${g.status === 'funded' ? `, ${money(g.leftToday, cur)} left today` : ''}${g.fund.extra ? `; extra profit ${g.fund.extra.map(x => money(x, cur, 0)).join(', ')} in the last weeks` : ''}`);
    lines.push(`  next: ${g.next}`);
    return lines.join('\n');
  }).join('\n\n');
}

function sourcesText(list) {
  return list.map(s => `${s.id.padEnd(14)} ${s.kind.padEnd(10)} ${s.status.padEnd(7)} ${String(s.rows).padStart(7)} rows  last import ${s.lastImport ? s.lastImport.slice(0, 16) : 'never'}${s.status === 'active' && !s.fresh ? ' (not up to date)' : ''}\n${''.padEnd(15)}provides ${s.provides.join(', ')}`).join('\n')
    || 'No sources yet. The first: harness source add <id> --kind payments --provides payment,refund';
}

function pveText(doc) {
  const lines = [`${doc.title}  (${doc.id}, ${doc.kind}, version ${doc.version}${doc.parent ? `, below ${doc.parent}` : ''})`];
  for (const [section, label] of [['requirements', 'Requirements'], ['constraints', 'Constraints'], ['preferences', 'Preferences']]) {
    if (!doc[section].length) continue;
    lines.push('', label + ':');
    for (const it of doc[section]) {
      lines.push(`  ${it.id}  ${it.text}`);
      if (it.check) lines.push(`      check: ${it.check}`);
      if (it.metric) lines.push(`      metric: ${formatMetric(it.metric)}`);
      if (it.ui) lines.push(`      UI kit: ${formatKit(it.ui)}`);
      if (it.serves) lines.push(`      serves: ${it.serves.join(', ')}`);
    }
  }
  return lines.join('\n');
}

function uiText(r) {
  const lines = [];
  if (r.kits.length) for (const k of r.kits) lines.push(`${k.ref}  ${k.text}`, `      UI kit: ${k.kit}`);
  else lines.push(r.none, 'In the PvE, it is a constraint with a line like:', '  UI kit — shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page');
  lines.push('', 'What the agents are told before they design anything:', ...r.advice.map(x => `  - ${x}`));
  if (r.catalog) {
    lines.push('', 'Libraries by role: a starting list, not binding. Check licence, upkeep and fit before choosing.');
    for (const g of r.catalog) {
      lines.push(`  ${g.role}: ${g.about}`);
      for (const l of g.libraries) lines.push(`    ${l.name.padEnd(16)} ${l.for} ${l.url}`);
    }
  }
  return lines.join('\n');
}

export async function run(argv) {
  const { values: o, positionals: p } = parseArgs({
    args: argv, allowPositionals: true, strict: false,
    options: {
      db: { type: 'string' }, json: { type: 'boolean' }, name: { type: 'string' }, model: { type: 'string' },
      id: { type: 'string' }, kind: { type: 'string' }, parent: { type: 'string' }, note: { type: 'string' },
      source: { type: 'string' }, provides: { type: 'string' }, days: { type: 'string' },
      out: { type: 'string' }, agent: { type: 'string' }, force: { type: 'boolean' }, limit: { type: 'string' },
      catalog: { type: 'boolean' },
      before: { type: 'string' }, after: { type: 'string' }, minutes: { type: 'string' },
      at: { type: 'string' }, task: { type: 'string' }, parts: { type: 'string' }, repeat: { type: 'string' }, ask: { type: 'string' }, seen: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const [cmd, ...rest] = p;
  if (!cmd || o.help || cmd === 'help') { say(HELP); return 0; }
  const file = o.db || process.env.HARNESS_DB || 'harness.db';

  if (cmd === 'demo') {
    const { runDemo } = await import('../examples/demo.js');
    await runDemo({ out: o.out || 'harness-demo' });
    return 0;
  }
  if (cmd === 'init') {
    if (fs.existsSync(file)) throw new HarnessError('conflict', `${file} already exists.`);
    const h = new Harness({ path: file });
    try {
      const ws = h.init(OWNER, { name: o.name });
      say(`Created ${file} for "${ws.name}".\nNext: harness agent add <id> --model <label>, then harness pve import <file.md> --id business`);
    } finally { h.close(); }
    return 0;
  }
  /* The map is for whoever has no idea yet, so it needs no workspace. */
  if (cmd === 'leverage') {
    if (rest[0] && !(rest[0] in WAYS)) throw new HarnessError('invalid', `harness leverage [${Object.keys(WAYS).join('|')}]`);
    show(o.json ? { question: SEARCH, ways: WAYS, sources: SOURCES, changes: CHANGES, processes: PROCESSES, paid: PAID, example: EXAMPLE } : leverageText(rest[0]), o.json);
    return 0;
  }
  if (!fs.existsSync(file)) throw new HarnessError('not_found', `No workspace at ${file}. Run "harness init" first, or pass --db.`);
  if (cmd === 'mcp') {
    if (!o.agent) throw new HarnessError('invalid', 'Say which agent this server is for: harness mcp --agent <id>');
    const { runStdio } = await import('./mcp.js');
    await runStdio({ path: file, agent: o.agent });
    return null;
  }

  const h = new Harness({ path: file });
  try {
    const [a, b, c] = rest;
    switch (cmd) {
      case 'status': {
        const s = h.status(OWNER);
        show(o.json ? s : statusText(s), o.json);
        break;
      }
      case 'agent': {
        if (a === 'add') {
          const ag = h.addAgent(OWNER, b, { model: o.model });
          say(`Added ${ag.id} (${ag.model}).${ag.status === 'waiting' ? ` It waits for a seat: the team is full. ${h.seats().why} It joins when the budget pays for another agent or a seat frees up.` : ''} Its MCP command: harness mcp --agent ${ag.id} --db ${path.resolve(file)}`);
        } else if (a === 'list' || !a) {
          const word = x => (x.status === 'waiting' ? 'waiting for a seat' : x.status);
          show(o.json ? { agents: h.agents(), seats: h.teamSeats() } : h.agents().length ? [...h.agents().map(x => `${x.id.padEnd(12)} ${String(x.model).padEnd(12)} ${word(x)}`), '', ...seatsText(h.teamSeats())].join('\n') : 'No agents yet.', o.json);
        } else if (a === 'suspend' || a === 'activate') {
          const r = h.setAgent(OWNER, b, { status: a === 'suspend' ? 'suspended' : 'active' });
          say(`${b} ${r.status === 'active' ? 'is on the team' : r.status === 'waiting' ? 'waits for a seat' : 'is suspended'}.${movedText(r, b)}${r.status === 'waiting' ? ` ${h.seats().why}` : ''}`);
        }
        else if (a === 'cap') throw new HarnessError('invalid', 'Agents have no level of their own: the team earns one. Cap the team with: harness cap <level|none>');
        else throw new HarnessError('invalid', 'harness agent add | list | suspend | activate');
        break;
      }
      case 'pve': {
        if (a === 'import') {
          if (!b) throw new HarnessError('invalid', 'harness pve import <file.md> --id <id>');
          const doc = h.pve.importMarkdown(OWNER, fs.readFileSync(b, 'utf8'), { id: o.id, kind: o.kind, parent: o.parent });
          say(`Imported ${doc.id}, version ${doc.version}: ${doc.requirements.length} requirements, ${doc.constraints.length} constraints, ${doc.preferences.length} preferences.`);
          const gaps = h.pve.trace().items.filter(i => i.ref.startsWith(doc.id + ':') && i.gaps.includes('no_check'));
          if (gaps.length) say(`Without a check: ${gaps.map(g => g.ref).join(', ')}. Add one, or nobody can tell whether it's met.`);
        } else if (a === 'list' || !a) {
          show(o.json ? h.pve.list() : h.pve.list().map(d => `${d.id.padEnd(16)} v${d.version}  ${d.title}${d.parent ? `  (below ${d.parent})` : ''}`).join('\n') || 'No PvE yet.', o.json);
        } else if (a === 'show') {
          const doc = h.pve.get(b);
          show(o.json ? doc : pveText(doc), o.json);
        } else if (a === 'export') {
          const md = h.pve.markdown(b);
          if (o.out) { fs.writeFileSync(o.out, md); say(`Wrote ${o.out}.`); } else process.stdout.write(md);
        } else if (a === 'history') {
          show(o.json ? h.pve.history(b) : h.pve.history(b).map(v => `v${v.version}  ${v.at}  ${v.by.padEnd(8)} ${v.note}`).join('\n'), o.json);
        } else if (a === 'trace') {
          const t = h.pve.trace();
          show(o.json ? t : [`${t.summary.items} items. Gaps: ${t.summary.noWork} no work, ${t.summary.noCheck} no check, ${t.summary.untraced} untraced, ${t.summary.failing} failing.`,
            ...t.gaps.map(g => `  ${g.ref.padEnd(16)} ${g.gaps.join(', ').padEnd(20)} ${g.text}`)].join('\n'), o.json);
        } else throw new HarnessError('invalid', 'harness pve import | list | show | export | history | trace');
        break;
      }
      case 'ui': {
        const r = h.ui(a, { withCatalog: !!o.catalog });
        show(o.json ? r : uiText(r), o.json);
        break;
      }
      case 'workflow': {
        const w = h.workflow, usage = 'harness workflow list | use | add | set | move | remove | forget | undo | export';
        /* A ready-made one by its id, or what someone shared, from its file. */
        const what = x => (x && /\.json$/i.test(x) ? fs.readFileSync(x, 'utf8') : x);
        const yes = x => { const k = String(o[x]); if (!['yes', 'no'].includes(k)) throw new HarnessError('invalid', `--${x} is yes or no.`); return k === 'yes'; };
        const settings = () => ({
          ...(o.note != null ? { note: o.note } : {}), ...(o.repeat != null ? { repeat: o.repeat } : {}), ...(o.ask != null ? { ask: yes('ask') } : {}),
          ...(o.name != null ? { name: o.name } : {}), ...(o.task != null ? { task: o.task } : {}), ...(o.seen != null ? { seen: yes('seen') } : {}),
          ...(o.parts != null ? { parts: String(o.parts).split(';').map(x => x.trim()).filter(Boolean) } : {}),
        });
        const missing = x => { if (!x) throw new HarnessError('invalid', usage); return x; };
        if (a === 'list') {
          const [steps, sets] = [w.library(), w.sets()];
          show(o.json ? { steps, sets } : libraryText(steps, sets), o.json);
          break;
        }
        if (a === 'export') {
          const text = JSON.stringify(w.share(b), null, 2) + '\n';
          if (o.out) { fs.writeFileSync(o.out, text); say(`Wrote ${o.out}.`); } else process.stdout.write(text);
          break;
        }
        if (a === 'forget') { w.forget(OWNER, missing(b)); say(`${b} is gone. What it made stays.`); break; }
        if (a === 'use') w.use(OWNER, what(missing(b)));
        else if (a === 'add') {
          const { note, ...own } = settings();
          w.plug(OWNER, b ? what(b) : own, { ...(o.at != null ? { at: Number(o.at) } : {}), ...(b ? own : {}), ...(note != null ? { note } : {}) });
        } else if (a === 'set') w.set(OWNER, missing(b), settings());
        else if (a === 'move') w.move(OWNER, missing(b), Number(c));
        else if (a === 'remove') w.unplug(OWNER, missing(b));
        else if (a === 'undo') w.undo(OWNER);
        else if (a) throw new HarnessError('invalid', usage);
        show(o.json ? w.view(OWNER) : workflowText(w.view(OWNER)), o.json);
        break;
      }
      case 'made': {
        const one = id => { if (!id) throw new HarnessError('invalid', 'harness made <id> | use <id> | tried <id> --before 40 --after 31 | skip <id> | back <id> --note "…" | drop <id> | export <id> --out file.md | write <step> <file.md>'); return id; };
        if (a === 'list' || !a) {
          const list = a ? h.made.list() : [...h.made.list({ status: 'waiting' }), ...h.made.list({ status: 'trying' }), ...h.made.inUse()];
          show(o.json ? list : list.map(madeLine).join('\n') || 'Nothing yet. The steps of the workflow that make something: harness workflow', o.json);
        } else if (a === 'export') {
          const md = madeMarkdown(h.made.get(one(b)));
          if (o.out) { fs.writeFileSync(o.out, md); say(`Wrote ${o.out}. Change it, and then: harness made write ${h.made.get(b).step} ${o.out}`); } else process.stdout.write(md);
        } else if (['use', 'tried', 'skip', 'back', 'drop', 'write'].includes(a)) {
          /* What was measured, as numbers: anything else is refused, and so is a missing one. */
          const n = x => { if (o[x] == null) return undefined; if (!String(o[x]).trim() || !Number.isFinite(Number(o[x]))) throw new HarnessError('invalid', `--${x} is a number.`); return Number(o[x]); };
          const m = a === 'use' ? h.made.use(OWNER, one(b)) : a === 'back' ? h.made.back(OWNER, one(b), o.note) : a === 'drop' ? h.made.drop(OWNER, one(b))
            : a === 'tried' ? h.made.tried(OWNER, one(b), { before: n('before'), after: n('after'), minutes: n('minutes'), note: o.note }) : a === 'skip' ? h.made.skip(OWNER, one(b))
              : h.made.save(OWNER, one(b), readMade(fs.readFileSync(one(c), 'utf8'), h.made.stepOf(b)));
          show(o.json ? m : `${madeLine(m)}${a === 'tried' ? `\n${trialText(m, { you: true })}` : m.status === 'trying' ? `\n${TRY(m)}` : ''}`, o.json);
        } else {
          const m = h.made.get(a === 'show' ? one(b) : a);
          show(o.json ? m : `${madeLine(m)}${m.serves.length ? `\nServes ${m.serves.join(', ')}` : ''}${m.note ? `\nYou asked: ${m.note}` : ''}${m.status === 'trying' ? `\n${TRY(m)}` : ''}\n\n${h.made.text(m.id, { you: true })}`, o.json);
        }
        break;
      }
      case 'source': {
        if (a === 'add') {
          const s = h.data.addSource(OWNER, { id: b, kind: o.kind, provides: o.provides, note: o.note });
          say(`Added ${s.id} (${s.kind}), providing ${s.provides.join(', ')}. Add its rows with: harness import <file> --source ${s.id}`);
        } else if (a === 'list' || !a) show(o.json ? h.data.sources() : sourcesText(h.data.sources()), o.json);
        else if (a === 'on' || a === 'off') { h.data.setSource(OWNER, b, { status: a === 'on' ? 'active' : 'off' }); say(`${b} is ${a}.`); }
        else if (a === 'provides') { const s = h.data.setSource(OWNER, b, { provides: c }); say(`${b} provides ${s.provides.join(', ')}.`); }
        else throw new HarnessError('invalid', 'harness source add | list | on | off | provides');
        break;
      }
      case 'import': {
        if (!a || !o.source) throw new HarnessError('invalid', 'harness import <file> --source <id>');
        const r = h.data.ingest(OWNER, o.source, h.data.parse(fs.readFileSync(a, 'utf8'), a), { note: o.note });
        show(o.json ? r : importText(r), o.json);
        break;
      }
      case 'money': {
        const m = h.data.money({ days: Number(o.days) || 28 });
        show(o.json ? m : moneyText(m), o.json);
        break;
      }
      case 'growth': {
        h.tick();
        if (a) show(h.growth.view(h.growth.get(a)), true);
        else { const list = h.growth.list().map(g => h.growth.view(g)); show(o.json ? list : growthText(list, h.policy().currency), o.json); }
        break;
      }
      case 'channel': {
        if (a === 'list' || !a) {
          const list = h.growth.channels();
          show(o.json ? list : list.map(c => `${c.channel.padEnd(18)} ${c.kind.padEnd(8)} ${c.setBy === OWNER ? 'set by you' : 'default'.padEnd(10)}  ${String(c.rows).padStart(7)} rows`).join('\n') || 'No rows with a channel yet.', o.json);
        } else {
          const r = h.growth.setChannel(OWNER, a, b);
          say(`${r.channel} is ${r.kind}.${r.closed ? ` Closed: ${r.closed.join(', ')}.` : ''}`);
        }
        break;
      }
      case 'approvals': {
        const list = h.approvals.list({ status: 'pending' });
        show(o.json ? list : list.map(x => [`${x.id}  ${x.type}  ${x.summary}  (${x.requestedBy})`, ...x.reasons.map(r => `    · ${r}`), ...(x.type === 'made' ? [`    · ${READ(x.subject)}`] : [])].join('\n')).join('\n') || 'Nothing waits for you.', o.json);
        break;
      }
      case 'approve':
      case 'reject': {
        const r = h.approvals.decide(OWNER, a, cmd, o.note);
        show(o.json ? r : `${a} ${r.approval.status}.`, o.json);
        break;
      }
      case 'cap': {
        if (a == null || (a !== 'none' && !/^\d+$/.test(a))) throw new HarnessError('invalid', 'harness cap <level|none>');
        const t = h.autonomy.capTeam(OWNER, a === 'none' ? null : Number(a));
        show(o.json ? t : `${t.cap == null ? 'The team has no cap' : `The team is capped at level ${t.cap}`}: it acts at level ${t.level}, ${t.name}.`, o.json);
        break;
      }
      case 'close': {
        if (!a) throw new HarnessError('invalid', 'harness close <meeting-id>');
        const v = h.meeting.close(OWNER, a);
        show(o.json ? v : `${a} is at ${v.stage}.${v.decision ? ` ${v.decision.goes ? `The team goes ahead with ${v.decision.item}.` : 'The team doesn’t go ahead.'} ${v.decision.why}` : ''}${v.next ? ` ${v.next}` : ''}`, o.json);
        break;
      }
      case 'cancel': {
        if (!a) throw new HarnessError('invalid', 'harness cancel <meeting-id> --note "why"');
        const r = h.meeting.void(OWNER, a, o.note || [b, c].filter(Boolean).join(' ') || 'The owner cancelled it.');
        const made = r.decision && r.decision.work;
        show(o.json ? r : `${a} is cancelled.${made ? ` ${made.kind} ${made.id}, which it made, stays; its forecast won’t be scored.` : ''}`, o.json);
        break;
      }
      case 'resolve': {
        if (!a || !['yes', 'no'].includes(b)) throw new HarnessError('invalid', 'harness resolve <meeting-id> yes|no');
        const r = h.meeting.resolve(OWNER, a, b, { note: o.note });
        show(o.json ? r : `${a} scored: ${r.outcome ? 'yes' : 'no'}.`, o.json);
        break;
      }
      case 'abort': { h.experiments.abort(OWNER, a, o.note); say(`${a} stopped.`); break; }
      case 'stop': {
        const r = h.stop(OWNER, [a, b, c].filter(Boolean).join(' ') || o.note);
        say(`Stopped: ${r.reason}${r.paused.length ? `. Paused ${r.paused.join(', ')}` : ''}.`);
        break;
      }
      case 'resume': { const r = h.resume(OWNER); say(`Resumed. ${r.note}`); break; }
      case 'policy': {
        if (a === 'set') { const value = JSON.parse(c); show(h.setPolicy(OWNER, { [b]: value }), true); }
        else show(h.policy(), true);
        break;
      }
      case 'meetings':
      case 'rounds': show(o.json ? h.meeting.list(OWNER) : meetingsText(h.meeting.list(OWNER)), o.json); break;
      case 'meeting':
      case 'round': show(o.json ? h.meeting.view(OWNER, a) : meetingText(h.meeting.view(OWNER, a)), o.json); break;
      case 'experiments': show(h.experiments.list(OWNER), true); break;
      case 'experiment': show(h.experiments.view(OWNER, a), true); break;
      case 'findings': show(h.understand.findings(), true); break;
      case 'log': {
        const events = h.store.events({ limit: Number(o.limit) || 30 });
        show(o.json ? events : events.reverse().map(e => `${e.seq.toString().padStart(5)}  ${e.at.slice(0, 16)}  ${e.actor.padEnd(8)} ${e.type.padEnd(22)} ${e.subject}`).join('\n'), o.json);
        break;
      }
      case 'report': {
        h.tick();
        const out = o.out || 'report.html';
        fs.writeFileSync(out, renderReport(h));
        say(`Wrote ${out}.`);
        break;
      }
      default:
        throw new HarnessError('invalid', `Unknown command "${cmd}". Run "harness help".`);
    }
  } finally {
    h.close();
  }
  return 0;
}
