"""Train ECHOTIDE's creature policies.

  python training/train.py --scenario all --smoke --export-dir public/ai/policies     a few minutes on a CPU
  python training/train.py --scenario orca_pod --steps 200000000 --resume             the real thing, on a GPU
  python training/train.py --scenario next --resume                                   the five newer policies; `all` is the first three only
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import torch  # noqa: E402

from envs import SCENARIOS  # noqa: E402
from export_onnx import export_all  # noqa: E402
from ppo import NEXT_SCENARIOS, PPOConfig, Trainer, checkpoint_path, evaluate  # noqa: E402

STEPS = {"orca_pod": 150_000_000, "predator_prey": 150_000_000, "fish_schooling": 100_000_000,
         "raptor_dive": 50_000_000, "raptor_pack": 50_000_000, "shark_hunt": 40_000_000, "sea_lion_hunt": 50_000_000, "reef_stealth": 50_000_000}
SMOKE = {"steps": 200_000, "num_envs": 128, "rollout": 32, "minibatches": 4}


def auto_envs(device: str) -> int:
    """As many worlds as the card has room for: T4 (16 GB), L4 (24 GB), A100 (40 or 80 GB)."""
    if not device.startswith("cuda"):
        return 256
    gb = torch.cuda.get_device_properties(0).total_memory / 2 ** 30
    return 2048 if gb < 20 else 4096 if gb < 32 else 8192


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--scenario", default="all", choices=("all", "next", *SCENARIOS, *NEXT_SCENARIOS), help="all: the first three; next: the five newer ones")
    ap.add_argument("--steps", type=int, help="world steps per scenario (default: 100-150 million; 40-50 million for the newer ones)")
    ap.add_argument("--num-envs", type=int, help="parallel worlds (default: by GPU memory)")
    ap.add_argument("--checkpoint-dir", help="default: training/checkpoints, or training/checkpoints/smoke with --smoke")
    ap.add_argument("--export-dir", help="write ONNX policies and manifest.json here when done")
    ap.add_argument("--resume", action="store_true", help="carry on from the last checkpoint if there is one")
    ap.add_argument("--smoke", action="store_true", help="tiny CPU run that proves every part works; not a useful policy")
    ap.add_argument("--max-hours", type=float, help="stop each scenario cleanly after this long; --resume continues it")
    ap.add_argument("--save-every", type=int, default=20, help="updates between checkpoints")
    ap.add_argument("--pod-size", type=int, help="fix the orca pod at 4-12 (default: drawn anew each episode)")
    ap.add_argument("--device", default=None, help="cuda or cpu (default: cuda if present; --smoke is always cpu)")
    ap.add_argument("--threads", type=int, default=1, help="CPU threads. One is quickest for tensors this small, by far so on a busy machine; try 4 with --num-envs 1024 or more")
    ap.add_argument("--seed", type=int, default=7)
    a = ap.parse_args()

    device = "cpu" if a.smoke else a.device or ("cuda" if torch.cuda.is_available() else "cpu")
    if device == "cpu":
        torch.set_num_threads(max(1, a.threads))
    folder = a.checkpoint_dir or str(HERE / "checkpoints" / ("smoke" if a.smoke else ""))
    names = {"all": SCENARIOS, "next": NEXT_SCENARIOS}.get(a.scenario, (a.scenario,))
    envs = a.num_envs or (SMOKE["num_envs"] if a.smoke else auto_envs(device))
    print(f"device {device}, {envs} worlds, checkpoints in {folder}", flush=True)

    for name in names:
        cfg = PPOConfig(name, a.steps or (SMOKE["steps"] if a.smoke else STEPS[name]), envs, folder, device=device, seed=a.seed, pod_size=a.pod_size,
                        save_every=a.save_every, max_hours=a.max_hours, smoke=a.smoke)
        if a.smoke:
            cfg.rollout, cfg.minibatches = SMOKE["rollout"], SMOKE["minibatches"]
        t = Trainer(cfg)
        if a.resume and t.resume():
            print(f"[{name}] resuming at {t.steps:,} steps (update {t.updates})", flush=True)
        elif checkpoint_path(folder, name).exists() and not a.smoke:
            keep = checkpoint_path(folder, name)
            keep.replace(keep.with_suffix(".bak.pt"))
            print(f"[{name}] starting over without --resume; the old checkpoint is kept as {keep.with_suffix('.bak.pt').name}", flush=True)
        if t.train()["interrupted"]:
            print("Saved. Run the same command with --resume to carry on.", flush=True)
            return 130
        result = evaluate(t.actor, name, num_envs=128 if a.smoke else 512, device=device)
        (Path(folder) / f"{name}_eval.json").write_text(json.dumps(result, indent=1))
        for k, v in result.items():
            print(f"[{name}] eval {k:<12} return {v['return']:7.2f}  captured {v['captured']:.2f}  survived {v['survived']:.2f}  mean speed {v['mean_speed']:.2f}", flush=True)
    if a.export_dir:
        export_all(names, folder, a.export_dir)
        print(f"Exported to {a.export_dir}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
