/* Builds the app into one HTML page. app/main.js and the harness it imports are bundled for the browser
   and put in app/page.html at its APP mark; the picture app/glow.webp goes into the styles at the GLOW
   mark. The result, app/dist/index.html, is the page that is published as the artifact.

     node app/build.js             builds app/dist/index.html
     node app/build.js --feedback  builds the version for feedback (app/feedback) into app/dist/feedback.html
     node app/build.js --check     builds it and fails if the bundle still needs Node */
import { execFileSync } from 'node:child_process';
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

/* The page always passes the harness a MemoryStore, so the SQLite store stays out of the bundle. */
const noSqlite = {
  name: 'no-sqlite',
  setup(b) {
    b.onResolve({ filter: /^\.\/store\.js$/ }, a => (a.importer.endsWith(join('src', 'harness.js')) ? { path: 'store', namespace: 'no-sqlite' } : undefined));
    b.onLoad({ filter: /.*/, namespace: 'no-sqlite' }, () => ({
      contents: "export class Store { constructor() { throw new Error('In a browser the harness keeps its workspace in a MemoryStore.'); } }",
      loader: 'js',
    }));
  },
};

/* The app itself has nothing of the version for feedback. */
const noFeedback = {
  name: 'no-feedback',
  setup(b) {
    b.onResolve({ filter: /^\.\/feedback\/layer\.js$/ }, () => ({ path: 'layer', namespace: 'no-feedback', sideEffects: false }));
    b.onLoad({ filter: /.*/, namespace: 'no-feedback' }, () => ({ contents: 'export const feedback = null;', loader: 'js' }));
  },
};

/* What the version for feedback has instead of the title and the description of the app. */
const FEEDBACK_HEAD = [
  [/<title>.*?<\/title>/, '<title>Agent harness feedback</title>'],
  [/(<meta name="claude:search" content=").*?(">)/, '$1A version of the Agent harness app for giving feedback at every stage. An example business, a weekly meal planner, walks past 37 screens: from the start page and the plan to offers that real people try side by side, a test, its result, the small groups that are captured one by one, and the project documents. On each screen a note says what is good, unclear, should change or doesn’t work, and can point at a part of the screen. Claude reads the notes, changes the app and answers with each note. Businesses of your own work here too.$2'],
];

/** The commit it is built from, for the notes. A plus means that something was changed since. */
function versionNow() {
  const git = (...args) => execFileSync('git', args, { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try { return git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain') ? '+' : ''); } catch { return ''; }
}

/** feedback: the version in which whoever looks at the app can say something about every stage. */
export async function buildApp({ feedback = false, out = join(here, 'dist', feedback ? 'feedback.html' : 'index.html'), minify = true } = {}) {
  const result = await build({
    entryPoints: [join(here, 'main.js')],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2020', 'safari14'],
    minify,
    write: false,
    legalComments: 'none',
    logLevel: 'silent',
    define: { FEEDBACK: String(feedback), VERSION: JSON.stringify(feedback ? versionNow() : '') },
    plugins: feedback ? [noSqlite] : [noSqlite, noFeedback],
  });
  const js = result.outputFiles[0].text;
  /* Inline, the script must not close its own element or open an HTML comment. */
  const safe = js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  let html = readFileSync(join(here, 'page.html'), 'utf8');
  for (const [mark, text] of [['/*GLOW*/', `data:image/webp;base64,${readFileSync(join(here, 'glow.webp'), 'base64')}`], ['/*APP*/', safe]]) {
    if (!html.includes(mark)) throw new Error(`app/page.html has no ${mark} placeholder.`);
    html = html.replace(mark, () => text);
  }
  if (feedback) {
    html = html.replace('</style>', () => `${readFileSync(join(here, 'feedback', 'feedback.css'), 'utf8')}</style>`);
    for (const [was, is] of FEEDBACK_HEAD) html = html.replace(was, is);
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  return { out, bytes: Buffer.byteLength(html), script: Buffer.byteLength(safe) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = await buildApp({ feedback: process.argv.includes('--feedback') });
  if (process.argv.includes('--check') && /\b(process|require)\s*[.(]/.test(readFileSync(r.out, 'utf8').replace(/typeof process|typeof require/g, ''))) {
    console.error('The bundle still refers to Node’s process or require.');
    process.exitCode = 1;
  }
  console.log(`Built ${r.out} (${Math.round(r.bytes / 1024)} KB, of which ${Math.round(r.script / 1024)} KB script).`);
}
