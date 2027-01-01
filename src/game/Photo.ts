import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { B } from '../core/Pad';
import { G } from '../core/globals';
import { clamp, damp } from '../core/math';
import { PhotoBar } from '../ui/PhotoBar';
import type { Game } from './Game';

/** Each look, in the order of its number key, and of `uLook` in final.glsl. */
export const FILTERS = [{ id: 'natural', name: 'Natural' }, { id: 'vivid', name: 'Blue Planet Vivid' }, { id: 'golden', name: 'Golden Reef' }, { id: 'noir', name: 'Biolume Noir' }, { id: 'neon', name: 'Abyssal Neon' }] as const;
export type FilterId = (typeof FILTERS)[number]['id'];
export interface Shot { name: string; width: number; height: number; bytes: number; filter: FilterId; type: string }
const O = new Vector3(), UP = new Vector3(0, 1, 0), LOOK = new Vector3(), WAS = new Vector3();
/** Radians a second at full stick, and per pixel dragged. */ const SPIN = { yaw: 1.9, pitch: 1.3 }, DRAG = 0.0055;

/** The world holds its breath and the camera comes loose. Water and light go on moving, because their clock does; nobody else does. */
export class Photo {
  open = false; filter = 0; bare = false; shots = 0; last: Shot | null = null; readonly bar: PhotoBar; onSnap: () => void = () => {}; onToggle: (on: boolean) => void = () => {}; private yaw = 0; private pitch = 0; private dist = 6; private readonly to = { yaw: 0, pitch: 0, dist: 6 }; private base = 6; private clock0 = 0; private readonly keys = new Set<string>(); private readonly fingers = new Map<number, [number, number]>(); private moved = 0; private saving = false; private readonly saved = { pos: new Vector3(), q: new Quaternion(), fov: 60, near: 0.05 }; private readonly centre = new Vector3();
  constructor(private readonly g: Game) {
    const b = (this.bar = new PhotoBar(g.hud.root, FILTERS.map((f) => f.name))); b.onFilter = (i) => this.look(i); b.onHide = () => this.hide(); b.onSnap = () => { void this.snap(); }; b.onExit = () => this.toggle(false);
    const el = b.stage; el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('pointerdown', (e) => { g.input.onGesture(); this.fingers.set(e.pointerId, [e.clientX, e.clientY]); this.moved = 0; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
    el.addEventListener('pointermove', (e) => { const f = this.fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f[0], dy = e.clientY - f[1], two = [...this.fingers.entries()].find(([id]) => id !== e.pointerId); this.moved += Math.hypot(dx, dy); if (two) { const [ox, oy] = two[1], was = Math.hypot(f[0] - ox, f[1] - oy), now = Math.hypot(e.clientX - ox, e.clientY - oy); if (now > 8) this.zoom(was / now); } else { this.to.yaw -= dx * DRAG; this.to.pitch -= dy * DRAG; } f[0] = e.clientX; f[1] = e.clientY; });
    const up = (e: PointerEvent) => { if (!this.fingers.delete(e.pointerId)) return; if (this.moved < 6 && this.bare && e.type === 'pointerup') this.hide(false); }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(clamp(e.deltaY, -240, 240) * 0.0014)); }, { passive: false });
    addEventListener('keydown', (e) => { if (!this.open || e.metaKey || e.ctrlKey || e.altKey) return; this.keys.add(e.code); this.g.input.pad.typed(); const act: Record<string, (() => void) | undefined> = { Escape: () => this.toggle(false), KeyP: () => this.toggle(false), KeyH: () => this.hide(), Enter: () => { void this.snap(); }, Space: () => { void this.snap(); } }, n = /^(?:Digit|Numpad)([1-5])$/.exec(e.code); if (e.target instanceof HTMLButtonElement && (e.code === 'Enter' || e.code === 'Space')) return; if (n || act[e.code] || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return; e.stopImmediatePropagation(); if (n) this.look(+n[1] - 1); else act[e.code]?.(); }, true);
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.fingers.clear(); });
  }
  private get cam(): PerspectiveCamera { return (this.g.eras.here ?? this.g.fungi.here ?? this.g.reef).cam; }
  private zoom(k: number) { this.to.dist = clamp(this.to.dist * k, this.base * 0.32, this.base * 3.2); }
  look(i: number) { this.filter = ((i % FILTERS.length) + FILTERS.length) % FILTERS.length; this.bar.filter(this.filter); this.g.dirty = 3; return FILTERS[this.filter].id; }
  /** Take even the bar away; a tap, H or any press of Y brings it back. */
  hide(on = !this.bare) { this.bare = on; this.bar.bare(on); }
  /** @returns whether it is open now. It needs a living world to photograph. */
  toggle(on = !this.open): boolean {
    const g = this.g; if (on === this.open) return on; if (on && (g.busy || !(g.dir.world === 'ocean' || g.eras.here))) { g.hud.toast('Photo Mode needs a living world', 'Dive back to the sea, or visit an era'); return false; }
    this.open = on; this.keys.clear(); this.fingers.clear(); const c = this.cam; if (on) { this.clock0 = G.uTime.value; this.saved.pos.copy(c.position); this.saved.q.copy(c.quaternion); this.saved.fov = c.fov; this.saved.near = c.near; this.centre.copy(g.me.pos); O.copy(c.position).sub(this.centre); this.base = this.dist = this.to.dist = Math.max(0.05, O.length()); this.yaw = this.to.yaw = Math.atan2(O.x, O.z); this.pitch = this.to.pitch = -Math.asin(clamp(O.y / this.base, -1, 1)); this.base = Math.max(this.base, g.me.size * 1.1); }
    else { G.uTime.value = this.clock0; c.position.copy(this.saved.pos); c.quaternion.copy(this.saved.q); c.fov = this.saved.fov; c.near = this.saved.near; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.hide(false); if (g.dir.world === 'ocean') g.reef.prepare(); } this.bar.open(on); this.onToggle(on); g.dirty = 3; g.clock.reset(); return on;
  }
  /** Buttons while it is open. */
  press(b: number) { if (b === B.X || b === B.A) void this.snap(); else if (b === B.Y) this.hide(); else if (b === B.LB || b === B.Left) this.look(this.filter - 1); else if (b === B.RB || b === B.Right) this.look(this.filter + 1); else if (b === B.B || b === B.View || b === B.Menu) this.toggle(false); }
  /** Move the camera; the world's clock goes on for the water and the light alone. */
  frame(dt: number) {
    if (!this.open) return; const g = this.g, k = (...c: string[]) => (c.some((q) => this.keys.has(q)) ? 1 : 0), p = g.input.pad, T = this.to, fast = k('ShiftLeft', 'ShiftRight') ? 2 : 1; dt = Math.min(dt, 0.1); if (!g.frozen) G.uTime.value += dt;
    T.yaw += ((k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft')) + p.right.x * 1.2 + p.left.x) * SPIN.yaw * fast * dt; T.pitch += (k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + p.right.y * 1.1) * SPIN.pitch * fast * dt; const z = k('KeyE', 'Minus', 'NumpadSubtract', 'PageDown') - k('KeyQ', 'Equal', 'NumpadAdd', 'PageUp') - p.left.y + p.pull - p.thrust; if (z) this.zoom(Math.exp(z * 1.5 * dt)); this.pose(dt);
  }
  /** Put the camera somewhere at once: turned from where it opened, and so many times as far. */
  swing(yaw: number, pitch: number, zoom = 1) { if (!this.open) return false; const T = this.to; this.yaw = T.yaw += yaw; this.pitch = T.pitch = clamp(T.pitch + pitch, -1.35, 1.35); this.zoom(zoom); this.dist = T.dist; this.pose(); this.g.dirty = 3; return true; }
  pose(dt = 1) {
    const T = this.to, c = this.cam, g = this.g, was = WAS.copy(c.position); T.pitch = clamp(T.pitch, -1.35, 1.35); this.yaw = damp(this.yaw, T.yaw, 11, dt); this.pitch = damp(this.pitch, T.pitch, 11, dt); this.dist = damp(this.dist, T.dist, 9, dt); const cp = Math.cos(this.pitch); O.set(Math.sin(this.yaw) * cp, -Math.sin(this.pitch), Math.cos(this.yaw) * cp).multiplyScalar(this.dist); c.position.copy(this.centre).add(O); const e = g.eras.here ?? g.fungi.here, floor = (e ? e.ground(c.position.x, c.position.z) : g.reef.groundAt(c.position.x, c.position.z)) + Math.min(0.35, g.me.size * 0.3); if (c.position.y < floor) c.position.y = floor;
    c.up.copy(UP); c.lookAt(LOOK.copy(this.centre)); c.near = Math.min(this.saved.near, this.dist * 0.1); c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix(); c.updateMatrixWorld(); if (!e) g.reef.prepare(); if (c.position.distanceToSquared(was) > 1e-7 * this.dist * this.dist) g.dirty = Math.max(g.dirty, 2); // frozen for review, it draws only what has moved
  }
  /** Draw this very frame, copy it before the browser clears it, sign it, and save it. */
  async snap(): Promise<Shot | null> {
    if (!this.open || this.saving) return null; this.saving = true; const g = this.g, src = g.r.domElement, W = src.width, H = src.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); if (!x) { this.saving = false; return null; }
    g.redraw(); x.drawImage(src, 0, 0); const s = Math.max(11, Math.min(W, H) * 0.030), pad = s * 1.1, sub = g.quest.caption; x.textBaseline = 'alphabetic'; x.textAlign = 'right'; const shade = x.createLinearGradient(0, H - s * 5, 0, H); shade.addColorStop(0, 'rgba(3,16,26,0)'); shade.addColorStop(1, 'rgba(3,16,26,.62)'); x.fillStyle = shade; x.fillRect(0, H - s * 5, W, s * 5); x.fillStyle = '#F7FBF9'; x.font = `700 ${s}px Nunito Sans, system-ui, sans-serif`; x.fillText('ECHOTIDE v13', W - pad, H - pad); x.textAlign = 'left'; x.font = `600 ${s * 0.72}px Nunito Sans, system-ui, sans-serif`; x.fillStyle = 'rgba(247,251,249,.86)'; const room = W - pad * 3 - s * 7.6; x.fillText(sub, pad, H - pad, Math.max(40, room));
    this.bar.flash(); g.audio.shutter(); const blob = await new Promise<Blob | null>((done) => cv.toBlob(done, 'image/png')); this.saving = false; if (!blob) { this.bar.say('That one did not save. Try again'); return null; }
    const name = `echotide-${g.form}-${FILTERS[this.filter].id}-${String(++this.shots).padStart(2, '0')}.png`, url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000); this.last = { name, width: W, height: H, bytes: blob.size, filter: FILTERS[this.filter].id, type: blob.type }; this.bar.say('Saved to your downloads'); this.onSnap(); return this.last;
  }
  get state() { return { open: this.open, filter: FILTERS[this.filter].id, hidden: this.bare, yaw: this.yaw, pitch: this.pitch, distance: this.dist, shots: this.shots, last: this.last, camera: this.cam.position.toArray() }; }
}
