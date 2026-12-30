/* The owner's command line. Agents never use it: they connect over MCP, on this computer (`harness mcp --agent
   <id>`) or from outside with a key of their own (`harness serve`). */
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { Harness, HarnessError, OWNER, SOURCE_KINDS } from './harness.js';
import { renderReport } from './report.js';
import { formatMetric, wishesOf } from './pve.js';
import { ADVICE_ON } from './pitstop.js';
import { formatKit } from './ui.js';
import { STAGES, WORK, EVIDENCE_KINDS } from './meeting.js';
import { WAYS, SOURCES, CHANGES, PROCESSES, PAID, SEARCH, USEFUL_TEST, EXAMPLE, VALUE, EVERY, low, ruleText, savesOf, savesTitle, sheetLines, trialText } from './leverage.js';
import { AIM, BLOCKS, EACH_EVERY, FOUND, QUESTIONS, SHAPES, SHARE, STARTS, WHAT_IFS, firstGuess, knownText, methodText, modelText, standing } from './model.js';
import { AIM as TAKING, ANY, APART, HOLDS, KINDS as TAKES, LOOK, REBUILD, USE, apartText, methodText as apartMethod, sameSubject, subjectName } from './apart.js';
import { GIVES, NEED, NEED_KNOWN, TALK, answerText, askFirst, hasNeed, needKnown, needRows, sideName } from './needs.js';
import { AIM as WINNING, ASK, BEACH, BEACH_QUESTIONS, BEACH_SIDES, COURSE, GROUPS, LEAST, PART_WAS, SIGNS, STRETCHES, beachMethod, beachText, countsText, courseText, farText, fillIn, groupText, isWon, progressOf, roadText, saysOf, sizeText, standingOf, triedText, verdictOf, verdictText, yardText } from './beachhead.js';
import { ASK as BLIND_SPOT, CHECKS, CORNERS, METHOD, WAYS_IN, beliefLines, edgeText, knownText as farKnown, sameBelief } from './edge.js';
import { STAKES_SHAPE, SOON, WHOSE, cash, hoursText, reasonsOf, stakesMethod, stakesRows, whyText } from './stakes.js';
import { FILL, howTo, measures, roomText } from './tries.js';
import { HOW as OUTSIDE, PORT, HOST, PATH, LOCAL } from './outside.js';
import { KINDS } from './documents.js';
import { DocumentFolder, asFile, write } from './document-folder.js';
import { FORMATS, toMarkdown } from './document-files.js';
import { need, money, plural, and, sentence, TEAM } from './util.js';

const HELP = `harness: agents run the business, the owner's programme of requirements (PvE) decides what counts.

Set up
  harness init --name "My business"            create a workspace (harness.db) in this folder
  harness agent add <id> --model <label>       register an agent that runs on this computer
  harness agent invite <id> --model <label>    bring along an agent from outside: it connects by itself, with a key of
                                               its own that is shown once. Again: a new key, and the old one stops.
                                               --address https://…: where your server is, if that isn't this computer
  harness agent list | suspend <id> | activate <id>
  harness cap <level|none>                     cap the level the team may act at without you (none lifts the cap)
  harness mcp --agent <id>                     run the MCP server for one agent (put this in the agent's MCP config)
  harness serve [--port 8787] [--host 127.0.0.1] [--origin <address>]
                                               let the invited agents in, each with its own key, while this runs

The PvE: the problem, what customers want, and what every result has to meet
  harness pve import <file.md> --id business   import a PvE (the …-pve.md that Systems Engineering downloads works)
  harness pve import <file.md> --id <id> --parent <id> --kind funnel
  harness pve list | show <id> | export <id> [--out file.md] | history <id> | trace
  harness pve check                            hold it against your numbers: what holds, which goals come closer, and
                                               what nobody knows yet
  harness pve found <wish> heard|seen --source "…"
                                               what you found out about a customer wish, like W1: customers said it, or
                                               the numbers show it, and who or which. Without that it stays a guess
  harness pve found <wish> no                  it isn't so: the wish goes out
  harness pve checked <item> yes|no --note "…" you looked at a requirement or constraint yourself, like R2: whether it
                                               holds, and what you saw
  harness ui [<pve>] [--catalog]               the UI kit pages are built from, what agents are told, libraries by role

What others don’t see: what you believe about the problem that most people would call wrong
  harness edge                                 the question, how to find out who is right, and how it can end. In a
                                               workspace also what you believe, and how far anybody knows it
  harness edge set --most "…" --instead "…" [--saw "…"] [--who "…"] [--test "…"]
                                               what most people think about the problem, and what you believe instead.
                                               --saw: what you saw that doesn’t fit what they think. --who: who feels it
                                               already. --test: what people do when you are right, and what when most
                                               people are. It goes in the PvE. To change one of them, give only that one
  harness edge none                            take it out of the PvE
  harness edge others yes|no|guess --source "…"
                                               whether most people do think that: whom you asked, and what they said
  harness edge so yes|no|guess --source "…"    whether they are wrong: what people did. What a test or an idea you tried
                                               shows about it counts by itself
  harness edge heard "…" | unheard <number>    what somebody said who sees it too, in their own words, or take that out.
                                               When it is about an idea and not about the PvE: --id made-2

What can be lost: in every step, that says who decides
  harness stakes                               how it works. In a workspace also what you can still miss, and what is
                                               with real people now
  harness stakes <amount> [--hours 4]          what you can afford to lose in all on trying things out, also when every
                                               try fails, and your own hours a week for it. From the next meeting on,
                                               real people decide when little can be lost, and you when much can be
  harness try                                  the versions that are with real people now, side by side
  harness try <id> [<version>|now]             one try: what to do, and what people did so far. Or one version in full
  harness try <id> <version>|now --shown 20 --did 6 [--in 30] [--cost 4] [--hours 1] [--saw "…"]
                                               what people did, as totals for this time. now: what you use already.
                                               --saw: what happened that you weren’t looking for. For an idea from the
                                               leverage map: --before 40 --after 31 [--minutes 60]. For money: --in 24
  harness try <id> done                        everybody saw them: what these people did decides. The numbers can’t be
                                               changed after that
  harness try <id> use|leave|let <version>     use one at once, leave one out, or show one that was held back anyway
  harness try <id> stop [--note "…"]           stop these. With a note of what should be different, the team makes others
  harness try <id> others --note "…"           have others made after all, once it is over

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
  harness made others <step>                   the other drafts of the team’s last meeting on a step; and to use one of
                                               them after all: harness made choose <step> <draft>

The pit stop: after every test the team holds everything against the PvE and advises you
  harness workflow add pitstop                 or a workflow that has it: harness workflow use wishes-first
  harness made decide <id> go_on | change | stop [--note "…"]
                                               change takes over the team's changes to the PvE, or with --only 1,3 some
                                               of them; stop closes the project
  harness made decide <id> own                 you changed the PvE yourself (harness pve export, and then import)

The project documents: each is made by itself, at the milestone it belongs to
  harness docs                                 the six phases, with the documents there are and when the others come
  harness docs <id|kind>                       read one, like doc-3 or plan: the newest of its kind
  harness docs save <id|kind|all> [--as docx|html|md] [--out <file or folder>]
                                               as a Word file, a page to read or print, or Markdown
  harness docs folder [<dir>|none] [--as …]    keep them all in a folder, each as soon as it is made. A file you
                                               changed is never overwritten
  harness docs off <kind> | on <kind>          whether you want one: ${Object.keys(KINDS).join(', ')}
  harness docs language en|nl                  what they are written in from now on
  harness docs close [--note "…"]              end the project: everything stops, and the final report is made

The leverage map: start from what is there already, at zero cost
  harness leverage [redirect|coordinate|inform]   the map: what does the work already, changes to get good at with
                                               what each gives people back and a first test, where else they help,
                                               how to count the opportunity cost saved, and what still costs money
  harness workflow use zero                    a workflow that starts from the map; or: harness workflow add leverage
  harness made tried <id> --before 40 --after 31 [--minutes 60] [--note "…"]
                                               what you measured when you tried an idea once. What was agreed before
                                               the test decides: the team builds on it, or drops it and looks further
  harness made skip <id>                       go on without the test
  harness made worth <id> heard|seen --source "…" [--gives "crane hours"] [--amount 6] [--every week]
                      [--use "…"] [--worth 270]
                                               the opportunity cost it saves, as people told you or your numbers show:
                                               what they get back, the best other thing they would do with it, and
                                               what that is worth to them. What you leave out stays as it is
  harness made worth <id> none --source "…"    they have no other use for it, so it saves them nothing yet

The lowest hanging fruit: capture one small group completely, then the next, until you are the only one
  harness beachhead                            how to find the smallest group in which everybody needs the same, and how
                                               what people do decides. In a workspace also where you stand
  harness workflow use beachhead-first         a workflow that starts with it; or: harness workflow add beachhead. The
                                               marketing and sales funnel starts with it too
  harness made needs <id> <group>              what the people in a group need: what they want to get done, what bothers
                                               them and what they hope for, each next to what you give them, how anybody
                                               knows it, and what to ask them first
  harness made needs <id> <group> <side> heard|seen|wrong|guess [--said "…"] [--what "…"] [--answer "…"] [--first]
                                               what you found out about one side of it: job, pain-1, gain-1, or pain or
                                               gain for a new one. heard: they said so. seen: you saw it. wrong: it isn’t
                                               so. guess: nobody knows after all. --said: their words, or what you saw.
                                               --what: what it is instead. --first: it matters most to them
  harness made asked <id> <group> --asked 10 --yes 4 [--paid 1] [--in 19] [--out 5] [--size 40] [--note "…"]
                                               what people did when you asked them, as totals from the start. Once every
                                               group has its answer, the one that hangs lowest is your beachhead: the
                                               group you capture first
  harness made asked <id> [--same yes|some|no] [--back …] [--come …] [--tell …] [--whole …]
                                               after that, once a week, what you see them do: they all need the same,
                                               they come back by themselves, new ones come by themselves, one brings the
                                               next, and everybody who needs this comes to you. And the numbers, as above
  harness made narrow <id> --name "…" [--need "…"] [--size 14]
                                               make the group smaller, until everybody in it needs the same thing
  harness made pick <id> <group>               start with that group, whatever the numbers say
  harness made skip <id>                       start with the group the team put first, without asking anybody
  harness made back <id> --note "…"            let the team look for another group
  harness made onward <id>                     this group is yours, completely: go on to the people next to them
  harness made only <id>                       nobody is left who needs this: you are the only one, and the team stops
                                               looking. When there is somebody after all: harness made next <id>

Take a business apart: see what holds it up, and what you can use of it
  harness apart                                how to do it: the change it makes for people, its nine parts taken out one
                                               at a time, how it earns, and what to do with the pieces
  harness apart business "<name>" [--site example.com] [--about "…"] [--look no]
                                               the one the team takes apart: somebody else's, or your own. --about: what
                                               you know, or want to find out. The agents are asked to look it up on the
                                               web, with only its name and website in the search. --look no: not to
  harness apart idea "…" | model "…"           an idea nobody has started yet, or a way to earn, like a subscription.
                                               The agents look that up only with --look yes
  harness apart ours                           this business as it is now, with its real numbers
  harness apart any                            what people use most now instead of you: the team says which one that is
  harness workflow use take-apart              a workflow that starts with it, and then makes a model of your own

The business model: how it all fits together, and earns money
  harness model                                how to make one: its nine parts, where to start, the ways to earn, and
                                               what to ask of it
  harness workflow use model-first             a workflow that starts with it; or: harness workflow add model
  harness made learned <id> <n> heard|seen --source "…"
                                               what you found out about the n-th thing that has to be true for it to
                                               work: people told you so, or the numbers show it
  harness made learned <id> <n> wrong --source "…"
                                               it isn’t true: the team makes another model, which can’t rest on it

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
  harness excuse <meeting-id> <agent>          go on without one agent; it takes part again in the next meeting
  harness cancel <meeting-id> --note "…"       cancel a meeting; work it already made stays, its forecast isn't scored
  harness resolve <meeting-id> yes|no          score a forecast no test answers, like a spending request or a task report
  harness abort <experiment-id> --note "…"     end an experiment without a decision
  harness stop "reason"                        pause every experiment and all launches and spending
  harness resume
  harness policy [set <key> <json>]            levels, confidence, dailySpend, launchLevel, pveLevel, allowPriceTests,
                                               currency, requireProfit, reinvest, growthShare, team, patience (the
                                               hours a meeting waits for an outside agent; 0: until you decide)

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

function statusText(s, h) {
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
  const first = s.beachhead;
  if (s.edge) lines.push(`What others don’t see: most people think “${s.edge.most}”, and ${s.edge.from === 'plan' ? 'you believe' : `${s.edge.from} says`} “${s.edge.instead}”. ${s.edge.known}`, ...(s.edge.next || []).map(x => `  · ${x}`));
  else if (s.pves.length && h.edge.asks()) lines.push(UNSEEN);
  if (first) lines.push(`Your beachhead: “${first.group}”${first.size ? `, ${sizeText(first.size)}` : ''} (${first.made}). ${sentence(first.far)}`, ...[first.course, first.says, first.goes].filter(Boolean).map(x => `  ${sentence(x)}`), ...(first.ask_first ? [`  Ask them this first about what they need: ${first.ask_first}`] : []));
  const again = first && first.again ? 1 : 0;
  lines.push('', `Waiting for you (${s.approvals.length + s.toTry.length + again}):`);
  for (const a of s.approvals) {
    lines.push(`  ${a.id}  ${a.type.padEnd(10)} ${a.summary}  (${a.requestedBy})`);
    for (const r of a.reasons) lines.push(`      · ${r}`);
    if (a.type === 'made') lines.push(...onMade(h, a.subject).map(x => `      · ${x}`));
  }
  for (const t of s.toTry.filter(x => x.try)) lines.push(`  ${t.try.padEnd(6)}  show them  “${t.title}”`, `      · ${t.now}`, ...t.versions.map(v => `      · ${v.version}. ${v.title}: ${low(v.so_far)}`), `      · ${t.next}`);
  for (const t of s.toTry.filter(x => x.groups)) lines.push(`  ${t.made}  ask them   “${t.title}”`, `      · ${t.ask}`, ...t.groups.map(g => `      · ${g.group}. ${g.name}: ${low(g.so_far)}`), `      · What to say to them: harness made ${t.made}. ${t.next}`);
  if (again) lines.push(`  ${first.made}  count      How many of “${first.group}” pay now?`, `      · ${first.again}`);
  for (const t of s.toTry.filter(x => x.made && !x.groups)) lines.push(`  ${t.made}  try once   “${t.title}”`, `      · Measure ${t.measure.what}, before and after. It has to go ${ruleText(t.measure)}.`, ...(t.shows ? [`      · ${t.shows}`] : []), `      · ${READ(t.made)}. Then: harness made tried ${t.made} --before <number> --after <number>`, `      · Ask the people who need it: “${t.ask}” Then: harness made worth ${t.made} heard --source "who said it"`);
  if (!s.approvals.length && !s.toTry.length && !again) lines.push('  nothing');
  if (s.toFindOut) lines.push(`Find out first, because the business model ${s.toFindOut.made} rests on it:`, `  ${[`${s.toFindOut.text.replace(/\.$/, '')}.`, s.toFindOut.find].filter(Boolean).join(' ')}`, `      · ${s.toFindOut.next}`);
  const t = s.team;
  lines.push('', `The team: level ${t.level} ${t.name}${t.cappedByOwner ? ` (capped by you; it earned ${t.earned})` : t.cap != null ? ` (cap ${t.cap})` : ''}. ${t.record.resolved} answers scored, skill ${skill(t.record.skill)}. Alone: ${s.canLose ? `what has little to lose${s.canLose.mostForOne ? `, at most ${cash(s.canLose.mostForOne, s.canLose.currency)} at a time` : ', as long as it costs nothing'}` : `${t.limits.dailySpend} ${t.limits.currency} a day${t.limits.launchAlone ? ', launches' : ''}`}${t.limits.changePvesBelowBusinessAlone ? ', tightens PvEs below the business one' : ''}${!s.canLose && !t.limits.dailySpend && !t.limits.launchAlone ? ': everything waits for you' : ''}.`);
  if (t.next) lines.push(`  Next level, ${t.next.name}: ${t.next.needs}.`);
  lines.push(...seatsText(s.seats));
  lines.push('Agents (their own records; the team earns the level):');
  for (const a of s.agents) {
    if (a.status !== 'active') { lines.push(`  ${a.agent}  ${a.status === 'waiting' ? 'waiting for a seat' : 'suspended'}${whence(a.outside, a.seenAt)}`); continue; }
    const r = a.record;
    lines.push(`  ${a.agent.padEnd(10)} ${String(a.model).padEnd(10)} ${r.resolved} scored, sealed skill ${skill(r.skill)}${whence(a.outside, a.seenAt)}`);
  }
  if (s.pves.length) lines.push('', h.tries.room() ? roomText(h.tries.room(), h.policy().currency, { you: true }) : UNSAID);
  lines.push('', `Workflow: ${s.workflow.name}`, ...s.workflow.steps.map(x => `  ${x.name.padEnd(28)} ${stepState(x)}${x.made ? `, ${x.made.id}` : ''}`), `  Next: ${s.workflow.next}`);
  lines.push('', `Documents: ${s.documents.made ? `${s.documents.made} made${s.documents.closed ? ', and the project is closed' : ''}. See harness docs` : 'the first is made when there is a PvE'}`);
  for (const d of s.documents.fresh.slice(-5)) lines.push(`  ${d.id.padEnd(8)} ${d.name}, new: “${d.title}”`);
  lines.push('', `PvEs: ${s.pves.map(p => `${p.id} v${p.version}${p.parent ? ` (below ${p.parent})` : ''}`).join(', ') || 'none yet'}`);
  if (s.pves.length) lines.push(`UI kit: ${s.ui.kits.join('; ') || 'none yet. Pages get one before anyone designs them: see harness ui'}`);
  lines.push(`Gaps: ${s.gaps.noWork} with no work, ${s.gaps.noCheck} without a check, ${s.gaps.untraced} untraced, ${s.gaps.failing} failing${noOrigin(s.gaps)}`);
  if (s.gaps.wishes) lines.push(`Customer wishes: ${wishCount(s.gaps)}`);
  lines.push(`Experiments: ${s.experiments.map(e => { const x = h.experiments.get(e.id); return `${e.id} ${e.status} "${e.title}"${h.experiments.second(x) ? ` (${peopleSee(h, x)})` : ''}`; }).join('; ') || 'none open'}`);
  lines.push(`Meetings open: ${s.meetings.length ? '' : 'none'}`);
  for (const r of s.meetings) lines.push(`  ${r.id.padEnd(9)} ${r.stage.padEnd(15)} ${r.question}${r.waitingOn && r.waitingOn.length ? ` (waiting for ${and(r.waitingOn)})` : ''}`);
  if (s.toScore.length) {
    lines.push(`Forecasts only you can score (${s.toScore.length}):`);
    for (const x of s.toScore) lines.push(`  ${x.meeting.padEnd(9)} ${x.question}  harness resolve ${x.meeting} yes|no`);
  }
  lines.push(`Open findings: ${s.openFindings.length}`);
  for (const f of s.openFindings.slice(0, 5)) lines.push(`  ${f.id} ${f.kind}: ${f.summary}`);
  return lines.join('\n');
}

/** The documents, phase by phase: what is there, and when the rest comes. */
function docsText(h, folder) {
  const { lang } = h.documents.settings(), all = h.documents.phases('en'), closed = h.documents.closed(), at = folder.get(), { error } = folder.state();
  const lines = [];
  for (const x of all) {
    lines.push(`${x.n} ${x.name}`);
    for (const k of x.kinds) {
      for (const d of k.docs) lines.push(`  ${d.id.padEnd(8)} ${d.day}  ${d.name}${d.version > 1 ? ` v${d.version}` : ''}: ${d.title}${d.about ? ` (${d.about})` : ''}${d.seen ? '' : '  · new'}`);
      if (!k.docs.length) lines.push(`  ${'–'.padEnd(8)} ${''.padEnd(10)}  ${k.name}: ${k.off ? `you don’t want this one (harness docs on ${k.kind})` : k.when}`);
    }
  }
  lines.push('', `Read one: harness docs <id>. They are written in ${lang === 'nl' ? 'Dutch' : 'English'}.`,
    at ? `Each is kept in ${path.join(at.dir, '/')} too, as ${FORMATS[at.as].name}.${error ? ` The last one couldn’t be saved: ${error}` : ''}` : 'To keep them in a folder too: harness docs folder documents');
  if (closed) lines.push(`You closed the project on ${closed.at.slice(0, 10)}. harness resume lets it go on.`);
  for (const f of h.documents.failed) lines.push(`Not made: ${f.kind || 'the documents'}. ${f.error}`);
  return lines.join('\n');
}

const READ = id => `Read it: harness made ${id}`;
/** How many wishes there are, and what is still to find out about them. */
const wishCount = g => `${g.wishes}, ${g.guesses} still a guess, ${g.unanswered} that nothing answers`;
const noOrigin = g => (g.noOrigin ? `, ${g.noOrigin} ${g.noOrigin > 1 ? 'don’t say who asks for them' : 'doesn’t say who asks for it'}` : '');
const DECIDE = m => `Decide: harness made decide ${m.id} go_on|change|stop${m.review.changes.length > 1 ? ' (some of the changes: change --only 1)' : ''}`;
/** What the owner can do about something the team made: read it, and at a pit stop decide. */
const onMade = (h, id) => { const m = h.made.get(id); return [READ(id), ...(m.review ? [DECIDE(m)] : [])]; };
const STEP_STATE = { done: 'done', now: 'now', waiting: 'waits for your yes', trying: 'you try it once', running: 'running', later: 'later', beside: 'beside the others' };
const UNSAID = 'You haven’t said yet what you can afford to lose on trying things out, so everything is decided beforehand. Say it with: harness stakes <amount> --hours <a week>';
const UNSEEN = 'You haven’t said yet what most people get wrong about this problem. That question can show whether you have an edge: harness edge';
const MADE_STATE = { waiting: 'waits for your yes', trying: 'you try it once', in_use: 'in use', failed: 'tried, and dropped', sent_back: 'being made again', replaced: 'replaced', dropped: 'put aside' };

/* With small groups to choose from there is nothing to try: the owner asks people. */
const BEACH_STATE = { trying: 'you ask a few people', failed: 'no group hangs low', sent_back: 'the team looks for others' };
const stepState = s => (s.tries ? `with real people (${s.tries})` : s.state === 'waiting' && s.made && s.made.review ? 'you decide' : (s.step === BEACH && BEACH_STATE[s.state]) || STEP_STATE[s.state]);

/** The steps in the owner's order, with where each is and how it is done. */
function workflowText(v) {
  let n = 0;
  const lines = [v.name];
  for (const s of v.steps) {
    lines.push(`  ${(s.state === 'beside' ? '+' : `${++n}.`).padEnd(3)} ${s.step.padEnd(11)} ${s.name}: ${stepState(s)}`, `      ${s.what}`);
    const how = [s.repeat, s.waitsForOwner ? 'waits for your yes' : null, s.customersReadIt ? 'customers read it' : null].filter(Boolean).join(', ');
    if (s.parts) lines.push(`      ${how[0].toUpperCase()}${how.slice(1)}. ${s.decides ? `${s.decides}. ` : ''}Its parts: ${s.parts.join('; ')}`);
    if (s.takesApart) lines.push(`      It takes apart: ${s.takesApart}`);
    if (s.ownerSays) lines.push(`      You told the team: ${s.ownerSays}`);
    if (s.made) lines.push(`      ${s.made.id} “${s.made.title}”, ${madeState(s.made, s.step === BEACH)}`);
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

/* Which small group it is about, once there is one: { name, won, alone }. */
const focusOf = m => (m.beach ? m.focus && { name: m.beach.groups[m.focus.n].name, won: isWon(m), alone: m.alone } : m.group && { name: m.group, won: m.won, alone: m.alone });
/** What the people in a group need, side by side with what the business gives them, and how anybody knows it. */
const sidesOf = g => needRows(g.need).map(x => `  ${x.side.padEnd(7)} ${x.name}: ${x.what} (${needKnown(x, { you: true })})${x.kind === 'job' || x.known === 'wrong' ? '' : `\n          ${answerText(x)}`}`);
/** The same with what to ask them first, and how to fill in what they say. */
const needsOf = (m, n) => {
  const g = standingOf(m)[n], first = askFirst(g.need), go = side => `harness made needs ${m.id} ${n + 1} ${side}`;
  return [`${g.name}${g.same ? `, who all need this: ${sentence(low(g.same))}` : ''}`,
    ...(hasNeed(g.need) ? sidesOf(g) : ['  Nobody wrote down yet what they want to get done, what bothers them and what they hope for.']),
    first ? `Ask them this first${first.what ? `, because “${first.what}” is still a guess` : ''}: “${first.ask}” ${first.dig}` : 'What counts most here comes from them.',
    `Fill in what you found out: ${go(first ? first.side : 'pain')} heard --said "what they said"${first && first.what ? ', or wrong --what "what it is instead"' : ' --what "what it is"'}`,
    `How to talk to them:`, ...TALK.map(x => `- ${x}`)].join('\n');
};
/** Whom to ask, how many of them, and how to fill in what they did. */
const askText = m => [`${yardText(m.beach.measure, m.beach.groups.length === 1)}.`, ...standingOf(m).map(g => `  ${g.n + 1}. ${g.name}: ${low(groupText(g, m.beach.measure, { you: true }))}`),
  `First ask them how it goes now: harness made needs ${m.id} <group>`, `Only then what to say to each of them: harness made ${m.id}`, `Fill in what they did, each time as totals from the start: harness made asked ${m.id} <group> --asked <number> --yes <number> --paid <number>`, `Or start with one of them right away: harness made pick ${m.id} <group>`].join('\n');
/** What the owner looks at in the group the team captures now, and how to fill that in. */
const lookText = m => [(first => (first ? `What to ask them first about what they need: “${first.ask}” More about that: harness made needs ${m.id} ${m.focus.n + 1}` : `What they need, from them: harness made needs ${m.id} ${m.focus.n + 1}`))(askFirst(standingOf(m)[m.focus.n].need)), 'Fill it in again in a week: what you see them do, and the numbers as totals from the start.', ...Object.entries(COURSE).filter(([, c]) => c.ask).map(([k, c]) => `  --${k.padEnd(6)} ${c.ask}`), fillIn(m.id, m.focus.n)];
/** What people did and what that means, for the groups of m. landed: it was decided just now. */
function peopleText(m, h, landed = false) {
  if (m.status === 'trying') return askText(m);
  const plugged = h.workflow.has(m.step);
  if (m.status === 'failed') return `${verdictText(m)} ${plugged ? 'The team looks for others, with what these people did.' : `To have the team look for others: harness workflow add ${m.step}`}`;
  if (m.status !== 'in_use') return '';
  const p = progressOf(m, h.now()), { best, close } = verdictOf(m), other = landed && close && [best, close].find(g => g.n !== m.focus.n);
  const next = m.alone ? `There is somebody next after all? harness made next ${m.id}` : h.made.seeks(m) ? `The team looks for the people next to them. Nobody is left? harness made only ${m.id}`
    : h.made.without(m) ? `You went on without who comes next, so the team works for everybody. To have it look for them after all: harness made back ${h.made.without(m).id} --note "Look for who comes next."` : `To have the team look for them: harness workflow add ${m.step}`;
  return [`${landed ? verdictText(m) : sentence(countsText(p.group.counts))} ${sentence(farText(p, h.policy().currency))}`, ...(p.won ? [] : [sentence(courseText(p.course, { you: true }))]), `${saysOf(p, { you: true }).join('. ')}.`, ...(roadText(p) ? [sentence(roadText(p, { you: true }))] : []),
    ...(p.stage === 'same' && !p.unseen ? [`Make the group smaller: harness made narrow ${m.id} --name "…" --need "…"`] : []),
    ...(other ? [`To take “${other.name}” instead: harness made pick ${m.id} ${other.n + 1}`] : []), ...(p.won ? [next] : lookText(m))].join('\n');
}

const TRY = m => (m.beach ? askText(m) : `Try it once: measure ${m.sheet.measure.what}, before and after. It has to go ${ruleText(m.sheet.measure)}. Then: harness made tried ${m.id} --before <number> --after <number>${(savesOf(m) || { known: 'guess' }).known === 'guess' ? `\nAsk the people who need it: “${VALUE.ask}” Then: harness made worth ${m.id} heard --source "who said it"` : ''}`);
/** Where something the team made is, and at a pit stop what was decided. */
const madeState = (m, beach = !!m.beach) => {
  const first = m.status === 'in_use' && focusOf(m);
  return m.decision ? `${m.decision.by === OWNER ? 'you' : 'the team'} decided to ${ADVICE_ON[m.decision.what]}` : m.status === 'waiting' && m.review ? 'you decide'
    : first ? (first.alone ? `“${first.name}” is yours, and you are the only one` : first.won ? `“${first.name}” is yours, completely` : `you capture “${first.name}” first`) : (beach && BEACH_STATE[m.status]) || MADE_STATE[m.status] || m.status;
};
const madeLine = m => `${m.id.padEnd(8)} ${m.name}: “${m.title}”${m.apart ? `, about ${subjectName(m.apart.of, { you: true })}` : ''}  ${madeState(m)}${m.by === OWNER ? `, ${m.chosen ? 'chosen' : 'written'} by you` : ''}`;
/** What the owner had better find out first about a business model the team works with. */
const FIND = m => {
  const x = m.model && ['waiting', 'in_use'].includes(m.status) && firstGuess(m);
  return x ? `\nFind out first: ${[`${x.text.replace(/\.$/, '')}.`, x.find].filter(Boolean).join(' ')}\nThen: harness made learned ${m.id} ${x.n + 1} heard|seen|wrong --source "who said it, or which numbers show it"` : '';
};
/** What was made, as text the owner can change in an editor and hand back with made write. */
const madeMarkdown = m => [`# ${m.title}`, ...m.parts.map(p => `## ${p.name}\n\n${p.text}`), ...(m.sheet ? [`## ${SHEET}\n\n${sheetMarkdown(m.sheet, savesOf(m))}`] : []), ...(m.model ? [`## ${SUMS}\n\n${modelMarkdown(m.model)}`] : []), ...(m.apart ? [`## ${TAKEN}\n\n${apartMarkdown(m.apart)}`] : []), ...(m.beach ? [`## ${PEOPLE}\n\n${groupsMarkdown(m.beach)}`] : [])].join('\n\n') + '\n';

/* The test sheet of an idea in such a file: a line for each thing. */
const SHEET = 'Test sheet';
const cell = x => String(x).replace(/\s*\|\s*/g, ', ').replace(/\s*\n\s*/g, ' '), known = x => (x == null ? 'unknown' : x);
/* What people get back, and how anyone knows. from: how to write down where that comes from. */
const savesMarkdown = (x, from = cell) => (x ? [`- gives back: ${cell(x.what)} | ${known(x.amount)} | ${EVERY[x.every]}`, `- best other use: ${x.use || 'none'}`, `- worth to them: ${known(x.worth)}`, `- how you know: ${[x.known, x.source && from(x.source)].filter(Boolean).join(' | ')}`] : []);
/* What others don't see, in the same words as in the PvE. When most people see all of it too, it says so, and the owner can
   write down there what they get wrong. */
const NOTHING = 'the same as you', SEES = [['most', 'most people think'], ['instead', 'you believe'], ['saw', 'why you think so'], ['who', 'who feels it already'], ['test', 'what shows who is right']];
const beliefMarkdown = b => (b === undefined ? [] : b ? SEES.filter(([k]) => b[k]).map(([k, name]) => `- ${name}: ${b[k]}`) : [`- ${SEES[0][1]}: ${NOTHING}`]);
const readBelief = get => { const b = Object.fromEntries(SEES.map(([k, name]) => [k, get(name)])); return Object.values(b).every(x => x === undefined) ? {} : { belief: String(b.most).toLowerCase() === NOTHING ? null : b }; };
const sheetMarkdown = (s, saves) => [
  `- way: ${s.way}`, `- runs on: ${s.uses.join(', ')}`, `- before: ${s.before}`, `- after: ${s.after}`, ...beliefMarkdown(s.belief), `- minutes: ${s.minutes}`,
  `- measure: ${s.measure.what}`, `- it holds from: ${s.measure.least}${s.measure.percent ? '%' : ''} ${s.measure.better}`,
  ...savesMarkdown(saves),
  ...s.costs.map(c => `- later cost: ${cell(c.what)} | ${known(c.amount)} | ${EVERY[c.every]}`),
].join('\n');
const cells = v => (v || '').split('|').map(x => x.trim()), number = x => (!x || /^unknown$/i.test(x) ? null : x);
/** The lines of such a list: [name, what it says]. */
const linesIn = text => text.split('\n').map(l => /^\s*[-*]\s*([a-z ]+?)\s*:\s*(.*?)\s*$/i.exec(l)).filter(Boolean).map(([, k, v]) => [k.toLowerCase(), v]);
const often = x => Object.keys(EVERY).find(k => EVERY[k] === x) || x;
/** What people get back, read back: get gives what a line says. */
function readSaves(get) {
  const [what, amount, every = ''] = cells(get('gives back')), [how, source] = cells(get('how you know')), none = /^none$/i.test(get('best other use') || '');
  return what ? { what, amount: number(amount), every: often(every), use: none ? '' : get('best other use'), worth: none ? 0 : number(get('worth to them')), known: how, source } : null;
}
function readSheet(text) {
  const lines = linesIn(text);
  const get = k => (lines.find(x => x[0] === k) || [])[1];
  const rule = /^([\d.]+)\s*(%)?\s*(\w+)/.exec(get('it holds from') || '') || [];
  const saves = readSaves(get);
  return {
    way: get('way'), uses: (get('runs on') || '').split(',').map(x => x.trim()).filter(Boolean), before: get('before'), after: get('after'), minutes: Number(get('minutes')),
    measure: { what: get('measure'), least: Number(rule[1]), percent: !!rule[2], better: rule[3] },
    ...readBelief(get), ...(saves ? { saves } : {}),
    costs: lines.filter(x => x[0] === 'later cost').map(([, v]) => {
      const [what, amount, every = 'once'] = cells(v);
      return { what, amount: number(amount), every: often(every) };
    }),
  };
}

/* The sums of a business model in such a file: a line for each amount, and one for each thing that has to be
   true. What comes of them isn't in it, because the harness works that out. */
const SUMS = 'The sums';
const modelMarkdown = m => {
  const row = key => x => `- ${key}: ${[cell(x.what), x.amount == null ? 'unknown' : `${x.amount}${x.every === SHARE ? '%' : ''}`, EACH_EVERY[x.every], ...(x.source ? [cell(x.source)] : [])].join(' | ')}`;
  return [
    `- starts from: ${m.start}`, `- earns: ${m.shape}`, `- who pays: ${m.per}`, ...m.income.map(row('pays')), ...m.each.map(row('costs')), ...m.fixed.map(row('costs anyway')),
    `- your hours a week: ${known(m.hours)}`, ...m.must.map(x => `- has to be true: ${[cell(x.text), x.part, cell(x.find)].join(' | ')}`),
  ].join('\n');
};
/* €6, 1,10 and 2% are what people write. */
const amountIn = x => number((x || '').replace(/^[€$£]\s*|\s*%$/g, '').replace(/^(\d+),(\d{1,2})$/, '$1.$2'));
const rowsIn = values => values.map(cells).map(([what, sum, every = '', source]) => ({ what, amount: amountIn(sum), every: Object.keys(EACH_EVERY).find(e => EACH_EVERY[e] === every.toLowerCase()) || every, source }));
function readModel(text) {
  const lines = linesIn(text), all = k => lines.filter(x => x[0] === k).map(x => x[1]), get = k => all(k)[0], rows = k => rowsIn(all(k));
  return {
    start: get('starts from'), shape: get('earns'), per: get('who pays'), income: rows('pays'), each: rows('costs'), fixed: rows('costs anyway'), hours: number(get('your hours a week')),
    must: all('has to be true').map(cells).map(([text, part, find]) => ({ text, part, find })),
  };
}

/* What was taken apart in such a file: what it is, what happens without each of its nine parts and how anyone knows,
   and at the end what was found, each with its page. [2] is the second of those. */
const TAKEN = 'Taken apart';
function apartMarkdown(a) {
  const from = x => { const f = a.facts.find(y => y.title === x); return f ? `[${f.n}]` : cell(x); };
  const row = key => x => `- ${key}: ${[cell(x.what), x.amount == null ? 'unknown' : `${x.amount}${x.every === SHARE ? '%' : ''}`, EACH_EVERY[x.every], x.fact ? `[${x.fact}]` : x.guess ? `a guess: ${cell(x.source)}` : cell(x.source)].filter(Boolean).join(' | ')}`;
  const sure = x => (x.known === 'found' ? x.facts.map(n => `[${n}]`).join(' ') : x.known === 'seen' ? `seen: ${cell(x.source)}` : x.known);
  return [
    `- what: ${[a.of.kind, a.of.text && cell(a.of.text), a.of.site].filter(Boolean).join(' | ')}`, ...(a.of.more ? [`- about it: ${cell(a.of.more)}`] : []),
    `- comes down to: ${cell(a.core)}`, `- before: ${a.before}`, `- after: ${a.after}`, ...savesMarkdown(a.saves, from), `- runs on: ${a.uses.join(', ') || 'nothing'}`,
    `- earns: ${a.shape || 'unknown'}`, `- who pays: ${a.per}`, `- paid in: ${a.currency}`, ...a.income.map(row('pays')), ...a.each.map(row('costs')), ...a.fixed.map(row('costs anyway')),
    ...a.about.map(x => `- without ${x.part}: ${[x.holds || 'unknown', cell(x.without), sure(x)].join(' | ')}`), ...a.must.map(x => `- rests on: ${[cell(x.text), x.part, cell(x.find)].join(' | ')}`),
    ...a.use.map(x => `- ${x.what}: ${cell(x.text)}`), ...a.facts.map(f => `- found: ${[`[${f.n}]`, f.about, cell(f.text), f.url, cell(f.title)].join(' | ')}`),
  ].join('\n');
}
function readTaken(text) {
  const lines = linesIn(text), all = k => lines.filter(x => x[0] === k).map(x => x[1]), get = k => all(k)[0] || '';
  const [kind, name, site] = cells(get('what')), found = all('found').map(cells), open = x => (/^unknown$/i.test(x) ? '' : x);
  /* When one of the facts was taken out the others move up, and what points at them goes along. */
  const points = x => (String(x || '').match(/\[\d+\]/g) || []).map(n => found.findIndex(f => f[0] === n) + 1).filter(Boolean), one = x => (/^\[\d+\]$/.test(x || '') ? points(x).map(n => `[${n}]`)[0] || '' : x);
  const rows = k => rowsIn(all(k)).map(x => { const guess = /^a guess:\s*(.*)$/i.exec(x.source || ''); return guess ? { ...x, source: guess[1], guess: true } : { ...x, source: one(x.source) }; });
  const saves = readSaves(get);
  return {
    ...(kind ? { of: { kind, text: name, site, more: get('about it') } } : {}),
    core: get('comes down to'), before: get('before'), after: get('after'), ...(saves ? { saves: { ...saves, source: one(saves.source) } } : {}), uses: get('runs on').split(',').map(x => x.trim()).filter(Boolean),
    shape: open(get('earns')), per: get('who pays'), currency: get('paid in'), income: rows('pays'), each: rows('costs'), fixed: rows('costs anyway'),
    about: BLOCKS.map(b => { const [holds, without, how] = cells(get(`without ${b.id}`)), seen = /^seen:\s*(.*)$/i.exec(how || ''); return { part: b.id, holds: open(holds), without, facts: points(how), known: seen ? 'seen' : how, source: seen ? seen[1] : '' }; }),
    must: all('rests on').map(cells).map(([text, part, find]) => ({ text, part, find })), use: Object.keys(USE).flatMap(what => all(what).map(text => ({ what, text }))),
    facts: found.map(([, about, text, url, title]) => ({ about, text, url, title })),
  };
}

/* The small groups in such a file: what counts and how often, and then the lines of every group. A group starts with
   its name, how many people there are and where that number comes from. */
const PEOPLE = 'The groups';
const groupsMarkdown = b => [
  [`- what counts: ${cell(b.measure.yes)}`, `- you ask: ${b.measure.ask}`, `- it takes: ${b.measure.least}`, `- minutes: ${known(b.minutes)}`, ...(b.only ? [`- the only one in: ${cell(b.only)}`] : [])],
  ...b.groups.map(g => [
    `- group: ${[cell(g.name), known(g.size), g.source && cell(g.source)].filter(Boolean).join(' | ')}`, ...(g.who ? [`- who: ${cell(g.who)}`] : []), ...(g.same ? [`- they all need: ${cell(g.same)}`] : []), ...(g.need ? [...(g.need.job ? [`- ${low(NEED.job.name)}: ${cell(g.need.job)}`] : []), ...['pains', 'gains'].flatMap(k => g.need[k].map(x => `- ${low(NEED[k].name)}: ${[cell(x.what), x.answer && cell(x.answer)].filter(Boolean).join(' | ')}`))] : []),
    ...Object.entries(SIGNS).filter(([k]) => g.signs[k]).map(([k, s]) => `- ${low(s.name)}: ${[g.signs[k].is, g.signs[k].why && cell(g.signs[k].why)].filter(Boolean).join(' | ')}`),
    ...['better', 'say'].filter(k => g[k]).map(k => `- ${k}: ${cell(g[k])}`), ...g.next.map(x => `- next: ${[cell(x.name), x.why && cell(x.why)].filter(Boolean).join(' | ')}`),
  ]),
].map(lines => lines.join('\n')).join('\n\n');
function readGroups(text) {
  const lines = linesIn(text), starts = lines.flatMap(([k], i) => (k === 'group' ? [i] : [])), find = (some, k) => (some.find(x => x[0] === k) || [])[1] || '';
  const top = k => find(lines.slice(0, starts[0]), k);
  return {
    yes: top('what counts'), ask: number(top('you ask')), least: number(top('it takes')), minutes: number(top('minutes')), only: top('the only one in'),
    groups: starts.map((from, i) => {
      const mine = lines.slice(from, starts[i + 1]), get = k => find(mine, k), [name, size, source] = cells(get('group'));
      return {
        name, who: get('who'), same: get('they all need'), size: number(size), source, better: get('better'),
        need: { job: get(NEED.job.name.toLowerCase()), ...Object.fromEntries(['pains', 'gains'].map(k => [k, mine.filter(x => x[0] === NEED[k].name.toLowerCase()).map(([, v]) => cells(v)).map(([what, answer]) => ({ what, answer }))])) }, say: get('say'), next: mine.filter(x => x[0] === 'next').map(([, v]) => cells(v)).map(([name, why]) => ({ name, why })),
        signs: Object.fromEntries(Object.entries(SIGNS).map(([k, s]) => [k, cells(get(s.name.toLowerCase()))]).filter(([, [is]]) => is).map(([k, [is, why]]) => [k, { is, why }])),
      };
    }),
  };
}

/** The owner's own version, read back: a title, and a heading for each part. A heading that names no part
    is text. */
function readMade(text, step) {
  const names = [...step.parts, ...(step.sheet ? [SHEET] : []), ...(step.model ? [SUMS] : []), ...(step.apart ? [TAKEN] : []), ...(step.beach ? [PEOPLE] : [])];
  const out = { title: '', parts: [] };
  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const title = /^#\s+(.+)/.exec(line), part = /^##\s+(.+?)\s*$/.exec(line);
    const name = part && names.find(x => x.toLowerCase() === (PART_WAS[part[1]] || part[1]).toLowerCase());
    if (name) out.parts.push({ name, text: '' });
    else if (title && !out.title && !out.parts.length) out.title = title[1].trim();
    else if (out.parts.length) out.parts[out.parts.length - 1].text += `${line}\n`;
  }
  if (names.length === 1 && !out.parts.length) out.parts.push({ name: names[0], text: text.replace(/^#\s+.+/m, '').trim() });
  const at = step.sheet ? out.parts.findIndex(p => p.name === SHEET) : -1;
  if (at >= 0) out.sheet = readSheet(out.parts.splice(at, 1)[0].text);
  const sums = step.model ? out.parts.findIndex(p => p.name === SUMS) : -1;
  if (sums >= 0) out.model = readModel(out.parts.splice(sums, 1)[0].text);
  const taken = step.apart ? out.parts.findIndex(p => p.name === TAKEN) : -1;
  if (taken >= 0) out.apart = readTaken(out.parts.splice(taken, 1)[0].text);
  const people = step.beach ? out.parts.findIndex(p => p.name === PEOPLE) : -1;
  if (people >= 0) out.beach = readGroups(out.parts.splice(people, 1)[0].text);
  return out;
}

/** The other drafts of the team's last meeting on a step, in full. */
const othersText = (step, all, currency, now) => all.map(({ id, draft, votes }) => [
  `${id}  “${draft.title}”${votes == null ? '' : `, ${plural(votes, 'vote')}`}`, ...(draft.model ? [`  ${modelText(draft, currency)}`] : draft.apart ? [`  ${apartText(draft)}`] : draft.beach ? [`  ${beachText(draft, currency, now)}`] : []),
  ...draft.parts.map(p => `  ${p.name}: ${p.text.replace(/\n/g, '\n  ')}`), `  To use this one: harness made choose ${step} ${id}`,
].join('\n')).join('\n\n');

/** How to find the lowest hanging fruit, and in a workspace where the team stands with it. */
function beachheadText(h) {
  const how = `${beachMethod()}\n\nTo have the team do it: harness workflow use beachhead-first, or harness workflow add beachhead. The marketing and sales funnel starts with it.\nIt builds on these sources, in our own words: Zero to One, by Peter Thiel with Blake Masters (2014); the minimum viable segment, from Startup Secrets by Michael Skok; and Startup School by Y Combinator. What people need, and what you give for it, comes from Value Proposition Design (2014) and Business Model Generation (2010), by Alexander Osterwalder, Yves Pigneur and others. The word beachhead is from Crossing the Chasm, by Geoffrey Moore (1991).`;
  const rings = h ? h.made.rings() : [], m = h && h.made.beach(), asking = h && h.made.list({ status: 'trying' }).find(x => x.beach);
  if (!rings.length && !asking) return how;
  const on = r => [r.name, ...(r.size == null ? [] : [sizeText(r.size)])].join(', '), before = h.made.groupsTried().filter(x => !['won', 'now'].includes(x.state) && !(asking && asking.beach.groups.some(g => g.name === x.name)));
  return [
    how, '', 'Where you stand:', ...rings.map(r => `  ${{ won: 'Captured', now: 'Now', next: 'Next' }[r.state].padEnd(8)} ${on(r)}${r.state === 'next' ? '' : `: ${r.paid ? `${r.paid} pay` : 'nobody pays yet'}`}`),
    ...(m && m.beach.groups[m.focus.n].same ? [`They all need this: ${sentence(low(m.beach.groups[m.focus.n].same))}`] : []), ...(m ? sidesOf(standingOf(m)[m.focus.n]) : []),
    ...(m ? [peopleText(m, h)] : []), ...(asking ? [`You ask people for ${asking.id}, “${asking.title}”.`, askText(asking)] : []), ...(before.length ? [`Asked too. ${triedText(before)}`] : []),
  ].join('\n');
}

/* What people did with something before the team worked from it, or, while it waits for a yes, what can be lost with it. */
const tried = (m, h) => {
  const from = h.tries.cameFrom(m, { you: true }), lost = m.status === 'waiting' && m.stakes && m.why && m.why.length ? reasonsOf(m.stakes, m.why, h.policy().currency) : [];
  return from ? `\n${from}` : lost.map(x => `\n${x}`).join('');
};

const tryName = t => t.name || 'Money that went out';
/* Which versions of a quick test people see now: all of them, or in its second go only two. */
const peopleSee = (h, e) => `${h.experiments.second(e) ? 'the second go, only ' : ''}versions ${and(h.experiments.shown(e).map(v => v.id))}`;
/** What is with real people now: versions side by side, and quick tests. */
const withPeople = h => [
  ...h.tries.list({ open: true }).map(t => `${t.id.padEnd(8)} ${tryName(t)}: ${h.tries.says(t, { you: true })}`),
  ...h.experiments.quick().filter(e => ['running', 'paused'].includes(e.status)).map(e => `${e.id.padEnd(8)} A quick test, “${e.title}”: ${peopleSee(h, e)}. What people do comes in with your numbers.`),
];

/** A belief with how far anybody knows it, what shows it now, and what the owner can do next. */
function standsText(h, x, from) {
  const s = h.edge.standing(x, from);
  return [
    s.source, ...s.lines.map(([what, text]) => `${what}: ${text}`), s.known, s.luck, s.next, ...s.find.flatMap(f => [f.ask, `  ${f.command}`]), s.shows,
    ...(s.say ? [x.said.length ? 'Who sees it too, in their own words:' : `Who sees it too? Write down what they say, in their own words: ${s.say}`] : []), ...x.said.map((y, i) => `  ${i + 1}. “${y.text}”`),
    x.corner && x.corner !== 'edge' ? 'To write down something else: harness edge set --most "…" --instead "…"' : '',
  ].filter(Boolean);
}
/** The question whether somebody has an edge, and in a workspace where the owner stands with it. */
function blindSpotText(h) {
  const how = [
    BLIND_SPOT, 'If you are right and they aren’t, you can make something for these people that nobody else makes, because everybody else thinks otherwise.', '',
    'Nothing comes to mind?', ...WAYS_IN.map(x => `- ${x}`), '', 'What makes a good one:', ...METHOD.map(x => `- ${x}`), '',
    'Two things to find out:', ...Object.entries(CHECKS).map(([k, c]) => `  ${k.padEnd(7)} ${c.name} ${c.how}`), '', 'How it can end:', ...Object.values(CORNERS).map(c => `  ${c.name}: ${low(c.text)} ${c.next}`), '',
    'When it is so, people gather around it who felt it already and thought nobody else did. They come for what you say, and tell others who feel the same. That they agree with you doesn’t show that you are right: only what people do does.', '',
    'The question, and what it says about a following, come from Zero to One, by Peter Thiel with Blake Masters (2014). The words and the rules here are our own.',
  ].join('\n');
  if (!h) return `${how}\n\nIn a workspace: harness edge set --most "…" --instead "…" writes it down.`;
  const x = h.edge.now(), had = h.edge.had().filter(y => !x || !sameBelief(x, y));
  return [how, '', 'Where you stand:', ...(x ? standsText(h, x, x.from) : ['Nobody wrote it down yet: harness edge set --most "…" --instead "…"']).map(l => `  ${l}`),
    ...(had.length ? ['', 'This turned out not to be so:', ...had.map(y => `  “${y.instead}”. ${farKnown(y, { you: true })}`)] : [])].join('\n');
}

/** How what can be lost says who decides, and in a workspace where the owner stands with it. */
function stakesText(h) {
  if (!h) return `${stakesMethod()}\n\nIn a workspace: harness stakes <amount> --hours <a week> says what you can miss.`;
  const room = h.tries.room(), now = withPeople(h);
  return [stakesMethod(), '', 'Where you stand:', `  ${room ? `${roomText(room, h.policy().currency, { you: true })} To change it: harness stakes <amount> --hours <a week>` : UNSAID}`, ...(now.length ? ['', 'With real people now:', ...now.map(x => `  ${x}`)] : [])].join('\n');
}

/** One version in full, to read and to show to people: what it says, and what can be lost with it. */
function versionText(h, t, id) {
  const cur = h.policy().currency, parts = x => (x.parts || []).flatMap(p => ['', ...(x.parts.length > 1 ? [`${p.name}:`] : []), p.text]);
  if (id === 'now') {
    need(t.now, `Nothing was in use yet when ${t.id} began.`, 'not_found');
    return [`now  ${t.now.title}`, ...parts(t.now)].join('\n');
  }
  const v = h.tries.version(t, id), s = v.draft.stakes, held = t.held.includes(v);
  return [
    `${v.id}. ${h.tries.title(t, id)}${held ? '  (held back)' : v.out ? '  (left out)' : ''}`, ...(v.draft.sheet ? ['', ...sheetLines(v.draft, cur, { you: true }).map(([what, text]) => `${what}: ${text}`)] : []), ...(t.kind === 'spend' ? ['', `${cash(v.draft.amount, cur)}, for ${low(v.draft.purpose)}`] : []), ...parts(v.draft),
    '', 'What can be lost with it:', ...stakesRows(s, v.why, cur, { you: true }).map(([what, text, small]) => `  ${`${what}:`.padEnd(14)} ${text}${small ? '' : '  ← much'}`), `  When it goes wrong: ${sentence(low(s.worst))}`, ...whyText(v.why || [], cur, { you: true }).map(x => `  ${x}`),
  ].join('\n');
}

/** Versions side by side: what to do, what people did so far, and what is held back. Or what came of it. */
function tryText(h, t) {
  const T = h.tries, cur = h.policy().currency, { go } = t, was = t.goes.at(-1), cmd = `harness try ${t.id}`;
  const did = (id, x) => `  ${(id === 'now' ? 'now' : `${id}.`).padEnd(4)} ${id === 'now' ? `What you use now, “${t.now.title}”` : `“${T.title(t, id)}”`}: ${T.didText(t, x)}`;
  const counted = g => [...(t.now && t.how === 'count' ? ['now'] : []), ...g.ids].map(id => did(id, (g.did || {})[id]));
  const lines = [`${t.id.padEnd(8)} ${tryName(t)}: ${T.says(t, { you: true })}`];
  if (!go) {
    lines.push(...T.rows(t).flatMap(r => [`  ${r.id}.   “${r.title}”: ${r.text}${r.did && r.out ? ', and you left it out' : ''}`, ...r.saw.map(x => `       Nobody was looking for this: ${sentence(x)}`)]));
    const { taught = [] } = h.meeting.get(t.round);
    if (taught.length) lines.push('What it taught the team:', ...taught.map(x => `  - ${sentence(x.text)}`));
    if (t.end.made) lines.push(`Read it: harness made ${t.end.made}`);
    if (t.end.by === OWNER && t.end.note && t.end.how !== 'stopped') lines.push(`You asked for others: ${sentence(t.end.note)}`);
    if (T.canAsk(t)) lines.push(`To have others made: ${cmd} others --note "what should be different"`);
    return lines.join('\n');
  }
  const all = go.ids.map(id => T.version(t, id)), sum = k => Math.round(all.reduce((n, v) => n + v.draft.stakes[k], 0) * 100) / 100, spent = [sum('money') ? cash(sum('money'), cur) : '', sum('hours') ? `${hoursText(sum('hours'))} of your time` : ''].filter(Boolean);
  if (was) lines.push(go.again ? 'The first time:' : `Before these: ${T.whyText(was.why, { you: true })}`, ...counted(was), go.again ? 'Now, with other people:' : 'Now:');
  lines.push(...counted(go), ...howTo(t).map(x => `  ${x}`), ...measures(t).map(x => `  ${x}`));
  if (t.kind !== 'spend') lines.push(`  ${go.ids.length > 1 ? 'Together they' : 'It'} can cost ${spent.length ? `at most ${and(spent)}` : 'nothing'}.${go.over ? ` That is ${cash(go.over, cur)} more than what is left of what you can miss.` : ''}`);
  const waits = T.waiting(t).length;
  if (waits) lines.push(`  ${plural(waits, 'more version')} ${waits > 1 ? 'wait' : 'waits'} until these are done.`);
  if (t.held.length) lines.push('Held back, because much can be lost:', ...t.held.flatMap(v => [`  ${v.id}.   “${T.title(t, v.id)}”: ${whyText(v.why || [], cur, { you: true }).join(' ')}`, ...(go.again ? [] : [`       ${t.kind === 'spend' ? 'Spend it' : 'Show it to people'} anyway: ${cmd} let ${v.id}. When it goes wrong, that is your loss.`])]));
  const open = [...go.ids, ...(t.now && t.how === 'count' ? ['now'] : [])].find(id => !(go.did || {})[id]);
  lines.push(`Read one in full: ${cmd} ${go.ids[0]}`, `${open ? `Fill in ${FILL[t.how][2]}` : 'To change what is filled in'}: ${cmd} ${open || go.ids[0]} ${FILL[t.how][1]}`, `${t.how === 'count' ? 'Everybody saw them' : 'All of it is filled in'}? Then ${FILL[t.how][2]} decides: ${cmd} done`);
  return lines.join('\n');
}

/** The leverage map, or one of its three ways. */
function leverageText(only) {
  const ways = Object.entries(WAYS).filter(([id]) => !only || id === only);
  const w = 24;
  return [
    ...(only ? [] : ['The leverage map', SEARCH, `A good first test: ${low(USEFUL_TEST)}`, `Is it there for you to make? ${BLIND_SPOT} More about that: harness edge`, '']),
    ...ways.flatMap(([id, x]) => [
      `${x.name} (${id}): ${low(x.line)}`, `  ${x.what} ${x.look}`, '', '  There already:',
      ...SOURCES.filter(s => s.way === id).map(s => `    ${s.name.padEnd(w)} ${s.gives}${s.equipment ? ' (may take equipment)' : ''}`), '', '  Changes to get good at:',
      ...CHANGES.filter(c => c.way === id).flatMap(c => [`    ${`${c.before} → ${c.after}`}, for: ${low(c.who)}`, `      Gives back: ${low(c.gives)}. The best other use: ${low(c.use)}`, `      First test: ${c.test}`, `      Measure: ${c.measure}`]), '', '  Where else:',
      ...PROCESSES.filter(p => p.way === id).map(p => `    ${p.name.padEnd(w)} ${p.before} → ${p.after}. ${p.ask}`), '',
    ]),
    ...(only ? [] : [
      `${VALUE.name}, or what a change is worth: ${low(VALUE.what)}`, ...VALUE.rules.map(r => `    ${r.join(' ')}`), '',
      'What still costs something:', ...PAID.map(p => `    ${p.what}: ${low(p.costs)}`), '',
      `${EXAMPLE.title}: ${EXAMPLE.text}`, `${EXAMPLE.why} Most people think: ${low(EXAMPLE.most)}. How it is: ${low(EXAMPLE.instead)}.`, `${EXAMPLE.ask} ${EXAMPLE.value}`, ...EXAMPLE.cases.map(c => `    ${c.when}: €${c.worth}${c.worth ? ' a week' : ''}. ${c.what}`), '',
    ]),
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

/** Where an agent comes from, if the owner brought it along, and when it last used one of its tools. */
const whence = (how, seenAt) => [how ? `from outside (${OUTSIDE[how]})` : '', seenAt ? `last here ${seenAt.slice(0, 16).replace('T', ' ')}` : how === 'remote' ? 'not here yet' : '']
  .filter(Boolean).map(x => `, ${x}`).join('');

/** The key of an agent from outside, what whoever has it can do, and how the agent connects with it. */
function inviteText(r, address, { why, patience, db }) {
  const header = `Authorization: Bearer ${r.key}`;
  const { protocol, hostname } = new URL(address);
  const here = LOCAL.includes(hostname.replace(/^\[|\]$/g, ''));
  return [
    `${r.id} ${r.again ? 'has a new key, and the old one stopped working' : 'can connect with a key of its own'}. The key is shown only now, so save it:`,
    '', `  ${r.key}`, '',
    `Whoever has it takes part as ${r.id}: it sees your plan, your numbers and what the team makes, and it drafts and votes like the others. If the key gets out, make a new one with: harness agent invite ${r.id}`,
    ...(r.status === 'waiting' ? [`${r.id} waits for a seat: the team is full. ${why} It can connect already, and takes part once it has a seat. To make room now: harness agent suspend <id>`] : []),
    '', '1. Let it in, and leave this running:', `     harness serve${here && new URL(address).port !== String(PORT) ? ` --port ${new URL(address).port || 80}` : ''}${db === 'harness.db' ? '' : ` --db ${path.resolve(db)}`}`,
    '2. Give the agent the address and the key.',
    '   Claude Code:', `     claude mcp add --transport http harness ${address} --header "${header}"`,
    '   Codex, in ~/.codex/config.toml, with the key in an environment variable called HARNESS_KEY:',
    '     [mcp_servers.harness]', `     url = "${address}"`, '     bearer_token_env_var = "HARNESS_KEY"',
    '   Another app that speaks MCP over HTTP:', `     ${address}`, `     ${header}`,
    '   An app that can’t send a header: this address, without authentication. The key is in it, so keep it as secret as the key.',
    `     ${address}/${r.key}`,
    '3. Tell the agent: “Take part in the business on the harness. Call status, do what waits for you, and come back often.”',
    `   ${patience ? `At each stage a meeting waits up to ${plural(patience, 'hour')} for it, and then goes on without it.` : 'A meeting waits for it until you go on without it: harness excuse <meeting-id> <agent>'}`,
    ...(here ? ['', `That address works on this computer only. For an agent somewhere else, put a tunnel or a proxy with https in front of the server, and use its address instead of ${new URL(address).origin}.`]
      : protocol === 'http:' ? ['', 'That address has no https, so the key can be read on the way. Use it on a private network only.'] : []),
  ].join('\n');
}

/** Where agents reach the server, from what the owner typed. */
function endpoint(text) {
  let url = null;
  try { url = new URL(text); } catch { /* not an address */ }
  if (!url || !/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) throw new HarnessError('invalid', 'The address is where agents reach your server, like https://agents.example.com');
  return `${url.origin}${url.pathname.replace(/\/+$/, '').replace(new RegExp(`${PATH}$`), '')}${PATH}`;
}

/** A port from the command line. */
function portOf(text) {
  const port = Number(text);
  if (!/^\d+$/.test(text) || port > 65535) throw new HarnessError('invalid', 'A port is a number, like --port 8787');
  return port;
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
    const did = p.learnt != null && v.happened ? `${p.learnt} said what it taught them` : [...(v.work ? [`${p.drafted} drafted`, `${p.passed} passed`, ...(p.looked != null ? [`${p.looked} looked for danger`] : [`${p.voted} voted`])] : []), ...(p.looked != null && v.stage === STAGES.danger ? [] : [`${p.round1} estimated`, `${p.talked} talked`, `${p.round2} re-estimated`])].join(', ');
    lines.push(`${v.waitingOn.length ? `Waiting for ${and(v.waitingOn)}` : 'Waiting for nobody'} at ${v.stage}. Of ${v.invited}: ${did}.`);
  }
  if (v.excused) lines.push(`Went on without ${and(v.excused)}.`);
  if (v.drafts) {
    lines.push('', `Drafts (${v.drafts.length}, opened without names):`);
    for (const d of v.drafts) lines.push(`  ${d.id}${d.votes != null ? `  ${plural(d.votes, 'vote')}` : ''}${d.draftedBy ? `  (${d.draftedBy} drafted the same)` : ''}  ${d.text}`, ...(d.stakes ? [d.stakes === 'small' ? '      Little can be lost with it.' : `      Much can be lost with it. ${d.because.join(' ')}`] : []));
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
    if (d.tried) lines.push(v.happened ? 'Real people decide, because little can be lost.' : `Real people decide: ${d.why}${d.work ? ` ${d.work.note || ''}` : ''}`.trim());
    else lines.push(d.goes ? `Decision: the team goes ahead with ${d.item}, at ${d.chance}%. ${d.why}${d.work ? ` ${d.work.note || `Made ${d.work.kind} ${d.work.id}.`}` : ''}${d.unscored ? ` ${d.unscored}` : ''}` : `Decision: not going ahead. ${d.why}`);
  }
  if (v.happened) lines.push('', v.stage === STAGES.trying ? 'With them now:' : 'What people did:', ...v.happened.map(x => `  ${x}`));
  if (v.taught && v.taught.length) lines.push('', 'What it taught the team:', ...v.taught.map(x => `  ${x.text}`));
  if (v.outcome) lines.push(`Outcome: ${v.outcome}. The team's Brier: ${v.groupScore.round1.toFixed(3)} after round 1, ${v.groupScore.round2.toFixed(3)} after round 2.`);
  if (v.note) lines.push(`Note: ${v.note}`);
  if (v.next) lines.push('', `Next: ${v.next}`);
  return lines.join('\n');
}

function meetingsText(list) {
  return list.slice().reverse().map(r => {
    const d = r.decision;
    const outcome = d ? (d.tried ? `  → real people decide${r.stage === STAGES.trying ? '' : 'd'}${d.work ? `: ${d.work.kind} ${d.work.id}` : ''}${r.stage === STAGES.closed && !d.goes ? ', and nothing came out of it' : ''}` : d.goes ? `  → goes ahead at ${d.chance}%${d.work ? `: ${d.work.kind} ${d.work.id}` : ''}` : `  → not going ahead (${d.chance}%)`) : '';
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

function importText(r, h) {
  const lines = [`Imported ${r.added} rows from ${r.source} (${r.batch})${r.duplicates ? `; ${r.duplicates} were already there` : ''}.`];
  for (const e of r.experiments) {
    if (e.result) lines.push(`  ${e.experiment} ${e.status}: ${e.result.summary}`);
    else if (e.reason) lines.push(`  ${e.experiment} stopped: ${e.reason}`);
    else if (e.again) lines.push(`  ${e.experiment} goes once more, with other people: ${e.note}`, `    Show people only versions ${and(h.experiments.shown(h.experiments.get(e.experiment)).map(x => x.id))} from now on, and deal everybody out again.`);
    else if (e.waitingFor) lines.push(`  ${e.experiment}: ${e.note}`);
    else if (e.progress) {
      const exp = h.experiments.get(e.experiment), day = exp.quick && h.experiments.day(exp);
      lines.push(day ? `  ${e.experiment} running, ${h.experiments.over(exp) ? 'and its days are over: it ends as soon as the numbers of its last days are in' : `day ${day.n} of ${day.of}`}. People so far: ${e.progress.map(x => `${x.version} ${x.units.toLocaleString('en-US')}`).join(', ')}` : `  ${e.experiment} running: ${e.progress.map(x => `${x.version} ${x.done}%`).join(', ')} of the planned sample`);
    }
  }
  const late = r.experiments.filter(e => e.status === 'undecided' && (r.expired || []).includes(e.experiment));
  if (late.length) lines.push(`  Ended undecided, out of time: ${late.map(e => e.experiment).join(', ')}`);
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

const MATTERS = { high: 'matters most', normal: 'matters', low: 'matters less' };
const HOW_KNOWN = { heard: 'customers said so', seen: 'the numbers show it', guess: 'still a guess' };
/** Who asks for an item: customers' wishes by id, the owner or the law. */
const askedBy = from => and(from.map(x => (x === OWNER ? 'you' : x === 'law' ? 'the law' : x)));

/* known: how far anybody knows what the business sees and others don't. */
function pveText(doc, { known = '' } = {}) {
  const lines = [`${doc.title}  (${doc.id}, ${doc.kind}, version ${doc.version}${doc.parent ? `, below ${doc.parent}` : ''})`];
  if (doc.problem) lines.push('', 'The problem it solves:', ...doc.problem.split('\n').map(l => `  ${l}`));
  if (doc.belief) lines.push('', 'What others don’t see:', ...beliefLines(doc.belief, { you: true }).map(([what, text]) => `  ${what}: ${text}`), ...(known ? [`  ${known}`] : []));
  if (wishesOf(doc).length) {
    lines.push('', 'What customers want:');
    for (const w of doc.wishes) lines.push(`  ${w.id}  ${w.text}`, `      ${w.who ? `${w.who}: ` : ''}${MATTERS[w.importance]}, ${HOW_KNOWN[w.known]}${w.source ? ` (${w.source})` : ''}`);
  }
  for (const [section, label] of [['requirements', 'Requirements'], ['constraints', 'Constraints'], ['preferences', 'Preferences']]) {
    if (!doc[section].length) continue;
    lines.push('', label + ':');
    for (const it of doc[section]) {
      lines.push(`  ${it.id}  ${it.text}`);
      if (it.check) lines.push(`      check: ${it.check}`);
      if (it.metric) lines.push(`      metric: ${formatMetric(it.metric)}`);
      if (it.ui) lines.push(`      UI kit: ${formatKit(it.ui)}`);
      if (it.serves) lines.push(`      serves: ${it.serves.join(', ')}`);
      if (it.from) lines.push(`      asked for by: ${askedBy(it.from)}`);
    }
  }
  return lines.join('\n');
}

/** What has a gap, and where the business PvE says too little. */
function traceText(t) {
  const n = t.summary;
  return [`${n.items} items. Gaps: ${n.noWork} no work, ${n.noCheck} no check, ${n.untraced} untraced, ${n.failing} failing${noOrigin(n)}.`,
    ...(n.wishes ? [`Customer wishes: ${wishCount(n)}.`] : []),
    ...t.gaps.map(g => `  ${g.ref.padEnd(16)} ${g.gaps.join(', ').padEnd(20)} ${g.text}`),
    ...t.thin.filter(x => !x.ids.length).map(x => `The business PvE: ${x.text}`)].join('\n');
}

/** The facts of a pit stop, or as they are now: { project, innovation, team }. */
const factsText = f => [['The business', f.project], ['The PvE next to the numbers', f.innovation], ['The team', f.team]]
  .flatMap(([head, lines]) => ['', `${head}:`, ...lines.map(l => `  ${l}`)]);

/** The PvE next to the numbers, as they are now. */
function checkText(o) {
  return [`The last ${o.days} days, from your own sources.`, ...factsText(o),
    ...(o.settled.length ? ['', 'Settled in detail:', ...o.settled.map(l => `  ${l}`)] : []),
    ...(o.thin.length ? ['', 'Where the PvE says too little:', ...o.thin.map(l => `  ${l}`)] : [])].join('\n');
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

const HOW_TO_WIN = { question: WINNING, signs: SIGNS, sides: BEACH_SIDES, questions: BEACH_QUESTIONS, need: NEED, known: NEED_KNOWN, gives: GIVES, talk: TALK, groups: GROUPS, ask: ASK, least: LEAST, course: COURSE, stretches: STRETCHES };

const ASKS = { question: BLIND_SPOT, waysIn: WAYS_IN, good: METHOD, checks: CHECKS, ends: CORNERS };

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
      gives: { type: 'string' }, amount: { type: 'string' }, every: { type: 'string' }, use: { type: 'string' }, worth: { type: 'string' },
      at: { type: 'string' }, task: { type: 'string' }, parts: { type: 'string' }, repeat: { type: 'string' }, ask: { type: 'string' }, seen: { type: 'string' },
      asked: { type: 'string' }, yes: { type: 'string' }, paid: { type: 'string' }, in: { type: 'string' }, size: { type: 'string' },
      most: { type: 'string' }, instead: { type: 'string' }, who: { type: 'string' }, test: { type: 'string' },
      shown: { type: 'string' }, did: { type: 'string' }, cost: { type: 'string' }, hours: { type: 'string' }, saw: { type: 'string' },
      same: { type: 'string' }, back: { type: 'string' }, come: { type: 'string' }, tell: { type: 'string' }, whole: { type: 'string' }, need: { type: 'string' },
      said: { type: 'string' }, what: { type: 'string' }, answer: { type: 'string' }, first: { type: 'boolean' },
      only: { type: 'string' }, as: { type: 'string' }, site: { type: 'string' }, about: { type: 'string' }, look: { type: 'string' },
      port: { type: 'string' }, host: { type: 'string' }, origin: { type: 'string', multiple: true }, address: { type: 'string' },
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
      new DocumentFolder(h, file).set({ dir: 'documents', as: 'docx' });
      say(`Created ${file} for "${ws.name}".\nThe project documents go in the folder documents, each as soon as it is made. Somewhere else, or not: harness docs folder <dir>|none\nNext: harness agent add <id> --model <label>, then harness pve import <file.md> --id business`);
    } finally { h.close(); }
    return 0;
  }
  /* The map is for whoever has no idea yet, so it needs no workspace. */
  if (cmd === 'leverage') {
    if (rest[0] && !(rest[0] in WAYS)) throw new HarnessError('invalid', `harness leverage [${Object.keys(WAYS).join('|')}]`);
    show(o.json ? { question: SEARCH, ways: WAYS, sources: SOURCES, changes: CHANGES, processes: PROCESSES, paid: PAID, example: EXAMPLE } : leverageText(rest[0]), o.json);
    return 0;
  }
  /* So does how to make a business model. */
  if (cmd === 'model') {
    show(o.json ? { question: AIM, parts: BLOCKS, starts: STARTS, shapes: SHAPES, whatIfs: WHAT_IFS, questions: QUESTIONS }
      : `${methodText({ terms: true })}\n\nTo make one with the team: harness workflow use model-first, or harness workflow add model\nThe method is that of Business Model Generation, by Alexander Osterwalder, Yves Pigneur and others (2010), in our own words.`, o.json);
    return 0;
  }
  /* And how to take a business apart: somebody may want to learn from one before starting their own. */
  if (cmd === 'apart' && !rest.length) {
    show(o.json ? { question: TAKING, kinds: TAKES, parts: BLOCKS.map(({ id, name }) => ({ id, name, look: LOOK[id] })), holds: HOLDS, use: USE, rebuild: REBUILD }
      : `${apartMethod()}\n\nTo have the team do it: harness apart business "<name>", idea "…", model "…" or ours. Or start with it: harness workflow use take-apart`, o.json);
    return 0;
  }
  /* How what can be lost says who decides needs no workspace either. With one it says where you stand too. */
  if (cmd === 'stakes' && !fs.existsSync(file) && !rest.length) { show(o.json ? { shape: STAKES_SHAPE, whose: WHOSE, soon: SOON } : stakesText(), o.json); return 0; }
  /* So does the question whether you have an edge: it is there for whoever still looks for an idea. */
  if (cmd === 'edge' && !fs.existsSync(file) && !rest.length) { show(o.json ? ASKS : blindSpotText(), o.json); return 0; }
  /* The same goes for how to find the lowest hanging fruit. */
  if (cmd === 'beachhead' && !fs.existsSync(file)) { show(o.json ? HOW_TO_WIN : beachheadText(), o.json); return 0; }
  if (!fs.existsSync(file)) throw new HarnessError('not_found', `No workspace at ${file}. Run "harness init" first, or pass --db.`);
  if (cmd === 'mcp') {
    if (!o.agent) throw new HarnessError('invalid', 'Say which agent this server is for: harness mcp --agent <id>');
    const { runStdio } = await import('./mcp.js');
    await runStdio({ path: file, agent: o.agent });
    return null;
  }
  if (cmd === 'serve') {
    const { runServe } = await import('./serve.js');
    await runServe({ path: file, port: o.port ? portOf(o.port) : PORT, host: o.host || HOST, origins: (o.origin || []).map(x => x.replace(/\/+$/, '')), say });
    return null;
  }

  const h = new Harness({ path: file });
  try {
    const folder = new DocumentFolder(h, file);
    const [a, b, c] = rest;
    /* What was measured or told, as numbers: anything else is refused, and so is a missing one. */
    const given = x => { if (o[x] == null) return undefined; if (!String(o[x]).trim() || !Number.isFinite(Number(o[x]))) throw new HarnessError('invalid', `--${x} is a number.`); return Number(o[x]); };
    const yes = x => { const k = String(o[x]); if (!['yes', 'no'].includes(k)) throw new HarnessError('invalid', `--${x} is yes or no.`); return k === 'yes'; };
    switch (cmd) {
      case 'status': {
        const s = h.status(OWNER);
        show(o.json ? s : statusText(s, h), o.json);
        break;
      }
      case 'agent': {
        if (a === 'add') {
          const ag = h.addAgent(OWNER, b, { model: o.model });
          say(`Added ${ag.id} (${ag.model}).${ag.status === 'waiting' ? ` It waits for a seat: the team is full. ${h.seats().why} It joins when the budget pays for another agent or a seat frees up.` : ''} Its MCP command: harness mcp --agent ${ag.id} --db ${path.resolve(file)}`);
        } else if (a === 'invite') {
          const address = o.address ? endpoint(o.address) : `http://${HOST}:${PORT}${PATH}`;
          const r = h.inviteAgent(OWNER, b, { model: o.model });
          show(o.json ? { ...r, address } : inviteText(r, address, { why: h.seats().why, patience: h.policy().patience, db: file }), o.json);
        } else if (a === 'list' || !a) {
          const word = x => `${x.status === 'waiting' ? 'waiting for a seat' : x.status}${whence(x.outside && x.outside.how, x.seenAt)}`;
          show(o.json ? { agents: h.agents(), seats: h.teamSeats() } : h.agents().length ? [...h.agents().map(x => `${x.id.padEnd(12)} ${String(x.model).padEnd(12)} ${word(x)}`), '', ...seatsText(h.teamSeats())].join('\n') : 'No agents yet.', o.json);
        } else if (a === 'suspend' || a === 'activate') {
          const r = h.setAgent(OWNER, b, { status: a === 'suspend' ? 'suspended' : 'active' });
          say(`${b} ${r.status === 'active' ? 'is on the team' : r.status === 'waiting' ? 'waits for a seat' : 'is suspended'}.${movedText(r, b)}${r.status === 'waiting' ? ` ${h.seats().why}` : ''}`);
        }
        else if (a === 'cap') throw new HarnessError('invalid', 'Agents have no level of their own: the team earns one. Cap the team with: harness cap <level|none>');
        else throw new HarnessError('invalid', 'harness agent add | invite | list | suspend | activate');
        break;
      }
      case 'pve': {
        if (a === 'import') {
          if (!b) throw new HarnessError('invalid', 'harness pve import <file.md> --id <id>');
          const doc = h.pve.importMarkdown(OWNER, fs.readFileSync(b, 'utf8'), { id: o.id, kind: o.kind, parent: o.parent });
          const wishes = wishesOf(doc).length;
          say(`Imported ${doc.id}, version ${doc.version}: ${wishes ? `${plural(wishes, 'customer wish', 'customer wishes')}, ` : ''}${doc.requirements.length} requirements, ${doc.constraints.length} constraints, ${doc.preferences.length} preferences.`);
          const gaps = h.pve.trace().items.filter(i => i.ref.startsWith(doc.id + ':') && i.gaps.includes('no_check'));
          if (gaps.length) say(`Without a check: ${gaps.map(g => g.ref).join(', ')}. Add one, or nobody can tell whether it's met.`);
        } else if (a === 'list' || !a) {
          show(o.json ? h.pve.list() : h.pve.list().map(d => `${d.id.padEnd(16)} v${d.version}  ${d.title}${d.parent ? `  (below ${d.parent})` : ''}`).join('\n') || 'No PvE yet.', o.json);
        } else if (a === 'show') {
          const doc = h.pve.get(b);
          show(o.json ? doc : pveText(doc, { known: doc.belief ? farKnown(h.edge.of(doc.belief), { you: true }) : '' }), o.json);
        } else if (a === 'export') {
          const md = h.pve.markdown(b);
          if (o.out) { fs.writeFileSync(o.out, md); say(`Wrote ${o.out}.`); } else process.stdout.write(md);
        } else if (a === 'history') {
          show(o.json ? h.pve.history(b) : h.pve.history(b).map(v => `v${v.version}  ${v.at}  ${v.by.padEnd(8)} ${v.note}`).join('\n'), o.json);
        } else if (a === 'trace') {
          const t = h.pve.trace();
          show(o.json ? t : traceText(t), o.json);
        } else if (a === 'check') {
          h.tick();
          show(o.json ? { ...h.pitstop.facts(), details: h.pitstop.details() } : checkText(h.pitstop.overview()), o.json);
        } else if (a === 'found' || a === 'checked') {
          /* An item of the business PvE goes by its own id: W1 is business:W1. */
          const root = h.pve.root(), id = b && !b.includes(':') && root ? `${root.id}:${b.toUpperCase()}` : b;
          if (a === 'found') {
            if (!id || !['heard', 'seen', 'no'].includes(c)) throw new HarnessError('invalid', 'harness pve found <wish> heard|seen --source "who said it, or which numbers show it", or harness pve found <wish> no');
            const [pve, wish] = id.split(':'), doc = h.pve.foundOut(OWNER, pve, wish, { known: c, source: o.source });
            show(o.json ? doc : c === 'no' ? `${id} is out of the PvE, now version ${doc.version}. What came from it stays, for you to judge: harness pve trace` : `${id}: ${HOW_KNOWN[c]}. The PvE is now version ${doc.version}.`, o.json);
          } else {
            if (!id || !['yes', 'no'].includes(c)) throw new HarnessError('invalid', 'harness pve checked <item> yes|no --note "what you looked at, and what you saw"');
            const t = h.tasks.checked(OWNER, id, { holds: c === 'yes', saw: o.note });
            show(o.json ? t : `${id} ${c === 'yes' ? 'holds' : 'doesn’t hold'}: ${t.checks[0].evidence} (${t.id})`, o.json);
          }
        } else throw new HarnessError('invalid', 'harness pve import | list | show | export | history | trace | check | found | checked');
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
      case 'apart': {
        /* What the team takes apart. The step comes along when it isn't in the workflow yet. */
        if (a !== 'any' && !Object.hasOwn(TAKES, a)) throw new HarnessError('invalid', 'harness apart business "<name>" [--site example.com] [--about "…"] [--look yes|no] | idea "…" | model "…" | ours | any');
        const w = h.workflow, of = a === 'any' ? null : { kind: a, text: rest.slice(1).join(' '), site: o.site, more: o.about, ...(o.look != null ? { look: yes('look') } : {}) };
        if (w.has(APART)) w.set(OWNER, APART, { of }); else w.plug(OWNER, APART, { of });
        const now = w.step(APART).of, done = now && h.made.apart().find(m => sameSubject(m.apart.of, now));
        const looks = !now || now.look ? `The agents are asked to look it up on the web, with only ${now && now.kind !== 'business' ? 'those words' : 'its name and its website'} in the search.` : now.kind === 'ours' ? 'They start from the plan and from your numbers.' : 'The agents are asked not to look it up on the web. If they may: --look yes';
        show(o.json ? w.view(OWNER) : `The team takes this apart: ${now ? subjectName(now, { you: true }) : low(ANY)}${now && now.site ? ` (${now.site})` : ''}. ${looks}\n${done ? `It did that already: harness made ${done.id}. To have it done again: harness made back ${done.id} --note "…"\n` : ''}\n${workflowText(w.view(OWNER))}`, o.json);
        break;
      }
      case 'edge': {
        const E = h.edge, usage = 'harness edge | set --most "…" --instead "…" [--saw "…"] [--who "…"] [--test "…"] | none | others yes|no|guess --source "…" | so yes|no|guess --source "…" | heard "…" | unheard <number>. For what an idea says: --id made-2';
        if (!a) { show(o.json ? { ...ASKS, now: E.now(), all: E.all() } : blindSpotText(h), o.json); break; }
        const due = h.made.remakes('belief').map(x => x.id), from = o.id;
        if (a === 'set') {
          /* Other words are another belief: then why, who and how to find out start from nothing too. */
          const was = (h.pve.root() || {}).belief || {}, pair = { most: o.most ?? was.most, instead: o.instead ?? was.instead }, told = ['most', 'instead', 'saw', 'who', 'test'].filter(k => o[k] != null);
          if (!told.length) throw new HarnessError('invalid', usage);
          E.set(OWNER, { ...(sameBelief(pair, was) ? was : {}), ...pair, ...Object.fromEntries(told.map(k => [k, o[k]])) });
        } else if (a === 'none') { E.set(OWNER, null); show(o.json ? { now: E.now() } : `The PvE doesn’t say any more what others don’t see. It is now version ${h.pve.root().version}.`, o.json); break; }
        else if (Object.hasOwn(CHECKS, a)) {
          if (!['yes', 'no', 'guess'].includes(b)) throw new HarnessError('invalid', usage);
          E.found(OWNER, a, { is: b, source: o.source, from });
        } else if (a === 'heard') E.heard(OWNER, rest.slice(1).join(' ') || o.said, { from });
        else if (a === 'unheard') E.unheard(OWNER, Number(b) - 1, { from });
        else throw new HarnessError('invalid', usage);
        const x = a === 'set' ? E.of(h.pve.root().belief) : E.of(E.about(from)), at = a === 'set' ? 'plan' : from || E.now().from, again = h.made.remakes('belief').filter(m => !due.includes(m.id));
        show(o.json ? x : [...(a === 'set' ? [`The PvE is now version ${h.pve.root().version}.`] : []), ...standsText(h, x, at), ...(again.length ? [`The team makes again what it made on that: ${and(again.map(m => `${m.id} “${m.title}”`))}.`] : [])].join('\n'), o.json);
        break;
      }
      case 'stakes': {
        const below = argv.find(x => /^-\d/.test(x)); /* read as an option otherwise */
        if (a != null || below) {
          const amount = Number(below || a);
          if (!(below || a).trim() || !Number.isFinite(amount) || amount < 0) throw new HarnessError('invalid', 'harness stakes <amount> [--hours 4]: what you can miss in all on trying things out, and your own hours a week for it. 0 is a fine amount.');
          h.tries.canMiss(OWNER, { money: amount, hours: given('hours') ?? null, lang: h.documents.settings().lang });
          const root = h.pve.root();
          show(o.json ? h.tries.room() : `The PvE ${root.id} says it now, in version ${root.version}. ${roomText(h.tries.room(), h.policy().currency, { you: true })}\nMeetings that are open go on the way they began.`, o.json);
        } else show(o.json ? { shape: STAKES_SHAPE, whose: WHOSE, soon: SOON, canMiss: h.tries.room(), withPeople: h.tries.list({ open: true }) } : stakesText(h), o.json);
        break;
      }
      case 'try': {
        const T = h.tries, usage = 'harness try | <id> | <id> <version>|now [--shown 20 --did 6 …] | <id> done | <id> use|leave|let <version> | <id> stop [--note "…"] | <id> others --note "…"';
        const letter = x => { if (!x) throw new HarnessError('invalid', usage); return /^now$/i.test(x) ? 'now' : x.toUpperCase(); };
        if (!a) { const now = withPeople(h); show(o.json ? T.list({ open: true }) : now.join('\n') || 'Nothing is with real people now.', o.json); break; }
        if (/^exp-\d+$/.test(a)) throw new HarnessError('invalid', `${a} is a test: what people do comes in with your numbers. Look at it with: harness experiment ${a}`);
        const was = T.get(a), [keys, like] = FILL[was.how], told = Object.keys(FILL).flatMap(k => FILL[k][0]).filter((k, i, all) => all.indexOf(k) === i && o[k] != null);
        let t = was;
        if (['use', 'leave', 'let'].includes(b)) t = b === 'use' ? T.use(OWNER, a, letter(c)) : b === 'leave' ? T.leave(OWNER, a, letter(c)) : T.letIn(OWNER, a, letter(c));
        else if (b === 'done') t = T.fill(OWNER, a, {}, { done: true });
        else if (b === 'stop') t = T.stop(OWNER, a, o.note);
        else if (b === 'others') t = T.again(OWNER, a, o.note);
        else if (b && (told.length || o.saw != null)) {
          const wrong = told.find(k => !keys.includes(k));
          if (wrong) throw new HarnessError('invalid', `--${wrong} says nothing here. For ${a}: harness try ${a} ${letter(b)} ${like}`);
          t = T.fill(OWNER, a, { [letter(b)]: { ...Object.fromEntries(told.map(k => [k, given(k)])), ...(o.saw != null ? { saw: o.saw } : {}) } });
        } else if (b) { show(o.json ? (letter(b) === 'now' ? was.now : T.version(was, letter(b))) : versionText(h, was, letter(b)), o.json); break; }
        show(o.json ? t : tryText(h, t), o.json);
        break;
      }
      case 'beachhead':
        show(o.json ? { ...HOW_TO_WIN, rings: h.made.rings(), beachhead: h.made.beachNow(), asked: h.made.groupsTried() } : beachheadText(h), o.json);
        break;
      case 'docs': case 'documents': {
        const D = h.documents, usage = 'harness docs | docs <id|kind> | save <id|kind|all> | folder <dir>|none | on|off <kind> | language en|nl | close';
        const bad = () => { throw new HarnessError('invalid', usage); };
        /* What was named: an id, or a kind and then the newest of it. */
        const one = x => {
          if (!x) bad();
          if (!Object.hasOwn(KINDS, x)) return D.get(x).id;
          const d = D.latest(x);
          if (!d) throw new HarnessError('not_found', `There is no ${KINDS[x].en[0].toLowerCase()} yet. It is made ${D.phases('en').flatMap(p => p.kinds).find(k => k.kind === x)?.when || KINDS[x].when}.`);
          return d.id;
        };
        const as = o.as || (o.out && Object.keys(FORMATS).find(f => o.out.toLowerCase().endsWith(`.${f}`))) || (folder.get() || {}).as || 'docx';
        if (!Object.hasOwn(FORMATS, as)) throw new HarnessError('invalid', `--as is ${Object.keys(FORMATS).join(', ')}.`);
        h.tick();
        if (!a) show(o.json ? { phases: D.phases('en'), closed: D.closed(), folder: folder.get(), failed: D.failed } : docsText(h, folder), o.json);
        else if (a === 'save') {
          const ids = b === 'all' ? D.list().filter(d => !d.open).map(d => d.id) : [one(b)];
          if (!ids.length) throw new HarnessError('not_found', 'There are no documents yet. The first is made when there is a PvE.');
          /* A name with an ending is a file. Anything else is a folder. */
          const single = o.out && path.extname(o.out).toLowerCase() === `.${as}`;
          if (single && ids.length > 1) throw new HarnessError('invalid', 'All documents don’t fit in one file. Give a folder: --out documents');
          for (const id of ids) {
            const { name, data } = asFile(h, id, as);
            if (single) fs.writeFileSync(o.out, data);
            say(`Wrote ${single ? o.out : path.join(o.out || '.', write(path.resolve(o.out || '.'), name, data))}`);
            D.seen(OWNER, id);
          }
        } else if (a === 'folder') {
          if (b) folder.set(b === 'none' ? null : { dir: b, as });
          const now = folder.get(), { error, files } = folder.state(), n = now ? Object.values(files).filter(f => f.dir === now.dir && f.as === now.as).length : 0;
          say(!now ? 'The documents aren’t kept in a folder. They are all in the workspace: harness docs' : `The documents are kept in ${path.join(now.dir, '/')} as ${FORMATS[now.as].name}: ${n} so far.${error ? ` The last one couldn’t be saved: ${error}` : ''}`);
        } else if (a === 'on' || a === 'off') {
          if (!b) bad();
          D.turn(OWNER, b, a === 'on');
          say(a === 'on' ? `${KINDS[b].en[0]}: you get this one again.` : `${KINDS[b].en[0]}: not made any more. What is there stays.`);
        } else if (a === 'language') {
          const before = D.latest('plan');
          D.set(OWNER, { lang: b });
          const plan = D.latest('plan');
          say(`The documents are written in ${b === 'nl' ? 'Dutch' : 'English'} from now on.${plan && before && plan.lang !== before.lang ? ` The project plan has been made again: ${plan.id}.` : ''}`);
        } else if (a === 'close') {
          const d = D.close(OWNER, { note: o.note }), at = folder.where(d.id);
          show(o.json ? D.about(d) : `The project is closed, and everything has stopped. The final report: ${d.id}, “${d.title}”${at ? `, in ${at}` : ''}.\nharness resume lets it go on.`, o.json);
        } else {
          const id = one(a), doc = D.read(id);
          D.seen(OWNER, id);
          if (o.json) show(doc, true); else process.stdout.write(toMarkdown(doc));
        }
        break;
      }
      case 'made': {
        const one = id => { if (!id) throw new HarnessError('invalid', 'harness made <id> | use <id> | tried <id> --before 40 --after 31 | skip <id> | worth <id> heard|seen|none --source "…" | decide <id> go_on|change|own|stop | back <id> --note "…" | drop <id> | export <id> --out file.md | write <step> <file.md> | others <step> | choose <step> <draft> | learned <id> <n> heard|seen|wrong --source "…" | needs <id> <group> [<side> heard|seen|wrong|guess --said "…"] | asked <id> <group> --asked 10 --yes 4 --paid 1 | narrow <id> --name "…" --need "…" | pick <id> <group> | onward <id> | only <id> | next <id>'); return id; };
        const n = given;
        if (a === 'list' || !a) {
          const list = a ? h.made.list() : [...h.made.list({ status: 'waiting' }), ...h.made.list({ status: 'trying' }), ...h.made.inUse()];
          show(o.json ? list : list.map(madeLine).join('\n') || 'Nothing yet. The steps of the workflow that make something: harness workflow', o.json);
        } else if (a === 'export') {
          const md = madeMarkdown(h.made.get(one(b)));
          if (o.out) { fs.writeFileSync(o.out, md); say(`Wrote ${o.out}. Change it, and then: harness made write ${h.made.get(b).step} ${o.out}`); } else process.stdout.write(md);
        } else if (a === 'decide') {
          /* The changes are counted from 1 here, as they are printed. */
          const only = o.only == null ? undefined : String(o.only).split(',').map(x => Number(x) - 1);
          const m = h.made.decide(OWNER, one(b), { what: c === 'own' ? 'change' : c, own: c === 'own', changes: only, note: o.note });
          const d = m.decision, n = m.review.changes.length;
          show(o.json ? m : `${madeLine(m)}${d.what === 'change' ? `. The PvE is now version ${d.version}${d.own || d.changes.length === n ? '' : `, with ${d.changes.length} of the ${n} changes`}.` : d.what === 'stop' ? `. The project is closed, and everything has stopped.${h.documents.latest('final') ? ' harness docs final gives the final report.' : ''} harness resume lets it go on.` : '.'}`, o.json);
        } else if (a === 'worth') {
          if (!['heard', 'seen', 'none'].includes(c)) throw new HarnessError('invalid', 'harness made worth <id> heard|seen --source "who said it, or which numbers show it" [--gives "crane hours"] [--amount 6] [--every week] [--use "…"] [--worth 270], or harness made worth <id> none --source "…"');
          const m = h.made.worth(OWNER, one(b), { known: c === 'seen' ? c : 'heard', none: c === 'none', source: o.source, what: o.gives, amount: n('amount'), every: o.every, use: o.use, worth: n('worth') });
          show(o.json ? m : sentence(`${m.id}  ${savesTitle(m.trial)}: ${h.made.saves(m, { you: true })}`), o.json);
        } else if (a === 'learned') {
          /* What has to be true is counted from 1 here, as it is printed. */
          const how = rest[3], n = Number(c) - 1;
          if (!FOUND.includes(how)) throw new HarnessError('invalid', 'harness made learned <id> <n> heard|seen|wrong --source "who said it, or which numbers show it"');
          const m = h.made.learned(OWNER, one(b), n, { known: how, source: o.source }), x = standing(m)[n];
          show(o.json ? m : `${m.id}  ${x.text.replace(/\.$/, '')}. ${sentence(knownText(x, { you: true }))}\n${m.status === 'sent_back' ? 'The team makes another model, one that doesn’t rest on this.' : madeLine(m)}${FIND(m)}`, o.json);
        } else if (a === 'needs') {
          /* Without a side: what they need, and what to ask them. */
          const was = h.made.get(one(b)), [side, how] = rest.slice(3), n = c != null ? Number(c) - 1 : was.focus ? was.focus.n : 0;
          if (side && !Object.hasOwn(NEED_KNOWN, how ?? '')) throw new HarnessError('invalid', `harness made needs <id> <group> <side> ${Object.keys(NEED_KNOWN).join('|')} [--said "what they said, or what you saw"] [--what "what it is instead"] [--answer "what takes it away, or what brings it"] [--first]`);
          const due = h.made.remakes().map(x => x.id);
          const m = side ? h.made.needs(OWNER, b, n, side, { known: how, said: o.said, text: o.what, answer: o.answer, first: o.first }) : was;
          need(m.beach && m.beach.groups[n], `Say which group it is: harness made needs ${b} <group>. They are numbered from 1 in: harness made ${b}`);
          const again = h.made.remakes().filter(x => !due.includes(x.id));
          show(o.json ? { group: m.beach.groups[n].name, need: standingOf(m)[n].need, ask: askFirst(standingOf(m)[n].need) } : `${needsOf(m, n)}${again.length ? `\nThe team makes again what it made on that guess: ${and(again.map(x => `${x.id} “${x.title}”`))}.` : ''}`, o.json);
        } else if (a === 'others') {
          const step = /^made-\d+$/.test(one(b)) ? h.made.get(b).step : h.made.stepOf(b).id, all = h.made.others(step);
          show(o.json ? all : othersText(step, all, h.policy().currency, h.now()) || 'There is no other draft of it.', o.json);
        } else if (['asked', 'narrow', 'pick', 'onward', 'only', 'next'].includes(a)) {
          /* The groups are counted from 1 here, as they are printed. Without a number it is the only one, or the one the team captures now. */
          const was = h.made.get(one(b)), only = was.focus ? was.focus.n : was.beach && was.beach.groups.length === 1 ? 0 : NaN, group = c == null && a === 'asked' ? only : Number(c) - 1;
          const looked = Object.keys(COURSE).filter(k => COURSE[k].ask && o[k] != null);
          const did = { ...Object.fromEntries(['asked', 'yes', 'paid', 'in', 'out', 'size'].map(k => [k, n(k)]).filter(([, x]) => x !== undefined)), ...(o.note != null ? { note: o.note } : {}), ...(looked.length ? { seen: Object.fromEntries(looked.map(k => [k, o[k]])) } : {}) };
          if (a === 'asked' && !Object.keys(did).length) throw new HarnessError('invalid', 'harness made asked <id> <group> --asked 10 --yes 4 [--paid 1] [--in 19] [--out 5] [--size 40] [--note "…"]: what people did, as totals from the start. And what you see your beachhead do: [--same yes|some|no] [--back …] [--come …] [--tell …] [--whole …]');
          const m = a === 'asked' ? h.made.asked(OWNER, b, { [group]: did }) : a === 'pick' ? h.made.pick(OWNER, b, group) : a === 'narrow' ? h.made.narrow(OWNER, b, { name: o.name, same: o.need, size: n('size') }) : a === 'onward' ? h.made.onward(OWNER, b) : h.made.alone(OWNER, b, a === 'only');
          show(o.json ? m : `${madeLine(m)}\n${peopleText(m, h, was.status === 'trying' && m.status === 'in_use')}`, o.json);
        } else if (['use', 'tried', 'skip', 'back', 'drop', 'write', 'choose'].includes(a)) {
          const m = a === 'use' ? h.made.use(OWNER, one(b)) : a === 'back' ? h.made.back(OWNER, one(b), o.note) : a === 'drop' ? h.made.drop(OWNER, one(b))
            : a === 'tried' ? h.made.tried(OWNER, one(b), { before: n('before'), after: n('after'), minutes: n('minutes'), note: o.note }) : a === 'skip' ? h.made.skip(OWNER, one(b))
              : a === 'choose' ? h.made.choose(OWNER, one(b), one(c)) : h.made.save(OWNER, one(b), readMade(fs.readFileSync(one(c), 'utf8'), h.made.stepOf(b)));
          show(o.json ? m : `${madeLine(m)}${a === 'tried' ? `\n${trialText(m, { you: true })}${m.sheet.belief ? `\n${edgeText(h.edge.of(m.sheet.belief), { you: h.edge.own(m.id) })}` : ''}` : m.status === 'trying' ? `\n${TRY(m)}` : m.model ? `\n${modelText(m, h.policy().currency)}${FIND(m)}` : m.apart ? `\n${apartText(m)}` : m.beach && peopleText(m, h) ? `\n${peopleText(m, h)}` : ''}`, o.json);
        } else {
          const m = h.made.get(a === 'show' ? one(b) : a);
          /* A pit stop is about the whole PvE, and comes with the facts it was decided on. */
          const about = m.review ? (m.status === 'waiting' ? `\n${DECIDE(m)}` : '') : m.serves.length ? `\nServes ${m.serves.join(', ')}` : '';
          show(o.json ? m : `${madeLine(m)}${about}${tried(m, h)}${m.note ? `\nYou asked: ${m.note}` : ''}${m.status === 'trying' ? `\n${TRY(m)}` : ''}${FIND(m)}\n\n${h.made.text(m.id, { you: true })}${m.facts ? `\n${factsText(h.pitstop.lines(m.facts)).join('\n')}` : ''}`, o.json);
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
        show(o.json ? r : importText(r, h), o.json);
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
        show(o.json ? list : list.map(x => [`${x.id}  ${x.type}  ${x.summary}  (${x.requestedBy})`, ...x.reasons.map(r => `    · ${r}`), ...(x.type === 'made' ? onMade(h, x.subject).map(l => `    · ${l}`) : [])].join('\n')).join('\n') || 'Nothing waits for you.', o.json);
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
        show(o.json ? v : `${a} is at ${v.stage}.${v.decision ? ` ${v.decision.tried ? '' : v.decision.goes ? `The team goes ahead with ${v.decision.item}. ` : 'The team doesn’t go ahead. '}${v.decision.why}` : ''}${v.next ? ` ${v.next}` : ''}`, o.json);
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
      case 'excuse': {
        if (!b) throw new HarnessError('invalid', 'harness excuse <meeting-id> <agent>');
        const v = h.meeting.excuse(OWNER, a, b);
        say(`${a} goes on without ${b}${v.state === 'void' ? `, but nobody gave an estimate, so it is cancelled` : v.waitingOn && v.waitingOn.length ? `. It waits for ${and(v.waitingOn)} at ${v.stage}` : ''}. ${b} takes part again in the next meeting.`);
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
