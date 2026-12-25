/* The project documents for whoever runs the harness on their own computer: the command line, the folder, the
   status and the report, and what the agents can read. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '../src/mcp.js';
import { serve } from '../src/serve.js';
import { Harness, OWNER } from '../src/harness.js';
import { renderReport } from '../src/report.js';
import { DocumentFolder } from '../src/document-folder.js';
import { workspace, readyTest, testSpec, ROOT } from './helpers.js';
import { CASES } from './document-cases.js';
import { unzip } from './unzip.js';

const EXAMPLE = path.join(ROOT, 'examples', 'business.pve.md');
const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'harness-docs-'));
const drop = dir => fs.rmSync(dir, { recursive: true, force: true });
/** The command line in a folder of its own: run(...arguments) gives { code, out, err }. */
const terminal = dir => (...args) => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'bin', 'harness.js'), ...args], { cwd: dir, encoding: 'utf8' });
  return { code: r.status, out: r.stdout, err: r.stderr };
};
const today = new Date(), day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

test('the documents on the command line: found, read, saved, chosen, and the project closed', () => {
  const dir = temp(), run = terminal(dir), inFolder = () => fs.readdirSync(path.join(dir, 'documents')).sort();
  try {
    run('init', '--name', 'Weekly meal planner');
    assert.match(run('docs').out, /1 Initiative\n {2}– +Project proposal: when the idea is clear enough to judge\n2 Definition\n/);
    assert.match(run('docs', 'save', 'all').err, /There are no documents yet/);
    assert.match(run('docs', 'plan').err, /There is no project plan yet\. It is made when the owner agrees to the plan, and again when it changes\./);
    run('pve', 'import', EXAMPLE, '--id', 'business');

    const list = run('docs').out;
    assert.match(list, new RegExp(`doc-1 +${day} {2}Project proposal: Weekly meal planner +· new\\n`));
    assert.match(list, new RegExp(`doc-2 +${day} {2}Project plan: Weekly meal planner +· new\\n`));
    assert.match(list, /\n3 Design\n {2}– +Design report: when the team has picked a design\n/);
    assert.match(list, /Each is kept in documents\/ too, as Word\./, 'without asking');
    assert.deepEqual(inFolder(), [`${day} Project plan Weekly meal planner.docx`, `${day} Project proposal Weekly meal planner.docx`]);
    assert.match(run('status').out, /\nDocuments: 2 made\. See harness docs\n/);

    const plan = run('docs', 'plan').out;
    assert.match(plan, /^# Weekly meal planner\n\n- \*\*Project plan\*\*\n/, 'read in the terminal');
    assert.match(plan, /\n## Summary\n/);
    assert.equal(run('docs', 'doc-2').out, plan);
    assert.match(run('docs').out, /doc-2 .*Weekly meal planner\n/, 'and then it isn’t new any more');
    assert.equal(JSON.parse(run('docs', 'doc-2', '--json').out).kind, 'plan');
    assert.equal(JSON.parse(run('docs', '--json').out).phases.length, 6);

    assert.match(run('docs', 'save', 'plan', '--out', 'plan.html').out, /^Wrote plan\.html\n$/);
    assert.match(fs.readFileSync(path.join(dir, 'plan.html'), 'utf8'), /^<!doctype html>/, 'the ending says which kind');
    assert.match(run('docs', 'save', 'all', '--as', 'md', '--out', 'copy').out, /Wrote copy\/.*proposal.*\.md\nWrote copy\/.*plan.*\.md\n/);
    assert.match(run('docs', 'save', 'all', '--out', 'all.docx').err, /All documents don’t fit in one file\. Give a folder/);
    assert.match(run('docs', 'save', 'plan', '--as', 'pdf').err, /--as is docx, html, md\./);
    assert.match(run('docs', 'save').err, /harness docs \| docs <id\|kind>/);
    assert.match(run('docs', 'doc-99').err, /There is no document "doc-99"/);
    assert.match(run('docs', 'nonsense').err, /There is no document "nonsense"/);

    assert.match(run('docs', 'off', 'design').out, /^Design report: not made any more\. What is there stays\.\n$/);
    assert.match(run('docs').out, /– +Design report: you don’t want this one \(harness docs on design\)/);
    assert.match(run('docs', 'on', 'design').out, /^Design report: you get this one again\.\n$/);
    assert.match(run('docs', 'off', 'memo').err, /A document is one of: proposal, plan/);

    assert.match(run('docs', 'language', 'nl').out, /^The documents are written in Dutch from now on\. The project plan has been made again: doc-2\.\n$/);
    assert.match(run('docs', 'plan').out, /\n- \*\*Plan van aanpak\*\*\n[\s\S]*\n## Samenvatting\n/);
    assert.deepEqual(inFolder(), [`${day} Plan van aanpak Weekly meal planner.docx`, `${day} Project proposal Weekly meal planner.docx`]);
    assert.match(run('docs').out, /\n2 Definition\n/, 'the command line itself speaks English');
    assert.match(run('docs', 'language', 'fr').err, /English \(en\) or Dutch \(nl\)/);
    run('docs', 'language', 'en');

    assert.match(run('docs', 'folder', 'papers', '--as', 'md').out, /^The documents are kept in papers\/ as Markdown: 2 so far\.\n$/);
    assert.equal(fs.readdirSync(path.join(dir, 'papers')).length, 2);
    assert.match(run('docs', 'folder', 'none').out, /aren’t kept in a folder\. They are all in the workspace: harness docs/);
    assert.match(run('docs').out, /To keep them in a folder too: harness docs folder documents/);
    run('docs', 'folder', 'documents');

    const closed = run('docs', 'close', '--note', 'It works.').out;
    assert.match(closed, /^The project is closed, and everything has stopped\. The final report: doc-3, “.*”, in documents\/.*Final report Weekly meal planner\.docx\.\nharness resume lets it go on\.\n$/);
    assert.match(run('docs').out, new RegExp(`You closed the project on ${day}\\. harness resume lets it go on\\.`));
    assert.match(run('docs', 'close').err, /The project is closed already\./);
    assert.match(run('status').out, /STOPPED since .*: It works\./);
    assert.match(run('docs', 'final').out, /It works\./);
    run('resume');
    assert.doesNotMatch(run('docs').out, /You closed the project/);
    const word = unzip(fs.readFileSync(path.join(dir, 'documents', inFolder().find(n => n.includes('Final report')))));
    assert.match(String(word['word/document.xml']), /It works\./);
    assert.match(run('help').out, /harness docs/);
  } finally { drop(dir); }
});

test('the owner’s report shows the documents phase by phase', async () => {
  const h = await CASES.stopped('en'), html = renderReport(h), part = html.slice(html.indexOf('<h2>Project documents</h2>')).split('</section>')[0];
  for (const x of ['1 Initiative', '2 Definition', '3 Design', '4 Preparation', '5 Realisation', '6 Aftercare', 'Launch plan', 'Final report', '“Guided week” wins']) assert.ok(part.includes(x), x);
  assert.match(part, /harness docs &lt;id&gt;/);
  const none = renderReport(workspace({ pve: false }).h);
  assert.match(none.slice(none.indexOf('<h2>Project documents</h2>')), /Comes when the idea is clear enough to judge/);
  const { h: wild } = workspace(), doc = structuredClone(wild.pve.root());
  wild.pve.put(OWNER, { ...doc, title: '<img src=x onerror=alert(1)>' }, {});
  assert.doesNotMatch(renderReport(wild), /<img/);
});

test('the agents read the documents, and none of them can write, choose or close', async () => {
  const { h } = workspace();
  readyTest(h);
  h.documents.turn(OWNER, 'launch', false);
  const server = createServer(h, 'ana'), [a, b] = InMemoryTransport.createLinkedPair(), client = new Client({ name: 'test', version: '1.0.0' });
  await server.connect(b);
  await client.connect(a);
  const call = async args => { const r = await client.callTool({ name: 'documents', arguments: args }); return { error: !!r.isError, text: r.content[0].text }; };
  try {
    const { tools } = await client.listTools(), tool = tools.find(t => t.name === 'documents');
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tools.filter(t => /document/.test(t.name)).length, 1);
    const { phases } = JSON.parse((await call({})).text);
    assert.deepEqual(phases.map(p => p.phase), ['1 Initiative', '2 Definition', '3 Design', '4 Preparation', '5 Realisation', '6 Aftercare']);
    assert.deepEqual(phases[2].documents.map(d => [d.id, d.name, d.version]), [['doc-3', 'Design report', 1]]);
    assert.match(JSON.stringify(phases[5]), /when the owner ends the project/);
    const text = (await call({ document: 'doc-3' })).text;
    assert.match(text, /^# Testing “Guided first week”\n/);
    assert.ok(h.documents.news().some(d => d.id === 'doc-3'), 'an agent reading it doesn’t count as the owner opening it');
    const wrong = await call({ document: 'doc-99' });
    assert.equal(wrong.error, true);
    assert.match(wrong.text, /There is no document/);
  } finally { await client.close(); }
});

test('whoever runs the harness, the folder is kept up: the agents’ own process, and the server for outside agents', async () => {
  const dir = temp(), db = path.join(dir, 'harness.db'), names = () => fs.readdirSync(path.join(dir, 'documents')).sort();
  const run = terminal(dir);
  try {
    run('init', '--name', 'Weekly meal planner');
    run('agent', 'add', 'ana');
    run('pve', 'import', EXAMPLE, '--id', 'business');
    const other = new Harness({ path: db });
    other.experiments.design(OWNER, testSpec());
    other.close();
    assert.equal(names().length, 2, 'this one doesn’t know about the folder');

    /* An agent that starts from somewhere else still finds the folder next to the business. */
    const client = new Client({ name: 'test', version: '1.0.0' });
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [path.join(ROOT, 'bin', 'harness.js'), 'mcp', '--agent', 'ana', '--db', db], cwd: os.tmpdir(), stderr: 'ignore' }));
    try { assert.ok(!(await client.callTool({ name: 'documents', arguments: {} })).isError); } finally { await client.close(); }
    assert.equal(names()[0], `${day} Design report Weekly meal planner, Guided first week.docx`);

    const h = new Harness({ path: db }), folder = new DocumentFolder(h, db), rob = h.inviteAgent(OWNER, 'rob', { model: 'gpt' });
    const running = await serve(h, { port: 0 });
    try {
      const guest = new Client({ name: 'test', version: '1.0.0' });
      await guest.connect(new StreamableHTTPClientTransport(new URL(running.address), { requestInit: { headers: { authorization: `Bearer ${rob.key}` } } }));
      const plan = h.documents.latest('plan').id, r = await guest.callTool({ name: 'documents', arguments: { document: plan } });
      assert.match(r.content[0].text, /^# Weekly meal planner\n/, 'an outside agent reads them too');
      await guest.close();
      h.documents.close(OWNER);
      assert.match(folder.where(h.documents.latest('final').id), /Final report/);
    } finally { await running.close(); h.close(); }
  } finally { drop(dir); }
});
