# ECHOTIDE

Become anything, from a star to an atom. You open mid-swim as a dolphin over a sunlit reef; get close to a creature, press `E`, and you are it, while the body you left keeps swimming. Vite, TypeScript, Three.js, GLSL and Web Audio. Every mesh, texture and sound is procedural.

    npm install && npm run dev
    npm run typecheck && npm run build && npm run test:e2e

## Play

| Key | Does |
| --- | --- |
| `WASD` / arrows / drag | Steer |
| `Shift` | Boost (crab: hop). Boost upward as a dolphin, whale or manta to breach; steer in the air to spin |
| `Space` | Ability of the current form |
| `E` / click the reticle | Become the highlighted creature |
| `Z` / `X` / wheel | Dive to a smaller scale / rise to a larger one |
| `1`-`7` / click the ladder | Star, planet, whale, dolphin, crab, plankton, atom |
| `J` `M` `R` | Journal, mute, reset |

Touch: stick on the left, ability, boost and Become on the right, ladder above.

Scales affect each other. A solar flare lights the planet's aurora, a tidal pulse energises the reef, and an atomic harmonic makes the animal you dived out of glow. Use abilities at all seven scales, less than a minute apart, for the full resonance.

## Review mode

`/?review=1&seed=5612&checkpoint=dolphin|breach|crab|whale|micro|atom|planet|star`

The checkpoint is simulated to the same state every time, then held in near-stillness until the first input. Add `&freeze=1` to stop it completely, `&quality=high|mobile|low` to force a tier. `window.__GAME_READY__` turns true after the first frames; `window.__GAME_DEBUG__` has live state plus `step(frames, ctl)`, `seekCheckpoint(name)`, `freeze()`, `resume()` and `snapshot()`.

## Layout

- `src/game` loop, possession, journal, checkpoints
- `src/core` scale director, chase camera, post and lens transitions, shared materials, input
- `src/creatures` sculpting toolkit, animal models and skins, locomotion and instincts, fish school
- `src/worlds` reef, star, planet, plankton, atom
- `src/shaders` sky, water optics, caustics, light shafts, lens, grade

Tests look for `CHROMIUM_PATH`, then Playwright's browser, then any other installed Chromium. Screenshots land in `shots/`. `tools/shoot.mjs` captures checkpoints from a running preview.
