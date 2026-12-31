import { Vector3 } from 'three';
import type { Ctl } from '../core/Input';
import { clamp, damp, wrapPi } from '../core/math';
import type { Creature, Env } from '../creatures/Creature';
import type { Solid, Touch } from '../worlds/Solids';
import { footOf } from './Locomotion';

/** What happens where a body meets something that will not give: it slides along, leaps over, climbs out on top, or settles there to rest. */
const T: Touch = { d: 0, n: new Vector3(), solid: null as unknown as Solid }, HIT = new Vector3(), FW = new Vector3(), V0 = new Vector3(), TAN = new Vector3(), Q = { x: 0, y: 0 }, UP = new Vector3(0, 1, 0), ON: { solid: Solid | null } = { solid: null };

/** Height of the middle of a body over what it stands on. */
export const stance = (b: Creature) => (b.gait === 'crab' ? 0.034 : footOf(b)?.h ?? (b.flyer ? b.m.size * 0.09 : 0.1)) * b.unitScale;
/** How far up out of the water, or off the ground, each can climb, metres. */
const CLIMB: Partial<Record<string, number>> = { 'sea-lion': 4.4, crab: 5, frog: 2.6, froglet: 1.6, chicken: 2.8, urchin: 4, hatchling: 0.6, caterpillar: 1.5 };
export function canClimb(b: Creature, s: Solid, e: Env) {
  if (s.kind === 'wreck' || b.gait === 'cocoon' || (b.gait !== 'both' && b.gait !== 'crab' && b.gait !== 'foot')) return false; const id = b.stage?.body?.model ?? b.form, most = CLIMB[id] ?? 0, p = b.pos, surf = e.surf(p.x, p.z), wet = b.gait === 'both' ? !b.ashore : b.paddling;
  if (id === 'urchin' && s.peak > -0.5) return false; if (wet && surf - p.y > 1.05 + b.size * 0.3) return false; return s.peak - (wet ? surf : p.y) < most;
}

/** Ice moves with the swell, and carries whoever is on it. Call before the body moves. */
export function carry(b: Creature) { const s = b.cling ?? b.perched ?? b.deck; if (!s?.afloat) { b.rode = null; return; } s.sway(Q); if (b.rode === s) { b.pos.x += Q.x - b.rideX; b.pos.y += Q.y - b.rideY; } b.rode = s; b.rideX = Q.x; b.rideY = Q.y; }

/** Out of anything the body has moved into this step. Never further at once than it could have come in, so nothing is ever seen to jump. */
export function bump(b: Creature, dt: number, c: Ctl, e: Env, mine: boolean) {
  const S = e.solids(); b.scrape += dt; b.off = Math.max(0, b.off - dt); if (!S.all.length || b.cling || b.perched || b.gait === 'cocoon' || (b.gripping && S.paved)) return; if (b.afoot) { onFoot(b, dt, c, e, mine); return; } b.deck = null;
  const p = b.pos, r = b.m.radius * b.scale, L = b.size, n = L < 0.6 || b.gait === 'crab' ? 1 : L > 7 ? 5 : 3, f = b.forward(FW), most = Math.max(9, b.vel.length() * 1.6) * dt; let hit: Solid | null = null, deep = 0; V0.copy(b.vel);
  for (let pass = 0; pass < 2; pass++) { let any = false; for (let i = 0; i < n; i++) {
    const u = n === 1 ? 0 : (i / (n - 1)) * 2 - 1, k = u * 0.4 * L, R = Math.max(0.03, r * (1 - 0.4 * Math.abs(u))); if (!S.touch(p.x + f.x * k, p.y + f.y * k, p.z + f.z * k, R, T)) continue;
    any = true; const q = R - T.d; p.addScaledVector(T.n, Math.min(q, most)); const vn = b.vel.dot(T.n); if (vn < 0) b.vel.addScaledVector(T.n, -vn); if (q > deep || !hit) { deep = q; hit = T.solid; HIT.copy(T.n); }
  } if (!any) break; }
  if (!hit) return; b.scrape = 0; b.struck = hit; b.skin_n.copy(HIT);
  if (b.air) { drop(b, dt, hit, e, mine); return; } if (wants(b, hit, c, mine) && HIT.y > -0.4 && canClimb(b, hit, e)) { grab(b, hit); return; } if (b.gait === 'crab' || b.gait === 'drift') return;
  /* the nose comes round to run along the wall; met square on, it picks a side, and keeps to it */
  const into = -f.dot(HIT); if (into <= 0.02) return; TAN.copy(f).addScaledVector(HIT, into); if (TAN.lengthSq() < 0.12) { const s = b.turnV < -0.02 ? -1 : b.turnV > 0.02 ? 1 : b.id % 2 ? 1 : -1; TAN.x += -HIT.z * s; TAN.z += HIT.x * s; if (Math.hypot(HIT.x, HIT.z) < 0.2) TAN.set(f.x, 0, f.z); } TAN.normalize();
  const k = 1 - Math.exp(-(1.2 + 3.4 * into) * (1 - 0.55 * b.m.mass) * dt); b.yaw = wrapPi(b.yaw + wrapPi(Math.atan2(-TAN.x, -TAN.z) - b.yaw) * k); b.pitch += (clamp(Math.asin(clamp(TAN.y, -1, 1)), -1.1, 1.1) - b.pitch) * k; b.speed = damp(b.speed, b.speed * (0.25 + 0.75 * Math.sqrt(Math.max(0, 1 - into * into))), 4, dt);
}
/** Whether it is trying to get onto this. */
function wants(b: Creature, s: Solid, c: Ctl, mine: boolean) { if (!mine) return b.haul === s; if ((c.lift ?? 0) < -0.3 || b.off > 0) return false; const h = Math.hypot(HIT.x, HIT.z); if (b.gait === 'both') { b.forward(TAN); return -(TAN.x * HIT.x + TAN.z * HIT.z) > 0.25 * h; } return (Math.hypot(c.x, c.y) > 0.06 || c.boost || !!c.direct) && -(V0.x * HIT.x + V0.z * HIT.z) > 0.02; }

// ------------------------------------------------------------ on foot
function onFoot(b: Creature, dt: number, c: Ctl, e: Env, mine: boolean) {
  const S = e.solids(), p = b.pos, h = stance(b), r = Math.max(b.m.radius * b.scale, h * 0.9) + 0.02, was = b.deck; ON.solid = null; const t = S.deck(p.x, p.z, p.y - h + 0.2, ON); b.deck = b.grounded && ON.solid && p.y - h - t < 0.25 && t > e.ter.height(p.x, p.z) + 0.02 ? ON.solid : null; if (was && !b.deck && !b.grounded) b.off = 1.4;
  /* off the edge of the ice and into the water: a crab puts out its paddles */ if (b.gait === 'crab' && b.player && !b.grounded && !b.deck && p.y < e.surf(p.x, p.z) - 0.12 && p.y - e.ground(p.x, p.z) > 2.5) { b.paddling = true; b.aloft = 0; b.vel.y = Math.max(-0.6, b.vy); }
  if (!S.touch(p.x, p.y + r * 0.5, p.z, r, T) || T.solid === b.deck || (T.n.y > 0.55 && b.grounded)) return; const s = T.solid; HIT.copy(T.n); b.scrape = 0; b.struck = s; b.skin_n.copy(HIT);
  const yaw = b.gait === 'crab' ? b.crabYaw : b.yaw, go = Math.hypot(c.x, c.y) > 0.06 || c.boost, at = -(-Math.sin(yaw) * HIT.x - Math.cos(yaw) * HIT.z); if (mine && go && at > 0.3 && b.off <= 0 && s.top(p.x - HIT.x * (r + 0.3), p.z - HIT.z * (r + 0.3)) > p.y - h + 0.08 && canClimb(b, s, e)) { grab(b, s); return; }
  if (S.paved && s.kind !== 'wreck') return; /* there the ground itself is shaped to it */ const l = Math.hypot(HIT.x, HIT.z); if (l < 0.05) return; const k = Math.min((r - T.d) / l, 6 * dt); p.x += HIT.x * k; p.z += HIT.z * k; const vn = (b.vel.x * HIT.x + b.vel.z * HIT.z) / l; if (vn < 0) { b.vel.x -= (HIT.x / l) * vn; b.vel.z -= (HIT.z / l) * vn; }
}

// ------------------------------------------------------------ climbing out
function grab(b: Creature, s: Solid) { b.cling = s; b.clingT = 0; b.air = false; b.breachT = 0; b.tricks.clear(); b.paddling = false; b.grounded = false; b.vy = 0; b.barrel = 0; b.deck = null; b.burst.clear(); if (b.gait === 'both') b.ashore = true; }
/** Hand over hand, or belly first: up the face it met, following its shape, until there is something flat to stand on. */
export function climb(b: Creature, dt: number, c: Ctl, e: Env, mine: boolean) {
  const S = e.solids(), s = b.cling!, p = b.pos, h = stance(b), rate = clamp(b.size * 1.15, 0.42, 2.5), surf = e.surf(p.x, p.z); b.clingT += dt; s.probe(p.x, p.y, p.z, T); const nh = Math.hypot(T.n.x, T.n.z); if (nh > 0.05) HIT.set(T.n.x / nh, 0, T.n.z / nh); else HIT.set(Math.sin(b.yaw), 0, Math.cos(b.yaw));
  if ((mine && (c.lift ?? 0) < -0.3) || b.clingT > 16 || !S.all.includes(s)) { letGo(b, surf); return; }
  const reach = Math.max(h, b.m.radius * b.scale * 0.6), t = s.top(p.x - HIT.x * reach, p.z - HIT.z * reach), here = s.top(p.x, p.z);
  if (here > -1e8 && (here > surf + 0.12 || s.peak < surf) && here >= t - 0.35 && (T.n.y > 0.7 || here <= p.y - h * 0.4) && p.y > here - 0.1) { p.y = damp(p.y, here + h, 20, dt); if (Math.abs(p.y - here - h) < 0.12 || b.clingT > 12) { b.cling = null; b.deck = s; b.grounded = true; b.aloft = 0; b.speed = 0; b.vel.set(0, 0, 0); if (b.gait === 'both') b.ashore = true; if (mine) e.moment(b, 'haul-out', 1); return; } }
  /* along the skin and upward, a little inward so as not to come off it; at the lip, in over it */ const over = t > -1e8 && p.y - h * 0.6 >= t; TAN.copy(UP).addScaledVector(T.n, -T.n.y); if (TAN.lengthSq() < 0.02 || over) TAN.set(-HIT.x, 0, -HIT.z); TAN.normalize(); const k = 1 - Math.exp(-9 * dt); b.vel.x += (TAN.x * rate - b.vel.x) * k; b.vel.y += (TAN.y * rate - b.vel.y) * k; b.vel.z += (TAN.z * rate - b.vel.z) * k; p.addScaledVector(b.vel, dt);
  s.probe(p.x, p.y, p.z, T); if (!over || T.d < h * 0.5) p.addScaledVector(T.n, clamp(h - T.d, -3 * dt, 5 * dt)); b.normal.lerp(over ? UP : T.n, 1 - Math.exp(-8 * dt)).normalize(); b.yaw = wrapPi(b.yaw + wrapPi(Math.atan2(HIT.x, HIT.z) - b.yaw) * (1 - Math.exp(-8 * dt))); b.pitch = damp(b.pitch, 0, 8, dt); b.roll = damp(b.roll, 0, 8, dt); b.turnV = 0; b.speed = b.vel.length(); b.phase += dt * (b.gait === 'crab' ? 16 : 5); b.scrape = 0; b.struck = s;
}
function letGo(b: Creature, surf: number) { b.cling = null; b.off = 0.8; b.vy = 0; if (b.gait === 'both' && b.pos.y < surf + 0.3) { b.ashore = false; b.pitch = -0.2; b.speed = b.m.cruise * 0.6; } else if (b.gait === 'crab' && b.pos.y < surf) b.paddling = true; }

/** Come down out of the air onto something: flippers find a hold, and those without them slide off on their bellies. */
function drop(b: Creature, dt: number, s: Solid, e: Env, mine: boolean) {
  const p = b.pos, v = b.vel; if (b.gait === 'both') {
    if (HIT.y > 0.45 && V0.y < 1.5) { const h = stance(b); b.air = false; b.ashore = b.grounded = true; b.aloft = b.vy = b.breachT = 0; if (b.airT > 0.35) e.landed(b, b.tricks.log, b.peak); b.tricks.clear(); b.pitch = b.pitV = 0; b.deck = s; b.normal.copy(HIT); p.y = Math.max(p.y - 0.1, Math.min(p.y, s.top(p.x, p.z) + h)); v.multiplyScalar(0.4); v.y = 0; if (mine) e.moment(b, 'haul-out', 1); return; }
    if (V0.y < 2 && HIT.y > -0.3 && s.peak - p.y < 1.6 && (mine || b.haul === s) && canClimb(b, s, e)) { grab(b, s); return; } }
  if (HIT.y < 0.12) return; let x = v.x, z = v.z, l = Math.hypot(x, z); if (l < 1.2) { x = p.x - s.x; z = p.z - s.z; l = Math.hypot(x, z) || 1; } const k = 1 - Math.exp(-3.5 * dt), go = Math.max(6, l); v.x += ((x / l) * go - v.x) * k; v.z += ((z / l) * go - v.z) * k; if (b.airT > 5) { v.y = Math.max(v.y, 5); b.airT = 3; }
}

// ------------------------------------------------------------ over the top
/** A leap that has something in its way is made high and long enough to clear it, as far as the body is able. @returns true if it was changed. */
export function hurdle(b: Creature, e: Env, up: number) {
  const S = e.solids(), p = b.pos, v = b.vel, l = Math.hypot(v.x, v.z); if (S.paved || !S.all.length || l < 0.5) return false; const ux = v.x / l, uz = v.z / l, clear = b.m.radius * b.scale + 0.3 + b.size * 0.13, way: [number, number][] = []; let open = 0;
  for (let d = 0; d < 26; d += 0.5) { let t = -1e9; for (const w of [-1, 0, 1]) t = Math.max(t, S.deck(p.x + ux * d - uz * w * clear * 0.7, p.z + uz * d + ux * w * clear * 0.7)); if (t > e.surf(p.x, p.z) - 0.4) { way.push([d, t]); open = 0; } else if (way.length && ++open > 6) break; } if (!way.length) return false;
  let vy = 1e9, vh = l; const most = Math.max(l, b.m.boost), need = (h: number) => { let q = 0; for (const [d, t] of way) for (const at of [Math.max(0.3, d - b.size * 0.3), d + b.size * 0.3]) { const s = at / h; q = Math.max(q, (t + clear - p.y) / s + 4.9 * s); } return q; }; for (const h of [l, l + (most - l) * 0.5, most, most * 1.15]) { const q = need(h); if (q < vy - 0.05) { vy = q; vh = h; } } if (vy > b.m.leap * 1.35 * up || vy <= v.y && vh === l) return false; v.x = ux * vh; v.z = uz * vh; v.y = Math.max(v.y, vy); return true;
}
/** Left alone: see what lies ahead in time to go round it, or, for those who can, over. */
export function skirt(b: Creature, a: Ctl, e: Env, jumper: boolean): Ctl {
  const S = e.solids(); if (S.paved || !S.all.length || b.air) return a; const p = b.pos, f = b.forward(FW), look = b.size * 0.7 + b.speed * 1.3, r = b.m.radius * b.scale + 0.5; for (const k of [0.45, 1]) {
    if (!S.touch(p.x + f.x * look * k, p.y + f.y * look * k, p.z + f.z * look * k, r, T)) continue; const s = T.solid; if (s === b.haul) return a; if (jumper && e.surf(p.x, p.z) - p.y < 4.5 && s.peak < b.m.leap * 0.28 && s.half.x < 5 && b.breachT <= 0) { b.breachT = 2; return a; }
    const w = f.x * T.n.z - f.z * T.n.x > 0 ? 1 : -1, yaw = Math.atan2(T.n.z * w, -T.n.x * w), to = wrapPi(yaw - b.yaw); a.x = clamp(-(Math.abs(to) > 2 ? wrapPi(to + Math.PI) : to) * 2, -1, 1); a.boost = false; return a; } return a;
}

// ------------------------------------------------------------ resting
/** Somewhere near to haul out, low enough for this body. */
export function restNear(b: Creature, e: Env, far: number, most: number): Solid | null { let o: Solid | null = null, d = far; for (const s of e.solids().rests) { if (s.peak > most || s.peak < 0.4) continue; const q = Math.hypot(s.x - b.pos.x, s.z - b.pos.z); if (q < d) { d = q; o = s; } } return o; }
/** A wild sea lion spends half its time on the ice, and goes back in by whichever edge it is facing. @returns null while it has other things to do. */
export function lounge(b: Creature, e: Env, a: Ctl): Ctl | null {
  if (e.solids().paved || !e.solids().rests.length) return null; const p = b.pos, tired = Math.sin(e.t * 0.055 + b.id * 2.1) > -0.1; a.boost = false; a.lift = 0;
  if (b.ashore) { if (tired) { a.x = a.y = 0; return a; } b.haul = null; const s = b.deck; if (!s) return null; a.x = clamp(-wrapPi(Math.atan2(-(p.x - s.x), -(p.z - s.z)) - b.yaw) * 1.4, -2, 2); a.y = 1; return a; }
  if (!tired) { b.haul = null; return null; } b.haul ??= restNear(b, e, 60, 2.6); const s = b.haul; if (!s) return null; const flat = Math.hypot(s.x - p.x, s.z - p.z), up = -0.45 - p.y; a.x = clamp(wrapPi(Math.atan2(p.x - s.x, p.z - s.z) - b.yaw) * -2, -1, 1); a.y = clamp((clamp(Math.atan2(up, Math.min(flat, 8)), -0.7, 0.7) - b.pitch) * 2.4, -1, 1); return a;
}
/** Wings folded on top of the ice. Up, boost or a beat of the wings and it is away again. */
export function perch(b: Creature, dt: number, c: Ctl, mine: boolean) {
  const s = b.perched!, p = b.pos, h = stance(b), t = s.top(p.x, p.z); b.perchFor += dt; const away = mine ? b.perchFor > 0.35 && (c.boost || (c.lift ?? 0) > 0.3 || c.y > 0.35 || b.dash > 0.5 || b.burst.active) : b.perchFor > 9 + (b.id % 5) * 3 || b.mind.urge;
  if (away || t < -1e8) { b.perched = b.haul = null; b.landT = 1.6; b.pitch = 0.5; b.speed = b.m.cruise * 0.8; p.y += 0.05; b.forward(b.vel).multiplyScalar(b.speed); return; }
  b.vel.multiplyScalar(Math.exp(-7 * dt)); if (s.top(p.x + b.vel.x * dt, p.z + b.vel.z * dt) > -1e8) { p.x += b.vel.x * dt; p.z += b.vel.z * dt; } p.y = damp(p.y, t + h, 9, dt); b.vel.y = 0; b.speed = damp(b.speed, 0, 9, dt); b.yaw = wrapPi(b.yaw - (mine ? c.x : 0) * 1.6 * dt); b.turnV = 0; b.pitch = damp(b.pitch, 0.1, 7, dt); b.roll = damp(b.roll, 0, 7, dt); b.beat = damp(b.beat, 0.03, 6, dt); b.tuck = damp(b.tuck, 2, 5, dt); /* past a stoop: shut */ b.phase += dt * 0.6; b.boostK = damp(b.boostK, 0, 6, dt); b.stoop = b.soar = b.pull = 0;
}
/** Close over a flat enough top, and slowing or coming down: put the feet out. */
export function alight(b: Creature, dt: number, c: Ctl, e: Env, mine: boolean) {
  b.landT = Math.max(0, b.landT - dt); if (b.landT > 0 || b.perched || c.boost) return; const p = b.pos; ON.solid = null; const t = e.solids().deck(p.x, p.z, p.y + 0.2, ON), s = ON.solid as Solid | null; if (!s || s.kind === 'wreck' || t < e.surf(p.x, p.z) + 0.15 || p.y - t > 2.3 || !(mine ? c.y < -0.1 || (c.slow ?? 0) > 0.4 : b.haul === s)) return;
  const q = 0.35; if (Math.min(s.top(p.x + q, p.z), s.top(p.x - q, p.z), s.top(p.x, p.z + q), s.top(p.x, p.z - q)) < t - 0.6) return; b.perched = s; b.perchFor = 0; b.dash = 0; if (mine) e.moment(b, 'haul-out', 1);
}
/** A gull with nowhere to be looks for ice to stand on. */
export function roost(b: Creature, e: Env): Solid | null { if (e.solids().paved || !e.solids().rests.length || b.landT > 0 || Math.sin(e.t * 0.08 + b.id * 1.9) < 0.1) return (b.haul = null); return (b.haul ??= restNear(b, e, 90, 7)); }
/** Forget every hold on everything. */
export function loosen(b: Creature) { b.cling = b.perched = b.deck = b.haul = b.rode = b.struck = null; b.off = b.landT = b.perchFor = b.clingT = 0; b.scrape = 99; }
