# Training ECHOTIDE's creature AI

Three small networks (32 inputs, two hidden layers of 64, 4 outputs, about 27 KB as ONNX) steer the orca pod, predators and prey, and fish schools. They learn here, in a PyTorch copy of the sea, and run in the browser.

| File | What it does |
|---|---|
| `physics_config.py` | Speeds, turning, stamina and sizes, each citing the TypeScript it came from |
| `envs.py` | `VectorizedOceanEnv`: thousands of worlds at once, all in tensors |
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

## Things to know

- **Conventions.** The contract leaves axes and signs open. They are fixed in `CONVENTIONS` in `physics_config.py` and copied into the manifest: local vectors are [right, up, forward], and positive yaw turns left. `src/` has to agree, or animals steer in mirror image.
- **Skill.** `obs[6]` is the only thing that changes with difficulty. Low skill is rewarded less for success and charged more for effort, so the network itself learns to be lazier. Evaluation adds no noise, so the gap it reports is the one players get.
- **Seal and tuna** are not in the game yet. Their numbers are estimates, marked `DERIVED`.
- **If the game's physics change,** update `physics_config.py` and retrain.
