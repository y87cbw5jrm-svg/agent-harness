import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OWNER } from '../src/harness.js';
import { checkLaunch } from '../src/rules.js';
import { parseKit, formatKit, kitChange, parseUse, libraryName, catalog, CATALOG, ROLES } from '../src/ui.js';
import { classifyChange } from '../src/pve.js';
import { workspace, BUSINESS_MD, meet, readyTest } from './helpers.js';

const KIT_LINE = 'shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page';
const WITH_KIT = BUSINESS_MD.replace('## Preferences among acceptable results', `- [C3] Pages are built from one UI kit, so they look like this business and not like a default design.
  Check — Every version declares what it is built from; the launch checks compare it with the kit.
  UI kit — ${KIT_LINE}

## Preferences among acceptable results`);

test('a UI kit is written once and read back the same way', () => {
  const kit = parseKit('shadcn, sonner + lucide-react; effects: magicui (at most 1 a page)');
  assert.deepEqual(kit, { libraries: ['shadcn/ui', 'Sonner', 'Lucide'], effects: ['Magic UI'], maxEffects: 1 }, 'known libraries get their own spelling');
  assert.equal(formatKit(kit), KIT_LINE);
  assert.deepEqual(parseKit(formatKit(kit)), kit);
  assert.deepEqual(parseKit({ libraries: ['Radix', 'Sonner'], effects: 'Aceternity', maxEffects: 2 }), { libraries: ['Radix UI', 'Sonner'], effects: ['Aceternity UI'], maxEffects: 2 });
  assert.deepEqual(parseKit('daisyUI; effects: Magic UI'), { libraries: ['daisyUI'], effects: ['Magic UI'], maxEffects: 1 }, 'effects without a limit: one a page');
  assert.deepEqual(parseKit('daisyUI; effects: none'), { libraries: ['daisyUI'], effects: [], maxEffects: 0 });
  assert.equal(parseKit(''), null);
  assert.equal(libraryName('Our own buttons'), 'Our own buttons', 'a library outside the catalog keeps its name');
  assert.throws(() => parseKit('shadcn/ui; Sonner'), /Can't read "Sonner" in the UI kit\. Write it like "shadcn\/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page"\./);
  assert.throws(() => parseKit('; effects: Magic UI'), /names at least one library/);
  assert.throws(() => parseKit('shadcn/ui; effects: Magic UI, at most 0 a page'), /allows none on a page/);
  assert.deepEqual(parseUse({ libraries: ['shadcn', 'Magic UI'], effects: 1 }), { libraries: ['shadcn/ui', 'Magic UI'], effects: 1 });
  assert.throws(() => parseUse({ libraries: [] }), /ui\.libraries names every UI library/);
  assert.throws(() => parseUse({ libraries: ['shadcn/ui'], effects: -1 }), /ui\.effects/);
  // The starting list covers every role, and every entry says what it is for and where to read more.
  assert.deepEqual(catalog().map(g => g.role), Object.keys(ROLES));
  for (const c of CATALOG) assert.ok(c.for && /^https:\/\//.test(c.url), c.name);
});

test('a kit that allows more is a relaxed constraint, for the owner; one that allows less is tightened', () => {
  const kit = parseKit(KIT_LINE);
  assert.equal(kitChange(kit, parseKit('shadcn/ui, Sonner, Lucide, Recharts; effects: Magic UI, at most 1 a page')), 'relax', 'a library added');
  assert.equal(kitChange(kit, parseKit('shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 2 a page')), 'relax', 'more effects');
  assert.equal(kitChange(kit, null), 'relax', 'the kit gone');
  assert.equal(kitChange(kit, parseKit('shadcn/ui, Sonner; effects: Magic UI, at most 1 a page')), 'tighten');
  assert.equal(kitChange(kit, parseKit('shadcn, sonner, lucide; effects: magic ui, at most 1 a page')), 'same');
  const { h } = workspace({ pve: false, sources: false });
  const doc = h.pve.importMarkdown(OWNER, WITH_KIT, { id: 'business' });
  const update = ui => ({ op: 'update', section: 'constraints', id: 'C3', item: { ui } });
  assert.equal(classifyChange(doc, update('shadcn/ui, Lucide')), 'tighten');
  assert.equal(classifyChange(doc, update('shadcn/ui, Sonner, Lucide, Mantine; effects: Magic UI, at most 1 a page')), 'relax');
  assert.equal(classifyChange(doc, update(null)), 'relax');
});

test('the PvE keeps the kit on a constraint, and everyone can read it', () => {
  const { h } = workspace({ pve: false, sources: false });
  const empty = h.ui();
  assert.deepEqual(empty.kits, []);
  assert.match(empty.none, /^The PvE has no UI kit yet\. Before anyone designs a page, the team drafts one/);
  assert.equal(empty.catalog.length, 4, 'with no kit, the starting list comes along');
  const doc = h.pve.importMarkdown(OWNER, WITH_KIT, { id: 'business' });
  assert.deepEqual(doc.constraints[2].ui, parseKit(KIT_LINE));
  assert.match(h.pve.markdown('business'), /- \[C3\] Pages are built from one UI kit.*\n  Check — .*\n  UI kit — shadcn\/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page\n/);
  const ui = h.ui('business');
  assert.deepEqual(ui.kits, [{ ref: 'business:C3', text: doc.constraints[2].text, kit: KIT_LINE, libraries: ['shadcn/ui', 'Sonner', 'Lucide'], effects: ['Magic UI'], maxEffects: 1 }]);
  assert.match(ui.advice[0], /^Before you design anything customers see, read the UI kit in the PvE and build from it\./);
  assert.equal(ui.catalog, undefined, 'with a kit, the list comes only when asked for');
  assert.equal(h.ui('business', { withCatalog: true }).catalog.length, 4);
  assert.deepEqual(h.status('ana').ui, { kits: [`business:C3: ${KIT_LINE}`] });
  assert.throws(() => h.pve.importMarkdown(OWNER, WITH_KIT.replace('Metric — refunds/paid <= 5%', 'Metric — refunds/paid <= 5%\n   UI kit — shadcn/ui'), { id: 'business' }), /A UI kit is a constraint: put it under constraints, not requirements\./);
});

test('the launch checks hold every version to the kit: declared, from the kit, with few effects', () => {
  const kits = [{ ref: 'business:C3', kit: parseKit(KIT_LINE) }];
  const check = variants => checkLaunch({ variants }, { kits });
  const none = check([{ id: 'A', copy: 'Plan your week.' }]);
  assert.deepEqual(none.blocks.map(b => b.code), ['ui_undeclared']);
  assert.match(none.blocks[0].message, /^Version A doesn’t say what it is built from\. The PvE names a UI kit \(business:C3\)/);
  const off = check([{ id: 'B', ui: { libraries: ['shadcn/ui', 'Aceternity UI', 'Mantine'], effects: 2 } }]);
  assert.deepEqual(off.blocks.map(b => b.code), ['ui_off_kit', 'ui_effects']);
  assert.equal(off.blocks[0].message, `Version B uses Aceternity UI and Mantine, which aren’t in the UI kit (business:C3: ${KIT_LINE}). Build it from the kit, or draft a change to the PvE that adds them.`);
  assert.equal(off.blocks[1].message, 'Version B uses 2 effects; the UI kit allows 1 a page (business:C3).');
  assert.equal(check([{ id: 'A', ui: { libraries: ['shadcn', 'Magic UI'] } }]).ok, true, 'one effect from the kit, counted when not declared');
  assert.equal(check([{ id: 'A', ui: { libraries: ['shadcn/ui', 'Magic UI', 'Magic UI'] } }]).ok, true);
  assert.deepEqual(check([{ id: 'A', ui: { libraries: ['Magic UI'], effects: 3 } }]).blocks.map(b => b.code), ['ui_effects']);
  assert.equal(checkLaunch({ variants: [{ id: 'A' }] }).ok, true, 'without a kit, nothing is asked');
  // A funnel's kit and the business kit both bind: the stricter one decides.
  const both = [...kits, { ref: 'trial:C1', kit: parseKit('shadcn/ui, Sonner') }];
  const page = checkLaunch({ variants: [{ id: 'A', ui: { libraries: ['shadcn/ui', 'Lucide'] } }] }, { kits: both });
  assert.deepEqual(page.blocks.map(b => b.message.match(/\((\S+?):/)[1]), ['trial']);
});

test('a test that doesn’t say what it is built from is blocked, and rewritten from the kit', () => {
  const { h } = workspace({ pve: false });
  h.pve.importMarkdown(OWNER, WITH_KIT, { id: 'business' });
  const e = readyTest(h, 'ana');
  const blocked = h.experiments.launch('ana', e.id);
  assert.equal(blocked.launched, false);
  assert.deepEqual(blocked.rules, ['ui_undeclared', 'ui_undeclared']);
  const ui = { libraries: ['shadcn/ui', 'Sonner'], effects: 0 };
  h.experiments.revise(OWNER, e.id, { variants: [{ ui }, { ui: { ...ui, libraries: ['shadcn', 'Sonner', 'Magic UI'], effects: 1 } }] });
  const exp = h.experiments.get(e.id);
  assert.deepEqual(exp.variants.map(v => v.ui), [ui, { libraries: ['shadcn/ui', 'Sonner', 'Magic UI'], effects: 1 }]);
  assert.equal(exp.variants[1].copy, 'Plan your first week in five minutes.', 'a rewrite keeps what it doesn’t change');
  const again = h.experiments.launch('ana', e.id);
  assert.equal(again.blocked, undefined);
  assert.ok(again.launched || again.waiting);
});

test('the team agrees on a kit in a meeting like any change to the PvE, and the owner answers', () => {
  const { h } = workspace();
  const drafted = h.pve.propose('ana', { pve: 'business', change: { op: 'add', section: 'constraints', item: { text: 'Pages are built from one UI kit.', ui: 'shadcn, Sonner; effects: Magic UI' } }, reason: 'Pages built from real libraries look like this business, not like a default design.' });
  assert.equal(drafted.state, 'draft');
  const v = meet(h, 'proposal', 'business', { p: 70 });
  const proposal = h.pve.proposal(v.decision.work.id);
  assert.equal(proposal.status, 'pending', 'a change to the business PvE waits for the owner');
  assert.match(proposal.description, /^Add to business constraints: "Pages are built from one UI kit\.", with UI kit: shadcn\/ui, Sonner; effects: Magic UI, at most 1 a page \(tighten\)\.$/);
  assert.deepEqual(h.ui('business').kits, [], 'nothing binds until the owner agrees');
  h.approvals.decide(OWNER, proposal.approval, 'approve');
  assert.deepEqual(h.ui('business').kits.map(k => `${k.ref} ${k.kit}`), ['business:C3 shadcn/ui, Sonner; effects: Magic UI, at most 1 a page']);
  assert.equal(h.meeting.get(v.id).outcome, 1, 'the owner’s answer scores the team’s forecast');
});
