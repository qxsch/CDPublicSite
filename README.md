# Container Desktop, the site

The public site for [Container Desktop](https://github.com/qxsch/ContainerDesktop): an [Astro](https://astro.build) landing page with a live demo of the real app UI.

## The pipeline

`.github/workflows/deploy.yml` builds and publishes everything to GitHub Pages, in this order:

1. **demo**: checks out `qxsch/ContainerDesktop` (`main` by default), compiles its UI (Leptos) to WebAssembly with `trunk build --release` and stores the result as the `demo` artifact. The build is the app's own demo mode (mock data), with the "update available" banner hidden.
2. **site**: downloads the demo into `public/demo`, runs `npm run build` and uploads `dist` as the Pages artifact. The latest release (version and download links) is read from the GitHub API at build time.
3. **deploy**: publishes the artifact to Pages (skipped on pull requests, which only build).

It runs on every push to `main`, daily at 04:17 UTC (so new app commits and releases show up without touching this repo), on pull requests (build only), by hand, and on demand from the app repo:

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

## Updating for a release

Most of it follows the latest GitHub release by itself: version, download links, the star count and the demo (rebuilt daily). The story is edited in `src/data/story.ts`; its screenshots live in `src/assets/shots` (dark theme, 1440x1000 at 2x).

The two films in `public/media` are encoded from the Hyperframes sources of the product tour and the "what's new" film.