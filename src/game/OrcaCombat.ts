import { Vector3 } from 'three';
import { settings } from '../core/Settings';
import { FORMS } from '../core/forms';
import { clamp, damp, lerp, smooth, TAU, wrapPi } from '../core/math';
import { typing } from '../core/Input';
import { B } from '../core/Pad';
import { BlueWhale, DEEP } from '../creatures/BlueWhale';
import { ATTACKS, COMMAND_NAME, COMMANDS, DIFFICULTY, DODGE, HOLD, HuntCore, isDifficulty, isDive, MOVE_DEFS, scatters, SHAKE_EVERY, zoneAt, type AttackKind, type Blow, type HuntDifficulty, type HuntMove, type HuntTarget, type PodCommand, type Zone } from '../creatures/HuntCore';
import { detectPodQuality, isPodQuality, OrcaSwarm, POD_MAX, POD_QUALITY, type PodOrders, type PodQuality, type PodSea, type PodTarget } from '../creatures/OrcaSwarm';
import { computeGiantCameraPullback, SCALE_TABLE } from '../creatures/ScaleTable';
import { HuntHud, type HuntModel } from '../ui/HuntHud';
import { BUBBLE, MIST, SPARK, SPRAY } from '../worlds/Effects';
import type { Game } from './Game';

export * from '../creatures/HuntCore';

const SAVED = 'echotide.huntDifficulty.v1', UP = new Vector3(0, 1, 0), FOAM = '#F7FBF9', BIO = '#6CF6FF', GOLD = '#FFC95C';
const TINT: Record<PodCommand, string> = { surround: '#6CF6FF', wave: '#FFB84D', herd: '#A99BFF', fallback: '#FF8A66' };
const SAY: Record<PodCommand, string> = { surround: 'The ring closes. Go for the flank', wave: 'Group after group. Ram with them', herd: 'Pressing it to the surface. Leap, and come down on it', fallback: 'Everybody out of reach' };
const KEYS: Record<string, AttackKind | 'dodge' | PodCommand> = { KeyJ: 'lunge', KeyK: 'bite', KeyL: 'tailslap', KeyV: 'dodge', Digit1: 'surround', Digit2: 'wave', Digit3: 'herd', Digit4: 'fallback', Numpad1: 'surround', Numpad2: 'wave', Numpad3: 'herd', Numpad4: 'fallback' };
/** Bumpers and faces fight; the D-pad speaks to the pod. */
const BUTTONS: Record<number, AttackKind | 'dodge' | PodCommand> = { [B.X]: 'lunge', [B.RB]: 'lunge', [B.B]: 'bite', [B.Y]: 'tailslap', [B.LB]: 'dodge', [B.Up]: 'surround', [B.Down]: 'wave', [B.Left]: 'herd', [B.Right]: 'fallback' };
const isOrder = (v: string): v is PodCommand => (COMMANDS as readonly string[]).includes(v);
const F = new Vector3(), S = new Vector3(), U = new Vector3(), Q = new Vector3(), N = new Vector3(), D = new Vector3(), M = new Vector3(), R = Math.random;
/** Seconds of celebration, and of everybody going home. */ const JOY = { 'blue-whale': 15, megalodon: 8 }, HOME = 7;
/** How near the giant has to be for an orca's call to turn into a hunt, metres. */ const CALL = 90;

interface Act { k: AttackKind; stage: 'coil' | 'drive' | 'latch' | 'follow'; t: number; hit: boolean; shakes: number; along: number; around: number }
export interface PodStats { active: boolean; target: HuntTarget | null; count: number; targetCount: number; quality: PodQuality; command: PodCommand | null; podSync: number; roles: Record<string, number>; lodCounts: { near: number; mid: number; far: number }; drawCalls: number; whaleEndurance: number; whaleMaxEndurance: number; endurance: number; maxEndurance: number; stage: string; phase: number; playerJoined: boolean; playerForm: string; difficulty: HuntDifficulty; morale: number; stamina: number; oxygen: number; syncStrikes: number; blows: number; podDealt: number; rams: number; move: HuntMove | null; warning: boolean; lift: number; attack: AttackKind | null; latched: boolean; byZone: Record<Zone, number> }

/**
 * The hunt as it is played. `HuntCore` keeps the score; this is the water it happens in: where a blow lands, what it looks, sounds and feels
 * like, what the pod does about it, and how the giant answers. It takes the keys only while a hunt is on.
 */
export class OrcaHunt {
  readonly whale: BlueWhale; swarm: OrcaSwarm | null = null; core: HuntCore | null = null; target: HuntTarget | null = null; readonly hud: HuntHud; difficulty: HuntDifficulty = 'normal'; quality: PodQuality; /** The number was asked for, so it is left alone. */ private asked = false; private wanted = 0;
  private act: Act | null = null; private t = 0; private ending = -1; private leaving = 0; private far = 0; private declined = false; private song = 5; private ribbon = 0; private spin = 1; private lastA = -9; private clock = 0; private slowFor = 0; private beatOff = 0; private told = false; private gaspT = 0;
  private readonly body: PodTarget = { pos: new Vector3(), yaw: 0, half: 1, radius: 1 }; private readonly sea: PodSea; private readonly orders: PodOrders; private readonly at = new Vector3(); private readonly normal = new Vector3(); private along = 0; private side = 0; private up = 0; private gap = 1e9; private readonly giants: { id: string; pos: Vector3 }[] = []; private readonly beast: { id: string; pos: Vector3 };

  constructor(private readonly g: Game) {
    const reef = g.reef; reef.eco.greatHunt = () => this.engaged; this.sea = { surf: (x, z) => reef.ter.surf(x, z, reef.t), ground: (x, z) => reef.groundAt(x, z) }; this.whale = new BlueWhale(reef.scene); this.whale.onMove = (s, m) => this.answer(s, m); this.beast = { id: 'blue-whale', pos: this.whale.pos }; this.orders = { target: this.body, player: g.body.pos, eye: reef.cam.position, playerYaw: 0, command: 'surround', beat: 0, joy: false, t: 0 };
    try { const v = localStorage.getItem(SAVED); if (isDifficulty(v)) this.difficulty = v; } catch { /* private mode */ } const best = detectPodQuality(), tier = g.tier; this.quality = tier === 'low' || tier === 'lite' ? 'low' : best === 'high' && tier !== 'high' ? 'medium' : best;
    const H = (this.hud = new HuntHud(g.hud.root)); H.onGesture = () => g.input.onGesture(); H.onVerb = (v) => this.verb(v); H.onDifficulty = (d) => { this.setDifficulty(d); g.audio.lock(true); }; H.onLeave = () => this.leave(); this.listen(); g.quest.hunt.onStage = (s, m) => this.answer(s, m);
  }
  get engaged() { return !!this.core && this.ending < 0; } get joined() { return this.engaged && (this.g.form === 'orca' || this.g.form === 'dolphin'); }
  private get shark() { return this.g.quest.hunt; }

  // ------------------------------------------------------------ hands
  /** Keys, clicks and buttons, before anything else hears of them, and only while there is something to fight. */
  private listen() {
    const g = this.g, i = g.input, canvas = () => g.r.domElement, live = () => this.joined && !g.sheet && !g.menu && !g.busy && !g.frozen;
    addEventListener('keydown', (e) => {
      if (!live() || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || settings.action(e.code)) return; const v = KEYS[e.code]; if (!v) return; e.preventDefault(); e.stopImmediatePropagation(); i.onGesture(); if (!e.repeat) this.verb(v);
    }, true);
    addEventListener('pointerdown', (e) => { if (e.button === 2 && e.target === canvas() && live()) { e.preventDefault(); e.stopImmediatePropagation(); i.onGesture(); this.dodge(); } }, true);
    const tap = i.onTap; i.onTap = (x, y) => { if (live() && !i.touchMode && !g.sandbox.combat.openingFor) this.attack('lunge'); else tap(x, y); };
    const press = i.pad.onPress; i.pad.onPress = (b) => {
      if (!live()) { press(b); return; } if (b === B.A) { const now = performance.now(); if (now - this.lastA < 330) { this.lastA = -1e9; this.dodge(); } else { this.lastA = now; press(b); } return; }
      const v = BUTTONS[b]; if (!v) { press(b); return; } if (b === B.X) i.pad.spend(B.X); this.verb(v);
    };
  }
  /** One of the nine things you can do in a hunt. */
  verb(v: AttackKind | 'dodge' | PodCommand) { return isOrder(v) ? this.order(v) : v === 'dodge' ? this.dodge() : this.attack(v); }
  setDifficulty(d: unknown) { if (!isDifficulty(d)) return false; this.difficulty = d; if (this.core) this.core.difficulty = d; try { localStorage.setItem(SAVED, d); } catch { /* private mode */ } return true; }
  /** How many the machine is asked to carry. It takes effect at once, on a pod that is already here as well. */
  setQuality(q: unknown) { if (!isPodQuality(q)) return false; this.quality = q; this.asked = true; const s = this.swarm, c = this.core; if (s && c?.podSize) { const n = (this.wanted = POD_QUALITY[q]); if (n <= s.count) s.trim(n); else s.muster(n, this.g.body.pos, this.g.body.yaw, this.sea, s.count); c.podSize = n; } return true; }

  // ------------------------------------------------------------ beginning and ending
  /** Space, as an orca: if a giant is near, everybody comes. @returns what to say about it, or null if there is nothing to hunt. */
  call(): string | null {
    const g = this.g; if (g.form !== 'orca' || g.dir.world !== 'ocean') return null; if (this.core) { if (this.ending >= 0) return null; if (this.core.podSize) { this.order('surround'); return SAY.surround; } this.summon(POD_QUALITY[this.quality]); return `${this.swarm!.count} orcas answer`; }
    if (this.whale.mood !== 'roam' || this.whale.pos.distanceTo(g.body.pos) > CALL) return null; this.begin('blue-whale', POD_QUALITY[this.quality]); return `${this.swarm!.count} orcas answer`;
  }
  /** Set a hunt going here and now, whatever was happening. An exact number is honoured; without one it is what the machine can carry. */
  start(count?: number, target: HuntTarget = 'blue-whale') {
    const g = this.g, n = count === undefined || !Number.isFinite(count) ? POD_QUALITY[this.quality] : clamp(Math.round(count), 1, POD_MAX); if (g.dir.world !== 'ocean') return false; this.stop(true); this.asked = count !== undefined; g.hud.clearToast(); g.hud.clearTrick(); g.quest.hunt.dismiss(); this.declined = false; const me = g.body;
    if (me.pos.distanceTo(D.set(DEEP.x, me.pos.y, DEEP.z)) > DEEP.roam || g.reef.groundAt(me.pos.x, me.pos.z) > -22 || me.pos.y > -4) { me.place(DEEP.x, -12, DEEP.z + 26, 0); g.snapCam(); } if (target === 'blue-whale') this.bring(24); else if (!g.quest.summon('megalodon')) return false; this.begin(target, n); return true;
  }
  /** The blue whale, just ahead and going across, wherever there is water for it. */
  bring(d = 26) { const g = this.g, me = g.body, W = this.whale, s = Math.sin(me.yaw), c = Math.cos(me.yaw), x = me.pos.x - s * d, z = me.pos.z - c * d, lo = g.reef.groundAt(x, z) + W.radius + 2.5; W.reset(); W.place(x, Math.min(-W.radius - 0.8, Math.max(lo, me.pos.y - 1)), z, wrapPi(me.yaw + Math.PI / 2)); return lo < -W.radius; }
  private begin(target: HuntTarget, pod: number) {
    const g = this.g, c = (this.core = new HuntCore({ target, difficulty: this.difficulty, podSize: 0, seed: g.seed })); this.target = target; this.t = this.far = this.leaving = this.gaspT = this.beatOff = 0; this.ending = -1; this.act = null; if (target === 'megalodon') { c.hp = Math.min(c.max, this.shark.hp); this.shark.tactile = c; } else this.whale.hunted(c);
    c.onEvent = (e) => { if (e === 'command') this.voiced(); else if (e === 'phase') this.turned(); else if (e === 'gasp') { g.audio.gasp(); this.hud.note('Air is low. Surface or breach', 'warn'); } else this.hud.note('Full breath', 'good'); }; this.sight();
    if (pod) this.summon(pod); if (!g.staging) { const who = target === 'megalodon' ? 'Megalodon' : 'Blue whale'; g.hud.toast(pod ? `${pod} orcas, one hunt` : `${who} hunt`, this.told ? (pod ? 'Move with them and the pod strikes as one' : 'Flank and belly. Never the jaws') : g.input.touchMode ? 'Pills on the right strike. The row below commands the pod' : g.input.pad.active ? 'X ram, B bite, Y tail, LB roll. D-pad commands' : 'J ram, K bite, L tail, V roll. 1 to 4 command the pod'); this.told = true; }
  }
  private summon(n: number) { const g = this.g, c = this.core!; this.swarm ??= this.brood(); this.wanted = n; this.swarm.muster(n, g.body.pos, g.body.yaw, this.sea); c.podSize = this.swarm.count; c.since = 9; c.order('surround'); g.audio.podCommand('surround'); }
  private brood() { const s = new OrcaSwarm(this.g.reef.scene); s.onRam = (x, y, z) => { const F0 = this.g.reef; if (F0.cam.position.distanceToSquared(Q.set(x, y, z)) > 3600) return; for (let i = 0; i < 9; i++) F0.fx.emit(BUBBLE, x, y, z, (R() - 0.5) * 6, (R() - 0.3) * 5, (R() - 0.5) * 6, 0.03 + R() * 0.09, 1); this.beatOff++; if (this.beatOff % 3 === 0) { F0.rings.fire(0, Q, D.copy(F0.cam.position).sub(Q).normalize(), 0, 0.3, 3, 0.45, FOAM, 0, 0.8); this.g.audio.thud(5, 0.28); } }; return s; }
  /** The player has had enough of it. */
  leave() { if (this.target === 'megalodon') this.declined = true; this.stop(); this.g.hud.toast('Hunt over', 'The pod slips away into the blue'); }
  /** Over, one way or another. `now` clears the water at once. */
  stop(now = false) { this.drop(); this.shark.decoy = null; if (this.core) { if (this.shark.tactile) this.shark.tactile = null; this.whale.release(); } this.core = null; this.target = null; this.ending = -1; if (now) { this.swarm?.dismiss(); this.leaving = 0; } else if (this.swarm?.count) this.leaving = HOME; }
  reset() { this.stop(true); this.whale.reset(); this.declined = false; this.g.chase.giant = 0; this.song = 5; }
  private won() {
    const g = this.g, c = this.core!; this.drop(); this.ending = 0; this.shark.decoy = null; if (this.swarm) this.swarm.flash = 1.4; if (this.target !== 'blue-whale') return; // the Leviathan has a farewell of its own
    this.whale.yields(); g.audio.tribute(); g.feel('supernova', 0.6); g.kits.earn(140); g.journal.add(1000); g.body.vigor = 1; g.body.glow = 1; g.hud.toast('The giant yields', `${c.podSize ? `${c.podSize + 1} moved as one` : 'You alone'}. +140 mastery. It rises to breathe, and is let go`, true); for (let i = 0; i < 4; i++) g.reef.rings.fire(1, this.whale.pos, UP, 0, 3, 30 + i * 9, 3 + i * 0.4, i % 2 ? BIO : GOLD, i * 0.45, 0.55); g.reef.pulses.fire(this.whale.pos, 22, 120, GOLD, 1.8);
  }

  // ------------------------------------------------------------ the pod
  order(c: PodCommand) { const k = this.core; if (!k || this.ending >= 0) return false; if (!k.podSize) { if (this.g.form !== 'orca') return false; this.summon(POD_QUALITY[this.quality]); } return k.order(c); }
  /** An order goes out, and you can see it go. */
  private voiced() {
    const c = this.core!, g = this.g, me = g.body, X = g.reef.rings, col = TINT[c.command]; me.forward(F); for (let i = 0; i < 3; i++) X.fire(0, D.copy(me.pos).addScaledVector(F, me.size * 0.5), F, 21, 0.4, 7.5, 1.3, col, i * 0.14, 1.3); X.fire(1, me.pos, UP, 0, 1.5, 34, 1.7, col, 0, 0.42); g.reef.pulses.fire(me.pos, 46, 90, col, 1.4);
    const T = this.body; if (c.command === 'surround') X.fire(0, T.pos, UP, 0, T.half + 16, T.half + 5, 1.5, col, 0.35, 0.9); else if (c.command === 'herd') for (let i = 0; i < 3; i++) X.fire(0, D.copy(T.pos).addScaledVector(UP, -9), UP, 7, 7, 5, 1.8, col, 0.3 + i * 0.35, 0.9); else if (c.command === 'fallback') X.fire(0, T.pos, UP, 0, T.radius + 2, T.half + 26, 1.2, col, 0.2, 1); else X.fire(0, T.pos, UP, 0, T.half + 22, T.radius, 1.2, col, 0.3, 1);
    if (this.swarm) this.swarm.flash = Math.max(this.swarm.flash, 0.35); if (!g.staging) { g.audio.podCommand(c.command); g.feel('sonar'); } this.hud.note(`${COMMAND_NAME[c.command]}. ${SAY[c.command]}`, 'pod');
  }
  private turned() { const c = this.core!, g = this.g, shark = this.target === 'megalodon'; if (!g.staging) { if (shark) g.audio.roar('megalodon'); else g.audio.giant(1); } this.jolt(1.6); this.hud.note(c.phase === 2 ? (shark ? 'Enraged. It will spin to shake you off, and dive' : 'It is tiring. It rolls to throw you off') : shark ? 'Apex frenzy. Blow follows blow' : 'Nearly spent. Stay with it', 'warn'); this.g.reef.pulses.fire(this.body.pos, 34, 90, shark ? '#FF6A2E' : BIO, 1.5); }

  // ------------------------------------------------------------ where everything is
  /** The quarry as one long capsule with a heading, whichever it is. */
  private sight() {
    const T = this.body; if (this.target === 'megalodon') { const L = this.shark; T.half = 8.5; T.radius = SCALE_TABLE.megalodon.bodyRadius; T.yaw = L.yaw; L.forward(F); T.pos.copy(L.pos).addScaledVector(F, -1.5); } else { const W = this.whale; T.half = W.half; T.radius = W.radius; T.yaw = W.yaw; W.forward(F); T.pos.copy(W.pos); }
    S.set(Math.cos(T.yaw), 0, -Math.sin(T.yaw)); U.copy(S).cross(F).normalize();
  }
  private girth(a: number) { const r = this.body.radius; return a < -0.15 ? r * lerp(1, 0.22, (-a - 0.15) / 0.85) : a > 0.7 ? r * lerp(1, 0.55, (a - 0.7) / 0.3) : r; }
  /** The nearest skin to a point: fills `at`, `normal`, `gap`, and where that is along and round the body. Call `sight` first. */
  private touch(p: Vector3) {
    const T = this.body; Q.copy(p).sub(T.pos); const l = Q.dot(F), a = clamp(l, -T.half, T.half); this.along = a / T.half; this.at.copy(T.pos).addScaledVector(F, a); N.copy(p).sub(this.at); const d = N.length(), r = this.girth(this.along); if (d > 1e-3) N.multiplyScalar(1 / d); else N.copy(U); this.normal.copy(N); this.side = N.dot(S); this.up = N.dot(U); this.gap = d - r; this.at.addScaledVector(N, r); return this.gap;
  }

  // ------------------------------------------------------------ the player's blows
  /** Coil, and go. In the air anything at all is a slam. @returns false if there is no breath, no strength or no quarry for it. */
  attack(k: AttackKind): boolean {
    const g = this.g, c = this.core, me = g.body; if (!c || !this.joined || g.busy || me.stun > 0) return false; if (me.air) k = 'breach'; else if (k === 'breach') return false; const a = this.act; if (a && a.stage !== 'follow') return false; if (!c.begin(k)) { g.audio.spent(); this.hud.note(c.cooldown(k) > 0 ? '' : c.gasping ? 'No breath for it' : 'Too tired', 'warn'); return false; }
    this.drop(); this.act = { k, stage: k === 'breach' ? 'drive' : 'coil', t: 0, hit: false, shakes: 0, along: 0, around: 0 }; this.spin = g.told.x < -0.15 ? -1 : g.told.x > 0.15 ? 1 : R() < 0.5 ? -1 : 1; if (k !== 'breach') g.audio.coil(); g.feel(k === 'bite' ? 'grab' : 'dash', 0.7); return true;
  }
  /** Over and aside. Nothing can touch you for half a second, and if something was trying to there is an opening after it. */
  dodge(): boolean {
    const g = this.g, c = this.core, me = g.body; if (!c || !this.joined || g.busy || me.air) return false; const threat = c.move !== null && !isDive(c.move) && this.gap < 30, r = c.dodge(threat); if (!r) { g.audio.spent(); return false; } this.drop(); me.stun = 0; const s = g.told.x < -0.15 ? 1 : g.told.x > 0.15 ? -1 : this.away(); this.spin = -s;
    me.jolt.addScaledVector(D.set(-Math.cos(me.yaw), 0, Math.sin(me.yaw)), 19 * s).addScaledVector(UP, 2.5 * (g.told.y || 0.3)); me.barrel = TAU * s; this.ribbon = DODGE.safe; g.sandbox.combat.shield(DODGE.safe); g.audio.corkscrew(); g.feel('dodge', 0.7); if (r.clean) this.hud.note('Clean. Hit it now', 'good'); return true;
  }
  /** Which way is clear of it: 1 to the left. */
  private away() { this.sight(); this.touch(this.g.body.pos); const y = this.g.body.yaw; return this.normal.x * -Math.cos(y) + this.normal.z * Math.sin(y) >= 0 ? 1 : -1; }
  /** Let go of whatever was being done. */
  private drop() { const me = this.g.body; if (this.act) me.whirl = 0; this.act = null; }
  private face(q: Vector3, rate: number, dt: number) { const me = this.g.body; Q.copy(q).sub(me.pos); const k = 1 - Math.exp(-rate * dt); me.yaw = wrapPi(me.yaw + wrapPi(Math.atan2(-Q.x, -Q.z) - me.yaw) * k); me.pitch += (clamp(Math.atan2(Q.y, Math.hypot(Q.x, Q.z)), -1.25, 1.25) - me.pitch) * k; }
  private move(dt: number) {
    const a = this.act, me = this.g.body, c = this.core!; if (!a) { if (me.whirl) me.whirl = Math.abs(me.whirl) < 0.02 ? 0 : damp(me.whirl, 0, 9, dt); return; } const A = ATTACKS[a.k]; a.t += dt; this.sight(); this.touch(me.pos); const next = (s: Act['stage']) => { a.stage = s; a.t = 0; };
    if (a.stage === 'coil') { /* back on its tail for a moment, like a spring */ me.speed *= Math.exp(-7 * dt); if (a.k === 'tailslap') me.whirl = damp(me.whirl, -0.85 * this.spin, 10, dt); else { if (this.gap < 34) this.face(this.at, 9, dt); me.forward(M); me.pos.addScaledVector(M, -2.6 * dt); } if (a.t >= A.coil) { next('drive'); if (a.k !== 'tailslap') { me.dash = 1; me.forward(M); this.g.reef.rings.fire(0, D.copy(me.pos).addScaledVector(M, -me.size * 0.3), M, -5, me.size * 0.12, me.size * 0.55, 0.5, FOAM, 0, 0.8); } } return; }
    if (a.k === 'breach') { this.fall(a, dt); return; }
    if (a.k === 'tailslap') { if (a.stage === 'drive') { const u = a.t / A.drive; me.whirl = this.spin * lerp(-0.85, 2.75, smooth(0, 1, u)); this.wash(me, 3); if (!a.hit && u > 0.5) { a.hit = true; const reach = me.size * 0.5 + 4.6; if (this.gap < reach) this.land(a, 1); else this.miss(me); } if (u >= 1) next('follow'); } else { me.whirl = damp(me.whirl, 0, 6, dt); if (a.t > A.follow) this.drop(); } return; }
    if (a.stage === 'drive') { /* it bends toward the nearest skin, so what you aimed at is what you meet */
      if (this.gap < 30 && me.facing(this.at) > 0) this.face(this.at, 7.5, dt); me.forward(M); const v = (a.k === 'bite' ? 9 : 14) * smooth(0, 0.08, a.t); me.speed = Math.max(me.speed, 11); me.pos.addScaledVector(M, v * dt); this.keep(me); me.bite = a.k === 'bite' ? 1 : me.bite; this.wash(me, 2); this.touch(D.copy(me.pos).addScaledVector(M, me.size * 0.42)); if (this.gap < 0.75) { a.hit = true; if (a.k === 'lunge') { this.land(a, 1); /* and carries on along its side */ M.addScaledVector(this.normal, -M.dot(this.normal)).normalize(); me.jolt.addScaledVector(M, 7).addScaledVector(this.normal, 4.5); next('follow'); } else { a.along = this.along; a.around = Math.atan2(this.up, this.side); next('latch'); this.g.audio.jaws(); this.g.feel('grab'); } return; } if (a.t > A.drive) next('follow'); return;
    }
    if (a.stage === 'latch') {
      const r = this.girth(a.along), T = this.body, sh = Math.sin(a.t * TAU / (SHAKE_EVERY * 2)); N.copy(S).multiplyScalar(Math.cos(a.around)).addScaledVector(U, Math.sin(a.around)); this.at.copy(T.pos).addScaledVector(F, a.along * T.half).addScaledVector(N, r); this.normal.copy(N); this.along = a.along; this.side = N.dot(S); this.up = N.dot(U); me.pos.lerp(D.copy(this.at).addScaledVector(N, me.size * 0.40), 1 - Math.exp(-22 * dt)); this.face(this.at, 14, dt); me.whirl = 0.42 * sh; me.roll = 0.5 * sh; me.speed = 1; me.vel.set(0, 0, 0); me.bite = 0.7;
      if (a.t > (a.shakes + 0.5) * SHAKE_EVERY && a.shakes < Math.floor(HOLD / SHAKE_EVERY)) { a.shakes++; this.land(a, 1); if (this.act !== a) return; } if (a.t >= HOLD) { me.jolt.addScaledVector(N, 8); next('follow'); } return;
    }
    me.whirl = damp(me.whirl, 0, 8, dt); if (a.t > A.follow) this.drop(); void c;
  }
  /** Out of the sky. It hangs at the top, tips over, and comes down on the broad of its back. */
  private fall(a: Act, dt: number) {
    const me = this.g.body, T = this.body; if (a.stage === 'follow') { if (a.t > ATTACKS.breach.follow) this.drop(); return; } if (me.air && me.vel.y > 0.5) return; if (a.t > ATTACKS.breach.drive) { this.drop(); return; }
    const l = clamp(Q.copy(me.pos).sub(T.pos).dot(F), -T.half * 0.6, T.half * 0.55); D.copy(T.pos).addScaledVector(F, l).sub(me.pos); const flat = Math.hypot(D.x, D.z), k = Math.min(1, 16 * dt / Math.max(flat, 0.01)); if (flat < 26) { me.pos.x += D.x * k; me.pos.z += D.z * k; } me.pos.y -= (me.air ? 9 : 15) * dt; me.pitch = damp(me.pitch, -1.1, 6, dt); if (!me.air) this.wash(me, 3);
    this.touch(me.pos); if (this.gap < me.m.radius + 1.3) { a.hit = true; this.normal.lerp(UP, 0.7).normalize(); this.up = 1; this.side = 0; this.land(a, 1); me.jolt.addScaledVector(D.copy(this.normal).setY(0.35), 7); a.stage = 'follow'; a.t = 0; } else if (!me.air && me.pos.y < T.pos.y - T.radius - 2) { a.stage = 'follow'; a.t = 0; }
  }
  private keep(me: { pos: Vector3; m: { radius: number } }) { const p = me.pos, r = me.m.radius; p.y = Math.max(this.sea.ground(p.x, p.z) + r, Math.min(p.y, this.sea.surf(p.x, p.z) - 0.4)); }
  /** Water thrown off a body going flat out. */
  private wash(me: { pos: Vector3; size: number }, n: number) { const X = this.g.reef.fx, z = me.size * 0.3; for (let i = 0; i < n; i++) X.emit(BUBBLE, me.pos.x + (R() - 0.5) * z, me.pos.y + (R() - 0.5) * z, me.pos.z + (R() - 0.5) * z, -M.x * 5 + (R() - 0.5) * 2, R(), -M.z * 5 + (R() - 0.5) * 2, 0.02 + R() ** 3 * 0.12, 0.9); }
  private miss(me: { pos: Vector3 }) { this.g.audio.tailSlap(); this.g.reef.rings.fire(0, me.pos, UP, 0, 1, 8, 0.6, FOAM, 0, 0.7); this.hud.note('Out of reach', 'warn'); }
  /** It has landed. Everything about how that feels is here: time stops, the lens is knocked, the water rings, and the giant knows it. */
  private land(a: Act, body: number) {
    const g = this.g, c = this.core!, me = g.body, A = ATTACKS[a.k], zone: Zone = a.k === 'breach' ? 'back' : zoneAt(this.along, this.side, this.up), light = me.form === 'dolphin' ? 0.7 : 1, b = c.land(a.k, zone, body * light), P = this.at, n = this.normal, big = a.k === 'breach' ? 2 : a.k === 'tailslap' ? 1.4 : a.k === 'bite' ? 0.6 : 1, X = g.reef;
    g.sandbox.freeze(A.stop, a.k === 'bite' ? 0 : 0.1 + 0.07 * big); g.chase.punch(A.jab * (b.sync ? 1.5 : 1)); this.jolt(0.5 * big + (b.sync ? 1 : 0)); g.feel(a.k === 'breach' ? 'slam' : b.sync ? 'rally' : a.k === 'bite' ? 'strike' : 'hit', a.k === 'bite' ? 0.6 : 1);
    X.rings.fire(0, P, n, 1.5, 0.3, 4.2 * big, 0.5, FOAM, 0, 1.5); if (a.k !== 'bite') { X.rings.fire(0, P, n, 3, 0.2, 7 * big, 0.75, '#BFF6FF', 0.05, 1); X.pulses.fire(P, 30, 16 + 14 * big, '#BFF6FF', 1); } for (let i = 0; i < 26 * big + 8; i++) { D.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize().addScaledVector(n, 0.8).multiplyScalar((2 + R() * 6) * Math.sqrt(big)); X.fx.emit(BUBBLE, P.x, P.y, P.z, D.x, D.y, D.z, 0.025 + R() ** 3 * 0.18, 0.8 + R() * 1.3); }
    if (a.k === 'breach') { const y = this.sea.surf(P.x, P.z); X.splashes.fire(P.x, P.z, 3); g.audio.slam(); for (let i = 0; i < 260; i++) { const an = R() * TAU, v = 3 + R() * 8; X.fx.emit(i % 5 ? SPRAY : MIST, P.x + Math.cos(an) * 1.5, y + 0.1, P.z + Math.sin(an) * 1.5, Math.cos(an) * v, 3 + R() * 9, Math.sin(an) * v, 0.03 + R() * (i % 5 ? 0.07 : 0.9), 1.4 + R()); } X.rings.fire(0, D.set(P.x, y + 0.1, P.z), UP, 0, 1, 20, 1.2, FOAM, 0, 1.2); } else if (a.k === 'tailslap') { g.audio.tailSlap(); X.rings.fire(0, P, UP, 0, 0.6, 11, 0.8, FOAM, 0.03, 1.2); } else if (a.k === 'bite') g.audio.shakeHold(a.shakes); else g.audio.ram(zone === 'head' ? 0.7 : 1.1);
    if (b.sync) this.together(P); const push = D.copy(n).negate(); if (this.target === 'megalodon') this.shark.shove(push, a.k === 'bite' ? 0.6 : 2.4 * big); else this.whale.shove(push, a.k === 'bite' ? 1 : 5 * big); if (a.k !== 'bite' || a.shakes === 1) { g.journal.add(b.sync ? 60 : 15); g.kits.earn(b.sync ? 3 : 1); } this.speak(a, b);
    if (b.broke) { if (this.target === 'megalodon') this.shark.reel(2.4); else this.whale.reel(); g.audio.weakPoint(true); if (!g.staging) g.hud.trick('Staggered', 'It is wide open', g.frozen); }
    if (b.snapped && c.hp > 0) { this.shark.snap(); if (this.hurt(0.08 * DIFFICULTY[c.difficulty].hurt, n)) this.hud.note('Its jaws found you. Stay off the head', 'warn'); }
  }
  private speak(a: Act, b: Blow) { if (a.k === 'bite' && a.shakes > 1) return; this.hud.note(b.sync ? 'Sync Strike' : b.zone === 'head' ? 'Glancing. Too close to the jaws' : `${b.counter ? 'Counter ' : ''}${ATTACKS[a.k].name}${b.zone === 'flank' || b.zone === 'belly' ? `, ${b.zone}` : ''}${b.timed ? ', with the pod' : ''}`, b.sync || b.timed ? 'good' : b.zone === 'head' ? 'warn' : ''); }
  /** The meter was full: everybody hits at the same moment, and lights up. */
  private together(P: Vector3) { const g = this.g, X = g.reef; if (this.swarm) this.swarm.flash = 1.3; g.body.glow = 1; X.pulses.fire(P, 40, 90, BIO, 2.4); for (let i = 0; i < 2; i++) X.rings.fire(1, P, UP, 0, 1, 26 + i * 10, 1.4 + i * 0.3, i ? GOLD : BIO, i * 0.12, 0.8); for (let i = 0; i < 90; i++) { D.set(R() - 0.5, R() - 0.5, R() - 0.5).normalize().multiplyScalar(4 + R() * 11); X.fx.emit(SPARK, P.x, P.y, P.z, D.x, D.y, D.z, 0.06 + R() * 0.10, 0.9 + R(), R() * 0.35); } if (!g.staging) { g.audio.syncStrike(); g.hud.trick('Sync Strike', 'The whole pod at once', g.frozen); } this.hud.flash(); }
  private jolt(k: number) { const C = this.g.chase; C.shake = Math.max(C.shake, k); }

  // ------------------------------------------------------------ and what comes back
  /** Take a blow, unless rolling. It wounds and it throws; it never finishes. @returns whether it landed. */
  private hurt(cost: number, dir: Vector3) {
    const g = this.g, me = g.body, c = this.core!; if (c.safe > 0 || g.sandbox.combat.invulnerable || me.air) return false; this.drop(); me.vigor = Math.max(0.08, me.vigor - cost); me.jolt.addScaledVector(dir, 11); me.stun = Math.max(me.stun, 0.3); this.jolt(1.4 + cost * 3); g.hud.feed.hurt(cost); g.feel('hurt', 0.8 + cost); g.audio.thud(9, 1); return true;
  }
  /** The giant has begun something, or it has come. Both of them speak through here. */
  private answer(s: 'warn' | 'strike' | 'land' | 'reel', m: HuntMove | null) {
    const g = this.g, c = this.core, X = g.reef; if (!c || this.ending >= 0) return; const me = g.body; this.sight();
    if (s === 'warn' && m) { if (this.target === 'megalodon') this.shark.decoy = this.pickDecoy(m); else if (!isDive(m)) { const P = m === 'fluke' ? this.whale.tail(M) : M.copy(this.whale.pos), h = MOVE_DEFS[m].sec; X.rings.fire(0, P, UP, 0, m === 'fluke' ? 15 : 21, 4, 1.05, '#FFB02E', 0, 1.4); X.rings.fire(0, P, UP, 0, m === 'fluke' ? 16 : 22, 4, 0.65, '#FF3B1E', 0.4, 1.5); if (!g.staging) { g.audio.giant(0.5); g.audio.titanWarn('leviathan'); g.feel('telegraph'); } void h; } this.hud.note(`${MOVE_DEFS[m].name}. ${MOVE_DEFS[m].hint}`, 'warn'); }
    else if (s === 'strike' && m) { if (this.target === 'blue-whale' && !g.staging) g.audio.titanStrike(m); }
    else if (s === 'land' && m && scatters(m)) {
      const latched = this.act?.stage === 'latch', spared = c.safe > 0, bad = c.scatter(m, spared), T = this.body; if (this.swarm && bad) { this.swarm.burst(T.pos, T.half + 13, m === 'bite' || m === 'fluke' ? 13 : 19); this.hud.note('The pod is scattered', 'warn'); } else if (c.podSize && c.command === 'fallback') this.hud.note('Everyone is clear', 'good');
      this.touch(me.pos); const n = N.copy(this.normal).clone(); if (latched && (m === 'shakeoff' || m === 'roll')) { if (this.hurt(c.cost(m), n)) { me.jolt.addScaledVector(n, 9); this.hud.note('Thrown off', 'warn'); } }
      else if (m === 'roll' && this.gap < 4.5) this.hurt(c.cost(m), n); else if (m === 'fluke') { const P = this.whale.tail(M); if (P.distanceTo(me.pos) < 11) this.hurt(c.cost(m), D.copy(me.pos).sub(P).normalize().clone()); for (let i = 0; i < 3; i++) X.rings.fire(0, P, UP, 0, 2, 17 + i * 5, 0.9 + i * 0.15, i % 2 ? '#BFF6FF' : FOAM, i * 0.08, 1.2); for (let i = 0; i < 120; i++) { const a = R() * TAU, v = 4 + R() * 9; X.fx.emit(BUBBLE, P.x, P.y, P.z, Math.cos(a) * v, (R() - 0.6) * 6, Math.sin(a) * v, 0.04 + R() ** 2 * 0.2, 1.5); } g.audio.tailSlap(); this.jolt(clamp(2.4 - P.distanceTo(me.pos) / 14, 0, 1.8)); }
    } else if (s === 'reel') this.shark.decoy = null;
  }
  /** With a pod about, it is not always you it wants. */
  private pickDecoy(m: HuntMove) { const s = this.swarm, c = this.core!; if (!s || s.count < 4 || m === 'shakeoff' || c.roll() > 0.38) return null; const i = 1 + Math.floor(c.roll() * (s.count - 1)), v = new Vector3(s.x[i], s.y[i], s.z[i]); return v.distanceTo(this.shark.pos) < 34 ? v : null; }

  // ------------------------------------------------------------ time
  step(dt: number) {
    const g = this.g, sea = g.dir.world === 'ocean'; if (!sea) { if (this.core) this.stop(true); g.chase.giant = 0; return; } this.clock += dt; const me = g.body, W = this.whale, L = this.shark; W.step(dt, this.sea); this.presence(dt);
    if (!L.active) this.declined = false; if (!this.core && !this.declined && g.form === 'orca' && L.id === 'megalodon' && !L.posed && L.phase !== 'dying' && L.phase !== 'leave' && !g.busy) this.begin('megalodon', 0);
    const c = this.core, s = this.swarm; if (c) {
      this.t += dt; if (this.target === 'megalodon' && this.ending < 0 && !c.over && (!L.active || L.id !== 'megalodon' || L.phase === 'leave')) { this.stop(); } else if (this.ending >= 0) { this.ending += dt; this.party(dt); if (this.ending > JOY[this.target!]) this.stop(); }
      else {
        this.sight(); this.touch(me.pos); const near = s?.count ? s.close : 0; c.step(dt, { depth: me.air ? -1 : this.sea.surf(me.pos.x, me.pos.z) - me.pos.y, effort: this.act ? 1 : clamp(me.speed / Math.max(1, me.reach), 0, 1), pod: near }); this.move(dt); if (this.core !== c) return; if (!this.act && !me.air) this.shoulder(me.pos, me.m.radius);
        if (!this.act && me.air && me.vel.y < 0 && this.joined && this.body.pos.y > -7.5 && Math.hypot(me.pos.x - this.body.pos.x, me.pos.z - this.body.pos.z) < 20 && c.cooldown('breach') <= 0 && c.stamina > 0.12) this.attack('breach');
        if (this.target === 'blue-whale') this.net(dt); if (c.gasping && (this.gaspT -= dt) <= 0) { this.gaspT = 4; g.audio.gasp(); } this.far = this.gap > 105 || !this.joined ? this.far + dt : 0; if (c.over) this.won(); else if (this.far > 14) { this.stop(); g.hud.toast('You lost the hunt', 'The pod slips away into the blue'); }
      }
    } else if (!me.air && !me.flyer) { this.target = 'blue-whale'; this.sight(); this.touch(me.pos); this.shoulder(me.pos, me.m.radius); this.target = null; }
    if (this.ribbon > 0) { this.ribbon -= dt; me.forward(M); for (let i = 0; i < 5; i++) { const a = (this.ribbon / DODGE.safe) * TAU * 2 + i * 0.15 + (i % 2) * Math.PI, r = me.size * 0.28; D.set(Math.cos(me.yaw), 0, -Math.sin(me.yaw)).multiplyScalar(Math.cos(a) * r).addScaledVector(UP, Math.sin(a) * r).add(me.pos); g.reef.fx.emit(i % 3 ? BUBBLE : SPARK, D.x, D.y, D.z, -M.x * 2, 0, -M.z * 2, i % 3 ? 0.05 + R() * 0.07 : 0.05, 0.9, 0.05); } }
    if (s?.count) { const o = this.orders, cc = this.core; o.player = me.pos; o.playerYaw = me.yaw; o.t = this.clock; if (cc) { o.command = cc.command; o.beat = cc.beat; o.joy = this.ending >= 0; } else { o.command = 'fallback'; o.joy = false; if ((this.leaving -= dt) <= 0) s.dismiss(); } s.step(dt, o, this.sea); this.ease(dt); }
    this.room();
  }
  /** Nobody swims through a giant: whoever touches it is shouldered aside. Needs `touch` for the same point just before. */
  private shoulder(p: Vector3, r: number) { const d = this.gap - r * 0.8; if (d < 0) p.addScaledVector(this.normal, Math.min(0.5, -d)); }
  /** The giant in everybody else's sea: small animals part round it, it trails air, and it sings. */
  private presence(dt: number) {
    const g = this.g, W = this.whale, p = W.pos, eye = g.reef.cam.position, d = p.distanceTo(eye); W.mesh.visible = d < 170; if (d > 110) return; const X = g.reef.fx, was = this.target; this.target = 'blue-whale'; this.sight();
    for (const o of g.reef.creatures) { if (o.player || o.air || o.flyer || o.away > 0 || Math.abs(o.pos.x - p.x) > 22 || Math.abs(o.pos.z - p.z) > 22) continue; this.touch(o.pos); this.shoulder(o.pos, o.m.radius); }
    if (d < 75) { const v = 0.4 + W.speed * 0.12, tail = W.tail(M); if (R() < dt * 34 * v) { const sd = R() < 0.5 ? -1 : 1; X.emit(BUBBLE, tail.x + S.x * sd * R() * 3.4, tail.y + (R() - 0.5), tail.z + S.z * sd * R() * 3.4, -F.x, 0.2 + R() * 0.5, -F.z, 0.02 + R() ** 3 * 0.13, 2.6); } if (R() < dt * 22 * v) { const sd = R() < 0.5 ? -1 : 1; D.copy(p).addScaledVector(F, 5.8 - R() * 2).addScaledVector(S, sd * (2 + R() * 2.4)).addScaledVector(U, -1.2 - R()); X.emit(BUBBLE, D.x, D.y, D.z, 0, 0.3, 0, 0.012 + R() ** 3 * 0.09, 2.2); } /* a slow snow of whatever lives on something this old */ if (R() < dt * 16) { D.copy(p).addScaledVector(F, (R() - 0.5) * 26).addScaledVector(S, (R() - 0.5) * 6).addScaledVector(U, (R() - 0.5) * 5); X.emit(SPARK, D.x, D.y, D.z, 0, -0.08, 0, 0.018, 3, 0.05); } }
    this.target = was; if (!g.staging && !g.review && (this.song -= dt) <= 0) { this.song = 13 + R() * 8; const k = clamp(1 - W.pos.distanceTo(g.body.pos) / 95, 0, 1); if (k > 0.03) { g.audio.giant(k * k); g.reef.rings.fire(1, D.copy(p).addScaledVector(F, 9), UP, 0, 2, 40, 4, '#3FA9C9', 0, 0.16 * k); } }
  }
  /** Curtains of bubbles go up round it while the pod holds it. */
  private net(dt: number) { const c = this.core!; if (!c.podSize || c.command === 'fallback') return; const T = this.body, X = this.g.reef.fx, n = c.command === 'herd' ? 3 : 1; for (let i = 0; i < n; i++) if (R() < dt * 75) { const a = R() * TAU, x = Math.cos(a) * (T.half + 5), z = Math.sin(a) * (T.radius + 9); D.copy(T.pos).addScaledVector(F, x).addScaledVector(S, z); X.emit(BUBBLE, D.x, D.y - 7 + R() * 3, D.z, (R() - 0.5) * 0.6, 1.4 + R() * 1.4, (R() - 0.5) * 0.6, 0.04 + R() ** 2 * 0.17, 4.5); } }
  /** The tribute: gold light, and everybody going round it at the surface. */
  private party(dt: number) { if (this.target !== 'blue-whale') return; const W = this.whale, X = this.g.reef, t = this.ending, p = W.pos; W.forward(F); if (R() < dt * 60) { const a = R() * TAU, r = 3 + R() * 14; X.fx.emit(SPARK, p.x + Math.cos(a) * r, p.y - 5 + R() * 6, p.z + Math.sin(a) * r, 0, 0.8 + R() * 1.4, 0, 0.07 + R() * 0.09, 2.4, 0.75 + R() * 0.25); } if (Math.floor(t / 2.6) !== Math.floor((t - dt) / 2.6) && t < 12) { X.pulses.fire(p, 20, 80, GOLD, 1.3); X.rings.fire(0, D.copy(p).setY(this.sea.surf(p.x, p.z) - 0.3), UP, 0, 6, 34, 3, GOLD, 0, 0.7); if (this.swarm) this.swarm.flash = 0.9; } if (t > 4.6 && t - dt <= 4.6) { /* one great breath */ D.copy(p).addScaledVector(F, 10); const y = this.sea.surf(D.x, D.z); X.splashes.fire(D.x, D.z, 2.6); for (let i = 0; i < 160; i++) X.fx.emit(MIST, D.x + (R() - 0.5) * 0.8, y + 0.2, D.z + (R() - 0.5) * 0.8, (R() - 0.5) * 2.2, 7 + R() * 8, (R() - 0.5) * 2.2, 0.4 + R() * 0.8, 2 + R() * 1.4); this.jolt(0.8); } }
  /** Fewer of them, if this machine is struggling and nobody asked for an exact number. */
  private ease(dt: number) { const g = this.g; if (this.asked || g.review || g.staging || document.hidden || this.quality === 'low') return; this.slowFor = clamp(this.slowFor + (g.fps < 40 ? dt : -dt), 0, 5); if (this.slowFor < 4.5) return; this.slowFor = 0; this.setQuality(this.quality === 'high' ? 'medium' : 'low'); this.asked = false; }
  /** Stand back far enough to see what you are up against. */
  private room() { const g = this.g, G = this.giants; G.length = 0; if (!g.body.flyer && !g.body.afoot) { G.push(this.beast); const L = this.shark; if (L.id && !L.posed) G.push({ id: L.id, pos: L.pos }); } g.chase.giant = computeGiantCameraPullback(g.body.pos, G); }
  /** Just before drawing. */
  prepare() { if (this.swarm?.count) this.swarm.draw(this.g.reef.cam.position); }

  // ------------------------------------------------------------ what it says about itself
  frame() { this.hud.frame(this.model); }
  private get model(): HuntModel | null {
    const c = this.core, g = this.g; if (!c || this.ending >= 0 || g.dir.world !== 'ocean' || g.quest.photo.open) return null; const T = this.whale.temper, cool = (k: AttackKind | 'dodge') => clamp(c.cooldown(k) / (k === 'dodge' ? DODGE.cooldown : ATTACKS[k].cooldown), 0, 1);
    return { target: this.target!, name: this.target === 'megalodon' ? 'Megalodon' : 'Blue Whale', k: c.k, stagger: c.stagger / 100, phase: c.phase, status: c.move ? `${MOVE_DEFS[c.move].name}${c.warning ? ' coming' : ''}` : T?.state === 'reel' ? 'Reeling' : c.k > 0.65 ? 'Strong' : c.k > 0.3 ? 'Tiring' : 'Nearly spent', warning: c.warning, pod: c.podSize, command: c.podSize ? c.command : null, sync: c.sync / 100, primed: c.primed, stamina: c.stamina, oxygen: c.oxygen, gasping: c.gasping, difficulty: this.difficulty, cool: { lunge: cool('lunge'), bite: cool('bite'), tailslap: cool('tailslap'), dodge: cool('dodge') }, touch: g.input.touchMode, pad: g.input.pad.active, counter: c.counterT > 0, canCall: g.form === 'orca' };
  }
  get stats(): PodStats {
    const c = this.core, s = this.swarm, w = this.target === 'blue-whale' && c; if (s?.count) s.draw(this.g.reef.cam.position); const l = s?.lodCounts ?? [0, 0, 0];
    return { active: !!c, target: this.target, count: s?.count ?? 0, targetCount: c?.podSize ? this.wanted : 0, quality: this.quality, command: c?.podSize ? c.command : null, podSync: +(c?.sync ?? 0).toFixed(1), roles: s?.count ? { ...s.roles } : { leader: 0, flanker: 0, chaser: 0, diver: 0 }, lodCounts: { near: l[0], mid: l[1], far: l[2] }, drawCalls: s?.draws ?? 0, whaleEndurance: w ? c.hp : 0, whaleMaxEndurance: w ? c.max : 0, endurance: c?.hp ?? 0, maxEndurance: c?.max ?? 0, stage: !c ? 'idle' : this.ending >= 0 ? 'tribute' : this.t < 3.5 ? 'gather' : c.phase === 1 ? 'pursuit' : c.phase === 2 ? 'wearing-down' : 'final', phase: c?.phase ?? 0, playerJoined: this.joined, playerForm: FORMS[this.g.form].name, difficulty: this.difficulty, morale: c?.morale ?? 0, stamina: c?.stamina ?? 1, oxygen: c?.oxygen ?? 1, syncStrikes: c?.syncStrikes ?? 0, blows: c?.blows ?? 0, podDealt: +(c?.podDealt ?? 0).toFixed(2), rams: s?.rams ?? 0, move: c?.move ?? null, warning: c?.warning ?? false, lift: c?.lift ?? 0, attack: this.act?.k ?? null, latched: this.act?.stage === 'latch', byZone: { ...(c?.byZone ?? { head: 0, flank: 0, belly: 0, back: 0, tail: 0 }) } };
  }
  /** Strike as the key would. For a slam it is put in the air above the quarry first, if it is not there already. */
  stage(k: AttackKind | 'dodge') { const g = this.g, me = g.body; if (!this.engaged) return false; if (k === 'dodge') return this.dodge(); if (k === 'breach' && !me.air) { this.sight(); const p = D.copy(this.body.pos).addScaledVector(F, 1).addScaledVector(S, 5); me.place(p.x, -1.2, p.z, this.body.yaw); me.launch(g.reef.env); g.snapCam(); } return this.attack(k); }
  /** Put the player just off part of the quarry, facing it: for tests and for looking. */
  beside(part: 'flank' | 'belly' | 'head' | 'tail', gap = 3) { const g = this.g, me = g.body; if (!this.core) return false; this.sight(); const T = this.body, a = part === 'head' ? 1 : part === 'tail' ? -0.8 : 0.05, r = this.girth(a) + gap + me.size * 0.42; const p = M.copy(T.pos).addScaledVector(F, a * T.half); if (part === 'head') p.addScaledVector(F, gap + me.size * 0.42); else if (part === 'belly') p.addScaledVector(U, -r); else p.addScaledVector(S, r); const q = Q.copy(T.pos).addScaledVector(F, a * T.half).sub(p).clone(); me.place(p.x, p.y, p.z, Math.atan2(-q.x, -q.z)); me.pitch = clamp(Math.atan2(q.y, Math.hypot(q.x, q.z)), -1.2, 1.2); g.snapCam(); return true; }
}
