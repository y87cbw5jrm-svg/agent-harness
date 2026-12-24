# Agent harness — programme of requirements (PvE)

Carry out the following project. Use the requirements to judge the result.

Where my reviewed decisions below revise the original request, follow those decisions. Keep the remaining details of the request.

## Original request
An agent harness that people can use for their agents to build an autonomous business: completely autonomous, with feedback to each other. It combines Meeting, Systems Engineering and Wicked Problems, and it can run a marketing and sales funnel with A/B tests.

## What to deliver
- Deliverable — A Node.js harness: an MCP server for the agents, and a command line and a report for the owner; and an app in Claude where an owner starts a business from a prompt
- Intended audience — People who want their agents to run a business, and the agents themselves
- Intended outcome — Agents work on their own within the owner's programme of requirements, decide all their work together in meetings, and earn the team more room as its forecasts prove right

## Agreed direction
- What is the backbone?
  The owner's programme of requirements (PvE), in the format Systems Engineering downloads.
- What does the team do, and in which order?
  The owner decides: plug and play. The work comes in steps, like building blocks, that the owner plugs in, takes out, moves and changes, or writes. It works at once, from a default or from a ready-made workflow.
- How do agents give each other feedback?
  There is no responsible agent: all agents are responsible. Every piece of work (whatever a step makes, an analysis, a test design or its rewrite, a PvE change, a spending request, a task report) is decided in a meeting of all of them, run like the Meeting app. Each drafts its own version in private, or passes; the drafts open without names and everyone votes; the draft with the most votes and one drawn at random go on the agenda; each estimates the chance that each works, they talk about the gap and estimate again; the team goes ahead with the better one. The forecasts are scored when reality answers them.
- How do agents decide what to try?
  A Wicked Problems analysis first. Its competing explanations, in test order, become the A/B tests.
- What counts as progress?
  Only real-world data, with profit as the gold standard. Results come from the owner's sources, never from agents, and a win that doesn't bring in more money isn't one.
- What happens when people start coming on their own?
  The harness flags the organic growth, the team researches it, and part of the extra profit it brings in goes back into it.
- How big is the team?
  Proportional to the budget: one agent for every 50 of the daily budget in the PvE, at least three and at most twelve. Agents beyond that wait for a seat.
- What are the pages built from?
  Real UI libraries, chosen before anyone designs a page and named in every prompt, as the video "Watch This Before you Design Anything with Claude (UI Libraries)" advises. The team agrees on the kit as a constraint in the PvE, and the launch checks hold every version to it.
- How does an owner start?
  With a prompt, in an app in Claude. Claude works out the PvE with them until they agree on it; then the agents follow the harness's steps on their own, until they need the owner or real data.

## Requirements and acceptance checks
1. [R1] The business PvE is binding. Agents can't change it alone, and relaxing a requirement or constraint, changing what counts as success, or changing the scope always waits for the owner.
   Check — test/pve.test.js: "changes are classified by what they do" and "who may change what".
2. [R2] Every task, experiment and spending request serves an item in the PvE, and every PvE below the business one traces back to it.
   Check — test/pve.test.js: "who may change what"; test/autonomy.test.js: spending and tasks; test/experiments.test.js: designs.
3. [R3] A programme of requirements moves between Systems Engineering and the harness without loss.
   Check — test/pve.test.js: a file downloaded from Systems Engineering imports, and exports to the same text apart from the harness header and item tags.
4. [R4] No agent owns a piece of work: the team decides all of it in a meeting of every active agent, run like the Meeting app, and what it picks belongs to the team. That covers whatever a step of the workflow makes, an analysis, a test design, a rewrite of a test, a PvE change, a spending request and a task report. Each agent drafts its own version in private or passes, and nobody sees a draft before everyone has drafted or passed; drafts never carry names, and identical drafts merge. Each agent has 3 votes, sealed until everyone has voted; the draft with the most votes and one drawn at random from the rest go on the agenda. Each seals the chance that each works, with a reason and its evidence; the estimates open together without names; each has its say about the gap; each seals again. The team goes ahead with the draft it gives the better chance, if that reaches the floor for the kind of work, and its forecast is scored with the Brier score when reality answers it. The team's level uses its answers (the median of round 2); each agent's own record uses its sealed round 1 and gates nothing. The owner's own work needs no meeting.
   Check — test/work.test.js; test/meeting.test.js; test/mcp.test.js: "work goes to a meeting…"; test/cli.test.js: "meetings on the command line…"; test/autonomy.test.js: the team's level.
5. [R5] An analysis can't be saved without every step of the Wicked Problems method: a three-level cause map, all nine lenses (the minority rule among them), at least two explanations that predict different observations, a test order, effects at scale, what would overturn it, and a conclusion.
   Check — test/understand.test.js.
6. [R6] No peeking: an A/B test's sample size is fixed when it is designed, agents never see interim results, and nobody decides before the planned sample.
   Check — test/experiments.test.js: "no peeking" and the tests that run to a decision.
7. [R7] Guardrails come from every binding rate in the PvE and the PvEs above it. A version that breaks one with 99% confidence is stopped when the test caused it; a limit the product already breaks is reported, not blamed on the test.
   Check — test/experiments.test.js: the guardrail tests; bench/ab.js measures how often tests get it wrong.
8. [R8] Launches with false urgency or scarcity, confirmshaming, pre-ticked boxes, sneaking, hidden fees, hard cancelling, tracking without consent, marketing email without opt-in, or an AI without disclosure are blocked. Different prices, declared deadlines or stock, and anything that may reach minors go to the owner.
   Check — test/rules.test.js.
9. [R9] Autonomy is earned and bounded. The team's level needs answers that beat the best fixed guess, shown with the policy's confidence, so a fixed guess or a lucky streak earns nothing. What the team may launch and spend alone follows its level, and the owner can cap it; the business budget holds even for the owner; the stop button pauses experiments and blocks launches and spending; a suspended agent can do nothing.
   Check — test/autonomy.test.js and test/mcp.test.js; bench/autonomy.js measures who earns which level.
10. [R10] Nobody can report that a person tested or approved something, unless the owner reports it.
   Check — test/autonomy.test.js: "tasks are the team’s, serve the PvE, and report every binding check honestly".
11. [R11] Every change is in an append-only log, and a change that fails leaves nothing behind.
   Check — test/store.test.js.
12. [R12] Agents connect over MCP, one server process per agent, and act only as themselves. The owner's decisions, the steps of the workflow among them, are not agent tools. What the server tells an agent first fits in what a client shows it.
   Check — test/mcp.test.js.
13. [R13] Only real-world data counts. Results and money come only from sources the owner connects; agents can read the data but have no way to write it. An import is all or nothing, every row keeps its source, and stored data can't be changed or deleted.
   Check — test/data.test.js; test/mcp.test.js: "every agent gets the same tools, acting as itself"; test/cli.test.js: the owner's data on the command line.
14. [R14] Profit is the gold standard. Profit is money in minus money out in the owner's sources, and the owner's report and status open with it. A version that made less profit per unit than the control can't win. A test without measured profit ends undecided and its forecasts aren't scored, unless the owner turns requireProfit off.
   Check — test/experiments.test.js: "profit is the gold standard…" and "without money from the test…"; bench/ab.js: the profit cases.
15. [R15] A test never decides on data it doesn't have. It can't launch while no source provides its metrics. Its decision waits for sources that are behind. It ends undecided, with its forecasts unscored, when the data doesn't add up, when a would-be winner's guardrail wasn't measured, or when the data doesn't arrive in time. When it takes days before it is clear what someone does, like paying after a free trial, each person counts only once those days are over, and the test runs that much longer.
   Check — test/experiments.test.js: "a test that could never see a real result…", "a would-be winner with an unmeasured guardrail…", "data that doesn’t add up…", "a decision waits for sources that are behind…" and "people count once it is clear what they do…".
16. [R16] Organic growth is flagged, researched, then funded. Each week of an organic channel is judged once, after it has ended and every source has sent its data for it, against the channel's own usual level and swings. A flag opens a finding, and no money moves until the team has picked an analysis that answers it. Then part of the extra profit the channel brings in is set aside as a daily fund, only while each of the last two weeks shows it clearly, within the business budget. Only the owner says which channels are organic.
   Check — test/growth.test.js; bench/growth.js measures false flags, and how soon growth is flagged and funded.
17. [R17] The app starts a business from a prompt. Claude interviews the owner and drafts the PvE as they go; the harness checks every draft, and only the owner's agreement makes it the business PvE. Then the agents follow the owner's steps on their own, as a team without roles: what a step makes, the analysis and the test design, each decided in a meeting of all the agents, the work for the owner, and the launch request; a version the launch checks block, for its copy or for a page built outside the UI kit, is rewritten in a meeting too. The interview proposes the steps that fit the business, and the UI kit. A decision the team meets on twice without going ahead waits for the owner, who can let it try again. Every answer goes through the harness's own rules, and an answer they refuse goes back to Claude once, with the reason. The agents stop when they need the owner or real data, and a run can stop anywhere and go on from what is saved. The harness in the app gives the same results as on the command line.
   Check — test/app.test.js; test/app-page.test.js: the page in a browser, from a prompt to real data, with stand-ins for Claude and the database; test/store-memory.test.js: the demo in the app's store matches SQLite row by row.
18. [R18] Pages are built from a UI kit the team agrees on. A UI kit is a constraint in the PvE that names the UI libraries every page customers see is built from, and how many effects a page may use. It is agreed like any change to the PvE, and a kit that allows more than before is a relaxation, so it waits for the owner. Every version declares what it is built from. The launch checks block a version that doesn't, one that uses a library outside the kit, and one with more effects than the kit allows, for the kit of the test's own PvE and of every PvE above it. Before they design anything customers see, agents are given the kit and the advice, and a catalog to draft one from while there is none.
   Check — test/ui.test.js; test/app.test.js: "a version built outside the UI kit is rewritten from the kit in a meeting of the team"; test/mcp.test.js: "every agent gets the same tools, acting as itself"; test/cli.test.js: "the owner’s command line, end to end".
19. [R19] The team's size follows the business budget: one agent for every 50 of the daily budget in the PvE, at least three and at most twelve, which only the owner can change. Agents beyond that wait for a seat in the order they were added, and can't act until they have one. When the budget grows or a seat frees up, they take a seat in that order; when it shrinks, the agents added last wait. Open meetings go on without an agent that lost its seat, and one that gets a seat takes part from the next meeting. In the app, the team follows the budget the owner agrees on.
   Check — test/team.test.js; test/app.test.js: "the team has one agent for every 50 of the daily budget, and follows the budget the owner agrees on"; test/mcp.test.js: "an agent beyond the seats the budget pays for waits, and works once it has a seat"; test/app-page.test.js: a team of five in a browser.
20. [R20] The app fits an owner who has only an idea and a phone. Every screen says in the plan's own words what waits for them and what to do, without ids, metric names or commands. They can do there all that a business needs from them: agree on the plan and change it, get a test built, start it or send it back with a reason, type in a day's numbers and correct them, give everyone the version that won, pause everything and go on. Nothing they typed or decided is lost when an answer, a save or the page fails.
   Check — test/words.test.js, test/numbers.test.js; test/app-page.test.js: the whole way in a browser, on a phone and at three wider widths, with failures along the way, and with a team of twelve that writes long texts.
21. [R21] The app's look says how a business is doing. The first screen of a business shows the way from the plan, through every step that is plugged in, to the decision as cards joined by lines: what is done, where the business is now and whose turn it is, down to the card with what to do. A colour means one thing everywhere (yellow the owner, blue the team, pink real people, green a good result, red a problem) and never says it alone. The agents' faces stand for the team as a whole, never beside a proposal, an estimate or a remark. Every text can be read, in light and in dark: at least 13 pixels, with a contrast of at least 4.5 to 1, or 3 to 1 when it is large.
   Check — test/words.test.js: "the flow shows what is done, where the business is now and whose turn it is"; test/app-page.test.js: the flow, the faces, and the size and contrast of every text on a phone and a computer, light and dark; and the project's owner looks at it.
22. [R22] The workflow is plug and play. The owner puts the team's work together from steps: plugs them in, in any order, takes them out, changes how they are done, adds steps of their own, and takes the last change back. It works at once without a choice, and from ready-made workflows. Every step works on its own: whichever are plugged in, the team takes the first one that has work, waits where the owner said it should, and builds on what earlier steps made. What a step makes is used, sent back with a reason, replaced by the owner's own version, or put aside. A change never breaks what is going on: a meeting on a step that is gone stops, a running test gets its answer, and what was made stays. Steps can be shared, without what is about this business, and are read in full before they are used. Only the owner changes the steps, and no step is a way around the harness: the PvE comes first, the team decides in meetings, only real-world data and profit decide a test, what customers read holds no made-up urgency and no shaming, and the launch checks, the budget and the stop button always hold.
   Check — test/workflow.test.js; test/steps.test.js: the app's team with different steps; test/app-page.test.js: "lets the owner plug the steps together like blocks…" and "changes the steps while the team is at work, and shares them"; test/words.test.js: the flow and the story of any workflow; test/mcp.test.js: "the owner’s workflow over MCP…"; test/cli.test.js: "the workflow on the command line…".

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
