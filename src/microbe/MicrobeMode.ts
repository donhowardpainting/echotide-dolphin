import { Vector3 } from 'three';
import { clamp } from '../core/math';
import { still } from '../core/motion';
import { typing } from '../core/Input';
import { B } from '../core/Pad';
import { settings } from '../core/Settings';
import { updates } from '../core/updates';
import { EXPOSURE, type Game } from '../game/Game';
import { aHost, hostOf, HOSTS, isMicrobe, microbe, MICROBES, type Host, type MicrobeId, type StepId, type ZoneId } from './forms';
import { cellsFor, FOOD, InteriorScene } from './InteriorScene';
import { MicrobeHUD, type Act } from './MicrobeHUD';
import { MicrobeLog } from './MicrobeLog';
import { Sim, type Steer } from './Sim';

/** Seconds of the plunge, and of the way back. */ const DOOR = { in: 1.7, out: 1.1 };
/** The longest step the rules are given at once. */ const TICK = 1 / 45;
export interface MicrobeState { on: boolean; phase: 'off' | 'in' | 'on' | 'out'; form: MicrobeId; host: string | null; hostName: string | null; zone: ZoneId | null; u: number; pos: [number, number, number]; yaw: number; pitch: number; speed: number; current: number; energy: number; need: number; canDivide: boolean; hearts: number; colony: number; absorbed: number; cleared: number; tags: number; /** Followers still growing. */ growing: number; /** Hundredths of the animal seen. */ explored: number; /** How far back the camera is standing, 0..1. */ reveal: number; dashing: boolean; glowing: boolean; reach: number; steps: StepId[]; done: StepId[]; next: StepId | null; goal: string | null; won: boolean; picking: boolean; redCells: number; nearCells: number; hunters: { kind: 'macrophage'; mood: string; distance: number }[]; antibodies: number; dazed: number; germs: number; hidden: number; unlocked: MicrobeId[]; quests: number; hosts: string[]; total: number; drawCalls: number; triangles: number; lung: boolean; said: string | null }

/** Being a microbe inside a living animal. While it lasts the sea is neither stepped nor drawn: it waits outside, just as you left it. */
export class MicrobeMode {
  readonly hud: MicrobeHUD; readonly log = new MicrobeLog(); sim: Sim | null = null; private scene: InteriorScene | null = null; private phase: MicrobeState['phase'] = 'off'; private p = 0; private at = { cx: 0.5, cy: 0.5 }; private stale = false; private readonly keys = new Set<string>(); private readonly acts = new Set<Act>(); private warned = 0; /** A view from further back that is waiting for the room to open up. */ private cue: { t: number; heart: boolean } | null = null; private readonly pulled = { rt: false, lt: false }; private then: (() => void) | null = null; private seed = 0;
  constructor(private readonly g: Game) {
    const H = (this.hud = new MicrobeHUD(g.hud.root)); H.onGesture = () => g.input.onGesture(); H.onExit = () => this.leave(); H.onForms = () => this.pick(!H.picking); H.onForm = (id) => this.become(id, true); H.onAct = (a, down) => { if (!down) { this.acts.delete(a); return; } this.acts.add(a); this.act(a); };
    this.log.onUnlock = (id) => { const m = microbe(id); if (this.on) H.say('New microbe unlocked', m.name, 'Open Forms to become it', m.color, 5, 3); else g.hud.toast(`${m.name} unlocked`, 'Go back inside an animal to try it'); g.audio.fanfare(1); };
    addEventListener('keydown', (e) => this.key(e), true); addEventListener('keyup', (e) => this.keys.delete(e.code), true); addEventListener('blur', () => { this.keys.clear(); this.acts.clear(); }); addEventListener('wheel', (e) => { if (!this.on || g.sheet) return; e.stopImmediatePropagation(); if (!(e.target as Element | null)?.closest?.('.mb-forms')) e.preventDefault(); }, { capture: true, passive: false });
  }
  get on() { return this.phase !== 'off'; } get picking() { return this.on && this.hud.picking; } get form(): MicrobeId { return this.sim?.who.id ?? this.log.form; }

  // ------------------------------------------------------------ keys and pad
  private key(e: KeyboardEvent) {
    if (!this.on && e.code === 'Digit9' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !this.g.sheet && !this.g.menu && !this.g.quest.photo.open && !typing(e.target) && !settings.action(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); this.g.input.pad.typed(); this.g.input.onGesture(); this.enter(); return; }
    if (!this.on || e.metaKey || e.ctrlKey || e.altKey) return; const g = this.g, c = e.code, t = e.target; if (g.sheet || c === 'F5' || c === 'F11' || c === 'F12' || (t instanceof HTMLInputElement && t.type !== 'range') || t instanceof HTMLTextAreaElement) return;
    if (this.picking) { if (c === 'Escape' || c === 'KeyC') { e.preventDefault(); e.stopImmediatePropagation(); this.pick(false); return; } if (/^(Arrow|Tab$|Enter$|NumpadEnter$|Space$)/.test(c)) return; }
    e.preventDefault(); e.stopImmediatePropagation(); g.input.pad.typed(); g.input.onGesture(); const n = /^(?:Digit|Numpad)([1-3])$/.exec(c); if (n && !e.repeat) { this.become(MICROBES[Number(n[1]) - 1].id, true); return; } if (this.picking) return; this.keys.add(c); if (e.repeat) return; const k = settings.action(c);
    if (c === 'Escape') this.leave(); else if (c === 'Tab') this.pick(true); else if (k === 'boost' || k === 'rise' || c === 'Space') this.act('dash'); else if (k === 'ability' || c === 'KeyF') this.act('glow'); else if (k === 'become' || c === 'KeyR') this.act('divide'); else if (c === 'Digit0') g.input.onMute();
  }
  press(b: number) { if (b === B.B || b === B.Menu || b === B.View) { this.g.input.pad.spend(b); this.leave(); } else if (b === B.A || b === B.RT) this.act('dash'); else if (b === B.X || b === B.LT) this.act('glow'); else if (b === B.Y) this.act('divide'); else if (b === B.LB || b === B.RB) this.next(b === B.LB ? -1 : 1); else if (b === B.Up || b === B.Down) this.pick(true); }
  /** The triggers are read as they are in here: a pull of either is a press. */ private triggers() { const p = this.g.input.pad, P = this.pulled, rt = p.thrust > 0.5, lt = p.pull > 0.5; if (rt && !P.rt) this.press(B.RT); if (lt && !P.lt) this.press(B.LT); P.rt = rt; P.lt = lt; }
  /** The next one along that is unlocked. */ private next(d: 1 | -1) { const all = MICROBES.filter((m) => this.log.has(m.id)), i = all.findIndex((m) => m.id === this.form); if (all.length < 2) { this.pick(true); return; } this.become(all[(i + d + all.length) % all.length].id); }
  /** Keys, thumb and stick, as one. */
  private steer(): Steer { const K = this.keys, p = this.g.input.pad, S = this.hud.stick, held = (n: 'up' | 'down' | 'left' | 'right', a: string) => Number(K.has(settings.bindings[n]) || K.has(a)), flip = settings.invertY ? -1 : 1, x = held('right', 'ArrowRight') - held('left', 'ArrowLeft') + S.x + p.left.x, y = (held('up', 'ArrowUp') - held('down', 'ArrowDown') + S.y) * flip + p.left.y * (settings.flight ? -1 : 1); return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), push: K.has('Space') || K.has(settings.bindings.boost) || K.has('ShiftRight') || K.has(settings.bindings.rise) || this.acts.has('dash') || p.thrust > 0.2 || p.lift > 0 }; }

  // ------------------------------------------------------------ in and out
  /** Whoever is in front of you, or else whoever you are, or else a whale. */
  private aim(): { host: Host; at: Vector3 | null } { const g = this.g, t = g.target ?? g.findTarget(), h = hostOf(t?.form); if (t && h) return { host: h, at: t.pos }; const own = hostOf(g.form); return { host: own ?? HOSTS[0], at: null }; }
  /** Go in. Names nobody knows, and forms that are still locked, are passed over. */
  enter(host?: string | null, form?: string | null): boolean {
    const g = this.g, id = isMicrobe(form) && this.log.has(form) ? form : this.log.form; if (this.on) { if (this.phase === 'out') this.quit(); else { this.become(id); return true; } } const under = g.lens.on; if (g.busy && !under) g.settle();
    const seen = this.aim(), want = hostOf(host), who = want ?? seen.host, at = !want || seen.host === want ? seen.at : null; this.at = { cx: 0.5, cy: 0.5 }; if (at && !under) { const v = new Vector3().copy(at).project((g.eras.here ?? g.reef).cam); if (v.z < 1) this.at = { cx: clamp(v.x * 0.5 + 0.5, 0.15, 0.85), cy: clamp(v.y * 0.5 + 0.5, 0.15, 0.85) }; }
    /* from the Micro-Lens the way in opens inside what it was showing */ if (under) { g.lens.draw(); g.lens.quit(); } g.shut(); g.quest.photo.toggle(false); g.input.release(); g.hud.clearToast(); this.log.choose(id); this.stale = !under; this.p = 0; this.phase = 'in'; this.keys.clear(); this.acts.clear(); this.warned = 0; this.cue = null; this.then = null;
    const s = (this.sim = new Sim(who, id, g.seed + ++this.seed * 7, cellsFor(g.tier), still())); this.scene = new InteriorScene(g.r, s, g.tier); this.listen(s); this.hud.show(true, s); this.scene.surge(); this.scene.warm(g.post.rtB); g.audio.shift(true, 1.7); g.feel('possess'); g.clock.reset(); updates.try('microbe'); g.progress.note('host', 1, who.form); this.hud.say(`Inside ${aHost(who)}`, `You are a ${s.who.name.toLowerCase()}!`, 'Follow the glowing food and let the blood carry you', s.who.color, 4.4, 3); return true;
  }
  /** Back out to the sea. */
  leave(then?: () => void) { if (!this.on) { then?.(); return; } if (then) this.then = then; if (this.phase === 'out') return; this.pick(false); this.phase = 'out'; this.p = Math.min(1, this.p); this.stale = true; this.keys.clear(); this.acts.clear(); const g = this.g; g.audio.shift(false, 1.1); g.feel('possess', 0.6); }
  /** At once, without the journey. */
  quit() { if (!this.on) return; const g = this.g, s = this.sim; this.phase = 'off'; this.p = 0; this.hud.show(false); this.scene?.dispose(); this.scene = null; this.sim = null; this.keys.clear(); this.acts.clear(); this.log.flush(); g.dirty = 3; g.clock.reset(); g.focus(); if (s?.won) this.reward(s); const f = this.then; this.then = null; f?.(); }
  /** All of the quest, and out again. */
  private reward(s: Sim) { const g = this.g, first = this.log.finish(s.host.form), xp = first ? 200 : 120; g.audio.triumph(); g.feel('rank'); g.progress.note('microbe'); g.progress.earn(xp); g.kits.earn(20); g.journal.add(first ? 1000 : 500); g.hud.toast('Microbe quest complete!', `You explored ${aHost(s.host)} from the inside. +${xp} XP`); }

  // ------------------------------------------------------------ what you do
  pick(on: boolean) { if (!this.on || on === this.hud.picking) return; this.hud.pick(on, this.log, this.form); this.keys.clear(); this.acts.clear(); this.g.audio.tick(); }
  /** Change microbe. @returns false while it is locked. */
  become(id: MicrobeId, shut = false) { const s = this.sim, g = this.g; if (!this.log.choose(id)) { g.audio.spent(); if (s && !this.hud.picking) this.hud.say('Still locked', microbe(id).name, `${microbe(id).how}. ${id === 'phytoplankton' ? this.log.progress(id) : ''}`.trim(), '#ffc65c', 3, 3); return false; } if (s && s.who.id !== id) { s.become(id); this.scene?.dress(id); this.scene?.burst(s.pos, s.who.glow, 40, 5); g.audio.metamorphosis(1); g.feel('trick'); this.hud.say('Now you are a', s.who.name, s.who.say, s.who.color, 4.6, 3); } if (shut) this.pick(false); return true; }
  act(a: Act): boolean {
    const s = this.sim, g = this.g; if (!s || this.phase === 'out' || this.picking) return false; if (a === 'dash') return s.dash(); if (a === 'glow') return s.glow(); if (s.divide()) return true; g.audio.spent(); if (s.colony.length >= 7) this.hud.say('Colony', 'Your colony is full', 'Keep them safe and finish the quest', s.who.color, 2.4, 2); else this.hud.say(s.who.verbs.divide, 'Not enough food yet', `Eat ${s.need - s.energy} more, then try again`, '#ffc65c', 2.2, 2); return false;
  }
  private listen(s: Sim) {
    const g = this.g, H = this.hud, S = () => this.scene; let run = 0, ateAt = 0; s.on = {
      ate: (k, p) => { run = s.time - ateAt < 1.6 ? run + 1 : 0; ateAt = s.time; g.audio.chime(Math.min(10, run + (k === 'atp' ? 4 : 0))); g.audio.orb(); g.feel('pulse', 0.5); S()?.burst(p, FOOD[k], k === 'atp' ? 22 : 10, 3.4); this.log.note('absorbed'); g.progress.note('absorb'); g.journal.add(5); }, ready: () => { g.audio.fanfare(0); H.say('Ready!', `Time to ${s.who.verbs.divide.toLowerCase()}`, 'You have eaten enough to make another you', s.who.color, 3, 2); },
      divided: (n) => { g.audio.metamorphosis(0); g.feel('gift'); /* a few, so that the new one can be seen growing */ S()?.burst(s.pos, s.who.glow, 16, 4, 0.7); this.log.note('divided'); this.log.colony(n + 1); if (n === 1) H.say('You divided!', 'Your first follower', 'Your colony takes hits for you and makes your glow bigger', s.who.color, 4.2, 2); }, hit: (left) => { g.audio.thud(1.4, 0.8); g.feel('hurt'); S()?.jolt(1); S()?.burst(s.pos, '#ff8a7a', 26, 5); if (left === 'heart' && s.hearts === 1) H.say('Careful', 'One heart left', 'Glow to dazzle them, then dash away', '#ff7a7a', 3, 3); },
      washed: () => { g.audio.shift(false, 0.8); S()?.snap(); H.say('Phew!', 'The current swept you to safety', 'Nothing is lost. Try again', '#7fe8ff', 3.6, 3); }, tagged: (n) => { g.audio.spent(); g.feel('pulse'); if (n === 1) H.say('Antibodies!', 'They are sticking to you', `They slow you down. ${s.who.verbs.glow} to shake them off`, '#ffd76a', 3.4, 2); }, swallowed: () => { g.audio.crunch(0.8); g.feel('eat'); S()?.burst(s.pos, '#b7f03a', 20, 4); this.log.note('cleared'); g.journal.add(15); },
      dashed: () => { g.audio.dash('dolphin'); g.feel('dash'); S()?.surge(); }, pulsed: (_, found) => { g.audio.chime(7); g.audio.dodge(); g.feel('sonar'); S()?.burst(s.pos, s.who.glow, 30, 9, 0.7); if (found) H.say('Your light found', found > 1 ? `${found} hidden batteries` : 'A hidden battery', 'ATP is worth three bites', '#fff08a', 3, 2); }, zone: (z, first) => { if (z === 'vessel') return; if (first) { if (z === 'heart') this.cue = { t: 0, heart: true }; else H.arrived(z); g.audio.chime(9); g.feel('wonder', 0.7); g.journal.add(40); } },
      stepped: (k) => { if (k === 'exit') return; g.audio.fanfare(1); g.feel('trick'); H.cheer(); if (s.won) this.cue ??= { t: 0, heart: false }; }, met: (f) => { if (this.log.fact(f)) H.fact(f); }, out: () => this.leave(), hunted: () => { if (this.warned++ < 3) { H.say('Look out!', 'A macrophage is hunting you', `${s.who.verbs.dash} away, or ${s.who.verbs.glow.toLowerCase()} to dazzle it`, '#ff9a6a', 3, 2); } g.audio.coil(); g.feel('strike', 0.5); }, beat: (k) => { g.audio.heartbeat(k); if (k > 0.6) g.feel('pulse', 0.6 * k); },
    };
  }

  // ------------------------------------------------------------ time
  frame(real: number) {
    const s = this.sim, S = this.scene, g = this.g; if (!s || !S) return; const dt = Math.min(real, 0.1), quick = still(); this.p = clamp(this.p + (this.phase === 'out' ? -1 : 1) * (quick ? 1 : Math.min(real, 0.12) / (this.phase === 'out' ? DOOR.out : DOOR.in)), 0, 1); if (this.phase === 'in' && this.p >= 1) this.phase = 'on'; if (this.phase === 'out' && this.p <= 0) { this.quit(); return; }
    this.triggers(); const go = !g.frozen && !g.sheet && !this.picking; if (go) this.run(dt, this.phase === 'out' ? { x: 0, y: 0, push: false } : this.steer()); if (!this.sim) return; S.step(go ? dt : 0); this.draw(); this.words(go ? dt : 0);
  }
  private run(dt: number, c: Steer) { let left = dt; while (left > 1e-5 && this.sim) { const k = Math.min(left, TICK); this.sim.step(k, c); left -= k; } this.stage(dt); }
  /** The first sight of the heart, and the end of the quest: stand back and say where you are. It waits until you are properly in the room. */
  private stage(dt: number) {
    const c = this.cue, s = this.sim; if (!c || !s) return; c.t += dt; if (c.heart && c.t < 4 && s.vessel.weight('heart', s.at.u) < 0.95) return; this.cue = null; this.scene?.reveal(); s.safe = Math.max(s.safe, 2.6); this.hud.say(c.heart ? 'The Heart' : 'Microbe quest', c.heart ? `Inside ${aHost(s.host)}’s heart` : `You explored ${aHost(s.host)}`, c.heart ? 'Hold on! Every beat is a surge' : 'Every organ found', c.heart ? '#ff6a7a' : s.who.color, 3.4, 4);
    if (s.won) this.hud.say('Quest almost done!', 'Find the blue ring', 'It is just after the heart. Swim through it to the sea', '#7fe8ff', 5, 3);
  }
  private words(dt: number) { const s = this.sim!, near = s.pos.distanceTo(s.door) < 55; this.hud.update(s, dt, this.g.input.pad.device, near ? this.scene!.project(s.door) : null); }
  draw() {
    const g = this.g, P = g.post, S = this.scene; if (!S) return; const door = this.p < 1, k = this.p * this.p * (3 - 2 * this.p); if (door && this.stale) { this.stale = false; P.noShafts(); g.draw(g.dir.world, P.rtA, innerWidth / innerHeight); } P.noShafts();
    S.draw(door ? P.rtB : P.rtA); P.compose(door ? { on: true, ...this.at, p: k, inner: 'micro' } : { on: false, cx: 0.5, cy: 0.5, p: 0, inner: 'ocean' }, { exposure: door ? g.exposure + (EXPOSURE.micro - g.exposure) * k : EXPOSURE.micro, bloom: 0.34, wet: 0, rush: 0 });
  }
  resized() { this.stale = this.p < 1; }

  // ------------------------------------------------------------ for review
  /** Let this many steps of a sixtieth go by, steered like this, and draw what is there. */
  step(n: number, c: Partial<Steer> = {}) { for (let i = 0; i < n && this.sim; i++) this.sim.step(1 / 60, { x: c.x ?? 0, y: c.y ?? 0, push: !!c.push }); this.stage(n / 60); this.scene?.pass(n / 60); if (n > 9) this.scene?.snap(); this.refresh(); return this.state; }
  /** Be there, with the way in over. */ goto(z: ZoneId | 'exit' | 'entry') { if (!this.sim) return this.state; this.settle(); this.sim.put(z); this.scene?.snap(); this.refresh(); return this.state; }
  /** Open at once. */ settle() { if (this.phase === 'in') { this.p = 1; this.phase = 'on'; } } refresh() { if (this.scene && this.sim) { this.scene.step(1 / 60); this.draw(); this.words(1 / 60); } }
  feed(n: number) { const s = this.sim; if (s) s.energy = Math.min(s.need + 3, s.energy + n); this.refresh(); return this.state; }
  get state(): MicrobeState {
    const s = this.sim, on = this.on && !!s, n = (v: number) => +v.toFixed(3); return { on, phase: this.phase, form: this.form, host: on ? s.host.form : null, hostName: on ? s.host.name : null, zone: on ? s.zone : null, u: on ? n(s.at.u) : 0, pos: on ? [n(s.pos.x), n(s.pos.y), n(s.pos.z)] : [0, 0, 0], yaw: on ? n(s.yaw) : 0, pitch: on ? n(s.pitch) : 0, speed: on ? n(s.vel.length()) : 0, current: on ? n(s.vessel.current(s.at.u)) : 0, energy: s?.energy ?? 0, need: s?.need ?? 0, canDivide: !!s?.canDivide, hearts: s?.hearts ?? 0, colony: s?.colony.length ?? 0, absorbed: s?.absorbed ?? 0, cleared: s?.cleared ?? 0, tags: s?.tags ?? 0, growing: s?.growing ?? 0, explored: s?.explored ?? 0, reveal: n(this.scene?.wide ?? 0), dashing: on && s.dashT > 0, glowing: on && s.pulseT < 1.2, reach: s?.reach ?? 0, steps: on ? [...s.steps] : [], done: on ? [...s.done] : [], next: on ? s.next : null, goal: on ? MicrobeHUD.goal(s).join(' ').trim() : null, won: !!s?.won, picking: this.picking,
      redCells: s?.cells.length ?? 0, nearCells: on ? s.cells.filter((c) => c.p.distanceTo(s.pos) < 25).length : 0, hunters: on ? s.hunters.map((h) => ({ kind: 'macrophage' as const, mood: h.mood, distance: n(h.p.distanceTo(s.pos)) })) : [], antibodies: on ? s.seekers.filter((k) => k.gone <= 0).length : 0, dazed: on ? s.seekers.filter((k) => k.dazed > 0).length + s.hunters.filter((h) => h.mood === 'dazed').length : 0, germs: on ? s.germs.filter((k) => k.gone <= 0).length : 0, hidden: on ? s.motes.filter((m) => m.kind === 'atp' && m.lit <= 0 && m.gone <= 0).length : 0, unlocked: MICROBES.filter((m) => this.log.has(m.id)).map((m) => m.id), quests: this.log.data.quests, hosts: this.log.data.hosts, total: this.log.data.absorbed, drawCalls: this.scene?.calls ?? 0, triangles: this.scene?.triangles ?? 0, lung: s?.host.breath === 'Lungs', said: this.hud.said };
  }
}
