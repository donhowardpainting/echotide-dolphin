import { Matrix4, NoToneMapping, PerspectiveCamera, Quaternion, Vector3, WebGLRenderer, type WebGLRenderTarget } from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { ChaseCamera } from '../core/ChaseCamera';
import { FixedClock } from '../core/FixedClock';
import { FORMS, RUNGS, type FormId, type OceanForm, type RungId, type WorldId } from '../core/forms';
import { Bakes, G } from '../core/globals';
import { Input, type Ctl } from '../core/Input';
import { clamp, damp, lerp, smooth } from '../core/math';
import { Post } from '../core/Post';
import { ScaleDirector, type Hop } from '../core/ScaleDirector';
import { Creature, RIGS } from '../creatures/Creature';
import { HUD, type Reticle } from '../ui/HUD';
import { AtomWorld } from '../worlds/AtomWorld';
import { MicroWorld } from '../worlds/MicroWorld';
import { PlanetWorld } from '../worlds/PlanetWorld';
import { Reef } from '../worlds/Reef';
import { StarWorld } from '../worlds/StarWorld';
import { channelX } from '../worlds/Terrain';
import { Journal } from './Journal';

export const CHECKPOINTS = ['dolphin', 'breach', 'crab', 'whale', 'micro', 'atom', 'planet', 'star'] as const;
type Tier = 'high' | 'mobile' | 'low';
const TIERS = {
  high:   { dpr: 1.75, msaa: 4, detail: 1,    shaft: 18, orbital: 44, caustic: 512, shadow: 4096 },
  mobile: { dpr: 1.5,  msaa: 2, detail: 0.62, shaft: 12, orbital: 26, caustic: 256, shadow: 2048 },
  low:    { dpr: 0.5,  msaa: 0, detail: 0.4,  shaft: 8,  orbital: 16, caustic: 256, shadow: 1024 },
} as const;
const EXPOSURE: Record<WorldId, number> = { star: 0.86, planet: 1.08, ocean: 1.12, micro: 1.02, atom: 1.12 };
const IDLE: Ctl = { x: 0, y: 0, boost: false }, article = (f: FormId) => FORMS[f].name;
interface Flight { t: number; dur: number; off: Vector3; q: Quaternion; fov: number }

export class Game {
  private r: WebGLRenderer; private q; private tier: Tier; private bakes: Bakes; private post: Post; private reef: Reef; private star: StarWorld; private planet: PlanetWorld; private micro: MicroWorld; private atom: AtomWorld;
  private dir = new ScaleDirector(); private chase = new ChaseCamera(); private hud = new HUD(); private audio = new AudioEngine(); private journal = new Journal(); private input: Input; private clock = new FixedClock(60);
  form: FormId = 'dolphin'; private body: Creature; private prev: Creature | null = null; private prevForm: FormId | null = null; private flight: Flight | null = null; private target: Creature | null = null; private checkpoint = ''; private seed: number; private hold = false; private frozen = false; private skyK = 0; private wet = 0; private rush = 0; private exposure = 1.1; private wasAbove = 0;
  private frames = 0; private last = 0; private fps = 60; private slow = 0; private rs = 1; private lost = false; private cool = 0; private hintT = 14; private queued: (() => void) | null = null; private leapWatch = 0; private idle = 9; private dirty = 3;
  readonly review: boolean; private readonly soft: boolean;

  constructor(private canvas: HTMLCanvasElement) {
    const P = new URLSearchParams(location.search), sd = Number(P.get('seed')); this.review = P.get('review') === '1'; this.seed = P.has('seed') && Number.isFinite(sd) ? sd >>> 0 : 5612;
    this.r = new WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); this.r.toneMapping = NoToneMapping; this.r.setClearColor(0x0b4b64, 1);
    const gl = this.r.getContext(), ex = gl.getExtension('WEBGL_debug_renderer_info'), name = ex ? String(gl.getParameter(ex.UNMASKED_RENDERER_WEBGL)) : ''; this.soft = /swiftshader|llvmpipe|software/i.test(name);
    const ask = P.get('quality') as Tier | null; this.tier = ask && ask in TIERS ? ask : this.soft && !this.review ? 'low' : matchMedia('(pointer: coarse)').matches ? 'mobile' : 'high'; const q = (this.q = TIERS[this.tier]);
    this.bakes = new Bakes(this.r, q.caustic); this.post = new Post(this.r, q.msaa, q.shaft);
    this.reef = new Reef(this.r, this.seed, q, { splash: (c, v, out) => this.onSplash(c, v, out), landed: (c, s, h) => this.onLanded(c, s, h), thread: (c) => { if (c === this.body && this.dir.world === 'ocean') { this.journal.arches++; this.journal.add(60); this.audio.chime(2 + (this.journal.arches % 6)); this.hud.toast('Threaded the arch', '+60'); } } });
    this.star = new StarWorld(this.seed); this.planet = new PlanetWorld(); this.micro = new MicroWorld(this.seed, q.detail); this.atom = new AtomWorld(this.seed, q.orbital); this.body = this.reef.creatures[0];
    this.star.onHit = () => { G.uAurora.value = 1; if (this.form === 'star') this.hud.toast('Golden aurora', 'Your flare reached the ocean planet'); }; this.micro.onLit = (n) => { this.audio.chime(n % 11); this.journal.add(4); if (n === 6 || n === 14 || n === 24) this.hud.toast(`${n} cells linked`, 'The light is passing itself on'); };
    this.dir.onStart = (h) => this.hopStart(h); this.dir.onSwap = (h) => this.hopSwap(h); this.dir.onArrive = () => { this.skyK = 0; };

    const a = this.audio, i = (this.input = new Input(canvas)), H = this.hud, wake = () => { a.unlock(); this.input.touched = true; if (this.hold) { this.hold = false; this.clock.reset(); } }; i.onGesture = H.onGesture = wake;
    i.onAbility = H.onAbility = () => this.ability(); i.onBecome = H.onBecome = () => this.become(); i.onDive = H.onDive = () => this.shift(1); i.onRise = H.onRise = () => this.shift(-1); i.onRung = H.onRung = (n) => this.goRung(RUNGS[n]); i.onReset = () => this.reset(); i.onMute = H.onMute = () => { a.setMuted(!a.muted); H.muted(a.muted); }; i.onJournal = () => H.toggleBook(); H.onBoost = (b) => { i.boostHeld = b; if (b && this.form === 'crab') this.body.hop(); };
    i.onTap = (x, y) => this.tap(x, y); addEventListener('keydown', (e) => { if (!e.repeat && (e.code === 'ShiftLeft' || e.code === 'ShiftRight') && this.form === 'crab') this.body.hop(); });
    addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 150)); document.addEventListener('visibilitychange', () => { this.clock.reset(); if (document.hidden) this.sound(0); });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.bakes.volume(); this.reef.bakeShadow(); this.lost = false; });

    this.resize(); this.start(); this.warm(); const cp = P.get('checkpoint'); if (cp) this.seek(cp); if (this.review) { this.hold = !!cp; this.frozen = P.get('freeze') === '1'; } this.expose(); this.last = performance.now(); this.r.setAnimationLoop((t) => this.loop(t));
  }

  // ------------------------------------------------------------ lifecycle
  private start() {
    G.uTime.value = 0; G.uAurora.value = 0; this.reef.reset(); this.star.tall = innerHeight > innerWidth; this.star.reset(); this.planet.reset(); this.micro.reset(this.seed); this.atom.reset(); this.flight = null; this.prev = null; this.prevForm = null; this.target = null; this.queued = null; this.skyK = this.wet = this.rush = 0; this.cool = 0; this.exposure = EXPOSURE.ocean; this.form = 'dolphin'; this.dir.set('ocean', 'dolphin');
    this.inhabit(this.reef.creatures[0]); this.body.place(1.5, -5.6, 17, 0.02); this.body.speed = 6; this.snapCam();
  }
  reset() { this.journal.reset(); this.checkpoint = ''; this.hold = false; this.start(); this.hud.clearToast(); this.hintT = 8; }
  private inhabit(c: Creature) { for (const o of this.reef.creatures) o.player = false; c.player = true; c.follow = null; this.body = c; this.chase.portrait = this.portrait; }
  private snapCam() { const c = this.body; this.chase.snap(RIGS[c.form], c.yaw, c.pitch * 0.8); this.poseOcean(); }
  private get portrait() { return clamp((1.25 - innerWidth / innerHeight) / 0.8, 0, 1); }
  /** Compile every shader up front so no scale change ever hitches. */
  private warm() { const w = this.canvas.width, h = this.canvas.height; this.post.setSize(16, 16); this.bakes.caustics(); for (const id of ['star', 'planet', 'micro', 'atom', 'ocean'] as WorldId[]) this.draw(id, this.post.rtA, 1.6); for (const l of [false, true]) this.post.compose({ on: l, cx: 0.5, cy: 0.5, p: 0.5, inner: 'ocean' }, { exposure: 1, bloom: 0.3, wet: 0, rush: 0 }); this.post.setSize(w, h); }
  private resize() { this.dirty = 3; const d = Math.min(devicePixelRatio || 1, this.q.dpr) * (this.tier === 'low' ? 0.5 / Math.min(devicePixelRatio || 1, 0.5) : 1) * this.rs; this.r.setPixelRatio(d); this.r.setSize(innerWidth, innerHeight, false); const w = this.canvas.width, h = this.canvas.height; this.post.setSize(w, h); G.uPx.value = h; this.chase.portrait = this.portrait; this.micro.portrait(this.portrait); }

  // ------------------------------------------------------------ becoming
  private reach(c: Creature) { return 8.5 + c.size * 3.2 + this.body.size * 1.6; }
  private findTarget(): Creature | null {
    if (this.dir.world !== 'ocean' || this.dir.busy || this.flight) return null; const cam = this.reef.cam, asp = cam.aspect; let best: Creature | null = null, bs = 1e9; const v = new Vector3();
    for (const c of this.reef.creatures) { if (c === this.body) continue; const d = c.pos.distanceTo(this.body.pos); if (d > this.reach(c)) continue; v.copy(c.pos).applyMatrix4(cam.matrixWorldInverse); if (v.z > -0.05) continue; v.applyMatrix4(cam.projectionMatrix); if (Math.abs(v.x) > 0.86 || v.y > 0.80 || v.y < -0.86) continue; const s = Math.hypot(v.x * asp, v.y) * 0.8 + d / this.reach(c) - (c === this.target ? 0.32 : 0) - (c.yours ? 0.22 : 0); if (s < bs) { bs = s; best = c; } } return best;
  }
  private become() { if (this.dir.busy || this.flight) { this.queued ??= () => this.become(); return; } if (this.form === 'star' || this.form === 'planet') { this.shift(1); return; } if (this.dir.world !== 'ocean') return; const t = this.target ?? this.findTarget(); if (t) this.possess(t); else this.hud.toast('No one close enough', 'Swim nearer to a creature, then become it'); }
  /** Leave one body, which goes on living, and fly into another. */
  private possess(c: Creature) {
    const o = this.body; if (c === o) return; const cam = this.reef.cam; o.yours = true; for (const k of this.reef.creatures) if (k !== o) k.follow = null; o.follow = o.form === 'crab' ? null : c; o.anchor.copy(o.form === 'crab' ? o.pos : c.pos); o.orbit = { dolphin: 4.4, whale: 24, manta: 6.5, turtle: 3.6, fish: 1.6, crab: 1.2 }[o.form] + (o.form === 'crab' ? 0 : c.size * 0.75); o.depth = o.pos.y; o.leapT = Math.max(o.leapT, 9);
    this.prev = o; this.prevForm = o.form; this.inhabit(c); c.leapT = 99; this.form = c.form; this.flight = { t: 0, dur: clamp(1.05 + cam.position.distanceTo(c.pos) * 0.012, 1.1, 2.0), off: cam.position.clone().sub(c.pos), q: cam.quaternion.clone(), fov: cam.fov }; const p = this.chase; p.yaw.set(c.yaw); p.pitch.set(c.pitch * 0.8); p.roll.set(0); p.side.set(0); this.snapRig(); this.target = null;
    this.journal.possessed++; const first = this.journal.inhabit(c.form); this.audio.become(c.form); this.hintT = 9; this.hud.toast(first ? `You are a ${article(c.form).toLowerCase()}` : article(c.form), `Your ${article(o.form).toLowerCase()} swims on without you`.replace('crab swims', 'crab scuttles'));
  }
  private snapRig() { const r = RIGS[this.body.form], p = this.chase; p.back.set(r.back * (1 + p.portrait * 0.45)); p.up.set(r.up); p.tilt.set(r.tilt); p.fov = r.fov + p.portrait * 12; }

  private tap(x: number, y: number) {
    this.canvas.focus({ preventScroll: true }); if (this.dir.world !== 'ocean' || this.dir.busy || this.flight) return; const cam = this.reef.cam, v = new Vector3(); let best: Creature | null = null, bd = 1e9;
    for (const c of this.reef.creatures) { if (c === this.body || c.pos.distanceTo(this.body.pos) > this.reach(c) * 1.4) continue; v.copy(c.pos).project(cam); if (v.z > 1) continue; const px = (v.x * 0.5 + 0.5) * innerWidth, py = (0.5 - v.y * 0.5) * innerHeight, d = Math.hypot(px - x, py - y), r = this.pxRadius(c) + 26; if (d < r && d < bd) { bd = d; best = c; } } if (best) this.possess(best);
  }
  private pxRadius(c: Creature) { const cam = this.reef.cam, d = Math.max(0.05, cam.position.distanceTo(c.pos)); return clamp((c.size * 0.46 / d / Math.tan((cam.fov * Math.PI) / 360)) * innerHeight * 0.5, 17, innerHeight * 0.24); }

  // ------------------------------------------------------------ the ladder
  private shift(d: 1 | -1) {
    if (this.dir.busy || this.flight) { this.queued ??= () => this.shift(d); return; } const F = FORMS[this.form], to = d > 0 ? F.in : F.out; if (!to) { this.hud.toast(d > 0 ? 'Nothing smaller to be' : 'Nothing larger to be', d > 0 ? 'X rises back through the ladder' : 'Z dives back toward the sea'); return; }
    if (this.form === 'micro' && d < 0) this.travel('ocean', this.body.form); else if (FORMS[to].world === 'ocean') this.travel('ocean', to); else this.travel(FORMS[to].world, to); // you always rise back into the body you dived out of
  }
  private goRung(r: RungId) { if (this.dir.busy || this.flight) { this.queued ??= () => this.goRung(r); return; } if (r === this.form) return; this.travel(FORMS[r].world, r); }
  private travel(w: WorldId, f: FormId) {
    if (w === 'ocean') { const o = this.dir.world; if (o === 'ocean') { this.possess(this.reef.find(f as OceanForm, this.body.pos, this.body)); return; } if (this.body.form !== f) { const c = this.reef.find(f as OceanForm, this.body.pos); this.prev = this.body; this.prevForm = this.body.form; this.body.yours = true; this.body.anchor.copy(this.body.pos); this.body.depth = Math.min(-2, this.body.pos.y); this.inhabit(c); this.snapCam(); } else this.snapCam(); }
    if (this.dir.plan(w, f, this.body.form)) this.hud.clearToast();
  }
  private hopStart(h: Hop) { this.audio.shift(h.inward, h.dur); if (h.to === 'ocean') this.snapCam(); if (h.to === 'micro' && h.inward) this.micro.reset(this.seed); }
  private hopSwap(h: Hop) { this.form = h.form; const first = this.journal.inhabit(h.form); this.hintT = 9; this.audio.become(h.form); if (first) this.hud.toast(({ star: 'You are a star', planet: 'You are an ocean planet', micro: 'You are a single cell', atom: 'You are an electron' } as Partial<Record<FormId, string>>)[h.form] ?? `You are a ${article(h.form).toLowerCase()}`, FORMS[h.form].scale); }

  // ------------------------------------------------------------ abilities
  private ability() {
    if (this.cool > 0 || (this.dir.busy && this.dir.p > 0.05 && this.dir.p < 0.95)) return; const f = this.form, J = this.journal; this.cool = f === 'whale' || f === 'star' ? 1.4 : f === 'crab' || f === 'fish' ? 0.32 : 0.7; this.audio.ability(f); let sub = '';
    if (f === 'star') { this.star.ability(); sub = 'Mass ejection under way'; } else if (f === 'planet') { this.planet.ability(); this.reef.energyT = 26; sub = 'The reef below will feel this'; } else if (f === 'micro') this.micro.ability();
    else if (f === 'atom') { this.atom.ability(); this.body.glow = 1; sub = `Energy rises to your ${article(this.body.form).toLowerCase()}`; }
    else { const n = this.reef.ability(this.body); J.add(4 * n); if (f === 'whale') { sub = 'The school gathers to your song'; this.chase.shake = 0.5; } else if (f === 'dolphin' && n) sub = `${n} ${n === 1 ? 'echo' : 'echoes'} came back`; }
    const k = J.resonate(FORMS[f].rung); if (k === 7) { J.add(1500); this.audio.cosmic(); this.hud.toast('Star to atom', 'Every scale is ringing. +1,500', true); this.reef.energyT = 60; G.uAurora.value = 1; for (const c of this.reef.creatures) c.glow = 1; } else if (k > 1) this.hud.toast(`${k} scales in resonance`, sub); else if (sub) this.hud.toast(FORMS[f].ability, sub);
  }
  private onSplash(c: Creature, v: number, out: boolean) { if (this.dir.world !== 'ocean' || c.form === 'crab') return; const d = c.pos.distanceTo(this.reef.cam.position); if (d < 40) this.audio.splash(v / (1 + d * 0.1), out, c.size); if (c === this.body) this.chase.shake = Math.max(this.chase.shake, clamp(v / 15, 0, 0.8)); }
  private onLanded(c: Creature, spins: number, h: number) {
    if (c !== this.body || this.dir.world !== 'ocean' || h < 0.7) return; const J = this.journal, now = G.uTime.value, combo = now - this.leapWatch < 9 && this.leapWatch > 0 ? 1 : 0; this.leapWatch = now; J.leap(h); const pts = 50 + h * 25 + spins * 90 + combo * 60; J.add(pts);
    this.hud.toast(spins ? `${['', 'Corkscrew', 'Double corkscrew', 'Triple corkscrew'][Math.min(3, spins)]} breach` : h > 5 ? 'Skyward breach' : 'Breach', `${h.toFixed(1)} m high${combo ? ', back to back' : ''}. +${Math.round(pts)}`);
  }

  // ------------------------------------------------------------ simulation
  private stepSim(dt: number, ctl: Ctl, ts = 1) {
    G.uTime.value += dt; const s = dt * ts, D = this.dir, h = D.hop, w = D.world; this.cool -= s; G.uAurora.value *= Math.exp(-s / 45); this.journal.step(s); D.step(s, this.form); const live = (id: WorldId) => id === w || h?.from === id || h?.to === id, c = (id: WorldId) => (id === D.world && !this.flight ? ctl : IDLE);
    if (live('star')) this.star.step(s, c('star')); if (live('planet')) this.planet.step(s, c('planet')); if (live('micro')) this.micro.step(s, c('micro')); if (live('atom')) this.atom.step(s, c('atom'));
    if (live('ocean')) {
      this.reef.step(s, this.body, D.world === 'ocean' && (!this.flight || this.flight.t > 0.7) ? ctl : IDLE); const b = this.body, rig = RIGS[b.form]; if (b.form === 'crab') this.chase.step(s, rig, b.yaw, 0, 0, b.boostK * 0.5); else this.chase.step(s, rig, b.yaw, b.air ? b.pitch * 0.35 : b.pitch, b.air ? 0 : b.roll, b.air ? 0 : b.boostK, b.air ? 0.75 : 0);
      const steer = Math.abs(ctl.x) + Math.abs(ctl.y) > 0.1 && D.world === 'ocean'; this.idle = steer ? 0 : this.idle + s; const side = this.portrait > 0.5 ? 0.7 : 1; if (b.air) this.chase.swing(s, 1.12 * side, 3.4); else if (this.idle > 1.6 && !this.flight) this.chase.swing(s, rig.cine * side, 0.75); else this.chase.swing(s, 0, 2.6);
      if (this.flight) { this.flight.t += s / this.flight.dur; if (this.flight.t >= 1) this.flight = null; } const o = D.hop; if (o && (o.from === 'planet' || o.to === 'planet')) this.skyK = 1 - smooth(0.12, 0.97, D.p); else this.skyK = damp(this.skyK, 0, 3, s);
    }
    this.poseOcean(); const wetIn = w === 'ocean' && this.wasAbove && !this.reef.above ? 0 : this.wasAbove < this.reef.above && w === 'ocean' ? 1 : null; if (wetIn !== null) this.wet = Math.max(this.wet, wetIn); this.wasAbove = this.reef.above; this.wet = this.reef.above ? damp(this.wet, 0, 0.8, s) : damp(this.wet, 0, 9, s);
    const fast = w === 'ocean' && D.world === 'ocean' && !this.body.air ? this.body.boostK * 0.45 + this.body.dash * 0.4 : 0, fl = this.flight ? Math.sin(Math.PI * this.flight.t) : 0; this.rush = damp(this.rush, Math.max(fast, fl), 6, s); this.exposure = damp(this.exposure, EXPOSURE[D.world], 3, s);
    if (!D.busy && !this.flight && this.queued) { const q = this.queued; this.queued = null; q(); }
  }
  private poseOcean() {
    const R = this.reef, cam = R.cam, b = this.body, rig = RIGS[b.form]; this.chase.apply(cam, b.pos); cam.near = rig.near; const fl = this.flight;
    if (fl) { const t = clamp(fl.t, 0, 1), k = t * t * (3 - 2 * t), a = fl.off, z = this.chase.offset, la = a.length(), lz = z.length(), L = Math.exp(lerp(Math.log(la), Math.log(lz), k)), da = a.clone().normalize(), dz = z.clone().normalize(), ang = Math.acos(clamp(da.dot(dz), -1, 1)); let d = dz; if (ang > 3.05) da.applyAxisAngle(new Vector3(0, 1, 0), 0.12); if (ang > 1e-3) { const kk = smooth(0.15, 1, t), an = Math.acos(clamp(da.dot(dz), -1, 1)), sn = Math.sin(an); d = da.multiplyScalar(Math.sin((1 - kk) * an) / sn).addScaledVector(dz, Math.sin(kk * an) / sn); }
      const end = cam.quaternion.clone(); cam.position.copy(b.pos).addScaledVector(d, L); const look = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(cam.position, b.pos, new Vector3(0, 1, 0))); cam.quaternion.copy(fl.q).slerp(look, smooth(0, 0.4, t)).slerp(end, smooth(0.5, 1, t)); cam.fov = lerp(fl.fov, this.chase.fov, k) + 9 * Math.sin(Math.PI * t); cam.near = lerp(0.05, rig.near, t); }
    if (this.skyK > 0.002) { const k = this.skyK, up = new Vector3(b.pos.x + 14 * k, 6 + 92 * k * k, b.pos.z + 46 * k), k2 = smooth(0, 0.55, k); cam.position.lerp(up, k2); const look = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(cam.position, new Vector3(b.pos.x, Math.min(b.pos.y, -2), b.pos.z - 4), new Vector3(0, 1, 0))); cam.quaternion.slerp(look, k2); cam.near = lerp(cam.near, 0.5, k2); }
    const need = Creature.ground(cam.position.x, cam.position.z, R.env) + (b.form === 'crab' ? 0.075 : 0.42); if (cam.position.y < need) cam.position.y = need; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); R.prepare();
  }

  // ------------------------------------------------------------ frame
  private loop(now: number) {
    const real = clamp((now - this.last) / 1000, 0, 0.25); this.last = now; if (this.lost) return; this.fps = damp(this.fps, 1 / Math.max(real, 0.001), 2, Math.min(real, 0.1));
    const c = this.input.poll(); if (!this.frozen) this.clock.advance(real, (dt) => this.stepSim(dt, c, this.hold ? 0.045 : 1)); this.adapt(real); if (this.frozen) this.dirty--; if (!this.frozen || this.dirty > 0) this.render(); this.ui(real); this.sound(real); if (++this.frames >= 2) window.__GAME_READY__ = true;
  }
  /** Trade resolution for frame rate before anyone notices either. */
  private adapt(real: number) { if (this.review || this.soft || this.frames < 60 || document.hidden) return; this.slow = clamp(this.slow + (real > 0.0215 ? real : real < 0.0175 ? -real * 0.5 : 0), 0, 2.4); if (this.slow > 1.7 && this.rs > 0.5) { this.rs *= 0.85; this.slow = 0; this.resize(); } }

  private draw(id: WorldId, rt: WebGLRenderTarget, aspect: number) {
    const w = { star: this.star, planet: this.planet, micro: this.micro, atom: this.atom, ocean: null }[id]; if (w) { w.prepare(aspect); this.r.setRenderTarget(rt); this.r.render(w.scene, w.cam); return; }
    this.r.setRenderTarget(rt); this.r.render(this.reef.scene, this.reef.cam); this.post.shafts(rt, this.reef.cam, this.reef.above ? 0 : 1.15 + G.uEnergy.value * 0.5);
  }
  private lensCentre(outer: WorldId, cam: PerspectiveCamera) {
    const v = new Vector3(); if (outer === 'star') v.copy(this.star.planetPos); else if (outer === 'planet') v.copy(this.planet.reef); else if (outer === 'ocean') v.copy(this.body.pos); else if (outer === 'micro') v.copy(this.micro.pos); v.project(cam); return { cx: clamp(v.x * 0.5 + 0.5, 0.12, 0.88), cy: clamp(v.y * 0.5 + 0.5, 0.12, 0.88) };
  }
  private render() {
    const asp = innerWidth / innerHeight, h = this.dir.hop, P = this.post; this.post.noShafts(); const need = (w: WorldId) => !h ? this.dir.world === w : h.from === w || h.to === w; if (need('ocean')) this.bakes.caustics(); let lens = { on: false, cx: 0.5, cy: 0.5, p: 0, inner: 'ocean' as WorldId };
    if (h) { const outer = h.inward ? h.from : h.to, inner = h.inward ? h.to : h.from, p = this.dir.p; if (p < 0.985) this.draw(outer, P.rtA, asp); if (p > 0.01) this.draw(inner, P.rtB, asp); const cam = { star: this.star, planet: this.planet, micro: this.micro, atom: this.atom, ocean: this.reef }[outer].cam; lens = { on: true, ...this.lensCentre(outer, cam), p, inner }; }
    else this.draw(this.dir.world, P.rtA, asp);
    P.compose(lens, { exposure: this.exposure, bloom: this.dir.world === 'star' ? 0.30 : this.dir.world === 'ocean' ? 0.24 : 0.32, wet: this.dir.world === 'ocean' ? this.wet : 0, rush: this.rush });
  }

  private reticle(): Reticle | null {
    if (this.dir.busy || this.flight) return null; const W = innerWidth, H = innerHeight, v = new Vector3(), sc = (p: Vector3, cam: PerspectiveCamera) => { v.copy(p).project(cam); return v.z < 1 ? { x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H } : null; };
    if (this.form === 'star') { const o = this.star.planetPos, c = this.star.cam.position, d = o.clone().sub(c), L = d.length(), b = c.dot(d) / L, hid = b < 0 && L > -b && c.lengthSq() - b * b < 1; const q = sc(o, this.star.cam); return q && !hid && q.x > 40 && q.x < W - 120 && q.y > 90 && q.y < H - 130 ? { ...q, r: clamp((0.17 / L / Math.tan(this.star.orbit.fov * 0.00873)) * H * 0.5, 24, 120), label: 'Dive to Ocean Planet', key: 'Z', touch: 'Ocean Planet', kind: 'dive' } : null; }
    if (this.form === 'planet') { const q = sc(this.planet.reef, this.planet.cam); return q && this.planet.facing() > 0.6 ? { ...q, r: 30, label: 'Dive to the reef', key: 'Z', touch: 'Dive to reef', kind: 'dive' } : null; }
    const t = this.target; if (!t || this.dir.world !== 'ocean') return null; const q = sc(t.pos, this.reef.cam); if (!q) return null; const n = article(t.form), touch = this.input.touchMode; return { x: clamp(q.x, 60, W - (touch ? 60 : 190)), y: clamp(q.y, 84, H - (touch ? 250 : 110)), r: this.pxRadius(t) + 8, label: touch ? n : `Become ${n}`, key: 'E', touch: `Become ${n}`, kind: 'become' };
  }
  private ui(dt: number) {
    this.target = this.findTarget(); const b = this.body, sea = this.dir.world === 'ocean', touch = this.input.touchMode; this.hintT -= dt; const above = b.pos.y > 0.3; const depth = sea ? (above ? `${b.pos.y.toFixed(1)} m above the sea` : `${Math.max(0, -b.pos.y).toFixed(0)} m deep`) : this.dir.world === 'atom' ? `${this.atom.orbital} orbital` : '';
    this.hud.hint(this.form, touch, this.hintT > 0 && !this.dir.busy); this.hud.frame({ form: this.form, log: this.dir.log, ret: this.reticle(), journal: this.journal, touch, busy: this.dir.busy, depth }, dt); const s = this.input.stick; this.hud.stick(s.x, s.y, s.dx, s.dy, s.on && Math.hypot(s.dx, s.dy) > 0.1);
  }
  private sound(dt: number) { const b = this.body; this.audio.frame(dt, { form: this.form, world: this.dir.world, above: !!this.reef.above, speed: clamp(b.speed / b.m.boost, 0, 1.2), stride: b.form === 'crab' && b.grounded ? b.speed * 24 : 0, depth: Math.max(0, -b.pos.y), hidden: document.hidden }); }

  // ------------------------------------------------------------ deterministic review
  private sim(sec: number, ctl: Ctl = IDLE, until: () => boolean = () => false) { for (let i = 0; i < Math.round(sec * 60) && !until(); i++) this.stepSim(1 / 60, ctl); }
  /** Every checkpoint is reached by really playing the simulation, then held in near-stillness until you touch something. */
  seek(name: string) {
    this.start(); this.dirty = 3; this.hud.clearToast(); this.checkpoint = name; const R = this.reef, d = this.body, K = R.creatures, whale = K.find((c) => c.form === 'whale')!; const jump = (w: WorldId, f: FormId) => { this.form = f; this.dir.set(w, f); this.exposure = EXPOSURE[w]; this.journal.inhabit(f); };
    const to = (c: Creature, x: number, y: number, z: number, yaw: number, r = 6) => { c.place(x, y, z, yaw); const s = c.id % 2 ? 1 : -1; c.anchor.set(x + Math.cos(yaw) * r * s, 0, z - Math.sin(yaw) * r * s); c.orbit = r; c.depth = y; };
    switch (name) {
      case 'breach': d.place(-2, -5.2, 26, 0.28); this.snapCam(); this.sim(0.5, { x: 0, y: 0, boost: true }); this.sim(3, { x: 0, y: 1, boost: true }, () => d.air); this.chase.cine = 0.8; this.sim(0.44, { x: 0.1, y: 0, boost: true }); this.wet = 0.12; break;
      case 'crab': {
        const c = K.find((k) => k.form === 'crab')!; c.place(channelX(3), 0, 3, 0.12); c.pos.y = Creature.ground(c.pos.x, c.pos.z, R.env) + 0.034; d.place(c.pos.x + 1, c.pos.y + 3, 6, 0); this.possess(c); this.flight = null; this.hud.clearToast(); this.snapCam(); this.sim(1.2); const y = c.pos.y;
        d.follow = c; d.place(c.pos.x + 2.9, y + 2.75, c.pos.z - 4.4, 1.25); d.orbit = 5; d.leapT = 30; const m = K.filter((k) => k.form === 'manta'), t = K.filter((k) => k.form === 'turtle'); to(m[0], c.pos.x - 7, y + 6.2, c.pos.z - 13, -0.9, 8); to(t[0], c.pos.x - 3.4, y + 2.9, c.pos.z - 7.4, -1.1, 5); to(whale, c.pos.x + 13, y + 7.0, c.pos.z - 33, 1.1, 24); this.sim(0.55); break;
      }
      case 'whale': { this.possess(whale); this.flight = null; this.hud.clearToast(); whale.place(47, -14, 12, 0.10); d.follow = whale; d.place(41.5, -11.5, 0, 0.05); this.snapCam(); R.school.centre.set(44, -11.5, -8); this.sim(1.2); for (let i = 0; i < R.school.n; i++) { R.school.pos[i * 3] += whale.pos.x - 4 - R.school.centre.x; R.school.pos[i * 3 + 1] += -11 - R.school.centre.y; R.school.pos[i * 3 + 2] += whale.pos.z - 19 - R.school.centre.z; } R.school.centre.set(whale.pos.x - 4, -11, whale.pos.z - 19); this.chase.cine = RIGS.whale.cine; this.reef.ability(whale); this.sim(1.25); break; }
      case 'micro': jump('micro', 'micro'); this.sim(1.4, { x: 0.12, y: 0, boost: false }); this.micro.ability(); this.sim(0.85); break;
      case 'atom': jump('atom', 'atom'); this.atom.state = 1; this.sim(2.2); this.atom.ability(); this.sim(0.95); break;
      case 'planet': jump('planet', 'planet'); G.uAurora.value = 0.55; this.sim(1.5); this.planet.ability(); this.sim(1.25); break;
      case 'star': jump('star', 'star'); this.sim(1.5); this.star.ability(); this.sim(1.75); break;
      default: this.checkpoint = 'dolphin'; { const c = K.filter((k) => k.form === 'crab'), t = K.filter((k) => k.form === 'turtle'), m = K.filter((k) => k.form === 'manta'); to(m[0], 7.5, -4.2, 0, 1.1, 8); to(t[0], -3.6, -6.4, 7.5, -0.6, 5); c[1].place(channelX(8) + 0.6, 0, 8, 2); c[1].anchor.copy(c[1].pos); c[1].pos.y = Creature.ground(c[1].pos.x, 8, R.env) + 0.034; this.chase.cine = 0.5; this.sim(0.9); }
    }
    this.clock.reset(); this.hud.clearToast(); this.hintT = 14;
  }
  private expose() {
    const g = this, d = {
      get form() { return g.form; }, get scaleId() { return FORMS[g.form].rung; }, get scaleMeters() { return FORMS[g.form].metres; }, get logMeters() { return g.dir.log; }, get world() { return g.dir.world; }, get depth() { return g.dir.world === 'ocean' ? -g.body.pos.y : 0; }, get score() { return g.journal.score; }, get best() { return g.journal.best; }, get formsInhabited() { return [...g.journal.forms]; }, get previousBodyForm() { return g.prevForm; }, get nearbyTarget() { return g.target?.form ?? null; }, get isAboveWater() { return g.dir.world === 'ocean' && g.body.pos.y > 0; }, get cameraAboveWater() { return g.dir.world === 'ocean' && !!g.reef.above; }, get checkpoint() { return g.checkpoint || null; },
      get creatureCounts() { const o: Record<string, number> = { school: g.reef.school.n, jellyfish: g.reef.jellies.n }; for (const c of g.reef.creatures) o[c.form] = (o[c.form] ?? 0) + 1; return o; }, get transitioning() { return g.dir.busy || !!g.flight; }, get position() { return g.body.pos.toArray(); }, get previousBodyPosition() { return g.prev ? g.prev.pos.toArray() : null; }, get speed() { return g.body.speed; }, get breaches() { return g.journal.breaches; }, get arches() { return g.journal.arches; }, get resonance() { return [...g.journal.chain]; }, get reefEnergy() { return G.uEnergy.value; }, get aurora() { return G.uAurora.value; }, get glow() { return g.body.glow; }, get audio() { return g.audio.ctx?.state ?? 'locked'; }, get muted() { return g.audio.muted; }, get quality() { return g.tier; }, get fps() { return Math.round(g.fps); }, get frame() { return g.frames; }, get seed() { return g.seed; }, get draws() { return g.r.info.render.calls; }, get held() { return g.hold || g.frozen; },
      seekCheckpoint(n: string) { g.seek(n); g.hold = g.review; }, freeze() { g.frozen = true; }, resume() { g.frozen = g.hold = false; g.clock.reset(); }, step(n: number, c: Partial<Ctl> = {}) { g.dirty = 2; for (let i = 0; i < n; i++) g.stepSim(1 / 60, { ...g.input.poll(), ...c }); g.target = g.findTarget(); }, snapshot() { const { ...o } = d as Record<string, unknown>; return Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v !== 'function')); },
    }; window.__GAME_DEBUG__ = d;
  }
}
