import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, type BufferGeometry, type Scene, type ShaderMaterial, type Vector3 } from 'three';
import { seaMaterial, usePart } from '../core/materials';
import type { PodCommand } from './HuntCore';
import { SCALE_TABLE } from './ScaleTable';
import { KIT } from './skinkit';
import { SpatialHash } from './SpatialHash';
import { orcaGeo, WILD_SKIN } from './wild';

export { SpatialHash } from './SpatialHash';
export type PodRole = 'leader' | 'flanker' | 'chaser' | 'diver';
export const ROLES: readonly PodRole[] = ['leader', 'flanker', 'chaser', 'diver'];
export type PodQuality = 'high' | 'medium' | 'low';
export const POD_QUALITY: Record<PodQuality, number> = { high: 80, medium: 48, low: 24 };
export const isPodQuality = (q: unknown): q is PodQuality => typeof q === 'string' && Object.prototype.hasOwnProperty.call(POD_QUALITY, q);
export const POD_MAX = 80; /** Seconds between one group of a wave and the next, and how many groups there are. */ export const BEAT = 1.7, GROUPS = 4;
/** Where one kind of drawing gives way to the next, metres from the lens. */ export const LOD_NEAR = 55, LOD_MID = 120;

/** What this machine can be asked for, from what the browser says about it. */
export function detectPodQuality(): PodQuality {
  const cores = navigator.hardwareConcurrency || 4, small = Math.min(innerWidth, innerHeight), touch = matchMedia('(pointer: coarse)').matches; if (small < 500 || (touch && cores <= 6) || cores <= 2) return 'low'; return touch || cores <= 4 || small < 700 ? 'medium' : 'high';
}
/** How many of each there are in a pod of `n`: one matriarch, a third or so on the wings, a third behind, and the rest underneath. */
export function rolesFor(n: number): Record<PodRole, number> { const f = Math.round((n - 1) * 0.35), c = Math.round((n - 1) * 0.35); return { leader: n > 0 ? 1 : 0, flanker: Math.max(0, f), chaser: Math.max(0, c), diver: Math.max(0, n - 1 - f - c) }; }

/** The quarry as the pod sees it: a long body with a heading. */
export interface PodTarget { readonly pos: Vector3; yaw: number; /** Half its length, and its thickness. */ half: number; radius: number }
export interface PodSea { surf(x: number, z: number): number; ground(x: number, z: number): number }
export interface PodOrders { target: PodTarget; player: Vector3; /** The lens: nobody swims between it and the player. */ eye: Vector3; playerYaw: number; command: PodCommand; /** Seconds since the order, which the wave is timed by. */ beat: number; /** The hunt is over and it went well. */ joy: boolean; t: number }

const N = POD_MAX, SPEED = { easy: 9.5, chase: 13.5, ram: 18 }, UNIT = SCALE_TABLE.orca.metres / 6.5, ROOM = SCALE_TABLE.orca.bodyRadius * 3.3;
const ACCENT: readonly [number, number, number][] = [[1.0, 0.74, 0.26], [0.30, 0.95, 1.0], [0.55, 0.78, 1.0], [0.62, 0.46, 1.0]];
const VHEAD = 'attribute vec4 aSwim, aRole; varying vec4 vRole; varying float vTop;\n#define uSwim aSwim\n#define uAct vec4(0.)\n#define uDir vec4(1., 0., 0., 0.)\n';
const RIM = 'emis += vRole.rgb * vRole.a * (.015 + .75 * pow(max(1. - max(dot(N, V), 0.), 1e-5), 2.8));';

/**
 * Up to eighty orcas that hunt as one animal. Each keeps a place that its role and the order of the moment give it, round a quarry that is
 * moving, and works its own way there without touching a neighbour. They are drawn as three crowds, by distance, with one call each; every
 * tail beats in the vertex shader. Nothing in `step` or `draw` makes garbage.
 */
export class OrcaSwarm {
  count = 0; readonly x = new Float32Array(N); readonly y = new Float32Array(N); readonly z = new Float32Array(N); readonly role = new Uint8Array(N); readonly lod = new Uint8Array(N); readonly lodCounts = [0, 0, 0]; /** Rams that have met their mark. */ rams = 0; /** Share of the pod close enough to matter. */ close = 0; /** 0..1 light that runs through all of them. */ flash = 0; /** How many were steered in the last step. */ steered = 0;
  private readonly vx = new Float32Array(N); private readonly vy = new Float32Array(N); private readonly vz = new Float32Array(N); private readonly dx = new Float32Array(N); private readonly dy = new Float32Array(N); private readonly dz = new Float32Array(N); private readonly yaw = new Float32Array(N); private readonly pitch = new Float32Array(N); private readonly rollA = new Float32Array(N); private readonly flex = new Float32Array(N); private readonly phase = new Float32Array(N); private readonly size = new Float32Array(N); private readonly seat = new Uint8Array(N); private readonly hitAt = new Float32Array(N);
  private readonly hash = new SpatialHash(N, 6); private readonly found = new Int32Array(24); private readonly n = [0, 0, 0, 0]; private tick = 0; private readonly tiers: { mesh: InstancedMesh<BufferGeometry, ShaderMaterial>; swim: InstancedBufferAttribute; role: InstancedBufferAttribute }[] = [];
  /** A ram has landed, here. */ onRam: (x: number, y: number, z: number) => void = () => {};
  constructor(private readonly scene: Scene) {
    const detail = [{ rings: 44, seg: 24, span: 10, chord: 5, eyes: true }, { rings: 18, seg: 10, span: 5, chord: 3, eyes: false }, { rings: 9, seg: 6, span: 3, chord: 2, eyes: false }], O = WILD_SKIN.orca, local = `vTop = normal.y; vRole = aRole; ${O.local}`;
    for (let k = 0; k < 3; k++) {
      const g = orcaGeo(detail[k]), swim = new InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute, role = new InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute; g.setAttribute('aSwim', swim); g.setAttribute('aRole', role);
      const far = 'float y = vO.y, z = vO.z; float line = -.40 + .55 * exp(-pow(max(abs((z - 1.1) / .45), 1e-5), 2.)) - .7 * smoothstep(1.7, 2.3, z); alb = mix(vec3(.010, .012, .016), vec3(.86, .88, .87), vPart.x < .5 ? max(smoothstep(.05, -.05, y - line), smoothstep(1.1, .8, length(vec2((z + 2.1) / .44, (y - .24) / .17))) * step(.15, abs(vO.x))) : 0.); gloss = .5;';
      const m = usePart(seaMaterial({ coat: true, noShadow: k > 0, vhead: VHEAD, local, fhead: `varying vec4 vRole; varying float vTop;\n#define uAct vec4(0.)\n#define uDir vec4(1., 0., 0., 0.)\n${KIT}`, frag: `{ ${k < 2 ? O.frag : far} } ${RIM}` }));
      const mesh = new InstancedMesh(g, m, N); mesh.instanceMatrix.setUsage(DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; mesh.visible = false; scene.add(mesh); this.tiers.push({ mesh, swim, role });
    }
  }
  /** One draw for each crowd that has anybody in it. */ get draws() { return this.tiers.reduce((n, t) => n + (t.mesh.visible ? 1 : 0), 0); }
  get roles(): Record<PodRole, number> { return { leader: this.n[0], flanker: this.n[1], chaser: this.n[2], diver: this.n[3] }; }

  /** Gather `n` of them behind and beside a place, out of the haze, never on top of each other or in the rock. The first `keep` stay where they are. */
  muster(n: number, at: Vector3, yaw: number, sea: PodSea, keep = 0) {
    n = Math.max(0, Math.min(N, Math.round(n))); keep = Math.min(keep, this.count); this.count = n; if (!keep) { this.tick = 0; this.rams = 0; this.flash = 0; } const R = rolesFor(n); this.n[0] = R.leader; this.n[1] = R.flanker; this.n[2] = R.chaser; this.n[3] = R.diver; const s = Math.sin(yaw), c = Math.cos(yaw), gap = SCALE_TABLE.orca.spawnSpacing * 0.62, seen = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
      /* dealt round, so any few that are cut from the end leave the roles in proportion */ let r = i ? 1 + (i % 3) : 0; while (i && seen[r] >= this.n[r]) r = 1 + (r % 3); this.role[i] = r; this.seat[i] = seen[r]++; if (i < keep) continue;
      const row = Math.floor(i / 9), col = (i % 9) - 4, side = col * gap + (row % 2) * gap * 0.5, back = 16 + row * gap; this.x[i] = at.x + c * side + s * back; this.z[i] = at.z - s * side + c * back; const lo = sea.ground(this.x[i], this.z[i]) + 1.6, y = at.y - 2 + ((i * 5) % 7) - 3; this.y[i] = Math.min(-1.6, Math.max(lo, y));
      this.vx[i] = -s * 8; this.vz[i] = -c * 8; this.vy[i] = 0; this.dx[i] = this.vx[i]; this.dy[i] = 0; this.dz[i] = this.vz[i]; this.yaw[i] = yaw; this.pitch[i] = this.rollA[i] = this.flex[i] = 0; this.phase[i] = i * 2.399; this.size[i] = r === 0 ? 1.04 : 0.86 + 0.16 * ((i * 0.618) % 1); this.hitAt[i] = -9; this.lod[i] = 0;
    }
  }
  /** Keep only the first `n`; the matriarch is always one of them. */
  trim(n: number) { n = Math.max(0, Math.min(this.count, n)); this.count = n; this.n.fill(0); for (let i = 0; i < n; i++) this.n[this.role[i]]++; }
  dismiss() { this.count = 0; this.n.fill(0); this.lodCounts.fill(0); for (const t of this.tiers) { t.mesh.visible = false; t.mesh.count = 0; } }
  /** Everyone near a place is thrown outward: a spin, or a shockwave. */
  burst(at: Vector3, r: number, v: number) { for (let i = 0; i < this.count; i++) { const x = this.x[i] - at.x, y = this.y[i] - at.y, z = this.z[i] - at.z, d = Math.hypot(x, y, z) || 1; if (d > r) continue; const k = v * (1 - (0.6 * d) / r) / d; this.vx[i] += x * k; this.vy[i] += y * k * 0.5; this.vz[i] += z * k; this.rollA[i] += (i % 2 ? 1 : -1) * 0.9; } }

  step(dt: number, o: PodOrders, sea: PodSea) {
    const n = this.count, H = this.hash; if (!n) return; this.tick++; this.flash = Math.max(0, this.flash - dt * 0.9); H.clear(); for (let i = 0; i < n; i++) H.insert(i, this.x[i], this.y[i], this.z[i]); let close = 0; this.steered = 0; const T = o.target, reach = T.half + 17;
    for (let i = 0; i < n; i++) {
      const l = this.lod[i], every = l === 0 ? 1 : l === 1 ? 2 : 4; if ((this.tick + i) % every === 0) { this.steer(i, o, sea); this.steered++; }
      /* those far off think less often, but everybody moves every step */ const k = 1 - Math.exp(-2.6 * dt); this.vx[i] += (this.dx[i] - this.vx[i]) * k; this.vy[i] += (this.dy[i] - this.vy[i]) * k; this.vz[i] += (this.dz[i] - this.vz[i]) * k; this.x[i] += this.vx[i] * dt; this.y[i] += this.vy[i] * dt; this.z[i] += this.vz[i] * dt; this.clearOf(i, T, dt);
      const flat = Math.hypot(this.vx[i], this.vz[i]), sp = Math.hypot(flat, this.vy[i]); if (flat > 0.4) { let e = Math.atan2(-this.vx[i], -this.vz[i]) - this.yaw[i]; e -= Math.round(e / 6.283185) * 6.283185; const q = 1 - Math.exp(-5 * dt); this.yaw[i] += e * q; this.flex[i] += (Math.max(-1.2, Math.min(1.2, e * 2.2)) - this.flex[i]) * q; }
      this.pitch[i] += (Math.atan2(this.vy[i], flat + 0.6) - this.pitch[i]) * (1 - Math.exp(-4 * dt)); this.rollA[i] += (this.flex[i] * 0.75 - this.rollA[i]) * (1 - Math.exp(-3 * dt)); this.phase[i] += dt * 0.78 * (2.2 + sp * 0.62);
      const ex = this.x[i] - T.pos.x, ey = this.y[i] - T.pos.y, ez = this.z[i] - T.pos.z; if (ex * ex + ey * ey + ez * ez < reach * reach) close++;
    }
    this.close += (close / n - this.close) * (1 - Math.exp(-2 * dt));
  }
  /** Not through the quarry: a long body, pushed out of sideways. */
  private clearOf(i: number, T: PodTarget, dt: number) {
    const s = Math.sin(T.yaw), c = Math.cos(T.yaw), px = this.x[i] - T.pos.x, py = this.y[i] - T.pos.y, pz = this.z[i] - T.pos.z, a = Math.max(-T.half, Math.min(T.half, -px * s - pz * c)), ox = px + s * a, oz = pz + c * a, d = Math.hypot(ox, py, oz), min = T.radius * (1 - 0.6 * Math.max(0, Math.abs(a / T.half) - 0.4)) + 1.1; if (d >= min || d < 1e-3) return;
    const k = (min - d) * Math.min(1, dt * 9) / d; this.x[i] += ox * k; this.y[i] += py * k; this.z[i] += oz * k;
  }
  /** Where this one should be, and so which way it wants to be going. */
  private steer(i: number, o: PodOrders, sea: PodSea) {
    const T = o.target, s = Math.sin(T.yaw), c = Math.cos(T.yaw), r = this.role[i], j = this.seat[i], cmd = o.command, L = T.half, W = T.radius, odd = i % 2 ? 1 : -1; let along = 0, side = 0, up = 0, vmax = SPEED.chase, gain = 1.3;
    if (r === 0 && !o.joy) { /* the matriarch swims with the player, and shows the way */ const ps = Math.sin(o.playerYaw), pc = Math.cos(o.playerYaw), wx = o.player.x + pc * 6.5 - ps * 3 - T.pos.x, wz = o.player.z - ps * 6.5 - pc * 3 - T.pos.z; along = -wx * s - wz * c; side = wx * c - wz * s; up = o.player.y + 0.8 - T.pos.y; }
    else if (o.joy) { const a = (i / this.count) * 6.2832 + o.t * 0.16; along = Math.cos(a) * (L + 9 + (i % 3) * 5); side = Math.sin(a) * (W + 15 + (i % 3) * 5); up = -T.pos.y - 2.4 + 1.4 * Math.sin(o.t * 1.5 + i * 1.7); /* backs and fins out, never the whole animal */ vmax = SPEED.easy; }
    else if (cmd === 'fallback') { const a = i * 2.399963, far = 24 + (i % 4) * 5; along = Math.cos(a) * (L + far); side = Math.sin(a) * (W + far + 6); up = ((i * 3) % 7) - 3; vmax = SPEED.ram; gain = 1.8; }
    else if (r === 1) { const m = Math.max(1, this.n[1]), a = (j / m) * 6.2832 + o.t * (cmd === 'surround' ? 0.24 : 0.12), wide = cmd === 'surround' ? 5.5 + (j % 3) * 3 : 11 + (j % 3) * 3.5; along = Math.cos(a) * (L + wide * 0.8); side = Math.sin(a) * (W + wide); up = (((j * 7) % 5) - 2) * 1.7 - (cmd === 'herd' ? 2.5 : 0); }
    else if (r === 2) {
      if (cmd === 'wave') { /* in groups, one after another, out of the haze and away again */
        const g = j % GROUPS, w = o.beat / (BEAT * GROUPS) - g / GROUPS, u = w - Math.floor(w), seat = Math.floor(j / GROUPS), row = Math.max(1, Math.ceil(this.n[2] / GROUPS)), lane = ((seat + 0.5) / row - 0.5) * 1.35 * L, sd = g % 2 ? 1 : -1; along = lane; up = ((seat % 3) - 1) * 1.5;
        if (w > 0 && u < 0.2) { side = sd * (W + 0.4); vmax = SPEED.ram; gain = 3.2; const ex = this.x[i] - T.pos.x, ez = this.z[i] - T.pos.z, near = Math.abs(ex * c - ez * s); if (near < W + 3.4 && o.t - this.hitAt[i] > 2) { this.hitAt[i] = o.t; this.rams++; this.vx[i] *= 0.45; this.vz[i] *= 0.45; if (seat % 2 === 0) this.onRam(this.x[i] - c * sd * 1.6, this.y[i], this.z[i] + s * sd * 1.6); } }
        else { side = sd * (W + 19 + (seat % 2) * 4); up += u < 0.4 ? -4 : 0; along -= u < 0.4 ? 9 : 0; }
      } else { const rank = Math.floor(j / 5), file = (j % 5) - 2; along = -(L + 6 + rank * 7); side = file * 4.6 + (rank % 2) * 2; up = ((j * 3) % 4) - 1.5 - (cmd === 'herd' ? 4 : 0); }
    } else { const m = Math.max(1, this.n[3]), u = (j + 0.5) / m; along = (u - 0.5) * 1.8 * L; side = odd * (1.6 + (j % 3) * 2.2); up = -(W + (cmd === 'herd' ? 2.0 + 1.5 * Math.sin(o.t * 2.1 + j) : 4.5 + (j % 3) * 2.4)); }
    const gx = T.pos.x - s * along + c * side, gz = T.pos.z - c * along - s * side, X = this.x[i], Y = this.y[i], Z = this.z[i]; let ax = (gx - X) * gain, ay = (T.pos.y + up - Y) * gain, az = (gz - Z) * gain;
    const near = this.hash.query(X, Y, Z, 7, this.found); let hx = 0, hy = 0, hz = 0, m = 0; for (let q = 0; q < near; q++) { const k = this.found[q]; if (k === i) continue; const ox = X - this.x[k], oy = Y - this.y[k], oz = Z - this.z[k], d = Math.hypot(ox, oy, oz) + 1e-3; if (d < ROOM) { const f = (ROOM - d) * 5.5 / d; ax += ox * f; ay += oy * f; az += oz * f; } if (this.role[k] === r) { hx += this.vx[k]; hy += this.vy[k]; hz += this.vz[k]; m++; } }
    if (m && vmax < SPEED.ram) { ax += (hx / m - this.vx[i]) * 0.35; ay += (hy / m - this.vy[i]) * 0.35; az += (hz / m - this.vz[i]) * 0.35; }
    { const lx = o.eye.x - o.player.x, ly = o.eye.y - o.player.y, lz = o.eye.z - o.player.z, ll = lx * lx + ly * ly + lz * lz + 1e-3, u = Math.max(0, Math.min(1.15, ((X - o.player.x) * lx + (Y - o.player.y) * ly + (Z - o.player.z) * lz) / ll)), ox = X - o.player.x - lx * u, oy = Y - o.player.y - ly * u, oz = Z - o.player.z - lz * u, d = Math.hypot(ox, oy, oz) + 1e-3; if (d < 6.5) { const f = (6.5 - d) * 7 / d; ax += ox * f; ay += oy * f; az += oz * f; } }
    const l = Math.hypot(ax, ay, az); if (l > vmax) { const f = vmax / l; ax *= f; ay *= f; az *= f; }
    const roof = sea.surf(X, Z) - 1.15, floor = sea.ground(X + this.vx[i] * 0.5, Z + this.vz[i] * 0.5) + 2.1; if (Y < floor) ay = Math.max(ay, (floor - Y) * 3.5); if (Y > roof) ay = Math.min(ay, (roof - Y) * 3); if (floor > roof - 1) { ax -= this.vx[i] * 0.8; az -= this.vz[i] * 0.8; }
    this.dx[i] = ax; this.dy[i] = ay; this.dz[i] = az;
  }

  /** Sort them by distance from the lens and hand each crowd to the card. */
  draw(eye: Vector3) {
    const C = this.lodCounts; C[0] = C[1] = C[2] = 0; const lit = this.flash;
    for (let i = 0; i < this.count; i++) {
      const X = this.x[i], Y = this.y[i], Z = this.z[i], ex = X - eye.x, ey = Y - eye.y, ez = Z - eye.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez), l = d < LOD_NEAR ? 0 : d < LOD_MID ? 1 : 2, t = this.tiers[l]; if (d < 4) { this.lod[i] = 0; continue; } /* right on the glass: better not seen at all */ const q = C[l]++, M = t.mesh.instanceMatrix.array, a = q * 16, b = q * 4; this.lod[i] = l;
      const u = UNIT * this.size[i], cy = Math.cos(this.yaw[i]), sy = Math.sin(this.yaw[i]), cx = Math.cos(this.pitch[i]), sx = Math.sin(this.pitch[i]), cz = Math.cos(this.rollA[i]), sz = Math.sin(this.rollA[i]);
      M[a] = u * (cy * cz + sy * sx * sz); M[a + 1] = u * cx * sz; M[a + 2] = u * (cy * sx * sz - sy * cz); M[a + 3] = 0; M[a + 4] = u * (sy * sx * cz - cy * sz); M[a + 5] = u * cx * cz; M[a + 6] = u * (sy * sz + cy * sx * cz); M[a + 7] = 0; M[a + 8] = u * sy * cx; M[a + 9] = -u * sx; M[a + 10] = u * cy * cx; M[a + 11] = 0; M[a + 12] = X; M[a + 13] = Y; M[a + 14] = Z; M[a + 15] = 1;
      const sp = Math.sqrt(this.vx[i] * this.vx[i] + this.vy[i] * this.vy[i] + this.vz[i] * this.vz[i]), S = t.swim.array, R = t.role.array, A = ACCENT[this.role[i]]; S[b] = this.phase[i]; S[b + 1] = 0.055 + 0.0055 * Math.min(18, sp); S[b + 2] = this.flex[i]; S[b + 3] = this.rollA[i]; R[b] = A[0]; R[b + 1] = A[1]; R[b + 2] = A[2]; R[b + 3] = (this.role[i] ? 0.14 : 0.5) + 1.5 * lit;
    }
    for (let l = 0; l < 3; l++) { const t = this.tiers[l]; t.mesh.count = C[l]; t.mesh.visible = C[l] > 0; if (!C[l]) continue; t.mesh.instanceMatrix.needsUpdate = true; t.swim.needsUpdate = true; t.role.needsUpdate = true; }
  }
  dispose() { for (const t of this.tiers) { this.scene.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh.material.dispose(); t.mesh.dispose(); } this.tiers.length = 0; this.count = 0; }
}
