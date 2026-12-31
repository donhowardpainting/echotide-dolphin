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

1. Push this branch to GitHub. The notebook clones it from there.
2. Open `echotide_creature_ai_colab.ipynb` in Colab and choose an L4, or an A100 with High-RAM.
3. *Runtime > Run all*, and allow access to Drive.

Everything is saved in `MyDrive/ECHOTIDE Training/`: `checkpoints`, `policies`, `benchmarks`.

**After a disconnect,** reconnect and *Run all* again. Each scenario picks up from its last checkpoint; one that has reached its target is only evaluated again. On the command line, add `--resume`. Without it training starts over, and the old checkpoint is kept as `*.bak.pt`.

## Put the policies in the game

Copy the three `.onnx` files **and** `manifest.json` from `ECHOTIDE Training/policies` to `public/ai/policies/`. Before committing, check that the manifest says `"trainedOn": "colab-gpu"` and that no policy is a placeholder.

## Things to know

- **Conventions.** The contract leaves axes and signs open. They are fixed in `CONVENTIONS` in `physics_config.py` and copied into the manifest: local vectors are [right, up, forward], and positive yaw turns left. `src/` has to agree, or animals steer in mirror image.
- **Skill.** `obs[6]` is the only thing that changes with difficulty. Low skill is rewarded less for success and charged more for effort, so the network itself learns to be lazier. Evaluation adds no noise, so the gap it reports is the one players get.
- **Seal and tuna** are not in the game yet. Their numbers are estimates, marked `DERIVED`.
- **If the game's physics change,** update `physics_config.py` and retrain.
