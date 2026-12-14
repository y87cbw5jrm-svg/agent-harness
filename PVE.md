# Agent harness — programme of requirements (PvE)

Carry out the following project. Use the requirements to judge the result.

Where my reviewed decisions below revise the original request, follow those decisions. Keep the remaining details of the request.

## Original request
An agent harness that people can use for their agents to build an autonomous business: completely autonomous, with feedback to each other. It combines Meeting, Systems Engineering and Wicked Problems, and it can run a marketing and sales funnel with A/B tests.

## What to deliver
- Deliverable — A Node.js harness: an MCP server for the agents, and a command line and a report for the owner
- Intended audience — People who want their agents to run a business, and the agents themselves
- Intended outcome — Agents work on their own within the owner's programme of requirements, give each other feedback through forecasts, and earn more room as they prove right

## Agreed direction
- What is the backbone?
  The owner's programme of requirements (PvE), in the format Systems Engineering downloads.
- How do agents give each other feedback?
  Sealed Meeting forecasts before every experiment, scored when the results are in.
- How do agents decide what to try?
  A Wicked Problems analysis first. Its competing explanations, in test order, become the A/B tests.

## Requirements and acceptance checks
1. [R1] The business PvE is binding. Agents can't change it alone, and relaxing a requirement or constraint, changing what counts as success, or changing the scope always waits for the owner.
   Check — test/pve.test.js: "changes are classified by what they do" and "who may change what".
2. [R2] Every task, experiment and spending request serves an item in the PvE, and every PvE below the business one traces back to it.
   Check — test/pve.test.js: "who may change what"; test/autonomy.test.js: spending and tasks; test/experiments.test.js: designs.
3. [R3] A programme of requirements moves between Systems Engineering and the harness without loss.
   Check — test/pve.test.js: a file downloaded from Systems Engineering imports, and exports to the same text apart from the harness header and item tags.
4. [R4] Forecasts are sealed until everyone has sealed, revealed without names, and scored with the Brier score. Levels use the sealed estimates only.
   Check — test/meeting.test.js.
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

## Fixed constraints
- [C1] Runs on Node.js 22.13 or later. The workspace is one SQLite file; nothing else needs to run.
- [C2] Two dependencies: the MCP SDK and zod.

## Preferences among acceptable results
- [P1] Agents understand from the messages alone why something waits or is blocked, and what to do next.
- [P2] The owner sees what waits for them, and how the business is doing, on one page that works on a phone.

## How to check the work
Run npm test. Run the demo and read the owner's report.
Check the work against the requirements above. Report any unmet condition, uncertainty or test that could not be run. Do not claim that a person has tested or approved it unless they have.
If two binding instructions conflict, ask me to resolve the conflict. Do not silently relax one to satisfy a preference.
