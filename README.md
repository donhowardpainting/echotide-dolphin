<div align="center">

![ECHOTIDE: a dolphin leaping over a sunlit reef](docs/media/hero.webp)

# ECHOTIDE

**Become anything, from a star to an atom, in a living sea that runs in your browser.**

*Dive into a world that glows when you touch it, grow from a tadpole into a frog, and follow a single grain of coral all the way down to its atoms.*

## [▶ Play now](https://echotide-dolphin.vercel.app)

[![Play now](https://img.shields.io/badge/Play_now-echotide--dolphin-00b8d4?style=for-the-badge)](https://echotide-dolphin.vercel.app)

![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![WebGL2](https://img.shields.io/badge/WebGL2-990000?logo=webgl&logoColor=white)
![ONNX Runtime Web](https://img.shields.io/badge/ONNX_Runtime_Web-005CED?logo=onnx&logoColor=white)

</div>

You open mid-swim as a dolphin over a sunlit coral reef, with the light dancing on the sand below. Get close to a creature, press `E`, and you are it, while the body you left keeps living. Hunt with orcas, crawl the reef as an octopus, grow from a tadpole into a frog, zoom into a coral until you reach its calcium atoms, or change the era and be a lion or a T-Rex. Every mesh, texture and sound is procedural.

## Feature tour

<table>
<tr>
<td width="50%" valign="top">

![Dolphin leaping and flipping](docs/media/leap.webp)

**Leap and flip.** Break the surface into the open sky and string together backflips, barrel rolls and corkscrews.

</td>
<td width="50%" valign="top">

![Swimming with an orca pod](docs/media/orca.webp)

**Run with the pod.** Be a killer whale, call your family close, and hunt together through the blue.

</td>
</tr>
<tr>
<td valign="top">

![Glowing water in Mosquito Bay](docs/media/biobay.webp)

**Light the water.** In the bioluminescent bays, every flick of your tail leaves a trail of living blue light. One of ten World Wonders.

</td>
<td valign="top">

![Zooming from a coral colony down to an atom](docs/media/microlens.webp)

**Micro-Lens.** Fall gently into a coral: the whole colony, its tissue, its cells, its molecules, and at last the calcium atoms it is built from. Press `8`.

</td>
</tr>
<tr>
<td valign="top">

![An octopus changing colour and pattern](docs/media/camo.webp)

**Octopus camouflage.** Disappear into the sand, or paint yourself any colour and pattern you like. Press `7`.

</td>
<td valign="top">

![A tadpole growing into a frog](docs/media/metamorphosis.webp)

**Grow up.** Watch a tadpole shimmer inside its bubble of light and hop out as a frog. Four lives can be started young: frog, butterfly, sea turtle and blue crab.

</td>
</tr>
<tr>
<td valign="top">

![A dolphin gliding through an Antarctic ice cave](docs/media/ice.webp)

**Ice caves.** Slip beneath the Antarctic ice, where the light turns blue and quiet.

</td>
<td valign="top">

![A megalodon attacking](docs/media/megalodon.webp)

**Survive.** A megalodon circles in, and the sea holds its breath. Read its wind-up, dodge, counter, or become it.

</td>
</tr>
</table>

<table>
<tr>
<td width="50%"><img src="docs/media/shot-vents.jpg" alt="Black smoker vents and tubeworms"></td>
<td width="50%"><img src="docs/media/shot-icecave.jpg" alt="Inside an Antarctic ice cave"></td>
</tr>
<tr>
<td><img src="docs/media/shot-atoms.jpg" alt="Micro-Lens at the atomic level"></td>
<td><img src="docs/media/shot-animals.jpg" alt="The animal switcher"></td>
</tr>
<tr>
<td><img src="docs/media/shot-cenote.jpg" alt="Light falling into the Yucatan cenote"></td>
<td><img src="docs/media/shot-map.jpg" alt="The World Map"></td>
</tr>
</table>

## 32 playable forms

| Where | Forms |
| --- | --- |
| Open water | Dolphin, Humpback Whale, Killer Whale, Shark, Manta Ray, Giant Squid |
| Reef and seabed | Blue Crab, Octopus, Squid, Sea Turtle, Sea Urchin, Reef Fish, Silver Sardine, Moon Jellyfish |
| Shore, land and air | Free Diver, Sea Lion, Chicken, Frog, Seabird, Butterfly, Dragonfly |
| Savanna | Lion, Bat |
| Cretaceous | T-Rex, Velociraptor, Pteranodon, Mosasaurus |
| Other scales | Star, Ocean Planet, Plankton Cell, Atom |
| Your own | The Lab Creature you design in the Creature Lab |

Each animal has three abilities, a passive and its own mastery ranks. The list comes from [`src/core/forms.ts`](src/core/forms.ts).

## Controls

Up is up: swimmers and fliers move on their own, so you only point them. `Esc` opens the menu.

### Keyboard and mouse

These are the defaults (the *Simple* scheme). The first eleven actions can be rebound in Settings.

| Key | Does |
| --- | --- |
| `W` `S` / up, down | Swim or fly up and down. On land, forward and back |
| `A` `D` / left, right | Turn |
| Mouse drag | Steer. With *Mouse aim* on, click once and move the mouse |
| `Space` / `PageUp` | Leap, flip in the air, rise from deeper down, jump on land |
| `C` or `Ctrl` | Dive. On land, crouch; as a crab, burrow |
| `Shift` | Dash. Hold for speed, tap twice to breach |
| `Q` `R` `T` | Signature, tactical and ultimate abilities |
| `F` | Bite, lash or pounce for hunters; the ultimate for everyone else |
| `E` / click the reticle | Become the highlighted creature |
| `Z` `X` / wheel | Smaller scale / larger scale |
| `1` to `6` | Star, planet, whale, dolphin, crab, plankton (the atom is on the rail, or `Z` from plankton) |
| `7` | Octopus camouflage |
| `8` | Micro-Lens |

While you are signed in, `T` opens Online & Quick-Chat and the ultimate ability moves to `8`.
|  / the level under your name | Quest Board: quests, creature levels, badges, collection and the Home Den |
| `9` | Photo Mode |
| `0` | Sound on or off |
| `M` | World Map |
| `N` | Travel to another era, biome or country (`1` to `5` a country, `6` the savanna). Hold to whistle for your pod or pack |
| `/` | Animals |
| `H` | The rail |
| `V` | Wild feed |
| `G` | Explorer's Log |
| `I` `L` `J` `K` `O` | Field guide, Creature Lab, journal, Trophy Reef, What's New |
| `;` `'` | Minimap zoom |
| `P` | Sonar ping to the nearest thing not yet found. After a perfect dodge, become your attacker |
| `Y` / `U` | Call a Leviathan / aim at its weak points |
| `B` | Abyssal dark |
| `` ` `` , `,` `.`, `Enter` | God mode, choose a power, use it |
| `Backspace` | Reset |

Inside the Micro-Lens: wheel, `[` `]`, `-` `+` or `Z` `X` zoom, `1` to `5` jump to a level, drag or `WASD` turn, `,` `.` change subject, `Esc`, `V` or `8` leave. During an orca hunt, `J` `K` `L` attack, `V` dodges and `1` to `4` order the pod.

### Xbox controller

Plug in or pair it and press any button. The on-screen prompts switch to Xbox buttons, and *Menu → Controller Map* shows everything.

| Control | Does |
| --- | --- |
| Left stick | Climb, dive and turn, for anything that swims or flies: down climbs and up dives, as in a plane, or the other way round with *Invert pitch* off. A lighter push is a gentler slope. On foot it moves you relative to the camera |
| Right stick | Look round the body; it comes back when you let go. Press it (R3) to bring the camera behind you, or to aim at a Leviathan's next weak point |
| `RT` | Speed, by how far it is pulled; all the way dashes. Pull twice quickly to breach |
| `LT` | Slow and glide. With a Leviathan near, lock on. Among the cosmic scales, the power of the place |
| `A` | Leap; in the air, the trick the left stick points at. On land, jump. Keep it held to rise |
| `B` | Dive while held. On foot, stalk low. Closes whatever is open |
| `X` | Signature ability, with a dash in the sea, and the bite, pounce or strike of a hunter. Hold to whistle for your pod or pack |
| `LB`+`X` / `RB`+`X` | Tactical / ultimate ability |
| `Y` | Become the highlighted creature. Right after a perfect dodge, the animal that missed you. In the atom, forge |
| Tap `LB` / `RB` | Up / down the rail. A tap counts when you let go. Press ahead of the journey and it goes to the last one you picked |
| `View` | Tap for the Explorer's Log. Hold for Photo Mode: sticks orbit, triggers zoom, `LB` `RB` choose the look, `X` or `A` saves, `Y` hides the controls, `B` leaves |
| `Menu` | The menu, or close what is open |
| D-pad | Up and down change scale, left is the wild feed, right is travel. In a menu, it moves |
| `L3` | God mode; once on, uses the power chosen on its bar with D-pad left / right. `B` leaves |
| Atom, planet, star | `X` uses the chosen power, `R3` chooses the next. Atom: `RT` smashes. Planet: `LT` / `RT` haul the Moon in / out |
| Hold `LB`, then `View` / `Menu` | Trophy Reef / sound on or off |
| Hold `RB`, then D-pad down | Micro-Lens. Inside: `RT` deeper, `LT` out (or the right stick), left stick turns, `A` / `X` a whole level down / up, `LB` `RB` change subject, `Y` codex, `B` leaves |
| Hold `LB`, then D-pad left / right | Octopus camouflage / Animals |
| Hold `LB`, then D-pad up / down | Minimap in / out (in the sea; in a hunt these buttons belong to the pod) |

### Touch

Put a thumb on the left half to move and drag on the right half to look. The big button bottom right is Bite for hunters and the ability for everyone else, with Dash beside it and Become above. Travel, the rail and the menu are along the top.

## World Wonders

Ten places inspired by real ones. Find them on the World Map, or swim there.

| Wonder | Sea in the game |
| --- | --- |
| Mosquito Bay, Puerto Rico | Caribbean |
| Sea of Stars, Maldives | Great Barrier Reef |
| Lanterns of the Midnight Zone | Mariana Trench |
| Yucatán cenote | Caribbean |
| Great Blue Hole, Belize | Caribbean |
| Mid-Atlantic Ridge and seamounts | Arctic |
| Abyssal black smoker vents | Mariana Trench |
| Giant kelp cathedral | Pacific |
| Coral spawning night | Great Barrier Reef |
| Antarctic glacial ice caves | Antarctica |

## Survival and saves

Switch between **Explore**, where nothing hunts you, and **Survival**, at three difficulties, from the menu or Settings. Progress is kept in your browser, with five save slots.

## Accounts and cloud saves

Accounts are optional, and a guest causes no network requests to the account server. Sign up with a username and password (no email address); you get a one-time recovery code, so keep it. The save slots and progress then follow you between machines. The server is a Cloudflare Worker with a D1 database, in [`worker/`](worker).

## Playing together

Sign in and the sea is no longer only yours. Each area, from the home reef to the far seas, the eras and every scale from star to atom, is shared with up to 15 other players, swimming beside you in real time. The pill at the top shows how many are here; tap it, or press `T`, to open Online & Quick-Chat, and go offline again with one button.

- Chat is kind by design: there is no typing, only twelve friendly preset phrases.
- Mute and Report hide another player's name and phrases on your device.
- While you are signed in, `T` opens quick-chat, and the ultimate ability moves to `8`.

## Learned creature AI (beta)

Turn on **Learned creature AI (beta)** in Settings and small neural networks steer orca pods, predators and prey, and fish schools. They are PPO / MAPPO policies exported to ONNX and run in your browser with `onnxruntime-web` (WASM). If loading fails or a tick takes too long, the classic scripted AI takes back over.

> **Honest status:** the policies shipped today in [`public/ai/policies`](public/ai/policies) are quick CPU smoke-trained placeholders (the manifest says `"trainedOn": "cpu-smoke"`, `"placeholder": true`). They show that the whole path works, not clever behaviour. The full GPU training run uses the Colab notebook in [`training/`](training/README.md), and its brains are not in the game yet.

![The learned creature AI toggle in Settings](docs/media/shot-ai.jpg)

## Built with AI

ECHOTIDE was built by **Claude Opus 5.6 Medium**, and this showcase (footage and README) by **Claude Sonnet 5.6 Medium**. The creature brains have a training pipeline made for **Google Colab GPUs** (see the status above).

## Tech stack

- **Three.js** on WebGL2, with custom GLSL for water, caustics, light shafts and post-processing
- **TypeScript** and **Vite**
- **Web Audio** for procedural sound and animal voices
- **ONNX Runtime Web** for the learned AI
- **Cloudflare Workers + D1** for accounts
- **Playwright** tests; **PyTorch** for training

## Run it locally

```sh
npm install && npm run dev
npm run typecheck && npm run build && npm run test:e2e
```

## Roadmap

Live multiplayer arrived in #15. Still ahead:

- Level 1 to 100 progression
- Solid world objects, such as icebergs you cannot swim through
- A bigger Creature Lab

## Changelog

| PR | What changed |
| --- | --- |
| [#15](https://github.com/donhowardpainting/echotide-dolphin/pull/15) | Real-time multiplayer, kid-safe quick-chat, and magical account moments |
| [#14](https://github.com/donhowardpainting/echotide-dolphin/pull/14) | Accounts and cloud saves (multiplayer phase 1) |
| [#13](https://github.com/donhowardpainting/echotide-dolphin/pull/13) | 10 World Wonders: bioluminescent bays, caves, vents and iconic spots |
| [#12](https://github.com/donhowardpainting/echotide-dolphin/pull/12) | Learned creature AI: ONNX in the browser, Colab training suite |
| [#11](https://github.com/donhowardpainting/echotide-dolphin/pull/11) | More animals, swimming crabs, octopus camouflage and life stages |
| [#10](https://github.com/donhowardpainting/echotide-dolphin/pull/10) | Micro-Lens depth polish |
| [#9](https://github.com/donhowardpainting/echotide-dolphin/pull/9) | Survival mode, predation odds and multi-slot saves |
| [#8](https://github.com/donhowardpainting/echotide-dolphin/pull/8) | Seamless sea boundaries, no more barrier teleports |
| [#7](https://github.com/donhowardpainting/echotide-dolphin/pull/7) | Micro-Lens: five-level zoom down to cells, molecules and atoms |

## Credits

Made with [Three.js](https://threejs.org), [Vite](https://vite.dev), [TypeScript](https://www.typescriptlang.org), [ONNX Runtime](https://onnxruntime.ai) and [Playwright](https://playwright.dev). Meshes, textures and sounds are generated by the game's own code. All footage above is captured from the game.

---

## Developer notes

<details>
<summary><b>Game reference</b>: settings, scales, fights, seas, biomes, abilities, mastery, growing up, controller, server</summary>

**Controls & Settings** (`src/core/Settings.ts`, `src/ui/SettingsModal.ts`), from the menu: Simple or Classic, Invert pitch (flight style; the controller's left stick, on unless turned off), Invert Y (keys, mouse, touch and right stick), look sensitivity, camera distance, mouse aim, vibration, the minimap, and a new key for any of the first eleven actions. It is all kept in the browser. *Classic* is how version 11 played: `W` swims away from the camera, a drag turns the camera, `N` and `T` dive and rise, `Space` `Q` `R` are the abilities and `C` travels.

**The minimap** (`src/ui/Minimap.ts`, `src/worlds/chart.ts`) is read from the real height field, once for each sea or coast: colour is depth, with contours, reefs, land and ice as they stand. North is up. The coloured line is the edge of this sea and the names round the rim say what lies over it; `?` is something not yet found.

**The menu** (`src/ui/PauseHub.ts`) holds everything: settings, the log, trophies, Photo Mode, the guide, the Lab, travel, the controller map, What's New and the tutorial. In every sheet the arrows or `Tab` move, `Enter` or `Space` chooses and `Esc` goes back.

**The tutorial** (`src/ui/Tutorial.ts`) is five things to try, offered once, and never stops the game. `Esc` or *Skip* sends it away.

A browser will not let a page take `Ctrl`+`W`, which closes the tab. With `Ctrl` held the page asks first; `C` is the safer dive.

**Savanna and Cretaceous**: `Q` is the ability alone (roar, echolocation, ground roar, pack call, dive-swoop, ambush surge), `Space` jumps, `Shift` dashes and then sprints, and `F` pounces, bites, leaps or snatches.

| Animal | Do this |
| --- | --- |
| Lion | `C` to crouch and stalk, again to stand (on a phone, push the stick gently), `F` to pounce, `Q` to roar: prey bolts and the pride rallies |
| Bat | `Q` sends an echo that lights the cave and its moths. Fly into a lit moth to eat it |
| T-Rex | `F` clamps the jaws, `Q` shakes the ground |
| Velociraptor | `F` leaps, `Q` calls the pack onto your target |
| Pteranodon | Circle over the volcano for lift, `Q` folds the wings and falls |
| Mosasaurus | `F` strikes, `Q` surges |

**Field guide**: era, habitat, diet, real numbers, the evolutionary superpower and why it evolved, for every form. Notes in it are written by doing: roar, catch a moth by echo, hunt with the pack.

**Creature Lab**: pick a body plan, limbs, coat, an ability, a colour and a size. Speed, agility, armor, energy cost and the fit for each biome follow from the choices (`src/core/genome.ts`), so every gain costs something. *Drop into Wild* makes you that animal; small prey runs from a big predator, and rivals stand or back off by how dangerous it looks.

**The rail** (`src/ui/Rail.ts`): one column on the right for every scale and every body, largest at the top. It holds the seven rungs from star to atom, everyone who lives where you are, and everyone you have been. Click one to be it. On a phone it is the animal button at the top right, which opens a drawer.

**Wild feed** (`src/ui/Feed.ts`, `src/game/Chronicle.ts`, `src/game/Voices.ts`): what is happening around you and what the animals might make of it. *Whisper* shows the latest line or two and lets them fade, *Stream* is the whole log with All / Events / Voices and a count of hunts near you, prey you have eaten, forms and field notes, *Off* is one small button. A voice is always a real animal nearby: what it says depends on its AI state, and the distances, directions and names in it are measured.

**Wildlife**: the reef has a food web (`src/creatures/Ecosystem.ts`). Now and then a shark stalks the reef fish, a gull dives, an octopus inks and flees; the rest of the time they cruise, feed and school. Hits cost stamina; run out and you are driven off.

- *Eating*: as a shark, orca, giant squid or engineered predator, bite prey to eat it. Small prey takes one bite, turtles and mantas two. It restores stamina and the dash, and another of its kind moves in far away later.
- *Orcas*: a hungry pod rings its prey, closes in, then takes turns while the others hold the gaps (`PodHunt.ts`). As an orca, `Q` calls the pod to hunt with you. Sharks add up what they are facing: near orcas they drop a hunt, keep their distance or run.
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

**Fights** (`src/game/Combat.ts`): a hunter at the top coils before it strikes, with a ring closing on it. Dash (`Shift` or `C`; `RT`, `X` or `B` on the controller) as it lands and time stops: click to counter, or `E` to become it. Lose, and it takes your Echo Mark and a name; hit your Nemesis three times to get it back. Hold `N` (or `X`) to call bonded animals and your own kind in to help. *Mutations* come from all of this, and God mode lends you every one.

**Abyssal dark**: the light goes out and each ping draws the world in contours.

**Sound** (`src/audio/voices.ts`): voices are modelled as a source (vocal folds, clicks, song) sent through the resonances of a throat. Everything is heard through a hydrophone that is muffled and warm under water and opens as you surface.

Use abilities at all seven scales, less than a minute apart, for the full resonance.

### The whole Earth

**Seas** (`src/core/regions.ts`, `src/worlds/WorldRegions.ts`). Caribbean, Chesapeake Bay, Mediterranean, Pacific, Antarctica, Arctic, Great Barrier Reef and Mariana Trench. Swim over the edge of one to enter the next, or pick it on the World Map. Only the sea you are in is loaded; the last one's geometry and materials are given back first. The animals come with you. Biomes, activities, collectibles and Leviathans stay at the home reef in the Caribbean.

**Depth** (`src/core/depthZones.ts`). Sunlit to 20 m, Twilight to 55 m, Midnight to 110 m, Abyssal Trench below. Fog, light and living glow follow your depth all the way down; the Mariana Trench is the only sea deep enough for all four.

**Discoveries** (`src/core/discoveries.ts`, `src/worlds/landmarks.ts`). Twenty-three ruins, fossils, wrecks and wonders, found by swimming close to them, and thirteen fungi and slime molds. Once found, the codex tells its story and can take you back. Kept with the seas you have visited and the graphics choice in `localStorage` (`echotide.world.v1`).

**Natural wonders** (`src/wonders/`). Ten real places, each a discovery with its real location and depth on its World Map row, a diamond on the World Map and the minimap, and a Swim To button. They are laid out as the game's seas are, not to the real map or the real depth.

| Wonder | Sea in the game | File |
|---|---|---|
| Mosquito Bay, Puerto Rico | Caribbean | `BiolumBay.ts` |
| Sea of Stars, Maldives | Great Barrier Reef | `BiolumBay.ts` |
| Lanterns of the Midnight Zone | Mariana Trench | `DeepSeaFauna.ts` |
| Yucatán cenote, Great Blue Hole | Caribbean | `CenoteCave.ts` |
| Mid-Atlantic Ridge and seamounts | Arctic | `HydrothermalVent.ts` |
| Black smokers | Mariana Trench | `HydrothermalVent.ts` |
| Giant kelp cathedral | Pacific | `IconicSpots.ts` |
| Coral spawning night | Great Barrier Reef | `IconicSpots.ts` |
| Glacial ice caves | Antarctica | `IconicSpots.ts` |

The rock of a wonder is built with its sea. What lives in it is built by `WondersManager.ts` a few milliseconds a frame as you come near, and given back when you swim off or leave the sea. The glowing trail behind you in the plankton is a fixed ring of at most 720 points. The giant tubeworms at the black smokers are there for the wonder of it: real ones live in the eastern Pacific, and the codex says so.

**Micro-Lens** (`src/micro/`). Point it at an animal, coral, kelp, a mushroom, the sand or the water itself, and zoom without a break through five levels: organism, tissue, cells, molecules, atoms. There are 15 subjects, each with its own tissue, cell, molecule and element, and 35 things to find, kept on the *Micro* page of the codex. The scale bar always reads true, except across the crossfade between two levels, where each is swollen less than life so that both can be seen. Things too small to draw (the nucleus of an atom, the dots of a membrane) are enlarged, and the caption says so for the nucleus.

The sea is neither stepped nor drawn while the lens is up. Each level is a separate stage (`organism.ts`, `tissue.ts`, `cell.ts`, `molecule.ts`, `atom.ts`) built only when you are next to it; at most two are drawn, and everything is instanced and thrown away on leaving. *Micro-Lens detail* in the settings caps what is on screen at 450, 1,100 or 2,200 instances; phones never go above Medium, and the lightest graphics tiers stay on Low.

**Mycelium Hollow** (`src/fungi/`). A cave of giant fungi under the island. Fly into the glowing mushroom ring in the meadow, swim into the green light under the mangroves, or press Enter on the World Map's Caribbean card; `X` or the light at its mouth takes you back. Touch a node and a pulse crosses the wood wide web and wakes what was asleep. Drop oats (`F`) to lead a living slime mold (`Physarum.ts`, a real agent simulation on a small texture) round the light to all five cups, and it opens the grotto. Mushrooms chime, spring and puff spores. Two more fungi are in the sea: in the mangrove roots, and on a whale fall in the Mariana Trench.

**Graphics**. High, Medium and Low set resolution, scenery density and drawing distance. Auto steps down when the frame rate stays under 45.

### Biomes, Leviathans, trophies and photos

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

### Abilities and mastery

Every animal has three abilities and a passive, shown in the bar at the foot of the screen. Click or tap a slot, or use `Q` `R` `T`, or `X`, `LB`+`X` and `RB`+`X`. The ring fills as an ability comes back, and the dot beside the passive is lit while it is at work.

| Animal | Signature | Tactical | Ultimate | Passive |
| --- | --- | --- | --- | --- |
| Dolphin | Sonar | Sonic Stun, 7 s | Breach Slam, 11 s | Pod Slipstream: swim 16% faster near another dolphin |
| Humpback Whale | Whale song | Bubble Net, 10 s | Fluke Quake, 14 s | Blubber Reserve: takes a third less harm and recovers quickly |
| Blue Crab | Claw snap | Sand Burrow, 8 s | Claw Uppercut, 9 s | Sidestep Shell: half of any harm glances off |
| Manta Ray | Barrel sweep | Glide Current, 9 s | Wing Breaker, 12 s | Filter Feeder: stamina returns while gliding near the school |
| Sea Turtle | Shell dash | Armored Tuck, 9 s | Shell Spin, 11 s | Ancient Carapace: takes 45% less harm |
| Reef Fish | School burst | Mirror Scatter, 8 s | Coral Dart, 7 s | Safety in Numbers: abilities return 40% faster beside other fish |
| Killer Whale | Pod call | Wave Wash, 9 s | Apex Lunge, 12 s | Matriarch's Bond: abilities return 35% faster with your pod |
| Shark | Hunt burst | Blood Sense, 10 s | Frenzy Lunge, 11 s | Apex Scent: prey within 26 m always glows faintly |
| Seabird | Wing boost | Gale Cry, 9 s | Storm Climb, 10 s | Ground Effect: fly 15% faster low over the water |
| Butterfly | Shimmer | Dust Veil, 8 s | Zephyr Lift, 9 s | Nectar Glow: stamina is always returning |
| Dragonfly | Dart | Compound Eyes, 9 s | Hawker Rush, 8 s | Four-Wing Control: the dash refills 70% faster |
| Sea Urchin | Spine guard | Tube-Foot Hold, 8 s | Venom Bristle, 12 s | Living Pincushion: takes 60% less harm |
| Sea Lion | Bark and roll | Rookery Chorus, 9 s | Porpoise Slam, 11 s | Flipper Agility: the dash refills 60% faster |
| Silver Sardine | Bait ball | Silver Vortex, 9 s | Mirror Flash, 8 s | One of Thousands: stamina and abilities return faster in the school |
| Chicken | Short flutter | Scratch and Peck, 6 s | Alarm Cackle, 9 s | Free Range: always 10% quicker on its feet |
| Free Diver | Free-dive glide | Calm the Heart, 14 s | Fin Sprint, 9 s | Gentle Guest: stamina is always returning |
| Moon Jellyfish | Living light | Sting Aura, 8 s | Lunar Bloom, 13 s | Passive Recapture: stamina is always returning |
| Frog | Tongue flick | Spring Leap, 5 s | Chorus Croak, 9 s | Wet Skin: stamina is always returning |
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

### Animals, camouflage and growing up

**The switcher** (`/`, the paw button, `LB`+D-pad right, or *Animals* in the menu) lists everyone you can be. The reticle never offers you your own kind.

- **Blue crab**, *Callinectes sapidus*, the beautiful swimmer. `Rise` lifts it off the sand onto its paddle legs; it slides sideways through midwater, darts on boost, and walks again when `Dive` takes it to the bottom.
- **Sea lion** and **frog** swim until the water is too shallow and then climb out. The **chicken** keeps to the island; a flutter carries it a few metres, and it paddles back if it lands in the sea.
- **Free diver** has one breath, about 80 seconds, less when sprinting and more in a glide. When it is low they turn for the surface by themselves, and one moment there fills it.
- **Octopus**: Camo Cloak or the Camouflage button samples what is beside it (sand, coral, kelp, dark rock, open water) and the skin follows in colour, pattern and relief. `7` opens the paintbox to choose by hand. How well it works is `camouflageMatch`, 0 to 1; above 0.62 hunters lose you.

**Four lives** can be started young: tadpole, froglet, frog; caterpillar, chrysalis, butterfly; turtle hatchling, juvenile, adult; crab larva, juvenile, blue crab. Each age has its own body, way of moving, abilities and `predatorRiskMultiplier`. Time, distance and food all bring on the next.

`src/animals` holds the new models, how they get about, the camouflage and the life stages; `src/core/foodChain.ts` says who eats whom.

## Solid things

Icebergs, floes, sea stacks, boulders, coral heads and the wreck are solid to you and to the wildlife. A swimmer that meets one is pushed out along its face and turned to run beside it. `src/worlds/Solids.ts` holds their shapes, worked out from the same noise the meshes are drawn with; `src/animals/Solidity.ts` says what a body does when it meets one.

- **Over.** A leap with ice or a low rock in its way is made high and long enough to clear it, up to what that animal can do. Whoever comes down on the ice without legs slides off. A whale is too heavy to clear one reliably.
- **Up.** Swim or walk a sea lion, crab, frog or hen into a berg, floe or low stack and it climbs out on top. `Dive` lets go; to go back in, walk off the edge. Up there the readout says *On the ice* or *On the rocks*.
- **Down.** A gull steered down, or slowed, close over ice or rock lands and shuts its wings; steer up, or boost, to leave.
- Not solid yet: the big blue whale, the orca swarm and the Leviathans pass through; the wreck's hold is open and its decks cannot be stood on; the great Antarctic ice shelf can be skimmed by a gull but not landed or hauled out on.

## Quests, levels and the Home Den

The level beside your size opens the **Quest Board** (`+`, or *Quest Board*, *Creature Levels* and *Home Den* in the menu). It is ringed in gold when something is waiting to be collected.

- **Quests.** Three a day, the same for everyone on the same date: somewhere to go, something to be good at, something to wonder at. Beside them are nine adventures that wait as long as you like. A reward is experience for you and for the animal you are. A daily quest that was finished and not collected is collected for you the next day.
- **Creature levels.** Every animal has its own, 1 to 100, earned by anything it does well. Each has a base power, five stats and a signature strength. All of them grow by one formula, `effectivePower = base * (1 + 0.03 * level)`, so a tuna (4) at level 100 equals a shark (10) at level 20, at 16.
- **What a level is worth.** In Survival the odds of a strike are multiplied by `powerFactor`, which compares the two effective powers and is exactly 1 when both are at level 1. A landed strike costs a stronger animal less. Counter-strikes and bites hit harder, a dodge stays good for longer, and boosting takes less breath. The signature adds up to 40% to what the animal is known for. Wild animals level up behind you, more slowly on Chill than on Apex.
- **Badges, skins and trails** open as you go. Every animal can still be played from the start; the collection only remembers which you have been.
- **Home Den.** Pick something from the box, then a spot, or drag. Treasures from the Explorer's Log and a trophy for each badge turn up in the box by themselves.

Everything is kept in the browser (`echotide.levels.v1`, `echotide.progress.v1`, `echotide.den.v1`) and goes into save slots and save codes, as do Micro-Lens finds. Loading a save adds to what you have; only the den's arrangement is replaced. Older codes still load.

`src/progression` holds it all: `stats.ts` is the numbers and the formula, `quests.ts` the quests, badges and unlocks, `den.ts` the den.

### Controller notes

In every menu: D-pad or left stick moves, `A` chooses, `B` closes, and the right stick scrolls (in the Lab, it turns the animal). The body gets no input while one of them is open.

Rumble is different for every kind of ability (stun, veil, shield, slam, grab and so on), sonar, breach, splashdown, dash, strike, being hit, scale changes and possession, and is silent where the browser has no motor to drive. Any controller the browser reports with the standard mapping works. `src/core/Pad.ts` reads it, `src/core/Haptics.ts` is the rumble, and `src/game/Controls.ts` says what each button means for each body.

### Accounts and cloud saves

Playing never needs an account, and a guest causes no network requests. Signing in (Menu, Settings or Saves & Slots) keeps the five save slots and the progress below them the same on every machine. There is a username, a password and a one-time recovery code, and no email address.

- `src/net/AccountClient.ts` signs in and out, and syncs: the newer copy of each slot wins, and progress is added together (`src/net/merge.ts`), never lowered. Settings, sound and graphics stay on the machine. If a second person signs in on the same browser, the first one's slots are put aside for them, though unlocked progress on that browser is shared.
- `src/ui/AccountModal.ts` is the sheet for it.
- `worker/` is the Cloudflare Worker: accounts and saves in D1, and `WorldRoom`, the Durable Object behind multiplayer. It has no dependencies.

```sh
cd worker
npx wrangler d1 execute echotide-mp-db --remote --file=schema.sql   # once, safe to repeat
npx wrangler deploy
```

`VITE_MP_API_URL` at build time points the game at another server; `?mpApi=http://localhost:8787` does so for one visit, for a server on the same machine only.

### Playing together

Whoever is signed in shares each area with up to 15 others: the home sea off each country, the other seas, the eras, and every scale from star to atom. The pill at the top says how many are here; it, or `T`, opens Online & Quick-Chat. Going offline is one button there, and without a server the game carries on alone.

- There is no typing. Players choose from the twelve phrases in `src/net/quickChat.ts`; only the id is sent, and the server drops anything that is not one of them.
- Mute and Report hide a player's name and phrases on this device (`echotide.mp.muted`). A report is not sent to anybody yet.
- While signed in, `T` belongs to this under both schemes, so the third ability moves to `8` under Simple (`F` still works for animals that do not bite). Under Classic a held `T` still rises, and a tap opens the panel.
- `src/net/MultiplayerClient.ts` keeps the line: rooms, reconnecting, 12 moves a second. `src/net/RemotePlayers.ts` draws the others, `src/ui/OnlineHud.ts` is the pill and the panel, `src/game/Online.ts` joins them to the game, and `src/net/protocol.ts` is what both ends agree on.
- `worker/src/WorldRoom.ts` is one area: hibernating WebSockets, every number checked, one seat per player. The session token is in the address of the WebSocket, because a browser can send it no other way, so it can appear in the Worker's request logs.

### Review mode

`/?review=1&seed=5612&checkpoint=dolphin|dolphin-flip|breach|orca|bird|insect|crab|whale|micro|atom|planet|star|octopus|squid|giant-squid|shark-pod|savanna-lion|savanna-bat|cretaceous-trex|cretaceous-raptor|cretaceous-pteranodon|cretaceous-mosasaurus`

The checkpoint is simulated to the same state every time, then held in near-stillness until the first input. Add `&freeze=1` to stop it completely, `&country=bahamas|japan|norway|brazil|australia` to set the coast, `&quality=high|mobile|low` to force a tier. What's New opens by itself once in an ordinary browser, but not on a review link or under browser automation; `&news=1` shows it anyway and `&news=0` never does; `&tutorial=1` and `&tutorial=0` do the same for the tutorial. Leviathans do not come unasked on a review link. `window.__GAME_READY__` turns true after the first frames.

`window.__GAME_DEBUG__` (also `window.__ECHOTIDE__` and `window.__echotide`) has live state (`snapshot()` copies it) plus:

- `setCountry(id)`, `becomeForm(formId)`, `triggerFlip(kind?)`
- `step(frames, ctl)` (`y` 1 is up for a swimmer or flier under Simple; under Classic, and on foot, `x`, `y` are read relative to the camera), `seekCheckpoint(name)`, `freeze()`, `resume()`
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
- `openMicroZoom(subjectId?, depth?)` with `coral`, `kelp`, `mushroom`, `whale`, `dolphin`, `fish`, `shark`, `octopus`, `crab`, `turtle`, `bird`, `insect`, `fur`, `water` or `sand`; `setMicroDepth(0..4)`, `closeMicroZoom(now?)`, `getMicroState()`
- `travelRegion(id)`, `diveTo(metres)`, `gotoDiscovery(id, discover = true)`, `openWorldMap('map'|'codex'|'micro'?)`, `closeWorldMap()`, `setQuality('auto'|'high'|'medium'|'low')`, `worldStats()`, `chartAt(x, z)`; read `minimap`; `triggerSonar()` returns the landmark that answered
- `visitWonder(id, discover = true)`, `listWonders()`, `getActiveWonders()`, `wonderStats()`
- `warpBiome('shallows'|'kelp'|'abyss'|'wreck')`; read `biome`
- `spawnBoss('kraken'|'megalodon'|'leviathan'?)`, `bossPhase('windup'|'stagger'|'circle')`, `hitBoss(slot)`, `setBossHealth(0..1)`, `aimBoss()`, `dismissBoss()`; read `boss`
- `openTrophies()`, `closeTrophies()`, `unlockCosmetic(slot?, id?)`, `equipCosmetic(slot, id)`; read `trophies`
- `openPhoto()`, `closePhoto()`, `setPhotoFilter('natural'|'vivid'|'golden'|'noir'|'neon')`, `swingPhoto(yaw, pitch, zoom)`, `snapPhoto()`; read `photo`
- `become(formId)`, `getReticleLabel()`, `openAnimals(on?)`; `setOctopusCamo({ sample | on | color, color2, pattern, papillae })`, `getOctopusCamo()`, `openCamoPicker()`; read `playerCamouflageFactor`, `foodChain`
- `solidList(kind?)`, `nearestSolid(kind?, maxPeak?)` with `iceberg`, `floe`, `sea-stack`, `rock`, `coral` or `wreck`; `solidDistance(x, y, z)`, `solidTop(id, x, z)`, `faceSolid(id, gap, depth, angle)`, `standOn(id)`, `dropOn(id, high)`; read `solidCounts` and `solidState`: `touching`, `contact`, `distance`, `clearance`, `penetration`, `climbing`, `hauledOut`, `perched`, `on`, `deckHeight`
- `startLifeStage(line)`, `advanceLifeStage()`, `getLifeStageState()`, `setLifeStageState(state)`, `growLifeStage(k)`; read `predatorRiskMultiplier`; `getCrabSwimState()`, `getHumanBreath()`, `setHumanBreath(0..1)`
- `creatureLevel(formId?)`, `setCreatureLevel(formId, 1..100)`, `effectivePower(base, level)`, `powerOf(id, level)`, `strikeHarm(predator, level, prey, level)`, `wildLevel(id)`, `earnXp(n)`, `noteQuest(metric, n?, key?)`, `claimQuest(id)`, `setQuestDay('YYYY-MM-DD'|null)`, `openBoard('quests'|'creature'|'badges'|'collection'|'den')`, `decorateDen(id, x, y)`, `clearDen()`, `wearUnlock('skin'|'trail', id)`, `nextPopup()`; read `progression`
- `openHub()`, `openSettings()`, `closeMenus()`, `startTutorial()`, `settings.set({ ... })`, `settings.bind(action, code)`, `settings.reset()`; read `settings`, `steering`, `menus`
- `openAccount()`, `clearSlot(n)`; read `account`, and `mp` for multiplayer: `status`, `room`, `count`, `players`, `feed`, and `remotes` with where each is drawn
- `openNews()`, `closeNews()`, `setMuted(on)`; read `newsOpen`, `muted`
- `strike()`, `startHunt(formId)`; read `creatureHistory`, `wildlife` (every animal's AI state), `podDefense`, `wildlifeEvent`, `hunts`

### Layout

- `src/game` loop, possession, travel, journal, chronicle, animal voices, checkpoints, debug API
- `src/core` countries, forms, scale director, chase camera, post and lens transitions, shared materials, input
- `src/animals` the newer animals: models, gaits, octopus camouflage, life stages
- `src/creatures` sculpting toolkit, animal models and skins, swimming, crawling, flight, dash, tricks, instincts, fish school, food web and AI states, pod hunting and defence
- `src/eras` savanna and Cretaceous: terrain, instanced plants, sculpted animals and the lab's chimera builder, their shared skin shader, movement, food web
- `src/progression` quests, player and creature levels, power scaling, badges, unlocks, the Home Den
- `src/worlds` reef, biomes, Leviathan models, cosmetics, island and landmarks, star, planet, plankton, atom
- `src/wonders` natural wonders: their facts and light, ground, living parts, and the manager that builds and frees them
- `src/net` accounts, cloud saves and multiplayer
- `worker` the server behind them
- `src/ui` HUD, the rail, wild feed, field guide, Creature Lab, country sheet, planet beacons
- `src/shaders` sky, water optics, caustics, light shafts, lens, grade. `pow` of zero or less is undefined in GLSL and shows up as black streaks on some GPUs, so every `pow` is written `pow(max(x, 1e-5), y)`; a test checks it

Tests look for `CHROMIUM_PATH`, then Playwright's browser, then any other installed Chromium. Screenshots land in `shots/`. `tools/shoot.mjs` captures checkpoints from a running preview.

</details>
