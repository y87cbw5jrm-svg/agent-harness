/* What makes a report good for a reader with little time, as far as a test can tell: the rules of Elling and
   others, Rapportagetechniek, in words of our own. The project documents are held against them in both
   languages, at every moment a document can be about. */
import { KINDS, LABELS } from '../src/document-words.js';
import { CODE } from './business.js';

/** Everything in a document, block by block, with the part it is in. */
export const blocksOf = d => d.parts.flatMap(p => [...p.blocks, ...p.sections.flatMap(s => s.blocks)].map(b => ({ ...b, part: p })));
const strings = v => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : []);
/** Every text of a document that a reader sees. */
export const textsOf = d => [d.title, d.about, d.reader, d.question, d.note, ...d.parts.flatMap(p => [p.heading, ...p.sections.map(s => s.heading), ...p.blocks.flatMap(({ type, ...b }) => strings(b)), ...p.sections.flatMap(s => s.blocks.flatMap(({ type, ...b }) => strings(b)))])].filter(Boolean);
/** The words that are the harness's own: without what the owner, the team or a customer wrote. */
const own = s => s.replace(/“[^”]*”/g, '“…”');
const sentences = s => own(s).split(/(?<=[.!?])\s+/).filter(Boolean);
const words = s => s.split(/\s+/).filter(Boolean).length;

/* Words that give away the other language. What they have in common isn't in the list. */
const FOREIGN = { nl: /\b(?:the|and|with|this|that|which|were|from|they|chapter|table|what|does)\b/i, en: /\b(?:de|het|een|van|niet|voor|wordt|hoofdstuk|tabel|welke|zijn|bij)\b/i };

/** What is wrong with a document, in words. An empty list is what a test wants. theirs: texts that stand in it
    as somebody else wrote them, in the language they wrote in. */
export function faults(d, theirs = []) {
  const out = [], l = LABELS[d.lang], roles = d.parts.map(p => p.role), all = textsOf(d), blocks = blocksOf(d);
  const wrong = (ok, what) => { if (!ok) out.push(`${d.kind} (${d.lang}): ${what}`); };
  const ps = blocks.filter(b => b.type === 'p' && !theirs.includes(b.text));
  const chapters = d.parts.filter(p => /^\d+$/.test(p.no)), said = ps.map(b => b.text).join('\n');
  const chapterWord = d.lang === 'nl' ? 'hoofdstuk(?:ken)?' : 'chapters?';

  /* The front: a title that says something, for whom, and the question it answers. */
  wrong(d.title && d.title.length <= 90 && !/[.]$/.test(d.title), `the title is “${d.title}”`);
  wrong(d.title !== KINDS[d.kind][d.lang][0], 'the title only says what kind of document it is');
  wrong(d.reader && !/[.]$/.test(d.reader), 'it doesn’t say for whom it is');
  wrong(/\?$/.test(d.question), `the question is “${d.question}”`);

  /* Summary first: short, and readable on its own. */
  const [summary, intro] = d.parts, sum = summary.blocks.flatMap(({ type, ...b }) => strings(b)).join(' ');
  wrong(roles[0] === 'summary' && roles.indexOf('summary', 1) < 0, `it starts with ${roles[0]}`);
  wrong(words(sum) >= 8 && words(sum) <= 150, `the summary has ${words(sum)} words`);
  wrong(!new RegExp(`\\b(?:${chapterWord}|${l.table}|${l.appendix}) [0-9A-J]\\b`, 'i').test(own(sum)), 'the summary refers to the rest of the document');

  /* Then why there is a report, its question, and how it is set up. */
  wrong(roles[1] === 'introduction', `after the summary comes ${roles[1]}`);
  const about = intro.blocks.filter(b => b.type === 'p').map(b => b.text).join(' ');
  wrong(/\?/.test(about), 'the introduction doesn’t give the question');
  wrong(new RegExp(`\\b${chapterWord} \\d`, 'i').test(about), 'the introduction doesn’t say how the document is set up');

  /* Numbered chapters with headings that tell something, none of them empty, and what they refer to exists. */
  chapters.forEach((p, i) => wrong(p.no === String(i + 1), `chapter ${i + 1} has number ${p.no}`));
  for (const p of d.parts) {
    wrong(p.blocks.length || p.sections.length, `“${p.heading}” is empty`);
    const heads = p.sections.map(s => s.heading);
    wrong(new Set(heads).size === heads.length, `“${p.heading}” has two parts with the same heading`);
    for (const h of [p.heading, ...heads]) wrong(h && h.length <= 110 && !/[.:]$/.test(own(h)), `a heading is “${h}”`);
  }
  wrong(new Set(d.parts.map(p => p.heading)).size === d.parts.length, 'two chapters have the same heading');
  for (const [, n, m] of said.matchAll(new RegExp(`\\b${chapterWord} (\\d+)(?: (?:and|en|to|tot en met) (\\d+))?`, 'gi'))) wrong(Number(m || n) <= chapters.length, `it refers to chapter ${m || n} of ${chapters.length}`);
  /* Appendix A, Appendices A and B, Bijlage A tot en met C */
  const added = [...said.matchAll(d.lang === 'nl' ? /\bbijlage ([A-Z])(?: (?:en|tot en met) ([A-Z]))?\b/gi : /\bappendi(?:x|ces) ([A-Z])(?: (?:and|to) ([A-Z]))?\b/gi)];
  for (const p of d.parts.filter(x => x.role === 'appendix')) wrong(added.some(([, a, z = a]) => a <= p.no && p.no <= z), `nothing refers to appendix ${p.no}`);

  /* The end answers the question, and every recommendation says who, what and when. */
  if (d.kind !== 'plan') wrong(roles.filter(r => r !== 'appendix').pop() === 'conclusion', 'it doesn’t end with a conclusion');
  const acts = blocks.filter(b => b.type === 'actions');
  wrong(acts.length || d.kind === 'plan', 'it doesn’t say who does what');
  for (const r of acts.flatMap(b => b.rows)) wrong(r.length === 3 && r.every(Boolean) && !/[.]$/.test(r[1]), `a recommendation is ${JSON.stringify(r)}`);

  /* Tables have a number and a caption, and the text of their own part leads to them. */
  const tables = blocks.filter(b => b.type === 'table');
  tables.forEach((b, i) => {
    wrong(b.no === String(i + 1), `table ${i + 1} has number ${b.no}`);
    wrong(b.caption && !/[.]$/.test(own(b.caption)), `table ${b.no} has the caption “${b.caption}”`);
    wrong(b.head.length > 1 && b.head.every(Boolean) && b.rows.every(r => r.length === b.head.length && r.every(Boolean)), `table ${b.no} has an empty cell`);
    const near = blocks.filter(x => x.type === 'p' && x.part === b.part).map(x => x.text).join('\n');
    const several = [...near.matchAll(d.lang === 'nl' ? /tabel (\d+) (?:tot en met|en) (\d+)/gi : /tables (\d+) (?:to|and) (\d+)/gi)].some(([, a, z]) => Number(a) <= i + 1 && i + 1 <= Number(z));
    wrong(several || new RegExp(`\\b${l.table} ${b.no}\\b`, 'i').test(near), `the text doesn’t lead to table ${b.no}`);
  });

  /* Short sentences and short paragraphs, each a whole sentence. */
  for (const { text } of ps) {
    wrong(sentences(text).length <= 6, `a paragraph has ${sentences(text).length} sentences: “${text}”`);
    wrong(/[.!?:]$/.test(own(text).replace(/”$/, '')) || /[.!?:]”?$/.test(text), `a paragraph stops halfway: “${text}”`);
  }
  for (const s of [...ps.map(b => b.text), ...blocks.flatMap(b => b.items || [])].flatMap(sentences)) {
    wrong(words(s) <= 32, `a sentence has ${words(s)} words: “${s}”`);
    wrong((s.match(/: /g) || []).length < 2, `a sentence has two colons: “${s}”`);
  }
  for (const s of ps.flatMap(b => sentences(b.text))) wrong(!/^[a-z]/.test(s), `a sentence starts with a small letter: “${s}”`);

  /* One language, and nothing that only a computer understands. */
  const labels = [...ps.map(b => own(b.text)), ...d.parts.flatMap(p => [p.heading, ...p.sections.map(s => s.heading)]).map(own), ...tables.flatMap(b => [own(b.caption), ...b.head]), ...blocks.filter(b => b.type === 'facts' && b.part.role !== 'appendix').flatMap(b => b.rows.map(r => r[0])), d.reader, d.question];
  for (const t of labels) wrong(!FOREIGN[d.lang].test(t), `another language: “${t}”`);
  for (const t of all) {
    wrong(!CODE.test(t), `code in “${t}”`);
    wrong(!/\bNaN\b|\bnull\b|\[object|[{}\uE000\uE001]|-€0(?![.,]\d*[1-9])|\s[,.;](?:\s|$)|\.\.(?!\.)|“”|€ /.test(t), `a mistake in “${t}”`);
  }
  return [...new Set(out)];
}
