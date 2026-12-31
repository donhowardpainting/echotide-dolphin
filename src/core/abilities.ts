import type { Feel } from './Haptics';
import { CUSTOM, FORMS, type FormId } from './forms';
import { SENSES, SPECIMEN, type Coat, type Limb, type Plan } from './genome';

export type KitIcon = 'stun' | 'trap' | 'sense' | 'wave' | 'shield' | 'quake' | 'claw' | 'dive' | 'grab' | 'wind' | 'sand' | 'leap' | 'jaw' | 'up' | 'flash' | 'jet' | 'cloak' | 'call' | 'rush' | 'fish' | 'signature';
export type KitSound = 'burst' | 'veil' | 'bubbles' | 'rush' | 'quake' | 'shield' | 'strobe' | 'grab' | 'climb' | 'sense';
type Timed = [seconds: number, amount: number];

/**
 * What an ability does, as plain numbers. `src/game/Kits.ts` is the only place that reads them, for sea and land bodies alike.
 * Distances are metres, speeds m/s.
 */
export interface Fx {
  color: string; sound: KitSound; feel: Feel; /** How far it reaches. */ r?: number;
  /** Everyone in reach is dazed this long. */ stun?: number; /** ...or slowed, by a share of their speed. */ slow?: Timed; /** ...pushed away. */ knock?: number; /** ...frightened off. */ scare?: number; /** ...or drained of stamina. */ wound?: number;
  /** Unseen: anything after you forgets you, and stays that way. */ veil?: number; /** Nothing can hurt you. */ shield?: number; /** Quicker, by a share of your speed. */ haste?: Timed; /** Stamina back at once. */ heal?: number;
  /** A burst of speed, straight away. */ dash?: boolean; /** Out of the water, and a shockwave where you land. */ slam?: boolean; /** A bound on foot. */ hop?: number; /** Carried up (or down). */ lift?: Timed;
  /** Jaws or claws open. */ bite?: boolean; /** Catch the nearest thing ahead and haul it in. */ grab?: boolean; /** Prey and hunters glow and leave a trail. */ reveal?: number;
  /** The bait ball is gathered in front of you. */ herd?: boolean; /** Your own kind come. */ rally?: boolean; /** The ground splits. */ crack?: boolean; ink?: boolean; strobe?: boolean; dust?: number; bubbles?: number; shake?: number;
}
export interface Ability { name: string; icon: KitIcon; /** Seconds. */ cool: number; does: string; fx: Fx | null }
/** When a passive is at work. */
export type When = 'always' | 'kin' | 'school' | 'deep' | 'grip' | 'low' | 'dusk' | 'lift' | 'fast' | 'hurt';
export interface Passive { name: string; does: string; when: When; /** Shares: extra speed, faster cooldowns, damage ignored, stamina a second. */ speed?: number; cool?: number; armor?: number; regen?: number; /** Metres within which the living are lit, and small things lose their nerve. */ sense?: number; dread?: number; /** How much faster the dash refills. */ dash?: number }
export interface Kit { slots: [Ability, Ability, Ability]; passive: Passive }

const A = (name: string, icon: KitIcon, cool: number, does: string, fx: Fx): Ability => ({ name, icon, cool, does, fx });
/** The first slot is the animal's own voice or trick from before; its effect lives with the animal, and this is what the kit adds. */
const S = (cool: number, does: string, fx: Fx | null = null): Ability => ({ name: '', icon: 'signature', cool, does, fx });
const kit = (sig: Ability, tactical: Ability, ultimate: Ability, passive: Passive): Kit => ({ slots: [sig, tactical, ultimate], passive });

const CY = '#6CF6FF', GOLD = '#FFB84D', FOAM = '#BFF6FF', RED = '#FF6A4D', VIO = '#B78CFF', LEAF = '#7BE0A8', EARTH = '#FFB070';
const KITS: Partial<Record<FormId, Kit>> = {
  dolphin: kit(S(0.7, 'Sound out, and a picture of everything it touches', { color: CY, sound: 'sense', feel: 'sonar', reveal: 3, r: 22 }),
    A('Sonic Stun', 'stun', 7, 'A focused click that dazes everything close', { color: CY, sound: 'burst', feel: 'stun', r: 13, stun: 2.6, knock: 3, bubbles: 50, shake: 0.6 }),
    A('Breach Slam', 'leap', 11, 'Leap clear, then land with a shockwave', { color: FOAM, sound: 'rush', feel: 'rush', r: 15, slam: true, stun: 1.6, knock: 8 }),
    { name: 'Pod Slipstream', does: 'Swim 16% faster near another dolphin', when: 'kin', speed: 0.16 }),
  whale: kit(S(1.4, 'A song that gathers the school', { color: CY, sound: 'sense', feel: 'song', heal: 0.08 }),
    A('Bubble Net', 'trap', 10, 'A rising ring of bubbles corrals fish and slows hunters', { color: FOAM, sound: 'bubbles', feel: 'trap', r: 24, slow: [6, 0.6], herd: true, bubbles: 260 }),
    A('Fluke Quake', 'quake', 14, 'Twelve tonnes of tail throws everything back', { color: '#9FE6EE', sound: 'quake', feel: 'slam', r: 28, knock: 13, stun: 1.8, bubbles: 160, shake: 2.4 }),
    { name: 'Blubber Reserve', does: 'Takes a third less harm and recovers quickly', when: 'always', armor: 0.34, regen: 0.03 }),
  crab: kit(S(0.32, 'A snap that cracks like a shot', { color: GOLD, sound: 'burst', feel: 'strike', r: 1.4, knock: 1.2 }),
    A('Sand Burrow', 'sand', 8, 'Dig in: unseen and out of reach', { color: '#F2DFB6', sound: 'veil', feel: 'veil', veil: 4, shield: 4, dust: 40 }),
    A('Claw Uppercut', 'claw', 9, 'Spring up and fling what is in front', { color: GOLD, sound: 'burst', feel: 'slam', r: 2.6, hop: 1.5, knock: 5, stun: 1.8, dust: 16 }),
    { name: 'Sidestep Shell', does: 'Half of any harm glances off', when: 'always', armor: 0.5 }),
  manta: kit(S(0.7, 'Roll through the school', { color: '#F2DFB6', sound: 'rush', feel: 'pulse', haste: [1, 0.15] }),
    A('Glide Current', 'wind', 9, 'Ride your own current, and heal in it', { color: LEAF, sound: 'climb', feel: 'rush', haste: [5, 0.45], heal: 0.3, bubbles: 70 }),
    A('Wing Breaker', 'wave', 12, 'One huge wingbeat pushes the water away', { color: FOAM, sound: 'quake', feel: 'slam', r: 17, knock: 10, slow: [3, 0.5], bubbles: 110, shake: 1.2 }),
    { name: 'Filter Feeder', does: 'Stamina returns while gliding near the school', when: 'school', regen: 0.09, cool: 0.25 }),
  turtle: kit(S(0.7, 'Shell first, through anything', { color: LEAF, sound: 'rush', feel: 'dash', haste: [1, 0.2] }),
    A('Armored Tuck', 'shield', 9, 'Tuck in: nothing can hurt you', { color: LEAF, sound: 'shield', feel: 'shield', shield: 4.5, heal: 0.15 }),
    A('Shell Spin', 'wave', 11, 'A spinning charge that knocks hunters aside', { color: '#9FF0E0', sound: 'burst', feel: 'slam', r: 8, dash: true, knock: 9, stun: 1.6, bubbles: 60 }),
    { name: 'Ancient Carapace', does: 'Takes 45% less harm', when: 'always', armor: 0.45 }),
  fish: kit(S(0.32, 'The school bursts with you', { color: GOLD, sound: 'rush', feel: 'pulse', haste: [0.8, 0.2] }),
    A('Mirror Scatter', 'cloak', 8, 'Flash silver and vanish in the shoal', { color: '#E8F7FF', sound: 'strobe', feel: 'veil', veil: 4, r: 8, slow: [2, 0.4], strobe: true }),
    A('Coral Dart', 'rush', 7, 'Gone before the jaws close', { color: GOLD, sound: 'rush', feel: 'rush', dash: true, haste: [2.4, 0.6], shield: 0.8, bubbles: 24 }),
    { name: 'Safety in Numbers', does: 'Abilities return 40% faster beside other fish', when: 'kin', cool: 0.4 }),
  orca: kit(S(1.4, 'The pod turns to you, and hunts', { color: CY, sound: 'sense', feel: 'song', haste: [2, 0.12] }),
    A('Wave Wash', 'wave', 9, 'Push a wall of water ahead of the pod', { color: FOAM, sound: 'quake', feel: 'slam', r: 20, knock: 12, slow: [3.5, 0.5], bubbles: 130, shake: 1.2 }),
    A('Apex Lunge', 'jaw', 12, 'Full speed, jaws open, and no fear', { color: RED, sound: 'rush', feel: 'rush', dash: true, bite: true, haste: [2.5, 0.5], shield: 1.2, scare: 5, r: 12, bubbles: 60 }),
    { name: "Matriarch's Bond", does: 'Abilities return 35% faster with your pod', when: 'kin', cool: 0.35 }),
  shark: kit(S(0.7, 'A burst straight at the prey', { color: RED, sound: 'rush', feel: 'dash', haste: [1, 0.15] }),
    A('Blood Sense', 'sense', 10, 'Every living thing glows and leaves a trail', { color: RED, sound: 'sense', feel: 'sense', r: 60, reveal: 8 }),
    A('Frenzy Lunge', 'jaw', 11, 'Bite, and stay fast enough to bite again', { color: '#FF3B2F', sound: 'rush', feel: 'rush', dash: true, bite: true, haste: [4, 0.4], bubbles: 60, shake: 0.7 }),
    { name: 'Apex Scent', does: 'Prey within 26 m always glows faintly', when: 'always', sense: 26 }),
  bird: kit(S(0.7, 'Three hard beats', { color: FOAM, sound: 'rush', feel: 'pulse', haste: [1, 0.15] }),
    A('Gale Cry', 'wind', 9, 'A cry on the wind scatters what is below', { color: '#F7FBF9', sound: 'burst', feel: 'stun', r: 26, scare: 5, slow: [3, 0.4] }),
    A('Storm Climb', 'up', 10, 'Catch the gust and go straight up', { color: CY, sound: 'climb', feel: 'climb', lift: [2.2, 11], haste: [3, 0.3] }),
    { name: 'Ground Effect', does: 'Fly 15% faster low over the water', when: 'low', speed: 0.15 }),
  butterfly: kit(S(0.7, 'A shimmer of blue', { color: '#9FE0FF', sound: 'strobe', feel: 'pulse', heal: 0.05 }),
    A('Dust Veil', 'cloak', 8, 'Wing scales hang in the air and hide you', { color: '#9FE0FF', sound: 'veil', feel: 'veil', veil: 5, heal: 0.2, strobe: true }),
    A('Zephyr Lift', 'up', 9, 'Let the breeze take you', { color: LEAF, sound: 'climb', feel: 'climb', lift: [1.6, 2.2], haste: [3, 0.6] }),
    { name: 'Nectar Glow', does: 'Stamina is always returning', when: 'always', regen: 0.05 }),
  dragonfly: kit(S(0.7, 'Dart, stop, dart', { color: GOLD, sound: 'rush', feel: 'dash', haste: [0.8, 0.2] }),
    A('Compound Eyes', 'sense', 9, 'See everything move, all at once', { color: GOLD, sound: 'sense', feel: 'sense', r: 22, reveal: 7 }),
    A('Hawker Rush', 'rush', 8, 'Four wings, one direction', { color: '#FFD79A', sound: 'rush', feel: 'rush', dash: true, haste: [3, 0.8] }),
    { name: 'Four-Wing Control', does: 'The dash refills 70% faster', when: 'always', dash: 0.7 }),
  octopus: kit(S(0.7, 'A cloud of ink that lingers', { color: '#8A6FB0', sound: 'bubbles', feel: 'pulse', haste: [1, 0.2] }),
    A('Camo Cloak', 'cloak', 10, 'Take on the reef: hunters lose you', { color: '#D9B98A', sound: 'veil', feel: 'veil', veil: 7 }),
    A('Jet Squeeze', 'jet', 8, 'Boneless, through any gap, in a burst of ink', { color: '#FFC4A6', sound: 'bubbles', feel: 'rush', dash: true, ink: true, haste: [2, 0.5], shield: 1.2, bubbles: 60 }),
    { name: 'Eight-Arm Grip', does: 'On the seabed, abilities return 50% faster', when: 'grip', cool: 0.5, regen: 0.03 }),
  squid: kit(S(0.7, 'Colour runs down the body', { color: '#FFC9DC', sound: 'strobe', feel: 'pulse', haste: [1, 0.15] }),
    A('Hypno Pulse', 'flash', 8, 'Bands of colour hold them still', { color: '#FF8FD0', sound: 'strobe', feel: 'strobe', r: 12, stun: 2.4, strobe: true }),
    A('Ink Decoy', 'jet', 9, 'Leave your shape behind and jet away', { color: '#FFC9DC', sound: 'bubbles', feel: 'rush', ink: true, dash: true, veil: 3, bubbles: 40 }),
    { name: 'Startle Reflex', does: 'When weakened, swim 30% faster', when: 'hurt', speed: 0.3 }),
  'giant-squid': kit(S(1.4, 'The mantle empties at once', { color: CY, sound: 'bubbles', feel: 'dash', haste: [1, 0.15] }),
    A('Tentacle Grapple', 'grab', 9, 'Two long arms haul the nearest body in', { color: '#FF9A8A', sound: 'grab', feel: 'grab', r: 26, grab: true, wound: 0.3, bubbles: 50, shake: 0.8 }),
    A('Abyssal Flash', 'flash', 13, 'Living light in the dark blinds everyone', { color: CY, sound: 'strobe', feel: 'strobe', r: 30, stun: 3, reveal: 5, strobe: true, shake: 0.8 }),
    { name: 'Dinner-Plate Eyes', does: 'Below 15 m, everything within 32 m is lit', when: 'deep', sense: 32, cool: 0.2 }),
  lion: kit(S(1.2, 'Prey bolts and the pride rallies', { color: GOLD, sound: 'quake', feel: 'song', haste: [2, 0.12] }),
    A('Pounce Ambush', 'claw', 7, 'From nothing to full stretch, claws first', { color: GOLD, sound: 'rush', feel: 'rush', bite: true, dash: true, r: 5, stun: 1.2, dust: 24 }),
    A('Pride Command', 'call', 14, 'The pride comes, and everyone hits harder', { color: '#FFD75E', sound: 'climb', feel: 'rally', rally: true, haste: [6, 0.3], heal: 0.4, r: 30, slow: [4, 0.35] }),
    { name: "King's Aura", does: 'Near the pride: 30% less harm, faster cooldowns', when: 'kin', armor: 0.3, cool: 0.25 }),
  bat: kit(S(0.9, 'A picture made of echoes', { color: VIO, sound: 'sense', feel: 'sonar', reveal: 3, r: 26 }),
    A('Sonic Jam', 'stun', 7, 'A shriek no ear can work through', { color: VIO, sound: 'burst', feel: 'stun', r: 18, stun: 2.6, knock: 2 }),
    A('Night Flit', 'cloak', 8, 'A flick of the wing and you are gone', { color: '#8E6CFF', sound: 'veil', feel: 'veil', veil: 3.5, dash: true, haste: [3, 0.5] }),
    { name: 'Night Wings', does: 'Fly 20% faster in the dark', when: 'dusk', speed: 0.2 }),
  trex: kit(S(2.2, 'The ground answers', { color: '#FF7A3C', sound: 'quake', feel: 'song', r: 24, slow: [2, 0.3] }),
    A('Earthshaker', 'quake', 9, 'One stomp splits the ground and drops everything near', { color: EARTH, sound: 'quake', feel: 'slam', r: 24, stun: 2.4, knock: 9, crack: true, dust: 120, shake: 3.4 }),
    A('Bone Crusher', 'jaw', 11, 'Take hold, and close', { color: RED, sound: 'grab', feel: 'grab', r: 18, grab: true, bite: true, wound: 0.5, haste: [1.5, 0.4], shake: 1.4, dust: 20 }),
    { name: 'Apex Dread', does: 'Anything smaller within 16 m falters', when: 'always', dread: 16 }),
  velociraptor: kit(S(1.2, 'The pack closes on your target', { color: LEAF, sound: 'climb', feel: 'pulse', haste: [1.5, 0.15] }),
    A('Pounce Slash', 'claw', 6, 'Sickle claws, feet first', { color: LEAF, sound: 'rush', feel: 'rush', bite: true, dash: true, r: 5, wound: 0.25, slow: [3, 0.4], dust: 20 }),
    A('Feint Sprint', 'rush', 9, 'Break line, circle, strike', { color: '#BFFFD8', sound: 'veil', feel: 'rush', haste: [4.5, 0.55], veil: 2, dash: true }),
    { name: 'Pack Tactics', does: 'Run 15% faster beside another raptor', when: 'kin', speed: 0.15 }),
  pteranodon: kit(S(1.2, 'Fold the wings and fall', { color: '#F2DFB6', sound: 'rush', feel: 'dash', haste: [1.2, 0.12] }),
    A('Wing Gust', 'wind', 9, 'Six metres of wing flattens the ground below', { color: '#F2DFB6', sound: 'burst', feel: 'stun', r: 30, knock: 8, scare: 5, dust: 60, shake: 0.6 }),
    A('Thermal Climb', 'up', 10, 'Find the warm air and rise on it', { color: GOLD, sound: 'climb', feel: 'climb', lift: [3, 10], haste: [3, 0.2], heal: 0.2 }),
    { name: 'Thermal Rider', does: 'In rising air, abilities return twice as fast', when: 'lift', cool: 1, regen: 0.05 }),
  mosasaurus: kit(S(1.2, 'From below, before they see you', { color: '#9FE6EE', sound: 'rush', feel: 'dash', haste: [1, 0.12] }),
    A('Depth Drag', 'grab', 10, 'Seize it and take it down', { color: '#5FB7D6', sound: 'grab', feel: 'grab', r: 26, grab: true, wound: 0.4, lift: [1.1, -5], bubbles: 90, shake: 0.9 }),
    A('Leviathan Roll', 'wave', 13, 'Roll with the jaws shut and the sea goes with you', { color: FOAM, sound: 'quake', feel: 'slam', r: 24, bite: true, knock: 11, stun: 1.8, bubbles: 150, shake: 1.8 }),
    { name: 'Crushing Depth', does: 'Below 8 m, swim 15% faster and heal', when: 'deep', speed: 0.15, regen: 0.03 }),
  urchin: kit(S(1.2, 'Every spine stands out at once', { color: VIO, sound: 'shield', feel: 'shield', shield: 2.6, r: 0.9, knock: 1.6 }),
    A('Tube-Foot Hold', 'grab', 8, 'Hundreds of suckers grip the rock while you mend', { color: '#C9A2FF', sound: 'grab', feel: 'grab', shield: 3.5, heal: 0.35 }),
    A('Venom Bristle', 'stun', 12, 'Tiny stinging jaws between the spines drive off anything close', { color: '#E07BFF', sound: 'burst', feel: 'stun', r: 3, stun: 2.4, scare: 5, knock: 3 }),
    { name: 'Living Pincushion', does: 'Takes 60% less harm', when: 'always', armor: 0.6 }),
  'sea-lion': kit(S(0.8, 'A bark, and a roll to go with it', { color: '#E9D3B0', sound: 'burst', feel: 'pulse', haste: [1.2, 0.2], r: 12, scare: 2 }),
    A('Rookery Chorus', 'call', 9, 'Bark until the whole shore answers, and hunters think again', { color: GOLD, sound: 'burst', feel: 'song', r: 24, scare: 6, slow: [3, 0.4], heal: 0.2 }),
    A('Porpoise Slam', 'leap', 11, 'Out of the water and down with a slap', { color: FOAM, sound: 'rush', feel: 'rush', r: 12, slam: true, stun: 1.4, knock: 7 }),
    { name: 'Flipper Agility', does: 'The dash refills 60% faster', when: 'always', dash: 0.6 }),
  sardine: kit(S(0.6, 'Everyone near turns with you into one shining ball', { color: '#DDF3FF', sound: 'rush', feel: 'rally', r: 14, herd: true, haste: [1.2, 0.2] }),
    A('Silver Vortex', 'fish', 9, 'The ball spins round you, and hunters lose the one they wanted', { color: '#DDF3FF', sound: 'bubbles', feel: 'trap', r: 9, herd: true, veil: 5, shield: 3, slow: [4, 0.5], bubbles: 90 }),
    A('Mirror Flash', 'flash', 8, 'Ten thousand scales catch the sun', { color: '#F7FBF9', sound: 'strobe', feel: 'strobe', r: 11, stun: 1.8, strobe: true, dash: true }),
    { name: 'One of Thousands', does: 'Stamina and abilities return faster in the school', when: 'school', cool: 0.5, regen: 0.06 }),
  chicken: kit(S(0.9, 'A flurry of wings, and a few metres of air', { color: '#FFE2B0', sound: 'rush', feel: 'pulse', dust: 14 }),
    A('Scratch and Peck', 'claw', 6, 'Turn over the sand, and find something good', { color: GOLD, sound: 'grab', feel: 'strike', heal: 0.4, dust: 40 }),
    A('Alarm Cackle', 'call', 9, 'The loudest thing on the island', { color: RED, sound: 'burst', feel: 'stun', r: 14, scare: 5, slow: [3, 0.5], haste: [3, 0.3] }),
    { name: 'Free Range', does: 'Always 10% quicker on its feet', when: 'always', speed: 0.1 }),
  human: kit(S(1, 'Arms long, body still: a glide that costs no breath', { color: FOAM, sound: 'bubbles', feel: 'pulse' }),
    A('Calm the Heart', 'sense', 14, 'The dive reflex: your breath lasts, and the sea comes clear', { color: CY, sound: 'sense', feel: 'sense', r: 24, reveal: 7, heal: 0.3 }),
    A('Fin Sprint', 'rush', 9, 'Long fins, hard kicks', { color: '#BFF6FF', sound: 'rush', feel: 'rush', dash: true, haste: [3, 0.5], bubbles: 50 }),
    { name: 'Gentle Guest', does: 'Moves softly: stamina is always returning', when: 'always', regen: 0.04 }),
  jellyfish: kit(S(0.9, 'A wave of light from the rim, with a sting in it', { color: '#B9C8FF', sound: 'strobe', feel: 'pulse', r: 3.4, slow: [2, 0.5], strobe: true }),
    A('Sting Aura', 'stun', 8, 'A curtain of fine threads: nothing comes near', { color: '#D7A6FF', sound: 'veil', feel: 'stun', r: 5, stun: 2.6, scare: 4, shield: 2.4 }),
    A('Lunar Bloom', 'flash', 13, 'Glow like the moon on water and light the whole reef', { color: CY, sound: 'strobe', feel: 'strobe', r: 20, reveal: 7, heal: 0.4, strobe: true }),
    { name: 'Passive Recapture', does: 'Every pulse gives a little back', when: 'always', regen: 0.05 }),
  frog: kit(S(0.6, 'A tongue faster than a blink', { color: LEAF, sound: 'grab', feel: 'strike', r: 0.9, knock: 0.4 }),
    A('Spring Leap', 'leap', 5, 'Twenty body lengths in one jump', { color: LEAF, sound: 'climb', feel: 'rush', hop: 2.6, dash: true, dust: 12 }),
    A('Chorus Croak', 'call', 9, 'Fill the throat and let the whole shore know', { color: '#B8F0A0', sound: 'sense', feel: 'song', r: 12, scare: 4, heal: 0.3, reveal: 5 }),
    { name: 'Wet Skin', does: 'Breathes through it: stamina is always returning', when: 'always', regen: 0.05 }),
};

// ------------------------------------------------------------ engineered animals: a kit from the parts chosen
const LIMB: Record<Limb, Ability> = {
  fins: A('Riptide Fins', 'wave', 9, 'Fins sweep a current that throws others back', { color: CY, sound: 'quake', feel: 'slam', r: 15, knock: 9, slow: [3, 0.45], bubbles: 60, dust: 20 }),
  claws: A('Rending Claws', 'claw', 7, 'Claws first, and the wound slows them', { color: RED, sound: 'rush', feel: 'rush', r: 7, bite: true, dash: true, wound: 0.25, slow: [3.5, 0.45] }),
  wings: A('Wing Buffet', 'wind', 8, 'Broad wings beat everything flat', { color: '#F2DFB6', sound: 'burst', feel: 'stun', r: 18, knock: 7, scare: 4, dust: 30 }),
  tail: A('Tail Lash', 'quake', 8, 'The counterweight becomes the weapon', { color: GOLD, sound: 'burst', feel: 'slam', r: 11, stun: 2.2, knock: 8, shake: 0.8, dust: 20 }),
};
const PLAN: Record<Plan, Ability> = {
  swimmer: A('Torpedo Run', 'rush', 11, 'A streamlined body at full power', { color: CY, sound: 'rush', feel: 'rush', dash: true, haste: [4, 0.55], shield: 1, bubbles: 80 }),
  quadruped: A('Bounding Charge', 'leap', 10, 'Four legs, one leap, and whatever is in the way', { color: GOLD, sound: 'rush', feel: 'slam', hop: 4.6, dash: true, r: 9, knock: 8, stun: 1.4, dust: 40 }),
  flyer: A('Sky Lift', 'up', 10, 'Hollow bones and a hard downbeat', { color: FOAM, sound: 'climb', feel: 'climb', lift: [2.4, 9], haste: [3, 0.3] }),
  biped: A('Titan Stomp', 'quake', 12, 'All that weight on one foot', { color: EARTH, sound: 'quake', feel: 'slam', r: 18, stun: 2.2, knock: 8, crack: true, dust: 80, shake: 2.4 }),
};
const COAT: Record<Coat | 'bare', Passive> = {
  armor: { name: 'Living Plate', does: 'Armor turns aside 45% of harm', when: 'always', armor: 0.45 },
  stripes: { name: 'Broken Outline', does: 'Move 14% faster below half stamina', when: 'hurt', speed: 0.14, regen: 0.05 },
  glow: { name: 'Lure Light', does: 'Your light picks out life within 24 m', when: 'always', sense: 24 },
  scales: { name: 'Insulated Coat', does: 'Stamina is always returning', when: 'always', regen: 0.05 },
  bare: { name: 'Clean Lines', does: 'The dash refills 50% faster', when: 'always', dash: 0.5 },
};
function engineered(): Kit {
  const g = SPECIMEN.genome, sense = SENSES.find((s) => s.id === g.ability)!, coat = g.coat[0] ?? 'bare';
  return { slots: [{ name: FORMS.custom.ability || sense.action, icon: 'signature', cool: 1.2, does: sense.why, fx: { color: CUSTOM.predator ? RED : CY, sound: 'sense', feel: 'pulse', haste: [1, 0.12] } }, LIMB[g.limbs], PLAN[g.plan]], passive: COAT[coat] };
}
/** The three abilities and the passive of any animal; null for a star, a planet, a cell or an atom, which have powers of their own. */
export function kitOf(f: FormId): Kit | null {
  if (f === 'custom') return engineered(); const k = KITS[f]; if (!k) return null; if (!k.slots[0].name) k.slots[0].name = FORMS[f].ability; return k;
}
