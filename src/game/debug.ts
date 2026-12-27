import { isCountry, type CountryId } from '../core/countries';
import { ALL_FORMS, FORMS, type FormId, type OceanForm } from '../core/forms';
import { G } from '../core/globals';
import type { Ctl } from '../core/Input';
import type { TrickId } from '../creatures/Tricks';
import { INK } from '../worlds/Effects';
import { seek } from './checkpoints';
import { EXPOSURE, type Game } from './Game';

/** Friendly aliases so a reviewer can ask for what they see. */
const ALIAS: Record<string, FormId> = { insect: 'butterfly', killerwhale: 'orca', seabird: 'bird', giantSquid: 'giant-squid', giantsquid: 'giant-squid', kraken: 'giant-squid', seaTurtle: 'turtle', humpback: 'whale', plankton: 'micro' };

/** Live state as getters, plus helpers that put the game somewhere exactly. */
export function expose(g: Game) {
  const sea = () => g.dir.world === 'ocean';
  const census = () => { const o: Record<string, { count: number; nearest: number }> = {}; for (const c of g.reef.creatures) { const e = (o[c.form] ??= { count: 0, nearest: 1e9 }); e.count++; if (c !== g.body) e.nearest = Math.min(e.nearest, +c.pos.distanceTo(g.body.pos).toFixed(2)); } return o; };
  const d = {
    get form() { return g.form; }, get formName() { return g.nameOf(g.form, FORMS[g.form].world === 'ocean' ? g.body : null); }, get scaleId() { return FORMS[g.form].rung; }, get scaleMeters() { return FORMS[g.form].metres; }, get logMeters() { return g.dir.log; }, get world() { return g.dir.world; },
    get country() { return g.country.id; }, get countryName() { return g.country.name; }, get landmark() { return g.country.landmark; },
    get depth() { return sea() ? -g.body.pos.y : 0; }, get position() { return g.body.pos.toArray(); }, get speed() { return g.body.speed; }, get heading() { return g.body.yaw; }, /** Direction of travel, and of the camera; both use heading's convention (0 faces -z, left is positive). */ get course() { return g.body.course; }, get cameraYaw() { return g.chase.yaw.x + g.chase.cine; }, get cameraPitch() { return g.chase.aim; }, get velocity() { return g.body.vel.toArray(); }, get pitch() { return g.body.pitch; },
    get dashing() { return sea() && g.body.burst.active; }, get dashReady() { return g.body.burst.ready; }, /** Seconds until the next dash. */ get dashCooldown() { return g.body.burst.wait; }, get dashes() { return g.body.burst.count; }, get ability() { return FORMS[g.form].ability; }, /** Octopus: arms on the ground. */ get crawling() { return sea() && g.body.gripping; }, /** Ink puffs still hanging in the water. */ get ink() { return g.reef.fx.count(INK); }, get hinting() { return g.hintT > 0; }, get groundHeight() { return sea() ? g.reef.groundAt(g.body.pos.x, g.body.pos.z) : 0; },
    /** Off the water: mid-breach, or flying. */ get airborne() { return sea() && (g.body.air || g.body.flyer); }, get breaching() { return sea() && g.body.air; }, get isAboveWater() { return sea() && g.body.pos.y > 0; }, get cameraAboveWater() { return sea() && !!g.reef.above; },
    /** The trick under way, if any, then everything done this leap. */ get trick() { return g.body.tricks.cur; }, get trickProgress() { return g.body.tricks.cur ? g.body.tricks.t : 0; }, get tricks() { return [...g.body.tricks.log]; }, get tricksLanded() { return g.journal.tricks; },
    get score() { return g.journal.score; }, get best() { return g.journal.best; }, get breaches() { return g.journal.breaches; }, get arches() { return g.journal.arches; }, get formsInhabited() { return [...g.journal.forms]; }, /** Discovery order; the same list the panel on the right shows. */ get creatureHistory() { return g.journal.history; }, get historyCount() { return g.journal.forms.size; }, get countriesVisited() { return [...g.journal.countries]; },
    get previousBodyForm() { return g.prevForm; }, get previousBodyPosition() { return g.prev ? g.prev.pos.toArray() : null; }, get nearbyTarget() { return g.target?.form ?? null; }, get nearbyDistance() { return g.target ? g.target.pos.distanceTo(g.body.pos) : null; },
    get creatures() { return census(); }, get creatureCounts() { const o: Record<string, number> = { school: g.reef.school.n, jellyfish: g.reef.jellies.n }; for (const [k, v] of Object.entries(census())) o[k] = v.count; return o; },
    get pod() { return g.reef.creatures.filter((c) => c.form === 'orca').map((c) => ({ calf: c.isCalf, podId: c.podId, state: c.mind.state, scale: c.scale, position: c.pos.toArray() })); },
    /** Every wild animal and what it is doing. */
    get wildlife() { return g.reef.creatures.map((c) => ({ id: c.id, form: c.form, state: c.mind.state, player: c.player, isCalf: c.isCalf, podId: c.podId, prey: c.mind.ball ? 'school' : c.mind.prey?.form ?? null, foe: c.mind.foe?.form ?? null, eaten: c.away > 0, position: c.pos.toArray() })); },
    get wildlifeStates() { const o: Record<string, number> = {}; for (const c of g.reef.creatures) o[c.mind.state] = (o[c.mind.state] ?? 0) + 1; return o; }, get wildlifeSeen() { return [...g.reef.eco.seen]; }, get schoolState() { return g.reef.school.scattering ? 'scattering' : 'schooling'; },
    get wildlifeEvent() { return g.reef.eco.event?.text ?? null; }, get wildlifeLog() { return [...g.reef.eco.log]; }, get hunts() { return { ...g.reef.eco.hunts }; },
    get podDefense() { const p = g.reef.eco.pod; return { active: p.active, attacker: p.foe?.form ?? null, attackerIsPlayer: !!p.foe?.player, seconds: p.t, adults: p.adults.map((c) => c.mind.state), calf: p.calf?.mind.state ?? null }; },
    /** Stamina, 0..1, and the blows landed and taken. */ get vigor() { return g.body.vigor; }, get strikes() { return g.reef.eco.strikes; }, get hitsTaken() { return g.reef.eco.hits; }, get staggered() { return g.body.stun > 0; }, get knockback() { return g.body.jolt.length(); }, get biting() { return g.body.biting > 0; }, get predator() { return g.hunting; },
    get resonance() { return [...g.journal.chain]; }, get reefEnergy() { return G.uEnergy.value; }, get aurora() { return G.uAurora.value; }, get glow() { return g.body.glow; }, get audio() { return g.audio.ctx?.state ?? 'locked'; }, get muted() { return g.audio.muted; },
    get checkpoint() { return g.checkpoint || null; }, get transitioning() { return g.busy; }, get held() { return g.hold || g.frozen; }, get quality() { return g.tier; }, get fps() { return Math.round(g.fps); }, get frame() { return g.frames; }, get seed() { return g.seed; }, get draws() { return g.r.info.render.calls; },

    seekCheckpoint(n: string) { seek(g, n); g.hold = g.review; g.target = g.findTarget(); }, freeze() { g.frozen = true; }, resume() { g.frozen = g.hold = false; g.clock.reset(); },
    step(n: number, c: Partial<Ctl> = {}) { g.dirty = 2; for (let i = 0; i < n; i++) g.stepSim(1 / 60, { ...g.input.poll(), ...c }); g.target = g.findTarget(); },
    /** Bite, as F or the Bite button would. */ strike() { return g.strike(); },
    /** Make the nearest idle hunter of a kind hungry now. */ startHunt(id: string) { return g.reef.eco.provoke((ALIAS[id] ?? id) as OceanForm); },
    /** Swap country at once, keeping the current scale and body. */
    setCountry(id: CountryId) { if (!isCountry(id)) return false; g.settle(); g.enter(id); g.planet.faceHome(); g.snapCam(); g.target = g.findTarget(); g.dirty = 3; return true; },
    /** Become the nearest creature of a form (or a cosmic / microscopic form) at once. */
    becomeForm(id: string) {
      const f = ALIAS[id] ?? (id as FormId); if (!ALL_FORMS.includes(f)) return false; g.settle(); const w = FORMS[f].world; if (w !== 'ocean') { g.jump(w, f); g.dirty = 3; return true; }
      if (g.dir.world !== 'ocean') g.jump('ocean', g.body.form); if (g.body.form !== f) g.possess(g.reef.find(f as OceanForm, g.body.pos, g.body)); g.settle(); g.exposure = EXPOSURE.ocean; g.snapCam(); g.target = g.findTarget(); g.dirty = 3; return true;
    },
    /** Throw the body into the air if it is not there already, and start a trick. Non-leapers become a dolphin first. */
    triggerFlip(kind?: TrickId): TrickId | null {
      if (!sea() || !g.body.m.leap) d.becomeForm('dolphin'); g.settle(); if (!g.body.air) g.body.launch(g.reef.env); const s: Record<string, [number, number]> = { backflip: [0, 1], frontflip: [0, -1], barrel: [1, 0], spin: [0, 0], corkscrew: [1, 1] }, [x, y] = (kind && s[kind]) || [0, 0]; g.flip({ x, y, boost: false }); g.dirty = 3; return g.body.tricks.cur;
    },
    snapshot() { return Object.fromEntries(Object.entries(d as Record<string, unknown>).filter(([, v]) => typeof v !== 'function')); },
  };
  window.__GAME_DEBUG__ = window.__ECHOTIDE__ = d;
}
