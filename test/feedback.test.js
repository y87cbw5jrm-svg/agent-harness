/* The version for feedback (app/feedback), without a browser: its list of stages, the example's story, and what
   happens to a note until it is in the database and Claude answered it. The page itself is in app-feedback.test.js. */
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../app/build.js';
import { PARTS, STAGES, OTHERS, stageBy, stageNow } from '../app/feedback/stages.js';
import { answers, Example, POINTS } from '../app/feedback/example.js';
import { letter, noteId, Notes } from '../app/feedback/notes.js';
import { edgeNow, growthViews, localDay, todoView } from '../app/words.js';
import { profitText } from '../app/views.js';
import { appState, interviewTurn, todo } from '../app/agents.js';
import { Harness } from '../src/harness.js';
import { ASK } from '../src/edge.js';
import { standingOf } from '../src/beachhead.js';
import { needRows } from '../src/needs.js';

const DAY = 86400000;
const newUi = more => ({ tab: 'today', busy: null, map: { view: 'map' }, apart: { view: 'form' }, docs: { id: '' }, ...more });

describe('the two versions of the app', () => {
  it('the app itself has nothing of the version for feedback', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'harness-build-'));
    try {
      const [app, more] = await Promise.all([buildApp({ out: join(dir, 'app.html') }), buildApp({ feedback: true, out: join(dir, 'more.html') })]).then(rs => rs.map(r => readFileSync(r.out, 'utf8')));
      for (const own of ['fb-bar', 'fb-note', 'fb-ink', 'agent-harness-feedback', 'Say what has to change', 'See every stage', 'agent-harness-notes']) {
        assert.ok(!app.includes(own), `“${own}” is in the app`);
        assert.ok(more.includes(own), `“${own}” isn’t in the version for feedback`);
      }
      assert.match(app, /<title>Agent harness<\/title>/);
      assert.match(more, /<title>Agent harness feedback<\/title>/);
      const about = html => /<meta name="claude:search" content="([^"]*)">/.exec(html)[1];
      assert.notEqual(about(more), about(app));
      assert.ok(about(more).length <= 600, 'the description is too long for the page');
      assert.match(about(more), new RegExp(`\\b${STAGES.length} screens`));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('the stages', () => {
  it('each has a name, something to think about, a part it belongs to and an icon', async () => {
    const { ICONS } = await import('../app/icons.js');
    const ids = [...STAGES, ...OTHERS].map(s => s.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const s of [...STAGES, ...OTHERS]) {
      assert.match(s.id, /^[a-z]+$/, 'it is in the address');
      assert.ok(PARTS[s.part], s.id);
      assert.ok(ICONS[s.pic], `${s.id}: no icon ${s.pic}`);
      if (STAGES.includes(s)) assert.ok(s.name.length <= 20, `“${s.name}” doesn’t fit in the bar on a phone`);
      assert.match(s.ask, /\?$/, s.id);
      if (s.point) assert.ok(POINTS.includes(s.point), `${s.id}: the example has no ${s.point}`);
    }
    assert.equal(stageBy('nothing'), null);
  });

  it('each says where it is made, and that is there', () => {
    const files = new Map(), read = f => { if (!files.has(f)) files.set(f, readFileSync(new URL(`../app/${f}`, import.meta.url), 'utf8')); return files.get(f); };
    for (const s of [...STAGES, ...OTHERS]) {
      for (const place of s.code.split(' · ')) {
        const [, file, names] = /^(\S+): (.+)$/.exec(place) || [];
        assert.ok(file, `${s.id}: “${place}”`);
        for (const name of names.split(', ')) assert.match(read(file), new RegExp(`(?:function|const|class) ${name}\\b|id="${name}"`), `${s.id}: ${file} has no ${name}`);
      }
    }
  });

  it('knows the screen it is on', () => {
    const ui = newUi();
    assert.equal(stageNow(null, ui), 'start');
    assert.equal(stageNow(null, ui, 'map'), 'map');
    assert.equal(stageNow(null, newUi({ map: { view: 'ideas' } }), 'map'), 'ideas');
    assert.equal(stageNow(null, ui, 'apart'), 'subject');
    assert.equal(stageNow(null, newUi({ apart: { view: 'found' } }), 'apart'), 'pieces');
  });
});

describe('the example', () => {
  const opened = async (story, s) => { const { store, now } = await story.at(s.point); return new Harness({ store, now }); };

  it('is at every stage where the list says it is, on whatever day somebody opens it', async () => {
    /* A Monday, a Sunday and the day after the clocks went back, in the time zone of whoever runs this. */
    await Promise.all([new Date(2027, 1, 1, 9), new Date(2027, 1, 7, 23, 59), new Date(2026, 9, 26, 0, 5)].map(async today => {
      const story = new Example({ today, ask: answers() });
      for (const s of STAGES.filter(x => x.point)) {
        const h = await opened(story, s), when = `${s.id}, on ${today.toDateString()}`;
        const open = { steps: 'editor', docs: 'docs', doc: 'docs' }[s.open] || '';
        const ui = newUi({ tab: s.tab || 'today', busy: s.open === 'work' ? { kind: 'run' } : null, docs: { id: s.open === 'doc' ? 'doc-1' : '' } });
        assert.equal(stageNow(h, ui, open), s.id, when);
        for (const x of todo(h)) assert.ok(todoView(h, x), when);
      }
      assert.equal(growthViews(await opened(story, stageBy('growth'))).length, 1, `one thing grows, on ${today.toDateString()}`);
      const end = await opened(story, STAGES.at(-1));
      assert.equal(localDay(end.now()), localDay(today.toISOString()), 'the story ends today');
      assert.match(profitText(end), /€/, 'and it earns something');
    }));
  });

  it('goes the whole way: it fits one small group, it grows there, that group is captured, and then the next, until nobody is left', async () => {
    const story = new Example({ ask: answers() }), at = async id => (await opened(story, stageBy(id))).made;
    const stands = async id => { const made = await at(id), x = made.beachNow(); return [x.stage, x.course.filter(c => c.is === 'yes').map(c => c.id).join(' '), made.rings().filter(r => r.state === 'won').length]; };
    assert.deepEqual(await stands('running'), ['same', 'pay', 0], 'some of them need something else');
    assert.deepEqual(await stands('beach'), ['back', 'same pay', 0]);
    assert.deepEqual(await stands('growth'), ['tell', 'same pay back come', 0], 'new ones come by themselves');
    assert.deepEqual(await stands('won'), ['won', 'same pay back come tell whole', 1]);
    assert.equal((await at('next')).latest('beachhead').status, 'waiting', 'who comes next waits for a yes');
    assert.deepEqual(await stands('only'), ['only', 'same pay back come tell whole', 3], 'group by group');
    /* Each week as many people or more, and never more than there are. */
    const { group } = (await at('won')).beachNow();
    assert.ok(group.counts.asked <= group.size && group.counts.paid <= group.counts.yes);
  });

  it('shows what people need as a guess, and then what they said about it', async () => {
    const story = new Example({ ask: answers() });
    const known = async id => { const { made } = await opened(story, stageBy(id)), m = made.latest('beachhead'); return needRows(standingOf(m)[0].need).map(x => [x.side, x.known]); };
    const all = ['job', 'pain-1', 'pain-2', 'pain-3', 'gain-1', 'gain-2'];
    assert.deepEqual(await known('groups'), all.map(side => [side, 'guess']));
    const said = [['job', 'heard'], ['pain-1', 'heard'], ['pain-2', 'guess'], ['pain-3', 'guess'], ['gain-1', 'guess'], ['gain-2', 'wrong']];
    assert.deepEqual(await known('needs'), said);
    assert.deepEqual(await known('beach'), said, 'and it stays that way');
  });

  it('starts from what the owner believes that most people would call wrong, and what people do shows step by step who is right', async () => {
    const story = new Example({ ask: answers() }), at = async id => opened(story, stageBy(id)), belief = 'They are tired of choosing';
    /* Claude asks it in the talk, as the last question. The owner's own words answer it, and the plan starts from it. */
    let h = await at('misses'), app = appState(h);
    assert.match(app.turns.at(-1).text, /^What do most people think about .+ that you believe is wrong\?/);
    assert.match(ASK, /^What do most people think about .+ that you believe is wrong\?$/, 'it is the question of the harness');
    assert.deepEqual([app.turns.at(-1).suggestions, app.draft.belief, app.ready, stageNow(h, newUi())], [['I don’t know yet'], null, false, 'misses']);
    app = appState(await at('agree'));
    assert.match(app.turns.at(-2).text, /I think they are tired of choosing/);
    assert.deepEqual([app.draft.belief.instead, app.ready], [belief, true]);
    /* The first idea to try follows from it, so what the owner measures shows more than whether it helps. The other could be anybody's. */
    h = await at('try');
    const t = h.tries.on('leverage');
    assert.deepEqual(t.go.ids.map(id => h.tries.version(t, id).draft.sheet.belief?.instead || null).sort(), [belief, null].sort());
    const stands = h => { const x = edgeNow(h); return [x.instead, x.corner, x.hand, !!x.again, x.said.length]; };
    assert.deepEqual(stands(h), [belief, '', false, false, 0], 'nobody knows yet');
    assert.deepEqual(stands(await at('edge')), [belief, 'edge', true, false, 1], 'tried at home it held, and four of five parents think otherwise');
    /* Tried by hand it can be luck, so the test with visitors is about it too, and that one settles it. */
    h = await at('approve');
    assert.deepEqual([h.experiments.get('exp-1').sees, stands(h)[2]], [{ most: h.edge.now().most, instead: belief, versions: ['B'] }, true]);
    h = await at('result');
    assert.deepEqual([stands(h), h.edge.now().so.test], [[belief, 'edge', false, false, 1], 'exp-1']);
    assert.deepEqual(stands(await at('only')), [belief, 'edge', false, true, 1], 'months later it is time to ask around again');
  });

  it('goes on without one, for an owner who doesn’t know it yet', async () => {
    const ask = answers(), h = await opened(new Example({ ask }), stageBy('misses')), app = await interviewTurn(h, ask, 'I don’t know yet');
    assert.deepEqual([app.ready, app.draft.belief, h.edge.now()], [true, null, null]);
    assert.match(app.turns.at(-1).text, /The team keeps looking for what others don’t see\./);
    assert.equal(stageNow(h, newUi()), 'agree');
  });

  it('lets what people do decide while little can be lost, holds back what is dangerous, and asks the owner once much can be lost', async () => {
    const story = new Example({ ask: answers() }), at = async id => opened(story, stageBy(id));
    const names = (h, t) => t.go.ids.map(id => h.tries.title(t, id)).sort(), used = (h, step) => h.made.list({ step }).map(m => [m.title, m.status]);
    /* Two ideas: the owner tries both, and what they measure decides about each. */
    let h = await at('try'), t = h.tries.on('leverage');
    assert.deepEqual([t.how, names(h, t)], ['measure', ['The dinners you know already', 'Two neighbours, one trip']]);
    assert.deepEqual(used(await at('model'), 'leverage'), [['The dinners you know already', 'in_use']], 'one of them held');
    /* Three offers next to each other, and one that another agent sees a danger in. */
    h = await at('side'); t = h.tries.on('offer');
    assert.deepEqual([t.how, names(h, t), t.held.map(v => [v.draft.title, v.dangers.map(d => d.what)])], ['count', ['A week to see first', 'One dinner, at three o’clock', 'Seven dinners, five minutes'], [['Seven dinners without nuts', ['A child with an allergy gets a dinner with nuts in it.']]]]);
    /* The best two go again to other people, and what does it twice is what the team works from. */
    h = await at('again'); t = h.tries.on('offer');
    assert.deepEqual([t.go.n, names(h, t), used(h, 'offer')], [2, ['A week to see first', 'One dinner, at three o’clock'], []]);
    assert.deepEqual(used(await at('source'), 'offer'), [['One dinner, at three o’clock', 'in_use']]);
    /* What can hurt somebody nobody tries: there is one of it, and the owner decides. */
    h = await at('made');
    assert.deepEqual([used(h, 'offer'), h.tries.on('offer'), todo(h).map(x => x.kind)], [[['No nuts, and somebody checked', 'waiting']], null, ['made']]);
    /* The test goes the same way, and all of it together cost next to nothing. */
    h = await at('result');
    const { quick, result } = h.experiments.get('exp-1'), { total, lost } = h.tries.room();
    assert.deepEqual([quick.go, result.goes.length, result.winner, total, lost], [2, 2, 'B', 500, 4]);
  });

  it('gives a business of its own every time, so that trying something out changes nothing at the next stage', async () => {
    const story = new Example({ ask: answers() });
    const one = await story.at('agreed'), two = await story.at('agreed');
    const h = new Harness(one), before = JSON.stringify(two.store.dump());
    h.workflow.unplug('owner', 'offer');
    assert.notEqual(JSON.stringify(one.store.dump()), before);
    assert.equal(JSON.stringify(two.store.dump()), before);
    assert.equal(JSON.stringify((await story.at('agreed')).store.dump()), before);
  });
});

/* The database as the artifact gives it: a copy that isn't confirmed first, and then what is there. */
function fakeDb() {
  const docs = new Map(), listeners = new Set(), db = { docs, down: false, writes: 0, tell: () => { for (const l of listeners) l(); } };
  const rows = path => [...docs].filter(([k]) => k.startsWith(`${path}/`)).map(([k, d]) => ({ id: k.split('/').pop(), exists: true, data: () => d }));
  const write = async fn => { await null; if (db.down) throw Object.assign(new Error('unavailable'), { code: 'unavailable' }); db.writes += 1; fn(); db.tell(); };
  db.collection = path => ({
    doc: id => ({ set: d => write(() => docs.set(`${path}/${id}`, structuredClone(d))), delete: () => write(() => docs.delete(`${path}/${id}`)) }),
    onSnapshot(next, fail) {
      if (db.closed) { setTimeout(() => fail({ code: 'invalid_argument' })); return; }
      setTimeout(() => { next({ docs: [], metadata: { fromCache: true } }); const run = () => next({ docs: rows(path), metadata: { fromCache: false } }); listeners.add(run); run(); });
    },
  });
  return db;
}
const user = { id: async () => 'u-1', can: async () => true };
const use = (db, who = user) => async name => ({ db, user: who })[name] ?? null;
const soon = () => new Promise(r => setTimeout(r, 5));
const note = (more = {}) => ({ id: noteId(), at: '2026-12-26T10:00:00.000Z', stage: 'made', stageName: 'What the team made', kind: 'change', text: 'The price first.', part: null, where: { example: true, business: 'Weekly meal planner' }, ...more });
const MINE = 'data/users/u-1/lists/feedback', BACK = 'data/users/u-1/lists/answers';

describe('the notes', () => {
  let device;
  beforeEach(() => { device = new Map(); globalThis.localStorage = { getItem: k => device.get(k) ?? null, setItem: (k, v) => { device.set(k, String(v)); } }; });
  const opened = async (db, who) => { let changes = 0; const n = new Notes(() => { changes += 1; }); n.connect(use(db, who)); await soon(); return Object.assign(n, { changes: () => changes }); };

  it('go to the viewer’s own private place in the database, and come back from there', async () => {
    const db = fakeDb(), notes = await opened(db), one = note();
    assert.equal(notes.where, 'saved');
    await notes.save(one);
    const { id, ...rest } = one;
    assert.deepEqual([...db.docs], [[`${MINE}/${id}`, rest]]);
    assert.equal(device.get('agent-harness-notes'), '{}', 'nothing waits on the device any more');
    await notes.save({ ...one, text: 'The price first, please.' });
    assert.deepEqual((await opened(db)).all.map(n => [n.id, n.text]), [[id, 'The price first, please.']]);
    await notes.drop(id);
    assert.equal(db.docs.size, 0);
    assert.deepEqual(notes.all, []);
  });

  it('stay on the device until the database has them, also when the page was closed in between', async () => {
    const db = fakeDb(), notes = await opened(db);
    db.down = true;
    const one = note();
    await notes.save(one);
    assert.equal(notes.failed, true);
    assert.equal(notes.all.length, 1, 'it is there for whoever wrote it');
    clearTimeout(notes.later);
    db.down = false;
    const again = await opened(db);
    assert.equal(db.docs.size, 1, 'the next time the page is open it goes');
    assert.deepEqual([again.failed, again.all.length], [false, 1]);

    /* One thrown away while the database was gone doesn't come back. */
    db.down = true;
    await again.drop(one.id);
    clearTimeout(again.later);
    assert.deepEqual(again.all, []);
    db.down = false;
    db.tell();
    assert.deepEqual(again.all, [], 'not from the database either');
    await again.push();
    assert.equal(db.docs.size, 0);
  });

  it('a note that changes while it is being saved is saved as it is now', async () => {
    const db = fakeDb(), notes = await opened(db), one = note();
    notes.save(one);
    notes.save({ ...one, text: 'Second thoughts.' });
    notes.save(note({ id: 'n-2', text: 'Another.' }));
    await notes.push();
    await soon();
    assert.deepEqual([...db.docs.values()].map(d => d.text).sort(), ['Another.', 'Second thoughts.']);
    assert.equal(device.get('agent-harness-notes'), '{}');
  });

  it('without a database, or without a right to write in it, they stay on the device', async () => {
    for (const [db, who] of [[null, user], [fakeDb(), null], [fakeDb(), { ...user, can: async () => false }], [fakeDb(), { id: async () => { throw new Error('no'); } }]]) {
      device.clear();
      const notes = await opened(db, who);
      assert.equal(notes.where, 'here');
      await notes.save(note());
      assert.equal(notes.failed, false);
      assert.equal((await opened(db, who)).all.length, 1);
      await notes.drop(notes.all[0].id);
      assert.equal(device.get('agent-harness-notes'), '{}');
    }
    const closed = Object.assign(fakeDb(), { closed: true });
    assert.equal((await opened(closed)).failed, true);
  });

  it('a device without room for them still shows them and saves them', async () => {
    globalThis.localStorage = { getItem() { throw new Error('no'); }, setItem() { throw new Error('full'); } };
    const db = fakeDb(), notes = await opened(db);
    await notes.save(note());
    assert.equal(db.docs.size, 1);
    assert.equal(notes.all.length, 1);
  });

  it('knows how each one stands: new, sent, read, answered and settled', async () => {
    const db = fakeDb(), notes = await opened(db), one = note(), get = () => notes.get(one.id), at = m => `2026-12-26T10:${m}:00.000Z`;
    const answer = async d => { db.docs.set(`${BACK}/${one.id}`, d); db.tell(); await soon(); };
    await notes.save(one);
    assert.equal(notes.stands(get()), 'new');
    await notes.save({ ...get(), sent: at('05') });
    assert.equal(notes.stands(get()), 'sent');
    await notes.save({ ...get(), text: 'The price at the top.', edited: at('06') });
    assert.equal(notes.stands(get()), 'new', 'Claude has it as it was');
    await answer({ got: at('07') });
    assert.equal(notes.stands(get()), 'read');
    await answer({ got: at('07'), said: [{ at: at('10'), state: 'changed', text: 'The price is under the title now.' }] });
    assert.equal(notes.stands(get()), 'answer');
    await notes.save({ ...get(), more: [{ at: at('20'), text: 'Not on my phone.' }] });
    assert.equal(notes.stands(get()), 'new');
    assert.deepEqual(notes.talk(get()).map(x => [x.who, x.text]), [['claude', 'The price is under the title now.'], ['you', 'Not on my phone.']]);
    await answer({ got: at('21'), said: [{ at: at('10'), state: 'changed', text: 'The price is under the title now.' }, { at: at('30'), state: 'changed', text: 'On a phone too.' }] });
    assert.equal(notes.stands(get()), 'answer');
    await notes.save({ ...get(), ok: at('40') });
    assert.equal(notes.stands(get()), 'right');
    /* One answer that isn't in a list counts as well. */
    await notes.save(note({ id: 'n-2' }));
    db.docs.set(`${BACK}/n-2`, { at: at('30'), state: 'question', text: 'Which price?' });
    db.tell(); await soon();
    assert.equal(notes.stands(notes.get('n-2')), 'answer');
  });
});

describe('the notes as a message to Claude', () => {
  const size = t => new TextEncoder().encode(t).length;

  it('says for each what it is about, what somebody thinks and what they wrote', () => {
    const { text, shown } = letter([
      note({ part: { says: '€6 a month', inside: 'Seven dinners, five minutes', path: '#panel > p' } }),
      note({ kind: 'good', text: '', stageName: 'The numbers', where: { example: false, business: 'The bakery' } }),
      note({ kind: '', text: 'It should\nwork in Dutch.\u0007', stage: 'app', stageName: 'The whole app', where: { example: false, business: '' }, more: [{ at: 'x', text: 'And in German.' }] }),
    ]);
    assert.equal(shown, 3);
    assert.equal(text, `Feedback on the agent harness app: 3 notes.

1. What the team made, in the example: should change
   About: “€6 a month”, in “Seven dinners, five minutes”
   The price first.

2. The numbers, in “The bakery”: good

3. The whole app
   It should
   work in Dutch.
   Later: And in German.

How to read and answer them: app/feedback/README.md in agent-harness.`);
  });

  it('fits in one comment, however many there are and whatever is in them', () => {
    const many = Array.from({ length: 60 }, (_, i) => note({ text: `Note ${i + 1}: €… “één” 日本 ${'x'.repeat(40 + i)}` }));
    const { text, shown } = letter(many, 4096);
    assert.ok(size(text) <= 4096 && size(text) > 3500, `${size(text)} bytes`);
    assert.match(text, new RegExp(`And ${60 - shown} more, in the app’s database\\.`));
    assert.match(text, /^Feedback on the agent harness app: 60 notes\./);
    const one = letter([note({ text: 'y'.repeat(4000), part: { says: 'z'.repeat(140), inside: '' } })], 4096);
    assert.ok(size(one.text) <= 4096);
    assert.match(one.text, /1 note\./);
  });
});
