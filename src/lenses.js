/* The nine lenses of Wicked Problems, taken from its studio/content.js. `inBusiness` is the harness's own:
   how the minority rule shows up among customers, and what a test of it would show. */
export const LENSES = [
  {
    "id": "lindy",
    "name": "Lindy Effect",
    "aim": "Explore what has endured over time and what its longevity might reveal about the problem.",
    "guidance": "Age can be a clue to staying power for practices and institutions. Check whether the conditions that sustained them still hold. Survival alone says little about value.",
    "questions": [
      {
        "q": "What has stood the test of time?",
        "hint": "Identify enduring practices, beliefs, or structures",
        "example": "Local zoning hearings have survived multiple housing cycles."
      },
      {
        "q": "How long has it persisted, and what has it survived?",
        "hint": "Consider past shocks, reforms, and changes in leadership",
        "example": "In this example, a 40-year-old hearing process outlasted two attempts to simplify permits."
      },
      {
        "q": "What might explain its staying power?",
        "hint": "Look for recurring needs, dependencies, or protections",
        "example": "Residents rely on hearings to raise drainage concerns. Existing owners also have a reliable way to delay new supply."
      }
    ]
  },
  {
    "id": "selection",
    "name": "Natural Selection",
    "aim": "Trace which behaviors survive and what the environment rewards.",
    "guidance": "Compare survivors with alternatives that disappeared. A practice can benefit one group while imposing costs on another.",
    "questions": [
      {
        "q": "What survives, and what disappeared?",
        "hint": "Compare competing approaches",
        "example": "Large builders stay in the market while smaller firms withdraw."
      },
      {
        "q": "What gives the survivors an advantage?",
        "hint": "Identify the pressure and the trait it favors",
        "example": "Larger firms can finance long waits for approval."
      },
      {
        "q": "What useful function might a harmful practice serve?",
        "hint": "Describe who benefits and how you could verify it",
        "example": "Delays sometimes uncover drainage risks. Check how often plans change after hearings."
      }
    ]
  },
  {
    "id": "crowds",
    "name": "Wisdom of Crowds",
    "aim": "Separate independent judgments from widely repeated beliefs.",
    "guidance": "Check diversity, independence, local knowledge and how opinions were combined. Look for sources that appear independent but repeat one original claim.",
    "questions": [
      {
        "q": "What is the mainstream belief?",
        "hint": "Trace the claim to its original sources",
        "example": "Neighbors say every new building makes flooding worse. Several cite the same newsletter."
      },
      {
        "q": "How independent and diverse are the voices?",
        "hint": "Who is missing or copying someone else?",
        "example": "Renters and civil engineers rarely attend evening hearings."
      },
      {
        "q": "What would distinguish collective wisdom from conformity?",
        "hint": "Record evidence and a provisional verdict",
        "example": "Collect independent flood estimates before discussion and compare with measured runoff. Current evidence is weak."
      }
    ]
  },
  {
    "id": "minority",
    "name": "Minority Rule",
    "aim": "Find the few who won’t bend, and check whether everyone else ends up following them.",
    "guidance": "A small group can set the rule for all when it refuses the alternative, going along costs the others little, and nearly every setting includes at least one of them. Check all three. Some of the few won’t bend and others can’t. Minority here means few in number. The rule can hold a bad habit in place or spread a better one.",
    "inBusiness": "The few can be the one person in a household or company who says no for everyone, or a partner who accepts only one way of working. To test it, offer everyone what the few insist on: if they decide for others, more people follow than the few themselves.",
    "questions": [
      {
        "q": "Who won’t bend, and how few are they?",
        "hint": "Name the group, its size and what it refuses",
        "example": "Four households appeal every plan above two floors. They are fewer than 1 in 100 residents."
      },
      {
        "q": "What does it cost everyone else to go along?",
        "hint": "Small costs spread over many people rarely meet resistance",
        "example": "Redrawing a plan costs less than a six-month appeal. Most builders now propose two floors everywhere."
      },
      {
        "q": "What would break the rule, or turn it to good use?",
        "hint": "Give the few their own option, or back a better rule",
        "example": "Offer the four households an early say on drainage. Two streets already insist on runoff figures, and builders now supply them with every plan."
      }
    ]
  },
  {
    "id": "daoist",
    "name": "Daoist Lens",
    "aim": "Notice what arises organically and what takes continuous effort to maintain.",
    "guidance": "Imagine a requirement lapsing. Ask what people would keep doing voluntarily and whose needs might go unmet.",
    "questions": [
      {
        "q": "What happens organically?",
        "hint": "Notice informal cooperation and recurring behavior",
        "example": "Neighbors share photos of flooded streets."
      },
      {
        "q": "What depends on continuous pressure?",
        "hint": "Identify mandates, subsidies, or enforcement",
        "example": "Staff must schedule a formal hearing even for minor changes."
      },
      {
        "q": "Where could less effort preserve the same benefit?",
        "hint": "Consider a small, reversible simplification",
        "example": "Test an optional map for reporting drainage issues alongside existing hearings."
      }
    ]
  },
  {
    "id": "extraction",
    "name": "Value Extraction",
    "aim": "Investigate who captures value, who pays, and why change might meet resistance.",
    "guidance": "Treat extraction as a hypothesis about a mechanism. Test it against legitimate services, risks and costs before drawing conclusions.",
    "questions": [
      {
        "q": "Where might value be extracted?",
        "hint": "Follow money, time, access, or influence",
        "example": "Repeated filings create extra fees and consulting work."
      },
      {
        "q": "What would justify that cost?",
        "hint": "Seek evidence for a useful service or hidden risk",
        "example": "Compare the fee with staff time and safety issues caught."
      },
      {
        "q": "Who might resist change, and why?",
        "hint": "Anticipate objections, adaptations, and fair alternatives",
        "example": "Residents may fear losing their voice. Keep a public appeal route."
      }
    ]
  },
  {
    "id": "tacit",
    "name": "Tacit Knowledge",
    "aim": "Understand local judgment and hidden work before proposing a change.",
    "guidance": "Watch a full cycle with people who do the work and those affected. Ask about exceptions that never appear in a manual.",
    "questions": [
      {
        "q": "Who understands the details firsthand?",
        "hint": "List practitioners and affected people to consult",
        "example": "Permit clerks, basement tenants and drainage engineers."
      },
      {
        "q": "What did you learn from observing the work?",
        "hint": "Record exceptions, workarounds, and their purpose",
        "example": "A clerk checks old paper maps for buried streams missing from the digital record."
      },
      {
        "q": "What remains uncertain, and what would make you pause?",
        "hint": "Name gaps to close before intervening",
        "example": "Coverage of the old maps is unknown. Pause any change to review until this is checked."
      }
    ]
  },
  {
    "id": "bottlenecks",
    "name": "Bottlenecks & Incentives",
    "aim": "Find where work stalls and which rewards keep it there.",
    "guidance": "Compare queues, throughput and rework. Ask where the queue would move if one constraint disappeared.",
    "questions": [
      {
        "q": "Where is the binding constraint?",
        "hint": "Use wait times or capacity to test your claim",
        "example": "Files wait six weeks for one drainage reviewer."
      },
      {
        "q": "Which incentives sustain it?",
        "hint": "Compare what each participant is rewarded for",
        "example": "Teams track completed submissions, even if they need rework."
      },
      {
        "q": "What might shift the constraint?",
        "hint": "Predict the next bottleneck and unintended costs",
        "example": "An early completeness check could reduce rework but overwhelm intake staff."
      }
    ]
  },
  {
    "id": "leverage",
    "name": "Strategic Leverage",
    "aim": "Use Sun Tzu’s emphasis on logistics to examine dependencies and long-term costs.",
    "guidance": "Map the resources needed to sustain the current system and any alternative. Include recurring costs, recovery time and risks to essential services.",
    "questions": [
      {
        "q": "Which resources keep the system running?",
        "hint": "Map funding, staffing, information, and substitutes",
        "example": "Review depends on one specialist and access to archived maps."
      },
      {
        "q": "How do the long-term costs compare?",
        "hint": "Compare ongoing costs, reserves, and who bears them",
        "example": "At 10 hours of rework a week, a 60-hour training effort breaks even in 12 weeks if it halves rework."
      },
      {
        "q": "What reversible test could you run once the gaps are closed?",
        "hint": "Include a measure, a stop condition, and a rollback plan",
        "example": "After verifying maps, shadow a checklist for four weeks. Stop if it misses any hazard. Keep all existing reviews."
      }
    ]
  }
];
