import { clamp } from './math';

export interface Ctl { x: number; y: number; boost: boolean }

/** Keyboard, mouse-drag, wheel and multi-touch merged into one stick plus discrete actions. */
export class Input {
  ctl: Ctl = { x: 0, y: 0, boost: false }; touchMode = matchMedia('(pointer: coarse)').matches; touched = false; boostHeld = false;
  stick = { on: false, x: 0, y: 0, dx: 0, dy: 0 };
  onGesture = () => {}; onAbility = () => {}; onBecome = () => {}; onDive = () => {}; onRise = () => {}; onRung = (_: number) => {}; onReset = () => {}; onMute = () => {}; onJournal = () => {}; onTap = (_x: number, _y: number) => {};
  private keys = new Set<string>(); private id = -1; private moved = 0; private wheel = 0; private wheelAt = 0;

  constructor(el: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      this.onGesture();
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (e.repeat) return;
      this.touched = true; this.keys.add(e.code);
      if (e.code === 'Space') this.onAbility();
      else if (e.code === 'KeyE') this.onBecome(); else if (e.code === 'KeyZ') this.onDive(); else if (e.code === 'KeyX') this.onRise();
      else if (e.code === 'KeyR') this.onReset(); else if (e.code === 'KeyM') this.onMute(); else if (e.code === 'KeyJ') this.onJournal();
      else { const m = /^(?:Digit|Numpad)([1-7])$/.exec(e.code); if (m) this.onRung(+m[1] - 1); }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.release(); this.boostHeld = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      this.onGesture(); this.touched = true; if (e.pointerType !== 'mouse') this.touchMode = true;
      if (this.id >= 0) return;
      this.id = e.pointerId; this.moved = 0; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointer */ }
      this.stick = { on: true, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.id) return;
      let dx = (e.clientX - this.stick.x) / 52, dy = (e.clientY - this.stick.y) / 52; const l = Math.hypot(dx, dy);
      this.moved = Math.max(this.moved, l); if (l > 1) { dx /= l; dy /= l; } this.stick.dx = dx; this.stick.dy = dy;
    });
    const up = (e: PointerEvent) => { if (e.pointerId !== this.id) return; if (this.moved < 0.14 && e.type === 'pointerup') this.onTap(e.clientX, e.clientY); this.release(); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => {
      e.preventDefault(); this.onGesture(); this.touched = true; const now = performance.now(); if (now - this.wheelAt > 350) this.wheel = 0; this.wheelAt = now; this.wheel += e.deltaY;
      if (this.wheel < -90) { this.wheel = -1e9; this.onDive(); } else if (this.wheel > 90) { this.wheel = 1e9; this.onRise(); } // one shift per flick
    }, { passive: false });
  }
  private release() { this.id = -1; this.stick.on = false; this.stick.dx = this.stick.dy = 0; }
  poll() {
    const k = (a: string, b: string) => (this.keys.has(a) || this.keys.has(b) ? 1 : 0), c = this.ctl;
    c.x = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'); c.y = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown');
    if (this.stick.on && Math.hypot(this.stick.dx, this.stick.dy) > 0.12) { c.x = clamp(this.stick.dx * 1.1, -1, 1); c.y = clamp(-this.stick.dy * 1.1, -1, 1); }
    c.boost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.boostHeld;
    return c;
  }
}
