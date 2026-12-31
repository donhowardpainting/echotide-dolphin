"""The pictures the Colab notebook saves: how training went, how each matchup came out, and how fast the game runs."""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

INK, SOFT, GRID, AXIS = "#191919", "#666666", "#e7e7e7", "#c2c2c2"
BLUE, ORANGE = "#257de0", "#f47230"
RAMP = ("#84b9f3", "#257de0", "#0f4a96")
TITLES = {"orca_pod": "Orca pod", "predator_prey": "Predator and prey", "fish_schooling": "Fish school",
          "raptor_dive": "Seabird and Pteranodon dive", "raptor_pack": "Raptor pack", "shark_hunt": "Shark hunt", "sea_lion_hunt": "Sea lion hunt", "reef_stealth": "Octopus and crab"}
RATE = {"orca_pod": ("captured", "Hunts won"), "predator_prey": ("captured", "Hunts with a catch"), "fish_schooling": ("survived", "Fish surviving"),
        "raptor_dive": ("captured", "Fish carried off"), "raptor_pack": ("captured", "Hunts won"), "shark_hunt": ("captured", "Hunts with a catch"),
        "sea_lion_hunt": ("captured", "Hunts with two catches"), "reef_stealth": ("captured", "Well fed")}
# Those with something to be afraid of get a second line for how many live through it.
RISKY = ("raptor_pack", "sea_lion_hunt", "reef_stealth")
# (key in the eval file, label): which outcome each learned side is trying for
EVAL = {"orca_pod": [("team", "captured", "Hunts won")], "predator_prey": [("hunter", "captured", "Hunter: catches"), ("prey", "survived", "Prey: survival")],
        "fish_schooling": [("team", "survived", "Fish surviving")],
        "raptor_dive": [("team", "grabbed", "Grabbed a fish"), ("team", "captured", "Carried it off")],
        "raptor_pack": [("team", "captured", "Hunts won"), ("team", "survived", "Raptors surviving")], "shark_hunt": [("team", "captured", "Hunts with a catch")],
        "sea_lion_hunt": [("team", "captured", "Two catches"), ("team", "survived", "Sea lions surviving")],
        "reef_stealth": [("team", "octopus_fed", "Octopus\nfed"), ("team", "octopus_survived", "Octopus\nsurviving"), ("team", "crab_fed", "Crab\nfed"), ("team", "crab_survived", "Crab\nsurviving")]}


def _dress(ax, title: str) -> None:
    ax.set_title(title, loc="left", fontsize=10, color=INK)
    ax.tick_params(colors=SOFT, labelsize=8, length=0)
    ax.grid(axis="y", color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    for k, sp in ax.spines.items():
        sp.set_visible(k == "bottom")
        sp.set_color(AXIS)


def _line(ax, rows, key: str, color: str, label: str | None = None) -> None:
    pts = [(r["steps"] / 1e6, r[key]) for r in rows if r.get(key) is not None]
    if not pts:
        ax.text(0.5, 0.5, "no finished episodes", transform=ax.transAxes, ha="center", color=SOFT, fontsize=9)
        return
    x, y = zip(*pts)
    k = 2 / (max(1, len(y) // 40) + 1)
    smooth, v = [], y[0]
    for q in y:
        v += k * (q - v)
        smooth.append(v)
    if len(y) > 40:
        ax.plot(x, y, color=color, alpha=0.2, linewidth=1)
    ax.plot(x, smooth, color=color, linewidth=2, label=label)


def plot_training(checkpoint_dir: str | Path, out: str | Path) -> Path:
    folder = Path(checkpoint_dir)
    names = [n for n in TITLES if (folder / f"{n}_metrics.json").exists()]
    if not names:
        raise FileNotFoundError(f"no *_metrics.json in {folder}: train something first")
    fig, axes = plt.subplots(len(names), 3, figsize=(13, 3.3 * len(names)), squeeze=False, facecolor="white")
    for (a, b, c), n in zip(axes, names):
        rows = json.loads((folder / f"{n}_metrics.json").read_text())
        two = n == "predator_prey"
        _dress(a, f"{TITLES[n]}: episode reward")
        _line(a, rows, "return0", BLUE, "Hunter" if two else None)
        if two:
            _line(a, rows, "return1", ORANGE, "Prey")
            a.legend(frameon=False, fontsize=8, labelcolor=SOFT)
        key, what = RATE[n]
        _dress(b, f"{TITLES[n]}: {what.lower()}")
        _line(b, rows, key, BLUE, what if n in RISKY else None)
        if n in RISKY:
            _line(b, rows, "survived", ORANGE, "Surviving")
            b.legend(frameon=False, fontsize=8, labelcolor=SOFT)
        b.set_ylim(0, 1.02)
        b.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1, decimals=0))
        for ax in (a, b):
            ax.set_xlabel("million world steps", fontsize=8, color=SOFT)
        _dress(c, f"{TITLES[n]}: novice against expert")
        ev = folder / f"{n}_eval.json"
        if ev.exists():
            data = json.loads(ev.read_text())
            for i, (side, metric, _) in enumerate(EVAL[n]):
                for j, (skill, color) in enumerate(((0.2, ORANGE), (0.95, BLUE))):
                    v = data[f"{side}@{skill:g}"][metric] or 0
                    x = i + (j - 0.5) * 0.3
                    c.bar(x, v, 0.27, color=color, label=f"skill {skill:g}" if i == 0 else None)
                    c.text(x, v + 0.02, f"{v:.0%}", ha="center", fontsize=8, color=INK)
            c.set_xticks(range(len(EVAL[n])), [e[2] for e in EVAL[n]])
            c.set_xlim(-0.6, len(EVAL[n]) - 0.4)
            c.legend(frameon=False, fontsize=8, labelcolor=SOFT, loc="upper right")
        else:
            c.text(0.5, 0.5, "not evaluated yet", transform=c.transAxes, ha="center", color=SOFT, fontsize=9)
        c.set_ylim(0, 1.3)
        c.set_yticks([0, 0.5, 1], ["0%", "50%", "100%"])
    fig.tight_layout(h_pad=2.5, w_pad=2.5)
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, dpi=150)
    plt.close(fig)
    return out


def plot_matchups(checkpoint_dir: str | Path, out: str | Path) -> Path:
    """The newer policies, expert against each kind of prey or danger: an average can hide one that was never learned."""
    folder = Path(checkpoint_dir)
    rows = []
    for n in list(TITLES)[3:]:
        ev = folder / f"{n}_eval.json"
        if ev.exists():
            got = json.loads(ev.read_text())["team@0.95"]
            rows += [(f"{TITLES[n]}: {k.split('/')[1].replace('_', ' ')}", v or 0) for k, v in got.items() if k.startswith("captured/")]
    if not rows:
        raise FileNotFoundError(f"no evaluation of a newer policy in {folder}: train one first")
    fig, ax = plt.subplots(figsize=(9, 0.8 + 0.34 * len(rows)), facecolor="white")
    _dress(ax, "Success at skill 0.95, by matchup")
    at = range(len(rows))
    ax.barh(at, [v for _, v in rows], 0.6, color=BLUE)
    for i, (_, v) in enumerate(rows):
        ax.text(v + 0.01, i, f"{v:.0%}", va="center", fontsize=8, color=INK)
    ax.set_yticks(at, [k for k, _ in rows])
    ax.invert_yaxis()
    ax.grid(False)
    ax.set_xlim(0, 1.1)
    ax.set_xticks([0, 0.5, 1], ["0%", "50%", "100%"])
    fig.tight_layout()
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(out, dpi=150)
    plt.close(fig)
    return out


def plot_benchmark(report: dict, out: str | Path) -> Path:
    rows = [r for r in report["scenes"] if "fps" in r]
    if not rows:
        raise RuntimeError("no scene was measured")
    fig, (a, b) = plt.subplots(1, 2, figsize=(13, 4.2), facecolor="white")
    names, at = [r["scene"] for r in rows], range(len(rows))
    _dress(a, "Frames per second")
    a.bar(at, [r["fps"] for r in rows], 0.5, color=BLUE)
    for i, r in enumerate(rows):
        a.text(i, r["fps"], f"{r['fps']:.0f}" if r["fps"] >= 10 else f"{r['fps']:.1f}", ha="center", va="bottom", fontsize=9, color=INK)
    _dress(b, "Frame time, milliseconds")
    for j, k in enumerate(("p50", "p95", "p99")):
        xs = [i + (j - 1) * 0.25 for i in at]
        b.bar(xs, [r[f"{k}_ms"] for r in rows], 0.22, color=RAMP[j], label=k)
        for x, r in zip(xs, rows):
            b.text(x, r[f"{k}_ms"], f"{r[f'{k}_ms']:.0f}" if r[f"{k}_ms"] >= 10 else f"{r[f'{k}_ms']:.1f}", ha="center", va="bottom", fontsize=8, color=INK)
    b.legend(frameon=False, fontsize=9, labelcolor=SOFT, ncols=3, loc="upper center", bbox_to_anchor=(0.5, -0.1))
    for ax in (a, b):
        ax.set_xticks(at, names)
        ax.margins(y=0.12)
    kind = "hardware WebGL" if report["hardware"] else "SOFTWARE RENDERING: not a GPU result"
    fig.suptitle(f"ECHOTIDE live benchmark: {kind}\n{report['renderer']}", x=0.01, ha="left", fontsize=11, color=INK)
    fig.tight_layout()
    out = Path(out)
    fig.savefig(out, dpi=150)
    plt.close(fig)
    return out
