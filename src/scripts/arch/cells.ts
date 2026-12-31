import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

interface Exhibit {
  g: THREE.Group;
  animate: (time: number, open: number) => void;
}

const metal = (color: number, roughness = 0.28) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.8 });
const luminous = (color: number, intensity: number) =>
  new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) });

function part<M extends THREE.Material>(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: M, y = 0, z = 0) {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(0, y, z);
  mesh.castShadow = mesh.receiveShadow = material instanceof THREE.MeshStandardMaterial;
  parent.add(mesh);
  return mesh;
}

function bevel(shape: THREE.Shape, depth: number, radius: number) {
  return new THREE.ExtrudeGeometry(shape, {
    depth, bevelSize: radius, bevelThickness: radius, bevelSegments: 4, curveSegments: 16,
  }).translate(0, 0, -depth / 2);
}

// These three silhouettes match the terminal, layers and link on the sandbox mode cards.
export function terminal(): Exhibit {
  const g = new THREE.Group();
  const rose = metal(0xe588a8, 0.24);
  const pink = luminous(0xff5aab, 1.55);
  part(g, new RoundedBoxGeometry(0.76, 0.575, 0.24, 6, 0.074), rose, 0, -0.036);
  part(g, new RoundedBoxGeometry(0.767, 0.58, 0.12, 5, 0.058), metal(0x46172e), 0, 0.032);
  part(g, new RoundedBoxGeometry(0.742, 0.558, 0.088, 5, 0.044), pink, 0, 0.068);
  const screen = new THREE.MeshPhysicalMaterial({
    color: 0x100917, metalness: 0.32, roughness: 0.34, clearcoat: 0.25, clearcoatRoughness: 0.26,
  });
  part(g, new RoundedBoxGeometry(0.721, 0.537, 0.088, 5, 0.044), screen, 0, 0.077);
  part(g, new THREE.BoxGeometry(0.628, 0.005, 0.005), rose, 0.134, 0.122);
  const led = new THREE.SphereGeometry(0.017, 16, 10);
  [0xff6387, 0xffbf58, 0x48ffbb].forEach((color, i) => {
    part(g, led, luminous(color, 1.3), 0.183, 0.122).position.x = -0.264 + i * 0.058;
  });
  const prompt = new THREE.Shape();
  prompt.moveTo(-0.186, 0.041);
  prompt.lineTo(-0.152, 0.075);
  prompt.lineTo(-0.025, -0.052);
  prompt.lineTo(-0.152, -0.179);
  prompt.lineTo(-0.186, -0.145);
  prompt.lineTo(-0.093, -0.052);
  prompt.closePath();
  part(g, bevel(prompt, 0.024, 0.005), pink, 0, 0.138);
  const cursor = luminous(0xff9cca, 2);
  part(g, new RoundedBoxGeometry(0.165, 0.044, 0.032, 3, 0.009), cursor, -0.151, 0.138).position.x = 0.109;
  return {
    g,
    animate(t, open) {
      g.rotation.set(-0.36, 0.12 - 0.41 * open + 0.09 * Math.sin(0.65 * t), 0.02);
      cursor.color.set(0xff9cca).multiplyScalar(1.15 + 0.54 * Math.cos(t * 3.5));
    },
  };
}

export function layers(): Exhibit {
  const g = new THREE.Group();
  const mint = luminous(0x39ffbf, 1.15);
  const plate = new RoundedBoxGeometry(0.592, 0.107, 0.592, 5, 0.035);
  const seam = new RoundedBoxGeometry(0.52, 0.018, 0.52, 2, 0.008);
  const stack = [0x06483e, 0x07755c, 0x109976].map((color) => {
    const layer = part(g, plate, new THREE.MeshPhysicalMaterial({
      color, metalness: 0.55, roughness: 0.32, clearcoat: 0.32, clearcoatRoughness: 0.23,
    }));
    part(layer, seam, mint, -0.057);
    return layer;
  });
  part(stack[2], new RoundedBoxGeometry(0.45, 0.012, 0.45, 2, 0.006), metal(0x093d39), 0.054);
  const tile = new RoundedBoxGeometry(0.117, 0.022, 0.117, 2, 0.01);
  const enamel = metal(0x36d7ad);
  for (let i = 0; i < 9; i++) {
    const m = part(stack[2], tile, i === 4 ? mint : enamel, 0.065);
    m.position.x = (i % 3 - 1) * 0.14;
    m.position.z = (Math.floor(i / 3) - 1) * 0.14;
  }
  return {
    g,
    animate(t, open) {
      g.rotation.set(0.22 * open - 0.095, 0.56 + 0.36 * open + 0.14 * Math.sin(t * 0.54), 0);
      const spacing = 0.229 + 0.021 * Math.sin(t * 1.45);
      stack[0].position.y = -spacing;
      stack[2].position.y = spacing;
    },
  };
}

// Keep both openings visible as the camera flies back above the sockets.
export function links(): Exhibit {
  const g = new THREE.Group();
  const loop = new THREE.Shape();
  const hole = new THREE.Path();
  for (const [path, radius] of [[loop, 0.155], [hole, 0.107]] as const) {
    path.absarc(0.094, 0, radius, -Math.PI / 2, Math.PI / 2, false);
    path.absarc(-0.094, 0, radius, Math.PI / 2, Math.PI * 1.5, false);
    path.closePath();
  }
  loop.holes.push(hole);
  const geometry = bevel(loop, 0.061, 0.022);
  const left = part(g, geometry, metal(0x9e85ee, 0.37));
  const right = part(g, geometry, new THREE.MeshPhysicalMaterial({
    color: 0x6a39ef, metalness: 0.56, roughness: 0.3, clearcoat: 0.45, clearcoatRoughness: 0.22,
  }));
  left.position.x = -0.178;
  right.position.x = 0.178;
  left.rotation.x = 0.64;
  right.rotation.x = -0.64;
  return {
    g,
    animate(t, open) {
      g.rotation.set(-0.72 + 0.45 * open + 0.06 * Math.sin(t * 0.68), -0.28 + 0.41 * open + 0.13 * Math.cos(t * 0.55), 0.62);
    },
  };
}
