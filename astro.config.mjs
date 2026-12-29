import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Project site on GitHub Pages by default. For a custom domain build with SITE_URL=https://example.com SITE_BASE=/
const site = process.env.SITE_URL ?? 'https://qxsch.github.io';
const base = process.env.SITE_BASE ?? '/CDPublicSite';

export default defineConfig({
  site,
  base,
  integrations: [sitemap()],
  devToolbar: { enabled: false },
  build: { inlineStylesheets: 'auto' },
  vite: { build: { assetsInlineLimit: 0 } },
});
