# Training ECHOTIDE's creature AI

Three small networks (32 inputs, two hidden layers of 64, 4 outputs, about 27 KB as ONNX) steer the orca pod, predators and prey, and fish schools. They learn here, in a PyTorch copy of the sea, and run in the browser.

| File | What it does |
|---|---|
| `physics_config.py` | Speeds, turning, stamina and sizes, each citing the TypeScript it came from |
| `envs.py` | `VectorizedOceanEnv`: thousands of worlds at once, all in tensors |
| `next_physics.py`, `next_envs.py` | The same for the five newer policies, [below](#more-creatures) |
| `ppo.py` | Actor, critic, PPO/MAPPO, checkpoints, evaluation |
| `train.py` | Command line |
| `export_onnx.py` | ONNX export, checks, `manifest.json` |
| `build_notebook.py` | Generates `echotide_creature_ai_colab.ipynb`; edit this, not the notebook |
| `plots.py`, `webgl_benchmark.py` | Used by the notebook |

## Smoke test on a CPU

```bash
pip install torch numpy onnx onnxruntime nbformat matplotlib
python training/train.py --scenario all --smoke --export-dir public/ai/policies
```

This takes a few minutes and proves that everything works. The policies it makes are **placeholders** (`"placeholder": true` in the manifest): valid files, barely trained.

## Real training on Colab

1. Merge your training changes into `main` on GitHub. The notebook clones `main`; to train from another branch, change `BRANCH` in cell 3.
2. Open the current `echotide_creature_ai_colab.ipynb` from `main` in Colab, not an old copy saved in Drive, which may clone an old branch, and choose an L4, or an A100 with High-RAM.
3. *Runtime > Run all*, and allow access to Drive.

Everything is saved in `MyDrive/ECHOTIDE Training/`: `checkpoints`, `policies`, `benchmarks`.

**After a disconnect,** reconnect and *Run all* again. Each scenario picks up from its last checkpoint; one that has reached its target is only evaluated again. On the command line, add `--resume`. Without it training starts over, and the old checkpoint is kept as `*.bak.pt`.

## Put the policies in the game

Copy the three `.onnx` files **and** `manifest.json` from `ECHOTIDE Training/policies` to `public/ai/policies/`. Before committing, check that the manifest lists all three, says `"trainedOn": "colab-gpu"`, and has no placeholder.

If only the export failed, there is no need to train again. Put `<scenario>_latest.pt` and `<scenario>_eval.json` from `checkpoints` in a folder and export on a CPU, which adds the policy to the manifest already there:

```bash
python training/export_onnx.py --scenario fish_schooling --checkpoint-dir path/to/folder --export-dir public/ai/policies
```

The exporter rejects wrong shapes, NaN or infinity, and actions more than 1e-6 outside [-1, 1]. That margin is there because ONNX Runtime's Tanh can round to just past 1; the game clamps actions as it reads them.

## More creatures

Five more policies with the same network and shapes, trained on their own. `--scenario all` and notebook cells 1 to 10 are still the first three; these are `--scenario next`, or one at a time.

| Policy | Learns | Also there, hand-written | Steps |
|---|---|---|---|
| `raptor_dive` | 2 seabirds or Pteranodon | fish or sardines that rise to feed and sink again | 50 M |
| `raptor_pack` | 3 to 6 Velociraptors | a hadrosaur, full-grown or young; a T-Rex in a third of the hunts | 50 M |
| `shark_hunt` | 1 shark | 3 fish, a turtle, 2 squid or a sea lion | 40 M |
| `sea_lion_hunt` | 2 sea lions | 4 fish, sardines or squid; a shark | 50 M |
| `reef_stealth` | an octopus and a crab, one network | crabs, a second octopus, a shark or dolphin | 50 M |

**In Colab:** run cells 1, 2 and 3, tick `TRAIN_NEW_CREATURES` in cell 11, and run cells 11 to 18. Until this is on `main`, set `BRANCH` in cell 3 to the branch that has it. The results go to `ECHOTIDE Training/new_creatures`: `checkpoints` (with `_metrics.json`, `_metrics.csv` with a row per update, and `_eval.json`), `policies` (ONNX and its own `manifest.json`) and `charts`.

**On a CPU,** to see that it works (not a useful policy):

```bash
python training/train.py --scenario next --smoke --steps 8192 --num-envs 64 --checkpoint-dir /tmp/next --export-dir /tmp/next/policies
```

`survived` here is always the share of *learning* animals left. `captured` is: a fish carried up to 12 m, the hadrosaur down, anything caught, two catches, or, for the reef, the average of octopus fed and crab fed.

### How they are connected to the game

`src/ai/NextCreatures.ts` describes the animals and applies the steering; `BALANCE` at the top holds every limit. They are not in `SCENARIOS`, which still lists the first three: `NEXT_SCENARIOS` are fetched one at a time by `LearnedAIController.want`, when an animal that needs one is about, and one that fails or is slow is dropped alone.

- **Steering only.** A policy has 30 to 35% of the wheel. The food webs still roll for every catch, and the player is never steered, and never a target.
- **Not used** where the evaluation was poor: sharks and sea lions after squid keep `predator_prey`.
- **Lent to the food webs while it is on**, and taken back when it is not: an appetite and a breath for sea lions, hiding for wild octopus and crab, turns for raptors, fishing trips for Pteranodon.

To replace one, copy its `.onnx` to `public/ai/policies/` and its entry to that folder's `manifest.json`. **Do not overwrite that manifest with the new one:** it lists the first three. What each slot has to hold is in its `integration` entry (`NOTES` in `next_physics.py`):

| Policy | Where | Who, and when | Differs from the first three |
|---|---|---|---|
| `raptor_dive` | `Ecosystem.stalk`, `hunt`; Pteranodon in `EraWorld` | `bird` stalking or hunting; now goes to `predator_prey`. Pteranodon has no hunt in the game yet | Target: nearest fish above -2 m, else nearest. With a catch: 40 m ahead at y = 18. `flies = true` for the rays |
| `raptor_pack` | `EraEcology.hunt` | `velociraptor` with `wits.prey` | `Beast`, not `Creature`: `BUILDS.run` is the top speed. y and rays from the ground underfoot. `LearnedCreatures.step` stops outside the ocean, so it needs its own caller |
| `shark_hunt` | `Ecosystem.hunt` | `shark` stalking or hunting; now goes to `predator_prey` | Threat is always absent |
| `sea_lion_hunt` | new `sea-lion` row in `Ecosystem`'s `DIET` | `sea-lion` | obs[24] is breath left, obs[25] is 0. The game gives breath only to the diver, so the sea lion needs its own |
| `reef_stealth` | `pickBodies`, which skips both today | `octopus` role 1, `crab` role -1 | obs[24] is how hidden, obs[25] is cover. Throttle at or below -0.8 means stop and hide. `hush` and `buried` work only for the player today |

The table is from before they were connected. **What the game did not have,** and is marked `DERIVED`: breath for sea lions, a sea lion that dies of one bite, scraps for the crab, stopping by throttle, and a snatch that has to come within 3 m (the game allows 9 m and rolls a die).

## Things to know

- **Conventions.** The contract leaves axes and signs open. They are fixed in `CONVENTIONS` in `physics_config.py` and copied into the manifest: local vectors are [right, up, forward], and positive yaw turns left. `src/` has to agree, or animals steer in mirror image.
- **Skill.** `obs[6]` is the only thing that changes with difficulty. Low skill is rewarded less for success and charged more for effort, so the network itself learns to be lazier. Evaluation adds no noise, so the gap it reports is the one players get.
- **Seal and tuna** are not in the game yet. Their numbers are estimates, marked `DERIVED`.
- **If the game's physics change,** update `physics_config.py` and retrain.
