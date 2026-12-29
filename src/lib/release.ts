// Resolved at build time so the page never ships a stale version number or a dead link.
// The client script (src/scripts/main.ts) refreshes the same data in the browser, so a new
// release shows up even between deploys.

export const REPO = 'qxsch/ContainerDesktop';
export const REPO_URL = `https://github.com/${REPO}`;
export const RELEASES_URL = `${REPO_URL}/releases/latest`;

export type Platform = 'win-x64' | 'win-arm64' | 'mac-arm64' | 'mac-x64';
export type Edition = 'full' | 'ui';
export type AssetKey = `${Platform}-${Edition}`;

export interface Release {
  version: string;
  tag: string;
  url: string;
  published: string;
  downloads: Partial<Record<AssetKey, string>>;
}

const FALLBACK: Release = {
  version: '0.21.0',
  tag: 'v0.21.0',
  url: `${REPO_URL}/releases/tag/v0.21.0`,
  published: '2026-12-24T15:30:11Z',
  downloads: {},
};

// A release is only offered once it has been public for this long, so a freshly cut one (assets still
// uploading, problems still being found) is skipped in favour of the one before it.
export const MIN_RELEASE_AGE_MS = 2 * 60 * 60 * 1000;

// Takes the GitHub "list releases" payload. Drafts and pre-releases are never offered. Picks the newest release that is at
// least MIN_RELEASE_AGE_MS old, or the newest stable one when there is nothing older, so the page never ends up without a version.
export function pickRelease(list: unknown, now: number = Date.now()): any | undefined {
  const stable = (Array.isArray(list) ? list : [])
    .filter((r) => r && !r.draft && !r.prerelease && Number.isFinite(Date.parse(r.published_at)))
    .sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at));
  return stable.find((r) => now - Date.parse(r.published_at) >= MIN_RELEASE_AGE_MS) ?? stable[0];
}

// ContainerDesktop-0.21.0-x64-full.msi, ContainerDesktop-0.21.0-macos-arm64-ui.dmg, ...
export function classifyAsset(name: string): AssetKey | undefined {
  const win = /^ContainerDesktop-[\d.]+-(x64|arm64)-(full|ui)\.msi$/i.exec(name);
  if (win) return `win-${win[1]}-${win[2]}` as AssetKey;
  const mac = /^ContainerDesktop-[\d.]+-macos-(x64|arm64)-(full|ui)\.dmg$/i.exec(name);
  if (mac) return `mac-${mac[1]}-${mac[2]}` as AssetKey;
  return undefined;
}

export function toRelease(json: any): Release {
  const downloads: Release['downloads'] = {};
  for (const a of json.assets ?? []) {
    const key = classifyAsset(a.name);
    if (key) downloads[key] = a.browser_download_url;
  }
  return {
    version: String(json.tag_name ?? '').replace(/^v/, '') || FALLBACK.version,
    tag: json.tag_name ?? FALLBACK.tag,
    url: json.html_url ?? FALLBACK.url,
    published: json.published_at ?? FALLBACK.published,
    downloads,
  };
}

export async function getRelease(): Promise<Release> {
  try {
    const headers: Record<string, string> = { Accept: 'application/vnd.github+json', 'User-Agent': 'cdpublicsite' };
    const token = process.env.GITHUB_TOKEN;
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=20`, { headers, signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(String(res.status));
    const picked = pickRelease(await res.json());
    if (!picked) throw new Error('no published release');
    return toRelease(picked);
  } catch (e) {
    console.warn(`[release] using fallback data: ${(e as Error).message}`);
    return FALLBACK;
  }
}

export function downloadUrl(r: Release, key: AssetKey): string {
  return r.downloads[key] ?? r.url;
}
