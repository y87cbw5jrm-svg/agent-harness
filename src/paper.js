/* Puts a report together, the way Elling and others teach it in Rapportagetechniek, for readers with little
   time: a title that says something, the question the report answers, a summary that can be read on its own,
   an introduction (why this report, its question, how it is set up), numbered chapters, a conclusion that
   answers the question, and who does what by when. Chapters and tables get their numbers here, and so do the
   references to them.

   A paper is plain data: { title, about, reader, question, parts: [{ role, key, no, heading, blocks,
   sections }] }. about says what the paper is about when the title doesn't. role is summary,
   introduction, chapter, conclusion or appendix. A block is one of:
     { type: 'p' | 'quote' | 'note', text }
     { type: 'list' | 'steps', items: [text] }
     { type: 'facts', rows: [[label, text]] }          label and value, for what the owner or the team wrote
     { type: 'table', no, caption, head, rows }
     { type: 'actions', rows: [[who, what, when]] }
     { type: 'sign', rows: [label] }                   lines to sign on
     { type: 'record', of, … }                         something that is looked up when the paper is read:
                                                       what was decided about it, or a text the team made */
import { sentence } from './util.js';

const text = type => value => (value ? { type, text: String(value) } : null);
export const p = text('p');
export const quote = text('quote');
export const note = text('note');
const items = type => list => { const kept = (list || []).filter(Boolean).map(String); return kept.length ? { type, items: kept } : null; };
export const ul = items('list');
export const ol = items('steps');
/** Rows of a label and a value; a row without a value falls away. */
export const facts = rows => { const kept = rows.filter(r => r && r[1]).map(([k, v]) => [k, String(v)]); return kept.length ? { type: 'facts', rows: kept } : null; };
/** key names the table for tableNo(key) in a text. A table without rows falls away, and so does a column
    with nothing in it. An empty cell gets a dash. */
export const table = (key, caption, head, rows) => {
  const all = rows.filter(Boolean).map(r => r.map(c => String(c ?? '')));
  const cols = head.map((x, i) => i).filter(i => i === 0 || all.some(r => r[i]));
  return all.length ? { type: 'table', key, caption, head: cols.map(i => head[i]), rows: all.map(r => cols.map(i => r[i] || '–')) } : null;
};
/** Who does what, and when: a recommendation without these three isn't one. */
export const actions = rows => { const kept = rows.filter(Boolean); return kept.length ? { type: 'actions', rows: kept } : null; };
export const sign = rows => ({ type: 'sign', rows });
export const record = (of, rest = {}) => ({ type: 'record', of, ...rest });

/* A reference stands between two marks until the paper is put together and the numbers are known. */
const OPEN = '\uE000', SHUT = '\uE001';
/** The number of a chapter: "chapter 3". */
export const chapter = key => `${OPEN}${key}${SHUT}`;
/** The number of a table: "table 1". */
export const tableNo = key => `${OPEN}#${key}${SHUT}`;

export const part = (role, key, heading, ...blocks) => {
  const kept = blocks.flat(3).filter(Boolean);
  return { role, key, heading, blocks: kept.filter(b => b.type !== 'section'), sections: kept.filter(b => b.type === 'section').map(({ type, ...s }) => s) };
};
/** A part of a chapter with a heading of its own. Without blocks it falls away. */
export const section = (heading, ...blocks) => { const kept = blocks.flat(3).filter(Boolean); return kept.length ? { type: 'section', heading, blocks: kept } : null; };

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Numbers the parts and the tables, and fills in the references. Parts without anything in them fall away. */
export function paper({ title, about = '', reader, question, parts }) {
  const kept = parts.filter(x => x && (x.blocks.length || x.sections.length));
  const no = new Map();
  let n = 0, a = 0, t = 0;
  const numbered = kept.map(x => {
    const out = { ...x, no: x.role === 'summary' ? '' : x.role === 'appendix' ? LETTERS[a++] : String(++n) };
    no.set(x.key, out.no);
    return out;
  });
  const tables = blocks => blocks.map(b => {
    if (b.type !== 'table') return b;
    const { key, ...rest } = b;
    no.set(`#${key}`, String(++t));
    return { ...rest, no: String(t) };
  });
  const done = numbered.map(x => ({ ...x, blocks: tables(x.blocks), sections: x.sections.map((s, i) => ({ no: x.no ? `${x.no}.${i + 1}` : '', heading: s.heading, blocks: tables(s.blocks) })) }));
  const fill = v => (typeof v === 'string' ? v.replace(/\uE000([^\uE001]*)\uE001/g, (m, key) => no.get(key) || '').replace(/[\uE000\uE001]/g, '')
    : Array.isArray(v) ? v.map(fill) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v);
  return fill({ title, about: title.toLowerCase().includes(about.toLowerCase()) ? '' : about, reader, question, parts: done });
}

/** Several sentences as one paragraph. */
export const say = (...sentences) => sentences.filter(Boolean).map(sentence).join(' ');
/** A text between quotes. It loses the quotes and the full stop it has already. */
export const quoted = s => `“${String(s || '').trim().replace(/^[“"](.*)[”"]$/s, '$1').replace(/[.]$/, '')}”`;
