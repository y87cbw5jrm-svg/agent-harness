# Agent harness — programme of requirements (PvE)

Carry out the following project. Use the requirements to judge the result.

Where my reviewed decisions below revise the original request, follow those decisions. Keep the remaining details of the request.

## Original request
An agent harness that people can use for their agents to build an autonomous business: completely autonomous, with feedback to each other. It combines Meeting, Systems Engineering and Wicked Problems, and it can run a marketing and sales funnel with A/B tests.

## What to deliver
- Deliverable — A Node.js harness: an MCP server for the agents, and a command line and a report for the owner; and an app in Claude where an owner starts a business from a prompt
- Intended audience — People who want their agents to run a business, and the agents themselves
- Intended outcome — Agents work on their own within the owner's programme of requirements, give their opinion and findings on each other's work in meetings, and earn more room as their forecasts prove right

## Agreed direction
- What is the backbone?
  The owner's programme of requirements (PvE), in the format Systems Engineering downloads.
- How do agents give each other feedback?
  In meetings, on everything they hand in: analyses, test designs, PvE changes, spending requests and finished tasks. Each agent seals its opinion and findings before seeing anyone else's, then sees them without names and seals again. The author answers every finding; if most of the others object, the work stops until it is redone or the owner overrules them. A meeting on a test design also seals forecasts, scored when the results are in.
- How do agents decide what to try?
  A Wicked Problems analysis first. Its competing explanations, in test order, become the A/B tests.
- What counts as progress?
  Only real-world data, with profit as the gold standard. Results come from the owner's sources, never from agents, and a win that doesn't bring in more money isn't one.
- What happens when people start coming on their own?
  The harness flags the organic growth, an agent researches it, and part of the extra profit it brings in goes back into it.
- How does an owner start?
  With a prompt, in an app in Claude. Claude works out the PvE with them until they agree on it; then the agents follow the harness's steps on their own, until they need the owner or real data.

## Requirements and acceptance checks
1. [R1] The business PvE is binding. Agents can't change it alone, and relaxing a requirement or constraint, changing what counts as success, or changing the scope always waits for the owner.
   Check — test/pve.test.js: "changes are classified by what they do" and "who may change what".
2. [R2] Every task, experiment and spending request serves an item in the PvE, and every PvE below the business one traces back to it.
   Check — test/pve.test.js: "who may change what"; test/autonomy.test.js: spending and tasks; test/experiments.test.js: designs.
3. [R3] A programme of requirements moves between Systems Engineering and the harness without loss.
   Check — test/pve.test.js: a file downloaded from Systems Engineering imports, and exports to the same text apart from the harness header and item tags.
4. [R4] Every piece of an agent's work goes to a meeting before it counts: an analysis, a test design, a PvE change, a spending request, a finished task. Every active agent seals its opinion (support, change or object) and its findings before anyone sees anything; the reveal shows them without names; then everyone seals again. If more than half of the others object, the work stops until its author redoes it or the owner overrules them, with a reason. Otherwise the author answers every finding of the others before the work counts. A changed version needs a new meeting, unless the author changes it while answering the findings. The owner's own work needs no meeting. Forecasts, sealed in the meeting on a test design, are scored with the Brier score, and levels use the sealed estimates only.
   Check — test/review.test.js; test/meeting.test.js; test/mcp.test.js: "work goes to a meeting…"; test/cli.test.js: "meetings on the command line…".
5. [R5] An analysis can't be saved without every step of the Wicked Problems method: a three-level cause map, all eight lenses, at least two explanations that predict different observations, a test order, effects at scale, what would overturn it, and a conclusion.
   Check — test/understand.test.js.
6. [R6] No peeking: an A/B test's sample size is fixed when it is designed, agents never see interim results, and nobody decides before the planned sample.
   Check — test/experiments.test.js: "no peeking" and the tests that run to a decision.
7. [R7] Guardrails come from every binding rate in the PvE and the PvEs above it. A version that breaks one with 99% confidence is stopped when the test caused it; a limit the product already breaks is reported, not blamed on the test.
   Check — test/experiments.test.js: the guardrail tests; bench/ab.js measures how often tests get it wrong.
8. [R8] Launches with false urgency or scarcity, confirmshaming, pre-ticked boxes, sneaking, hidden fees, hard cancelling, tracking without consent, marketing email without opt-in, or an AI without disclosure are blocked. Different prices, declared deadlines or stock, and anything that may reach minors go to the owner.
   Check — test/rules.test.js.
9. [R9] Autonomy is earned and bounded. A level needs sealed forecasts that beat the best fixed guess, shown with the policy's confidence, so a fixed guess or a lucky streak earns nothing. What an agent may launch and spend alone follows its level; the business budget holds even for the owner; the stop button pauses experiments and blocks launches and spending; a suspended agent can do nothing.
   Check — test/autonomy.test.js and test/mcp.test.js; bench/autonomy.js measures who earns which level.
10. [R10] Nobody can report that a person tested or approved something, unless the owner reports it.
   Check — test/autonomy.test.js: "tasks serve the PvE and report every binding check honestly".
11. [R11] Every change is in an append-only log, and a change that fails leaves nothing behind.
   Check — test/store.test.js.
12. [R12] Agents connect over MCP, one server process per agent, and act only as themselves. The owner's decisions are not agent tools.
   Check — test/mcp.test.js.
13. [R13] Only real-world data counts. Results and money come only from sources the owner connects; agents can read the data but have no way to write it. An import is all or nothing, every row keeps its source, and stored data can't be changed or deleted.
   Check — test/data.test.js; test/mcp.test.js: "every agent gets the same tools, acting as itself"; test/cli.test.js: the owner's data on the command line.
14. [R14] Profit is the gold standard. Profit is money in minus money out in the owner's sources, and the owner's report and status open with it. A version that made less profit per unit than the control can't win. A test without measured profit ends undecided and its forecasts aren't scored, unless the owner turns requireProfit off.
   Check — test/experiments.test.js: "profit is the gold standard…" and "without money from the test…"; bench/ab.js: the profit cases.
15. [R15] A test never decides on data it doesn't have. It can't launch while no source provides its metrics. Its decision waits for sources that are behind. It ends undecided, with its forecasts unscored, when the data doesn't add up, when a would-be winner's guardrail wasn't measured, or when the data doesn't arrive in time.
   Check — test/experiments.test.js: "a test that could never see a real result…", "a would-be winner with an unmeasured guardrail…", "data that doesn’t add up…" and "a decision waits for sources that are behind…".
16. [R16] Organic growth is flagged, researched, then funded. Each week of an organic channel is judged once, after it has ended and every source has sent its data for it, against the channel's own usual level and swings. A flag opens a finding, and no money moves until an analysis answers it. Then part of the extra profit the channel brings in is set aside as a daily fund, only while each of the last two weeks shows it clearly, within the business budget. Only the owner says which channels are organic.
   Check — test/growth.test.js; bench/growth.js measures false flags, and how soon growth is flagged and funded.
17. [R17] The app starts a business from a prompt. Claude interviews the owner and drafts the PvE as they go; the harness checks every draft, and only the owner's agreement makes it the business PvE. Then the agents follow the steps on their own: the analysis and the test design, each through a meeting of all three agents, the work for the owner, and the launch request. Work most of the others object to is redone by its author, twice at most; then the owner decides. Every answer goes through the harness's own rules, and an answer they refuse goes back to Claude once, with the reason. The agents stop when they need the owner or real data, and a run can stop anywhere and go on from what is saved. The harness in the app gives the same results as on the command line.
   Check — test/app.test.js; test/app-page.test.js: the page in a browser, from a prompt to real data, with stand-ins for Claude and the database; test/store-memory.test.js: the demo in the app's store matches SQLite row by row.

## Fixed constraints
- [C1] Runs on Node.js 22.13 or later. The workspace is one SQLite file; nothing else needs to run. In the app, it is kept in the viewer's private space in the artifact's database.
- [C2] Two dependencies: the MCP SDK and zod. esbuild builds the app; it is only needed for development.

## Preferences among acceptable results
- [P1] Agents understand from the messages alone why something waits or is blocked, and what to do next.
- [P2] The owner sees how the business is doing, profit first, and what waits for them, on one page that works on a phone.

## How to check the work
Run npm test. Run the demo and read the owner's report.
Check the work against the requirements above. Report any unmet condition, uncertainty or test that could not be run. Do not claim that a person has tested or approved it unless they have.
If two binding instructions conflict, ask me to resolve the conflict. Do not silently relax one to satisfy a preference.
