/**
 * The rules of a hunt, and nothing else: no scene, no sound, no clock of its own. The live fight in `game/OrcaCombat.ts` and the headless
 * `simulateHuntFight` below both step this same object, so a number tuned here is the number that is played.
 */
export type HuntTarget = 'megalodon' | 'blue-whale';
export type HuntDifficulty = 'chill' | 'normal' | 'apex';
export type PodCommand = 'surround' | 'wave' | 'herd' | 'fallback';
export type AttackKind = 'lunge' | 'bite' | 'tailslap' | 'breach';
export type Zone = 'head' | 'flank' | 'belly' | 'back' | 'tail';
export type HuntMove = 'lunge' | 'bite' | 'shakeoff' | 'dive' | 'fluke' | 'roll' | 'sound';
export type Phase3 = 1 | 2 | 3;

export const COMMANDS: readonly PodCommand[] = ['surround', 'wave', 'herd', 'fallback'];
export const DIFFICULTIES: readonly HuntDifficulty[] = ['chill', 'normal', 'apex'];
export const isDifficulty = (v: unknown): v is HuntDifficulty => DIFFICULTIES.includes(v as HuntDifficulty);
export const isCommand = (v: unknown): v is PodCommand => COMMANDS.includes(v as PodCommand);
export const COMMAND_NAME: Record<PodCommand, string> = { surround: 'Surround', wave: 'Wave Attack', herd: 'Herd Up', fallback: 'Fall Back' };

interface AttackDef { name: string; /** Seconds: coiling, driving forward, and carrying on through. */ coil: number; drive: number; follow: number; cooldown: number; stamina: number; damage: number; stagger: number; /** Hit-stop, seconds. */ stop: number; /** How hard the lens is knocked. */ jab: number }
export const ATTACKS: Record<AttackKind, AttackDef> = {
  lunge:    { name: 'Ram',            coil: 0.17, drive: 0.75, follow: 0.40, cooldown: 0.95, stamina: 0.15, damage: 5.0, stagger: 13, stop: 0.055, jab: 1.1 },
  /* damage and stagger are for each shake; it holds on for `HOLD` */
  bite:     { name: 'Bite and Shake', coil: 0.22, drive: 0.70, follow: 0.45, cooldown: 2.6,  stamina: 0.24, damage: 1.9, stagger: 3,  stop: 0.042, jab: 0.7 },
  tailslap: { name: 'Tail Slap',      coil: 0.34, drive: 0.24, follow: 0.50, cooldown: 2.3,  stamina: 0.20, damage: 4.4, stagger: 32, stop: 0.065, jab: 1.5 },
  breach:   { name: 'Breach Slam',    coil: 0,    drive: 3.5,  follow: 0.50, cooldown: 3.0,  stamina: 0.18, damage: 15,  stagger: 52, stop: 0.070, jab: 2.2 },
};
/** Seconds of holding on, and between shakes. */ export const HOLD = 1.1, SHAKE_EVERY = 0.2;
export const DODGE = { stamina: 0.15, cooldown: 0.8, /** Seconds nothing can touch you. */ safe: 0.5, /** Seconds after a clean dodge in which a blow counts for more. */ window: 1.1, counter: 1.35 };
/** Where a blow lands is worth more than how hard it is. */
export const ZONES: Record<Zone, { damage: number; stagger: number }> = { belly: { damage: 1.45, stagger: 1.5 }, flank: { damage: 1.45, stagger: 1.5 }, back: { damage: 1, stagger: 1 }, tail: { damage: 1, stagger: 1 }, head: { damage: 0.45, stagger: 0.6 } };

interface MoveDef { name: string; /** Seconds of the blow itself. */ sec: number; /** What it costs whoever it catches, and the pod. */ hurt: number; pod: number; hint: string }
export const MOVE_DEFS: Record<HuntMove, MoveDef> = {
  lunge:    { name: 'Charging Lunge', sec: 1.35, hurt: 0.21, pod: 0,    hint: 'Roll aside' },
  bite:     { name: 'Shockwave Bite', sec: 1.7,  hurt: 0.17, pod: 0.12, hint: 'Fall back, or roll through the ring' },
  shakeoff: { name: 'Shake-Off Spin', sec: 1.5,  hurt: 0.19, pod: 0.34, hint: 'Let go. Fall back' },
  dive:     { name: 'Deep Dive',      sec: 5.0,  hurt: 0,    pod: 0,    hint: 'Herd it up, or follow it down' },
  fluke:    { name: 'Fluke Sweep',    sec: 1.3,  hurt: 0.15, pod: 0.12, hint: 'Clear the tail' },
  roll:     { name: 'Slow Roll',      sec: 2.0,  hurt: 0.12, pod: 0.26, hint: 'Let go. Fall back' },
  sound:    { name: 'Sounding',       sec: 6.0,  hurt: 0,    pod: 0,    hint: 'Herd it back up' },
};
/** It leaves for deep water rather than hitting anybody. */
export const isDive = (m: HuntMove | null) => m === 'dive' || m === 'sound';
/** The blows a pod must get clear of. */
export const scatters = (m: HuntMove | null) => m === 'bite' || m === 'shakeoff' || m === 'fluke' || m === 'roll';
const SCRIPT: Record<HuntTarget, Record<Phase3, readonly HuntMove[]>> = {
  megalodon: { 1: ['lunge', 'bite'], 2: ['shakeoff', 'lunge', 'dive', 'bite'], 3: ['bite', 'shakeoff', 'lunge', 'dive', 'shakeoff', 'bite'] },
  'blue-whale': { 1: ['fluke', 'sound'], 2: ['roll', 'fluke', 'sound'], 3: ['fluke', 'roll', 'sound', 'roll'] },
};
export interface DifficultyDef { /** How much more it takes to wear it down. */ tough: number; hurt: number; /** Multiplies the length of a warning. */ warning: number; /** Multiplies the calm between blows. */ calm: number; regen: number }
export const DIFFICULTY: Record<HuntDifficulty, DifficultyDef> = {
  chill:  { tough: 0.74, hurt: 0.55, warning: 1.10, calm: 1.35, regen: 1.2 },
  normal: { tough: 1,    hurt: 1,    warning: 1,    calm: 1,    regen: 1 },
  apex:   { tough: 1.42, hurt: 1.35, warning: 0.86, calm: 0.78, regen: 0.88 },
};
export const MAX_HP: Record<HuntTarget, number> = { megalodon: 400, 'blue-whale': 620 };

export const phaseOf = (k: number): Phase3 => (k > 0.65 ? 1 : k > 0.3 ? 2 : 3);
export const pickMove = (t: HuntTarget, phase: Phase3, n: number): HuntMove => { const s = SCRIPT[t][phase]; return s[n % s.length]; };
/** Seconds of warning, 0.9 to 1.2 at every difficulty. */
export const telegraphSec = (phase: Phase3, d: HuntDifficulty) => Math.min(1.2, Math.max(0.9, (1.17 - 0.07 * phase) * DIFFICULTY[d].warning));
/** Seconds of calm before the next warning. At its last, every second blow follows straight on from the one before. */
export const calmSec = (phase: Phase3, d: HuntDifficulty, n: number) => (phase === 3 && n % 2 ? 0.45 : [0, 3.3, 2.4, 1.9][phase]) * DIFFICULTY[d].calm;

/**
 * Which part of it a blow meets. The point is in its own frame, over its half length and its radius: `along` 1 at the nose and -1 at the
 * flukes, `up` and `side` 1 at the skin.
 */
export function zoneAt(along: number, side: number, up: number): Zone {
  const off = Math.hypot(side, up); if (along > 0.62 && off < (along - 0.40) * 4.5) return 'head'; if (along < -0.55) return 'tail';
  const a = Math.atan2(up, Math.abs(side)); return a < -0.6 ? 'belly' : a > 0.95 ? 'back' : 'flank';
}
export interface Blow { damage: number; stagger: number; zone: Zone; /** It was the kind of blow the pod had set up. */ timed: boolean; /** The whole pod struck with you. */ sync: boolean; counter: boolean; /** Its nose is no place to be: it may snap back. */ snapped: boolean; /** Enough to stop it in its tracks. */ broke: boolean }
export interface Sense { /** Metres of water overhead; under 0 in the air. */ depth: number; /** 0..1 of flat out. */ effort: number; /** How much of the pod is with it, 0..1. */ pod: number }
export type CoreEvent = 'phase' | 'command' | 'recover' | 'gasp';

/** One hunt: the quarry's endurance and temper, the player's breath and strength, and how well the pod and the player move as one. */
export class HuntCore {
  readonly target: HuntTarget; difficulty: HuntDifficulty; podSize: number; readonly max: number; hp: number;
  /** Fills as it is struck; full, it reels. */ stagger = 0; phase: Phase3 = 1; /** What it is about to do, or doing. */ move: HuntMove | null = null; moves = 0; warning = false;
  /** The player: 0..1 each. `vigor` is only kept here by the headless fight; in the sea it is the body's own. */ stamina = 1; oxygen = 1; vigor = 1; private low = false;
  /** What the pod has been told, for how long, and how whole it is. */ command: PodCommand = 'surround'; since = 9; morale = 1; /** Seconds round the wave: a group comes in each `BEAT`. */ beat = 0;
  sync = 0; /** The meter has been filled: the next blow is everybody's. */ primed = false; private syncSum = 0; private syncT = 0; /** 0..1 pressed up to the surface by the divers. */ lift = 0;
  private readonly cool: Record<AttackKind | 'dodge', number> = { lunge: 0, bite: 0, tailslap: 0, breach: 0, dodge: 0 };
  safe = 0; counterT = 0; dodges = 0; cleanDodges = 0; syncStrikes = 0; blows = 0; staggers = 0; time = 0; podDealt = 0; dealt = 0;
  readonly byZone: Record<Zone, number> = { head: 0, flank: 0, belly: 0, back: 0, tail: 0 }; private seed: number;
  onEvent: (e: CoreEvent) => void = () => {};
  constructor(o: { target: HuntTarget; difficulty: HuntDifficulty; podSize: number; seed?: number }) { this.target = o.target; this.difficulty = o.difficulty; this.podSize = o.podSize; this.max = this.hp = MAX_HP[o.target]; this.seed = (o.seed ?? 5612) >>> 0; }
  /** Its own small dice, so the same fight is the same every time. */
  roll() { this.seed = (this.seed + 0x6d2b79f5) >>> 0; let t = this.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  get k() { return this.hp / this.max; } get over() { return this.hp <= 0; } get gasping() { return this.oxygen < 0.25; } get avgSync() { return this.syncT > 0 ? this.syncSum / this.syncT : 0; }
  cooldown(k: AttackKind | 'dodge') { return Math.max(0, this.cool[k]); }

  // ------------------------------------------------------------ the pod
  order(c: PodCommand) { if (this.podSize <= 0) return false; const fresh = c !== this.command || this.since > 1; this.command = c; this.since = 0; this.beat = 0; if (c === 'fallback' && this.warning && scatters(this.move) && fresh) this.gain(9); this.onEvent('command'); return true; }
  private gain(v: number) { this.sync = Math.min(100, this.sync + v); if (this.sync >= 100) this.primed = true; }
  /** Is this what the pod has made room for? */
  fits(k: AttackKind, z: Zone) { if (this.podSize <= 0) return false; const c = this.command; return c === 'wave' ? k === 'lunge' : c === 'surround' ? z === 'flank' || z === 'belly' : c === 'herd' ? k === 'breach' : false; }
  /** What the pod takes out of it this step. More orcas get in each other's way, so eighty are not ten times eight. */
  private press(dt: number, near: number) {
    if (this.podSize <= 0) return 0; const c = this.command, wide = this.warning && scatters(this.move) && c !== 'fallback' ? 0.6 : 1, away = isDive(this.move) && !this.warning ? (c === 'herd' ? 0.9 : 0.3) : 1;
    const k = c === 'wave' ? 1.5 : c === 'surround' ? 0.85 : c === 'herd' ? 0.7 : 0.05; return 0.115 * Math.pow(this.podSize, 0.72) * k * wide * away * near * this.morale * (0.75 + 0.75 * (this.sync / 100)) * dt / DIFFICULTY[this.difficulty].tough;
  }
  /** The blow has come: whoever in the pod was still close pays for it. @returns 0..1, how badly it was scattered. */
  scatter(m: HuntMove, spared: boolean) { if (this.podSize <= 0 || !scatters(m)) return 0; const v = this.command === 'fallback' || spared ? 0 : MOVE_DEFS[m].pod; this.morale = Math.max(0.35, this.morale - v); if (v) this.sync = Math.max(0, this.sync - v * 60); return v; }

  // ------------------------------------------------------------ the player
  /** Start a blow. @returns false if there is no strength for it, or it is too soon. */
  begin(k: AttackKind) { const A = ATTACKS[k]; if (this.cool[k] > 0 || this.stamina < A.stamina * 0.6) return false; this.stamina = Math.max(0, this.stamina - A.stamina); this.cool[k] = A.cooldown + A.coil; return true; }
  /** Roll clear. @returns false if it is too soon; `clean` if there was something to get clear of. */
  dodge(threat = this.move !== null && !isDive(this.move)): { clean: boolean } | false {
    if (this.cool.dodge > 0 || this.stamina < DODGE.stamina * 0.6) return false; this.stamina = Math.max(0, this.stamina - DODGE.stamina); this.cool.dodge = DODGE.cooldown; this.safe = DODGE.safe; this.dodges++; if (threat) { this.cleanDodges++; this.counterT = DODGE.window; if (this.podSize) this.gain(10); } return { clean: threat };
  }
  /** A blow has met it. For a bite this is one shake. */
  land(k: AttackKind, zone: Zone, body = 1): Blow {
    const A = ATTACKS[k], Z = ZONES[zone], timed = this.fits(k, zone), counter = this.counterT > 0, sync = this.podSize > 0 && this.primed, slam = k === 'breach' && this.command === 'herd' && this.podSize > 0 ? 1.5 : 1;
    let d = A.damage * Z.damage * body * slam * (counter ? DODGE.counter : 1) * (1 + 0.35 * (this.sync / 100)), st = A.stagger * Z.stagger * body * slam * (counter ? DODGE.counter : 1);
    if (sync) { d = d * 1.5 + 9; st += 30; this.syncStrikes++; this.sync = 30; this.primed = false; } else if (timed) this.gain(k === 'bite' ? 2.4 : k === 'breach' ? 24 : 9); else if (this.podSize) this.gain(k === 'bite' ? 0.6 : 2.5);
    d /= DIFFICULTY[this.difficulty].tough; this.blows++; this.byZone[zone]++; if (k !== 'bite') this.counterT = 0; const broke = this.knock(st); this.wear(d);
    return { damage: d, stagger: st, zone, timed, sync, counter, broke, snapped: zone === 'head' && k !== 'breach' && this.target === 'megalodon' && this.roll() < 0.38 };
  }
  /** @returns true if that was enough to stop it. */
  private knock(v: number) { this.stagger += v / DIFFICULTY[this.difficulty].tough; if (this.stagger < 100) return false; this.stagger = 0; this.staggers++; return true; }
  wear(d: number) { const was = this.phase; this.dealt += Math.min(d, this.hp); this.hp = Math.max(0, this.hp - d); this.phase = Math.max(was, phaseOf(this.k)) as Phase3; if (this.phase !== was) this.onEvent('phase'); }
  /** What one of its blows costs the player. */
  cost(m: HuntMove) { return MOVE_DEFS[m].hurt * DIFFICULTY[this.difficulty].hurt * (this.phase === 1 ? 1 : this.phase === 2 ? 1.1 : 1.2); }

  // ------------------------------------------------------------ time
  step(dt: number, s: Sense) {
    this.time += dt; this.since += dt; this.beat += dt; for (const k in this.cool) this.cool[k as AttackKind] -= dt; this.safe = Math.max(0, this.safe - dt); this.counterT = Math.max(0, this.counterT - dt); this.stagger = Math.max(0, this.stagger - 3.2 * dt);
    const D = DIFFICULTY[this.difficulty], deep = Math.min(1, Math.max(0, (s.depth - 4) / 26)); this.oxygen = Math.min(1, Math.max(0, this.oxygen + (s.depth < 1.8 ? 0.42 : -(0.0085 + 0.011 * deep) * (0.6 + 0.9 * s.effort)) * dt));
    if (this.gasping !== this.low) { this.low = this.gasping; this.onEvent(this.low ? 'gasp' : 'recover'); }
    this.stamina = Math.min(1, this.stamina + 0.105 * D.regen * (1.15 - 0.65 * s.effort) * (0.35 + 0.65 * Math.min(1, this.oxygen / 0.3)) * dt);
    this.morale = Math.min(1, this.morale + 0.06 * dt); this.sync = Math.max(0, this.sync - (this.command === 'fallback' && !this.warning ? 2.2 : 0.9) * dt); if (this.podSize) { this.syncSum += this.sync * dt; this.syncT += dt; }
    this.lift += ((this.command === 'herd' && this.podSize > 0 ? 0.25 + 0.75 * s.pod : 0) - this.lift) * (1 - Math.exp(-0.9 * dt)); const p = this.press(dt, s.pod); if (p > 0 && this.hp > 0) { this.podDealt += Math.min(p, this.hp); this.wear(p); }
    if (this.command === 'fallback' && this.since > 5) this.order('surround');
  }
}

// ------------------------------------------------------------ the quarry's temper
export type TemperState = 'calm' | 'warn' | 'strike' | 'recover' | 'reel';
/** When it strikes, with what, and what stops it. The whale swims by this, and so does whatever the headless fight is against. */
export class Temper {
  state: TemperState = 'calm'; t = 0; until = 2.5; private readonly c: HuntCore;
  constructor(c: HuntCore) { this.c = c; }
  go(s: TemperState, sec: number) { this.state = s; this.t = 0; this.until = sec; this.c.warning = s === 'warn'; if (s !== 'warn' && s !== 'strike') this.c.move = null; }
  reel(sec = 2.4) { this.go('reel', sec); }
  /** @returns what has just begun, if anything has. */
  step(dt: number): TemperState | null {
    const c = this.c; this.t += dt; if (this.state === 'strike' && isDive(c.move) && c.lift > 0.7 && this.t > 1.2) { this.reel(2.2); return 'reel'; } if (this.t < this.until) return null;
    if (this.state === 'calm') { c.move = pickMove(c.target, c.phase, c.moves++); this.go('warn', telegraphSec(c.phase, c.difficulty)); } else if (this.state === 'warn') this.go('strike', MOVE_DEFS[c.move!].sec); else if (this.state === 'strike') this.go('recover', c.phase === 3 ? 0.9 : 1.4); else this.go('calm', calmSec(c.phase, c.difficulty, c.moves)); return this.state;
  }
}

// ------------------------------------------------------------ a whole fight with nobody watching
export interface FightResult { victory: boolean; timeToKillSec: number; playerHpPct: number; avgPodSync: number; phasesCleared: number; dodges: number; syncStrikes: number }
export interface FightSetup { mode: 'solo' | 'pod'; podSize?: number; difficulty: HuntDifficulty; target: HuntTarget; seed?: number }
/** A competent player, neither perfect nor asleep, against the same rules as the sea. */
export function simulateHuntFight(o: FightSetup): FightResult {
  const pod = o.mode === 'pod' ? Math.max(1, o.podSize ?? 80) : 0, c = new HuntCore({ target: o.target, difficulty: o.difficulty, podSize: pod, seed: o.seed }), T = new Temper(c), dt = 1 / 60, LIMIT = 900;
  let act: { k: AttackKind; t: number; shakes: number; zone: Zone } | null = null, wait = 1.5, depth = 9, up = false, answered = false, settled = false, mark = 0;
  const zone = (): Zone => { const r = c.roll(), good = pod && c.command === 'surround' ? 0.86 : 0.62; return r < good * 0.7 ? 'flank' : r < good ? 'belly' : r < good + (1 - good) * 0.45 ? 'tail' : r < good + (1 - good) * 0.62 ? 'back' : 'head'; };
  while (c.time < LIMIT && !c.over && c.vigor > 0) {
    const began = T.step(dt), diving = isDive(c.move) && T.state === 'strike'; if (began === 'warn') { answered = settled = false; } if (began === 'strike') mark = c.moves;
    // Breath: go up for it when it runs short, and otherwise stay at the quarry's level.
    if (c.oxygen < 0.3) up = true; else if (c.oxygen > 0.92) up = false; const want = up ? 0.5 : diving ? 26 : c.lift > 0.5 ? 4 : 10; depth += Math.sign(want - depth) * Math.min(Math.abs(want - depth), 6 * dt);
    c.step(dt, { depth, effort: act ? 1 : 0.35, pod: pod ? (c.command === 'fallback' ? 0.2 : 0.9) : 0 }); c.vigor = Math.min(1, c.vigor + 0.009 * dt);
    if (pod) { // give the orders
      if (T.state === 'warn' && T.t > 0.35 && !answered) { answered = true; if (scatters(c.move) && c.roll() < 0.85) c.order('fallback'); else if (isDive(c.move)) c.order('herd'); }
      if (T.state === 'calm' && c.command === 'fallback') c.order(c.moves % 2 ? 'wave' : 'surround'); else if (T.state === 'calm' && c.since > 7) c.order(c.command === 'wave' ? 'surround' : c.moves % 3 === 0 ? 'herd' : 'wave');
    }
    if (T.state === 'strike' && !settled && !isDive(c.move) && T.t > 0.4) { // the blow comes: at the player, or in a crowd at somebody else
      settled = true; const m = c.move!, near = !pod || c.roll() < 0.62, latched = act?.k === 'bite', skill = Math.min(0.93, 0.70 + (telegraphSec(c.phase, c.difficulty) - 0.9) * 0.75 + (pod && c.command === 'fallback' ? 0.06 : 0) - (latched && (m === 'shakeoff' || m === 'roll') ? 0.35 : 0) - (c.gasping ? 0.12 : 0));
      let spared = false; if (near) { if (c.roll() < skill && c.dodge()) spared = true; else { c.vigor = Math.max(0, c.vigor - c.cost(m)); act = null; wait = 1.3; } } c.scatter(m, spared);
    }
    if (act) {
      const A = ATTACKS[act.k]; act.t += dt; const hit = A.coil + (act.k === 'breach' ? 1.5 : 0.35); if (act.k === 'bite' ? act.shakes < HOLD / SHAKE_EVERY && act.t > hit + act.shakes * SHAKE_EVERY : act.shakes === 0 && act.t > hit) { act.shakes++; const b = c.land(act.k, act.zone); if (b.broke) T.reel(); if (b.snapped) { if (c.roll() < 0.5 && c.dodge(true)) c.counterT = 0; else c.vigor = Math.max(0, c.vigor - 0.08 * DIFFICULTY[c.difficulty].hurt); act.shakes = 99; } }
      if (act.shakes >= (act.k === 'bite' ? 5 : 1) && act.t > hit + (act.k === 'bite' ? HOLD : 0) + A.follow) { act = null; wait = 0.55 + c.roll() * 0.7; }
    } else if ((wait -= dt) <= 0 && !up && !(diving && depth < 18) && !(T.state === 'warn' && !isDive(c.move)) && !(T.state === 'strike' && !diving && c.moves === mark && !settled)) {
      const k: AttackKind = pod && c.command === 'herd' && c.lift > 0.45 && depth < 6 && c.cooldown('breach') <= 0 ? 'breach' : pod && c.command === 'wave' ? 'lunge' : c.cooldown('bite') <= 0 && c.stamina > 0.5 && T.state !== 'strike' ? 'bite' : c.cooldown('tailslap') <= 0 && c.roll() < 0.4 ? 'tailslap' : 'lunge';
      if (c.stamina > ATTACKS[k].stamina + 0.12 && c.begin(k)) act = { k, t: 0, shakes: 0, zone: k === 'breach' ? 'back' : zone() }; else wait = 0.25;
    }
  }
  return { victory: c.over, timeToKillSec: +c.time.toFixed(1), playerHpPct: Math.round(c.vigor * 100), avgPodSync: +c.avgSync.toFixed(1), phasesCleared: c.over ? 3 : c.phase - 1, dodges: c.dodges, syncStrikes: c.syncStrikes };
}
export type FightRow = Required<Omit<FightSetup, 'seed'>> & FightResult & { /** Of `runs` fights with other dice, how many were won. */ winRate: number; runs: number };
/** Alone and with each size of pod, against both, at every difficulty. Each row is the middle of nine fights. */
export function simulateHuntMatrix(sizes: readonly number[] = [24, 48, 80], targets: readonly HuntTarget[] = ['megalodon', 'blue-whale']): FightRow[] {
  const rows: FightRow[] = [], runs = 9; for (const target of targets) for (const podSize of [0, ...sizes]) for (const difficulty of DIFFICULTIES) {
    const mode = podSize ? 'pod' as const : 'solo' as const, all = Array.from({ length: runs }, (_, i) => simulateHuntFight({ mode, podSize, difficulty, target, seed: 5612 + i * 977 })), mid = (f: (r: FightResult) => number) => all.map(f).sort((a, b) => a - b)[runs >> 1], wins = all.filter((r) => r.victory).length;
    rows.push({ target, mode, podSize, difficulty, victory: wins * 2 > runs, timeToKillSec: mid((r) => r.timeToKillSec), playerHpPct: mid((r) => r.playerHpPct), avgPodSync: mid((r) => r.avgPodSync), phasesCleared: mid((r) => r.phasesCleared), dodges: mid((r) => r.dodges), syncStrikes: mid((r) => r.syncStrikes), winRate: +(wins / runs).toFixed(2), runs });
  } return rows;
}
