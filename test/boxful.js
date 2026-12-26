/* What the tests take apart: Boxful, a business that sends boxes with dinners. Nobody has it, so nothing that is
   said about it here is about anybody. It is in a file of its own because the page in the browser needs it too. */

export const BOXES = { kind: 'business', text: 'Boxful', site: 'boxful.example', more: '', look: true };
/** What a look-up found about it, as the search gives it back. */
export const PAGES = [
  { url: 'https://www.boxful.example/prices?utm_source=ad', title: 'Prices | Boxful' }, { url: 'https://boxful.example/delivery', title: 'How your box gets to you' },
  { url: 'https://news.example/2026/boxful', title: 'Boxful spends a third on ads' },
];
export const FACTS = [
  { about: 'income', text: 'A box with three dinners for two costs €48 a week.', url: 'https://boxful.example/prices' },
  { about: 'partners', text: 'The post brings the boxes.', url: 'https://boxful.example/delivery/' },
  { about: 'costs', text: 'A third of what comes in goes to ads.', url: 'https://news.example/2026/boxful' },
];

/** What taking it apart brought: three parts hold it up, and nobody would miss one of them. */
export const apart = (more = {}) => ({
  core: 'Somebody else decides what is for dinner, and it is there', before: 'Deciding every evening', after: 'Dinner is at the door',
  saves: { what: 'minutes of deciding and shopping', use: 'An evening walk', amount: 90, every: 'week', worth: null, source: 'one week that a reader wrote down' },
  uses: ['spare'], shape: 'direct', per: 'household',
  income: [{ what: 'The box', amount: 48, every: 'week', source: '1' }],
  each: [{ what: 'Food and packing', amount: null, every: 'week', source: '' }, { what: 'Ads', amount: 33, every: 'share', source: '[3]' }],
  fixed: [{ what: 'The kitchen where they pack', amount: null, every: 'month', source: '' }],
  about: [
    { part: 'people', holds: 'worse', without: 'Then it would look for others who are short of time' },
    { part: 'value', holds: 'falls', without: 'Then it is a shop with fewer things in it' },
    { part: 'channels', holds: 'worse', without: 'Fewer people would try it' },
    { part: 'contact', holds: 'same', without: 'People write only when a box is late' },
    { part: 'income', holds: 'falls', without: 'Nobody pays for the food that is bought before', facts: [1] },
    { part: 'needs', holds: 'worse', without: 'It could pack somewhere else' },
    { part: 'work', holds: 'falls', without: 'No dinners are chosen, so there is nothing to send' },
    { part: 'partners', holds: 'worse', without: 'It would have to drive itself', facts: [2] },
    { part: 'costs', holds: 'same', without: 'Without the ads it would grow more slowly', facts: [3] },
  ],
  must: [{ text: 'People stay long enough to earn back what the ads cost', part: 'contact', find: 'Ask five people who stopped when they did, and why.' }],
  use: [
    { what: 'keep', text: 'Decide for people, and let them change it' }, { what: 'change', text: 'Send a list for the shop they go to anyway, and no food' },
    { what: 'leave', text: 'The box, and the ads that pay for it' },
  ], ...more,
});

/** The nine parts as they are. */
export const BOX_PARTS = {
  people: 'Households of two who both work. On weekdays they have more money than time.',
  value: 'Nobody has to decide or shop any more. The box is only the way that gets to them.',
  channels: 'Ads, and codes that friends give each other. People choose on the website and pay before the first box leaves.',
  contact: 'A message when the box is on its way. Most people never write to them.',
  income: 'A box with three dinners for two. It costs €48 a week, and it goes on until somebody stops it.',
  needs: 'A kitchen where they pack, and dinners that fit what is cheap that week.',
  work: 'Choose dinners every week, buy what is in them, and pack exactly enough of it.',
  partners: 'The post brings the boxes. Growers sell straight to them.',
  costs: 'Food first, and then ads. A third of what comes in goes to those.',
};

/** Ways to put it together again, for somebody who starts with nothing. */
export const REBUILT = [
  {
    title: 'The list for tonight', keeps: 'Somebody else decides what is for dinner.', changes: 'No box and no food: a list for the shop people walk past anyway, for parents who shop after work.',
    test: 'Write five dinners with one shopping list for three families you know. Ask on Friday which ones they cooked.',
    idea: 'I send parents five dinners and one shopping list every Sunday. They shop where they always do, and they never have to think about dinner at six.',
  },
  {
    title: 'What the street eats', keeps: 'Exactly enough of everything, so nothing is thrown away.', changes: 'Neighbours cook for each other in turns, with the pans they have already.',
    test: 'Ask three neighbours to each cook double once this week, and swap.',
    idea: 'I bring neighbours together who cook for each other in turns. Everybody cooks once a week and eats well three times.',
  },
  {
    title: 'The leftover hour', keeps: 'It is ready at the moment people get hungry.', changes: 'It is for people who live alone, and it uses what shops have left at the end of the day.',
    test: 'Ask two shops what they have left at five, and write it on one page for a week.',
    idea: 'I tell people who live alone what the shops near them have left at five, with a dinner for each. Shops throw away less, and nobody has to plan.',
  },
];
