import { clamp } from './math';
import { LONG, ORBIT, Pad } from './Pad';
import { settings, type ActionId } from './Settings';

/** The mouse as a hand on the nose: how far to turn this step, in radians (left and up are positive), and whether it is still holding on. */
export interface Aim { x: number; y: number; on: boolean }
/** One stick, whatever it came from. x right, y up the screen; `lift` is an optional dive (-1) or rise (+1) for swimmers. */
export interface Ctl {
  x: number; y: number; boost: boolean; lift?: number; /** How hard an analog trigger asks for that boost, 0..1. A key asks for all of it, and leaves this out. */ thrust?: number;
  /** The Simple scheme: x turns the body and y tips it up or down, whichever way the camera looks. Without it x and y point across the picture. */ direct?: boolean; /** 0..1, how much to hold back. */ slow?: number; aim?: Aim;
}
/** Boost as an amount, whatever asked for it. */
export const boostOf = (c: Ctl) => (c.boost ? c.thrust ?? 1 : 0);
/** What the body moves through, which decides what a held A or B means on a controller. */
export type Medium = 'swim' | 'walk' | 'air' | 'cosmos';

/** Words are being typed there, so no key means anything to the game. */
export const typing = (t: EventTarget | null) => (t instanceof HTMLInputElement && t.type !== 'range') || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement || (t instanceof HTMLElement && t.isContentEditable);

const DEAD = 0.08, RADIUS = 52, /** Radians of view per pixel dragged. */ TURN = { mouse: 0.0042, touch: 0.0072 }; /** Seconds a captured mouse can rest before the body levels out. */ const REST = 1.4;
/** Round dead zone, then a soft curve: fine aim near the centre, full authority at the rim. */
function shape(dx: number, dy: number): [number, number] { const l = Math.hypot(dx, dy); if (l < DEAD) return [0, 0]; const k = Math.pow(Math.min(1, (l - DEAD) / (1 - DEAD) * 1.06), 1.2) / l; return [dx * k, -dy * k]; }
const MOVES: readonly ActionId[] = ['up', 'down', 'left', 'right', 'boost', 'rise', 'dive'];

/**
 * Keyboard, mouse and multi-touch merged into one stick plus discrete actions.
 * Simple: up is up, except that a controller's left stick is a plane's: pulled back it climbs, unless the settings say not. Keys, the left stick and the left thumb tip and turn the body; a mouse drag, or a captured mouse, does the same by hand.
 * Classic: the stick is read in the camera's frame, a drag turns the camera, and N and F dive and rise.
 * Touch, in both: the left half is a floating thumbstick, the right half drags the view.
 */
export class Input {
  readonly pad = new Pad(); medium: Medium = 'swim'; ctl: Ctl = { x: 0, y: 0, boost: false }; touched = false;
  stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 }; /** Unspent view drag, in half-screens. */ look = { on: false, x: 0, y: 0 };
  /** A drag turns the camera round the body. */ orbit = true; /** Unspent orbit, radians. */ readonly turn = { x: 0, y: 0 }; /** Unspent mouse steering, radians. */ private readonly hand = { x: 0, y: 0 }; private handAt = -1e9; /** The mouse is down, and steering. */ aiming = false;
  /** C (N in Classic) belongs to the feet, to crouch or to call. */ sly = false; /** A living body with a kit. */ kit = false;
  /** A full-screen sheet is open: only its own keys work. */ blocked = () => false; /** A key for whatever menu is open. @returns true if it was used. */ onMenuKey = (_code: string, _shift: boolean) => false; /** A key pressed while a sheet is open. @returns true if it meant something. */ onSheetKey = (_: string) => false;
  /** Playing something with a bite: F strikes. */ hunter = () => false; onTap = (_x: number, _y: number) => {}; onGesture = () => {};
  onAbility = () => {}; onSlot = (_: 1 | 2) => {}; onStrike = () => {}; onBecome = () => {}; /** Space: out of the water, off the ground, or a flip. */ onJump = () => {}; /** C: down, or get low. */ onSink = () => {}; onSly = () => {}; onBreach = () => {}; onDash = () => {}; onDive = () => {}; onRise = () => {}; onRung = (_: number) => {};
  /** The travel key kept down. */ onWhistle = () => {}; onGod = () => {}; onAbyss = () => {}; onPossess = () => {}; /** `[` and `]`, `,` and `.`: along the deck, along the God bar. */ onDeck = (_: 1 | -1) => {}; onBar = (_: 1 | -1) => {}; onFire = () => {};
  /** T: who is about, and what to say to them. */ onChat = () => {}; /** Signed in, so that T is for that. */ chatty = () => false;
  onLog = () => {}; onTrophies = () => {}; onSummon = () => {}; onLock = () => {}; onNews = () => {}; onLab = () => {}; onGuide = () => {}; onRail = () => {}; onAnimals = () => {}; onQuests = () => {}; onCamo = () => {}; onFeed = () => {}; onReset = () => {}; onMute = () => {}; onJournal = () => {}; onWorld = () => {}; /** Close what is open, or open the menu. */ onEscape = () => {};
  private readonly keys = new Set<string>(); private stickId = -1; private lookId = -1; private lastX = 0; private lastY = 0; private readonly moved = new Map<number, number>(); private wheel = 0; private wheelAt = 0; private held = false; private boostAt = 0; private call = -1; private tapAt = -1e9;

  constructor(private readonly el: HTMLElement) {
    addEventListener('keydown', (e) => this.key(e));
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'KeyT') { const quick = performance.now() - this.tapAt < 220; this.tapAt = -1e9; if (quick && !this.blocked() && !typing(e.target)) this.onChat(); } if (e.code === this.caller) { const tap = this.call >= 0; this.call = -1; if (tap && !this.blocked()) this.onWorld(); } });
    addEventListener('blur', () => { this.keys.clear(); this.call = -1; this.dropStick(); this.dropLook(); this.held = false; });
    /* Ctrl dives and W climbs, and together they close a tab, which no page can prevent; it can only ask first. */ addEventListener('beforeunload', (e) => { if (this.keys.has('ControlLeft') || this.keys.has('ControlRight')) e.preventDefault(); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      const touch = e.pointerType !== 'mouse'; this.onGesture(); this.touched = true; if (!touch && this.capture()) return; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      if (touch ? e.clientX > innerWidth / 2 : this.orbit || this.direct) { if (this.lookId >= 0) return; this.lookId = e.pointerId; if (!touch && this.direct) this.aiming = true; else this.look.on = true; this.lastX = e.clientX; this.lastY = e.clientY; this.moved.set(e.pointerId, 0); return; }
      if (this.stickId >= 0) return; this.stickId = e.pointerId; this.moved.set(e.pointerId, 0); this.stick = { on: true, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) {
        const s = this.stick; let dx = (e.clientX - s.x) / RADIUS, dy = (e.clientY - s.y) / RADIUS; const l = Math.hypot(dx, dy); this.moved.set(e.pointerId, Math.max(this.moved.get(e.pointerId) ?? 0, l));
        if (l > 1) { dx /= l; dy /= l; if (l > 1.35 && this.touchMode) { s.x += dx * (l - 1.35) * RADIUS; s.y += dy * (l - 1.35) * RADIUS; } } s.dx = dx; s.dy = dy; // the ring follows a thumb that wanders off it
      } else if (e.pointerId === this.lookId && !this.locked) {
        const dx = e.clientX - this.lastX, dy = e.clientY - this.lastY; this.lastX = e.clientX; this.lastY = e.clientY; this.moved.set(e.pointerId, (this.moved.get(e.pointerId) ?? 0) + Math.hypot(dx, dy) / RADIUS); this.drag(dx, dy, e.pointerType === 'mouse');
      }
    });
    document.addEventListener('mousemove', (e) => { if (this.locked && !this.blocked()) this.drag(clamp(e.movementX, -160, 160), clamp(e.movementY, -160, 160), true); }); // some browsers send one huge jump as they take the pointer
    const up = (e: PointerEvent) => { const m = this.moved.get(e.pointerId); if (m === undefined) return; this.moved.delete(e.pointerId); const over = this.over; this.over = null; if (m < 0.14 && e.type === 'pointerup') { if (over) over(); else this.onTap(e.clientX, e.clientY); } if (e.pointerId === this.stickId) this.dropStick(); if (e.pointerId === this.lookId) this.dropLook(); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    addEventListener('wheel', (e) => { // anywhere, including over the reticle; only the sheets keep their own scrolling
      if ((e.target as Element | null)?.closest?.('.world, .online, .book, .rail-list, .cf-log, #creature-lab, #field-guide, .sheet, .photo')) return; e.preventDefault(); this.onGesture(); this.touched = true; const now = performance.now(); if (now - this.wheelAt > 350) this.wheel = 0; this.wheelAt = now; this.wheel += e.deltaY;
      if (this.wheel < -90) { this.wheel = -1e9; this.onDive(); } else if (this.wheel > 90) { this.wheel = 1e9; this.onRise(); } // one shift per flick
    }, { passive: false });
    settings.onChange(() => { if (!settings.pointerLock) this.release(); this.keys.clear(); });
  }

  /** What a press that began on the reticle means, if it turns out to be a click. */ private over: (() => void) | null = null;
  /** A press on something floating in the picture: a drag from there steers like any other, and only a click is a click. */
  through(e: PointerEvent, click: () => void) { this.el.dispatchEvent(new PointerEvent('pointerdown', e)); this.over = this.moved.has(e.pointerId) ? click : null; }

  /** The one far world whose stick tips a nose: the plankton cell. */ cell = false; /** The left stick's up and down are the pitch of a body, and not a direction across the ground or the picture. */ get pitching() { return this.direct || this.medium === 'air' || this.cell; }
  /** Swimming sideways: a stick that pushes the way it points, as on the ground. */ crabwise = false;
  /** Up tips the nose up, for everything that swims or flies. */ get direct() { return settings.simple && !this.crabwise && (this.medium === 'swim' || this.medium === 'air'); }
  /** The last thing used was a thumb on glass. */ get touchMode() { return this.pad.device === 'touch'; }
  get locked() { return document.pointerLockElement === this.el; }
  /** Take the mouse, if that is wanted. @returns true if this press was spent on it. */
  private capture() {
    if (!settings.pointerLock || this.locked || !(this.direct || this.orbit) || this.blocked() || !this.el.requestPointerLock) return false;
    try { (this.el.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => { /* asked too soon after Esc; the next click will do */ }); } catch { return false; } return true;
  }
  /** Give the mouse back. */ release() { if (this.locked) document.exitPointerLock(); }
  /** Pixels of mouse or finger, spent as steering, as orbit or as a glance, whichever this body has. */
  private drag(dx: number, dy: number, mouse: boolean) {
    const s = settings.mouseSensitivity, flip = settings.invertY ? -1 : 1; if (mouse && this.direct) { this.hand.x -= dx * TURN.mouse * s; this.hand.y -= dy * TURN.mouse * s * flip; this.handAt = performance.now(); return; }
    if (this.orbit || this.direct) { const k = (mouse ? TURN.mouse : TURN.touch) * s; this.turn.x -= dx * k; this.turn.y -= dy * k * flip; return; }
    const k = s / Math.min(innerWidth, 520); this.look.x = clamp(this.look.x + dx * k, -0.8, 0.8); this.look.y = clamp(this.look.y - dy * k * flip, -0.8, 0.8);
  }

  // ------------------------------------------------------------ keys
  /** Which key travels, and calls when it is held. */ private get caller() { return settings.simple ? 'KeyN' : 'KeyC'; }
  /** What a key does, leaving out the three that Classic keeps where they were. */
  private action(code: string) { const a = settings.action(code); return settings.simple || (a !== 'rise' && a !== 'dive' && a !== 'ability') ? a : undefined; }
  private on(...a: ActionId[]) { for (const k of this.keys) { const is = this.action(k); if (is && a.includes(is)) return 1; } return 0; }
  private key(e: KeyboardEvent) {
    if (e.metaKey || e.altKey) return; const c = e.code, t = e.target, a = this.action(c); if (typing(t)) { if (c === 'Escape') this.onEscape(); return; }
    /* Ctrl is a dive as well, so steering goes on working under it; everything else with Ctrl is the browser's. */ if (e.ctrlKey && !(settings.simple && a && MOVES.includes(a) && !this.blocked())) return;
    this.onGesture(); if (this.onMenuKey(c, e.shiftKey)) { e.preventDefault(); return; }
    if (this.blocked()) { if (a === 'menu') { if (!e.repeat) this.onEscape(); } else if (c === 'KeyL' && !e.repeat) this.onLab(); else if (this.onSheetKey(c)) e.preventDefault(); return; }
    if (a || c === 'Space' || c === 'Backspace' || c.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; this.touched = true; this.keys.add(c); if (a) { this.act(a); return; }
    const own = settings.simple ? this.simple(c) : this.classic(c), any: Record<string, (() => void) | undefined> = { KeyZ: this.onDive, KeyX: this.onRise, Backspace: this.onReset, KeyM: this.onMute, KeyJ: this.onJournal, Backquote: this.onGod, KeyB: this.onAbyss, KeyP: this.onPossess, KeyK: this.onTrophies, KeyY: this.onSummon, KeyU: this.onLock, KeyO: this.onNews, BracketLeft: () => this.onDeck(-1), BracketRight: () => this.onDeck(1), Comma: () => this.onBar(-1), Period: () => this.onBar(1), Enter: t instanceof HTMLButtonElement ? undefined : this.onFire, KeyL: this.onLab, KeyI: this.onGuide, KeyH: this.onRail, KeyV: this.onFeed, Slash: () => { e.preventDefault(); this.onAnimals(); }, NumpadDivide: this.onAnimals, Equal: this.onQuests, NumpadAdd: this.onQuests, Digit7: this.onCamo, Numpad7: this.onCamo };
    /* in Classic a held T climbs, so there only a tap opens it */ if (c === 'KeyT' && !settings.simple && this.chatty()) this.tapAt = performance.now();
    if (c === this.caller) this.call = 0; else if (own) own(); else if (any[c]) any[c]!(); else { const m = /^(?:Digit|Numpad)([1-7])$/.exec(c); if (m) this.onRung(+m[1] - 1); }
  }
  /** One of the keys that can be moved. Out among the atoms and the stars Space is the power, and Q and T are the Moon. */
  private act(a: ActionId) {
    const far = this.medium === 'cosmos'; switch (a) {
      case 'boost': if (!this.tapBoost()) this.onDash(); break; case 'rise': if (far) this.onAbility(); else this.onJump(); break; case 'dive': if (!far) this.onSink(); break; case 'ability': if (!far) this.onAbility(); break;
      case 'become': this.onBecome(); break; case 'log': this.onLog(); break; case 'menu': this.onEscape(); break;
    }
  }
  private simple(c: string) { return ({ KeyF: this.hunter() ? this.onStrike : this.kit ? () => this.onSlot(2) : undefined, KeyR: this.kit ? () => this.onSlot(1) : undefined, KeyT: this.chatty() ? this.onChat : this.kit ? () => this.onSlot(2) : undefined, Digit8: this.kit && this.chatty() ? () => this.onSlot(2) : undefined } as Record<string, (() => void) | undefined>)[c]; }
  private classic(c: string) { return ({ Space: this.onAbility, KeyF: this.hunter() ? this.onStrike : undefined, KeyQ: this.kit ? () => this.onSlot(1) : undefined, KeyR: this.kit ? () => this.onSlot(2) : undefined, KeyN: this.sly ? this.onSly : undefined } as Record<string, (() => void) | undefined>)[c]; }

  private dropStick() { this.stickId = -1; this.stick.on = false; this.stick.dx = this.stick.dy = 0; }
  private dropLook() { this.lookId = -1; this.look.on = this.aiming = false; }
  /** Two quick presses of boost ask for a breach. @returns true if this was the second. */
  private tapBoost() { const now = performance.now(); if (now - this.boostAt < 330) { this.boostAt = 0; this.onBreach(); return true; } this.boostAt = now; return false; }
  /** The touch button. @returns true if this press was the second of two. */
  setBoost(on: boolean) { const twice = on && !this.held && this.tapBoost(); this.held = on; return twice; }

  /** Take this step's share of the orbit drag; the rest follows over the next few frames, which hides uneven pointer events. */
  spendTurn(dt: number) { const k = 1 - Math.exp(-34 * dt), T = this.turn, x = T.x * k, y = T.y * k; T.x -= x; T.y -= y; const R = this.pad.right, s = settings.mouseSensitivity * dt; return { x: x - R.x * ORBIT.yaw * s, y: y + R.y * ORBIT.pitch * s * (settings.invertY ? -1 : 1) }; }
  /** The same for a mouse that is steering. */
  spendAim(dt: number): Aim { const k = 1 - Math.exp(-26 * dt), H = this.hand, x = H.x * k, y = H.y * k; H.x -= x; H.y -= y; return { x, y, on: this.aiming || performance.now() - this.handAt < (this.locked ? REST * 1000 : 120) }; }
  /** Bring the nose round without a hand on it: a locked target pulls. */
  lead(x: number, y: number) { this.hand.x += x; this.hand.y += y; this.handAt = this.ledAt = performance.now(); } private ledAt = -1e9; /** What turns the nose now is a locked target, and nobody's hand. */ get led() { return !this.aiming && performance.now() - this.ledAt < 250; }
  /** The view is being turned by hand, by a drag or by the right stick. */
  get viewing() { return this.look.on || this.pad.looking; }

  /** Once a frame: a travel key that is still down is the long call, and not a request to travel. */
  frame(dt: number) { if (this.call >= 0 && (this.call += Math.min(dt, 0.06)) > LONG) { this.call = -1; this.onWhistle(); } }
  /** Read the stick once per step. View drag is spent as steering, so a swipe turns you and then lets go. */
  poll(dt = 1 / 60) {
    const c = this.ctl, L = this.look, has = (...k: string[]) => (k.some((q) => this.keys.has(q)) ? 1 : 0), direct = this.direct, living = this.medium === 'swim' || this.medium === 'air';
    c.x = this.on('right') - this.on('left'); c.y = this.on('up') - this.on('down'); c.direct = direct;
    c.lift = settings.simple && this.medium !== 'cosmos' ? (living ? this.on('rise') - this.on('dive') : 0) : Math.max(has('KeyT', 'PageUp'), this.hunter() ? 0 : has('KeyF')) - (this.sly ? has('PageDown') : this.kit ? has('KeyN', 'PageDown') : has('KeyQ', 'PageDown'));
    if (this.stick.on) { const [x, y] = shape(this.stick.dx, this.stick.dy); if (x || y) { c.x = x; c.y = y; } }
    if (Math.abs(L.x) + Math.abs(L.y) > 0.004) { c.x = clamp(c.x + L.x * 5, -1, 1); c.y = clamp(c.y + L.y * 5, -1, 1); const f = Math.exp(-4.2 * dt); L.x *= f; L.y *= f; } else L.x = L.y = 0;
    c.boost = !!this.on('boost') || this.held; c.thrust = undefined; this.blend(c); return c;
  }
  /** Add the controller to whatever else is being pressed. */
  private blend(c: Ctl) {
    const p = this.pad, M = this.medium, sky = M === 'cosmos', brake = sky ? 0 : p.pull, ease = M === 'walk' ? 1 - 0.65 * brake : 1; let x = p.left.x * ease, y = p.left.y * ease * (this.pitching && settings.invertPitch ? -1 : 1); if (sky) { x += p.right.x; y += p.right.y; } // out there both sticks turn the same thing
    if ((c.direct || M === 'air') && settings.invertY) c.y = -c.y; if (x || y) { c.x = clamp(c.x + x, -1, 1); c.y = clamp(c.y + y, -1, 1); } c.slow = M === 'walk' ? 0 : brake;
    if (M === 'swim') c.lift = clamp((c.lift ?? 0) + p.lift, -1, 1); else if (M === 'air') c.y = clamp(c.y + (c.direct ? c.lift ?? 0 : 0) + p.lift, -1, 1); else if (sky) c.y = clamp(c.y + p.lift, -1, 1); if (M === 'air' && c.direct) c.lift = 0;
    if (!c.boost && p.thrust > 0) { c.boost = true; c.thrust = p.thrust; }
  }
  /** The right trigger pulled all the way: a dash, or a breach if it is the second in a row. */
  surge() { if (!this.tapBoost()) this.onDash(); }
}
