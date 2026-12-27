# ECHOTIDE

Become anything, from a star to an atom. You open mid-swim as a dolphin over a sunlit reef; get close to a creature, press `E`, and you are it, while the body you left keeps living. Leap and flip, hunt with the orcas, fly over the island as a seabird, land in the meadow as a butterfly, and travel between five coasts. Vite, TypeScript, Three.js, GLSL and Web Audio. Every mesh, texture and sound is procedural.

    npm install && npm run dev
    npm run typecheck && npm run build && npm run test:e2e

## Play

| Key | Does |
| --- | --- |
| `WASD` / arrows / drag | Steer |
| `Shift` | Boost (crab: hop). Tap twice to breach |
| `Space` | Ability of the current form. In the air: flip |
| `E` / click the reticle | Become the highlighted creature |
| `Z` / `X` / wheel | Dive to a smaller scale / rise to a larger one |
| `1`-`7` / click the ladder | Star, planet, whale, dolphin, crab, plankton, atom |
| `C` / Globe button | Travel to another country (`1`-`5` picks one) |
| `J` `M` `R` | Journal, mute, reset |

**Tricks** (dolphin, orca, whale, manta): hold a direction as you press `Space` in the air. Up is a backflip, down a frontflip, sideways a barrel roll then a 360, diagonal a corkscrew; no direction cycles through them. Press again to chain.

**Countries**: Bahamas, Japan, Norway, Brazil, Australia. Each has its own water, sky, island, landmark and wildlife. On the ocean planet, click a beacon, or turn the globe and dive.

Touch: put a thumb anywhere on the left half to steer, drag on the right to look. Boost (tap twice to breach), Ability / Flip and Become are bottom right; the ladder and Globe are above.

Scales affect each other. A solar flare lights the planet's aurora, a tidal pulse energises the reef, and an atomic harmonic makes the animal you dived out of glow. Use abilities at all seven scales, less than a minute apart, for the full resonance.

## Review mode

`/?review=1&seed=5612&checkpoint=dolphin|dolphin-flip|breach|orca|bird|insect|crab|whale|micro|atom|planet|star`

The checkpoint is simulated to the same state every time, then held in near-stillness until the first input. Add `&freeze=1` to stop it completely, `&country=bahamas|japan|norway|brazil|australia` to set the coast, `&quality=high|mobile|low` to force a tier. `window.__GAME_READY__` turns true after the first frames.

`window.__GAME_DEBUG__` has live state (`snapshot()` copies it) plus:

- `setCountry(id)`, `becomeForm(formId)`, `triggerFlip(kind?)`
- `step(frames, ctl)`, `seekCheckpoint(name)`, `freeze()`, `resume()`

## Layout

- `src/game` loop, possession, travel, journal, checkpoints, debug API
- `src/core` countries, forms, scale director, chase camera, post and lens transitions, shared materials, input
- `src/creatures` sculpting toolkit, animal models and skins, swimming, flight, tricks, instincts, fish school
- `src/worlds` reef, island and landmarks, star, planet, plankton, atom
- `src/ui` HUD, country sheet, planet beacons
- `src/shaders` sky, water optics, caustics, light shafts, lens, grade

Tests look for `CHROMIUM_PATH`, then Playwright's browser, then any other installed Chromium. Screenshots land in `shots/`. `tools/shoot.mjs` captures checkpoints from a running preview.
