"""Five more worlds: raptor_dive, raptor_pack, shark_hunt, sea_lion_hunt and reef_stealth.

They share the first three scenarios' observation, actions, clock and handicap (envs.py), and nothing here changes those.
Slots are [E worlds, A animals]. Team 0 learns; team 1 is prey and team 2 is danger, both hand-written. Who eats whom is a
table, so an animal can hunt and be hunted at once: obs target is the nearest thing it eats, obs threat the nearest that eats it.

Rewards pay for every metre of progress, measured to the same animal before and after the step, so that there is something to
learn from long before the first catch. In training a third of the hunts begin close in and already facing the prey: a catch is
seen early, and the approach is learned backwards from it. Evaluation always starts from the real distance.
"""
from __future__ import annotations

import math
from dataclasses import fields

import torch
from torch import Tensor

import next_physics as P
import physics_config as C
from envs import DT, N_ROCKS, PARAMS, SUBSTEPS, StepResult, VectorizedOceanEnv, wrap

NEXT_SCENARIOS = ("raptor_dive", "raptor_pack", "shark_hunt", "sea_lion_hunt", "reef_stealth")
EASY = 0.34                     # share of training episodes that begin close in
NEXT_PARAMS = PARAMS + ("gait", "sense", "mouth", "bite_loss", "dive_gain", "climb_loss", "min_speed", "stand", "shy")
FAR = 1e6

# learned, prey and danger slots; then one row of bodies per variant (None: an empty slot)
_N = None
LAYOUT = {
    "raptor_dive": ((2, 4, 0), {"seabird_fish": [P.SEABIRD] * 2 + [P.FISH] * 4, "seabird_sardine": [P.SEABIRD] * 2 + [P.SARDINE] * 4,
                                "pteranodon_fish": [P.PTERANODON] * 2 + [P.FISH] * 4}),
    "raptor_pack": ((P.PACK_MAX, 1, 1), {"hadrosaur": [P.RAPTOR] * 6 + [P.HADROSAUR, _N], "young_hadrosaur": [P.RAPTOR] * 6 + [P.YOUNG_HADROSAUR, _N],
                                         "guarded_by_trex": [P.RAPTOR] * 6 + [P.HADROSAUR, P.TREX]}),
    "shark_hunt": ((1, 3, 0), {"fish": [P.SHARK] + [P.FISH] * 3, "turtle": [P.SHARK, P.TURTLE, _N, _N], "squid": [P.SHARK, P.SQUID, P.SQUID, _N],
                               "sea_lion": [P.SHARK, P.HUNTED_SEA_LION, _N, _N]}),
    "sea_lion_hunt": ((2, 4, 1), {"fish": [P.SEA_LION] * 2 + [P.FISH] * 4 + [P.SHARK], "sardine": [P.SEA_LION] * 2 + [P.SARDINE] * 4 + [P.SHARK],
                                  "squid": [P.SEA_LION] * 2 + [P.SQUID] * 4 + [P.SHARK]}),
    "reef_stealth": ((2, 2, 2), {"shark": [P.OCTOPUS, P.CRAB, P.CRAB, P.CRAB, P.SHARK, P.OCTOPUS], "dolphin": [P.OCTOPUS, P.CRAB, P.CRAB, P.CRAB, P.DOLPHIN, P.OCTOPUS]}),
}
# Arena radius, seconds, sea floor from and to, starting gap from and to. DERIVED: room for the chase, and time for a miss and another go.
SETTING = {"raptor_dive": (45, 30, 2.5, 8, 16, 32), "raptor_pack": (55, C.POD_LIMIT, 0, 0, 22, 38), "shark_hunt": (45, 30, 10, 30, 12, 28),
           "sea_lion_hunt": (45, 50, 8, 26, 10, 24), "reef_stealth": (14, 40, 3, 9, 0, 0)}
EXTRAS = {"raptor_dive": ("grabbed", "dives"), "raptor_pack": ("flanking", "strikes"), "shark_hunt": ("catches", "lunges"),
          "sea_lion_hunt": ("catches", "breaths", "out_of_breath"),
          "reef_stealth": ("octopus_fed", "crab_fed", "octopus_survived", "crab_survived", "hidden_in_danger")}
SEA_LION_QUOTA = 2              # DERIVED: catches between two animals that make a good hunt


class NextCreatureEnv(VectorizedOceanEnv):
    def __init__(self, scenario: str, num_envs: int, device: str | torch.device = "cpu", seed: int = 0, handicap: bool = True):
        if scenario not in NEXT_SCENARIOS:
            raise ValueError(f"unknown scenario {scenario!r}; expected one of {NEXT_SCENARIOS}")
        self.scenario, self.E, self.device, self.handicap = scenario, num_envs, torch.device(device), handicap
        self.gen = torch.Generator(device=self.device).manual_seed(seed)
        (n0, n1, n2), rows = LAYOUT[scenario]
        self.n0, self.n1, self.A, self.variants = n0, n1 + n2, n0 + n1 + n2, tuple(rows)
        A, dev = self.A, self.device
        self.team = torch.tensor([0] * n0 + [1] * n1 + [2] * n2, device=dev)
        self.learned = self.team == 0
        self.reef, self.birds, self.pack, self.lions, self.shark = (scenario == s for s in ("reef_stealth", "raptor_dive", "raptor_pack", "sea_lion_hunt", "shark_hunt"))
        self.forager = torch.zeros(A, dtype=torch.bool, device=dev)      # the crab that learns: it looks for scraps, not for prey
        eat = (self.team[:, None] == 0) & (self.team[None] == 1) | (self.team[:, None] == 2) & (self.team[None] == 0)
        self.same = (self.team[:, None] == self.team[None]) & ~torch.eye(A, dtype=torch.bool, device=dev)
        if self.reef:
            self.forager[1] = True
            crabs = torch.tensor([False, True, True, True, False, False], device=dev)
            eat = torch.zeros(A, A, dtype=torch.bool, device=dev)
            eat[0], eat[4], eat[5] = crabs, self.team == 0, crabs
            kin = torch.tensor([0, 1, 1, 1, 2, 0], device=dev)
            self.same = (kin[:, None] == kin[None]) & ~torch.eye(A, dtype=torch.bool, device=dev)
        self.eat = eat
        self.chaser = eat.any(1)
        self.hunter = self.chaser & ~self.forager
        self.role = torch.where(self.hunter, 1.0, -1.0)
        full = [[b or P.FISH for b in r] for r in rows.values()]
        self.table = {k: torch.tensor([[float(getattr(b, k)) for b in r] for r in full], device=dev) for k in NEXT_PARAMS}
        self.table["air"] = torch.tensor([[b.air for b in r] for r in full], device=dev)
        self.table["here"] = torch.tensor([[b is not None for b in r] for r in rows.values()], device=dev)
        self.setting = torch.tensor([SETTING[scenario]] * len(rows), dtype=torch.float32, device=dev)
        z = lambda *s, dtype=torch.float32: torch.zeros(num_envs, *s, dtype=dtype, device=dev)
        self.s: dict[str, Tensor] = {
            "pos": z(A, 3), "goal": z(A, 3), "rocks": z(N_ROCKS, 3), "alive": z(A, dtype=torch.bool), "variant": z(dtype=torch.long),
            **{k: z(A) for k in ("yaw", "pitch", "yaw_v", "pitch_v", "speed", "stamina", "cool", "dash", "stun", "skill",
                                 "vigor", "wait", "mood", "quiet", "hide", "breath", "phase", "carry", "ate", "lost", "note")},
            **{k: z() for k in ("t", "limit", "radius", "floor", "start_n", "ret0", "ret1", "tally")},
        }
        for k in NEXT_PARAMS + ("air",):
            self.s["p_" + k] = z(A, dtype=torch.bool if k == "air" else torch.float32)
        self.stats = {k: torch.zeros((), device=dev) for k in ("episodes", "return0", "return1", "captured", "survived", "length", *EXTRAS[scenario])}
        self.variant_stats = torch.zeros(len(self.variants), 2, device=dev)
        self.one_episode, self.weight = False, torch.ones(num_envs, device=dev)
        self.fixed_skill: tuple[float | None, float | None] = (None, None)

    # ------------------------------------------------------------ episodes
    def _reset(self, mask: Tensor) -> None:
        E, A, dev, n = self.E, self.A, self.device, {}
        v = torch.randint(len(self.variants), (E,), device=dev, generator=self.gen)      # every matchup gets the same share
        n["variant"], cfg = v, self.setting[v]
        for k in NEXT_PARAMS + ("air",):
            n["p_" + k] = self.table[k][v]
        n["radius"], n["limit"], R = cfg[:, 0], cfg[:, 1], cfg[:, 0]
        n["floor"] = -(cfg[:, 2] + (cfg[:, 3] - cfg[:, 2]) * self.rand(E))
        alive = self.table["here"][v]
        if self.pack:
            size = torch.where(self.rand(E) < 0.5, P.PACK_DEFAULT, torch.randint(P.PACK_MIN, P.PACK_MAX + 1, (E,), device=dev, generator=self.gen))
            alive = alive & ((torch.arange(A, device=dev) < size[:, None]) | ~self.learned)
        n["alive"], n["start_n"] = alive, (alive & self.learned).sum(1).float()
        easy = (self.rand(E) < EASY) & self.handicap
        # --- where: hunters on one side, prey on the other, danger off to the flank
        gap = (cfg[:, 4] + (cfg[:, 5] - cfg[:, 4]) * self.rand(E)) * torch.where(easy, 0.45, 1.0)
        bearing = self.rand(E, 1, hi=2 * math.pi) + self.team * math.pi + (self.team == 2) * (self.rand(E, 1, lo=-0.7, hi=0.7) - math.pi / 2)
        out = torch.where(self.team == 2, 0.75 * R[:, None], gap[:, None] * 0.5)
        if self.reef:       # everyone about their own business: the learners in the middle, those who eat them at the edge
            bearing = self.rand(E, A, hi=2 * math.pi)
            out = R[:, None] * (torch.tensor([0.0, 0.0, 0.2, 0.2, 0.9, 0.8], device=dev) + self.rand(E, A) * torch.tensor([0.5, 0.5, 0.5, 0.5, 0.05, 0.1], device=dev))
        flat = torch.stack([torch.cos(bearing), torch.sin(bearing)], -1) * out[..., None]
        if not self.reef:
            count = torch.where(self.team == 0, float(self.n0), 2.0) ** 0.5
            flat = flat + self.randn(E, A, 2).clamp(-1.8, 1.8) * (torch.clamp(n["p_metres"], 0.6, 5) * count)[..., None]
        if self.pack:       # the T-Rex stands by the herd, not out at the edge
            flat = torch.where((self.team == 2)[:, None], flat[:, self.n0:self.n0 + 1] + flat / out[..., None].clamp(min=1) * self.rand(E, 1, 1, lo=12, hi=20), flat)
        lo = torch.maximum(n["p_depth_min"], n["floor"][:, None] + n["p_body_radius"] + 0.3)
        u = (self.rand(E, 3)[:, self.team] + 0.1 * self.randn(E, A)).clamp(0, 1)
        y = lo + (n["p_depth_max"] - lo).clamp(min=0) * u
        if self.birds:
            up = torch.where(easy[:, None], 5 + 6 * u, 8 + 22 * u)                      # Ecosystem stalks at 9; Reef.ts puts the flock at 20-30
            y = torch.where(self.learned, up, -0.3 - 2.5 * u)
        n["pos"] = torch.stack([flat[..., 0], self._settle(y, n["p_gait"], n["floor"], n["p_stand"], n["p_body_radius"]), flat[..., 1]], -1)
        heading = self.rand(E, 3, hi=2 * math.pi)[:, self.team] + 0.4 * self.randn(E, A)
        if not self.reef:
            quarry = n["pos"][:, self.n0]
            face = torch.atan2(-(quarry[:, None, 0] - n["pos"][..., 0]), -(quarry[:, None, 2] - n["pos"][..., 2])) + 0.3 * self.randn(E, A)
            heading = torch.where(easy[:, None] & self.learned, face, heading)
        n["yaw"], n["speed"] = wrap(heading), n["p_cruise_speed"].clone()
        n["stamina"], n["phase"] = self.rand(E, A, lo=0.6), self.rand(E, A, hi=2 * math.pi)
        for k in ("pitch", "yaw_v", "pitch_v", "cool", "dash", "stun", "wait", "quiet", "hide", "carry", "ate", "lost", "note"):
            n[k] = torch.zeros(E, A, device=dev)
        n["vigor"] = torch.ones(E, A, device=dev)
        n["mood"] = -self.rand(E, A, hi=2.0 if self.pack else P.REST_TIME)              # danger is not hungry the moment the clock starts
        n["breath"] = self.rand(E, A, lo=0.2)                                           # half of them will need air before the end
        skill = self.rand(E, 2)
        for i, f in enumerate(self.fixed_skill):
            if f is not None:
                skill[:, i] = f
        n["skill"] = skill[:, (self.team > 0).long()]
        ra, rr = self.rand(E, N_ROCKS, hi=2 * math.pi), R[:, None] * self.rand(E, N_ROCKS, lo=0.15, hi=0.95)
        rocks = torch.stack([rr * torch.cos(ra), rr * torch.sin(ra), R[:, None] * self.rand(E, N_ROCKS, lo=0.03, hi=0.08)], -1)
        near = (torch.cdist(rocks[..., :2], flat) - rocks[..., 2:3] - n["p_body_radius"][:, None]).amin(-1) < 0.5
        n["rocks"] = torch.cat([rocks[..., :2], rocks[..., 2:] * ~near[..., None]], -1)
        n["goal"] = self._goals(n["pos"], R, n["floor"], n["p_gait"], n["p_stand"], n["p_body_radius"])
        for k in ("t", "ret0", "ret1", "tally"):
            n[k] = torch.zeros(E, device=dev)
        for k, new in n.items():
            old = self.s[k]
            self.s[k] = torch.where(mask.view(-1, *[1] * (old.dim() - 1)), new, old)

    @staticmethod
    def _settle(y: Tensor, gait: Tensor, floor: Tensor, stand: Tensor, radius: Tensor) -> Tensor:
        """Feet on the ground, for those that have them."""
        return torch.where(gait == P.LAND, stand, torch.where(gait == P.BED, floor[:, None] + radius, y))

    def _goals(self, pos: Tensor, R: Tensor, floor: Tensor, gait: Tensor, stand: Tensor, radius: Tensor) -> Tensor:
        """Somewhere for everyone to be going: food, a patch to graze, a beat to patrol."""
        E, A = self.E, self.A
        a, r, u = self.rand(E, A, hi=2 * math.pi), R[:, None] * 0.75 * self.rand(E, A).sqrt(), self.rand(E, A)
        xz = torch.stack([r * torch.cos(a), r * torch.sin(a)], -1)
        if self.reef:       # a crab's next scrap is a short walk away
            near = pos[..., [0, 2]] + torch.stack([torch.cos(a), torch.sin(a)], -1) * (2 + 3 * u)[..., None]
            near = near * (0.85 * R[:, None] / near.norm(dim=-1).clamp(min=1e-3)).clamp(max=1)[..., None]
            xz = torch.where((gait == P.BED)[..., None], near, xz)
        y = floor[:, None] * (0.15 + 0.55 * u)
        return torch.stack([xz[..., 0], self._settle(y, gait, floor, stand, radius), xz[..., 1]], -1)

    # ------------------------------------------------------------ seeing
    def _nearest(self, d: Tensor, dist: Tensor, ok: Tensor) -> tuple[Tensor, Tensor, Tensor]:
        """@returns the offset to the nearest allowed animal, how far it is (FAR if there is none) and its slot."""
        q, j = torch.where(ok, dist, FAR).min(-1)
        return torch.gather(d, 2, j[..., None, None].expand(-1, -1, 1, 3))[:, :, 0], q, j

    def _look(self) -> dict[str, Tensor]:
        s = self.s
        d, dist = self._pairs()
        here = s["alive"][:, None]
        food = self.eat & here
        if self.birds:      # one within reach of the surface before a nearer one that is not
            low = (s["pos"][..., 1] < P.SNATCH_DEPTH)[:, None]
            tv, _, tj = self._nearest(d, dist + low * 200.0, food)
            td = torch.where(food.any(-1), tv.norm(dim=-1), FAR)
        else:
            tv, td, tj = self._nearest(d, dist, food)
        hv, hd, _ = self._nearest(d, dist, self.eat.T & here)
        if self.birds:      # up and away with it
            f = self.forward(s["yaw"], torch.zeros_like(s["yaw"])) * P.CLIMB_AHEAD
            away = torch.stack([f[..., 0], P.CLIMB_TO - s["pos"][..., 1], f[..., 2]], -1)
            tv = torch.where((s["carry"] > 0)[..., None], away, tv)
            td = torch.where(s["carry"] > 0, away.norm(dim=-1), td)
        if self.reef:
            gv = s["goal"] - s["pos"]
            tv, td = torch.where(self.forager[:, None], gv, tv), torch.where(self.forager, gv.norm(dim=-1), td)
        return {"d": d, "dist": dist, "tv": tv, "td": td, "tj": tj, "hv": hv, "hd": hd}

    def _cover(self) -> Tensor:
        """0..1: tucked in beside a rock."""
        s = self.s
        q = (s["pos"][:, :, None][..., [0, 2]] - s["rocks"][:, None, :, :2]).norm(dim=-1) - s["rocks"][:, None, :, 2] - s["p_body_radius"][..., None]
        return (1 - torch.where(s["rocks"][:, None, :, 2] > 0, q, FAR).amin(-1) / 1.2).clamp(0, 1)

    def _seen(self) -> Tensor:
        """0..1: how much of each animal there is to notice. evaluatePredationRisk(): visibility, and what camouflage leaves of it."""
        s = self.s
        moving = P.STILL + (1 - P.STILL) * (s["speed"] / s["p_max_speed"]).clamp(0, 1)
        return moving * (1 - P.COVER * self._cover()) * (1 - P.VEIL * s["hide"])

    def observe(self, look: dict[str, Tensor] | None = None) -> Tensor:
        s, E, A = self.s, self.E, self.A
        L = look or self._look()
        d, dist = L["d"], L["dist"]
        pos, yaw, alive, vmax = s["pos"], s["yaw"], s["alive"], s["p_max_speed"]
        vel = self.forward(yaw, s["pitch"]) * s["speed"][..., None]
        none = torch.tensor([0.0, 0.0, 0.0, 1.0], device=self.device)

        def quad(vec: Tensor, length: Tensor) -> Tensor:
            if self.handicap:       # a novice misjudges where things are
                vec = vec + self.randn(E, A, 3) * (0.12 * (1 - s["skill"]) * length.clamp(max=C.SENSE_RANGE))[..., None]
            q = torch.cat([self.to_local(vec, yaw), length[..., None]], -1) / C.SENSE_RANGE
            return torch.where((length < FAR / 2)[..., None], q.clamp(-1, 1), none)

        ad, aj = torch.where(self.same & alive[:, None], dist, FAR).topk(2, dim=-1, largest=False)
        av = torch.gather(d, 2, aj[..., None].expand(-1, -1, -1, 3))
        rel = torch.gather(vel, 1, aj.reshape(E, -1, 1).expand(-1, -1, 3)).view(E, A, -1, 3) - vel[:, :, None]
        closing = -(rel * av).sum(-1) / ad.clamp(min=1e-3)
        ally = torch.cat([self.to_local(av, yaw[..., None]) / C.SENSE_RANGE, (closing / vmax[..., None])[..., None]], -1).clamp(-1, 1)
        ally = (ally * (ad < FAR / 2)[..., None]).reshape(E, A, 8)
        if self.lions:
            two = torch.stack([s["breath"], torch.zeros_like(s["breath"])], -1)
        elif self.reef:
            two = torch.stack([s["hide"], self._cover()], -1)
        else:
            w = (self.same & alive[:, None]).float()
            two = self.to_local((d * w[..., None]).sum(2) / w.sum(2, keepdim=True).clamp(min=1), yaw)[..., [0, 2]] / C.SENSE_RANGE
        o = torch.cat([
            self.to_local(vel, yaw) / vmax[..., None], pos[..., 1:2] / C.DEPTH_NORM, s["stamina"][..., None], (s["speed"] / vmax)[..., None],
            s["skill"][..., None], self.role[None, :, None].expand(E, -1, 1), quad(L["tv"], L["td"]), quad(L["hv"], L["hd"]), ally, two, self._rays()], -1).clamp(-1, 1)
        return o * alive[..., None]

    def _levels(self) -> tuple[Tensor, Tensor]:
        s = self.s
        dry = s["p_air"] | (s["p_gait"] == P.LAND)
        return torch.maximum(s["p_depth_min"], torch.where(dry, -1e3, s["floor"][:, None] + s["p_body_radius"])), torch.where(dry, 1e3, s["p_depth_max"])

    # ------------------------------------------------------------ those who are not learning
    def _scripted(self, L: dict[str, Tensor], seen: Tensor) -> Tensor:
        """Prey that flees, dodges and grazes; danger that hunts in bouts, and only what it can see."""
        s = self.s
        pos, yaw, dist = s["pos"], s["yaw"], L["dist"]
        # --- hunting: at where it will be, for a bout; then off on its rounds
        vel = self.forward(yaw, s["pitch"]) * s["speed"][..., None]
        tvel = torch.gather(vel, 1, L["tj"][..., None].expand(-1, -1, 3))
        sharp = torch.gather(seen, 1, L["tj"])
        after = self.chaser & (L["td"] < s["p_sense"] * sharp) & ((s["mood"] >= 0) | self.learned)
        s["mood"] = torch.where(after, s["mood"] + DT, torch.where(s["mood"] < 0, (s["mood"] + DT).clamp(max=0), (s["mood"] - DT).clamp(min=0)))
        s["mood"] = torch.where(s["mood"] > P.CHASE_TIME, -P.REST_TIME, s["mood"])
        lead = (L["td"] / s["p_max_speed"].clamp(min=8)).clamp(max=0.7)                 # Ecosystem.hunt(): d / 14, at most 0.7 s
        gv = s["goal"] - pos
        if self.birds:      # fish come up to feed and go down again
            rise = torch.where(torch.sin(s["t"][:, None] * 0.55 + s["phase"]) > -0.35, -0.45, -3.4)
            gv = torch.stack([gv[..., 0], (torch.maximum(rise, s["floor"][:, None] + 0.4) - pos[..., 1]) * 2.5, gv[..., 2]], -1)
        roam = gv / gv.norm(dim=-1, keepdim=True).clamp(min=1)
        hunt = torch.where(after[..., None], L["tv"] + tvel * lead[..., None], roam)
        # --- being hunted
        wary = torch.full_like(s["p_shy"], P.WARY_OF_WINGS if self.birds else P.WARY_OF_SHARKS) if self.birds or self.shark else s["p_shy"]
        eye = torch.where(self.eat.T & s["alive"][:, None], dist / seen[:, None].clamp(min=0.05) if self.reef else dist, FAR).amin(-1)
        fear = (1.25 - eye / wary).clamp(0, 1)
        flee = -L["hv"] / L["hd"].clamp(min=1e-3)[..., None]
        zig = torch.sin(s["t"][:, None] * 3.0 + s["phase"]) * 0.45                      # it does not run in a straight line
        flee = torch.stack([flee[..., 0] - flee[..., 2] * zig, flee[..., 1], flee[..., 2] + flee[..., 0] * zig], -1)
        w = (self.same & s["alive"][:, None]).float()
        sep = -(L["d"] / (dist[..., None] ** 2 + 0.05) * (w * (dist < 2 * s["p_metres"][..., None]))[..., None]).sum(2)
        ring = pos[..., [0, 2]].norm(dim=-1) / s["radius"][:, None]
        wall = -pos / s["radius"][:, None, None] * ((ring - 0.65).clamp(min=0) * 7)[..., None]
        wall = wall * torch.tensor([1.0, 0.0, 1.0], device=self.device)
        shun = flee * fear[..., None] * 2.2 + sep * 0.6 + wall + roam * (1 - fear)[..., None] * 0.8
        want = torch.where(self.chaser[:, None], hunt, shun)
        want = want + self.randn(*want.shape) * (0.4 * (1 - s["skill"]))[..., None] * want.norm(dim=-1, keepdim=True)
        turn = wrap(torch.atan2(-want[..., 0], -want[..., 2]) - yaw)
        rise = torch.atan2(want[..., 1], want[..., [0, 2]].norm(dim=-1) + 1e-3).clamp(-1.0, 0.9) - s["pitch"]
        gas = torch.where(self.chaser, torch.where(after, 1.0, -0.4), torch.where(fear > 0.3, 1.0, -0.6 + fear)) - (1 - s["skill"]) * 0.3
        spring = torch.where(self.chaser, after & (L["td"] < 5 + s["p_metres"] * 1.5) & (turn.abs() < 0.6), fear > 0.75)
        if self.reef:       # a wild crab digs in when something comes too near
            gas = torch.where((self.team == 1) & (fear > 0.3), -1.0, gas)
            spring = spring & (self.team != 1)
        return torch.stack([(turn * 2.5).clamp(-1, 1), (rise * 2.5).clamp(-1, 1), gas.clamp(-1, 1), torch.where(spring, 1.0, -1.0)], -1)

    # ------------------------------------------------------------ moving
    def _move(self, a: Tensor) -> tuple[Tensor, Tensor]:
        """envs._move, with wings that trade height for speed, feet, and animals that can stop."""
        s = self.s
        alive, free = s["alive"], (s["stun"] <= 0).float()
        still = (a[..., 2] <= P.HOLD_THROTTLE) & self.reef
        began = (a[..., 3] > C.SPECIAL_THRESHOLD) & (s["cool"] <= 0) & (s["stamina"] >= s["p_special_cost"]) & alive & (free > 0) & ~still
        s["stamina"] = s["stamina"] - s["p_special_cost"] * began
        s["cool"] = torch.where(began, s["p_special_cooldown"], (s["cool"] - DT).clamp(min=0))
        s["dash"] = torch.where(began, s["p_special_time"], s["dash"])
        throttle = torch.where(s["stamina"] > C.BURST_STAMINA, a[..., 2], a[..., 2].clamp(max=C.BURST_THROTTLE))
        effort, burst = (throttle + 1) / 2, throttle > C.BURST_THROTTLE
        s["stamina"] = (s["stamina"] + torch.where(burst, -s["p_stamina_drain"], s["p_stamina_regen"] * (1.15 - 0.65 * effort)) * DT).clamp(0, 1)
        want = (C.THROTTLE_MIN + (1 - C.THROTTLE_MIN) * effort) * s["p_max_speed"] * free * ~still
        h, push = DT / SUBSTEPS, torch.zeros_like(s["yaw"])
        ease = lambda k: 1 - torch.exp(-k * h) if isinstance(k, Tensor) else 1 - math.exp(-k * h)
        level = (s["p_gait"] == P.LAND) | (s["p_gait"] == P.BED)
        lo, hi = torch.maximum(s["p_depth_min"], torch.where(s["p_air"], -1e3, s["floor"][:, None] + s["p_body_radius"])), s["p_depth_max"]
        for _ in range(SUBSTEPS):
            dashing = s["dash"] > 0
            fast = (s["speed"] / s["p_max_speed"]).clamp(0, 1)
            turn = s["p_turn_rate"] * (1 + (s["p_turn_hold"] - 1) * fast)
            s["yaw_v"] = s["yaw_v"] + (a[..., 0] * turn * free - s["yaw_v"]) * ease(5.0)
            against = 1 + (s["pitch"].abs() * 1.8).clamp(max=1.2) * ((a[..., 1] * s["pitch"] < 0) & s["p_air"])        # Flight.steer(): pulling out of a dive bites harder
            s["pitch_v"] = s["pitch_v"] + (a[..., 1] * s["p_pitch_rate"] * against * free - s["pitch_v"]) * ease(9.0)
            s["yaw"] = wrap(s["yaw"] + s["yaw_v"] * h)
            s["pitch"] = (s["pitch"] + s["pitch_v"] * h).clamp(-C.MAX_PITCH, C.MAX_PITCH) * ~level
            s["pitch"] = torch.where(a[..., 1].abs() < 0.05, s["pitch"] * math.exp(-0.95 * h), s["pitch"])
            sink = -torch.sin(s["pitch"])
            glide = torch.maximum(want + sink * torch.where(sink > 0, s["p_dive_gain"], s["p_climb_loss"]), s["p_min_speed"])      # flyBird()
            goal = torch.where(dashing, torch.maximum(s["p_special_speed"], glide), glide)
            k = torch.where(dashing, 15.0, torch.where(s["speed"] > glide, 1.5, s["p_accel"]))
            k = torch.where(still, 10.0, k)
            s["speed"] = s["speed"] + (goal - s["speed"]) * ease(k)
            s["dash"] = (s["dash"] - h).clamp(min=0)
            p = s["pos"] + self.forward(s["yaw"], s["pitch"]) * (s["speed"] * h)[..., None] * alive[..., None]
            drop = p[..., 1] - 1.0 * h * still                                                                              # letting go, it settles
            y = torch.minimum(torch.maximum(drop, lo), hi)
            push = push + (lo - drop).clamp(min=0) * ~level * ~still
            s["pitch"] = torch.where((y - drop).abs() > 1e-6, s["pitch"] * 0.6, s["pitch"])
            y = self._settle(y, s["p_gait"], s["floor"], s["p_stand"], s["p_body_radius"])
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
        s["stun"], s["wait"] = (s["stun"] - DT).clamp(min=0), (s["wait"] - DT).clamp(min=0)
        s["vigor"] = (s["vigor"] + P.VIGOR_REGEN * DT).clamp(max=1)
        if self.reef:
            low = (s["pos"][..., 1] - s["floor"][:, None] < P.HUSH_HEIGHT) | (self._cover() > 0.3)
            calm = still & (s["speed"] < 0.3) & low & (s["stun"] <= 0)
            s["quiet"] = torch.where(calm, s["quiet"] + DT, 0.0)
            crab = s["p_gait"] == P.BED
            on = torch.where(crab, calm, s["quiet"] > P.QUIET_TIME) & (s["p_sense"] < 30) & (s["p_metres"] < 2)             # sharks and dolphins cannot hide
            k = torch.where(on, torch.where(crab, P.BURY_IN, P.HUSH_IN), torch.where(crab, P.BURY_OUT, P.HUSH_OUT))
            s["hide"] = s["hide"] + (on.float() - s["hide"]) * (1 - torch.exp(-k * DT))
        if self.lions:
            up = -s["pos"][..., 1] < P.BREATH_DEPTH
            s["breath"] = torch.where(up, 1.0, (s["breath"] - DT / P.BREATH_SECONDS * (1 + 0.8 * burst)).clamp(min=0))      # breathe()
        return push * alive, began

    def _bites(self, seen: Tensor, dist: Tensor) -> Tensor:
        """[E, A, A] hunter i has its mouth, or its feet, on prey j."""
        s = self.s
        f = self.forward(s["yaw"], s["pitch"])
        m = (s["pos"] + f * (s["p_metres"] * s["p_mouth"])[..., None])[:, :, None] - s["pos"][:, None]
        half = (s["p_metres"] * C.BODY_HALF)[:, None]
        t = torch.minimum(torch.maximum((m * f[:, None]).sum(-1), -half), half)
        off = m - f[:, None] * t[..., None]
        ok = self.eat & s["alive"][:, :, None] & s["alive"][:, None] & (s["wait"] <= 0)[..., None] & (s["stun"] <= 0)[..., None]
        if self.birds:      # Ecosystem.hunt(): low over the water, with a fish under it
            near = (s["pos"][:, :, None] - s["pos"][:, None])[..., [0, 2]].norm(dim=-1) < P.SNATCH_REACH
            return ok & near & (s["pos"][..., 1] < P.SNATCH_HEIGHT)[..., None] & (s["pos"][..., 1] > P.SNATCH_DEPTH)[:, None] & (s["carry"] <= 0)[..., None]
        if self.pack:       # EraEcology.touches(): heights hardly matter between animals that stand on the same ground
            off = off * torch.tensor([1.0, 0.0, 1.0], device=self.device)
        reach = s["p_body_radius"][:, None] + 0.8 * s["p_body_radius"][:, :, None] + (P.LAND_SLACK if self.pack else C.STRIKE_SLACK)
        ok = ok & (off.norm(dim=-1) < reach)
        if self.lions:      # the shark only bites when it is hunting
            ok = ok & ((s["mood"] >= 0) | self.learned)[..., None]
        if self.reef:
            ok = ok & (s["hide"] < P.HIDDEN)[:, None] & ((dist < (s["p_sense"][..., None] * seen[:, None])) | self.learned[:, None])
        return ok

    # ------------------------------------------------------------ one decision
    def step(self, action: Tensor) -> StepResult:
        s = self.s
        a = action.clamp(-1, 1)
        if self.handicap:
            a = (a + self.randn(*a.shape) * (0.35 * (1 - s["skill"]))[..., None]).clamp(-1, 1)
        L0 = self._look()
        seen = self._seen() if self.reef else torch.ones_like(s["yaw"])
        a = torch.where(self.learned[None, :, None], a, self._scripted(L0, seen))
        was, old = s["alive"].clone(), {k: s[k].clone() for k in ("pos", "breath", "carry", "hide")}
        push, dashed = self._move(a)

        # --- strikes: everyone bites the nearest thing it can
        s["t"] = s["t"] + DT
        d, dist = self._pairs()
        bite = self._bites(self._seen() if self.reef else seen, dist)
        pick = torch.where(bite, dist, FAR).argmin(-1, keepdim=True)
        bite = bite & torch.zeros_like(bite).scatter_(2, pick, True)
        if self.birds:      # one fish, one bird
            bite = bite & (bite.cumsum(1) == 1)
        struck, striker = bite.any(1), bite.any(2)
        s["vigor"] = s["vigor"] - bite.sum(1) * s["p_bite_loss"]
        s["stun"] = torch.where(struck, 0.3, s["stun"])
        s["wait"] = torch.where(striker, P.BITE_WAIT, s["wait"])
        eaten = struck & (s["vigor"] <= P.VIGOR_DOWN)
        fed = (bite & eaten[:, None]).any(2)
        s["ate"] = s["ate"] + fed
        s["alive"] = was & ~eaten
        s["lost"] = s["lost"] + (eaten & self.learned)
        left = torch.zeros_like(was)            # gone, and not because anything ate it
        if self.birds:
            s["carry"] = torch.where(fed, 1.0, s["carry"])
            left = (s["carry"] > 0) & (s["pos"][..., 1] > P.SKY_HEIGHT) & was
            s["note"] = s["note"] + left
        if self.lions:
            left = (s["breath"] <= 0) & self.learned & s["alive"]
            s["lost"] = s["lost"] + left
        s["alive"] = s["alive"] & ~left
        morsel = torch.zeros_like(was)
        if self.reef:
            morsel = self.forager & s["alive"] & ((s["goal"] - s["pos"]).norm(dim=-1) < P.MORSEL)
            s["ate"] = s["ate"] + morsel

        # --- how it ends
        won = torch.zeros(self.E, dtype=torch.bool, device=self.device) if self.reef else ~(s["alive"] & (self.team == 1)).any(1)
        spent = ~(s["alive"] & self.learned).any(1)
        timeout = (s["t"] >= s["limit"]) & ~won & ~spent
        done = won | spent | timeout
        L = self._look()
        reward = self._reward(a, was, old, push, dashed, L0, L, dist, struck, striker, eaten, fed, left, morsel, won) * was * self.learned
        terminated = (won[:, None] | eaten | left) & was
        truncated = timeout[:, None] & was & ~eaten & ~left
        s["ret0"] = s["ret0"] + reward.sum(1) / (was & self.learned).sum(1).clamp(min=1)

        # --- books
        f = done.float() * self.weight
        if self.one_episode:
            self.weight = self.weight * ~done
        took = s["ate"][:, :self.n0]
        if self.birds:
            good, extra = s["note"][:, :self.n0].mean(1), ((took > 0).float().mean(1), s["tally"] / self.n0)
        elif self.pack:
            good, extra = won.float(), (s["note"][:, :self.n0].sum(1) / (s["t"] / DT * s["start_n"]).clamp(min=1), s["tally"])
        elif self.shark:
            good, extra = (took.sum(1) > 0).float(), (took.sum(1), s["tally"])
        elif self.lions:
            good, extra = (took.sum(1) >= SEA_LION_QUOTA).float(), (took.sum(1), s["note"][:, :self.n0].sum(1), s["tally"])
        else:
            octo, crab, safe = (took[:, 0] > 0).float(), (took[:, 1] >= P.CRAB_MEAL).float(), 1 - s["lost"][:, :2].clamp(max=1)
            good, extra = (octo + crab) / 2, (octo, crab, safe[:, 0], safe[:, 1], s["note"][:, 0] / s["tally"].clamp(min=1))
        lived = 1 - s["lost"].sum(1) / s["start_n"].clamp(min=1)
        for k, x in (("episodes", f), ("return0", s["ret0"] * f), ("captured", good * f), ("survived", lived * f), ("length", s["t"] * f),
                     *((k, x * f) for k, x in zip(EXTRAS[self.scenario], extra))):
            self.stats[k] += x.sum()
        self.variant_stats.index_add_(0, s["variant"], torch.stack([f, good * f], -1))

        final_obs, final_alive = self.observe(L), s["alive"].clone()
        # --- life goes on: new places to go, and in the reef another crab for the one that was eaten
        fresh = self._goals(s["pos"], s["radius"], s["floor"], s["p_gait"], s["p_stand"], s["p_body_radius"])
        near = (s["goal"] - s["pos"]).norm(dim=-1) < torch.where(self.forager, P.MORSEL, torch.clamp(s["radius"][:, None] * 0.08, min=1.0))
        s["goal"] = torch.where(near[..., None], fresh, s["goal"])
        if self.reef:
            back = eaten & (self.team == 1)
            ang = self.rand(self.E, self.A, hi=2 * math.pi)
            spot = torch.stack([torch.cos(ang) * 0.6 * s["radius"][:, None], s["floor"][:, None] + s["p_body_radius"], torch.sin(ang) * 0.6 * s["radius"][:, None]], -1)
            s["pos"], s["vigor"], s["alive"] = torch.where(back[..., None], spot, s["pos"]), torch.where(back, 1.0, s["vigor"]), s["alive"] | back
        self._reset(done)
        return StepResult(self.observe(), final_obs, reward, terminated, truncated, s["alive"], final_alive)

    # ------------------------------------------------------------ what it is all for
    def _reward(self, a, was, old, push, dashed, L0, L, dist, struck, striker, eaten, fed, left, morsel, won) -> Tensor:
        s = self.s
        skill, vmax, metre = s["skill"], s["p_max_speed"], s["p_max_speed"] * DT
        keen = 0.25 + 0.75 * skill                                                       # how much success is worth
        effort = ((a[..., 2] + 1) / 2) ** 2 + 0.5 * dashed.float() + 0.15 * a[..., 0] ** 2
        r = -(0.004 + 0.05 * (1 - skill)) * effort - 0.01 * (a[..., :2] ** 2).sum(-1) - 0.01
        r = r - 0.03 * (push / metre).clamp(max=2) - 0.02 * (s["stamina"] < C.BURST_STAMINA) * skill
        # Metres gained on whatever it was after when it decided, whether or not something else is nearer now.
        now = torch.gather(dist, 2, L0["tj"][..., None])[..., 0]
        gain = torch.where(L0["td"] < FAR / 2, ((L0["td"] - now) / metre).clamp(-1.5, 1.5), 0.0)
        hd0, hd = L0["hd"], L["hd"]
        met = (hd0 < FAR / 2) & (hd < FAR / 2)
        closing = torch.where(met, ((hd0 - hd) / metre).clamp(-1.5, 1.5), 0.0)
        lost = 10.0 * keen * (eaten & self.learned)

        if self.birds:
            y0, y1 = old["pos"][..., 1], s["pos"][..., 1]
            fish0 = torch.gather(old["pos"], 1, L0["tj"][..., None].expand(-1, -1, 3))
            fish1 = torch.gather(s["pos"], 1, L0["tj"][..., None].expand(-1, -1, 3))
            flat0, flat1 = (fish0 - old["pos"])[..., [0, 2]].norm(dim=-1), (fish1 - s["pos"])[..., [0, 2]].norm(dim=-1)
            up, ready = old["carry"] > 0, fish0[..., 1] > P.SNATCH_DEPTH
            # Nothing to take yet: find the circle above them, and stay on it.
            miss = lambda flat, y: ((flat - P.CIRCLE_RADIUS) ** 2 + (y - P.CIRCLE_HEIGHT) ** 2 + 0.01).sqrt()
            circle = 0.08 * ((miss(flat0, y0) - miss(flat1, y1)) / metre).clamp(-1.5, 1.5) + 0.03 * torch.exp(-(miss(flat1, y1) / 6) ** 2)
            # One near the top: go down to it. Being low while it is far away earns nothing, and going round the last few metres costs little.
            aim = (self.forward(s["yaw"], s["pitch"]) * L["tv"]).sum(-1) / L["td"].clamp(min=1e-3)
            dive = 0.12 * gain + 0.02 * aim * (now < 25)
            climb = 0.15 * ((y1 - y0) / metre).clamp(-1, 1)
            low = (y1 < P.SNATCH_HEIGHT) & (y0 >= P.SNATCH_HEIGHT)
            s["tally"] = s["tally"] + (low & was & self.learned).sum(1)
            # A pass that comes close is worth something, once per pass: the difference between no idea and nearly.
            close = low * ready * torch.exp(-(flat1 / 6) ** 2)
            return r + keen * (torch.where(up, climb, torch.where(ready, dive, circle)) + 1.0 * close + 6.0 * fed + 6.0 * left)

        if self.pack:
            hurt = struck & (self.team == 1)
            hit = striker & self.learned
            s["tally"] = s["tally"] + hit.sum(1)
            near = now < P.RING + 4.5 + 3
            # Surrounded? As for the orcas: bearings that cancel out are a ring, bearings that add up are a queue.
            unit = L["tv"] / L["td"].clamp(min=1e-3)[..., None] * (near & s["alive"])[..., None]
            m = (self.same & (near & s["alive"])[:, None] & (near & s["alive"])[:, :, None]).float()
            total, count = unit + torch.einsum("eij,ejc->eic", m, unit), 1 + m.sum(-1)
            ring = (1 - total.norm(dim=-1) / count) * (1 - 1 / count) * near * s["alive"]
            s["note"] = s["note"] + ring
            danger = torch.where(met, (1 - hd / s["p_shy"]).clamp(0, 1), 0.0)
            w = (self.same & s["alive"][:, None]).float()
            crowd = (w * (1 - dist / 2.0).clamp(min=0)).sum(-1)                          # two of them cannot stand in one place
            gain = torch.where(now < 3, gain.clamp(min=0), gain)                         # springing back after a bite is not a retreat
            return r + keen * (0.20 * gain * (1 - danger) + 0.05 * ring + 0.6 * hurt.any(1)[:, None] + 1.2 * hit + 10.0 * won[:, None]) \
                - keen * danger * (0.08 * closing + 0.03) - 0.04 * crowd - lost - 2.0 * keen * (struck & self.learned)

        if self.shark:
            # Cutting the corner: is it swimming at where the prey will be?
            vel = self.forward(s["yaw"], s["pitch"]) * s["speed"][..., None]
            tvel = torch.gather(vel, 1, L["tj"][..., None].expand(-1, -1, 3))
            ahead = L["tv"] + tvel * (L["td"] / vmax).clamp(max=1.5)[..., None]
            aim = (self.forward(s["yaw"], s["pitch"]) * ahead).sum(-1) / ahead.norm(dim=-1).clamp(min=1e-3) * (L["td"] < FAR / 2)
            s["tally"] = s["tally"] + (dashed & self.learned).sum(1)
            aim = aim * s["speed"] / vmax                                                # pointing at it is not enough: go
            return r + keen * (0.20 * gain + 0.03 * aim + 2.0 * (striker & ~fed) + 8.0 * fed + 4.0 * won[:, None])

        if self.lions:
            short = ((P.BREATH_CARE - old["breath"]) / P.BREATH_CARE).clamp(0, 1)
            danger = torch.where(met, (1 - hd / 18).clamp(0, 1), 0.0)
            rising = ((s["pos"][..., 1] - old["pos"][..., 1]) / metre).clamp(-1, 1)
            sip = (s["breath"] >= 1) & (old["breath"] < 0.6)
            s["note"], s["tally"] = s["note"] + (sip & was), s["tally"] + left.sum(1)
            mate = fed[:, :self.n0].any(1)[:, None] & ~fed
            hunt = 0.20 * gain * (1 - short) * (1 - danger) + 7.0 * fed + 1.0 * mate
            air = short * (0.12 * rising - 0.04) + 3.0 * sip * (1 - old["breath"])
            return r + keen * hunt + air - keen * danger * (0.08 * closing + 0.03) - lost - 3.0 * keen * (struck & self.learned) - 10.0 * left

        # The reef: eat, and when something bigger is about, be a stone. Being hidden is only worth anything while there is someone to hide from.
        danger = torch.where(met, (1 - hd / torch.where(self.forager, 4.0, 9.0)).clamp(0, 1), 0.0)
        food0, food1 = (s["goal"] - old["pos"]).norm(dim=-1), (s["goal"] - s["pos"]).norm(dim=-1)
        gain = torch.where(self.forager, ((food0 - food1) / metre).clamp(-1.5, 1.5), gain)
        hush = s["hide"] - old["hide"]
        s["note"], s["tally"] = s["note"] + (s["hide"] * (danger > 0.2) * was).mul(self.learned).sum(1, keepdim=True), s["tally"] + ((danger > 0.2) & was & self.learned).sum(1)
        away = torch.where(self.forager, 0.05, 0.08) * -closing * (1 - s["hide"])
        safe = danger * (away + 0.05 * s["hide"] + 0.3 * hush - 0.05)
        idle = 0.06 * (1 - danger) * (a[..., 2] <= P.HOLD_THROTTLE)                      # hiding from nobody is only going hungry: without this it never comes out again
        meal = 7.0 * fed + 3.0 * morsel
        return r + keen * (0.20 * gain * (1 - danger) + meal + safe - idle) - 0.5 * lost


assert {f.name for f in fields(P.Body)} >= set(NEXT_PARAMS)
