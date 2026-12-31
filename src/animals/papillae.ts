import { BufferAttribute, BufferGeometry } from 'three';
import { rng } from '../core/math';
import { ARM, BODY } from '../creatures/skinkit';

/**
 * Real bumps for an octopus: soft little cones that grow out of the skin when it wants to look like rock or coral, and sink back into it
 * when it wants to be smooth. `aPivA` keeps where each vertex lies when they are down; everything else on the body stays where it was.
 */
export function withPapillae(src: BufferGeometry): BufferGeometry {
  const P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv, A = src.attributes.aPart, R = rng(808), pos = [...P.array], nor = [...N.array], uv = [...U.array], part = [...A.array], flat = [...P.array], idx = [...src.index!.array]; const taken: [number, number, number, number][] = [];
  const put = (p: number[], down: number[], n: number[], u: number[], a: number[]) => { pos.push(...p); flat.push(...down); nor.push(...n); uv.push(...u); part.push(...a); return pos.length / 3 - 1; };
  for (let tries = 0; tries < 9000 && taken.length < 300; tries++) {
    const i = Math.floor(R() * P.count), id = A.getX(i), x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = [N.getX(i), N.getY(i), N.getZ(i)], u = [U.getX(i), U.getY(i)], a = [A.getX(i), A.getY(i), A.getZ(i), A.getW(i)];
    if (id === BODY) { // the head and mantle: a cone along the normal, with a wide soft foot
      const r = 0.0085 + 0.012 * R(); if (taken.some((t) => t[3] === 0 && Math.hypot(t[0] - x, t[1] - y, t[2] - z) < (r + 0.012) * 1.5)) continue; taken.push([x, y, z, 0]);
      const t = Math.abs(n[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0], b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], l = Math.hypot(b[0], b[1], b[2]) || 1, B = b.map((v) => v / l), T = [n[1] * B[2] - n[2] * B[1], n[2] * B[0] - n[0] * B[2], n[0] * B[1] - n[1] * B[0]], h = r * (1.7 + 1.5 * R()), k = 6, foot: number[] = [], waist: number[] = [], at = (rr: number, up: number, q: number) => [0, 1, 2].map((c) => [x, y, z][c] + (B[c] * Math.cos(q) + T[c] * Math.sin(q)) * rr + n[c] * up), sunk = [0, 1, 2].map((c) => [x, y, z][c] - n[c] * 0.006);
      for (let j = 0; j < k; j++) { const q = (j / k) * 6.2832, out = [0, 1, 2].map((c) => (B[c] * Math.cos(q) + T[c] * Math.sin(q)) * 0.75 + n[c] * 0.65); foot.push(put(at(r, -0.004, q), sunk, out, u, a)); waist.push(put(at(r * 0.42, h * 0.55, q), sunk, out, u, a)); } const tip = put(at(0, h, 0), sunk, n, u, a);
      for (let j = 0; j < k; j++) { const j2 = (j + 1) % k; idx.push(foot[j], foot[j2], waist[j], foot[j2], waist[j2], waist[j], waist[j], waist[j2], tip); }
    } else if (id === ARM && y > 0.004 && a[1] < 0.72 && a[1] > 0.04) { // the arms: only the cross-section and the place along it matter, the shader lays them out
      const s = a[1], rad = Math.hypot(x, y); if (rad < 0.006 || taken.some((t) => t[3] === 1 && Math.abs(t[2] - a[2]) < 0.1 && Math.abs(t[0] - s) < 0.045 && Math.abs(t[1] - x / rad) < 0.7)) continue; taken.push([s, x / rad, a[2], 1]); const th = Math.atan2(y, x), ds = 0.010, da = 0.34, h = 1.45 + 0.45 * R(), P2 = (q: number, k2: number) => [Math.cos(q) * rad * k2, Math.sin(q) * rad * k2, z], low = P2(th, 0.86), v = (q: number, so: number, k2: number, m: number[]) => put(P2(q, k2), low, m, u, [a[0], s + so, a[2], a[3]]);
      const c = [v(th - da, 0, 0.96, [Math.cos(th - 0.9), Math.sin(th - 0.9), 0]), v(th, ds, 0.96, [0, 0.4, 0.9]), v(th + da, 0, 0.96, [Math.cos(th + 0.9), Math.sin(th + 0.9), 0]), v(th, -ds, 0.96, [0, 0.4, -0.9])], tip = v(th, 0, h, [Math.cos(th), Math.sin(th), 0]); for (let j = 0; j < 4; j++) idx.push(c[(j + 1) % 4], c[j], tip);
    }
  }
  const g = new BufferGeometry(), f = (v: number[], n: number) => new BufferAttribute(new Float32Array(v), n); g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('uv', f(uv, 2)); g.setAttribute('aPart', f(part, 4)); g.setAttribute('aPivA', f(flat, 3)); g.setIndex(idx); return g;
}
