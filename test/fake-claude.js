/* A stand-in for Claude in the app's tests: it reads the prompt the app sends and answers the way a
   model would, as JSON. faults.lensMissing leaves a lens out of the first analysis, so the harness
   refuses it and the app has to ask again. */
const text = input => (Array.isArray(input) ? input.map(t => t.content).join('\n\n') : String(input));

const DRAFT = {
  title: 'Weekly meal planner',
  request: 'A meal-planning app for busy families, paid monthly.',
  deliver: { deliverable: 'A subscription business that pays for itself', audience: 'Busy families who cook at home', outcome: 'They plan a week of meals in minutes and keep paying because it helps' },
  direction: [{ label: 'How do people pay?', value: 'A 14-day free trial, then €6 a month. Cancelling takes one click.' }],
  requirements: [
    { text: 'People who pay stay glad they did.', check: 'Refunds as a share of payments, every week.', metric: 'refunds/paid <= 5%' },
    { text: 'Marketing is honest: no false urgency, hidden costs or pressure.', check: 'Every launch passes the launch checks.' },
  ],
  constraints: [{ text: 'Advertising costs at most €150 a day.', metric: 'daily_spend <= 150' }],
  preferences: [{ text: 'More trial users become paying customers.', metric: 'paid/trial: increase' }],
  howToCheck: 'Look at the weekly numbers: visits, trials, payments and refunds.',
  currency: 'EUR',
};

const LENS_IDS = ['lindy', 'selection', 'crowds', 'daoist', 'extraction', 'tacit', 'bottlenecks', 'leverage'];

function analysis(lenses) {
  return {
    title: 'What to test first',
    question: 'Which change gets more trial users to pay, without more refunds?',
    situation: 'A new meal planner with a 14-day trial. No real data yet.',
    causeMap: [{ area: 'Trial experience', drivers: [{ name: 'First week', causes: ['No plan made in week one', 'Too many choices'] }] }],
    lenses: Object.fromEntries(lenses.map(id => [id, { finding: `Seen through ${id}: early habits decide who stays.`, evidence: 'weak' }])),
    explanations: [
      { id: 'E1', title: 'No first plan', claim: 'Trial users who never make a first plan leave', observation: 'Users who make a plan in week one pay far more often', test: 'Guide new users to make a first plan on day one' },
      { id: 'E2', title: 'Price shock', claim: 'The price after the trial surprises people', observation: 'Cancellations cluster on the day the trial ends', test: 'Show the price clearly from day one' },
    ],
    testOrder: { order: ['E1', 'E2'], why: 'E1 is cheapest to test and would change the most.' },
    scale: 'If every planner guided users this way, it would stop being a difference.',
    overturn: 'If guided users pay no more often than others.',
    conclusion: 'Start with a guided first week.',
    evidence: [{ claim: 'Habits form in the first week', source: 'experience', kind: 'exp', strength: 'weak' }],
  };
}

export function fakeClaude({ lensMissing = false } = {}) {
  let analyses = 0;
  const calls = [];
  const inputs = [];
  async function answer(input) {
    const t = text(input);
    calls.push(t);
    inputs.push(input);
    if (t.includes('write its programme of requirements')) {
      /* Turns alternate and end with the owner's, so the owner has spoken once more than Claude. */
      const owner = Array.isArray(input) ? input.filter(x => x.role === 'assistant').length + 1 : 1;
      if (owner <= 1) return { reply: 'Who is it for, and how do people pay?', ready: false, language: 'English', pve: { title: 'Weekly meal planner', deliver: { deliverable: 'A meal-planning app' } } };
      return { reply: 'Here is the PvE: honest marketing, refunds under 5%, ads at most €150 a day, and more trial users paying. Do you agree?', ready: true, language: 'English', pve: DRAFT };
    }
    if (t.includes('Wicked Problems analysis')) {
      analyses++;
      const refusedBefore = t.includes('refused by the harness');
      return analysis(lensMissing && !refusedBefore ? LENS_IDS.slice(1) : LENS_IDS);
    }
    if (t.includes('design one A/B test')) {
      return {
        title: 'A guided first week', hypothesis: 'If new users are guided to make a first plan, then more of them pay, because the habit forms early. Traffic is a guess.',
        objective: 'P1', baseline: 8, mde: 4, dailyTraffic: 100, maxDays: 28,
        variants: [
          { name: 'Control', description: 'The app as it is', copy: 'Plan your week in minutes.' },
          { name: 'Guided week', description: 'A guided first plan on day one', copy: 'Make your first plan now: it takes three minutes.' },
        ],
      };
    }
    if (t.includes('seal your forecast')) {
      const p = t.startsWith('You are ana') ? 30 : t.startsWith('You are ben') ? 45 : 20;
      return { probability: p, reason: 'Guided onboarding often helps, but most tests end without a winner.', evidence: { kind: 'exp', source: 'experience' } };
    }
    if (t.includes('round 2 of the Meeting round')) {
      return { probability: t.startsWith('You are ben') ? 38 : 28, moved: 'none' };
    }
    if (t.includes('plan the real-world work')) {
      return { tasks: [
        { title: 'Build the guided first week', plan: 'Design the day-one flow; test it with two people.', serves: ['business:P1'] },
        { title: 'Count trials and payments per version', plan: 'Tag each trial with its version; export daily.', serves: ['P1', 'business:R1'] },
      ] };
    }
    if (t.includes('ask to launch')) {
      return { dailySpend: 0, tracking: { cookies: false, consent: false, marketingEmail: false, emailOptIn: false }, audience: { minorsPossible: false }, ai: { customerFacing: false, disclosure: '' }, cancellation: 'same_way', fees: { shown: true } };
    }
    throw { code: 'invalid_json', message: 'The fake doesn’t know this prompt.', text: t.slice(0, 200) };
  }
  answer.calls = calls;
  answer.inputs = inputs;
  answer.analyses = () => analyses;
  return answer;
}
