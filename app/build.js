/* Builds the app into one HTML page. app/main.js and the harness it imports are bundled for the browser
   and put in app/page.html at its APP mark; the picture app/glow.webp goes into the styles at the GLOW
   mark. The result, app/dist/index.html, is the page that is published as the artifact.

     node app/build.js          builds app/dist/index.html
     node app/build.js --check  builds it and fails if the bundle still needs Node */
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

export async function buildApp({ out = join(here, 'dist', 'index.html'), minify = true } = {}) {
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
    plugins: [noSqlite],
  });
  const js = result.outputFiles[0].text;
  /* Inline, the script must not close its own element or open an HTML comment. */
  const safe = js.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
  let html = readFileSync(join(here, 'page.html'), 'utf8');
  for (const [mark, text] of [['/*GLOW*/', `data:image/webp;base64,${readFileSync(join(here, 'glow.webp'), 'base64')}`], ['/*APP*/', safe]]) {
    if (!html.includes(mark)) throw new Error(`app/page.html has no ${mark} placeholder.`);
    html = html.replace(mark, () => text);
  }
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  return { out, bytes: Buffer.byteLength(html), script: Buffer.byteLength(safe) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const r = await buildApp();
  if (process.argv.includes('--check') && /\b(process|require)\s*[.(]/.test(readFileSync(r.out, 'utf8').replace(/typeof process|typeof require/g, ''))) {
    console.error('The bundle still refers to Node’s process or require.');
    process.exitCode = 1;
  }
  console.log(`Built ${r.out} (${Math.round(r.bytes / 1024)} KB, of which ${Math.round(r.script / 1024)} KB script).`);
}
