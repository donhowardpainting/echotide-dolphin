import { CanvasTexture, ConeGeometry, LatheGeometry, LinearFilter, Mesh, SRGBColorSpace, Sprite, SpriteMaterial, Vector2, Vector3, Vector4, type BufferGeometry, type PerspectiveCamera, type Scene } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { footOf } from '../animals/Locomotion';
import type { OceanForm } from '../core/forms';
import { seaMaterial } from '../core/materials';
import { clamp, damp, lerp, smooth, TAU, wrapPi } from '../core/math';
import { still } from '../core/motion';
import { Creature, MOTION } from '../creatures/Creature';
import { Beast, BUILDS } from '../eras/Beast';
import type { MultiplayerClient, Player } from './MultiplayerClient';
import { quickChat, type QuickChatId } from './quickChat';
import { ageOf, look, rgb, speciesOf } from './remoteLook';

const ERA = new Set(['lion', 'bat', 'trex', 'velociraptor', 'pteranodon', 'mosasaurus']);
const /** Seconds a phrase stays up. */ SAY = 4.5, /** Metres: closer than this is a stride, further is a jump to somewhere else. */ LEAP = 40, /** How far ahead of the last word a body may be carried, in seconds. */ AHEAD = 0.25, /** Metres: names fade from here to there. */ FADE: [number, number] = [240, 640], /** Metres: a name is full size up close, and a little smaller, never small, from here to there. */ SHRINK: [number, number] = [50, 260], /** Pixels between a body and its name. */ LIFT = 12;
const /** Seconds a newcomer takes to grow out of a glimmer. */ ARRIVE = 0.8, /** When their name starts to show, and how long it takes. */ NAMED = 0.55, NAMING = 0.45, /** Seconds a phrase takes to pop up, and to fade. */ POP = 0.36, GONE = 0.7;
/** Past 1 by a tenth of the way, and back to it. */ const spring = (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2;
const AIRBORNE = new Set(['porpoise', 'breach']), WALKING = new Set(['hop', 'walk', 'run', 'creep', 'rest', 'haul-out', 'flutter']), GRIPPING = new Set(['crawl', 'rest', 'camouflage']);
const FONT = '"Avenir Next", Avenir, "Segoe UI", "Nunito Sans", Roboto, "Helvetica Neue", Arial, sans-serif';

/** The body that is drawn, whichever kind of thing it is. */
interface Body { readonly kind: 'creature' | 'beast' | 'plain'; readonly mesh: Mesh; /** Metres, nose to tail. */ readonly size: number; /** Where its aura is set, if its skin can wear one. */ readonly veil?: Vector4; pose(dt: number, r: Remote, p: Player): void; free(): void }
const seedOf = (id: string) => { let h = 7; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0; return Math.abs(h) % 9973; };

/** An animal of the sea, moved by hand: its own shape, skin and swim, with none of its instincts. */
function creature(p: Player): Body {
  const c = new Creature(p.form as OceanForm, seedOf(p.id), Math.random), age = ageOf(p.form, p.stage); if (age) c.age(age);
  return { kind: 'creature', mesh: c.skin.mesh, size: c.size, veil: c.skin.veil, free: () => { for (const m of new Set([c.skin.mesh.material, ...c.skin.worn.values()])) m.dispose(); /* the shape itself is shared with every other one of its kind */ }, pose: (dt, r, p) => {
    const m = c.m, a = p.action, go = clamp(r.speed / m.cruise, 0, 1), fast = clamp((r.speed - m.cruise) / Math.max(0.01, m.boost - m.cruise), 0, 1), L = look(p.camo, p.color), s = c.skin; c.pos.copy(r.pos); c.vel.copy(r.vel); c.yaw = r.yaw; c.pitch = r.pitch; c.speed = r.speed; c.turnV = r.turn; c.boostK = fast; c.roll = damp(c.roll, clamp(r.turn / m.turn, -1.2, 1.2) * m.bank, 4, dt);
    c.air = AIRBORNE.has(a); c.ashore = c.gait === 'both' && WALKING.has(a); c.paddling = a === 'crab-swim'; c.grounded = a !== 'hop' && a !== 'flutter' && !c.paddling; c.buried = damp(c.buried, a === 'burrow' ? 1 : 0, 6, dt); const squeeze = (end: number) => { const u = (c.phase / TAU) % 1; return u < end ? smooth(0, end, u) : 1 - smooth(end, 1, u); };
    if (c.gait === 'crab') { c.phase += dt * (c.paddling ? 20 + 16 * go : m.beat * Math.min(1.4, r.speed * 1.35)); const k = 1 / Math.max(r.speed, 0.05), sn = Math.sin(r.yaw), cs = Math.cos(r.yaw); s.dir.x = damp(s.dir.x, clamp((r.vel.x * cs - r.vel.z * sn) * k, -1, 1), 10, dt); s.dir.y = damp(s.dir.y, clamp((-r.vel.x * sn - r.vel.z * cs) * k, -1, 1), 10, dt); }
    else if (c.gait === 'foot' || c.ashore) c.phase += (r.speed * (footOf(c)?.stride ?? 15)) / Math.max(c.unitScale, 0.05) * dt; else if (c.gait === 'cocoon') c.phase += dt;
    else if (c.gait === 'drift') { c.phase += dt * m.beat * (2.6 + 1.6 * go + 3 * fast); c.pulse = damp(c.pulse, squeeze(0.3) * (0.45 + 0.55 * go), 18, dt); }
    else if (c.flyer) { const rest = a === 'perch', fold = a === 'dive-bomb', still = a === 'soar'; c.beat = damp(c.beat, rest ? 0.04 : fold ? 0 : still ? 0.05 : c.gait === 'insect' ? (p.form === 'butterfly' ? 0.92 : 0.5) : a === 'flap' ? 0.7 : 0.12, 5, dt); c.tuck = damp(c.tuck, fold ? 1 : 0, 5, dt); c.phase += dt * (rest ? 3 : m.beat + 4 * fast); }
    else if (c.soft) { const grip = p.form === 'octopus' && GRIPPING.has(a); c.stance = damp(c.stance, grip ? 1 : 0, 6, dt); if (grip) { c.pulse = damp(c.pulse, 0.3, 5, dt); c.phase += dt * (0.5 + (r.speed * 5.2) / Math.max(0.6, m.size)); } else { c.phase += dt * m.beat * (2 + 2.6 * go + 2.6 * fast); c.pulse = damp(c.pulse, squeeze(0.28) * (0.35 + 0.65 * go), 16, dt); } }
    else c.phase += (dt * m.beat * (2.2 + r.speed * (p.form === 'fish' ? 0.9 : p.form === 'whale' ? 0.42 : p.form === 'orca' ? 0.62 : 0.95))) / Math.sqrt(c.scale);
    s.veil.x = damp(s.veil.x, L.hidden ? 0.8 : 0, 3, dt); const K = s.camo; if (K.length) { const P = L.paint, w = P?.pattern; if (P) { K[0].set(...P.a, K[0].w); K[1].set(...P.b, K[1].w); } K[0].w = damp(K[0].w, P ? 1 : 0, 3, dt); K[1].w = damp(K[1].w, P?.rough ?? 0, 3, dt); K[2].set(damp(K[2].x, Number(w === 'mottled'), 3, dt), damp(K[2].y, Number(w === 'striped'), 3, dt), damp(K[2].z, Number(w === 'disruptive'), 3, dt), damp(K[2].w, Number(w === 'bioluminescent'), 3, dt)); }
    c.pose(dt);
  } };
}
/** The same for an animal of another age. */
function beast(p: Player): Body {
  const f = p.form as keyof typeof BUILDS, b = new Beast(f, BUILDS[f], seedOf(p.id), Math.random), m = b.m;
  return { kind: 'beast', mesh: b.skin.mesh, size: b.size, veil: b.skin.veil, free: () => b.skin.mesh.material.dispose(), pose: (dt, r, p) => {
    const a = p.action, run = clamp((r.speed - m.walk) / (m.run - m.walk), 0, 1); b.pos.copy(r.pos); b.vel.copy(r.vel); b.yaw = r.yaw; b.pitch = r.pitch; b.speed = r.speed; b.turnV = r.turn; b.roll = damp(b.roll, m.gait === 'ground' ? 0 : clamp(r.turn / m.turn, -1, 1) * 0.6, 4, dt); b.grounded = a !== 'hop' && a !== 'pounce'; b.crouch = damp(b.crouch, a === 'stalk' ? 1 : 0, 7, dt);
    if (m.gait === 'ground') { b.gallop = damp(b.gallop, smooth(m.walk * 1.5, m.run * 0.8, r.speed), 5, dt); b.stretch = damp(b.stretch, b.grounded ? 0 : 0.6, 9, dt); if (b.grounded) b.phase += ((TAU * Math.min(r.speed, m.burst)) / (m.stand * lerp(2.3, 5.4, b.gallop))) * dt; }
    else if (m.gait === 'air') { const fold = a === 'dive-bomb' || a === 'swoop'; b.tuck = damp(b.tuck, fold ? 1 : 0, 5, dt); b.beat = damp(b.beat, fold ? 0.05 : a === 'flap' ? 0.8 : a === 'soar' ? 0.05 : 0.3, 6, dt); b.phase += dt * m.beat * (1 + 0.6 * run); } else b.phase += dt * m.beat * (2 + (r.speed * 2.6) / Math.sqrt(b.size));
    b.skin.veil.x = damp(b.skin.veil.x, look(p.camo, p.color).hidden ? 0.8 : 0, 3, dt); b.pose(dt);
  } };
}
/** Somebody we have no model of: a lab creature, or an animal newer than this copy of the game. A smooth swimmer in their colour, 2.4 m long. */
function plain(): Body {
  const L = 2.4, rows = [[0, 1.2], [0.10, 1.14], [0.20, 0.92], [0.29, 0.55], [0.32, 0.15], [0.27, -0.3], [0.16, -0.75], [0.07, -1.05], [0, -1.2]].map(([r, y]) => new Vector2(r, y)), fin = (w: number, h: number, x: number, y: number, z: number, roll: number, sweep: number) => new ConeGeometry(w, h, 10).scale(0.16, 1, 1).rotateX(sweep).rotateZ(roll).translate(x, y, z);
  const parts: BufferGeometry[] = [new LatheGeometry(rows, 18).rotateX(-Math.PI / 2), fin(0.17, 0.42, 0, 0.42, 0.05, 0, 0.5), fin(0.14, 0.5, 0.42, -0.10, -0.32, -1.85, 0.5), fin(0.14, 0.5, -0.42, -0.10, -0.32, 1.85, 0.5), fin(0.14, 0.5, 0.24, 0, 1.16, -1.57, 0.6), fin(0.14, 0.5, -0.24, 0, 1.16, 1.57, 0.6)], geo = mergeGeometries(parts); for (const g of parts) g.dispose();
  const swim = new Vector4(0, 0, 0, 0), tint = new Vector3(0.24, 0.42, 0.52), veil = { value: 0 }, mat = seaMaterial({ coat: true, uniforms: { uSwim: { value: swim }, uTint: { value: tint }, uHide: veil }, vhead: 'uniform vec4 uSwim;', local: `float s = clamp((p.z + ${(L / 2).toFixed(2)}) / ${L.toFixed(2)}, 0., 1.1); p.y += uSwim.y * s * s * sin(uSwim.x - s * 2.6); p.x += uSwim.z * s * s * .22;`, fhead: 'uniform vec3 uTint; uniform float uHide;', frag: 'alb = mix(uTint, vec3(.74, .78, .76), smoothstep(-.02, -.16, vO.y) * .7); alb = mix(alb, vec3(.012), smoothstep(.055, .035, distance(vec3(abs(vO.x), vO.yz), vec3(.19, .05, -.86)))); alb = mix(alb, vec3(.20, .30, .28), uHide); gloss = .4;' });
  const mesh = new Mesh(geo, mat); mesh.frustumCulled = false; mesh.rotation.order = 'YXZ'; let roll = 0;
  return { kind: 'plain', mesh, size: L, free: () => { geo.dispose(); mat.dispose(); }, pose: (dt, r, p) => { const c = rgb(p.color); if (c) tint.set(...c); veil.value = damp(veil.value, look(p.camo, p.color).hidden ? 0.8 : 0, 3, dt); roll = damp(roll, clamp(r.turn, -1.2, 1.2) * 0.6, 4, dt); swim.x += dt * (2.4 + r.speed * 0.95); swim.y = 0.10 + 0.012 * Math.min(r.speed, 14); swim.z = damp(swim.z, clamp(r.turn, -1.3, 1.3), 4, dt); mesh.position.copy(r.pos); mesh.scale.setScalar(1); mesh.rotation.set(r.pitch, r.yaw, roll); } };
}
function embody(p: Player): Body {
  try { if (p.form !== 'custom' && Object.hasOwn(MOTION, p.form)) return creature(p); if (ERA.has(p.form)) return beast(p); } catch (e) { console.warn('Echotide: drawing a player as a plain swimmer', e); } return plain();
}

/** A line of words on a pill, the same size on the screen however far off it hangs. */
class Pill {
  readonly sprite: Sprite; private readonly tex: CanvasTexture; private readonly mat: SpriteMaterial; private readonly w: number; readonly h: number;
  constructor(parts: [text: string, color: string, weight: number, px?: number][], o: { px: number; h: number; fill: string; edge: string; order: number; shade: number }) {
    const c = document.createElement('canvas'), x = c.getContext('2d')!, K = clamp(devicePixelRatio || 1, 2, 3), pad = o.h * 0.42, font = (w: number, px = o.px) => `${w} ${px * K}px ${FONT}`; let w = pad * 2; const wide = parts.map(([t, , b, px]) => { x.font = font(b, px); return x.measureText(t).width / K; }); for (const n of wide) w += n; this.w = Math.ceil(w); this.h = o.h; c.width = (this.w + 4) * K; c.height = (this.h + 4) * K; x.scale(K, K);
    x.beginPath(); x.roundRect(2, 2, this.w, this.h, this.h / 2); x.fillStyle = o.fill; x.fill(); x.lineWidth = 2; x.strokeStyle = o.edge; x.stroke(); x.scale(1 / K, 1 / K); x.textBaseline = 'middle'; let at = 2 + pad; parts.forEach(([t, color, b, px], i) => { x.font = font(b, px); x.fillStyle = color; x.fillText(t, at * K, (this.h / 2 + 2.5) * K); at += wide[i]; });
    this.tex = new CanvasTexture(c); this.tex.colorSpace = SRGBColorSpace; this.tex.generateMipmaps = false; this.tex.minFilter = LinearFilter; this.mat = new SpriteMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false, fog: false }); this.mat.color.setScalar(o.shade); this.sprite = new Sprite(this.mat); this.sprite.frustumCulled = false; this.sprite.renderOrder = o.order;
  }
  /** Stand it on `at`, `up` pixels above. `px` is what one pixel comes to at a distance of 1. */
  place(at: Vector3, up: number, px: number, alpha: number, pop = 1) { const s = this.sprite, h = (this.h + 4) * pop; s.visible = alpha > 0.02; s.position.copy(at); s.scale.set((this.w + 4) * pop * px, h * px, 1); s.center.set(0.5, -up / h); this.mat.opacity = alpha; }
  free() { this.sprite.removeFromParent(); this.tex.dispose(); this.mat.dispose(); }
}

/** One other player: a body that glides between the moves we hear about, a name, and now and then something to say. */
class Remote {
  readonly pos = new Vector3(); readonly vel = new Vector3(); yaw = 0; pitch = 0; speed = 0; turn = 0; body: Body | null = null; tag: Pill | null = null; said: Pill | null = null; private sayT = 0; /** Seconds since they appeared. */ private here = 0; private key = ''; private name = ''; private n = -1; private at = 0; private readonly last = new Vector3(); private readonly head = new Vector3();
  constructor(readonly id: string) {}
  /** Work out how fast they are going from how far apart the last two words were. */
  private hear(p: Player) { if (p.n === this.n) return; const gap = (p.at - this.at) / 1000, first = this.n < 0; if (first || p.speed < 0.02 || gap > 0.7 || gap <= 0) this.vel.set(0, 0, 0); else { const v = GAP.set(p.x, p.y, p.z).sub(this.last).divideScalar(Math.max(gap, 0.03)); if (v.length() > Math.max(8, p.speed * 2)) v.setLength(Math.max(8, p.speed * 2)); this.vel.lerp(v, 0.6); } this.last.set(p.x, p.y, p.z); this.n = p.n; this.at = p.at; }
  frame(dt: number, p: Player, scene: Scene, cam: PerspectiveCamera, px: number, o: { muted: boolean; labels: boolean; species: string }) {
    if (!p.form) { this.bare(); return; } const fresh = !this.body; this.here = fresh ? 0 : this.here + dt; this.hear(p); const key = `${p.form}/${p.stage}`; if (key !== this.key) { this.strip(); this.key = key; this.body = embody(p); } const B = this.body!; if (B.mesh.parent !== scene) scene.add(B.mesh);
    const quiet = (performance.now() - this.at) / 1000, lead = quiet > 1.5 ? 0 : Math.min(quiet, AHEAD), goal = GOAL.set(p.x, p.y, p.z).addScaledVector(this.vel, lead);
    if (fresh || goal.distanceToSquared(this.pos) > LEAP * LEAP) { this.pos.copy(goal); this.yaw = p.yaw; this.pitch = p.pitch; this.speed = p.speed; this.turn = 0; } else { const k = 1 - Math.exp(-9 * dt), was = this.yaw; if (quiet < AHEAD) this.pos.addScaledVector(this.vel, dt); this.pos.lerp(goal, k); this.yaw = wrapPi(this.yaw + wrapPi(p.yaw - this.yaw) * k); this.pitch += wrapPi(p.pitch - this.pitch) * k; this.speed = damp(this.speed, quiet > 2.5 ? 0 : p.speed, 6, dt); if (dt > 0) this.turn = damp(this.turn, wrapPi(this.yaw - was) / dt, 6, dt); }
    B.pose(dt, this, p); this.arrive(B); this.words(dt, p, scene, cam, px, o, B);
  }
  /** Growing out of a glimmer of tidal light. It is done with size and the aura every skin already has, so nothing is compiled or shared: each body has a material of its own, let go of with it. */
  private arrive(B: Body) {
    const t = still() ? 1 : clamp(this.here / ARRIVE, 0, 1), V = B.veil; if (t < 1) B.mesh.scale.multiplyScalar(Math.max(0.02, 1 - (1 - t) ** 3)); /* the light outlasts the growing a little */ const glow = still() ? 0 : 1 - smooth(ARRIVE * 0.5, ARRIVE * 1.6, this.here); if (V) { V.z = glow > 0 ? 1 : 0; V.w = glow * 1.4; }
  }
  private words(dt: number, p: Player, scene: Scene, cam: PerspectiveCamera, px: number, o: { muted: boolean; labels: boolean; species: string }, B: Body) {
    const name = `${p.name}/${o.species}`; if (name !== this.name) { this.name = name; this.tag?.free(); const slim = innerWidth < 600, who: ConstructorParameters<typeof Pill>[0] = [[`@${p.name}`, '#ffffff', 800]]; /* on a phone a long name goes without its species, which anybody can see */ if (!slim || p.name.length <= 12) who.push([`  ${o.species}`, '#ffdf9e', 600, slim ? 13 : 15]); this.tag = new Pill(who, { px: slim ? 18 : 21, h: slim ? 32 : 36, fill: 'rgba(3, 16, 27, .92)', edge: 'rgba(108, 246, 255, .95)', order: 60, shade: 0.92 }); }
    const T = this.tag!; if (T.sprite.parent !== scene) scene.add(T.sprite); if (this.said && this.said.sprite.parent !== scene) scene.add(this.said.sprite); const at = this.head.copy(this.pos); /* up the screen, not only up the sea, so that from above it still clears the body; and further then, as the whole length of it shows */ const up = UP.setFromMatrixColumn(cam.matrixWorld, 1); at.addScaledVector(up, Math.max(0.05, B.size * (0.3 + 0.22 * (1 - clamp(up.y, 0, 1))))); const d = at.distanceTo(cam.position), a = !o.labels || o.muted ? 0 : 1 - smooth(FADE[0], FADE[1], d);
    const big = lerp(1, 0.8, smooth(SHRINK[0], SHRINK[1], d)); T.place(at, LIFT, px, a * (still() ? smooth(0, 0.15, this.here) : smooth(NAMED, NAMED + NAMING, this.here)), big); if (!this.said) return; this.sayT -= dt; if (this.sayT <= 0 || o.muted) { this.said.free(); this.said = null; return; } const age = SAY - this.sayT; this.said.place(at, LIFT + (T.h + 4) * big + 5, px, Math.max(a, o.labels ? 0.5 : 0) * smooth(0, 0.12, age) * smooth(0, GONE, this.sayT), age < POP && !still() ? lerp(0.4, 1, spring(age / POP)) : 1);
  }
  say(id: QuickChatId) { const q = quickChat(id); if (!q) return; this.said?.free(); this.sayT = SAY; this.said = new Pill([[`${q.icon} ${q.text}`, '#071e2e', 700]], { px: 15, h: 32, fill: 'rgba(247, 251, 249, .96)', edge: 'rgba(108, 246, 255, .9)', order: 61, shade: 0.8 }); }
  private strip() { if (!this.body) return; this.body.mesh.removeFromParent(); this.body.free(); this.body = null; }
  /** Out of the picture, and off the graphics card. */
  bare() { this.strip(); this.key = this.name = ''; this.n = -1; this.vel.set(0, 0, 0); this.tag?.free(); this.said?.free(); this.tag = this.said = null; }
}
const UP = new Vector3(), GAP = new Vector3(), GOAL = new Vector3();

/** Everybody else in this area, as animals in whichever scene is being looked at. */
export class RemotePlayers {
  private readonly all = new Map<string, Remote>();
  constructor(private readonly mp: MultiplayerClient, private readonly nameOf: (form: string, stage: string) => string = speciesOf) { mp.onChat((c) => { if (c.from !== mp.selfId && !mp.isMuted(c.from)) this.all.get(c.from)?.say(c.id); }); }
  /** @param scene where bodies are drawn now, or null where there are none to draw. `height` is that of the screen in CSS pixels. */
  update(dt: number, scene: Scene | null, cam: PerspectiveCamera, height: number, labels = true) {
    const P = this.mp.players; for (const [id, r] of this.all) if (!P.has(id)) { r.bare(); this.all.delete(id); } if (!scene) { for (const r of this.all.values()) r.bare(); return; } const px = (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.max(1, height), h = Math.min(dt, 0.1);
    for (const [id, p] of P) { let r = this.all.get(id); if (!r) this.all.set(id, (r = new Remote(id))); r.frame(h, p, scene, cam, px, { muted: this.mp.isMuted(id), labels, species: this.nameOf(p.form, p.stage) }); }
  }
  clear() { for (const r of this.all.values()) r.bare(); this.all.clear(); }
  /** For tests: who is drawn, and exactly where. */
  get state() { return [...this.all].flatMap(([id, r]) => { const p = this.mp.players.get(id); return p && r.body ? [{ id, name: p.name, form: p.form, stage: p.stage, kind: r.body.kind, position: r.pos.toArray(), target: [p.x, p.y, p.z], yaw: r.yaw, pitch: r.pitch, size: r.body.size, tag: !!r.tag?.sprite.visible, bubble: !!r.said, muted: this.mp.isMuted(id) }] : []; }); }
}
