"""PPO / MAPPO in plain PyTorch.

One actor is shared by every learned animal in a scenario. With `centralized=True` (all but predator_prey and shark_hunt) the
critic also sees the averaged observations of both teams (CTDE); with False it sees only what the actor sees.
The actor is exactly the network that ships, so exporting it is a matter of copying six arrays.
"""
from __future__ import annotations

import csv
import json
import math
import os
import signal
import time
from dataclasses import asdict, dataclass
from pathlib import Path

import torch
from torch import Tensor, nn

from envs import SCENARIOS, VectorizedOceanEnv
from next_envs import NEXT_SCENARIOS, NextCreatureEnv
from physics_config import ACTION_DIM, CONTRACT_VERSION, OBS_DIM


ALL_SCENARIOS = (*SCENARIOS, *NEXT_SCENARIOS)
INDEPENDENT = ("predator_prey", "shark_hunt")       # plain PPO: rivals, or an animal on its own


def make_env(scenario: str, num_envs: int, device, seed: int, pod_size: int | None = None, handicap: bool = True) -> VectorizedOceanEnv:
    if scenario in NEXT_SCENARIOS:
        return NextCreatureEnv(scenario, num_envs, device, seed=seed, handicap=handicap)
    return VectorizedOceanEnv(scenario, num_envs, device, seed=seed, pod_size=pod_size, handicap=handicap)


class ActorMLP(nn.Module):
    """obs [batch, 32] -> action [batch, 4] in [-1, 1]. The only network the browser ever runs."""

    def __init__(self, obs_dim: int = OBS_DIM, hidden: int = 64, action_dim: int = ACTION_DIM):
        super().__init__()
        self.net = nn.Sequential(nn.Linear(obs_dim, hidden), nn.Tanh(), nn.Linear(hidden, hidden), nn.Tanh(), nn.Linear(hidden, action_dim), nn.Tanh())
        for i, gain in ((0, math.sqrt(2)), (2, math.sqrt(2)), (4, 0.01)):
            nn.init.orthogonal_(self.net[i].weight, gain)
            nn.init.zeros_(self.net[i].bias)

    def forward(self, obs: Tensor) -> Tensor:
        return self.net(obs)


class Critic(nn.Module):
    def __init__(self, centralized: bool, hidden: int = 256):
        super().__init__()
        self.centralized = centralized
        dim = OBS_DIM * 3 + 2 if centralized else OBS_DIM
        self.net = nn.Sequential(nn.Linear(dim, hidden), nn.Tanh(), nn.Linear(hidden, hidden), nn.Tanh(), nn.Linear(hidden, 1))

    def forward(self, obs: Tensor, alive: Tensor, n0: int, n_learned: int) -> Tensor:
        """obs [B, A, 32] of everyone -> value [B, n_learned]. The averages ignore absent agents, so any pod size fits."""
        x = obs[:, :n_learned]
        if self.centralized:
            w = alive.float()[..., None]
            sides = [(obs[:, i] * w[:, i]).sum(1) / w[:, i].sum(1).clamp(min=1) for i in (slice(0, n0), slice(n0, None))]
            count = [w[:, i].mean(1) for i in (slice(0, n0), slice(n0, None))]
            x = torch.cat([x, torch.cat(sides + count, -1)[:, None].expand(-1, n_learned, -1)], -1)
        return self.net(x).squeeze(-1)


@dataclass
class PPOConfig:
    scenario: str
    total_steps: int            # world steps: one step of one world, however many animals are in it
    num_envs: int
    checkpoint_dir: str
    rollout: int = 64
    epochs: int = 4
    minibatches: int = 8
    lr: float = 3e-4
    gamma: float = 0.99         # about ten seconds of foresight at 10 Hz
    lam: float = 0.95
    clip: float = 0.2
    entropy: float = 0.002
    value_coef: float = 0.5
    max_grad: float = 0.5
    target_kl: float = 0.03
    save_every: int = 20        # updates
    seed: int = 7
    device: str = "cpu"
    pod_size: int | None = None
    max_hours: float | None = None
    smoke: bool = False

    @property
    def centralized(self) -> bool:
        return self.scenario not in INDEPENDENT


def checkpoint_path(directory: str | Path, scenario: str) -> Path:
    return Path(directory) / f"{scenario}_latest.pt"


def _replace(path: Path, write) -> None:
    """Write beside, then swap: a session that dies half way through a save leaves the last good file alone."""
    tmp = path.with_name(path.name + ".tmp")
    write(tmp)
    os.replace(tmp, path)


def write_csv(path: Path, rows: list[dict]) -> None:
    """One line per update. A column that turns up late, or is empty for a while, still gets its place."""
    names = list(dict.fromkeys(k for r in rows for k in r))
    with path.open("w", newline="") as f:
        w = csv.DictWriter(f, names)
        w.writeheader()
        w.writerows(rows)


def load_checkpoint(directory: str | Path, scenario: str, device: str = "cpu") -> dict | None:
    """The newest readable checkpoint, falling back to the one before it. None if there has never been one."""
    path, errors = checkpoint_path(directory, scenario), []
    for p in (path, path.with_suffix(".prev.pt")):
        if not p.exists():
            continue
        try:
            ck = torch.load(p, map_location=device, weights_only=True)
        except Exception as e:  # a truncated file on a flaky Drive mount
            errors.append(f"{p.name}: {e}")
            continue
        if ck.get("version") != CONTRACT_VERSION or ck.get("scenario") != scenario:
            raise RuntimeError(f"{p} is for {ck.get('scenario')} / {ck.get('version')}, not {scenario} / {CONTRACT_VERSION}")
        return ck
    if errors:
        raise RuntimeError("no readable checkpoint: " + "; ".join(errors))
    return None


class Trainer:
    def __init__(self, cfg: PPOConfig):
        if cfg.scenario not in ALL_SCENARIOS:
            raise ValueError(cfg.scenario)
        if cfg.rollout * cfg.num_envs < cfg.minibatches:
            raise ValueError("rollout * num_envs must be at least the number of minibatches")
        torch.manual_seed(cfg.seed)
        if cfg.device.startswith("cuda"):
            torch.set_float32_matmul_precision("high")
        self.cfg, self.device = cfg, torch.device(cfg.device)
        self.actor = ActorMLP().to(self.device)
        self.log_std = nn.Parameter(torch.full((ACTION_DIM,), -0.5, device=self.device))
        self.critic = Critic(cfg.centralized).to(self.device)
        self.params = [*self.actor.parameters(), self.log_std, *self.critic.parameters()]
        self.opt = torch.optim.Adam(self.params, lr=cfg.lr, eps=1e-5)
        self.ret_mean, self.ret_var = torch.zeros((), device=self.device), torch.ones((), device=self.device)
        self.steps = self.updates = 0
        self.seconds = 0.0
        self.history: list[dict] = []

    # ------------------------------------------------------------ disk
    def save(self) -> Path:
        c = self.cfg
        path = checkpoint_path(c.checkpoint_dir, c.scenario)
        path.parent.mkdir(parents=True, exist_ok=True)
        state = {
            "version": CONTRACT_VERSION, "scenario": c.scenario, "config": asdict(c), "actor": self.actor.state_dict(), "log_std": self.log_std.detach(),
            "critic": self.critic.state_dict(), "opt": self.opt.state_dict(), "ret_mean": self.ret_mean, "ret_var": self.ret_var,
            "steps": self.steps, "updates": self.updates, "seconds": self.seconds, "history": self.history,
        }
        if path.exists():
            os.replace(path, path.with_suffix(".prev.pt"))
        _replace(path, lambda p: torch.save(state, p))
        _replace(path.with_name(f"{c.scenario}_metrics.json"), lambda p: p.write_text(json.dumps(self.history)))
        if c.scenario in NEXT_SCENARIOS:
            _replace(path.with_name(f"{c.scenario}_metrics.csv"), lambda p: write_csv(p, self.history))
        return path

    def resume(self) -> bool:
        ck = load_checkpoint(self.cfg.checkpoint_dir, self.cfg.scenario, self.cfg.device)
        if ck is None:
            return False
        self.actor.load_state_dict(ck["actor"])
        self.critic.load_state_dict(ck["critic"])
        self.log_std.data.copy_(ck["log_std"])
        self.opt.load_state_dict(ck["opt"])
        self.ret_mean, self.ret_var = ck["ret_mean"].to(self.device), ck["ret_var"].to(self.device)
        self.steps, self.updates, self.seconds, self.history = ck["steps"], ck["updates"], ck["seconds"], ck["history"]
        return True

    # ------------------------------------------------------------ learning
    def value(self, obs: Tensor, alive: Tensor) -> Tensor:
        """In reward units; the network itself works in normalised ones."""
        return self.critic(obs, alive, self.env.n0, self.L) * self.ret_var.sqrt() + self.ret_mean

    def train(self) -> dict:
        c = self.cfg
        per_update = c.num_envs * c.rollout
        goal = max(1, math.ceil(c.total_steps / per_update))
        self.env = env = make_env(c.scenario, c.num_envs, c.device, seed=c.seed + 1009 * self.updates, pod_size=c.pod_size)
        self.L = L = env.A if c.scenario == "predator_prey" else env.n0
        T, E, A = c.rollout, c.num_envs, env.A
        zeros = lambda *s, dtype=torch.float32: torch.zeros(T, E, *s, dtype=dtype, device=self.device)
        B_obs, B_alive = zeros(A, OBS_DIM), zeros(A, dtype=torch.bool)
        B_act, B_logp, B_rew, B_val, B_end = zeros(L, ACTION_DIM), zeros(L), zeros(L), zeros(L), zeros(L, dtype=torch.bool)
        teams = [env.team[:L] == k for k in range(2 if c.scenario == "predator_prey" else 1)]
        obs, alive = env.reset(), env.s["alive"].clone()
        env.s["t"] = env.rand(E) * env.s["limit"]      # start the clocks out of step, or every world would finish in the same update

        stop = {"now": False}
        def ask(*_):
            stop["now"] = True
        try:
            old = signal.signal(signal.SIGTERM, ask)
        except ValueError:      # not the main thread
            old = None
        began, first = time.time(), self.updates
        why = "target reached"
        try:
            while self.steps < c.total_steps:
                if stop["now"] or (c.max_hours and time.time() - began > c.max_hours * 3600):
                    why = "interrupted" if stop["now"] else f"time budget of {c.max_hours} h used"
                    break
                tick = time.time()
                frac = max(0.05, 1 - self.steps / c.total_steps)
                for g in self.opt.param_groups:
                    g["lr"] = c.lr * frac

                # --- live
                with torch.no_grad():
                    std = self.log_std.clamp(-2.5, 0.3).exp()
                    for t in range(T):
                        mean = self.actor(obs[:, :L])
                        act = mean + std * torch.randn_like(mean)
                        B_obs[t], B_alive[t], B_act[t] = obs, alive, act
                        B_logp[t] = self._logp(act, mean, std)
                        B_val[t] = self.value(obs, alive)
                        full = torch.zeros(E, A, ACTION_DIM, device=self.device)
                        full[:, :L] = act
                        r = env.step(full)
                        # Running out of time is not the same as dying: what would have come next still counts.
                        late = self.value(r.final_obs, r.final_alive) * r.truncated[:, :L]
                        B_rew[t] = r.reward[:, :L] + c.gamma * late
                        B_end[t] = r.terminated[:, :L] | r.truncated[:, :L]
                        obs, alive = r.obs, r.alive.clone()
                    adv, last, nxt = torch.zeros_like(B_rew), torch.zeros(E, L, device=self.device), self.value(obs, alive)
                    for t in reversed(range(T)):
                        go = (~B_end[t]).float()
                        last = B_rew[t] + c.gamma * nxt * go - B_val[t] + c.gamma * c.lam * go * last
                        adv[t], nxt = last, B_val[t]
                    ret = adv + B_val
                    mask = B_alive[:, :, :L]
                    m = mask.float()
                    n = m.sum().clamp(min=1)
                    mu = (ret * m).sum() / n
                    var = ((ret - mu) ** 2 * m).sum() / n
                    k = 1.0 if self.updates == 0 else 0.05
                    self.ret_mean, self.ret_var = self.ret_mean + k * (mu - self.ret_mean), (self.ret_var + k * (var - self.ret_var)).clamp(min=1e-4)
                    for who in teams:       # hunter and hunted are scored each against its own kind
                        tm = m * who
                        tn = tm.sum().clamp(min=1)
                        am = (adv * tm).sum() / tn
                        sd = (((adv - am) ** 2 * tm).sum() / tn).sqrt()
                        adv = torch.where(who, (adv - am) / (sd + 1e-6), adv)
                    ret = (ret - self.ret_mean) / self.ret_var.sqrt()

                # --- learn
                fo, fa, fact, flp, fadv, fret = (x.flatten(0, 1) for x in (B_obs, B_alive, B_act, B_logp, adv, ret))
                size, sums, count = T * E // c.minibatches, torch.zeros(4, device=self.device), 0
                for _ in range(c.epochs):
                    kl_epoch = torch.zeros((), device=self.device)
                    order = torch.randperm(T * E, device=self.device)
                    for i in range(c.minibatches):
                        j = order[i * size:(i + 1) * size]
                        o, al = fo[j], fa[j]
                        w = al[:, :L].float()
                        wn = w.sum().clamp(min=1)
                        std = self.log_std.clamp(-2.5, 0.3).exp()
                        lp = self._logp(fact[j], self.actor(o[:, :L]), std)
                        dlp = lp - flp[j]
                        ratio = dlp.exp()
                        gain = torch.minimum(ratio * fadv[j], ratio.clamp(1 - c.clip, 1 + c.clip) * fadv[j])
                        pi_loss = -(gain * w).sum() / wn
                        v_loss = 0.5 * (nn.functional.smooth_l1_loss(self.critic(o, al, env.n0, L), fret[j], reduction="none", beta=5.0) * w).sum() / wn
                        ent = (std.log() + 0.5 * math.log(2 * math.pi * math.e)).sum()
                        self.opt.zero_grad(set_to_none=True)
                        (pi_loss + c.value_coef * v_loss - c.entropy * ent).backward()
                        nn.utils.clip_grad_norm_(self.params, c.max_grad)
                        self.opt.step()
                        kl = (((ratio - 1) - dlp) * w).sum().detach() / wn
                        kl_epoch += kl / c.minibatches
                        sums += torch.stack([pi_loss.detach(), v_loss.detach(), ent.detach(), kl])
                        count += 1
                    if float(kl_epoch) > c.target_kl:
                        break

                self.updates += 1
                self.steps += per_update
                took = time.time() - tick
                self.seconds += took
                pl, vl, en, kl = (sums / count).tolist()
                if not all(math.isfinite(x) for x in (pl, vl, en, kl)):
                    raise FloatingPointError(f"training diverged at update {self.updates}; the last checkpoint is intact")
                row = {"update": self.updates, "steps": self.steps, "sps": per_update / took, "policy_loss": pl, "value_loss": vl, "entropy": en, "kl": kl,
                       "reward_per_step": float((B_rew * m).sum() / n), **{k: (None if isinstance(x, float) and math.isnan(x) else x) for k, x in env.pop_stats().items()}}
                self.history.append(row)
                if self.updates % max(1, min(goal // 10, c.save_every)) == 0 or self.updates == first + 1:
                    eta = (c.total_steps - self.steps) * (time.time() - began) / max(1, (self.updates - first) * per_update)
                    recent = {k: next((h[k] for h in reversed(self.history[-20:]) if h[k] is not None), None) for k in ("return0", "captured", "survived")}
                    show = lambda k: "   --" if recent[k] is None else f"{recent[k]:5.2f}"
                    print(f"[{c.scenario}] {self.steps:>12,}/{c.total_steps:,}  return {show('return0')}  captured {show('captured')}  survived {show('survived')}"
                          f"  kl {kl:.4f}  {row['sps']:,.0f} steps/s  about {max(0, eta) / 60:.1f} min left", flush=True)
                if self.updates % c.save_every == 0:
                    self.save()
        except KeyboardInterrupt:
            why = "interrupted"
        finally:
            if old is not None:
                signal.signal(signal.SIGTERM, old)
        self.save()
        print(f"[{c.scenario}] {why}: {self.steps:,} steps, {self.updates} updates, {self.seconds / 60:.1f} min in all", flush=True)
        return {"interrupted": why == "interrupted", "steps": self.steps, "updates": self.updates, "last": self.history[-1] if self.history else None}

    @staticmethod
    def _logp(act: Tensor, mean: Tensor, std: Tensor) -> Tensor:
        return (-0.5 * ((act - mean) / std) ** 2 - std.log() - 0.5 * math.log(2 * math.pi)).sum(-1)


@torch.no_grad()
def evaluate(actor: ActorMLP, scenario: str, skills: tuple[float, ...] = (0.2, 0.95), num_envs: int = 256, device: str = "cpu", seed: int = 4242) -> dict:
    """What the exported network does by itself: no exploration, no training handicap, one episode in every world.

    Only obs[6] differs between the columns, so any gap between them is the policy's own doing, as it will be in the game.
    """
    actor = actor.to(device).eval()
    # In a chase both sides are learned: vary one and hold the other at 0.5.
    sides = {"hunter": 0, "prey": 1} if scenario == "predator_prey" else {"team": 0}
    out: dict[str, dict] = {}
    for side, team in sides.items():
        for skill in skills:
            env = make_env(scenario, num_envs, device, seed=seed, pod_size=6 if scenario == "orca_pod" else None, handicap=False)
            env.one_episode = True
            env.fixed_skill = (skill, 0.5) if team == 0 else (0.5, skill)
            obs = env.reset()
            speed = torch.zeros((), device=env.device)
            limit = int(float(env.setting[:, 1].max()) / 0.1) + 2
            who = env.team == team
            for _ in range(limit):
                r = env.step(actor(obs))
                obs = r.obs
                speed += obs[..., 5][:, who].sum() / r.alive[:, who].sum().clamp(min=1)
            row = env.pop_stats()
            row["return"] = row.pop("return0") if team == 0 else row.pop("return1")
            row.pop("return0", None), row.pop("return1", None)
            row["mean_speed"] = float(speed) / limit
            out[f"{side}@{skill:g}"] = {k: (None if math.isnan(v) else round(v, 4)) for k, v in row.items()}
    actor.train()
    return out
