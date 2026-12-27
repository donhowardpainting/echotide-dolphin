import { Matrix4, NoToneMapping, PerspectiveCamera, Quaternion, Vector3, WebGLRenderer, type WebGLRenderTarget } from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { ChaseCamera } from '../core/ChaseCamera';
import { FixedClock } from '../core/FixedClock';
import { COUNTRIES, COUNTRY_IDS, isCountry, type CountryId } from '../core/countries';
import { FORMS, isCephalopod, isInsect, RUNGS, type FormId, type OceanForm, type RungId, type WorldId } from '../core/forms';
import { Bakes, G } from '../core/globals';
import { Input, type Ctl } from '../core/Input';
import { clamp, damp, lerp, smooth } from '../core/math';
import { Post } from '../core/Post';
import { ScaleDirector, type Hop } from '../core/ScaleDirector';
import { MOTION, rigOf, type Creature } from '../creatures/Creature';
import { isHunter, STRIKE_NAME } from '../creatures/Ecosystem';
import { callout, TRICKS, type TrickId } from '../creatures/Tricks';
import { spread, type BeaconPoint } from '../ui/Beacons';
import { HUD, type Reticle } from '../ui/HUD';
import { AtomWorld } from '../worlds/AtomWorld';
import { MicroWorld } from '../worlds/MicroWorld';
import { BEACONS, PlanetWorld } from '../worlds/PlanetWorld';
import { Reef } from '../worlds/Reef';
import { StarWorld } from '../worlds/StarWorld';
import { seek } from './checkpoints';
import { expose } from './debug';
import { Journal } from './Journal';

type Tier = 'high' | 'mobile' | 'low';
const TIERS = {
  high:   { dpr: 1.75, msaa: 4, detail: 1,    shaft: 18, orbital: 44, caustic: 512, shadow: 4096 },
  mobile: { dpr: 1.5,  msaa: 2, detail: 0.62, shaft: 12, orbital: 26, caustic: 256, shadow: 2048 },
  low:    { dpr: 0.5,  msaa: 0, detail: 0.4,  shaft: 8,  orbital: 16, caustic: 256, shadow: 1024 },
} as const;
export const EXPOSURE: Record<WorldId, number> = { star: 0.86, planet: 1.08, ocean: 1.12, micro: 1.02, atom: 1.12 };
export const IDLE: Ctl = { x: 0, y: 0, boost: false };
/** How widely an old body circles while it waits for you. */
const LINGER: Record<OceanForm, number> = { dolphin: 4.4, whale: 24, orca: 9, shark: 6, manta: 6.5, turtle: 3.6, fish: 1.6, crab: 1.2, bird: 16, butterfly: 1.4, dragonfly: 1.8, octopus: 2.4, squid: 5, 'giant-squid': 17 };
/** How fast the camera comes round behind a body moving across the screen, rad/s, where the default is wrong. */
const TRAIL: Partial<Record<OceanForm, number>> = { crab: 0.75, octopus: 1.5, fish: 2.2 };
interface Flight { t: number; dur: number; off: Vector3; q: Quaternion; fov: number }
const SHOVE = new Vector3(), PUSH = new Vector3(), AWAY = new Vector3();

export class Game {
  // World and systems. Checkpoints and the debug API stage scenes through these, so they are readable from outside.
  readonly reef: Reef; readonly star: StarWorld; readonly planet: PlanetWorld; readonly micro: MicroWorld; readonly atom: AtomWorld; readonly dir = new ScaleDirector(); readonly chase = new ChaseCamera(); readonly hud = new HUD(); readonly audio = new AudioEngine(); readonly journal = new Journal(); readonly input: Input; readonly clock = new FixedClock(60);
  readonly r: WebGLRenderer; readonly tier: Tier; private q; private bakes: Bakes; private post: Post;
  // Who you are, who you were, and who you could be.
  form: FormId = 'dolphin'; body: Creature; prev: Creature | null = null; prevForm: FormId | null = null; target: Creature | null = null; private targetT = 0; private flight: Flight | null = null; private queued: (() => void) | null = null;
  // Travel between countries: out to the planet, round, and down.
  private voyage: { id: CountryId; t: number } | null = null; private arriving = false; /** Set when a country was asked for explicitly, so checkpoints keep it. */ chosen: CountryId | null = null;
  // Review
  checkpoint = ''; readonly seed: number; hold = false; frozen = false; staging = false; dirty = 3; readonly review: boolean;
  // Feel
  wet = 0; exposure = 1.1; frames = 0; fps = 60; private skyK = 0; private rush = 0; private wasAbove = 0; private tempo = 1; private cool = 0; /** Seconds until the next bite. */ private jaw = 0; private leapWatch = 0; private idle = 9; private sinceAir = 9; /** Seconds of hints left; they go soon after you start moving. */ hintT = 14; private aim = { x: 0, y: 0, r: 0, id: -1 };
  private last = 0; private slow = 0; private rs = 1; private lost = false; private readonly soft: boolean;

  constructor(private canvas: HTMLCanvasElement) {
    const P = new URLSearchParams(location.search), sd = Number(P.get('seed')); this.review = P.get('review') === '1'; this.seed = P.has('seed') && Number.isFinite(sd) ? sd >>> 0 : 5612;
    this.r = new WebGLRenderer({ canvas, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); this.r.toneMapping = NoToneMapping; this.r.setClearColor(0x0b4b64, 1);
    const gl = this.r.getContext(), ex = gl.getExtension('WEBGL_debug_renderer_info'), name = ex ? String(gl.getParameter(ex.UNMASKED_RENDERER_WEBGL)) : ''; this.soft = /swiftshader|llvmpipe|software/i.test(name);
    const ask = P.get('quality') as Tier | null; this.tier = ask && ask in TIERS ? ask : this.soft && !this.review ? 'low' : matchMedia('(pointer: coarse)').matches ? 'mobile' : 'high'; const q = (this.q = TIERS[this.tier]);
    this.bakes = new Bakes(this.r, q.caustic); this.post = new Post(this.r, q.msaa, q.shaft);
    const land = P.get('country'); this.chosen = isCountry(land) ? land : null; this.reef = new Reef(this.r, this.seed, COUNTRIES[this.chosen ?? 'bahamas'], q, { splash: (c, v, out) => this.onSplash(c, v, out), dashed: (c) => { if (c === this.body && this.dir.world === 'ocean') { this.audio.dash(c.form); this.chase.shake = Math.max(this.chase.shake, 0.22); } }, trick: (c) => this.onTrick(c), landed: (c, s, h) => this.onLanded(c, s, h), thread: (c) => { if (c === this.body && this.dir.world === 'ocean') { this.journal.arches++; this.journal.add(60); this.audio.chime(2 + (this.journal.arches % 6)); this.hud.toast('Threaded the arch', '+60'); } }, wild: {
      struck: (v, caught) => { if (this.dir.world !== 'ocean') return; this.journal.strikes++; this.journal.add(caught ? 40 : 20); this.audio.thud(v.size, 0.7); this.chase.shake = Math.max(this.chase.shake, 0.6); },
      hurt: (by, cost, routed) => { if (this.dir.world !== 'ocean') return; this.chase.shake = Math.max(this.chase.shake, 1.3 + cost * 2); this.hud.wild.hurt(cost); if (routed) this.hud.toast('Driven off', `The ${this.nameOf(by.form, by).toLowerCase()} won that one. Keep your distance and your strength returns`); },
      alarm: (at, first) => { if (this.dir.world === 'ocean') this.audio.alarm(first, this.near(at, 70)); },
      impact: (at, size) => { if (this.dir.world !== 'ocean') return; const k = this.near(at, 40); if (k > 0.05) { this.audio.thud(size, k); this.chase.shake = Math.max(this.chase.shake, k * 0.5); } },
    } });
    this.star = new StarWorld(this.seed); this.planet = new PlanetWorld(); this.micro = new MicroWorld(this.seed, q.detail); this.atom = new AtomWorld(this.seed, q.orbital); this.body = this.reef.creatures[0];
    this.star.onHit = () => { G.uAurora.value = 1; if (this.form === 'star') this.hud.toast('Golden aurora', 'Your flare reached the ocean planet'); }; this.micro.onLit = (n) => { this.audio.chime(n % 11); this.journal.add(4); if (n === 6 || n === 14 || n === 24) this.hud.toast(`${n} cells linked`, 'The light is passing itself on'); };
    this.dir.onStart = (h) => this.hopStart(h); this.dir.onSwap = (h) => this.hopSwap(h); this.dir.onArrive = (h) => { this.skyK = 0; if (this.arriving && h.to === 'ocean') { this.arriving = false; this.welcome(); } };
    this.planet.setHome(this.country.id); this.hud.country(this.country.id, this.country.name); this.journal.countries.add(this.country.id);

    const a = this.audio, i = (this.input = new Input(canvas)), H = this.hud, wake = () => { a.unlock(); this.input.touched = true; if (this.hold) { this.hold = false; this.clock.reset(); } }; i.onGesture = H.onGesture = wake;
    i.onAbility = () => this.lunge(); H.onAbility = () => this.ability(); i.onDash = H.onDash = () => this.dash(); i.onStrike = H.onStrike = () => this.strike(); i.hunter = () => this.hunting; H.history.onPick = (f) => this.goForm(f); i.onBecome = H.onBecome = () => this.become(); i.onDive = H.onDive = () => this.shift(1); i.onRise = H.onRise = () => this.shift(-1); i.onRung = (n) => { if (H.world.open) { if (COUNTRY_IDS[n]) { H.world.toggle(false); this.goCountry(COUNTRY_IDS[n]); } } else this.goRung(RUNGS[n]); }; H.onRung = (n) => this.goRung(RUNGS[n]); i.onWorld = () => H.world.toggle(); i.onEscape = () => { H.world.toggle(false); H.toggleBook(false); }; H.world.onPick = H.beacons.onPick = (id) => this.goCountry(id); i.onBreach = () => this.breach(); i.onReset = () => this.reset(); i.onMute = H.onMute = () => { a.setMuted(!a.muted); H.muted(a.muted); }; i.onJournal = () => H.toggleBook(); H.onBoost = (b) => { i.setBoost(b); if (b && this.form === 'crab') this.body.hop(); };
    i.onTap = (x, y) => this.tap(x, y);
    addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 150)); document.addEventListener('visibilitychange', () => { this.clock.reset(); if (document.hidden) this.sound(0); });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; }); canvas.addEventListener('webglcontextrestored', () => { this.bakes.volume(); this.reef.bakeShadow(); this.lost = false; });

    this.resize(); this.start(); this.warm(); const cp = P.get('checkpoint'); if (cp) seek(this, cp); if (this.review) { this.hold = !!cp; this.frozen = P.get('freeze') === '1'; } expose(this); this.last = performance.now(); this.r.setAnimationLoop((t) => this.loop(t));
  }

  get country() { return this.reef.country; }
  /** End any flight, hop or voyage where it stands. */
  settle() { this.flight = null; this.voyage = null; this.queued = null; this.arriving = false; if (this.dir.busy) this.dir.set(this.dir.world, this.form); this.skyK = 0; }
  /** Be at a scale immediately; only the review tools skip the journey. */
  jump(w: WorldId, f: FormId) { this.form = f; this.dir.set(w, f); this.exposure = EXPOSURE[w]; this.journal.inhabit(f); if (w === 'planet') this.planet.faceHome(); }
  get busy() { return this.dir.busy || !!this.flight || !!this.voyage; }
  /** What this coast calls this animal. */
  nameOf(f: FormId, c?: Creature | null) { return f === 'orca' && c?.isCalf ? 'Orca Calf' : this.country.names[f] ?? FORMS[f].name; }

  // ------------------------------------------------------------ lifecycle
  start() {
    G.uTime.value = 0; G.uAurora.value = 0; this.reef.reset(); this.star.tall = innerHeight > innerWidth; this.star.reset(); this.planet.reset(); this.micro.reset(this.seed); this.atom.reset(); this.flight = null; this.prev = null; this.prevForm = null; this.target = null; this.queued = null; this.voyage = null; this.arriving = false; this.tempo = 1; this.aim.id = -1; this.skyK = this.wet = this.rush = 0; this.cool = this.jaw = 0; this.exposure = EXPOSURE.ocean; this.form = 'dolphin'; this.dir.set('ocean', 'dolphin');
    this.inhabit(this.reef.creatures[0]); this.spawn(this.body); this.body.speed = 6; this.snapCam();
  }
  reset() { this.journal.reset(); this.checkpoint = ''; this.hold = false; this.start(); this.hud.clearToast(); this.hud.clearTrick(); this.hintT = 8; }
  /** In the sea, in a body with a bite of its own. */
  get hunting() { return this.dir.world === 'ocean' && isHunter(this.form); }
  /** 1 at the player, falling to 0 at `far` metres. */
  private near(at: Vector3, far: number) { return clamp(1 - at.distanceTo(this.body.pos) / far, 0, 1); }
  inhabit(c: Creature) { for (const o of this.reef.creatures) o.player = false; c.player = true; c.follow = null; this.body = c; this.chase.portrait = this.portrait; }
  /** A good place to begin in this country: swimmers over the reef facing open coral, wings above the shore, small things among flowers. */
  spawn(c: Creature) {
    const R = this.reef, m = R.island.meadow; if (c.form === 'bird') c.place(-26, 13, 6, 1.42); else if (isInsect(c.form)) c.place(m.x + 5, R.groundAt(m.x + 5, m.z) + 0.8, m.z, 1.5); else if (c.form === 'whale') c.place(47, -14, 12, 0.1); else if (c.form === 'giant-squid') c.place(62, -32, 4, 0.1); else if (c.form === 'octopus') c.place(1, R.groundAt(1, 8) + 0.6, 8, 0.1); else if (c.form !== 'crab') c.place(1.5, -5.6, 17, 0.02);
    for (const o of R.creatures) if (o.pod === c) R.fallIn(o); return c;
  }
  snapCam() { const c = this.body; this.chase.snap(rigOf(c), c.yaw, c.pitch * 0.8); this.room.set(0, 0, 0); this.poseOcean(); }
  private get portrait() { return clamp((1.25 - innerWidth / innerHeight) / 0.8, 0, 1); }
  /** Compile every shader up front so no scale change ever hitches. */
  private warm() { const w = this.canvas.width, h = this.canvas.height; this.post.setSize(16, 16); this.bakes.caustics(); for (const id of ['star', 'planet', 'micro', 'atom', 'ocean'] as WorldId[]) this.draw(id, this.post.rtA, 1.6); for (const l of [false, true]) this.post.compose({ on: l, cx: 0.5, cy: 0.5, p: 0.5, inner: 'ocean' }, { exposure: 1, bloom: 0.3, wet: 0, rush: 0 }); this.post.setSize(w, h); }
  private resize() { this.dirty = 3; const d = Math.min(devicePixelRatio || 1, this.q.dpr) * (this.tier === 'low' ? 0.5 / Math.min(devicePixelRatio || 1, 0.5) : 1) * this.rs; this.r.setPixelRatio(d); this.r.setSize(innerWidth, innerHeight, false); const w = this.canvas.width, h = this.canvas.height; this.post.setSize(w, h); G.uPx.value = h; this.chase.portrait = this.portrait; this.micro.portrait(this.portrait); }

  // ------------------------------------------------------------ becoming
  /** Bigger, faster and higher bodies can reach further. */
  private reach(c: Creature) { const b = this.body; return (isInsect(c.form) ? 7 : c.size < 0.5 ? 12 : 19) + c.size * 3.2 + b.size * 1.7 + b.speed * 0.75 + (b.form === 'bird' ? 12 : 0); }
  /** Best candidate in a generous forward cone; whoever is already held wins ties, so the reticle never flickers. */
  findTarget(): Creature | null {
    if (this.dir.world !== 'ocean' || this.dir.busy || this.flight) return null; const cam = this.reef.cam, asp = cam.aspect; let best: Creature | null = null, bs = 1e9; const v = new Vector3(), pod = this.body.form === 'orca', panel = this.hud.history.rail; // podmates are always alongside, so anything else ahead comes first
    for (const c of this.reef.creatures) { if (c === this.body || c.away > 0) continue; const d = c.pos.distanceTo(this.body.pos); if (d > this.reach(c)) continue; v.copy(c.pos).applyMatrix4(cam.matrixWorldInverse); if (v.z > -0.05) continue; v.applyMatrix4(cam.projectionMatrix); if (Math.abs(v.x) > 0.86 || v.y > 0.80 || v.y < -0.86) continue; if (panel && (v.x * 0.5 + 0.5) * innerWidth > panel.left - 24 && (0.5 - v.y * 0.5) * innerHeight < panel.bottom + 24) continue; const s = Math.hypot(v.x * asp, v.y) * 0.8 + d / this.reach(c) - (c === this.target ? 0.32 : 0) - (c.yours ? 0.22 : 0) + (pod && c.form === 'orca' ? 0.6 : 0); if (s < bs) { bs = s; best = c; } } return best;
  }
  /** Re-aim, forgiving a target that has only just slipped out of view. */
  private track(dt: number) { const t = this.findTarget(); if (t) { this.target = t; this.targetT = 0.45; return; } this.targetT -= dt; if (this.targetT < 0 || this.dir.world !== 'ocean' || this.busy || (this.target && this.target.pos.distanceTo(this.body.pos) > this.reach(this.target) * 1.25)) this.target = null; }
  private become() { if (this.busy) { this.queued ??= () => this.become(); return; } if (this.form === 'star' || this.form === 'planet') { this.shift(1); return; } if (this.dir.world !== 'ocean') return; const t = this.target ?? this.findTarget(); if (t) this.possess(t); else this.hud.toast('No one close enough', 'Move nearer to a creature, then become it'); }
  /** Leave one body, which goes on living, and fly into another. */
  possess(c: Creature) {
    const o = this.body; if (c === o) return; const cam = this.reef.cam, ashore = isInsect(c.form) || (c.form === 'crab' && c.pos.y > -2), stays = o.form === 'crab' || o.form === 'octopus' || isInsect(o.form); o.yours = true; for (const k of this.reef.creatures) if (k !== o) k.follow = null;
    o.follow = stays || (ashore && !o.flyer) ? null : c; o.anchor.copy(o.follow ? c.pos : o.pos); o.orbit = LINGER[o.form] + (o.follow ? c.size * 0.75 : 0); o.depth = o.form === 'bird' ? clamp(o.pos.y, 7, 16) : isInsect(o.form) ? 0.8 : Math.min(-1.5, o.pos.y); o.leapT = Math.max(o.leapT, 9); o.perchT = 4;
    this.prev = o; this.prevForm = o.form; this.inhabit(c); this.reef.eco.handover(o, c); c.leapT = 99; this.form = c.form; this.flight = { t: 0, dur: clamp(1.05 + cam.position.distanceTo(c.pos) * 0.012, 1.1, 2.0), off: cam.position.clone().sub(c.pos), q: cam.quaternion.clone(), fov: cam.fov }; const p = this.chase; p.yaw.set(c.yaw); p.pitch.set(c.pitch * 0.8); p.roll.set(0); p.side.set(0); p.aim = p.cine = 0; this.snapRig(); this.target = null;
    this.journal.possessed++; const first = this.journal.inhabit(c.form); this.audio.become(c.form); this.hintT = 9; const was = this.nameOf(o.form, o).toLowerCase(), verb = o.form === 'crab' ? 'scuttles' : o.form === 'octopus' ? 'crawls' : isCephalopod(o.form) ? 'jets' : o.flyer ? 'flies' : 'swims'; this.hud.toast(first ? this.youAre(c.form, c) : this.nameOf(c.form, c), `Your ${was} ${verb} on without you`);
  }
  private youAre(f: FormId, c?: Creature) { const n = this.nameOf(f, c).toLowerCase(); return `You are ${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`; }
  private snapRig() { const r = rigOf(this.body), p = this.chase; p.back.set(r.back * (1 + p.portrait * 0.45)); p.up.set(r.up); p.tilt.set(r.tilt); p.fov = r.fov + p.portrait * 12; }

  private tap(x: number, y: number) {
    this.canvas.focus({ preventScroll: true }); if (this.hud.world.open) { this.hud.world.toggle(false); return; } if (this.dir.world !== 'ocean' || this.busy) return; const cam = this.reef.cam, v = new Vector3(); let best: Creature | null = null, bd = 1e9;
    for (const c of this.reef.creatures) { if (c === this.body || c.away > 0 || c.pos.distanceTo(this.body.pos) > this.reach(c) * 1.4) continue; v.copy(c.pos).project(cam); if (v.z > 1) continue; const px = (v.x * 0.5 + 0.5) * innerWidth, py = (0.5 - v.y * 0.5) * innerHeight, d = Math.hypot(px - x, py - y), r = this.pxRadius(c) + 26; if (d < r && d < bd) { bd = d; best = c; } } if (best) this.possess(best);
  }
  private pxRadius(c: Creature) { const cam = this.reef.cam, d = Math.max(0.05, cam.position.distanceTo(c.pos)); return clamp((c.size * 0.46 / d / Math.tan((cam.fov * Math.PI) / 360)) * innerHeight * 0.5, 17, innerHeight * 0.24); }

  // ------------------------------------------------------------ the ladder
  private shift(d: 1 | -1) {
    if (this.busy) { this.queued ??= () => this.shift(d); return; } const F = FORMS[this.form], to = d > 0 ? F.in : F.out; if (!to) { this.hud.toast(d > 0 ? 'Nothing smaller to be' : 'Nothing larger to be', d > 0 ? 'X rises back through the ladder' : 'Z dives back toward the sea'); return; }
    if (this.form === 'micro' && d < 0) this.travel('ocean', this.body.form); else if (FORMS[to].world === 'ocean') this.travel('ocean', to); else this.travel(FORMS[to].world, to); // you always rise back into the body you dived out of
  }
  private goRung(r: RungId) { this.goForm(r); }
  /** Be any form again from anywhere; the nearest body of that kind is chosen. */
  goForm(f: FormId) { if (this.busy) { this.queued ??= () => this.goForm(f); return; } if (f === this.form) return; this.travel(FORMS[f].world, f); }
  private travel(w: WorldId, f: FormId, pace = 1) {
    if (this.dir.world === 'planet' && w !== 'star' && this.planet.focus() !== this.country.id && !this.voyage) { this.enter(this.planet.focus()); this.arriving = true; } // you land wherever the globe was turned to
    if (w === 'ocean') { const o = this.dir.world; if (o === 'ocean') { this.possess(this.reef.find(f as OceanForm, this.body.pos, this.body)); return; } if (this.body.form !== f) { const c = this.reef.find(f as OceanForm, this.body.pos); this.prev = this.body; this.prevForm = this.body.form; this.body.yours = true; this.body.anchor.copy(this.body.pos); this.body.depth = Math.min(-2, this.body.pos.y); this.inhabit(c); this.reef.eco.handover(this.prev, c); this.snapCam(); } else this.snapCam(); }
    if (this.dir.plan(w, f, this.body.form, pace)) this.hud.clearToast();
  }

  // ------------------------------------------------------------ countries
  /** Fly to another coast from any scale, keeping the body you are in. */
  goCountry(id: CountryId) {
    if (this.busy) { this.queued = () => this.goCountry(id); return; } this.chosen = id; if (id === this.country.id && this.dir.world === 'ocean') { this.hud.toast(`Already in ${this.country.name}`, this.country.blurb); return; }
    this.hold = false; if (this.dir.world !== 'planet') this.travel('planet', 'planet', 0.68); this.voyage = { id, t: 0 };
  }
  private sail(dt: number) {
    const v = this.voyage; if (!v || this.dir.busy || this.dir.world !== 'planet') return; v.t += dt; this.planet.seek(v.id, dt); if (v.t < 0.8) return;
    if (v.id !== this.country.id) this.enter(v.id); this.arriving = true; this.travel('ocean', this.body.form, 0.78); this.voyage = null;
  }
  /** Swap the world below. Only ever called while it is out of sight, or by the review tools. */
  enter(id: CountryId) {
    const f = this.body.form, R = this.reef; this.chosen = id; R.settle(COUNTRIES[id]); this.planet.setHome(id); this.prev = this.prevForm = this.target = null; this.inhabit(this.spawn(R.find(f, this.body.pos))); if (this.journal.countries.size < 5 && !this.journal.countries.has(id)) this.journal.add(200); this.journal.countries.add(id); this.hud.country(id, this.country.name);
  }
  private welcome() { this.hud.toast(this.country.name, this.country.blurb); this.hintT = 9; }
  private hopStart(h: Hop) { this.audio.shift(h.inward, h.dur); if (h.to === 'ocean') this.snapCam(); if (h.to === 'planet' && h.from === 'ocean') this.planet.faceHome(); if (h.to === 'micro' && h.inward) this.micro.reset(this.seed); }
  private hopSwap(h: Hop) { this.form = h.form; const first = this.journal.inhabit(h.form); this.hintT = 9; this.audio.become(h.form); if (first) this.hud.toast(({ star: 'You are a star', planet: 'You are an ocean planet', micro: 'You are a single cell', atom: 'You are an electron' } as Partial<Record<FormId, string>>)[h.form] ?? this.youAre(h.form), FORMS[h.form].scale); }

  // ------------------------------------------------------------ abilities
  /** Double-tap boost: the body drives itself up and out. */
  breach() { const b = this.body; if (this.dir.world !== 'ocean' || this.busy) return; if (!b.m.leap) this.dash(); else if (!b.air) b.breachT = 3.2; }
  /** A burst of speed the way the stick points. In the air it waits, briefly, for the water. */
  dash() { const b = this.body; if (this.dir.world !== 'ocean' || this.busy) return; if (!b.burst.ready && b.burst.wait > 0.3) this.audio.spent(); b.burst.ask(); }
  /** Space: a flip in the air; anywhere else a dash with this body's own ability in it. */
  private lunge() { if (this.dir.world === 'ocean' && this.body.air) { this.flip(); return; } this.dash(); this.ability(); }
  /** Open the jaws and lunge at whatever is just ahead. A dash strikes too, with only a hint of aim. */
  strike() {
    const b = this.body; if (!this.hunting || this.busy || b.air || b.stun > 0 || this.jaw > 0) return false; this.jaw = 0.75; b.lunge(this.reef.eco.aim(b)); this.audio.bite(b.form); this.chase.shake = Math.max(this.chase.shake, 0.18); return true;
  }
  /** Reads the stick as it is now, so a direction pressed with the button counts. */
  flip(c: Ctl = this.input.poll(0)) { return this.dir.world === 'ocean' && this.body.air && this.body.flip(c.x, c.y, this.reef.env); }
  private ability() {
    if (this.dir.world === 'ocean' && this.body.air) { this.flip(); return; }
    if (this.cool > 0 || (this.dir.busy && this.dir.p > 0.05 && this.dir.p < 0.95)) return; const f = this.form, J = this.journal; this.cool = f === 'whale' || f === 'star' || f === 'orca' || f === 'giant-squid' ? 1.4 : f === 'crab' || f === 'fish' ? 0.32 : 0.7; this.audio.ability(f); let sub = '';
    if (f === 'star') { this.star.ability(); sub = 'Mass ejection under way'; } else if (f === 'planet') { this.planet.ability(); this.reef.energyT = 26; sub = 'The reef below will feel this'; } else if (f === 'micro') this.micro.ability();
    else if (f === 'atom') { this.atom.ability(); this.body.glow = 1; sub = `Energy rises to your ${this.nameOf(this.body.form, this.body).toLowerCase()}`; }
    else { const n = this.reef.ability(this.body); J.add(4 * n); if (f === 'whale') { sub = 'The school gathers to your song'; this.chase.shake = 0.5; } else if (f === 'orca') sub = 'The pod turns to you'; else if (f === 'shark') this.chase.shake = 0.35; else if (f === 'giant-squid') this.chase.shake = 0.6; else if (f === 'dolphin' && n) sub = `${n} ${n === 1 ? 'echo' : 'echoes'} came back`; }
    const k = J.resonate(FORMS[f].rung); if (k === 7) { J.add(1500); this.audio.cosmic(); this.hud.toast('Star to atom', 'Every scale is ringing. +1,500', true); this.reef.energyT = 60; G.uAurora.value = 1; for (const c of this.reef.creatures) c.glow = 1; } else if (k > 1) this.hud.toast(`${k} scales in resonance`, sub); else if (sub) this.hud.toast(FORMS[f].ability, sub);
  }
  private onSplash(c: Creature, v: number, out: boolean) { if (this.dir.world !== 'ocean' || c.form === 'crab') return; const d = c.pos.distanceTo(this.reef.cam.position); if (d < 40) this.audio.splash(v / (1 + d * 0.1), out, c.size); if (c === this.body) this.chase.shake = Math.max(this.chase.shake, clamp(v / 15, 0, 0.8)); }
  private onTrick(c: Creature) {
    if (c !== this.body || this.dir.world !== 'ocean') return; const log = c.tricks.log, name = callout(log), n = log.length; this.audio.trick(n); this.hud.trick(name, n > 1 && !/^(Double|Triple|Quad)/.test(name) ? `${n}-trick combo` : '', this.hold || this.frozen || this.staging);
  }
  private onLanded(c: Creature, tricks: readonly TrickId[], h: number) {
    if (c !== this.body || this.dir.world !== 'ocean' || h < 0.7) return; const J = this.journal, now = G.uTime.value, combo = now - this.leapWatch < 9 && this.leapWatch > 0 ? 1 : 0, n = tricks.length; this.leapWatch = now; J.leap(h); J.tricks += n; const pts = 50 + h * 25 + tricks.reduce((s, t) => s + TRICKS[t].points, 0) * (1 + 0.5 * Math.max(0, n - 1)) + combo * 60; J.add(pts); if (n) this.audio.flourish(n);
    this.hud.toast(n > 1 ? `${n}-trick breach` : n ? `${TRICKS[tricks[0]].name} breach` : h > 5 ? 'Skyward breach' : 'Breach', `${h.toFixed(1)} m high${combo ? ', back to back' : ''}. +${Math.round(pts)}`);
  }

  // ------------------------------------------------------------ simulation
  stepSim(dt: number, ctl: Ctl, ts = 1) {
    // Time leans back a little at the top of a leap, then lets go.
    const fly = this.body.air && this.dir.world === 'ocean' && this.body.peak > 1; this.tempo = damp(this.tempo, fly ? 1 - 0.40 * Math.exp(-((this.body.vel.y / 3.4) ** 2)) : 1, 9, dt);
    G.uTime.value += dt * this.tempo; const s = dt * ts * this.tempo, D = this.dir, h = D.hop, w = D.world; this.cool -= s; this.jaw -= s; G.uAurora.value *= Math.exp(-s / 45); this.journal.step(s); D.step(s, this.form); this.sail(s); const live = (id: WorldId) => id === w || h?.from === id || h?.to === id, c = (id: WorldId) => (id === D.world && !this.flight ? ctl : IDLE);
    if (live('star')) this.star.step(s, c('star')); if (live('planet')) this.planet.step(s, c('planet')); if (live('micro')) this.micro.step(s, c('micro')); if (live('atom')) this.atom.step(s, c('atom'));
    if (live('ocean')) {
      const steer = Math.hypot(ctl.x, ctl.y) + Math.abs(ctl.lift ?? 0) > 0.1 && D.world === 'ocean', view = this.reef.env.view, was = this.body, orbits = !was.flyer; if (steer) this.hintT = Math.min(this.hintT, 2.6);
      this.sinceAir = was.air ? 0 : this.sinceAir + s; const held = this.input.look.on && orbits; if (orbits && (steer || held) && this.idle > 0.25 && this.sinceAir > 0.9) this.chase.absorb(); view.yaw = this.chase.yaw.x; view.pitch = this.chase.aim;
      this.reef.step(s, this.body, D.world === 'ocean' && (!this.flight || this.flight.t > 0.7) ? ctl : IDLE); const b = this.body, rig = rigOf(b), L = this.input.look; this.chase.lookX = damp(this.chase.lookX, -L.x * 0.9, 12, s); this.chase.lookY = damp(this.chase.lookY, L.y * 0.5, 12, s); this.chase.brawl = damp(this.chase.brawl, this.reef.eco.embattled(b) && !b.air ? 1 : 0, 2.2, s); const zoom = b.boostK * (b.form === 'crab' ? 0.5 : 1) + b.burst.surge * 0.85;
      if (orbits && !b.air) this.chase.orbit(s, rig, { heading: b.form === 'crab' ? b.course : b.yaw, pitch: b.form === 'crab' || b.gripping ? 0 : b.pitch, roll: b.roll, boost: zoom, steer, side: -clamp(ctl.x, -1, 1), away: steer ? clamp(ctl.y, -1, 1) : 0, turn: this.input.spendTurn(s), held, rate: TRAIL[b.form] ?? b.m.turn * 0.9, recentre: b.form !== 'crab' && !b.gripping }); else this.chase.step(s, rig, b.yaw, b.air ? b.pitch * 0.35 : b.pitch, b.air ? 0 : b.roll, b.air ? 0 : zoom, b.air ? 0.34 : 0);
      this.idle = steer || held ? 0 : this.idle + s; const side = this.portrait > 0.5 ? 0.7 : 1; if (b.air) this.chase.swing(s, 0.98 * side, 3); else if (this.idle > 4 && !this.flight) this.chase.swing(s, rig.cine * side, 0.75); else this.chase.swing(s, 0, steer ? 4.5 : 2);
      if (this.flight) { this.flight.t += s / this.flight.dur; if (this.flight.t >= 1) this.flight = null; } const o = D.hop; if (o && (o.from === 'planet' || o.to === 'planet')) this.skyK = 1 - smooth(0.12, 0.97, D.p); else this.skyK = damp(this.skyK, 0, 3, s);
    }
    this.makeRoom(s); this.poseOcean(); const wetIn = w === 'ocean' && this.wasAbove && !this.reef.above ? 0 : this.wasAbove < this.reef.above && w === 'ocean' ? 1 : null; if (wetIn !== null) this.wet = Math.max(this.wet, wetIn); this.wasAbove = this.reef.above; this.wet = this.reef.above ? damp(this.wet, 0, 0.8, s) : damp(this.wet, 0, 9, s);
    const fast = w === 'ocean' && D.world === 'ocean' && !this.body.air ? this.body.boostK * 0.45 + Math.max(this.body.dash * 0.4, this.body.burst.surge * 0.62) : 0, fl = this.flight ? Math.sin(Math.PI * this.flight.t) : 0; this.rush = damp(this.rush, Math.max(fast, fl), 6, s); this.exposure = damp(this.exposure, EXPOSURE[D.world], 3, s);
    if (!this.busy && this.queued) { const q = this.queued; this.queued = null; q(); }
  }
  /** A big animal passing through the lens eases it aside, so a ramming orca is something you see and not something you are inside. */
  private makeRoom(s: number) {
    const at = SHOVE.copy(this.body.pos).add(this.chase.offset), want = PUSH.set(0, 0, 0);
    if (this.dir.world === 'ocean' && !this.flight) for (const o of this.reef.creatures) { if (o === this.body || o.away > 0 || o.size < 1.5) continue; const reach = o.size * 0.5 + 0.9, d = at.distanceTo(o.pos); if (d < reach) want.addScaledVector(AWAY.copy(at).sub(o.pos).multiplyScalar(1 / Math.max(d, 0.2)), reach - d); }
    this.room.lerp(want.clampLength(0, 4), 1 - Math.exp(-9 * s));
  }
  private readonly room = new Vector3();
  poseOcean() {
    const R = this.reef, cam = R.cam, b = this.body, rig = rigOf(b); this.chase.apply(cam, b.pos); cam.position.add(this.room); cam.near = rig.near; G.uLens.value = clamp(this.chase.offset.length() * 0.34, 0.04, 3.2); const fl = this.flight;
    if (fl) { const t = clamp(fl.t, 0, 1), k = t * t * (3 - 2 * t), a = fl.off, z = this.chase.offset, la = a.length(), lz = z.length(), L = Math.exp(lerp(Math.log(la), Math.log(lz), k)), da = a.clone().normalize(), dz = z.clone().normalize(), ang = Math.acos(clamp(da.dot(dz), -1, 1)); let d = dz; if (ang > 3.05) da.applyAxisAngle(new Vector3(0, 1, 0), 0.12); if (ang > 1e-3) { const kk = smooth(0.15, 1, t), an = Math.acos(clamp(da.dot(dz), -1, 1)), sn = Math.sin(an); d = da.multiplyScalar(Math.sin((1 - kk) * an) / sn).addScaledVector(dz, Math.sin(kk * an) / sn); }
      const end = cam.quaternion.clone(); cam.position.copy(b.pos).addScaledVector(d, L); const look = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(cam.position, b.pos, new Vector3(0, 1, 0))); cam.quaternion.copy(fl.q).slerp(look, smooth(0, 0.4, t)).slerp(end, smooth(0.5, 1, t)); cam.fov = lerp(fl.fov, this.chase.fov, k) + 9 * Math.sin(Math.PI * t); cam.near = lerp(0.05, rig.near, t); }
    if (this.skyK > 0.002) { const k = this.skyK, up = new Vector3(b.pos.x + 14 * k, 6 + 92 * k * k, b.pos.z + 46 * k), k2 = smooth(0, 0.55, k); cam.position.lerp(up, k2); const look = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(cam.position, new Vector3(b.pos.x, Math.min(b.pos.y, -2), b.pos.z - 4), new Vector3(0, 1, 0))); cam.quaternion.slerp(look, k2); cam.near = lerp(cam.near, 0.5, k2); }
    const need = R.groundAt(cam.position.x, cam.position.z) + (b.form === 'crab' ? 0.075 : isInsect(b.form) ? 0.06 : 0.42); if (cam.position.y < need) cam.position.y = need; cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); R.prepare();
  }

  // ------------------------------------------------------------ frame
  private loop(now: number) {
    const real = clamp((now - this.last) / 1000, 0, 0.25); this.last = now; if (this.lost) return; this.fps = damp(this.fps, 1 / Math.max(real, 0.001), 2, Math.min(real, 0.1));
    this.input.orbit = this.dir.world === 'ocean' && !this.body.flyer; const c = this.input.poll(real); if (!this.frozen) this.clock.advance(real, (dt) => this.stepSim(dt, c, this.hold ? 0.045 : 1)); this.adapt(real); if (this.frozen) this.dirty--; if (!this.frozen || this.dirty > 0) this.render(); this.ui(real); this.sound(real); if (++this.frames >= 2) window.__GAME_READY__ = true;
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

  private reticle(dt: number): Reticle | null {
    if (this.busy) return null; const W = innerWidth, H = innerHeight, v = new Vector3(), sc = (p: Vector3, cam: PerspectiveCamera) => { v.copy(p).project(cam); return v.z < 1 ? { x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H } : null; };
    if (this.form === 'star') { const o = this.star.planetPos, c = this.star.cam.position, d = o.clone().sub(c), L = d.length(), b = c.dot(d) / L, hid = b < 0 && L > -b && c.lengthSq() - b * b < 1; const q = sc(o, this.star.cam); return q && !hid && q.x > 40 && q.x < Math.min(W - 120, (this.hud.history.rail?.left ?? 1e9) - 130) && q.y > 90 && q.y < H - 130 ? { ...q, r: clamp((0.17 / L / Math.tan(this.star.orbit.fov * 0.00873)) * H * 0.5, 24, 120), label: 'Dive to Ocean Planet', key: 'Z', touch: 'Ocean Planet', kind: 'dive' } : null; }
    if (this.form === 'planet') { const n = COUNTRIES[this.planet.focus()].name; return { x: -99, y: -99, r: 1, label: `Dive to ${n}`, key: 'Z', touch: `Dive to ${n}`, kind: 'beacon' }; }
    const t = this.target; if (!t || this.dir.world !== 'ocean') return null; const q = sc(t.pos, this.reef.cam); if (!q) return null; const n = this.nameOf(t.form, t), touch = this.input.touchMode, d = t.pos.distanceTo(this.body.pos), a = this.aim;
    // Nothing is drawn under the creature history.
    const rail = this.hud.history.box, over = (y: number, r: number) => rail && y - r < rail.bottom + 8 && y + r + 52 > rail.top ? rail.left - 10 : undefined;
    // The frame glides between candidates and then rides along with the one it caught.
    const r = this.pxRadius(t) + 8, x0 = clamp(q.x, 60, W - (touch ? 60 : 190)), y = clamp(q.y, 84, H - (!touch || (H <= 480 && x0 < W * 0.55) ? 110 : H > 480 ? 322 + Math.min(r, 90) : 250)), edge = over(y, r), x = Math.max(60, Math.min(x0, (edge ?? 1e9) - r));
    /* On a phone the label stays above the thumbs. */ if (a.id < 0) { a.x = x; a.y = y; a.r = r; } const k = a.id === t.id ? 26 : 13; if (a.id !== t.id && Math.hypot(a.x - x, a.y - y) < 24) a.id = t.id; if (a.id < 0) a.id = t.id; a.x = damp(a.x, x, k, dt); a.y = damp(a.y, y, k, dt); a.r = damp(a.r, r, 14, dt);
    return { x: a.x, y: a.y, r: a.r, label: touch ? n : `Become ${n}`, key: 'E', touch: `Become ${n}`, kind: 'become', edge, dist: `${d.toFixed(d < 3 ? 1 : 0)} m` };
  }
  private beacons(): BeaconPoint[] | null {
    if (this.dir.world !== 'planet' || this.dir.busy) return null; const W = innerWidth, H = innerHeight, touch = this.input.touchMode, cam = this.planet.cam, at = this.voyage?.id ?? this.planet.focus(), v = new Vector3(), low = H <= 480 && touch, side = W < 641 ? 104 : low ? 330 : this.hud.history.rail ? W - this.hud.history.rail.left + 8 : 150, half = W < 641 ? 50 : 68, top = 70, bottom = H - (low ? 52 : touch ? 180 : 70);
    return spread(BEACONS.map((b) => { const facing = b.dir.dot(cam.position) > 1.1; v.copy(b.dir).project(cam); return { id: b.id, x: clamp((v.x * 0.5 + 0.5) * W, half + 8, W - side - half), y: clamp((0.5 - v.y * 0.5) * H + 20, top, bottom), show: facing && (!this.voyage || b.id === at), focus: b.id === at }; }), half * 2 - 8, touch ? 50 : 42, top, bottom);
  }
  private ui(dt: number) {
    this.track(dt); if (!this.target) this.aim.id = -1; const b = this.body, sea = this.dir.world === 'ocean', touch = this.input.touchMode; this.hintT -= dt; const y = b.pos.y, above = y > 0.3, h = y - Math.max(0, this.reef.groundAt(b.pos.x, b.pos.z)); const depth = !sea ? (this.dir.world === 'atom' ? `${this.atom.orbital} orbital` : '') : b.flyer ? `${h.toFixed(h < 10 ? 1 : 0)} m up` : b.form === 'crab' && y > -0.2 ? 'On the beach' : above ? `${y.toFixed(1)} m above the sea` : `${Math.max(0, -y).toFixed(0)} m deep`;
    const bite = this.hunting ? STRIKE_NAME[this.form]! : null; this.hud.hint(this.form, touch, this.hintT > 0 && !this.dir.busy, sea, bite); const F = FORMS[this.form].world === 'ocean';
    this.hud.frame({ form: this.form, name: F ? this.nameOf(this.form, b) : FORMS[this.form].name, log: this.dir.log, ret: this.reticle(dt), journal: this.journal, touch, busy: this.dir.busy, depth, size: F && b.isCalf ? `${b.size.toFixed(1)} m` : undefined, flip: sea && b.air && F, leaper: F && MOTION[b.form].leap > 0, dash: sea ? { charge: b.burst.charge, on: b.burst.active } : null, beacons: this.beacons(), strike: bite ? { label: bite, ready: this.jaw <= 0 } : null, vigor: sea ? b.vigor : null, event: sea ? this.reef.eco.event : null, nameOf: (f) => this.nameOf(f) }, dt); const s = this.input.stick; this.hud.stick(s.x, s.y, s.dx, s.dy, s.on);
  }
  private sound(dt: number) {
    const b = this.body, sea = this.dir.world === 'ocean', shore = sea ? clamp(1 - Math.abs(this.reef.ter.height(b.pos.x, b.pos.z)) / 7, 0, 1) : 0;
    this.audio.frame(dt, { form: this.form, world: this.dir.world, above: !!this.reef.above, speed: clamp(b.speed / b.m.boost, 0, 1.2), stride: b.form === 'crab' && b.grounded ? b.speed * 24 : 0, depth: Math.max(0, -b.pos.y), hidden: document.hidden, shore, wings: sea && b.flyer ? b.beat : 0, whirl: b.air ? b.tricks.whirl : 0 });
  }
}
