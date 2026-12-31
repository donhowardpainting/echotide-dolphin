import { Quaternion, Vector3 } from 'three';
import { boostOf, type Ctl } from '../core/Input';
import { CUSTOM, type OceanForm } from '../core/forms';
import { clamp, damp, lerp, smooth, TAU, wrapPi } from '../core/math';
import type { Creature, Env } from '../creatures/Creature';
import { restNear } from './Solidity';
import { afar, REEF_C, REEF_R, TIDE } from '../worlds/Terrain';

/**
 * How a body gets about. `swim` and the two kinds of wings were here before; `crab` walks and, since this update, swims; `foot` goes on
 * the ground and nowhere else; `both` swims until the water is too thin for it and then climbs out; `drift` pulses; `cocoon` waits.
 */
export type Gait = 'swim' | 'crab' | 'bird' | 'insect' | 'foot' | 'both' | 'drift' | 'cocoon';
export const GAIT: Partial<Record<OceanForm, Gait>> = { crab: 'crab', bird: 'bird', butterfly: 'insect', dragonfly: 'insect', urchin: 'foot', chicken: 'foot', frog: 'both', 'sea-lion': 'both', jellyfish: 'drift' };

/** The ground side of a body, in metres at full size. */
export interface Foot {
  /** Height of its middle when it stands. */ h: number; /** Highest and lowest ground it will walk on. */ dry?: number; deep: number; /** Water this deep, or less, and it stands up. */ wade: number;
  /** Goes in jumps: how hard it kicks off, and how long it sits between two. */ hop?: [kick: number, rest: number]; /** The step it can take without a jump. */ step: number; /** Radians of stride for each metre. */ stride: number; /** Share of its swimming speed it keeps on land. */ pace: number;
}
export const FEET: Partial<Record<string, Foot>> = {
  urchin:   { h: 0.028, dry: -0.35, deep: -26, wade: 0, step: 0.16, stride: 60, pace: 1 },
  chicken:  { h: 0.174, deep: -0.12, wade: 0, step: 0.20, stride: 15, pace: 1 },
  frog:     { h: 0.0205, deep: -0.2, wade: 0.16, hop: [1.0, 0.16], step: 0.10, stride: 20, pace: 1 },
  'sea-lion': { h: 0.27, deep: -0.9, wade: 0.86, step: 0.34, stride: 5.2, pace: 0.42 },
  froglet:  { h: 0.0205, deep: -0.2, wade: 0.13, hop: [0.75, 0.3], step: 0.07, stride: 20, pace: 0.8 },
  hatchling: { h: 0.13, deep: -0.2, wade: 0.12, step: 0.07, stride: 60, pace: 1.5 },
  caterpillar: { h: 0.0072, deep: 0.05, wade: 0, step: 0.06, stride: 130, pace: 1 },
  chrysalis: { h: 0.030, deep: 0, wade: 0, step: 0, stride: 0, pace: 0 },
};
export const footOf = (b: Creature): Foot | undefined => FEET[b.stage?.body?.model ?? b.form];

const Q0 = new Quaternion(), QY = new Quaternion(), QX = new Quaternion(), UP = new Vector3(0, 1, 0), XX = new Vector3(1, 0, 0), N = new Vector3(), D = new Vector3(), S = new Vector3();

// ------------------------------------------------------------ on foot
/** Walk, creep, hop or waddle. The player's stick is read against the camera; an animal on its own turns and goes forward. */
export function walk(b: Creature, dt: number, c: Ctl, e: Env, mine: boolean) {
  const F = footOf(b)!, k = b.unitScale, m = b.m, v = b.vel, p = b.pos, D2 = b.burst, w = mine ? b.wish(c, e) : { yaw: b.yaw - c.x * 0.9, pitch: 0, go: clamp(c.y, 0, 1) }, push = Math.hypot(c.x, c.y);
  let go = mine ? (push > 0.06 ? Math.min(1, push) : c.boost ? 1 : 0) : w.go; if (D2.active && go < 0.05) { go = 1; w.yaw = b.yaw; } if (b.held > 0) { b.held -= dt; go = 0; }
  const fast = boostOf(c), slope = 1 / (1 + (1 - b.normal.y) * 1.8), pace = (D2.active ? D2.def.burst : go * lerp(m.cruise, m.boost, fast)) * F.pace * slope; b.boostK = damp(b.boostK, go > 0 ? fast : 0, 6, dt);
  if (go > 0.05) b.steer(dt, w.yaw, 1, m.turn * 1.3, 8); else b.steer(dt, b.yaw, 1, m.turn, 8); const off = Math.abs(wrapPi(w.yaw - b.yaw)), ahead = off > 1.2 ? 0.35 : 1, sx = -Math.sin(w.yaw) * pace * ahead, sz = -Math.cos(w.yaw) * pace * ahead;
  if (F.hop) {
    b.rest = Math.max(0, b.rest - dt); if (b.grounded) { const g = 1 - Math.exp(-16 * dt); v.x -= v.x * g; v.z -= v.z * g; if (go > 0.05 && b.rest <= 0 && off < 0.9) { b.hop(F.hop[0] * (1 + 0.55 * fast + (D2.active ? 0.6 : 0))); v.x = sx * 1.25; v.z = sz * 1.25; b.rest = F.hop[1] * (1 - 0.6 * fast); } }
  } else { const g = 1 - Math.exp(-(b.grounded ? (D2.active ? 20 : m.accel) : b.flutter > 0 ? 5 : 1.6) * dt), glide = b.flutter > 0 ? 2.5 : 0; v.x += ((glide ? -Math.sin(w.yaw) * glide : sx) - v.x) * g; v.z += ((glide ? -Math.cos(w.yaw) * glide : sz) - v.z) * g; }
  tread(b, dt, e, F, k, mine && go > 0.05); p.y = Math.max(p.y, e.ter.height(p.x, p.z) + F.h * k * 0.5);
}
/** Legs, ground and gravity. Blocked one way, it slides along the other. */
function tread(b: Creature, dt: number, e: Env, F: Foot, k: number, led = false) {
  const p = b.pos, v = b.vel, h = F.h * k, nx = p.x + v.x * dt, nz = p.z + v.z * dt, foot = p.y - h + F.step * 0.5 + 0.04, G = (x: number, z: number) => e.ground(x, z, foot), leave = (b.player || b.gait === 'both') && (!!b.deck || b.off > 0) || /* afloat, how far down the bottom is does not matter */ (!b.grounded && !F.wade && F.dry === undefined && !e.solids().paved), g0 = Math.max(G(p.x, p.z), p.y - h), rise = F.step + Math.hypot(v.x, v.z) * dt * 2.5, low = b.grounded ? F.deep : F.deep - (b.flutter > 0 || !F.wade ? 1.6 : 0.6), was = G(p.x, p.z);
  const open = (x: number, z: number) => { const g = G(x, z); return g - g0 <= rise && (TIDE.free || Math.hypot(x - REEF_C.x, z - REEF_C.z) < REEF_R) && (leave || g > low || g > was) && (F.dry === undefined || g < F.dry || g < was); };
  if (open(nx, nz)) { p.x = nx; p.z = nz; } else if (open(nx, p.z)) { p.x = nx; v.z *= 0.5; } else if (open(p.x, nz)) { p.z = nz; v.x *= 0.5; } else { v.x *= 0.5; v.z *= 0.5; }
  const gy = G(p.x, p.z) + h, surf = e.surf(p.x, p.z), afloat = !F.wade && F.dry === undefined && surf - 0.02 > gy + h * 0.6 && !(b.deck && surf - gy < 1.1); /* a wave over the ice is held on through */ b.flutter = Math.max(0, b.flutter - dt); b.aloft = b.grounded ? 0 : b.aloft + dt;
  if (b.grounded) { if (p.y - gy > Math.max(0.10, h * 0.6)) { b.grounded = false; b.vy = 0; } else p.y = damp(p.y, gy, 22, dt); }
  else { const wet = p.y < surf - h * 0.4; b.vy -= (wet ? 2.4 : b.flutter > 0 ? 2.2 : 7) * dt; if (b.flutter > 0) b.vy = Math.max(b.vy, -0.55); p.y += b.vy * dt; if (p.y <= gy) { p.y = gy; b.grounded = true; b.flutter = 0; b.vy = 0; if (b.aloft > 0.2 && !F.hop) e.splash(b, 0.5, false); } }
  if (afloat && p.y < surf + h * 0.25) { // a hen that comes down in the sea paddles for the beach, complaining
    p.y = damp(p.y, surf + h * 0.25, 9, dt); b.vy = 0; b.grounded = false; b.flutter = Math.max(b.flutter, 0.2); const wild = !e.solids().paved, near = wild && !led ? restNear(b, e, 200, 3) : null, up = wild && led ? S.set(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)) : near ? S.set(near.x - p.x, 0, near.z - p.z) : e.ter.slope(p.x, p.z, S, 3), l = Math.max(0.01, up.length()); v.x += ((up.x / l) * 1.5 - v.x) * Math.min(1, dt * 4); v.z += ((up.z / l) * 1.5 - v.z) * Math.min(1, dt * 4); }
  b.speed = Math.hypot(v.x, v.z); const q = Math.max(0.04, b.size * 0.22); { const L = (x: number, z: number) => (b.deck ? Math.max(G(x, z), gy - h - q * 1.4) : G(x, z)); N.set(L(p.x - q, p.z) - L(p.x + q, p.z), q * 2, L(p.x, p.z - q) - L(p.x, p.z + q)).normalize(); } if (N.y < 0.55) N.lerp(UP, 0.5).normalize(); b.normal.lerp(b.grounded ? N : UP, 1 - Math.exp(-8 * dt)).normalize(); b.phase += (b.speed * F.stride) / Math.max(k, 0.05) * dt; b.pitch = damp(b.pitch, 0, 6, dt); b.roll = damp(b.roll, 0, 6, dt);
}

/** At home in both: swims where there is water enough, stands up where there is not. */
export function amphibious(b: Creature, dt: number, c: Ctl, e: Env, mine: boolean) {
  const F = footOf(b)!, k = b.unitScale, p = b.pos, surf = e.surf(p.x, p.z), g = e.ground(p.x, p.z), wade = F.wade * (b.stage?.body ? 1 : b.scale);
  if (!b.ashore) { if (!b.air && e.ter.height(p.x, p.z) > surf - wade) { b.ashore = true; b.grounded = p.y - g < F.h * k * 2.2; b.vy = Math.min(1, b.vel.y); b.pitV = b.turnV = 0; if (mine) e.moment(b, 'haul-out', 1); } else { b.dip(dt, c, e, mine); return; } }
  if (b.form === 'custom' && mine) { /* gills dry out: it slows to a crawl, and only the sea puts it right */ b.rising = b.under = false; b.o2 = CUSTOM.land === Infinity ? 1 : Math.max(0, b.o2 - dt / CUSTOM.land); if (b.o2 < 0.02) c = { ...c, x: c.x * 0.4, y: c.y * 0.4, boost: false }; }
  walk(b, dt, c, e, mine); if (e.ground(p.x, p.z, p.y) < surf - wade * 1.3 - 0.02 && p.y < surf + F.h * k * 1.5) { b.ashore = false; b.grounded = true; b.pitch = -0.12; b.pitV = 0; b.speed = Math.max(b.speed, b.m.cruise * 0.6); p.y = Math.min(p.y, surf - b.m.radius * b.scale * 0.7); if (mine) e.moment(b, 'launch', 1); }
}

// ------------------------------------------------------------ the beautiful swimmer
/** A crab off the bottom: hangs in the water on two whirring paddles, slides whichever way it is asked to, sideways on, and settles again when it is told to sink. */
export function paddle(b: Creature, dt: number, c: Ctl, e: Env, mine = true) {
  const m = b.m, v = b.vel, p = b.pos, D2 = b.burst, w = mine ? b.wish(c, e) : { yaw: Math.atan2(p.x - b.anchor.x, p.z - b.anchor.z) + 1.3, pitch: 0, go: 1 }, push = mine ? Math.min(1, Math.hypot(c.x, c.y)) : 0.8, lift = c.lift ?? 0, go = push > 0.06 ? push : c.boost && !lift ? 1 : 0, fast = boostOf(c), k = 1 - Math.exp(-(D2.active ? 14 : 3.6) * dt), top = D2.active ? D2.def.burst * 1.25 : lerp(m.cruise * 1.7, m.boost * 1.6, fast) * go; if (D2.active && !go) w.yaw = b.course;
  const flat = Math.cos(w.pitch * 0.8), climb = clamp(lift + (go ? Math.sin(w.pitch) * go * (c.direct ? 0 : 1) : 0), -1, 1) * lerp(0.8, 1.5, fast); v.x += (-Math.sin(w.yaw) * top * flat - v.x) * k; v.z += (-Math.cos(w.yaw) * top * flat - v.z) * k; v.y += (climb + (climb ? 0 : -0.012 + 0.03 * Math.sin(e.t * 1.6)) - v.y) * (1 - Math.exp(-4.5 * dt));
  if (go > 0.05) { const L = w.yaw + 1.2, R = w.yaw - 1.2; b.steer(dt, Math.abs(wrapPi(L - b.yaw)) < Math.abs(wrapPi(R - b.yaw)) ? L : R, 1, 5, 6); } else b.steer(dt, b.yaw, 1, 4, 6); b.boostK = damp(b.boostK, go ? fast : 0, 6, dt);
  const nx = p.x + v.x * dt, nz = p.z + v.z * dt; const h = 0.034 * b.unitScale; if (e.ground(nx, nz) + h < p.y + 0.05 && (TIDE.free || Math.hypot(nx - REEF_C.x, nz - REEF_C.z) < REEF_R)) { p.x = nx; p.z = nz; } else { v.x *= 0.4; v.z *= 0.4; v.y = Math.max(v.y, 0.5); } p.y += v.y * dt; const roof = e.surf(p.x, p.z) - 0.10; if (p.y > roof) { p.y = damp(p.y, roof, 12, dt); v.y = Math.min(0, v.y); }
  const floor = e.ground(p.x, p.z) + h; b.speed = Math.hypot(v.x, v.y, v.z); b.phase += dt * (20 + 16 * Math.min(1, b.speed / Math.max(0.1, m.boost)) + (D2.active ? 14 : 0)); b.normal.lerp(UP, 1 - Math.exp(-5 * dt)).normalize(); b.grounded = false; b.vy = 0; b.aloft += dt;
  const s = Math.sin(b.yaw), kk = Math.cos(b.yaw), inv = 1 / Math.max(b.speed, 0.05), sd = b.skin.dir; sd.x = damp(sd.x, (v.x * kk - v.z * s) * inv, 6, dt); sd.y = damp(sd.y, (-v.x * s - v.z * kk) * inv, 6, dt);
  if (p.y <= floor + 0.004) { p.y = floor; if (b.aloft > 0.45 && climb <= 0) { b.paddling = false; b.grounded = true; e.moment(b, 'settle', 1); e.splash(b, 0.5, false); } else v.y = Math.max(v.y, 0); }
}
/** Left alone, a blue crab goes up for a swim now and then, and comes down again near home. */
export function outing(b: Creature, dt: number, e: Env) { const on = e.t > 60 && !b.mind.urge && Math.sin(e.t * 0.13 + b.id * 1.7) > 0.9; if (on && !b.paddling && b.grounded && b.pos.y < -1.5) lift(b, null); if (!b.paddling) return false; AWAY.lift = on ? (b.pos.y - e.ground(b.pos.x, b.pos.z) < 0.9 ? 0.6 : 0) : -0.8; paddle(b, dt, AWAY, e, false); return true; }
const AWAY: Ctl = { x: 0, y: 0, boost: false, lift: 0 };
/** Kick off the sand. */
export function lift(b: Creature, e: Env | null) { if (b.gait !== 'crab' || b.paddling || b.air) return false; b.paddling = true; b.grounded = false; b.digging = false; b.digT = 0; b.aloft = 0; b.vel.y = 1.15; b.pos.y += 0.01; e?.moment(b, 'paddle', 1); return true; }

// ------------------------------------------------------------ pulse and drift
/** A bell, squeezed and let go. Most of the push comes with the squeeze; the rebound gives a little more for nothing. */
export function drift(b: Creature, dt: number, c: Ctl, e: Env, mine: boolean) {
  const m = b.m, p = b.pos, v = b.vel, w = mine ? b.wish(c, e) : { yaw: b.yaw - c.x, pitch: clamp(c.y, -1, 1) * 0.7, go: 0.65 }, fast = boostOf(c), D2 = b.burst; if (mine && D2.active && w.go < 0.3) w.go = 1; b.phase += dt * m.beat * (2.6 + 1.6 * w.go + 3 * fast + (D2.active ? 6 : 0)); b.boostK = damp(b.boostK, fast, 4, dt);
  const u = (b.phase / TAU) % 1, squeeze = u < 0.30 ? smooth(0, 0.30, u) : 1 - smooth(0.30, 0.95, u); b.pulse = damp(b.pulse, squeeze * (0.45 + 0.55 * Math.max(w.go, fast)), 18, dt); b.steer(dt, w.yaw, 0.3 + 0.7 * w.go, m.turn * 1.4, 3); b.pitch = damp(b.pitch, w.pitch, 2.6, dt);
  const thrust = u < 0.34 ? 1.75 : u < 0.6 ? 0.85 : 0.45, top = (D2.active ? D2.def.burst : lerp(m.cruise, m.boost, fast)) * w.go * thrust, cp = Math.cos(b.pitch), k = 1 - Math.exp(-(u < 0.34 || D2.active ? 5 : 1.3) * dt); D.set(-Math.sin(b.yaw) * cp * top, Math.sin(b.pitch) * top + (c.lift ?? 0) * 0.22, -Math.cos(b.yaw) * cp * top);
  D.x += 0.05 * Math.sin(e.t * 0.13 + b.id); D.z += 0.05 * Math.cos(e.t * 0.11 + b.id); if (w.go < 0.1) D.y += (squeeze - 0.42) * 0.10; const far = afar(p.x, p.z); if (far > REEF_R) { D.x += (REEF_C.x - p.x) * 0.02; D.z += (REEF_C.z - p.z) * 0.02; } v.lerp(D, k); p.addScaledVector(v, dt); b.speed = v.length();
  const r = m.radius * b.scale, roof = e.surf(p.x, p.z) - r * 0.9; b.collide(dt, e); if (e.ter.height(p.x, p.z) > -(m.clear + m.radius) * b.scale - 0.1) b.shore(dt, e); if (p.y > roof) { p.y = damp(p.y, roof, 8, dt); v.y = Math.min(v.y, 0); }
}

/** Hung up and changing. It cannot go anywhere, and has no wish to. */
export function hang(b: Creature, dt: number, e: Env) { const F = FEET.chrysalis!; b.vel.set(0, 0, 0); b.speed = 0; b.phase += dt; b.grounded = true; b.pos.y = damp(b.pos.y, e.ground(b.pos.x, b.pos.z) + F.h * b.unitScale, 10, dt); b.normal.lerp(UP, 1 - Math.exp(-8 * dt)); }

// ------------------------------------------------------------ one breath
/** Seconds a diver has at rest, and the point at which they turn for the surface whoever is steering. */
export const BREATH = { seconds: 80, low: 0.16 };
export interface Breath { /** 0..1 */ level: number; under: boolean; /** Going up by themselves. */ rising: boolean; gliding: boolean; seconds: number }
/** Before the stroke: a diver who is nearly out turns up, gently, and keeps going until there is air. */
export function mindful(b: Creature, c: Ctl, e: Env): Ctl { const deep = e.surf(b.pos.x, b.pos.z) - b.pos.y; if (b.o2 >= BREATH.low && !b.rising) return c; if (!b.rising) { b.rising = true; e.moment(b, 'low-breath', 1); } if (deep < 0.5) return { ...c, lift: 0.2, boost: false }; return { ...c, x: c.x * 0.5, y: c.direct ? 0 : c.y * 0.3, lift: 1, boost: false, aim: undefined } as Ctl; }
/** After it: air goes out slowly, and comes back all at once. */
export function breathe(b: Creature, dt: number, e: Env, seconds = BREATH.seconds) {
  const deep = e.surf(b.pos.x, b.pos.z) - b.pos.y, up = deep < Math.max(0.42, b.form === 'custom' ? b.m.radius * b.scale * 0.8 + 0.2 : 0); b.under = !up; b.glideT = Math.max(0, b.glideT - dt); b.calm = Math.max(0, b.calm - dt);
  if (up) { if (b.o2 < 0.9) e.moment(b, 'air', 1 - b.o2); b.o2 = 1; b.rising = false; } else b.o2 = Math.max(0, b.o2 - (dt / seconds) * (b.glideT > 0 || b.still > 0.5 ? 0.45 : 1 + 0.8 * b.boostK) * (b.calm > 0 ? 0.3 : 1));
  if (b.glideT > 0) { b.coast = Math.max(b.coast, 0.3); b.speed = Math.max(b.speed, b.m.boost * 0.8); }
}

// ------------------------------------------------------------ left alone
/** Potter about home: a few steps, a long look, a few steps back. */
export function potter(b: Creature, e: Env, a: Ctl): Ctl {
  const p = b.pos, dx = b.anchor.x - p.x, dz = b.anchor.z - p.z, far = Math.hypot(dx, dz), beat = Math.sin(e.t * 0.37 + b.id * 2.1); a.boost = false; a.lift = 0; if (far > b.orbit) { a.x = clamp(-wrapPi(Math.atan2(-dx, -dz) - b.yaw) * 1.4, -2.6, 2.6); a.y = 0.8; return a; }
  if (beat < 0.25) { a.x = a.y = 0; return a; } a.x = Math.sin(e.t * 0.61 + b.id) * 0.9; a.y = 0.65; return a;
}
export function chase(b: Creature, a: Ctl): Ctl { const g = b.mind.goal, p = b.pos; a.x = clamp(-wrapPi(Math.atan2(p.x - g.x, p.z - g.z) - b.yaw) * 1.4, -2.6, 2.6); a.y = Math.hypot(g.x - p.x, g.z - p.z) > b.size ? 1 : 0; return a; }

// ------------------------------------------------------------ pose
/** Everything the new shaders want to know. @returns true if the whole pose has been set here. */
export function poseLimbs(b: Creature, dt: number): boolean {
  const s = b.skin, o = s.mesh, body = b.stage?.body?.model, id = body ?? b.form, k = b.unitScale, foot = b.gait === 'foot' || b.ashore; o.scale.setScalar(k);
  if (b.gait === 'cocoon') { o.rotation.set(0, b.yaw, 0); s.act.set(b.act, 0, b.glow, 0); s.dir.set(0, 0, damp(s.dir.z, b.growth, 2, dt), 0); return true; }
  if (b.gait === 'drift') { const run = clamp(b.speed / b.m.boost, 0, 1); o.rotation.set(id === 'zoea' ? b.pitch * 0.6 : clamp(-run * 0.75 - Math.max(0, -b.pitch) * 0.7, -1.4, 0), b.yaw, clamp(b.turnV * 0.18, -0.4, 0.4)); s.swim.set(b.phase, b.pulse, clamp(b.turnV, -1, 1), 0); s.act.set(b.act, b.bite, b.glow, 0); s.dir.x = damp(s.dir.x, run, 3, dt); return true; }
  if (!foot) { // swimming: the ordinary pose has been set already, these are the extras
    s.dir.x = damp(s.dir.x, id === 'human' ? clamp(b.speed / b.m.cruise, 0, 1) : 0, 4, dt); s.dir.y = damp(s.dir.y, 0, 8, dt); s.dir.z = damp(s.dir.z, id === 'human' ? (b.glideT > 0 || b.still > 0.5 || b.burst.active ? 1 : 0) : b.bark > 0 ? 1 : 0, 5, dt); s.dir.w = damp(s.dir.w, id === 'frog' || id === 'froglet' ? clamp(b.speed / b.m.cruise, 0.15, 1) : 0, 6, dt); return true; }
  Q0.setFromUnitVectors(UP, N.copy(b.normal).lerp(UP, id === 'chicken' ? 0.75 : 0.1).normalize()); o.quaternion.copy(Q0).multiply(QY.setFromAxisAngle(UP, b.yaw)); const F = footOf(b)!, run = clamp(b.speed / Math.max(0.05, b.m.cruise * F.pace), 0, 1); if (!b.grounded && F.hop) o.quaternion.multiply(QX.setFromAxisAngle(XX, clamp(b.vy * 0.35, -0.5, 0.6)));
  s.swim.set(b.phase, 0.1, damp(s.swim.z, clamp(b.turnV / b.m.turn, -1, 1), 5, dt), 0); s.act.set(b.act, b.bite, b.glow, 0); s.dir.x = damp(s.dir.x, run, 10, dt); s.dir.y = damp(s.dir.y, b.grounded ? 0 : F.hop ? clamp(0.75 + b.vy * 0.4, 0.15, 1) : 1, F.hop ? 16 : 12, dt);
  const idle = b.speed < 0.05 && b.grounded, peck = id === 'chicken' ? (b.held > 0 ? 0.5 + 0.5 * Math.sin(b.held * 15) : idle && Math.sin(b.phase * 0.01 + b.idle * 0.9 + b.id) > 0.45 ? Math.max(0, Math.sin(b.idle * 7.5)) : 0) : id === 'urchin' ? (b.guard > 0 ? 1 : 0) : b.bark > 0 ? 1 : 0; b.idle = idle ? b.idle + dt : 0; s.dir.z = damp(s.dir.z, peck, id === 'urchin' ? 7 : 14, dt); s.dir.w = damp(s.dir.w, id === 'sea-lion' ? 1 : id === 'frog' || id === 'froglet' ? 0 : 1, 6, dt); return true;
}
