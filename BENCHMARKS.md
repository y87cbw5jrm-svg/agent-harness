# Benchmarks

These benchmarks measure the harness's own rules: when an A/B test declares a winner or stops, and who
earns autonomy. Simulated customers and simulated forecasters go through the harness's own code. No AI
model is involved, so nothing here says how well a model uses the harness.

```sh
npm run bench     # both, about 30 seconds
node bench/ab.js 1000 [case ids] [guardrail settings as JSON] [--json]
node bench/autonomy.js 2000 [policy settings as JSON]
```

The random seed is fixed, so the numbers below come out the same on every run. With 1,000 runs, a share
near 3% is accurate to about half a point either way, and a share near 50% to about 1.6 points.

## A/B tests: `bench/ab.js`

Each case runs 1,000 tests through the real harness: design, launch, daily counts, guardrails and the
decision. The setup:

- Two versions share 600 trial users a day. In the control, 5% of trial users pay and 3% of payments are
  refunded, unless the case says otherwise.
- The test is designed to find a rise of 1.5 points, with 80% power at 5% two-sided. That is 3,780 trial
  users per version, about 13 days.
- The PvE has the requirement `refunds/paid <= 5%`, so every test has it as a guardrail.

The same simulated data is also judged the way an agent without the harness often judges it: check
every day, stop at the first "significant" result (p < 0.05) in favour of B, and ignore refunds. That is
the last column, "peeking".

| Case | B wins | Stopped early (median day) | Blocked at the decision | Peeking: B wins |
| --- | ---: | ---: | ---: | ---: |
| No real difference | 2.7% | 0.2% (day 5) | 0.3% | 9.8% |
| B is worse: 4% against 5% | 0.0% | 0.1% (day 10) | 0.0% | 0.7% |
| B is better by 0.75 points: half the designed size | 30.4% | 0.1% (day 6) | 1.3% | 45.8% |
| B is better by 1.5 points: the designed size | 78.8% | 0.2% (day 5) | 2.6% | 88.9% |
| B is better by 3 points | 97.5% | 0.0% | 2.5% | 100.0% |
| B is better, with 4.5% refunds: within the limit | 52.3% | 0.9% (day 5) | 28.8% | 87.4% |
| B is better, with 5% refunds: at the limit | 42.1% | 2.1% (day 7) | 37.8% | 86.1% |
| B is better, with 8% refunds: over the limit | 2.8% | 40.9% (day 8) | 46.5% | 77.1% |
| B is better, with 12% refunds: far over the limit | 0.0% | 92.9% (day 6) | 5.4% | 55.0% |
| Both have 8% refunds, and B is better: the product's problem | 38.6% | 4.0% (day 6) | 38.9% | 85.3% |

"Blocked at the decision": B did better on conversion, but its measured refunds broke the limit.

What this shows:

1. **No peeking works.** When the versions are the same, the harness declares B the winner in 2.7% of
   tests: the 5% two-sided design allows 2.5% on B's side. Checking every day and stopping at the first
   significant result gives 9.8%, almost four times as many false winners.
2. **The design keeps its promise.** A rise of the designed size is found in 78.8% of tests; the design
   promises 80%. Half that rise is found in 30%, which is why the design tells you up front what it can
   and can't detect.
3. **Guardrails stop clear harm.** A version with 12% refunds never wins and is stopped early in 93% of
   tests. Judged on conversion alone, with daily checks, it wins 55% of the time.
4. **Guardrails are measured on fewer people than the objective.** That is the main weakness found, and
   it isn't fixed yet. Refunds are counted per payment: about 250 paying customers per version at the
   planned sample, against 3,780 trial users. That can't tell 4.5% from 5% reliably. A version within the
   limit is blocked in about a third of the tests it should win (28.8% of 81%), and one with 8% refunds
   gets through in 2.8%. A fix would size the test for its guardrails too, or warn at design time which
   rates a guardrail can tell apart.

### What changed: who gets blamed for refunds

The first version (commit `631e22d`) stopped a version that broke a limit with 99% confidence, unless the
control broke it too. But it judged the control by its measured rate alone. When the product already had
8% refunds, the control's rate could look fine in the first days by chance, and the test was stopped and
blamed for a problem the product already had.

Now a version that breaks a limit with 99% confidence is stopped only once the control has at least 50
in the denominator, and only if the control is within the limit with 90% confidence or the version is
clearly worse than the control (99% confidence). When the control itself breaks the limit with 99%
confidence, that is reported once as a gap in the product.

| Case | Stopped early, first version | Stopped early, now | B wins, first version | B wins, now |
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

To get the first version's numbers, run the same benchmark file on that commit:

```sh
git worktree add ../harness-v1 631e22d
cp bench/ab.js ../harness-v1/bench/ab.js
cd ../harness-v1 && npm ci && node bench/ab.js 1000
```

## Earned autonomy: `bench/autonomy.js`

Each run is a season of 60 yes/no questions, like "will this test find a winner". Every question has its
own true chance, drawn at random, and comes true with that chance. There are 2,000 seasons in each of two
settings:

- **A/B tests:** about 30% of questions come true (each chance drawn from Beta(1.2, 2.8)).
- **Even:** about 50% come true (each chance drawn uniformly).

Six simulated forecasters answer every question:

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

## What these benchmarks don't cover

- **AI agents.** The customers and forecasters here follow fixed rules. Whether a model forecasts well,
  follows the PvE, or tries to get around a check needs benchmarks with real models.
- **Real customers.** Every visitor converts independently at a fixed rate, and refunds are counted at
  once. Real traffic has weekly cycles and novelty effects, and refunds arrive weeks after payment.
- **Tests with more than two versions**, other metrics than rates, and guardrails other than refunds.
