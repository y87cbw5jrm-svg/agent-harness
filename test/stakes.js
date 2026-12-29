/* What the tests about stakes share: an owner who says what they can miss, and answers that are small. */
import { OWNER } from '../src/util.js';

/** The owner says what they can miss for trying things out, and how many hours a week they have for it. */
export const canLose = (h, total = 200, hours) => h.pve.applyAll(OWNER, 'business', [
  { op: 'add', section: 'constraints', item: { text: `Trying things out may cost at most €${total} in all.`, metric: `to_lose <= ${total}` } },
  ...(hours == null ? [] : [{ op: 'add', section: 'constraints', item: { text: `The owner has at most ${hours} hours a week for trying things out.`, metric: `try_hours <= ${hours}` } }]),
], 'What the owner can miss');

/** What is at stake in something small. */
export const small = (more = {}) => ({ money: 0, hours: 1, undo: 'Take it off the page again.', whose: 'us', days: 7, worst: 'A few people see an offer they don’t want.', ...more });
