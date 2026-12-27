import { FORMS } from '../core/forms';
import type { Creature } from '../creatures/Creature';
import { isHunter } from '../creatures/Ecosystem';
import type { AIState } from '../creatures/Mind';
import type { Beast } from '../eras/Beast';
import { NAME } from '../eras/EraEcology';
import type { Game } from './Game';
import type { Ear, Mood } from './Voices';

const MOOD: Record<AIState, Mood> = { cruising: 'calm', foraging: 'calm', schooling: 'calm', stalking: 'hunt', hunting: 'chase', scattering: 'flee', fleeing: 'flee', defending: 'fight', 'counter-attacking': 'fight' };
const Cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** Who could speak right now, wherever the player is, and what each of them is really dealing with. */
export function listen(g: Game): Ear[] { const e = g.eras.here; if (e) return e.beasts.filter((b) => b.away <= 0).map((b) => beast(g, b)); return g.dir.world === 'ocean' ? reef(g) : [scale(g)]; }

/** Star, planet, plankton and atom have nobody to talk to but themselves. */
function scale(g: Game): Ear { return { id: 9000, kind: g.form, name: FORMS[g.form].name, noun: '', pos: g.body.pos, yaw: 0, size: 1, state: 'cruising', mood: 'calm', you: true, wet: true }; }

function reef(g: Game): Ear[] {
  const eco = g.reef.eco, S = g.reef.school, me = g.body, out: Ear[] = []; let threat: Creature | null = null, td = 14;
  for (const c of g.reef.creatures) {
    if (c.away > 0) continue; const m = c.mind, noun = eco.nameOf(c); let mood = MOOD[m.state], prey = m.ball || eco.ring.has(c) && eco.ring.ball ? { noun: 'baitball', pos: S.centre } : m.prey ?? (eco.ring.has(c) ? eco.ring.prey : null), foe = m.foe;
    if (c === me) { // you have no mind of your own here, so read it from what you are doing and to whom
      const angry = g.reef.creatures.find((o) => o.mind.foe === me && MOOD[o.mind.state] === 'fight' && o.pos.distanceTo(me.pos) < 34); foe = angry ?? null; mood = angry ? (me.vigor < 0.4 ? 'flee' : 'fight') : 'calm'; prey = null; const hunter = isHunter(c.form) || c.form === 'dolphin';
      if (!angry && hunter) { const q = S.centre.distanceTo(me.pos), v = isHunter(c.form) ? eco.aim(me) : null; if (v && eco.bites(me, v)) prey = v; else if (q < 24) prey = { noun: 'baitball', pos: S.centre }; if (prey) mood = me.biting > 0 || me.burst.active ? 'chase' : 'hunt'; }
    }
    const kind = c.form === 'orca' ? (c.isCalf ? 'calf' : !c.pod && !c.player ? 'matriarch' : 'orca') : c.form, name = kind === 'matriarch' ? 'Orca Matriarch' : kind === 'orca' ? 'Orca' : g.nameOf(c.form, c);
    out.push({ id: c.id, kind, name, noun, pos: c.pos, yaw: c.yaw, size: c.size, state: m.state, mood, you: c === me, wet: true, prey: prey && { noun: 'form' in prey ? eco.nameOf(prey) : prey.noun, pos: prey.pos }, foe: foe && { noun: eco.nameOf(foe), pos: foe.pos, you: foe.player } });
    const d = c.pos.distanceTo(S.centre); if (d < td && (m.state === 'hunting' || (c === me && isHunter(c.form)) || eco.ring.has(c))) { td = d; threat = c; }
  }
  out.push({ id: -1, kind: 'school', name: 'Fish School', noun: 'baitball', pos: S.centre, yaw: 0, size: 3, state: S.scattering ? 'scattering' : 'schooling', mood: S.scattering && threat ? (td < 5 ? 'chase' : 'flee') : 'calm', you: false, wet: true, foe: threat && { noun: eco.nameOf(threat), pos: threat.pos, you: threat.player } });
  return out;
}

function beast(g: Game, b: Beast): Ear {
  const e = g.eras.here!, w = b.wits, you = b === e.body; let mood = MOOD[w.state], prey: Ear['prey'] = w.prey && { noun: NAME[w.prey.species], pos: w.prey.pos }, foe = w.foe;
  if (you) {
    foe = e.beasts.find((o) => o.wits.foe === b && (o.wits.state === 'defending' || o.wits.state === 'counter-attacking') && o.pos.distanceTo(b.pos) < 40) ?? null; mood = foe ? (b.vigor < 0.4 ? 'flee' : 'fight') : 'calm'; prey = null;
    if (!foe && b.species === 'bat') { const m = e.moths?.nearest(b.pos); if (m && m.distanceTo(b.pos) < 16) { prey = { noun: 'moth', pos: m }; mood = m.distanceTo(b.pos) < 3 ? 'chase' : 'hunt'; } }
    else if (!foe && !b.flyer) { const v = e.eco.nearest(b, (o) => ['gazelle', 'hadrosaur', 'xiphactinus'].includes(o.species), 34 + b.size); if (v) { prey = { noun: NAME[v.species], pos: v.pos }; mood = b.biting > 0 || b.burst.active ? 'chase' : 'hunt'; } }
  }
  return { id: b.id, kind: b.species, name: b.species === 'custom' ? FORMS.custom.name : Cap(NAME[b.species]), noun: NAME[b.species], pos: b.pos, yaw: b.yaw, size: b.size, state: w.state, mood, you, wet: b.m.gait === 'swim', prey, foe: foe && { noun: NAME[foe.species], pos: foe.pos, you: foe === e.body } };
}
