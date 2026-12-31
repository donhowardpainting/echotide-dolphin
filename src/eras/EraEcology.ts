import { Vector3 } from 'three';
import { CUSTOM } from '../core/forms';
import { clamp, rng, type Rng } from '../core/math';
import { tagFor, type FeedTag, type WildEvent } from '../creatures/Ecosystem';
import { OPEN, type Guard } from '../creatures/Guard';
import type { AIState } from '../creatures/Mind';
import type { Beast, Place, Species } from './Beast';

type Table<T> = Partial<Record<Species, T>>;
export const NAME: Record<Species, string> = { lion: 'lion', lioness: 'lioness', gazelle: 'gazelle', hyena: 'hyena', bat: 'bat', trex: 'T-Rex', velociraptor: 'raptor', pteranodon: 'Pteranodon', mosasaurus: 'mosasaur', hadrosaur: 'Edmontosaurus', triceratops: 'Triceratops', xiphactinus: 'Xiphactinus', custom: 'stranger' };
const PLURAL: Table<string> = { gazelle: 'Gazelles', hadrosaur: 'Edmontosaurus herd', xiphactinus: 'Xiphactinus shoal', hyena: 'Hyenas', velociraptor: 'Raptors' };
const Cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** How close each hunter gets, walking upright, before each kind of prey runs. */
const FEAR: Table<Table<number>> = { gazelle: { lion: 17, lioness: 13, hyena: 14 }, hadrosaur: { trex: 27, velociraptor: 14 }, xiphactinus: { mosasaurus: 17 }, velociraptor: { trex: 15 }, hyena: { lion: 7 } };
const DIET: Table<Species[]> = { lioness: ['gazelle'], lion: ['gazelle'], hyena: ['gazelle'], trex: ['hadrosaur'], velociraptor: ['hadrosaur'], mosasaurus: ['xiphactinus'] };
/** How dangerous an engineered stranger must look before this animal gives way. Below it, the brave come to see it off. */
const BOLD: Table<number> = { gazelle: 26, hadrosaur: 46, xiphactinus: 34, hyena: 56, velociraptor: 60, lioness: 74, trex: 93, triceratops: 88 };
/** What a hit costs the player, as a share of stamina. */
const HURT: Table<number> = { hyena: 0.10, lioness: 0.14, triceratops: 0.28, trex: 0.3, velociraptor: 0.12, mosasaurus: 0.25, hadrosaur: 0.12 };
/** Animals that answer a wound with a charge. */
const STANDS: Table<string> = { triceratops: 'Triceratops lowering its horns', hyena: 'Hyenas turning on you', trex: 'Rival T-Rex turning to fight', lioness: 'Lioness striking back', velociraptor: 'Raptors regrouping' };
const PACKS: Table<Species> = { lioness: 'lion', velociraptor: 'velociraptor', hyena: 'hyena' };
/** Animals a hunter will not share the ground with, however hungry it is. */
const MENACE: Table<Species[]> = { velociraptor: ['trex'], hyena: ['lion', 'lioness'], hadrosaur: ['trex'], xiphactinus: ['mosasaurus'] };
/** Which column of the story a line belongs in. */
const tagOf = (t: string, k: WildEvent['kind']): FeedTag => (/^triceratops/i.test(t) ? 'Herd' : /pride|lioness|hyenas (driven|turning)/i.test(t) ? 'Pride' : /raptor|\bpack\b/i.test(t) ? 'Pack' : /gazelles|herd|triceratops|shoal/i.test(t) ? 'Herd' : tagFor(k));
const EARSHOT = 95;

export interface EcoHooks { struck(v: Beast, caught: boolean): void; hurt(by: Beast, cost: number, routed: boolean): void; dust(at: Vector3, size: number, wet: boolean): void; roar(b: Beast): void; pride(): void; pack(): void }
const D = new Vector3(), M = new Vector3(), Q = new Vector3(), W = new Vector3();

/** Who eats, fears, follows and defends whom on land and in the old seas. It sets intentions; the bodies move themselves. */
export class EraEcology {
  guard: Guard<Beast> = OPEN; /** What levels are worth: times what the player's blows do, and times what one from this animal does to the player. */ edge: { might(a: Beast): number; tough(by: Beast): number } = { might: () => 1, tough: () => 1 }; event: WildEvent | null = null; readonly log: string[] = []; readonly seen = new Set<string>(); hunts = { started: 0, caught: 0, escaped: 0 }; strikes = 0; hits = 0; /** Prey the player has eaten. */ eaten = 0; onSay = (_: WildEvent) => {}; onHunt = (_: boolean) => {}; onAte = (_: number) => {};
  /* For the learned AI, which sets these while it is on. */ /** Takes charge of one animal for a step. @returns whether it has. */ lead: ((b: Beast, dt: number) => boolean) | null = null; /** In a chase: should this one hang back and let the others have their turn? */ waits: (b: Beast, v: Beast) => boolean = () => false;
  private R: Rng; private now = 0; private tick = 0; private gap = 9; private raid = 26; private player: Beast | null = null; private readonly told = new Map<string, number>(); private readonly hit = new Set<Beast>();
  constructor(readonly beasts: Beast[], readonly env: Place, private seed: number, private on: EcoHooks) { this.R = rng(seed ^ 0x11fe); }
  reset() { this.R = rng(this.seed ^ 0x11fe); this.event = null; this.log.length = 0; this.seen.clear(); this.told.clear(); this.hit.clear(); this.now = this.tick = 0; this.gap = 9; this.raid = 26; this.hunts = { started: 0, caught: 0, escaped: 0 }; this.strikes = this.hits = this.eaten = 0; for (const b of this.beasts) { b.wits.rest(this.idle(b)); b.wits.hunger = 6 + this.R() * 26; b.away = 0; b.vigor = 1; } }

  say(text: string, kind: WildEvent['kind'], at: Vector3 | null, hold = false, tag: FeedTag = tagOf(text, kind)) { if (at && this.player && at.distanceTo(this.player.pos) > EARSHOT) return; if (tag !== 'Feed' && this.now - (this.told.get(text) ?? -99) < 7) return; const e = { text, kind, tag, age: 0, hold }; this.onSay(e); this.told.set(text, this.now); if (this.event && tag !== 'Feed' && this.event.age < 2 && (this.event.tag === 'Feed' || (this.event.kind === 'defense' && kind !== 'defense'))) return; this.event = e; this.log.push(text); if (this.log.length > 24) this.log.shift(); }
  private over(got: boolean, at: Vector3) { if (got) this.hunts.caught++; else this.hunts.escaped++; if (this.player && at.distanceTo(this.player.pos) < EARSHOT) this.onHunt(got); }
  /** The player has fed: strength back at once. */
  ate(b: Beast, n = 1) { this.eaten += n; b.vigor = Math.min(1, b.vigor + 0.4); b.burst.wait = 0; this.onAte(n); }
  private be(b: Beast, s: AIState) { if (b.wits.become(s)) this.seen.add(`${b.species}:${s}`); }
  private idle(b: Beast): AIState { return b.species === 'gazelle' || b.species === 'hadrosaur' || b.species === 'triceratops' ? 'foraging' : b.species === 'xiphactinus' ? 'schooling' : 'cruising'; }
  private calm(b: Beast) { b.low = false; b.wits.rest(this.idle(b)); }
  handover(from: Beast | null, to: Beast) { if (from) { this.calm(from); from.home.copy(from.pos); } this.calm(to); to.vigor = 1; this.hit.clear(); for (const b of this.beasts) if (b.wits.foe === from || b.wits.foe === to || b.wits.prey === to) this.calm(b); }
  private kin(a: Beast, b: Beast) { const f = (s: Species) => PACKS[s] ?? s; return f(a.species) === f(b.species) && a.species !== 'trex' && a.species !== 'mosasaurus'; }

  step(dt: number, player: Beast | null) {
    this.player = player; this.now += dt; this.tick++; this.gap -= dt; if (this.event) { this.event.age += dt; if (this.event.age > 4.5) this.event = null; }
    for (const b of this.beasts) {
      const w = b.wits; w.t += dt; w.hunger -= dt; w.wound -= dt; if (b.away > 0) { b.away -= dt; if (b.away <= 0 || b === player) this.comeBack(b); continue; } if (b === player) { this.strikeFrom(b); continue; } if (b.stun > 0 || this.lead?.(b, dt)) continue;
      switch (w.state) { case 'fleeing': case 'scattering': this.run(b, dt); break; case 'stalking': case 'hunting': this.hunt(b); break; case 'defending': case 'counter-attacking': this.fight(b, dt); break;
        default: if ((this.tick + b.id) % 8 === 0) this.look(b); if (w.state === this.idle(b)) { this.follow(b); if (w.hunger < 0 && this.gap < 0 && this.R() < dt * 0.4) this.choose(b); } }
    }
    this.raid -= dt; if (this.raid < 0) { this.raid = 42 + this.R() * 26; this.challenge(); }
  }
  comeBack(b: Beast) { b.away = 0; b.vigor = 1; if (b !== this.player) { const a = this.R() * 6.283; b.place(b.home.x + Math.cos(a) * b.orbit, b.depth, b.home.z + Math.sin(a) * b.orbit, a, this.env); this.calm(b); } }

  // ------------------------------------------------------------ packs and herds
  private leader(b: Beast): Beast | null { const k = PACKS[b.species]; if (!k) return null; if (this.player?.species === k) return this.player; return this.beasts.find((o) => o.species === k && o !== b && o.away <= 0) ?? null; }
  /** Keep a loose place near whoever leads. */
  private follow(b: Beast) {
    const L = this.leader(b), w = b.wits; if (!L || (L !== this.player && L.id > b.id)) { w.urge = false; return; } if (L.species === 'hyena' && L !== this.player) { w.urge = false; b.home.copy(L.home); return; }
    const s = Math.sin(L.yaw), k = Math.cos(L.yaw), S = b.slot, x = L.pos.x + k * S.x + s * S.z, z = L.pos.z - s * S.x + k * S.z, d = Math.hypot(x - b.pos.x, z - b.pos.z); w.urge = true; w.goal.set(x, 0, z); w.go = d < 1.6 ? 0 : clamp(0.35 + d * 0.12, 0, 1); w.pace = clamp((d - 5) / 9, 0, 1); b.low = L.low && L === this.player && d < 14; b.home.copy(L.pos);
  }
  /** The leader has called: everyone drops what they are doing. @returns how many answered. */
  rally(by: Beast, reach: number) {
    let n = 0; const quarry = this.nearest(by, (o) => !this.kin(o, by) && !!(DIET[by.species] ?? DIET[by.species === 'lion' ? 'lioness' : by.species])?.includes(o.species), 60), rival = this.nearest(by, (o) => o.species === 'hyena', 45);
    for (const b of this.beasts) { if (b === by || b.away > 0 || !this.kin(b, by) || b.pos.distanceTo(by.pos) > reach) continue; n++; b.act = Math.max(b.act, 0.7); b.glow = Math.max(b.glow, 0.25); b.vigor = 1; const w = b.wits; if (rival && by.species === 'lion') { w.foe = rival; w.left = 12; w.wound = 0; this.be(b, 'defending'); } else if (quarry && by.species === 'velociraptor') { w.prey = quarry; w.wound = 0; this.be(b, 'hunting'); this.hunts.started++; } else { this.calm(b); this.follow(b); } } return n;
  }
  /** Something low is moving in the grass: those near enough to feel it, and too far to be sure, stop and stare. @returns how many. */
  uneasy(by: Beast, reach: number) { let n = 0; for (const b of this.beasts) { const fear = FEAR[b.species]?.[by.species] ?? 0; if (!fear || b === by || b.away > 0 || b.wits.urge || b.pos.distanceTo(by.pos) > reach) continue; if (b.alert <= 0) n++; b.alert = Math.max(b.alert, 0.5 + 0.12 * (b.id % 6)); } return n; }
  /** Anything that fears a voice like that leaves. @returns how many fled. */
  startle(by: Beast, reach: number) {
    let n = 0; const herds = new Set<Species>(); for (const b of this.beasts) { if (b === by || b.away > 0 || this.kin(b, by) || b.flyer || b.pos.distanceTo(by.pos) > reach) continue; if (b.species === 'triceratops' || b.species === 'trex' || (by.species === 'custom' && CUSTOM.threat < (BOLD[b.species] ?? 50) - 22)) { if (b.pos.distanceTo(by.pos) < 60) { b.wits.foe = by; b.wits.left = 5; b.wits.wound = 9; this.be(b, 'defending'); b.act = 1; if (b.species === 'trex') { this.say('A rival T-Rex roars back', 'defense', b.pos); this.on.roar(b); } } continue; } this.bolt(b, by, 4.5 + this.R() * 2.5); herds.add(b.species); n++; }
    const h = [...herds][0]; if (h) this.say(h === 'hyena' ? 'Hyenas scattered by the roar' : `${PLURAL[h] ?? Cap(NAME[h])} bolt from the roar`, 'escape', null); return n;
  }
  /** Hyenas try the pride now and then; raptors try a lone herd. The home side does not give way. */
  challenge() {
    const pride = this.beasts.filter((b) => b.species === 'lioness' && b.away <= 0 && b !== this.player), clan = this.beasts.filter((b) => b.species === 'hyena' && b.away <= 0 && b !== this.player && b.wits.state === 'cruising'); if (!pride.length || clan.length < 2) { this.herdStand(); return false; }
    const t = this.player?.species === 'lion' ? this.player : pride[0]; for (const h of clan) { h.wits.foe = t; h.wits.left = 22; h.wits.wound = 2; this.be(h, 'defending'); } for (const l of pride) { l.wits.foe = clan[l.id % clan.length]; l.wits.left = 20; l.wits.wound = 1 + this.R(); this.be(l, 'defending'); } this.say('Pride defending its ground from hyenas!', 'defense', t.pos); this.on.pride(); return true;
  }
  private herdStand() { const t = this.beasts.find((b) => b.species === 'triceratops' && b.away <= 0 && b !== this.player), r = t && this.nearest(t, (o) => (o.species === 'velociraptor' || o.species === 'trex') && o !== this.player, 45); if (t && r) { t.wits.foe = r; t.wits.left = 8; t.wits.wound = 1; this.be(t, 'defending'); this.say(`Triceratops facing down a ${NAME[r.species]}`, 'defense', t.pos); } }
  nearest(b: Beast, ok: (o: Beast) => boolean, far: number) { let best: Beast | null = null, d = far; for (const o of this.beasts) { if (o === b || o.away > 0 || !ok(o)) continue; const q = o.pos.distanceTo(b.pos); if (q < d) { d = q; best = o; } } return best; }

  // ------------------------------------------------------------ fear
  /** How near this hunter can come before that animal minds. Low and slow halves it; a sprint gives everything away. */
  private wary(b: Beast, p: Beast) {
    const mine = p === this.player; let r = FEAR[b.species]?.[p.species] ?? 0; if (p.species === 'custom') r = CUSTOM.threat > (BOLD[b.species] ?? 999) ? 7 + CUSTOM.threat * 0.17 : 0; if (!r) return 0; if (!mine) return p.wits.state === 'hunting' && p.wits.prey?.species === b.species ? r * 0.8 : 0; return r * (p.crouch > 0.5 ? 0.36 : p.burst.active || p.biting > 0 ? 1.7 : 1 + 0.6 * p.gallop);
  }
  private look(b: Beast) {
    for (const p of this.beasts) { if (p === b || p.away > 0 || this.kin(p, b)) continue; const r = this.wary(b, p); if (r && p.pos.distanceTo(b.pos) < r) { this.bolt(b, p, 4 + this.R() * 2); return; } }
    const p = this.player; if (p?.species === 'custom' && CUSTOM.predator && !b.wits.foe && b.wits.wound < 0 && (b.species === 'hyena' || b.species === 'velociraptor' || b.species === 'lioness' || b.species === 'trex' || b.species === 'triceratops') && p.pos.distanceTo(b.pos) < 13 + b.size * 1.3 && CUSTOM.threat <= BOLD[b.species]!) { b.wits.foe = p; b.wits.left = 9; b.wits.wound = CUSTOM.threat > BOLD[b.species]! - 16 ? 30 : 2.2; this.be(b, 'defending'); this.say(b.wits.wound > 9 ? `${Cap(NAME[b.species])} sizing you up` : `${PLURAL[b.species] ?? Cap(NAME[b.species])} challenging the stranger`, 'defense', b.pos); }
  }
  bolt(b: Beast, foe: Beast, sec: number, tell = true) {
    if (b === this.player || b.flyer) return; const w = b.wits, fresh = w.state !== 'fleeing' && w.state !== 'scattering'; w.rest(); this.be(b, 'fleeing'); w.foe = foe; w.left = sec; w.urge = true; w.pace = 1; b.low = false; if (!fresh) return; b.burst.ask();
    if (b.species === 'gazelle' || b.species === 'hadrosaur' || b.species === 'xiphactinus') for (const o of this.beasts) if (o.species === b.species && o !== b && o.away <= 0 && o.wits.state !== 'fleeing' && o.pos.distanceTo(b.pos) < 16 + b.size) this.bolt(o, foe, sec * (0.8 + this.R() * 0.4), false);
    if (tell) this.say(`${PLURAL[b.species] ?? Cap(NAME[b.species])} fleeing the ${foe === this.player && foe.species === 'custom' ? 'newcomer' : NAME[foe.species]}`, 'escape', b.pos);
  }
  private run(b: Beast, dt: number) {
    const w = b.wits, f = w.foe; w.left -= dt; if (!f || w.left < 0 || f.pos.distanceTo(b.pos) > 48 + f.size) { b.home.lerp(b.pos, 0.3); this.calm(b); w.wound = 3; return; } D.copy(b.pos).sub(f.pos).setY(0); if (D.lengthSq() < 0.01) D.set(1, 0, 0); D.normalize(); const zig = Math.sin(w.t * (b.size < 2 ? 3.4 : 1.1) + b.id * 2) * (b.size < 2 ? 0.55 : 0.25), cx = -b.pos.x, cz = -58 - b.pos.z, out = clamp((Math.hypot(cx, cz) - 90) / 60, 0, 1), l = Math.hypot(cx, cz) + 0.1;
    w.goal.set(b.pos.x + (D.x - D.z * zig) * 14 + (cx / l) * out * 18, b.m.gait === 'swim' ? clamp(b.pos.y + D.y * 4, -18, -2) : 0, b.pos.z + (D.z + D.x * zig) * 14 + (cz / l) * out * 18); w.urge = true; w.pace = 1; w.go = 1; if (b.m.hop && b.grounded && this.R() < dt * 0.9) { b.grounded = false; b.vy = b.m.hop; b.aloft = 0; } if (b.burst.ready && f.pos.distanceTo(b.pos) < 6 + f.size * 0.6 && this.R() < dt * 2) b.burst.ask();
  }

  // ------------------------------------------------------------ hunting
  provoke(s: Species) { const b = this.beasts.find((k) => k.species === s && k !== this.player && k.away <= 0 && DIET[s]); if (!b) return false; return this.choose(b, 400); }
  private choose(b: Beast, sense = 70) {
    const d = DIET[b.species], w = b.wits; if (!d || b.yours || this.beasts.filter((o) => o.wits.state === 'hunting' || o.wits.state === 'stalking').length > 2) return false; const v = this.straggler(b, d, sense); if (!v || this.outmatched(b)) { w.hunger = 9; return false; }
    w.prey = v; this.be(b, 'stalking'); this.hunts.started++; this.gap = 14 + this.R() * 12; this.say(`${Cap(NAME[b.species])} stalking ${v.species === 'gazelle' ? 'a gazelle' : NAME[v.species]}`, 'hunt', b.pos); if (PACKS[b.species]) for (const o of this.beasts) if (o !== b && o.species === b.species && o !== this.player && o.away <= 0 && o.pos.distanceTo(b.pos) < 30 && o.wits.state === 'cruising') { o.wits.prey = v; this.be(o, 'stalking'); } const n = this.party(b).length; if (n > 1) this.say(b.species === 'velociraptor' ? `Raptors circling the ${PLURAL[v.species] ?? NAME[v.species]}` : `${n} ${b.species === 'hyena' ? 'hyenas' : 'lionesses'} fanning out around a ${NAME[v.species]}`, 'hunt', b.pos); return true;
  }
  /** Not the closest but the easiest: near enough, tired or hurt, and furthest from its own kind. */
  private straggler(b: Beast, d: Species[], sense: number) {
    let best: Beast | null = null, bs = 1e9; for (const o of this.beasts) { if (o === this.player || o.away > 0 || !d.includes(o.species)) continue; const q = o.pos.distanceTo(b.pos); if (q > sense) continue; let lone = 14; for (const k of this.beasts) if (k !== o && k.away <= 0 && k.species === o.species) lone = Math.min(lone, k.pos.distanceTo(o.pos)); const s = q - lone * 1.6 - (1 - o.vigor) * 24; if (s < bs) { bs = s; best = o; } } return best;
  }
  /** Everyone working the same animal, in a fixed order: the first one drives, the rest go round. */
  private party(b: Beast) { return this.beasts.filter((o) => o.species === b.species && o !== this.player && o.away <= 0 && o.wits.prey === b.wits.prey && (o.wits.state === 'stalking' || o.wits.state === 'hunting')); }
  /** Something here that this one would rather not meet, with more weight behind it than its own side can bring? */
  private outmatched(b: Beast): Beast | null {
    const bad = MENACE[b.species]; if (!bad || (this.player && this.kin(b, this.player) && this.player.pos.distanceTo(b.pos) < 60)) return null; const foe = this.nearest(b, (o) => bad.includes(o.species), 13 + b.size); if (!foe) return null; let us = 0, them = 0; for (const o of this.beasts) { if (o.away > 0 || o.pos.distanceTo(b.pos) > 26) continue; if (o.species === b.species) us += o.size * o.vigor; else if (bad.includes(o.species)) them += o.size * o.vigor; } return them > us * 0.8 ? foe : null;
  }
  private hunt(b: Beast) {
    const w = b.wits, v = w.prey, chase = w.state === 'hunting'; if (!v || v.away > 0 || w.t > (chase ? 13 : 20)) { if (chase && v && v.away <= 0) { this.over(false, b.pos); this.say(`${Cap(NAME[v.species])} outran the ${NAME[b.species]}`, 'escape', b.pos); } this.sated(b); return; }
    if ((this.tick + b.id) % 14 === 0) { const f = this.outmatched(b); if (f) { this.over(false, b.pos); this.say(`${PLURAL[b.species] ?? Cap(NAME[b.species])} broke off as the ${NAME[f.species]} closed in`, 'escape', b.pos); for (const o of this.party(b)) { this.sated(o); this.bolt(o, f, 4, false); } return; } }
    const team = PACKS[b.species] ? this.party(b) : [b], lead = team[0], d = v.pos.distanceTo(b.pos), fan = team.length > 1 ? (team.indexOf(b) % 3) - 1 : 0, ahead = clamp(d / 14, 0, 1.2); D.copy(v.pos).sub(b.pos).normalize(); w.urge = true; w.go = 1; w.goal.copy(v.pos).addScaledVector(v.vel, ahead); w.goal.x += -D.z * fan * Math.min(9, d * 0.4); w.goal.z += D.x * fan * Math.min(9, d * 0.4);
    if (!chase && team.length > 1 && v.wits.state !== 'fleeing') { // the others go wide and settle on the far side first; only then does the driver show itself
      const i = team.indexOf(b), r = 10.5 + b.size + v.size * 0.5, out = Math.atan2(lead.pos.z - v.pos.z, lead.pos.x - v.pos.x), an = out + (i ? (i % 2 ? 1 : -1) * (1.25 + 0.55 * Math.floor((i + 1) / 2)) : 0), far = (o: Beast) => o.pos.distanceTo(v.pos) > r + 5, ready = w.t > 13 || !team.some((o) => o !== lead && far(o));
      if (i || !ready) { w.goal.set(v.pos.x + Math.cos(an) * r, 0, v.pos.z + Math.sin(an) * r); const g = Math.hypot(w.goal.x - b.pos.x, w.goal.z - b.pos.z); w.pace = g > 12 ? 0.62 : 0; w.go = g < 1.2 ? 0 : 1; b.low = d < 34; if (d < 5 + b.size) { this.be(b, 'hunting'); this.bolt(v, b, 7, false); } return; }
    }
    if (!chase) { w.pace = d > 34 ? 0.6 : 0; b.low = d < 34; if (d < 10 + b.size * 1.3 || v.wits.state === 'fleeing') { this.be(b, 'hunting'); b.low = false; this.say(`${Cap(PLURAL[b.species] ?? NAME[b.species])} hunting ${v.species === 'gazelle' ? 'gazelle' : NAME[v.species]}`, 'hunt', b.pos); this.bolt(v, b, 7, false); } return; }
    if (this.waits(b, v)) { const an = Math.atan2(b.pos.z - v.pos.z, b.pos.x - v.pos.x) + 0.5, r = 6 + v.size * 0.5; w.goal.set(v.pos.x + Math.cos(an) * r, 0, v.pos.z + Math.sin(an) * r); w.pace = d > r + 6 ? 1 : 0.55; b.low = false; return; }
    w.pace = 1; b.low = false; if (d < 5 + b.size * 0.9 && b.facing(v.pos) > 0.7 && w.wound < 0) { w.wound = 1.3; if (b.m.hop) b.pounce(v); else { b.burst.ask(); b.bite = 1; } }
    if (this.touches(b, v, 0.5)) { const small = v.size < b.size * 0.75; if (small && this.R() < 0.6) { this.take(v, b, false); this.sated(b); return; } if (!small && w.wound < 0.9) { w.wound = 1.6; this.wound(b, v, 1); if (v.vigor <= 0.05) { this.take(v, b, false); this.sated(b); return; } } else if (small) { this.over(false, b.pos); this.say(`${Cap(NAME[v.species])} slipped away from the ${NAME[b.species]}`, 'escape', b.pos); this.sated(b); } }
  }
  private sated(b: Beast) { this.calm(b); b.wits.hunger = 34 + this.R() * 40; }
  /** Fed on. Another of its kind walks in at home a while later. */
  private take(v: Beast, by: Beast, mine: boolean) { this.on.dust(v.pos, v.size, v.m.gait === 'swim'); v.away = 13 + this.R() * 8; v.wits.rest(this.idle(v)); this.over(true, v.pos); if (mine) this.ate(by); const n = v.species === 'gazelle' ? 'a gazelle' : v.species === 'hyena' ? 'a hyena' : `the ${NAME[v.species]}`; this.say(mine ? `You brought down ${n}` : `${Cap(NAME[by.species])} brought down ${n}`, 'strike', mine ? null : v.pos, false, mine ? 'Feed' : undefined); }

  // ------------------------------------------------------------ fighting
  touches(a: Beast, v: Beast, extra: number) { a.mouth(M); v.forward(W); const half = v.size * 0.38, t = clamp(Q.copy(M).sub(v.pos).dot(W), -half, half); Q.copy(v.pos).addScaledVector(W, t); const dy = Math.max(0, Math.abs(M.y - Q.y) - Math.max(v.m.stand, a.m.stand)); return Math.hypot(M.x - Q.x, M.z - Q.z) + dy < v.m.radius + a.m.radius * 0.8 + 0.3 + extra; }
  private wound(a: Beast, v: Beast, power: number) { const k = clamp(Math.sqrt(a.size / v.size), 0.4, 2), dir = a.forward(D).setY(0).normalize().clone(); v.vigor = Math.max(0, v.vigor - 0.36 * k * power); v.jolt.addScaledVector(dir, 5.5 * k * power); v.stun = Math.max(v.stun, 0.3); a.bite = 1; this.on.dust(M.copy(a.mouth(M)), clamp(v.size * 0.35, 0.5, 3), v.m.gait === 'swim'); return dir; }
  aim(a: Beast) { let best: Beast | null = null, bs = 0.3; for (const v of this.beasts) { if (v === a || v.away > 0 || this.kin(a, v) || (v.flyer && !a.flyer)) continue; const d = v.pos.distanceTo(a.pos), far = 6.5 + a.size * 1.1 + v.size * 0.5; if (d > far) continue; const s = a.facing(v.pos) * (1.35 - d / far); if (s > bs) { bs = s; best = v; } } return best; }
  private strikeFrom(a: Beast) {
    if (a.biting <= 0 && a.carry <= 0) { if (this.hit.size) this.hit.clear(); return; } if (a.species === 'bat') return;
    for (const v of this.beasts) { if (v === a || v.away > 0 || this.hit.has(v) || this.kin(a, v) || (a.species === 'custom' && !CUSTOM.predator && v.size > a.size * 0.6) || !this.touches(a, v, a.biting > 0 ? 0.7 : 0.25)) continue; this.hit.add(v); this.strikes++; const venom = a.species === 'custom' && a.act > 0.35, caught = v.size < a.size * 0.75 && (v.species === 'gazelle' || v.species === 'xiphactinus' || v.species === 'hyena') && a.biting > 0;
      this.wound(a, v, (a.biting > 0 ? 1 : 0.65) * (venom ? 1.7 : 1) * this.edge.might(a)); if (venom) v.stun = 1.4; if (caught || v.vigor <= 0.05) { this.guard.struck(v, a); this.take(v, a, true); this.on.struck(v, true); } else { this.on.struck(v, false); this.guard.struck(v, a); this.react(v, a); } if (a.species === 'velociraptor' || a.species === 'lion') this.gang(a, v); }
  }
  /** The pack goes for whatever its leader has hit. */
  private gang(a: Beast, v: Beast) { let n = 0; if (v.away <= 0) for (const b of this.beasts) if (b !== a && this.kin(a, b) && b.away <= 0 && b.pos.distanceTo(a.pos) < 45) { b.wits.prey = v; b.wits.wound = 0; this.be(b, 'hunting'); n++; } if (n && a.species === 'velociraptor') { this.say(`Pack hunting the ${NAME[v.species]} together`, 'hunt', null); this.on.pack(); } }
  private react(v: Beast, foe: Beast) { const text = STANDS[v.species]; if (!text) { this.bolt(v, foe, 6); return; } for (const o of this.beasts) if ((o === v || (this.kin(o, v) && o.pos.distanceTo(v.pos) < 26)) && o !== foe && o.away <= 0) { o.wits.rest(); o.wits.foe = foe; o.wits.left = 11; o.wits.wound = 0.4 + this.R(); this.be(o, 'defending'); } this.say(text, 'defense', null); if (v.species === 'triceratops') for (const o of this.beasts) if (o.species === 'hadrosaur' && o.pos.distanceTo(foe.pos) < 40) this.bolt(o, foe, 6, false); }
  embattled(b: Beast) { return this.beasts.some((k) => k.wits.foe === b && (k.wits.state === 'defending' || k.wits.state === 'counter-attacking') && k.pos.distanceTo(b.pos) < 30 + k.size); }
  private fight(b: Beast, dt: number) {
    const w = b.wits, f = w.foe; w.left -= dt; if (!f || f.away > 0 || w.left < 0 || f.pos.distanceTo(b.pos) > 70) { if (b.species === 'hyena' && f && w.left < 0) this.bolt(b, f, 5, false); else this.calm(b); w.wound = 8; return; } if (b.species === 'hyena' && w.left < 14 && (this.tick + b.id) % 20 === 0 && this.outmatched(b)) { for (const o of this.beasts) if (o.species === 'hyena' && o !== this.player && o.away <= 0 && o.pos.distanceTo(b.pos) < 40) this.bolt(o, f, 7, false); this.say('Lionesses drove off the hyenas', 'defense', b.pos); return; } const d = f.pos.distanceTo(b.pos), charge = w.state === 'counter-attacking'; w.urge = true; b.low = false;
    if (!charge) { const an = b.id * 2.1 + w.t * 0.35, r = 3.4 + b.size * 0.9 + f.size * 0.4; w.goal.set(f.pos.x + Math.cos(an) * r, clamp(f.pos.y, -18, 40), f.pos.z + Math.sin(an) * r); const g = Math.hypot(w.goal.x - b.pos.x, w.goal.z - b.pos.z); w.pace = clamp((g - 4) / 8, 0, 1); w.go = g < 1 ? 0 : 1; if (g < 2) { w.goal.copy(f.pos); w.go = 0.15; } if (w.wound <= 0 && d < 26 + b.size) this.be(b, 'counter-attacking'); return; }
    if (this.guard.coil(b, f, dt)) { w.goal.copy(f.pos); w.pace = 0; w.go = 0.12; w.t = 0; b.low = b.m.gait === 'ground'; b.bite = Math.max(b.bite, 0.5); b.speed *= Math.exp(-3 * dt); return; } w.goal.copy(f.pos).addScaledVector(f.vel, clamp(d / 18, 0, 0.5)); w.pace = 1; w.go = 1; if (d < 7 + b.size && b.facing(f.pos) > 0.75 && b.burst.ready) { b.burst.ask(); b.bite = 1; } if (w.t > 5) { this.be(b, 'defending'); w.wound = 1.2; }
    if (this.touches(b, f, 0.35)) { if (this.guard.spared(b, f)) { this.be(b, 'defending'); w.wound = 1.8; return; } const dir = this.wound(b, f, 0.55); this.be(b, 'defending'); w.wound = 1.8 + this.R(); b.jolt.addScaledVector(dir, -4); if (f === this.player) { this.hits++; const armor = f.species === 'custom' ? CUSTOM.threat / 220 : 0, cost = (HURT[b.species] ?? 0.1) * (1 - armor) * this.edge.tough(b); f.vigor = Math.max(0, Math.min(1, f.vigor + 0.36 * 0.55 * clamp(Math.sqrt(b.size / f.size), 0.4, 2)) - cost); const routed = f.vigor <= 0.03; if (routed) { f.stun = 1; f.vigor = 0.4; for (const k of this.beasts) if (k.wits.foe === f) this.calm(k); } this.on.hurt(b, cost, routed); this.guard.downed(b, routed); } else { this.guard.struck(f, b); if (f.species === 'hyena') { this.bolt(f, b, 7, false); this.say('Hyenas driven off by the pride', 'defense', f.pos); } else if (this.R() < 0.5) this.bolt(f, b, 5); } }
  }
}
