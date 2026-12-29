// Renders public/og.png (1200x630), the link preview of the site, from the logo and the overview screenshot.
//   node scripts/og.mjs        (needs the shots from `npm run shots`)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const logo = fs.readFileSync(path.join(root, 'public', 'logo.svg')).toString('base64');
const shot = fs.readFileSync(path.join(root, 'src', 'assets', 'shots', 'overview.webp')).toString('base64');

const html = `<!doctype html><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;background:#080c13;color:#e8edf5;font-family:Inter,"Segoe UI",system-ui,sans-serif;position:relative}
.glow{position:absolute;inset:0;background:radial-gradient(60% 70% at 15% 0%,rgba(34,211,238,.28),transparent 60%),radial-gradient(55% 70% at 100% 100%,rgba(124,92,255,.32),transparent 60%)}
.copy{position:absolute;left:72px;top:96px;width:520px}
.brand{display:flex;align-items:center;gap:16px;font-weight:600;font-size:26px;color:#aab4c4}
.brand img{width:52px;height:52px}
h1{margin-top:40px;font-size:68px;line-height:1.02;letter-spacing:-.035em;font-weight:700}
h1 span{background:linear-gradient(135deg,#22d3ee,#7c5cff);-webkit-background-clip:text;color:transparent}
p{margin-top:28px;font-size:24px;line-height:1.4;color:#8f9bb0}
.win{position:absolute;left:640px;top:120px;width:640px;border-radius:18px 0 0 18px;border:1px solid rgba(255,255,255,.14);overflow:hidden;box-shadow:0 40px 90px rgba(0,0,0,.6),0 0 120px rgba(34,211,238,.18)}
.win img{display:block;width:900px}
</style><div class="glow"></div>
<div class="copy"><div class="brand"><img src="data:image/svg+xml;base64,${logo}">Container Desktop</div>
<h1>Your containers.<br><span>Right on your desktop.</span></h1>
<p>Docker, Compose, Kubernetes and security in one window. Free and open source.</p></div>
<div class="win"><img src="data:image/webp;base64,${shot}"></div>`;

const browser = await chromium.launch({ channel: process.env.CD_BROWSER ?? 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: 'load' });
await page.screenshot({ path: path.join(root, 'public', 'og.png') });
await browser.close();
console.log('public/og.png written');
