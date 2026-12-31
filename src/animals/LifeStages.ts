import { Vector3 } from 'three';
import type { Rig } from '../core/ChaseCamera';
import type { Kit } from '../core/abilities';
import type { OceanForm } from '../core/forms';
import type { Creature, Motion } from '../creatures/Creature';
import type { ModelId } from '../creatures/models';
import type { Game } from '../game/Game';
import { REEF_C } from '../worlds/Terrain';
import { BUBBLE, SPARK } from '../worlds/Effects';
import type { Gait } from './Locomotion';
import { magic } from '../ui/Magic';

export type LineId = 'amphibian' | 'insect' | 'sea-turtle' | 'blue-crab';
export type StageId = 'tadpole' | 'froglet' | 'frog' | 'caterpillar' | 'chrysalis' | 'butterfly' | 'hatchling' | 'juvenile-turtle' | 'adult-turtle' | 'crab-larva' | 'juvenile-crab' | 'adult-crab';
/** What a young body changes about the grown one: its shape, its size, its muscles and where the lens stands. */
export interface StageBody { model: ModelId; /** Metres the model was sculpted at. */ sculpted: number; gait: Gait; m: Motion; rig: Rig }
export interface StageDef {
  id: StageId; line: LineId; index: number; name: string; size: string; /** What it is like, for the switcher and the codex. */ blurb: string; codex: string;
  /** How much more, or less, a hunter wants it than a grown one of its kind. */ predatorRiskMultiplier: number;
  /** Seconds it takes by surviving alone; 0 for the last age, which has nothing left to become. */ takes: number; body?: StageBody; kit?: Kit; ability?: string;
}
export interface LineDef { id: LineId; name: string; form: OceanForm; intro: string; stages: StageDef[] }
/** What a save needs to put somebody back at the age they were. */
export interface LifeStageState { lineId: LineId; species: OceanForm; stageId: StageId; stageName: string; stageIndex: number; stageCount: number; /** 0..1 of the way to the next. */ progress: number; predatorRiskMultiplier: number; complete: boolean }

const body = (model: ModelId, sculpted: number, gait: Gait, m: Omit<Motion, 'leap' | 'flip' | 'bank' | 'mass'> & Partial<Motion>, rig: [back: number, up: number, tilt: number, near: number], follow = 4.4): StageBody => ({ model, sculpted, gait, m: { leap: 0, flip: 1, bank: 0.4, mass: 0, ...m }, rig: { back: rig[0], up: rig[1], tilt: rig[2], fov: 60, follow, near: rig[3], cine: 0 } });
const LEAF = '#9BE36A', CY = '#6CF6FF', GOLD = '#FFD75E', FOAM = '#BFF6FF';
type K3 = [name: string, does: string, fx: Partial<NonNullable<Kit['slots'][0]['fx']>>];
const kit = (a: K3, b: K3, c: K3, p: [string, string, Partial<Kit['passive']>], icons: [Kit['slots'][0]['icon'], Kit['slots'][0]['icon']]): Kit => {
  const s = ([name, does, fx]: K3, icon: Kit['slots'][0]['icon'], cool: number): Kit['slots'][0] => ({ name, does, icon, cool, fx: { color: LEAF, sound: 'veil', feel: 'pulse', ...fx } }); return { slots: [s(a, 'signature', 0.9), s(b, icons[0], 8), s(c, icons[1], 11)], passive: { name: p[0], does: p[1], when: 'always', ...p[2] } };
};

/** Four animals that begin as something else. Each age has a body, a way of moving and a set of powers of its own. */
export const LINES: Record<LineId, LineDef> = {
  amphibian: { id: 'amphibian', name: 'Amphibian', form: 'frog', intro: 'From a tail in the shallows to legs on the shore', stages: [
    { id: 'tadpole', line: 'amphibian', index: 0, name: 'Tadpole', size: '4 cm', blurb: 'All tail. Graze in the shallows and keep out of sight', predatorRiskMultiplier: 1.9, takes: 80, ability: 'Algae graze', codex: 'A tadpole breathes with gills and scrapes algae with rows of tiny teeth. Its long coiled gut shows through the skin of its belly. A hormone from the thyroid, the same one that people make, will tell its tail to dissolve.',
      body: body('tadpole', 0.062, 'swim', { size: 0.045, cruise: 0.55, boost: 1.7, accel: 5, turn: 3.4, pitch: 2.4, beat: 6, amp: 0.10, radius: 0.012, clear: 0.05 }, [0.25, 0.06, -0.05, 0.012]),
      kit: kit(['Algae graze', 'A mouthful of green, and a little growth', { heal: 0.1, bubbles: 6 }], ['Tail Flick', 'One hard beat of the tail', { dash: true, haste: [1.6, 0.5], sound: 'rush', feel: 'dash' }], ['Weed Hide', 'Lie still among the weed, the colour of mud', { veil: 5, heal: 0.2 }], ['Skin Breather', 'Stamina is always returning', { regen: 0.04 }], ['rush', 'cloak']) },
    { id: 'froglet', line: 'amphibian', index: 1, name: 'Froglet', size: '6 cm', blurb: 'Legs, lungs, and the last of the tail. Try the shore', predatorRiskMultiplier: 1.5, takes: 90, ability: 'Tongue practice', codex: 'For a week or two a froglet eats almost nothing: it lives on its own tail, which is taken back into the body and rebuilt as legs. The mouth widens, the gut shortens, and gills give way to lungs.',
      body: body('froglet', 0.10, 'both', { size: 0.06, cruise: 0.6, boost: 1.6, accel: 5, turn: 4, pitch: 2.4, beat: 2.4, amp: 0, radius: 0.022, clear: 0.05 }, [0.32, 0.09, 0, 0.012]),
      kit: kit(['Tongue practice', 'It nearly always works', { r: 0.6, heal: 0.1, sound: 'grab', feel: 'strike' }], ['First Leap', 'Further than it looked', { hop: 1.9, dash: true, sound: 'climb', feel: 'rush' }], ['Mud Dive', 'Under the mud until it has gone', { veil: 4, shield: 2, dust: 20 }], ['Growing Legs', 'The dash refills 40% faster', { dash: 0.4 }], ['leap', 'sand']) },
    { id: 'frog', line: 'amphibian', index: 2, name: 'Frog', size: '10 cm', blurb: 'At home in both worlds', predatorRiskMultiplier: 1, takes: 0, codex: 'Grown up. The frog hears with its whole body, drinks through its skin and closes its eyes to swallow, because the eyeballs push the food down.' }] },
  insect: { id: 'insect', name: 'Insect', form: 'butterfly', intro: 'From a leaf to the whole sky', stages: [
    { id: 'caterpillar', line: 'insect', index: 0, name: 'Caterpillar', size: '5 cm', blurb: 'Eat. Crawl. Eat', predatorRiskMultiplier: 1.7, takes: 80, ability: 'Leaf munch', codex: 'A caterpillar has about 4,000 muscles, six true legs at the front, and a set of soft gripping prolegs behind. It can grow to a thousand times its hatching weight in a few weeks, shedding its skin each time it gets tight.',
      body: body('caterpillar', 0.052, 'foot', { size: 0.05, cruise: 0.075, boost: 0.17, accel: 4, turn: 2.2, pitch: 0, beat: 1, amp: 0, radius: 0.008, clear: 0 }, [0.20, 0.065, 0.02, 0.010]),
      kit: kit(['Leaf munch', 'One more leaf, and a little growth', { heal: 0.12, sound: 'grab' }], ['Warning Stripes', 'Bright colours: I taste terrible', { r: 1.6, scare: 5, strobe: true, sound: 'strobe', color: GOLD }], ['Silk Anchor', 'Held fast by a thread', { shield: 4, heal: 0.3, sound: 'shield', feel: 'shield' }], ['Very Hungry', 'Stamina is always returning', { regen: 0.06 }], ['flash', 'shield']) },
    { id: 'chrysalis', line: 'insect', index: 1, name: 'Chrysalis', size: '5 cm', blurb: 'Wait, and glow. It will not take long', predatorRiskMultiplier: 0.6, takes: 9, ability: 'Growth pulse', codex: 'Inside, most of the caterpillar turns to soup. A few clusters of cells that have waited since the egg now build wings, long legs and new eyes from it. Experiments suggest that some memories come through.',
      body: body('chrysalis', 0.05, 'cocoon', { size: 0.05, cruise: 0.01, boost: 0.02, accel: 1, turn: 1, pitch: 0, beat: 1, amp: 0, radius: 0.012, clear: 0 }, [0.24, 0.05, 0.05, 0.010], 2.4),
      kit: kit(['Growth pulse', 'Push, and the light grows', { color: CY, sound: 'sense' }], ['Golden Shell', 'Metal-bright: nothing can hurt you', { color: GOLD, shield: 5, sound: 'shield', feel: 'shield' }], ['Leaf Disguise', 'Only another leaf', { veil: 6 }], ['Rebuilding', 'Takes 70% less harm', { armor: 0.7 }], ['shield', 'cloak']) },
    { id: 'butterfly', line: 'insect', index: 2, name: 'Butterfly', size: '10 cm wingspan', blurb: 'Full flight', predatorRiskMultiplier: 1, takes: 0, codex: 'It came out with wet, crumpled wings, pumped them full, and flew. The scales on them are flattened hairs, about 600 to each square millimetre.' }] },
  'sea-turtle': { id: 'sea-turtle', name: 'Sea Turtle', form: 'turtle', intro: 'From the sand to the sea, and one day back again', stages: [
    { id: 'hatchling', line: 'sea-turtle', index: 0, name: 'Turtle Hatchling', size: '8 cm', blurb: 'Run for the brightest horizon. Do not stop', predatorRiskMultiplier: 2.4, takes: 90, ability: 'Frenzy stroke', codex: 'Hatchlings dig out together at night and run for the brightest horizon, which should be the sea. Then they swim without a rest for a day or more. Perhaps one in a thousand will live to nest.',
      body: body('hatchling', 1.3, 'both', { size: 0.08, cruise: 0.36, boost: 0.9, accel: 5, turn: 2.8, pitch: 1.8, beat: 3.4, amp: 0.16, radius: 0.026, clear: 0.05 }, [0.36, 0.15, -0.12, 0.014]),
      kit: kit(['Frenzy stroke', 'Swim as if everything depends on it', { color: FOAM, dash: true, haste: [1.4, 0.4], sound: 'rush', feel: 'dash' }], ['Weed Hide', 'A raft of gold weed, and nobody at home', { color: GOLD, veil: 5, heal: 0.2 }], ['Sea Dash', 'Every flipper at once', { haste: [4, 0.9], shield: 1.5, dust: 20, sound: 'rush', feel: 'rush' }], ['Magnetic Memory', 'The dash refills 50% faster', { dash: 0.5 }], ['cloak', 'rush']) },
    { id: 'juvenile-turtle', line: 'sea-turtle', index: 1, name: 'Juvenile Turtle', size: '45 cm', blurb: 'The lost years: drift, feed and grow', predatorRiskMultiplier: 1.4, takes: 110, ability: 'Shell skip', codex: 'Biologists call this the lost years. Young turtles ride ocean currents for a decade, warming themselves in floating weed, before they settle on a reef. Satellite tags finally began to show where they go.',
      body: body('young-turtle', 1.3, 'swim', { size: 0.45, cruise: 1.2, boost: 3.6, accel: 2.4, turn: 1.8, pitch: 1.4, beat: 1.9, amp: 0.14, radius: 0.14, clear: 0.2 }, [1.15, 0.30, -0.08, 0.03], 3.4),
      kit: kit(['Shell skip', 'A quick, tilted glide', { color: LEAF, dash: true, haste: [1, 0.25], sound: 'rush', feel: 'dash' }], ['Half Tuck', 'Head in. Mostly', { shield: 3, heal: 0.15, sound: 'shield', feel: 'shield' }], ['Current Rider', 'Let the gyre do the work', { color: CY, haste: [5, 0.5], heal: 0.2, sound: 'climb', feel: 'rush' }], ['Hardening Shell', 'Takes a quarter less harm', { armor: 0.25 }], ['shield', 'wind']) },
    { id: 'adult-turtle', line: 'sea-turtle', index: 2, name: 'Sea Turtle', size: '1.2 m', blurb: 'Grown, armoured, and in no hurry at all', predatorRiskMultiplier: 0.8, takes: 0, codex: 'At twenty to thirty years old she will read the magnetic field of the coast where she hatched, and come back to the same beach.' }] },
  'blue-crab': { id: 'blue-crab', name: 'Blue Crab', form: 'crab', intro: 'From a drifting speck to the beautiful swimmer', stages: [
    { id: 'crab-larva', line: 'blue-crab', index: 0, name: 'Crab Larva (Zoea)', size: '1 mm, shown larger', blurb: 'A speck with a spike. Drift with the plankton', predatorRiskMultiplier: 2.1, takes: 70, ability: 'Plankton sift', codex: 'Chesapeake blue crabs hatch near the mouth of the bay and are swept out over the shelf. A zoea is a millimetre long, with a spine to make it awkward to swallow. It moults seven or eight times out there before the wind brings it home.',
      body: body('zoea', 0.024, 'drift', { size: 0.024, cruise: 0.30, boost: 0.85, accel: 3, turn: 2.6, pitch: 2, beat: 3.2, amp: 0, radius: 0.012, clear: 0.10 }, [0.115, 0.02, -0.05, 0.008]),
      kit: kit(['Plankton sift', 'Comb the water, and grow a little', { heal: 0.12, bubbles: 4 }], ['Tail Snap', 'Fold, and fling yourself backwards', { dash: true, haste: [1.4, 0.5], sound: 'rush', feel: 'dash' }], ['Glass Body', 'See-through: hunters look straight past', { color: FOAM, veil: 6 }], ['Rising Tide', 'Abilities return a quarter faster', { cool: 0.25 }], ['rush', 'cloak']) },
    { id: 'juvenile-crab', line: 'blue-crab', index: 1, name: 'Juvenile Crab', size: '3 cm across', blurb: 'Small claws, big plans. Hide in the grass, and practise swimming', predatorRiskMultiplier: 1.5, takes: 90, ability: 'Small snap', codex: 'The first crab stage is no wider than a pencil eraser. It hides in seagrass, moults up to twenty times, and each time swells to a third wider while the new shell is still soft.',
      body: body('young-crab', 0.22, 'crab', { size: 0.075, cruise: 0.42, boost: 1.0, accel: 12, turn: 1.6, pitch: 0, beat: 40, amp: 0, radius: 0.02, clear: 0 }, [0.32, 0.08, 0.10, 0.012]),
      kit: kit(['Small snap', 'It is the thought that counts', { r: 0.7, knock: 0.6, sound: 'burst', feel: 'strike', color: GOLD }], ['Grass Hide', 'Down among the seagrass', { veil: 5, shield: 2, dust: 14 }], ['Soft-Shell Moult', 'Out of the old shell, a size larger', { heal: 0.5, shield: 3, haste: [3, 0.3], sound: 'shield', feel: 'shield' }], ['Quick Learner', 'Stamina is always returning', { regen: 0.05 }], ['cloak', 'shield']) },
    { id: 'adult-crab', line: 'blue-crab', index: 2, name: 'Chesapeake Blue Crab', size: '12 cm shell, claws wider', blurb: 'Callinectes sapidus, the beautiful swimmer: walk, or fly', predatorRiskMultiplier: 1, takes: 0, codex: 'Callinectes sapidus, the beautiful swimmer. The paddles are full size now. A grown crab can swim several kilometres in a day, and in autumn females swim the length of the bay to spawn.' }] },
};
export const LINE_IDS = Object.keys(LINES) as LineId[];
const ALIAS: Record<string, LineId> = { frog: 'amphibian', tadpole: 'amphibian', froglet: 'amphibian', butterfly: 'insect', caterpillar: 'insect', chrysalis: 'insect', turtle: 'sea-turtle', hatchling: 'sea-turtle', 'turtle-hatchling': 'sea-turtle', crab: 'blue-crab', zoea: 'blue-crab', 'crab-larva': 'blue-crab' };
export const lineOf = (f: string): LineDef | null => Object.values(LINES).find((l) => l.form === f) ?? null;
export const lineNamed = (id: string): LineDef | null => LINES[id as LineId] ?? LINES[ALIAS[id]] ?? null;
const stageNamed = (id: string) => { for (const l of Object.values(LINES)) { const s = l.stages.find((k) => k.id === id); if (s) return s; } return null; };
/** Ages a body has seen this session, for the codex. */
const UP = new Vector3(0, 1, 0), P = new Vector3();
/** What each thing a young animal does is worth, in ages. */
const WORTH = { food: 0.16, meal: 0.22, metre: 0.004, chrysalis: 0.14 };

/** Growing up. The age belongs to the body, so somebody you leave halfway is still halfway when you come back. */
export class LifeStages {
  /** Seconds of the celebration left, for the lens and the lights. */ moment = 0; /** Ages lived so far. */ readonly seen = new Set<StageId>(); onEvolve = (_: StageDef, __: boolean) => {}; private fed = 0; private readonly last = new Vector3(); private told = '';
  constructor(private readonly g: Game) {}
  private get body(): Creature | null { return this.g.dir.world === 'ocean' && !this.g.fungi.inside ? this.g.body : null; }
  /** The age of whoever the player is, or null for anyone who was simply born grown up. */
  get stage(): StageDef | null { return this.body?.stage ?? null; }
  get risk() { return this.stage?.predatorRiskMultiplier ?? 1; }

  /** Begin a life. @returns false if there is no such line. */
  start(id: string, at = 0): boolean { const L = lineNamed(id); if (!L) return false; const g = this.g; g.embark(L.form); const b = g.body; if (b.form !== L.form) return false; const s = L.stages[Math.min(at, L.stages.length - 1)]; b.age(s); this.put(b, s); this.seen.add(s.id); this.told = ''; this.onEvolve(s, true); g.hud.toast(s.name, s.blurb); magic.burst('evolve', g.hud.said); g.renewed(); return true; }
  /** The next age, now. @returns the age reached, or null if there is none. */
  advance(): StageDef | null {
    const b = this.body, s = b?.stage; if (!b || !s) return null; const L = LINES[s.line], n = L.stages[s.index + 1]; if (!n) return null; const y = b.pos.y; b.age(n); this.seen.add(n.id); b.stun = 0; b.vigor = 1; this.settle(b, n, y); this.party(b, n); this.onEvolve(n, false); this.g.renewed(); return n;
  }
  /** Something eaten. */ feed(k: number = WORTH.food) { const b = this.body; if (b?.stage?.takes) b.growth = Math.min(1, b.growth + k); }
  /** The first slot of a young animal is always its way of feeding itself, or of getting on. */
  used() { const b = this.body, s = b?.stage; if (!b || !s?.takes || this.fed > 0) return; this.fed = 1.6; this.feed(s.id === 'chrysalis' ? WORTH.chrysalis : WORTH.food * 0.5); this.motes(b, 14); }
  step(dt: number) {
    const b = this.body, s = b?.stage; this.fed = Math.max(0, this.fed - dt); this.moment = Math.max(0, this.moment - dt); if (!b || !s) return; if (this.moment > 0) this.swirl(b, dt); const moved = this.last.distanceTo(b.pos); this.last.copy(b.pos); if (!s.takes || this.g.busy) return;
    b.growth = Math.min(1, b.growth + dt / s.takes + (moved < 2 ? moved * WORTH.metre * Math.min(4, 0.5 / b.size) : 0)); if (b.growth > 0.75 && this.told !== s.id) { this.told = s.id; b.glow = Math.max(b.glow, 0.6); this.g.feel('wake'); this.g.hud.toast('Something is changing', `Nearly a ${LINES[s.line].stages[s.index + 1].name.toLowerCase()}`); } if (b.growth >= 1) this.advance();
  }

  // ------------------------------------------------------------ for saving
  get state(): LifeStageState | null { const b = this.body, s = b?.stage; if (!b || !s) return null; const L = LINES[s.line]; return { lineId: s.line, species: L.form, stageId: s.id, stageName: s.name, stageIndex: s.index, stageCount: L.stages.length, progress: s.takes ? b.growth : 1, predatorRiskMultiplier: s.predatorRiskMultiplier, complete: !s.takes }; }
  /** Put a life back as it was saved. Takes whatever `getLifeStageState` gave, or just a stage and how far along it is. Null is an ordinary grown body. */
  restore(v: { stageId?: string; stage?: string; lineId?: string; progress?: number } | null): boolean {
    if (!v) { const b = this.body; if (b?.stage) { b.age(null); this.g.renewed(); } return true; } const s = stageNamed(v.stageId ?? v.stage ?? ''); if (!s) return false; const b = this.body; if (b && b.form === LINES[s.line].form && b.stage?.line === s.line) { b.age(s); this.settle(b, s, b.pos.y); this.seen.add(s.id); this.g.renewed(); } else if (!this.start(s.line, s.index)) return false; const k = Number(v.progress); this.g.body.growth = Number.isFinite(k) && s.takes ? Math.min(0.99, Math.max(0, k)) : 0; return true;
  }

  // ------------------------------------------------------------ where a life begins
  /** The strand where the ground is this low, and which way the sea is from it. */
  shore(low: number, o = P) { const R = this.g.reef, m = R.island.meadow; return { at: R.strand(low, o), sea: Math.atan2(m.x - REEF_C.x, m.z - REEF_C.z) }; }
  private put(b: Creature, s: StageDef) {
    const R = this.g.reef, m = R.island.meadow; switch (s.id) {
      case 'tadpole': case 'froglet': { const k = this.shore(s.id === 'tadpole' ? -0.75 : -0.10); b.place(k.at.x, s.id === 'tadpole' ? k.at.y + 0.3 : k.at.y + 0.02, k.at.z, k.sea); break; }
      case 'frog': { const k = this.shore(0.1); b.place(k.at.x, k.at.y + 0.03, k.at.z, k.sea); break; } case 'hatchling': { const k = this.shore(0.3); b.place(k.at.x, k.at.y + 0.02, k.at.z, k.sea); break; }
      case 'caterpillar': case 'chrysalis': b.place(m.x + 1.5, R.groundAt(m.x + 1.5, m.z) + 0.02, m.z, 1.2); break; case 'crab-larva': b.place(4, -3.2, 6, 0.4); break; case 'juvenile-crab': case 'adult-crab': R.homestead(b); break; case 'butterfly': b.place(m.x + 5, R.groundAt(m.x + 5, m.z) + 0.8, m.z, 1.5); break; default: b.place(2, -4.4, 10, 0.4);
    } this.last.copy(b.pos); this.g.snapCam(); }
  /** The new body has to fit where the old one was. */
  private settle(b: Creature, s: StageDef, y: number) {
    const R = this.g.reef, p = b.pos, g = R.groundAt(p.x, p.z); p.y = Math.max(y, g + 0.03); b.vel.set(0, 0, 0); b.speed = 0; if (s.id === 'butterfly') { p.y = Math.max(g, 0) + 0.45; b.speed = b.m.cruise * 0.6; } if (s.line === 'blue-crab' && s.index) { b.paddling = p.y > g + 0.4; b.grounded = !b.paddling; if (!b.paddling) p.y = g + 0.034 * b.unitScale; }
    if (s.line === 'sea-turtle' && s.index) { const low = -(b.m.clear + b.m.radius) - 0.5; if (R.ter.height(p.x, p.z) > low) { const k = this.shore(low - 1); p.set(k.at.x, Math.max(k.at.y + b.m.clear + 0.1, -1.2), k.at.z); b.yaw = k.sea; } else p.y = Math.min(-0.5, Math.max(p.y, g + b.m.clear)); } this.last.copy(p); this.g.snapCam();
  }

  // ------------------------------------------------------------ the moment itself
  private party(b: Creature, s: StageDef) {
    const g = this.g, R = g.reef, z = Math.max(0.12, b.size); this.moment = 2.4; b.glow = 1; b.act = 1; for (let i = 0; i < 4; i++) R.rings.fire(1, b.pos, UP, 0, z * 0.4, z * (1.6 + i * 0.8), 1.5, [CY, GOLD, LEAF, '#FF9FD8'][i], i * 0.16, 0.9); R.pulses.fire(b.pos, z * 6, z * 14, GOLD, 1.1); g.audio.metamorphosis(s.index); g.feel('bloom'); g.journal.add(120); 
    g.hud.metamorphosis(s.name, LINES[s.line].name, s.index + 1, LINES[s.line].stages.length, s.takes ? s.blurb : `Fully grown. ${s.blurb}`);
  }
  private motes(b: Creature, n: number) { const F = this.g.reef.fx, z = Math.max(0.05, b.size); for (let i = 0; i < n; i++) F.emit(SPARK, b.pos.x + (Math.random() - 0.5) * z * 1.6, b.pos.y + (Math.random() - 0.2) * z, b.pos.z + (Math.random() - 0.5) * z * 1.6, 0, 0.04 + Math.random() * 0.08, 0, 0.004 + z * 0.02 * Math.random(), 0.9 + Math.random() * 0.6, 0.35); }
  /** Two threads of light winding up round the body. */
  private swirl(b: Creature, dt: number) {
    const F = this.g.reef.fx, z = Math.max(0.10, b.size), k = 1 - this.moment / 2.4, wet = b.pos.y < 0; for (let i = 0; i < Math.round(dt * 240); i++) for (const s of [0, Math.PI]) { const a = k * 16 + s + Math.random() * 0.4, r = z * (0.95 - 0.35 * k + Math.random() * 0.12), y = z * (-0.5 + 1.7 * ((k * 2.2 + Math.random() * 0.1) % 1)); F.emit(SPARK, b.pos.x + Math.cos(a) * r, b.pos.y + y, b.pos.z + Math.sin(a) * r, -Math.sin(a) * z * 0.9, z * 0.5, Math.cos(a) * z * 0.9, (0.012 + 0.02 * Math.random()) * Math.sqrt(z), 0.9 + Math.random() * 0.6, s ? 0.9 : 0.05); if (wet && Math.random() < 0.15) F.emit(BUBBLE, b.pos.x + Math.cos(a) * r, b.pos.y + y, b.pos.z + Math.sin(a) * r, 0, 0.4, 0, 0.006 * Math.sqrt(z) + 0.002, 1.2); }
  }
}
