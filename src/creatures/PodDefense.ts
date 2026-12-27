import { Vector3 } from 'three';
import { clamp } from '../core/math';
import type { Creature } from './Creature';
import type { Ecosystem } from './Ecosystem';

const C = new Vector3(), D = new Vector3(), P = new Vector3();
/** Seconds a pod stays angry, how far away is far enough, and how long it only shows its teeth to someone who has merely come too close. */
const PATIENCE = 24, FAR = 58, CALL_EVERY = 3.4, NOTICE = 3.6;

/**
 * A family under threat. One call brings every adult in. The matriarch puts herself between the calf and the trouble; her escorts cut
 * the attacker off from both sides and take turns to ram, always leaving it a way out to sea. A trespasser is shown the ring first and
 * hit only if it stays; anyone who has bitten gets no warning. It ends when the attacker leaves or is beaten.
 */
export class PodDefense {
  foe: Creature | null = null; calf: Creature | null = null; /** Seconds since the first call. */ t = 0; /** Posturing: flanking and blocking, not yet ramming. */ warning = false; /** Nobody has been bitten: the pod only wants it gone. */ private mild = false; private quiet = 0; private call = 0; private members: Creature[] = [];
  constructor(private eco: Ecosystem) {}
  get active() { return !!this.foe; }
  get adults() { return this.members.filter((c) => !c.isCalf && !c.player); }
  /** The mother of the calf, while she is not the player. */
  get matriarch() { return this.members.find((c) => !c.isCalf && !c.pod && !c.player) ?? null; }
  has(c: Creature) { return this.members.includes(c); }

  /** `warn`: nobody has been hurt, someone is just too close. */
  rally(victim: Creature, foe: Creature, warn = false) {
    const first = !this.active, fresh = first || (this.warning && !warn); if (!first && warn) return; this.quiet = 0; if (first) {
      this.eco.ring.stop(); this.members = this.eco.home.creatures.filter((c) => c.podId === victim.podId && !c.player); this.t = 0; this.adults.forEach((c) => { c.mind.rest(); this.eco.setState(c, 'defending'); c.act = 1; c.glow = Math.max(c.glow, 0.12); });
    }
    if (fresh) { this.call = CALL_EVERY; this.warning = this.mild = warn; this.adults.forEach((c, i) => (c.mind.wound = (warn ? NOTICE : 0.45) + i * 0.75)); }
    this.foe = foe; this.calf = this.members.find((c) => c.isCalf) ?? null; if (this.calf) { this.eco.setState(this.calf, 'fleeing'); if (victim === this.calf || first) this.calf.burst.ask(); } for (const c of this.members) c.mind.foe = foe;
    if (fresh) { this.eco.home.alarmRing(victim.pos, !warn); this.eco.on.alarm(victim.pos, !warn); }
    const who = this.eco.nameOf(foe); this.eco.say(warn ? `Orca pod flanking the ${who}` : this.calf ? 'Orca pod defending calf!' : 'Orca pod closing ranks!', 'defense', foe.player ? null : victim.pos, foe.player, 'Pod');
  }
  stop(why?: string) { const on = this.active, at = this.calf?.pos.clone() ?? null; for (const c of this.members) c.mind.rest(); this.foe = this.calf = null; this.members = []; this.t = 0; this.warning = false; if (this.eco.event?.hold) this.eco.event = null; if (on) this.eco.settled(); if (on && why) this.eco.say(why, 'defense', at, false, 'Pod'); }

  step(dt: number, player: Creature | null) {
    const f = this.foe; if (!f) return; this.t += dt; this.quiet += dt; const adults = this.adults, calf = this.calf, mine = f === player;
    if (!adults.length || f.away > 0) { this.stop(); return; }
    C.set(0, 0, 0); for (const c of adults) C.addScaledVector(c.pos, 1 / adults.length); const gone = f.pos.distanceTo(calf?.pos ?? C), far = !mine ? 30 : this.warning ? 24 : this.mild ? 34 : FAR;
    if (this.quiet > PATIENCE || (this.t > (mine && !this.warning ? 4 : 1.5) && gone > far)) { this.stop(mine ? (this.warning ? 'The pod lets you pass' : 'The pod lets you go') : `Orca pod drove off the ${this.eco.nameOf(f)}`); return; }
    this.call -= dt; if (this.call < 0) { this.call = CALL_EVERY + (this.t % 1.7); this.eco.home.alarmRing(adults[0].pos, false); this.eco.on.alarm(adults[0].pos, false); adults[0].act = 1; }

    // She stays with the calf. Everyone else works the attacker from both sides at once, one or two going in while the rest hold their place.
    const mother = calf && adults.length > 1 ? this.matriarch : null, escorts = adults.filter((c) => c !== mother), charging = escorts.filter((c) => c.mind.state === 'counter-attacking').length, most = Math.max(1, escorts.length - (escorts.length > 2 ? 1 : 0)), from = calf ? Math.atan2(calf.pos.z - f.pos.z, calf.pos.x - f.pos.x) : 0; let free = most - charging;
    if (mother && !mother.air) this.shield(mother, calf!, f, dt);
    escorts.forEach((c, i) => {
      if (c.air) return; if (c.mind.state === 'counter-attacking') { if (this.eco.charge(c, f, dt) && this.warning) { this.warning = false; this.eco.say(`Orca pod driving the ${this.eco.nameOf(f)} from the calf`, 'defense', mine ? null : f.pos, mine, 'Pod'); } return; }
      const side = i % 2 ? -1 : 1, wide = 1.15 + Math.floor(i / 2) * 0.5; this.eco.setState(c, 'defending'); this.eco.flank(c, f, from + side * wide + Math.sin(this.t * 0.7 + i) * 0.3, 5.5 + c.size * 0.5); if (c.mind.wound <= 0 && free > 0) { free--; this.eco.setState(c, 'counter-attacking'); }
    });
    for (const c of adults) this.eco.solid(c, f);
    if (calf) this.shelter(calf, f, mother ?? adults.reduce((a, b) => (b.pos.distanceTo(calf.pos) + (b.mind.state === 'counter-attacking' ? 9 : 0) < a.pos.distanceTo(calf.pos) + (a.mind.state === 'counter-attacking' ? 9 : 0) ? b : a)));
  }
  /** Her body between the two of them; she strikes only at something about to reach the calf. */
  private shield(c: Creature, calf: Creature, f: Creature, dt: number) {
    const gap = f.pos.distanceTo(calf.pos); if (c.mind.state === 'counter-attacking') { this.eco.charge(c, f, dt); return; } if (gap < 7 && c.mind.wound <= 0) { this.eco.setState(c, 'counter-attacking'); return; }
    const m = c.mind; this.eco.setState(c, 'defending'); D.copy(f.pos).sub(calf.pos); D.multiplyScalar(1 / Math.max(D.length(), 0.1)); P.copy(calf.pos).addScaledVector(D, Math.min(5.5, gap * 0.5)); m.urge = true; m.goal.copy(P); m.goal.y = clamp(P.y, -44, -1.6); const d = P.distanceTo(c.pos); m.boost = d > 7; m.pace = clamp(0.8 + d * 0.1, 0.8, 1.9); m.keen = 2;
  }
  /** The calf keeps an adult between itself and trouble. */
  private shelter(calf: Creature, f: Creature, guard: Creature) {
    const m = calf.mind; D.copy(guard.pos).sub(f.pos).setY(0); if (D.lengthSq() < 1) D.copy(calf.pos).sub(f.pos).setY(0); D.normalize();
    m.urge = true; m.goal.copy(guard.pos).addScaledVector(D, 6.5); m.goal.y = clamp(guard.pos.y - 0.4, this.eco.home.ter.height(m.goal.x, m.goal.z) + calf.m.clear, -1.4); const d = m.goal.distanceTo(calf.pos); m.boost = d > 5 || f.pos.distanceTo(calf.pos) < 9; m.pace = 1.4; m.keen = 1.8; if (f.pos.distanceTo(calf.pos) < 6 && calf.burst.ready) calf.burst.ask();
  }
}
