/* The owner's view as one static HTML page. It opens with profit, the gold standard, and the sources it
   comes from; then organic growth, what you see and others don't, the small group that is captured now, what waits for you,
   what can be lost and what real people decided, the workflow with what the team made in its steps, the team and its level,
   the PvEs next to the numbers and with their gaps, experiments, the team's meetings, findings and recent activity. */
import { OWNER, TEAM, money, perUnit, plural, and, sentence } from './util.js';
import { formatMetric, wishesOf } from './pve.js';
import { ADVICE_ON, DAYS, seenText, detailLine } from './pitstop.js';
import { formatKit } from './ui.js';
import { HOW as OUTSIDE } from './outside.js';
import { ENDED, daysText } from './experiments.js';
import { EVIDENCE_KINDS, STAGES } from './meeting.js';
import { VALUE, low, ruleText, sheetLines } from './leverage.js';
import { modelLines, reallyText } from './model.js';
import { apartLines, pagesOf, partsOf, subjectName, withoutText } from './apart.js';
import { BEACH, COURSE, STRETCHES, beachLines, courseName, farText, fillIn, groupLines, hangText, isText, roadText, saysOf, sizeText, standingOf, yardText } from './beachhead.js';
import { NEED_KNOWN, askFirst, needRows } from './needs.js';
import { ASK as BLIND_SPOT, beliefLines, cornerName, edgeText, sameBelief } from './edge.js';
import { cash, hoursText, stakesRows, whyText } from './stakes.js';
import { FILL, howTo, measures, recordText, roomText } from './tries.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, d = 3) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(d));
const when = iso => esc(String(iso || '').replace('T', ' ').slice(0, 16));
const GAP = { no_check: ['No check', 'amber'], no_work: ['No work', 'grey'], untraced: ['Untraced', 'amber'], failing: ['Failing', 'red'], no_origin: ['Who asks for it?', 'grey'], guess: ['Still a guess', 'amber'], unanswered: ['Nothing answers it', 'amber'] };
/* What the numbers say about an item, and how a customer wish is known. */
const STAND = {
  holds: ['holds', 'green'], broken: ['doesn’t hold', 'red'], close: ['over the limit, maybe by chance', 'amber'], guarded: ['kept by the harness', 'green'],
  better: ['better', 'green'], worse: ['worse', 'red'], same: ['no clear difference', 'grey'], first: ['measured, nothing to compare it with yet', 'grey'], unknown: ['not known yet', 'grey'],
};
const KNOWN_AS = { heard: ['customers said so', 'green'], seen: ['the numbers show it', 'green'] };
const MATTERS = { high: 'Matters most', normal: 'Matters', low: 'Matters less' };
const STATE = {
  draft: 'grey', withdrawn: 'grey', underpowered: 'amber', awaiting_approval: 'amber', running: 'blue', paused: 'amber', concluded: 'green', undecided: 'amber', stopped: 'red',
  danger: 'blue', vote: 'blue', round1: 'blue', talk: 'blue', round2: 'blue', trying: 'blue', learn: 'blue', answered: 'blue', resolved: 'green', void: 'grey',
  flagged: 'amber', researched: 'blue', funded: 'green', faded: 'grey', closed: 'grey',
};
/* Where a step of the workflow is, and what became of what the team made. */
const STEP = { done: ['done', 'green'], now: ['now', 'blue'], waiting: ['waits for you', 'amber'], trying: ['you try it once', 'amber'], running: ['running', 'blue'], later: ['later', 'grey'], beside: ['beside the others', 'grey'] };
const MADE = { waiting: ['waits for you', 'amber'], trying: ['you try it once', 'amber'], in_use: ['in use', 'green'], failed: ['tried, and dropped', 'grey'], sent_back: ['being made again', 'blue'], replaced: ['replaced', 'grey'], dropped: ['put aside', 'grey'] };
/* With small groups to choose from there is nothing to try: the owner asks people. */
const ASKING = { trying: ['you ask a few people', 'amber'], failed: ['no group hangs low', 'grey'], sent_back: ['the team looks for others', 'blue'] };
const stepOf = s => (s.tries ? ['with real people', 'blue'] : s.state === 'waiting' && s.made && s.made.review ? ['you decide', 'amber'] : (s.step === BEACH && ASKING[s.state]) || STEP[s.state]);
/** What became of what the team made in a step. */
const madeOf = s => (s.made.decision ? `${s.made.decision.by === OWNER ? 'you' : 'the team'} decided to ${ADVICE_ON[s.made.decision.what]}` : s.made.group ? (s.made.alone ? `“${s.made.group}” is yours, and you are the only one` : s.made.won ? `“${s.made.group}” is yours, completely` : `you capture “${s.made.group}” first`) : ((s.step === BEACH && ASKING[s.made.status]) || MADE[s.made.status])[0]);
const HOW = { votes: 'most votes', draw: 'drawn at random', only: 'the only draft' };
const MONEY_OUT = 'Money that went out', TRIED_SHOWN = 10;
const who = x => (x === TEAM ? 'the team' : x === OWNER ? 'you' : x);
/** What an agent is called, where it comes from if the owner brought it along, and when it was last here. */
const agentName = a => `<b>${esc(a.name || a.id)}</b>${a.outside || a.seenAt ? `<br><span class="sub">${[
  a.outside ? `from outside: ${OUTSIDE[a.outside.how]}` : '', a.seenAt ? `last here ${when(a.seenAt)}` : a.outside && a.outside.how === 'remote' ? 'not here yet' : '',
].filter(Boolean).map(esc).join(', ')}</span>` : ''}`;
const cap = text => text[0].toUpperCase() + text.slice(1);
/** Who asks for an item: customers' wishes by id, the owner or the law. */
const askedBy = from => and(from.map(x => (x === OWNER ? 'you' : x === 'law' ? 'the law' : x)));
const evidence = e => (e ? ` <span class="sub">[${esc(EVIDENCE_KINDS[e.kind] || e.kind)}${e.source ? `: ${esc(e.source)}` : ''}]</span>` : '');
const MEETINGS_SHOWN = 30;
const badge = (label, tone = 'grey') => `<span class="badge ${tone}">${esc(label)}</span>`;

const CSS = `
:root{--bg:#f6f5f2;--card:#fff;--ink:#1c1c1e;--mut:#62625f;--line:#e3e1dc;--blue:#1f4f99;--green:#1b6e45;--amber:#8a5a00;--red:#a8231a}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:900px;margin:0 auto;padding:28px 18px 64px}h1{font-size:28px;margin:4px 0 6px;letter-spacing:-.01em}
h2{font-size:19px;margin:36px 0 12px}h3{font-size:16px;margin:0 0 6px}p{margin:6px 0}.eyebrow{text-transform:uppercase;letter-spacing:.08em;font-size:12px;color:var(--mut);margin:0}
.mut{color:var(--mut)}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:10px 0}
.banner{background:#fbe9e7;border:1px solid #f1c4bf;color:var(--red);border-radius:12px;padding:12px 16px;margin:14px 0;font-weight:600}
.badge{display:inline-block;font-size:12px;font-weight:600;border-radius:999px;padding:1px 9px;margin-right:6px;border:1px solid currentColor;white-space:nowrap}
.badge.grey{color:var(--mut)}.badge.blue{color:var(--blue)}.badge.green{color:var(--green)}.badge.amber{color:var(--amber)}.badge.red{color:var(--red)}
details{margin-top:8px}summary{cursor:pointer}.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:14px}th,td{text-align:left;padding:7px 10px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-weight:600;color:var(--mut);font-size:12px;text-transform:uppercase;letter-spacing:.04em}td.n{font-variant-numeric:tabular-nums;white-space:nowrap}
ul,ol{margin:6px 0;padding-left:20px}li{margin:3px 0}code{font:13px ui-monospace,SFMono-Regular,Menlo,monospace;background:#efede8;border-radius:5px;padding:1px 5px}
.sheet{margin:8px 0}a{color:var(--blue);overflow-wrap:anywhere}.sheet th{width:32%;text-transform:none;letter-spacing:0;font-size:13px}.made h4{font-size:14px;margin:12px 0 2px}.made p{margin:0;white-space:pre-line}.item{padding:8px 0;border-top:1px solid var(--line)}.item:first-child{border-top:0}.id{font:600 13px ui-monospace,Menlo,monospace;color:var(--mut);margin-right:6px}
.sub{font-size:13px;color:var(--mut)}td>b+br+.sub{display:inline-block;min-width:15em}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.stat b{display:block;font-size:22px}
.indent{margin-left:18px;border-left:2px solid var(--line);padding-left:14px}footer{margin-top:40px;font-size:13px;color:var(--mut)}
`;

function pveTree(docs) {
  const byParent = new Map();
  for (const d of docs) byParent.set(d.parent || '', [...(byParent.get(d.parent || '') || []), d]);
  const out = [];
  const walk = (parent, depth) => {
    for (const d of byParent.get(parent) || []) { out.push({ doc: d, depth }); walk(d.id, depth + 1); }
  };
  walk('', 0);
  return out;
}

export function renderReport(h) {
  const ws = h.workspace() || { name: 'Harness' };
  const stop = h.stopState();
  const approvals = h.approvals.list({ status: 'pending' });
  const agents = h.agents();
  const trace = h.pve.trace();
  const gapsOf = new Map(trace.items.map(i => [i.ref, i.gaps]));
  const experiments = h.store.all('experiment');
  const rounds = h.meeting.all();
  const toScore = h.meeting.toScore();
  const toTry = h.made.list({ status: 'trying' }), sides = h.tries.list({ open: true }), room = h.tries.room(), toFind = h.toFindOut(), first = h.made.beachNow(), again = !!first && first.again;
  const findings = h.understand.findings();
  const analyses = h.store.all('analysis');
  const events = h.store.events({ limit: 40 });
  const team = h.meeting.teamRecord();
  const level = h.autonomy.team();
  const seats = h.teamSeats();
  const m = h.data.money({ days: 28 });
  const sources = h.data.sources();
  const growth = h.growth.list().map(g => h.growth.view(g)).reverse();
  const channels = h.growth.channels();
  const cur = m.currency;
  const parts = [];

  parts.push(`<header><p class="eyebrow">Harness · the owner's view</p><h1>${esc(ws.name)}</h1>
  <p class="mut">Generated ${when(h.now())} UTC. ${agents.length} agents · ${h.pve.all().length} PvEs · ${experiments.length} experiments · ${rounds.length} meetings.</p>
  ${stop.on ? `<div class="banner">Stopped since ${when(stop.at)}: ${esc(stop.reason)}. Nothing launches or spends until you run <code>harness resume</code>.</div>` : ''}
  <div class="grid">
    <div class="card stat"><b>${m.measured ? money(m.profit, cur) : 'Unknown'}</b><span class="mut">profit, last ${m.days} days</span></div>
    <div class="card stat"><b>${approvals.length + toTry.length + sides.length + (again ? 1 : 0) + (toFind ? 1 : 0) + toScore.length}</b><span class="mut">waiting for you</span></div>
    <div class="card stat"><b>${level.level} · ${esc(level.name)}</b><span class="mut">the team's level</span></div>
    <div class="card stat"><b>${experiments.filter(e => e.status === 'running').length}</b><span class="mut">experiments running</span></div>
    <div class="card stat"><b>${trace.gaps.length}</b><span class="mut">PvE items with gaps</span></div>
    <div class="card stat"><b>${team.resolved ? `${team.round2BeatRound1} of ${team.resolved}` : '–'}</b><span class="mut">forecasts where talking helped</span></div>
  </div></header>`);

  parts.push(`<section><h2>Profit</h2><div class="card">
    ${m.measured
    ? `<p><b>${money(m.profit, cur)}</b> profit from ${esc(m.from)} to ${esc(m.to)}: ${money(m.in, cur)} in, ${money(m.out, cur)} out.</p>${m.note ? `<p>${badge('not up to date', 'amber')}${esc(m.note)}</p>` : ''}`
    : `<p><b>Unknown.</b> ${esc(m.note)}</p>`}
    <div class="scroll"><table><thead><tr><th>Week</th><th>Profit</th><th>In</th><th>Out</th></tr></thead><tbody>
    ${m.weeks.map(w => `<tr><td class="n">${esc(w.from.slice(5))} – ${esc(w.to.slice(5))}</td><td class="n"><b>${money(w.profit, cur, 0)}</b></td><td class="n">${money(w.in, cur, 0)}</td><td class="n">${money(w.out, cur, 0)}</td></tr>`).join('')}</tbody></table></div>
    ${m.byMetric.length ? `<p class="sub">By kind: ${m.byMetric.map(x => `${esc(x.metric)} ${money(x.total, cur)}`).join(' · ')}</p>` : ''}
    <p class="sub">Only real-world data counts: money and counts from the sources below. Agents read it; nobody reports results by hand.</p></div>
    <div class="card scroll"><table><thead><tr><th>Source</th><th>Kind</th><th>Provides</th><th>Rows</th><th>Last import</th></tr></thead><tbody>
    ${sources.map(s => `<tr><td><b>${esc(s.id)}</b></td><td>${esc(s.kind)}</td><td>${s.provides.map(esc).join(', ')}</td><td class="n">${s.rows.toLocaleString('en-US')}</td>
      <td class="n">${s.lastImport ? when(s.lastImport) : 'never'} ${s.status !== 'active' ? badge('off') : s.fresh ? badge('up to date', 'green') : badge('not up to date', 'amber')}</td></tr>`).join('')
      || '<tr><td colspan="5" class="mut">No sources yet. Connect one: <code>harness source add stripe --kind payments --provides payment,refund</code></td></tr>'}</tbody></table></div></section>`);

  const live = g => ['flagged', 'researched', 'funded'].includes(g.status);
  const shown = [...growth.filter(live), ...growth.filter(g => !live(g)).slice(0, 3)];
  parts.push(`<section><h2>Organic growth</h2>${shown.map(g => {
    const metrics = Object.values(g.metrics).map(x => `${esc(x.counts)} ${Math.round(x.recent).toLocaleString('en-US')} a week, ${x.growth == null ? 'from none' : `up ${Math.round(x.growth * 100)}% from ${Math.round(x.usual).toLocaleString('en-US')}`}${x.latest != null ? ` (latest ${Math.round(x.latest).toLocaleString('en-US')})` : ''}`).join(' · ');
    const fund = g.fund && g.status === 'funded'
      ? `<p><b>${money(g.fund.perDay, cur)} a day</b> set aside, ${money(g.leftToday, cur)} left today. Extra profit ${g.fund.extra.map(x => money(x, cur, 0)).join(' and ')} in the last two weeks; ${Math.round(g.fund.reinvest * 100)}% goes back in.</p>${g.fund.capped ? `<p>${badge('capped', 'amber')}${esc(g.fund.note)}</p>` : ''}`
      : '';
    return `<div class="card"><p>${badge(g.status, STATE[g.status])}<b>${esc(g.channel)}</b> <span class="id">${esc(g.id)}</span></p>
      <p>${metrics}</p>${g.vias.length ? `<p class="sub">Where from: ${g.vias.map(v => `${esc(v.via)} +${Math.round(v.rise).toLocaleString('en-US')} a week`).join(' · ')}</p>` : ''}
      <p class="sub">Flagged ${when(g.flaggedAt)} · ${g.research ? `researched in ${esc(g.research)} by ${esc(who(g.researchedBy))}` : `research: ${esc(g.finding)}, not answered yet`}</p>
      ${fund}<p class="sub">${esc(g.next)}</p></div>`;
  }).join('') || `<p class="mut">${channels.length ? 'Nothing flagged. Each organic channel’s last two weeks are compared with the six before them, once a week.' : 'No rows with a channel yet. Add channel (and via) to your analytics and payment rows to have organic growth watched.'}</p>`}
    ${channels.length ? `<div class="card scroll"><table><thead><tr><th>Channel</th><th>Counts as</th><th>Rows</th></tr></thead><tbody>
    ${channels.map(c => `<tr><td>${esc(c.channel)}</td><td>${c.kind === 'unknown' ? badge('no class yet', 'amber') : esc(c.kind)}${c.setBy === OWNER ? ' <span class="sub">(set by you)</span>' : ''}</td><td class="n">${c.rows.toLocaleString('en-US')}</td></tr>`).join('')}</tbody></table>
    <p class="sub">Only organic channels are watched, and you decide which: <code>harness channel &lt;name&gt; organic|paid</code>. A flag needs research before money moves. Then ${Math.round(h.policy().reinvest * 100)}% of the extra profit goes back into the channel, once it stands out from the usual swing two weeks running, within ${Math.round(h.policy().growthShare * 100)}% of the business budget.</p></div>` : ''}</section>`);

  const sheetTable = rows => `<table class="sheet"><tbody>${rows.filter(([, text]) => text).map(([what, text]) => `<tr><th>${esc(what)}</th><td>${esc(text)}</td></tr>`).join('')}</tbody></table>`;
  /* What you believe about the problem and most people don't: how far anybody knows it, how to find out the rest, and who
     sees it too. Under it what turned out not to be so. */
  const edge = h.edge.now(), says = edge ? null : h.made.list({ status: 'trying' }).find(m => m.sheet && m.sheet.belief), over = h.edge.had().filter(x => !edge || !sameBelief(x, edge));
  if (h.pve.root()) {
    const s = edge && h.edge.standing(edge, edge.from), SET = '<code>harness edge set --most "…" --instead "…"</code>';
    parts.push(`<section><h2>What others don’t see</h2><div class="card">${edge ? `<p>${badge(cornerName(edge) || (edge.left.length > 1 ? 'nobody knows yet' : 'half of it is known'), { edge: 'green', shared: 'grey', '': 'amber' }[edge.corner] || 'red')}${s.known === `${cornerName(edge)}.` ? '' : `<b>${esc(s.known)}</b>`}</p>${s.source ? `<p class="sub">${esc(s.source)}</p>` : ''}
    ${sheetTable(s.lines.map(([what, text]) => [what, cap(text)]))}${s.luck ? `<p class="sub">${esc(s.luck)}</p>` : ''}${s.next ? `<p>${esc(s.next)}</p>` : ''}
    ${s.find.map(f => `<p class="sub">${esc(f.ask)} <code>${esc(f.command)}</code></p>`).join('')}${s.shows ? `<p class="sub">${esc(s.shows)}</p>` : ''}
    ${s.say ? `<h4>Who sees it too</h4>${edge.said.length ? `<ul>${edge.said.map(x => `<li>“${esc(x.text)}”</li>`).join('')}</ul>` : ''}<p class="sub">They felt it already, and thought nobody else did. They come for what you say about it, and tell others who feel the same. That they agree with you doesn’t show that you are right: only what people do does. Write down their words: <code>${esc(s.say)}</code></p>` : ''}
    <p class="sub">${edge.corner && edge.corner !== 'edge' ? `Something else they get wrong: ${SET}. ` : ''}How it works: <code>harness edge</code></p>`
      : `<p>${h.edge.asks() ? 'Nobody wrote down yet what most people get wrong about this problem.' : `The plan doesn’t say it.${says ? ` “${esc(says.title)}” does, and its first test shows who is right.` : ''}`}</p><p class="sub">${esc(BLIND_SPOT)} If you are right and they aren’t, you can make something nobody else makes. Say it with ${SET}. How it works: <code>harness edge</code></p>`}
    ${over.length ? `<details><summary class="sub">What turned out not to be so</summary><ul>${over.map(x => `<li>${esc(edgeText(x, { you: true }))}</li>`).join('')}</ul></details>` : ''}</div></section>`);
  }

  /* The small group the team captures now: what happens there and what is still to come, the ones before it, the one
     that may come next, and where it goes in the end. */
  const count = first ? fillIn(first.id, first.group.n) : '';
  /* What they need, next to what the business gives them, and what to ask them first, until they are captured. */
  const needTable = ({ id, won, group: g }) => {
    const rows = needRows(g.need), ask = won ? null : askFirst(g.need);
    return `${rows.length ? `<div class="scroll"><table><thead><tr><th>What they need</th><th></th><th>What you give them</th><th>How you know it</th></tr></thead><tbody>${rows.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.what)}</td><td>${x.kind === 'job' || x.known === 'wrong' ? '–' : esc(x.answer || (x.open ? 'Nothing yet: it has to come from what the team makes next' : 'Left alone for now'))}</td><td>${badge(NEED_KNOWN[x.known], { guess: 'grey', wrong: 'red' }[x.known] || 'green')}${x.said ? `<div class="sub">“${esc(x.said)}”</div>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
    ${ask ? `<p class="sub">Ask them this first about what they need: “${esc(ask.ask)}” ${esc(ask.dig)} Then: <code>harness made needs ${esc(id)} ${g.n + 1} ${ask.side} heard --said "…"${ask.what ? '' : ' --what "…"'}</code></p>` : ''}`;
  };
  const looks = `<ul>${Object.entries(COURSE).filter(([, c]) => c.ask).map(([k, c]) => `<li><code>--${k}</code> ${esc(c.ask)}</li>`).join('')}</ul>`;
  if (first) {
    const RING = { won: ['captured', 'green'], now: ['now', 'blue'], next: ['next', 'grey'] }, [says, todo] = saysOf(first, { you: true });
    const IS = { yes: 'green', some: 'amber', no: 'grey', '': 'grey' };
    parts.push(`<section><h2>Your beachhead</h2><div class="card"><p>${badge(...(first.won ? RING.won : RING.now))}<b>${esc(first.group.name)}</b> <span class="id">${esc(first.id)}</span></p>
    <p>${esc(first.group.size === null ? '' : `${sentence(cap(sizeText(first.group.size)))} `)}${first.group.same ? `${esc(sentence(`They all need this: ${low(first.group.same)}`))} ` : ''}${esc(sentence(farText(first, cur)))}</p><p><b>${esc(says)}.</b> ${esc(sentence(todo))}</p>
    ${needTable(first)}
    ${first.won ? '' : `<div class="scroll"><table><thead><tr><th>On the way to all of it</th><th>What happens there</th><th></th></tr></thead><tbody>${first.course.map(x => `<tr><td>${esc(STRETCHES[x.of])}</td><td>${esc(courseName(x, true))}</td><td>${badge(isText(x, first.profit), IS[x.is])}</td></tr>`).join('')}</tbody></table></div>`}
    <div class="scroll"><table><thead><tr><th></th><th>Group</th><th>People</th><th>Pay</th></tr></thead><tbody>${h.made.rings().map(r => `<tr><td>${badge(...RING[r.state])}</td><td>${esc(r.name)}</td><td class="n">${r.size == null ? '–' : r.size.toLocaleString('en-US')}</td><td class="n">${r.state === 'next' ? '–' : r.paid.toLocaleString('en-US')}</td></tr>`).join('')}</tbody></table></div>
    ${roadText(first) ? `<p>${esc(sentence(roadText(first, { you: true })))}</p>` : ''}
    <p class="sub">What people do decides who comes first, and when it is time for the next group. Fill it in once a week: <code>${esc(count)}</code>. ${first.won ? '' : `To make the group smaller, until they all need the same: <code>harness made narrow ${esc(first.id)} --name "…" --need "…"</code>. `}Another group: <code>harness made pick ${esc(first.id)} &lt;group&gt;</code></p></div></section>`);
  }

  /* What the team made, to read in full. */
  const points = (head, lines) => `<h4>${head}</h4><ul>${lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`;
  /* A pit stop: the advice with its changes, what was decided, and the facts it rests on. */
  const pitText = m => {
    const f = h.pitstop.lines(m.facts), d = m.decision;
    return `<p><b>The team advises to ${esc(ADVICE_ON[m.review.advice])}.</b>${d ? ` ${d.by === OWNER ? 'You' : 'The team'} decided to ${esc(ADVICE_ON[d.what])}${d.own ? ', in your own words' : d.what === 'change' && d.changes.length < m.review.changes.length ? `, with ${d.changes.length} of the ${m.review.changes.length} changes` : ''}.${d.note ? ` You wrote: ${esc(d.note)}` : ''}` : ''}</p>
      ${m.review.changes.length ? `<ol>${m.review.changes.map(c => `<li>${esc(c.text)}<div class="sub">Why: ${esc(c.why)}</div></li>`).join('')}</ol>` : ''}
      <details><summary class="sub">The facts, as they were on ${when(m.facts.at)}</summary>${points('The business', f.project)}${points('The PvE next to the numbers', f.innovation)}${points('The team', f.team)}</details>`;
  };
  /* A business model: its sums, what it rests on, and for the one in use what people really paid. */
  const modelTable = m => sheetTable([...modelLines(m, cur, { you: true }), ...(m.status === 'in_use' ? [['Really paid', reallyText(m.model, h.data.payers(), cur)]] : [])]);
  /* What was taken apart: what it comes down to, its nine parts, each with what happens without it and how anyone
     knows, and the pages where it was found. */
  const takenText = m => `${sheetTable(apartLines(m, { you: true }))}${partsOf(m, { you: true }).map(x => `<h4>${esc(x.name)}</h4><p>${esc(x.text)} <span class="sub">${esc(x.sure)}.</span></p>${x.holds ? `<p class="sub">${esc(withoutText(x))}</p>` : ''}`).join('')}
    ${m.apart.facts.length ? `<h4>Where it was found</h4><ul>${pagesOf(m.apart).map(x => `<li><a href="${esc(x.url)}" rel="noopener noreferrer nofollow">${esc(x.name)}</a>${x.on ? ` <span class="sub">${esc(x.on)}</span>` : ''}</li>`).join('')}</ul>` : ''}`;
  /* The small groups side by side: what counts, and each group with how it hangs and what there is to know about it. */
  const groupsText = m => `${sheetTable(beachLines(m, cur, h.now(), { you: true, groups: false }))}${standingOf(m).map(g => `<details><summary><b>${g.n + 1}. ${esc(g.name)}</b>. ${esc(hangText(g, m.beach.measure, { you: true }))}</summary>${sheetTable([...groupLines(g, { you: true }), ['They said', g.counts.note && `“${g.counts.note}”`]])}</details>`).join('')}`;
  const madeText = id => `<div class="made">${h.made.get(id).apart ? takenText(h.made.get(id)) : `${h.made.get(id).review ? pitText(h.made.get(id)) : ''}${h.made.get(id).sheet ? sheetTable(sheetLines(h.made.get(id), cur, { you: true })) : ''}${h.made.get(id).model ? modelTable(h.made.get(id)) : ''}${h.made.get(id).beach ? groupsText(h.made.get(id)) : ''}${h.made.get(id).parts.map((p, i, all) => `${all.length > 1 ? `<h4>${esc(p.name)}</h4>` : ''}<p>${esc(p.text)}</p>`).join('')}`}</div>`;
  /* What can be lost with something, by the four questions, and what happens when it goes wrong. */
  const stakeTable = (s, why) => `<table class="sheet"><tbody>${stakesRows(s, why, cur, { you: true }).map(([what, text, small]) => `<tr><th>${esc(what)}</th><td>${esc(text)}${small ? '' : ` ${badge('much', 'amber')}`}</td></tr>`).join('')}<tr><th>When it goes wrong</th><td>${esc(cap(sentence(s.worst)))}</td></tr></tbody></table>`;
  /* What waits for you because much can be lost with it. */
  const lossOf = a => {
    const x = a.type === 'made' ? h.made.get(a.subject) : a.type === 'spend' ? h.spend.get(a.subject) : a.type === 'launch' ? h.experiments.get(a.subject) : null;
    return x && x.why && x.stakes ? stakeTable(x.stakes, x.why) : '';
  };
  /* One of the versions side by side, in full. */
  const versionText = ({ draft: d, why }) => `<div class="made">${d.sheet ? sheetTable(sheetLines(d, cur, { you: true })) : ''}${d.amount ? `<p>${esc(cash(d.amount, cur))}, for ${esc(sentence(low(d.purpose)))}</p>` : ''}${(d.parts || []).map((p, i, all) => `${all.length > 1 ? `<h4>${esc(p.name)}</h4>` : ''}<p>${esc(p.text)}</p>`).join('')}${d.stakes ? `<h4>What can be lost with it</h4>${stakeTable(d.stakes, why)}` : ''}</div>`;
  /* Versions that real people see now: what each says, what people did, what is held back, and what to fill in. */
  const sideCard = t => {
    const T = h.tries, { go } = t, was = t.goes.at(-1), cmd = `harness try ${t.id}`, [, example, what] = FILL[t.how], first = go.again && was;
    const ids = [...(t.now && t.how === 'count' ? ['now'] : []), ...go.ids], of = id => (id === 'now' ? { title: t.now.title, draft: { parts: t.now.parts } } : { title: T.title(t, id), ...T.version(t, id) });
    const row = id => {
      const { title, draft: { stakes: s } } = of(id), before = first && ((was.did || {})[id] || null);
      return `<tr><td class="n"><b>${esc(id)}</b></td><td>“${esc(title)}”${id === 'now' ? '<div class="sub">What you use now</div>' : ''}${before ? `<div class="sub">The first time: ${esc(T.didText(t, before, { bare: true }))}</div>` : ''}</td><td>${esc(T.didText(t, (go.did || {})[id]))}</td><td>${s ? esc([s.money ? cash(s.money, cur) : '', s.hours ? hoursText(s.hours) : ''].filter(Boolean).join(' and ') || 'nothing') : '–'}</td></tr>`;
    };
    return `<div class="card"><p>${badge('to fill in', 'amber')}<b>${esc(t.name || MONEY_OUT)}</b> <span class="id">${esc(t.id)}</span></p><p>${esc(T.says(t, { you: true }))}</p>
    ${was && !go.again ? `<p class="sub">Before these: ${esc(T.whyText(was.why, { you: true }))}</p>` : ''}${[...howTo(t), ...measures(t)].map(x => `<p class="sub">${esc(x)}</p>`).join('')}
    <div class="scroll"><table><thead><tr><th></th><th>${{ count: 'Version', measure: 'Idea', money: 'Money for' }[t.how]}</th><th>${esc(cap(what))}</th><th>Can cost at most</th></tr></thead><tbody>${ids.map(row).join('')}</tbody></table></div>
    ${ids.map(id => `<details><summary class="sub"><span class="id">${esc(id)}</span>“${esc(of(id).title)}”, in full</summary>${versionText(of(id))}</details>`).join('')}
    ${T.waiting(t).length ? `<p class="sub">${plural(T.waiting(t).length, 'more version')} wait until these are done.</p>` : ''}
    ${t.held.length ? `<p class="sub">Held back, because much can be lost:</p><ul>${t.held.map(v => `<li>“${esc(T.title(t, v.id))}”: ${esc(whyText(v.why || [], cur, { you: true }).join(' '))}${go.again ? '' : ` <span class="sub">${t.kind === 'spend' ? 'Spend it' : 'Show it to people'} anyway: <code>${esc(cmd)} let ${esc(v.id)}</code>. When it goes wrong, that is your loss.</span>`}</li>`).join('')}</ul>` : ''}
    <p class="sub">Fill in ${esc(what)}: <code>${esc(cmd)} ${esc(go.ids[0])} ${esc(example)}</code>. All of it filled in? Then ${esc(what)} decides: <code>${esc(cmd)} done</code></p></div>`;
  };
  parts.push(`<section><h2>Waiting for you</h2>${approvals.map(a => `<div class="card">
    <p>${badge(a.type.replace('_', ' '), 'amber')}<b>${esc(a.summary)}</b></p>
    <p class="sub">Asked by ${esc(a.requestedBy)}, ${when(a.createdAt)}</p>
    ${a.type === 'made' && h.made.get(a.subject).review ? '' : `<ul>${a.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>`}${lossOf(a)}${a.type === 'made' ? madeText(a.subject) : ''}
    <p class="sub">${a.type === 'made' && h.made.get(a.subject).review ? `<code>harness made decide ${esc(a.subject)} go_on|change|stop</code>, or have the team look again: <code>harness reject ${esc(a.id)} --note "…"</code>`
    : `<code>harness approve ${esc(a.id)}</code> or <code>harness reject ${esc(a.id)} --note "…"</code>`}</p></div>`).join('')}
    ${sides.map(sideCard).join('')}
    ${toTry.filter(m => m.beach).map(m => `<div class="card"><p>${badge('to ask', 'amber')}<b>${esc(m.title)}</b> <span class="id">${esc(m.id)}</span></p>
    <p class="sub">${esc(yardText(m.beach.measure, m.beach.groups.length === 1))}.</p>${madeText(m.id)}
    <p class="sub">First ask each of them how it goes now, and only then for that step. What to ask, and where to fill in what they said: <code>harness made needs ${esc(m.id)} &lt;group&gt;</code></p>
    <p class="sub">When you have asked them: <code>harness made asked ${esc(m.id)} &lt;group&gt; --asked &lt;number&gt; --yes &lt;number&gt; --paid &lt;number&gt;</code>, or start with one of them right away: <code>harness made pick ${esc(m.id)} &lt;group&gt;</code></p></div>`).join('')}
    ${again ? `<div class="card"><p>${badge('to fill in', 'amber')}<b>What do you see “${esc(first.group.name)}” do now?</b> <span class="id">${esc(first.id)}</span></p>
    <p class="sub">It is a week since you filled this in. Each of these is yes, some or no, and the numbers are totals from the start:</p>${looks}<p class="sub"><code>${esc(count)}</code></p></div>` : ''}
    ${toTry.filter(m => !m.beach).map(m => `<div class="card"><p>${badge('to try once', 'amber')}<b>${esc(m.title)}</b> <span class="id">${esc(m.id)}</span></p>
    <p class="sub">Measure ${esc(m.sheet.measure.what)}, before and after. It has to go ${esc(ruleText(m.sheet.measure))}, or the team drops the idea and looks further.</p>${madeText(m.id)}
    <p class="sub"><code>harness made tried ${esc(m.id)} --before &lt;number&gt; --after &lt;number&gt;</code>, or go on without the test: <code>harness made skip ${esc(m.id)}</code></p>
    <p class="sub">Ask the people who need it: “${esc(VALUE.ask)}” Then: <code>harness made worth ${esc(m.id)} heard --source "…"</code></p></div>`).join('')}
    ${toFind ? `<div class="card"><p>${badge('to find out', 'amber')}<b>${esc(toFind.text)}</b> <span class="id">${esc(toFind.made)}</span></p>
    <p class="sub">The business model “${esc(toFind.title)}” rests on this, and nobody knows yet whether it is true. ${esc(toFind.find)}</p>
    <p class="sub"><code>harness made learned ${esc(toFind.made)} ${toFind.n} heard|seen|wrong --source "…"</code></p></div>` : ''}
    ${toScore.map(r => `<div class="card"><p>${badge('to score', 'amber')}<b>${esc(r.question)}</b> <span class="id">${esc(r.id)}</span></p>
    <p class="sub">${r.decision ? `The team went ahead at ${r.decision.chance}%${r.decision.work ? `: ${esc(r.decision.work.kind)} ${esc(r.decision.work.id)}` : ''}. ` : ''}No test answers this forecast, so you score it when you know: it builds the team's record.</p>
    <p class="sub"><code>harness resolve ${esc(r.id)} yes|no</code></p></div>`).join('')}
    ${approvals.length || toTry.length || sides.length || again || toFind || toScore.length ? '' : '<p class="mut">Nothing. The agents are working within what they may do alone.</p>'}</section>`);

  /* What can be lost says who decides: what the owner can miss, and what became of everything real people decided. */
  const ended = [
    ...h.tries.list({ open: false }).map(t => ({ at: t.end.at, id: t.id, name: t.name || MONEY_OUT, round: t.round, text: h.tries.says(t, { you: true }), rows: h.tries.rows(t).flatMap(r => [`“${r.title}”: ${r.text}`, ...r.saw.map(x => `Nobody was looking for this: ${sentence(x)}`)]) })),
    ...h.experiments.quick({ ended: true }).map(e => ({ at: e.result ? e.result.decidedAt : e.stop.at, id: e.id, name: e.title, round: e.quick.round, text: e.result ? e.result.summary : `${e.stop.by === OWNER ? 'You stopped it' : 'It was stopped'}: ${sentence(e.stop.reason)}`, rows: [] })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const triedItem = x => {
    const taught = (h.store.get('round', x.round) || {}).taught || [];
    return `<div class="item"><p><b>${esc(x.name)}</b> <span class="id">${esc(x.id)}</span> <span class="sub">${esc(x.at.slice(0, 10))}</span></p><p>${esc(x.text)}</p>${x.rows.length || taught.length ? `<details><summary class="sub">${esc(and([x.rows.length ? 'every version' : '', taught.length ? 'what it taught the team' : ''].filter(Boolean)).replace(/^./, c => c.toUpperCase()))}</summary>${x.rows.length ? `<ul>${x.rows.map(r => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}${taught.length ? `${x.rows.length ? '<p class="sub">What it taught the team</p>' : ''}<ul>${taught.map(r => `<li>${esc(sentence(r.text))}</li>`).join('')}</ul>` : ''}</details>` : ''}</div>`;
  };
  const record = h.tries.record();
  if (h.pve.root()) parts.push(`<section><h2>What can be lost</h2><div class="card">
    ${room ? `<p>${esc(roomText(room, cur, { you: true }))}</p>
    <p class="sub">With little to lose the team shows several versions to real people, side by side, and what these people do decides. With much to lose the team looks for something smaller first, and you decide. When you can miss more or less: <code>harness stakes &lt;amount&gt; --hours &lt;a week&gt;</code>. How it works: <code>harness stakes</code>.</p>`
    : `<p>You haven’t said yet what you can afford to lose on trying things out, so everything is decided beforehand.</p><p class="sub">Say it with <code>harness stakes &lt;amount&gt; --hours &lt;a week&gt;</code>. 0 is a fine amount: then only what is free is tried. From then on real people decide where little can be lost, and you decide where much can. Until then everything goes on as it does now.</p>`}
    ${record ? `<p>${esc(recordText({ ...record, total: null }, cur, { you: true }))}</p>` : ''}</div>
    ${ended.length ? `<div class="card">${ended.slice(0, TRIED_SHOWN).map(triedItem).join('')}${ended.length > TRIED_SHOWN ? `<p class="sub">And ${ended.length - TRIED_SHOWN} before these.</p>` : ''}</div>` : ''}</section>`);

  const flow = h.workflow.view(OWNER);
  const stay = h.made.inUse().filter(x => !h.workflow.has(x.step));
  /* A step has one version in use, except the one that takes businesses apart: the team learns from several. */
  const more = s => h.made.apart().filter(x => x.step === s.step && x.id !== s.made.id);
  parts.push(`<section><h2>The workflow</h2><div class="card"><p><b>${esc(flow.name)}</b></p>
    ${flow.steps.map(s => {
      const how = s.parts ? [s.repeat, s.waitsForOwner ? 'waits for your yes' : null, s.customersReadIt ? 'customers read it' : null].filter(Boolean).join(', ') : '';
      return `<div class="item"><p>${badge(...stepOf(s))}<b>${esc(s.name)}</b> <span class="id">${esc(s.step)}</span></p>
      <p class="sub">${esc(s.what)}${how ? ` ${esc(how[0].toUpperCase() + how.slice(1))}.` : ''}${s.decides ? ` ${esc(s.decides)}.` : ''}</p>${s.takesApart ? `<p class="sub">It takes apart: ${esc(s.takesApart)}</p>` : ''}${s.ownerSays ? `<p class="sub">You told the team: ${esc(s.ownerSays)}</p>` : ''}
      ${s.made ? `<details><summary class="sub"><span class="id">${esc(s.made.id)}</span>“${esc(s.made.title)}”, ${esc(madeOf(s))}</summary>${madeText(s.made.id)}</details>${more(s).map(x => `<details><summary class="sub"><span class="id">${esc(x.id)}</span>“${esc(x.title)}”, about ${esc(subjectName(x.apart.of, { you: true }))}, in use too</summary>${madeText(x.id)}</details>`).join('')}` : ''}</div>`;
    }).join('')}
    <p class="sub" style="margin-top:12px"><b>Next.</b> ${esc(flow.next)}</p>
    ${stay.length ? `<p class="sub">Still in use, from steps that are out of the workflow: ${stay.map(x => `“${esc(x.title)}” (<code>harness made ${esc(x.id)}</code>)`).join(', ')}.</p>` : ''}
    <p class="sub">Plug steps in, take them out and move them with <code>harness workflow</code>. The plan always comes first, the team decides in meetings, and only real numbers decide a test, whatever the steps are.</p></div></section>`);

  const can = [room ? `try with real people what has little to lose${room.most ? `, at most ${cash(room.most, cur)} at a time` : ', as long as it costs nothing'}` : null, level.limits.dailySpend && !room ? `spend up to ${money(level.limits.dailySpend, level.limits.currency)} a day` : null,
    level.limits.launchAlone && !room ? 'launch tests' : null, level.limits.changePvesBelowBusinessAlone ? 'add to and tighten PvEs below the business one' : null].filter(Boolean);
  parts.push(`<section><h2>Project documents</h2><div class="card scroll"><table><thead><tr><th>Phase</th><th>Document</th><th>About</th><th>Date</th></tr></thead><tbody>
    ${h.documents.phases('en').flatMap(p => p.kinds.map(k => {
    const newest = k.docs.slice(-3).reverse(), older = k.docs.length - newest.length;
    return `<tr><td>${p.n} ${esc(p.name)}</td><td${newest.length ? '' : ' class="mut"'}><b>${esc(k.name)}</b>${older ? `<div class="sub">and ${older} before ${newest.length > 1 ? 'these' : 'this'}</div>` : ''}</td>${newest.length
      ? `<td>${newest.map(d => `<div>${esc(d.title)}${d.version > 1 ? `, version ${d.version}` : ''} <span class="id">${esc(d.id)}</span>${d.about ? `<div class="sub">${esc(d.about)}</div>` : ''}</div>`).join('')}</td><td class="n">${newest.map(d => `<div>${esc(d.day)}</div>${d.about ? '<div class="sub">&nbsp;</div>' : ''}`).join('')}</td>`
      : `<td class="mut" colspan="2">${k.off ? 'You don’t want this one' : `Comes ${esc(k.when)}`}</td>`}</tr>`;
  })).join('')}</tbody></table>
    <p class="sub" style="margin-top:12px">The harness makes each one by itself at its milestone. Read one with <code>harness docs &lt;id&gt;</code>, or save it as a Word file: <code>harness docs save &lt;id&gt;</code>.</p></div></section>`);

  parts.push(`<section><h2>The team</h2><div class="card">
    <p>${badge(`${level.level} · ${level.name}`, ['grey', 'blue', 'green', 'green'][level.level] || 'green')}${level.cappedByOwner ? badge(`capped by you; earned ${level.earned}`, 'amber') : ''}<b>${can.length ? `Alone, the team may ${esc(and(can))}.` : 'Everything the team does waits for you.'}</b></p>
    <p class="sub">No agent owns a piece of work: the team decides everything in meetings and earns its level from its answers. ${team.resolved} scored · Brier ${num(team.brier)} · skill ${num(team.skill, 2)} · proven ${level.provenSkill == null || !Number.isFinite(level.provenSkill) ? '–' : num(level.provenSkill, 2)} · round 2 beat round 1 in ${team.round2BeatRound1} of ${team.resolved}.</p>
    ${level.next ? `<p class="sub">Next: level ${level.next.level}, ${esc(level.next.name)}, needs ${esc(level.next.needs)}.</p>` : ''}
    <p class="sub">Cap it with <code>harness cap &lt;level|none&gt;</code>. Some things always wait for you, whatever the level.</p>
    <p class="sub"><b>${plural(seats.seats, 'seat')}.</b> ${esc(seats.why)}${seats.waiting.length ? ` Waiting for a seat: ${esc(and(seats.waiting))}.` : ''}${seats.seats > seats.active.length ? ` ${plural(seats.seats - seats.active.length, 'seat')} free: <code>harness agent add &lt;id&gt;</code>.` : ''} Change how much budget pays for an agent with <code>harness policy set team</code>.</p></div>
    <div class="card scroll"><table><thead><tr><th>Agent</th><th>Model</th><th>Scored</th><th>Brier, sealed</th><th>Skill</th><th>Skill after reveal</th></tr></thead><tbody>
    ${agents.map(a => {
      if (a.status !== 'active') return `<tr><td>${agentName(a)}</td><td>${esc(a.model)}</td><td colspan="4">${a.status === 'waiting' ? badge('waiting for a seat', 'amber') : badge('suspended', 'red')}</td></tr>`;
      const r = h.meeting.record(a.id);
      return `<tr><td>${agentName(a)}</td><td>${esc(a.model)}</td><td class="n">${r.resolved}</td><td class="n">${num(r.brier)}</td><td class="n">${num(r.skill, 2)}</td><td class="n">${num(r.skillAfterReveal, 2)}</td></tr>`;
    }).join('')}</tbody></table>
    <p class="sub">Each agent's own record, from its sealed round 1 estimates, so copying the group after the reveal earns nothing. It gates nothing: the team's answers set the level. Brier: (probability − outcome)², averaged; 0 is perfect, 0.25 is always saying 50%. Skill: how much better than the best fixed guess, which always says how often such questions came true; 0 is no better, below 0 is worse. Proven: the skill with ${Math.round(h.policy().confidence * 100)}% confidence, which is what levels use.</p></div></section>`);

  const stands = new Map(h.pitstop.numbers().map(r => [r.ref, r]));
  const gapsOfWish = new Map(trace.wishes.map(w => [w.ref, w.gaps]));
  const settled = h.pve.root() ? h.pitstop.details() : [];
  parts.push(`<section><h2>Programme of requirements</h2>
    ${h.pve.root() ? `<p class="mut">What holds and which goals come closer is worked out from your own sources, over the last ${DAYS} days: <code>harness pve check</code>.</p>` : ''}${pveTree(h.pve.all()).map(({ doc, depth }) => {
    const wishes = wishesOf(doc).length ? `<p class="sub" style="margin-top:12px">What customers want</p>${doc.wishes.map(w => `<div class="item"><span class="id">${esc(w.id)}</span>${esc(w.text)}
      ${KNOWN_AS[w.known] ? badge(...KNOWN_AS[w.known]) : ''}${(gapsOfWish.get(`${doc.id}:${w.id}`) || []).map(g => badge(...GAP[g])).join('')}
      <div class="sub">${esc([MATTERS[w.importance], w.who, w.source].filter(Boolean).join(' · '))}</div></div>`).join('')}` : '';
    const items = (section, label) => doc[section].length ? `<p class="sub" style="margin-top:12px">${label}</p>${doc[section].map(it => {
      const gaps = gapsOf.get(`${doc.id}:${it.id}`) || [];
      const stand = stands.get(`${doc.id}:${it.id}`);
      return `<div class="item"><span class="id">${esc(it.id)}</span>${esc(it.text)} ${badge(...STAND[stand.state])}${gaps.map(g => badge(...GAP[g])).join('')}
        ${it.check ? `<div class="sub">Check: ${esc(it.check)}</div>` : ''}${it.metric ? `<div class="sub">Metric: <code>${esc(formatMetric(it.metric))}</code></div>` : ''}${it.ui ? `<div class="sub">UI kit: <code>${esc(formatKit(it.ui))}</code></div>` : ''}
        <div class="sub">${esc(cap(sentence(seenText(stand, cur))))}</div>${it.from ? `<div class="sub">Asked for by ${esc(askedBy(it.from))}</div>` : ''}${it.serves ? `<div class="sub">Serves ${it.serves.map(esc).join(', ')}</div>` : ''}</div>`;
    }).join('')}` : '';
    return `<div class="${depth ? 'indent' : ''}"><div class="card"><h3>${esc(doc.title)}</h3>
      <p class="sub"><code>${esc(doc.id)}</code> · ${esc(doc.kind)} · version ${doc.version}${doc.parent ? ` · below <code>${esc(doc.parent)}</code>` : ''}</p>
      ${doc.problem ? `<p><b>The problem it solves.</b> ${esc(doc.problem)}</p>` : ''}${doc.belief ? `<p class="sub" style="margin-top:12px">What others don’t see</p>${sheetTable(beliefLines(doc.belief, { you: true }).map(([what, text]) => [what, cap(text)]))}` : ''}${wishes}
      ${items('requirements', 'Requirements (binding)')}${items('constraints', 'Constraints (binding)')}${items('preferences', 'Preferences (what to improve)')}</div></div>`;
  }).join('') || '<p class="mut">No PvE yet. Import one with <code>harness pve import file.md --id business</code>.</p>'}
    ${settled.length ? `<div class="card"><h3>Settled in detail</h3><p class="sub">What real people decided in a test, what customers read now, and the UI kit.</p><ul>${settled.map(d => `<li>${esc(detailLine(d))}</li>`).join('')}</ul></div>` : ''}</section>`);

  parts.push(`<section><h2>Experiments</h2>${experiments.length ? experiments.slice().reverse().map(e => {
    const v = h.experiments.view(OWNER, e.id);
    const guards = c => (!c.guardrailsOk ? badge('broken', 'red') : c.guardrails.some(g => g.ok === null) ? badge('not measured', 'amber') : badge('ok', 'green'));
    const profit = c => (c.profit ? `${perUnit(c.profit.perUnit, cur)} against ${perUnit(c.profit.control, cur)} ${c.profit.lower ? badge('lower', 'red') : badge('ok', 'green')}` : '–');
    const result = v.result ? `${v.result.comparisons ? `<div class="scroll"><table><thead><tr><th>Version</th><th>Rate</th><th>Control</th><th>Difference</th><th>95% interval</th><th>p</th><th>Guardrails</th><th>Profit per unit</th></tr></thead><tbody>
      ${v.result.comparisons.map(c => `<tr><td>${esc(c.version)}</td><td class="n">${c.rate}%</td><td class="n">${c.control}%</td><td class="n">${c.difference > 0 ? '+' : ''}${c.difference}</td>
      <td class="n">${c.interval[0]} to ${c.interval[1]}</td><td class="n">${c.pValue}</td><td>${guards(c)}</td><td class="n">${profit(c)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <p><b>${esc(v.result.summary)}</b></p>` : '';
    const day = v.sideBySide && v.sideBySide.day, sees = h.experiments.about(h.experiments.get(e.id));
    const progress = v.progress ? `${v.sideBySide && v.sideBySide.first ? `<p>${esc(v.sideBySide.first)}</p>` : ''}<p class="sub">${day ? `${h.experiments.over(h.experiments.get(e.id)) ? 'Its days are over. It ends as soon as the numbers of its last days are in.' : `Day ${day.n} of ${day.of}.`} People so far` : 'Progress'}: ${v.progress.map(p => `${esc(p.version)} ${p.units.toLocaleString('en-US')}${day ? '' : ` of ${p.planned.toLocaleString('en-US')}`}`).join(' · ')}. Interim numbers stay out of this page.${v.waitingForData ? ` The planned sample is reached; the decision waits for up-to-date data from ${v.waitingForData.map(esc).join(', ')}.` : ''}</p>` : '';
    return `<div class="card"><p>${badge(e.status.replace('_', ' '), STATE[e.status])}<b>${esc(e.title)}</b> <span class="id">${esc(e.id)}</span></p>
      <p class="sub">${esc(e.hypothesis)}</p>
      <p class="sub">Objective ${esc(v.objective.ref)} <code>${esc(v.objective.metric)}</code> · guardrails ${v.guardrails.map(g => `<code>${esc(g.metric)}</code>`).join(' ') || 'none'} ·
      ${v.sideBySide ? `a quick test: versions ${esc(and(v.sideBySide.versions))}${v.sideBySide.go > 1 ? ' once more, with other people' : ' side by side'}, at most ${plural(v.design.maxDays + (v.design.wait || 0), 'day')} each time` : `${v.design.perVersion.toLocaleString('en-US')} per version, ${esc(daysText(v.design))}`} · designed by ${esc(who(e.createdBy))}${v.meeting ? ` in ${esc(v.meeting.id)}` : ''} · launched by ${esc(e.launch ? who(e.launch.by) : '–')}</p>
      ${sees ? `<p>It shows who is right. Most people think “${esc(sees.most)}”, and ${sees.own ? 'you believe' : 'the idea says'} “${esc(sees.instead)}”. ${esc(ENDED.includes(e.status) ? sees.result : sees.rule)}</p>` : ''}
      ${v.advice ? `<p>${badge('advice', 'amber')}${esc(v.advice)}</p>` : ''}${v.stop ? `<p>${badge('stopped', 'red')}${esc(v.stop.reason)}</p>` : ''}${progress}${result}${v.stakes ? `<details><summary class="sub">What can be lost with it</summary>${stakeTable(v.stakes, e.why)}</details>` : ''}</div>`;
  }).join('') : '<p class="mut">None yet.</p>'}</section>`);

  const meetingCard = r => {
    const v = h.meeting.view(OWNER, r.id);
    const d = v.decision;
    const [label, tone] = v.state === 'void' ? [v.replaced ? 'replaced' : 'cancelled', 'grey']
      : v.state === 'resolved' ? [`scored: ${v.outcome}`, 'green']
        : v.state === 'closed' ? (d && d.tried && !d.failed ? (d.goes ? ['real people decided', 'green'] : ['nothing stood out', 'grey']) : d && d.goes && !d.failed ? ['went ahead', 'green'] : ['not going ahead', 'amber'])
          : v.state === 'answered' ? [d ? 'went ahead' : 'answered', d ? 'green' : 'blue']
            : [STAGES[v.state], 'blue'];
    const main = d ? d.item : v.answer ? Object.keys(v.answer)[0] : null;
    const facts = [
      v.work ? esc(v.work.what) : 'A forecast question',
      v.waitingOn ? `at ${esc(v.stage)}, waiting for ${esc(and(v.waitingOn) || 'nobody')}` : null,
      v.excused ? `went on without ${esc(and(v.excused))}` : null,
      v.work && v.progress.drafted + v.progress.passed ? `${plural(v.progress.drafted, 'draft')}${v.progress.passed ? `, ${v.progress.passed} passed` : ''}` : null,
      main && v.answer ? `the team: ${v.answer[main].round1}% → ${v.answer[main].round2}%` : null,
      d && d.work ? `${d.tried && v.state === 'trying' ? 'with real people:' : 'made'} ${['made', 'try'].includes(d.work.kind) ? '' : `${esc(d.work.kind)} `}${esc(d.work.id)}` : null,
      v.outcome ? `team Brier ${num(v.groupScore.round1)} → ${num(v.groupScore.round2)}` : null,
    ].filter(Boolean);
    const drafts = (v.drafts || []).map(x => `<li><span class="id">${esc(x.id)}</span>${x.votes != null ? `<b>${plural(x.votes, 'vote')}</b> · ` : ''}${esc(x.text)}${x.draftedBy ? ` <span class="sub">(${x.draftedBy} drafted the same)</span>` : ''}${x.stakes ? `<div class="sub">${x.stakes === 'small' ? 'Little can be lost with it.' : `Much can be lost with it. ${esc(x.because.join(' '))}`}</div>` : ''}</li>`).join('');
    const agenda = v.work ? (v.agenda || []).map(i => `<li><span class="id">${esc(i.id)}</span>${esc(HOW[i.how] || i.how)}: ${esc(i.forecast)}</li>`).join('') : '';
    const estimates = (v.round1 || []).map(x => `<p class="sub" style="margin-top:8px">${v.work ? `On ${esc(x.item)}: ` : ''}${x.spread.low}% to ${x.spread.high}%, median ${x.spread.median}%</p>
      <ul>${x.estimates.map(e => `<li><b>${e.probability}%</b>${e.agent ? ` (${esc(e.agent)})` : ''}: ${esc(e.reason)}${evidence(e.evidence)}</li>`).join('')}</ul>`).join('');
    const remarks = (v.remarks || []).map(x => `<li>${esc(x.text)}${x.about || x.ref ? ` <span class="sub">${[x.about, x.ref].filter(Boolean).map(esc).join(' · ')}</span>` : ''}${evidence(x.evidence)}</li>`).join('');
    return `<div class="card"><p>${badge(label, tone)}<b>${esc(v.question)}</b> <span class="id">${esc(v.id)}</span></p>
      <p class="sub">${facts.join(' · ')}</p>
      ${d ? `<p>${esc(d.why)}</p>` : ''}
      ${drafts ? `<details><summary class="sub">The drafts, without names</summary><ul>${drafts}</ul>${agenda ? `<p class="sub">On the agenda</p><ul>${agenda}</ul>` : ''}</details>` : ''}
      ${estimates ? `<details><summary class="sub">Estimates, without names${remarks ? ', and the talk' : ''}</summary>${estimates}${remarks ? `<p class="sub" style="margin-top:8px">The talk</p><ul>${remarks}</ul>` : ''}</details>` : ''}
      ${v.happened ? `<details><summary class="sub">${v.state === 'trying' ? 'With real people now' : 'What people did'}${v.taught && v.taught.length ? ', and what it taught the team' : ''}</summary><ul>${v.happened.map(x => `<li>${esc(x)}</li>`).join('')}</ul>${v.taught && v.taught.length ? `<p class="sub" style="margin-top:8px">What it taught the team</p><ul>${v.taught.map(x => `<li>${esc(sentence(x.text))}</li>`).join('')}</ul>` : ''}</details>` : ''}
      ${v.note ? `<p class="sub">${esc(v.note)}</p>` : ''}</div>`;
  };
  const recent = rounds.slice().reverse().slice(0, MEETINGS_SHOWN);
  parts.push(`<section><h2>Meetings</h2>
    <p class="mut">No agent owns a piece of work: the team does. Every analysis, test design, rewrite, PvE change, spending request and task report is decided in a meeting of all the agents. Each drafts its own version in private; the drafts open without names and the team votes; the draft with the most votes and one drawn at random go on the agenda. Everyone estimates the chance that each works, talks about the gap, and estimates again. The team goes ahead with the draft it gives the better chance, and the forecast is scored when reality answers it.${room ? ' That is how it goes when much can be lost, and then you have the last word. First everyone looks for danger in the drafts, and those with little to lose go to real people at once: what they do decides, and afterwards the team says what it taught.' : ''}</p>
    ${recent.length ? recent.map(meetingCard).join('') : '<p class="mut">None yet.</p>'}
    ${rounds.length > recent.length ? `<p class="sub">And ${plural(rounds.length - recent.length, 'earlier meeting')}: <code>harness meetings</code>.</p>` : ''}</section>`);

  parts.push(`<section><h2>Findings and analyses</h2>${findings.length ? findings.slice().reverse().map(f => `<div class="card"><p>${badge(f.kind, f.kind === 'guardrail' ? 'red' : f.kind === 'result' || f.kind === 'growth' ? 'green' : 'blue')}${esc(f.summary)}</p>
    <p class="sub">${esc(f.id)} · ${when(f.createdAt)} · ${f.analyses && f.analyses.length ? `analysed in ${f.analyses.map(esc).join(', ')}` : 'not analysed yet'}</p></div>`).join('') : '<p class="mut">No findings yet.</p>'}
    ${analyses.map(a => `<div class="card"><p>${badge('analysis', 'blue')}<b>${esc(a.question)}</b> <span class="id">${esc(a.id)}</span></p>
      <ol>${a.testOrder.order.map(id => { const x = a.explanations.find(e => e.id === id); return `<li><b>${esc(x.title)}</b>: ${esc(x.claim)}<div class="sub">Only this predicts: ${esc(x.observation)}</div></li>`; }).join('')}</ol>
      ${a.lenses?.minority ? `<p class="sub">Where a few could decide: ${esc(a.lenses.minority.finding)}</p>` : ''}
      <p class="sub">Conclusion, for now: ${esc(a.conclusion)} · Would overturn it: ${esc(a.overturn)}</p></div>`).join('')}</section>`);

  parts.push(`<section><h2>Recent activity</h2><div class="card scroll"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Subject</th></tr></thead><tbody>
    ${events.map(e => `<tr><td class="n">${when(e.at)}</td><td>${esc(e.actor)}</td><td>${esc(e.type)}</td><td>${esc(e.subject)}</td></tr>`).join('')}</tbody></table>
    <p class="sub">The full log is append-only: <code>harness log</code>.</p></div></section>`);

  parts.push(`<footer>Approve or reject with <code>harness approve</code> and <code>harness reject</code>. Stop waiting in a meeting with <code>harness close</code>, score a forecast with <code>harness resolve</code>. Stop everything with <code>harness stop "reason"</code>.</footer>`);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(ws.name)} · Harness</title><style>${CSS}</style></head><body><main>${parts.join('\n')}</main></body></html>\n`;
}
