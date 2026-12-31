"""Checkpoint -> ONNX (opset 17), proved equal to PyTorch, and listed in manifest.json.

The graph is written out node by node with onnx.helper rather than traced. Three Gemm/Tanh pairs do not need a tracer, and
this way the file is the same whichever torch version Colab ships (recent exporters start at opset 18 and convert down).
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import time
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch
from onnx import TensorProto, helper, numpy_helper

from envs import SCENARIOS
from next_physics import NOTES
from physics_config import ACTION_DIM, CONTRACT_VERSION, CONVENTIONS, OBS_DIM
from ppo import ALL_SCENARIOS, INDEPENDENT, NEXT_SCENARIOS, ActorMLP, load_checkpoint

MAX_BYTES = 200_000
OPSET, IR_VERSION = 17, 8
TOLERANCE = 1e-5
BOUND_SLACK = 1e-6      # ONNX Runtime's float32 Tanh can land one ulp (1.2e-7) outside [-1, 1]; the game clamps every action anyway
ABOUT = {
    "orca_pod": "Orca pod cooperative hunting: 4-12 orcas against a seal, a tuna school or a whale calf",
    "predator_prey": "Chase and escape for both sides: shark/fish, seabird/fish, fish/insect. obs[7] picks the side",
    "fish_schooling": "Fish schooling with predator evasion",
    "raptor_dive": "Seabirds and Pteranodon circle, dive on fish near the surface and climb away with them",
    "raptor_pack": "A pack of 3-6 Raptors surrounds and brings down a hadrosaur, and gives way to a T-Rex",
    "shark_hunt": "A shark intercepts fish, turtles, squid and sea lions",
    "sea_lion_hunt": "Sea lions chase fish and squid, come up for air and keep clear of a shark",
    "reef_stealth": "Octopus and crab find food on the reef and hide from what eats them. obs[7] picks which",
}


def build_model(actor: ActorMLP, name: str) -> onnx.ModelProto:
    nodes, weights, x = [], [], "obs"
    layers = [m for m in actor.net if isinstance(m, torch.nn.Linear)]
    for i, lin in enumerate(layers):
        for k, v in (("weight", lin.weight), ("bias", lin.bias)):
            weights.append(numpy_helper.from_array(v.detach().cpu().numpy().astype(np.float32), f"fc{i}.{k}"))
        y = "action" if i == len(layers) - 1 else f"h{i}"
        nodes += [helper.make_node("Gemm", [x, f"fc{i}.weight", f"fc{i}.bias"], [f"z{i}"], f"fc{i}", transB=1), helper.make_node("Tanh", [f"z{i}"], [y], f"tanh{i}")]
        x = y
    graph = helper.make_graph(nodes, name, [helper.make_tensor_value_info("obs", TensorProto.FLOAT, ["batch", OBS_DIM])],
                              [helper.make_tensor_value_info("action", TensorProto.FLOAT, ["batch", ACTION_DIM])], weights)
    model = helper.make_model(graph, opset_imports=[helper.make_opsetid("", OPSET)], ir_version=IR_VERSION, producer_name="echotide-training")
    onnx.checker.check_model(model, full_check=True)
    return model


def check_actions(y: np.ndarray, batch: int, name: str) -> None:
    """Raise, saying what is wrong, unless `y` is one finite action in [-1, 1] for each agent. Rounding is forgiven; nothing else is."""
    if y.shape != (batch, ACTION_DIM):
        raise RuntimeError(f"{name}: bad output for batch {batch}: shape {y.shape}, expected {(batch, ACTION_DIM)}")
    if not np.isfinite(y).all():
        raise RuntimeError(f"{name}: bad output for batch {batch}: {int((~np.isfinite(y)).sum())} of {y.size} values are NaN or infinite")
    over = np.abs(y.astype(np.float64)) - 1
    if over.max() > BOUND_SLACK:
        raise RuntimeError(f"{name}: bad output for batch {batch}: {int((over > BOUND_SLACK).sum())} of {y.size} values outside [-1, 1], "
                           f"by up to {over.max():.3g} (allowed {BOUND_SLACK:g}); range {float(y.min())!r} to {float(y.max())!r}")


def verify(path: Path, actor: ActorMLP | None = None) -> dict:
    """Raise if the file breaks the contract; otherwise say how big, how exact and how quick it is."""
    size = path.stat().st_size
    if size >= MAX_BYTES:
        raise RuntimeError(f"{path.name} is {size} bytes; the limit is {MAX_BYTES}")
    model = onnx.load(str(path))
    opset = {o.domain: o.version for o in model.opset_import}.get("")
    sess = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    i, o = sess.get_inputs(), sess.get_outputs()
    if opset != OPSET or len(i) != 1 or len(o) != 1 or i[0].name != "obs" or o[0].name != "action" or i[0].type != "tensor(float)" or o[0].type != "tensor(float)" \
            or i[0].shape[1:] != [OBS_DIM] or o[0].shape[1:] != [ACTION_DIM] or isinstance(i[0].shape[0], int):
        raise RuntimeError(f"{path.name} breaks the {CONTRACT_VERSION} contract: opset {opset}, {[(k.name, k.type, k.shape) for k in (*i, *o)]}")
    rng, worst, latency = np.random.default_rng(0), 0.0, {}
    for batch in (1, 8, 64):
        x = rng.uniform(-1, 1, (batch, OBS_DIM)).astype(np.float32)
        y = sess.run(["action"], {"obs": x})[0]
        check_actions(y, batch, path.name)
        if actor is not None:
            with torch.no_grad():
                worst = max(worst, float(np.abs(actor.cpu()(torch.from_numpy(x)).numpy() - y).max()))
        runs = []
        for _ in range(200):
            t = time.perf_counter()
            sess.run(["action"], {"obs": x})
            runs.append((time.perf_counter() - t) * 1e6)
        latency[str(batch)] = round(float(np.median(runs)), 1)
    if worst > TOLERANCE:
        raise RuntimeError(f"{path.name} differs from PyTorch by {worst:.2e}")
    return {"sizeBytes": size, "maxAbsDiff": worst if actor is not None else None, "latencyUs": latency}


def export_policy(scenario: str, checkpoint_dir: str | Path, export_dir: str | Path) -> dict:
    ck = load_checkpoint(checkpoint_dir, scenario)
    if ck is None:
        raise FileNotFoundError(f"no {scenario} checkpoint in {checkpoint_dir}; train it first")
    actor = ActorMLP()
    actor.load_state_dict(ck["actor"])
    actor.eval()
    out = Path(export_dir)
    out.mkdir(parents=True, exist_ok=True)
    path, tmp = out / f"{scenario}.onnx", out / f"{scenario}.onnx.tmp"
    onnx.save(build_model(actor, scenario), str(tmp))
    try:
        checks = verify(tmp, actor)     # nothing that fails is ever put where the game would load it
    except Exception:
        tmp.unlink()
        raise
    os.replace(tmp, path)
    cfg = ck["config"]
    evals = Path(checkpoint_dir) / f"{scenario}_eval.json"
    return {
        "file": path.name, "description": ABOUT[scenario], "sizeBytes": checks["sizeBytes"], "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
        "algorithm": "PPO" if scenario in INDEPENDENT else "MAPPO", "trainSteps": ck["steps"], "updates": ck["updates"],
        "trainedOn": "colab-gpu" if cfg["device"].startswith("cuda") and not cfg["smoke"] else "cpu-smoke",
        "placeholder": bool(cfg["smoke"]), "eval": json.loads(evals.read_text()) if evals.exists() else None, "checks": checks,
        **({"integration": NOTES[scenario]} if scenario in NOTES else {}),
    }


def write_manifest(export_dir: str | Path, fresh: dict[str, dict]) -> dict:
    """Add these policies to the manifest, leaving any others that are already there as they were."""
    path = Path(export_dir) / "manifest.json"
    policies: dict[str, dict] = {}
    if path.exists():
        old = json.loads(path.read_text())
        if old.get("version") == CONTRACT_VERSION:
            policies = {k: v for k, v in old["policies"].items() if (Path(export_dir) / v["file"]).exists()}
    policies.update({k: {x: y for x, y in v.items() if x != "checks"} for k, v in fresh.items()})
    policies = {k: policies[k] for k in ALL_SCENARIOS if k in policies}
    manifest = {
        "version": CONTRACT_VERSION, "obsDim": OBS_DIM, "actionDim": ACTION_DIM,
        "trainedOn": "colab-gpu" if all(p["trainedOn"] == "colab-gpu" for p in policies.values()) else "cpu-smoke",   # as good as its weakest member
        "updatedAt": datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z"),
        "opset": OPSET, "input": "obs", "output": "action", "conventions": CONVENTIONS, "policies": policies,
    }
    tmp = path.with_name("manifest.json.tmp")
    tmp.write_text(json.dumps(manifest, indent=2, allow_nan=False) + "\n")
    os.replace(tmp, path)
    return manifest


def export_all(scenarios, checkpoint_dir, export_dir) -> dict:
    """Each stands alone: one that fails is reported at the end, after all the others are written and listed."""
    fresh, failed = {}, {}
    for s in scenarios:
        try:
            fresh[s] = export_policy(s, checkpoint_dir, export_dir)
        except Exception as e:
            failed[s] = e
            print(f"[export] {s} FAILED: {e}", flush=True)
            continue
        c = fresh[s]["checks"]
        print(f"[export] {s}.onnx  {c['sizeBytes']:,} bytes  max |torch - onnx| {c['maxAbsDiff']:.1e}  median latency "
              + "  ".join(f"batch {b}: {u} us" for b, u in c["latencyUs"].items()), flush=True)
    manifest = write_manifest(export_dir, fresh) if fresh else {}
    if failed:
        raise RuntimeError("not exported: " + "; ".join(f"{k}: {e}" for k, e in failed.items())) from next(iter(failed.values()))
    return manifest


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--scenario", default="all", choices=("all", "next", *SCENARIOS, *NEXT_SCENARIOS), help="all: the first three; next: the five newer ones")
    ap.add_argument("--checkpoint-dir", required=True)
    ap.add_argument("--export-dir", help="default: public/ai/policies; for the newer ones, next_policies inside the checkpoint folder, as the game does not use them yet")
    a = ap.parse_args()
    names = {"all": SCENARIOS, "next": NEXT_SCENARIOS}.get(a.scenario, (a.scenario,))
    export_all(names, a.checkpoint_dir, a.export_dir or (Path(a.checkpoint_dir) / "next_policies" if names[0] in NEXT_SCENARIOS else "public/ai/policies"))
