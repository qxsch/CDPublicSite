// Generates the software bill of materials of the Container Desktop release the site offers: an SPDX 2.3 document for
// every edition and platform, and public/sbom/sbom.json, which the /sbom page lists. Everything is read from the release
// itself, and sbom.json records every input with a link, so the list can be checked:
//
//   the Rust crates      Cargo.lock at the release's tag, resolved per platform and edition with `cargo metadata`, with
//                        the licenses the crates declare. Dev-dependencies are left out: they are not part of a build.
//   what is bundled      the release's *-sources.txt files: every component the full edition carries (the Docker
//                        engine, the Linux packages of its system disk, the command line tools), with versions,
//                        licenses and source links. Without a declared license, the one GitHub detects in the
//                        component's repository.
//   the installers       their SHA-256 checksums, from the release's .sha256 files.
//
//   npm run sbom                                      the release the site offers; clones its tag into .sbom-src
//   CD_TAG=v0.24.1 npm run sbom                       a given release
//   CD_SRC=C:\path\to\ContainerDesktop npm run sbom   reuse a checkout of the release's tag
//
// Needs: git, cargo, and network access to GitHub and crates.io. GITHUB_TOKEN raises the GitHub API rate limit.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REPO, REPO_URL, pickRelease } from '../src/lib/release.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'public', 'sbom');
const API = 'https://api.github.com';
const SITE_REPO_URL = 'https://github.com/qxsch/CDPublicSite';

// How each installer is built, from the app's release workflows (.github/workflows/release-windows.yml and
// release-macos.yml), its Tauri configurations (src-tauri/tauri*.conf.json) and the scripts they run:
//   every installer   the app (containerdesktop), the cd-mcp helper, and the UI (cd-ui), which trunk compiles to WebAssembly
//   full, Windows     also cd-wsl-setup (tauri.full.conf.json). On x64 the sandbox feature and cdsbx, whose runtime
//                     carries cdsbx-init for its Linux guests; tauri.full.arm64.conf.json turns the feature off on ARM64
//   full, macOS       Apple silicon: the sandbox feature, cdsbx and cdsbx-init, from a copy of the crates with
//                     macos/cdsbx/patches/macos.patch applied (macos/release/build-full.sh). Intel: the UI edition's program
// Change this when the app changes how it builds.
const EDITIONS = [
  { id: 'full', label: 'Full edition' },
  { id: 'ui', label: 'UI edition' },
];
const PLATFORMS = [
  { id: 'win-x64', label: 'Windows', sub: 'x64', slug: 'windows-x64', triple: 'x86_64-pc-windows-msvc', guest: 'x86_64-unknown-linux-musl', installer: (v, e) => `ContainerDesktop-${v}-x64-${e}.msi`, sources: (v) => `ContainerDesktop-${v}-sources.txt` },
  { id: 'win-arm64', label: 'Windows', sub: 'Arm64', slug: 'windows-arm64', triple: 'aarch64-pc-windows-msvc', installer: (v, e) => `ContainerDesktop-${v}-arm64-${e}.msi`, sources: (v) => `ContainerDesktop-${v}-arm64-sources.txt` },
  { id: 'mac-arm64', label: 'macOS', sub: 'Apple silicon', slug: 'macos-arm64', triple: 'aarch64-apple-darwin', guest: 'aarch64-unknown-linux-musl', patched: true, installer: (v, e) => `ContainerDesktop-${v}-macos-arm64-${e}.dmg`, sources: (v) => `ContainerDesktop-${v}-macos-arm64-sources.txt` },
  { id: 'mac-x64', label: 'macOS', sub: 'Intel', slug: 'macos-x64', triple: 'x86_64-apple-darwin', installer: (v, e) => `ContainerDesktop-${v}-macos-x64-${e}.dmg`, sources: (v) => `ContainerDesktop-${v}-macos-x64-sources.txt` },
];
const UI_TARGET = 'wasm32-unknown-unknown';

function rustParts(edition, platform) {
  const app = { triple: platform.triple, features: [], roots: ['containerdesktop', 'cd-mcp'], extra: [] };
  const parts = [app, { triple: UI_TARGET, features: [], roots: ['cd-ui'], extra: [] }];
  if (edition === 'full') {
    if (platform.id.startsWith('win')) app.roots.push('cd-wsl-setup');
    if (platform.guest) {
      app.features.push('containerdesktop/sandbox');
      app.roots.push('cdsbx');
      if (platform.patched) app.extra.push(...patchedDependencies());
      parts.push({ triple: platform.guest, features: [], roots: ['cdsbx-init'], extra: [] });
    }
  }
  return parts;
}

/* ------------------------------------------------------------------ helpers */
const fail = (msg) => {
  console.error(msg);
  process.exit(1);
};

const ghHeaders = { Accept: 'application/vnd.github+json', 'User-Agent': 'cdpublicsite-sbom' };
if (process.env.GITHUB_TOKEN) ghHeaders.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(url, as = 'json') {
  const headers = url.startsWith(API) ? ghHeaders : { 'User-Agent': ghHeaders['User-Agent'] };
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`${url}: ${res.status} ${res.statusText}`);
  return as === 'json' ? res.json() : res.text();
}

function run(cmd, args, cwd, quiet = false) {
  if (!quiet) console.log(`> ${cmd} ${args.join(' ')}`);
  const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 28, stdio: quiet ? 'pipe' : ['ignore', 'pipe', 'inherit'] });
  if (r.status !== 0) fail(`${cmd} ${args.join(' ')} failed with exit code ${r.status}\n${r.stderr ?? r.error ?? ''}`);
  return r.stdout.trim();
}

const utc = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, 'Z');

/* ------------------------------------------------------------------ release */
let release;
if (process.env.CD_TAG) release = await get(`${API}/repos/${REPO}/releases/tags/${process.env.CD_TAG}`);
else release = pickRelease(await get(`${API}/repos/${REPO}/releases?per_page=20`));
if (!release?.tag_name) fail('No published release of Container Desktop found');

const tag = release.tag_name;
const version = tag.replace(/^v/, '');
const asset = (name) => release.assets?.find((a) => a.name === name);
console.log(`Release ${tag}, published ${release.published_at}`);

/* ------------------------------------------------------------------- source */
const tagCommit = (await get(`${API}/repos/${REPO}/commits/${tag}`)).sha;
let src = process.env.CD_SRC;
if (!src) {
  src = path.join(root, '.sbom-src', 'ContainerDesktop');
  if (!fs.existsSync(path.join(src, '.git'))) {
    fs.mkdirSync(path.dirname(src), { recursive: true });
    run('git', ['init', '--quiet', src], root);
    run('git', ['remote', 'add', 'origin', `${REPO_URL}.git`], src);
  }
  run('git', ['fetch', '--quiet', '--depth', '1', 'origin', `refs/tags/${tag}`], src);
  run('git', ['checkout', '--quiet', '--force', 'FETCH_HEAD'], src);
}
const commit = run('git', ['rev-parse', 'HEAD'], src, true);
if (commit !== tagCommit) fail(`${src} is at ${commit}, but ${tag} is ${tagCommit}`);

const cargoVersion = run('cargo', ['--version'], src, true);
const siteCommit = process.env.GITHUB_SHA || spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim() || 'main';

/* -------------------------------------------------------------- Rust crates */
const lock = fs.readFileSync(path.join(src, 'Cargo.lock'), 'utf8');
const checksums = new Map();
for (const block of lock.split('[[package]]').slice(1)) {
  const field = (k) => block.match(new RegExp(`^${k} = "([^"]*)"`, 'm'))?.[1];
  if (field('checksum')) checksums.set(`${field('name')}@${field('version')}`, field('checksum'));
}

// The Cargo.toml lines macos/cdsbx/patches/macos.patch adds: dependencies of the patched cdsbx on macOS.
function patchedDependencies() {
  const file = path.join(src, 'macos', 'cdsbx', 'patches', 'macos.patch');
  if (!fs.existsSync(file)) return [];
  const keys = new Set(['version', 'features', 'default-features', 'optional', 'path', 'git', 'branch', 'tag', 'rev', 'package', 'workspace']);
  const names = [];
  let manifest = false;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.startsWith('+++ ')) manifest = line.endsWith('Cargo.toml');
    else if (manifest && !line.startsWith('+++')) {
      const m = /^\+([A-Za-z0-9_-]+)\s*=/.exec(line);
      if (m && !keys.has(m[1])) names.push(m[1]);
    }
  }
  return names;
}

const metadataCache = new Map();
function metadata(triple, features) {
  const key = `${triple} ${features.join(',')}`;
  if (!metadataCache.has(key)) {
    const args = ['metadata', '--format-version', '1', '--locked', '--filter-platform', triple];
    if (features.length) args.push('--features', features.join(','));
    metadataCache.set(key, JSON.parse(run('cargo', args, src)));
  }
  return metadataCache.get(key);
}

const newest = (list) => list.sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))[0];

// Every crate the roots need to build for the target: normal and build dependencies, not dev-dependencies.
function crates(part) {
  const meta = metadata(part.triple, part.features);
  const byId = new Map(meta.packages.map((p) => [p.id, p]));
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  const members = new Set(meta.workspace_members);
  const queue = part.roots.map((name) => {
    const p = meta.packages.find((x) => x.name === name && members.has(x.id));
    if (!p) fail(`${name} is not a crate of the Container Desktop workspace at ${tag}`);
    return p.id;
  });
  for (const name of part.extra) {
    const found = meta.packages.filter((p) => p.name === name && nodes.has(p.id));
    if (found.length) queue.push(newest(found).id);
    else console.warn(`warning: ${name}, which macos.patch adds, is not in the resolved graph for ${part.triple}`);
  }
  const seen = new Set();
  while (queue.length) {
    const id = queue.pop();
    if (seen.has(id)) continue;
    seen.add(id);
    for (const d of nodes.get(id)?.deps ?? []) if (d.dep_kinds.some((k) => k.kind !== 'dev')) queue.push(d.pkg);
  }
  return [...seen].map((id) => byId.get(id));
}

// Old crates write "MIT/Apache-2.0" for "MIT OR Apache-2.0".
const cargoLicense = (l) => (l ? (l.includes('/') ? l.split('/').map((s) => s.trim()).join(' OR ') : l.trim()) : undefined);

function crateRecord(p) {
  const own = p.source == null;
  const dir = own ? path.relative(src, path.dirname(p.manifest_path)).split(path.sep).join('/') : '';
  return {
    key: `cargo:${p.name}@${p.version}`,
    type: 'cargo',
    name: p.name,
    version: p.version,
    license: cargoLicense(p.license),
    url: own ? `${REPO_URL}/tree/${tag}/${dir}` : `https://crates.io/crates/${p.name}/${p.version}`,
    download: own ? `${REPO_URL}/archive/refs/tags/${tag}.tar.gz` : `https://crates.io/api/v1/crates/${p.name}/${p.version}/download`,
    purl: own ? `pkg:github/${REPO.toLowerCase()}@${tag}#${dir}` : `pkg:cargo/${p.name}@${p.version}`,
    sha256: checksums.get(`${p.name}@${p.version}`),
    homepage: p.homepage || p.repository || undefined,
    summary: p.description?.replace(/\s+/g, ' ').trim() || undefined,
    origin: own ? 'Container Desktop' : 'crates.io',
  };
}

/* ------------------------------------------------- what the full edition bundles */
// A component is a line at the start of a line, followed by its indented source links:
//   alpine-base 3.25.1-r0 (MIT): alpine-release
//     recipe    https://github.com/alpinelinux/aports/tree/.../main/alpine-base
// "== " starts a section. Lines without links below them are prose.
const LINK = /^\s+(?:([a-z]+)\s+)?(https?:\/\/\S+)\s*$/;
const HEADER = /^(.+?) (v?\d[^\s:()]*|[0-9a-f]{7,40})(?: \((.*?)\))?(?:: (.*))?$/;
const GITHUB_ARCHIVE = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/archive\/(?:refs\/tags\/)?(.+?)\.(?:tar\.gz|tgz|zip)$/;
const DEBIAN_SOURCE = /^https:\/\/sources\.debian\.org\/src\/([^/]+)\/([^/]+)\/?$/;

// "MIT", "GPL-2.0 WITH Linux-syscall-note", "MIT; MIT AND BSD-2-Clause" (one per subpackage): an SPDX expression or nothing.
function spdxLicense(text) {
  const parts = [...new Set(text.split(';').map((p) => p.replace(/\s+/g, ' ').replace(/\(\s*/g, '(').replace(/\s*\)/g, ')').trim()).filter(Boolean))];
  const valid = (p) => p.replace(/[()]/g, ' ').split(' ').filter(Boolean).every((t) => /^(AND|OR|WITH)$/.test(t) || /^[A-Za-z0-9][A-Za-z0-9.+-]*$/.test(t));
  if (!parts.length || !parts.every(valid)) return undefined;
  return parts.length === 1 ? parts[0] : parts.map((p) => (/ (AND|OR|WITH) /.test(p) ? `(${p})` : p)).join(' AND ');
}

const bare = (v) => v.replace(/^(?:docker-)?v(?=\d)/, '');

function fromLink(link, header, section) {
  const gh = GITHUB_ARCHIVE.exec(link.url);
  if (gh) {
    const [, owner, repo, ref] = gh;
    const v = bare(ref);
    return { key: `github:${owner}/${repo}@${v}`.toLowerCase(), type: 'bundled', name: repo, version: v, url: `https://github.com/${owner}/${repo}`, download: link.url, purl: `pkg:github/${owner}/${repo}@${ref}`.toLowerCase(), github: { owner, repo }, origin: section };
  }
  const deb = DEBIAN_SOURCE.exec(link.url);
  if (deb) {
    const v = decodeURIComponent(deb[2]);
    const distro = /debian (\d+)/i.exec(header)?.[1];
    return { key: `deb:${deb[1]}@${v}`, type: 'deb', name: deb[1], version: v, url: link.url, download: link.url, purl: `pkg:deb/debian/${deb[1]}@${encodeURIComponent(v)}${distro ? `?distro=debian-${distro}` : ''}`, origin: header };
  }
  console.warn(`warning: no package found in ${link.url} (${header})`);
  return null;
}

function fromEntry(header, links, section) {
  const m = HEADER.exec(header);
  // Several components in one line ("Docker Engine 29.10.2 (...), Compose 5.8.1 and Buildx 0.39.1 for Linux") or a
  // list of Debian packages: each link names one.
  if (!m) return links.map((l) => fromLink(l, header, section)).filter(Boolean);
  const [, name, rawVersion, paren, detail] = m;
  // The app's own sources: its crates come from Cargo.lock.
  if (/^container-desktop$/i.test(name)) return [];
  const v = bare(rawVersion);
  const license = paren && detail !== undefined ? spdxLicense(paren) : undefined;
  const upstream = links.find((l) => l.kind === 'upstream' || l.kind === 'source') ?? links[0];
  const alpine = /alpine linux ([\d.]+)/i.exec(section);
  if (alpine) {
    const recipe = links.find((l) => l.kind === 'recipe');
    return [{ key: `apk:${name}@${v}`, type: 'apk', name, version: v, license, url: recipe?.url ?? upstream.url, download: upstream.url, purl: `pkg:apk/alpine/${name}@${v}?distro=alpine-${alpine[1]}`, summary: detail, origin: section }];
  }
  const gh = links.map((l) => GITHUB_ARCHIVE.exec(l.url)).find(Boolean);
  if (gh) {
    const [, owner, repo, ref] = gh;
    return [{ key: `github:${owner}/${repo}@${v}`.toLowerCase(), type: 'bundled', name, version: v, license, url: `https://github.com/${owner}/${repo}`, download: upstream.url, purl: `pkg:github/${owner}/${repo}@${ref}`.toLowerCase(), github: { owner, repo }, summary: detail, origin: section }];
  }
  const slug = name.toLowerCase().replace(/[^a-z0-9.+-]+/g, '-');
  return [{ key: `bundled:${slug}@${v}`, type: 'bundled', name, version: v, license, url: upstream.url, download: upstream.url, purl: `pkg:generic/${slug}@${encodeURIComponent(v)}?download_url=${encodeURIComponent(upstream.url)}`, summary: detail, origin: section }];
}

function parseSources(text) {
  const lines = text.split(/\r?\n/);
  const found = [];
  let section = '';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('==')) {
      section = line.replace(/^=+\s*/, '').trim();
      continue;
    }
    if (!line.trim() || /^\s/.test(line)) continue;
    const links = [];
    for (let j = i + 1; j < lines.length && LINK.test(lines[j]); j++) {
      const [, kind = '', url] = LINK.exec(lines[j]);
      links.push({ kind, url });
    }
    if (!links.length) continue;
    found.push(...fromEntry(line.trim(), links, section));
    i += links.length;
  }
  return found;
}

const repoLicenses = new Map();
function repoLicense({ owner, repo }) {
  const key = `${owner}/${repo}`.toLowerCase();
  if (!repoLicenses.has(key)) {
    repoLicenses.set(
      key,
      get(`${API}/repos/${owner}/${repo}/license`)
        .then((j) => (j.license?.spdx_id && !['NOASSERTION', 'OTHER'].includes(j.license.spdx_id) ? j.license.spdx_id : undefined))
        .catch((e) => {
          console.warn(`warning: no license for ${key}: ${e.message}`);
          return undefined;
        }),
    );
  }
  return repoLicenses.get(key);
}

/* ----------------------------------------------------------------- assemble */
const generated = utc();
const inputs = new Map(); // name -> { label, url, note }
const input = (label, url, note) => inputs.set(label, { label, url, note });
input(`Release ${tag}`, release.html_url, `published ${release.published_at.replace('T', ' ').replace(/:\d\dZ$/, ' UTC')}`);
input(`Source at ${commit.slice(0, 7)}`, `${REPO_URL}/tree/${commit}`, `the commit of ${tag}`);
input('Cargo.lock', `${REPO_URL}/blob/${tag}/Cargo.lock`, `resolved with ${cargoVersion.split(' (')[0]} metadata, per platform and edition`);

const sourcesText = new Map();
for (const p of PLATFORMS) {
  const name = p.sources(version);
  const a = asset(name);
  if (!a) {
    console.warn(`warning: ${tag} has no ${name}; the full edition for ${p.label} ${p.sub} lists its Rust crates only`);
    continue;
  }
  sourcesText.set(name, await get(a.browser_download_url, 'text'));
  input(name, a.browser_download_url, `what the full edition for ${p.label} ${p.sub} bundles`);
}

const variants = [];
for (const edition of EDITIONS) {
  for (const platform of PLATFORMS) {
    const packages = new Map();
    const add = (r) => {
      const had = packages.get(r.key);
      if (!had) packages.set(r.key, r);
      else if (!had.license && r.license) had.license = r.license;
    };
    for (const part of rustParts(edition.id, platform)) for (const p of crates(part)) add(crateRecord(p));
    if (edition.id === 'full') for (const r of parseSources(sourcesText.get(platform.sources(version)) ?? '')) add(r);

    const installer = platform.installer(version, edition.id);
    const sum = asset(`${installer}.sha256`);
    const sha256 = sum ? (await get(sum.browser_download_url, 'text')).trim().split(/\s+/)[0] : undefined;
    if (sum) input('Installer checksums', release.html_url, `the .sha256 file next to each installer of ${tag}`);
    variants.push({ edition, platform, installer, installerUrl: asset(installer)?.browser_download_url, sha256, packages: [...packages.values()] });
  }
}

// Bundled software without a declared license: the license GitHub detects in its repository.
for (const v of variants) {
  for (const p of v.packages) {
    if (!p.license && p.github) {
      p.license = await repoLicense(p.github);
      if (p.license) p.licenseSource = `detected by GitHub in ${p.github.owner}/${p.github.repo}`;
    }
  }
}
if (repoLicenses.size) input('GitHub license API', 'https://docs.github.com/rest/licenses/licenses#get-the-license-for-a-repository', 'the license of bundled software that does not declare one');

/* -------------------------------------------------------------------- write */
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const fileOf = (v) => `container-desktop-${version}-${v.edition.id}-${v.platform.slug}.spdx.json`;
const generator = `${SITE_REPO_URL}/blob/${siteCommit}/scripts/build-sbom.mjs`;
const runUrl = process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : undefined;
const purpose = { cargo: 'LIBRARY', bundled: 'APPLICATION' };

// One document per installer: it DESCRIBES the installer, which CONTAINS every package.
for (const v of variants) {
  const used = new Set(['SPDXRef-DOCUMENT']);
  const spdxId = (base) => {
    const id = `SPDXRef-${base.replace(/[^A-Za-z0-9.-]+/g, '-')}`;
    let n = id;
    for (let i = 2; used.has(n); i++) n = `${id}-${i}`;
    used.add(n);
    return n;
  };
  const product = {
    SPDXID: spdxId('Package-ContainerDesktop'),
    name: 'Container Desktop',
    versionInfo: version,
    downloadLocation: v.installerUrl ?? release.html_url,
    filesAnalyzed: false,
    licenseConcluded: 'NOASSERTION',
    licenseDeclared: 'Apache-2.0',
    copyrightText: 'NOASSERTION',
    homepage: 'https://containerdesktop.qxs.ch',
    primaryPackagePurpose: 'APPLICATION',
    comment: `${v.edition.label} for ${v.platform.label} ${v.platform.sub}: ${v.installer}`,
    externalRefs: [{ referenceCategory: 'PACKAGE-MANAGER', referenceType: 'purl', referenceLocator: `pkg:github/${REPO.toLowerCase()}@${tag}` }],
    ...(v.sha256 && { checksums: [{ algorithm: 'SHA256', checksumValue: v.sha256 }] }),
  };
  const packages = v.packages.map((p) => ({
    SPDXID: spdxId(`Package-${p.type}-${p.name}-${p.version}`),
    name: p.name,
    versionInfo: p.version,
    downloadLocation: p.download ?? 'NOASSERTION',
    filesAnalyzed: false,
    licenseConcluded: 'NOASSERTION',
    licenseDeclared: p.license ?? 'NOASSERTION',
    copyrightText: 'NOASSERTION',
    ...(p.homepage && { homepage: p.homepage }),
    ...(p.summary && { summary: p.summary }),
    ...(purpose[p.type] && { primaryPackagePurpose: purpose[p.type] }),
    ...(p.licenseSource && { comment: `License ${p.licenseSource}.` }),
    ...(p.sha256 && { checksums: [{ algorithm: 'SHA256', checksumValue: p.sha256 }] }),
    externalRefs: [{ referenceCategory: 'PACKAGE-MANAGER', referenceType: 'purl', referenceLocator: p.purl }],
  }));
  const doc = {
    spdxVersion: 'SPDX-2.3',
    dataLicense: 'CC0-1.0',
    SPDXID: 'SPDXRef-DOCUMENT',
    name: `Container Desktop ${version}, ${v.edition.label}, ${v.platform.label} ${v.platform.sub}`,
    documentNamespace: `${REPO_URL}/sbom/${fileOf(v).replace(/\.spdx\.json$/, '')}-${crypto.randomUUID()}`,
    creationInfo: {
      created: generated,
      creators: ['Organization: Container Desktop', `Tool: CDPublicSite-build-sbom-${siteCommit.slice(0, 7)}`],
      comment: `Generated from ${[...inputs.values()].map((i) => `${i.label} (${i.url})`).join(', ')}.${runUrl ? ` Workflow run: ${runUrl}.` : ''}`,
    },
    packages: [product, ...packages],
    relationships: [{ spdxElementId: 'SPDXRef-DOCUMENT', relationshipType: 'DESCRIBES', relatedSpdxElement: product.SPDXID }, ...packages.map((p) => ({ spdxElementId: product.SPDXID, relationshipType: 'CONTAINS', relatedSpdxElement: p.SPDXID }))],
  };
  fs.writeFileSync(path.join(out, fileOf(v)), JSON.stringify(doc, null, 2) + '\n');
}

// The page's list: every package once, with a bit per variant that contains it.
const all = new Map();
variants.forEach((v, i) => {
  for (const p of v.packages) {
    const row = all.get(p.key) ?? { n: p.name, v: p.version, t: p.type, l: p.license ?? '', u: p.url ?? '', m: 0 };
    row.m |= 1 << i;
    all.set(p.key, row);
  }
});
const groupOf = { cargo: 'rust', apk: 'system', deb: 'system', bundled: 'bundled' };
const summary = {
  release: { version, tag, url: release.html_url, published: release.published_at, commit },
  generated,
  generator,
  run: runUrl,
  sources: [...inputs.values()],
  editions: EDITIONS,
  platforms: PLATFORMS.map(({ id, label, sub }) => ({ id, label, sub })),
  variants: variants.map((v) => ({
    edition: v.edition.id,
    platform: v.platform.id,
    file: fileOf(v),
    installer: v.installer,
    counts: v.packages.reduce((c, p) => ((c[groupOf[p.type]] = (c[groupOf[p.type]] ?? 0) + 1), c), { rust: 0, system: 0, bundled: 0 }),
  })),
  packages: [...all.values()].sort((a, b) => a.n.localeCompare(b.n, 'en', { sensitivity: 'base' }) || a.v.localeCompare(b.v, 'en', { numeric: true })),
};
fs.writeFileSync(path.join(out, 'sbom.json'), JSON.stringify(summary) + '\n');

const table = [
  '| Edition | Platform | Rust crates | System packages | Bundled | File |',
  '| --- | --- | ---: | ---: | ---: | --- |',
  ...summary.variants.map((v, i) => `| ${variants[i].edition.label} | ${variants[i].platform.label} ${variants[i].platform.sub} | ${v.counts.rust} | ${v.counts.system} | ${v.counts.bundled} | ${v.file} |`),
].join('\n');
console.log(`\nSBOM of Container Desktop ${tag} (${commit.slice(0, 7)}), ${summary.packages.length} packages in all:\n${table}`);
if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `### SBOM\n\nContainer Desktop [${tag}](${release.html_url}) at \`${commit.slice(0, 7)}\`, generated ${generated}\n\n${table}\n`);
