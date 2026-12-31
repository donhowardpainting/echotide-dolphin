import { Color, Vector3, type WebGLRenderTarget } from 'three';
import { COUNTRIES, type Climate } from '../core/countries';
import { ChaseCamera } from '../core/ChaseCamera';
import { discovery } from '../core/discoveries';
import { isInsect } from '../core/forms';
import { G, setClimate } from '../core/globals';
import { typing, type Ctl } from '../core/Input';
import { clamp, damp, lerp, rng, smooth, wrapPi } from '../core/math';
import { CENTRE } from '../core/regions';
import { Creature, rigOf, type Env } from '../creatures/Creature';
import type { Game } from '../game/Game';
import { world } from '../core/WorldState';
import { Doorway, RING } from './Doorway';
import { HOLLOW, IN_HOLLOW } from './fungi';
import { Solids } from '../worlds/Solids';
import { HOLLOW_LIGHT } from './glow';
import { HollowHUD } from './HollowHUD';
import { EXIT, GROTTO, HollowScene, LANDING, REACH, ROOF } from './HollowScene';
import { SPECIES, type Kind } from './species';

/** What a press meant, before the Hollow is asked whether it wants it. */
export type Verb = 'become' | 'ability' | 'strike' | 'jump' | 'dash' | 'sink' | 'slot1' | 'slot2' | 'rise' | 'dive' | 'sea';
export interface FungiStats { inside: boolean; species: { id: string; name: string; near: number; far: number; all: number }[]; kinds: number; instances: number; calls: number; triangles: number; fps: number; found: number; total: number; network: { nodes: number; edges: number; pulses: number; running: boolean; reached: number; awake: number; revealed: string[] }; slime: { cups: number; linked: number; flakes: number; cover: number; ticks: number; solved: boolean; gate: boolean; msPerTick: number }; clouds: number; bounces: number; touched: number; puffs: number }
/** A night sky for the bodies down there to be lit by. */
const CAVE: Climate = { ...COUNTRIES.bahamas, sky: { ...COUNTRIES.bahamas.sky, zenith: [0.10, 0.09, 0.20], horizon: [0.05, 0.16, 0.15], haze: [0.03, 0.09, 0.09], light: [0.62, 0.72, 0.62], sun: [0.24, 0.93, 0.28], cloud: 0 } };
/** Nothing in the Hollow but its own walls, which it sees to itself. */ const BARE = new Solids(); BARE.paved = true;
const HOLD: Ctl = { x: 0, y: 0, boost: false }, V = new Vector3(), GOLD = new Color('#ffd27a'), TEAL = new Color('#7ff3e0'), RAY = new Vector3();

/**
 * The Hollow, seen from the game: the ways in and out of it, who you are while you are there, and what there is to do. It is a place of its
 * own beside the sea, which waits exactly as it was left. Built the first time somebody goes.
 */
export class FungiWorld {
  inside = false; readonly hud: HollowHUD; private made: HollowScene | null = null; private readonly bodies = new Map<string, Creature>(); private now: Creature | null = null; readonly chase = new ChaseCamera(); private env!: Env; readonly door: Doorway; private calls = 0; private tris = 0;
  /** Doors are shut behind you until you have moved away. */ private armed = true; private going = false; private via: 'ring' | 'roots' | null = null; private idle = 0; private slow = 0; private chimeT = 0; private beat = 0; private ran = -99; private rung = 0; private bounceT = 9; private run = 0; private rise = 0; private hinted = false; private still = 0;
  bounces = 0; touched = 0; rush = 0; private readonly padAt = new Map<object, number>();
  constructor(private readonly g: Game) {
    this.hud = new HollowHUD(g.hud.root); const H = this.hud; H.onGesture = () => g.input.onGesture(); H.onPulse = () => this.pulse(); H.onOat = () => this.oat(); H.onLeave = () => this.leave(); this.door = new Doorway(g.reef.scene, g.seed);
    /* Down here these keys would call up things that live in the sea. */ addEventListener('keydown', (e) => { if (!this.inside || (e.code === 'KeyT' && g.input.chatty()) || typing(e.target) || g.sheet || g.quest.photo.open || e.metaKey || e.ctrlKey || e.altKey || !['KeyT', 'KeyU', 'KeyY', 'KeyB', 'KeyP', 'KeyN', 'Backquote', 'BracketLeft', 'BracketRight'].includes(e.code)) return; e.stopImmediatePropagation(); if (!e.repeat && e.code === 'KeyT') this.oat(); }, true);
  }
  // ------------------------------------------------------------ what the game asks
  /** The body you are in, down there. */ get body() { return this.inside ? this.now : null; }
  /** Its camera and its floor, for whoever needs a picture of the place. */ get here() { return this.inside && this.made ? { cam: this.made.cam, ground: (x: number, z: number) => this.made!.ground(x, z) } : null; }
  get scene() { return (this.made ??= this.build()); }
  /** For the pill at the top. */ get label() { return this.inside ? { name: HOLLOW.name, short: HOLLOW.short, color: HOLLOW.color, on: true } : null; }
  get sound() { const b = this.now!; return { form: b.form, world: 'micro' as const, above: true, speed: clamp(b.speed / b.m.boost, 0, 1), stride: 0, depth: 0, hidden: document.hidden, shore: 0, wings: b.beat, whirl: 0 }; }
  get found() { return IN_HOLLOW.filter((d) => this.g.earth.log.has(d.id)).length; }
  /** Give the Hollow first refusal of a press. @returns true if it was meant for it. */
  take(v: Verb): boolean {
    if (!this.inside) return false; const g = this.g; switch (v) {
      case 'become': if (this.over) this.oat(); else if (this.byExit) this.leave(); else this.pulse(); break; case 'ability': case 'slot1': this.pulse(); break; case 'strike': case 'slot2': this.oat(); break;
      case 'dash': this.now!.burst.ask(); break; case 'rise': this.leave(); break; case 'sea': g.hud.toast('That belongs to the sea', 'Leave the Hollow first'); break; default: break; } return true;
  }
  /** A tap or a click: on the dish, a flake falls there. */
  tap(x: number, y: number) {
    if (!this.inside) return false; const s = this.scene, c = s.cam, D = s.dish; RAY.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2, 0.5).unproject(c).sub(c.position).normalize(); if (RAY.y < -0.02) { const t = (D.y - c.position.y) / RAY.y, at = t > 0 && t < 7 ? D.under(c.position.x + RAY.x * t, c.position.z + RAY.z * t) : null; if (at) { this.feed(at[0], at[1]); return true; } } return true;
  }

  // ------------------------------------------------------------ coming and going
  private build() {
    const g = this.g, s = new HollowScene(g.seed, clamp(g.detail, 0.4, 1)), R = rng(g.seed ^ 9), none = () => {}; this.env = { view: { yaw: 0, pitch: 0 }, t: 0, ter: g.reef.ter, flora: g.reef.flora, rnd: R, surf: () => -90, ground: (x, z) => s.ground(x, z), solids: () => BARE, perches: () => [], splash: none, trick: none, landed: none, thread: none, dashed: (c) => { g.audio.dash(c.form); g.feel('dash', 0.6); }, lift: () => 0, wake: () => 0, moment: none };
    this.chase.floor = (x, z) => s.ground(x, z); this.chase.gap = 0.06; s.web.onReach = (n) => { const i = s.web.nodes.indexOf(n); s.spark(i, n.hidden ? GOLD : TEAL, n.hidden ? 1.8 : 1.1); const d = Math.hypot(n.x - this.now!.pos.x, n.z - this.now!.pos.z); if (d < 9 || n.hidden) this.ring(this.rung++ % 9); s.spores.puff(n.x, n.y + 0.1, n.z, 8, 0.7, n.hidden ? GOLD : TEAL); if (n.hidden && s.wake(n.hidden)) { g.audio.orb(); g.hud.toast('Something has woken', 'The message reached a fungus asleep in the ground'); } };
    s.web.onAll = () => { if (!g.earth.log.has('wood-wide-web')) this.find('wood-wide-web'); }; s.dish.sim.onLink = (f) => { this.ring(f.cup ? 4 + s.dish.sim.linked : 2); if (f.cup) { s.spores.puff(s.dish.x + f.x * 1.5, s.dish.y + 0.1, s.dish.z + f.y * 1.5, 14, 0.8, GOLD); g.feel('trick', 0.5); } };
    s.dish.sim.onSolve = () => { s.unlock(); s.spores.puff(s.dish.x, s.dish.y + 0.2, s.dish.z, 60, 1.7, GOLD); s.spores.puff(GROTTO.x, s.ground(GROTTO.x, GROTTO.z) + 0.6, GROTTO.z, 40, 1.3, GOLD); g.audio.fanfare(1); if (!this.find('slime-mold')) g.hud.toast('Every cup joined', 'Another short, strong network'); }; return s;
  }
  /** Bring back whatever has been done here before. */
  private restore(s: HollowScene) { const has = (id: string) => this.g.earth.log.has(id); if (has('slime-mold') && !s.gate) { s.dish.finish(); s.unlock(true); } if (has('wood-wide-web') && s.web.goal < 1) { s.web.goal = s.web.awake = 1; for (const id of Object.keys(s.sleepers)) s.wake(id, true); } for (const id of Object.keys(s.sleepers)) if (has(id)) s.wake(id, true); }
  /** Go down behind a veil, from wherever you are. */
  enter(via: 'ring' | 'roots' | null = null) { if (this.inside || this.going) return; const E = this.g.earth; E.afloat(() => { this.going = true; this.g.audio.shift(true, 1); E.behind('#10241f', () => this.arrive(via), () => { this.going = false; }); }); }
  /** The same without the journey. */
  arrive(via: 'ring' | 'roots' | null = null) {
    const g = this.g; this.going = false; if (this.inside) return; g.earth.still(); g.quest.hunt.dismiss(); g.pod.stop(true); const s = this.scene; this.via = via; this.restore(s); const f = isInsect(g.body.form) ? g.body.form : 'butterfly'; let b = this.bodies.get(f); if (!b) { b = new Creature(f, 900 + this.bodies.size, this.env.rnd); b.player = true; this.bodies.set(f, b); s.scene.add(b.skin.mesh); } for (const o of this.bodies.values()) o.skin.mesh.visible = o === b;
    this.now = b; this.inside = true; g.target = null; g.hud.clearToast(); this.stand(LANDING.x, s.ground(LANDING.x, LANDING.z) + 0.75, LANDING.z, 0); this.idle = this.slow = this.rush = 0; this.armed = false; this.ran = -99; g.earth.hud.banner(HOLLOW.name, HOLLOW.color); if (!g.staging) { g.audio.arrive('shallows'); g.hud.toast(isInsect(g.body.form) ? HOLLOW.name : 'You take wing as a butterfly', 'A world of fungi, as big as a forest from down here'); } this.shown(); g.dirty = 3; g.clock.reset();
  }
  private stand(x: number, y: number, z: number, yaw: number, pitch = 0) { const b = this.now!; b.place(x, y, z, yaw); b.pitch = pitch; b.pose(0.016); this.chase.portrait = clamp((1.25 - innerWidth / innerHeight) / 0.8, 0, 1); this.chase.snap(rigOf(b), yaw, pitch * 0.8); this.eye(); }
  /** Up and out, to where you came in, and `then` on to somewhere else. */
  leave(then?: () => void) { if (!this.inside || (this.going && !then)) return; const E = this.g.earth; this.g.audio.shift(false, 1); E.behind('#bfe9d6', () => { this.quit(); then?.(); }, () => { this.going = false; }); this.going = true; }
  /** Out at once. The sea is just as it was. */
  quit() {
    if (!this.inside) return; const g = this.g, b = g.body; this.inside = false; this.armed = false; this.going = false; if (g.earth.abroad) G.host = null; else g.reef.bind(); if (this.via === 'ring' && isInsect(b.form)) { const x = this.door.x + 1.9, z = this.door.z; b.place(x, g.reef.groundAt(x, z) + 0.7, z, -Math.PI / 2); } else if (this.via === 'roots') { b.yaw += Math.PI; b.place(b.pos.x - Math.sin(b.yaw) * 3.5, Math.min(b.pos.y, -1.6), b.pos.z - Math.cos(b.yaw) * 3.5, b.yaw); } g.snapCam(); g.earth.hud.hush(); this.shown(); g.dirty = 3; g.clock.reset();
  }
  /** From the codex: to one of the places down there. */
  visit(id: string) { const go = () => { this.arrive(); if (id !== HOLLOW.id) this.face(id); }; if (this.inside) { this.g.earth.behind('#10241f', go); return; } this.g.earth.afloat(() => { this.g.audio.shift(true, 0.8); this.g.earth.behind('#10241f', go); }); }
  /** Stand in front of something, looking at it; `far` metres off, or where it is best seen from. */
  face(id: string, far?: number) {
    const d = discovery(id); if (!d?.hollow || !this.inside) return false; const s = this.scene, [x, z] = d.at, y = s.ground(x, z) + d.rise, a = d.view[0], m = far ?? d.view[1], px = x + Math.sin(a) * m, pz = z - Math.cos(a) * m, py = Math.max(y + (d.view[2] ?? 0.3), s.ground(px, pz) + 0.25); this.stand(px, py, pz, Math.atan2(Math.sin(a), -Math.cos(a)), clamp(Math.atan2(y - py, m), -0.6, 0.6)); this.now!.speed = 0; this.armed = false; this.still = 1.5; this.g.dirty = 3; return true;
  }
  private find(id: string) {
    const g = this.g, d = discovery(id); if (!d || !g.earth.log.find(id)) return false; g.earth.hud.found(d, g.earth.log.count, g.earth.log.total); g.audio.fanfare(1); g.audio.orb(); g.feel('rank', 0.7); g.journal.add(250); g.kits.earn(10); const s = this.scene, y = s.ground(d.at[0], d.at[1]); s.spores.puff(d.at[0], y + d.rise * 0.6, d.at[1], 34, 1.4, GOLD); return true;
  }
  /** For review: go there and have it found. */
  goto(id: string, discover = true) { const d = discovery(id); if (!d?.hollow) return false; this.arrive(); const s = this.scene; if (discover) { if (id in s.sleepers) s.wake(id, true); if (id === 'wood-wide-web') s.web.goal = 1; if (id === 'slime-mold' || id === 'armillaria') { if (!s.dish.sim.solved) s.dish.finish(); s.unlock(true); } } this.face(id, discover ? undefined : d.r + 1.2); if (discover) this.find(id); return true; }

  // ------------------------------------------------------------ things to do
  private get over() { const b = this.now!, D = this.scene.dish; return b.pos.y < D.y + 1.7 && b.pos.y > D.y - 0.2 ? D.under(b.pos.x, b.pos.z) : null; }
  private get byExit() { const p = this.now!.pos; return Math.hypot(p.x - EXIT.x, p.z - EXIT.z) < 1.5; }
  /** Touch the nearest node, and let the message run. */
  pulse(reach = 2.4) {
    if (!this.inside) return false; const s = this.scene, W = s.web, i = W.near(this.now!.pos, reach); if (i < 0) { this.g.hud.toast('No node within reach', 'Fly to where the glowing threads meet'); return false; } if (W.running) return false; const n = W.nodes[i]; W.pulse(i); this.ran = HOLLOW_LIGHT.uT.value; this.rung = 0; s.spores.puff(n.x, n.y + 0.1, n.z, 26, 1.1, TEAL); this.g.audio.orb(); this.g.feel('sonar', 0.8); this.g.dirty = 3; return true;
  }
  oat() { if (!this.inside) return false; const at = this.over; if (!at) { this.g.hud.toast('The oats are for the slime mold', 'Fly over the old stump, then let one fall'); return false; } return this.feed(at[0], at[1]); }
  /** Put a flake at this place on the dish, -1..1 each way. */
  feed(u: number, v: number) { const D = this.scene.dish; if (D.sim.solved) { D.sim.reset(); this.g.hud.toast('A fresh start', 'Can you join the cups with fewer oats?'); return true; } if (!D.feed(u, v)) { this.g.audio.spent(); if (!this.hinted) { this.hinted = true; this.g.hud.toast('Not there', 'It keeps out of the light, and away from food already laid'); } return false; } this.g.audio.crunch(0.1); this.g.dirty = 3; return true; }
  private ring(n: number) { if (this.chimeT > 0) return; this.chimeT = 0.085; this.g.audio.chime(clamp(n, 0, 10)); }

  // ------------------------------------------------------------ time
  /** @returns true if you are in the Hollow, and the sea should wait. */
  step(dt: number, ctl: Ctl): boolean {
    const g = this.g; if (!this.inside) { this.doors(); return false; } const s = this.scene, b = this.now!, p = b.pos, I = g.input; if (ctl.direct) { const a = I.spendAim(dt); if (a.on || a.x || a.y) ctl = { ...ctl, aim: a }; } G.uTime.value += dt; this.env.t = G.uTime.value; this.chimeT -= dt; this.bounceT += dt;
    // Left alone it hovers; the stick and the boost take it wherever you like, faster than a butterfly has any right to.
    const steer = Math.hypot(ctl.x, ctl.y) > 0.08 || !!ctl.aim || ctl.boost, held = I.viewing; this.idle = steer ? 0 : this.idle + dt; if (steer) this.still = 0; else this.still = Math.max(0, this.still - dt); this.slow = damp(this.slow, this.still > 0 ? 1.4 : this.idle > 0.8 ? 1.15 : 0, steer ? 9 : 1.6, dt);
    const far = Math.hypot(p.x, p.z), out = Math.atan2(-p.x, -p.z), home = smooth(REACH - 1.4, REACH, far) * Number(-Math.sin(b.yaw) * p.x - Math.cos(b.yaw) * p.z > 0), c: Ctl = { ...ctl, slow: Math.max(ctl.slow ?? 0, this.slow) }; if (home > 0) { c.aim = undefined; c.x = lerp(c.x, clamp(wrapPi(out + Math.PI - b.yaw) * -1.6, -1, 1), home); }
    const was = p.y; b.step(dt, steer || home > 0 ? c : { ...HOLD, direct: ctl.direct, slow: this.slow }, this.env); p.addScaledVector(b.vel, dt * (0.95 + 0.25 * b.boostK) * (1 - Math.min(1, this.slow) * 0.6)); this.bump(dt, was); b.skin.mesh.position.copy(p); HOLLOW_LIGHT.uMe.value.set(p.x, p.y + 0.05, p.z, 1);
    this.brush(); s.step(dt); const D = s.dish, near = Math.hypot(p.x - D.x, p.z - D.z) < 5.5; D.step(dt, near); const cloud = s.spores.step(dt, p); if (cloud) { this.ring(5 + (this.run++ % 5)); s.spores.puff(p.x, p.y, p.z, 20, 0.9, cloud.c); g.feel('pulse', 0.4); }
    { const W = s.web; if (!W.running && HOLLOW_LIGHT.uT.value - this.ran > 16 && W.near(p, 0.4) >= 0) this.pulse(0.45); W.show(W.goal >= 1 && !D.sim.solved && !s.gate ? 1 : 0); } if (!g.staging) this.look(); if (this.byExit) { if (this.armed && Math.hypot(p.x - EXIT.x, p.z - EXIT.z) < EXIT.r * 0.8 && !g.hold) this.leave(); } else this.armed = true;
    const C = this.chase, rig = rigOf(b), zoom = b.boostK * 0.7 + b.burst.surge * 0.7; C.portrait = clamp((1.25 - innerWidth / innerHeight) / 0.8, 0, 1); C.lead = b.turnV; C.pace = b.jolt.y > 1 ? 1 : 0; if (ctl.direct) C.follow(dt, rig, { yaw: b.yaw, pitch: b.pitch, roll: b.roll, boost: zoom, turn: I.spendTurn(dt), held }); else { C.lookX = damp(C.lookX, -I.look.x * 0.9, 12, dt); C.lookY = damp(C.lookY, I.look.y * 0.5, 12, dt); C.step(dt, rig, b.yaw, b.pitch, b.roll, zoom); } C.swing(dt, this.idle > 5 && this.still <= 0 && !held ? rig.cine * 0.6 : 0, steer ? 4.5 : 0.7); this.eye(); this.rush = b.burst.surge * 0.4 + b.boostK * 0.12; return true;
  }
  /** Stems, logs, the dish, the roof, the roots over the grotto, and caps that throw you back into the air. */
  private bump(dt: number, was: number) {
    const s = this.scene, b = this.now!, p = b.pos, far = Math.hypot(p.x, p.z), r = 0.045, shove = (x: number, z: number, d: number) => { const dx = p.x - x, dz = p.z - z, m = Math.hypot(dx, dz); if (m >= d || m < 1e-5) return; const k = (d - m) / m; p.x += dx * k; p.z += dz * k; }; if (far > REACH) { p.x *= REACH / far; p.z *= REACH / far; } const top = ROOF - (far * far) / 34; if (p.y > top) { p.y = damp(p.y, top, 12, dt); b.jolt.y = 0; if (b.pitch > 0) b.pitch = damp(b.pitch, -0.1, 5, dt); }
    for (const o of s.posts) if (p.y < o.y + r) { if (Math.hypot(p.x - o.x, p.z - o.z) >= o.r + r) continue; if (p.y > o.y - 0.06 && was >= o.y) p.y = o.y + r; else shove(o.x, o.z, o.r + r); } if (!s.gate) { const y = p.y - s.ground(GROTTO.x, GROTTO.z), k = y < 1.8 ? GROTTO.r * Math.sqrt(1 - (y / 1.8) ** 2 * 0.95) + 0.09 : 0; if (k) shove(GROTTO.x, GROTTO.z, k); } const low = s.ground(p.x, p.z) + 0.07; if (p.y < low) p.y = low;
    for (const q of s.pads) { const d = Math.hypot(p.x - q.x, p.z - q.z); if (d > q.r) continue; const h = q.r / 0.46, face = q.y - 0.22 * h * (d / q.r) ** 2, under = q.y - 0.30 * h; if (p.y > face + 0.035 || p.y < under) continue; if (was < under + 0.02) { p.y = under - 0.005; b.vel.y = Math.min(0, b.vel.y); if (b.pitch > 0) b.pitch = damp(b.pitch, -0.05, 8, dt); continue; } p.y = Math.max(p.y, face + 0.035); if (G.uTime.value - (this.padAt.get(q) ?? -9) < 0.3) continue; this.padAt.set(q, G.uTime.value); this.spring(q); }
  }
  private spring(q: HollowScene['pads'][number]) {
    const s = this.scene, b = this.now!, g = this.g; this.rise = this.bounceT < 3.4 ? this.rise + 1 : 0; this.bounceT = 0; this.bounces++; b.jolt.y = q.kick; if (b.pitch < 0.1) b.pitch = 0.28; b.pitV = 0; s.touch(q.kind, q.i); s.spores.puff(b.pos.x, b.pos.y - 0.03, b.pos.z, q.kind === 'agaric' ? 34 : 18, 1.0, new Color(SPECIES[q.kind].coat.glow).lerp(GOLD, 0.4)); this.chimeT = 0; this.ring(this.rise * 2); g.audio.dash(b.form); g.feel('dash', 0.8); if (this.rise === 4) { g.hud.toast('Five in a row', 'Up the spring caps. +150'); g.journal.add(150); }
  }
  /** Whatever a wing touches lights up, and sings a little. A few at a time, so it costs nothing. */
  private brush() {
    const s = this.scene, p = this.now!.pos, t = HOLLOW_LIGHT.uT.value, K = Object.keys(SPECIES) as Kind[]; for (let n = 0; n < 4; n++) { const k = K[this.beat++ % K.length], S = SPECIES[k], at = s.groves[k].at; for (let i = 0; i < at.length; i++) { const o = at[i], dx = o.x - p.x, dz = o.z - p.z, r = S.wide * o.s + 0.11; if (dx * dx + dz * dz > r * r || o.grow < 0.5 || t - o.touched < 2.6) continue; const y = p.y - o.y; if (y < -0.1 || y > o.s * 1.02 + 0.09 || (k === 'prototaxites' && y > o.s)) continue; s.touch(k, i); this.touched++; this.ring(S.note + (i % 3)); if (k === 'puffball') s.spores.puff(o.x, o.y + o.s, o.z, 40, 0.9 + o.s, new Color('#ffeebb').multiplyScalar(0.8)); else if (o.s > 0.14) s.spores.puff(o.x, o.y + o.s * 0.8, o.z, 5, 0.4, new Color(S.coat.glow)); } }
  }
  private look() { const s = this.scene, p = this.now!.pos, L = this.g.earth.log; for (const d of IN_HOLLOW) { if (!d.r || L.has(d.id) || (d.id in s.sleepers && s.sleepers[d.id].grow < 0.9) || (d.id === 'armillaria' && !s.gate)) continue; if (Math.hypot(p.x - d.at[0], (p.y - s.ground(d.at[0], d.at[1]) - d.rise) * 0.6, p.z - d.at[1]) < d.r) this.find(d.id); } }
  /** Both ways down from the island and the sea around it. */
  private doors() {
    const g = this.g; if (g.dir.world !== 'ocean' || g.earth.abroad || g.busy || g.staging || g.hold || this.going || g.earth.crossing.rising || /* nobody is steering: it only wandered by */ g.body.roam !== null) return; const b = g.body, p = b.pos, M = g.reef.island.meadow; this.door.place(M.x + 0.6, M.z - 2.5, (x, z) => g.reef.groundAt(x, z)); const D = this.door, ring = Math.hypot(p.x - D.x, p.z - D.z), roots = discovery('mangrove-fungi')!, far = Math.hypot(p.x - CENTRE.x - roots.at[0], p.y + roots.depth, p.z - CENTRE.z - roots.at[1]);
    if (ring > RING * 1.6 && far > 3.2) { this.armed = true; if (ring < 4.5 && p.y > 0 && !this.hinted) { this.hinted = true; g.hud.toast('A ring of glowing mushrooms', 'Fly into the middle of it'); } return; } if (!this.armed) return; if (b.flyer && ring < RING * 0.85 && p.y < D.y + 4.4) this.enter('ring'); else if (!b.flyer && !b.air && far < 1.5 + Math.min(1.5, b.size * 0.3)) this.enter('roots');
  }
  private eye() { const s = this.scene, c = s.cam, b = this.now!; this.chase.apply(c, b.pos); c.near = 0.012; const p = c.position, r = Math.hypot(p.x, p.z), low = s.ground(p.x, p.z) + 0.05; if (r > 11.3) { p.x *= 11.3 / r; p.z *= 11.3 / r; } if (p.y < low) p.y = low; c.updateMatrixWorld(); }

  // ------------------------------------------------------------ the picture
  /** Draw the Hollow in place of the sea. @returns false if you are not there. */
  draw(rt: WebGLRenderTarget, aspect: number, dt = 1 / 60) {
    if (!this.inside) { this.door.prepare(this.g.reef.cam, !this.g.earth.abroad); return false; } const g = this.g, s = this.scene; g.reef.bind(); world.bind('none'); g.earth.dim(); setClimate(CAVE); G.host = this; G.uShadowM.value.makeScale(0, 0, 0); G.uShadowM.value.elements[12] = 9; G.uShadowM.value.elements[13] = 9; s.dish.paint(dt); s.prepare(aspect); g.r.setRenderTarget(rt); g.r.render(s.scene, s.cam); this.calls = g.r.info.render.calls; this.tris = g.r.info.render.triangles; return true;
  }
  private shown() { this.frame(); this.g.hud.root.classList.toggle('hollow', this.inside); }
  /** The next thing worth doing. */
  private get goal(): [string, number, number] {
    const s = this.scene, L = this.g.earth.log, W = s.web, S = s.dish.sim; if (!L.has('wood-wide-web')) return W.running ? ['The message is on its way', W.reached, W.nodes.length] : ['Touch a glowing node to wake the network', W.reached, W.nodes.length]; if (!S.solved && !L.has('slime-mold')) return [S.linked ? `Feed the slime mold. ${S.linked} of 5 cups joined` : 'Follow the gold thread, and feed the slime mold', S.linked, 5]; if (!L.has('armillaria')) return ['The roots have let go. See what they hid', 5, 5]; const n = this.found, of = IN_HOLLOW.length; return n < of ? [`${of - n} more ${of - n === 1 ? 'fungus' : 'fungi'} to find here`, n, of] : ['You have found everything in the Hollow', n, of];
  }
  frame() {
    const g = this.g; if (!this.inside) { this.hud.frame({ on: false, who: '', goal: '', done: 0, of: 1, hint: '', oat: '', canPulse: false, canOat: false, touch: false }); return; } const s = this.scene, over = !!this.over, node = !s.web.running && s.web.near(this.now!.pos, 1.5) >= 0, [goal, done, of] = this.goal, S = s.dish.sim;
    this.hud.frame({ on: true, who: `${g.hud.root.classList.contains('compact') ? '' : `${g.nameOf(this.now!.form)} in the Hollow · `}${this.found}/${IN_HOLLOW.length} found`, goal, done, of, hint: this.byExit ? 'Fly into the light to leave' : over ? (S.solved ? 'Every cup is joined' : S.flakes.some((f) => !f.linked) ? 'It has smelled the food' : 'Lead it from cup to cup, round the light') : node ? 'A node. Send a message along the threads' : '', oat: over && S.solved ? 'Start again' : 'Drop an oat', canPulse: node && !over, canOat: over, touch: g.input.touchMode });
  }
  get stats(): FungiStats {
    const s = this.scene, species = s.kinds, W = s.web, S = s.dish.sim; return { inside: this.inside, species, kinds: species.filter((k) => k.all > 0).length, instances: species.reduce((n, k) => n + k.all, 0), calls: this.calls, triangles: this.tris, fps: Math.round(this.g.fps), found: this.found, total: IN_HOLLOW.length, network: { nodes: W.nodes.length, edges: W.edges.length, pulses: W.pulses, running: W.running, reached: W.reached, awake: W.awake, revealed: Object.keys(s.sleepers).filter((k) => s.sleepers[k].up) }, slime: { cups: S.cups.length, linked: S.linked, flakes: S.flakes.length, cover: S.cover, ticks: S.ticks, solved: S.solved, gate: s.gate, msPerTick: +s.dish.cost.toFixed(2) }, clouds: s.spores.passed, bounces: this.bounces, touched: this.touched, puffs: s.spores.puffs };
  }
  /** For review: fly from here to there, and be there. */ moveTo(x: number, up: number, z: number, yaw = this.now?.yaw ?? 0, pitch = 0) { if (!this.inside) return false; this.stand(x, this.scene.ground(x, z) + up, z, yaw, pitch); this.now!.speed = 0; this.still = 1.5; this.g.dirty = 3; V.copy(this.now!.pos); return V.toArray(); }
}
