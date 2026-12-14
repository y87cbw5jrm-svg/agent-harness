/* The owner's command line. Agents never use it: they connect over MCP (`harness mcp --agent <id>`). */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { Harness, HarnessError, OWNER } from './harness.js';
import { renderReport } from './report.js';
import { formatMetric } from './pve.js';

const HELP = `harness: agents run the business, the owner's programme of requirements (PvE) decides what counts.

Set up
  harness init --name "My business"            create a workspace (harness.db) in this folder
  harness agent add <id> --model <label>       register an agent
  harness agent list | suspend <id> | activate <id> | cap <id> <level|none>
  harness mcp --agent <id>                     run the MCP server for one agent (put this in the agent's MCP config)

The PvE
  harness pve import <file.md> --id business   import a PvE (the …-pve.md that Systems Engineering downloads works)
  harness pve import <file.md> --id <id> --parent <id> --kind funnel
  harness pve list | show <id> | export <id> [--out file.md] | history <id> | trace

Your decisions
  harness status                               what waits for you, agents, experiments, gaps
  harness approvals                            the queue
  harness approve <approval-id> [--note "…"]
  harness reject <approval-id> --note "…"
  harness resolve <round-id> yes|no            score a forecast round that isn't linked to an experiment
  harness abort <experiment-id> --note "…"     end an experiment without a decision
  harness stop "reason"                        pause every experiment and all launches and spending
  harness resume
  harness policy [set <key> <json>]            levels, confidence, daily limits per level, launchLevel, pveLevel, allowPriceTests, currency

Looking
  harness rounds | round <id> | experiments | experiment <id> | findings | log [--limit 30]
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
  lines.push('', `Waiting for you (${s.approvals.length}):`);
  for (const a of s.approvals) {
    lines.push(`  ${a.id}  ${a.type.padEnd(10)} ${a.summary}  (${a.requestedBy})`);
    for (const r of a.reasons) lines.push(`      · ${r}`);
  }
  if (!s.approvals.length) lines.push('  nothing');
  lines.push('', 'Agents:');
  for (const a of s.agents) {
    if (a.status !== 'active') { lines.push(`  ${a.agent}  suspended`); continue; }
    const r = a.record;
    lines.push(`  ${a.agent.padEnd(10)} ${String(a.model).padEnd(10)} level ${a.level} ${a.name.padEnd(10)} ${r.resolved} scored, sealed skill ${r.skill == null ? '–' : r.skill.toFixed(2)}, ${a.limits.dailySpend} ${a.limits.currency}/day alone${a.limits.launchAlone ? ', launches alone' : ''}`);
  }
  lines.push('', `PvEs: ${s.pves.map(p => `${p.id} v${p.version}${p.parent ? ` (below ${p.parent})` : ''}`).join(', ') || 'none yet'}`);
  lines.push(`Gaps: ${s.gaps.noWork} with no work, ${s.gaps.noCheck} without a check, ${s.gaps.untraced} untraced, ${s.gaps.failing} failing`);
  lines.push(`Experiments: ${s.experiments.map(e => `${e.id} ${e.status} "${e.title}"`).join('; ') || 'none open'}`);
  lines.push(`Rounds open: ${s.rounds.map(r => `${r.id} ${r.state}`).join(', ') || 'none'}`);
  lines.push(`Open findings: ${s.openFindings.length}`);
  for (const f of s.openFindings.slice(0, 5)) lines.push(`  ${f.id} ${f.kind}: ${f.summary}`);
  return lines.join('\n');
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
      if (it.serves) lines.push(`      serves: ${it.serves.join(', ')}`);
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
      out: { type: 'string' }, agent: { type: 'string' }, force: { type: 'boolean' }, limit: { type: 'string' },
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
        if (a === 'add') { const ag = h.addAgent(OWNER, b, { model: o.model }); say(`Added ${ag.id} (${ag.model}). Its MCP command: harness mcp --agent ${ag.id} --db ${path.resolve(file)}`); }
        else if (a === 'list' || !a) show(o.json ? h.agents() : h.agents().map(x => `${x.id.padEnd(12)} ${String(x.model).padEnd(12)} ${x.status}${x.maxLevel != null ? `, capped at level ${x.maxLevel}` : ''}`).join('\n') || 'No agents yet.', o.json);
        else if (a === 'suspend' || a === 'activate') { h.setAgent(OWNER, b, { status: a === 'suspend' ? 'suspended' : 'active' }); say(`${b} is ${a === 'suspend' ? 'suspended' : 'active'}.`); }
        else if (a === 'cap') { const lvl = c === 'none' ? null : Number(c); h.setAgent(OWNER, b, { maxLevel: lvl }); say(lvl == null ? `${b} has no cap.` : `${b} is capped at level ${lvl}.`); }
        else throw new HarnessError('invalid', 'harness agent add | list | suspend | activate | cap');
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
      case 'approvals': {
        const list = h.approvals.list({ status: 'pending' });
        show(o.json ? list : list.map(x => [`${x.id}  ${x.type}  ${x.summary}  (${x.requestedBy})`, ...x.reasons.map(r => `    · ${r}`)].join('\n')).join('\n') || 'Nothing waits for you.', o.json);
        break;
      }
      case 'approve':
      case 'reject': {
        const r = h.approvals.decide(OWNER, a, cmd, o.note);
        show(o.json ? r : `${a} ${r.approval.status}.`, o.json);
        break;
      }
      case 'resolve': {
        const r = h.meeting.resolve(OWNER, a, b, { note: o.note });
        show(o.json ? r : `${a} resolved: ${r.outcome ? 'yes' : 'no'}.`, o.json);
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
      case 'rounds': show(h.meeting.list(OWNER), true); break;
      case 'round': show(h.meeting.view(OWNER, a), true); break;
      case 'experiments': show(h.experiments.list(OWNER), true); break;
      case 'experiment': show(h.experiments.view(OWNER, a), true); break;
      case 'findings': show(h.understand.findings(), true); break;
      case 'log': {
        const events = h.store.events({ limit: Number(o.limit) || 30 });
        show(o.json ? events : events.reverse().map(e => `${e.seq.toString().padStart(5)}  ${e.at.slice(0, 16)}  ${e.actor.padEnd(8)} ${e.type.padEnd(22)} ${e.subject}`).join('\n'), o.json);
        break;
      }
      case 'report': {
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
