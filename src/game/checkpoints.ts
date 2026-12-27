import type { CountryId } from '../core/countries';
import type { EraForm, EraWorldId, FormId, OceanForm, WorldId } from '../core/forms';
import type { Beast, Species } from '../eras/Beast';
import type { EraWorld } from '../eras/EraWorld';
import { G } from '../core/globals';
import type { Ctl } from '../core/Input';
import { RIGS, type Creature } from '../creatures/Creature';
import { channelX } from '../worlds/Terrain';
import { IDLE, type Game } from './Game';

export const CHECKPOINTS = ['dolphin', 'dolphin-flip', 'breach', 'orca', 'bird', 'insect', 'crab', 'whale', 'micro', 'atom', 'planet', 'star', 'octopus', 'squid', 'giant-squid', 'shark-pod', 'savanna-lion', 'savanna-bat', 'cretaceous-trex', 'cretaceous-raptor', 'cretaceous-pteranodon', 'cretaceous-mosasaurus'] as const;
/** The coast that shows each scene at its best, unless one was asked for. */
const STAGE: Record<string, CountryId> = { insect: 'brazil', bird: 'brazil' };

/** Every checkpoint is reached by really playing the simulation, then held in near-stillness until you touch something. */
export function seek(g: Game, name: string) {
  const asked = g.chosen, coast = asked ?? STAGE[name] ?? 'bahamas'; g.staging = true; if (g.country.id !== coast) g.enter(coast); g.chosen = asked;
  g.start(); g.dirty = 3; g.hud.clearToast(); g.hud.clearTrick(); g.checkpoint = name;
  const R = g.reef, d = g.body, all = (f: OceanForm) => R.creatures.filter((c) => c.form === f);
  const sim = (sec: number, ctl: Ctl = IDLE, until: () => boolean = () => false) => { for (let i = 0; i < Math.round(sec * 60) && !until(); i++) g.stepSim(1 / 60, ctl); };
  const to = (c: Creature | undefined, x: number, y: number, z: number, yaw: number, r = 6) => { if (!c) return; c.place(x, y, z, yaw); const s = c.id % 2 ? 1 : -1; c.anchor.set(x + Math.cos(yaw) * r * s, 0, z - Math.sin(yaw) * r * s); c.orbit = r; c.depth = y; c.leapT = 60; };
  const be = (c: Creature) => { g.possess(c); g.settle(); g.hud.clearToast(); g.snapCam(); };
  const jump = (w: WorldId, f: FormId) => g.jump(w, f), up = (c: Creature, h: number) => { c.pos.y = R.groundAt(c.pos.x, c.pos.z) + h; };

  const land = (w: EraWorldId, f: EraForm) => { g.arrive(w, f, true); g.hud.clearToast(); return g.eras.world(w); }, kinds = (e: EraWorld, s: Species) => e.beasts.filter((k) => k.species === s && !k.player);
  const at = (e: EraWorld, s: Species, x: number, z: number, yaw: number, y = 0) => { const k = kinds(e, s)[0]; if (!k) return; k.home.set(x, 0, z); k.place(x, k.m.gait === 'air' ? e.land(x, z) + y : y, z, yaw, e); k.depth = k.pos.y; };
  const herd = (e: EraWorld, s: Species, x: number, z: number, r: number, y = 0) => kinds(e, s).forEach((k, i) => { const a = i * 2.39996, q = r * Math.sqrt((i + 0.5) / 8); k.home.set(x, 0, z); k.orbit = r; k.depth = y; k.place(x + Math.cos(a) * q, y - (i % 3), z + Math.sin(a) * q, a, e); });
  const pack = (e: EraWorld, b: Beast, s: Species) => { for (const k of kinds(e, s)) { const sn = Math.sin(b.yaw), cs = Math.cos(b.yaw); k.place(b.pos.x + cs * k.slot.x + sn * k.slot.z, 0, b.pos.z - sn * k.slot.x + cs * k.slot.z, b.yaw, e); } };

  switch (name) {
    case 'dolphin-flip': case 'breach': {
      d.place(-4, -5.2, 27, 0.62); g.snapCam(); sim(0.5, { x: 0, y: 0, boost: true }); g.breach(); sim(3, IDLE, () => d.air); g.chase.cine = 0.7; const [a, b] = all('dolphin').filter((c) => c !== d); to(a, d.pos.x - 7, -2.2, d.pos.z - 5, 0.7); to(b, d.pos.x + 5, -2, d.pos.z - 9, 0.5);
      sim(name === 'breach' ? 0.3 : 0.42); g.flip({ x: name === 'breach' ? 0.7 : 0, y: name === 'breach' ? 0.7 : 1, boost: false }); sim(name === 'breach' ? 0.26 : 0.25); g.chase.back.set(4.3); g.chase.cine = 0.8; sim(0.034); g.wet = 0.05; break;
    }
    case 'orca': {
      const [lead, ...pod] = all('orca'); be(lead); lead.place(16, -5.2, 10, 0.5); for (const c of pod) R.fallIn(c); g.snapCam(); g.chase.cine = 0.85; R.school.centre.set(-6, -5, -24); const [s1, s2] = all('shark'); sim(1.6);
      const p = lead.pos; to(s1, p.x - 3.2, p.y + 2.3, p.z + 6.2, 0.3, 9); to(s2, p.x - 15, p.y + 0.6, p.z - 12, 0.2, 9); to(d, p.x - 22, p.y + 2, p.z - 9, 0.2, 8); g.chase.cine = 0.85; sim(0.5); break;
    }
    case 'shark-pod': { // a shark closing on the calf from behind, with its family strung out just beyond
      const [lead, ...pod] = all('orca'), [s] = all('shark'); lead.place(9, -5.4, 2, 0.35); lead.anchor.set(4, 0, -6); lead.orbit = 11; lead.depth = -5.4; for (const c of pod) R.fallIn(c); const calf = pod.find((c) => c.isCalf)!; be(s); s.place(calf.pos.x + 1.4, calf.pos.y + 0.3, calf.pos.z + 7, 0.24); g.snapCam();
      to(d, 24, -3.4, -14, 0.6, 9); sim(0.55, { x: 0, y: 1, boost: false }); break;
    }
    case 'bird': {
      const b = all('bird')[0]; be(b); const m = R.island.meadow; b.place(m.x + 34, 12.5, m.z + 20, 1.05); g.snapCam(); const flock = all('bird').slice(1); flock.forEach((c, i) => to(c, m.x + 14 - i * 7, 12 + (i % 2) * 3.5 + i, m.z + 2 - i * 6, 1.3 - i * 0.2, 16)); g.chase.cine = 0.42; sim(1.05, { x: 0.12, y: 0, boost: false }); g.chase.cine = 0.42; sim(0.1); g.wet = 0; break;
    }
    case 'insect': {
      const b = all('butterfly')[0], m = R.island.meadow, perches = R.island.perches.slice().sort((p, q) => Math.hypot(p.x - m.x - 1.5, p.z - m.z) - Math.hypot(q.x - m.x - 1.5, q.z - m.z)), f = perches[0]; be(b); b.place(f.x + 0.95, f.y + 0.10, f.z + 0.16, 1.35); g.snapCam(); g.chase.cine = 0.55;
      [...all('butterfly').slice(1, 4), ...all('dragonfly').slice(0, 2)].forEach((c, i) => { const q = perches[1 + i * 2]; to(c, q.x + 0.1, q.y + 0.12 + 0.1 * i, q.z, i, 0.5); c.depth = 0.9; c.perchT = i < 2 ? -0.1 : 9; c.perch = i < 2 ? q : null; }); sim(0.75); g.chase.cine = 0.55; sim(0.2); g.wet = 0; break;
    }
    case 'crab': {
      const c = all('crab')[0], [m] = all('manta'), [t] = all('turtle'), [w] = all('whale'); c.place(channelX(3), 0, 3, 0.12); up(c, 0.034); d.place(c.pos.x + 1, c.pos.y + 3, 6, 0); be(c); sim(1.2); const y = c.pos.y;
      d.follow = c; d.place(c.pos.x + 2.9, y + 2.75, c.pos.z - 4.4, 1.25); d.orbit = 5; d.leapT = 30; to(m, c.pos.x - 7, y + 6.2, c.pos.z - 13, -0.9, 8); to(t, c.pos.x - 3.4, y + 2.9, c.pos.z - 7.4, -1.1, 5); to(w, c.pos.x + 13, y + 7.0, c.pos.z - 33, 1.1, 24); sim(0.55); break;
    }
    case 'whale': {
      const w = all('whale')[0]; be(w); w.place(47, -14, 12, 0.10); d.follow = w; d.place(41.5, -11.5, 0, 0.05); g.snapCam(); const S = R.school; S.centre.set(44, -11.5, -8); sim(1.2);
      const x = w.pos.x - 4 - S.centre.x, y = -11 - S.centre.y, z = w.pos.z - 19 - S.centre.z; for (let i = 0; i < S.n; i++) { S.pos[i * 3] += x; S.pos[i * 3 + 1] += y; S.pos[i * 3 + 2] += z; } S.centre.set(w.pos.x - 4, -11, w.pos.z - 19); g.chase.cine = RIGS.whale.cine; R.ability(w); sim(1.25); break;
    }
    case 'octopus': {
      const [o] = all('octopus'), [t] = all('turtle'); d.place(channelX(6) + 2.5, -5.4, 0, 0.6); be(o); const x = channelX(6) + 0.6; o.place(x, R.groundAt(x, 6) + 0.2, 6, 0.15); o.gripping = true; o.stance = 1; g.snapCam(); to(d, x + 3.4, o.pos.y + 2.5, 0.5, 1.1, 6); to(t, x - 3.2, o.pos.y + 1.9, 0, -1, 5); g.chase.cine = 0.62;
      sim(0.8, { x: 0, y: 0.7, boost: false }); g.chase.cine = 0.62; sim(0.12); break;
    }
    case 'squid': {
      const [q, ...rest] = all('squid'); be(q); q.place(3.5, -4.6, 6, 0.25); g.snapCam(); g.chase.cine = 0.95; rest.forEach((c, i) => to(c, q.pos.x - 2.1 - i * 1.5, -4.0 - i * 0.9, q.pos.z - 2.4 - i * 1.7, 0.2 + i * 0.15, 7)); to(d, q.pos.x + 6, -4, q.pos.z - 12, 0.6, 8); sim(0.9, { x: 0.12, y: 1, boost: false }); g.chase.cine = 0.95; sim(0.1); break;
    }
    case 'giant-squid': {
      const [k] = all('giant-squid'), [w] = all('whale'); be(k); k.place(66, -34, -8, 0.25); g.snapCam(); g.chase.cine = 0.95; to(w, k.pos.x - 6, -25, k.pos.z - 36, 1.2, 24); sim(1.1, { x: 0, y: 0, boost: false, lift: 0.12 }); g.chase.cine = 0.95; sim(0.35); break;
    }
    case 'savanna-lion': {
      const e = land('savanna', 'lion'), b = e.body; b.place(9, 0, 25, 0.24, e); pack(e, b, 'lioness'); herd(e, 'gazelle', 0, -9, 7); herd(e, 'hyena', 34, -26, 6); e.snap(); e.chase.cine = 0.5; sim(1.0, { x: 0, y: 0.75, boost: false }); g.useAbility(); e.chase.cine = 0.5; sim(0.5); break;
    }
    case 'savanna-bat': {
      const e = land('savanna', 'bat'), b = e.body; b.place(5.4, e.land(5.4, -118) + 3.4, -118, -0.02, e); e.snap(); sim(0.5); e.sonar(); sim(0.62); break;
    }
    case 'cretaceous-trex': {
      const e = land('cretaceous', 'trex'), b = e.body; b.place(-8, 0, 26, 0.2, e); herd(e, 'hadrosaur', -24, -26, 12); at(e, 'triceratops', 14, -22, 1.4); at(e, 'pteranodon', -22, -14, 1.1, 21); e.snap(); e.chase.cine = 0.6; sim(1.4, { x: 0, y: 1, boost: false }); g.useAbility(); e.chase.cine = 0.6; sim(0.55); break;
    }
    case 'cretaceous-raptor': {
      const e = land('cretaceous', 'velociraptor'), b = e.body; b.place(-4, 0, 14, 0.3, e); pack(e, b, 'velociraptor'); herd(e, 'hadrosaur', -17, -22, 9); e.snap(); sim(1.1, { x: 0, y: 1, boost: true }); e.chase.cine = 0.55; sim(0.1, { x: 0, y: 1, boost: true }); break;
    }
    case 'cretaceous-pteranodon': {
      const e = land('cretaceous', 'pteranodon'), b = e.body; b.place(20, 34, -48, 1.12, e); e.snap(); at(e, 'pteranodon', 2, -52, 1.2, 30); sim(1.2, { x: 0.1, y: 0, boost: false }); e.chase.cine = 0.4; sim(0.1); break;
    }
    case 'cretaceous-mosasaurus': {
      const e = land('cretaceous', 'mosasaurus'), b = e.body; b.place(96, -6.5, 8, 0.3, e); e.snap(); herd(e, 'xiphactinus', 89, -12, 4, -6); e.chase.cine = 0.6; sim(1.2, { x: 0, y: 0.6, boost: false }); e.chase.cine = 0.6; sim(0.2); break;
    }
    case 'micro': jump('micro', 'micro'); sim(1.4, { x: 0.12, y: 0, boost: false }); g.micro.ability(); sim(0.85); break;
    case 'atom': jump('atom', 'atom'); g.atom.state = 1; sim(2.2); g.atom.ability(); sim(0.95); break;
    case 'planet': jump('planet', 'planet'); G.uAurora.value = 0.35; sim(1.2); break;
    case 'star': jump('star', 'star'); sim(1.5); g.star.ability(); sim(1.75); break;
    default: {
      g.checkpoint = 'dolphin'; const [m] = all('manta'), [t] = all('turtle'), c = all('crab')[1]; to(m, 7.5, -4.2, 0, 1.1, 8); to(t, -3.6, -6.4, 7.5, -0.6, 5); c.place(channelX(8) + 0.6, 0, 8, 2); up(c, 0.034); c.anchor.copy(c.pos); g.chase.cine = 0.5; sim(0.9);
    }
  }
  g.clock.reset(); g.hud.clearToast(); g.hintT = 14; g.staging = false;
}
