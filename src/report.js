/* The owner's view as one static HTML page. It opens with profit, the gold standard, and the sources it
   comes from; then organic growth, what waits for you (blocked work included), the agents and their
   levels, the PvEs with their gaps, experiments, the meetings on the agents' work, findings and recent
   activity. */
import { OWNER, money, perUnit, opinions, plural } from './util.js';
import { formatMetric } from './pve.js';
import { EVIDENCE_KINDS, WORK } from './meeting.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, d = 3) => (x == null || !Number.isFinite(x) ? '–' : x.toFixed(d));
const when = iso => esc(String(iso || '').replace('T', ' ').slice(0, 16));
const GAP = { no_check: ['No check', 'amber'], no_work: ['No work', 'grey'], untraced: ['Untraced', 'amber'], failing: ['Failing', 'red'] };
const STATE = {
  draft: 'grey', withdrawn: 'grey', underpowered: 'amber', awaiting_approval: 'amber', running: 'blue', paused: 'amber', concluded: 'green', undecided: 'amber', stopped: 'red',
  round1: 'blue', round2: 'blue', answered: 'blue', resolved: 'green', void: 'grey',
  flagged: 'amber', researched: 'blue', funded: 'green', faded: 'grey', closed: 'grey',
};
const VERDICT = { answers: 'blue', cleared: 'green', blocked: 'red', overruled: 'amber' };
const VERDICT_LABEL = { answers: 'author answers', cleared: 'cleared', blocked: 'blocked', overruled: 'overruled' };
const STANCE = { support: 'for', change: 'for after changes', object: 'against' };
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
ul{margin:6px 0;padding-left:20px}li{margin:3px 0}code{font:13px ui-monospace,SFMono-Regular,Menlo,monospace;background:#efede8;border-radius:5px;padding:1px 5px}
.item{padding:8px 0;border-top:1px solid var(--line)}.item:first-child{border-top:0}.id{font:600 13px ui-monospace,Menlo,monospace;color:var(--mut);margin-right:6px}
.sub{font-size:13px;color:var(--mut)}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.stat b{display:block;font-size:22px}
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
  const rounds = h.store.all('round');
  const blocked = rounds.filter(r => r.review && r.review.status === 'blocked' && r.state === 'answered');
  const findings = h.understand.findings();
  const analyses = h.store.all('analysis');
  const events = h.store.events({ limit: 40 });
  const team = h.meeting.teamRecord();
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
    <div class="card stat"><b>${approvals.length + blocked.length}</b><span class="mut">waiting for you</span></div>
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
      <p class="sub">Flagged ${when(g.flaggedAt)} · ${g.research ? `researched in ${esc(g.research)} by ${esc(g.researchedBy)}` : `research: ${esc(g.finding)}, not answered yet`}</p>
      ${fund}<p class="sub">${esc(g.next)}</p></div>`;
  }).join('') || `<p class="mut">${channels.length ? 'Nothing flagged. Each organic channel’s last two weeks are compared with the six before them, once a week.' : 'No rows with a channel yet. Add channel (and via) to your analytics and payment rows to have organic growth watched.'}</p>`}
    ${channels.length ? `<div class="card scroll"><table><thead><tr><th>Channel</th><th>Counts as</th><th>Rows</th></tr></thead><tbody>
    ${channels.map(c => `<tr><td>${esc(c.channel)}</td><td>${c.kind === 'unknown' ? badge('no class yet', 'amber') : esc(c.kind)}${c.setBy === OWNER ? ' <span class="sub">(set by you)</span>' : ''}</td><td class="n">${c.rows.toLocaleString('en-US')}</td></tr>`).join('')}</tbody></table>
    <p class="sub">Only organic channels are watched, and you decide which: <code>harness channel &lt;name&gt; organic|paid</code>. A flag needs research before money moves. Then ${Math.round(h.policy().reinvest * 100)}% of the extra profit goes back into the channel, once it stands out from the usual swing two weeks running, within ${Math.round(h.policy().growthShare * 100)}% of the business budget.</p></div>` : ''}</section>`);

  parts.push(`<section><h2>Waiting for you</h2>${approvals.map(a => `<div class="card">
    <p>${badge(a.type.replace('_', ' '), 'amber')}<b>${esc(a.summary)}</b></p>
    <p class="sub">Asked by ${esc(a.requestedBy)}, ${when(a.createdAt)}</p>
    <ul>${a.reasons.map(r => `<li>${esc(r)}</li>`).join('')}</ul>
    <p class="sub"><code>harness approve ${esc(a.id)}</code> or <code>harness reject ${esc(a.id)} --note "…"</code></p></div>`).join('')}
    ${blocked.map(r => `<div class="card"><p>${badge('blocked', 'red')}<b>${esc(WORK[r.work.kind])} ${esc(r.work.id)} by ${esc(r.work.by)}</b> <span class="id">${esc(r.id)}</span></p>
    <p class="sub">${esc(r.question)}</p>
    <p>${r.review.tally.object} of the ${plural(r.review.reviewers, 'other agent')} object, so it stopped. ${esc(r.work.by)} can redo it with their findings in mind; you can let it go on anyway.</p>
    <p class="sub"><code>harness meeting ${esc(r.id)}</code> for every opinion and finding · <code>harness overrule ${esc(r.id)} --note "…"</code></p></div>`).join('')}
    ${approvals.length || blocked.length ? '' : '<p class="mut">Nothing. The agents are working within what they may do alone.</p>'}</section>`);

  parts.push(`<section><h2>Agents</h2><div class="card scroll"><table><thead><tr><th>Agent</th><th>Model</th><th>Level</th><th>Scored</th><th>Brier, sealed</th><th>Skill</th><th>Skill, proven</th><th>Skill after reveal</th><th>Alone, per day</th></tr></thead><tbody>
    ${agents.map(a => {
      if (a.status !== 'active') return `<tr><td>${esc(a.id)}</td><td>${esc(a.model)}</td><td colspan="7">${badge('suspended', 'red')}</td></tr>`;
      const l = h.autonomy.level(a.id);
      return `<tr><td><b>${esc(a.id)}</b></td><td>${esc(a.model)}</td><td>${badge(`${l.level} · ${l.name}`, ['grey', 'blue', 'green', 'green'][l.level] || 'green')}${l.cappedByOwner ? badge('capped', 'amber') : ''}</td>
        <td class="n">${l.record.resolved}</td><td class="n">${num(l.record.brier)}</td><td class="n">${num(l.record.skill, 2)}</td><td class="n">${l.provenSkill == null || !Number.isFinite(l.provenSkill) ? '–' : num(l.provenSkill, 2)}</td><td class="n">${num(l.record.skillAfterReveal, 2)}</td>
        <td class="n">${l.limits.launchAlone ? 'launch · ' : ''}${l.limits.dailySpend} ${esc(l.limits.currency)}</td></tr>`;
    }).join('')}</tbody></table>
    <p class="sub">Brier: (probability − outcome)², averaged; 0 is perfect, 0.25 is always saying 50%. Skill: how much better than the best fixed guess, which always says how often such questions came true; 0 is no better, below 0 is worse. Proven: the skill with ${Math.round(h.policy().confidence * 100)}% confidence, which is what levels use. Levels use the sealed round 1 estimates only, so copying the group after the reveal earns nothing.</p></div></section>`);

  parts.push(`<section><h2>Programme of requirements</h2>${pveTree(h.pve.all()).map(({ doc, depth }) => {
    const items = (section, label) => doc[section].length ? `<p class="sub" style="margin-top:12px">${label}</p>${doc[section].map(it => {
      const gaps = gapsOf.get(`${doc.id}:${it.id}`) || [];
      return `<div class="item"><span class="id">${esc(it.id)}</span>${esc(it.text)} ${gaps.map(g => badge(...GAP[g])).join('')}
        ${it.check ? `<div class="sub">Check: ${esc(it.check)}</div>` : ''}${it.metric ? `<div class="sub">Metric: <code>${esc(formatMetric(it.metric))}</code></div>` : ''}
        ${it.serves ? `<div class="sub">Serves ${it.serves.map(esc).join(', ')}</div>` : ''}</div>`;
    }).join('')}` : '';
    return `<div class="${depth ? 'indent' : ''}"><div class="card"><h3>${esc(doc.title)}</h3>
      <p class="sub"><code>${esc(doc.id)}</code> · ${esc(doc.kind)} · version ${doc.version}${doc.parent ? ` · below <code>${esc(doc.parent)}</code>` : ''}</p>
      ${items('requirements', 'Requirements (binding)')}${items('constraints', 'Constraints (binding)')}${items('preferences', 'Preferences (what to improve)')}</div></div>`;
  }).join('') || '<p class="mut">No PvE yet. Import one with <code>harness pve import file.md --id business</code>.</p>'}</section>`);

  parts.push(`<section><h2>Experiments</h2>${experiments.length ? experiments.slice().reverse().map(e => {
    const v = h.experiments.view(OWNER, e.id);
    const guards = c => (!c.guardrailsOk ? badge('broken', 'red') : c.guardrails.some(g => g.ok === null) ? badge('not measured', 'amber') : badge('ok', 'green'));
    const profit = c => (c.profit ? `${perUnit(c.profit.perUnit, cur)} against ${perUnit(c.profit.control, cur)} ${c.profit.lower ? badge('lower', 'red') : badge('ok', 'green')}` : '–');
    const result = v.result ? `${v.result.comparisons ? `<div class="scroll"><table><thead><tr><th>Version</th><th>Rate</th><th>Control</th><th>Difference</th><th>95% interval</th><th>p</th><th>Guardrails</th><th>Profit per unit</th></tr></thead><tbody>
      ${v.result.comparisons.map(c => `<tr><td>${esc(c.version)}</td><td class="n">${c.rate}%</td><td class="n">${c.control}%</td><td class="n">${c.difference > 0 ? '+' : ''}${c.difference}</td>
      <td class="n">${c.interval[0]} to ${c.interval[1]}</td><td class="n">${c.pValue}</td><td>${guards(c)}</td><td class="n">${profit(c)}</td></tr>`).join('')}</tbody></table></div>` : ''}
      <p><b>${esc(v.result.summary)}</b></p>` : '';
    const progress = v.progress ? `<p class="sub">Progress: ${v.progress.map(p => `${esc(p.version)} ${p.units.toLocaleString('en-US')} of ${p.planned.toLocaleString('en-US')}`).join(' · ')}. Interim numbers stay out of this page.${v.waitingForData ? ` The planned sample is reached; the decision waits for up-to-date data from ${v.waitingForData.map(esc).join(', ')}.` : ''}</p>` : '';
    return `<div class="card"><p>${badge(e.status.replace('_', ' '), STATE[e.status])}<b>${esc(e.title)}</b> <span class="id">${esc(e.id)}</span></p>
      <p class="sub">${esc(e.hypothesis)}</p>
      <p class="sub">Objective ${esc(v.objective.ref)} <code>${esc(v.objective.metric)}</code> · guardrails ${v.guardrails.map(g => `<code>${esc(g.metric)}</code>`).join(' ') || 'none'} ·
      ${v.design.perVersion.toLocaleString('en-US')} per version, about ${v.design.days} days · launched by ${esc(e.launch ? e.launch.by : '–')}</p>
      ${v.advice ? `<p>${badge('advice', 'amber')}${esc(v.advice)}</p>` : ''}${v.stop ? `<p>${badge('stopped', 'red')}${esc(v.stop.reason)}</p>` : ''}${progress}${result}</div>`;
  }).join('') : '<p class="mut">None yet.</p>'}</section>`);

  const meetingCard = r => {
    const v = h.meeting.view(OWNER, r.id);
    const rev = v.review;
    const gone = v.state === 'void';
    const label = gone ? (v.replaced ? 'replaced' : 'cancelled') : rev ? VERDICT_LABEL[rev.status] : v.state;
    const tone = gone ? 'grey' : rev ? VERDICT[rev.status] : STATE[v.state];
    const what = v.work ? `${esc(WORK[v.work.kind])} ${esc(v.work.id)} by ${esc(v.work.by)}${v.work.revision ? `, revision ${v.work.revision}` : ''}` : 'A forecast';
    const facts = [
      what,
      rev ? `${gone ? `${VERDICT_LABEL[rev.status]} before that: ` : ''}${esc(opinions(rev.opinions))}, of ${plural(rev.reviewers, 'other agent')}` : v.waitingOn ? `waiting for ${esc(v.waitingOn.join(', ') || 'nobody')}` : null,
      v.answer ? `forecast ${v.answer.round1}% → ${v.answer.round2}%` : null,
      v.outcome ? `outcome ${v.outcome}${v.groupScore ? `, group Brier ${num(v.groupScore.round1)} → ${num(v.groupScore.round2)}` : ''}` : null,
    ].filter(Boolean);
    const findingsList = (v.findings || []).map(f => `<li>${badge(f.importance, f.importance === 'major' ? 'amber' : 'grey')}${esc(f.text)}
      <span class="sub">${[f.byAuthor ? 'by the author' : null, f.agreed ? `${f.agreed} agree` : null, f.ref ? esc(f.ref) : null].filter(Boolean).join(' · ')}</span>
      ${f.answer ? `<div class="sub">${f.answer.action === 'changed' ? 'Changed' : 'Kept'}: ${esc(f.answer.note)}</div>` : ''}</li>`).join('');
    const opinionsList = (v.round1 || []).map(e => `<li>${e.stance ? `<b>${STANCE[e.stance]}</b>` : ''}${e.probability != null ? ` ${e.probability}%` : ''}${e.author ? ' (the author)' : ''}: ${esc(e.reason)}</li>`).join('');
    return `<div class="card"><p>${badge(label, tone)}<b>${esc(v.question)}</b> <span class="id">${esc(v.id)}</span></p>
      <p class="sub">${facts.join(' · ')}</p>
      ${opinionsList ? `<details${(v.round1 || []).some(e => e.stance && e.stance !== 'support') ? ' open' : ''}><summary class="sub">${plural(v.round1.length, 'opinion')}, without names</summary><ul>${opinionsList}</ul></details>` : ''}
      ${findingsList ? `<p class="sub" style="margin-top:8px">Findings${rev && rev.status === 'answers' && rev.toAnswer ? `: ${plural(rev.toAnswer, 'answer')} to come` : ''}</p><ul>${findingsList}</ul>` : ''}
      ${rev && rev.note ? `<p class="sub">${esc(rev.note)}</p>` : ''}${v.note ? `<p class="sub">${esc(v.note)}</p>` : ''}</div>`;
  };
  const recent = rounds.slice().reverse().slice(0, MEETINGS_SHOWN);
  parts.push(`<section><h2>Meetings</h2>
    <p class="mut">Every piece of work an agent hands in goes to a meeting of all the agents before it counts: each seals an opinion and findings, sees the others' without names, and seals again. If most of the others object, the work stops. Otherwise the author answers every finding.</p>
    ${recent.length ? recent.map(meetingCard).join('') : '<p class="mut">None yet.</p>'}
    ${rounds.length > recent.length ? `<p class="sub">And ${plural(rounds.length - recent.length, 'earlier meeting')}: <code>harness meetings</code>.</p>` : ''}
    ${rounds.length ? `<p class="sub">Evidence kinds: ${Object.values(EVIDENCE_KINDS).map(esc).join(', ')}.</p>` : ''}</section>`);

  parts.push(`<section><h2>Findings and analyses</h2>${findings.length ? findings.slice().reverse().map(f => `<div class="card"><p>${badge(f.kind, f.kind === 'guardrail' ? 'red' : f.kind === 'result' || f.kind === 'growth' ? 'green' : 'blue')}${esc(f.summary)}</p>
    <p class="sub">${esc(f.id)} · ${when(f.createdAt)} · ${f.analyses && f.analyses.length ? `analysed in ${f.analyses.map(esc).join(', ')}` : 'not analysed yet'}</p></div>`).join('') : '<p class="mut">No findings yet.</p>'}
    ${analyses.map(a => `<div class="card"><p>${badge('analysis', 'blue')}<b>${esc(a.question)}</b> <span class="id">${esc(a.id)}</span></p>
      <ol>${a.testOrder.order.map(id => { const x = a.explanations.find(e => e.id === id); return `<li><b>${esc(x.title)}</b>: ${esc(x.claim)}<div class="sub">Only this predicts: ${esc(x.observation)}</div></li>`; }).join('')}</ol>
      <p class="sub">Conclusion, for now: ${esc(a.conclusion)} · Would overturn it: ${esc(a.overturn)}</p></div>`).join('')}</section>`);

  parts.push(`<section><h2>Recent activity</h2><div class="card scroll"><table><thead><tr><th>When</th><th>Who</th><th>What</th><th>Subject</th></tr></thead><tbody>
    ${events.map(e => `<tr><td class="n">${when(e.at)}</td><td>${esc(e.actor)}</td><td>${esc(e.type)}</td><td>${esc(e.subject)}</td></tr>`).join('')}</tbody></table>
    <p class="sub">The full log is append-only: <code>harness log</code>.</p></div></section>`);

  parts.push(`<footer>Approve or reject with <code>harness approve</code> and <code>harness reject</code>. Overrule a blocked meeting with <code>harness overrule</code>. Stop everything with <code>harness stop "reason"</code>.</footer>`);
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(ws.name)} · Harness</title><style>${CSS}</style></head><body><main>${parts.join('\n')}</main></body></html>\n`;
}
