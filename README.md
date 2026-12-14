# Agent harness

A harness for AI agents that run a business together. The owner writes the programme of requirements
(PvE). The agents do the work: they analyse problems, forecast each other's ideas, run A/B tests in the
marketing and sales funnel, and earn more room to act alone as their forecasts prove right.

**Only real-world data counts as progress, and profit is the gold standard.** Results come from the
owner's data sources (payments, analytics, ads), never from the agents. Profit is money in minus money
out in those sources. A version that makes less profit per customer than the current one can't win, and
a test without measured profit ends undecided: nobody wins, and nobody's forecast is scored.

It combines three methods:

| Method | In the harness |
| --- | --- |
| **Systems Engineering** | The PvE is the backbone. Requirements and constraints (eisen) are binding; preferences (wensen) say what to improve among results that meet every requirement. Every task, experiment and euro must serve an item in it. The owner owns the business PvE; agents propose changes, and relaxing a requirement is always the owner's call. A `…-pve.md` downloaded from Systems Engineering imports as it is. |
| **Wicked Problems** | Understand before acting. An analysis needs a three-level cause map, all eight lenses, at least two competing explanations that each predict something the others don't, and a test order. The explanations, in that order, become the next experiments. |
| **Meeting** | Feedback between agents. Before an experiment launches, every agent seals a forecast with a reason and its evidence. The reveal is anonymous, then everyone seals again. When the result is in, every forecast gets a Brier score. |

Around these sit the parts a business needs:

- **Real-world data.** The owner connects sources and imports their rows, by hand or from a daily job.
  An import is all or nothing, every row keeps its source, and stored data can't be changed or deleted,
  not even by the owner. Agents read the data; none of their tools can write it.
- **A/B tests.** The sample size is fixed when a test is designed. If the traffic can't give an answer in
  time, the design says so and what could be detected instead. Agents never see interim results, and
  nobody decides: the test decides itself when the owner's data reaches the planned sample. Guardrails
  come from every binding rate in the PvE, like `refunds/paid <= 5%`, and stop a version that breaks one.
  Profit per customer has the last word.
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
carefully, ben is overconfident and cas always hedges near 50%. The owner connects three sources
(analytics, payments, ads) and the simulated customers reach the harness through them, one import a day.
It shows an agent refused when it tries to add numbers itself, a Wicked Problems analysis, a PvE for the
trial funnel, an underpowered test redesigned, a launch blocked for false scarcity, a price test the owner
refuses, a guardrail stopping a test that caused refunds, the stop button, a half-price offer that gets
more people to pay but makes less money and so doesn't win, and the agents' levels changing as their
forecasts are scored. It ends with the season's profit and the owner's report, `harness-demo/report.html`.

The demo agents are scripts, not language models, and its customers and money are simulated: by the
harness's own rule, none of it is progress. Real agents connect over MCP and make the same calls.

## Set up a business

```sh
npm install -g .            # or use: node /path/to/agent-harness/bin/harness.js
harness init --name "My business"
harness agent add ana --model claude
harness agent add ben --model gpt
harness pve import my-business-pve.md --id business
harness source add payments --kind payments --provides payment,refund,fee
harness source add analytics --kind analytics --provides exposures,trial,paid,refunds,complaints
harness import payments.csv --source payments
harness status
```

`harness init` creates `harness.db` in the current folder. Use `--db <file>` or `HARNESS_DB` to point at
another one. [examples/business.pve.md](examples/business.pve.md) shows the PvE format, including
metrics: `refunds/paid <= 5%` is a limit, `paid/trial: increase` is a goal, and `daily_spend <= 150` is
the business budget.

## Real-world data

Only data from the owner's sources counts. Connect each source once, with the metrics it provides
(above). Then import its rows, by hand or from a daily job: `harness import <file> --source <id>`. A file
is CSV with a header row, a JSON array, or JSON Lines. A row is a count or an amount of money:

| Column | |
| --- | --- |
| `at` | A date (midnight UTC) or a time. A time without a zone is UTC. |
| `metric` | One of the metrics the source provides, like `trial` or `payment`. |
| `value` | A count: a whole number, 0 or more. Or an amount of money: positive is money in, negative money out. |
| `currency` | For money, the workspace currency (`harness policy`). A row without one is a count. |
| `experiment`, `version` | For a test. A count needs its version. |
| `unit` | For money in a test: the person who paid. Profit is compared per person, and the version follows from the test's split when it is left out. |
| `id` | The source's own id for the row. Without one, `at`, `metric`, `experiment`, `version` and `unit` identify it. |

From a payment provider, with the test and the customer in each payment's metadata:

```
id,at,metric,value,currency,unit,experiment
ch_3Nx,2027-01-12T14:03:00Z,payment,6.00,EUR,cus_81,exp-4
fee_3Nx,2027-01-12T14:03:00Z,fee,-0.34,EUR,cus_81,exp-4
re_9Qa,2027-01-15T09:10:00Z,refund,-6.00,EUR,cus_81,exp-4
```

From analytics, one row per day, version and metric, once the day is complete:

```
at,metric,value,experiment,version
2027-01-12,exposures,312,exp-4,A
2027-01-12,trial,312,exp-4,A
2027-01-12,paid,17,exp-4,A
```

What the harness does with it:

- **All or nothing.** One bad row and nothing is imported; the message names the rows and why.
- **Nothing is overwritten.** The same row twice is skipped, so a file can be imported again safely. A
  row with the same id and another value is refused: a correction is a new row. The database itself
  refuses changes and deletes.
- **Profit** is the sum of all money: `harness money`, and the top of `harness status` and the report.
- **Tests decide themselves.** After every import, each running test checks its guardrails and, once
  every version has its planned sample, decides. A decision waits while a source it depends on hasn't
  imported for more than two days.
- **The profit rule.** A version wins only if it beats the control on the objective, meets every
  guardrail, and made at least as much profit per unit as the control. With `requireProfit` on (the
  default), a test whose units brought in no money at all ends undecided.
- **Undecided** is also the end when the data doesn't add up (more paid than trials), when a would-be
  winner's guardrail wasn't measured, or when the data doesn't arrive within the test's days plus two.
  Nobody wins, and the forecasts on the test aren't scored.
- **No test without data.** A test can't launch while no source provides its metrics, or, with
  `requireProfit` on, while no payments source is connected.

`harness policy set requireProfit false` lets the objective decide alone when no money from the test
came in. Money that did come in still bars a version that made less of it.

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
| A/B tests | `experiment_design`, `experiment_revise`, `experiment_launch`, `experiment_assign`, `experiment_get`, `launch_check` |
| Real-world data, read only | `money`, `sources` |
| Spending | `spend_request` |

## The owner's commands

```
harness status                          what waits for you, profit, agents, experiments, gaps
harness source add <id> --kind <kind> --provides a,b
harness source list | on <id> | off <id>
harness import <file> --source <id>     rows from a source: CSV, JSON or JSON Lines
harness money [--days 28]               money in and out per week, and profit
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

- When two versions are the same, a test declares a winner 2.5% of the time. An agent that checks every
  day and stops at the first "significant" result does so 10.8% of the time.
- A difference of the designed size is found 79% to 80% of the time; the design promises 80%.
- A better-converting version with 12% refunds never wins, and 93% are stopped early. Judged by
  conversion alone, with daily checks, it would have won 63% of the time.
- Profit decides. A version that gets 30% more people to pay, at a price that makes 9% less profit, wins
  14% of tests; judged by conversion alone, 80%. One that makes 10% more profit lost 0.4% of its wins to
  the profit rule.
- The benchmarks found two flaws in the first version, both fixed: a fixed guess could earn autonomy
  (always saying 30% reached level 2 in 59% of runs, now never), and a test could be blamed for refunds
  the product already had (9.2% of such tests stopped, now 3.5%).

## Limits of this first version

- **Local and trusted.** An agent's identity is the `--agent` in its MCP config. An agent that can run
  commands on the same machine could start a server under another id, or open the SQLite file directly.
  For real separation, run agents where they can reach the MCP server but not the workspace file.
- **Data is as honest as its source.** Agents can't write results, every row keeps its source, and nothing
  can be changed afterwards. But the harness can't tell whether a source's numbers are true. Money from a
  payment provider is the hardest number to fake; analytics counts are easier to get wrong (bots, double
  counting, a broken tag). The checks catch data that can't be true, like more paid than trials, not
  data that is merely wrong.
- **A test only sees rows that carry its id.** Tag payments with the test and the customer (for example
  in the payment provider's metadata), and export analytics per test version. Costs that aren't per
  customer, like ads and tools, count in the business's profit but not in a test's.
- **Profit per customer is noisy.** Most trial users pay nothing, so profit per trial user varies a lot.
  The profit rule bars a version whose measured profit came out lower, by any amount, so chance decides
  close calls: when two versions make the same profit, the one that converts better wins about half the
  time (see [BENCHMARKS.md](BENCHMARKS.md)). Payments that arrive after the decision
  don't change it: both versions are compared on the money in by then.
- **The launch checks read the copy and what the launch declares.** They catch common dark patterns in
  English and Dutch; they can't prove that a page is honest. A declared deadline or stock count is taken
  at its word, after the owner confirms it. They are not legal advice.
- **Guardrails are checked on fewer people than the objective.** Refunds per payment are measured on the
  paying customers, about 250 per version in a test of 3,780 trial users each. At that size, a version
  with 4.5% refunds is blocked by a 5% limit in 3 of 10 tests it should win, and one with 8% gets
  through in about 3 in 100 (see [BENCHMARKS.md](BENCHMARKS.md)). The safety stop, at 99%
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
src/data.js           real-world data: sources, imports, money
src/experiments.js    A/B tests: design, launch, guardrails, profit, decision
src/rules.js          launch checks
src/autonomy.js       levels, spending, budget
src/tasks.js          work and its checks
src/approvals.js      the owner's queue
src/mcp.js            the agents' MCP server
src/report.js         the owner's report
src/cli.js            the owner's commands
src/stats.js          sample sizes, tests, intervals, Brier
src/store.js          SQLite: records, and append-only versions, events and real-world data
examples/             the demo and an example PvE
bench/                simulations that measure the decision rules; see BENCHMARKS.md
PVE.md                the harness's own programme of requirements, with a test for every requirement
```
