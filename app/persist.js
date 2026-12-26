/* Saving businesses in the artifact's database, in the viewer's own private space (data/users/<id>),
   which nobody else can read, the artifact's owner included. Each business is one document, its
   manifest, with the workspace in chunks below it. A chunk is named by its content, so a save writes
   only the chunks that changed, then the manifest, then removes the chunks nothing points to any more.
   The manifest is the one place that says which chunks make up the workspace: a save cut off halfway
   leaves the last whole one in place. The append-only logs go in groups of rows, so new rows touch
   only the last group. */
import { sha256, hex, randomHex } from '../src/util.js';
import { MemoryStore, DUMP_FORMAT } from '../src/store-memory.js';

const LIMIT = 200000; /* bytes in one chunk document; the database takes up to 256 KiB */
const GROUP = 500; /* rows of an append-only log in one part */

const bytes = s => new TextEncoder().encode(s).length;

/** The workspace as named parts. */
export function parts(dump) {
  const out = [['c', dump.counters]];
  for (const [kind, rows] of Object.entries(dump.records)) out.push([`r.${kind}`, rows]);
  for (let i = 0; i * GROUP < dump.events.length; i++) out.push([`e.${i}`, dump.events.slice(i * GROUP, (i + 1) * GROUP)]);
  out.push(['v', dump.versions]);
  for (let i = 0; i * GROUP < dump.observations.length; i++) out.push([`o.${i}`, dump.observations.slice(i * GROUP, (i + 1) * GROUP)]);
  return out;
}

export function fromParts(map) {
  const groups = prefix => [...map.keys()].filter(n => n.startsWith(prefix)).sort((a, b) => Number(a.slice(2)) - Number(b.slice(2))).flatMap(n => map.get(n));
  const records = {};
  for (const [name, value] of map) if (name.startsWith('r.')) records[name.slice(2)] = value;
  return { format: DUMP_FORMAT, counters: map.get('c') || {}, records, events: groups('e.'), versions: map.get('v') || [], observations: groups('o.') };
}

/** A text in pieces small enough for one document each. */
export function pieces(text) {
  if (bytes(JSON.stringify({ t: text })) <= LIMIT) return [text];
  let cut = Math.floor(text.length / 2);
  const c = text.charCodeAt(cut - 1);
  if (c >= 0xd800 && c <= 0xdbff) cut--;
  return [...pieces(text.slice(0, cut)), ...pieces(text.slice(cut))];
}

async function each(items, limit, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

const listOf = snap => snap.docs.filter(d => d.exists && d.data()?.kind === 'business')
  .map(d => { const m = d.data(); return { id: d.id, name: String(m.name || ''), stage: String(m.stage || ''), profit: String(m.profit || ''), turn: String(m.turn || ''), team: Number(m.team) || 0, guests: Number(m.guests) || 0, savedAt: String(m.savedAt || '') }; })
  .sort((a, b) => b.savedAt.localeCompare(a.savedAt));

/* What somebody took apart on the start page (apart.js): one document each, beside the businesses. */
const apartOf = snap => snap.docs.filter(d => d.exists && d.data()?.kind === 'apart').flatMap(d => { try { return [{ ...JSON.parse(d.data().t), id: d.id }]; } catch { return []; } })
  .sort((a, b) => String(b.at).localeCompare(String(a.at)));

export class SaveConflict extends Error {
  constructor() {
    super('This business was changed in another tab or on another device. Open it again to see the newest version.');
    this.name = 'SaveConflict';
  }
}

export class Saver {
  constructor(db, uid) {
    this.db = db;
    this.col = `data/users/${uid}`;
    this.known = new Map();
  }

  manifest(bid) { return this.db.doc(`${this.col}/${bid}`); }

  chunk(bid, cid) { return this.manifest(bid).collection('chunks').doc(cid); }

  /** The viewer's businesses, newest first. */
  async list() {
    return listOf(await this.db.collection(this.col).get());
  }

  /** The list, live: onList({ items, apart, cached }) on every change, from this device or another. apart is what
      the viewer took apart. cached means the store hasn't confirmed it yet. Returns the unsubscribe. */
  watch(onList, onError) {
    return this.db.collection(this.col).onSnapshot(snap => onList({ items: listOf(snap), apart: apartOf(snap), cached: !!snap.metadata?.fromCache }), onError);
  }

  /** Keeps something the viewer took apart, or throws it away. */
  async keepApart({ id, ...x }) { await this.manifest(id).set({ kind: 'apart', format: 1, at: x.at, t: JSON.stringify(x) }); }

  async dropApart(id) { await this.manifest(id).delete(); }

  async load(bid) {
    const snap = await this.manifest(bid).get();
    if (!snap.exists) throw new Error('This business isn’t saved here any more.');
    const m = snap.data();
    const named = Object.entries(m.parts || {}).map(([name, ids]) => [name, String(ids).split(' ').filter(Boolean)]);
    const ids = [...new Set(named.flatMap(([, list]) => list))];
    const texts = new Map();
    await each(ids, 6, async cid => {
      const c = await this.chunk(bid, cid).get();
      if (!c.exists) throw new Error('Part of this business is missing from storage, so it can’t be opened.');
      texts.set(cid, c.data().t);
    });
    const map = new Map(named.map(([name, list]) => [name, JSON.parse(list.map(cid => texts.get(cid)).join(''))]));
    this.known.set(bid, { rev: m.rev, chunks: new Set(ids) });
    return MemoryStore.load(fromParts(map));
  }

  /** Saves the workspace. meta (name, stage, profit, turn, team) goes in the manifest, for the list. */
  async save(bid, store, meta = {}) {
    const before = this.known.get(bid) || { rev: null, chunks: new Set() };
    const now = await this.manifest(bid).get();
    if ((now.exists ? now.data().rev : null) !== before.rev) throw new SaveConflict();
    const named = parts(store.dump()).map(([name, value]) => [name, pieces(JSON.stringify(value)).map(t => ({ t, id: hex(sha256(t)).slice(0, 24) }))]);
    const fresh = new Map();
    for (const [, list] of named) for (const p of list) if (!before.chunks.has(p.id)) fresh.set(p.id, p.t);
    for (const [cid, t] of fresh) await this.chunk(bid, cid).set({ t });
    const rev = randomHex(8);
    await this.manifest(bid).set({
      kind: 'business', format: 1, name: String(meta.name || ''), stage: String(meta.stage || ''), profit: String(meta.profit || ''), turn: String(meta.turn || ''), team: Number(meta.team) || 0, guests: Number(meta.guests) || 0, rev, savedAt: new Date().toISOString(),
      parts: Object.fromEntries(named.map(([name, list]) => [name, list.map(p => p.id).join(' ')])),
    });
    const keep = new Set(named.flatMap(([, list]) => list.map(p => p.id)));
    this.known.set(bid, { rev, chunks: keep });
    for (const cid of before.chunks) if (!keep.has(cid)) await this.chunk(bid, cid).delete().catch(() => {});
    return { rev, written: fresh.size };
  }

  async remove(bid) {
    const snap = await this.manifest(bid).get();
    if (snap.exists) {
      const ids = new Set(Object.values(snap.data().parts || {}).flatMap(v => String(v).split(' ').filter(Boolean)));
      for (const cid of ids) await this.chunk(bid, cid).delete().catch(() => {});
      await this.manifest(bid).delete();
    }
    this.known.delete(bid);
  }
}
