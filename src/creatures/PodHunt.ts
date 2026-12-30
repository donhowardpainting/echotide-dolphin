import { Vector3 } from 'three';
import type { Creature } from './Creature';
import type { Ecosystem } from './Ecosystem';

/** What a pod will work together for, and how much each is worth the trouble. */
const WORTH: Partial<Record<string, number>> = { ball: 2.2, squid: 1.8, turtle: 1.2, manta: 1.3, shark: 1.1 };
/** Seconds to get into position, and to finish or give up. */
const GATHER = 9, LIMIT = 34;
const D = new Vector3();

/**
 * Orcas do not chase in a line. They take places round the prey first, tighten the ring until it has nowhere to go, then go in one at
 * a time while the others hold the gaps shut. The matriarch keeps to an outer ring with her calf and never makes the strike herself.
 */
export class PodHunt {
  party: Creature[] = []; prey: Creature | null = null; ball = false; t = 0; stage: 'gather' | 'strike' = 'gather'; strikes = 0;
  private striker: Creature | null = null; private wait = 0; private turn = 0; private lead: Creature | null = null; private spin = 0;
  constructor(private eco: Ecosystem) {}
  get active() { return this.party.length > 0; }
  has(c: Creature) { return this.party.includes(c); }
  /** How many are in place round the prey. */ placed = 0;
  private get at() { return this.ball ? this.eco.home.school.centre : this.prey!.pos; }
  private get name() { return this.ball ? 'baitball' : this.eco.nameOf(this.prey!); }

  /** Pick something and go for it together. `by` is whoever is hungry, or the player calling the pod. */
  start(by: Creature, sense: number) {
    const E = this.eco, all = E.home.creatures; if (this.active || E.pod.active || !by.podId) return false;
    const party = all.filter((c) => c.podId === by.podId && !c.player && !c.isCalf && c.away <= 0 && !c.air && c.pos.distanceTo(by.pos) < 60); if (!party.length) return false;
    let best: Creature | null = null, ball = false, bs = 0; const score = (d: number, k: number) => (d < sense ? k * (1.25 - d / sense) : 0);
    bs = score(by.pos.distanceTo(E.home.school.centre), WORTH.ball!); ball = bs > 0;
    for (const o of all) { const k = WORTH[o.form]; if (!k || o.player || o.yours || o.away > 0) continue; const s = score(o.pos.distanceTo(by.pos), k); if (s > bs) { bs = s; best = o; ball = false; } }
    if (!best && !ball) return false;
    E.began(); this.party = party; this.prey = best; this.ball = ball; this.lead = by; this.t = this.strikes = this.turn = this.placed = 0; this.wait = 1; this.stage = 'gather'; this.striker = null;
    const q = this.at; this.spin = Math.atan2(by.pos.z - q.z, by.pos.x - q.x); for (const c of party) { c.mind.rest(); E.setState(c, 'stalking'); c.act = 1; }
    E.say(`Orca pod fanning out around the ${this.name}`, 'hunt', q, false, 'Pod'); return true;
  }
  stop(text?: string, kind: 'escape' | 'strike' = 'escape') { const at = this.active && (this.ball || this.prey) ? this.at.clone() : null; if (text) this.eco.say(text, kind, at, false, 'Pod'); /* while the hunt is still on */ for (const c of this.party) { c.mind.rest(); c.mind.hunger = 40 + c.id % 7 * 6; } if (this.ball && this.eco.home.school.herd) this.eco.home.school.herd.t = 0; this.party = []; this.prey = this.striker = this.lead = null; this.ball = false; }

  step(dt: number, player: Creature | null) {
    if (!this.active) return; const E = this.eco, S = E.home.school; this.t += dt; this.wait -= dt; this.party = this.party.filter((c) => c.away <= 0 && !c.player);
    if (!this.party.length || (!this.ball && (!this.prey || this.prey.away > 0 || this.prey.player))) { this.stop(); return; }
    const q = this.at, name = this.name; if (this.t > LIMIT) { E.count(false, q); this.stop(this.prey?.form === 'shark' ? 'Orca pod drove the shark off the reef' : `Orca pod let the ${name} go`); return; }
    // The caller, if it is the player, holds a place in the ring of its own; the others space themselves round from there.
    const mate = player && this.lead === player && player.pos.distanceTo(q) < 22, n = this.party.length + (mate ? 1 : 0), base = mate ? Math.atan2(player.pos.z - q.z, player.pos.x - q.x) : (this.spin += dt * 0.32), R = this.ball ? 5.2 : 5 + this.prey!.size;
    this.placed = 0; this.party.forEach((c, i) => {
      if (!this.active || c.air) return; if (c === this.striker) { this.strike(c, dt); return; }
      const mother = !c.pod && this.party.length > 1, r = R + (mother ? 3.5 : 0) + c.size * 0.3, an = base + ((i + (mate ? 1 : 0)) / n) * Math.PI * 2; E.setState(c, 'stalking'); E.flank(c, { pos: q }, an, r); c.mind.pace = Math.max(c.mind.pace, 1.25); if (Math.abs(c.pos.distanceTo(q) - r) < 4.5) this.placed++;
    });
    if (!this.active) return; // that strike ended it
    if (this.ball) S.herd = { c: q.clone(), t: 0.4, r: this.placed > 1 ? 1.5 : 2.1, dir: D.set(0, 0, 0).clone() };
    else if (this.prey!.form !== 'shark' && this.prey!.mind.state !== 'fleeing' && this.placed) E.bolt(this.prey!, this.party[0], 4);
    if (this.stage === 'gather') { if (this.placed >= this.party.length || this.t > GATHER) { this.stage = 'strike'; this.wait = 0.5; E.say(`Orca pod closed a ring round the ${name}`, 'hunt', q, false, 'Pod'); } return; }
    if (!this.striker && this.wait < 0) { const able = this.party.filter((c) => (c.pod || this.party.length === 1) && !c.air); const c = able[this.turn++ % Math.max(1, able.length)]; if (c && c.pos.distanceTo(q) < 24) { this.striker = c; E.setState(c, 'hunting'); c.mind.t = 0; } else this.wait = 0.6; }
  }
  /** One goes through while the rest keep the wall. */
  private strike(c: Creature, dt: number) {
    const E = this.eco, m = c.mind, q = this.at, d = q.distanceTo(c.pos), S = E.home.school; m.urge = m.boost = true; m.pace = 1.1; m.keen = 2.3; m.goal.copy(q); if (this.prey) m.goal.addScaledVector(this.prey.vel, Math.min(0.6, d / 18));
    if (d < 9 + c.size && c.burst.ready && c.facing(q) > 0.75) c.burst.ask(); if (d < 7 + c.size && c.facing(q) > 0.2) c.pos.addScaledVector(D.copy(q).sub(c.pos).multiplyScalar(1 / Math.max(d, 0.1)), 1.6 * dt); c.bite = Math.max(c.bite, d < 6 ? 0.8 : 0);
    if (this.ball ? d < 2.4 + c.size * 0.3 : E.touches(c, this.prey!, 0.5)) {
      this.strikes++; c.bite = 1; c.forward(D); E.home.impact(c.mouth(new Vector3()), D, 1.6, true); this.striker = null; this.wait = 1.9; E.setState(c, 'stalking');
      if (this.ball) { S.eat(c.pos, 3.2, 4); S.scatter(c.vel); if (this.strikes >= 3) { E.count(true, q); this.stop('Orca pod fed on the baitball, one at a time', 'strike'); } else E.say('Orca swept through the baitball while the others held it', 'strike', q, false, 'Pod'); return; }
      const v = this.prey!; v.jolt.addScaledVector(D, 5); v.stun = 0.4; v.vigor = Math.max(0, v.vigor - (v.form === 'shark' ? 0.36 : 0.55)); if (v.vigor <= 0.05) { const text = `Orca pod brought down ${E.aName(v)}`; E.take(v); E.count(true, q); this.stop(text, 'strike'); }
    } else if (m.t > 4.5) { this.striker = null; this.wait = 0.7; E.setState(c, 'stalking'); }
  }
}
