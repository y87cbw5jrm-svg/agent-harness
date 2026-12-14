# Weekly meal planner — programme of requirements (PvE)

Carry out the following project. Use the requirements to judge the result.

Where my reviewed decisions below revise the original request, follow those decisions. Keep the remaining details of the request.

## Original request
I want to run a small meal-planning app as a business, with agents doing the work. It should earn money honestly and keep its customers happy.

## What to deliver
- Deliverable — A subscription business that pays for itself
- Intended audience — Busy households who want to cook at home
- Intended outcome — People plan a week of meals in minutes, and keep paying because it helps

## Agreed direction
- How do people pay?
  A 14-day free trial, then €6 a month. Cancelling takes one click.

## Requirements and acceptance checks
1. [R1] People who pay stay glad they did.
   Check — Refunds as a share of payments, every week.
   Metric — refunds/paid <= 5%
2. [R2] Marketing is honest: no false urgency, hidden costs or pressure.
   Check — Every launch passes the launch checks. The owner reads the complaints every month.
3. [R3] Complaints stay rare.
   Check — Complaints per paying customer, every week.
   Metric — complaints/paid <= 2%

## Fixed constraints
- [C1] Advertising costs at most €150 a day.
  Metric — daily_spend <= 150
- [C2] One price for everyone: €6 a month, unless the owner approves a test.

## Preferences among acceptable results
- [P1] More trial users become paying customers.
  Metric — paid/trial: increase
- [P2] More visitors start a trial.
  Metric — trial/visit: increase

## How to check the work
Look at the weekly numbers: visits, trials, payments, refunds and complaints.
Check the work against the requirements above. Report any unmet condition, uncertainty or test that could not be run. Do not claim that a person has tested or approved it unless they have.
If two binding instructions conflict, ask me to resolve the conflict. Do not silently relax one to satisfy a preference.
