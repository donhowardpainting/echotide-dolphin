import { clamp } from './math';

/** Standard mapping, by the names printed on an Xbox controller. */
export const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, View: 8, Menu: 9, L3: 10, R3: 11, Up: 12, Down: 13, Left: 14, Right: 15 } as const;
export type Device = 'keyboard' | 'gamepad' | 'touch';
/** What this machine is held or sat at with, before anything has been touched. */ const hands = (): Device => (matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard');
/** Inner dead zone, and the outer one that lets a worn stick still reach full. */ const DEAD = 0.14, RIM = 0.96;
/** Response: gentle near the centre, full authority at the rim. The camera wants a finer start than the body. */ const CURVE = { move: 1.35, look: 1.7 };
/** Full-stick camera speed, radians a second. */ export const ORBIT = { yaw: 2.9, pitch: 1.9 };
/** Where the triggers bite, and where they let go again. */ const DASH = { on: 0.85, off: 0.55 }, PING = { on: 0.35, off: 0.18 }, REST = 0.06;
/** How far a stick must be pushed to say "I am using the controller now"; drift never gets there. */ const WAKE = 0.35; /** Seconds a call must be held to become a whistle. */ export const LONG = 0.42;

/** Radial dead zone and curve. @returns x right, y up. */
export function stick(ax: number, ay: number, curve: number): [number, number] {
  const l = Math.hypot(ax, ay); if (!(l > DEAD)) return [0, 0]; const k = Math.pow(Math.min(1, (l - DEAD) / (RIM - DEAD)), curve) / l; return [ax * k, -ay * k];
}
const usable = (p: Gamepad | null): p is Gamepad => !!p && p.connected !== false && p.axes.length >= 4 && (p.mapping === 'standard' || p.buttons.length >= 16);
const isXbox = (id: string) => /xbox|x-?input|045e/i.test(id);

/**
 * An Xbox controller, read once a frame. Sticks and triggers are plain values for `Input` to blend in; buttons are edges, so each
 * press happens once. While a sheet is open the body gets nothing: the same buttons move about the sheet instead.
 */
export class Pad {
  device: Device = hands(); /** The controller being listened to. */ now: Gamepad | null = null;
  readonly left = { x: 0, y: 0 }; readonly right = { x: 0, y: 0 }; /** How far the right trigger is pulled, 0..1. */ thrust = 0; /** Held A rises (1), held B sinks (-1). */ lift = 0;
  /** What is down, by button number. */ down: boolean[] = [];
  onConnect = (_: string) => {}; onDisconnect = (_: string) => {}; onDevice = (_: Device) => {}; onGesture = () => {};
  /** A button went down in play. */ onPress = (_: number) => {}; /** The right trigger was pulled all the way. */ onSurge = () => {}; onPing = () => {}; /** X has been kept down. */ onCall = () => {}; /** How far the left trigger is pulled, 0..1. */ pull = 0;
  /** A sheet that has taken over, or null while playing. */ sheet: () => HTMLElement | null = () => null; /** A button, or a stick used as a D-pad, in that sheet. */ onSheet = (_: number, __: HTMLElement) => {}; onScroll = (_x: number, _y: number, _dt: number, __: HTMLElement) => {};
  /** Photo Mode: sticks and triggers are read as they are, and buttons go to it alone. */ roam: () => boolean = () => false; onRoam = (_: number) => {};
  private readonly known = new Map<number, string>(); private index = -1; private was: boolean[] = []; private readonly held = new Map<number, number>(); private pushed = false; private surged = false; private pinged = false; private lastUse = 0; private nav = { b: -1, t: 0 };

  constructor() {
    const scan = () => { this.scan(); }; addEventListener('gamepadconnected', scan); addEventListener('gamepaddisconnected', scan); const away = () => this.use('keyboard'), point = (e: PointerEvent) => this.use(e.pointerType === 'mouse' ? 'keyboard' : 'touch');
    addEventListener('keydown', away, true); addEventListener('pointerdown', point, true); addEventListener('wheel', away, { capture: true, passive: true });
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && Math.abs(e.movementX) + Math.abs(e.movementY) > 3 && performance.now() - this.lastUse > 400) away(); }, true); addEventListener('blur', () => this.rest());
  }
  get connected() { return this.known.size > 0; } get active() { return this.device === 'gamepad'; } get name() { return this.now ? label(this.now.id) : ''; }
  get looking() { return this.right.x !== 0 || this.right.y !== 0; }

  /** A key was pressed that nobody else will hear of. */ typed() { this.use('keyboard'); }
  private use(d: Device) { if (d === 'gamepad') this.lastUse = performance.now(); if (d === this.device) return; this.device = d; this.onDevice(d); }
  private rest() { this.left.x = this.left.y = this.right.x = this.right.y = this.thrust = this.lift = this.pull = 0; this.held.clear(); }
  /** Who is plugged in. Browsers hide a controller until one of its buttons is pressed, so this is asked every frame as well as on the events. */
  private scan(): Gamepad[] {
    let all: Gamepad[] = []; try { all = [...(navigator.getGamepads?.() ?? [])].filter(usable); } catch { /* blocked by the page's permissions */ }
    for (const p of all) if (!this.known.has(p.index)) { this.known.set(p.index, p.id); this.onConnect(label(p.id)); }
    for (const [i, id] of this.known) if (!all.some((p) => p.index === i)) { this.known.delete(i); if (i === this.index) { this.index = -1; this.now = null; this.was = []; this.down = []; this.rest(); } if (!this.known.size) this.use(hands()); this.onDisconnect(label(id)); }
    return all;
  }
  /** Read everything, once a frame, before the simulation takes its steps. */
  frame(dt: number) {
    const all = this.scan(); if (!all.length) return; const busy = (p: Gamepad) => p.buttons.some((b) => b.pressed) || Math.hypot(p.axes[0], p.axes[1]) > WAKE;
    const mine = all.find((p) => p.index === this.index), p = mine && (busy(mine) || !all.some(busy)) ? mine : all.find(busy) ?? mine ?? all[0]; if (p.index !== this.index) { this.index = p.index; this.was = []; } this.now = p;
    const val = (i: number) => { const b = p.buttons[i]; return b ? Math.max(b.value || 0, b.pressed && !b.value ? 1 : 0) : 0; }, down = (this.down = p.buttons.map((b, i) => (i === B.LT || i === B.RT ? val(i) > PING.on : b.pressed)));
    const [ax, ay, rx, ry] = p.axes, edges = down.flatMap((d, i) => (d && !this.was[i] ? [i] : [])), pushed = Math.max(Math.hypot(ax, ay), Math.hypot(rx, ry)) > WAKE; this.was = down;
    if (edges.length || (pushed && !this.pushed)) { this.use('gamepad'); this.onGesture(); } else if (this.active && (pushed || down.some(Boolean))) this.lastUse = performance.now(); this.pushed = pushed;
    for (const i of this.held.keys()) if (!down[i]) this.held.delete(i);
    const rt = val(B.RT), lt = val(B.LT), full = !this.surged && rt >= DASH.on, ping = !this.pinged && lt >= PING.on; this.surged = this.surged ? rt > DASH.off : full; this.pinged = this.pinged ? lt > PING.off : ping;

    if (this.roam()) { this.rest(); for (const i of edges) if (i !== B.LT && i !== B.RT) { this.onRoam(i); if (!this.roam()) return; } [this.left.x, this.left.y] = stick(ax, ay, CURVE.move); [this.right.x, this.right.y] = stick(rx, ry, CURVE.look); this.thrust = clamp((rt - REST) / (DASH.on - REST), 0, 1); this.pull = clamp((lt - REST) / (DASH.on - REST), 0, 1); return; }
    const sheet = this.sheet(); if (sheet) { this.rest(); this.browse(dt, sheet, edges, ax, ay, rx, ry); return; } this.nav.b = -1;
    [this.left.x, this.left.y] = stick(ax, ay, CURVE.move); [this.right.x, this.right.y] = stick(rx, ry, CURVE.look); this.thrust = clamp((rt - REST) / (DASH.on - REST), 0, 1); this.pull = clamp((lt - REST) / (DASH.on - REST), 0, 1);
    for (const i of edges) { if (i === B.LT || i === B.RT) continue; this.held.set(i, 0); this.onPress(i); if (this.sheet()) { this.rest(); return; } }
    if (full) this.onSurge(); if (ping) this.onPing(); for (const [i, t] of this.held) { this.held.set(i, t + dt); if (i === B.X && t <= LONG && t + dt > LONG) this.onCall(); }
    this.lift = ((this.held.get(B.A) ?? 0) > 0.18 ? 1 : 0) - (this.held.has(B.B) ? 1 : 0); // a tap of A leaps; keep it down to climb
  }
  /** This press has been spent on something else, so holding it down means nothing more. */
  spend(i: number) { this.held.delete(i); }
  private browse(dt: number, sheet: HTMLElement, edges: number[], ax: number, ay: number, rx: number, ry: number) {
    for (const i of edges) this.onSheet(i, sheet); const [sx, sy] = stick(rx, ry, CURVE.look); if (sx || sy) this.onScroll(sx, sy, dt, sheet);
    const b = Math.hypot(ax, ay) < 0.5 ? -1 : Math.abs(ax) > Math.abs(ay) ? (ax > 0 ? B.Right : B.Left) : ay > 0 ? B.Down : B.Up; // the stick repeats while it is held over, as menus do
    if (b !== this.nav.b) { this.nav = { b, t: 0.4 }; if (b >= 0) this.onSheet(b, sheet); } else if (b >= 0 && (this.nav.t -= dt) <= 0) { this.nav.t = 0.14; this.onSheet(b, sheet); }
  }
}
/** What to call it in a toast. */
function label(id: string) { return isXbox(id) ? 'Xbox Controller' : 'Controller'; }
