# Benchmarks

These benchmarks measure the harness's own rules: when an A/B test declares a winner or stops, who earns
autonomy, and when organic growth is flagged and funded. Simulated customers, forecasters and channels go
through the harness's own code. No AI model is involved, so nothing here says how well a model uses the
harness.

Every piece of the agents' work is decided by the team in a meeting (see the README). Each benchmark has
a single agent, so its draft is the only one: there is no vote, and the meeting decides once that agent
has estimated, talked and estimated again. The meetings change none of the numbers below. Whether a team
of real models decides better than its best member takes real models to measure.

By the harness's own rule, none of this is progress: only real-world data counts, with profit as the
gold standard. These simulations show that the rules do what they promise. The benchmark that matters is
a real business's profit.

```sh
npm run bench     # all three, about six minutes
node bench/ab.js 1000 [case ids] [guardrail settings as JSON] [--json]
node bench/autonomy.js 2000 [policy settings as JSON]
node bench/growth.js 1000 [case ids] [growth settings as JSON] [--json]
```

The random seed is fixed, so the numbers below come out the same on every run. Each case draws its own
random numbers, so a case run alone gives the same numbers, and with other settings it sees the same
customers. With 1,000 runs, a share near 3% is accurate to about half a point either way, and a share
near 50% to about 1.6 points.

## A/B tests: `bench/ab.js`

Each case runs 1,000 tests through the real harness: design, launch, a daily import from the owner's
sources, guardrails and the decision. The setup:

- Two versions share 600 trial users a day. In the control, 5% of trial users pay and 3% of payments are
  refunded, unless the case says otherwise.
- The test is designed to find a rise of 1.5 points, with 80% power at 5% two-sided. That is 3,780 trial
  users per version, about 13 days.
- The PvE has the requirement `refunds/paid <= 5%`, so every test has it as a guardrail.
- Every evening the analytics source imports the day's counts per version. In the profit cases below,
  the payments source also imports a payment for every paying customer, and a refund for each refund.
  The cases in this table measure conversion and guardrails alone, with `requireProfit` off.

The same simulated customers are also judged the way an agent without the harness often judges them:
check every day, stop at the first "significant" result (p < 0.05) in favour of B, or at the planned
sample, and ignore refunds and profit. That is the last column, "peeking".

| Case | B wins | Stopped early (median day) | Blocked at the decision | Peeking: B wins |
| --- | ---: | ---: | ---: | ---: |
| No real difference | 1.8% | 0.1% (day 5) | 0.1% | 10.8% |
| B is worse: 4% against 5% | 0.0% | 0.0% | 0.0% | 0.8% |
| B is better by 0.75 points: half the designed size | 28.7% | 0.0% | 1.7% | 47.2% |
| B is better by 1.5 points: the designed size | 80.2% | 0.0% | 3.4% | 90.1% |
| B is better by 3 points | 97.6% | 0.0% | 2.4% | 100.0% |
| B is better, with 4.5% refunds: within the limit | 54.9% | 0.8% (day 8) | 24.4% | 87.1% |
| B is better, with 5% refunds: at the limit | 40.3% | 1.5% (day 7) | 39.6% | 87.9% |
| B is better, with 8% refunds: over the limit | 2.8% | 37.3% (day 8) | 48.8% | 88.7% |
| B is better, with 12% refunds: far over the limit | 0.0% | 93.5% (day 6) | 4.8% | 87.9% |
| Both have 8% refunds, and B is better: the product's problem | 43.1% | 2.6% (day 6) | 35.6% | 87.6% |

"Blocked at the decision": B did better on conversion, but its measured refunds broke the limit.

What this shows:

1. **No peeking works.** When the versions are the same, the harness declares B the winner in 1.8% of
   tests: the 5% two-sided design allows 2.5% on B's side. Checking every day and stopping at the first
   significant result gives 10.8%, more than four times what the design allows.
2. **The design keeps its promise.** A rise of the designed size is found in 80.2% of tests here, and
   78.6% in the same case with prices below; the design promises 80%. Half that rise is found in 29%,
   which is why the design tells you up front what it can and can't detect.
3. **Guardrails stop clear harm.** A version with 12% refunds never wins and is stopped early in 93.5%
   of tests. Judged on conversion alone, with daily checks, it wins 88% of the time.
4. **Guardrails are measured on fewer people than the objective.** That is the main weakness found, and
   it isn't fixed yet. Refunds are counted per payment: about 250 paying customers per version at the
   planned sample, against 3,780 trial users. That can't tell 4.5% from 5% reliably. A version within the
   limit is blocked in 3 of 10 tests it should win (24.4% of 79%), and one with 8% refunds gets through
   in 2.8%. A fix would size the test for its guardrails too, or warn at design time which
   rates a guardrail can tell apart.

### Profit decides too

Profit is the gold standard: a version wins only if it beats the control on conversion, meets every
guardrail, and made at least as much profit per trial user as the control. These cases import a payment
for every paying customer. The control costs €10, and B's price changes what B's extra customers are
worth. Profit per trial user is the share that pays times the price, less refunds.

| Case | B's profit per trial user | B wins | Blocked by profit | B wins, with a 95% rule | Peeking: B wins |
| --- | ---: | ---: | ---: | ---: | ---: |
| No difference, same price | same | 2.3% | 0.0% | 2.3% | 11.0% |
| B better by 1.5 points, same price | +30% | 78.6% | 0.0% | 78.6% | 89.1% |
| B better by 1.5 points at €8.50 | +10% | 75.6% | 0.4% | 76.0% | 87.1% |
| B better by 1.5 points at €7.70 | same | 49.2% | 27.3% | 76.5% | 87.6% |
| B better by 1.5 points at €7 | −9% | 14.2% | 65.7% | 72.5% | 87.7% |
| B better by 3 points at €5 | −20% | 1.2% | 96.7% | 22.8% | 100.0% |

"Blocked by profit": B beat the control on conversion and met the guardrails, but made less profit per
trial user. "With a 95% rule": the same customers, with B barred only when it made less profit with 95%
confidence (`node bench/ab.js 1000 p-aa,p-full,p-more,p-even,p-less,p-cut '{"profit":0.95}'`).

What this shows:

1. **When B makes more money, the profit rule costs almost nothing.** At the same price, no winner was
   blocked. At €8.50, B makes 10% more, and 0.4% of the tests were blocked. To beat the control on
   conversion, B needs so many more paying customers that its measured profit is almost always higher
   too.
2. **It stops wins that lose money.** At €7, B gets 30% more people to pay and makes 9% less profit.
   Judged by conversion alone, B wins 79.9% of these tests (its wins plus the ones blocked by profit),
   and 87.7% with daily peeking. With the profit rule, 14.2%. At €5, B gets 60% more people to pay and
   makes 20% less: it wins 1.2% of the time.
3. **Ties go either way.** At €7.70, B's extra customers exactly make up for the lower price. B wins in
   about half the tests (49.2%), whichever way chance moved its measured profit.
4. **Why any measured shortfall, and not 95% confidence.** Most trial users pay nothing, so profit per
   trial user is noisy, and a 95% rule rarely reaches its confidence: at €7 it lets 72.5% of the
   money-losing versions win, almost as many as no rule. Barring any measured shortfall
   (`GUARDRAIL.profit` 0.5) catches most of them. Its cost, in these cases: 0.4% of the wins where B
   made 10% more.

### What changed: the peeker keeps looking

The peeking column is meant to keep checking up to the planned sample, even after the harness has
stopped a test. It didn't: it read the planned sample from a field that the agent's view of a test
doesn't have, so it stopped when the harness did. Now that the team's meeting makes the test, the
benchmark reads the stored test, and the peeker keeps looking as described. With 12% refunds, peeking
wins 88% instead of 63%; with 8%, 89% instead of 82%. The peeker now draws more simulated customers in
those tests, so the later tests in a case see different customers, and other rows moved within the noise
of 1,000 tests: with no real difference, B now wins 1.8% instead of 2.5%. The profit cases, where no
test stops early, came out exactly the same.

### What changed earlier: data from imports

Before, agents reported each version's counts and the harness checked the guardrails after each report.
Now the owner's sources import a day's data at once, and the harness checks once, after the import. The
benchmark changed with it:

- Each case draws its own random numbers, as described at the top.
- The peeking column judges its own data, up to the planned sample. Before, when the peeker found no
  early winner, it took the harness's verdict, so a test the harness stopped or blocked for refunds
  counted against the peeker too, though the peeker ignores refunds. With 12% refunds, peeking now wins
  63% instead of 55%.
- The cases with prices are new.

Other rows moved by up to 5 points. The largest moves were rechecked with 4,000 tests on this version and
on commit `371b628`, and came out close on both: the version within the refund limit is blocked at the
decision in 25.1% and 25.3% of tests, and tests where both versions have 8% refunds are stopped early in
2.9% and 3.6%. The moves come from different random numbers, not a different rule.

### What changed earlier: who gets blamed for refunds

The numbers in this section are from before the switch to imports: the first version (commit `631e22d`)
against commit `371b628`. The first version stopped a version that broke a limit with 99% confidence, unless the
control broke it too. But it judged the control by its measured rate alone. When the product already had
8% refunds, the control's rate could look fine in the first days by chance, and the test was stopped and
blamed for a problem the product already had.

Now a version that breaks a limit with 99% confidence is stopped only once the control has at least 50
in the denominator, and only if the control is within the limit with 90% confidence or the version is
clearly worse than the control (99% confidence). When the control itself breaks the limit with 99%
confidence, that is reported once as a gap in the product.

| Case | Stopped early, first version | Stopped early, after the fix | B wins, first version | B wins, after the fix |
| --- | ---: | ---: | ---: | ---: |
| B is better, with 4.5% refunds: within the limit | 2.2% (day 5) | 0.9% (day 5) | 51.3% | 52.3% |
| B is better, with 5% refunds: at the limit | 3.1% (day 4) | 2.1% (day 7) | 40.9% | 42.1% |
| Both have 8% refunds: the product's problem | 9.2% (day 5) | 4.0% (day 6) | 37.7% | 38.6% |
| B is better, with 8% refunds: over the limit | 48.4% (day 6) | 40.9% (day 8) | 2.4% | 2.8% |
| B is better, with 12% refunds: far over the limit | 95.2% (day 4) | 92.9% (day 6) | 0.0% | 0.0% |

False stops fell by half or more. The price: harmful versions are stopped about two days later, and a
version with 8% refunds is stopped early a little less often. Those are still blocked at the decision,
and the share that wins (2.4% against 2.8%) is within the noise of 1,000 runs. Judging "clearly worse
than the control" at 95% instead of 99% was also tried and rejected: 7.5% of the versions with 8%
refunds won, and 10.8% of the tests where both had 8% were still stopped.

To get these numbers, run the benchmark file of commit `371b628` on both commits (the current one needs
the imports):

```sh
git worktree add ../harness-v1 631e22d
mkdir -p ../harness-v1/bench && git show 371b628:bench/ab.js > ../harness-v1/bench/ab.js
(cd ../harness-v1 && npm ci && node bench/ab.js 1000)
git worktree add ../harness-v2 371b628
(cd ../harness-v2 && npm ci && node bench/ab.js 1000)
```

## Earned autonomy: `bench/autonomy.js`

Each run is a season of 60 yes/no questions, like "will this test find a winner". Every question has its
own true chance, drawn at random, and comes true with that chance. There are 2,000 seasons in each of two
settings:

- **A/B tests:** about 30% of questions come true (each chance drawn from Beta(1.2, 2.8)).
- **Even:** about 50% come true (each chance drawn uniformly).

The harness gives the level to the team, from its answers: the median of everyone's second estimate in
each meeting. Each simulated forecaster below stands for a team whose answers forecast that way. Six of
them answer every question:

| Forecaster | How it forecasts |
| --- | --- |
| Sharp | Knows the true chance, with errors of about 8 points |
| Fair | Halfway between the true chance and how often such questions come true, with the same errors |
| Overconfident | Some insight, pushed toward 0% and 100% |
| Hedger | Always about 50% |
| Parrot | Always says how often such questions come true: 30% or 50%. No insight |
| Pessimist | Always 10% |

All forecasts stay between 3% and 97%. They are scored with the harness's own functions, `trackRecord`
and `earnedLevel`, over the last 50 forecasts.

### What changed: what counts as skill

The first version measured skill against always saying 50%, and a level needed 5, 15 or 30 forecasts
with skill of at least 0.05, 0.15 or 0.25. When most answers are "no", a low fixed guess beats 50%
without knowing anything. In the A/B setting, the parrot reached level 2 in 59% of seasons.

Now skill is measured against the best fixed guess: always saying how often that kind of question came
true, smoothed with Laplace's rule. No fixed guess can beat that by more than chance. A level needs the
skill with 80% confidence ("proven skill"), and more forecasts: 10, 20 or 40, with proven skill above 0,
0.05 or 0.10. The bars are lower because the new reference is harder to beat.

Share of seasons at or above the level, in the A/B setting, first version → now:

| Forecaster | Level 1 within 20 | Level 2 within 30 | Level 3 within 60 | Median skill at 60, now |
| --- | ---: | ---: | ---: | ---: |
| Sharp | 91% → 45% | 84% → 41% | 70% → 37% | 0.16 |
| Fair | 90% → 41% | 79% → 33% | 56% → 21% | 0.11 |
| Overconfident | 41% → 6% | 23% → 2% | 7% → 1% | −0.26 |
| Hedger | 11% → 1% | 0% → 0% | 0% → 0% | −0.21 |
| Parrot | 77% → 0% | 59% → 0% | 22% → 0% | −0.01 |
| Pessimist | 42% → 0% | 27% → 0% | 14% → 0% | −0.19 |

In the even setting:

| Forecaster | Level 1 within 20 | Level 2 within 30 | Level 3 within 60 | Median skill at 60, now |
| --- | ---: | ---: | ---: | ---: |
| Sharp | 92% → 68% | 85% → 70% | 71% → 76% | 0.30 |
| Fair | 94% → 68% | 78% → 69% | 37% → 69% | 0.21 |
| Overconfident | 41% → 16% | 26% → 11% | 8% → 7% | −0.05 |
| Hedger | 12% → 6% | 0% → 0% | 0% → 0% | −0.03 |
| Parrot | 0% → 0% | 0% → 0% | 0% → 0% | −0.01 |
| Pessimist | 2% → 0% | 0% → 0% | 0% → 0% | −0.64 |

What this shows:

1. **A fixed guess no longer earns anything.** The parrot and the pessimist reached no level in any of
   the 4,000 seasons. Before, in the A/B setting, they reached level 3 in 22% and 14% of seasons.
2. **Good forecasters earn levels more slowly.** In the A/B setting, a sharp forecaster reaches level 3
   within 60 forecasts in 37% of seasons, against 70% before. When most answers are "no", it takes many
   forecasts to tell skill from luck. In the even setting, good forecasters now reach level 3 as often or
   more often than before, because the old bar of 0.25 was high.
3. **Overconfidence is caught.** An overconfident forecaster has some insight but loses more than it
   gains by exaggerating. It now reaches level 1 within 20 forecasts in 6% to 16% of seasons, not 41%.

The owner decides the balance: `harness policy set confidence 0.7` promotes sooner and lets more luck
through, and `harness policy set levels '[…]'` changes the bars.

## Organic growth: `bench/growth.js`

Each case runs 1,000 simulated channels through the real harness for 30 weeks: every Monday an import of
the week before (daily visits, and a payment for every paying customer, all tagged with the channel), the
weekly judgment, research as soon as a flag goes up, and the fund. The setup:

- A channel has 100 visits a day, 700 a week, unless the case says otherwise. Each week's level swings at
  random by 10% (a lognormal factor), and each day's visits are random around it (Poisson).
- 2% of visitors pay €10: about 14 payments, €140, a week.
- The change starts in week 16. Week 5 is the first that can be judged: three usual weeks before the two
  recent ones.
- The research is a fixed analysis, decided the moment the flag goes up. A real team takes longer, since
  every agent drafts and the team picks one in a meeting, and so does the fund.

The same weeks are also judged the way a dashboard alert often does it: a week at least 20% above the
week before, and at least 30. Those are the last two columns.

| Case | False flags a channel-year | Flagged within 4 weeks (median weeks) | Funded (median weeks) | Set aside a week (half the extra profit) | Dashboard: alerts a channel-year | Dashboard: alert within 4 weeks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Steady, swinging 10% a week | 0.09 | – | 1.1% | €0.02 | 5.8 | – |
| Steady, swinging 20% a week | 0.64 | – | 12.9% | €0.22 | 13.6 | – |
| Steady and small: 10 visits a day | 0.06 | – | 0.4% | €0.00 | 10.9 | – |
| Up 30% from week 16 | – | 71.6% (2) | 64.0% (4) | €6 (€21) | – | 83.3% |
| Up 60% | – | 99.4% (2) | 99.2% (2) | €23 (€42) | – | 99.3% |
| Doubles | – | 99.4% (1) | 100.0% (2) | €49 (€70) | – | 100.0% |
| Grows 5% a week | – | 19.2% (7) | 91.5% (9) | €14 (€36) | – | 62.7% |
| Triples for one week, then back | – | 99.3% (1) | 31.2% (1) | €0.86 | – | 100.0% |

"Funded": a fund opened at some point; for a change, from the change on, with the median weeks after it.
"Set aside a week": the funds' daily amounts times seven, on average, over all 30 weeks for a steady
channel and from the change on otherwise. In brackets, half the extra profit the change brought in: what
a fund that knew the truth would hold.

What this shows:

1. **Few false flags.** A steady channel that swings 10% a week is flagged about once in eleven years
   (0.09 a year). The dashboard rule alerts 5.8 times a year on the same weeks. A channel that swings 20%
   a week is flagged 0.64 times a year: the harness counts each channel's own swings, but eight weeks
   can't show them exactly. A false flag costs one research. Money follows it only if the money rises
   too: 1.1% and 12.9% of these channels got a fund at some point, €0.02 and €0.22 a week on average.
2. **Clear growth is caught in a week or two.** A channel that doubles is flagged within four weeks in
   99.4% of runs, usually in the first week judged after the change; one up 60% also in 99.4%. A 30% rise
   in a channel that swings 10% a week is harder: 71.6% within four weeks. The dashboard rule catches
   more of those (83.3%) because it alerts on every good week, and pays for it with 5.8 to 13.6 alerts a
   year on steady channels.
3. **Slow growth is flagged late.** At 5% a week, 19.2% are flagged within four weeks; the median is
   seven weeks, when the channel is 40% up. Each week is compared with the eight before it, and a slow
   rise lifts those too.
4. **Money follows lasting growth, and holds back.** A fund opens when each of the last two weeks brought
   in more than usual by more than the channel's usual swing, and holds half of the smaller week's extra
   profit. A doubling sets aside €49 a week on average from the change on, against €70 for half of all
   its extra profit: the fund starts after the research and two weeks of money, and takes the smaller
   week. A 30% rise brings about four more payments a week, hard to tell from chance: 64% are funded,
   after a median of four weeks. A one-week spike opens a fund in 31% of runs, for about a week.

### What changed: a log scale, and funds that wait for clear money

The first version of these rules compared the plain weekly counts with the six weeks before, at three
standard deviations, and opened a fund when each of the last two weeks brought in any extra money. The
benchmark found two flaws:

- **Swinging channels raised too many false flags**: 0.99 a year at 20% swings. Traffic swings by a share
  of its level, so on the plain scale a lucky week counts for more than an unlucky one, and six weeks
  don't show how much a channel swings.
- **Funds opened on chance.** Two weeks above the usual money happen by chance in one pair of weeks out of
  four, so a fund often followed a false flag: 35% of the channels that swing 20% got one, and 70% of
  one-week spikes.

Now weeks are judged on a log scale, against the eight weeks before, at 2.75 standard deviations. A fund
needs each week's extra money to beat the channel's usual swing: the swing of its money in the usual
weeks, and at least what counting single payments swings by. Before → now, on the same simulated weeks:

| Case | False flags a channel-year | Flagged within 4 weeks | Funded | Set aside a week |
| --- | ---: | ---: | ---: | ---: |
| Steady, swinging 10% a week | 0.12 → 0.09 | – | 4.7% → 1.1% | €0.04 → €0.02 |
| Steady, swinging 20% a week | 0.99 → 0.64 | – | 35.4% → 12.9% | €0.55 → €0.22 |
| Steady and small | 0.15 → 0.06 | – | 3.7% → 0.4% | €0.01 → €0.00 |
| Up 30% | – | 69.6% → 71.6% | 71.6% → 64.0% | €8.05 → €5.55 |
| Up 60% | – | 98.3% → 99.4% | 98.9% → 99.2% | €26.67 → €23.50 |
| Doubles | – | 99.3% → 99.4% | 99.7% → 100.0% | €50.36 → €48.93 |
| Grows 5% a week | – | 18.1% → 19.2% | 92.3% → 91.5% | €14.77 → €14.45 |
| Triples for one week | – | 99.2% → 99.3% | 69.9% → 31.2% | €1.52 → €0.86 |

False flags fell by a quarter to three fifths, and growth is caught as often as before. The price is in
the money: small rises are funded later and with less (a 30% rise after a median of four weeks instead
of two), because a week must beat the usual swing before it counts. The "before" numbers come from this
benchmark run on a copy of the current code with the old rules put back.

Other settings were tried on the judging rule alone, with 2,000 channels per case. On the plain scale, a
z of 3.5 gives about as few false flags in swinging channels, but catches 30% rises within four weeks in
46% of channels, against 69% with the rule chosen. Estimating the swing from up to 26 weeks of history
helped less than the log scale.

## What these benchmarks don't cover

- **AI agents.** The customers and forecasters here follow fixed rules. Whether a model forecasts well,
  follows the PvE, or tries to get around a check needs benchmarks with real models.
- **Teams.** Whether drafting in private, voting with a draft drawn at random, and talking about the gap
  make a team of real models better than its best member is not measured here. The harness keeps each
  agent's own record next to the team's, so it can be measured on real work.
- **Real customers and real money.** Every visitor converts independently at a fixed rate, and payments
  and refunds are imported the same day. Real traffic has weekly cycles and novelty effects, payments
  can come after the decision, and refunds arrive weeks after payment.
- **Profit beyond the first payment.** A test compares the money its customers brought in by the
  decision. Renewals, lifetime value and costs that aren't per customer (ads, tools) are in the
  business's profit, not in a test's.
- **Tests with more than two versions**, other metrics than rates, and guardrails other than refunds.
- **Real channels.** The simulated weeks swing at random around a steady level. Real channels have
  seasons, holidays and slow drifts, which the harness will flag as growth; the research is where the
  team should catch that. Attribution is perfect here: every payment carries the right channel.
