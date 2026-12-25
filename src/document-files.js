/* A project document as a file: Word to go on with, a page to read or print, and Markdown for agents, the
   terminal and whatever takes plain text. In goes what documents.read() gives. Nothing is installed for it,
   and the app in the browser makes the same files as the command line. */
import { LABELS } from './document-words.js';
import { localDay, speaker } from './plain.js';

const labels = doc => LABELS[doc.lang];
/** The plan and the final report have a front page and a table of contents. The others are short enough to do
    without. */
export const isLong = doc => ['plan', 'final'].includes(doc.kind);
/* The plan is known by its version. Of the others there usually is only one. */
const counts = doc => doc.kind === 'plan' || doc.version > 1;
/** What a first page says about the document, as rows of a label and a value. */
export function facts(doc) {
  const l = labels(doc), version = counts(doc);
  return [[l.project, doc.project], [l.date, speaker({ lang: doc.lang, currency: 'EUR' }).date(doc.day)], version ? [l.version, String(doc.version)] : null, [l.for, doc.reader], [l.question, doc.question]].filter(r => r && r[1]);
}
/** The number before a heading: "3", "3.1" or "Appendix A". */
const numberOf = (doc, part) => (part.role === 'appendix' ? `${labels(doc).appendix} ${part.no}` : part.no);
const who = doc => { const l = labels(doc); return [l.who, l.what, l.when]; };

/* ---------- Markdown ---------- */

const md = s => String(s).replace(/</g, '\\<');
const cell = s => md(s).replace(/\|/g, '\\|').replace(/\n/g, '<br>');
const mdTable = (head, rows) => [head, head.map(() => '---'), ...rows].map((r, i) => `| ${r.map(c => (i === 1 ? c : cell(c))).join(' | ')} |`).join('\n');
/* A second line of an item stays part of that item. */
const hung = (mark, s) => `${mark} ${md(s).replace(/\n/g, `  \n${' '.repeat(mark.length + 1)}`)}`;

function mdBlock(doc, b) {
  switch (b.type) {
    case 'quote': return md(b.text).split('\n').map(x => `> ${x}`).join('\n');
    case 'note': return `*${md(b.text)}*`;
    case 'head': return `**${md(b.text)}**`;
    case 'list': return b.items.map(x => hung('-', x)).join('\n');
    case 'steps': return b.items.map((x, i) => hung(`${i + 1}.`, x)).join('\n');
    case 'facts': case 'decision': return b.rows.map(([k, v]) => hung('-', `**${k}:** ${v}`)).join('\n');
    case 'table': return `${labels(doc).table} ${b.no}. ${md(b.caption)}\n\n${mdTable(b.head, b.rows)}`;
    case 'actions': return mdTable(who(doc), b.rows);
    case 'sign': return b.rows.map(x => `${x}: ______________________________`).join('\n\n');
    default: return md(b.text).replace(/\n/g, '  \n');
  }
}

export function toMarkdown(doc) {
  const out = [`# ${md(doc.title)}`];
  if (doc.about) out.push(md(doc.about));
  out.push([`- **${doc.name}**`, ...facts(doc).map(([k, v]) => `- ${k}: ${md(v)}`)].join('\n'));
  if (doc.note) out.push(`*${md(doc.note)}*`);
  for (const part of doc.parts) {
    out.push(`## ${[numberOf(doc, part), md(part.heading)].filter(Boolean).join(' ')}`, ...part.blocks.map(b => mdBlock(doc, b)));
    for (const s of part.sections) out.push(`### ${[s.no, md(s.heading)].filter(Boolean).join(' ')}`, ...s.blocks.map(b => mdBlock(doc, b)));
  }
  return `${out.join('\n\n')}\n`;
}

/* ---------- a page ---------- */

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const htm = s => esc(s).replace(/\n/g, '<br>');
const rows = (cls, list) => `<dl class="${cls}">${list.map(([k, v]) => `<div><dt>${htm(k)}</dt><dd>${htm(v)}</dd></div>`).join('')}</dl>`;
/* On a phone a row of a table becomes a block, and every cell says which column it is from. */
const htmlTable = (head, list) => `<table><thead><tr>${head.map(h => `<th scope="col">${htm(h)}</th>`).join('')}</tr></thead><tbody>${list.map(r => `<tr>${r.map((c, i) => `<td data-l="${esc(head[i])}">${htm(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;

function htmlBlock(doc, b, h) {
  switch (b.type) {
    case 'quote': return `<blockquote><p>${htm(b.text)}</p></blockquote>`;
    case 'note': return `<p class="note">${htm(b.text)}</p>`;
    case 'head': return `<h${h + 3} class="made">${htm(b.text)}</h${h + 3}>`;
    case 'text': return `<p class="made">${htm(b.text)}</p>`;
    case 'list': return `<ul>${b.items.map(x => `<li>${htm(x)}</li>`).join('')}</ul>`;
    case 'steps': return `<ol>${b.items.map(x => `<li>${htm(x)}</li>`).join('')}</ol>`;
    case 'facts': return rows('facts', b.rows);
    case 'decision': return rows('decision', b.rows);
    case 'table': return `<figure><figcaption><b>${labels(doc).table} ${b.no}.</b> ${htm(b.caption)}</figcaption>${htmlTable(b.head, b.rows)}</figure>`;
    case 'actions': return `<figure>${htmlTable(who(doc), b.rows)}</figure>`;
    case 'sign': return rows('sign', b.rows.map(x => [x, '']));
    default: return `<p>${htm(b.text)}</p>`;
  }
}

/** The document as HTML without a page around it. h: the level of its title, 1 on a page of its own. id: what
    the ids of its chapters start with. fold: the table of contents opens with a tap, for a small screen. */
export function toBody(doc, { h = 1, id = 'part', fold = false } = {}) {
  const l = labels(doc), at = (i, j) => `${id}-${i + 1}${j === undefined ? '' : `-${j + 1}`}`;
  const heading = (level, no, text) => `<h${level}>${no ? `<span class="no">${no}</span> ` : ''}${htm(text)}</h${level}>`;
  const chapters = `<ol>${doc.parts.map((p, i) => `<li><a href="#${at(i)}">${p.no ? `<span class="no">${numberOf(doc, p)}</span> ` : ''}${htm(p.heading)}</a></li>`).join('')}</ol>`;
  const contents = !isLong(doc) ? '' : `<nav class="contents" aria-label="${l.contents}">${fold ? `<details><summary>${l.contents}</summary>${chapters}</details>` : `<h${h + 1}>${l.contents}</h${h + 1}>${chapters}`}</nav>`;
  return `<header class="front${isLong(doc) ? ' long' : ''}"><div class="name"><p class="kind">${htm(doc.name)}</p><h${h}>${htm(doc.title)}</h${h}>${doc.about ? `<p class="about">${htm(doc.about)}</p>` : ''}</div>${rows('facts', facts(doc))}${doc.note ? `<p class="note">${htm(doc.note)}</p>` : ''}</header>${contents}
${doc.parts.map((p, i) => `<section class="${p.role}" id="${at(i)}">${heading(h + 1, numberOf(doc, p), p.heading)}${p.blocks.map(b => htmlBlock(doc, b, h)).join('\n')}
${p.sections.map((s, j) => `<section id="${at(i, j)}">${heading(h + 2, s.no, s.heading)}${s.blocks.map(b => htmlBlock(doc, b, h)).join('\n')}</section>`).join('\n')}</section>`).join('\n')}`;
}

/* A page for on the screen and on paper: A4, a front page for a long document, tables whose heads come back on
   the next page, and nothing that needs the internet. */
const STYLE = `:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;background:#f4f4f2;color:#171717;font:16px/1.6 "Instrument Sans",Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:820px;margin:0 auto;background:#fff;padding:clamp(20px,6vw,72px)}
h1{font-size:clamp(28px,6vw,40px);line-height:1.12;margin:0 0 .3em;letter-spacing:-.01em}h2{font-size:24px;line-height:1.25;margin:2.2em 0 .6em}h3{font-size:18px;line-height:1.3;margin:1.8em 0 .4em}h4{font-size:16px;margin:1.4em 0 .3em}
p,ul,ol,dl,figure,blockquote{margin:0 0 1em}ul,ol{padding-left:1.4em}li{margin:0 0 .35em}
.kind{font-weight:700;margin:0 0 .6em}.about{font-size:19px;color:#454545}.no{font-variant-numeric:tabular-nums;margin-right:.35em}
.name{border-bottom:4px solid #e5352b;padding-bottom:.4em;margin-bottom:1em}
dl.facts div,dl.decision div{display:grid;grid-template-columns:minmax(110px,24%) 1fr;gap:4px 16px;padding:.45em 0;border-bottom:1px solid #dcdcd8}dt{font-weight:700}dd{margin:0}
dl.decision{background:#f4f4f2;padding:.4em 16px;border-left:4px solid #171717}dl.decision div:last-child{border-bottom:0}
dl.sign div{display:grid;grid-template-columns:minmax(110px,24%) 1fr;gap:16px;align-items:end;min-height:52px}dl.sign dd{border-bottom:1px solid #171717;height:100%}
.contents ol{list-style:none;padding:0}.contents a{display:block;padding:.35em 0;color:inherit}.contents .no{display:inline-block;min-width:1.7em}
blockquote{border-left:4px solid #e5352b;padding:.1em 0 .1em 16px}blockquote p{margin:0}.note{background:#f4f4f2;padding:.6em 14px}
.made{border-left:2px solid #dcdcd8;padding-left:14px;margin-left:0}
figcaption{margin:0 0 .5em}table{width:100%;border-collapse:collapse;font-size:15px;line-height:1.45}th,td{text-align:left;vertical-align:top;padding:.5em 12px .5em 0;border-bottom:1px solid #dcdcd8;overflow-wrap:break-word}th{border-bottom:2px solid #171717}
@media screen and (max-width:640px){thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}tr{display:block;padding:.6em 0;border-bottom:1px solid #dcdcd8}td{display:block;border:0;padding:.15em 0}td:first-child{font-weight:700}td+td::before{content:attr(data-l) ": ";color:#5c5c58}dl.facts div,dl.decision div{grid-template-columns:1fr;gap:0}.front dl.facts div{grid-template-columns:92px 1fr}}
@media print{body{background:#fff;font-size:10.5pt;line-height:1.45}main{max-width:none;padding:0}h2{font-size:17pt;margin:1.7em 0 .5em}h3{font-size:12.5pt;margin:1.3em 0 .3em}table,dl{font-size:9.5pt}th,td,dl.facts div{padding-top:.35em;padding-bottom:.35em}p,ul,ol,dl,figure,blockquote{margin-bottom:.75em}h2,h3,h4,figcaption,.kind{break-after:avoid}p:has(+ul,+ol,+dl,+figure,+blockquote,+.made){break-after:avoid}tr,li,dl div,dl.decision,dl.sign,blockquote{break-inside:avoid}thead{display:table-header-group}a{text-decoration:none}
.front.long{padding-top:70mm;break-after:page}.contents{break-after:page}.appendix{break-before:page}}
@page{size:A4;margin:20mm 21mm 22mm}`;

export function toHtml(doc) {
  const l = labels(doc), foot = s => s.replace(/[\\"<>\n]/g, ' ');
  return `<!doctype html>
<html lang="${doc.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(`${doc.name}: ${doc.title}`)}</title>
<style>${STYLE}
@page{@bottom-left{content:"${foot(`${doc.project} · ${doc.name}${counts(doc) ? `, ${l.version.toLowerCase()} ${doc.version}` : ''}`)}";font:9pt Arial,sans-serif}@bottom-right{content:"${l.page} " counter(page) " ${l.of} " counter(pages);font:9pt Arial,sans-serif}}</style>
</head>
<body>
<main>
${toBody(doc)}
</main>
</body>
</html>
`;
}

/* ---------- Word ---------- */

/* What XML can't hold falls away. */
const xml = s => esc(s).replace(/&#39;/g, '&apos;').replace(/[^\t\n\r\u0020-\uFFFD\u{10000}-\u{10FFFF}]/gu, '');
const run = (text, props = '') => `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${String(text).split('\n').map((t, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${xml(t)}</w:t>`).join('')}</w:r>`;
const BOLD = '<w:b/>';
/* What stays on the same page as the paragraph after it. */
const KEEP = '<w:keepNext/>';
const para = (style, content, props = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${props}</w:pPr>${content}</w:p>`;
const field = (code, shown, props = '') => { const rpr = props ? `<w:rPr>${props}</w:rPr>` : ''; return `<w:r>${rpr}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${rpr}<w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r>${rpr}<w:fldChar w:fldCharType="separate"/></w:r>${run(shown, props)}<w:r>${rpr}<w:fldChar w:fldCharType="end"/></w:r>`; };

/* A4 with margins of 2.2 cm, in twentieths of a point. */
const PAGE = { w: 11906, h: 16838, side: 1247, top: 1304, foot: 1247 };
const WIDE = PAGE.w - 2 * PAGE.side;
const RED = 'E5352B', INK = '171717', LINE = 'CFCFCA', PALE = 'F4F4F2';

/** The width of each column: room for its longest word, and the rest by how much text there is. */
function widths(cols) {
  const words = cols.map(c => Math.max(...c.flatMap(s => s.split(/\s+/)).map(w => Math.min(w.length, 22)), 3) * 118 + 230);
  const rest = Math.max(0, WIDE - words.reduce((a, b) => a + b, 0));
  const text = cols.map(c => Math.sqrt(Math.max(...c.map(s => Math.max(...s.split('\n').map(x => x.length)))) * (c.reduce((a, s) => a + s.length, 0) / c.length + 1)));
  const sum = text.reduce((a, b) => a + b, 0), all = words.map((w, i) => w + (rest * text[i]) / sum), scale = WIDE / all.reduce((a, b) => a + b, 0);
  const out = all.map(w => Math.floor(w * scale));
  out[out.length - 1] += WIDE - out.reduce((a, b) => a + b, 0);
  return out;
}
const border = (side, color, size) => `<w:${side} w:val="${color ? 'single' : 'nil'}"${color ? ` w:sz="${size}" w:space="0" w:color="${color}"` : ''}/>`;
const tc = (w, content, { bottom = '', size = 4, fill = '' } = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${bottom ? `<w:tcBorders>${border('bottom', bottom, size)}</w:tcBorders>` : ''}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}</w:tcPr>${content}</w:tc>`;
const tbl = (cols, list) => `<w:tbl><w:tblPr><w:tblW w:w="${cols.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="160" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${cols.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${list.join('')}</w:tbl>`;
const tr = (cells, { head = false, height = 0 } = {}) => `<w:tr><w:trPr><w:cantSplit/>${height ? `<w:trHeight w:val="${height}" w:hRule="atLeast"/>` : ''}${head ? '<w:tblHeader/>' : ''}</w:trPr>${cells.join('')}</w:tr>`;
/* Word needs a paragraph after a table, and this one gives it room. */
const AFTER = para('TableEnd', '');

const wordTable = (head, list) => {
  const cols = widths(head.map((h, i) => [h, ...list.map(r => r[i])]));
  return tbl(cols, [tr(head.map((h, i) => tc(cols[i], para('TableText', run(h, BOLD), KEEP), { bottom: INK, size: 12 })), { head: true }),
    ...list.map(r => tr(r.map((c, i) => tc(cols[i], para('TableText', run(c)), { bottom: LINE }))))]) + AFTER;
};
/* whole: all rows on one page. */
const wordRows = (list, { fill = '', bottom = LINE, height = 0, whole = false } = {}) => {
  const keep = i => (whole && i < list.length - 1 ? KEEP : '');
  const first = Math.min(3000, Math.max(...list.map(([k]) => k.length)) * 130 + 260), cols = [first, WIDE - first];
  return tbl(cols, list.map(([k, v], i) => tr([tc(cols[0], para('TableText', run(k, BOLD), keep(i)), { bottom, fill }), tc(cols[1], para('TableText', run(v), keep(i)), { bottom, fill })], { height }))) + AFTER;
};

function wordBlock(doc, b, lists, next) {
  const l = labels(doc);
  const items = num => b.items.map(x => para('ListParagraph', run(x), `<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${num}"/></w:numPr>`)).join('');
  switch (b.type) {
    case 'quote': return para('Quote', run(b.text));
    case 'note': return para('Note', run(b.text));
    case 'head': return para('MadeHeading', run(b.text));
    case 'text': return para('Made', run(b.text));
    case 'list': return items(3);
    case 'steps': return items(lists.next());
    case 'facts': return wordRows(b.rows);
    case 'decision': return wordRows(b.rows, { fill: PALE, whole: true });
    case 'table': return para('Caption', `${run(`${l.table} `, BOLD)}${field('SEQ Table \\* ARABIC', b.no, BOLD)}${run('. ', BOLD)}${run(b.caption)}`) + wordTable(b.head, b.rows);
    case 'actions': return wordTable(who(doc), b.rows);
    case 'sign': return wordRows(b.rows.map(x => [x, '']), { bottom: INK, height: 760, whole: true });
    /* A sentence stays with the list, the table or the quote it introduces. */
    default: return para('BodyText', run(b.text), next && next.type !== 'p' ? KEEP : '');
  }
}
const wordBlocks = (doc, blocks, lists) => blocks.map((b, i) => wordBlock(doc, b, lists, blocks[i + 1])).join('');

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

function wordStyles(lang) {
  const font = '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/>';
  const size = n => `<w:sz w:val="${n * 2}"/><w:szCs w:val="${n * 2}"/>`;
  const style = (id, name, { based = 'Normal', next = '', p = '', r = '', q = true } = {}) => `<w:style w:type="paragraph" ${/^(heading|toc|caption|List|Title|Subtitle|Quote|Body|footer)/.test(name) ? '' : 'w:customStyle="1" '}w:styleId="${id}"><w:name w:val="${name}"/>${based ? `<w:basedOn w:val="${based}"/>` : ''}${next ? `<w:next w:val="${next}"/>` : ''}${q ? '<w:qFormat/>' : ''}${p ? `<w:pPr>${p}</w:pPr>` : ''}${r ? `<w:rPr>${r}</w:rPr>` : ''}</w:style>`;
  const gap = (before, after, line = 0) => `<w:spacing w:before="${before}" w:after="${after}"${line ? ` w:line="${line}" w:lineRule="auto"` : ''}/>`;
  const side = (color, n) => `<w:pBdr><w:left w:val="single" w:sz="${n}" w:space="10" w:color="${color}"/></w:pBdr>`;
  return `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr>${font}<w:color w:val="${INK}"/>${size(10.5)}<w:lang w:val="${lang === 'nl' ? 'nl-NL' : 'en-GB'}" w:eastAsia="en-US" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>${gap(0, 0, 276)}</w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="numbering" w:default="1" w:styleId="NoList"><w:name w:val="No List"/><w:uiPriority w:val="99"/><w:semiHidden/></w:style>
${[
    style('BodyText', 'Body Text', { p: gap(0, 140) }),
    style('Heading1', 'heading 1', { next: 'BodyText', p: `${KEEP}<w:keepLines/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>${gap(440, 140, 252)}<w:outlineLvl w:val="0"/>`, r: `${BOLD}${size(17)}` }),
    style('Heading2', 'heading 2', { next: 'BodyText', p: `${KEEP}<w:keepLines/><w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr>${gap(280, 80, 252)}<w:outlineLvl w:val="1"/>`, r: `${BOLD}${size(12.5)}` }),
    style('Kind', 'Document Kind', { next: 'Title', p: gap(0, 160), r: `${BOLD}${size(13)}` }),
    style('Title', 'Title', { next: 'Subtitle', p: gap(0, 120, 240), r: `${BOLD}${size(28)}` }),
    style('Subtitle', 'Subtitle', { next: 'BodyText', p: gap(0, 120), r: `<w:color w:val="454545"/>${size(14)}` }),
    style('Rule', 'Front Rule', { p: `<w:pBdr><w:bottom w:val="single" w:sz="24" w:space="1" w:color="${RED}"/></w:pBdr>${gap(60, 260)}`, q: false }),
    style('ContentsHeading', 'Contents Heading', { next: 'BodyText', p: `${KEEP}${gap(0, 200)}`, r: `${BOLD}${size(17)}` }),
    style('TOC1', 'toc 1', { next: 'Normal', p: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${WIDE}"/></w:tabs>${gap(100, 30)}`, r: BOLD, q: false }),
    style('TOC2', 'toc 2', { next: 'Normal', p: `<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${WIDE}"/></w:tabs>${gap(0, 20)}<w:ind w:left="454"/>`, q: false }),
    style('ListParagraph', 'List Paragraph', { p: gap(0, 80) }),
    style('Quote', 'Quote', { next: 'BodyText', p: `${side(RED, 24)}${gap(60, 200)}<w:ind w:left="284"/>` }),
    style('Note', 'Document Note', { next: 'BodyText', p: `<w:shd w:val="clear" w:color="auto" w:fill="${PALE}"/>${gap(100, 180)}` }),
    style('MadeHeading', 'Made Heading', { next: 'Made', p: `${KEEP}${side(LINE, 12)}${gap(180, 0)}<w:ind w:left="284"/>`, r: BOLD }),
    style('Made', 'Made Text', { p: `${side(LINE, 12)}${gap(0, 0)}<w:ind w:left="284"/>` }),
    style('Caption', 'caption', { next: 'BodyText', p: `${KEEP}${gap(160, 80)}` }),
    style('TableText', 'Table Text', { p: gap(0, 0, 259), r: size(9.5) }),
    style('TableEnd', 'Table End', { p: gap(0, 120), r: size(4), q: false }),
    style('Footer', 'footer', { p: `<w:tabs><w:tab w:val="right" w:pos="${WIDE}"/></w:tabs>`, r: size(8.5), q: false }),
  ].join('\n')}
</w:styles>`;
}

/* 1: the chapters, 2: the appendices, 3: the points of a list. From 4 on, one for every list of steps, so that
   each starts at 1. */
function wordNumbering(doc, lists) {
  const lvl = (i, fmt, text, left, hang, more = '') => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${fmt}"/>${more}<w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${left}" w:hanging="${hang}"/></w:pPr></w:lvl>`;
  const suff = '<w:suff w:val="space"/>';
  const abstract = (id, type, ...lvls) => `<w:abstractNum w:abstractNumId="${id}"><w:multiLevelType w:val="${type}"/>${lvls.join('')}</w:abstractNum>`;
  const num = (id, of, more = '') => `<w:num w:numId="${id}"><w:abstractNumId w:val="${of}"/>${more}</w:num>`;
  return `${XML}<w:numbering ${NS}>${abstract(0, 'multilevel', lvl(0, 'decimal', '%1', 567, 567, '<w:pStyle w:val="Heading1"/>'), lvl(1, 'decimal', '%1.%2', 567, 567, '<w:pStyle w:val="Heading2"/>'))}${abstract(1, 'multilevel', lvl(0, 'upperLetter', `${labels(doc).appendix} %1`, 0, 0, suff), lvl(1, 'decimal', '%1.%2', 567, 567))}${abstract(2, 'hybridMultilevel', lvl(0, 'bullet', '•', 340, 340))}${abstract(3, 'hybridMultilevel', lvl(0, 'decimal', '%1.', 397, 397))}${num(1, 0)}${num(2, 1)}${num(3, 2)}${lists.all().map(id => num(id, 3, '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>')).join('')}</w:numbering>`;
}

function wordBody(doc, lists) {
  const l = labels(doc), long = isLong(doc);
  let mark = 0;
  const contents = [];
  const heading = (level, part, no, text, props = '') => {
    const id = ++mark, name = `_Toc${String(100000000 + id)}`, list = part.role === 'appendix' ? 2 : part.no ? 1 : 0;
    contents.push({ level, name, text: [level === 1 ? numberOf(doc, part) : no, text].filter(Boolean).join('  ') });
    /* The style numbers the chapters. An appendix counts in letters, and a summary has no number. */
    const num = list === 1 ? '' : `<w:numPr><w:ilvl w:val="${list ? level - 1 : 0}"/><w:numId w:val="${list}"/></w:numPr>${list ? '' : '<w:ind w:left="0" w:firstLine="0"/>'}`;
    return `<w:p><w:pPr><w:pStyle w:val="Heading${level}"/>${props}${num}</w:pPr><w:bookmarkStart w:id="${id}" w:name="${name}"/>${run(text)}<w:bookmarkEnd w:id="${id}"/></w:p>`;
  };
  const fresh = '<w:pageBreakBefore/>';
  const parts = doc.parts.map((p, i) => heading(1, p, p.no, p.heading, (long && !i) || p.role === 'appendix' ? fresh : '') + wordBlocks(doc, p.blocks, lists)
    + p.sections.map(s => heading(2, p, s.no, s.heading) + wordBlocks(doc, s.blocks, lists)).join('')).join('');
  const front = para('Kind', run(doc.name), long ? '<w:spacing w:before="3600" w:after="160"/>' : '') + para('Title', run(doc.title)) + (doc.about ? para('Subtitle', run(doc.about)) : '') + para('Rule', '') + wordRows(facts(doc)) + (doc.note ? para('Note', run(doc.note)) : '');
  /* The list of contents is there already, with links. Word puts the page numbers in when someone updates it. */
  const link = c => `<w:hyperlink w:anchor="${c.name}" w:history="1">${run(c.text)}</w:hyperlink>`;
  const begin = '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>';
  const toc = long ? para('ContentsHeading', run(l.contents), fresh) + contents.map((c, i) => para(`TOC${c.level}`, (i ? '' : begin) + link(c) + (i === contents.length - 1 ? '<w:r><w:fldChar w:fldCharType="end"/></w:r>' : ''))).join('') : '';
  return `${XML}<w:document ${NS}><w:body>${front}${toc}${parts}<w:sectPr>${long ? '<w:footerReference w:type="first" r:id="rId5"/>' : ''}<w:footerReference w:type="default" r:id="rId4"/><w:pgSz w:w="${PAGE.w}" w:h="${PAGE.h}"/><w:pgMar w:top="${PAGE.top}" w:right="${PAGE.side}" w:bottom="${PAGE.foot}" w:left="${PAGE.side}" w:header="624" w:footer="624" w:gutter="0"/>${long ? '<w:titlePg/>' : ''}</w:sectPr></w:body></w:document>`;
}

export function toWord(doc) {
  const l = labels(doc), used = [];
  const lists = { next: () => { used.push(4 + used.length); return used[used.length - 1]; }, all: () => used };
  const body = wordBody(doc, lists);
  const foot = `${doc.project} · ${doc.name}${counts(doc) ? `, ${l.version.toLowerCase()} ${doc.version}` : ''}`;
  const made = new Date(doc.createdAt).toISOString().replace(/\.\d+Z$/, 'Z');
  const rel = (id, type, target) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/${type}" Target="${target}"/>`;
  const office = 'officeDocument/2006/relationships', word = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  const RELS = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${word}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${word}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${word}.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="${word}.settings+xml"/><Override PartName="/word/footer1.xml" ContentType="${word}.footer+xml"/><Override PartName="/word/footer2.xml" ContentType="${word}.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`],
    ['_rels/.rels', `${XML}<Relationships ${RELS}>${rel('rId1', `${office}/officeDocument`, 'word/document.xml')}${rel('rId2', 'package/2006/relationships/metadata/core-properties', 'docProps/core.xml')}${rel('rId3', `${office}/extended-properties`, 'docProps/app.xml')}</Relationships>`],
    ['docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(`${doc.name}: ${doc.title}`)}</dc:title><dc:subject>${xml(doc.project)}</dc:subject><dc:creator>Agent harness</dc:creator><dc:language>${doc.lang === 'nl' ? 'nl-NL' : 'en-GB'}</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${made}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${made}</dcterms:modified></cp:coreProperties>`],
    ['docProps/app.xml', `${XML}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Agent harness</Application></Properties>`],
    ['word/document.xml', body],
    ['word/styles.xml', wordStyles(doc.lang)],
    ['word/numbering.xml', wordNumbering(doc, lists)],
    ['word/settings.xml', `${XML}<w:settings ${NS}><w:zoom w:percent="100"/><w:defaultTabStop w:val="709"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`],
    ['word/footer1.xml', `${XML}<w:ftr ${NS}>${para('Footer', `${run(foot)}<w:r><w:tab/></w:r>${run(`${l.page} `)}${field('PAGE', '1')}${run(` ${l.of} `)}${field('NUMPAGES', '1')}`)}</w:ftr>`],
    ['word/footer2.xml', `${XML}<w:ftr ${NS}>${para('Footer', '')}</w:ftr>`],
    ['word/_rels/document.xml.rels', `${XML}<Relationships ${RELS}>${rel('rId1', `${office}/styles`, 'styles.xml')}${rel('rId2', `${office}/numbering`, 'numbering.xml')}${rel('rId3', `${office}/settings`, 'settings.xml')}${rel('rId4', `${office}/footer`, 'footer1.xml')}${rel('rId5', `${office}/footer`, 'footer2.xml')}</Relationships>`],
  ], new Date(doc.createdAt));
}

/* ---------- a zip without compression ---------- */

const CRC = Uint32Array.from({ length: 256 }, (x, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = data => { let c = 0xFFFFFFFF; for (const b of data) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };

/** files: [[name, text or bytes]]. at gives every file its date, so the same document always gives the same
    bytes. */
export function zip(files, at) {
  const enc = new TextEncoder(), local = [], central = [];
  const day = ((Math.max(at.getUTCFullYear(), 1980) - 1980) << 9) | ((at.getUTCMonth() + 1) << 5) | at.getUTCDate(), time = (at.getUTCHours() << 11) | (at.getUTCMinutes() << 5) | (at.getUTCSeconds() >> 1);
  const bytes = (...pairs) => { const out = new Uint8Array(pairs.reduce((n, [size]) => n + size, 0)), v = new DataView(out.buffer); let i = 0; for (const [size, x] of pairs) { if (size === 2) v.setUint16(i, x, true); else v.setUint32(i, x, true); i += size; } return out; };
  let offset = 0;
  for (const [name, what] of files) {
    const id = enc.encode(name), data = typeof what === 'string' ? enc.encode(what) : what, crc = crc32(data);
    const shared = [[2, 20], [2, 0x0800], [2, 0], [2, time], [2, day], [4, crc], [4, data.length], [4, data.length], [2, id.length], [2, 0]];
    local.push(bytes([4, 0x04034B50], ...shared), id, data);
    central.push(bytes([4, 0x02014B50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), id);
    offset += 30 + id.length + data.length;
  }
  const size = central.reduce((n, x) => n + x.length, 0);
  const all = [...local, ...central, bytes([4, 0x06054B50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, offset], [2, 0])];
  const out = new Uint8Array(all.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of all) { out.set(x, i); i += x.length; }
  return out;
}

/* ---------- which file ---------- */

/** What a document can be saved as: { name, type, make }. */
export const FORMATS = {
  docx: { name: 'Word', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', make: toWord },
  html: { name: 'a page', type: 'text/html', make: toHtml },
  md: { name: 'Markdown', type: 'text/markdown', make: toMarkdown },
};

/* What no computer allows in a name goes out, and 70 bytes is room enough. */
function safe(s) {
  const enc = new TextEncoder();
  let out = '';
  for (const c of String(s || '').replace(/[\\/:*?"<>|\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim()) { if (enc.encode(out + c).length > 70) break; out += c; }
  return out.replace(/[. ]+$/, '');
}

/** The name of the file: the day, what it is, and about which project and test, so that a folder is in the
    right order. */
export function fileName(doc, format = 'docx') {
  const what = [safe(doc.project), safe(doc.topic)].filter(Boolean).join(', ');
  return `${[doc.day, safe(doc.name), what, doc.version > 1 ? `v${doc.version}` : ''].filter(Boolean).join(' ')}.${format}`;
}

/** The archive of the project: every document as a Word file, in one zip: { name, data }. at: the moment. */
export function toArchive(docs, at) {
  const files = new Map();
  for (const doc of docs) {
    const name = fileName(doc);
    let one = name;
    for (let n = 2; files.has(one); n++) one = name.replace(/\.docx$/, ` (${n}).docx`);
    files.set(one, toWord(doc));
  }
  return { name: `${safe(docs[docs.length - 1].project) || 'Project'} ${localDay(at)}.zip`, data: zip([...files], new Date(at)) };
}
