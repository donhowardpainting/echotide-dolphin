import { clamp } from './math';
import { LONG, ORBIT, Pad } from './Pad';

/** One stick, whatever it came from. x right, y up the screen; `lift` is an optional dive (-1) or rise (+1) for swimmers. */
export interface Ctl { x: number; y: number; boost: boolean; lift?: number; /** How hard an analog trigger asks for that boost, 0..1. A key asks for all of it, and leaves this out. */ thrust?: number }
/** Boost as an amount, whatever asked for it. */
export const boostOf = (c: Ctl) => (c.boost ? c.thrust ?? 1 : 0);
/** What the body moves through, which decides what a held A or B means on a controller. */
export type Medium = 'swim' | 'walk' | 'air' | 'cosmos';

const DEAD = 0.08, RADIUS = 52, /** Radians of view per pixel dragged. */ TURN = { mouse: 0.0042, touch: 0.0072 };
/** Round dead zone, then a soft curve: fine aim near the centre, full authority at the rim. */
function shape(dx: number, dy: number): [number, number] { const l = Math.hypot(dx, dy); if (l < DEAD) return [0, 0]; const k = Math.pow(Math.min(1, (l - DEAD) / (1 - DEAD) * 1.06), 1.2) / l; return [dx * k, -dy * k]; }

/**
 * Keyboard, mouse and multi-touch merged into one stick plus discrete actions.
 * Touch: the left half is a floating thumbstick, the right half drags the view. Mouse: with `orbit` on, a drag turns the
 * camera round the body; otherwise (flying, and the other worlds) a drag anywhere is the stick.
 */
export class Input {
  readonly pad = new Pad(); /** C kept down. */ onWhistle = () => {}; onGod = () => {}; onAbyss = () => {}; onPossess = () => {}; /** `[` and `]`, `,` and `.`: along the deck, along the God bar. */ onDeck = (_: 1 | -1) => {}; onBar = (_: 1 | -1) => {}; onFire = () => {}; private call = -1; medium: Medium = 'swim';
  ctl: Ctl = { x: 0, y: 0, boost: false }; touchMode = matchMedia('(pointer: coarse)').matches; touched = false;
  stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 }; /** Unspent view drag, in half-screens. */ look = { on: false, x: 0, y: 0 };
  /** The camera orbits freely and the stick is read relative to it. */ orbit = true; /** Unspent orbit, radians. */ readonly turn = { x: 0, y: 0 };
  /** N belongs to the body (crouch, or a call) rather than to diving. */ sly = false; /** A living body with a kit: Q and R are its second and third abilities. */ kit = false; onSlot = (_: 1 | 2) => {}; /** A full-screen sheet is open: only its own keys work. */ blocked = false; onSly = () => {}; /** G, K, Y, U and O. */ onLog = () => {}; onTrophies = () => {}; onSummon = () => {}; onLock = () => {}; onNews = () => {}; /** A key pressed while a sheet is open. @returns true if it meant something. */ onSheetKey = (_: string) => false; onLab = () => {}; onGuide = () => {}; /** Widen the rail, or open its drawer. */ onRail = () => {}; /** Next size of the wild feed. */ onFeed = () => {};
  onGesture = () => {}; onAbility = () => {}; onBecome = () => {}; onDive = () => {}; onRise = () => {}; onRung = (_: number) => {}; onReset = () => {}; onMute = () => {}; onJournal = () => {}; onWorld = () => {}; onEscape = () => {}; onBreach = () => {}; onDash = () => {}; onStrike = () => {}; /** Playing something with a bite: F strikes, and only T and Page Up rise. */ hunter = () => false; onTap = (_x: number, _y: number) => {};
  private keys = new Set<string>(); private stickId = -1; private lookId = -1; private lastX = 0; private lastY = 0; private moved = new Map<number, number>(); private wheel = 0; private wheelAt = 0; private held = false; private boostAt = 0;

  constructor(el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.target instanceof HTMLInputElement) { if (e.code === 'Escape') this.onEscape(); return; }
      this.onGesture(); if (this.blocked) { if (e.code === 'Escape') this.onEscape(); else if (e.code === 'KeyL' && !e.repeat) this.onLab(); else if (this.onSheetKey(e.code)) e.preventDefault(); return; }
      if (e.code === 'Space' || e.code === 'Backspace' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.touched = true; this.keys.add(e.code); if (e.code.startsWith('Shift') && !this.tapBoost()) this.onDash();
      const act: Record<string, (() => void) | undefined> = { Space: this.onAbility, KeyE: this.onBecome, KeyZ: this.onDive, KeyX: this.onRise, KeyR: this.kit ? () => this.onSlot(2) : undefined, Backspace: this.onReset, KeyM: this.onMute, KeyJ: this.onJournal, KeyC: () => { this.call = 0; }, KeyG: this.onLog, Backquote: this.onGod, KeyB: this.onAbyss, KeyP: this.onPossess, KeyK: this.onTrophies, KeyY: this.onSummon, KeyU: this.onLock, KeyO: this.onNews, BracketLeft: () => this.onDeck(-1), BracketRight: () => this.onDeck(1), Comma: () => this.onBar(-1), Period: () => this.onBar(1), Enter: e.target instanceof HTMLButtonElement ? undefined : this.onFire, KeyF: this.hunter() ? this.onStrike : undefined, KeyQ: this.kit ? () => this.onSlot(1) : undefined, KeyN: this.sly ? this.onSly : undefined, KeyL: this.onLab, KeyI: this.onGuide, KeyH: this.onRail, KeyV: this.onFeed, Escape: this.onEscape };
      if (act[e.code]) act[e.code]!(); else { const m = /^(?:Digit|Numpad)([1-7])$/.exec(e.code); if (m) this.onRung(+m[1] - 1); }
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'KeyC') { const tap = this.call >= 0; this.call = -1; if (tap && !this.blocked) this.onWorld(); } });
    addEventListener('blur', () => { this.keys.clear(); this.call = -1; this.dropStick(); this.dropLook(); this.held = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      const touch = e.pointerType !== 'mouse'; this.onGesture(); this.touched = true; if (touch) this.touchMode = true; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      if (touch ? e.clientX > innerWidth / 2 : this.orbit) { if (this.lookId >= 0) return; this.lookId = e.pointerId; this.look.on = true; this.lastX = e.clientX; this.lastY = e.clientY; this.moved.set(e.pointerId, 0); return; }
      if (this.stickId >= 0) return; this.stickId = e.pointerId; this.moved.set(e.pointerId, 0); this.stick = { on: true, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) {
        const s = this.stick; let dx = (e.clientX - s.x) / RADIUS, dy = (e.clientY - s.y) / RADIUS; const l = Math.hypot(dx, dy); this.moved.set(e.pointerId, Math.max(this.moved.get(e.pointerId) ?? 0, l));
        if (l > 1) { dx /= l; dy /= l; if (l > 1.35 && this.touchMode) { s.x += dx * (l - 1.35) * RADIUS; s.y += dy * (l - 1.35) * RADIUS; } } s.dx = dx; s.dy = dy; // the ring follows a thumb that wanders off it
      } else if (e.pointerId === this.lookId) {
        const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY, k = 1 / Math.min(innerWidth, 520); this.lastX = e.clientX; this.lastY = e.clientY; this.moved.set(e.pointerId, (this.moved.get(e.pointerId) ?? 0) + Math.hypot(dx, dy) / RADIUS);
        if (this.orbit) { const s = e.pointerType === 'mouse' ? TURN.mouse : TURN.touch; this.turn.x -= dx * s; this.turn.y -= dy * s; return; }
        this.look.x = clamp(this.look.x + dx * k, -0.8, 0.8); this.look.y = clamp(this.look.y - dy * k, -0.8, 0.8);
      }
    });
    const up = (e: PointerEvent) => { const m = this.moved.get(e.pointerId); if (m === undefined) return; this.moved.delete(e.pointerId); if (m < 0.14 && e.type === 'pointerup') this.onTap(e.clientX, e.clientY); if (e.pointerId === this.stickId) this.dropStick(); if (e.pointerId === this.lookId) this.dropLook(); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('wheel', (e) => { // anywhere, including over the reticle; only the sheets keep their own scrolling
      if ((e.target as Element | null)?.closest?.('.world, .book, .rail-list, .cf-log, #creature-lab, #field-guide, #controller-map, .sheet, .photo')) return; e.preventDefault(); this.onGesture(); this.touched = true; const now = performance.now(); if (now - this.wheelAt > 350) this.wheel = 0; this.wheelAt = now; this.wheel += e.deltaY;
      if (this.wheel < -90) { this.wheel = -1e9; this.onDive(); } else if (this.wheel > 90) { this.wheel = 1e9; this.onRise(); } // one shift per flick
    }, { passive: false });
  }
  private dropStick() { this.stickId = -1; this.stick.on = false; this.stick.dx = this.stick.dy = 0; }
  private dropLook() { this.lookId = -1; this.look.on = false; }
  /** Two quick presses of boost ask for a breach. @returns true if this was the second. */
  private tapBoost() { const now = performance.now(); if (now - this.boostAt < 330) { this.boostAt = 0; this.onBreach(); return true; } this.boostAt = now; return false; }
  /** The touch button. @returns true if this press was the second of two. */
  setBoost(on: boolean) { const twice = on && !this.held && this.tapBoost(); this.held = on; return twice; }

  /** Take this step's share of the orbit drag; the rest follows over the next few frames, which hides uneven pointer events. */
  spendTurn(dt: number) { const k = 1 - Math.exp(-34 * dt), T = this.turn, x = T.x * k, y = T.y * k; T.x -= x; T.y -= y; const R = this.pad.right; return { x: x - R.x * ORBIT.yaw * dt, y: y + R.y * ORBIT.pitch * dt }; }
  /** The view is being turned by hand, by a drag or by the right stick. */
  get viewing() { return this.look.on || this.pad.looking; }

  /** Once a frame: a C that is still down is the long call, and not a request to travel. */
  frame(dt: number) { if (this.call >= 0 && (this.call += Math.min(dt, 0.06)) > LONG) { this.call = -1; this.onWhistle(); } }
  /** Read the stick once per step. View drag is spent as steering, so a swipe turns you and then lets go. */
  poll(dt = 1 / 60) {
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0), c = this.ctl, L = this.look;
    c.x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'); c.y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'); c.lift = Math.max(k('KeyT', 'PageUp'), this.hunter() ? 0 : k('KeyF', 'KeyF')) - (this.sly ? k('PageDown', 'PageDown') : this.kit ? k('KeyN', 'PageDown') : k('KeyQ', 'PageDown'));
    if (this.stick.on) { const [x, y] = shape(this.stick.dx, this.stick.dy); if (x || y) { c.x = x; c.y = y; } }
    if (Math.abs(L.x) + Math.abs(L.y) > 0.004) { c.x = clamp(c.x + L.x * 5, -1, 1); c.y = clamp(c.y + L.y * 5, -1, 1); const f = Math.exp(-4.2 * dt); L.x *= f; L.y *= f; } else L.x = L.y = 0;
    c.boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.held; c.thrust = undefined; this.blend(c); return c;
  }
  /** Add the controller to whatever else is being pressed. */
  private blend(c: Ctl) {
    const p = this.pad, M = this.medium, sky = M === 'cosmos'; let x = p.left.x, y = p.left.y; if (sky) { x += p.right.x; y += p.right.y; } if (sky || M === 'air') y += p.lift; // out there both sticks turn the same thing
    if (x || y) { c.x = clamp(c.x + x, -1, 1); c.y = clamp(c.y + y, -1, 1); } if (M === 'swim' && p.lift) c.lift = clamp((c.lift ?? 0) + p.lift, -1, 1); if (!c.boost && p.thrust > 0) { c.boost = true; c.thrust = p.thrust; }
  }
  /** The right trigger pulled all the way: a dash, or a breach if it is the second in a row. */
  surge() { if (!this.tapBoost()) this.onDash(); }
}
