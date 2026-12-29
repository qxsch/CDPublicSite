// Builds the real Container Desktop UI (Leptos, compiled to WebAssembly) in its demo mode and
// drops it into public/demo, so the site can open it in a window of its own.
//
//   npm run demo                     clone qxsch/ContainerDesktop (main) into .demo-src and build it
//   CD_SRC=C:\path\to\ContainerDesktop npm run demo      build from an existing checkout instead
//   CD_REF=v0.30.0 npm run demo      build a tag or branch
//
// Needs: git, Rust with the wasm32-unknown-unknown target, and trunk (cargo install trunk).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'demo');
const repo = process.env.CD_REPO ?? 'https://github.com/qxsch/ContainerDesktop.git';
const ref = process.env.CD_REF ?? 'main';

function run(cmd, args, cwd) {
  console.log(`> ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
  if (r.status !== 0) {
    console.error(`${cmd} failed with exit code ${r.status}`);
    process.exit(r.status ?? 1);
  }
}

let src = process.env.CD_SRC;
if (!src) {
  src = path.join(root, '.demo-src', 'ContainerDesktop');
  if (!fs.existsSync(path.join(src, '.git'))) {
    fs.mkdirSync(path.dirname(src), { recursive: true });
    run('git', ['init', src], root);
    run('git', ['remote', 'add', 'origin', repo], src);
  }
  run('git', ['fetch', '--depth', '1', 'origin', ref], src);
  run('git', ['checkout', '--force', 'FETCH_HEAD'], src);
}

const ui = path.join(src, 'ui');
if (!fs.existsSync(path.join(ui, 'Trunk.toml'))) {
  console.error(`No Container Desktop UI found in ${ui}`);
  process.exit(1);
}

// A relative public URL lets the build live under any sub-path (GitHub Pages project sites).
run('trunk', ['build', '--release', '--public-url', './', '--dist', out], ui);

// The demo is a showcase, not an update prompt: hide the "update available" banner of the demo data,
// and keep search engines on the landing page.
const index = path.join(out, 'index.html');
let html = fs.readFileSync(index, 'utf8');
const inject = '<meta name="robots" content="noindex" />\n    <style id="site-overrides">.banner.update{display:none!important}</style>\n  </head>';
if (!html.includes('site-overrides')) html = html.replace('</head>', inject);
fs.writeFileSync(index, html);

// Which app commit the demo shows: the site prints it next to the demo.
const rev = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: src, encoding: 'utf8', shell: process.platform === 'win32' });
const sha = rev.status === 0 ? rev.stdout.trim() : '';
fs.writeFileSync(path.join(out, 'build.json'), JSON.stringify({ sha, ref: process.env.CD_REF ?? 'main', builtAt: new Date().toISOString() }) + '\n');

let bytes = 0;
for (const f of fs.readdirSync(out, { recursive: true })) {
  const p = path.join(out, f);
  if (fs.statSync(p).isFile()) bytes += fs.statSync(p).size;
}
console.log(`Demo ready in ${path.relative(root, out)} (${(bytes / 1048576).toFixed(1)} MB)`);
