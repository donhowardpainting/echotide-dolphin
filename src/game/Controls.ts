import { kitOf } from '../core/abilities';
import { FORMS, type FormId } from '../core/forms';
import type { Feel } from '../core/Haptics';
import { B } from '../core/Pad';
import type { Medium } from '../core/Input';
import { world } from '../core/WorldState';
import { STRIKE_NAME } from '../creatures/Ecosystem';
import { PadNav } from '../ui/PadNav';
import type { PadVerbs } from '../ui/xbox';
import { ERA_STRIKE } from './Eras';
import type { Game } from './Game';

/** How each ability feels; anything not listed is a soft pulse. */
export const ABILITY_FEEL: Partial<Record<FormId, Feel>> = { dolphin: 'sonar', bat: 'sonar', whale: 'song', orca: 'song', star: 'song', planet: 'song', lion: 'song', trex: 'song', crab: 'strike', shark: 'dash', 'giant-squid': 'dash', custom: 'sonar' };

/** What a controller's buttons mean, body by body, and how it finds its way about the sheets. */
export class Controls {
  private readonly nav = new PadNav(); /** Where the bumpers have got to while a journey is still under way. */ private cursor: FormId | null = null; /** LB is down, and whether another button has been pressed with it. */ private bumper: 'held' | 'spent' | null = null;
  constructor(private readonly g: Game) {
    const p = g.input.pad, H = g.hud; p.onGesture = () => g.input.onGesture();
    p.onConnect = (n) => H.notice.show(`${n} Connected`, true); p.onDisconnect = (n) => { g.haptics.stop(); H.notice.show(`${n} Disconnected`, false); };
    p.onDevice = (d) => { H.device(d === 'gamepad'); g.hintT = Math.max(g.hintT, 7); g.dirty = Math.max(g.dirty, 1); };
    p.sheet = () => (g.lab.open ? g.lab.el : g.map.open ? g.map.el : H.world.open ? H.world.el : null);
    p.onSheet = (b) => { if (b === B.B) g.input.onEscape(); else if (b === B.A) this.nav.press(); else if (b >= B.Up && b <= B.Right) this.nav.move(b); else if (b === B.Menu && !g.lab.open) { if (g.map.open) g.map.toggle(false); else H.world.toggle(false); } };
    p.onScroll = (x, y, dt) => { if (g.lab.open) g.lab.studio.turn(x * 420 * dt, -y * 300 * dt); else this.nav.scroll(-y * 900 * dt); };
    p.onSurge = () => { const s = g.sandbox.scale; if (s === 'atom') g.sandbox.use(); else if (s !== 'planet') g.input.surge(); }; p.onPing = () => { if (g.sandbox.scale !== 'planet') g.ping(); }; p.onCall = () => g.sandbox.combat.whistle(); p.onPress = (b) => this.press(b);
  }
  private press(b: number) {
    const g = this.g, i = g.input, H = g.hud, chord = !!this.bumper, kit = i.kit; if (chord && (b === B.Y || b === B.RB)) this.bumper = 'spent'; const god = world.god && !g.guide.open; if (b === B.L3 && world.god) { g.sandbox.do(); return; } switch (b) {
      case B.A: g.leap(); break;
      case B.B: if (g.guide.open || H.reading || H.trayed || (H.rail.compact && H.rail.open)) { i.pad.spend(B.B); i.onEscape(); } else g.sink(); break;
      case B.X: g.act(); break; case B.Y: if (g.sandbox.scale === 'atom') g.sandbox.forge(); else if (chord || !kit || g.sandbox.combat.openingFor) i.onBecome(); else g.kits.use(1); break; case B.L3: g.sandbox.god(); break;
      case B.LB: this.bumper = 'held'; break; case B.RB: if (chord || !kit) this.cycle(1); else g.kits.use(2); break;
      case B.View: i.onGuide(); break; case B.Menu: g.map.toggle(); break; case B.R3: if (!g.sandbox.cycle(1)) g.centre(); break;
      case B.Up: if (g.guide.open) this.page(-1); else i.onRise(); break; case B.Down: if (g.guide.open) this.page(1); else i.onDive(); break;
      case B.Left: if (god) g.sandbox.aim(-1); else i.onFeed(); break; case B.Right: if (god) g.sandbox.aim(1); else i.onWorld(); break;
    }
  }
  /** The guide is read a page at a time; it does not stop the swim. */
  private page(d: number) { const e = this.g.guide.el; e.scrollBy({ top: d * e.clientHeight * 0.7, behavior: 'smooth' }); }
  /** One along the rail. Pressed again mid-journey it moves on from there, and the last one chosen is where you end up. */
  private cycle(d: 1 | -1) {
    const g = this.g, R = g.hud.rail, to = R.next(this.cursor ?? g.form, d); if (!to) return; this.cursor = to; R.aim(to);
    if (g.busy) g.queue(() => { const f = this.cursor; if (f) g.goForm(f); }); else g.goForm(to);
  }
  frame(dt: number) {
    const g = this.g, p = g.input.pad; /* LB on its own waits to be let go, in case it is half of a pair */ if (this.bumper && !p.down[B.LB]) { const tap = this.bumper === 'held' && !p.sheet(); this.bumper = null; if (tap && p.connected) this.cycle(-1); } g.hud.verbs = p.active ? this.verbs() : null; g.hud.notice.frame(dt); this.nav.watch(p.sheet(), p.active); if (this.cursor && !g.busy) { this.cursor = null; g.hud.rail.aim(null); }
    if (g.map.open) { const a = p.now?.axes ?? [0, 0, 0, 0]; g.map.frame(this.verbs(), p.name, p.down, Math.hypot(a[0], a[1]) > 0.2, Math.hypot(a[2], a[3]) > 0.2); }
  }
  /** What the body moves through. */
  medium(): Medium { const g = this.g, e = g.eras.here; if (e) return e.body.m.gait === 'ground' ? 'walk' : e.body.m.gait; if (g.dir.world !== 'ocean') return 'cosmos'; return g.body.flyer ? 'air' : g.form === 'crab' ? 'walk' : 'swim'; }
  verbs(): PadVerbs {
    const g = this.g, F = FORMS[g.form], M = this.medium(), era = !!g.eras.here, ab = F.ability.toLowerCase(), bite = era ? ERA_STRIKE[g.form] : g.hunting ? STRIKE_NAME[g.form] : undefined, sea = !era && M !== 'cosmos', leaps = sea && g.body.m.leap > 0, hops = era ? g.eras.here!.body.m.hop > 0 : g.form === 'crab';
    const k = kitOf(g.form), kit = k && { two: k.slots[1].name, three: k.slots[2].name }; const s = g.sandbox.scale; if (s) { const x = s === 'atom' ? 'smash' : 'use power'; return { move: s === 'atom' ? 'steer the electron' : s === 'star' ? 'move the well' : F.move, look: null, a: s === 'atom' ? 'magnetic pulse' : ab, b: null, x, lt: s === 'planet' ? 'pull the Moon' : s === 'atom' ? 'magnetic pulse' : ab, rt: s === 'planet' ? 'push the Moon' : s === 'atom' ? 'speed, smash' : 'faster', become: false, kit, ladder: F.in && F.out ? 'scale' : F.in ? 'smaller' : 'larger' }; }
    return {
      move: F.move, look: M === 'cosmos' ? null : M === 'swim' ? 'aim' : 'look', a: M === 'cosmos' ? ab : leaps ? 'breach, then flip' : M === 'walk' ? (hops ? 'jump' : 'charge') : M === 'air' ? 'burst, hold to climb' : 'burst, hold to rise',
      b: M === 'swim' ? 'dive' : M === 'air' ? 'descend' : era ? 'stalk low' : null, x: bite ? `${bite.toLowerCase()} + ${ab}` : sea ? `dash + ${ab}` : ab, lt: M === 'cosmos' ? ab : `${ab}, hold to rally`, rt: M === 'cosmos' ? 'faster' : 'speed, dash', become: M !== 'cosmos', kit, ladder: F.in && F.out ? 'scale' : F.in ? 'smaller' : 'larger',
    };
  }
}
