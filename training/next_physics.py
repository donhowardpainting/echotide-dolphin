"""Species and rules for the five newer policies (next_envs.py), kept apart so that the first three still train on exactly what they did.

As in physics_config.py, every number is copied from the file named beside it or marked DERIVED. More sources:

  BUILDS   src/eras/Beast.ts:21           walk / run / burst / hold / cool / accel / turn / radius of the Cretaceous animals
  STYLE    src/eras/Beast.ts:37           `hold`: share of the turning rate left at full speed
  DIET     src/eras/EraEcology.ts:15      raptors hunt hadrosaurs; MENACE: they give way to a T-Rex
  EATS     src/core/foodChain.ts:12       sharks also take sea lions; sea lions take fish, sardines and squid
  STEALTH  src/creatures/Creature.ts:172  how camouflage and burrowing come and go; src/survival/Predation.ts:55 what they hide
  BREATH   src/animals/Locomotion.ts:98   one breath
"""
from __future__ import annotations

from dataclasses import asdict, dataclass

import physics_config as C

SWIM, AIR, LAND, BED = 0, 1, 2, 3      # how a body gets about: BED walks on the sea floor


@dataclass(frozen=True)
class Body(C.SpeciesPhysics):
    gait: int = SWIM
    sense: float = 24.0        # m, CHAIN.sense: how far off it notices food
    mouth: float = C.MOUTH_REACH
    bite_loss: float = 1.0     # share of its strength each clean strike on it takes
    dive_gain: float = 0.0     # m/s gained in a vertical dive, and lost in a vertical climb
    climb_loss: float = 0.0
    min_speed: float = 0.0     # m/s, below which wings do not hold it up
    stand: float = 0.0         # m, hip height
    shy: float = 24.0          # m at which it takes fright


def _of(base: C.SpeciesPhysics, **changes) -> Body:
    return Body(**{**asdict(base), **changes})


def _beast(name: str, walk: float, run: float, burst: float, hold: float, cool: float, accel: float, turn: float, style: float, radius: float, metres: float, **more) -> Body:
    """BUILDS row. Beast.walk() and .fly() turn a stick into speed with the same easing as Creature.ts, so the same integrator serves."""
    return Body(name, max_speed=run, cruise_speed=walk, accel=accel, turn_rate=turn, turn_hold=style, pitch_rate=1.25,             # Beast.fly(): y * 1.25
                stamina_max=1.0, stamina_drain=C.DRAIN, stamina_regen=C.REGEN, body_radius=radius, metres=metres,                   # VITALS
                special_cooldown=cool, special_speed=burst, special_time=hold, special_cost=C.DASH_COST, **more)


# --- wings
SEABIRD = _of(C.SEABIRD, depth_min=0.15, gait=AIR, sense=60.0, dive_gain=15.0, climb_loss=4.0, min_speed=5.5)                       # flyBird(): sink * 15 / 4, at least 5.5 m/s; cushion(): never lower than 0.5 - 0.35
PTERANODON = _beast("pteranodon", 11.0, 18.0, 25.0, 0.5, 1.6, 1.4, 1.25, 0.76, 0.6, 6.0, depth_min=0.38, depth_max=58.0, air=True,  # BUILDS, STYLE; fly(): gap 0.9 * sqrt(6 / 3) x 0.3; ceiling DERIVED: the seabird's (the game's is 118)
                    gait=AIR, sense=60.0, mouth=0.2, dive_gain=15.3, climb_loss=4.4, min_speed=6.05)                                # fly(): run * 0.85, walk * 0.4, walk * 0.55; sense DERIVED: the seabird's
# --- legs
RAPTOR = _beast("velociraptor", 3.0, 10.5, 15.0, 0.4, 1.1, 6.0, 4.2, 0.82, 0.32, 2.0, depth_min=0.0, depth_max=0.0,                 # BUILDS, STYLE
                gait=LAND, sense=28.0, mouth=0.40, bite_loss=0.72, stand=0.52, shy=15.0)                                            # CHAIN; EraEcology.wound(): 0.36 * clamp(sqrt(12 / 2), 0.4, 2); FEAR.velociraptor.trex
HADROSAUR = _beast("hadrosaur", 1.5, 7.6, 9.0, 0.5, 3.0, 1.8, 1.4, 0.72, 1.0, 9.0, depth_min=0.0, depth_max=0.0,                    # BUILDS; STYLE default 0.72
                   gait=LAND, mouth=0.40, bite_loss=0.36 * (2 / 9) ** 0.5, stand=2.08, shy=14.0)                                    # wound(): 0.36 * sqrt(2 / 9); FEAR.hadrosaur.velociraptor
YOUNG_HADROSAUR = _of(HADROSAUR, name="young_hadrosaur", body_radius=0.62, metres=5.58, stand=1.29, bite_loss=0.36 * (2 / 5.58) ** 0.5)   # EraWorld.ts:52: every third one is 0.62 of the size
TREX = _beast("trex", 4.2, 9.0, 13.0, 0.6, 2.0, 1.9, 1.35, 0.5, 1.5, 12.0, depth_min=0.0, depth_max=0.0,                            # BUILDS, STYLE
              gait=LAND, sense=20.0, mouth=0.40, stand=3.26)                                                                        # sense DERIVED: MENACE reach 13 + 2 m, and a stride more (it sees 46 m but has its own prey)
# --- fins (MOTION, FEEL, SCALE, DASHES throughout; the shallowest each goes is DERIVED where not noted: about twice its own thickness)
SHARK = _of(C.SHARK, sense=34.0)                                                                                                     # CHAIN.shark.sense
FISH = _of(C.REEF_FISH)
SARDINE = Body("sardine", max_speed=6.4, cruise_speed=1.9, accel=7.0, turn_rate=3.4, turn_hold=1.0, pitch_rate=2.4,                  # MOTION, FEEL
               stamina_max=1.0, stamina_drain=C.DRAIN, stamina_regen=C.REGEN, body_radius=0.045, metres=0.20, depth_min=-44.0, depth_max=-0.15,   # SCALE; roof DERIVED: the reef fish's
               special_cooldown=0.8, special_speed=9.0, special_time=0.20, special_cost=C.DASH_COST)                                # DASHES
SQUID = Body("squid", max_speed=11.5, cruise_speed=4.4, accel=3.2, turn_rate=2.0, turn_hold=0.64, pitch_rate=1.7,
             stamina_max=1.0, stamina_drain=C.DRAIN, stamina_regen=C.REGEN, body_radius=0.15, metres=1.0, depth_min=-44.0, depth_max=-0.3,
             special_cooldown=1.1, special_speed=16.0, special_time=0.36, special_cost=C.DASH_COST)
TURTLE = Body("turtle", max_speed=4.2, cruise_speed=1.5, accel=1.8, turn_rate=1.3, turn_hold=0.84, pitch_rate=1.1,
              stamina_max=1.0, stamina_drain=C.DRAIN, stamina_regen=C.REGEN, body_radius=0.39, metres=1.2, depth_min=-44.0, depth_max=-0.3,
              special_cooldown=1.5, special_speed=6.6, special_time=0.42, special_cost=C.DASH_COST, bite_loss=0.6)                  # Ecosystem BITES.shark.turtle = 2; 0.6 DERIVED: two bites within five seconds, or it recovers
SEA_LION = Body("sea_lion", max_speed=11.5, cruise_speed=4.2, accel=3.4, turn_rate=2.3, turn_hold=0.95, pitch_rate=2.1,
                stamina_max=1.0, stamina_drain=C.DRAIN, stamina_regen=C.REGEN, body_radius=0.30, metres=2.2, depth_min=-44.0, depth_max=-0.24,    # Creature.swim(): afloat at radius * 0.8
                special_cooldown=1.2, special_speed=16.0, special_time=0.38, special_cost=C.DASH_COST, bite_loss=0.6)               # bites DERIVED: as a turtle, two
HUNTED_SEA_LION = _of(SEA_LION, name="hunted_sea_lion", bite_loss=1.0)                                                               # DERIVED: to the shark that learns, one clean bite. It is nearly as fast and turns better, so two never came
DOLPHIN = Body("dolphin", max_speed=14.5, cruise_speed=5.4, accel=2.8, turn_rate=1.85, turn_hold=0.94, pitch_rate=1.75,
               stamina_max=1.0, stamina_drain=C.DRAIN, stamina_regen=C.REGEN, body_radius=0.47, metres=2.8, depth_min=-44.0, depth_max=-0.4,
               special_cooldown=1.3, special_speed=20.0, special_time=0.36, special_cost=C.DASH_COST)
# --- the reef floor
OCTOPUS = Body("octopus", max_speed=6.2, cruise_speed=2.3, accel=3.4, turn_rate=1.9, turn_hold=0.72, pitch_rate=1.6,
               stamina_max=1.0, stamina_drain=C.DRAIN, stamina_regen=C.REGEN, body_radius=0.17, metres=1.0, depth_min=-44.0, depth_max=-0.3,
               special_cooldown=1.3, special_speed=10.0, special_time=0.38, special_cost=C.DASH_COST, sense=8.0, shy=5.5)           # CHAIN.octopus; SHY.octopus
CRAB = Body("crab", max_speed=1.6, cruise_speed=0.74, accel=7.5, turn_rate=5.0, turn_hold=1.0, pitch_rate=0.0,                       # scurry(): 7.5/s, any direction at once, so the turn is DERIVED and yaw is the way it is going
            stamina_max=1.0, stamina_drain=C.DRAIN, stamina_regen=C.REGEN, body_radius=0.05, metres=0.12, depth_min=-44.0, depth_max=-0.1,
            special_cooldown=0.9, special_speed=3.1, special_time=0.24, special_cost=C.DASH_COST, gait=BED, shy=3.6)                # SHY.crab

# --- rules -------------------------------------------------------------------
LAND_SLACK = 0.3 + 0.5          # EraEcology.touches(): + 0.3 + extra (0.5 while hunting)
VIGOR_DOWN, VIGOR_REGEN = 0.05, 0.05      # EraEcology.hunt(), Beast.step()
BITE_WAIT = 1.6                 # EraEcology.hunt(): w.wound, seconds before the same animal bites again
CHASE_TIME, REST_TIME = 8.0, 8.0          # Ecosystem.hunt(): gives up after 8 s; the rest is DERIVED (the game waits 12-24 s, longer than most episodes)
PACK_MIN, PACK_DEFAULT, PACK_MAX = 3, 5, 6                # EraWorld DENS: five raptors, six with the player; the least is DERIVED
RING = 10.5 + 2.0               # EraEcology.hunt(): the pack settles this far out, plus half the prey's length

SNATCH_HEIGHT = 1.4             # Ecosystem.hunt(): the bird snatches when it is this low
SNATCH_REACH = 3.0              # m, level. DERIVED: the game allows 9 m and rolls a 0.7 chance; a third of that has to be aimed
SNATCH_DEPTH = -2.0             # m. DERIVED: CHAIN.bird.reach is -1.3 and fades over 5.5
SKY_HEIGHT = 12.0               # m, back up and away. DERIVED: the game sends it to 18 m for 2.6 s
CLIMB_AHEAD, CLIMB_TO = 40.0, 18.0        # Ecosystem.hunt(): where it goes with its catch
CIRCLE_HEIGHT, CIRCLE_RADIUS = 14.0, 14.0 # DERIVED: between the stalking height (9) and the flock's (20-30); a turn it can hold (19 / 1.45)
WARY_OF_SHARKS = 15.0           # Ecosystem.ts:232: `room`, before it is known to be hunting
WARY_OF_WINGS = 7.0             # m at which a fish sees what is coming down. DERIVED: the surface hides it until late

BREATH_SECONDS, BREATH_LOW, BREATH_DEPTH = 80.0, 0.16, 0.42       # BREATH, breathe(); the game gives it to free divers only: for sea lions it is DERIVED
BREATH_CARE = 0.40              # share of a breath below which going up starts to pay. DERIVED: comfortably before BREATH_LOW

VEIL, COVER, STILL = 0.93, 0.75, 0.42     # Predation.ts: what camouflage and cover take off, and what is left to see of something that is not moving
HOLD_THROTTLE = -0.8            # action[2] at or below this: stop, hold on and hide. DERIVED: the contract's slowest is a quarter of full speed, and nothing hides at that
QUIET_TIME, HUSH_IN, HUSH_OUT = 1.2, 2.2, 8.0   # moods(): the octopus
BURY_IN, BURY_OUT = 5.5, 16.0             # dig(): the crab
HIDDEN = 0.7                    # Creature.stealth
HUSH_HEIGHT = 0.9               # moods(): near enough to the ground to match it
MORSEL = 0.35                   # m from a scrap of food at which a crab has it. DERIVED (Vitals.forage() feeds it for being there)
CRAB_MEAL = 2                   # scraps that make a good outing. DERIVED

# What an integrator has to know beyond CONVENTIONS; written into each policy's manifest entry. obs and action keep their shapes.
NOTES = {
    "raptor_dive": {
        "forms": {"hunters": ["bird", "pteranodon"], "prey": ["fish", "sardine"]}, "role": 1,
        "target": "nearest fish above -2 m if there is one, else nearest fish; once it has a fish, a point 40 m ahead at y = 18",
        "threat": None, "allies": "other birds of the flock", "special": "dash (DASHES.bird / BUILDS.pteranodon)",
        "rays": "castRays(..., flies = true)", "maxSpeed": "MOTION.bird.boost / BUILDS.pteranodon.run",
    },
    "raptor_pack": {
        "forms": {"hunters": ["velociraptor"], "prey": ["hadrosaur"], "threats": ["trex"]}, "role": 1,
        "target": "the hadrosaur the pack is after", "threat": "nearest T-Rex", "allies": "the two nearest raptors; centroid is the rest of the pack",
        "y": "metres above the ground under it, not above the sea", "special": "pounce", "pitchAction": "ignored on land",
        "rays": "castRays(..., flies = true) with ground heights measured from the animal's own ground", "maxSpeed": "BUILDS.velociraptor.run",
    },
    "shark_hunt": {
        "forms": {"hunters": ["shark"], "prey": ["fish", "turtle", "squid", "sea-lion"]}, "role": 1,
        "target": "nearest prey", "threat": None, "allies": None, "special": "lunge (DASHES.shark)", "rays": "castRays(..., flies = false)", "maxSpeed": "MOTION.shark.boost",
    },
    "sea_lion_hunt": {
        "forms": {"hunters": ["sea-lion"], "prey": ["fish", "sardine", "squid"], "threats": ["shark"]}, "role": 1,
        "target": "nearest prey", "threat": "nearest shark", "allies": "the other sea lion", "obs24": "breath left, 0..1 (instead of the centroid)", "obs25": "0",
        "special": "dash (DASHES.sea-lion)", "rays": "castRays(..., flies = false)", "maxSpeed": "MOTION.sea-lion.boost",
    },
    "reef_stealth": {
        "forms": {"hunters": ["octopus"], "foragers": ["crab"], "threats": ["shark", "dolphin", "octopus (to a crab)"]}, "role": "octopus 1, crab -1",
        "target": "octopus: nearest crab. Crab: the scrap of food or patch of reef it is making for", "threat": "nearest animal that eats it", "allies": "others of its kind",
        "obs24": "how well hidden, 0..1 (octopus: hush; crab: buried) (instead of the centroid)", "obs25": "cover, 0..1: beside coral or rock",
        "throttle": "at or below -0.8: stop and hide (octopus camouflages, crab digs in); above it, as everywhere else",
        "special": "octopus: jet; crab: dash", "pitchAction": "ignored by the crab", "yaw": "crab: the way it is going, not the way its shell faces",
        "rays": "castRays(..., flies = false)", "maxSpeed": "MOTION.octopus.boost / MOTION.crab.boost",
    },
}
