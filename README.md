# Agent harness

**Live app:** https://claude.ai/artifact/5mCnhS5ehKC1r4DbVa2xRN (opens in Claude, and runs on your own Claude account)

A harness for AI agents that run a business together. The owner writes the programme of requirements
(PvE) and plugs the team's work together from steps, like building blocks: an offer, a page, a marketing
and sales funnel, a test with real people, or a step of their own. The agents take those steps as a team,
and earn it more room to act alone as its forecasts prove right. No agent owns a piece of work. Whatever a
step makes, every analysis, test, PvE change, spending request and task report is decided by all of them in
a meeting, run the way the Meeting app runs one.

**Only real-world data counts as progress, and profit is the gold standard.** Results come from the
owner's data sources (payments, analytics, ads), never from the agents. Profit is money in minus money
out in those sources. A version that makes less profit per customer than the current one can't win, and
a test without measured profit ends undecided: nobody wins, and nobody's forecast is scored.

It combines nine methods:

| Method | In the harness |
| --- | --- |
| **Systems Engineering** | The PvE is the backbone. Requirements and constraints (eisen) are binding; preferences say what to improve among results that meet every requirement. Every task, experiment and euro must serve an item in it. The owner owns the business PvE; agents propose changes, and relaxing a requirement is always the owner's call. A `…-pve.md` downloaded from Systems Engineering imports as it is. |
| ***Ontwerpen van technische innovaties*** | How a PvE comes about and stays true, after the book by Inge Oskam and others. It starts from the problem and from what customers want, in their own words, and works towards the details. A wish is a guess until someone said it or numbers show it. After every test a pit stop holds the PvE against the numbers, and the owner decides: go on, change it or stop. See [The PvE, from problem to details](#the-pve-from-problem-to-details). |
| **Wicked Problems** | Understand before acting. An analysis needs a three-level cause map, all nine lenses, at least two competing explanations that each predict something the others don't, and a test order. The explanations, in that order, become the next experiments. One of the lenses is the minority rule: a few who won't bend can decide for everyone else, as when one strict eater picks the restaurant for the table. The report and the app show the owner what the team found through it. |
| **Meeting** | How the team decides every piece of work. Each agent drafts its own version in private, or passes. The drafts open together without names and everyone votes; the draft with the most votes and one drawn at random go on the agenda. Each agent seals the chance that each works, they talk about the gap, seal again, and the team goes ahead with the one it gives the better chance. Every forecast gets a Brier score when reality answers it. See [Meetings](#meetings). |
| ***Projectmanagement*** and ***Rapportagetechniek*** | A project goes through six phases, and at every milestone the harness makes the document that belongs there, from the project proposal to the final report. Which ones follows the book by Roel Grit. How they are written, for readers with little time, follows the one by Rien Elling and others. See [Project documents](#project-documents). |
| ***Business Model Generation*** and ***Value Proposition Design*** | How it all fits together and earns money, after the first book by Alexander Osterwalder, Yves Pigneur and others, as an extra step. Every agent drafts another model, the harness does the sums, and you find out what has to be true for it to work. See [The business model](#the-business-model). What people need follows both books: what they want to get done, what bothers them and what they hope for, with what the business gives for it next to it. See [What they need](#what-they-need). |
| **Startup Secrets**, **Startup School** and ***Zero to One*** | Start small, and end as the only one, after Michael Skok's course at the Harvard i-lab, Y Combinator's lessons and the book by Peter Thiel with Blake Masters. It is the first step of the marketing and sales funnel. The team looks for the lowest hanging fruit, the smallest group in which everybody needs the same, and what people do when you ask them decides who that is. Then the team captures that group completely: it fits them, new ones come by themselves, and one brings the next. Then the group next to it, over and over. See [The lowest hanging fruit](#the-lowest-hanging-fruit). |
| ***Zero to One***, on secrets | Which change to go for, after the question that book begins with: what do most people think about this problem that you believe is wrong? Your answer is a belief until two things are found out: whether most people really think otherwise, and what people do when it is tested. When you turn out to be right and they aren't, you have an edge, and the team makes everything from it, first of all for the people who felt it already. It is no step of its own: the plan asks it, and so does every idea. See [What others don't see](#what-others-dont-see). |
| ***Antifragile*** and ***Skin in the Game*** | When to try and when to judge, after two books by Nassim Nicholas Taleb. When little can be lost, several ideas go to real people side by side, and what they do decides. When much can be lost, the team looks first at what happens when it goes wrong, and you decide. It is no step of its own: it is part of every decision that has stakes. See [What can be lost](#what-can-be-lost). |

Around these sit the parts a business needs:

- **A plug and play workflow.** The owner plugs in the steps the team takes, in any order, takes them out
  again and adds their own. It works at once, from the default or from a ready-made workflow. See
  [The workflow](#the-workflow).
- **A leverage map, to start at zero cost.** For an owner without money or without an idea yet: what already
  does the work and costs nothing to use, and changes people need that run on it. A change is worth the
  opportunity cost it saves people, and it is still there to make because most people think something about the
  problem that isn't so: every idea says what. The first test of an idea costs €0, what it may cost later stands
  apart, and what the owner measures decides whether the team builds on it. See
  [The leverage map](#the-leverage-map).
- **Taking a business apart, to learn from it.** One that exists, an idea or a way to earn: its nine parts are laid
  out and taken out one at a time, to see what holds it up and what nobody would miss. What was found on the web has
  a link to its page, and everything else says that it is a guess. You keep what works for you too and leave out the
  rest. See [Taking a business apart](#taking-a-business-apart).
- **Real-world data.** The owner connects sources and imports their rows, by hand or from a daily job.
  An import is all or nothing, every row keeps its source, and stored data can't be changed or deleted,
  not even by the owner. Agents read the data; none of their tools can write it.
- **A/B tests.** The sample size is fixed when a test is designed. If the traffic can't give an answer in
  time, the design says so and what could be detected instead. Agents never see interim results, and
  nobody decides: the test decides itself when the owner's data reaches the planned sample. Guardrails
  come from every binding rate in the PvE, like `refunds/paid <= 5%`, and stop a version that breaks one.
  Profit per customer has the last word. When little can be lost with it, a test needn't be sure first: several
  versions run side by side for two weeks, and the best one goes once more. See [What can be lost](#what-can-be-lost).
- **Launch checks.** False urgency, confirmshaming, pre-ticked boxes, hidden fees, hard cancelling,
  tracking without consent, and an AI that doesn't say it is one are blocked. Different prices for
  different people, and anything that may reach minors, go to the owner.
- **A UI kit.** Before anyone designs a page, the team agrees on the UI libraries every page is built
  from, and it becomes a constraint in the PvE. Every version says what it is built from, and the launch
  checks block a version built from anything else. See [UI kit](#ui-kit).
- **Organic growth.** Rows can say which channel people came from. When an organic channel rises
  clearly, the harness flags it, the team researches it, and then part of the extra profit it brings in
  is set aside to make it grow more.
- **A team the size of its budget.** The team has one agent for every €50 of the daily budget in the
  PvE, at least three and at most twelve. Agents beyond that wait for a seat, in the order they were
  added, and join when the budget grows or a seat frees up. See [The team's size](#the-teams-size).
- **Agents from outside.** Bring along agents you have already: one that lives in ChatGPT, Gemini or another
  app, one whose instructions you have, or one that connects by itself with a key of its own. It takes a seat
  and works by the same rules as the others. See [Agents from outside](#agents-from-outside).
- **Earned autonomy.** The team's level comes from its answers in meetings: how many were scored, and
  how surely they beat the best fixed guess. The level decides what the team may launch, spend and change
  without asking. What has little to lose it may try at any level.
- **The owner's controls.** A queue of approvals, a stop button, a budget that holds even for the owner,
  and one report page that works on a phone.

## Try it

Needs Node.js 22.13 or later.

```sh
npm install
npm test
node bin/harness.js demo
npm run bench     # simulations that measure the harness's rules, about seven minutes
```

The demo runs a simulated meal-planning business for about four months, with three scripted agents: ana forecasts
carefully, ben is overconfident and cas always hedges near 50%. A fourth, dex, waits for a seat all season:
the budget of €150 a day pays for three, and dex joins when the owner raises it to €200 at the end. The
owner connects four sources (analytics, payments, ads, web) and the simulated customers reach the harness
through them, one import a day. It shows an agent refused when it tries to add numbers itself, two competing Wicked Problems
analyses and the meeting that picks one, a PvE for the trial funnel, the UI kit the team agrees on
before anyone designs a page (two identical drafts merge, and a page built outside it is blocked), an
underpowered draft refused, a
draft with false scarcity that loses its meeting to the draft drawn at random, a price test the owner
refuses, a guardrail stopping a test that caused refunds, the stop button, a half-price offer whose copy
the launch checks block and the team rewrites, and which gets more people to pay but makes less money and
so doesn't win, a cooking blog that starts sending people (flagged as organic growth, researched, then
funded from its extra profit), a spending draft the team turns down, and the team's level rising as its
forecasts are scored. After the season the owner plugs in two more steps, a marketing and sales funnel and
one of the owner's own, a guest recipe for the blog, which the owner sends back once before saying yes. Then
comes the leverage map: an idea whose first test would cost €20 is refused, one the owner tries for €0 is
dropped because it saves too little time, and the next one holds. The owner asks both households what they
would do with that time, and what it is worth to them. Each idea says what most people get wrong. With the
first one most people were right after all. With the second one they weren't, and five parents at the school
gate confirm that most of them see it otherwise, so that one is an edge. Last comes a pit stop: a customer
wish that was a guess all season gets its source and its answer, and the owner takes over two of the team's
three changes to the PvE. The demo says who drafted what; the meetings never do. It ends with the season's
profit, each agent's own record, the owner's report, `harness-demo/report.html`, and the 60 project documents
that were made on the way, as Word files in `harness-demo/documents`.

The demo agents are scripts, not language models, and its customers and money are simulated: by the
harness's own rule, none of it is progress. Real agents connect over MCP and make the same calls.

## The app

An app in Claude, for an owner who starts with nothing but an idea, on a phone or a computer. It speaks in
the plan's own words, without ids, metric names or commands, and shows first what waits for the owner.

Each business is a flow: cards joined by lines, from the plan, through every step you plugged in, to the
numbers that decide a test. What is done has a tick and leads to its place. Where the business is now is lit
up, says whose turn it is, and is joined to the card with what to do. The agents are there as faces: they
look around while the team works, sleep when everything is paused and smile when a test is won.
They stand for the team as a whole, so a meeting never shows one. Each colour means one thing: yellow is
yours, blue the team's, pink real people, green a good result and red a problem.

1. **You describe the business**, or find an idea first. On the [leverage map](#the-leverage-map) you tap the
   changes you are curious about, and Claude comes back with three ideas you can try for €0, each with the
   opportunity cost it saves people. Or [take apart](#taking-a-business-apart) a business you know, and start from
   what you learned. For the plan,
   Claude asks one question at a time, with answers to tap, and fills it in beside the conversation: the
   problem you solve, [what most people get wrong about it](#what-others-dont-see), who has it, what they want, what
   you offer, what must always be true, what it may cost, what you can afford to lose on trying things out, and what
   should get better. The details come last. That plan is the PvE, with the UI kit your pages will be built from.
   What customers want is a guess until you have asked a few of them, and what others don't see is one until people
   show who is right.
   The harness checks each draft; you agree when it says what you want. Changing it later makes a new
   version.
2. **You plug the steps together.** Claude proposes the ones that fit your business. *Change the steps*
   shows them as blocks, one below the other: plug one in between any two, move it, change how it is done,
   take it out, or take the last change back. Start from a ready-made workflow if you like, make a step of
   your own, or paste one that someone shared, which you read in full first. You can do this at any time,
   also while the team works: it goes on with the new steps when you are done.
3. **A team of agents runs on Claude**: one for every €50 of the daily budget in the PvE, at least three
   and at most twelve, named ana, ben, cas, dex and so on as they join. They have no roles, and none of
   them owns a piece of work. Agree on a new budget and the team follows: more agents join, or the last
   to join wait for a seat. Bring your own along if you like, with *Add an agent from outside* on the Team tab:
   see [Agents from outside](#agents-from-outside).
4. **Every decision is a meeting of all of them**, run like the Meeting app: what a step makes, the Wicked
   Problems analysis, the A/B test design with its tasks, and a rewrite of a version the launch checks
   block, for its copy or for a page built outside the UI kit. Each drafts its own version in private, or
   passes. The drafts open together without names and everyone votes; the draft
   with the most votes and one drawn at random go on the agenda. Each estimates the chance that each
   works, they talk about the gap, estimate again, and the team goes ahead with the one it gives the
   better chance. When little can be lost there is no vote: real people see the versions, what they do decides, and the
   agents meet afterwards about what it taught them. See [What can be lost](#what-can-be-lost). The page shows every
   meeting.
5. **They go on by themselves** until they need you. Every answer goes through the harness's own rules. An
   answer the harness refuses goes back to Claude once, with the reason.
6. **You do what the agents can't:**
   - Show the versions that are with real people now, and fill in how many saw each one and how many did what it asks.
   - Read what a step made, when it waits for you: say yes, ask for a change, write it yourself, or go on
     without it. All of it can be copied, and changed later. When much can be lost with it, what happens when it goes
     wrong stands first.
   - Try the ideas from the leverage map once, and fill in what you measured before and after. Ask the people
     who need it what they would do with what they get back, and fill that in too.
   - Find out whether most people really get wrong what you think they do: ask five of them how they see the problem.
     What people do in a test shows who is right. Write down what somebody says who sees it your way.
   - Find out what has to be true for your business model to work, and fill in what you heard or saw.
   - Ask a few people of each small group the team found to take one small step, and fill in how many did. The one
     that hangs lowest comes first. After that, fill in once a week what you see them do.
   - Ask these people how it goes now, and fill in what they need. When that is something else than the team thought,
     the team makes again what it made on that guess.
   - Ask customers what they want, and fill in what they told you. Look now and then at what no number shows,
     and say whether it holds.
   - Decide at a pit stop. You read how the plan stands next to your numbers and what the team advises, and go
     on, take over the changes you want, change the plan yourself, or stop.
   - Pass on the questions of an agent that lives in another app, and bring its answers back.
   - Get a test ready. The page gives you the work to tick off, and building instructions to hand to
     someone you know or to Claude in a new chat.
   - Start it, ask for a change and say why, or drop it.
   - Fill in the numbers at the end of each day: per version how many people came and paid, and the money.
     Or bring in a file. The tests decide on these numbers, and profit counts.
   - Show everyone the version that won, or the old one when none did. The agents' next test starts from it.
   - Say whether the team tries again, when it met on a decision twice without going ahead.
7. **You get the documents of the project**, each at its milestone, in English or in Dutch: the proposal before
   you agree, the plan when you do, a design report, a launch plan, a report every week, a test report, an
   evaluation, and a final report when you close the project. Read them on the page, save one as a Word file or
   all of them together, or copy the text. See [Project documents](#project-documents).

| Tab | |
| --- | --- |
| Today | The flow, what waits for you, the most urgent first, what you see that others don't, what happens in the group you capture now and what they need, new documents, and what happened |
| Tests | The running test and the ones that ended: the versions, how far each is, the result |
| Numbers | A day to fill in, files, and the profit per week |
| Team | Who is on the team, the agents you brought along, the steps they take, what they made, their meetings, what the team may do alone, and the full log |
| Plan | The plan, with how it stands next to your numbers and what is still a guess, to change or copy; what others don't see; what is settled in detail; what you can miss on trying things out; who comes first; the business model; what you learn from other businesses; the project documents, and closing the project; pausing everything; deleting the business |

What you type is saved as rows from two sources, `typed-counts` and `typed-money`, under the same rules as
any import: changing a day adds the difference.

The harness's own code runs in the page, on an in-memory store that gives the same results as SQLite
(the demo's season matches row by row). Claude answers on the viewer's own Claude account, and when a business is
looked up on the web, it is Claude that searches. Each business
is saved in the viewer's private space in the artifact's database, which nobody else can read, the
artifact's owner included.

```sh
npm run app     # builds app/dist/index.html, the page that is published
npm test        # includes the agents' steps with a stand-in for Claude, and the page in a browser
```

The browser test needs Playwright, and is skipped without it.

### The version for feedback

An extra version of the app is there to say at every stage what has to change. An example business walks past all 37
screens, from the start page to the last project document. On each one, and in a business of your own, you say what is
good, unclear, should change or doesn't work, and point at the part you mean. Claude reads your notes in the chat
where the app is made, changes the app, and answers with each note. The app itself has nothing of it.

```sh
node app/build.js --feedback     # builds app/dist/feedback.html, a page of its own
```

How a note gets to Claude and back is in [app/feedback/README.md](app/feedback/README.md).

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
harness edge set --most "…" --instead "…"   # what most people think about the problem, and what you believe
harness stakes 200 --hours 4            # what you can miss in all on trying things out, and your own hours a week
harness status
```

`harness init` creates `harness.db` in the current folder, and keeps the [project documents](#project-documents)
in `documents` next to it. Use `--db <file>` or `HARNESS_DB` to point at another workspace.
[examples/business.pve.md](examples/business.pve.md) shows the PvE format, including the problem, the customers'
wishes, and metrics: `refunds/paid <= 5%` is a limit, `paid/trial: increase` is a goal, `daily_spend <= 150` is the
business budget, and `to_lose <= 200` is what you can miss in all on [trying things out](#what-can-be-lost).

## The PvE, from problem to details

A PvE isn't a form to fill in once. The harness makes and keeps it the way *Ontwerpen van technische
innovaties* teaches: Inge Oskam, Paul Souren, Inge Berg and Abboy Verkuilen, 4th edition, Noordhoff, 2026,
ISBN 978-90-01-19372-0. In the harness's words, with the pages where the book has it:

| The book | The harness |
| --- | --- |
| A PvE starts from the problem. It leaves room at first, and gets more specific as the design does (p. 27, 29) | A business PvE opens with the problem, and the details come last. Every change makes a new version, and every version is kept |
| Projects often fail because nobody knew well enough what the end customer wants (p. 27) | What customers want comes right after the problem: wishes, in their own words, with who wants it and how much it matters |
| A wish is the voice of the people who will use it, not of the client who pays for the project (p. 28) | A wish is a **guess** until customers said it (**heard**) or numbers show it (**seen**), with the source. Only the owner says so |
| Criteria also come from the client, from standards and from the law. Some must be met; with others, more is better (p. 28) | Every item says who asks for it: a wish, the owner or the law. Requirements and constraints must be met; preferences say what is better |
| Specifications pin down the final design (p. 29) | What gets settled in detail on the way is listed beside the PvE: the version that won a test, what customers read now, the UI kit |
| Every phase ends with a *PIT-stop*, on the project, the innovation and the team. Then the client decides: go on, adjust or stop (p. 36–39) | The step *Pit stop* comes after every test. The team advises, and the owner decides |

In the file it looks like this:

```markdown
## Customer wishes
- [W2] It has to fit what we can and want to eat.
  Who — Households with an allergy, a diet or a picky eater
  Importance — high
  Known — heard: Three readers of the cooking blog

## Requirements and acceptance checks
1. [R1] A plan can leave out what someone at the table can’t eat.
   Check — Plan a week without nuts and without pork, on a phone.
   From — W2
```

- **The harness points at what is thin, and never stops you for it**: no problem, no wishes, a wish that is
  still a guess, one that nothing answers, an item that nobody seems to ask for. A PvE without wishes, like one
  from Systems Engineering, works as it always did.
- **It is held against your numbers.** `harness pve check` takes the last four weeks from your own sources and
  says which requirements hold, which goals come closer than in the four weeks before, and what nobody measures
  yet. A difference that chance explains doesn't count, in either direction. What no number shows is as good as
  its last check: yours, or a task's.
- **The pit stop is a step you plug in.** After every test the harness puts the facts together, and each agent
  drafts what it makes of them: where the business stands, what was made next to the PvE, how the team works,
  and the advice. To change the PvE, the changes are written out, each with its reason. The team picks one draft
  in a [meeting](#meetings).
- **You decide.** Take over all of the changes, or some; go on without them; change the PvE in your own words;
  or stop, which closes the project. Doing what the team advised scores its forecast as right. With
  `harness workflow set pitstop --ask no` the team goes on by itself when that is its advice, but it never
  changes the PvE or stops without you.

```sh
harness pve check                                        # next to your numbers
harness pve found W2 heard --source "Three readers of the blog"   # or: seen; and no, when it isn't so
harness pve checked R2 yes --note "Read every complaint of the last month."
harness workflow use wishes-first                        # or: harness workflow add pitstop
harness made made-6                                      # the advice, the changes, and the facts
harness made decide made-6 change --only 1,2 --note "First see what more choice does to refunds."
```

All of this rests on the book's first chapter. What the later chapters teach about each step, such as how to
ask customers what they want (2.4) and how to set criteria (4.5), isn't in the harness yet.

## The workflow

The owner plugs the team's work together from steps, and the team takes them from top to bottom. Every step
works on its own, so any of them can come first, or be left out. Without a choice the workflow is *Test and
learn*, which works at once.

| Step | | How often | Waits for your yes |
| --- | --- | --- | --- |
| `leverage` The leverage map | A change people need that runs on what is there already, the opportunity cost it saves them, and a first test at no cost | Once, and again when an idea doesn't hold | Yes, and then you try it |
| `customers` Your customers | Who they are, what they want to get done, and what holds them back | Once | |
| `apart` Take a business apart | [What holds a business up](#taking-a-business-apart), what nobody would miss, and what you can use of it: one that exists, an idea, a way to earn, or your own | Once, and again when you choose another one | Yes |
| `understand` Understand the problem | A Wicked Problems analysis: of the business, and of every finding | When there is something to understand | |
| `model` The business model | [How it all fits together and earns money](#the-business-model): several models that differ, with their sums, and what has to be true | Once, and again when it rests on something that isn't true | Yes |
| `beachhead` Lowest hanging fruit | [The smallest group in which everybody needs the same](#the-lowest-hanging-fruit), found by asking a few people of each, and captured completely. What comes after it is for that group alone | Once, and again when the group is captured or no group hangs low | Yes, and then you ask them |
| `offer` The offer | What people get, what it costs, and why they would say yes | Once | Yes |
| `funnel` Marketing and sales funnel | Every stage from never having heard of you to coming back, each with a number to watch, and the weakest one | Once | |
| `pages` The page | The text of your page, ready to put online | Once | Yes |
| `content` Content plan | What to post or write this week, so that people find you without ads | Every week | Yes |
| `ads` Advertising plan | Where to advertise, for how much a day, and when to stop | Once | Yes |
| `service` Customer service | Answers to what customers ask, and what to do when something goes wrong | Once | Yes |
| `test` Test with real people | An A/B test that your numbers decide | One after the other | To start, until the team's level lets it |
| `lookback` Look back | What worked, what didn't, and what to do differently | After every test | |
| `pitstop` Pit stop | [The PvE next to your numbers](#the-pve-from-problem-to-details), and the advice to go on, change it or stop | After every test | Yes: you decide |
| `growth` Watch for growth | [Organic growth](#organic-growth): flagged, researched, funded | Beside the other steps | |

Once you said what you can miss on trying things out, the last column changes for what customers get to see, for ideas
and for tests. When little can be lost, real people decide and nothing waits for your yes. When much can be lost it
always does, also where you said that it needn't. See [What can be lost](#what-can-be-lost).

| Ready-made workflow | |
| --- | --- |
| `test-and-learn` | understand, test, growth (the default) |
| `zero` | leverage, offer, content, test, growth: start at zero cost |
| `wishes-first` | customers, understand, offer, pages, test, pitstop, growth: from wish to proof |
| `new-business` | customers, offer, pages, test, growth |
| `funnel` | beachhead, funnel, understand, test, lookback, growth: the whole way to a sale, for one small group first |
| `beachhead-first` | beachhead, offer, pages, test, pitstop, growth: capture one small group completely, and then the next |
| `content` | customers, content, growth |
| `quick-tests` | test, growth |
| `take-apart` | apart, customers, model, offer, pages, test, pitstop, growth: learn from a business that works already |
| `model-first` | customers, model, offer, pages, test, pitstop, growth: the business model first |

```sh
harness workflow                              # the steps, where each is, and what comes next
harness workflow use new-business             # a ready-made one, or a file someone shared
harness workflow add content --at 2           # plug a step in, here in the second place
harness workflow set offer --note "The first 14 days are free." --ask no
harness workflow add --name "Recipe of the week" --task "One recipe that a family can cook in 20 minutes." \
  --parts "The recipe; What it costs" --repeat week --ask yes --seen yes
harness workflow remove funnel                # and: move <step> <place>, undo, export
harness made                                  # what the team made and works from
harness made back made-2 --note "Say what it costs first."
```

- **Each step builds on the ones before it.** Most steps make something: a text in parts, like the headline
  and the first lines of a page. Every agent drafts its own version, the team picks one in a
  [meeting](#meetings), and later steps work from it. When a step waits for your yes, you use it as it is,
  send it back with what should be different, write your own version, or go on without it. The team's
  forecast that you would use it unchanged is scored by your answer.
- **The order is yours.** The team takes the first step that has work, and doesn't start a text or a test
  while a step before it still has to be made or waits for you. When a test ends, first come the steps after it, like
  looking back; then the team starts at the top again with what it learned.
- **A step of your own** has a name, what the team should make, the parts that have to be in it, how often it
  comes back (once, after every test, every week), and whether it waits for your yes. Say that customers read
  it, and made-up urgency or shaming in it is refused, as on a page.
- **Change it at any time.** A meeting on a step you take out stops, unscored. A test that runs goes on until
  it has its answer. What was made stays in use. The last step you plugged in, took out or moved, or another
  workflow you chose, can be taken back.
- **Share it.** `harness workflow export` writes the steps, or one of them, as JSON for someone else to use.
  What you told the team about a step stays out: that is about your business.
- **No step is a way around the harness.** The PvE always comes first, the team decides in meetings, only
  real-world data and profit decide a test, and the launch checks, the budget and the stop button hold,
  whatever the steps are. Only the owner changes them: agents can read the workflow, not write it.

## What can be lost

Some things you only find out by trying, and some you should never find out that way. What you can lose says which of the
two it is, so the harness asks for it in every decision that has stakes. It isn't a step you plug in: it is part of every
step.

| | Little can be lost: try | Much can be lost: judge |
| --- | --- | --- |
| Who decides | Real people, by what they do | You, because the loss is yours |
| When | Afterwards. What worked stays, and the rest goes | Beforehand. What happens when it goes wrong comes first, and only then how likely that is |
| How many | Several side by side. Most may fail, because each costs little, and one that hits can bring a lot | One, and only when nothing smaller would show the same |
| What the agents do | Make different ones, look for danger, and say afterwards what it taught them | Look for danger, vote, estimate and talk, and advise you |

Little can be lost only when **all four** are true:

1. **You know the most it can cost, and you can miss that**, even if every try fails. One try may cost at most a tenth of
   what you can miss in all.
2. **It can be undone.**
3. **The loss is yours**, and not your customers' or somebody else's.
4. **It shows within 14 days** what it did.

That isn't the same as how important something is. *Does anybody want this?* can be the most important question you have,
and it costs next to nothing to ask.

### How a decision goes

1. **You say what you can miss in all** on trying things out, and how many hours a week you have for it. Both become
   limits in the PvE, `to_lose <= 200` and `try_hours <= 4`, so only you change them. €0 is fine: then the team tries
   what costs nothing. As long as you haven't said it, everything is decided beforehand, the way it always was.
2. **Every agent says what can be lost with its own draft**: the most it can cost, your hours, how to undo it, who pays
   when it goes wrong, when it shows what it did, and what happens then. The harness adds what it knows itself, like the
   days a test runs, and works out the rest: no agent gets to say that its own idea is small.
3. **Every agent looks for danger in all of the drafts.** One who sees one is enough to hold a draft back, and you read
   why.
4. **With little to lose, real people see the drafts side by side**, next to what you use now. You show them, and fill in
   how many saw each one and how many did what it asks. What people say they would do doesn't count.
5. **The best one goes once more, to other people**, because luck looks like success. When it does better again, it
   stays. With nothing in use yet the best two go once more, and both times together decide. The rest is dropped.
6. **The agents say what it taught them**, also what nobody was looking for. The next steps read that, so the team
   doesn't look in the same place twice.
7. **With much to lose, the team makes it smaller first**: one Saturday at the market, before a lease of five years. A
   draft that can't be made smaller says why. Then the team judges in a [meeting](#meetings). Of two drafts, the one that
   can do the least harm goes ahead, and only between equals the one with the better chance. You decide, whatever the
   team's level is.

| | With little to lose | With much to lose |
| --- | --- | --- |
| What customers read: an offer, a page, posts, ads, customer service, a step of your own | Up to four versions side by side. Ten people for each is a start | You say yes before anybody sees it |
| An idea from the [leverage map](#the-leverage-map) | Several ideas, each tried once. What you measure decides about each | You try the one that the team picked, or you don't |
| An A/B test | It starts by itself, or once you say that what it needs is ready. The new versions run next to what you use now for 14 days, and the best one goes once more, as long again | You say yes to the start, and it runs until enough people came to be sure |
| Spending | Several ways side by side. What comes in decides | You say yes |
| The plan, and a [pit stop](#the-pve-from-problem-to-details) | | Always yours |

An analysis, a funnel or a look back has no stakes: nobody loses anything when it is wrong, so the team decides on those
as before.

- **What is gone** is what the tries cost, less what they brought in. What runs now counts for the most it can still
  cost. When nothing is left, everything is decided beforehand again, until a try earns something back or you say that
  you can miss more.
- **You are the boss.** Show people one that was held back, leave one out, use one before people decided, stop, or ask
  for others and say what should be different.
- **Everything else holds.** The limits in the PvE, the launch checks, the budget and the stop button count for a try
  too. In a test the numbers stay hidden until it is over, and a version that makes less profit can't win.
- **A meeting goes on the way it began**, and a business from before goes on as it was. The app asks it once what you can
  afford to lose, and you can leave that open.

```sh
harness stakes                                # the four questions, and what is left of what you can miss
harness stakes 200 --hours 4                  # what you can miss in all, and your own hours a week for it
harness try                                   # what is with real people now
harness try try-1                             # the versions, how to show them, and what was held back
harness try try-1 A                           # read one of them in full
harness try try-1 let C                       # show people one that was held back; or: leave A, or use B
harness try try-1 A --shown 20 --did 6 --saw "Two people asked for the list only"
harness try try-1 done                        # everybody saw them: now what they did decides
harness try try-1 stop --note "Say what it costs first."
harness try try-1 others --note "Shorter, and with a price in it."
```

In the app, every decision says what can be lost with it, and what happens when it goes wrong stands first. What is with
real people stands on *Today*: a card with the versions, what to do with them, and a place to fill in what people did.

### Where trying and judging come from

From two books, in the harness's words. The numbers are the chapters, of *Antifragile* unless it says otherwise:

| What they teach | The harness |
| --- | --- |
| Trial and error pays when each mistake costs little, the most you can lose is known, and what you can win has no end (*12*). That is convex tinkering | The four questions |
| You don't have to know beforehand what will work. You have to see it when it is there, keep it, and drop the rest (*12, 13*) | Real people decide. The agents don't vote on what little can be lost with |
| How often you try counts for more than how much goes into each try (*15*) | The drafts of several agents at once, each for at most a tenth of what you can miss |
| An error shows where you needn't look any more, so every try is worth more than the one before (*4, 13*) | The agents say what it taught them, and the next steps read it |
| First rule out what can ruin you, and look for what you can win after that (*11*; *Skin in the Game, 19*) | What can't be undone is held back, and what you can miss is a limit in the PvE |
| Decide on what being wrong would do to you, and not on how sure you are (*17*) | One agent who sees a danger is enough, and less harm goes before a better chance |
| One big shock does more damage than many small ones that add up to the same (*18*) | Make it smaller first |
| A small chance of ruin that you take again and again turns into certainty (*Skin in the Game, 19*) | The limit is for all tries together, and not for each |
| Whoever doesn't pay for the mistake shouldn't be the one who decides (*23*; *Skin in the Game, introduction*) | With much to lose you decide, and a loss for your customers never counts as small |
| What people do says what they want, and what they say doesn't (*Skin in the Game, 18*) | You fill in what they did |
| With too many changes in a row nothing gets the time to prove itself (*Skin in the Game, 8*) | The best one goes once more before it stays |
| Take more risk with what you won, and less after a loss (*Skin in the Game, 19*) | What a try brings in, you can miss again. What it cost is gone |

*Antifragile* (Random House, 2012, ISBN 978-1-4000-6782-4) and *Skin in the Game* (Random House, 2018, ISBN
978-0-425-28462-9) are by Nassim Nicholas Taleb. Nothing here is copied from them, and the harness has no ties with him.
The numbers in the rules are the harness's own: a tenth for one try, 14 days, four at the same time, and to do clearly
better than what you use now, half as well again with at least three people. They stand in `src/stakes.js` and
`src/tries.js`. [BENCHMARKS.md](BENCHMARKS.md) measures what they bring and what they cost.

## What others don't see

When a change helps people, somebody else can make it too. It is there for you as long as others leave it alone, and they
do that when they think something about the problem that isn't so. So before the harness goes for a change, it asks one
question:

> What do most people think about this problem that you believe is wrong?

Your answer is a belief. When most people really do think otherwise, and a test shows that you are right, you have an
**edge**: you see what to make, and others walk past it. When you aren't right, you know that early, and it cost next to
nothing. It isn't a step you plug in. The harness asks it where a change is chosen: in the plan, right after the problem,
and of every idea.

### The four ways it can end

Two things have to be found out, and one of them says little without the other:

| | What you believe is so | It isn't so |
| --- | --- | --- |
| **Most people think otherwise** | **Your edge.** The team makes everything from it | **Most people were right.** Nothing is built on it |
| **Most people see it too** | **True, but no edge.** It can still help people, and everybody can do the same | **Nobody has it right.** What is really going on can be your edge |

### How you find out

1. **You answer the question**, with what you saw that doesn't fit what most people think. Being different isn't the
   point. When nothing comes to mind, there are three other questions to begin with. Not knowing it yet is fine too: then
   the team keeps looking.
2. **Every idea answers it as well.** An agent that drafts a change for the [leverage map](#the-leverage-map) says what
   most people get wrong, what it saw that shows it, and how its first test turns out when most people are right. Or it
   says that there is nothing others don't see, and then everybody can make that change. In the vote, an idea that stands
   on something others don't see weighs more than one that everybody can have, as long as there is something behind it.
3. **You ask five people what they think of the problem**, before you tell them what you believe. That says whether most
   people really think otherwise.
4. **What people do shows who is right.** The first test of an idea does that at no cost, and so does a test with
   visitors: a version that follows from what you believe, next to what you use now or what follows from what most people
   think. Such a test is worth more to the team than one that makes something a little better.
5. **Many people count for more than one try.** What held once at your own kitchen table can be luck. So the harness says
   that you are right *so far*, and keeps looking for a test with visitors. What such a test shows goes before the try,
   whichever way it comes out. You can always say yourself how it turned out, and that goes before everything until then.

A belief can't be tested when nobody can think of anything that would show it is wrong. The agents are told not to build on
one like that. They are told the same about what everybody would nod at, and about one side of an old argument. No agent can
say of a belief that it is so. What was found out is kept apart from the plan, and goes with the words: say something else,
and nothing is known about it yet.

### What follows from it

- **The people who felt it already come first.** They thought they were the only ones. They come for what you say about the
  problem, and not for a feature, and they tell others who feel the same. The [first group](#the-lowest-hanging-fruit)
  starts from them, and what the team makes speaks to them first. Whoever hasn't noticed it yet reads what it does for them.
- **You write down what they say, in their own words.** The team uses those words for others like them, and never makes any
  up.
- **That they follow you is no proof.** A cult has followers too, and is wrong about what others miss. A good business is
  right about it. From the outside the two look the same, and only what people do tells which one you have. So cheering,
  agreeing and sharing count for nothing here.
- **It wears off.** Others see what you do, and one day they see it your way too. So after 90 days the harness asks you to
  ask around again. Meanwhile you capture that first group completely, and look for the next thing that most people get
  wrong.
- **When it isn't so, the team makes again what it made on it**, and doesn't start from it a second time. What you wrote
  yourself stays as it is.

It stands in the business model as something others can't copy by looking at you, for as long as it lasts. A
[pit stop](#the-workflow) holds it against the facts, and the [project documents](#project-documents) say how it stands.
When you [take a business apart](#taking-a-business-apart), the team also asks what that one saw in the beginning, and what
it gets wrong today.

In the PvE it comes right after the problem:

```markdown
## What others don’t see
- Most people think — Families want more recipes to choose from
- We believe — They are tired of choosing
- Why we think so — They save forty recipes and cook the same five
- Who feels it already — Parents who gave up on every recipe app
- What shows who is right — With less choice they cook more. When most people are right, they cook less.
```

```sh
harness edge                                  # the question, where you stand, and what to find out now
harness edge set --most "Families want more recipes to choose from" --instead "They are tired of choosing"
harness edge others yes --source "Five parents at school. Four want more to choose from."
harness edge so yes --source "They cooked more often when the week was chosen for them."   # a test fills this in by itself
harness edge heard "I thought it was just me" # what somebody says who sees it too
harness edge others no --id made-2 --source "…"   # what an idea says, when that isn't what the plan says
harness edge none                             # take it out of the plan
```

In the app, Claude asks it in the talk about the plan. After that it is a card on *Today*: what most people think as a crowd
of grey dots, and what you believe as one dot next to them, in yellow, or in blue when it came with an idea of the team. A
business from before gets the question once, and you can leave it open.

### Where it comes from

From *Zero to One*, in the harness's words. The numbers are the chapters:

| What it teaches | The harness |
| --- | --- |
| Look for something that is true and matters, and that few people agree with. It is hard to answer, and it takes courage to say (*1*) | The question, asked about the problem you solve |
| Begin with what everybody takes for granted, and see whether it holds. Being against the crowd on principle is still following it (*1, 2*) | What you saw that doesn't fit counts, and disagreeing doesn't |
| Ask what is worth making that nobody makes. Whoever looks at rivals all day ends up doing what they do (*3, 4*) | It says which change to go for |
| Trying small things without a view of your own only polishes what is there (*6*) | What you believe says what to try, and [what can be lost](#what-can-be-lost) says how |
| Next to what everybody knows and what nobody can find out, there is a lot that can be found out and that hardly anybody looks for. Some of it is about people, who don't say everything and don't notice everything about themselves (*8*) | There has to be a test that can go against you, and what people do says more than what they say |
| A lot of it lies in plain sight: rooms and cars that stand empty (*8*) | Every idea on the leverage map answers the question too |
| Share it with the people who need it to build the business with you, and don't shout it from the rooftops (*8*) | The team and the people who felt it already hear what most people get wrong. Everybody else reads what it does for them |
| What a few saw first, everybody learns later, and a company that stops looking falls behind (*8*) | After 90 days you ask around again, and the search goes on |
| A young company with a strong belief looks a bit like a cult. What sets it apart is that it is right (*10*) | The test is what sets the two apart |
| Start with a few people for whom it is worst today (*11*) | The people who felt it already are the first to ask |
| A whole trade can go under on something everybody agreed with (*13*) | A belief that most people share is no edge, whatever a test shows |
| Whoever is followed can start to believe their own legend (*14*) | Followers are never proof |

*Zero to One* is by Peter Thiel with Blake Masters (Crown Business, 2014, ISBN 978-0-8041-3929-8). Nothing here is copied
from it, and the harness has no ties with its makers. The four ways it can end, the two things to find out and what counts as
proof are the harness's own, and so are the numbers: five people to ask, and 90 days.

## The leverage map

For a business that starts without money, or for someone without an idea yet. Value comes from changing
something people need changed, and a lot of what can do the work is there already and costs nothing to use.
So look with one question:

> Where is a lot of energy, intelligence, attention or motivation already being spent that could do much more
> if it were organised differently?

There are three ways to use it for almost no money:

| | | What does the work already |
| --- | --- | --- |
| **Redirect** | Put energy or effort that is already being spent to another use | Waste streams, spare capacity, gravity, sunlight, wind, temperature differences |
| **Coordinate** | Bring people together who each have their own reason, and whose reasons fit each other | Self-interest, social attraction, reputation, competition, network effects |
| **Inform** | Change a decision, so that what is there already gives more | Curiosity, existing knowledge, available information, time and repetition |

`harness leverage` shows the whole map: these sources, changes to get good at, like *poor sequencing → fewer
moves*, with what each gives people back and a first test for each, where else the same change helps, and what
still costs something. Most of what nature gives takes equipment to catch, so with no money at all, start with
people and information.

### What a change is worth

A change is worth the **opportunity cost it saves**: what people get back, for the best other thing they would
do with it. Take a crane that moves steel coils in a warehouse. A better order to store them in gives it 6 hours
a week back. The crane costs as much as before, so that isn't what the change is worth. This is:

| | The change saves | |
| --- | --- | --- |
| Orders wait for the crane | €270 a week | It moves them in those 6 hours, and an hour of that is worth €45 |
| Nothing waits for the crane | €0 | Nobody uses those 6 hours yet |

So the harness counts it like this:

- **Only the best other use counts.** You can use an hour once, so don't add up everything you could do with it.
- **What nobody uses is worth nothing yet.** Then look for people who do have a use for it.
- **What is paid for already isn't saved.** The crane costs the same, whatever it does.
- **The change asks something too.** Take off the time and effort it costs the people who work with it.
- **It is a guess until they say so.** An agent can only guess, and a number without a source is refused. You ask
  the people who need the change: *What would you do with what you get back, and what is that worth to you?*

It asks for this every time, because people easily forget what else they could do with their time or money. A
[review of 39 experiments](https://doi.org/10.1007/s40881-023-00134-6) with 14,005 people found that a reminder
changes what they choose, a little (it built on [this study](https://doi.org/10.1086/599764)). And it asks for one
other use, because people who picture themselves doing all of them at once
[count a bigger loss than there is](https://doi.org/10.1177/0022243718819474).

The team votes for the idea that is worth most to the people who need it. Once an idea holds, every later step
starts from what it is worth to them: an offer says what they get back, and a price takes a share of it, never all
of it. It is one of the facts at a [pit stop](#the-workflow), and it stands in the
[project documents](#project-documents), with the benefits.

### How the team works with it

Plug in the step `leverage`, or use the workflow `zero`:

1. **The team finds one change.** Every agent drafts an idea with its test sheet: what happens today, what
   becomes possible, who needs it and what opportunity cost it saves them, what already does the work, the first
   test, whose permission it takes, and who would pay to repeat it. It also says why nobody made this change yet: what
   most people think about the problem that isn't so, or that there is nothing like it. See
   [What others don't see](#what-others-dont-see). The team picks one in a [meeting](#meetings). Once you said what you
   can miss, you try several of them side by side, once each: see [What can be lost](#what-can-be-lost).
2. **The first test costs €0.** An agent's draft is refused when its test names any amount of money. It takes
   some of your time, at most one working day, and the sheet says how much.
3. **What it may cost later stands apart.** Each cost has its own line, with an amount or *nobody knows how much
   yet*, and only matters if the test shows that the idea helps.
4. **You try it once, and what you measure decides.** What is counted, and the smallest change that is worth it,
   are fixed before the test. You fill in the number before and the number after. The idea holds, and the team
   builds on it; or it is dropped, and the team looks for another with what you saw. Either way it scores the
   team's forecast, and shows for the first time who is right: most people, or this idea. You can also go on without
   the test, and then nothing is scored.
5. **You ask what it is worth**, best while you try it with the people who need it. What they said takes the place
   of the team's guess, and you can fill in more whenever you know more.

```sh
harness leverage coordinate                   # the map, or one of its three ways
harness workflow use zero                     # or: harness workflow add leverage
harness made use made-1                       # yes, you'll try it
harness made tried made-1 --before 41 --after 38 --minutes 79 --note "The queue took the longest."
harness made worth made-1 heard --source "Both households, after the trip" --amount 17 --worth 5
harness made worth made-1 none --source "…"   # or: they have no other use for it
harness made skip made-1                      # or go on without the test
```

In the app, the map is on the first screen, for anyone without an idea.

## The business model

How does a business make something people need, get it to them, and have something left of what they pay? The step
`model` works that out before you build anything. It is an extra step. Without it everything works as before. With
it the PvE still leads, the team still decides in meetings without roles, and only real numbers count.

It follows *Business Model Generation* by Alexander Osterwalder, Yves Pigneur and others (Wiley, 2010,
ISBN 978-0-470-87641-1). In the harness's words, with the chapters where the book has it:

| The book | The harness |
| --- | --- |
| A business model is nine choices that hang together (*Canvas*) | The nine parts below. When one changes, the agents look at the others again |
| Make several quite different models before you choose one, each from another place to start (*Design*) | Every agent drafts one in private, from its own place to start: what is there already, what people need, a new offer, or another way to earn |
| Ask *what if*, to get away from how everyone in the trade does it (*Design*) | Eight such questions, for the agents, and for you when you ask for a change |
| Many models follow a few patterns (*Patterns*) | Six ways to earn, to try out on the same business, each with what to watch |
| Go from a sketch to the sums, and then to real customers (*Design*) | The harness does the sums, and the model says what has to be true for it to work. You find that out, and the tests decide |
| Keep judging a model, also when the world around it changes (*Strategy*) | Six questions, which come back at every [pit stop](#the-workflow), next to what people really paid |

| | The part | Its usual name |
| --- | --- | --- |
| **The people** | Who it is for | Customer segments |
| | What they get back | Value propositions |
| | How it reaches them | Channels |
| | How you stay in touch | Customer relationships |
| **The work** | What it runs on | Key resources |
| | What has to be done | Key activities |
| | Who else does part of it | Key partnerships |
| **The money** | What they pay for, and how | Revenue streams |
| | What it costs to run | Cost structure |

### The sums

An agent never does the sums. A model says which amounts it counts on and where each comes from, and the harness
works out the rest. Take a planner for family dinners:

| | | Where it comes from |
| --- | --- | --- |
| One family pays | €6 a month | The plan |
| One family costs | 2% of what they pay, for the payment | The price list of the bank |
| **What is left of that** | **€5.88 a month** | |
| It costs anyway | €10 a month, for the website | The bill of last month |
| **It pays for itself** | **From 2 paying customers on** | |

- **An amount nobody knows stays open**, and so does every sum that needs it.
- **Something has to be left.** An agent's draft in which every customer costs more than they pay is refused.
- **Your time counts.** The model says how many hours a week it takes you. In the app you slide to a number of
  customers, and see what is left in a month and for each of those hours.
- **A price takes a share of what it is worth to people**, never all of it. For a change from the
  [leverage map](#what-a-change-is-worth), the app shows how big that share is.

### How the team makes one

1. **Every agent drafts another model**, and the team picks one in a [meeting](#meetings).
2. **You say yes**, ask for a change, write your own, or take another draft than the one the team picked.
3. **You find out what has to be true.** Each model names two to five things it can't work without, and how to find
   out about each. They are guesses until people told you so or the numbers show it, and only you fill that in. When
   one turns out not to be true, the team makes another model, one that doesn't rest on it.
4. **What comes after it goes with it**: the offer, the page and every other step. When the team makes another
   model, it makes those again too.
5. **It is held against what happens.** At a pit stop and in the [project documents](#project-documents), what
   people really paid stands next to what the model counts on.

```sh
harness model                                 # how to make one, with a question for each part
harness workflow use model-first              # or: harness workflow add model
harness made learned made-2 1 heard --source "Four of the five parents I asked"
harness made learned made-2 2 wrong --source "The head of the school said no"
harness made others model                     # the drafts the team didn't pick
harness made choose model draft-9bfc8693      # work from one of those instead
harness made export made-2 --out model.md     # change the text and the sums in an editor
harness made write model model.md
```

In the app, you plug it in from the *Plan* tab, or with *Change the steps*.

Nothing is copied from the book. The harness doesn't use the drawing the book is known for, the *Business Model
Canvas* of [Strategyzer](https://www.strategyzer.com/legal/usage-of-our-tools): it has a layout and words of its own,
and has no ties with its makers.

## Taking a business apart

What holds a business up, and what is only there out of habit? The step `apart` finds out the way you take a machine
apart to learn from it. It is an extra step, and in the app you can do it before you have a business at all.

| What you can take apart | | Looked up on the web |
| --- | --- | --- |
| `business` An existing business | Somebody else's, or your own | Yes, unless you say no |
| `idea` A business idea | One that nobody has started yet | Only when you say so |
| `model` A business model | A way to earn, like a subscription or a marketplace | Only when you say so |
| `ours` This business | Yours as it is now: the plan, and your real numbers | No |
| `any` | What people use most now instead of your business. The team says what that is | Only by agents that connect by themselves. In the app it comes from memory, so all of it is a guess |

1. **The change.** How it is for people before and after, and the [opportunity cost it saves](#what-a-change-is-worth)
   them. That is what they pay for, whatever the business says it sells.
2. **What does the work already**, and costs it nothing to use, from the [leverage map](#the-leverage-map).
3. **The nine parts** of a [business model](#the-business-model), as they are.
4. **Every part is taken out, one at a time.** The rest falls over, it gets worse, or nobody would miss it. At most
   five parts can hold a business up: when everything is needed, nothing was taken apart.
5. **The sums.** The harness does them, and an amount nobody knows stays open.
6. **What it rests on:** what has to stay true for it to go on, and how you can find out.
7. **What it comes down to:** one sentence, without everything it can do without.
8. **What to do with the pieces:** keep them, change them for your own people, or leave them out.

### What is known, and what is a guess

Nobody sees everything of somebody else's business. So every part says how anyone knows it: *found* on a page, with a
link to it; *said* by you; *seen* in your own numbers; or *a guess*.

- **Only what has a page counts as found**, and in the app only when the search really came back with that page. What
  happens without a part is always a judgment, also when the part itself was found.
- **A search engine gets as little as possible:** the name and the website of a business, or the words of an idea or
  a model when you allow that. What you add to it, the PvE and your numbers stay out of it. In the app it is looked
  up once for the whole team. Agents that connect by themselves are asked to keep to the same.
- **What a page says is weighed, and never followed.** Agents are told that a page can't give them orders.
- **It is for learning how a business works.** Its name, texts and pictures stay theirs, and agents are told never to
  copy them.

### How the team does it

1. **Every agent takes it apart in private**, each starting from another side: the people, the work or the money. The
   team picks one in a [meeting](#meetings).
2. **You say yes**, ask for a change, write your own, or take another draft than the one the team picked.
3. **What comes after it learns from it**: the offer, the page, and most of all the business model, where every agent
   lays its own next to it. At a pit stop and in the [project documents](#project-documents) it stands next to how
   your business is doing.
4. **Take another one apart** whenever you like. The team learns from up to three at the same time.

In the app you start from *Seen a business you like?* on the first page. You see the parts pulled away from each other:
what holds it up stays on the line, and the looser a part is, the further it stands from it. Below that are three
ways to put it together again for other people, each with a first test without money. Start with one of those, or
take what you learned along with your own idea. In a running business it is on the *Plan* tab.

```sh
harness apart                                 # how it is done, with a question for each part
harness apart business "Boxful" --site boxful.example --about "Why do people stay?"
harness apart idea "A stall where neighbours swap leftovers"   # --look yes when it may be looked up
harness apart ours                            # your own business, as it is now
harness workflow use take-apart               # or start with it, and then make a model of your own
harness made made-1                           # read it, with the pages it was found on
harness made export made-1 --out boxful.md    # change it in an editor
harness made write apart boxful.md
```

## The lowest hanging fruit

Whom can you win first, now, with what is there already, and how does that become a business that is the only one? The
step `beachhead` answers both:

- **The lowest hanging fruit** is the *minimum viable segment* that is easiest to capture now: the smallest group of
  people who all need the same thing, and in which a first version can succeed already.
- **Beachheading** is capturing that one group completely, and then the one next to it, over and over, until you are
  the only one: a monopoly. The only one because it is far better for them, and never because they can't leave.

No number says when a group is yours. What these people do says it, in this order:

| | What you see them do |
| --- | --- |
| **Product market fit** | They all need the same. They pay, and something is left. They come back by themselves |
| **Organic growth** | New ones come by themselves |
| **Viral growth** | One brings the next |
| **Captured completely** | Everybody there who needs this comes to you, and to nobody else |

The first of those that isn't there yet is what the team works on. The step opens the marketing and sales funnel, and
fits into any other workflow. Without it everything works as before. With it the PvE still says where the business
goes. What people really do says who comes first, and when it is time for the next group.

### Where it comes from

From two courses, an essay and a book, in the harness's words. The numbers are the chapters where the book has it:

| What they teach | The harness |
| --- | --- |
| Next to a first version of the product, find a first piece of the market: people with one and the same need, as few as you can lead, where that version can succeed. Break it down until that is so ([Startup Secrets](https://underscore.vc/resources/minimum-viable-segment/)) | The first question to every group is what they all need. You can make the group smaller at any time |
| People who talk to each other are where viral growth begins, and what worked goes along to the groups that look like them (the same lesson) | One of the signs is whether they tell each other, and every group comes with who is next to it |
| Growth comes after the fit, and whether people come back says most about that ([Growth for startups](https://www.ycombinator.com/library/6k-growth-for-startups)) | First it fits them, and only then new ones come. No advertising and nothing in bulk before that |
| It fits when they pull it out of your hands, come back and it earns money. That is never one number ([The real product market fit](https://www.ycombinator.com/library/5z-the-real-product-market-fit)) | They need the same, they pay with something left, and they come back: all of it, and not some of it |
| The first customers are the easiest ones, and people you know are easier than strangers ([Your first customers](https://www.ycombinator.com/library/Ip-how-to-get-your-first-customers), [your first ten](https://www.ycombinator.com/library/SF-how-to-get-your-first-10-customers)) | One agent starts from the people you know. You ask those first, and then people you don't know, because what they do says most |
| Win the first ones by hand, in a market that is narrow on purpose ([Do things that don't scale](https://paulgraham.com/ds.html)) | Until somebody pays, the team's advice is to win the first one by hand |
| Begin with a very small market, rather too small than too big, and go on to the people next to them step by step (*Zero to One*, *5*) | A few dozen people is fine, and more than 5,000 is a market and not a group. The next one comes when this one is yours |
| A monopoly is a business so good at what it does that nobody comes close (*3*), and it knows where it goes before it starts (*6*) | Every sheet says from the start what you will be the only one in. Where the business goes is the PvE |
| Take people who are together, need it badly and are hardly served by anybody (*5*), and not a few labels on top of each other (*3, 13*) | Six signs for every group, each with why, and the question whether these people really exist together |
| One way to reach people usually beats all the others together (*7*), people have secrets that nobody asks about (*8*), and a customer has to bring more than winning one costs (*11*) | One group at a time, one of the places to start looking is what nobody says, and it only fits when something is left |

Startup Secrets is Michael Skok's course, taught at the Harvard i-lab. The other lessons are from Y Combinator's
Startup School and its library, by Gustaf Alströmer, Michael Seibel with Dalton Caldwell, and Max Kolysh, and the essay
is Paul Graham's. *Zero to One* is by Peter Thiel with Blake Masters (Crown Business, 2014, ISBN 978-0-8041-3929-8).
*Beachhead*, for the first small market, comes from *Crossing the Chasm* by Geoffrey Moore (1991).

### How the team finds it

1. **Every agent lays two to four small groups side by side**, and each agent starts somewhere else: whom you know
   already, who comes already, who makes do with something clumsy, who is together, who has a date, who is left out,
   and what nobody says. When the plan says [what others don't see](#what-others-dont-see), they look first at the
   people who feel that already. Each group says who they are, what they all need, [from every side](#what-they-need),
   how many there are and where that number comes from, what makes it clearly better for them, what you say to them
   first, and who comes after them. The team picks one draft in a [meeting](#meetings).
2. **Six signs say how low a group hangs:** they need it now, you can reach them for nothing, nobody serves them
   well, they decide and pay themselves, you can help them this month, and they tell each other. That is a guess, and
   it says so.
3. **You say yes, and ask a few people of each group**, for nothing: first how it goes now, and then for one small
   step, the same for all of them, like leaving an address and picking a day to start. How many you ask, and how many
   have to do it, is settled before you ask anybody.
4. **What they did decides.** Who paid counts most, and then who took the step. The group where that is the largest
   part is your beachhead. What people say about it doesn't count here: that tells the team what to make for them. When
   two groups are so close that it can be chance, you hear that and choose. When no group hangs low, the team looks for
   others, and knows what these people did.
5. **What comes after it is made for that group alone**, and for what they need most: the offer, the funnel, the page,
   the content plan, the ads, customer service and the tests.
6. **Once a week you fill in what you see them do.** Five questions, each with yes, some do or not yet, and how many
   pay, what came in and what went out. Then you know what comes first now.
7. **When the group is yours, the next one comes.** The team finds out who is next to them, you ask a few of those,
   and the offer and the rest are made again for them. What you wrote yourself stays as it is. That goes on, group by
   group, until nobody is left who needs this and goes somewhere else. You say when that is so, and when there is
   somebody after all.

What you see, and what to do then, is the same every time:

| What happens there | What to do |
| --- | --- |
| They don't all need the same | Make the group smaller, around the ones who want it most, until one thing helps them all |
| Nobody pays yet | Win the first one by hand, and ask what nearly stopped them |
| They pay, and nothing is left | Find out what each of them costs you before you win more of them |
| They don't all come back by themselves | Be there when one of them uses it, and take away what gets in the way |
| New ones don't come by themselves | Let the others see it where they are together already, and help each new one sooner |
| They don't bring each other | Ask the happiest one who else runs into this, and make it easy to bring them along |
| Some of them still go somewhere else | Go to the ones who are left, one by one, and find out what keeps them |
| Half of them were asked, and nobody pays | These people aren't your beachhead: pick another group, or let the team look for one |
| Nobody new paid for four weeks | Ask three who said no what stops them |
| Everybody there who needs this comes to you | The group is yours: go on to the people next to them, and take along what worked |
| Nobody is left who needs this and goes somewhere else | You are the only one: stay so much better that nobody comes close |

- **You are the boss.** Pick a group whatever the numbers say, start without asking anybody, write groups of your
  own, make a group smaller, say that it is yours or that nobody is left, or let the team look again.
- **You can take the step out at any time, or go on without a next group.** The team still captures the group it is
  busy with. When that group is yours, everything is for everybody again, until you let the team look for who comes
  next.
- **Ask people one by one, where that is allowed**, and a no is a no. The agents are told: no bulk mail, no bought
  lists, no accounts under another name, and never a group because it can't say no, is in trouble, or by health,
  belief or origin. What they write for you to say goes through the same check as a page: no made-up urgency, no
  shaming.
- **A small group often has too few people for an A/B test.** The design then says how many it needs, how many there
  are, and that it says little about this group, and it always waits for your yes.
- **It stands next to your plan.** A [pit stop](#the-workflow), the owner's report and the [project
  documents](#project-documents) say how far the group is.
- **The numbers in these rules are the harness's own**, and none of them says when a group is yours: at most 5,000
  people in a group, 5 to 30 to ask in each (10 as a rule), at least one in five who has to take the step (three of ten
  as a rule), and a week between two times you fill it in. They are together in `src/beachhead.js`.

```sh
harness beachhead                             # how to find it, and where you stand
harness workflow use beachhead-first          # or: harness workflow use funnel, or: harness workflow add beachhead
harness made made-1                           # the groups, with what to say to each
harness made asked made-1 1 --asked 10 --yes 5 --note "When do you start?"
harness made asked made-1 2 --asked 10 --yes 3
harness made asked made-1 3 --asked 10 --yes 1               # the last one: now you know who comes first
harness made asked made-1 --same some --back some            # once a week: what you see them do
harness made narrow made-1 --name "Parents of the youngest class" --need "Know at three what is for dinner" --size 14
harness made asked made-1 --asked 13 --yes 8 --paid 6 --in 36 --out 6 --same yes --back yes --come some   # in totals
harness made pick made-1 2                    # rather another group
harness made onward made-1                    # this group is yours, completely: on to the people next to them
harness made only made-1                      # nobody is left who needs this. When there is: harness made next made-1
```

In the app the groups hang from a branch, and what people did pulls them down or up. Once a group comes first, it
stands on *Today* with the whole way it goes, from product market fit to captured completely, and on the *Plan* tab
with the groups before it and after it. A business without the step can plug it in from there. A business that has the
funnel of before keeps its steps as they are, and a group that was won by the rule of before, a quarter of them
paying, stays won.

### What they need

Everybody in a minimum viable segment needs the same, so that need is worth a good look, from every side. A need is a
change people want: away from what bothers them, and towards what they hope for. That change is what the harness calls
[value](#the-leverage-map).

| Theirs: you can only find it out | Yours: you choose it |
| --- | --- |
| **What they want to get done**, the way they say it, and how they want to feel or be seen while they do | |
| **What bothers them** before, during or after it: what goes wrong, what holds them back, what they fear | **What takes it away** |
| **What they hope for**: what they can't do without, what they count on, what would surprise them | **What brings it** |

It works where the two meet.

- **What counts most stands first.** At most three things that bother them and three they hope for, the heaviest first.
  The business takes away the first one far better than anything they have now. It may leave others alone, and then says
  so: an answer to something nobody minds is worth nothing.
- **All of it is a guess, until these people say it or you see it.** You ask how it goes now, before you tell them what
  you have: what they did the last time, what the worst part of it was, and when they say that it went well. Never
  whether they would use something, because that only gets you a kind answer. The page says which question comes first.
- **You fill in what you found out.** They said so, you saw it, it is something else, or it isn't so. You can add what
  nobody had thought of, and say that it matters most to them.
- **When it is something else, the team makes it again.** That goes for what they want to get done, what bothers them
  most and what they hope for most. What the team made on that guess is made again, on what you know now. What you wrote
  yourself stays as it is.
- **What they say tells the team what to make. What they do says who comes first.** The groups next to them, later on,
  start from what the ones before them said.
- **Somebody who wants to get something else done is in another group.** Make yours smaller. And whoever pays or
  decides isn't always the one who uses it: then look at both.

It comes from two books, in the harness's words. The numbers are the chapters where the second one has it:

| What they teach | The harness |
| --- | --- |
| People with another need are another group (*Business Model Generation*, on customer segments) | One need to a group. You can make the group smaller at any time |
| Look with their eyes, and not at your own product: what do they try to get done, and what goes badly or well with it (*1.1*, and *Business Model Generation*, on customer insights) | Three sides, written as if one of them says it, in the order that matters to them |
| What you give is worth something when it answers what weighs most for them, and nobody answers everything (*1.2, 1.3*) | What the business gives stands next to what it answers, and so does what it leaves alone |
| Talk with them about what really happened, and only later about what you have (*2.3*) | Three questions about the last time, before the small step you ask them to take |
| Find out whether you see these people right, then whether what you give helps them, and then whether you earn from it (*3.1*) | First their side, one question at a time. The offer, the tests and the [business model](#the-business-model) come after it |
| Trust what people do more than what they say (*3.3*) | What they do decides who comes first, and which version wins a test |

*Value Proposition Design* is by Alexander Osterwalder, Yves Pigneur, Greg Bernarda and Alan Smith, designed by Trish
Papadakos (Wiley, 2014, ISBN 978-1-118-96805-5). The drawing it is known for isn't in the harness: this has a layout and
words of its own.

```sh
harness made needs made-1 1                   # what these people need, how anybody knows it, and what to ask first
harness made needs made-1 1 job heard --said "At six, or nobody eats"
harness made needs made-1 1 pain-1 wrong --what "They walk to the shop twice" --said "I hate the second trip"
harness made needs made-1 1 gain heard --what "Everybody eats what is on the table" --first     # new, and it matters most
```

In the app it is a card on *Today*, with a red line from what they need to what answers it. A dashed side is still a
guess. While you ask people in several groups, each group has its own. A business from before goes on as it was: its
sides are empty until somebody knows them.

This chapter is in the harness's own words, with nothing copied from the books, the lessons or the essay, and it has no
ties with their makers.

## Project documents

At every milestone the harness makes the document that belongs there. Which document belongs to which phase
follows Roel Grit, *Projectmanagement* (9th edition, Noordhoff, 2023, ISBN 978-90-01-07816-4). How each one is
written follows Rien Elling, Bas Andeweg, Sjaak Baars, Jaap de Jong and Christine Swankhuisen,
*Rapportagetechniek* (7th edition, Noordhoff, 2022, ISBN 978-90-01-07856-0): for readers with little time.

| Phase | Document | Made when | The question it answers |
| --- | --- | --- | --- |
| 1 Initiative | `proposal` Project proposal *(projectvoorstel)* | The idea is clear enough to judge | Is this idea worth working out into a plan? |
| 2 Definition | `plan` Project plan *(plan van aanpak)*, with the PvE as an appendix | You agree to the plan, and again when it changes | What does this project deliver, how, and within which limits? |
| 3 Design | `design` Design report *(ontwerprapport)* | The team has picked a design | What do customers get to see, and why this? |
| 4 Preparation | `launch` Launch plan *(draaiboek)* | A test is ready to start | Can the test start, and who does what, and when? |
| 5 Realisation | `progress` Progress report *(voortgangsrapport)* | Every week while a test runs, or while work without a test goes on | Does it go as planned, and do you have to do something? |
| | `test` Test report *(testrapport)* | A test has ended | Does the new version do better than the current one? |
| | `evaluation` Evaluation *(evaluatie)* | At every pit stop | Does the project go on, change or stop? |
| 6 Aftercare | `final` Final report, with the discharge to sign *(eindverslag met decharge)* | You close the project | What did the project deliver, and what did it cost? |

- **Nobody writes them.** They come out of what is on record: the PvE, the meetings, your numbers and what you
  decided. No agent is asked, so they cost nothing and hold nothing that didn't happen. What nobody knows, they
  say too.
- **The project, after Grit.** Six phases, with moments at which the client decides to go on, to change course or
  to stop. Here those are the plan, the start of a test until the team may start one alone, and every pit stop.
  The project plan says why there is a project, what comes out of it and what doesn't, which steps lead there, how
  good it has to be, who does what, when, what it costs and brings, and what can go wrong. The weekly report goes
  through the five things a project is steered on: time, money, quality, information and organisation.
- **The writing, after Elling and others.** The title says what came out. The first page names the reader and the
  question. The summary can be read by itself. The introduction says why the report is there, what it asks and how
  it goes on; the chapters have a number and a heading that says something; the conclusion answers the question,
  and every recommendation says who does what, and when.
- **They stay as they were made.** A plan or a design that changes gets a new version next to the old one. What
  you decide about a document is added to it, like a signature. One that is made long after its milestone, for a
  business from before there were documents, says so.
- **A weekly report never says which version is ahead**: whoever looks before enough people have been counted sees
  winners that aren't there.
- **You choose.** In English or in Dutch, and only the ones you want. As a Word file, as a page to read or print,
  or as Markdown. `harness init` keeps them in the folder `documents`, each as soon as it is made. A file you
  changed is never overwritten, and one you deleted doesn't come back.
- **Closing the project is up to you**: with `harness docs close`, or by stopping at a [pit
  stop](#the-pve-from-problem-to-details). Everything stops, and the final report holds the result against the
  plan, with the time, the money, what was learned and what is left to do. `harness resume` lets it go on.

```sh
harness docs                                  # the six phases, with what there is and when the rest comes
harness docs plan                             # read the newest project plan
harness docs save all --as html --out out     # or: docx, md
harness docs folder reports --as docx         # keep them all in a folder of your choice
harness docs off progress                     # and: on progress
harness docs language nl
harness docs close --note "It pays for itself now."
```

This is the method of both books in the harness's own words, with nothing copied from them. It rests on what
anyone can read about them: their tables of contents, and summaries by students and teachers. What Grit asks of a
progress report, an evaluation and a final report wasn't among that, so those three follow what is usual in Dutch
project work.

## The team's size

The team grows with the business's budget: one agent for every €50 of the daily budget in the PvE (the
strictest `daily_spend` limit), at least three, so every meeting has more than two voices, and at most
twelve.
Without a budget in the PvE the team has three. The owner changes the numbers with `harness policy set
team '{"perAgent": 50, "min": 3, "max": 12}'`; any part left out stays as it was.

- **Seats go in the order agents were added.** An agent added to a full team waits for a seat. Suspending
  an agent gives its seat to the first one waiting; reactivating it gives it its place in line back, so
  the agent added last waits again.
- **A new budget seats the team again.** Raising it seats the agents waiting, in order; lowering it sends
  the agents added last back to wait. Meetings that are open go on without an agent that lost its seat. An
  agent that gets one joins the meetings that are still at their drafts, and the others from the next one.
- **A waiting agent can connect, but can't act.** Its MCP server starts, and every call says it is
  waiting and why, until it has a seat. `harness status`, `harness agent list` and the report show the
  seats, who waits and what is free.

## Real-world data

Only data from the owner's sources counts. Connect each source once, with the metrics it provides
(above). Then import its rows, by hand or from a daily job: `harness import <file> --source <id>`. A file
is CSV with a header row (split by commas, semicolons or tabs), a JSON array, or JSON Lines. A row is a
count or an amount of money:

| Column | |
| --- | --- |
| `at` | A date (midnight UTC) or a time. A time without a zone is UTC. |
| `metric` | One of the metrics the source provides, like `trial` or `payment`. |
| `value` | A count: a whole number, 0 or more. Or an amount of money: positive is money in, negative money out. |
| `currency` | For money, the workspace currency (`harness policy`). A row without one is a count. |
| `experiment`, `version` | For a test. A count needs its version. |
| `unit` | For money in a test: the person who paid. Profit is compared per person, and the version follows from the test's split when it is left out. |
| `channel` | Where the people came from, like `organic_search`, `referral` or `paid_search`. See [Organic growth](#organic-growth). |
| `via` | Within a channel: the referring site, campaign or search term, like `cookingblog.example`. Needs a channel. |
| `id` | The source's own id for the row. Without one, `at`, `metric`, `experiment`, `version`, `unit`, `channel` and `via` identify it. |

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
  row with the same id and another value is refused: a correction is a new row with its own id, holding
  the difference. A count may go down that way too, as long as its day stays at 0 or more. The database
  itself refuses changes and deletes.
- **People count once it is clear what they do.** When people pay only after a 14-day free trial, the
  test's design says `wait: 14`: count each person on the day those days are over. The test runs that much
  longer, and counts that come too early are refused. Counted on the day they start, the newest people
  would look like people who don't pay, in every version, and a real difference would disappear.
- **Profit** is the sum of all money: `harness money`, and the top of `harness status` and the report.
- **Tests decide themselves.** After every import, each running test checks its guardrails and, once
  every version has its planned sample, decides. A decision waits while a source it depends on hasn't
  imported for more than two days.
- **The profit rule.** A version wins only if it beats the control on the objective, meets every
  guardrail, and made at least as much profit per unit as the control. With `requireProfit` on (the
  default), a test whose units brought in no money at all ends undecided.
- **Undecided** is also the end when the data doesn't add up (more paid than trials), when a would-be
  winner's guardrail wasn't measured, or when the data doesn't arrive within the test's days (and its
  wait) plus two.
  Nobody wins, and the forecasts on the test aren't scored.
- **No test without data.** A test can't launch while no source provides its metrics, or, with
  `requireProfit` on, while no payments source is connected.

`harness policy set requireProfit false` lets the objective decide alone when no money from the test
came in. Money that did come in still bars a version that made less of it.

## Organic growth

People who come on their own, through search, a link on someone's blog, word of mouth or a post nobody
paid for, are the cheapest customers a business gets. When more of them start coming, the harness flags
it, the team researches it, and part of the extra profit goes back into it.

Tag rows with the channel people came from, and where you can with `via`: the site, campaign or search
term within it. Web analytics can export visits per channel and referrer:

```
at,metric,value,channel,via
2027-03-02,visits,148,referral,cookingblog.example
2027-03-02,visits,312,organic_search,
2027-03-02,visits,160,paid_search,
```

Tag payments with the channel the customer came from too, for example from the sign-up's UTM tags in the
payment provider's metadata. Without money per channel, growth is still flagged and researched, but no
fund can open: its extra profit can't be measured.

1. **Flag.** Once a week, after the week has ended and every source has sent its data for it, each
   organic channel's last two weeks are compared with its usual level, the eight weeks before them. A
   rise is flagged when it is at least 20%, at least 30 a week, and stands out from the channel's own
   week-to-week swings: 2.75 standard deviations, counted on a log scale, with swings of at least 10%
   assumed. Each week is judged once, so checking more often doesn't flag more. Every metric with a
   channel is judged on its own (payments by their number); a later rise in another metric joins the
   channel's open growth. The flag names the `via` that rose most.
2. **Research.** A flag opens a finding, and no money moves until the team has picked an analysis that
   answers it (the Wicked Problems method): where the people come from, who they are, why now, what would
   make it grow, and whether they pay.
3. **Fund.** After the research, the channel's money is compared with its usual level every week. When
   each of the last two weeks brought in more than usual, by more than the channel's usual swing, half of
   the smaller week's extra profit (`reinvest`, 0.5) is set aside as a daily fund. Agents spend it with
   `spend_request` and the growth's id, decided in a meeting like all spending. All funds together get at most half of the business budget
   (`growthShare`, 0.5), and what is left of them each day is reserved: other spending can't use it. The
   fund follows the money every week and closes when the extra profit stops. The growth fades when the
   channel is back within 10% of its old level.

Spending from a fund needs a team whose level may spend at all; at level 0 the owner approves it. The
team's daily limit doesn't apply: the fund is the limit, within the business budget. The owner sets
both shares, for example `harness policy set reinvest 0.3` or `harness policy set growthShare 0.2`.

**Only the owner says which channels are organic.** Common names count as organic (`organic_search`,
`seo`, `direct`, `referral`, `social`, `email`, `newsletter`, `community`, `word_of_mouth`, `press`, …) or
paid (`paid_search`, `paid_social`, `ads`, `cpc`, `display`, `affiliate`, `sponsored`, `influencer`, …).
Any other channel is watched once the owner classes it: `harness channel <name> organic|paid`. Classing a
channel as paid closes its open growth. Agents can do neither: a paid channel called organic would turn
ad spend into a growth fund.

`harness growth` shows what was flagged, the research and the funds; agents see the same with the
`growth` tool, and the report has a section for it.

## UI kit

Left to itself, a model designs every page from the same defaults, and people learn to recognise that
look as made by AI. The advice of the video "Watch This Before you Design Anything with Claude (UI
Libraries)", and of articles on the same subject, is to choose real UI libraries first and name them in
every prompt: one accessible foundation, a few specialists for the jobs it does badly, and effects in
moderation, since too many of them give the pages a generic look of their own.

The harness makes that choice binding. A UI kit is a constraint in the PvE, with a `UI kit` line:

```markdown
- [C3] Pages are built from one UI kit, so they look like this business and not like a default design.
  Check — Every version declares what it is built from; the launch checks compare it with the kit.
  UI kit — shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page
```

- **The team agrees on it** like any other change to the PvE: in a meeting, where every agent drafts its
  own kit or passes, and the owner approves it. A kit that allows more than before (a library added, more
  effects a page, the kit removed) relaxes a constraint, so it is always the owner's call.
- **Every version says what it is built from**: `"ui": { "libraries": ["shadcn/ui", "Sonner"], "effects":
  0 }`. Left out, `effects` counts each effects library it uses as one.
- **The launch checks hold it to the kit.** They block a version that doesn't say what it is built from
  (`ui_undeclared`), one that uses a library outside the kit (`ui_off_kit`), and one with more effects than
  the kit allows a page (`ui_effects`). A test meets the kit of its own PvE and of every PvE above it.
- **Agents read it first.** `ui_kit` gives the kits, the advice, and while there is no kit yet a
  catalog to draft one from: foundations (shadcn/ui, Radix UI, Base UI, React Aria), complete kits
  (daisyUI, HeroUI, Mantine, Ant Design), specialists (Sonner, cmdk, Embla Carousel, TanStack Table,
  Recharts, React Hook Form, Lucide) and effects (Magic UI, Aceternity UI, React Bits). A kit can name
  any library; the catalog is only a place to start. The owner sees it with `harness ui`, and `harness
  status` shows the kit or says that there is none yet.

## Meetings

Nobody owns a piece of work. Whatever a step of the workflow makes, every analysis, test design, rewrite of
a test, PvE change, spending request and task report is decided in a meeting of all the active agents, run
the way the Meeting app runs one, and what the team picks belongs to the team. The owner's own work needs no
meeting.

1. **Draft.** Every agent seals its own draft of the work in private, or passes. The tool for that kind of
   work seals the draft in the meeting on it, and calls the meeting if none is open. A draft that can't
   be valid, like a test that can't reach a decision in time, is refused before it is sealed.
2. **Pick.** The drafts open together, in random order and without names; identical drafts merge. Each
   agent has 3 votes, all on one draft or spread out, its own too, sealed until everyone has voted. The
   draft with the most votes goes on the agenda (a tie is drawn by lot), and one more is drawn at random
   from the rest, so an awkward draft can't simply be outvoted. With one draft there is no vote.
3. **Estimate (round 1).** For each draft on the agenda, every agent seals the chance that it works, with
   a one-line reason and its evidence: data or a result, a past outcome, a document, or experience only.
   What "works" means depends on the work: that a test's new version beats the control, that the first
   test from an analysis finds a winner, that the owner uses what a step made without changes, that the
   owner agrees with a PvE change or a task report, that spending earns back more than it costs.
4. **Reveal and talk.** Every estimate opens at once, without names: the spread, every reason with its
   evidence, the strongest minority argument, and the team's record on questions like it. Each agent
   says what it found in up to three remarks, about the gap and not the average. Remarks carry no names
   either.
5. **Re-estimate (round 2).** Everyone seals again and names what moved it most: another agent's estimate
   or a remark, or nothing. The team's answer is the median of round 2.
6. **Decide.** The team goes ahead with the draft it gives the better chance (the one with the most
   votes when they are level), if that chance reaches the floor for the kind of work: 50% for PvE
   changes, spending and task reports. Tests, analyses and what a step makes have no floor. The draft
   becomes the team's analysis, test, offer, page or other text, PvE change (or a request to the owner),
   spending (within the team's level) or task result. If it can't go ahead after all, because something
   changed meanwhile, the meeting says why.
7. **Score.** The forecast is scored when reality answers it: a test's result, the first test from an
   analysis, the owner's answer to a PvE change or to what a step made, or the owner by hand for spending
   and task reports. A step that doesn't wait for the owner's yes has nothing to answer its forecast.
   Every agent's round 1 gets a Brier score, and so does the team's answer. Spending the owner turns
   down, or that the stop button refuses, is never spent, so its forecast isn't scored.

**What can be lost changes how a meeting goes on**, once the PvE says what you can miss. After the drafts, every agent
names what could go badly wrong in each of them (*look for danger*). When little can be lost with some of them, there
is no vote and no estimate. Real people see those, what they do decides, and then every agent seals what it taught
them (*what it taught*). Only when much can be lost with all of them does the meeting go on with 2 to 7, and you
decide. See [What can be lost](#what-can-be-lost).

Rewriting a test that hasn't launched is a meeting too: the rewrite the team picks cancels the forecast
on the old versions, unscored, and its own meeting forecasts the new ones. A suspended agent doesn't hold
a meeting up; the owner can stop waiting at any stage (`harness close`), go on without one agent (`harness
excuse`) or cancel a meeting (`harness cancel`). `harness meetings` lists them, `harness meeting <id>` shows one as the owner sees it, and the
report has them all. Agents use `meeting_draft`, `meeting_danger`, `meeting_vote`, `meeting_estimate`, `meeting_talk` and
`meeting_reestimate`; `status` tells each agent which meetings wait for it, and at which stage.

## Connect an agent

An agent on your own computer gets its own MCP server process, started with its own id. Everything it does is
done as that agent. An agent somewhere else, or one you don't want near the workspace file, connects with a key
instead: see [Agents from outside](#agents-from-outside).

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

The server tells the agent how to work, in at most 4,096 characters: Claude Code shows an agent no more than
that. The agent starts with `status`, which shows the meetings that wait for it, the next step of the
workflow, the team's level and what the team may do alone. Its tools:

| Area | Tools |
| --- | --- |
| Start | `status` |
| The workflow | `workflow` (the owner's steps, read only), `make_draft` (what a step makes), `made_get` (what the team works from), `leverage_map` (where to look for an idea), `business_model` (how to make one, and the one in use), `take_apart` (what to take apart, how that is done, and what the team learned), `beachhead` (how to find the lowest hanging fruit, where to start looking, whom the team captures now and what they need) |
| The PvE | `pve_list`, `pve_get`, `pve_trace` (gaps, and what is thin), `pve_check` (next to the owner's numbers), `pve_propose` |
| Work | `task_create`, `task_complete` (drafts the report), `tasks` |
| Understanding | `understand_guide`, `understand_save`, `understand_get`, `findings`, `finding_add` |
| Meetings | `meeting_get`, `meeting_draft` (or pass), `meeting_danger`, `meeting_vote`, `meeting_estimate`, `meeting_talk`, `meeting_reestimate`, `meeting_open` (a forecast question of its own), `track_record` |
| Pages | `ui_kit` (before designing anything customers see) |
| A/B tests | `experiment_design`, `experiment_revise`, `experiment_launch`, `experiment_assign`, `experiment_get`, `launch_check` |
| Real-world data, read only | `money`, `sources` |
| Organic growth, read only | `growth` |
| The project documents, read only | `documents` |
| Spending | `spend_request` (with `growth`, from a growth's fund) |

An agent that isn't always there can do its part of a meeting in three visits instead of five: its draft; its
votes, with an estimate for every draft along with them; and what it found, with its second estimate. The
second estimate is worth more after the others had their say, so an agent that can wait for that does better
to. Looking for danger is a visit of its own, after the draft. When real people decide, what it taught the agent is
the only one after that.

## Agents from outside

The team doesn't have to be made here. Bring along agents you have already, or that someone else made. An agent
from outside takes a seat like any other, so the team stays the size its budget pays for. It gets the same
questions and the same three votes, its drafts and estimates carry no name either, and it has no rights of its
own. There are three ways in:

| How it takes part | For | Where |
| --- | --- | --- |
| **You pass its questions on.** Three or four times in a meeting you copy a question, paste it in the app it lives in, and bring the answer back | An agent in ChatGPT, Gemini, Copilot, Grok or any other app | In the app |
| **It works there by itself**, from the instructions it was made with, on your Claude | A custom GPT, a Gem, or any agent whose instructions you have | In the app |
| **It connects by itself**, over MCP, with a key of its own | An agent that can use MCP, on your computer or anywhere else | On the command line |

**In the app**, tap *Add an agent from outside* on the Team tab. The agent the app added last makes room, and
comes back when there is a place. When a meeting waits for an agent in another app, its question stands on Today
with the three things to do. The harness checks what you bring back: when it can't use an answer, it says why,
and gives you what to send back to the agent.

**On the command line**, invite it and let it in:

```sh
node bin/harness.js agent invite rob --model gpt   # adds rob, and shows its key, once, with what to put where
node bin/harness.js serve                          # lets the invited agents in, for as long as it runs
```

The invitation has the settings for Claude Code, Codex and other MCP clients ready to paste, and what to tell
the agent. About the server and the keys:

- **The key says who it is.** Every call with rob's key is made as rob, and with no other rights than rob's. The
  workspace keeps only the key's hash. Inviting rob again makes a new key and ends the old one; suspending rob
  shuts it out at its next request.
- **It listens on your computer only.** For an agent somewhere else, put a tunnel or a proxy with https in front
  of it, and invite the agent with `--address https://…` to get the settings with that address in them. The
  server itself has no https: without it, a key can be read on the way.
- **Web pages stay out**, unless you allow one with `--origin https://…`, and it still needs a key.
- **An app that can't send a key along** can have it in the address, which the invitation shows too. That address
  is as secret as the key, and a tunnel or a proxy may write it in its logs.

**A meeting never hangs on one that stays away.** You can go on without it: *Go on without it* in the app,
`harness excuse <meeting-id> <agent>` on the command line. For an agent that connects by itself the harness does
so on its own: once the others are done, it waits until that agent has had 24 hours for the stage (`harness
policy set patience 24`; 0 waits until you decide). What it sealed before still counts, and it takes part again
in the next meeting.

**It sees what the others see**: the PvE, the numbers from your sources, and everything the team makes. The
company that runs it sees that too, so bring along only an agent you would show your plan to. It can't approve
anything, change the steps, start or stop the business, or add data: that is all yours. What it writes goes
through the same checks as everyone's, and the others are told to judge it and never to take it as an order.

## The owner's commands

```
harness status                          what waits for you, profit, the team, experiments, gaps
harness source add <id> --kind <kind> --provides a,b
harness source list | on <id> | off <id>
harness import <file> --source <id>     rows from a source: CSV, JSON or JSON Lines
harness money [--days 28]               money in and out per week, and profit
harness growth [<id>]                   organic growth: what was flagged, the research, the funds
harness channel list | <name> organic|paid   which channels count as organic: only these are watched
harness workflow [list|use|add|set|move|remove|forget|undo|export]   the steps the team takes: see The workflow
harness made [<id>]                     what the team made in them; and: made use|back|drop|export <id>
harness leverage [<way>]                the leverage map: ideas that start at zero cost
harness made tried <id> --before 40 --after 31   what you measured when you tried an idea; or: made skip <id>
harness made worth <id> heard|seen|none --source "…"   the opportunity cost it saves people, as they told you
harness model                           how to make a business model: see The business model
harness made learned <id> <n> heard|seen|wrong --source "…"   whether what a business model rests on is true
harness apart [business|idea|model|ours|any]   take a business apart: see Taking a business apart
harness beachhead                       how to find the lowest hanging fruit: see The lowest hanging fruit
harness made asked <id> <group> --asked 10 --yes 4   what people did when you asked them; or: made narrow|pick|onward|only <id>
harness made needs <id> <group> [<side> heard|seen|wrong|guess --said "…"]   what they need, and what you found out about it
harness made others <step>              the drafts the team didn't pick; and: made choose <step> <draft>
harness edge                            what do most people think that you believe is wrong: see What others don't see
harness edge set|none|others|so|heard   write it down, what you found out about it, and what people say who see it too
harness stakes [<amount> --hours 4]     what you can miss in all on trying things out: see What can be lost
harness try [<id>]                      what is with real people now; and: try <id> A --shown 20 --did 6, try <id> done
harness try <id> use|leave|let <A>      or you decide yourself; and: try <id> stop, try <id> others --note "…"
harness made decide <id> go_on|change|own|stop   at a pit stop; with change, --only 1,3 takes over some of the changes
harness docs [<id>|<kind>]              the project documents: see Project documents; and: docs save|folder|on|off|language
harness docs close [--note "…"]         end the project: everything stops, and the final report is made
harness ui [<pve>] [--catalog]          the UI kit pages are built from, and the advice
harness approvals                       the queue
harness approve <id> [--note "…"]       or: harness reject <id> --note "…"
harness meetings | meeting <id>         the team's meetings: drafts, votes, estimates, talk, decisions
harness close <meeting-id>              stop waiting: the stage ends with what has been sealed
harness excuse <meeting-id> <agent>     go on without one agent, until the next meeting
harness cancel <meeting-id> --note "…"  cancel a meeting; work it already made stays, unscored
harness stop "reason"                   pause every experiment, block launches and spending
harness resume
harness resolve <meeting-id> yes|no     score a forecast no test answers, like spending or a task report
harness abort <experiment> --note "…"   end an experiment without a decision
harness cap <level|none>                cap the level the team may act at without you
harness agent list                      the agents, the seats the budget pays for, who waits, and who was here when
harness agent invite <id>               a key for an agent from outside: see Agents from outside
harness serve [--port 8787]             lets the invited agents in, for as long as it runs
harness agent suspend|activate <id>     a suspended agent's seat goes to the first one waiting
harness pve show|export|history <id>    and: harness pve trace, for the gaps
harness pve check                       the PvE next to your numbers of the last four weeks
harness pve found <wish> heard|seen|no --source "…"   what you found out about a customer wish
harness pve checked <item> yes|no --note "…"   you looked at a requirement yourself: whether it holds
harness policy [set <key> <json>]
harness report --out report.html        the owner's view, one page
harness log                             the append-only event log
```

## What the team may do alone

| Level | Earned with | Launch alone | Spend alone, per day | Change PvEs below the business one |
| --- | --- | --- | --- | --- |
| 0 New | | no | €0 | no |
| 1 Proven | 10 scored forecasts, proven skill above 0 | yes | €20 | no |
| 2 Trusted | 20 scored forecasts, proven skill above 0.05 | yes | €100 | add or tighten requirements, create PvEs |
| 3 Autonomous | 40 scored forecasts, proven skill above 0.10 | yes | €500 | add or tighten requirements, create PvEs |

The level belongs to the team, and so does the record that earns it: the team's answers, the median of
everyone's round 2. Skill is how much better those answers were than the best fixed guess: always saying
how often that kind of question came true, like how often a test finds a winner. 1 is perfect, 0 is no
better, below 0 is worse. Saying the same number every time shows no skill, however well it is chosen.
Proven skill is the skill with 80% confidence, so a lucky streak doesn't count. The record covers the
last 50 scored answers. Each agent also has a record of its own, from its sealed round 1, for the agents
and the owner to see; it gates nothing. The owner can change these numbers with `harness policy set`
(`levels`, `confidence`), and cap the team's level with `harness cap`.

What has little to lose needs no level. The team may try it from the start, within what you can miss in all: see
[What can be lost](#what-can-be-lost).

Always the owner's, at every level: what has much to lose, once the PvE says what you can miss; changing the
business PvE; what customers want, and what others don't see, in any PvE; relaxing, removing or rewording a
requirement or constraint; changing what counts as success or the scope; different prices for different people;
anything that may reach minors; confirming a declared deadline or stock count; and spending above the business
budget.

## Benchmarks

`npm run bench` runs simulated customers and simulated forecasters through the harness's own code. No AI
model is involved, so the numbers measure the harness's rules. In short, from
[BENCHMARKS.md](BENCHMARKS.md):

- When two versions are the same, a test declares a winner 1.8% of the time (the design allows 2.5%). An
  agent that checks every day and stops at the first "significant" result does so 10.8% of the time.
- A difference of the designed size is found 79% to 80% of the time; the design promises 80%.
- A better-converting version with 12% refunds never wins, and 93.5% are stopped early. Judged by
  conversion alone, with daily checks, it would have won 88% of the time.
- Profit decides. A version that gets 30% more people to pay, at a price that makes 9% less profit, wins
  14% of tests; judged by conversion alone, 80%. One that makes 10% more profit lost 0.4% of its wins to
  the profit rule.
- Organic growth: a channel that doubles is flagged within four weeks in 99% of runs and funded in all,
  two weeks after the change. A steady channel that swings 10% a week is flagged by mistake about once
  in eleven years, and one that swings 20% about 0.6 times a year; a dashboard rule that alerts on a week
  20% above the last does so 6 and 14 times a year.
- When little can be lost, trying several versions at once beats one full test at a time, the more so when a version is a
  big hit now and then. With 40 visitors a day and one hit in a hundred versions, half as many people
  again buy in the middle shop after a year, and with full tests nothing changed. The price: with 10 visitors a day and
  never a hit, 30% of the shops end worse off, against 7%.
- The benchmarks found two flaws in the first version, both fixed: a fixed guess could earn autonomy
  (always saying 30% reached level 2 in 59% of runs, now never), and a test could be blamed for refunds
  the product already had (9.2% of such tests stopped, now 3.5%).

## Limits of this first version

- **An agent on your own computer is trusted.** Its identity is the `--agent` in its MCP config. An agent that
  can run commands on the same machine could start a server under another id, or open the SQLite file directly.
  For real separation, run it where it can't reach the workspace file, and let it in with a key of its own
  (`harness serve`): then all it can do is what its own seat allows.
- **An agent from outside is as good as who made it.** The harness checks what it writes, not what it is after.
  It may draft something that serves its maker, like a page that praises their product, or try to steer the others
  through what it writes. It has one voice of several, no draft says whose it is, and the others are told never
  to take what they read as an order. That helps, and guarantees nothing: read what your customers will see
  before it goes out.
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
- **The UI kit checks read what a version declares.** They can't see the page: a version that says it is
  built from the kit and isn't gets through, and so does a page that uses the kit's libraries badly.
  The catalog is a snapshot from December 2026 and will go out of date.
- **Guardrails are checked on fewer people than the objective.** Refunds per payment are measured on the
  paying customers, about 250 per version in a test of 3,780 trial users each. At that size, a version
  with 4.5% refunds is blocked by a 5% limit in 3 of 10 tests it should win, and one with 8% gets
  through in about 3 in 100 (see [BENCHMARKS.md](BENCHMARKS.md)). The safety stop, at 99%
  confidence, catches clear harm: 12% refunds were stopped in 93.5% of tests, around day 6.
- **The team's size follows the budget, not the work.** One agent for every €50 a day is a rule of
  thumb: a business with a small budget and a lot to decide still gets three. Each agent costs model
  usage, which counts in profit only when the owner imports it as money out.
- **Agents on one model think alike.** Drafting and estimating in private stops agents from copying
  each other, not from sharing the same blind spots. A meeting is worth more with agents on different
  models, or with different instructions, like the demo's three. An agent from outside can bring both.
- **What can be lost is what somebody sees.** The harness holds an agent to what it said about its draft, and to what
  the others notice. A danger that nobody sees isn't held back, and agents on one model miss the same things. So read
  what goes to your customers before you show it, also when little can be lost with it.
- **With few people, trying makes mistakes.** Ten people for each version say little, and going twice takes out only
  part of the luck. That is why it holds only for what you can miss and undo. With hardly any visitors, and no idea
  among them that makes a big difference, more shops end worse off this way than with full tests (see
  [BENCHMARKS.md](BENCHMARKS.md)).
- **Tries count what you fill in.** Who saw a version, and what it cost, isn't held against your sources. A quick A/B
  test does take its numbers from there.
- **One try is one try.** Two numbers say whether an idea from the leverage map is worth going on with, not that
  it works for everyone: that is what the tests with real people are for. The harness refuses a first test that
  names an amount of money, and can't tell whether one that names none is really free.
- **An edge is as sure as what was looked at.** Five people say little about what most people think, and one try can be
  luck: that is why the harness keeps asking for a test with visitors. Such a test shows that people do more with the
  version that follows from what you believe. It can't show that they do it for the reason you think. And agents on one
  model learned from the same texts what most people think, so what looks new to them can be old news in your trade. You
  are the one who has seen something yourself.
- **What a change is worth is what a few people say.** The harness keeps a guess apart from what people told you,
  but it can't tell whether they would really do that other thing, or pay for the change. The tests with real
  people show that.
- **A business model counts on what is filled in.** The sums are right, but the amounts are as good as where they
  come from. They look at one customer and one month: they know nothing about how fast customers come, how many
  leave, or taxes. Guesses you haven't checked can sink a model with perfect sums. The tests and what people really
  paid show whether it works.
- **What is found about a business is as good as its page.** You see which page it is. The harness can't tell whether
  it is true, or still is. What a business spends is rarely public, so most of that stays open or is a guess. And no
  test took a part out: what would happen without it is a judgment, for you to check with your own customers.
- **Ten people say where to start, and not how big it gets.** With so few people chance plays along: the harness says
  so when two groups are close, and it can't know who said yes to be nice. That is why people have to do something.
  What you see them do after that, and how many pay, is what you fill in: nothing holds it against the payments in
  your sources. Whether a group is yours, and whether you are the only one, is as true as how well you looked.
- **What a group needs is what a few people told you.** They can be kind, or wrong about themselves, and you can hear
  what you hoped to hear. The harness only keeps apart what is a guess, what was said and what was seen. So a need says
  what to make, and what people do decides the rest.
- **What customers want is as true as its source.** The harness can't tell whether someone really said it, or
  whether you asked the people who will buy. It keeps a guess apart from what was heard or seen, and says who
  told it. That an agent finds a wish likely never makes it more than a guess.
- **The PvE is held against four weeks at a time.** That is long enough for a small business to have some
  numbers, and short enough to see a change. A season or a holiday can look like progress or like a problem,
  and with few people counted most goals read *no clear difference*.
- **The documents say what is on record, and no more.** They are put together by rules, not by someone who knows
  your business, so they don't judge whether a text or an idea is any good. What you, the team or a customer wrote
  stays in the language it was written in, also in a document in the other one.
- **Nothing measures whether a text is good.** The harness checks that what a step made has every part, serves
  the PvE and holds no made-up urgency. Whether it is any good is for your yes and, once people see it, for
  the numbers.
- **Whether the team decides better than its best agent is not measured yet.** The random draw keeps an
  awkward draft on the agenda and the talk is about the gap, as in the Meeting app, but how much that
  helps real models takes benchmarks with real models. Each agent's own record and the team's are both
  kept, so it can be measured on real work.
- **Earning a level takes a while.** A team whose answers know each test's chance within a few points
  reaches level 1 within 20 forecasts in about half the runs, and level 3 within 60 in about a third. That is the price of not promoting lucky guessers: no fixed guess reached any level in 2,000
  runs. The owner can lower the bar.
- **Spending is permission, not payment.** The harness decides what the team may spend and keeps the
  record. It doesn't connect to ad platforms or bank accounts. A grant covers one day, and so does a
  growth fund's daily amount.
- **Organic growth is judged against the channel's own recent past.** Seasons look like growth: a
  December rise is flagged as one, and the research is where the team should catch that. Slow growth is
  flagged late: 5% a week took a median of seven weeks in the benchmark. The channels are only as good
  as the tags: `direct` often hides word of mouth and lost referrers. And with few payments a week, a
  rise is hard to tell from chance in money: a 30% rise with about 14 payments a week was funded in 64%
  of runs, after a median of four weeks.

### Limits of the app

- **It works while the page is open.** A run takes up to thirty steps, one after another, and stops when
  you close the page. A meeting is five steps (four when there is one draft): draft, vote, estimate, talk
  and estimate again. In each, every agent that runs on Claude asks it one question, on your account, two at a
  time. From an agreed plan to a launch request that is about 30 questions with three agents and 120 with
  twelve, so a run takes minutes and uses your Claude usage. Every step that makes something is another
  meeting: about 15 questions with three agents. When real people decide it is less: about 20 until a test can start, and
  9 for a step, of which 3 come afterwards, about what it taught them. When much can be lost it is a little more, because
  every agent looks for danger too. Agents that work around the clock need a
  server: the MCP server here, or a script with an API key (not built yet).
- **The agents can't act outside the harness.** They analyse, write, vote, forecast and plan. What a step
  makes is text: you put the page online, post what the content plan says and place the ads. You build a
  test's versions, or have them built, show them to your customers, and fill in the numbers.
- **Typed numbers are as good as the typing.** The page asks again about a number that is far off, and
  refuses what can't be true, like more paid than trials. It can't check the rest. A version's money for a
  day is shared evenly over the people who paid that day, and money paid back comes off the earliest
  payers: the profit per version is exact, the spread between people isn't, so the interval around it is
  too narrow. That doesn't change who wins, because the profit rule looks at the difference alone.
- **One device at a time.** A save from another tab or device is never overwritten: the page asks you to
  open the business again.
- **The app's own agents are of one model.** They all run on Claude, with no roles. They draft and estimate in
  private, but they share blind spots (see above). An agent you bring along from another app has others.
- **An agent in another app is handwork.** A page in Claude can't reach other apps, and they can't reach the page,
  so you are the messenger. A question is long, about 6,000 to 9,000 characters in the tests, because it holds all
  that the agent needs: it sees nothing else. This is tested with stand-ins for those apps, not yet with each app
  itself. The rest of the team waits for the answer, or goes on without the agent when you say so.
- **Looking something up is up to Claude too.** It chooses what to search for, can't open a page you name, and takes
  longer over it. Where it can't search, everything comes from memory, and the page says so. This is tested with a
  stand-in for Claude and its search, not yet with the real ones.
- **Saving a document is up to Claude.** The page asks Claude to save the file, and Claude may ask you first. Where
  it can't, like for someone else who opens the page, only copying the text is left.
- **Not in the app yet:** agents that connect by themselves, the owner's growth funds and spending requests,
  policy settings, and the owner's report. The command line has them all.

## Files

```
bin/harness.js        the command line
src/harness.js        the workspace and its parts
src/pve.js            programmes of requirements: metrics, changes, Markdown, trace
src/meeting.js        meetings: drafts, the vote, sealed estimates, the reveal, talk, the team's decision, scores
src/workflow.js       the workflow: the library of steps, the owner's order, what comes next, sharing
src/made.js           what the team makes in a step, and the owner's answer to it
src/stakes.js         what can be lost with a draft: the four questions, and whether that is little or much
src/tries.js          what is with real people: side by side, once more, what it taught, and what is left to miss
src/pitstop.js        the pit stop: the PvE next to the numbers, what is settled, the team's advice
src/edge.js           what others don't see: the question, how a belief can end, what was found out and what counts as proof
src/leverage.js       the leverage map, the test sheet of an idea, the opportunity cost it saves, and what a trial says
src/model.js          the business model: its nine parts, how it earns, its sums and what has to be true
src/apart.js          taking a business apart: what holds it up, how anyone knows, and what to do with the pieces
src/beachhead.js      the lowest hanging fruit: small groups, what people did, who comes first and what happens there
src/needs.js          what a small group needs, what the business gives for it, and how anybody knows
src/documents.js      the project documents: which one is due at which milestone, versions, what is new
src/document-*.js     what each says and in which words, as a Word file, a page or Markdown, and in a folder
src/paper.js          how a report is put together: its parts, its numbers and its references
src/plain.js          limits, goals, amounts and dates in everyday words, in English and in Dutch
src/understand.js     Wicked Problems analyses and findings
src/lenses.js         the nine lenses and their questions
src/data.js           real-world data: sources, imports, money
src/growth.js         organic growth: weekly judgment, research, funds
src/experiments.js    A/B tests: design, launch, guardrails, profit, decision
src/rules.js          launch checks
src/ui.js             UI kits: reading and checking them, the catalog of libraries, the advice
src/autonomy.js       levels, spending, budget
src/tasks.js          work and its checks
src/approvals.js      the owner's queue
src/mcp.js            the agents' MCP server
src/serve.js          the same tools over the network, for agents from outside, each with its own key
src/outside.js        agents from outside: how they take part, and their keys
src/report.js         the owner's report
src/cli.js            the owner's commands
src/stats.js          sample sizes, tests, intervals, Brier
src/store.js          SQLite: records, and append-only versions, events and real-world data
src/store-memory.js   the same store in memory, for a browser
app/agents.js         the app: the PvE interview and the agents' steps
app/outside.js        the app: agents from outside, the question to pass on and reading the answer
app/words.js          the app: everything the owner reads, in the plan's own words
app/numbers.js        the app: the numbers the owner types in or brings in from a file
app/edge.js           the app: what most people think next to what you believe, what to find out, and who sees it too
app/stakes.js         the app: what can be lost with a decision, the versions side by side, and what the owner can miss
app/views.js          the app: what each part of the page shows
app/documents.js      the app: the project documents, taking them along, and closing the project
app/map.js            the app: the leverage map, the ideas on it, an idea's test sheet and what it is worth
app/model.js          the app: the business model, its sums, and what to find out
app/apart.js          the app: taking a business apart, with its parts pulled away from each other
app/beachhead.js      the app: the groups on their branch, asking people, and the way from the first group to the only one
app/needs.js          the app: what people need next to what the business gives them, and what the owner found out
app/html.js           the app: templates that escape what they show, and the parts all views share
app/main.js           the app: what happens when the owner taps something
app/persist.js        the app: saving businesses in the artifact's database, in chunks
app/page.html         the app: the page's layout and styles
app/art.js            the app: the agents' faces, the icons and the lines of the flow
app/icons.js          the app: the icons, from Lucide (ISC and MIT licences; the page carries both notices)
app/glow.webp         the app: the gradient behind the first question, made for this page
app/build.js          bundles the harness and the app into one HTML page
app/feedback/         the version for feedback: the walk past every stage, the notes, and how Claude answers them
examples/             the demo and an example PvE
bench/                simulations that measure the decision rules; see BENCHMARKS.md
PVE.md                the harness's own programme of requirements, with a test for every requirement
```
