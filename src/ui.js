/* UI kits: what the pages customers see are built from.

   Left to itself, a model designs every page in the same default look, one that people learn to
   spot as made by AI. Named in the prompt, real UI libraries give it tested, accessible components
   to build from, and the pages look like one business. The harness makes that binding: a constraint
   in the PvE names the kit, the team agrees on it in a meeting like any other change to the PvE, and
   the launch checks hold every version of a page to it. The checks can't see a page, so each version
   declares what it is built from, honestly, like the elements it declares for the other checks.

   A kit, as stored:   { libraries: ['shadcn/ui', 'Sonner', 'Lucide'], effects: ['Magic UI'], maxEffects: 1 }
   As written:         shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page
   A version declares: ui: { libraries: ['shadcn/ui', 'Magic UI'], effects: 1 } */
import { need, clean, list, and, plural } from './util.js';

export const ROLES = {
  foundation: 'The base the pages are built on: accessible components for dialogs, menus, forms and tabs. One per business.',
  kit: 'A complete styled set: in place of a foundation, for speed.',
  specialist: 'One job done well, for a component the foundation lacks or does badly.',
  effects: 'Finished, animated pieces that catch the eye. Use them sparingly: too many give the pages a generic look of their own.',
};

/** A starting list to draft a kit from, by role. Nothing in it is binding, and it can go out of date:
    check each library's licence, upkeep and fit before the team proposes it. */
export const CATALOG = [
  { name: 'shadcn/ui', role: 'foundation', url: 'https://ui.shadcn.com', aliases: ['shadcn'], for: 'Components copied into your own code, built on accessible primitives and styled with Tailwind CSS. Change its default theme, or the pages look like every other site built with it.' },
  { name: 'Radix UI', role: 'foundation', url: 'https://www.radix-ui.com', aliases: ['Radix', 'Radix Primitives'], for: 'Unstyled, accessible React primitives: dialogs, menus, popovers, tabs.' },
  { name: 'Base UI', role: 'foundation', url: 'https://base-ui.com', for: 'Unstyled, accessible React components from the makers of Radix, Floating UI and Material UI.' },
  { name: 'React Aria', role: 'foundation', url: 'https://react-spectrum.adobe.com/react-aria/', for: 'Adobe’s accessible React components and hooks, strong on forms, dates and keyboard use.' },
  { name: 'daisyUI', role: 'kit', url: 'https://daisyui.com', for: 'Whole components as Tailwind CSS class names. Works in plain HTML, without a framework.' },
  { name: 'HeroUI', role: 'kit', url: 'https://www.heroui.com', aliases: ['NextUI'], for: 'Styled React components on Tailwind CSS, formerly NextUI.' },
  { name: 'Mantine', role: 'kit', url: 'https://mantine.dev', for: 'A large React kit, with forms, dates and notifications built in.' },
  { name: 'Ant Design', role: 'kit', url: 'https://ant.design', aliases: ['antd'], for: 'Dense, complete components for business software and dashboards.' },
  { name: 'Sonner', role: 'specialist', url: 'https://sonner.emilkowal.ski', for: 'Toasts: short messages that confirm an action.' },
  { name: 'cmdk', role: 'specialist', url: 'https://cmdk.paco.me', for: 'A command menu: search and act from the keyboard.' },
  { name: 'Embla Carousel', role: 'specialist', url: 'https://www.embla-carousel.com', aliases: ['Embla'], for: 'Carousels that work with touch and keyboard.' },
  { name: 'TanStack Table', role: 'specialist', url: 'https://tanstack.com/table', aliases: ['React Table'], for: 'Tables that sort, filter and page through many rows.' },
  { name: 'Recharts', role: 'specialist', url: 'https://recharts.org', for: 'Charts for React.' },
  { name: 'React Hook Form', role: 'specialist', url: 'https://react-hook-form.com', for: 'Forms with validation.' },
  { name: 'Lucide', role: 'specialist', url: 'https://lucide.dev', aliases: ['lucide-react'], for: 'Icons in one consistent style.' },
  { name: 'Magic UI', role: 'effects', url: 'https://magicui.design', aliases: ['MagicUI'], for: 'Animated pieces for landing pages: marquees, number tickers, shimmering buttons.' },
  { name: 'Aceternity UI', role: 'effects', url: 'https://ui.aceternity.com', aliases: ['Aceternity'], for: 'Striking animated sections: spotlights, 3D cards, moving backgrounds.' },
  { name: 'React Bits', role: 'effects', url: 'https://reactbits.dev', for: 'Animated text, backgrounds and interactive pieces.' },
];

/** What agents are told before they design anything customers see. */
export const ADVICE = [
  'Before you design anything customers see, read the UI kit in the PvE and build from it.',
  'Name the libraries and their components in your prompt, like “a pricing table from shadcn/ui Card and Badge, with a Sonner toast to confirm”. A model left to itself designs every page in the same default look.',
  'One foundation, or one complete kit. Add a specialist only for a job it doesn’t do well. Effects sparingly: the kit says how many a page may use.',
  'Keep colours, type and corner radius in one theme, not page by page, and change the library’s default theme so the pages look like this business and not like every site built with it.',
  'Declare what each version is built from: ui.libraries, and ui.effects if it uses any. The checks can’t see the page; they read what you declare.',
  'In a test, build every version from the same kit unless the look is what the test is about. Otherwise nobody can tell whether the words or the look made the difference.',
  'With no kit in the PvE yet, draft one as a change to the PvE before anyone designs a page: a constraint with a UI kit.',
];

const key = name => String(name).toLowerCase().replace(/[^a-z0-9]+/g, '');
const ALIAS = new Map(CATALOG.flatMap(c => [c.name, ...(c.aliases || [])].map(a => [key(a), c.name])));

/** The catalog's spelling of a library, or the name as given. */
export function libraryName(name) {
  const n = clean(String(name ?? ''), 80);
  return ALIAS.get(key(n)) || n;
}

export function sameLibrary(a, b) {
  return key(libraryName(a)) === key(libraryName(b));
}

function names(value) {
  const parts = typeof value === 'string' ? value.split(/,|\+|\s+and\s+/i) : list(value);
  const out = [];
  for (const part of parts) {
    const n = libraryName(part);
    if (n && !/^none$/i.test(n) && !out.some(x => sameLibrary(x, n))) out.push(n);
  }
  return out;
}

const FORMAT = 'Write it like "shadcn/ui, Sonner, Lucide; effects: Magic UI, at most 1 a page".';
const LIMIT = /(?:at most|max(?:imum)?|up to)\s+(\d+)(?:\s+effects?)?(?:\s+(?:a|an|per|each)\s+page)?|(\d+)(?:\s+effects?)?\s+(?:a|an|per|each)\s+page/i;

/** A kit from what the PvE says: the written form or an object. Returns null when there is none. */
export function parseKit(input) {
  if (input == null || input === '') return null;
  let raw = input;
  if (typeof input === 'string') {
    const [first, ...rest] = input.split(';');
    raw = { libraries: first, effects: [] };
    for (const part of rest) {
      if (!part.trim()) continue;
      const m = /^\s*effects?\s*(?::|—|–|-)\s*(.*)$/i.exec(part);
      need(m, `Can't read "${part.trim()}" in the UI kit. ${FORMAT}`);
      let body = m[1].replace(/[()]/g, ' ');
      const limit = LIMIT.exec(body);
      if (limit) { raw.maxEffects = Number(limit[1] ?? limit[2]); body = body.replace(limit[0], ' '); }
      raw.effects = body;
    }
  }
  need(raw && typeof raw === 'object' && !Array.isArray(raw), `A UI kit lists the libraries pages are built from. ${FORMAT}`);
  const libraries = names(raw.libraries);
  const effects = names(raw.effects).filter(x => !libraries.some(y => sameLibrary(x, y)));
  need(libraries.length, `A UI kit names at least one library the pages are built from. ${FORMAT}`);
  need(libraries.length <= 12 && effects.length <= 6, 'A UI kit is a short list: at most 12 libraries and 6 for effects.');
  const max = raw.maxEffects == null || raw.maxEffects === '' ? (effects.length ? 1 : 0) : Number(raw.maxEffects);
  need(Number.isInteger(max) && max >= 0 && max <= 10, 'The effects a page may use is a whole number from 0 to 10.');
  need(!effects.length || max >= 1, 'The kit lists libraries for effects but allows none on a page: allow at least 1, or leave the effects out.');
  return { libraries, effects, maxEffects: effects.length ? max : 0 };
}

export function formatKit(kit) {
  if (!kit) return '';
  return kit.libraries.join(', ') + (kit.effects.length ? `; effects: ${kit.effects.join(', ')}, at most ${kit.maxEffects} a page` : '');
}

/** What a change to a kit does: 'relax' if it allows more (a library added, more effects, the kit
    gone), 'tighten' if it allows less, 'same' if nothing changed. */
export function kitChange(before, after) {
  if (!before && !after) return 'same';
  if (!after) return 'relax';
  if (!before) return 'tighten';
  const has = (xs, x) => xs.some(y => sameLibrary(x, y));
  if (after.libraries.some(x => !has(before.libraries, x)) || after.effects.some(x => !has(before.effects, x))
      || after.maxEffects > before.maxEffects) return 'relax';
  if (before.libraries.some(x => !has(after.libraries, x)) || before.effects.some(x => !has(after.effects, x))
      || after.maxEffects < before.maxEffects) return 'tighten';
  return 'same';
}

/** A version's declaration: { libraries, effects }. Null when it declares nothing. */
export function parseUse(input) {
  if (input == null) return null;
  need(typeof input === 'object' && !Array.isArray(input), 'ui says what the page is built from: { "libraries": ["shadcn/ui", "Sonner"], "effects": 0 }.');
  const libraries = names(input.libraries);
  need(libraries.length, 'ui.libraries names every UI library the page is built from, like ["shadcn/ui", "Sonner"].');
  const out = { libraries };
  if (input.effects != null) {
    need(Number.isInteger(input.effects) && input.effects >= 0, 'ui.effects is how many effects the page uses: a whole number, 0 or more.');
    out.effects = input.effects;
  }
  return out;
}

/** The kit blocks for versions: kits are [{ ref, kit }], the binding UI kits that apply. */
export function checkUi(variants, kits = []) {
  const out = [];
  if (!kits.length) return out;
  for (const v of variants) {
    const use = v.ui && typeof v.ui === 'object' ? v.ui : null;
    const libs = use ? names(use.libraries) : [];
    if (!libs.length) {
      out.push({ code: 'ui_undeclared', variant: v.id, message: `Version ${v.id} doesn’t say what it is built from. The PvE names a UI kit (${and(kits.map(k => k.ref))}): declare ui.libraries, and ui.effects if it uses any.` });
      continue;
    }
    for (const { ref, kit } of kits) {
      const off = libs.filter(x => !kit.libraries.some(y => sameLibrary(x, y)) && !kit.effects.some(y => sameLibrary(x, y)));
      if (off.length) {
        out.push({ code: 'ui_off_kit', variant: v.id, message: `Version ${v.id} uses ${and(off)}, which ${off.length > 1 ? 'aren’t' : 'isn’t'} in the UI kit (${ref}: ${formatKit(kit)}). Build it from the kit, or draft a change to the PvE that adds ${off.length > 1 ? 'them' : 'it'}.` });
      }
      const effects = Number.isInteger(use.effects) ? use.effects : libs.filter(x => kit.effects.some(y => sameLibrary(x, y))).length;
      if (effects > kit.maxEffects) {
        out.push({ code: 'ui_effects', variant: v.id, message: `Version ${v.id} uses ${plural(effects, 'effect')}; the UI kit allows ${kit.maxEffects ? `${kit.maxEffects} a page` : 'none'} (${ref}).` });
      }
    }
  }
  return out;
}

/** The catalog grouped by role, for agents and the owner drafting a kit. */
export function catalog() {
  return Object.entries(ROLES).map(([role, about]) => ({
    role, about, libraries: CATALOG.filter(c => c.role === role).map(({ name, url, for: what }) => ({ name, for: what, url })),
  }));
}
