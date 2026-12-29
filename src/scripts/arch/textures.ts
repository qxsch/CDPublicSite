import * as THREE from 'three';
import { clamp } from './util';

const cache = new Map<string, THREE.Texture>();

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  return t;
}

const css = (hex: number, a = 1) => {
  const c = new THREE.Color(hex).convertLinearToSRGB();
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`;
};

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// The lit top face of a silicon block: a soft glow, a fine grid and a crisp inner edge in the block's colour.
export function faceTex(tone: number, w: number, d: number) {
  const key = `face${tone}-${w.toFixed(1)}-${d.toFixed(1)}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const pw = clamp(Math.round(w * 90), 96, 768);
  const ph = clamp(Math.round(d * 90), 96, 768);
  const t = canvasTex(pw, ph, (c, W, H) => {
    c.clearRect(0, 0, W, H);
    const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.62);
    g.addColorStop(0, css(tone, 0.2));
    g.addColorStop(1, css(tone, 0.05));
    roundRect(c, 6, 6, W - 12, H - 12, Math.min(W, H) * 0.09);
    c.fillStyle = g;
    c.fill();
    c.save();
    c.clip();
    c.strokeStyle = css(tone, 0.07);
    c.lineWidth = 1;
    const step = Math.max(14, Math.min(W, H) / 7);
    for (let x = step; x < W; x += step) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, H);
      c.stroke();
    }
    for (let y = step; y < H; y += step) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(W, y);
      c.stroke();
    }
    c.restore();
    roundRect(c, 6, 6, W - 12, H - 12, Math.min(W, H) * 0.09);
    c.strokeStyle = css(tone, 1);
    c.lineWidth = 4;
    c.shadowColor = css(tone, 0.9);
    c.shadowBlur = 10;
    c.stroke();
  });
  cache.set(key, t);
  return t;
}

export function blobTex() {
  const hit = cache.get('blob');
  if (hit) return hit;
  const t = canvasTex(
    128,
    128,
    (c, W, H) => {
      const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
      g.addColorStop(0, 'rgba(0,0,0,0.85)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.35)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    },
    false,
  );
  cache.set('blob', t);
  return t;
}

export function glowTex() {
  const hit = cache.get('glow');
  if (hit) return hit;
  const t = canvasTex(128, 128, (c, W, H) => {
    const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  });
  cache.set('glow', t);
  return t;
}

// The glass pane of the network filter: a faint mesh, a bright frame, a few brighter "allowed" slots.
export function gateTex(tone: number) {
  return canvasTex(512, 512, (c, W, H) => {
    c.clearRect(0, 0, W, H);
    c.strokeStyle = css(tone, 0.1);
    c.lineWidth = 1;
    for (let x = 0; x <= W; x += 32) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, H);
      c.stroke();
    }
    for (let y = 0; y <= H; y += 32) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(W, y);
      c.stroke();
    }
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, css(tone, 0.0));
    g.addColorStop(1, css(tone, 0.14));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = css(tone, 0.4);
    c.lineWidth = 3;
    c.strokeRect(2, 2, W - 4, H - 4);
    c.fillStyle = css(tone, 0.8);
    for (let i = 0; i < 3; i++) c.fillRect(W * (0.2 + i * 0.3) - 26, H - 34, 52, 6);
  });
}

export function loadImage(url: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = url;
  });
}

export async function loadTexture(url: string, srgb = true) {
  const im = await loadImage(url);
  const t = new THREE.Texture(im);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}

// The laptop display: the real app screenshot on a black panel with rounded corners.
export async function screenTex(url: string) {
  const im = await loadImage(url);
  return canvasTex(2048, 1422, (c, W, H) => {
    c.fillStyle = '#05070b';
    c.fillRect(0, 0, W, H);
    roundRect(c, 0, 0, W, H, 18);
    c.clip();
    const r = Math.min(W / im.width, H / im.height);
    const w = im.width * r;
    const h = im.height * r;
    c.drawImage(im, (W - w) / 2, (H - h) / 2, w, h);
  });
}

// The app's mark, drawn light: it glows on the lid and on the chip's cover.
export async function logoTex(url: string) {
  const im = await loadImage(url);
  return canvasTex(512, 512, (c, W, H) => {
    c.clearRect(0, 0, W, H);
    c.drawImage(im, 0, 0, W, H);
  });
}
