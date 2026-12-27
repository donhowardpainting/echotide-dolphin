# ECHOTIDE

Become anything, from a star to an atom. You open mid-swim as a dolphin over a sunlit reef; get close to a creature, press `E`, and you are it, while the body you left keeps living. Leap and flip, hunt with the orcas, crawl the reef as an octopus, light up the deep as a giant squid, fly over the island as a seabird, land in the meadow as a butterfly, and travel between five coasts. Then change the time: prowl the savanna as a lion, map a cave by echo as a bat, or be a T-Rex, a raptor, a pteranodon or a mosasaur 66 million years ago. Or design an animal of your own and see whether it survives. Vite, TypeScript, Three.js, GLSL and Web Audio. Every mesh, texture and sound is procedural.

    npm install && npm run dev
    npm run typecheck && npm run build && npm run test:e2e

## Play

| Key | Does |
| --- | --- |
| `WASD` / arrows | Move the way the key points on the screen: `W` is away from the camera, `D` is screen right |
| Mouse drag | Turn the camera. Swimmers follow its slope, so looking down and pressing `W` dives |
| `Q` / `T` | Dive / rise (swimmers). `F` also rises for anything that does not hunt |
| `F` | Bite (shark, orca) or lash (giant squid). Dashing into prey strikes too |
| `Shift` | Dash. Hold for speed (crab: run). Tap twice to breach |
| `Space` | Dash plus the ability of the current form. In the air: flip |
| `E` / click the reticle | Become the highlighted creature |
| `Z` / `X` / wheel | Dive to a smaller scale / rise to a larger one |
| `1`-`7` / click the ladder | Star, planet, whale, dolphin, crab, plankton, atom |
| `C` / Globe button | Travel to another era or country (`1`-`5` a country, `6` savanna, `7` Cretaceous) |
| `I` / Field Guide tab | Read about the animal you are |
| `L` / Lab button | Creature Lab |
| `J` `M` `R` | Journal, mute, reset |

**Savanna and Cretaceous**: `Space` is the ability alone (roar, echolocation, ground roar, pack call, dive-swoop, ambush surge), `Shift` dashes and then sprints, and `F` pounces, bites, leaps or snatches.

| Animal | Do this |
| --- | --- |
| Lion | `Q` to crouch and stalk, again to stand (on a phone, push the stick gently), `F` to pounce, `Space` to roar: prey bolts and the pride rallies |
| Bat | `Space`, `F` or `Q` sends an echo that lights the cave and its moths. Fly into a lit moth to eat it |
| T-Rex | `F` clamps the jaws, `Space` shakes the ground |
| Velociraptor | `F` leaps, `Space` calls the pack onto your target |
| Pteranodon | Circle over the volcano for lift, `Space` folds the wings and falls |
| Mosasaurus | `Q` / `T` dive and rise, `F` strikes, `Space` surges |

**Field guide**: era, habitat, diet, real numbers, the evolutionary superpower and why it evolved, for every form. Notes in it are written by doing: roar, catch a moth by echo, hunt with the pack.

**Creature Lab**: pick a body plan, limbs, coat, an ability, a colour and a size. Speed, agility, armor, energy cost and the fit for each biome follow from the choices (`src/core/genome.ts`), so every gain costs something. *Drop into Wild* makes you that animal; small prey runs from a big predator, and rivals stand or back off by how dangerous it looks.

**Creature history**: the panel on the right lists every form you have been, marks the one you are, and counts them. Click one to be it again. On a phone it is a pill under the score; tap to open.

**Wildlife**: the reef has a food web (`src/creatures/Ecosystem.ts`). Now and then a shark stalks the reef fish, a gull dives, an octopus inks and flees; the rest of the time they cruise, feed and school. Animals you attack answer in their own way: sharks turn, giant squid lash, and an orca pod closes round its calf, calls the alarm, flanks and rams (`src/creatures/PodDefense.ts`). Hits cost stamina; run out and you are driven off. `?checkpoint=shark-pod` starts you behind the calf.

**Tricks** (dolphin, orca, whale, manta): hold a direction as you press `Space` in the air. Up is a backflip, down a frontflip, sideways a barrel roll then a 360, diagonal a corkscrew; no direction cycles through them. Press again to chain.

**Countries**: Bahamas, Japan, Norway, Brazil, Australia. Each has its own water, sky, island, landmark and wildlife. On the ocean planet, click a beacon, or turn the globe and dive.

Winged forms fly like a glider instead: `W` climbs, `S` dives, `A` and `D` bank, and a drag steers.

**Dash**: every sea, shore and sky body has one, with its own speed and recharge (`src/creatures/Dash.ts`). The bar under the name, or the ring round the touch button, shows the recharge. Holding boost and pushing ahead near the surface turns into a leap for anything that can breach.

**Octopus, squid, giant squid**: the octopus walks on its arms over anything on the seabed, lets go to jet when you boost, dash or rise, and settles again when you slow down; its ability is a lingering ink cloud. The squid flashes its colours. The giant squid patrols the canyon and has a jet burst.

Touch: put a thumb anywhere on the left half to move, drag on the right to look (and aim up or down). Dash, Boost (hold for speed, tap twice to breach), Ability / Flip, Become and, for hunters, Bite are bottom right; the ladder and Globe are above.

Scales affect each other. A solar flare lights the planet's aurora, a tidal pulse energises the reef, and an atomic harmonic makes the animal you dived out of glow. Use abilities at all seven scales, less than a minute apart, for the full resonance.

## Review mode

`/?review=1&seed=5612&checkpoint=dolphin|dolphin-flip|breach|orca|bird|insect|crab|whale|micro|atom|planet|star|octopus|squid|giant-squid|shark-pod|savanna-lion|savanna-bat|cretaceous-trex|cretaceous-raptor|cretaceous-pteranodon|cretaceous-mosasaurus`

The checkpoint is simulated to the same state every time, then held in near-stillness until the first input. Add `&freeze=1` to stop it completely, `&country=bahamas|japan|norway|brazil|australia` to set the coast, `&quality=high|mobile|low` to force a tier. `window.__GAME_READY__` turns true after the first frames.

`window.__GAME_DEBUG__` (also `window.__ECHOTIDE__`) has live state (`snapshot()` copies it) plus:

- `setCountry(id)`, `becomeForm(formId)`, `triggerFlip(kind?)`
- `step(frames, ctl)` (the player's `x`, `y` are read relative to the camera), `seekCheckpoint(name)`, `freeze()`, `resume()`
- `setEra('modern-ocean'|'savanna'|'cretaceous')`, `triggerSonar()`, `useAbility()`, `stalk(on)`, `startChallenge()`, `placeAt(x, y, z, yaw)`; read `era`, `eraWildlife`, `echo`
- `openFieldGuide(formId?)`, `closeFieldGuide()`; read `fieldNotes`
- `openLab()`, `closeLab()`, `setLabConfig({ plan, limbs, coat, ability, color, size, name })`, `dropLabCreature(era?)`; read `customCreature`
- `strike()`, `startHunt(formId)`; read `creatureHistory`, `wildlife` (every animal's AI state), `podDefense`, `wildlifeEvent`, `hunts`

## Layout

- `src/game` loop, possession, travel, journal, checkpoints, debug API
- `src/core` countries, forms, scale director, chase camera, post and lens transitions, shared materials, input
- `src/creatures` sculpting toolkit, animal models and skins, swimming, crawling, flight, dash, tricks, instincts, fish school, food web and AI states, pod defence
- `src/eras` savanna and Cretaceous: terrain, instanced plants, sculpted animals and the lab's chimera builder, their shared skin shader, movement, food web
- `src/worlds` reef, island and landmarks, star, planet, plankton, atom
- `src/ui` HUD, creature history, field guide, Creature Lab, wildlife banner, country sheet, planet beacons
- `src/shaders` sky, water optics, caustics, light shafts, lens, grade

Tests look for `CHROMIUM_PATH`, then Playwright's browser, then any other installed Chromium. Screenshots land in `shots/`. `tools/shoot.mjs` captures checkpoints from a running preview.
