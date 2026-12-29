import { PerspectiveCamera, Vector3 } from 'three';
import { smooth } from './util';

export interface Key {
  s: number;
  p: [number, number, number];
  t: [number, number, number];
  fov?: number;
}

// A drone-style camera: a smooth cubic path through the keys. Tangents come from the neighbouring keys, so the speed is
// continuous through every key; each leg is eased only a little, so the camera glides through the keys instead of stopping
// at each of them. There is no shake anywhere: whatever hover there is stays under a few centimetres.
export function makeRig(keys: Key[]) {
  const n = keys.length;
  const S = keys.map((k) => k.s);
  const P = keys.map((k) => new Vector3(...k.p));
  const T = keys.map((k) => new Vector3(...k.t));
  const F = keys.map((k) => k.fov ?? 30);
  const TENSION = 0.55;

  const tangent = (arr: Vector3[], i: number) => {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const ds = S[b] - S[a] || 1;
    return arr[b].clone().sub(arr[a]).multiplyScalar(TENSION / ds);
  };
  const mP = P.map((_, i) => tangent(P, i));
  const mT = T.map((_, i) => tangent(T, i));

  const hermite = (p0: Vector3, p1: Vector3, m0: Vector3, m1: Vector3, h: number, e: number, out: Vector3) => {
    const e2 = e * e;
    const e3 = e2 * e;
    const h00 = 2 * e3 - 3 * e2 + 1;
    const h10 = e3 - 2 * e2 + e;
    const h01 = -2 * e3 + 3 * e2;
    const h11 = e3 - e2;
    out.set(0, 0, 0);
    out.addScaledVector(p0, h00).addScaledVector(m0, h10 * h).addScaledVector(p1, h01).addScaledVector(m1, h11 * h);
    return out;
  };

  const pos = new Vector3();
  const tgt = new Vector3();

  return {
    at(s: number, camera: PerspectiveCamera, time: number, hover = 1, fovMul = 1) {
      s = Math.min(S[n - 1], Math.max(S[0], s));
      let i = 0;
      while (i < n - 2 && s > S[i + 1]) i++;
      const h = S[i + 1] - S[i];
      const u = (s - S[i]) / h;
      const e = u + (smooth(u) - u) * 0.55;
      hermite(P[i], P[i + 1], mP[i], mP[i + 1], h, e, pos);
      hermite(T[i], T[i + 1], mT[i], mT[i + 1], h, e, tgt);
      const dist = pos.distanceTo(tgt);
      const a = 0.0016 * dist * hover;
      pos.x += Math.sin(time * 0.31) * a * 2;
      pos.y += Math.sin(time * 0.23 + 1.3) * a;
      pos.z += Math.cos(time * 0.27) * a * 2;
      camera.position.copy(pos);
      camera.lookAt(tgt);
      const base = F[i] + (F[i + 1] - F[i]) * e;
      const fov = (2 * Math.atan(Math.tan((base * Math.PI) / 360) * fovMul) * 180) / Math.PI;
      if (Math.abs(camera.fov - fov) > 0.001) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    },
  };
}
