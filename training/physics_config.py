"""Species physics for the ECHOTIDE trainer, mirroring the game's own TypeScript constants.

Every number is either copied from the file named beside it or marked DERIVED with the reasoning. When the game is
retuned, change it here too and retrain. Sources (line numbers as of commit d6366d0):

  MOTION  src/creatures/Creature.ts:22    cruise / boost / accel / turn / pitch, per form
  SCALE   src/creatures/ScaleTable.ts:20  metres, bodyRadius (Creature.ts:60 applies these over MOTION.size/radius)
  FEEL    src/creatures/Feel.ts:18        `hold`: share of the turning rate left at full speed
  DASHES  src/creatures/Dash.ts:6         burst speed (m/s), hold time (s), cooldown (s)
  VITALS  src/survival/Vitals.ts:9,13     dash 15, boost 8/s, restore 13/s, all out of 100
  ATTACKS src/creatures/HuntCore.ts:22    orca ram: stamina 0.15; HuntCore.step regenerates 0.105/s
  CHAIN   src/survival/FoodChain.ts:29    who hunts whom, and the heights each hunter can reach
  HUNT    src/creatures/PodHunt.ts        ring radius, seconds between strikes, hits needed, time limit
  SCHOOL  src/creatures/School.ts:42      bait-ball speeds and spacing

(src/creatures/wild.ts and src/survival/Predation.ts hold geometry and strike odds respectively, no kinematics.
src/game/OrcaCombat.ts re-exports HuntCore, which is where the orca fight's numbers live.)
"""
from __future__ import annotations

from dataclasses import dataclass

# --- Contract echotide-ai-v1 -------------------------------------------------
CONTRACT_VERSION = "echotide-ai-v1"
OBS_DIM = 32
ACTION_DIM = 4
SENSE_RANGE = 60.0      # R: metres that map to 1.0 in the observation (also FoodChain bird.sense)
DEPTH_NORM = 60.0       # obs[3]
RAY_RANGE = 20.0        # metres of clearance that read as fully clear in obs[26..31]
THROTTLE_MIN = 0.25     # action[2] = -1 -> 0.25 * max_speed
BURST_THROTTLE = 0.7    # above this the throttle is a boost and costs stamina
BURST_STAMINA = 0.2     # ...and is only available with more stamina than this (Vitals.ts WIND = 24/100)
SPECIAL_THRESHOLD = 0.5
MAX_PITCH = 1.2         # rad; Flight.ts steer() clamps to -1.2..1.0

# Written verbatim into manifest.json so that the browser side can check itself against it.
CONVENTIONS = {
    "headingFrame": "yaw only; [x, y, z] = [right, up, forward]; forward = (-sin yaw, 0, -cos yaw)",
    "absentTargetOrThreat": [0, 0, 0, 1],
    "absentAlly": [0, 0, 0, 0],
    "closingSpeed": "positive while the gap is shrinking, over own maxSpeed",
    "rayRangeMetres": RAY_RANGE,
    "senseRangeMetres": SENSE_RANGE,
    "yawAction": "positive increases yaw (turns left): Ctl.x = -action[0]",
    "pitchAction": "positive is nose up, a pitch rate: Ctl.y = action[1]",
    "throttle": "target speed = lerp(0.25, 1, (a + 1) / 2) * maxSpeed; a is capped at 0.7 when stamina <= 0.2",
    "special": "action[3] > 0.5 starts the species dash (DASHES) if off cooldown",
    "maxSpeed": "MOTION[form].boost",
    "decisionHz": 10,
}


@dataclass(frozen=True)
class SpeciesPhysics:
    name: str
    max_speed: float         # m/s, MOTION.boost: normalises the observation
    cruise_speed: float      # m/s, MOTION.cruise: spawn speed
    accel: float             # 1/s, exponential rate toward the wanted speed
    turn_rate: float         # rad/s at low speed
    turn_hold: float         # share of turn_rate left at max_speed (FEEL.hold)
    pitch_rate: float        # rad/s
    stamina_max: float       # contract unit: 1.0 is full
    stamina_drain: float     # per second of full boost
    stamina_regen: float     # per second at rest
    body_radius: float       # m
    metres: float            # m, nose to tail
    depth_min: float         # m, lowest y it goes to (0 = surface, negative = under water)
    depth_max: float         # m, highest y
    special_cooldown: float  # s between dashes
    special_speed: float     # m/s reached in a dash
    special_time: float      # s a dash holds
    special_cost: float      # stamina
    hits_to_take: int = 1    # clean strikes needed to bring it down
    air: bool = False        # lives above the surface


DRAIN, REGEN, DASH_COST = 0.08, 0.13, 0.15   # VITALS: COST.boost, RESTORE, COST.dash, over 100

ORCA = SpeciesPhysics(
    "orca", max_speed=13.0, cruise_speed=4.6, accel=1.7, turn_rate=1.05, turn_hold=0.80, pitch_rate=1.1,   # MOTION.orca, FEEL.orca
    stamina_max=1.0, stamina_drain=DRAIN, stamina_regen=0.105,                                            # HuntCore.step
    body_radius=1.02, metres=7.0, depth_min=-44.0, depth_max=-1.15,                                       # SCALE.orca; PodDefense clamp -44; OrcaSwarm roof 1.15
    special_cooldown=1.6, special_speed=18.0, special_time=0.42, special_cost=0.15)                       # DASHES.orca (= OrcaSwarm SPEED.ram); ATTACKS.lunge

SHARK = SpeciesPhysics(
    "shark", max_speed=12.5, cruise_speed=3.5, accel=2.4, turn_rate=1.45, turn_hold=0.62, pitch_rate=1.15,  # MOTION.shark, FEEL.shark
    stamina_max=1.0, stamina_drain=DRAIN, stamina_regen=REGEN,
    body_radius=0.80, metres=5.5, depth_min=-44.0, depth_max=-0.8,                                          # SCALE.shark
    special_cooldown=1.4, special_speed=18.0, special_time=0.36, special_cost=DASH_COST)                    # DASHES.shark

REEF_FISH = SpeciesPhysics(
    "reef_fish", max_speed=5.6, cruise_speed=1.7, accel=6.0, turn_rate=3.0, turn_hold=1.0, pitch_rate=2.2,  # MOTION.fish, FEEL.fish
    stamina_max=1.0, stamina_drain=DRAIN, stamina_regen=REGEN,
    body_radius=0.13, metres=0.40, depth_min=-44.0, depth_max=-0.15,                                        # SCALE.fish
    special_cooldown=0.9, special_speed=8.5, special_time=0.22, special_cost=DASH_COST)                     # DASHES.fish

SEABIRD = SpeciesPhysics(
    "seabird", max_speed=19.0, cruise_speed=10.5, accel=1.7, turn_rate=1.45, turn_hold=0.86, pitch_rate=1.35,  # MOTION.bird, FEEL.bird
    stamina_max=1.0, stamina_drain=DRAIN, stamina_regen=REGEN,
    body_radius=0.28, metres=1.5, depth_min=-1.3, depth_max=58.0,                                              # CHAIN.bird.reach low; Flight.ts eases off over 58 m
    special_cooldown=1.5, special_speed=27.0, special_time=0.40, special_cost=DASH_COST, air=True)             # DASHES.bird

INSECT = SpeciesPhysics(
    "insect", max_speed=4.4, cruise_speed=1.0, accel=7.0, turn_rate=2.8, turn_hold=1.0, pitch_rate=2.1,     # MOTION.dragonfly (the quicker of the two insects)
    stamina_max=1.0, stamina_drain=DRAIN, stamina_regen=REGEN,
    body_radius=0.04, metres=0.09, depth_min=0.07, depth_max=1.3,                                           # SCALE.dragonfly; Flight.ts cushion gap 0.07; DERIVED ceiling: it skims, at the very top of a leaping fish's reach
    special_cooldown=0.8, special_speed=8.0, special_time=0.20, special_cost=DASH_COST, air=True)           # DASHES.dragonfly

WHALE_CALF = SpeciesPhysics(
    "whale_calf", max_speed=9.5, cruise_speed=3.6, accel=0.8, turn_rate=0.66, turn_hold=0.66, pitch_rate=0.5,  # MOTION.whale; turn DERIVED: 0.46 / sqrt(0.48), a smaller body comes round sooner
    stamina_max=1.0, stamina_drain=DRAIN, stamina_regen=REGEN,
    body_radius=0.96, metres=7.2, depth_min=-44.0, depth_max=-1.0,                                             # SCALE.whale x 0.48, the calf scale in Reef.ts:138
    special_cooldown=2.4, special_speed=14.0, special_time=0.70, special_cost=DASH_COST, hits_to_take=4)       # DASHES.whale; hits DERIVED (PodHunt takes a shark in 3)

# The game has no seal and no tuna yet, so both are DERIVED from their nearest neighbours.
SEAL = SpeciesPhysics(
    "seal", max_speed=11.0, cruise_speed=4.0, accel=3.2, turn_rate=2.2, turn_hold=0.90, pitch_rate=1.9,     # DERIVED: MOTION.dolphin, a little slower and nimbler
    stamina_max=1.0, stamina_drain=DRAIN, stamina_regen=REGEN,
    body_radius=0.36, metres=2.0, depth_min=-44.0, depth_max=-0.4,                                          # DERIVED: SCALE.dolphin x 0.7
    special_cooldown=1.3, special_speed=15.0, special_time=0.36, special_cost=DASH_COST, hits_to_take=2)    # DASHES.dolphin timing; PodHunt.strike: vigor 0.55 a hit, so two

TUNA = SpeciesPhysics(
    "tuna", max_speed=9.2, cruise_speed=2.5, accel=5.0, turn_rate=2.4, turn_hold=0.95, pitch_rate=1.8,      # SCHOOL: herded top 4.2 + scare 5 = 9.2, calm top 2.5; turn DERIVED between fish and dolphin
    stamina_max=1.0, stamina_drain=DRAIN, stamina_regen=REGEN,
    body_radius=0.20, metres=1.2, depth_min=-44.0, depth_max=-0.7,                                          # SCHOOL roof -0.7; size DERIVED
    special_cooldown=1.1, special_speed=12.0, special_time=0.25, special_cost=DASH_COST)                    # DERIVED between DASHES.fish and .dolphin

SPECIES: dict[str, SpeciesPhysics] = {s.name: s for s in (ORCA, SEAL, TUNA, WHALE_CALF, SHARK, REEF_FISH, SEABIRD, INSECT)}

# --- Encounter rules ---------------------------------------------------------
MOUTH_REACH = 0.42       # Creature.mouth(): the mouth is this share of the length ahead of the middle
BODY_HALF = 0.38         # Ecosystem.touches(): half-length of the capsule that can be bitten
STRIKE_SLACK = 0.25 + 0.35  # Ecosystem.touches(): v.radius + 0.8 * a.radius + 0.25 + extra
STUN_TIME = 0.4          # HUNT: v.stun after a strike
STRIKE_WAIT = 1.9        # HUNT: seconds before the next orca goes in
TUNA_QUOTA = 3           # HUNT: strikes on the ball that end the hunt well
POD_LIMIT = 34.0         # HUNT: LIMIT, seconds before the pod gives up
POD_ROOM = 1.02 * 3.3    # OrcaSwarm ROOM: metres each orca keeps clear
FISH_LEAP = 0.6          # CHAIN.fish.reach high: how far out of the water a dash carries a fish
POD_MIN, POD_DEFAULT, POD_MAX = 4, 6, 12
