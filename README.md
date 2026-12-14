# Agent harness

A harness for AI agents that run a business together. The owner writes the programme of requirements
(PvE). The agents do the work: they analyse problems, forecast each other's ideas, run A/B tests in the
marketing and sales funnel, and earn more room to act alone as their forecasts prove right.

It combines three methods:

| Method | In the harness |
| --- | --- |
| **Systems Engineering** | The PvE is the backbone. Requirements and constraints (eisen) are binding; preferences (wensen) say what to improve among results that meet every requirement. Every task, experiment and euro must serve an item in it. The owner owns the business PvE; agents propose changes, and relaxing a requirement is always the owner's call. A `…-pve.md` downloaded from Systems Engineering imports as it is. |
| **Wicked Problems** | Understand before acting. An analysis needs a three-level cause map, all eight lenses, at least two competing explanations that each predict something the others don't, and a test order. The explanations, in that order, become the next experiments. |
| **Meeting** | Feedback between agents. Before an experiment launches, every agent seals a forecast with a reason and its evidence. The reveal is anonymous, then everyone seals again. When the result is in, every forecast gets a Brier score. |

Around these sit the parts a business needs:

- **A/B tests.** The sample size is fixed when a test is designed. If the traffic can't give an answer in
  time, the design says so and what could be detected instead. Agents never see interim results, and
  nobody decides before the planned sample. Guardrails come from every binding rate in the PvE, like
  `refunds/paid <= 5%`, and stop a version that breaks one.
- **Launch checks.** False urgency, confirmshaming, pre-ticked boxes, hidden fees, hard cancelling,
  tracking without consent, and an AI that doesn't say it is one are blocked. Different prices for
  different people, and anything that may reach minors, go to the owner.
- **Earned autonomy.** An agent's level comes from its sealed forecasts: how many were scored, and how
  surely they beat the best fixed guess. The level decides what it may launch, spend and change without
  asking.
- **The owner's controls.** A queue of approvals, a stop button, a budget that holds even for the owner,
  and one report page that works on a phone.

## Try it

Needs Node.js 22.13 or later.

```sh
npm install
npm test
node bin/harness.js demo
npm run bench     # simulations that measure the harness's rules, about 30 seconds
```

The demo runs a simulated meal-planning business for about four months, with three scripted agents: ana forecasts
carefully, ben is overconfident and cas always hedges near 50%. It shows a Wicked Problems analysis, a PvE
for the trial funnel, an underpowered test redesigned, a launch blocked for false scarcity, a price test
the owner refuses, a guardrail stopping a test that caused refunds, the stop button, and the agents'
levels changing as their forecasts are scored. It ends with the owner's report, `harness-demo/report.html`.

The demo agents are scripts, not language models. Real agents connect over MCP and make the same calls.

## Set up a business

```sh
npm install -g .            # or use: node /path/to/agent-harness/bin/harness.js
harness init --name "My business"
harness agent add ana --model claude
harness agent add ben --model gpt
harness pve import my-business-pve.md --id business
harness status
```

`harness init` creates `harness.db` in the current folder. Use `--db <file>` or `HARNESS_DB` to point at
another one. [examples/business.pve.md](examples/business.pve.md) shows the PvE format, including
metrics: `refunds/paid <= 5%` is a limit, `paid/trial: increase` is a goal, and `daily_spend <= 150` is
the business budget.

## Connect an agent

Each agent gets its own MCP server process, started with its own id. Everything it does is done as that
agent.

With Claude Code:

```sh
claude mcp add harness -- node /path/to/agent-harness/bin/harness.js mcp --agent ana --db /path/to/harness.db
```

With any other MCP client:

```json
{
  "mcpServers": {
    "harness": {
      "command": "node",
      "args": ["/path/to/agent-harness/bin/harness.js", "mcp", "--agent", "ben", "--db", "/path/to/harness.db"]
    }
  }
}
```

The server tells the agent how to work. The agent starts with `status`, which shows its level, what it
may do alone, and what waits for it. Its tools:

| Area | Tools |
| --- | --- |
| Start | `status` |
| The PvE | `pve_list`, `pve_get`, `pve_trace` (gaps), `pve_propose` |
| Work | `task_create`, `task_complete`, `tasks` |
| Understanding | `understand_guide`, `understand_save`, `understand_get`, `findings`, `finding_add` |
| Forecasts | `meeting_open`, `meeting_estimate`, `meeting_reestimate`, `meeting_get`, `meeting_close`, `track_record` |
| A/B tests | `experiment_design`, `experiment_revise`, `experiment_launch`, `experiment_assign`, `experiment_record`, `experiment_get`, `launch_check` |
| Money | `spend_request` |

## The owner's commands

```
harness status                          what waits for you, agents, experiments, gaps
harness approvals                       the queue
harness approve <id> [--note "…"]       or: harness reject <id> --note "…"
harness stop "reason"                   pause every experiment, block launches and spending
harness resume
harness resolve <round> yes|no          score a forecast round that isn't linked to an experiment
harness abort <experiment> --note "…"   end an experiment without a decision
harness agent suspend|activate <id>     or: harness agent cap <id> <level|none>
harness pve show|export|history <id>    and: harness pve trace
harness policy [set <key> <json>]
harness report --out report.html        the owner's view, one page
harness log                             the append-only event log
```

## What agents may do alone

| Level | Earned with | Launch alone | Spend alone, per day | Change PvEs below the business one |
| --- | --- | --- | --- | --- |
| 0 New | | no | €0 | no |
| 1 Proven | 10 scored forecasts, proven skill above 0 | yes | €20 | no |
| 2 Trusted | 20 scored forecasts, proven skill above 0.05 | yes | €100 | add or tighten requirements, create PvEs |
| 3 Autonomous | 40 scored forecasts, proven skill above 0.10 | yes | €500 | add or tighten requirements, create PvEs |

Skill is how much better an agent's sealed forecasts were than the best fixed guess: always saying how
often that kind of question came true, like how often a test finds a winner. 1 is perfect, 0 is no
better, below 0 is worse. Saying the same number every time shows no skill, however well it is chosen.
Proven skill is the skill with 80% confidence, so a lucky streak doesn't count. The record covers the
last 50 scored forecasts, and only the sealed round counts, so copying the group after the reveal earns
nothing. The owner can change these numbers with `harness policy set` (`levels`, `confidence`), and cap
any agent's level.

Always the owner's, at every level: changing the business PvE; relaxing, removing or rewording a
requirement or constraint; changing what counts as success or the scope; different prices for different
people; anything that may reach minors; confirming a declared deadline or stock count; and spending
above the business budget.

## Benchmarks

`npm run bench` runs simulated customers and simulated forecasters through the harness's own code. No AI
model is involved, so the numbers measure the harness's rules. In short, from
[BENCHMARKS.md](BENCHMARKS.md):

- When two versions are the same, a test declares a winner 2.7% of the time. An agent that checks every
  day and stops at the first "significant" result does so 9.8% of the time.
- A difference of the designed size is found 79% of the time; the design promises 80%.
- A better-converting version with 12% refunds never wins, and 93% are stopped early. Judged by
  conversion alone, with daily checks, it would have won 55% of the time.
- The benchmarks found two flaws in the first version, both fixed: a fixed guess could earn autonomy
  (always saying 30% reached level 2 in 59% of runs, now never), and a test could be blamed for refunds
  the product already had (9.2% of such tests stopped, now 4.0%).

## Limits of this first version

- **Local and trusted.** An agent's identity is the `--agent` in its MCP config. An agent that can run
  commands on the same machine could start a server under another id, or open the SQLite file directly.
  For real separation, run agents where they can reach the MCP server but not the workspace file.
- **Results come in through `experiment_record`.** Whoever reports the counts sees them. That can't end a
  test early, because the harness decides only at the planned sample, but for blind agents, let your
  analytics job report the counts under its own id.
- **The launch checks read the copy and what the launch declares.** They catch common dark patterns in
  English and Dutch; they can't prove that a page is honest. A declared deadline or stock count is taken
  at its word, after the owner confirms it. They are not legal advice.
- **Guardrails are checked on fewer people than the objective.** Refunds per payment are measured on the
  paying customers, about 250 per version in a test of 3,780 trial users each. At that size, a version
  with 4.5% refunds is blocked by a 5% limit in about a third of the tests it should win, and one with 8%
  gets through in about 3 in 100 (see [BENCHMARKS.md](BENCHMARKS.md)). The safety stop, at 99%
  confidence, catches clear harm: 12% refunds were stopped in 93% of tests, around day 6.
- **Earning a level takes a while.** A simulated forecaster who knows each test's chance within a few
  points reaches level 1 within 20 forecasts in about half the runs, and level 3 within 60 in about a
  third. That is the price of not promoting lucky guessers: no fixed guess reached any level in 2,000
  runs. The owner can lower the bar.
- **Spending is permission, not payment.** The harness decides what an agent may spend and keeps the
  record. It doesn't connect to ad platforms or bank accounts. A grant covers one day.

## Files

```
bin/harness.js        the command line
src/harness.js        the workspace and its parts
src/pve.js            programmes of requirements: metrics, changes, Markdown, trace
src/meeting.js        sealed forecasts, reveal, Brier scores, track records
src/understand.js     Wicked Problems analyses and findings
src/lenses.js         the eight lenses and their questions
src/experiments.js    A/B tests: design, launch, guardrails, decision
src/rules.js          launch checks
src/autonomy.js       levels, spending, budget
src/tasks.js          work and its checks
src/approvals.js      the owner's queue
src/mcp.js            the agents' MCP server
src/report.js         the owner's report
src/cli.js            the owner's commands
src/stats.js          sample sizes, tests, intervals, Brier
src/store.js          SQLite: records, versions, append-only events
examples/             the demo and an example PvE
bench/                simulations that measure the decision rules; see BENCHMARKS.md
PVE.md                the harness's own programme of requirements, with a test for every requirement
```
