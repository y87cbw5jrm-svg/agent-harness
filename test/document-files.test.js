/* The project documents as files: Word, a page, Markdown, all of them in one zip, and kept in a folder. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Harness, OWNER } from '../src/harness.js';
import { toMarkdown, toHtml, toBody, toWord, toArchive, fileName, isLong, FORMATS } from '../src/document-files.js';
import { DocumentFolder } from '../src/document-folder.js';
import { workspace, readyTest } from './helpers.js';
import { textsOf, blocksOf } from './document-rules.js';
import { CASES } from './document-cases.js';
import { unzip, wellFormed } from './unzip.js';

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'harness-docs-'));
const drop = dir => fs.rmSync(dir, { recursive: true, force: true });
const read = (h, kind) => h.documents.read(h.documents.latest(kind).id);
const un = s => s.replace(/&(amp|lt|gt|quot|apos|#39);/g, (m, x) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" }[x]));
/** The words of a Word document in reading order, without the layout. */
const inWord = xml => un(String(xml).replace(/<w:instrText[^>]*>.*?<\/w:instrText>/g, '').replace(/<\/w:p>|<w:br\/>/g, '\n').replace(/<[^>]+>/g, ''));
const inPage = html => un(html.replace(/<(style|title)>.*?<\/\1>/gs, '').replace(/<br>|<\/(?:p|h\d|dt|dd|li|td|th|div|figcaption)>/g, '\n').replace(/<[^>]+>/g, ''));
/* A line break falls somewhere else in each kind of file, so whole texts are looked for line by line. */
const pieces = d => [...new Set(textsOf(d).flatMap(s => s.split('\n')).map(s => s.trim()).filter(Boolean))];

/** A document that holds everything a file could trip over. */
const odd = {
  id: 'doc-9', kind: 'design', name: 'Design report', phase: 3, subject: 'exp-1', version: 1, lang: 'en', title: '<b>Fish & "chips"</b> | what’s \u0007next?', about: 'A/B \u{1F41F}', project: 'Fish: & chips / "Zee"', topic: 'What? <1>',
  day: '2027-01-05', createdAt: '2027-01-05T10:00:01.123Z', reader: 'Everyone & <anyone>', question: 'Does </w:t> or &amp; or ]]> break it?', note: 'A *note* with \u000B a bad character',
  parts: [
    { role: 'summary', key: 's', no: '', heading: 'Summary', blocks: [{ type: 'p', text: 'One line\nand another | with a pipe' }], sections: [] },
    { role: 'chapter', key: 'c', no: '1', heading: 'Look <here>', blocks: [
      { type: 'table', no: '1', caption: 'Cells & such', head: ['A | B', '<i>C</i>'], rows: [['1 | 2', 'two\nlines'], ['3 < 4 & 5', '']] },
      { type: 'steps', items: ['First\nwith a second line', 'Then'] }, { type: 'list', items: ['<script>alert(1)</script>'] }, { type: 'quote', text: 'He said:\n“Yes”' },
      { type: 'facts', rows: [['Key', 'Value\nof two lines']] }, { type: 'steps', items: ['Again from one'] }, { type: 'head', text: 'Made' }, { type: 'text', text: 'Lone \uD83D surrogate' }, { type: 'sign', rows: ['Name & date'] },
    ], sections: [{ no: '1.1', heading: 'Deeper', blocks: [{ type: 'decision', rows: [['Decision', 'Yes']] }] }] },
    { role: 'conclusion', key: 'e', no: '2', heading: 'Conclusion', blocks: [{ type: 'actions', rows: [['The team', 'Goes on', 'Now']] }], sections: [] },
    { role: 'appendix', key: 'a', no: 'A', heading: 'More', blocks: [{ type: 'p', text: 'The end.' }], sections: [] },
  ],
};

describe('a document as a file', () => {
  for (const lang of ['en', 'nl']) {
    test(`says the same as Word, page and Markdown in ${lang === 'en' ? 'English' : 'Dutch'}`, async () => {
      for (const h of [await CASES.stopped(lang), CASES.text(lang), CASES.asks(lang)]) {
        for (const { id } of h.documents.list()) {
          const d = h.documents.read(id), files = unzip(toWord(d));
          assert.deepEqual(Object.keys(files), ['[Content_Types].xml', '_rels/.rels', 'docProps/core.xml', 'docProps/app.xml', 'word/document.xml', 'word/styles.xml', 'word/numbering.xml', 'word/settings.xml', 'word/footer1.xml', 'word/footer2.xml', 'word/_rels/document.xml.rels']);
          for (const [name, xml] of Object.entries(files)) wellFormed(xml, `${d.kind}, ${name}`);
          const word = inWord(files['word/document.xml']), page = inPage(toHtml(d)), md = toMarkdown(d).replace(/\\([<|])/g, '$1').replace(/<br>/g, '\n');
          for (const s of pieces(d)) {
            assert.ok(word.includes(s), `Word, ${d.kind}: ${s}`);
            assert.ok(page.includes(s), `page, ${d.kind}: ${s}`);
            assert.ok(md.includes(s), `Markdown, ${d.kind}: ${s}`);
          }
        }
      }
    });
  }

  test('Word gets real chapters, numbers, captions and a table of contents', async () => {
    const h = await CASES.stopped('nl'), plan = read(h, 'plan'), xml = unzip(toWord(plan)), body = String(xml['word/document.xml']);
    const heads = [...body.matchAll(/<w:pStyle w:val="Heading1"\/>/g)].length;
    assert.equal(heads, plan.parts.length, 'every part is a heading of level 1');
    assert.equal([...body.matchAll(/<w:pStyle w:val="Heading2"\/>/g)].length, plan.parts.flatMap(p => p.sections).length);
    assert.match(body, / TOC \\o &quot;1-2&quot; \\h \\z \\u |TOC \\o "1-2" \\h \\z \\u/, 'a table of contents Word can update');
    const links = [...body.matchAll(/w:anchor="([^"]+)"/g)].map(m => m[1]), marks = [...body.matchAll(/<w:bookmarkStart w:id="\d+" w:name="([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(links, marks, 'which leads to every heading');
    assert.equal(new Set(marks).size, marks.length);
    const tables = blocksOf(plan).filter(b => b.type === 'table').length;
    assert.equal([...body.matchAll(/ SEQ Table /g)].length, tables, 'and numbers the tables itself');
    assert.ok([...body.matchAll(/<w:tblHeader\/>/g)].length >= tables, 'the head of a table comes back on the next page');
    assert.match(String(xml['word/styles.xml']), /<w:lang w:val="nl-NL"/, 'the spelling checker reads Dutch');
    assert.match(String(xml['word/footer1.xml']), /Plan van aanpak, versie 1.*Pagina .* PAGE .*NUMPAGES/s);
    assert.match(String(xml['docProps/core.xml']), /<dc:title>[^<]*Weekly meal planner/);
    assert.doesNotMatch(String(unzip(toWord(read(h, 'launch')))['word/document.xml']), /TOC \\o/, 'a short document does without');
    assert.deepEqual(h.documents.list().filter(d => isLong(d)).map(d => d.kind), ['plan', 'final']);
  });

  test('a sentence stays on the page with what it introduces, and the lines to sign stay together', async () => {
    const h = await CASES.stopped('en'), word = d => String(unzip(toWord(d))['word/document.xml']);
    for (const { id } of h.documents.list()) {
      const d = h.documents.read(id), lists = d.parts.flatMap(p => [p.blocks, ...p.sections.map(s => s.blocks)]);
      const kept = [...word(d).matchAll(/<w:pStyle w:val="BodyText"\/>(<w:keepNext\/>)?<\/w:pPr>/g)].map(m => !!m[1]);
      assert.deepEqual(kept, lists.flatMap(l => l.map((b, i) => [b, l[i + 1]])).filter(([b]) => b.type === 'p').map(([, next]) => !!next && next.type !== 'p'), d.kind);
    }
    assert.deepEqual([...word(read(h, 'final')).matchAll(/<w:trHeight .*?<\/w:tr>/gs)].map(m => m[0].includes('<w:keepNext/>')), [true, true, false]);
  });

  test('the page is whole: no internet, no script, and every link in it leads somewhere', async () => {
    const h = await CASES.stopped('en'), html = toHtml(read(h, 'final'));
    assert.match(html, /^<!doctype html>\n<html lang="en">/);
    assert.doesNotMatch(html, /https?:|<script|<link|<img|url\(|@import/);
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const [, to] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.includes(to), to);
    assert.match(html, /@page\{size:A4/);
    const inApp = toBody(read(h, 'final'), { h: 3, id: 'doc', fold: true });
    assert.match(inApp, /<h3>/);
    assert.doesNotMatch(inApp, /<h[12]>/, 'in the app its title comes below the page’s own');
    assert.match(inApp, /<details><summary>Contents<\/summary>/);
  });

  test('whatever people type stays text', () => {
    const files = unzip(toWord(odd));
    for (const [name, xml] of Object.entries(files)) wellFormed(xml, name);
    const word = inWord(files['word/document.xml']);
    for (const s of ['<b>Fish & "chips"</b> | what’s next?', '1 | 2', '3 < 4 & 5', '<script>alert(1)</script>', 'Does </w:t> or &amp; or ]]> break it?', 'A/B \u{1F41F}']) assert.ok(word.includes(s), s);
    assert.match(String(files['word/document.xml']), /<w:t xml:space="preserve">First<\/w:t><w:br\/><w:t xml:space="preserve">with a second line<\/w:t>/);
    const lists = [...String(files['word/document.xml']).matchAll(/<w:pStyle w:val="ListParagraph"\/><w:numPr><w:ilvl w:val="0"\/><w:numId w:val="(\d+)"/g)].map(m => m[1]);
    assert.deepEqual(lists, ['4', '4', '3', '5'], 'every list of steps starts at 1');

    const html = toHtml(odd);
    assert.doesNotMatch(html, /<script|<b>Fish|<i>C/);
    assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.ok(inPage(html).includes('<b>Fish & "chips"</b> | what’s'));

    const md = toMarkdown(odd);
    assert.match(md, /^# \\<b>Fish & "chips"\\<\/b> \| what’s/);
    assert.match(md, /\n\| A \\\| B \| \\<i>C\\<\/i> \|\n\| --- \| --- \|\n\| 1 \\\| 2 \| two<br>lines \|\n/);
    assert.match(md, /\n1\. First {2}\n {3}with a second line\n2\. Then\n/);
    assert.match(md, /\n> He said:\n> “Yes”\n/);
    assert.match(md, /\n## Appendix A More\n/);
  });

  test('the same document always gives the same file', async () => {
    const h = CASES.asks('en'), d = read(h, 'launch');
    for (const { make } of Object.values(FORMATS)) assert.deepEqual(Buffer.from(make(d)), Buffer.from(make(h.documents.read(d.id))));
  });
});

describe('the name of a file', () => {
  test('says the day, the document, the project and the test', () => {
    const h = CASES.asks('en'), name = kind => fileName(read(h, kind));
    assert.equal(name('plan'), '2027-01-04 Project plan Weekly meal planner.docx');
    assert.equal(name('launch'), '2027-01-04 Launch plan Weekly meal planner, Guided first week.docx');
    assert.equal(fileName(read(h, 'plan'), 'md'), '2027-01-04 Project plan Weekly meal planner.md');
    assert.equal(fileName({ ...read(h, 'plan'), version: 3 }), '2027-01-04 Project plan Weekly meal planner v3.docx');
  });

  test('works on every computer', () => {
    assert.equal(fileName(odd), '2027-01-05 Design report Fish & chips Zee, What 1.docx');
    const long = fileName({ ...odd, project: `${'\u{1F41F}'.repeat(60)}`, topic: `${'Heel lang '.repeat(30)}...` });
    assert.ok(Buffer.byteLength(long) <= 240, `${Buffer.byteLength(long)} bytes`);
    assert.doesNotMatch(long, /\uFFFD|[. ]\.docx$/, 'no half characters, and no dot or space before the ending');
    assert.equal(fileName({ ...odd, project: '???', topic: '' }), '2027-01-05 Design report.docx');
  });
});

describe('the archive', () => {
  test('is one zip with every document as a Word file', async () => {
    const h = await CASES.closed('nl'), docs = h.documents.list().map(d => h.documents.read(d.id));
    const { name, data } = toArchive(docs, h.now()), files = unzip(data);
    assert.equal(name, 'Weekly meal planner 2027-05-01.zip');
    assert.deepEqual(Object.keys(files), docs.map(d => fileName(d)));
    for (const d of docs) assert.deepEqual(Buffer.from(files[fileName(d)]), Buffer.from(toWord(d)));
  });

  test('two documents with the same name both fit in it', () => {
    const files = unzip(toArchive([odd, { ...odd, title: 'Another' }, { ...odd, title: 'A third' }], '2027-01-06T00:00:00Z').data);
    assert.deepEqual(Object.keys(files), ['', ' (2)', ' (3)'].map(n => `2027-01-05 Design report Fish & chips Zee, What 1${n}.docx`));
  });
});

describe('kept in a folder', () => {
  /** A business on disk with its documents in the folder next to it. */
  const kept = (use, { as = 'md' } = {}) => {
    const dir = temp(), db = path.join(dir, 'harness.db'), x = workspace({ path: db }), folder = new DocumentFolder(x.h, db), docs = path.join(dir, 'documents');
    const names = () => (fs.existsSync(docs) ? fs.readdirSync(docs).sort() : []), file = n => path.join(docs, n);
    try { folder.set({ dir: 'documents', as }); return use({ ...x, dir, db, folder, docs, names, file }); } finally { x.h.close(); drop(dir); }
  };
  const PLAN = '2027-01-04 Project plan Weekly meal planner.md', PROPOSAL = '2027-01-04 Project proposal Weekly meal planner.md';

  test('every document is there as soon as it is made', () => kept(({ h, clock, names, file, folder }) => {
    assert.deepEqual(names(), [PLAN, PROPOSAL], 'what there was already');
    clock.advance(1);
    readyTest(h);
    assert.deepEqual(names(), [PLAN, PROPOSAL, '2027-01-05 Design report Weekly meal planner, Guided first week.md'].sort());
    assert.equal(fs.readFileSync(file(PLAN), 'utf8'), toMarkdown(read(h, 'plan')));
    assert.equal(folder.where(h.documents.latest('plan').id), path.join('documents', PLAN));
  }));

  test('a file follows its document, as long as nobody has changed it', () => kept(({ h, clock, names, file }) => {
    const change = text => { const d = structuredClone(h.pve.root()); d.requirements[0].text = text; h.pve.put(OWNER, d, {}); };
    clock.advance(0.01);
    change('Nobody regrets paying.');
    assert.match(fs.readFileSync(file(PLAN), 'utf8'), /Nobody regrets paying/, 'written again within the hour');
    fs.appendFileSync(file(PLAN), '\nA note of my own.\n');
    clock.advance(0.01);
    change('Everybody is glad they paid.');
    const mine = fs.readFileSync(file(PLAN), 'utf8');
    assert.match(mine, /A note of my own\./);
    assert.doesNotMatch(mine, /Everybody is glad/, 'what the owner wrote in it is never overwritten');
    assert.match(toMarkdown(read(h, 'plan')), /Everybody is glad they paid/);

    fs.unlinkSync(file(PROPOSAL));
    clock.advance(1);
    readyTest(h);
    assert.ok(!names().includes(PROPOSAL), 'what was thrown away stays away');
  }));

  test('a decision is added to the file, like a signature', () => kept(({ h, clock, names, file }) => {
    const e = readyTest(h);
    h.experiments.launch('ana', e.id, { dailySpend: 25 });
    const launch = names().find(n => n.includes('Launch plan'));
    assert.match(fs.readFileSync(file(launch), 'utf8'), /\*\*Decision:\*\* Not taken yet/);
    clock.advance(1);
    h.approvals.decide(OWNER, h.approvals.list({ status: 'pending' })[0].id, 'approve');
    assert.match(fs.readFileSync(file(launch), 'utf8'), /\*\*Decision:\*\* The owner said yes/);
  }));

  test('a name that is taken by something else gets a number, and nothing of the owner is lost', () => {
    const dir = temp(), db = path.join(dir, 'harness.db'), { h } = workspace({ path: db });
    try {
      fs.mkdirSync(path.join(dir, 'documents'));
      fs.writeFileSync(path.join(dir, 'documents', PLAN), 'My own plan');
      const folder = new DocumentFolder(h, db);
      folder.set({ dir: 'documents', as: 'md' });
      assert.deepEqual(fs.readdirSync(path.join(dir, 'documents')).sort(), [PLAN, PLAN.replace('.md', ' (2).md'), PROPOSAL].sort());
      assert.equal(fs.readFileSync(path.join(dir, 'documents', PLAN), 'utf8'), 'My own plan');
    } finally { h.close(); drop(dir); }
  });

  test('a plan in another language is another file name', () => kept(({ h, clock, names }) => {
    clock.advance(0.01);
    h.documents.set(OWNER, { lang: 'nl' });
    assert.deepEqual(names(), ['2027-01-04 Plan van aanpak Weekly meal planner.md', PROPOSAL], 'written again within the hour, so the old name goes');
  }));

  test('another folder or another kind of file gets all of them', () => kept(({ h, dir, names, folder, docs }) => {
    folder.set({ dir: 'documents', as: 'docx' });
    assert.deepEqual(names(), [PLAN, PLAN.replace('.md', '.docx'), PROPOSAL, PROPOSAL.replace('.md', '.docx')].sort());
    folder.set({ dir: 'elsewhere/deep', as: 'html' });
    assert.equal(fs.readdirSync(path.join(dir, 'elsewhere', 'deep')).length, 2);
    folder.set(null);
    readyTest(h);
    assert.equal(fs.readdirSync(docs).length, 4, 'and without a folder nothing is written');
    assert.throws(() => folder.set({ dir: 'documents', as: 'pdf' }), /A document is saved as docx, html, md/);
    assert.throws(() => folder.set({ dir: '', as: 'md' }), /Say which folder/);
  }));

  test('a folder that can’t be written never stops the work, and is tried again', () => {
    const dir = temp(), db = path.join(dir, 'harness.db'), { h, clock } = workspace({ path: db });
    try {
      fs.writeFileSync(path.join(dir, 'documents'), 'a file is in the way');
      const folder = new DocumentFolder(h, db), { error } = folder.set({ dir: 'documents', as: 'md' });
      assert.match(error, /EEXIST|ENOTDIR/);
      const e = readyTest(h);
      assert.equal(h.experiments.get(e.id).status, 'draft');
      assert.equal(folder.where('doc-1'), '');
      fs.unlinkSync(path.join(dir, 'documents'));
      clock.advance(1);
      h.workflow.plug(OWNER, 'pitstop');
      assert.equal(folder.state().error, '');
      assert.equal(fs.readdirSync(path.join(dir, 'documents')).length, h.documents.list().length, 'also what couldn’t be saved before');
    } finally { h.close(); drop(dir); }
  });

  test('two processes on one business write each file once', () => kept(({ h, clock, db, names }) => {
    const other = new Harness({ path: db, now: clock.now }), second = new DocumentFolder(other, db);
    try {
      clock.advance(1);
      readyTest(h);
      other.workflow.plug(OWNER, 'pitstop');
      second.keep();
      assert.equal(names().length, h.documents.list().length);
      assert.ok(!names().some(n => /\(2\)/.test(n)));
    } finally { other.close(); }
  }));

  test('an idea nobody has agreed to isn’t saved', async () => {
    const dir = temp(), db = path.join(dir, 'harness.db'), { h } = workspace({ path: db, pve: false });
    try {
      const folder = new DocumentFolder(h, db), doc = { ...workspace().h.pve.root() };
      folder.set({ dir: 'documents', as: 'md' });
      h.documents.propose({ doc });
      assert.equal(h.documents.list()[0].open, true);
      assert.ok(!fs.existsSync(path.join(dir, 'documents')));
      h.pve.put(OWNER, doc, {});
      assert.deepEqual(fs.readdirSync(path.join(dir, 'documents')).sort(), [PLAN, PROPOSAL]);
    } finally { h.close(); drop(dir); }
  });
});
