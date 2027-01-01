// Takes the dark-theme screenshots of the real Container Desktop UI (its demo mode, mock data) that the story uses.
//
//   npm run shots                       serve public/demo (npm run demo) and shoot every page
//   npm run shots -- overview gpu       only these shots
//   CD_URL="http://127.0.0.1:1420/?edition=full" npm run shots     use a running `trunk serve` instead
//   CD_BROWSER=chrome npm run shots     the Chromium channel to launch (default: msedge)
//
// Viewport 1440x1000 at 2x (the sidebar needs about 1000 px of height), written as webp to src/assets/shots.
import { chromium } from 'playwright-core';
import sharp from 'sharp';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(root, 'src', 'assets', 'shots');
const DEMO = path.join(root, 'public', 'demo');
fs.mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

function serve(dir) {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const f = path.join(dir, p);
    if (!f.startsWith(dir) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

let server = null;
let url = process.env.CD_URL;
if (!url) {
  if (!fs.existsSync(path.join(DEMO, 'index.html'))) {
    console.error('No demo to shoot. Run `npm run demo` first, or point CD_URL at a running UI.');
    process.exit(1);
  }
  server = await serve(DEMO);
  url = `http://127.0.0.1:${server.address().port}/index.html?edition=full`;
}

const browser = await chromium.launch({ channel: process.env.CD_BROWSER ?? 'msedge', headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2 })).newPage();
page.setDefaultTimeout(15000);
await page.goto(url, { waitUntil: 'networkidle', timeout: 180000 });
await page.waitForTimeout(1500);
await page.locator('.banner.update button.icon-only').last().click().catch(() => {});
// No toasts and no "Demo data" badge in the pictures.
await page.addStyleTag({ content: '.hf-hide,.toasts,.banner.update{display:none!important}' });
await page.evaluate(() => {
  for (const el of document.querySelectorAll('span,div')) if (el.children.length === 0 && el.textContent.trim() === 'Demo data') el.classList.add('hf-hide');
});

const nav = (name) => page.locator('.sidebar button.nav-item').filter({ hasText: new RegExp('^\\s*' + name.replace(/[&]/g, '\\$&')) }).first();
const reveal = async (name) => { await nav(name).evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(250); };
const go = async (name, wait = 1200) => { await esc(); await reveal(name); await nav(name).click(); await page.waitForTimeout(wait); };
const btn = (root, name) => root.getByRole('button', { name, exact: true }).first();
const esc = async () => { await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(400); };
const snap = async (name) => {
  const png = await page.screenshot();
  await sharp(png).resize({ width: 2400 }).webp({ quality: 82, effort: 5 }).toFile(path.join(OUT, `${name}.webp`));
};
const openImage = async (ref) => {
  await go('Images', 1200);
  await page.locator('tr', { hasText: ref }).first().click({ position: { x: 120, y: 12 } });
  await page.waitForTimeout(1000);
  return page.locator('.drawer');
};

const shots = {
  async overview() { await go('Overview', 6500); await snap('overview'); },

  async gpu() {
    await go('Overview', 5000);
    await page.evaluate(() => {
      for (const el of document.querySelectorAll('main, .main, .content, .page, .view, div')) {
        if (el.scrollHeight > el.clientHeight + 40 && getComputedStyle(el).overflowY !== 'visible' && !el.closest('.sidebar')) el.scrollTop = el.scrollHeight;
      }
    });
    await page.waitForTimeout(1800);
    await snap('gpu');
  },

  async containers() {
    await go('Containers', 1500);
    const cb = (t) => page.locator('tr', { hasText: t }).first().locator('.tick').first();
    await cb('grafana/grafana').click(); await page.waitForTimeout(300);
    await cb('ghcr.io/acme/shop-web').click({ modifiers: ['Shift'] }); await page.waitForTimeout(900);
    await snap('containers');
    await cb('grafana/grafana').click().catch(() => {});
  },

  async create() {
    await go('Containers', 1200);
    await page.getByText('New container', { exact: true }).first().click(); await page.waitForTimeout(700);
    const m = page.locator('.modal').first();
    await m.locator('input').nth(0).fill('caddy:2-alpine');
    await m.locator('input').nth(1).fill('preview');
    await m.getByText('Add port', { exact: true }).click(); await page.waitForTimeout(250);
    const pr = m.locator('.row-grid.ports:not(.row-head)').first().locator('input');
    await pr.nth(1).fill('8090'); await pr.nth(2).fill('80');
    await m.getByText('Add mount', { exact: true }).click(); await page.waitForTimeout(250);
    const mr = m.locator('.row-grid.mounts:not(.row-head)').first();
    await mr.locator('select').first().selectOption('bind');
    await mr.locator('input').nth(0).fill('C:\\Users\\demo\\site');
    await mr.locator('input').nth(1).fill('/usr/share/caddy');
    await page.waitForTimeout(500); await snap('create'); await esc();
  },

  async drawer() {
    await go('Containers', 1200);
    await page.locator('tr', { hasText: 'ghcr.io/acme/shop-api' }).first().click({ position: { x: 120, y: 12 } }); await page.waitForTimeout(1500);
    const tab = (t) => page.locator('.drawer').getByText(t, { exact: true }).first();
    await tab('Logs').click(); await page.waitForTimeout(2200); await snap('drawer-logs');
    await tab('Terminal').click(); await page.waitForTimeout(900);
    await page.keyboard.type('ls -la', { delay: 30 }); await page.keyboard.press('Enter'); await page.waitForTimeout(700);
    await page.keyboard.type('uname -a', { delay: 30 }); await page.keyboard.press('Enter'); await page.waitForTimeout(1000); await snap('drawer-terminal');
    await tab('Files').click(); await page.waitForTimeout(1400); await snap('drawer-files');
    await tab('Stats').click(); await page.waitForTimeout(5000); await snap('drawer-stats');
    await esc();
  },

  async layers() {
    const d = await openImage('ghcr.io/acme/shop-api:2.4.1');
    await d.locator('.tabs button', { hasText: /^Layers/ }).click(); await page.waitForTimeout(1500);
    await snap('layers'); await esc();
  },

  async scan() {
    const d = await openImage('nginx:1.27');
    await btn(d, 'Scan').click(); await page.waitForTimeout(9000);
    await d.locator('.tabs button', { hasText: /^Vulnerabilities/ }).click(); await page.waitForTimeout(1500);
    await snap('scan'); await esc();
  },

  async images() { await go('Images', 2200); await snap('images'); },
  async security() { await go('Security', 2200); await snap('security'); },
  async volumes() { await go('Volumes', 2200); await snap('volumes'); },

  async compose() {
    await go('Compose', 1200);
    await page.locator('.compose-item', { hasText: 'shop' }).first().click(); await page.waitForTimeout(2500);
    await snap('compose');
    await page.locator('.compose-tabs').getByText('Logs', { exact: true }).first().click(); await page.waitForTimeout(3500);
    await snap('compose-logs');
  },

  async deploy() {
    await go('Compose', 1200);
    await btn(page, 'Deploy compose file').click(); await page.waitForTimeout(800);
    const m = page.locator('.deploy-dialog');
    await btn(m, 'Browse').click(); await page.waitForTimeout(800);
    await btn(m, 'Validate').click(); await page.waitForTimeout(1800);
    await snap('deploy'); await esc();
  },

  async build() {
    await go('Builds & cache', 1500);
    await btn(page, 'New build').click(); await page.waitForTimeout(800);
    const m = page.locator('.build-dialog');
    await btn(m, 'Browse').click(); await page.waitForTimeout(1400);
    await snap('build-dialog');
    await btn(m, 'Start build').click(); await page.waitForTimeout(6500);
    await snap('build'); await esc();
  },

  async topology() {
    await go('Networks', 1500);
    await snap('networks');
    const row = page.locator('tr', { hasText: 'shop_default' }).first();
    await row.hover(); await page.waitForTimeout(250);
    await row.locator('button[title="Topology"]').click(); await page.waitForTimeout(1800);
    await snap('topology'); await esc();
    await btn(page, 'Trace request').click(); await page.waitForTimeout(800);
    const t = page.locator('.network-trace');
    const sel = t.locator('select').first();
    const opt = await sel.locator('option', { hasText: 'shop-web' }).first().getAttribute('value');
    await sel.selectOption(opt);
    await t.locator('input').nth(0).fill('api'); await t.locator('input').nth(1).fill('8080');
    await btn(t, 'Run trace').click(); await page.waitForTimeout(4000);
    await snap('trace'); await esc();
  },

  async azure() {
    await go('Networks', 1500);
    const row = page.locator('tr', { hasText: 'shop_default' }).first();
    await row.hover(); await page.waitForTimeout(250);
    await row.locator('button[title^="Connect to Azure"]').click(); await page.waitForTimeout(2000);
    await snap('azure'); await esc();
  },

  async diag() { await go('Diagnostics', 1800); await snap('diagnostics'); },

  async kube() {
    await go('Kubernetes', 1500);
    const en = page.getByRole('button', { name: 'Enable Kubernetes' });
    if (await en.count()) { await en.first().click(); await page.waitForTimeout(14000); }
    await snap('kubernetes');
    await page.getByRole('button', { name: 'Graph' }).first().click(); await page.waitForTimeout(2500); await snap('kubernetes-graph');
  },

  async mcp() {
    await go('MCP', 1800); await snap('mcp');
    await btn(page, 'GitHub Copilot CLI').click().catch(() => {}); await page.waitForTimeout(400);
    await page.locator('.card', { hasText: 'Connect a client' }).locator('input').first().fill('Copilot CLI · Laptop').catch(() => {});
    await btn(page, 'Pair client').click().catch(() => {}); await page.waitForTimeout(2000); await snap('mcp-paired');
  },

  async sandboxes() {
    await go('Instances', 2000); await snap('sandboxes');
    await btn(page, 'New sandbox').click(); await page.waitForTimeout(900);
    const m = page.locator('.modal').first();
    await m.locator('input').first().fill('agent-lab');
    await m.locator('select').first().selectOption('docker');
    await m.locator('input').last().fill('C:\\src\\shop');
    await btn(m, 'Review').click(); await page.waitForTimeout(1800);
    await snap('sandbox-new'); await esc();
    await go('Profiles', 1800); await snap('profiles');
  },

  async agents() { await go('Agents', 2200); await snap('agents'); },

  async identities() {
    await go('Identities', 2200); await snap('identities');
    await page.locator('main, .main').first().evaluate((el) => {
      for (const s of [el, ...el.querySelectorAll('*')]) if (s.scrollHeight > s.clientHeight + 40 && getComputedStyle(s).overflowY !== 'visible') s.scrollTop = s.scrollHeight;
    });
    await page.waitForTimeout(900); await snap('identity-requests');
  },

  async credentials() { await go('Credentials', 2200); await snap('credentials'); },

  // The profile editor, scrolled to the network rules of shop-ci and to the calls of model-dev.
  async rules() {
    const edit = async (name, anchor) => {
      await go('Profiles', 1500);
      const row = page.locator('tr', { hasText: name }).first();
      await row.hover(); await page.waitForTimeout(250);
      await row.locator('button[title="Edit"]').click(); await page.waitForTimeout(1500);
      const body = page.locator('.modal .modal-body').first();
      await body.evaluate((el, a) => {
        const t = [...el.querySelectorAll('*')].find((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim() === a));
        el.scrollTop += t.getBoundingClientRect().top - el.getBoundingClientRect().top - 12;
      }, anchor);
      await page.waitForTimeout(900);
    };
    await edit('shop-ci', 'Unmatched traffic'); await snap('sandbox-rules'); await esc();
    await edit('model-dev', 'Calls'); await snap('sandbox-calls'); await esc();
  },
  async resources() { await go('Resources', 2200); await snap('resources'); },

  // The Overview with everything that moves removed, plus where each of those things sits (src/data/overview-live.json).
  // The hero draws the live version on top of it (src/components/LiveOverview.astro, src/scripts/metrics.ts).
  async shell() {
    await go('Overview', 5000);
    const live = await page.evaluate(() => {
      const out = { w: innerWidth, h: innerHeight, texts: [], plots: [], bars: [] };
      const R = (el) => { const b = el.getBoundingClientRect(); return { x: +b.x.toFixed(1), y: +b.y.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
      const hide = (el) => { el.style.visibility = 'hidden'; (window.__hf ??= []).push(el); };
      const text = (id, el, extra = {}) => {
        const c = getComputedStyle(el);
        out.texts.push({ id, ...R(el), t: el.textContent.trim(), fs: parseFloat(c.fontSize), fw: c.fontWeight, ls: c.letterSpacing, color: c.color, ta: c.textAlign, ...extra });
        hide(el);
      };
      const plot = (id, el, extra = {}) => { out.plots.push({ id, ...R(el), color: getComputedStyle(el).color, ...extra }); hide(el); };
      const $ = (s, r = document) => r.querySelector(s);
      const $$ = (s, r = document) => [...r.querySelectorAll(s)];

      // KPI cards 2-4 (the first one, the container count, does not move).
      $$('.kpi').slice(1).forEach((k, i) => {
        const v = $('.kpi-value', k);
        text(`kpi${i}-v`, v, { kind: 'kpi', num: v.firstChild.textContent, unit: $('small', v)?.textContent ?? '' });
        text(`kpi${i}-s`, $('.kpi-sub', k), { kind: 'sub' });
        plot(`kpi${i}-spark`, $('.kpi-spark', k), { kind: 'spark' });
      });

      // Resource usage: the plot and the value of each legend entry.
      plot('chart', $('.chart > div'), { kind: 'stack' });
      $$('.card .legend', $('.main-side')).slice(0, 1).forEach((lg) => $$('.legend-item', lg).forEach((li, i) => {
        text(`leg${i}`, $('b', li), { kind: 'leg' });
        out.texts.at(-1).sw = getComputedStyle($('.sw', li)).backgroundColor;
      }));

      // Top consumers.
      $$('.top-row').forEach((row, i) => {
        const track = $('.bar', row);
        out.bars.push({ id: `top${i}-bar`, ...R(track), color: getComputedStyle($('i', track)).backgroundColor });
        hide($('i', track));
        text(`top${i}-v`, $('.val', row), { kind: 'val' });
        text(`top${i}-n`, $('.top-usage > .faint', row), { kind: 'faint' });
      });

      // GPU 0: temperature and power, the two charts.
      const gpu = $('.gpu-device');
      text('gpu-head', $('.gpu-device-head .num', gpu), { kind: 'faint' });
      $$('.gpu-chart', gpu).forEach((g, i) => {
        text(`gpu${i}-v`, $('.gpu-chart-head .num', g), { kind: 'faint' });
        plot(`gpu${i}-plot`, $('.chart > div', g), { kind: 'area' });
      });

      // Status bar: CPU, memory, down, up.
      $$('.statusbar .stat b').slice(1).forEach((b, i) => text(`sb${i}`, b, { kind: 'sb' }));
      return out;
    });
    await snap('overview-shell');
    fs.mkdirSync(path.join(root, 'src', 'data'), { recursive: true });
    fs.writeFileSync(path.join(root, 'src', 'data', 'overview-live.json'), JSON.stringify(live, null, 1));
    await page.evaluate(() => { (window.__hf ?? []).forEach((el) => (el.style.visibility = '')); window.__hf = []; });
  },
};

for (const [name, fn] of Object.entries(shots)) {
  if (only.length && !only.includes(name)) continue;
  try { await fn(); console.log('ok', name); } catch (e) { console.error('FAILED', name, e.message.split('\n')[0]); await esc(); await esc(); }
}
await browser.close();
server?.close();
