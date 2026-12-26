/* The notes of who looks at the app, and Claude's answers to them. A note is one document in the viewer's own private
   space of the artifact's database, data/users/<id>/lists/feedback/<note>, and Claude's answers to it are another,
   data/users/<id>/lists/answers/<note>, so that nobody writes over the other. Every note is on this device first and
   goes to the database from there: a page that is closed halfway, or a database that can't be reached, loses nothing.
   How Claude reads and answers them is in README.md. */

const KEEP = 'agent-harness-notes';
const AGAIN = 20000; /* how long until it tries to save again, in milliseconds */

const newest = (a, b) => String(b.at).localeCompare(String(a.at));
export const noteId = () => `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

export class Notes {
  /** onChange: called whenever there is something else to show. */
  constructor(onChange) {
    this.onChange = onChange;
    this.saved = {}; /* what the database has, by id */
    this.answers = {};
    this.where = 'connecting'; /* then saved, or here: only on this device */
    this.failed = false;
    this.pushing = null;
    try { this.waiting = JSON.parse(localStorage.getItem(KEEP)) || {}; } catch { this.waiting = {}; }
  }

  /** All of them, the newest first. */
  get all() {
    return Object.entries({ ...this.saved, ...this.waiting }).filter(([, n]) => n && n.kind !== undefined).map(([id, n]) => ({ ...n, id })).sort(newest);
  }

  get(id) { return this.all.find(n => n.id === id) || null; }

  /** Whether something isn't in the database yet. */
  get busy() { return Object.keys(this.waiting).length > 0; }

  keep() {
    try { localStorage.setItem(KEEP, JSON.stringify(this.waiting)); } catch { /* then it is only in this page and in the database */ }
  }

  /** Connects with the database of the page. use: how the page gets something from Claude. */
  async connect(use) {
    const [db, user] = await Promise.all([use('db'), use('user')]);
    const uid = user ? await user.id().catch(() => null) : null;
    const may = user && typeof user.can === 'function' ? await user.can('data.write').catch(() => null) : null;
    if (!db || !uid || may === false) { this.where = 'here'; this.onChange(); return; }
    const lists = `data/users/${uid}/lists`, rows = snap => Object.fromEntries(snap.docs.filter(d => d.exists).map(d => [d.id, d.data()]));
    this.list = db.collection(`${lists}/feedback`);
    /* A copy that isn't confirmed can be older than what is here, so only the real one counts. */
    const listen = (list, got) => list.onSnapshot(snap => { if (!snap.metadata?.fromCache) { got(rows(snap)); this.onChange(); } }, () => { this.failed = true; this.onChange(); });
    listen(this.list, all => { this.saved = all; this.where = 'saved'; });
    listen(db.collection(`${lists}/answers`), all => { this.answers = all; });
    this.push();
  }

  /** Brings what waits here to the database. When that doesn't work it tries again in a while. */
  push() {
    if (!this.list) return Promise.resolve();
    clearTimeout(this.later);
    this.pushing ||= this.bring().then(() => { this.failed = false; }, () => { this.failed = true; }).then(() => {
      this.pushing = null;
      if (this.busy) this.later = setTimeout(() => this.push(), this.failed ? AGAIN : 0);
      this.onChange();
    });
    return this.pushing;
  }

  /** One note at a time. */
  async bring() {
    for (let next; (next = Object.entries(this.waiting)[0]);) {
      const [id, note] = next;
      if (note) await this.list.doc(id).set(note); else await this.list.doc(id).delete();
      if (note) this.saved[id] = note; else delete this.saved[id];
      if (this.waiting[id] === note) delete this.waiting[id]; /* it may have changed again in the meantime */
      this.keep();
    }
  }

  save({ id, ...note }) {
    this.waiting[id] = note;
    this.keep();
    this.onChange();
    return this.push();
  }

  drop(id) {
    this.waiting[id] = null;
    if (!this.list) delete this.waiting[id];
    this.keep();
    this.onChange();
    return this.push();
  }

  /** What was said about a note since it was written, the oldest first: { at, who: 'you' | 'claude', text, state }. */
  talk(note) {
    const a = this.answers[note.id], said = !a ? [] : Array.isArray(a.said) ? a.said : [a];
    return [...said.map(x => ({ at: String(x.at || ''), who: 'claude', text: String(x.text || ''), state: String(x.state || '') })), ...(note.more || []).map(x => ({ ...x, who: 'you' }))]
      .filter(x => x.text || x.state).sort((x, y) => x.at.localeCompare(y.at));
  }

  /** How a note stands: new (Claude hasn't got it as it is now), sent, read, answer (Claude said something back) or
      right (it is settled). */
  stands(note) {
    if (note.ok) return 'right';
    const last = this.talk(note).pop();
    if (last && last.who === 'claude') return 'answer';
    const said = [note.at, note.edited, last && last.at].filter(Boolean).sort().pop();
    if (this.readAt(note) >= said) return 'read';
    return note.sent >= said ? 'sent' : 'new';
  }

  /** When Claude read a note, if it said so. */
  readAt(note) { return String((this.answers[note.id] || {}).got || ''); }

  /** Now, and later than everything that was said about a note: two clocks are never quite the same. */
  after(note) {
    const times = note ? [note.at, note.edited, note.sent, this.readAt(note), ...this.talk(note).map(x => x.at)].map(t => Date.parse(t) + 1 || 0) : [];
    return new Date(Math.max(Date.now(), ...times)).toISOString();
  }
}

/* ---------- the same notes as a text ---------- */

const SAYS = { good: 'good', unclear: 'not clear', change: 'should change', broken: 'doesn’t work' };
const bytes = s => new TextEncoder().encode(s).length;
const plain = s => String(s ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g, ' ').trim();

/** One note in a few lines. */
function lines(n, i) {
  const at = n.where || {}, where = [n.stageName, at.example ? 'in the example' : at.business ? `in “${at.business}”` : ''].filter(Boolean).join(', ');
  return [`${i + 1}. ${where}${SAYS[n.kind] ? `: ${SAYS[n.kind]}` : ''}`, n.part ? `   About: “${n.part.says}”${n.part.inside ? `, in “${n.part.inside}”` : ''}` : '',
    n.text ? `   ${plain(n.text).replace(/\n+/g, '\n   ')}` : '', ...(n.more || []).slice(-1).map(m => `   Later: ${plain(m.text).replace(/\n+/g, '\n   ')}`)].filter(Boolean).join('\n');
}

/** The notes as a message to Claude: { text, shown }. most: how many bytes it may have. What doesn't fit is left out,
    and it says so; shown is how many there are in it. */
export function letter(notes, most = Infinity) {
  const top = `Feedback on the agent harness app: ${notes.length} ${notes.length === 1 ? 'note' : 'notes'}.`;
  const end = 'How to read and answer them: app/feedback/README.md in agent-harness.';
  const parts = notes.map(lines), left = n => (n ? `And ${n} more, in the app’s database.` : '');
  let shown = parts.length;
  const text = () => [top, ...parts.slice(0, shown), left(parts.length - shown), end].filter(Boolean).join('\n\n');
  while (shown && bytes(text()) > most) shown--;
  return { text: text(), shown };
}
