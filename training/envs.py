"""VectorizedOceanEnv: many small seas at once, entirely in PyTorch tensors (CUDA or CPU, no Python per-world loops).

Agents live in fixed slots, [E worlds, A slots]; whoever is absent or eaten is masked by `alive`. Team 0 is the learned
team in every scenario. In `predator_prey` team 1 is learned as well, by the same network, told apart by obs[7] (role).

Skill: obs[6] is sampled per team per episode. It acts in two ways, on purpose:
  * a handicap (training only): low skill gets shaky aim and noisy muscles, so its experience is of a clumsier animal;
  * the reward: low skill is paid less for success and charged more for effort, so the best thing a low-skill policy
    can do is be lazy. This is what survives into the ONNX file, since the browser adds no noise of its own.
"""
from __future__ import annotations

import math
from typing import NamedTuple

import torch
from torch import Tensor

import physics_config as C

SCENARIOS = ("orca_pod", "predator_prey", "fish_schooling")
DT = 0.1
SUBSTEPS = 2
N_ROCKS = 4
TUNA_SCHOOL = 8
N_PREY_PP = 3
N_SCHOOL = 16

PARAMS = ("max_speed", "cruise_speed", "accel", "turn_rate", "turn_hold", "pitch_rate", "stamina_drain", "stamina_regen",
          "body_radius", "metres", "depth_min", "depth_max", "special_cooldown", "special_speed", "special_time", "special_cost")


class StepResult(NamedTuple):
    obs: Tensor          # [E, A, 32], after any reset
    final_obs: Tensor    # [E, A, 32], before the reset: what a time-out bootstraps from
    reward: Tensor       # [E, A]
    terminated: Tensor   # [E, A] this agent's story is over (eaten, or the hunt was won)
    truncated: Tensor    # [E, A] the clock ran out on it
    alive: Tensor        # [E, A] after any reset
    final_alive: Tensor  # [E, A] before the reset


def wrap(a: Tensor) -> Tensor:
    return torch.remainder(a + math.pi, 2 * math.pi) - math.pi


class VectorizedOceanEnv:
    def __init__(self, scenario: str, num_envs: int, device: str | torch.device = "cpu", seed: int = 0,
                 pod_size: int | None = None, handicap: bool = True):
        """pod_size: None draws 4-12 orcas per episode (half the time the default 6); a number fixes it."""
        if scenario not in SCENARIOS:
            raise ValueError(f"unknown scenario {scenario!r}; expected one of {SCENARIOS}")
        if pod_size is not None and not C.POD_MIN <= pod_size <= C.POD_MAX:
            raise ValueError(f"pod_size must be {C.POD_MIN}..{C.POD_MAX}")
        self.scenario, self.E, self.device, self.pod_size, self.handicap = scenario, num_envs, torch.device(device), pod_size, handicap
        self.gen = torch.Generator(device=self.device).manual_seed(seed)
        self.n0, self.n1 = {"orca_pod": (C.POD_MAX, TUNA_SCHOOL), "predator_prey": (1, N_PREY_PP), "fish_schooling": (N_SCHOOL, 1)}[scenario]
        self.A = self.n0 + self.n1
        self.team = torch.cat([torch.zeros(self.n0), torch.ones(self.n1)]).long().to(self.device)
        self.hunter = (self.team == 0) if scenario != "fish_schooling" else (self.team == 1)
        self.learned = torch.ones(self.A, dtype=torch.bool, device=self.device) if scenario == "predator_prey" else self.team == 0
        self.role = torch.where(self.hunter, 1.0, -1.0)
        self.same = (self.team[:, None] == self.team[None]) & ~torch.eye(self.A, dtype=torch.bool, device=self.device)
        self.foe = self.team[:, None] != self.team[None]
        # Matchups: one row of species per variant of the scenario.
        O, S = C.ORCA, C.SHARK
        rows = {
            "orca_pod": [[O] * C.POD_MAX + [p] * TUNA_SCHOOL for p in (C.SEAL, C.TUNA, C.WHALE_CALF)],
            "predator_prey": [[S] + [C.REEF_FISH] * N_PREY_PP, [C.SEABIRD] + [C.REEF_FISH] * N_PREY_PP, [C.REEF_FISH] + [C.INSECT] * N_PREY_PP],
            "fish_schooling": [[C.REEF_FISH] * N_SCHOOL + [S]],
        }[scenario]
        self.variants = {"orca_pod": ("seal", "tuna", "whale_calf"), "predator_prey": ("shark_fish", "bird_fish", "fish_insect"), "fish_schooling": ("shark_school",)}[scenario]
        self.table = {k: torch.tensor([[getattr(s, k) for s in r] for r in rows], device=self.device) for k in PARAMS}
        self.table["hits"] = torch.tensor([[float(s.hits_to_take) for s in r] for r in rows], device=self.device)
        self.table["air"] = torch.tensor([[s.air for s in r] for r in rows], device=self.device)
        # Per variant: arena radius, seconds, sea-floor range, starting gap range.
        self.setting = torch.tensor({
            "orca_pod": [[60, C.POD_LIMIT, 14, 40, 18, 40]] * 3,
            "predator_prey": [[40, 30, 10, 30, 10, 24], [45, 30, 2.5, 6, 14, 34], [10, 20, 2, 5, 2.5, 6]],
            "fish_schooling": [[40, 30, 10, 30, 12, 26]],
        }[scenario], dtype=torch.float32, device=self.device)
        z = lambda *s, dtype=torch.float32: torch.zeros(num_envs, *s, dtype=dtype, device=self.device)
        A = self.A
        self.s: dict[str, Tensor] = {
            "pos": z(A, 3), "yaw": z(A), "pitch": z(A), "yaw_v": z(A), "pitch_v": z(A), "speed": z(A), "stamina": z(A), "alive": z(A, dtype=torch.bool),
            "cool": z(A), "dash": z(A), "stun": z(A), "hits": z(A), "skill": z(A), "variant": z(dtype=torch.long), "t": z(), "limit": z(), "radius": z(), "floor": z(),
            "rocks": z(N_ROCKS, 3), "goal": z(3), "wait": z(), "eaten": z(), "start_n": z(), "ret0": z(), "ret1": z(),
        }
        for k in PARAMS + ("air",):
            self.s["p_" + k] = z(A, dtype=torch.bool if k == "air" else torch.float32)
        self.stats = {k: torch.zeros((), device=self.device) for k in ("episodes", "return0", "return1", "captured", "survived", "length")}
        self.variant_stats = torch.zeros(len(self.variants), 2, device=self.device)  # episodes, captures
        self.one_episode, self.weight = False, torch.ones(num_envs, device=self.device)   # evaluation counts each world once, or quick endings are over-counted
        self.fixed_skill: tuple[float | None, float | None] = (None, None)

    # ------------------------------------------------------------ randomness
    def rand(self, *shape: int, lo: float = 0.0, hi: float = 1.0) -> Tensor:
        return torch.rand(*shape, device=self.device, generator=self.gen) * (hi - lo) + lo

    def randn(self, *shape: int) -> Tensor:
        return torch.randn(*shape, device=self.device, generator=self.gen)

    # ------------------------------------------------------------ episodes
    def reset(self) -> Tensor:
        self._reset(torch.ones(self.E, dtype=torch.bool, device=self.device))
        return self.observe()

    def _reset(self, mask: Tensor) -> None:
        """Draw a fresh world for everyone and keep it only where asked, so that nothing has to leave the GPU."""
        E, A, n = self.E, self.A, {}
        v = torch.randint(len(self.variants), (E,), device=self.device, generator=self.gen)
        n["variant"] = v
        for k in PARAMS + ("air",):
            n["p_" + k] = self.table[k][v]
        n["hits"], cfg = self.table["hits"][v], self.setting[v]
        n["radius"], n["limit"] = cfg[:, 0], cfg[:, 1]
        n["floor"] = -(cfg[:, 2] + (cfg[:, 3] - cfg[:, 2]) * self.rand(E))
        alive = torch.ones(E, A, dtype=torch.bool, device=self.device)
        if self.scenario == "orca_pod":
            if self.pod_size is None:
                size = torch.randint(C.POD_MIN, C.POD_MAX + 1, (E,), device=self.device, generator=self.gen)
                size = torch.where(self.rand(E) < 0.5, C.POD_DEFAULT, size)
            else:
                size = torch.full((E,), self.pod_size, device=self.device)
            slot = torch.arange(A, device=self.device)
            n_prey = torch.where(v == 1, TUNA_SCHOOL, 1)
            alive = torch.where(slot < self.n0, slot < size[:, None], slot - self.n0 < n_prey[:, None])
        n["alive"] = alive
        n["start_n"] = (alive & ~self.hunter).sum(1).float()
        # The two sides start apart, each huddled round its own middle.
        gap, a = cfg[:, 4] + (cfg[:, 5] - cfg[:, 4]) * self.rand(E), self.rand(E, hi=2 * math.pi)
        mid = torch.stack([torch.cos(a), torch.sin(a)], -1) * gap[:, None] * 0.5
        centre = torch.where(self.team[None, :, None] == 0, mid[:, None], -mid[:, None])
        spread = torch.clamp(n["p_metres"] * 1.6, min=0.9) * torch.where(self.team == 0, math.sqrt(self.n0), math.sqrt(self.n1)) * 0.6
        flat = centre + self.randn(E, A, 2).clamp(-1.8, 1.8) * spread[..., None]
        lo = torch.maximum(n["p_depth_min"], n["floor"][:, None] + n["p_body_radius"] + 0.3)
        hi = torch.minimum(n["p_depth_max"], torch.where(n["p_air"], torch.minimum(n["radius"] * 0.5, n["p_depth_max"].amax(1))[:, None], n["p_depth_max"]))
        lo = torch.where(n["p_air"], torch.clamp(n["p_depth_max"] * 0.12, max=5.0), lo)
        level = torch.where(self.team == 0, self.rand(E, 1), self.rand(E, 1))
        if self.scenario == "predator_prey":  # keep the fish near the surface when that is where the hunter is
            level = torch.where((v == 1)[:, None] & ~self.hunter, 0.6 + 0.4 * level, level)
        n["pos"] = torch.stack([flat[..., 0], (lo + (hi - lo) * (level + 0.08 * self.randn(E, A)).clamp(0, 1)), flat[..., 1]], -1)
        heading = self.rand(E, 2, hi=2 * math.pi)
        n["yaw"] = wrap(heading[:, self.team] + 0.4 * self.randn(E, A))
        n["speed"] = n["p_cruise_speed"].clone()
        n["stamina"] = self.rand(E, A, lo=0.6)
        for k in ("pitch", "yaw_v", "pitch_v", "cool", "dash", "stun"):
            n[k] = torch.zeros(E, A, device=self.device)
        skill = self.rand(E, 2)
        for i, f in enumerate(self.fixed_skill):
            if f is not None:
                skill[:, i] = f
        n["skill"] = skill[:, self.team]
        # Rock pillars standing on the floor: x, z, radius. They never start on top of anyone.
        ra, rr = self.rand(E, N_ROCKS, hi=2 * math.pi), n["radius"][:, None] * self.rand(E, N_ROCKS, lo=0.15, hi=0.95)
        rocks = torch.stack([rr * torch.cos(ra), rr * torch.sin(ra), n["radius"][:, None] * self.rand(E, N_ROCKS, lo=0.03, hi=0.08)], -1)
        near = (torch.cdist(rocks[..., :2], flat) - rocks[..., 2:3] - n["p_metres"][:, None]).amin(-1) < 0.5
        rocks[..., 2] = rocks[..., 2] * ~near
        n["rocks"] = rocks
        n["goal"] = self._new_goal(n["radius"], n["floor"], v)
        for k in ("t", "wait", "eaten", "ret0", "ret1"):
            n[k] = torch.zeros(E, device=self.device)
        for k, new in n.items():
            old = self.s[k]
            self.s[k] = torch.where(mask.view(-1, *[1] * (old.dim() - 1)), new, old)

    def _new_goal(self, radius: Tensor, floor: Tensor, variant: Tensor) -> Tensor:
        """Somewhere for the prey to want to be: food, or the way the school is travelling. Where the hunter works at the
        surface the food is there too; otherwise the prey only has to stay away from it, and nobody learns anything."""
        a, r = self.rand(self.E, hi=2 * math.pi), radius * 0.6 * self.rand(self.E).sqrt()
        u = self.rand(self.E)
        y = floor * (0.15 + 0.55 * u)
        if self.scenario == "predator_prey":
            y = torch.where(variant == 1, -0.3 - 1.5 * u, torch.where(variant == 2, 0.1 + 0.6 * u, y))
        return torch.stack([r * torch.cos(a), y, r * torch.sin(a)], -1)

    # ------------------------------------------------------------ seeing
    @staticmethod
    def forward(yaw: Tensor, pitch: Tensor) -> Tensor:
        c = torch.cos(pitch)
        return torch.stack([-torch.sin(yaw) * c, torch.sin(pitch), -torch.cos(yaw) * c], -1)   # Creature.forward()

    @staticmethod
    def to_local(d: Tensor, yaw: Tensor) -> Tensor:
        s, c = torch.sin(yaw), torch.cos(yaw)
        return torch.stack([d[..., 0] * c - d[..., 2] * s, d[..., 1], -d[..., 0] * s - d[..., 2] * c], -1)

    def _pairs(self) -> tuple[Tensor, Tensor]:
        pos = self.s["pos"]
        d = pos[:, None] - pos[:, :, None]          # [E, i, j, 3]: from i to j
        return d, d.norm(dim=-1)

    def observe(self) -> Tensor:
        s, E, A = self.s, self.E, self.A
        pos, yaw, alive, vmax = s["pos"], s["yaw"], s["alive"], s["p_max_speed"]
        vel = self.forward(yaw, s["pitch"]) * s["speed"][..., None]
        d, dist = self._pairs()
        seen = alive[:, None, :]
        far = 1e6

        def nearest(allowed: Tensor, k: int) -> tuple[Tensor, Tensor, Tensor]:
            dd, j = torch.where(allowed, dist, far).topk(min(k, A), dim=-1, largest=False)
            return torch.gather(d, 2, j[..., None].expand(-1, -1, -1, 3)), dd, j

        def quad(vec: Tensor, length: Tensor, ok: Tensor) -> Tensor:
            q = torch.cat([self.to_local(vec, yaw), length[..., None]], -1) / C.SENSE_RANGE
            return torch.where(ok[..., None], q.clamp(-1, 1), torch.tensor([0.0, 0.0, 0.0, 1.0], device=self.device))

        fv, fd, _ = nearest(self.foe & seen, 1)
        fv, fd = fv[:, :, 0], fd[:, :, 0]
        if self.handicap:   # a novice misjudges where things are
            fv = fv + self.randn(E, A, 3) * (0.12 * (1 - s["skill"]) * fd.clamp(max=C.SENSE_RANGE))[..., None]
        foe = quad(fv, fd, fd < far / 2)
        gv = s["goal"][:, None] - pos
        goal = quad(gv, gv.norm(dim=-1), torch.ones_like(alive))
        none = quad(gv, fd, torch.zeros_like(alive))
        hunt = self.hunter[None, :, None]
        target, threat = torch.where(hunt, foe, goal), torch.where(hunt, none, foe)

        av, ad, aj = nearest(self.same & seen, 2)
        rel = torch.gather(vel, 1, aj.reshape(E, -1, 1).expand(-1, -1, 3)).view(E, A, -1, 3) - vel[:, :, None]
        closing = -(rel * av).sum(-1) / ad.clamp(min=1e-3)
        ally = torch.cat([self.to_local(av, yaw[..., None]) / C.SENSE_RANGE, (closing / vmax[..., None])[..., None]], -1).clamp(-1, 1)
        ally = (ally * (ad < far / 2)[..., None]).reshape(E, A, 8)
        w = (self.same & seen).float()
        centroid = (d * w[..., None]).sum(2) / w.sum(2, keepdim=True).clamp(min=1)
        cl = self.to_local(centroid, yaw) / C.SENSE_RANGE

        o = torch.cat([
            self.to_local(vel, yaw) / vmax[..., None], (pos[..., 1:2] / C.DEPTH_NORM), s["stamina"][..., None], (s["speed"] / vmax)[..., None],
            s["skill"][..., None], self.role[None, :, None].expand(E, -1, 1), target, threat, ally, cl[..., [0, 2]], self._rays()], -1).clamp(-1, 1)
        return o * alive[..., None]

    def _rays(self) -> Tensor:
        """Clearance forward, left, right, up, down and back, over RAY_RANGE."""
        s = self.s
        p, yaw = s["pos"][..., [0, 2]], s["yaw"]
        f = torch.stack([-torch.sin(yaw), -torch.cos(yaw)], -1)
        r = torch.stack([torch.cos(yaw), -torch.sin(yaw)], -1)
        dirs = torch.stack([f, -r, r, -f], 2)                                          # [E, A, 4, 2]
        b = (p[:, :, None] * dirs).sum(-1)                                             # out to the edge of the sea
        wall = -b + (b * b - (p * p).sum(-1, keepdim=True) + s["radius"][:, None, None] ** 2).clamp(min=0).sqrt()
        q = p[:, :, None] - s["rocks"][:, None, :, :2]                                 # [E, A, K, 2]
        bk = torch.einsum("eakc,eadc->eadk", q, dirs)
        cc = ((q * q).sum(-1) - s["rocks"][:, None, :, 2] ** 2)[:, :, None]
        disc = bk * bk - cc
        hit = torch.where((disc > 0) & (bk < 0) & (s["rocks"][:, None, None, :, 2] > 0), (-bk - disc.clamp(min=0).sqrt()).clamp(min=0), 1e6).amin(-1)
        hit = torch.where(s["p_air"][..., None], 1e6, hit)                             # pillars stay under water
        flat = torch.minimum(wall, hit)
        lo, hi = self._levels()
        y = s["pos"][..., 1]
        return (torch.stack([flat[..., 0], flat[..., 1], flat[..., 2], hi - y, y - lo, flat[..., 3]], -1) / C.RAY_RANGE).clamp(0, 1)

    def _levels(self) -> tuple[Tensor, Tensor]:
        s = self.s
        return torch.maximum(s["p_depth_min"], torch.where(s["p_air"], -1e3, s["floor"][:, None] + s["p_body_radius"])), s["p_depth_max"]

    # ------------------------------------------------------------ those who are not learning
    def _scripted(self, d: Tensor, dist: Tensor) -> Tensor:
        """A competent hand-written animal for the other side: flee, school, mind the walls; or chase and lunge."""
        s = self.s
        pos, alive, yaw = s["pos"], s["alive"], s["yaw"]
        seen = alive[:, None, :]
        fd, fj = torch.where(self.foe & seen, dist, 1e6).min(-1)
        fv = torch.gather(d, 2, fj[..., None, None].expand(-1, -1, 1, 3))[:, :, 0]
        # hunters: straight at it, leading by how long it takes to arrive
        vel = self.forward(yaw, s["pitch"]) * s["speed"][..., None]
        fvel = torch.gather(vel, 1, fj[..., None].expand(-1, -1, 3))
        chase = fv + fvel * (fd / 18).clamp(max=0.6)[..., None]                         # PodHunt.strike() leads its goal like this
        # prey: away from every hunter, the nearer the more; then the others, the goal, and off the walls
        near = torch.where(self.foe & seen, 1 / (dist + 1) ** 2, 0.0)
        flee = -(d / (dist[..., None] + 1e-3) * near[..., None]).sum(2)
        flee = flee / flee.norm(dim=-1, keepdim=True).clamp(min=1e-6)
        w = (self.same & seen).float()
        coh = (d * w[..., None]).sum(2) / w.sum(2, keepdim=True).clamp(min=1)
        sep = -(d / (dist[..., None] ** 2 + 0.05) * (w * (dist < 2 * s["p_metres"][..., None]))[..., None]).sum(2)
        flat = pos * torch.tensor([1.0, 0.0, 1.0], device=self.device)
        wall = -flat / s["radius"][:, None, None] * ((flat.norm(dim=-1) / s["radius"][:, None] - 0.65).clamp(min=0) * 7)[..., None]
        gv = s["goal"][:, None] - pos
        fear = (1 - fd / 26).clamp(0, 1)[..., None]
        want = flee * fear * 2.2 + coh * 0.06 + sep * 0.8 + wall + gv / gv.norm(dim=-1, keepdim=True).clamp(min=1) * (1 - fear) * 0.8
        want = torch.where(self.hunter[None, :, None], chase, want)
        want = want + self.randn(*want.shape) * (0.5 * (1 - s["skill"]))[..., None] * want.norm(dim=-1, keepdim=True)
        flatlen = want[..., [0, 2]].norm(dim=-1)
        turn = wrap(torch.atan2(-want[..., 0], -want[..., 2]) - yaw)
        rise = torch.atan2(want[..., 1], flatlen + 1e-3).clamp(-0.9, 0.9) - s["pitch"]
        scare = fear[..., 0]
        throttle = torch.where(self.hunter, torch.where(fd < 22, 1.0, 0.1), torch.where(scare > 0.35, 1.0, -0.6 + scare)) - (1 - s["skill"]) * 0.35
        lunge = torch.where(self.hunter, (fd < 8) & (turn.abs() < 0.5), fd < 5 + s["p_metres"])
        return torch.stack([(turn * 2.5).clamp(-1, 1), (rise * 2.5).clamp(-1, 1), throttle.clamp(-1, 1), torch.where(lunge, 1.0, -1.0)], -1)

    # ------------------------------------------------------------ moving
    def _move(self, a: Tensor) -> tuple[Tensor, Tensor]:
        """@returns how far into a wall each was pushed (m), and whether a dash began."""
        s = self.s
        alive, free = s["alive"], (s["stun"] <= 0).float()
        began = (a[..., 3] > C.SPECIAL_THRESHOLD) & (s["cool"] <= 0) & (s["stamina"] >= s["p_special_cost"]) & alive & (free > 0)
        s["stamina"] = s["stamina"] - s["p_special_cost"] * began
        s["cool"] = torch.where(began, s["p_special_cooldown"], (s["cool"] - DT).clamp(min=0))
        s["dash"] = torch.where(began, s["p_special_time"], s["dash"])
        throttle = torch.where(s["stamina"] > C.BURST_STAMINA, a[..., 2], a[..., 2].clamp(max=C.BURST_THROTTLE))
        effort = (throttle + 1) / 2
        burst = throttle > C.BURST_THROTTLE
        rate = torch.where(burst, -s["p_stamina_drain"], s["p_stamina_regen"] * (1.15 - 0.65 * effort))   # HuntCore.step()
        s["stamina"] = (s["stamina"] + rate * DT).clamp(0, 1)
        want = (C.THROTTLE_MIN + (1 - C.THROTTLE_MIN) * effort) * s["p_max_speed"] * free
        h, push = DT / SUBSTEPS, torch.zeros_like(s["yaw"])
        ease = lambda k: 1 - torch.exp(-k * h) if isinstance(k, Tensor) else 1 - math.exp(-k * h)
        for _ in range(SUBSTEPS):
            dashing = s["dash"] > 0
            fast = (s["speed"] / s["p_max_speed"]).clamp(0, 1)
            turn = s["p_turn_rate"] * (1 + (s["p_turn_hold"] - 1) * fast)
            s["yaw_v"] = s["yaw_v"] + (a[..., 0] * turn * free - s["yaw_v"]) * ease(5.0)                   # Flight.steer(), Creature.swim()
            s["pitch_v"] = s["pitch_v"] + (a[..., 1] * s["p_pitch_rate"] * free - s["pitch_v"]) * ease(9.0)
            s["yaw"] = wrap(s["yaw"] + s["yaw_v"] * h)
            s["pitch"] = (s["pitch"] + s["pitch_v"] * h).clamp(-C.MAX_PITCH, C.MAX_PITCH)
            s["pitch"] = torch.where(a[..., 1].abs() < 0.05, s["pitch"] * math.exp(-0.95 * h), s["pitch"])
            goal = torch.where(dashing, torch.maximum(s["p_special_speed"], want), want)
            k = torch.where(dashing, 15.0, torch.where(s["speed"] > want, 1.5, s["p_accel"]))              # a dash answers at once
            s["speed"] = s["speed"] + (goal - s["speed"]) * ease(k)
            s["dash"] = (s["dash"] - h).clamp(min=0)
            p = s["pos"] + self.forward(s["yaw"], s["pitch"]) * (s["speed"] * h)[..., None] * alive[..., None]
            # edges: surface, floor, the rim of the arena, rock
            lo, hi = self._levels()
            hi = torch.where((self.hunter & ~s["p_air"] & (s["p_metres"] < 1)) & (s["dash"] > 0), C.FISH_LEAP, hi)   # a hunting fish may leap for a fly
            y = torch.minimum(torch.maximum(p[..., 1], lo), hi)
            push = push + (lo - p[..., 1]).clamp(min=0)                                                    # surfacing is not a collision
            s["pitch"] = torch.where((y - p[..., 1]).abs() > 1e-6, s["pitch"] * 0.6, s["pitch"])
            xz = p[..., [0, 2]]
            r = xz.norm(dim=-1)
            over = (r - s["radius"][:, None]).clamp(min=0)
            xz = xz * (1 - over / r.clamp(min=1e-3))[..., None]
            q = xz[:, :, None] - s["rocks"][:, None, :, :2]
            qd = q.norm(dim=-1).clamp(min=1e-3)
            rock = s["rocks"][:, None, :, 2]
            into = torch.where((rock > 0) & ~s["p_air"][..., None], (rock + s["p_body_radius"][..., None] - qd).clamp(min=0), 0.0)
            xz = xz + (q / qd[..., None] * into[..., None]).sum(2)
            push = push + over + into.sum(-1)
            s["pos"] = torch.stack([xz[..., 0], y, xz[..., 1]], -1)
        s["stun"] = (s["stun"] - DT).clamp(min=0)
        return push * alive, began

    def _bites(self) -> Tensor:
        """[E, A, A] hunter i has its mouth on prey j: Ecosystem.touches()."""
        s = self.s
        f = self.forward(s["yaw"], s["pitch"])
        mouth = s["pos"] + f * (s["p_metres"] * C.MOUTH_REACH)[..., None]
        m = mouth[:, :, None] - s["pos"][:, None]                                       # from j's middle to i's mouth
        half = (s["p_metres"] * C.BODY_HALF)[:, None]
        t = torch.minimum(torch.maximum((m * f[:, None]).sum(-1), -half), half)
        gap = (m - f[:, None] * t[..., None]).norm(dim=-1)
        reach = s["p_body_radius"][:, None] + 0.8 * s["p_body_radius"][:, :, None] + C.STRIKE_SLACK
        return (gap < reach) & self.foe & self.hunter[None, :, None] & s["alive"][:, :, None] & s["alive"][:, None]

    # ------------------------------------------------------------ one decision
    def step(self, action: Tensor) -> StepResult:
        s = self.s
        a = action.clamp(-1, 1)
        if self.handicap:
            a = (a + self.randn(*a.shape) * (0.35 * (1 - s["skill"]))[..., None]).clamp(-1, 1)
        d0, dist0 = self._pairs()
        if self.scenario != "predator_prey":
            a = torch.where(self.learned[None, :, None], a, self._scripted(d0, dist0))
        was = s["alive"].clone()
        near0 = torch.where(self.foe & was[:, None], dist0, 1e6).amin(-1)
        goal0 = (s["goal"][:, None] - s["pos"]).norm(dim=-1)
        push, dashed = self._move(a)

        # --- strikes
        s["t"], s["wait"] = s["t"] + DT, (s["wait"] - DT).clamp(min=0)
        bite = self._bites()
        if self.scenario == "orca_pod":      # they go in one at a time
            order = bite.flatten(1).float()
            first = torch.zeros_like(order).scatter_(1, order.argmax(1, keepdim=True), 1.0).bool()
            bite = bite & first.view_as(bite) & (s["wait"] <= 0)[:, None, None]
            s["wait"] = torch.where(bite.flatten(1).any(1), C.STRIKE_WAIT, s["wait"])
        struck, striker = bite.any(1), bite.any(2)
        s["hits"] = s["hits"] - struck.float()
        s["stun"] = torch.where(struck, C.STUN_TIME, s["stun"])
        eaten = struck & (s["hits"] <= 0)
        s["alive"] = was & ~eaten
        s["eaten"] = s["eaten"] + eaten.sum(1)

        # --- how it ends
        prey_left = (s["alive"] & ~self.hunter).any(1)
        won = ~prey_left
        if self.scenario == "orca_pod":
            won = won | ((s["variant"] == 1) & (s["eaten"] >= C.TUNA_QUOTA))
        timeout = (s["t"] >= s["limit"]) & ~won
        done = won | timeout

        reward = self._reward(a, was, push, dashed, near0, goal0, struck, striker, eaten, won) * was
        terminated = (won[:, None] | eaten) & was
        truncated = timeout[:, None] & was & ~eaten
        s["ret0"] = s["ret0"] + (reward * (self.team == 0)).sum(1) / (was & (self.team == 0)).sum(1).clamp(min=1)
        s["ret1"] = s["ret1"] + (reward * (self.team == 1)).sum(1) / (was & (self.team == 1)).sum(1).clamp(min=1)

        # --- books
        f = done.float() * self.weight
        if self.one_episode:
            self.weight = self.weight * ~done
        # "captured" is the hunt succeeding: anything at all caught in a chase, the whole quarry for the pod
        caught = (won if self.scenario == "orca_pod" else s["eaten"] > 0).float() * f
        for k, x in (("episodes", f), ("return0", s["ret0"] * f), ("return1", s["ret1"] * f), ("length", s["t"] * f), ("captured", caught),
                     ("survived", (1 - s["eaten"] / s["start_n"].clamp(min=1)) * f)):
            self.stats[k] += x.sum()
        self.variant_stats.index_add_(0, s["variant"], torch.stack([f, caught], -1))

        final_obs, final_alive = self.observe(), s["alive"].clone()
        # the school's destination moves on once it has been reached
        reached = ((s["goal"][:, None] - s["pos"]).norm(dim=-1) + 1e6 * ~(s["alive"] & ~self.hunter)).amin(1) < (s["radius"] * 0.06).clamp(min=0.8)
        fresh = self._new_goal(s["radius"], s["floor"], s["variant"])
        s["goal"] = torch.where(reached[:, None], fresh, s["goal"])
        self._reset(done)
        return StepResult(self.observe(), final_obs, reward, terminated, truncated, s["alive"], final_alive)

    # ------------------------------------------------------------ what it is all for
    def _reward(self, a, was, push, dashed, near0, goal0, struck, striker, eaten, won) -> Tensor:
        s = self.s
        skill, vmax = s["skill"], s["p_max_speed"]
        d, dist = self._pairs()
        near = torch.where(self.foe & s["alive"][:, None], dist, 1e6).amin(-1)
        ok = (near < 1e5) & (near0 < 1e5)
        progress = torch.where(ok, (near0 - near) / (vmax * DT), 0.0).clamp(-1.5, 1.5)
        keen = 0.25 + 0.75 * skill                                                       # how much success is worth
        effort = ((a[..., 2] + 1) / 2) ** 2 + 0.5 * dashed.float() + 0.15 * a[..., 0] ** 2
        r = -(0.004 + 0.05 * (1 - skill)) * effort                                       # low skill would rather not
        r = r - 0.05 * (push / DT / vmax).clamp(max=2)                                   # walls hurt everyone alike
        r = r - 0.01 * (a[..., :2] ** 2).sum(-1)
        r = r - 0.02 * (s["stamina"] < C.BURST_STAMINA) * skill                          # an expert keeps something back
        w = (self.same & s["alive"][:, None]).float()

        if self.scenario == "orca_pod":
            got = (struck & ~eaten).any(1)
            r = r + 0.06 * keen * progress - 0.01
            r = r + keen * (3.0 * got[:, None] + 2.0 * striker + 4.0 * eaten.any(1)[:, None] + 8.0 * won[:, None])
            # Surrounded? Average the bearings of everyone close to the quarry: a ring cancels out, a queue does not.
            quarry = torch.where(self.foe & s["alive"][:, None], dist, 1e6).argmin(-1)
            share = (quarry[:, :, None] == quarry[:, None]) & s["alive"][:, None] & self.same
            to = torch.gather(d, 2, quarry[..., None, None].expand(-1, -1, 1, 3))[:, :, 0]
            unit = to / to.norm(dim=-1, keepdim=True).clamp(min=1e-3) * (near < 25)[..., None]
            m = share & (near < 25)[:, None] & (near < 25)[:, :, None]
            total = unit + torch.einsum("eij,ejc->eic", m.float(), unit)
            count = 1 + m.sum(-1)
            ring = (1 - total.norm(dim=-1) / count) * (1 - 1 / count) * (near < 25)
            r = r + 0.04 * keen * ring
            r = r - 0.05 * (w * (1 - dist / C.POD_ROOM).clamp(min=0)).sum(-1)            # room to swim (OrcaSwarm.ROOM)
            return r

        fish = ~self.hunter
        dist_goal = (s["goal"][:, None] - s["pos"]).norm(dim=-1)
        toward = ((goal0 - dist_goal) / (vmax * DT)).clamp(-1, 1)
        reef = s["radius"][:, None]
        danger = (1 - near / (0.45 * reef)).clamp(0, 1)
        prey = 0.02 + 0.03 * toward * (1 - danger) - keen * (10.0 * eaten + 0.06 * danger * progress + 0.03 * danger)
        if self.scenario == "predator_prey":
            hunt = 0.08 * keen * progress - 0.01 + 8.0 * keen * eaten.any(1)[:, None] * striker
            return r + torch.where(fish, prey, hunt)

        # Schooling: stay together, swim as one, keep a body's room; and part as one when the shark comes.
        n = w.sum(-1).clamp(min=1)
        centre = (d * w[..., None]).sum(2) / n[..., None]
        spread = centre.norm(dim=-1)
        head = self.forward(s["yaw"], s["pitch"])
        near_w = w * (dist < 6)
        align = (torch.einsum("eij,ejc->eic", near_w, head) * head).sum(-1) / near_w.sum(-1).clamp(min=1)
        crowd = (w * (1 - dist / 0.57).clamp(min=0)).sum(-1)                              # School.step(): pushes off inside sqrt(0.32) m
        school = 0.06 * torch.exp(-(spread / 5) ** 2) - 0.02 * (spread / 12).clamp(max=1) + 0.03 * align - 0.05 * crowd
        lost = eaten.any(1)[:, None] * 0.5 * keen                                         # a loss to one is a loss to all
        return r + torch.where(fish, prey + school - lost, 0.0)

    # ------------------------------------------------------------ reading the books
    def pop_stats(self) -> dict[str, float]:
        """Averages over the episodes finished since the last call (the only place values leave the device)."""
        v = {k: float(x) for k, x in self.stats.items()}
        rows = self.variant_stats.tolist()
        for x in self.stats.values():
            x.zero_()
        self.variant_stats.zero_()
        n = v.pop("episodes")
        out = {"episodes": n, **{k: (x / n if n else float("nan")) for k, x in v.items()}}
        for name, (e, c) in zip(self.variants, rows):
            out[f"captured/{name}"] = c / e if e else float("nan")
        return out
