"""Writes echotide_creature_ai_colab.ipynb. Edit this file, not the notebook: `python training/build_notebook.py`."""
from __future__ import annotations

from pathlib import Path

import nbformat
from nbformat.v4 import new_code_cell, new_markdown_cell, new_notebook

OUT = Path(__file__).with_name("echotide_creature_ai_colab.ipynb")
CELLS: list = []


def md(text: str) -> None:
    CELLS.append(new_markdown_cell(text.strip(), id=f"text-{len(CELLS):02d}"))


def code(text: str, title: str) -> None:
    CELLS.append(new_code_cell(f"#@title {title}\n{text.strip()}", id=f"code-{len(CELLS):02d}", metadata={"cellView": "form"}))


md("""
# ECHOTIDE: train the creature AI

Trains three small neural networks (about 27 KB each) that steer ECHOTIDE's animals, checks them, and saves them to your Google Drive ready to drop into the game.

**To use it:** choose a GPU under *Runtime > Change runtime type*, then *Runtime > Run all*, and allow access to Drive when asked. If Colab disconnects, reconnect and choose *Run all* again: training carries on from the last checkpoint.

**Which GPU:** L4 is the best value. An A100 with High-RAM runs more worlds at once and suits longer runs. T4 works, more slowly.

| Scenario | Time limit per session | L4 (about 1.9 units/h) | A100 40 GB (about 5.4 units/h) | T4 (about 1.2 units/h) |
|---|---|---|---|---|
| `orca_pod` | 3 h | 5.7 units | 16.2 units | 3.6 units |
| `predator_prey` | 1.5 h | 2.9 units | 8.1 units | 1.8 units |
| `fish_schooling` | 1.5 h | 2.9 units | 8.1 units | 1.8 units |
| **All three** | **6 h at most** | **about 11 units** | **about 32 units** | **about 7 units** |

The hours are limits that the notebook enforces (cell 4), not predictions: a scenario ends sooner if it reaches its target number of steps, and each one prints its real speed and time left as it runs. The unit rates are third-party measurements from 2026. Google changes them, and an 80 GB A100 costs more, so check *Runtime > View resources* for yours.
""")

md("## 1. Check the GPU")
code("""
import subprocess
try:
    print(subprocess.run(['nvidia-smi'], capture_output=True, text=True, check=True).stdout)
except (FileNotFoundError, subprocess.CalledProcessError):
    raise SystemExit('No GPU. Choose Runtime > Change runtime type > L4 (or A100 with High-RAM), then Run all.')
import torch
gpu = torch.cuda.get_device_properties(0)
GPU_GB = gpu.total_memory / 2**30
print(f'{gpu.name}, {GPU_GB:.0f} GB, PyTorch {torch.__version__}')
""", "1. GPU check")

md("## 2. Connect Google Drive\nCheckpoints, finished policies and benchmarks go to `MyDrive/ECHOTIDE Training`, where they outlive this session.")
code("""
from google.colab import drive
from pathlib import Path
drive.mount('/content/drive')
ROOT = Path('/content/drive/MyDrive/ECHOTIDE Training')
CHECKPOINTS, POLICIES, BENCHMARKS = ROOT / 'checkpoints', ROOT / 'policies', ROOT / 'benchmarks'
for p in (CHECKPOINTS, POLICIES, BENCHMARKS):
    p.mkdir(parents=True, exist_ok=True)
print('Saving to', ROOT)
""", "2. Mount Drive")

md("## 3. Get the code")
code("""
import os, signal, subprocess, sys
REPO, BRANCH = 'https://github.com/donhowardpainting/echotide-dolphin', 'feat/learned-creature-ai'
CODE = Path('/content/echotide-dolphin')

def sh(*cmd, **kw):
    return subprocess.run([str(c) for c in cmd], check=True, **kw)

def has(branch):
    return bool(subprocess.run(['git', 'ls-remote', '--heads', REPO, branch], capture_output=True, text=True).stdout.strip())

branch = BRANCH if has(BRANCH) else 'main'
if (CODE / '.git').exists():
    sh('git', '-C', CODE, 'fetch', '--depth', '1', 'origin', branch)
    sh('git', '-C', CODE, 'checkout', '-q', '-B', branch, 'FETCH_HEAD')
else:
    sh('git', 'clone', '-q', '--depth', '1', '--branch', branch, REPO, CODE)
if not (CODE / 'training/train.py').exists():
    raise SystemExit(f'The {branch} branch has no training/ folder. Push {BRANCH} to GitHub (or merge it into main), then run this cell again.')
sh(sys.executable, '-m', 'pip', 'install', '-q', 'onnx', 'onnxruntime', 'onnxscript', 'matplotlib')

def run(*cmd):
    '''Run a program with its output shown live. Stopping the cell lets it save before it goes.'''
    p = subprocess.Popen([str(c) for c in cmd], cwd=CODE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env={**os.environ, 'PYTHONUNBUFFERED': '1'})
    try:
        for line in p.stdout:
            print(line, end='')
        p.wait()
    except KeyboardInterrupt:
        p.send_signal(signal.SIGTERM)
        print(p.communicate()[0])
        raise
    if p.returncode:
        raise RuntimeError(f'Stopped with exit code {p.returncode}; the reason is printed above.')

commit = subprocess.run(['git', '-C', str(CODE), 'log', '-1', '--format=%h %s'], capture_output=True, text=True).stdout.strip()
print(f'Ready: {branch} at {commit}')
""", "3. Clone the repo and install packages")

md("""
## 4. Settings
The defaults are ready to go. Untick a scenario to skip it.

- **Steps** count steps of one world, however many animals are in it. To train further later, raise the number and run again.
- **Hours** limit each scenario per session. Running again gives it that long again, from where it stopped.
- **RESUME** off starts over. The old checkpoint is kept beside the new one as `*.bak.pt`.
""")
code("""
TRAIN_ORCA_POD = True  #@param {type:"boolean"}
TRAIN_PREDATOR_PREY = True  #@param {type:"boolean"}
TRAIN_FISH_SCHOOLING = True  #@param {type:"boolean"}
ORCA_POD_STEPS = 150000000  #@param {type:"integer"}
PREDATOR_PREY_STEPS = 150000000  #@param {type:"integer"}
FISH_SCHOOLING_STEPS = 100000000  #@param {type:"integer"}
ORCA_POD_HOURS = 3.0  #@param {type:"number"}
PREDATOR_PREY_HOURS = 1.5  #@param {type:"number"}
FISH_SCHOOLING_HOURS = 1.5  #@param {type:"number"}
RESUME = True  #@param {type:"boolean"}
NUM_ENVS = 0  #@param {type:"integer"}
#@markdown NUM_ENVS 0 chooses by GPU memory: 2048 on a T4, 4096 on an L4, 8192 on an A100.

envs = NUM_ENVS or (2048 if GPU_GB < 20 else 4096 if GPU_GB < 32 else 8192)

def train(scenario, steps, hours):
    run(sys.executable, 'training/train.py', '--scenario', scenario, '--steps', steps, '--num-envs', envs, '--max-hours', hours,
        '--checkpoint-dir', CHECKPOINTS, '--save-every', 10, *(['--resume'] if RESUME else []))

print(f'{envs} worlds at once, resume {"on" if RESUME else "off"}')
""", "4. Training settings")

md("## 5. Orca pod (MAPPO)\n4 to 12 orcas learn to surround and take a seal, a tuna school or a whale calf. The critic sees the whole pod while training; each orca acts only on what it senses.\n\n`captured` is the share of hunts won.")
code("train('orca_pod', ORCA_POD_STEPS, ORCA_POD_HOURS) if TRAIN_ORCA_POD else print('Skipped')", "5. Train orca_pod")

md("## 6. Predator and prey (PPO)\nOne network plays both sides of three chases: shark and fish, seabird and fish, fish and insect. As both sides improve together, `captured` may level off or swing. That is normal.")
code("train('predator_prey', PREDATOR_PREY_STEPS, PREDATOR_PREY_HOURS) if TRAIN_PREDATOR_PREY else print('Skipped')", "6. Train predator_prey")

md("## 7. Fish school (MAPPO)\n16 fish learn to school and to part around a hunting shark. `survived` is the share of fish left at the end.")
code("train('fish_schooling', FISH_SCHOOLING_STEPS, FISH_SCHOOLING_HOURS) if TRAIN_FISH_SCHOOLING else print('Skipped')", "7. Train fish_schooling")

md("## 8. How did it go?\nThe right-hand column compares the same network at skill 0.2 and skill 0.95. Expect a clear gap; if there is none, that policy needs more training.")
code("""
from IPython.display import Image, display
sys.path.insert(0, str(CODE / 'training'))
from plots import plot_training
display(Image(str(plot_training(CHECKPOINTS, BENCHMARKS / 'training_curves.png'))))
""", "8. Training curves")

md("## 9. Export for the game\nWrites the ONNX files and `manifest.json`, and checks each one against PyTorch at batch sizes 1, 8 and 64. A file that fails is not saved.")
code("""
for s in ('orca_pod', 'predator_prey', 'fish_schooling'):
    if (CHECKPOINTS / f'{s}_latest.pt').exists():
        run(sys.executable, 'training/export_onnx.py', '--scenario', s, '--checkpoint-dir', CHECKPOINTS, '--export-dir', POLICIES)
    else:
        print(f'{s}: not trained yet, so not exported')
print()
for p in sorted(POLICIES.iterdir()):
    print(f'{p.name:<24}{p.stat().st_size:>8,} bytes')
print('\\nTo use them, copy everything in', POLICIES, 'into public/ai/policies/ in the repo.')
""", "9. Export and verify ONNX")

md("""
## 10. How fast does the live game run on this GPU?
Opens the live site in Chromium and times four scenes with the frame-rate cap off. This does not affect the policies.

Look at the renderer it prints. It should name the NVIDIA GPU. If it says **software rendering**, Chromium could not reach the GPU in this session and the numbers do not describe it.
""")
code("""
sh(sys.executable, '-m', 'pip', 'install', '-q', 'playwright')
run(sys.executable, '-m', 'playwright', 'install', '--with-deps', 'chromium')
try:
    run(sys.executable, 'training/webgl_benchmark.py', '--setup-nvidia', '--out', BENCHMARKS, '--url', 'https://echotide-dolphin.vercel.app')
finally:
    if (BENCHMARKS / 'webgl_benchmark.png').exists():
        display(Image(str(BENCHMARKS / 'webgl_benchmark.png')))
print('Saved webgl_benchmark.json, .csv and .png to', BENCHMARKS)
""", "10. Live WebGL benchmark")


def main() -> None:
    nb = new_notebook(cells=CELLS, metadata={
        "accelerator": "GPU", "colab": {"provenance": [], "gpuType": "L4", "machine_shape": "hm", "toc_visible": True},
        "kernelspec": {"display_name": "Python 3", "name": "python3"}, "language_info": {"name": "python"}})
    nbformat.validate(nb)
    nbformat.write(nb, OUT)
    print(f"{OUT.name}: {len(CELLS)} cells")


if __name__ == "__main__":
    main()
