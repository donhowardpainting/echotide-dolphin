# ECHOTIDE

Become anything, from a star to an atom. You open mid-swim as a dolphin over a sunlit reef; get close to a creature, press `E`, and you are it, while the body you left keeps living. Leap and flip, hunt with the orcas, crawl the reef as an octopus, light up the deep as a giant squid, fly over the island as a seabird, land in the meadow as a butterfly, and travel between five coasts. Then change the time: prowl the savanna as a lion, map a cave by echo as a bat, or be a T-Rex, a raptor, a pteranodon or a mosasaur 66 million years ago. Or design an animal of your own and see whether it survives. Vite, TypeScript, Three.js, GLSL and Web Audio. Every mesh, texture and sound is procedural.

    npm install && npm run dev
    npm run typecheck && npm run build && npm run test:e2e

## Play

| Key | Does |
| --- | --- |
| `WASD` / arrows | Move the way the key points on the screen: `W` is away from the camera, `D` is screen right |
| Mouse drag | Turn the camera. Swimmers follow its slope, so looking down and pressing `W` dives |
| `Space` `Q` `R` | The three abilities of the animal you are: signature, tactical, ultimate |
| `N` or `Page Down` / `T` | Dive / rise (swimmers). `F` also rises for anything that does not hunt |
| `F` | Bite (shark, orca) or lash (giant squid). Dashing into prey strikes too |
| `Shift` | Dash. Hold for speed (crab: run). Tap twice to breach |
| `Space` | Dash plus the ability of the current form. In the air: flip |
| `E` / click the reticle | Become the highlighted creature |
| `Z` / `X` / wheel | Dive to a smaller scale / rise to a larger one |
| `1`-`7` / click the rail | Star, planet, whale, dolphin, crab, plankton, atom |
| `C` / Globe or biome button | Tap to travel to another era, biome or country (`1`-`5` a country, `6` savanna, `7` Cretaceous). Hold `C` to whistle for your pod or pack |
| `H` / chevron | Widen the rail: full names, every size, a guide button each |
| `V` / feed button | Wild feed: Whisper, Stream, Off |
| `I` / book or `i` on the rail | Field guide for the animal you are |
| `L` / Lab button | Creature Lab |
| `J` `M` `Backspace` | Journal, sound on or off (remembered), reset |
| `G` / compass button | Explorer's Log: collectibles, landmarks and activities |
| `` ` `` | God mode (it was `G` before version 11). `,` and `.` choose on its bar, `Enter` uses |
| `B` | Abyssal dark, on and off |
| `P` / camera button | Photo Mode. Right after a perfect dodge, become the animal that missed you |
| `Y` | Call a Leviathan. `U` aims at its weak points in turn |
| `K` / cup button | Trophy Reef: milestones, trails, auras, crowns and titles |
| `O` / `v11` badge | What's New |
| Atom, planet, star | `F` or click uses the chosen power (atom: smash), `[` and `]` choose one, `E` forges in the atom, hold `Q` / `T` to haul the Moon in / out |

**Savanna and Cretaceous**: `Space` is the ability alone (roar, echolocation, ground roar, pack call, dive-swoop, ambush surge), `Shift` dashes and then sprints, and `F` pounces, bites, leaps or snatches.

| Animal | Do this |
| --- | --- |
| Lion | `N` to crouch and stalk, again to stand (on a phone, push the stick gently), `F` to pounce, `Space` to roar: prey bolts and the pride rallies |
| Bat | `Space`, `F` or `N` sends an echo that lights the cave and its moths. Fly into a lit moth to eat it |
| T-Rex | `F` clamps the jaws, `Space` shakes the ground |
| Velociraptor | `F` leaps, `Space` calls the pack onto your target |
| Pteranodon | Circle over the volcano for lift, `Space` folds the wings and falls |
| Mosasaurus | `N` / `T` dive and rise, `F` strikes, `Space` surges |

**Field guide**: era, habitat, diet, real numbers, the evolutionary superpower and why it evolved, for every form. Notes in it are written by doing: roar, catch a moth by echo, hunt with the pack.

**Creature Lab**: pick a body plan, limbs, coat, an ability, a colour and a size. Speed, agility, armor, energy cost and the fit for each biome follow from the choices (`src/core/genome.ts`), so every gain costs something. *Drop into Wild* makes you that animal; small prey runs from a big predator, and rivals stand or back off by how dangerous it looks.

**The rail** (`src/ui/Rail.ts`): one column on the right for every scale and every body, largest at the top. It holds the seven rungs from star to atom, everyone who lives where you are, and everyone you have been. Click one to be it. On a phone it is the animal button at the top right, which opens a drawer.

**Wild feed** (`src/ui/Feed.ts`, `src/game/Chronicle.ts`, `src/game/Voices.ts`): what is happening around you and what the animals might make of it. *Whisper* shows the latest line or two and lets them fade, *Stream* is the whole log with All / Events / Voices and a count of hunts near you, prey you have eaten, forms and field notes, *Off* is one small button. A voice is always a real animal nearby: what it says depends on its AI state, and the distances, directions and names in it are measured.

**Wildlife**: the reef has a food web (`src/creatures/Ecosystem.ts`). Now and then a shark stalks the reef fish, a gull dives, an octopus inks and flees; the rest of the time they cruise, feed and school. Hits cost stamina; run out and you are driven off.

- *Eating*: as a shark, orca, giant squid or engineered predator, bite prey to eat it. Small prey takes one bite, turtles and mantas two. It restores stamina and the dash, and another of its kind moves in far away later.
- *Orcas*: a hungry pod rings its prey, closes in, then takes turns while the others hold the gaps (`PodHunt.ts`). As an orca, `Space` calls the pod to hunt with you. Sharks add up what they are facing: near orcas they drop a hunt, keep their distance or run.
- *The calf*: loiter near it as a shark and the pod flanks and blocks you; stay, and it rams. Bite, and there is no warning (`PodDefense.ts`). The matriarch keeps herself between you and the calf. `?checkpoint=shark-pod` starts you behind it.
- *On land* (`src/eras/EraEcology.ts`): lionesses and raptors pick a straggler, spread out round it and only then charge. Raptors break off when a T-Rex comes close; hyenas give up when the pride outweighs them.

**Tricks** (dolphin, orca, whale, manta): hold a direction as you press `Space` in the air. Up is a backflip, down a frontflip, sideways a barrel roll then a 360, diagonal a corkscrew; no direction cycles through them. Press again to chain.

**Countries**: Bahamas, Japan, Norway, Brazil, Australia. Each has its own water, sky, island, landmark and wildlife. On the ocean planet, click a beacon, or turn the globe and dive.

Winged forms fly like a glider instead: `W` climbs, `S` dives, `A` and `D` bank, and a drag steers.

**Dash**: every sea, shore and sky body has one, with its own speed and recharge (`src/creatures/Dash.ts`). The bar under the name, or the ring round the touch button, shows the recharge. Holding boost and pushing ahead near the surface turns into a leap for anything that can breach.

**Octopus, squid, giant squid**: the octopus walks on its arms over anything on the seabed, lets go to jet when you boost, dash or rise, and settles again when you slow down; its ability is a lingering ink cloud. The squid flashes its colours. The giant squid patrols the canyon and has a jet burst.

Touch: put a thumb anywhere on the left half to move, drag on the right to look (and aim up or down). Bottom right, the big button is Bite for hunters and the ability for everyone else; Dash is beside it (tap to dash, hold for speed, tap twice to breach) and Become appears above. Along the top: travel, the rail, and a menu with the Lab, journal and sound.

**Scales affect each other** (`src/core/WorldState.ts`). What you do at one is there at all the others until you undo it or reset, and the badge by your name says what is at work.

| Scale | Do this | And below |
| --- | --- | --- |
| Atom | Steer the electron, `Space` pulls particles in, `F` smashes them for charge, then forge | **P**: a neon night reef and longer sonar. **Fe**: seafloor vents that lift you and recharge the dash. **C**: bigger hunters in every era. **Au** (3 pieces of cosmic gold): a relic that strengthens everything |
| Planet | Haul the Moon, spin a hurricane, drop a meteor, crack the plates, ice age or tropical bloom | Rogue waves and higher leaps, storm light and rain, burning sky, vents and tremors, new weather and colour everywhere |
| Star | Slingshot its worlds, whip a flare at the planet, build pressure to a supernova | Auroras and supercharged animals; the supernova rains the gold into the atom |

**Fights** (`src/game/Combat.ts`): a hunter at the top coils before it strikes, with a ring closing on it. Dash (`Shift`, `Space` or `B` on the controller) as it lands and time stops: click to counter, or `P` to become it. Lose, and it takes your Echo Mark and a name; hit your Nemesis three times to get it back. Hold `C` to call bonded animals and your own kind in to help. *Mutations* come from all of this, and God mode lends you every one.

**Abyssal dark**: the light goes out and each ping draws the world in contours.

**Sound** (`src/audio/voices.ts`): voices are modelled as a source (vocal folds, clicks, song) sent through the resonances of a throat. Everything is heard through a hydrophone that is muffled and warm under water and opens as you surface.

Use abilities at all seven scales, less than a minute apart, for the full resonance.

## Biomes, Leviathans, trophies and photos

**Biomes** (versions 9 and 10, `src/core/biomes.ts`, `src/worlds/Biomes.ts`). Four places in the one sea. Swim between them, or use the biome button under your name. Water, fog, sunbeams, caustics, drifting life and the sound of the place all blend as you cross.

| Biome | Where | What it does |
| --- | --- | --- |
| Sunlit Coral Shallows | Where you start | Branching coral, schools and strong light |
| Kelp Forest Canyon | Behind the start, to the south | Two fast lanes of water run down the canyon, one each way |
| Bioluminescent Abyss | East, over the edge | Thermal vents lift you, restore stamina and bring abilities back four times as fast |
| Sunken Shipwreck Trench | Far to the north | Crates and barnacle crystals burst into lights worth mastery experience. Break them with any ability, a bite or a dash. They wash back in after a minute |

**Leviathans** (`src/game/Leviathan.ts`). After three and a half minutes in the sea, and every few minutes after that, one comes for you; `Y` calls one at once. Its three weak points light up, with a ring and a roar, before every blow. Any of the three abilities, or a bite, landed then does far more harm, breaks the blow and staggers it. Dash through a blow you cannot stop. At half health it gets faster. It can wound you but never finish you, and it leaves if you swim well away.

| Leviathan | Home | Blows |
| --- | --- | --- |
| Colossal Kraken | Shipwreck Trench | Tentacle Sweep, Ink Vortex |
| Ancient Megalodon | Kelp Canyon | Charging Lunge, Shockwave Bite |
| Abyssal Leviathan | Glowing Abyss | Abyssal Beam, Vortex Surge |

In the shallows they take turns. Beating one is worth 140 mastery experience.

**Trophy Reef** (`src/core/trophies.ts`). Twenty-five milestones for biomes found, Leviathans beaten, mastery ranks, abilities that reached something, photos, collectibles, landmarks and activities. They open six trails, auras, crowns and titles, all only for show. Cyan Biolume and Tidal Shimmer are yours from the start. Also reached from the Creature Lab and the field guide. Kept in `localStorage` (`echotide.trophies`).

**Activities** (`src/core/activities.ts`, `src/worlds/Activities.ts`). Two to four for every animal: hoops of spray for a dolphin, silver darts for a shark, waymarks for a lion to roar at. The rules are one line each, and `src/game/Explorer.ts` works out what the body is doing. The pill under the crest shows one of them; press it for the next. Each can be done again for less mastery.

**Collectibles and landmarks** (`src/core/collectibles.ts`). 32 hidden things and 11 named places across four biomes, the savanna and the Cretaceous. They glow and chime when you are close. The Explorer's Log (`G`) gives a hint for each one still missing. Kept in `localStorage` (`echotide.collection`, `echotide.activities`).

**Photo Mode** (`src/game/Photo.ts`). The animals stop; water and light go on. Drag, `WASD` or arrows orbit, wheel or `Q` `E` zoom, `1`-`5` choose a look (Natural, Blue Planet Vivid, Golden Reef, Biolume Noir, Abyssal Neon), `H` hides the controls, `Space` saves a PNG signed `ECHOTIDE v11`, `Esc` leaves. It works in the sea and the eras, not at the cosmic scales.

Shake and stopped time are cut to a trace for anyone who has asked their system for reduced motion.

## Abilities and mastery

Every animal has three abilities and a passive, shown in the bar at the foot of the screen. Click or tap a slot, or use `Space` `Q` `R`, or `X` `Y` `RB`. The ring fills as an ability comes back, and the dot beside the passive is lit while it is at work.

| Animal | Signature | Tactical | Ultimate | Passive |
| --- | --- | --- | --- | --- |
| Dolphin | Sonar | Sonic Stun, 7 s | Breach Slam, 11 s | Pod Slipstream: swim 16% faster near another dolphin |
| Humpback Whale | Whale song | Bubble Net, 10 s | Fluke Quake, 14 s | Blubber Reserve: takes a third less harm and recovers quickly |
| Reef Crab | Claw snap | Sand Burrow, 8 s | Claw Uppercut, 9 s | Sidestep Shell: half of any harm glances off |
| Manta Ray | Barrel sweep | Glide Current, 9 s | Wing Breaker, 12 s | Filter Feeder: stamina returns while gliding near the school |
| Sea Turtle | Shell dash | Armored Tuck, 9 s | Shell Spin, 11 s | Ancient Carapace: takes 45% less harm |
| Reef Fish | School burst | Mirror Scatter, 8 s | Coral Dart, 7 s | Safety in Numbers: abilities return 40% faster beside other fish |
| Killer Whale | Pod call | Wave Wash, 9 s | Apex Lunge, 12 s | Matriarch's Bond: abilities return 35% faster with your pod |
| Shark | Hunt burst | Blood Sense, 10 s | Frenzy Lunge, 11 s | Apex Scent: prey within 26 m always glows faintly |
| Seabird | Wing boost | Gale Cry, 9 s | Storm Climb, 10 s | Ground Effect: fly 15% faster low over the water |
| Butterfly | Shimmer | Dust Veil, 8 s | Zephyr Lift, 9 s | Nectar Glow: stamina is always returning |
| Dragonfly | Dart | Compound Eyes, 9 s | Hawker Rush, 8 s | Four-Wing Control: the dash refills 70% faster |
| Octopus | Ink cloud | Camo Cloak, 10 s | Jet Squeeze, 8 s | Eight-Arm Grip: on the seabed, abilities return 50% faster |
| Squid | Colour flash | Hypno Pulse, 8 s | Ink Decoy, 9 s | Startle Reflex: when weakened, swim 30% faster |
| Giant Squid | Jet burst | Tentacle Grapple, 9 s | Abyssal Flash, 13 s | Dinner-Plate Eyes: below 15 m, everything within 32 m is lit |
| Lion | Roar | Pounce Ambush, 7 s | Pride Command, 14 s | King's Aura: near the pride: 30% less harm, faster cooldowns |
| Bat | Echolocation | Sonic Jam, 7 s | Night Flit, 8 s | Night Wings: fly 20% faster in the dark |
| T-Rex | Ground roar | Earthshaker, 9 s | Bone Crusher, 11 s | Apex Dread: anything smaller within 16 m falters |
| Velociraptor | Pack call | Pounce Slash, 6 s | Feint Sprint, 9 s | Pack Tactics: run 15% faster beside another raptor |
| Pteranodon | Dive-swoop | Wing Gust, 9 s | Thermal Climb, 10 s | Thermal Rider: in rising air, abilities return twice as fast |
| Mosasaurus | Ambush surge | Depth Drag, 10 s | Leviathan Roll, 13 s | Crushing Depth: below 8 m, swim 15% faster and heal |

A **Creature Lab** animal builds its kit from its parts: the chosen ability is the signature, limbs give the tactical one (Riptide Fins, Rending Claws, Wing Buffet, Tail Lash), the body plan the ultimate (Torpedo Run, Bounding Charge, Sky Lift, Titan Stomp) and the coat the passive.

**Mastery** is kept for each species in `localStorage` (`echotide.mastery`). Abilities earn experience, more for each animal they reach; so do using a different ability within 3.5 s of the last (a combo), hunting, breaching, a perfect dodge and staying alive. Ranks begin at 0, 60, 180, 420 and 900 XP. Each one takes 6% off cooldowns and adds 10% to reach, and from rank 2 the body carries an iridescent sheen that grows brighter. The field guide shows where you stand.

The numbers are in `src/core/abilities.ts`, what they do is in `src/game/Kits.ts`, and `src/core/mastery.ts` is the ranks.

**Moved in version 8**, to make room for the abilities:

| Was | Now |
| --- | --- |
| `Q` dive, stalk, bat call | `N`; `Page Down` also dives. `Q` still hauls the Moon at the planet |
| `R` reset | `Backspace` |
| Controller `Y` become | Hold `LB`, press `Y`. `Y` alone after a perfect dodge, and among the cosmic scales |
| Controller `RB` next creature | Hold `LB`, press `RB`. `RB` alone among the cosmic scales |

## Xbox controller

Plug in or pair an Xbox One or Series X|S controller, over USB or Bluetooth, and press any button; browsers hide a controller until you do. There is nothing to set up. The prompts on screen turn into Xbox buttons at the first press and back into keys at the first key. `Menu`, or the controller button in the top row, shows the whole map and pauses.

| Control | Does |
| --- | --- |
| Left stick | Move, relative to the camera. A lighter push is slower for swimmers and walkers; wings and the cosmic scales turn more gently |
| Right stick | Turn and pitch the camera. Swimmers follow its slope. In the air it looks round the body and springs back. Press it (R3) to bring the camera behind you |
| `RT` | Speed, by how far it is pulled; all the way dashes. Pull twice quickly to breach |
| `LT` | Sonar, or the call of whatever you are: song, roar, ink, echo, flare |
| `A` | Breach; in the air, the trick the left stick points at. Crab, lion and raptor jump, wings and the rest burst. Keep it held to rise or climb |
| `B` | Dive or descend while held. On foot in the eras, stalk low. Closes whatever is open |
| `X` | Signature ability, with a dash in the sea, and the bite, pounce or strike of a hunter. A lion or T-Rex with prey in reach bites without roaring; `LT` always roars |
| `Y` | Tactical ability. Right after a perfect dodge, become the animal that missed you. In the atom, forge |
| `RB` | Ultimate ability. Among the cosmic scales, the next one down the rail |
| Hold `LB`, then `Y` | Become the highlighted creature |
| Hold `LT` | Whistle for your pod or pack |
| `L3` | God mode; once on, uses the power chosen on its bar with D-pad left / right |
| Atom, planet, star | `X` uses the chosen power, `R3` chooses the next. Atom: `RT` smashes. Planet: `LT` / `RT` haul the Moon in / out |
| Tap `LB` / hold `LB`, then `RB` | Up / down the rail. A tap counts when you let go. Press ahead of the journey and it goes to the last one you picked |
| D-pad up / down | Rise to a larger scale / dive to a smaller one. With the field guide open, turn its pages |
| D-pad left / right | Wild feed size / travel to an era or coast |
| Tap `View` / hold `View` | Field guide / Photo Mode. There: sticks orbit, triggers zoom, `LB` `RB` choose the look, `X` or `A` saves, `Y` hides the controls, `B` leaves |
| `Menu` | Controller map, which also leads to the Lab, journal, sound, photos, trophies, the log, What's New, and calls a Leviathan |
| Hold `LB`, then `View` / `Menu` / `R3` | Trophy Reef / sound on or off / Explorer's Log |
| `R3` with a Leviathan near | Aim at the next weak point |

In the travel sheet, the map, the Trophy Reef, What's New and the Lab: D-pad or left stick moves, `A` chooses, `B` closes, and the right stick scrolls (in the Lab, it turns the animal). The body gets no input while one of them is open.

Rumble is different for every kind of ability (stun, veil, shield, slam, grab and so on), sonar, breach, splashdown, dash, strike, being hit, scale changes and possession, and is silent where the browser has no motor to drive. Any controller the browser reports with the standard mapping works. `src/core/Pad.ts` reads it, `src/core/Haptics.ts` is the rumble, and `src/game/Controls.ts` says what each button means for each body.

## Review mode

`/?review=1&seed=5612&checkpoint=dolphin|dolphin-flip|breach|orca|bird|insect|crab|whale|micro|atom|planet|star|octopus|squid|giant-squid|shark-pod|savanna-lion|savanna-bat|cretaceous-trex|cretaceous-raptor|cretaceous-pteranodon|cretaceous-mosasaurus`

The checkpoint is simulated to the same state every time, then held in near-stillness until the first input. Add `&freeze=1` to stop it completely, `&country=bahamas|japan|norway|brazil|australia` to set the coast, `&quality=high|mobile|low` to force a tier. What's New opens by itself once in an ordinary browser, but not on a review link or under browser automation; `&news=1` shows it anyway and `&news=0` never does. Leviathans do not come unasked on a review link. `window.__GAME_READY__` turns true after the first frames.

`window.__GAME_DEBUG__` (also `window.__ECHOTIDE__` and `window.__echotide`) has live state (`snapshot()` copies it) plus:

- `setCountry(id)`, `becomeForm(formId)`, `triggerFlip(kind?)`
- `step(frames, ctl)` (the player's `x`, `y` are read relative to the camera), `seekCheckpoint(name)`, `freeze()`, `resume()`
- `setEra('modern-ocean'|'savanna'|'cretaceous')`, `triggerSonar()`, `useAbility()`, `stalk(on)`, `startChallenge()`, `placeAt(x, y, z, yaw)`; read `era`, `eraWildlife`, `echo`
- `openFieldGuide(formId?)`, `closeFieldGuide()`; read `fieldNotes`
- `openLab()`, `closeLab()`, `setLabConfig({ plan, limbs, coat, ability, color, size, name })`, `dropLabCreature(era?)`; read `customCreature`
- `setFeed('off'|'whisper'|'stream')`, `setFeedTab(tab)`, `toggleRail(on?)`; read `feed`, `rail`
- `toggleControllerMap(on?)`; read `gamepad`: `connected`, `device`, the sticks after their dead zones, `thrust`, `mapOpen`, `rumbles` and `lastRumble`
- `forge(element, free?)`, `smash()`, `cast(power)`, `setMoon(0..1)`, `setGod(on)`, `god(act)`, `setAbyss(on)`, `settleWorld()`; read `worldState`, `atomForge`, `planetForge`, `starForge`, `mutations`, `godMode`, `abyssal`, `vents`, `apexSizes`
- `spawnApex()`, `dodge()`, `counter()`, `whistle()`; read `combat`, `echoBond`
- `voice(name)`; read `hydrophone`
- `auditPixels()` renders and counts NaN, infinite and negative pixels before and after the safety pass
- `moveTo(x, y, z, yaw, id?)`, `setVigor(0..1)`; read `eaten`, `schoolCount`, `podHunt`
- `useSlot(1|2|3)`, `grantXp(n)`, `masteryOf(formId)`; read `kit` (names, passive, cooldowns, uses, last hit count, what is in effect) and `mastery`
- `warpBiome('shallows'|'kelp'|'abyss'|'wreck')`; read `biome`
- `spawnBoss('kraken'|'megalodon'|'leviathan'?)`, `bossPhase('windup'|'stagger'|'circle')`, `hitBoss(slot)`, `setBossHealth(0..1)`, `aimBoss()`, `dismissBoss()`; read `boss`
- `openTrophies()`, `closeTrophies()`, `unlockCosmetic(slot?, id?)`, `equipCosmetic(slot, id)`; read `trophies`
- `openPhoto()`, `closePhoto()`, `setPhotoFilter('natural'|'vivid'|'golden'|'noir'|'neon')`, `swingPhoto(yaw, pitch, zoom)`, `snapPhoto()`; read `photo`
- `openNews()`, `closeNews()`, `setMuted(on)`; read `newsOpen`, `muted`
- `strike()`, `startHunt(formId)`; read `creatureHistory`, `wildlife` (every animal's AI state), `podDefense`, `wildlifeEvent`, `hunts`

## Layout

- `src/game` loop, possession, travel, journal, chronicle, animal voices, checkpoints, debug API
- `src/core` countries, forms, scale director, chase camera, post and lens transitions, shared materials, input
- `src/creatures` sculpting toolkit, animal models and skins, swimming, crawling, flight, dash, tricks, instincts, fish school, food web and AI states, pod hunting and defence
- `src/eras` savanna and Cretaceous: terrain, instanced plants, sculpted animals and the lab's chimera builder, their shared skin shader, movement, food web
- `src/worlds` reef, biomes, Leviathan models, cosmetics, island and landmarks, star, planet, plankton, atom
- `src/ui` HUD, the rail, wild feed, field guide, Creature Lab, country sheet, planet beacons
- `src/shaders` sky, water optics, caustics, light shafts, lens, grade. `pow` of zero or less is undefined in GLSL and shows up as black streaks on some GPUs, so every `pow` is written `pow(max(x, 1e-5), y)`; a test checks it

Tests look for `CHROMIUM_PATH`, then Playwright's browser, then any other installed Chromium. Screenshots land in `shots/`. `tools/shoot.mjs` captures checkpoints from a running preview.
