import { Vector3 } from 'three';
import { clamp } from '../core/math';
import type { Creature } from './Creature';
import type { Ecosystem } from './Ecosystem';

const C = new Vector3(), D = new Vector3();
/** Seconds a pod stays angry, and how far away is far enough. */
const PATIENCE = 24, FAR = 58, CALL_EVERY = 3.4;

/**
 * A family under attack. One call brings every adult in: they spread round the attacker and take turns, one ramming while the
 * others hold it in place, and the calf tucks in behind whichever of them is nearest. It ends when the attacker leaves or is beaten.
 */
export class PodDefense {
  foe: Creature | null = null; calf: Creature | null = null; /** Seconds since the first call. */ t = 0; private quiet = 0; private call = 0; private members: Creature[] = [];
  constructor(private eco: Ecosystem) {}
  get active() { return !!this.foe; }
  get adults() { return this.members.filter((c) => !c.isCalf && !c.player); }
  has(c: Creature) { return this.members.includes(c); }

  rally(victim: Creature, foe: Creature) {
    const first = !this.active; this.quiet = 0; if (first) {
      this.members = this.eco.home.creatures.filter((c) => c.podId === victim.podId && !c.player); this.t = 0; this.call = CALL_EVERY; this.adults.forEach((c, i) => { c.mind.rest(); this.eco.setState(c, 'defending'); c.mind.wound = 0.45 + i * 0.75; c.act = 1; c.glow = Math.max(c.glow, 0.12); });
    }
    this.foe = foe; this.calf = this.members.find((c) => c.isCalf) ?? null; if (this.calf) { this.eco.setState(this.calf, 'fleeing'); if (victim === this.calf || first) this.calf.burst.ask(); } for (const c of this.members) c.mind.foe = foe;
    if (first) { this.eco.home.alarmRing(victim.pos, true); this.eco.on.alarm(victim.pos, true); } this.eco.say(this.calf ? 'Orca pod defending calf!' : 'Orca pod closing ranks!', 'defense', null, true);
  }
  stop(why?: string) { const on = this.active, at = this.calf?.pos ?? null; for (const c of this.members) c.mind.rest(); this.foe = this.calf = null; this.members = []; this.t = 0; if (this.eco.event?.hold) this.eco.event = null; if (on && why) this.eco.say(why, 'defense', at); }

  step(dt: number, player: Creature | null) {
    const f = this.foe; if (!f) return; this.t += dt; this.quiet += dt; const adults = this.adults, calf = this.calf;
    if (!adults.length || f.away > 0) { this.stop(); return; }
    C.set(0, 0, 0); for (const c of adults) C.addScaledVector(c.pos, 1 / adults.length); const gone = f.pos.distanceTo(calf?.pos ?? C);
    if (this.quiet > PATIENCE || (this.t > 4 && gone > FAR)) { this.stop(f === player ? 'The pod lets you go' : 'The pod settles'); return; }
    this.call -= dt; if (this.call < 0) { this.call = CALL_EVERY + (this.t % 1.7); this.eco.home.alarmRing(adults[0].pos, false); this.eco.on.alarm(adults[0].pos, false); adults[0].act = 1; }

    // One or two charge at a time; the rest hold the ring, a wall between the attacker and the calf.
    const charging = adults.filter((c) => c.mind.state === 'counter-attacking').length, most = Math.max(1, adults.length - 1), from = calf ? Math.atan2(calf.pos.z - f.pos.z, calf.pos.x - f.pos.x) : 0; let free = most - charging;
    adults.forEach((c, i) => {
      if (c.air) return; if (c.mind.state === 'counter-attacking') { this.eco.charge(c, f, dt); return; }
      this.eco.setState(c, 'defending'); this.eco.flank(c, f, from + (i - (adults.length - 1) / 2) * 1.2 + Math.sin(this.t * 0.7 + i) * 0.35, 6.5 + c.size * 0.5); if (c.mind.wound <= 0 && free > 0) { free--; this.eco.setState(c, 'counter-attacking'); }
    });
    for (const c of adults) this.eco.solid(c, f);
    if (calf) this.shelter(calf, f, adults);
  }
  /** The calf keeps an adult between itself and trouble. */
  private shelter(calf: Creature, f: Creature, adults: Creature[]) {
    const m = calf.mind, guard = adults.reduce((a, b) => (b.pos.distanceTo(calf.pos) + (b.mind.state === 'counter-attacking' ? 9 : 0) < a.pos.distanceTo(calf.pos) + (a.mind.state === 'counter-attacking' ? 9 : 0) ? b : a)); D.copy(guard.pos).sub(f.pos).setY(0); if (D.lengthSq() < 1) D.copy(calf.pos).sub(f.pos).setY(0); D.normalize();
    m.urge = true; m.goal.copy(guard.pos).addScaledVector(D, 6.5); m.goal.y = clamp(guard.pos.y - 0.4, this.eco.home.ter.height(m.goal.x, m.goal.z) + calf.m.clear, -1.4); const d = m.goal.distanceTo(calf.pos); m.boost = d > 5 || f.pos.distanceTo(calf.pos) < 9; m.pace = 1.4; m.keen = 1.8; if (f.pos.distanceTo(calf.pos) < 6 && calf.burst.ready) calf.burst.ask();
  }
}
