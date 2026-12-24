# Weekly meal planner — programme of requirements (PvE)

Carry out the following project. Use the requirements to judge the result.

Where my reviewed decisions below revise the original request, follow those decisions. Keep the remaining details of the request.

## Original request
I want to run a small meal-planning app as a business, with agents doing the work. It should earn money honestly and keep its customers happy.

## The problem to solve
At six o’clock busy households still have to decide what to eat, tired and hungry. It takes them half an hour a day, food goes to waste, and many end up ordering in. Recipe sites give them even more to choose from.

## What to deliver
- Deliverable — A subscription business that pays for itself
- Intended audience — Busy households who want to cook at home
- Intended outcome — People plan a week of meals in minutes, and keep paying because it helps

## Customer wishes
- [W1] I don’t want to decide at six what we eat.
  Who — Parents who both work
  Importance — high
  Known — heard: Nine of the twelve households we asked in November
- [W2] It has to fit what we can and want to eat.
  Who — Households with an allergy, a diet or a picky eater
  Importance — high
  Known — guess
- [W3] I want to stop whenever I like, without a fuss.
  Who — People who had a meal box before
  Known — heard: Four of those twelve households

## Agreed direction
- How do people pay?
  A 14-day free trial, then €6 a month. Cancelling takes one click.

## Requirements and acceptance checks
1. [R1] People who pay stay glad they did.
   Check — Refunds as a share of payments, every week.
   Metric — refunds/paid <= 5%
   From — W1, owner
2. [R2] Marketing is honest: no false urgency, hidden costs or pressure.
   Check — Every launch passes the launch checks. The owner reads the complaints every month.
   From — W3, law
3. [R3] Complaints stay rare.
   Check — Complaints per paying customer, every week.
   Metric — complaints/paid <= 2%
   From — owner

## Fixed constraints
- [C1] Advertising costs at most €150 a day.
  Metric — daily_spend <= 150
  From — owner
- [C2] One price for everyone: €6 a month, unless the owner approves a test.
  From — owner

## Preferences among acceptable results
- [P1] More trial users become paying customers.
  Metric — paid/trial: increase
  From — owner
- [P2] More visitors start a trial.
  Metric — trial/visit: increase
  From — owner

## How to check the work
Look at the weekly numbers: visits, trials, payments, refunds and complaints.
Check the work against the requirements above. Report any unmet condition, uncertainty or test that could not be run. Do not claim that a person has tested or approved it unless they have.
If two binding instructions conflict, ask me to resolve the conflict. Do not silently relax one to satisfy a preference.
