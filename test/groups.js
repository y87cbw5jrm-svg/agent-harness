/* Small groups of people who may want a weekly meal plan, made up for the tests, the stand-in for Claude and the
   feedback version. Nothing here comes from a real school, hospital or company. */

export const SQUARE = 'Parents on one school square';
export const NURSES = 'Nurses on late shifts in one hospital';
export const HOUSES = 'Shared houses that cook together';
/** Who is next to the first group. */
export const NEXT = 'Parents of the other schools in town';

/** What the business is the only one in, in the end. */
export const ONLY = 'Dinner plans for people who have no time to think about them';

const sign = (is, why) => ({ is, why });
const side = (what, answer = '') => ({ what, answer });
const GROUPS = {
  [SQUARE]: {
    who: 'Parents who cook every evening after work and fetch their children themselves at the gate of one primary school.',
    same: 'To know at three o’clock what is for dinner tonight',
    need: {
      job: 'Have dinner on the table at six on school days, without thinking about it all afternoon',
      pains: [side('Four days out of five they stand at the gate and don’t know yet what to cook', 'The whole week is planned on Sunday, in ten minutes'), side('They go back to the shop for one thing they forgot, twice a week', 'One shopping list for the whole week'), side('One of the children doesn’t eat it')],
      gains: [side('An hour with the children after school', 'Everything is in the house, so cooking takes half an hour'), side('Nobody asks what is for dinner', 'The plan hangs on the fridge')],
    },
    size: 40, source: 'Counted at the gate on a Tuesday',
    signs: {
      need: sign('yes', 'They think about dinner at the gate, every day at three.'),
      reach: sign('yes', 'They stand together at the gate, and they have a group chat.'),
      open: sign('partly', 'They keep a list on paper, or ask each other.'),
      pay: sign('yes', 'They do the shopping themselves.'),
      ready: sign('yes', 'A plan for one week can be made by hand today.'),
      tell: sign('yes', 'They talk at the gate every day, and in the group chat.'),
    },
    better: 'The week is planned in ten minutes, with what is on sale around the corner.',
    say: 'What are you having tonight? I make a plan for the whole week, with one shopping list. Shall I make yours for next week? Then I need an address, and the day you want to start.',
    next: [{ name: NEXT, why: 'They know each other from sports.' }, { name: 'Grandparents who cook once a week' }],
  },
  [NURSES]: {
    who: 'Nurses who work three late shifts a week and eat at the hospital.',
    same: 'A warm meal during a late shift',
    need: {
      job: 'Eat something warm in the half hour they have on a late shift',
      pains: [side('The kitchen is closed by then, so they eat sandwiches three evenings a week', 'Meals that keep well and are warm in four minutes'), side('They cook at midnight for the next day', 'They cook twice a week, for all three shifts')],
      gains: [side('Not to come home hungry at midnight', 'A late shift counts as a normal day in the plan')],
    },
    size: 60, source: 'What one nurse says about the ward',
    signs: {
      need: sign('yes', 'The kitchen is closed when they get their break.'),
      reach: sign('partly', 'They have a board in the staff room, and somebody has to let you in.'),
      open: sign('yes', 'There is a machine with sandwiches, and nothing else.'),
      pay: sign('yes', 'They pay for their own food.'),
      ready: sign('partly', 'Their plan has to be about meals that keep well.'),
      tell: sign('yes', 'They have their break together, and they swap shifts.'),
    },
    better: 'They have a warm meal on a late shift, without cooking at midnight.',
    say: 'What do you eat on a late shift? I make a plan with meals that keep well. Shall I make one for your next three shifts? Then I need an address, and the day you want to start.',
    next: [{ name: 'Nurses of the other wards', why: 'They swap shifts.' }],
  },
  [HOUSES]: {
    who: 'Houses with four to eight people who eat together a few times a week.',
    same: 'To know who shops today, and for what',
    need: {
      job: 'Eat together a few times a week, without a meeting about it',
      pains: [side('Two of them come home with milk, or nobody does, every week', 'One list, with a name on every day')],
      gains: [side('Nobody has the feeling that they do more than the others', 'Everybody sees whose turn it was'), side('Everybody pays the same in the end')],
    },
    size: 25, source: 'A guess: the adverts for rooms of last month',
    signs: {
      need: sign('partly', 'They quarrel about who shops, and it blows over.'),
      reach: sign('yes', 'One of them knows ten other houses.'),
      open: sign('yes', 'They have a list on the fridge.'),
      pay: sign('no', 'They have to agree on it with the whole house.'),
      ready: sign('yes', 'The plan already counts for more people.'),
      tell: sign('partly', 'They know one or two other houses.'),
    },
    better: 'Nobody has to ask who shops today.',
    say: 'Who shops at your place today? I make a plan for the whole house, with one list. Shall I make yours for next week? Then I need an address, and the day you want to start.',
    next: [{ name: 'Student societies' }],
  },
};
export const group = (name, more = {}) => ({ name, ...structuredClone(GROUPS[name]), ...more });

/** Who the team finds once the first group is captured, and when nobody in the first groups wanted it. */
export const BAKERS = 'Bakers who start at four', CLUB = 'Players of one football club', BOATS = 'Families who live on boats in one harbour';
const bakers = () => group(NURSES, {
  name: BAKERS, who: 'Bakers in town who start at four and eat while their family sleeps.', same: 'A warm meal when they come home at noon', size: 30,
  need: { job: 'Eat well at noon, when the rest of the house is at work or at school', pains: [side('After eight hours on their feet they are too tired to cook', 'Meals they only have to warm up')], gains: [side('To sleep well in the afternoon', 'Light meals in the week')] },
  source: 'The list of shops in town',
  signs: {
    need: sign('yes', 'They come home at noon, and nobody has cooked.'),
    reach: sign('partly', 'They are in six bakeries, and nobody has time for you before eleven.'),
    open: sign('yes', 'They take bread from the shop home, and nothing else.'),
    pay: sign('yes', 'They pay for their own food.'),
    ready: sign('partly', 'Their plan has to be about meals that keep well.'),
    tell: sign('yes', 'They know each other from the trade school, and they help each other out.'),
  },
  better: 'They have a warm meal at noon, and only have to warm it up.',
  say: 'What do you eat when you come home at noon? I make a plan with meals that keep well. Shall I make one for your next week? Then I need an address, and the day you want to start.',
  next: [{ name: 'Cleaners who start before six', why: 'They wait for the same bus.' }],
});
export const after = () => beach({ groups: [bakers(), group(SQUARE, { name: NEXT, size: 200, source: 'Five schools, with about forty parents at each gate', next: [{ name: 'Parents in the next town', why: 'Their clubs play each other.' }] })] });
export const others = () => beach({ groups: [
  group(HOUSES, { name: BOATS, who: 'Families who live on a boat all year and shop once a week.', same: 'One time shopping that is enough for the whole week', size: 20,
    need: { job: 'Shop once a week, and eat well until the next time', pains: [side('On Thursday something is finished, and the shop is an hour away', 'A plan that uses everything up in the right order')], gains: [side('To throw nothing away', 'What keeps longest is cooked last')] },
    source: 'The boats with lights on in January' }),
  group(SQUARE, { name: CLUB, who: 'Players who eat late on three evenings a week, after practice.', same: 'Something good to eat at ten in the evening', size: 90,
    need: { job: 'Eat a real meal after practice, three evenings a week', pains: [side('Everything is closed by then, so they eat chips', 'A meal that only has to be warmed up')], gains: [side('To be fit again at the next practice')] },
    source: 'The teams on the website of the club', next: [{ name: 'Players of the clubs they play against', why: 'They meet every Saturday.' }] }),
] });

/** What a step finds: three groups, and one small first step that is the same for all of them. */
export const beach = (more = {}) => ({
  yes: 'Leave an address and pick a day to start', ask: 10, least: 3, minutes: 180, only: ONLY,
  groups: [NURSES, HOUSES, SQUARE].map(name => group(name)), ...more,
});
