import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { captions, tags, END } from '../../data/arch';
import { makeRig, type Key } from './rig';
import { buildWorld } from './world';
import * as tx from './textures';
import { clamp, seg, smooth } from './util';

export interface AssetUrls {
  die: string;
  board: string;
  deck: string;
  screen: string;
  logo: string;
  icons: { agent: string; jobs: string; tools: string };
}

// The flight plan. Each key is a place the drone passes at a given point of the timeline: where it is, and where it looks.
const KEYS: Key[] = [
  { s: 0.0, p: [-26, 9, 40], t: [0, 1.4, 0] },
  { s: 0.06, p: [-13, 10, 32], t: [0, 2, 0] },
  { s: 0.15, p: [-4, 11, 29], t: [0, 3.5, -2] },
  { s: 0.27, p: [4, 15, 38], t: [0, 9.5, -9] },
  { s: 0.38, p: [22, 24, 30], t: [0, 5, -2] },
  { s: 0.47, p: [10, 30, 18], t: [0, 3, 0] },
  { s: 0.55, p: [-3, 22, 15], t: [0, 5.2, -1] },
  { s: 0.63, p: [0, 31, 5], t: [0, 5.4, -1] },
  { s: 0.71, p: [-7, 20, 12.5], t: [-1.4, 7.4, -0.5] },
  // The engine keeps its framing until it has folded; then the camera comes down in front of it and glides along the pair, system disk to data disk.
  { s: 0.76, p: [-1.3, 18.85, 12.95], t: [0.8, 8.2, -1.1] },
  { s: 0.8, p: [-3.4, 14.5, 13.5], t: [-0.1, 6.35, 1.8], fov: 28 },
  { s: 0.845, p: [1.0, 14.0, 13.9], t: [0.5, 6.2, 1.9], fov: 28 },
  { s: 0.875, p: [2, 18.5, 12.5], t: [2, 8.5, -1.5] },
  { s: 0.91, p: [10.5, 16, 7], t: [5, 9.2, -2.8] },
  { s: 0.95, p: [5.9, 13.9, 4.8], t: [3.8, 12.2, -2.4], fov: 26 },
  { s: 0.99, p: [6.3, 13.9, 4.8], t: [5, 12.2, -2.4], fov: 26 },
  { s: 1.03, p: [7.3, 13.9, 4.8], t: [6.2, 12.2, -2.4], fov: 26 },
  { s: END, p: [-3, 28, 20], t: [0.5, 6.5, -2.5], fov: 30 },
];

function studioEnv(renderer: THREE.WebGLRenderer) {
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.BoxGeometry(80, 40, 80), new THREE.MeshBasicMaterial({ color: 0x03050a, side: THREE.BackSide })));
  const panel = (w: number, h: number, color: number, k: number, pos: [number, number, number], look: [number, number, number]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(...look);
    env.add(m);
  };
  panel(34, 22, 0xffffff, 5, [0, 18, 2], [0, 0, 0]);
  panel(6, 28, 0x22d3ee, 4, [-30, 6, 0], [0, 4, 0]);
  panel(6, 28, 0x7c5cff, 3.2, [30, 6, 0], [0, 4, 0]);
  panel(26, 6, 0xf472b6, 0.7, [0, 8, -34], [0, 4, 0]);
  panel(20, 8, 0xffffff, 0.8, [0, 6, 34], [0, 4, 0]);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(env, 0.035);
  pm.dispose();
  return rt.texture;
}

export async function startFilm(root: HTMLElement, urls: AssetUrls) {
  const host = root.querySelector<HTMLElement>('[data-host]')!;
  const stage = root.querySelector<HTMLElement>('[data-stage]')!;
  const debug = /[?&]archdebug\b/.test(location.search);

  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: debug });
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.setClearColor(0x05070c, 1);
  host.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05070c);
  scene.fog = new THREE.Fog(0x05070c, 70, 190);
  scene.environment = studioEnv(renderer);
  scene.environmentIntensity = 0.9;

  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);

  const [die, board, deck, screen, logo, agent, jobs, tools] = await Promise.all([
    tx.loadTexture(urls.die),
    tx.loadTexture(urls.board),
    tx.loadTexture(urls.deck),
    tx.screenTex(urls.screen),
    tx.logoTex(urls.logo),
    tx.loadTexture(urls.icons.agent),
    tx.loadTexture(urls.icons.jobs),
    tx.loadTexture(urls.icons.tools),
  ]);
  const world = buildWorld({ die, board, deck, screen, logo, icons: { agent, jobs, tools } });
  scene.add(world.root);

  const key = new THREE.DirectionalLight(0xe8f0ff, 2.4);
  key.position.set(18, 40, 22);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  Object.assign(key.shadow.camera, { left: -28, right: 28, top: 28, bottom: -28, near: 5, far: 110 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.03;
  key.shadow.radius = 3;
  scene.add(key);
  const rimC = new THREE.PointLight(0x22d3ee, 900, 0, 2);
  rimC.position.set(-30, 16, -22);
  const rimV = new THREE.PointLight(0x7c5cff, 900, 0, 2);
  rimV.position.set(30, 14, -26);
  const screenLight = new THREE.PointLight(0x9bd8ff, 0, 0, 2);
  screenLight.position.set(0, 12, 14);
  const chipLight = new THREE.PointLight(0x8aa9ff, 0, 0, 2);
  chipLight.position.set(0, 17, 8);
  scene.add(rimC, rimV, screenLight, chipLight);

  const size = new THREE.Vector2();
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.5, 0.7, 0.92);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const resize = () => {
    const w = Math.max(2, stage.clientWidth);
    const h = Math.max(2, stage.clientHeight);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.getSize(size);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(stage);

  const rig = makeRig(KEYS);
  const tagEls = Array.from(root.querySelectorAll<HTMLElement>('[data-tag]')).map((el) => {
    const def = tags.find((t) => t.id === el.dataset.tag)!;
    return { el, def, pill: el.querySelector<HTMLElement>('.pill')!, pw: 0, ph: 0, side: def.side ?? 'r', nx: 0, ny: 0 };
  });
  const capEls = Array.from(root.querySelectorAll<HTMLElement>('[data-cap]'));
  const chapEls = Array.from(root.querySelectorAll<HTMLElement>('[data-chap]'));
  let chapNow = -2;
  const v = new THREE.Vector3();

  const progress = () => {
    // The chapter marks in architecture.ts scroll to the reverse of this. The pin is 100svh, which holds still when a phone's
    // address bar slides away, so its height (and not innerHeight) is what the scroll travel is measured against.
    const r = root.getBoundingClientRect();
    const travel = r.height - stage.clientHeight;
    return travel > 1 ? clamp(-r.top / travel) * END : 0;
  };

  let sm = progress();
  let override: number | null = null;
  let raf = 0;
  let last = 0;
  let slow = 0;
  let first = true;
  let lastW = 0;

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const time = now / 1000;
    const target = override ?? progress();
    sm = override !== null ? override : Math.abs(target - sm) < 1e-4 ? target : sm + (target - sm) * (1 - Math.exp(-dt * 3.4));

    world.update(sm, time);
    screenLight.intensity = 420 * world.screenLightK(sm);
    chipLight.intensity = 800 * world.chipLightK(sm);
    rig.at(sm, camera, time, override !== null ? 0 : 1, Math.max(1, 1.6 / camera.aspect));
    // From the first caption on, the picture sits a little right of centre, so the words have the left third to themselves.
    // During the three close-ups there is no text, so the picture comes back to the middle. On a tall screen the words sit above and below the picture instead, so it stays centred.
    const shift = 0.075 * seg(camera.aspect, 0.9, 1.3) * seg(sm, 0.1, 0.17) * (1 - seg(sm, 0.91, 0.935) * (1 - seg(sm, 1.04, 1.06)));
    if (shift > 1e-4) {
      const fw = stage.clientWidth;
      const fh = stage.clientHeight;
      camera.setViewOffset(fw, fh, -fw * shift, 0, fw, fh);
    } else camera.clearViewOffset();
    composer.render();

    // captions, tags and the progress bar follow the same timeline
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (w !== lastW) {
      lastW = w;
      for (const t of tagEls) t.pw = t.ph = 0;
    }
    scene.updateMatrixWorld();
    const shown: { t: (typeof tagEls)[number]; k: number; x0: number; x: number; y0: number; y: number }[] = [];
    for (const t of tagEls) {
      const d = t.def;
      const a = world.anchor(d.id);
      const k = seg(sm, d.from, d.from + 0.012) * (1 - seg(sm, d.to - 0.012, d.to));
      if (!a || k < 0.01) {
        t.el.style.visibility = 'hidden';
        continue;
      }
      a.getWorldPosition(v);
      v.project(camera);
      if (v.z > 1) {
        t.el.style.visibility = 'hidden';
        continue;
      }
      const px = (v.x * 0.5 + 0.5) * w;
      const py = (-v.y * 0.5 + 0.5) * h;
      if (!t.pw) {
        t.pw = t.pill.offsetWidth;
        t.ph = t.pill.offsetHeight;
      }
      // The label sits beside its dot. If that would run it off the screen it goes to the other side, and it slides back in far enough to show whole.
      const left = (s: 'l' | 'r') => (s === 'r' ? px + 26 : px - 26 - t.pw);
      const spill = (s: 'l' | 'r') => Math.max(0, 8 - left(s)) + Math.max(0, left(s) + t.pw - (w - 8));
      let side = d.side ?? 'r';
      const other = side === 'r' ? 'l' : 'r';
      if (spill(other) < spill(side)) side = other;
      if (side !== t.side) {
        t.side = side;
        t.el.classList.toggle('l', side === 'l');
        t.el.classList.toggle('r', side === 'r');
      }
      const x0 = left(side);
      shown.push({ t, k, x0, x: Math.max(8, Math.min(x0, w - 8 - t.pw)), y0: py - 18, y: py - 18 });
      t.el.style.visibility = 'visible';
      t.el.style.opacity = k.toFixed(3);
      t.el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    }
    // Two labels never pile up: the lower one steps aside, by as much as the upper one is showing and as much as they overlap, so nothing jumps.
    shown.sort((p, q) => p.y0 - q.y0);
    shown.forEach((b, i) => {
      for (let j = 0; j < i; j++) {
        const a = shown[j];
        const ox = Math.min(a.x + a.t.pw, b.x + b.t.pw) - Math.max(a.x, b.x) + 4;
        const oy = a.y + a.t.ph + 4 - b.y;
        if (ox > 0 && oy > 0) b.y += oy * smooth(clamp(ox / 10)) * a.k;
      }
      const nx = Math.round(b.x - b.x0);
      const ny = Math.round(b.y - b.y0);
      if (nx !== b.t.nx || ny !== b.t.ny) {
        b.t.nx = nx;
        b.t.ny = ny;
        b.t.pill.style.transform = nx || ny ? `translate(${nx}px, ${ny}px)` : '';
      }
    });
    let capk = 0;
    captions.forEach((c, i) => {
      const k = seg(sm, c.from, c.from + 0.025) * (1 - seg(sm, c.to - 0.025, c.to));
      const el = capEls[i];
      if (!el) return;
      if (c.place !== 'center') capk = Math.max(capk, k);
      el.style.setProperty('--k', k.toFixed(3));
      el.style.visibility = k < 0.005 ? 'hidden' : 'visible';
    });
    root.style.setProperty('--capk', capk.toFixed(3));
    root.style.setProperty('--arch-s', (sm / END).toFixed(4));
    let cur = -1;
    chapEls.forEach((el, i) => {
      const lit = sm >= Number(el.dataset.at) - 0.001;
      el.classList.toggle('on', lit);
      if (lit) cur = i;
    });
    if (cur !== chapNow) {
      chapNow = cur;
      chapEls.forEach((el, i) => (i === cur ? el.setAttribute('aria-current', 'step') : el.removeAttribute('aria-current')));
    }

    if (first) {
      first = false;
      root.classList.add('ready');
    }

    // Keep it smooth on modest GPUs: step the resolution down when frames run long.
    slow = slow * 0.95 + dt * 0.05;
    if (slow > 0.034 && dpr > 1) {
      dpr = Math.max(1, dpr - 0.25);
      slow = 0.02;
      resize();
    }
  };

  const api = {
    start() {
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
    },
    set(s: number | null) {
      override = s;
      if (!raf) frame(performance.now());
    },
    scene,
    camera,
  };
  if (debug) (window as unknown as { __arch: typeof api }).__arch = api;
  return api;
}
