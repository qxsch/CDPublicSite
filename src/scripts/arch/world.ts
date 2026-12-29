import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { T } from '../../data/arch';
import { clamp, easeInOut, easeOut, lerp, smooth, win } from './util';
import * as tx from './textures';

export interface Assets {
  die: THREE.Texture;
  board: THREE.Texture;
  deck: THREE.Texture;
  screen: THREE.Texture;
  logo: THREE.Texture;
  icons: { agent: THREE.Texture; jobs: THREE.Texture; tools: THREE.Texture };
}

const C = {
  ui: 0x5fd2ff,
  wsl: 0xa99cff,
  alpine: 0x4ad8c8,
  docker: 0x3da9fc,
  disk1: 0xffb454,
  disk2: 0xffd27a,
  whp: 0x8fa3c7,
  nvx: 0xc084fc,
  vmm: 0xff8fa3,
  filter: 0x4aeeb2,
  agent: 0xf472b6,
  jobs: 0x34d399,
  tools: 0x8b6cff,
};

const deg = THREE.MathUtils.degToRad;
const hump = (t: number) => Math.sin(Math.PI * clamp(t));

interface Fade {
  mat: THREE.Material;
  base: number;
}

function applyFade(list: Fade[], a: number) {
  for (const f of list) {
    f.mat.opacity = f.base * a;
    f.mat.depthWrite = a > 0.6 && f.base >= 0.99;
  }
}

const vert = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const frag = /* glsl */ `
uniform vec3 uColor; uniform float uReveal, uTime, uAlpha, uLen; varying vec2 vUv;
void main(){
  float d = vUv.x;
  float vis = 1.0 - smoothstep(uReveal - 0.03, uReveal, d);
  float ph = fract((d * uLen - uTime * 2.2) / 4.0);
  float pulse = pow(ph, 9.0);
  float head = exp(-abs(d - uReveal) * 34.0) * step(uReveal, 0.995);
  vec3 c = uColor * (0.5 + 2.6 * pulse + 2.2 * head);
  gl_FragColor = vec4(c, vis * uAlpha);
}
`;

function roundedPath(pts: THREE.Vector3[], r: number) {
  const out: THREE.Vector3[] = [pts[0].clone()];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const d1 = b.clone().sub(a);
    const d2 = c.clone().sub(b);
    const r1 = Math.min(r, d1.length() / 2);
    const r2 = Math.min(r, d2.length() / 2);
    const p1 = b.clone().addScaledVector(d1.normalize(), -r1);
    const p2 = b.clone().addScaledVector(d2.normalize(), r2);
    out.push(...new THREE.QuadraticBezierCurve3(p1, b, p2).getPoints(8));
  }
  out.push(pts[pts.length - 1].clone());
  return out;
}

export function buildWorld(a: Assets) {
  const root = new THREE.Group();
  const shell: Fade[] = [];
  const lidFades: Fade[] = [];
  const deckFades: Fade[] = [];
  const anchors = new Map<string, THREE.Object3D>();
  const lights: { l: THREE.PointLight; base: number; f: (s: number) => number }[] = [];

  const aluMat = (list: Fade[], color = 0x16191f, rough = 0.34) => {
    const m = new THREE.MeshPhysicalMaterial({ color, metalness: 1, roughness: rough, clearcoat: 0.2, clearcoatRoughness: 0.35, envMapIntensity: 1.15, transparent: true });
    list.push({ mat: m, base: 1 });
    shell.push({ mat: m, base: 1 });
    return m;
  };
  const shadow = (m: THREE.Mesh, cast = true, recv = true) => {
    m.castShadow = cast;
    m.receiveShadow = recv;
    return m;
  };

  // ---------- studio floor ----------
  const floor = new THREE.Mesh(new THREE.CircleGeometry(180, 96), new THREE.MeshStandardMaterial({ color: 0x06080d, roughness: 0.42, metalness: 0.5, envMapIntensity: 0.22 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  root.add(floor);

  // ---------- laptop ----------
  const W = 30;
  const D = 21;
  const laptop = new THREE.Group();
  root.add(laptop);

  const bottom = shadow(new THREE.Mesh(new RoundedBoxGeometry(W, 0.45, D, 3, 0.2), aluMat(deckFades)));
  bottom.position.y = 0.225;
  laptop.add(bottom);

  const deck = new THREE.Group();
  laptop.add(deck);
  const deckBody = shadow(new THREE.Mesh(new RoundedBoxGeometry(W, 1, D, 3, 0.22), aluMat(deckFades)));
  deck.add(deckBody);
  const keysMat = new THREE.MeshStandardMaterial({ map: a.deck, roughness: 0.55, metalness: 0.25, emissive: 0xffffff, emissiveMap: a.deck, emissiveIntensity: 0.55, transparent: true });
  deckFades.push({ mat: keysMat, base: 1 });
  shell.push({ mat: keysMat, base: 1 });
  const keys = new THREE.Mesh(new THREE.PlaneGeometry(29.3, 19.53), keysMat);
  keys.rotation.x = -Math.PI / 2;
  keys.position.y = 0.503;
  keys.receiveShadow = true;
  deck.add(keys);
  deck.position.y = 0.95;

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 1.82, -10.5);
  laptop.add(lidPivot);
  const lidBody = shadow(new THREE.Mesh(new RoundedBoxGeometry(W, 0.7, D, 3, 0.26), aluMat(lidFades)));
  lidBody.position.z = 10.5;
  lidPivot.add(lidBody);

  const bezelMat = new THREE.MeshBasicMaterial({ color: 0x020305, transparent: true, toneMapped: false });
  lidFades.push({ mat: bezelMat, base: 1 });
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(29.4, 20.4), bezelMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, -0.352, 10.5);
  lidPivot.add(bezel);

  const screenMat = new THREE.MeshBasicMaterial({ map: a.screen, color: 0x000000, toneMapped: false, transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  lidFades.push({ mat: screenMat, base: 1 });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(28.4, 19.72), screenMat);
  screen.rotation.x = Math.PI / 2;
  screen.position.set(0, -0.376, 10.5);
  lidPivot.add(screen);

  const lidLogoMat = new THREE.MeshBasicMaterial({ map: a.logo, transparent: true, toneMapped: false, color: new THREE.Color(1.25, 1.25, 1.25) });
  lidFades.push({ mat: lidLogoMat, base: 1 });
  const lidLogo = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), lidLogoMat);
  lidLogo.rotation.x = -Math.PI / 2;
  lidLogo.position.set(0, 0.354, 10.5);
  lidPivot.add(lidLogo);

  const hingeMat = aluMat(lidFades, 0x0d0f13, 0.45);
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 25, 28), hingeMat);
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, 1.62, -10.45);
  laptop.add(hinge);

  // ---------- logic board ----------
  const board = new THREE.Group();
  board.position.y = 0.45;
  laptop.add(board);
  const boardBody = shadow(new THREE.Mesh(new RoundedBoxGeometry(28.6, 0.16, 16.1, 2, 0.06), new THREE.MeshStandardMaterial({ color: 0x07090d, roughness: 0.6, metalness: 0.3 })));
  boardBody.position.y = 0.08;
  board.add(boardBody);
  const boardTopMat = new THREE.MeshStandardMaterial({ map: a.board, roughness: 0.5, metalness: 0.4, emissive: 0xffffff, emissiveMap: a.board, emissiveIntensity: 0.2 });
  const boardTop = new THREE.Mesh(new THREE.PlaneGeometry(28.4, 15.97), boardTopMat);
  boardTop.rotation.x = -Math.PI / 2;
  boardTop.position.y = 0.163;
  boardTop.receiveShadow = true;
  board.add(boardTop);

  // ---------- the chip ----------
  const chip = new THREE.Group();
  chip.position.set(0, 0.61, 0);
  chip.scale.setScalar(0.4);
  laptop.add(chip);

  const subMat = new THREE.MeshPhysicalMaterial({ color: 0x0a1020, metalness: 0.6, roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 1 });
  const substrate = shadow(new THREE.Mesh(new RoundedBoxGeometry(17.6, 0.3, 15.7, 3, 0.14), subMat));
  substrate.position.y = 0.15;
  chip.add(substrate);

  const die = new THREE.Group();
  die.position.set(0, 0.3, -1);
  chip.add(die);
  const dieBody = shadow(new THREE.Mesh(new RoundedBoxGeometry(16, 0.2, 9, 2, 0.06), new THREE.MeshStandardMaterial({ color: 0x050810, roughness: 0.4, metalness: 0.7 })));
  dieBody.position.y = 0.1;
  die.add(dieBody);
  const dieTopMat = new THREE.MeshStandardMaterial({ map: a.die, color: 0x9aa4b8, roughness: 0.7, metalness: 0.15, envMapIntensity: 0.25, emissive: 0xffffff, emissiveMap: a.die, emissiveIntensity: 0.05 });
  const dieTop = new THREE.Mesh(new THREE.PlaneGeometry(15.92, 8.96), dieTopMat);
  dieTop.rotation.x = -Math.PI / 2;
  dieTop.position.y = 0.203;
  dieTop.receiveShadow = true;
  die.add(dieTop);

  const ihs = new THREE.Group();
  ihs.position.set(0, 0.52, -1);
  chip.add(ihs);
  const ihsMat = new THREE.MeshPhysicalMaterial({ color: 0x7d8594, metalness: 1, roughness: 0.34, clearcoat: 0.25, clearcoatRoughness: 0.35, envMapIntensity: 1.0, transparent: true });
  const ihsBody = shadow(new THREE.Mesh(new RoundedBoxGeometry(16.6, 0.34, 9.6, 3, 0.16), ihsMat));
  ihsBody.position.y = 0.17;
  ihs.add(ihsBody);
  const ihsLogoMat = new THREE.MeshBasicMaterial({ map: a.logo, transparent: true, toneMapped: false, color: new THREE.Color(1.2, 1.2, 1.2) });
  const ihsLogo = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), ihsLogoMat);
  ihsLogo.rotation.x = -Math.PI / 2;
  ihsLogo.position.y = 0.345;
  ihs.add(ihsLogo);

  // ---------- die floorplan: helpers ----------
  const Y = 0.2; // the die's top face, in die space
  const DISK_Z = 3.35; // the disks' centre, in die space: WSL 2 ends at 1.7 and the die at 4.5

  function slab(w: number, h: number, d: number, tone: number, o: { face?: boolean; r?: number } = {}) {
    const g = new THREE.Group();
    const body = shadow(
      new THREE.Mesh(
        new RoundedBoxGeometry(w, h, d, 3, o.r ?? 0.1),
        new THREE.MeshPhysicalMaterial({ color: new THREE.Color(tone).multiplyScalar(0.07), metalness: 0.85, roughness: 0.3, clearcoat: 0.9, clearcoatRoughness: 0.16, envMapIntensity: 0.8 }),
      ),
    );
    body.position.y = h / 2;
    g.add(body);
    let face: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | undefined;
    if (o.face !== false) {
      face = new THREE.Mesh(
        new THREE.PlaneGeometry(w - 0.12, d - 0.12),
        new THREE.MeshBasicMaterial({ map: tx.faceTex(tone, w, d), transparent: true, toneMapped: false, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
      );
      face.rotation.x = -Math.PI / 2;
      face.position.y = h + 0.003;
      g.add(face);
    }
    return { g, face, body, h };
  }
  const anchor = (id: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    anchors.set(id, o);
  };

  const blocks: { g: THREE.Object3D; face?: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; i: number }[] = [];
  const addBlock = (g: THREE.Object3D, face: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | undefined) => blocks.push({ g, face, i: blocks.length });

  // ---------- UI window ----------
  const ui = new THREE.Group();
  ui.position.set(-6.1, Y, -0.2);
  die.add(ui);
  const uiPad = slab(3.7, 0.06, 2.6, C.ui);
  ui.add(uiPad.g);
  const uiCard = shadow(
    new THREE.Mesh(new RoundedBoxGeometry(3.2, 0.08, 2.08, 2, 0.04), new THREE.MeshPhysicalMaterial({ color: 0x0a0f18, metalness: 0.9, roughness: 0.22, clearcoat: 1, envMapIntensity: 1.2 })),
  );
  uiCard.position.y = 0.5;
  ui.add(uiCard);
  const uiScreen = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.9), new THREE.MeshBasicMaterial({ map: a.screen, toneMapped: false }));
  uiScreen.rotation.x = -Math.PI / 2;
  uiScreen.position.y = 0.545;
  ui.add(uiScreen);
  addBlock(ui, uiPad.face);
  anchor('ui', ui, -1.6, 0.55, 0);

  // ---------- engine: UI -> WSL 2 -> Alpine -> Docker, two disks ----------
  const eng = new THREE.Group();
  eng.position.set(-0.5, Y, -0.3);
  die.add(eng);
  const wsl = slab(5.6, 0.22, 4.0, C.wsl);
  const alpine = slab(4.6, 0.22, 3.2, C.alpine);
  const docker = slab(3.6, 0.22, 2.4, C.docker);
  eng.add(wsl.g, alpine.g, docker.g);
  const cont = new THREE.Group();
  eng.add(cont);
  const contMat = new THREE.MeshPhysicalMaterial({ color: 0x0a2236, metalness: 0.6, roughness: 0.22, clearcoat: 1, emissive: C.docker, emissiveIntensity: 0.18, envMapIntensity: 1.0 });
  for (let i = 0; i < 6; i++) {
    const m = shadow(new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.46, 0.62, 3, 0.08), contMat));
    m.position.set(-1.1 + (i % 3) * 1.1, 0.23, i < 3 ? -0.55 : 0.55);
    cont.add(m);
  }
  const engLayers = [
    { g: alpine.g, base: 0.22, dy: 1.9 },
    { g: docker.g, base: 0.44, dy: 3.8 },
    { g: cont, base: 0.66, dy: 5.4 },
  ];
  const guideMat = new THREE.LineBasicMaterial({ color: 0xcfd8ea, transparent: true, opacity: 0 });
  const engGuide = new THREE.LineSegments(new THREE.BufferGeometry(), guideMat);
  const guideCorners = (hw: number, hd: number) => [
    [-hw, -hd],
    [hw, -hd],
    [hw, hd],
    [-hw, hd],
  ];
  const engGuidePos = new Float32Array(4 * 2 * 3);
  engGuide.geometry.setAttribute('position', new THREE.BufferAttribute(engGuidePos, 3));
  eng.add(engGuide);
  addBlock(eng, wsl.face);
  anchor('wsl', wsl.g, 2.8, 0.22, 0.9);
  anchor('alpine', alpine.g, 2.3, 0.22, 0.45);
  anchor('docker', docker.g, 1.8, 0.22, 0);

  // The two disks sit on the die right in front of WSL 2, so they are in the picture whenever the engine is.
  const disks = new THREE.Group();
  disks.position.set(0, Y, DISK_Z);
  die.add(disks);
  const diskDefs = [
    { x: -2.0, tone: C.disk1, fill: 1.0, id: 'disk1' },
    { x: 1.2, tone: C.disk2, fill: 0.55, id: 'disk2' },
  ];
  const diskBlocks: THREE.Object3D[] = [];
  const diskFills: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  const diskFaces: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>[] = [];
  for (const d of diskDefs) {
    const s = slab(2.6, 0.3, 1.3, d.tone);
    s.g.position.x = d.x;
    const track = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.12), new THREE.MeshBasicMaterial({ color: 0x05070b, transparent: true, opacity: 0.85 }));
    track.rotation.x = -Math.PI / 2;
    track.position.set(0, 0.318, 0.34);
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(2.0 * d.fill, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(d.tone).multiplyScalar(2.4), toneMapped: false }));
    fill.rotation.x = -Math.PI / 2;
    fill.position.set(-1.0 + d.fill, 0.32, 0.34);
    s.g.add(track, fill);
    disks.add(s.g);
    diskBlocks.push(s.g);
    diskFills.push(fill);
    diskFaces.push(s.face!);
    anchor(d.id, s.g, d.id === 'disk1' ? -1.3 : 1.3, 0.3, 0);
  }

  // ---------- sandboxes: cdsbx -> NVX + OpenVMM on WHP -> micro-VMs -> network filter ----------
  const sbx = new THREE.Group();
  sbx.position.set(5.0, Y, -1.3);
  die.add(sbx);
  const whp = slab(4.4, 0.22, 3.4, C.whp);
  const nvx = slab(4.0, 0.22, 3.0, C.nvx);
  const vmm = slab(3.6, 0.22, 2.6, C.vmm);
  sbx.add(whp.g, nvx.g, vmm.g);
  addBlock(sbx, whp.face);
  anchor('whp', whp.g, -2.2, 0.22, 0.3);
  anchor('nvx', nvx.g, -2.0, 0.22, 0);
  anchor('vmm', vmm.g, -1.8, 0.22, -0.3);

  const cellDefs = [
    { x: -1.3, tone: C.agent, icon: a.icons.agent, id: 'cell1' },
    { x: 0, tone: C.jobs, icon: a.icons.jobs, id: 'cell2' },
    { x: 1.3, tone: C.tools, icon: a.icons.tools, id: 'cell3' },
  ];
  const cells = cellDefs.map((d, i) => {
    const g = new THREE.Group();
    g.position.x = d.x;
    const base = slab(1.06, 0.07, 1.06, d.tone, { r: 0.04 });
    g.add(base.g);
    const glass = new THREE.Mesh(
      new RoundedBoxGeometry(1.0, 1.3, 1.0, 4, 0.16),
      new THREE.MeshPhysicalMaterial({ color: new THREE.Color(d.tone).multiplyScalar(0.25), metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 2.0, transparent: true, opacity: 0.2, depthWrite: false }),
    );
    glass.position.y = 0.72;
    g.add(glass);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: d.icon, transparent: true, toneMapped: false, depthWrite: false }));
    sprite.scale.setScalar(0.98);
    sprite.position.y = 0.72;
    g.add(sprite);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx.glowTex(), color: d.tone, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    halo.scale.setScalar(1.8);
    halo.position.y = 0.72;
    g.add(halo);
    const light = new THREE.PointLight(d.tone, 0, 6, 2);
    light.position.y = 0.9;
    g.add(light);
    lights.push({ l: light, base: 9, f: (s) => smooth(win(s, T.sbx)) });
    anchor(d.id, g, 0.55, 1.5, 0);
    sbx.add(g);
    return { g, sprite, halo, glass, base, i, tone: d.tone };
  });
  const sbxLayers = [
    { g: nvx.g, base: 0.22, dy: 1.8 },
    { g: vmm.g, base: 0.44, dy: 3.6 },
  ];
  const sbxGuide = new THREE.LineSegments(new THREE.BufferGeometry(), guideMat.clone());
  const sbxGuidePos = new Float32Array(4 * 2 * 3);
  sbxGuide.geometry.setAttribute('position', new THREE.BufferAttribute(sbxGuidePos, 3));
  sbx.add(sbxGuide);

  // network filter: a glass pane behind the micro-VMs
  const GZ = -4.5;
  const gateMat = new THREE.MeshBasicMaterial({ map: tx.gateTex(C.filter), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const gate = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 7.2), gateMat);
  gate.position.set(5.0, Y + 3.8, GZ);
  die.add(gate);
  const gateRail = slab(5.8, 0.1, 0.3, C.filter, { face: false, r: 0.04 });
  gateRail.g.position.set(5.0, Y, GZ);
  (gateRail.body.material as THREE.MeshPhysicalMaterial).emissive = new THREE.Color(C.filter);
  (gateRail.body.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.7;
  die.add(gateRail.g);
  const scan = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color(C.filter).multiplyScalar(2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  scan.position.set(5.0, Y + 1, GZ + 0.01);
  die.add(scan);
  anchor('filter', die, 7.9, Y + 7.4, GZ);

  // packets: allowed ones pass the pane, blocked ones burst against it
  const PKT = 14;
  const pkt = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), PKT);
  const pkColor = new THREE.Color();
  for (let i = 0; i < PKT; i++) {
    pkt.setColorAt(i, pkColor.set(i % 4 === 0 ? 0xff5c8a : C.filter).multiplyScalar(1.8));
  }
  pkt.frustumCulled = false;
  die.add(pkt);
  const dummy = new THREE.Object3D();

  // ---------- traces ----------
  interface Trace {
    mat: THREE.ShaderMaterial;
    win: readonly [number, number];
  }
  const traces: Trace[] = [];
  const addTrace = (pts: [number, number, number][], color: number, w: readonly [number, number], parent: THREE.Object3D = die) => {
    const path = roundedPath(
      pts.map((p) => new THREE.Vector3(...p)),
      0.45,
    );
    const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, Math.max(40, path.length * 3), 0.045, 6, false);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uReveal: { value: 0 }, uTime: { value: 0 }, uAlpha: { value: 1 }, uLen: { value: curve.getLength() } },
      vertexShader: vert,
      fragmentShader: frag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    parent.add(m);
    traces.push({ mat, win: w });
  };
  const ty = Y + 0.09;
  addTrace(
    [
      [-4.5, ty, -0.2],
      [-3.3, ty, -0.2],
    ],
    C.ui,
    [0.6, 0.64],
  );
  addTrace(
    [
      [-6.1, ty, -1.45],
      [-6.1, ty, -3.5],
      [5.0, ty, -3.5],
      [5.0, ty, -2.95],
    ],
    C.nvx,
    [0.63, 0.69],
  );
  for (const [x, c] of [
    [-2.0, C.disk1],
    [1.2, C.disk2],
  ] as [number, number][]) {
    addTrace(
      [
        [x, ty, 1.7],
        [x, ty, DISK_Z - 0.65],
      ],
      c,
      [0.62, 0.68],
    );
  }

  // ---------- state ----------
  const setGuides = (line: THREE.LineSegments, pos: Float32Array, hw: number, hd: number, y0: number, y1: number, op: number) => {
    const cs = guideCorners(hw, hd);
    for (let i = 0; i < 4; i++) {
      pos.set([cs[i][0], y0, cs[i][1], cs[i][0], y1, cs[i][1]], i * 6);
    }
    (line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (line.material as THREE.LineBasicMaterial).opacity = op;
    line.visible = op > 0.01;
  };

  const faceGlow: { face: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; k: number }[] = [];
  for (const b of blocks) if (b.face) faceGlow.push({ face: b.face, k: 1 });

  function update(s: number, time: number) {
    // The lid opens and the display wakes up.
    const lid = easeInOut(win(s, T.lid));
    lidPivot.rotation.x = -lid * deg(108);
    const scr = smooth(win(s, T.screen));
    screenMat.color.setScalar(scr);
    lidLogoMat.color.setScalar(1.15 + Math.sin(time * 1.2) * 0.12);

    // The keyboard deck lifts off; the lid and the deck dissolve.
    const dk = easeInOut(win(s, T.deck));
    deck.position.set(0, 0.95 + dk * 13, -dk * 3.5);
    deck.rotation.x = -dk * 0.1;
    const dFade = 1 - smooth(win(s, T.deckFade));
    applyFade(deckFades, dFade);
    deck.visible = dFade > 0.01;
    bottom.visible = dFade > 0.01;
    const lFade = 1 - smooth(win(s, T.lidFade));
    applyFade(lidFades, lFade);
    lidPivot.visible = lFade > 0.01;
    hinge.visible = lFade > 0.01;

    // The chip leaves its socket and grows into the hero.
    const co = easeInOut(win(s, T.chipOut));
    chip.visible = s >= T.deck[0] + 0.01;
    chip.position.y = lerp(0.61, 5.0, co);
    chip.scale.setScalar(lerp(0.4, 1, co));
    boardTopMat.emissiveIntensity = lerp(0.2, 0.07, co);

    const ih = easeInOut(win(s, T.ihs));
    ihs.position.set(ih * 13, 0.52 + ih * 3.2, -1 - ih * 2);
    ihs.rotation.y = ih * 0.55;
    const iFade = 1 - smooth(win(s, [0.51, 0.55]));
    ihsMat.opacity = iFade;
    ihsLogoMat.opacity = iFade;
    ihs.visible = iFade > 0.01;

    const pw = smooth(win(s, T.power));
    dieTopMat.emissiveIntensity = lerp(0.05, 0.6, pw);

    // The floorplan grows out of the die, block by block.
    const order = [0, 1, 2];
    blocks.forEach((b, i) => {
      const t0 = T.blocks[0] + order[i] * 0.012;
      const t = easeOut(clamp((s - t0) / 0.05));
      b.g.scale.y = Math.max(0.001, t);
      b.g.visible = t > 0.001;
    });
    cells.forEach((c) => (c.g.visible = s > T.sbx[0] - 0.015));
    diskBlocks.forEach((d) => {
      const t = easeOut(clamp((s - (T.blocks[0] + 0.03)) / 0.05));
      d.scale.y = Math.max(0.001, t);
      d.visible = t > 0.001;
    });

    // Independent lifecycles: an update replaces the system disk, so its bar is written again and it flashes once. Nothing moves, and the data disk is not touched.
    const up = easeInOut(win(s, T.update));
    const level = Math.cos(Math.PI * up) ** 2;
    const sysFill = diskFills[0];
    sysFill.scale.x = Math.max(0.001, level);
    sysFill.position.x = -1.0 + level;
    sysFill.material.color.set(C.disk1).multiplyScalar(2.4 + 2.6 * Math.sin(Math.PI * up));
    diskFaces[0].material.color.setScalar(1 + 0.8 * Math.sin(Math.PI * up));

    // Level two: the engine pulls apart into its layers.
    const en = easeInOut(win(s, T.engine)) * (1 - easeInOut(win(s, T.engineBack)));
    for (const l of engLayers) l.g.position.y = l.base + l.dy * en;
    setGuides(engGuide, engGuidePos, 1.8, 1.2, 0.3, 0.66 + 5.4 * en, 0.4 * en);
    contMat.emissiveIntensity = 0.16 + 0.1 * Math.sin(time * 2.2) * en + 0.2 * en;

    // Level two, again: the sandbox stack, with its three micro-VMs. It folds back as the camera pulls out.
    const sbOpen = easeInOut(win(s, T.sbx));
    const sb = sbOpen * (1 - easeInOut(win(s, T.sbxFold)));
    for (const l of sbxLayers) l.g.position.y = l.base + l.dy * sb;
    cells.forEach((c) => {
      const f = hump(win(s, T.focus[c.i]));
      c.g.position.y = 0.66 + 5.6 * sb + Math.sin(time * 1.3 + c.i * 2.1) * 0.03 * sb;
      c.g.scale.setScalar(1 + 0.1 * f);
      c.halo.material.opacity = 0.16 + 0.3 * f;
      c.sprite.position.y = 0.72 + Math.sin(time * 1.6 + c.i) * 0.03;
    });
    setGuides(sbxGuide, sbxGuidePos, 1.3, 0.9, 0.44, 0.66 + 5.6 * sb, 0.4 * sb);

    // The network filter wakes with the sandboxes and leaves with them.
    gateMat.opacity = 0.5 * sb;
    gate.visible = sb > 0.01;
    gateRail.g.visible = sb > 0.01;
    (scan.material as THREE.MeshBasicMaterial).opacity = 0.55 * sb;
    scan.visible = sb > 0.01;
    scan.position.y = Y + 0.6 + ((Math.sin(time * 0.9) + 1) / 2) * 6.4;

    pkt.visible = sb > 0.3;
    if (pkt.visible) {
      for (let i = 0; i < PKT; i++) {
        const cx = [3.7, 5.0, 6.3][i % 3];
        const cy = Y + 0.66 + 5.6 * sb + 0.72;
        const z0 = -1.9;
        const z1 = -7.4;
        const gateAt = (GZ - z0) / (z1 - z0);
        const ph = (time * 0.36 + i / PKT) % 1;
        let z = lerp(z0, z1, ph);
        let sc = 1;
        if (i % 4 === 0 && ph > gateAt) {
          z = lerp(z0, z1, gateAt);
          sc = Math.max(0, 1 - (ph - gateAt) * 9) * (1 + (ph - gateAt) * 16);
        } else if (ph > 0.86) sc = Math.max(0, (1 - ph) / 0.14);
        const lane = ((i * 7) % 5) * 0.12 - 0.24;
        dummy.position.set(cx + lane * 0.5, cy + lane * 0.8, z);
        dummy.scale.setScalar(sc * sb);
        dummy.updateMatrix();
        pkt.setMatrixAt(i, dummy.matrix);
      }
      pkt.instanceMatrix.needsUpdate = true;
    }

    for (const t of traces) {
      t.mat.uniforms.uReveal.value = easeOut(win(s, t.win)) * 1.02;
      t.mat.uniforms.uTime.value = time;
    }
    for (const g of faceGlow) {
      g.face.material.color.setScalar(lerp(0.7, 1.15, pw));
    }
    for (const l of lights) l.l.intensity = l.base * l.f(s);
  }

  return {
    root,
    update,
    anchor: (id: string) => anchors.get(id),
    screenLightK: (s: number) => smooth(win(s, T.screen)) * (1 - smooth(win(s, T.deckFade))),
    chipLightK: (s: number) => smooth(win(s, T.chipOut)),
    lidFade: shell,
  };
}
