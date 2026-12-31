import { kitOf } from '../core/abilities';
import { FORMS, type FormId } from '../core/forms';
import type { Feel } from '../core/Haptics';
import { B, LONG } from '../core/Pad';
import type { Medium } from '../core/Input';
import { settings } from '../core/Settings';
import { world } from '../core/WorldState';
import { STRIKE_NAME } from '../creatures/Ecosystem';
import { PadNav } from '../ui/PadNav';
import type { PadVerbs } from '../ui/xbox';
import { ERA_STRIKE } from './Eras';
import type { Game } from './Game';

/** How each ability feels; anything not listed is a soft pulse. */
export const ABILITY_FEEL: Partial<Record<FormId, Feel>> = { dolphin: 'sonar', bat: 'sonar', whale: 'song', orca: 'song', star: 'song', planet: 'song', lion: 'song', trex: 'song', crab: 'strike', shark: 'dash', 'giant-squid': 'dash', 'sea-lion': 'song', urchin: 'thud', frog: 'strike', human: 'dash', chicken: 'dash', custom: 'sonar' };

/** What a controller's buttons mean, body by body, and how it finds its way about the sheets. */
export class Controls {
  private readonly nav = new PadNav(); /** Where the bumpers have got to while a journey is still under way. */ private cursor: FormId | null = null; /** Seconds View has been down; let go early it is the log, kept down it is the camera. */ private view = -1; /** Each bumper: down, and whether another button has been pressed with it. */ private readonly bumper: Record<number, 'held' | 'spent' | undefined> = {};
  constructor(private readonly g: Game) {
    const p = g.input.pad, H = g.hud; p.onGesture = () => g.input.onGesture(); H.device(p.device);
    p.onConnect = (n) => H.notice.show(`${n} Connected`, true); p.onDisconnect = (n) => { g.haptics.stop(); H.notice.show(`${n} Disconnected`, false); };
    p.onDevice = (d) => { H.device(d); g.hintT = Math.max(g.hintT, 7); g.dirty = Math.max(g.dirty, 1); };
    p.roam = () => g.quest.photo.open || ((g.lens.on || g.microbe.on) && !g.menu); p.onRoam = (b) => { if (g.microbe.on) g.microbe.press(b); else if (g.lens.on) g.lens.press(b); else g.quest.photo.press(b); }; p.sheet = () => g.menu;
    p.onSheet = (b) => { if (b === B.B) { p.spend(B.B); g.back(); } else if (b === B.A) this.nav.press(); else if (b >= B.Up && b <= B.Right) this.nav.move(b); else if (b === B.Menu || b === B.View) g.shut(); };
    p.onScroll = (x, y, dt) => { if (g.lab.open) g.lab.studio.turn(x * 420 * dt, -y * 300 * dt); else this.nav.scroll(-y * 900 * dt); };
    p.onSurge = () => { const s = g.sandbox.scale; if (s === 'atom') g.sandbox.use(); else if (s !== 'planet') g.input.surge(); }; /* Among the living the left trigger is a brake, and a hand on a Leviathan; out there it is the power it always was. */ p.onPing = () => { if (g.sandbox.scale) { if (g.sandbox.scale !== 'planet') g.ping(); } else if (g.dir.world === 'ocean' && g.quest.hunt.active) g.quest.hunt.aim(); else if (g.dir.world !== 'ocean' && !g.eras.here) g.ping(); }; p.onCall = () => g.sandbox.combat.whistle(); p.onPress = (b) => this.press(b);
    g.input.onMenuKey = (c, back) => this.key(c, back);
  }
  /** Arrow keys, Tab, Enter and Space belong to whatever menu is open. The guide, the travel sheet and the journal leave the letters alone, so you can go on swimming beside them. */
  private key(c: string, back: boolean) {
    const m = this.g.menu; if (!m) return false; this.nav.watch(m); const d = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].indexOf(c); if (d >= 0) this.nav.move(B.Up + d); else if (c === 'Tab') this.nav.tab(back ? -1 : 1); else if (c === 'Enter' || c === 'NumpadEnter' || c === 'Space') this.nav.press(); else return false; return true;
  }
  private press(b: number) {
    const g = this.g, i = g.input, U = this.bumper, lb = !!U[B.LB], rb = !!U[B.RB], kit = i.kit, god = world.god, spend = () => { if (lb) U[B.LB] = 'spent'; if (rb) U[B.RB] = 'spent'; }; if ((lb || rb) && b !== B.LB && b !== B.RB && (b === B.X || b === B.Y || b === B.View || b === B.Menu || b === B.R3)) spend(); if (b === B.L3 && god) { g.sandbox.do(); return; } switch (b) {
      case B.A: g.leap(); break; case B.B: if (god && !g.sandbox.scale) { i.pad.spend(B.B); g.back(); } else g.sink(); break;
      case B.X: if (kit && (lb || rb)) { i.pad.spend(B.X); g.kits.use(lb ? 1 : 2); } else g.act(); break; case B.Y: if (g.sandbox.scale === 'atom') g.sandbox.forge(); else i.onBecome(); break; case B.L3: g.sandbox.god(); break;
      case B.LB: U[B.LB] = 'held'; break; case B.RB: if (lb) { U[B.LB] = U[B.RB] = 'spent'; this.cycle(1); } else U[B.RB] = 'held'; break;
      case B.View: if (lb) i.onTrophies(); else this.view = 0; break; case B.Menu: if (lb) i.onMute(); else g.openHub(); break; case B.R3: if (lb) { i.onLog(); break; } if (g.dir.world === 'ocean' && g.quest.hunt.aim()) break; if (!g.sandbox.cycle(1)) g.centre(); break;
      case B.Up: case B.Down: if (lb && g.earth.mini.shown) { spend(); g.earth.mini.zoomBy(b === B.Up ? 1 : -1); } else if (rb && b === B.Down) { spend(); g.lens.open(); } else if (rb && g.dir.world === 'ocean') { spend(); g.microbe.enter(); } else if (b === B.Up) i.onRise(); else i.onDive(); break; case B.Left: if (lb && !god) { spend(); g.openCamo(); } else if (god) g.sandbox.aim(-1); else i.onFeed(); break; case B.Right: if (lb && !god) { spend(); i.onAnimals(); } else if (god) g.sandbox.aim(1); else i.onWorld(); break;
    }
  }
  /** One along the rail. Pressed again mid-journey it moves on from there, and the last one chosen is where you end up. */
  private cycle(d: 1 | -1) {
    const g = this.g, R = g.hud.rail, to = R.next(this.cursor ?? g.form, d); if (!to) return; this.cursor = to; R.aim(to);
    if (g.busy) g.queue(() => { const f = this.cursor; if (f) g.goForm(f); }); else g.goForm(to);
  }
  frame(dt: number) {
    const g = this.g, p = g.input.pad, U = this.bumper; if (this.view >= 0) { if (p.sheet() || p.roam()) this.view = -1; else if (!p.down[B.View]) { this.view = -1; if (p.connected) g.input.onLog(); } else if ((this.view += Math.min(dt, 0.06)) > LONG) { this.view = -1; g.quest.photo.toggle(true); } }
    /* a bumper on its own waits to be let go, in case it is half of a pair */ for (const b of [B.LB, B.RB]) if (U[b] && !p.down[b]) { const tap = U[b] === 'held' && !p.sheet(); U[b] = undefined; if (tap && p.connected) this.cycle(b === B.LB ? -1 : 1); }
    g.hud.verbs = p.active ? this.verbs() : null; g.hud.notice.frame(dt); this.nav.watch(p.sheet()); if (this.cursor && !g.busy) { this.cursor = null; g.hud.rail.aim(null); }
    if (g.map.open) { const a = p.now?.axes ?? [0, 0, 0, 0]; g.map.frame(this.verbs(), p.name, p.down, Math.hypot(a[0], a[1]) > 0.2, Math.hypot(a[2], a[3]) > 0.2); }
  }
  /** What the body moves through. */
  medium(): Medium { const g = this.g, e = g.eras.here; if (g.fungi.inside) return 'air'; if (e) return e.body.m.gait === 'ground' ? 'walk' : e.body.m.gait; if (g.dir.world !== 'ocean') return 'cosmos'; return g.body.flyer && !g.body.ashore ? 'air' : g.body.afoot ? 'walk' : 'swim'; }
  verbs(): PadVerbs {
    const g = this.g, F = FORMS[g.form], M = this.medium(), era = !!g.eras.here, ab = g.does.toLowerCase(), bite = era ? ERA_STRIKE[g.form] : g.hunting ? STRIKE_NAME[g.form] : undefined, sea = !era && M !== 'cosmos', leaps = sea && g.body.m.leap > 0, hops = era ? g.eras.here!.body.m.hop > 0 : g.body.afoot;
    const k = g.kits.kit ?? kitOf(g.form), kit = k && { two: k.slots[1].name, three: k.slots[2].name }; const s = g.sandbox.scale; if (s) { const x = s === 'atom' ? 'smash' : 'use power'; return { move: s === 'atom' ? 'steer the electron' : s === 'star' ? 'move the well' : F.move, look: null, a: s === 'atom' ? 'magnetic pulse' : ab, b: null, x, lt: s === 'planet' ? 'pull the Moon' : s === 'atom' ? 'magnetic pulse' : ab, rt: s === 'planet' ? 'push the Moon' : s === 'atom' ? 'speed, smash' : 'faster', become: false, kit, ladder: F.in && F.out ? 'scale' : F.in ? 'smaller' : 'larger' }; }
    const move = g.input.pitching ? `${M === 'air' ? 'fly' : M === 'swim' ? 'swim' : F.move}, ${settings.invertPitch ? 'down' : 'up'} climbs` : F.move; return {
      move, look: M === 'cosmos' ? null : 'look', a: M === 'cosmos' ? ab : leaps ? 'breach, then flip' : M === 'walk' ? (hops ? (g.form === 'crab' && !era ? 'swim' : 'jump') : 'charge') : 'rise',
      b: M === 'swim' ? 'dive' : M === 'air' ? 'swoop' : era ? 'crouch' : g.form === 'crab' ? 'burrow' : null, x: bite ? `${bite.toLowerCase()} + ${ab}` : sea ? `dash + ${ab}` : ab, lt: M === 'cosmos' ? ab : g.quest.hunt.active ? 'slow, lock on' : 'slow', rt: M === 'cosmos' ? 'faster' : 'boost', become: M !== 'cosmos', kit, ladder: F.in && F.out ? 'scale' : F.in ? 'smaller' : 'larger',
    };
  }
}
