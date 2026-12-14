/* A stand-in for Claude in the app's tests: it reads the prompt the app sends and answers the way a
   model would, as JSON. Faults:
   - lensMissing leaves a lens out of the first analysis, so the harness refuses it and the app asks again.
   - blockAnalysis: ben and cas object to the first analysis, wp-1.
   - blockDesign: ana and cas object to a test design up to that revision (Infinity: always).
   - urgentCopy: ben's design pushes with false urgency and keeps it in the meeting, so the launch
     checks block it and ben has to rewrite it. */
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

const VERSIONS = [
  { name: 'Control', description: 'The app as it is', copy: 'Plan your week in minutes.' },
  { name: 'Guided week', description: 'A guided first plan on day one, with the price shown from the start', copy: 'Make your first plan now: it takes three minutes. €6 a month after the 14-day trial.' },
];

/* The finding ids listed in a prompt, "- finding <id> (major, yours, …)", with whether they are yours. */
const listed = t => [...t.matchAll(/^- finding (\S+) \((major|minor)(, yours)?/gm)].map(m => ({ id: m[1], yours: !!m[3] }));

export function fakeClaude({ lensMissing = false, blockAnalysis = false, blockDesign = 0, urgentCopy = false } = {}) {
  let analyses = 0;
  const calls = [];
  const inputs = [];
  async function answer(input) {
    const t = text(input);
    const me = (t.match(/^You are (\w+)/) || [])[1];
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
          { name: 'Guided week', description: 'A guided first plan on day one', copy: urgentCopy ? 'Hurry: make your first plan now. This offer ends tonight.' : 'Make your first plan now: it takes three minutes.' },
        ],
      };
    }
    if (t.includes('Task: round 1 of the meeting on the analysis')) {
      const blocked = blockAnalysis && /meeting on the analysis wp-1,/.test(t) && me !== 'ana';
      if (blocked) return { stance: 'object', reason: 'It assumes a cause no data supports yet.', findings: [{ text: 'Nothing here is measured: say which number would show the cause.', importance: 'major' }] };
      if (me === 'ben') return { stance: 'support', reason: 'Clear explanations, each with its own test.', findings: [{ text: 'E2 could be tested on the pricing page alone.', importance: 'minor' }] };
      if (me === 'cas') return { stance: 'change', reason: 'Fine, if refunds are watched as well.', findings: [{ text: 'A guided week could push people to pay who later ask for refunds.', importance: 'major', ref: 'R1' }] };
      return { stance: 'support', reason: 'It is my analysis; the evidence is weak, as it says.', findings: [] };
    }
    if (t.includes('Task: round 1 of the meeting on the test design')) {
      const p = me === 'ana' ? 30 : me === 'ben' ? 45 : 20;
      const revision = Number((t.match(/", revision (\d+)\./) || [])[1] || 1);
      if (revision <= blockDesign && me !== 'ben') {
        return { stance: 'object', reason: 'The copy pushes people to start before they know the price.', findings: [{ text: 'Show the price in the guided version too.', importance: 'major', ref: 'business:R2' }], probability: p, evidence: { kind: 'exp', source: 'experience' } };
      }
      return {
        stance: 'support', reason: 'Guided onboarding often helps, but most tests end without a winner.',
        findings: me === 'cas' ? [{ text: 'Say the price in the guided version, so nobody is surprised later.', importance: 'minor', ref: 'R2' }] : [],
        probability: p, evidence: { kind: 'exp', source: 'experience' },
      };
    }
    if (t.includes('Task: seal your forecast in a meeting round')) {
      return { probability: me === 'ben' ? 45 : 30, reason: 'Most tests end without a winner.', evidence: { kind: 'exp', source: 'experience' } };
    }
    if (t.includes('Task: round 2 of the meeting on the')) {
      const against = /^Yours: entry \S+: against/m.test(t);
      const theirs = listed(t).find(f => !f.yours);
      return {
        stance: against ? 'object' : 'support', agree: theirs ? [theirs.id] : [], moved: 'none',
        ...(t.includes('Seal your forecast again too') ? { probability: me === 'ben' ? 38 : 28 } : {}),
      };
    }
    if (t.includes('Task: round 2 of the meeting round')) {
      return { probability: me === 'ben' ? 38 : 28, moved: 'none' };
    }
    if (t.includes('Task: answer the findings of the others on your')) {
      const ids = listed(t).map(f => f.id);
      if (t.includes('on your test design') && urgentCopy) {
        return { answers: ids.map(id => ({ finding: id, action: 'kept', note: 'The price shows on the next screen.' })) };
      }
      if (t.includes('on your test design')) {
        return { answers: ids.map(id => ({ finding: id, action: 'changed', note: 'The guided version now shows the price from the start.' })), revise: { hypothesis: 'If new users are guided to make a first plan, with the price shown from the start, then more of them pay. Traffic is a guess.', variants: VERSIONS } };
      }
      return { answers: ids.map((id, i) => ({ finding: id, action: i ? 'changed' : 'kept', note: i ? 'The test that follows counts refunds as a guardrail.' : 'Refunds are a guardrail of every test already.' })) };
    }
    if (t.includes('Task: revise your test design')) {
      return { hypothesis: 'If new users are guided to make a first plan, with the price shown from the start, then more of them pay. Traffic is a guess.', variants: VERSIONS };
    }
    if (t.includes('plan the real-world work')) {
      return { tasks: [
        { title: 'Build the guided first week', plan: 'Design the day-one flow; test it with two people.', serves: ['business:P1'] },
        { title: 'Count trials and payments per version', plan: 'Tag each trial with its version; export daily.', serves: ['P1', 'business:R1'] },
      ] };
    }
    if (t.includes('Rewrite the versions so they pass')) {
      return { variants: VERSIONS };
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
