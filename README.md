# Container Desktop, the site

The public site for [Container Desktop](https://github.com/qxsch/ContainerDesktop): an [Astro](https://astro.build) landing page with a live demo of the real app UI.

## The pipeline

`.github/workflows/deploy.yml` builds and publishes everything to GitHub Pages, in this order:

1. **demo**: checks out `qxsch/ContainerDesktop` (`main` by default), compiles its UI (Leptos) to WebAssembly with `trunk build --release` and stores the result as the `demo` artifact. The build is the app's own demo mode (mock data), with the "update available" banner hidden.
2. **sbom** (in parallel with demo): generates the software bill of materials of the release the site offers with `scripts/build-sbom.mjs` and stores it as the `sbom` artifact (see [The SBOM](#the-sbom)). If it fails, the site still ships and its `/sbom` page says that the list has not been generated.
3. **site**: downloads the demo into `public/demo` and the SBOM into `public/sbom`, runs `npm run build` and uploads `dist` as the Pages artifact. The latest release (version and download links) is read from the GitHub API at build time. Pre-releases and drafts are never offered, and neither is a release that was published less than 2 hours ago (`MIN_RELEASE_AGE_MS` in `src/lib/release.ts`): the one before it is offered until it has had time to settle. The browser applies the same rule when it refreshes the version and links.
4. **deploy**: publishes the artifact to Pages (skipped on pull requests, which only build).

It runs on every push to `main`, every Saturday at 04:17 UTC (so new app commits and releases show up without touching this repo), on pull requests (build only), by hand, and on demand from the app repo:

```sh
gh workflow run deploy.yml -f app_ref=v0.30.0      # build the demo from a tag, branch or commit
gh api repos/qxsch/CDPublicSite/dispatches -f event_type=app-updated -f 'client_payload[ref]=main'
```

To rebuild the site on every push to the app's `main`, call the dispatch from a workflow in the app repo (a token with `contents: write` on this repo is needed, stored as a secret there).

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

### Custom domain

The site URL and base path come from `actions/configure-pages`, so a custom domain works without code changes. Locally, set `SITE_URL` and `SITE_BASE` (defaults: `https://qxsch.github.io` and `/CDPublicSite`).

## Develop

```sh
npm ci
npm run dev        # http://localhost:4321/CDPublicSite/
npm run build      # static output in dist/
npm run preview
```

The live demo is not committed. To get it locally, build the app UI once (needs git, Rust with the `wasm32-unknown-unknown` target and `trunk`):

```sh
npm run demo                                      # clones main into .demo-src and builds it
CD_SRC=C:\path\to\ContainerDesktop npm run demo   # reuse a checkout
CD_REF=v0.30.0 npm run demo                       # a tag or branch
```

Without it the site still builds; the demo section just has nothing to launch.

## The SBOM

The `/sbom` page (linked last in the footer) lists every package in the release the site offers, per edition and platform, with a download of the SPDX 2.3 document of each of the 8 installers. Nothing in it is written by hand: `scripts/build-sbom.mjs` generates `public/sbom` (the 8 `*.spdx.json` documents and `sbom.json`, which the page renders at build time) from the release itself:

- **Rust crates**: `Cargo.lock` at the release's tag, resolved per platform and edition with `cargo metadata`, with the licenses the crates declare. Dev-dependencies are left out.
- **System packages and bundled software** (full edition): the release's `*-sources.txt` files, with versions, licenses and source links. Bundled software without a declared license gets the one GitHub detects in its repository.
- **Checksums**: SHA-256 of every installer (the release's `.sha256` files) and of every crate (`Cargo.lock`).

The page shows when the list was refreshed and links every input, the generator and the workflow run. Which crates go into which installer is coded in `rustParts()` of the generator, from the app's release workflows and Tauri configurations: change it when the app changes how it builds.

To generate it locally (needs git, cargo, and network access to GitHub and crates.io; `GITHUB_TOKEN` raises the API rate limit):

```sh
npm run sbom                                      # the release the site offers; clones its tag into .sbom-src
CD_TAG=v0.24.1 npm run sbom                       # a given release
CD_SRC=C:\path\to\ContainerDesktop npm run sbom   # reuse a checkout of the release's tag
```

Without it the site still builds; the page then says that the list has not been generated.

## Updating for a release

Most of it follows the latest GitHub release by itself: version, download links, the star count and the demo (rebuilt weekly). The story is edited in `src/data/story.ts`; its screenshots live in `src/assets/shots` (dark theme, 1440x1000 at 2x).

The two films in `public/media` are encoded from the Hyperframes sources of the product tour and the "what's new" film. The player offers the other film when one ends, so the two play back and forth (`Films.astro` and the films block in `src/scripts/main.ts`). The offer calls the second film "What's new in 0.20.0" (`offer` in the `films` list of `Films.astro`), so change that text when the film is cut again for a later release.

## The architecture film

The "Architecture" section is a scroll-driven 3D film (Three.js): a laptop unfolds, the camera flies up to the chip and then down through the engine (UI, WSL 2, Alpine, Docker), over its two disks (a system disk that every update replaces and a btrfs data disk that stays) and into the sandboxes (WHP, NVX, OpenVMM, network filter, and the three modes). It is built to feel like one smooth drone shot, so keep camera moves slow and eased.

- The timeline is a single number `s` from 0 to `END` (1.075, in `src/data/arch.ts`) over the pinned scroll. One unit is about 780svh of scrolling, so the section height in `Architecture.astro` is 100svh plus 780svh times `END`. To add a beat, shift every later window and camera key by its length, add that length to `END` and grow the height to match. Captions, tags and the 3D scene read their windows from `src/data/arch.ts`; the camera path (`KEYS`) is in `src/scripts/arch/film.ts`, the scene in `src/scripts/arch/world.ts`.
- The marks on the rail are buttons. `chapters` in `src/data/arch.ts` gives each one two times: `at`, where it lights up, and `go`, where a click on it lands (with its words and labels showing). A click scrolls the page there, and the film follows the scroll. The marks have no hover style on purpose.
- The three.js code is a lazy chunk (about 150 kB gzip). It loads when the section is near the viewport, on every screen size, phones included. It needs a hardware-accelerated WebGL 2 context and motion not reduced; a browser with only a software renderer (a remote desktop session, a machine without a GPU) counts as having no 3D acceleration. Everyone else gets a still image and the captions as cards. `?motion=full` or `?motion=reduced` overrides the motion choice, and `?3d=on`, `?3d=off` or `?3d=auto` overrides the 3D choice (`on` forces the film even on a software renderer). Both choices are remembered per browser.
- On a tall screen (a phone upright) the picture stays centred and the words take the full width above and below it; on a short one (a phone on its side) the words get smaller and clear the nav; on narrow or short screens the labels shrink to their names. These are media queries at the end of the film CSS in `Architecture.astro`. In `film.ts` every label stays whole on the screen (it flips to the side with room, then slides in) and a label steps aside for another one it would sit on.
- The board, deck and die textures in `src/assets/arch` were generated with MAI-Image-2.7. The terminal, stacked layers and chain links above the sandbox sockets are Three.js meshes in `src/scripts/arch/cells.ts`, matching the symbols in `Sandboxes.astro`. `poster.webp` (first frame, shown while the film loads) and `still.webp` (the fallback picture) are rendered from the scene itself.
- To tune a frame, open the built site with `?motion=full&archdebug` and call `__arch.set(0.72)` in the console (0 to `END`); `__arch.set(null)` returns control to the scroll.
- To render the stills again, call `__arch.set(0)` and `__arch.set(0.72)` at 1920x1080 with the captions, tags and nav hidden, then save them as webp.