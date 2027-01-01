import { DepthTexture, HalfFloatType, Matrix4, NoToneMapping, PerspectiveCamera, Quaternion, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { ChaseCamera } from '../core/ChaseCamera';
import { FixedClock } from '../core/FixedClock';
import { COUNTRIES, COUNTRY_IDS, isCountry, type CountryId } from '../core/countries';
import { ERAS, eraOfWorld, type EraId } from '../core/eras';
import type { Deed } from '../core/facts';
import { CUSTOM, FORMS, isCephalopod, isEraWorld, isInsect, RUNGS, type EraForm, type EraWorldId, type FormId, type OceanForm, type RungId, type WorldId } from '../core/forms';
import { Bakes, G } from '../core/globals';
import { Haptics, type Feel } from '../core/Haptics';
import { Input, type Ctl } from '../core/Input';
import { clamp, damp, lerp, smooth } from '../core/math';
import { still } from '../core/motion';
import { updates, type FeatureId } from '../core/updates';
import { learnedAI } from '../ai/LearnedAIController';
import { Post } from '../core/Post';
import { settings } from '../core/Settings';
import { LearnedCreatures } from '../ai/LearnedCreatures';
import { ScaleDirector, type Hop } from '../core/ScaleDirector';
import { MOTION, NEWCOMERS, rigOf, type Creature } from '../creatures/Creature';
import { equip } from '../creatures/custom';
import { isHunter, STRIKE_NAME } from '../creatures/Ecosystem';
import type { Beast } from '../eras/Beast';
import { SPECIMEN, type Biome, type Genome, type Profile } from '../core/genome';
import { callout, TRICKS, type TrickId } from '../creatures/Tricks';
import { spread, type BeaconPoint } from '../ui/Beacons';
import { ControllerMap } from '../ui/ControllerMap';
import { FieldGuide } from '../ui/FieldGuide';
import { takeWing } from '../creatures/hybrid';
import { Creatures } from '../save/creatures';
import { Lab } from '../ui/Lab';
import type { HubCard, HubExtra } from '../ui/PauseHub';
import { Tutorial } from '../ui/Tutorial';
import { HUD, type Reticle } from '../ui/HUD';
import { AtomWorld } from '../worlds/AtomWorld';
import { MicroWorld } from '../worlds/MicroWorld';
import { BEACONS, PlanetWorld } from '../worlds/PlanetWorld';
import { LOCAL, Reef } from '../worlds/Reef';
import type { Solid, Touch } from '../worlds/Solids';
import type { Moment } from '../creatures/Feel';
import { StarWorld } from '../worlds/StarWorld';
import { seek } from './checkpoints';
import { Chronicle } from './Chronicle';
import { ABILITY_FEEL, Controls } from './Controls';
import { expose } from './debug';
import { Eras, ERA_STRIKE } from './Eras';
import { Expedition } from './Expedition';
import { FieldNotes } from './FieldNotes';
import { Journal } from './Journal';
import { listen } from './listen';
import { Sandbox, type GodAct } from './Sandbox';
import { world } from '../core/WorldState';
import { LifeStages } from '../animals/LifeStages';
import { OctopusCamo } from '../animals/OctopusCamo';
import { Progression } from '../progression/Progression';
import { Kits } from './Kits';
import { OrcaHunt } from './OrcaCombat';
import { WorldExplorer } from './WorldExplorer';
import { Life } from './Life';
import { Online } from './Online';
import { FungiWorld } from '../fungi/FungiWorld';
import { MicroZoom } from '../micro/MicroZoom';
import { MicrobeMode } from '../microbe/MicrobeMode';
import { Scaler } from '../core/Scaler';
import { fail, gently, graphics, Guard, NoWebGL, type Tier } from '../core/boot';
import { Voices } from './Voices';

const TIERS = {
  high:   { dpr: 1.75, msaa: 4, detail: 1,    shaft: 18, orbital: 44, caustic: 512, shadow: 4096, pixels: 3.7e6 },
  medium: { dpr: 1.25, msaa: 2, detail: 0.7,  shaft: 14, orbital: 32, caustic: 256, shadow: 2048, pixels: 2.1e6 },
  mobile: { dpr: 2.5,  msaa: 2, detail: 0.78, shaft: 14, orbital: 30, caustic: 256, shadow: 2048, pixels: 2.4e6 },
  lite:   { dpr: 1,    msaa: 0, detail: 0.4,  shaft: 8,  orbital: 16, caustic: 256, shadow: 1024, pixels: 1.1e6 },
  low:    { dpr: 0.5,  msaa: 0, detail: 0.4,  shaft: 8,  orbital: 16, caustic: 256, shadow: 1024, pixels: 2.1e6 },
} as const; /* A phone is drawn at 2 pixels to a point, or 2.5 on Sharp (see PHONE in WorldExplorer.ts), and Scaler takes that down when it has to. `pixels` is the most the scene is ever drawn at: a full-screen target costs up to 60 bytes a pixel, and a journey needs two. */
export const EXPOSURE: Record<WorldId, number> = { star: 0.86, planet: 1.08, ocean: 1.12, micro: 1.02, atom: 1.12, savanna: 1.0, cretaceous: 1.0 };
/** Where the choice of silence is kept. */ const MUTED = 'echotide.muted';
export const IDLE: Ctl = { x: 0, y: 0, boost: false };
/** How widely an old body circles while it waits for you. */
const LINGER: Record<OceanForm, number> = { dolphin: 4.4, whale: 24, orca: 9, shark: 6, manta: 6.5, turtle: 3.6, fish: 1.6, crab: 1.2, bird: 16, butterfly: 1.4, dragonfly: 1.8, octopus: 2.4, squid: 5, 'giant-squid': 17, custom: 6, urchin: 0.8, 'sea-lion': 7, sardine: 2, chicken: 2, human: 4, jellyfish: 2.4, frog: 1.2 };
/** How fast the camera comes round behind a body moving across the screen, rad/s, where the default is wrong. */
const TRAIL: Partial<Record<OceanForm, number>> = { crab: 0.75, octopus: 1.5, fish: 2.2 };
const LENS: Touch = { d: 0, n: new Vector3(), solid: null as unknown as Solid };
/** How deep a leaper can be and still make for the surface on one press, metres. */ const BREACH = 11;
interface Flight { t: number; dur: number; off: Vector3; q: Quaternion; fov: number }
const SHOVE = new Vector3(), PUSH = new Vector3(), AWAY = new Vector3();

/** A context from the fast GPU if there is one, and from any that will answer if not. */
function renderer(canvas: HTMLCanvasElement) {
  const o = { canvas, antialias: false, depth: false, stencil: false } as const; if (!('WebGL2RenderingContext' in window)) throw new NoWebGL();
  const context = canvas.getContext('webgl2', { alpha: true, depth: false, stencil: false, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }) ?? canvas.getContext('webgl2', { alpha: true, depth: false, stencil: false, antialias: false }); if (!context) throw new NoWebGL();
  return new WebGLRenderer({ ...o, context });
}

export class Game {
  // World and systems. Checkpoints and the debug API stage scenes through these, so they are readable from outside.
  readonly reef: Reef; readonly star: StarWorld; readonly planet: PlanetWorld; readonly micro: MicroWorld; readonly atom: AtomWorld; readonly dir = new ScaleDirector(); readonly chase = new ChaseCamera(); readonly hud = new HUD(); readonly audio = new AudioEngine(); readonly journal = new Journal(); readonly input: Input; readonly clock = new FixedClock(60);
  readonly r: WebGLRenderer; readonly tier: Tier; private q; private bakes: Bakes; post: Post;
  readonly map: ControllerMap; readonly tutorial: Tutorial; readonly haptics: Haptics; private readonly controls: Controls;
  readonly sandbox: Sandbox; /** Three abilities and a passive for every animal, and how well each is known. */ readonly kits = new Kits(this); /** Designs kept from the Lab. */ readonly creatures = new Creatures(); readonly eras: Eras; /** Biomes, Leviathans, the Trophy Reef, Photo Mode, and everything to do and find. */ readonly quest: Expedition; /** The blue whale, the pod, and the fight of an orca against a giant. */ readonly pod: OrcaHunt; /** The other seas, the depths, and what is hidden in them. */ readonly earth: WorldExplorer; /** Mycelium Hollow, under the island. */ readonly fungi: FungiWorld; /** The Micro-Lens: from a whole animal down to an atom. */ readonly lens: MicroZoom; /** Microbe Mode: inside one of the animals. */ readonly microbe: MicrobeMode; /** Survival mode, and the saves. */ readonly life: Life; /** The other players in these waters. */ readonly online: Online; /** Quests, levels, badges and the Home Den. */ readonly progress = new Progression(this); /** Growing up: four lives that begin small. */ readonly stages = new LifeStages(this); /** What the octopus is wearing. */ readonly camo = new OctopusCamo(this); /** Neural steering for the wildlife, if it is switched on. */ readonly learned: LearnedCreatures; readonly guide: FieldGuide; readonly lab: Lab; /** The last design let loose, and what the numbers said. */ released: { genome: Genome; profile: Profile } | null = null; readonly notes = new FieldNotes(); /** What has happened near you, and what the animals make of it. */ readonly chronicle = new Chronicle(); readonly voices: Voices;
  // Who you are, who you were, and who you could be.
  form: FormId = 'dolphin'; body: Creature; prev: Creature | null = null; prevForm: FormId | null = null; target: Creature | Beast | null = null; /** The era you dived or rose out of, so you can go back. */ private camp: { w: EraWorldId; f: FormId } | null = null; private podWatch = false; private targetT = 0; private flight: Flight | null = null; private queued: (() => void) | null = null;
  // Travel between countries: out to the planet, round, and down.
  private voyage: { id: CountryId; t: number } | null = null; private arriving = false; /** Set when a country was asked for explicitly, so checkpoints keep it. */ chosen: CountryId | null = null;
  // Review
  checkpoint = ''; readonly seed: number; hold = false; frozen = false; staging = false; dirty = 3; readonly review: boolean;
  // Feel
  wet = 0; exposure = 1.1; frames = 0; fps = 60; private skyK = 0; private rush = 0; /** How far the lens is under, eased, for the grading. */ private sunk = 1; private wasAbove = 0; private tempo = 1; /** Seconds until the signature ability is back, of how many. */ private cool = 0; coolFor = 1; /** Seconds until the next bite. */ private jaw = 0; private leapWatch = 0; private idle = 9; private sinceAir = 9; /** Seconds of hints left; they go soon after you start moving. */ hintT = matchMedia('(pointer: coarse)').matches ? 7 : 14; private aim = { x: 0, y: 0, r: 0, id: -1 };
  private last = 0; /** How much of full resolution is drawn just now. */ readonly scaler = new Scaler({ floor: 0.5 }); private lost = false; private readonly soft: boolean; private readonly guard = new Guard(); /** Frames in a row that threw. */ private faults = 0; private losses = 0; private lostT = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const P = new URLSearchParams(location.search), sd = Number(P.get('seed')); this.review = P.get('review') === '1'; const seed = P.has('seed') && Number.isFinite(sd) ? sd >>> 0 : 5612; this.seed = seed; this.voices = new Voices(seed, this.chronicle);
    this.r = renderer(canvas); this.r.toneMapping = NoToneMapping; this.r.setClearColor(0x0b4b64, 1);
    const gl = this.r.getContext(), ex = gl.getExtension('WEBGL_debug_renderer_info'), name = ex ? String(gl.getParameter(ex.UNMASKED_RENDERER_WEBGL)) : ''; this.soft = /swiftshader|llvmpipe|software|basic render/i.test(name);
    const ask = P.get('quality') as Tier | null; this.tier = ask && ask in TIERS ? ask : this.soft && !this.review ? 'low' : this.review ? (matchMedia('(pointer: coarse)').matches ? 'mobile' : 'high') : graphics(gl.getParameter(gl.MAX_TEXTURE_SIZE) as number); const q = (this.q = TIERS[this.tier]);
    this.bakes = new Bakes(this.r, q.caustic); this.post = new Post(this.r, q.msaa, q.shaft);
    const land = P.get('country'); this.chosen = isCountry(land) ? land : null; this.reef = new Reef(this.r, this.seed, COUNTRIES[this.chosen ?? 'bahamas'], q, { splash: (c, v, out) => this.onSplash(c, v, out), dashed: (c) => { if (c === this.body && this.dir.world === 'ocean') { this.audio.dash(c.form); this.feel('dash'); this.chase.shake = Math.max(this.chase.shake, 0.22); } }, trick: (c) => this.onTrick(c), landed: (c, s, h) => this.onLanded(c, s, h), moment: (c, k, p) => this.onMoment(c, k, p), thread: (c) => { if (c === this.body && this.dir.world === 'ocean') { this.journal.arches++; this.journal.add(60); this.audio.chime(2 + (this.journal.arches % 6)); this.hud.toast('Threaded the arch', '+60'); } }, wild: {
      struck: (v, caught) => { if (this.dir.world !== 'ocean') return; this.journal.strikes++; this.deed('strike', this.form); this.journal.add(caught ? 40 : 20); this.audio.thud(v.size, 0.7); this.feel('hit'); this.chase.shake = Math.max(this.chase.shake, 0.6); },
      ate: (_, size, n) => { if (this.dir.world !== 'ocean') return; this.audio.crunch(size); this.feel('eat'); this.journal.add(30 * n); this.deed('feed', this.form); this.hud.feed.fed(); this.survival.ate(size, n); this.progress.note('eat', n); this.stages.feed(); this.chronicle.ate(n); this.chase.shake = Math.max(this.chase.shake, 0.75); },
      hurt: (by, cost, routed) => { if (this.dir.world !== 'ocean') return; this.chase.shake = Math.max(this.chase.shake, 1.3 + cost * 2); this.hud.feed.hurt(cost); this.survival.struck(by.form, cost); this.feel('hurt', 0.7 + cost); if (routed) this.hud.toast('Driven off', `The ${this.nameOf(by.form, by).toLowerCase()} won that one. Keep your distance and your strength returns`); },
      alarm: (at, first) => { if (this.dir.world === 'ocean') this.audio.alarm(first, this.near(at, 70)); },
      impact: (at, size) => { if (this.dir.world !== 'ocean') return; const k = this.near(at, 40); if (k > 0.05) { this.audio.thud(size, k); this.chase.shake = Math.max(this.chase.shake, k * 0.5); } },
    } });
    this.eras = new Eras(this, q); this.star = new StarWorld(this.seed); this.planet = new PlanetWorld(); this.micro = new MicroWorld(this.seed, q.detail); this.atom = new AtomWorld(this.seed, q.orbital); this.body = this.reef.creatures[0]; this.chase.floor = (x, z) => this.reef.groundAt(x, z); this.sandbox = new Sandbox(this); this.lens = new MicroZoom(this); this.microbe = new MicrobeMode(this); this.quest = new Expedition(this); this.earth = new WorldExplorer(this); this.fungi = new FungiWorld(this);
    this.star.onHit = () => { G.uAurora.value = 1; world.flare(); this.sandbox.freeze(0.06, 0.25); this.star.orbit.punch = 0.9; this.feel('tide', 1.4); if (this.form === 'star') this.hud.toast('Aurora ignited', 'Your flare reached the planet. Every creature there is supercharged'); }; this.micro.onLit = (n) => { this.audio.chime(n % 11); this.journal.add(4); if (n === 6 || n === 14 || n === 24) this.hud.toast(`${n} cells linked`, 'The light is passing itself on'); };
    const labbed = (on: boolean) => { this.hud.root.classList.toggle('labbing', on); if (on) { updates.try('lab'); this.input.release(); this.map.toggle(false); this.quest.close(); this.hud.world.toggle(false); this.hud.toggleBook(false); this.guide.hide(); this.eras.expect(); } this.dirty = 3; this.clock.reset(); };
    this.guide = new FieldGuide(this.hud.root, this.notes, (f) => this.speciesName(f), this.kits.mastery); this.lab = new Lab(this.hud.root); this.map = new ControllerMap(this.hud.root); this.lab.onToggle = labbed; this.lab.onDrop = (g, b) => this.release(g, b); this.lab.shelf = this.creatures; this.lab.germs = this.microbe.log; this.lab.onInside = (id) => { this.lab.toggle(false); this.microbe.enter(null, id); }; this.lab.meets = (q) => this.progress.meets(q); this.lab.level = () => this.progress.level('custom');
    this.dir.onStart = (h) => this.hopStart(h); this.dir.onSwap = (h) => this.hopSwap(h); this.dir.onArrive = (h) => { this.skyK = 0; if (this.arriving && h.to === 'ocean') { this.arriving = false; this.welcome(); } if (isEraWorld(h.to)) this.landIn(h.to); };
    this.planet.setHome(this.country.id); this.hud.country(this.country.id); this.journal.countries.add(this.country.id); this.notes.deed('be', 'dolphin');

    this.journal.onInhabit = (f) => this.deed('be', f); this.notes.onUnlock = (f, n) => { if (!this.staging) this.chronicle.note(); if (!this.staging && n.on !== 'be' && n.on !== 'ability' && (this.eras.here || n.on === 'feed') && f === this.form) this.hud.toast('Field note unlocked', n.title); };
    const a = this.audio, i = (this.input = new Input(canvas)), H = this.hud, wake = () => { a.unlock(); this.input.touched = true; if (this.hold) { this.hold = false; this.clock.reset(); } }; i.onGesture = H.onGesture = wake; i.blocked = () => this.sheet;
    i.onAbility = () => this.lunge(); i.onSlot = (n) => this.kits.use(n); H.bar.onUse = (n) => { if (n === 1 || n === 2) this.kits.use(n); else this.lunge(); }; H.onAbility = () => this.ability(); i.onDash = () => this.dash(); i.onRail = () => H.rail.flip(); i.onFeed = () => H.feed.cycle(); this.chronicle.onAdd = (e) => H.feed.add(e); this.reef.eco.onSay = (e) => { if (!this.staging) this.chronicle.event(e); }; this.reef.eco.onHunt = () => { if (!this.staging) this.chronicle.hunt(); }; i.onStrike = H.onStrike = () => this.strike(); i.hunter = () => this.hunting || !!this.eras.here || !!this.sandbox.scale || world.abyss; const X = this.sandbox; i.onWhistle = H.onWhistle = () => X.combat.whistle(); i.onGod = () => X.god(); i.onAbyss = () => X.dark(); i.onPossess = () => { if (X.combat.openingFor) this.become(); else this.quest.photo.toggle(); }; i.onDeck = (d) => X.cycle(d); i.onBar = (d) => { if (world.god) X.aim(d); }; i.onFire = () => { if (world.god) X.do(); }; H.deck.onPick = (id) => { X.cast(id); }; H.deck.onGod = (id) => { X.do(id as GodAct); }; i.onSly = () => this.sly(); i.onJump = () => this.jumpKey(); i.onSink = () => this.sink(); i.onLab = () => this.lab.toggle(); i.onGuide = () => this.guide.toggle(); this.guide.onGesture = this.lab.onGesture = wake; H.rail.onGuide = (f) => { if (f) this.guide.show(f); else this.guide.toggle(); }; this.guide.onOpen = () => { H.toggleBook(false); H.rail.shut(); if (innerWidth < 1000) H.world.toggle(false); }; H.world.onEra = (id) => this.goEra(id); H.rail.onPick = (f) => this.goForm(f); i.onBecome = H.onBecome = () => this.become(); H.onReticle = (e) => i.through(e, () => this.become()); i.onDive = H.onDive = () => this.shift(1); i.onRise = H.onRise = () => this.shift(-1); i.onRung = (n) => { if (H.world.open) { if (n > 4) { H.world.toggle(false); this.goEra(n === 5 ? 'savanna' : 'cretaceous'); } else if (COUNTRY_IDS[n]) { H.world.toggle(false); this.goCountry(COUNTRY_IDS[n]); } } else this.goRung(RUNGS[n]); }; i.onWorld = () => H.world.toggle(); i.onEscape = () => this.back(); H.world.onPick = H.beacons.onPick = (id) => this.goCountry(id); i.onBreach = () => this.breach(); i.onReset = () => this.reset(); i.onMute = () => { a.setMuted(!a.muted); this.dirty = Math.max(this.dirty, 1); try { localStorage.setItem(MUTED, a.muted ? '1' : '0'); } catch { /* private mode */ } }; i.onJournal = () => H.toggleBook(); H.onBoost = (b) => { if (i.setBoost(b)) { if (this.form === 'crab') this.body.hop(); } else if (b) this.dash(); };
    i.onTap = (x, y) => this.tap(x, y); const M = this.map; M.onGesture = wake; H.onMenu = () => this.openHub(); M.onLab = () => this.lab.toggle(true); const Q = this.quest; M.onSettings = () => Q.settings.toggle(true); Q.settings.onGraphics = (q) => { this.earth.setQuality(q); this.earth.tell(); }; this.guide.onTrophies = i.onTrophies = () => Q.panel.toggle(true); i.onLog = () => Q.wild.panel.toggle(true); i.onSummon = () => { if (!this.fungi.take('sea')) Q.summon(); }; i.onNews = () => Q.news.toggle(true); this.lab.onTrophies = () => { this.lab.toggle(false); Q.panel.toggle(true); }; i.onLock = () => { if (!Q.hunt.aim()) H.toast('Nothing to aim at', 'Y calls a Leviathan'); }; H.world.onBiome = (id) => { this.earth.home(); Q.warp(id); };
    i.onSheetKey = (c) => { if (c === 'KeyM') { i.onMute(); return true; } if (Q.sheet && ((Q.panel.open && c === 'KeyK') || (Q.wild.panel.open && settings.action(c) === 'log') || (Q.news.open && c === 'KeyO'))) { Q.close(); return true; } return false; };
    i.onQuests = () => { if (!this.progress.board.open) this.progress.open(); }; i.onAnimals = H.animals.onSwitch = () => Q.animals.toggle(); Q.animals.onPick = (f) => { Q.animals.toggle(false); if (f === this.form && this.body.stage?.body && this.dir.world === 'ocean') { this.stages.restore(null); this.spawn(this.body); this.snapCam(); H.toast(this.speciesName(f), 'All grown up'); } else this.goForm(f); }; Q.animals.onYoung = (id) => { Q.animals.toggle(false); this.stages.start(id); }; Q.animals.germs = this.microbe.log; Q.animals.onMicrobe = (id) => { Q.animals.toggle(false); this.microbe.enter(null, id); }; Q.animals.now = () => ({ form: this.form, stage: this.stages.stage?.id ?? null, nameOf: (f) => this.speciesName(f), lived: this.journal.forms }); i.onCamo = () => { if (this.dir.world === 'ocean' && this.body.form === 'octopus') this.openCamo(); else this.input.onRung(6); }; H.animals.onGesture = wake; H.animals.onToggle = (on) => { if (on) { H.world.toggle(false); H.toggleBook(false); H.rail.shut(); this.guide.hide(); if (!this.camo.on) this.camo.blend(); } else this.focus(); this.dirty = 3; }; H.animals.onCamo = (o) => { this.camo.set(o); this.dirty = 3; };
    const hub: Record<HubCard, () => void> = { resume: () => {}, settings: () => Q.settings.toggle(true), log: () => Q.wild.panel.toggle(true), trophies: () => Q.panel.toggle(true), photo: () => { Q.photo.toggle(true); }, guide: () => this.guide.show(this.form), lab: () => this.lab.toggle(true), travel: () => H.world.toggle(true), map: () => M.toggle(true), news: () => Q.news.toggle(true), tutorial: () => this.teach(), worldmap: () => this.earth.open(true), micro: () => { this.lens.open(); }, saves: () => this.life.modal.toggle(true), animals: () => Q.animals.toggle(true), account: () => this.openAccount(), quests: () => this.progress.open('quests'), levels: () => this.progress.open('creature'), den: () => this.progress.open('den'), microbe: () => { this.microbe.enter(); } }; Q.hub.place = () => (this.dir.world === 'ocean' ? this.earth.place : null);
    const more: Record<HubExtra, () => void> = { mute: () => i.onMute(), journal: () => { Q.hub.toggle(false); H.toggleBook(true); this.trail = () => H.reading; }, god: () => { Q.hub.toggle(false); X.god(); }, dark: () => { Q.hub.toggle(false); X.dark(); }, boss: () => { Q.hub.toggle(false); Q.summon(); }, ping: () => { Q.hub.toggle(false); this.earth.sound(); }, feed: () => { Q.hub.toggle(false); H.feed.set(H.feed.zoom === 'stream' ? 'whisper' : 'stream'); }, scales: () => { Q.hub.toggle(false); H.rail.toggle(true); } };
    /* Opened from the menu, a sheet goes back to the menu; `trail` knows whether the one it was left by is still up. */ Q.hub.onPick = (k) => { Q.hub.toggle(false); hub[k](); const up: Partial<Record<HubCard, () => boolean>> = { settings: () => Q.settings.open, log: () => Q.wild.panel.open, trophies: () => Q.panel.open, guide: () => this.guide.open, lab: () => this.lab.open, travel: () => H.world.open, map: () => M.open, news: () => Q.news.open, worldmap: () => this.earth.map.open, saves: () => this.life.modal.open, animals: () => Q.animals.open, account: () => this.life.signIn.open, quests: () => this.progress.board.open, levels: () => this.progress.board.open, den: () => this.progress.board.open }; this.trail = up[k] ?? null; }; Q.hub.onExtra = (k) => { if (k === 'god' || k === 'dark' || k === 'boss') this.fungi.quit(); more[k](); };
    this.tutorial = new Tutorial(H.root); const L = this.tutorial; L.onGesture = wake; L.onStep = () => { a.chime(3 + L.at * 2); this.feel('trick'); }; L.onEnd = (done) => { if (done) { a.fanfare(1); this.feel('rank', 0.7); H.toast('You know the sea', 'Esc or Menu opens everything else', false); } }; settings.onChange(() => { this.dirty = 3; });
    M.onToggle = (on) => { H.root.classList.toggle('mapping', on); if (on) this.quest.close(); if (on) { H.world.toggle(false); H.toggleBook(false); H.rail.shut(); this.guide.hide(); } this.dirty = 3; this.clock.reset(); };
    this.haptics = new Haptics(() => (i.pad.active ? i.pad.now : null)); this.controls = new Controls(this); this.pod = new OrcaHunt(this); this.life = new Life(this); { const { account, modal, signIn } = this.life, who = () => { const n = account.user?.username ?? null; Q.hub.cloud(n); Q.settings.cloud(n); }; account.onChange(who); Q.settings.onAccount = () => this.openAccount(Q.settings); modal.onAccount = () => this.openAccount(modal); signIn.onSaves = () => { const from = this.trail?.() ? () => modal.open : null; signIn.toggle(false); modal.toggle(true); this.trail = from; }; this.online = new Online(this); account.init(); } this.survival.hooks.camouflage = () => this.camo.factor; this.learned = new LearnedCreatures(this); this.progress.mount(); this.stages.onEvolve = (_, fresh) => { if (!fresh) { this.progress.note('evolve'); this.progress.earn(25); } };
    try { if (localStorage.getItem(MUTED) === '1') a.setMuted(true); } catch { /* private mode */ }
    addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 150)); document.addEventListener('visibilitychange', () => { this.clock.reset(); if (document.hidden) this.sound(0); });
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.drop(); }); canvas.addEventListener('webglcontextrestored', () => this.regain());

    this.tune(this.earth.save.quality === 'high'); this.resize(); this.start(); if (this.review) this.warm(); const cp = P.get('checkpoint'); if (cp) seek(this, cp); if (this.review) { this.hold = !!cp; this.frozen = P.get('freeze') === '1'; } expose(this); this.guard.run('news', () => this.quest.news.greet(this.review, P.get('news'))); this.guard.run('tutorial', () => this.tutorial.greet(this.review || this.frozen || P.get('freeze') === '1', P.get('tutorial'))); if (this.review) this.run(); else void this.ease();
  }

  /** Something covers the sea, and has the keys. */ get sheet() { return this.lab.open || this.map.open || this.quest.open || this.earth.map.open || !!this.life?.open || !!this.progress.board?.open; }
  /** One of version 10's sheets, or Photo Mode, has opened or shut. */
  sheeted() { const on = this.quest.open || this.earth.map.open || !!this.life?.open || !!this.progress.board?.open, H = this.hud; H.root.classList.toggle('sheeted', on); if (on) { this.input.release(); H.animals.toggle(false); this.map.toggle(false); H.world.toggle(false); H.toggleBook(false); H.rail.shut(); this.guide.hide(); } this.dirty = 3; this.clock.reset(); }
  /** Whatever menu is up, for arrow keys and a D-pad to walk about in: a sheet, or one of the panels that leave the sea moving. */
  get menu(): HTMLElement | null { const H = this.hud; return (this.progress.board.open ? this.progress.board.el : null) ?? (this.microbe?.picking && !this.sheet ? this.microbe.hud.panel : null) ?? this.life.sheet ?? (this.earth.map.open ? this.earth.map.el : this.quest.sheet ?? (this.lab.open ? this.lab.el : this.map.open ? this.map.el : H.world.open ? H.world.el : this.online?.hud.open ? this.online.hud.el : H.animals.open ? H.animals.panel : this.guide.open ? this.guide.el : H.reading ? H.book : H.rail.compact && H.rail.open ? H.rail.el : null)); }
  private trail: (() => boolean) | null = null;
  /** The octopus's paintbox. Anyone else has only the skin they were born in. */
  openCamo() { if (this.dir.world !== 'ocean' || this.body.form !== 'octopus') { this.hud.toast('Only an octopus can do that', 'Become one, and wear whatever you like'); return; } this.hud.animals.toggle(); }
  openHub() { this.trail = null; if (!this.lab.open && !this.life.open) this.quest.hub.toggle(true); }
  /** What the account was opened from, if that was not the menu. */ private before: (() => void) | null = null;
  openAccount(from?: { toggle(on: boolean): void; open: boolean }) {
    const trail = this.trail?.() ? () => !!from?.open : null; this.before = from ? () => { from.toggle(true); this.trail = trail; } : null; from?.toggle(false); this.life.signIn.toggle(true);
  }
  /** Put every menu away. */
  shut() { const H = this.hud; this.trail = null; this.life.modal.toggle(false); this.life.signIn.toggle(false); this.progress.board.toggle(false); this.earth.map.toggle(false); this.quest.close(); this.lab.toggle(false); this.map.toggle(false); this.guide.hide(); H.rail.shut(); H.world.toggle(false); H.toggleBook(false); H.animals.toggle(false); this.online.hud.toggle(false); }
  /** Esc, and B: one step back. Whatever is open closes, to the menu if that is where it came from; with nothing open, this is the menu. */
  back() {
    if (this.quest.settings.cancel()) return; if (this.microbe.on && !this.sheet) { if (this.microbe.picking) this.microbe.pick(false); else this.microbe.leave(); return; } if (this.lens.on && !this.menu) { this.lens.close(); return; } if (this.life.signIn.open && this.before) { const again = this.before; this.shut(); again(); return; } const from = !!this.trail?.(), T = this.tutorial; if (this.menu || this.quest.photo.open) { this.shut(); if (from) this.quest.hub.toggle(true); } else if (T.on) T.end(false); else if (world.god) this.sandbox.god(false); else this.openHub();
  }
  /** Straight to something new, from the card or from the line that suggests it. */
  tryFeature(id: FeatureId) { this.shut(); if (id === 'microbe') this.microbe.enter('whale', 'bacterium'); else if (id === 'lab') this.lab.toggle(true); else if (id === 'travel') this.earth.open(true); else this.encounter(); }
  /** Put an animal that swims by what it has learned in front of you, hungry, and switch the learned swimming on. */
  encounter() {
    if (this.busy) this.settle(); if (this.dir.world !== 'ocean' || this.fungi.inside) this.embark('dolphin'); updates.try('ai'); learnedAI.setEnabled(true); const f: OceanForm = this.form === 'shark' ? 'orca' : 'shark', c = this.reef.find(f, this.body.pos, this.body), b = this.body, d = this.reef.cam.getWorldDirection(new Vector3()).setY(0).normalize(), far = 3.5 + c.size * 0.7 + b.size * 0.7, x = b.pos.x + d.x * far - d.z * 1.5, z = b.pos.z + d.z * far + d.x * 1.5, y = clamp(b.pos.y, this.reef.groundAt(x, z) + 1 + c.size * 0.4, -1.2);
    c.place(x, Math.max(y, this.reef.groundAt(x, z) + 0.6), z, Math.atan2(-d.z, d.x)); this.reef.eco.provoke(f); this.target = c; this.hud.toast(`A ${this.nameOf(f, c).toLowerCase()} that taught itself to swim`, 'It practised millions of times. Follow it and see where it goes'); this.feel('wonder'); this.dirty = 3; return c;
  }
  /** Begin the lesson again, as a dolphin in the open sea. */
  private teach() { this.tutorial.start(); if (this.form !== 'dolphin') this.goForm('dolphin'); }
  focus() { this.canvas.focus({ preventScroll: true }); }
  get survival() { return this.life.survival; } get saves() { return this.life.saves; }
  get country() { return this.reef.country; }
  /** Something to feel, if there is a controller in hand. */
  feel(f: Feel, k = 1) { if (!this.staging) this.guard.run('haptics', () => this.haptics.play(f, k)); }
  /** Do this as soon as the journey under way is over, instead of anything else that was waiting. */
  queue(f: () => void) { this.queued = f; }
  /** Thumbs on glass: not while there is a controller in hand. */
  private get touch() { return this.input.touchMode && !this.input.pad.active; }
  /** End any flight, hop or voyage where it stands. */
  settle() { this.lens?.quit(); this.microbe?.quit(); this.fungi?.quit(); for (const e of this.eras.all) e.settle(); this.flight = null; this.voyage = null; this.queued = null; this.arriving = false; if (this.dir.busy) this.dir.set(this.dir.world, this.form); this.skyK = 0; }
  /** Be at a scale immediately; only the review tools skip the journey. */
  jump(w: WorldId, f: FormId) { this.form = f; this.dir.set(w, f); this.exposure = EXPOSURE[w]; this.journal.inhabit(f); if (w === 'planet') this.planet.faceHome(); }
  get busy() { return this.dir.busy || !!this.flight || !!this.voyage || !!this.eras.here?.busy; }
  /** The body under your control wherever it lives, and the camera watching it. */
  get me(): Creature | Beast { return this.fungi?.body ?? this.eras.here?.body ?? this.body; }
  private get eye() { return (this.eras.here ?? this.reef).cam; }
  /** Something worth writing down has just been done. */
  deed(d: Deed, f: FormId) { this.notes.deed(d, f); if (f === this.form) { this.kits.deed(d); this.guard.run('wild', () => this.quest.wild.deed(d)); } }
  get cooling() { return this.cool; } /** Bring the signature ability back sooner. */ chill(s: number) { this.cool -= s; }
  private rest(sec: number) { this.cool = this.coolFor = this.kits.cooldown(sec); }
  /** What this coast calls its kind, whatever its age. */ speciesName(f: FormId) { return this.country.names[f] ?? FORMS[f].name; }
  /** What this coast calls this animal. The young have names of their own. */
  nameOf(f: FormId, c?: Creature | Beast | null) { const who = c ?? (f === this.form && this.dir.world === 'ocean' ? this.body : null), s = who && 'stage' in who && who.form === f ? who.stage : null; if (s?.body) return s.name; return f === 'orca' && c && 'isCalf' in c && c.isCalf ? 'Orca Calf' : this.country.names[f] ?? FORMS[f].name; }

  // ------------------------------------------------------------ lifecycle
  start() {
    this.lens.quit(); this.microbe.quit(); this.fungi.quit();
    this.earth.reset();
    this.chronicle.wipe(); this.hud.feed.clear(); this.voices.reset();
    this.sandbox.reset(); this.quest.reset(); this.pod.reset(); this.kits.reset(); this.camo.reset(); this.camp = null; this.podWatch = false; this.eras.reset(); this.reef.dismiss();
    G.uTime.value = 0; G.uAurora.value = 0; this.reef.reset(); this.star.tall = innerHeight > innerWidth; this.star.reset(); this.planet.reset(); this.micro.reset(this.seed); this.atom.reset(); this.flight = null; this.prev = null; this.prevForm = null; this.target = null; this.queued = null; this.voyage = null; this.arriving = false; this.tempo = 1; this.aim.id = -1; this.skyK = this.wet = this.rush = 0; this.cool = this.jaw = 0; this.exposure = EXPOSURE.ocean; this.form = 'dolphin'; this.dir.set('ocean', 'dolphin');
    this.inhabit(this.reef.creatures[0]); this.spawn(this.body); this.body.speed = 6; this.snapCam();
  }
  reset() { this.journal.reset(); this.chronicle.reset(); this.checkpoint = ''; this.hold = false; this.start(); this.hud.clearToast(); this.hud.clearTrick(); this.hintT = 8; }
  /** In the sea, in a body with a bite of its own. */
  get hunting() { return this.dir.world === 'ocean' ? isHunter(this.form) : !!this.eras.here && !!ERA_STRIKE[this.form]; }
  /** 1 at the player, falling to 0 at `far` metres. */
  private near(at: Vector3, far: number) { return clamp(1 - at.distanceTo(this.body.pos) / far, 0, 1); }
  inhabit(c: Creature) { for (const o of this.reef.creatures) { if (o.player || o === c) o.settle(); o.player = false; } c.player = true; c.follow = null; this.body = c; this.chase.portrait = this.portrait; }
  /** A good place to begin in this country: swimmers over the reef facing open coral, wings above the shore, small things among flowers. */
  spawn(c: Creature) {
    const R = this.reef, m = R.island.meadow; if (c.form === 'bird' || (c.form === 'custom' && c.flyer)) c.place(-26, 13, 6, 1.42); else if (isInsect(c.form)) c.place(m.x + 5, R.groundAt(m.x + 5, m.z) + 0.8, m.z, 1.5); else if (c.form === 'whale') c.place(47, -14, 12, 0.1); else if (c.form === 'giant-squid') c.place(62, -32, 4, 0.1); else if (c.form === 'octopus') c.place(1, R.groundAt(1, 8) + 0.6, 8, 0.1); else if (c.form === 'sardine') { const h = R.school.centre; c.place(h.x + 2, Math.max(h.y, R.groundAt(h.x + 2, h.z + 6) + 1), h.z + 6, 0.2); } else if (!LOCAL.has(c.form)) c.place(1.5, c.form === 'human' ? -2.4 : c.form === 'jellyfish' ? -3.4 : -5.6, 17, 0.02);
    for (const o of R.creatures) if (o.pod === c) R.fallIn(o); return c;
  }
  snapCam() { const c = this.body; this.chase.snap(rigOf(c), c.yaw, c.pitch * 0.8); this.room.set(0, 0, 0); this.roomV.set(0, 0, 0); this.arm = this.sight(); this.poseOcean(); }
  private get portrait() { return clamp((1.25 - innerWidth / innerHeight) / 0.8, 0, 1); }
  /** Compile every shader up front so no scale change ever hitches. */
  private warm() { const w = this.canvas.width, h = this.canvas.height; this.post.setSize(16, 16); this.bakes.caustics(); for (const id of ['star', 'planet', 'micro', 'atom', 'ocean'] as WorldId[]) this.draw(id, this.post.rtA, 1.6); for (const l of [false, true]) this.post.compose({ on: l, cx: 0.5, cy: 0.5, p: 0.5, inner: 'ocean' }, { exposure: 1, bloom: 0.3, wet: 0, rush: 0 }); this.post.setSize(w, h); }
  private run() { this.last = performance.now(); this.clock.reset(); this.r.setAnimationLoop((t) => this.frame(t)); }
  /** Compile a world's shaders side by side in the driver, without holding up the page. Whatever is not ready in time is simply waited for when it is drawn. */
  private async ready(id: WorldId, rt: WebGLRenderTarget) {
    const w = { star: this.star, planet: this.planet, micro: this.micro, atom: this.atom, ocean: this.reef }[id as 'ocean'], was = this.r.getRenderTarget(); this.r.setRenderTarget(rt); let done: Promise<unknown>; if (this.r.getContext().getExtension('KHR_parallel_shader_compile')) done = this.r.compileAsync(w.scene, w.cam); else { this.r.compile(w.scene, w.cam); done = new Promise((ok) => setTimeout(ok, 50)); } this.r.setRenderTarget(was);
    await Promise.race([done, new Promise((ok) => setTimeout(ok, 20_000))]);
  }
  /**
   * What `warm` does, for players: the sea first and at once, then the other worlds one at a time while you swim. Compiling them all before
   * the first frame froze the page for as long as it took, which on Windows is long enough for the browser to call it unresponsive.
   */
  private async ease() {
    try { await this.ready('ocean', this.post.rtA); } catch (e) { console.warn('Echotide: shaders were not ready early', e); } this.run();
    const rt = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: this.post.rtA.samples, depthTexture: new DepthTexture(16, 16) });
    try { for (const id of ['planet', 'star', 'micro', 'atom'] as WorldId[]) { while (this.frames < 30 || this.lost || this.busy || document.hidden) await new Promise((ok) => setTimeout(ok, 250)); await this.ready(id, rt); if (!this.busy && !this.lost) { const was = this.r.getRenderTarget(); this.draw(id, rt, 1.6); this.r.setRenderTarget(was); } } } catch (e) { console.warn('Echotide: a world will be prepared when it is visited', e); } finally { rt.depthTexture?.dispose(); rt.dispose(); }
  }
  /** The graphics driver has taken everything back. It usually returns it in a moment. */
  private drop() {
    this.lost = true; this.losses++; this.hud.root.classList.add('gl-lost'); clearTimeout(this.lostT); if (this.losses > 2) { this.halt('lost'); return; }
    const wait = () => { if (!this.lost) return; if (document.hidden) this.lostT = window.setTimeout(wait, 2000); else this.halt('lost'); }; this.lostT = window.setTimeout(wait, 8000);
  }
  /** Everything baked on the GPU is gone; make it again, and ask for less this time. */
  private regain() { clearTimeout(this.lostT); if (this.losses > 2) return; try { this.bakes.volume(); this.reef.bakeShadow(); for (const e of this.eras.all) e.bakeShadow(); this.scaler.cut(0.8); this.lost = false; this.resize(); this.hud.root.classList.remove('gl-lost'); this.clock.reset(); } catch (e) { this.halt('lost', e); } }
  private halt(why: 'lost' | 'frame', e?: unknown) { this.r.setAnimationLoop(null); this.lost = true; try { this.sound(0); void this.audio.ctx?.suspend(); } catch { /* it was only the sound */ } fail(why, e); }
  /** One bad frame is skipped; only when they keep coming is there no point going on. */
  private frame(now: number) {
    try { this.loop(now); this.faults = 0; } catch (e) { if (this.lost) return; if (!this.faults++) console.warn('Echotide: skipped a frame', e); try { this.r.autoClear = true; this.r.setRenderTarget(null); } catch { /* the next frame will tell */ } if (this.faults >= 30) this.halt('frame', e); }
  }
  /** Build an era and compile its shaders without showing it. */
  compile(w: EraWorldId) { const t = this.r.getRenderTarget(); this.eras.world(w); this.draw(w, this.post.rtB, 1.6); this.r.setRenderTarget(t); }
  /** How finely scenery is built on this machine, 0..1. */ get detail() { return this.q.detail; }
  resize() { this.dirty = 3; const d = Math.min(devicePixelRatio || 1, this.q.dpr, this.earth.cap) * (this.tier === 'low' ? 0.5 / Math.min(devicePixelRatio || 1, 0.5) : 1) * this.scaler.k; this.r.setPixelRatio(Math.min(d, Math.sqrt(this.q.pixels / Math.max(1, innerWidth * innerHeight)))); this.r.setSize(innerWidth, innerHeight, false); const w = this.canvas.width, h = this.canvas.height; this.post.setSize(w, h); G.uPx.value = h; this.chase.portrait = this.portrait; this.micro.portrait(this.portrait); }

  // ------------------------------------------------------------ becoming
  /** Bigger, faster and higher bodies can reach further. */
  private reach(c: Creature) { const b = this.body; return (isInsect(c.form) ? 7 : c.size < 0.5 ? 12 : 19) + c.size * 3.2 + b.size * 1.7 + b.speed * 0.75 + (b.form === 'bird' ? 12 : 0); }
  /** Best candidate in a generous forward cone; whoever is already held wins ties, so the reticle never flickers. */
  findTarget(): Creature | Beast | null {
    if (this.fungi.inside) return null; const land = this.eras.here; if (land && !this.dir.busy) { const R = this.hud.rail.box; return (land.target = land.findTarget((x, y) => !R || (x * 0.5 + 0.5) * innerWidth < R.left - 24 || (0.5 - y * 0.5) * innerHeight > R.bottom + 24)); }
    if (this.dir.world !== 'ocean' || this.dir.busy || this.flight) return null; const cam = this.reef.cam, asp = cam.aspect; let best: Creature | null = null, bs = 1e9; const v = new Vector3(), panel = this.hud.rail.box, mine = this.outline(); // never one of your own kind: you are that already
    for (const c of this.reef.creatures) { if (c === this.body || c.away > 0 || c.form === this.body.form) continue; const d = c.pos.distanceTo(this.body.pos); if (d > this.reach(c)) continue; v.copy(c.pos).applyMatrix4(cam.matrixWorldInverse); if (v.z > -0.05) continue; v.applyMatrix4(cam.projectionMatrix); if (Math.abs(v.x) > 0.86 || v.y > 0.80 || v.y < -0.86) continue; const px = (v.x * 0.5 + 0.5) * innerWidth, py = (0.5 - v.y * 0.5) * innerHeight; if (this.hud.covered(px, py)) continue; if (panel && (v.x * 0.5 + 0.5) * innerWidth > panel.left - 24 && (0.5 - v.y * 0.5) * innerHeight < panel.bottom + 24) continue; const s = Math.hypot(v.x * asp, v.y) * 0.8 + d / this.reach(c) - (c === this.target ? 0.32 : 0) - (c.yours ? 0.22 : 0) + (mine && d > this.body.size && Math.abs(px - mine.x) < mine.w * 0.6 && Math.abs(py - mine.y) < mine.h * 0.5 ? 0.8 : 0); if (s < bs) { bs = s; best = c; } } return best;
  }
  /** Re-aim, forgiving a target that has only just slipped out of view. */
  private track(dt: number) { const t = this.findTarget(); if (t) { this.target = t; this.targetT = 0.45; return; } this.targetT -= dt; if (this.targetT < 0 || this.eras.here || this.dir.world !== 'ocean' || this.busy || (this.target && this.target.pos.distanceTo(this.body.pos) > this.reach(this.target as Creature) * 1.25)) this.target = null; }
  private become() { if (this.fungi.take('become')) return; if (!this.busy) { const o = this.sandbox.combat.take(); if (o) { this.embody(o); return; } if (this.sandbox.scale === 'atom') { this.sandbox.forge(); return; } } if (this.busy) { this.queued ??= () => this.become(); return; } if (this.form === 'star' || this.form === 'planet') { this.shift(1); return; } if (this.dir.world !== 'ocean' && !this.eras.here) return; const t = this.target ?? this.findTarget(); if (t) this.embody(t); else this.hud.toast('No one close enough', 'Move nearer to a creature, then become it'); }
  /** Be this animal of the sea now, wherever you were, with no journey in between. */
  embark(f: OceanForm) { this.settle(); if (this.dir.world !== 'ocean') this.jump('ocean', this.body.form); if (this.body.form !== f) this.possess(this.reef.find(f, this.body.pos, this.body)); this.settle(); this.exposure = EXPOSURE.ocean; this.renewed(); this.snapCam(); }
  /** The body is the same and yet is not: look at it again. */
  renewed() { this.snapRig(); this.target = null; this.aim.id = -1; this.target = this.findTarget(); this.cool = 0; this.hintT = 9; this.dirty = 3; }
  private embody(t: Creature | Beast) { if (this.eras.here) this.take(t as Beast); else this.possess(t as Creature); }
  /** The same, on land or in an old sea. */
  private take(b: Beast) {
    const e = this.eras.here, was = this.form; if (!e || !b.form || b === e.body) return; e.possess(b); this.feel('possess'); this.prevForm = was; this.form = b.form; this.target = null; this.journal.possessed++; const first = this.journal.inhabit(b.form); this.audio.become(b.form); this.hintT = 9; this.hud.toast(first ? this.youAre(b.form) : this.nameOf(b.form), `Your ${this.nameOf(was).toLowerCase()} lives on without you`);
  }
  /** Leave one body, which goes on living, and fly into another. */
  possess(c: Creature) {
    const o = this.body; if (c === o) return; this.feel('possess'); const cam = this.reef.cam, ashore = isInsect(c.form) || (LOCAL.has(c.form) && c.pos.y > -2), stays = LOCAL.has(o.form) || o.form === 'octopus' || o.form === 'jellyfish' || o.afoot; o.yours = true; for (const k of this.reef.creatures) if (k !== o) k.follow = null;
    o.follow = stays || (ashore && !o.flyer) ? null : c; o.anchor.copy(o.follow ? c.pos : o.pos); o.orbit = LINGER[o.form] + (o.follow ? c.size * 0.75 : 0); o.depth = o.form === 'bird' ? clamp(o.pos.y, 7, 16) : isInsect(o.form) ? 0.8 : Math.min(-1.5, o.pos.y); o.leapT = Math.max(o.leapT, 9); o.perchT = 4;
    this.prev = o; this.prevForm = o.form; this.inhabit(c); this.reef.eco.handover(o, c); c.leapT = 99; this.form = c.form; this.flight = { t: 0, dur: clamp(1.05 + cam.position.distanceTo(c.pos) * 0.012, 1.1, 2.0), off: cam.position.clone().sub(c.pos), q: cam.quaternion.clone(), fov: cam.fov }; const p = this.chase; p.yaw.set(c.yaw); p.pitch.set(c.pitch * 0.8); p.roll.set(0); p.side.set(0); p.aim = p.cine = 0; p.centre(); this.snapRig(); this.target = null;
    this.journal.possessed++; const first = this.journal.inhabit(c.form); this.audio.become(c.form); this.hintT = 9; const was = this.nameOf(o.form, o).toLowerCase(), verb = o.form === 'crab' ? 'scuttles' : o.form === 'frog' ? 'hops' : o.form === 'jellyfish' ? 'drifts' : o.form === 'urchin' || o.stage?.id === 'caterpillar' ? 'creeps' : o.afoot ? 'walks' : o.form === 'octopus' ? 'crawls' : isCephalopod(o.form) ? 'jets' : o.flyer ? 'flies' : 'swims'; this.hud.toast(first ? this.youAre(c.form, c) : this.nameOf(c.form, c), `Your ${was} ${verb} on without you`);
  }
  private youAre(f: FormId, c?: Creature) { const n = this.nameOf(f, c).toLowerCase(); return `You are ${/^[aeiou]/.test(n) ? 'an' : 'a'} ${n}`; }
  private snapRig() { const r = rigOf(this.body), p = this.chase; p.fit(r); }

  private tap(x: number, y: number) {
    this.canvas.focus({ preventScroll: true }); if (this.hud.world.open) { this.hud.world.toggle(false); return; } if (this.fungi.tap(x, y)) return; const land = this.eras.here; if (this.busy) return; if (this.sandbox.scale) { this.sandbox.tap(x, y); return; } if (this.dir.world !== 'ocean' && !land) return; if (this.sandbox.combat.counter()) return; const cam = this.eye, v = new Vector3(), me = this.me; let best: Creature | Beast | null = null, bd = 1e9;
    for (const c of land ? land.beasts : this.reef.creatures) { if (c === me || !c.form || c.form === this.form || c.away > 0 || c.pos.distanceTo(me.pos) > (land ? 30 + c.size * 4 : this.reach(c as Creature) * 1.4)) continue; v.copy(c.pos).project(cam); if (v.z > 1) continue; const px = (v.x * 0.5 + 0.5) * innerWidth, py = (0.5 - v.y * 0.5) * innerHeight, d = Math.hypot(px - x, py - y), r = this.pxRadius(c) + 26; if (d < r && d < bd) { bd = d; best = c; } } if (best) this.embody(best);
  }
  private pxRadius(c: Creature | Beast) { const cam = this.eye, d = Math.max(0.05, cam.position.distanceTo(c.pos)); return clamp((c.size * 0.46 / d / Math.tan((cam.fov * Math.PI) / 360)) * innerHeight * 0.5, 17, innerHeight * 0.24); }

  // ------------------------------------------------------------ the ladder
  private shift(d: 1 | -1) {
    if (this.fungi.take(d > 0 ? 'dive' : 'rise')) return;
    if (this.busy) { this.queued ??= () => this.shift(d); return; } const F = FORMS[this.form], to = d > 0 ? F.in : F.out; if (!to) { this.hud.toast(d > 0 ? 'Nothing smaller to be' : 'Nothing larger to be', d > 0 ? 'X rises back through the ladder' : 'Z dives back toward the sea'); return; }
    if (this.form === 'micro' && d < 0 && this.camp) this.travel(this.camp.w, this.camp.f); else if (this.form === 'micro' && d < 0) this.travel('ocean', this.body.form); else if (FORMS[to].world === 'ocean') this.travel('ocean', to); else this.travel(FORMS[to].world, to); // you always rise back into the body you dived out of
  }
  private goRung(r: RungId) { this.goForm(r); }
  /** Be any form again from anywhere; the nearest body of that kind is chosen. */
  goForm(f: FormId) { if (this.busy) { this.queued ??= () => this.goForm(f); return; } if (f === this.form) return; if (f === 'custom') this.revive(); this.travel(FORMS[f].world, f); }
  /** Make sure the last lab design has a body to go to. */
  revive() { const w = FORMS.custom.world; if (isEraWorld(w)) { const e = this.eras.world(w); if (!e.hasCustom) { e.release(SPECIMEN.genome); } } else if (!this.reef.creatures.some((c) => c.form === 'custom')) this.spawn(this.reef.adopt()); }
  private travel(w: WorldId, f: FormId, pace = 1) {
    this.fungi.quit();
    if (isEraWorld(w) || isEraWorld(this.dir.world)) { this.cross(w, f, pace); return; }
    if (this.dir.world === 'planet' && w !== 'star' && this.planet.focus() !== this.country.id && !this.voyage) { this.enter(this.planet.focus()); this.arriving = true; } // you land wherever the globe was turned to
    if (w === 'ocean') { const o = this.dir.world; if (o === 'ocean') { this.possess(this.reef.find(f as OceanForm, this.body.pos, this.body)); return; } this.wake(f as OceanForm); }
    if (this.dir.plan(w, f, this.body.form, pace)) this.hud.clearToast();
  }

  /** Have the right body ready in the sea before anyone sees it. */
  private wake(f: OceanForm) { if (this.body.form !== f) { const c = this.reef.find(f, this.body.pos); this.prev = this.body; this.prevForm = this.body.form; this.body.yours = true; this.body.anchor.copy(this.body.pos); this.body.depth = Math.min(-2, this.body.pos.y); this.inhabit(c); this.reef.eco.handover(this.prev, c); } this.snapCam(); }

  // ------------------------------------------------------------ eras
  /** To, from or within another era. Eras sit beside the ladder, so it is one lens hop from anywhere. */
  private cross(w: WorldId, f: FormId, pace: number) {
    const from = this.dir.world, micro = from === 'micro' || from === 'atom'; if (isEraWorld(w)) {
      const e = this.eras.world(w); if (from === w) { const b = e.beasts.filter((o) => o.form === f && o !== e.body && o.away <= 0).sort((p, q) => p.pos.distanceToSquared(e.body.pos) - q.pos.distanceToSquared(e.body.pos))[0]; if (b) this.take(b); return; }
      e.embody(f as EraForm | 'custom', !this.eras.visited.has(w)); this.camp = null; this.prevForm = this.form;
    } else { this.camp = isEraWorld(from) && w !== 'ocean' ? { w: from, f: this.form } : null; if (w === 'ocean') this.wake(f as OceanForm); }
    if (this.dir.leap(w, f, 2 * pace, !(w === 'planet' || w === 'star' || micro))) this.hud.clearToast();
  }
  /** Travel to another time and place, as whoever you last were there. */
  goEra(id: EraId) {
    if (this.busy) { this.queued = () => this.goEra(id); return; } this.hold = false; const E = ERAS[id], w = E.world; if (this.dir.world === w) { this.hud.toast(`Already in the ${E.name}`, E.blurb); return; }
    if (id === 'modern-ocean') { this.travel('ocean', this.body.form); return; } const e = this.eras.world(w as EraWorldId), last = this.eras.visited.has(w as EraWorldId) ? e.body.form : null; this.travel(w, last ?? E.lead);
  }
  /** The first sight of an era says when you are. */
  private landIn(w: EraWorldId) { const E = ERAS[w]; if (!this.eras.visited.has(w)) { this.eras.visited.add(w); this.hud.toast(E.name, E.time === 'Today, on land' ? E.blurb : `${E.time}. ${E.blurb}`); } this.deed('era', this.form); this.hintT = 10; }
  /** Be in an era immediately; for review tools and the Lab. */
  arrive(w: EraWorldId, f: FormId, fresh = false) { const e = this.eras.world(w); if (f === 'custom') this.revive(); if (this.dir.world !== w) this.prevForm = this.form; e.embody(f as EraForm | 'custom', fresh || !this.eras.visited.has(w)); this.eras.visited.add(w); this.jump(w, f); e.snap(); this.deed('era', f); this.target = this.findTarget(); this.dirty = 3; }
  /** Out of the Lab and into the world, in the body you just designed. */
  release(g: Genome, biome: Biome) {
    this.settle(); this.hold = false; const w: WorldId = biome === 'modern-ocean' ? 'ocean' : biome, p = equip(g, w); this.notes.forget('custom'); this.reef.dismiss(); for (const e of this.eras.all) e.dismiss(); if (this.body.form === 'custom') this.inhabit(this.reef.creatures[0]);
    if (isEraWorld(w)) { this.eras.world(w).release(g); this.arrive(w, 'custom', true); } else { const from = this.body, c = this.spawn(this.reef.adopt()); from.yours = true; this.prev = from; this.prevForm = this.form; this.inhabit(c); this.reef.eco.handover(from, c); this.jump('ocean', 'custom'); this.snapCam(); }
    this.audio.become('custom'); this.hintT = 12; this.hud.toast(`${FORMS.custom.name} is loose`, `${p.niche}. ${p.fit[biome]}% fit for this place`); this.released = { genome: SPECIMEN.genome, profile: p }; this.dirty = 3; this.clock.reset(); return p;
  }
  /** N: get low, or for a bat, call out. */
  private sly() { const e = this.eras.here; if (!e || this.busy) return; if (e.body.species === 'bat') this.ability(); else e.crouch(); }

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
    this.fungi.quit();
    const f = this.body.form, R = this.reef; this.chosen = id; R.settle(COUNTRIES[id]); this.planet.setHome(id); this.prev = this.prevForm = this.target = null; this.inhabit(this.spawn(R.find(f, this.body.pos))); if (this.journal.countries.size < 5 && !this.journal.countries.has(id)) this.journal.add(200); this.journal.countries.add(id); this.hud.country(id);
  }
  private welcome() { this.hud.toast(this.country.name, this.country.blurb); this.hintT = 9; }
  private hopStart(h: Hop) { this.audio.shift(h.inward, h.dur); this.feel('morph'); if (h.to === 'ocean') this.snapCam(); if (h.to === 'planet' && (h.from === 'ocean' || isEraWorld(h.from))) this.planet.faceHome(); if (h.to === 'micro' && h.inward) this.micro.reset(this.seed); }
  private hopSwap(h: Hop) { this.form = h.form; const first = this.journal.inhabit(h.form); this.hintT = 9; this.audio.become(h.form); if (first) this.hud.toast(({ star: 'You are a star', planet: 'You are an ocean planet', micro: 'You are a single cell', atom: 'You are an electron' } as Partial<Record<FormId, string>>)[h.form] ?? this.youAre(h.form), FORMS[h.form].scale); }

  // ------------------------------------------------------------ abilities
  /** Double-tap boost: the body drives itself up and out. */
  breach() { if (this.fungi.take('dash')) return; if (this.survival.spent) { this.audio.spent(); return; } const b = this.body; if (this.eras.here) { this.dash(); return; } if (this.dir.world !== 'ocean' || this.busy) return; if (!b.m.leap) this.dash(); else if (!b.air) b.breachT = 3.2; }
  /** A burst of speed the way the stick points. In the air it waits, briefly, for the water. */
  dash() { if (this.fungi.take('dash')) return; if (this.survival.spent) { this.audio.spent(); return; } this.sandbox.combat.dodge(); const b = this.body, e = this.eras.here; if (e) { if (!this.busy) e.dash(); return; } if (this.dir.world !== 'ocean' || this.busy) return; if (!b.burst.ready && b.burst.wait > 0.3) this.audio.spent(); b.burst.ask(); }
  /** A: out of the water and into the air, and in the air a trick. Bodies that cannot leap hop, or put on a burst. */
  leap() {
    if (this.fungi.take('dash')) return;
    const e = this.eras.here; if (e) { if (!this.busy && e.body.jump()) this.feel('dash', 0.7); else this.dash(); return; } if (this.dir.world !== 'ocean') { this.ability(); return; } if (this.busy) return;
    if (this.body.air) this.flip(); else if (this.body.gait === 'crab') { if (this.body.rise(this.reef.env)) this.feel('dash', 0.7); } else if (this.form === 'chicken') this.ability(); else if (this.body.afoot) { if (this.body.gait !== 'cocoon' && this.form !== 'urchin' && (this.form === 'custom' ? takeWing(this.body, this.reef.env) || this.body.hop(3.2) : this.body.hop())) { this.feel('dash', 0.5); if (this.form === 'custom' && CUSTOM.glides && !this.body.flyer) this.body.flutter = 1.6; } } else this.breach();
  }
  /** Space in the Simple scheme. Near the surface it is a breach, and in the air a flip; deep down, or on wings, keeping it held is the climb. */
  private jumpKey() { if (this.fungi.take('jump')) return; const b = this.body; if (this.eras.here ? this.eras.here.body.m.gait === 'ground' : this.dir.world !== 'ocean' || b.air || b.gait === 'crab' || b.afoot || (b.m.leap > 0 && -b.pos.y < BREACH)) this.leap(); }
  /** B: down. A breach on its way up is called off; on foot, get low. */
  sink() { if (this.fungi.take('sink')) return; this.sandbox.combat.dodge(); this.body.breachT = 0; const e = this.eras.here; if (e && !this.busy) e.crouch(); else if (!e && this.dir.world === 'ocean' && this.body.gait === 'crab' && !this.body.paddling && !this.busy) this.body.digging = !this.body.digging; }
  /** X: the signature ability, as Space, with the bite if this body has one. */
  act() { if (this.fungi.take('become')) return; if (this.sandbox.combat.counter()) return; if (this.dir.world === 'ocean' && this.body.air) this.flip(); else if (this.input.hunter()) { this.strike(); if (this.input.kit && this.hunting && !this.loud) this.ability(); } else this.lunge(); }
  /** A roar would send the meal running, so with prey in reach X keeps quiet and bites. */
  private get loud() { const f = this.form, e = this.eras.here; return !!e && (f === 'lion' || f === 'trex') && !!e.eco.aim(e.body); }
  /** The left trigger: the voice of this body, without the dash. */
  ping() { if (this.dir.world !== 'ocean' || !this.body.air) this.ability(); }
  /** Bring the camera round behind the body. */
  centre() { (this.eras.here?.chase ?? this.chase).centre(); }
  /** Space: a flip in the air; anywhere else a dash with this body's own ability in it. */
  private lunge() { if (this.fungi.take('ability')) return; if (this.eras.here) { this.sandbox.combat.dodge(); this.ability(); return; } if (this.dir.world === 'ocean' && this.body.air) { this.flip(); return; } this.dash(); this.ability(); }
  /** Open the jaws and lunge at whatever is just ahead. A dash strikes too, with only a hint of aim. */
  strike() {
    if (this.fungi.take('strike')) return true;
    if (this.sandbox.scale) return this.sandbox.use(); if (this.sandbox.combat.counter()) return true; if (world.abyss && !this.hunting) { this.ability(); return true; }
    const e = this.eras.here; if (e) { if (this.busy) return false; if (!this.hunting) { this.ability(); return true; } return e.strike(); }
    const b = this.body; if (!this.hunting || this.busy || b.air || b.stun > 0 || this.jaw > 0) return false; this.jaw = 0.75; b.lunge(this.reef.eco.aim(b)); this.audio.bite(b.form); this.feel('strike'); this.chase.shake = Math.max(this.chase.shake, 0.18); this.quest.bite(); return true;
  }
  /** Reads the stick as it is now, so a direction pressed with the button counts. */
  flip(c: Ctl = this.input.poll(0)) { return this.dir.world === 'ocean' && this.body.air && this.body.flip(c.x, c.y, this.reef.env); }
  /** Space, without the dash. */ useAbility() { this.cool = 0; this.ability(); }
  private ability() {
    if (this.fungi.take('ability')) return;
    const land = this.eras.here; if (land) { if (this.cool > 0 || this.busy) return; this.rest(land.body.size > 6 ? 2.2 : this.form === 'bat' ? 0.9 : 1.2); this.sandbox.ping(); const sub = land.ability(); this.kits.signature(1); const k = this.journal.resonate(FORMS[this.form].rung); this.journal.add(8); this.hud.toast(k > 1 ? `${k} scales in resonance` : FORMS[this.form].ability, sub); return; }
    if (this.dir.world === 'ocean' && this.body.air) { this.flip(); return; }
    if (this.cool > 0 || (this.dir.busy && this.dir.p > 0.05 && this.dir.p < 0.95)) return; const f = this.form, J = this.journal; this.rest(this.body.gait === 'cocoon' ? 1.6 : f === 'urchin' ? 2.8 : f === 'human' ? 3.4 : f === 'chicken' || f === 'jellyfish' || f === 'sea-lion' || f === 'sardine' ? 1.4 : f === 'whale' || f === 'star' || f === 'orca' || f === 'giant-squid' ? 1.4 : f === 'crab' || f === 'fish' ? 0.32 : 0.7); this.sandbox.ping(); this.audio.ability(f); this.feel(ABILITY_FEEL[f] ?? 'pulse'); this.deed('ability', f); let sub = '';
    if (f === 'star') { this.star.ability(); sub = 'Mass ejection under way'; } else if (f === 'planet') { this.planet.ability(); this.reef.energyT = 26; sub = 'The reef below will feel this'; } else if (f === 'micro') this.micro.ability();
    else if (f === 'atom') { this.atom.ability(); this.body.glow = 1; sub = `Energy rises to your ${this.nameOf(this.body.form, this.body).toLowerCase()}`; }
    else { const n = this.reef.ability(this.body); this.kits.signature(n); this.stages.used(); J.add(4 * n); if (f === 'whale') { sub = 'The school gathers to your song'; this.chase.shake = 0.5; } else if (f === 'orca') sub = this.pod.call() ?? (this.reef.eco.ring.start(this.body, 44) ? 'The pod fans out to hunt with you' : 'The pod turns to you'); else if (f === 'shark') this.chase.shake = 0.35; else if (f === 'giant-squid') this.chase.shake = 0.6; else if (f === 'custom') sub = `${n} ${n === 1 ? 'animal' : 'animals'} within reach`; else if (f === 'dolphin' && n) sub = `${n} ${n === 1 ? 'echo' : 'echoes'} came back`; if (f === 'dolphin') this.earth.ping(true); }
    const k = J.resonate(FORMS[f].rung); if (k === 7) { J.add(1500); this.audio.cosmic(); this.hud.toast('Star to atom', 'Every scale is ringing. +1,500', true); this.reef.energyT = 60; G.uAurora.value = 1; for (const c of this.reef.creatures) c.glow = 1; } else if (k > 1) this.hud.toast(`${k} scales in resonance`, sub); else if (sub) this.hud.toast(FORMS[f].ability, sub);
  }
  private onSplash(c: Creature, v: number, out: boolean) { if (this.dir.world !== 'ocean' || c.gait === 'crab' || c.afoot) return; const d = c.pos.distanceTo(this.reef.cam.position); if (d < 40) this.audio.splash(v / (1 + d * 0.1), out, c.size); if (c === this.body) this.feel(out ? 'breach' : 'splash', clamp(0.45 + v / 22, 0.5, 1)); if (c === this.body) this.chase.shake = Math.max(this.chase.shake, clamp(v / 15, 0, 0.8)); }
  private onTrick(c: Creature) {
    if (c !== this.body || this.dir.world !== 'ocean') return; const log = c.tricks.log, name = callout(log), n = log.length; this.audio.trick(n); this.feel('trick'); this.hud.trick(name, n > 1 && !/^(Double|Triple|Quad)/.test(name) ? `${n}-trick combo` : '', this.hold || this.frozen || this.staging);
  }
  private onLanded(c: Creature, tricks: readonly TrickId[], h: number) {
    if (c !== this.body || this.dir.world !== 'ocean' || h < 0.7) return; this.guard.run('wild', () => this.quest.wild.splash(tricks.length, h)); const J = this.journal, now = G.uTime.value, combo = now - this.leapWatch < 9 && this.leapWatch > 0 ? 1 : 0, n = tricks.length; this.leapWatch = now; this.deed('breach', this.form); J.leap(h); J.tricks += n; const pts = 50 + h * 25 + tricks.reduce((s, t) => s + TRICKS[t].points, 0) * (1 + 0.5 * Math.max(0, n - 1)) + combo * 60; J.add(pts); if (n) this.audio.flourish(n);
    this.hud.toast(n > 1 ? `${n}-trick breach` : n ? `${TRICKS[tricks[0]].name} breach` : h > 5 ? 'Skyward breach' : 'Breach', `${h.toFixed(1)} m high${combo ? ', back to back' : ''}. +${Math.round(pts)}`);
  }

  /** How the player's own body moves, answered: a little shake, a little sound, a breath of slow motion for the best of it, and the neighbours. */
  private onMoment(c: Creature, k: Moment, p: number) {
    if (c !== this.body || this.dir.world !== 'ocean' || this.staging) return; this.guard.run('wild', () => this.quest.wild.moment(k)); const A = this.audio, C = this.chase, big = c.size > 9, shake = (v: number) => { C.shake = Math.max(C.shake, v); }; switch (k) {
      case 'leap': if (big) { shake(1.5); this.reef.eco.wheel(c.pos); } else this.reef.eco.frolic(c); if (p > 9 || big) A.cue('swell', 0.5); break;
      case 'splashdown': { const n = c.tricks.log.length; shake(big ? 2.6 : clamp(0.5 + p * 0.09, 0.5, 1.3)); this.reef.eco.frolic(c); if (c.porps > 1 || n) A.cue('swell', clamp((c.porps - 1 + n) / 3, 0.3, 1.3)); if (n > 1 || (c.porps === 1 && p > (big ? 3 : 5.2))) this.sandbox.savour(n > 1 ? 0.36 : 0.3); break; }
      case 'ride': A.cue('ride'); this.feel('pulse', 0.5); break; case 'coast': A.cue('coast', clamp(p, 0.4, 1.2)); break; case 'jet': A.cue('jet', 0.8); break; case 'vanish': A.cue('shimmer'); break;
      case 'breath': A.cue('breath'); this.kits.refresh(2); this.feel('pulse', 0.6); break; case 'burrow': A.cue('burrow'); this.feel('thud', 0.4); break; case 'ambush': A.cue('ambush', p); this.feel('strike', 0.6 * p); break;
      case 'haul-out': A.cue('burrow', 0.7); this.feel('thud', 0.5); this.hintT = Math.max(this.hintT, 4); break; case 'launch': A.splash(2, false, c.size); this.feel('splash', 0.5); this.hintT = Math.max(this.hintT, 4); break; case 'paddle': A.cue('jet', 0.5); this.hintT = Math.max(this.hintT, 4); break; case 'settle': A.cue('burrow', 0.4); this.feel('thud', 0.3); break;
      case 'low-breath': A.cue('ping'); this.hud.toast('Low on air', 'Gliding up for a breath. No hurry'); this.feel('pulse', 0.6); break; case 'free': A.cue('shimmer'); this.feel('pulse', 0.6); this.hud.toast('Free', 'Up into the light, wings and all'); break; case 'air': A.cue('breath'); if (!c.flyer || p > 0.3) this.kits.refresh(1); this.feel('pulse', 0.5); break;
      case 'soar': A.cue('thermal', isInsect(c.form) ? 0.4 : 1); break; case 'dive': A.cue('dive', isInsect(c.form) ? 0.3 : 1); break;
      case 'plunge': { const s = isInsect(c.form); A.cue('plunge', s ? 0.25 : 1); this.feel('splash', s ? 0.4 : 1); if (s) { this.hud.toast('In the water', 'Keep struggling, and dash, to break free'); break; } shake(1.1); const near = this.reef.school.centre.distanceTo(c.pos) < 16; if (near) this.reef.school.scatter(c.vel); if (c.form === 'bird') this.survival.ate(near ? 0.6 : 0.05); this.journal.add(near ? 60 : 25); this.sandbox.savour(0.34); break; }
    }
  }

  // ------------------------------------------------------------ simulation
  /** Light still settling after wings have crossed the surface: how fresh the crossing is, which way it went, and what it adds to the exposure now. */ private lit = 0; private litTo = 0; private glow = 0;
  /** What the last step was told to do. */ told: Ctl = IDLE;
  stepSim(dt: number, ctl: Ctl, ts = 1) {
    ctl = this.survival.limit(ctl); if (this.fungi.step(dt * ts, ctl)) { this.wet = 0; this.rush = damp(this.rush, this.fungi.rush, 6, dt); return; }
    const real = dt; if (ctl.direct) { const a = this.input.spendAim(real); if (a.on || a.x || a.y) ctl = { ...ctl, aim: a }; } this.told = ctl; dt = this.sandbox.warp(dt); this.sandbox.steer(real, ctl.lift ?? 0);
    // Time leans back a little at the top of a leap, then lets go.
    const fly = this.body.air && this.dir.world === 'ocean' && this.body.peak > 1; this.tempo = damp(this.tempo, fly ? 1 - 0.40 * Math.exp(-((this.body.vel.y / 3.4) ** 2)) : 1, 9, dt);
    G.uTime.value += dt * this.tempo; const s = dt * ts * this.tempo, D = this.dir, h = D.hop, w = D.world; this.cool -= s; this.jaw -= s; this.sandbox.step(s, real); G.uAurora.value *= Math.exp(-s / 45); this.journal.step(s); if (!this.staging) { this.chronicle.forms(this.journal.forms.size); this.chronicle.step(s); if (!this.busy) this.voices.step(s, () => listen(this)); } D.step(s, this.form); this.sail(s); const live = (id: WorldId) => id === w || h?.from === id || h?.to === id, c = (id: WorldId) => (id === D.world && !this.flight ? ctl : IDLE);
    if (live('star')) this.star.step(s, c('star')); if (live('planet')) this.planet.step(s, c('planet')); if (live('micro')) this.micro.step(s, c('micro')); if (live('atom')) this.atom.step(s, c('atom'));
    for (const id of ['savanna', 'cretaceous'] as const) if (live(id)) { const e = this.eras.world(id), R = this.input.pad.right, D0 = this.input.look, L = e.body.flyer && !ctl.direct && this.input.pad.looking ? { on: D0.on, x: D0.x + R.x * 2.9, y: D0.y + R.y * 1.8 } : D0; if (id !== D.world || D.busy) { e.step(s, null); continue; } const steer = Math.hypot(ctl.x, ctl.y) + Math.abs(ctl.lift ?? 0) > 0.1 || !!ctl.aim; if (steer) this.hintT = Math.min(this.hintT, 4.5); e.step(s, { ctl, steer, held: this.input.viewing && (!!ctl.direct || !e.body.flyer), touch: this.input.touchMode && this.input.stick.on, analog: this.input.pad.active, turn: this.input.spendTurn(s), look: L }); e.chase.portrait = this.portrait; }
    if (live('ocean')) {
      const direct = !!ctl.direct, steer = (Math.hypot(ctl.x, ctl.y) + Math.abs(ctl.lift ?? 0) > 0.1 || !!ctl.aim) && D.world === 'ocean', view = this.reef.env.view, was = this.body, orbits = !was.flyer; if (steer) this.hintT = Math.min(this.hintT, 2.6);
      this.sinceAir = was.air ? 0 : this.sinceAir + s; const held = this.input.viewing && (orbits || direct); if (orbits && !direct && (steer || held) && this.idle > 0.25 && this.sinceAir > 0.9) this.chase.absorb(); view.yaw = this.chase.yaw.x; view.pitch = this.chase.aim;
      this.reef.step(s, this.body, D.world === 'ocean' && (!this.flight || this.flight.t > 0.7) ? ctl : IDLE); const b = this.body, rig = rigOf(b), L = this.input.look, R = this.input.pad.right, free = b.air || (!orbits && !direct) ? 1 : 0, ease = this.input.pad.looking ? 6 : 12; /* in the air the right stick looks round the body, and springs back */ this.chase.lookX = damp(this.chase.lookX, -L.x * 0.9 - R.x * 2.6 * free, ease, s); this.chase.lookY = damp(this.chase.lookY, L.y * 0.5 + R.y * 0.9 * free, ease, s); this.chase.brawl = damp(this.chase.brawl, this.reef.eco.embattled(b) && !b.air ? 1 : 0, 2.2, s); { const C = this.chase, top = b.reach; C.gap = this.overGround(b); C.lead = b.air || b.gripping || b.gait === 'crab' || b.afoot ? 0 : b.turnV; C.low = damp(C.low, b.buried * 0.5, 4, s); C.pace = b.air ? 0.7 : b.stoop > 0.05 ? 1.3 * b.stoop : b.pull > 0 ? 0.9 : b.ride > 0.3 ? 0.5 : b.soar > 0.5 || b.hush > 0.5 ? -0.6 : b.coast > 0 ? 0.6 * clamp(b.speed / top, 0, 1) : !steer && b.speed < b.m.cruise * 0.8 ? -0.5 : 0; } const zoom = b.boostK * (b.gait === 'crab' || b.afoot ? 0.5 : 1) + b.burst.surge * 0.85;
      if (direct && !b.air) this.chase.follow(s, rig, { yaw: b.yaw, pitch: b.gripping || b.afoot ? 0 : b.pitch, roll: b.roll, boost: zoom, turn: this.input.spendTurn(s), held }); else if (orbits && !b.air) this.chase.orbit(s, rig, { heading: b.gait === 'crab' ? b.course : b.yaw, pitch: b.gait === 'crab' || b.afoot || b.gripping ? 0 : b.pitch, roll: b.roll, boost: zoom, steer, side: -clamp(ctl.x, -1, 1), away: steer ? clamp(ctl.y, -1, 1) : 0, turn: this.input.spendTurn(s), held, rate: TRAIL[b.form] ?? b.m.turn * 0.9, recentre: b.gait !== 'crab' && !b.gripping }); else this.chase.step(s, rig, b.yaw, b.air ? b.pitch * 0.35 : b.pitch, b.air ? 0 : b.roll, b.air ? 0 : zoom, b.air ? 0.34 : 0);
      this.idle = steer || held ? 0 : this.idle + s; const side = this.portrait > 0.5 ? 0.7 : 1; if (b.air) this.chase.swing(s, 0.98 * side, 3); else if (this.idle > 4 && !this.flight) this.chase.swing(s, rig.cine * side, 0.75); else this.chase.swing(s, 0, steer ? 4.5 : 2);
      if (this.flight) { this.flight.t += s / this.flight.dur; if (this.flight.t >= 1) this.flight = null; } const o = D.hop; if (o && (o.from === 'planet' || o.to === 'planet')) this.skyK = 1 - smooth(0.12, 0.97, D.p); else this.skyK = damp(this.skyK, 0, 3, s);
    }
    this.kits.step(s); if (w === 'ocean') { this.guard.run('stages', () => this.stages.step(s)); this.guard.run('camo', () => this.camo.step(s)); } this.guard.run('quest', () => this.quest.step(s)); this.guard.run('pod', () => this.pod.step(s)); this.guard.run('learned', () => this.learned.step(s)); this.guard.run('progress', () => this.progress.step(s)); this.guard.run('earth', () => this.earth.step(s)); this.guard.run('survival', () => this.survival.step(s, ctl)); if (!this.earth.abroad || w !== 'ocean') this.guard.run('wild', () => this.quest.wild.step(s)); if (!isEraWorld(w) || live('ocean')) { this.makeRoom(s); this.poseOcean(); } const wetIn = w === 'ocean' && this.wasAbove && !this.reef.above ? 0 : this.wasAbove < this.reef.above && w === 'ocean' ? 1 : null; if (wetIn !== null) this.wet = Math.max(this.wet, wetIn); this.wasAbove = this.reef.above; /* through the surface on wings, the eye takes a breath: dimmer going down, a wash of light coming up. Never twice in quick succession, whatever the swell does */ if (wetIn !== null && this.body.flyer && this.lit < 0.12) { this.lit = 1; this.litTo = (wetIn ? 0.2 : -0.26) * (still() ? 0.35 : 1); } this.lit = damp(this.lit, 0, 1.7, s); this.glow = damp(this.glow, this.litTo * this.lit, 8, s); this.wet = this.reef.above ? damp(this.wet, 0, 0.8, s) : damp(this.wet, 0, 9, s);
    const fast = w === 'ocean' && D.world === 'ocean' && !this.body.air ? this.body.boostK * 0.45 + Math.max(this.body.dash * 0.4, this.body.burst.surge * 0.62, this.quest.pace * 0.6) : 0, fl = this.flight ? Math.sin(Math.PI * this.flight.t) : 0, eb = this.eras.here?.body, race = eb ? Math.max(eb.boostK * 0.28, eb.burst.surge * 0.5) : 0; this.rush = damp(this.rush, Math.max(fast, fl, race), 6, s); this.exposure = damp(this.exposure, EXPOSURE[D.world], 3, s);
    if (!this.busy && this.queued) { const q = this.queued; this.queued = null; q(); }
  }
  /** A big animal passing through the lens eases it aside, so a ramming orca is something you see and not something you are inside. */
  private makeRoom(s: number) {
    const at = SHOVE.copy(this.body.pos).add(this.chase.offset), want = PUSH.set(0, 0, 0);
    if (this.dir.world === 'ocean' && !this.flight) for (const o of this.reef.creatures) { if (o === this.body || o.away > 0 || o.size < 1.5) continue; const reach = o.size * 0.5 + 1.4, d = at.distanceTo(o.pos); if (d < reach) want.addScaledVector(AWAY.copy(at).sub(o.pos).multiplyScalar(1 / Math.max(d, 0.2)), reach - d); }
    /* a spring with a limit to its hurry: something crossing the lens at speed leans on it and never knocks it, but for a fight, where getting clear matters more */ const w = lerp(5, 9, this.chase.brawl), v = this.roomV.multiplyScalar(1 - Math.min(1, 2 * w * s)).addScaledVector(want.clampLength(0, 4).sub(this.room), w * w * s).clampLength(0, lerp(1.8, 12, this.chase.brawl)); this.room.addScaledVector(v, s); this.giveWay(s); const k = this.sight(); this.arm += (k - this.arm) * (1 - Math.exp(-(k < this.arm ? 14 : 2.6) * s));
  }
  /**
   * The other half of making room: wildlife between the lens and the body gives way a little, so nothing hangs huge and close behind the
   * readouts. Straight out from the lens, so it only gets smaller. Hunters, prey, company and whatever is being looked at are left alone.
   * `s` seconds of it, or on arriving somewhere (`null`) all at once, while nobody has seen it yet.
   */
  giveWay(s: number | null) {
    if (this.dir.world !== 'ocean' || this.flight || this.body.flyer || this.reef.above) return; const b = this.body, R = this.reef, at = SHOVE.copy(b.pos).add(this.chase.offset), arm = this.chase.offset.length();
    for (const o of R.creatures) {
      if (o === b || o.player || o.away > 0 || o.air || o.flyer || o.afoot || o.gripping || o.size < 0.5 || o.size > 9 || o.pod === b || o.follow === b || (s !== null && o === this.target) || o.mind.urge) continue;
      const room = Math.min(9, 1.2 + o.size * 3), near = s === null ? Math.min(14, room * 1.9) : Math.min(room, arm), d = at.distanceTo(o.pos); if (d >= near) continue;
      AWAY.copy(o.pos).sub(at); if (d < 0.05) AWAY.set(Math.cos(b.yaw), 0, -Math.sin(b.yaw)); AWAY.normalize().multiplyScalar(s === null ? near - d : 4 * (1 - d / near) * s);
      const p = o.pos, x = p.x + AWAY.x, z = p.z + AWAY.z, low = R.groundAt(x, z) + o.m.clear * o.scale + 0.3; if (low > -1) continue; p.set(x, clamp(p.y + AWAY.y, low, Math.max(low, Math.min(p.y, -0.8))), z); if (s === null) R.solids.free(p, o.m.radius * o.scale + 0.3);
    }
    if (s === null) this.target = this.findTarget();
  }
  /** How much of the camera's arm there is room for before something solid is in the way, and how much of it is being used. */
  private sight() { return this.dir.world === 'ocean' && !this.fungi?.inside ? this.reef.solids.sight(this.body.pos, this.chase.offset, 0.1 + 0.06 * Math.min(3, this.body.size)) : 1; } private arm = 1;
  private readonly room = new Vector3(); private readonly roomV = new Vector3();
  /** How near the ground the lens may come: lower for the small. */ private overGround(b: Creature) { return b.stage?.body || b.form in NEWCOMERS ? clamp(0.022 + b.size * 0.24, 0.026, 0.42) : b.gait === 'crab' ? 0.075 : isInsect(b.form) ? 0.06 : 0.42; }
  poseOcean() {
    const R = this.reef, cam = R.cam, b = this.body, rig = rigOf(b); this.chase.apply(cam, b.pos); cam.position.add(this.room); if (this.arm < 0.995) cam.position.lerp(b.pos, 1 - this.arm); cam.near = rig.near; G.uLens.value = clamp(this.chase.offset.length() * 0.34, 0.04, 3.2); const fl = this.flight;
    if (fl) { const t = clamp(fl.t, 0, 1), k = t * t * (3 - 2 * t), a = fl.off, z = this.chase.offset, la = a.length(), lz = z.length(), L = Math.exp(lerp(Math.log(la), Math.log(lz), k)), da = a.clone().normalize(), dz = z.clone().normalize(), ang = Math.acos(clamp(da.dot(dz), -1, 1)); let d = dz; if (ang > 3.05) da.applyAxisAngle(new Vector3(0, 1, 0), 0.12); if (ang > 1e-3) { const kk = smooth(0.15, 1, t), an = Math.acos(clamp(da.dot(dz), -1, 1)), sn = Math.sin(an); d = da.multiplyScalar(Math.sin((1 - kk) * an) / sn).addScaledVector(dz, Math.sin(kk * an) / sn); }
      const end = cam.quaternion.clone(); cam.position.copy(b.pos).addScaledVector(d, L); const look = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(cam.position, b.pos, new Vector3(0, 1, 0))); cam.quaternion.copy(fl.q).slerp(look, smooth(0, 0.4, t)).slerp(end, smooth(0.5, 1, t)); cam.fov = lerp(fl.fov, this.chase.fov, k) + 9 * Math.sin(Math.PI * t); cam.near = lerp(0.05, rig.near, t); }
    if (this.skyK > 0.002) { const k = this.skyK, up = new Vector3(b.pos.x + 14 * k, 6 + 92 * k * k, b.pos.z + 46 * k), k2 = smooth(0, 0.55, k); cam.position.lerp(up, k2); const look = new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(cam.position, new Vector3(b.pos.x, Math.min(b.pos.y, -2), b.pos.z - 4), new Vector3(0, 1, 0))); cam.quaternion.slerp(look, k2); cam.near = lerp(cam.near, 0.5, k2); }
    const need = R.groundAt(cam.position.x, cam.position.z) + this.overGround(b); if (cam.position.y < need) cam.position.y = need; /* and never inside a rock or an iceberg */ if (!this.fungi?.inside && this.skyK < 0.01) for (let i = 0; i < 2 && R.solids.touch(cam.position.x, cam.position.y, cam.position.z, this.overGround(b), LENS); i++) cam.position.addScaledVector(LENS.n, this.overGround(b) - LENS.d); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); R.prepare();
  }

  // ------------------------------------------------------------ frame
  /** Tell the input what sort of body it is steering. */
  sense() { if (this.trail && !this.trail()) this.trail = null; const land = this.eras.here, i = this.input; i.orbit = (this.dir.world === 'ocean' || !!land) && !this.me.flyer; i.sly = !!land && (land.body.m.gait === 'ground' || land.body.species === 'bat'); i.kit = this.dir.world === 'ocean' || !!land; i.medium = this.controls.medium(); i.cell = this.dir.world === 'micro'; i.crabwise = this.dir.world === 'ocean' && !this.fungi.inside && this.body.paddling; }
  private loop(now: number) {
    const real = clamp((now - this.last) / 1000, 0, 0.25); this.last = now; if (this.lost) return; this.fps = damp(this.fps, 1 / Math.max(real, 0.001), 2, Math.min(real, 0.1));
    this.sense(); this.input.pad.frame(real); this.input.frame(real); this.controls.frame(real); const c = this.input.poll(real), paused = this.sheet || this.lens.on || this.microbe.on; this.lab.frame(real); this.guard.run('photo', () => this.quest.photo.frame(real)); if (!this.frozen && !paused) this.clock.advance(real, (dt) => this.stepSim(dt, c, this.hold ? 0.045 : 1)); this.adapt(real); this.guard.run('online', () => this.online.frame(real)); if (this.lens.on) { this.guard.run('lens', () => this.lens.frame(real)); this.guard.run('sound', () => this.sound(real)); this.frames++; return; } if (this.microbe.on) { this.guard.run('microbe', () => this.microbe.frame(real)); this.guard.run('sound', () => this.sound(real)); this.frames++; return; } if (this.frozen) this.dirty--; if (this.lab.open) this.renderLab(); else if (!this.frozen || this.dirty > 0) this.render(); this.ui(real); this.guard.run('sound', () => this.sound(real)); if (++this.frames >= 2) window.__GAME_READY__ = true;
  }
  /** Trade resolution for frame rate before anyone notices either. */
  private adapt(real: number) { if (this.review || this.soft || this.frames < 60) return; if (document.hidden || this.busy || this.earth.unsettled) { this.scaler.rest(); return; } if (this.scaler.step(real)) this.resize(); }
  /** The range resolution may move in, for the graphics setting. */
  tune(sharp: boolean) { const d = Math.min(devicePixelRatio || 1, this.q.dpr, this.earth.cap), phone = this.tier === 'mobile'; this.scaler.range({ floor: phone ? Math.min(1, (sharp ? 1.5 : 1) / d) : 0.5, start: phone && !sharp && !this.review && !this.soft && gently() ? 0.7 : 1 }); }

  draw(id: WorldId, rt: WebGLRenderTarget, aspect: number) {
    if (id === 'ocean' && this.fungi.draw(rt, aspect)) return;
    if (isEraWorld(id)) { const e = this.eras.world(id); e.prepare(aspect); this.r.setRenderTarget(rt); this.r.render(e.scene, e.cam); if (!e.above) this.post.shafts(rt, e.cam, 1.05 * (1 - world.fx.abyss)); return; } this.reef.bind(); world.bind(id === 'ocean' ? 'ocean' : 'none'); if (id === 'ocean') this.earth.light(this.reef.cam.position); else this.earth.dim();
    const w = { star: this.star, planet: this.planet, micro: this.micro, atom: this.atom, ocean: null }[id]; if (w) { w.prepare(aspect); this.r.setRenderTarget(rt); this.r.render(w.scene, w.cam); return; }
    this.r.setRenderTarget(rt); this.r.render(this.reef.scene, this.reef.cam); this.earth.count(); this.post.shafts(rt, this.reef.cam, this.reef.above ? 0 : (1.15 + G.uEnergy.value * 0.5) * (1 - Math.max(world.fx.bio * 0.85, world.fx.abyss, world.fx.storm * 0.5)) * this.earth.beams); if (this.reef.above) this.post.rays(rt, this.reef.cam, 0.62 * (1 - Math.max(world.fx.storm, world.fx.abyss, world.fx.bio * 0.8))); this.post.shade(rt, this.reef.cam, clamp(this.chase.offset.length() * 0.09, 0.01, 0.9), 0.85);
  }
  private lensCentre(outer: WorldId, cam: PerspectiveCamera) {
    const v = new Vector3(); if (outer === 'star') v.copy(this.star.planetPos); else if (outer === 'planet') v.copy(this.planet.reef); else if (outer === 'ocean') v.copy(this.body.pos); else if (outer === 'micro') v.copy(this.micro.pos); else if (isEraWorld(outer)) v.copy(this.eras.world(outer).body.pos); v.project(cam); return { cx: clamp(v.x * 0.5 + 0.5, 0.12, 0.88), cy: clamp(v.y * 0.5 + 0.5, 0.12, 0.88) };
  }
  /** This very frame, for a photograph. */ redraw() { this.render(); }
  private render() {
    if (this.lens.on) { this.lens.draw(); return; } if (this.microbe.on) { this.microbe.draw(); return; }
    this.sandbox.combat.prepare(); this.guard.run('dress', () => this.quest.prepare()); this.guard.run('pod', () => this.pod.prepare());
    const asp = innerWidth / innerHeight, h = this.dir.hop, P = this.post; this.post.noShafts(); const need = (w: WorldId) => !h ? this.dir.world === w : h.from === w || h.to === w; if (need('ocean') || need('cretaceous')) this.bakes.caustics(); const living = !!this.eras.here || this.dir.world === 'ocean', glow = living ? Math.max(world.fx.bio * Number(this.dir.world === 'ocean'), world.fx.abyss) * 0.16 : 0; let lens = { on: false, cx: 0.5, cy: 0.5, p: 0, inner: 'ocean' as WorldId };
    if (h) { const outer = h.inward ? h.from : h.to, inner = h.inward ? h.to : h.from, p = this.dir.p; if (p < 0.985) this.draw(outer, P.rtA, asp); if (p > 0.01) this.draw(inner, P.rtB, asp); const cam = isEraWorld(outer) ? this.eras.world(outer).cam : { star: this.star, planet: this.planet, micro: this.micro, atom: this.atom, ocean: this.reef }[outer].cam; lens = { on: true, ...this.lensCentre(outer, cam), p, inner }; }
    else this.draw(this.dir.world, P.rtA, asp);
    P.compose(lens, { exposure: this.exposure * (this.dir.world === 'ocean' && !this.fungi.inside ? this.earth.adapt : 1) * (1 + this.sandbox.glare * 1.1) * (this.dir.world === 'ocean' ? 1 + this.glow : 1), bloom: this.fungi.inside ? 0.36 : this.dir.world === 'star' ? 0.30 : (this.dir.world === 'ocean' ? 0.24 : 0.32) + glow, wet: this.dir.world === 'ocean' ? this.wet : 0, rush: this.rush * Number(!this.quest.photo.open) * (still() ? 0.25 : 1), look: this.quest.look, film: this.dir.world === 'ocean' && !this.fungi.inside && !h ? 1 : 0, under: (this.sunk = damp(this.sunk, this.reef.above ? 0 : 1, 4, 1 / 60)) });
  }

  /** Draw the current view now and count any pixel a shader got wrong. */
  auditPixels() { this.render(); this.dirty = 2; return this.post.audit(); }
  private renderLab() { world.bind('none'); const P = this.post; P.noShafts(); this.lab.studio.render(this.r, P.rtA, innerWidth, innerHeight); P.compose({ on: false, cx: 0.5, cy: 0.5, p: 0, inner: 'ocean' }, { exposure: 1.05, bloom: 0.34, wet: 0, rush: 0 }); }

  /** On the narrowest phones, the part of the screen the frame may use: abroad, under the name of the sea and over the minimap; at home, where the goal has that row, between the minimap and the depth. Goes with the last rules in minimap.css. */
  private gap(W: number, H: number) { if (W > 359 || H <= 480 || settings.neat) return null; return this.earth.abroad && !this.survival.on ? { l: 16, r: W - 114, t: 162, b: Math.min(237, H - 342) } : { l: H < 740 ? 120 : 132, r: W - 114, t: 240, b: H > 760 ? H - 479 : H - 342 }; }
  private reticle(dt: number): Reticle | null {
    if (this.busy) return null; const W = innerWidth, H = innerHeight, v = new Vector3(), sc = (p: Vector3, cam: PerspectiveCamera) => { v.copy(p).project(cam); return v.z < 1 ? { x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H } : null; };
    if (this.form === 'star') { const o = this.star.planetPos, c = this.star.cam.position, d = o.clone().sub(c), L = d.length(), b = c.dot(d) / L, hid = b < 0 && L > -b && c.lengthSq() - b * b < 1; const q = sc(o, this.star.cam); return q && !hid && q.x > 40 && q.x < Math.min(W - 40, (this.hud.rail.box?.left ?? 1e9) - 130) && q.y > 90 && q.y < H - 130 ? { ...q, r: clamp((0.17 / L / Math.tan(this.star.orbit.fov * 0.00873)) * H * 0.5, 24, 120), label: 'Dive to Ocean Planet', key: 'Z', touch: 'Ocean Planet', kind: 'dive' } : null; }
    if (this.form === 'planet') { const n = COUNTRIES[this.planet.focus()].name; return { x: -99, y: -99, r: 1, label: `Dive to ${n}`, key: 'Z', touch: `Dive to ${n}`, kind: 'beacon' }; }
    const t = this.target; if (!t?.form || t.form === this.form || (this.dir.world !== 'ocean' && !this.eras.here)) return null; const q = sc(t.pos, this.eye); if (!q) return null; const n = this.nameOf(t.form, t), touch = this.touch, d = t.pos.distanceTo(this.me.pos), a = this.aim;
    // Nothing is drawn under the rail.
    const rail = this.hud.rail.box, over = (y: number, r: number) => rail && y - r < rail.bottom + 8 && y + r + 52 > rail.top ? rail.left - 10 : undefined;
    // The frame glides between candidates and then rides along with the one it caught.
    const r = this.pxRadius(t) + 8, x0 = clamp(q.x, 60, W - 60), low = Math.max(84, this.quest.floor + Math.min(r, 60)), y = clamp(q.y, low, Math.max(low, H - (!touch || (H <= 480 && x0 < W * 0.55) ? Math.max(110, this.hud.floor) : H > 480 ? (settings.neat ? 290 : 392 + Math.min(r, 90)) : 250))), edge = over(y, r), x = Math.max(60, Math.min(x0, (edge ?? 1e9) - r));
    /* On a phone the label stays above the thumbs. */ if (a.id < 0) { a.x = x; a.y = y; a.r = r; } const k = a.id === t.id ? 26 : 13; if (a.id !== t.id && Math.hypot(a.x - x, a.y - y) < 24) a.id = t.id; if (a.id < 0) a.id = t.id; a.x = damp(a.x, x, k, dt); a.y = damp(a.y, y, k, dt); a.r = damp(a.r, r, 14, dt);
    const gap = touch && !this.quest.floor ? this.gap(W, H) : null; if (gap) { const r = Math.min(a.r, (gap.r - gap.l) / 2, (gap.b - gap.t) / 2), out = r < 14; return { x: out ? -99 : clamp(a.x, gap.l + r, gap.r - r), y: out ? -99 : clamp(a.y, gap.t + r, gap.b - r), r: Math.max(1, r), label: n, key: 'E', touch: `Become ${n}`, kind: 'become', dist: `${d.toFixed(d < 3 ? 1 : 0)} m` }; }
    /* and never a frame across your own back: the button still says who it is */ const me = this.outline(), hid = !!me && touch && d > this.me.size && Math.abs(a.x - me.x) < me.w * 0.7 && Math.abs(a.y - me.y) < me.h * 0.7;
    return { x: hid ? -99 : a.x, y: hid ? -99 : a.y, r: a.r, label: touch ? n : `Become ${n}`, key: 'E', touch: `Become ${n}`, kind: 'become', edge, mine: me, dist: `${d.toFixed(d < 3 ? 1 : 0)} m` };
  }
  /** What the frame on an animal would say now. */
  get reticleLabel() { const t = this.target; return t?.form && t.form !== this.form && !this.busy && (this.dir.world === 'ocean' || this.eras.here) ? `Become ${this.nameOf(t.form, t)}` : null; }
  /** Your own body on the screen, tail and all. */
  private outline() { const b = this.me, v = SHOVE.copy(b.pos).project(this.eye), r = this.pxRadius(b); return v.z < 1 ? { x: (v.x * 0.5 + 0.5) * innerWidth, y: (0.5 - v.y * 0.5) * innerHeight, w: r * 0.5, h: r * 0.55 } : undefined; }
  private beacons(): BeaconPoint[] | null {
    if (this.dir.world !== 'planet' || this.dir.busy) return null; const W = innerWidth, H = innerHeight, touch = this.touch, cam = this.planet.cam, at = this.voyage?.id ?? this.planet.focus(), v = new Vector3(), low = H <= 480 && touch, side = this.hud.rail.box ? W - this.hud.rail.box.left + 8 : low ? 250 : 12, half = W < 641 ? 50 : 68, room = this.hud.deck.room, short = H <= 480, /* under the feed, and under a line of news */ top = short ? Math.max(70, room[0] + 8) : room[0] ? room[0] + (touch ? 128 : 92) : touch ? 206 : 156, bottom = (room[1] || H - 20) - (touch ? 50 : 42);
    return spread(BEACONS.map((b) => { const facing = b.dir.dot(cam.position) > 1.1; v.copy(b.dir).project(cam); return { id: b.id, x: clamp((v.x * 0.5 + 0.5) * W, half + 8, W - side - half), y: clamp((0.5 - v.y * 0.5) * H + 20, top, bottom), show: facing && (!this.voyage || b.id === at), focus: b.id === at }; }), half * 2 - 8, touch ? 50 : 42, top, bottom);
  }
  private ui(dt: number) {
    if (this.lab.open) return; this.guard.run('crest', () => this.quest.frame(dt)); this.guard.run('pod', () => this.pod.frame()); this.guard.run('wild', () => this.quest.wild.frame(dt)); this.guard.run('earth', () => this.earth.frame(dt)); this.guard.run('fungi', () => this.fungi.frame()); this.guard.run('life', () => this.life.frame(dt)); this.guard.run('levels', () => this.progress.frame(dt)); this.hud.deck.frame(this.sandbox.deck, this.sandbox.godBar, world.effects, this.input.pad.active); this.hud.place(eraOfWorld(this.dir.world)); this.hud.guide(this.notes.count(this.form), this.notes.unread(this.form) && !this.staging); this.guide.frame(this.form);
    { const c = this.told, M = this.me, T = this.quest.wild.log.found + this.quest.wild.log.reached, sea = this.dir.world === 'ocean'; this.guard.run('tutorial', () => this.tutorial.frame(dt, this.input.pad.device, { up: c.y + (c.aim?.y ?? 0) * 30, lift: c.lift ?? 0, boost: c.boost, pitch: M.pitch, dashes: M.burst.count, airborne: sea && this.body.air, logOpen: this.quest.wild.panel.open || (settings.neat && this.quest.hub.open), finds: T, wait: this.busy || (this.sheet && !this.quest.wild.panel.open) || !sea })); }
    this.track(dt); if (!this.target) this.aim.id = -1; if (this.eras.here) { this.landUi(dt); return; } const b = this.body, sea = this.dir.world === 'ocean', touch = this.touch; if (!this.sheet) this.hintT -= dt; const guard = sea && this.reef.eco.pod.active && this.form === 'orca'; if (guard && !this.podWatch) this.deed('pod', 'orca'); this.podWatch = guard; const y = b.pos.y, above = y > 0.3, h = y - Math.max(0, this.reef.groundAt(b.pos.x, b.pos.z)); const on = b.deck ?? b.perched ?? b.cling, ice = on && (on.kind === 'iceberg' || on.kind === 'floe' ? 'the ice' : y > 0 ? 'the rocks' : null); const depth = sea && ice ? (b.cling ? 'Climbing out' : `On ${ice}`) : !sea ? (this.dir.world === 'atom' ? `${this.atom.orbital} orbital` : '') : b.flyer && b.ashore ? 'On the ground' : b.flyer && b.sub ? `${Math.max(0, this.reef.env.surf(b.pos.x, b.pos.z) - y).toFixed(1)} m under` : b.flyer ? `${h.toFixed(h < 10 ? 1 : 0)} m up` : b.afoot && y > -0.25 ? (y > 1.4 ? 'On the island' : 'On the beach') : above ? `${y.toFixed(1)} m above the sea` : `${Math.max(0, -y).toFixed(0)} m deep`;
    const bite = this.hunting ? STRIKE_NAME[this.form]! : null; this.hud.controls({ form: this.form, touch, fresh: this.hintT > 0, busy: this.dir.busy, medium: this.input.medium, strike: bite, leaps: sea && b.m.leap > 0, low: b.gait === 'crab' && !b.paddling, does: this.does }); const F = FORMS[this.form].world === 'ocean';
    this.hud.frame({ form: this.form, name: F ? this.nameOf(this.form, b) : FORMS[this.form].name, does: this.does, log: this.dir.log, ret: this.reticle(dt), journal: this.journal, touch, busy: this.dir.busy, depth, size: F && b.stage?.body ? b.stage.size : F && b.isCalf ? `${b.size.toFixed(1)} m` : undefined, flip: sea && b.air && F, leaper: F && MOTION[b.form].leap > 0, dash: sea ? { charge: b.burst.charge, on: b.burst.active } : null, beacons: this.beacons(), strike: this.sandbox.scale === 'atom' ? { label: 'Smash', ready: true } : bite ? { label: bite, ready: this.jaw <= 0 } : null, vigor: sea ? b.vigor : null, event: sea ? this.reef.eco.event : null, era: eraOfWorld(this.dir.world), kit: this.kits.model, seize: !!this.sandbox.combat.openingFor, chronicle: this.chronicle, nameOf: (f) => this.nameOf(f) }, dt); this.hud.animals.frame({ breath: sea && F && b.flyer && b.sub ? (isInsect(b.form) ? { level: b.escape, rising: false, escape: true } : { level: b.o2, rising: b.rising }) : sea && (b.form === 'human' || (b.form === 'custom' && (CUSTOM.water < 1e4 ? b.under : b.ashore && CUSTOM.land < 1e4))) && F ? { level: b.o2, rising: b.rising } : null, life: sea && F ? this.stages.state : null, camo: sea && b.form === 'octopus' && !this.fungi.inside ? this.camo.state : null, busy: this.dir.busy, touch, quiet: this.sheet, pad: this.input.pad.active }); const s = this.input.stick; this.hud.stick(s.x, s.y, s.dx, s.dy, s.on);
  }
  /** The same readouts for a body on land, in dusk air or in an old sea. */
  private landUi(dt: number) {
    const e = this.eras.here!, b = e.body, touch = this.touch, F = FORMS[this.form], y = b.pos.y; if (!this.sheet) this.hintT -= dt; const up = y - Math.max(e.land(b.pos.x, b.pos.z), e.surf(b.pos.x, b.pos.z)), name = ERA_STRIKE[this.form] ?? null, foot = b.m.gait === 'ground';
    const depth = b.m.gait === 'air' ? `${up.toFixed(up < 10 ? 1 : 0)} m up` : b.m.gait === 'swim' ? `${Math.max(0, e.surf(b.pos.x, b.pos.z) - y).toFixed(0)} m deep` : b.crouch > 0.5 ? 'Stalking, low and quiet' : !b.grounded ? 'Mid-leap' : ERAS[eraOfWorld(e.era)].name;
    this.hud.controls({ form: this.form, touch, fresh: this.hintT > 0, busy: this.dir.busy, medium: this.input.medium, strike: name, leaps: false, low: foot });
    this.hud.frame({ form: this.form, name: this.nameOf(this.form), log: this.dir.log, ret: this.reticle(dt), journal: this.journal, touch, busy: this.dir.busy, depth, size: F.scale, flip: false, leaper: false, dash: { charge: b.burst.charge, on: b.burst.active }, beacons: null, strike: name ? { label: name, ready: b.biting <= 0.1 } : null, vigor: b.vigor, event: e.eco.event, era: eraOfWorld(this.dir.world), kit: this.kits.model, seize: !!this.sandbox.combat.openingFor, chronicle: this.chronicle, nameOf: (f) => this.nameOf(f) }, dt); this.hud.animals.frame({ breath: this.form === 'custom' && b.m.gait === 'swim' && CUSTOM.water < 1e4 ? { level: b.o2, rising: b.rising } : null, life: null, camo: null, busy: this.dir.busy, touch, quiet: this.sheet, pad: this.input.pad.active }); const s = this.input.stick; this.hud.stick(s.x, s.y, s.dx, s.dy, s.on);
  }
  /** What Space is called for this body at this age. */ get does() { return (this.dir.world === 'ocean' ? this.body.stage?.kit?.slots[0].name : undefined) ?? FORMS[this.form].ability; }
  private sound(dt: number) {
    if (this.microbe.on) { const s = this.microbe.sim; this.audio.frame(dt, { form: this.form, world: 'micro', above: false, speed: s ? clamp(s.vel.length() / 24, 0, 1) : 0, stride: 0, depth: 0, hidden: document.hidden, shore: 0, wings: 0, whirl: 0 }); return; }
    if (this.fungi.inside) { this.audio.frame(dt, this.fungi.sound); return; }
    const e = this.eras.here; if (e) { const b = e.body; this.audio.frame(dt, { form: this.form, world: e.era, above: !!e.above, speed: clamp(b.speed / b.m.run, 0, 1.2), stride: 0, depth: Math.max(0, e.surf(b.pos.x, b.pos.z) - b.pos.y), hidden: document.hidden, shore: 0, wings: b.flyer ? b.beat : 0, whirl: 0 }); return; }
    const b = this.body, sea = this.dir.world === 'ocean', shore = sea ? clamp(1 - Math.abs(this.reef.ter.height(b.pos.x, b.pos.z)) / 7, 0, 1) : 0;
    this.audio.frame(dt, { form: this.form, world: this.dir.world, above: !!this.reef.above, speed: clamp(b.speed / b.m.boost, 0, 1.2), stride: b.afoot && b.grounded ? b.speed * (b.gait === 'crab' ? 24 : 7) : 0, depth: Math.max(0, -b.pos.y), hidden: document.hidden, shore, wings: sea && b.flyer && !b.sub ? b.beat : 0, whirl: b.air ? b.tricks.whirl : 0, biome: this.reef.biomes.here, region: this.earth.bound });
  }
}
